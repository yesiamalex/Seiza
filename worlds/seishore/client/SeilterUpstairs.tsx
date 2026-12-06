// Upstairs at Seilter: Seilter Studio, the rehearsal rooms over the live
// house, up the steel stair outside the building's east side.
//
// The stair climbs from the pavement to a landing at the building's door
// (SEILTER STUDIO 2F on a plate over it). Inside, the lobby: the front desk
// with its computer and the booking board, a sofa, rental guitars on the
// wall, a vending machine, a plant. West of it, through a soundproof door
// (練習中 lit over it while it's shut), the rehearsal room: padded walls in
// the house's warm charcoal, carpet, wood diffusers and oxide red bass
// traps; a full kit on its rug, two guitar amps, a bass rig, keys, a guitar
// and a bass on stands, mic stands, PA speakers on poles and a mixer on a
// cart; a sofa, a big mirror, a clock. Real light from the ceiling panels
// (the shared pool's), and soft baked glows under them.
//
// Its layout (floors, walls, doors, a storey of its own) is livehouse.ts's.
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { WorldStateValue } from "../../../src/multiplayer/types";
import { buildKeyboard, buildKit, buildOnDisplay } from "../../../src/addons/band/BandLayer";
import type { Instrument } from "../../../src/addons/band/instruments";
import { PooledLight } from "../../../src/scene/LightPool";
import { MirrorGlass } from "../../../src/scene/Mirror";
import { Builder, canvasTexture, Clickable, FONT, noRaycast, paint, type Vec3 } from "../../../src/scene/kit";
import { G } from "./plan";
import { Spot, useShop } from "./Shops";
import { VendingMachine, type VendingLook } from "./VendingMachine";
import { acousticTexture, carpetTexture, postersTexture, softGlow, SoundDoor, studioSignTexture } from "./LiveHouseScene";
import {
  EAST_DOOR,
  EAST_DOOR_KEY,
  EAST_LEAF_OPEN,
  EAST_LEAF_SHUT,
  eastShut,
  HALL,
  LOBBY2,
  LOBBY_DESK,
  LOBBY_SOFA,
  LOBBY_VENDING,
  OUT_STAIR,
  outStairHeight,
  STUDIO,
  STUDIO_DOOR,
  STUDIO_DOOR_HEIGHT,
  STUDIO_DOOR_KEY,
  STUDIO_KIT,
  STUDIO_LEAF_OPEN,
  STUDIO_LEAF_SHUT,
  STUDIO_SOFA,
  STUDIO_WALLS,
  studioShut,
  UP_CEILING,
  UP_Y,
  WALL,
} from "./livehouse";

const CHARCOAL = "#2b2725";
const OXIDE = "#6e2f25";
const WOOD = "#6a5240";
const STEEL = "#4a4d52";
const LOBBY_WALL = "#e6ddd0";
/** The lobby's vending machine: the house brand's, in its colours. */
const LOBBY_VENDING_LOOK: VendingLook = { body: "#1d2433", accent: "#e8c37a", brand: "SEIZA COFFEE", seed: 113 };

/** The studio's mirror draws only for an eye in the studio. */
const inStudio = (eye: THREE.Vector3) => eye.y > UP_Y && eye.x > STUDIO.x0 && eye.x < STUDIO.x1 + 0.5 && eye.z > STUDIO.z0 && eye.z < STUDIO.z1;
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

type Quad = { w: number; h: number; at: Vec3; rot: Vec3 };
const NORTH: Vec3 = [0, 0, 0];
const SOUTH: Vec3 = [0, Math.PI, 0];
const EAST: Vec3 = [0, Math.PI / 2, 0];
const WEST: Vec3 = [0, -Math.PI / 2, 0];
const UP: Vec3 = [-Math.PI / 2, 0, 0];
function quads(list: Quad[], tile: number) {
  const parts = list.map(({ w, h, at, rot }) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * w) / tile, (uv.getY(k) * h) / tile);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    g.translate(...at);
    return g;
  });
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

/** Everything that doesn't move: the rooms (lit by their own wash), the lit panels, the stair outside. */
function buildUpstairs() {
  const room = new Builder();
  const lit = new Builder();
  const out = new Builder();
  const S = STUDIO;
  const L = LOBBY2;
  const SW = STUDIO_WALLS;
  const wallH = UP_CEILING - UP_Y;
  const wy = (UP_Y + UP_CEILING) / 2;

  // --- the rooms' shell ----------------------------------------------------------------------------
  room.box([S.x1 - S.x0, 0.05, S.z1 - S.z0], [(S.x0 + S.x1) / 2, UP_Y - 0.025, (S.z0 + S.z1) / 2], "#2b2a28");
  room.box([L.x1 - L.x0, 0.05, L.z1 - L.z0], [(L.x0 + L.x1) / 2, UP_Y - 0.025, (L.z0 + L.z1) / 2], "#7a5a3e");
  room.box([S.x1 - S.x0 + 0.4, 0.05, S.z1 - S.z0 + 0.4], [(S.x0 + S.x1) / 2, UP_CEILING + 0.025, (S.z0 + S.z1) / 2], "#1f1c1b");
  room.box([L.x1 - L.x0 + 0.2, 0.05, L.z1 - L.z0 + 0.4], [(L.x0 + L.x1) / 2, UP_CEILING + 0.025, (L.z0 + L.z1) / 2], "#efe8da");
  for (const b of [SW.south, SW.north, SW.west]) room.box([b.x1 - b.x0, wallH, b.z1 - b.z0], [(b.x0 + b.x1) / 2, wy, (b.z0 + b.z1) / 2], CHARCOAL);
  const bx = (SW.between.x0 + SW.between.x1) / 2;
  const bw = SW.between.x1 - SW.between.x0;
  for (const [a, c] of [
    [SW.between.z0, STUDIO_DOOR[0]],
    [STUDIO_DOOR[1], SW.between.z1],
  ])
    room.box([bw, wallH, c - a], [bx, wy, (a + c) / 2], CHARCOAL);
  room.box([bw, wallH - STUDIO_DOOR_HEIGHT, STUDIO_DOOR[1] - STUDIO_DOOR[0]], [bx, (UP_Y + STUDIO_DOOR_HEIGHT + UP_CEILING) / 2, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2], CHARCOAL);
  for (const z of STUDIO_DOOR) room.box([bw + 0.04, STUDIO_DOOR_HEIGHT + 0.02, 0.06], [bx, UP_Y + (STUDIO_DOOR_HEIGHT + 0.02) / 2, z], "#3c4046");
  room.box([bw + 0.04, 0.06, STUDIO_DOOR[1] - STUDIO_DOOR[0] - 0.06], [bx, UP_Y + STUDIO_DOOR_HEIGHT + 0.03, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2], "#3c4046");
  // The lobby's walls: pale plaster panels on the building's walls, a wood rail at hand height.
  const lob = (w: number, at: Vec3, rot: "x" | "z") => room.box(rot === "x" ? [w, wallH, 0.01] : [0.01, wallH, w], at, LOBBY_WALL);
  lob(L.x1 - L.x0, [(L.x0 + L.x1) / 2, wy, L.z0 + 0.005], "x");
  lob(L.x1 - L.x0, [(L.x0 + L.x1) / 2, wy, L.z1 - 0.005], "x");
  for (const [a, c] of [
    [L.z0, EAST_DOOR[0]],
    [EAST_DOOR[1], L.z1],
  ])
    lob(c - a, [L.x1 - 0.005, wy, (a + c) / 2], "z");
  for (const [a, c] of [
    [L.z0, STUDIO_DOOR[0]],
    [STUDIO_DOOR[1], L.z1],
  ])
    lob(c - a, [L.x0 + 0.005, wy, (a + c) / 2], "z");
  for (const [w, at, along] of [
    [L.x1 - L.x0, [(L.x0 + L.x1) / 2, UP_Y + 0.95, L.z0 + 0.02], "x"],
    [L.x1 - L.x0, [(L.x0 + L.x1) / 2, UP_Y + 0.95, L.z1 - 0.02], "x"],
  ] as [number, Vec3, "x" | "z"][])
    room.box(along === "x" ? [w, 0.05, 0.03] : [0.03, 0.05, w], at, WOOD);

  // --- the rehearsal room ---------------------------------------------------------------------------
  // Bass traps in its corners, wood diffusers on the wall behind the kit, a red rug under the kit.
  for (const [x, z] of [
    [S.x0 + 0.13, S.z0 + 0.13],
    [S.x0 + 0.13, S.z1 - 0.13],
    [S.x1 - 0.13, S.z0 + 0.13],
    [S.x1 - 0.13, S.z1 - 0.13],
  ])
    room.box([0.24, wallH - 0.2, 0.24], [x, wy - 0.1, z], OXIDE, [0, Math.PI / 4, 0]);
  for (let k = 0; k < 9; k++) room.box([0.06, 0.6 + (k % 3) * 0.12, 0.09], [S.x0 + 0.04, UP_Y + 1.9, STUDIO_KIT[1] - 0.6 + k * 0.15], k % 2 ? "#8a6a4a" : WOOD);
  room.box([1.9, 0.012, 1.7], [STUDIO_KIT[0] + 0.55, UP_Y + 0.006, STUDIO_KIT[1]], OXIDE);
  // The amps: a guitar half stack (head on its cab) in the south-west corner, a combo in the north-west, the bass rig on the north wall.
  const amp = (x: number, z: number, w: number, h: number, d: number, y0: number, grille: string, face: "x" | "-z") => {
    room.box(face === "x" ? [d, h, w] : [w, h, d], [x, y0 + h / 2, z], "#1b1a19");
    if (face === "x") room.box([0.01, h - 0.08, w - 0.06], [x + d / 2 + 0.005, y0 + h / 2, z], grille);
    else room.box([w - 0.06, h - 0.08, 0.01], [x, y0 + h / 2, z - d / 2 - 0.005], grille);
  };
  amp(S.x0 + 0.22, 83.0, 0.75, 0.75, 0.36, UP_Y, "#3a342c", "x");
  amp(S.x0 + 0.22, 83.0, 0.72, 0.26, 0.3, UP_Y + 0.75, "#1d1d1f", "x");
  for (let k = 0; k < 6; k++) lit.box([0.005, 0.02, 0.02], [S.x0 + 0.375, UP_Y + 0.9, 82.75 + k * 0.1], k % 2 ? "#ffb02e" : "#e8e2d2");
  amp(S.x0 + 0.2, 87.0, 0.6, 0.5, 0.3, UP_Y, "#4a4036", "x");
  room.box([0.012, 0.05, 0.56], [S.x0 + 0.355, UP_Y + 0.46, 87.0], "#c9a227");
  amp(-58.0, S.z1 - 0.25, 0.6, 0.9, 0.45, UP_Y, "#3a342c", "-z");
  room.box([0.55, 0.16, 0.36], [-58.0, UP_Y + 0.98, S.z1 - 0.25], "#1b1a19");
  // The keys' stand (the keys themselves are a model: see the meshes).
  for (const s of [-1, 1]) room.bar([-57.0 + s * 0.35, UP_Y, S.z0 + 0.3], [-57.0 - s * 0.35, UP_Y + 0.72, S.z0 + 0.3], 0.015, STEEL);
  // Mic stands round the room, their booms toward the kit.
  for (const [x, z] of [
    [-57.4, 85.0],
    [-58.3, 83.9],
    [-58.3, 86.1],
  ]) {
    room.cylinder(0.14, 0.14, 0.02, [x, UP_Y + 0.01, z], STEEL, undefined, 12);
    room.bar([x, UP_Y, z], [x, UP_Y + 1.4, z], 0.012, STEEL);
    room.bar([x, UP_Y + 1.4, z], [x - 0.25, UP_Y + 1.52, z], 0.01, STEEL);
    room.cylinder(0.024, 0.02, 0.12, [x - 0.29, UP_Y + 1.54, z], "#1d1f22", [0, 0, 1.0], 8);
  }
  // PA speakers on poles in the east corners, the mixer on its cart.
  for (const z of [S.z0 + 0.4, S.z1 - 0.4]) {
    room.cylinder(0.2, 0.2, 0.02, [S.x1 - 0.4, UP_Y + 0.01, z], STEEL, undefined, 12);
    room.bar([S.x1 - 0.4, UP_Y, z], [S.x1 - 0.4, UP_Y + 1.5, z], 0.018, STEEL);
    room.box([0.36, 0.55, 0.32], [S.x1 - 0.4, UP_Y + 1.78, z], "#141416", [0, Math.PI / 2 - 0.3 * Math.sign(z - (S.z0 + S.z1) / 2), 0]);
  }
  room.box([0.6, 0.05, 0.7], [-54.4, UP_Y + 0.75, 83.1], "#2a2c30");
  for (const s of [-1, 1]) room.box([0.04, 0.73, 0.6], [-54.4 + s * 0.27, UP_Y + 0.37, 83.1], STEEL);
  room.box([0.5, 0.06, 0.6], [-54.4, UP_Y + 0.81, 83.1], "#3a3d42", [0, 0, 0.1]);
  for (let k = 0; k < 8; k++) lit.box([0.006, 0.012, 0.02], [-54.4 + 0.1, UP_Y + 0.85, 82.85 + k * 0.07], k % 3 ? "#7cff9e" : "#ff6b5a");
  // The sofa on the north wall, its cushions; a low table with water before it.
  const so = STUDIO_SOFA;
  room.box([so.x1 - so.x0, 0.42, so.z1 - so.z0], [(so.x0 + so.x1) / 2, UP_Y + 0.21, (so.z0 + so.z1) / 2], "#3a3a44");
  room.box([so.x1 - so.x0, 0.45, 0.2], [(so.x0 + so.x1) / 2, UP_Y + 0.64, so.z1 - 0.1], "#3a3a44");
  for (let k = 0; k < 3; k++) room.box([0.6, 0.08, 0.45], [so.x0 + 0.37 + k * 0.63, UP_Y + 0.46, (so.z0 + so.z1) / 2 - 0.05], "#4a4a56");
  room.box([0.7, 0.04, 0.4], [(so.x0 + so.x1) / 2, UP_Y + 0.38, so.z0 - 0.4], WOOD);
  for (const [dx, dz] of [
    [-0.3, -0.15],
    [0.3, -0.15],
    [-0.3, 0.15],
    [0.3, 0.15],
  ])
    room.box([0.04, 0.36, 0.04], [(so.x0 + so.x1) / 2 + dx, UP_Y + 0.18, so.z0 - 0.4 + dz], "#2e2622");
  for (let k = 0; k < 3; k++) room.cylinder(0.03, 0.03, 0.2, [(so.x0 + so.x1) / 2 - 0.15 + k * 0.12, UP_Y + 0.5, so.z0 - 0.4], "#cfe6f2", undefined, 8);
  // The mirror's frame on the south wall (its glass: see the meshes); the clock over the door.
  room.box([2.0, 1.9, 0.04], [-55.4, UP_Y + 1.35, S.z0 + 0.02], WOOD);
  room.cylinder(0.24, 0.24, 0.05, [S.x1 - 0.03, UP_Y + 2.55, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2], "#1d1d1f", [0, 0, Math.PI / 2], 24);
  room.cylinder(0.21, 0.21, 0.01, [S.x1 - 0.06, UP_Y + 2.55, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2], "#f2efe6", [0, 0, Math.PI / 2], 24);
  room.box([0.012, 0.13, 0.015], [S.x1 - 0.07, UP_Y + 2.6, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2], "#1d1d1f");
  room.box([0.012, 0.015, 0.16], [S.x1 - 0.07, UP_Y + 2.55, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2 + 0.06], "#1d1d1f");
  // The leads across the carpet.
  for (const [a, b] of [
    [[S.x0 + 0.4, 83.0], [-57.6, 84.7]],
    [[S.x0 + 0.35, 87.0], [-58.2, 86.3]],
    [[-58.0, S.z1 - 0.5], [-57.4, 85.3]],
    [[-54.4, 83.4], [-57.4, 85.0]],
  ] as [number, number][][])
    room.bar([a[0], UP_Y + 0.008, a[1]], [b[0], UP_Y + 0.008, b[1]], 0.008, "#141416");
  // The light panels, lit.
  for (const x of [-59.2, -56.4]) {
    room.box([1.2, 0.04, 1.2], [x, UP_CEILING - 0.02, (S.z0 + S.z1) / 2], "#3c4046");
    lit.box([1.1, 0.01, 1.1], [x, UP_CEILING - 0.045, (S.z0 + S.z1) / 2], "#fff4de");
  }

  // --- the lobby ---------------------------------------------------------------------------------
  // The front desk: its top, its front panel, the computer (its screen lit), a bell, the booking binder.
  const D = LOBBY_DESK;
  const dz = (D.z0 + D.z1) / 2;
  room.box([D.x1 - D.x0, 1.0, D.z1 - D.z0], [(D.x0 + D.x1) / 2, UP_Y + 0.5, dz], "#2e2622");
  room.box([D.x1 - D.x0 + 0.06, 0.04, D.z1 - D.z0 + 0.08], [(D.x0 + D.x1) / 2, UP_Y + 1.02, dz - 0.02], WOOD);
  room.box([0.42, 0.28, 0.03], [D.x0 + 0.45, UP_Y + 1.25, dz + 0.1], "#1a1c1f");
  lit.box([0.38, 0.24, 0.004], [D.x0 + 0.45, UP_Y + 1.25, dz + 0.083], "#8fb4e0");
  room.bar([D.x0 + 0.45, UP_Y + 1.04, dz + 0.11], [D.x0 + 0.45, UP_Y + 1.12, dz + 0.11], 0.015, "#2a2c30");
  room.box([0.36, 0.015, 0.12], [D.x0 + 0.45, UP_Y + 1.045, dz - 0.08], "#2a2c30");
  room.cylinder(0.04, 0.05, 0.04, [D.x1 - 0.2, UP_Y + 1.06, dz - 0.1], "#c9a227", undefined, 12);
  room.box([0.28, 0.04, 0.22], [D.x1 - 0.55, UP_Y + 1.06, dz - 0.05], "#2f5d57");
  // The sofa on the south wall; a plant in the corner by the door.
  const ls = LOBBY_SOFA;
  room.box([ls.x1 - ls.x0, 0.42, ls.z1 - ls.z0], [(ls.x0 + ls.x1) / 2, UP_Y + 0.21, (ls.z0 + ls.z1) / 2], "#8a2f39");
  room.box([ls.x1 - ls.x0, 0.45, 0.2], [(ls.x0 + ls.x1) / 2, UP_Y + 0.64, ls.z0 + 0.1], "#8a2f39");
  for (const x of [ls.x0 + 0.05, ls.x1 - 0.05]) room.box([0.1, 0.58, ls.z1 - ls.z0], [x, UP_Y + 0.29, (ls.z0 + ls.z1) / 2], "#6e2430");
  room.cylinder(0.18, 0.14, 0.4, [L.x1 - 0.3, UP_Y + 0.2, L.z0 + 0.35], "#b08a5a", undefined, 12);
  const r = seeded(7);
  for (let k = 0; k < 7; k++) {
    const leaf = new THREE.DodecahedronGeometry(0.16 + r() * 0.06, 0);
    leaf.translate(L.x1 - 0.3 + (r() - 0.5) * 0.3, UP_Y + 0.6 + r() * 0.6, L.z0 + 0.35 + (r() - 0.5) * 0.3);
    room.raw(leaf, r() < 0.5 ? "#3f6b3a" : "#557f45");
  }
  // The light panel; the lobby's posters are a mesh.
  room.box([1.0, 0.04, 1.0], [(L.x0 + L.x1) / 2, UP_CEILING - 0.02, (L.z0 + L.z1) / 2], "#c9ccd0");
  lit.box([0.92, 0.01, 0.92], [(L.x0 + L.x1) / 2, UP_CEILING - 0.045, (L.z0 + L.z1) / 2], "#fff1d6");

  // --- the stair outside, up the building's east side -------------------------------------------
  const O = OUT_STAIR;
  const ox = (O.x0 + O.x1) / 2;
  const rise = (UP_Y - G) / O.steps;
  const run = (O.z1 - O.z0) / O.steps;
  for (let k = 0; k < O.steps; k++) {
    const y = G + (k + 1) * rise;
    out.box([O.x1 - O.x0, 0.04, run + 0.02], [ox, y - 0.02, O.z0 + (k + 0.5) * run], "#5a5d62");
    out.box([O.x1 - O.x0 - 0.04, 0.012, 0.04], [ox, y + 0.006, O.z0 + (k + 1) * run - 0.03], "#d9b42a");
  }
  const len = Math.hypot(O.z1 - O.z0, UP_Y - G);
  const pitch = Math.atan2(UP_Y - G, O.z1 - O.z0);
  for (const x of [O.x0 + 0.02, O.x1 - 0.02]) out.box([0.03, 0.22, len], [x, (G + UP_Y) / 2 - 0.12, (O.z0 + O.z1) / 2], "#2e3034", [-pitch, 0, 0]);
  // The landing, its slab on two posts; the stair's post at its middle.
  out.box([O.x1 - HALL.x1, 0.12, O.landingZ1 - O.z1], [(HALL.x1 + O.x1) / 2, UP_Y - 0.06, (O.z1 + O.landingZ1) / 2], "#5a5d62");
  for (const z of [O.z1 + 0.1, O.landingZ1 - 0.1]) out.box([0.08, UP_Y - 0.12 - G, 0.08], [O.x1 - 0.08, (G + UP_Y - 0.12) / 2, z], "#2e3034");
  out.box([0.08, (UP_Y - G) / 2 - 0.3, 0.08], [O.x1 - 0.08, G + ((UP_Y - G) / 2 - 0.3) / 2, (O.z0 + O.z1) / 2], "#2e3034");
  // The rail: up the stair's outer side, along the landing and round its end.
  const RAIL = "#2c2e32";
  const railY = (z: number) => outStairHeight(z) + 0.95;
  out.bar([O.x1 + 0.02, railY(O.z0), O.z0], [O.x1 + 0.02, railY(O.z1), O.z1], 0.022, RAIL);
  out.bar([O.x1 + 0.02, UP_Y + 0.95, O.z1], [O.x1 + 0.02, UP_Y + 0.95, O.landingZ1], 0.022, RAIL);
  out.bar([O.x1 + 0.02, UP_Y + 0.95, O.landingZ1], [HALL.x1, UP_Y + 0.95, O.landingZ1], 0.022, RAIL);
  for (let z = O.z0 + 0.05; z < O.landingZ1; z += 0.12) {
    const top = z < O.z1 ? railY(z) : UP_Y + 0.95;
    const foot = z < O.z1 ? outStairHeight(z) : UP_Y;
    out.box([0.016, top - foot, 0.016], [O.x1 + 0.02, (top + foot) / 2, z], RAIL);
  }
  for (let x = HALL.x1 + 0.1; x < O.x1; x += 0.12) out.box([0.016, 0.95, 0.016], [x, UP_Y + 0.475, O.landingZ1], RAIL);
  // The door's frame on the outside, a little canopy over it, its light.
  for (const z of EAST_DOOR) out.box([0.06, 2.15, 0.08], [HALL.x1 + 0.03, UP_Y + 1.07, z], "#3c4046");
  out.box([0.06, 0.08, EAST_DOOR[1] - EAST_DOOR[0] + 0.08], [HALL.x1 + 0.03, UP_Y + 2.15, (EAST_DOOR[0] + EAST_DOOR[1]) / 2], "#3c4046");
  out.box([0.7, 0.04, 1.5], [HALL.x1 + 0.35, UP_Y + 2.55, (EAST_DOOR[0] + EAST_DOOR[1]) / 2], "#3c4046", [0, 0, -0.12]);
  lit.box([0.06, 0.04, 0.2], [HALL.x1 + 0.12, UP_Y + 2.42, (EAST_DOOR[0] + EAST_DOOR[1]) / 2], "#fff1d2");

  return { room: room.build(), lit: lit.build(), out: out.build() };
}

/** The booking board behind the front desk: this week's slots, band names in marker. */
function bookingTexture() {
  return canvasTexture(384, 256, (ctx, w, h) => {
    ctx.fillStyle = "#f4f6f7";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1d3a8a";
    ctx.font = `800 24px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText("STUDIO A  予約 / BOOKING", 14, 32);
    const days = ["月", "火", "水", "木", "金", "土", "日"];
    const bands = ["星束バンド", "Tide Pool", "Kite & Gull", "", "Night Crossing", "星束バンド", ""];
    ctx.font = `700 16px ${FONT}`;
    days.forEach((d, i) => {
      const y = 62 + i * 27;
      ctx.fillStyle = "#3a3d42";
      ctx.fillText(d, 14, y);
      ctx.strokeStyle = "#c9ccd0";
      ctx.beginPath();
      ctx.moveTo(40, y + 6);
      ctx.lineTo(w - 14, y + 6);
      ctx.stroke();
      if (bands[i]) {
        ctx.fillStyle = i % 2 ? "#c8302b" : "#2f5d57";
        ctx.fillText(`18:00–21:00  ${bands[i]}`, 50, y);
      }
    });
  });
}

/** SEILTER STUDIO 2F: the plate over the door outside, and at the stair's foot. */
function studioPlateTexture() {
  return canvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = "#141417";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e8c37a";
    ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = "#f2efe6";
    ctx.textAlign = "center";
    ctx.font = `900 30px ${FONT}`;
    ctx.fillText("SEILTER STUDIO", w / 2, 44);
    ctx.fillStyle = "#e8c37a";
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText("リハーサルスタジオ 2F", w / 2, 76);
  });
}

export function SeilterUpstairs({ worldState, setWorldState, onTry }: { worldState: Record<string, WorldStateValue>; setWorldState?: (key: string, value: WorldStateValue) => void; onTry: (instrument: Instrument | "mic") => void }) {
  const practice = studioShut(worldState);
  const outShut = eastShut(worldState);
  const shop = useShop();
  // The doors' say over walking (their view walls are the live house's: liveHouseViewWalls).
  useEffect(() => {
    STUDIO_LEAF_OPEN.disabled = practice;
    STUDIO_LEAF_SHUT.disabled = !practice;
    EAST_LEAF_OPEN.disabled = outShut;
    EAST_LEAF_SHUT.disabled = !outShut;
  }, [practice, outShut]);

  const geometry = useMemo(() => {
    const S = STUDIO;
    const o = 0.008;
    const wallH = UP_CEILING - UP_Y;
    const wy = (UP_Y + UP_CEILING) / 2;
    const dh = UP_CEILING - UP_Y - STUDIO_DOOR_HEIGHT;
    return {
      ...buildUpstairs(),
      // The rehearsal room's padding (round its door) and carpet.
      padded: quads(
        [
          { w: S.x1 - S.x0, h: wallH, at: [(S.x0 + S.x1) / 2, wy, S.z0 + o], rot: NORTH },
          { w: S.x1 - S.x0, h: wallH, at: [(S.x0 + S.x1) / 2, wy, S.z1 - o], rot: SOUTH },
          { w: S.z1 - S.z0, h: wallH, at: [S.x0 + o, wy, (S.z0 + S.z1) / 2], rot: EAST },
          { w: STUDIO_DOOR[0] - S.z0, h: wallH, at: [S.x1 - o, wy, (S.z0 + STUDIO_DOOR[0]) / 2], rot: WEST },
          { w: S.z1 - STUDIO_DOOR[1], h: wallH, at: [S.x1 - o, wy, (STUDIO_DOOR[1] + S.z1) / 2], rot: WEST },
          { w: STUDIO_DOOR[1] - STUDIO_DOOR[0], h: dh, at: [S.x1 - o, UP_CEILING - dh / 2, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2], rot: WEST },
        ],
        0.6
      ),
      carpet: quads([{ w: S.x1 - S.x0, h: S.z1 - S.z0, at: [(S.x0 + S.x1) / 2, UP_Y + 0.003, (S.z0 + S.z1) / 2], rot: UP }], 1.0),
    };
  }, []);
  const materials = useMemo(() => {
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    const textures = { acoustic: acousticTexture(), carpet: carpetTexture(), sign: studioSignTexture(), booking: bookingTexture(), plate: studioPlateTexture(), posters: postersTexture() };
    const flat = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };
    return {
      white,
      textures,
      room: paint({ lightMap: white, lightMapIntensity: 0.95 }),
      lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      out: paint(),
      padded: new THREE.MeshLambertMaterial({ map: textures.acoustic, lightMap: white, lightMapIntensity: 0.95, ...flat }),
      carpet: new THREE.MeshLambertMaterial({ map: textures.carpet, lightMap: white, lightMapIntensity: 0.9, ...flat }),
      sign: new THREE.MeshBasicMaterial({ map: textures.sign, toneMapped: false, ...flat }),
      booking: new THREE.MeshLambertMaterial({ map: textures.booking, lightMap: white, lightMapIntensity: 1.0, ...flat }),
      posters: new THREE.MeshLambertMaterial({ map: textures.posters, lightMap: white, lightMapIntensity: 1.0, ...flat }),
      plate: new THREE.MeshBasicMaterial({ map: textures.plate, toneMapped: false, ...flat }),
      glow: new THREE.MeshBasicMaterial({ map: softGlow(), color: "#fff1d6", transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...flat }),
    };
  }, []);
  useEffect(
    () => () => {
      for (const g of Object.values(geometry)) g.dispose();
      const { white, textures, ...rest } = materials;
      white.dispose();
      for (const t of Object.values(textures)) t.dispose();
      for (const m of Object.values(rest)) m.dispose();
    },
    [geometry, materials]
  );
  // The practice sign: lit while the door's shut.
  useFrame(() => materials.sign.color.setScalar(practice ? 1 : 0.15));

  const gear = useMemo(() => {
    const kit = buildKit();
    kit.position.set(STUDIO_KIT[0], UP_Y, STUDIO_KIT[1]);
    kit.rotation.y = -Math.PI / 2;
    const keys = buildKeyboard();
    keys.position.set(-57.0, UP_Y, STUDIO.z0 + 0.3);
    const guitar = buildOnDisplay("electric", "stand");
    guitar.position.set(STUDIO.x0 + 0.6, UP_Y, 82.4);
    guitar.rotation.y = Math.PI / 2;
    const bass = buildOnDisplay("bass", "stand");
    bass.position.set(STUDIO.x0 + 0.6, UP_Y, 87.6);
    bass.rotation.y = Math.PI / 2;
    const rentals = [buildOnDisplay("electric", "wall"), buildOnDisplay("guitar", "wall")];
    rentals.forEach((g, i) => {
      g.position.set(LOBBY2.x0 + 0.02, UP_Y + 1.4, i ? 86.7 : 83.2);
      g.rotation.y = Math.PI / 2;
    });
    const all = [kit, keys, guitar, bass, ...rentals];
    for (const g of all) g.traverse((o) => (o.userData.navIgnore = true));
    return all;
  }, []);

  const nav = { navIgnore: true };
  const S = STUDIO;
  const L = LOBBY2;
  const doorMid = (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2;
  const eastMid = (EAST_DOOR[0] + EAST_DOOR[1]) / 2;
  return (
    <group>
      <mesh geometry={geometry.room} material={materials.room} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.lit} material={materials.lit} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.out} material={materials.out} castShadow receiveShadow />
      <mesh geometry={geometry.padded} material={materials.padded} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.carpet} material={materials.carpet} receiveShadow raycast={noRaycast} userData={nav} />
      {gear.map((g, i) => (
        <primitive key={i} object={g} />
      ))}
      {/* Try what's there, as on the stage. */}
      <Spot at={[STUDIO_KIT[0] + 0.45, UP_Y + 0.7, STUDIO_KIT[1]]} size={[1.2, 1.2, 1.3]} onClick={() => onTry("kit")} label={["ドラム", "Drums: play a beat"]} />
      <Spot at={[-57.0, UP_Y + 0.9, S.z0 + 0.35]} size={[1.1, 0.4, 0.5]} onClick={() => onTry("keys")} label={["キーボード", "Keys: play a chord"]} />
      <Spot at={[S.x0 + 0.6, UP_Y + 0.75, 82.4]} size={[0.45, 1.1, 0.4]} onClick={() => onTry("electric")} label={["ギター", "Guitar: play a riff"]} />
      <Spot at={[S.x0 + 0.6, UP_Y + 0.8, 87.6]} size={[0.45, 1.2, 0.4]} onClick={() => onTry("bass")} label={["ベース", "Bass: play a line"]} />
      <Spot at={[-57.65, UP_Y + 1.5, 85.0]} size={[0.4, 0.4, 0.4]} onClick={() => onTry("mic")} label={["マイク", "Mic check"]} />
      {/* The doors: the rehearsal room's (soundproof), the stair's. */}
      <SoundDoor hinge={[(STUDIO_WALLS.between.x0 + STUDIO_WALLS.between.x1) / 2, UP_Y, STUDIO_DOOR[0]]} width={STUDIO_DOOR[1] - STUDIO_DOOR[0]} height={STUDIO_DOOR_HEIGHT} turn={-Math.PI / 2} swing={1} shut={practice} stickers={71} onToggle={() => setWorldState?.(STUDIO_DOOR_KEY, practice ? "open" : "shut")} />
      <SoundDoor hinge={[HALL.x1 - WALL / 2, UP_Y, EAST_DOOR[0]]} width={EAST_DOOR[1] - EAST_DOOR[0]} height={2.1} turn={-Math.PI / 2} swing={-1} shut={outShut} stickers={83} onToggle={() => setWorldState?.(EAST_DOOR_KEY, outShut ? "open" : "shut")} />
      <mesh position={[STUDIO_WALLS.between.x1 + 0.012, UP_Y + 2.38, doorMid]} rotation={[0, Math.PI / 2, 0]} material={materials.sign} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.62, 0.22]} />
      </mesh>
      <mesh position={[HALL.x1 + 0.065, UP_Y + 2.32, eastMid]} rotation={[0, Math.PI / 2, 0]} material={materials.plate} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.8, 0.3]} />
      </mesh>
      <mesh position={[HALL.x1 + 0.012, G + 1.7, OUT_STAIR.z0 + 0.35]} rotation={[0, Math.PI / 2, 0]} material={materials.plate} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.6, 0.225]} />
      </mesh>
      {/* Gig posters along the lobby's east wall, between the corner and the door. */}
      <mesh position={[L.x1 - 0.018, UP_Y + 1.6, (L.z0 + EAST_DOOR[0]) / 2]} rotation={[0, -Math.PI / 2, 0]} material={materials.posters} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[EAST_DOOR[0] - L.z0 - 0.3, (EAST_DOOR[0] - L.z0 - 0.3) / 3]} />
      </mesh>
      {/* The booking board behind the desk; the rehearsal room's mirror. */}
      <mesh position={[(LOBBY_DESK.x0 + LOBBY_DESK.x1) / 2, UP_Y + 1.7, L.z1 - 0.015]} rotation={[0, Math.PI, 0]} material={materials.booking} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.2, 0.8]} />
      </mesh>
      <group position={[-55.4, UP_Y + 1.35, S.z0 + 0.042]}>
        <MirrorGlass width={1.9} height={1.8} active={inStudio} reach={7} far={10} resolution={640} />
      </group>
      {/* The lobby's vending machine: a drink, as the street's. */}
      <Clickable onClick={() => shop("vending")}>
        <VendingMachine at={[(LOBBY_VENDING.x0 + LOBBY_VENDING.x1) / 2, UP_Y, (LOBBY_VENDING.z0 + LOBBY_VENDING.z1) / 2]} rotationY={Math.PI / 2} size={[LOBBY_VENDING.z1 - LOBBY_VENDING.z0, 1.84, LOBBY_VENDING.x1 - LOBBY_VENDING.x0]} look={LOBBY_VENDING_LOOK} light={false} />
      </Clickable>
      {/* Light: real from the ceiling panels (the shared pool), soft baked rounds under them. */}
      <PooledLight position={[-59.2, UP_CEILING - 0.3, (S.z0 + S.z1) / 2]} color="#fff1dc" intensity={3} distance={7} />
      <PooledLight position={[-56.4, UP_CEILING - 0.3, (S.z0 + S.z1) / 2]} color="#fff1dc" intensity={3} distance={7} />
      <PooledLight position={[(L.x0 + L.x1) / 2, UP_CEILING - 0.3, (L.z0 + L.z1) / 2]} color="#fff4e4" intensity={2.5} distance={6} />
      {[
        [-59.2, (S.z0 + S.z1) / 2, 3.4],
        [-56.4, (S.z0 + S.z1) / 2, 3.4],
        [(L.x0 + L.x1) / 2, (L.z0 + L.z1) / 2, 3.0],
      ].map(([x, z, size], i) => (
        <mesh key={i} position={[x, UP_Y + 0.012, z]} rotation={[-Math.PI / 2, 0, 0]} scale={[size, size, 1]} material={materials.glow} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      ))}
    </group>
  );
}
