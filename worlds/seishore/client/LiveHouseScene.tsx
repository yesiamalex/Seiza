// Seilter, Nishi-machi's live house (livehouse.ts, the plan; this, what you
// see). At street level, a two-storey building: a vintage clothes shop
// lit behind its window under a striped awning, the venue's black front
// with its name lit over the door, a case of gig posters and tonight's bill
// on the pavement, its name down a sign on the corner, the rehearsal studio
// upstairs. Through the door, a stair down, every wall papered in flyers and
// stickers, lit by tubes; reception and the lockers at its foot. Then the
// hall: a low black ceiling with its ducts and pipes, a pillar papered in
// posters, a mirror ball, the stage with its kit, keys, guitar and bass,
// amps, mics and wedges under a truss of coloured lights before a black
// curtain, the bar down the side with its menu lit over the bottles.
// Everything on the stage can be tried; with band mode on, it's yours to play.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { WorldStateValue } from "../../../src/multiplayer/types";
import { buildKeyboard, buildKit, buildWorn } from "../../../src/addons/band/BandLayer";
import { holdNote, KIT, playNote, type Instrument } from "../../../src/addons/band/instruments";
import { setInstrument } from "../../../src/addons/band/band";
import { track } from "../../../src/analytics/track";
import { PooledLight } from "../../../src/scene/LightPool";
import { Builder, canvasTexture, FONT, lampNeed, noRaycast, paint, useDrawDistance, type Vec3 } from "../../../src/scene/kit";
import { showCaption } from "./caption";
import { Spot } from "./Shops";
import { G } from "./plan";
import {
  BACKBAR,
  BAR,
  BAR_STOOLS,
  BUILDING,
  CEILING_Y,
  DOOR,
  FLOOR_Y,
  HALL,
  LOCKERS,
  MANGO_BOX,
  PA_DESK,
  PARTITION,
  PILLAR,
  RECEPTION,
  STAGE,
  STAGE_GEAR,
  STAGE_Y,
  STAIR,
  WALL,
} from "./livehouse";

const BLACK = "#141417";
const STEEL = "#3a3d42";
const AMP = "#1b1b1d";
const GRILLE = "#2f3136";
/** The building over it: its upper storey\'s tiles, the shop\'s paint, the cornice. */
const TILE = "#cbc5b8";
const SHOP = "#2f5d57";
const CORNICE = "#2b2b2e";
/** Same as the music shop's: an instrument's neck, upright on its stand. */
const NECK_TILT = Math.atan2(0.47, -0.88) - Math.PI / 2;
/** Tonight's bands, and the town's: all made up. */
const BANDS = ["Shiokaze Rockets", "Night Crossing", "Kite & Gull", "Yuigahama Noise", "Paper Lantern Club", "Tide Pool"];
/** The truss's lamps, across the stage's front. */
const TRUSS_X = [-62.8, -61.0, -59.2, -57.4, -55.8];
const TRUSS_Y = CEILING_Y - 0.28;
const TRUSS_Z = STAGE.z0 - 0.2;
/** The big round clock on the back wall, over the stage's left; and its radius. */
const CLOCK: Vec3 = [-62.35, STAGE_Y + 1.85, HALL.z1 - WALL - 0.05];
const CLOCK_R = 0.5;
const MIRROR_BALL: Vec3 = [-56.8, CEILING_Y - 0.42, 81.3];
/** The rise and tread of each of the stair's steps. */
const RISE = (G - FLOOR_Y) / STAIR.steps;
const TREAD = (STAIR.top - STAIR.x0) / STAIR.steps;
const STAIR_Z = (STAIR.z0 + STAIR.z1) / 2;
const STAIR_W = STAIR.z1 - STAIR.z0;
/** The shop's window, in the front wall west of the venue's door. */
const SHOP_WINDOW = { x0: -63.3, x1: -58.5, y0: G + 0.4, y1: G + 2.6 };
const SHOP_BACK = STAIR.z1 - 0.05;
/** Up the front, the second storey's windows. */
const UPPER_WINDOWS = [-62.3, -59.0, -55.7, -52.6];
const BOARD_AT: Vec3 = [-53.7, G, HALL.z0 - 0.6];
/** The lit stand sign on the pavement, east of the door, its faces up and down the street. */
const STAND_SIGN: Vec3 = [-50.35, G, HALL.z0 - 0.45];

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

type Quad = { w: number; h: number; at: Vec3; rot?: Vec3 };
/** Flat rectangles sharing one repeating texture, `tile` metres a repeat, as one geometry. */
function tiledQuads(quads: Quad[], tile: [number, number]) {
  const parts = quads.map(({ w, h, at, rot }, i) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * w) / tile[0] + i * 0.37, (uv.getY(k) * h) / tile[1] + i * 0.23);
    if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    g.translate(...at);
    return g;
  });
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return merged;
}
const FACING = { north: [0, 0, 0] as Vec3, south: [0, Math.PI, 0] as Vec3, east: [0, Math.PI / 2, 0] as Vec3, west: [0, -Math.PI / 2, 0] as Vec3, up: [-Math.PI / 2, 0, 0] as Vec3, down: [Math.PI / 2, 0, 0] as Vec3 };

function buildHall() {
  const out = new Builder();
  const inside = new Builder();
  const lit = new Builder();
  const { x0, x1, z0, z1 } = HALL;
  const xc = (x0 + x1) / 2;
  const zc = (z0 + z1) / 2;
  const top = G + BUILDING.height;
  const up = G + BUILDING.storey;

  // --- the building over it, at street level ---------------------------------------------------
  // Its walls: the sides and back in tile, the front in its bays (the shop,
  // the venue), the upper storey across it all.
  out.box([WALL, BUILDING.height, z1 - z0], [x0 + WALL / 2, G + BUILDING.height / 2, zc], TILE);
  out.box([WALL, BUILDING.height, z1 - z0], [x1 - WALL / 2, G + BUILDING.height / 2, zc], TILE);
  out.box([x1 - x0, BUILDING.height, WALL], [xc, G + BUILDING.height / 2, z1 - WALL / 2], TILE);
  const front = (a: number, b: number, y0: number, y1: number, color: string) => out.box([b - a, y1 - y0, WALL], [(a + b) / 2, (y0 + y1) / 2, z0 + WALL / 2], color);
  const W = SHOP_WINDOW;
  front(x0, W.x0, G, up, SHOP);
  front(W.x0, W.x1, G, W.y0, SHOP);
  front(W.x0, W.x1, W.y1, up, SHOP);
  front(W.x1, STAIR.x0, G, up, SHOP);
  front(STAIR.x0, DOOR[0], G, up, BLACK);
  front(DOOR[0], DOOR[1], G + 2.4, up, BLACK);
  front(DOOR[1], x1, G, up, BLACK);
  front(x0, x1, up, top, TILE);
  // The cornice between the storeys, the roof, its parapet, a water tank.
  out.box([x1 - x0 + 0.2, 0.16, 0.3], [xc, up + 0.08, z0 - 0.05], CORNICE);
  out.box([x1 - x0, 0.15, z1 - z0], [xc, top + 0.075, zc], "#8d8a84");
  out.box([x1 - x0 + 0.1, 0.55, 0.15], [xc, top + 0.27, z0 - 0.02], TILE);
  out.box([x1 - x0 + 0.1, 0.55, 0.15], [xc, top + 0.27, z1 + 0.02], TILE);
  out.box([0.15, 0.55, z1 - z0], [x0 - 0.02, top + 0.27, zc], TILE);
  out.box([0.15, 0.55, z1 - z0], [x1 + 0.02, top + 0.27, zc], TILE);
  out.cylinder(0.65, 0.65, 1.3, [x0 + 2.2, top + 0.8, z1 - 2.0], "#9aa3ab", undefined, 16);
  out.bar([x1 - 1.2, top + 0.15, z1 - 1.0], [x1 - 1.2, top + 2.4, z1 - 1.0], 0.02, STEEL);
  // A drainpipe down the west corner.
  out.bar([x0 + 0.12, G, z0 - 0.08], [x0 + 0.12, top + 0.3, z0 - 0.08], 0.05, "#8a8e93");
  // Upstairs: the studio's windows, framed, and an air conditioner's
  // outdoor unit under each on a bracket.
  for (const x of UPPER_WINDOWS) {
    out.box([1.7, 1.45, 0.06], [x, up + 1.9, z0 - 0.03], "#9aa0a6");
    out.box([1.84, 0.06, 0.16], [x, up + 1.13, z0 - 0.08], "#9aa0a6");
    out.box([0.8, 0.55, 0.3], [x + 0.35, up + 0.55, z0 - 0.17], "#e6e3dc");
    out.cylinder(0.2, 0.2, 0.02, [x + 0.25, up + 0.55, z0 - 0.325], "#6b6f78", [Math.PI / 2, 0, 0], 16);
    out.box([0.9, 0.04, 0.4], [x + 0.35, up + 0.25, z0 - 0.18], STEEL);
  }
  // The shop: its window's frame, a striped awning over it, its fascia,
  // a rail of clothes out on the pavement.
  out.box([W.x1 - W.x0 + 0.12, 0.08, 0.14], [(W.x0 + W.x1) / 2, W.y0, z0 - 0.04], "#c9a36a");
  out.box([W.x1 - W.x0 + 0.12, 0.08, 0.14], [(W.x0 + W.x1) / 2, W.y1, z0 - 0.04], "#c9a36a");
  for (const x of [W.x0, (W.x0 + W.x1) / 2, W.x1]) out.box([0.08, W.y1 - W.y0, 0.14], [x, (W.y0 + W.y1) / 2, z0 - 0.04], "#c9a36a");
  const stripes = 12;
  const aw = (W.x1 - W.x0 + 0.6) / stripes;
  for (let k = 0; k < stripes; k++) out.box([aw, 0.03, 0.95], [W.x0 - 0.3 + aw * (k + 0.5), G + 2.82, z0 - 0.45], k % 2 ? "#f1ece0" : "#b8442f", [-0.32, 0, 0]);
  for (let k = 0; k < stripes; k++) out.box([aw, 0.18, 0.02], [W.x0 - 0.3 + aw * (k + 0.5), G + 2.6, z0 - 0.9], k % 2 ? "#f1ece0" : "#b8442f");
  const railX = [W.x0 + 0.4, W.x0 + 1.9];
  for (const x of railX) out.bar([x, G, z0 - 1.15], [x, G + 1.45, z0 - 1.15], 0.02, STEEL);
  out.bar([railX[0], G + 1.45, z0 - 1.15], [railX[1], G + 1.45, z0 - 1.15], 0.015, STEEL);
  for (let k = 0; k < 7; k++) {
    const x = railX[0] + 0.12 + k * 0.2;
    out.box([0.06, 0.75, 0.45], [x, G + 1.03, z0 - 1.15], ["#3f5f8a", "#c8572f", "#e8c37a", "#2f2f33", "#8a2f39", "#6b8f6a", "#d9d2c0"][k]);
  }
  // Inside the shop, seen through its window: a floor, a ceiling, its side.
  inside.box([STAIR.x0 - 0.15 - (x0 + WALL), 0.03, SHOP_BACK - (z0 + WALL)], [(x0 + WALL + STAIR.x0 - 0.15) / 2, G + 0.03, (z0 + WALL + SHOP_BACK) / 2], "#8a6a4a");
  inside.box([STAIR.x0 - 0.15 - (x0 + WALL), 0.03, SHOP_BACK - (z0 + WALL)], [(x0 + WALL + STAIR.x0 - 0.15) / 2, G + 3.2, (z0 + WALL + SHOP_BACK) / 2], "#efe8da");
  inside.box([0.02, 3.2, SHOP_BACK - (z0 + WALL)], [STAIR.x0 - 0.16, G + 1.6, (z0 + WALL + SHOP_BACK) / 2], "#efe8da");
  for (let k = 0; k < 3; k++) lit.box([0.9, 0.03, 0.08], [W.x0 + 0.9 + k * 1.6, G + 3.17, z0 + 0.8], "#fff1d8");

  // The venue's front: its door's steel frame, a canopy light over it, the
  // poster case, the corner sign's brackets.
  for (const x of DOOR) out.box([0.08, 2.4, WALL + 0.08], [x, G + 1.2, z0 + WALL / 2], STEEL);
  out.box([DOOR[1] - DOOR[0] + 0.16, 0.08, WALL + 0.08], [(DOOR[0] + DOOR[1]) / 2, G + 2.42, z0 + WALL / 2], STEEL);
  out.box([2.4 + 0.12, 1.4 + 0.12, 0.1], [-55.2, G + 1.5, z0 - 0.05], "#2a2a2e");
  out.box([0.26, 3.3, 0.72], [x1 - 0.32, up + 1.85, z0 - 0.38], "#111114");
  for (const y of [up + 0.45, up + 3.25]) out.box([0.08, 0.06, 0.5], [x1 - 0.32, y, z0 - 0.2], STEEL);
  out.box([2.9, 0.9, 0.24], [(DOOR[0] + DOOR[1]) / 2 - 0.65, G + 2.95, z0 - 0.12], "#111114");
  lit.box([2.6, 0.03, 0.08], [(DOOR[0] + DOOR[1]) / 2 - 0.65, G + 2.49, z0 - 0.2], "#fff3d6");
  // The stand sign on the pavement east of the door: a lit box on a foot.
  out.box([0.18, 0.08, 0.6], [STAND_SIGN[0], G + 0.04, STAND_SIGN[2]], STEEL);
  out.box([0.16, 1.2, 0.56], [STAND_SIGN[0], G + 0.68, STAND_SIGN[2]], "#111114");
  // A doormat, and the A-frame easel for tonight's bill.
  out.box([1.2, 0.015, 0.6], [(DOOR[0] + DOOR[1]) / 2, G + 0.01, z0 - 0.35], "#2b2b2e");
  const [bx, , bz] = BOARD_AT;
  for (const s of [-1, 1]) out.box([0.68, 0.95, 0.04], [bx, G + 0.47, bz + s * 0.13], "#3b3330", [s * -0.2, 0, 0]);

  // --- the stair down ---------------------------------------------------------------------------
  // Its landing at the street door, its steps (each solid to the basement,
  // with a yellow nosing), a handrail along the partition, tubes overhead.
  inside.box([STAIR.x1 - STAIR.top, 0.3, STAIR_W], [(STAIR.top + STAIR.x1) / 2, G - 0.15 + 0.012, STAIR_Z], "#3a3a3e");
  for (let i = 0; i < STAIR.steps; i++) {
    const xa = STAIR.top - (i + 1) * TREAD;
    const y = G - (i + 0.5) * RISE;
    inside.box([TREAD, y - FLOOR_Y, STAIR_W], [xa + TREAD / 2, (y + FLOOR_Y) / 2, STAIR_Z], "#38383c");
    inside.box([0.05, 0.012, STAIR_W - 0.04], [xa + 0.025, y + 0.006, STAIR_Z], "#d9b42a");
  }
  inside.bar([STAIR.top + 0.2, G + 0.9, STAIR.z1 - 0.07], [STAIR.x0, FLOOR_Y + 0.9, STAIR.z1 - 0.07], 0.025, "#b9bdc2");
  for (let x = STAIR.top; x > STAIR.x0; x -= 1.4) {
    const y = x >= STAIR.top ? G : FLOOR_Y + ((x - STAIR.x0) / (STAIR.top - STAIR.x0)) * (G - FLOOR_Y);
    inside.bar([x, y + 0.9, STAIR.z1 - 0.07], [x, y + 0.9, STAIR.z1 - 0.01], 0.015, "#b9bdc2");
  }
  // The shaft: its west end over the lobby, its ceiling, the partition.
  inside.box([0.15, G + 3.2 - CEILING_Y, STAIR_W], [STAIR.x0 - 0.075, (CEILING_Y + G + 3.2) / 2, STAIR_Z], BLACK);
  inside.box([STAIR.x1 - STAIR.x0, 0.15, STAIR_W], [(STAIR.x0 + STAIR.x1) / 2, G + 3.2 + 0.075, STAIR_Z], "#2a2a2e");
  inside.box([PARTITION.x1 - PARTITION.x0, G + 3.2 - FLOOR_Y, PARTITION.z1 - PARTITION.z0], [(PARTITION.x0 + PARTITION.x1) / 2, (FLOOR_Y + G + 3.2) / 2, (PARTITION.z0 + PARTITION.z1) / 2], BLACK);
  for (const x of [-55.6, -53.0]) lit.box([1.2, 0.04, 0.07], [x, G + 3.17, STAIR_Z], "#eef4ff");
  lit.box([0.4, 0.12, 0.04], [-56.2, G - 1.0, STAIR.z1 - 0.025], "#fff3d6");

  // --- the basement ------------------------------------------------------------------------------
  // Its walls, black; the ground floor's slab over it (its underside the
  // ceiling), but for the stair's shaft.
  inside.box([WALL, G - FLOOR_Y, z1 - z0], [x0 + WALL / 2, (FLOOR_Y + G) / 2, zc], BLACK);
  inside.box([WALL, G - FLOOR_Y, z1 - z0], [x1 - WALL / 2, (FLOOR_Y + G) / 2, zc], BLACK);
  inside.box([x1 - x0, G - FLOOR_Y, WALL], [xc, (FLOOR_Y + G) / 2, z1 - WALL / 2], BLACK);
  inside.box([x1 - x0, G - FLOOR_Y, WALL], [xc, (FLOOR_Y + G) / 2, z0 + WALL / 2], BLACK);
  inside.box([x1 - x0 - 2 * WALL, G - CEILING_Y, z1 - WALL - PARTITION.z0], [xc, (CEILING_Y + G) / 2, (PARTITION.z0 + z1 - WALL) / 2], "#0f0f12");
  inside.box([STAIR.x0 - 0.15 - (x0 + WALL), G - CEILING_Y, PARTITION.z0 - (z0 + WALL)], [(x0 + WALL + STAIR.x0 - 0.15) / 2, (CEILING_Y + G) / 2, (z0 + WALL + PARTITION.z0) / 2], "#0f0f12");
  // Under the ceiling: two ducts with their hangers, pipes along the back,
  // a cable tray down the east wall, the house lights' cans.
  for (const z of [80.7, 82.3]) {
    inside.box([x1 - x0 - 1.2, 0.3, 0.5], [xc - 0.3, CEILING_Y - 0.17, z], "#4d525a");
    for (let x = x0 + 1.5; x < x1 - 1; x += 2.4) inside.bar([x, CEILING_Y - 0.02, z], [x, CEILING_Y - 0.32, z], 0.012, STEEL);
  }
  for (const [dz, r, c] of [
    [0.25, 0.05, "#6b6f78"],
    [0.42, 0.035, "#b8442f"],
    [0.55, 0.04, "#6b6f78"],
  ] as [number, number, string][])
    inside.cylinder(r, r, x1 - x0 - 0.4, [xc, CEILING_Y - 0.1, z1 - WALL - dz], c, [0, 0, Math.PI / 2], 8);
  inside.box([0.3, 0.06, z1 - z0 - 1.5], [x1 - WALL - 0.2, CEILING_Y - 0.12, zc + 0.4], STEEL);
  for (const [x, z] of [
    [-61.5, 81.2],
    [-58.0, 80.2],
    [-54.6, 81.2],
    [-51.4, 81.4],
    [-51.4, 83.8],
    [-61.0, 79.0],
  ]) {
    inside.cylinder(0.09, 0.09, 0.1, [x, CEILING_Y - 0.05, z], "#1e1e22", undefined, 10);
    lit.cylinder(0.065, 0.065, 0.005, [x, CEILING_Y - 0.1, z], "#ffe7c0", undefined, 10);
  }
  // The pillar (its posters are its own: see the flyers).
  inside.box([PILLAR.half * 2, CEILING_Y - FLOOR_Y, PILLAR.half * 2], [PILLAR.x, (FLOOR_Y + CEILING_Y) / 2, PILLAR.z], BLACK);

  // Reception at the stair's foot, its lamp; the lockers along the front wall; the exit sign.
  const R = RECEPTION;
  inside.box([R.x1 - R.x0, 1.0, R.z1 - R.z0], [(R.x0 + R.x1) / 2, FLOOR_Y + 0.5, (R.z0 + R.z1) / 2], "#232023");
  inside.box([R.x1 - R.x0 + 0.12, 0.04, R.z1 - R.z0 + 0.04], [(R.x0 + R.x1) / 2 + 0.06, FLOOR_Y + 1.02, (R.z0 + R.z1) / 2], "#8a6a4a");
  inside.box([0.2, 0.03, 0.14], [R.x1 - 0.15, FLOOR_Y + 1.055, R.z0 + 0.35], "#c9a227");
  inside.bar([R.x0 + 0.15, FLOOR_Y + 1.04, R.z1 - 0.2], [R.x0 + 0.3, FLOOR_Y + 1.4, R.z1 - 0.2], 0.012, STEEL);
  lit.cylinder(0.05, 0.09, 0.08, [R.x0 + 0.3, FLOOR_Y + 1.38, R.z1 - 0.2], "#ffe2a8", undefined, 10);
  const L = LOCKERS;
  inside.box([L.x1 - L.x0, 1.8, L.z1 - L.z0], [(L.x0 + L.x1) / 2, FLOOR_Y + 0.9, (L.z0 + L.z1) / 2], "#5e6670");
  lit.box([0.38, 0.17, 0.03], [-60.6, CEILING_Y - 0.14, PARTITION.z1 - 0.1], "#2fbf5a");

  // The stage: raised, a black skirt, a white tape line at the edge, its wedges.
  const s = STAGE;
  inside.box([s.x1 - s.x0, s.height, s.z1 - s.z0], [(s.x0 + s.x1) / 2, FLOOR_Y + s.height / 2, (s.z0 + s.z1) / 2], "#1f1c1b");
  inside.box([s.x1 - s.x0, 0.004, 0.05], [(s.x0 + s.x1) / 2, STAGE_Y + 0.004, s.z0 + 0.06], "#e8e4da");
  for (const [x, z] of [
    [-61.0, 84.0],
    [-58.2, 84.4],
  ])
    inside.box([0.3, 0.004, 0.05], [x, STAGE_Y + 0.005, z], "#e8c13a", [0, 0.6, 0]);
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
    lit.box([0.02, 0.02, 0.01], [x + 0.3, STAGE_Y + cab + 0.2, z - 0.16], "#ff3b2f");
  });
  // Mic stands, a mic on each, their cables snaking back.
  for (const [x, z] of STAGE_GEAR.mics) {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      inside.bar([x, STAGE_Y + 0.3, z], [x + Math.sin(a) * 0.25, STAGE_Y, z + Math.cos(a) * 0.25], 0.012, STEEL);
    }
    inside.bar([x, STAGE_Y + 0.3, z], [x, STAGE_Y + 1.45, z], 0.013, STEEL);
    inside.bar([x, STAGE_Y + 1.45, z], [x, STAGE_Y + 1.52, z - 0.22], 0.01, STEEL);
    inside.cylinder(0.025, 0.018, 0.17, [x, STAGE_Y + 1.53, z - 0.3], "#2b2b2e", [Math.PI / 2 - 0.3, 0, 0], 8);
    inside.bar([x, STAGE_Y + 0.01, z], [x + 0.4, STAGE_Y + 0.01, z + 0.9], 0.008, "#111113");
  }
  // Guitar stands for the guitar and the bass.
  for (const [x, z] of [STAGE_GEAR.guitar, STAGE_GEAR.bass]) {
    inside.bar([x - 0.14, STAGE_Y, z + 0.12], [x, STAGE_Y + 0.5, z], 0.012, STEEL);
    inside.bar([x + 0.14, STAGE_Y, z + 0.12], [x, STAGE_Y + 0.5, z], 0.012, STEEL);
    inside.bar([x, STAGE_Y, z - 0.16], [x, STAGE_Y + 0.5, z], 0.012, STEEL);
  }
  // The PA: a tall stack either side of the stage front (one, the bar side,
  // standing on the floor), and a speaker hung each side under the ceiling.
  for (const [x, z, y] of [
    [STAGE.x1 + 0.45, 84.6, FLOOR_Y],
    [STAGE.x0 + 0.4, 83.55, STAGE_Y],
  ] as [number, number, number][]) {
    inside.box([0.6, 1.6, 0.55], [x, y + 0.8, z], AMP);
    inside.box([0.5, 1.4, 0.01], [x, y + 0.8, z - 0.28], GRILLE);
  }
  for (const x of [STAGE.x0 + 0.5, STAGE.x1 - 0.2]) {
    inside.box([0.5, 0.36, 0.42], [x, CEILING_Y - 0.4, s.z0 - 0.5], AMP, [0.25, 0, 0]);
    inside.bar([x, CEILING_Y, s.z0 - 0.5], [x, CEILING_Y - 0.22, s.z0 - 0.5], 0.015, STEEL);
  }
  // The truss over the stage's front, its lamps under it.
  inside.box([s.x1 - s.x0, 0.2, 0.2], [(s.x0 + s.x1) / 2, TRUSS_Y, TRUSS_Z], STEEL);
  for (const x of [s.x0 + 0.3, s.x1 - 0.3]) inside.bar([x, CEILING_Y, TRUSS_Z], [x, TRUSS_Y, TRUSS_Z], 0.02, STEEL);
  for (const x of TRUSS_X) {
    inside.cylinder(0.1, 0.085, 0.2, [x, TRUSS_Y - 0.2, TRUSS_Z], "#111113", [0.5, 0, 0], 10);
    lit.cylinder(0.075, 0.075, 0.01, [x, TRUSS_Y - 0.29, TRUSS_Z + 0.05], "#fff8e0", [0.5, 0, 0], 10);
  }
  // The mirror ball's rod.
  inside.bar([MIRROR_BALL[0], CEILING_Y, MIRROR_BALL[2]], [MIRROR_BALL[0], MIRROR_BALL[1] + 0.2, MIRROR_BALL[2]], 0.01, STEEL);

  // The bar: its counter, a steel top, the backbar's shelves of bottles lit from under.
  const b = BAR;
  inside.box([b.x1 - b.x0, 1.05, b.z1 - b.z0], [(b.x0 + b.x1) / 2, FLOOR_Y + 0.525, (b.z0 + b.z1) / 2], "#232023");
  inside.box([b.x1 - b.x0 + 0.12, 0.04, b.z1 - b.z0 + 0.04], [(b.x0 + b.x1) / 2 - 0.06, FLOOR_Y + 1.07, (b.z0 + b.z1) / 2], "#5f646b");
  const bb = BACKBAR;
  inside.box([bb.x1 - bb.x0, 0.9, bb.z1 - bb.z0], [(bb.x0 + bb.x1) / 2, FLOOR_Y + 0.45, (bb.z0 + bb.z1) / 2], "#232023");
  for (const y of [1.35, 1.75]) {
    inside.box([bb.x1 - bb.x0, 0.03, bb.z1 - bb.z0], [(bb.x0 + bb.x1) / 2, FLOOR_Y + y, (bb.z0 + bb.z1) / 2], "#5a4a3a");
    lit.box([0.02, 0.02, bb.z1 - bb.z0 - 0.1], [bb.x0 + 0.03, FLOOR_Y + y - 0.02, (bb.z0 + bb.z1) / 2], "#ffcf7a");
    for (let k = 0; k < 11; k++) {
      const bz = bb.z0 + 0.3 + k * 0.45;
      const color = ["#2f6f4a", "#7a4a1a", "#d9d2c0", "#3a5a8a", "#8a2f39"][(k + Math.round(y * 10)) % 5];
      inside.cylinder(0.035, 0.035, 0.24, [bb.x0 + 0.22, FLOOR_Y + y + 0.14, bz], color, undefined, 8);
      inside.cylinder(0.012, 0.012, 0.07, [bb.x0 + 0.22, FLOOR_Y + y + 0.3, bz], color, undefined, 6);
    }
  }
  // A beer tap on the counter, a stack of plastic cups, the drink-ticket tin, a cash tray.
  inside.bar([b.x0 + 0.3, FLOOR_Y + 1.09, 83.4], [b.x0 + 0.3, FLOOR_Y + 1.4, 83.4], 0.03, "#c9ccd0");
  inside.box([0.08, 0.05, 0.04], [b.x0 + 0.3, FLOOR_Y + 1.42, 83.4], "#c9a227");
  for (let k = 0; k < 8; k++) inside.cylinder(0.04, 0.035, 0.012, [b.x0 + 0.3, FLOOR_Y + 1.1 + k * 0.014, 81.0], "#f0eee8", undefined, 10);
  inside.cylinder(0.07, 0.07, 0.1, [b.x0 + 0.3, FLOOR_Y + 1.14, 81.6], "#c9a227", undefined, 12);
  inside.box([0.22, 0.03, 0.15], [b.x0 + 0.3, FLOOR_Y + 1.105, 82.3], "#3a3d42");
  // Stools along the bar.
  for (const [x, z] of BAR_STOOLS) {
    inside.cylinder(0.18, 0.18, 0.06, [x, FLOOR_Y + 0.72, z], "#8a2f39", undefined, 14);
    inside.bar([x, FLOOR_Y, z], [x, FLOOR_Y + 0.7, z], 0.025, STEEL);
    inside.cylinder(0.2, 0.2, 0.02, [x, FLOOR_Y + 0.01, z], STEEL, undefined, 14);
    inside.cylinder(0.17, 0.17, 0.015, [x, FLOOR_Y + 0.28, z], STEEL, undefined, 14);
  }
  // The PA desk: a mixing desk on its table, faders, a little lamp, a laptop.
  const p = PA_DESK;
  inside.box([p.x1 - p.x0, 0.85, p.z1 - p.z0], [(p.x0 + p.x1) / 2, FLOOR_Y + 0.425, (p.z0 + p.z1) / 2], "#232023");
  inside.box([p.x1 - p.x0 - 0.2, 0.08, p.z1 - p.z0 - 0.15], [(p.x0 + p.x1) / 2, FLOOR_Y + 0.9, (p.z0 + p.z1) / 2], "#2f3136", [0.15, 0, 0]);
  for (let k = 0; k < 12; k++) lit.box([0.012, 0.012, 0.05], [p.x0 + 0.2 + k * 0.1, FLOOR_Y + 0.95, (p.z0 + p.z1) / 2 + 0.05], k % 4 === 0 ? "#ff6b5a" : "#7cff9e");
  inside.box([0.3, 0.2, 0.01], [p.x1 - 0.25, FLOOR_Y + 1.05, p.z0 + 0.12], "#1d1d20", [-0.3, 0, 0]);
  lit.box([0.27, 0.17, 0.004], [p.x1 - 0.25, FLOOR_Y + 1.05, p.z0 + 0.13], "#4a6fa8", [-0.3, 0, 0]);
  // The PA booth round the desk: a low front toward the stage, shielding
  // the mixer from the crowd, a rack of outboard gear with its lights, a
  // gooseneck lamp.
  inside.box([p.x1 - p.x0 + 0.1, 1.2, 0.06], [(p.x0 + p.x1) / 2, FLOOR_Y + 0.6, p.z1 - 0.03], "#1b1b1e");
  inside.box([p.x1 - p.x0 + 0.16, 0.05, 0.16], [(p.x0 + p.x1) / 2, FLOOR_Y + 1.22, p.z1 - 0.03], "#5a4a3a");
  inside.box([0.5, 0.9, 0.5], [p.x0 + 0.26, FLOOR_Y + 1.3, (p.z0 + p.z1) / 2 - 0.05], "#202024");
  for (let k = 0; k < 6; k++) {
    inside.box([0.46, 0.012, 0.01], [p.x0 + 0.26, FLOOR_Y + 0.92 + k * 0.14, (p.z0 + p.z1) / 2 + 0.205], "#3a3d42");
    for (let j = 0; j < 4; j++) lit.box([0.018, 0.018, 0.006], [p.x0 + 0.1 + j * 0.06, FLOOR_Y + 0.98 + k * 0.14, (p.z0 + p.z1) / 2 + 0.205], (j + k) % 3 === 0 ? "#ffb02e" : (j + k) % 3 === 1 ? "#4fd86a" : "#38c6ff");
  }
  inside.bar([p.x1 - 0.2, FLOOR_Y + 0.9, p.z0 + 0.15], [p.x1 - 0.3, FLOOR_Y + 1.35, p.z0 + 0.3], 0.008, STEEL);
  lit.cylinder(0.03, 0.045, 0.05, [p.x1 - 0.3, FLOOR_Y + 1.34, p.z0 + 0.32], "#ffd9a0", undefined, 8);

  // Over the bar, a canopy hung from the ceiling, its downlights on the
  // counter, a rail of plastic cups along it.
  inside.box([1.0, 0.18, b.z1 - b.z0 + 0.2], [b.x0 + 0.6, CEILING_Y - 0.5, (b.z0 + b.z1) / 2], "#1d1d20");
  inside.box([1.02, 0.05, b.z1 - b.z0 + 0.22], [b.x0 + 0.6, CEILING_Y - 0.43, (b.z0 + b.z1) / 2], "#c9a227");
  for (const z of [b.z0 + 0.4, b.z1 - 0.4]) inside.bar([b.x0 + 0.6, CEILING_Y, z], [b.x0 + 0.6, CEILING_Y - 0.42, z], 0.012, STEEL);
  for (let k = 0; k < 4; k++) lit.cylinder(0.05, 0.05, 0.01, [b.x0 + 0.35, CEILING_Y - 0.595, b.z0 + 0.6 + k * ((b.z1 - b.z0 - 1.2) / 3)], "#ffe2b0", undefined, 10);
  return { out: out.build(), inside: inside.build(), lit: lit.build() };
}

/** The flyers and stickers papering the stair, the lobby, the pillar, the bar's front. */
function flyerQuads(): Quad[] {
  const shaftTop = G + 3.2;
  const q: Quad[] = [
    // The stair's two long walls, floor to ceiling, and above the street door.
    { w: DOOR[0] - STAIR.x0, h: shaftTop - FLOOR_Y, at: [(STAIR.x0 + DOOR[0]) / 2, (FLOOR_Y + shaftTop) / 2, STAIR.z0 + 0.006], rot: FACING.north },
    { w: DOOR[1] - DOOR[0], h: shaftTop - G - 2.4, at: [(DOOR[0] + DOOR[1]) / 2, (G + 2.4 + shaftTop) / 2, STAIR.z0 + 0.006], rot: FACING.north },
    { w: STAIR.x1 - STAIR.x0, h: shaftTop - FLOOR_Y, at: [(STAIR.x0 + STAIR.x1) / 2, (FLOOR_Y + shaftTop) / 2, STAIR.z1 - 0.006], rot: FACING.south },
    // The landing's end wall, and the shaft's end over the lobby.
    { w: STAIR_W, h: 3.2, at: [STAIR.x1 - 0.006, G + 1.6, STAIR_Z], rot: FACING.west },
    { w: STAIR_W, h: shaftTop - CEILING_Y, at: [STAIR.x0 + 0.006, (CEILING_Y + shaftTop) / 2, STAIR_Z], rot: FACING.east },
    // The lobby's front wall either side of the lockers.
    { w: LOCKERS.x0 - (HALL.x0 + WALL), h: CEILING_Y - FLOOR_Y, at: [(HALL.x0 + WALL + LOCKERS.x0) / 2, (FLOOR_Y + CEILING_Y) / 2, STAIR.z0 + 0.006], rot: FACING.north },
    { w: STAIR.x0 - LOCKERS.x1, h: CEILING_Y - FLOOR_Y, at: [(LOCKERS.x1 + STAIR.x0) / 2, (FLOOR_Y + CEILING_Y) / 2, STAIR.z0 + 0.006], rot: FACING.north },
    // The partition's hall side, by the PA desk.
    { w: 3.4, h: 2.0, at: [STAIR.x0 + 1.7, FLOOR_Y + 1.0, PARTITION.z1 + 0.006], rot: FACING.north },
    // The bar's front, to the counter.
    { w: BAR.z1 - BAR.z0 - 0.1, h: 0.95, at: [BAR.x0 - 0.006, FLOOR_Y + 0.52, (BAR.z0 + BAR.z1) / 2], rot: FACING.west },
    // The front, by the street door: up the jambs.
    { w: 0.55, h: 2.4, at: [DOOR[0] - 0.33, G + 1.2, HALL.z0 - 0.006], rot: FACING.south },
  ];
  // The pillar, all four sides.
  const { x, z, half } = PILLAR;
  const h = CEILING_Y - FLOOR_Y;
  const y = (FLOOR_Y + CEILING_Y) / 2;
  q.push(
    { w: half * 2, h, at: [x, y, z - half - 0.004], rot: FACING.south },
    { w: half * 2, h, at: [x, y, z + half + 0.004], rot: FACING.north },
    { w: half * 2, h, at: [x - half - 0.004, y, z], rot: FACING.west },
    { w: half * 2, h, at: [x + half + 0.004, y, z], rot: FACING.east }
  );
  return q;
}

/** Flyers and stickers, layer on layer: gig flyers in every colour, round
 *  stickers, tape; the town's bands' names. Repeats in both directions. */
function flyersTexture() {
  return canvasTexture(
    1024,
    512,
    (ctx, w, h) => {
      const r = seeded(29);
      ctx.fillStyle = "#18181b";
      ctx.fillRect(0, 0, w, h);
      const colors = ["#e8742a", "#2f6fd0", "#f2c94c", "#c8407e", "#2f8f6a", "#8a5a9c", "#f3efe6", "#d9433a", "#41b8c4", "#1d1d1d", "#ffd6ec", "#9be07a"];
      const words = [...BANDS, "LIVE", "ONE MAN", "TOUR 2026", "対バン", "SOLD OUT", "FREE", "NEW EP", "セイルター", "RELEASE PARTY", "下北", "ROCK"];
      // Drawn wrapped round the edges too, so it tiles without seams.
      const wrapped = (draw: () => void, x: number, y: number) => {
        for (const dx of [-w, 0, w])
          for (const dy of [-h, 0, h]) {
            ctx.save();
            ctx.translate(x + dx, y + dy);
            draw();
            ctx.restore();
          }
      };
      for (let i = 0; i < 70; i++) {
        const fw = 60 + r() * 90;
        const fh = fw * (1.2 + r() * 0.4);
        const bg = colors[Math.floor(r() * colors.length)];
        const fg = bg === "#f3efe6" || bg === "#f2c94c" || bg === "#ffd6ec" || bg === "#9be07a" ? "#1d1d1d" : "#f3efe6";
        const word = words[Math.floor(r() * words.length)];
        const tilt = (r() - 0.5) * 0.25;
        const style = Math.floor(r() * 3);
        wrapped(
          () => {
            ctx.rotate(tilt);
            ctx.fillStyle = "rgba(0,0,0,0.35)";
            ctx.fillRect(-fw / 2 + 3, -fh / 2 + 3, fw, fh);
            ctx.fillStyle = bg;
            ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
            ctx.fillStyle = fg;
            if (style === 0) {
              ctx.globalAlpha = 0.3;
              ctx.beginPath();
              ctx.arc(0, -fh * 0.12, fw * 0.32, 0, Math.PI * 2);
              ctx.fill();
              ctx.globalAlpha = 1;
            } else if (style === 1) {
              ctx.fillRect(-fw / 2 + 6, -fh / 2 + 6, fw - 12, fh * 0.45);
              ctx.fillStyle = bg;
              ctx.fillRect(-fw / 2 + 10, -fh / 2 + 10, fw - 20, fh * 0.45 - 8);
              ctx.fillStyle = fg;
            }
            ctx.textAlign = "center";
            ctx.font = `900 ${Math.round(fw / 6)}px ${FONT}`;
            ctx.fillText(word.toUpperCase(), 0, fh * 0.18, fw - 10);
            for (let k = 0; k < 3; k++) ctx.fillRect(-fw / 2 + 8, fh * 0.26 + k * 7, (fw - 16) * (0.5 + 0.5 * ((k + i) % 2)), 2.5);
            // Tape at the top corners.
            ctx.fillStyle = "rgba(240,230,200,0.6)";
            ctx.fillRect(-fw / 2 - 6, -fh / 2 - 4, 22, 9);
            ctx.fillRect(fw / 2 - 16, -fh / 2 - 4, 22, 9);
          },
          r() * w,
          r() * h
        );
      }
      // Stickers over it all: round, square, a few with a band's initial.
      for (let i = 0; i < 90; i++) {
        const size = 10 + r() * 18;
        const c = colors[Math.floor(r() * colors.length)];
        const round = r() < 0.6;
        const letter = "SNKYPTL聖"[Math.floor(r() * 8)];
        wrapped(
          () => {
            ctx.fillStyle = c;
            if (round) {
              ctx.beginPath();
              ctx.arc(0, 0, size, 0, Math.PI * 2);
              ctx.fill();
            } else ctx.fillRect(-size, -size * 0.6, size * 2, size * 1.2);
            ctx.fillStyle = c === "#1d1d1d" || c === "#18181b" ? "#f3efe6" : "#1d1d1d";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.font = `900 ${Math.round(size)}px ${FONT}`;
            ctx.fillText(letter, 0, 1);
          },
          r() * w,
          r() * h
        );
      }
    },
    [1, 1]
  );
}

/** The basement floor: black and white checker tiles, worn where the
 *  crowd stands, a few cracked or chipped, old gaffer tape stuck down. */
function floorTexture() {
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const r = seeded(41);
      const n = 8;
      const c = w / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const light = (i + j) % 2 === 0;
          const v = light ? 205 + r() * 25 : 18 + r() * 10;
          ctx.fillStyle = light ? `rgb(${v},${v - 6},${v - 16})` : `rgb(${v},${v},${v + 2})`;
          ctx.fillRect(i * c, j * c, c, c);
        }
      // Scuffs and grime, more on the light tiles.
      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = `rgba(${40 + r() * 30},${35 + r() * 25},${30 + r() * 20},${0.05 + r() * 0.12})`;
        ctx.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3);
      }
      ctx.strokeStyle = "rgba(30,25,20,0.25)";
      for (let i = 0; i < 30; i++) {
        ctx.lineWidth = 1 + r() * 2;
        ctx.beginPath();
        const x = r() * w;
        const y = r() * h;
        ctx.arc(x, y, 8 + r() * 40, r() * 6, r() * 6 + 1.4);
        ctx.stroke();
      }
      // A couple of cracks.
      ctx.strokeStyle = "rgba(10,10,10,0.6)";
      ctx.lineWidth = 1.2;
      for (let k = 0; k < 3; k++) {
        let x = r() * w;
        let y = r() * h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < 5; s++) ctx.lineTo((x += (r() - 0.5) * 30), (y += (r() - 0.5) * 30));
        ctx.stroke();
      }
      // Grout.
      ctx.strokeStyle = "rgba(90,85,78,0.7)";
      ctx.lineWidth = 2;
      for (let i = 0; i <= n; i++) {
        ctx.beginPath();
        ctx.moveTo(i * c, 0);
        ctx.lineTo(i * c, h);
        ctx.moveTo(0, i * c);
        ctx.lineTo(w, i * c);
        ctx.stroke();
      }
      // Old tape.
      ctx.fillStyle = "rgba(220,200,90,0.35)";
      for (let i = 0; i < 4; i++) ctx.fillRect(r() * w, r() * h, 26 + r() * 30, 7);
    },
    [1, 1]
  );
}

/** Small square mosaic tiles, a little varied, on the building's face. */
function mosaicTexture() {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const r = seeded(53);
      ctx.fillStyle = "#8c867b";
      ctx.fillRect(0, 0, w, h);
      const n = 16;
      const c = w / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const v = 196 + r() * 28;
          const warm = r() < 0.12 ? 14 : 0;
          ctx.fillStyle = `rgb(${v + warm},${v - 4},${v - 14 - warm})`;
          ctx.fillRect(i * c + 1, j * c + 1, c - 2, c - 2);
        }
      // Streaks of grime down from the sills.
      for (let i = 0; i < 6; i++) {
        const x = r() * w;
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, "rgba(60,55,50,0.18)");
        g.addColorStop(1, "rgba(60,55,50,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 3 + r() * 6, h);
      }
    },
    [1, 1]
  );
}

/** The black curtain behind the stage: deep folds. */
function curtainTexture() {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      for (let k = 0; k <= 8; k++) g.addColorStop(k / 8, k % 2 ? "#232327" : "#0b0b0d");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    [1, 1]
  );
}

/** Its name: SEILTER, each letter its own colour. */
const NAME = "SEILTER";
const LETTER_COLORS = ["#ff4b4b", "#ff9f2e", "#ffe14a", "#4fd86a", "#38c6ff", "#9b7bff", "#ff5fb8"];

/** A word drawn letter by letter, each in its colour with its own glow,
 *  centred on (cx, cy); outlined like neon tube if `tube`. */
function colorLetters(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, size: number, tube = false) {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const gap = size * 0.06;
  const widths = [...text].map((ch) => ctx.measureText(ch).width);
  let x = cx - (widths.reduce((a, b) => a + b, 0) + gap * (text.length - 1)) / 2;
  [...text].forEach((ch, i) => {
    const color = LETTER_COLORS[i % LETTER_COLORS.length];
    ctx.shadowColor = color;
    ctx.shadowBlur = size * 0.22;
    if (tube) {
      ctx.lineWidth = size * 0.07;
      ctx.strokeStyle = color;
      ctx.strokeText(ch, x, cy);
      ctx.lineWidth = size * 0.025;
      ctx.strokeStyle = "#ffffff";
      ctx.strokeText(ch, x, cy);
    } else {
      ctx.fillStyle = color;
      ctx.fillText(ch, x, cy);
    }
    x += widths[i] + gap;
  });
  ctx.shadowBlur = 0;
}

/** Its name, lit up over the door and over the stage. */
function signTexture() {
  return canvasTexture(1024, 320, (ctx, w, h) => {
    ctx.fillStyle = "#0b0b0d";
    ctx.fillRect(0, 0, w, h);
    colorLetters(ctx, NAME, w / 2, h * 0.42, 176);
    ctx.fillStyle = "#f3efe6";
    ctx.textAlign = "center";
    ctx.font = `700 40px ${FONT}`;
    ctx.fillText("セイルター · LIVE HOUSE · B1F", w / 2, h * 0.84, w * 0.9);
  });
}

/** The sign down the building's corner: its name in katakana top to bottom, each its colour, and B1. */
function verticalSignTexture() {
  return canvasTexture(256, 1024, (ctx, w, h) => {
    ctx.fillStyle = "#0b0b0d";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#f3efe6";
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 150px ${FONT}`;
    ["セ", "イ", "ル", "タ"].forEach((ch, i) => {
      ctx.fillStyle = LETTER_COLORS[i * 2 % LETTER_COLORS.length];
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 24;
      ctx.fillText(ch, w / 2, 110 + i * 160);
    });
    // The long vowel, upright as it's written down a sign.
    ctx.fillStyle = LETTER_COLORS[6];
    ctx.shadowColor = LETTER_COLORS[6];
    ctx.fillRect(w / 2 - 9, 700, 18, 110);
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(w / 2, 915, 62, 0, Math.PI * 2);
    ctx.fillStyle = "#f3efe6";
    ctx.fill();
    ctx.fillStyle = "#0b0b0d";
    ctx.font = `900 66px ${FONT}`;
    ctx.fillText("B1", w / 2, 919);
  });
}

/** The stand sign on the pavement by the door: its name, B1, an arrow down. */
function standSignTexture() {
  return canvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = "#0e0e10";
    ctx.fillRect(0, 0, w, h);
    colorLetters(ctx, NAME, w / 2, 70, 46);
    ctx.fillStyle = "#f3efe6";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 24px ${FONT}`;
    ctx.fillText("LIVE HOUSE", w / 2, 118);
    ctx.font = `900 130px ${FONT}`;
    ctx.fillText("B1", w / 2, 260);
    ctx.fillStyle = LETTER_COLORS[2];
    ctx.beginPath();
    ctx.moveTo(w / 2 - 44, 370);
    ctx.lineTo(w / 2 + 44, 370);
    ctx.lineTo(w / 2, 440);
    ctx.fill();
  });
}

/** Neon at the top of the stair, seen through the door from the street: down to B1. */
function stairNeonTexture() {
  return canvasTexture(512, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 5;
    ctx.shadowBlur = 22;
    ctx.shadowColor = "#ff5fb8";
    ctx.strokeStyle = "#ffc2dc";
    ctx.font = `900 92px ${FONT}`;
    ctx.strokeText("↓ B1", w * 0.3, h / 2);
    ctx.shadowColor = "#38c6ff";
    ctx.strokeStyle = "#c9f4ff";
    ctx.font = `800 64px ${FONT}`;
    ctx.strokeText("LIVE", w * 0.74, h / 2 + 4);
  });
}

/** Its name in neon tube, each letter its colour: at the foot of the stair, over reception. */
function nameNeonTexture() {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    colorLetters(ctx, NAME, w / 2, h / 2, 170, true);
  });
}

/** The big round clock behind the stage: its face. */
function clockFaceTexture() {
  return canvasTexture(256, 256, (ctx, w) => {
    const c = w / 2;
    ctx.fillStyle = "#f4f1e8";
    ctx.beginPath();
    ctx.arc(c, c, c, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#151517";
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * Math.PI * 2;
      const long = k % 5 === 0;
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(a);
      ctx.fillRect(-(long ? 3 : 1), -c + 8, long ? 6 : 2, long ? 20 : 8);
      ctx.restore();
    }
    ctx.font = `800 30px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let k = 1; k <= 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      ctx.fillText(String(k), c + Math.sin(a) * (c - 46), c - Math.cos(a) * (c - 46));
    }
  });
}

/** Tonight's bill, chalked up on the easel. */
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
    ctx.fillText("TONIGHT · B1F ↓", w / 2, 104);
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
    ctx.fillText("¥2,500 + 1D ¥600", w / 2, 425, w - 40);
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
  return canvasTexture(1536, 512, (ctx, w) => {
    ctx.fillStyle = "#16161a";
    ctx.fillRect(0, 0, w, 512);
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
      ctx.fillText(`LIVE @ SEILTER · ${12 - i}/${7 + i * 3}`, -14, 190, pw - 60);
      ctx.restore();
    });
  });
}

/** The drink menu over the backbar. */
function menuTexture() {
  return canvasTexture(512, 192, (ctx, w, h) => {
    ctx.fillStyle = "#0e0e10";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ffd36b";
    ctx.textAlign = "left";
    ctx.font = `900 34px ${FONT}`;
    ctx.fillText("DRINK  ¥600", 22, 44);
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = "#f3efe6";
    ctx.fillText("1ドリンク制 · one drink per ticket", 230, 42, w - 240);
    const items = ["ビール Beer", "ハイボール Highball", "カシスオレンジ Cassis Orange", "レモンサワー Lemon Sour", "コーラ Cola", "ジンジャーエール Ginger Ale", "烏龍茶 Oolong Tea", "水 Water"];
    ctx.font = `500 19px ${FONT}`;
    items.forEach((item, i) => ctx.fillText(item, 22 + (i % 2) * 250, 82 + Math.floor(i / 2) * 27, 235));
  });
}

/** Reception's sign, on the wall over its counter. */
function receptionTexture() {
  return canvasTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = "#f3efe6";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1d1d1d";
    ctx.textAlign = "center";
    ctx.font = `900 46px ${FONT}`;
    ctx.fillText("受付", w / 2, 52);
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText("RECEPTION", w / 2, 80);
    ctx.fillStyle = "#c8407e";
    ctx.font = `700 19px ${FONT}`;
    ctx.fillText("TICKET ¥2,500", w / 2, 112);
    ctx.fillText("+ 1 DRINK ¥600", w / 2, 138);
  });
}

/** The lockers' doors: three rows, numbered, each with its key. */
function lockerTexture() {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = "#4e565f";
    ctx.fillRect(0, 0, w, h);
    const cols = 7;
    const rows = 4;
    for (let c = 0; c < cols; c++)
      for (let r = 0; r < rows; r++) {
        const x = (c * w) / cols + 3;
        const y = (r * h) / rows + 3;
        ctx.fillStyle = "#6e7780";
        ctx.fillRect(x, y, w / cols - 6, h / rows - 6);
        ctx.fillStyle = "#f3efe6";
        ctx.font = `700 13px ${FONT}`;
        ctx.fillText(String(c + r * cols + 1), x + 6, y + 16);
        ctx.fillStyle = r === 1 && c === 2 ? "#c8302b" : "#d9b42a";
        ctx.fillRect(x + w / cols - 22, y + h / rows / 2 - 6, 8, 12);
      }
  });
}

/** The exit sign: green, its running figure, a door. */
function exitTexture() {
  return canvasTexture(192, 96, (ctx, w, h) => {
    ctx.fillStyle = "#1fae4f";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f3fff6";
    ctx.fillRect(18, 16, 40, 64);
    ctx.fillStyle = "#1fae4f";
    ctx.fillRect(24, 22, 28, 58);
    ctx.fillStyle = "#f3fff6";
    ctx.beginPath();
    ctx.arc(92, 26, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#f3fff6";
    ctx.beginPath();
    ctx.moveTo(88, 40);
    ctx.lineTo(80, 62);
    ctx.lineTo(66, 78);
    ctx.moveTo(80, 62);
    ctx.lineTo(98, 78);
    ctx.moveTo(86, 46);
    ctx.lineTo(102, 56);
    ctx.moveTo(86, 46);
    ctx.lineTo(70, 52);
    ctx.stroke();
    ctx.font = `800 24px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("非常口", 150, 44);
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText("EXIT", 150, 72);
  });
}

/** The bar's "DRINK" in neon, on the partition over its end. */
function neonTexture() {
  return canvasTexture(256, 96, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 62px ${FONT}`;
    ctx.shadowColor = "#4fd8ff";
    ctx.shadowBlur = 18;
    ctx.strokeStyle = "#bff3ff";
    ctx.lineWidth = 4;
    ctx.strokeText("DRINK", w / 2, h / 2);
  });
}

/** The fridge under the backbar: cans and bottles behind its glass. */
function fridgeTexture() {
  return canvasTexture(192, 192, (ctx, w, h) => {
    ctx.fillStyle = "#e9f4ff";
    ctx.fillRect(0, 0, w, h);
    const colors = ["#c8302b", "#2f6fd0", "#e8c37a", "#2f8f6a", "#f3efe6", "#d9433a"];
    for (let row = 0; row < 3; row++) {
      ctx.fillStyle = "#b9c4cf";
      ctx.fillRect(0, row * 64 + 58, w, 4);
      for (let k = 0; k < 9; k++) {
        ctx.fillStyle = colors[(k + row * 2) % colors.length];
        ctx.fillRect(6 + k * 20, row * 64 + 18, 15, 40);
      }
    }
    ctx.strokeStyle = "#9aa3ab";
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 0, w, h);
  });
}

/** Inside the vintage shop, through its window: rails of clothes, a mannequin, the sign. */
function shopTexture() {
  return canvasTexture(768, 384, (ctx, w, h) => {
    ctx.fillStyle = "#f1e4cc";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#d9c3a0";
    ctx.fillRect(0, h * 0.82, w, h * 0.18);
    const r = seeded(7);
    const colors = ["#3f5f8a", "#c8572f", "#e8c37a", "#2f2f33", "#8a2f39", "#6b8f6a", "#d9d2c0", "#5a4a8a", "#b8442f"];
    for (const [x0, x1, y] of [
      [20, 300, 120],
      [440, 740, 150],
    ]) {
      ctx.fillStyle = "#6b6f78";
      ctx.fillRect(x0, y, x1 - x0, 5);
      for (let x = x0 + 10; x < x1 - 10; x += 16 + r() * 8) {
        ctx.fillStyle = colors[Math.floor(r() * colors.length)];
        const len = 110 + r() * 90;
        ctx.beginPath();
        ctx.moveTo(x - 9, y + 8);
        ctx.lineTo(x + 9, y + 8);
        ctx.lineTo(x + 12, y + len);
        ctx.lineTo(x - 12, y + len);
        ctx.fill();
      }
    }
    // A mannequin in a jacket, a hat on a shelf, the shop's name.
    ctx.fillStyle = "#e9e2d3";
    ctx.beginPath();
    ctx.arc(375, 90, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4a6f5a";
    ctx.fillRect(345, 112, 60, 120);
    ctx.fillStyle = "#2f3b52";
    ctx.fillRect(352, 232, 46, 90);
    ctx.fillStyle = "#8a5a33";
    ctx.fillRect(560, 40, 120, 6);
    ctx.fillStyle = "#2f2f33";
    ctx.fillRect(590, 22, 50, 18);
    ctx.fillRect(578, 38, 74, 4);
    ctx.fillStyle = "#b8442f";
    ctx.font = `900 40px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("SALE", 120, 60);
  });
}

/** The shop's fascia over its awning. */
function shopSignTexture() {
  return canvasTexture(768, 96, (ctx, w, h) => {
    ctx.fillStyle = "#f1ece0";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#2f5d57";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 54px ${FONT}`;
    ctx.fillText("古着  ROUTE NISHI  VINTAGE", w / 2, h / 2 + 2, w - 30);
  });
}

/** The studio upstairs: its name on the glass, lit inside. */
function studioTexture() {
  return canvasTexture(256, 224, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#3d4f6e");
    g.addColorStop(1, "#1f2a3d");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f3efe6";
    ctx.textAlign = "center";
    ctx.font = `900 34px ${FONT}`;
    ctx.fillText("練習スタジオ", w / 2, 92, w - 20);
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText("STUDIO 2F", w / 2, 132);
    ctx.font = `500 16px ${FONT}`;
    ctx.fillText("1h ¥1,800〜", w / 2, 162);
  });
}

/** The mirror ball's mirrors: a mosaic of greys. */
function mirrorTexture() {
  return canvasTexture(128, 64, (ctx, w, h) => {
    const r = seeded(3);
    for (let y = 0; y < h; y += 4)
      for (let x = 0; x < w; x += 4) {
        const v = 90 + Math.floor(r() * 165);
        ctx.fillStyle = `rgb(${v},${v},${Math.min(255, v + 10)})`;
        ctx.fillRect(x, y, 3, 3);
      }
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
  const materials = useMemo(() => TRUSS_X.map(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), []);
  const geometry = useMemo(() => {
    const g = new THREE.ConeGeometry(0.45, 2.3, 20, 1, true);
    // Its tip at the lamp, opening downward.
    g.translate(0, -1.15, 0);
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
      {TRUSS_X.map((x, i) => (
        <mesh key={x} geometry={geometry} material={materials[i]} position={[x, TRUSS_Y - 0.3, TRUSS_Z + 0.05]} rotation={[-(0.5 - (i % 2) * 0.12), 0, (i - 2) * 0.08]} raycast={noRaycast} userData={{ navIgnore: true }} />
      ))}
    </>
  );
}

/** A soft round dot, for the mirror ball's specks. */
function speckTexture() {
  return canvasTexture(32, 32, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.5, "rgba(255,255,255,0.5)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}

/** The mirror ball, turning slowly, and the specks of light it throws on
 *  the walls and the floor, drifting round and twinkling as it turns. */
function MirrorBall({ map }: { map: THREE.Texture }) {
  const ball = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const r = seeded(17);
    const inX0 = HALL.x0 + WALL + 0.02;
    const inX1 = HALL.x1 - WALL - 0.02;
    const inZ0 = PARTITION.z1 + 0.02;
    const inZ1 = HALL.z1 - WALL - 0.03;
    const position: number[] = [];
    const phase: number[] = [];
    for (let i = 0; i < 220; i++) {
      const surface = Math.floor(r() * 5);
      const x = inX0 + r() * (inX1 - inX0);
      const z = inZ0 + r() * (inZ1 - inZ0);
      const y = FLOOR_Y + 0.3 + r() * (CEILING_Y - FLOOR_Y - 0.5);
      if (surface === 0) position.push(x, FLOOR_Y + 0.02, z);
      else if (surface === 1) position.push(inX0, y, z);
      else if (surface === 2) position.push(x, y, inZ1);
      else if (surface === 3) position.push(inX1, y, z);
      else position.push(x, y, inZ0);
      phase.push(r() * Math.PI * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("phase", new THREE.Float32BufferAttribute(phase, 1));
    return g;
  }, []);
  const speck = useMemo(speckTexture, []);
  const time = useMemo(() => ({ value: 0 }), []);
  const materials = useMemo(() => {
    const specks = new THREE.PointsMaterial({ size: 0.09, map: speck, color: "#fff4e0", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    // Each speck fades in and out on its own beat as the ball turns.
    specks.onBeforeCompile = (shader) => {
      shader.uniforms.time = time;
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "attribute float phase;\nuniform float time;\nvarying float vTwinkle;\nvoid main() {")
        .replace("#include <fog_vertex>", "#include <fog_vertex>\nvTwinkle = 0.25 + 0.75 * max(0.0, sin(time * 1.3 + phase * 3.0));");
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "varying float vTwinkle;\nvoid main() {")
        .replace("#include <premultiplied_alpha_fragment>", "gl_FragColor.a *= vTwinkle;\n#include <premultiplied_alpha_fragment>");
    };
    return { ball: new THREE.MeshBasicMaterial({ map, toneMapped: false }), specks };
  }, [map, speck, time]);
  useEffect(
    () => () => {
      geometry.dispose();
      speck.dispose();
      materials.ball.dispose();
      materials.specks.dispose();
    },
    [geometry, materials, speck]
  );
  useFrame((_, delta) => {
    const step = Math.min(delta, 0.1);
    time.value += step;
    if (ball.current) ball.current.rotation.y += step * 0.35;
  });
  return (
    <>
      <mesh ref={ball} position={MIRROR_BALL} material={materials.ball} raycast={noRaycast} userData={{ navIgnore: true }}>
        <sphereGeometry args={[0.2, 16, 12]} />
      </mesh>
      <points geometry={geometry} material={materials.specks} raycast={noRaycast} frustumCulled={false} userData={{ navIgnore: true }} />
    </>
  );
}

/** A mango box's side: kraft card, a ripe mango, the farm's name. */
function mangoSideTexture() {
  return canvasTexture(256, 192, (ctx, w, h) => {
    ctx.fillStyle = "#c49a64";
    ctx.fillRect(0, 0, w, h);
    const r = seeded(61);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = `rgba(90,60,30,${0.05 + r() * 0.08})`;
      ctx.fillRect(r() * w, r() * h, 1 + r() * 3, 1);
    }
    // The mango: red blushing into yellow, a leaf.
    const g = ctx.createRadialGradient(70, 80, 6, 84, 96, 56);
    g.addColorStop(0, "#ffd34d");
    g.addColorStop(0.6, "#f4902c");
    g.addColorStop(1, "#d8432f");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(84, 100, 46, 56, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4c8a4a";
    ctx.beginPath();
    ctx.ellipse(112, 46, 24, 9, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2b3d2a";
    ctx.textAlign = "left";
    ctx.font = `900 34px ${FONT}`;
    ctx.fillText("MANGO", 140, 86, w - 148);
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText("完熟", 140, 116);
    ctx.font = `600 14px ${FONT}`;
    ctx.fillText("SEISHORE FARM", 140, 142, w - 148);
    ctx.fillStyle = "#b8442f";
    ctx.fillRect(0, h - 14, w, 6);
  });
}

/** The box, upside down in the stage's corner: its sides printed, the
 *  bottom (now on top) taped shut. Nobody inside. Probably. */
function MangoBox() {
  const parts = useMemo(() => {
    const side = mangoSideTexture();
    const printed = new THREE.MeshLambertMaterial({ map: side });
    const card = new THREE.MeshLambertMaterial({ color: "#b98d5a" });
    const tape = new THREE.MeshLambertMaterial({ color: "#d9c8a0" });
    const geometry = new THREE.BoxGeometry(MANGO_BOX.w, MANGO_BOX.h, MANGO_BOX.d);
    return { side, printed, card, tape, geometry, tapeGeometry: new THREE.BoxGeometry(MANGO_BOX.w + 0.004, 0.004, 0.06) };
  }, []);
  useEffect(
    () => () => {
      parts.side.dispose();
      parts.printed.dispose();
      parts.card.dispose();
      parts.tape.dispose();
      parts.geometry.dispose();
      parts.tapeGeometry.dispose();
    },
    [parts]
  );
  // Box faces: +x, −x, +y, −y, +z, −z.
  const materials = [parts.printed, parts.printed, parts.card, parts.card, parts.printed, parts.printed];
  return (
    <group position={[MANGO_BOX.x, STAGE_Y + MANGO_BOX.h / 2, MANGO_BOX.z]} rotation={[0, 0.12, 0]}>
      <mesh geometry={parts.geometry} material={materials} castShadow receiveShadow raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={parts.tapeGeometry} material={parts.tape} position={[0, MANGO_BOX.h / 2 + 0.002, 0]} raycast={noRaycast} userData={{ navIgnore: true }} />
    </group>
  );
}

/** The big round clock on the wall behind the stage, keeping the time where you are. */
function StageClock({ face }: { face: THREE.Material }) {
  const hour = useRef<THREE.Mesh>(null);
  const minute = useRef<THREE.Mesh>(null);
  const second = useRef<THREE.Mesh>(null);
  const hands = useMemo(() => {
    const hand = (w: number, l: number) => new THREE.PlaneGeometry(w, l).translate(0, l / 2 - 0.05, 0);
    return { hour: hand(0.045, CLOCK_R * 0.55), minute: hand(0.03, CLOCK_R * 0.82), second: hand(0.012, CLOCK_R * 0.88) };
  }, []);
  const ink = useMemo(() => ({ black: new THREE.MeshBasicMaterial({ color: "#151517" }), red: new THREE.MeshBasicMaterial({ color: "#c8302b" }), rim: new THREE.MeshLambertMaterial({ color: "#1a1a1c" }) }), []);
  useEffect(
    () => () => {
      Object.values(hands).forEach((g) => g.dispose());
      Object.values(ink).forEach((m) => m.dispose());
    },
    [hands, ink]
  );
  useFrame(() => {
    const now = new Date();
    const s = now.getSeconds() + now.getMilliseconds() / 1000;
    const m = now.getMinutes() + s / 60;
    const h = (now.getHours() % 12) + m / 60;
    // Clockwise as you face it.
    if (hour.current) hour.current.rotation.z = -(h / 12) * Math.PI * 2;
    if (minute.current) minute.current.rotation.z = -(m / 60) * Math.PI * 2;
    if (second.current) second.current.rotation.z = -(Math.floor(s) / 60) * Math.PI * 2;
  });
  return (
    <group position={CLOCK} rotation={[0, Math.PI, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.02]} material={ink.rim} raycast={noRaycast} userData={{ navIgnore: true }}>
        <cylinderGeometry args={[CLOCK_R + 0.04, CLOCK_R + 0.04, 0.07, 40]} />
      </mesh>
      <mesh position={[0, 0, 0.017]} material={face} raycast={noRaycast} userData={{ navIgnore: true }}>
        <circleGeometry args={[CLOCK_R, 40]} />
      </mesh>
      <mesh ref={hour} geometry={hands.hour} material={ink.black} position={[0, 0, 0.022]} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh ref={minute} geometry={hands.minute} material={ink.black} position={[0, 0, 0.026]} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh ref={second} geometry={hands.second} material={ink.red} position={[0, 0, 0.03]} raycast={noRaycast} userData={{ navIgnore: true }} />
    </group>
  );
}

export function LiveHouseScene({ worldState }: { worldState: Record<string, WorldStateValue> }) {
  const area = useRef<THREE.Group>(null);
  useDrawDistance(area, [(HALL.x0 + HALL.x1) / 2, (HALL.z0 + HALL.z1) / 2], 70);
  const geometry = useMemo(() => {
    const hall = buildHall();
    const F = 0.0125;
    return {
      ...hall,
      flyers: tiledQuads(flyerQuads(), [2.0, 1.0]),
      floor: tiledQuads([{ w: HALL.x1 - HALL.x0 - 2 * WALL, h: HALL.z1 - HALL.z0 - 2 * WALL, at: [(HALL.x0 + HALL.x1) / 2, FLOOR_Y + F, (HALL.z0 + HALL.z1) / 2], rot: FACING.up }], [2.4, 2.4]),
      // The building's mosaic: across its upper storey's front, and both its sides.
      mosaic: tiledQuads(
        [
          { w: HALL.x1 - HALL.x0, h: BUILDING.height - BUILDING.storey, at: [(HALL.x0 + HALL.x1) / 2, G + (BUILDING.storey + BUILDING.height) / 2, HALL.z0 - 0.006], rot: FACING.south },
          { w: HALL.z1 - HALL.z0, h: BUILDING.height, at: [HALL.x1 + 0.006, G + BUILDING.height / 2, (HALL.z0 + HALL.z1) / 2], rot: FACING.east },
          { w: HALL.z1 - HALL.z0, h: BUILDING.height, at: [HALL.x0 - 0.006, G + BUILDING.height / 2, (HALL.z0 + HALL.z1) / 2], rot: FACING.west },
        ],
        [0.72, 0.72]
      ),
      // The stage's top: the checker, bolder.
      stageTop: tiledQuads([{ w: STAGE.x1 - STAGE.x0, h: STAGE.z1 - STAGE.z0, at: [(STAGE.x0 + STAGE.x1) / 2, STAGE_Y + 0.0025, (STAGE.z0 + STAGE.z1) / 2], rot: FACING.up }], [2.4, 2.4]),
      // The same small tiles, grey, on the entrance landing.
      landing: tiledQuads([{ w: STAIR.x1 - STAIR.top, h: STAIR_W, at: [(STAIR.top + STAIR.x1) / 2, G + 0.016, STAIR_Z], rot: FACING.up }], [0.5, 0.5]),
      curtain: tiledQuads([{ w: STAGE.x1 - STAGE.x0, h: CEILING_Y - STAGE_Y, at: [(STAGE.x0 + STAGE.x1) / 2, (STAGE_Y + CEILING_Y) / 2, HALL.z1 - WALL - 0.01], rot: FACING.south }], [1.4, CEILING_Y - STAGE_Y]),
    };
  }, []);
  // House lights: a steady wash over the inside (a club is lit the same at
  // noon and at midnight, and a basement has no noon), a little on its walls.
  const materials = useMemo(() => {
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    const house = (map: THREE.Texture | null, strength: number) => new THREE.MeshLambertMaterial({ map, lightMap: white, lightMapIntensity: strength });
    const t = {
      flyers: flyersTexture(),
      floor: floorTexture(),
      curtain: curtainTexture(),
      sign: signTexture(),
      vertical: verticalSignTexture(),
      board: boardTexture(),
      posters: postersTexture(),
      menu: menuTexture(),
      reception: receptionTexture(),
      lockers: lockerTexture(),
      exit: exitTexture(),
      neon: neonTexture(),
      fridge: fridgeTexture(),
      shop: shopTexture(),
      shopSign: shopSignTexture(),
      studio: studioTexture(),
      mirror: mirrorTexture(),
      mosaic: mosaicTexture(),
      stand: standSignTexture(),
      stairNeon: stairNeonTexture(),
      nameNeon: nameNeonTexture(),
      clock: clockFaceTexture(),
    };
    const glow = (map: THREE.Texture, extra: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ map, toneMapped: false, ...extra });
    return {
      textures: t,
      white,
      out: paint(),
      inside: paint({ lightMap: white, lightMapIntensity: 0.75 }),
      lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      flyers: house(t.flyers, 0.8),
      floor: house(t.floor, 0.8),
      curtain: house(t.curtain, 0.9),
      posters: house(t.posters, 0.9),
      lockers: house(t.lockers, 1.2),
      reception: house(t.reception, 1.0),
      board: new THREE.MeshLambertMaterial({ map: t.board, side: THREE.DoubleSide }),
      shopSign: new THREE.MeshLambertMaterial({ map: t.shopSign }),
      sign: glow(t.sign),
      vertical: glow(t.vertical),
      menu: glow(t.menu),
      exit: glow(t.exit),
      neon: glow(t.neon, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      fridge: glow(t.fridge),
      mosaic: new THREE.MeshLambertMaterial({ map: t.mosaic }),
      landing: new THREE.MeshLambertMaterial({ map: t.mosaic, color: "#8d9096", lightMap: white, lightMapIntensity: 0.6 }),
      stand: glow(t.stand),
      stairNeon: glow(t.stairNeon, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      nameNeon: glow(t.nameNeon, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      stageTop: house(t.floor, 1.1),
      clock: house(t.clock, 1.3),
      shop: glow(t.shop),
      studio: glow(t.studio),
      dark: new THREE.MeshLambertMaterial({ color: "#2a3340" }),
      posterCase: glow(t.posters),
      glass: new THREE.MeshPhongMaterial({ color: "#dff4ff", transparent: true, opacity: 0.16, shininess: 100, depthWrite: false }),
    };
  }, []);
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
      const { textures, ...rest } = materials;
      Object.values(textures).forEach((t) => t.dispose());
      Object.values(rest).forEach((m) => m.dispose());
    },
    [geometry, materials]
  );
  // Signs and windows brighter at night; by day a touch dimmer, as lit things look in daylight.
  const glowLevel = useRef(1);
  const lampLevel = useRef(0);
  useFrame(() => {
    const night = lampNeed();
    const level = 0.75 + 0.25 * night;
    if (Math.abs(level - glowLevel.current) < 0.005) return;
    glowLevel.current = level;
    lampLevel.current = 4 * night;
    for (const m of [materials.sign, materials.vertical, materials.shop, materials.studio, materials.posterCase, materials.stand]) m.color.setScalar(level);
  });

  // Trying what's on the stage: a beat, a chord, a riff, a mic check.
  const tryOnStage = (instrument: Instrument | "mic") => {
    track(`livehouse.${instrument}`, instrument === "mic" ? "Checked the mic on Seilter's stage" : `Played the ${instrument} on Seilter's stage`);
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

  const { x0, x1, z0, z1 } = HALL;
  const up = G + BUILDING.storey;
  const doorX = (DOOR[0] + DOOR[1]) / 2;
  const nav = { navIgnore: true };
  const W = SHOP_WINDOW;
  return (
    <group ref={area}>
      <mesh geometry={geometry.out} material={materials.out} castShadow receiveShadow />
      <mesh geometry={geometry.inside} material={materials.inside} receiveShadow />
      <mesh geometry={geometry.lit} material={materials.lit} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.flyers} material={materials.flyers} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.floor} material={materials.floor} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.curtain} material={materials.curtain} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.mosaic} material={materials.mosaic} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.stageTop} material={materials.stageTop} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.landing} material={materials.landing} receiveShadow raycast={noRaycast} userData={nav} />

      {/* Street level: the name over the door, the sign down the corner (both faces). */}
      <mesh position={[doorX - 0.65, G + 2.95, z0 - 0.245]} rotation={[0, Math.PI, 0]} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[2.8, 0.85]} />
        <primitive object={materials.sign} attach="material" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[x1 - 0.32 + s * 0.132, up + 1.85, z0 - 0.38]} rotation={[0, (s * Math.PI) / 2, 0]} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[0.66, 3.2]} />
          <primitive object={materials.vertical} attach="material" />
        </mesh>
      ))}
      {/* The stand sign's two lit faces; the neon down the stair, through the door. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[STAND_SIGN[0] + s * 0.082, G + 0.7, STAND_SIGN[2]]} rotation={[0, (s * Math.PI) / 2, 0]} material={materials.stand} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[0.5, 1.0]} />
        </mesh>
      ))}
      <mesh position={[doorX, G + 2.0, STAIR.z1 - 0.012]} rotation={[0, Math.PI, 0]} material={materials.stairNeon} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.5, 0.47]} />
      </mesh>
      <PooledLight position={[doorX, G + 1.9, STAIR.z1 - 0.4]} color="#ff6fae" intensity={1.5} distance={3.5} />
      {/* The poster case by the door, lit; tonight's bill on its easel. */}
      <mesh position={[-55.2, G + 1.5, z0 - 0.105]} rotation={[0, Math.PI, 0]} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[2.4, 1.4]} />
        <primitive object={materials.posterCase} attach="material" />
      </mesh>
      <mesh position={[-55.2, G + 1.5, z0 - 0.115]} rotation={[0, Math.PI, 0]} material={materials.glass} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[2.4, 1.4]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[BOARD_AT[0], G + 0.52, BOARD_AT[2] + s * 0.155]} rotation={[s * -0.2, s < 0 ? Math.PI : 0, 0]} material={materials.board} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[0.6, 0.8]} />
        </mesh>
      ))}
      {/* The shop: its fascia, the room through its window, the glass. */}
      <mesh position={[(W.x0 + W.x1) / 2, G + 3.08, z0 - 0.02]} rotation={[0, Math.PI, 0]} material={materials.shopSign} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[W.x1 - W.x0 + 0.4, 0.42]} />
      </mesh>
      <mesh position={[(W.x0 + W.x1) / 2, G + 1.65, SHOP_BACK - 0.01]} rotation={[0, Math.PI, 0]} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[W.x1 - W.x0 + 0.6, 3.1]} />
        <primitive object={materials.shop} attach="material" />
      </mesh>
      <mesh position={[(W.x0 + W.x1) / 2, (W.y0 + W.y1) / 2, z0 + 0.05]} rotation={[0, Math.PI, 0]} material={materials.glass} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[W.x1 - W.x0, W.y1 - W.y0]} />
      </mesh>
      {/* Upstairs: the studio's windows lit, the rest dark behind the glass. */}
      {UPPER_WINDOWS.map((x, i) => (
        <mesh key={x} position={[x, up + 1.9, z0 - 0.065]} rotation={[0, Math.PI, 0]} material={i === 1 || i === 2 ? materials.studio : materials.dark} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[1.56, 1.31]} />
        </mesh>
      ))}

      {/* Down below: reception's sign, the lockers, the exit sign, the menu, the neon, the fridge, posters. */}
      <mesh position={[x0 + WALL + 0.01, FLOOR_Y + 1.95, (RECEPTION.z0 + RECEPTION.z1) / 2]} rotation={[0, Math.PI / 2, 0]} material={materials.reception} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.8, 0.5]} />
      </mesh>
      <mesh position={[(LOCKERS.x0 + LOCKERS.x1) / 2, FLOOR_Y + 0.9, LOCKERS.z1 + 0.003]} material={materials.lockers} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[LOCKERS.x1 - LOCKERS.x0, 1.8]} />
      </mesh>
      <mesh position={[-60.6, CEILING_Y - 0.14, PARTITION.z1 - 0.08]} material={materials.exit} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.36, 0.18]} />
      </mesh>
      <mesh position={[x1 - WALL - 0.01, FLOOR_Y + 2.5, (BACKBAR.z0 + BACKBAR.z1) / 2]} rotation={[0, -Math.PI / 2, 0]} material={materials.menu} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[2.0, 0.75]} />
      </mesh>
      <mesh position={[-51.6, FLOOR_Y + 2.45, PARTITION.z1 + 0.01]} material={materials.neon} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.3, 0.48]} />
      </mesh>
      <mesh position={[BACKBAR.x0 - 0.004, FLOOR_Y + 0.46, 84.9]} rotation={[0, -Math.PI / 2, 0]} material={materials.fridge} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.8, 0.8]} />
      </mesh>
      <mesh position={[x0 + WALL + 0.01, FLOOR_Y + 1.7, 81.6]} rotation={[0, Math.PI / 2, 0]} material={materials.posters} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[3.0, 1.0]} />
      </mesh>
      {/* Its name in neon at the stair's foot, over reception; its glow on the walls. */}
      <mesh position={[x0 + WALL + 0.02, FLOOR_Y + 2.62, 79.3]} rotation={[0, Math.PI / 2, 0]} material={materials.nameNeon} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.8, 0.45]} />
      </mesh>
      <PooledLight position={[x0 + 0.8, FLOOR_Y + 2.5, (RECEPTION.z0 + RECEPTION.z1) / 2]} color="#ffb3d9" intensity={1.6} distance={4} />
      <StageClock face={materials.clock} />
      <MangoBox />
      {/* The name over the stage, on its curtain. */}
      <mesh position={[(STAGE.x0 + STAGE.x1) / 2, STAGE_Y + 1.95, z1 - WALL - 0.02]} rotation={[0, Math.PI, 0]} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[2.6, 0.8]} />
        <primitive object={materials.sign} attach="material" />
      </mesh>

      <primitive object={gear.kit} />
      <primitive object={gear.keys} />
      <primitive object={gear.guitar} />
      <primitive object={gear.bass} />
      <Beams />
      <MirrorBall map={materials.textures.mirror} />
      <Spot at={[STAGE_GEAR.kit[0], STAGE_Y + 0.7, STAGE_GEAR.kit[1]]} size={[1.3, 1.2, 1.1]} onClick={() => tryOnStage("kit")} label={["ドラム", "Drums: play a beat"]} />
      <Spot at={[STAGE_GEAR.keys[0], STAGE_Y + 0.9, STAGE_GEAR.keys[1]]} size={[1.1, 0.4, 0.5]} onClick={() => tryOnStage("keys")} label={["キーボード", "Keys: play a chord"]} />
      <Spot at={[STAGE_GEAR.guitar[0], STAGE_Y + 0.9, STAGE_GEAR.guitar[1]]} size={[0.45, 1.1, 0.4]} onClick={() => tryOnStage("electric")} label={["ギター", "Guitar: play a riff"]} />
      <Spot at={[STAGE_GEAR.bass[0], STAGE_Y + 0.95, STAGE_GEAR.bass[1]]} size={[0.45, 1.2, 0.4]} onClick={() => tryOnStage("bass")} label={["ベース", "Bass: play a line"]} />
      <Spot at={[STAGE_GEAR.mics[1][0], STAGE_Y + 1.5, STAGE_GEAR.mics[1][1] - 0.3]} size={[0.4, 0.4, 0.4]} onClick={() => tryOnStage("mic")} label={["マイク", "Mic check"]} />

      {/* Real light where it counts: the bar, the stage's two colours, the
          stair, and the door at night. The rest is the house wash. */}
      <PooledLight position={[-51.6, CEILING_Y - 0.4, 82.6]} color="#ffcf8a" intensity={3} distance={6} />
      <PooledLight position={[-61.2, CEILING_Y - 0.6, 83.6]} color="#ff4fa3" intensity={3.5} distance={6} />
      <PooledLight position={[-57.4, CEILING_Y - 0.6, 83.6]} color="#4fd8ff" intensity={3.5} distance={6} />
      <PooledLight position={[-55.0, G - 1.0, (STAIR.z0 + STAIR.z1) / 2]} color="#eef4ff" intensity={2.5} distance={6} />
      <PooledLight position={[doorX - 0.4, G + 2.3, z0 - 0.7]} color="#fff1d8" intensityRef={lampLevel} distance={7} />
    </group>
  );
}
