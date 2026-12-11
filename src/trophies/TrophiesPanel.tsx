/**
 * The trophy page: every trophy there is, by group, the ones you've earned
 * in their metal and the rest greyed out with how far along you are (the
 * secret ones just "???" until then). A toast when you earn one. And for
 * an earned one, Share: a picture of it (the medal, its name, the date)
 * handed to the phone's or computer's share sheet, so it can go to social
 * media, a chat or your photos; where there's no share sheet, the picture
 * is saved and a caption copied instead. Nothing is shown to anyone else
 * unless you share it yourself.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { L, useLang } from "../i18n/lang";
import { useStore } from "../addons/store";
import { ACCENT_COLOR, panelStyle, pillButtonStyle } from "../ui/styles";
import { CloseIcon, ShareIcon, TrophyIcon } from "../ui/icons";
import { motion, usePresence } from "../ui/motion";
import type { XrHudSection } from "../xr/hud/hudPanel";
import { createStore } from "../addons/store";
import { sayInHeadset } from "../xr/notice";
import { wrapLines } from "../ui/wrapLines";
import { TrophyArt } from "./TrophyArt";
import { GROUP_LABELS, onTrophyEarned, openTrophies, progressOf, TIER_LABELS, TROPHIES, trophies, trophyById, type Tier, type Trophy, type TrophyGroup } from "./trophies";

const TIER_COLOR: Record<Tier, string> = { bronze: "#e0a070", silver: "#d6dde6", gold: "#ffd75e", platinum: "#c9d6ff" };
const GROUPS = Object.keys(GROUP_LABELS) as TrophyGroup[];
const TIERS: Tier[] = ["platinum", "gold", "silver", "bronze"];

const dateOf = (ms: number) => new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

export function TrophiesPanel() {
  useLang();
  const s = useStore(trophies);
  const [shown, closing] = usePresence(s.open);
  const [note, setNote] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!s.open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") openTrophies(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [s.open]);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 3200);
    return () => clearTimeout(timer);
  }, [note]);

  if (!shown) return null;
  const earnedCount = TROPHIES.filter((t) => s.earned[t.id]).length;
  const m = motion("modal", closing);
  const back = motion("backdrop", closing);
  let order = 0;
  return (
    <>
      <div aria-hidden className={back.className} onClick={() => openTrophies(false)} style={{ ...back.style, position: "fixed", inset: 0, background: "radial-gradient(ellipse at 50% 40%, rgba(10,10,20,0.35), rgba(4,4,10,0.7))", zIndex: 44, pointerEvents: closing ? "none" : "auto" }} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={L("Trophies", "トロフィー")}
        className={m.className}
        style={{
          ...m.style,
          ...panelStyle,
          background: "linear-gradient(180deg, rgba(26,24,34,0.94), rgba(14,14,20,0.94))",
          position: "fixed",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(860px, calc(100vw - 24px))",
          maxHeight: "min(calc(100svh - 24px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)), 760px)",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
          padding: 0,
          zIndex: 45,
          pointerEvents: closing ? "none" : undefined,
        }}
      >
        <header style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px 10px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
          <span style={{ color: ACCENT_COLOR }}>
            <TrophyIcon size={24} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ fontSize: 18, display: "block" }}>
              {L("Trophies", "トロフィー")} · {earnedCount}/{TROPHIES.length}
            </strong>
            <div style={{ display: "flex", gap: 10, fontSize: 12, opacity: 0.85, flexWrap: "wrap", marginTop: 2 }}>
              {TIERS.map((tier) => {
                const all = TROPHIES.filter((t) => t.tier === tier);
                return (
                  <span key={tier} style={{ color: TIER_COLOR[tier] }}>
                    ● {L(...TIER_LABELS[tier])} {all.filter((t) => s.earned[t.id]).length}/{all.length}
                  </span>
                );
              })}
            </div>
            <Bar have={earnedCount} goal={TROPHIES.length} color={ACCENT_COLOR} style={{ marginTop: 6 }} />
          </div>
          <button ref={closeRef} type="button" aria-label={L("Close", "閉じる")} style={{ ...pillButtonStyle, padding: 8 }} onClick={() => openTrophies(false)}>
            <CloseIcon size={16} />
          </button>
        </header>
        <div style={{ overflowY: "auto", padding: "6px 16px 16px" }}>
          <p style={{ fontSize: 12, opacity: 0.7, margin: "8px 0 4px" }}>{L("Kept on this device only. Nobody else sees them unless you share one.", "この端末にだけ保存されます。共有しない限り、ほかの人には見えません。")}</p>
          {GROUPS.map((group) => {
            const list = TROPHIES.filter((t) => t.group === group);
            return (
              <section key={group}>
                <h3 style={{ fontSize: 13, letterSpacing: 1.2, textTransform: "uppercase", opacity: 0.75, margin: "14px 0 8px", display: "flex", gap: 8 }}>
                  {L(...GROUP_LABELS[group])}
                  <span style={{ opacity: 0.7, fontWeight: 400 }}>
                    {list.filter((t) => s.earned[t.id]).length}/{list.length}
                  </span>
                </h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
                  {list.map((t) => (
                    <TrophyCard key={t.id} trophy={t} earnedAt={s.earned[t.id]} progress={progressOf(t, s)} delay={Math.min(600, order++ * 18)} onNote={setNote} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        {note && (
          <div role="status" {...motion("rise")} style={{ ...motion("rise").style, position: "absolute", left: 16, right: 16, bottom: 12, ...panelStyle, background: "rgba(40,36,26,0.96)", border: `1px solid ${ACCENT_COLOR}66`, textAlign: "center" }}>
            {note}
          </div>
        )}
      </div>
    </>
  );
}

function Bar({ have, goal, color, style }: { have: number; goal: number; color: string; style?: CSSProperties }) {
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={have} style={{ height: 5, borderRadius: 3, background: "rgba(255,255,255,0.1)", overflow: "hidden", ...style }}>
      <div style={{ width: `${(100 * have) / Math.max(1, goal)}%`, height: "100%", background: color, borderRadius: 3, transition: "width 400ms ease-out" }} />
    </div>
  );
}

function TrophyCard({ trophy: t, earnedAt, progress: [have, goal], delay, onNote }: { trophy: Trophy; earnedAt?: number; progress: [number, number]; delay: number; onNote: (note: string) => void }) {
  const earned = !!earnedAt;
  const hidden = t.secret && !earned;
  const rise = motion("rise", false, delay);
  const [busy, setBusy] = useState(false);
  return (
    <div
      className={rise.className}
      style={{
        ...rise.style,
        position: "relative",
        background: earned ? `linear-gradient(160deg, ${t.hue}55, rgba(255,255,255,0.03) 60%)` : "rgba(255,255,255,0.03)",
        border: `1px solid ${earned ? TIER_COLOR[t.tier] + "66" : "rgba(255,255,255,0.07)"}`,
        borderRadius: 12,
        padding: "10px 10px 10px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 3,
        textAlign: "center",
      }}
    >
      <div style={{ filter: earned ? `drop-shadow(0 4px 10px ${t.hue}aa)` : hidden ? "grayscale(1) brightness(0.25) contrast(0.8)" : "grayscale(1) brightness(0.5)", opacity: earned ? 1 : 0.75 }}>
        <TrophyArt trophy={t} size={84} />
      </div>
      <span style={{ fontSize: 10.5, letterSpacing: 1, textTransform: "uppercase", color: earned ? TIER_COLOR[t.tier] : "rgba(255,255,255,0.45)" }}>{L(...TIER_LABELS[t.tier])}</span>
      <strong style={{ fontSize: 13.5, lineHeight: 1.25, opacity: earned ? 1 : 0.7 }}>{hidden ? "???" : L(...t.name)}</strong>
      <span style={{ fontSize: 11.5, opacity: 0.7, lineHeight: 1.35 }}>{hidden ? L("A secret. Keep exploring.", "ひみつ。探してみよう。") : L(...t.how)}</span>
      {earned ? (
        <>
          <em style={{ fontSize: 11.5, opacity: 0.85, lineHeight: 1.35, color: "#f4e6c8" }}>“{L(...t.quip)}”</em>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
            <span style={{ fontSize: 11, opacity: 0.65 }}>{dateOf(earnedAt)}</span>
            <button
              type="button"
              disabled={busy}
              aria-label={L(`Share ${t.name[0]}`, `${t.name[1]}を共有`)}
              style={{ ...pillButtonStyle, padding: "3px 9px", fontSize: 11.5, display: "inline-flex", gap: 5, alignItems: "center" }}
              onClick={async () => {
                setBusy(true);
                const result = await shareTrophy(t, earnedAt);
                setBusy(false);
                if (result === "saved") onNote(L("Saved the picture, and copied a caption to paste with it.", "画像を保存し、キャプションをコピーしました。"));
                else if (result === "failed") onNote(L("Couldn't make the picture on this browser.", "このブラウザでは画像を作れませんでした。"));
              }}
            >
              <ShareIcon size={13} /> {L("Share", "共有")}
            </button>
          </div>
        </>
      ) : (
        goal > 1 && (
          <div style={{ width: "100%", marginTop: 4 }}>
            <Bar have={have} goal={goal} color={TIER_COLOR[t.tier]} />
            <span style={{ fontSize: 10.5, opacity: 0.6 }}>
              {have}/{goal}
            </span>
          </div>
        )
      )}
    </div>
  );
}

/** The top bar's button: the cup, and how many so far. */
export function TrophyButton() {
  useLang();
  const s = useStore(trophies);
  const n = TROPHIES.filter((t) => s.earned[t.id]).length;
  return (
    <button
      type="button"
      aria-label={L(`Trophies: ${n} of ${TROPHIES.length}`, `トロフィー:${TROPHIES.length}個中${n}個`)}
      title={L("Trophies (Y)", "トロフィー (Y)")}
      aria-expanded={s.open}
      onClick={() => openTrophies(!s.open)}
      style={{ ...pillButtonStyle, height: 36, padding: "0 10px", gap: 5, flexShrink: 0, pointerEvents: "auto", fontSize: 13, fontWeight: 600 }}
    >
      <TrophyIcon size={17} />
      <span style={{ opacity: n ? 0.92 : 0.6, fontVariantNumeric: "tabular-nums" }}>{n}</span>
    </button>
  );
}

// In a headset the toast can't be seen: each one's said in view instead, with a buzz.
onTrophyEarned((id) => {
  const t = trophyById(id);
  if (t) sayInHeadset({ kicker: `${L("Trophy earned", "トロフィー獲得")} · ${L(...TIER_LABELS[t.tier])}`, title: L(...t.name), accent: TIER_COLOR[t.tier], wash: t.hue, buzz: true });
});

// --- in the headset ---------------------------------------------------------------------

/** The headset's Trophies tab: which group is open, and which trophy was last pressed. */
const XR_GROUP: Record<TrophyGroup, [string, string]> = { fishing: ["Fish", "釣り"], rides: ["Rides", "乗りもの"], outdoors: ["Outdoors", "野外"], shrines: ["Shrines", "神社"], seiza: ["Seiza", "正座"], festival: ["Festival", "祭り"], town: ["Town", "町"], food: ["Food", "食"], together: ["Together", "いっしょ"], fantasy: ["Fantasy", "戦い"], band: ["Band", "バンド"], worlds: ["Worlds", "世界"], meta: ["All", "全部"] };
const xrPicked = createStore<{ group: TrophyGroup; id: string | null }>({ group: "fishing", id: null });

/** The headset's Trophies tab, kept to a page's height (the menu is one
 *  canvas: a section a group would make it three times the others): the
 *  groups across the top, then the open group's trophies as buttons, lit
 *  when earned. Press one and the note says how to earn it and how far
 *  along you are, or its line once you have it. */
export function useTrophyXrSections(): XrHudSection[] {
  useLang();
  const s = useStore(trophies);
  const pick = useStore(xrPicked);
  const total = TROPHIES.filter((t) => s.earned[t.id]).length;
  const list = TROPHIES.filter((t) => t.group === pick.group);
  const picked = list.find((t) => t.id === pick.id);
  let note = L("Press one to see how to earn it.", "押すと獲得方法が出ます。");
  if (picked) {
    const [have, goal] = progressOf(picked, s);
    note = s.earned[picked.id] ? `${L(...TIER_LABELS[picked.tier])} · “${L(...picked.quip)}”` : picked.secret ? L("A secret. Keep exploring.", "ひみつ。探してみよう。") : `${L(...picked.how)}${goal > 1 ? ` (${have}/${goal})` : ""}`;
  }
  const count = (g: TrophyGroup) => {
    const all = TROPHIES.filter((t) => t.group === g);
    return `${all.filter((t) => s.earned[t.id]).length}/${all.length}`;
  };
  return [
    {
      id: "trophy-groups",
      tab: "trophies",
      title: `${L("Trophies", "トロフィー")} · ${total}/${TROPHIES.length}`,
      columns: 4,
      choices: GROUPS.map((g) => ({ id: g, label: L(...XR_GROUP[g]), active: g === pick.group, onPress: () => xrPicked.set({ group: g, id: null }) })),
    },
    {
      id: "trophy-list",
      tab: "trophies",
      title: `${L(...GROUP_LABELS[pick.group])} · ${count(pick.group)}`,
      note,
      // One to a row: their names are the joke, and two to a row cut them off.
      columns: 1,
      choices: list.map((t) => ({ id: t.id, label: `${s.earned[t.id] ? "★ " : ""}${t.secret && !s.earned[t.id] ? "???" : L(...t.name)}`, active: !!s.earned[t.id], onPress: () => xrPicked.set({ group: pick.group, id: pick.id === t.id ? null : t.id }) })),
    },
  ];
}

// --- the toast --------------------------------------------------------------------------

/** "Trophy earned", over the top of the screen for a few seconds; tap it to see them all.
 *  And once, for anyone who'd already done things before trophies came, a welcome back. */
export function TrophyToast({ ready = true }: { ready?: boolean }) {
  useLang();
  const s = useStore(trophies);
  const [current, setCurrent] = useState<{ id: string; key: number } | null>(null);
  const [restored, setRestored] = useState(s.restored);
  const queue = useRef<string[]>([]);
  const lastAt = useRef(s.latest?.at ?? 0);

  // Each new one into the queue; earning several at once shows them in turn.
  useEffect(() => {
    if (!s.latest || s.latest.at === lastAt.current) return;
    lastAt.current = s.latest.at;
    queue.current.push(s.latest.id);
    setRestored(0);
    if (!current) setCurrent({ id: queue.current.shift()!, key: performance.now() });
  }, [s.latest, current]);
  useEffect(() => {
    // Not over the arrival: the welcome waits until you're in.
    if (!ready) return;
    const timer = setTimeout(() => {
      if (current) {
        const next = queue.current.shift();
        setCurrent(next ? { id: next, key: performance.now() } : null);
      } else if (restored) setRestored(0);
    }, current ? 4200 : 6000);
    return () => clearTimeout(timer);
  }, [current, restored, ready]);

  const t = current ? trophyById(current.id) : null;
  const [shown, closing, last] = usePresence(ready && (!!t || restored > 0), t ? { t } : { t: null as Trophy | null });
  if (!shown || !last) return null;
  const m = motion("toast", closing);
  const style: CSSProperties = {
    ...m.style,
    ...panelStyle,
    position: "fixed",
    left: "50%",
    top: "calc(env(safe-area-inset-top, 0px) + 58px)",
    transform: "translateX(-50%)",
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "10px 16px 10px 12px",
    zIndex: 46,
    cursor: "pointer",
    maxWidth: "calc(100vw - 24px)",
    background: last.t ? `linear-gradient(100deg, ${last.t.hue}ee, rgba(20,18,26,0.95) 55%)` : "rgba(20,18,26,0.95)",
    border: `1px solid ${last.t ? TIER_COLOR[last.t.tier] : ACCENT_COLOR}88`,
    pointerEvents: closing ? "none" : "auto",
  };
  return (
    <button type="button" key={current?.key ?? "restored"} className={m.className} style={{ ...style, font: "inherit", color: "white", textAlign: "left" }} onClick={() => openTrophies(true)} aria-live="polite">
      {last.t ? (
        <>
          <div style={{ flexShrink: 0, filter: `drop-shadow(0 0 10px ${TIER_COLOR[last.t.tier]}aa)` }}>
            <TrophyArt trophy={last.t} size={48} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
            <span style={{ fontSize: 11, letterSpacing: 1.2, textTransform: "uppercase", color: TIER_COLOR[last.t.tier] }}>
              {L("Trophy earned", "トロフィー獲得")} · {L(...TIER_LABELS[last.t.tier])}
            </span>
            <strong style={{ fontSize: 15 }}>{L(...last.t.name)}</strong>
            <span style={{ fontSize: 12, opacity: 0.8 }}>{L(...last.t.quip)}</span>
          </div>
        </>
      ) : (
        <>
          <span style={{ color: ACCENT_COLOR }}>
            <TrophyIcon size={28} />
          </span>
          <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
            <strong style={{ fontSize: 14.5 }}>{L("Trophies are here!", "トロフィー登場!")}</strong>
            <span style={{ fontSize: 12, opacity: 0.85 }}>{L(`You'd already earned ${restored} from your fish log and rides. Tap to see.`, `これまでの釣りや乗りものから${restored}個獲得済み。タップして見る。`)}</span>
          </div>
        </>
      )}
    </button>
  );
}

// --- sharing ----------------------------------------------------------------------------

/** Draws the medal to a picture: 1080×1350, the shape social apps like. */
async function trophyPicture(t: Trophy, earnedAt: number): Promise<Blob | null> {
  // The medal's SVG, rendered off screen and read back as markup.
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-9999px;top:0;";
  document.body.appendChild(host);
  const root = createRoot(host);
  flushSync(() => root.render(<TrophyArt trophy={t} size={600} />));
  const svg = host.querySelector("svg");
  const markup = svg ? new XMLSerializer().serializeToString(svg) : null;
  root.unmount();
  host.remove();
  if (!markup) return null;

  const image = new Image();
  const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
  try {
    image.src = url;
    await image.decode();
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return null;
  // A night sky in the trophy's colour, a glow behind the medal, a few stars.
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, t.hue);
  bg.addColorStop(0.55, "#121019");
  bg.addColorStop(1, "#08070c");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 520, 40, W / 2, 520, 520);
  glow.addColorStop(0, `${TIER_COLOR[t.tier]}66`);
  glow.addColorStop(1, "transparent");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  let seed = t.id.length * 97;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 90; k++) {
    g.fillStyle = `rgba(255,255,255,${0.15 + rand() * 0.5})`;
    g.beginPath();
    g.arc(rand() * W, rand() * H * 0.7, rand() * 2.2 + 0.4, 0, Math.PI * 2);
    g.fill();
  }
  g.drawImage(image, W / 2 - 280, 150, 560, (560 * 140) / 120);
  URL.revokeObjectURL(url);

  g.textAlign = "center";
  g.fillStyle = TIER_COLOR[t.tier];
  g.font = "600 34px system-ui, sans-serif";
  g.fillText(`${L("TROPHY", "トロフィー")} · ${L(...TIER_LABELS[t.tier]).toUpperCase()}`, W / 2, 900);
  g.fillStyle = "#ffffff";
  const lines = wrap(g, L(...t.name), "800 62px system-ui, sans-serif", W - 160);
  lines.forEach((line, k) => g.fillText(line, W / 2, 980 + k * 72));
  const y = 980 + lines.length * 72;
  g.fillStyle = "#f4e6c8";
  wrap(g, `“${L(...t.quip)}”`, "italic 400 36px system-ui, sans-serif", W - 200).forEach((line, k) => g.fillText(line, W / 2, y + 10 + k * 46));
  g.fillStyle = "rgba(255,255,255,0.7)";
  g.font = "500 30px system-ui, sans-serif";
  g.fillText(`${dateOf(earnedAt)} · Seiza`, W / 2, H - 70);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

function wrap(g: CanvasRenderingContext2D, text: string, font: string, width: number): string[] {
  g.font = font;
  return wrapLines(g, text, width).slice(0, 3);
}

/** Share it if this device can share a picture; otherwise save it and copy a caption. */
export async function shareTrophy(t: Trophy, earnedAt: number): Promise<"shared" | "saved" | "cancelled" | "failed"> {
  const caption = L(`I earned “${t.name[0]}” in Seiza. ${t.quip[0]}`, `Seizaで「${t.name[1]}」を獲得!${t.quip[1]}`);
  const blob = await trophyPicture(t, earnedAt).catch(() => null);
  if (!blob) return "failed";
  const file = new File([blob], `seiza-trophy-${t.id}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: L(...t.name), text: caption });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
      // Refused (no user gesture left, say): fall through to saving it.
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  await navigator.clipboard?.writeText(caption).catch(() => undefined);
  return "saved";
}
