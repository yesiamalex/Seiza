import { describe, expect, it } from "vitest";
import { BACKSTAGE, HALL, liveHouseRoomAt, liveHouseSoundWalls, setLiveHouseDoors, STAIR, STUDIO } from "./livehouse";

const mid = (r: { x0: number; x1: number; z0: number; z1: number }): [number, number] => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];

describe("Seilter's rooms for sound", () => {
  it("knows the stairwell is outdoors, and the hall, backstage and the studio apart", () => {
    expect(liveHouseRoomAt(...mid(STAIR))).toBeNull();
    expect(liveHouseRoomAt(-52, 88)).toBe("livehouse");
    expect(liveHouseRoomAt(...mid(BACKSTAGE))).toBe("livehouse-backstage");
    expect(liveHouseRoomAt(...mid(STUDIO))).toBe("livehouse-studio");
    expect(liveHouseRoomAt(HALL.x0 - 1, 85)).toBeNull();
  });
  it("muffles more behind shut doors", () => {
    setLiveHouseDoors(false, false, false);
    expect(liveHouseSoundWalls("livehouse", "outside")).toBe(1);
    expect(liveHouseSoundWalls("livehouse-backstage", "livehouse")).toBe(0);
    expect(liveHouseSoundWalls("livehouse-studio", "livehouse")).toBe(0);
    setLiveHouseDoors(true, false, true, true);
    expect(liveHouseSoundWalls("livehouse", "livehouse-backstage")).toBe(0);
    setLiveHouseDoors(true, true, true, true);
    expect(liveHouseSoundWalls("outside", "livehouse")).toBe(2);
    expect(liveHouseSoundWalls("livehouse", "livehouse-backstage")).toBe(1);
    expect(liveHouseSoundWalls("livehouse-studio", "livehouse-backstage")).toBe(2);
    expect(liveHouseSoundWalls("livehouse-studio", "outside")).toBe(5);
    // Pairs it doesn't own are left to the usual rule.
    expect(liveHouseSoundWalls("konbini", "outside")).toBeUndefined();
  });
});
