import { describe, expect, it } from "vitest";
import { isPersonVoice } from "./speech";

describe("the voices people speak in", () => {
  it("leaves out novelty voices, which sound like a robot", () => {
    for (const name of ["Zarvox", "Trinoids", "Bad News", "Whisper", "Ralph", "Eddy (English (US))", "Grandpa (日本語（日本）)"]) expect(isPersonVoice({ name })).toBe(false);
  });
  it("keeps real ones", () => {
    for (const name of ["Samantha", "Kyoko", "Google 日本語", "Microsoft Nanami Online (Natural) - Japanese (Japan)", "Alex"]) expect(isPersonVoice({ name })).toBe(true);
  });
});
