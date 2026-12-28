// The konbini's ATM, as Japan's are: a pale cabinet with its blue sign on
// top, the screen tipped back under a hood, privacy fins either side, a
// keypad on its sloping shelf, the card slot with its blinking light, and
// the cash shutter below. Taking money out plays the whole of it: the card
// goes in, the PIN's keyed, the notes are counted, the shutter opens on
// them, they're taken, and the card comes back out.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Builder, canvasTexture, noRaycast, paint } from "../../../src/scene/kit";
import { speak } from "../../../src/guides/speech";
import { atmCard, atmChime, atmCount, atmKey, atmShutter } from "./sounds";

const FONT = "system-ui, 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";

/** The screen's pages: Japanese large, English under, on the ATM's blue. */
function page(ja: string, en: string, extra?: string) {
  return canvasTexture(256, 160, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#e9f6fb");
    g.addColorStop(1, "#bfe3f2");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1d3f7a";
    ctx.fillRect(0, 0, w, 22);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("UMI MART ATM", 8, 11);
    ctx.fillStyle = "#0f3a5a";
    ctx.textAlign = "center";
    ctx.font = `800 24px ${FONT}`;
    ctx.fillText(ja, w / 2, extra ? 60 : 72, w - 16);
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText(en, w / 2, extra ? 88 : 104, w - 16);
    if (extra) {
      ctx.font = `800 30px ${FONT}`;
      ctx.fillText(extra, w / 2, 126, w - 16);
    }
  });
}

/** When each part of a withdrawal happens, seconds from the click. */
const T = {
  cardIn: 0.55,
  keys: [0.8, 1.05, 1.3, 1.55],
  confirm: 1.8,
  count: 2.1,
  open: 3.2,
  out: 3.45,
  take: 4.5,
  shut: 4.65,
  eject: 5.1,
  done: 6.3,
};

let busyUntil = 0;
/** Whether the ATM's in the middle of a withdrawal (another click waits). */
export const atmBusy = () => performance.now() < busyUntil;

/**
 * The ATM, its front to +z, its foot at the origin. Each time `use` goes
 * up, a withdrawal plays; `onCash` is called as the notes are taken.
 */
export function Atm({ w, d, use, onCash }: { w: number; d: number; use: number; onCash: () => void }) {
  const geometry = useMemo(() => {
    const b = new Builder();
    const front = d / 2;
    // The cabinet: pale panels, blue sides, a dark plinth.
    b.box([w - 0.04, 1.4, d], [0, 0.72, 0], "#e3e7eb");
    for (const s of [-1, 1]) b.box([0.025, 1.42, d + 0.01], [s * (w / 2 - 0.012), 0.72, 0], "#2b4f7e");
    b.box([w + 0.01, 0.07, d + 0.02], [0, 0.035, 0], "#22282e");
    // The hood over the screen, and the fins that keep it private.
    b.box([w - 0.04, 0.03, 0.2], [0, 1.31, front + 0.09], "#c9ced3");
    for (const s of [-1, 1]) b.box([0.018, 0.5, 0.24], [s * (w / 2 - 0.05), 1.06, front + 0.11], "#c9ced3");
    // The screen's bezel, tipped back.
    b.box([0.4, 0.3, 0.03], [0, 1.12, front + 0.03], "#30363d", [-0.22, 0, 0]);
    // The keypad shelf, sloping, with its shield, and its keys: digits
    // grey, then cancel (red), correct (yellow) and confirm (green).
    b.box([w - 0.08, 0.025, 0.2], [0, 0.86, front + 0.08], "#c9ced3", [0.45, 0, 0]);
    b.box([0.2, 0.06, 0.008], [-0.06, 0.92, front + 0.17], "#6f8fa8", [-0.2, 0, 0]);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 4; j++) b.box([0.042, 0.012, 0.028], [-0.12 + i * 0.05, 0.87 + j * 0.016, front + 0.13 - j * 0.032], "#f1f3f5", [0.45, 0, 0]);
    for (const [j, c] of [
      [0, "#d9503f"],
      [1, "#e9c23a"],
      [2, "#4caf6a"],
    ] as [number, string][])
      b.box([0.06, 0.012, 0.028], [0.06, 0.87 + j * 0.016, front + 0.13 - j * 0.032], c, [0.45, 0, 0]);
    // The card slot (right), the passbook slot (left), the receipt slot.
    b.box([0.12, 0.04, 0.03], [0.15, 0.98, front + 0.015], "#3a4048");
    b.box([0.09, 0.006, 0.032], [0.15, 0.98, front + 0.016], "#0d0f11");
    b.box([0.16, 0.04, 0.03], [-0.13, 0.98, front + 0.015], "#3a4048");
    b.box([0.14, 0.006, 0.032], [-0.13, 0.98, front + 0.016], "#0d0f11");
    b.box([0.07, 0.004, 0.02], [0.17, 0.78, front + 0.01], "#0d0f11");
    // The cash dispenser's opening, its tray inside.
    b.box([0.34, 0.1, 0.03], [0, 0.66, front + 0.015], "#3a4048");
    b.box([0.3, 0.07, 0.02], [0, 0.66, front + 0.022], "#0d0f11");
    // A mirror strip under the sign (to see who's behind you).
    b.box([w - 0.1, 0.035, 0.006], [0, 1.4, front + 0.003], "#9fb3c4");
    return b.build();
  }, [w, d]);
  const parts = useMemo(() => {
    const card = new THREE.BoxGeometry(0.054, 0.004, 0.086);
    const shutter = new THREE.BoxGeometry(0.3, 0.07, 0.006);
    const notes = new THREE.BoxGeometry(0.16, 0.012, 0.08);
    const led = new THREE.BoxGeometry(0.012, 0.012, 0.006);
    const screen = new THREE.PlaneGeometry(0.34, 0.235);
    return { card, shutter, notes, led, screen };
  }, []);
  const m = useMemo(
    () => ({
      body: paint(),
      card: new THREE.MeshLambertMaterial({ color: "#2f7d4a" }),
      shutter: new THREE.MeshLambertMaterial({ color: "#8f979f" }),
      notes: new THREE.MeshLambertMaterial({ color: "#d8d2b8" }),
      led: new THREE.MeshBasicMaterial({ color: "#3a4a3e", toneMapped: false }),
      screen: new THREE.MeshBasicMaterial({ toneMapped: false }),
    }),
    []
  );
  const pages = useMemo(
    () => ({
      idle: page("いらっしゃいませ", "Withdraw ¥5,000: touch to start"),
      card: page("カードを入れてください", "Please insert your card"),
      pin: [0, 1, 2, 3, 4].map((n) => page("暗証番号を入力", "Enter your PIN", "＊".repeat(n) + "・".repeat(4 - n))),
      busy: page("お取引中です", "Processing: please wait"),
      take: page("お札をお取りください", "Please take your cash", "¥5,000"),
      eject: page("カードをお取りください", "Please take your card"),
      thanks: page("ありがとうございました", "Thank you"),
    }),
    []
  );
  m.screen.map ??= pages.idle;
  useEffect(
    () => () => {
      geometry.dispose();
      for (const g of Object.values(parts)) g.dispose();
      for (const mat of Object.values(m)) mat.dispose();
      for (const t of [pages.idle, pages.card, ...pages.pin, pages.busy, pages.take, pages.eject, pages.thanks]) t?.dispose();
    },
    [geometry, parts, m, pages]
  );

  const card = useRef<THREE.Mesh>(null);
  const shutter = useRef<THREE.Mesh>(null);
  const notes = useRef<THREE.Mesh>(null);
  const started = useRef<number | null>(null);
  const heard = useRef(new Set<string>());
  const paid = useRef(false);
  useEffect(() => {
    if (use === 0) return;
    started.current = performance.now();
    busyUntil = started.current + T.done * 1000;
    heard.current.clear();
    paid.current = false;
    atmChime();
  }, [use]);

  const front = d / 2;
  useFrame(() => {
    const at = started.current;
    const t = at === null ? Infinity : (performance.now() - at) / 1000;
    const once = (key: string, when: number, play: () => void) => {
      if (t >= when && !heard.current.has(key)) {
        heard.current.add(key);
        play();
      }
    };
    // The screen's page for now.
    const show =
      t < T.cardIn ? pages.card : t < T.confirm ? pages.pin[T.keys.filter((k) => t >= k).length] : t < T.out ? pages.busy : t < T.take ? pages.take : t < T.eject + 0.6 ? pages.eject : t < T.done ? pages.thanks : pages.idle;
    if (m.screen.map !== show) {
      m.screen.map = show;
      m.screen.needsUpdate = true;
    }
    if (t < T.done) {
      once("card", 0.05, atmCard);
      T.keys.forEach((k, i) => once(`key${i}`, k, () => atmKey(false)));
      once("confirm", T.confirm, () => atmKey(true));
      once("count", T.count, atmCount);
      once("open", T.open, atmShutter);
      once("out", T.out, () => speak("お札をお取りください。", "ja-JP", { pitch: 1.3, rate: 1.05, who: "atm", voice: "female" }));
      once("take", T.take, () => {
        if (!paid.current) {
          paid.current = true;
          onCash();
        }
      });
      once("shut", T.shut, atmShutter);
      once("eject", T.eject, atmCard);
      once("bye", T.eject + 0.7, atmChime);
    }
    // The card: slid in, gone while it's read, slid back out, taken.
    const c = card.current;
    if (c) {
      const inward = THREE.MathUtils.clamp(t / T.cardIn, 0, 1);
      const outward = THREE.MathUtils.clamp((t - T.eject) / 0.4, 0, 1);
      c.visible = t < T.cardIn || (t >= T.eject && t < T.eject + 1.0);
      const out = t < T.eject ? 1 - inward : outward;
      c.position.set(0.15, 0.98, front + 0.01 + out * 0.06);
    }
    // The shutter drops to open, the notes slide out, and are taken.
    const s = shutter.current;
    if (s) {
      const open = THREE.MathUtils.clamp((t - T.open) / 0.25, 0, 1) * (1 - THREE.MathUtils.clamp((t - T.shut) / 0.25, 0, 1));
      s.position.set(0, 0.66 - open * 0.065, front + 0.034);
    }
    const n = notes.current;
    if (n) {
      const out = THREE.MathUtils.clamp((t - T.out) / 0.3, 0, 1);
      const taken = THREE.MathUtils.clamp((t - T.take) / 0.15, 0, 1);
      n.visible = t >= T.out && t < T.take + 0.15;
      n.position.set(0, 0.66, front + 0.01 + out * 0.05 + taken * 0.12);
    }
    // The card slot's light: blinking green while it wants or gives back the card.
    const blink = (t < T.cardIn || (t >= T.eject && t < T.eject + 1)) && Math.floor(performance.now() / 250) % 2 === 0;
    m.led.color.set(blink ? "#57e07a" : t < T.done ? "#2f6a3a" : "#3a4a3e");
  });

  return (
    <group>
      <mesh geometry={geometry} material={m.body} castShadow receiveShadow />
      <mesh geometry={parts.screen} material={m.screen} position={[0, 1.12, front + 0.047]} rotation={[-0.22, 0, 0]} raycast={noRaycast} />
      <mesh ref={card} geometry={parts.card} material={m.card} visible={false} raycast={noRaycast} />
      <mesh ref={shutter} geometry={parts.shutter} material={m.shutter} position={[0, 0.66, front + 0.034]} raycast={noRaycast} />
      <mesh ref={notes} geometry={parts.notes} material={m.notes} visible={false} raycast={noRaycast} />
      <mesh geometry={parts.led} material={m.led} position={[0.22, 0.98, front + 0.032]} raycast={noRaycast} />
    </group>
  );
}
