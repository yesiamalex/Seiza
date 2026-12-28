/**
 * Grass through the seasons, the same on every terrain that has it: the
 * meadow and grounds (Outdoors.tsx), Mt. Makiling (Mountain.tsx, and the
 * copy of it a model world places), and a model world's own lawns (SeiOU's
 * campus, ISCOLab's grounds), found by their materials' names.
 *
 * Each gets the same fine detail close up (blades and clumps, faded out
 * with distance), the same tint for the season, and in winter the same
 * snow lying over it, patchy as it comes and goes. The meadow paints its
 * own snow (a texture of its own), so it takes only the detail.
 *
 * One set of uniforms for all of them, set once a frame by GroundSeasons.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { seasonWeight, skyState } from "../sky/skyState";
import { SEASONS, type Season } from "../sky/seasons";

/** How each season tints the grass (multiplied in); winter lays snow over it instead. */
export const SEASON_GROUND: Record<Season, THREE.Color> = {
  spring: new THREE.Color(1.0, 1.05, 0.95),
  summer: new THREE.Color(0.9, 1.1, 0.82),
  autumn: new THREE.Color(1.15, 0.92, 0.66),
  winter: new THREE.Color(1, 1, 1),
};
/** The far hills: the same, a little stronger in autumn. */
export const SEASON_HILLS: Record<Season, THREE.Color> = {
  spring: new THREE.Color(0.98, 1.05, 0.96),
  summer: new THREE.Color(0.9, 1.08, 0.86),
  autumn: new THREE.Color(1.22, 0.86, 0.62),
  winter: new THREE.Color(1, 1, 1),
};
/** In autumn some trees turn (the rest are evergreens), and in spring a
 *  few are in blossom; in winter they're dusted with snow. */
export const AUTUMN_COLORS = ["#b8442a", "#d4732a", "#c99a2e", "#9c3524"].map((c) => new THREE.Color(c));
export const BLOSSOM = new THREE.Color("#f0bccb");
export const SNOW_DUST = new THREE.Color("#dfe6ee");

/** A season-by-season tint, mixed by how much of each season is showing
 *  (seasonWeight), with no tint for whatever share is no season at all. */
export function blendSeasonTint(table: Record<Season, THREE.Color>, out: THREE.Color): THREE.Color {
  out.setRGB(0, 0, 0);
  let total = 0;
  for (const season of SEASONS) {
    const weight = seasonWeight(season);
    if (weight <= 0) continue;
    out.r += table[season].r * weight;
    out.g += table[season].g * weight;
    out.b += table[season].b * weight;
    total += weight;
  }
  out.r += 1 - total;
  out.g += 1 - total;
  out.b += 1 - total;
  return out;
}

/** Deterministic, so every client in the room sees the same landscape. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The fine detail, tileable, in two channels: red for blades (a metre or
 * two across) and green for clumps and bare patches (several metres).
 */
function makeDetailTexture(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "rgb(128,128,0)";
  ctx.fillRect(0, 0, size, size);
  const random = mulberry32(5150);
  // Drawn at each offset it wraps to, so the texture tiles without a seam.
  const wrapped = (draw: (ox: number, oy: number) => void) => {
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) draw(ox, oy);
  };
  // Clumps and thin patches: big soft blotches in green.
  for (let i = 0; i < 70; i++) {
    const x = random() * size, y = random() * size, r = 10 + random() * 30;
    const v = random() > 0.5 ? 255 : 0;
    wrapped((ox, oy) => {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      g.addColorStop(0, `rgba(128,${v},0,0.35)`);
      g.addColorStop(1, "rgba(128,128,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    });
  }
  // Blades: short strokes, light and dark, leaning every which way a little, in red.
  ctx.lineCap = "round";
  for (let i = 0; i < 2600; i++) {
    const x = random() * size, y = random() * size;
    const lean = (random() - 0.5) * 1.2;
    const length = 3 + random() * 6;
    const v = random() > 0.45 ? 200 + random() * 55 : 30 + random() * 60;
    ctx.strokeStyle = `rgba(${v | 0},128,0,0.55)`;
    ctx.lineWidth = 0.8 + random() * 0.8;
    wrapped((ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + Math.sin(lean) * length, y + oy - Math.cos(lean) * length);
      ctx.stroke();
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

let detailMap: THREE.Texture | null | undefined;

/** Shared by every seasonal ground: set by GroundSeasons each frame. */
export const groundUniforms = {
  uDetail: { value: null as THREE.Texture | null },
  /** How much winter is showing, 0 to 1. */
  uGroundSnow: { value: 0 },
  /** The season's tint (SEASON_GROUND, blended). */
  uSeasonTint: { value: new THREE.Color(1, 1, 1) },
  /** The season's tint for evergreen leaves (SEASON_LEAVES, blended). */
  uLeafTint: { value: new THREE.Color(1, 1, 1) },
};

/**
 * Makes a ground material seasonal. `season`: tinted for the season and
 * snowed on in winter (false for a material that does its own, the
 * meadow's). The fine detail either way, fading under snow. Works on
 * unlit, Lambert, and standard materials, textured or vertex-coloured.
 */
export function seasonalGround<M extends THREE.Material>(material: M, season = true): M {
  if (material.userData.seasonalGround) return material;
  material.userData.seasonalGround = true;
  if (detailMap === undefined) detailMap = makeDetailTexture();
  groundUniforms.uDetail.value = detailMap;
  const before = material.onBeforeCompile.bind(material);
  const base = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, groundUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGroundWorld;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGroundWorld;\nuniform sampler2D uDetail;\nuniform float uGroundSnow;\nuniform vec3 uSeasonTint;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          float far = distance(vGroundWorld.xz, cameraPosition.xz);
          float blades = texture2D(uDetail, vGroundWorld.xz * 0.45).r;
          float clumps = texture2D(uDetail, vGroundWorld.xz * 0.06).g;
          float bare = 1.0 - uGroundSnow;
          float close = (1.0 - smoothstep(12.0, 55.0, far)) * bare;
          float wide = (1.0 - smoothstep(60.0, 140.0, far)) * bare;
          diffuseColor.rgb *= mix(1.0, 0.7 + 0.6 * blades, close * 0.85) * mix(1.0, 0.86 + 0.28 * clumps, wide);
          ${
            season
              ? `diffuseColor.rgb *= uSeasonTint;
          // Snow: in patches as it comes and goes (the clumps say where it
          // lies first and lasts longest), whole in deep winter.
          float lying = smoothstep(0.0, 0.35, uGroundSnow * 1.35 - 0.35 * (1.0 - clumps));
          vec3 snow = vec3(0.9, 0.93, 0.97) * (0.93 + 0.07 * blades);
          diffuseColor.rgb = mix(diffuseColor.rgb, snow, lying);`
              : ""
          }
        }`
      );
  };
  material.customProgramCacheKey = () => `${base}|ground-${season ? 1 : 0}`;
  material.needsUpdate = true;
  return material;
}

/** How each season tints an evergreen's leaves (palms): fresher in spring,
 *  drier in autumn; winter dusts them with snow instead. */
export const SEASON_LEAVES: Record<Season, THREE.Color> = {
  spring: new THREE.Color(1.02, 1.06, 0.97),
  summer: new THREE.Color(1, 1, 1),
  autumn: new THREE.Color(1.12, 0.96, 0.72),
  winter: new THREE.Color(1, 1, 1),
};

/**
 * An evergreen's leaves follow the seasons, the way the treeline's do:
 * tinted by the season, and in winter dusted with snow, more on what
 * faces up. For trees that keep their leaves all year (a world's palms),
 * textured or vertex-coloured.
 */
export function seasonalLeaves<M extends THREE.Material>(material: M): M {
  if (material.userData.seasonalLeaves) return material;
  material.userData.seasonalLeaves = true;
  const before = material.onBeforeCompile.bind(material);
  const base = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.uniforms.uGroundSnow = groundUniforms.uGroundSnow;
    shader.uniforms.uLeafTint = groundUniforms.uLeafTint;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGroundSnow;\nuniform vec3 uLeafTint;")
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
        {
          diffuseColor.rgb *= uLeafTint;
          // Snow settles on what faces the sky (the normal is in view space,
          // so up is the view matrix's own up).
          float upward = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
          float dusted = uGroundSnow * (0.25 + 0.35 * smoothstep(-0.2, 0.7, abs(upward)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.87, 0.9, 0.93), dusted);
        }`
      );
  };
  material.customProgramCacheKey = () => `${base}|leaves`;
  material.needsUpdate = true;
  return material;
}

/** A model world's own grass, by its material's name or its mesh's. */
const GRASSY = /grass|lawn|turf/i;

/**
 * Sets the shared ground uniforms from the season each frame, and makes a
 * model world's grass seasonal once it's loaded (looked for every few
 * seconds, so a model that arrives late is found).
 */
export function GroundSeasons() {
  const scene = useThree((s) => s.scene);
  const since = useRef(Infinity);
  useFrame((_, delta) => {
    const snow = skyState.active ? seasonWeight("winter") : 0;
    groundUniforms.uGroundSnow.value = snow;
    if (skyState.active) {
      blendSeasonTint(SEASON_GROUND, groundUniforms.uSeasonTint.value);
      blendSeasonTint(SEASON_LEAVES, groundUniforms.uLeafTint.value);
    } else {
      groundUniforms.uSeasonTint.value.setRGB(1, 1, 1);
      groundUniforms.uLeafTint.value.setRGB(1, 1, 1);
    }
    since.current += delta;
    if (since.current < 4) return;
    since.current = 0;
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        // By the material's name or the mesh's (SeiOU's "Grass" mesh is in a "Plain" material).
        if (m && !m.userData.seasonalGround && (GRASSY.test(m.name) || GRASSY.test(mesh.name))) seasonalGround(m);
      }
    });
  });
  return null;
}
