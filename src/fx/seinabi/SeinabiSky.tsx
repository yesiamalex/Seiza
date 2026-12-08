/**
 * Seinabi's fireworks, drawn: every shell of every show in one cloud of
 * points, a single draw. Each point knows only its direction, its shell's
 * slot and a random number; where it is at any moment (climbing, bursting
 * out, slowing, drooping, fading) is worked out on the GPU from a dozen
 * numbers per shell. Nothing moves on the CPU, nothing is allocated while
 * it plays, and when no show is on it isn't drawn at all.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { burstSound, launchSound, RING, shows, viewer, WILLOW } from "./seinabi";
import { viewerPosition } from "../../xr/viewer";
import { noRaycast } from "../../scene/kit";

/** Shells in the air at once, and the sparks in each. */
const SLOTS = 12;
const SPARKS = 150;

const vertexShader = /* glsl */ `
  attribute vec3 dir;
  attribute float slot;
  attribute float rnd;
  attribute float tail;
  uniform vec4 uA[${SLOTS}];
  uniform vec4 uB[${SLOTS}];
  uniform vec4 uC[${SLOTS}];
  uniform float uTime;
  uniform float uPx;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    int i = int(slot);
    vec4 A = uA[i];
    vec4 B = uB[i];
    vec4 C = uC[i];
    float t = uTime - A.w;
    float kind = B.w;
    float climb = C.w;
    vec3 p = A.xyz;
    float alpha = 0.0;
    float size = 0.0;
    vColor = B.rgb;
    if (climb > 0.0 && t < 0.0 && t > -C.z && rnd < 0.12 && tail < 0.5) {
      // The climb: a spark and its trail, slowing toward the top (eased out).
      float u = clamp(1.0 + t / C.z - rnd * 0.9, 0.0, 1.0);
      float e = 1.0 - pow(1.0 - u, 2.4);
      p = A.xyz - vec3(sin(u * 9.0 + rnd * 20.0) * 0.12, climb * (1.0 - e), 0.0);
      alpha = (1.0 - rnd * 7.0) * 0.9;
      size = 0.45;
      vColor = vec3(1.0, 0.8, 0.5);
    } else if (climb > 0.0 && t >= 0.0) {
      float lag = tail * (kind == ${WILLOW.toFixed(1)} ? 0.16 : 0.09);
      float tt = max(0.0, t - lag);
      float life = C.y;
      float k = tt / life;
      vec3 d = dir;
      if (kind == ${RING.toFixed(1)}) {
        // A ring: its sparks round one circle, tipped toward you a little.
        vec2 c = normalize(dir.xz + 1e-4);
        d = vec3(c.x, c.y * 0.42, c.y * 0.9);
      }
      // Out fast and slowing (ease out), then falling: willows most.
      float spread = 1.0 - pow(1.0 - min(1.0, tt / (life * (kind == ${WILLOW.toFixed(1)} ? 0.32 : 0.42))), 3.0);
      float droop = (kind == ${WILLOW.toFixed(1)} ? 2.6 : 1.1) * tt * tt;
      p = A.xyz + d * C.x * spread * mix(0.86, 1.0, rnd) - vec3(0.0, droop, 0.0);
      // Eased in and out; a willow's sparks twinkle as they die.
      alpha = smoothstep(0.0, 0.05, tt) * (1.0 - smoothstep(0.45, 1.0, k));
      if (kind == ${WILLOW.toFixed(1)}) alpha *= mix(1.0, step(0.45, fract(rnd * 53.0 + uTime * 7.0)), smoothstep(0.55, 0.85, k));
      // Tails only on chrysanthemums and willows, fainter.
      bool trails = kind == ${WILLOW.toFixed(1)} || kind == 1.0;
      alpha *= tail > 0.5 ? (trails ? 0.35 : 0.0) : 1.0;
      // White-hot at the burst, its colour after.
      vColor = mix(vec3(1.0, 0.96, 0.88), B.rgb, smoothstep(0.0, 0.12, k)) * (1.25 - 0.4 * k);
      size = mix(1.0, 0.58, smoothstep(0.0, 0.3, k));
      if (k >= 1.0) alpha = 0.0;
    }
    vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = alpha > 0.0 ? clamp(size * uPx / max(1.0, -mv.z), 1.5, 28.0) : 0.0;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float r = dot(q, q) * 4.0;
    float a = vAlpha * (1.0 - r) * (1.0 - r);
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

function buildSparks() {
  const n = SLOTS * SPARKS * 2;
  const dir = new Float32Array(n * 3);
  const slot = new Float32Array(n);
  const rnd = new Float32Array(n);
  const tail = new Float32Array(n);
  let v = 0;
  for (let s = 0; s < SLOTS; s++)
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
          uTime: { value: 0 },
          uPx: { value: 500 },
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
  const slots = useMemo(() => Array.from({ length: SLOTS }, () => ({ freeAt: 0, boomAt: Infinity, kind: 0 })), []);
  const started = useMemo(() => new WeakMap<object, number>(), []);
  const origin = useMemo(() => performance.now() / 1000, []);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const forward = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }) => {
    viewerPosition(camera, eye);
    camera.getWorldDirection(forward);
    viewer.eye = [eye.x, eye.y, eye.z];
    viewer.forward = [forward.x, forward.y, forward.z];
    const now = performance.now() / 1000;
    const u = material.uniforms;
    u.uTime.value = now - origin;
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 60;
    u.uPx.value = size.height / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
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
        slots[i].freeAt = burst + shell.life + 0.4;
        slots[i].boomAt = burst;
        slots[i].kind = shell.kind;
        const d = Math.hypot(shell.at[0] - eye.x, show.base - eye.y, shell.at[2] - eye.z);
        launchSound(d, shell.rise, shell.kind !== RING);
      }
      started.set(show, next);
      if (next >= show.shells.length) shows.splice(s, 1);
      busy = true;
    }
    for (let i = 0; i < SLOTS; i++) {
      const slot = slots[i];
      if (now >= slot.boomAt) {
        slot.boomAt = Infinity;
        const a = u.uA.value[i];
        burstSound(Math.hypot(a.x - eye.x, a.y - eye.y, a.z - eye.z), slot.kind);
      }
      if (slot.freeAt > now) busy = true;
      // A finished slot draws nothing.
      else u.uC.value[i].w = 0;
    }
    if (points.current) points.current.visible = busy;
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} renderOrder={5} visible={false} raycast={noRaycast} />;
}
