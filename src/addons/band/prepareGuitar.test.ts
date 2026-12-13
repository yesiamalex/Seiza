import { afterEach, describe, expect, it, vi } from "vitest";

// A stand-in audio context: buffers to fill, and a count of how many were made.
let made = 0;
const ctx = {
  sampleRate: 48000,
  createBuffer: (_channels: number, length: number, rate: number) => {
    made++;
    const data = new Float32Array(length);
    return { sampleRate: rate, getChannelData: () => data };
  },
};
vi.mock("../../audio/sfx", async (original) => ({ ...((await original()) as object), sfxOutput: () => ({ ctx, out: {} }) }));

describe("prepareGuitar", () => {
  afterEach(() => vi.useRealTimers());

  it("warms the strings a few a frame, not all in one, and finishes", async () => {
    vi.useFakeTimers();
    const { prepareGuitar } = await import("./instruments");
    prepareGuitar();
    // Nothing in the frame Band mode came on.
    expect(made).toBe(0);
    vi.advanceTimersByTime(16);
    const first = made;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(20);
    // Asked again while it's at it: no second pass alongside.
    prepareGuitar();
    vi.advanceTimersByTime(16 * 1000);
    const all = made;
    expect(all).toBeGreaterThan(first * 3);
    // All made and kept: a second warm-up makes nothing new.
    prepareGuitar();
    vi.advanceTimersByTime(16 * 1000);
    expect(made).toBe(all);
  });
});
