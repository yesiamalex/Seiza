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
import { getAddonAvatar, LOCAL_AVATAR } from "../../addons/avatars";
import { holdInHand } from "../../addons/rig";
import { passenger, ride } from "../../addons/exer/ride";
import { noRaycast } from "../kit";
import { PIER, SHORE } from "../layout";
import { fishing, setFishingSpot, tickFishing, type FishingPhase } from "./fishing";
import { sendFx } from "../../fx/bus";
import { L } from "../../i18n/lang";
import { catchLabel, disposeObject, fishTrophy } from "./fishModel";

/** How long your catch is held up. */
const SHOW_MS = 6000;

/** How far ahead of you the float lands. */
const CAST = 5.5;

export function buildRod() {
  const g = new THREE.Group();
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.28, 8).translate(0, 0.02, 0), new THREE.MeshLambertMaterial({ color: "#b58a5a" }));
  const blank = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.011, 1.7, 6).translate(0, 0.98, 0), new THREE.MeshLambertMaterial({ color: "#1d2433" }));
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12).rotateZ(Math.PI / 2).translate(0, 0.16, -0.05), new THREE.MeshLambertMaterial({ color: "#c9ccd0" }));
  const tip = new THREE.Object3D();
  tip.position.set(0, 1.83, 0);
  tip.name = "tip";
  g.add(cork, blank, reel, tip);
  // Tipped up and out ahead of the hand, as a rod's held waiting for a bite.
  g.rotation.x = -0.55;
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
  const line = useMemo(() => {
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const l = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: "#e8eef2", transparent: true, opacity: 0.7 }));
    l.frustumCulled = false;
    l.visible = false;
    l.raycast = noRaycast;
    return l;
  }, []);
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
  const me = useMemo(() => new THREE.Vector3(), []);
  const ahead = useMemo(() => new THREE.Vector3(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const castFrom = useRef(new THREE.Vector3());

  useFrame(({ clock }) => {
    const vrm = getAddonAvatar(LOCAL_AVATAR);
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
    // Each step, once, to the room.
    if (s.phase !== sent.current) {
      const was = sent.current;
      sent.current = s.phase;
      if (s.phase === "cast" && vrm) {
        vrm.scene.getWorldQuaternion(q);
        ahead.set(0, 0, 1).applyQuaternion(q).setY(0).normalize();
        sendFx("fish", { k: "c", at: [Math.round((me.x + ahead.x * CAST) * 100) / 100, Math.round((me.z + ahead.z * CAST) * 100) / 100] });
      } else if (s.phase === "bite") sendFx("fish", { k: "b" });
      else if (s.phase === "result") sendFx("fish", s.result ? { k: "r", f: s.result.kind.id, cm: Math.round(s.result.cm * 10) / 10 } : { k: "i" });
      else if (s.phase === "idle" && was !== "result") sendFx("fish", { k: "i" });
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
    // The float: thrown out ahead of you as you cast, then on the water.
    if (vrm && out) {
      if (s.phase === "cast" && performance.now() - s.since < 60) castFrom.current.copy(me);
      vrm.scene.getWorldQuaternion(q);
      // An avatar faces −z in its own frame... and its scene +z here: take the scene's forward.
      ahead.set(0, 0, 1).applyQuaternion(q).setY(0).normalize();
      landing.copy(castFrom.current).addScaledVector(ahead, CAST);
      const t = Math.min(1, (performance.now() - s.since) / 900);
      const bob = Math.sin(clock.elapsedTime * 2.2) * 0.012;
      const dip = s.phase === "bite" ? -0.07 + 0.04 * Math.sin(clock.elapsedTime * 22) : 0;
      if (s.phase === "cast") {
        // Its arc out over the water.
        rod.getObjectByName("tip")!.getWorldPosition(tipAt);
        float.position.lerpVectors(tipAt, landing, t);
        float.position.y = THREE.MathUtils.lerp(tipAt.y, SHORE.seaY, t) + Math.sin(t * Math.PI) * 1.2;
      } else float.position.set(landing.x, SHORE.seaY + 0.01 + bob + dip, landing.z);
      float.visible = true;
      rod.getObjectByName("tip")!.getWorldPosition(tipAt);
      const pos = line.geometry.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(0, tipAt.x, tipAt.y, tipAt.z);
      pos.setXYZ(1, float.position.x, float.position.y + 0.06, float.position.z);
      pos.needsUpdate = true;
      line.visible = true;
    } else {
      float.visible = false;
      line.visible = false;
    }
  });
  return (
    <>
      <primitive object={float} />
      <primitive object={line} />
    </>
  );
}
