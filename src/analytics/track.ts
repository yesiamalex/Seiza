/**
 * A world's own thing done, for the room's research counts (worker/stats.ts):
 * an artwork opened, a card read. Only counted, by how many people and how
 * often; nothing about who. Sent only where the room keeps counts.
 */
import { trophyEvent } from "../trophies/trophies";

let send: ((key: string, label?: string, core?: boolean) => void) | null = null;
const lastSent = new Map<string, number>();

/** App connects this to the room socket while joined (null when not). */
export function connectTrack(next: ((key: string, label?: string, core?: boolean) => void) | null) {
  send = next;
}

/** `track("piece.court-3", "Our board")`: letters, digits, and . _ - only
 *  in the key, as the room checks; anything else becomes a dash. `label` is
 *  what it's called, as people see it (the dashboard shows it instead of the
 *  key). Repeats within 3 s count once. */
export function track(key: string, label?: string) {
  // Trophies hear of it first, analytics on or off (nothing leaves the device for those).
  trophyEvent(key);
  if (!send) return;
  const clean = key.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[^a-z0-9]+/, "").slice(0, 48);
  if (!clean) return;
  const now = Date.now();
  if (now - (lastSent.get(clean) ?? 0) < 3000) return;
  lastSent.set(clean, now);
  send(clean, label ? label.slice(0, 60) : undefined);
}

/**
 * One of Seiza's own things done that only this device sees (a sorbetes
 * bought, the stars looked up at, a constellation read), for the room's
 * counts as the rest of its own are (worker/room.ts keeps a list of these;
 * anything else is dropped). Repeats within 3 s count once.
 */
export function trackCore(key: "had.sorbetes" | "stars.look" | `star.${string}`) {
  if (!send) return;
  const now = Date.now();
  if (now - (lastSent.get(key) ?? 0) < 3000) return;
  lastSent.set(key, now);
  send(key, undefined, true);
}
