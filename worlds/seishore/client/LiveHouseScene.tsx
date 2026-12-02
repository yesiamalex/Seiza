// Seichi, Nishi-machi's live house (livehouse.ts, the plan; this, what you
// see): a black front with its name lit up, tonight's bill on a chalkboard
// by the door; inside, the stage with its kit, keys, guitar and bass, amps,
// mics and wedges under a truss of coloured lights, posters for the town's
// bands, the bar down the side. Everything on the stage can be tried; with
// band mode on, it's yours to play.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { WorldStateValue } from "../../../src/multiplayer/types";
import { buildKeyboard, buildKit, buildWorn } from "../../../src/addons/band/BandLayer";
import { holdNote, KIT, playNote, type Instrument } from "../../../src/addons/band/instruments";
import { setInstrument } from "../../../src/addons/band/band";
import { track } from "../../../src/analytics/track";
import { Builder, canvasTexture, FONT, noRaycast, paint, useDrawDistance } from "../../seisugbo/client/kit";
import { showCaption } from "./caption";
import { Spot } from "./Shops";
import { G } from "./plan";
import { BACKBAR, BAR, BAR_STOOLS, DOOR, HALL, PA_DESK, STAGE, STAGE_GEAR, STAGE_Y, WALL } from "./livehouse";

const BLACK = "#16161a";
const FLOOR = "#2a2522";
const STEEL = "#3a3d42";
const AMP = "#1b1b1d";
const GRILLE = "#2f3136";
/** Same as the music shop's: an instrument's neck, upright on its stand. */
const NECK_TILT = Math.atan2(0.47, -0.88) - Math.PI / 2;
/** Tonight's bands, and the town's: all made up. */
const BANDS = ["Shiokaze Rockets", "Night Crossing", "Kite & Gull", "Yuigahama Noise", "Paper Lantern Club", "Tide Pool"];

function buildHall() {
  const walls = new Builder();
  const inside = new Builder();
  const lit = new Builder();
  const { x0, x1, z0, z1, height: H } = HALL;
  const w = x1 - x0;
  const d = z1 - z0;
  const xc = (x0 + x1) / 2;
  const zc = (z0 + z1) / 2;
  // Walls, black, and the front: black too, the door's frame steel.
  walls.box([WALL, H, d], [x0 + WALL / 2, G + H / 2, zc], BLACK);
  walls.box([WALL, H, d], [x1 - WALL / 2, G + H / 2, zc], BLACK);
  walls.box([w, H, WALL], [xc, G + H / 2, z1 - WALL / 2], BLACK);
  walls.box([DOOR[0] - x0, H, WALL], [(x0 + DOOR[0]) / 2, G + H / 2, z0 + WALL / 2], BLACK);
  walls.box([x1 - DOOR[1], H, WALL], [(DOOR[1] + x1) / 2, G + H / 2, z0 + WALL / 2], BLACK);
  walls.box([DOOR[1] - DOOR[0], H - 2.3, WALL], [(DOOR[0] + DOOR[1]) / 2, G + 2.3 + (H - 2.3) / 2, z0 + WALL / 2], BLACK);
  for (const x of DOOR) walls.box([0.08, 2.3, WALL + 0.06], [x, G + 1.15, z0 + WALL / 2], STEEL);
  walls.box([DOOR[1] - DOOR[0] + 0.16, 0.08, WALL + 0.06], [(DOOR[0] + DOOR[1]) / 2, G + 2.32, z0 + WALL / 2], STEEL);
  // The roof, and a parapet round it.
  walls.box([w + 0.3, 0.25, d + 0.3], [xc, G + H + 0.12, zc], "#202024");
  walls.box([w + 0.3, 0.4, 0.15], [xc, G + H + 0.45, z0 - 0.08], "#202024");
  // A canopy over the door, and the step.
  walls.box([3.0, 0.1, 1.1], [(DOOR[0] + DOOR[1]) / 2, G + 2.6, z0 - 0.55], STEEL);
  lit.box([2.6, 0.03, 0.1], [(DOOR[0] + DOOR[1]) / 2, G + 2.54, z0 - 0.95], "#fff3d6");
  // Inside: the floor (dark boards), the ceiling (black, with its ducts).
  inside.plane(w - 0.4, d - 0.4, [xc, G + 0.014, zc], FLOOR, [-Math.PI / 2, 0, 0]);
  inside.plane(w - 0.4, d - 0.4, [xc, G + H - 0.02, zc], "#0e0e10", [Math.PI / 2, 0, 0]);
  inside.cylinder(0.22, 0.22, w - 1.0, [xc, G + H - 0.35, z0 + 1.4], "#5a5d63", [0, 0, Math.PI / 2], 10);
  // The stage: raised, its front a black skirt, a white tape line at the edge.
  const s = STAGE;
  inside.box([s.x1 - s.x0, s.height, s.z1 - s.z0], [(s.x0 + s.x1) / 2, G + s.height / 2, (s.z0 + s.z1) / 2], "#1f1c1b");
  inside.box([s.x1 - s.x0, 0.004, 0.05], [(s.x0 + s.x1) / 2, STAGE_Y + 0.003, s.z0 + 0.06], "#e8e4da");
  // Monitor wedges along its front edge, angled back at the players.
  for (const x of [-61.6, -59.0, -56.6]) {
    inside.box([0.6, 0.32, 0.42], [x, STAGE_Y + 0.16, s.z0 + 0.35], AMP, [-0.45, 0, 0]);
    inside.box([0.5, 0.2, 0.01], [x, STAGE_Y + 0.2, s.z0 + 0.53], GRILLE, [-0.45, 0, 0]);
  }
  // Amps against the back wall: a half stack (head on a cabinet), a bass rig.
  STAGE_GEAR.amps.forEach(([x, z], i) => {
    const cab = i === 0 ? 0.75 : 0.9;
    inside.box([0.76, cab, 0.36], [x, STAGE_Y + cab / 2, z], AMP);
    inside.box([0.66, cab - 0.12, 0.01], [x, STAGE_Y + cab / 2, z - 0.185], GRILLE);
    inside.box([0.76, 0.26, 0.3], [x, STAGE_Y + cab + 0.13, z], AMP);
    inside.box([0.6, 0.06, 0.01], [x, STAGE_Y + cab + 0.17, z - 0.155], "#c9a227");
    for (let k = 0; k < 6; k++) inside.cylinder(0.016, 0.016, 0.03, [x - 0.24 + k * 0.095, STAGE_Y + cab + 0.09, z - 0.16], "#e8e4da", [Math.PI / 2, 0, 0], 6);
  });
  // Mic stands, a mic on each.
  for (const [x, z] of STAGE_GEAR.mics) {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      inside.bar([x, STAGE_Y + 0.3, z], [x + Math.sin(a) * 0.25, STAGE_Y, z + Math.cos(a) * 0.25], 0.012, STEEL);
    }
    inside.bar([x, STAGE_Y + 0.3, z], [x, STAGE_Y + 1.45, z], 0.013, STEEL);
    inside.bar([x, STAGE_Y + 1.45, z], [x, STAGE_Y + 1.52, z - 0.22], 0.01, STEEL);
    inside.cylinder(0.025, 0.018, 0.17, [x, STAGE_Y + 1.53, z - 0.3], "#2b2b2e", [Math.PI / 2 - 0.3, 0, 0], 8);
  }
  // Guitar stands for the guitar and the bass.
  for (const [x, z] of [STAGE_GEAR.guitar, STAGE_GEAR.bass]) {
    walls.bar([x - 0.14, STAGE_Y, z + 0.12], [x, STAGE_Y + 0.5, z], 0.012, STEEL);
    walls.bar([x + 0.14, STAGE_Y, z + 0.12], [x, STAGE_Y + 0.5, z], 0.012, STEEL);
    walls.bar([x, STAGE_Y, z - 0.16], [x, STAGE_Y + 0.5, z], 0.012, STEEL);
  }
  // The PA: a tall stack either side of the stage front (one, the bar side, standing on the floor).
  for (const [x, z, y] of [
    [STAGE.x1 + 0.45, 84.6, G],
    [STAGE.x0 + 0.4, 83.55, STAGE_Y],
  ] as [number, number, number][]) {
    inside.box([0.6, 1.6, 0.55], [x, y + 0.8, z], AMP);
    inside.box([0.5, 1.4, 0.01], [x, y + 0.8, z - 0.28], GRILLE);
  }
  // The truss over the stage's front, its lamps hanging under it.
  inside.box([s.x1 - s.x0, 0.22, 0.22], [(s.x0 + s.x1) / 2, G + H - 0.55, s.z0 - 0.2], STEEL);
  for (const x of [-62.8, -61.0, -59.2, -57.4, -55.8]) {
    inside.cylinder(0.11, 0.09, 0.22, [x, G + H - 0.78, s.z0 - 0.2], "#111113", [0.5, 0, 0], 10);
    lit.cylinder(0.085, 0.085, 0.01, [x, G + H - 0.88, s.z0 - 0.14], "#fff8e0", [0.5, 0, 0], 10);
  }
  // The bar: its counter, a steel top, the backbar's shelves of bottles lit from under.
  const b = BAR;
  inside.box([b.x1 - b.x0, 1.05, b.z1 - b.z0], [(b.x0 + b.x1) / 2, G + 0.525, (b.z0 + b.z1) / 2], "#232023");
  inside.box([b.x1 - b.x0 + 0.12, 0.04, b.z1 - b.z0 + 0.04], [(b.x0 + b.x1) / 2 - 0.06, G + 1.07, (b.z0 + b.z1) / 2], "#9aa0a6");
  const bb = BACKBAR;
  inside.box([bb.x1 - bb.x0, 0.9, bb.z1 - bb.z0], [(bb.x0 + bb.x1) / 2, G + 0.45, (bb.z0 + bb.z1) / 2], "#232023");
  for (const y of [1.35, 1.75]) {
    inside.box([bb.x1 - bb.x0, 0.03, bb.z1 - bb.z0], [(bb.x0 + bb.x1) / 2, G + y, (bb.z0 + bb.z1) / 2], "#5a4a3a");
    lit.box([0.02, 0.02, bb.z1 - bb.z0 - 0.1], [bb.x0 + 0.03, G + y - 0.02, (bb.z0 + bb.z1) / 2], "#ffcf7a");
    for (let k = 0; k < 12; k++) {
      const bz = bb.z0 + 0.25 + k * 0.45;
      const color = ["#2f6f4a", "#7a4a1a", "#d9d2c0", "#3a5a8a", "#8a2f39"][(k + Math.round(y * 10)) % 5];
      inside.cylinder(0.035, 0.035, 0.24, [bb.x0 + 0.22, G + y + 0.14, bz], color, undefined, 8);
      inside.cylinder(0.012, 0.012, 0.07, [bb.x0 + 0.22, G + y + 0.3, bz], color, undefined, 6);
    }
  }
  // A beer tap on the counter, a stack of plastic cups, the drink-ticket tin.
  inside.bar([b.x0 + 0.3, G + 1.09, 83.4], [b.x0 + 0.3, G + 1.4, 83.4], 0.03, "#c9ccd0");
  for (let k = 0; k < 6; k++) inside.cylinder(0.04, 0.035, 0.012, [b.x0 + 0.3, G + 1.1 + k * 0.014, 81.0], "#f0eee8", undefined, 10);
  inside.cylinder(0.07, 0.07, 0.1, [b.x0 + 0.3, G + 1.14, 81.6], "#c9a227", undefined, 12);
  // Stools along the bar.
  for (const [x, z] of BAR_STOOLS) {
    inside.cylinder(0.18, 0.18, 0.06, [x, G + 0.72, z], "#8a2f39", undefined, 14);
    inside.bar([x, G, z], [x, G + 0.7, z], 0.025, STEEL);
    inside.cylinder(0.2, 0.2, 0.02, [x, G + 0.01, z], STEEL, undefined, 14);
  }
  // The PA desk: a mixing desk on its table, faders, a little lamp.
  const p = PA_DESK;
  inside.box([p.x1 - p.x0, 0.85, p.z1 - p.z0], [(p.x0 + p.x1) / 2, G + 0.425, (p.z0 + p.z1) / 2], "#232023");
  inside.box([p.x1 - p.x0 - 0.2, 0.08, p.z1 - p.z0 - 0.15], [(p.x0 + p.x1) / 2, G + 0.9, (p.z0 + p.z1) / 2], "#2f3136", [0.15, 0, 0]);
  for (let k = 0; k < 12; k++) lit.box([0.012, 0.012, 0.05], [p.x0 + 0.2 + k * 0.1, G + 0.95, (p.z0 + p.z1) / 2 + 0.05], k % 4 === 0 ? "#ff6b5a" : "#7cff9e");
  return { walls: walls.build(), inside: inside.build(), lit: lit.build() };
}

/** Its name, lit up over the door and on the back wall. */
function signTexture() {
  return canvasTexture(1024, 320, (ctx, w, h) => {
    ctx.fillStyle = "#0b0b0d";
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "#ff4fa3";
    ctx.shadowBlur = 28;
    ctx.fillStyle = "#ffd6ec";
    ctx.font = `900 170px ${FONT}`;
    ctx.fillText("聖地", w * 0.3, h * 0.52);
    ctx.shadowColor = "#4fd8ff";
    ctx.fillStyle = "#dff7ff";
    ctx.font = `800 96px ${FONT}`;
    ctx.fillText("SEICHI", w * 0.7, h * 0.42);
    ctx.font = `600 38px ${FONT}`;
    ctx.fillText("LIVE HOUSE · NISHI-MACHI", w * 0.7, h * 0.74, w * 0.55);
  });
}

/** Tonight's bill, chalked up by the door. */
function boardTexture() {
  return canvasTexture(384, 512, (ctx, w, h) => {
    ctx.fillStyle = "#1f2a24";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#8a6545";
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.fillStyle = "#f3efe6";
    ctx.textAlign = "center";
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText("本日のライブ", w / 2, 70);
    ctx.font = `600 24px ${FONT}`;
    ctx.fillText("TONIGHT", w / 2, 104);
    ctx.fillStyle = "#ffd36b";
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(BANDS[0], w / 2, 175, w - 50);
    ctx.fillStyle = "#f3efe6";
    ctx.font = `500 24px ${FONT}`;
    ctx.fillText(`w/ ${BANDS[1]}`, w / 2, 215, w - 50);
    ctx.fillText(`& ${BANDS[2]}`, w / 2, 248, w - 50);
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText("OPEN 18:30", w / 2, 320);
    ctx.fillText("START 19:00", w / 2, 360);
    ctx.font = `600 26px ${FONT}`;
    ctx.fillStyle = "#9be07a";
    ctx.fillText("¥2,500 + 1ドリンク", w / 2, 425, w - 40);
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText("+ one drink ticket at the door", w / 2, 458, w - 40);
  });
}

/** A wall of gig posters: the town's bands, each its own colours. */
function postersTexture() {
  const colors = [
    ["#e8742a", "#1b1b1d"],
    ["#2f6fd0", "#f3efe6"],
    ["#f2c94c", "#2b2d30"],
    ["#c8407e", "#f3efe6"],
    ["#2f8f6a", "#f3efe6"],
    ["#8a5a9c", "#ffd36b"],
  ];
  return canvasTexture(1536, 512, (ctx, w, h) => {
    ctx.fillStyle = "#16161a";
    ctx.fillRect(0, 0, w, h);
    const pw = w / 6;
    BANDS.forEach((band, i) => {
      const [bg, fg] = colors[i];
      const x = i * pw + 14;
      const y = 20 + (i % 2) * 18;
      ctx.save();
      ctx.translate(x + pw / 2, y + 220);
      ctx.rotate((i % 3) * 0.02 - 0.02);
      ctx.fillStyle = bg;
      ctx.fillRect(-pw / 2 + 4, -220, pw - 36, 440);
      ctx.fillStyle = fg;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(0, -70, 70 + i * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.textAlign = "center";
      ctx.font = `900 34px ${FONT}`;
      const words = band.split(" ");
      words.forEach((word, k) => ctx.fillText(word.toUpperCase(), -14, 70 + k * 40, pw - 60));
      ctx.font = `600 20px ${FONT}`;
      ctx.fillText(`LIVE @ 聖地 · ${12 - i}/${7 + i * 3}`, -14, 190, pw - 60);
      ctx.restore();
    });
  });
}

/** An instrument upright on its stand, as in the music shop. */
function upright(kind: "electric" | "bass") {
  const model = buildWorn(kind);
  const tilt = new THREE.Group();
  tilt.add(model);
  tilt.rotation.z = -NECK_TILT;
  const centre = new THREE.Box3().setFromObject(tilt).getCenter(new THREE.Vector3());
  tilt.position.sub(centre);
  const g = new THREE.Group();
  g.add(tilt);
  return g;
}

/** The truss's beams: soft coloured cones down onto the stage, slowly changing colour. */
function Beams() {
  const xs = [-62.8, -61.0, -59.2, -57.4, -55.8];
  const materials = useMemo(() => xs.map(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), []); // eslint-disable-line react-hooks/exhaustive-deps
  const geometry = useMemo(() => {
    const g = new THREE.ConeGeometry(0.5, 2.9, 20, 1, true);
    // Its tip at the lamp, opening downward.
    g.translate(0, -1.45, 0);
    return g;
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      materials.forEach((m) => m.dispose());
    },
    [geometry, materials]
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    materials.forEach((m, i) => m.color.setHSL((t * 0.03 + i * 0.17) % 1, 0.85, 0.55));
  });
  return (
    <>
      {xs.map((x, i) => (
        <mesh key={x} geometry={geometry} material={materials[i]} position={[x, G + HALL.height - 0.85, STAGE.z0 - 0.15]} rotation={[-(0.5 - (i % 2) * 0.12), 0, (i - 2) * 0.08]} raycast={noRaycast} userData={{ navIgnore: true }} />
      ))}
    </>
  );
}

export function LiveHouseScene({ worldState }: { worldState: Record<string, WorldStateValue> }) {
  const area = useRef<THREE.Group>(null);
  useDrawDistance(area, [(HALL.x0 + HALL.x1) / 2, (HALL.z0 + HALL.z1) / 2], 70);
  const geometry = useMemo(buildHall, []);
  // House lights: a steady wash over the inside (a club is lit the same at noon and at midnight), a little on the walls.
  const materials = useMemo(() => {
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    return { walls: paint({ lightMap: white, lightMapIntensity: 0.45 }), inside: paint({ lightMap: white, lightMapIntensity: 1.6 }), lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), white };
  }, []);
  const textures = useMemo(() => ({ sign: signTexture(), board: boardTexture(), posters: postersTexture() }), []);
  const gear = useMemo(() => {
    const kit = buildKit();
    kit.position.set(STAGE_GEAR.kit[0], STAGE_Y, STAGE_GEAR.kit[1]);
    const keys = buildKeyboard();
    keys.position.set(STAGE_GEAR.keys[0], STAGE_Y, STAGE_GEAR.keys[1]);
    const guitar = upright("electric");
    guitar.position.set(STAGE_GEAR.guitar[0], STAGE_Y + 0.86, STAGE_GEAR.guitar[1]);
    const bass = upright("bass");
    bass.position.set(STAGE_GEAR.bass[0], STAGE_Y + 0.92, STAGE_GEAR.bass[1]);
    for (const g of [kit, keys, guitar, bass]) g.traverse((o) => (o.userData.navIgnore = true));
    return { kit, keys, guitar, bass };
  }, []);
  useEffect(
    () => () => {
      Object.values(geometry).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
      Object.values(textures).forEach((t) => t.dispose());
    },
    [geometry, materials, textures]
  );

  // Trying what's on the stage: a beat, a chord, a riff, a mic check.
  const tryOnStage = (instrument: Instrument | "mic") => {
    track(`livehouse.${instrument}`, instrument === "mic" ? "Checked the mic on Seichi's stage" : `Played the ${instrument} on Seichi's stage`);
    if (instrument === "mic") {
      showCaption("マイクチェック、ワン、ツー", "Mic check, one, two");
      return;
    }
    if (instrument === "kit") [KIT.kick, KIT.hat, KIT.snare, KIT.hat, KIT.kick, KIT.kick, KIT.snare, KIT.hat].forEach((n, i) => window.setTimeout(() => playNote("kit", n), i * 200));
    else if (instrument === "keys") {
      const stop = [57, 60, 64].map((n) => holdNote("keys", n));
      window.setTimeout(() => stop.forEach((s) => s()), 1200);
    } else [0, 3, 5, 3].forEach((n, i) => window.setTimeout(() => playNote(instrument, n), i * 260));
    if (worldState["mode.band"] === true) {
      setInstrument(instrument);
      showCaption("ステージへようこそ!", "The stage is yours: band mode is on");
    } else showCaption("リハーサル中", "Sound check! (An editor can turn band mode on to play for real.)", 4);
  };

  const { x0, x1, z0, z1, height: H } = HALL;
  const doorX = (DOOR[0] + DOOR[1]) / 2;
  return (
    <group ref={area}>
      <mesh geometry={geometry.walls} material={materials.walls} castShadow receiveShadow />
      <mesh geometry={geometry.inside} material={materials.inside} receiveShadow />
      <mesh geometry={geometry.lit} material={materials.lit} raycast={noRaycast} userData={{ navIgnore: true }} />
      {/* The name over the front, and big on the back wall over the stage. */}
      <mesh position={[(x0 + x1) / 2 + 2, G + H - 0.75, z0 - 0.02]} rotation={[0, Math.PI, 0]} raycast={noRaycast}>
        <planeGeometry args={[4.8, 1.5]} />
        <meshBasicMaterial map={textures.sign} toneMapped={false} />
      </mesh>
      <mesh position={[(STAGE.x0 + STAGE.x1) / 2, G + H - 1.15, z1 - WALL - 0.01]} rotation={[0, Math.PI, 0]} raycast={noRaycast}>
        <planeGeometry args={[4.2, 1.3]} />
        <meshBasicMaterial map={textures.sign} toneMapped={false} />
      </mesh>
      {/* Tonight's bill by the door, on its easel. */}
      <group position={[DOOR[0] - 0.7, G, z0 - 0.6]} rotation={[0, Math.PI + 0.25, 0]}>
        <mesh position={[0, 0.9, 0]} rotation={[-0.12, 0, 0]} raycast={noRaycast}>
          <planeGeometry args={[0.6, 0.8]} />
          <meshLambertMaterial map={textures.board} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {/* Gig posters, outside by the door and on the wall inside. */}
      <mesh position={[DOOR[1] + 2.2, G + 1.45, z0 - 0.01]} rotation={[0, Math.PI, 0]} raycast={noRaycast}>
        <planeGeometry args={[3.0, 1.0]} />
        <meshLambertMaterial map={textures.posters} />
      </mesh>
      <mesh position={[x0 + WALL + 0.01, G + 1.7, (z0 + STAGE.z0) / 2]} rotation={[0, Math.PI / 2, 0]} raycast={noRaycast}>
        <planeGeometry args={[4.2, 1.4]} />
        <meshLambertMaterial map={textures.posters} />
      </mesh>
      <primitive object={gear.kit} />
      <primitive object={gear.keys} />
      <primitive object={gear.guitar} />
      <primitive object={gear.bass} />
      <Beams />
      <Spot at={[STAGE_GEAR.kit[0], STAGE_Y + 0.7, STAGE_GEAR.kit[1]]} size={[1.3, 1.2, 1.1]} onClick={() => tryOnStage("kit")} label={["ドラム", "Drums: play a beat"]} />
      <Spot at={[STAGE_GEAR.keys[0], STAGE_Y + 0.9, STAGE_GEAR.keys[1]]} size={[1.1, 0.4, 0.5]} onClick={() => tryOnStage("keys")} label={["キーボード", "Keys: play a chord"]} />
      <Spot at={[STAGE_GEAR.guitar[0], STAGE_Y + 0.9, STAGE_GEAR.guitar[1]]} size={[0.45, 1.1, 0.4]} onClick={() => tryOnStage("electric")} label={["ギター", "Guitar: play a riff"]} />
      <Spot at={[STAGE_GEAR.bass[0], STAGE_Y + 0.95, STAGE_GEAR.bass[1]]} size={[0.45, 1.2, 0.4]} onClick={() => tryOnStage("bass")} label={["ベース", "Bass: play a line"]} />
      <Spot at={[STAGE_GEAR.mics[1][0], STAGE_Y + 1.5, STAGE_GEAR.mics[1][1] - 0.3]} size={[0.4, 0.4, 0.4]} onClick={() => tryOnStage("mic")} label={["マイク", "Mic check"]} />
      {/* A lamp over the door, so the way in shows at night. */}
      <mesh position={[doorX, G + 2.5, z0 - 0.9]} raycast={noRaycast}>
        <sphereGeometry args={[0.08, 10, 8]} />
        <meshBasicMaterial color="#fff3d6" toneMapped={false} />
      </mesh>
    </group>
  );
}

