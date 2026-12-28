// A Japanese vending machine, as they stand on every corner: the town's pair
// at the street's east end by the crossing, and the one beside Seilter.
//
// A cabinet on a kick plate under a cap, its maker's stripe down each side;
// on its front, behind a bezel and a pane of glass, the lit window of drinks
// (bottles on top, cans below, the little coffee cans at the bottom), each
// with its price tag (blue for cold, red for hot) and button; under that the
// money: a display, the coin and note slots, the IC card reader, the change
// cup; at the foot, the flap you reach in under for your drink. By night it
// throws a cold glow on the pavement in front, and a little real light.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PooledLight } from "../../../src/scene/LightPool";
import { Builder, canvasTexture, FONT, lampNeed, noRaycast, paint, type Vec3 } from "../../../src/scene/kit";

/** Its maker's look: the cabinet's colour, the header's, the name on it. */
export interface VendingLook {
  body: string;
  accent: string;
  brand: string;
  seed: number;
}

/** The front's bands, as fractions of the lit face from its top. */
const FACE = { header: 0.07, display: 0.6, bin: [0.85, 0.965] as [number, number] };
const KICK = 0.07;
const CAP = 0.05;

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const lum = (c: string) => {
  const k = new THREE.Color(c);
  return 0.3 * k.r + 0.59 * k.g + 0.11 * k.b;
};

/** The canvas the face is drawn on, in pixels. */
const CANVAS = { w: 512, h: 1024 };
/** The window of drinks on the canvas: its top and bottom, in pixels. */
const WINDOW_Y = [FACE.header * CANVAS.h + 10, FACE.display * CANVAS.h] as const;
const PALETTE = ["#c8302b", "#2b5c9a", "#e8e2d2", "#2e7a4f", "#c8902f", "#5a3a2a", "#f2f4f6", "#d65f2b", "#7aa83a", "#1d1d1d", "#e0b8c8", "#3f8fb0"];

/** One drink in the window: where it stands on the canvas (its middle,
 *  its shelf), how big, its colours, its tag. */
interface Slot {
  row: number;
  cx: number;
  shelf: number;
  colW: number;
  rowH: number;
  color: string;
  label: string;
  cap: string;
  hot: boolean;
  price: number;
  soldOut: boolean;
}

/** The window's drinks, the same each time for a machine's seed: bottles
 *  on the top two shelves, tall cans on the third, short coffee cans on the last. */
function drinkSlots(seed: number): Slot[] {
  const r = seeded(seed * 7 + 3);
  const [wy0, wy1] = WINDOW_Y;
  const rows = 4;
  const rowH = (wy1 - wy0 - 10) / rows;
  const per = 7;
  const colW = (CANVAS.w - 48) / per;
  const list: Slot[] = [];
  for (let row = 0; row < rows; row++) {
    const top = wy0 + 12 + row * rowH;
    const shelf = top + rowH - 34;
    for (let k = 0; k < per; k++) {
      list.push({
        row,
        cx: 24 + colW * (k + 0.5),
        shelf,
        colW,
        rowH,
        color: PALETTE[Math.floor(r() * PALETTE.length)],
        label: PALETTE[Math.floor(r() * PALETTE.length)],
        cap: r() < 0.5 ? "#f2f4f6" : "#2a2a2a",
        hot: row === 3 || (row === 2 && k > 4),
        price: [110, 130, 150, 160, 180][Math.floor(r() * 5)],
        soldOut: r() < 0.06,
      });
    }
  }
  return list;
}

/** How deep the window of drinks is set into the cabinet, metres. */
const RECESS = 0.07;

/**
 * The drinks, in 3D, in front of the window's back (one mesh for all of
 * them, unlit and vertex-coloured, its shading baked in: lit from inside,
 * it costs a draw and a few thousand triangles). `toX` and `toY` take
 * canvas pixels to the machine's metres; `z` is where they stand.
 */
function drinksGeometry(seed: number, toX: (px: number) => number, toY: (py: number) => number, scale: number, z: number) {
  const b = new Builder();
  for (const s of drinkSlots(seed)) {
    const x = toX(s.cx);
    const foot = toY(s.shelf);
    if (s.row < 2) {
      // A PET bottle: body, label, shoulder, neck, cap.
      const r = s.colW * 0.25 * scale;
      const tall = (s.rowH - 58) * scale;
      b.cylinder(r, r, tall, [x, foot + tall / 2, z], s.color, undefined, 10);
      b.cylinder(r * 1.03, r * 1.03, tall * 0.34, [x, foot + tall * 0.55, z], s.label, undefined, 10);
      b.cylinder(r * 0.4, r, 0.02, [x, foot + tall + 0.01, z], s.color, undefined, 10);
      b.cylinder(r * 0.36, r * 0.36, 0.014, [x, foot + tall + 0.027, z], s.cap, undefined, 8);
    } else {
      const r = s.colW * (s.row === 2 ? 0.26 : 0.23) * scale;
      const tall = (s.row === 2 ? s.rowH - 62 : s.rowH - 76) * scale;
      b.cylinder(r, r, tall, [x, foot + tall / 2, z], s.color, undefined, 12);
      b.cylinder(r * 1.02, r * 1.02, tall * 0.22, [x, foot + tall * 0.5, z], s.label, undefined, 12);
      b.cylinder(r * 0.92, r, 0.006, [x, foot + tall + 0.003, z], "#c9ced3", undefined, 12);
    }
  }
  const g = b.build();
  // Shading baked in: full toward the glass, darker round the sides, a
  // little light from the strip above.
  const normal = g.getAttribute("normal");
  const color = g.getAttribute("color");
  if (normal && color) {
    for (let i = 0; i < color.count; i++) {
      const front = Math.max(0, -normal.getZ(i));
      const k = 0.55 + 0.4 * front + 0.12 * Math.max(0, normal.getY(i));
      color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
    }
  }
  return g;
}

/** A plane showing a band of the face's canvas, from `v0` to `v1` (0 at the bottom), `u0` to `u1` across. */
function facePart(width: number, height: number, u0: number, u1: number, v0: number, v1: number) {
  const g = new THREE.PlaneGeometry(width, height);
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  return g;
}

/** The lit face: header, the window of drinks, the money panel, the take-out slot. */
function faceTexture(look: VendingLook) {
  return canvasTexture(CANVAS.w, CANVAS.h, (ctx, w, h) => {
    const r = seeded(look.seed);
    ctx.fillStyle = look.body;
    ctx.fillRect(0, 0, w, h);
    // The header: the maker's colour and name.
    const hy = FACE.header * h;
    ctx.fillStyle = look.accent;
    ctx.fillRect(0, 0, w, hy);
    ctx.fillStyle = lum(look.accent) > 0.6 ? look.body : "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `italic 900 40px ${FONT}`;
    ctx.fillText(look.brand, w / 2, hy / 2 + 2, w - 40);
    // The window: back-lit, an LED strip along its top, four shelves.
    const wy0 = hy + 10;
    const wy1 = FACE.display * h;
    const grad = ctx.createLinearGradient(0, wy0, 0, wy1);
    grad.addColorStop(0, "#fbfdff");
    grad.addColorStop(1, "#d3dfeb");
    ctx.fillStyle = grad;
    ctx.fillRect(16, wy0, w - 32, wy1 - wy0);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillRect(16, wy0, w - 32, 6);
    for (const slot of drinkSlots(look.seed)) {
      const { cx, shelf, colW, hot, price, soldOut } = slot;
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.fillRect(cx - colW * 0.36, shelf - 2, colW * 0.72, 4);
      // Its tag: blue cold, red hot, the price; its button. (The drink itself
      // stands in front, in 3D: drinksGeometry.)
      ctx.fillStyle = hot ? "#c8302b" : "#2b5c9a";
      ctx.fillRect(cx - colW * 0.46, shelf + 4, colW * 0.92, 13);
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 9px ${FONT}`;
      ctx.fillText(hot ? "あったか〜い" : "つめた〜い", cx, shelf + 11, colW * 0.88);
      ctx.fillStyle = "#1d1d1d";
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(`¥${price}`, cx, shelf + 25);
      ctx.fillStyle = soldOut ? "#e2372f" : "#7cff9e";
      ctx.beginPath();
      ctx.ellipse(cx, shelf + 30, 7, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      if (soldOut) {
        ctx.fillStyle = "#e2372f";
        ctx.font = `800 9px ${FONT}`;
        ctx.fillText("売切", cx, shelf - 6);
      }
    }
    // The money panel: a little darker, the display, the slots, the reader.
    const py0 = wy1 + 12;
    const py1 = FACE.bin[0] * h - 30;
    ctx.fillStyle = "rgba(0,0,0,0.07)";
    ctx.fillRect(16, py0, w - 32, py1 - py0);
    ctx.fillStyle = "#1a1c1f";
    ctx.fillRect(40, py0 + 22, 150, 40);
    ctx.fillStyle = "#7cff9e";
    ctx.font = `700 24px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText("¥    0", 52, py0 + 43);
    ctx.textAlign = "center";
    // IC card reader: a dark pad with a blue ring.
    ctx.fillStyle = "#24272c";
    ctx.fillRect(40, py0 + 84, 150, 80);
    ctx.strokeStyle = "#57b8ff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(115, py0 + 124, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#cfe9ff";
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText("IC", 115, py0 + 125);
    // Coin slot, note slot, the change lever, their labels.
    const sx = w - 150;
    ctx.fillStyle = "#b9bec4";
    ctx.fillRect(sx, py0 + 18, 100, 70);
    ctx.fillStyle = "#1a1c1f";
    ctx.fillRect(sx + 46, py0 + 28, 8, 46);
    ctx.fillStyle = "#b9bec4";
    ctx.fillRect(sx - 20, py0 + 100, 140, 40);
    ctx.fillStyle = "#1a1c1f";
    ctx.fillRect(sx - 6, py0 + 116, 112, 7);
    ctx.fillStyle = "#3a3d42";
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText("硬貨", sx + 50, py0 + 13);
    ctx.fillText("千円札", sx + 50, py0 + 152);
    ctx.fillStyle = "#c8302b";
    ctx.beginPath();
    ctx.arc(sx + 50, py0 + 190, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3a3d42";
    ctx.fillText("おつり", sx - 10, py0 + 192);
    // The take-out slot: dark behind its flap, its label over it.
    ctx.fillStyle = "#3a3d42";
    ctx.font = `800 16px ${FONT}`;
    ctx.fillText("とりだし口  TAKE OUT", w / 2, FACE.bin[0] * h - 14);
    ctx.fillStyle = "#121315";
    ctx.fillRect(60, FACE.bin[0] * h, w - 120, (FACE.bin[1] - FACE.bin[0]) * h);
    // Wear along the foot.
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(40,34,28,${0.04 + r() * 0.08})`;
      ctx.fillRect(r() * w, h * (0.9 + r() * 0.1), 1 + r() * 6, 1 + r() * 3);
    }
  });
}

let haloTexture: THREE.CanvasTexture | null = null;
/** The cold glow it throws on the ground in front: an oval, brightest by its foot. */
function halo() {
  if (haloTexture) return haloTexture;
  haloTexture = canvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, 0, 0, w / 2, 0, h);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.5, "rgba(255,255,255,0.3)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return haloTexture;
}

/**
 * One machine, standing at `at` (the middle of its foot), its front to -z
 * turned by `rotationY`. `size` is its width, height and depth.
 */
export function VendingMachine({ at, rotationY = 0, size = [0.92, 1.84, 0.72], look, light = true }: { at: Vec3; rotationY?: number; size?: Vec3; look: VendingLook; light?: boolean }) {
  const [w, h, d] = size;
  // Built once per look (by its values: a look passed fresh each render must
  // not rebuild, and dispose, the machine's textures every time).
  const { body, accent, brand, seed } = look;
  const faceH = h - KICK - CAP - 0.04;
  const faceY0 = KICK + 0.02;
  // A height on the face, from its band's fraction from the top.
  const fy = (f: number) => faceY0 + faceH * (1 - f);
  const parts = useMemo(() => {
    const b = new Builder();
    const cap = "#" + new THREE.Color(look.body).multiplyScalar(0.82).getHexString();
    b.box([w - 0.04, KICK, d - 0.04], [0, KICK / 2, 0.01], "#26282c");
    // The cabinet, its window of drinks set RECESS deep into its front: the
    // body behind the window, and the front's frame round it.
    const [wy0, wy1] = [fy(FACE.display), fy(FACE.header)];
    const open = w / 2 - 0.06;
    const tall = h - KICK - CAP;
    b.box([w, tall, d - RECESS], [0, KICK + tall / 2, RECESS / 2], look.body);
    const fz = -d / 2 + RECESS / 2;
    b.box([w, h - CAP - wy1, RECESS], [0, (wy1 + h - CAP) / 2, fz], look.body);
    b.box([w, wy0 - KICK, RECESS], [0, (KICK + wy0) / 2, fz], look.body);
    for (const s of [-1, 1]) b.box([w / 2 - open, wy1 - wy0, RECESS], [s * (open + w / 2) / 2, (wy0 + wy1) / 2, fz], look.body);
    b.box([w + 0.02, CAP, d + 0.02], [0, h - CAP / 2, 0], cap);
    // The maker's stripes down each side.
    for (const s of [-1, 1]) {
      b.box([0.004, (h - KICK) * 0.78, 0.07], [s * (w / 2 + 0.002), KICK + (h - KICK) * 0.47, -d / 2 + 0.12], look.accent);
      b.box([0.004, (h - KICK) * 0.78, 0.02], [s * (w / 2 + 0.002), KICK + (h - KICK) * 0.47, -d / 2 + 0.2], look.accent);
    }
    // The bezel round the window of drinks, proud of the face.
    const bz = -d / 2 - 0.0125;
    const ww = w - 0.06;
    const BEZEL = "#2a2d33";
    b.box([ww, 0.03, 0.025], [0, wy1 + 0.015, bz], BEZEL);
    b.box([ww, 0.03, 0.025], [0, wy0 - 0.015, bz], BEZEL);
    for (const s of [-1, 1]) b.box([0.03, wy1 - wy0, 0.025], [s * (ww / 2 - 0.015), (wy0 + wy1) / 2, bz], BEZEL);
    // The take-out flap, its lip; the change cup.
    const [by0, by1] = [fy(FACE.bin[1]), fy(FACE.bin[0])];
    b.box([w * 0.66, by1 - by0 - 0.02, 0.03], [0, (by0 + by1) / 2, -d / 2 - 0.015], "#1b1d21");
    b.box([w * 0.66, 0.02, 0.05], [0, by1 - 0.01, -d / 2 - 0.025], "#3a3d42");
    b.box([0.09, 0.05, 0.05], [-(w / 2 - 0.03) + (w - 0.06) * ((512 - 100) / 512), fy(0.81), -d / 2 - 0.025], "#3a3d42");
    // The face's canvas in three parts: the header above the window, the
    // window's back (set in), and the money panel and take-out below.
    const fw = w - 0.06;
    const vTop = 1 - FACE.header;
    const vBottom = 1 - FACE.display;
    const uOpen = open / fw;
    // Canvas pixels to the machine's metres (the face is seen from -z, so its left is +x).
    const toX = (px: number) => (0.5 - px / CANVAS.w) * fw;
    const toY = (py: number) => faceY0 + faceH * (1 - py / CANVAS.h);
    return {
      body: b.build(),
      header: facePart(fw, faceY0 + faceH - wy1, 0, 1, vTop, 1),
      headerY: (wy1 + faceY0 + faceH) / 2,
      lower: facePart(fw, wy0 - faceY0, 0, 1, 0, vBottom),
      lowerY: (faceY0 + wy0) / 2,
      back: facePart(open * 2, wy1 - wy0, 0.5 - uOpen, 0.5 + uOpen, vBottom, vTop),
      drinks: drinksGeometry(seed, toX, toY, faceH / CANVAS.h, -d / 2 + RECESS - 0.035),
      glass: new THREE.PlaneGeometry(ww - 0.06, wy1 - wy0 - 0.02),
      halo: new THREE.PlaneGeometry(w * 1.9, 1.3).rotateX(-Math.PI / 2),
      glassY: (wy0 + wy1) / 2,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, d, body, accent, seed, faceH]);
  const materials = useMemo(
    () => ({
      body: paint(),
      face: new THREE.MeshBasicMaterial({ map: faceTexture({ body, accent, brand, seed }), toneMapped: false }),
      drinks: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      glass: new THREE.MeshPhongMaterial({ color: "#ffffff", transparent: true, opacity: 0.08, shininess: 140, specular: "#ffffff", depthWrite: false }),
      halo: new THREE.MeshBasicMaterial({ map: halo(), color: "#dcecff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    }),
    [body, accent, brand, seed]
  );
  useEffect(
    () => () => {
      parts.body.dispose();
      parts.header.dispose();
      parts.lower.dispose();
      parts.back.dispose();
      parts.drinks.dispose();
      parts.glass.dispose();
      parts.halo.dispose();
      materials.face.map?.dispose();
      for (const m of Object.values(materials)) m.dispose();
    },
    [parts, materials]
  );
  const glow = useRef(0);
  useFrame(() => {
    const night = lampNeed();
    materials.halo.opacity = 0.4 * night;
    // Soft: someone standing at it is lit, not lit up.
    glow.current = 0.5 * night;
  });
  // Its light, from its window, a little out from it and up, so it falls
  // on the pavement and on whoever's choosing rather than in their face.
  const lightAt: Vec3 = [at[0] - Math.sin(rotationY) * (d / 2 + 0.25), at[1] + 1.6, at[2] - Math.cos(rotationY) * (d / 2 + 0.25)];
  return (
    <>
      <group position={at} rotation={[0, rotationY, 0]}>
        <mesh geometry={parts.body} material={materials.body} castShadow receiveShadow />
        <mesh geometry={parts.header} material={materials.face} position={[0, parts.headerY, -d / 2 - 0.002]} rotation={[0, Math.PI, 0]} />
        <mesh geometry={parts.lower} material={materials.face} position={[0, parts.lowerY, -d / 2 - 0.002]} rotation={[0, Math.PI, 0]} />
        <mesh geometry={parts.back} material={materials.face} position={[0, parts.glassY, -d / 2 + RECESS - 0.002]} rotation={[0, Math.PI, 0]} raycast={noRaycast} />
        <mesh geometry={parts.drinks} material={materials.drinks} raycast={noRaycast} userData={{ navIgnore: true }} />
        <mesh geometry={parts.glass} material={materials.glass} position={[0, parts.glassY, -d / 2 - 0.02]} rotation={[0, Math.PI, 0]} raycast={noRaycast} userData={{ navIgnore: true }} />
        <mesh geometry={parts.halo} material={materials.halo} position={[0, 0.045, -d / 2 - 0.62]} rotation={[0, Math.PI, 0]} raycast={noRaycast} userData={{ navIgnore: true }} />
      </group>
      {light && <PooledLight position={lightAt} color="#e6f2ff" intensityRef={glow} distance={4} />}
    </>
  );
}
