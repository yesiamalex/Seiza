// The shrine's temizuya: where you rinse your hands and mouth before you
// pray. A stone basin of clear water on a stone footing, a bamboo spout
// running into it, three ladles resting on a bamboo rack across it, under
// a small timber pavilion with a gabled roof of dark tiles. Click it and
// your avatar does the rite, step by step (TemizuyaRite.tsx).
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { track } from "../../../src/analytics/track";
import { Builder, Clickable, noRaycast, paint } from "../../seisugbo/client/kit";
import { TEMIZUYA, Y } from "./plan";
import { beginRite } from "./TemizuyaRite";

const STONE = "#9c988f";
const STONE_DARK = "#7f7b73";
const WOOD = "#7a4f2e";
const WOOD_DARK = "#5b3a22";
const BAMBOO = "#8aa94f";
const TILE = "#3c3f44";

/** Built facing +z (the path), at the origin; placed and turned by TEMIZUYA. */
function build() {
  const b = new Builder();
  // The stone footing, and the basin on it: a thick-walled trough.
  b.box([1.7, 0.12, 1.2], [0, 0.06, 0], STONE_DARK);
  const L = 1.05;
  const W = 0.55;
  const H = 0.55;
  const wall = 0.1;
  const top = 0.12 + H;
  b.box([L, 0.12, W], [0, 0.18, 0], STONE);
  b.box([L, H - 0.12, wall], [0, 0.12 + 0.12 + (H - 0.12) / 2, W / 2 - wall / 2], STONE);
  b.box([L, H - 0.12, wall], [0, 0.12 + 0.12 + (H - 0.12) / 2, -W / 2 + wall / 2], STONE);
  b.box([wall, H - 0.12, W - wall * 2], [L / 2 - wall / 2, 0.12 + 0.12 + (H - 0.12) / 2, 0], STONE);
  b.box([wall, H - 0.12, W - wall * 2], [-L / 2 + wall / 2, 0.12 + 0.12 + (H - 0.12) / 2, 0], STONE);
  // A carved rim round its top, a little proud: round the edge only. (It was
  // one solid slab over the whole top, a lid over the water.) A lip a
  // centimetre over the water inside, so its inner faces never lie in the
  // walls' (they flickered, the two the same plane).
  const rim = wall + 0.03;
  for (const z of [-1, 1]) b.box([L + 0.04, 0.04, rim], [0, top, z * (W / 2 + 0.02 - rim / 2)], "#aaa69c");
  for (const x of [-1, 1]) b.box([rim, 0.04, W + 0.04 - rim * 2], [x * (L / 2 + 0.02 - rim / 2), top, 0], "#aaa69c");
  // The spout: bamboo from a post at the back, sloping down over the water.
  b.bar([L / 2 + 0.18, 0.12, -0.05], [L / 2 + 0.18, top + 0.45, -0.05], 0.05, BAMBOO);
  b.bar([L / 2 + 0.18, top + 0.4, -0.05], [L / 2 - 0.25, top + 0.22, -0.05], 0.03, BAMBOO);
  // Its mouth: bamboo is hollow, so the cut end shows a dark bore with a
  // pale ring of wall round it, and a node (a joint) a little way up.
  {
    const mouth = new THREE.Vector3(L / 2 - 0.25, top + 0.22, -0.05);
    const along = new THREE.Vector3(-0.43, -0.18, 0).normalize();
    const aim = new THREE.Object3D();
    aim.position.copy(mouth).addScaledVector(along, 0.001);
    aim.lookAt(aim.position.clone().add(along));
    aim.updateMatrix();
    b.raw(new THREE.RingGeometry(0.02, 0.03, 16).applyMatrix4(aim.matrix), "#c9d68f");
    b.raw(new THREE.CircleGeometry(0.02, 16).applyMatrix4(aim.matrix), "#1f2416");
    const node = mouth.clone().addScaledVector(along, -0.3);
    b.bar([node.x + along.x * 0.012, node.y + along.y * 0.012, node.z], [node.x - along.x * 0.012, node.y - along.y * 0.012, node.z], 0.034, "#7a9644");
  }
  // The ladles' rack across the basin, two bamboo rails; the ladles on it.
  for (const z of [-0.08, 0.08]) b.bar([-L / 2 + 0.04, top + 0.03, z], [L / 2 - 0.04, top + 0.03, z], 0.014, BAMBOO);
  for (const x of [-0.28, 0, 0.28]) {
    b.bar([x, top + 0.05, -0.2], [x, top + 0.05, 0.26], 0.008, "#d8c49a");
    b.cylinder(0.042, 0.038, 0.06, [x, top + 0.07, -0.22], "#d8c49a", undefined, 10);
    // The water left in its cup.
    b.raw(new THREE.CircleGeometry(0.034, 12).rotateX(-Math.PI / 2).translate(x, top + 0.101, -0.22), "#6f9aa3");
  }
  // The pavilion: four posts, tie beams, and a gabled roof of dark tiles.
  const px = 0.85;
  const pz = 0.6;
  const postTop = 2.25;
  for (const [x, z] of [
    [-px, -pz],
    [px, -pz],
    [-px, pz],
    [px, pz],
  ]) {
    b.box([0.1, postTop, 0.1], [x, postTop / 2, z], WOOD);
    b.box([0.16, 0.08, 0.16], [x, 0.04, z], STONE);
  }
  for (const z of [-pz, pz]) b.box([px * 2 + 0.16, 0.1, 0.1], [0, postTop - 0.05, z], WOOD_DARK);
  for (const x of [-px, px]) b.box([0.1, 0.1, pz * 2 + 0.16], [x, postTop - 0.05, 0], WOOD_DARK);
  b.box([0.08, 0.4, 0.08], [0, postTop + 0.2, 0], WOOD);
  // The two slopes, the ridge, and the gable boards.
  const rise = 0.5;
  const run = pz + 0.32;
  const slope = Math.atan2(rise, run);
  const length = Math.hypot(rise, run);
  for (const s of [-1, 1]) {
    b.box([px * 2 + 0.6, 0.08, length], [0, postTop + rise / 2 + 0.05, (s * run) / 2], TILE, [s * slope, 0, 0]);
    // Ridges of tile along it.
    for (let k = 1; k < 4; k++) b.box([px * 2 + 0.6, 0.025, 0.04], [0, postTop + rise * (1 - k / 4) + 0.1, s * run * (k / 4)], "#2c2f33", [s * slope, 0, 0]);
  }
  b.box([px * 2 + 0.7, 0.12, 0.14], [0, postTop + rise + 0.08, 0], "#2c2f33");
  return b.build();
}

export function Temizuya() {
  const geometry = useMemo(build, []);
  const material = useMemo(() => paint(), []);
  // The water: clear, a little blue-green, catching the light; and the thin stream from the spout.
  const water = useMemo(() => new THREE.MeshPhongMaterial({ color: "#7fb9c4", transparent: true, opacity: 0.72, shininess: 120, specular: new THREE.Color("#ffffff") }), []);
  // The stream: streaks running down it (a scrolled texture), so it reads as
  // falling water rather than a glass rod.
  const flow = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    for (let y = 0; y < 64; y++) {
      const a = 0.35 + 0.45 * Math.abs(Math.sin(y * 0.55) * Math.sin(y * 0.21));
      ctx.fillStyle = `rgba(235,250,255,${a.toFixed(3)})`;
      ctx.fillRect(0, y, 16, 1);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 3);
    return t;
  }, []);
  const stream = useMemo(() => new THREE.MeshBasicMaterial({ color: "#e6f7ff", map: flow, transparent: true, opacity: 0.75, depthWrite: false }), [flow]);
  // Where it falls in: rings spreading out and fading, one after another.
  const rings = useMemo(() => [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: "#eaf8ff", transparent: true, opacity: 0, depthWrite: false })), []);
  const ringMeshes = useRef<(THREE.Mesh | null)[]>([]);
  const surface = useRef<THREE.Mesh>(null);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      water.dispose();
      stream.dispose();
      flow.dispose();
      rings.forEach((r) => r.dispose());
    },
    [geometry, material, water, stream, flow, rings]
  );
  // A gentle ripple where the stream falls in.
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (surface.current) surface.current.position.y = 0.12 + 0.48 + 0.0025 * Math.sin(t * 6);
    flow.offset.y = (t * 2.2) % 1;
    ringMeshes.current.forEach((mesh, i) => {
      if (!mesh) return;
      const life = (t * 0.8 + i / 3) % 1;
      mesh.scale.setScalar(0.25 + life * 3.2);
      rings[i].opacity = 0.45 * (1 - life) * Math.min(1, life * 6);
    });
  });
  // Your avatar does the rite, step by step (TemizuyaRite.tsx).
  const rinse = () => {
    track("shrine.temizuya", "Rinsed hands at the temizuya");
    beginRite();
  };
  return (
    <group position={[TEMIZUYA.x, Y, TEMIZUYA.z]} rotation-y={TEMIZUYA.yaw}>
      <mesh geometry={geometry} material={material} castShadow receiveShadow userData={{ navIgnore: true }} />
      <mesh ref={surface} position={[0, 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]} material={water} raycast={noRaycast} userData={{ navIgnore: true }}>
        <planeGeometry args={[0.85, 0.35]} />
      </mesh>
      {/* From the spout's mouth (0.89 up) to the water (0.6), thinning as it falls. */}
      <mesh position={[1.05 / 2 - 0.255, 0.745, -0.05]} material={stream} raycast={noRaycast} userData={{ navIgnore: true }}>
        <cylinderGeometry args={[0.014, 0.008, 0.29, 8, 1, true]} />
      </mesh>
      {rings.map((m, i) => (
        <mesh key={i} ref={(el) => (ringMeshes.current[i] = el)} position={[1.05 / 2 - 0.255, 0.604, -0.05]} rotation={[-Math.PI / 2, 0, 0]} material={m} raycast={noRaycast} userData={{ navIgnore: true }}>
          <ringGeometry args={[0.03, 0.036, 24]} />
        </mesh>
      ))}
      <Clickable onClick={rinse}>
        <mesh position={[0, 0.6, 0]} visible={false} userData={{ navIgnore: true }}>
          <boxGeometry args={[1.3, 1.0, 0.9]} />
          <meshBasicMaterial />
        </mesh>
      </Clickable>
    </group>
  );
}
