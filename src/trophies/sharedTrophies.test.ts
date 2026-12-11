import { describe, expect, it } from "vitest";
import { decodeShared, encodeShared, MAX_SHARED, mergeShared } from "./sharedTrophies";
import { mergeOthers, TROPHIES, type TrophyState } from "./trophies";

const DAY = 86_400_000;
const empty = (): TrophyState => ({ earned: {}, progress: {}, latest: null, open: false, restored: 0 });

describe("trophies shared between worlds", () => {
  it("round-trips earned days, counts and sets, odd characters and all", () => {
    const s = { earned: { "first-catch": 20_400 * DAY + 5000, moped: 20_401 * DAY }, progress: { hundred: 12, bibliophile: ["The Café at the Top of the Hill", "Tides!~*"], "all-fish": [] as string[] } };
    const text = encodeShared(s);
    expect(text).not.toMatch(/[\s,;"\\]/);
    const back = decodeShared(text)!;
    expect(back.earned).toEqual({ "first-catch": 20_400 * DAY, moped: 20_401 * DAY });
    expect(back.progress).toEqual({ hundred: 12, bibliophile: ["The Café at the Top of the Hill", "Tides!~*"] });
  });

  it("stays small: everything earned fits, and only progress is dropped past the limit", () => {
    const earned = Object.fromEntries(TROPHIES.map((t) => [t.id, 20_400 * DAY]));
    expect(encodeShared({ earned, progress: {} }).length).toBeLessThan(1300);
    const big = encodeShared({ earned: { moped: DAY }, progress: { x: Array.from({ length: 400 }, (_, i) => `item-${i}`) } });
    expect(big.length).toBeLessThanOrEqual(MAX_SHARED);
    expect(decodeShared(big)!.earned.moped).toBe(DAY);
  });

  it("merges without losing anything: either's earned, the larger count, both sets", () => {
    const local = { earned: { moped: 20_405 * DAY + 123 }, progress: { hundred: 3, jam: ["kit"], drinkbar: 4 } };
    const remote = { earned: { moped: 20_405 * DAY, rover: 20_406 * DAY }, progress: { hundred: 9, jam: ["keys", "kit"], drinkbar: 1 } };
    const m = mergeShared(local, remote);
    expect(m.earned).toEqual({ moped: 20_405 * DAY + 123, rover: 20_406 * DAY });
    expect(m.progress).toEqual({ hundred: 9, jam: ["kit", "keys"], drinkbar: 4 });
    expect(mergeShared(local, { earned: { moped: 20_300 * DAY }, progress: {} }).earned.moped).toBe(20_300 * DAY);
  });

  it("still reads the first version's cookie, one date per trophy", () => {
    expect(decodeShared("e!moped~g1q!first-catch~g1r|p!hundred~3")).toEqual({ earned: { moped: parseInt("g1q", 36) * DAY, "first-catch": parseInt("g1r", 36) * DAY }, progress: { hundred: 3 } });
  });

  it("ignores a cookie that isn't ours, and changes nothing when there's nothing new", () => {
    const s = { ...empty(), earned: { moped: 5 * DAY }, progress: { everything: ["moped"] } };
    expect(mergeOthers(s, null)).toBe(s);
    expect(mergeOthers(s, "garbage")).toBe(s);
    expect(mergeOthers(s, encodeShared(s))).toBe(s);
    const more = mergeOthers(s, encodeShared({ earned: { rover: 6 * DAY }, progress: {} }));
    expect(Object.keys(more.earned).sort()).toEqual(["moped", "rover"]);
    expect(more.progress.everything).toEqual(expect.arrayContaining(["moped", "rover"]));
  });
});

describe("Seishore's trophies", () => {
  const rule = (id: string) => TROPHIES.find((t) => t.id === id)!.rule;
  it("hear the shops, the band, the books and the music shop", () => {
    expect(rule("request")({ key: "seilter.request.comet" })).toBe(true);
    expect(rule("setlist")({ key: "seilter.request.comet" })).toBe("comet");
    expect(rule("drink-ticket")({ key: "buy.seilter.beer" })).toBe(true);
    expect(rule("drinkbar")({ key: "drinkbar.refill" })).toBe("+");
    expect(rule("konbini")({ key: "buy.konbini.shake" })).toBe(true);
    expect(rule("all-shops")({ key: "buy.famiresu.drinkbar" })).toBe("famiresu");
    expect(rule("bibliophile")({ key: "book.Tides" })).toBe("Tides");
    expect(rule("jam")({ key: "try.violin" })).toBe("violin");
    expect(rule("livehouse")({ key: "seilter.request.comet" })).toBeNull();
  });
});
