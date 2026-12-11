/**
 * Your name and avatar, shared by every Seiza world on this device.
 *
 * Each world is its own site (moon.seiza.cc, seisugbo.seiza.cc, …), and a
 * browser keeps each site's storage apart, so a profile remembered in one
 * world was a stranger in the next. A cookie can be set for the domain
 * they all sit under, and then every one of them reads it: one small
 * cookie with your name and which avatar (a preset, a designed one's
 * recipe, or an upload's address, since uploads are kept in a store every
 * world shares). The uploaded file itself stays in each world's own
 * storage (profileStore.ts). It never leaves the device except as a cookie
 * to Seiza's own servers, which don't read it.
 *
 * On a host with no parent to share (localhost, an address), it's this
 * site's alone. Fails soft: no cookies, nothing shared.
 */

const NAME = "seiza_profile";
/** Kept well under the 4 KB a browser allows a cookie. */
const MAX_LENGTH = 3000;
const YEAR = 60 * 60 * 24 * 365;

/**
 * The domain the cookie is set for, or null for this host alone. A world
 * at moon.seiza.cc shares with seiza.cc and all its subdomains; one on
 * Cloudflare's workers.dev (name.account.workers.dev) with account.workers.dev,
 * since workers.dev itself is a public suffix no cookie may be set for.
 */
export function cookieDomain(host: string): string | null {
  const h = host.toLowerCase().replace(/\.$/, "");
  if (!h || h === "localhost" || /^[\d.]+$/.test(h) || h.includes(":")) return null;
  const labels = h.split(".");
  const keep = h.endsWith(".workers.dev") || h.endsWith(".pages.dev") ? 3 : 2;
  if (labels.length < keep) return null;
  return labels.slice(-keep).join(".");
}

function encode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decode(text: string): string {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

function attributes(maxAge: number): string {
  const domain = typeof location === "undefined" ? null : cookieDomain(location.hostname);
  const secure = typeof location !== "undefined" && location.protocol === "https:";
  return `; Path=/; Max-Age=${maxAge}; SameSite=Lax${domain ? `; Domain=${domain}` : ""}${secure ? "; Secure" : ""}`;
}

/** Any cookie this domain's worlds share (trophies.ts keeps one too): its
 *  raw value, or null. */
export function readSharedCookie(name: string): string | null {
  try {
    if (typeof document === "undefined") return null;
    const entry = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
    return entry ? entry.slice(name.length + 1) : null;
  } catch {
    return null;
  }
}

/** Sets one for every world under the same domain, for a year. The value
 *  must already be cookie-safe (no spaces, commas, semicolons or quotes). */
export function writeSharedCookie(name: string, value: string): void {
  try {
    if (typeof document === "undefined") return;
    document.cookie = `${name}=${value}${attributes(YEAR)}`;
  } catch {
    // Cookies blocked: each world keeps its own.
  }
}

/** The shared profile, as stored (profileStore sanitizes it), or null. */
export function readSharedProfile(): unknown {
  try {
    if (typeof document === "undefined") return null;
    const entry = document.cookie.split("; ").find((c) => c.startsWith(`${NAME}=`));
    if (!entry) return null;
    return JSON.parse(decode(entry.slice(NAME.length + 1)));
  } catch {
    return null;
  }
}

/** Shares a profile with every world. Too big to share (an unusually long
 *  designed avatar), it's shared without the avatar. */
export function writeSharedProfile(profile: { displayName: string; avatar: unknown; savedAt: number }): void {
  try {
    if (typeof document === "undefined") return;
    let value = encode(JSON.stringify({ version: 1, ...profile }));
    if (value.length > MAX_LENGTH) value = encode(JSON.stringify({ version: 1, ...profile, avatar: { kind: "default" } }));
    document.cookie = `${NAME}=${value}${attributes(YEAR)}`;
  } catch {
    // Cookies blocked: each world remembers its own.
  }
}

export function clearSharedProfile(): void {
  try {
    if (typeof document === "undefined") return;
    document.cookie = `${NAME}=${attributes(0)}`;
  } catch {
    // Nothing to clear.
  }
}
