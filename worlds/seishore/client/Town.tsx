// Seishore's town, built in code: the street of shops and houses, the
// konbini you can walk into, the coast road and its sea wall, the boats on
// the sand, the shrine by the campsite, and everything a Japanese street
// has: utility poles and their wires, vending machines, a curved traffic
// mirror, a bus stop, wind chimes under the eaves. Each material is one
// merged geometry (Builder): a handful of draw calls for the whole town.
import { useMemo, useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PooledLight } from "../../../src/scene/LightPool";
import { FacadeLamps, LanternGlow, RoomLights, type LampSpot, type RoomLight } from "./Lamps";
import { Temizuya } from "./Temizuya";
import { VendingMachine } from "./VendingMachine";
import { KonbiniDressing } from "./Interiors";
import { roomLights } from "../../../src/scene/roomLights";
import { floorHeightAt, OUTER_GROUND_Y } from "../../../src/scene/layout";
import { skyState } from "../../../src/sky/skyState";
import { RoutedBuilder, surfaceMaterial } from "./surfaces";
import { Builder, canvasTexture, Clickable, FONT, lampNeed, noRaycast, ON_TOP, paint, useDrawDistance, useNight, washed, type Vec3 } from "../../seisugbo/client/kit";
import { cakeSlice, meal, nikumanSteamer, odenPot } from "./food";
import {
  BOATS,
  BUILDINGS,
  CAFE_COUNTER,
  CAFE_TABLES,
  DINER_TABLES,
  DRINK_BAR,
  FAMIRESU,
  FENCE,
  fenceOpenings,
  OFFERING_AT,
  OMIKUJI_AT,
  PASS,
  PLATFORM,
  ROOM_HEIGHT,
  STATIONS,
  STRIP,
  TEMPLE,
  TEMPLE_OFFERING,
  TEMPLE_STEPS,
  TEMPLE_YARD,
  TEMPLE_STAIR,
  TEMPLE_BENCH,
  TEMPLE_SHOJI,
  TEMPLE_ALTAR,
  PRAY_AT,
  TRACK,
  SHELTER_Z,
  WALL,
  BUS_STOP,
  BUS_BENCH,
  CAFE,
  CAFE_BENCH,
  CAFE_BOARD,
  COUNTER,
  FRIDGES,
  frontOf,
  GONDOLAS,
  KONBINI,
  KONBINI_DOOR,
  KONBINI_HEIGHT,
  LANE,
  MAGAZINES,
  MIRROR_AT,
  POLES,
  PROMENADE,
  PROMENADE_BENCHES,
  ROAD,
  SEAWALL,
  SHRINE,
  SHRINE_BENCH,
  VENDING,
  Y,
  type Building,
} from "./plan";

const G = OUTER_GROUND_Y;
const TEMPLE_WOOD = "#6e4a30";
const TEMPLE_WHITE = "#efe9dc";
const STOREY = 2.7;
const UPPER = 2.6;
const PITCH = 0.42;
const EAVE = 0.45;
const TORII_RED = "#d2452e";
const WOOD_DARK = "#3a2c22";
const WOOD = "#8a6545";
const CONCRETE = "#b9b6ad";
const SAND = (x: number, z: number) => floorHeightAt(x, z);

/** A triangular prism along x: a gable's attic, from `base` up to the ridge. */
function gable(b: Builder, x0: number, x1: number, z0: number, z1: number, base: number, rise: number, color: string) {
  const shape = new THREE.Shape();
  const half = (z1 - z0) / 2;
  shape.moveTo(-half, 0);
  shape.lineTo(half, 0);
  shape.lineTo(0, rise);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(x0, base, (z0 + z1) / 2);
  b.raw(g, color);
}

/** A tiled gable roof, its ridge along x, over a box z0..z1 whose walls top out at `top`. */
function roof(b: Builder, x0: number, x1: number, z0: number, z1: number, top: number, color: string, wall: string) {
  const d = z1 - z0;
  const rise = (d / 2) * Math.tan(PITCH);
  gable(b, x0, x1, z0, z1, top, rise, wall);
  const run = d / 2 + EAVE;
  const length = run / Math.cos(PITCH);
  const ridge = top + rise + 0.04;
  for (const s of [-1, 1]) {
    b.box([x1 - x0 + 0.5, 0.1, length], [(x0 + x1) / 2, ridge - (run / 2) * Math.tan(PITCH), (z0 + z1) / 2 + s * (run / 2)], color, [s * PITCH, 0, 0]);
  }
  // The ridge tiles, a little darker.
  b.box([x1 - x0 + 0.55, 0.16, 0.24], [(x0 + x1) / 2, ridge + 0.06, (z0 + z1) / 2], new THREE.Color(color).multiplyScalar(0.8));
}

/** A window: a frame and its glass (the glass glows at night). */
function windowPane(b: Builder, glass: Builder, x: number, y: number, z: number, out: number, w: number, h: number, frame = "#e9e7e1", curtain?: string) {
  b.box([w + 0.1, h + 0.1, 0.06], [x, y, z + out * 0.02], frame);
  // Curtains, drawn back to either side, seen through the glass.
  if (curtain) for (const s of [-1, 1]) b.box([w * 0.26, h * 0.96, 0.01], [x + s * w * 0.37, y, z + out * 0.052], curtain);
  glass.plane(w, h, [x, y, z + out * 0.055], "#ffffff", [0, out > 0 ? 0 : Math.PI, 0]);
  // The sash: two panes, side by side.
  b.box([0.04, h, 0.04], [x, y, z + out * 0.07], frame);
}

/** Thin vertical bars across an opening: koshi lattice, a balcony rail. */
function bars(b: Builder, x0: number, x1: number, y0: number, y1: number, z: number, every: number, color: string, r = 0.02) {
  for (let x = x0; x <= x1 + 1e-6; x += every) b.box([r * 2, y1 - y0, r * 2], [x, (y0 + y1) / 2, z], color);
}

/** A ground floor you walk into: walls, glass panes where the windows are
 *  (`windows`, along the front), its door open, a floor and a ceiling. */
function addRoom(h: Building, b: Builder, panes: Builder, inside: Builder, windows: [number, number][], height: number) {
  const { front, back, out } = frontOf(h);
  const z0 = Math.min(front, back);
  const z1 = Math.max(front, back);
  const zc = (z0 + z1) / 2;
  const w = h.x1 - h.x0;
  const wallColor = h.wood ? WOOD_DARK : h.wall;
  b.box([WALL, height, z1 - z0], [h.x0 + WALL / 2, Y + height / 2, zc], wallColor);
  b.box([WALL, height, z1 - z0], [h.x1 - WALL / 2, Y + height / 2, zc], wallColor);
  b.box([w, height, WALL], [(h.x0 + h.x1) / 2, Y + height / 2, back - out * (WALL / 2)], wallColor);
  // The front: solid between the openings, a header over them all.
  const fz = front - out * (WALL / 2);
  const openings = [...windows, h.door!].sort((a, c) => a[0] - c[0]);
  let x = h.x0;
  for (const [a, c] of openings) {
    if (a > x) b.box([a - x, height, WALL], [(x + a) / 2, Y + height / 2, fz], wallColor);
    x = c;
  }
  if (h.x1 > x) b.box([h.x1 - x, height, WALL], [(x + h.x1) / 2, Y + height / 2, fz], wallColor);
  for (const [a, c] of windows) {
    b.box([c - a, 0.55, WALL], [(a + c) / 2, Y + 0.275, fz], wallColor);
    panes.plane(c - a, height - 0.95, [(a + c) / 2, Y + 0.55 + (height - 0.95) / 2, fz], "#ffffff");
    b.box([0.05, height - 0.95, WALL + 0.02], [(a + c) / 2, Y + 0.55 + (height - 0.95) / 2, fz], "#3a3330");
  }
  const [d0, d1] = h.door!;
  b.box([d1 - d0, height - 2.15, WALL], [(d0 + d1) / 2, Y + 2.15 + (height - 2.15) / 2, fz], wallColor);
  for (const a of [d0 - 0.25, d1 + 0.25]) panes.plane(0.5, 2.1, [a, Y + 1.05, fz - out * 0.08], "#ffffff");
  inside.plane(w - 0.4, z1 - z0 - 0.4, [(h.x0 + h.x1) / 2, Y + 0.012, zc], h.kind === "cafe" ? "#9a7452" : "#d9d2c4", [-Math.PI / 2, 0, 0]);
  inside.plane(w - 0.4, z1 - z0 - 0.4, [(h.x0 + h.x1) / 2, Y + height - 0.02, zc], "#f3efe6", [Math.PI / 2, 0, 0]);
}

/** A small, steady pick for a building's details, from its id. */
function pick<T>(id: string, salt: number, of: readonly T[]): T {
  let n = salt * 7919;
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  return of[n % of.length];
}
const CURTAINS = ["#e9dcc0", "#cfe0e8", "#e8c9c9", "#d9e6cf", "#f2efe6"] as const;
const WASHING = ["#ffffff", "#7fb3d9", "#f2c94c", "#e07a6a", "#9fd39b", "#3f5f8f", "#f4f2ec"] as const;

function addHouse(h: Building, b: Builder, glass: Builder, roofs: Builder) {
  const { front, back, out } = frontOf(h);
  const z0 = Math.min(front, back);
  const z1 = Math.max(front, back);
  const xc = (h.x0 + h.x1) / 2;
  const zc = (z0 + z1) / 2;
  const w = h.x1 - h.x0;
  const d = h.depth;
  const top = Y + STOREY + (h.floors === 2 ? UPPER : 0);
  // Its stone base; not in a house you walk into, where it stood over the floor.
  if (!h.door) b.box([w + 0.04, 0.28, d + 0.04], [xc, Y + 0.14, zc], "#97958d");
  if (!h.door) b.box([w, STOREY, d], [xc, Y + STOREY / 2, zc], h.wood ? WOOD_DARK : h.wall);
  if (h.floors === 2) b.box([w, UPPER, d], [xc, Y + STOREY + UPPER / 2, zc], h.wall);
  roof(roofs, h.x0, h.x1, z0, z1, top, h.roof, h.wall);
  // A little eave over the ground floor's front (hisashi).
  if (h.floors === 2) roofs.box([w + 0.2, 0.06, 0.75], [xc, Y + STOREY + 0.08, front + out * 0.33], h.roof, [out * 0.28, 0, 0]);
  const f = front + out * 0.001;
  if (h.kind === "house") {
    // The genkan's sliding door, latticed, and a frosted window.
    const dx = h.x0 + 1.1;
    b.box([1.5, 2.05, 0.06], [dx, Y + 0.28 + 1.02, f + out * 0.02], "#5a4232");
    bars(b, dx - 0.65, dx + 0.65, Y + 0.4, Y + 2.2, f + out * 0.06, 0.13, "#b48a5c", 0.015);
    windowPane(b, glass, h.x1 - 1.3, Y + 1.45, f, out, 1.4, 0.95, undefined, pick(h.id, 1, CURTAINS));
    // A nameplate and a post box by the door.
    b.box([0.22, 0.32, 0.04], [dx + 1.0, Y + 1.5, f + out * 0.03], "#e8dcc4");
    // The meters on the wall (gas, and the electric's dial), pots by the
    // door, an umbrella stand.
    b.box([0.24, 0.3, 0.14], [h.x0 + 0.22, Y + 1.05, f + out * 0.07], "#b9bcc0");
    b.box([0.2, 0.24, 0.1], [h.x0 + 0.22, Y + 1.5, f + out * 0.05], "#f1f1ee");
    b.cylinder(0.06, 0.06, 0.01, [h.x0 + 0.22, Y + 1.52, f + out * 0.105], "#2b2d30", [Math.PI / 2, 0, 0], 10);
    for (const [px, r, leaf] of [
      [dx + 0.95, 0.15, "#3f6e3a"],
      [dx + 1.3, 0.11, "#5a8a4a"],
      [dx - 0.95, 0.13, "#4a7a3e"],
    ] as [number, number, string][]) {
      b.cylinder(r, r * 0.8, r * 1.8, [px, Y + 0.28 + r * 0.9, f + out * 0.3], pick(h.id, Math.round(px * 10), ["#a35e3d", "#6b6f78", "#c9b9a0"]), undefined, 10);
      b.raw(new THREE.SphereGeometry(r * 1.25, 8, 6).translate(px, Y + 0.28 + r * 2.2, f + out * 0.3), leaf);
    }
    b.cylinder(0.11, 0.1, 0.45, [dx + 0.85, Y + 0.5, f + out * 0.55], "#3a4a5a", undefined, 10);
    for (const lean of [-0.12, 0.1]) b.bar([dx + 0.85, Y + 0.5, f + out * 0.55], [dx + 0.85 + lean, Y + 1.0, f + out * (0.55 + lean * 0.4)], 0.015, lean < 0 ? "#2f6fd0" : "#d23b31");
  }
  if (h.floors === 2) {
    // Upstairs: two windows, and a balcony with its rail and an AC unit.
    windowPane(b, glass, h.x0 + w * 0.3, Y + STOREY + 1.25, f, out, 1.1, 1.0, undefined, pick(h.id, 2, CURTAINS));
    windowPane(b, glass, h.x0 + w * 0.72, Y + STOREY + 1.25, f, out, 1.1, 1.0, undefined, pick(h.id, 3, CURTAINS));
    const bz = front + out * 0.55;
    b.box([w * 0.62, 0.08, 0.9], [h.x0 + w * 0.5, Y + STOREY + 0.2, front + out * 0.45], "#c9c6bd");
    bars(b, h.x0 + w * 0.2, h.x0 + w * 0.8, Y + STOREY + 0.24, Y + STOREY + 1.15, bz, 0.12, "#6c6f73", 0.012);
    b.box([w * 0.62, 0.04, 0.04], [h.x0 + w * 0.5, Y + STOREY + 1.16, bz], "#6c6f73");
    b.box([0.78, 0.55, 0.28], [h.x0 + w * 0.78, Y + STOREY + 0.52, front + out * 0.3], "#f1f1ee");
    b.cylinder(0.18, 0.18, 0.02, [h.x0 + w * 0.78 - 0.12, Y + STOREY + 0.52, front + out * 0.45], "#7d8085", [Math.PI / 2, 0, 0], 12);
    // The washing out on the balcony: a pole across, towels and shirts on it.
    if (pick(h.id, 4, [true, true, false])) {
      const pole0 = h.x0 + w * 0.24;
      const pole1 = h.x0 + w * 0.64;
      const py = Y + STOREY + 1.55;
      b.bar([pole0, py, bz - out * 0.25], [pole1, py, bz - out * 0.25], 0.012, "#c9ccd0");
      for (const end of [pole0, pole1]) b.bar([end, py, bz - out * 0.25], [end, Y + STOREY + 0.24, bz - out * 0.25], 0.01, "#9da3a8");
      const n = pick(h.id, 5, [3, 4, 5]);
      for (let i = 0; i < n; i++) {
        const x = pole0 + ((i + 0.5) / n) * (pole1 - pole0);
        const tall = pick(h.id, 10 + i, [0.42, 0.55, 0.3]);
        b.box([0.24, tall, 0.012], [x, py - tall / 2 - 0.02, bz - out * 0.25], pick(h.id, 20 + i, WASHING));
      }
    }
  }
  // A television aerial on the ridge, as on most roofs here.
  if (pick(h.id, 6, [true, true, false])) {
    const ridge = top + (d / 2) * Math.tan(PITCH) + 0.04;
    const ax = h.x0 + w * pick(h.id, 7, [0.25, 0.7]);
    b.bar([ax, ridge, zc], [ax, ridge + 1.6, zc], 0.018, "#8e9297");
    for (const [y, span] of [
      [1.5, 0.7],
      [1.25, 0.55],
      [1.0, 0.42],
    ])
      b.bar([ax - span / 2, ridge + y, zc], [ax + span / 2, ridge + y, zc], 0.008, "#8e9297");
    b.bar([ax, ridge + 1.5, zc], [ax, ridge + 1.5, zc + 0.6], 0.008, "#8e9297");
  }
}

function addCafe(h: Building, b: Builder, panes: Builder, inside: Builder, lit: Builder, cloth: Builder) {
  const { front, out } = frontOf(h);
  const xc = (h.x0 + h.x1) / 2;
  addRoom(h, b, panes, inside, [[h.x0 + 0.5, h.door![0] - 0.45]], ROOM_HEIGHT);
  cloth.box([h.x1 - h.x0 + 0.1, 0.05, 0.9], [xc, Y + STOREY - 0.05, front + out * 0.42], "#4f6b4a", [out * 0.3, 0, 0]);
  // Potted plants either side of the door.
  for (const x of [h.door![0] - 0.25, h.door![1] + 0.22]) {
    b.cylinder(0.17, 0.14, 0.34, [x, Y + 0.17, front + out * 0.28], "#a35e3d", undefined, 10);
    b.cylinder(0.0, 0.26, 0.62, [x, Y + 0.64, front + out * 0.28], "#3f6e3a", undefined, 7);
  }
  // The counter: wood, the espresso machine, the cake case, the grinder.
  const c = CAFE_COUNTER;
  inside.box([c.x1 - c.x0, 1.0, c.z1 - c.z0], [(c.x0 + c.x1) / 2, Y + 0.5, (c.z0 + c.z1) / 2], "#7a5636");
  inside.box([c.x1 - c.x0 + 0.06, 0.05, c.z1 - c.z0 + 0.06], [(c.x0 + c.x1) / 2, Y + 1.02, (c.z0 + c.z1) / 2], "#d9c3a0");
  inside.box([0.62, 0.46, 0.45], [c.x0 + 0.55, Y + 1.27, (c.z0 + c.z1) / 2], "#c9ccd0");
  inside.box([0.5, 0.06, 0.2], [c.x0 + 0.55, Y + 1.12, c.z1 - 0.06], "#2b2d30");
  panes.box([0.9, 0.4, 0.5], [c.x1 - 0.7, Y + 1.25, (c.z0 + c.z1) / 2], "#ffffff");
  // In the case: slices of cake on two tiers, a glass shelf between.
  {
    const kinds = ["short", "choco", "cheese", "matcha"] as const;
    const zc = (c.z0 + c.z1) / 2;
    for (let i = 0; i < 4; i++) cakeSlice(inside, c.x1 - 1.04 + i * 0.2, Y + 1.05, zc + 0.05, kinds[i], 2.6);
    panes.box([0.86, 0.008, 0.46], [c.x1 - 0.7, Y + 1.24, zc], "#ffffff");
    for (let i = 0; i < 3; i++) cakeSlice(inside, c.x1 - 0.98 + i * 0.26, Y + 1.245, zc + 0.04, kinds[(i + 2) % 4], 2.6);
  }
  inside.cylinder(0.09, 0.11, 0.3, [c.x0 + 1.25, Y + 1.2, (c.z0 + c.z1) / 2], "#3a2c22", undefined, 10);
  // Shelves of beans and cups on the back wall.
  for (const y of [1.45, 1.85]) inside.box([3.0, 0.04, 0.24], [(c.x0 + c.x1) / 2, Y + y, c.z0 - 0.72], "#8a6545");
  for (let i = 0; i < 9; i++) inside.cylinder(0.05, 0.05, 0.1, [c.x0 + 0.3 + i * 0.33, Y + 1.52, c.z0 - 0.72], i % 2 ? "#f4f2ec" : "#5a7d6e", undefined, 8);
  // Tables for four, round, a chair on every side (the cups are Shops.tsx's, to drink).
  for (const [x, z] of CAFE_TABLES) {
    inside.cylinder(0.38, 0.38, 0.04, [x, Y + 0.74, z], "#c49a6c", undefined, 18);
    inside.cylinder(0.04, 0.05, 0.72, [x, Y + 0.36, z], "#2b2522", undefined, 8);
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const cx = x + ax * 0.58;
      const cz = z + az * 0.58;
      inside.box([0.4, 0.05, 0.4], [cx, Y + 0.44, cz], "#8a6545");
      // Its back, on the side away from the table.
      inside.box(ax ? [0.05, 0.45, 0.38] : [0.38, 0.45, 0.05], [x + ax * 0.79, Y + 0.68, z + az * 0.79], "#8a6545");
      for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) inside.box([0.03, 0.42, 0.03], [cx + lx, Y + 0.21, cz + lz], "#2b2522");
    }
  }
  // Warm pendant lamps over the tables.
  for (const [x, z] of CAFE_TABLES) {
    inside.bar([x, Y + ROOM_HEIGHT - 0.02, z], [x, Y + ROOM_HEIGHT - 0.55, z], 0.008, "#222");
    lit.cylinder(0.08, 0.16, 0.14, [x, Y + ROOM_HEIGHT - 0.6, z], "#ffd79a", undefined, 12);
  }
}

/** The family restaurant: a wide glass front, tables for four in
 *  booths by the window, the kitchen behind its pass, the drink bar. */
function addFamiresu(h: Building, b: Builder, panes: Builder, inside: Builder, lit: Builder, roofs: Builder) {
  const { front, back, out } = frontOf(h);
  const z0 = Math.min(front, back);
  const z1 = Math.max(front, back);
  const xc = (h.x0 + h.x1) / 2;
  addRoom(h, b, panes, inside, [[h.door![1] + 0.4, h.x1 - 0.4]], ROOM_HEIGHT);
  // A band round the top, the restaurant's red, and a shallow roof.
  b.box([h.x1 - h.x0 + 0.1, 0.5, z1 - z0 + 0.1], [xc, Y + ROOM_HEIGHT + 0.25, (z0 + z1) / 2], "#c2523d");
  roof(roofs, h.x0, h.x1, z0, z1, Y + ROOM_HEIGHT + 0.5, h.roof, "#f6efe2");
  // Booths: a table for four, bench seats either side with tall backs.
  for (const [x, z] of DINER_TABLES) {
    inside.box([1.1, 0.05, 0.64], [x, Y + 0.74, z], "#e9e3d6");
    inside.box([0.1, 0.72, 0.1], [x, Y + 0.36, z], "#55504a");
    for (const s of [-1, 1]) {
      const sz = z + s * 0.62;
      inside.box([1.2, 0.42, 0.5], [x, Y + 0.21, sz + s * 0.02], "#b5473a");
      inside.box([1.2, 0.75, 0.14], [x, Y + 0.8, sz + s * 0.3], "#b5473a");
    }
    // Plates, one before each place, clear of each other and of the order
    // tablet at the table's end (a menu stand stood where it does, through it);
    // a water glass and a little cutlery basket.
    for (const dx of [-0.25, 0.25]) {
      inside.cylinder(0.12, 0.1, 0.02, [x + dx, Y + 0.78, z - 0.17], "#ffffff", undefined, 18);
      inside.cylinder(0.12, 0.1, 0.02, [x + dx, Y + 0.78, z + 0.17], "#ffffff", undefined, 18);
    }
    inside.box([0.1, 0.06, 0.14], [x + 0.48, Y + 0.8, z], "#8a6a4a");
    for (const k of [-1, 1]) inside.box([0.006, 0.004, 0.13], [x + 0.46 + k * 0.02, Y + 0.835, z], "#c9ccd0");
    lit.cylinder(0.05, 0.3, 0.12, [x, Y + ROOM_HEIGHT - 0.5, z], "#fff2d0", undefined, 14);
    inside.bar([x, Y + ROOM_HEIGHT - 0.02, z], [x, Y + ROOM_HEIGHT - 0.44, z], 0.008, "#222");
  }
  // The kitchen's pass: a steel shelf, heat lamps, the kitchen behind.
  inside.box([PASS.x1 - PASS.x0, 1.05, PASS.z1 - PASS.z0], [(PASS.x0 + PASS.x1) / 2, Y + 0.52, (PASS.z0 + PASS.z1) / 2], "#cfd3d6");
  inside.box([PASS.x1 - PASS.x0, 0.04, 0.4], [(PASS.x0 + PASS.x1) / 2, Y + 1.4, (PASS.z0 + PASS.z1) / 2], "#b9bec2");
  for (let i = 0; i < 4; i++) lit.box([0.3, 0.05, 0.12], [PASS.x0 + 0.8 + i * 1.7, Y + 1.36, (PASS.z0 + PASS.z1) / 2], "#ffb36b");
  // Plates up, waiting under the heat lamps for the waiter.
  for (let i = 0; i < 4; i++) if (i !== 2) meal(inside, PASS.x0 + 0.8 + i * 1.7, Y + 1.05, (PASS.z0 + PASS.z1) / 2, i % 2 ? "hamburg" : "omurice");
  // The stoves and pots behind the pass.
  const kz = back - out * 0.55;
  inside.box([PASS.x1 - PASS.x0, 0.9, 0.7], [(PASS.x0 + PASS.x1) / 2, Y + 0.45, kz], "#8f9598");
  for (let i = 0; i < 3; i++) inside.cylinder(0.2, 0.18, 0.28, [PASS.x0 + 1.4 + i * 2.0, Y + 1.04, kz], "#c9ccd0", undefined, 14);
  // (The drink bar is its own: DrinkBar in Shops.tsx.)
}

/**
 * A small fishing boat pulled up on the sand, as they are on Shonan's
 * beaches: a real hull (pointed bow rising, a flat transom, white topsides
 * and a red bottom) on wooden skids, its wheelhouse with windows, the
 * outboard tipped up, and the day's gear: nets, buoys, fish crates, a coil
 * of rope, a mast with its lamp.
 */
function addBoat(b: Builder, boat: (typeof BOATS)[number]) {
  const L = 5.2;
  const beam = 1.7;
  const depth = 0.85;
  const base = SAND(boat.x, boat.z) + 0.22;
  const toWorld = new THREE.Matrix4().makeRotationY(boat.yaw).setPosition(boat.x, base, boat.z);
  const p = (dx: number, dy: number, dz: number): Vec3 => {
    const v = new THREE.Vector3(dx, dy, dz).applyMatrix4(toWorld);
    return [v.x, v.y, v.z];
  };
  // The hull, station by station from the transom (z −L/2) to the bow.
  const N = 14;
  const station = (i: number) => {
    const u = i / N;
    const z = -L / 2 + u * L;
    // Full width aft, narrowing to a point at the bow.
    const width = (beam / 2) * (u < 0.55 ? 0.88 + 0.12 * Math.sin((u / 0.55) * (Math.PI / 2)) : Math.sqrt(Math.max(0, 1 - ((u - 0.55) / 0.45) ** 2)));
    const sheer = depth + 0.28 * Math.max(0, (u - 0.5) / 0.5) ** 2;
    const keel = 0.12 * Math.max(0, (u - 0.75) / 0.25) ** 2;
    return { z, width, sheer, chine: depth * 0.42 + keel, keel };
  };
  const top: number[] = [];
  const bottom: number[] = [];
  const quad = (list: number[], a: number[], b2: number[], c: number[], d: number[]) => list.push(...a, ...b2, ...c, ...a, ...c, ...d);
  for (let i = 0; i < N; i++) {
    const s0 = station(i);
    const s1 = station(i + 1);
    for (const side of [-1, 1]) {
      const deck0 = [side * s0.width, s0.sheer, s0.z];
      const deck1 = [side * s1.width, s1.sheer, s1.z];
      const ch0 = [side * s0.width * 0.92, s0.chine, s0.z];
      const ch1 = [side * s1.width * 0.92, s1.chine, s1.z];
      const k0 = [0, s0.keel, s0.z];
      const k1 = [0, s1.keel, s1.z];
      // Wound outward on each side.
      if (side > 0) {
        quad(top, deck0, ch0, ch1, deck1);
        quad(bottom, ch0, k0, k1, ch1);
      } else {
        quad(top, deck0, deck1, ch1, ch0);
        quad(bottom, ch0, ch1, k1, k0);
      }
    }
  }
  // The transom, across the stern.
  const t = station(0);
  quad(top, [t.width, t.sheer, t.z], [-t.width, t.sheer, t.z], [-t.width * 0.92, t.chine, t.z], [t.width * 0.92, t.chine, t.z]);
  bottom.push(t.width * 0.92, t.chine, t.z, -t.width * 0.92, t.chine, t.z, 0, t.keel, t.z);
  const shell = (positions: number[], colour: string, inner?: string) => {
    // The inside, as wound (facing in): the planking you see over the
    // gunwale and from aboard. One-sided, the hull vanished from inside.
    if (inner) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(positions.slice(), 3));
      g.computeVertexNormals();
      g.applyMatrix4(toWorld);
      b.raw(g, inner);
    }
    // The quads above are wound facing in; turn each triangle round to face out.
    for (let i = 0; i < positions.length; i += 9) for (let k = 0; k < 3; k++) [positions[i + 3 + k], positions[i + 6 + k]] = [positions[i + 6 + k], positions[i + 3 + k]];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    g.applyMatrix4(toWorld);
    b.raw(g, colour);
  };
  shell(top, boat.color, "#b59a74");
  shell(bottom, "#9b2f2a");
  // Inside: the deck, a little below the gunwale, and the rubbing strake round it.
  const deck = new THREE.Shape();
  for (let i = 0; i <= N; i++) {
    const st = station(i);
    if (i === 0) deck.moveTo(st.width - 0.06, -st.z);
    else deck.lineTo(Math.max(0.01, st.width - 0.06), -st.z);
  }
  for (let i = N; i >= 0; i--) {
    const st = station(i);
    deck.lineTo(-Math.max(0.01, st.width - 0.06), -st.z);
  }
  const deckGeometry = new THREE.ShapeGeometry(deck).rotateX(-Math.PI / 2).translate(0, depth - 0.14, 0);
  deckGeometry.applyMatrix4(toWorld);
  b.raw(deckGeometry, "#cfc9bc");
  for (let i = 0; i < N; i++) {
    const s0 = station(i);
    const s1 = station(i + 1);
    for (const side of [-1, 1]) b.bar(p(side * s0.width, s0.sheer, s0.z), p(side * s1.width, s1.sheer, s1.z), 0.03, boat.trim, 4);
  }
  // Skids under it, as it was hauled up.
  for (const z of [-1.4, 0.2, 1.6]) b.box([2.2, 0.16, 0.18], p(0, -0.14, z), "#7a6248", [0, boat.yaw, 0]);
  // The wheelhouse: white, a window band, its roof; the mast and its lamp.
  const wz = -0.9;
  b.box([1.05, 0.85, 1.15], p(0, depth + 0.3, wz), "#eef1f3", [0, boat.yaw, 0]);
  b.box([1.07, 0.26, 0.6], p(0, depth + 0.52, wz + 0.25), "#2b3a48", [0, boat.yaw, 0]);
  b.box([1.08, 0.26, 0.02], p(0, depth + 0.52, wz + 0.58), "#2b3a48", [0, boat.yaw, 0]);
  b.box([1.2, 0.06, 1.3], p(0, depth + 0.76, wz), boat.trim, [0, boat.yaw, 0]);
  b.bar(p(0.3, depth + 0.76, wz - 0.3), p(0.3, depth + 2.1, wz - 0.3), 0.025, "#c9ccd0");
  b.bar(p(0, depth + 1.85, wz - 0.3), p(0.6, depth + 1.85, wz - 0.3), 0.015, "#c9ccd0");
  b.raw(new THREE.SphereGeometry(0.05, 8, 6).translate(...p(0.3, depth + 2.14, wz - 0.3)), "#f2c94c");
  // The outboard, tipped up out of the sand.
  b.box([0.32, 0.45, 0.4], p(0, depth + 0.08, -L / 2 - 0.15), "#2b2d30", [0, boat.yaw, 0]);
  b.box([0.08, 0.5, 0.12], p(0, depth - 0.25, -L / 2 - 0.45), "#3a3d42", [0.9, boat.yaw, 0]);
  // The gear: a pile of green net, orange buoys, blue fish crates, a coil of rope.
  b.raw(new THREE.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.1, 0.5, 1.3).translate(...p(0.05, depth - 0.14, 1.05)), "#3f6e4a");
  for (const [x, z] of [
    [0.45, 0.4],
    [-0.4, 0.55],
    [0.3, 1.75],
  ])
    b.raw(new THREE.SphereGeometry(0.11, 10, 8).translate(...p(x, depth - 0.02, z)), "#ff7a2a");
  for (const [x, z] of [
    [-0.42, -0.1],
    [-0.42, 0.25],
  ])
    b.box([0.42, 0.22, 0.3], p(x, depth - 0.03, z), "#2f6fd0", [0, boat.yaw, 0]);
  b.cylinder(0.2, 0.2, 0.08, p(0.42, depth - 0.1, -1.9), "#c9a86a", undefined, 12);
  // A buoy and a rope from the bow to a stake in the sand.
  const bow = station(N);
  b.bar(p(0, bow.sheer - 0.05, bow.z), p(0, -0.2, bow.z + 1.6), 0.012, "#c9a86a");
  b.box([0.08, 0.45, 0.08], p(0, -0.02, bow.z + 1.6), "#7a6248", [0, boat.yaw, 0]);
}

/** The railway: its bed and ballast, sleepers and rails, the fence, the
 *  low wall where the meadow is lower, the platforms with their shelters. */
function addRailway(b: Builder, roofs: Builder, marks: Builder) {
  const length = TRACK.z1 - TRACK.z0;
  const zc = (TRACK.z0 + TRACK.z1) / 2;
  b.box([STRIP.x1 - PLATFORM.x1, 0.04, length], [(PLATFORM.x1 + STRIP.x1) / 2, G + 0.0, zc], "#8a7f72");
  for (let z = TRACK.z0 + 0.3; z < TRACK.z1; z += 0.62) b.box([2.0, 0.08, 0.2], [TRACK.x, G + 0.05, z], "#9e9a92");
  for (const s of [-1, 1]) {
    b.box([0.07, 0.12, length], [TRACK.x + (s * TRACK.gauge) / 2, G + 0.15, zc], "#5d5650");
    b.box([0.05, 0.02, length], [TRACK.x + (s * TRACK.gauge) / 2, G + 0.215, zc], "#b7b9bb");
  }
  // The meadow lies lower: a low concrete wall where the strip stands above it.
  b.box([0.25, 0.7, 34], [STRIP.x0 - 0.12, G - 0.35, 55], "#b9b6ad");
  // The fence: posts and two rails, open where you go through.
  const cuts = [TRACK.z0, ...fenceOpenings().flat(), TRACK.z1];
  for (let i = 0; i < cuts.length; i += 2) {
    const a = cuts[i];
    const c = cuts[i + 1];
    for (let z = a; z <= c; z += 2) b.box([0.06, 1.1, 0.06], [FENCE.x, G + 0.55, z], "#6b7f6a");
    for (const y of [0.45, 1.05]) b.box([0.04, 0.05, c - a], [FENCE.x, G + y, (a + c) / 2], "#6b7f6a");
  }
  STATIONS.forEach((st, i) => {
    const len = st.z1 - st.z0;
    const mid = (st.z0 + st.z1) / 2;
    // The platform: concrete, its yellow tactile line along the edge.
    b.box([PLATFORM.x1 - PLATFORM.x0, 0.06, len], [(PLATFORM.x0 + PLATFORM.x1) / 2, G + 0.03, mid], "#c9c5bc");
    marks.plane(0.25, len, [PLATFORM.x1 - 0.3, G + 0.065, mid], "#f2c42e", [-Math.PI / 2, 0, 0]);
    // The shelter: two posts, a roof, the bench under it, at the platform's far end.
    const sz = SHELTER_Z[i];
    for (const dz of [-1.4, 1.4]) b.box([0.08, 2.5, 0.08], [PLATFORM.x0 + 0.15, G + 1.25, sz + dz], "#7d7f82");
    roofs.box([1.1, 0.06, 3.4], [PLATFORM.x0 + 0.45, G + 2.55, sz], "#3f4652", [0, 0, -0.12]);
    b.box([0.42, 0.06, 1.7], [PLATFORM.x0 + 0.3, G + 0.45, sz], WOOD);
    b.box([0.06, 0.4, 1.7], [PLATFORM.x0 + 0.1, G + 0.7, sz], WOOD);
    for (const dz of [-0.7, 0.7]) b.box([0.38, 0.44, 0.06], [PLATFORM.x0 + 0.3, G + 0.22, sz + dz], "#7d7f82");
    // The station sign's two legs (the sign itself is drawn with its words).
    for (const dz of [-0.75, 0.75]) b.box([0.06, 1.9, 0.06], [PLATFORM.x0 + 0.25, G + 0.95, mid - 2.5 + dz], "#7d7f82");
  });
}

/**
 * A saisen-bako, the offering box before a shrine or a temple's hall: a
 * wooden chest standing out in front, its top a row of slanted slats the
 * coins drop between, iron bands at its corners and edges, and 賽銭 on its
 * front. Built facing +z; one geometry for both boxes.
 */
function offeringBoxGeometry() {
  const b = new Builder();
  const W = 0.96;
  const H = 0.7;
  const D = 0.62;
  // The chest: legs, the body, a lip round the top.
  for (const [x, z] of [[-W / 2 + 0.06, -D / 2 + 0.06], [W / 2 - 0.06, -D / 2 + 0.06], [-W / 2 + 0.06, D / 2 - 0.06], [W / 2 - 0.06, D / 2 - 0.06]] as [number, number][])
    b.box([0.1, 0.1, 0.1], [x, 0.05, z], "#3a2a1d");
  b.box([W, H - 0.16, D], [0, 0.1 + (H - 0.16) / 2, 0], "#8d5f38");
  // Its planks: dark seams across the front, back and sides, a darker plinth.
  for (let i = 1; i < 4; i++) {
    const y = 0.1 + (i * (H - 0.16)) / 4;
    b.box([W + 0.004, 0.012, D + 0.004], [0, y, 0], "#4a3020");
  }
  b.box([W + 0.02, 0.06, D + 0.02], [0, 0.13, 0], "#5a3c26");
  // Vertical battens either side of the front plate.
  for (const x of [-0.3, 0.3]) b.box([0.05, H - 0.22, 0.02], [x, 0.1 + (H - 0.16) / 2, D / 2 + 0.01], "#6b4428");
  b.box([W + 0.06, 0.06, D + 0.06], [0, H - 0.03, 0], "#5a3c26");
  // The slats across the top, each tilted, the dark inside showing between.
  b.box([W - 0.08, 0.02, D - 0.08], [0, H - 0.14, 0], "#140d08");
  const n = 7;
  for (let i = 0; i < n; i++) b.box([W - 0.1, 0.035, (D - 0.1) / n - 0.02], [0, H - 0.05, -D / 2 + 0.05 + (i + 0.5) * ((D - 0.1) / n)], "#8a6040", [0.55, 0, 0]);
  // Iron bands: up each corner, round the top and the foot.
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) b.box([0.05, H - 0.1, 0.05], [x, 0.1 + (H - 0.1) / 2, z], "#2b2d30");
  for (const y of [0.14, H - 0.08]) {
    b.box([W + 0.02, 0.035, 0.02], [0, y, D / 2 + 0.005], "#2b2d30");
    b.box([W + 0.02, 0.035, 0.02], [0, y, -D / 2 - 0.005], "#2b2d30");
  }
  // Studs along the bands.
  for (let i = 0; i < 6; i++) b.cylinder(0.015, 0.015, 0.02, [-W / 2 + 0.1 + i * ((W - 0.2) / 5), H - 0.08, D / 2 + 0.02], "#c9a54a", [Math.PI / 2, 0, 0], 6);
  return b.build();
}

/** The front's plate: 賽銭 in gold on dark wood. */
function saisenPlate() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#3a2618";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#c9a54a";
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#e3c172";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 76px ${FONT}`;
    ctx.fillText("賽銭", w / 2, h / 2 + 4);
  });
}

/** The fortunes' little shrine-side stand: a wooden counter under a gabled
 *  hood, and on it the red hexagonal shaker (御神籤, a hole in its top for the
 *  numbered stick), the cabinet of numbered drawers the fortune is taken
 *  from, the coin box with its slot, and the price on a board. Built facing
 *  −z, the way the shrine's visitors come up to it. */
function OmikujiStand({ position, onClick }: { position: [number, number, number]; onClick: () => void }) {
  const parts = useMemo(() => {
    const b = new Builder();
    const red = new Builder();
    // The counter: legs, a top, a front panel; a hood over it on two posts.
    for (const x of [-0.32, 0.32]) for (const z of [-0.16, 0.16]) b.box([0.05, 0.9, 0.05], [x, 0.45, z], "#4a301c");
    b.box([0.74, 0.04, 0.42], [0, 0.92, 0], "#6b4527");
    b.box([0.7, 0.5, 0.02], [0, 0.6, -0.18], "#5a3a22");
    b.box([0.7, 0.03, 0.36], [0, 0.32, 0], "#5a3a22");
    for (const x of [-0.34, 0.34]) b.box([0.05, 0.85, 0.05], [x, 1.35, 0.17], "#4a301c");
    for (const s of [-1, 1]) b.box([0.86, 0.025, 0.34], [0, 1.83, 0.03 + s * 0.12], "#3c3a38", [s * 0.5, 0, 0]);
    b.box([0.88, 0.06, 0.06], [0, 1.9, 0.03], "#2c2f33");
    // The drawers' cabinet at the back, its feet; the coin box, its slot.
    b.box([0.5, 0.36, 0.16], [0.02, 1.12, 0.1], "#6b4527");
    b.box([0.16, 0.12, 0.13], [0.25, 1.0, -0.08], "#5a3a22");
    b.box([0.07, 0.005, 0.012], [0.25, 1.06, -0.08], "#111111");
    // The shaker: six-sided, red lacquer, black bands top and foot, its hole.
    // (Turned a twelfth, so a flat side, not an edge, faces you for its label.)
    const flatOn: Vec3 = [0, Math.PI / 6, 0];
    red.cylinder(0.075, 0.075, 0.3, [-0.2, 1.09, -0.07], "#b8302b", flatOn, 6);
    b.cylinder(0.078, 0.078, 0.025, [-0.2, 0.955, -0.07], "#1d1a18", flatOn, 6);
    b.cylinder(0.078, 0.078, 0.025, [-0.2, 1.235, -0.07], "#1d1a18", flatOn, 6);
    b.cylinder(0.012, 0.012, 0.005, [-0.2, 1.25, -0.07], "#0b0b0b", undefined, 8);
    // A stick poking out, as if just shaken.
    b.box([0.008, 0.06, 0.004], [-0.2, 1.27, -0.07], "#e8d9b0", [0, 0, 0.2]);
    const label = canvasTexture(128, 256, (ctx, w, h) => {
      ctx.fillStyle = "#f1e6cf";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#8a2a24";
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = "#1d1a18";
      ctx.font = `900 54px ${FONT}`;
      ctx.textAlign = "center";
      ["御", "神", "籤"].forEach((ch, i) => ctx.fillText(ch, w / 2, 72 + i * 66));
    });
    const drawers = canvasTexture(256, 192, (ctx, w, h) => {
      ctx.fillStyle = "#5a3a22";
      ctx.fillRect(0, 0, w, h);
      const nums = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 4; c++) {
          const x = 8 + c * 61;
          const y = 8 + r * 61;
          ctx.fillStyle = "#7a5432";
          ctx.fillRect(x, y, 55, 55);
          ctx.fillStyle = "#f1e6cf";
          ctx.fillRect(x + 12, y + 8, 31, 24);
          ctx.fillStyle = "#1d1a18";
          ctx.font = `800 ${nums[r * 4 + c].length > 1 ? 15 : 20}px ${FONT}`;
          ctx.textAlign = "center";
          ctx.fillText(nums[r * 4 + c], x + 27.5, y + 27);
          ctx.fillStyle = "#c9a54a";
          ctx.beginPath();
          ctx.arc(x + 27.5, y + 44, 4, 0, Math.PI * 2);
          ctx.fill();
        }
    });
    const sign = canvasTexture(256, 160, (ctx, w, h) => {
      ctx.fillStyle = "#f4efe2";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#b8302b";
      ctx.fillRect(0, 0, w, 10);
      ctx.fillRect(0, h - 10, w, 10);
      ctx.fillStyle = "#1d1a18";
      ctx.textAlign = "center";
      ctx.font = `900 46px ${FONT}`;
      ctx.fillText("おみくじ", w / 2, 62);
      ctx.font = `800 30px ${FONT}`;
      ctx.fillText("一回 百円", w / 2, 102);
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText("Fortune · ¥100", w / 2, 136);
    });
    const flat = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
    return { wood: b.build(), red: red.build(), label, drawers, sign, labelMat: flat(label), drawersMat: flat(drawers), signMat: flat(sign), paint: paint(), lacquer: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.05 }) };
  }, []);
  useEffect(
    () => () => {
      for (const g of [parts.wood, parts.red]) g.dispose();
      for (const t of [parts.label, parts.drawers, parts.sign]) t.dispose();
      for (const m of [parts.labelMat, parts.drawersMat, parts.signMat, parts.paint, parts.lacquer]) m.dispose();
    },
    [parts]
  );
  return (
    <Clickable onClick={onClick}>
      <group position={position}>
        <mesh geometry={parts.wood} material={parts.paint} castShadow receiveShadow />
        <mesh geometry={parts.red} material={parts.lacquer} castShadow />
        {/* The shaker's label, on the face toward you. */}
        <mesh position={[-0.2, 1.09, -0.07 - 0.0655]} rotation={[0, Math.PI, 0]} material={parts.labelMat}>
          <planeGeometry args={[0.07, 0.2]} />
        </mesh>
        <mesh position={[0.02, 1.12, 0.1 - 0.081]} rotation={[0, Math.PI, 0]} material={parts.drawersMat}>
          <planeGeometry args={[0.48, 0.34]} />
        </mesh>
        <mesh position={[0, 0.6, -0.192]} rotation={[0, Math.PI, 0]} material={parts.signMat}>
          <planeGeometry args={[0.42, 0.26]} />
        </mesh>
      </group>
    </Clickable>
  );
}

function OfferingBox({ position, facing, geometry, grain, plate }: { position: [number, number, number]; facing: number; geometry: THREE.BufferGeometry; grain: THREE.Material; plate: THREE.Material }) {
  return (
    <group position={position} rotation={[0, facing, 0]}>
      <mesh geometry={geometry} material={grain} castShadow receiveShadow />
      <mesh position={[0, 0.4, 0.334]} material={plate}>
        <planeGeometry args={[0.5, 0.25]} />
      </mesh>
    </group>
  );
}

/** The temple, Seikai-ji: a roofed gate, the bronze incense burner, the main
 *  hall up on its stone base, and pines. */
function addTemple(b: Builder, roofs: Builder) {
  const z = TEMPLE.z;
  const base = floorHeightAt(TEMPLE.hallX, z);
  // The gate.
  const gb = floorHeightAt(TEMPLE.gateX, z);
  for (const dz of [-1.5, 1.5]) b.cylinder(0.17, 0.19, 3.2, [TEMPLE.gateX, gb + 1.6, z + dz], TEMPLE_WOOD, undefined, 10);
  b.box([0.4, 0.3, 3.6], [TEMPLE.gateX, gb + 3.0, z], TEMPLE_WOOD);
  roof(roofs, TEMPLE.gateX - 1.0, TEMPLE.gateX + 1.0, z - 2.1, z + 2.1, gb + 3.15, "#3c3a38", TEMPLE_WOOD);
  // The terrace: dressed stone up from the slope, a coping round its top.
  const yard = TEMPLE_YARD;
  const low = Math.min(floorHeightAt(yard.x1, yard.z0), floorHeightAt(yard.x1, yard.z1), TEMPLE_STAIR.foot) - 0.3;
  b.box([yard.x1 - yard.x0, yard.y - low, yard.z1 - yard.z0], [(yard.x0 + yard.x1) / 2, (yard.y + low) / 2, (yard.z0 + yard.z1) / 2], "#8f8b82");
  b.box([yard.x1 - yard.x0 + 0.1, 0.08, yard.z1 - yard.z0 + 0.1], [(yard.x0 + yard.x1) / 2, yard.y - 0.03, (yard.z0 + yard.z1) / 2], "#b3ab98");
  // The stair down to the gate: a step every 20 cm or so, each solid to the ground.
  const st = TEMPLE_STAIR;
  const steps = Math.max(1, Math.round((yard.y - st.foot) / 0.2));
  for (let i = 0; i < steps; i++) {
    const x0 = st.x0 + (i * (st.x1 - st.x0)) / steps;
    const top = yard.y + ((st.foot - yard.y) * (i + 1)) / steps;
    b.box([(st.x1 - st.x0) / steps + 0.01, top - low, st.z1 - st.z0], [x0 + (st.x1 - st.x0) / steps / 2, (top + low) / 2, z], "#a8a49b");
  }
  for (const side of [st.z0 - 0.12, st.z1 + 0.12]) b.bar([st.x0, yard.y + 0.1, side], [st.x1, st.foot + 0.1, side], 0.12, "#8f8b82", 4);
  // Stones from the stair's top across the yard to the hall's steps.
  for (let x = yard.x1 - 0.5; x > TEMPLE_STEPS.x1 + 0.2; x -= 0.75) b.box([0.6, 0.04, 1.0], [x, yard.y + 0.02, z], "#a8a49b");
  // The incense burner, to one side of the way: a bronze bowl on legs, a little roof over it.
  const bb = yard.y;
  const bz = TEMPLE.burnerZ;
  b.cylinder(0.45, 0.32, 0.4, [TEMPLE.burnerX, bb + 0.75, bz], "#4e4a3e", undefined, 14);
  for (const a of [0, 2.1, 4.2]) b.box([0.08, 0.6, 0.08], [TEMPLE.burnerX + Math.cos(a) * 0.3, bb + 0.3, bz + Math.sin(a) * 0.3], "#3f3b32");
  for (const a of [0.8, 2.4, 3.9, 5.5]) b.box([0.06, 0.8, 0.06], [TEMPLE.burnerX + Math.cos(a) * 0.4, bb + 1.35, bz + Math.sin(a) * 0.4], "#3f3b32");
  b.cylinder(0.0, 0.62, 0.35, [TEMPLE.burnerX, bb + 1.9, bz], "#3f3b32", undefined, 8);
  addHall(b, roofs, base);
  // Steps up to the verandah: solid stone from the ground, out from the base.
  const tread = (TEMPLE_STEPS.x1 - TEMPLE_STEPS.x0) / TEMPLE_STEPS.tops.length;
  TEMPLE_STEPS.tops.forEach((top, i) => b.box([tread + 0.02, top, 1.6], [TEMPLE_STEPS.x0 + (i + 0.5) * tread, base + top / 2, z], "#a8a49b"));
  // The bench, pines.
  b.box([1.8, 0.06, 0.42], [TEMPLE_BENCH.x, yard.y + 0.45, TEMPLE_BENCH.z], WOOD);
  for (const dx of [-0.7, 0.7]) b.box([0.06, 0.44, 0.38], [TEMPLE_BENCH.x + dx, yard.y + 0.22, TEMPLE_BENCH.z], WOOD_DARK);
  for (const [dx, dz, sc] of [
    [3.2, 4.2, 1],
    [4.5, -4.4, 0.85],
    [-4.6, 4.0, 1.1],
  ] as [number, number, number][]) {
    const x = TEMPLE.hallX + dx;
    const pz = z + dz;
    const py = floorHeightAt(x, pz);
    b.bar([x, py, pz], [x + 0.35 * sc, py + 2.6 * sc, pz], 0.13 * sc, "#5b4433", 6);
    for (const [h, r] of [
      [2.3, 1.3],
      [3.0, 1.0],
      [3.6, 0.7],
    ])
      b.cylinder(r * 0.6 * sc, r * sc, 0.45 * sc, [x + 0.35 * sc, py + h * sc, pz], "#2f4f35", undefined, 9);
  }
}

/**
 * Seikai-ji's main hall: a stone base, a raised floor and verandah with its
 * railing, white walls framed in dark posts and tie-beams, shōji across its
 * front and in its sides (their paper glows after dark: LineLights.tsx), its
 * doors open on a lit altar, and a great roof: its eaves lined in boards and
 * rafters, its gable framed in timber and hung with the temple's plaque.
 * Before the doors, the purple curtain with the temple's crest, and the gong
 * with its rope over the offering box. All in the town's one mesh.
 */
function addHall(b: Builder, roofs: Builder, base: number) {
  const H = TEMPLE.hallX;
  const z = TEMPLE.z;
  const DARK = "#2a1d15";
  const GOLD = "#c9a24a";
  const PURPLE = "#4a2a6a";
  b.box([5.0, 0.6, 5.6], [H - 0.35, base + 0.3, z], "#9d9a92");
  // The verandah, deep enough at the front for the offering box to stand on.
  b.box([4.6, 0.12, 4.8], [H - 0.25, base + 0.66, z], TEMPLE_WOOD);
  // The walls: the hall behind, and either side of the doors an alcove's
  // depth, a lintel over them; the alcove lined in dark wood.
  b.box([2.4, 2.4, 4.0], [H - 1.05, base + 1.92, z], TEMPLE_WHITE);
  for (const k of [-1, 1]) b.box([1.0, 2.4, 1.35], [H + 0.65, base + 1.92, z + k * 1.325], TEMPLE_WHITE);
  b.box([1.0, 0.4, 1.32], [H + 0.65, base + 2.92, z], TEMPLE_WHITE);
  b.box([0.02, 2.0, 1.28], [H + 0.16, base + 1.72, z], DARK);
  for (const k of [-1, 1]) b.box([1.0, 2.0, 0.02], [H + 0.65, base + 1.72, z + k * 0.64], "#3a2618");
  b.box([1.0, 0.02, 1.28], [H + 0.65, base + 2.71, z], "#3a2618");
  // Over the doors, a wooden transom like those over the shōji either side.
  b.box([0.035, 0.28, 1.3], [H + 1.168, base + 2.86, z], TEMPLE_WOOD);
  for (let k = -3; k <= 3; k++) b.box([0.05, 0.22, 0.02], [H + 1.17, base + 2.86, z + k * 0.16], "#2a1d15");
  // The doors, lattice leaves folded back against the alcove's sides.
  for (const k of [-1, 1]) {
    b.box([0.6, 1.95, 0.04], [H + 0.82, base + 1.72, z + k * 0.6], TEMPLE_WOOD);
    for (let y = 0.95; y < 2.6; y += 0.3) b.box([0.62, 0.03, 0.05], [H + 0.82, base + y, z + k * 0.6], DARK);
  }
  b.box([1.0, 0.04, 1.3], [H + 0.65, base + 0.74, z], DARK);
  // The altar: a black-lacquered dais, banded red and edged in gold; the
  // Buddha on a lotus, a halo behind; a gilt canopy over; tall candlesticks
  // before it (their flames: LineLights.tsx); a bowl of incense.
  const ax = TEMPLE_ALTAR.x;
  b.box([0.42, 0.5, 1.0], [ax, base + 0.97, z], "#1d1512");
  b.box([0.43, 0.06, 1.01], [ax, base + 1.0, z], "#8a2a24");
  b.box([0.48, 0.05, 1.06], [ax, base + 1.245, z], GOLD);
  b.cylinder(0.17, 0.22, 0.12, [ax, base + 1.33, z], GOLD, undefined, 12);
  // Seated: its lap crossed on the lotus, its body, its shoulders under the robe.
  b.cylinder(0.19, 0.21, 0.1, [ax, base + 1.44, z], "#d4a94a", undefined, 14);
  b.cylinder(0.1, 0.13, 0.26, [ax, base + 1.6, z], "#d4a94a", undefined, 12);
  b.raw(new THREE.SphereGeometry(0.13, 12, 8).scale(0.8, 0.55, 1).translate(ax, base + 1.71, z), "#d4a94a");
  b.raw(new THREE.SphereGeometry(0.085, 12, 8).translate(ax, base + 1.84, z), "#d4a94a");
  b.raw(new THREE.SphereGeometry(0.04, 8, 6).translate(ax, base + 1.94, z), "#d4a94a");
  b.cylinder(0.34, 0.34, 0.02, [ax - 0.12, base + 1.74, z], "#b08a35", [0, 0, Math.PI / 2], 20);
  b.cylinder(0.26, 0.26, 0.05, [H + 0.5, base + 2.62, z], GOLD, undefined, 8);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.box([0.015, 0.16, 0.015], [H + 0.5 + Math.cos(a) * 0.25, base + 2.5, z + Math.sin(a) * 0.25], GOLD);
  }
  for (const [cx, cz] of TEMPLE_ALTAR.candles) {
    b.cylinder(0.08, 0.1, 0.04, [cx, base + 0.74, cz], "#8a6a2e", undefined, 10);
    b.cylinder(0.015, 0.02, 0.92, [cx, base + 1.2, cz], "#8a6a2e", undefined, 8);
    b.cylinder(0.06, 0.03, 0.03, [cx, base + 1.67, cz], "#8a6a2e", undefined, 10);
    b.cylinder(0.022, 0.022, 0.1, [cx, base + 1.73, cz], "#f4efe2", undefined, 8);
  }
  b.box([0.3, 0.4, 0.45], [H + 0.8, base + 0.92, z], "#1d1512");
  b.cylinder(0.08, 0.06, 0.07, [H + 0.8, base + 1.155, z], "#4e4a3e", undefined, 10);
  // Posts: the front's four, and down each side and across the back, with a
  // bracket block on each that the eaves' beam rests on.
  const posts: [number, number][] = [
    ...[-2.0, -0.7, 0.7, 2.0].map((dz): [number, number] => [H + 1.2, z + dz]),
    ...[-1, 1].flatMap((k) => [-2.2, -1.05, 0.1].map((dx): [number, number] => [H + dx, z + k * 2.0])),
    ...[-0.7, 0.7].map((dz): [number, number] => [H - 2.25, z + dz]),
  ];
  for (const [px, pz] of posts) {
    b.box([0.16, 2.5, 0.16], [px, base + 1.95, pz], TEMPLE_WOOD);
    b.box([0.2, 0.06, 0.2], [px, base + 0.75, pz], DARK);
    b.box([0.22, 0.12, 0.22], [px, base + 3.1, pz], DARK);
  }
  // Tie-beams round the sides and back, low and high; a wainscot of boards under the low one.
  for (const k of [-1, 1]) {
    for (const y of [1.0, 2.45]) b.box([3.42, 0.1, 0.05], [H - 0.55, base + y, z + k * 2.0], TEMPLE_WOOD);
    b.box([3.42, 0.26, 0.03], [H - 0.55, base + 0.85, z + k * 2.005], TEMPLE_WOOD);
  }
  for (const y of [1.0, 2.45]) b.box([0.05, 0.1, 4.02], [H - 2.25, base + y, z], TEMPLE_WOOD);
  b.box([0.03, 0.26, 4.02], [H - 2.255, base + 0.85, z], TEMPLE_WOOD);
  // The shōji's lattice and frames (their paper: LineLights.tsx), a wooden
  // panel under each at the front, and a transom over.
  for (const w of TEMPLE_SHOJI) {
    const [a0, a1] = w.along;
    const [y0, y1] = w.y;
    const out = w.facing === "-z" ? -1 : 1;
    const along = w.facing === "+x" ? "z" : "x";
    const put = (a: number, y: number, len: number, tall: number, depth: number, color: string) => {
      if (along === "z") b.box([depth, tall, len], [w.at + depth / 2 - 0.005, base + y, a], color);
      else b.box([len, tall, depth], [a, base + y, w.at + out * (depth / 2 - 0.005)], color);
    };
    const mid = (a0 + a1) / 2;
    const len = a1 - a0;
    for (let i = 1; i < 5; i++) put(a0 + (len * i) / 5, (y0 + y1) / 2, 0.022, y1 - y0, 0.03, TEMPLE_WOOD);
    const rows = Math.round((y1 - y0) / 0.3);
    for (let i = 1; i < rows; i++) put(mid, y0 + ((y1 - y0) * i) / rows, len, 0.022, 0.03, TEMPLE_WOOD);
    put(mid, y0 - 0.03, len + 0.08, 0.06, 0.05, DARK);
    put(mid, y1 + 0.03, len + 0.08, 0.06, 0.05, DARK);
    for (const a of [a0 - 0.02, a1 + 0.02]) put(a, (y0 + y1) / 2, 0.05, y1 - y0 + 0.12, 0.05, DARK);
    if (w.facing === "+x") {
      put(mid, (0.72 + y0 - 0.06) / 2, len, y0 - 0.06 - 0.72, 0.035, TEMPLE_WOOD);
      put(mid, 2.79, len, 0.38, 0.035, TEMPLE_WOOD);
      for (let i = 1; i < 8; i++) put(a0 + (len * i) / 8, 2.79, 0.02, 0.3, 0.05, DARK);
    }
  }
  // The beam across the front, the purple curtain hung from it with the
  // temple's crest, white cords at its ends.
  b.box([0.1, 0.2, 4.2], [H + 1.2, base + 3.1, z], TEMPLE_WOOD);
  b.box([0.02, 0.24, 4.14], [H + 1.265, base + 2.88, z], PURPLE);
  for (let k = -5; k <= 5; k++) b.box([0.03, 0.24, 0.03], [H + 1.27, base + 2.88, z + k * 0.37], "#3a1f55");
  for (const dz of [-1.35, 0, 1.35]) {
    b.cylinder(0.085, 0.085, 0.012, [H + 1.282, base + 2.88, z + dz], "#f4efe2", [0, 0, Math.PI / 2], 16);
    b.cylinder(0.05, 0.05, 0.014, [H + 1.284, base + 2.88, z + dz], PURPLE, [0, 0, Math.PI / 2], 12);
  }
  for (const k of [-1, 1]) b.bar([H + 1.28, base + 2.98, z + k * 2.07], [H + 1.28, base + 2.5, z + k * 2.07], 0.012, "#f4efe2", 6);
  // The roof, and under its eaves (which were bare white): a soffit of dark
  // boards, joists across it, and the rafters out under the eaves' slope.
  const x0 = H - 2.8;
  const x1 = H + 1.9;
  const top = base + 3.2;
  roof(roofs, x0, x1, z - 2.9, z + 2.9, top, "#3c3a38", TEMPLE_WHITE);
  b.box([x1 - x0, 0.03, 5.8], [(x0 + x1) / 2, top - 0.015, z], "#4a3220");
  for (let x = x0 + 0.15; x < x1; x += 0.3) b.box([0.05, 0.05, 5.7], [x, top - 0.055, z], "#3a2618");
  const run = 2.9 + EAVE;
  const ridge = top + 2.9 * Math.tan(PITCH) + 0.04;
  const length = run / Math.cos(PITCH);
  for (const s of [-1, 1]) {
    const a = s * PITCH;
    const cy = ridge - (run / 2) * Math.tan(PITCH) - 0.08 * Math.cos(a);
    const cz = z + s * (run / 2) - 0.08 * Math.sin(a);
    for (let x = x0 - 0.2; x <= x1 + 0.2 + 1e-6; x += 0.3) b.box([0.06, 0.07, length - 0.1], [x, cy, cz], "#3a2618", [a, 0, 0]);
    // The bargeboards down each gable's edges, front and back.
    for (const gx of [x0 - 0.27, x1 + 0.27]) b.box([0.05, 0.22, length], [gx, ridge - (run / 2) * Math.tan(PITCH) - 0.05 * Math.cos(a), z + s * (run / 2) - 0.05 * Math.sin(a)], TEMPLE_WOOD, [a, 0, 0]);
  }
  // The front gable's timbers: a tie-beam across its foot, a shorter one
  // higher, struts between; the hanging board under the ridge with a gold
  // crest; and the plaque, between the beams (its lettering: LineLights.tsx).
  const gx = x1 + 0.025;
  b.box([0.04, 0.14, 4.8], [gx, top + 0.07, z], TEMPLE_WOOD);
  b.box([0.04, 0.12, 1.8], [gx, top + 0.77, z], TEMPLE_WOOD);
  for (const dz of [-0.62, 0.62]) b.box([0.04, 0.58, 0.1], [gx, top + 0.42, z + dz], TEMPLE_WOOD);
  b.box([0.04, 0.24, 0.4], [gx + 0.005, top + 1.02, z], TEMPLE_WOOD);
  b.cylinder(0.07, 0.07, 0.01, [gx + 0.03, top + 1.02, z], GOLD, [0, 0, Math.PI / 2], 12);
  // (Its gold frame stands a centimetre behind the board's face, not level with it.)
  b.box([0.05, 0.46, 0.94], [gx, top + 0.42, z], GOLD);
  b.box([0.04, 0.4, 0.88], [gx + 0.015, top + 0.42, z], DARK);
  // The gong, hung from a bracket out of the eaves before the doors, and
  // its rope in red, white and purple down over the offering box.
  const gong: Vec3 = [H + 1.98, base + 2.78, z];
  b.box([0.34, 0.08, 0.08], [H + 1.9, top - 0.06, z], TEMPLE_WOOD);
  for (const dz of [-0.12, 0.12]) b.bar([gong[0], top - 0.1, z + dz], [gong[0], gong[1] + 0.14, z + dz * 0.5], 0.008, "#3a3226", 4);
  b.cylinder(0.21, 0.21, 0.11, gong, "#7a6436", [0, 0, Math.PI / 2], 18);
  b.cylinder(0.15, 0.15, 0.115, gong, "#5a4a2e", [0, 0, Math.PI / 2], 18);
  b.box([0.12, 0.02, 0.3], [gong[0], gong[1] - 0.05, z], "#2a2216");
  const colors = ["#b8302b", "#f4efe2", PURPLE];
  for (let i = 0; i < 12; i++) {
    const y = gong[1] - 0.24 - i * 0.12;
    b.cylinder(0.032, 0.032, 0.12, [gong[0], y, z], colors[i % 3], undefined, 8);
  }
  b.cylinder(0.02, 0.07, 0.22, [gong[0], gong[1] - 0.24 - 12 * 0.12 + 0.02, z], "#b8302b", undefined, 8);
  // The verandah's railing: down its sides and along its front either side
  // of the steps; posts with bronze caps, a top rail and a middle one.
  const vy = base + 0.72;
  const railFront = H + 2.0;
  const railBack = H - 2.5;
  const rails: [Vec3, Vec3][] = [];
  for (const k of [-1, 1]) {
    rails.push([[railBack, vy, z + k * 2.35], [railFront, vy, z + k * 2.35]]);
    rails.push([[railFront, vy, z + k * 0.85], [railFront, vy, z + k * 2.35]]);
  }
  for (const [p, q] of rails) {
    for (const [h, r] of [[0.5, 0.025], [0.25, 0.015]] as const) b.bar([p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], r, TEMPLE_WOOD, 6);
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 0.9));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = p[0] + (q[0] - p[0]) * t;
      const pz = p[2] + (q[2] - p[2]) * t;
      b.box([0.06, 0.55, 0.06], [x, vy + 0.275, pz], TEMPLE_WOOD);
      if (i === 0 || i === n) b.raw(new THREE.SphereGeometry(0.045, 8, 6).translate(x, vy + 0.6, pz), "#7a6436");
    }
  }
}

function addFish(h: Building, b: Builder, cloth: Builder) {
  const { front, out } = frontOf(h);
  const xc = (h.x0 + h.x1) / 2;
  // Open-fronted: the shutter rolled up, the shop dark behind.
  b.box([h.x1 - h.x0 - 0.3, 2.3, 0.05], [xc, Y + 1.25, front - out * 0.9], "#2b2522");
  b.box([h.x1 - h.x0, 0.32, 0.12], [xc, Y + 2.55, front + out * 0.03], "#8e9396");
  // A blue and white striped awning.
  for (let i = 0; i < 8; i++) {
    const x = h.x0 + ((i + 0.5) * (h.x1 - h.x0)) / 8;
    cloth.box([(h.x1 - h.x0) / 8, 0.04, 1.0], [x, Y + 2.38, front + out * 0.48], i % 2 ? "#ffffff" : "#2f6fd0", [out * 0.28, 0, 0]);
  }
  // The display: boxes of ice and fish on a table out front.
  b.box([h.x1 - h.x0 - 0.6, 0.75, 0.8], [xc, Y + 0.38, front + out * 0.2], "#6d6a64");
  for (let i = 0; i < 4; i++) {
    const x = h.x0 + 0.7 + i * ((h.x1 - h.x0 - 1.4) / 3);
    b.box([0.68, 0.16, 0.5], [x, Y + 0.83, front + out * 0.2], "#f4f4f2");
    b.box([0.6, 0.04, 0.42], [x, Y + 0.91, front + out * 0.2], "#dde9ef");
    for (let k = 0; k < 3; k++) {
      const fish = new THREE.SphereGeometry(0.06, 8, 5);
      fish.scale(2.6, 0.55, 0.8);
      fish.rotateY(0.3 * (k - 1));
      fish.translate(x - 0.18 + k * 0.18, Y + 0.95, front + out * (0.12 + 0.08 * (k % 2)));
      b.raw(fish, k % 2 ? "#a9b4bd" : "#c9d2d8");
    }
  }
}

function addSurf(h: Building, b: Builder) {
  const { front, out } = frontOf(h);
  const xc = (h.x0 + h.x1) / 2;
  // A wooden deck, a wide opening, surfboards leaning by the door.
  b.box([h.x1 - h.x0 + 0.2, 0.1, 0.55], [xc, Y + 0.05, front + out * 0.27], "#a57d55");
  b.box([h.x1 - h.x0 - 1.2, 2.1, 0.05], [xc - 0.3, Y + 1.25, front + out * 0.01], "#1f2a30");
  const colors = ["#f2c14e", "#ef6f5c", "#ffffff", "#4fb3d9", "#9ad16b"];
  colors.forEach((color, i) => {
    const board = new THREE.SphereGeometry(0.5, 14, 8);
    board.scale(0.27, 1.0 + (i % 2) * 0.25, 0.045);
    board.rotateX(out * 0.18);
    board.translate(h.x0 + 0.5 + i * 0.4, Y + 1.15, front + out * 0.22);
    b.raw(board, color);
  });
}

function addKonbini(h: Building, b: Builder, glass: Builder, inside: Builder, lit: Builder, panes: Builder) {
  const { front, back } = frontOf(h);
  const xc = (h.x0 + h.x1) / 2;
  const zc = (front + back) / 2;
  const w = h.x1 - h.x0;
  const d = h.depth;
  const H = KONBINI_HEIGHT;
  // Walls: back and sides solid; the front all glass between white mullions.
  b.box([0.2, H, d], [h.x0 + 0.1, Y + H / 2, zc], h.wall);
  b.box([0.2, H, d], [h.x1 - 0.1, Y + H / 2, zc], h.wall);
  b.box([w, H, 0.2], [xc, Y + H / 2, back + 0.1], h.wall);
  b.box([w + 0.3, 0.3, d + 0.3], [xc, Y + H + 0.15, zc], "#dcdedb");
  // The fascia and the grey plinth under the glass run a centimetre past
  // the side walls (flush, their ends and the walls' faces flickered).
  b.box([w + 0.02, 0.6, 0.22], [xc, Y + H - 0.3, front - 0.1], h.wall);
  b.box([w + 0.02, 0.25, 0.22], [xc, Y + 0.12, front - 0.1], "#9a9c9a");
  // The mullions, but none standing in the open doorway: a post at each of its edges instead.
  for (let x = h.x0 + 0.1; x <= h.x1 - 0.05; x += w / 6) {
    if (x > KONBINI_DOOR.x0 - 0.05 && x < KONBINI_DOOR.x1 + 0.05) continue;
    b.box([0.08, H - 0.6, 0.12], [x, Y + (H - 0.6) / 2, front - 0.06], "#f4f5f2");
  }
  for (const x of [KONBINI_DOOR.x0 - 0.04, KONBINI_DOOR.x1 + 0.04]) b.box([0.08, H - 0.6, 0.12], [x, Y + (H - 0.6) / 2, front - 0.06], "#f4f5f2");
  // The panes, either side of the door (the door's own two leaves, open).
  panes.plane(KONBINI_DOOR.x0 - h.x0 - 0.2, H - 0.85, [(h.x0 + 0.1 + KONBINI_DOOR.x0) / 2, Y + 0.25 + (H - 0.85) / 2, front - 0.08], "#ffffff");
  panes.plane(h.x1 - 0.1 - KONBINI_DOOR.x1, H - 0.85, [(KONBINI_DOOR.x1 + h.x1 - 0.1) / 2, Y + 0.25 + (H - 0.85) / 2, front - 0.08], "#ffffff");
  for (const x of [KONBINI_DOOR.x0 - 0.36, KONBINI_DOOR.x1 + 0.36]) panes.plane(0.7, 2.1, [x, Y + 1.15, front - 0.14], "#ffffff");
  // Inside: a light floor, the ceiling, its lights.
  inside.plane(w - 0.4, d - 0.4, [xc, Y + 0.012, zc], "#e8e9e6", [-Math.PI / 2, 0, 0]);
  inside.plane(w - 0.4, d - 0.4, [xc, Y + H - 0.62, zc], "#f6f6f3", [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) lit.plane(0.5, 2.0, [h.x0 + 1.4 + i * 1.8, Y + H - 0.64, back + 1.8 + j * 2.8], "#ffffff", [Math.PI / 2, 0, 0]);
  // Shelves: white gondolas, rows of goods.
  const goods = ["#e94f3d", "#f2c14e", "#3d8fd9", "#57b36a", "#f08a3c", "#ffffff", "#9b59b6", "#e3e3e3"];
  let k = 0;
  for (const g of GONDOLAS) {
    const gx = (g.x0 + g.x1) / 2;
    const gz = (g.z0 + g.z1) / 2;
    inside.box([g.x1 - g.x0, 1.4, g.z1 - g.z0], [gx, Y + 0.7, gz], "#f1f2f0");
    // Its goods are drawn on its faces (KonbiniDressing, Interiors.tsx); here, its top and end caps.
    inside.box([g.x1 - g.x0 + 0.04, 0.03, g.z1 - g.z0 + 0.04], [gx, Y + 1.415, gz], "#d9dbd8");
    k++;
  }
  // Fridges along the back wall, lit, cans and bottles behind the glass.
  inside.box([FRIDGES.x1 - FRIDGES.x0, 2.1, FRIDGES.z1 - FRIDGES.z0], [(FRIDGES.x0 + FRIDGES.x1) / 2, Y + 1.05, (FRIDGES.z0 + FRIDGES.z1) / 2], "#cfd3d6");
  // (Its drinks and glass doors: KonbiniDressing.)
  // The counter, its register, the hot case.
  inside.box([COUNTER.x1 - COUNTER.x0, 1.0, COUNTER.z1 - COUNTER.z0], [(COUNTER.x0 + COUNTER.x1) / 2, Y + 0.5, (COUNTER.z0 + COUNTER.z1) / 2], "#f3f1ec");
  inside.box([COUNTER.x1 - COUNTER.x0 + 0.06, 0.05, COUNTER.z1 - COUNTER.z0 + 0.06], [(COUNTER.x0 + COUNTER.x1) / 2, Y + 1.02, (COUNTER.z0 + COUNTER.z1) / 2], "#b88c5d");
  konbiniCounter(inside);
  glass.box([0.5, 0.32, 0.6], [COUNTER.x0 + 0.3, Y + 1.21, COUNTER.z0 + 0.7], "#ffffff");
  // Beside the hot case, the nikuman steamer and the oden pot, as at any konbini till in winter.
  nikumanSteamer(inside, glass, COUNTER.x0 + 0.3, Y + 1.045, COUNTER.z0 + 1.35);
  odenPot(inside, COUNTER.x0 + 0.3, Y + 1.045, COUNTER.z0 + 1.95);
  // Magazines by the window, the way every konbini has them.
  inside.box([MAGAZINES.x1 - MAGAZINES.x0, 1.0, MAGAZINES.z1 - MAGAZINES.z0], [(MAGAZINES.x0 + MAGAZINES.x1) / 2, Y + 0.5, (MAGAZINES.z0 + MAGAZINES.z1) / 2], "#e7e8e5");
  // (Its covers: KonbiniDressing.)
  // A red post box outside, and a bicycle.
  b.cylinder(0.22, 0.22, 1.0, [h.x0 + 0.6, Y + 0.5, front + 0.45], "#d1302b", undefined, 14);
  b.cylinder(0.25, 0.25, 0.08, [h.x0 + 0.6, Y + 1.03, front + 0.45], "#a8231f", undefined, 14);
  bicycle(b, h.x0 + 1.8, front + 0.5, 0, "#2f6fd0");
}

/** The konbini's till, dressed: a dark kick plate, the brand's bands along
 *  the customer's side, a donation box past the register, a little rack of gum and sweets at the end, and
 *  behind the clerk the wall of small boxes every konbini has (tidy rows on
 *  shelves). Each sits a centimetre clear of what it's on, so nothing shares
 *  a face. */
function konbiniCounter(inside: Builder) {
  const c = COUNTER;
  const zc = (c.z0 + c.z1) / 2;
  const len = c.z1 - c.z0;
  const top = Y + 1.045;
  const face = c.x0 - 0.006;
  inside.box([c.x1 - c.x0 + 0.02, 0.09, len + 0.02], [(c.x0 + c.x1) / 2, Y + 0.045, zc], "#3f444b");
  for (const [y, hh, color] of [
    [0.86, 0.07, "#2f6fd0"],
    [0.8, 0.035, "#57b36a"],
    [0.765, 0.025, "#f08a3c"],
  ] as const)
    inside.box([0.01, hh, len - 0.04], [face, Y + y, zc], color);
  // Past the register (its own cash tray and card reader, Shops.tsx), the donation box.
  inside.box([0.11, 0.15, 0.09], [c.x0 + 0.1, top + 0.076, c.z1 - 0.12], "#f4f1ea");
  inside.box([0.112, 0.04, 0.092], [c.x0 + 0.1, top + 0.11, c.z1 - 0.12], "#d1302b");
  // The sweets rack, at the counter's far end: two steps, rows of little boxes.
  const rz = c.z0 + 0.2;
  inside.box([0.2, 0.05, 0.3], [c.x0 + 0.12, top + 0.026, rz], "#d9dbd8");
  inside.box([0.1, 0.05, 0.3], [c.x0 + 0.17, top + 0.076, rz], "#d9dbd8");
  const sweets = ["#e94f3d", "#f2c14e", "#3d8fd9", "#57b36a", "#9b59b6", "#f08a3c"];
  for (let i = 0; i < 5; i++) {
    inside.box([0.06, 0.035, 0.045], [c.x0 + 0.06, top + 0.07, rz - 0.12 + i * 0.06], sweets[i % sweets.length]);
    inside.box([0.06, 0.035, 0.045], [c.x0 + 0.16, top + 0.12, rz - 0.12 + i * 0.06], sweets[(i + 3) % sweets.length]);
  }
  // Behind the clerk, on the east wall: a board of shelves, rows of small boxes.
  const wall = KONBINI.x1 - 0.2;
  const bz = zc + 0.1;
  inside.box([0.03, 0.82, 2.2], [wall - 0.025, Y + 1.78, bz], "#e7e8e5");
  const packs = ["#f4f1ea", "#2f6fd0", "#d1302b", "#1f1f1f", "#57b36a", "#f2c14e", "#e7e8e5", "#8c2f39"];
  for (let row = 0; row < 4; row++) {
    const y = Y + 1.43 + row * 0.19;
    inside.box([0.07, 0.012, 2.16], [wall - 0.07, y, bz], "#b9bcbf");
    for (let i = 0; i < 18; i++) inside.box([0.05, 0.095, 0.085], [wall - 0.07, y + 0.055, bz - 1.02 + i * 0.12], packs[(i * 3 + row * 5) % packs.length]);
  }
}

function bicycle(b: Builder, x: number, z: number, yaw: number, color: string) {
  const q = new THREE.Euler(0, yaw, 0);
  const p = (dx: number, dy: number, dz: number): Vec3 => {
    const v = new THREE.Vector3(dx, dy, dz).applyEuler(q);
    return [x + v.x, Y + v.y, z + v.z];
  };
  for (const dx of [-0.52, 0.52]) {
    const wheel = new THREE.TorusGeometry(0.32, 0.025, 6, 18);
    wheel.rotateY(yaw);
    const at = p(dx, 0.34, 0);
    wheel.translate(at[0], at[1], at[2]);
    b.raw(wheel, "#2a2a2a");
  }
  b.bar(p(-0.52, 0.34, 0), p(0.1, 0.55, 0), 0.025, color);
  b.bar(p(0.1, 0.55, 0), p(0.52, 0.34, 0), 0.025, color);
  b.bar(p(-0.15, 0.85, 0), p(0.1, 0.55, 0), 0.025, color);
  b.bar(p(0.42, 0.95, 0), p(0.52, 0.34, 0), 0.025, color);
  b.box([0.22, 0.05, 0.1], p(-0.15, 0.88, 0), "#222", [0, yaw, 0]);
  b.box([0.05, 0.05, 0.5], p(0.42, 0.98, 0), "#888", [0, yaw, 0]);
  // A mamachari's basket.
  b.box([0.32, 0.24, 0.38], p(0.62, 0.86, 0), "#9a9ea3", [0, yaw, 0]);
}

/** A concrete utility pole: crossarms, insulators, and on some a street lamp. */
function pole(b: Builder, x: number, z: number, base: number, lampToward: [number, number] | null): Vec3 {
  b.cylinder(0.13, 0.16, 8, [x, base + 4, z], "#a3a29c", undefined, 10);
  for (const h of [7.2, 6.6]) {
    b.box([1.3, 0.1, 0.1], [x, base + h, z], "#6e6d68");
    for (const dx of [-0.55, 0, 0.55]) b.cylinder(0.04, 0.05, 0.12, [x + dx, base + h + 0.1, z], "#e8e8e4", undefined, 6);
  }
  if (!lampToward) return [x, base + 7.25, z];
  const [dx, dz] = lampToward;
  b.bar([x, base + 5.2, z], [x + dx * 1.1, base + 5.5, z + dz * 1.1], 0.03, "#7a7c80");
  b.box([0.5, 0.12, 0.22], [x + dx * 1.2, base + 5.45, z + dz * 1.2], "#d9dbde");
  return [x, base + 7.25, z];
}

/** The shrine's two stone lanterns, either side of its path: where their fire boxes glow. */
const SHRINE_LANTERNS: Vec3[] = [-1.7, 1.7].map((dx) => [SHRINE.x + dx, Y + 0.97, SHRINE.hokoraZ - 1.45]);

function buildTown() {
  // Parts with a surface to them (surfaces.ts), sorted out by their colour:
  // wood grain and plaster outside, and inside the floors, the booths, the
  // wooden furniture.
  const grain = new Builder();
  const plaster = new Builder();
  const grainIn = new Builder();
  const vinylIn = new Builder();
  const tileIn = new Builder();
  const plankIn = new Builder();
  const plasterIn = new Builder();
  const walls = new Set(BUILDINGS.map((h) => h.wall.toLowerCase()));
  const b = new RoutedBuilder(new Map([...[WOOD, WOOD_DARK].map((c): [string, Builder] => [c.toLowerCase(), grain]), ...[...walls].map((c): [string, Builder] => [c, plaster])]));
  const roofs = new Builder();
  const glass = new Builder();
  const cloth = new Builder();
  const wires = new Builder();
  const inside = new RoutedBuilder(
    new Map<string, Builder>([
      // The café's chairs, counter, tables and shelves; the restaurant's
      // booths; the konbini's tiles; the café's and restaurant's floorboards.
      ["#8a6545", grainIn],
      ["#7a5636", grainIn],
      ["#c49a6c", grainIn],
      ["#3a2c22", grainIn],
      ["#b5473a", vinylIn],
      ["#e8e9e6", tileIn],
      ["#9a7452", plankIn],
      ["#d9d2c4", plankIn],
    ])
  );
  const lit = new Builder();
  const panes = new Builder();
  const marks = new Builder();
  const torii = new Builder();

  for (const h of BUILDINGS) {
    if (h.kind === "konbini") {
      addKonbini(h, b, glass, inside, lit, panes);
      continue;
    }
    if (h.kind === "famiresu") {
      addFamiresu(h, b, panes, inside, lit, roofs);
      continue;
    }
    addHouse(h, b, glass, roofs);
    if (h.kind === "cafe") addCafe(h, b, panes, inside, lit, cloth);
    if (h.kind === "fish") addFish(h, b, cloth);
    if (h.kind === "surf") addSurf(h, b);
  }
  addRailway(b, roofs, marks);
  addTemple(b, roofs);
  bicycle(b, 9.4, LANE.z1 - 0.45, 0.04, "#c8402f");
  bicycle(b, 8.9, LANE.z0 - 0.0 + 0.45, -0.02, "#e8e8e4");

  // The café's bench and its A-frame board.
  b.box([1.8, 0.06, 0.4], [CAFE_BENCH.x, Y + 0.45, CAFE_BENCH.z], WOOD);
  for (const dx of [-0.75, 0.75]) b.box([0.06, 0.44, 0.36], [CAFE_BENCH.x + dx, Y + 0.22, CAFE_BENCH.z], WOOD_DARK);
  for (const s of [-1, 1]) b.box([0.55, 0.9, 0.04], [CAFE_BOARD.x, Y + 0.45, CAFE_BOARD.z + s * 0.12], "#3b3330", [s * -0.18, 0, 0]);

  // --- the street, the road, and the wires over them -------------------------------------
  // Edge lines down the street, and a green strip for walking on its south side.
  // Laid over the ground as the asphalt is (drape): flat at one height, they
  // went under it wherever the ground rose (up the bank to the road).
  paintLine(marks, LANE.x0, LANE.z0 + 0.95, LANE.x1, LANE.z0 + 0.95, 0.12, "#ffffff");
  paintLine(marks, LANE.x0, LANE.z1 - 0.25, LANE.x1, LANE.z1 - 0.25, 0.12, "#ffffff");
  paintLine(marks, LANE.x0, LANE.z0 + 0.48, LANE.x1, LANE.z0 + 0.48, 0.8, "#3f8a55", 0.043);
  // The coast road's lines: its edges, a dashed centre, a crossing where the street meets it.
  const roadMid = (ROAD.x0 + ROAD.x1) / 2;
  for (const x of [ROAD.x0 + 0.15, ROAD.x1 - 0.15]) paintLine(marks, x, ROAD.z0, x, ROAD.z1, 0.12, "#ffffff");
  for (let z = ROAD.z0 + 1; z < ROAD.z1 - 1; z += 4) if (Math.abs(z - (LANE.z0 + LANE.z1) / 2) > 2.5) paintLine(marks, roadMid, z - 1, roadMid, z + 1, 0.12, "#ffffff");
  const cz = (LANE.z0 + LANE.z1) / 2;
  for (let i = 0; i < 7; i++) paintLine(marks, ROAD.x0 + 0.45 + i * 0.6, cz - 1.5, ROAD.x0 + 0.45 + i * 0.6, cz + 1.5, 0.45, "#f4f4f0", 0.046);
  // Poles, lamps on some, their wires sagging from one to the next.
  const tops: Vec3[] = POLES.map(([x, z], i) => pole(b, x, z, floorHeightAt(x, z), i < 3 ? [0, 1] : [-1, 0]));
  for (let i = 0; i + 1 < tops.length; i++) {
    if (i === 2) continue;
    for (const dx of [-0.55, 0.55]) wires.sag([tops[i][0] + dx, tops[i][1], tops[i][2]], [tops[i + 1][0] + dx, tops[i + 1][1], tops[i + 1][2]], 0.35, 0.012, "#222");
  }
  // From the street's last pole to the road's first, across the corner, and down to the houses.
  wires.sag(tops[2], tops[4], 0.6, 0.012, "#222");
  for (const h of BUILDINGS) {
    if (h.side !== "north") continue;
    const { front } = frontOf(h);
    const near = tops.reduce((a, t) => (Math.abs(t[0] - h.x0) < Math.abs(a[0] - h.x0) ? t : a), tops[0]);
    wires.sag([near[0], near[1] - 0.6, near[2]], [h.x0 + 0.3, Y + STOREY + UPPER - 0.4, front], 0.4, 0.008, "#222");
  }
  // The curved mirror at the corner: an orange pole, a round mirror turned to the road.
  const mBase = floorHeightAt(...MIRROR_AT);
  b.cylinder(0.05, 0.05, 2.7, [MIRROR_AT[0], mBase + 1.35, MIRROR_AT[1]], "#f08a24", undefined, 8);
  b.cylinder(0.36, 0.36, 0.06, [MIRROR_AT[0], mBase + 2.75, MIRROR_AT[1]], "#f08a24", [Math.PI / 2, 0.8, 0], 20);
  glass.cylinder(0.31, 0.31, 0.02, [MIRROR_AT[0] - 0.03, mBase + 2.75, MIRROR_AT[1] - 0.03], "#ffffff", [Math.PI / 2, 0.8, 0], 20);

  // --- the sea side: the promenade, the wall, the bus stop, benches, boats ---------------
  for (let z = ROAD.z0; z < ROAD.z1; z += 2) b.box([PROMENADE.x1 - PROMENADE.x0, 0.06, 1.96], [(PROMENADE.x0 + PROMENADE.x1) / 2, G + 0.03, z + 1], (z / 2) % 2 ? "#cfcac0" : "#c6c1b6");
  const cuts = [ROAD.z0, ...SEAWALL.gaps.flatMap((g) => [g - SEAWALL.gap / 2, g + SEAWALL.gap / 2]), ROAD.z1];
  for (let i = 0; i < cuts.length; i += 2) {
    const z0 = cuts[i];
    const z1 = cuts[i + 1];
    b.box([SEAWALL.thick, SEAWALL.height, z1 - z0], [SEAWALL.x, G + SEAWALL.height / 2, (z0 + z1) / 2], CONCRETE);
    b.box([SEAWALL.thick + 0.08, 0.06, z1 - z0], [SEAWALL.x, G + SEAWALL.height + 0.03, (z0 + z1) / 2], "#cfccc4");
  }
  // The bus stop: its pole and round sign, the timetable, a bench facing the road.
  // The pole, up to behind the sign's middle; the sign's backing disc, in the line's green.
  b.cylinder(0.04, 0.04, 2.25, [BUS_STOP.x, G + 1.125, BUS_STOP.z], "#d8d8d4", undefined, 8);
  b.cylinder(0.335, 0.335, 0.035, [BUS_STOP.x - 0.06, G + 2.25, BUS_STOP.z], "#2f6a3a", [0, 0, Math.PI / 2], 24);
  b.box([0.3, 0.42, 0.04], [BUS_STOP.x, G + 1.35, BUS_STOP.z - 0.03], "#f4f4f0");
  b.box([0.42, 0.06, 1.7], [BUS_BENCH.x, G + 0.45, BUS_BENCH.z], WOOD);
  for (const dz of [-0.7, 0.7]) b.box([0.38, 0.44, 0.06], [BUS_BENCH.x, G + 0.22, BUS_BENCH.z + dz], "#7d7f82");
  for (const [x, z] of PROMENADE_BENCHES) {
    b.box([0.42, 0.06, 1.7], [x, G + 0.45, z], WOOD);
    b.box([0.06, 0.35, 1.7], [x - 0.2, G + 0.68, z], WOOD);
    for (const dz of [-0.7, 0.7]) b.box([0.38, 0.44, 0.06], [x, G + 0.22, z + dz], "#4d5054");
  }
  for (const boat of BOATS) addBoat(b, boat);

  // --- the shrine, by the campsite -----------------------------------------------------------
  const tz = SHRINE.toriiZ;
  for (const dx of [-1.25, 1.25]) torii.cylinder(0.14, 0.16, 3.1, [SHRINE.x + dx, Y + 1.55, tz], TORII_RED, undefined, 12);
  torii.box([3.3, 0.18, 0.24], [SHRINE.x, Y + 2.55, tz], TORII_RED);
  torii.box([3.9, 0.24, 0.36], [SHRINE.x, Y + 3.18, tz], TORII_RED);
  torii.box([4.1, 0.12, 0.42], [SHRINE.x, Y + 3.36, tz], "#232323");
  torii.box([0.16, 0.5, 0.16], [SHRINE.x, Y + 2.88, tz], TORII_RED);
  // The shimenawa: a straw rope across, paper zigzags hung from it.
  b.bar([SHRINE.x - 1.1, Y + 2.3, tz], [SHRINE.x + 1.1, Y + 2.3, tz], 0.06, "#d8c58a", 8);
  for (const dx of [-0.6, 0, 0.6]) cloth.plane(0.12, 0.32, [SHRINE.x + dx, Y + 2.08, tz + 0.02], "#ffffff");
  // A stone path to the shrine, stone lanterns, the small shrine on its base.
  const hz = SHRINE.hokoraZ;
  for (let z = tz + 0.6; z < PRAY_AT[1] + 0.3; z += 0.75) b.box([0.9, 0.06, 0.6], [SHRINE.x, Y + 0.03, z], "#a8a49b");
  for (const dx of [-1.7, 1.7]) {
    const lz = hz - 1.45;
    b.box([0.45, 0.12, 0.45], [SHRINE.x + dx, Y + 0.06, lz], "#9d9a92");
    b.cylinder(0.08, 0.1, 0.7, [SHRINE.x + dx, Y + 0.47, lz], "#9d9a92", undefined, 8);
    b.box([0.38, 0.3, 0.38], [SHRINE.x + dx, Y + 0.97, lz], "#a5a29a");
    // Its fire box's windows, lit (SHRINE_LANTERNS: their glow after dark).
    for (const side of [-1, 1]) {
      lit.box([0.2, 0.14, 0.012], [SHRINE.x + dx, Y + 0.97, lz + side * 0.192], "#ffb35a");
      lit.box([0.012, 0.14, 0.2], [SHRINE.x + dx + side * 0.192, Y + 0.97, lz], "#ffb35a");
    }
    b.cylinder(0.0, 0.32, 0.25, [SHRINE.x + dx, Y + 1.25, lz], "#8e8b84", undefined, 4);
  }
  b.box([2.2, 0.5, 1.9], [SHRINE.x, Y + 0.25, hz + 0.05], "#9d9a92");
  b.box([1.4, 1.2, 1.2], [SHRINE.x, Y + 1.1, hz + 0.1], "#9b6b42");
  roof(roofs, SHRINE.x - 0.85, SHRINE.x + 0.85, hz - 0.65, hz + 0.85, Y + 1.7, "#3c3a38", "#9b6b42");
  cloth.box([0.05, 0.95, 0.05], [SHRINE.x, Y + 1.25, hz - 0.62], "#c8302b");
  cloth.box([0.05, 0.95, 0.05], [SHRINE.x + 0.04, Y + 1.25, hz - 0.62], "#f4f2ec");
  b.cylinder(0.11, 0.13, 0.18, [SHRINE.x, Y + 1.78, hz - 0.62], "#c9a54a", undefined, 12);
  // The rope where people tie their fortunes (the fortune stand itself is OmikujiStand).
  b.bar([OMIKUJI_AT[0] - 1.9, Y + 1.25, OMIKUJI_AT[1] - 0.6], [OMIKUJI_AT[0] - 0.6, Y + 1.25, OMIKUJI_AT[1] - 0.6], 0.015, "#d8c58a");
  for (let i = 0; i < 6; i++) cloth.plane(0.05, 0.16, [OMIKUJI_AT[0] - 1.8 + i * 0.2, Y + 1.15, OMIKUJI_AT[1] - 0.6], "#ffffff");
  for (const dx of [-1.9, -0.6]) b.box([0.06, 1.3, 0.06], [OMIKUJI_AT[0] + dx, Y + 0.65, OMIKUJI_AT[1] - 0.6], "#5a3c26");
  // Pines round it, low and wide as the coast's black pines grow.
  for (const [dx, dz, s] of [
    [-3.2, 1.2, 1],
    [3.0, 0.4, 0.85],
    // (Moved west of the temizuya, which stands where it was.)
    [-4.6, -3.6, 0.75],
  ] as [number, number, number][]) {
    const x = SHRINE.x + dx;
    const z = hz + dz;
    b.bar([x, Y, z], [x + 0.35 * s, Y + 2.6 * s, z], 0.13 * s, "#5b4433", 6);
    for (const [h, r] of [
      [2.3, 1.3],
      [3.0, 1.0],
      [3.6, 0.7],
    ])
      b.cylinder(r * 0.6 * s, r * s, 0.45 * s, [x + 0.35 * s, Y + h * s, z], "#2f4f35", undefined, 9);
  }
  // The shrine's bench.
  b.box([0.42, 0.06, 1.7], [SHRINE_BENCH.x, Y + 0.45, SHRINE_BENCH.z], WOOD);
  for (const dz of [-0.7, 0.7]) b.box([0.38, 0.44, 0.06], [SHRINE_BENCH.x, Y + 0.22, SHRINE_BENCH.z + dz], WOOD_DARK);

  return {
    painted: b.build(),
    roofs: roofs.build(),
    glass: glass.build(),
    cloth: cloth.build(),
    wires: wires.build(),
    inside: inside.build(),
    grain: grain.build(),
    plaster: plaster.build(),
    grainIn: grainIn.build(),
    vinylIn: vinylIn.build(),
    tileIn: tileIn.build(),
    plankIn: plankIn.build(),
    plasterIn: plasterIn.build(),
    lit: lit.build(),
    panes: panes.build(),
    marks: marks.build(),
    torii: torii.build(),
  };
}

/** A painted line from (x0, z0) to (x1, z1), `width` wide, laid over the
 *  ground in metre steps at `lift` above it, as the paving it's painted on. */
function paintLine(b: Builder, x0: number, z0: number, x1: number, z1: number, width: number, color: string, lift = 0.045) {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(1, Math.ceil(length));
  const g = new THREE.PlaneGeometry(width, length, 1, steps);
  g.rotateX(-Math.PI / 2);
  g.rotateY(Math.atan2(x1 - x0, z1 - z0));
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, floorHeightAt(p.getX(i), p.getZ(i)) + lift);
  g.computeVertexNormals();
  b.raw(g, color);
}

/** The paving: a grid laid over the ground's own heights (the street, up
 *  the meadow's bank to the road, the road), so it never floats or sinks. */
function drape(x0: number, x1: number, z0: number, z1: number, nx: number, nz: number, lift: number) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, floorHeightAt(p.getX(i), p.getZ(i)) + lift);
  g.computeVertexNormals();
  return g;
}

function asphalt(repeatX: number, repeatY: number) {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#4a4c50";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const v = 60 + Math.random() * 40;
        ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
      }
    },
    [repeatX, repeatY]
  );
}

// --- signs -------------------------------------------------------------------------------------

function sign(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  return canvasTexture(w, h, (ctx, cw, ch) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    draw(ctx, cw, ch);
  });
}
const konbiniSign = () =>
  sign(1024, 128, (ctx, w, h) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#2bb3a3";
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = "#f39a35";
    ctx.fillRect(0, h - 26, w, 26);
    ctx.fillStyle = "#1c6f86";
    ctx.font = `800 58px ${FONT}`;
    ctx.fillText("うみマート  UMI MART", w / 2, 68);
  });
const cafeSign = () =>
  sign(512, 128, (ctx, w, h) => {
    ctx.fillStyle = "#3b3330";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f3e7d3";
    ctx.font = `700 54px ${FONT}`;
    ctx.fillText("潮騒  SHIOSAI", w / 2, 52);
    ctx.font = `500 26px ${FONT}`;
    ctx.fillText("café · coffee · しらす丼", w / 2, 100);
  });
const fishSign = () =>
  sign(512, 128, (ctx, w, h) => {
    ctx.fillStyle = "#f4f1e8";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1f3f7a";
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText("鮮魚  うおや", w / 2, 56);
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText("FRESH FISH · 生しらす", w / 2, 106);
  });
const shokudoSign = () =>
  sign(512, 128, (ctx, w, h) => {
    ctx.fillStyle = "#6b4a2e";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff4e0";
    ctx.font = `800 62px ${FONT}`;
    ctx.fillText("はまや食堂", w / 2, 56);
    ctx.font = `500 24px ${FONT}`;
    ctx.fillText("HAMAYA · set meals · 定食", w / 2, 106);
  });
const surfSign = () =>
  sign(512, 128, (ctx, w, h) => {
    ctx.fillStyle = "#1f2a30";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#7fd3e6";
    ctx.font = `800 60px ${FONT}`;
    ctx.fillText("KAZE SURF  風", w / 2, 64);
  });
const chalkboard = () =>
  sign(256, 384, (ctx, w, h) => {
    ctx.fillStyle = "#2c3a33";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f4f1e8";
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText("本日の", w / 2, 60);
    ctx.fillText("おすすめ", w / 2, 102);
    ctx.font = `600 30px ${FONT}`;
    ctx.fillText("しらす丼", w / 2, 170);
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText("Today's special:", w / 2, 230);
    ctx.fillText("whitebait on rice", w / 2, 258);
    ctx.fillStyle = "#f2c14e";
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText("☕ ¥450", w / 2, 320);
  });
const busSign = () =>
  sign(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#f4f4f0";
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 124, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1f6f3f";
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.fillStyle = "#1f6f3f";
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText("海岸通り", w / 2, 104);
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText("Kaigan-dōri", w / 2, 146);
    ctx.fillText("バス停 · Bus", w / 2, 180);
  });
/** The vending machines' looks, made once (a look made each render rebuilt the machine). */
const VENDING_LOOKS = VENDING.map((v, i) => ({ body: v.color, accent: v.accent, brand: v.brand, seed: 31 + i * 17 }));

// --- the scene ------------------------------------------------------------------------------

/** Wind chimes under some eaves, swaying in the wind. */
function Furin({ at }: { at: Vec3[] }) {
  const group = useRef<THREE.Group>(null);
  const m = useMemo(
    () => ({
      glass: new THREE.MeshLambertMaterial({ color: "#d8f0ff", transparent: true, opacity: 0.55, depthWrite: false }),
      paper: new THREE.MeshLambertMaterial({ color: "#f2c14e", side: THREE.DoubleSide }),
      bell: new THREE.CylinderGeometry(0.05, 0.075, 0.085, 14, 1, true),
      strip: new THREE.PlaneGeometry(0.06, 0.22),
    }),
    []
  );
  useEffect(
    () => () => {
      m.glass.dispose();
      m.paper.dispose();
      m.bell.dispose();
      m.strip.dispose();
    },
    [m]
  );
  useFrame(({ clock }) => {
    const wind = Math.min(1, (skyState.weatherState?.windSpeed() ?? 4) / 12);
    group.current?.children.forEach((c, i) => {
      const t = clock.elapsedTime + i * 1.7;
      c.rotation.z = (0.08 + 0.25 * wind) * Math.sin(t * 2.1) * (0.6 + 0.4 * Math.sin(t * 0.37));
      c.rotation.x = (0.05 + 0.15 * wind) * Math.sin(t * 1.3 + 1);
    });
  });
  return (
    <group ref={group}>
      {at.map((p, i) => (
        <group key={i} position={p}>
          <mesh geometry={m.bell} material={m.glass} raycast={noRaycast} userData={{ navIgnore: true }} />
          <mesh geometry={m.strip} material={m.paper} position={[0, -0.2, 0]} raycast={noRaycast} userData={{ navIgnore: true }} />
        </group>
      ))}
    </group>
  );
}

/** Where the wind chimes hang: under the upstairs eave of the houses that have them. */
export const FURIN_AT: Vec3[] = BUILDINGS.filter((b) => b.furin).map((b) => {
  const { front, out } = frontOf(b);
  return [b.x0 + 0.9, Y + STOREY + UPPER - 0.25, front + out * 0.3];
});

export interface TownActions {
  onVending: () => void;
  /** At the shrine's offering box: a coin, two bows, two claps, a prayer, a bow. */
  onShrine: () => void;
  /** At the temple's: a coin, hands together, a bow. */
  onTemple: () => void;
  /** The shrine's fortune box: shake it, draw a fortune. */
  onOmikuji: () => void;
}

const famiresuSign = () =>
  sign(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = "#c2523d";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff7ea";
    ctx.font = `800 74px ${FONT}`;
    ctx.fillText("はまキッチン", w * 0.33, 70);
    ctx.font = `700 48px ${FONT}`;
    ctx.fillText("HAMA KITCHEN", w * 0.75, 66);
    ctx.font = `500 30px ${FONT}`;
    ctx.fillText("ファミリーレストラン · family restaurant · 24h", w / 2, 132);
  });
const stationSign = (i: number) =>
  sign(512, 256, (ctx, w, h) => {
    const st = STATIONS[i];
    const other = STATIONS[1 - i];
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1c6f86";
    ctx.fillRect(0, 150, w, 14);
    ctx.fillStyle = "#1d2230";
    ctx.font = `800 74px ${FONT}`;
    ctx.fillText(st.nameJa, w / 2, 70);
    ctx.font = `600 30px ${FONT}`;
    ctx.fillText(st.name, w / 2, 126);
    ctx.font = `500 24px ${FONT}`;
    ctx.textAlign = i === 0 ? "right" : "left";
    ctx.fillText(`${other.nameJa} ${other.name}`, i === 0 ? w - 20 : 20, 200);
    ctx.textAlign = "center";
    ctx.fillStyle = "#4a5266";
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText("しおかぜ線 · Shiokaze Line", w / 2, 238);
  });
const templeSign = () =>
  sign(512, 160, (ctx, w, h) => {
    ctx.fillStyle = "#2a1d15";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e9d7a8";
    ctx.font = `800 72px ${FONT}`;
    ctx.fillText("星海寺", w / 2, 70);
    ctx.font = `500 26px ${FONT}`;
    ctx.fillText("Seikai-ji · temple of the sea and stars", w / 2, 130);
  });

/** A lamp over each front on the street (over its door, if it has one), and a light in each shop. */
const TOWN_LAMPS: LampSpot[] = BUILDINGS.map((b) => {
  const f = frontOf(b);
  const door = (b as { door?: [number, number] }).door;
  return { x: door ? (door[0] + door[1]) / 2 : (b.x0 + b.x1) / 2, z: f.front + f.out * 0.02, y: Y + 2.75, out: f.out, floor: Y };
});
const TOWN_ROOMS: RoomLight[] = BUILDINGS.filter((b) => b.kind !== "house" && b.kind !== "konbini").flatMap((b) => {
  const f = frontOf(b);
  const z = (f.front + f.back) / 2;
  const y = Y + ROOM_HEIGHT - 0.35;
  // A long room gets two.
  return b.x1 - b.x0 > 7
    ? [{ at: [b.x0 + (b.x1 - b.x0) * 0.28, y, z] as [number, number, number], reach: 7 }, { at: [b.x0 + (b.x1 - b.x0) * 0.72, y, z] as [number, number, number], reach: 7 }]
    : [{ at: [(b.x0 + b.x1) / 2, y, z] as [number, number, number], reach: 7 }];
});

export function Town({ onVending, onShrine, onTemple, onOmikuji }: TownActions) {
  const area = useRef<THREE.Group>(null);
  useDrawDistance(area, [12, 55], 90);
  const geometry = useMemo(buildTown, []);
  const offering = useMemo(offeringBoxGeometry, []);
  useEffect(() => () => offering.dispose(), [offering]);
  const paving = useMemo(
    () => ({
      lane: drape(LANE.x0, LANE.x1 + 4.2, LANE.z0, LANE.z1, 56, 6, 0.03),
      road: drape(ROAD.x0, ROAD.x1, ROAD.z0, ROAD.z1, 4, 52, 0.03),
    }),
    []
  );
  useEffect(
    () => () => {
      for (const g of [...Object.values(geometry), ...Object.values(paving)]) g.dispose();
    },
    [geometry, paving]
  );
  const m = useMemo(() => {
    return {
      painted: paint(),
      roofs: paint(),
      cloth: paint({ side: THREE.DoubleSide }),
      wires: paint(),
      torii: paint(),
      marks: paint({ ...ON_TOP }),
      inside: new THREE.MeshBasicMaterial({ vertexColors: true }),
      grain: surfaceMaterial("grain", true),
      saisen: new THREE.MeshLambertMaterial({ map: saisenPlate() }),
      plaster: surfaceMaterial("plaster", true),
      grainIn: surfaceMaterial("grain", false),
      vinylIn: surfaceMaterial("vinyl", false),
      tileIn: surfaceMaterial("tile", false),
      plankIn: surfaceMaterial("plank", false),
      plasterIn: surfaceMaterial("plaster", false),
      lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      panes: new THREE.MeshLambertMaterial({ color: "#cfe6ee", transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
      glass: new THREE.MeshLambertMaterial({ color: "#2e3a44", emissive: new THREE.Color("#000") }),
      lane: new THREE.MeshLambertMaterial({ map: asphalt(28, 3), ...ON_TOP }),
      road: new THREE.MeshLambertMaterial({ map: asphalt(4, 52), ...ON_TOP }),
      konbini: washed(konbiniSign()),
      cafe: washed(cafeSign()),
      fish: washed(fishSign()),
      famiresu: washed(famiresuSign()),
      stations: STATIONS.map((_, i) => washed(stationSign(i))),
      temple: washed(templeSign()),
      wood: new THREE.MeshLambertMaterial({ color: "#5a3c26" }),
      surf: washed(surfSign()),
      board: washed(chalkboard()),
      bus: washed(busSign()),
    };
  }, []);
  useEffect(
    () => () => {
      for (const material of Object.values(m).flat()) {
        (material as THREE.MeshLambertMaterial).map?.dispose();
        (material as THREE.Material).dispose();
      }
    },
    [m]
  );
  const glows = useMemo(() => [{ material: m.glass, color: new THREE.Color("#ffcf8a") }], [m]);
  useNight([m.konbini, m.cafe, m.fish, m.famiresu, m.surf, m.board, m.bus, m.temple, ...m.stations], glows);
  // The street lamps: Seiza's pooled lights, on at dusk with the garden switch.
  const lamp = useRef(0);
  useFrame((_, delta) => {
    const target = roomLights.pond ? 7 * lampNeed() : 0;
    lamp.current += (target - lamp.current) * (1 - Math.exp(-delta / 0.2));
  });
  // The konbini's own light, always on: it never closes.
  const konbiniLight = useRef(5);

  const sign = (b: { x0: number; x1: number }, frontZ: number, out: number, y: number, w: number, h: number, material: THREE.Material) => (
    <mesh position={[(b.x0 + b.x1) / 2, y, frontZ + out * 0.07]} rotation={[0, out > 0 ? 0 : Math.PI, 0]} material={material} userData={{ navIgnore: true }}>
      <planeGeometry args={[w, h]} />
    </mesh>
  );
  const shop = (id: string) => BUILDINGS.find((b) => b.id === id)!;
  const fish = shop("fish");
  const surf = shop("surf");
  const kFront = frontOf(KONBINI).front;

  return (
    <group ref={area}>
      <mesh geometry={geometry.painted} material={m.painted} castShadow receiveShadow />
      <mesh geometry={geometry.roofs} material={m.roofs} castShadow />
      <mesh geometry={geometry.torii} material={m.torii} castShadow />
      <mesh geometry={geometry.glass} material={m.glass} raycast={noRaycast} />
      <mesh geometry={geometry.cloth} material={m.cloth} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={geometry.wires} material={m.wires} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={geometry.inside} material={m.inside} />
      <mesh geometry={geometry.grain} material={m.grain} castShadow receiveShadow />
      <mesh geometry={geometry.plaster} material={m.plaster} castShadow receiveShadow />
      <mesh geometry={geometry.grainIn} material={m.grainIn} />
      <mesh geometry={geometry.vinylIn} material={m.vinylIn} />
      <mesh geometry={geometry.tileIn} material={m.tileIn} />
      <mesh geometry={geometry.plankIn} material={m.plankIn} />
      <mesh geometry={geometry.plasterIn} material={m.plasterIn} />
      <mesh geometry={geometry.lit} material={m.lit} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={geometry.panes} material={m.panes} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={geometry.marks} material={m.marks} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={paving.lane} material={m.lane} receiveShadow userData={{ navIgnore: true }} />
      <mesh geometry={paving.road} material={m.road} receiveShadow userData={{ navIgnore: true }} />
      {/* Signs over the shops. */}
      {sign(KONBINI, kFront, 1, Y + KONBINI_HEIGHT - 0.3, KONBINI.x1 - KONBINI.x0 - 0.2, 0.55, m.konbini)}
      {/* And on its side, for the coast road to see. */}
      <mesh position={[KONBINI.x1 + 0.02, Y + KONBINI_HEIGHT - 0.3, (frontOf(KONBINI).back + kFront) / 2]} rotation={[0, Math.PI / 2, 0]} material={m.konbini} userData={{ navIgnore: true }}>
        <planeGeometry args={[KONBINI.depth - 0.4, 0.55]} />
      </mesh>
      {sign(CAFE, LANE.z0, 1, Y + STOREY + 0.45, 3.2, 0.8, m.cafe)}
      {sign(fish, LANE.z0, 1, Y + STOREY + 0.45, 3.0, 0.75, m.fish)}
      {sign(FAMIRESU, LANE.z1, -1, Y + ROOM_HEIGHT + 0.25, 5.6, 0.48, m.famiresu)}
      {/* The stations' signs, facing the platform; the temple's over its gate. */}
      {STATIONS.map((st, i) => (
        <mesh key={st.id} position={[PLATFORM.x0 + 0.29, G + 1.55, (st.z0 + st.z1) / 2 - 2.5]} rotation={[0, Math.PI / 2, 0]} material={m.stations[i]} userData={{ navIgnore: true }}>
          <planeGeometry args={[1.6, 0.8]} />
        </mesh>
      ))}
      <mesh position={[TEMPLE.gateX + 0.22, floorHeightAt(TEMPLE.gateX, TEMPLE.z) + 2.65, TEMPLE.z]} rotation={[0, Math.PI / 2, 0]} material={m.temple} userData={{ navIgnore: true }}>
        <planeGeometry args={[1.5, 0.47]} />
      </mesh>
      {/* The offering boxes: click to pray. The fortune box: click to draw one. */}
      <Clickable onClick={onShrine}>
        <OfferingBox position={[OFFERING_AT[0], Y, OFFERING_AT[1]]} facing={Math.PI} geometry={offering} grain={m.grain} plate={m.saisen} />
      </Clickable>
      <Clickable onClick={onTemple}>
        <OfferingBox position={[TEMPLE_OFFERING[0], floorHeightAt(TEMPLE.hallX, TEMPLE.z) + 0.72, TEMPLE_OFFERING[1]]} facing={Math.PI / 2} geometry={offering} grain={m.grain} plate={m.saisen} />
      </Clickable>
      <OmikujiStand position={[OMIKUJI_AT[0], Y, OMIKUJI_AT[1]]} onClick={onOmikuji} />
      {sign(surf, LANE.z1, -1, Y + STOREY - 0.25, 3.2, 0.8, m.surf)}
      <mesh position={[CAFE_BOARD.x, Y + 0.52, CAFE_BOARD.z + 0.15]} rotation={[-0.18, 0, 0]} material={m.board} userData={{ navIgnore: true }}>
        <planeGeometry args={[0.48, 0.72]} />
      </mesh>
      <mesh position={[BUS_STOP.x - 0.08, OUTER_GROUND_Y + 2.25, BUS_STOP.z]} rotation={[0, -Math.PI / 2, 0]} material={m.bus} userData={{ navIgnore: true }}>
        <circleGeometry args={[0.32, 24]} />
      </mesh>
      {/* Vending machines: click one for its menu (Shops.tsx). */}
      {VENDING.map((v, i) => (
        <Clickable key={i} onClick={onVending}>
          <VendingMachine at={[v.x, Y, v.z + 0.37]} look={VENDING_LOOKS[i]} />
        </Clickable>
      ))}
      <Furin at={FURIN_AT} />
      <Temizuya />
      <KonbiniDressing />
      <FacadeLamps spots={TOWN_LAMPS} />
      <LanternGlow at={SHRINE_LANTERNS} floor={Y} color="#ffb35a" />
      <RoomLights rooms={TOWN_ROOMS} />
      {/* Lights: the street's lamps, the konbini's, the lantern's. */}
      {POLES.map(([x, z], i) => (
        <PooledLight key={i} position={i < 3 ? [x, Y + 5.2, z + 1.1] : [x - 1.1, G + 5.2, z]} color="#fff1d8" intensityRef={lamp} distance={12} />
      ))}
      <PooledLight position={[(KONBINI.x0 + KONBINI.x1) / 2, Y + 2.6, kFront - 2.5]} color="#f4fbff" intensityRef={konbiniLight} distance={10} />
    </group>
  );
}
