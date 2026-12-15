import { describe, expect, it } from "vitest";
import { CORE_TRACK } from "../worker/coreTrack";
import { CONSTELLATIONS } from "../src/sky/constellations";

describe("Seiza's own counts from a device", () => {
  it("takes its short list, every constellation's read among them, and nothing else", () => {
    for (const key of ["had.sorbetes", "stars.look", ...CONSTELLATIONS.map((c) => `star.${c.id}`)]) expect(CORE_TRACK.test(key)).toBe(true);
    for (const key of ["had.beer", "stars.looked", "star.", "star.Orion", "mic", "world.x", "fw.peony", "caught.tamban", "star.orion.extra"]) expect(CORE_TRACK.test(key)).toBe(false);
  });
});
