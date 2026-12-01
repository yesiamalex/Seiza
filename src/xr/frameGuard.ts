import type * as THREE from "three";

/**
 * Keeps a headset's frames coming whatever goes wrong in one.
 *
 * In a headset, three.js asks for the next frame only after this one's
 * work is done (WebGLAnimation), so a single error thrown by anything that
 * runs every frame stops every frame after it: the headset shows the last
 * picture, frozen, and nothing but taking it off gets you out. On a flat
 * screen React Three Fiber asks first, so the same error goes unnoticed.
 *
 * So each headset frame runs inside a catch: an error is reported (once a
 * kind, to the console and to whoever listens, the headset menu showing
 * it), the world is still drawn so your head keeps moving the view, and the
 * next frame comes as usual.
 */
type Listener = (message: string) => void;
const listeners = new Set<Listener>();
const seen = new Map<string, number>();

export function onFrameError(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The errors seen this visit, by message, and how many times: for the console in a headset's remote debugging. */
export const frameErrors = seen;

export function reportFrameError(error: unknown): void {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  const count = (seen.get(message) ?? 0) + 1;
  seen.set(message, count);
  if (count > 1) return;
  console.error("A frame went wrong; the world keeps running.", error);
  for (const listener of listeners) listener(message);
}

/** Wraps the headset's frame loop (gl.xr.setAnimationLoop) in the catch above. */
export function guardXrFrames(gl: THREE.WebGLRenderer, draw: () => void): void {
  const xr = gl.xr as THREE.WebXRManager & { __seizaGuarded?: boolean };
  if (xr.__seizaGuarded) return;
  xr.__seizaGuarded = true;
  const setLoop = xr.setAnimationLoop.bind(xr);
  xr.setAnimationLoop = (callback: XRFrameRequestCallback | null) =>
    setLoop(
      callback
        ? (time: number, frame: XRFrame) => {
            try {
              callback(time, frame);
            } catch (error) {
              reportFrameError(error);
              try {
                draw();
              } catch {
                // Drawing itself is what failed: the next frame tries again.
              }
            }
          }
        : null
    );
}
