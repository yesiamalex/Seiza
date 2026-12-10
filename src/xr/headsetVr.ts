import { useEffect, useState } from "react";
import { isHeadsetBrowser } from "../ui/useMediaQuery";

/**
 * Whether this page is open in a headset's own browser that can go into
 * VR: where arriving offers "into VR, or stay on the screen" (Arrival.tsx).
 * A computer with a PC headset plugged in can go into VR too, but whoever
 * is at it is looking at a monitor, so it isn't asked there.
 */
export function useHeadsetVr(): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => {
    if (!isHeadsetBrowser() || typeof navigator === "undefined" || !navigator.xr) return;
    let live = true;
    navigator.xr
      .isSessionSupported("immersive-vr")
      .then((yes) => live && setCan(yes))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return can;
}
