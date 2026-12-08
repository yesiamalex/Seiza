import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { worldModuleSettled } from "../worlds/WorldExtension";

/** Whether the world is on screen yet (the train's gone, or going). Until
 *  it is, nothing draws the world: see HoldWorld. */
let worldOnScreen = false;
export const worldShowing = () => worldOnScreen;
export function setWorldShowing(shown: boolean) {
  worldOnScreen = shown;
}

/**
 * Inside the Canvas, while the train is up: the world isn't drawn (its
 * frame loop still runs; only the drawing waits). Drawn behind the train,
 * every material that appeared had its shaders compiled there and then,
 * holding the main thread for seconds at a time, and the train, which
 * runs on that same thread, stood still. WarmUp compiles them all at
 * once, off the main thread where the browser can, before the first draw.
 */
export function HoldWorld() {
  // Any frame subscriber with a priority above 0 takes over drawing from R3F; this one draws nothing.
  useFrame(() => {}, 1);
  return null;
}

/**
 * Compiles every material in `scene` and resolves once the browser has
 * them ready, without holding this thread (as renderer.compileAsync). Its
 * own, because three's polls each material's program and throws, never to
 * resolve, if a material is disposed meanwhile: while a world loads things
 * are put up and taken down all the time, and the world then waited for
 * COMPILE_WAIT_MS for nothing. A material that's gone counts as done.
 */
function compileQuietly(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera): Promise<void> {
  const materials = gl.compile(scene, camera) as unknown as Set<THREE.Material>;
  return new Promise((resolve) => {
    const check = () => {
      for (const material of materials) {
        const program = (gl.properties.get(material) as { currentProgram?: { isReady(): boolean } }).currentProgram;
        if (!program || program.isReady()) materials.delete(material);
      }
      if (materials.size === 0) resolve();
      else window.setTimeout(check, 10);
    };
    check();
  });
}

/** What three's shadow map turns a material's side into (WebGLShadowMap). */
const SHADOW_SIDE: Record<THREE.Side, THREE.Side> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
/** Kept, never disposed: disposing them would delete the programs warmed for the shadow pass. */
const shadowWarmers: THREE.Material[] = [];

/**
 * The shadow pass's programs. three makes them as it draws the shadows
 * (a depth material per kind of caster), where compileAsync never looks,
 * so the first frame with shadows compiled them on the spot: seconds, on
 * the main thread, just as the train pulled in. Each caster is given the
 * material the shadow map would draw it with (as WebGLShadowMap's
 * getDepthMaterial sets it up) and compiled into a texture, as shadows are
 * drawn; programs are shared by what they are, so the shadow pass finds
 * them ready. Then everything gets its own materials back.
 */
function compileShadows(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Promise<unknown> {
  if (!gl.shadowMap.enabled) return Promise.resolve();
  let point = false;
  let other = false;
  scene.traverseVisible((o) => {
    const light = o as THREE.PointLight;
    if (!light.isLight || !light.castShadow) return;
    if (light.isPointLight) point = true;
    else other = true;
  });
  const vsm = gl.shadowMap.type === THREE.VSMShadowMap;
  const compiled: Promise<unknown>[] = [];
  for (const kind of [...(other ? ["depth"] : []), ...(point ? ["distance"] : [])] as const) {
    const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    scene.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      if (!(mesh.isMesh || (o as THREE.Line).isLine || (o as THREE.Points).isPoints) || !mesh.castShadow) return;
      const custom = kind === "depth" ? mesh.customDepthMaterial : mesh.customDistanceMaterial;
      const like = (m: THREE.Material): THREE.Material => {
        if (custom) return custom;
        const source = m as THREE.MeshStandardMaterial;
        const r = kind === "depth" ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }) : new THREE.MeshDistanceMaterial();
        shadowWarmers.push(r);
        r.visible = source.visible;
        (r as THREE.MeshDepthMaterial).wireframe = !!source.wireframe;
        r.side = source.shadowSide ?? (vsm ? source.side : SHADOW_SIDE[source.side]);
        r.alphaMap = source.alphaMap ?? null;
        r.alphaTest = source.alphaTest;
        r.map = source.map ?? null;
        r.clipShadows = source.clipShadows;
        r.clippingPlanes = source.clippingPlanes;
        r.clipIntersection = source.clipIntersection;
        r.displacementMap = source.displacementMap ?? null;
        r.displacementScale = source.displacementScale ?? 1;
        r.displacementBias = source.displacementBias ?? 0;
        return r;
      };
      swapped.push([mesh, mesh.material]);
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(like) : like(mesh.material);
    });
    // Into a texture, as shadows are drawn; compileAsync's compile is
    // synchronous, so the real materials can go straight back.
    const target = new THREE.WebGLRenderTarget(1, 1);
    const before = gl.getRenderTarget();
    gl.setRenderTarget(target);
    try {
      compiled.push(compileQuietly(gl, scene, camera).finally(() => target.dispose()));
    } finally {
      gl.setRenderTarget(before);
      for (const [mesh, material] of swapped) mesh.material = material;
    }
  }
  return Promise.all(compiled);
}

/** However things are going, the world is shown after this long. */
const MAX_WAIT_MS = 15_000;
/** The most the shaders are waited for, once everything's loaded. */
const COMPILE_WAIT_MS = 8_000;
/** Nothing loading for this long counts as done (one load often starts another). */
const QUIET_MS = 400;

/**
 * Inside the Canvas: says when the world is ready to be seen. Ready means
 * nothing is loading any more (models, the avatar, textures: drei's
 * progress, which every GLTFLoader reports to), the world's own code has
 * arrived, your avatar is built, and then every material in the scene has
 * had its shaders compiled (compileAsync, off the main thread where the
 * browser can), so the first frames after the crevice don't stall on it:
 * twice, once as drawn to the screen and once as drawn into a texture
 * (a mirror's picture and the room's still behind it need their own).
 */
export function WarmUp({
  worldId,
  avatarReady,
  root,
  onReady,
}: {
  worldId: string;
  avatarReady: boolean;
  /** The world's own group. While something under the canvas is still
   *  suspended (a font, a texture loaded outside the loading manager), R3F
   *  hides it, and compiling then would miss everything in it, the lights
   *  included: so that counts as still loading too. */
  root?: RefObject<THREE.Object3D | null>;
  onReady: () => void;
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const avatarRef = useRef(avatarReady);
  avatarRef.current = avatarReady;
  const readyRef = useRef(onReady);
  readyRef.current = onReady;

  useEffect(() => {
    let cancelled = false;
    let finished = false;
    const began = performance.now();
    let quietSince = 0;
    const timer = window.setInterval(() => {
      if (finished) return;
      const now = performance.now();
      const late = now - began > MAX_WAIT_MS;
      const busy = useProgress.getState().active || !worldModuleSettled(worldId) || !avatarRef.current || root?.current?.visible === false;
      if (busy && !late) {
        quietSince = 0;
        return;
      }
      if (!quietSince) quietSince = now;
      if (now - quietSince < QUIET_MS && !late) return;
      finished = true;
      window.clearInterval(timer);
      const show = () => requestAnimationFrame(() => requestAnimationFrame(() => !cancelled && readyRef.current()));
      const intoTexture = () => {
        // compile() picks each program by where it's drawn: set a target, and
        // it compiles the texture variants (compileAsync's compile is synchronous).
        const target = new THREE.WebGLRenderTarget(1, 1);
        const before = gl.getRenderTarget();
        gl.setRenderTarget(target);
        const compiled = compileQuietly(gl, scene, camera);
        gl.setRenderTarget(before);
        return compiled.finally(() => target.dispose());
      };
      // However the compiling goes (a driver that never says a program is
      // done would leave you on the train for good), in after a while.
      const enough = new Promise((resolve) => window.setTimeout(resolve, COMPILE_WAIT_MS));
      const compiled = compileQuietly(gl, scene, camera)
        .then(intoTexture)
        .then(() => compileShadows(gl, scene, camera))
        .then(() => {
          // In development: what was compiled here, to check later that nothing more is.
          if (import.meta.env.DEV) (window as unknown as { __warmPrograms: string[] }).__warmPrograms = (gl.info.programs ?? []).map((p) => `${p.name} ${p.cacheKey}`);
        });
      Promise.race([compiled, enough]).then(show, show);
    }, 200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [gl, scene, camera, worldId, root]);
  return null;
}
