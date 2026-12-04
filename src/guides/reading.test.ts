import { describe, expect, it } from "vitest";
import { forEnglishVoice, forJapaneseVoice, katakana, stationReading } from "./reading";

describe("readings for a Japanese voice", () => {
  it("says Seiza's own names as names", () => {
    expect(stationReading("Seinag")).toBe("セイナグ");
    expect(stationReading("Seishore(セイショア)")).toBe("セイショア");
    // A name of two words, said once (it was "Seiza, Seiza Moon").
    expect(stationReading("Seiza Moon(セイザ・ムーン)")).toBe("セイザ・ムーン");
    expect(stationReading("ISCOLab")).toBe("イスコラボ");
    expect(forJapaneseVoice("Seishoreは、Seizaの海辺の町。")).toBe("セイショアは、セイザの海辺の町。");
  });

  it("reads a name it doesn't know as romaji", () => {
    expect(katakana("Seibukid")).toBe("セイブキド");
    expect(katakana("Kanpai")).toBe("カンパイ");
    expect(katakana("Sapporo")).toBe("サッポロ");
    expect(katakana("Shinjuku")).toBe("シンジュク");
  });

  it("leaves Japanese and acronyms alone", () => {
    expect(stationReading("星ショア")).toBe("星ショア");
    expect(stationReading("UP 明治")).toBe("UP 明治");
  });

  it("respells Seiza's names for an English voice", () => {
    expect(forEnglishVoice("The next station is Seishore.")).toBe("The next station is Say-shore.");
    expect(forEnglishVoice("Seishore-Kaigan. Seishore-Kaigan.")).toBe("Say-shore-Kye-gahn. Say-shore-Kye-gahn.");
    expect(forEnglishVoice("Seiza Moon")).toBe("Say-zah Moon");
    expect(forEnglishVoice("Seibukid")).toBe("Say-bukid");
    expect(forEnglishVoice("Please mind your step.")).toBe("Please mind your step.");
    expect(forEnglishVoice("Seize the seismic day")).toBe("Seize the seismic day");
  });
});
