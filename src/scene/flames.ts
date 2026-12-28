/**
 * Flames, for a torch or a campfire: each a teardrop of fire (a bulb low
 * down, a tip that curls), glowing from deep orange at its root through
 * yellow to nothing at the tip, so the additive blend leaves soft edges
 * rather than a cone's hard ones. A fire is a few of them merged into one
 * geometry, one draw call; they lick and sway in the vertex shader from a
 * single shared clock (`tickFlames`), so a whole row of torches costs the
 * CPU one number a frame.
 *
 * The movement: waves that start at the root and climb to the tip, a slow
 * stretch and sink of each tongue, a flicker of its own, and now and then
 * the tip parting from the rest and rising away. Each is softer at its
 * edges than where you look into it, so it reads as a body of fire.
 *
 * Above the flames, sparks and smoke (`risingGeometry`, `risingMaterial`):
 * one point cloud each, every point's whole life worked out in the shader
 * from the same clock, so they cost nothing on the CPU either.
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
  // For the soft edges: how squarely each bit faces you.
  g.computeVertexNormals();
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
      .replace("#include <common>", "#include <common>\nattribute vec3 aFlame;\nuniform float uFlameTime;\nvarying vec2 vFlame;\nvarying float vFacing;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          // Higher up, more movement: the root holds, the tip licks and sways.
          float h = aFlame.x;
          float ph = aFlame.y;
          float tall = aFlame.z;
          float t = uFlameTime;
          float w = h * h * tall;
          // Bulges that start at the root and climb to the tip, as a flame's do.
          float climb = sin(h * 7.0 - t * 11.0 + ph * 2.0);
          float climbZ = cos(h * 6.0 - t * 9.0 + ph * 1.3);
          transformed.x += (climb * 0.2 + sin(t * 6.3 + ph + h * 3.0) * 0.42 + sin(t * 13.1 + ph * 1.7) * 0.18) * w * 0.32;
          transformed.z += (climbZ * 0.2 + cos(t * 7.4 + ph * 1.3 + h * 2.4) * 0.4) * w * 0.26;
          // Each tongue stretches up and sinks back, slowly and in its own time.
          float breath = sin(t * 2.3 + ph * 1.9) * 0.5 + sin(t * 3.7 + ph * 0.7) * 0.3;
          transformed.y += (0.5 + 0.5 * breath + 0.15 * climb) * h * tall * 0.2;
          // The tip parting: what's above a gap climbing the flame lifts away.
          float cycle = fract(t * 0.9 + ph * 0.31);
          float cut = mix(0.5, 1.15, cycle);
          transformed.y += smoothstep(cut - 0.05, cut + 0.05, h) * cycle * 0.1 * tall;
          vFlame = vec2(h, ph);
        }`
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vFacing = abs(dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz)));`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uFlameTime;\nvarying vec2 vFlame;\nvarying float vFacing;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          float h = vFlame.x;
          float ph = vFlame.y;
          // A flicker of its own, quicker than the sway.
          float flick = 0.82 + 0.1 * sin(uFlameTime * 17.0 + ph * 3.1) + 0.08 * sin(uFlameTime * 29.0 + ph * 5.3);
          // Faint at the silhouette, full where you look into it.
          float body = mix(0.28, 1.0, smoothstep(0.05, 0.75, vFacing));
          // The gap that climbs the upper flame, and the parted tip fading as it goes.
          float cycle = fract(uFlameTime * 0.9 + ph * 0.31);
          float cut = mix(0.5, 1.15, cycle);
          float gap = (1.0 - smoothstep(0.0, 0.07, abs(h - cut))) * step(0.45, h);
          float parted = smoothstep(cut, cut + 0.05, h) * cycle;
          diffuseColor.rgb *= flick * body * (1.0 - 0.85 * gap) * (1.0 - 0.6 * parted);
        }`
      );
  };
  m.customProgramCacheKey = () => "seiza-flame-2";
  return m;
}

/** Once a frame, from whoever draws flames (it's the same clock for all). */
export function tickFlames(seconds: number) {
  time.value = seconds;
}

// --- sparks and smoke ----------------------------------------------------------

/** A place sparks or smoke rise from. */
export interface Rising {
  /** Where they start, in the geometry's space. */
  at: [number, number, number];
  /** How many points, and the radius of the patch they start in. */
  count: number;
  spread: number;
  /** How high each rises over its life, and how long that life is (seconds). */
  rise: number;
  life: number;
  /** Its size (about metres across). */
  size: number;
  /** Where the wind takes it by the end of its life (metres, x and z). */
  drift?: [number, number];
}

/** Seeded, so a fire looks the same for everyone and every load. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The points for some sparks or some smoke: each its start, and the
 *  numbers its life is drawn from (rise, drift, size; phase, pace, the
 *  share of the fire it needs to be shown, a twist of its own). */
export function risingGeometry(sources: Rising[], seed = 1): THREE.BufferGeometry {
  const random = seeded(seed * 7919 + 17);
  const position: number[] = [];
  const rise: number[] = [];
  const life: number[] = [];
  for (const s of sources)
    for (let i = 0; i < s.count; i++) {
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * s.spread;
      position.push(s.at[0] + Math.cos(a) * r, s.at[1], s.at[2] + Math.sin(a) * r);
      const drift = s.drift ?? [0, 0];
      rise.push(drift[0] * (0.6 + 0.8 * random()), drift[1] * (0.6 + 0.8 * random()), s.rise * (0.6 + 0.8 * random()), s.size * (0.6 + 0.8 * random()));
      life.push(random(), 1 / (s.life * (0.7 + 0.6 * random())), (i + random()) / s.count, random());
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("aRise", new THREE.Float32BufferAttribute(rise, 4));
  g.setAttribute("aLife", new THREE.Float32BufferAttribute(life, 4));
  g.computeBoundingSphere();
  // Everything rises out of its start, up to a few metres.
  if (g.boundingSphere) g.boundingSphere.radius += Math.max(0, ...sources.map((s) => s.rise + Math.hypot(...(s.drift ?? [0, 0])))) + 0.5;
  return g;
}

/**
 * Sparks (bright, added to what's behind, quick and twinkling, rising fast
 * and slowing as they cool from yellow to a dull red) or smoke (a grey haze,
 * thin, slow, swelling as it rises and thinning to nothing). `amount` (0 to
 * 1) is how much of it shows: a fire dying down throws fewer sparks.
 */
export function risingMaterial(kind: "sparks" | "smoke", color = kind === "sparks" ? "#ffffff" : "#6a6660"): THREE.PointsMaterial & { userData: { amount: { value: number } } } {
  const sparks = kind === "sparks";
  const amount = { value: 1 };
  const m = new THREE.PointsMaterial({
    color,
    size: 1,
    sizeAttenuation: true,
    transparent: true,
    depthWrite: false,
    blending: sparks ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: !sparks,
  });
  m.userData.amount = amount;
  m.userData.base = new THREE.Color(color);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFlameTime = time;
    shader.uniforms.uAmount = amount;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aRise;\nattribute vec4 aLife;\nuniform float uFlameTime;\nuniform float uAmount;\nvarying vec4 vRising;\nvarying float vSize;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float life = fract(uFlameTime * aLife.y + aLife.x);
        float shown = step(aLife.z, uAmount);
        float twist = aLife.w * 6.2832;
        #ifdef SPARKS
          // Up fast, slowing as it cools; a jink this way and that.
          float up = 1.0 - (1.0 - life) * (1.0 - life);
          transformed.y += aRise.z * up;
          transformed.x += sin(life * 11.0 + twist) * 0.08 * aRise.z * life + aRise.x * life;
          transformed.z += cos(life * 9.0 + twist) * 0.08 * aRise.z * life + aRise.y * life;
          float size = aRise.w * (1.0 - 0.6 * life);
          float glow = pow(1.0 - life, 1.4) * (0.65 + 0.35 * sin(uFlameTime * 31.0 + twist * 5.0));
          // White-yellow, through orange, to a dull red.
          vec3 hot = mix(vec3(1.0, 0.92, 0.6), vec3(1.0, 0.45, 0.1), smoothstep(0.0, 0.4, life));
          hot = mix(hot, vec3(0.7, 0.12, 0.03), smoothstep(0.4, 1.0, life));
          vRising = vec4(hot * glow * shown, shown);
        #else
          // Slow and steady, curling, swelling and leaning with the wind.
          transformed.y += aRise.z * life;
          transformed.x += sin(life * 4.0 + twist + uFlameTime * 0.4) * 0.12 * aRise.z * life + aRise.x * life * life;
          transformed.z += cos(life * 3.3 + twist) * 0.12 * aRise.z * life + aRise.y * life * life;
          float size = aRise.w * (0.35 + 1.4 * life);
          float thin = smoothstep(0.0, 0.18, life) * (1.0 - life) * (1.0 - life);
          vRising = vec4(vec3(1.0 - 0.25 * aLife.w), thin * shown);
        #endif
        vSize = size * shown;`
      )
      .replace("gl_PointSize = size;", "gl_PointSize = vSize;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec4 vRising;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          // Round and soft: no texture needed.
          vec2 c = gl_PointCoord - 0.5;
          float d = dot(c, c) * 4.0;
          if (d > 1.0) discard;
          #ifdef SPARKS
            float soft = pow(1.0 - d, 2.5);
            diffuseColor.rgb *= vRising.rgb * soft;
          #else
            float soft = pow(1.0 - d, 1.6);
            diffuseColor.rgb *= vRising.rgb;
            diffuseColor.a *= vRising.a * soft;
          #endif
        }`
      );
  };
  if (sparks) m.defines = { SPARKS: "" };
  m.customProgramCacheKey = () => `seiza-rising-${kind}`;
  return m as THREE.PointsMaterial & { userData: { amount: { value: number } } };
}

/** Smoke isn't lit, so by night it's shaded by hand: its own grey by day,
 *  after dark a faint warm haze (what little light it has is the fire's),
 *  barely there against the sky. `daylight` from 0 (night) to 1. */
const SMOKE_AT_NIGHT = new THREE.Color("#5a4436");
export function shadeSmoke(material: THREE.PointsMaterial, daylight: number) {
  const day = THREE.MathUtils.clamp(daylight, 0, 1);
  material.color.copy(SMOKE_AT_NIGHT).lerp(material.userData.base as THREE.Color, day);
  material.opacity = 0.4 + 0.3 * day;
}

/**
 * A bed of coals: grey ash, with coals in it that glow and dim in their own
 * time, all from one small painted texture (red: how hot each bit is,
 * green: its own beat, blue: the ash). `heat` (0 to 1) is how alive it is;
 * coals keep a dull glow long after the flames have gone.
 */
export function coalMaterial(): THREE.MeshBasicMaterial & { userData: { heat: { value: number } } } {
  const heat = { value: 1 };
  const m = new THREE.MeshBasicMaterial({ map: coalTexture(), transparent: true, depthWrite: false, toneMapped: false });
  m.userData.heat = heat;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFlameTime = time;
    shader.uniforms.uHeat = heat;
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uFlameTime;\nuniform float uHeat;").replace(
      "#include <map_fragment>",
      `#ifdef USE_MAP
        vec4 coal = texture2D(map, vMapUv);
        float beat = 0.55 + 0.45 * sin(uFlameTime * (1.1 + coal.g) + coal.g * 40.0);
        float glow = coal.r * beat * uHeat;
        vec3 ash = vec3(0.16, 0.15, 0.14) * coal.b;
        vec3 ember = mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.55, 0.15), glow * glow);
        diffuseColor.rgb = mix(ash, ember * 1.6, clamp(glow * 1.4, 0.0, 1.0));
        diffuseColor.a *= coal.a;
      #endif`
    );
  };
  m.customProgramCacheKey = () => "seiza-coals";
  return m as THREE.MeshBasicMaterial & { userData: { heat: { value: number } } };
}

/** The coal bed's picture, painted once. */
function coalTexture(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const random = seeded(31);
  // Ash: a soft round bed, paler toward its rim.
  const bed = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  bed.addColorStop(0, "rgba(0,0,140,1)");
  bed.addColorStop(0.7, "rgba(0,0,230,1)");
  bed.addColorStop(1, "rgba(0,0,200,0)");
  ctx.fillStyle = bed;
  ctx.fillRect(0, 0, size, size);
  // Coals: lumps, hotter toward the middle, each with a beat of its own (green).
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 70; i++) {
    const a = random() * Math.PI * 2;
    const d = Math.sqrt(random()) * size * 0.4;
    const x = size / 2 + Math.cos(a) * d;
    const y = size / 2 + Math.sin(a) * d;
    const r = 3 + random() * 7;
    const hot = Math.round(255 * (0.45 + 0.55 * random()) * (1 - (d / (size * 0.4)) * 0.6));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${hot},${Math.round(random() * 255)},0,1)`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}

/**
 * Wood in a fire: its bark blackened toward the heat, and cracks in the
 * char that glow and dim like the coals. The geometry carries `aChar`
 * (0 bare bark to 1 charcoal) and `aEmber` (how much it glows, and its
 * beat); `heat` is shared with the coals.
 */
export function charredMaterial(heat: { value: number }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFlameTime = time;
    shader.uniforms.uHeat = heat;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aEmber;\nvarying vec2 vEmber;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvEmber = aEmber;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uFlameTime;\nuniform float uHeat;\nvarying vec2 vEmber;").replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(1.0, 0.3, 0.05) * vEmber.x * uHeat * (0.5 + 0.5 * sin(uFlameTime * 1.4 + vEmber.y * 6.2832));`
    );
  };
  m.customProgramCacheKey = () => "seiza-charred";
  return m;
}
