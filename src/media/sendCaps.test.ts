import { describe, expect, it } from "vitest";
import { shareOf } from "./useRealtimeMedia";

describe("shareOf", () => {
  it("gives a few viewers the full ceiling", () => {
    expect(shareOf(1_200_000, 8_000_000, 200_000, 4)).toBe(1_200_000);
  });
  it("divides the upload between a class", () => {
    expect(shareOf(1_200_000, 8_000_000, 200_000, 20)).toBe(400_000);
  });
  it("never goes below the floor", () => {
    expect(shareOf(1_200_000, 8_000_000, 200_000, 60)).toBe(200_000);
  });
  it("copes with no connections yet", () => {
    expect(shareOf(250_000, 3_000_000, 80_000, 0)).toBe(250_000);
  });
});
