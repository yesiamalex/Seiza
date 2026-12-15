import { describe, expect, it } from "vitest";
import { CONSTELLATIONS, equatorial, skyTurn, type SkyStar } from "./constellations";

const DEG = Math.PI / 180;
/** Where a star is in the world (east +x, up +y, north -z) at a sidereal angle and latitude. */
const world = (star: SkyStar, siderealHours: number, latDeg: number) => equatorial(star).applyMatrix3(skyTurn(siderealHours * 15 * DEG, latDeg * DEG));

describe("the sky's turn", () => {
  it("puts a star on the meridian at the site's latitude straight overhead", () => {
    const v = world({ ra: 5.5, dec: 14.6, mag: 1 }, 5.5, 14.6);
    expect(v.y).toBeCloseTo(1, 6);
  });

  it("holds Polaris due north, as high as the site is far north", () => {
    for (const lat of [10.31, 14.6, 35.31]) {
      const v = world({ ra: 2.53, dec: 89.264, mag: 2 }, 7.3, lat);
      expect(Math.asin(v.y) / DEG).toBeCloseTo(lat, 0);
      expect(v.z).toBeLessThan(0);
      expect(Math.abs(v.x)).toBeLessThan(0.02);
    }
  });

  it("raises a star on the equator due east six hours before it crosses the meridian", () => {
    const v = world({ ra: 12, dec: 0, mag: 1 }, 6, 14.6);
    expect(v.y).toBeCloseTo(0, 6);
    expect(v.x).toBeCloseTo(1, 6);
  });

  it("keeps every star a unit direction, every figure's lines on its own stars", () => {
    const m = skyTurn(1.234, 14.6 * DEG);
    for (const c of CONSTELLATIONS) {
      for (const st of c.stars) expect(equatorial(st).applyMatrix3(m).length()).toBeCloseTo(1, 6);
      for (const [a, b] of c.lines) {
        expect(c.stars[a]).toBeDefined();
        expect(c.stars[b]).toBeDefined();
      }
      expect(c.name[0] && c.name[1] && c.about[0] && c.about[1]).toBeTruthy();
    }
    expect(new Set(CONSTELLATIONS.map((c) => c.id)).size).toBe(CONSTELLATIONS.length);
  });

  it("stands Orion upright in the south as it crosses the meridian, Betelgeuse over Rigel", () => {
    // Orion on the meridian (sidereal 5.6 h) from Manila: Betelgeuse higher than Rigel.
    const orion = CONSTELLATIONS.find((c) => c.id === "orion")!;
    const betel = world(orion.stars[0], 5.6, 14.6);
    const rigel = world(orion.stars[1], 5.6, 14.6);
    expect(betel.y).toBeGreaterThan(rigel.y);
    // Both in the southern half of the sky (z > 0 is south).
    expect(rigel.z).toBeGreaterThan(0);
  });
});
