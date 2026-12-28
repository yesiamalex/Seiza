/**
 * Diving, out past the shallows where you swim (SwimLayer.tsx): hold Z (or
 * the Dive button) to go down, Space (or Up) to come back up, and you stay
 * at whatever depth you let go at. Down as far as the seabed lets your eyes.
 *
 * Your breath lasts a while under water, then you rise on your own to catch
 * it, as anyone would; a few seconds at the surface fills it again.
 *
 * Only your own: PlayerRig asks `diveFloor` for the floor under you each
 * frame, and sends your height like any other, so everyone else sees you
 * under the water where you are. What it looks and sounds like down there
 * is Underwater.tsx's.
 */
import { createStore } from "../../addons/store";
import { trophyEvent } from "../../trophies/trophies";
import { coastX, onShore, setDivingView, SHORE, shoreY, SWIM_FLOOR } from "../layout";
import { seaRise } from "./seaWaves";

/** Seconds of breath, from full. */
export const BREATH_SECONDS = 40;
/** Metres a second, down or up. */
export const DIVE_SPEED = 1.15;
/** The closest your eyes come to the seabed. */
export const ABOVE_BED = 0.75;
/** How deep (eyes below the surface) counts as deep, for its trophy. */
export const DEEP = 3;

export interface DiveState {
  /** Out of your depth, swimming (so you can dive). */
  swimming: boolean;
  /** Your eyes under the water. */
  under: boolean;
  /** Breath left, 0 to 1. */
  breath: number;
  /** Out of breath and rising for air: you can't go down till you've had some. */
  gasping: boolean;
  /** Metres your eyes are below the surface (0 above it), to a tenth. */
  depth: number;
}

export const diving = createStore<DiveState>({ swimming: false, under: false, breath: 1, gasping: false, depth: 0 });

/** What you're pressing: keys (PlayerRig), the screen's buttons while held,
 *  and in a headset a depth to swim to (a button press each way). */
export const diveInput = {
  /** Set by SwimLayer: you're swimming, not in a boat. */
  allowed: false,
  keyDown: false,
  keyUp: false,
  holdDown: false,
  holdUp: false,
  /** Metres below the swimmer's floor to make for, or null. */
  target: null as number | null,
};

/** How far below the swimmer's floor yours is now. */
let depth = 0;
let breath = 1;
let gasping = false;
let wasUnder = false;
let wentDeep = false;

/** Whether an eye at `p` is under the sea's surface (and out where the sea is). */
export function eyeUnderSea(p: { x: number; y: number; z: number }): boolean {
  if (!onShore(p.x, p.z) || p.x - coastX(p.z) < SHORE.toWater - 0.5) return false;
  // Only diving, or well under: a swimmer's eye bobbing through a crest
  // at the surface shouldn't flick the whole sea on and off.
  if (depth < 0.05 && p.y > SHORE.seaY - 0.3) return false;
  return p.y < SHORE.seaY + seaRise(p.x, p.z) - 0.04;
}

/** For tests and leaving the beach: back to the surface, breath full. */
export function resetDive() {
  depth = 0;
  breath = 1;
  gasping = false;
  wasUnder = false;
  diveInput.target = null;
  setDivingView(false);
  diving.set({ swimming: false, under: false, breath: 1, gasping: false, depth: 0 });
}

/** Your depth below the surface swimmer's floor, in metres. */
export const diveDepth = () => depth;

/** A depth to make for, in a headset: a step down or up, or the surface. */
export function diveStep(direction: 1 | -1 | 0) {
  if (!diveInput.allowed) return;
  diveInput.target = direction === 0 ? 0 : Math.max(0, (diveInput.target ?? depth) + direction * 1.5);
}

/**
 * The floor you stand on, given the one the walk found (the surface
 * swimmer's, out of your depth) and where you are; `eye` is how far above
 * the floor your eyes are. Moves you down or up by what's held.
 */
export function diveFloor(floor: number, x: number, z: number, eye: number, delta: number): number {
  const dt = Math.min(delta, 0.1);
  const swimming = diveInput.allowed;
  const surfaceFloor = SHORE.seaY - SWIM_FLOOR;
  if (!swimming || floor > surfaceFloor + 0.01) {
    // Walked (or rode) out of the deep water: back up at once.
    depth = 0;
    diveInput.target = null;
  } else {
    const bed = shoreY(Math.max(0, x - coastX(z)));
    const deepest = Math.max(0, surfaceFloor - (bed + ABOVE_BED - eye));
    const held = (diveInput.keyDown || diveInput.holdDown ? 1 : 0) - (diveInput.keyUp || diveInput.holdUp ? 1 : 0);
    if (held !== 0) diveInput.target = null;
    let way = held;
    if (diveInput.target !== null) {
      const to = Math.min(diveInput.target, deepest);
      way = Math.sign(to - depth);
      if (Math.abs(to - depth) < 0.05) {
        // Close enough: arrive, rather than stopping just short.
        depth = to;
        way = 0;
        diveInput.target = null;
      }
    }
    if (gasping) way = -1;
    // Easing in at the bottom and the top, rather than stopping dead.
    const room = way > 0 ? deepest - depth : depth;
    depth += way * DIVE_SPEED * dt * Math.min(1, 0.35 + room * 1.5);
    depth = Math.min(Math.max(depth, 0), deepest);
  }
  const eyeY = floor - depth + eye;
  const below = SHORE.seaY - eyeY;
  // Only out in the sea: anywhere else below its level (a basement, a
  // cellar, a tunnel) is dry, however deep it goes.
  const under = (swimming || depth > 0) && below > 0.06;
  breath = under ? Math.max(0, breath - dt / BREATH_SECONDS) : Math.min(1, breath + dt / 3);
  if (breath <= 0) gasping = true;
  if (gasping && !under && breath > 0.3) gasping = false;
  if (under && !wasUnder) trophyEvent("dive");
  if (under && below > DEEP && !wentDeep) {
    wentDeep = true;
    trophyEvent("dive.deep");
  }
  if (!under) wentDeep = false;
  wasUnder = under;
  setDivingView(depth > 0.02);
  const shown = Math.round(Math.max(0, below) * 10) / 10;
  const s = diving.get();
  const roundedBreath = Math.round(breath * 100) / 100;
  if (s.swimming !== swimming || s.under !== under || s.breath !== roundedBreath || s.gasping !== gasping || s.depth !== shown)
    diving.set({ swimming, under, breath: roundedBreath, gasping, depth: shown });
  return floor - depth;
}
