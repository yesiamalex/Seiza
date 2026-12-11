/**
 * The right thumb's buttons, in one place with one look: Fantasy's attack
 * and guard, a ride's bell and Get off, fishing's Cast. Each used to place
 * itself (its own corner, its own size, its own "if that one's there too,
 * go higher"), so two modes at once stacked on each other, and over the
 * menus. Now each is a row in one column over the jump buttons (lowest
 * `order` nearest them), drawn with `actionButtonStyle` (and the
 * `seiza-round` press, GlobalStyles), and the whole
 * column steps aside while a menu panel is open, or a phone's menu drawer.
 * The touch-screen twin of StatusDock, which does the same for statuses
 * at the top. App mounts it once.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { JUMP_COLUMN_HEIGHT_CSS, TOUCH_WRAPPER_BOTTOM_OFFSET_PX } from "../player/touchControlsMetrics";
import { motion, usePresence } from "./motion";

const DOCK_ID = "seiza-action-dock";

/** A main action (attack, bell, Cast) and a lesser one beside it (guard, Get off). */
const SIZE = { primary: "clamp(48px, 11vh, 64px)", secondary: "clamp(40px, 8.5vh, 50px)" } as const;

const BOTTOM = `(env(safe-area-inset-bottom, 0px) + ${TOUCH_WRAPPER_BOTTOM_OFFSET_PX}px + ${JUMP_COLUMN_HEIGHT_CSS} + 40px)`;

export function ActionDock() {
  return (
    <>
      <style>{`
        #${DOCK_ID} { transition: opacity 160ms ease, visibility 160ms; }
        /* A menu panel open, or a phone's drawer of controls: out of their way. */
        body:has(.seiza-popover) #${DOCK_ID}, body[data-seiza-drawer-open] #${DOCK_ID} { opacity: 0; visibility: hidden; }
        /* Held upright, never up over the controls' launcher (the tab at the
           right edge's middle, HUD.tsx): on a short phone with several at
           once (a boat's horn and fishing's Cast), the rows past it go in a
           second column to their left instead. */
        @media (orientation: portrait) { #${DOCK_ID} { max-height: calc(50dvh - 34px - ${BOTTOM}); } }
      `}</style>
      <div
        id={DOCK_ID}
        style={{
          position: "fixed",
          right: "calc(16px + env(safe-area-inset-right, 0px))",
          // Over the jump column and the frame-rate readout above it.
          bottom: `calc${BOTTOM}`,
          display: "flex",
          flexDirection: "column-reverse",
          flexWrap: "wrap-reverse",
          alignContent: "flex-start",
          columnGap: 10,
          alignItems: "flex-end",
          gap: 10,
          zIndex: 26,
          pointerEvents: "none",
        }}
      />
    </>
  );
}

/** A row in the column, by `order` (lowest nearest the jump buttons); its
 *  children left to right. It rises in, and with `show` false fades out
 *  (motion.ts, as the modals and toasts do) rather than blinking away. */
export function Action({ order = 0, show = true, children }: { order?: number; show?: boolean; children: ReactNode }) {
  const [dock, setDock] = useState<HTMLElement | null>(null);
  useEffect(() => setDock(document.getElementById(DOCK_ID)), []);
  const [mounted, closing] = usePresence(show);
  if (!dock || !mounted) return null;
  const m = motion("rise", closing);
  return createPortal(
    <div className={m.className} style={{ ...m.style, order, display: "flex", alignItems: "center", gap: 10, pointerEvents: closing ? "none" : undefined }}>
      {children}
    </div>,
    dock
  );
}

/** Every action button: round, dark glass, ringed and lit in its mode's colour. `fill` is under the glass (a charge's sweep). */
export function actionButtonStyle(color: string, size: keyof typeof SIZE = "primary", fill?: string): CSSProperties {
  return {
    width: SIZE[size],
    height: SIZE[size],
    flexShrink: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
    borderRadius: "50%",
    color,
    background: fill ?? "rgba(16,17,22,0.82)",
    border: `2px solid ${color}`,
    boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
    fontFamily: "system-ui, sans-serif",
    fontSize: 10.5,
    fontWeight: 800,
    whiteSpace: "nowrap",
    cursor: "pointer",
    touchAction: "none",
    userSelect: "none",
    WebkitUserSelect: "none",
    pointerEvents: "auto",
  };
}
