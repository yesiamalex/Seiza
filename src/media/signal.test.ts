import { describe, expect, it } from "vitest";
import { parseSignal } from "./useRealtimeMedia";

describe("media signals between connections", () => {
  it("keeps which connections a signal is between", () => {
    const offer = parseSignal({ kind: "sdp", description: { type: "offer", sdp: "v=0" }, session: "a1", to: "b2" });
    expect(offer).toMatchObject({ kind: "sdp", session: "a1", to: "b2" });
    expect(parseSignal({ kind: "bye", session: "a1", to: "b2" })).toEqual({ kind: "bye", session: "a1", to: "b2" });
  });
  it("still reads an older client's signals, which mark none", () => {
    const ice = parseSignal({ kind: "ice", candidate: { candidate: "candidate:1 1 udp 1 1.2.3.4 5 typ host", sdpMid: "0", sdpMLineIndex: 0 } });
    expect(ice).toMatchObject({ kind: "ice" });
    expect(ice && "session" in ice).toBe(false);
  });
  it("drops a malformed session id, and an oversized offer", () => {
    expect(parseSignal({ kind: "bye", session: "x".repeat(65) })).toEqual({ kind: "bye" });
    expect(parseSignal({ kind: "sdp", description: { type: "offer", sdp: "x".repeat(81 * 1024) } })).toBeNull();
    // A share's offer, a few streams in it, gets through.
    expect(parseSignal({ kind: "sdp", description: { type: "offer", sdp: "x".repeat(40 * 1024) } })).not.toBeNull();
  });
});
