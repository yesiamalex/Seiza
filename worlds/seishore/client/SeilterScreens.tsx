// Seilter's screens: the staff room's TV on the stage camera, reception's
// little monitor on the door camera, the bar's TV over the counter, the
// studio lobby's promo screen. Painted once (canvasTexture), drawn unlit
// so they glow; the cameras' REC dots blink. A handful of draws, no lights.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Builder, canvasTexture, FONT, noRaycast, paint, type Vec3 } from "../../../src/scene/kit";
import { BAR, CEILING_Y, FLOOR_Y, LANDING_Y, LOBBY_SOFA, LOBBY2, STAFF_ROOM, UP_Y } from "./livehouse";

/** Scanlines and a timestamp over a camera's picture, its name in the corner. */
function cameraOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, name: string) {
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
  ctx.font = `bold ${Math.round(h * 0.07)}px ${FONT}`;
  ctx.fillStyle = "#f2efe6";
  ctx.textBaseline = "top";
  ctx.fillText(name, w * 0.04, h * 0.05);
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText("2026/12/06  21:04", w * 0.96, h * 0.95);
  ctx.textAlign = "left";
}

/** The stage from the back of the hall: the truss's lamps, the band in silhouette, the crowd's heads. */
function stageCamTexture() {
  return canvasTexture(384, 216, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#120c1c");
    sky.addColorStop(1, "#2a1830");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // The truss and its lamps' beams.
    ctx.fillStyle = "#3a3d42";
    ctx.fillRect(w * 0.08, h * 0.16, w * 0.84, 5);
    const colors = ["#ff4fa3", "#ffd23f", "#3fa9ff", "#7dff8a", "#ff8a3c", "#c77dff"];
    for (let k = 0; k < 6; k++) {
      const x = w * (0.14 + k * 0.144);
      const beam = ctx.createLinearGradient(x, h * 0.18, x, h * 0.8);
      beam.addColorStop(0, colors[k] + "cc");
      beam.addColorStop(1, colors[k] + "00");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(x - 4, h * 0.18);
      ctx.lineTo(x + 4, h * 0.18);
      ctx.lineTo(x + 30, h * 0.78);
      ctx.lineTo(x - 30, h * 0.78);
      ctx.fill();
      ctx.fillStyle = colors[k];
      ctx.beginPath();
      ctx.arc(x, h * 0.18, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // The stage's edge, the band (drums at the back), the amps.
    ctx.fillStyle = "#1a1418";
    ctx.fillRect(0, h * 0.7, w, h * 0.3);
    ctx.fillStyle = "#4a3a32";
    ctx.fillRect(0, h * 0.68, w, 6);
    ctx.fillStyle = "#0b0a0c";
    ctx.fillRect(w * 0.12, h * 0.52, 34, 26);
    ctx.fillRect(w * 0.8, h * 0.52, 34, 26);
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.62, 26, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, tall] of [
      [0.28, 1],
      [0.42, 0.95],
      [0.6, 1.05],
      [0.72, 0.9],
    ]) {
      const cx = w * x;
      const top = h * (0.68 - 0.3 * tall);
      ctx.beginPath();
      ctx.arc(cx, top + 8, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 10, top + 15, 20, h * 0.68 - top - 15);
    }
    // The crowd's heads and raised hands, in front.
    for (let k = 0; k < 18; k++) {
      const x = (k + 0.5) * (w / 18) + Math.sin(k * 7.3) * 6;
      ctx.beginPath();
      ctx.arc(x, h * 0.9 + Math.sin(k * 3.1) * 5, 11, 0, Math.PI * 2);
      ctx.fill();
      if (k % 4 === 1) ctx.fillRect(x + 6, h * 0.72, 4, h * 0.18);
    }
    cameraOverlay(ctx, w, h, "CAM 2  STAGE");
  });
}

/** The door camera: the stairwell from over the street door, grey. */
function doorCamTexture() {
  return canvasTexture(256, 192, (ctx, w, h) => {
    ctx.fillStyle = "#3a3d40";
    ctx.fillRect(0, 0, w, h);
    // The stair going down and away, its treads' nosings.
    ctx.fillStyle = "#55595d";
    ctx.beginPath();
    ctx.moveTo(w * 0.12, h);
    ctx.lineTo(w * 0.88, h);
    ctx.lineTo(w * 0.64, h * 0.38);
    ctx.lineTo(w * 0.36, h * 0.38);
    ctx.fill();
    ctx.fillStyle = "#9a9d9f";
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const y = h * (0.38 + 0.62 * t * t);
      const half = w * (0.14 + 0.24 * t * t);
      ctx.fillRect(w / 2 - half, y, half * 2, 2);
    }
    // The walls, a poster, the sign's glow at the foot.
    ctx.fillStyle = "#2a2c2e";
    ctx.fillRect(0, 0, w * 0.12, h);
    ctx.fillRect(w * 0.88, 0, w * 0.12, h);
    ctx.fillStyle = "#6e7174";
    ctx.fillRect(w * 0.02, h * 0.3, w * 0.07, h * 0.22);
    const glow = ctx.createRadialGradient(w / 2, h * 0.34, 2, w / 2, h * 0.34, w * 0.2);
    glow.addColorStop(0, "rgba(230,230,230,0.8)");
    glow.addColorStop(1, "rgba(230,230,230,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    // Someone on the stair, coming down.
    ctx.fillStyle = "#1d1f21";
    ctx.beginPath();
    ctx.arc(w * 0.46, h * 0.5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(w * 0.46 - 8, h * 0.5 + 7, 16, 26);
    cameraOverlay(ctx, w, h, "CAM 1  入口 ENTRANCE");
  });
}

/** The studio's promo: its name in its ring of bulbs, the rates, 練習中. */
function studioPromoTexture() {
  return canvasTexture(384, 216, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#1b1430");
    bg.addColorStop(1, "#3a1838");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#ffd27a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    const [cx, cy, a, b] = [w / 2, h * 0.3, w * 0.36, h * 0.17];
    ctx.moveTo(cx - a, cy);
    ctx.lineTo(cx - a + 28, cy - b);
    ctx.lineTo(cx + a - 28, cy - b);
    ctx.lineTo(cx + a, cy);
    ctx.lineTo(cx + a - 28, cy + b);
    ctx.lineTo(cx - a + 28, cy + b);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = "#ffe9b0";
    for (let k = 0; k < 14; k++) {
      ctx.beginPath();
      ctx.arc(cx - a + 40 + k * ((2 * a - 80) / 13), cy - b, 3, 0, Math.PI * 2);
      ctx.arc(cx - a + 40 + k * ((2 * a - 80) / 13), cy + b, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${Math.round(h * 0.15)}px ${FONT}`;
    const letters = "SEILTER";
    const hues = ["#ff4fa3", "#ffd23f", "#3fa9ff", "#7dff8a", "#ff8a3c", "#c77dff", "#ff4fa3"];
    const step = w * 0.07;
    for (let k = 0; k < letters.length; k++) {
      ctx.fillStyle = hues[k];
      ctx.fillText(letters[k], cx + (k - 3) * step, cy);
    }
    ctx.fillStyle = "#f2efe6";
    ctx.font = `bold ${Math.round(h * 0.08)}px ${FONT}`;
    ctx.fillText("STUDIO  スタジオ", cx, h * 0.56);
    ctx.font = `${Math.round(h * 0.07)}px ${FONT}`;
    ctx.fillText("1h ¥2,000   2h ¥3,600   深夜パック ¥5,000", cx, h * 0.7);
    ctx.fillStyle = "#ff6a6a";
    ctx.fillText("● 練習中  Studio A in use", cx, h * 0.84);
  });
}

type Screen = {
  at: Vec3;
  rotY: number;
  size: [number, number];
  map: () => THREE.Texture;
  /** Where its REC dot goes on it, from its middle, if it's a camera. */
  rec?: [number, number];
  /** Hung from the ceiling on two rods, up to this height. */
  hang?: number;
};

const SR = STAFF_ROOM;
const SCREENS: Screen[] = [
  // The staff room: over the fridge, on the stage camera.
  { at: [SR.x1 - 0.06, FLOOR_Y + 1.8, 80.65], rotY: -Math.PI / 2, size: [0.72, 0.42], map: stageCamTexture, rec: [0.28, 0.16] },
  // Reception: a little monitor on a bracket on the south wall, turned to the stool and the stair.
  { at: [-58.5, LANDING_Y + 1.62, 78.36], rotY: Math.PI / 4, size: [0.3, 0.22], map: doorCamTexture, rec: [0.11, 0.08] },
  // Over the bar, hung from the ceiling, to the hall: the stage again, for the back of the room.
  { at: [(BAR.x0 + BAR.x1) / 2, CEILING_Y - 0.5, (BAR.z0 + BAR.z1) / 2], rotY: 0, size: [0.9, 0.5], map: stageCamTexture, rec: [0.36, 0.19], hang: CEILING_Y },
  // Upstairs, over the lobby's sofa: the studio's promo.
  { at: [(LOBBY_SOFA.x0 + LOBBY_SOFA.x1) / 2, UP_Y + 1.7, LOBBY2.z0 + 0.04], rotY: 0, size: [0.96, 0.54], map: studioPromoTexture },
];

export function SeilterScreens() {
  const recs = useRef<THREE.Mesh[]>([]);
  const parts = useMemo(() => {
    // The sets themselves: a black bezel, a back, a bracket or two rods.
    const sets: THREE.BufferGeometry[] = [];
    for (const s of SCREENS) {
      const [w, h] = s.size;
      const set = new Builder();
      set.box([w + 0.05, h + 0.05, 0.05], [0, 0, -0.01], "#121214");
      set.box([w * 0.5, h * 0.5, 0.05], [0, 0, -0.05], "#1d1f22");
      if (s.hang !== undefined) for (const x of [-w * 0.3, w * 0.3]) set.bar([x, h / 2, -0.04], [x, s.hang - s.at[1], -0.04], 0.012, "#4a4d52");
      else set.box([0.06, 0.06, 0.08], [0, 0, -0.09], "#2a2c30");
      // A little LED, bottom right.
      set.box([0.012, 0.006, 0.004], [w / 2 - 0.02, -h / 2 - 0.014, 0.016], "#4fd86a");
      const g = set.build();
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(s.rotY).setPosition(...s.at));
      sets.push(g);
    }
    const body = mergeGeometries(sets)!;
    sets.forEach((g) => g.dispose());
    const textures = new Map<() => THREE.Texture, THREE.Texture>();
    const screens = SCREENS.map((s) => {
      if (!textures.has(s.map)) textures.set(s.map, s.map());
      return new THREE.MeshBasicMaterial({ map: textures.get(s.map)!, color: "#dcdcdc", toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
    });
    return {
      body,
      bodyMaterial: paint(),
      screens,
      textures: [...textures.values()],
      plane: new THREE.PlaneGeometry(1, 1),
      dot: new THREE.CircleGeometry(1, 12),
      red: new THREE.MeshBasicMaterial({ color: "#ff3b30", toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
    };
  }, []);
  useEffect(
    () => () => {
      parts.body.dispose();
      parts.bodyMaterial.dispose();
      parts.screens.forEach((m) => m.dispose());
      parts.textures.forEach((t) => t.dispose());
      parts.plane.dispose();
      parts.dot.dispose();
      parts.red.dispose();
    },
    [parts]
  );
  useFrame((state) => {
    const on = state.clock.elapsedTime % 1.2 < 0.7;
    for (const m of recs.current) if (m) m.visible = on;
  });
  const nav = { navIgnore: true };
  return (
    <group>
      <mesh geometry={parts.body} material={parts.bodyMaterial} raycast={noRaycast} userData={nav} />
      {SCREENS.map((s, i) => (
        <group key={i} position={s.at} rotation={[0, s.rotY, 0]}>
          <mesh geometry={parts.plane} material={parts.screens[i]} position={[0, 0, 0.0155]} scale={[s.size[0], s.size[1], 1]} raycast={noRaycast} userData={nav} />
          {s.rec && (
            <mesh
              ref={(m) => {
                if (m) recs.current[i] = m;
              }}
              geometry={parts.dot}
              material={parts.red}
              position={[s.rec[0], s.rec[1], 0.017]}
              scale={s.size[1] * 0.03}
              raycast={noRaycast}
              userData={nav}
            />
          )}
        </group>
      ))}
    </group>
  );
}
