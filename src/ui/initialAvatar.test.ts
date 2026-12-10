import { describe, expect, it } from "vitest";
import { HAIR_STYLES, SKIN_TONES, TOP_STYLES, sanitizeAvatarSpec, type AvatarSpec } from "../avatar/designer/avatarSpec";
import type { WorldConfig } from "../config/worldConfig";
import { initialAvatarChoice } from "./AvatarChooser";

/** A small seeded generator, so the test is the same every run. */
function seeded(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
}

describe("initialAvatarChoice", () => {
  const world = { defaultAvatarUrl: "" } as WorldConfig;
  it("draws every part of a first visit's look on its own", () => {
    const random = seeded(7);
    const specs = Array.from({ length: 200 }, () => {
      const choice = initialAvatarChoice(world, random);
      if (choice.kind !== "designer") throw new Error("expected a designed look");
      return choice.spec as AvatarSpec;
    });
    for (const spec of specs) expect(sanitizeAvatarSpec(spec)).toEqual(spec);
    // Not a handful of fixed looks: the parts vary independently.
    expect(new Set(specs.map((s) => JSON.stringify(s))).size).toBe(specs.length);
    expect(new Set(specs.map((s) => s.skin)).size).toBe(SKIN_TONES.length);
    expect(new Set(specs.map((s) => s.hairStyle)).size).toBe(HAIR_STYLES.length);
    expect(new Set(specs.map((s) => s.top)).size).toBe(TOP_STYLES.length);
    expect(initialAvatarChoice(world, () => 0.999999).kind).toBe("designer");
  });
  it("keeps a deployment's own named default", () => {
    expect(initialAvatarChoice({ defaultAvatarUrl: "/a.vrm" } as WorldConfig)).toEqual({ kind: "preset", url: "/a.vrm" });
  });
});
