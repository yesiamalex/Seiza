import { describe, expect, it } from "vitest";
import { faceFor, feelingOf, voiceOf } from "./temperament";

describe("temperament", () => {
  it("reads a line's feeling from how it's written", () => {
    expect(feelingOf("Come to the show!")).toBe("happy");
    expect(feelingOf("ワン、ツー、スリー、フォー!")).toBe("happy");
    expect(feelingOf("The amp is easier to talk to...")).toBe("relaxed");
    expect(feelingOf("この箱…落ち着く…")).toBe("relaxed");
    expect(feelingOf("Wait, what?!")).toBe("surprised");
    expect(feelingOf("Drink's 600 yen.")).toBe("neutral");
  });
  it("keeps a shy smile small and a jolly one big", () => {
    expect(faceFor("shy", "happy").happy).toBeLessThan(faceFor("jolly", "happy").happy!);
    expect(faceFor("neutral", null)).toEqual({});
    expect(faceFor("sleepy", null).blink).toBeGreaterThan(0);
  });
  it("gives each temperament its own voice, moved by the feeling", () => {
    expect(voiceOf("shy").volume).toBeLessThan(voiceOf("jolly").volume);
    expect(voiceOf("jolly").rate).toBeGreaterThan(voiceOf("sleepy").rate);
    expect(voiceOf("cheerful", "sad").pitch).toBeLessThan(voiceOf("cheerful", "happy").pitch);
    expect(voiceOf("gruff", "angry").volume).toBeLessThanOrEqual(1);
  });
});
