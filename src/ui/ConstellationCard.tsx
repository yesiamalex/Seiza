import { useEffect, type CSSProperties } from "react";
import { L, useLang } from "../i18n/lang";
import { useStore } from "../addons/store";
import { constellationById, openConstellation, stargazing } from "../sky/constellations";
import { panelStyle } from "./styles";

const GOLD = "#e8c37a";

/**
 * Seigazing's card (src/sky/constellations.ts): a constellation's name in
 * both languages, when it's up, and its story, for the one whose name you
 * pressed in the night sky. Small, in a corner, and only ever opened by a
 * press: the sky stays the sky. Esc or × closes it; pressing another name
 * swaps it. In a headset its panel is the headset's own (Constellations).
 */
export function ConstellationCard() {
  useLang();
  const { open } = useStore(stargazing);
  const c = constellationById(open);
  useEffect(() => {
    if (!c) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") openConstellation(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [c]);
  if (!c) return null;
  const [primary, secondary] = L(c.name[0], c.name[1]) === c.name[0] ? c.name : [c.name[1], c.name[0]];
  const card: CSSProperties = {
    ...panelStyle,
    position: "fixed",
    left: 16,
    bottom: "calc(env(safe-area-inset-bottom, 0px) + 84px)",
    width: "min(330px, calc(100vw - 32px))",
    padding: "12px 14px 13px",
    zIndex: 45,
    border: `1px solid ${GOLD}55`,
    background: "linear-gradient(160deg, rgba(28,30,58,0.94), rgba(14,14,24,0.94) 60%)",
  };
  return (
    <div role="dialog" aria-label={L(`${c.name[0]}: about it`, `${c.name[1]}について`)} className="seiza-rise-in" style={card}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontSize: 10.5, letterSpacing: 1.6, textTransform: "uppercase", color: GOLD }}>星座 · Seiza</span>
        <button
          type="button"
          onClick={() => openConstellation(null)}
          aria-label={L("Close", "閉じる")}
          style={{ marginLeft: "auto", background: "none", border: "none", color: "rgba(255,255,255,0.6)", font: "inherit", fontSize: 16, cursor: "pointer", padding: 0, lineHeight: 1 }}
        >
          ×
        </button>
      </div>
      <div style={{ fontSize: 18, fontWeight: 650, marginTop: 2 }}>
        {primary} <span style={{ fontSize: 12.5, fontWeight: 400, opacity: 0.6 }}>{secondary}</span>
      </div>
      <div style={{ fontSize: 11.5, opacity: 0.65, marginTop: 2 }}>{L(...c.when)}</div>
      <p style={{ margin: "8px 0 0", fontSize: 13, lineHeight: 1.5 }}>{L(...c.about)}</p>
    </div>
  );
}
