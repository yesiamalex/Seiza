import { feelingOf, voiceOf, type Feeling, type Temperament } from "./temperament";
import { isSfxMuted } from "../audio/sfx";
import { forEnglishVoice, forJapaneseVoice } from "./reading";

/**
 * Spoken lines, in the browser's own voices (the Web Speech API): a
 * townsperson's greeting, a station's announcement. Nothing to download,
 * and nothing if the browser has no voice for the language (it's skipped,
 * not read in the wrong accent). Quiet when sound effects are muted; never
 * more than a couple of lines waiting, so walking past several people
 * doesn't build a queue of them.
 */
const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
let waiting = 0;

/** A small, steady number for a name: the same speaker, the same voice. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * A voice for `lang`, and with `who` (a guide, a shop's clerk, the
 * station), that speaker's own: one of every voice this device has for
 * the language, chosen by their name, so the town isn't all one person and
 * each keeps the same voice. Whatever voices there are (not just a man's
 * and a woman's). The device's own voices first: they keep to the volume
 * asked for (fading with distance), where some browsers' online voices
 * speak at full volume whatever is asked.
 */
/**
 * Voices that aren't anyone's voice: macOS's novelty ones (a robot, a
 * bubbling one, a whisper, a pipe organ, a deep slow "Bad News") and its
 * old Eloquence set (Eddy, Grandpa…), which desktop Chrome lists with the
 * rest. Chosen by a speaker's name, one of these made an announcement
 * sound like Darth Vader for people on a Mac, while phones, which have
 * none, were fine. Pitch is left alone: the low, laid-back voices are
 * meant. Matched on the name's first part ("Eddy (English (US))").
 */
const NOT_A_PERSON = new Set([
  "albert", "bad news", "bahh", "bells", "boing", "bubbles", "cellos", "deranged", "good news", "hysterical", "jester", "organ", "pipe organ",
  "superstar", "trinoids", "whisper", "wobble", "zarvox", "fred", "junior", "kathy", "ralph", "princess",
  "eddy", "flo", "grandma", "grandpa", "reed", "rocko", "sandy", "shelley",
]);
export const isPersonVoice = (v: Pick<SpeechSynthesisVoice, "name">) => !NOT_A_PERSON.has(v.name.split(" (")[0].trim().toLowerCase());

/**
 * Whose a voice is, a woman's or a man's, from its name: browsers don't say.
 * The names the common devices ship (Apple's, Microsoft's, Google's);
 * anything else is unknown, and goes with either. Without it a speaker was
 * any voice at all, so some of the women in town spoke as men.
 */
const WOMEN = new Set(["kyoko", "o-ren", "nanami", "haruka", "ayumi", "sayaka", "mayu", "aoi", "shiori", "samantha", "karen", "moira", "tessa", "victoria", "zira", "aria", "jenny", "susan", "hazel", "heera", "catherine", "serena", "fiona", "allison", "ava", "nicky", "joana", "libby", "sonia", "natasha", "emma", "michelle", "ana", "zoe", "google 日本語", "google us english", "google uk english female"]);
const MEN = new Set(["otoya", "hattori", "keita", "ichiro", "daisuke", "naoki", "alex", "daniel", "david", "mark", "guy", "ryan", "george", "james", "aaron", "arthur", "oliver", "rishi", "tom", "eric", "christopher", "roger", "steffan", "william", "google uk english male"]);
export type VoiceKind = "female" | "male";
export function voiceKind(name: string): VoiceKind | null {
  // "Microsoft Nanami Online (Natural) - Japanese (Japan)" → "nanami"; "Kyoko (Enhanced)" → "kyoko".
  const n = name.toLowerCase().replace(/^microsoft\s+/, "").split(/\s+(?:online\b|-|\()/)[0].trim();
  const full = name.toLowerCase().split(" (")[0].trim();
  if (WOMEN.has(n) || WOMEN.has(full)) return "female";
  if (MEN.has(n) || MEN.has(full)) return "male";
  return null;
}

function voiceFor(lang: string, who?: string, kind?: VoiceKind): SpeechSynthesisVoice | null {
  const voices = (synth?.getVoices() ?? []).filter(isPersonVoice);
  const base = lang.slice(0, 2);
  const ok = (v: SpeechSynthesisVoice) => v.lang === lang || v.lang.startsWith(base);
  const local = voices.filter((v) => v.localService && ok(v));
  const pool = local.length ? local : voices.filter(ok);
  if (!pool.length) return null;
  if (!who) return pool.find((v) => v.lang === lang) ?? pool[0];
  // Exact-language voices first, so a speaker's voice doesn't wander to another country's.
  const exact = pool.filter((v) => v.lang === lang);
  let from = exact.length > 1 ? exact : pool;
  // A speaker's own kind of voice: one known to be theirs if there is one,
  // else any not known to be the other's; only failing both, whatever there is.
  if (kind) {
    const theirs = from.filter((v) => voiceKind(v.name) === kind);
    const notOther = from.filter((v) => voiceKind(v.name) !== (kind === "female" ? "male" : "female"));
    from = theirs.length ? theirs : notOther.length ? notOther : from;
  }
  return from[hash(who) % from.length];
}
// Some browsers only list their voices after a moment.
synth?.getVoices();

export interface SpeakOptions {
  /** 0 to 1: farther away is quieter. */
  volume?: number;
  rate?: number;
  pitch?: number;
  /** Who's speaking (a guide's id, a shop, "station"): their own voice, the same each time. */
  who?: string;
  /** A woman's voice or a man's, for a speaker who has one (by the device's voices' names). */
  voice?: VoiceKind;
  /** Whether the line's feeling (tone()) shapes how it's said; announcers keep steady. Default true. */
  mood?: boolean;
  /** How the speaker carries themselves (temperament.ts): their voice's base. */
  temperament?: Temperament;
  /** The line's feeling, when it's known (else it's read from the line, tone()). */
  feeling?: Feeling;
}

/**
 * A line's feeling, read from how it's written, as pitch, speed and
 * loudness: the browser's voices have no setting for feeling, but these
 * carry some of it. An exclamation comes out a little brighter and quicker;
 * a line that trails off ("…", "...") slower, lower and softer; one that's
 * both (a startled "ひっ…!") high but held back; a question lifts a touch.
 */
export function tone(text: string): { pitch: number; rate: number; volume: number } {
  const trails = /…|\.\.\./.test(text);
  const exclaims = /[!！]/.test(text);
  const asks = /[?？]\s*$/.test(text);
  if (trails && exclaims) return { pitch: 1.1, rate: 1, volume: 0.85 };
  if (trails) return { pitch: 0.95, rate: 0.88, volume: 0.75 };
  if (exclaims) return { pitch: 1.07, rate: 1.06, volume: 1 };
  if (asks) return { pitch: 1.03, rate: 1, volume: 1 };
  return { pitch: 1, rate: 1, volume: 1 };
}

/** Says `text` in `lang` ("ja-JP", "en-US"). Returns whether it was spoken. */
export function speak(text: string, lang: string, options: SpeakOptions = {}): boolean {
  if (!synth || isSfxMuted()) return false;
  const steady = options.mood === false || options.who === "announcer";
  // A known feeling, over the speaker's own voice; else the line's tone.
  const feel = steady ? { pitch: 1, rate: 1, volume: 1 } : options.temperament || options.feeling ? voiceOf(options.temperament, options.feeling ?? feelingOf(text)) : tone(text);
  const volume = Math.min(1, Math.max(0, (options.volume ?? 1) * feel.volume));
  if (volume < 0.05 || waiting > 1) return false;
  const voice = voiceFor(lang, options.who, options.voice);
  if (!voice) return false;
  // Seiza's names said as names: not letter by letter in Japanese, not "sees-whore" in English (reading.ts).
  const line = new SpeechSynthesisUtterance(lang.startsWith("ja") ? forJapaneseVoice(text) : lang.startsWith("en") ? forEnglishVoice(text) : text);
  line.voice = voice;
  line.lang = voice.lang;
  line.volume = volume;
  line.rate = Math.min(2, Math.max(0.5, (options.rate ?? 1) * feel.rate));
  // A speaker's own pitch too, a little off the one asked for: with only
  // one voice on the device, people still don't all sound the same.
  const lilt = options.who ? 1 + (((hash(options.who) >>> 8) % 9) - 4) * 0.03 : 1;
  // Only the other kind of voice on this device: lifted (or lowered) toward theirs.
  const got = options.voice ? voiceKind(voice.name) : null;
  const toward = got && got !== options.voice ? (options.voice === "female" ? 1.3 : 0.8) : 1;
  line.pitch = Math.min(2, Math.max(0, (options.pitch ?? 1) * lilt * feel.pitch * toward));
  waiting++;
  const done = () => {
    waiting = Math.max(0, waiting - 1);
  };
  line.onend = done;
  line.onerror = done;
  synth.speak(line);
  return true;
}

/** Stops anything being said (leaving a world). */
export function hush() {
  synth?.cancel();
  waiting = 0;
}
