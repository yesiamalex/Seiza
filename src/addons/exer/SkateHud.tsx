import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { L, getLang, useLang } from "../../i18n/lang";
import { pillButtonStyle } from "../../ui/styles";
import { Docked } from "../../ui/StatusDock";
import { useStore } from "../store";
import { MODE_ACCENTS } from "../ui";
import { ride } from "./ride";
import { askTrick, getSkateView, setManualHeld, SKATE_TRICKS, subscribeSkate, trickForKey, type SkateTrick } from "./skeitza";

const ACCENT = MODE_ACCENTS.exer;
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
const name = (t: SkateTrick) => (getLang() === "ja" ? SKATE_TRICKS[t].ja : SKATE_TRICKS[t].label);
/** How long a landed combo or a bail stays up, ms. */
const RESULT_MS = 2600;

/**
 * Skeitza, over the world while you're on the skateboard: the combo you're
 * building (its tricks, points, and multiplier), what it came to when you
 * land it (or "Bail!"), your best, and the keys. On a touch screen, buttons
 * for each move. J / K / L in the air (Shift for the other of each), hold
 * M on the ground for a manual.
 */
export function SkateHud({ touch }: { touch: boolean }) {
  useLang();
  const state = useStore(ride);
  const on = state.vehicle === "skateboard";
  const view = useSyncExternalStore(subscribeSkate, getSkateView, getSkateView);
  const [now, setNow] = useState(() => performance.now());
  // While a result is up, a tick to let it go.
  useEffect(() => {
    if (!view.result) return;
    const left = view.resultAt + RESULT_MS - performance.now();
    if (left <= 0) return;
    const timer = window.setTimeout(() => setNow(performance.now()), left + 20);
    return () => window.clearTimeout(timer);
  }, [view.result, view.resultAt]);

  useEffect(() => {
    if (!on) return;
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (e.code === "KeyM") {
        setManualHeld(true);
        return;
      }
      if (e.repeat) return;
      const trick = trickForKey(e.code, e.shiftKey);
      if (trick) askTrick(trick);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "KeyM") setManualHeld(false);
    };
    const blur = () => setManualHeld(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      setManualHeld(false);
    };
  }, [on]);

  if (!on) return null;
  const showResult = view.result && now - view.resultAt < RESULT_MS && performance.now() - view.resultAt < RESULT_MS;
  const building = view.tricks.length > 0 || view.current;
  const hold = (onDown: () => void, onUp?: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onDown();
    },
    onPointerUp: onUp,
    onPointerLeave: onUp,
    onPointerCancel: onUp,
  });
  return (
    <Docked order={2}>
      <div style={panelStyle} aria-live="polite">
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
          <b style={{ color: ACCENT, letterSpacing: 0.5 }}>Skeitza</b>
          {building ? (
            <span>
              {[...view.tricks, ...(view.current ? [view.current] : [])].map(name).join(" + ")}
              {view.manual > 0 && ` + ${L("Manual", "マニュアル")}${view.manual > 1 ? ` ×${view.manual}` : ""}`}
              <span style={{ opacity: 0.75 }}>
                {"  "}
                {view.points.toLocaleString()} × {view.multiplier}
              </span>
            </span>
          ) : showResult && view.result ? (
            view.result.kind === "bail" ? (
              <span style={{ color: "#ff9a8a", fontWeight: 700 }}>{L("Bail!", "失敗!")}</span>
            ) : (
              <span style={{ color: "#7cff9e", fontWeight: 700 }}>
                {L("Landed", "成功")} {view.result.score.toLocaleString()}
                {view.result.best && <span style={{ color: "#ffd36b" }}> · {L("new best!", "自己ベスト!")}</span>}
              </span>
            )
          ) : (
            <span style={{ opacity: 0.7, fontSize: 12 }}>
              {touch
                ? L("Jump, then tap a trick", "ジャンプしてトリックをタップ")
                : L("Jump, then J flip · K grab · L spin (Shift: another) · hold M to manual", "ジャンプ中に J フリップ・K グラブ・L スピン(Shiftで別の技)・Mでマニュアル")}
            </span>
          )}
          {view.best > 0 && <span style={{ opacity: 0.6, fontSize: 12 }}>{L(`Best ${view.best.toLocaleString()}`, `ベスト ${view.best.toLocaleString()}`)}</span>}
        </div>
        {touch && (
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <button type="button" style={buttonStyle} {...hold(() => askTrick("kickflip"))}>
              {L("Flip", "フリップ")}
            </button>
            <button type="button" style={buttonStyle} {...hold(() => askTrick("indy"))}>
              {L("Grab", "グラブ")}
            </button>
            <button type="button" style={buttonStyle} {...hold(() => askTrick("shove"))}>
              {L("Spin", "スピン")}
            </button>
            <button type="button" style={buttonStyle} {...hold(() => setManualHeld(true), () => setManualHeld(false))}>
              {L("Manual", "マニュアル")}
            </button>
          </div>
        )}
      </div>
    </Docked>
  );
}

const panelStyle: CSSProperties = {
  padding: "6px 12px",
  borderRadius: 14,
  background: "rgba(16,18,24,0.72)",
  color: "#fff",
  border: `1px solid ${ACCENT}`,
  fontSize: 13,
  pointerEvents: "auto",
  maxWidth: "min(560px, calc(100vw - 32px))",
};
const buttonStyle: CSSProperties = { ...pillButtonStyle, padding: "8px 14px", touchAction: "none" };
