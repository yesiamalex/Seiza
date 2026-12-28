import { Fragment, useEffect, useRef } from "react";
import { useExclusiveMenu } from "./exclusiveMenu";
import { useDismissOnOutside } from "./useDismissOnOutside";
import { CloseIcon, EditIcon, FireworkIcon } from "./icons";
import { SHOWS } from "../fx/seinabi/SeinabiHud";
import { ACCENT_COLOR, panelStyle, pillButtonStyle, primaryButtonStyle } from "./styles";
import { Credit } from "./Credit";
import { L, useLang } from "../i18n/lang";

/** The guide's words in Japanese, looked up by their English. */
const JA: Record<string, string> = {
  Move: "移動",
  Interact: "操作",
  Shortcuts: "ショートカット",
  "In a headset": "VRヘッドセット",
  "With a keyboard": "キーボード",
  "Walk (or arrow keys)": "歩く(矢印キーでも可)",
  "Hold to run": "押したままで走る",
  "Hold to crouch (slower, quieter); swimming, to dive": "押したままでしゃがむ(ゆっくり、静かに)。泳いでいるときは潜る",
  "Jump, or stand up; swimming, to rise": "ジャンプ、または立ち上がる。泳いでいるときは浮上",
  "Jump, or stand up": "ジャンプ、または立ち上がる",
  "Look around": "見回す",
  Zoom: "ズーム",
  "Walk to a spot on the floor": "床の場所まで歩く",
  "Sit, open doors, use screens": "座る、ドアを開ける、スクリーンを使う",
  Gestures: "ジェスチャー",
  "Kneel in seiza. Stay a minute and see what happens": "正座する。1分そのままでいると…",
  "Avatar menu, and seiza reactions on or off": "アバターメニュー、正座リアクションのオン・オフ",
  "First / third person": "一人称 / 三人称",
  "Move tool (while editing)": "移動ツール(編集中)",
  "Rotate tool (while editing)": "回転ツール(編集中)",
  "Resize tool (while editing)": "大きさツール(編集中)",
  "Close a menu": "メニューを閉じる",
  "This guide": "このガイド",
  "Turn it toward you for the menu": "自分に向けるとメニューが開く",
  "Pin the menu in front of you": "メニューを目の前に固定",
  "Move; push it to stand up from a seat": "移動。倒すと席から立ち上がる",
  "Walk; slide your thumb to turn": "歩く。親指をすべらせて向きを変える",
  "Double-tap forward to run": "前を2回タップで走る",
  "Hold the pad's centre; slide onto an arrow to sneak": "パッドの中央を長押し。矢印へすべらせて忍び足",
  "Kneel; stay a minute and see what happens": "正座する。1分そのままでいると…",
  Drag: "ドラッグ",
  Scroll: "スクロール",
  Space: "スペース",
  "Double-click": "ダブルクリック",
  Click: "クリック",
  "Left palm": "左の手のひら",
  Stick: "スティック",
  Pad: "パッド",
  "Tap ↑↑": "↑↑ をタップ",
  Jump: "ジャンプ",
  Crouch: "しゃがむ",
  Seiza: "正座",
  Pinch: "ピンチ",
  "Double-tap": "ダブルタップ",
  Tap: "タップ",
  "Pick up a ball; click again to throw it": "ボールを拾う。もう一度クリックで投げる",
  "Ring a ride's bell (ExerSeiza)": "乗りもののベルを鳴らす(ExerSeiza)",
  "Skateboard tricks in the air: flip, grab, spin (Shift: another)": "スケボーのトリック(空中で):フリップ、グラブ、スピン(Shiftで別の技)",
  "Hold for a manual on the skateboard": "押し続けてスケボーのマニュアル",
  "Ring the bell (ExerSeiza)": "ベルを鳴らす(ExerSeiza)",
  "Get off a ride (ExerSeiza)": "乗りものから降りる(ExerSeiza)",
  "Get off a ride, put an instrument down, sheathe a weapon (after closing any menu)": "乗りものから降りる・楽器を置く・武器をしまう(開いているメニューを閉じてから)",
  "Go through the rides; Shift+T back (ExerSeiza)": "乗りものを切り替え、Shift+Tで戻る(ExerSeiza)",
  "Brake a ride; stopped, back up (ExerSeiza)": "乗りもののブレーキ、止まってから後ろへ(ExerSeiza)",
  "Hand on its head": "頭に手を置く",
  "Pat a pet (Pets)": "ペットをなでる(ペット)",
  "Get off": "降りる",
  "Right trigger": "右トリガー",
  "Left trigger": "左トリガー",
  "Ride on (ExerSeiza); at the bow, hold, pull back, and let go to shoot (Fantasy)": "進む(ExerSeiza)、弓に寄せて押したまま引き、離して射る(ファンタジー)",
  "Strum down and up across the strings; draw a violin's bow across its strings": "弦の上を下へも上へもかき鳴らす。バイオリンは弓を弦の上で動かす",
  "Right hand": "右手",
  "Brake (ExerSeiza)": "ブレーキ(ExerSeiza)",
  "Bell": "ベル",
  "Pick up a ball; tap again to throw it": "ボールを拾う。もう一度タップで投げる",
  "Stand at a mirror to see yourself": "鏡の前に立つと自分が映る",
  Mirror: "鏡",
  "Look up": "見上げる",
  "Seigazing: on a clear night, the real constellations come out; click a name for its story": "星を見上げる:晴れた夜、本物の星座が浮かぶ。名前をクリックするとその物語",
  "Ball": "ボール",
  "Grip": "グリップ",
  "Pick something up (a ball, or anything if you edit); let go to throw": "物をつかむ(ボール、編集者は何でも)。離すと投げる",
  "Right stick": "右スティック",
  "Turn (snaps or smooth: menu, Setup)": "回転(スナップかなめらか:メニューの設定)",
  "Trigger": "トリガー",
  "Hands": "ハンド",
  "Pinch to press; pinch and hold to teleport; touch keys to play": "つまんで押す。長くつまんでテレポート。鍵盤は指でタッチ",
  "Wrist": "手首",
  "Fantasy: your health and meter, on the back of your left wrist": "ファンタジー:体力とゲージは左手首の甲に",
};
const tr = (text: string) => L(text, JA[text] ?? text);

const SEEN_KEY = "seiza:controls-guide-seen";

/** Whether this browser has already dismissed the guide once. Storage can
 *  be blocked (private mode, previews); then it just shows each visit. */
export function hasSeenControlsGuide(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markControlsGuideSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Not remembered; it shows again next visit. Harmless.
  }
}

type Row = [keys: string[], action: string];

// Kept to what's actually wired up (PlayerRig.tsx, App.tsx, TouchControls),
// and short on purpose: the gestures and avatar panels label themselves.
const KEYBOARD: { title: string; rows: Row[] }[] = [
  {
    title: "Move",
    rows: [
      [["W", "A", "S", "D"], "Walk (or arrow keys)"],
      [["Shift"], "Hold to run"],
      [["Z"], "Hold to crouch (slower, quieter); swimming, to dive"],
      [["Space"], "Jump, or stand up; swimming, to rise"],
      [["Drag"], "Look around"],
      [["Scroll"], "Zoom"],
    ],
  },
  {
    title: "Interact",
    rows: [
      [["Double-click"], "Walk to a spot on the floor"],
      [["Click"], "Sit, open doors, use screens"],
      [["1–0"], "Gestures"],
      [["3"], "Kneel in seiza. Stay a minute and see what happens"],
      [["Ball"], "Pick up a ball; click again to throw it"],
      [["B"], "Ring a ride's bell (ExerSeiza)"],
      [["J", "K", "L"], "Skateboard tricks in the air: flip, grab, spin (Shift: another)"],
      [["M"], "Hold for a manual on the skateboard"],
      [["Esc"], "Get off a ride, put an instrument down, sheathe a weapon (after closing any menu)"],
      [["T"], "Go through the rides; Shift+T back (ExerSeiza)"],
      [["S"], "Brake a ride; stopped, back up (ExerSeiza)"],
      [["Mirror"], "Stand at a mirror to see yourself"],
      [["Look up"], "Seigazing: on a clear night, the real constellations come out; click a name for its story"],
    ],
  },
  {
    title: "Shortcuts",
    rows: [
      [["C"], "Avatar menu, and seiza reactions on or off"],
      [["V"], "First / third person"],
      [["Y"], "Trophies: what you've done, and what's left"],
      [["G"], "Move tool (while editing)"],
      [["R"], "Rotate tool (while editing)"],
      [["Shift", "S"], "Resize tool (while editing)"],
      [["Esc"], "Close a menu"],
      [["?"], "This guide"],
    ],
  },
  // Read here, before the headset goes on: inside one, this guide is a
  // flat page the headset cannot show (see src/xr/hud).
  {
    title: "In a headset",
    rows: [
      [["Left palm"], "Turn it toward you for the menu"],
      [["X"], "Pin the menu in front of you"],
      [["Stick"], "Move; push it to stand up from a seat"],
      [["Right stick"], "Turn (snaps or smooth: menu, Setup)"],
      [["Right trigger"], "Ride on (ExerSeiza); at the bow, hold, pull back, and let go to shoot (Fantasy)"],
      [["Right hand"], "Strum down and up across the strings; draw a violin's bow across its strings"],
      [["Left trigger"], "Brake (ExerSeiza)"],
      [["A"], "Ring the bell (ExerSeiza)"],
      [["B"], "Get off a ride (ExerSeiza)"],
      [["Hand on its head"], "Pat a pet (Pets)"],
      [["Grip"], "Pick something up (a ball, or anything if you edit); let go to throw"],
      [["Hands"], "Pinch to press; pinch and hold to teleport; touch keys to play"],
      [["Wrist"], "Fantasy: your health and meter, on the back of your left wrist"],
    ],
  },
];

const TOUCH: { title: string; rows: Row[] }[] = [
  {
    title: "Move",
    rows: [
      [["Pad"], "Walk; slide your thumb to turn"],
      [["Tap ↑↑"], "Double-tap forward to run"],
      [["Jump"], "Jump, or stand up"],
      [["Crouch"], "Hold the pad's centre; slide onto an arrow to sneak"],
      [["Seiza"], "Kneel; stay a minute and see what happens"],
      [["Drag"], "Look around"],
      [["Pinch"], "Zoom"],
    ],
  },
  {
    title: "Interact",
    rows: [
      [["Double-tap"], "Walk to a spot on the floor"],
      [["Tap"], "Sit, open doors, use screens"],
      [["Ball"], "Pick up a ball; tap again to throw it"],
      [["Bell"], "Ring a ride's bell (ExerSeiza)"],
      [["Get off"], "Get off a ride (ExerSeiza)"],
    ],
  },
  // A tablet can have a keyboard attached (Bluetooth, folio), and every
  // key binding works there too, so they're listed rather than hidden.
  // There's no reliable way to detect one before a key is pressed.
  {
    title: "With a keyboard",
    rows: [
      [["W", "A", "S", "D"], "Walk (or arrow keys)"],
      [["Shift"], "Hold to run"],
      [["Z"], "Hold to crouch (slower, quieter); swimming, to dive"],
      [["Space"], "Jump, or stand up; swimming, to rise"],
      [["1–0"], "Gestures"],
      [["3"], "Kneel in seiza. Stay a minute and see what happens"],
      [["C"], "Avatar menu, and seiza reactions on or off"],
      [["V"], "First / third person"],
      [["Y"], "Trophies: what you've done, and what's left"],
      [["G"], "Move tool (while editing)"],
      [["R"], "Rotate tool (while editing)"],
      [["Shift", "S"], "Resize tool (while editing)"],
      [["Esc"], "Close a menu"],
      [["?"], "This guide"],
    ],
  },
];

interface ControlsGuideProps {
  open: boolean;
  onClose: () => void;
  /** Show touch controls instead of keyboard and mouse. */
  touch: boolean;
}

/**
 * A short card of controls, shown on a first visit and reopened with "?"
 * or the help button. Kept light: no backdrop dimming the world, closes
 * on Esc, "Got it", or a press outside, and remembers that it was seen
 * so it doesn't greet a returning visitor every time.
 */
export function ControlsGuide({ open, onClose, touch }: ControlsGuideProps) {
  useLang();
  const rootRef = useRef<HTMLDivElement>(null);
  const close = () => {
    markControlsGuideSeen();
    onClose();
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useExclusiveMenu("controls-guide", open, () => closeRef.current());
  useDismissOnOutside(rootRef, open, () => closeRef.current());

  // Focus "Got it" so Enter dismisses the guide, but without scrolling
  // to it: autoFocus scrolled the panel to its bottom on open, hiding
  // the first rows, which are the ones a newcomer most needs.
  const gotItRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) gotItRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  const sections = touch ? TOUCH : KEYBOARD;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-labelledby="seiza-guide-title"
      className="seiza-guide"
      style={{
        ...panelStyle,
        // Hangs from just under the top bar and drops down into view, like
        // the other top menus, rather than rising from the middle. Centred
        // horizontally with auto margins rather than a translate, since the
        // drop-in animation owns `transform`.
        position: "absolute",
        top: "calc(60px + env(safe-area-inset-top, 0px))",
        left: 0,
        right: 0,
        margin: "0 auto",
        zIndex: 40,
        width: "min(380px, calc(100vw - 32px))",
        // Never the full screen: it stops well clear of the bottom bar and
        // D-pad and scrolls inside instead.
        maxHeight: "max(220px, min(520px, calc(100svh - 60px - env(safe-area-inset-top, 0px) - 180px)))",
        overflowY: "auto",
        boxSizing: "border-box",
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        pointerEvents: "auto",
      }}
    >
      <style>{GUIDE_CSS}</style>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <strong id="seiza-guide-title" style={{ fontSize: 15 }}>
          {L("Controls", "操作方法")}
        </strong>
        <button type="button" aria-label={L("Close", "閉じる")} onClick={close} style={{ ...pillButtonStyle, padding: 6 }}>
          <CloseIcon size={14} />
        </button>
      </div>

      {sections.map((section) => (
        <Fragment key={section.title}>
        {/* Seinabi before the headset's controls, which few need. */}
        {section.title === "In a headset" && <SeinabiGuide />}
        <section style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h3 style={{ margin: 0, fontSize: 11, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: ACCENT_COLOR, opacity: 0.85 }}>
            {tr(section.title)}
          </h3>
          <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 12, rowGap: 6, alignItems: "center" }}>
            {section.rows.map(([keys, action]) => (
              <div key={action} style={{ display: "contents" }}>
                <dt style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                  {keys.map((key) => (
                    <kbd key={key} style={kbdStyle}>
                      {tr(key)}
                    </kbd>
                  ))}
                </dt>
                <dd style={{ margin: 0, fontSize: 13, opacity: 0.85, minWidth: 0 }}>{tr(action)}</dd>
              </div>
            ))}
          </dl>
        </section>
        </Fragment>
      ))}
      {!sections.some((section) => section.title === "In a headset") && <SeinabiGuide />}

      <button type="button" onClick={close} style={{ ...primaryButtonStyle, padding: "9px 14px", fontSize: 13 }} ref={gotItRef}>
        {L("Got it", "わかった")}
      </button>
      <small style={{ opacity: 0.55, textAlign: "center", marginTop: -4 }}>
        {L("Press ? or the ? button to see this again.", "? キーか ? ボタンでもう一度表示できます。")}
      </small>
      <Credit />
    </div>
  );
}

/** Seinabi, the room's fireworks: where to find them, and the three shows. */
function SeinabiGuide() {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <h3 style={{ margin: 0, fontSize: 11, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: ACCENT_COLOR, opacity: 0.85, display: "flex", alignItems: "center", gap: 6 }}>
        <FireworkIcon size={14} /> {L("Seinabi: fireworks", "セイナビ:花火")}
      </h3>
      <p style={{ margin: 0, fontSize: 13, opacity: 0.85, lineHeight: 1.45 }}>
        {L("Open ", "")}
        <kbd style={{ ...kbdStyle, display: "inline-flex", alignItems: "center", gap: 4, verticalAlign: "middle" }}>
          <EditIcon size={12} /> {L("Edit", "編集")}
        </kbd>
        {L(
          " and pick a show near the bottom. It goes up 70 m ahead of you, for everyone in the room. You can have two in line; best at night.",
          " を開き、下の方からショーを選びます。前方70mに、部屋の全員へ打ち上がります。一人2つまで順番待ちできます。夜がおすすめ。"
        )}
      </p>
      <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 12, rowGap: 6, alignItems: "center" }}>
        {SHOWS.map((s) => (
          <div key={s.id} style={{ display: "contents" }}>
            <dt style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600 }}>
              <s.Icon size={20} style={{ color: "#f2b84b" }} /> {L(s.en, s.ja)}
            </dt>
            <dd style={{ margin: 0, fontSize: 13, opacity: 0.85, minWidth: 0 }}>{L(...s.hint)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const kbdStyle: React.CSSProperties = {
  display: "inline-block",
  minWidth: 20,
  padding: "3px 7px",
  borderRadius: 6,
  fontSize: 11,
  fontFamily: "system-ui, sans-serif",
  textAlign: "center",
  whiteSpace: "nowrap",
  background: "rgba(255,255,255,0.08)",
  border: "1px solid rgba(255,255,255,0.18)",
  borderBottomWidth: 2,
};

const GUIDE_CSS = `
  .seiza-guide { animation: seiza-guide-in 320ms var(--seiza-ease, ease-out) both; transform-origin: top center; }
  @keyframes seiza-guide-in {
    from { opacity: 0; transform: translateY(-10px) scale(0.98); }
    to { opacity: 1; transform: none; }
  }
  @media (prefers-reduced-motion: reduce) { .seiza-guide { animation: none; } }
`;
