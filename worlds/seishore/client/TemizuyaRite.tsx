// The temizuya's rite, done by your own avatar when you click the basin:
// step up to it, and with a real ladle in hand, as it's done at any shrine,
//
//   1. take up the ladle and fill it;
//   2. pour over the left hand;
//   3. take the ladle in the left, and pour over the right hand;
//   4. back to the right, pour into the cupped left palm, and rinse the
//      mouth from it (never from the ladle);
//   5. stand the ladle up, so the water left in it runs down its handle;
//   6. put it back on its rack.
//
// The hands are posed by Seiza's rig (src/addons/rig.ts), as a ride's
// handlebars or a weapon's swing pose them; the water pours as a stream
// with its sound; a caption names each step.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getAddonAvatar, LOCAL_AVATAR } from "../../../src/addons/avatars";
import { holdInHand, poseHands, rigFor, toTrackedHand, newTrackedHand, type HandTarget, type Vec3 } from "../../../src/addons/rig";
import { sharedOverlay } from "../../../src/xr/body/bodyIk";
import { playWaterRipple } from "../../../src/audio/sfx";
import { showCaption } from "./caption";
import { TEMIZUYA } from "./plan";

/** The rite, once begun: when (performance.now() seconds), or -1. */
const rite = { start: -1, placed: false };
export function beginRite() {
  if (rite.start >= 0 && performance.now() / 1000 - rite.start < DURATION) return;
  rite.start = performance.now() / 1000;
  rite.placed = false;
}

// In development, a way to start it without a click (for checking it).
if (import.meta.env.DEV && typeof window !== "undefined") (window as unknown as { __seizaRite?: () => void }).__seizaRite = beginRite;

/** Where you stand for it: before the basin, on the path's side, facing it. */
export const RITE_SPOT: [number, number] = [TEMIZUYA.x + Math.sin(TEMIZUYA.yaw) * 0.75, TEMIZUYA.z + Math.cos(TEMIZUYA.yaw) * 0.75];

interface Key {
  at: number;
  pos: Vec3;
  blade: Vec3;
  fingers: Vec3;
  curl: number;
}
/** A hand's targets through the rite, in the body's frame (eye heights; x right, y up, z back). */
const k = (at: number, pos: Vec3, blade: Vec3, fingers: Vec3, curl: number): Key => ({ at, pos, blade, fingers, curl });
const R_REST = (at: number) => k(at, [0.2, 0.52, -0.08], [-0.2, 0, -1], [0, -1, 0], 0.4);
const L_REST = (at: number) => k(at, [-0.2, 0.52, -0.08], [0.2, 0, -1], [0, -1, 0], 0.4);
/** The ladle held out over the basin, cup up; tipped to pour (fingers turned in). */
const R_HOLD = (at: number, x = 0.08, y = 0.62): Key => k(at, [x, y, -0.3], [-0.15, 0, -1], [0, -1, 0], 1);
const R_POUR = (at: number, x = 0.04, y = 0.64): Key => k(at, [x, y, -0.3], [-0.3, -0.15, -0.95], [-0.7, -0.7, 0], 1);
const L_POUR = (at: number): Key => k(at, [-0.04, 0.64, -0.3], [0.3, -0.15, -0.95], [0.7, -0.7, 0], 1);
/** An open hand held out, palm down; the left cupped, palm up. */
const L_OUT = (at: number): Key => k(at, [-0.06, 0.55, -0.3], [1, 0, 0], [0, 0, -1], 0.1);
const R_OUT = (at: number): Key => k(at, [0.06, 0.55, -0.3], [-1, 0, 0], [0, 0, -1], 0.1);
const L_CUP = (at: number): Key => k(at, [-0.04, 0.56, -0.3], [-1, 0, 0], [0.2, 0.3, -1], 0.45);

const RIGHT: Key[] = [
  R_REST(0),
  k(0.7, [0.08, 0.46, -0.32], [0, -0.35, -0.95], [0, -1, 0], 1), // into the basin
  k(1.4, [0.08, 0.45, -0.32], [0, -0.35, -0.95], [0, -1, 0], 1),
  R_HOLD(1.9),
  R_POUR(2.5),
  R_POUR(3.3),
  R_HOLD(3.7, 0.1, 0.6),
  R_OUT(4.1),
  R_OUT(5.1),
  R_HOLD(5.5),
  R_POUR(5.9, 0.02, 0.63),
  R_POUR(6.6, 0.02, 0.63),
  k(7.0, [0.18, 0.56, -0.22], [-0.15, 0, -1], [0, -1, 0], 1), // held low while you rinse
  k(7.9, [0.18, 0.56, -0.22], [-0.15, 0, -1], [0, -1, 0], 1),
  k(8.4, [0.06, 0.66, -0.3], [0, 0.95, -0.3], [0, 0, -1], 1), // stood up: the water runs down its handle
  k(9.3, [0.06, 0.64, -0.3], [0, 0.95, -0.3], [0, 0, -1], 1),
  k(9.9, [0.06, 0.48, -0.3], [-0.15, 0, -1], [0, -1, 0], 1), // back on the rack
  R_REST(10.6),
];
const LEFT: Key[] = [
  L_REST(0),
  L_REST(1.6),
  L_OUT(2.2),
  L_OUT(3.3),
  L_POUR(3.8),
  L_POUR(5.0),
  L_CUP(5.5),
  L_CUP(6.6),
  k(7.1, [-0.02, 0.93, -0.12], [-0.6, 0, -0.8], [0.2, 0.5, -0.8], 0.45), // to the mouth
  k(7.8, [-0.02, 0.93, -0.12], [-0.6, 0, -0.8], [0.2, 0.5, -0.8], 0.45),
  L_REST(8.3),
  L_REST(10.6),
];
const DURATION = 11;
/** Which hand holds the ladle when: the left for the right hand's turn. */
const LADLE_LEFT: [number, number] = [3.7, 5.2];
/** When the water pours (from the ladle's cup), and from what. */
const POURS: [number, number][] = [
  [2.4, 3.3],
  [3.9, 4.9],
  [5.8, 6.6],
  [8.4, 9.3],
];
const STEPS: [number, string, string][] = [
  [0.1, "柄杓を右手で取り、水を汲みます", "Take the ladle in your right hand, and fill it"],
  [2.2, "左手を清めます", "Rinse your left hand"],
  [3.7, "持ち替えて、右手を清めます", "Change hands, and rinse your right"],
  [5.3, "左の手のひらに水を受け、口をすすぎます", "Pour into your left palm, and rinse your mouth from it"],
  [8.2, "柄杓を立てて、柄を清めます", "Stand the ladle up, so the water runs down its handle"],
  [9.7, "柄杓を元に戻します", "Put the ladle back"],
];

function sample(keys: Key[], t: number, out: HandTarget) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].at) i++;
  const a = keys[i];
  const b = keys[Math.min(i + 1, keys.length - 1)];
  const span = Math.max(1e-6, b.at - a.at);
  const u = Math.min(1, Math.max(0, (t - a.at) / span));
  const e = u * u * (3 - 2 * u);
  for (let c = 0; c < 3; c++) {
    out.pos[c] = a.pos[c] + (b.pos[c] - a.pos[c]) * e;
    out.blade[c] = a.blade[c] + (b.blade[c] - a.blade[c]) * e;
    out.fingers[c] = a.fingers[c] + (b.fingers[c] - a.fingers[c]) * e;
  }
  out.curl = a.curl + (b.curl - a.curl) * e;
  return out;
}

/** The ladle: a cypress handle out of the thumb side of the fist, its cup at the end. */
function buildLadle() {
  const wood = new THREE.MeshLambertMaterial({ color: "#d8c49a" });
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 6).translate(0, 0.12, 0), wood);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.06, 12).rotateZ(Math.PI / 2).translate(0, 0.31, 0), wood);
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.036, 12).rotateY(-Math.PI / 2).translate(-0.031, 0.31, 0), new THREE.MeshBasicMaterial({ color: "#9fd2dc" }));
  const tip = new THREE.Object3D();
  tip.position.set(0, 0.31, 0);
  tip.name = "tip";
  g.add(handle, cup, water, tip);
  g.traverse((o) => (o.userData.navIgnore = true));
  return g;
}

export function TemizuyaRite({ warp, faceToward }: { warp: (p: [number, number, number]) => void; faceToward: (x: number, z: number) => void }) {
  const ladle = useMemo(buildLadle, []);
  const stream = useMemo(() => new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.01, 1, 6), new THREE.MeshBasicMaterial({ color: "#d8f2ff", transparent: true, opacity: 0.6, depthWrite: false })), []);
  useEffect(
    () => () => {
      ladle.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
      stream.geometry.dispose();
      (stream.material as THREE.Material).dispose();
    },
    [ladle, stream]
  );
  const held = useRef<{ side: "left" | "right" | null; detach: () => void }>({ side: null, detach: () => {} });
  const step = useRef(-1);
  const pouring = useRef(-1);
  const targets = useMemo(() => ({ right: { pos: [0, 0, 0] as Vec3, blade: [0, 0, 0] as Vec3, fingers: [0, 0, 0] as Vec3, curl: 1 }, left: { pos: [0, 0, 0] as Vec3, blade: [0, 0, 0] as Vec3, fingers: [0, 0, 0] as Vec3, curl: 1 }, tr: newTrackedHand(), tl: newTrackedHand() }), []);
  const tip = useMemo(() => new THREE.Vector3(), []);
  const let_go = () => {
    held.current.detach();
    held.current = { side: null, detach: () => {} };
  };
  useEffect(() => () => let_go(), []); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((state) => {
    const t = rite.start < 0 ? Infinity : performance.now() / 1000 - rite.start;
    const vrm = getAddonAvatar(LOCAL_AVATAR);
    if (!vrm || t > DURATION) {
      if (held.current.side) let_go();
      stream.visible = false;
      step.current = -1;
      if (t > DURATION) rite.start = -1;
      return;
    }
    // First, to the basin, facing it.
    if (!rite.placed) {
      rite.placed = true;
      warp([RITE_SPOT[0], 0, RITE_SPOT[1]]);
      faceToward(TEMIZUYA.x, TEMIZUYA.z);
    }
    // The captions, a step at a time.
    let at = -1;
    for (let i = 0; i < STEPS.length; i++) if (t >= STEPS[i][0]) at = i;
    if (at !== step.current) {
      step.current = at;
      if (at >= 0) showCaption(STEPS[at][1], STEPS[at][2], 2.6);
    }
    // The ladle in the hand that holds it now.
    const side: "left" | "right" | null = t < 0.6 || t > 10.0 ? null : t >= LADLE_LEFT[0] && t < LADLE_LEFT[1] ? "left" : "right";
    if (side !== held.current.side) {
      held.current.detach();
      held.current = { side, detach: side ? holdInHand(vrm, side, ladle) : () => {} };
    }
    // The hands, eased in and out of the rite.
    const rig = rigFor(vrm);
    if (rig) {
      const weight = Math.min(1, t / 0.5, (DURATION - t) / 0.5);
      sample(RIGHT, t, targets.right);
      sample(LEFT, t, targets.left);
      poseHands(rig, sharedOverlay(vrm, state.clock.elapsedTime), toTrackedHand("right", targets.right, targets.tr), toTrackedHand("left", targets.left, targets.tl), weight);
    }
    // The water, poured from the ladle's cup straight down.
    const pour = POURS.findIndex(([a, b]) => t >= a && t <= b);
    stream.visible = pour >= 0 && held.current.side !== null;
    if (stream.visible) {
      ladle.getObjectByName("tip")!.getWorldPosition(tip);
      const fall = 0.32;
      stream.position.set(tip.x, tip.y - fall / 2, tip.z);
      stream.scale.set(1, fall, 1);
    }
    if (pour !== pouring.current) {
      pouring.current = pour;
      if (pour >= 0) playWaterRipple(0.7);
    }
  }, -0.4);
  return <primitive object={stream} />;
}
