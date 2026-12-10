/**
 * Fishing's screen: a button to cast, then to strike when the float dips;
 * the card for what you caught; and your log, every kind of fish there is
 * with what you've caught of each (the rest in silhouette). Shown only
 * where you can fish (fishing.ts says where). Over the world, beside the
 * other modes' controls.
 */
import { useEffect, type CSSProperties } from "react";
import { L, useLang } from "../../i18n/lang";
import { useStore } from "../../addons/store";
import { panelStyle, pillButtonStyle } from "../../ui/styles";
import { cast, fishing, fishLog, KINDS, kindsCaught, openLog, reelIn, strike, totalCaught } from "./fishing";
import { FISH, RARITY_LABEL, type FishKind } from "./fish";
import { FishPicture } from "./FishPicture";
import type { XrHudSection } from "../../xr/hud/hudPanel";
import { showXrCard } from "../../xr/XrCard";

export { FishPicture };
import { BookIcon, FishingRodIcon, ReelIcon, StrikeIcon } from "../../ui/icons";
import { motion, usePresence } from "../../ui/motion";
import { closeAllMenus } from "../../ui/exclusiveMenu";
import { JUMP_COLUMN_HEIGHT_CSS, TOUCH_WRAPPER_BOTTOM_OFFSET_PX } from "../../player/touchControlsMetrics";

/** The Seisda log as a card in the world (XrCard): each kind caught, how
 *  many and the biggest; the rest as question marks. */
function showLogInHeadset() {
  const log = fishLog.get();
  showXrCard({
    key: "seisda",
    kicker: `${kindsCaught(log)}/${KINDS} ${L("kinds", "種")} · ${totalCaught(log)} ${L("caught", "匹")}`,
    title: L("Seisda · Fish log", "セイスダ · 釣りの記録"),
    paragraphs: [
      FISH.map((f) => {
        const e = log[f.id];
        if (!e) return `??? (${L(...RARITY_LABEL[f.rarity])})`;
        return `${f.fil} ×${e.count}${f.junk ? "" : ` · ${e.best.toFixed(1)} cm`}`;
      }).join("   ·   "),
    ],
    onClose: () => showXrCard(null),
  });
}

/** The headset's menu: the same one button (cast, strike, reel in), and the
 *  log's count. The throw itself works too (FishingRig.tsx): right hand up
 *  over your head, then forward. */
export function useFishingXrSections(): XrHudSection[] {
  useLang();
  const s = useStore(fishing);
  const log = useStore(fishLog);
  if (!s.spot) return [];
  const biting = s.phase === "bite";
  const out = s.phase === "cast" || s.phase === "waiting" || biting;
  return [
    {
      id: "fishing",
      tab: "play",
      title: biting ? L("Fishing · A bite! Strike!", "釣り · アタリ!合わせて!") : `${L("Fishing", "釣り")} · Seisda ${kindsCaught(log)}/${KINDS}`,
      note: out
        ? L("Float dips: tug your right hand up.", "ウキが沈んだら右手を上へ。")
        : L("Right hand over your head, then throw.", "右手を頭上に、そして前へ投げる。"),
      columns: out ? 2 : 3,
      choices: out
        ? [
            { id: "strike", label: biting ? L("Strike!", "合わせる!") : L("Strike", "合わせる"), active: biting, onPress: strike },
            { id: "reel", label: L("Reel in", "巻き取る"), active: false, onPress: reelIn },
          ]
        : [
            { id: "cast", label: L("Cast", "投げる"), active: false, onPress: cast },
            { id: "log", label: L("Fish log", "釣りの記録"), active: false, onPress: showLogInHeadset },
            { id: "done", label: L("Done", "やめる"), active: false, onPress: reelIn },
          ],
    },
  ];
}

const stars = (n: number) => "★".repeat(n) + "☆".repeat(4 - n);
const RARITY_COLOR = ["", "#b9c2cc", "#7cd992", "#6fb6ff", "#ffcf5a"];

function CatchCard() {
  const s = useStore(fishing);
  // Eased in, and out again (the catch it showed kept for its way out).
  const [shown, closing, last] = usePresence(s.phase === "result", { c: s.result });
  if (!shown || !last) return null;
  const c = last.c;
  const m = motion("modal", closing);
  const name = (k: FishKind) => L(k.en, k.ja);
  const short = typeof window !== "undefined" && window.innerHeight < 520;
  return (
    // Centred, and never taller than the screen: on a phone held sideways
    // (360 px or so) the card at 16% down ran off the bottom, its buttons too.
    <div role="dialog" aria-label={L("Your catch: Seisda", "釣果:セイスダ")} className={m.className} style={{ ...m.style, pointerEvents: closing ? "none" : undefined, ...panelStyle, position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: "min(320px, calc(100vw - 32px))", maxHeight: "calc(100svh - 24px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))", overflowY: "auto", boxSizing: "border-box", padding: short ? 10 : 16, display: "flex", flexDirection: "column", alignItems: "center", gap: short ? 3 : 6, zIndex: 40, textAlign: "center" }}>
      {c ? (
        <>
          <div style={{ display: "flex", gap: 6, minHeight: 20 }}>
            {c.first && !c.kind.junk && <span style={badge("#ffcf5a")}>{L("New!", "初!")}</span>}
            {c.best && <span style={badge("#7cd992")}>{L("Biggest yet!", "自己ベスト!")}</span>}
          </div>
          <div {...motion("rise", false, 90)}>
            <FishPicture kind={c.kind} width={short ? 110 : 180} />
          </div>
          <strong style={{ fontSize: 19 }}>{name(c.kind)}</strong>
          <span style={{ fontSize: 13, opacity: 0.8 }}>{c.kind.fil}</span>
          {!c.kind.junk && (
            <>
              <span style={{ fontSize: 15 }}>
                {c.cm.toFixed(1)} cm · {c.kg >= 1 ? `${c.kg.toFixed(2)} kg` : `${Math.round(c.kg * 1000)} g`}
              </span>
              <span style={{ color: RARITY_COLOR[c.kind.rarity], fontSize: 13, letterSpacing: 1 }}>
                {stars(c.kind.rarity)} {L(...RARITY_LABEL[c.kind.rarity])}
              </span>
            </>
          )}
          <span style={{ fontSize: 12.5, opacity: 0.85, lineHeight: 1.4 }}>{L(...c.kind.fact)}</span>
        </>
      ) : (
        <>
          <strong style={{ fontSize: 17 }}>{L("It got away!", "逃げられた!")}</strong>
          <span style={{ fontSize: 13, opacity: 0.8 }}>{L("Strike as soon as the float dips.", "ウキが沈んだらすぐに合わせよう。")}</span>
        </>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
        <button type="button" style={{ ...pillButtonStyle, display: "inline-flex", alignItems: "center", gap: 6 }} onClick={cast}>
          <FishingRodIcon size={16} /> {L("Cast again", "もう一度")}
        </button>
        <button type="button" style={pillButtonStyle} onClick={reelIn}>
          {L("Done", "やめる")}
        </button>
      </div>
    </div>
  );
}

const SR_ONLY: CSSProperties = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" };

const badge = (color: string): CSSProperties => ({ background: color, color: "#141416", borderRadius: 999, padding: "2px 9px", fontSize: 11.5, fontWeight: 800 });

function FishLogPanel() {
  const s = useStore(fishing);
  const log = useStore(fishLog);
  const [shown, closing] = usePresence(s.logOpen);
  if (!shown) return null;
  const m = motion("modal", closing);
  return (
    <div role="dialog" aria-label={L("Fish log", "釣りの記録")} className={m.className} style={{ ...m.style, pointerEvents: closing ? "none" : undefined, ...panelStyle, position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: "min(560px, calc(100vw - 24px))", maxHeight: "min(calc(100svh - 24px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)), 640px)", overflowY: "auto", boxSizing: "border-box", padding: 16, zIndex: 41 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <strong style={{ fontSize: 17, flex: 1 }}>
          Seisda · {L("Fish log", "釣りの記録")} · {kindsCaught(log)}/{KINDS} {L("kinds", "種")} · {totalCaught(log)} {L("caught", "匹")}
        </strong>
        <button type="button" style={pillButtonStyle} onClick={() => openLog(false)}>
          {L("Close", "閉じる")}
        </button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
        {FISH.map((f, k) => {
          const e = log[f.id];
          const rise = motion("rise", false, 40 + k * 22);
          return (
            <div key={f.id} className={rise.className} style={{ ...rise.style, background: "rgba(255,255,255,0.05)", border: `1px solid ${e ? RARITY_COLOR[f.rarity] + "66" : "rgba(255,255,255,0.08)"}`, borderRadius: 10, padding: 8, display: "flex", flexDirection: "column", alignItems: "center", gap: 2, textAlign: "center" }}>
              <FishPicture kind={f} width={110} dark={!e} />
              <strong style={{ fontSize: 13 }}>{e ? L(f.en, f.ja) : "???"}</strong>
              <span style={{ fontSize: 11.5, opacity: 0.75 }}>{e ? f.fil : L(...RARITY_LABEL[f.rarity])}</span>
              {e && (
                <span style={{ fontSize: 11.5 }}>
                  ×{e.count}
                  {!f.junk && ` · ${L("best", "最大")} ${e.best.toFixed(1)} cm`}
                </span>
              )}
              <span style={{ color: RARITY_COLOR[f.rarity], fontSize: 11, letterSpacing: 1 }}>{f.junk ? "" : stars(f.rarity)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The controls, low on the right, above the bar: the one big button, and the log's. */
export function FishingHud({ touch = false }: { touch?: boolean }) {
  useLang();
  const s = useStore(fishing);
  const log = useStore(fishLog);
  const biting = s.phase === "bite";
  const out = s.phase === "cast" || s.phase === "waiting" || biting;
  const label = biting ? L("Strike!", "合わせる!") : out ? L("Reel in", "巻き取る") : L("Cast", "投げる");
  // On a phone the rod's buttons come up where a panel may be standing (a
  // guide's chat, the edit tools): stepping up to the water puts them away.
  const atSpot = Boolean(s.spot);
  useEffect(() => {
    if (touch && atSpot) closeAllMenus();
  }, [touch, atSpot]);
  return (
    <>
      {s.spot && (
        // On a touch screen, one low row just above the jump column and its
        // frame-rate counter: the tall stack that sat 210 px up ran into the
        // buttons at the top of a phone held sideways.
        <div
          style={{
            position: "fixed",
            right: "calc(16px + env(safe-area-inset-right, 0px))",
            bottom: touch ? `calc(env(safe-area-inset-bottom, 0px) + ${TOUCH_WRAPPER_BOTTOM_OFFSET_PX}px + ${JUMP_COLUMN_HEIGHT_CSS} + 40px)` : 96,
            display: "flex",
            flexDirection: touch ? "row" : "column",
            alignItems: touch ? "center" : "flex-end",
            gap: 8,
            zIndex: 30,
            pointerEvents: "auto",
            maxWidth: "calc(100vw - 32px)",
          }}
        >
          {/* What's happening: on a touch screen only read out (the big button
              already says it, Reel in, then a pulsing yellow Strike!), as a
              pill there it sat over the other controls. */}
          {out && (
            <span aria-live="polite" style={touch ? SR_ONLY : { ...panelStyle, padding: "6px 10px", fontSize: 12.5 }}>
              {biting ? L("A bite! Strike now!", "アタリ!今だ!") : L("Waiting for a bite…", "アタリを待っています…")}
            </span>
          )}
          <button
            type="button"
            onClick={biting || out ? strike : cast}
            aria-label={label}
            style={{
              order: touch ? 3 : undefined,
              width: touch ? 60 : 72,
              height: touch ? 60 : 72,
              flexShrink: 0,
              borderRadius: "50%",
              border: biting ? "2px solid #ffcf5a" : "1px solid rgba(255,255,255,0.25)",
              background: biting ? "rgba(255,207,90,0.9)" : "rgba(18,20,26,0.82)",
              color: biting ? "#141416" : "white",
              fontSize: touch ? 11 : 12.5,
              whiteSpace: "nowrap",
              fontWeight: 800,
              cursor: "pointer",
              boxShadow: biting ? "0 0 0 6px rgba(255,207,90,0.25)" : "0 8px 24px rgba(0,0,0,0.4)",
              animation: biting ? "seiza-fish-bite 0.35s ease-in-out infinite alternate" : undefined,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 2,
            }}
          >
            {biting ? <StrikeIcon size={26} /> : out ? <ReelIcon size={26} /> : <FishingRodIcon size={26} />}
            {label}
          </button>
          <button type="button" onClick={() => openLog(!s.logOpen)} style={{ ...pillButtonStyle, padding: "6px 12px", fontSize: 12.5, display: "inline-flex", alignItems: "center", gap: 6, order: touch ? 2 : undefined }} aria-label={L(`Seisda fish log: ${totalCaught(log)} caught`, `セイスダ釣りの記録:${totalCaught(log)}匹`)}>
            <BookIcon size={15} /> Seisda · {totalCaught(log)}
          </button>
          <style>{`@keyframes seiza-fish-bite { from { transform: scale(1); } to { transform: scale(1.08); } } @media (prefers-reduced-motion: reduce) { [aria-label="${label}"] { animation: none !important; } }`}</style>
        </div>
      )}
      <CatchCard />
      <FishLogPanel />
    </>
  );
}
