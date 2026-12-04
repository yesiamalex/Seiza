// home.seiza.cc's own small Worker. The page and its files are still served
// straight from storage, free; this wakes only for /api/… (and an address
// that isn't a file, which gets the page). Plain counts of visits to this
// page, nothing more: each visit counts once, by the country it comes from
// (Cloudflare's two letters), the site it came from (its host name only),
// phone or computer, and the hour; and each world opened from the page.
// No tokens, no ids, nothing that tells one visitor from another. A browser
// asking not to be tracked (Do Not Track, or Global Privacy Control) sends
// `quiet`: a visit by its country, the hour, and phone or computer, but not
// the site it came from, and it sends no worlds opened.
//
// - POST /api/hit: a visit, or a world opened from the page. A visit's
//   answer is every visit so far, by country, for the page to show: one
//   request per visit, and one write.
// - GET /api/visitors: the same, without counting (for a browser that asked
//   not to be tracked).
// - GET /api/stats: the days, only with the SEIZA_STATS_TOKEN (the same
//   secret every world has), for admin.seiza.cc. Three years are kept.

const KEEP_DAYS = 3 * 365;
const MAX_KEYS = 300;

const manilaDay = (now = Date.now()) => new Date(now + 8 * 3600_000).toISOString().slice(0, 10);
const manilaHour = (now = Date.now()) => new Date(now + 8 * 3600_000).getUTCHours();
const fresh = (day) => ({ day, visits: 0, hours: new Array(24).fill(0), countries: {}, referrers: {}, devices: {}, go: {} });
const json = (body) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const stub = () => env.HOME_STATS.get(env.HOME_STATS.idFromName("home"));
    if (url.pathname === "/api/hit" && request.method === "POST") {
      const body = (await request.text()).slice(0, 300);
      const country = request.cf?.country ?? request.headers.get("cf-ipcountry") ?? "XX";
      const answer = await stub().fetch("https://home/hit", { method: "POST", body: JSON.stringify({ body, country }) });
      return new Response(answer.body, { status: answer.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
    }
    if (url.pathname === "/api/stats" && request.method === "GET") {
      const token = (env.SEIZA_STATS_TOKEN ?? "").trim();
      const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
      const headers = { "x-seiza-stats": "home", "cache-control": "no-store" };
      if (token.length < 12) return new Response("Not counting here", { status: 404, headers });
      if (!sameSecret(given, token)) return new Response("Not your token", { status: 401, headers });
      const days = Math.max(1, Math.min(KEEP_DAYS, Math.floor(Number(url.searchParams.get("days")) || 30)));
      const counts = await stub().fetch(`https://home/stats?days=${days}`);
      return new Response(counts.body, { headers: { ...headers, "content-type": "application/json" } });
    }
    if (url.pathname === "/api/visitors" && request.method === "GET") {
      const answer = await stub().fetch("https://home/visitors");
      return new Response(answer.body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } });
    }
    if (url.pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
    // Any other address that isn't a file: the page.
    return env.ASSETS.fetch(new Request(new URL("/", url), request));
  },
};

/** A constant-time comparison, so the token can't be guessed by timing. */
function sameSecret(a, b) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Adds one to `map[key]`, unless the map is full of other keys already. */
function bump(map, key) {
  if (!(key in map) && Object.keys(map).length >= MAX_KEYS) key = "other";
  map[key] = (map[key] ?? 0) + 1;
}

export class HomeStats {
  constructor(ctx) {
    this.storage = ctx.storage;
    // Today and the all-time countries are kept as one value, so a visit is
    // one write. (Before, they were two: read once, then folded in.)
    this.ready = ctx.blockConcurrencyWhile(async () => {
      const kept = (await this.storage.get("now")) ?? { today: await this.storage.get("today"), total: await this.storage.get("total") };
      this.today = kept.today ?? fresh(manilaDay());
      this.total = kept.total ?? {};
    });
  }

  async fetch(request) {
    await this.ready;
    const url = new URL(request.url);
    if (url.pathname === "/hit") return this.hit(await request.json());
    if (url.pathname === "/stats") return json(await this.read(Number(url.searchParams.get("days")) || 30));
    if (url.pathname === "/visitors") return json(this.visitors());
    return new Response("Not found", { status: 404 });
  }

  /** Every visit so far, by country, most first. */
  visitors() {
    const countries = Object.entries(this.total).sort((a, b) => b[1] - a[1]);
    return { total: countries.reduce((sum, [, n]) => sum + n, 0), countries };
  }

  /** A visit to the page (answered with visitors()), or a world opened from it. */
  async hit({ body, country }) {
    let hit;
    try {
      hit = JSON.parse(body);
    } catch {
      return new Response(null, { status: 400 });
    }
    await this.roll();
    const t = this.today;
    if (typeof hit.go === "string") {
      if (!/^[a-z0-9-]{1,24}$/.test(hit.go)) return new Response(null, { status: 400 });
      bump(t.go, hit.go);
    } else {
      const cc = /^[A-Z0-9]{2}$/.test(country) ? country : "XX";
      t.visits++;
      t.hours[manilaHour()]++;
      bump(t.countries, cc);
      bump(this.total, cc);
      bump(t.devices, hit.m ? "phone" : "computer");
      // A browser that asked not to be tracked: not where it came from.
      if (hit.quiet === true) {
        t.quiet = (t.quiet ?? 0) + 1;
        await this.storage.put("now", { today: t, total: this.total });
        return json(this.visitors());
      }
      const ref = typeof hit.ref === "string" ? hit.ref.toLowerCase().slice(0, 60) : "";
      bump(t.referrers, /^[a-z0-9.-]+$/.test(ref) ? ref : "direct");
    }
    await this.storage.put("now", { today: t, total: this.total });
    return typeof hit.go === "string" ? new Response(null, { status: 204 }) : json(this.visitors());
  }

  /** A new day in Manila: yesterday kept, the oldest dropped. */
  async roll() {
    const day = manilaDay();
    if (day === this.today.day) return;
    await this.storage.put(`day:${this.today.day}`, this.today);
    this.today = fresh(day);
    await this.storage.delete(["today", "total"]);
    const old = await this.storage.list({ prefix: "day:", end: `day:${manilaDay(Date.now() - KEEP_DAYS * 86400_000)}` });
    if (old.size) await this.storage.delete([...old.keys()]);
  }

  async read(days) {
    await this.roll();
    const want = Math.max(1, Math.min(KEEP_DAYS, Math.floor(days)));
    const kept = await this.storage.list({ prefix: "day:", start: `day:${manilaDay(Date.now() - (want - 1) * 86400_000)}` });
    return [...kept.values(), this.today];
  }
}
