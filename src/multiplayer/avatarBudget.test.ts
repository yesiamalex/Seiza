import { describe, expect, it } from "vitest";
import { createAvatarBudget } from "./avatarBudget";

const crowd = (n: number, heavy = true) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, distance: i + 1, heavy }));

describe("the avatar model budget", () => {
  it("loads everyone when there's room", () => {
    const b = createAvatarBudget();
    expect(b.update(crowd(5), 16, 0).size).toBe(5);
  });

  it("loads only the nearest heavy models past the budget", () => {
    const b = createAvatarBudget();
    const full = b.update(crowd(30), 16, 0);
    expect(full.size).toBe(16);
    expect(full.has("p0")).toBe(true);
    expect(full.has("p29")).toBe(false);
  });

  it("never counts designer avatars, which are light", () => {
    const b = createAvatarBudget();
    const full = b.update([...crowd(20), ...crowd(10, false).map((c) => ({ ...c, id: `d${c.id}` }))], 16, 0);
    expect(full.size).toBe(26);
  });

  it("keeps a loaded model a little past the budget, and lets it go only after a while out", () => {
    const b = createAvatarBudget();
    b.update(crowd(16), 16, 0);
    // p15 drops to rank 17 (within the slack): kept.
    const closer = [{ id: "n1", distance: 0.1, heavy: true }, { id: "n2", distance: 0.2, heavy: true }, ...crowd(16)];
    expect(b.update(closer, 16, 1000).has("p15")).toBe(true);
    // Far past the budget: kept for a while, then let go.
    const many = [...Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, distance: 0.01 * (i + 1), heavy: true })), ...crowd(16)];
    expect(b.update(many, 16, 2000).has("p15")).toBe(true);
    expect(b.update(many, 16, 40_000).has("p15")).toBe(false);
  });
});
