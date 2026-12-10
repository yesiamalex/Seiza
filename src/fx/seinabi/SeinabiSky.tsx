/**
 * Seinabi's fireworks, drawn: every shell of every show in one cloud of
 * points, a single draw. Each point knows only its direction, its shell's
 * slot and a random number; where it is at any moment (climbing, bursting
 * out, slowing, drooping, fading) is worked out on the GPU from a dozen
 * numbers per shell. Nothing moves on the CPU, nothing is allocated while
 * it plays, and when no show is on it isn't drawn at all.
 *
 * Japanese shells (warimono): round, a core of other-coloured stars inside
 * (shin-iri), stars that change colour in flight (henka), golden willows
 * (kamuro) that glitter as they fall. Each star is white-hot at its heart
 * with a soft halo round it; each burst flashes, and lights the sky round
 * it in its colour for a moment: two more points a shell, no lights.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { burstSound, HENKA, KIKU, launchSound, RING, shows, viewer, WILLOW } from "./seinabi";
import { viewerPosition } from "../../xr/viewer";
import { noRaycast } from "../../scene/kit";

/** Shells in the air at once, and the stars in each. */
const SLOTS = 20;
const SPARKS = 220;
/** Per shell: each star and its trail, then its flash and its glow on the sky. */
const PER_SLOT = SPARKS * 2 + 2;

const W = WILLOW.toFixed(1);
const vertexShader = /* glsl */ `
  attribute vec3 dir;
  attribute float slot;
  attribute float rnd;
  attribute float tail;
  uniform vec4 uA[${SLOTS}];
  uniform vec4 uB[${SLOTS}];
  uniform vec4 uC[${SLOTS}];
  uniform vec4 uD[${SLOTS}];
  uniform float uTime;
  uniform float uPx;
  // Sparks' largest size scales with the eye's pixels (a headset's are
  // finer); the flash and glow keep a fixed cap, the fill-rate budget.
  uniform float uCapScale;
  uniform float uGlowCap;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSoft;

  void main() {
    int i = int(slot);
    vec4 A = uA[i];
    vec4 B = uB[i];
    vec4 C = uC[i];
    vec4 D = uD[i];
    float t = uTime - A.w;
    float kind = B.w;
    float climb = C.w;
    float flags = D.w;
    bool pistil = mod(flags, 2.0) >= 1.0;
    bool henka = mod(floor(flags / 2.0), 2.0) >= 1.0;
    bool glitter = flags >= 4.0;
    vec3 p = A.xyz;
    float alpha = 0.0;
    float size = 0.0;
    float maxPx = 40.0 * uCapScale;
    vSoft = 0.0;
    vColor = B.rgb;
    if (tail > 1.5) {
      // The burst's flash (white, quick) and its glow on the sky (its colour, lingering).
      bool glow = tail > 2.5;
      if (climb > 0.0 && t >= 0.0) {
        float life = C.y;
        if (glow) {
          alpha = 0.95 * exp(-t * 0.8) * smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(life * 0.6, life, t));
          size = C.x * 3.0;
          vColor = B.rgb;
          vSoft = 1.0;
        } else {
          alpha = t < 0.35 ? pow(1.0 - t / 0.35, 2.0) : 0.0;
          size = C.x * 0.9;
          vColor = mix(vec3(1.0, 0.95, 0.85), B.rgb, 0.25) * 1.4;
          vSoft = 0.6;
        }
        maxPx = uGlowCap;
      }
    } else if (climb > 0.0 && t < 0.0 && t > -C.z && rnd < 0.12 && tail < 0.5) {
      // The climb: a spark and its trail, slowing toward the top (eased out).
      float u = clamp(1.0 + t / C.z - rnd * 0.9, 0.0, 1.0);
      float e = 1.0 - pow(1.0 - u, 2.4);
      p = A.xyz - vec3(sin(u * 9.0 + rnd * 20.0) * 0.12, climb * (1.0 - e), 0.0);
      alpha = (1.0 - rnd * 7.0);
      size = 0.55;
      vColor = vec3(1.0, 0.75, 0.42) * 1.3;
    } else if (climb > 0.0 && t >= 0.0) {
      bool willow = kind == ${W};
      float lag = tail * (willow ? 0.16 : 0.09);
      float tt = max(0.0, t - lag);
      float life = C.y;
      float k = tt / life;
      vec3 d = dir;
      if (kind == ${RING.toFixed(1)}) {
        // A ring: its stars round one circle, tipped toward you a little.
        vec2 c = normalize(dir.xz + 1e-4);
        d = vec3(c.x, c.y * 0.42, c.y * 0.9);
      }
      // A core of other-coloured stars, half as far out.
      bool core = pistil && rnd < 0.3;
      float reach = core ? 0.48 : 1.0;
      // Out fast and slowing (ease out), then falling: willows most.
      float spread = 1.0 - pow(1.0 - min(1.0, tt / (life * (willow ? 0.32 : 0.42))), 3.0);
      float droop = (willow ? 2.4 : 1.0) * tt * tt;
      p = A.xyz + d * C.x * reach * spread * mix(0.9, 1.0, rnd) - vec3(0.0, droop, 0.0);
      // Eased in and out.
      alpha = smoothstep(0.0, 0.05, tt) * (1.0 - smoothstep(0.5, 1.0, k));
      // Glittering stars twinkle as they die, warm white.
      vec3 colour = core ? D.rgb : B.rgb;
      if (henka && !core) colour = mix(B.rgb, D.rgb, smoothstep(0.38, 0.5, k));
      if (glitter || willow) {
        float sparkle = smoothstep(0.4, 0.7, k);
        alpha *= mix(1.0, step(0.5, fract(rnd * 53.0 + uTime * (willow ? 7.0 : 11.0))), sparkle);
        if (glitter && !willow) colour = mix(colour, vec3(1.0, 0.92, 0.75), sparkle);
      }
      // Tails only on chrysanthemums and willows, fainter.
      bool trails = willow || kind == ${KIKU.toFixed(1)};
      alpha *= tail > 0.5 ? (trails ? 0.4 : 0.0) : 1.0;
      // White-hot at the burst, its colour after, bright and dimming.
      vColor = mix(vec3(1.0, 0.97, 0.9), colour, smoothstep(0.0, 0.1, k)) * (1.75 - 0.75 * k);
      size = mix(2.3, 1.25, smoothstep(0.0, 0.3, k)) * (tail > 0.5 ? 0.7 : 1.0);
      if (k >= 1.0) alpha = 0.0;
    }
    vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = alpha > 0.0 ? clamp(size * uPx / max(1.0, -mv.z), 1.5, maxPx) : 0.0;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSoft;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float r = min(1.0, dot(q, q) * 4.0);
    float fall = 1.0 - r;
    // A star: a white-hot heart in a halo of its colour. A glow: just soft.
    float halo = vSoft > 0.0 ? fall * fall * fall : fall * fall;
    float heart = vSoft > 0.5 ? 0.0 : pow(fall, 12.0);
    float a = vAlpha * halo;
    if (a < 0.004) discard;
    gl_FragColor = vec4((vColor * halo + vec3(heart) * 0.55) * vAlpha, a);
  }
`;

function buildSparks() {
  const n = SLOTS * PER_SLOT;
  const dir = new Float32Array(n * 3);
  const slot = new Float32Array(n);
  const rnd = new Float32Array(n);
  const tail = new Float32Array(n);
  let v = 0;
  for (let s = 0; s < SLOTS; s++) {
    for (let k = 0; k < SPARKS; k++) {
      // Spread evenly over a sphere (a Fibonacci lattice), jittered.
      const y = 1 - ((k + 0.5) / SPARKS) * 2;
      const rad = Math.sqrt(1 - y * y);
      const a = k * 2.399963 + s * 0.7;
      const r = Math.random();
      for (const t of [0, 1]) {
        dir.set([Math.cos(a) * rad, y, Math.sin(a) * rad], v * 3);
        slot[v] = s;
        rnd[v] = r;
        tail[v] = t;
        v++;
      }
    }
    // Its flash, and its glow.
    for (const t of [2, 3]) {
      slot[v] = s;
      rnd[v] = 0.5;
      tail[v] = t;
      v++;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("dir", new THREE.Float32BufferAttribute(dir, 3));
  g.setAttribute("slot", new THREE.Float32BufferAttribute(slot, 1));
  g.setAttribute("rnd", new THREE.Float32BufferAttribute(rnd, 1));
  g.setAttribute("tail", new THREE.Float32BufferAttribute(tail, 1));
  return g;
}

export function Seinabi() {
  const geometry = useMemo(buildSparks, []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uA: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) },
          uB: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) },
          uC: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) },
          uD: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) },
          uTime: { value: 0 },
          uPx: { value: 500 },
          uCapScale: { value: 1 },
          uGlowCap: { value: 520 },
        },
      }),
    []
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material]
  );
  const points = useRef<THREE.Points>(null);
  const size = useThree((s) => s.size);
  // Each slot: when it's free again, and a burst still to be heard.
  const slots = useMemo(() => Array.from({ length: SLOTS }, () => ({ freeAt: 0, boomAt: Infinity, kind: 0, radius: 0, flags: 0 })), []);
  const started = useMemo(() => new WeakMap<object, number>(), []);
  const origin = useMemo(() => performance.now() / 1000, []);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const forward = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera, gl }) => {
    viewerPosition(camera, eye);
    camera.getWorldDirection(forward);
    viewer.eye = [eye.x, eye.y, eye.z];
    viewer.forward = [forward.x, forward.y, forward.z];
    const now = performance.now() / 1000;
    const u = material.uniforms;
    u.uTime.value = now - origin;
    // Pixels per unit of size at one metre: from the canvas on a screen, and
    // in a headset from an eye's own framebuffer and projection (the canvas
    // there is the page's, nothing to do with what each eye draws).
    const xrLayer = gl.xr.isPresenting ? gl.xr.getBaseLayer() : null;
    // A WebGL layer says framebufferHeight; a projection layer, textureHeight (each eye's).
    const dims = xrLayer as { framebufferHeight?: number; textureHeight?: number } | null;
    const eyeH = dims ? (dims.textureHeight ?? dims.framebufferHeight ?? 0) : 0;
    if (eyeH > 0) {
      const eyeCam = gl.xr.getCamera().cameras[0];
      const focal = eyeCam ? eyeCam.projectionMatrix.elements[5] : 1;
      u.uPx.value = (eyeH * focal) / 2;
      u.uCapScale.value = Math.max(1, eyeH / Math.max(1, size.height));
      // Each eye draws it, at up to 90 frames a second: a third of the
      // glow's screen area (sixty per cent of the width), which still
      // fills the sky around a burst.
      u.uGlowCap.value = 320;
    } else {
      const fov = (camera as THREE.PerspectiveCamera).fov ?? 60;
      u.uPx.value = size.height / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
      u.uCapScale.value = 1;
      u.uGlowCap.value = 520;
    }
    let busy = false;
    // Shells whose moment has come go up, each into a free slot.
    for (let s = shows.length - 1; s >= 0; s--) {
      const show = shows[s];
      let next = started.get(show) ?? 0;
      while (next < show.shells.length && now >= show.start + show.shells[next].launch) {
        const shell = show.shells[next++];
        const i = slots.findIndex((x) => x.freeAt <= now);
        if (i < 0) continue;
        const burst = show.start + shell.launch + shell.rise;
        u.uA.value[i].set(shell.at[0], shell.at[1], shell.at[2], burst - origin);
        u.uB.value[i].set(shell.color[0], shell.color[1], shell.color[2], shell.kind);
        u.uC.value[i].set(shell.radius, shell.life, shell.rise, Math.max(1, shell.at[1] - show.base));
        u.uD.value[i].set(shell.color2[0], shell.color2[1], shell.color2[2], shell.flags);
        Object.assign(slots[i], { freeAt: burst + shell.life + 0.4, boomAt: burst, kind: shell.kind, radius: shell.radius, flags: shell.flags });
        const d = Math.hypot(shell.at[0] - eye.x, show.base - eye.y, shell.at[2] - eye.z);
        // Most whistle up; the quick little ones (Senrin's) and some rings just hiss.
        launchSound(d, shell.rise, shell.radius > 11 && !(shell.kind === RING && shell.flags & HENKA));
      }
      started.set(show, next);
      if (next >= show.shells.length) shows.splice(s, 1);
    }
    for (let i = 0; i < SLOTS; i++) {
      const slot = slots[i];
      if (now >= slot.boomAt) {
        slot.boomAt = Infinity;
        const a = u.uA.value[i];
        burstSound(Math.hypot(a.x - eye.x, a.y - eye.y, a.z - eye.z), slot.kind, slot.radius, slot.flags);
      }
      if (slot.freeAt > now) busy = true;
      // A finished slot draws nothing.
      else u.uC.value[i].w = 0;
    }
    if (points.current) points.current.visible = busy;
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} renderOrder={5} visible={false} raycast={noRaycast} />;
}
