import { describe, expect, it } from "vitest";
import { ADDON_MODES } from "../multiplayer/types";
import { deliverAddonEvent, onAddonEvent } from "./bus";

describe("the room modes' event bus", () => {
  it("hands every mode's events from someone else to that mode (rides and pets too)", () => {
    for (const mode of ADDON_MODES) {
      const got: unknown[] = [];
      const off = onAddonEvent(mode, (from, data) => got.push([from, data]));
      deliverAddonEvent("someone", mode, { k: "lo", v: "bike" });
      off();
      expect(got, mode).toEqual([["someone", { k: "lo", v: "bike" }]]);
    }
  });

  it("drops what isn't a mode's event", () => {
    const got: unknown[] = [];
    const off = onAddonEvent("exer", () => got.push(1));
    deliverAddonEvent("someone", "nope", { k: "lo" });
    deliverAddonEvent(42, "exer", { k: "lo" });
    deliverAddonEvent("someone", "exer", ["not", "an", "object"]);
    off();
    expect(got).toEqual([]);
  });
});
