import { describe, expect, it } from "vitest";
import { tone } from "./speech";

describe("tone", () => {
  it("reads a line's feeling from how it's written", () => {
    expect(tone("ステージへようこそ!").pitch).toBeGreaterThan(1);
    expect(tone("…チェック、ワン、ツー。").rate).toBeLessThan(1);
    expect(tone("ひっ…!あ、お客さん…。").pitch).toBeGreaterThan(1);
    expect(tone("ひっ…!あ、お客さん…。").volume).toBeLessThan(1);
    expect(tone("いらっしゃいませ。")).toEqual({ pitch: 1, rate: 1, volume: 1 });
  });
});
