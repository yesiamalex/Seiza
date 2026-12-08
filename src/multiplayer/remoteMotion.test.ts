import { describe, expect, it } from "vitest";
import { MAX_LEAD_S, RemoteMotion, RemoteTrail, RIDE_DELAY_S, STOPPED_AFTER_S } from "./remoteMotion";

const out: [number, number, number] = [0, 0, 0];

/** A player walking along x at `speed`, an update every 0.2 s. */
function walking(speed: number, updates: number) {
  const m = new RemoteMotion();
  for (let i = 0; i < updates; i++) m.observe(i * 0.2 * speed, 0, 0, i * 0.2);
  return { m, lastAt: (updates - 1) * 0.2, lastX: (updates - 1) * 0.2 * speed };
}

describe("RemoteMotion", () => {
  it("carries a walking avatar on between updates, at its pace", () => {
    const { m, lastAt, lastX } = walking(3, 5);
    m.predict(lastAt + 0.1, out);
    expect(out[0]).toBeCloseTo(lastX + 0.3, 1);
  });

  it("doesn't carry it further than a short lead", () => {
    const { m, lastAt, lastX } = walking(3, 5);
    m.predict(lastAt + 0.4, out);
    expect(out[0]).toBeCloseTo(lastX + 3 * MAX_LEAD_S, 1);
  });

  it("stops when the player says so with the same position again", () => {
    const { m, lastAt, lastX } = walking(3, 5);
    m.observe(lastX, 0, 0, lastAt + 0.2);
    m.predict(lastAt + 0.35, out);
    expect(out[0]).toBe(lastX);
  });

  it("stops when updates stop coming", () => {
    const { m, lastAt, lastX } = walking(3, 5);
    m.predict(lastAt + STOPPED_AFTER_S + 0.05, out);
    expect(out[0]).toBe(lastX);
  });

  it("doesn't fling an avatar after a teleport", () => {
    const m = new RemoteMotion();
    m.observe(0, 0, 0, 0);
    m.observe(40, 0, 0, 0.2);
    m.predict(0.3, out);
    expect(out[0]).toBe(40);
  });

  it("doesn't predict height", () => {
    const m = new RemoteMotion();
    m.observe(0, 0, 0, 0);
    m.observe(0.6, 0.5, 0, 0.2);
    m.predict(0.3, out);
    expect(out[1]).toBe(0.5);
  });
});

describe("RemoteTrail (someone on a ride)", () => {
  const at: [number, number, number] = [0, 0, 0];
  /** A moped along x at 9.6 m/s, an update every 0.2 s. */
  function riding(updates: number) {
    const t = new RemoteTrail();
    for (let i = 0; i < updates; i++) t.observe(i * 0.2 * 9.6, 0, 0, 0, i * 0.2);
    return t;
  }

  it("draws it a moment behind, between two real updates", () => {
    const t = riding(5);
    t.sample(0.8, at);
    // 0.8 s minus the delay is 0.6 s: exactly the fourth update.
    expect(at[0]).toBeCloseTo(0.6 * 9.6, 5);
    t.sample(0.9, at);
    expect(at[0]).toBeCloseTo(0.7 * 9.6, 5);
  });

  it("never overshoots a stop", () => {
    const t = new RemoteTrail();
    t.observe(0, 0, 0, 0, 0);
    t.observe(1.9, 0, 0, 0, 0.2);
    t.observe(1.9, 0, 0, 0, 0.4); // stopped
    for (let s = 0.4; s < 2; s += 0.05) {
      t.sample(s, at);
      expect(at[0]).toBeLessThanOrEqual(1.9 + 1e-9);
    }
  });

  it("goes on only a short way when an update is late, then holds", () => {
    const t = riding(5); // last update at 0.8 s, x = 7.68
    t.sample(0.8 + RIDE_DELAY_S + 1, at);
    // A tenth of a second and a half past the last, at most.
    expect(at[0]).toBeLessThanOrEqual(0.8 * 9.6 + 9.6 * 0.15 + 1e-6);
    expect(at[0]).toBeGreaterThan(0.8 * 9.6);
  });

  it("spreads updates that arrive together, so it doesn't jump between them", () => {
    const t = new RemoteTrail();
    t.observe(0, 0, 0, 0, 0);
    t.observe(1, 0, 0, 0, 0.5);
    t.observe(2, 0, 0, 0, 0.5); // same beat
    const xs: number[] = [];
    for (let s = 0.7; s <= 0.8; s += 0.01) xs.push(t.sample(s, at) !== null ? at[0] : NaN);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeLessThan(0.3);
  });

  it("turns with it, the short way round", () => {
    const t = new RemoteTrail();
    t.observe(0, 0, 0, Math.PI - 0.1, 0);
    t.observe(0, 0, 1, -Math.PI + 0.1, 0.2);
    const yaw = t.sample(0.3, at)!;
    expect(Math.abs(Math.abs(yaw) - Math.PI)).toBeLessThan(0.11);
  });
});
