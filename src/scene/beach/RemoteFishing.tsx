/**
 * Everyone else's fishing, as you see it, moving as yours does (angler.ts):
 * their arm casting the rod back and flicking it out, the float flying to
 * the water and settling, the line sagging to it, the float tugged under on
 * a bite, the rod jerked up on a strike and lifted with a fish on; and what
 * they catch turning over their head for a few seconds, its name and size
 * on a sign. From their few events (fishing's "fx" channel: cast, bite,
 * catch, reel in), drawn here.
 */
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getAddonAvatar } from "../../addons/avatars";
import { holdInHand, type HandTarget } from "../../addons/rig";
import { onFx } from "../../fx/bus";
import { readNumber } from "../../addons/bus";
import { L } from "../../i18n/lang";
import { SHORE } from "../layout";
import { fishById } from "./fish";
import { catchLabel, disposeObject, fishTrophy } from "./fishModel";
import { buildFloat, buildRod } from "./FishingRig";
import { armAt, drawLine, FLIGHT_S, floatBob, floatFlight, newHand, newLine, newSplash, poseAngler, RELEASE_S, splashAt, type ArmMove } from "./angler";

/** How long a catch is held up, and how long a line's left out unheard from before it's let go. */
const SHOW_S = 6;
const STALE_S = 90;

interface Angler {
  phase: "out" | "bite" | "show";
  /** When the phase began, and the cast (performance.now() / 1000). */
  since: number;
  castAt: number;
  at: THREE.Vector3;
  vrm: unknown;
  rod: THREE.Group;
  tip: THREE.Object3D;
  float: THREE.Group;
  line: THREE.Line;
  splash: THREE.Mesh;
  drop: (() => void) | null;
  fish: { drop: () => void; model: THREE.Group; label: THREE.Sprite } | null;
  catchOf: { id: string; cm: number } | null;
  move: ArmMove;
  moveAt: number;
  weight: number;
  hand: HandTarget;
  released: boolean;
  from: THREE.Vector3;
}

export function RemoteFishing() {
  const root = useMemo(() => new THREE.Group(), []);
  const anglers = useMemo(() => new Map<string, Angler>(), []);
  const tip = useMemo(() => new THREE.Vector3(), []);
  const head = useMemo(() => new THREE.Vector3(), []);
  const end = useMemo(() => new THREE.Vector3(), []);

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
      root.remove(a.float, a.line, a.splash);
      for (const o of [a.rod, a.float, a.line, a.splash]) disposeObject(o);
      anglers.delete(id);
    };
    const off = onFx("fish", (from, data) => {
      const now = performance.now() / 1000;
      if (data.k === "i") return letGo(from);
      let a = anglers.get(from);
      if (!a) {
        if (anglers.size >= 12) return;
        const rod = buildRod();
        a = {
          phase: "out",
          since: now,
          castAt: now,
          at: new THREE.Vector3(),
          vrm: null,
          rod,
          tip: rod.getObjectByName("tip")!,
          float: buildFloat(),
          line: newLine(),
          splash: newSplash(),
          drop: null,
          fish: null,
          catchOf: null,
          move: "hold",
          moveAt: now,
          weight: 0,
          hand: newHand(),
          released: true,
          from: new THREE.Vector3(),
        };
        root.add(a.float, a.line, a.splash);
        anglers.set(from, a);
      }
      if (data.k === "c") {
        const x = readNumber(Array.isArray(data.at) ? data.at[0] : null, -1e4, 1e4);
        const z = readNumber(Array.isArray(data.at) ? data.at[1] : null, -1e4, 1e4);
        if (x === null || z === null) return;
        a.at.set(x, SHORE.seaY + 0.01, z);
        a.phase = "out";
        a.castAt = now;
        a.released = false;
        a.move = "cast";
        a.moveAt = now;
      } else if (data.k === "b") a.phase = "bite";
      else if (data.k === "r") {
        const kind = typeof data.f === "string" ? fishById(data.f) : undefined;
        const cm = readNumber(data.cm, 1, 500);
        a.phase = "show";
        a.catchOf = kind && cm !== null ? { id: kind.id, cm } : null;
        a.move = a.catchOf ? "lift" : "strike";
        a.moveAt = now;
      } else return;
      a.since = now;
    });
    return () => {
      off();
      for (const id of [...anglers.keys()]) letGo(id);
    };
  }, [anglers, root]);

  // Their arm, after the idle animation (-1) and before the avatar's bones are set (0).
  useFrame((state, delta) => {
    const now = performance.now() / 1000;
    for (const [id, a] of anglers) {
      const vrm = getAddonAvatar(id);
      a.weight += ((a.drop ? 1 : 0) - a.weight) * (1 - Math.exp(-8 * Math.min(delta, 0.1)));
      if (vrm && a.weight > 0.01) poseAngler(vrm, armAt(a.move, now - a.moveAt, a.hand), a.weight, state.clock.elapsedTime);
    }
  }, -0.5);

  useFrame(({ clock }) => {
    const now = performance.now() / 1000;
    for (const [id, a] of anglers) {
      const vrm = getAddonAvatar(id);
      const over = (a.phase === "show" && now - a.since > SHOW_S) || now - a.since > STALE_S;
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
      // The catch, turning over their head, its sign over them.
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
      // The float: on the tip, flown out at the flick, then on the water; the line to it.
      const lineOut = (a.phase === "out" || a.phase === "bite") && !over && !!vrm;
      a.float.visible = lineOut;
      a.line.visible = lineOut;
      if (!lineOut) {
        a.splash.visible = false;
        continue;
      }
      a.tip.getWorldPosition(tip);
      const t = now - a.castAt;
      let sag = 0.04;
      if (t < RELEASE_S) a.float.position.copy(tip).y -= 0.25;
      else if (t < RELEASE_S + FLIGHT_S) {
        if (!a.released) {
          a.released = true;
          a.from.copy(tip);
        }
        floatFlight(a.from, a.at, t - RELEASE_S, a.float.position);
      } else {
        const biteAgo = a.phase === "bite" ? now - a.since : null;
        a.float.position.set(a.at.x, a.at.y + floatBob(clock.elapsedTime + a.at.x, t - RELEASE_S - FLIGHT_S, biteAgo), a.at.z);
        sag = biteAgo !== null ? 0.03 : Math.min(0.45, tip.distanceTo(a.at) * 0.06);
      }
      splashAt(a.splash, a.at, t - RELEASE_S - FLIGHT_S);
      end.copy(a.float.position);
      end.y += 0.06;
      drawLine(a.line, tip, end, sag);
    }
  });
  return <primitive object={root} />;
}
