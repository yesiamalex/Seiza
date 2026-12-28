/**
 * Seinabi (sei + hanabi, 花火): a summer festival's fireworks over any world,
 * launched by anyone from the Edit panel, seen by everyone in the room at
 * once. Shows play one after another, never over each other: one launched
 * while another's on goes next in line (worker/room.ts). A few at most
 * wait, and each person has two in the line at most (one going up, the next
 * ready), so one person can keep a festival going and others still get
 * their turn. The server says when to try again.
 *
 * A show is a few shells on a schedule, the same for everyone: the server
 * picks its seed, and each browser builds the shells from it. They ease in,
 * a single shell at a time growing bigger, gather into a crescendo, and end
 * on a long golden willow, as a hanabi taikai does. Drawn by Seinabi.tsx.
 */
import { createStore } from "../../addons/store";
import { trophyEvent } from "../../trophies/trophies";
import { fxConnected, onFx, sendFx } from "../bus";
import { lasts, noiseBuffer, noiseHit, toneHit, voice, type Voice } from "../../addons/sound";
import { SEINABI_QUEUE, SEINABI_SHOW_MS, SEINABI_SHOWS, type SeinabiShow } from "../../multiplayer/types";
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
  /** Its second colour: a pistil's core, or what a henka's stars turn to. */
  color2: Vec3;
  kind: number;
  /** PISTIL | HENKA | GLITTER. */
  flags: number;
}

/** A core of other-coloured stars inside the burst (shin-iri, 芯入り). */
export const PISTIL = 1;
/** Stars that change colour as they fly (henka, 変化). */
export const HENKA = 2;
/** Stars that end in a glittering twinkle (kirakira), and crackle. */
export const GLITTER = 4;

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

// Saturated, as stars are: a strontium red, a barium green, a copper blue,
// magenta, a sodium gold, an orange, and a silver.
const PALETTE: Vec3[] = [
  [1.0, 0.16, 0.3],
  [0.25, 1.0, 0.42],
  [0.22, 0.55, 1.0],
  [0.95, 0.28, 1.0],
  [1.0, 0.8, 0.22],
  [1.0, 0.45, 0.1],
  [0.92, 0.94, 1.0],
];
const GOLD: Vec3 = [1.0, 0.66, 0.2];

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

/** A show's shells, from its seed: the same in every browser. Spread wide
 *  across the view of whoever launched it (`yaw`, the way they faced), a
 *  little in depth, at different heights. */
export function buildShow(show: SeinabiShow, at: Vec3, seed: number, yaw = 0): Shell[] {
  const r = random(seed);
  const pick = <T,>(list: T[]) => list[Math.floor(r() * list.length)];
  const across: [number, number] = [Math.cos(yaw), -Math.sin(yaw)];
  const ahead: [number, number] = [Math.sin(yaw), Math.cos(yaw)];
  /** `lane`: where across, -1 left to 1 right (random if not given). */
  const shell = (launch: number, kind: number, size: number, lane = (r() - 0.5) * 2, flags = -1): Shell => {
    const side = lane * 46 + (r() - 0.5) * 8;
    const deep = (r() - 0.5) * 16;
    const color = kind === WILLOW ? GOLD : pick(PALETTE);
    let color2 = pick(PALETTE);
    if (color2 === color) color2 = PALETTE[(PALETTE.indexOf(color) + 3) % PALETTE.length];
    // Most peonies and chrysanthemums have a core, some change colour; willows glitter.
    const style = flags >= 0 ? flags : kind === WILLOW ? GLITTER : kind === RING ? (r() < 0.4 ? HENKA : 0) : (r() < 0.6 ? PISTIL : 0) | (r() < 0.35 ? HENKA : 0) | (r() < 0.25 ? GLITTER : 0);
    return {
      at: [at[0] + across[0] * side + ahead[0] * deep, at[1] + 30 + r() * 16 + size * 6, at[2] + across[1] * side + ahead[1] * deep],
      launch,
      rise: 1.25 + r() * 0.4 + size * 0.3,
      radius: (kind === RING ? 8 : 9) + size * 10 + r() * 2,
      life: kind === WILLOW ? 5.2 : kind === KIKU ? 3.1 : 2.6,
      color,
      color2: style & GLITTER && kind === WILLOW ? [1.0, 0.92, 0.7] : color2,
      kind,
      flags: style,
    };
  };
  const out: Shell[] = [];
  if (show === "matsuri") {
    // One at a time, slowly bigger, left and right; pairs; the crescendo
    // sweeping across; a breath; three golden willows (kamuro) to end.
    [0, 1.6, 3.0, 4.2].forEach((t, i) => out.push(shell(t, pick([PEONY, KIKU]), 0.3 + i * 0.12, [-0.3, 0.35, -0.6, 0.6][i])));
    for (const t of [5.3, 6.6]) out.push(shell(t, PEONY, 0.65, -0.55), shell(t + 0.15, PEONY, 0.65, 0.55));
    out.push(shell(7.6, RING, 0.7, 0));
    for (let i = 0; i < 9; i++) out.push(shell(8.4 + i * 0.28, pick([PEONY, KIKU, RING, PEONY]), 0.75 + i * 0.03, -1 + (i / 8) * 2));
    out.push(shell(12.0, WILLOW, 1, -0.6), shell(12.15, WILLOW, 1.1, 0), shell(12.3, WILLOW, 1, 0.6));
  } else if (show === "yanagi") {
    // Willows and chrysanthemums, slow and golden, across; the last three together.
    for (let i = 0; i < 8; i++) out.push(shell(i * 1.45, i % 2 ? KIKU : WILLOW, 0.45 + i * 0.07, [-0.7, 0.5, -0.2, 0.8, -0.8, 0.2, -0.45, 0.65][i], i % 2 ? GLITTER : -1));
    out.push(shell(12.0, WILLOW, 1, -0.55), shell(12.1, KIKU, 1.05, 0, PISTIL | GLITTER), shell(12.2, WILLOW, 1, 0.55));
  } else {
    // Senrin, a thousand rings: little bursts all over, quick; then big ones together.
    for (let i = 0; i < 18; i++) out.push(shell(i * 0.36 + (i % 3) * 0.1, pick([RING, PEONY, PEONY]), 0.05, (((i * 7) % 18) / 17) * 2 - 1));
    out.push(shell(7.6, PEONY, 1, -0.4, PISTIL | HENKA), shell(7.75, RING, 0.95, 0.4), shell(8.0, WILLOW, 0.9, 0));
  }
  return out;
}

let lastMine = -Infinity;
const TAP_MS = 1500;

/** Launches a show for the room (or, offline, just here). */
export function launchSeinabi(show: SeinabiShow) {
  const now = performance.now();
  // A double tap, or a held-down click, is one launch.
  if (now - lastMine < TAP_MS) return;
  lastMine = now;
  const [ex, ey, ez] = viewer.eye;
  const [fx, , fz] = viewer.forward;
  const len = Math.hypot(fx, fz) || 1;
  // Seventy metres ahead, from the ground under you, spread across your view.
  const at: Vec3 = [ex + (fx / len) * 70, ey - 1.6, ez + (fz / len) * 70];
  const yaw = Math.atan2(fx, fz);
  trophyEvent(`seinabi.${show}`);
  if (fxConnected()) sendFx("fireworks", { k: "launch", at, show, yaw });
  else play(show, at, Math.floor(Math.random() * 1e9), null, 0, yaw);
}

function play(show: SeinabiShow, at: Vec3, seed: number, by: string | null, delayMs = 0, yaw = 0) {
  shows.push({ base: at[1], shells: buildShow(show, at, seed, yaw), start: (performance.now() + delayMs) / 1000 });
  const next = Math.round(delayMs / 1000);
  if (by) tell(next > 1 ? L(`${by}'s Seinabi is next, in ${next} s.`, `${by}さんのセイナビは次、${next}秒後。`) : L(`${by} launched Seinabi!`, `${by}さんがセイナビを打ち上げました!`));
}

// The room's shows, and being told to wait.
onFx("fireworks", (_from, data) => {
  if (data.k === "busy") {
    const wait = typeof data.wait === "number" && Number.isFinite(data.wait) ? Math.ceil(Math.min(120_000, Math.max(0, data.wait)) / 1000) : 20;
    lastMine = -Infinity;
    tell(L(`Seinabi: the line-up's full, or two of yours are already in it. Try again in ${wait} s.`, `セイナビ:順番待ちがいっぱいか、あなたの花火がすでに2つ並んでいます。${wait}秒後にどうぞ。`));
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
  const yaw = typeof data.yaw === "number" && Number.isFinite(data.yaw) ? data.yaw : 0;
  play(show, at, seed, by, delay, yaw);
});

// --- its sounds -------------------------------------------------------------------------

/** The climb: a thump from the tube, then a whistle falling away (most
 *  shells) or the hiss of its fuse; both gone a moment before the burst,
 *  so there's a breath of quiet before the boom. */
export function launchSound(distance: number, rise: number, whistle: boolean) {
  const v = voice(0.7, distance, 300, rise + 1, 0.15);
  if (!v) return;
  noiseHit(v, { frequency: 150, duration: 0.3, gain: 0.45, q: 0.8, type: "lowpass" });
  toneHit(v, { frequency: 90, sweepTo: 45, duration: 0.18, gain: 0.25, type: "sine" });
  if (whistle) whistleUp(v, rise);
  else {
    // The fuse burning as the shell climbs: a sputtering sizzle that dulls
    // as it goes up and away (the air takes the highs first), and fades,
    // spitting a few sparks on the way.
    sizzle(v, { delay: 0.05, duration: rise * QUIET, from: 6800, to: 2400, gain: 0.06, attack: 0.06, sputter: 0.65 });
    const sparks = 3 + Math.floor(Math.random() * 4);
    for (let k = 0; k < sparks; k++) {
      const at = 0.1 + Math.random() * rise * 0.6;
      noiseHit(v, { frequency: 3500 + Math.random() * 3000, duration: 0.018, gain: 0.03 * (1 - at / rise), q: 3, type: "bandpass", delay: at });
    }
  }
}

/**
 * A sizzle: noise in a band that glides from `from` to `to` (Hz) over its
 * `duration`, swelling in over `attack` and dying away, its loudness
 * flickering at random as burning sparks do (`sputter`, 0 steady to 1
 * crackling). Not the flat, even hiss it was, which read as static.
 */
function sizzle(v: Voice, o: { delay: number; duration: number; from: number; to: number; gain: number; attack: number; sputter: number }) {
  const { ctx } = v;
  const t = v.t + o.delay;
  const end = t + o.duration;
  const hiss = ctx.createBufferSource();
  hiss.buffer = noiseBuffer(ctx);
  hiss.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 0.8;
  band.frequency.setValueAtTime(o.from, t);
  band.frequency.exponentialRampToValueAtTime(o.to, end);
  // The flicker: the same noise, slowed and smoothed to a wander of a few
  // tens a second, riding the loudness.
  const flicker = ctx.createGain();
  flicker.gain.value = 1;
  const wander = ctx.createBufferSource();
  wander.buffer = noiseBuffer(ctx);
  wander.loop = true;
  wander.playbackRate.value = 0.5;
  const slow = ctx.createBiquadFilter();
  slow.type = "lowpass";
  slow.frequency.value = 38;
  const depth = ctx.createGain();
  depth.gain.value = o.sputter * 20;
  wander.connect(slow).connect(depth).connect(flicker.gain);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(o.gain, t + o.attack);
  env.gain.setValueAtTime(o.gain, t + o.attack + (o.duration - o.attack) * 0.2);
  env.gain.exponentialRampToValueAtTime(o.gain * 0.04, end);
  env.gain.linearRampToValueAtTime(0.0001, end + 0.04);
  hiss.connect(band).connect(flicker).connect(env).connect(v.out);
  for (const source of [hiss, wander]) {
    source.start(t, Math.random() * 1.5);
    source.stop(end + 0.05);
  }
  lasts(v, end + 0.05);
}

/** How much of the climb is heard: the rest, up to the burst, is quiet. */
const QUIET = 0.72;

/** A whistling shell's climb: a thin, clean tone well above any voice,
 *  starting high and falling as the shell climbs away (as a whistle does
 *  heard from below). It swells in as the shell leaves the tube and thins
 *  away to nothing before the burst, with a faint airy hiss under it
 *  (wide and high, so it never sounds like breath). A slow, shallow drift
 *  rather than a flutter keeps it from sounding like a voice. */
function whistleUp(v: Voice, rise: number) {
  const { ctx } = v;
  const t = v.t + 0.06;
  const end = t + rise * QUIET;
  const from = 3300 + Math.random() * 700;
  const to = from * (0.42 + Math.random() * 0.1);
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(1, t + 0.2);
  out.gain.setValueAtTime(1, t + rise * 0.3);
  out.gain.exponentialRampToValueAtTime(0.03, end - 0.04);
  out.gain.linearRampToValueAtTime(0.0001, end);
  out.connect(v.out);
  const tone = ctx.createOscillator();
  tone.frequency.setValueAtTime(from, t);
  tone.frequency.exponentialRampToValueAtTime(to, end);
  const drift = ctx.createOscillator();
  drift.frequency.value = 5 + Math.random() * 2;
  const depth = ctx.createGain();
  depth.gain.value = from * 0.004;
  drift.connect(depth).connect(tone.frequency);
  const toneGain = ctx.createGain();
  toneGain.gain.value = 0.018;
  tone.connect(toneGain).connect(out);
  const air = ctx.createBufferSource();
  air.buffer = noiseBuffer(ctx);
  air.loop = true;
  const high = ctx.createBiquadFilter();
  high.type = "highpass";
  high.frequency.value = 6000;
  const airGain = ctx.createGain();
  airGain.gain.value = 0.012;
  air.connect(high).connect(airGain).connect(out);
  for (const source of [tone, drift, air]) {
    source.start(t);
    source.stop(end + 0.05);
  }
  lasts(v, end + 0.05);
}

/** The burst, from where it is, arriving late from far off: the crack of
 *  its break, a deep boom (bigger shells deeper and louder), its rumble
 *  rolling back off the hills; then the crackle of glittering stars as they
 *  fall, and a willow's long hiss. */
export function burstSound(distance: number, kind: number, radius = 14, flags = 0) {
  const late = distance / 343;
  const big = Math.min(1.4, Math.max(0.5, radius / 15));
  const v = voice(1.0 * big, distance, 420, late + 6, 0.45);
  if (!v) return;
  noiseHit(v, { frequency: 2600, duration: 0.07, gain: 0.32, q: 0.6, type: "highpass", delay: late });
  noiseHit(v, { frequency: 120 / big, duration: 1.6, gain: 0.75, q: 0.7, type: "lowpass", delay: late });
  toneHit(v, { frequency: 62 / big, sweepTo: 34, duration: 1.1, gain: 0.42, type: "sine", delay: late });
  noiseHit(v, { frequency: 850, duration: 0.4, gain: 0.12, q: 0.9, type: "bandpass", delay: late });
  // The echo, twice, softer and duller.
  noiseHit(v, { frequency: 90, duration: 1.4, gain: 0.22, q: 0.7, type: "lowpass", delay: late + 0.45, attack: 0.08 });
  noiseHit(v, { frequency: 75, duration: 1.6, gain: 0.1, q: 0.7, type: "lowpass", delay: late + 1.1, attack: 0.15 });
  if (flags & GLITTER || kind === KIKU) {
    const pops = flags & GLITTER ? 28 : 12;
    for (let k = 0; k < pops; k++) noiseHit(v, { frequency: 2800 + Math.random() * 3200, duration: 0.025, gain: 0.045 + Math.random() * 0.03, q: 2.5, type: "bandpass", delay: late + 0.55 + Math.random() * (kind === WILLOW ? 3.2 : 1.8) });
  }
  // A willow's stars burning down as they fall: a long, crackling sizzle,
  // softening as they burn out.
  if (kind === WILLOW) sizzle(v, { delay: late + 0.4, duration: 3.4, from: 5600, to: 2800, gain: 0.05, attack: 0.5, sputter: 0.9 });
}
