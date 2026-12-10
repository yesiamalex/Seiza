/**
 * A card in the world, for a headset: what the page shows as a card over
 * the world (a picture opened, an exhibit's explanation, a book, the fish
 * log), which a headset can't see, as a panel a metre ahead: a picture if
 * there is one, a kicker, a title, its paragraphs, and buttons. Point and
 * pull the trigger (or pinch); in a phone viewer, look at a button and tap,
 * or keep looking (gaze.ts). It stays where it opened, so you can lean in,
 * and comes back in front of you when you turn well away.
 *
 * Anything can open one with showXrCard (from the page or a world's code)
 * whenever its card opens, without checking for a headset: the host draws
 * only while one's on (or with ?xrCardPreview, to check it on a screen).
 * Seisugbo's and Seilaya's own panels came first; this is the same panel,
 * for everyone else.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useXR } from "@react-three/xr";
import * as THREE from "three";
import { readXrHead } from "./body/xrPose";
import { registerGazeTarget } from "./hud/gaze";
import { wrapLines } from "../ui/wrapLines";
import { L, useLang } from "../i18n/lang";

export interface XrCardContent {
  /** Which card: a new key places it in front of you afresh. */
  key: string;
  title: string;
  kicker?: string;
  accent?: string;
  paragraphs?: string[];
  /** A picture over the words: a URL (same-origin or CORS-enabled), an
   *  SVG of our own (drawn crisp, 1000 px across), or a canvas drawn for it. */
  picture?: { url: string } | { svg: string } | { canvas: HTMLCanvasElement } | null;
  /** Buttons along the bottom; Close is always last. */
  actions?: { label: string; onPress: () => void }[];
  onClose: () => void;
}

let open: XrCardContent | null = null;
const listeners = new Set<() => void>();

/** Opens a card (or closes it, with null). Harmless outside a headset. */
export function showXrCard(card: XrCardContent | null) {
  open = card;
  for (const listener of listeners) listener();
}

/** Closes it only if it's still the one with this key (a card closing late won't close the next). */
export function closeXrCard(key: string) {
  if (open?.key === key) showXrCard(null);
}

function useXrCard() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => open,
    () => null
  );
}

/** Mounted once, in the Canvas. */
export function XrCardHost() {
  const session = useXR((s) => s.session);
  const preview = useMemo(() => typeof location !== "undefined" && new URLSearchParams(location.search).has("xrCardPreview"), []);
  const card = useXrCard();
  return (session || preview) && card ? <Panel card={card} /> : null;
}

const W = 1.1; // metres across
const PX = 1000; // canvas pixels across
const PAD = 40;
const FONT = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";

interface Button {
  x: number;
  y: number;
  w: number;
  h: number;
  onPress: () => void;
}

function Panel({ card }: { card: XrCardContent }) {
  const lang = useLang();
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const group = useRef<THREE.Group>(null);
  const textMesh = useRef<THREE.Mesh>(null);

  // The picture, if any: loaded, or straight from its canvas.
  const [picture, setPicture] = useState<THREE.Texture | null>(null);
  const source = card.picture;
  useEffect(() => {
    if (!source) {
      setPicture(null);
      return;
    }
    let live = true;
    let texture: THREE.Texture | null = null;
    if ("canvas" in source) {
      texture = new THREE.CanvasTexture(source.canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      setPicture(texture);
    } else if ("svg" in source) {
      // Our own SVG: as an image, then onto a canvas at the panel's resolution.
      const markup = source.svg.includes("xmlns") ? source.svg : source.svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
      const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        if (!live) return;
        const c = document.createElement("canvas");
        c.width = 1000;
        c.height = Math.round((1000 * (img.naturalHeight || 3)) / (img.naturalWidth || 4));
        c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
        texture = new THREE.CanvasTexture(c);
        texture.colorSpace = THREE.SRGBColorSpace;
        setPicture(texture);
      };
      img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    } else {
      new THREE.TextureLoader().setCrossOrigin("anonymous").load(
        source.url,
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          if (live) setPicture((texture = t));
          else t.dispose();
        },
        undefined,
        () => live && setPicture(null)
      );
    }
    return () => {
      live = false;
      texture?.dispose();
    };
  }, [source]);

  // The words and buttons, on a canvas measured to fit them. A texture is
  // sized at its first upload, so each new size gets a new one (a resized
  // canvas in the old texture fails to upload and the card goes blank).
  const canvas = useMemo(() => document.createElement("canvas"), []);
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => () => texture?.dispose(), [texture]);
  const buttons = useRef<Button[]>([]);
  const [textHeight, setTextHeight] = useState(0.3);
  useEffect(() => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const width = PX - PAD * 2;
    // Every line first, to know how tall to make it.
    type Line = { text: string; font: string; color: string; gap: number };
    const lines: Line[] = [];
    const add = (text: string, size: number, color: string, weight: number) => {
      const font = `${weight} ${size}px ${FONT}`;
      ctx.font = font;
      wrapLines(ctx, text, width).forEach((t, k, all) => lines.push({ text: t, font, color, gap: k === all.length - 1 ? size * 1.65 : size * 1.3 }));
    };
    if (card.kicker) add(card.kicker, 28, card.accent ?? "#e8c37a", 700);
    add(card.title, 46, "#ffffff", 700);
    for (const p of card.paragraphs ?? []) add(p, 30, "rgba(255,255,255,0.9)", 400);
    const labels = [...(card.actions ?? []).map((a) => a.label), L("Close", "閉じる")];
    const BH = 78;
    const height = Math.ceil(PAD + lines.reduce((h, l) => h + l.gap, 0) + 10 + BH + PAD);
    canvas.width = PX;
    canvas.height = height;
    ctx.fillStyle = "rgba(18,20,28,0.95)";
    ctx.beginPath();
    ctx.roundRect(0, 0, PX, height, 36);
    ctx.fill();
    ctx.strokeStyle = card.accent ?? "rgba(232,195,122,0.6)";
    ctx.lineWidth = 4;
    ctx.stroke();
    let y = PAD;
    ctx.textBaseline = "top";
    for (const line of lines) {
      ctx.font = line.font;
      ctx.fillStyle = line.color;
      ctx.fillText(line.text, PAD, y);
      y += line.gap;
    }
    y += 10;
    const actions = [...(card.actions ?? []).map((a) => a.onPress), card.onClose];
    const bw = (width - (labels.length - 1) * 16) / labels.length;
    buttons.current = labels.map((label, i) => {
      const b = { x: PAD + i * (bw + 16), y, w: bw, h: BH, onPress: actions[i] };
      ctx.fillStyle = i === labels.length - 1 ? "#3a4256" : "#2f6fd0";
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 20);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `700 32px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2, b.w - 20);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      return b;
    });
    setTexture((old) => {
      const size = `${canvas.width}x${canvas.height}`;
      if (old && old.userData.size === size) {
        old.needsUpdate = true;
        return old;
      }
      const t = new THREE.CanvasTexture(canvas);
      t.userData.size = size;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    });
    setTextHeight((W * height) / PX);
  }, [card, canvas, lang]);

  // In front of you when it opens; back in front if you turn well away.
  const head = useMemo(() => new THREE.Vector3(), []);
  const headQ = useMemo(() => new THREE.Quaternion(), []);
  const forward = useMemo(() => new THREE.Vector3(), []);
  const goal = useMemo(() => new THREE.Vector3(), []);
  const toPanel = useMemo(() => new THREE.Vector3(), []);
  const placed = useRef<string | null>(null);
  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    if (!gl.xr.isPresenting || !readXrHead(gl, head, headQ)) {
      camera.getWorldPosition(head);
      camera.getWorldQuaternion(headQ);
    }
    forward.set(0, 0, -1).applyQuaternion(headQ).setY(0).normalize();
    goal.copy(head).addScaledVector(forward, 1.05);
    goal.y = head.y - 0.08;
    if (placed.current !== card.key) {
      g.position.copy(goal);
      placed.current = card.key;
    } else if (toPanel.copy(g.position).sub(head).setY(0).normalize().dot(forward) < 0.5) {
      g.position.lerp(goal, 1 - Math.exp(-delta * 2.5));
    }
    g.lookAt(head.x, g.position.y, head.z);
  });

  const buttonAt = (uv: THREE.Vector2) => {
    const x = uv.x * PX;
    const y = (1 - uv.y) * canvas.height;
    return buttons.current.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) ?? null;
  };
  useEffect(() => {
    const m = textMesh.current;
    if (!m) return;
    return registerGazeTarget(m, {
      keyAt: (uv) => {
        const b = buttonAt(uv);
        return b ? String(buttons.current.indexOf(b)) : null;
      },
      select: (uv) => buttonAt(uv)?.onPress(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pressed = useRef<Button | null>(null);
  const hit = (event: ThreeEvent<PointerEvent>) => (event.uv ? buttonAt(event.uv) : null);

  const image = picture?.image as { width?: number; height?: number } | undefined;
  const aspect = image?.width && image.height ? image.width / image.height : 4 / 3;
  const imageW = source ? Math.min(W, 0.62 * aspect) : 0;
  const imageH = source ? imageW / aspect : 0;
  const top = (imageH + (source ? 0.02 : 0) + textHeight) / 2;
  return (
    <group ref={group}>
      {source && (
        <mesh position={[0, top - imageH / 2, 0]} renderOrder={20}>
          <planeGeometry args={[imageW, imageH]} />
          {/* Keyed: a material compiled without a map ignores one given later (white). */}
          <meshBasicMaterial key={picture?.uuid ?? "none"} map={picture} color={picture ? "#ffffff" : "#333"} toneMapped={false} />
        </mesh>
      )}
      <mesh
        ref={textMesh}
        position={[0, top - imageH - (source ? 0.02 : 0) - textHeight / 2, 0]}
        scale={[W, textHeight, 1]}
        renderOrder={20}
        onPointerDown={(event) => {
          event.stopPropagation();
          pressed.current = hit(event);
        }}
        onPointerUp={(event) => {
          event.stopPropagation();
          const start = pressed.current;
          pressed.current = null;
          if (start && start === hit(event)) start.onPress();
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial key={texture?.uuid ?? "none"} map={texture} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}
