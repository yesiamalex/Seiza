/**
 * Conversations with a world's guides, for this visitor only. Nothing here
 * is sent anywhere or saved: it lives in this page and is gone on reload.
 * The one exception is an admin's own test of a model-backed guide
 * (Seizorai's sandbox, worker/guideModel.ts), which an admin switches on in
 * the chat themselves: then their questions go to the room's server.
 *
 * A world registers its guides (registerGuide), and the HUD (GuideHud),
 * the headset panel (GuideXr), and each guide in the world (Guide) read
 * the same store, so they never disagree.
 */
import { useSyncExternalStore } from "react";
import { track } from "../analytics/track";
import type { Brain, Place, Reply } from "./brain";
import { getLang, onLangChange } from "../i18n/lang";

export interface GuideInfo {
  id: string;
  name: string;
  brain: Brain;
}

export interface Message {
  id: number;
  from: "you" | "guide";
  text: string;
  reply?: Reply;
  /** Answered through the model (an admin's test), not the written knowledge. */
  viaModel?: boolean;
}

interface GuideState {
  guides: GuideInfo[];
  /** Who the visitor is talking to, or null. */
  open: string | null;
  threads: Record<string, Message[]>;
  /** A guide walking the visitor somewhere (Guide.tsx), or null. */
  leading: { guide: string; place: Place } | null;
  /** The model guide (an admin's test): whether it can be asked here, and whether it's on. */
  model: { available: boolean; on: boolean };
}

let state: GuideState = { guides: [], open: null, threads: {}, leading: null, model: { available: false, on: false } };
let nextId = 1;
const listeners = new Set<() => void>();
const MAX_MESSAGES = 40;
/** Long enough for a real question, short enough that nobody pastes an essay. */
export const MAX_QUESTION = 200;

function set(next: Partial<GuideState>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

function say(guide: string, messages: Message[]) {
  set({ threads: { ...state.threads, [guide]: [...(state.threads[guide] ?? []), ...messages].slice(-MAX_MESSAGES) } });
}

/** Guides that come with a place in any world rather than with the world
 *  (the beach's sorbetero): kept alongside the world's own, whatever it registers. */
let added: GuideInfo[] = [];
let worldGuides: GuideInfo[] = [];

/** A world's guides. Call once when the world's code starts; null clears
 *  (the world's; any added ones stay). */
export function registerGuides(guides: GuideInfo[] | null) {
  worldGuides = guides ?? [];
  state = { ...state, guides: [...worldGuides, ...added], open: null, threads: {}, leading: null };
  for (const g of state.guides) {
    const hello = g.brain.greeting(getLang());
    state.threads[g.id] = [{ id: nextId++, from: "guide", text: hello.text, reply: hello }];
  }
  for (const l of listeners) l();
}

/** Adds one guide to whatever world this is, beside its own (and keeps its chat). */
export function addGuide(guide: GuideInfo) {
  added = [...added.filter((g) => g.id !== guide.id), guide];
  const hello = guide.brain.greeting(getLang());
  set({ guides: [...worldGuides, ...added], threads: { ...state.threads, [guide.id]: state.threads[guide.id] ?? [{ id: nextId++, from: "guide", text: hello.text, reply: hello }] } });
}
export function removeGuide(id: string) {
  added = added.filter((g) => g.id !== id);
  set({ guides: [...worldGuides, ...added], open: state.open === id ? null : state.open });
}

/** How many guide HUDs are showing: a world's own, or the fallback (AddonOverlay). */
let huds = 0;
const hudListeners = new Set<() => void>();
export function hudMounted(delta: 1 | -1) {
  huds += delta;
  for (const l of hudListeners) l();
}
export function useWorldHud(): boolean {
  return useSyncExternalStore(
    (l) => {
      hudListeners.add(l);
      return () => hudListeners.delete(l);
    },
    () => huds > 0
  );
}

// A chat nobody has said anything in yet greets again in the new language.
onLangChange(() => {
  const threads = { ...state.threads };
  let changed = false;
  for (const g of state.guides) {
    const thread = threads[g.id];
    if (thread?.length !== 1 || thread[0].from !== "guide") continue;
    const hello = g.brain.greeting(getLang());
    threads[g.id] = [{ id: nextId++, from: "guide", text: hello.text, reply: hello }];
    changed = true;
  }
  if (changed) set({ threads });
});

export function openGuide(id: string | null) {
  if (id !== state.open) set({ open: id });
}

export function ask(guideId: string, question: string) {
  const guide = state.guides.find((g) => g.id === guideId);
  const q = question.trim().slice(0, MAX_QUESTION);
  if (!guide || !q) return;
  const reply = guide.brain.answer(q, getLang());
  // For the research counts: what people asked about, as the topic the guide
  // answered with (or that it had no answer). Never the question itself,
  // which stays on this device.
  if (reply.via === "topic" && reply.topic) track(`asked.${reply.topic}`, `Asked about: ${reply.topic}`);
  else if (reply.via === "fallback") track("asked.unanswered", "Asked something the guide couldn't answer");
  if (state.model.on && modelAsk) {
    // The model's answer, with the guide's own written one as its notes;
    // that written one stands if the model can't, or won't, answer.
    const pending: Message = { id: nextId++, from: "guide", text: "…", reply: { ...reply, text: "…" } };
    say(guideId, [{ id: nextId++, from: "you", text: q }, pending]);
    void modelAsk(q, reply.text, getLang() === "ja" ? "ja" : "en").then((answer) => {
      const text = answer.ok && answer.text ? answer.text : reply.text;
      const thread = state.threads[guideId] ?? [];
      set({ threads: { ...state.threads, [guideId]: thread.map((m) => (m.id === pending.id ? { ...m, text, reply: { ...reply, text }, viaModel: answer.ok } : m)) } });
    });
    return;
  }
  say(guideId, [
    { id: nextId++, from: "you", text: q },
    { id: nextId++, from: "guide", text: reply.text, reply },
  ]);
}

// The model guide's asking, handed in by the app when an admin is in a world that has one.
let modelAsk: ((question: string, notes: string, lang: "en" | "ja") => Promise<{ text: string; ok: boolean }>) | null = null;
export function setModelAsk(fn: typeof modelAsk) {
  modelAsk = fn;
  set({ model: { available: !!fn, on: !!fn && state.model.on } });
}
/** An admin's switch: the model's answers, or the knowledge base's. */
export function setModelOn(on: boolean) {
  set({ model: { ...state.model, on: on && state.model.available } });
}

/** A line from a guide, not in answer to anything ("Here we are!"). */
export function guideSays(guideId: string, reply: Reply) {
  say(guideId, [{ id: nextId++, from: "guide", text: reply.text, reply }]);
}

/** Asks a guide to walk the visitor to a place. */
export function lead(guideId: string, place: Place) {
  set({ leading: { guide: guideId, place } });
}

export function stopLeading() {
  if (state.leading) set({ leading: null });
}

// "Take me there": the world's warp, handed in by the world's Scene.
let warpTo: ((at: [number, number, number]) => void) | null = null;
export function setGuideWarp(fn: typeof warpTo) {
  warpTo = fn;
}
export function goTo(place: Place) {
  stopLeading();
  warpTo?.(place.at);
}

export function useGuides(): GuideState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state
  );
}

export function getGuides(): GuideState {
  return state;
}

/** The latest thing a guide said. */
export function lastReply(guideId: string): Reply | null {
  const thread = state.threads[guideId] ?? [];
  for (let i = thread.length - 1; i >= 0; i--) if (thread[i].reply) return thread[i].reply!;
  return null;
}
