/**
 * Trophies, shared by every Seiza world on this device, the way your name
 * and avatar are (src/profile/sharedProfile.ts): one small cookie for the
 * domain they all sit under. Each world keeps its own copy too
 * (localStorage, trophies.ts) and merges this one in when it loads and
 * whenever its tab comes back into view, so a fish caught in Seiza counts
 * in Seishore's trophy page, and the Moon's rover in everyone's.
 *
 * Kept small, since a cookie goes along with every request to those sites:
 * no JSON, no base64. Each earned trophy is its id and the day it was
 * earned (base 36); each one under way, its id and a count or the set so
 * far. "everything" is left out: it's worked out from the rest.
 *
 *   e!first-catch~k3f!moped~k3g|p!hundred~12!all-fish~*sardinas*galunggong
 */

/** Days since 1970, in base 36: four characters for a long while yet. */
const DAY = 86_400_000;

/** Anything in an id or a set's item that isn't one of the cookie-safe
 *  letters, or is one of the separators below, as %XX. */
function esc(text: string): string {
  return encodeURIComponent(text).replace(/[!~*'()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}
function unesc(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export interface SharedTrophies {
  earned: Record<string, number>;
  progress: Record<string, number | string[]>;
}

/** The longest the cookie may be: browsers allow 4 KB a cookie, and the
 *  profile's is kept under 3 KB. Past this, what's under way is left out
 *  (it fills back in as you play); what's earned always goes. */
export const MAX_SHARED = 2500;

export function encodeShared(s: SharedTrophies, skip: (id: string) => boolean = () => false): string {
  const earned = Object.entries(s.earned)
    .filter(([id]) => !skip(id))
    .map(([id, at]) => `${esc(id)}~${Math.floor(at / DAY).toString(36)}`);
  const progress = Object.entries(s.progress)
    .filter(([id, v]) => !skip(id) && !s.earned[id] && (Array.isArray(v) ? v.length > 0 : v > 0))
    .map(([id, v]) => `${esc(id)}~${Array.isArray(v) ? v.map((x) => `*${esc(x)}`).join("") : Math.floor(v)}`);
  const full = `e!${earned.join("!")}|p!${progress.join("!")}`;
  return full.length <= MAX_SHARED ? full : `e!${earned.join("!")}|p!`;
}

export function decodeShared(text: string | null): SharedTrophies | null {
  if (!text) return null;
  const [e, p] = text.split("|");
  if (!e?.startsWith("e!") || !p?.startsWith("p!")) return null;
  const earned: Record<string, number> = {};
  for (const item of e.slice(2).split("!")) {
    const [id, day] = item.split("~");
    const n = parseInt(day ?? "", 36);
    if (id && Number.isFinite(n) && n > 0) earned[unesc(id)] = n * DAY;
  }
  const progress: Record<string, number | string[]> = {};
  for (const item of p.slice(2).split("!")) {
    const [id, value] = item.split("~");
    if (!id || !value) continue;
    if (value.startsWith("*")) progress[unesc(id)] = value.slice(1).split("*").filter(Boolean).map(unesc);
    else if (/^\d+$/.test(value)) progress[unesc(id)] = Number(value);
  }
  return { earned, progress };
}

/** Two records of the same person's trophies, as one: earned in either is
 *  earned (on the earlier day, keeping the exact time where it's the same
 *  day), a count takes the larger, a set takes both. Nothing is ever lost. */
export function mergeShared(local: SharedTrophies, remote: SharedTrophies): SharedTrophies {
  const earned = { ...local.earned };
  for (const [id, at] of Object.entries(remote.earned)) {
    const mine = earned[id];
    if (mine === undefined || Math.floor(at / DAY) < Math.floor(mine / DAY)) earned[id] = at;
  }
  const progress: Record<string, number | string[]> = {};
  for (const id of new Set([...Object.keys(local.progress), ...Object.keys(remote.progress)])) {
    if (earned[id]) continue;
    const a = local.progress[id];
    const b = remote.progress[id];
    if (Array.isArray(a) || Array.isArray(b)) {
      progress[id] = [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];
    } else progress[id] = Math.max(typeof a === "number" ? a : 0, typeof b === "number" ? b : 0);
  }
  return { earned, progress };
}
