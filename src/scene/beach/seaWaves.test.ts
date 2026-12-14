import { describe, expect, it } from "vitest";
import { boatOnWaves, sea, seaRise } from "./seaWaves";
import { coastX, SHORE } from "../layout";

describe("the sea's waves, for what floats", () => {
  it("rises and falls out on the water, within the waves' own reach, and calms on the sand", () => {
    const z = 0;
    const out = coastX(z) + SHORE.toWater + 30;
    const heights = Array.from({ length: 200 }, (_, i) => seaRise(out, z, i * 0.1, 0.12));
    const top = Math.max(...heights);
    const bottom = Math.min(...heights);
    expect(top - bottom).toBeGreaterThan(0.05);
    // At most the three sines' amplitudes (and no swell this far out).
    expect(Math.abs(top)).toBeLessThanOrEqual(0.12 + 1e-6);
    // Rough weather, bigger.
    const rough = Array.from({ length: 200 }, (_, i) => seaRise(out, z, i * 0.1, 0.45));
    expect(Math.max(...rough) - Math.min(...rough)).toBeGreaterThan(top - bottom);
    // Up the sand, only the swash's rise and fall.
    const sand = Array.from({ length: 100 }, (_, i) => Math.abs(seaRise(coastX(z) + 2, z, i * 0.3, 0.45)));
    expect(Math.max(...sand)).toBeLessThanOrEqual(0.056);
  });
});

describe("a bangka on the waves", () => {
  it("lifts its bow on water rising ahead, its right side on water rising right, steadied", () => {
    const z = 0;
    const x = coastX(z) + SHORE.toWater + 30;
    let pitched = 0;
    let rolled = 0;
    let checked = 0;
    for (let i = 0; i < 160; i++) {
      sea.time = i * 0.13;
      // Bow to +x; its middle 1.2 m ahead, 2.2 m to either end, 0.7 m to either side (right is +z).
      const along = seaRise(x + 3.4, z) - seaRise(x - 1, z);
      const across = seaRise(x + 1.2, z + 0.7) - seaRise(x + 1.2, z - 0.7);
      if (Math.abs(along) < 0.002 || Math.abs(across) < 0.002) continue;
      checked++;
      const { pitch, roll } = boatOnWaves(x, z, 1, 0);
      if (Math.sign(pitch) === Math.sign(along)) pitched++;
      // Right side up, and less than the water's own slope (the outriggers).
      if (Math.sign(roll) === Math.sign(across) && Math.abs(roll) < Math.abs(Math.atan2(across, 1.4))) rolled++;
    }
    expect(checked).toBeGreaterThan(20);
    expect(pitched).toBe(checked);
    expect(rolled).toBe(checked);
  });
});
