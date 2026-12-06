import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { ceilingHeightAt, floorHeightAt, resolveObstacles, setWorldCeilings, setWorldFloors, setWorldObstacles, type Obstacle } from "./layout";

// A world's building with a basement and a room upstairs, over the same ground (far off the built-in rooms).
const rect = { minX: 200, maxX: 210, minZ: 200, maxZ: 210 };
const box = (x: number, z: number, extra: Partial<Obstacle> = {}): Obstacle => ({ x, z, halfX: 0.5, halfZ: 0.5, rotationY: 0, ...extra });

afterEach(() => {
  setWorldFloors([]);
  setWorldObstacles([]);
  setWorldCeilings([]);
});

describe("storeys", () => {
  it("puts the upstairs floor under you only when you're up there", () => {
    setWorldFloors([
      { rect, height: 3.4, above: 4.0 },
      { rect, height: -3.6 },
    ]);
    expect(floorHeightAt(205, 205)).toBe(-3.6);
    expect(floorHeightAt(205, 205, -2)).toBe(-3.6);
    expect(floorHeightAt(205, 205, 5)).toBe(3.4);
  });
  it("keeps downstairs things from blocking upstairs, and upstairs things from blocking downstairs", () => {
    setWorldFloors([
      { rect, height: 3.4, above: 4.0 },
      { rect, height: -3.6 },
    ]);
    setWorldObstacles([box(203, 203, { under: 1 }), box(207, 207, { floorY: 3.4 })]);
    // Pushed out (or not) from inside a box, standing on one storey or the other.
    const pushed = (x: number, z: number, floorY: number) => {
      const p = new THREE.Vector3(x, 0, z);
      resolveObstacles(p, 0.3, floorY);
      return p.distanceTo(new THREE.Vector3(x, 0, z)) > 1e-4;
    };
    expect(pushed(203, 203, -3.6)).toBe(true);
    expect(pushed(203, 203, 3.4)).toBe(false);
    expect(pushed(207, 207, 3.4)).toBe(true);
    expect(pushed(207, 207, -3.6)).toBe(false);
  });
  it("gives the camera the ceiling over its own storey", () => {
    setWorldCeilings([
      { rect, height: -1 },
      { rect, height: 6.5 },
    ]);
    expect(ceilingHeightAt(205, 205)).toBe(-1);
    expect(ceilingHeightAt(205, 205, -2)).toBe(-1);
    expect(ceilingHeightAt(205, 205, 4.5)).toBe(6.5);
  });
});
