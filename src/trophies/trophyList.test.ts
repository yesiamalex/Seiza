import { describe, expect, it } from "vitest";
import { MOTIFS } from "./TrophyArt";
import { GROUP_LABELS, historyProgress, mergeHistory, placeOf, TROPHIES, trophies, trophyEvent, type History, type TrophyState } from "./trophies";

const none: History = { fish: {}, rides: [], seizaBest: 0, skateBest: 0, fantasy: {} };
const empty = (): TrophyState => ({ earned: {}, progress: {}, latest: null, open: false, restored: 0 });

describe("the trophy list", () => {
  it("has a picture, a group and a unique id for every trophy, in both languages", () => {
    const ids = new Set<string>();
    for (const t of TROPHIES) {
      expect(MOTIFS[t.motif], `${t.id}'s motif ${t.motif}`).toBeTypeOf("function");
      expect(GROUP_LABELS[t.group], t.id).toBeDefined();
      expect(ids.has(t.id), `duplicate ${t.id}`).toBe(false);
      ids.add(t.id);
      for (const pair of [t.name, t.how, t.quip]) expect(pair.every((x) => x.length > 0), t.id).toBe(true);
    }
    expect(TROPHIES.length).toBeGreaterThan(100);
    for (const group of Object.keys(GROUP_LABELS)) expect(TROPHIES.some((t) => t.group === group), group).toBe(true);
  });

  it("tells a seat's place from the numbers that tell its row apart", () => {
    expect(placeOf("summit-bench-2-l")).toBe("summit-bench");
    expect(placeOf("beach-lounger--3.5-1")).toBe("beach-lounger");
    expect(placeOf("makiling-lift-4-1")).toBe("makiling-lift");
    expect(placeOf("seishore-nishi-kissa-stool-3")).toBe("seishore-nishi-kissa-stool");
  });

  it("credits a fantasy record and a skateboard best kept from before", () => {
    const fantasy = { katana: { k: 6, d: 2, a: 1, combo: 12 }, bow: { k: 5, d: 0, a: 0, combo: 3 } };
    const p = historyProgress({ ...none, fantasy, skateBest: 1200 });
    expect(p["first-ko"]).toBe(true);
    expect(p["ko-10"]).toBe(11);
    expect(p["all-weapons"]).toEqual(["katana", "bow"]);
    expect(p["combo-10"]).toBe(true);
    expect(p["skate-1000"]).toBe(true);
    const s = mergeHistory(empty(), { ...none, fantasy }, 1);
    expect(s.earned["ko-10"]).toBe(1);
  });

  it("stays cheap: a burst of events that change nothing costs next to nothing and writes nothing", () => {
    const before = trophies.get();
    const t0 = performance.now();
    for (let i = 0; i < 2000; i++) trophyEvent("nothing.at.all", { id: "x", n: i });
    const each = (performance.now() - t0) / 2000;
    expect(trophies.get()).toBe(before);
    // Well under a twentieth of a millisecond each, even on a slow test machine.
    expect(each).toBeLessThan(0.05);
  });
});
