/**
 * Talking to a guide in a headset, where there's no keyboard: their last
 * answer on a panel beside them, the questions to ask next as buttons,
 * "Walk me there", "Take me there now", and Close. Point and pull the
 * trigger (or pinch), or in a phone viewer look at a button and tap, or
 * keep looking (Seiza's gaze).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { registerGazeTarget } from "../xr/hud/gaze";
import { ask, goTo, lastReply, lead, openGuide, useGuides } from "./store";
import { wrapLines } from "../ui/wrapLines";
import { L, useLang } from "../i18n/lang";

const PX = 900;
const W = 0.9; // metres
/** The tallest it gets: a long answer is drawn smaller rather than filling your view. */
const MAX_H = 0.75;
/** Never nearer your eyes than this: closer, a panel this size is hard to read and crowds you. */
const MIN_DISTANCE = 1.1;
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

interface Button {
  x: number;
  y: number;
  w: number;
  h: number;
  key: string;
  label: string;
  onPress: () => void;
}

const wrap = wrapLines;

export function GuideXr({ guideId }: { guideId: string }) {
  const { threads, guides } = useGuides();
  const messages = threads[guideId];
  const lang = useLang();
  const name = guides.find((g) => g.id === guideId)?.name ?? L("Guide", "ガイド");
  const camera = useThree((s) => s.camera);
  const mesh = useRef<THREE.Mesh>(null);
  const canvas = useMemo(() => document.createElement("canvas"), []);
  // A new texture for each answer: the GPU's copy of a texture keeps the
  // size it was first sent at, so an answer of another length drawn into
  // the same one came out stretched or not at all.
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => () => texture?.dispose(), [texture]);
  const layout = useRef<{ height: number; buttons: Button[] }>({ height: 300, buttons: [] });
  const [height, setHeight] = useState(0.3);

  useEffect(() => {
    const reply = lastReply(guideId);
    if (!reply) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pad = 32;
    const draw = (dry: boolean) => {
      let y = pad;
      const buttons: Button[] = [];
      if (!dry) {
        ctx.fillStyle = "rgba(20,18,26,0.94)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.font = `700 34px ${FONT}`;
      if (!dry) {
        ctx.fillStyle = "#ffd58a";
        ctx.fillText(name, pad, y + 30);
      }
      y += 48;
      ctx.font = `400 30px ${FONT}`;
      for (const line of wrap(ctx, reply.text, PX - pad * 2)) {
        if (!dry) {
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.fillText(line, pad, y + 28);
        }
        y += 40;
      }
      y += 12;
      const choices: { key: string; label: string; onPress: () => void }[] = [
        ...reply.suggestions.slice(0, 4).map((s) => ({ key: `q:${s}`, label: s, onPress: () => ask(guideId, s) })),
        ...(reply.place && reply.place.walk !== false ? [{ key: "lead", label: L("Walk me there", "そこまで案内して"), onPress: () => lead(guideId, reply.place!) }] : []),
        ...(reply.place ? [{ key: "go", label: L("Take me there now", "今すぐ連れて行って"), onPress: () => goTo(reply.place!) }] : []),
        { key: "close", label: L("Close", "閉じる"), onPress: () => openGuide(null) },
      ];
      ctx.font = `600 28px ${FONT}`;
      for (const c of choices) {
        const b: Button = { x: pad, y, w: PX - pad * 2, h: 64, ...c };
        buttons.push(b);
        if (!dry) {
          ctx.fillStyle = c.key === "close" ? "#3a4256" : c.key === "go" || c.key === "lead" ? "#2f8f6f" : "#2f5f9f";
          ctx.beginPath();
          ctx.roundRect(b.x, b.y, b.w, b.h, 16);
          ctx.fill();
          ctx.fillStyle = "#fff";
          ctx.textBaseline = "middle";
          ctx.fillText(wrap(ctx, c.label, b.w - 40)[0] ?? "", b.x + 20, b.y + b.h / 2);
          ctx.textBaseline = "alphabetic";
        }
        y += 76;
      }
      return { height: y + pad - 12, buttons };
    };
    canvas.width = PX;
    canvas.height = 2000;
    const measured = draw(true);
    canvas.height = measured.height;
    layout.current = draw(false);
    const next = new THREE.CanvasTexture(canvas);
    next.colorSpace = THREE.SRGBColorSpace;
    setTexture(next);
    setHeight((W * measured.height) / PX);
  }, [messages, name, guideId, canvas, lang]);

  // Beside the guide and a little toward you, a touch below your eyes,
  // turned to face you, and never nearer than MIN_DISTANCE: it used to be
  // placed from the guide alone, so standing close to them put it in your face.
  const v = useMemo(() => ({ guide: new THREE.Vector3(), head: new THREE.Vector3(), to: new THREE.Vector3(), side: new THREE.Vector3(), at: new THREE.Vector3() }), []);
  useFrame(() => {
    const m = mesh.current;
    const parent = m?.parent;
    if (!m || !parent) return;
    parent.getWorldPosition(v.guide);
    camera.getWorldPosition(v.head);
    v.to.copy(v.head).sub(v.guide).setY(0);
    const apart = v.to.length();
    if (apart < 1e-3) v.to.set(0, 0, 1);
    v.to.normalize();
    v.side.set(v.to.z, 0, -v.to.x);
    v.at.copy(v.guide).addScaledVector(v.side, 0.7).addScaledVector(v.to, Math.min(0.45, apart * 0.3));
    v.at.y = v.head.y - 0.12;
    const dx = v.at.x - v.head.x;
    const dz = v.at.z - v.head.z;
    const flat = Math.hypot(dx, dz);
    if (flat < MIN_DISTANCE) {
      const k = flat > 1e-3 ? MIN_DISTANCE / flat : 0;
      v.at.x = v.head.x + (flat > 1e-3 ? dx * k : -v.to.x * MIN_DISTANCE);
      v.at.z = v.head.z + (flat > 1e-3 ? dz * k : -v.to.z * MIN_DISTANCE);
    }
    m.position.copy(parent.worldToLocal(v.at));
    m.lookAt(v.head);
  });

  const at = (uv: THREE.Vector2) => {
    const x = uv.x * PX;
    const y = (1 - uv.y) * layout.current.height;
    return layout.current.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) ?? null;
  };
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    return registerGazeTarget(m, { keyAt: (uv) => at(uv)?.key ?? null, select: (uv) => at(uv)?.onPress() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pressed = useRef<Button | null>(null);
  const hit = (e: ThreeEvent<PointerEvent>) => (e.uv ? at(e.uv) : null);

  const shrink = Math.min(1, MAX_H / Math.max(height, 1e-3));
  return (
    <mesh
      ref={mesh}
      scale={[W * shrink, height * shrink, 1]}
      renderOrder={20}
      onPointerDown={(e) => {
        e.stopPropagation();
        pressed.current = hit(e);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        const start = pressed.current;
        pressed.current = null;
        if (start && start === hit(e)) start.onPress();
      }}
      onClick={(e) => e.stopPropagation()}
      userData={{ navIgnore: true }}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}
