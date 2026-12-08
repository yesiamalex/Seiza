/**
 * How many other people's own avatar models this tab holds at once: the
 * nearest, up to a budget; past it, the light stand-in, until they come
 * closer. A room of thirty in heavy VRMs, gathered round a screen, ran a
 * tab out of memory ("Aw, Snap"); this keeps it to what the device can
 * hold. Designer avatars are built in code and light, so they never count.
 *
 * Steady, so nobody flickers between model and stand-in: someone loaded
 * stays loaded while they're a little past the budget, and is only let go
 * after being out of it for a while.
 */
import { graphicsLevel } from "../scene/graphics";

/** Full models by graphics level; fewer in a headset or a lean crowd. */
export function avatarModelBudget(tight: boolean): number {
  if (tight) return 8;
  const level = graphicsLevel();
  return level === "low" ? 8 : level === "medium" ? 12 : 16;
}

/** Ranked a few past the budget, a loaded model is kept. */
const SLACK = 3;
/** Out of the budget this long before a loaded model is let go (ms). */
const LET_GO_MS = 30_000;

export interface Candidate {
  id: string;
  distance: number;
  /** A file VRM (heavy); designer avatars are light and always loaded. */
  heavy: boolean;
}

export function createAvatarBudget() {
  const loaded = new Set<string>();
  const outSince = new Map<string, number>();
  return {
    /** Who has their own model now. */
    update(candidates: Candidate[], budget: number, now: number): ReadonlySet<string> {
      const heavy = candidates.filter((c) => c.heavy).sort((a, b) => a.distance - b.distance);
      const rank = new Map(heavy.map((c, i) => [c.id, i]));
      const next = new Set<string>(candidates.filter((c) => !c.heavy).map((c) => c.id));
      // Those already loaded: kept while near enough the front, or not out long.
      for (const id of loaded) {
        const r = rank.get(id);
        if (r === undefined) continue;
        if (r < budget + SLACK) {
          outSince.delete(id);
          next.add(id);
        } else {
          const since = outSince.get(id) ?? now;
          outSince.set(id, since);
          if (now - since < LET_GO_MS) next.add(id);
        }
      }
      // Then the nearest, into whatever room is left.
      let count = heavy.filter((c) => next.has(c.id)).length;
      for (const c of heavy) {
        if (count >= budget) break;
        if (next.has(c.id)) continue;
        next.add(c.id);
        count++;
      }
      loaded.clear();
      for (const c of heavy) if (next.has(c.id)) loaded.add(c.id);
      for (const id of [...outSince.keys()]) if (!loaded.has(id)) outSince.delete(id);
      return next;
    },
  };
}

export function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>) {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}
