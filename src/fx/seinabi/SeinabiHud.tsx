/**
 * Seinabi's controls in the Edit panel (anyone editing can launch a show
 * for the room), and its notices: who launched one, or how long to wait.
 */
import { useEffect, useState } from "react";
import { L, useLang } from "../../i18n/lang";
import { useStore } from "../../addons/store";
import { panelStyle, pillButtonStyle } from "../../ui/styles";
import { launchSeinabi, seinabi } from "./seinabi";
import { FireworkIcon, MatsuriIcon, SenrinIcon, YanagiIcon } from "../../ui/icons";
import type { SeinabiShow } from "../../multiplayer/types";
import type { XrHudSection } from "../../xr/hud/hudPanel";

/** The three shows, with an icon each (here and in the ? guide). */
export const SHOWS: { id: SeinabiShow; en: string; ja: string; Icon: typeof FireworkIcon; hint: [string, string] }[] = [
  { id: "matsuri", en: "Matsuri", ja: "祭り", Icon: MatsuriIcon, hint: ["A festival's show: one by one, a crescendo, a golden willow to end", "一発ずつ、だんだん盛り上がり、最後は金色の柳"] },
  { id: "yanagi", en: "Yanagi", ja: "柳", Icon: YanagiIcon, hint: ["Slow golden willows and chrysanthemums", "ゆっくりした金の柳と菊"] },
  { id: "senrin", en: "Senrin", ja: "千輪", Icon: SenrinIcon, hint: ["A thousand little rings, then a big one", "小さな輪がたくさん、最後に大輪"] },
];

/** In the Edit panel: the three shows, and what Seinabi is. */
export function SeinabiLauncher({ disabled }: { disabled?: boolean }) {
  useLang();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: 8 }}>
      <strong style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
        <FireworkIcon size={18} /> {L("Seinabi: fireworks", "セイナビ:花火")}
      </strong>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {SHOWS.map((s) => (
          <button key={s.id} type="button" style={{ ...pillButtonStyle, display: "inline-flex", alignItems: "center", gap: 6 }} disabled={disabled} title={L(...s.hint)} onClick={() => launchSeinabi(s.id)}>
            <s.Icon size={17} /> {L(s.en, s.ja)}
          </button>
        ))}
      </div>
      <small style={{ opacity: 0.7 }}>
        {L(
          "A summer festival's fireworks, 70 m ahead of you, for everyone in the room. Shows go up one after another; you can have two in line at a time, so keep launching to keep the festival going. Best at night.",
          "夏祭りの花火を、前方70mに、部屋の全員へ。順番に一つずつ打ち上がります。一人2つまで順番待ちできるので、続けて打ち上げれば花火大会が続きます。夜がおすすめ。"
        )}
      </small>
    </div>
  );
}

/** Who launched a show, or how long to wait: a few seconds at the top. */
/** In the headset's Edit tab: the three shows, for an editor connected to the room. */
export function useSeinabiXrSections(allowed: boolean): XrHudSection[] {
  useLang();
  if (!allowed) return [];
  return [
    {
      id: "seinabi",
      tab: "edit",
      title: "Seinabi",
      note: L("For the whole room, 70 m where you look.", "部屋のみんなに。見ている方向の70m先。"),
      columns: 3,
      choices: SHOWS.map((s) => ({ id: s.id, label: L(s.en, s.ja), active: false, onPress: () => launchSeinabi(s.id) })),
    },
  ];
}

export function SeinabiNotice() {
  useLang();
  const { notice, noticeAt } = useStore(seinabi);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => tick((n) => n + 1), 4200);
    return () => window.clearTimeout(timer);
  }, [notice, noticeAt]);
  if (!notice || performance.now() - noticeAt > 4000) return null;
  return (
    <div role="status" style={{ ...panelStyle, position: "fixed", left: "50%", top: "max(64px, 14svh)", transform: "translateX(-50%)", padding: "8px 14px", fontSize: 13.5, zIndex: 35, pointerEvents: "none", maxWidth: "calc(100vw - 32px)", display: "flex", alignItems: "center", gap: 8 }}>
      <FireworkIcon size={16} /> {notice}
    </div>
  );
}
