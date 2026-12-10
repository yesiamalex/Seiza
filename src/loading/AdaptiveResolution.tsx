import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { afterSession, storedScale, storeScale } from "../xr/xrScale";

/** Below this, averaged over a stretch, the frame rate is struggling. */
const SLOW_FPS = 40;
/** At or above this for a long stretch, it has room to spare. */
const EASY_FPS = 57;
/** How long a stretch is averaged over, seconds. */
const STRETCH = 5;
/** Nothing is judged this soon after the world appears (it's still settling). */
const SETTLE = 10;
/** At least this long between two steps down. */
const STEP_DOWN_GAP = 10;
/** Back up a step only after this long at ease: once a minute at most. */
const STEP_UP_AFTER = 60;
const STEP = 0.15;
/** Never below this share of the starting resolution. */
const FLOOR = 0.6;

/**
 * Inside the Canvas: draws at a little less of the screen's resolution when
 * the frame rate stays low (a crowd, a weak GPU).
 *
 * It used to go down at under 40 fps and straight back up over 55, every
 * few seconds, with the resolution kept in App's state: a scene hovering
 * between the two flipped back and forth, and every flip re-rendered the
 * whole app and resized the canvas, a hitch of its own each time (the
 * "good, then bad, then good" frame rate). Now it sets the pixel ratio
 * directly (no re-render), steps down only after a sustained struggle, and
 * steps back up only after a whole minute at ease, so it settles instead of
 * oscillating.
 *
 * Never in a headset: changing the canvas mid-session resized the view and
 * squashed its panels. There each session is only measured, and the next
 * one starts a step softer or sharper from it (xr/xrScale.ts).
 */
export function AdaptiveResolution({ base }: { base: number }) {
  const gl = useThree((s) => s.gl);
  const setDpr = useThree((s) => s.setDpr);
  const state = useRef({ scale: 1, frames: 0, time: 0, alive: 0, lastDown: -Infinity, easySince: Infinity });
  const xr = useRef({ frames: 0, time: 0, alive: 0, target: 72 });

  // A headset session: counted from its start, judged at its end.
  useEffect(() => {
    const start = () => {
      xr.current = { frames: 0, time: 0, alive: 0, target: 72 };
    };
    const end = () => {
      // (The session is already gone here: its frame rate was kept while it ran.)
      const { frames, time, target } = xr.current;
      storeScale(afterSession(storedScale(), time > 0 ? frames / time : NaN, target, time));
    };
    gl.xr.addEventListener("sessionstart", start);
    gl.xr.addEventListener("sessionend", end);
    return () => {
      gl.xr.removeEventListener("sessionstart", start);
      gl.xr.removeEventListener("sessionend", end);
    };
  }, [gl]);

  // A new graphics setting (a new base): start again from full.
  useEffect(() => {
    const s = state.current;
    s.scale = 1;
    s.frames = s.time = 0;
    s.alive = 0;
    s.easySince = Infinity;
    setDpr(base);
  }, [base, setDpr]);

  useFrame((_, delta) => {
    if (gl.xr.isPresenting) {
      // The first seconds load and settle; a headset off says nothing.
      const x = xr.current;
      if (delta > 0.5) return;
      x.alive += delta;
      if (x.alive < SETTLE) return;
      x.target = gl.xr.getSession()?.frameRate ?? x.target;
      x.frames += 1;
      x.time += delta;
      return;
    }
    const s = state.current;
    // A hidden tab or a long hitch says nothing about the frame rate.
    if (delta > 0.5) return;
    s.alive += delta;
    s.frames += 1;
    s.time += delta;
    if (s.time < STRETCH) return;
    const fps = s.frames / s.time;
    s.frames = s.time = 0;
    if (s.alive < SETTLE) return;
    if (fps < SLOW_FPS) {
      s.easySince = Infinity;
      if (s.alive - s.lastDown < STEP_DOWN_GAP || s.scale <= FLOOR) return;
      s.scale = Math.max(FLOOR, Math.round((s.scale - STEP) * 100) / 100);
      s.lastDown = s.alive;
      setDpr(Math.max(0.75, base * s.scale));
    } else if (fps >= EASY_FPS && s.scale < 1) {
      if (s.easySince === Infinity) s.easySince = s.alive;
      if (s.alive - s.easySince < STEP_UP_AFTER) return;
      s.scale = Math.min(1, Math.round((s.scale + STEP) * 100) / 100);
      s.easySince = s.alive;
      setDpr(Math.max(0.75, base * s.scale));
    } else s.easySince = Infinity;
  });
  return null;
}
