/**
 * Eased entrances and exits for the modals and toasts: a card that rises
 * and settles in with a touch of overshoot, then sinks and fades out, so
 * it never just blinks on or off. One stylesheet for all of them, added
 * once. With reduced motion asked for, only a short fade is left.
 *
 * The centred modals keep their translate(-50%, -50%) in the keyframes, so
 * the animation moves them around their centre without unpinning them.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";

const CSS = `
@keyframes seiza-modal-in { from { opacity: 0; transform: translate(-50%, -46%) scale(0.94); } to { opacity: 1; transform: translate(-50%, -50%) scale(1); } }
@keyframes seiza-modal-out { from { opacity: 1; transform: translate(-50%, -50%) scale(1); } to { opacity: 0; transform: translate(-50%, -48%) scale(0.97); } }
@keyframes seiza-rise-in { from { opacity: 0; transform: translateY(10px) scale(0.96); } to { opacity: 1; transform: none; } }
@keyframes seiza-toast-in { 0% { opacity: 0; transform: translate(-50%, -18px) scale(0.9); } 70% { opacity: 1; transform: translate(-50%, 2px) scale(1.02); } 100% { opacity: 1; transform: translate(-50%, 0) scale(1); } }
@keyframes seiza-toast-out { from { opacity: 1; transform: translate(-50%, 0); } to { opacity: 0; transform: translate(-50%, -12px); } }
@keyframes seiza-backdrop-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes seiza-backdrop-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes seiza-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes seiza-fade-out { from { opacity: 1; } to { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .seiza-motion-in { animation: seiza-fade 120ms ease-out both !important; }
  .seiza-motion-out { animation: seiza-fade-out 120ms ease-in both !important; }
}
`;

let added = false;
function addStyles() {
  if (added || typeof document === "undefined") return;
  added = true;
  const style = document.createElement("style");
  style.dataset.seiza = "motion";
  style.textContent = CSS;
  document.head.appendChild(style);
}

/** In with a little overshoot; out quicker, eased in. */
const IN = "cubic-bezier(0.2, 0.9, 0.3, 1.12)";
const OUT = "cubic-bezier(0.4, 0, 1, 1)";
export const EXIT_MS = 170;

export type Motion = "modal" | "toast" | "backdrop" | "rise";

/** A style and class for an element coming in, or (closing) going out. */
export function motion(kind: Motion, closing = false, delayMs = 0): { style: CSSProperties; className: string } {
  addStyles();
  const name = kind === "rise" ? "seiza-rise" : `seiza-${kind}`;
  const animation = closing ? `${name === "seiza-rise" ? "seiza-fade" : name}-out ${EXIT_MS}ms ${OUT} both` : `${name}-in ${kind === "toast" ? 420 : kind === "backdrop" ? 200 : 280}ms ${kind === "backdrop" ? "ease-out" : IN} ${delayMs}ms both`;
  return { style: { animation }, className: closing ? "seiza-motion-out" : "seiza-motion-in" };
}

/**
 * Keeps something mounted a moment after it's closed, so it can play its
 * way out: [mounted, closing]. And the last thing it showed, so a card
 * whose content has already gone (the catch, once you've cast again) still
 * has something to fade.
 */
export function usePresence<T>(open: boolean, value?: T): [boolean, boolean, T | undefined] {
  const [mounted, setMounted] = useState(open);
  const last = useRef(value);
  if (open) last.current = value;
  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const timer = setTimeout(() => setMounted(false), EXIT_MS);
    return () => clearTimeout(timer);
  }, [open]);
  return [open || mounted, !open && mounted, last.current];
}
