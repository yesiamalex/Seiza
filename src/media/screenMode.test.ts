import { describe, expect, it } from "vitest";
import { nextScreenMode, screenFramerate } from "./useRealtimeMedia";

describe("a share's mode", () => {
  it("goes smooth only once it's kept moving, and sharp only once it's kept still", () => {
    // A slide change is one burst: still sharp.
    expect(nextScreenMode("detail", [0, 12])).toBe("detail");
    expect(nextScreenMode("detail", [0, 12, 1])).toBe("detail");
    // A video playing: two readings in a row.
    expect(nextScreenMode("detail", [1, 14, 18])).toBe("motion");
    // Paused a moment: still smooth.
    expect(nextScreenMode("motion", [18, 0, 1])).toBe("motion");
    // Stopped for good: sharp again.
    expect(nextScreenMode("motion", [18, 0, 1, 2])).toBe("detail");
    // Nothing read yet: as it was.
    expect(nextScreenMode("detail", [])).toBe("detail");
    expect(nextScreenMode("motion", [])).toBe("motion");
  });

  it("sends fewer frames as more watch, and a still screen no more than it needs", () => {
    expect(screenFramerate("motion", 1)).toBe(20);
    expect(screenFramerate("motion", 6)).toBe(15);
    expect(screenFramerate("motion", 30)).toBe(10);
    expect(screenFramerate("detail", 1)).toBe(15);
    expect(screenFramerate("detail", 30)).toBe(15);
  });
});
