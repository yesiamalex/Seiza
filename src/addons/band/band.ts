import { createStore } from "../store";
import type { Object3D } from "three";
import { oneOf, readNumber, sendAddonEvent, type AddonEvent } from "../bus";
import { holdNote, holds, INSTRUMENTS, isWorn, KEYS_RANGE, LIGHT_COLORS, noteCount, pickable, pickedMidi, pickNote, PICK_BASE, playNote, preloadViolin, unpick, type Instrument } from "./instruments";
import { trophyEvent } from "../../trophies/trophies";

/**
 * Band mode's state. Notes are events, played by every client from its own
 * synthesizer at the musician's spot in the room, so a note costs a few
 * bytes and no audio is streamed. What someone holds is re-announced when
 * anyone new arrives.
 */
export interface LocalMusician {
  instrument: Instrument | null;
  /** Index into LIGHT_COLORS. */
  color: number;
  /** A light stick swaying overhead. */
  waving: boolean;
  /** A light stick in each hand. */
  pair: boolean;
  /** The play panel is open: keys play notes instead of moving you. */
  playing: boolean;
  /** Keys: octaves up or down from middle C. */
  octave: number;
  /** The Band menu is open, so the instrument steps out of its way. */
  menuOpen: boolean;
  /** Guitar, lead, bass: the chord the fret hand holds, whose strings a
   *  pick plays (see PICK_BASE). */
  chord: number;
  /** The bass slapped and popped, not plucked. */
  slap: boolean;
  /** Where it came from, when it's one in the world (a world's id for it:
   *  "studio-kit", "shop-wall-2"): a kit or keys played where they stand,
   *  so no copy is drawn in front of their player; a guitar taken off its
   *  stand, so the stand stands empty till it's put down. */
  from: string | null;
}

/**
 * Instruments standing in a world (a kit on a stage, keys in a studio), by
 * the id a player's `from` names when playing one where it is. Built as
 * the band's own are (buildKit, buildKeyboard), so a note's place on them
 * is the same: clicks are aimed at the one in the room, and a note's light
 * shows on it (BandLayer), rather than at the unseen copy before the
 * player, which was sized to their avatar and so missed the keys you could
 * see.
 */
const placed = new Map<string, Object3D>();
export function placeInstrument(id: string, object: Object3D): () => void {
  placed.set(id, object);
  return () => {
    if (placed.get(id) === object) placed.delete(id);
  };
}
export const placedInstrument = (id: string | null | undefined): Object3D | null => (id ? (placed.get(id) ?? null) : null);

export const band = createStore<LocalMusician>({ instrument: null, color: 0, waving: false, pair: false, playing: false, octave: 0, menuOpen: false, chord: 0, slap: false, from: null });

/** A world instrument's id: lower-case letters, digits and dashes. */
const SOURCE_ID = /^[a-z0-9-]{1,40}$/;
/** Slap (and pop) the bass, or pluck it. */
export function setSlap(slap: boolean) {
  band.set((s) => ({ ...s, slap }));
}

export interface RemoteMusician {
  instrument: Instrument | null;
  color: number;
  waving: boolean;
  pair: boolean;
  /** The last note, and the one before, for the hands that play them (two
   *  at once take a hand each). */
  note: { n: number; at: number } | null;
  prev: { n: number; at: number } | null;
  /** The world instrument it is (LocalMusician's from). */
  from: string | null;
}
export const remoteMusicians = new Map<string, RemoteMusician>();
/** This visitor's own last note, for their hands. */
export const localNote = { note: null as { n: number; at: number } | null, prev: null as { n: number; at: number } | null };
/** When a tap last landed on this visitor's instrument (performance.now()),
 *  so the same double-tap doesn't also walk them across the floor. */
export const tapped = { at: -Infinity };

export function announceBand() {
  const { instrument, color, waving, pair, from } = band.get();
  sendAddonEvent("band", { k: "lo", i: instrument ?? "", c: color, wv: waving ? 1 : 0, ...(pair ? { p2: 1 } : {}), ...(instrument && from ? { fr: from } : {}) });
}

/**
 * The world instruments in use, and by whom ("local" for this visitor):
 * a stand left empty while its guitar is held, a kit or keys someone's at.
 * Read each frame by a world that has them; a few map lookups.
 */
export function instrumentsInUse(): Map<string, string> {
  const used = new Map<string, string>();
  const me = band.get();
  if (me.instrument && me.from) used.set(me.from, "local");
  for (const [id, m] of remoteMusicians) if (m.instrument && m.from) used.set(m.from, id);
  return used;
}

export function setInstrument(instrument: Instrument | null, from: string | null = null) {
  releaseAll();
  // The violin's recorded notes, fetched once it's picked, so the first bow sounds real.
  if (instrument === "violin") preloadViolin();
  band.set((s) => ({ ...s, instrument, from: instrument && from && SOURCE_ID.test(from) ? from : null, chord: 0, playing: instrument !== null && instrument !== "lightstick" ? s.playing : false, waving: instrument === "lightstick" && s.waving }));
  announceBand();
}

export function setLightColor(color: number) {
  band.set((s) => ({ ...s, color }));
  announceBand();
}

export function setWaving(waving: boolean) {
  band.set((s) => ({ ...s, waving }));
  if (waving) trophyEvent("band.lightstick");
  announceBand();
}

export function setPair(pair: boolean) {
  band.set((s) => ({ ...s, pair }));
  announceBand();
}

export function setPlaying(playing: boolean) {
  if (!playing) releaseAll();
  band.set((s) => ({ ...s, playing }));
}

export function resetBand() {
  releaseAll();
  band.set((s) => ({ ...s, instrument: null, from: null, waving: false, playing: false }));
  remoteMusicians.clear();
  localNote.note = null;
  localNote.prev = null;
}

/**
 * How many notes a player may sound at once: keys held down, or anything
 * else struck within AT_ONCE_SECONDS of each other. Two hands' worth, and
 * a foot more on the kit (the kick); a chord's worth on the keys. Kept to
 * here and on every note from the room, so a stuck or flooding client
 * can't drown a room out.
 */
export const atOnce = (instrument: Instrument) => (instrument === "keys" ? 8 : instrument === "kit" ? 3 : 2);
const AT_ONCE_SECONDS = 0.06;

/** One player's notes, for atOnce. */
export class NoteGate {
  private times: number[] = [];
  /** Whether a note struck now may sound, counting it if so. */
  allow(instrument: Instrument, now: number) {
    this.times = this.times.filter((t) => now - t < AT_ONCE_SECONDS);
    if (this.times.length >= atOnce(instrument)) return false;
    this.times.push(now);
    return true;
  }
}
const gate = new NoteGate();

/** Holds a chord on a worn instrument without strumming it (Shift and its key). */
export function fret(chord: number) {
  const { instrument } = band.get();
  if (isWorn(instrument) && pickable(instrument, chord)) band.set((s) => ({ ...s, chord }));
}

/** Picks one string of the chord held (0 the lowest). */
export function pick(string: number) {
  const { instrument, chord } = band.get();
  if (isWorn(instrument) && pickedMidi(instrument, chord, string) !== null) play(pickNote(chord, string));
}

/** Keys held down here, each with its release. */
const held = new Map<number, () => void>();

/**
 * Plays a note here and sends it to the room. On the keys, `hold` keeps it
 * ringing until release(note), so a chord's notes ring together; any
 * number can be down at once.
 */
/** Instruments played this visit (trophies are told once each). */
const played = new Set<Instrument>();

export function play(note: number, hold = false) {
  const { instrument } = band.get();
  if (!instrument || instrument === "lightstick" || !validNote(instrument, note)) return;
  if (!gate.allow(instrument, performance.now() / 1000)) return;
  if (holds(instrument) && hold) {
    held.get(note)?.();
    // One more than may ring at once lets the first go.
    if (!held.has(note) && held.size >= atOnce(instrument)) release(held.keys().next().value!);
    held.set(note, holdNote(instrument, note));
  } else playNote(instrument, note, undefined, instrument === "bass" && band.get().slap);
  // Trophies hear of each instrument once a visit, not every note.
  if (!played.has(instrument)) {
    played.add(instrument);
    trophyEvent(`band.${instrument}`);
  }
  // A strum is the fret hand moving to that chord: picks play from it.
  if (isWorn(instrument) && note < PICK_BASE && pickable(instrument, note) && band.get().chord !== note) band.set((s) => ({ ...s, chord: note }));
  localNote.prev = localNote.note;
  localNote.note = { n: note, at: performance.now() / 1000 };
  sendAddonEvent("band", { k: "n", n: note, ...(holds(instrument) && hold ? { h: 1 } : {}), ...(instrument === "bass" && band.get().slap ? { s: 1 } : {}) });
}

/** Lets a held key go, here and for the room. */
export function release(note: number) {
  const stop = held.get(note);
  if (!stop) return;
  held.delete(note);
  stop();
  sendAddonEvent("band", { k: "f", n: note });
}

/** Lets every held key go (the instrument changed, or playing stopped). */
export function releaseAll() {
  for (const note of [...held.keys()]) release(note);
}

export function validNote(instrument: Instrument, note: number) {
  if (!Number.isInteger(note)) return false;
  if (instrument === "lightstick") return false;
  if (instrument === "keys") return note >= KEYS_RANGE[0] && note <= KEYS_RANGE[1];
  if (isWorn(instrument) && note >= PICK_BASE) {
    const p = unpick(note)!;
    return pickedMidi(instrument, p.chord, p.string) !== null;
  }
  // A violin note can be raised a semitone (VIOLIN_SHARP and up).
  if (instrument === "violin") return note >= 0 && note < noteCount(instrument) * 2;
  return note >= 0 && note < noteCount(instrument);
}

export type BandEvent =
  | { k: "hi" }
  | { k: "lo"; instrument: Instrument | null; color: number; waving: boolean; pair: boolean; from: string | null }
  | { k: "n"; note: number; hold: boolean; slap?: boolean }
  | { k: "f"; note: number };

export function parseBandEvent(data: AddonEvent): BandEvent | null {
  if (data.k === "hi") return { k: "hi" };
  if (data.k === "lo") {
    const instrument = data.i === "" ? null : oneOf(data.i, INSTRUMENTS);
    const color = readNumber(data.c, 0, LIGHT_COLORS.length - 1);
    if ((instrument === null && data.i !== "") || color === null) return null;
    const from = typeof data.fr === "string" && SOURCE_ID.test(data.fr) ? data.fr : null;
    return { k: "lo", instrument, color: Math.round(color), waving: data.wv === 1, pair: data.p2 === 1, from };
  }
  if (data.k === "n" || data.k === "f") {
    const note = readNumber(data.n, 0, 127);
    if (note === null) return null;
    return data.k === "n" ? { k: "n", note: Math.round(note), hold: data.h === 1, ...(data.s === 1 ? { slap: true } : {}) } : { k: "f", note: Math.round(note) };
  }
  return null;
}

export function musicianOf(id: string): RemoteMusician {
  let m = remoteMusicians.get(id);
  if (!m) remoteMusicians.set(id, (m = { instrument: null, color: 0, waving: false, pair: false, note: null, prev: null, from: null }));
  return m;
}
