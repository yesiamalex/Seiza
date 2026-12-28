/**
 * Under the sea: what it's like with your eyes below the water (diving,
 * beach/dive.ts). Drawn only while they are, at little cost:
 *
 * - **The water** closes in: its own fog, sea-green and near, bluer and
 *   darker the deeper you go, black-blue at night; a dome round you takes
 *   the water's colour, lighter overhead, dark below, so nothing of the sky
 *   or the land shows through it.
 * - **The surface** from below is Beach.tsx's sea, its underside: the sky
 *   through a bright window overhead, a mirror of the deep beyond it.
 * - **Light** comes down in shafts that sway and pulse, and the caustics'
 *   net (caustics.ts) wanders over the sand, the reef and the wreck.
 * - **Specks** drift in the water round you, so moving through it feels
 *   like moving through something.
 * - **Bubbles** rise from every diver's breath, yours with a burble, and
 *   from a few vents in the seabed.
 * - **Sound** goes through water: muffled, with its own low hush
 *   (audio/sfx.ts setUnderwater).
 *
 * The clock and strength of the caustics are set here every frame, so
 * they shimmer seen through the shallows from the beach too.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { skyState } from "../../sky/skyState";
import { setUnderwater } from "../../audio/sfx";
import { noiseHit, toneHit, voice } from "../../addons/sound";
import { LOCAL_AVATAR } from "../../addons/avatars";
import { eachDiver } from "../../avatar/SwimLayer";
import { viewerPosition } from "../../xr/viewer";
import { coastX, onShore, SHORE, shoreY } from "../layout";
import { noRaycast } from "../kit";
import { seaRise } from "./seaWaves";
import { causticUniforms } from "./caustics";
import { diving, eyeUnderSea } from "./dive";
import { VENTS } from "./seabed";

/** The water's colour, near the surface and deeper, by day; and by night. */
const SHALLOW = new THREE.Color("#2f97a8");
const DEEP = new THREE.Color("#0c4a66");
const NIGHT_WATER = new THREE.Color("#04141f");
/** How far you can see, metres: by day, and by night. */
const SEE_DAY = 30;
const SEE_NIGHT = 13;
/** The dome round you, inside the fog's far edge. */
const DOME = 26;

const SHAFTS = 25;
const SHAFT_CELL = 5.5;
const SPECKS = 520;
const BUBBLES = 180;

const scratchEye = new THREE.Vector3();
const scratchColor = new THREE.Color();

/** A number from a place, for things that sit at fixed spots on a grid. */
const hash2 = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// --- light shafts ------------------------------------------------------------

const shaftVertex = /* glsl */ `
  uniform float uTime;
  uniform vec3 uLean;
  varying vec2 vUv;
  varying float vFade;
  varying float vSeed;
  void main() {
    vec3 base = instanceMatrix[3].xyz;
    float width = length(instanceMatrix[0].xyz);
    float height = length(instanceMatrix[1].xyz);
    vSeed = fract(sin(dot(base.xz, vec2(12.9898, 78.233))) * 43758.5453);
    // Turned to face you about the upright, leaning the way the light comes.
    vec3 toEye = cameraPosition - base;
    vec3 side = normalize(vec3(toEye.z, 0.0, -toEye.x) + vec3(1e-4, 0.0, 0.0));
    float down = -position.y;
    vec3 p = base + side * position.x * width * (1.0 + 0.6 * down) + vec3(0.0, position.y * height, 0.0) + uLean * down * height;
    p.xz += vec2(sin(uTime * 0.4 + vSeed * 6.3), cos(uTime * 0.33 + vSeed * 4.1)) * 0.35 * down;
    vUv = vec2(position.x + 0.5, down);
    vFade = 1.0 - smoothstep(9.0, 24.0, distance(cameraPosition, p));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const shaftFragment = /* glsl */ `
  uniform float uTime;
  uniform float uStrength;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying float vFade;
  varying float vSeed;
  void main() {
    float across = 1.0 - pow(abs(vUv.x * 2.0 - 1.0), 1.6);
    float along = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
    float pulse = 0.55 + 0.45 * sin(uTime * (0.5 + vSeed * 0.6) + vSeed * 20.0);
    float a = across * across * along * pulse * vFade * uStrength;
    gl_FragColor = vec4(uColor * a, 1.0);
  }
`;

// --- specks in the water ----------------------------------------------------------

const speckVertex = /* glsl */ `
  uniform float uTime;
  uniform float uSea;
  uniform float uPixels;
  varying float vAlpha;
  void main() {
    vec3 box = vec3(16.0, 9.0, 16.0);
    vec3 drift = vec3(uTime * 0.04, -uTime * 0.03, uTime * 0.02);
    vec3 w = mod(position * box + drift - cameraPosition + box * 0.5, box) + cameraPosition - box * 0.5;
    w.x += sin(uTime * 0.7 + position.y * 40.0) * 0.05;
    vec4 mv = viewMatrix * vec4(w, 1.0);
    float d = -mv.z;
    vAlpha = step(w.y, uSea - 0.05) * (1.0 - smoothstep(4.0, 8.0, length(w - cameraPosition))) * smoothstep(0.2, 0.6, d);
    gl_PointSize = clamp(uPixels * 0.022 / max(d, 0.1), 1.0, 5.0);
    gl_Position = projectionMatrix * mv;
  }
`;
const speckFragment = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = dot(c, c) * 4.0;
    if (r > 1.0) discard;
    gl_FragColor = vec4(uColor, vAlpha * (1.0 - r) * 0.55);
  }
`;

// --- bubbles -----------------------------------------------------------------------

const bubbleVertex = /* glsl */ `
  attribute float aSize;
  uniform float uPixels;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float d = -mv.z;
    vAlpha = step(0.001, aSize) * (1.0 - smoothstep(10.0, 20.0, d));
    gl_PointSize = clamp(uPixels * aSize / max(d, 0.1), 0.0, 64.0);
    gl_Position = projectionMatrix * mv;
  }
`;
const bubbleFragment = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c) * 2.0;
    if (r > 1.0) discard;
    // A ring, bright at its rim, a highlight up on one side.
    float rim = smoothstep(0.62, 0.92, r) * (1.0 - smoothstep(0.92, 1.0, r));
    float glint = 1.0 - smoothstep(0.0, 0.22, length(c - vec2(-0.16, 0.18)));
    gl_FragColor = vec4(uColor, (rim * 0.75 + glint * 0.9 + 0.06) * vAlpha);
  }
`;

interface Bubble {
  alive: boolean;
  x: number;
  y: number;
  z: number;
  size: number;
  rise: number;
  wobble: number;
}

/** A diver's breath out: a burble of little bubbles, heard through water. */
function burble(distance?: number) {
  const v = voice(0.5, distance, 12, 1.4);
  if (!v) return;
  for (let i = 0; i < 7; i++) {
    const f = 260 + Math.random() * 380;
    toneHit(v, { frequency: f, sweepTo: f * (1.8 + Math.random()), duration: 0.05 + Math.random() * 0.04, gain: 0.05 + Math.random() * 0.05, type: "sine", delay: i * 0.07 + Math.random() * 0.06 });
  }
  noiseHit(v, { frequency: 420, duration: 0.5, gain: 0.04, type: "bandpass", q: 1.2 });
}

export function Underwater() {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const parts = useMemo(() => {
    // The dome: the water's colour all round, lighter overhead.
    const dome = new THREE.SphereGeometry(DOME, 24, 12);
    const tint = new Float32Array(dome.attributes.position.count * 3).fill(1);
    dome.setAttribute("color", new THREE.BufferAttribute(tint, 3));
    // Not tone mapped: the fog it meets at the horizon isn't either. Drawn
    // first, and hiding what's past it (the sky, the far land), which the
    // fog has all but swallowed by then anyway.
    const domeMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false });

    const shaftGeometry = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, -0.5, 0);
    const shaftMaterial = new THREE.ShaderMaterial({
      vertexShader: shaftVertex,
      fragmentShader: shaftFragment,
      uniforms: { uTime: { value: 0 }, uStrength: { value: 0 }, uColor: { value: new THREE.Color("#bfefe6") }, uLean: { value: new THREE.Vector3(0.15, 0, 0.05) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const shafts = new THREE.InstancedMesh(shaftGeometry, shaftMaterial, SHAFTS);
    shafts.frustumCulled = false;
    shafts.raycast = noRaycast;
    shafts.count = 0;

    const speckGeometry = new THREE.BufferGeometry();
    const sp = new Float32Array(SPECKS * 3);
    for (let i = 0; i < sp.length; i++) sp[i] = Math.random();
    speckGeometry.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    const speckMaterial = new THREE.ShaderMaterial({
      vertexShader: speckVertex,
      fragmentShader: speckFragment,
      uniforms: { uTime: { value: 0 }, uSea: { value: SHORE.seaY }, uPixels: { value: 400 }, uColor: { value: new THREE.Color("#d8efe8") } },
      transparent: true,
      depthWrite: false,
    });
    const specks = new THREE.Points(speckGeometry, speckMaterial);
    specks.frustumCulled = false;
    specks.raycast = noRaycast;

    const bubbleGeometry = new THREE.BufferGeometry();
    bubbleGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BUBBLES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    bubbleGeometry.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(BUBBLES), 1).setUsage(THREE.DynamicDrawUsage));
    const bubbleMaterial = new THREE.ShaderMaterial({
      vertexShader: bubbleVertex,
      fragmentShader: bubbleFragment,
      uniforms: { uPixels: { value: 400 }, uColor: { value: new THREE.Color("#e8fbff") } },
      transparent: true,
      depthWrite: false,
    });
    const bubbles = new THREE.Points(bubbleGeometry, bubbleMaterial);
    bubbles.frustumCulled = false;
    bubbles.raycast = noRaycast;
    return { dome, domeMaterial, shafts, specks, bubbles };
  }, []);
  useEffect(
    () => () => {
      parts.dome.dispose();
      parts.domeMaterial.dispose();
      parts.shafts.geometry.dispose();
      (parts.shafts.material as THREE.Material).dispose();
      parts.specks.geometry.dispose();
      (parts.specks.material as THREE.Material).dispose();
      parts.bubbles.geometry.dispose();
      (parts.bubbles.material as THREE.Material).dispose();
      setUnderwater(0);
    },
    [parts]
  );

  const dome = useRef<THREE.Mesh>(null);
  const group = useRef<THREE.Group>(null);
  const scene = useThree((state) => state.scene);
  const water = useRef({ under: false, color: new THREE.Color(), see: SEE_DAY });
  // The water's own fog, the scene's while you're under (whatever it had
  // is put back when you come up).
  const fog = useMemo(() => Object.assign(new THREE.Fog("#2f97a8", 0.5, SEE_DAY), { name: "underwater" }), []);
  const dryFog = useRef<THREE.Scene["fog"]>(null);
  const gl = useThree((state) => state.gl);
  const warmed = useRef(false);
  useEffect(
    () => () => {
      if (scene.fog === fog) scene.fog = dryFog.current;
    },
    [scene, fog]
  );
  const pool = useMemo<Bubble[]>(() => Array.from({ length: BUBBLES }, () => ({ alive: false, x: 0, y: 0, z: 0, size: 0, rise: 0, wobble: 0 })), []);
  const breathAt = useRef(new Map<string, number>());
  const ventAt = useRef(0);
  const time = useRef(0);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const scaleV = useMemo(() => new THREE.Vector3(), []);
  const placeV = useMemo(() => new THREE.Vector3(), []);
  const noTurn = useMemo(() => new THREE.Quaternion(), []);

  const blow = (x: number, y: number, z: number, count: number, spread: number) => {
    for (const b of pool) {
      if (count <= 0) break;
      if (b.alive) continue;
      b.alive = true;
      b.x = x + (Math.random() - 0.5) * spread;
      b.y = y + (Math.random() - 0.5) * spread;
      b.z = z + (Math.random() - 0.5) * spread;
      b.size = 0.02 + Math.random() * 0.045;
      b.rise = 0.55 + Math.random() * 0.5 + b.size * 6;
      b.wobble = Math.random() * 10;
      count--;
    }
  };


  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    time.current += dt;
    const t = time.current;
    const eye = viewerPosition(state.camera, scratchEye);
    const w = water.current;
    const under = eyeUnderSea(eye);
    w.under = under;
    const night = skyState.active ? skyState.night : 0;
    const sun = skyState.active ? (1 - night) * (0.45 + 0.55 * skyState.sunVisible) * (1 - 0.5 * skyState.cloud) : 0.8;

    // The caustics, from here for everyone (they show through the shallows from the beach).
    causticUniforms.uCausticTime.value = t;
    causticUniforms.uCausticLight.value = 0.75 * sun;

    setUnderwater(under ? 1 : 0);
    if (under && scene.fog !== fog) {
      dryFog.current = scene.fog;
      scene.fog = fog;
    } else if (!under && scene.fog === fog) {
      scene.fog = dryFog.current;
    }
    // Every material in view needs its foggy version under the water: made
    // ahead, in the background, as you start to swim, so the first dive
    // doesn't stall on it.
    if (!warmed.current && diving.get().swimming && !under) {
      warmed.current = true;
      const was = scene.fog;
      scene.fog = fog;
      gl.compileAsync(scene, state.camera).catch(() => {});
      scene.fog = was;
    }
    if (group.current) group.current.visible = under;

    // Bubbles: breath from every diver (every few seconds each), the vents' streams.
    const me = diving.get();
    eachDiver((key, head) => {
      const next = breathAt.current.get(key) ?? t + 1 + Math.random() * 2;
      if (t >= next) {
        blow(head.x, head.y + 0.05, head.z, 7 + Math.floor(Math.random() * 6), 0.12);
        breathAt.current.set(key, t + 2.6 + Math.random() * 1.6);
        if (under) burble(key === LOCAL_AVATAR ? undefined : Math.hypot(head.x - eye.x, head.y - eye.y, head.z - eye.z));
      } else breathAt.current.set(key, next);
    });
    if (!me.under) breathAt.current.delete(LOCAL_AVATAR);
    if (under && t >= ventAt.current) {
      ventAt.current = t + 0.18;
      const v = VENTS[Math.floor(Math.random() * VENTS.length)];
      blow(v[0], shoreY(Math.max(0, v[0] - coastX(v[1]))) + 0.05, v[1], 1, 0.08);
    }
    const pos = parts.bubbles.geometry.attributes.position as THREE.BufferAttribute;
    const sizes = parts.bubbles.geometry.attributes.aSize as THREE.BufferAttribute;
    let any = false;
    for (let i = 0; i < BUBBLES; i++) {
      const b = pool[i];
      if (b.alive) {
        b.y += b.rise * dt;
        b.x += Math.sin(t * 5 + b.wobble) * 0.12 * dt;
        b.z += Math.cos(t * 4.3 + b.wobble) * 0.12 * dt;
        // Swelling a little as it rises, gone at the surface.
        b.size *= 1 + 0.05 * dt;
        if (b.y > SHORE.seaY + seaRise(b.x, b.z) - 0.02) b.alive = false;
      }
      pos.setXYZ(i, b.x, b.y, b.z);
      sizes.setX(i, b.alive ? b.size : 0);
      any ||= b.alive;
    }
    pos.needsUpdate = true;
    sizes.needsUpdate = true;
    parts.bubbles.visible = any && under;

    if (!under) return;

    // The water's colour here: lighter near the surface, by day.
    const depth = Math.max(0, SHORE.seaY - eye.y);
    w.color.copy(SHALLOW).lerp(DEEP, Math.min(1, depth / 4.5)).multiplyScalar(0.35 + 0.65 * sun).lerp(NIGHT_WATER, night);
    w.see = THREE.MathUtils.lerp(SEE_NIGHT, SEE_DAY, 1 - night) * (1 - 0.3 * (skyState.active ? skyState.rain : 0));
    fog.color.copy(w.color);
    fog.far = w.see;
    if (dome.current) {
      dome.current.position.copy(eye);
      dome.current.scale.setScalar((w.see * 0.97) / DOME);
      // The water's own colour level and above (the surface covers most of
      // the sky from down here, and its far edge fades into this), darker
      // below.
      const colors = parts.dome.attributes.color as THREE.BufferAttribute;
      const dp = parts.dome.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < colors.count; i++) {
        const up = dp.getY(i) / DOME;
        scratchColor.copy(w.color).multiplyScalar(up > 0 ? 1 : 1 + 0.75 * up);
        colors.setXYZ(i, scratchColor.r, scratchColor.g, scratchColor.b);
      }
      colors.needsUpdate = true;
    }

    // Shafts of light on a grid round you, each where the water's deep enough.
    const shafts = parts.shafts;
    const sm = shafts.material as THREE.ShaderMaterial;
    sm.uniforms.uTime.value = t;
    sm.uniforms.uStrength.value = 0.22 * sun;
    if (skyState.active) sm.uniforms.uLean.value.set(-skyState.sunDirection.x * 0.35, 0, -skyState.sunDirection.z * 0.35);
    let n = 0;
    const cx = Math.floor(eye.x / SHAFT_CELL);
    const cz = Math.floor(eye.z / SHAFT_CELL);
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const gx = cx + i;
        const gz = cz + j;
        if (hash2(gx, gz) < 0.35) continue;
        const x = (gx + hash2(gz, gx) * 0.8 + 0.1) * SHAFT_CELL;
        const z = (gz + hash2(gx + 7, gz - 3) * 0.8 + 0.1) * SHAFT_CELL;
        if (!onShore(x, z)) continue;
        const bed = shoreY(Math.max(0, x - coastX(z)));
        const tall = SHORE.seaY - bed;
        if (tall < 0.8) continue;
        placeV.set(x, SHORE.seaY, z);
        scaleV.set(0.7 + hash2(gx * 3, gz) * 1.3, tall, 1);
        shafts.setMatrixAt(n++, matrix.compose(placeV, noTurn, scaleV));
      }
    shafts.count = n;
    shafts.instanceMatrix.needsUpdate = true;

    const sp = parts.specks.material as THREE.ShaderMaterial;
    sp.uniforms.uTime.value = t;
    sp.uniforms.uPixels.value = size.height * 0.5 * (camera instanceof THREE.PerspectiveCamera ? 1 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) : 1);
    (sp.uniforms.uColor.value as THREE.Color).set("#d8efe8").multiplyScalar(0.3 + 0.7 * sun);
    (parts.bubbles.material as THREE.ShaderMaterial).uniforms.uPixels.value = sp.uniforms.uPixels.value;
  });

  return (
    <>
      <group ref={group} visible={false}>
        <mesh ref={dome} geometry={parts.dome} material={parts.domeMaterial} renderOrder={-1000} frustumCulled={false} raycast={noRaycast} userData={{ navIgnore: true }} />
        <primitive object={parts.shafts} />
        <primitive object={parts.specks} />
      </group>
      <primitive object={parts.bubbles} />
    </>
  );
}
