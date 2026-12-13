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

describe("the Seikansen line", () => {
  it("stops at Seiza and at every world in worlds/, in every world", async () => {
    const { SEIKANSEN, stopId } = await import("./seikansen");
    const ids = SEIKANSEN.worlds.map((w) => w.id);
    expect(ids[0]).toBe("seiza");
    const worlds = Object.keys(import.meta.glob("../../worlds/*/world/world.json")).map((path) => path.split("/")[3]);
    expect(worlds.length).toBeGreaterThan(5);
    for (const id of worlds) expect(ids).toContain(id);
    expect(stopId("default")).toBe("seiza");
    expect(departures(SEIKANSEN).length).toBe(ids.length);
  });

  it("names every station in both languages, its Japanese name in Japanese", async () => {
    const { SEIKANSEN } = await import("./seikansen");
    for (const stop of SEIKANSEN.worlds) {
      expect(stop.label, stop.id).toBeTruthy();
      expect(stop.labelJa, stop.id).toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);
    }
  });
});
