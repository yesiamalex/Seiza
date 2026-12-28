/**
 * Diving's screen (beach/dive.ts): while you're swimming, a Dive button and
 * an Up button to hold (and a reminder that Z and Space do the same); under
 * the water, how deep you are and a ring of breath that empties, turning
 * amber then red, and the edges of the view tinted by the water, darkening
 * as your breath runs short. In a headset: Down, Up and Surface in its menu.
 */
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { L, useLang } from "../../i18n/lang";
import { useStore } from "../../addons/store";
import { panelStyle } from "../../ui/styles";
import { ChevronDownIcon, ChevronUpIcon } from "../../ui/icons";
import { Action, actionButtonStyle } from "../../ui/ActionDock";
import type { XrHudSection } from "../../xr/hud/hudPanel";
import { diveInput, diveStep, diving } from "./dive";

/** A button held down to go one way, let go to stop. */
function holdHandlers(which: "holdDown" | "holdUp") {
  const set = (on: boolean) => (event: ReactPointerEvent) => {
    event.preventDefault();
    diveInput[which] = on;
  };
  return {
    onPointerDown: (event: ReactPointerEvent) => {
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
      set(true)(event);
    },
    onPointerUp: set(false),
    onPointerCancel: set(false),
    onLostPointerCapture: () => (diveInput[which] = false),
    onContextMenu: (event: ReactPointerEvent | React.MouseEvent) => event.preventDefault(),
  };
}

/** The breath left, as a ring. */
function BreathRing({ breath, gasping, size = 52 }: { breath: number; gasping: boolean; size?: number }) {
  const r = size / 2 - 5;
  const around = 2 * Math.PI * r;
  const color = gasping || breath < 0.15 ? "#ff6a5a" : breath < 0.35 ? "#ffc44a" : "#8fe8ff";
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="rgba(8,30,40,0.55)" stroke="rgba(255,255,255,0.18)" strokeWidth={5} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${around * breath} ${around}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke 0.3s" }} />
      {/* A bubble in the middle. */}
      <circle cx={size / 2} cy={size / 2 + 2} r={6} fill="none" stroke={color} strokeWidth={1.6} />
      <circle cx={size / 2 + 5} cy={size / 2 - 7} r={3} fill="none" stroke={color} strokeWidth={1.4} />
    </svg>
  );
}

const SR_ONLY: CSSProperties = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" };

export function DiveHud({ touch = false }: { touch?: boolean }) {
  useLang();
  const s = useStore(diving);
  if (!s.swimming && !s.under) return null;
  const low = s.under && (s.gasping || s.breath < 0.25);
  const status = s.gasping ? L("Out of breath: going up for air", "息切れ:水面へ") : s.under ? L(`${s.depth.toFixed(1)} m down`, `水深${s.depth.toFixed(1)} m`) : L("Hold Dive to go under", "「潜る」を押し続けて潜水");
  const down = (
    <button type="button" {...holdHandlers("holdDown")} disabled={s.gasping} aria-label={L("Dive (hold)", "潜る(長押し)")} style={{ ...actionButtonStyle("white", touch ? "secondary" : "primary"), fontSize: 12, opacity: s.gasping ? 0.5 : 1, touchAction: "none" }}>
      <ChevronDownIcon size={22} />
      {L("Dive", "潜る")}
    </button>
  );
  const up = (
    <button type="button" {...holdHandlers("holdUp")} aria-label={L("Up (hold)", "浮上(長押し)")} style={{ ...actionButtonStyle("white", touch ? "secondary" : "primary"), fontSize: 12, touchAction: "none" }}>
      <ChevronUpIcon size={22} />
      {L("Up", "浮上")}
    </button>
  );
  return (
    <>
      {/* The water at the edges of your view, closing in as breath runs short. */}
      {s.under && (
        <div
          aria-hidden
          style={{
            position: "fixed",
            inset: 0,
            pointerEvents: "none",
            zIndex: 5,
            background: low
              ? "radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(10,20,40,0.55) 100%)"
              : "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(8,50,70,0.35) 100%)",
            transition: "background 0.6s",
          }}
        />
      )}
      {touch ? (
        <Action order={1} show>
          <span aria-live="polite" style={SR_ONLY}>
            {status}
          </span>
          {s.under && <BreathRing breath={s.breath} gasping={s.gasping} size={44} />}
          {up}
          {down}
        </Action>
      ) : (
        <div style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 92, display: "flex", alignItems: "center", gap: 10, zIndex: 30, pointerEvents: "auto" }}>
          {s.under && <BreathRing breath={s.breath} gasping={s.gasping} />}
          <div style={{ ...panelStyle, padding: "6px 10px", fontSize: 12.5, display: "flex", flexDirection: "column", gap: 2, minWidth: 120 }}>
            <span aria-live="polite">{status}</span>
            <span style={{ opacity: 0.7, fontSize: 11.5 }}>{L("Z to dive · Space to rise", "Zで潜る · Spaceで浮上")}</span>
          </div>
          {up}
          {down}
        </div>
      )}
    </>
  );
}

/** In a headset's menu: a stroke down, a stroke up, or straight to the surface. */
export function useDiveXrSections(): XrHudSection[] {
  useLang();
  const s = useStore(diving);
  if (!s.swimming && !s.under) return [];
  return [
    {
      id: "dive",
      tab: "play",
      title: s.under ? `${L("Diving", "潜水中")} · ${s.depth.toFixed(1)} m · ${L("breath", "息")} ${Math.round(s.breath * 100)}%` : L("Swimming", "水泳中"),
      note: s.gasping ? L("Out of breath: going up for air.", "息切れ:水面へ。") : L("Down and Up move you about a metre and a half.", "「潜る」「浮上」で約1.5 mずつ。"),
      columns: 3,
      choices: [
        { id: "down", label: L("Down", "潜る"), active: false, onPress: () => diveStep(1) },
        { id: "up", label: L("Up", "浮上"), active: false, onPress: () => diveStep(-1) },
        { id: "surface", label: L("Surface", "水面へ"), active: false, onPress: () => diveStep(0) },
      ],
    },
  ];
}
