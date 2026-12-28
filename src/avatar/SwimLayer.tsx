import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import type { PlayerState } from "../multiplayer/types";
import { SHORE, swimmingAt, SWIM_FLOOR } from "../scene/layout";
import { diveInput } from "../scene/beach/dive";
import { drive, SWIM_SPEED } from "../player/drive";
import { getAddonAvatar, LOCAL_AVATAR } from "../addons/avatars";
import { newBodyPose, poseBody } from "../addons/body";
import { newTrackedHand, poseHands, rigFor, toTrackedHand, type HandTarget } from "../addons/rig";
import { setWorldQuaternion, sharedOverlay, type BodyRig, type PoseOverlay } from "../xr/body/bodyIk";
import { LOCAL_TRACKING_SOURCE, trackingStore } from "../xr/body/trackingStore";
import { TRACKING_STALE_MS } from "../xr/body/trackingWire";
import { noiseHit, voice } from "../addons/sound";
import { passenger, passengers, remoteRiders, ride, setVehicle } from "../addons/exer/ride";
import { trophyEvent } from "../trophies/trophies";

/**
 * Swimming at the beach: out past the shallows, where the sea is deeper
 * than the chest (layout.ts's swimmingAt), you float with your head above
 * the water (the floor there is the swimmer's, not the seabed), go at
 * SWIM_SPEED, and your avatar leans into a breaststroke. Everyone else's
 * avatar does too, from where it is: nothing is sent, and nothing new is
 * drawn (the sea already is). In a headset your own arms are yours.
 *
 * Under the water (beach/dive.ts), a diver lies along the way they swim:
 * the body tipped forward from the hips and lifted to float level, the
 * legs in a slow flutter kick, the arms still sweeping.
 */
const CYCLE_MOVING = 1.3;
const CYCLE_TREADING = 2.6;

interface Swimmer {
  vrm: VRM;
  overlay: PoseOverlay;
  weight: number;
  phase: number;
  last: THREE.Vector3 | null;
  speed: number;
  /** How far into the diver's pose, 0 to 1. */
  dive: number;
}

/** How far a diver tips forward from upright, radians. */
const DIVE_PITCH = 1.25;
/** Deeper than this below the surface swimmer's floor, you're diving. */
const DIVING_BELOW = SHORE.seaY - SWIM_FLOOR - 0.35;
const turnQ = new THREE.Quaternion();
const rootQ = new THREE.Quaternion();
const boneQ = new THREE.Quaternion();
const axisRight = new THREE.Vector3();
const axisUp = new THREE.Vector3();
const hipsAt = new THREE.Vector3();
const headAt = new THREE.Vector3();
const eyeAt = new THREE.Vector3();
const scale = new THREE.Vector3();

/** The swimmers being posed now (the mounted layer's), for `eachDiver`. */
let live: Map<string, Swimmer> | null = null;
const head = new THREE.Vector3();

/** Everyone under the water now, you included (LOCAL_AVATAR): where each
 *  one's head is, for their bubbles (beach/Underwater.tsx). */
export function eachDiver(visit: (key: string, at: THREE.Vector3) => void) {
  if (!live) return;
  for (const [key, s] of live) {
    if (s.dive < 0.5) continue;
    const rig = rigFor(s.vrm);
    if (!rig) continue;
    visit(key, rig.head.getWorldPosition(head));
  }
}

/** The diver's lie and kick over whatever the swim pose made, `w` of it. */
function diverPose(rig: BodyRig, overlay: PoseOverlay, w: number, t: number) {
  if (!rig.hips.parent) return;
  rig.root.getWorldQuaternion(rootQ);
  axisRight.copy(rig.modelRight).applyQuaternion(rootQ);
  axisUp.copy(rig.modelUp).applyQuaternion(rootQ);
  const eye = rig.eyeHeight * rig.root.getWorldScale(scale).y;
  // Tipped forward from the hips, the head would swing out ahead of the
  // eyes (and the camera, in first person, would sit in the chest): the
  // body floats back and up so the head stays where the eyes are.
  rig.hips.getWorldPosition(hipsAt);
  rig.head.getWorldPosition(headAt).sub(hipsAt).applyAxisAngle(axisRight, -DIVE_PITCH * w).add(hipsAt);
  (rig.scene.parent ?? rig.scene).getWorldPosition(eyeAt).addScaledVector(axisUp, eye);
  hipsAt.addScaledVector(eyeAt.sub(headAt), w);
  rig.hips.parent.updateWorldMatrix(true, false);
  overlay.setPosition(rig.hips, rig.hips.parent.worldToLocal(hipsAt));
  rig.hips.getWorldQuaternion(boneQ).premultiply(turnQ.setFromAxisAngle(axisRight, -DIVE_PITCH * w));
  setWorldQuaternion(overlay, rig.hips, boneQ, 1);
  // The flutter kick: each leg from the hip, out of step, the knee soft.
  for (const [side, sign] of [["left", 1], ["right", -1]] as const) {
    const leg = rig.legs[side];
    if (!leg) continue;
    leg.upper.getWorldQuaternion(boneQ).premultiply(turnQ.setFromAxisAngle(axisRight, 0.32 * sign * Math.sin(t * 6.5) * w));
    setWorldQuaternion(overlay, leg.upper, boneQ, 1);
    leg.lower.getWorldQuaternion(boneQ).premultiply(turnQ.setFromAxisAngle(axisRight, -(0.2 + 0.15 * Math.sin(t * 6.5 + sign)) * w));
    setWorldQuaternion(overlay, leg.lower, boneQ, 1);
  }
}

const body = newBodyPose();
const right: HandTarget = { pos: [0, 0, 0], blade: [-1, 0, 0], fingers: [0, 0, -1], curl: 0.1 };
const left: HandTarget = { pos: [0, 0, 0], blade: [1, 0, 0], fingers: [0, 0, -1], curl: 0.1 };
const trackedRight = newTrackedHand();
const trackedLeft = newTrackedHand();
const at = new THREE.Vector3();

/** A breaststroke, by its phase (0 to 1): hands together reach forward,
 *  then part, sweep out and round, and come back in to the chest. In eye
 *  heights, the avatar's own frame (forward is -z). */
function stroke(phase: number, side: 1 | -1, out: HandTarget) {
  const a = phase * Math.PI * 2;
  const reach = (1 - Math.cos(a)) / 2;
  const sweep = Math.max(0, -Math.sin(a));
  out.pos[0] = side * (0.06 + 0.26 * sweep);
  out.pos[1] = 0.74 + 0.03 * Math.sin(a);
  out.pos[2] = -0.12 - 0.36 * reach;
  out.blade[0] = -side;
  out.fingers[0] = side * 0.4 * sweep;
  out.fingers[1] = 0;
  out.fingers[2] = -1;
}

/** The stroke under water, blended over the one above by how far you've
 *  dived (`dive`, 0 to 1). Measured along the body, as if standing, since
 *  the whole body then tips forward (diverPose): hands together past the
 *  head, a wide pull down to the thighs, a glide, then back up close
 *  under the chest. */
function diveStroke(phase: number, side: 1 | -1, dive: number, out: HandTarget) {
  if (dive <= 0.01) return;
  let x: number;
  let y: number;
  let z: number;
  let down: number;
  if (phase < 0.45) {
    const k = smooth(phase / 0.45);
    x = 0.08 + 0.09 * k + 0.24 * Math.sin(k * Math.PI);
    y = 1.2 - 0.7 * k;
    z = -0.08;
    down = k;
  } else if (phase < 0.6) {
    x = 0.17;
    y = 0.5;
    z = -0.04;
    down = 1;
  } else {
    const k = smooth((phase - 0.6) / 0.4);
    x = 0.17 - 0.09 * k;
    y = 0.5 + 0.7 * k;
    z = -0.04 - 0.14 * Math.sin(k * Math.PI);
    down = 1 - k;
  }
  out.pos[0] += (side * x - out.pos[0]) * dive;
  out.pos[1] += (y - out.pos[1]) * dive;
  out.pos[2] += (z - out.pos[2]) * dive;
  // Fingers point the way the hand is going: past the head, then back.
  const fy = 1 - 2 * down;
  out.fingers[0] += (0 - out.fingers[0]) * dive;
  out.fingers[1] += (fy - out.fingers[1]) * dive;
  out.fingers[2] += (-0.25 - out.fingers[2]) * dive;
}

const smooth = (k: number) => k * k * (3 - 2 * k);

function splash(distance?: number) {
  const v = voice(0.6, distance, 20, 1.5);
  if (v) noiseHit(v, { frequency: 900, duration: 0.45, gain: 0.25, type: "lowpass", sweepTo: 300 });
}

/** Whether `key` (an avatar: yours, or another's id) is in a bangka, at its helm or sat in it. */
function inBoat(key: string, self: string | null): boolean {
  const boatOf = (driver: string) => (driver === self || driver === LOCAL_AVATAR ? ride.get().vehicle : remoteRiders.get(driver)?.vehicle) === "boat";
  if (key === LOCAL_AVATAR) return ride.get().vehicle === "boat" || passenger.get().kind === "boat";
  if (remoteRiders.get(key)?.vehicle === "boat") return true;
  const driver = passengers.get(key);
  return !!driver && boatOf(driver);
}

export function SwimLayer({ selfId, players }: { selfId: string | null; players: Record<string, PlayerState> }) {
  const swimmers = useRef(new Map<string, Swimmer>()).current;
  live = swimmers;
  const playersRef = useRef(players);
  playersRef.current = players;
  const selfIdRef = useRef(selfId);
  selfIdRef.current = selfId;
  const wasSwimming = useRef(false);

  useEffect(
    () => () => {
      for (const s of swimmers.values()) s.overlay.restore();
      swimmers.clear();
      if (live === swimmers) live = null;
      drive.swim = 1;
      diveInput.allowed = false;
    },
    [swimmers]
  );

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const frame = state.clock.elapsedTime;
    const seen = new Set<string>();
    const tend = (key: string) => {
      const vrm = getAddonAvatar(key);
      if (!vrm) return false;
      const p = vrm.scene.getWorldPosition(at);
      // In a boat (driving it, or sat in one), not swimming, however deep it is.
      const swimming = swimmingAt(p.x, p.z) && !inBoat(key, selfIdRef.current);
      let s = swimmers.get(key);
      if (!s && !swimming) return swimming;
      if (s && s.vrm !== vrm) {
        s.overlay.restore();
        s = undefined;
      }
      if (!s) {
        s = { vrm, overlay: sharedOverlay(vrm, frame), weight: 0, phase: 0, last: null, speed: 0, dive: 0 };
        swimmers.set(key, s);
      }
      seen.add(key);
      s.overlay = sharedOverlay(vrm, frame);
      const step = s.last ? Math.hypot(p.x - s.last.x, p.z - s.last.z) : 0;
      s.last = (s.last ?? new THREE.Vector3()).copy(p);
      if (step < 2) s.speed += (step / Math.max(dt, 1e-3) - s.speed) * (1 - Math.exp(-5 * dt));
      s.phase = (s.phase + dt / (s.speed > 0.3 ? CYCLE_MOVING : CYCLE_TREADING)) % 1;
      const source = key === LOCAL_AVATAR ? LOCAL_TRACKING_SOURCE : key;
      const sample = trackingStore.get(source);
      const inHeadset = sample !== null && performance.now() - sample.receivedAt < TRACKING_STALE_MS;
      s.weight += ((swimming && !inHeadset ? 1 : 0) - s.weight) * (1 - Math.exp(-5 * dt));
      s.dive += ((swimming && p.y < DIVING_BELOW ? 1 : 0) - s.dive) * (1 - Math.exp(-3 * dt));
      const rig = rigFor(vrm);
      if (rig && s.weight > 0.01) {
        body.lean = 0.35 * (1 - s.dive);
        poseBody(rig, s.overlay, body, s.weight, s.weight * (1 - s.dive));
        stroke(s.phase, 1, right);
        stroke(s.phase, -1, left);
        diveStroke(s.phase, 1, s.dive, right);
        diveStroke(s.phase, -1, s.dive, left);
        poseHands(rig, s.overlay, toTrackedHand("right", right, trackedRight), toTrackedHand("left", left, trackedLeft), s.weight);
        if (s.dive > 0.01) diverPose(rig, s.overlay, s.dive * s.weight, frame);
      } else if (!swimming) {
        s.overlay.restore();
        swimmers.delete(key);
      }
      return swimming;
    };

    const me = tend(LOCAL_AVATAR);
    drive.swim = me ? SWIM_SPEED : 1;
    diveInput.allowed = me;
    if (me && !wasSwimming.current) {
      splash();
      trophyEvent("swim");
      // No riding out to sea.
      if (ride.get().vehicle) setVehicle(null);
    }
    wasSwimming.current = me;
    for (const p of Object.values(playersRef.current)) if (p.id !== selfIdRef.current) tend(p.id);
    for (const [key, s] of swimmers)
      if (!seen.has(key)) {
        s.overlay.restore();
        swimmers.delete(key);
      }
  }, -0.3);

  return null;
}
