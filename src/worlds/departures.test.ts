import { describe, expect, it } from "vitest";
import { departures } from "./Departures";

const config = {
  urlPattern: "https://{id}.seiza.cc",
  at: { x: 0, z: 0 },
  facing: 0,
  worlds: [
    { id: "seishore", label: "Seishore", color: "#ff9e7a" },
    { id: "soon", label: "Soon", url: "https://soon.REPLACE.workers.dev" },
    { id: "moon", label: "Seiza Moon", url: "https://seiza.org/moon/" },
  ],
};

describe("the departures board", () => {
  it("lists the worlds with an address, numbered as platforms, each with its own icon", () => {
    const stops = departures(config);
    expect(stops.map((s) => [s.world.id, s.platform, s.icon])).toEqual([
      ["seishore", 1, "https://seishore.seiza.cc/favicon.svg"],
      ["moon", 2, "https://seiza.org/moon/favicon.svg"],
    ]);
    expect(stops[0].color).toBe("#ff9e7a");
  });

  it("has nothing to show where a world has no line", () => {
    expect(departures(undefined)).toEqual([]);
  });
});
