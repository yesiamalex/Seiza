import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { worldModuleSettled } from "../worlds/WorldExtension";
import { compileQuietly, compileShadows } from "../scene/warmPrograms";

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
