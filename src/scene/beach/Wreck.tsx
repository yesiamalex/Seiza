/**
 * A wreck on the seabed (seabed.ts's WRECK): an old balangay, the plank
 * boat the islands' first traders sailed, settled on its side and half in
 * the sand. Its planks have rotted through in places to show the ribs
 * inside; corals and sponges have started on it. Round it, its cargo:
 * tapayan jars, some broken, a scatter of blue-and-white plates, its mast.
 *
 * And a little way off, a chest: tap it (under the water) and its lid
 * creaks up on a heap of gold that glints. A trophy, the first time. It
 * shuts again by itself after a while, for the next diver. Each diver's own
 * find: nothing is sent.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Builder, Clickable, noRaycast, paint, type Vec3 } from "../kit";
import { trophyEvent } from "../../trophies/trophies";
import { viewerPosition } from "../../xr/viewer";
import { noiseHit, toneHit, voice } from "../../addons/sound";
import { withCaustics } from "./caustics";
import { diving, eyeUnderSea } from "./dive";
import { bedAt, CHEST, WRECK } from "./seabed";

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** The hull's size: length, beam and depth amidships, metres. */
const LENGTH = 8.5;
const BEAM = 2.1;
const DEPTH = 0.95;
/** How far it lies over on its side, and down into the sand. */
const ROLL = 0.5;
const SUNK = 0.38;
/** Seconds the chest stays open. */
const OPEN_FOR = 25;

/** Where on the hull: `t` along it (-1 bow to 1 stern), `s` up its side
 *  (0 keel to 1 gunwale), `side` which side. Double-ended, its ends
 *  sweeping up. */
function hullPoint(t: number, s: number, side: number, out: THREE.Vector3) {
  const half = (BEAM / 2) * Math.pow(Math.max(0, 1 - t * t), 0.55);
  const sheer = DEPTH + 0.55 * Math.pow(Math.abs(t), 3);
  const a = (s * Math.PI) / 2;
  return out.set(side * half * Math.sin(a), sheer * (1 - Math.cos(a)) * 0.9 + 0.05 * s, (t * LENGTH) / 2);
}

/** The planking: a skin over the ribs, with gaps where it's rotted away. */
function buildHull(): THREE.BufferGeometry {
  const r = seeded(808);
  const LONG = 26;
  const UP = 7;
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  const p = new THREE.Vector3();
  const wood = new THREE.Color("#4a3a2a");
  const weed = new THREE.Color("#4a5a32");
  const c = new THREE.Color();
  for (const side of [1, -1]) {
    const first = pos.length / 3;
    for (let i = 0; i <= LONG; i++)
      for (let j = 0; j <= UP; j++) {
        hullPoint((i / LONG) * 2 - 1, j / UP, side, p);
        pos.push(p.x, p.y, p.z);
        // Darker low down, a green bloom of weed toward the gunwale, plank by plank.
        c.copy(wood).multiplyScalar(0.7 + 0.35 * (j % 2) * 0.5 + 0.2 * r()).lerp(weed, Math.max(0, j / UP - 0.4) * 0.8 * r());
        col.push(c.r, c.g, c.b);
      }
    for (let i = 0; i < LONG; i++)
      for (let j = 0; j < UP; j++) {
        // Rotted through: more on the side that's up, toward its middle.
        const t = (i / LONG) * 2 - 1;
        if (r() < (side > 0 ? 0.28 : 0.1) * (1 - t * t) + 0.02) continue;
        const a = first + i * (UP + 1) + j;
        const b = a + UP + 1;
        if (side > 0) index.push(a, b, a + 1, a + 1, b, b + 1);
        else index.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** The ribs, the keel and the posts at each end; the cargo round it. In
 *  the hull's own frame (y up from its keel, z along it). */
function buildFrame(): THREE.BufferGeometry {
  const b = new Builder();
  const r = seeded(77);
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (let i = -6; i <= 6; i++) {
    const t = i / 7;
    for (const side of [1, -1]) {
      // A few broken off short.
      const top = r() < 0.2 ? 0.55 : 1.04;
      for (let k = 0; k < 4; k++) {
        hullPoint(t, (k / 4) * top, side, p);
        hullPoint(t, ((k + 1) / 4) * top, side, q);
        b.bar([p.x * 0.96, p.y + 0.02, p.z], [q.x * 0.96, q.y + 0.02, q.z], 0.04, "#3a2c20", 4);
      }
    }
  }
  // The keel, and the stem and stern posts curling up.
  b.bar([0, 0.02, -LENGTH / 2], [0, 0.02, LENGTH / 2], 0.07, "#2e241a", 5);
  for (const end of [-1, 1]) {
    hullPoint(end * 0.97, 1, 1, p);
    b.bar([0, 0.02, (end * LENGTH) / 2], [0, p.y + 0.5, end * (LENGTH / 2 + 0.4)], 0.06, "#2e241a", 5);
  }
  // Thwarts: the cross beams, two still in place.
  for (const t of [-0.35, 0.3]) {
    hullPoint(t, 0.9, 1, p);
    b.box([p.x * 2, 0.07, 0.16], [0, p.y, p.z], "#3a2c20");
  }
  // Growth on it: sponges and little corals along the side that's up.
  for (let k = 0; k < 14; k++) {
    hullPoint(r() * 1.6 - 0.8, 0.7 + r() * 0.3, 1, p);
    const s = 0.08 + r() * 0.12;
    const c = ["#d9775c", "#e8c45a", "#b86aa8", "#6fbfae", "#8a5a4a"][Math.floor(r() * 5)];
    b.raw(new THREE.IcosahedronGeometry(s, 1).scale(1, 0.7, 1).translate(p.x + 0.05, p.y + s * 0.4, p.z), c);
  }
  return b.build();
}

/** A tapayan: a big round earthenware jar with a short neck; `broken` is
 *  its lower half only. */
function jar(b: Builder, at: Vec3, size: number, lie: number, turn: number, broken: boolean, color: string) {
  const points: THREE.Vector2[] = [];
  const steps = broken ? 6 : 12;
  for (let i = 0; i <= steps; i++) {
    const f = i / 12;
    const r = f < 0.82 ? 0.28 * Math.sin(0.35 + f * 2.6) + 0.05 : 0.11 + (f - 0.82) * 0.25;
    points.push(new THREE.Vector2(Math.max(0.02, r) * size, f * 0.75 * size));
  }
  const g = new THREE.LatheGeometry(points, 12);
  g.rotateZ(lie).rotateY(turn).translate(...at);
  b.raw(g, color);
}

function buildCargo(): THREE.BufferGeometry {
  const b = new Builder();
  const r = seeded(4242);
  const place = (d: number, a: number): Vec3 => {
    const x = WRECK.at[0] + Math.cos(a) * d;
    const z = WRECK.at[1] + Math.sin(a) * d;
    return [x, bedAt(x, z), z];
  };
  for (let k = 0; k < 11; k++) {
    const at = place(1.8 + r() * 3.2, r() * Math.PI * 2);
    const lying = r() < 0.6;
    jar(b, [at[0], at[1] + (lying ? 0.2 : -0.05), at[2]], 0.8 + r() * 0.5, lying ? Math.PI / 2 : 0, r() * Math.PI * 2, r() < 0.35, r() < 0.5 ? "#6a4a30" : "#7a5a3a");
  }
  // Plates, blue and white, half in the sand.
  for (let k = 0; k < 16; k++) {
    const at = place(1 + r() * 4, r() * Math.PI * 2);
    b.raw(new THREE.CylinderGeometry(0.12, 0.09, 0.02, 12).rotateX((r() - 0.5) * 0.6).translate(at[0], at[1] + 0.01, at[2]), r() < 0.6 ? "#d8dce8" : "#4a6ab8");
  }
  // The mast, snapped, lying off its bow.
  const m0 = place(3.6, WRECK.yaw + Math.PI * 0.9);
  const m1 = place(7.4, WRECK.yaw + Math.PI * 0.82);
  b.bar([m0[0], m0[1] + 0.08, m0[2]], [m1[0], m1[1] + 0.08, m1[2]], 0.09, "#3a2c20", 6);
  return b.build();
}

/** The chest: a box bound in iron, and its lid (hinged at its back edge). */
function buildChest() {
  const base = new Builder();
  base.box([0.72, 0.36, 0.44], [0, 0.18, 0], "#5a3a22");
  for (const x of [-0.27, 0, 0.27]) base.box([0.05, 0.37, 0.45], [x, 0.18, 0], "#2a2a2e");
  base.box([0.1, 0.1, 0.03], [0, 0.3, 0.23], "#8a7a3a");
  const lid = new Builder();
  // A half round along x, domed up, its back edge on the hinge.
  const top = new THREE.CylinderGeometry(0.22, 0.22, 0.72, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.55, 1);
  lid.raw(top.translate(0, 0, 0.22), "#5a3a22");
  for (const x of [-0.27, 0, 0.27]) lid.raw(new THREE.CylinderGeometry(0.225, 0.225, 0.05, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.56, 1).translate(x, 0, 0.22), "#2a2a2e");
  // The gold inside: a heap of coins, and a cup on top.
  const gold = new Builder();
  const r = seeded(9);
  for (let k = 0; k < 40; k++) gold.raw(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 10).rotateX((r() - 0.5) * 1.2).rotateZ((r() - 0.5) * 1.2).translate((r() - 0.5) * 0.55, 0.3 + r() * 0.08 - Math.abs(r() - 0.5) * 0.06, (r() - 0.5) * 0.3), "#e8b830");
  gold.cylinder(0.05, 0.03, 0.12, [0.12, 0.42, 0.02], "#f0c840", undefined, 10);
  return { base: base.build(), lid: lid.build(), gold: gold.build() };
}

/** Its lid creaking up, and the glint of what's inside. */
function playChest() {
  const v = voice(0.8, undefined, 10, 2.5);
  if (!v) return;
  noiseHit(v, { frequency: 260, sweepTo: 180, duration: 0.7, gain: 0.25, type: "bandpass", q: 6 });
  for (let i = 0; i < 6; i++) toneHit(v, { frequency: 1300 + i * 260, duration: 0.5, gain: 0.05, type: "sine", delay: 0.45 + i * 0.08 });
}

export function Wreck() {
  const parts = useMemo(() => {
    const chest = buildChest();
    return {
      hull: buildHull(),
      frame: buildFrame(),
      cargo: buildCargo(),
      chest,
      hullMaterial: withCaustics(paint({ side: THREE.DoubleSide })),
      woodMaterial: withCaustics(paint()),
      goldMaterial: withCaustics(paint({ emissive: new THREE.Color("#6a4a08") })),
    };
  }, []);
  useEffect(
    () => () => {
      parts.hull.dispose();
      parts.frame.dispose();
      parts.cargo.dispose();
      parts.chest.base.dispose();
      parts.chest.lid.dispose();
      parts.chest.gold.dispose();
      parts.hullMaterial.dispose();
      parts.woodMaterial.dispose();
      parts.goldMaterial.dispose();
    },
    [parts]
  );
  const group = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Group>(null);
  const openedAt = useRef(-Infinity);
  const lift = useRef(0);
  const time = useRef(0);
  const eye = useMemo(() => new THREE.Vector3(), []);

  const open = () => {
    // Only from under the water (it's hidden from above, but a tap can still find it).
    if (!diving.get().under || time.current - openedAt.current < OPEN_FOR) return;
    openedAt.current = time.current;
    playChest();
    trophyEvent("dive.treasure");
  };

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    time.current += dt;
    const under = eyeUnderSea(viewerPosition(state.camera, eye));
    if (group.current) group.current.visible = under;
    if (!under) return;
    const isOpen = time.current - openedAt.current < OPEN_FOR;
    lift.current += ((isOpen ? 1 : 0) - lift.current) * (1 - Math.exp(-dt * (isOpen ? 1.6 : 2.5)));
    if (lid.current) lid.current.rotation.x = -1.75 * lift.current;
    // The gold catches the light as the water above it moves.
    parts.goldMaterial.emissive.setRGB(0.42, 0.29, 0.04).multiplyScalar(0.5 + 0.5 * lift.current * (0.7 + 0.3 * Math.sin(time.current * 3.1)));
  });

  const [wx, wz] = WRECK.at;
  const [cx, cz] = CHEST.at;
  return (
    <group ref={group} visible={false} userData={{ navIgnore: true }}>
      <group position={[wx, bedAt(wx, wz) - SUNK, wz]} rotation={[0, WRECK.yaw, ROLL]}>
        <mesh geometry={parts.hull} material={parts.hullMaterial} raycast={noRaycast} />
        <mesh geometry={parts.frame} material={parts.woodMaterial} raycast={noRaycast} />
      </group>
      <mesh geometry={parts.cargo} material={parts.woodMaterial} raycast={noRaycast} />
      <group position={[cx, bedAt(cx, cz) - 0.06, cz]} rotation={[0.08, CHEST.yaw, -0.05]}>
        <Clickable onClick={open}>
          <mesh geometry={parts.chest.base} material={parts.woodMaterial} />
          <group ref={lid} position={[0, 0.36, -0.22]}>
            <mesh geometry={parts.chest.lid} material={parts.woodMaterial} />
          </group>
        </Clickable>
        <mesh geometry={parts.chest.gold} material={parts.goldMaterial} raycast={noRaycast} />
      </group>
    </group>
  );
}
