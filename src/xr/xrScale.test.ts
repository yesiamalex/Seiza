import { describe, expect, it } from "vitest";
import { afterSession, FLOOR, LOW_CAP, sessionScale } from "./xrScale";

describe("headset resolution, chosen per session", () => {
  it("steps softer after a session that kept dropping frames, never below the floor", () => {
    expect(afterSession(1, 55, 72, 300)).toBe(0.9);
    expect(afterSession(0.9, 55, 72, 300)).toBe(0.8);
    expect(afterSession(FLOOR, 40, 72, 300)).toBe(FLOOR);
  });

  it("steps sharper again after an easy session, and holds in between", () => {
    expect(afterSession(0.8, 71.5, 72, 300)).toBe(0.9);
    expect(afterSession(1, 72, 72, 300)).toBe(1);
    expect(afterSession(0.9, 66, 72, 300)).toBe(0.9);
  });

  it("ignores a session too short to judge", () => {
    expect(afterSession(1, 30, 72, 20)).toBe(1);
  });

  it("follows the graphics setting: High stays sharp, Low starts softer", () => {
    expect(sessionScale(0.7, "high")).toBe(1);
    expect(sessionScale(1, "low")).toBe(LOW_CAP);
    expect(sessionScale(0.7, "low")).toBe(0.7);
    expect(sessionScale(0.8, "auto")).toBe(0.8);
    expect(sessionScale(NaN, "medium")).toBe(1);
  });
});
