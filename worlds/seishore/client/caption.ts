// A caption for what you're doing (praying, a fortune, an order): Japanese
// first, English under it, for a few seconds (the Hud shows it).
import { useSyncExternalStore } from "react";
import { sayInHeadset } from "../../../src/xr/notice";

let caption: { ja: string; en: string } | null = null;
let captionTimer = 0;
const captionListeners = new Set<() => void>();

export function showCaption(ja: string, en: string, seconds = 3) {
  caption = { ja, en };
  // And in view in a headset, where the page's caption can't be seen.
  sayInHeadset({ title: ja, sub: en, seconds: Math.max(3, seconds) });
  window.clearTimeout(captionTimer);
  captionTimer = window.setTimeout(() => {
    caption = null;
    captionListeners.forEach((l) => l());
  }, seconds * 1000);
  captionListeners.forEach((l) => l());
}

export const useCaption = () =>
  useSyncExternalStore(
    (l) => {
      captionListeners.add(l);
      return () => captionListeners.delete(l);
    },
    () => caption,
    () => null
  );
