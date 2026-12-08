/**
 * Everyone else's fishing, as you see it: their rod in hand while their
 * line's out, the line to their float bobbing out on the water (dipping on
 * a bite), and what they catch held up for a few seconds, its name and
 * size on a sign over them. From their few events (fishing's "fx"
 * channel: cast, bite, catch, reel in), drawn here.
 */
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getAddonAvatar } from "../../addons/avatars";
import { holdInHand } from "../../addons/rig";
import { onFx } from "../../fx/bus";
import { readNumber } from "../../addons/bus";
import { L } from "../../i18n/lang";
import { SHORE } from "../layout";
import { fishById } from "./fish";
import { catchLabel, disposeObject, fishTrophy } from "./fishModel";
import { buildFloat, buildRod } from "./FishingRig";

/** How long a catch is held up, and how long a line's left out unheard from before it's let go. */
const SHOW_MS = 6000;
const STALE_MS = 90_000;

interface Angler {
  phase: "out" | "bite" | "show";
  since: number;
  at: [number, number];
  vrm: unknown;
  rod: THREE.Group;
  float: THREE.Group;
  line: THREE.Line;
  drop: (() => void) | null;
  fish: { drop: () => void; model: THREE.Group; label: THREE.Sprite } | null;
  catchOf: { id: string; cm: number } | null;
}

export function RemoteFishing() {
  const root = useMemo(() => new THREE.Group(), []);
  const anglers = useMemo(() => new Map<string, Angler>(), []);
  const tip = useMemo(() => new THREE.Vector3(), []);
  const head = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const letGo = (id: string) => {
      const a = anglers.get(id);
      if (!a) return;
      a.drop?.();
      if (a.fish) {
        a.fish.drop();
        root.remove(a.fish.label);
        disposeObject(a.fish.model);
        disposeObject(a.fish.label);
      }
      root.remove(a.float, a.line);
      disposeObject(a.rod);
      disposeObject(a.float);
      disposeObject(a.line);
      anglers.delete(id);
    };
    const off = onFx("fish", (from, data) => {
      const now = performance.now();
      if (data.k === "i") return letGo(from);
      let a = anglers.get(from);
      if (!a) {
        if (anglers.size >= 12) return;
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: "#e8eef2", transparent: true, opacity: 0.7 }));
        line.frustumCulled = false;
        line.raycast = () => {};
        a = { phase: "out", since: now, at: [0, 0], vrm: null, rod: buildRod(), float: buildFloat(), line, drop: null, fish: null, catchOf: null };
        root.add(a.float, a.line);
        anglers.set(from, a);
      }
      if (data.k === "c") {
        const x = readNumber(Array.isArray(data.at) ? data.at[0] : null, -1e4, 1e4);
        const z = readNumber(Array.isArray(data.at) ? data.at[1] : null, -1e4, 1e4);
        if (x === null || z === null) return;
        a.at = [x, z];
        a.phase = "out";
      } else if (data.k === "b") a.phase = "bite";
      else if (data.k === "r") {
        const kind = typeof data.f === "string" ? fishById(data.f) : undefined;
        const cm = readNumber(data.cm, 1, 500);
        a.phase = "show";
        a.catchOf = kind && cm !== null ? { id: kind.id, cm } : null;
      } else return;
      a.since = now;
    });
    return () => {
      off();
      for (const id of [...anglers.keys()]) letGo(id);
    };
  }, [anglers, root]);

  useFrame(({ clock }) => {
    const now = performance.now();
    for (const [id, a] of anglers) {
      const vrm = getAddonAvatar(id);
      const over = (a.phase === "show" && now - a.since > SHOW_MS) || now - a.since > STALE_MS;
      // Rod in hand; re-held if their avatar was rebuilt.
      if (!vrm || over) {
        a.drop?.();
        a.drop = null;
        a.vrm = null;
      } else if (a.vrm !== vrm) {
        a.drop?.();
        a.drop = holdInHand(vrm, "right", a.rod);
        a.vrm = vrm;
      }
      // The catch, held up in the other hand, its sign over them.
      const showing = a.phase === "show" && !over && vrm && a.catchOf;
      if (showing && !a.fish && vrm && a.catchOf) {
        const kind = fishById(a.catchOf.id)!;
        const model = fishTrophy(kind, a.catchOf.cm);
        root.add(model);
        const label = catchLabel(L(kind.en, kind.ja), a.catchOf.cm, !!kind.junk);
        root.add(label);
        a.fish = { drop: () => root.remove(model), model, label };
      } else if (!showing && a.fish) {
        a.fish.drop();
        root.remove(a.fish.label);
        disposeObject(a.fish.model);
        disposeObject(a.fish.label);
        a.fish = null;
      }
      if (a.fish && vrm) {
        vrm.scene.getWorldPosition(head);
        a.fish.label.position.set(head.x, head.y + 2.35, head.z);
        a.fish.model.position.set(head.x, head.y + 2.0, head.z);
        a.fish.model.rotation.y = clock.elapsedTime * 1.2;
      }
      // The float on the water, and the line to it.
      const lineOut = (a.phase === "out" || a.phase === "bite") && !over && !!vrm;
      a.float.visible = lineOut;
      a.line.visible = lineOut;
      if (lineOut) {
        const bob = Math.sin(clock.elapsedTime * 2.2 + a.at[0]) * 0.012;
        const dip = a.phase === "bite" ? -0.07 + 0.04 * Math.sin(clock.elapsedTime * 22) : 0;
        a.float.position.set(a.at[0], SHORE.seaY + 0.01 + bob + dip, a.at[1]);
        a.rod.getObjectByName("tip")!.getWorldPosition(tip);
        const pos = a.line.geometry.attributes.position as THREE.BufferAttribute;
        pos.setXYZ(0, tip.x, tip.y, tip.z);
        pos.setXYZ(1, a.float.position.x, a.float.position.y + 0.06, a.float.position.z);
        pos.needsUpdate = true;
      }
      if (over && !a.fish && now - a.since > SHOW_MS) {
        a.float.visible = false;
        a.line.visible = false;
      }
    }
  });
  return <primitive object={root} />;
}
