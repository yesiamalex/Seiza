/**
 * The kind of device this page is on, for the research counts (one word,
 * nothing more): a headset's own browser (a Quest's, a Pico's, Wolvic, Vision
 * Pro), a phone, a tablet, or a computer. From the browser's own name and
 * whether its pointer is a finger. Nothing about the device beyond that.
 */
export const DEVICES = ["vr", "phone", "tablet", "pc"] as const;
export type DeviceKind = (typeof DEVICES)[number];

export function deviceKind(ua = typeof navigator === "undefined" ? "" : navigator.userAgent, coarse = typeof matchMedia === "undefined" ? false : matchMedia("(pointer: coarse)").matches, longSide = typeof screen === "undefined" ? 0 : Math.max(screen.width, screen.height)): DeviceKind {
  if (/OculusBrowser|Quest|Pico|Wolvic|VisionOS|Apple Vision|\bVR\b/i.test(ua)) return "vr";
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  if (/iPhone|iPod|Mobi|Android/i.test(ua)) return "phone";
  // A touch screen with no phone's name: a big one is a tablet (an iPad asking for the desktop site), a small one a phone.
  if (coarse) return longSide >= 1000 ? "tablet" : "phone";
  return "pc";
}
