/**
 * Skeitza: tricks on ExerSeiza's skateboard, and the combos they make.
 *
 * In the air: J flips (a kickflip; with Shift a heelflip), K grabs (an
 * Indy; with Shift a Melon), L spins the board (a 360 shove-it; with Shift
 * a 540). On the ground, hold M for a manual, rolling on the back wheels,
 * which keeps a combo going from one jump to the next. Land with a trick
 * still turning and you bail: the combo's gone.
 *
 * A combo is every trick since you last stood on all four wheels, each
 * worth its points; the total is multiplied by how many different tricks
 * are in it, plus one for each manual. Your best is kept on this device.
 * Pure: the ride (ExerLayer) tells it what happens, and it says what to show.
 */
export const SKATE_TRICKS = {
  kickflip: { label: "Kickflip", ja: "キックフリップ", points: 100, move: "flip", turns: 1 },
  heelflip: { label: "Heelflip", ja: "ヒールフリップ", points: 100, move: "flip", turns: -1 },
  indy: { label: "Indy grab", ja: "インディグラブ", points: 150, move: "grab", turns: 0 },
  melon: { label: "Melon grab", ja: "メロングラブ", points: 150, move: "grab", turns: 0 },
  shove: { label: "360 Shove-it", ja: "360ショービット", points: 125, move: "spin", turns: 1 },
  shove540: { label: "540 Shove-it", ja: "540ショービット", points: 200, move: "spin", turns: 1.5 },
} as const;
export type SkateTrick = keyof typeof SKATE_TRICKS;
export const SKATE_TRICK_NAMES = Object.keys(SKATE_TRICKS) as SkateTrick[];

/** How long a trick takes in the air, seconds: one must finish before the next, and before you land. */
export const SKATE_TRICK_SECONDS = 0.45;
/** A manual's points, a second. */
const MANUAL_POINTS = 60;
/** How long you may roll on all four wheels before the combo is counted (the "landed" window). */
const SETTLE_SECONDS = 0.6;
const BEST_KEY = "seiza.skeitza.best";

/** Which trick a key asks for, or null. */
export function trickForKey(code: string, shift: boolean): SkateTrick | null {
  if (code === "KeyJ") return shift ? "heelflip" : "kickflip";
  if (code === "KeyK") return shift ? "melon" : "indy";
  if (code === "KeyL") return shift ? "shove540" : "shove";
  return null;
}

export interface ComboView {
  /** The tricks so far, in order, as shown ("Kickflip + Indy grab"). */
  tricks: SkateTrick[];
  manual: number;
  points: number;
  multiplier: number;
  /** What just happened, for a moment: a combo counted, or a bail. */
  result: { kind: "landed"; score: number; best: boolean } | { kind: "bail" } | null;
}

export class Combo {
  tricks: SkateTrick[] = [];
  manualSeconds = 0;
  manuals = 0;
  /** The trick turning now, and how far through it (seconds). */
  current: SkateTrick | null = null;
  currentT = 0;
  /** Tricks asked for while one is turning: next, in order (two at most). */
  queue: SkateTrick[] = [];
  private grounded = 0;
  private manualing = false;
  best: number;

  constructor(best = 0) {
    this.best = best;
  }

  get points() {
    return this.tricks.reduce((sum, t) => sum + SKATE_TRICKS[t].points, 0) + Math.round(this.manualSeconds * MANUAL_POINTS);
  }
  get multiplier() {
    return Math.max(1, new Set(this.tricks).size + this.manuals);
  }

  /** A trick asked for: started at once in the air if nothing's turning, else queued. Returns it if it started. */
  ask(trick: SkateTrick, airborne: boolean): SkateTrick | null {
    if (!airborne) return null;
    if (this.current) {
      if (this.queue.length < 2) this.queue.push(trick);
      return null;
    }
    this.current = trick;
    this.currentT = 0;
    return trick;
  }

  /**
   * A step of the ride. Returns a trick that just started (from the queue),
   * for the board to do and the room to see, and the result when a combo
   * ends (landed and settled, or bailed).
   */
  step(dt: number, airborne: boolean, manual: boolean): { started: SkateTrick | null; result: ComboView["result"] } {
    let started: SkateTrick | null = null;
    if (this.current) {
      this.currentT += dt;
      if (this.currentT >= SKATE_TRICK_SECONDS) {
        this.tricks.push(this.current);
        this.current = null;
        this.currentT = 0;
        const next = airborne ? this.queue.shift() : undefined;
        if (next) {
          this.current = next;
          started = next;
        }
      }
    }
    if (airborne) {
      this.grounded = 0;
      this.manualing = false;
      return { started, result: null };
    }
    this.queue = [];
    // Down with a trick still turning: a bail.
    if (this.current && this.currentT < SKATE_TRICK_SECONDS * 0.8) {
      this.reset();
      return { started, result: { kind: "bail" } };
    }
    if (this.current) {
      this.tricks.push(this.current);
      this.current = null;
      this.currentT = 0;
    }
    if (!this.tricks.length) {
      this.manualSeconds = 0;
      this.manuals = 0;
      return { started, result: null };
    }
    // Rolling on the back wheels keeps it going; four wheels down a moment, and it's counted.
    if (manual) {
      if (!this.manualing) this.manuals++;
      this.manualing = true;
      this.manualSeconds += dt;
      this.grounded = 0;
      return { started, result: null };
    }
    this.manualing = false;
    this.grounded += dt;
    if (this.grounded < SETTLE_SECONDS) return { started, result: null };
    const score = this.points * this.multiplier;
    const best = score > this.best;
    if (best) this.best = score;
    this.reset();
    return { started, result: { kind: "landed", score, best } };
  }

  reset() {
    this.tricks = [];
    this.manualSeconds = 0;
    this.manuals = 0;
    this.current = null;
    this.currentT = 0;
    this.queue = [];
    this.grounded = 0;
    this.manualing = false;
  }
}

/** The best combo kept on this device (0 if none, or no storage). */
export function loadBest(): number {
  try {
    return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0);
  } catch {
    return 0;
  }
}
export function saveBest(score: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(Math.round(score)));
  } catch {
    // No storage (a private window): the best lasts the visit.
  }
}

// --- input and display, shared by the keys, the touch buttons, the ride, and the HUD ------------

let asked: SkateTrick[] = [];
let manualHeld = false;
/** A trick asked for (a key, a button): the ride takes it on its next step. */
export function askTrick(trick: SkateTrick): void {
  asked.push(trick);
  if (asked.length > 3) asked.shift();
}
export const takeAsked = (): SkateTrick[] => {
  const out = asked;
  asked = [];
  return out;
};
export function setManualHeld(on: boolean): void {
  manualHeld = on;
}
export const manualIsHeld = (): boolean => manualHeld;

export interface SkateView extends ComboView {
  /** The trick turning now. */
  current: SkateTrick | null;
  best: number;
  /** When `result` came (performance.now), so the HUD can let it fade. */
  resultAt: number;
}
let view: SkateView = { tricks: [], manual: 0, points: 0, multiplier: 1, result: null, current: null, best: 0, resultAt: 0 };
const listeners = new Set<() => void>();
export function publishSkate(next: SkateView): void {
  view = next;
  for (const l of listeners) l();
}
export const getSkateView = (): SkateView => view;
export function subscribeSkate(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** How the board turns, `k` (0 to 1) through a trick: its roll (a flip), its yaw (a spin). */
export function boardTurn(trick: SkateTrick, k: number): { roll: number; yaw: number } {
  const t = SKATE_TRICKS[trick];
  const eased = k * k * (3 - 2 * k);
  const turn = Math.PI * 2 * eased * t.turns;
  return t.move === "flip" ? { roll: turn, yaw: 0 } : t.move === "spin" ? { roll: 0, yaw: turn } : { roll: 0, yaw: 0 };
}
