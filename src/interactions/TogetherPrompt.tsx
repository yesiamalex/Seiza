import { useEffect, useState } from "react";
import { ACCENT_COLOR, chipButtonStyle, chipStyle, panelStyle, pillButtonStyle, primaryButtonStyle } from "../ui/styles";
import { Docked } from "../ui/StatusDock";
import { answerTogether, askTogether, cancelTogether, onTogetherStart, togetherAskingLine, togetherAskLine, togetherLabel, useTogether } from "./together";
import { L, useLang } from "../i18n/lang";
import type { TogetherGesture } from "../multiplayer/types";
import { TOGETHER } from "../multiplayer/types";

/**
 * The request someone has made of you ("Bea would like a hug"), your own
 * request while it waits, and short notices about how it went. In the
 * status strip under the top bar (StatusDock), with the other prompts and
 * in their look (chipStyle), on every screen.
 *
 * Otherwise, with someone within reach (`near`, the closest), a small
 * "Bea is close" chip that opens into the together gestures to ask them
 * for, so asking doesn't mean finding the Gestures menu. Dismissed, or
 * once you've done something together, it stays away until they've left
 * and come back. Hidden while you're `busy` (mid-gesture, holding a pose,
 * seated), without forgetting any of that.
 */
export function TogetherPrompt({
  nameOf,
  near = null,
  gestures = [],
  busy = false,
}: {
  nameOf: (id: string) => string;
  busy?: boolean;
  near?: { id: string; name: string } | null;
  gestures?: { name: TogetherGesture; label: string }[];
}) {
  useLang();
  const t = useTogether();
  const request = t.incoming[0];
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(null);
  useEffect(() => {
    // A different person, or nobody: start collapsed, and forget a
    // dismissal once its person has gone.
    setOpen(false);
    if (near?.id !== dismissed) setDismissed(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near?.id]);
  // Having done something together counts as having seen the offer.
  useEffect(() => onTogetherStart(({ partner }) => setDismissed(partner)), []);
  const offer = near && !busy && gestures.length > 0 && dismissed !== near.id ? near : null;
  const prompt = request ? (
        <div role="alertdialog" aria-label={L("A request", "リクエスト")} className="seiza-together-card" style={{ ...panelStyle, display: "flex", flexDirection: "column", gap: 8, width: "min(340px, calc(100vw - 24px))", boxSizing: "border-box", pointerEvents: "auto" }}>
          <span style={{ fontSize: 14 }}>
            {togetherAskLine(nameOf(request.peer), request.gesture)}{L(".", "。")}
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" style={{ ...primaryButtonStyle, flex: 1, padding: "8px 12px" }} onClick={() => answerTogether(request.id, true)}>
              {L("Yes", "はい")}
            </button>
            <button type="button" style={{ ...pillButtonStyle, flex: 1, justifyContent: "center" }} onClick={() => answerTogether(request.id, false)}>
              {L("No thanks", "遠慮します")}
            </button>
          </div>
          <div style={{ height: 3, borderRadius: 2, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
            <div key={request.id} style={{ height: "100%", background: ACCENT_COLOR, animation: `seiza-together-drain ${TOGETHER.requestSeconds}s linear forwards` }} />
          </div>
          <span style={{ fontSize: 11, opacity: 0.7 }}>{L("No answer means no. You can turn off requests in the Gestures menu.", "返事がなければ「いいえ」になります。リクエストはジェスチャーメニューでオフにできます。")}</span>
        </div>
      ) : t.outgoing ? (
        <div style={chipStyle(ACCENT_COLOR)}>
          <span>
            {togetherAskingLine(nameOf(t.outgoing.peer), t.outgoing.gesture)}
          </span>
          <button type="button" style={chipButtonStyle} onClick={cancelTogether}>
            {L("Cancel", "取り消す")}
          </button>
        </div>
      ) : t.notices.length > 0 ? (
        <div role="status" aria-live="polite" style={{ ...chipStyle(), pointerEvents: "none" }}>
          {t.notices[t.notices.length - 1].text}
        </div>
      ) : (
        offer && (
          // A chip that opens into a small card of the gestures to ask for.
          <div style={{ ...chipStyle(ACCENT_COLOR), ...(open ? { flexDirection: "column", alignItems: "stretch", borderRadius: 14, padding: "8px 12px", width: "min(340px, calc(100vw - 24px))" } : null) }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <span style={{ fontSize: 13, flex: 1, minWidth: 0, whiteSpace: open ? undefined : "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {open ? (
                  <>
                    {L("Ask ", "")}<strong>{offer.name}</strong>{L(" for", "さんに頼む")}
                  </>
                ) : (
                  <>
                    <strong>{offer.name}</strong>{L(" is close", "さんが近くにいます")}
                  </>
                )}
              </span>
              {!open && (
                // Says what it opens: "Together…" alone read as a label cut off.
                <button type="button" style={{ ...chipButtonStyle, marginRight: 0 }} onClick={() => setOpen(true)}>
                  {L("Gesture together ▾", "いっしょにジェスチャー ▾")}
                </button>
              )}
              <button
                type="button"
                aria-label={L("Dismiss", "閉じる")}
                style={{ ...chipButtonStyle, padding: "4px 9px", marginRight: open ? 0 : -6 }}
                onClick={() => setDismissed(offer.id)}
              >
                ×
              </button>
            </div>
            {open && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {gestures.map((g) => (
                  <button
                    key={g.name}
                    type="button"
                    style={{ ...chipButtonStyle, marginRight: 0, padding: "7px 12px" }}
                    onClick={() => askTogether(offer.id, g.name)}
                  >
                    {togetherLabel(g.name)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      );
  return (
    <>
      <style>{CSS}</style>
      {prompt && <Docked order={5}>{prompt}</Docked>}
    </>
  );
}

const CSS = `
  /* A yes or no asked of you, on a phone: a full finger's height. */
  @media (pointer: coarse) { .seiza-together-card button { min-height: 40px; } }
  @keyframes seiza-together-drain { from { width: 100%; } to { width: 0%; } }
`;
