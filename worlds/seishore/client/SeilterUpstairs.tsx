// Upstairs at Seilter: Seilter Studio, the rehearsal rooms over the live
// house, up the steel stair outside the building's east side.
//
// The stair climbs from the pavement to a landing at the building's door
// (SEILTER STUDIO 2F on a plate over it). Inside, the lobby: oak boards,
// green tiles to the rail and warm plaster over them, the front desk with
// its booking screen (Studio A's state on it, from its door) under three
// pendant lamps, the booking board, the house's neon, a sofa, rental guitars
// on the wall, a vending machine, a plant. West of it, through a soundproof
// door (練習中 lit over it while it's shut), the rehearsal room: fabric
// panels in warm charcoal under acoustic tiles, carpet, wood diffusers, a
// worn rug under the kit; a full kit, two guitar amps, a bass rig, keys, a
// guitar and a bass on stands, mic stands, PA speakers and a mixer; a sofa,
// a big mirror under STUDIO A, a clock, the rules by the door.
//
// Light: each room's own switches (kept by the room, as the hall's are).
// The studio's ceiling panels, and its colour: an LED bar up each corner's
// bass trap (magenta, violet, amber, cyan), a strip round the ceiling
// fading from one to the next, their washes down the walls; with the panels
// off, the room goes to the colours. The lobby's panel, pendants and warm
// cove on one switch; its neon always on. Real light from the shared pool
// for the brightest of each, soft baked glows for the rest, and each room's
// ambient tinted by what's on.
//
// Its layout (floors, walls, doors, a storey of its own) is livehouse.ts's.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { WorldStateValue } from "../../../src/multiplayer/types";
import { buildKeyboard, buildKit, buildOnDisplay } from "../../../src/addons/band/BandLayer";
import { placeInstrument } from "../../../src/addons/band/band";
import type { Instrument } from "../../../src/addons/band/instruments";
import { PooledLight } from "../../../src/scene/LightPool";
import { LightSwitch } from "../../../src/scene/LightSwitch";
import { MirrorGlass } from "../../../src/scene/Mirror";
import { Builder, canvasTexture, Clickable, FONT, noRaycast, paint, type Vec3 } from "../../../src/scene/kit";
import { G } from "./plan";
import { Spot, useShop } from "./Shops";
import { VendingMachine, type VendingLook } from "./VendingMachine";
import { carpetTexture, postersTexture, softGlow, SoundDoor, studioSignTexture } from "./LiveHouseScene";
import {
  ceilingTileTexture,
  deskFrontTexture,
  doormatTexture,
  drawBookingScreen,
  drumRugTexture,
  keycapsTexture,
  lobbyFloorTexture,
  lobbyNeonTexture,
  lobbyPlasterTexture,
  rulesTexture,
  setlistTexture,
  STUDIO_ACCENTS,
  studioASignTexture,
  studioPanelTexture,
  switchPlateTexture,
  wainscotTexture,
  washGradientTexture,
} from "./seilterUpstairsTextures";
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
  STUDIO_KEYS,
  STUDIO_KEYS_MID,
  STUDIO_LEAF_OPEN,
  STUDIO_LEAF_SHUT,
  STUDIO_SOFA,
  STUDIO_WALLS,
  studioShut,
  UP_CEILING,
  UP_LIGHTS,
  upLightOn,
  UP_Y,
  WALL,
  STUDIO_KIT_DRUMS,
  STUDIO_KEYBOARD,
} from "./livehouse";
import { takenAway, type WorldInstrument, playingHere } from "./worldInstruments";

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

/** Planes, merged, each its own colour (vertex colours): glows and washes, in one draw. */
function tinted(list: (Quad & { color: THREE.Color })[]) {
  const parts = list.map(({ w, h, at, rot, color }) => {
    const g = new THREE.PlaneGeometry(w, h);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < g.attributes.position.count; k++) colors.set([color.r, color.g, color.b], k * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    g.translate(...at);
    return g;
  });
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

/** The studio's corners, each its bass trap's LED colour; the room's way in from each. */
const CORNERS: { x: number; z: number; in: [number, number]; color: THREE.Color }[] = [
  { x: STUDIO.x0 + 0.13, z: STUDIO.z0 + 0.13, in: [1, 1], color: STUDIO_ACCENTS.magenta },
  { x: STUDIO.x1 - 0.13, z: STUDIO.z0 + 0.13, in: [-1, 1], color: STUDIO_ACCENTS.amber },
  { x: STUDIO.x1 - 0.13, z: STUDIO.z1 - 0.13, in: [-1, -1], color: STUDIO_ACCENTS.cyan },
  { x: STUDIO.x0 + 0.13, z: STUDIO.z1 - 0.13, in: [1, -1], color: STUDIO_ACCENTS.violet },
];
/** Round the walls at the ceiling, corner to corner (south, east, north, west), the strip's colour at `u` (0 to 4). */
function coveColor(u: number) {
  const i = Math.floor(u) % 4;
  return CORNERS[i].color.clone().lerp(CORNERS[(i + 1) % 4].color, u - Math.floor(u));
}

/** Where the studio's switches are (on its door's wall, inside), and the lobby's (by the stair's door). */
const STUDIO_SWITCHES = { x: STUDIO.x1 - 0.03, y: UP_Y + 1.3, z: [STUDIO_DOOR[0] - 0.5, STUDIO_DOOR[0] - 0.26] };
const LOBBY_SWITCH = { x: LOBBY2.x1 - 0.03, y: UP_Y + 1.3, z: EAST_DOOR[1] + 0.3 };
/** The lobby's pendants over the desk. */
const PENDANTS = [-53.05, -52.6, -52.15];

/**
 * Everything that doesn't move, by what lights it: the studio (its ambient
 * the studio's), the lobby (the lobby's), the stair outside (the street's);
 * what glows on the studio's ceiling switch, its colour switch, the lobby's,
 * and always (an amp's lamps, the mixer's meters).
 */
function buildUpstairs() {
  const room = new Builder();
  const lobby = new Builder();
  const lit = new Builder();
  const panels = new Builder();
  const colour = new Builder();
  const lobbyLit = new Builder();
  const out = new Builder();
  const S = STUDIO;
  const L = LOBBY2;
  const SW = STUDIO_WALLS;
  const wallH = UP_CEILING - UP_Y;
  const wy = (UP_Y + UP_CEILING) / 2;

  // --- the rooms' shell ----------------------------------------------------------------------------
  room.box([S.x1 - S.x0, 0.05, S.z1 - S.z0], [(S.x0 + S.x1) / 2, UP_Y - 0.025, (S.z0 + S.z1) / 2], "#2b2a28");
  lobby.box([L.x1 - L.x0, 0.05, L.z1 - L.z0], [(L.x0 + L.x1) / 2, UP_Y - 0.025, (L.z0 + L.z1) / 2], "#5a3e26");
  room.box([S.x1 - S.x0 + 0.4, 0.05, S.z1 - S.z0 + 0.4], [(S.x0 + S.x1) / 2, UP_CEILING + 0.025, (S.z0 + S.z1) / 2], "#1f1c1b");
  lobby.box([L.x1 - L.x0 + 0.2, 0.05, L.z1 - L.z0 + 0.4], [(L.x0 + L.x1) / 2, UP_CEILING + 0.025, (L.z0 + L.z1) / 2], "#efe8da");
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
  // A brushed aluminium threshold across the doorway, carpet to boards: the
  // two floors' edges met under the door at one height and flickered there.
  room.box([bw + 0.12, 0.014, STUDIO_DOOR[1] - STUDIO_DOOR[0] - 0.04], [bx, UP_Y + 0.007, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2], "#9a9ea4");
  for (const dx of [-0.03, 0.03]) room.box([0.004, 0.002, STUDIO_DOOR[1] - STUDIO_DOOR[0] - 0.06], [bx + dx, UP_Y + 0.0145, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2], "#7d8288");
  // The lobby's rail at hand height, round its walls but its doors; a skirting board.
  for (const [w, at, along] of [
    [L.x1 - L.x0, [(L.x0 + L.x1) / 2, UP_Y + 0.95, L.z0 + 0.02], "x"],
    [L.x1 - L.x0, [(L.x0 + L.x1) / 2, UP_Y + 0.95, L.z1 - 0.02], "x"],
    [EAST_DOOR[0] - L.z0, [L.x1 - 0.02, UP_Y + 0.95, (L.z0 + EAST_DOOR[0]) / 2], "z"],
    [L.z1 - EAST_DOOR[1], [L.x1 - 0.02, UP_Y + 0.95, (EAST_DOOR[1] + L.z1) / 2], "z"],
    [STUDIO_DOOR[0] - L.z0, [L.x0 + 0.02, UP_Y + 0.95, (L.z0 + STUDIO_DOOR[0]) / 2], "z"],
    [L.z1 - STUDIO_DOOR[1], [L.x0 + 0.02, UP_Y + 0.95, (STUDIO_DOOR[1] + L.z1) / 2], "z"],
  ] as [number, Vec3, "x" | "z"][]) {
    lobby.box(along === "x" ? [w, 0.05, 0.03] : [0.03, 0.05, w], at, WOOD);
    lobby.box(along === "x" ? [w, 0.08, 0.02] : [0.02, 0.08, w], [at[0], UP_Y + 0.04, at[2]], "#2e2622");
  }

  // --- the rehearsal room ---------------------------------------------------------------------------
  // Bass traps in its corners, an LED bar up each's face; wood diffusers on
  // the wall behind the kit and over the sofa.
  for (const c of CORNERS) {
    const yaw = Math.atan2(c.in[0], c.in[1]);
    room.box([0.24, wallH - 0.2, 0.24], [c.x, wy - 0.1, c.z], OXIDE, [0, Math.PI / 4, 0]);
    const k = 0.125 / Math.SQRT2;
    room.box([0.05, wallH - 0.44, 0.012], [c.x + c.in[0] * k, wy - 0.1, c.z + c.in[1] * k], "#141416", [0, yaw, 0]);
    colour.box([0.022, wallH - 0.5, 0.012], [c.x + c.in[0] * (k + 0.006), wy - 0.1, c.z + c.in[1] * (k + 0.006)], c.color, [0, yaw, 0]);
  }
  for (let k = 0; k < 9; k++) room.box([0.06, 0.6 + (k % 3) * 0.12, 0.09], [S.x0 + 0.04, UP_Y + 1.9, STUDIO_KIT[1] - 0.6 + k * 0.15], k % 2 ? "#8a6a4a" : WOOD);
  for (let k = 0; k < 11; k++) room.box([0.09, 0.5 + ((k * 7) % 4) * 0.1, 0.06], [STUDIO_SOFA.x0 + 0.25 + k * 0.15, UP_Y + 1.75, S.z1 - 0.04], k % 2 ? WOOD : "#8a6a4a");
  // The strip round the ceiling, its colour fading corner to corner, in a black channel.
  {
    const y = UP_CEILING - 0.06;
    const segs = 8;
    const runs: [Vec3, Vec3, number][] = [
      [[S.x0 + 0.3, y, S.z0 + 0.03], [S.x1 - 0.3, y, S.z0 + 0.03], 0],
      [[S.x1 - 0.03, y, S.z0 + 0.3], [S.x1 - 0.03, y, S.z1 - 0.3], 1],
      [[S.x1 - 0.3, y, S.z1 - 0.03], [S.x0 + 0.3, y, S.z1 - 0.03], 2],
      [[S.x0 + 0.03, y, S.z1 - 0.3], [S.x0 + 0.03, y, S.z0 + 0.3], 3],
    ];
    for (const [a, b, side] of runs) {
      const alongX = a[2] === b[2];
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      room.box(alongX ? [len, 0.05, 0.05] : [0.05, 0.05, len], [(a[0] + b[0]) / 2, y + 0.01, (a[2] + b[2]) / 2], "#141416");
      for (let k = 0; k < segs; k++) {
        const t0 = k / segs;
        const at: Vec3 = [a[0] + (b[0] - a[0]) * (t0 + 0.5 / segs), y - 0.018, a[2] + (b[2] - a[2]) * (t0 + 0.5 / segs)];
        colour.box(alongX ? [len / segs + 0.002, 0.012, 0.03] : [0.03, 0.012, len / segs + 0.002], at, coveColor(side + t0 + 0.5 / segs));
      }
    }
  }
  room.box([1.9, 0.01, 1.7], [STUDIO_KIT[0] + 0.55, UP_Y + 0.005, STUDIO_KIT[1]], "#1b1416");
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
  // Stickers on the amps, a band's and a shop's, a little crooked; a strip of gaffer tape.
  for (const [at, size, color, tilt] of [
    [[S.x0 + 0.405, UP_Y + 0.62, 82.78], [0.002, 0.07, 0.1], "#c8302b", 0.2],
    [[S.x0 + 0.405, UP_Y + 0.6, 83.2], [0.002, 0.06, 0.06], "#f2c14e", -0.3],
    [[S.x0 + 0.405, UP_Y + 0.18, 83.25], [0.002, 0.05, 0.12], "#2f6fd0", 0.1],
    [[S.x0 + 0.355, UP_Y + 0.3, 86.85], [0.002, 0.06, 0.09], "#e993b8", -0.2],
    [[-57.85, UP_Y + 0.7, S.z1 - 0.48], [0.1, 0.06, 0.002], "#57b36a", 0.25],
    [[-58.15, UP_Y + 0.35, S.z1 - 0.48], [0.14, 0.035, 0.002], "#d8d2c2", 0],
  ] as [Vec3, Vec3, string, number][])
    room.box(size, at, color, size[0] < 0.01 ? [tilt, 0, 0] : [0, 0, tilt]);
  // The keys' stand (the keys themselves are a model: see the meshes).
  // (Under the keys themselves: they sit 0.3 m in front of where their player stands.)
  // Its X tops out just under the keyboard's underside (0.58 m: band mode's
  // keyboard sits at 0.6); up to 0.72 it ran through the keys.
  {
    // Its X along the keyboard, turned with it (STUDIO_KEYS).
    const [cx, cz] = STUDIO_KEYS_MID;
    const wx = Math.cos(STUDIO_KEYS.yaw);
    const wz = -Math.sin(STUDIO_KEYS.yaw);
    for (const s of [-1, 1]) room.bar([cx + s * 0.35 * wx, UP_Y, cz + s * 0.35 * wz], [cx - s * 0.35 * wx, UP_Y + 0.565, cz - s * 0.35 * wz], 0.015, STEEL);
  }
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
  {
    // The desk itself: eight channel strips and a master, tilted toward
    // whoever's mixing (standing at its -x side). `on(x, h, z)`: a point on
    // its face, x across it (+ away from you), h up off it, z along it.
    const TILT = 0.1;
    const on = (x: number, h: number, z: number): Vec3 => [-54.4 + x * Math.cos(TILT) - (0.03 + h) * Math.sin(TILT), UP_Y + 0.81 + x * Math.sin(TILT) + (0.03 + h) * Math.cos(TILT), 83.1 + z];
    const tilt: Vec3 = [0, 0, TILT];
    const faders = [0.3, 0.55, 0.5, 0.62, 0.4, 0.7, 0.2, 0.45];
    for (let k = 0; k < 9; k++) {
      const master = k === 8;
      const z = -0.25 + k * 0.058 + (master ? 0.01 : 0);
      // The scribble strip (masking tape, a name on it), the fader in its slot.
      room.box([0.022, 0.003, 0.05], on(-0.215, 0.001, z), master ? "#e8c37a" : "#efe8d6", tilt);
      room.box([0.13, 0.003, 0.006], on(-0.13, 0.001, z), "#0b0b0c", tilt);
      room.box([0.02, 0.016, 0.032], on(-0.19 + 0.12 * (master ? 0.75 : faders[k]), 0.009, z), master ? "#c8402f" : "#d9dde2", tilt);
      if (master) continue;
      // Mute and solo; gain and three EQ knobs, a pointer line on each.
      room.box([0.014, 0.007, 0.02], on(-0.048, 0.004, z - 0.013), k === 3 ? "#ff6b5a" : "#f2efe6", tilt);
      room.box([0.014, 0.007, 0.02], on(-0.048, 0.004, z + 0.013), "#e8c37a", tilt);
      for (let j = 0; j < 4; j++) {
        const x = -0.005 + j * 0.05;
        room.cylinder(0.011, 0.012, 0.014, on(x, 0.007, z), j === 0 ? "#8a2f26" : "#1d1f22", tilt, 10);
        room.box([0.009, 0.003, 0.002], on(x - 0.002, 0.0145, z + 0.002), "#f2efe6", [0, 0.6 - j * 0.3, TILT]);
      }
    }
    // The meters along the far edge: a column of LEDs per channel, lit to
    // where the signal is (green, then amber, then red).
    const peaks = [3, 4, 4, 5, 3, 4, 2, 4];
    for (let k = 0; k < 8; k++)
      for (let j = 0; j < 5; j++) {
        const at = on(0.19 + j * 0.011, 0.002, -0.25 + k * 0.058);
        const colour = j < 3 ? "#7cff9e" : j < 4 ? "#ffcf5a" : "#ff6b5a";
        (j < peaks[k] ? lit : room).box([0.007, 0.004, 0.016], at, j < peaks[k] ? colour : "#2a2c30", tilt);
      }
    // The master section's little screen.
    lit.box([0.07, 0.003, 0.045], on(0.06, 0.002, 0.226), "#4fd8ff", tilt);
    // Inputs along its back, leads out of them and down the cart's leg.
    for (let k = 0; k < 8; k++) {
      const z = -0.25 + k * 0.058;
      room.cylinder(0.009, 0.009, 0.012, [-54.4 + 0.26, UP_Y + 0.84, 83.1 + z], "#1d1f22", [0, 0, Math.PI / 2], 8);
      if (k % 2 === 0) room.bar([-54.4 + 0.27, UP_Y + 0.84, 83.1 + z], [-54.4 + 0.29, UP_Y + 0.05, 83.1 + z * 0.4], 0.004, "#141416");
    }
  }
  // Its lower shelf: the audio interface, a coiled lead, a roll of tape.
  room.box([0.56, 0.025, 0.62], [-54.4, UP_Y + 0.3, 83.1], "#2a2c30");
  room.box([0.22, 0.045, 0.16], [-54.45, UP_Y + 0.335, 82.95], "#b8452f");
  for (let k = 0; k < 2; k++) room.cylinder(0.013, 0.013, 0.008, [-54.34, UP_Y + 0.335, 82.91 + k * 0.08], "#1d1f22", [0, 0, Math.PI / 2], 10);
  for (let k = 0; k < 4; k++) lit.box([0.003, 0.006, 0.006], [-54.338, UP_Y + 0.352, 82.94 + k * 0.012], k < 3 ? "#7cff9e" : "#ffcf5a");
  room.raw(new THREE.TorusGeometry(0.085, 0.008, 6, 20).rotateX(Math.PI / 2).translate(-54.45, UP_Y + 0.32, 83.28), "#141416");
  room.raw(new THREE.TorusGeometry(0.075, 0.008, 6, 20).rotateX(Math.PI / 2).translate(-54.44, UP_Y + 0.33, 83.27), "#141416");
  room.cylinder(0.045, 0.045, 0.045, [-54.28, UP_Y + 0.335, 83.3], "#e8e0c8", undefined, 12);
  // The sofa on the north wall, its cushions; a low table with water before it.
  const so = STUDIO_SOFA;
  room.box([so.x1 - so.x0, 0.42, so.z1 - so.z0], [(so.x0 + so.x1) / 2, UP_Y + 0.21, (so.z0 + so.z1) / 2], "#3a3a44");
  room.box([so.x1 - so.x0, 0.45, 0.2], [(so.x0 + so.x1) / 2, UP_Y + 0.64, so.z1 - 0.1], "#3a3a44");
  // Seat cushions (clear of the seat's top, so their faces don't share it), back
  // cushions, two pillows and a folded throw: a sofa people actually flop on.
  for (let k = 0; k < 3; k++) room.box([0.6, 0.09, 0.46], [so.x0 + 0.37 + k * 0.63, UP_Y + 0.467, (so.z0 + so.z1) / 2 - 0.06], "#4a4a56");
  for (let k = 0; k < 3; k++) room.box([0.58, 0.36, 0.1], [so.x0 + 0.37 + k * 0.63, UP_Y + 0.68, so.z1 - 0.25], "#52525f", [-0.12, 0, 0]);
  room.box([0.36, 0.3, 0.1], [so.x0 + 0.3, UP_Y + 0.64, so.z1 - 0.34], "#c8402f", [-0.25, 0.3, 0.06]);
  room.box([0.34, 0.28, 0.1], [so.x1 - 0.32, UP_Y + 0.63, so.z1 - 0.34], "#e8c37a", [-0.25, -0.35, -0.05]);
  room.box([0.5, 0.05, 0.38], [(so.x0 + so.x1) / 2 + 0.2, UP_Y + 0.537, (so.z0 + so.z1) / 2 - 0.08], "#2f5d57", [0, 0.15, 0]);
  room.box([0.7, 0.04, 0.4], [(so.x0 + so.x1) / 2, UP_Y + 0.38, so.z0 - 0.4], WOOD);
  for (const [dx, dz] of [
    [-0.3, -0.15],
    [0.3, -0.15],
    [-0.3, 0.15],
    [0.3, 0.15],
  ])
    room.box([0.04, 0.36, 0.04], [(so.x0 + so.x1) / 2 + dx, UP_Y + 0.18, so.z0 - 0.4 + dz], "#2e2622");
  for (let k = 0; k < 3; k++) room.cylinder(0.03, 0.03, 0.2, [(so.x0 + so.x1) / 2 - 0.15 + k * 0.12, UP_Y + 0.5, so.z0 - 0.4], "#cfe6f2", undefined, 8);
  {
    const tx = (so.x0 + so.x1) / 2;
    const top = UP_Y + 0.4;
    // A setlist, scribbled on, a pen across it; a tin of picks; a phone face down.
    room.box([0.21, 0.002, 0.29], [tx + 0.2, top + 0.001, so.z0 - 0.4], "#f4f1e8", [0, 0.25, 0]);
    for (let k = 0; k < 5; k++) room.box([0.12, 0.0015, 0.008], [tx + 0.2 + Math.sin(0.25) * (0.08 - k * 0.035), top + 0.0025, so.z0 - 0.4 + Math.cos(0.25) * (-0.08 + k * 0.035) * 1], "#2a2a32", [0, 0.25, 0]);
    room.cylinder(0.004, 0.004, 0.13, [tx + 0.24, top + 0.006, so.z0 - 0.36], "#2f6fd0", [Math.PI / 2, 0, 0.9], 6);
    room.cylinder(0.035, 0.035, 0.016, [tx - 0.27, top + 0.008, so.z0 - 0.5], "#c9a227", undefined, 14);
    room.box([0.075, 0.008, 0.15], [tx - 0.24, top + 0.004, so.z0 - 0.3], "#1d1d1f", [0, -0.4, 0]);
  }
  // The mirror's frame on the south wall (its glass: see the meshes), STUDIO A's box over it; the clock over the door.
  room.box([2.0, 1.9, 0.04], [-55.4, UP_Y + 1.35, S.z0 + 0.02], WOOD);
  room.box([0.98, 0.28, 0.05], [-55.4, UP_Y + 2.62, S.z0 + 0.025], "#141416");
  room.cylinder(0.24, 0.24, 0.05, [S.x1 - 0.03, UP_Y + 2.55, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2], "#1d1d1f", [0, 0, Math.PI / 2], 24);
  room.cylinder(0.21, 0.21, 0.01, [S.x1 - 0.06, UP_Y + 2.55, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2], "#f2efe6", [0, 0, Math.PI / 2], 24);
  room.box([0.012, 0.13, 0.015], [S.x1 - 0.07, UP_Y + 2.6, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2], "#1d1d1f");
  room.box([0.012, 0.015, 0.16], [S.x1 - 0.07, UP_Y + 2.55, (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2 + 0.06], "#1d1d1f");
  // The switches' plate.
  room.box([0.012, 0.32, 0.5], [S.x1 - 0.014, STUDIO_SWITCHES.y + 0.02, (STUDIO_SWITCHES.z[0] + STUDIO_SWITCHES.z[1]) / 2], "#1d1d1f");
  // The leads across the carpet.
  for (const [a, b] of [
    [[S.x0 + 0.4, 83.0], [-57.6, 84.7]],
    [[S.x0 + 0.35, 87.0], [-58.2, 86.3]],
    [[-58.0, S.z1 - 0.5], [-57.4, 85.3]],
    [[-54.4, 83.4], [-57.4, 85.0]],
  ] as [number, number][][])
    room.bar([a[0], UP_Y + 0.008, a[1]], [b[0], UP_Y + 0.008, b[1]], 0.008, "#141416");
  // The light panels.
  for (const x of [-59.2, -56.4]) {
    room.box([1.2, 0.04, 1.2], [x, UP_CEILING - 0.02, (S.z0 + S.z1) / 2], "#3c4046");
    panels.box([1.1, 0.01, 1.1], [x, UP_CEILING - 0.045, (S.z0 + S.z1) / 2], "#fff4de");
  }

  // --- the lobby ---------------------------------------------------------------------------------
  // The front desk: its body, its top; the booking screen on its stand (the
  // screen itself is a mesh), keyboard and mouse, a bell, the booking binder,
  // a tray of picks.
  const D = LOBBY_DESK;
  const dz = (D.z0 + D.z1) / 2;
  lobby.box([D.x1 - D.x0, 1.0, D.z1 - D.z0], [(D.x0 + D.x1) / 2, UP_Y + 0.5, dz], "#1b1819");
  lobby.box([D.x1 - D.x0 + 0.06, 0.04, D.z1 - D.z0 + 0.08], [(D.x0 + D.x1) / 2, UP_Y + 1.02, dz - 0.02], WOOD);
  lobby.box([0.5, 0.33, 0.025], [D.x0 + 0.45, UP_Y + 1.3, dz + 0.1], "#111214");
  lobby.box([0.5, 0.02, 0.026], [D.x0 + 0.45, UP_Y + 1.13, dz + 0.1], "#1d1f22");
  lobby.bar([D.x0 + 0.45, UP_Y + 1.04, dz + 0.13], [D.x0 + 0.45, UP_Y + 1.2, dz + 0.12], 0.018, "#2a2c30");
  lobby.box([0.18, 0.012, 0.14], [D.x0 + 0.45, UP_Y + 1.046, dz + 0.13], "#2a2c30");
  lobby.box([0.38, 0.016, 0.13], [D.x0 + 0.45, UP_Y + 1.048, dz - 0.09], "#18191c");
  lobby.box([0.06, 0.02, 0.1], [D.x0 + 0.76, UP_Y + 1.05, dz - 0.08], "#1d1f22");
  lobby.box([0.2, 0.003, 0.18], [D.x0 + 0.76, UP_Y + 1.041, dz - 0.08], "#2f5d57");
  lobby.cylinder(0.04, 0.05, 0.04, [D.x1 - 0.2, UP_Y + 1.06, dz - 0.1], "#c9a227", undefined, 12);
  lobby.box([0.28, 0.04, 0.22], [D.x1 - 0.55, UP_Y + 1.06, dz - 0.05], "#2f5d57");
  lobby.cylinder(0.06, 0.06, 0.02, [D.x1 - 0.32, UP_Y + 1.05, dz + 0.12], "#2a2c30", undefined, 12);
  for (let k = 0; k < 5; k++) lobby.box([0.022, 0.003, 0.026], [D.x1 - 0.34 + (k % 3) * 0.02, UP_Y + 1.062 + Math.floor(k / 3) * 0.003, dz + 0.11 + (k % 2) * 0.02], ["#c8302b", "#f2c14e", "#2f6fd0", "#57b36a", "#e993b8"][k], [0, k * 0.7, 0]);
  // The sofa on the south wall; a plant in the corner by the door.
  const ls = LOBBY_SOFA;
  lobby.box([ls.x1 - ls.x0, 0.42, ls.z1 - ls.z0], [(ls.x0 + ls.x1) / 2, UP_Y + 0.21, (ls.z0 + ls.z1) / 2], "#8a2f39");
  lobby.box([ls.x1 - ls.x0, 0.45, 0.2], [(ls.x0 + ls.x1) / 2, UP_Y + 0.64, ls.z0 + 0.1], "#8a2f39");
  // The arms a few millimetres proud of the seat's ends and front: flush, their
  // faces and the seat's, two reds, fought over the same planes and flickered.
  for (const x of [ls.x0 + 0.045, ls.x1 - 0.045]) lobby.box([0.11, 0.58, ls.z1 - ls.z0 + 0.012], [x, UP_Y + 0.29, (ls.z0 + ls.z1) / 2], "#6e2430");
  for (let k = 0; k < 2; k++) lobby.box([0.78, 0.09, 0.5], [ls.x0 + 0.5 + k * 0.82, UP_Y + 0.467, (ls.z0 + ls.z1) / 2 + 0.04], "#9a3742");
  for (let k = 0; k < 2; k++) lobby.box([0.38, 0.32, 0.12], [ls.x0 + 0.5 + k * 0.85, UP_Y + 0.6, ls.z0 + 0.26], k ? "#e8c37a" : "#2f5d57", [0.25, (k - 0.5) * 0.4, 0]);
  lobby.cylinder(0.18, 0.14, 0.4, [L.x1 - 0.3, UP_Y + 0.2, L.z0 + 0.35], "#b08a5a", undefined, 12);
  const r = seeded(7);
  for (let k = 0; k < 7; k++) {
    const leaf = new THREE.DodecahedronGeometry(0.16 + r() * 0.06, 0);
    leaf.translate(L.x1 - 0.3 + (r() - 0.5) * 0.3, UP_Y + 0.6 + r() * 0.6, L.z0 + 0.35 + (r() - 0.5) * 0.3);
    lobby.raw(leaf, r() < 0.5 ? "#3f6b3a" : "#557f45");
  }
  // The light panel; the pendants over the desk, their cords and green
  // enamel shades; the warm strip round the ceiling, in its channel.
  lobby.box([1.0, 0.04, 1.0], [(L.x0 + L.x1) / 2, UP_CEILING - 0.02, (L.z0 + L.z1) / 2 - 0.6], "#c9ccd0");
  lobbyLit.box([0.92, 0.01, 0.92], [(L.x0 + L.x1) / 2, UP_CEILING - 0.045, (L.z0 + L.z1) / 2 - 0.6], "#fff1d6");
  for (const x of PENDANTS) {
    lobby.bar([x, UP_CEILING, dz - 0.05], [x, UP_Y + 2.2, dz - 0.05], 0.006, "#1d1d1f");
    lobby.cylinder(0.035, 0.035, 0.05, [x, UP_CEILING - 0.02, dz - 0.05], "#1d1d1f", undefined, 10);
    lobby.cylinder(0.04, 0.15, 0.14, [x, UP_Y + 2.13, dz - 0.05], "#1f3b33", undefined, 16);
    lobbyLit.raw(new THREE.SphereGeometry(0.045, 12, 8).translate(x, UP_Y + 2.05, dz - 0.05), "#ffe2a8");
  }
  {
    const y = UP_CEILING - 0.06;
    for (const [w, at, along] of [
      [L.x1 - L.x0 - 0.1, [(L.x0 + L.x1) / 2, y, L.z0 + 0.03], "x"],
      [L.x1 - L.x0 - 0.1, [(L.x0 + L.x1) / 2, y, L.z1 - 0.03], "x"],
      [L.z1 - L.z0 - 0.1, [L.x1 - 0.03, y, (L.z0 + L.z1) / 2], "z"],
      [L.z1 - L.z0 - 0.1, [L.x0 + 0.03, y, (L.z0 + L.z1) / 2], "z"],
    ] as [number, Vec3, "x" | "z"][]) {
      lobby.box(along === "x" ? [w, 0.05, 0.05] : [0.05, 0.05, w], [at[0], y + 0.01, at[2]], "#2e2622");
      lobbyLit.box(along === "x" ? [w, 0.012, 0.03] : [0.03, 0.012, w], [at[0], y - 0.018, at[2]], "#ffc477");
    }
  }
  // The lobby's switch plate's back.
  lobby.box([0.012, 0.3, 0.2], [L.x1 - 0.014, LOBBY_SWITCH.y + 0.02, LOBBY_SWITCH.z], "#2e2622");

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

  return { room: room.build(), lobby: lobby.build(), lit: lit.build(), panels: panels.build(), colour: colour.build(), lobbyLit: lobbyLit.build(), out: out.build() };
}

/** The lobby's walls: tiles to the rail, plaster over them, round its two doors. */
function lobbyWalls() {
  const L = LOBBY2;
  const wallH = UP_CEILING - UP_Y;
  const rail = 0.95;
  const o = 0.006;
  const low: Quad[] = [];
  const high: Quad[] = [];
  const face = (from: number, to: number, side: "south" | "north" | "east" | "west", bottom = 0, door = 0) => {
    const w = to - from;
    const mid = (from + to) / 2;
    const at = (y: number): Vec3 =>
      side === "south" ? [mid, y, L.z0 + o] : side === "north" ? [mid, y, L.z1 - o] : side === "east" ? [L.x1 - o, y, mid] : [L.x0 + o, y, mid];
    const rot = side === "south" ? NORTH : side === "north" ? SOUTH : side === "east" ? WEST : EAST;
    if (door) {
      high.push({ w, h: wallH - door, at: at(UP_Y + (door + wallH) / 2), rot });
      return;
    }
    if (bottom < rail) low.push({ w, h: rail - bottom, at: at(UP_Y + (bottom + rail) / 2), rot });
    high.push({ w, h: wallH - rail, at: at(UP_Y + (rail + wallH) / 2), rot });
  };
  face(L.x0, L.x1, "south");
  face(L.x0, L.x1, "north");
  face(L.z0, EAST_DOOR[0], "east");
  face(EAST_DOOR[1], L.z1, "east");
  face(EAST_DOOR[0], EAST_DOOR[1], "east", 0, 2.15);
  face(L.z0, STUDIO_DOOR[0], "west");
  face(STUDIO_DOOR[1], L.z1, "west");
  face(STUDIO_DOOR[0], STUDIO_DOOR[1], "west", 0, STUDIO_DOOR_HEIGHT + 0.06);
  return { wainscot: quads(low, 0.3), plaster: quads(high, 1.2) };
}

/** The studio's light thrown about by its colours: a wash down the walls
 *  under the strip, the corners' glow up their walls and on the floor. */
function studioGlows() {
  const S = STUDIO;
  const washes: (Quad & { color: THREE.Color })[] = [];
  const h = 1.0;
  const y = UP_CEILING - 0.08 - h / 2;
  const segs = 6;
  const o = 0.014;
  const sides: { from: [number, number]; to: [number, number]; rot: Vec3; side: number }[] = [
    { from: [S.x0, S.z0 + o], to: [S.x1, S.z0 + o], rot: NORTH, side: 0 },
    { from: [S.x1 - o, S.z0], to: [S.x1 - o, S.z1], rot: WEST, side: 1 },
    { from: [S.x1, S.z1 - o], to: [S.x0, S.z1 - o], rot: SOUTH, side: 2 },
    { from: [S.x0 + o, S.z1], to: [S.x0 + o, S.z0], rot: EAST, side: 3 },
  ];
  for (const { from, to, rot, side } of sides) {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    for (let k = 0; k < segs; k++) {
      const t = (k + 0.5) / segs;
      washes.push({ w: len / segs + 0.01, h, at: [from[0] + (to[0] - from[0]) * t, y, from[1] + (to[1] - from[1]) * t], rot, color: coveColor(side + t).multiplyScalar(0.7) });
    }
  }
  const rounds: (Quad & { color: THREE.Color })[] = [];
  for (const c of CORNERS) {
    // Up the two walls either side of the corner, and on the floor before it.
    const xWall = c.in[0] > 0 ? S.x0 + o : S.x1 - o;
    const zWall = c.in[1] > 0 ? S.z0 + o : S.z1 - o;
    rounds.push({ w: 1.1, h: 2.8, at: [xWall, UP_Y + 1.5, c.z + c.in[1] * 0.45], rot: c.in[0] > 0 ? EAST : WEST, color: c.color.clone().multiplyScalar(0.8) });
    rounds.push({ w: 1.1, h: 2.8, at: [c.x + c.in[0] * 0.45, UP_Y + 1.5, zWall], rot: c.in[1] > 0 ? NORTH : SOUTH, color: c.color.clone().multiplyScalar(0.8) });
    rounds.push({ w: 1.8, h: 1.8, at: [c.x + c.in[0] * 0.55, UP_Y + 0.014, c.z + c.in[1] * 0.55], rot: UP, color: c.color.clone().multiplyScalar(0.6) });
  }
  return { washes: tinted(washes), rounds: tinted(rounds) };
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

/** A 1×1 light map whose colour is a room's ambient: what its lights on make of it. */
function ambientMap() {
  const t = new THREE.DataTexture(new Uint8Array([242, 236, 224, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}
function setAmbient(map: THREE.DataTexture, color: THREE.Color) {
  const data = map.image.data as Uint8Array;
  data.set([Math.round(Math.min(1, color.r) * 255), Math.round(Math.min(1, color.g) * 255), Math.round(Math.min(1, color.b) * 255), 255]);
  map.needsUpdate = true;
}

export function SeilterUpstairs({ worldState, setWorldState, onTry }: { worldState: Record<string, WorldStateValue>; setWorldState?: (key: string, value: WorldStateValue) => void; onTry: (instrument: Instrument | "mic", target?: WorldInstrument) => void }) {
  const practice = studioShut(worldState);
  const outShut = eastShut(worldState);
  const ceilingOn = upLightOn(worldState, UP_LIGHTS.studio);
  const colourOn = upLightOn(worldState, UP_LIGHTS.studioColour);
  const lobbyOn = upLightOn(worldState, UP_LIGHTS.lobby);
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
    const L = LOBBY2;
    return {
      ...buildUpstairs(),
      ...lobbyWalls(),
      ...studioGlows(),
      // The rehearsal room's panels (round its door), carpet and ceiling tiles.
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
      ceiling: quads([{ w: S.x1 - S.x0, h: S.z1 - S.z0, at: [(S.x0 + S.x1) / 2, UP_CEILING - 0.002, (S.z0 + S.z1) / 2], rot: [Math.PI / 2, 0, 0] }], 0.6),
      boards: quads([{ w: L.x1 - L.x0, h: L.z1 - L.z0, at: [(L.x0 + L.x1) / 2, UP_Y + 0.003, (L.z0 + L.z1) / 2], rot: UP }], 1.2),
    };
  }, []);
  const screen = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 320;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return { canvas, texture };
  }, []);
  useEffect(() => {
    const ctx = screen.canvas.getContext("2d");
    if (!ctx) return;
    drawBookingScreen(ctx, screen.canvas.width, screen.canvas.height, practice);
    screen.texture.needsUpdate = true;
  }, [screen, practice]);
  const materials = useMemo(() => {
    const studioAmbient = ambientMap();
    const lobbyAmbient = ambientMap();
    const textures = {
      panel: studioPanelTexture(),
      carpet: carpetTexture(),
      ceiling: ceilingTileTexture(),
      rug: drumRugTexture(),
      rules: rulesTexture(),
      setlist: setlistTexture(),
      studioA: studioASignTexture(),
      switches: switchPlateTexture(["照明|LIGHTS", "LED|COLOUR"]),
      sign: studioSignTexture(),
      booking: bookingTexture(),
      plate: studioPlateTexture(),
      posters: postersTexture(),
      wainscot: wainscotTexture(),
      plaster: lobbyPlasterTexture(),
      boards: lobbyFloorTexture(),
      desk: deskFrontTexture(),
      mat: doormatTexture(),
      neon: lobbyNeonTexture(),
      keys: keycapsTexture(),
      wash: washGradientTexture(),
    };
    const flat = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };
    const studio = (map: THREE.Texture | null, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ map, lightMap: studioAmbient, lightMapIntensity: 1, ...extra });
    const lobby = (map: THREE.Texture | null, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ map, lightMap: lobbyAmbient, lightMapIntensity: 1, ...extra });
    const added = (map: THREE.Texture, extra: THREE.MeshBasicMaterialParameters = {}) =>
      new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...flat, ...extra });
    const litVertex = () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    return {
      studioAmbient,
      lobbyAmbient,
      textures,
      room: paint({ lightMap: studioAmbient, lightMapIntensity: 1 }),
      lobby: paint({ lightMap: lobbyAmbient, lightMapIntensity: 1 }),
      lit: litVertex(),
      panels: litVertex(),
      colour: litVertex(),
      lobbyLit: litVertex(),
      out: paint(),
      padded: studio(textures.panel, flat),
      carpet: studio(textures.carpet, flat),
      ceiling: studio(textures.ceiling, flat),
      rug: studio(textures.rug, { ...flat, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
      rules: studio(textures.rules, flat),
      setlist: studio(textures.setlist, { ...flat, polygonOffsetFactor: -3, polygonOffsetUnits: -12 }),
      switches: studio(textures.switches, flat),
      studioA: new THREE.MeshBasicMaterial({ map: textures.studioA, toneMapped: false, ...flat }),
      sign: new THREE.MeshBasicMaterial({ map: textures.sign, toneMapped: false, ...flat }),
      booking: lobby(textures.booking, flat),
      posters: lobby(textures.posters, flat),
      wainscot: lobby(textures.wainscot, flat),
      plaster: lobby(textures.plaster, flat),
      boards: lobby(textures.boards, flat),
      desk: lobby(textures.desk, flat),
      mat: lobby(textures.mat, { ...flat, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
      keys: lobby(textures.keys, flat),
      screen: new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false, ...flat }),
      plate: new THREE.MeshBasicMaterial({ map: textures.plate, toneMapped: false, ...flat }),
      neon: added(textures.neon),
      glow: added(softGlow(), { color: "#fff1d6", opacity: 0.22 }),
      lobbyGlow: added(softGlow(), { color: "#ffd9a0", opacity: 0.2 }),
      neonGlow: added(softGlow(), { color: "#ff4fa3", opacity: 0.16 }),
      washes: added(textures.wash, { vertexColors: true, opacity: 0.26 }),
      rounds: added(softGlow(), { vertexColors: true, opacity: 0.32 }),
    };
  }, [screen]);
  useEffect(
    () => () => {
      for (const g of Object.values(geometry)) g.dispose();
      const { studioAmbient, lobbyAmbient, textures, ...rest } = materials;
      studioAmbient.dispose();
      lobbyAmbient.dispose();
      for (const t of Object.values(textures)) t.dispose();
      for (const m of Object.values(rest)) m.dispose();
      screen.texture.dispose();
    },
    [geometry, materials, screen]
  );
  // Each room's ambient, from what's on: the studio's panels warm white, its
  // colours a violet-pink; the lobby's lamps warm, its neon a little pink.
  useEffect(() => {
    const studio = new THREE.Color(0.05, 0.045, 0.05);
    if (ceilingOn) studio.add(new THREE.Color(0.9, 0.87, 0.82));
    if (colourOn) studio.add(new THREE.Color(ceilingOn ? 0.05 : 0.16, ceilingOn ? 0.025 : 0.075, ceilingOn ? 0.06 : 0.2));
    setAmbient(materials.studioAmbient, studio);
    const lobby = lobbyOn ? new THREE.Color(0.95, 0.9, 0.82) : new THREE.Color(0.16, 0.09, 0.14);
    setAmbient(materials.lobbyAmbient, lobby);
    materials.panels.color.setScalar(ceilingOn ? 1 : 0.07);
    // The LED strips and corner bars a little under full, as Seilter's neon
    // is: unmapped and saturated at full they glared, at half they barely read.
    materials.colour.color.setScalar(colourOn ? 0.82 : 0.04);
    materials.lobbyLit.color.setScalar(lobbyOn ? 1 : 0.07);
    materials.studioA.color.setScalar(ceilingOn || colourOn ? 1 : 0.25);
  }, [materials, ceilingOn, colourOn, lobbyOn]);
  // The practice sign: lit while the door's shut.
  useFrame(() => materials.sign.color.setScalar(practice ? 1 : 0.15));
  // The neon's hum: a slow, faint flicker now and then.
  const neonClock = useRef(0);
  useFrame((_, delta) => {
    neonClock.current += delta;
    const t = neonClock.current;
    const flick = Math.sin(t * 0.7) > 0.985 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 40)) : 1;
    // At 45%: at full (and still at 70%) it blew out to a white smear.
    materials.neon.opacity = 0.55 * flick;
  });

  const gear = useMemo(() => {
    const kit = buildKit();
    kit.position.set(STUDIO_KIT[0], UP_Y, STUDIO_KIT[1]);
    kit.rotation.y = -Math.PI / 2;
    const keys = buildKeyboard();
    // Their player stands here, facing the band (STUDIO_KEYS); the keys
    // are built 0.3 m in front of them.
    keys.position.set(STUDIO_KEYS.at[0], UP_Y, STUDIO_KEYS.at[1]);
    keys.rotation.y = STUDIO_KEYS.yaw;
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
  // Played where they stand: clicks and a note's light land on these
  // (band.ts's placeInstrument), by the ids their Spots play them as.
  useEffect(() => {
    const off = [placeInstrument("studio-kit", gear[0]), placeInstrument("studio-keys", gear[1])];
    return () => off.forEach((f) => f());
  }, [gear]);
  // A guitar or bass in someone's hands is off its stand (worldInstruments.ts).
  useFrame(() => {
    gear[2].visible = !takenAway("studio-guitar");
    gear[3].visible = !takenAway("studio-bass");
  });

  const nav = { navIgnore: true };
  const S = STUDIO;
  const L = LOBBY2;
  const D = LOBBY_DESK;
  const dz = (D.z0 + D.z1) / 2;
  const doorMid = (STUDIO_DOOR[0] + STUDIO_DOOR[1]) / 2;
  const eastMid = (EAST_DOOR[0] + EAST_DOOR[1]) / 2;
  const neonAt: Vec3 = [-51.05, UP_Y + 2.2, L.z1 - 0.02];
  const flip = (key: string) => setWorldState && ((v: boolean) => setWorldState(key, v));
  return (
    <group>
      <mesh geometry={geometry.room} material={materials.room} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.lobby} material={materials.lobby} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.lit} material={materials.lit} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.panels} material={materials.panels} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.colour} material={materials.colour} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.lobbyLit} material={materials.lobbyLit} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.out} material={materials.out} castShadow receiveShadow />
      <mesh geometry={geometry.padded} material={materials.padded} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.carpet} material={materials.carpet} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.ceiling} material={materials.ceiling} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.wainscot} material={materials.wainscot} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.plaster} material={materials.plaster} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.boards} material={materials.boards} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.washes} material={materials.washes} visible={colourOn} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.rounds} material={materials.rounds} visible={colourOn} raycast={noRaycast} userData={nav} />
      {gear.map((g, i) => (
        <primitive key={i} object={g} />
      ))}
      {/* The kit's rug; the set list taped by the mic; the rules by the door; STUDIO A over the mirror. */}
      <mesh position={[STUDIO_KIT[0] + 0.55, UP_Y + 0.012, STUDIO_KIT[1]]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} material={materials.rug} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.7, 1.9]} />
      </mesh>
      <mesh position={[-57.05, UP_Y + 0.014, 85.25]} rotation={[-Math.PI / 2, 0, Math.PI / 2 + 0.12]} material={materials.setlist} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.21, 0.28]} />
      </mesh>
      <mesh position={[S.x1 - 0.016, UP_Y + 1.5, 86.75]} rotation={[0, -Math.PI / 2, 0]} material={materials.rules} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.36, 0.5]} />
      </mesh>
      <mesh position={[-55.4, UP_Y + 2.62, S.z0 + 0.052]} material={materials.studioA} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.92, 0.23]} />
      </mesh>
      {/* The studio's switches, under their plate: the ceiling panels, the colours. */}
      <mesh position={[S.x1 - 0.022, STUDIO_SWITCHES.y + 0.135, (STUDIO_SWITCHES.z[0] + STUDIO_SWITCHES.z[1]) / 2]} rotation={[0, -Math.PI / 2, 0]} material={materials.switches} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.46, 0.0725]} />
      </mesh>
      {[
        [UP_LIGHTS.studio, ceilingOn, STUDIO_SWITCHES.z[0]],
        [UP_LIGHTS.studioColour, colourOn, STUDIO_SWITCHES.z[1]],
      ].map(([key, on, z]) => (
        <group key={key as string} position={[STUDIO_SWITCHES.x, STUDIO_SWITCHES.y, z as number]} rotation={[0, -Math.PI / 2, 0]}>
          <LightSwitch on={on as boolean} onToggle={flip(key as string)} />
        </group>
      ))}
      <group position={[LOBBY_SWITCH.x, LOBBY_SWITCH.y, LOBBY_SWITCH.z]} rotation={[0, -Math.PI / 2, 0]}>
        <LightSwitch on={lobbyOn} onToggle={flip(UP_LIGHTS.lobby)} />
      </group>
      {/* Try what's there, as on the stage. */}
      <Spot aside={() => playingHere("studio-kit")} at={[STUDIO_KIT[0] + 0.45, UP_Y + 0.7, STUDIO_KIT[1]]} size={[1.2, 1.2, 1.3]} onClick={() => onTry("kit", { id: "studio-kit", kind: "kit", at: [STUDIO_KIT[0], UP_Y, STUDIO_KIT[1]], yaw: -Math.PI / 2, obstacle: STUDIO_KIT_DRUMS })} label={["ドラム", "Drums: play a beat"]} />
      <Spot aside={() => playingHere("studio-keys")} at={[STUDIO_KEYS_MID[0], UP_Y + 0.9, STUDIO_KEYS_MID[1]]} size={[0.9, 0.4, 0.9]} onClick={() => onTry("keys", { id: "studio-keys", kind: "keys", at: [STUDIO_KEYS.at[0], UP_Y, STUDIO_KEYS.at[1]], yaw: STUDIO_KEYS.yaw, obstacle: STUDIO_KEYBOARD })} label={["キーボード", "Keys: play a chord"]} />
      <Spot at={[S.x0 + 0.6, UP_Y + 0.75, 82.4]} size={[0.45, 1.1, 0.4]} onClick={() => onTry("electric", { id: "studio-guitar", kind: "electric" })} label={["ギター", "Guitar: play a riff"]} />
      <Spot at={[S.x0 + 0.6, UP_Y + 0.8, 87.6]} size={[0.45, 1.2, 0.4]} onClick={() => onTry("bass", { id: "studio-bass", kind: "bass" })} label={["ベース", "Bass: play a line"]} />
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
      {/* The booking board behind the desk; the desk's front; its screen and keyboard; the mat by the door. */}
      <mesh position={[(D.x0 + D.x1) / 2, UP_Y + 1.7, L.z1 - 0.015]} rotation={[0, Math.PI, 0]} material={materials.booking} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.2, 0.8]} />
      </mesh>
      <mesh position={[(D.x0 + D.x1) / 2, UP_Y + 0.5, D.z0 - 0.004]} rotation={[0, Math.PI, 0]} material={materials.desk} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[D.x1 - D.x0, 1.0]} />
      </mesh>
      <mesh position={[D.x0 + 0.45, UP_Y + 1.3, dz + 0.1 - 0.0135]} rotation={[0, Math.PI, 0]} material={materials.screen} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.47, 0.294]} />
      </mesh>
      <mesh position={[D.x0 + 0.45, UP_Y + 1.057, dz - 0.09]} rotation={[-Math.PI / 2, 0, Math.PI]} material={materials.keys} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.37, 0.12]} />
      </mesh>
      <mesh position={[L.x1 - 0.42, UP_Y + 0.008, eastMid]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} material={materials.mat} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.0, 0.62]} />
      </mesh>
      {/* The neon on the north wall, its glow on the wall round it. */}
      <mesh position={[neonAt[0], neonAt[1] + 0.14, neonAt[2] + 0.004]} rotation={[0, Math.PI, 0]} scale={[2.7, 1.1, 1]} material={materials.neonGlow} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh position={neonAt} rotation={[0, Math.PI, 0]} material={materials.neon} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.5, 0.586]} />
      </mesh>
      {/* The studio's mirror. */}
      <group position={[-55.4, UP_Y + 1.35, S.z0 + 0.042]}>
        <MirrorGlass width={1.9} height={1.8} active={inStudio} reach={7} far={10} />
      </group>
      {/* The lobby's vending machine: a drink, as the street's. */}
      <Clickable onClick={() => shop("vending")}>
        <VendingMachine at={[(LOBBY_VENDING.x0 + LOBBY_VENDING.x1) / 2, UP_Y, (LOBBY_VENDING.z0 + LOBBY_VENDING.z1) / 2]} rotationY={Math.PI / 2} size={[LOBBY_VENDING.z1 - LOBBY_VENDING.z0, 1.84, LOBBY_VENDING.x1 - LOBBY_VENDING.x0]} look={LOBBY_VENDING_LOOK} light={false} />
      </Clickable>
      {/* Light: real from the panels, the colours and the lobby's lamps (the shared pool), soft baked rounds under them. */}
      <PooledLight position={[-59.2, UP_CEILING - 0.3, (S.z0 + S.z1) / 2]} color="#fff1dc" intensity={ceilingOn ? 3 : 0} distance={7} />
      <PooledLight position={[-56.4, UP_CEILING - 0.3, (S.z0 + S.z1) / 2]} color="#fff1dc" intensity={ceilingOn ? 3 : 0} distance={7} />
      <PooledLight position={[S.x0 + 0.7, UP_Y + 2.3, S.z0 + 0.7]} color="#ff3d9a" intensity={colourOn ? 2 : 0} distance={5.5} />
      <PooledLight position={[S.x1 - 0.7, UP_Y + 2.3, S.z1 - 0.7]} color="#3de0ff" intensity={colourOn ? 2 : 0} distance={5.5} />
      <PooledLight position={[(L.x0 + L.x1) / 2, UP_CEILING - 0.3, (L.z0 + L.z1) / 2]} color="#ffe6c4" intensity={lobbyOn ? 2.6 : 0} distance={6} />
      <PooledLight position={[neonAt[0], neonAt[1], neonAt[2] - 0.4]} color="#ff6fb5" intensity={0.75} distance={3.5} />
      {[
        [-59.2, (S.z0 + S.z1) / 2, 3.4],
        [-56.4, (S.z0 + S.z1) / 2, 3.4],
      ].map(([x, z, size], i) => (
        <mesh key={i} visible={ceilingOn} position={[x, UP_Y + 0.012, z]} rotation={[-Math.PI / 2, 0, 0]} scale={[size, size, 1]} material={materials.glow} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      ))}
      {[
        [(L.x0 + L.x1) / 2, UP_Y + 0.012, (L.z0 + L.z1) / 2 - 0.6, 2.8, -Math.PI / 2],
        [-52.6, UP_Y + 1.045, dz - 0.05, 1.6, -Math.PI / 2],
      ].map(([x, y, z, size, rx], i) => (
        <mesh key={i} visible={lobbyOn} position={[x, y, z]} rotation={[rx, 0, 0]} scale={[size, size * (i ? 0.5 : 1), 1]} material={materials.lobbyGlow} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      ))}
    </group>
  );
}
