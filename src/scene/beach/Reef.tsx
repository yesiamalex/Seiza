/**
 * A reef off the resort, on the slope past the shallows where the water
 * clears to show it: corals (branching, brain, fan, tube sponges), sea grass,
 * starfish; and schools of little reef fish circling over them (the pond's
 * koi, their shape, in the reef's colours). The corals are one mesh; the
 * fish one instanced mesh, every fish one draw together.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Builder, noRaycast, paint } from "../kit";
import { coastX, SHORE, shoreY } from "../layout";
import { withCaustics } from "./caustics";

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
/** The bed's height `d` metres seaward of the sand's top at `z`. */
const bedAt = (x: number, z: number) => shoreY(Math.max(0, x - coastX(z)));

/** The reef's patches: where along the coast, how far out (metres from the sand's top), how wide. */
const PATCHES = [
  { z: 40, d: 26, r: 5 },
  { z: 48, d: 30, r: 6 },
  { z: 58, d: 27, r: 5 },
  { z: 66, d: 32, r: 6 },
  { z: 74, d: 25, r: 4 },
];

function buildCorals() {
  const b = new Builder();
  const r = seeded(77);
  const CORAL = ["#e8745a", "#f29ac0", "#c45ab8", "#f2c94c", "#6fc7b8", "#e85a5a", "#b8d86a"];
  for (const p of PATCHES)
    for (let k = 0; k < 16; k++) {
      const a = r() * Math.PI * 2;
      const rr = Math.sqrt(r()) * p.r;
      const z = p.z + Math.sin(a) * rr;
      const x = coastX(z) + p.d + Math.cos(a) * rr;
      const y = bedAt(x, z);
      const c = CORAL[Math.floor(r() * CORAL.length)];
      const kind = r();
      if (kind < 0.3) {
        // Branching: a few stubby arms up from a knot.
        for (let n = 0; n < 5; n++) {
          const t = r() * Math.PI * 2;
          const lean = 0.25 + r() * 0.45;
          const len = 0.25 + r() * 0.3;
          const tip = new THREE.Vector3(x + Math.cos(t) * Math.sin(lean) * len, y + Math.cos(lean) * len, z + Math.sin(t) * Math.sin(lean) * len);
          b.bar([x, y, z], [tip.x, tip.y, tip.z], 0.035, c);
          b.raw(new THREE.SphereGeometry(0.05, 6, 4).translate(tip.x, tip.y, tip.z), c);
        }
      } else if (kind < 0.5) {
        // Brain coral: a squat dome, its grooves.
        const s = 0.25 + r() * 0.25;
        const g = new THREE.SphereGeometry(s, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.65, 1);
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const wob = 1 + 0.06 * Math.sin(pos.getX(i) * 30) * Math.sin(pos.getZ(i) * 30);
          pos.setXYZ(i, pos.getX(i) * wob, pos.getY(i) * wob, pos.getZ(i) * wob);
        }
        g.computeVertexNormals();
        b.raw(g.translate(x, y - 0.02, z), c);
      } else if (kind < 0.68) {
        // A sea fan: a flat lace standing up, facing along the coast.
        const fan = new THREE.CircleGeometry(0.4 + r() * 0.25, 10, 0, Math.PI).rotateY(r() * Math.PI).translate(x, y, z);
        b.raw(fan, c);
        b.raw(fan.clone().rotateY(0).scale(1, 1, 1), c);
      } else if (kind < 0.84) {
        // Tube sponges: a cluster of open pipes.
        for (let n = 0; n < 4; n++) b.cylinder(0.05, 0.06, 0.2 + r() * 0.35, [x + (r() - 0.5) * 0.25, y + 0.15, z + (r() - 0.5) * 0.25], c, undefined, 8);
      } else {
        // Sea grass: blades swaying (the water's still; they lean).
        for (let n = 0; n < 7; n++) b.bar([x + (r() - 0.5) * 0.4, y, z + (r() - 0.5) * 0.4], [x + (r() - 0.5) * 0.6, y + 0.35 + r() * 0.3, z + (r() - 0.5) * 0.6], 0.012, "#4f8a4a");
      }
      // Now and then a starfish on the sand between.
      if (r() < 0.25) {
        const sx = x + (r() - 0.5) * 1.5;
        const sz = z + (r() - 0.5) * 1.5;
        const sy = bedAt(sx, sz) + 0.01;
        for (let n = 0; n < 5; n++) b.box([0.13, 0.02, 0.035], [sx + Math.cos((n * Math.PI * 2) / 5) * 0.06, sy, sz + Math.sin((n * Math.PI * 2) / 5) * 0.06], "#e8742a", [0, -(n * Math.PI * 2) / 5, 0]);
      }
    }
  return b.build();
}

/** A little fish: the koi's body and tail, in miniature (the pond's shape). */
function fishGeometry() {
  const body = new THREE.SphereGeometry(1, 8, 6).scale(0.035, 0.05, 0.11);
  const tail = new THREE.ConeGeometry(0.04, 0.07, 4).rotateX(Math.PI / 2).scale(0.3, 1, 1).translate(0, 0, 0.13);
  const g = mergeGeometries([body.toNonIndexed(), tail.toNonIndexed()])!;
  body.dispose();
  tail.dispose();
  return g;
}

/** The schools: each round a patch, its count, colour, speed and depth. */
const SCHOOLS = PATCHES.map((p, i) => ({ p, count: 10 + (i % 3) * 4, color: ["#ffd23a", "#38c6ff", "#ff8a3a", "#f2efe6", "#7cf0b0"][i], speed: 0.35 + (i % 2) * 0.15, lift: 0.5 + (i % 3) * 0.2 }));

export function Reef() {
  const corals = useMemo(buildCorals, []);
  const coralMaterial = useMemo(() => withCaustics(paint({ side: THREE.DoubleSide, emissive: new THREE.Color("#1a1210") })), []);
  const fish = useMemo(() => {
    const total = SCHOOLS.reduce((t, s) => t + s.count, 0);
    const mesh = new THREE.InstancedMesh(fishGeometry(), new THREE.MeshLambertMaterial({ color: "#ffffff" }), total);
    let i = 0;
    for (const s of SCHOOLS)
      for (let k = 0; k < s.count; k++, i++) mesh.setColorAt(i, new THREE.Color(s.color).offsetHSL((k % 3) * 0.02, 0, (k % 4) * 0.04 - 0.06));
    mesh.frustumCulled = false;
    mesh.userData.navIgnore = true;
    mesh.raycast = noRaycast;
    return mesh;
  }, []);
  useEffect(
    () => () => {
      corals.dispose();
      coralMaterial.dispose();
      fish.geometry.dispose();
      (fish.material as THREE.Material).dispose();
    },
    [corals, coralMaterial, fish]
  );
  // Each school circling its patch, fish strung round the loop, a wobble each.
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const at = useMemo(() => new THREE.Vector3(), []);
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const time = useRef(0);
  useFrame((_, delta) => {
    time.current += Math.min(delta, 0.1);
    const t = time.current;
    let i = 0;
    for (const s of SCHOOLS) {
      const cz = s.p.z;
      const cx = coastX(cz) + s.p.d;
      const R = s.p.r * 0.55;
      for (let k = 0; k < s.count; k++, i++) {
        const a = t * s.speed + (k / s.count) * Math.PI * 1.2 + Math.sin(k * 7.3) * 0.15;
        const rr = R + Math.sin(k * 3.1 + t * 0.7) * 0.6;
        at.set(cx + Math.cos(a) * rr, 0, cz + Math.sin(a) * rr);
        at.y = Math.min(SHORE.seaY - 0.25, bedAt(at.x, at.z) + s.lift + 0.15 * Math.sin(t * 1.3 + k));
        // Facing along the loop, the tail swishing.
        q.setFromAxisAngle(up, -a + Math.PI + 0.25 * Math.sin(t * 9 + k));
        fish.setMatrixAt(i, m.compose(at, q, one));
      }
    }
    fish.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <mesh geometry={corals} material={coralMaterial} raycast={noRaycast} userData={{ navIgnore: true }} />
      <primitive object={fish} />
    </>
  );
}
