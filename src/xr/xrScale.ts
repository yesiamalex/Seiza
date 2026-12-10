/**
 * How sharp a headset draws, chosen once as you enter VR and kept for the
 * whole visit in VR.
 *
 * A headset can't have its resolution changed mid-session: three.js refuses
 * while presenting, and resizing under it is what once squashed the setup
 * panel and made the view jump (AdaptiveResolution.tsx stays out of VR for
 * that reason). So instead of stepping during a session, each session is
 * measured, and the next one starts from what the last one could hold: a
 * session that kept dropping frames makes the next a step softer, one that
 * held its frame rate easily lets the next a step sharper again. It moves
 * one step per session, so it settles rather than swinging.
 *
 * Graphics set to High keeps full sharpness, whatever the frame rate; Low
 * starts no sharper than LOW_CAP.
 */
import type { GraphicsChoice } from "../scene/graphics";

const KEY = "seiza.xrScale.v1";
/** One step, as a share of the headset's recommended resolution. */
export const STEP = 0.1;
/** Never below this: text in the headset menu stays readable. */
export const FLOOR = 0.7;
/** Low graphics: no sharper than this. */
export const LOW_CAP = 0.8;
/** A session judged only after this long in it, seconds. */
export const MIN_SECONDS = 45;

/** The scale the next session starts at, from the stored one and the graphics setting. */
export function sessionScale(stored: number, graphics: GraphicsChoice): number {
  if (graphics === "high") return 1;
  const scale = Math.min(1, Math.max(FLOOR, Number.isFinite(stored) ? stored : 1));
  return graphics === "low" ? Math.min(scale, LOW_CAP) : scale;
}

/**
 * The stored scale after a session: what it averaged against what the
 * headset was asked for (72 frames a second on a Quest). Below 85% of it,
 * frames were dropping enough to feel: a step softer. At 97% or more,
 * there was room: a step sharper. Too short a session says nothing.
 */
export function afterSession(stored: number, fps: number, target: number, seconds: number): number {
  const scale = Math.min(1, Math.max(FLOOR, Number.isFinite(stored) ? stored : 1));
  if (seconds < MIN_SECONDS || !(target > 0) || !Number.isFinite(fps)) return scale;
  const round = (v: number) => Math.round(v * 100) / 100;
  if (fps < target * 0.85) return round(Math.max(FLOOR, scale - STEP));
  if (fps >= target * 0.97) return round(Math.min(1, scale + STEP));
  return scale;
}

export function storedScale(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return v > 0 ? v : 1;
  } catch {
    return 1;
  }
}

export function storeScale(scale: number): void {
  try {
    if (scale >= 1) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(scale));
  } catch {
    // No storage: every session starts sharp.
  }
}
