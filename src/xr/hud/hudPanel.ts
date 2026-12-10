import { barButtonActiveStyle, panelStyle, pillButtonStyle } from "../../ui/styles";
import { L } from "../../i18n/lang";

/**
 * The VR menu's layout and drawing: a plain 2D canvas, turned into a
 * texture by XrHud.
 *
 * A canvas rather than DOM because an immersive session cannot show DOM
 * over the scene (that is the whole reason this panel exists), and rather
 * than a 3D text library because those fetch their fonts from a CDN at
 * runtime, which this project avoids everywhere else. The same choice the
 * notice boards and signs already make (src/edit/textTexture.ts).
 *
 * The look comes from the flat-screen HUD's own tokens — imported, not
 * copied — so a change to src/ui/styles.ts changes both.
 */

/** Everything the panel shows, and what each control does. Built by the
 *  app (App.tsx), so this module knows nothing about rooms or media. */
export interface XrHudModel {
  title: string;
  /** Everyone in the room, including you. */
  people: number;
  voice: "unavailable" | "off" | "connecting" | "muted" | "live";
  onVoice: () => void;
  gestures: { name: string; label: string; hold: boolean }[];
  activeGesture: string | null;
  onGestureStart: (name: string) => void;
  onGestureEnd: (name: string) => void;
  seiza: { active: boolean; toggle: () => void } | null;
  crouch: { active: boolean; start: () => void; end: () => void } | null;
  /** Shown only while seated or kneeling. */
  standUp: (() => void) | null;
  /** The comfort vignette (src/xr/ComfortVignette.tsx), on or off. */
  comfort?: { active: boolean; toggle: () => void } | null;
  /** Switches the language (English and Japanese), as the flat screen's
   *  日本語 / English button does. */
  onLanguage?: () => void;
  chat: { id: string; name: string; text: string }[];
  onExit: () => void;
  /** Someone's request for a together gesture ("Bea would like a hug"),
   *  answered here in a headset, or null. */
  request?: { text: string; accept: () => void; decline: () => void } | null;
  /** Someone within reach to ask for a together gesture, in a headset as
   *  on a screen, or null. `waiting` is your own request while it waits. */
  together?: { name: string; gestures: { name: string; label: string }[]; onAsk: (gesture: string) => void; waiting: string | null } | null;
  /** Moderation, for an admin (signed in with the admin key before
   *  entering VR): gather everyone here, and for the people nearest you,
   *  mute or unmute, go to them, or remove them. Removing takes a second
   *  press: `removeArmed` is the first one, waiting for it. */
  admin?: {
    onGather: () => void;
    people: { id: string; name: string; mic: boolean; removeArmed: boolean }[];
    onMute: (id: string, mute: boolean) => void;
    onGoTo: (id: string) => void;
    onRemove: (id: string) => void;
  } | null;
  /** More controls, each a titled grid of buttons with an optional line
   *  under the title: the room modes (src/addons) put their weapons,
   *  elements, and instruments here, so a headset has what the flat
   *  screen's mode buttons have. */
  sections?: XrHudSection[];
  /** Which page is showing (see XrHudSection.tab): "main" for the
   *  everyday controls, or a section's tab. One page at a time keeps the
   *  panel a hand's height instead of a scroll. */
  tab?: string;
  onTab?: (tab: string) => void;
}

export interface XrHudSection {
  id: string;
  /** The page it's on: "play", "avatar", "edit", "settings"
   *  (default "more"). Each page gets a tab across the top. */
  tab?: string;
  title: string;
  note?: string;
  /** Buttons to a row (default 3). */
  columns?: number;
  choices: { id: string; label: string; active: boolean; onPress: () => void }[];
}

export interface HudButton {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Press-and-hold rather than click: raise hand, crouch. */
  hold: boolean;
  active: boolean;
  disabled: boolean;
  icon?: "mic" | "micOff" | "exit";
  /** A page's tab: drawn as a segment of the tab bar, not as a button. */
  kind?: "tab";
  onPress: () => void;
  onRelease?: () => void;
}

export interface HudLayout {
  width: number;
  height: number;
  buttons: HudButton[];
  draw: (ctx: CanvasRenderingContext2D, hoverId: string | null, pressedId: string | null) => void;
}

/** Canvas pixels. The panel is drawn at roughly three times the flat
 *  HUD's CSS size, which is what the same text needs to be legible at
 *  arm's length in a headset. */
export const HUD_CANVAS_WIDTH = 960;
const SCALE = 3;
const PAD = 14 * SCALE;
const GAP = 6 * SCALE;
const ROW = 40 * SCALE;
const LABEL = 22 * SCALE;
const GESTURE_COLUMNS = 3;
const FONT = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";

// The flat HUD's tokens. Panels and buttons are drawn a shade more opaque
// than on screen, because in a headset whatever is behind the panel is a
// moving 3D scene rather than a still page, and the text has to win.
const PANEL_FILL = String(panelStyle.background ?? "rgba(18,18,22,0.78)").replace(/[\d.]+\)$/, "0.92)");
const PANEL_BORDER = String(panelStyle.border ?? "1px solid rgba(255,255,255,0.08)").replace(/^.*?(rgba?\(.*\))$/, "$1");
const BUTTON_FILL = String(pillButtonStyle.background ?? "rgba(255,255,255,0.1)");
const BUTTON_BORDER = String(pillButtonStyle.border ?? "1px solid rgba(255,255,255,0.16)").replace(/^.*?(rgba?\(.*\))$/, "$1");
const ACTIVE_FILL = String(barButtonActiveStyle.background ?? "rgba(124,255,158,0.2)");
const ACTIVE_BORDER = String(barButtonActiveStyle.border ?? "1px solid rgba(124,255,158,0.45)").replace(/^.*?(rgba?\(.*\))$/, "$1");
/** Hover is the dock's own (.seiza-bar-btn:hover in HUD.tsx). */
const HOVER_FILL = "rgba(255,255,255,0.18)";
/** Held down: the gold the touch controls use while pressed
 *  (padButtonPressedStyle in TouchControls.tsx). */
const PRESSED_FILL = "rgba(232,195,122,0.32)";
const PRESSED_BORDER = "rgba(232,195,122,0.75)";
const TEXT = "#ffffff";
/** Categories (the page's tab, a section's heading) in Seiza's gold; actions stay as buttons. */
const ACCENT = "#e8c37a";
const TAB_TRACK = "rgba(0,0,0,0.38)";
const TAB_ACTIVE_TEXT = "#1a1408";
const RULE = "rgba(232,195,122,0.28)";
const MUTED_TEXT = "rgba(255,255,255,0.6)";

/** The flat HUD's microphone and leave icons (src/ui/icons.tsx), same
 *  24-unit geometry, as canvas paths. */
const ICON_PATHS: Record<NonNullable<HudButton["icon"]>, string[]> = {
  mic: ["M12 2a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3z", "M5 10a7 7 0 0 0 14 0", "M12 17v4", "M9 21h6"],
  micOff: [
    "M9 9v3a3 3 0 0 0 4.6 2.5",
    "M15 5a3 3 0 0 0-6 0v3",
    "M5 10a7 7 0 0 0 9.5 6.6",
    "M19 10a7 7 0 0 1-1.2 3.9",
    "M12 17v4",
    "M9 21h6",
    "M3 3l18 18",
  ],
  exit: ["M15 3.5H8.5A1.5 1.5 0 0 0 7 5v14a1.5 1.5 0 0 0 1.5 1.5H15", "M11 12h10M18 8.5l3.5 3.5-3.5 3.5"],
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawIcon(ctx: CanvasRenderingContext2D, icon: NonNullable<HudButton["icon"]>, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = TEXT;
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const d of ICON_PATHS[icon]) ctx.stroke(new Path2D(d));
  ctx.restore();
}

/** Cuts text to fit, with an ellipsis, rather than letting it run off. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut}…`;
}

const VOICE_LABEL: Record<XrHudModel["voice"], [string, string]> = {
  unavailable: ["", ""],
  off: ["Voice", "ボイス"],
  connecting: ["Connecting…", "接続中…"],
  muted: ["Unmute", "ミュート解除"],
  live: ["Mute", "ミュート"],
};

const TAB_LABELS: Record<string, [string, string]> = {
  main: ["Main", "メイン"],
  play: ["Play", "遊ぶ"],
  avatar: ["Look", "見た目"],
  edit: ["Edit", "編集"],
  settings: ["Setup", "設定"],
  more: ["More", "その他"],
  trophies: ["Trophies", "トロフィー"],
};

/** Lays the panel out for this model. Height follows the content. */
export function layoutHud(model: XrHudModel): HudLayout {
  const width = HUD_CANVAS_WIDTH;
  const inner = width - PAD * 2;
  const buttons: HudButton[] = [];
  const texts: { text: string; x: number; y: number; size: number; color: string; weight?: number; maxWidth: number; heading?: boolean }[] = [];
  /** A section's heading: gold, bold, a marker before it and a rule after. */
  const heading = (text: string, at: number) => texts.push({ text, x: PAD + 7 * SCALE, y: at + LABEL * 0.62, size: 12 * SCALE, color: ACCENT, weight: 700, maxWidth: inner - 7 * SCALE, heading: true });
  let headerRule = 0;
  let tabTrack: { x: number; y: number; w: number; h: number } | null = null;
  let y = PAD;

  // ---- header: where you are, who's here, and the way out ----
  const exitWidth = 150 * SCALE;
  texts.push({ text: model.title, x: PAD, y: y + ROW * 0.42, size: 17 * SCALE, color: TEXT, weight: 600, maxWidth: inner - exitWidth - GAP });
  texts.push({
    text: L(`${model.people} ${model.people === 1 ? "person" : "people"} here`, `${model.people}人がいます`),
    x: PAD,
    y: y + ROW * 0.86,
    size: 12 * SCALE,
    color: MUTED_TEXT,
    maxWidth: inner - exitWidth - GAP,
  });
  buttons.push({
    id: "exit",
    label: L("Exit VR", "VRを終了"),
    x: width - PAD - exitWidth,
    y,
    w: exitWidth,
    h: ROW,
    hold: false,
    active: false,
    disabled: false,
    icon: "exit",
    onPress: model.onExit,
  });
  y += ROW + GAP;
  headerRule = y;
  y += GAP;

  // ---- the pages, as tabs ----
  const pages = ["main", ...new Set((model.sections ?? []).map((s) => s.tab ?? "more"))];
  const page = model.tab && pages.includes(model.tab) ? model.tab : "main";
  if (pages.length > 1 && model.onTab) {
    const onTab = model.onTab;
    // A bar of segments, the page you're on filled in gold.
    const inset = 2 * SCALE;
    tabTrack = { x: PAD, y, w: inner, h: ROW * 0.85 };
    const w = (inner - inset * 2) / pages.length;
    pages.forEach((id, i) =>
      buttons.push({ id: `tab:${id}`, kind: "tab", label: L(...(TAB_LABELS[id] ?? TAB_LABELS.more)), x: PAD + inset + i * w, y: y + inset, w, h: ROW * 0.85 - inset * 2, hold: false, active: id === page, disabled: false, onPress: () => onTab(id) })
    );
    y += ROW * 0.85 + GAP * 2;
  }
  const main = page === "main" || !model.onTab;

  // ---- a request waiting for an answer: first, so it's seen ----
  if (model.request) {
    const request = model.request;
    texts.push({ text: request.text, x: PAD, y: y + ROW * 0.55, size: 15 * SCALE, color: TEXT, weight: 600, maxWidth: inner });
    y += ROW * 0.9;
    const w = (inner - GAP) / 2;
    buttons.push({ id: "together:yes", label: L("Yes", "はい"), x: PAD, y, w, h: ROW, hold: false, active: true, disabled: false, onPress: request.accept });
    buttons.push({ id: "together:no", label: L("No thanks", "遠慮します"), x: PAD + w + GAP, y, w, h: ROW, hold: false, active: false, disabled: false, onPress: request.decline });
    y += ROW + GAP * 2;
  }

  // ---- someone close enough to ask ----
  if (main && model.together && !model.request) {
    const together = model.together;
    if (together.waiting) {
      texts.push({ text: together.waiting, x: PAD, y: y + LABEL * 0.7, size: 13 * SCALE, color: MUTED_TEXT, maxWidth: inner });
      y += LABEL + GAP;
    } else {
      heading(L(`Ask ${together.name} for`, `${together.name}さんに頼む`), y);
      y += LABEL;
      const w = (inner - GAP * (GESTURE_COLUMNS - 1)) / GESTURE_COLUMNS;
      together.gestures.forEach((gesture, i) => {
        const column = i % GESTURE_COLUMNS;
        const row = Math.floor(i / GESTURE_COLUMNS);
        buttons.push({
          id: `together:${gesture.name}`,
          label: gesture.label,
          x: PAD + column * (w + GAP),
          y: y + row * (ROW + GAP),
          w,
          h: ROW,
          hold: false,
          active: false,
          disabled: false,
          onPress: () => together.onAsk(gesture.name),
        });
      });
      y += Math.ceil(together.gestures.length / GESTURE_COLUMNS) * (ROW + GAP) + GAP;
    }
  }

  // ---- voice and standing up ----
  const rowItems: Omit<HudButton, "x" | "y" | "w" | "h">[] = [];
  if (model.voice !== "unavailable") {
    rowItems.push({
      id: "voice",
      label: L(...VOICE_LABEL[model.voice]),
      hold: false,
      // Green while your microphone is live, as on the flat control bar.
      active: model.voice === "live",
      disabled: model.voice === "connecting",
      icon: model.voice === "muted" ? "micOff" : "mic",
      onPress: model.onVoice,
    });
  }
  if (model.standUp) {
    rowItems.push({ id: "stand", label: L("Stand up", "立つ"), hold: false, active: false, disabled: false, onPress: model.standUp });
  }
  if (model.comfort) {
    rowItems.push({ id: "comfort", label: L("Comfort", "酔い防止"), hold: false, active: model.comfort.active, disabled: false, onPress: model.comfort.toggle });
  }
  if (model.onLanguage) {
    // Named in the language it switches to, as on the flat screen.
    rowItems.push({ id: "language", label: L("日本語", "English"), hold: false, active: false, disabled: false, onPress: model.onLanguage });
  }
  if (main && rowItems.length) {
    const w = (inner - GAP * (rowItems.length - 1)) / rowItems.length;
    rowItems.forEach((item, i) => buttons.push({ ...item, x: PAD + i * (w + GAP), y, w, h: ROW }));
    y += ROW + GAP * 2;
  }

  // ---- gestures ----
  const gestureItems: Omit<HudButton, "x" | "y" | "w" | "h">[] = model.gestures.map((gesture) => ({
    id: `gesture:${gesture.name}`,
    // "(hold)" is in the flat menu's labels already; here holding is how
    // the button works, so the hint is redundant and costs width.
    label: gesture.label.replace(/\s*(\(hold\)|(長押し))\s*$/i, ""),
    hold: gesture.hold,
    active: model.activeGesture === gesture.name,
    disabled: false,
    onPress: () => model.onGestureStart(gesture.name),
    onRelease: gesture.hold ? () => model.onGestureEnd(gesture.name) : undefined,
  }));
  if (model.seiza) {
    const seiza = model.seiza;
    gestureItems.push({ id: "seiza", label: L("Seiza", "正座"), hold: false, active: seiza.active, disabled: false, onPress: seiza.toggle });
  }
  if (model.crouch) {
    const crouch = model.crouch;
    gestureItems.push({ id: "crouch", label: L("Crouch", "しゃがむ"), hold: true, active: crouch.active, disabled: false, onPress: crouch.start, onRelease: crouch.end });
  }
  if (main && gestureItems.length) {
    heading(L("Gestures", "ジェスチャー"), y);
    y += LABEL;
    const w = (inner - GAP * (GESTURE_COLUMNS - 1)) / GESTURE_COLUMNS;
    gestureItems.forEach((item, i) => {
      const column = i % GESTURE_COLUMNS;
      const row = Math.floor(i / GESTURE_COLUMNS);
      buttons.push({ ...item, x: PAD + column * (w + GAP), y: y + row * (ROW + GAP), w, h: ROW });
    });
    y += Math.ceil(gestureItems.length / GESTURE_COLUMNS) * (ROW + GAP) + GAP;
  }

  // ---- more: the room modes' choices ----
  for (const section of model.sections ?? []) {
    if (model.onTab && (section.tab ?? "more") !== page) continue;
    heading(section.title, y);
    y += LABEL;
    if (section.note) {
      texts.push({ text: section.note, x: PAD, y: y + LABEL * 0.6, size: 12 * SCALE, color: TEXT, maxWidth: inner });
      y += LABEL;
    }
    const columns = section.columns ?? GESTURE_COLUMNS;
    const w = (inner - GAP * (columns - 1)) / columns;
    section.choices.forEach((choice, i) => {
      buttons.push({
        id: `${section.id}:${choice.id}`,
        label: choice.label,
        x: PAD + (i % columns) * (w + GAP),
        y: y + Math.floor(i / columns) * (ROW + GAP),
        w,
        h: ROW,
        hold: false,
        active: choice.active,
        disabled: false,
        onPress: choice.onPress,
      });
    });
    y += Math.ceil(section.choices.length / columns) * (ROW + GAP) + GAP;
  }

  // ---- admin ----
  if (main && model.admin) {
    const admin = model.admin;
    texts.push({ text: L("Admin", "管理者"), x: PAD, y: y + LABEL * 0.7, size: 12 * SCALE, color: MUTED_TEXT, maxWidth: inner });
    y += LABEL;
    buttons.push({ id: "admin:gather", label: L("Gather everyone here", "全員をここに集める"), x: PAD, y, w: inner, h: ROW, hold: false, active: false, disabled: false, onPress: admin.onGather });
    y += ROW + GAP;
    // One row a person: the name, then mute, go to, and remove.
    const nameWidth = inner * 0.34;
    const w = (inner - nameWidth - GAP * 3) / 3;
    for (const person of admin.people) {
      texts.push({ text: person.name, x: PAD, y: y + ROW / 2, size: 13 * SCALE, color: TEXT, maxWidth: nameWidth - GAP });
      let x = PAD + nameWidth + GAP;
      buttons.push({
        id: `admin:mute:${person.id}`,
        label: person.mic ? L("Mute", "ミュート") : L("Unmute", "解除"),
        x,
        y,
        w,
        h: ROW,
        hold: false,
        active: false,
        disabled: false,
        icon: person.mic ? "micOff" : "mic",
        onPress: () => admin.onMute(person.id, person.mic),
      });
      x += w + GAP;
      buttons.push({ id: `admin:goto:${person.id}`, label: L("Go to", "移動"), x, y, w, h: ROW, hold: false, active: false, disabled: false, onPress: () => admin.onGoTo(person.id) });
      x += w + GAP;
      buttons.push({
        id: `admin:remove:${person.id}`,
        label: person.removeArmed ? L("Sure?", "本当に?") : L("Remove", "退出"),
        x,
        y,
        w,
        h: ROW,
        hold: false,
        // Lit while it waits for the second press.
        active: person.removeArmed,
        disabled: false,
        onPress: () => admin.onRemove(person.id),
      });
      y += ROW + GAP;
    }
    y += GAP;
  }

  // ---- chat, read-only ----
  // There is no comfortable way to type in a headset yet, so the panel
  // shows what people are saying and leaves replying to voice.
  if (main && model.chat.length) {
    texts.push({ text: L("Chat", "チャット"), x: PAD, y: y + LABEL * 0.7, size: 12 * SCALE, color: MUTED_TEXT, maxWidth: inner });
    y += LABEL;
    for (const message of model.chat) {
      texts.push({ text: `${message.name}: ${message.text}`, x: PAD, y: y + 15 * SCALE, size: 13 * SCALE, color: TEXT, maxWidth: inner });
      y += 21 * SCALE;
    }
    y += GAP;
  }

  const height = Math.ceil(y + PAD - GAP);

  const draw = (ctx: CanvasRenderingContext2D, hoverId: string | null, pressedId: string | null) => {
    ctx.clearRect(0, 0, width, height);
    roundRect(ctx, 1.5, 1.5, width - 3, height - 3, 16 * SCALE);
    ctx.fillStyle = PANEL_FILL;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PANEL_BORDER;
    ctx.stroke();

    // Under the header, a rule across.
    if (headerRule) {
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(PAD, headerRule, width - PAD * 2, 2);
    }
    // The tab bar's track.
    if (tabTrack) {
      roundRect(ctx, tabTrack.x, tabTrack.y, tabTrack.w, tabTrack.h, 12 * SCALE);
      ctx.fillStyle = TAB_TRACK;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.stroke();
    }
    ctx.textBaseline = "middle";
    for (const text of texts) {
      ctx.font = `${text.weight ?? 400} ${text.size}px ${FONT}`;
      ctx.fillStyle = text.color;
      ctx.textAlign = "left";
      const shown = fit(ctx, text.text, text.maxWidth);
      ctx.fillText(shown, text.x, text.y);
      if (text.heading) {
        // A marker before it, a rule after it to the panel's edge.
        roundRect(ctx, PAD, text.y - text.size * 0.45, 3 * SCALE, text.size * 0.9, 1.5 * SCALE);
        ctx.fillStyle = ACCENT;
        ctx.fill();
        const after = text.x + ctx.measureText(shown).width + 5 * SCALE;
        if (after < width - PAD) {
          ctx.fillStyle = RULE;
          ctx.fillRect(after, text.y - 1, width - PAD - after, 2);
        }
      }
    }

    for (const button of buttons) {
      const pressed = pressedId === button.id;
      const hovered = hoverId === button.id && !button.disabled;
      if (button.kind === "tab") {
        // A segment of the bar: the page you're on, gold; the rest, quiet until pointed at.
        if (button.active || hovered || pressed) {
          roundRect(ctx, button.x, button.y, button.w, button.h, 10 * SCALE);
          ctx.fillStyle = button.active ? ACCENT : pressed ? PRESSED_FILL : "rgba(255,255,255,0.1)";
          ctx.fill();
        }
        ctx.font = `${button.active ? 700 : 600} ${13 * SCALE}px ${FONT}`;
        ctx.fillStyle = button.active ? TAB_ACTIVE_TEXT : MUTED_TEXT;
        ctx.textAlign = "center";
        ctx.fillText(fit(ctx, button.label, button.w - 16), button.x + button.w / 2, button.y + button.h / 2 + 1);
        continue;
      }
      roundRect(ctx, button.x, button.y, button.w, button.h, button.h / 2);
      ctx.fillStyle = pressed ? PRESSED_FILL : button.active ? ACTIVE_FILL : hovered ? HOVER_FILL : BUTTON_FILL;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = pressed ? PRESSED_BORDER : button.active ? ACTIVE_BORDER : BUTTON_BORDER;
      ctx.stroke();
      // A sheen along its top: it's something to press.
      ctx.save();
      roundRect(ctx, button.x, button.y, button.w, button.h, button.h / 2);
      ctx.clip();
      const sheen = ctx.createLinearGradient(0, button.y, 0, button.y + button.h * 0.55);
      sheen.addColorStop(0, "rgba(255,255,255,0.1)");
      sheen.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = sheen;
      ctx.fillRect(button.x, button.y, button.w, button.h * 0.55);
      ctx.restore();

      ctx.globalAlpha = button.disabled ? 0.45 : 1;
      ctx.font = `500 ${13 * SCALE}px ${FONT}`;
      ctx.fillStyle = TEXT;
      ctx.textAlign = "center";
      const iconSize = 18 * SCALE;
      const room = button.w - (button.icon ? iconSize + 36 : 24);
      // "Gasshō (thanks)" reads better as "Gasshō" than as "Gasshō (tha…":
      // a parenthetical gloss is the first thing to give up its space.
      const label =
        ctx.measureText(button.label).width > room ? button.label.replace(/\s*\([^)]*\)\s*$/, "") : button.label;
      const labelWidth = Math.min(ctx.measureText(label).width, room);
      const contentWidth = button.icon ? iconSize + 7 * SCALE + labelWidth : labelWidth;
      const left = button.x + (button.w - contentWidth) / 2;
      if (button.icon) drawIcon(ctx, button.icon, left, button.y + (button.h - iconSize) / 2, iconSize);
      const labelX = button.icon ? left + iconSize + 7 * SCALE + labelWidth / 2 : button.x + button.w / 2;
      ctx.fillText(fit(ctx, label, labelWidth + 1), labelX, button.y + button.h / 2 + 1);
      ctx.globalAlpha = 1;
    }
  };

  return { width, height, buttons, draw };
}

/** The button under a point in canvas pixels, if any. */
export function hitTest(layout: HudLayout, x: number, y: number): HudButton | null {
  for (const button of layout.buttons) {
    if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) return button;
  }
  return null;
}
