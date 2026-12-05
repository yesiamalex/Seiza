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

/** The lit face: header, the window of drinks, the money panel, the take-out slot. */
function faceTexture(look: VendingLook) {
  return canvasTexture(512, 1024, (ctx, w, h) => {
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
    const rows = 4;
    const rowH = (wy1 - wy0 - 10) / rows;
    const per = 7;
    const colW = (w - 48) / per;
    const palette = ["#c8302b", "#2b5c9a", "#e8e2d2", "#2e7a4f", "#c8902f", "#5a3a2a", "#f2f4f6", "#d65f2b", "#7aa83a", "#1d1d1d", "#e0b8c8", "#3f8fb0"];
    for (let row = 0; row < rows; row++) {
      const top = wy0 + 12 + row * rowH;
      const shelf = top + rowH - 34;
      for (let k = 0; k < per; k++) {
        const cx = 24 + colW * (k + 0.5);
        const color = palette[Math.floor(r() * palette.length)];
        const label = palette[Math.floor(r() * palette.length)];
        ctx.fillStyle = "rgba(0,0,0,0.12)";
        ctx.fillRect(cx - colW * 0.36, shelf - 2, colW * 0.72, 4);
        if (row < 2) {
          // A PET bottle: body, shoulder, neck, cap, label.
          const bw = colW * 0.5;
          const bh = rowH - 58;
          ctx.fillStyle = color;
          ctx.fillRect(cx - bw / 2, shelf - bh, bw, bh);
          ctx.beginPath();
          ctx.moveTo(cx - bw / 2, shelf - bh);
          ctx.lineTo(cx - bw / 5, shelf - bh - 12);
          ctx.lineTo(cx + bw / 5, shelf - bh - 12);
          ctx.lineTo(cx + bw / 2, shelf - bh);
          ctx.fill();
          ctx.fillStyle = r() < 0.5 ? "#f2f4f6" : "#2a2a2a";
          ctx.fillRect(cx - bw / 6, shelf - bh - 20, bw / 3, 8);
          ctx.fillStyle = label;
          ctx.fillRect(cx - bw / 2, shelf - bh * 0.62, bw, bh * 0.34);
        } else {
          // A can: tall on the third shelf, the short coffee cans on the last.
          const cw = colW * (row === 2 ? 0.52 : 0.46);
          const ch = row === 2 ? rowH - 62 : rowH - 76;
          ctx.fillStyle = color;
          ctx.fillRect(cx - cw / 2, shelf - ch, cw, ch);
          ctx.fillStyle = "#c9ced3";
          ctx.fillRect(cx - cw / 2, shelf - ch, cw, 5);
          ctx.fillStyle = label;
          ctx.fillRect(cx - cw / 2, shelf - ch * 0.6, cw, ch * 0.22);
        }
        // The shine down its side.
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(cx - colW * 0.18, shelf - rowH + 64, 3, rowH - 74);
        // Its tag: blue cold, red hot (the bottom shelf, in winter), the price; its button.
        const hot = row === 3 || (row === 2 && k > 4);
        ctx.fillStyle = hot ? "#c8302b" : "#2b5c9a";
        ctx.fillRect(cx - colW * 0.46, shelf + 4, colW * 0.92, 13);
        ctx.fillStyle = "#ffffff";
        ctx.font = `700 9px ${FONT}`;
        ctx.fillText(hot ? "あったか〜い" : "つめた〜い", cx, shelf + 11, colW * 0.88);
        ctx.fillStyle = "#1d1d1d";
        ctx.font = `700 13px ${FONT}`;
        ctx.fillText(`¥${[110, 130, 150, 160, 180][Math.floor(r() * 5)]}`, cx, shelf + 25);
        const soldOut = r() < 0.06;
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
    b.box([w, h - KICK - CAP, d], [0, KICK + (h - KICK - CAP) / 2, 0], look.body);
    b.box([w + 0.02, CAP, d + 0.02], [0, h - CAP / 2, 0], cap);
    // The maker's stripes down each side.
    for (const s of [-1, 1]) {
      b.box([0.004, (h - KICK) * 0.78, 0.07], [s * (w / 2 + 0.002), KICK + (h - KICK) * 0.47, -d / 2 + 0.12], look.accent);
      b.box([0.004, (h - KICK) * 0.78, 0.02], [s * (w / 2 + 0.002), KICK + (h - KICK) * 0.47, -d / 2 + 0.2], look.accent);
    }
    // The bezel round the window of drinks, proud of the face.
    const bz = -d / 2 - 0.0125;
    const [wy0, wy1] = [fy(FACE.display), fy(FACE.header)];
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
    return {
      body: b.build(),
      face: new THREE.PlaneGeometry(w - 0.06, faceH),
      glass: new THREE.PlaneGeometry(ww - 0.06, wy1 - wy0 - 0.02),
      halo: new THREE.PlaneGeometry(w * 1.9, 1.3).rotateX(-Math.PI / 2),
      glassY: (wy0 + wy1) / 2,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, d, body, accent, faceH]);
  const materials = useMemo(
    () => ({
      body: paint(),
      face: new THREE.MeshBasicMaterial({ map: faceTexture({ body, accent, brand, seed }), toneMapped: false }),
      glass: new THREE.MeshPhongMaterial({ color: "#ffffff", transparent: true, opacity: 0.08, shininess: 140, specular: "#ffffff", depthWrite: false }),
      halo: new THREE.MeshBasicMaterial({ map: halo(), color: "#dcecff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    }),
    [body, accent, brand, seed]
  );
  useEffect(
    () => () => {
      parts.body.dispose();
      parts.face.dispose();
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
    glow.current = 1.4 * night;
  });
  // Its light, out in front of it, in the world.
  const lightAt: Vec3 = [at[0] - Math.sin(rotationY) * (d / 2 + 0.6), at[1] + 1.3, at[2] - Math.cos(rotationY) * (d / 2 + 0.6)];
  return (
    <>
      <group position={at} rotation={[0, rotationY, 0]}>
        <mesh geometry={parts.body} material={materials.body} castShadow receiveShadow />
        <mesh geometry={parts.face} material={materials.face} position={[0, faceY0 + faceH / 2, -d / 2 - 0.002]} rotation={[0, Math.PI, 0]} />
        <mesh geometry={parts.glass} material={materials.glass} position={[0, parts.glassY, -d / 2 - 0.02]} rotation={[0, Math.PI, 0]} raycast={noRaycast} userData={{ navIgnore: true }} />
        <mesh geometry={parts.halo} material={materials.halo} position={[0, 0.045, -d / 2 - 0.62]} rotation={[0, Math.PI, 0]} raycast={noRaycast} userData={{ navIgnore: true }} />
      </group>
      {light && <PooledLight position={lightAt} color="#e6f2ff" intensityRef={glow} distance={4} />}
    </>
  );
}
