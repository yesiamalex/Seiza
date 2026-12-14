import { afterEach, describe, expect, it } from "vitest";
import { band, resetBand } from "../../../src/addons/band/band";
import { leaveIfAway, leaveWorldInstrument, playWorldInstrument, takenAway, type Moves } from "./worldInstruments";
import { SHOP_KIT_DRUMS, SHOP_KEYBOARD } from "./nishi";
import { STAGE_KIT_DRUMS, STAGE_KEYBOARD, STUDIO_KEYBOARD, STUDIO_KIT_DRUMS } from "./livehouse";
import type { Obstacle } from "../../../src/scene/layout";

/** Where a warp put you, and which way you were turned. */
function mover() {
  const at = { position: [0, 0, 0] as [number, number, number], facing: [0, 0] as [number, number] };
  const moves: Moves = { warp: (p) => (at.position = p), faceToward: (x, z) => (at.facing = [x, z]) };
  return { at, moves };
}

afterEach(() => {
  leaveWorldInstrument();
  resetBand();
});

describe("Seishore's instruments, played where they are", () => {
  it("seats you at a kit, and its drums stand aside for you alone till you walk off", () => {
    const drums: Obstacle = { x: 1, z: 0, halfX: 0.3, halfZ: 0.6, rotationY: 0 };
    const { at, moves } = mover();
    expect(playWorldInstrument({ id: "test-kit", kind: "kit", at: [0, 0, 0], yaw: -Math.PI / 2, obstacle: drums }, moves)).toBe("playing");
    expect(at.position).toEqual([0, 0, 0]);
    // Facing the drums (+x): an avatar's yaw y faces (−sin y, −cos y).
    expect(at.facing[0]).toBeCloseTo(1);
    expect(band.get().from).toBe("test-kit");
    expect(drums.disabled).toBe(true);
    leaveIfAway([0.5, 0, 0]);
    expect(drums.disabled).toBe(true);
    leaveIfAway([1.5, 0, 0]);
    expect(band.get().instrument).toBeNull();
    expect(drums.disabled).toBe(false);
  });

  it("keeps the keys through clicks on them, and puts them back, solid again, when you take up another", () => {
    const keys: Obstacle = { x: 0, z: 0, halfX: 0.15, halfZ: 0.5, rotationY: 0 };
    const { moves } = mover();
    playWorldInstrument({ id: "test-keys", kind: "keys", at: [0, 0, 0], yaw: 0, obstacle: keys }, moves);
    // A click on them while you play is a note, not letting go.
    expect(playWorldInstrument({ id: "test-keys", kind: "keys", at: [0, 0, 0], yaw: 0, obstacle: keys }, moves)).toBe("held");
    expect(band.get().from).toBe("test-keys");
    expect(keys.disabled).toBe(true);
    playWorldInstrument({ id: "test-guitar", kind: "electric" }, moves);
    expect(keys.disabled).toBe(false);
    expect(takenAway("test-guitar")).toBe(true);
    // A worn one goes back with a click on its stand.
    expect(playWorldInstrument({ id: "test-guitar", kind: "electric" }, moves)).toBe("put-back");
    expect(takenAway("test-guitar")).toBe(false);
  });

  it("gives every kit and keyboard in the world its own collision to stand aside", () => {
    const all = [SHOP_KIT_DRUMS, SHOP_KEYBOARD, STAGE_KIT_DRUMS, STAGE_KEYBOARD, STUDIO_KIT_DRUMS, STUDIO_KEYBOARD];
    expect(new Set(all).size).toBe(all.length);
    for (const o of all) expect(o.disabled ?? false).toBe(false);
  });
});
