import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { CAMPFIRE, coastX, FIELD, GROUNDS, meadowHeight, OUTDOOR, OUTER_GROUND_Y, POND_CENTER, POND_WATER_RADIUS, GARDEN_STEPS, inTreeClearing, TENT, type Rect } from "./layout";
import { nearestSolidIn } from "./solidRay";
import { useGraphicsLevel, type GraphicsLevel } from "./graphics";
import { getAddonAvatar, LOCAL_AVATAR } from "../addons/avatars";

/**
 * Real grass on the lawn: tufts of blades over the meadow and the grounds
 * round the house, swaying in the wind, bending away from your feet, and
 * shrinking away into the ground texture with distance (so nothing far off
 * shimmers). One instanced draw, unlit like the ground under it and tinted
 * the same (Outdoors.tsx hands it the ground's colour each frame).
 *
 * Only where the lawn is bare: a world's street, a stage, a cottage's
 * floor, a path, anything solid lying on the ground there, is found with a
 * short ray down at each tuft, a few hundred a frame in the background
 * once the world's things are in, and the grass stays off it.
 */

/** Tufts a square metre, and the most there are, by graphics level. */
const DENSITY: Record<GraphicsLevel, { perSquareMetre: number; most: number }> = {
  high: { perSquareMetre: 2.4, most: 6000 },
  medium: { perSquareMetre: 1.3, most: 3000 },
  low: { perSquareMetre: 0, most: 0 },
};
/** Where the grass thins into the ground texture, metres from you. */
const FADE = { from: 16, to: 28 };
const BLADES = 6;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One tuft: a few blades from one spot, leaning out, curving, each two
 *  segments to a point; dark at the root and lighter toward the tip. Its
 *  height is 1 (a tuft's scale sets it). */
function tuftGeometry(): THREE.BufferGeometry {
  const random = mulberry32(7);
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  for (let b = 0; b < BLADES; b++) {
    const angle = random() * Math.PI * 2;
    const at = [Math.cos(angle) * 0.32 * Math.sqrt(random()), Math.sin(angle) * 0.32 * Math.sqrt(random())];
    const lean = 0.15 + random() * 0.35;
    const face = random() * Math.PI;
    const tall = 0.65 + random() * 0.35;
    const width = 0.05 + random() * 0.03;
    const across = [Math.cos(face) * width, Math.sin(face) * width];
    const out = [Math.cos(angle) * lean, Math.sin(angle) * lean];
    const base = positions.length / 3;
    // Root (two), middle (two, narrower), tip (one): bent further at the top.
    const ring = (h: number, half: number, bend: number) => {
      const x = at[0] + out[0] * bend * tall;
      const z = at[1] + out[1] * bend * tall;
      return [x - across[0] * half, h * tall, z - across[1] * half, x + across[0] * half, h * tall, z + across[1] * half];
    };
    positions.push(...ring(0, 1, 0), ...ring(0.55, 0.7, 0.18), at[0] + out[0] * 0.55 * tall, tall, at[1] + out[1] * 0.55 * tall);
    const shade = 0.85 + random() * 0.3;
    for (const [k, n] of [[0.55, 2], [0.95, 2], [1.35, 1]] as const) for (let i = 0; i < n; i++) colors.push(k * shade, k * shade * (1.02 + random() * 0.04), k * shade * 0.92);
    index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** Lawn that's always lawn, before a world puts anything on it. */
function onLawn(x: number, z: number): number | null {
  const inside = (r: Rect, m = 0) => x > r.minX + m && x < r.maxX - m && z > r.minZ + m && z < r.maxZ - m;
  if (inside(OUTDOOR, -0.4)) return null;
  if (Math.hypot(x - POND_CENTER[0], z - POND_CENTER[1]) < POND_WATER_RADIUS + 1) return null;
  if (Math.abs(x - GARDEN_STEPS.x) < GARDEN_STEPS.halfWidth + 0.5 && z > GARDEN_STEPS.z - 1 && z < GARDEN_STEPS.z + 3) return null;
  if (x > coastX(z) - 1.5) return null;
  if (inTreeClearing(x, z, 0.3)) return null;
  // The camp: the ground round the fire is trodden bare, and none grows in the tent.
  if (Math.hypot(x - CAMPFIRE[0], z - CAMPFIRE[1]) < 3.6 || Math.hypot(x - TENT.x, z - TENT.z) < 2.3) return null;
  if (inside(FIELD)) return meadowHeight(x, z);
  if (GROUNDS.some((r) => inside(r))) return OUTER_GROUND_Y;
  return null;
}

interface Spot {
  x: number;
  y: number;
  z: number;
  scale: number;
  turn: number;
}

/** Where the tufts may go, jittered on a grid over the lawn. */
function spots(level: GraphicsLevel): Spot[] {
  const { perSquareMetre, most } = DENSITY[level];
  if (!perSquareMetre) return [];
  const random = mulberry32(2024);
  const step = 1 / Math.sqrt(perSquareMetre);
  const areas = [FIELD, ...GROUNDS];
  const out: Spot[] = [];
  const seen = new Set<string>();
  for (const r of areas)
    for (let x = r.minX; x < r.maxX; x += step)
      for (let z = r.minZ; z < r.maxZ; z += step) {
        const key = `${Math.round(x / step)},${Math.round(z / step)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const px = x + (random() - 0.5) * step;
        const pz = z + (random() - 0.5) * step;
        const y = onLawn(px, pz);
        if (y === null) continue;
        out.push({ x: px, y, z: pz, scale: 0.2 + random() * 0.16, turn: random() * Math.PI * 2 });
      }
  // Too many: thin evenly, the nearest the house kept first.
  if (out.length > most) {
    out.sort((a, b) => Math.hypot(a.x, a.z - 30) - Math.hypot(b.x, b.z - 30));
    out.length = most;
  }
  return out;
}

export interface GrassHandle {
  /** The ground's colour now (day, night, season), for the blades. */
  color: THREE.Color;
  /** 0 to 1: how much snow lies (the grass goes under it). */
  snow: number;
}

const solid = (m: THREE.Material) => m.visible && m.colorWrite !== false && !(m.transparent && m.opacity < 0.5);
const down = new THREE.Vector3(0, -1, 0);
const from = new THREE.Vector3();
const box = new THREE.Box3();
const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);
const scale = new THREE.Vector3();
const at = new THREE.Vector3();
/** A tuft's column, from this far above the lawn to just over it: anything
 *  lying there (a floor, a path, a wall's foot) and it's not lawn. Higher
 *  up (a roof, a tree's crown) doesn't count. */
const COLUMN = { top: 0.7, bottom: 0.025 };

export function Grass({ handle, lawn }: { handle: GrassHandle; lawn: () => THREE.Object3D[] }) {
  const level = useGraphicsLevel();
  const scene = useThree((s) => s.scene);
  const geometry = useMemo(tuftGeometry, []);
  const all = useMemo(() => spots(level), [level]);
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uFade: { value: new THREE.Vector2(FADE.from, FADE.to) }, uStep: { value: new THREE.Vector3(0, -100, 0) }, uSnow: { value: 0 } }), []);
  const material = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform float uTime;
          uniform vec2 uFade;
          uniform vec3 uStep;
          uniform float uSnow;`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          // Into the ground with distance, and under snow.
          float near = 1.0 - smoothstep(uFade.x, uFade.y, distance(root.xz, cameraPosition.xz));
          transformed.y *= near * (1.0 - uSnow);
          // The wind: a gust rolling across, and a quicker flutter; the
          // root stays put, the tip moves most.
          float h = transformed.y * transformed.y;
          float gust = sin(uTime * 1.3 - root.x * 0.18 - root.z * 0.11) * 0.5 + 0.5;
          float sway = 0.22 * gust + 0.06 * sin(uTime * 3.1 + root.x * 1.7 + root.z * 1.3);
          transformed.x += sway * h;
          transformed.z += 0.4 * sway * h;
          // Bent away from your feet, and flattened a little under them.
          vec2 away = root.xz - uStep.xz;
          float under = 1.0 - smoothstep(0.15, 0.7, length(away));
          if (under > 0.0) {
            vec2 dir = normalize(away + vec2(1e-4));
            vec3 push = (inverse(mat3(modelMatrix * instanceMatrix)) * vec3(dir.x, 0.0, dir.y));
            transformed += push * under * h * 1.6;
            transformed.y *= 1.0 - 0.45 * under;
          }`
        );
    };
    return m;
  }, [uniforms]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  /** Which spots are clear lawn: worked through a slice a frame, again
   *  whenever the world's things change. */
  const check = useRef({ next: 0, things: [] as THREE.Mesh[], boxes: [] as THREE.Box3[], count: -1, clear: new Uint8Array(0), at: 0, settled: false });
  useEffect(() => {
    check.current = { next: 0, things: [], boxes: [], count: -1, clear: new Uint8Array(all.length), at: 0, settled: false };
  }, [all]);

  /** The solid things near the ground anywhere over the lawn (not the lawn,
   *  not the grass, not people). */
  const gather = () => {
    const skip = new Set<THREE.Object3D>([...lawn(), ...(mesh.current ? [mesh.current] : [])]);
    const things: THREE.Mesh[] = [];
    const boxes: THREE.Box3[] = [];
    let count = 0;
    scene.traverse((o) => {
      count++;
      const m = o as THREE.Mesh;
      if (!m.isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh || skip.has(o) || !m.geometry) return;
      for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return;
      const materials = Array.isArray(m.material) ? m.material : [m.material];
      if (!materials.some((x) => x && solid(x))) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld);
      // Near the lawn's level, over the lawn's area.
      if (box.min.y > OUTER_GROUND_Y + COLUMN.top || box.max.y < -1.2) return;
      if (box.max.x < -45 || box.min.x > 45 || box.max.z < 0 || box.min.z > 80) return;
      things.push(m);
      boxes.push(box.clone());
    });
    return { things, boxes, count };
  };

  useFrame(({ clock }, delta) => {
    uniforms.uTime.value = clock.elapsedTime % 1000;
    uniforms.uSnow.value = handle.snow;
    // Where your feet are (your avatar's), for the grass to bend away from.
    const me = getAddonAvatar(LOCAL_AVATAR)?.scene;
    if (me) me.getWorldPosition(uniforms.uStep.value);
    material.color.copy(handle.color);
    const target = mesh.current;
    if (!target || !all.length) return;
    const c = check.current;
    // Every few seconds, see whether the world's things have changed.
    c.at += delta;
    if (c.settled && c.at < 4) return;
    if (c.at >= 4 || c.count < 0) {
      c.at = 0;
      const { things, boxes, count } = gather();
      if (count === c.count && c.settled) return;
      if (count !== c.count) {
        c.count = count;
        c.things = things;
        c.boxes = boxes;
        c.next = 0;
        c.settled = false;
      }
    }
    // A slice of the spots this frame, no more than a few milliseconds.
    const until = performance.now() + 2.5;
    while (c.next < all.length && performance.now() < until) {
      for (let k = 0; k < 64 && c.next < all.length; k++, c.next++) {
        const s = all[c.next];
        from.set(s.x, s.y + COLUMN.top, s.z);
        const near: THREE.Mesh[] = [];
        c.boxes.forEach((b, i) => {
          if (s.x >= b.min.x - 0.1 && s.x <= b.max.x + 0.1 && s.z >= b.min.z - 0.1 && s.z <= b.max.z + 0.1) near.push(c.things[i]);
        });
        c.clear[c.next] = near.length === 0 || nearestSolidIn(near, from, down, 0, COLUMN.top - COLUMN.bottom, solid) === Infinity ? 1 : 0;
      }
    }
    if (c.next < all.length) return;
    // All checked: lay the clear ones out.
    let n = 0;
    all.forEach((s, i) => {
      if (!c.clear[i]) return;
      quaternion.setFromAxisAngle(up, s.turn);
      matrix.compose(at.set(s.x, s.y, s.z), quaternion, scale.setScalar(s.scale));
      target.setMatrixAt(n++, matrix);
    });
    target.count = n;
    target.instanceMatrix.needsUpdate = true;
    c.settled = true;
    c.at = 0;
  });

  if (!all.length) return null;
  return (
    <instancedMesh
      ref={(m) => {
        mesh.current = m;
        if (m) {
          m.count = 0;
          // Its bounds don't cover the instances: never culled.
          m.frustumCulled = false;
        }
      }}
      args={[geometry, material, all.length]}
      userData={{ navIgnore: true, clickThrough: true }}
      raycast={() => {}}
      renderOrder={-1}
    />
  );
}
