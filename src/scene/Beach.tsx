/**
 * A beach and the sea, past the meadow's east side, where the treeline
 * would be, in every world on Seiza's grounds: what you see across the meadow from where
 * you arrive. You can walk out of the meadow, down the sand, and into
 * the shallows (layout.ts's shore, opened while this is mounted).
 *
 * Cheap, and following the weather:
 * - **The sand** is one lit mesh, dry above the waterline and darker where
 *   the waves wet it.
 * - **The sea** is one plane and a small shader. Waves are a few sines,
 *   higher in a strong wind; near the shore the water rises and falls, so
 *   the waterline runs up the sand and back, with foam where it's shallow.
 *   It reflects the sky's colour at a glancing angle, glints toward the sun
 *   (or the moon), sparkles where the glint is, greys and roughens under
 *   cloud, darkens at night, and lights up with lightning.
 * - **The sound** of the surf, louder the nearer you are and the windier it
 *   is (audio/sfx.ts).
 *
 * The grass ends at the sand (Outdoors.tsx clips its ground to coastX), and
 * no trees or hills stand in the way of the sea.
 *
 * **Seiside**, the resort on it (beach/): loungers and umbrellas, a kubo
 * bar, a pier with a bangka to take out (Exer's ride, afloat), a reef to
 * see through the clear water, gulls, Mang Isko's sorbetes cart, and
 * **Seisda**, fishing off the pier or the boat for Philippine fish.
 *
 * **Under the sea** (beach/dive.ts, Underwater.tsx): out of your depth,
 * dive. The water closes in sea-green, light comes down in shafts and
 * wanders over the sand, and past the reef there are coral heads, giant
 * clams, a turtle, a ray, a whale shark, and an old wreck with its chest.
 */
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { skyState } from "../sky/skyState";
import { setSeaAmbience } from "../audio/sfx";
import { coastX, setAfloat, setShore, sheltered, SHORE, shoreY, type Seat } from "./layout";
import { ride } from "../addons/exer/ride";
import { setShoreVehicles } from "../addons/exer/vehicles";
import { Resort } from "./beach/Resort";
import { Reef } from "./beach/Reef";
import { FishingRig } from "./beach/FishingRig";
import { RemoteFishing } from "./beach/RemoteFishing";
import { BeachLife } from "./beach/BeachLife";
import { sea as seaState } from "./beach/seaWaves";
import { Sorbetes } from "./beach/SorbetesCart";
import { viewerPosition } from "../xr/viewer";
import { nearestSeaLamps, SEA_LAMPS } from "./beach/seaLamps";
import { Underwater } from "./beach/Underwater";
import { SeaLife } from "./beach/SeaLife";
import { Wreck } from "./beach/Wreck";
import { withCaustics } from "./beach/caustics";
import { resetDive } from "./beach/dive";

/** The sea's sky at night (lerped toward each frame; one, not one a frame). */
const NIGHT_SEA_SKY = new THREE.Color(0.02, 0.025, 0.06);

/** The sea's level, and how far down the sand it meets it (layout.ts). */
const SEA_Y = SHORE.seaY;
const BEACH_TO_WATER = SHORE.toWater;
const Z_FROM = -220;
const Z_TO = 280;

const scratchEye = new THREE.Vector3();

function buildSand(): THREE.BufferGeometry {
  const ACROSS = 26;
  // Down to the swimmers' depth and past it, so legs never show through,
  // and on out under the deep water where you dive (beach/dive.ts).
  const DEPTH = 72;
  const rows = Math.ceil((Z_TO - Z_FROM) / 4);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const dry = new THREE.Color("#cdb582");
  const wet = new THREE.Color("#8f784f");
  const c = new THREE.Color();
  for (let r = 0; r <= rows; r++) {
    const z = Z_FROM + (r / rows) * (Z_TO - Z_FROM);
    for (let i = 0; i <= ACROSS; i++) {
      const d = (i / ACROSS) * DEPTH;
      const y = shoreY(d) + (i > 0 && i < 6 ? 0.025 * Math.sin(z * 0.31 + i) : 0);
      positions.push(coastX(z) + d, y, z);
      c.copy(dry).lerp(wet, THREE.MathUtils.smoothstep(d, BEACH_TO_WATER - 3, BEACH_TO_WATER));
      colors.push(c.r, c.g, c.b);
    }
  }
  const w = ACROSS + 1;
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < ACROSS; i++) {
      const a = r * w + i;
      // Wound to face up (x runs across, z along).
      indices.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function buildSea(): THREE.BufferGeometry {
  // Finer near the shore, where the waves and the waterline are seen; the
  // far sea is too far off to show the difference.
  const xs: number[] = [];
  for (let x = 30; x < 70; x += 1.5) xs.push(x);
  for (let x = 70; x <= 380; x += 10) xs.push(x);
  const rows = Math.ceil((Z_TO - Z_FROM) / 3);
  const positions: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const z = Z_FROM + (r / rows) * (Z_TO - Z_FROM);
    for (const x of xs) positions.push(x, SEA_Y, z);
  }
  const w = xs.length;
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < w - 1; i++) {
      const a = r * w + i;
      indices.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  return g;
}

// coastX and shoreY again, for the shader: keep them in step with layout.ts.
const COAST_GLSL = /* glsl */ `
  float coastX(float z) { return 34.0 + 4.0 * sin(z * 0.021) + 2.0 * sin(z * 0.057 + 1.3); }
  float sandY(float d) {
    if (d <= ${BEACH_TO_WATER.toFixed(1)}) return ${shoreY(0).toFixed(3)} - ${(shoreY(0) - SEA_Y).toFixed(3)} * d / ${BEACH_TO_WATER.toFixed(1)};
    float o = d - ${BEACH_TO_WATER.toFixed(1)};
    return o <= ${SHORE.shelf.toFixed(1)} ? ${SEA_Y.toFixed(3)} - 0.025 * o : ${(SEA_Y - 0.025 * SHORE.shelf).toFixed(3)} - 0.1 * (o - ${SHORE.shelf.toFixed(1)});
  }
`;

// The waves' slope at a point, as the vertex shader's sums give it, for the
// fragment shader to light each pixel by (keep in step with the vertex
// shader's). Far out the sea's triangles are 10 m by 3 m: lit by the slope at
// their corners only, the sun's glints there took their straight edges.
const SLOPE_GLSL = /* glsl */ `
  vec2 waveSlope(vec2 p) {
    float d = p.x - coastX(p.y);
    float amp = uWave * smoothstep(${BEACH_TO_WATER.toFixed(1)}, ${(BEACH_TO_WATER + 14).toFixed(1)}, d);
    vec3 k = vec3(0.23, 0.11, 0.57);
    vec3 w = vec3(1.2, 0.8, 2.1);
    vec3 a = vec3(0.55, 0.3, 0.15) * amp;
    vec2 d1 = normalize(vec2(1.0, 0.18)), d2 = normalize(vec2(1.0, -0.4)), d3 = normalize(vec2(0.6, 1.0));
    vec2 g = a.x * k.x * cos(dot(d1, p) * k.x + uTime * w.x) * d1
           + a.y * k.y * cos(dot(d2, p) * k.y + uTime * w.y) * d2
           + a.z * k.z * cos(dot(d3, p) * k.z + uTime * w.z) * d3;
    float sw = 0.42 * d + 0.785 * uTime + 0.6 * sin(p.y * 0.045);
    float base = 0.5 + 0.5 * sin(sw);
    float rise = smoothstep(${(BEACH_TO_WATER + 26).toFixed(1)}, ${(BEACH_TO_WATER + 5).toFixed(1)}, d) * smoothstep(${(BEACH_TO_WATER + 0.4).toFixed(1)}, ${(BEACH_TO_WATER + 3).toFixed(1)}, d);
    g.x += (0.05 + 1.1 * uWave) * rise * 2.5 * pow(base, 1.5) * 0.5 * cos(sw) * 0.42;
    return g;
  }
`;

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uWave;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vDepth;
  varying float vCrest;
  varying float vHeight;
  ${COAST_GLSL}
  #include <fog_pars_vertex>

  void main() {
    vec3 p = position;
    float d = p.x - coastX(p.z);
    // (seaWaves.ts's seaRise is these sums again, for what floats on them:
    // keep the two in step.)
    // Waves rolling in toward the shore (-x), smaller in the shallows.
    float amp = uWave * smoothstep(${BEACH_TO_WATER.toFixed(1)}, ${(BEACH_TO_WATER + 14).toFixed(1)}, d);
    vec2 g = vec2(0.0);
    float h = 0.0;
    vec3 k = vec3(0.23, 0.11, 0.57);
    vec3 w = vec3(1.2, 0.8, 2.1);
    vec3 a = vec3(0.55, 0.3, 0.15) * amp;
    vec2 d1 = normalize(vec2(1.0, 0.18)), d2 = normalize(vec2(1.0, -0.4)), d3 = normalize(vec2(0.6, 1.0));
    float s1 = dot(d1, p.xz) * k.x + uTime * w.x;
    float s2 = dot(d2, p.xz) * k.y + uTime * w.y;
    float s3 = dot(d3, p.xz) * k.z + uTime * w.z;
    h = a.x * sin(s1) + a.y * sin(s2) + a.z * sin(s3);
    g = a.x * k.x * cos(s1) * d1 + a.y * k.y * cos(s2) * d2 + a.z * k.z * cos(s3) * d3;
    // The swell coming in: a crest every eight seconds or so rolling toward
    // the shore, peaked rather than round, rising as the water shoals and
    // breaking over the shallows, then gone into the swash.
    float sw = 0.42 * d + 0.785 * uTime + 0.6 * sin(p.z * 0.045);
    float base = 0.5 + 0.5 * sin(sw);
    float rise = smoothstep(${(BEACH_TO_WATER + 26).toFixed(1)}, ${(BEACH_TO_WATER + 5).toFixed(1)}, d) * smoothstep(${(BEACH_TO_WATER + 0.4).toFixed(1)}, ${(BEACH_TO_WATER + 3).toFixed(1)}, d);
    float swellAmp = (0.05 + 1.1 * uWave) * rise;
    h += swellAmp * pow(base, 2.5);
    g.x += swellAmp * 2.5 * pow(base, 1.5) * 0.5 * cos(sw) * 0.42;
    vCrest = pow(base, 7.0) * rise * smoothstep(${(BEACH_TO_WATER + 16).toFixed(1)}, ${(BEACH_TO_WATER + 6).toFixed(1)}, d) * (0.4 + 2.0 * uWave);
    vHeight = h;
    // The swash: the water by the shore rising and falling, so the
    // waterline runs up the sand and back.
    h += 0.055 * sin(uTime * 0.55 + p.z * 0.03) * (1.0 - smoothstep(${BEACH_TO_WATER.toFixed(1)}, ${(BEACH_TO_WATER + 8).toFixed(1)}, d));
    p.y += h;
    vWorld = p;
    vNormal = normalize(vec3(-g.x, 1.0, -g.y));
    vDepth = p.y - sandY(d);
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uWave;
  uniform float uCloud;
  uniform float uNight;
  uniform float uRain;
  uniform float uFlash;
  uniform float uSunVisible;
  uniform float uMoonVisible;
  uniform vec3 uSunDirection;
  uniform vec3 uMoonDirection;
  uniform vec3 uSky;
  uniform int uLamps;
  uniform vec4 uLampAt[${SEA_LAMPS}]; // where, and how bright
  uniform vec3 uLampTo[${SEA_LAMPS}];
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vDepth;
  varying float vCrest;
  varying float vHeight;
  #include <fog_pars_fragment>

  ${COAST_GLSL}
  ${SLOPE_GLSL}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    // The waves' slope here, this pixel's own (see SLOPE_GLSL).
    vec2 slope = waveSlope(vWorld.xz);
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 v = normalize(cameraPosition - vWorld);
    if (!gl_FrontFacing) {
      // From under the water (diving: beach/Underwater.tsx). Looking up
      // steeply you see out, the sky bright through a round window (and
      // the sun, if it's up); further over, the surface turns to a mirror
      // of the deep. The window's edge shimmers with the ripples.
      float r0 = vnoise(vWorld.xz * 1.3 + vec2(uTime * 0.25, uTime * 0.17));
      float s0 = vnoise(vWorld.xz * 3.7 - vec2(uTime * 0.4, -uTime * 0.3));
      float up = max(dot(-v, n), 0.0);
      float window = smoothstep(0.62, 0.74, up + (r0 - 0.5) * 0.1);
      vec3 deepWater = vec3(0.03, 0.2, 0.26) * mix(1.0, 0.1, uNight) * (0.85 + 0.3 * s0);
      vec3 through = (uSky * 1.25 + vec3(0.1, 0.2, 0.22) * (1.0 - uNight)) * (0.85 + 0.3 * r0);
      through += vec3(1.0, 0.95, 0.8) * pow(max(dot(-v, uSunDirection), 0.0), 50.0) * uSunVisible * 3.0;
      through += vec3(0.8, 0.85, 1.0) * pow(max(dot(-v, uMoonDirection), 0.0), 80.0) * uMoonVisible * uNight;
      through *= mix(1.0, 0.12, uNight);
      float rim = (1.0 - abs(window * 2.0 - 1.0)) * 0.3 * mix(1.0, 0.2, uNight);
      vec3 below = mix(deepWater, through, window) + vec3(0.55, 0.85, 0.85) * rim + vec3(0.75, 0.8, 1.0) * uFlash * 0.3;
      gl_FragColor = vec4(below, mix(1.0, 0.55, window));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
      return;
    }
    float calm = 1.0 - 0.7 * uRain;
    // Ripples on the swell, two sizes drifting different ways: what makes
    // the light break up into glitter. Faded with distance, where they'd shimmer.
    vec2 q1 = vWorld.xz * 1.3 + vec2(uTime * 0.25, uTime * 0.17);
    vec2 q2 = vWorld.xz * 3.7 - vec2(uTime * 0.4, -uTime * 0.3);
    float r0 = vnoise(q1), s0 = vnoise(q2);
    vec3 dn = vec3((r0 - vnoise(q1 + vec2(0.15, 0.0))) * 0.9 + (s0 - vnoise(q2 + vec2(0.15, 0.0))) * 0.5, 0.0, (r0 - vnoise(q1 + vec2(0.0, 0.15))) * 0.9 + (s0 - vnoise(q2 + vec2(0.0, 0.15))) * 0.5);
    float far = distance(cameraPosition, vWorld);
    float near = 1.0 - smoothstep(18.0, 70.0, far);
    n = normalize(n + dn * (0.35 + 0.5 * uWave) * near * calm);
    // Shallow by the shore, deep further out; greyer under cloud.
    vec3 deep = mix(vec3(0.012, 0.09, 0.16), vec3(0.06, 0.08, 0.09), uCloud * 0.7);
    vec3 shallow = mix(vec3(0.05, 0.32, 0.30), vec3(0.12, 0.16, 0.15), uCloud * 0.6);
    vec3 color = mix(shallow, deep, smoothstep(0.02, 0.45, vDepth));
    // Clear in the shallowest: the sand showing through.
    vec3 sandBelow = vec3(0.62, 0.55, 0.42) * mix(1.0, 0.25, uCloud * 0.5);
    color = mix(sandBelow, color, smoothstep(0.0, 0.16, vDepth) * 0.85 + 0.15);
    // Light through the face of a wave as it stands up: a brighter green-blue.
    float through = clamp(vCrest * 1.4 + max(0.0, vHeight) * 1.6, 0.0, 1.0);
    color += vec3(0.04, 0.26, 0.22) * through * (0.5 + 0.5 * uSunVisible) * mix(1.0, 0.15, uNight);
    // The sky in it, at a glancing angle.
    float fresnel = pow(1.0 - max(dot(n, v), 0.0), 4.0);
    // Not too much: from the meadow you see the sea at a glancing angle,
    // where water that's all sky reads as more sky.
    color = mix(color, uSky, fresnel * 0.4);
    // Night: dark water, a little of the sky's blue left.
    color *= mix(1.0, 0.18, uNight);
    // Glints: the sun's, or by night the moon's, with sparkles in it.
    vec3 r = reflect(-v, n);
    float sun = max(dot(r, uSunDirection), 0.0);
    float moon = max(dot(r, uMoonDirection), 0.0);
    // Glitter: streaks of light lying along the ripples' crests, as it is
    // on real water, not dots. The water's cut into long thin cells, each
    // row slid along by its own amount so none line up, and bent by the
    // ripples above; each cell holds one streak, widest in its middle and
    // drawn out to a point at both ends, that flares and fades on its own
    // beat. Never thinner than a pixel (it dims instead), so it doesn't
    // shimmer, and gone by the middle distance.
    vec2 gp = vec2(vWorld.x + 0.16 * vWorld.z + (r0 - 0.5) * 0.26 + (s0 - 0.5) * 0.07, vWorld.z - 0.16 * vWorld.x) * vec2(6.5, 1.1);
    float px = fwidth(gp.x);
    gp.y += hash(vec2(floor(gp.x), 9.2)) * 7.0;
    vec2 cell = floor(gp);
    vec2 at = fract(gp) - 0.5;
    float h1 = hash(cell);
    float beat = fract(uTime * (0.35 + h1 * 0.5) + h1 * 7.0);
    float flare = smoothstep(0.0, 0.18, beat) * (1.0 - smoothstep(0.18, 0.6, beat));
    float along = at.y / (0.22 + 0.27 * fract(h1 * 13.7));
    // Broken along its length by the small ripples, as they tip it away.
    float wide = (0.05 + 0.1 * fract(h1 * 31.1)) * max(0.0, 1.0 - along * along) * smoothstep(0.25, 0.6, s0);
    float soft = max(wide, px);
    float streak = (1.0 - smoothstep(0.0, soft + 1e-4, abs(at.x))) * wide / (soft + 1e-4);
    float sparkle = streak * flare * step(0.25, fract(h1 * 57.3)) * (1.0 - smoothstep(35.0, 80.0, far));
    // The glitter's spread wider than the sun's own glint (the ripples tip
    // each point to catch it), and bright, being small.
    float glint = (pow(sun, 260.0) * 2.5 + pow(sun, 18.0) * sparkle * 5.0) * uSunVisible * calm;
    glint += (pow(moon, 300.0) * 1.2 + pow(moon, 22.0) * sparkle * 2.0) * uMoonVisible * uNight * calm;
    color += vec3(1.0, 0.95, 0.85) * glint;
    // Boats' headlamps (seaLamps.ts). Their light comes in almost flat, so
    // only the faces of the ripples turned to the lamp catch it: bright
    // lines that move as the water does, with the dark of their backs between.
    vec3 lamplight = vec3(0.0);
    if (uLamps > 0) {
      // Finer ripples, too small to show by day, over the two above.
      vec2 q3 = vWorld.xz * vec2(9.0, 7.5) + vec2(uTime * 0.9, -uTime * 0.6);
      float t0 = vnoise(q3);
      vec2 fine = vec2(t0 - vnoise(q3 + vec2(0.2, 0.0)), t0 - vnoise(q3 + vec2(0.0, 0.2))) * (1.0 - smoothstep(10.0, 28.0, far));
      vec3 m = normalize(vec3(-slope.x, 1.0, -slope.y) + dn * (1.1 + uWave) + vec3(fine.x, 0.0, fine.y) * 0.7);
      for (int i = 0; i < ${SEA_LAMPS}; i++) {
        if (i >= uLamps) break;
        vec3 l = uLampAt[i].xyz - vWorld;
        float away = length(l);
        l /= away;
        float cone = smoothstep(0.86, 0.985, dot(-l, uLampTo[i]));
        float reach = uLampAt[i].w * cone / (1.0 + away * away * 0.035) * (1.0 - smoothstep(14.0, 22.0, away));
        if (reach <= 0.0) continue;
        // Into the water and back out, and off its surface to your eye.
        float lit = max(dot(m, l), 0.0);
        float shine = pow(max(dot(m, normalize(l + v)), 0.0), 90.0);
        lamplight += reach * (vec3(0.66, 0.62, 0.44) * lit * lit * 6.0 + vec3(1.0, 0.9, 0.7) * shine * 2.2);
      }
      lamplight *= vec3(1.0, 0.84, 0.56);
      color += lamplight;
    }
    // Foam: lacy where the water runs thin over the sand, and white on the
    // crests as they break.
    float lace = vnoise(vWorld.xz * 2.2 + vec2(uTime * 0.3, 0.0)) * 0.6 + vnoise(vWorld.xz * 5.5 - uTime * 0.2) * 0.4;
    // Patchy, thickest right at the edge, the patches drifting as the swash runs.
    float edge = 1.0 - smoothstep(0.0, 0.022, vDepth);
    float shoreFoam = edge * smoothstep(0.52, 0.8, lace + 0.12 * sin(uTime * 0.55 + vWorld.z * 0.03) + 0.25 * edge * edge);
    float capFoam = smoothstep(0.3, 0.9, vCrest) * smoothstep(0.3, 0.7, lace + vCrest * 0.35);
    float foam = clamp(max(shoreFoam, capFoam), 0.0, 1.0);
    color = mix(color, vec3(0.88, 0.91, 0.93) * mix(1.0, 0.12, uNight), foam * 0.7);
    color += vec3(0.75, 0.8, 1.0) * uFlash * 0.35;
    // Clear: the sand, the reef and its fish seen through it, fading to
    // opaque as it deepens (well before the sand runs out), less so at a
    // glancing angle or by night; foam is opaque.
    float alpha = mix(0.25, 1.0, smoothstep(0.05, 1.9, vDepth));
    alpha = max(alpha, max(fresnel * 0.8, uNight * 0.55));
    alpha = max(alpha, foam);
    alpha = max(alpha, min(1.0, lamplight.r));
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function Beach({ onSit, occupiedSeatId }: { onSit?: (seat: Seat) => void; occupiedSeatId?: string | null }) {
  const sand = useMemo(buildSand, []);
  const sea = useMemo(buildSea, []);
  // The light the waves focus shimmers over the sand under them (caustics.ts).
  const sandMaterial = useMemo(() => withCaustics(new THREE.MeshLambertMaterial({ vertexColors: true })), []);
  const seaMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        fog: true,
        transparent: true,
        // Both faces: its underside is the surface seen from below, diving.
        side: THREE.DoubleSide,
        uniforms: THREE.UniformsUtils.merge([
          THREE.UniformsLib.fog,
          {
            uTime: { value: 0 },
            uWave: { value: 0.12 },
            uCloud: { value: 0 },
            uNight: { value: 0 },
            uRain: { value: 0 },
            uFlash: { value: 0 },
            uSunVisible: { value: 1 },
            uMoonVisible: { value: 0 },
            uSunDirection: { value: new THREE.Vector3(-0.92, 0.12, 0.38) },
            uMoonDirection: { value: new THREE.Vector3(0, 1, 0) },
            uSky: { value: new THREE.Color("#c99a8a") },
            uLamps: { value: 0 },
            uLampAt: { value: Array.from({ length: SEA_LAMPS }, () => new THREE.Vector4()) },
            uLampTo: { value: Array.from({ length: SEA_LAMPS }, () => new THREE.Vector3(0, 0, -1)) },
          },
        ]),
      }),
    []
  );
  // Open the beach to walking while it's here.
  useEffect(() => {
    setShore(true);
    // The bangka is ridden here (Exer), and floats, out past the waterline.
    setShoreVehicles(["boat"]);
    setAfloat(() => ride.get().vehicle === "boat");
    return () => {
      setShore(false);
      setShoreVehicles([]);
      setAfloat(null);
      resetDive();
    };
  }, []);
  useEffect(
    () => () => {
      sand.dispose();
      sea.dispose();
      sandMaterial.dispose();
      seaMaterial.dispose();
      setSeaAmbience(0, 0);
    },
    [sand, sea, sandMaterial, seaMaterial]
  );

  useFrame(({ camera }, delta) => {
    const u = seaMaterial.uniforms;
    u.uTime.value = (u.uTime.value + Math.min(delta, 0.1)) % 3600;
    const wind = skyState.weatherState?.windSpeed() ?? 5;
    // Gentle on a calm day, rough in a typhoon.
    u.uWave.value = THREE.MathUtils.clamp(0.06 + wind * 0.012, 0.06, 0.45);
    // For what floats on it to ride the same waves (seaWaves.ts).
    seaState.time = u.uTime.value;
    seaState.wave = u.uWave.value;
    if (skyState.active) {
      u.uCloud.value = skyState.cloud;
      u.uNight.value = skyState.night;
      u.uRain.value = skyState.rain;
      u.uFlash.value = skyState.flash;
      u.uSunVisible.value = skyState.sunVisible;
      u.uMoonVisible.value = skyState.moonVisible;
      u.uSunDirection.value.copy(skyState.sunDirection);
      u.uMoonDirection.value.copy(skyState.moonDirection);
      u.uSky.value.copy(skyState.dayHorizon).lerp(NIGHT_SEA_SKY, skyState.night);
    }
    // The surf, from where you stand: distance to the waterline.
    const eye = viewerPosition(camera, scratchEye);
    u.uLamps.value = nearestSeaLamps(eye, u.uLampAt.value, u.uLampTo.value);
    const toWater = Math.max(0, coastX(eye.z) + BEACH_TO_WATER - eye.x);
    const near = Math.max(0, 1 - toWater / 85);
    // Out past it (swimming, in the bangka) the breakers fall behind: half
    // as loud 40 m out, so the boat's motor isn't buried under them.
    const out = Math.max(0, eye.x - coastX(eye.z) - BEACH_TO_WATER);
    const offshore = Math.max(0.5, 1 - out / 80);
    setSeaAmbience(near * near * offshore * (sheltered(eye.x, eye.y, eye.z) ? 0.35 : 1), wind);
  });

  return (
    <group userData={{ navIgnore: true }}>
      <mesh geometry={sand} material={sandMaterial} receiveShadow userData={{ navIgnore: true }} />
      <mesh geometry={sea} material={seaMaterial} frustumCulled={false} renderOrder={1} userData={{ navIgnore: true }} />
      <Resort onSit={onSit} occupiedSeatId={occupiedSeatId} />
      <Reef />
      <SeaLife />
      <Wreck />
      <Underwater />
      <Sorbetes />
      <FishingRig />
      <RemoteFishing />
      <BeachLife />
    </group>
  );
}
