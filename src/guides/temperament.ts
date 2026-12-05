// How a character carries themselves: the face they rest in and the voice
// they speak in, and how a line's mood moves both.
//
// A temperament is a resting face (a blend of the avatar's expression
// presets, light) and a voice (pitch, pace and loudness against the
// browser's own). A line's mood goes over the top: a shy guitarist's
// happy line is still a little quieter than the singer's. Lines that say
// no mood get one read from how they're written (an exclamation is happy,
// a trailing "..." subdued), so characters in any world have some feeling
// without anyone tagging their lines.
import type { FaceCue } from "../avatar/useFacialExpressions";
import type { Mood } from "./brain";

export type Temperament = "neutral" | "shy" | "jolly" | "cheerful" | "deadpan" | "cool" | "sleepy" | "tipsy" | "gruff" | "gentle" | "bright";

/** A line's feeling: the guides' moods, and anger. */
export type Feeling = Mood | "angry";

export interface Voice {
  pitch: number;
  rate: number;
  volume: number;
}

const FACES: Record<Temperament, FaceCue> = {
  neutral: {},
  // Eyes down, half-lidded, not quite smiling.
  shy: { sad: 0.3, relaxed: 0.25, blink: 0.12 },
  jolly: { happy: 0.55 },
  cheerful: { happy: 0.35 },
  // Flat: a little heavy-lidded.
  deadpan: { relaxed: 0.3 },
  // Unbothered, a touch stern.
  cool: { relaxed: 0.15, angry: 0.06 },
  sleepy: { relaxed: 0.45, blink: 0.28 },
  // Rosy, lidded, grinning.
  tipsy: { happy: 0.4, relaxed: 0.35, blink: 0.15 },
  gruff: { angry: 0.12, relaxed: 0.1 },
  gentle: { relaxed: 0.25, happy: 0.15 },
  bright: { happy: 0.3, surprised: 0.05 },
};

const VOICES: Record<Temperament, Voice> = {
  neutral: { pitch: 1, rate: 1, volume: 1 },
  shy: { pitch: 1.08, rate: 0.88, volume: 0.6 },
  jolly: { pitch: 1.14, rate: 1.12, volume: 1 },
  cheerful: { pitch: 1.1, rate: 1.06, volume: 1 },
  deadpan: { pitch: 0.92, rate: 0.9, volume: 0.85 },
  cool: { pitch: 0.95, rate: 0.95, volume: 0.9 },
  sleepy: { pitch: 0.95, rate: 0.82, volume: 0.75 },
  tipsy: { pitch: 1.02, rate: 0.86, volume: 0.95 },
  gruff: { pitch: 0.85, rate: 0.93, volume: 1 },
  gentle: { pitch: 0.96, rate: 0.9, volume: 0.85 },
  bright: { pitch: 1.1, rate: 1.05, volume: 0.95 },
};

/** How a line's feeling moves a voice, on top of the temperament's. */
const LIFTS: Record<Feeling, Voice> = {
  neutral: { pitch: 1, rate: 1, volume: 1 },
  happy: { pitch: 1.06, rate: 1.05, volume: 1 },
  relaxed: { pitch: 0.97, rate: 0.93, volume: 0.92 },
  surprised: { pitch: 1.14, rate: 1.1, volume: 1 },
  sad: { pitch: 0.92, rate: 0.88, volume: 0.8 },
  angry: { pitch: 0.95, rate: 1.1, volume: 1.1 },
};

/** A line's feeling, read from how it's written, when it doesn't say. */
export function feelingOf(text: string): Feeling {
  const t = text.trim();
  if (/[!！]{2,}|[!！][?？]|[?？][!！]/.test(t)) return "surprised";
  if (/[!！♪]|〜[!！]?$/.test(t)) return "happy";
  if (/(\.\.\.|…)\s*$/.test(t) || /^(\.\.\.|…)/.test(t)) return "relaxed";
  if (/[?？]\s*$/.test(t)) return "surprised";
  return "neutral";
}

/** The face to wear: the temperament's at rest, the line's feeling over it while it's said. */
export function faceFor(temperament: Temperament = "neutral", feeling: Feeling | null = null): FaceCue {
  const base = FACES[temperament];
  if (!feeling || feeling === "neutral") return { ...base };
  const face: FaceCue = {};
  for (const [k, w] of Object.entries(base) as [keyof FaceCue, number][]) face[k] = w * 0.5;
  // A shy smile is a small one.
  const strength = temperament === "shy" ? 0.5 : temperament === "deadpan" || temperament === "cool" ? 0.55 : 0.8;
  face[feeling] = Math.max(face[feeling] ?? 0, strength);
  return face;
}

/** The voice to say it in: the temperament's, moved by the line's feeling. */
export function voiceOf(temperament: Temperament = "neutral", feeling: Feeling = "neutral"): Voice {
  const v = VOICES[temperament];
  const l = LIFTS[feeling];
  return { pitch: v.pitch * l.pitch, rate: v.rate * l.rate, volume: Math.min(1, v.volume * l.volume) };
}
