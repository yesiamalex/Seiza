/**
 * App-wide motion and interaction polish, in one place.
 *
 * Almost every component here styles itself with inline React styles,
 * which can't express `:hover`, `:focus-visible` or keyframes. This sheet
 * fills that gap and keeps the timing consistent: one easing curve and
 * three durations, so panels, tabs and dialogs all move the same way
 * instead of each picking their own.
 *
 * Transitions are deliberately unhurried — around a quarter of a second,
 * which reads as smooth rather than twitchy — and everything collapses to
 * nothing when the viewer asks for reduced motion.
 */
export function GlobalStyles() {
  return <style>{CSS}</style>;
}

const CSS = `
  :root {
    --seiza-ease: cubic-bezier(0.22, 1, 0.36, 1);
    --seiza-fast: 200ms;
    --seiza-mid: 280ms;
    --seiza-slow: 360ms;
    --seiza-accent: #e8c37a;
  }

  /* Scrollbars, everywhere at once: the guide, chat, roster, gesture and
     edit panels all scroll, and the browser's default bar was the one
     unstyled thing left in each. A thin translucent thumb on a clear
     track, like the panels' own borders, brightening toward the accent
     while held. Firefox reads the two standard properties; Chromium and
     Safari read the -webkit- rules. */
  * {
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.22) transparent;
  }
  ::-webkit-scrollbar { width: 10px; height: 10px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.2);
    border-radius: 999px;
    /* The clear border insets the thumb, so it floats inside the panel's
       rounded corners instead of running into them. */
    border: 3px solid transparent;
    background-clip: padding-box;
  }
  ::-webkit-scrollbar-thumb:hover { background-color: rgba(255, 255, 255, 0.34); }
  ::-webkit-scrollbar-thumb:active { background-color: rgba(232, 195, 122, 0.7); }
  ::-webkit-scrollbar-corner { background: transparent; }

  button, select, a {
    transition:
      background-color var(--seiza-mid) var(--seiza-ease),
      border-color var(--seiza-mid) var(--seiza-ease),
      box-shadow var(--seiza-mid) var(--seiza-ease),
      color var(--seiza-mid) var(--seiza-ease),
      opacity var(--seiza-mid) var(--seiza-ease),
      transform var(--seiza-fast) var(--seiza-ease);
  }
  button:not(:disabled):hover { filter: brightness(1.09); }
  button:not(:disabled):active { transform: scale(0.975); }
  button:disabled { cursor: not-allowed; }
  button:focus-visible, select:focus-visible, input:focus-visible, [role="tab"]:focus-visible {
    outline: 2px solid rgba(232, 195, 122, 0.85);
    outline-offset: 2px;
  }
  input[type="checkbox"], input[type="range"], input[type="color"] { accent-color: var(--seiza-accent); }
  input[type="text"], input[type="file"], select {
    transition: border-color var(--seiza-mid) var(--seiza-ease), background-color var(--seiza-mid) var(--seiza-ease);
  }

  /* Tab panels (Design / Presets / Upload VRM) cross-fade upward, so
     switching sources feels like turning a page rather than a hard cut. */
  .seiza-tabpanel { animation: seiza-panel-in var(--seiza-slow) var(--seiza-ease) both; }
  @keyframes seiza-panel-in {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: none; }
  }

  .seiza-rise-in { animation: seiza-rise-in 560ms var(--seiza-ease) both; }
  @keyframes seiza-rise-in {
    from { opacity: 0; transform: translateY(16px) scale(0.99); }
    to { opacity: 1; transform: none; }
  }

  /* Small borderless icon buttons inside a panel (the seiza timer's). */
  .seiza-icon-btn { transition: background 160ms ease, color 160ms ease; }
  .seiza-icon-btn:hover { background: rgba(255,255,255,0.1) !important; color: white !important; }

  /* The language button's label: the new language rises into place. */
  .seiza-lang-label { display: inline-block; animation: seiza-lang-in var(--seiza-mid) var(--seiza-ease) both; }
  @keyframes seiza-lang-in {
    from { opacity: 0; transform: translateY(6px); filter: blur(2px); }
    to { opacity: 1; transform: none; filter: none; }
  }

  /* The Avatar pill: its figure alone on a narrow phone, leaving the top bar room. */
  @media (max-width: 480px) { .seiza-avatar-label { display: none; } }

  /* Fantasy's combo count: it pops with each hit in the run. */
  .seiza-combo-pop { animation: seiza-combo-pop 260ms var(--seiza-ease) both; }
  @keyframes seiza-combo-pop { from { transform: scale(1.45); opacity: 0.4; } 60% { transform: scale(0.94); } to { transform: none; opacity: 1; } }

  /* A round thumb button (a ride's bell, Get off): it pops as it's pressed. */
  .seiza-round { transition: transform 110ms var(--seiza-ease), box-shadow 110ms ease; }
  .seiza-round:active { transform: scale(0.88); box-shadow: 0 0 0 6px rgba(255,255,255,0.12), 0 6px 18px rgba(0,0,0,0.4) !important; }
  .seiza-round svg { transition: transform 160ms var(--seiza-ease); }
  .seiza-round:active svg { transform: scale(1.18) rotate(-8deg); }

  .seiza-fade-in { animation: seiza-fade-in 420ms ease both; }
  @keyframes seiza-fade-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  .seiza-swatch { transition: transform var(--seiza-fast) var(--seiza-ease), box-shadow var(--seiza-mid) var(--seiza-ease); }
  .seiza-swatch:hover { transform: scale(1.14); }

  /* A phone: the room is the point, and the overlays share what's left of
     the screen with the touch controls. Each keeps everything it does, but
     takes less: panels cap their height and scroll, the statuses and
     notices shrink, the top bar scrolls sideways instead of running off the
     edge, and nothing two lines long becomes four. */
  @media (max-width: 600px), (max-height: 480px) {
    .seiza-popover { max-height: min(58svh, 520px) !important; font-size: 13px; }
    [data-seiza-toast] { font-size: 12.5px !important; padding: 7px 8px 7px 11px !important; max-width: calc(100vw - 32px) !important; }
    [data-seiza-toast] [data-seiza-clamp] { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    [data-seiza-caption] { bottom: 96px !important; padding: 6px 12px !important; }
    [data-seiza-caption] > :first-child { font-size: 15px !important; }
    [data-seiza-caption] > :last-child { font-size: 11.5px !important; }
    [data-seiza-statuslabel] { display: none !important; }
    /* The top right takes what it needs first (the room's name gives way, to
       120 px), and gives way inside itself past that (TopCenterCluster
       scrolls), not as a whole: scrolling the whole of it pushed the Avatar
       pill off the edge, and clipped the menus that hang from it. */
    [data-seiza-topright] { min-width: 0; flex-shrink: 0; max-width: calc(100% - 120px); }
  }
  /* A key to press, in a status-strip prompt (Pat P, Get on E): only
     with a keyboard. (The controls guide shows its keys on purpose.) */
  @media (pointer: coarse) { #seiza-status-dock kbd { display: none; } }
  /* A guide's chat on a phone held upright: room for a few answers at the
     chat's own reading size (it was cut to 13px, which was hard to read).
     Held sideways it stands beside the D-pad instead (GuideHud). */
  @media (max-width: 600px) and (min-height: 481px) {
    [data-seiza-guidecard] { max-height: min(52svh, 460px) !important; }
  }
  /* On a phone either way round, the statuses sit side by side, wrapping
     if they must, rather than stacking down over the view (a ride's speed
     beside the heat, not a column reaching the middle of the screen). Their
     wordier parts go (.seiza-wide-only), the numbers and buttons stay. */
  @media (max-height: 480px), (max-width: 600px) {
    #seiza-status-dock { flex-direction: row !important; flex-wrap: wrap; justify-content: center; align-items: flex-start !important; gap: 5px !important; }
  }
  @media (max-width: 600px) {
    #seiza-status-dock .seiza-wide-only { display: none !important; }
  }
  @media (min-width: 601px) {
    #seiza-status-dock .seiza-narrow-only { display: none !important; }
  }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 1ms !important;
      animation-delay: 0ms !important;
      transition-duration: 1ms !important;
    }
    button:not(:disabled):active { transform: none; }
  }
`;
