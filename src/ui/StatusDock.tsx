import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "./motion";

/**
 * Where the statuses that come and go sit (a fighter's health, a ride's
 * speed, the heat): one column centred just under the top bar, wherever
 * that bar ends on this screen, so they never cover its buttons (the
 * world's name, the admin's) or each other. App mounts the dock once;
 * anything that wants a place in it wraps itself in <Docked>.
 *
 * Anything else that hangs under the top bar in the middle of a narrow
 * screen (a guide's Talk to pill) marks itself `data-seiza-dock-clear`,
 * and the dock goes under it, gliding there, rather than over it.
 */
const DOCK_ID = "seiza-status-dock";

export function StatusDock() {
  const [top, setTop] = useState(64);
  useEffect(() => {
    const bar = document.querySelector("[data-seiza-topbar]");
    if (!bar) return;
    const place = () => {
      let next = Math.round(bar.getBoundingClientRect().bottom) + 8;
      // The dock's band: its own width, or a fighter's bars' if it's empty.
      const half = Math.max(document.getElementById(DOCK_ID)?.offsetWidth ?? 0, 250) / 2 + 6;
      const mid = innerWidth / 2;
      for (const el of document.querySelectorAll<HTMLElement>("[data-seiza-dock-clear]")) {
        const r = el.getBoundingClientRect();
        if (r.height > 0 && r.right > mid - half && r.left < mid + half && r.top < next + 40) next = Math.max(next, Math.round(r.bottom) + 6);
      }
      setTop(next);
    };
    const watch = new ResizeObserver(place);
    watch.observe(bar);
    addEventListener("resize", place);
    // Pills come and go with no event to hear (a guide in reach, or not): a cheap look twice a second.
    const timer = setInterval(place, 500);
    place();
    return () => {
      watch.disconnect();
      clearInterval(timer);
      removeEventListener("resize", place);
    };
  }, []);
  return (
    <div
      id={DOCK_ID}
      style={{ position: "fixed", top, transition: "top 220ms cubic-bezier(0.2, 0.9, 0.3, 1)", left: "50%", transform: "translateX(-50%)", width: "max-content", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, zIndex: 26, pointerEvents: "none", maxWidth: "calc(100vw - 24px)" }}
    />
  );
}

/** A place in the dock, by `order` (lower first). It rises in (motion.ts). */
export function Docked({ order = 0, children }: { order?: number; children: ReactNode }) {
  const [dock, setDock] = useState<HTMLElement | null>(null);
  useEffect(() => setDock(document.getElementById(DOCK_ID)), []);
  if (!dock) return null;
  const m = motion("rise");
  return createPortal(<div className={m.className} style={{ ...m.style, order, display: "flex", justifyContent: "center" }}>{children}</div>, dock);
}
