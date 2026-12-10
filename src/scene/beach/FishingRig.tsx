/**
 * Fishing as you see it: where you can fish from (out in the bangka,
 * stopped; sat in one; or at the pier's end), the rod in your right hand
 * while your line's out, the line from its tip to a red-and-white float out
 * on the water, the float bobbing, then dipping hard when something bites;
 * and the fishing's clock (fishing.ts). What you catch, held up in your
 * other hand for a moment. The room sees it all too: each step goes out
 * as a small event (cast, bite, catch, reel in), and RemoteFishing.tsx
 * draws everyone else's.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import { getAddonAvatar, LOCAL_AVATAR } from "../../addons/avatars";
import { facing, holdInHand, rigFor } from "../../addons/rig";
import { passenger, ride } from "../../addons/exer/ride";
import { noRaycast } from "../kit";
import { PIER, SHORE } from "../layout";
import { cast, fishing, setFishingSpot, strike, tickFishing, type FishingPhase } from "./fishing";
import { trackingStore } from "../../xr/body/trackingStore";
import { buzz } from "../../xr/controls";
import { sendFx } from "../../fx/bus";
import { L } from "../../i18n/lang";
import { catchLabel, disposeObject, fishTrophy } from "./fishModel";
import { armAt, drawLine, FLIGHT_S, floatBob, floatFlight, newHand, newLine, newSplash, poseAngler, RELEASE_S, splashAt, type ArmMove } from "./angler";

/**
 * Which way an avatar faces, flat, in the world: the way the rig worked out
 * the model was made to face. The scene's own +z was taken before, which is
 * the front of a VRM 1.0 model (turned round to face -z) and the back of a
 * VRM 0.x one (most VRoid exports): their casts went over their shoulder.
 */
function forwardOf(vrm: VRM, out: THREE.Vector3): THREE.Vector3 {
  const rig = rigFor(vrm);
  if (rig) return facing(rig, out);
  vrm.scene.getWorldQuaternion(fallbackQ);
  return out.set(0, 0, vrm.meta.metaVersion === "1" ? 1 : -1).applyQuaternion(fallbackQ).setY(0).normalize();
}
const fallbackQ = new THREE.Quaternion();

/** How long your catch is held up. */
const SHOW_MS = 6000;

/** How far ahead of you the float lands. */
const CAST = 5.5;

/**
 * Fishing with your own arm, in a headset: raise your right hand over your
 * head, then throw it forward, and the line goes where you threw it, the
 * harder the further; when the float dips, a sharp tug upward strikes.
 * Hand speeds are taken relative to the head, so walking or riding along
 * doesn't count as a throw.
 */
const THROW = {
  /** Over the head: this far above the eyes. */
  overhead: 0.02,
  /** How long a raised hand stays ready to throw, in seconds. */
  ready: 1.2,
  /** Forward speed that makes it a throw (m/s), and a tug upward a strike. */
  throwSpeed: 1.8,
  strikeSpeed: 1.4,
  /** The line's reach, from a gentle throw to a hard one. */
  near: 3.5,
  far: 9,
};
interface Throw {
  readyAt: number;
  last: THREE.Vector3;
  velocity: THREE.Vector3;
  primed: boolean;
  /** Where the next cast is aimed (flat), and how far, if it was thrown. */
  aim: THREE.Vector3 | null;
  reach: number;
}

export function buildRod() {
  const g = new THREE.Group();
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.28, 8).translate(0, 0.02, 0), new THREE.MeshLambertMaterial({ color: "#b58a5a" }));
  const blank = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.011, 1.7, 6).translate(0, 0.98, 0), new THREE.MeshLambertMaterial({ color: "#1d2433" }));
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12).rotateZ(Math.PI / 2).translate(0, 0.16, -0.05), new THREE.MeshLambertMaterial({ color: "#c9ccd0" }));
  const tip = new THREE.Object3D();
  tip.position.set(0, 1.83, 0);
  tip.name = "tip";
  g.add(cork, blank, reel, tip);
  // Along the thumb: the arm's pose (angler.ts) points it.
  g.traverse((o) => (o.userData.navIgnore = true));
  return g;
}

/** The float: red over white, a little mast. */
export function buildFloat() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#e94f3d" })));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#f2efe6" })));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.08, 5).translate(0, 0.07, 0), new THREE.MeshBasicMaterial({ color: "#e94f3d" })));
  g.visible = false;
  g.traverse((o) => ((o as THREE.Mesh).raycast = noRaycast));
  return g;
}

export function FishingRig() {
  const rod = useMemo(buildRod, []);
  const float = useMemo(buildFloat, []);
  const line = useMemo(newLine, []);
  const splash = useMemo(newSplash, []);
  const tip = useMemo(() => rod.getObjectByName("tip")!, [rod]);
  useEffect(
    () => () => {
      setFishingSpot(null);
      rod.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
      disposeObject(float);
      disposeObject(splash);
      shown.current?.drop();
      if (shown.current) {
        disposeObject(shown.current.model);
        disposeObject(shown.current.label);
      }
      if (sent.current !== "idle") sendFx("fish", { k: "i" });
    },
    [rod, line, float]
  );
  // What the room's been told (so each step goes out once), and your catch held up.
  const sent = useRef<FishingPhase>("idle");
  const shown = useRef<{ key: number; drop: () => void; model: THREE.Group; label: THREE.Sprite } | null>(null);

  const held = useRef<{ vrm: unknown; drop: () => void } | null>(null);
  const landing = useMemo(() => new THREE.Vector3(), []);
  const tipAt = useMemo(() => new THREE.Vector3(), []);
  const releasedFrom = useMemo(() => new THREE.Vector3(), []);
  const me = useMemo(() => new THREE.Vector3(), []);
  const ahead = useMemo(() => new THREE.Vector3(), []);
  const castFrom = useRef(new THREE.Vector3());
  // The arm: which move, since when, and how much of it is laid on.
  const arm = useRef({ move: "hold" as ArmMove, since: 0, weight: 0, released: false });
  const hand = useMemo(newHand, []);
  const throwing = useRef<Throw>({ readyAt: -1, last: new THREE.Vector3(), velocity: new THREE.Vector3(), primed: false, aim: null, reach: CAST });
  const rel = useMemo(() => new THREE.Vector3(), []);
  const step = useMemo(() => new THREE.Vector3(), []);
  const lastPhase = useRef<FishingPhase>("idle");

  // The arm, after the idle animation (-1) and before the avatar's bones are set (0).
  useFrame((state, delta) => {
    const vrm = getAddonAvatar(LOCAL_AVATAR);
    const a = arm.current;
    // In a headset your own tracked arm holds the rod: no acted cast over it.
    if (state.gl.xr.isPresenting) return;
    const now = performance.now() / 1000;
    const holding = !!held.current;
    a.weight += ((holding ? 1 : 0) - a.weight) * (1 - Math.exp(-8 * Math.min(delta, 0.1)));
    if (!vrm || a.weight < 0.01) return;
    poseAngler(vrm, armAt(a.move, now - a.since, hand), a.weight, state.clock.elapsedTime);
  }, -0.5);

  /** Which way the line goes (into `ahead`) and how far: where you threw it, or straight ahead. */
  const aimCast = (vrm: VRM) => {
    const th = throwing.current;
    if (th.aim) {
      ahead.copy(th.aim);
      return th.reach;
    }
    forwardOf(vrm, ahead);
    return CAST;
  };

  useFrame(({ clock, gl }, delta) => {
    const vrm = getAddonAvatar(LOCAL_AVATAR);
    // The throw and the tug, read off the right controller.
    const xr = gl.xr.isPresenting;
    const body = xr ? trackingStore.getLocalWorld() : null;
    const th = throwing.current;
    const now = clock.elapsedTime;
    if (body?.right.active && delta > 0) {
      rel.copy(body.right.position).sub(body.head.position);
      if (th.primed) {
        step.copy(rel).sub(th.last).divideScalar(Math.min(delta, 0.05));
        th.velocity.lerp(step, 0.5);
      }
      th.last.copy(rel);
      th.primed = true;
      const f = fishing.get();
      if (f.spot && (f.phase === "idle" || f.phase === "result")) {
        if (rel.y > THROW.overhead) {
          if (th.readyAt < 0) buzz(gl, "right", 0.15, 30);
          th.readyAt = now;
        }
        const flat = Math.hypot(th.velocity.x, th.velocity.z);
        if (th.readyAt >= 0 && now - th.readyAt < THROW.ready && flat > THROW.throwSpeed && th.velocity.y < 0.5) {
          th.aim = new THREE.Vector3(th.velocity.x, 0, th.velocity.z).normalize();
          th.reach = THREE.MathUtils.clamp(THROW.near + (flat - THROW.throwSpeed) * 1.6, THROW.near, THROW.far);
          th.readyAt = -1;
          buzz(gl, "right", 0.5, 70);
          cast();
        } else if (th.readyAt >= 0 && now - th.readyAt > THROW.ready) th.readyAt = -1;
      } else if (f.phase === "bite" && th.velocity.y > THROW.strikeSpeed) {
        strike();
      }
    } else th.primed = false;
    {
      // A bite tugs at the rod in your hand; a catch, a long pull; a loss, a short one.
      const f = fishing.get();
      if (xr && f.phase !== lastPhase.current) {
        if (f.phase === "bite") {
          buzz(gl, "right", 0.9, 120);
          window.setTimeout(() => buzz(gl, "right", 0.7, 90), 200);
        } else if (f.phase === "result") buzz(gl, "right", f.result ? 1 : 0.3, f.result ? 260 : 60);
        else if (f.phase === "waiting") buzz(gl, "right", 0.2, 30);
      }
      if (f.phase === "idle" || f.phase === "result") {
        if (lastPhase.current === "cast" || lastPhase.current === "waiting" || lastPhase.current === "bite") th.aim = null;
      }
      lastPhase.current = f.phase;
    }
    // Where you could fish from, now.
    let spot: "boat" | "pier" | null = null;
    if (vrm) {
      vrm.scene.getWorldPosition(me);
      const r = ride.get();
      if ((r.vehicle === "boat" && r.speed < 0.6) || passenger.get().kind === "boat") spot = "boat";
      else if (!r.vehicle && me.x > PIER.x1 - 4 && me.x < PIER.x1 + 0.2 && me.z > PIER.z0 - 0.2 && me.z < PIER.z1 + 0.2 && me.y > PIER.deck - 0.3) spot = "pier";
    }
    setFishingSpot(spot);
    tickFishing();
    const s = fishing.get();
    const nowS = performance.now() / 1000;
    const a = arm.current;
    // Each step, once, to the room; and the arm's move for it.
    if (s.phase !== sent.current) {
      const was = sent.current;
      sent.current = s.phase;
      if (s.phase === "cast" && vrm) {
        const reach = aimCast(vrm);
        sendFx("fish", { k: "c", at: [Math.round((me.x + ahead.x * reach) * 100) / 100, Math.round((me.z + ahead.z * reach) * 100) / 100] });
      } else if (s.phase === "bite") sendFx("fish", { k: "b" });
      else if (s.phase === "result") sendFx("fish", s.result ? { k: "r", f: s.result.kind.id, cm: Math.round(s.result.cm * 10) / 10 } : { k: "i" });
      else if (s.phase === "idle" && was !== "result") sendFx("fish", { k: "i" });
      const move: ArmMove = s.phase === "cast" ? "cast" : s.phase === "result" ? (s.result ? "lift" : "strike") : "hold";
      if (move !== a.move || s.phase === "cast") {
        a.move = move;
        a.since = nowS;
      }
      if (s.phase === "cast") a.released = false;
    }
    // Your catch, held up in your other hand, its sign over you.
    const catchNow = s.phase === "result" && s.result && performance.now() - s.since < SHOW_MS && vrm ? s.result : null;
    if (shown.current && (!catchNow || shown.current.key !== s.since)) {
      shown.current.drop();
      disposeObject(shown.current.model);
      disposeObject(shown.current.label);
      shown.current.label.removeFromParent();
      shown.current = null;
    }
    if (catchNow && !shown.current && vrm) {
      const model = fishTrophy(catchNow.kind, catchNow.cm);
      float.parent?.add(model);
      const label = catchLabel(L(catchNow.kind.en, catchNow.kind.ja), catchNow.cm, !!catchNow.kind.junk);
      float.parent?.add(label);
      shown.current = { key: s.since, drop: () => model.removeFromParent(), model, label };
    }
    if (shown.current) {
      shown.current.label.position.set(me.x, me.y + 2.35, me.z);
      shown.current.model.position.set(me.x, me.y + 2.0, me.z);
      shown.current.model.rotation.y = clock.elapsedTime * 1.2;
    }
    const out = s.phase === "cast" || s.phase === "waiting" || s.phase === "bite";
    // The rod in hand while the line's out (and for the catch's moment after).
    const wantRod = !!vrm && (out || s.phase === "result");
    if (wantRod && vrm && held.current?.vrm !== vrm) {
      held.current?.drop();
      held.current = { vrm, drop: holdInHand(vrm, "right", rod) };
    } else if (!wantRod && held.current) {
      held.current.drop();
      held.current = null;
    }
    // The float: on the tip, then thrown out at the flick, then on the water.
    if (vrm && out) {
      tip.getWorldPosition(tipAt);
      const sinceCast = (performance.now() - s.since) / 1000;
      const t = s.phase === "cast" ? sinceCast : Infinity;
      if (s.phase === "cast" && sinceCast < 0.06) castFrom.current.copy(me);
      const reach = aimCast(vrm);
      landing.copy(castFrom.current).addScaledVector(ahead, reach);
      landing.y = SHORE.seaY + 0.01;
      let sag = 0.04;
      if (t < RELEASE_S) {
        float.position.copy(tipAt).y -= 0.25;
      } else if (t < RELEASE_S + FLIGHT_S) {
        if (!a.released) {
          a.released = true;
          releasedFrom.copy(tipAt);
        }
        floatFlight(releasedFrom, landing, t - RELEASE_S, float.position);
      } else {
        const landedAgo = s.phase === "cast" ? t - RELEASE_S - FLIGHT_S : nowS - (a.since + RELEASE_S + FLIGHT_S);
        const biteAgo = s.phase === "bite" ? (performance.now() - s.since) / 1000 : null;
        float.position.set(landing.x, landing.y + floatBob(clock.elapsedTime, Math.max(0, landedAgo), biteAgo), landing.z);
        sag = biteAgo !== null ? 0.03 : Math.min(0.45, tipAt.distanceTo(landing) * 0.06);
      }
      splashAt(splash, landing, t === Infinity ? nowS - (a.since + RELEASE_S + FLIGHT_S) : t - RELEASE_S - FLIGHT_S);
      float.visible = true;
      ahead.copy(float.position);
      ahead.y += 0.06;
      drawLine(line, tipAt, ahead, sag);
      line.visible = true;
    } else {
      float.visible = false;
      line.visible = false;
      splash.visible = false;
    }
  });
  return (
    <>
      <primitive object={float} />
      <primitive object={line} />
      <primitive object={splash} />
    </>
  );
}
