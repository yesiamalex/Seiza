import { describe, expect, it } from "vitest";
import { createBrain } from "../../../src/guides/brain";
import { PERSONAL_TOPICS, TEMPERAMENTS } from "./backstories";
import { seishoreKnowledge } from "./knowledge";
import { CHEF, NISHI_PEOPLE, PEOPLE } from "./people";

const EVERYONE = [...PEOPLE, CHEF, ...NISHI_PEOPLE];

const brainOf = (id: string) => {
  const person = EVERYONE.find((p) => p.id === id)!;
  const town = seishoreKnowledge();
  const own = PERSONAL_TOPICS[id] ?? [];
  const mine = new Set(own.map((o) => o.id));
  return createBrain({ ...town, topics: [...own, ...town.topics.filter((o) => !mine.has(o.id))] }, person.persona);
};

describe("Seishore's people, each their own", () => {
  it("gives everyone a temperament and a story", () => {
    for (const p of EVERYONE) {
      expect(TEMPERAMENTS[p.id], p.id).toBeDefined();
      expect(PERSONAL_TOPICS[p.id]?.some((t) => t.id === "past"), p.id).toBe(true);
    }
  });
  it("answers about each other in their own words", () => {
    const michiOnHikari = brainOf("michi").answer("what do you think of Hikari?");
    const soraOnHikari = brainOf("sora").answer("what do you think of Hikari?");
    expect(michiOnHikari.topic).toBe("about-hikari");
    expect(michiOnHikari.text).not.toBe(soraOnHikari.text);
    expect(brainOf("hikari").answer("tell me about Michi").text).toContain("bench");
  });
  it("tells their own story, in Japanese too", () => {
    expect(brainOf("akane").answer("how did you start?").topic).toBe("past");
    expect(brainOf("seina").answer("ヒカリのこと", "ja").text).toContain("妹");
  });
});

describe("asking for a song", () => {
  it("points you at the request panel, each in their own way", () => {
    const hikari = brainOf("hikari").answer("can you play a song?");
    const michi = brainOf("michi").answer("can you play a song?");
    expect(hikari.topic).toBe("show");
    expect(michi.topic).toBe("show");
    expect(hikari.text).not.toBe(michi.text);
  });
});
