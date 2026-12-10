import { describe, expect, it } from "vitest";
import { AVATAR_DESIGN_PRESETS, DEFAULT_AVATAR_SPEC } from "../avatar/designer/avatarSpec";
import type { WorldConfig } from "../config/worldConfig";
import { initialAvatarChoice } from "./AvatarChooser";

describe("initialAvatarChoice", () => {
  const world = { defaultAvatarUrl: "" } as WorldConfig;
  it("spreads first visits over every built-in look, not one", () => {
    const looks = [DEFAULT_AVATAR_SPEC, ...AVATAR_DESIGN_PRESETS.map((p) => p.spec)];
    const seen = looks.map((_, i) => initialAvatarChoice(world, () => (i + 0.5) / looks.length));
    expect(seen).toEqual(looks.map((spec) => ({ kind: "designer", spec })));
    expect(initialAvatarChoice(world, () => 0.999999)).toEqual({ kind: "designer", spec: looks[looks.length - 1] });
  });
  it("keeps a deployment's own named default", () => {
    expect(initialAvatarChoice({ defaultAvatarUrl: "/a.vrm" } as WorldConfig)).toEqual({ kind: "preset", url: "/a.vrm" });
  });
});
