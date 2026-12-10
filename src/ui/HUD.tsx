import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { WorldTitle } from "./WorldName";
import { closeAllMenus } from "./exclusiveMenu";
import { panelStyle } from "./styles";
import { ChevronRightIcon, CloseIcon, MenuIcon, SignalIcon, SignalOffIcon } from "./icons";
import type { ConnectionState } from "../multiplayer/useRoomSocket";
import { TOUCH_CONTROLS_CLEARANCE_CSS, TOUCH_CONTROLS_RIGHT_CLEARANCE_CSS, TOUCH_CONTROLS_SIDE_CLEARANCE_CSS } from "../player/touchControlsMetrics";
import { useMediaQuery } from "./useMediaQuery";
import { L, useLang } from "../i18n/lang";

interface HUDProps {
  connectionState: ConnectionState;
  worldName: string;
  topRight?: ReactNode;
  /** Replaces the default world-name/connection pill entirely when
   *  given — used to make that pill double as the participant-roster
   *  trigger (see ParticipantRoster.tsx and App.tsx) without this
   *  component needing to know anything about rosters or admin status
   *  itself. Pointer events on it are the caller's responsibility, same
   *  as topRight. */
  topLeft?: ReactNode;
  /** Reserve room at the bottom for the on-screen D-pad/jump controls so
   *  the control bar doesn't sit underneath them on phones. */
  touchControlsVisible?: boolean;
  /** In edit mode: a collapsed drawer's button turns green, so a
   *  minimised edit session is never invisible. */
  editing?: boolean;
  children?: ReactNode;
}

const STATUS_LABEL: Record<ConnectionState, string> = {
  connected: "connected",
  connecting: "connecting…",
  reconnecting: "reconnecting…",
  away: "away",
};

/** The dock's own look, shared by the bar and the landscape bottom drawer. */
const BAR_STYLE: React.CSSProperties = {
  pointerEvents: "auto",
  flexWrap: "nowrap",
  gap: 2,
  alignItems: "center",
  // Keeps the glass layer's z-index:-1 inside the bar without making the
  // bar a containing block for its fixed panels.
  isolation: "isolate",
  border: "1px solid rgba(255,255,255,0.09)",
  borderRadius: 16,
  padding: 5,
  boxShadow: "0 10px 30px rgba(0,0,0,0.38)",
  boxSizing: "border-box",
};

/** The round button that opens and closes either drawer. */
const LAUNCHER_STYLE: React.CSSProperties = {
  pointerEvents: "auto",
  width: 44,
  height: 44,
  flexShrink: 0,
  display: "grid",
  placeItems: "center",
  borderRadius: 14,
  background: "rgba(16,17,22,0.84)",
  backdropFilter: "blur(10px)",
  WebkitBackdropFilter: "blur(10px)",
  border: "1px solid rgba(255,255,255,0.12)",
  color: "white",
  boxShadow: "0 10px 30px rgba(0,0,0,0.38)",
  cursor: "pointer",
  padding: 0,
};

/** A collapsed drawer's button while edit mode is on: the Edit button's
 *  own green, since that button is hidden in the drawer with it. */
const LAUNCHER_EDITING_STYLE: React.CSSProperties = {
  background: "rgba(36,78,50,0.92)",
  border: "1px solid rgba(124,255,158,0.6)",
  color: "#c8ffd6",
};

/**
 * Drops the bar's labels whenever its buttons don't fit on one row, at any
 * screen width. The 960px media query alone missed wide-but-crowded bars
 * (a Quest browser window, a tablet with voice, megaphone and "Stand up"
 * all showing), where the row outgrew the bar and the text ran out past
 * its edge. Each check takes the labels back out of hiding, reads the
 * natural width and re-hides them in the same frame, so it never flickers
 * and the labels return as soon as there is room again.
 */
function useFitLabels(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = ref.current;
    if (!active || !bar) return;
    let frame = 0;
    // In the row, not floating over it: a panel open from a button (the
    // chat, the gestures) is positioned out of the flow, and counting the
    // buttons inside it, or its width, made a roomy bar on a PC think it
    // was full and drop its labels.
    const inFlow = (el: HTMLElement) => {
      for (let e: HTMLElement | null = el; e && e !== bar; e = e.parentElement) {
        const position = getComputedStyle(e).position;
        if (position === "absolute" || position === "fixed") return false;
      }
      return el.offsetParent !== null;
    };
    const px = (v: string) => parseFloat(v) || 0;
    const check = () => {
      frame = 0;
      const parent = bar.parentElement;
      if (!parent) return;
      // What the row needs with every label shown in full, measured as it is
      // (labels mid-animation included) without changing anything: no
      // flicker, and the labels can ease in and out.
      const style = getComputedStyle(bar);
      let need = px(style.paddingLeft) + px(style.paddingRight) + px(style.borderLeftWidth) + px(style.borderRightWidth) + 6;
      let items = 0;
      for (const el of bar.querySelectorAll<HTMLElement>("button, .seiza-bar-divider")) {
        if (!inFlow(el)) continue;
        items++;
        need += el.offsetWidth;
        const label = el.querySelector<HTMLElement>(".seiza-bar-label");
        if (label && label.offsetParent !== null) need += label.scrollWidth - label.offsetWidth - Math.min(0, px(getComputedStyle(label).marginLeft));
      }
      need += px(style.columnGap) * Math.max(0, items - 1);
      // The room: the row it sits in, less anything beside it there (the
      // landscape bar's menu button).
      const row = getComputedStyle(parent);
      let room = parent.clientWidth - px(row.paddingLeft) - px(row.paddingRight);
      // (Only the sibling's own position: inFlow walks up to the bar, and
      // from outside it would climb to the HUD's absolute root and wrongly
      // count the menu button out, leaving the bar's end under it.)
      for (const sibling of Array.from(parent.children) as HTMLElement[]) {
        const position = getComputedStyle(sibling).position;
        if (sibling !== bar && sibling.offsetParent !== null && position !== "absolute" && position !== "fixed") room -= sibling.offsetWidth + px(row.columnGap);
      }
      // A little give either way, so a bar right at the edge doesn't flip.
      const tight = bar.hasAttribute("data-tight");
      const next = tight ? need > room - 12 : need > room;
      if (next !== tight) bar.toggleAttribute("data-tight", next);
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    const resize = new ResizeObserver(soon);
    resize.observe(bar);
    if (bar.parentElement) resize.observe(bar.parentElement);
    // Buttons appear, disappear and change their text (Voice → Mute…).
    const mutate = new MutationObserver(soon);
    mutate.observe(bar, { childList: true, subtree: true, characterData: true });
    window.addEventListener("resize", soon);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      resize.disconnect();
      mutate.disconnect();
      window.removeEventListener("resize", soon);
    };
  }, [active]);
  return ref;
}

/** How long the landscape bar takes to fold away before it is hidden. */
const BAR_CONCEAL_MS = 200;

/** Gap between the open drawer and anything that steps aside for it
 *  (its own launcher tab, docked popovers). */
const DRAWER_GAP_PX = 8;
/** The drawer's distance from the right edge of the screen. */
const DRAWER_EDGE_PX = 10;

export function HUD({ connectionState, worldName, topRight, topLeft, touchControlsVisible, editing = false, children }: HUDProps) {
  useLang();
  const connected = connectionState === "connected";

  // Portrait phones get a drawer on the right edge. A landscape phone is
  // too short for a vertical drawer (~300px of world under the browser
  // chrome), so it gets a collapsible bar along the bottom instead (see
  // `bottomDrawer`). Both start closed, so the world is what you see.
  const isCompact = useMediaQuery("(max-width: 640px)");
  const isShort = useMediaQuery("(max-height: 520px)");
  const bottomDrawer = Boolean(touchControlsVisible) && !isCompact && isShort;
  const [drawerOpen, setDrawerOpenState] = useState(false);
  const [drawerWidth, setDrawerWidth] = useState(0);
  // Whichever bottom bar is on screen keeps its labels only while they fit.
  const barRef = useFitLabels(!isCompact && !bottomDrawer);
  const landscapeBarRef = useFitLabels(!isCompact && bottomDrawer);
  // Collapsing a drawer takes its panels with it, rather than leaving a
  // chat or gesture panel floating with nothing it belongs to.
  const setDrawerOpen = useCallback((open: boolean) => {
    if (!open) closeAllMenus();
    setDrawerOpenState(open);
  }, []);

  // The landscape bar stays laid out for a moment after closing, so it
  // can play its closing animation before it goes to display:none.
  const [barShown, setBarShown] = useState(false);
  useEffect(() => {
    if (drawerOpen) {
      setBarShown(true);
      return;
    }
    const timer = window.setTimeout(() => setBarShown(false), BAR_CONCEAL_MS);
    return () => window.clearTimeout(timer);
  }, [drawerOpen]);

  // A phone's drawer of controls open: the thumb's action buttons
  // (ActionDock) step aside, as they would sit on it.
  useEffect(() => {
    document.body.toggleAttribute("data-seiza-drawer-open", isCompact && drawerOpen);
    return () => document.body.removeAttribute("data-seiza-drawer-open");
  }, [isCompact, drawerOpen]);

  // Switching layouts (rotating the phone, docking a keyboard) starts the
  // new layout closed, instead of carrying the other one's open flag over.
  useEffect(() => {
    setDrawerOpenState(false);
  }, [isCompact, bottomDrawer]);

  // Where the bar sits relative to the D-pad.
  //
  // It used to be stacked *above* the pad, with the pad's full height
  // reserved under it. On a landscape phone that reservation is most of
  // the screen, which is what kept the bar "floating in the middle" no
  // matter how the reservation was tuned. Now it sits on the bottom row
  // *between* the pad and the jump button, and the room it gives up is
  // horizontal (where a landscape screen has plenty) instead of vertical.
  // In drawer mode there is no bottom bar at all, so nothing is reserved.
  const besidePad = Boolean(touchControlsVisible) && !isCompact;
  // The bar is fitted between the pad and the jump column, each side
  // reserving only its own controls' width (less the root's 16px padding).
  const bottomRowStyle: React.CSSProperties = {
    alignSelf: "stretch",
    display: "flex",
    justifyContent: "center",
    minWidth: 0,
    boxSizing: "border-box",
    paddingLeft: besidePad ? `calc(${TOUCH_CONTROLS_SIDE_CLEARANCE_CSS} - 16px)` : 0,
    paddingRight: besidePad ? `calc(${TOUCH_CONTROLS_RIGHT_CLEARANCE_CSS} - 16px)` : 0,
  };
  // Docked popovers on a portrait phone open above the D-pad.
  const popoverBottom = touchControlsVisible
    ? `calc(16px + env(safe-area-inset-bottom, 0px) + ${TOUCH_CONTROLS_CLEARANCE_CSS})`
    : "calc(16px + env(safe-area-inset-bottom, 0px))";
  const drawerClearance = DRAWER_EDGE_PX + drawerWidth + DRAWER_GAP_PX;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        padding: 16,
        paddingTop: "calc(12px + env(safe-area-inset-top, 0px))",
        paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        alignItems: "center",
        fontFamily: "system-ui, sans-serif",
        color: "white",
        // Consumed by the docked-popover rules below: on a portrait phone
        // panels open above the D-pad, and step aside for the drawer while
        // it's open instead of opening underneath it.
        ["--seiza-popover-bottom" as string]: popoverBottom,
        // (Clear of the drawer and of its hide tab beside it, which sat over
        // the panel's right edge.)
        ["--seiza-popover-right" as string]: isCompact && drawerOpen ? `${drawerClearance + 44 + DRAWER_GAP_PX}px` : "12px",
      }}
    >
      <style>{`
        @keyframes seiza-popover-in { from { opacity: 0; transform: translateX(-50%) translateY(8px) scale(0.96); } to { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); } }
        @keyframes seiza-popover-dock-in { from { opacity: 0; transform: translateY(8px) scale(0.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes seiza-popover-down-in { from { opacity: 0; transform: translateY(-8px) scale(0.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
        .seiza-popover { animation: seiza-popover-in var(--seiza-slow, 360ms) var(--seiza-ease, ease-out) both; }
        /* Panels whose trigger sits at the top of the screen (the avatar
           menu) open downward. Opening upward from there is what made the
           avatar panel run off the top of the viewport. */
        .seiza-popover-down { animation: seiza-popover-down-in var(--seiza-slow, 360ms) var(--seiza-ease, ease-out) both; transform-origin: top right; }
        /* Same downward behaviour for a trigger in the top-*left* corner
           (the world-name pill / participant roster): only the growth
           origin differs. */
        .seiza-popover-down--left { transform-origin: top left; }
        @media (prefers-reduced-motion: reduce) { .seiza-popover, .seiza-popover-down { animation: none !important; } }
        /* Popovers are absolutely positioned relative to their own
           trigger. On a narrow screen a trigger near the edge puts its
           panel partly off-screen, so they dock to the viewport instead:
           bottom-bar panels above the bar (and the D-pad), top panels
           below the top bar. !important because the base positioning
           comes from inline styles, which a class rule can't override. */
        @media (max-width: 640px) {
          .seiza-popover {
            position: fixed !important;
            left: 12px !important;
            right: var(--seiza-popover-right, 12px) !important;
            bottom: var(--seiza-popover-bottom, 96px) !important;
            top: auto !important;
            width: auto !important;
            max-width: none !important;
            transform: none !important;
            /* Stops under the top bar and the guide's Talk to pill beneath it. */
            max-height: calc(100svh - var(--seiza-popover-bottom, 96px) - 116px - env(safe-area-inset-top, 0px)) !important;
            overflow-y: auto !important;
            animation: seiza-popover-dock-in var(--seiza-slow, 360ms) var(--seiza-ease, ease-out) both;
          }
          .seiza-popover-down {
            position: fixed !important;
            left: 12px !important;
            right: var(--seiza-popover-right, 12px) !important;
            top: calc(60px + env(safe-area-inset-top, 0px)) !important;
            bottom: auto !important;
            width: auto !important;
            max-width: none !important;
            max-height: calc(100svh - 60px - env(safe-area-inset-top, 0px) - 16px) !important;
            overflow-y: auto !important;
          }
        }
        /* A short screen (a phone on its side) scrolls the top-right
           cluster sideways (GlobalStyles), and a scrolling box clips what
           hangs out of it: a top panel anchored under its trigger (the
           Avatar menu) opened clipped away to nothing, so the button seemed
           dead. On a short screen they dock to the screen too, under the
           top bar, on their own side. */
        @media (max-height: 520px) {
          .seiza-popover-down {
            position: fixed !important;
            top: calc(56px + env(safe-area-inset-top, 0px)) !important;
            right: calc(12px + env(safe-area-inset-right, 0px)) !important;
            left: auto !important;
            bottom: auto !important;
            width: min(360px, calc(100vw - 24px)) !important;
            max-width: none !important;
            max-height: calc(100dvh - 64px - env(safe-area-inset-top, 0px)) !important;
            overflow-y: auto !important;
          }
          .seiza-popover-down--left {
            left: calc(12px + env(safe-area-inset-left, 0px)) !important;
            right: auto !important;
          }
        }
        /* A landscape phone is wide enough for the bar but far too short
           for a panel anchored to its trigger: centred above a button it
           runs off the top. Centred above the bar it sat in the middle of
           the view, so it docks to the right instead, above the bar and
           clear of the jump column, leaving the middle of the world open
           (and the left to the D-pad and a guide's chat). */
        @media (min-width: 641px) and (max-height: 520px) {
          .seiza-popover {
            position: fixed !important;
            left: auto !important;
            right: calc(${TOUCH_CONTROLS_RIGHT_CLEARANCE_CSS} + env(safe-area-inset-right, 0px)) !important;
            top: auto !important;
            bottom: calc(76px + env(safe-area-inset-bottom, 0px)) !important;
            transform: none !important;
            max-width: min(360px, calc(100vw - ${TOUCH_CONTROLS_RIGHT_CLEARANCE_CSS} - ${TOUCH_CONTROLS_SIDE_CLEARANCE_CSS})) !important;
            max-height: calc(100svh - 76px - env(safe-area-inset-bottom, 0px) - 60px - env(safe-area-inset-top, 0px)) !important;
            overflow-y: auto !important;
            transform-origin: bottom right;
            animation: seiza-popover-dock-in var(--seiza-slow, 360ms) var(--seiza-ease, ease-out) both;
          }
        }
        /* Desktop/tablet horizontal bar. Two things here used to be wrong
           together and produced the "bottom bar isn't centred / looks
           squeezed" report on mid-width screens:

           1. a width:100% rule stretched the bar's own background across
              the whole screen, so it stopped reading as a centred pill.
              It is a flex item in a centre-aligned column, so without it
              the bar shrink-wraps its buttons and centres itself.
           2. justify-content:flex-start applied whether or not the
              content actually overflowed, left-aligning rows that had
              plenty of room to be centred.

           "safe center" fixes both: it centres when there is room and
           falls back to start alignment only when centring would push the
           overflowing edge out of reach. The plain flex-start declaration
           before it is the fallback for engines without "safe", where
           start alignment is the safer of the two.

           The bar must NOT be a scroll container (no overflow), and must
           not carry transform/filter/backdrop-filter itself. Its panels
           are its descendants: overflow-x:auto silently turns overflow-y
           into auto too and clips every panel to the bar's own height,
           and a transform or backdrop-filter makes the bar the containing
           block for their position:fixed docking. Both made panels "open"
           invisibly. The frosted glass lives on .seiza-dock-glass, a
           sibling layer behind the buttons. */
        .seiza-control-bar {
          position: relative;
          justify-content: flex-start;
          justify-content: safe center;
        }
        .seiza-dock-glass {
          position: absolute;
          inset: 0;
          z-index: -1;
          border-radius: inherit;
          background: rgba(16,17,22,0.78);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          pointer-events: none;
        }
        /* The same element in drawer mode: a single vertical column with
           its dividers laid flat. Groups that lay their buttons out in a
           row (voice + video) are turned into columns too, otherwise they
           made the drawer two buttons wide. */
        .seiza-control-bar--drawer {
          flex-direction: column;
          align-items: stretch;
          justify-content: flex-start;
        }
        .seiza-control-bar--drawer > div:not(.seiza-bar-divider):not(.seiza-dock-glass) {
          flex-direction: column !important;
          align-items: stretch !important;
          gap: 2px !important;
        }
        .seiza-control-bar--drawer .seiza-bar-btn {
          justify-content: center;
          padding: 11px 12px !important;
        }
        .seiza-control-bar--drawer .seiza-bar-divider {
          width: 100% !important;
          height: 1px !important;
          align-self: stretch;
          margin: 2px 0 !important;
        }
        /* Buttons in the dock have no chrome of their own until you touch
           them — see barButtonStyle in styles.ts. */
        .seiza-bar-btn {
          transition: background-color 160ms var(--seiza-ease, ease-out), border-color 160ms var(--seiza-ease, ease-out);
        }
        .seiza-bar-btn:hover:not(:disabled) { background: rgba(255,255,255,0.11); }
        .seiza-bar-btn:focus-visible { outline: 2px solid rgba(232,195,122,0.8); outline-offset: 1px; }
        .seiza-bar-btn:disabled { opacity: 0.45; cursor: default; }
        .seiza-bar-divider {
          width: 1px;
          align-self: stretch;
          margin: 4px 2px;
          background: rgba(255,255,255,0.12);
          flex-shrink: 0;
        }
        /* Collapse to icons before the row ever has to wrap. The button
           keeps its accessible name from aria-label/title. */
        /* Labels fold away to icons only when the bar can't fit them (useFitLabels
           measures it), on any screen, easing shut and open rather than
           popping. (A fixed 960px cut-off dropped them on a PC window with
           plenty of room.) The negative margin takes back the icon's gap. */
        .seiza-bar-label {
          display: inline-block;
          max-width: 14em;
          overflow: hidden;
          white-space: nowrap;
          vertical-align: middle;
          opacity: 1;
          transition: max-width 260ms var(--seiza-ease, ease-out), opacity 200ms var(--seiza-ease, ease-out), margin-left 260ms var(--seiza-ease, ease-out);
        }
        .seiza-control-bar[data-tight] .seiza-bar-label { max-width: 0; opacity: 0; margin-left: -7px; }
        /* The portrait drawer stays a column of icons, as it was. */
        .seiza-control-bar--drawer .seiza-bar-label { display: none; }
        @media (prefers-reduced-motion: reduce) { .seiza-bar-label { transition: none; } }
        /* Your screen going out (MediaControls' LiveDot). */
        .seiza-live-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #ff5a5a; animation: seiza-live 1.6s ease-in-out infinite; }
        @keyframes seiza-live { 0%, 100% { box-shadow: 0 0 0 0 rgba(255,90,90,0.55); } 50% { box-shadow: 0 0 0 4px rgba(255,90,90,0); } }
        @media (prefers-reduced-motion: reduce) { .seiza-live-dot { animation: none; } }
        /* MediaControls' "you're muted" nudge: rises in, gone on its own. */
        .seiza-muted-nudge { animation: seiza-nudge-in 220ms var(--seiza-ease, ease-out); }
        @keyframes seiza-nudge-in { from { opacity: 0; transform: translateY(6px); } }
        @media (prefers-reduced-motion: reduce) { .seiza-muted-nudge { animation: none; } }
        /* A landscape phone's bar sits between the pad and the jump
           button, where every pixel counts: icon buttons a little tighter. */
        @media (max-height: 520px) {
          .seiza-control-bar:not(.seiza-control-bar--drawer) .seiza-bar-btn { padding: 7px 8px !important; }
        }
        /* Animates right/opacity rather than transform: a transform on
           the drawer would capture its fixed-position panels again. */
        .seiza-drawer {
          transition: right 240ms var(--seiza-ease, ease-out), opacity 240ms var(--seiza-ease, ease-out), visibility 0s linear 240ms;
        }
        .seiza-drawer[data-open="true"] {
          transition: right 240ms var(--seiza-ease, ease-out), opacity 240ms var(--seiza-ease, ease-out), visibility 0s;
        }
        /* The landscape bar opens out of its menu button and folds back
           into it. A clip rather than a transform: a transform would make
           the bar the containing block for its fixed-position panels.
           The reveal fills backwards only: a clip left in place after it
           would cut off the panels that open out of the bar. */
        .seiza-bar-reveal { animation: seiza-bar-reveal 240ms var(--seiza-ease, ease-out) backwards; }
        .seiza-bar-conceal { animation: seiza-bar-conceal ${BAR_CONCEAL_MS}ms var(--seiza-ease, ease-out) both; }
        @keyframes seiza-bar-reveal {
          from { clip-path: inset(0 0 0 100% round 16px); opacity: 0; }
          to { clip-path: inset(0 0 0 0 round 16px); opacity: 1; }
        }
        @keyframes seiza-bar-conceal {
          from { clip-path: inset(0 0 0 0 round 16px); opacity: 1; }
          to { clip-path: inset(0 0 0 100% round 16px); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .seiza-bar-btn, .seiza-drawer { transition: none; }
          .seiza-bar-reveal, .seiza-bar-conceal { animation: none; }
        }
      `}</style>
      {/* Relative so a top-bar control can centre itself on the screen
          (AdminButton) rather than wherever space-between puts it. */}
      <div data-seiza-topbar style={{ position: "relative", width: "100%", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        {topLeft ?? (
          <div style={{ ...panelStyle, padding: "6px 12px", fontSize: 13, display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <WorldTitle name={worldName} />
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, opacity: 0.85, flexShrink: 0 }}>
              {connected ? <SignalIcon size={14} /> : <SignalOffIcon size={14} />}
              <span data-seiza-statuslabel>{STATUS_LABEL[connectionState]}</span>
            </span>
          </div>
        )}
        {topRight && <div data-seiza-topright style={{ display: "flex", minWidth: 0 }}>{topRight}</div>}
      </div>

      {isCompact ? (
        <ControlDrawer open={drawerOpen} onOpenChange={setDrawerOpen} onWidthChange={setDrawerWidth} launcherRight={drawerClearance} editing={editing}>
          {children}
        </ControlDrawer>
      ) : bottomDrawer ? (
        // Landscape phone: the bar along the bottom, between the D-pad and
        // the jump button, collapsed to a single button until it's wanted.
        <div style={bottomRowStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, maxWidth: "100%", minWidth: 0 }}>
          <div
            ref={landscapeBarRef}
            className={`seiza-control-bar ${drawerOpen ? "seiza-bar-reveal" : "seiza-bar-conceal"}`}
            role="group"
            aria-label={L("World controls", "ワールドの操作")}
            aria-hidden={!drawerOpen}
            style={{
              ...BAR_STYLE,
              // display:none rather than unmounting, so each control keeps
              // its own state (an unread count, a half-typed message).
              display: drawerOpen || barShown ? "flex" : "none",
              minWidth: 0,
              ...(drawerOpen ? null : { pointerEvents: "none" }),
            }}
          >
            <div className="seiza-dock-glass" aria-hidden />
            {children}
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(!drawerOpen)}
            aria-expanded={drawerOpen}
            aria-label={drawerOpen ? L("Hide controls", "操作を隠す") : editing ? L("Show controls (editing)", "操作を表示(編集中)") : L("Show controls", "操作を表示")}
            style={{ ...LAUNCHER_STYLE, position: "relative", ...(editing && !drawerOpen ? LAUNCHER_EDITING_STYLE : null) }}
          >
            {drawerOpen ? <CloseIcon size={18} /> : <MenuIcon size={20} />}
          </button>
        </div>
        </div>
      ) : (
        <div style={bottomRowStyle}>
        <div
          ref={barRef}
          className="seiza-control-bar"
          style={{
            pointerEvents: "auto",
            display: "flex",
            // Never wraps. A second row was both ugly and a moving target:
            // the bar's height changed with how many controls were showing,
            // so everything anchored above it jumped.
            flexWrap: "nowrap",
            gap: 2,
            alignItems: "center",
            // Within the bottom row, which on touch screens already stops
            // short of the pad on the left and the jump button on the right.
            maxWidth: "100%",
            // Keeps the glass layer's z-index:-1 inside the bar without
            // making the bar a containing block for its fixed panels.
            isolation: "isolate",
            border: "1px solid rgba(255,255,255,0.09)",
            borderRadius: 16,
            padding: 5,
            boxShadow: "0 10px 30px rgba(0,0,0,0.38)",
            boxSizing: "border-box",
          }}
        >
          <div className="seiza-dock-glass" aria-hidden />
          {children}
        </div>
        </div>
      )}
    </div>
  );
}

/**
 * The phone layout for the control dock: a tab on the right edge that
 * slides a vertical panel of the same buttons in and out.
 *
 * Deliberately a real collapsible drawer rather than the persistent
 * right-edge strip a previous attempt used. A strip is still permanent
 * chrome eating a column of a small screen; the point of the drawer is
 * that a phone showing a 3D world should mostly be showing the world.
 *
 * The panel holds the same buttons as the bar, and their panels (chat,
 * gestures, edit…) render inside it, so it must not clip or capture
 * them: no overflow, no transform, no backdrop-filter on the panel
 * itself (see the .seiza-control-bar note in HUD's stylesheet). It is
 * centred with top/bottom/margin and slides with `right` instead.
 */
function ControlDrawer({
  open,
  onOpenChange,
  onWidthChange,
  launcherRight,
  editing,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onWidthChange: (width: number) => void;
  /** Where the launcher sits while open: just left of the panel. */
  launcherRight: number;
  editing: boolean;
  children?: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // Escape closes it, matching every other dismissible surface here.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // The panel's width depends on which controls are showing (stand up,
  // voice vs. mute…), so the launcher and docked panels measure it rather
  // than guessing a constant. Guessing is what left the launcher sitting
  // on top of the drawer's buttons.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const next = Math.ceil(panel.offsetWidth);
      setWidth(next);
      onWidthChange(next);
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, [onWidthChange]);

  return (
    <>
      {/* Tap-outside-to-close. Only while open, so the world stays fully
          interactive the rest of the time. */}
      {open && (
        <div
          onClick={() => onOpenChange(false)}
          aria-hidden
          style={{ position: "fixed", inset: 0, pointerEvents: "auto", zIndex: 18 }}
        />
      )}

      {/* The launcher tab. Stays mounted while the drawer is open so the
          control it belongs to never disappears from under a finger; it
          just flips to a close affordance. */}
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
        aria-label={open ? L("Close controls", "操作を閉じる") : editing ? L("Open controls (editing)", "操作を開く(編集中)") : L("Open controls", "操作を開く")}
        className="seiza-drawer"
        data-open="true"
        style={{
          position: "fixed",
          right: open ? `calc(env(safe-area-inset-right, 0px) + ${launcherRight}px)` : `calc(env(safe-area-inset-right, 0px) + ${DRAWER_EDGE_PX}px)`,
          top: 0,
          bottom: 0,
          margin: "auto 0",
          zIndex: 20,
          pointerEvents: "auto",
          width: 44,
          height: 44,
          display: "grid",
          placeItems: "center",
          borderRadius: 14,
          background: "rgba(16,17,22,0.84)",
          backdropFilter: "blur(10px)",
          WebkitBackdropFilter: "blur(10px)",
          border: "1px solid rgba(255,255,255,0.12)",
          color: "white",
          boxShadow: "0 10px 30px rgba(0,0,0,0.38)",
          cursor: "pointer",
          padding: 0,
          ...(editing && !open ? LAUNCHER_EDITING_STYLE : null),
        }}
      >
        {open ? <ChevronRightIcon size={20} /> : <MenuIcon size={20} />}
      </button>

      <div
        ref={panelRef}
        className="seiza-control-bar seiza-control-bar--drawer seiza-drawer"
        data-open={open}
        role="group"
        aria-label={L("World controls", "ワールドの操作")}
        aria-hidden={!open}
        style={{
          position: "fixed",
          // Parked just past the right edge when closed rather than
          // unmounted, so opening and closing animate symmetrically.
          right: open
            ? `calc(env(safe-area-inset-right, 0px) + ${DRAWER_EDGE_PX}px)`
            : `${-(width + 24)}px`,
          top: 0,
          bottom: 0,
          margin: "auto 0",
          height: "fit-content",
          opacity: open ? 1 : 0,
          // Nothing behind an invisible drawer should be catching taps.
          pointerEvents: open ? "auto" : "none",
          visibility: open ? "visible" : "hidden",
          zIndex: 19,
          display: "flex",
          gap: 2,
          border: "1px solid rgba(255,255,255,0.09)",
          borderRadius: 16,
          padding: 5,
          boxShadow: "0 10px 30px rgba(0,0,0,0.38)",
          boxSizing: "border-box",
        }}
      >
        <div className="seiza-dock-glass" aria-hidden />
        {children}
      </div>
    </>
  );
}
