import { describe, expect, it } from "vitest";
import { boardTurn, Combo, SKATE_TRICK_SECONDS, trickForKey } from "./skeitza";

const run = (c: Combo, seconds: number, airborne: boolean, manual = false) => {
  let last: ReturnType<Combo["step"]>["result"] = null;
  for (let t = 0; t < seconds; t += 0.05) {
    const r = c.step(0.05, airborne, manual);
    if (r.result) last = r.result;
  }
  return last;
};

describe("Skeitza", () => {
  it("maps J, K, L (and Shift) to the flips, grabs, and spins", () => {
    expect(trickForKey("KeyJ", false)).toBe("kickflip");
    expect(trickForKey("KeyJ", true)).toBe("heelflip");
    expect(trickForKey("KeyK", false)).toBe("indy");
    expect(trickForKey("KeyL", true)).toBe("shove540");
    expect(trickForKey("KeyW", false)).toBeNull();
  });

  it("counts a landed trick once you've rolled on a moment", () => {
    const c = new Combo();
    expect(c.ask("kickflip", true)).toBe("kickflip");
    expect(run(c, SKATE_TRICK_SECONDS + 0.1, true)).toBeNull();
    expect(run(c, 1, false)).toEqual({ kind: "landed", score: 100, best: true });
    expect(c.best).toBe(100);
  });

  it("only does tricks in the air", () => {
    const c = new Combo();
    expect(c.ask("indy", false)).toBeNull();
    expect(run(c, 1, false)).toBeNull();
  });

  it("queues tricks asked for mid-trick, and multiplies by how many different ones", () => {
    const c = new Combo();
    c.ask("kickflip", true);
    c.ask("indy", true);
    c.ask("indy", true);
    run(c, SKATE_TRICK_SECONDS * 3 + 0.2, true);
    expect(c.tricks).toEqual(["kickflip", "indy", "indy"]);
    const result = run(c, 1, false);
    // (100 + 150 + 150) × 2 different tricks.
    expect(result).toEqual({ kind: "landed", score: 800, best: true });
  });

  it("bails when you land mid-trick, and the combo is gone", () => {
    const c = new Combo();
    c.ask("kickflip", true);
    run(c, SKATE_TRICK_SECONDS + 0.05, true);
    c.ask("shove", true);
    run(c, 0.1, true);
    expect(run(c, 0.05, false)).toEqual({ kind: "bail" });
    expect(c.tricks).toEqual([]);
  });

  it("keeps a combo going through a manual, which adds to the multiplier", () => {
    const c = new Combo();
    c.ask("kickflip", true);
    run(c, SKATE_TRICK_SECONDS + 0.1, true);
    expect(run(c, 2, false, true)).toBeNull();
    c.ask("indy", true);
    run(c, SKATE_TRICK_SECONDS + 0.1, true);
    const result = run(c, 1, false);
    expect(result?.kind).toBe("landed");
    // 100 + 150 + 2 s of manual (120), × (2 tricks + 1 manual).
    if (result?.kind === "landed") expect(result.score).toBe((100 + 150 + 120) * 3);
  });

  it("turns the board the right way for each trick", () => {
    expect(boardTurn("kickflip", 1).roll).toBeCloseTo(Math.PI * 2);
    expect(boardTurn("heelflip", 1).roll).toBeCloseTo(-Math.PI * 2);
    expect(boardTurn("shove540", 1).yaw).toBeCloseTo(Math.PI * 3);
    expect(boardTurn("indy", 0.5)).toEqual({ roll: 0, yaw: 0 });
  });
});
