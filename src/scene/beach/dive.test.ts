import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SHORE, SWIM_FLOOR, setShore, swimmingAt, viewFloorAt } from "../layout";
import { ABOVE_BED, BREATH_SECONDS, diveDepth, diveFloor, diveInput, diveStep, diving, eyeUnderSea, resetDive } from "./dive";
import { ANEMONES, BAIT, BOMMIES, CHEST, CLAMS, MEADOWS, RAY, SHARK, TURTLE, VENTS, WRECK, bedAt, out } from "./seabed";

const EYE = 1.6;
const SURFACE = SHORE.seaY - SWIM_FLOOR;
const [X, Z] = out(60, 50);

/** Runs the dive for `seconds` in frames, returning the last floor. */
function swim(seconds: number, dt = 1 / 60): number {
  let floor = SURFACE;
  for (let t = 0; t < seconds; t += dt) floor = diveFloor(SURFACE, X, Z, EYE, dt);
  return floor;
}

describe("diving", () => {
  beforeEach(() => {
    setShore(true);
    resetDive();
    diveInput.allowed = true;
  });
  afterEach(() => {
    Object.assign(diveInput, { allowed: false, keyDown: false, keyUp: false, holdDown: false, holdUp: false });
    resetDive();
    setShore(false);
  });

  it("is dry anywhere below the sea's level but the sea: a basement holds no breath", () => {
    diveInput.allowed = false;
    // A floor three metres down, inland (a live house's basement).
    for (let t = 0; t < BREATH_SECONDS + 5; t += 0.1) diveFloor(-3, 0, 0, EYE, 0.1);
    expect(diving.get()).toMatchObject({ swimming: false, under: false, breath: 1 });
  });

  it("stays at the surface until you dive", () => {
    expect(swim(2)).toBeCloseTo(SURFACE);
    expect(diving.get()).toMatchObject({ swimming: true, under: false, depth: 0 });
  });

  it("goes down while Z is held, and stays where you let go", () => {
    diveInput.keyDown = true;
    swim(1);
    diveInput.keyDown = false;
    const held = diveDepth();
    expect(held).toBeGreaterThan(0.5);
    swim(2);
    expect(diveDepth()).toBeCloseTo(held);
    expect(diving.get().under).toBe(true);
  });

  it("never takes your eyes closer to the seabed than it should", () => {
    diveInput.keyDown = true;
    const floor = swim(20);
    expect(floor + EYE).toBeGreaterThanOrEqual(bedAt(X, Z) + ABOVE_BED - 1e-6);
    expect(floor + EYE).toBeLessThan(bedAt(X, Z) + ABOVE_BED + 0.05);
  });

  it("comes back up while Space is held", () => {
    diveInput.keyDown = true;
    swim(2);
    diveInput.keyDown = false;
    diveInput.keyUp = true;
    expect(swim(6)).toBeCloseTo(SURFACE);
  });

  it("runs out of breath, rises on its own, and breathes again at the top", () => {
    diveInput.keyDown = true;
    swim(BREATH_SECONDS + 1, 0.1);
    expect(diving.get().gasping).toBe(true);
    // Still holding Z, but up you go.
    const low = diveDepth();
    swim(1, 0.1);
    expect(diveDepth()).toBeLessThan(low - 0.5);
    diveInput.keyDown = false;
    swim(8, 0.1);
    expect(diveDepth()).toBe(0);
    expect(diving.get().gasping).toBe(false);
    expect(diving.get().breath).toBeGreaterThan(0.5);
  });

  it("steps down and back to the surface in a headset", () => {
    diveStep(1);
    swim(4);
    expect(diveDepth()).toBeCloseTo(1.5, 1);
    diveStep(0);
    swim(4);
    expect(diveDepth()).toBe(0);
  });

  it("drops back to the surface on leaving the deep water", () => {
    diveInput.keyDown = true;
    swim(2);
    expect(diveFloor(SURFACE + 0.5, X, Z, EYE, 1 / 60)).toBeCloseTo(SURFACE + 0.5);
    expect(diveDepth()).toBe(0);
  });

  it("only goes down while you're swimming", () => {
    diveInput.allowed = false;
    diveInput.keyDown = true;
    expect(swim(2)).toBeCloseTo(SURFACE);
  });

  it("lets the camera follow you below the surface only while diving", () => {
    expect(viewFloorAt(X, Z)).toBeCloseTo(SHORE.seaY);
    diveInput.keyDown = true;
    swim(1);
    expect(viewFloorAt(X, Z)).toBeCloseTo(bedAt(X, Z));
    resetDive();
    expect(viewFloorAt(X, Z)).toBeCloseTo(SHORE.seaY);
  });

  it("tells under the sea from above it", () => {
    expect(eyeUnderSea({ x: X, y: SHORE.seaY + 1, z: Z })).toBe(false);
    expect(eyeUnderSea({ x: X, y: SHORE.seaY - 2, z: Z })).toBe(true);
    // On the sand, not the sea.
    expect(eyeUnderSea({ x: out(60, 4)[0], y: SHORE.seaY - 2, z: Z })).toBe(false);
  });
});

describe("the seabed", () => {
  beforeEach(() => setShore(true));
  afterEach(() => setShore(false));

  const places: [string, [number, number]][] = [
    ...BOMMIES.map((b, i): [string, [number, number]] => [`bommie ${i}`, b.at]),
    ...CLAMS.map((c, i): [string, [number, number]] => [`clam ${i}`, c.at]),
    ...ANEMONES.map((a, i): [string, [number, number]] => [`anemone ${i}`, a]),
    ...VENTS.map((v, i): [string, [number, number]] => [`vent ${i}`, v]),
    ["wreck", WRECK.at],
    ["chest", CHEST.at],
    ["bait ball", BAIT.at],
  ];

  it.each(places)("has the %s out in water deep enough to swim", (_, [x, z]) => {
    expect(swimmingAt(x, z)).toBe(true);
  });

  it.each(MEADOWS.map((m, i): [string, [number, number]] => [`meadow ${i}`, m.at]))("has %s's sea grass in the water, off the sand", (_, [x, z]) => {
    expect(bedAt(x, z)).toBeLessThan(SHORE.seaY - 0.3);
  });

  it.each([
    ["turtle", TURTLE],
    ["ray", RAY],
    ["whale shark", SHARK],
  ] as const)("keeps the %s in the deep water all the way round its loop", (_, loop) => {
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      const x = loop.at[0] + Math.cos(a) * loop.rx;
      const z = loop.at[1] + Math.sin(a) * loop.rz;
      expect(swimmingAt(x, z)).toBe(true);
    }
  });
});
