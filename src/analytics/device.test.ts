import { describe, expect, it } from "vitest";
import { deviceKind } from "./device";

describe("the kind of device", () => {
  it("knows a headset's browser, a phone, a tablet, and a computer", () => {
    expect(deviceKind("Mozilla/5.0 (X11; Linux x86_64; Quest 2) AppleWebKit/537.36 OculusBrowser/33.0 Chrome/126 Mobile VR Safari/537.36", false, 1832)).toBe("vr");
    expect(deviceKind("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148", true, 852)).toBe("phone");
    expect(deviceKind("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36", true, 915)).toBe("phone");
    expect(deviceKind("Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 Chrome/126 Safari/537.36", true, 1280)).toBe("tablet");
    expect(deviceKind("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15", true, 1366)).toBe("tablet");
    expect(deviceKind("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36 Edg/126", false, 1920)).toBe("pc");
  });
});
