import { describe, expect, it } from "vitest";
import { FISH } from "../scene/beach/fish";
import { mergeHistory, TROPHIES, type History, type TrophyState } from "./trophies";

const empty = (): TrophyState => ({ earned: {}, progress: {}, latest: null, open: false, restored: 0 });
const none: History = { fish: {}, rides: [], seizaBest: 0, skateBest: 0, fantasy: {} };

describe("trophies from before they existed", () => {
  it("credits a full fish log: every fish, the marlin, the slipper", () => {
    const fish: History["fish"] = {};
    for (const f of FISH) fish[f.id] = { count: 8, best: f.size[1] };
    const s = mergeHistory(empty(), { ...none, fish }, 1);
    for (const id of ["first-catch", "all-fish", "hundred", "marlin", "tsinelas", "big-fish"]) expect(s.earned[id], id).toBe(1);
    expect(s.restored).toBeGreaterThanOrEqual(6);
    expect(s.earned["got-away"]).toBeUndefined();
  });

  it("keeps partial progress, and never counts twice", () => {
    const fish = { galunggong: { count: 3, best: 20 }, bangus: { count: 2, best: 30 } };
    const once = mergeHistory(empty(), { ...none, fish });
    expect(once.progress.hundred).toBe(5);
    expect(once.progress["all-fish"]).toEqual(["galunggong", "bangus"]);
    const twice = mergeHistory(once, { ...none, fish });
    expect(twice).toBe(once);
  });

  it("takes the larger count when the trophy already counted more", () => {
    const s = { ...empty(), progress: { hundred: 40 } };
    expect(mergeHistory(s, { ...none, fish: { galunggong: { count: 3, best: 20 } } }).progress.hundred).toBe(40);
  });

  it("credits rides and seiza", () => {
    const rides = [
      { vehicle: "moped", distance: 3200, world: "seiza" },
      { vehicle: "rover", distance: 400, world: "moon" },
    ];
    const s = mergeHistory(empty(), { ...none, rides, seizaBest: 200, skateBest: 12 }, 1);
    for (const id of ["first-ride", "moped", "rover", "long-ride", "seiza-first", "seiza-doze", "seiza-numb", "seiza-agony"]) expect(s.earned[id], id).toBe(1);
    expect(s.progress["all-rides"]).toEqual(["moped", "rover", "skateboard"]);
    expect(s.progress.everything).toContain("moped");
  });

  it("leaves a new visitor alone", () => {
    const s = empty();
    expect(mergeHistory(s, none).restored).toBe(0);
    expect(TROPHIES[TROPHIES.length - 1].id).toBe("everything");
  });
});
