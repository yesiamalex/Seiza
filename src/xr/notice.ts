/**
 * A few words said in view in a headset, where the page's toasts and
 * captions can't be seen: "Someone's already in that seat", a fortune at
 * the shrine, a trophy earned. Anything can say one, from the page or from
 * a world's code; the headset menu (XrHud.tsx) shows the latest for a few
 * seconds, ahead and a little low, then lets it go. Outside a headset it's
 * kept but never drawn, so callers needn't check.
 */
import { useSyncExternalStore } from "react";

export interface HeadsetNote {
  /** The main line (wrapped, up to three lines). */
  title: string;
  /** A small line over it, in the accent colour ("Trophy earned · Gold"). */
  kicker?: string;
  /** A quieter line under it (the English under a Japanese caption). */
  sub?: string;
  /** The rim and kicker's colour, and a colour to wash in from the left. */
  accent?: string;
  wash?: string;
  /** How long it stays (default 6 s). */
  seconds?: number;
  /** A buzz in both hands as it comes (a trophy). */
  buzz?: boolean;
}

let current: (HeadsetNote & { at: number }) | null = null;
const listeners = new Set<() => void>();

/** Says it in view, if a headset's on (replacing whatever was said before). */
export function sayInHeadset(note: HeadsetNote) {
  current = { ...note, at: performance.now() };
  for (const listener of listeners) listener();
}

/** Takes it back early (a caption whose moment has passed). */
export function clearHeadsetNote() {
  if (!current) return;
  current = null;
  for (const listener of listeners) listener();
}

export function useHeadsetNote() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => null
  );
}
