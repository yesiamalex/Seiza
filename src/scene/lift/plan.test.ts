import { describe, expect, it } from "vitest";
import { SEAT_HEIGHT } from "../layout";
import { BACK, chairAt, CHAIRS, DIR, DECKS, exitFor, groundAt, HANG, LENGTH, linePoint, LOOP, poseAtDistance, ROUND, seatHeight, STATION, WHEEL } from "./plan";

describe("the chairlift", () => {
  it("climbs from the meadow's end to near the summit", () => {
    expect(LENGTH).toBeGreaterThan(45);
    expect(DECKS.top - DECKS.bottom).toBeGreaterThan(7);
  });

  it("keeps a rider's feet clear of the slope all the way, and the cable well above anyone walking under it", () => {
    for (let s = STATION + 3; s <= LENGTH - STATION - 3; s += 0.25) {
      for (const side of [-WHEEL, WHEEL]) {
        const ground = groundAt(...linePoint(s, side));
        // Feet hang about half a metre under the seat.
        expect(seatHeight(s) - ground, `at ${s.toFixed(2)} m`).toBeGreaterThan(1.2);
        expect(seatHeight(s) + HANG - ground).toBeGreaterThan(3.3);
      }
    }
  });

  it("is level through each station, at a seat's height off its deck", () => {
    for (const s of [0, 2, STATION]) expect(seatHeight(s)).toBeCloseTo(DECKS.bottom + SEAT_HEIGHT, 5);
    for (const s of [LENGTH - STATION, LENGTH - 2, LENGTH]) expect(seatHeight(s)).toBeCloseTo(DECKS.top + SEAT_HEIGHT, 5);
  });

  it("goes round in a couple of minutes, with time in each station to get on", () => {
    expect(ROUND).toBeGreaterThan(90);
    expect(ROUND).toBeLessThan(200);
    // A chair stays boardable at the bottom for several seconds.
    let boardable = 0;
    for (let t = 0; t < ROUND; t += 0.1) if (chairAt(0, t).boarding === "bottom") boardable += 0.1;
    expect(boardable).toBeGreaterThan(6);
  });

  it("moves smoothly round the whole loop, wheels included", () => {
    let prev = poseAtDistance(0);
    for (let d = 0.05; d <= LOOP; d += 0.05) {
      const p = poseAtDistance(d);
      expect(Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z)).toBeLessThan(0.12);
      prev = p;
    }
  });

  it("never has two chairs in the same place", () => {
    for (let t = 0; t < ROUND; t += 0.5) {
      const poses = Array.from({ length: CHAIRS }, (_, i) => chairAt(i, t));
      for (let i = 0; i < CHAIRS; i++)
        for (let j = i + 1; j < CHAIRS; j++) expect(Math.hypot(poses[i].x - poses[j].x, poses[i].y - poses[j].y, poses[i].z - poses[j].z)).toBeGreaterThan(2.4);
    }
  });

  it("swings every chair round each wheel clear of the windbreak behind it", () => {
    const [bx, bz] = linePoint(0);
    // A chair's ends: half its 1.26 m width either side of its middle, across its heading.
    for (let d = 0; d < LOOP; d += 0.05) {
      const p = poseAtDistance(d);
      for (const k of [-0.65, 0.65]) {
        const x = p.x + Math.cos(p.heading) * k;
        const z = p.z - Math.sin(p.heading) * k;
        const s = (x - bx) * DIR[0] + (z - bz) * DIR[1];
        // The windbreak's inner face is 0.1 m behind BACK, less its battens' half-depth.
        expect(s).toBeGreaterThan(-(BACK + 0.1 - 0.06));
        expect(s).toBeLessThan(LENGTH + BACK + 0.1 - 0.06);
      }
    }
  });

  it("lets you off at the nearer station", () => {
    const bottom = exitFor(...linePoint(1));
    const top = exitFor(...linePoint(LENGTH - 1));
    expect(Math.hypot(bottom[0] - linePoint(0)[0], bottom[1] - linePoint(0)[1])).toBeLessThan(5);
    expect(Math.hypot(top[0] - linePoint(LENGTH)[0], top[1] - linePoint(LENGTH)[1])).toBeLessThan(5);
  });
});
