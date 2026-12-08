/**
 * How someone fishing moves, for your own rig (FishingRig.tsx) and what you
 * see of everyone else's (RemoteFishing.tsx), so the two always match:
 *
 * - the arm: the rod held out over the water; a cast back over the
 *   shoulder and flicked forward; a strike's jerk up; the rod lifted high
 *   with a fish on. Keyframes for the right hand, eased between, laid over
 *   the idle animation with the same body-pose overlay as a stance;
 * - the float's flight: out from the rod tip at the flick, along an arc
 *   that eases out, landing as the plop sounds; then settling, bobbing, and
 *   tugging under on a bite;
 * - the line: a sag from the rod tip to the float, taut in the air and on
 *   a bite.
 *
 * All in place, nothing allocated a frame.
 */
import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import { newTrackedHand, poseHands, rigFor, toTrackedHand, type HandTarget } from "../../addons/rig";
import { sharedOverlay } from "../../xr/body/bodyIk";

export type ArmMove = "hold" | "cast" | "strike" | "lift";

/** When the float leaves the rod in a cast, and how long it flies (s): it lands as fishing.ts's CAST_MS ends. */
export const RELEASE_S = 0.3;
export const FLIGHT_S = 0.6;

type Key = { at: number; pos: [number, number, number]; blade: [number, number, number] };
// In the body frame (x right, y up, z back; eye heights, from the feet):
// where the right hand is, and where the rod (along the thumb) points.
const HOLD: Key = { at: 0, pos: [0.15, 0.62, -0.22], blade: [0.05, 0.55, -0.83] };
const MOVES: Record<ArmMove, Key[]> = {
  hold: [HOLD],
  cast: [
    { ...HOLD, at: 0 },
    { at: 0.2, pos: [0.17, 0.9, 0.04], blade: [0.02, 0.86, 0.5] },
    { at: 0.32, pos: [0.15, 0.72, -0.34], blade: [0.05, 0.22, -0.97] },
    { ...HOLD, at: 0.75 },
  ],
  strike: [
    { ...HOLD, at: 0 },
    { at: 0.12, pos: [0.15, 0.76, -0.16], blade: [0.03, 0.9, -0.42] },
    { at: 0.5, pos: [0.15, 0.7, -0.18], blade: [0.03, 0.8, -0.6] },
  ],
  lift: [
    { ...HOLD, at: 0 },
    { at: 0.35, pos: [0.15, 0.82, -0.12], blade: [0.02, 0.95, -0.3] },
  ],
};

const smooth = (x: number) => x * x * (3 - 2 * x);
const lerp3 = (a: number[], b: number[], k: number, out: number[]) => {
  for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * k;
};

/** The right hand at `t` seconds into `move`, written into `out`. */
export function armAt(move: ArmMove, t: number, out: HandTarget): HandTarget {
  const keys = MOVES[move];
  let i = 0;
  while (i < keys.length - 1 && t >= keys[i + 1].at) i++;
  const a = keys[i];
  const b = keys[Math.min(i + 1, keys.length - 1)];
  const k = b === a ? 0 : smooth(Math.min(1, Math.max(0, (t - a.at) / (b.at - a.at))));
  lerp3(a.pos, b.pos, k, out.pos);
  lerp3(a.blade, b.blade, k, out.blade);
  out.fingers[0] = -1;
  out.fingers[1] = -0.2;
  out.fingers[2] = 0;
  out.curl = 0.9;
  return out;
}

const tracked = newTrackedHand();

/** Lays the arm over the idle animation at `weight` (0–1). Before the avatar's bones are set: priority between −1 and 0. */
export function poseAngler(vrm: VRM, hand: HandTarget, weight: number, frame: number) {
  if (weight <= 0.01) return;
  const rig = rigFor(vrm);
  if (!rig) return;
  poseHands(rig, sharedOverlay(vrm, frame), toTrackedHand("right", hand, tracked), null, weight, 1, 0);
}

export const newHand = (): HandTarget => ({ pos: [...HOLD.pos], blade: [...HOLD.blade], fingers: [-1, -0.2, 0], curl: 0.9 });

/** The float in flight, `t` seconds after it left the tip: eased out along an arc. */
export function floatFlight(from: THREE.Vector3, to: THREE.Vector3, t: number, out: THREE.Vector3): THREE.Vector3 {
  const k = Math.min(1, Math.max(0, t / FLIGHT_S));
  const along = 1 - (1 - k) * (1 - k);
  out.lerpVectors(from, to, along);
  out.y = THREE.MathUtils.lerp(from.y, to.y, k * k) + Math.sin(k * Math.PI) * 1.1;
  return out;
}

/** The float's height on the water, from its rest: settling after it lands, bobbing, tugged under on a bite. */
export function floatBob(time: number, sinceLanding: number, sinceBite: number | null): number {
  const settle = sinceLanding < 2 ? 0.06 * Math.exp(-3.5 * sinceLanding) * Math.cos(sinceLanding * 11) : 0;
  const bob = Math.sin(time * 2.2) * 0.012 + Math.sin(time * 3.7 + 1.3) * 0.005;
  if (sinceBite === null) return settle + bob;
  // Short pulls under, then held down.
  const pull = sinceBite < 0.7 ? Math.max(0, Math.sin(sinceBite * 14)) * 0.07 : 0.08 + 0.015 * Math.sin(time * 18);
  return bob * 0.4 - pull;
}

/** The line from the rod's tip to the float, sagging by `sag` metres at its middle. */
export function drawLine(line: THREE.Line, tip: THREE.Vector3, float: THREE.Vector3, sag: number) {
  const pos = line.geometry.attributes.position as THREE.BufferAttribute;
  const n = pos.count - 1;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    pos.setXYZ(i, tip.x + (float.x - tip.x) * k, tip.y + (float.y - tip.y) * k - sag * 4 * k * (1 - k), tip.z + (float.z - tip.z) * k);
  }
  pos.needsUpdate = true;
}

/** A line of `points` segments, for drawLine. */
export function newLine(): THREE.Line {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(17 * 3), 3));
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: "#e8eef2", transparent: true, opacity: 0.75 }));
  line.frustumCulled = false;
  line.visible = false;
  line.raycast = () => {};
  return line;
}

/** A ring spreading on the water where the float lands. */
export function newSplash(): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }));
  ring.visible = false;
  ring.raycast = () => {};
  return ring;
}

/** The splash, `t` seconds after landing at `at`. */
export function splashAt(ring: THREE.Mesh, at: THREE.Vector3, t: number) {
  const live = t >= 0 && t < 0.9;
  ring.visible = live;
  if (!live) return;
  ring.position.set(at.x, at.y + 0.005, at.z);
  ring.scale.setScalar(1 + t * 6);
  (ring.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - t / 0.9);
}
