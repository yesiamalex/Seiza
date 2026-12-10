/**
 * Fishing off the beach: from the bangka (at its helm, stopped, or sat in
 * it) or off the end of the pier. Cast, wait for the float to bob, strike
 * when it dips, and see what you've got: a card for the catch, and the log
 * of everything you've caught (kept on this device), with counts and your
 * best of each.
 *
 *   idle → cast (the line goes out) → waiting → bite (a second and a half to
 *   strike) → the catch (or it got away) → idle
 *
 * The state is a small store (the HUD reads it; Beach's FishingRig draws the
 * rod, the line and the float from it). Sounds are made here, as each step
 * happens.
 */
import { createStore } from "../../addons/store";
import { trophyEvent } from "../../trophies/trophies";
import { noiseHit, toneHit, voice } from "../../addons/sound";
import { FISH, fishById, holdChance, pickFish, sizeOf, type FishKind } from "./fish";

export type FishingPhase = "idle" | "cast" | "waiting" | "bite" | "result";
export type FishingSpot = "boat" | "pier" | null;

export interface Catch {
  kind: FishKind;
  cm: number;
  kg: number;
  /** The first of its kind you've caught. */
  first: boolean;
  /** Bigger than any of its kind before. */
  best: boolean;
}

export interface FishingState {
  /** Where you could fish from now, if anywhere. */
  spot: FishingSpot;
  phase: FishingPhase;
  /** When the current phase began (performance.now(), ms). */
  since: number;
  /** The fish on the line, chosen at the bite. */
  hooked: FishKind | null;
  /** The last result: a catch, or one that got away (null). */
  result: Catch | null;
  /** The log's open. */
  logOpen: boolean;
}

export const fishing = createStore<FishingState>({ spot: null, phase: "idle", since: 0, hooked: null, result: null, logOpen: false });

/** Your log: each kind's count and best length (cm), on this device. */
export type FishLog = Record<string, { count: number; best: number }>;
const LOG_KEY = "seiza.fishlog.v1";
function readLog(): FishLog {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    return raw ? (JSON.parse(raw) as FishLog) : {};
  } catch {
    return {};
  }
}
export const fishLog = createStore<FishLog>(readLog());
function record(c: { kind: FishKind; cm: number }): { first: boolean; best: boolean } {
  const log = { ...fishLog.get() };
  const had = log[c.kind.id];
  log[c.kind.id] = { count: (had?.count ?? 0) + 1, best: Math.max(had?.best ?? 0, c.cm) };
  fishLog.set(log);
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(log));
  } catch {
    // Private window: the log lasts the visit.
  }
  return { first: !had, best: !!had && c.cm > had.best };
}
export const totalCaught = (log: FishLog) => Object.entries(log).reduce((t, [id, e]) => t + (fishById(id)?.junk ? 0 : e.count), 0);
export const kindsCaught = (log: FishLog) => FISH.filter((f) => !f.junk && log[f.id]).length;
export const KINDS = FISH.filter((f) => !f.junk).length;

const set = (patch: Partial<FishingState>) => fishing.set({ ...fishing.get(), ...patch });
const now = () => performance.now();

/** How long the cast takes to land, and how long you wait for a bite (ms). */
const CAST_MS = 900;
const BITE_WINDOW_MS = 1500;
let biteAt = 0;

export function cast() {
  const s = fishing.get();
  if (!s.spot || (s.phase !== "idle" && s.phase !== "result")) return;
  set({ phase: "cast", since: now(), hooked: null, result: null });
  castSound();
  // Quicker out in the boat, over deeper water.
  biteAt = now() + CAST_MS + (s.spot === "boat" ? 2500 : 3500) + Math.random() * 6000;
}

/** Strike: in the bite's window, hooked; before it, you pulled it out of the water; after, it's gone. */
export function strike() {
  const s = fishing.get();
  if (s.phase === "waiting" || s.phase === "cast") {
    set({ phase: "idle", since: now() });
    reelSound(0.4);
    return;
  }
  if (s.phase !== "bite" || !s.hooked) return;
  const kind = s.hooked;
  reelSound(1);
  if (Math.random() > holdChance(kind)) {
    set({ phase: "result", since: now(), result: null, hooked: null });
    gotAwaySound();
    trophyEvent("fish.escape");
    return;
  }
  const size = sizeOf(kind, Math.random);
  const { first, best } = record({ kind, cm: size.cm });
  set({ phase: "result", since: now(), result: { kind, ...size, first, best }, hooked: null });
  caughtSound(kind.rarity, !!kind.junk);
  trophyEvent("fish.catch", { id: kind.id, n: size.cm });
}

export function reelIn() {
  const s = fishing.get();
  if (s.phase !== "idle") set({ phase: "idle", since: now(), hooked: null });
}

export function setFishingSpot(spot: FishingSpot) {
  const s = fishing.get();
  if (s.spot === spot) return;
  // Leaving the spot reels the line in.
  set(spot ? { spot } : { spot, phase: "idle", hooked: null });
}

export function openLog(open: boolean) {
  set({ logOpen: open });
}

/** Each frame (Beach's FishingRig): the line landing, the bite coming, the bite gone by. */
export function tickFishing() {
  const s = fishing.get();
  const t = now();
  if (s.phase === "cast" && t - s.since > CAST_MS) {
    set({ phase: "waiting", since: t });
    plopSound(0.6);
  } else if (s.phase === "waiting" && t > biteAt) {
    set({ phase: "bite", since: t, hooked: pickFish(Math.random, s.spot === "boat") });
    biteSound();
  } else if (s.phase === "bite" && t - s.since > BITE_WINDOW_MS) {
    // Too slow: it took the bait and went. Cast again.
    set({ phase: "result", since: t, hooked: null, result: null });
    gotAwaySound();
    trophyEvent("fish.escape");
  }
}

// --- the sounds of it -------------------------------------------------------------

function castSound() {
  const v = voice(0.7);
  if (!v) return;
  noiseHit(v, { frequency: 2400, sweepTo: 700, q: 0.8, duration: 0.45, gain: 0.25, type: "bandpass" });
  for (let k = 0; k < 6; k++) toneHit(v, { frequency: 2600 - k * 120, duration: 0.02, gain: 0.05, type: "square", delay: 0.05 + k * 0.06 });
}
function plopSound(gain: number) {
  const v = voice(gain);
  if (!v) return;
  toneHit(v, { frequency: 420, sweepTo: 160, duration: 0.12, gain: 0.3, type: "sine" });
  noiseHit(v, { frequency: 1800, sweepTo: 600, q: 1, duration: 0.25, gain: 0.12, type: "bandpass", delay: 0.02 });
}
function biteSound() {
  const v = voice(0.9);
  if (!v) return;
  for (let k = 0; k < 3; k++) {
    toneHit(v, { frequency: 380 - k * 30, sweepTo: 140, duration: 0.1, gain: 0.35, type: "sine", delay: k * 0.16 });
    noiseHit(v, { frequency: 2200, sweepTo: 800, q: 1, duration: 0.14, gain: 0.14, type: "bandpass", delay: k * 0.16 });
  }
}
function reelSound(gain: number) {
  const v = voice(0.6 * gain);
  if (!v) return;
  for (let k = 0; k < 14; k++) toneHit(v, { frequency: 3200, duration: 0.012, gain: 0.06, type: "square", delay: k * 0.045 });
  noiseHit(v, { frequency: 1500, sweepTo: 400, q: 0.8, duration: 0.5, gain: 0.15, type: "bandpass", delay: 0.4 });
}
function gotAwaySound() {
  const v = voice(0.6);
  if (!v) return;
  toneHit(v, { frequency: 330, sweepTo: 220, duration: 0.35, gain: 0.12, type: "triangle", delay: 0.5 });
}
function caughtSound(rarity: number, junk: boolean) {
  const v = voice(0.8);
  if (!v) return;
  if (junk) {
    toneHit(v, { frequency: 260, sweepTo: 180, duration: 0.3, gain: 0.15, type: "triangle", delay: 0.6 });
    return;
  }
  const notes = rarity >= 4 ? [523, 659, 784, 1047, 1319] : rarity >= 3 ? [523, 659, 784, 1047] : [587, 784, 988];
  notes.forEach((f, k) => toneHit(v, { frequency: f, duration: 0.22, gain: 0.12, type: "triangle", delay: 0.6 + k * 0.11 }));
  noiseHit(v, { frequency: 1600, sweepTo: 500, q: 0.9, duration: 0.35, gain: 0.2, type: "bandpass", delay: 0.5 });
}
