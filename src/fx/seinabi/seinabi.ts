/**
 * Seinabi (sei + hanabi, 花火): a summer festival's fireworks over any world,
 * launched by anyone from the Edit panel, seen by everyone in the room at
 * once. Shows play one after another, never over each other: one launched
 * while another's on goes next in line (worker/room.ts). A few at most
 * wait, and each person launches once a minute; this side says so rather
 * than sending in vain.
 *
 * A show is a few shells on a schedule, the same for everyone: the server
 * picks its seed, and each browser builds the shells from it. They ease in,
 * a single shell at a time growing bigger, gather into a crescendo, and end
 * on a long golden willow, as a hanabi taikai does. Drawn by Seinabi.tsx.
 */
import { createStore } from "../../addons/store";
import { fxConnected, onFx, sendFx } from "../bus";
import { noiseHit, toneHit, voice } from "../../addons/sound";
import { SEINABI_COOLDOWN_MS, SEINABI_QUEUE, SEINABI_SHOW_MS, SEINABI_SHOWS, type SeinabiShow } from "../../multiplayer/types";
import { L } from "../../i18n/lang";

export type Vec3 = [number, number, number];

/** The shells' kinds: botan (a peony), kiku (a chrysanthemum, trailing),
 *  yanagi (a willow, golden, drooping), and a ring. */
export const PEONY = 0;
export const KIKU = 1;
export const WILLOW = 2;
export const RING = 3;

export interface Shell {
  /** Where it bursts. */
  at: Vec3;
  /** Seconds into the show it leaves the ground, and how long it climbs. */
  launch: number;
  rise: number;
  /** How far it spreads (m), and how long it lasts after bursting (s). */
  radius: number;
  life: number;
  color: Vec3;
  kind: number;
}

export interface Show {
  /** The ground it's launched from: the climb starts here. */
  base: number;
  shells: Shell[];
  /** When it began, in this page's seconds (performance.now() / 1000). */
  start: number;
}

/** Shows waiting to be drawn: Seinabi.tsx takes them. */
export const shows: Show[] = [];

export const seinabi = createStore<{ notice: string | null; noticeAt: number }>({ notice: null, noticeAt: 0 });
const tell = (notice: string) => seinabi.set({ notice, noticeAt: performance.now() });

/** Where you are and which way you face, kept by Seinabi.tsx each frame:
 *  where a show you launch goes up (ahead of you, over the scenery). */
export const viewer = { eye: [0, 1.6, 0] as Vec3, forward: [0, 0, -1] as Vec3 };

const PALETTE: Vec3[] = [
  [1.0, 0.35, 0.48],
  [1.0, 0.78, 0.42],
  [0.45, 0.82, 1.0],
  [0.72, 0.52, 1.0],
  [0.5, 1.0, 0.62],
  [1.0, 0.58, 0.25],
  [0.95, 0.95, 1.0],
];
const GOLD: Vec3 = [1.0, 0.72, 0.32];

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A show's shells, from its seed: the same in every browser. */
export function buildShow(show: SeinabiShow, at: Vec3, seed: number): Shell[] {
  const r = random(seed);
  const pick = <T,>(list: T[]) => list[Math.floor(r() * list.length)];
  const shell = (launch: number, kind: number, size: number): Shell => ({
    at: [at[0] + (r() - 0.5) * 28, at[1] + 30 + r() * 16 + size * 4, at[2] + (r() - 0.5) * 18],
    launch,
    rise: 1.25 + r() * 0.4,
    radius: (kind === RING ? 8 : 9) + size * 7 + r() * 2,
    life: kind === WILLOW ? 4.6 : kind === KIKU ? 2.8 : 2.3,
    color: kind === WILLOW ? GOLD : pick(PALETTE),
    kind,
  });
  const out: Shell[] = [];
  if (show === "matsuri") {
    // One at a time, slowly bigger; pairs; the crescendo; a pause, the willow.
    const times = [0, 1.8, 3.3, 4.6, 5.7, 6.1, 7.3, 7.7, 8.9, 9.25, 9.55, 9.85, 10.15];
    times.forEach((t, i) => out.push(shell(t, pick([PEONY, PEONY, KIKU, RING]), Math.min(1, i / (times.length - 1)))));
    out.push(shell(12.4, WILLOW, 1));
  } else if (show === "yanagi") {
    // Willows and chrysanthemums, slow and golden, the last two together.
    for (let i = 0; i < 7; i++) out.push(shell(i * 1.7, i % 2 ? KIKU : WILLOW, 0.4 + i * 0.08));
    out.push(shell(12.2, WILLOW, 1), shell(12.35, WILLOW, 1));
  } else {
    // Senrin, a thousand rings: little bursts all over, then a big one.
    for (let i = 0; i < 10; i++) out.push(shell(i * 0.55 + (i % 3) * 0.12, pick([RING, PEONY]), 0.05));
    out.push(shell(7.4, KIKU, 1), shell(7.6, RING, 0.9));
  }
  return out;
}

let lastMine = -Infinity;

/** Launches a show for the room (or, offline, just here). */
export function launchSeinabi(show: SeinabiShow) {
  const now = performance.now();
  if (now - lastMine < SEINABI_COOLDOWN_MS) {
    tell(L(`Seinabi: once a minute each. Again in ${Math.ceil((SEINABI_COOLDOWN_MS - (now - lastMine)) / 1000)} s.`, `セイナビ:お一人様1分に1回。あと${Math.ceil((SEINABI_COOLDOWN_MS - (now - lastMine)) / 1000)}秒。`));
    return;
  }
  lastMine = now;
  const [ex, ey, ez] = viewer.eye;
  const [fx, , fz] = viewer.forward;
  const len = Math.hypot(fx, fz) || 1;
  // Seventy metres ahead, from the ground under you.
  const at: Vec3 = [ex + (fx / len) * 70, ey - 1.6, ez + (fz / len) * 70];
  if (fxConnected()) sendFx("fireworks", { k: "launch", at, show });
  else play(show, at, Math.floor(Math.random() * 1e9), null);
}

function play(show: SeinabiShow, at: Vec3, seed: number, by: string | null, delayMs = 0) {
  shows.push({ base: at[1], shells: buildShow(show, at, seed), start: (performance.now() + delayMs) / 1000 });
  const next = Math.round(delayMs / 1000);
  if (by) tell(next > 1 ? L(`${by}'s Seinabi is next, in ${next} s.`, `${by}さんのセイナビは次、${next}秒後。`) : L(`${by} launched Seinabi!`, `${by}さんがセイナビを打ち上げました!`));
}

// The room's shows, and being told to wait.
onFx("fireworks", (_from, data) => {
  if (data.k === "busy") {
    const wait = typeof data.wait === "number" && Number.isFinite(data.wait) ? Math.ceil(Math.min(120_000, Math.max(0, data.wait)) / 1000) : 20;
    lastMine = -Infinity;
    tell(L(`Seinabi: the line-up's full, or you've just launched one. Try again in ${wait} s.`, `セイナビ:順番待ちがいっぱいか、打ち上げたばかりです。${wait}秒後にどうぞ。`));
    return;
  }
  if (data.k !== "launch") return;
  const at = Array.isArray(data.at) && data.at.length === 3 && data.at.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 1e4) ? (data.at as Vec3) : null;
  const show = (SEINABI_SHOWS as readonly unknown[]).includes(data.show) ? (data.show as SeinabiShow) : null;
  const seed = typeof data.seed === "number" && Number.isFinite(data.seed) ? data.seed : null;
  // Its turn in the room's line-up (the server's); never more than the line holds.
  const delay = typeof data.delay === "number" && Number.isFinite(data.delay) ? Math.min(SEINABI_QUEUE * SEINABI_SHOW_MS + SEINABI_SHOW_MS, Math.max(0, data.delay)) : 0;
  if (!at || !show || seed === null || shows.length > SEINABI_QUEUE + 1) return;
  const by = typeof data.by === "string" ? data.by.slice(0, 40) : L("Someone", "誰か");
  play(show, at, seed, by, delay);
});

// --- its sounds -------------------------------------------------------------------------

/** The climb: a thin whistle rising (some shells), a soft thump from the tube. */
export function launchSound(distance: number, rise: number, whistle: boolean) {
  const v = voice(0.5, distance, 260, rise + 1);
  if (!v) return;
  noiseHit(v, { frequency: 140, duration: 0.25, gain: 0.25, q: 0.8, type: "lowpass" });
  if (whistle) toneHit(v, { frequency: 700, sweepTo: 2100, duration: rise * 0.9, gain: 0.025, type: "sine", attack: 0.2, delay: 0.05 });
}

/** The burst, from where it is: a deep boom, arriving late from far off, and
 *  a willow's crackle as it falls. */
export function burstSound(distance: number, kind: number) {
  const late = distance / 343;
  const v = voice(0.9, distance, 320, late + 4);
  if (!v) return;
  noiseHit(v, { frequency: 110, duration: 1.3, gain: 0.55, q: 0.7, type: "lowpass", delay: late });
  toneHit(v, { frequency: 58, sweepTo: 38, duration: 0.9, gain: 0.3, type: "sine", delay: late });
  noiseHit(v, { frequency: 900, duration: 0.35, gain: 0.08, q: 0.9, type: "bandpass", delay: late });
  if (kind === WILLOW || kind === KIKU)
    for (let k = 0; k < 14; k++) noiseHit(v, { frequency: 3500 + Math.random() * 2500, duration: 0.03, gain: 0.03, q: 3, type: "bandpass", delay: late + 0.6 + Math.random() * 2.2 });
}
