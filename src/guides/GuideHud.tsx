/**
 * Talking to a world's guides on a flat screen or a phone: a "Talk to …"
 * button per guide, and the chat with whoever is open. Each answer can
 * offer to open a card (if the world has cards), to walk you there (the
 * guide leads the way), or to take you there at once. A world mounts this
 * in its overlay (showWorldOverlay), with anything else it shows there.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { panelStyle, pillButtonStyle } from "../ui/styles";
import { useMediaQuery } from "../ui/useMediaQuery";
import { TOUCH_CONTROLS_CLEARANCE_CSS, TOUCH_CONTROLS_SIDE_CLEARANCE_CSS } from "../player/touchControlsMetrics";
import { useExclusiveMenu } from "../ui/exclusiveMenu";

/** From under the top bar down to just above the touch controls. */
const CLEAR_OF_CONTROLS = `calc(100dvh - 64px - ${TOUCH_CONTROLS_CLEARANCE_CSS} - env(safe-area-inset-bottom, 0px))`;
/** A phone on its side: above the D-pad there's barely a strip, so the chat
 *  stands beside it instead, from under the top bar down to just over the
 *  menu button, between the pad and the jump column. */
const BESIDE_PAD: CSSProperties = {
  top: "calc(56px + env(safe-area-inset-top, 0px))",
  bottom: "calc(72px + env(safe-area-inset-bottom, 0px))",
  left: TOUCH_CONTROLS_SIDE_CLEARANCE_CSS,
  width: `min(420px, calc(100vw - ${TOUCH_CONTROLS_SIDE_CLEARANCE_CSS} - 110px))`,
  maxHeight: "none",
};
import { L, useLang } from "../i18n/lang";
import { ask, goTo, hudMounted, lead, MAX_QUESTION, openGuide, setModelOn, useGuides, useWorldHud, type Message } from "./store";

const TRANSLATION: CSSProperties = { marginTop: 5, paddingTop: 5, borderTop: "1px solid rgba(255,255,255,0.12)", fontSize: "0.86em", opacity: 0.72 };

/**
 * A guide's newest reply, as if being typed: a moment of "…", then the words
 * coming in (quicker for English than Japanese, whose characters carry more),
 * then the translation under it. Read out whole to a screen reader at once,
 * and shown at once to anyone who asks for less motion.
 */
function Typing({ text, translation, onDone }: { text: string; translation?: string; onDone: () => void }) {
  const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [shown, setShown] = useState(still ? text.length : -1);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (still) {
      done.current();
      return;
    }
    const japanese = /[぀-ヿ一-鿿]/.test(text);
    const perSecond = japanese ? 26 : 48;
    const start = performance.now() + 450;
    let frame = 0;
    const tick = () => {
      const t = performance.now() - start;
      const n = t < 0 ? -1 : Math.min(text.length, Math.floor((t / 1000) * perSecond));
      setShown(n);
      if (n >= text.length) done.current();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text, still]);
  return (
    <>
      <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
        {text}
        {translation ? ` ${translation}` : ""}
      </span>
      <span aria-hidden="true">
        {shown < 0 ? <span className="seiza-typing-dots">…</span> : text.slice(0, shown)}
        {shown >= text.length && translation && <div style={TRANSLATION}>{translation}</div>}
      </span>
      <style>{`.seiza-typing-dots{display:inline-block;letter-spacing:2px;animation:seiza-typing 0.9s ease-in-out infinite}@keyframes seiza-typing{50%{opacity:.35}}`}</style>
    </>
  );
}

export interface GuideHudProps {
  /** Opens a card a reply points to, for a world that has them. */
  onOpenCard?: (card: string) => void;
  cardTitle?: (card: string) => string;
  /** One line under the guide's name in the chat. */
  tagline?: string;
}

export function GuideHud({ onOpenCard, cardTitle, tagline, fallback = false }: GuideHudProps & { fallback?: boolean }) {
  useLang();
  // Counted, so the fallback (a world without a chat of its own) knows to show.
  useEffect(() => {
    if (fallback) return;
    hudMounted(1);
    return () => hudMounted(-1);
  }, [fallback]);
  tagline ??= L("Knows this world well, and talks offline", "このワールドにくわしく、オフラインで話せます");
  const { guides, open, threads } = useGuides();
  const guide = guides.find((g) => g.id === open);
  // On a touch screen the joystick and buttons fill the bottom: nothing here
  // may reach them. And a town of guides is one button that opens a list,
  // not a column of them down the screen.
  const touch = useMediaQuery("(pointer: coarse)");
  const sideways = useMediaQuery("(max-height: 480px)") && touch;
  const [listing, setListing] = useState(false);
  const many = guides.length > 2;
  const room = touch ? CLEAR_OF_CONTROLS : "calc(100dvh - 64px - 120px)";
  return (
    <>
      {!guide && guides.length > 0 && (
        <div data-seiza-dock-clear style={{ position: "fixed", top: 64, left: 16, zIndex: 30, display: "flex", flexDirection: "column", gap: 6, pointerEvents: "auto", maxWidth: "calc(100vw - 32px)" }}>
          {many && (
            <button type="button" onClick={() => setListing((v) => !v)} style={askButton} aria-expanded={listing} aria-label={L("Talk to someone here", "ここの人と話す")}>
              <span aria-hidden>💬</span> {L(`Talk to… (${guides.length})`, `話しかける…(${guides.length}人)`)}
            </button>
          )}
          {(!many || listing) && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: room, overflowY: "auto", paddingRight: 2 }}>
              {guides.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setListing(false);
                    openGuide(g.id);
                  }}
                  style={askButton}
                  aria-label={L(`Talk to ${g.name}, a guide`, `ガイドの${g.name}と話す`)}
                >
                  <span aria-hidden>💬</span> {L(`Talk to ${g.name}`, `${g.name}と話す`)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {guide && <Chat guideId={guide.id} name={guide.name} messages={threads[guide.id] ?? []} tagline={tagline} onOpenCard={onOpenCard} cardTitle={cardTitle} touch={touch} sideways={sideways} />}
    </>
  );
}

const askButton: CSSProperties = { ...pillButtonStyle, display: "flex", alignItems: "center", gap: 6, fontWeight: 600 };
const small: CSSProperties = { ...pillButtonStyle, fontSize: 12, padding: "3px 9px" };

function Chat({
  guideId,
  name,
  messages,
  tagline,
  onOpenCard,
  cardTitle,
  touch = false,
  sideways = false,
}: {
  touch?: boolean;
  sideways?: boolean;
  guideId: string;
  name: string;
  messages: Message[];
  tagline: string;
  onOpenCard?: (card: string) => void;
  cardTitle?: (card: string) => string;
}) {
  const { model } = useGuides();
  // One panel at a time: opening the edit tools, the text chat or a menu
  // closes this, and this closes them, so they never pile up over the view.
  useExclusiveMenu("guide", true, () => openGuide(null));
  const [text, setText] = useState("");
  const list = useRef<HTMLDivElement>(null);
  // The newest reply types itself out once; replies already typed (or here
  // when the chat opened) stay as they are.
  const typed = useRef<Set<number> | null>(null);
  if (!typed.current) typed.current = new Set(messages.filter((m) => m.from === "guide").map((m) => m.id));
  const newestGuide = [...messages].reverse().find((m) => m.from === "guide")?.id;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);
  useEffect(() => {
    // A phone's keyboard would cover the world; focus only with a real
    // keyboard (or a headset's, which is how you type your own question there).
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, [guideId]);
  const last = messages[messages.length - 1];
  const send = (q: string) => {
    ask(guideId, q);
    setText("");
  };
  return (
    <div
      role="dialog"
      data-seiza-guidecard
      aria-label={L(`Chat with ${name}`, `${name}とのチャット`)}
      style={{
        ...panelStyle,
        position: "fixed",
        top: 64,
        left: 16,
        width: "min(380px, calc(100vw - 32px))",
        // Clear of the touch controls on a phone.
        maxHeight: touch ? `min(560px, ${CLEAR_OF_CONTROLS})` : "min(560px, calc(100vh - 180px))",
        display: "flex",
        flexDirection: "column",
        padding: 0,
        zIndex: 30,
        pointerEvents: "auto",
        fontSize: 14,
        lineHeight: 1.45,
        ...(sideways ? BESIDE_PAD : null),
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") openGuide(null);
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: sideways ? "6px 10px" : "10px 12px", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
        <div style={{ flex: 1 }}>
          <strong>{name}</strong>
          {/* Sideways, every line of height is a line of the answer. */}
          {!sideways && <div style={{ fontSize: 11, opacity: 0.65 }}>{L("Guide", "ガイド")} · {tagline}</div>}
        </div>
        <button type="button" style={pillButtonStyle} onClick={() => openGuide(null)} aria-label={L("Close the chat", "チャットを閉じる")}>
          {L("Close", "閉じる")}
        </button>
      </div>
      {model.available && (
        // An admin's test of a model-backed guide (Seizorai's sandbox): where answers come from.
        <div style={{ padding: "8px 12px", borderBottom: "1px solid rgba(255,255,255,0.1)", display: "grid", gap: 6, fontSize: 12 }}>
          <div role="radiogroup" aria-label={L("Answers from", "回答の出どころ")} style={{ display: "flex", gap: 4, background: "rgba(0,0,0,0.3)", borderRadius: 999, padding: 3 }}>
            {([[false, L("Knowledge base", "ナレッジベース")], [true, L("Model (admin test)", "モデル(管理者テスト)")]] as [boolean, string][]).map(([on, label]) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={model.on === on}
                onClick={() => setModelOn(on)}
                style={{ flex: 1, border: 0, borderRadius: 999, padding: "5px 8px", cursor: "pointer", font: "inherit", fontWeight: model.on === on ? 700 : 500, background: model.on === on ? "#e8c37a" : "transparent", color: model.on === on ? "#1a1408" : "rgba(255,255,255,0.75)" }}
              >
                {label}
              </button>
            ))}
          </div>
          {model.on && (
            <span style={{ opacity: 0.65, lineHeight: 1.4 }}>
              {L(
                "Admins only: your questions go to this world's server and a Cloudflare model, behind guardrails; if it can't answer, the written answer stands.",
                "管理者のみ:質問はこのワールドのサーバーとCloudflareのモデルに送られます(ガードレール付き)。答えられないときは書かれた回答が出ます。"
              )}
            </span>
          )}
        </div>
      )}
      <div ref={list} style={{ flex: 1, overflowY: "auto", padding: "10px 12px", display: "grid", gap: 8, alignContent: "start" }} aria-live="polite">
        {/* The newest reply types itself out; the ones before are as they were. */}
        {messages.map((m) => {
          const mine = m.from === "you";
          const r = m.reply;
          return (
            <div key={m.id} style={{ justifySelf: mine ? "end" : "start", maxWidth: "88%" }}>
              {m.viaModel && <div style={{ fontSize: 10, opacity: 0.55, marginBottom: 2 }}>{L("model", "モデル")}</div>}
              <div
                style={{
                  padding: "7px 10px",
                  borderRadius: 12,
                  background: mine ? "rgba(122,162,255,0.22)" : "rgba(255,200,116,0.14)",
                  border: `1px solid ${mine ? "rgba(122,162,255,0.35)" : "rgba(255,200,116,0.3)"}`,
                }}
              >
                {!mine && m.id === newestGuide && !typed.current!.has(m.id) ? (
                  <Typing text={m.text} translation={r?.translation} onDone={() => typed.current!.add(m.id)} />
                ) : (
                  <>
                    {m.text}
                    {r?.translation && <div style={TRANSLATION}>{r.translation}</div>}
                  </>
                )}
              </div>
              {r && ((r.card && onOpenCard) || r.place) && (
                <div style={{ display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
                  {r.card && onOpenCard && (
                    <button type="button" style={small} onClick={() => onOpenCard(r.card!)}>
                      {L(`Open “${cardTitle?.(r.card) ?? r.card}”`, `「${cardTitle?.(r.card) ?? r.card}」を開く`)}
                    </button>
                  )}
                  {r.place && r.place.walk !== false && (
                    <button type="button" style={small} onClick={() => lead(guideId, r.place!)}>
                      {L("Walk me there", "そこまで案内して")}
                    </button>
                  )}
                  {r.place && (
                    <button type="button" style={small} onClick={() => goTo(r.place!)}>
                      {L("Take me there now", "今すぐ連れて行って")}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {last?.reply && last.reply.suggestions.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {last.reply.suggestions.map((s) => (
              <button key={s} type="button" style={small} onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send(text);
        }}
        style={{ display: "flex", gap: 6, padding: sideways ? 7 : 10, borderTop: "1px solid rgba(255,255,255,0.1)" }}
      >
        <input
          ref={input}
          value={text}
          maxLength={MAX_QUESTION}
          onChange={(event) => setText(event.target.value)}
          placeholder={L(`Say something to ${name}…`, `${name}に話しかける…`)}
          aria-label={L("Your question", "あなたの質問")}
          style={{ flex: 1, minWidth: 0, borderRadius: 999, border: "1px solid rgba(255,255,255,0.2)", background: "rgba(0,0,0,0.25)", color: "inherit", padding: "8px 12px", font: "inherit" }}
        />
        <button type="submit" style={pillButtonStyle} disabled={!text.trim()}>
          {L("Ask", "質問")}
        </button>
      </form>
    </div>
  );
}

/**
 * The guides' chat where the world has none of its own (Seiza's own
 * grounds): for a guide added to any world (the beach's sorbetero). Shown
 * only while no world's GuideHud is, and there's someone to talk to.
 */
export function FallbackGuideHud() {
  const worldHasOne = useWorldHud();
  const { guides } = useGuides();
  if (worldHasOne || guides.length === 0) return null;
  return <GuideHud fallback />;
}
