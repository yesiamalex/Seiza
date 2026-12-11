/**
 * Flames, for a torch or a campfire: each a teardrop of fire (a bulb low
 * down, a tip that curls), glowing from deep orange at its root through
 * yellow to nothing at the tip, so the additive blend leaves soft edges
 * rather than a cone's hard ones. A fire is a few of them merged into one
 * geometry, one draw call; they lick and sway in the vertex shader from a
 * single shared clock (`tickFlames`), so a whole row of torches costs the
 * CPU one number a frame.
 */
import * as THREE from "three";

export interface Tongue {
  /** Its root, in the geometry's space. */
  at: [number, number, number];
  /** Widest radius, and height. */
  radius: number;
  height: number;
  /** Root colour, and the bright one it rises into. */
  base: string;
  bright: string;
  /** A lean (radians, about x and z) and which way the tip curls. */
  lean?: [number, number];
  /** Its own phase in the flicker, so no two move together. */
  phase?: number;
}

/** Seven rings of seven: about fifty vertices a tongue, indexed. */
const RINGS = 6;
const SIDES = 7;

/** One teardrop: its vertices (position, colour, and height fraction, phase and height for the shader) and triangles. */
function tongue(t: Tongue, out: { pos: number[]; col: number[]; flame: number[]; index: number[] }) {
  const base = new THREE.Color(t.base);
  const bright = new THREE.Color(t.bright);
  const c = new THREE.Color();
  const lean = new THREE.Euler(t.lean?.[0] ?? 0, 0, t.lean?.[1] ?? 0);
  const v = new THREE.Vector3();
  const ring = (k: number) => {
    const f = k / RINGS;
    // Widest about a third of the way up, rounded below, drawn to a point above.
    const s = Math.pow(f, 0.62);
    const r = t.radius * Math.pow(Math.sin(Math.PI * s), 0.85) * (1 - 0.25 * f);
    // Root to bright by the middle; past that it thins to nothing (additive: transparent).
    const fade = f < 0.55 ? 1 : Math.max(0, 1 - (f - 0.55) / 0.45) ** 1.4;
    c.copy(base).lerp(bright, Math.min(1, f / 0.55)).multiplyScalar(fade * (0.75 + 0.25 * Math.min(1, f * 3)));
    return Array.from({ length: SIDES }, (_, j) => {
      const a = (j / SIDES) * Math.PI * 2;
      // The tip curls a little, the way a flame's does in air.
      v.set(Math.cos(a) * r + 0.18 * t.height * f ** 3, f * t.height, Math.sin(a) * r).applyEuler(lean);
      return { p: [v.x + t.at[0], v.y + t.at[1], v.z + t.at[2]], c: [c.r, c.g, c.b], f };
    });
  };
  const phase = t.phase ?? 0;
  const first = out.pos.length / 3;
  for (let k = 0; k <= RINGS; k++)
    for (const q of ring(k)) {
      out.pos.push(...q.p);
      out.col.push(...q.c);
      out.flame.push(q.f, phase, t.height);
    }
  const at = (k: number, j: number) => first + k * SIDES + (j % SIDES);
  for (let k = 0; k < RINGS; k++) for (let j = 0; j < SIDES; j++) out.index.push(at(k, j), at(k, j + 1), at(k + 1, j + 1), at(k, j), at(k + 1, j + 1), at(k + 1, j));
}

/** Several tongues, one geometry. */
export function flameGeometry(tongues: Tongue[]): THREE.BufferGeometry {
  const out = { pos: [] as number[], col: [] as number[], flame: [] as number[], index: [] as number[] };
  for (const t of tongues) tongue(t, out);
  const g = new THREE.BufferGeometry();
  g.setIndex(out.index);
  g.setAttribute("position", new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(out.col, 3));
  g.setAttribute("aFlame", new THREE.Float32BufferAttribute(out.flame, 3));
  g.computeBoundingSphere();
  if (g.boundingSphere) g.boundingSphere.radius += 0.1;
  return g;
}

/** A torch's: a few small flames about the
 *  middle one, leaning out, a pale core inside. Its root at the origin. */
export function torchFlames(at: [number, number, number], size = 1, seed = 0): Tongue[] {
  const [x, y, z] = at;
  return [
    { at: [x, y, z], radius: 0.075 * size, height: 0.3 * size, base: "#b8300a", bright: "#ff8a2a", phase: seed },
    { at: [x + 0.03 * size, y, z - 0.01 * size], radius: 0.04 * size, height: 0.17 * size, base: "#b8380c", bright: "#ff7a22", lean: [0.2, -0.35], phase: seed + 2.1 },
    { at: [x - 0.025 * size, y, z + 0.02 * size], radius: 0.035 * size, height: 0.14 * size, base: "#a8300a", bright: "#ff7020", lean: [-0.3, 0.3], phase: seed + 4.2 },
    { at: [x, y + 0.01 * size, z], radius: 0.04 * size, height: 0.17 * size, base: "#ff9a30", bright: "#ffd27a", phase: seed + 1.3 },
  ];
}

const time = { value: 0 };

/** The material every flame shares: vertex colours, added to what's
 *  behind (so they glow and never sort badly), never lit, moving. */
export function flameMaterial(brightness = 1): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(brightness), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFlameTime = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aFlame;\nuniform float uFlameTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          // Higher up, more movement: the root holds, the tip licks and sways.
          float h = aFlame.x;
          float ph = aFlame.y;
          float tall = aFlame.z;
          float w = h * h * tall;
          transformed.x += (sin(uFlameTime * 6.3 + ph + h * 3.0) * 0.55 + sin(uFlameTime * 13.1 + ph * 1.7) * 0.25) * w * 0.32;
          transformed.z += cos(uFlameTime * 7.4 + ph * 1.3 + h * 2.4) * w * 0.26;
          transformed.y += (sin(uFlameTime * 9.7 + ph * 2.1) * 0.5 + 0.5) * h * tall * 0.16;
        }`
      );
  };
  m.customProgramCacheKey = () => "seiza-flame";
  return m;
}

/** Once a frame, from whoever draws flames (it's the same clock for all). */
export function tickFlames(seconds: number) {
  time.value = seconds;
}
