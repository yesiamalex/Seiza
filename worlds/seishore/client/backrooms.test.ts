import { describe, expect, it } from "vitest";
import { BAR, BAR_STOOLS, DRINK_STORE, DRINK_STORE_DOOR, FLOOR_Y, liveHouseObstacles, STAIR2_WALLS } from "./livehouse";
import { isBlocked, setWorldObstacles } from "../../../src/scene/layout";

/** The first point on a walk (straight legs, every 5 cm) where a walker
 *  would be in a wall or the furniture, or "" if none. */
function walk(route: [number, number][]): string {
  const y = FLOOR_Y + 0.05;
  for (let i = 0; i + 1 < route.length; i++) {
    const [ax, az] = route[i];
    const [bx, bz] = route[i + 1];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05);
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n;
      const z = az + ((bz - az) * k) / n;
      if (isBlocked(x, z, undefined, y)) return `leg ${i} at ${x.toFixed(2)}, ${z.toFixed(2)}`;
    }
  }
  return "";
}

describe("Seilter's bar", () => {
  it("lets you in behind it and through to the drink store", () => {
    setWorldObstacles(liveHouseObstacles());
    const door = (DRINK_STORE_DOOR[0] + DRINK_STORE_DOOR[1]) / 2;
    // From the hall, down past the bar's end by the wall, along behind the
    // counter, and straight through the store's door into it.
    expect(walk([[-50.8, 82.8], [-50.9, 80.7], [-51.2, 80.5], [-54.2, 80.5], [-54.3, door], [DRINK_STORE.x0 + 0.5, door], [DRINK_STORE.x0 + 0.5, 81.6]])).toBe("");
  });

  it("lets you in along the front to its furthest stool", () => {
    setWorldObstacles(liveHouseObstacles());
    const lane = (BAR.z1 + STAIR2_WALLS.south.z0) / 2 + 0.02;
    expect(walk([[-50.8, 82.8], [-50.8, lane], [BAR_STOOLS[0][0], lane]])).toBe("");
  });
});
