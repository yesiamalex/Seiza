import * as THREE from "three";
import { afterEach, describe, expect, it } from "vitest";
import { limitViewByWalls, setWorldViewWalls } from "./layout";

// A wall along x = 0, 0.2 thick, from z −5 to 5, floor to 3 m: you stand on
// its west side, the camera behind you on its east.
const WALL = { rect: { minX: 0, maxX: 0.2, minZ: -5, maxZ: 5 }, y0: 0, y1: 3 };

describe("limitViewByWalls", () => {
  afterEach(() => setWorldViewWalls([]));

  it("pulls the camera to your side of a wall between you", () => {
    setWorldViewWalls([WALL]);
    const camera = new THREE.Vector3(3, 1.5, 0);
    limitViewByWalls(new THREE.Vector3(-1, 1.5, 0), camera);
    expect(camera.x).toBeLessThan(0);
    expect(camera.x).toBeGreaterThan(-0.3);
  });

  it("leaves it alone through a gap, over the top, or with no walls", () => {
    setWorldViewWalls([WALL]);
    const pivot = new THREE.Vector3(-1, 1.5, 0);
    const aside = new THREE.Vector3(-1, 1.5, 9);
    limitViewByWalls(pivot, aside);
    expect(aside.z).toBe(9);
    const over = new THREE.Vector3(3, 4.5, 0);
    limitViewByWalls(new THREE.Vector3(-1, 4, 0), over);
    expect(over.x).toBe(3);
    setWorldViewWalls([]);
    const free = new THREE.Vector3(3, 1.5, 0);
    limitViewByWalls(pivot, free);
    expect(free.x).toBe(3);
  });
});
