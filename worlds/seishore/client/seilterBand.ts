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
  note: number;
}
export interface Arrangement {
  events: SongEvent[];
  steps: number;
  sections: { name: Section; start: number; bars: number }[];
}

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** The song, every note of it, in order. */
export function arrange(song: Song): Arrangement {
  const r = seeded(song.seed);
  const events: SongEvent[] = [];
  const sections: Arrangement["sections"] = [];
  const push = (step: number, who: Member, instrument: SongEvent["instrument"], note: number) => events.push({ step, who, instrument, note });
  // Michi's hook: two bars of lead notes, made once, played in each chorus.
  const hook: (number | null)[] = Array.from({ length: 32 }, (_, i) => (i % 2 === 0 || r() < 0.3 ? 0 : null)).map((v, i) => (v === null ? null : i));
  const hookNotes = hook.map(() => Math.floor(r() * 4));
  let bar = 0;
  for (const [name, bars] of FORM) {
    sections.push({ name, start: bar * 16, bars });
    for (let b = 0; b < bars; b++, bar++) {
      const s0 = bar * 16;
      const prog = name === "chorus" || name === "chorus2" ? song.chorus : song.verse;
      const chord = name === "outro" ? E5 : prog[b % prog.length];
      const last = b === bars - 1;
      const big = name === "chorus" || name === "chorus2" || name === "solo";
      // Drums: kick and snare's eight-beat, the hats on the eighths (the
      // ride in the choruses), a crash to open each section and every two
      // bars of a chorus; a fill of toms in a section's last bar.
      if (name === "outro") {
        for (const k of [0, 4, 8]) {
          push(s0 + k, "hikari", "kit", KIT.crash);
          push(s0 + k, "hikari", "kit", KIT.kick);
        }
        if (b === bars - 1) push(s0 + 12, "hikari", "kit", KIT.crash);
      } else {
        for (let k = 0; k < 16; k += 2) push(s0 + k, "hikari", "kit", big ? KIT.ride : k % 4 === 2 && r() < 0.15 ? KIT.openHat : KIT.hat);
        for (const k of big ? [0, 3, 6, 8, 11] : [0, 6, 8]) push(s0 + k, "hikari", "kit", KIT.kick);
        if (last && name !== "intro") {
          push(s0 + 4, "hikari", "kit", KIT.snare);
          for (let k = 8; k < 16; k++) push(s0 + k, "hikari", "kit", [KIT.hiTom, KIT.hiTom, KIT.midTom, KIT.midTom, KIT.floorTom, KIT.floorTom, KIT.snare, KIT.snare][k - 8]);
        } else for (const k of [4, 12]) push(s0 + k, "hikari", "kit", KIT.snare);
        if (b === 0 || (big && b % 2 === 0)) push(s0, "hikari", "kit", KIT.crash);
      }
      // Bass: eighths on the root, up the octave on the off-beats in a chorus.
      if (name === "outro") for (const k of [0, 4, 8]) push(s0 + k, "sora", "bass", BASS_CHORD[chord]);
      else for (let k = 0; k < 16; k += 2) push(s0 + k, "sora", "bass", big && k % 4 === 2 ? bassPick(BASS_CHORD[chord], 2) : BASS_CHORD[chord]);
      // Akane: the chord on each beat in a verse, driving eighths in a
      // chorus, held under the solo, big hits at the end.
      if (name === "outro") for (const k of [0, 4, 8]) push(s0 + k, "akane", "electric", chord);
      else if (name === "solo") for (const k of [0, 8]) push(s0 + k, "akane", "electric", chord);
      else for (let k = 0; k < 16; k += big ? 2 : 4) push(s0 + k, "akane", "electric", chord);
      // Michi: the intro's riff, fills at the end of verse bars, the hook
      // in the choruses, a solo of quick runs over the chords.
      if (name === "intro") {
        for (let k = 0; k < 16; k += 2) push(s0 + k, "michi", "electric", k % 8 === 0 ? chord : CHORD_TONES[chord][(k / 2 + b) % CHORD_TONES[chord].length]);
      } else if (name === "verse") {
        if (b % 2 === 1) for (const k of [10, 12, 14]) push(s0 + k, "michi", "electric", CHORD_TONES[chord][Math.floor(r() * CHORD_TONES[chord].length)]);
      } else if (name === "chorus" || name === "chorus2") {
        const half = (b % 2) * 16;
        for (let k = 0; k < 16; k++) {
          if (hook[half + k] === null) continue;
          const tones = CHORD_TONES[chord];
          push(s0 + k, "michi", "electric", tones[hookNotes[half + k] % tones.length]);
        }
      } else if (name === "solo") {
        let at = 6 + Math.floor(r() * 6);
        for (let k = 0; k < 16; k++) {
          at = Math.min(11, Math.max(6, at + (r() < 0.5 ? -1 : 1)));
          push(s0 + k, "michi", "electric", at);
        }
      } else if (name === "outro") push(s0, "michi", "electric", E5);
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
