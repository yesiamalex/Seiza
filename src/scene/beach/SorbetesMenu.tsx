/**
 * Mang Isko's menu, opened by clicking his cart: pick up to three flavours,
 * a cone or a bun, and buy. The scoop is eaten the way the town's food is
 * (heat.ts's consume), cone to mouth, as everyone sees.
 */
import { useEffect, useState } from "react";
import { L, useLang } from "../../i18n/lang";
import { useStore } from "../../addons/store";
import { panelStyle, pillButtonStyle } from "../../ui/styles";
import { buy, FLAVORS, openMenu, sorbetes } from "./sorbetes";
import { IceCreamIcon } from "../../ui/icons";
import { createStore } from "../../addons/store";
import type { XrHudSection } from "../../xr/hud/hudPanel";

const MAX_FLAVORS = 3;

/** The headset's own picks (its menu can't share the page's React state). */
const xrOrder = createStore<{ picked: string[]; holder: "cone" | "bun"; busy: boolean }>({ picked: ["ube", "keso"], holder: "cone", busy: false });

/** In a headset, the page's menu can't be seen: clicking the cart puts this
 *  at the top of the menu's Play tab instead, the same choices. */
export function useSorbetesXrSections(): XrHudSection[] {
  useLang();
  const { menu } = useStore(sorbetes);
  const order = useStore(xrOrder);
  if (!menu) return [];
  const toggle = (id: string) => {
    const p = order.picked;
    xrOrder.set({ ...order, busy: false, picked: p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_FLAVORS ? [...p.slice(1), id] : [...p, id] });
  };
  return [
    {
      id: "sorbetes",
      tab: "play",
      title: L("Sorbetes · Mang Isko", "ソルベテス · イスコおじさん"),
      note: order.busy ? L("Finish the one you have first!", "まず今のを食べてから!") : L("Up to three flavours.", "3種まで。"),
      columns: 3,
      choices: FLAVORS.map((f) => ({ id: f.id, label: f.fil, active: order.picked.includes(f.id), onPress: () => toggle(f.id) })),
    },
    {
      id: "sorbetes-buy",
      tab: "play",
      title: L("Cone or bun", "コーンかパン"),
      columns: 2,
      choices: [
        { id: "cone", label: L("Cone · ₱20", "コーン · ₱20"), active: order.holder === "cone", onPress: () => xrOrder.set({ ...order, holder: "cone" }) },
        { id: "bun", label: L("Bun · ₱30", "パン · ₱30"), active: order.holder === "bun", onPress: () => xrOrder.set({ ...order, holder: "bun" }) },
        { id: "buy", label: L("Buy", "買う"), active: true, onPress: () => order.picked.length && xrOrder.set({ ...order, busy: !buy(order.picked, order.holder) }) },
        { id: "close", label: L("Not now", "やめる"), active: false, onPress: () => openMenu(false) },
      ],
    },
  ];
}

export function SorbetesMenu() {
  useLang();
  const { menu } = useStore(sorbetes);
  const [picked, setPicked] = useState<string[]>(["ube", "keso"]);
  const [holder, setHolder] = useState<"cone" | "bun">("cone");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!menu) return;
    setBusy(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && openMenu(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);
  if (!menu) return null;
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_FLAVORS ? [...p.slice(1), id] : [...p, id]));
  const price = holder === "bun" ? 30 : 20;
  return (
    <div
      role="dialog"
      aria-label={L("Sorbetes", "ソルベテス")}
      className="seiza-sorbetes"
      // Never past the screen's edges: on a phone held sideways it widens
      // (the flavours in one or two rows), and the flavours scroll if even
      // that's too tall; the holder and the buttons stay in view.
      style={{ ...panelStyle, position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: "min(360px, calc(100vw - 32px))", maxHeight: "calc(100dvh - 24px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))", boxSizing: "border-box", padding: 16, display: "flex", flexDirection: "column", gap: 12, zIndex: 41 }}
    >
      <style>{`@media (max-height: 520px) and (orientation: landscape) { .seiza-sorbetes { width: min(560px, calc(100vw - 32px)) !important; padding: 12px !important; gap: 8px !important; } }`}</style>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: 17, display: "inline-flex", alignItems: "center", gap: 7 }}>
          <IceCreamIcon size={18} /> {L("Sorbetes", "ソルベテス")}
        </strong>
        <span style={{ fontSize: 12.5, opacity: 0.75 }}>{L("Mang Isko · up to 3 flavours", "イスコおじさん · 3種まで")}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 8, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", flexShrink: 1 }}>
        {FLAVORS.map((f) => {
          const on = picked.includes(f.id);
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(f.id)}
              style={{ ...pillButtonStyle, borderRadius: 10, padding: "8px 6px", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, border: on ? "2px solid #ffcf5a" : pillButtonStyle.border, background: on ? "rgba(255,207,90,0.16)" : pillButtonStyle.background }}
            >
              <span aria-hidden style={{ width: 22, height: 22, borderRadius: "50%", background: f.color, boxShadow: "inset 0 -3px 0 rgba(0,0,0,0.18)" }} />
              <span style={{ fontSize: 12.5, fontWeight: 700 }}>{f.fil}</span>
              <span style={{ fontSize: 11, opacity: 0.7 }}>{L(f.en, f.ja)}</span>
            </button>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {(["cone", "bun"] as const).map((h) => (
          <button key={h} type="button" aria-pressed={holder === h} onClick={() => setHolder(h)} style={{ ...pillButtonStyle, flex: 1, border: holder === h ? "2px solid #ffcf5a" : pillButtonStyle.border }}>
            {h === "cone" ? L("Cone · ₱20", "コーン · ₱20") : L("In a bun · ₱30", "パン · ₱30")}
          </button>
        ))}
      </div>
      {busy && <span style={{ fontSize: 12.5, opacity: 0.8 }}>{L("Finish the one you have first!", "まず今のを食べてから!")}</span>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" onClick={() => openMenu(false)} style={pillButtonStyle}>
          {L("Not now", "やめる")}
        </button>
        <button
          type="button"
          disabled={!picked.length}
          onClick={() => {
            if (!buy(picked, holder)) setBusy(true);
          }}
          style={{ ...pillButtonStyle, background: picked.length ? "#ffcf5a" : "rgba(255,255,255,0.1)", color: picked.length ? "#141416" : "white", fontWeight: 800, cursor: picked.length ? "pointer" : "default" }}
        >
          {L(`Buy · ₱${price}`, `買う · ₱${price}`)}
        </button>
      </div>
    </div>
  );
}
