// Seisoku Band's songs and nights, as data: what they play and when, what
// everyone says, and where everyone stands. SeilterBand.tsx puts it on
// the stage. All of it reads off the clock (and a show's start, shared in
// the world's state), so every visitor sees the same night.
//
// The songs are the band's own, written for Seilter: E minor (the lead
// guitar's key: band mode's electric has E minor's power chords and its
// pentatonic notes), arranged here: drums, bass on the roots and octaves,
// Akane's rhythm chords, and Michi's lead line, its hooks and her solo
// drawn from the pentatonic by a seed, so each song is the same every time.
import type { Chatter } from "../../../src/guides/Guide";
import { KIT } from "../../../src/addons/band/instruments";

export type Member = "hikari" | "michi" | "akane" | "sora";
export const MEMBERS: Member[] = ["hikari", "michi", "akane", "sora"];

/** The electric's power chords (its notes 0 to 5) and its lead notes (6 to 11). */
const E5 = 0, G5 = 1, A5 = 2, C5 = 3, D5 = 4, B5 = 5;
/** Each power chord's root as the bass plays it: CHORDS' Em, G, Am, C, D, Bm. */
const BASS_CHORD = [4, 1, 2, 0, 5, 9];
/** Which lead notes (6 = E, 7 = G, 8 = A, 9 = B, 10 = D, 11 = high E) sit well over each chord. */
const CHORD_TONES: number[][] = [
  [6, 7, 9, 11],
  [7, 9, 10],
  [8, 6, 11],
  [7, 6, 11],
  [10, 8, 6],
  [9, 10, 7],
];
const PICK_BASE = 20;
const bassPick = (chord: number, string: number) => PICK_BASE + chord * 6 + string;

export interface Song {
  id: string;
  title: string;
  titleJa: string;
  bpm: number;
  verse: number[];
  chorus: number[];
  seed: number;
  /** Akane's lines, shown as she sings them: two for each verse, two for each chorus. */
  lyrics: { verse: Chatter[]; chorus: Chatter[] };
}

export const SONGS: Song[] = [
  {
    id: "taba",
    title: "A Bundle of Stars",
    titleJa: "星の束",
    bpm: 172,
    verse: [E5, C5, G5, D5],
    chorus: [C5, D5, B5, E5, C5, D5, E5, E5],
    seed: 7,
    lyrics: {
      verse: [
        { ja: "地下の階段 ひとつ降りたら", en: "One more flight down the basement stairs" },
        { ja: "知らない誰かと 同じ音", en: "and the same sound as people I don't know" },
      ],
      chorus: [
        { ja: "束ねた光で 夜を鳴らせ", en: "Ring the night with the light we've bundled" },
        { ja: "ひとりじゃ届かない 星まで!", en: "up to stars you can't reach alone!" },
      ],
    },
  },
  {
    id: "comet",
    title: "Basement Comet",
    titleJa: "地下の彗星",
    bpm: 160,
    verse: [C5, D5, E5, E5],
    chorus: [G5, D5, E5, C5, G5, D5, B5, E5],
    seed: 23,
    lyrics: {
      verse: [
        { ja: "ポケットの中 600円", en: "Six hundred yen in my pocket" },
        { ja: "チケット握って 走り出す", en: "a ticket in my fist, I start to run" },
      ],
      chorus: [
        { ja: "彗星みたいに 一瞬だけ", en: "Like a comet, just for a moment" },
        { ja: "ここで光って 消えないで!", en: "shine here, and don't fade out!" },
      ],
    },
  },
  {
    id: "shiokaze",
    title: "Sea Breeze Signal",
    titleJa: "潮風シグナル",
    bpm: 184,
    verse: [A5, C5, D5, E5],
    chorus: [E5, B5, C5, D5, E5, B5, C5, D5],
    seed: 41,
    lyrics: {
      verse: [
        { ja: "波の音から 拾ったコード", en: "A chord I picked up from the waves" },
        { ja: "錆びた弦でも 鳴らせるよ", en: "I can play it even on rusty strings" },
      ],
      chorus: [
        { ja: "潮風シグナル 届いてる?", en: "Sea-breeze signal, can you hear it?" },
        { ja: "明日も同じ 場所で待つ!", en: "I'll wait in the same place tomorrow!" },
      ],
    },
  },
];

export type Section = "intro" | "verse" | "chorus" | "solo" | "chorus2" | "outro";
/** The song's shape, in bars. */
const FORM: [Section, number][] = [
  ["intro", 4],
  ["verse", 8],
  ["chorus", 8],
  ["solo", 4],
  ["chorus2", 8],
  ["outro", 2],
];

export interface SongEvent {
  /** Sixteenths from the song's first beat. */
  step: number;
  who: Member;
  instrument: "kit" | "electric" | "bass";
  /** The note; MUTE stops what the player's ringing (a stop, a palm on the strings). */
  note: number;
  /** How hard: 1 an ordinary hit, less a ghost note or a palm-muted chug, more an accent. */
  v: number;
}
/** A player's hand on the strings: what was ringing stops. */
export const MUTE = -1;
export interface Arrangement {
  events: SongEvent[];
  steps: number;
  sections: { name: Section; start: number; bars: number }[];
}

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/**
 * The song, every note of it, in order, played the way a band plays one:
 *
 * - Intro: Michi's riff alone over Hikari's hats counting, a snare pickup,
 *   then everyone in on a crash.
 * - Verse: tight. Akane palm-mutes eighths, Sora locks to the kick, a ghost
 *   note on the snare here and there, Michi answering the vocal every other
 *   bar. Its last two bars build (four on the floor, then a snare roll
 *   swelling), and the whole band pushes the chorus's first chord in early,
 *   on the "and" of four.
 * - Chorus: open. Ringing chords on a syncopated pattern, the ride, the bass
 *   driving octaves and walking into each change, Michi's hook (a two-bar
 *   call and its answer, the same every chorus).
 * - Solo: half-time for two bars under long notes, then the beat back and
 *   Michi's runs climbing to the top E, held.
 * - Last chorus: as the first, then a stop: three hits together and
 *   silence, Hikari's roll, and back in.
 * - Outro: big hits, a tom roll, and the last chord, let ring.
 *
 * Each song's own seed picks its riff and its variations, the same every
 * time; velocities make it breathe.
 */
export function arrange(song: Song): Arrangement {
  const r = seeded(song.seed);
  const events: SongEvent[] = [];
  const sections: Arrangement["sections"] = [];
  const push = (step: number, who: Member, instrument: SongEvent["instrument"], note: number, v = 1) => events.push({ step, who, instrument, note, v: Math.round(v * 100) / 100 });
  const drum = (step: number, piece: number, v = 1) => push(step, "hikari", "kit", piece, v);
  const tones = (chord: number) => CHORD_TONES[chord];
  const tone = (chord: number, i: number) => tones(chord)[((i % tones(chord).length) + tones(chord).length) % tones(chord).length];

  // The song's own: the riff (a bar of the pentatonic, eighths and a few
  // sixteenths), the hook's two bars (call, then answer), the chorus's
  // strum pattern and kick.
  const RIFFS = [
    [[0, 6], [2, 7], [3, 8], [6, 9], [8, 8], [10, 7], [12, 6], [14, 10]],
    [[0, 6], [3, 6], [4, 7], [6, 8], [8, 9], [11, 8], [12, 7], [14, 9]],
    [[0, 11], [2, 10], [4, 9], [6, 7], [7, 8], [8, 9], [10, 7], [12, 6]],
  ];
  const riff = RIFFS[Math.floor(r() * RIFFS.length)];
  const CALLS = [
    [0, 2, 3, 6, 8, 10, 12],
    [0, 3, 6, 8, 11, 12, 14],
    [0, 2, 4, 6, 7, 10, 12],
  ];
  const call = CALLS[Math.floor(r() * CALLS.length)];
  const callNotes = call.map(() => Math.floor(r() * 4));
  const answer = [0, 2, 4, 7, 8];
  const answerNotes = answer.map((_, i) => (i === answer.length - 1 ? 0 : Math.floor(r() * 4)));
  const strumAt = r() < 0.5 ? [0, 3, 6, 8, 11, 14] : [0, 3, 6, 10, 12, 14];
  const chorusKick = r() < 0.5 ? [0, 3, 6, 8, 11] : [0, 6, 8, 10];

  let bar = 0;
  const form = FORM;
  for (let si = 0; si < form.length; si++) {
    const [name, bars] = form[si];
    const nextName = form[si + 1]?.[0];
    sections.push({ name, start: bar * 16, bars });
    const chorusish = name === "chorus" || name === "chorus2";
    const prog = chorusish ? song.chorus : song.verse;
    for (let b = 0; b < bars; b++, bar++) {
      const s0 = bar * 16;
      const last = b === bars - 1;
      const chord = name === "outro" ? E5 : prog[b % prog.length];
      const nextChord = last ? (nextName === "chorus" || nextName === "chorus2" ? song.chorus[0] : nextName === "outro" ? E5 : song.verse[0]) : prog[(b + 1) % prog.length];
      // The push: the next section's chord, an eighth early.
      const pushes = last && (nextName === "chorus" || nextName === "chorus2");

      if (name === "intro") {
        const alone = b < 2;
        // Michi's riff: alone, then over the band (its notes over the chord).
        for (const [k, n] of riff) push(s0 + k, "michi", "electric", alone ? n : k === 0 ? tone(chord, 0) : n, alone ? (k % 4 === 0 ? 0.85 : 0.7) : k % 4 === 0 ? 0.9 : 0.75);
        if (alone) {
          for (const k of [0, 4, 8, 12]) drum(s0 + k, KIT.hat, k === 0 ? 0.55 : 0.4);
          if (b === 1) for (let k = 12; k < 16; k++) drum(s0 + k, KIT.snare, 0.45 + (k - 12) * 0.17);
        } else {
          if (b === 2) drum(s0, KIT.crash, 1.1);
          for (let k = 0; k < 16; k += 2) drum(s0 + k, KIT.hat, k % 4 === 0 ? 0.8 : 0.55);
          for (const k of [0, 6, 8]) drum(s0 + k, KIT.kick, 1);
          if (last) for (let k = 8; k < 16; k++) drum(s0 + k, [KIT.hiTom, KIT.hiTom, KIT.midTom, KIT.midTom, KIT.floorTom, KIT.floorTom, KIT.snare, KIT.snare][k - 8], 0.7 + (k - 8) * 0.05);
          else for (const k of [4, 12]) drum(s0 + k, KIT.snare, 1);
          for (let k = 0; k < 16; k += 2) push(s0 + k, "akane", "electric", chord, k === 0 ? 1 : k % 4 === 0 ? 0.8 : 0.65);
          for (let k = 0; k < 16; k += 2) push(s0 + k, "sora", "bass", BASS_CHORD[chord], k === 0 ? 1 : 0.75);
        }
        continue;
      }

      if (name === "verse") {
        const build = b >= bars - 2;
        // Drums: hats on the eighths, accented on the beat; the kick and
        // snare's beat with a ghost note or two; building at the end.
        if (b === 0) drum(s0, KIT.crash, 1);
        if (b === bars - 2) {
          for (const k of [0, 4, 8, 12]) drum(s0 + k, KIT.kick, 1);
          for (let k = 0; k < 16; k += 2) drum(s0 + k, k === 14 ? KIT.openHat : KIT.hat, k % 4 === 0 ? 0.85 : 0.6);
          for (const k of [4, 12]) drum(s0 + k, KIT.snare, 1);
        } else if (last) {
          // The roll: eighths, then sixteenths, louder and louder; out on the push.
          for (let k = 0; k < 12; k += 2) drum(s0 + k, KIT.snare, 0.4 + k * 0.035);
          for (let k = 12; k < 14; k++) drum(s0 + k, KIT.snare, 0.85 + (k - 12) * 0.08);
          for (const k of [0, 8]) drum(s0 + k, KIT.kick, 0.9);
        } else {
          for (let k = 0; k < 16; k += 2) drum(s0 + k, KIT.hat, k % 4 === 0 ? 0.75 : 0.5);
          for (const k of [0, 6, 8]) drum(s0 + k, KIT.kick, k === 0 ? 1 : 0.85);
          if (r() < 0.4) drum(s0 + 11, KIT.kick, 0.7);
          for (const k of [4, 12]) drum(s0 + k, KIT.snare, 0.95);
          if (r() < 0.6) drum(s0 + (r() < 0.5 ? 7 : 15), KIT.snare, 0.28);
          if (b % 4 === 3 && r() < 0.5) drum(s0 + 14, KIT.openHat, 0.6);
        }
        // Bass: on the kick, eighths between, quieter.
        for (let k = 0; k < (pushes ? 14 : 16); k += 2) push(s0 + k, "sora", "bass", BASS_CHORD[chord], k === 0 || k === 6 || k === 8 ? 0.95 : 0.65);
        // Akane: palm-muted eighths (short, soft), the first of the bar open.
        for (let k = 0; k < (pushes ? 14 : 16); k += 2) push(s0 + k, "akane", "electric", chord, k === 0 ? 0.85 : build ? 0.55 + (b === bars - 1 ? k * 0.02 : 0) : 0.5);
        // Michi: answering the vocal at the ends of every other bar, quiet in the build.
        if (b % 2 === 1 && !build) {
          const start = Math.floor(r() * 4);
          [10, 12, 14].forEach((k, i) => push(s0 + k, "michi", "electric", tone(chord, start - i), 0.6 + i * 0.05));
        }
        if (b === bars - 2) push(s0, "michi", "electric", MUTE, 1);
      } else if (chorusish) {
        const stop = name === "chorus2" && b === bars - 2;
        const roll = name === "chorus2" && last;
        if (stop) {
          // Three hits together, and nothing.
          for (const k of [0, 6, 8]) {
            drum(s0 + k, KIT.crash, 1);
            drum(s0 + k, KIT.kick, 1);
            push(s0 + k, "akane", "electric", chord, 1);
            push(s0 + k, "sora", "bass", BASS_CHORD[chord], 1);
            push(s0 + k, "michi", "electric", tone(chord, 0), 0.9);
          }
          for (const who of ["akane", "sora", "michi"] as Member[]) push(s0 + 11, who, who === "sora" ? "bass" : "electric", MUTE, 1);
          continue;
        }
        if (roll) {
          for (let k = 0; k < 16; k++) if (k >= 4) drum(s0 + k, k < 12 ? KIT.snare : [KIT.hiTom, KIT.midTom, KIT.floorTom, KIT.floorTom][k - 12], 0.35 + (k - 4) * 0.055);
          continue;
        }
        // Drums: the ride on the eighths, the beat's kick and snare, a crash
        // halfway (the first's came early, with the push).
        if (b === 4) drum(s0, KIT.crash, 1.05);
        for (let k = 0; k < 16; k += 2) drum(s0 + k, KIT.ride, k % 4 === 0 ? 0.9 : 0.65);
        for (const k of chorusKick) drum(s0 + k, KIT.kick, k === 0 ? 1.05 : 0.9);
        if (last) {
          // Into the solo, or the outro: a fill round the toms, getting louder.
          drum(s0 + 4, KIT.snare, 1);
          for (let k = 8; k < 16; k++) drum(s0 + k, [KIT.snare, KIT.snare, KIT.hiTom, KIT.hiTom, KIT.midTom, KIT.midTom, KIT.floorTom, KIT.floorTom][k - 8], 0.7 + (k - 8) * 0.05);
        } else for (const k of [4, 12]) drum(s0 + k, KIT.snare, 1.05);
        // Bass: driving eighths, up the octave on the off-beats; walking into the next chord.
        for (let k = 0; k < 16; k += 2) {
          const walk = k === 14 && nextChord !== chord;
          push(s0 + k, "sora", "bass", walk ? bassPick(BASS_CHORD[chord], 1) : k % 4 === 2 ? bassPick(BASS_CHORD[chord], 2) : BASS_CHORD[chord], k === 0 ? 1.05 : k % 4 === 0 ? 0.9 : 0.75);
        }
        // Akane: open, ringing chords on the pattern, accented on the one.
        for (const k of strumAt) push(s0 + k, "akane", "electric", chord, k === 0 ? 1.05 : 0.85);
        // Michi's hook: the call on even bars, its answer (home on the root, held) on odd.
        const odd = b % 2 === 1;
        const lift = name === "chorus2" ? 1 : 0;
        (odd ? answer : call).forEach((k, i) => push(s0 + k, "michi", "electric", tone(chord, (odd ? answerNotes : callNotes)[i] + lift), k === 0 ? 0.95 : 0.8));
      } else if (name === "solo") {
        const half = b < 2;
        if (b === 0) drum(s0, KIT.crash, 1);
        for (let k = 0; k < 16; k += 2) drum(s0 + k, KIT.ride, k % 4 === 0 ? 0.8 : 0.55);
        if (half) {
          // Half-time: the snare on three, the kick on one and the "and" of two.
          drum(s0, KIT.kick, 1);
          drum(s0 + 6, KIT.kick, 0.8);
          drum(s0 + 8, KIT.snare, 1);
        } else if (last) {
          for (const k of [0, 6]) drum(s0 + k, KIT.kick, 1);
          drum(s0 + 4, KIT.snare, 1);
          for (let k = 8; k < 16; k++) drum(s0 + k, KIT.snare, 0.5 + (k - 8) * 0.07);
        } else {
          for (const k of [0, 6, 8, 11]) drum(s0 + k, KIT.kick, 0.95);
          for (const k of [4, 12]) drum(s0 + k, KIT.snare, 1);
        }
        // Akane holds the chords under it, quieter; Sora: quarters, then eighths.
        for (const k of half ? [0] : [0, 8]) push(s0 + k, "akane", "electric", chord, 0.7);
        for (let k = 0; k < 16; k += half ? 4 : 2) push(s0 + k, "sora", "bass", k === 12 && last ? bassPick(BASS_CHORD[chord], 1) : BASS_CHORD[chord], k === 0 ? 1 : 0.8);
        // Michi: long notes, then eighths, then sixteenths climbing to the top E.
        if (b === 0) [0, 6, 8, 12].forEach((k, i) => push(s0 + k, "michi", "electric", tone(chord, i + 1), 0.85));
        else if (b === 1) for (let k = 0; k < 16; k += 2) push(s0 + k, "michi", "electric", tone(chord, Math.floor(r() * 4)), k % 4 === 0 ? 0.9 : 0.75);
        else if (b === 2) {
          let at = 6 + Math.floor(r() * 3);
          for (let k = 0; k < 16; k++) {
            at = Math.min(11, Math.max(6, at + (r() < 0.6 ? 1 : -1)));
            push(s0 + k, "michi", "electric", at, k % 4 === 0 ? 0.95 : 0.7);
          }
        } else {
          for (let k = 0; k < 12; k++) push(s0 + k, "michi", "electric", 6 + Math.min(5, Math.floor(k / 2)), 0.75 + k * 0.025);
          push(s0 + 12, "michi", "electric", 11, 1.1);
        }
      } else if (name === "outro") {
        if (b === 0) {
          for (const k of [0, 6, 8]) {
            drum(s0 + k, KIT.crash, 1.05);
            drum(s0 + k, KIT.kick, 1);
            push(s0 + k, "akane", "electric", chord, 1);
            push(s0 + k, "sora", "bass", BASS_CHORD[chord], 1);
          }
          push(s0, "michi", "electric", 11, 1);
          drum(s0 + 12, KIT.snare, 0.9);
          drum(s0 + 14, KIT.snare, 1);
        } else {
          // The tom roll under the held chord, and the last hit, let ring.
          for (let k = 0; k < 12; k++) drum(s0 + k, k % 2 ? KIT.midTom : KIT.floorTom, 0.5 + k * 0.04);
          drum(s0 + 12, KIT.china, 1.1);
          drum(s0 + 12, KIT.crash, 1.1);
          drum(s0 + 12, KIT.kick, 1.1);
          push(s0 + 12, "akane", "electric", E5, 1.1);
          push(s0 + 12, "sora", "bass", BASS_CHORD[E5], 1.1);
          push(s0 + 12, "michi", "electric", 6, 1);
        }
      }
      // The push itself: everyone on the next chord, an eighth early, with a crash.
      if (pushes) {
        drum(s0 + 14, KIT.crash, 1.1);
        drum(s0 + 14, KIT.kick, 1);
        push(s0 + 14, "akane", "electric", nextChord, 1.05);
        push(s0 + 14, "sora", "bass", BASS_CHORD[nextChord], 1);
      }
    }
  }
  events.sort((a, b) => a.step - b.step);
  return { events, steps: bar * 16, sections };
}

/** A show's parts, in seconds. */
export const SHOW = {
  /** Everyone to their places (the band to the stage, the staff to the PA). */
  gather: 14,
  /** Akane says hello and the song's name. */
  hello: 3.5,
  /** Hikari counts it in. */
  countBeats: 4,
  /** Bows and thanks, then everyone back. */
  bow: 7,
};

export type ShowPhase = "gather" | "hello" | "count" | "play" | "bow" | "done";
export interface ShowMoment {
  phase: ShowPhase;
  /** Seconds into this phase. */
  t: number;
  /** Seconds from the song's first beat (negative before it). */
  songT: number;
  /** The sixteenth now playing (play only). */
  step: number;
  section: Section | null;
}

export const stepSeconds = (song: Song) => 60 / song.bpm / 4;
export function songSeconds(song: Song, arrangement: Arrangement) {
  return arrangement.steps * stepSeconds(song);
}

/** Where a show is, `seconds` after it was asked for. */
export function showAt(song: Song, arrangement: Arrangement, seconds: number): ShowMoment {
  const count = (SHOW.countBeats * 60) / song.bpm;
  const playFrom = SHOW.gather + SHOW.hello + count;
  const length = songSeconds(song, arrangement);
  const songT = seconds - playFrom;
  const at = (phase: ShowPhase, t: number): ShowMoment => {
    const step = phase === "play" ? Math.floor(songT / stepSeconds(song)) : -1;
    const section = phase === "play" ? ([...arrangement.sections].reverse().find((s) => s.start <= step)?.name ?? null) : null;
    return { phase, t, songT, step, section };
  };
  if (seconds < SHOW.gather) return at("gather", seconds);
  if (seconds < SHOW.gather + SHOW.hello) return at("hello", seconds - SHOW.gather);
  if (songT < 0) return at("count", seconds - SHOW.gather - SHOW.hello);
  if (songT < length) return at("play", songT);
  if (songT < length + SHOW.bow) return at("bow", songT - length);
  return at("done", songT - length - SHOW.bow);
}

/** The whole show, request to everyone back. */
export function showSeconds(song: Song, arrangement: Arrangement) {
  return SHOW.gather + SHOW.hello + (SHOW.countBeats * 60) / song.bpm + songSeconds(song, arrangement) + SHOW.bow;
}

/** A show in the world's state: which song, and when it was asked for (ms). */
export const SHOW_KEY = "livehouse.show";
export function parseShow(value: unknown): { song: number; start: number } | null {
  if (typeof value !== "string") return null;
  const m = /^(\d+)@(\d+)$/.exec(value);
  return m ? { song: Number(m[1]) % SONGS.length, start: Number(m[2]) } : null;
}
export const showValue = (song: number, start: number) => `${song}@${Math.round(start)}`;

// --- lines -------------------------------------------------------------------------------------

/** Who says what, at which point in a show. */
export interface Cue {
  phase: ShowPhase;
  /** Seconds into the phase, or (play) the section it opens. */
  at: number | Section;
  /** Seconds into the section (play). */
  after?: number;
  who: string;
  line: (song: Song) => Chatter;
}
export const CUES: Cue[] = [
  { phase: "gather", at: 0.5, who: "hikari", line: () => ({ ja: "リクエスト!?やったー!みんな、ステージ行こ!", en: "A request?! Yay! Everyone, to the stage!", mood: "surprised" }) },
  { phase: "gather", at: 2.5, who: "michi", line: () => ({ ja: "え、い、今から…!?", en: "R-right now...?!", mood: "surprised" }) },
  { phase: "gather", at: 4, who: "pa", line: () => ({ ja: "…卓、入ります。", en: "...On the desk.", mood: "relaxed" }) },
  { phase: "gather", at: 6, who: "seina", line: () => ({ ja: "…ま、聴いてってあげる。", en: "...Fine. I'll listen.", mood: "relaxed" }) },
  { phase: "gather", at: 8, who: "yoino", line: () => ({ ja: "ライブだライブだ〜!", en: "A show, a show~!", mood: "happy" }) },
  { phase: "hello", at: 0.2, who: "akane", line: (s) => ({ ja: `星束バンドです!聴いてください、『${s.titleJa}』!`, en: `We're Seisoku Band! This one's "${s.title}"!`, mood: "happy" }) },
  { phase: "count", at: 0, who: "hikari", line: () => ({ ja: "ワン、ツー、スリー、フォー!", en: "One, two, three, four!", mood: "happy" }) },
  { phase: "play", at: "verse", after: 4, who: "pa", line: () => ({ ja: "ボーカル、もう少し上げる。", en: "Bringing the vocal up a touch.", mood: "relaxed" }) },
  { phase: "play", at: "verse", after: 8, who: "seina", line: () => ({ ja: "…音、良くなってる。", en: "...They're sounding better.", mood: "relaxed" }) },
  { phase: "play", at: "chorus", after: 0.3, who: "akane", line: () => ({ ja: "みんな、手あげてー!", en: "Hands up, everyone!", mood: "happy" }) },
  { phase: "play", at: "chorus", after: 2, who: "yoino", line: () => ({ ja: "いいぞー!", en: "Yeah!", mood: "happy" }) },
  { phase: "play", at: "chorus", after: 3, who: "kaito", line: () => ({ ja: "イェーイ!", en: "Woo!", mood: "happy" }) },
  { phase: "play", at: "solo", after: 0, who: "akane", line: () => ({ ja: "ギター、ミチー!", en: "On guitar, Michi!", mood: "happy" }) },
  { phase: "play", at: "solo", after: 1, who: "yoino", line: () => ({ ja: "ミチちゃーん!いけー!", en: "Go, Michi~!", mood: "happy" }) },
  { phase: "play", at: "solo", after: 1.5, who: "pa", line: () => ({ ja: "ギター、上げとく。", en: "Guitar up.", mood: "relaxed" }) },
  { phase: "play", at: "solo", after: 2.5, who: "yuto", line: () => ({ ja: "すげえ…!", en: "Whoa...!", mood: "surprised" }) },
  { phase: "play", at: "chorus2", after: 0.5, who: "michi", line: () => ({ ja: "…(小さくお辞儀)", en: "...(a tiny bow)", mood: "relaxed" }) },
  { phase: "play", at: "chorus2", after: 2, who: "hikari", line: () => ({ ja: "ラスト、いくよー!", en: "Last one, here we go!", mood: "happy" }) },
  { phase: "bow", at: 0.2, who: "akane", line: () => ({ ja: "ありがとうございましたー!", en: "Thank you so much!", mood: "happy" }) },
  { phase: "bow", at: 1.2, who: "michi", line: () => ({ ja: "あ、ありがとう…ございました…!", en: "Th-thank you... very much...!", mood: "sad" }) },
  { phase: "bow", at: 1.8, who: "sora", line: () => ({ ja: "…どうも。", en: "...Thanks.", mood: "relaxed" }) },
  { phase: "bow", at: 2.4, who: "hikari", line: () => ({ ja: "また来てね!", en: "Come again!", mood: "happy" }) },
  { phase: "bow", at: 3, who: "seina", line: () => ({ ja: "…ま、悪くないじゃん。", en: "...Not bad.", mood: "relaxed" }) },
  { phase: "bow", at: 3.5, who: "yoino", line: () => ({ ja: "最高〜!一杯おごって〜!", en: "Amazing~! Buy me a drink~!", mood: "happy" }) },
];

/** When a cue falls, in seconds from the request. */
export function cueSeconds(cue: Cue, song: Song, arrangement: Arrangement): number {
  const count = (SHOW.countBeats * 60) / song.bpm;
  const start: Record<ShowPhase, number> = {
    gather: 0,
    hello: SHOW.gather,
    count: SHOW.gather + SHOW.hello,
    play: SHOW.gather + SHOW.hello + count,
    bow: SHOW.gather + SHOW.hello + count + songSeconds(song, arrangement),
    done: Infinity,
  };
  if (typeof cue.at === "number") return start[cue.phase] + cue.at;
  const section = arrangement.sections.find((s) => s.name === cue.at);
  return start.play + (section ? section.start * stepSeconds(song) : 0) + (cue.after ?? 0);
}

/** Akane's lyric lines, with when each starts (seconds from the request). */
export function lyricTimes(song: Song, arrangement: Arrangement): { at: number; line: Chatter }[] {
  const out: { at: number; line: Chatter }[] = [];
  const play = SHOW.gather + SHOW.hello + (SHOW.countBeats * 60) / song.bpm;
  const bar = 16 * stepSeconds(song);
  for (const s of arrangement.sections) {
    const lines = s.name === "verse" ? song.lyrics.verse : s.name === "chorus" || s.name === "chorus2" ? song.lyrics.chorus : null;
    if (!lines) continue;
    lines.forEach((line, i) => out.push({ at: play + s.start * stepSeconds(song) + i * (s.bars / lines.length) * bar + 0.5, line: { ...line, mood: "happy" } }));
  }
  return out;
}

// --- hanging out ---------------------------------------------------------------------------------

/** How often the band gathers by the pillar to talk, and for how long (seconds). */
export const HANGOUT = { every: 420, lasts: 95, lineEvery: 6 };
/** Their talks: who says what, in turn. */
export const TALKS: { who: Member; line: Chatter }[][] = [
  [
    { who: "hikari", line: { ja: "次のライブ、セトリどうする?", en: "What's our set list for the next show?" } },
    { who: "akane", line: { ja: "新曲やりたい!", en: "Let's do the new song!", mood: "happy" } },
    { who: "michi", line: { ja: "え、えっと…ソロ、短くしても…", en: "Um... could the solo be shorter...", mood: "sad" } },
    { who: "sora", line: { ja: "長くていい。", en: "Longer's fine.", mood: "relaxed" } },
    { who: "hikari", line: { ja: "決まり!ミチちゃんのソロ長め!", en: "Decided! Michi's solo goes long!", mood: "happy" } },
    { who: "michi", line: { ja: "ひっ…!", en: "Eep...!", mood: "surprised" } },
  ],
  [
    { who: "akane", line: { ja: "クレープ食べに行こ!", en: "Let's go get crepes!", mood: "happy" } },
    { who: "sora", line: { ja: "アカネのおごり?", en: "Akane's buying?", mood: "relaxed" } },
    { who: "akane", line: { ja: "またぁ?…いいよ!", en: "Again? ...Fine!", mood: "happy" } },
    { who: "hikari", line: { ja: "リハ終わってからね!", en: "After rehearsal!" } },
    { who: "michi", line: { ja: "…(小さくうなずく)", en: "...(a small nod)", mood: "relaxed" } },
  ],
  [
    { who: "sora", line: { ja: "お腹すいた。", en: "I'm hungry.", mood: "relaxed" } },
    { who: "hikari", line: { ja: "さっき食べたじゃん!", en: "You just ate!", mood: "surprised" } },
    { who: "sora", line: { ja: "ベース弾くとお腹すく。", en: "Bass makes you hungry." } },
    { who: "michi", line: { ja: "わ、わかる…", en: "I-I get that...", mood: "relaxed" } },
    { who: "akane", line: { ja: "ハマキッチン行く?", en: "Hama Kitchen, then?", mood: "happy" } },
  ],
  [
    { who: "hikari", line: { ja: "お姉ちゃん、今日も後ろで見てくれてたよ。", en: "My sister was watching from the back again today.", mood: "happy" } },
    { who: "akane", line: { ja: "セイナさん、照明見てるふりしてた!", en: "Seina-san was pretending to check the lights!", mood: "happy" } },
    { who: "sora", line: { ja: "ばればれ。", en: "So obvious.", mood: "relaxed" } },
    { who: "michi", line: { ja: "う、嬉しい…です…", en: "Th-that makes me happy...", mood: "relaxed" } },
  ],
];

/** Whether the band's hanging out now, and which talk and line (from the clock). */
export function hangoutAt(seconds: number): { talk: number; line: number } | null {
  const into = seconds % HANGOUT.every;
  if (into >= HANGOUT.lasts) return null;
  const talk = Math.floor(seconds / HANGOUT.every) % TALKS.length;
  // A few seconds to walk over, then a line every few seconds, round again.
  const line = into < 10 ? -1 : Math.floor((into - 10) / HANGOUT.lineEvery) % TALKS[talk].length;
  return { talk, line };
}
