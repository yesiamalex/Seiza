// Two of Seilter's in-between places, given light and a life of their own:
//
// - The second stair, through the hall's door: caged bulkhead lamps on its
//   walls (warm, real light from the shared pool on the landing and down the
//   flight), an amber light at each step's nose, and a pink neon at the
//   turn, STAGE →, so the way down reads at a glance.
// - The staff room behind the stage: grey-blue vinyl tiles, a round rug
//   under the table, the desk's two screens showing the night's run sheet
//   and a flyer in progress, a collage of old flyers over the desk, fairy
//   lights strung along the shelves, a warm neon over the road cases
//   (おつかれ!, good work), and the desk lamp's real light.
//
// Their walls, the stair's steps and the staff room's furniture are
// LiveHouseScene's; this adds what lights them, and what makes them lived in.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PooledLight } from "../../../src/scene/LightPool";
import { Builder, canvasTexture, FONT, noRaycast, paint, type Vec3 } from "../../../src/scene/kit";
import { DRINK_STORE, FLOOR_Y, LANDING_Y, STAFF_ROOM, STAIR2, STAFF_TABLE } from "./livehouse";
import { postersTexture, softGlow } from "./LiveHouseScene";

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const S2 = STAIR2;
const SR = STAFF_ROOM;
const RISE2 = (LANDING_Y - FLOOR_Y) / S2.steps;
const TREAD2 = (S2.footX - S2.x1) / S2.steps;
/** The flight's floor under a point along it. */
const flightY = (x: number) => LANDING_Y - Math.max(0, Math.min(1, (x - S2.x1) / (S2.footX - S2.x1))) * (LANDING_Y - FLOOR_Y);

/** The bulkheads: on the landing's west wall (facing east), on the flight's south wall (facing north). */
const BULKHEADS: { at: Vec3; face: "x" | "z"; floor?: number }[] = [
  { at: [S2.x0 + 0.04, LANDING_Y + 2.0, 80.7], face: "x" },
  { at: [S2.x0 + 0.04, LANDING_Y + 2.0, 82.6], face: "x" },
  { at: [-55.0, flightY(-55.0) + 2.0, S2.turnZ + 0.04], face: "z" },
  // The flight's second was over its open side, past the drink store's wall,
  // hanging in the air: it's on that wall now, by the bar's DRINK, facing the bar.
  { at: [DRINK_STORE.x1 + 0.03, FLOOR_Y + 2.45, 81.62], face: "x", floor: FLOOR_Y },
];
/** The pink neon at the turn, on the wall you face coming up the landing. */
const TURN_NEON: Vec3 = [(S2.x0 + S2.x1) / 2, LANDING_Y + 1.75, S2.turnZ1 - 0.02];
/** The fairy lights' run, along the south wall over the shelves. */
const FAIRY = { x0: SR.x0 + 0.25, x1: SR.x1 - 0.6, z: SR.z0 + 0.05, y: FLOOR_Y + 2.45, sag: 0.16, swags: 5 };
const OTSUKARE: Vec3 = [SR.x0 + 0.012, FLOOR_Y + 2.05, SR.z1 - 0.75];
const DESK_X = SR.x0 + 0.35;

function stageNeonTexture() {
  return canvasTexture(384, 160, (ctx, w, h) => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const glow = (draw: () => void, color: string, core: string) => {
      for (const [blur, alpha, width] of [
        [24, 0.55, 10],
        [9, 0.85, 5],
      ] as [number, number, number][]) {
        ctx.shadowColor = color;
        ctx.shadowBlur = blur;
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = width;
        draw();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.strokeStyle = core;
      ctx.lineWidth = 3;
      draw();
    };
    ctx.font = `800 62px ${FONT}`;
    ctx.textAlign = "left";
    glow(() => ctx.strokeText("STAGE", 26, 78), "#ff4fa3", "#ffc2de");
    glow(
      () => {
        ctx.beginPath();
        ctx.moveTo(250, 56);
        ctx.lineTo(340, 56);
        ctx.moveTo(312, 30);
        ctx.lineTo(342, 56);
        ctx.lineTo(312, 82);
        ctx.stroke();
      },
      "#ffd27a",
      "#fff0c8"
    );
    ctx.font = `800 34px ${FONT}`;
    glow(() => ctx.strokeText("ステージ・ホール", 30, 132), "#4fd8ff", "#c4f4ff");
  });
}

function otsukareNeonTexture() {
  return canvasTexture(320, 128, (ctx, w, h) => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    ctx.font = `800 64px ${FONT}`;
    ctx.textAlign = "center";
    for (const [blur, alpha, width] of [
      [24, 0.55, 10],
      [9, 0.85, 5],
    ] as [number, number, number][]) {
      ctx.shadowColor = "#ffb347";
      ctx.shadowBlur = blur;
      ctx.strokeStyle = "#ffb347";
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.strokeText("おつかれ!", w / 2, 86);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffe6c0";
    ctx.lineWidth = 3;
    ctx.strokeText("おつかれ!", w / 2, 86);
  });
}

/** The staff room's floor: vinyl tiles, grey-blue, a fleck in them, scuffed. One tile, 0.5 m. */
function vinylTexture() {
  return canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      const r = seeded(401);
      ctx.fillStyle = "#3e434a";
      ctx.fillRect(0, 0, w, h);
      for (const [x, y] of [
        [0, 0],
        [64, 0],
        [0, 64],
        [64, 64],
      ]) {
        const v = (r() - 0.5) * 10;
        ctx.fillStyle = `rgb(${92 + v},${100 + v},${110 + v})`;
        ctx.fillRect(x + 1, y + 1, 62, 62);
        for (let i = 0; i < 70; i++) {
          ctx.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.12)" : "rgba(20,24,30,0.2)";
          ctx.fillRect(x + 1 + r() * 61, y + 1 + r() * 61, 1 + r() * 2, 1);
        }
      }
      for (let i = 0; i < 6; i++) {
        ctx.strokeStyle = `rgba(20,20,24,${0.12 + r() * 0.1})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const x = r() * w;
        const y = r() * h;
        ctx.moveTo(x, y);
        ctx.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 10);
        ctx.stroke();
      }
    },
    [1, 1]
  );
}

/** The round rug under the table: rings of faded colour. */
function roundRugTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const colors = ["#2f5d57", "#e8c37a", "#8a2f39", "#d8d2c2", "#2f5d57", "#c9a227", "#8a2f39"];
    colors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w / 2 - i * 17, 0, Math.PI * 2);
      ctx.fill();
    });
    const r = seeded(409);
    for (let i = 0; i < 2500; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * (w / 2 - 2);
      ctx.fillStyle = r() < 0.5 ? "rgba(255,240,220,0.06)" : "rgba(0,0,0,0.1)";
      ctx.fillRect(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 1, 2);
    }
  });
}

/** The desk's screens: tonight's run sheet in a spreadsheet; a flyer being made. */
function staffScreenTexture(kind: "sheet" | "design") {
  return canvasTexture(384, 224, (ctx, w, h) => {
    if (kind === "sheet") {
      ctx.fillStyle = "#f4f6f7";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#1f7a4d";
      ctx.fillRect(0, 0, w, 22);
      ctx.fillStyle = "#fff";
      ctx.font = `700 12px ${FONT}`;
      ctx.textAlign = "left";
      ctx.fillText("タイムテーブル_今夜.xlsx", 8, 15);
      const rows = [
        ["17:00", "入り / LOAD IN", "全員"],
        ["17:30", "リハ Tide Pool", "PA"],
        ["18:00", "リハ 星束バンド", "PA"],
        ["18:30", "OPEN", "受付"],
        ["19:00", "Tide Pool", "30分"],
        ["19:40", "Night Crossing", "30分"],
        ["20:20", "星束バンド", "40分"],
        ["21:10", "物販 / MERCH", "受付"],
        ["22:00", "撤収 / CLEAR", "全員"],
      ];
      ctx.font = `600 12px ${FONT}`;
      rows.forEach((row, i) => {
        const y = 30 + i * 21;
        ctx.fillStyle = i === 6 ? "#ffe9a8" : i % 2 ? "#ffffff" : "#eef2f4";
        ctx.fillRect(4, y, w - 8, 20);
        ctx.fillStyle = "#1d1d1f";
        ctx.fillText(row[0], 10, y + 14);
        ctx.fillText(row[1], 70, y + 14);
        ctx.fillStyle = "#5a5d62";
        ctx.fillText(row[2], w - 70, y + 14);
        ctx.strokeStyle = "#d0d6da";
        ctx.strokeRect(4, y, w - 8, 20);
      });
    } else {
      ctx.fillStyle = "#2a2c31";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#1d1e22";
      ctx.fillRect(0, 0, 34, h);
      ctx.fillRect(w - 70, 0, 70, h);
      for (let k = 0; k < 8; k++) {
        ctx.fillStyle = k === 2 ? "#4fd8ff" : "#5a5d62";
        ctx.fillRect(9, 12 + k * 24, 16, 16);
      }
      // The flyer on the artboard.
      const fx = 120;
      const fy = 14;
      const fw = 150;
      const fh = 196;
      const g = ctx.createLinearGradient(fx, fy, fx, fy + fh);
      g.addColorStop(0, "#1d2a5a");
      g.addColorStop(1, "#8a2f6a");
      ctx.fillStyle = g;
      ctx.fillRect(fx, fy, fw, fh);
      ctx.fillStyle = "#ffd27a";
      ctx.beginPath();
      ctx.arc(fx + fw / 2, fy + 70, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `900 22px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText("星束バンド", fx + fw / 2, fy + 138);
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText("ONE-MAN LIVE @ SEILTER", fx + fw / 2, fy + 160);
      ctx.fillStyle = "#ffd27a";
      ctx.fillText("12.24 SAT  OPEN 18:30", fx + fw / 2, fy + 180);
      ctx.strokeStyle = "#4fd8ff";
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(fx + 20, fy + 124, fw - 40, 20);
      ctx.setLineDash([]);
      ctx.fillStyle = "#5a5d62";
      for (let k = 0; k < 6; k++) ctx.fillRect(w - 62, 14 + k * 30, 54, 18);
    }
  });
}

/** Planes, merged, each its own colour: glows, in one draw. */
function tintedGlows(list: { at: Vec3; size: [number, number]; rot: Vec3; color: string }[]) {
  const parts = list.map(({ at, size, rot, color }) => {
    const g = new THREE.PlaneGeometry(size[0], size[1]);
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < g.attributes.position.count; k++) colors.set([c.r, c.g, c.b], k * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    g.translate(...at);
    return g;
  });
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

function build() {
  const solid = new Builder();
  const lit = new Builder();
  const glows: { at: Vec3; size: [number, number]; rot: Vec3; color: string }[] = [];
  const WARM = "#ffd9a0";
  // The bulkheads: a cast base, the lamp's glass, two bars of its cage; their glow on the wall and the floor.
  for (const { at, face, floor } of BULKHEADS) {
    const [x, y, z] = at;
    const along = face === "x" ? (s: number, d: number): Vec3 => [x + d, y, z + s] : (s: number, d: number): Vec3 => [x + s, y, z + d];
    solid.box(face === "x" ? [0.05, 0.22, 0.16] : [0.16, 0.22, 0.05], along(0, 0), "#2a2c30");
    lit.box(face === "x" ? [0.06, 0.14, 0.1] : [0.1, 0.14, 0.06], along(0, 0.035), WARM);
    for (const s of [-0.035, 0.035]) solid.box(face === "x" ? [0.075, 0.16, 0.012] : [0.012, 0.16, 0.075], along(s, 0.04), "#1d1d1f");
    solid.box(face === "x" ? [0.075, 0.012, 0.12] : [0.12, 0.012, 0.075], along(0, 0.04), "#1d1d1f");
    glows.push({ at: face === "x" ? [x + 0.01, y - 0.1, z] : [x, y - 0.1, z + 0.01], size: [1.3, 1.7], rot: face === "x" ? [0, Math.PI / 2, 0] : [0, 0, 0], color: "#a8784a" });
    const fy = floor ?? (face === "x" ? LANDING_Y : flightY(x));
    glows.push({ at: face === "x" ? [x + 0.7, fy + 0.02, z] : [x, fy + 0.02, z + 0.55], size: [1.6, 1.6], rot: [-Math.PI / 2, 0, 0], color: "#8a6440" });
  }
  // A light at each step's nose, by the wall.
  for (let i = 0; i < S2.steps; i++) {
    const xa = S2.x1 + i * TREAD2;
    const y = LANDING_Y - (i + 0.5) * RISE2;
    lit.box([0.012, 0.012, 0.1], [xa + TREAD2 - 0.012, y - 0.03, S2.turnZ + 0.12], "#ffb347");
    glows.push({ at: [xa + TREAD2 / 2, y + 0.003, S2.turnZ + 0.2], size: [TREAD2 * 1.4, 0.4], rot: [-Math.PI / 2, 0, 0], color: "#7a4a1a" });
  }
  // The neon's glow round it.
  glows.push({ at: [TURN_NEON[0], TURN_NEON[1], TURN_NEON[2] - 0.004], size: [1.9, 1.2], rot: [0, Math.PI, 0], color: "#8a2858" });
  glows.push({ at: [TURN_NEON[0], LANDING_Y + 0.02, TURN_NEON[2] - 0.6], size: [1.4, 1.2], rot: [-Math.PI / 2, 0, 0], color: "#6a2048" });

  // The staff room: the fairy lights' cord, its bulbs, their glow on the wall.
  const r = seeded(419);
  const run = FAIRY.x1 - FAIRY.x0;
  const points: Vec3[] = [];
  for (let k = 0; k <= 60; k++) {
    const t = k / 60;
    const swag = (t * FAIRY.swags) % 1;
    points.push([FAIRY.x0 + run * t, FAIRY.y - FAIRY.sag * 4 * swag * (1 - swag), FAIRY.z]);
  }
  for (let k = 0; k < points.length - 1; k++) solid.bar(points[k], points[k + 1], 0.004, "#1d1d1f");
  const bulbColors = ["#ffd27a", "#ff8a6a", "#ffe9b0", "#ffb347", "#ff9fc8"];
  for (let k = 2; k < points.length - 1; k += 3) {
    const [x, y, z] = points[k];
    const c = bulbColors[Math.floor(r() * bulbColors.length)];
    lit.raw(new THREE.SphereGeometry(0.022, 8, 6).scale(1, 1.3, 1).translate(x, y - 0.03, z + 0.01), c);
    glows.push({ at: [x, y - 0.03, SR.z0 + 0.012], size: [0.34, 0.34], rot: [0, 0, 0], color: "#7a5a30" });
  }
  // The neon's glow; the desk lamp's on the wall.
  glows.push({ at: [OTSUKARE[0] + 0.004, OTSUKARE[1], OTSUKARE[2]], size: [1.5, 0.9], rot: [0, Math.PI / 2, 0], color: "#5a3a14" });
  glows.push({ at: [SR.x0 + 0.012, FLOOR_Y + 1.25, 80.85], size: [0.9, 0.9], rot: [0, Math.PI / 2, 0], color: "#8a6a40" });
  // Labels on the merch boxes on the shelves.
  // Each box's label, sunk into its face and standing 14 mm proud: 4 mm out, it
  // fought the box's face for the same depth and flickered red and white.
  for (const y of [0.25, 0.8, 1.35]) for (let k = 0; k < 3; k++) solid.box([0.16, 0.08, 0.016], [-59.75 + k * 0.52, FLOOR_Y + y + 0.19, SR.z0 + 0.396], "#f2efe6");

  return { solid: solid.build(), lit: lit.build(), glows: tintedGlows(glows) };
}

export function SeilterBackrooms() {
  const parts = useMemo(() => build(), []);
  const materials = useMemo(() => {
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    const flat = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };
    const t = {
      stage: stageNeonTexture(),
      otsukare: otsukareNeonTexture(),
      vinyl: vinylTexture(),
      rug: roundRugTexture(),
      sheet: staffScreenTexture("sheet"),
      design: staffScreenTexture("design"),
    };
    t.vinyl.repeat.set((SR.x1 - SR.x0) / 0.5, (SR.z1 - SR.z0) / 0.5);
    const posters = postersTexture();
    posters.wrapS = posters.wrapT = THREE.RepeatWrapping;
    const added = (map: THREE.Texture, extra: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...flat, ...extra });
    return {
      white,
      textures: { ...t, posters },
      solid: paint({ lightMap: white, lightMapIntensity: 0.7 }),
      lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      glows: added(softGlow(), { vertexColors: true, opacity: 0.75 }),
      // Neon a little under full: at full, added on top of the wall and unmapped,
      // it blew out to a white smear (the staff room's most of all, in a small
      // pale room); at 40–50% it barely read.
      stage: added(t.stage, { color: new THREE.Color(0.85, 0.85, 0.85) }),
      otsukare: added(t.otsukare, { color: new THREE.Color(0.72, 0.72, 0.72) }),
      vinyl: new THREE.MeshLambertMaterial({ map: t.vinyl, lightMap: white, lightMapIntensity: 0.75, ...flat }),
      rug: new THREE.MeshLambertMaterial({ map: t.rug, transparent: true, alphaTest: 0.5, lightMap: white, lightMapIntensity: 0.8, ...flat, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
      sheet: new THREE.MeshBasicMaterial({ map: t.sheet, toneMapped: false, color: "#d8dde2", ...flat }),
      design: new THREE.MeshBasicMaterial({ map: t.design, toneMapped: false, color: "#d8dde2", ...flat }),
      posters: new THREE.MeshLambertMaterial({ map: posters, lightMap: white, lightMapIntensity: 0.9, ...flat }),
    };
  }, []);
  useEffect(
    () => () => {
      for (const g of Object.values(parts)) g.dispose();
      const { white, textures, ...rest } = materials;
      white.dispose();
      for (const t of Object.values(textures)) t.dispose();
      for (const m of Object.values(rest)) m.dispose();
    },
    [parts, materials]
  );

  const nav = { navIgnore: true };
  const screenX = DESK_X - 0.195;
  return (
    <group>
      <mesh geometry={parts.solid} material={materials.solid} raycast={noRaycast} userData={nav} />
      <mesh geometry={parts.lit} material={materials.lit} raycast={noRaycast} userData={nav} />
      <mesh geometry={parts.glows} material={materials.glows} raycast={noRaycast} userData={nav} />
      {/* The neon at the stair's turn; the staff room's over the road cases. */}
      <mesh position={TURN_NEON} rotation={[0, Math.PI, 0]} material={materials.stage} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.0, 0.42]} />
      </mesh>
      <mesh position={OTSUKARE} rotation={[0, Math.PI / 2, 0]} material={materials.otsukare} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.9, 0.36]} />
      </mesh>
      {/* The staff room's floor, the rug under its table; the desk's screens; old flyers over the desk. */}
      <mesh position={[(SR.x0 + SR.x1) / 2, FLOOR_Y + 0.008, (SR.z0 + SR.z1) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={materials.vinyl} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[SR.x1 - SR.x0, SR.z1 - SR.z0]} />
      </mesh>
      <mesh position={[STAFF_TABLE.x, FLOOR_Y + 0.012, STAFF_TABLE.z]} rotation={[-Math.PI / 2, 0, 0]} material={materials.rug} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.5, 1.5]} />
      </mesh>
      <mesh position={[screenX, FLOOR_Y + 1.02, 80.95]} rotation={[0, Math.PI / 2, 0]} material={materials.sheet} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.48, 0.28]} />
      </mesh>
      <mesh position={[screenX, FLOOR_Y + 1.02, 81.5]} rotation={[0, Math.PI / 2, 0]} material={materials.design} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.48, 0.28]} />
      </mesh>
      <mesh position={[SR.x0 + 0.014, FLOOR_Y + 1.78, 81.3]} rotation={[0, Math.PI / 2, 0]} material={materials.posters} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.35, 0.45]} />
      </mesh>
      {/* Real light: the landing's and the flight's bulkheads, the neon's pink at the turn, the desk lamp. */}
      <PooledLight position={[S2.x0 + 0.5, LANDING_Y + 1.9, 81.6]} color="#ffd9a8" intensity={2.2} distance={5} />
      <PooledLight position={[-54.2, flightY(-54.2) + 1.9, S2.turnZ + 0.4]} color="#ffd9a8" intensity={1.8} distance={4.5} />
      <PooledLight position={[TURN_NEON[0], TURN_NEON[1], TURN_NEON[2] - 0.5]} color="#ff6fb5" intensity={1} distance={3.5} />
      <PooledLight position={[DESK_X - 0.02, FLOOR_Y + 1.1, 80.85]} color="#ffd9a0" intensity={0.9} distance={2.6} />
    </group>
  );
}
