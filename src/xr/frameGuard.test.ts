import { describe, expect, it, vi } from "vitest";
import type * as THREE from "three";
import { guardXrFrames, onFrameError } from "./frameGuard";

/** A renderer with only what the guard touches: its headset frame loop. */
function fakeRenderer() {
  let loop: ((time: number, frame: XRFrame) => void) | null = null;
  const gl = { xr: { setAnimationLoop: (callback: typeof loop) => void (loop = callback) } } as unknown as THREE.WebGLRenderer;
  return { gl, frame: (time = 0) => loop?.(time, {} as XRFrame), hasLoop: () => loop !== null };
}

describe("the headset frame guard", () => {
  it("keeps frames coming after one goes wrong, still drawing the world, and says so once", () => {
    const { gl, frame } = fakeRenderer();
    const draw = vi.fn();
    guardXrFrames(gl, draw);
    const heard: string[] = [];
    const off = onFrameError((m) => heard.push(m));
    vi.spyOn(console, "error").mockImplementation(() => {});
    let calls = 0;
    gl.xr.setAnimationLoop(() => {
      calls++;
      throw new RangeError("offset is out of bounds");
    });
    expect(() => frame()).not.toThrow();
    expect(() => frame()).not.toThrow();
    expect(calls).toBe(2);
    expect(draw).toHaveBeenCalledTimes(2);
    expect(heard).toEqual(["RangeError: offset is out of bounds"]);
    off();
  });

  it("leaves good frames alone, and a session's end still clears the loop", () => {
    const { gl, frame, hasLoop } = fakeRenderer();
    const draw = vi.fn();
    guardXrFrames(gl, draw);
    const step = vi.fn();
    gl.xr.setAnimationLoop(step);
    frame(16);
    expect(step).toHaveBeenCalledWith(16, {});
    expect(draw).not.toHaveBeenCalled();
    gl.xr.setAnimationLoop(null);
    expect(hasLoop()).toBe(false);
  });
});
