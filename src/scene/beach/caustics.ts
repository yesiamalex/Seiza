/**
 * Caustics: the net of light the waves focus onto whatever lies under
 * them, wandering as the surface moves. Added to a lit material's own
 * shading (`withCaustics`) wherever it's under the sea's level, strongest
 * in the shallows and in sunshine, fading with depth; nothing above the
 * water, nothing at night. Seen from the beach through the clear water as
 * much as from under it. One clock and one strength for every material
 * (Underwater.tsx sets them each frame).
 */
import * as THREE from "three";
import { SHORE } from "../layout";

export const causticUniforms = {
  uCausticTime: { value: 0 },
  /** How bright: the sun's strength through the water, 0 at night. */
  uCausticLight: { value: 0.6 },
  uCausticSea: { value: SHORE.seaY },
};

/** The pattern, for any shader that wants it: bright where it's 1. */
export const CAUSTIC_GLSL = /* glsl */ `
  float causticNet(vec2 p, float t) {
    // Two warped grids of light drifting different ways: where either
    // crosses zero, a bright thread; where both do, a knot.
    vec2 a = p * 0.95 + vec2(t * 0.21, t * 0.13);
    vec2 b = p * 1.35 - vec2(t * 0.17, -t * 0.23);
    a += vec2(sin(a.y * 1.7 + t * 0.9), cos(a.x * 1.5 - t * 0.8)) * 0.55;
    b += vec2(cos(b.y * 1.9 - t * 0.7), sin(b.x * 1.6 + t * 0.75)) * 0.55;
    float c1 = abs(sin(a.x * 2.1) * sin(a.y * 2.3));
    float c2 = abs(sin(b.x * 1.9) * sin(b.y * 2.0));
    float lines = (1.0 - smoothstep(0.0, 0.16, c1)) * 0.6 + (1.0 - smoothstep(0.0, 0.16, c2)) * 0.6;
    return min(lines, 1.2);
  }
`;

/** Adds the caustics to a Lambert or Standard material (its own
 *  onBeforeCompile, if it had one, still runs first). */
export function withCaustics<M extends THREE.Material>(material: M, strength = 1): M {
  // Its own program's key, taken before the hook is wrapped: the default
  // key is the hook's source, and every wrapped hook reads the same.
  const base = material.customProgramCacheKey();
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    Object.assign(shader.uniforms, causticUniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vCausticWorld;").replace(
      "#include <worldpos_vertex>",
      `#include <worldpos_vertex>
      {
        vec4 cw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          cw = instanceMatrix * cw;
        #endif
        vCausticWorld = (modelMatrix * cw).xyz;
      }`
    );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vCausticWorld;\nuniform float uCausticTime;\nuniform float uCausticLight;\nuniform float uCausticSea;\n${CAUSTIC_GLSL}`)
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        {
          float below = uCausticSea - vCausticWorld.y;
          float wet = smoothstep(0.02, 0.25, below) * (1.0 - smoothstep(2.0, 9.0, below) * 0.75);
          if (wet > 0.0 && uCausticLight > 0.0) {
            float c = causticNet(vCausticWorld.xz, uCausticTime);
            reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.85, 1.0, 0.95) * c * uCausticLight * wet * ${strength.toFixed(2)};
          }
        }`
      );
  };
  material.customProgramCacheKey = () => `${base}|caustics-${strength}`;
  return material;
}
