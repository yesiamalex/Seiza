// Seilter, Nishi-machi's live house (livehouse.ts, the plan; this, what you
// see). At street level, a two-storey building: a vintage clothes shop lit
// behind its window under a striped awning, the venue's black front with its
// name lit over the door, a case of gig posters and tonight's bill on the
// pavement, its name down a sign on the corner, the rehearsal studio
// upstairs, a vending machine in the nook beside it. Through the door, a
// stair down, its walls tiled to the waist and papered over in old flyers,
// to reception at the stairwell's end; the hall's heavy door on the left;
// beyond it a narrow landing and a stair down to the left, papered too. At
// its foot the bar. The hall: a low black ceiling with its ducts, the big
// round clock on the back wall with the pipes along it, a bench under it, a
// pillar papered in flyers, a mirror ball, the stage along the west wall
// with its kit, keys, guitar and bass, amps, mics and wedges under a truss
// of coloured lights before a black curtain, the PA booth facing it with the
// lights' switches beside it, and backstage through the door at the stage's
// end. Everything on the stage can be tried; with band mode on, it's yours
// to play.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { compileQuietly } from "../../../src/scene/warmPrograms";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MirrorGlass } from "../../../src/scene/Mirror";
import type { WorldStateValue } from "../../../src/multiplayer/types";
import { buildKeyboard, buildKit, buildOnDisplay } from "../../../src/addons/band/BandLayer";
import { placeInstrument } from "../../../src/addons/band/band";
import { holdNote, KIT, playNote, type Instrument } from "../../../src/addons/band/instruments";
import { setInstrument } from "../../../src/addons/band/band";
import { track } from "../../../src/analytics/track";
import { trophyEvent } from "../../../src/trophies/trophies";
import { playDoorSwing } from "../../../src/audio/sfx";
import { PooledLight } from "../../../src/scene/LightPool";
import { LightSwitch } from "../../../src/scene/LightSwitch";
import { setWorldViewWalls } from "../../../src/scene/layout";
import { Builder, canvasTexture, Clickable, FONT, lampNeed, noRaycast, paint, useDrawDistance, type Vec3 } from "../../../src/scene/kit";
import { showCaption } from "./caption";
import { Spot, tapHandlers, useShop } from "./Shops";
import { VendingMachine, type VendingLook } from "./VendingMachine";
import { SeilterUpstairs } from "./SeilterUpstairs";
import { SeilterBackrooms } from "./SeilterBackrooms";
import { SeilterScreens } from "./SeilterScreens";
import { bandOnStage, useShowLights } from "./SeilterBand";
import { parseShow, showSeconds, arrange as arrangeSong, showValue, SHOW_KEY, SONGS } from "./seilterSongs";
import { G } from "./plan";
import {
  BACKBAR,
  BACKSTAGE,
  BACKSTAGE_DOOR,
  BACKSTAGE_SIDE,
  BACKSTAGE_WALL,
  BAR,
  DRINK_STORE,
  DRINK_STORE_DOOR,
  DRINK_STORE_WALL,
  FRIDGE,
  BAR_STOOLS,
  BENCH,
  BUILDING,
  CEILING_Y,
  DOOR,
  DOOR_KEY,
  doorShut,
  BACKSTAGE_DOOR_HEIGHT,
  BACKSTAGE_DOOR_KEY,
  BACKSTAGE_LEAF_OPEN,
  BACKSTAGE_LEAF_SHUT,
  backstageShut,
  setLiveHouseDoors,
  SIDE_DOOR,
  SIDE_DOOR_KEY,
  SIDE_LEAF_OPEN,
  SIDE_LEAF_SHUT,
  SIDE_STEPS,
  sideShut,
  sideStepHeight,
  studioShut,
  eastShut,
  EAST_DOOR,
  UP_Y,
  FLOOR_Y,
  HALL,
  HALL_DOOR,
  HALL_DOOR_HEIGHT,
  HALL_Z0,
  LANDING_Y,
  LEAF_OPEN,
  LEAF_SHUT,
  LIGHT_GROUPS,
  lightOn,
  liveHouseViewWalls,
  LOCKERS,
  MANGO_BOX,
  PA_DESK,
  PARTITION,
  PILLAR,
  RECEPTION,
  RECEPTION_STOOL,
  RECEPTION_GATE,
  SHAFT_TOP,
  SOFA,
  STAGE,
  STAGE_GEAR,
  STAGE_Y,
  STAIR,
  STAIR2,
  STAIR2_TOP,
  STAIR2_WALLS,
  STAIR_CEILING_OVER,
  STAIR_END,
  STREET_OPENING,
  FLOWERBED,
  STORE,
  STAFF_DOOR,
  STAFF_DOOR_KEY,
  STAFF_LEAF_OPEN,
  STAFF_LEAF_SHUT,
  STAFF_ROOM,
  STAFF_TABLE,
  STAFF_TABLE_CHAIRS,
  staffShut,
  SWITCHES,
  VENDING,
  WALL,
  type LightGroup,
  STAGE_KIT_DRUMS,
  STAGE_KEYBOARD,
} from "./livehouse";
import { playCaption, playWorldInstrument, takenAway, type Moves, type WorldInstrument, playingHere } from "./worldInstruments";

/** The house's palette: walls a warm charcoal (flat black swallowed every
 *  edge), the slab over them near black, steel a gunmetal; oxide red and
 *  brass for the pipes and fittings, a warm wood. */
const BLACK = "#2b2725";
const WOOD_TOP = "#6a5240";
/** The machine beside the venue: white, a green tea maker's. */
const SEILTER_VENDING: VendingLook = { body: "#eef0f1", accent: "#2e7a4f", brand: "ほしづか茶 HOSHIZUKA", seed: 71 };
const STEEL = "#4a4d52";
const AMP = "#1b1b1d";
const GRILLE = "#2f3136";
/** The building over it: its upper storey's tiles, the shop's paint, the cornice. */
const TILE = "#cbc5b8";
const SHOP = "#2f5d57";
const CORNICE = "#2b2b2e";
/** Tonight's bands, and the town's: all made up. */
const BANDS = ["Shiokaze Rockets", "Night Crossing", "Kite & Gull", "Yuigahama Noise", "Paper Lantern Club", "Tide Pool"];
/** The truss over the stage's front edge, its lamps along it, pointing back onto the stage (−x). */
const TRUSS_X = STAGE.x1 + 0.25;
const TRUSS_Y = CEILING_Y - 0.28;
const TRUSS_Z = [84.4, 85.7, 87.0, 88.3];
/** The big round clock on the back wall, over the bench; and its radius. */
const CLOCK: Vec3 = [-55.4, FLOOR_Y + 2.3, HALL.z1 - WALL - 0.05];
const CLOCK_R = 0.5;
const MIRROR_BALL: Vec3 = [-55.6, CEILING_Y - 0.42, 87.4];
/** The first stair's steps: their rise and tread; the band it runs in. */
const RISE = (G - LANDING_Y) / STAIR.steps;
const TREAD = (STAIR.top - STAIR.foot) / STAIR.steps;
const STAIR_Z = (STAIR.z0 + STAIR.z1) / 2;
const STAIR_W = STAIR.z1 - STAIR.z0;
/** The second stair's: down east, from the landing to the hall. */
const RISE2 = (LANDING_Y - FLOOR_Y) / STAIR2.steps;
const TREAD2 = (STAIR2.footX - STAIR2.x1) / STAIR2.steps;
const FLIGHT2_Z = (STAIR2.turnZ + STAIR2.turnZ1) / 2;
const FLIGHT2_W = STAIR2.turnZ1 - STAIR2.turnZ;
/** The shop's window, in the front wall west of the venue's door (clear of the stairwell's end). */
const SHOP_WINDOW = { x0: -62.55, x1: -60.0, y0: G + 0.4, y1: G + 2.6 };
/** The shop's own door, west of its window: glass in a timber frame. */
const SHOP_DOOR: [number, number] = [-63.55, -62.75];
const SHOP_BACK = STAIR.z1 - 0.05;
/** Up the front, the second storey's windows. */
const UPPER_WINDOWS = [-62.3, -59.0, -55.7, -52.6];
/** The PA desk's two screens, along it (z), on its low front. */
const PA_SCREENS = [86.95, 87.45];
const BOARD_AT: Vec3 = [-53.7, G, HALL.z0 - 0.95];
/** The lit stand sign on the pavement, east of the door, its faces up and down the street. */
const STAND_SIGN: Vec3 = [-50.35, G, HALL.z0 - 0.45];
/** The ring of little bulbs round each face of the standee. */
const STANDEE_RING: [number, number][] = [
  [-0.25, 0.54],
  [0.25, 0.54],
  [0.25, -0.54],
  [-0.25, -0.54],
];
/** The street doorway's middle and width. */
const DOOR_MID = (DOOR[0] + DOOR[1]) / 2;
const DOOR_W = DOOR[1] - DOOR[0];
/** The name over reception, in its ring of bulbs: a slanted hexagon,
 *  across (to your right as you face it) and up from its middle. */
const RECEPTION_SIGN_HEX: [number, number][] = (() => {
  const [a, b, c, k] = [0.66, 0.24, 0.14, 0.07];
  return [
    [-a, 0],
    [-a + c + k, b],
    [a - c + k, b],
    [a, 0],
    [a - c - k, -b],
    [-a + c - k, -b],
  ];
})();
/** The hall's door: its middle. */
const HALL_DOOR_MID = (HALL_DOOR[0] + HALL_DOOR[1]) / 2;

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

/** What's lit, by its switch: each a builder of its own, so a switch dims just its lights. */
type Lit = Record<"always" | "stage" | "house" | "bar" | "pa" | "signs" | "outside", Builder>;

function buildHall() {
  const out = new Builder();
  const inside = new Builder();
  /** The vintage shop's room, seen through its window: its own light, always on. */
  const shopIn = new Builder();
  /** The hall's pipes and ducts: their own, under a grimy texture. */
  const pipes = new Builder();
  const lit: Lit = { always: new Builder(), stage: new Builder(), house: new Builder(), bar: new Builder(), pa: new Builder(), signs: new Builder(), outside: new Builder() };
  const { x0, x1, z0, z1 } = HALL;
  const xc = (x0 + x1) / 2;
  const zc = (z0 + z1) / 2;
  const top = G + BUILDING.height;
  const up = G + BUILDING.storey;
  const ix0 = x0 + WALL;
  const ix1 = x1 - WALL;
  const iz0 = z0 + WALL;
  const iz1 = z1 - WALL;

  // --- the building over it, at street level ---------------------------------------------------
  out.box([WALL, BUILDING.height, z1 - z0], [x0 + WALL / 2, G + BUILDING.height / 2, zc], TILE);
  // The east wall, its upstairs door cut in it (to the outside stair's landing).
  {
    const [e0, e1] = EAST_DOOR;
    const ex = x1 - WALL / 2;
    out.box([WALL, BUILDING.height, e0 - z0], [ex, G + BUILDING.height / 2, (z0 + e0) / 2], TILE);
    out.box([WALL, BUILDING.height, z1 - e1], [ex, G + BUILDING.height / 2, (e1 + z1) / 2], TILE);
    out.box([WALL, UP_Y - G, e1 - e0], [ex, (G + UP_Y) / 2, (e0 + e1) / 2], TILE);
    out.box([WALL, top - UP_Y - 2.1, e1 - e0], [ex, (UP_Y + 2.1 + top) / 2, (e0 + e1) / 2], TILE);
  }
  out.box([x1 - x0, BUILDING.height, WALL], [xc, G + BUILDING.height / 2, z1 - WALL / 2], TILE);
  const front = (a: number, b: number, y0: number, y1: number, color: string) => out.box([b - a, y1 - y0, WALL], [(a + b) / 2, (y0 + y1) / 2, z0 + WALL / 2], color);
  const W = SHOP_WINDOW;
  const SD = SHOP_DOOR;
  front(x0, SD[0], G, up, SHOP);
  front(SD[0], SD[1], G + 2.3, up, SHOP);
  front(SD[1], W.x0, G, up, SHOP);
  front(W.x0, W.x1, G, W.y0, SHOP);
  front(W.x0, W.x1, W.y1, up, SHOP);
  front(W.x1, STAIR_END.x0, G, up, SHOP);
  // The stairwell's side: its end wall's pier, the opening's parapet and lintel, the pier by the door.
  const OP = STREET_OPENING;
  front(STAIR_END.x0, OP.x0, G, up, BLACK);
  front(OP.x0, OP.x1, G - 0.3, OP.parapet, BLACK);
  front(OP.x0, OP.x1, OP.lintel, up, BLACK);
  front(OP.x1, DOOR[0], G, up, BLACK);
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
  out.bar([x0 + 0.12, G, z0 - 0.08], [x0 + 0.12, top + 0.3, z0 - 0.08], 0.05, "#8a8e93");
  // Upstairs: the studio's windows, framed, their sashes, an air conditioner's outdoor unit under each.
  // (The frame a ring, the glass set back inside it: on a solid frame, the glass flickered.)
  for (const x of UPPER_WINDOWS) {
    for (const s of [-1, 1]) out.box([0.07, 1.45, 0.06], [x + s * 0.815, up + 1.9, z0 - 0.03], "#9aa0a6");
    for (const s of [-1, 1]) out.box([1.56, 0.07, 0.06], [x, up + 1.9 + s * 0.69, z0 - 0.03], "#9aa0a6");
    out.box([1.84, 0.06, 0.16], [x, up + 1.13, z0 - 0.08], "#9aa0a6");
    out.box([0.05, 1.31, 0.03], [x, up + 1.9, z0 - 0.085], "#8d939a");
    out.box([0.8, 0.55, 0.3], [x + 0.35, up + 0.55, z0 - 0.17], "#e6e3dc");
    out.cylinder(0.2, 0.2, 0.02, [x + 0.25, up + 0.55, z0 - 0.33], "#6b6f78", [Math.PI / 2, 0, 0], 16);
    out.box([0.9, 0.04, 0.4], [x + 0.35, up + 0.25, z0 - 0.18], STEEL);
  }
  // Along the building's sides, the upstairs windows, shut and dark: a frame, the glass set just proud of it.
  // (Not where the east side has its door now.)
  for (const z of [83.5, 87.5]) {
    for (const [x, s] of [
      [x0, -1],
      [x1, 1],
    ] as [number, number][]) {
      if (x === x1 && z === 83.5) continue;
      out.box([0.06, 1.3, 1.5], [x + s * 0.03, up + 1.9, z], "#9aa0a6");
      out.box([0.02, 1.16, 1.36], [x + s * 0.065, up + 1.9, z], "#2a3340");
    }
  }
  // The shop's door: its frame in the wall's depth, the glass, a brass handle, a step.
  for (const x of SD) out.box([0.06, 2.3, WALL - 0.02], [x, G + 1.15, z0 + WALL / 2], "#8a6a4a");
  out.box([SD[1] - SD[0] - 0.06, 0.06, WALL - 0.02], [(SD[0] + SD[1]) / 2, G + 2.27, z0 + WALL / 2], "#8a6a4a");
  out.box([SD[1] - SD[0] - 0.06, 2.24, 0.03], [(SD[0] + SD[1]) / 2, G + 1.12, z0 + 0.06], "#c9a36a");
  // Its glass a clear centimetre proud of the leaf (2.5 mm, and the two
  // flickered from across the street).
  out.box([SD[1] - SD[0] - 0.24, 1.9, 0.05], [(SD[0] + SD[1]) / 2, G + 1.18, z0 + 0.06], "#3c4a4e");
  out.bar([SD[1] - 0.14, G + 0.9, z0 + 0.03], [SD[1] - 0.14, G + 1.25, z0 + 0.03], 0.012, "#c9a227");
  out.box([SD[1] - SD[0] + 0.1, 0.06, 0.25], [(SD[0] + SD[1]) / 2, G + 0.03, z0 - 0.125], "#8a8780");
  // In the shop's window, a little OPEN sign; over the venue's door, a camera.
  lit.always.box([0.36, 0.12, 0.02], [W.x0 + 0.45, G + 2.45, z0 + 0.12], "#ff6a4a");
  out.box([0.1, 0.08, 0.2], [DOOR[1] + 0.32, G + 2.95, z0 - 0.12], "#d9dde2");
  out.cylinder(0.035, 0.035, 0.08, [DOOR[1] + 0.32, G + 2.93, z0 - 0.25], "#1d1f22", [Math.PI / 2 - 0.4, 0, 0], 10);
  out.box([0.05, 0.05, 0.12], [DOOR[1] + 0.32, G + 3.02, z0 - 0.05], STEEL);
  // The shop: its window's frame, a striped awning over it, a rail of clothes out on the pavement.
  out.box([W.x1 - W.x0 + 0.12, 0.08, 0.14], [(W.x0 + W.x1) / 2, W.y0, z0 - 0.04], "#c9a36a");
  out.box([W.x1 - W.x0 + 0.12, 0.08, 0.14], [(W.x0 + W.x1) / 2, W.y1, z0 - 0.04], "#c9a36a");
  // The mullions a little shallower than the rails, their faces a centimetre
  // back: as deep, the two faces were one plane where they met, and flickered.
  for (const x of [W.x0, (W.x0 + W.x1) / 2, W.x1]) out.box([0.08, W.y1 - W.y0, 0.12], [x, (W.y0 + W.y1) / 2, z0 - 0.04], "#c9a36a");
  const stripes = 10;
  const aw = (W.x1 - W.x0 + 0.6) / stripes;
  for (let k = 0; k < stripes; k++) out.box([aw, 0.03, 0.95], [W.x0 - 0.3 + aw * (k + 0.5), G + 2.82, z0 - 0.45], k % 2 ? "#f1ece0" : "#b8442f", [-0.32, 0, 0]);
  for (let k = 0; k < stripes; k++) out.box([aw, 0.18, 0.02], [W.x0 - 0.3 + aw * (k + 0.5), G + 2.6, z0 - 0.9], k % 2 ? "#f1ece0" : "#b8442f");
  const railX = [W.x0 + 0.4, W.x0 + 1.9];
  for (const x of railX) out.bar([x, G, z0 - 1.15], [x, G + 1.45, z0 - 1.15], 0.02, STEEL);
  out.bar([railX[0], G + 1.45, z0 - 1.15], [railX[1], G + 1.45, z0 - 1.15], 0.015, STEEL);
  {
    const r = seeded(57);
    for (let k = 0; k < 7; k++) hangGarment(out, railX[0] + 0.14 + k * 0.2, G + 1.45, z0 - 1.15, k, GARMENT_COLORS[(k * 3) % GARMENT_COLORS.length], r);
  }
  // Inside the shop, seen through its window (another business's: lit
  // always, its own wash, not the venue's switches): a wood floor a step up
  // off the pavement, a ceiling, its side wall; the window's display, a
  // platform with two mannequins dressed for autumn; behind them a rail of
  // hung clothes, side on; spots in the ceiling. Its back wall is a mesh.
  // (Its side wall stands well clear of the stairwell's black end wall
  // behind it: a centimetre apart, the two flickered on a tablet.)
  const shopX1 = STAIR_END.x0 - 0.08;
  const shopD = SHOP_BACK - iz0;
  shopIn.box([shopX1 - ix0, 0.15, shopD], [(ix0 + shopX1) / 2, G + 0.085, (iz0 + SHOP_BACK) / 2], "#7a5a3e");
  shopIn.box([shopX1 - ix0, 0.03, shopD], [(ix0 + shopX1) / 2, G + 3.2, (iz0 + SHOP_BACK) / 2], "#efe8da");
  shopIn.box([0.06, 3.2, shopD], [shopX1 + 0.03, G + 1.6, (iz0 + SHOP_BACK) / 2], "#e6dcc8");
  const plat = { x0: W.x0 + 0.04, x1: W.x1 - 0.04, z0: iz0 + 0.02, z1: iz0 + 0.62 };
  shopIn.box([plat.x1 - plat.x0, W.y0 - 0.02 - G - 0.16, plat.z1 - plat.z0], [(plat.x0 + plat.x1) / 2, (G + 0.16 + W.y0 - 0.02) / 2, (plat.z0 + plat.z1) / 2], "#5a3e2c");
  shopIn.box([plat.x1 - plat.x0 - 0.04, 0.012, plat.z1 - plat.z0 - 0.04], [(plat.x0 + plat.x1) / 2, W.y0 - 0.014, (plat.z0 + plat.z1) / 2], "#c9b48a");
  // The mannequins: legs, a torso in its coat, shoulders, arms, a head, a hat on one.
  const stand = W.y0 - 0.008;
  for (const [x, coat, legs, hat] of [
    [W.x0 + 0.62, "#8a2f2a", "#2f3b52", "#2b2725"],
    [W.x1 - 0.72, "#4a6f8a", "#d9cdb4", ""],
  ] as [number, string, string, string][]) {
    const z = (plat.z0 + plat.z1) / 2;
    for (const s2 of [-1, 1]) shopIn.cylinder(0.045, 0.04, 0.78, [x + s2 * 0.07, stand + 0.39, z], legs, undefined, 8);
    shopIn.cylinder(0.17, 0.24, 0.72, [x, stand + 1.12, z], coat, undefined, 12);
    shopIn.box([0.42, 0.08, 0.2], [x, stand + 1.5, z], coat);
    for (const s2 of [-1, 1]) shopIn.bar([x + s2 * 0.21, stand + 1.5, z], [x + s2 * 0.25, stand + 0.98, z + 0.04], 0.04, coat);
    shopIn.cylinder(0.035, 0.04, 0.1, [x, stand + 1.58, z], "#e9e2d3", undefined, 8);
    const head = new THREE.SphereGeometry(0.1, 12, 10);
    head.scale(0.9, 1.15, 0.95);
    head.translate(x, stand + 1.74, z);
    shopIn.raw(head, "#e9e2d3");
    if (hat) {
      shopIn.cylinder(0.16, 0.16, 0.015, [x, stand + 1.84, z], hat, undefined, 14);
      shopIn.cylinder(0.09, 0.1, 0.1, [x, stand + 1.9, z], hat, undefined, 12);
    }
  }
  // The rail behind, its garments hung side on.
  const railZ = SHOP_BACK - 0.28;
  shopIn.bar([W.x0 + 0.1, G + 1.85, railZ], [W.x1 - 0.1, G + 1.85, railZ], 0.015, "#6b6f78");
  for (const x of [W.x0 + 0.1, W.x1 - 0.1]) shopIn.bar([x, G + 0.16, railZ], [x, G + 1.85, railZ], 0.015, "#6b6f78");
  {
    const r = seeded(91);
    let k = 0;
    for (let x = W.x0 + 0.24; x < W.x1 - 0.2; x += 0.1 + r() * 0.04) hangGarment(shopIn, x, G + 1.85, railZ, k++, GARMENT_COLORS[Math.floor(r() * GARMENT_COLORS.length)], r, 0.78);
  }
  for (let k = 0; k < 3; k++) {
    const x = W.x0 + 0.45 + k * 0.85;
    shopIn.cylinder(0.06, 0.06, 0.08, [x, G + 3.14, iz0 + 0.45], "#2b2725", undefined, 10);
    // Its lamp half a centimetre under it (half a millimetre flickered).
    lit.always.cylinder(0.045, 0.045, 0.005, [x, G + 3.093, iz0 + 0.45], "#fff1d8", undefined, 10);
  }

  // The venue's doorway: a steel frame set within the wall's depth (so
  // nothing of it pokes into the stair), its casing just proud of the face
  // (each piece clear of the next: overlapping, they flickered), a roller
  // shutter's box over it and its rails, rolled up; a light under the box;
  // over that, the name's sign inside the building's corner. A threshold
  // plate across the doorway's foot, a hair over the pavement and the
  // landing. The poster case, the corner sign's brackets.
  for (const [x, side] of [
    [DOOR[0], -1],
    [DOOR[1], 1],
  ] as [number, number][]) {
    out.box([0.08, 2.36, WALL - 0.02], [x, G + 1.18, z0 + WALL / 2], STEEL);
    out.box([0.1, 2.4, 0.04], [x + side * 0.03, G + 1.2, z0 - 0.02], "#2c2e32");
    out.box([0.06, 2.46, 0.07], [x + side * 0.12, G + 1.23, z0 - 0.075], "#5b5f66");
  }
  out.box([DOOR_W - 0.08, 0.08, WALL - 0.02], [DOOR_MID, G + 2.4, z0 + WALL / 2], STEEL);
  out.box([DOOR_W + 0.26, 0.1, 0.04], [DOOR_MID, G + 2.45, z0 - 0.02], "#2c2e32");
  out.box([DOOR_W + 0.4, 0.27, 0.27], [DOOR_MID, G + 2.65, z0 - 0.175], "#5b5f66");
  out.box([DOOR_W + 0.3, 0.035, 0.05], [DOOR_MID, G + 2.5, z0 - 0.09], "#3c3f44");
  out.box([DOOR_W - 0.08, 0.02, WALL + 0.1], [DOOR_MID, G + 0.03, z0 + WALL / 2 - 0.05], "#55595f");
  lit.outside.box([0.5, 0.02, 0.1], [DOOR_MID, G + 2.5, z0 - 0.24], "#fff3d6");
  // The opening: a concrete coping on its parapet; a steel railing on that,
  // posts and balusters under a flat top rail; the flowerbed in front.
  const opw = OP.x1 - OP.x0;
  const opc = (OP.x0 + OP.x1) / 2;
  out.box([opw, 0.06, WALL + 0.06], [opc, OP.parapet + 0.03, z0 + WALL / 2], "#8a8780");
  const railY = OP.parapet + 0.06;
  const RAIL = "#2c2e32";
  out.box([opw - 0.06, 0.04, 0.06], [opc, railY + 0.74, z0 + WALL / 2], RAIL);
  out.box([opw - 0.06, 0.025, 0.025], [opc, railY + 0.1, z0 + WALL / 2], RAIL);
  const posts = Math.ceil(opw / 1.4);
  for (let k = 0; k <= posts; k++) out.box([0.045, 0.72, 0.045], [OP.x0 + 0.06 + ((opw - 0.12) * k) / posts, railY + 0.36, z0 + WALL / 2], RAIL);
  for (let x = OP.x0 + 0.18; x < OP.x1 - 0.1; x += 0.13) out.box([0.016, 0.6, 0.016], [x, railY + 0.42, z0 + WALL / 2], RAIL);
  flowerbed(out);
  out.box([0.26, 3.3, 0.72], [x1 - 0.32, up + 1.85, z0 - 0.38], "#111114");
  for (const y of [up + 0.45, up + 3.25]) out.box([0.08, 0.06, 0.5], [x1 - 0.32, y, z0 - 0.2], STEEL);
  // A concrete plinth along the foot of the front, but the doorway; the street number; the meters, their pipes, a downpipe, round the east side.
  out.box([FLOWERBED.x0 - x0, 0.3, 0.05], [(x0 + FLOWERBED.x0) / 2, G + 0.15, z0 - 0.025], "#77746d");
  out.box([x1 - DOOR[1] - 0.15, 0.3, 0.05], [(DOOR[1] + 0.15 + x1) / 2, G + 0.15, z0 - 0.025], "#77746d");
  out.box([0.32, 0.12, 0.02], [x0 + 0.5, G + 2.2, z0 - 0.01], "#2f5d8a");
  out.box([0.14, 0.5, 0.34], [x1 + 0.07, G + 1.55, z0 + 2.2], "#c9ccd0");
  lit.always.box([0.005, 0.12, 0.18], [x1 + 0.143, G + 1.62, z0 + 2.2], "#dfe8e0");
  out.box([0.16, 0.32, 0.26], [x1 + 0.08, G + 0.85, z0 + 3.0], "#d6d2c6");
  out.bar([x1 + 0.08, G, z0 + 3.0], [x1 + 0.08, G + 0.7, z0 + 3.0], 0.025, "#b8a35a");
  out.bar([x1 + 0.06, G + 1.3, z0 + 2.2], [x1 + 0.06, G + 3.0, z0 + 2.2], 0.03, "#8a8e93");
  out.bar([x1 + 0.1, G, z1 - 0.3], [x1 + 0.1, top + 0.3, z1 - 0.3], 0.05, "#8a8e93");
  // The vending machine in the nook beside the building is its own (VendingMachine); its can bin.
  const V = VENDING;
  out.cylinder(0.17, 0.15, 0.55, [V.x1 + 0.26, G + 0.275, V.z0 + 0.22], "#2f6a8a", undefined, 14);
  out.cylinder(0.12, 0.12, 0.02, [V.x1 + 0.26, G + 0.56, V.z0 + 0.22], "#1d1f22", undefined, 14);
  // The stand sign on the pavement east of the door; a doormat; the A-frame easel.
  out.box([0.18, 0.08, 0.6], [STAND_SIGN[0], G + 0.04, STAND_SIGN[2]], STEEL);
  out.box([0.16, 1.2, 0.56], [STAND_SIGN[0], G + 0.68, STAND_SIGN[2]], "#111114");
  out.box([1.2, 0.015, 0.6], [DOOR_MID, G + 0.025, z0 - 0.36], "#2b2b2e");
  const [bx, , bz] = BOARD_AT;
  for (const s of [-1, 1]) out.box([0.68, 0.95, 0.04], [bx, G + 0.47, bz + s * 0.13], "#3b3330", [s * -0.2, 0, 0]);

  // --- the first stair, down to reception --------------------------------------------------------
  // The street landing (its top just under the tiles laid on it), the steps
  // (each solid down to the basement, a yellow nosing), reception's landing,
  // a handrail along the partition, tubes overhead.
  inside.box([STAIR.x1 - STAIR.top, 0.3, STAIR_W], [(STAIR.top + STAIR.x1) / 2, G - 0.145, STAIR_Z], "#3a3a3e");
  for (let i = 0; i < STAIR.steps; i++) {
    const xa = STAIR.top - (i + 1) * TREAD;
    const y = G - (i + 0.5) * RISE;
    inside.box([TREAD, y - FLOOR_Y, STAIR_W], [xa + TREAD / 2, (y + FLOOR_Y) / 2, STAIR_Z], "#38383c");
    inside.box([0.05, 0.012, STAIR_W - 0.04], [xa + 0.025, y + 0.006, STAIR_Z], "#d9b42a");
  }
  inside.box([STAIR.foot - STAIR.x0, LANDING_Y - FLOOR_Y, STAIR_W], [(STAIR.x0 + STAIR.foot) / 2, (LANDING_Y + FLOOR_Y) / 2, STAIR_Z], "#3a3a3e");
  inside.bar([STAIR.top + 0.2, G + 0.9, STAIR.z1 - 0.07], [STAIR.foot, LANDING_Y + 0.9, STAIR.z1 - 0.07], 0.025, "#b9bdc2");
  for (let x = STAIR.top; x > STAIR.foot - 0.01; x -= 1.0) {
    const y = LANDING_Y + ((x - STAIR.foot) / (STAIR.top - STAIR.foot)) * (G - LANDING_Y);
    inside.bar([x, y + 0.9, STAIR.z1 - 0.07], [x, y + 0.9, STAIR.z1 - 0.01], 0.015, "#b9bdc2");
  }
  // The stairwell: its end wall behind reception, its ceiling, the partition (the hall's door in it).
  inside.box([WALL, SHAFT_TOP - FLOOR_Y, STAIR_W], [(STAIR_END.x0 + STAIR_END.x1) / 2, (FLOOR_Y + SHAFT_TOP) / 2, STAIR_Z], BLACK);
  inside.box([STAIR.x1 - STAIR_END.x0, 0.15, STAIR_W], [(STAIR_END.x0 + STAIR.x1) / 2, SHAFT_TOP + 0.075, STAIR_Z], "#2a2a2e");
  const pz = (PARTITION.z0 + PARTITION.z1) / 2;
  const pd = PARTITION.z1 - PARTITION.z0;
  inside.box([HALL_DOOR[0] - PARTITION.x0, SHAFT_TOP - FLOOR_Y, pd], [(PARTITION.x0 + HALL_DOOR[0]) / 2, (FLOOR_Y + SHAFT_TOP) / 2, pz], BLACK);
  inside.box([PARTITION.x1 - HALL_DOOR[1], SHAFT_TOP - FLOOR_Y, pd], [(HALL_DOOR[1] + PARTITION.x1) / 2, (FLOOR_Y + SHAFT_TOP) / 2, pz], BLACK);
  const doorTop = LANDING_Y + HALL_DOOR_HEIGHT;
  inside.box([HALL_DOOR[1] - HALL_DOOR[0], SHAFT_TOP - doorTop, pd], [HALL_DOOR_MID, (doorTop + SHAFT_TOP) / 2, pz], BLACK);
  inside.box([HALL_DOOR[1] - HALL_DOOR[0], LANDING_Y - FLOOR_Y, pd], [HALL_DOOR_MID, (FLOOR_Y + LANDING_Y) / 2, pz], BLACK);
  // Its lights, warm, on the flat ceiling, down its length.
  for (const x of [-51.2, -53.4, -55.6, -57.8]) lit.always.box([0.5, 0.04, 0.12], [x, G + CEILING_OVER - 0.025, STAIR_Z], "#ffe2b8");
  // The hall's door's frame: steel jambs and head, through the partition, a threshold.
  for (const x of HALL_DOOR) inside.box([0.08, HALL_DOOR_HEIGHT + 0.04, pd + 0.06], [x, LANDING_Y + (HALL_DOOR_HEIGHT + 0.04) / 2, pz], "#3c4046");
  inside.box([HALL_DOOR[1] - HALL_DOOR[0] - 0.08, 0.08, pd + 0.06], [HALL_DOOR_MID, doorTop + 0.04, pz], "#3c4046");
  inside.box([HALL_DOOR[1] - HALL_DOOR[0] - 0.08, 0.02, pd + 0.08], [HALL_DOOR_MID, LANDING_Y + 0.01, pz], "#5b5f66");
  // Its exit sign, on the hall's side over it, for the way out.
  lit.always.box([0.38, 0.17, 0.03], [HALL_DOOR_MID, doorTop + 0.36, PARTITION.z1 + 0.02], "#2fbf5a");

  // Reception: a counter from the south wall (its gate beside it:
  // ReceptionGate), facing the stair, a stool behind it; on its top the cash tray, the drink-ticket tin, a pad of
  // tickets, a rack of flyers, the little lamp.
  const R = RECEPTION;
  const rz = (R.z0 + R.z1) / 2;
  inside.box([R.x1 - R.x0, 1.0, R.z1 - R.z0], [(R.x0 + R.x1) / 2, LANDING_Y + 0.5, rz], "#232023");
  inside.box([R.x1 - R.x0 + 0.1, 0.04, R.z1 - R.z0 + 0.06], [(R.x0 + R.x1) / 2 + 0.05, LANDING_Y + 1.02, rz], "#6a5240");
  inside.box([0.18, 0.03, 0.13], [R.x1 - 0.12, LANDING_Y + 1.055, R.z0 + 0.12], "#3a3d42");
  inside.cylinder(0.055, 0.055, 0.09, [R.x1 - 0.12, LANDING_Y + 1.085, R.z1 - 0.1], "#b59a4a", undefined, 12);
  inside.box([0.1, 0.02, 0.13], [R.x0 + 0.13, LANDING_Y + 1.05, R.z1 - 0.11], "#e8e2d2");
  inside.bar([R.x0 + 0.12, LANDING_Y + 1.04, R.z0 + 0.12], [R.x0 + 0.2, LANDING_Y + 1.42, R.z0 + 0.12], 0.012, STEEL);
  lit.signs.cylinder(0.05, 0.09, 0.08, [R.x0 + 0.2, LANDING_Y + 1.4, R.z0 + 0.12], "#ffe2a8", undefined, 10);
  const [sx, sz] = RECEPTION_STOOL;
  inside.cylinder(0.17, 0.17, 0.05, [sx, LANDING_Y + 0.64, sz], "#3a3d42", undefined, 14);
  inside.bar([sx, LANDING_Y, sz], [sx, LANDING_Y + 0.62, sz], 0.022, STEEL);
  inside.cylinder(0.19, 0.19, 0.015, [sx, LANDING_Y + 0.01, sz], STEEL, undefined, 14);

  // --- the second stair, through the door: the landing, the flight down east ---------------------
  const S2 = STAIR2;
  const S2W = STAIR2_WALLS;
  inside.box([S2.x1 - S2.x0, LANDING_Y - FLOOR_Y, S2.turnZ1 - PARTITION.z1], [(S2.x0 + S2.x1) / 2, (FLOOR_Y + LANDING_Y) / 2, (PARTITION.z1 + S2.turnZ1) / 2], "#38383c");
  // The walls: the landing's sides, the store's stretch of the flight's
  // south side, the landing's stretch of its north; full height.
  for (const b of [S2W.west, S2W.east, { ...S2W.south, x1: DRINK_STORE.x1 }, { ...S2W.north, x1: S2.x1 }]) inside.box([b.x1 - b.x0, STAIR2_TOP - FLOOR_Y, b.z1 - b.z0], [(b.x0 + b.x1) / 2, (FLOOR_Y + STAIR2_TOP) / 2, (b.z0 + b.z1) / 2], BLACK);
  // The flight itself an open steel stair, so the bar sees through it to the
  // stage: checker-plate treads on two stringers, a post under its middle;
  // a balustrade along its north side and along its south past the store;
  // over the open sides, only the bulkheads between the hall's ceiling and
  // the stair's.
  const NW = S2W.north;
  const SW = S2W.south;
  const nwz = (NW.z0 + NW.z1) / 2;
  const swz = (SW.z0 + SW.z1) / 2;
  const stepTop = (x: number) => LANDING_Y - (Math.min(S2.steps - 1, Math.floor((x - S2.x1) / TREAD2)) + 0.5) * RISE2;
  for (let i = 0; i < S2.steps; i++) {
    const xa = S2.x1 + i * TREAD2;
    const y = LANDING_Y - (i + 0.5) * RISE2;
    inside.box([TREAD2 + 0.03, 0.045, NW.z1 - SW.z1], [xa + TREAD2 / 2, y - 0.0225, (SW.z1 + NW.z1) / 2], "#5a5d62");
    inside.box([0.05, 0.012, NW.z1 - SW.z1 - 0.04], [xa + TREAD2 - 0.025, y + 0.006, (SW.z1 + NW.z1) / 2], "#d9b42a");
  }
  for (const b of [NW, { ...SW, x0: DRINK_STORE.x1 }]) inside.box([b.x1 - b.x0, STAIR2_TOP - CEILING_Y, b.z1 - b.z0], [(b.x0 + b.x1) / 2, (CEILING_Y + STAIR2_TOP) / 2, (b.z0 + b.z1) / 2], BLACK);
  const run2 = Math.hypot(S2.footX - S2.x1, LANDING_Y - FLOOR_Y);
  const pitch = Math.atan2(LANDING_Y - FLOOR_Y, S2.footX - S2.x1);
  for (const z of [NW.z1 - 0.02, SW.z1 + 0.02]) inside.box([run2, 0.24, 0.03], [(S2.x1 + S2.footX) / 2, (LANDING_Y + FLOOR_Y) / 2 - 0.13, z], "#2e3034", [0, 0, -pitch]);
  const midX = (S2.x1 + S2.footX) / 2;
  for (const z of [NW.z1 - 0.06, SW.z1 + 0.06]) inside.box([0.07, (LANDING_Y + FLOOR_Y) / 2 - 0.25 - FLOOR_Y, 0.07], [midX, (FLOOR_Y + (LANDING_Y + FLOOR_Y) / 2 - 0.25) / 2, z], "#2e3034");
  const RAIL2 = "#2c2e32";
  const railAt = (x: number, over: number, z: number): Vec3 => [x, LANDING_Y - ((x - S2.x1) / (S2.footX - S2.x1)) * (LANDING_Y - FLOOR_Y) + over, z];
  for (const [from, z] of [
    [S2.x1, nwz],
    [DRINK_STORE.x1, swz],
  ] as [number, number][]) {
    inside.bar(railAt(from - 0.05, 0.95, z), railAt(S2.footX + 0.05, 0.95, z), 0.025, "#b9bdc2");
    // Past the foot, level, then down to a post; past the top the same.
    const foot = railAt(S2.footX + 0.05, 0.95, z);
    inside.bar(foot, [S2.footX + 0.35, foot[1], z], 0.025, "#b9bdc2");
    inside.bar([S2.footX + 0.35, foot[1], z], [S2.footX + 0.35, FLOOR_Y, z], 0.022, "#b9bdc2");
    const head = railAt(from - 0.05, 0.95, z);
    if (from === S2.x1) {
      inside.bar(head, [from - 0.35, head[1], z], 0.025, "#b9bdc2");
      inside.bar([from - 0.35, head[1], z], [from - 0.35, LANDING_Y, z], 0.022, "#b9bdc2");
    }
    inside.bar(railAt(from, 0.12, z), railAt(S2.footX, 0.12, z), 0.012, RAIL2);
    for (let x = from + 0.04; x < S2.footX; x += 0.7) inside.box([0.045, railAt(x, 0.95, z)[1] - stepTop(x), 0.045], [x, (railAt(x, 0.95, z)[1] + stepTop(x)) / 2, z], RAIL2);
    for (let x = from + 0.15; x < S2.footX - 0.05; x += 0.13) {
      const y0 = railAt(x, 0.12, z)[1];
      const y1 = railAt(x, 0.95, z)[1];
      inside.box([0.016, y1 - y0, 0.016], [x, (y0 + y1) / 2, z], RAIL2);
    }
  }
  // Its lid, over the landing and the flight; the bulkhead where the flight meets the hall.
  inside.box([S2.x1 - S2W.west.x0, 0.15, S2W.north.z1 - PARTITION.z1], [(S2W.west.x0 + S2.x1) / 2, STAIR2_TOP + 0.075, (PARTITION.z1 + S2W.north.z1) / 2], "#2a2a2e");
  inside.box([S2.footX - S2.x1, 0.15, S2W.north.z1 - S2W.south.z0], [(S2.x1 + S2.footX) / 2, STAIR2_TOP + 0.075, (S2W.south.z0 + S2W.north.z1) / 2], "#2a2a2e");
  inside.box([0.15, STAIR2_TOP - CEILING_Y, FLIGHT2_W], [S2.footX - 0.075, (CEILING_Y + STAIR2_TOP) / 2, FLIGHT2_Z], BLACK);
  // Tubes overhead.
  lit.always.box([0.12, 0.04, 0.5], [(S2.x0 + S2.x1) / 2, STAIR2_TOP - 0.025, 81.3], "#ffe2b8");
  lit.always.box([0.5, 0.04, 0.12], [(S2.x1 + S2.footX) / 2, STAIR2_TOP - 0.025, FLIGHT2_Z], "#ffe2b8");

  // --- the basement --------------------------------------------------------------------------------
  // Its walls, black; the ground floor's slab over it (its underside the
  // ceiling), but over the stairs' shafts.
  inside.box([WALL, G - FLOOR_Y, z1 - z0], [x0 + WALL / 2, (FLOOR_Y + G) / 2, zc], BLACK);
  inside.box([WALL, G - FLOOR_Y, z1 - z0], [x1 - WALL / 2, (FLOOR_Y + G) / 2, zc], BLACK);
  inside.box([x1 - x0, G - FLOOR_Y, WALL], [xc, (FLOOR_Y + G) / 2, z1 - WALL / 2], BLACK);
  inside.box([x1 - x0, G - FLOOR_Y, WALL], [xc, (FLOOR_Y + G) / 2, z0 + WALL / 2], BLACK);
  const slab = (a: number, b: number, c: number, d: number) => inside.box([b - a, G - CEILING_Y, d - c], [(a + b) / 2, (CEILING_Y + G) / 2, (c + d) / 2], "#1c1a19");
  slab(ix0, STAIR_END.x0, iz0, iz1);
  slab(STAIR_END.x0, S2W.west.x0, PARTITION.z0, iz1);
  slab(S2W.west.x0, S2.footX, S2W.north.z1, iz1);
  slab(S2.x1, ix1, PARTITION.z0, S2W.south.z0);
  slab(S2.footX, ix1, S2W.south.z0, iz1);
  // The store's wall along the hall (it goes on as the stair's north wall),
  // the staff room's door in it: the wall either side and over it, a steel
  // frame, a kick plate on the hall's side (the leaf, and its sign over it,
  // are their own: see the meshes).
  {
    const nz = (S2W.north.z0 + S2W.north.z1) / 2;
    const nd = S2W.north.z1 - S2W.north.z0;
    const [d0, d1] = STAFF_DOOR;
    for (const [a, c] of [
      [STORE.x0, d0],
      [d1, STORE.x1],
    ])
      inside.box([c - a, CEILING_Y - FLOOR_Y, nd], [(a + c) / 2, (FLOOR_Y + CEILING_Y) / 2, nz], BLACK);
    inside.box([d1 - d0, CEILING_Y - FLOOR_Y - 2.05, nd], [(d0 + d1) / 2, (FLOOR_Y + 2.05 + CEILING_Y) / 2, nz], BLACK);
    for (const x of STAFF_DOOR) inside.box([0.06, 2.07, nd + 0.04], [x, FLOOR_Y + 1.035, nz], "#3c4046");
    inside.box([d1 - d0 - 0.06, 0.06, nd + 0.04], [(d0 + d1) / 2, FLOOR_Y + 2.08, nz], "#3c4046");
  }
  // --- the staff room: the office and store behind the stage ------------------------------------
  // A grey floor; its wall to the stairwell's hollow; a desk at the west
  // wall with a laptop, papers and a lamp, a chair; lockers and steel
  // shelves of cables and merch boxes along the south wall; road cases
  // stacked in the corner; a little fridge with a kettle on it; a cork board
  // of schedules; a strip light.
  {
    const SR = STAFF_ROOM;
    const cx = (SR.x0 + SR.x1) / 2;
    const cz = (SR.z0 + SR.z1) / 2;
    inside.box([SR.x1 - SR.x0, 0.05, SR.z1 - SR.z0], [cx, FLOOR_Y - 0.02, cz], "#5a5550");
    inside.box([STAIR_END.x0 - SR.x0, CEILING_Y - FLOOR_Y, 0.15], [(SR.x0 + STAIR_END.x0) / 2, (FLOOR_Y + CEILING_Y) / 2, SR.z0 - 0.075], BLACK);
    // The desk, its legs, the laptop (its screen lit), papers, a lamp; the chair.
    const dx = SR.x0 + 0.35;
    inside.box([0.7, 0.04, 1.3], [dx, FLOOR_Y + 0.74, 81.25], "#6a5240");
    for (const z of [80.65, 81.85]) inside.box([0.6, 0.72, 0.04], [dx, FLOOR_Y + 0.36, z], "#3a2c24");
    // The PC: two screens on their stands (lit: a spreadsheet of bookings,
    // the stage's camera), the tower under the desk, keyboard, mouse, speakers.
    for (const [z, glowc] of [
      [80.95, "#8fb4e0"],
      [81.5, "#9fd6b0"],
    ] as [number, string][]) {
      inside.box([0.04, 0.32, 0.52], [dx - 0.22, FLOOR_Y + 1.02, z], "#141416");
      lit.always.box([0.004, 0.28, 0.48], [dx - 0.198, FLOOR_Y + 1.02, z], glowc);
      inside.bar([dx - 0.25, FLOOR_Y + 0.76, z], [dx - 0.25, FLOOR_Y + 0.86, z], 0.02, "#2a2c30");
      inside.box([0.16, 0.012, 0.2], [dx - 0.25, FLOOR_Y + 0.766, z], "#2a2c30");
    }
    inside.box([0.16, 0.022, 0.46], [dx + 0.1, FLOOR_Y + 0.771, 81.22], "#1d1f22");
    inside.box([0.1, 0.02, 0.06], [dx + 0.12, FLOOR_Y + 0.77, 81.6], "#1d1f22");
    for (const z of [80.68, 81.78]) inside.box([0.12, 0.2, 0.12], [dx - 0.2, FLOOR_Y + 0.86, z], "#1a1a1c");
    inside.box([0.45, 0.42, 0.2], [dx - 0.05, FLOOR_Y + 0.21, 80.85], "#1d1f22");
    lit.always.box([0.004, 0.02, 0.02], [dx + 0.177, FLOOR_Y + 0.38, 80.85], "#4fd86a");
    for (let k = 0; k < 3; k++) inside.box([0.21, 0.004, 0.3], [dx + 0.08, FLOOR_Y + 0.763 + k * 0.004, 81.65 + k * 0.02], "#f2efe6", [0, 0.1 * k, 0]);
    inside.bar([dx - 0.2, FLOOR_Y + 0.76, 80.75], [dx - 0.05, FLOOR_Y + 1.15, 80.8], 0.01, STEEL);
    lit.always.cylinder(0.04, 0.07, 0.07, [dx - 0.02, FLOOR_Y + 1.13, 80.82], "#ffe2a8", undefined, 10);
    inside.box([0.44, 0.05, 0.44], [dx + 0.6, FLOOR_Y + 0.47, 81.25], "#2a2c30");
    inside.box([0.06, 0.5, 0.42], [dx + 0.83, FLOOR_Y + 0.75, 81.25], "#2a2c30");
    inside.bar([dx + 0.6, FLOOR_Y, 81.25], [dx + 0.6, FLOOR_Y + 0.45, 81.25], 0.02, STEEL);
    // Lockers and shelves along the south wall.
    // The cabinet: four steel doors, each a panel standing proud of the body
    // (the gaps between them are the body, darker), with louvred vents, a
    // handle, a name card, a lock; a plinth; boxes and a plant on top. (Its
    // seams were hairlines, which shimmered at any distance.)
    {
      const front = SR.z0 + 0.45;
      inside.box([1.3, 1.8, 0.45], [-60.95, FLOOR_Y + 0.9, SR.z0 + 0.225], "#4c535b");
      inside.box([1.3, 0.07, 0.452], [-60.95, FLOOR_Y + 0.035, SR.z0 + 0.226], "#2a2d31");
      const names = ["#f2efe6", "#ffd27a", "#f2efe6", "#9fd3ff"];
      for (let k = 0; k < 4; k++) {
        const x = -61.44 + k * 0.325;
        inside.box([0.31, 1.68, 0.012], [x, FLOOR_Y + 0.93, front + 0.006], "#66707a");
        for (let v = 0; v < 4; v++) inside.box([0.17, 0.012, 0.004], [x, FLOOR_Y + 1.55 + v * 0.035, front + 0.014], "#3a4047");
        for (let v = 0; v < 4; v++) inside.box([0.17, 0.012, 0.004], [x, FLOOR_Y + 0.25 + v * 0.035, front + 0.014], "#3a4047");
        const hx = x + (k % 2 ? -0.12 : 0.12);
        inside.box([0.016, 0.13, 0.012], [hx, FLOOR_Y + 1.0, front + 0.018], STEEL);
        inside.cylinder(0.011, 0.011, 0.006, [hx, FLOOR_Y + 1.12, front + 0.015], "#c9ccd0", [Math.PI / 2, 0, 0], 8);
        inside.box([0.09, 0.035, 0.003], [x, FLOOR_Y + 1.36, front + 0.0135], names[k]);
      }
      // On top: a carton of flyers, a smaller box, a pothos trailing over the edge.
      inside.box([0.4, 0.22, 0.32], [-61.3, FLOOR_Y + 1.91, SR.z0 + 0.2], "#a08262", [0, 0.05, 0]);
      inside.box([0.24, 0.14, 0.22], [-60.95, FLOOR_Y + 1.87, SR.z0 + 0.22], "#1d1d1f", [0, -0.1, 0]);
      inside.cylinder(0.08, 0.06, 0.12, [-60.5, FLOOR_Y + 1.86, SR.z0 + 0.25], "#c8302b", undefined, 10);
      for (let k = 0; k < 6; k++) inside.raw(new THREE.SphereGeometry(0.045, 6, 4).scale(1, 0.6, 1).translate(-60.5 + (k % 3 - 1) * 0.05, FLOOR_Y + 1.95 - (k > 2 ? 0.12 + k * 0.05 : 0), SR.z0 + 0.3 + (k > 2 ? 0.12 : (k - 1) * 0.04)), k % 2 ? "#3f7a3a" : "#57924a");
    }
    for (const x of [-59.98, -58.42]) inside.box([0.03, 1.8, 0.03], [x, FLOOR_Y + 0.9, SR.z0 + 0.42], STEEL);
    for (const y of [0.25, 0.8, 1.35, 1.78]) {
      inside.box([1.6, 0.025, 0.42], [-59.2, FLOOR_Y + y, SR.z0 + 0.22], STEEL);
      if (y < 1.7)
        for (let k = 0; k < 3; k++) inside.box([0.4, 0.3, 0.34], [-59.75 + k * 0.52, FLOOR_Y + y + 0.165, SR.z0 + 0.22], ["#a08262", "#1d1d1f", "#8a2f39"][(k + Math.round(y * 4)) % 3]);
    }
    // Road cases in the north-west corner, black, their aluminium edges.
    for (const [w, h, d, y, x] of [
      [1.0, 0.62, 0.72, 0.31, SR.x0 + 0.52],
      [0.85, 0.5, 0.66, 0.87, SR.x0 + 0.5],
    ] as [number, number, number, number, number][]) {
      inside.box([w, h, d], [x, FLOOR_Y + y, SR.z1 - 0.42], "#1a1a1c");
      inside.box([w + 0.01, 0.03, d + 0.01], [x, FLOOR_Y + y + h / 2 - 0.05, SR.z1 - 0.42], "#9aa0a6");
      inside.box([w + 0.01, 0.03, d + 0.01], [x, FLOOR_Y + y - h / 2 + 0.03, SR.z1 - 0.42], "#9aa0a6");
    }
    // The fridge by the east wall, a kettle and cups on it.
    inside.box([0.48, 0.85, 0.5], [SR.x1 - 0.27, FLOOR_Y + 0.425, 80.65], "#e4e6e8");
    inside.cylinder(0.08, 0.09, 0.2, [SR.x1 - 0.32, FLOOR_Y + 0.95, 80.6], "#c9ccd0", undefined, 12);
    for (let k = 0; k < 2; k++) inside.cylinder(0.035, 0.03, 0.09, [SR.x1 - 0.15, FLOOR_Y + 0.895, 80.5 + k * 0.1], "#f0eee8", undefined, 8);
    // The cork board, papers pinned to it.
    inside.box([0.02, 0.62, 0.95], [SR.x1 - 0.022, FLOOR_Y + 1.55, 81.7], "#b08a5a");
    for (let k = 0; k < 4; k++) inside.box([0.004, 0.2, 0.15], [SR.x1 - 0.034, FLOOR_Y + 1.48 + (k % 2) * 0.22, 81.4 + k * 0.17], ["#f2efe6", "#ffd27a", "#f2efe6", "#9fd3ff"][k], [0.06 * (k - 1.5), 0, 0]);
    // The little table and its two chairs, mugs on it; a clock and a framed
    // photo of a gig on the north wall; jackets on a hook; a bin.
    {
      const { x, z } = STAFF_TABLE;
      inside.cylinder(0.3, 0.3, 0.03, [x, FLOOR_Y + 0.72, z], WOOD_TOP, undefined, 16);
      inside.bar([x, FLOOR_Y, z], [x, FLOOR_Y + 0.71, z], 0.03, STEEL);
      inside.cylinder(0.2, 0.2, 0.02, [x, FLOOR_Y + 0.01, z], STEEL, undefined, 12);
      for (const k of [-1, 1]) inside.cylinder(0.04, 0.035, 0.09, [x + k * 0.1, FLOOR_Y + 0.78, z + k * 0.06], k > 0 ? "#c8302b" : "#f0eee8", undefined, 8);
      for (const [cx2, cz2, yaw] of STAFF_TABLE_CHAIRS) {
        // Its back away from the table (a sitter faces the table: yaw -π/2 faces +x).
        const away = yaw < 0 ? -1 : 1;
        inside.box([0.42, 0.04, 0.42], [cx2, FLOOR_Y + 0.45, cz2], "#2f5d57");
        inside.box([0.04, 0.42, 0.42], [cx2 + away * 0.19, FLOOR_Y + 0.68, cz2], "#2f5d57");
        for (const [lx, lz] of [
          [-0.17, -0.17],
          [0.17, -0.17],
          [-0.17, 0.17],
          [0.17, 0.17],
        ])
          inside.bar([cx2 + lx, FLOOR_Y, cz2 + lz], [cx2 + lx, FLOOR_Y + 0.44, cz2 + lz], 0.012, STEEL);
      }
    }
    // The clock over the table: its white plastic case and face, its twelve
    // marks, all part of the room's one mesh (its hands: CheapClock).
    inside.cylinder(0.17, 0.17, 0.04, [-61.0, FLOOR_Y + 2.3, SR.z1 - 0.02], "#eceae4", [Math.PI / 2, 0, 0], 20);
    inside.cylinder(0.15, 0.15, 0.006, [-61.0, FLOOR_Y + 2.3, SR.z1 - 0.042], "#fbfaf6", [Math.PI / 2, 0, 0], 20);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      inside.box([k % 3 ? 0.008 : 0.014, k % 3 ? 0.02 : 0.03, 0.003], [-61.0 + Math.sin(a) * 0.125, FLOOR_Y + 2.3 + Math.cos(a) * 0.125, SR.z1 - 0.046], "#2b2b2e", [0, 0, -a]);
    }
    inside.box([0.7, 0.5, 0.03], [-59.6, FLOOR_Y + 1.75, SR.z1 - 0.015], "#1d1d1f");
    inside.box([0.62, 0.42, 0.01], [-59.6, FLOOR_Y + 1.75, SR.z1 - 0.035], "#6a4a8a");
    inside.box([0.62, 0.12, 0.012], [-59.6, FLOOR_Y + 1.62, SR.z1 - 0.036], "#c9a227");
    inside.box([0.5, 0.03, 0.06], [-62.2, FLOOR_Y + 1.85, SR.z1 - 0.03], STEEL);
    for (const [k, c] of [
      [0, "#1d2433"],
      [1, "#8a2f39"],
    ] as [number, string][])
      inside.box([0.4, 0.75, 0.1], [-62.4 + k * 0.32, FLOOR_Y + 1.45, SR.z1 - 0.08], c);
    inside.cylinder(0.14, 0.12, 0.34, [SR.x1 - 0.25, FLOOR_Y + 0.17, 82.8], "#3a3d42", undefined, 12);
    // Its walls lined, an office's and not the hall's black: pale plaster
    // over a sage wainscot, a wooden dado rail between (just off the walls,
    // clear of the door, under what's hung on them).
    {
      const dado = FLOOR_Y + 1.0;
      const lining = (axis: "x" | "z", at: number, from: number, to: number, out: number) => {
        const mid = (from + to) / 2;
        const len = to - from;
        const face = at + out * 0.007;
        const rail = at + out * 0.014;
        const box = (len2: number, h: number, d: number, y: number, c: string, pos: number) =>
          axis === "x" ? inside.box([d, h, len2], [pos, y, mid], c) : inside.box([len2, h, d], [mid, y, pos], c);
        box(len, dado - FLOOR_Y, 0.01, (FLOOR_Y + dado) / 2, "#7d8a80", face);
        box(len, CEILING_Y - dado, 0.01, (dado + CEILING_Y) / 2, "#d8d2c6", face);
        box(len, 0.05, 0.025, dado, "#6a5240", rail);
      };
      lining("x", SR.x0, SR.z0, SR.z1, 1);
      lining("x", SR.x1, SR.z0, SR.z1, -1);
      lining("z", SR.z0, SR.x0, SR.x1, 1);
      lining("z", SR.z1, SR.x0, STAFF_DOOR[0] - 0.1, -1);
    }
    // The strip light.
    inside.box([1.3, 0.04, 0.14], [cx, CEILING_Y - 0.02, cz], "#3c4046");
    lit.always.box([1.22, 0.01, 0.1], [cx, CEILING_Y - 0.045, cz], "#f4f8ff");
  }
  // Under the second stair's flight, where it's high enough: two road cases, a coil of cable on one.
  {
    const fz = (STAIR2.turnZ + STAIR2.turnZ1) / 2;
    inside.box([0.72, 0.82, 0.62], [-55.6, FLOOR_Y + 0.41, fz], "#1a1a1c");
    inside.box([0.56, 0.48, 0.56], [-54.92, FLOOR_Y + 0.24, fz], "#1d1d1f");
    for (const [x, w, h] of [
      [-55.6, 0.73, 0.82],
      [-54.92, 0.57, 0.48],
    ])
      for (const y of [0.04, h - 0.04]) inside.box([w, 0.03, 0.63], [x, FLOOR_Y + y, fz], "#9aa0a6");
    const coil = new THREE.TorusGeometry(0.16, 0.025, 6, 18);
    coil.rotateX(Math.PI / 2);
    coil.translate(-54.92, FLOOR_Y + 0.5, fz);
    inside.raw(coil, "#111113");
  }
  // Under the ceiling: two ducts with their hangers, the pipes along the
  // back wall (and one down its corner), a cable tray along the east wall,
  // the house lights' cans.
  for (const z of [85.6, 89.0]) {
    pipes.box([ix1 - STAGE.x1 - 0.4, 0.3, 0.5], [(STAGE.x1 + ix1) / 2, CEILING_Y - 0.17, z], "#5a5d60");
    for (let x = STAGE.x1 + 0.6; x < ix1 - 0.4; x += 2.4) pipes.bar([x, CEILING_Y - 0.02, z], [x, CEILING_Y - 0.32, z], 0.012, "#242528");
  }
  for (const [dz, rad, c] of [
    [0.2, 0.06, "#4e5156"],
    [0.38, 0.04, "#6e2f25"],
    [0.52, 0.05, "#45484d"],
    [0.66, 0.03, "#86692c"],
  ] as [number, number, string][]) {
    pipes.cylinder(rad, rad, ix1 - BACKSTAGE_SIDE.x1, [(BACKSTAGE_SIDE.x1 + ix1) / 2, CEILING_Y - 0.12 - dz * 0.35, iz1 - dz], c, [0, 0, Math.PI / 2], 10);
    for (let x = BACKSTAGE_SIDE.x1 + 0.8; x < ix1; x += 1.6) pipes.bar([x, CEILING_Y, iz1 - dz], [x, CEILING_Y - 0.12 - dz * 0.35, iz1 - dz], 0.006, "#242528");
  }
  pipes.cylinder(0.06, 0.06, CEILING_Y - FLOOR_Y, [ix1 - 0.15, (FLOOR_Y + CEILING_Y) / 2, iz1 - 0.15], "#4e5156", undefined, 10);
  inside.box([0.06, 0.06, iz1 - HALL_Z0 - 1], [ix1 - 0.2, CEILING_Y - 0.12, (HALL_Z0 + iz1) / 2], STEEL);
  for (const [x, z] of [
    [-58.0, 85.2],
    [-55.0, 85.2],
    [-52.0, 85.2],
    [-58.0, 88.6],
    [-55.0, 88.6],
    [-52.0, 88.6],
    [-55.5, 90.9],
    [-51.9, 82.9],
  ]) {
    inside.cylinder(0.09, 0.09, 0.1, [x, CEILING_Y - 0.05, z], "#1e1e22", undefined, 10);
    lit.house.cylinder(0.065, 0.065, 0.005, [x, CEILING_Y - 0.1, z], "#ffe7c0", undefined, 10);
  }
  // Round the clock, the pipes it's known for: thin, near black like the
  // walls and grimy (their own texture), so the clock stays what you see.
  // Two risers down either side of it (one into the wall at an elbow, one
  // to a valve), a gas line over it, a lagged pipe in its bands under it,
  // a gauge, a conduit to a junction box; couplings and brackets on them.
  {
    const wz = iz1;
    const PZ = wz - 0.09;
    const coupling = (x: number, y: number, rad: number, c: string) => pipes.cylinder(rad + 0.012, rad + 0.012, 0.05, [x, y, PZ], c, undefined, 10);
    const riser = (x: number, rad: number, y0: number, c: string) => {
      pipes.cylinder(rad, rad, CEILING_Y - y0, [x, (y0 + CEILING_Y) / 2, PZ], c, undefined, 10);
      for (let y = y0 + 0.35; y < CEILING_Y - 0.2; y += 0.6) coupling(x, y, rad, c);
      pipes.box([0.03, 0.03, 0.09], [x, y0 + 0.5, wz - 0.045], "#3e4146");
      pipes.box([0.03, 0.03, 0.09], [x, CEILING_Y - 0.45, wz - 0.045], "#3e4146");
    };
    riser(-56.35, 0.035, FLOOR_Y + 1.45, "#4e5156");
    pipes.cylinder(0.035, 0.035, 0.09, [-56.35, FLOOR_Y + 1.45, wz - 0.045], "#2b2b2e", [Math.PI / 2, 0, 0], 10);
    pipes.cylinder(0.05, 0.05, 0.03, [-56.35, FLOOR_Y + 1.45, wz - 0.015], "#44474c", [Math.PI / 2, 0, 0], 10);
    riser(-54.45, 0.028, FLOOR_Y + 1.25, "#6e2f25");
    pipes.box([0.12, 0.1, 0.1], [-54.45, FLOOR_Y + 1.2, PZ], "#5a2820");
    const wheel = new THREE.TorusGeometry(0.075, 0.012, 6, 16);
    wheel.translate(-54.45, FLOOR_Y + 1.2, PZ - 0.1);
    pipes.raw(wheel, "#8a3328");
    pipes.bar([-54.45, FLOOR_Y + 1.2, PZ - 0.05], [-54.45, FLOOR_Y + 1.2, PZ - 0.1], 0.01, "#3e4146");
    // The gas line over the clock, yellow, held off the wall.
    pipes.cylinder(0.02, 0.02, 3.6, [-54.8, FLOOR_Y + 2.95, wz - 0.06], "#86692c", [0, 0, Math.PI / 2], 8);
    for (const x of [-56.45, -55.4, -53.3]) pipes.box([0.03, 0.03, 0.06], [x, FLOOR_Y + 2.95, wz - 0.03], "#3e4146");
    // The lagged pipe under it, silver, in bands; out from the wall past the risers.
    pipes.cylinder(0.055, 0.055, 3.3, [-54.9, FLOOR_Y + 1.5, wz - 0.2], "#77777a", [0, 0, Math.PI / 2], 12);
    for (let x = -56.45; x <= -53.4; x += 0.5) pipes.cylinder(0.059, 0.059, 0.025, [x, FLOOR_Y + 1.5, wz - 0.2], "#55555a", [0, 0, Math.PI / 2], 12);
    for (const x of [-56.35, -53.5]) pipes.box([0.03, 0.03, 0.15], [x, FLOOR_Y + 1.5, wz - 0.075], "#3e4146");
    // A pressure gauge off the grey riser, on a stub.
    pipes.cylinder(0.015, 0.015, 0.12, [-56.35, FLOOR_Y + 2.15, PZ - 0.06], "#3e4146", [Math.PI / 2, 0, 0], 6);
    pipes.cylinder(0.05, 0.05, 0.035, [-56.35, FLOOR_Y + 2.15, PZ - 0.13], "#2e3034", [Math.PI / 2, 0, 0], 14);
    pipes.cylinder(0.042, 0.042, 0.005, [-56.35, FLOOR_Y + 2.15, PZ - 0.152], "#8a857a", [Math.PI / 2, 0, 0], 14);
    // The conduit, up from a junction box beside the clock.
    pipes.box([0.12, 0.12, 0.05], [-53.55, FLOOR_Y + 2.35, wz - 0.03], "#262628");
    pipes.bar([-53.55, FLOOR_Y + 2.43, wz - 0.03], [-53.55, CEILING_Y, wz - 0.03], 0.012, "#5a5d62");
    pipes.bar([-53.55, FLOOR_Y + 2.27, wz - 0.03], [-53.55, FLOOR_Y + 2.0, wz - 0.03], 0.012, "#5a5d62");
    pipes.bar([-53.55, FLOOR_Y + 2.0, wz - 0.03], [-52.2, FLOOR_Y + 2.0, wz - 0.03], 0.012, "#5a5d62");
  }
  // By the hall's way in: an extinguisher on its stand, its sign over it.
  inside.box([0.24, 0.04, 0.2], [ix1 - 0.14, FLOOR_Y + 0.02, 83.35], "#2a2a2e");
  inside.cylinder(0.08, 0.08, 0.48, [ix1 - 0.14, FLOOR_Y + 0.28, 83.35], "#c8302b", undefined, 12);
  inside.cylinder(0.03, 0.04, 0.08, [ix1 - 0.14, FLOOR_Y + 0.56, 83.35], "#1d1f22", undefined, 8);
  inside.bar([ix1 - 0.14, FLOOR_Y + 0.55, 83.35], [ix1 - 0.22, FLOOR_Y + 0.3, 83.27], 0.01, "#1d1f22");
  inside.box([0.01, 0.12, 0.3], [ix1 - 0.005, FLOOR_Y + 1.1, 83.35], "#c8302b");
  // The cables from the stage to the PA, across the floor under gaffer tape.
  for (const dz of [-0.03, 0.03]) inside.bar([STAGE.x1 + 0.1, FLOOR_Y + 0.008, 87.75 + dz], [PA_DESK.x0, FLOOR_Y + 0.008, 87.75 + dz], 0.011, "#141416");
  for (let k = 0, x = STAGE.x1 + 0.8; x < PA_DESK.x0 - 0.3; k++, x += 1.1) inside.box([0.07, 0.006, 0.16], [x, FLOOR_Y + 0.019, 87.75], k % 2 ? "#a7abb0" : "#1e1e22");

  // The pillar (its flyers are its own: see the quads): a dark skirting and
  // cap band, a wood ledge round it at
  // elbow height for drinks on brackets, a fill speaker high on its back
  // facing the hall's back, a conduit down it.
  {
    const { x, z, half } = PILLAR;
    const ph = CEILING_Y - FLOOR_Y;
    inside.box([half * 2, ph, half * 2], [x, (FLOOR_Y + CEILING_Y) / 2, z], BLACK);
    inside.box([half * 2 + 0.02, 0.14, half * 2 + 0.02], [x, FLOOR_Y + 0.07, z], "#2a2624");
    inside.box([half * 2 + 0.02, 0.08, half * 2 + 0.02], [x, CEILING_Y - 0.04, z], "#2a2624");
    const LEDGE = 0.17;
    const ly = FLOOR_Y + 1.08;
    for (const s of [-1, 1]) {
      inside.box([half * 2 + LEDGE * 2 + 0.04, 0.035, LEDGE], [x, ly, z + s * (half + LEDGE / 2 + 0.02)], "#6a5240");
      inside.box([LEDGE, 0.035, half * 2 + 0.04], [x + s * (half + LEDGE / 2 + 0.02), ly, z], "#6a5240");
      for (const t of [-0.12, 0.12]) {
        inside.box([0.02, 0.1, LEDGE * 0.8], [x + t, ly - 0.07, z + s * (half + LEDGE / 2)], "#2e3034");
        inside.box([LEDGE * 0.8, 0.1, 0.02], [x + s * (half + LEDGE / 2), ly - 0.07, z + t], "#2e3034");
      }
    }
    inside.box([0.24, 0.34, 0.2], [x, CEILING_Y - 0.4, z + half + 0.12], "#1a1a1c", [0.25, 0, 0]);
    inside.box([0.2, 0.28, 0.005], [x, CEILING_Y - 0.4, z + half + 0.222], "#3a342c", [0.25, 0, 0]);
    inside.bar([x - half - 0.03, FLOOR_Y + 0.16, z + 0.12], [x - half - 0.03, CEILING_Y - 0.1, z + 0.12], 0.014, "#5a5d62");
  }
  // The lockers, on the east wall.
  const L = LOCKERS;
  inside.box([L.x1 - L.x0, 1.8, L.z1 - L.z0], [(L.x0 + L.x1) / 2, FLOOR_Y + 0.9, (L.z0 + L.z1) / 2], "#5e6670");
  // The bench under the clock: a board on two legs, its back to the wall.
  const B = BENCH;
  inside.box([B.x1 - B.x0, 0.05, B.z1 - B.z0], [(B.x0 + B.x1) / 2, FLOOR_Y + 0.44, (B.z0 + B.z1) / 2], "#6a5240");
  for (const x of [B.x0 + 0.15, B.x1 - 0.15]) inside.box([0.06, 0.42, B.z1 - B.z0 - 0.06], [x, FLOOR_Y + 0.21, (B.z0 + B.z1) / 2], STEEL);

  // The name over the stage: a black hexagon on the curtain, a steel rim
  // round it (the name's on its face, its bulbs round its edge: see the meshes).
  {
    const zc = (STAGE.z0 + STAGE.z1) / 2;
    const sy = STAGE_Y + 1.95;
    const slab = new THREE.ExtrudeGeometry(new THREE.Shape(STAGE_SIGN_HEX.map(([u, v]) => new THREE.Vector2(u, v))), { depth: 0.05, bevelEnabled: false });
    slab.deleteAttribute("uv");
    slab.rotateY(Math.PI / 2);
    slab.translate(ix0 + 0.015, sy, zc);
    inside.raw(slab, "#111114");
    const at = ([u, v]: [number, number]): Vec3 => [ix0 + 0.068, sy + v, zc - u];
    STAGE_SIGN_HEX.forEach((p, i) => inside.bar(at(p), at(STAGE_SIGN_HEX[(i + 1) % STAGE_SIGN_HEX.length]), 0.012, "#9aa0a6"));
  }
  // The stage: raised, a black skirt, a white tape line along its edge, its wedges.
  const s = STAGE;
  inside.box([s.x1 - s.x0, s.height, s.z1 - s.z0], [(s.x0 + s.x1) / 2, FLOOR_Y + s.height / 2, (s.z0 + s.z1) / 2], "#1f1c1b");
  inside.box([0.05, 0.004, s.z1 - s.z0], [s.x1 - 0.06, STAGE_Y + 0.009, (s.z0 + s.z1) / 2], "#e8e4da");
  for (const [x, z] of [
    [-61.3, 86.0],
    [-60.9, 87.9],
  ])
    inside.box([0.3, 0.004, 0.05], [x, STAGE_Y + 0.009, z], "#e8c13a", [0, 0.6, 0]);
  // Wedges along the front, tipped up toward whoever's at the mic (−x).
  for (const z of STAGE_GEAR.mics.map(([, mz]) => mz)) {
    inside.box([0.42, 0.32, 0.6], [s.x1 - 0.32, STAGE_Y + 0.16, z], AMP, [0, 0, -0.45]);
    inside.box([0.01, 0.2, 0.5], [s.x1 - 0.32 - 0.193, STAGE_Y + 0.16 + 0.094, z], GRILLE, [0, 0, -0.45]);
  }
  // Amps against the west wall, facing the room: a half stack, a bass rig.
  STAGE_GEAR.amps.forEach(([x, z], i) => {
    const cab = i === 0 ? 0.75 : 0.9;
    inside.box([0.36, cab, 0.76], [x, STAGE_Y + cab / 2, z], AMP);
    inside.box([0.01, cab - 0.12, 0.66], [x + 0.185, STAGE_Y + cab / 2, z], GRILLE);
    inside.box([0.3, 0.26, 0.76], [x, STAGE_Y + cab + 0.13, z], AMP);
    inside.box([0.01, 0.06, 0.6], [x + 0.155, STAGE_Y + cab + 0.17, z], "#c9a227");
    for (let k = 0; k < 6; k++) inside.cylinder(0.016, 0.016, 0.03, [x + 0.16, STAGE_Y + cab + 0.09, z - 0.24 + k * 0.095], "#e8e4da", [0, 0, Math.PI / 2], 6);
    lit.always.box([0.01, 0.02, 0.02], [x + 0.16, STAGE_Y + cab + 0.2, z + 0.3], "#ff3b2f");
  });
  // Mic stands at the front, a mic on each, their booms toward the singer, the cables back.
  for (const [x, z] of STAGE_GEAR.mics) {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      inside.bar([x, STAGE_Y + 0.3, z], [x + Math.cos(a) * 0.25, STAGE_Y, z + Math.sin(a) * 0.25], 0.012, STEEL);
    }
    inside.bar([x, STAGE_Y + 0.3, z], [x, STAGE_Y + 1.45, z], 0.013, STEEL);
    inside.bar([x, STAGE_Y + 1.45, z], [x - 0.22, STAGE_Y + 1.52, z], 0.01, STEEL);
    inside.cylinder(0.025, 0.018, 0.17, [x - 0.3, STAGE_Y + 1.53, z], "#2b2b2e", [0, 0, -(Math.PI / 2 - 0.3)], 8);
    inside.bar([x, STAGE_Y + 0.01, z], [x - 0.9, STAGE_Y + 0.01, z + 0.4], 0.008, "#111113");
  }
  // Guitar stands for the guitar and the bass: a tripod, the cradle, the neck rest behind (−x).
  for (const [x, z] of [STAGE_GEAR.guitar, STAGE_GEAR.bass]) {
    inside.bar([x + 0.12, STAGE_Y, z - 0.14], [x, STAGE_Y + 0.5, z], 0.012, STEEL);
    inside.bar([x + 0.12, STAGE_Y, z + 0.14], [x, STAGE_Y + 0.5, z], 0.012, STEEL);
    inside.bar([x - 0.16, STAGE_Y, z], [x, STAGE_Y + 0.5, z], 0.012, STEEL);
    inside.bar([x, STAGE_Y + 0.5, z], [x - 0.11, STAGE_Y + 0.95, z], 0.012, STEEL);
    inside.bar([x - 0.11, STAGE_Y + 0.97, z - 0.05], [x - 0.11, STAGE_Y + 0.97, z + 0.05], 0.01, STEEL);
    inside.bar([x + 0.04, STAGE_Y + 0.16, z - 0.16], [x + 0.04, STAGE_Y + 0.16, z + 0.16], 0.012, STEEL);
  }
  // The PA: a tall stack either side of the stage's front, on the floor,
  // facing the room; a speaker hung each side under the ceiling.
  for (const z of [s.z0 + 0.45, s.z1 - 0.4]) {
    inside.box([0.6, 1.6, 0.6], [s.x1 + 0.4, FLOOR_Y + 0.8, z], AMP);
    inside.box([0.01, 1.4, 0.5], [s.x1 + 0.705, FLOOR_Y + 0.8, z], GRILLE);
    inside.box([0.42, 0.36, 0.5], [s.x1 + 0.4, CEILING_Y - 0.4, z + (z < 87 ? 0.6 : -0.6)], AMP, [0, 0, -0.25]);
    inside.bar([s.x1 + 0.4, CEILING_Y, z + (z < 87 ? 0.6 : -0.6)], [s.x1 + 0.4, CEILING_Y - 0.22, z + (z < 87 ? 0.6 : -0.6)], 0.015, STEEL);
  }
  // The truss along the stage's front, its lamps under it, tipped back onto the stage.
  inside.box([0.2, 0.2, s.z1 - s.z0], [TRUSS_X, TRUSS_Y, (s.z0 + s.z1) / 2], STEEL);
  for (const z of [s.z0 + 0.3, s.z1 - 0.3]) inside.bar([TRUSS_X, CEILING_Y, z], [TRUSS_X, TRUSS_Y, z], 0.02, STEEL);
  for (const z of TRUSS_Z) {
    inside.cylinder(0.1, 0.085, 0.2, [TRUSS_X, TRUSS_Y - 0.2, z], "#111113", [0, 0, -0.5], 10);
    lit.stage.cylinder(0.075, 0.075, 0.01, [TRUSS_X - 0.048, TRUSS_Y - 0.29, z], "#fff8e0", [0, 0, -0.5], 10);
  }
  // The mirror ball's rod.
  inside.bar([MIRROR_BALL[0], CEILING_Y, MIRROR_BALL[2]], [MIRROR_BALL[0], MIRROR_BALL[1] + 0.2, MIRROR_BALL[2]], 0.01, STEEL);

  // --- the bar, at the stair's foot ----------------------------------------------------------------
  // Its counter (front to the room, north): dark wood, a brass kick plate
  // and foot rail, a wood top with a steel inlay; on it the beer tower (a
  // chrome T, three taps, a drip tray), the register, cups, the ticket tin,
  // straws. Behind, the backbar: shelves of bottles lit from under, glasses
  // racked on top; the drinks fridge at its end; stools along the front.
  const b = BAR;
  const bxc = (b.x0 + b.x1) / 2;
  const bzc = (b.z0 + b.z1) / 2;
  const WOOD = "#3a2c24";
  const BRASS = "#a8873a";
  inside.box([b.x1 - b.x0, 1.05, b.z1 - b.z0], [bxc, FLOOR_Y + 0.525, bzc], WOOD);
  inside.box([b.x1 - b.x0, 0.12, 0.012], [bxc, FLOOR_Y + 0.06, b.z1 + 0.006], BRASS);
  inside.box([b.x1 - b.x0 + 0.04, 0.04, b.z1 - b.z0 + 0.12], [bxc, FLOOR_Y + 1.07, bzc + 0.06], "#6a5240");
  inside.box([b.x1 - b.x0 - 0.06, 0.012, b.z1 - b.z0 - 0.06], [bxc, FLOOR_Y + 1.096, bzc + 0.03], "#8a8e93");
  inside.bar([b.x0 + 0.1, FLOOR_Y + 0.22, b.z1 + 0.15], [b.x1 - 0.1, FLOOR_Y + 0.22, b.z1 + 0.15], 0.02, BRASS);
  for (const x of [b.x0 + 0.2, bxc, b.x1 - 0.2]) inside.bar([x, FLOOR_Y + 0.22, b.z1 + 0.15], [x, FLOOR_Y + 0.22, b.z1 + 0.01], 0.012, BRASS);
  // The beer tower.
  const [tx, tz] = [b.x0 + 1.05, b.z0 + 0.2];
  inside.cylinder(0.045, 0.06, 0.4, [tx, FLOOR_Y + 1.3, tz], "#c9ccd0", undefined, 12);
  inside.cylinder(0.035, 0.035, 0.42, [tx, FLOOR_Y + 1.5, tz], "#c9ccd0", [0, 0, Math.PI / 2], 12);
  ["#c8302b", "#2f6f4a", "#c9a227"].forEach((c, k) => {
    const x = tx + (k - 1) * 0.13;
    inside.box([0.035, 0.07, 0.06], [x, FLOOR_Y + 1.45, tz + 0.05], "#c9ccd0");
    inside.box([0.028, 0.15, 0.028], [x, FLOOR_Y + 1.58, tz + 0.07], c, [0.25, 0, 0]);
  });
  inside.box([0.46, 0.02, 0.13], [tx, FLOOR_Y + 1.1, tz + 0.07], "#3a3d42");
  // The register, rung up from behind the bar: its screen faces the
  // bartender, tipped back to them (it faced the room, its back to whoever
  // used it); the customer has a little display of their own on a pole at
  // the front, showing the total. Under it the cash drawer, its keypad on
  // top at the staff's edge, a receipt printer beside, and the card reader
  // set out at the front for the customer. Lit while the bar is.
  const rx = b.x1 - 0.45;
  const counter = FLOOR_Y + 1.1;
  inside.box([0.34, 0.09, 0.3], [rx, counter + 0.045, tz], "#2a2c30");
  inside.box([0.3, 0.004, 0.004], [rx, counter + 0.062, tz - 0.152], "#55585e");
  inside.box([0.05, 0.012, 0.012], [rx, counter + 0.035, tz - 0.155], "#8a8e93");
  inside.box([0.15, 0.012, 0.09], [rx - 0.07, counter + 0.096, tz - 0.085], "#1e2024", [0.12, 0, 0]);
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 3; col++) inside.box([0.03, 0.006, 0.016], [rx - 0.11 + col * 0.04, counter + 0.105 + row * 0.0024, tz - 0.115 + row * 0.02], row === 3 && col === 2 ? "#2f8a4a" : "#c9ccd0", [0.12, 0, 0]);
  inside.bar([rx + 0.07, counter + 0.09, tz + 0.04], [rx + 0.07, counter + 0.2, tz + 0.05], 0.012, "#2a2c30");
  inside.box([0.26, 0.18, 0.025], [rx + 0.07, counter + 0.27, tz + 0.05], "#1a1c1f", [0.35, 0, 0]);
  lit.bar.box([0.22, 0.14, 0.004], [rx + 0.07, counter + 0.275, tz + 0.036], "#9fdcff", [0.35, 0, 0]);
  inside.bar([rx - 0.12, counter + 0.09, tz + 0.13], [rx - 0.12, counter + 0.24, tz + 0.13], 0.008, "#2a2c30");
  inside.box([0.11, 0.045, 0.025], [rx - 0.12, counter + 0.265, tz + 0.13], "#1a1c1f");
  lit.bar.box([0.09, 0.028, 0.003], [rx - 0.12, counter + 0.265, tz + 0.144], "#7dffb0");
  inside.box([0.12, 0.09, 0.14], [rx + 0.28, counter + 0.045, tz - 0.02], "#e8e6e0");
  inside.box([0.08, 0.002, 0.07], [rx + 0.28, counter + 0.095, tz - 0.1], "#ffffff", [-0.5, 0, 0]);
  inside.box([0.07, 0.12, 0.018], [rx - 0.27, counter + 0.07, b.z1 - 0.1], "#202226", [-0.4, 0, 0]);
  lit.bar.box([0.05, 0.035, 0.003], [rx - 0.27, counter + 0.095, b.z1 - 0.089], "#9fdcff", [-0.4, 0, 0]);
  // The counter, finished: its front in grooved panels, a warm strip of
  // light under the top's lip, an ice well in the back of the top, and for
  // the customer a menu card, the napkins, and a tip jar.
  for (let x = b.x0 + 0.12; x < b.x1 - 0.05; x += 0.18) inside.box([0.012, 0.88, 0.006], [x, FLOOR_Y + 0.6, b.z1 + 0.004], "#2a1f19");
  lit.bar.box([b.x1 - b.x0 - 0.1, 0.012, 0.01], [bxc, FLOOR_Y + 1.035, b.z1 + 0.09], "#ffcf7a");
  inside.box([0.34, 0.01, 0.16], [b.x0 + 1.5, counter + 0.003, b.z0 + 0.11], "#b8bdc2");
  inside.box([0.3, 0.012, 0.12], [b.x0 + 1.5, counter + 0.008, b.z0 + 0.11], "#eef6fa");
  inside.box([0.15, 0.015, 0.05], [b.x0 + 0.9, counter + 0.008, b.z1 - 0.07], "#2a2c30");
  inside.box([0.14, 0.18, 0.006], [b.x0 + 0.9, counter + 0.1, b.z1 - 0.07], "#f2efe6", [-0.15, 0, 0]);
  inside.box([0.1, 0.08, 0.06], [b.x0 + 1.3, counter + 0.04, b.z1 - 0.08], "#c9ccd0");
  inside.box([0.09, 0.02, 0.05], [b.x0 + 1.3, counter + 0.088, b.z1 - 0.08], "#ffffff");
  inside.cylinder(0.05, 0.05, 0.12, [rx - 0.42, counter + 0.06, b.z1 - 0.09], "#d8eef2", undefined, 12);
  inside.cylinder(0.044, 0.044, 0.025, [rx - 0.42, counter + 0.014, b.z1 - 0.09], "#c9a227", undefined, 10);
  // Cups, the ticket tin, a cash tray, straws in a cup.
  for (let k = 0; k < 9; k++) inside.cylinder(0.04, 0.035, 0.012, [b.x0 + 0.25, FLOOR_Y + 1.11 + k * 0.014, tz], "#f0eee8", undefined, 10);
  inside.cylinder(0.07, 0.07, 0.1, [b.x0 + 0.55, FLOOR_Y + 1.15, tz], "#c9a227", undefined, 12);
  inside.box([0.22, 0.03, 0.15], [b.x1 - 0.74, FLOOR_Y + 1.115, tz + 0.02], "#3a3d42");
  inside.cylinder(0.035, 0.03, 0.1, [b.x0 + 0.75, FLOOR_Y + 1.15, tz], "#d9d2c0", undefined, 8);
  for (let k = 0; k < 5; k++) inside.bar([b.x0 + 0.74 + k * 0.006, FLOOR_Y + 1.18, tz], [b.x0 + 0.73 + k * 0.01, FLOOR_Y + 1.32, tz - 0.01 + k * 0.005], 0.003, ["#c8302b", "#f2f0eb", "#2b5c9a"][k % 3]);
  // The backbar.
  const bb = BACKBAR;
  const bbw = bb.x1 - bb.x0;
  inside.box([bbw, 0.9, bb.z1 - bb.z0], [(bb.x0 + bb.x1) / 2, FLOOR_Y + 0.45, (bb.z0 + bb.z1) / 2], WOOD);
  inside.box([bbw + 0.02, 0.03, bb.z1 - bb.z0 + 0.03], [(bb.x0 + bb.x1) / 2, FLOOR_Y + 0.915, (bb.z0 + bb.z1) / 2], "#6a5240");
  for (let k = 0; k < Math.floor(bbw / 0.11); k++) inside.cylinder(0.03, 0.025, 0.09, [bb.x0 + 0.08 + k * 0.11, FLOOR_Y + 0.975, bb.z1 - 0.1], "#d8eef2", undefined, 8);
  for (const y of [1.35, 1.75]) {
    inside.box([bbw, 0.03, bb.z1 - bb.z0], [(bb.x0 + bb.x1) / 2, FLOOR_Y + y, (bb.z0 + bb.z1) / 2], "#5a4a3a");
    lit.bar.box([bbw - 0.1, 0.02, 0.02], [(bb.x0 + bb.x1) / 2, FLOOR_Y + y - 0.02, bb.z1 - 0.03], "#ffcf7a");
    for (let k = 0; k < Math.floor((bbw - 0.2) / 0.32); k++) {
      const bx2 = bb.x0 + 0.2 + k * 0.32;
      const color = ["#2f6f4a", "#7a4a1a", "#d9d2c0", "#3a5a8a", "#8a2f39"][(k + Math.round(y * 10)) % 5];
      inside.cylinder(0.035, 0.035, 0.24, [bx2, FLOOR_Y + y + 0.14, bb.z0 + 0.22], color, undefined, 8);
      inside.cylinder(0.012, 0.012, 0.07, [bx2, FLOOR_Y + y + 0.3, bb.z0 + 0.22], color, undefined, 6);
    }
  }
  // The fridge: steel, its glass door (lit: see the meshes), a handle.
  const F = FRIDGE;
  inside.box([F.x1 - F.x0, 1.85, F.z1 - F.z0], [(F.x0 + F.x1) / 2, FLOOR_Y + 0.925, (F.z0 + F.z1) / 2], "#9aa0a6");
  inside.bar([F.x0 + 0.06, FLOOR_Y + 0.7, F.z1 + 0.03], [F.x0 + 0.06, FLOOR_Y + 1.3, F.z1 + 0.03], 0.012, "#d8dde2");
  for (const [x, z] of BAR_STOOLS) {
    inside.cylinder(0.18, 0.18, 0.06, [x, FLOOR_Y + 0.72, z], "#8a2f39", undefined, 14);
    inside.bar([x, FLOOR_Y, z], [x, FLOOR_Y + 0.7, z], 0.025, STEEL);
    inside.cylinder(0.2, 0.2, 0.02, [x, FLOOR_Y + 0.01, z], STEEL, undefined, 14);
    inside.cylinder(0.17, 0.17, 0.015, [x, FLOOR_Y + 0.28, z], BRASS, undefined, 14);
  }
  // The drink store: its wall along the bar's end, the staff doorway in it
  // (a noren over it), and through it kegs, beer crates, boxes on a shelf.
  const DS = DRINK_STORE;
  const DW = DRINK_STORE_WALL;
  const dwx = (DW.x0 + DW.x1) / 2;
  for (const [a, c] of [
    [DW.z0, DRINK_STORE_DOOR[0]],
    [DRINK_STORE_DOOR[1], DW.z1],
  ])
    inside.box([DW.x1 - DW.x0, CEILING_Y - FLOOR_Y, c - a], [dwx, (FLOOR_Y + CEILING_Y) / 2, (a + c) / 2], BLACK);
  inside.box([DW.x1 - DW.x0, CEILING_Y - FLOOR_Y - 2.0, DRINK_STORE_DOOR[1] - DRINK_STORE_DOOR[0]], [dwx, (FLOOR_Y + 2.0 + CEILING_Y) / 2, (DRINK_STORE_DOOR[0] + DRINK_STORE_DOOR[1]) / 2], BLACK);
  for (const k of [0, 1]) inside.box([0.01, 0.55, (DRINK_STORE_DOOR[1] - DRINK_STORE_DOOR[0]) / 2 - 0.01], [DW.x1 + 0.012, FLOOR_Y + 1.72, DRINK_STORE_DOOR[0] + (k + 0.5) * ((DRINK_STORE_DOOR[1] - DRINK_STORE_DOOR[0]) / 2)], "#26365e");
  for (let k = 0; k < 3; k++) {
    inside.cylinder(0.2, 0.2, 0.55, [DS.x0 + 0.3 + k * 0.42, FLOOR_Y + 0.275, DS.z1 - 0.3], "#b9bdc2", undefined, 14);
    inside.cylinder(0.205, 0.205, 0.03, [DS.x0 + 0.3 + k * 0.42, FLOOR_Y + 0.5, DS.z1 - 0.3], "#8a8e93", undefined, 14);
  }
  for (let k = 0; k < 6; k++) inside.box([0.42, 0.26, 0.32], [DS.x0 + 0.3 + (k % 2) * 0.46, FLOOR_Y + 0.13 + Math.floor(k / 2) * 0.27, DS.z0 + 0.3], k % 3 ? "#c8902f" : "#b8312b");
  inside.box([0.04, 1.7, 0.4], [DS.x0 + 0.05, FLOOR_Y + 0.85, (DS.z0 + DS.z1) / 2 + 0.2], STEEL);
  for (const y of [0.5, 1.0, 1.5]) inside.box([0.3, 0.2, 0.36], [DS.x0 + 0.24, FLOOR_Y + y + 0.1, (DS.z0 + DS.z1) / 2 + 0.2], "#a08262");
  // Over the counter, its canopy hung from the ceiling, downlights on the counter.
  inside.box([b.x1 - b.x0 + 0.2, 0.18, 1.0], [(b.x0 + b.x1) / 2, CEILING_Y - 0.5, b.z0 + 0.1], "#1d1d20");
  inside.box([b.x1 - b.x0 + 0.22, 0.05, 1.02], [(b.x0 + b.x1) / 2, CEILING_Y - 0.43, b.z0 + 0.1], "#c9a227");
  for (const x of [b.x0 + 0.4, b.x1 - 0.4]) inside.bar([x, CEILING_Y, b.z0 + 0.1], [x, CEILING_Y - 0.42, b.z0 + 0.1], 0.012, STEEL);
  for (let k = 0; k < 4; k++) lit.bar.cylinder(0.05, 0.05, 0.01, [b.x0 + 0.6 + k * ((b.x1 - b.x0 - 1.2) / 3), CEILING_Y - 0.595, b.z0 + 0.35], "#ffe2b0", undefined, 10);

  // --- the PA booth, facing the stage ----------------------------------------------------------------
  // The desk (whoever works it stands east of it, facing the stage): on it
  // the mixing console, tipped toward them, its channel strips of knobs and
  // faders under a meter bridge; at its south end the lighting desk, its
  // faders and lit scene buttons; two screens on the low front toward the
  // stage (a recording's timeline, the channels' meters: see the meshes);
  // the rack of outboard gear with its lights at the north end; a talkback
  // mic, headphones, the set list taped down, gaffer tape, a coffee, the lamp.
  const p = PA_DESK;
  const pzc = (p.z0 + p.z1) / 2;
  const pcx = (p.x0 + p.x1) / 2;
  const pw = p.x1 - p.x0;
  inside.box([pw, 0.85, p.z1 - p.z0], [pcx, FLOOR_Y + 0.425, pzc], "#2e2622");
  inside.box([pw + 0.04, 0.03, p.z1 - p.z0 + 0.04], [pcx, FLOOR_Y + 0.865, pzc], "#6a5240");
  const TILT = 0.15;
  const c0 = p.z0 + 0.62;
  const c1 = p.z1 - 0.56;
  inside.box([pw - 0.1, 0.07, c1 - c0], [pcx, FLOOR_Y + 0.915, (c0 + c1) / 2], "#2f3136", [0, 0, -TILT]);
  // A point on the console's top, `lx` across it from its middle (west +, up the tilt).
  const consoleAt = (lx: number, z: number, lift = 0): Vec3 => [pcx - lx * Math.cos(TILT), FLOOR_Y + 0.95 + lx * Math.sin(TILT) + lift, z];
  const knobColors = ["#c8302b", "#d9b42a", "#3e8fd0", "#3e8fd0", "#e8e4da"];
  const strips = Math.floor((c1 - c0 - 0.08) / 0.075);
  for (let ch = 0; ch < strips; ch++) {
    const z = c0 + 0.08 + ch * 0.075;
    knobColors.forEach((c, k) => inside.cylinder(0.011, 0.011, 0.02, consoleAt(0.24 - k * 0.06, z, 0.01), c, [0, 0, -TILT], 8));
    inside.box([0.12, 0.004, 0.008], consoleAt(-0.14, z, 0.002), "#121214", [0, 0, -TILT]);
    inside.box([0.022, 0.02, 0.03], consoleAt(-0.1 - ((ch * 37) % 7) * 0.012, z, 0.01), "#d8dde2", [0, 0, -TILT]);
  }
  // The meter bridge along the console's far edge, a column of lights per channel.
  inside.box([0.05, 0.14, c1 - c0 - 0.04], consoleAt(0.33, (c0 + c1) / 2, 0.06), "#1b1c1f");
  for (let ch = 0; ch < strips; ch++)
    for (let k = 0; k < 4; k++) lit.pa.box([0.006, 0.018, 0.03], [pcx - 0.33 * Math.cos(TILT) + 0.027, FLOOR_Y + 0.95 + 0.33 * Math.sin(TILT) + 0.015 + k * 0.026, c0 + 0.08 + ch * 0.075], k === 3 ? "#ff5a4a" : k === 2 ? "#ffc23a" : "#4fd86a");
  // The lighting desk: a smaller panel, its faders, a row of scene buttons lit in their colours.
  inside.box([pw - 0.16, 0.06, 0.5], [pcx, FLOOR_Y + 0.91, p.z0 + 0.3], "#26282c", [0, 0, -TILT]);
  for (let k = 0; k < 8; k++) {
    const z = p.z0 + 0.1 + k * 0.055;
    inside.box([0.1, 0.004, 0.008], consoleAt(-0.05, z, -0.005), "#121214", [0, 0, -TILT]);
    inside.box([0.02, 0.02, 0.028], consoleAt(-0.03 - (k % 3) * 0.02, z, 0.004), "#e8e4da", [0, 0, -TILT]);
    lit.pa.box([0.03, 0.012, 0.03], consoleAt(0.12, z, 0.0), ["#ff5a4a", "#ffc23a", "#4fd86a", "#38c6ff", "#b46cff", "#ff8ad8", "#fff4d6", "#ff5a4a"][k], [0, 0, -TILT]);
  }
  // The low front toward the stage, its ledge; the two screens on it, on stands.
  inside.box([0.06, 1.2, p.z1 - p.z0 + 0.1], [p.x0 - 0.03, FLOOR_Y + 0.6, pzc], "#1b1b1e");
  inside.box([0.16, 0.05, p.z1 - p.z0 + 0.16], [p.x0 - 0.03, FLOOR_Y + 1.22, pzc], "#5a4a3a");
  for (const z of PA_SCREENS) {
    inside.box([0.04, 0.3, 0.47], [p.x0 + 0.02, FLOOR_Y + 1.47, z], "#141416");
    inside.bar([p.x0 + 0.0, FLOOR_Y + 1.245, z], [p.x0 + 0.0, FLOOR_Y + 1.33, z], 0.02, "#2a2c30");
    inside.box([0.12, 0.012, 0.18], [p.x0 + 0.0, FLOOR_Y + 1.25, z], "#2a2c30");
  }
  // The rack at the north end, its units' lights.
  inside.box([0.5, 0.9, 0.5], [pcx, FLOOR_Y + 1.3, p.z1 - 0.26], "#202024");
  for (let k = 0; k < 6; k++) {
    inside.box([0.01, 0.012, 0.46], [p.x1 - 0.095, FLOOR_Y + 0.92 + k * 0.14, p.z1 - 0.26], "#3a3d42");
    for (let j = 0; j < 4; j++) lit.pa.box([0.006, 0.018, 0.018], [p.x1 - 0.09, FLOOR_Y + 0.98 + k * 0.14, p.z1 - 0.42 + j * 0.06], (j + k) % 3 === 0 ? "#ffb02e" : (j + k) % 3 === 1 ? "#4fd86a" : "#38c6ff");
  }
  // Talkback mic on its gooseneck; headphones hung off the desk's edge; the set list; tape; a coffee; the lamp.
  inside.bar(consoleAt(0.2, c1 + 0.04, 0.0), consoleAt(0.05, c1 + 0.02, 0.22), 0.006, STEEL);
  inside.cylinder(0.014, 0.012, 0.07, consoleAt(0.03, c1 + 0.02, 0.24), "#1d1f22", [0, 0, 1.0], 8);
  const phones = new THREE.TorusGeometry(0.07, 0.01, 6, 14, Math.PI);
  phones.rotateY(Math.PI / 2);
  phones.translate(p.x1 + 0.01, FLOOR_Y + 0.8, p.z0 + 0.75);
  inside.raw(phones, "#1d1f22");
  for (const dz of [-0.07, 0.07]) inside.cylinder(0.035, 0.035, 0.03, [p.x1 + 0.02, FLOOR_Y + 0.8, p.z0 + 0.75 + dz], "#2a2c30", [Math.PI / 2, 0, 0], 10);
  // The set list, the coffee and the tape on the front ledge, beside the
  // screens; the lamp on the rack's top, leaning over the console. (They lay
  // across the faders, between the two desks, and half inside the rack.)
  const ledgeY = FLOOR_Y + 1.245;
  inside.box([0.15, 0.003, 0.21], [p.x0 - 0.04, ledgeY + 0.0015, p.z0 + 0.32], "#f2efe6", [0, 0.12, 0]);
  for (let k = 0; k < 6; k++) inside.box([0.1 - (k % 3) * 0.02, 0.001, 0.008], [p.x0 - 0.05, ledgeY + 0.0035, p.z0 + 0.25 + k * 0.025], "#2b2b2e", [0, 0.12, 0]);
  inside.box([0.04, 0.0035, 0.03], [p.x0 - 0.01, ledgeY + 0.0035, p.z0 + 0.42], "#c9b8a0", [0, 0.4, 0]);
  inside.cylinder(0.035, 0.03, 0.1, [p.x0 - 0.04, ledgeY + 0.05, p.z1 - 0.3], "#f0eee8", undefined, 10);
  inside.cylinder(0.031, 0.031, 0.002, [p.x0 - 0.04, ledgeY + 0.094, p.z1 - 0.3], "#3a2416", undefined, 10);
  const tape = new THREE.TorusGeometry(0.045, 0.02, 6, 14);
  tape.rotateX(Math.PI / 2);
  tape.translate(pcx - 0.12, FLOOR_Y + 1.775, p.z1 - 0.15);
  inside.raw(tape, "#1a1a1c");
  inside.cylinder(0.05, 0.06, 0.02, [pcx + 0.12, FLOOR_Y + 1.76, p.z1 - 0.45], "#2a2c30", undefined, 10);
  inside.bar([pcx + 0.12, FLOOR_Y + 1.77, p.z1 - 0.45], [pcx + 0.05, FLOOR_Y + 1.98, c1 - 0.05], 0.008, STEEL);
  lit.pa.cylinder(0.03, 0.045, 0.05, [pcx + 0.04, FLOOR_Y + 1.96, c1 - 0.1], "#ffd9a0", undefined, 8);
  // The switches' plate on the wall, behind them.
  inside.box([0.02, 0.4, LIGHT_GROUPS.length * SWITCHES.step + 0.1], [SWITCHES.x - 0.005, SWITCHES.y + 0.08, SWITCHES.z0 + ((LIGHT_GROUPS.length - 1) * SWITCHES.step) / 2], "#2c2e32");

  // --- backstage --------------------------------------------------------------------------------------
  // Its floor at the stage's height, its walls to the stage and the hall,
  // the door between; the sofa along its back wall; the mirror on the west
  // wall, framed in bulbs, a dressing table under it; a rack of clothes, a
  // guitar case, a crate of drinks; a bulb overhead.
  const bs = BACKSTAGE;
  inside.box([bs.x1 - bs.x0 + 0.2, STAGE.height, bs.z1 - bs.z0 + 0.2], [(bs.x0 + bs.x1) / 2 + 0.1, FLOOR_Y + STAGE.height / 2, (bs.z0 + bs.z1) / 2 - 0.1], "#2b2a28");
  const bw = BACKSTAGE_WALL;
  const bwz = (bw.z0 + bw.z1) / 2;
  inside.box([BACKSTAGE_DOOR[0] - bw.x0, CEILING_Y - STAGE_Y, bw.z1 - bw.z0], [(bw.x0 + BACKSTAGE_DOOR[0]) / 2, (STAGE_Y + CEILING_Y) / 2, bwz], BLACK);
  inside.box([bw.x1 - BACKSTAGE_DOOR[1], CEILING_Y - STAGE_Y, bw.z1 - bw.z0], [(BACKSTAGE_DOOR[1] + bw.x1) / 2, (STAGE_Y + CEILING_Y) / 2, bwz], BLACK);
  inside.box([BACKSTAGE_DOOR[1] - BACKSTAGE_DOOR[0], CEILING_Y - STAGE_Y - 2.05, bw.z1 - bw.z0], [(BACKSTAGE_DOOR[0] + BACKSTAGE_DOOR[1]) / 2, (STAGE_Y + 2.05 + CEILING_Y) / 2, bwz], BLACK);
  for (const x of BACKSTAGE_DOOR) inside.box([0.06, 2.07, bw.z1 - bw.z0 + 0.04], [x, STAGE_Y + 1.035, bwz], "#3c4046");
  // Its side wall, its door from the hall in it (up the nook's steps): the
  // wall either side and over the doorway, its jambs and head.
  const bside = BACKSTAGE_SIDE;
  const bsx = (bside.x0 + bside.x1) / 2;
  const bsw = bside.x1 - bside.x0;
  const doorways = [SIDE_DOOR];
  for (const [a, c] of [
    [bside.z0, SIDE_DOOR[0]],
    [SIDE_DOOR[1], bside.z1],
  ])
    inside.box([bsw, CEILING_Y - FLOOR_Y, c - a], [bsx, (FLOOR_Y + CEILING_Y) / 2, (a + c) / 2], BLACK);
  for (const D of doorways) {
    inside.box([bsw, CEILING_Y - STAGE_Y - 2.0, D[1] - D[0]], [bsx, (STAGE_Y + 2.0 + CEILING_Y) / 2, (D[0] + D[1]) / 2], BLACK);
    inside.box([bsw, STAGE_Y - FLOOR_Y, D[1] - D[0]], [bsx, (FLOOR_Y + STAGE_Y) / 2, (D[0] + D[1]) / 2], BLACK);
    for (const z of D) inside.box([bsw + 0.04, 2.02, 0.06], [bsx, STAGE_Y + 1.01, z], "#3c4046");
    inside.box([bsw + 0.04, 0.06, D[1] - D[0] - 0.06], [bsx, STAGE_Y + 2.03, (D[0] + D[1]) / 2], "#3c4046");
  }
  // The steps up to it from the nook: concrete, a yellow nosing on each.
  const SS = SIDE_STEPS;
  const rise = (STAGE_Y - FLOOR_Y) / SS.steps;
  const tread = (SS.x1 - SS.x0) / SS.steps;
  for (let k = 1; k <= SS.steps; k++) {
    const xa = SS.x1 - k * tread;
    const y = FLOOR_Y + k * rise;
    inside.box([tread, y - FLOOR_Y, SS.z1 - SS.z0], [xa + tread / 2, (FLOOR_Y + y) / 2, (SS.z0 + SS.z1) / 2], "#4a4642");
    inside.box([0.05, 0.012, SS.z1 - SS.z0 - 0.04], [xa + tread - 0.025, y + 0.006, (SS.z0 + SS.z1) / 2], "#d9b42a");
  }
  inside.bar([SS.x1, FLOOR_Y + 0.9, SS.z0 + 0.04], [SS.x0 + 0.05, STAGE_Y + 0.9, SS.z0 + 0.04], 0.022, "#b9bdc2");
  for (const x of [SS.x1 - 0.05, SS.x0 + 0.1]) inside.bar([x, sideStepHeight(x), SS.z0 + 0.04], [x, sideStepHeight(x) + 0.9, SS.z0 + 0.04], 0.018, "#b9bdc2");

  const so = SOFA;
  const sozc = (so.z0 + so.z1) / 2;
  inside.box([so.x1 - so.x0, 0.42, so.z1 - so.z0], [(so.x0 + so.x1) / 2, STAGE_Y + 0.21, sozc], "#5a2a2e");
  inside.box([so.x1 - so.x0, 0.45, 0.2], [(so.x0 + so.x1) / 2, STAGE_Y + 0.62, so.z1 - 0.1], "#5a2a2e");
  // Its arms a few millimetres proud of the seat's ends and front: flush, two
  // reds fought over the same planes, and the sofa flickered.
  for (const x of [so.x0 + 0.075, so.x1 - 0.075]) inside.box([0.17, 0.6, so.z1 - so.z0 + 0.012], [x, STAGE_Y + 0.3, sozc + 0.006], "#4a2226");
  // Seat cushions, back cushions, two pillows, a band T-shirt left over the arm.
  for (let k = 0; k < 2; k++) inside.box([0.7, 0.09, 0.5], [so.x0 + 0.53 + k * 0.74, STAGE_Y + 0.467, sozc - 0.05], "#6a3036");
  for (let k = 0; k < 2; k++) inside.box([0.68, 0.36, 0.1], [so.x0 + 0.53 + k * 0.74, STAGE_Y + 0.68, so.z1 - 0.25], "#6e343a", [-0.12, 0, 0]);
  inside.box([0.34, 0.3, 0.1], [so.x0 + 0.42, STAGE_Y + 0.64, so.z1 - 0.34], "#e8c37a", [-0.25, 0.3, 0.06]);
  inside.box([0.32, 0.28, 0.1], [so.x1 - 0.45, STAGE_Y + 0.63, so.z1 - 0.34], "#2f5d57", [-0.25, -0.3, -0.05]);
  inside.box([0.3, 0.02, 0.4], [so.x1 - 0.08, STAGE_Y + 0.612, sozc], "#1d1d1f", [0, 0, 0.12]);
  inside.box([0.14, 0.003, 0.14], [so.x1 - 0.08, STAGE_Y + 0.624, sozc], "#ffd27a", [0, 0, 0.12]);
  // The mirror's glass (MirrorGlass below), its bulbs, the table under it.
  const mx = ix0 + 0.03;
  for (let k = 0; k < 5; k++) {
    lit.always.cylinder(0.025, 0.025, 0.03, [mx + 0.02, STAGE_Y + 1.15 + k * 0.2, 89.65], "#fff2cf", [0, 0, Math.PI / 2], 8);
    lit.always.cylinder(0.025, 0.025, 0.03, [mx + 0.02, STAGE_Y + 1.15 + k * 0.2, 90.85], "#fff2cf", [0, 0, Math.PI / 2], 8);
  }
  for (let k = 0; k < 5; k++) lit.always.cylinder(0.025, 0.025, 0.03, [mx + 0.02, STAGE_Y + 2.0, 89.85 + k * 0.2], "#fff2cf", [0, 0, Math.PI / 2], 8);
  inside.box([0.45, 0.05, 1.3], [ix0 + 0.225, STAGE_Y + 0.75, 90.25], "#6a5240");
  for (const z of [89.7, 90.8]) inside.box([0.4, 0.73, 0.05], [ix0 + 0.22, STAGE_Y + 0.37, z], "#4a3a2c");
  inside.box([0.14, 0.2, 0.1], [ix0 + 0.25, STAGE_Y + 0.87, 90.0], "#c8302b");
  inside.cylinder(0.03, 0.03, 0.2, [ix0 + 0.3, STAGE_Y + 0.88, 90.5], "#2f6f4a", undefined, 8);
  // (The rack along the back wall west of the studio's door, clear of it.)
  inside.bar([-61.2, STAGE_Y, 91.58], [-61.2, STAGE_Y + 1.55, 91.58], 0.015, STEEL);
  inside.bar([-60.6, STAGE_Y, 91.58], [-60.6, STAGE_Y + 1.55, 91.58], 0.015, STEEL);
  inside.bar([-61.2, STAGE_Y + 1.55, 91.58], [-60.6, STAGE_Y + 1.55, 91.58], 0.012, STEEL);
  // On it, the band's stage clothes, each on its hanger: a black blazer with
  // its lapels, a red dress, a denim jacket, a white shirt, a striped tee; a
  // hat on the rail's end, boots under it.
  {
    const RAIL = STAGE_Y + 1.55;
    const rz = 91.58;
    const hanger = (x: number) => {
      inside.raw(new THREE.TorusGeometry(0.022, 0.004, 4, 10, Math.PI * 1.4).rotateY(Math.PI / 2).rotateX(-0.6).translate(x, RAIL + 0.012, rz), STEEL);
      for (const s of [-1, 1]) inside.bar([x, RAIL - 0.03, rz], [x, RAIL - 0.09, rz + s * 0.2], 0.007, "#8a6a4a");
      inside.bar([x, RAIL - 0.09, rz - 0.2], [x, RAIL - 0.09, rz + 0.2], 0.004, "#8a6a4a");
    };
    // A top: its body, its sleeves hanging down its sides, a collar.
    const top = (x: number, color: string, len: number, sleeve: number, collar: string, stripes?: string) => {
      hanger(x);
      const y = RAIL - 0.1 - len / 2;
      inside.box([0.05, len, 0.38], [x, y, rz], color);
      for (const s of [-1, 1]) inside.box([0.045, sleeve, 0.1], [x, RAIL - 0.12 - sleeve / 2 + 0.03, rz + s * 0.2], color, [s * 0.12, 0, 0]);
      inside.box([0.052, 0.05, 0.14], [x, RAIL - 0.11, rz], collar);
      if (stripes) for (let k = 0; k < 4; k++) inside.box([0.052, 0.03, 0.381], [x, y + len / 2 - 0.12 - k * 0.1, rz], stripes);
    };
    top(-61.13, "#1d1d1f", 0.66, 0.6, "#2c2c30");
    for (const s of [-1, 1]) inside.box([0.053, 0.32, 0.05], [-61.13, RAIL - 0.3, rz + s * 0.06], "#2c2c30", [s * 0.25, 0, 0]);
    // The dress: a bodice, a flared skirt.
    hanger(-61.0);
    inside.box([0.05, 0.3, 0.3], [-61.0, RAIL - 0.25, rz], "#8a2f39");
    inside.raw(new THREE.CylinderGeometry(0.15, 0.27, 0.62, 10).scale(0.22, 1, 1).translate(-61.0, RAIL - 0.71, rz), "#8a2f39");
    top(-60.87, "#3f5f8a", 0.6, 0.58, "#2f4a6e");
    for (let k = 0; k < 4; k++) inside.box([0.052, 0.012, 0.012], [-60.87, RAIL - 0.3 - k * 0.12, rz - 0.04], "#c9a227");
    top(-60.75, "#f2efe6", 0.62, 0.55, "#f2efe6");
    top(-60.64, "#f2efe6", 0.56, 0.18, "#1d2433", "#1d2433");
    // A hat on the rail's end; boots under it.
    inside.cylinder(0.11, 0.11, 0.012, [-60.6, RAIL + 0.03, rz], "#1d1d1f", undefined, 16);
    inside.cylinder(0.07, 0.075, 0.09, [-60.6, RAIL + 0.08, rz], "#1d1d1f", undefined, 14);
    inside.cylinder(0.073, 0.073, 0.02, [-60.6, RAIL + 0.05, rz], "#8a2f39", undefined, 14);
    for (const dx of [-0.07, 0.07]) {
      inside.box([0.09, 0.26, 0.11], [-60.95 + dx, STAGE_Y + 0.13, 91.62], "#2a1d16");
      inside.box([0.09, 0.07, 0.24], [-60.95 + dx, STAGE_Y + 0.035, 91.56], "#2a1d16");
    }
  }
  inside.box([0.4, 1.1, 0.14], [-62.9, STAGE_Y + 0.55, 89.65], "#1a1a1c", [0, 0, 0.12]);
  inside.box([0.4, 0.3, 0.3], [-62.2, STAGE_Y + 0.15, 89.7], "#2f6f4a");
  // Lived in: a wood wainscot round its walls; a red rug, a low table on
  // it (water, cups, a pizza box, the set list); a TV high on the wall with
  // the stage's feed; a whiteboard with tonight's timetable (a mesh); a
  // floor lamp by the sofa; folding chairs leaning between the doors.
  const WAINSCOT = "#5a4434";
  inside.box([BACKSTAGE.x1 - BACKSTAGE.x0, 0.9, 0.015], [(BACKSTAGE.x0 + BACKSTAGE.x1) / 2, STAGE_Y + 0.45, BACKSTAGE.z1 - 0.0075], WAINSCOT);
  inside.box([BACKSTAGE.x1 - BACKSTAGE.x0, 0.04, 0.03], [(BACKSTAGE.x0 + BACKSTAGE.x1) / 2, STAGE_Y + 0.92, BACKSTAGE.z1 - 0.015], "#6a5240");
  inside.box([0.015, 0.9, BACKSTAGE.z1 - BACKSTAGE.z0], [BACKSTAGE.x0 + 0.0075, STAGE_Y + 0.45, (BACKSTAGE.z0 + BACKSTAGE.z1) / 2], WAINSCOT);
  inside.box([0.03, 0.04, BACKSTAGE.z1 - BACKSTAGE.z0], [BACKSTAGE.x0 + 0.015, STAGE_Y + 0.92, (BACKSTAGE.z0 + BACKSTAGE.z1) / 2], "#6a5240");
  for (const [a, c] of [
    [BACKSTAGE.x0, BACKSTAGE_DOOR[0] - 0.03],
    [BACKSTAGE_DOOR[1] + 0.03, BACKSTAGE.x1],
  ]) {
    inside.box([c - a, 0.9, 0.015], [(a + c) / 2, STAGE_Y + 0.45, BACKSTAGE.z0 + 0.0075], WAINSCOT);
    inside.box([c - a, 0.04, 0.03], [(a + c) / 2, STAGE_Y + 0.92, BACKSTAGE.z0 + 0.015], "#6a5240");
  }
  inside.box([2.0, 0.01, 1.4], [-62.3, STAGE_Y + 0.005, 91.05], "#5a2420");
  inside.box([0.8, 0.04, 0.38], [-62.3, STAGE_Y + 0.4, 90.65], "#6a5240");
  for (const [dx, dz] of [
    [-0.36, -0.15],
    [0.36, -0.15],
    [-0.36, 0.15],
    [0.36, 0.15],
  ])
    inside.box([0.04, 0.38, 0.04], [-62.3 + dx, STAGE_Y + 0.19, 90.65 + dz], "#2e2622");
  for (let k = 0; k < 3; k++) inside.cylinder(0.03, 0.03, 0.2, [-62.6 + k * 0.08, STAGE_Y + 0.52, 90.58], "#cfe6f2", undefined, 8);
  for (let k = 0; k < 2; k++) inside.cylinder(0.035, 0.03, 0.09, [-62.05 + k * 0.1, STAGE_Y + 0.465, 90.75], "#f0eee8", undefined, 8);
  inside.box([0.34, 0.04, 0.34], [-62.15, STAGE_Y + 0.44, 90.6], "#d9c3a0", [0, 0.3, 0]);
  inside.box([0.16, 0.003, 0.22], [-62.55, STAGE_Y + 0.421, 90.75], "#f2efe6", [0, -0.2, 0]);
  inside.box([0.72, 0.44, 0.05], [-62.6, STAGE_Y + 2.12, BACKSTAGE.z0 + 0.04], "#141416");
  lit.always.box([0.64, 0.36, 0.005], [-62.6, STAGE_Y + 2.12, BACKSTAGE.z0 + 0.067], "#5a7aa8");
  inside.bar([-62.6, STAGE_Y + 2.34, BACKSTAGE.z0 + 0.03], [-62.6, CEILING_Y, BACKSTAGE.z0 + 0.03], 0.015, STEEL);
  inside.box([0.03, 0.74, 0.64], [BACKSTAGE.x0 + 0.015, STAGE_Y + 1.55, 91.35], "#d8dde2");
  for (let k = 0; k < 3; k++) inside.box([0.02, 0.85, 0.42], [BACKSTAGE_SIDE.x0 - 0.06 - k * 0.035, STAGE_Y + 0.42, SIDE_DOOR[1] + 0.35], "#3a3d42", [0, 0, -0.12]);
  inside.cylinder(0.05, 0.05, 0.12, [-61.7, CEILING_Y - 0.06, 90.6], "#1e1e22", undefined, 10);
  lit.always.cylinder(0.05, 0.05, 0.06, [-61.7, CEILING_Y - 0.14, 90.6], "#fff2cf", undefined, 10);
  // The sign by its door, on the stage's side: 楽屋 BACKSTAGE, staff only.
  return { out: out.build(), inside: inside.build(), pipes: pipes.build(), shopIn: shopIn.build(), lit: Object.fromEntries(Object.entries(lit).map(([k, v]) => [k, v.build()])) as Record<keyof Lit, THREE.BufferGeometry> };
}

/**
 * The flowerbed along the pavement in front of the stairwell's railing: a
 * granite kerb on three sides (the parapet is its back), soil, a row of
 * clipped azaleas, some in flower, and a few tufts of grass between.
 */
function flowerbed(b: Builder) {
  const F = FLOWERBED;
  const r = seeded(177);
  const T = 0.06;
  const STONE = "#77746d";
  const xc = (F.x0 + F.x1) / 2;
  b.box([F.x1 - F.x0, F.h, T], [xc, G + F.h / 2, F.z0 + T / 2], STONE);
  for (const x of [F.x0 + T / 2, F.x1 - T / 2]) b.box([T, F.h, F.z1 - F.z0 - T], [x, G + F.h / 2, (F.z0 + T + F.z1) / 2], STONE);
  const soil = G + F.h - 0.07;
  b.box([F.x1 - F.x0 - 2 * T, soil - G, F.z1 - F.z0 - T], [xc, (G + soil) / 2, (F.z0 + T + F.z1) / 2], "#3a2c22");
  const zc = (F.z0 + T + F.z1) / 2;
  const greens = ["#3f6b3a", "#4d7a3f", "#35602f", "#557f45"];
  const blooms = ["#e46a9a", "#f1ece4", "#d9456e"];
  for (let x = F.x0 + 0.3; x < F.x1 - 0.2; x += 0.42 + r() * 0.12) {
    const rad = 0.17 + r() * 0.07;
    const cy = soil + rad * 0.55;
    const g = new THREE.DodecahedronGeometry(rad, 0).toNonIndexed();
    g.scale(1.15, 0.8, 0.9);
    g.rotateY(r() * Math.PI);
    g.translate(x, cy, zc + (r() - 0.5) * 0.06);
    b.raw(g, greens[Math.floor(r() * greens.length)]);
    // Some in flower: blossoms dotted over the top.
    if (r() < 0.6) {
      const bloom = blooms[Math.floor(r() * blooms.length)];
      for (let k = 0; k < 7; k++) {
        const a = r() * Math.PI * 2;
        const up = 0.35 + r() * 0.6;
        const s = Math.sqrt(1 - up * up);
        b.box([0.045, 0.03, 0.045], [x + Math.cos(a) * s * rad * 1.12, cy + up * rad * 0.8, zc + Math.sin(a) * s * rad * 0.88], bloom);
      }
    }
    // A tuft of grass in the gap.
    if (r() < 0.5) for (let k = 0; k < 3; k++) b.box([0.015, 0.18 + r() * 0.1, 0.015], [x + 0.24 + (r() - 0.5) * 0.06, soil + 0.1, zc + (r() - 0.5) * 0.15], "#6f8f4a", [(r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5]);
  }
}

/**
 * Years of bands on the black walls: signatures in silver and white
 * marker, thank-yous and dates, little drawings, strips of old tape, the
 * torn-off corners of posters long gone. One sheet; each wall's patch a
 * different window of it.
 */
function scrawlTexture() {
  const tex = canvasTexture(1024, 512, (ctx, w, h) => {
    const r = seeded(919);
    ctx.clearRect(0, 0, w, h);
    const ink = () => (r() < 0.7 ? `rgba(225,228,232,${0.45 + r() * 0.4})` : r() < 0.5 ? `rgba(240,200,90,${0.5 + r() * 0.3})` : `rgba(235,110,150,${0.5 + r() * 0.3})`);
    const words = ["ありがとう!", "また来ます", "KITE&GULL", "最高", "tide pool", "NIGHT CROSSING", "Seilter ♡", "yoroshiku", "LIVE!!", "初ライブ", "ROCK", "2019.8.3", "2024.12.1", "またね", "ドラム", "Shiokaze", "nice PA", "★★★", "Yuigahama", "感謝"];
    // Torn poster corners and tape, under the ink.
    for (let i = 0; i < 26; i++) {
      ctx.save();
      ctx.translate(r() * w, r() * h);
      ctx.rotate((r() - 0.5) * 1.2);
      if (r() < 0.5) {
        ctx.fillStyle = `rgba(${200 + r() * 40},${190 + r() * 40},${160 + r() * 40},${0.55 + r() * 0.3})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(18 + r() * 30, 0);
        for (let k = 0; k < 5; k++) ctx.lineTo(18 + r() * 30 - k * 6, 4 + k * (5 + r() * 4));
        ctx.lineTo(0, 12 + r() * 24);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(${210 + r() * 30},${200 + r() * 30},${170 + r() * 30},${0.4 + r() * 0.3})`;
        ctx.fillRect(-20, -6, 40 + r() * 30, 11);
      }
      ctx.restore();
    }
    for (let i = 0; i < 70; i++) {
      ctx.save();
      ctx.translate(r() * w, r() * h);
      ctx.rotate((r() - 0.5) * 0.7);
      ctx.strokeStyle = ctx.fillStyle = ink();
      ctx.lineWidth = 1.5 + r() * 2.5;
      ctx.lineCap = "round";
      const kind = r();
      if (kind < 0.45) {
        // A signature: a looping scrawl.
        ctx.beginPath();
        ctx.moveTo(0, 0);
        let x = 0;
        for (let k = 0; k < 4 + r() * 5; k++) {
          const nx = x + 10 + r() * 22;
          ctx.bezierCurveTo(x + 4, -18 - r() * 22, nx - 4, 16 + r() * 18, nx, (r() - 0.5) * 10);
          x = nx;
        }
        ctx.stroke();
        if (r() < 0.6) {
          ctx.beginPath();
          ctx.moveTo(-6, 12);
          ctx.lineTo(x + 8, 8 + r() * 6);
          ctx.stroke();
        }
      } else if (kind < 0.85) {
        ctx.font = `${r() < 0.5 ? "italic " : ""}${r() < 0.5 ? 700 : 500} ${16 + Math.floor(r() * 22)}px ${FONT}`;
        ctx.fillText(words[Math.floor(r() * words.length)], 0, 0);
      } else {
        // A star, a heart or a smile.
        const d = 8 + r() * 12;
        ctx.beginPath();
        if (r() < 0.4) for (let k = 0; k <= 5; k++) ctx.lineTo(Math.cos((k * 4 * Math.PI) / 5) * d, Math.sin((k * 4 * Math.PI) / 5) * d);
        else if (r() < 0.5) {
          ctx.moveTo(0, d * 0.6);
          ctx.bezierCurveTo(-d * 1.4, -d * 0.4, -d * 0.3, -d * 1.2, 0, -d * 0.3);
          ctx.bezierCurveTo(d * 0.3, -d * 1.2, d * 1.4, -d * 0.4, 0, d * 0.6);
        } else {
          ctx.arc(0, 0, d, 0, Math.PI * 2);
          ctx.moveTo(-d * 0.5, d * 0.2);
          ctx.quadraticCurveTo(0, d * 0.75, d * 0.5, d * 0.2);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  });
  return tex;
}

/** Where the scrawl goes: on the hall's black walls at the height people
 *  lean and sit (under the clock, by the switches, by the way in), and backstage. */
function scrawlGeometry() {
  const o = 0.011;
  const patches: { w: number; h: number; at: Vec3; rot: Vec3; u: number; v: number }[] = [
    { w: 2.9, h: 0.85, at: [-55.05, FLOOR_Y + 1.0, HALL.z1 - WALL - o], rot: FACING.south, u: 0.0, v: 0.0 },
    { w: 1.9, h: 0.75, at: [HALL.x1 - WALL - o, FLOOR_Y + 0.75, 89.6], rot: FACING.west, u: 0.45, v: 0.4 },
    { w: 3.2, h: 0.5, at: [(BACKSTAGE.x0 + BACKSTAGE.x1) / 2, STAGE_Y + 2.2, BACKSTAGE.z1 - o], rot: FACING.south, u: 0.2, v: 0.55 },
    { w: 0.9, h: 0.7, at: [HALL.x1 - WALL - o, FLOOR_Y + 1.2, 82.5], rot: FACING.west, u: 0.3, v: 0.2 },
  ];
  const parts = patches.map(({ w, h, at, rot, u, v }) => {
    const g = new THREE.PlaneGeometry(w, h);
    // Its window of the sheet: the patch's size at 1 m to a third of the sheet's width.
    const su = Math.min(1 - u, w / 3);
    const sv = Math.min(1 - v, (h / 3) * 2);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u + uv.getX(i) * su, v + uv.getY(i) * sv);
    g.rotateY(rot[1]);
    g.translate(...at);
    return g;
  });
  return mergeGeometries(parts);
}

const GARMENT_COLORS = ["#3f5f8a", "#c8572f", "#e8c37a", "#2f2f33", "#8a2f39", "#6b8f6a", "#d9d2c0", "#5a4a8a", "#b8442f", "#2f5d57"];
const darker = (c: string, k = 0.7) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();
/**
 * One garment on a rail running along x, hung side on as rails hang them:
 * its wire hanger (a hook over the rail, the triangle in its shoulders),
 * and the garment by its kind (`kind` mod 4): a shirt (collar, placket,
 * buttons, a breast pocket, sleeves hanging at its sides), a jacket (longer,
 * lapels, two pockets), a dress (a fitted top flaring to a wide skirt), or
 * trousers (a waistband, two legs folded over the bar). Some striped; a
 * price tag on a string from most. `rail` is the rail's height; `scale`
 * shrinks it (the shop's, seen from further).
 */
function hangGarment(b: Builder, x: number, rail: number, z: number, kind: number, color: string, r: () => number, scale = 1) {
  const s = scale;
  const kindOf = kind % 4;
  // The hanger: a hook over the bar, its neck, the triangle.
  const hook = rail + 0.015;
  b.bar([x, hook, z - 0.012], [x, hook + 0.035 * s, z], 0.004, "#9aa0a6");
  b.bar([x, hook + 0.035 * s, z], [x, hook - 0.02, z + 0.012], 0.004, "#9aa0a6");
  const neck = rail - 0.06 * s;
  b.bar([x, hook - 0.02, z], [x, neck, z], 0.004, "#9aa0a6");
  const half = 0.2 * s;
  for (const side of [-1, 1]) b.bar([x, neck, z], [x, neck - 0.07 * s, z + side * half], 0.005, "#8a6a4a");
  b.bar([x, neck - 0.07 * s, z - half], [x, neck - 0.07 * s, z + half], 0.005, "#8a6a4a");
  const top = neck - 0.04 * s;
  const t = 0.055 * s;
  const dark = darker(color);
  if (kindOf === 3) {
    // Trousers folded over the hanger's bar: the waist at the top, two legs hanging.
    const len = (0.55 + r() * 0.15) * s;
    b.box([t, 0.06 * s, 0.36 * s], [x, top - 0.09 * s, z], dark);
    for (const side of [-1, 1]) b.box([t * 0.9, len, 0.16 * s], [x, top - 0.12 * s - len / 2, z + side * 0.09 * s], color);
    b.box([t * 0.95, len * 0.9, 0.006], [x, top - 0.12 * s - len / 2, z], dark);
    return;
  }
  const body = (kindOf === 1 ? 0.78 : kindOf === 2 ? 0.95 : 0.62 + r() * 0.08) * s;
  const width = (kindOf === 2 ? 0.3 : 0.4) * s;
  // Shoulders: a slope down from the neck to each sleeve.
  for (const side of [-1, 1]) b.box([t, 0.05 * s, width / 2 + 0.02], [x, top - 0.06 * s, z + side * (width / 4)], color, [side * 0.28, 0, 0]);
  if (kindOf === 2) {
    // A dress: the bodice, then the skirt flaring out.
    b.box([t, body * 0.35, width], [x, top - 0.08 * s - body * 0.175, z], color);
    b.box([t * 1.1, body * 0.65, width * 1.55], [x, top - 0.08 * s - body * 0.35 - body * 0.325, z], color);
    b.box([t * 1.15, 0.03 * s, width * 1.0], [x, top - 0.08 * s - body * 0.35, z], dark);
  } else {
    b.box([t, body, width], [x, top - 0.08 * s - body / 2, z], color);
    // Sleeves hanging down its sides, a cuff at each end.
    for (const side of [-1, 1]) {
      const sleeve = body * (kindOf === 1 ? 0.85 : 0.75);
      b.box([t * 0.8, sleeve, 0.08 * s], [x, top - 0.1 * s - sleeve / 2, z + side * (width / 2 + 0.035 * s)], color);
      b.box([t * 0.85, 0.035 * s, 0.085 * s], [x, top - 0.1 * s - sleeve + 0.015 * s, z + side * (width / 2 + 0.035 * s)], dark);
    }
    // The collar; on both faces (it's seen from either side) a placket and buttons, or lapels; pockets.
    b.box([t * 1.15, 0.05 * s, width * 0.45], [x, top - 0.08 * s, z], kindOf === 1 ? dark : "#f2efe6");
    for (const face of [-1, 1]) {
      const fx = x + face * (t / 2 + 0.002);
      if (kindOf === 1) {
        for (const side of [-1, 1]) b.box([0.004, body * 0.35, 0.06 * s], [fx, top - 0.1 * s - body * 0.175, z + side * 0.05 * s], dark, [side * 0.18, 0, 0]);
        for (const side of [-1, 1]) b.box([0.004, 0.09 * s, 0.12 * s], [fx, top - 0.08 * s - body * 0.7, z + side * 0.1 * s], dark);
      } else {
        b.box([0.004, body * 0.95, 0.025 * s], [fx, top - 0.08 * s - body / 2, z], dark);
        for (let k = 0; k < 4; k++) b.box([0.006, 0.014, 0.014], [fx + face * 0.002, top - 0.12 * s - k * body * 0.22, z], "#e8e2d2");
        b.box([0.004, 0.08 * s, 0.09 * s], [fx, top - 0.18 * s, z + 0.1 * s], dark);
      }
    }
    // Stripes on some.
    if (kindOf === 0 && r() < 0.4)
      for (let k = 1; k < 6; k++) for (const face of [-1, 1]) b.box([0.003, 0.012, width * 0.98], [x + face * (t / 2 + 0.001), top - 0.08 * s - k * (body / 6), z], "#f2efe6");
  }
  // A price tag on its string, off the sleeve.
  if (r() < 0.75) {
    const ty = top - 0.25 * s;
    const tz = z + width / 2 + 0.06 * s;
    b.bar([x, ty, tz], [x, ty - 0.06 * s, tz + 0.02], 0.002, "#f2efe6");
    b.box([0.004, 0.05 * s, 0.035 * s], [x + 0.01, ty - 0.085 * s, tz + 0.02], "#f2efe6");
  }
}

/** The flyers papering the pillar and the bar's front (the stairs' walls
 *  are tiled, their posters placed one by one: posterQuads). */
function flyerQuads(): Quad[] {
  const q: Quad[] = [{ w: BAR.x1 - BAR.x0 - 0.1, h: 0.82, at: [(BAR.x0 + BAR.x1) / 2, FLOOR_Y + 0.6, BAR.z1 + 0.006], rot: FACING.north }];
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

/** How high the stairwells' tiles go: past a person's head, the black wall above. */
const TILE_HEIGHT = 2.1;
/**
 * The stairwells' walls, tiled to TILE_HEIGHT over the floor beside them,
 * their top edge running down with the stairs. Each wall one sheet: its
 * foot dips into the steps (solid, so out of sight); the tiles are laid by
 * world position, so they stay square on the slope.
 */
function tileGeometry() {
  const o = 0.009;
  const pos: number[] = [];
  const uv: number[] = [];
  const S2 = STAIR2;
  const stair1 = (x: number) => (x >= STAIR.top ? G : x <= STAIR.foot ? LANDING_Y : LANDING_Y + ((x - STAIR.foot) / (STAIR.top - STAIR.foot)) * (G - LANDING_Y));
  const stair2 = (x: number) => (x <= S2.x1 ? LANDING_Y : LANDING_Y - Math.min(1, (x - S2.x1) / (S2.footX - S2.x1)) * (LANDING_Y - FLOOR_Y));
  const level = (y: number) => () => y;
  const run = (axis: "x" | "z", a: number, b: number, at: number, floor: (t: number) => number, breaks: number[] = [], cap = Infinity) => {
    const pts = [a, ...breaks.filter((t) => t > a && t < b), b];
    for (let i = 0; i < pts.length - 1; i++) {
      const [t0, t1] = [pts[i], pts[i + 1]];
      const corners: [number, number][] = [
        [t0, floor(t0) - 0.3],
        [t1, floor(t1) - 0.3],
        [t1, Math.min(cap, floor(t1) + TILE_HEIGHT)],
        [t0, Math.min(cap, floor(t0) + TILE_HEIGHT)],
      ];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [t, y] = corners[k];
        pos.push(...(axis === "x" ? [t, y, at] : [at, y, t]));
        uv.push(t / TILE_REPEAT[0], y / TILE_REPEAT[1]);
      }
    }
  };
  const s1 = [STAIR.foot, STAIR.top];
  // The first stair: its front wall (up to the parapet along the opening,
  // its tiles' top meeting the parapet's where the flight's do), the pier,
  // the wall east of the street door; the partition either side of the
  // hall's; its two ends.
  const OP = STREET_OPENING;
  const meet = STAIR.foot + ((OP.parapet - TILE_HEIGHT - LANDING_Y) / (G - LANDING_Y)) * (STAIR.top - STAIR.foot);
  run("x", OP.x0, OP.x1, STAIR.z0 + o, stair1, [...s1, meet], OP.parapet);
  run("x", OP.x1, DOOR[0] - 0.06, STAIR.z0 + o, stair1, s1);
  run("x", DOOR[1] + 0.06, STAIR.x1, STAIR.z0 + o, stair1, s1);
  run("x", STAIR.x0, HALL_DOOR[0] - 0.06, STAIR.z1 - o, stair1, s1);
  run("x", HALL_DOOR[1] + 0.06, STAIR.x1, STAIR.z1 - o, stair1, s1);
  run("z", STAIR.z0, STAIR.z1, STAIR.x1 - o, level(G));
  run("z", STAIR.z0, STAIR.z1, STAIR.x0 + o, level(LANDING_Y));
  // The second stair: the landing's sides, the partition's back either side of the door, the flight's two sides.
  run("z", PARTITION.z1, S2.turnZ1, S2.x0 + o, level(LANDING_Y));
  run("z", PARTITION.z1, S2.turnZ, S2.x1 - o, level(LANDING_Y));
  run("x", S2.x0, HALL_DOOR[0] - 0.06, PARTITION.z1 + o, level(LANDING_Y));
  run("x", HALL_DOOR[1] + 0.06, S2.x1, PARTITION.z1 + o, level(LANDING_Y));
  run("x", S2.x0, S2.x1, S2.turnZ1 - o, stair2);
  run("x", S2.x1, DRINK_STORE.x1, STAIR2_WALLS.south.z1 + o, stair2);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

const CEILING_OVER = STAIR_CEILING_OVER;
/** The first stair's floor (its walk line), and its ceiling over it. */
const stair1Floor = (x: number) => (x >= STAIR.top ? G : x <= STAIR.foot ? LANDING_Y : LANDING_Y + ((x - STAIR.foot) / (STAIR.top - STAIR.foot)) * (G - LANDING_Y));
/** Its ceiling: flat, at the street landing's, over the whole stairwell. */
const stair1Ceiling = () => G + CEILING_OVER;
/** The second's: its landing (under the lid), its flight sloping down to meet the hall. */
const stair2Floor = (x: number) => (x <= STAIR2.x1 ? LANDING_Y : LANDING_Y - Math.min(1, (x - STAIR2.x1) / (STAIR2.footX - STAIR2.x1)) * (LANDING_Y - FLOOR_Y));
const stair2Ceiling = () => STAIR2_TOP;

/**
 * The stairwells' plaster: the walls over the tiles, up to the ceiling, and
 * the ceilings themselves, flat (and pale, not black).
 */
function shellGeometry() {
  const o = 0.008;
  const PL = 1.2;
  const pos: number[] = [];
  const uv: number[] = [];
  const S2 = STAIR2;
  const quad = (corners: [number, number, number][], u: (p: [number, number, number]) => [number, number]) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...corners[k]);
      uv.push(...u(corners[k]));
    }
  };
  // A wall's band, over its tiles to the ceiling, along x or z.
  const wall = (axis: "x" | "z", a: number, b: number, at: number, floor: (t: number) => number, ceiling: (t: number) => number, breaks: number[] = []) => {
    const pts = [a, ...breaks.filter((t) => t > a && t < b), b];
    for (let i = 0; i < pts.length - 1; i++) {
      const [t0, t1] = [pts[i], pts[i + 1]];
      const P = (t: number, y: number): [number, number, number] => (axis === "x" ? [t, y, at] : [at, y, t]);
      quad([P(t0, floor(t0) + TILE_HEIGHT), P(t1, floor(t1) + TILE_HEIGHT), P(t1, ceiling(t1)), P(t0, ceiling(t0))], (p) => [(axis === "x" ? p[0] : p[2]) / PL, p[1] / PL]);
    }
  };
  // A ceiling over a band (z from, z to) along x.
  const ceiling = (xa: number, xb: number, za: number, zb: number, height: (x: number) => number, breaks: number[] = []) => {
    const pts = [xa, ...breaks.filter((t) => t > xa && t < xb), xb];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, x1] = [pts[i], pts[i + 1]];
      quad([[x0, height(x0), za], [x1, height(x1), za], [x1, height(x1), zb], [x0, height(x0), zb]], (p) => [p[0] / PL, p[2] / PL]);
    }
  };
  const level = (y: number) => () => y;
  const s1 = [STAIR.foot, STAIR.top];
  // The first stair.
  wall("x", STREET_OPENING.x1, DOOR[0] - 0.06, STAIR.z0 + o, stair1Floor, stair1Ceiling, s1);
  wall("x", DOOR[1] + 0.06, STAIR.x1, STAIR.z0 + o, stair1Floor, stair1Ceiling, s1);
  wall("x", STAIR.x0, STAIR.x1, STAIR.z1 - o, stair1Floor, stair1Ceiling, s1);
  wall("z", STAIR.z0, STAIR.z1, STAIR.x1 - o, level(G), level(G + CEILING_OVER));
  wall("z", STAIR.z0, STAIR.z1, STAIR.x0 + o, level(LANDING_Y), level(G + CEILING_OVER));
  ceiling(STAIR.x0, STAIR.x1, STAIR.z0, STAIR.z1, stair1Ceiling, s1);
  // The second.
  wall("z", PARTITION.z1, S2.turnZ1, S2.x0 + o, level(LANDING_Y), level(STAIR2_TOP));
  wall("z", PARTITION.z1, S2.turnZ, S2.x1 - o, level(LANDING_Y), level(STAIR2_TOP));
  wall("x", S2.x0, S2.x1, PARTITION.z1 + o, level(LANDING_Y), level(STAIR2_TOP));
  wall("x", S2.x0, S2.x1, S2.turnZ1 - o, stair2Floor, stair2Ceiling);
  wall("x", S2.x1, S2.footX, S2.turnZ1 - o, () => CEILING_Y - TILE_HEIGHT, stair2Ceiling);
  wall("x", S2.x1, DRINK_STORE.x1, STAIR2_WALLS.south.z1 + o, stair2Floor, stair2Ceiling);
  wall("x", DRINK_STORE.x1, S2.footX, STAIR2_WALLS.south.z1 + o, () => CEILING_Y - TILE_HEIGHT, stair2Ceiling);
  ceiling(S2.x0, S2.x1, PARTITION.z1, S2.turnZ1, level(STAIR2_TOP));
  ceiling(S2.x1, S2.footX, S2.turnZ, S2.turnZ1, stair2Ceiling);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** A poster on a wall: where, its size, which design (a cell of posterAtlasTexture), and a slight tilt. */
type Poster = { at: Vec3; w: number; h: number; rot: Vec3; cell: number; tilt: number };
const POSTER_COLS = 4;
const POSTER_ROWS = 3;
/**
 * Posters along the stairs' walls, placed the way they collect: here and
 * there, now one, now two or three side by side or one over another, at
 * eye height and a little crooked; bare tile between. Each run is a stretch
 * of wall: where it goes, which way it faces, and the floor beside it.
 */
function posterQuads(): Poster[] {
  const r = seeded(131);
  const out: Poster[] = [];
  const S2 = STAIR2;
  const o = 0.014;
  type Run = { from: number; to: number; along: "x" | "z"; at: number; rot: Vec3; floor: (t: number) => number; top: number; skip?: [number, number][] };
  const stair1 = (x: number) => (x >= STAIR.top ? G : x <= STAIR.foot ? LANDING_Y : LANDING_Y + ((x - STAIR.foot) / (STAIR.top - STAIR.foot)) * (G - LANDING_Y));
  const stair2 = (x: number) => (x <= S2.x1 ? LANDING_Y : LANDING_Y - Math.min(1, (x - S2.x1) / (S2.footX - S2.x1)) * (LANDING_Y - FLOOR_Y));
  const runs: Run[] = [
    { from: STAIR.x0 + 0.3, to: STAIR.x1 - 0.3, along: "x", at: STAIR.z1 - o, rot: FACING.south, floor: stair1, top: SHAFT_TOP - 0.5, skip: [
        [HALL_DOOR[0] - 0.2, HALL_DOOR[1] + 0.2],
        // The SEILTER neon over the street landing.
        [DOOR_MID - 0.95, DOOR_MID + 0.95],
      ] },
    { from: PARTITION.z1 + 1.2, to: S2.turnZ1 - 0.25, along: "z", at: S2.x0 + o, rot: FACING.east, floor: () => LANDING_Y, top: STAIR2_TOP - 0.3 },
    { from: S2.x0 + 0.3, to: S2.x1 - 0.1, along: "x", at: S2.turnZ1 - o, rot: FACING.south, floor: stair2, top: STAIR2_TOP - 0.3 },
    // Backstage: its back wall (behind the rack and the sofa), the stage's wall on its side; in the hall, the east wall behind the PA.
    { from: BACKSTAGE.x0 + 0.3, to: BACKSTAGE.x1 - 0.3, along: "x", at: BACKSTAGE.z1 - o, rot: FACING.south, floor: () => STAGE_Y + 0.15, top: CEILING_Y - 0.2 },
    { from: BACKSTAGE.x0 + 0.6, to: BACKSTAGE_DOOR[0] - 0.25, along: "x", at: BACKSTAGE_WALL.z1 + o, rot: FACING.north, floor: () => STAGE_Y, top: CEILING_Y - 0.2 },
    { from: 86.3, to: 88.5, along: "z", at: HALL.x1 - WALL - o, rot: FACING.west, floor: () => FLOOR_Y + 0.2, top: CEILING_Y - 0.4 },
    // The hall: over the lockers; the back wall either side of the clock and its pipes.
    { from: LOCKERS.z0 + 0.05, to: LOCKERS.z1 - 0.05, along: "z", at: HALL.x1 - WALL - o, rot: FACING.west, floor: () => FLOOR_Y + 0.85, top: CEILING_Y - 0.3 },
    { from: SIDE_STEPS.x1 + 0.2, to: -57.5, along: "x", at: HALL.z1 - WALL - o, rot: FACING.south, floor: () => FLOOR_Y + 0.1, top: CEILING_Y - 0.55 },
    { from: -53.3, to: HALL.x1 - WALL - 0.35, along: "x", at: HALL.z1 - WALL - o, rot: FACING.south, floor: () => FLOOR_Y + 0.1, top: CEILING_Y - 0.55 },
    { from: S2.x1 + 0.2, to: DRINK_STORE.x1 - 0.1, along: "x", at: STAIR2_WALLS.south.z1 + o, rot: FACING.north, floor: stair2, top: STAIR2_TOP - 0.3 },
    { from: PARTITION.z1 + 0.3, to: S2.turnZ - 0.3, along: "z", at: S2.x1 - o, rot: FACING.west, floor: () => LANDING_Y, top: STAIR2_TOP - 0.3 },
  ];
  for (const run of runs) {
    // Out from the wall, toward the room: each poster on a layer of its own
    // (overlapping at one depth, they flickered), stickers over them all.
    const out1 = run.rot === FACING.south || run.rot === FACING.west ? -1 : 1;
    let layer = 0;
    const lifted = (along: number, y: number, by: number): Vec3 => (run.along === "x" ? [along, y, run.at + out1 * by] : [run.at + out1 * by, y, along]);
    let t = run.from + r() * 0.3;
    while (t < run.to) {
      // A cluster: two to five, side by side, now and then one over another,
      // small flyers and stickers round them.
      const count = 2 + Math.floor(r() * 4);
      let c = t;
      for (let k = 0; k < count; k++) {
        const big = r() < 0.35;
        const w = big ? 0.42 : 0.2 + r() * 0.1;
        const h = w * (1.35 + r() * 0.08);
        if (c + w > run.to) break;
        const mid = c + w / 2;
        const hit = run.skip?.find(([a, b]) => mid + w / 2 > a && mid - w / 2 < b);
        if (hit) {
          c = hit[1];
          continue;
        }
        const stacked = !big && k > 0 && r() < 0.35;
        const y = Math.min(run.top - h / 2, run.floor(mid) + 1.35 + (stacked ? h + 0.04 : 0) + (r() - 0.5) * 0.25);
        const at = lifted(mid, y, (layer++ % 6) * 0.0016);
        out.push({ at, w, h, rot: run.rot, cell: Math.floor(r() * POSTER_COLS * POSTER_ROWS), tilt: (r() - 0.5) * 0.06 });
        // Now and then a sticker or a small flyer stuck beside or below it.
        if (r() < 0.6) {
          const sw = 0.06 + r() * 0.07;
          const sy = y + (r() < 0.5 ? -h / 2 - sw * 0.9 : (r() - 0.5) * h);
          const st = mid + (r() - 0.5) * (w + 0.15);
          if (st > run.from && st < run.to && sy > run.floor(st) + 0.5) {
            const sat = lifted(st, sy, 0.011 + (layer % 3) * 0.0016);
            out.push({ at: sat, w: sw, h: sw * 1.3, rot: run.rot, cell: Math.floor(r() * POSTER_COLS * POSTER_ROWS), tilt: (r() - 0.5) * 0.5 });
          }
        }
        if (!stacked) c += w + 0.02 + r() * 0.04;
      }
      // A little bare tile till the next.
      t = c + 0.3 + r() * 0.7;
    }
  }
  return out;
}

/** The posters as one geometry, each its cell of the atlas. */
function postersGeometry(posters: Poster[]) {
  const parts = posters.map(({ at, w, h, rot, cell, tilt }) => {
    const g = new THREE.PlaneGeometry(w, h);
    const col = cell % POSTER_COLS;
    const row = Math.floor(cell / POSTER_COLS);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / POSTER_COLS, 1 - (row + 1) / POSTER_ROWS + uv.getY(k) / POSTER_ROWS);
    g.rotateZ(tilt);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    g.translate(...at);
    return g;
  });
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

/** A dozen gig posters and flyers, as the town's bands print them: paper
 *  white, black, a faded colour; big type, a photo's grey halftone block, the
 *  date and the venue, tape at the corners. One sheet, a design a cell. */
function posterAtlasTexture() {
  return canvasTexture(1024, 1023, (ctx, w, h) => {
    const r = seeded(211);
    const cw = w / POSTER_COLS;
    const ch = h / POSTER_ROWS;
    const papers = [
      ["#e6e0d2", "#1d1d1d", "#9a4a3c"],
      ["#1f1f22", "#e6e0d2", "#a88b45"],
      ["#d9d2c1", "#2a2a2c", "#4a5f74"],
      ["#a88b45", "#1d1d1d", "#e6e0d2"],
      ["#4a5f74", "#e6e0d2", "#e8c37a"],
      ["#ebe7dd", "#3a2a2a", "#8a2f39"],
    ];
    const words = ["LIVE", "ONE MAN", "TOUR 2026", "対バン", "RELEASE PARTY", "NEW EP", "SOLD OUT", "FREE LIVE"];
    for (let i = 0; i < POSTER_COLS * POSTER_ROWS; i++) {
      const x = (i % POSTER_COLS) * cw;
      const y = Math.floor(i / POSTER_COLS) * ch;
      const [bg, fg, accent] = papers[i % papers.length];
      const band = BANDS[i % BANDS.length];
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, cw, ch);
      ctx.clip();
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, cw, ch);
      const style = i % 4;
      ctx.fillStyle = fg;
      ctx.textAlign = "center";
      if (style === 0) {
        // A photo block, halftone.
        for (let py = 0; py < ch * 0.45; py += 6) for (let px = 0; px < cw - 28; px += 6) {
          const d = 1 + 2.2 * Math.abs(Math.sin((px + i * 13) * 0.05) * Math.cos((py + i * 7) * 0.04));
          ctx.beginPath();
          ctx.arc(x + 14 + px, y + 16 + py, d, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (style === 1) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(x + cw / 2, y + ch * 0.3, cw * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = fg;
      } else if (style === 2) {
        ctx.fillStyle = accent;
        for (let k = 0; k < 5; k++) ctx.fillRect(x + 14, y + 20 + k * 26, cw - 28, 12);
        ctx.fillStyle = fg;
      } else {
        ctx.font = `900 ${Math.round(cw * 0.42)}px ${FONT}`;
        ctx.fillText(band.charAt(0), x + cw / 2, y + ch * 0.42);
      }
      ctx.font = `900 ${Math.round(cw * 0.13)}px ${FONT}`;
      band
        .toUpperCase()
        .split(" ")
        .forEach((word, k) => ctx.fillText(word, x + cw / 2, y + ch * 0.6 + k * cw * 0.14, cw - 24));
      ctx.font = `700 ${Math.round(cw * 0.075)}px ${FONT}`;
      ctx.fillStyle = style === 1 ? fg : accent;
      ctx.fillText(words[i % words.length], x + cw / 2, y + ch * 0.86, cw - 24);
      ctx.fillStyle = fg;
      ctx.font = `600 ${Math.round(cw * 0.055)}px ${FONT}`;
      ctx.fillText(`${1 + (i % 12)}/${3 + i * 2} SAT @SEILTER`, x + cw / 2, y + ch * 0.94, cw - 24);
      // Yellowed, a little grimy, tape at the top corners.
      ctx.fillStyle = "rgba(120, 96, 52, 0.12)";
      ctx.fillRect(x, y, cw, ch);
      for (let k = 0; k < 120; k++) {
        ctx.fillStyle = `rgba(20,16,12,${0.04 + r() * 0.08})`;
        ctx.fillRect(x + r() * cw, y + r() * ch, 1 + r() * 2, 1 + r() * 2);
      }
      ctx.fillStyle = "rgba(240,230,200,0.75)";
      ctx.fillRect(x + 4, y + 2, 34, 12);
      ctx.fillRect(x + cw - 38, y + 2, 34, 12);
      ctx.restore();
    }
  });
}

/** Flyers and stickers, as years of gigs leave them (on the pillar and the
 *  bar's front): mostly photocopies on cheap paper, black on white or grey,
 *  yellowed, a few in a faded colour; round stickers, tape; the town's bands'
 *  names. Clear between (cut out by alphaTest), so the black shows through.
 *  Repeats in both directions. */
function flyersTexture() {
  return canvasTexture(
    1024,
    512,
    (ctx, w, h) => {
      const r = seeded(29);
      ctx.clearRect(0, 0, w, h);
      // Paper first (most of them), then the odd faded colour.
      const colors = ["#e6e0d2", "#d9d2c1", "#c9c1ad", "#ebe7dd", "#bdb5a2", "#2a2a2c", "#1d1d1d", "#8f8a80", "#e6e0d2", "#d9d2c1", "#9a4a3c", "#4a5f74", "#a88b45", "#5e6b52", "#6e4f5c"];
      const light = (c: string) => ["#e6e0d2", "#d9d2c1", "#c9c1ad", "#ebe7dd", "#bdb5a2", "#a88b45"].includes(c);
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
      for (let i = 0; i < 38; i++) {
        const fw = 60 + r() * 90;
        const fh = fw * (1.2 + r() * 0.4);
        const bg = colors[Math.floor(r() * colors.length)];
        const fg = light(bg) ? "#1d1d1d" : "#e6e0d2";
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
      for (let i = 0; i < 26; i++) {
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
            ctx.fillStyle = light(c) ? "#1d1d1d" : "#e6e0d2";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.font = `900 ${Math.round(size)}px ${FONT}`;
            ctx.fillText(letter, 0, 1);
          },
          r() * w,
          r() * h
        );
      }
      // Years of it: yellowed, smoke-dulled, darker toward the edges of each repeat.
      ctx.fillStyle = "rgba(120, 96, 52, 0.12)";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = `rgba(20,16,12,${0.04 + r() * 0.1})`;
        ctx.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
      }
    },
    [1, 1]
  );
}

/** The venue's black front at street level: matte paint, scuffed and
 *  streaked (no marks that would show the texture repeating). */
function frontTexture() {
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const r = seeded(83);
      ctx.fillStyle = "#18181a";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        const x = r() * w;
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, "rgba(90,90,96,0)");
        g.addColorStop(0.5, `rgba(90,90,96,${0.03 + r() * 0.05})`);
        g.addColorStop(1, "rgba(90,90,96,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 2 + r() * 10, h);
      }
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = `rgba(${150 + r() * 60},${150 + r() * 60},${150 + r() * 60},${0.01 + r() * 0.025})`;
        ctx.fillRect(r() * w, r() * h, 1 + r() * 6, 1 + r() * 2);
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
    // A wide soft halo under the letter first (one blur alone read as a faint smudge), then the letter.
    ctx.globalAlpha = 0.7;
    ctx.shadowBlur = size * 0.5;
    ctx.lineWidth = size * 0.09;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    if (tube) ctx.strokeText(ch, x, cy);
    else ctx.fillText(ch, x, cy);
    ctx.globalAlpha = 1;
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
    // Halo, then tube: [blur, width, alpha] passes, the last the bright core.
    for (const [blur, width, alpha] of [[40, 9, 0.7], [18, 6, 1], [6, 3.5, 1]]) {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.shadowBlur = blur;
      ctx.shadowColor = "#ff5fb8";
      ctx.strokeStyle = width > 4 ? "#ff8cc8" : "#ffe6f1";
      ctx.font = `900 92px ${FONT}`;
      ctx.strokeText("↓ B1", w * 0.3, h / 2);
      ctx.shadowColor = "#38c6ff";
      ctx.strokeStyle = width > 4 ? "#6fd6ff" : "#e6fbff";
      ctx.font = `800 64px ${FONT}`;
      ctx.strokeText("LIVE", w * 0.74, h / 2 + 4);
    }
    ctx.globalAlpha = 1;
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
export function postersTexture() {
  // Printed posters, not a paint chart: paper, black, a faded accent each.
  const colors = [
    ["#e6e0d2", "#1d1d1d"],
    ["#2a2a2c", "#e6e0d2"],
    ["#a88b45", "#1d1d1d"],
    ["#e6e0d2", "#9a4a3c"],
    ["#4a5f74", "#e6e0d2"],
    ["#d9d2c1", "#2a2a2c"],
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
    for (const [blur, width, alpha] of [[30, 8, 0.7], [14, 5, 1], [5, 3, 1]]) {
      ctx.globalAlpha = alpha;
      ctx.shadowBlur = blur;
      ctx.strokeStyle = width > 4 ? "#6fdcff" : "#e8fbff";
      ctx.lineWidth = width;
      ctx.strokeText("DRINK", w / 2, h / 2);
    }
    ctx.globalAlpha = 1;
  });
}

/** The fridge under the backbar: cans and bottles behind its glass. */
function fridgeTexture() {
  // Tall, as the fridge's glass door is: five shelves of cans and bottles.
  return canvasTexture(192, 352, (ctx, w, h) => {
    ctx.fillStyle = "#e9f4ff";
    ctx.fillRect(0, 0, w, h);
    const colors = ["#c8302b", "#2f6fd0", "#e8c37a", "#2f8f6a", "#f3efe6", "#d9433a", "#7a4a1a"];
    for (let row = 0; row < 5; row++) {
      ctx.fillStyle = "#b9c4cf";
      ctx.fillRect(0, row * 68 + 62, w, 4);
      for (let k = 0; k < 8; k++) {
        ctx.fillStyle = colors[(k * 3 + row * 2) % colors.length];
        const tall = row < 2;
        ctx.fillRect(8 + k * 22, row * 68 + (tall ? 14 : 28), 16, tall ? 48 : 34);
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(10 + k * 22, row * 68 + (tall ? 16 : 30), 3, tall ? 44 : 30);
      }
    }
    ctx.strokeStyle = "#9aa3ab";
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 0, w, h);
  });
}

/** Inside the vintage shop, through its window: rails of clothes, a mannequin, the sign. */
function shopTexture() {
  // The shop's back wall: striped paper, a framed print, a round mirror, a
  // shelf of folded sweaters and a hat, the shop's name painted on.
  return canvasTexture(768, 384, (ctx, w, h) => {
    ctx.fillStyle = "#e9dcc4";
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 24) {
      ctx.fillStyle = "rgba(160,120,80,0.08)";
      ctx.fillRect(x, 0, 10, h);
    }
    ctx.fillStyle = "#6a5240";
    ctx.fillRect(60, 60, 150, 110);
    ctx.fillStyle = "#c9b48a";
    ctx.fillRect(70, 70, 130, 90);
    ctx.fillStyle = "#8a2f2a";
    ctx.beginPath();
    ctx.arc(135, 115, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b08a5a";
    ctx.beginPath();
    ctx.arc(560, 110, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cfd8de";
    ctx.beginPath();
    ctx.arc(560, 110, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6a5240";
    ctx.fillRect(300, 200, 200, 8);
    const sweaters = ["#8a2f39", "#e8c37a", "#3f5f8a", "#6b8f6a"];
    sweaters.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(310 + i * 46, 172, 40, 28);
    });
    ctx.fillStyle = "#2f2f33";
    ctx.fillRect(660, 190, 60, 14);
    ctx.fillRect(672, 176, 36, 16);
    ctx.fillStyle = "#2f5d57";
    ctx.font = `italic 900 44px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("Route Nishi", w / 2, 300);
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText("古着 · VINTAGE · SINCE 1998", w / 2, 336);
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

/** The stairwells' tiles: brick tiles (二丁掛, 227 × 60 mm), brown,
 *  each a little different, laid in running bond in a darker grout, a soft
 *  glaze on them, grimier low down. A repeat is two tiles across and eight
 *  courses up: 0.454 × 0.48 m (TILE_REPEAT). */
function tilesTexture() {
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const r = seeded(97);
      ctx.fillStyle = "#4e4036";
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const rh = h / rows;
      const tw = w / 2;
      const browns = [
        [138, 92, 62],
        [150, 104, 70],
        [122, 80, 54],
        [160, 118, 82],
        [130, 96, 72],
        [112, 74, 50],
      ];
      for (let row = 0; row < rows; row++) {
        const shift = row % 2 ? tw / 2 : 0;
        for (let k = -1; k < 3; k++) {
          const [cr, cg, cb] = browns[Math.floor(r() * browns.length)];
          const v = (r() - 0.5) * 18;
          const x = k * tw + shift + 3;
          const y = row * rh + 3;
          ctx.fillStyle = `rgb(${cr + v},${cg + v},${cb + v})`;
          ctx.fillRect(x, y, tw - 6, rh - 6);
          // The glaze: a lighter band along the top, a darker along the foot.
          ctx.fillStyle = "rgba(255,240,220,0.10)";
          ctx.fillRect(x, y, tw - 6, (rh - 6) * 0.3);
          ctx.fillStyle = "rgba(30,18,10,0.12)";
          ctx.fillRect(x, y + (rh - 6) * 0.75, tw - 6, (rh - 6) * 0.25);
          // Its face, a little mottled.
          for (let d = 0; d < 26; d++) {
            ctx.fillStyle = `rgba(${r() < 0.5 ? "40,24,14" : "220,190,160"},${0.04 + r() * 0.06})`;
            ctx.fillRect(x + r() * (tw - 8), y + r() * (rh - 8), 2 + r() * 6, 1 + r() * 3);
          }
        }
      }
    },
    [1, 1]
  );
}
/** One repeat of the tiles, in metres (two tiles across, eight courses up). */
const TILE_REPEAT: [number, number] = [0.454, 0.48];

/** The stairwells' plaster, over the tiles and the sloping ceilings: a warm
 *  off-white, worn, a few stains and scuffs and a little soot. */
/** Every face of the house's things a little darker toward its edges, as
 *  light and dirt leave them: under one flat wash of light, boxes read as
 *  boxes, not cut-outs. (A face's uvs run 0 to 1 across it.) */
function edgeShadeTexture() {
  return canvasTexture(
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      for (const [x0, y0, x1, y1] of [
        [0, 0, w, 0],
        [0, h, w, h],
        [0, 0, 0, h],
        [w, 0, w, h],
      ]) {
        const g = x0 === x1 ? ctx.createLinearGradient(x0, 0, x0 === 0 ? w * 0.22 : w * 0.78, 0) : ctx.createLinearGradient(0, y0, 0, y0 === 0 ? h * 0.22 : h * 0.78);
        g.addColorStop(0, "rgba(0,0,0,0.3)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    },
    [1, 1]
  );
}

/** The pipes' grime: soot, rust bleeding along them, flaked paint, dust
 *  on top. Pale, to darken the pipes' own near-black, not to colour them. */
function grimeTexture() {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const r = seeded(313);
      ctx.fillStyle = "#d6d3cc";
      ctx.fillRect(0, 0, w, h);
      // Round: lit down its middle (u 0.5 faces the room on the back wall
      // and overhead), shadowed round its back.
      const round = ctx.createLinearGradient(0, 0, w, 0);
      round.addColorStop(0, "rgba(0,0,0,0.55)");
      round.addColorStop(0.3, "rgba(0,0,0,0.12)");
      round.addColorStop(0.47, "rgba(255,255,255,0.28)");
      round.addColorStop(0.53, "rgba(255,255,255,0.28)");
      round.addColorStop(0.7, "rgba(0,0,0,0.12)");
      round.addColorStop(1, "rgba(0,0,0,0.55)");
      ctx.fillStyle = round;
      ctx.fillRect(0, 0, w, h);
      // Streaks along the pipe (v runs along it), soot and rust.
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = r() < 0.6 ? `rgba(20,18,16,${0.15 + r() * 0.3})` : `rgba(110,60,34,${0.2 + r() * 0.3})`;
        ctx.fillRect(r() * w, r() * h, 2 + r() * 10, 20 + r() * 90);
      }
      // Blotches and flaked paint.
      for (let i = 0; i < 40; i++) {
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 6 + r() * 22);
        const c = r() < 0.5 ? "30,26,22" : "120,72,40";
        g.addColorStop(0, `rgba(${c},${0.3 + r() * 0.3})`);
        g.addColorStop(1, `rgba(${c},0)`);
        ctx.save();
        ctx.translate(r() * w, r() * h);
        ctx.fillStyle = g;
        ctx.fillRect(-30, -30, 60, 60);
        ctx.restore();
      }
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = r() < 0.5 ? `rgba(230,226,218,${0.1 + r() * 0.2})` : `rgba(10,10,10,${0.1 + r() * 0.25})`;
        ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
      }
    },
    [1, 1]
  );
}

export function plasterTexture() {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const r = seeded(151);
      ctx.fillStyle = "#3b3834";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = r() < 0.5 ? `rgba(${90 + r() * 30},${84 + r() * 26},${74 + r() * 22},${0.05 + r() * 0.08})` : `rgba(18,16,14,${0.05 + r() * 0.1})`;
        ctx.fillRect(r() * w, r() * h, 1 + r() * 5, 1 + r() * 5);
      }
      for (let i = 0; i < 5; i++) {
        const g = ctx.createRadialGradient(r() * w, r() * h, 2, r() * w, r() * h, 30 + r() * 40);
        g.addColorStop(0, "rgba(20,17,14,0.22)");
        g.addColorStop(1, "rgba(20,17,14,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    },
    [1, 1]
  );
}

/** On the stage's front: requests taken, lit. */
function requestTexture() {
  return canvasTexture(384, 120, (ctx, w, h) => {
    ctx.fillStyle = "#141417";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#ffd27a";
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd27a";
    ctx.shadowColor = "#ffb84a";
    ctx.shadowBlur = 12;
    ctx.font = `900 40px ${FONT}`;
    ctx.fillText("♪ REQUEST", w / 2, 54);
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText("リクエスト受付中", w / 2, 94);
  });
}

/** Backstage's whiteboard: tonight's running order in marker, a doodle. */
function timetableTexture() {
  return canvasTexture(256, 300, (ctx, w, h) => {
    ctx.fillStyle = "#f4f6f7";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1d3a8a";
    ctx.textAlign = "left";
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText("TIME TABLE", 16, 32);
    ctx.font = `700 16px ${FONT}`;
    const rows: [string, string, string][] = [
      ["17:30", "リハ / Rehearsal", "#1d3a8a"],
      ["18:30", "OPEN", "#c8302b"],
      ["19:00", "START", "#c8302b"],
      ["19:00", "Tide Pool", "#222"],
      ["19:40", "Kite & Gull", "#222"],
      ["20:20", "星束バンド", "#222"],
      ["21:00", "物販 / Merch", "#1d3a8a"],
    ];
    rows.forEach(([t, what, c], i) => {
      ctx.fillStyle = c;
      ctx.fillText(t, 16, 66 + i * 30);
      ctx.fillText(what, 80, 66 + i * 30, w - 90);
    });
    ctx.strokeStyle = "#c8302b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(210, 260, 18, 0, Math.PI * 2);
    ctx.moveTo(200, 265);
    ctx.quadraticCurveTo(210, 274, 220, 265);
    ctx.stroke();
  });
}

/** The PA's screens, as a desk's computer shows them: the recording (a
 *  title bar, the transport with the time and tempo, named tracks with their
 *  mute and solo, waveforms under a ruler of the song's sections, the
 *  playhead) and the mixer (the scene's name, sixteen labelled channels'
 *  meters over their faders and dB scale, an EQ curve, the stereo master). */
function paScreenTexture(kind: "daw" | "meters") {
  return canvasTexture(512, 320, (ctx, w, h) => {
    const r = seeded(kind === "daw" ? 401 : 409);
    ctx.fillStyle = "#14161b";
    ctx.fillRect(0, 0, w, h);
    const text = (t: string, x: number, y: number, size: number, color: string, weight = 600, align: CanvasTextAlign = "left") => {
      ctx.fillStyle = color;
      ctx.font = `${weight} ${size}px ${FONT}`;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillText(t, x, y);
    };
    // The window's title bar, the same on both.
    ctx.fillStyle = "#23262d";
    ctx.fillRect(0, 0, w, 20);
    for (const [k, c] of ["#ff5f57", "#febc2e", "#28c840"].entries()) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(10 + k * 13, 10, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (kind === "daw") {
      text("SEILTER_LIVE_1224.session — Rec", w / 2, 10, 10, "#aab0bc", 600, "center");
      // Transport: rewind, play, record; the time, the tempo, the bar.
      ctx.fillStyle = "#1b1e24";
      ctx.fillRect(0, 20, w, 30);
      ctx.fillStyle = "#c9ccd2";
      ctx.beginPath();
      ctx.moveTo(18, 35);
      ctx.lineTo(28, 29);
      ctx.lineTo(28, 41);
      ctx.fill();
      ctx.fillStyle = "#4fd86a";
      ctx.beginPath();
      ctx.moveTo(40, 28);
      ctx.lineTo(52, 35);
      ctx.lineTo(40, 42);
      ctx.fill();
      ctx.fillStyle = "#ff4a3d";
      ctx.beginPath();
      ctx.arc(68, 35, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0d0f12";
      ctx.fillRect(88, 24, 120, 22);
      text("00:12:34.5", 148, 35, 15, "#7cf0ff", 700, "center");
      text("BPM 128", 230, 35, 12, "#d8dde2", 700);
      text("4/4", 292, 35, 12, "#d8dde2", 600);
      text("Bar 33 · Chorus 2", 325, 35, 11, "#ffc23a", 600);
      // The ruler: the song's sections.
      const left = 96;
      ctx.fillStyle = "#2a2e36";
      ctx.fillRect(0, 50, w, 16);
      const sections = [["Intro", "#6a7080"], ["Verse", "#38c6ff"], ["Chorus", "#ff8ad8"], ["Verse 2", "#38c6ff"], ["Chorus 2", "#ff8ad8"], ["Solo", "#ffc23a"]];
      sections.forEach(([name, c], k) => {
        const x = left + k * 70;
        ctx.fillStyle = c;
        ctx.fillRect(x, 52, 66, 12);
        text(name, x + 4, 58, 9, "#0d0f12", 700);
      });
      // The tracks.
      const tracks = [["Kick", "#4fd86a"], ["Snare", "#4fd86a"], ["OH L/R", "#4fd86a"], ["Bass DI", "#38c6ff"], ["Gtr Akane", "#ffc23a"], ["Gtr Michi", "#ffc23a"], ["Keys", "#b46cff"], ["Vox", "#ff8ad8"], ["Crowd", "#8a909c"]];
      const rowH = (h - 72) / tracks.length;
      tracks.forEach(([name, c], t) => {
        const y = 70 + t * rowH;
        ctx.fillStyle = t % 2 ? "#1a1d23" : "#1e2229";
        ctx.fillRect(0, y, w, rowH - 1);
        ctx.fillStyle = "#262a31";
        ctx.fillRect(0, y, left - 4, rowH - 1);
        ctx.fillStyle = c;
        ctx.fillRect(3, y + 3, 3, rowH - 7);
        text(name, 10, y + rowH / 2 - 4, 10, "#e6e8ec", 600);
        for (const [k, l] of ["M", "S", "R"].entries()) {
          ctx.fillStyle = k === 2 && t > 6 ? "#ff4a3d" : k === 0 && t === 8 ? "#ffc23a" : "#3a3f48";
          ctx.fillRect(10 + k * 16, y + rowH / 2 + 2, 13, 9);
          text(l, 16.5 + k * 16, y + rowH / 2 + 7, 7, "#e6e8ec", 700, "center");
        }
        let x = left;
        while (x < w - 6) {
          const len = 30 + r() * 90;
          ctx.fillStyle = c + "40";
          ctx.fillRect(x, y + 2, Math.min(len, w - 6 - x), rowH - 5);
          ctx.fillStyle = c;
          const mid = y + (rowH - 1) / 2;
          for (let k = 0; k < Math.min(len, w - 6 - x); k += 1.5) {
            const a = (0.2 + r() * 0.8) * (rowH / 2 - 4) * (t < 2 ? (k % 12 < 3 ? 1 : 0.25) : 1);
            ctx.fillRect(x + k, mid - a, 1, a * 2);
          }
          x += len + 4 + r() * 14;
        }
      });
      // The playhead.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(left + 4 * 70 + 18, 50, 2, h - 50);
    } else {
      text("FOH · SEILTER · Scene 07  星束バンド", w / 2, 10, 10, "#aab0bc", 600, "center");
      const names = ["KICK", "SN T", "SN B", "HH", "TOM1", "TOM2", "FTOM", "OH", "BASS", "GTR1", "GTR2", "KEYS", "VOX1", "VOX2", "SPDIF", "FX"];
      const colors = ["#4fd86a", "#4fd86a", "#4fd86a", "#4fd86a", "#4fd86a", "#4fd86a", "#4fd86a", "#4fd86a", "#38c6ff", "#ffc23a", "#ffc23a", "#b46cff", "#ff8ad8", "#ff8ad8", "#8a909c", "#7cf0ff"];
      const cw = 24;
      for (let c = 0; c < 16; c++) {
        const x = 8 + c * cw;
        // Its name strip, its colour.
        ctx.fillStyle = colors[c];
        ctx.fillRect(x, 26, cw - 3, 3);
        text(names[c], x + (cw - 3) / 2, 37, 8, "#e6e8ec", 700, "center");
        // The meter.
        const level = 0.25 + r() * 0.7;
        for (let k = 0; k < 24; k++) {
          const lit = k / 24 < level;
          ctx.fillStyle = k > 20 ? (lit ? "#ff5a4a" : "#3a1a18") : k > 15 ? (lit ? "#ffc23a" : "#3a3218") : lit ? "#4fd86a" : "#183a20";
          ctx.fillRect(x + 2, 166 - k * 5, cw - 13, 3.6);
        }
        // The fader, its scale, its value.
        ctx.fillStyle = "#3a3e46";
        ctx.fillRect(x + 8, 180, 3, 100);
        for (let k = 0; k <= 5; k++) {
          ctx.fillStyle = "#555b66";
          ctx.fillRect(x + 4, 180 + k * 20, 11, 1);
        }
        const fy = 190 + r() * 70;
        ctx.fillStyle = "#d8dde2";
        ctx.fillRect(x + 2, fy, cw - 9, 9);
        ctx.fillStyle = "#14161b";
        ctx.fillRect(x + 2, fy + 4, cw - 9, 1);
        text((-(fy - 190) / 7).toFixed(1), x + (cw - 3) / 2, 292, 7, "#aab0bc", 600, "center");
        ctx.fillStyle = c === 12 ? "#ff4a3d" : "#2a2e36";
        ctx.fillRect(x + 2, 300, cw - 9, 12);
        text(c === 12 ? "ON" : "MUTE", x + (cw - 3) / 2, 306, 6, "#e6e8ec", 700, "center");
      }
      // The scale's numbers down the side of the meters.
      for (const [k, dB] of [[0, "-60"], [8, "-30"], [16, "-12"], [21, "-3"], [23, "0"]] as [number, string][]) text(dB, 398, 168 - k * 5, 7, "#8a909c", 600);
      // The EQ on the vocal: a curve over a grid.
      ctx.fillStyle = "#0d0f12";
      ctx.fillRect(408, 26, 98, 92);
      ctx.strokeStyle = "#262a31";
      for (let k = 1; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(408, 26 + k * 23);
        ctx.lineTo(506, 26 + k * 23);
        ctx.stroke();
      }
      ctx.strokeStyle = "#ff8ad8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k <= 98; k++) {
        const v = 72 - 18 * Math.exp(-(((k - 22) / 9) ** 2)) + 14 * Math.exp(-(((k - 62) / 12) ** 2)) - 10 * Math.exp(-(((k - 88) / 8) ** 2));
        if (k === 0) ctx.moveTo(408 + k, v);
        else ctx.lineTo(408 + k, v);
      }
      ctx.stroke();
      ctx.lineWidth = 1;
      text("VOX1 · EQ", 412, 32, 8, "#e6e8ec", 700);
      // The stereo master.
      text("MASTER", 457, 132, 9, "#e6e8ec", 700, "center");
      for (const [k, level] of [0.78, 0.74].entries()) {
        for (let n = 0; n < 30; n++) {
          const lit = n / 30 < level;
          ctx.fillStyle = n > 26 ? (lit ? "#ff5a4a" : "#3a1a18") : n > 20 ? (lit ? "#ffc23a" : "#3a3218") : lit ? "#4fd86a" : "#183a20";
          ctx.fillRect(438 + k * 22, 300 - n * 5.2, 16, 4);
        }
      }
    }
  });
}

/** The studio's walls: padded panels in grey-blue cloth, their seams, a
 *  few darker where hands have pushed off them. */
export function acousticTexture() {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const r = seeded(211);
      ctx.fillStyle = "#16181b";
      ctx.fillRect(0, 0, w, h);
      for (const [x, y] of [
        [0, 0],
        [128, 0],
        [0, 128],
        [128, 128],
      ]) {
        const v = (r() - 0.5) * 10;
        ctx.fillStyle = `rgb(${66 + v},${74 + v},${86 + v})`;
        ctx.fillRect(x + 4, y + 4, 120, 120);
        // The cloth's weave.
        for (let i = 0; i < 420; i++) {
          ctx.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.08)";
          ctx.fillRect(x + 4 + r() * 118, y + 4 + r() * 118, 2, 1);
        }
        const g = ctx.createLinearGradient(x, y, x, y + 128);
        g.addColorStop(0, "rgba(255,255,255,0.06)");
        g.addColorStop(1, "rgba(0,0,0,0.12)");
        ctx.fillStyle = g;
        ctx.fillRect(x + 4, y + 4, 120, 120);
      }
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = `rgba(20,18,16,${0.08 + r() * 0.1})`;
        ctx.beginPath();
        ctx.ellipse(r() * w, r() * h, 8 + r() * 14, 6 + r() * 10, r(), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [1, 1]
  );
}

/** The studio's carpet: dark, short-piled, a few worn paths and taped marks. */
export function carpetTexture() {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const r = seeded(223);
      ctx.fillStyle = "#2a2c33";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) {
        const v = r() < 0.5 ? 255 : 0;
        ctx.fillStyle = `rgba(${v},${v},${v},${0.03 + r() * 0.05})`;
        ctx.fillRect(r() * w, r() * h, 1, 1 + r() * 2);
      }
      ctx.fillStyle = "rgba(220,210,180,0.5)";
      for (let i = 0; i < 4; i++) ctx.fillRect(r() * w, r() * h, 18, 5);
    },
    [1, 1]
  );
}

/** Over the studio's door: 練習中, practice on, lit while the door is shut. */
export function studioSignTexture() {
  return canvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = "#1a0d0d";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ff3b30";
    ctx.textAlign = "center";
    ctx.shadowColor = "#ff3b30";
    ctx.shadowBlur = 14;
    ctx.font = `900 42px ${FONT}`;
    ctx.fillText("練習中", w / 2, 46);
    ctx.font = `800 17px ${FONT}`;
    ctx.fillText("STUDIO · IN PRACTICE", w / 2, 80, w - 16);
  });
}

/** By the door from the stage: 楽屋, backstage, staff only. */
function backstageSignTexture() {
  return canvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = "#e6e0d2";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1d1d1d";
    ctx.textAlign = "center";
    ctx.font = `900 40px ${FONT}`;
    ctx.fillText("楽屋", w / 2, 44);
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText("BACKSTAGE · STAFF ONLY", w / 2, 78, w - 16);
  });
}

/** The labels over the switches, each over its own, in their order along the wall. */
function switchLabelsTexture() {
  return canvasTexture(768, 64, (ctx, w, h) => {
    ctx.fillStyle = "#1d1f22";
    ctx.fillRect(0, 0, w, h);
    const each = w / LIGHT_GROUPS.length;
    ctx.textAlign = "center";
    LIGHT_GROUPS.forEach((g, i) => {
      ctx.fillStyle = "#e8e4da";
      ctx.font = `800 20px ${FONT}`;
      ctx.fillText(g.ja, each * (i + 0.5), 26, each - 8);
      ctx.fillStyle = "rgba(232,228,218,0.7)";
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText(g.en, each * (i + 0.5), 48, each - 8);
    });
  });
}

/** A mango box's side: kraft card, a ripe mango, the farm's name. */
function mangoSideTexture() {
  return canvasTexture(256, 384, (ctx, w, h) => {
    ctx.fillStyle = "#c49a64";
    ctx.fillRect(0, 0, w, h);
    const r = seeded(61);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(90,60,30,${0.05 + r() * 0.08})`;
      ctx.fillRect(r() * w, r() * h, 1 + r() * 3, 1);
    }
    const g = ctx.createRadialGradient(80, 150, 8, 96, 168, 66);
    g.addColorStop(0, "#ffd34d");
    g.addColorStop(0.6, "#f4902c");
    g.addColorStop(1, "#d8432f");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(96, 170, 54, 66, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4c8a4a";
    ctx.beginPath();
    ctx.ellipse(130, 106, 28, 10, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2b3d2a";
    ctx.textAlign = "center";
    ctx.font = `900 46px ${FONT}`;
    ctx.fillText("MANGO", w / 2, 290, w - 20);
    ctx.font = `800 28px ${FONT}`;
    ctx.fillText("完熟", w / 2, 326);
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText("SEISHORE FARM", w / 2, 354, w - 20);
    ctx.fillStyle = "#b8442f";
    ctx.fillRect(0, h - 16, w, 7);
  });
}

/** The stage's colour over time: the truss's lamps chase slowly round the
 *  colour wheel, each a step on from the last. The beams, the wash on the
 *  curtain, the haze, and the stage's two real lights all follow it. */
const stageHue = (t: number, i: number) => (((t * 0.03 + i * 0.17) % 1) + 1) % 1;

/** A soft round glow, for the colour washed on the curtain. */
function washTexture() {
  return canvasTexture(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.45, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}

/** The truss's beams: soft coloured cones from the lamps back onto the
 *  stage, slowly changing colour and panning a little, as moving heads drift
 *  between songs; their colour washed on the curtain behind the band, and lit
 *  for real on the stage by two of the room's pooled lights. All off with
 *  the stage's switch. */
function Beams({ on }: { on: boolean }) {
  const cones = useRef<(THREE.Mesh | null)[]>([]);
  const materials = useMemo(() => TRUSS_Z.map(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), []);
  const geometry = useMemo(() => {
    const g = new THREE.ConeGeometry(0.45, 2.3, 20, 1, true);
    // Its tip at the lamp, opening downward.
    g.translate(0, -1.15, 0);
    return g;
  }, []);
  const wash = useMemo(() => {
    const map = washTexture();
    const mat = () => new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    return { map, left: mat(), right: mat() };
  }, []);
  const left = useRef(new THREE.Color("#ff4fa3"));
  const right = useRef(new THREE.Color("#4fd8ff"));
  useEffect(
    () => () => {
      geometry.dispose();
      materials.forEach((m) => m.dispose());
      wash.map.dispose();
      wash.left.dispose();
      wash.right.dispose();
    },
    [geometry, materials, wash]
  );
  useFrame(({ clock }) => {
    if (!on) return;
    const t = clock.elapsedTime;
    materials.forEach((m, i) => m.color.setHSL(stageHue(t, i), 0.85, 0.55));
    cones.current.forEach((cone, i) => {
      if (!cone) return;
      cone.rotation.z = -(0.5 - (i % 2) * 0.12) + Math.sin(t * 0.35 + i * 1.3) * 0.09;
      cone.rotation.x = Math.sin(t * 0.27 + i * 2.1) * 0.12;
    });
    wash.left.color.setHSL(stageHue(t, 0.5), 0.8, 0.5);
    wash.right.color.setHSL(stageHue(t, 3), 0.8, 0.5);
    left.current.setHSL(stageHue(t, 0.5), 0.85, 0.6);
    right.current.setHSL(stageHue(t, 3), 0.85, 0.6);
  });
  const curtainX = HALL.x0 + WALL + 0.03;
  return (
    <group visible={on}>
      {TRUSS_Z.map((z, i) => (
        <mesh key={z} ref={(m) => (cones.current[i] = m)} geometry={geometry} material={materials[i]} position={[TRUSS_X - 0.03, TRUSS_Y - 0.3, z]} rotation={[0, 0, -(0.5 - (i % 2) * 0.12)]} raycast={noRaycast} userData={{ navIgnore: true }} />
      ))}
      <mesh position={[curtainX, STAGE_Y + 1.25, 85.3]} rotation={[0, Math.PI / 2, 0]} material={wash.left} raycast={noRaycast} userData={{ navIgnore: true }}>
        <planeGeometry args={[2.8, 2.6]} />
      </mesh>
      <mesh position={[curtainX, STAGE_Y + 1.25, 87.8]} rotation={[0, Math.PI / 2, 0]} material={wash.right} raycast={noRaycast} userData={{ navIgnore: true }}>
        <planeGeometry args={[2.8, 2.6]} />
      </mesh>
      <PooledLight position={[TRUSS_X - 0.9, CEILING_Y - 0.6, 85.2]} color="#ff4fa3" colorRef={left} intensity={on ? 3.5 : 0} distance={6} />
      <PooledLight position={[TRUSS_X - 0.9, CEILING_Y - 0.6, 88.0]} color="#4fd8ff" colorRef={right} intensity={on ? 3.5 : 0} distance={6} />
    </group>
  );
}

/** A soft round dot, for the mirror ball's specks and the haze. */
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

/** The mirror ball, turning slowly, and the specks of light it throws:
 *  each a ray from the ball, turned with it, landing wherever it meets the
 *  hall (a wall, the floor, the ceiling; through the opening to the bar, on
 *  its back wall), so they sweep round as the ball turns, twinkling as its
 *  mirrors catch. With the stage's lights. */
function MirrorBall({ map, on }: { map: THREE.Texture; on: boolean }) {
  const ball = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const r = seeded(17);
    const dir: number[] = [];
    const phase: number[] = [];
    for (let i = 0; i < 260; i++) {
      // Even over the sphere; never exactly along an axis (the shader divides by each part).
      const y = r() * 2 - 1;
      const a = r() * Math.PI * 2;
      const ring = Math.sqrt(1 - y * y);
      dir.push(Math.cos(a) * ring + 1e-4, y + 1e-4, Math.sin(a) * ring + 1e-4);
      phase.push(r() * Math.PI * 2);
    }
    const g = new THREE.BufferGeometry();
    // Where each lands is the shader's work; `position` only sets the count.
    g.setAttribute("position", new THREE.Float32BufferAttribute(dir, 3));
    g.setAttribute("dir", new THREE.Float32BufferAttribute(dir, 3));
    g.setAttribute("phase", new THREE.Float32BufferAttribute(phase, 1));
    return g;
  }, []);
  const speck = useMemo(speckTexture, []);
  const uniforms = useMemo(
    () => ({
      time: { value: 0 },
      spin: { value: 0 },
      center: { value: new THREE.Vector3(...MIRROR_BALL) },
      boxMin: { value: new THREE.Vector3(HALL.x0 + WALL + 0.02, FLOOR_Y + 0.015, HALL_Z0 + 0.02) },
      boxMax: { value: new THREE.Vector3(HALL.x1 - WALL - 0.02, CEILING_Y - 0.015, HALL.z1 - WALL - 0.03) },
      // East of the second stair's foot the hall opens to the bar: there a
      // speck goes on to the bar's back wall.
      opening: { value: new THREE.Vector3(STAIR2.footX, HALL_Z0 + 0.03, PARTITION.z1 + 0.5) },
    }),
    []
  );
  const materials = useMemo(() => {
    const specks = new THREE.PointsMaterial({ size: 0.085, map: speck, color: "#fff4e0", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    specks.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "attribute vec3 dir;\nattribute float phase;\nuniform float time;\nuniform float spin;\nuniform vec3 center;\nuniform vec3 boxMin;\nuniform vec3 boxMax;\nuniform vec3 opening;\nvarying float vTwinkle;\nvoid main() {")
        .replace(
          "#include <begin_vertex>",
          [
            "float cs = cos(spin);",
            "float sn = sin(spin);",
            "vec3 d = vec3(cs * dir.x + sn * dir.z, dir.y, -sn * dir.x + cs * dir.z);",
            "vec3 far3 = max((boxMin - center) / d, (boxMax - center) / d);",
            "vec3 transformed = center + d * min(min(far3.x, far3.y), far3.z);",
            "if (transformed.z < opening.y && transformed.x > opening.x) transformed = center + d * ((opening.z - center.z) / d.z);",
            "transformed -= d * 0.02;",
            "vTwinkle = 0.45 + 0.55 * max(0.0, sin(time * 1.1 + phase * 3.0));",
          ].join("\n")
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "varying float vTwinkle;\nvoid main() {")
        .replace("#include <premultiplied_alpha_fragment>", "gl_FragColor.a *= vTwinkle;\n#include <premultiplied_alpha_fragment>");
    };
    specks.customProgramCacheKey = () => "seilter-mirror-specks";
    return { ball: new THREE.MeshBasicMaterial({ map, toneMapped: false }), specks };
  }, [map, speck, uniforms]);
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
    uniforms.time.value += step;
    uniforms.spin.value += step * 0.35;
    if (ball.current) ball.current.rotation.y = uniforms.spin.value;
  });
  return (
    <>
      <mesh ref={ball} position={MIRROR_BALL} material={materials.ball} raycast={noRaycast} userData={{ navIgnore: true }}>
        <sphereGeometry args={[0.2, 16, 12]} />
      </mesh>
      <points visible={on} geometry={geometry} material={materials.specks} raycast={noRaycast} frustumCulled={false} userData={{ navIgnore: true }} />
    </>
  );
}

/** Dust in the stage light: motes rising slowly and swirling over the stage,
 *  bright where they cross the beams (tinted the stage's colour), all but
 *  invisible elsewhere. With the stage's lights. */
function Haze({ on }: { on: boolean }) {
  const box = useMemo(() => ({ x0: STAGE.x0 + 0.2, x1: STAGE.x1 + 0.5, y0: FLOOR_Y + 0.3, y1: CEILING_Y - 0.35, z0: STAGE.z0 + 0.2, z1: STAGE.z1 - 0.2 }), []);
  const geometry = useMemo(() => {
    const r = seeded(71);
    const position: number[] = [];
    const phase: number[] = [];
    for (let i = 0; i < 220; i++) {
      position.push(box.x0 + r() * (box.x1 - box.x0), box.y0 + r() * (box.y1 - box.y0), box.z0 + r() * (box.z1 - box.z0));
      phase.push(r() * 40);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("phase", new THREE.Float32BufferAttribute(phase, 1));
    return g;
  }, [box]);
  const speck = useMemo(speckTexture, []);
  const uniforms = useMemo(() => ({ time: { value: 0 }, bottom: { value: box.y0 }, top: { value: box.y1 }, beamX: { value: TRUSS_X - 0.8 } }), [box]);
  const material = useMemo(() => {
    const m = new THREE.PointsMaterial({ size: 0.035, map: speck, color: "#fff2dc", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "attribute float phase;\nuniform float time;\nuniform float bottom;\nuniform float top;\nuniform float beamX;\nvarying float vHaze;\nvoid main() {")
        .replace(
          "#include <begin_vertex>",
          [
            "vec3 transformed = position;",
            "float span = top - bottom;",
            "transformed.y = bottom + mod(position.y - bottom + time * (0.025 + 0.03 * fract(phase * 0.37)), span);",
            "transformed.x += sin(time * 0.21 + phase) * 0.22;",
            "transformed.z += cos(time * 0.17 + phase * 1.7) * 0.18;",
            "float beam = smoothstep(1.5, 0.2, abs(transformed.x - beamX));",
            "float ends = smoothstep(0.0, 0.5, transformed.y - bottom) * smoothstep(0.0, 0.5, top - transformed.y);",
            "vHaze = (0.1 + 0.9 * beam) * ends * (0.6 + 0.4 * sin(time * 0.9 + phase * 5.0));",
          ].join("\n")
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "varying float vHaze;\nvoid main() {")
        .replace("#include <premultiplied_alpha_fragment>", "gl_FragColor.a *= vHaze;\n#include <premultiplied_alpha_fragment>");
    };
    m.customProgramCacheKey = () => "seilter-haze";
    return m;
  }, [speck, uniforms]);
  useEffect(
    () => () => {
      geometry.dispose();
      speck.dispose();
      material.dispose();
    },
    [geometry, speck, material]
  );
  useFrame(({ clock }, delta) => {
    uniforms.time.value += Math.min(delta, 0.1);
    material.color.setHSL(stageHue(clock.elapsedTime, 1.5), 0.45, 0.8);
  });
  return <points visible={on} geometry={geometry} material={material} raycast={noRaycast} frustumCulled={false} userData={{ navIgnore: true }} />;
}

/** The box, upside down in the stage's corner: tall, its sides printed, the
 *  bottom (now on top) taped shut. Nobody inside. Probably. */
/**
 * Bulbs round a sign, just inside its edge (`hex`, its corners across and
 * up from its middle as you face it): every other one lit in turn, so the
 * light chases round, the old marquee way; now and then all at once. Dark
 * when its lights are off. The sign stands at `at`, its face turned by
 * `rotY` (0 faces +z), the bulbs `out` in front of its middle.
 */
function SignBulbs({ on, hex, at, rotY, out, inset = 0.06, step = 0.085 }: { on: boolean; hex: [number, number][]; at: Vec3; rotY: number; out: number; inset?: number; step?: number }) {
  const { geometries, materials } = useMemo(() => {
    const sets = [new Builder(), new Builder()];
    // The ring, a little inside the edge: each corner pulled toward the middle.
    const ring = hex.map(([u, v]): [number, number] => {
      const d = Math.hypot(u, v);
      return [u - (u / d) * inset * (Math.abs(u) / d + 0.4), v - Math.sign(v) * inset];
    });
    let n = 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const steps = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        const g = new THREE.SphereGeometry(0.019, 6, 4);
        g.translate(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, out);
        g.deleteAttribute("uv");
        sets[n++ % 2].raw(g, "#ffffff");
      }
    });
    const bulb = () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    return { geometries: sets.map((b) => b.build()), materials: [bulb(), bulb()] };
  }, [hex, out, inset, step]);
  useEffect(
    () => () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
    [geometries, materials]
  );
  const LIT = new THREE.Color("#fff0c4");
  const DIM = new THREE.Color("#4a3a22");
  const OFF = new THREE.Color("#1c1a18");
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // Chase for a while, then flash all together twice, then chase again.
    const cycle = t % 9;
    const flashing = cycle > 7;
    const phase = Math.floor(t * 3) % 2;
    materials.forEach((m, i) => m.color.copy(!on ? OFF : flashing ? (Math.floor(t * 4) % 2 ? LIT : DIM) : i === phase ? LIT : DIM));
  });
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      {geometries.map((g, i) => (
        <mesh key={i} geometry={g} material={materials[i]} raycast={noRaycast} />
      ))}
    </group>
  );
}

/** The name over the stage: a slanted hexagon like the one over the door, bigger. */
const STAGE_SIGN_HEX: [number, number][] = (() => {
  const [a, b, c, k] = [1.45, 0.46, 0.26, 0.12];
  return [
    [-a, 0],
    [-a + c + k, b],
    [a - c + k, b],
    [a, 0],
    [a - c - k, -b],
    [-a + c - k, -b],
  ];
})();
/** The sign down the building's corner: a tall hexagon. */
const VERTICAL_SIGN_HEX: [number, number][] = [
  [0, 1.6],
  [0.31, 1.44],
  [0.31, -1.44],
  [0, -1.6],
  [-0.31, -1.44],
  [-0.31, 1.44],
];

/**
 * The dressing room's mirror: the base world's kind (MirrorGlass), the
 * people in it drawn live over a still of the room, so it costs a handful
 * of draws, not the room again. Only from backstage.
 */
const inBackstage = (eye: THREE.Vector3) => eye.x < BACKSTAGE.x1 && eye.z > BACKSTAGE.z0 - 0.3 && eye.y > STAGE_Y && eye.y < CEILING_Y + 0.5;
function DressingMirror({ at, width, height }: { at: Vec3; width: number; height: number }) {
  return (
    <group position={at} rotation={[0, Math.PI / 2, 0]}>
      <MirrorGlass width={width} height={height} active={inBackstage} reach={4.5} far={9} />
    </group>
  );
}

/** Over the staff room's door: an enamel plate, STAFF ONLY, 関係者以外立入禁止. */
function staffSignTexture() {
  return canvasTexture(320, 120, (ctx, w, h) => {
    ctx.fillStyle = "#f1ece0";
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 14);
    ctx.fill();
    ctx.strokeStyle = "#2b2725";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 10, w - 20, h - 20, 10);
    ctx.stroke();
    ctx.fillStyle = "#b8442f";
    ctx.fillRect(10, 74, w - 20, 34);
    ctx.textAlign = "center";
    ctx.fillStyle = "#2b2725";
    ctx.font = `900 44px ${FONT}`;
    ctx.fillText("STAFF ONLY", w / 2, 60);
    ctx.fillStyle = "#f1ece0";
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText("関係者以外立入禁止", w / 2, 99);
  });
}

let glowTexture: THREE.CanvasTexture | null = null;
/** A soft round of light, for glows laid on the ground and the wall. */
export function softGlow() {
  if (glowTexture) return glowTexture;
  glowTexture = canvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,0.85)");
    g.addColorStop(0.5, "rgba(255,255,255,0.3)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return glowTexture;
}

/**
 * The street front by night, the light that falls from it: the sign's warm
 * halo on the wall round it; on the pavement, light out of the doorway and
 * over the stairwell's railing (its lamps are always on) and from the shop's
 * window. Soft, added glows: they cost no lights.
 */
function FacadeGlow() {
  const z0 = HALL.z0;
  const OP = STREET_OPENING;
  const W = SHOP_WINDOW;
  const parts = useMemo(() => {
    const make = (color: string) =>
      new THREE.MeshBasicMaterial({ map: softGlow(), color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    return {
      stair: make("#ffd9a8"),
      shop: make("#fff1d8"),
      plane: new THREE.PlaneGeometry(1, 1),
    };
  }, []);
  useEffect(
    () => () => {
      parts.plane.dispose();
      parts.stair.dispose();
      parts.shop.dispose();
    },
    [parts]
  );
  useFrame(() => {
    const night = lampNeed();
    parts.stair.opacity = 0.32 * night;
    parts.shop.opacity = 0.3 * night;
  });
  const flat: Vec3 = [-Math.PI / 2, 0, 0];
  const lift = G + 0.05;
  return (
    <group userData={{ navIgnore: true }}>
      <mesh geometry={parts.plane} material={parts.stair} position={[DOOR_MID, lift, z0 - 0.75]} rotation={flat} scale={[2.0, 1.5, 1]} raycast={noRaycast} />
      <mesh geometry={parts.plane} material={parts.stair} position={[(OP.x0 + OP.x1) / 2, lift, FLOWERBED.z0 - 0.5]} rotation={flat} scale={[OP.x1 - OP.x0 + 0.6, 1.1, 1]} raycast={noRaycast} />
      <mesh geometry={parts.plane} material={parts.shop} position={[(W.x0 + W.x1) / 2, lift, z0 - 1.1]} rotation={flat} scale={[W.x1 - W.x0 + 0.8, 1.5, 1]} raycast={noRaycast} />
    </group>
  );
}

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
    <group position={[MANGO_BOX.x, STAGE_Y + MANGO_BOX.h / 2, MANGO_BOX.z]} rotation={[0, Math.PI / 2 + 0.12, 0]}>
      <mesh geometry={parts.geometry} material={materials} castShadow receiveShadow raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={parts.tapeGeometry} material={parts.tape} position={[0, MANGO_BOX.h / 2 + 0.003, 0]} raycast={noRaycast} userData={{ navIgnore: true }} />
    </group>
  );
}

/** The staff room's clock's middle, on its north wall: its hands' pivot, just off its face. */
const STAFF_CLOCK: Vec3 = [-61.0, FLOOR_Y + 2.3, STAFF_ROOM.z1 - 0.048];

/**
 * A clock that costs next to nothing: its case, face and marks are part of
 * the room's one mesh; here only its two hands, one material, turned when
 * the minute changes (no second hand to move every frame).
 */
function CheapClock({ at }: { at: Vec3 }) {
  const hour = useRef<THREE.Mesh>(null);
  const minute = useRef<THREE.Mesh>(null);
  const parts = useMemo(() => {
    const hand = (w: number, l: number) => new THREE.PlaneGeometry(w, l).translate(0, l / 2 - 0.015, 0);
    return { hour: hand(0.014, 0.075), minute: hand(0.009, 0.11), ink: new THREE.MeshBasicMaterial({ color: "#1d1d1f" }) };
  }, []);
  useEffect(
    () => () => {
      parts.hour.dispose();
      parts.minute.dispose();
      parts.ink.dispose();
    },
    [parts]
  );
  const shown = useRef(-1);
  useFrame(() => {
    const now = new Date();
    const m = now.getHours() * 60 + now.getMinutes();
    if (m === shown.current) return;
    shown.current = m;
    if (hour.current) hour.current.rotation.z = -((m / 60) % 12 / 12) * Math.PI * 2;
    if (minute.current) minute.current.rotation.z = -((m % 60) / 60) * Math.PI * 2;
  });
  return (
    <group position={at} rotation={[0, Math.PI, 0]}>
      <mesh ref={hour} geometry={parts.hour} material={parts.ink} position={[0, 0, 0.001]} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh ref={minute} geometry={parts.minute} material={parts.ink} position={[0, 0, 0.003]} raycast={noRaycast} userData={{ navIgnore: true }} />
    </group>
  );
}

/**
 * A round clock on a wall, keeping the time where you are: the hall's big
 * one over the bench by default; `at`, `r` and `rim` for another (the staff
 * room's small plastic one).
 */
function StageClock({ face, at = CLOCK, r = CLOCK_R, rim = "#1a1a1c", rotY = Math.PI }: { face: THREE.Material; at?: Vec3; r?: number; rim?: string; rotY?: number }) {
  const hour = useRef<THREE.Mesh>(null);
  const minute = useRef<THREE.Mesh>(null);
  const second = useRef<THREE.Mesh>(null);
  const hands = useMemo(() => {
    const hand = (w: number, l: number) => new THREE.PlaneGeometry(w, l).translate(0, l / 2 - 0.05, 0);
    const k = r / CLOCK_R;
    const hand2 = (w: number, l: number) => new THREE.PlaneGeometry(w * Math.max(k, 0.45), l).translate(0, l / 2 - 0.05 * k, 0);
    return { hour: hand2(0.045, r * 0.55), minute: hand2(0.03, r * 0.82), second: hand2(0.012, r * 0.88) };
  }, [r]);
  const ink = useMemo(() => ({ black: new THREE.MeshBasicMaterial({ color: "#151517" }), red: new THREE.MeshBasicMaterial({ color: "#c8302b" }), rim: new THREE.MeshLambertMaterial({ color: rim }) }), [rim]);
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
    <group position={at} rotation={[0, rotY, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.02]} material={ink.rim} raycast={noRaycast} userData={{ navIgnore: true }}>
        <cylinderGeometry args={[r + 0.04 * (r / CLOCK_R + 0.3), r + 0.04 * (r / CLOCK_R + 0.3), 0.07, 40]} />
      </mesh>
      <mesh position={[0, 0, 0.017]} material={face} raycast={noRaycast} userData={{ navIgnore: true }}>
        <circleGeometry args={[r, 40]} />
      </mesh>
      <mesh ref={hour} geometry={hands.hour} material={ink.black} position={[0, 0, 0.022]} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh ref={minute} geometry={hands.minute} material={ink.black} position={[0, 0, 0.026]} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh ref={second} geometry={hands.second} material={ink.red} position={[0, 0, 0.03]} raycast={noRaycast} userData={{ navIgnore: true }} />
    </group>
  );
}

/**
 * The hall's heavy soundproof door: its leaf, hinged at the west jamb,
 * swinging between shut (across the doorway) and open (along the landing's
 * west side), with its rubber seal, two big lever latches, and hinges. Click
 * the doorway to open or shut it, for everyone. Shut, it blocks the way and
 * the camera, and the hall becomes a room of its own for sound.
 */
/**
 * A heavy soundproof door, hinged at one jamb (hinge: the jamb's foot, in
 * the wall's middle), the leaf along +x from it turned by `turn` when shut,
 * swinging `swing`-wise open just past square, eased as the main world's
 * garden doors are; its levers dip when it's worked. Click or tap the
 * leaf, or the doorway; no label, no glow: a door. `stickers` (a seed)
 * gives its faces their own band stickers and a poster, so no two doors
 * look alike.
 */
export function SoundDoor({ hinge, width, height, shut, onToggle, turn = 0, swing = -1, stickers }: { hinge: Vec3; width: number; height: number; shut: boolean; onToggle: () => void; turn?: number; swing?: 1 | -1; stickers?: number }) {
  const leaf = useRef<THREE.Group>(null);
  const levers = useRef<(THREE.Mesh | null)[]>([]);
  const worked = useRef(-10);
  const parts = useMemo(() => {
    const b = new Builder();
    b.box([width - 0.02, height - 0.04, 0.07], [width / 2, height / 2, 0], "#4b5058");
    b.box([width - 0.01, height - 0.03, 0.012], [width / 2, height / 2, 0.041], "#161618");
    for (const y of [0.25, 1.85]) b.box([0.05, 0.14, 0.09], [0.01, y, 0], "#8a8e93");
    // The latch plates, both faces; the levers are their own (they dip).
    for (const side of [-1, 1]) for (const y of [0.85, 1.45]) b.box([0.16, 0.05, 0.06], [width - 0.14, y, side * 0.06], "#9aa0a6");
    // Stickers and a poster, a door's own: on both faces, a little crooked.
    if (stickers !== undefined) {
      const r = seeded(stickers);
      const colors = ["#c8302b", "#f2c14e", "#2f6fd0", "#f2efe6", "#1d1d1d", "#57b36a", "#e993b8", "#ff8a3c"];
      for (const face of [-1, 1]) {
        const z = face > 0 ? 0.049 : -0.037;
        const n = 4 + Math.floor(r() * 5);
        for (let k = 0; k < n; k++) {
          const w = 0.06 + r() * 0.08;
          const h = w * (0.5 + r() * 0.7);
          b.box([w, h, 0.002], [0.12 + r() * (width - 0.3), 0.35 + r() * (height - 0.7), z + face * (k % 3) * 0.0015], colors[Math.floor(r() * colors.length)], [0, 0, (r() - 0.5) * 0.6]);
        }
        if (r() < 0.7) {
          const pw = 0.24 + r() * 0.06;
          b.box([pw, pw * 1.4, 0.002], [width * 0.45, 1.3 + r() * 0.2, z + face * 0.005], colors[Math.floor(r() * colors.length)], [0, 0, (r() - 0.5) * 0.08]);
          b.box([pw * 0.8, pw * 0.25, 0.002], [width * 0.45, 1.2 + r() * 0.1, z + face * 0.0065], "#f2efe6");
        }
      }
    }
    // One lever's pair (both faces), built round its own spindle, so it
    // turns where it's fixed to the door: a short boss out of the plate,
    // then the grip along the door toward the hinge.
    const lever = new Builder();
    for (const side of [-1, 1]) {
      lever.cylinder(0.022, 0.022, 0.05, [0, 0, side * 0.075], "#b9bdc2", [Math.PI / 2, 0, 0], 12);
      lever.bar([0, 0, side * 0.095], [-0.2, -0.012, side * 0.095], 0.016, "#c9ccd0");
    }
    return {
      geometry: b.build(),
      lever: lever.build(),
      material: paint({ lightMap: (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })(), lightMapIntensity: 0.6 }),
    };
  }, [width, height, stickers]);
  useEffect(
    () => () => {
      parts.geometry.dispose();
      parts.lever.dispose();
      parts.material.lightMap?.dispose();
      parts.material.dispose();
    },
    [parts]
  );
  const toggle = () => {
    worked.current = performance.now() / 1000;
    playDoorSwing();
    onToggle();
  };
  // A click or a tap on the leaf itself (tapHandlers: a finger's tap acts too).
  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;
  const leafTap = useMemo(() => tapHandlers(() => toggleRef.current()), []);
  const OPEN = Math.PI * 0.52;
  // Where the leaf starts, set once: after that the frame loop swings it
  // (a rotation prop that followed `shut` would snap it there instead).
  const [start] = useState(() => turn + (shut ? 0 : swing * OPEN));
  useFrame((_, delta) => {
    if (!leaf.current) return;
    const target = turn + (shut ? 0 : swing * OPEN);
    const amount = 1 - Math.exp(-7 * Math.min(delta, 0.05));
    leaf.current.rotation.y += (target - leaf.current.rotation.y) * amount;
    // The levers: turned down about their spindles as it's worked, back up after.
    const t = performance.now() / 1000 - worked.current;
    const dip = t < 0.5 ? 0.6 * Math.sin(Math.min(1, t / 0.5) * Math.PI) : 0;
    for (const lever of levers.current) if (lever) lever.rotation.z = dip;
  });
  const pointer = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = "pointer";
    },
    onPointerOut: () => (document.body.style.cursor = ""),
  };
  return (
    <>
      <group ref={leaf} position={hinge} rotation-y={start}>
        <mesh geometry={parts.geometry} material={parts.material} castShadow userData={{ navIgnore: true }} {...leafTap} {...pointer} />
        {[0.85, 1.45].map((y, i) => (
          <mesh key={y} ref={(m) => void (levers.current[i] = m)} geometry={parts.lever} material={parts.material} position={[width - 0.14, y, 0]} userData={{ navIgnore: true }} {...leafTap} {...pointer} />
        ))}
      </group>
      <Spot
        at={[hinge[0] + (Math.cos(turn) * width) / 2, hinge[1] + height / 2, hinge[2] - (Math.sin(turn) * width) / 2]}
        size={Math.abs(Math.sin(turn)) > 0.5 ? [1.1, height, width] : [width, height, 1.1]}
        onClick={toggle}
        plain
      />
    </>
  );
}

/**
 * Reception's half gate, beside its counter: it swings away from you as you
 * walk into it, from the stair or from behind the counter, and back shut
 * behind you. Nothing to click, nothing in your way: you push through.
 */
function ReceptionGate({ getSelfPosition }: { getSelfPosition?: () => [number, number, number] }) {
  const leaf = useRef<THREE.Group>(null);
  const way = useRef(0);
  const parts = useMemo(() => {
    const b = new Builder();
    const L = RECEPTION_GATE.z1 - RECEPTION_GATE.z0 - 0.03;
    b.box([0.04, 0.88, L], [0, 0.48, L / 2], "#232023");
    b.box([0.012, 0.7, L - 0.12], [0.026, 0.5, L / 2], "#2e2a2c");
    b.box([0.012, 0.7, L - 0.12], [-0.026, 0.5, L / 2], "#2e2a2c");
    b.box([0.08, 0.04, L + 0.02], [0, 0.94, L / 2], "#6a5240");
    // A little enamel plate on each face: 受付 / RECEPTION.
    for (const s of [-1, 1]) b.box([0.004, 0.09, 0.26], [s * 0.034, 0.72, L / 2], "#f1ece0");
    for (const s of [-1, 1]) b.box([0.004, 0.03, 0.18], [s * 0.037, 0.72, L / 2], "#8a2f39");
    return { geometry: b.build(), material: paint() };
  }, []);
  useEffect(
    () => () => {
      parts.geometry.dispose();
      parts.material.dispose();
    },
    [parts]
  );
  useFrame((_, delta) => {
    if (!leaf.current || !getSelfPosition) return;
    const [x, , z] = getSelfPosition();
    const dx = x - RECEPTION_GATE.x;
    const near = Math.abs(dx) < 0.95 && z > RECEPTION_GATE.z0 - 0.15 && z < RECEPTION_GATE.z1;
    // Which way it swings is fixed as you come to it, so it doesn't flip
    // as you pass the hinge's line: away from you.
    if (!near) way.current = 0;
    else if (way.current === 0) {
      way.current = dx > 0 ? -1 : 1;
      playDoorSwing(4);
    }
    const target = way.current * Math.PI * 0.5;
    leaf.current.rotation.y += (target - leaf.current.rotation.y) * (1 - Math.exp(-9 * Math.min(delta, 0.05)));
  });
  return (
    <group ref={leaf} position={[RECEPTION_GATE.x, LANDING_Y, RECEPTION_GATE.z0 + 0.015]}>
      <mesh geometry={parts.geometry} material={parts.material} raycast={noRaycast} userData={{ navIgnore: true }} />
    </group>
  );
}

export function LiveHouseScene({
  worldState,
  setWorldState,
  getSelfPosition,
  moves,
}: {
  worldState: Record<string, WorldStateValue>;
  setWorldState?: (key: string, value: WorldStateValue) => void;
  getSelfPosition?: () => [number, number, number];
  /** How a world instrument takes you to it (worldInstruments.ts). */
  moves?: Moves;
}) {
  const area = useRef<THREE.Group>(null);
  useDrawDistance(area, [(HALL.x0 + HALL.x1) / 2, (HALL.z0 + HALL.z1) / 2], 70);
  // The show's beams, haze and mirror ball, made ready while the world
  // loads: hidden till the stage lights come up, the world's warm-up (which
  // compiles only what's shown) left them for the show's first moment, a
  // stall long enough on a phone to drop the music's notes.
  const showEffects = useRef<THREE.Group>(null);
  const { gl, camera: viewCamera, scene: wholeScene } = useThree();
  useEffect(() => {
    const g = showEffects.current;
    if (!g) return;
    const shown: THREE.Object3D[] = [];
    g.traverse((o) => {
      if (!o.visible) {
        o.visible = true;
        shown.push(o);
      }
    });
    void compileQuietly(gl, g, viewCamera, wholeScene);
    for (const o of shown) o.visible = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const on = useMemo(() => Object.fromEntries(LIGHT_GROUPS.map((g) => [g.key, lightOn(worldState, g.key)])) as Record<LightGroup, boolean>, [worldState]);
  // During a show the house goes down and the stage comes up (SeilterBand.tsx).
  const showDown = useShowLights();
  const stageOn = on["light.seilter.stage"] || showDown;
  const houseOn = on["light.seilter.house"] && !showDown;
  const barOn = on["light.seilter.bar"];
  const paOn = on["light.seilter.pa"];
  const signsOn = on["light.seilter.signs"];
  const outsideOn = on["light.seilter.outside"];
  const shut = doorShut(worldState);
  const backShut = backstageShut(worldState);
  const practice = studioShut(worldState);
  const eastClosed = eastShut(worldState);
  const shop = useShop();
  // A show on now (asked for and not yet over): no second request till it's done.
  const lastShow = parseShow(worldState[SHOW_KEY]);
  const showLeft = () => (lastShow ? lastShow.start + showSeconds(SONGS[lastShow.song], arrangeSong(SONGS[lastShow.song])) * 1000 - Date.now() : 0);
  const playingNow = showLeft() > 0;
  // When it ends, the request panel's label comes back.
  const [, setShowOver] = useState(0);
  useEffect(() => {
    const left = showLeft();
    if (left <= 0) return;
    const timer = window.setTimeout(() => setShowOver((n) => n + 1), left + 50);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastShow?.start]);
  const sideClosed = sideShut(worldState);
  const staffClosed = staffShut(worldState);
  // The doors' say over walking, the camera, and sound.
  useEffect(() => {
    LEAF_OPEN.disabled = shut;
    LEAF_SHUT.disabled = !shut;
    BACKSTAGE_LEAF_OPEN.disabled = backShut;
    BACKSTAGE_LEAF_SHUT.disabled = !backShut;
    SIDE_LEAF_OPEN.disabled = sideClosed;
    SIDE_LEAF_SHUT.disabled = !sideClosed;
    STAFF_LEAF_OPEN.disabled = staffClosed;
    STAFF_LEAF_SHUT.disabled = !staffClosed;
    setLiveHouseDoors(shut, backShut, practice, sideClosed);
    setWorldViewWalls(liveHouseViewWalls(shut, backShut, practice, sideClosed, staffClosed, eastClosed));
  }, [shut, backShut, practice, sideClosed, staffClosed, eastClosed]);
  useEffect(() => () => setWorldViewWalls([]), []);

  const geometry = useMemo(() => {
    const hall = buildHall();
    const F = 0.0125;
    const ix0 = HALL.x0 + WALL;
    const ix1 = HALL.x1 - WALL;
    const iz1 = HALL.z1 - WALL;
    return {
      ...hall,
      flyers: tiledQuads(flyerQuads(), [2.0, 1.0]),
      scrawls: scrawlGeometry(),
      tiles: tileGeometry(),
      shell: shellGeometry(),
      posters: postersGeometry(posterQuads()),
      // The checker floor: the hall, and the bar's end at the stair's foot.
      floor: tiledQuads(
        [
          { w: ix1 - STAGE.x1, h: iz1 - HALL_Z0, at: [(STAGE.x1 + ix1) / 2, FLOOR_Y + F, (HALL_Z0 + iz1) / 2], rot: FACING.up },
          { w: ix1 - (STAIR2.x1 + 0.15), h: HALL_Z0 - PARTITION.z1, at: [(STAIR2.x1 + 0.15 + ix1) / 2, FLOOR_Y + F, (PARTITION.z1 + HALL_Z0) / 2], rot: FACING.up },
        ],
        [2.4, 2.4]
      ),
      // The building's mosaic: across its upper storey's front, and both its sides.
      mosaic: tiledQuads(
        [
          { w: HALL.x1 - HALL.x0, h: BUILDING.height - BUILDING.storey, at: [(HALL.x0 + HALL.x1) / 2, G + (BUILDING.storey + BUILDING.height) / 2, HALL.z0 - 0.006], rot: FACING.south },
          // (The east side round its upstairs door.)
          { w: EAST_DOOR[0] - HALL.z0, h: BUILDING.height, at: [HALL.x1 + 0.006, G + BUILDING.height / 2, (HALL.z0 + EAST_DOOR[0]) / 2], rot: FACING.east },
          { w: HALL.z1 - EAST_DOOR[1], h: BUILDING.height, at: [HALL.x1 + 0.006, G + BUILDING.height / 2, (EAST_DOOR[1] + HALL.z1) / 2], rot: FACING.east },
          { w: EAST_DOOR[1] - EAST_DOOR[0], h: UP_Y - G, at: [HALL.x1 + 0.006, (G + UP_Y) / 2, (EAST_DOOR[0] + EAST_DOOR[1]) / 2], rot: FACING.east },
          { w: EAST_DOOR[1] - EAST_DOOR[0], h: G + BUILDING.height - UP_Y - 2.1, at: [HALL.x1 + 0.006, (UP_Y + 2.1 + G + BUILDING.height) / 2, (EAST_DOOR[0] + EAST_DOOR[1]) / 2], rot: FACING.east },
          { w: HALL.z1 - HALL.z0, h: BUILDING.height, at: [HALL.x0 - 0.006, G + BUILDING.height / 2, (HALL.z0 + HALL.z1) / 2], rot: FACING.west },
        ],
        [0.72, 0.72]
      ),
      stageTop: tiledQuads([{ w: STAGE.x1 - STAGE.x0, h: STAGE.z1 - STAGE.z0, at: [(STAGE.x0 + STAGE.x1) / 2, STAGE_Y + 0.006, (STAGE.z0 + STAGE.z1) / 2], rot: FACING.up }], [2.4, 2.4]),
      landing: tiledQuads([{ w: STAIR.x1 - STAIR.top, h: STAIR.z1 - STAIR.z0, at: [(STAIR.top + STAIR.x1) / 2, G + 0.02, (STAIR.z0 + STAIR.z1) / 2], rot: FACING.up }], [0.5, 0.5]),
      curtain: tiledQuads([{ w: STAGE.z1 - STAGE.z0, h: CEILING_Y - STAGE_Y, at: [ix0 + 0.01, (STAGE_Y + CEILING_Y) / 2, (STAGE.z0 + STAGE.z1) / 2], rot: FACING.east }], [1.4, CEILING_Y - STAGE_Y]),
      // The venue's black front, round the stairwell's opening and the door.
      front: (() => {
        const OP = STREET_OPENING;
        const top = G + BUILDING.storey - 0.02;
        const fz = HALL.z0 - 0.006;
        const band = (a: number, b: number, y0: number, y1: number): Quad => ({ w: b - a, h: y1 - y0, at: [(a + b) / 2, (y0 + y1) / 2, fz], rot: FACING.south });
        return tiledQuads(
          [band(STAIR_END.x0, OP.x0, G + 0.3, OP.lintel), band(STAIR_END.x0, DOOR[0] - 0.12, OP.lintel, top), band(OP.x1, DOOR[0] - 0.12, G + 0.3, OP.lintel), band(DOOR[1] + 0.17, HALL.x1, G + 0.3, top)],
          [2.0, 2.0]
        );
      })(),
    };
  }, []);
  // House lights: a steady wash over the inside (a club is lit the same at
  // noon and at midnight, and a basement has no noon), dimmed when the house
  // lights' switch is off. Flat signs and papers are pulled forward in depth
  // (polygonOffset), so they never flicker against the walls they're on.
  const materials = useMemo(() => {
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    const flat = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };
    const house = (map: THREE.Texture | null, strength: number, extra: THREE.MeshLambertMaterialParameters = {}) => {
      const m = new THREE.MeshLambertMaterial({ map, lightMap: white, lightMapIntensity: strength, ...extra });
      m.userData.wash = strength;
      return m;
    };
    const t = {
      flyers: flyersTexture(),
      scrawls: scrawlTexture(),
      tiles: tilesTexture(),
      plaster: plasterTexture(),
      grime: grimeTexture(),
      edges: edgeShadeTexture(),
      acoustic: acousticTexture(),
      carpet: carpetTexture(),
      timetable: timetableTexture(),
      staffSign: staffSignTexture(),
      request: requestTexture(),
      daw: paScreenTexture("daw"),
      meters: paScreenTexture("meters"),
      atlas: posterAtlasTexture(),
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
      front: frontTexture(),
      backstage: backstageSignTexture(),
      switches: switchLabelsTexture(),
    };
    const glow = (map: THREE.Texture, extra: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ map, toneMapped: false, ...flat, ...extra });
    const lit = () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    return {
      textures: t,
      white,
      out: paint(),
      inside: (() => {
        const m = paint({ map: t.edges, lightMap: white, lightMapIntensity: 0.75 });
        m.userData.wash = 0.75;
        return m;
      })(),
      lit: { always: lit(), stage: lit(), house: lit(), bar: lit(), pa: lit(), signs: lit(), outside: lit() },
      flyers: house(t.flyers, 0.8, { ...flat, alphaTest: 0.5 }),
      scrawls: house(t.scrawls, 0.8, { ...flat, transparent: true, opacity: 0.7, depthWrite: false }),
      pipes: house(t.grime, 0.75, { vertexColors: true }),
      shopIn: paint({ lightMap: white, lightMapIntensity: 1.05 }),
      acoustic: house(t.acoustic, 0.9, flat),
      carpet: house(t.carpet, 0.85, flat),
      timetable: house(t.timetable, 1.0, flat),
      staffSign: house(t.staffSign, 1.0, flat),
      request: glow(t.request, { ...flat }),
      daw: glow(t.daw, { ...flat }),
      meters: glow(t.meters, { ...flat }),
      tiles: house(t.tiles, 0.85, { ...flat, side: THREE.DoubleSide }),
      shell: house(t.plaster, 0.85, { ...flat, side: THREE.DoubleSide }),
      stairPosters: house(t.atlas, 0.9, { ...flat, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
      floor: house(t.floor, 0.8, flat),
      curtain: house(t.curtain, 0.9, flat),
      posters: house(t.posters, 0.9, flat),
      lockers: house(t.lockers, 1.2, flat),
      reception: house(t.reception, 1.0, flat),
      backstage: house(t.backstage, 1.0, flat),
      switches: house(t.switches, 1.2, flat),
      clock: house(t.clock, 1.3),
      stageTop: house(t.floor, 1.1, flat),
      board: new THREE.MeshLambertMaterial({ map: t.board, ...flat }),
      shopSign: new THREE.MeshLambertMaterial({ map: t.shopSign, ...flat }),
      front: new THREE.MeshLambertMaterial({ map: t.front, ...flat }),
      mosaic: new THREE.MeshLambertMaterial({ map: t.mosaic, ...flat }),
      landing: new THREE.MeshLambertMaterial({ map: t.mosaic, color: "#8d9096", lightMap: white, lightMapIntensity: 0.6, ...flat }),
      // Lit things, each with its switch: outside (the sign over the door, the
      // corner's, the stand's, the neon down the stair, the poster case); the
      // signs inside (the name over the stage, the neon at reception); the bar's menu, neon, fridge.
      signStage: glow(t.sign),
      vertical: glow(t.vertical),
      stand: glow(t.stand),
      stairNeon: glow(t.stairNeon, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      nameNeon: glow(t.nameNeon, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      menu: glow(t.menu),
      neon: glow(t.neon, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      fridge: glow(t.fridge),
      exit: glow(t.exit),
      shop: glow(t.shop),
      studio: glow(t.studio),
      dark: new THREE.MeshLambertMaterial({ color: "#2a3340", ...flat }),
      glass: new THREE.MeshPhongMaterial({ color: "#dff4ff", transparent: true, opacity: 0.16, shininess: 100, depthWrite: false }),
      mirrorGlass: new THREE.MeshStandardMaterial({ color: "#a9b3bc", metalness: 0.9, roughness: 0.12, ...flat }),
    };
  }, []);
  const gear = useMemo(() => {
    // The kit and the keys face the room (+x): built facing −z, turned a quarter.
    const kit = buildKit();
    kit.position.set(STAGE_GEAR.kit[0], STAGE_Y, STAGE_GEAR.kit[1]);
    kit.rotation.y = -Math.PI / 2;
    const keys = buildKeyboard();
    keys.position.set(STAGE_GEAR.keys[0], STAGE_Y, STAGE_GEAR.keys[1]);
    keys.rotation.y = -Math.PI / 2;
    // The guitar and the bass on their stands, faces to the room.
    const guitar = buildOnDisplay("electric", "stand");
    guitar.position.set(STAGE_GEAR.guitar[0], STAGE_Y, STAGE_GEAR.guitar[1]);
    guitar.rotation.y = Math.PI / 2;
    const bass = buildOnDisplay("bass", "stand");
    bass.position.set(STAGE_GEAR.bass[0], STAGE_Y, STAGE_GEAR.bass[1]);
    bass.rotation.y = Math.PI / 2;
    // Backstage: a spare bass on its stand in the corner by the sofa.
    const spareBass = buildOnDisplay("bass", "stand");
    spareBass.position.set(BACKSTAGE.x0 + 0.25, STAGE_Y, BACKSTAGE.z1 - 0.25);
    spareBass.rotation.y = Math.PI / 2;
    for (const g of [kit, keys, guitar, bass, spareBass]) g.traverse((o) => (o.userData.navIgnore = true));
    return { kit, keys, guitar, bass, spareBass };
  }, []);
  // Played where they stand: clicks and a note's light land on these
  // (band.ts's placeInstrument), by the ids their Spots play them as.
  useEffect(() => {
    const off = [placeInstrument("stage-kit", gear.kit), placeInstrument("stage-keys", gear.keys)];
    return () => off.forEach((f) => f());
  }, [gear]);
  useEffect(
    () => () => {
      for (const [k, g] of Object.entries(geometry)) {
        if (k === "lit") Object.values(g as Record<string, THREE.BufferGeometry>).forEach((x) => x.dispose());
        else (g as THREE.BufferGeometry).dispose();
      }
      const { textures, lit, ...rest } = materials;
      Object.values(textures).forEach((t) => t.dispose());
      Object.values(lit).forEach((m) => m.dispose());
      Object.values(rest).forEach((m) => m.dispose());
    },
    [geometry, materials]
  );
  // The switches: lit things at full or near dark; the house wash down to a
  // glimmer with the house lights off. Outside, signs a touch dimmer by day.
  const lampLevel = useRef(0);
  const state = useRef("");
  useFrame(() => {
    // While the band's up there, they've their own instruments: the stage's stand aside.
    const taken = bandOnStage.current;
    gear.kit.visible = !taken;
    // A guitar or bass in someone's hands is off its stand (worldInstruments.ts).
    gear.guitar.visible = !taken && !takenAway("stage-guitar");
    gear.bass.visible = !taken && !takenAway("stage-bass");
    const night = lampNeed();
    lampLevel.current = (outsideOn ? 4 : 0) * night;
    const day = 0.75 + 0.25 * night;
    const key = `${stageOn}${houseOn}${barOn}${paOn}${signsOn}${outsideOn}${practice}${day.toFixed(2)}`;
    if (key === state.current) return;
    state.current = key;
    const level = (v: boolean) => (v ? 1 : 0.1);
    const L = materials.lit;
    L.stage.color.setScalar(level(stageOn));
    L.house.color.setScalar(level(houseOn));
    L.bar.color.setScalar(level(barOn));
    L.pa.color.setScalar(level(paOn));
    L.signs.color.setScalar(level(signsOn));
    L.outside.color.setScalar(level(outsideOn));
    // The neon tubes (added light on top of the wall, unmapped) a little under
    // full: at full they blew out to white smears, at half they barely read.
    // Their halos are drawn wide now, so the glow carries without the glare.
    const NEON = 0.85;
    for (const m of [materials.vertical, materials.stand]) m.color.setScalar(level(outsideOn) * day);
    materials.stairNeon.color.setScalar(level(outsideOn) * day * NEON);
    materials.signStage.color.setScalar(level(signsOn));
    materials.nameNeon.color.setScalar(level(signsOn) * NEON);
    for (const m of [materials.menu, materials.fridge]) m.color.setScalar(level(barOn));
    materials.neon.color.setScalar(level(barOn) * NEON);
    for (const m of [materials.daw, materials.meters]) m.color.setScalar(level(paOn));
    for (const m of [materials.shop, materials.studio]) m.color.setScalar(day);
    const wash = houseOn ? 1 : 0.3;
    for (const m of [materials.inside, materials.timetable, materials.staffSign, materials.pipes, materials.acoustic, materials.carpet, materials.flyers, materials.scrawls, materials.tiles, materials.shell, materials.stairPosters, materials.floor, materials.curtain, materials.posters, materials.lockers, materials.reception, materials.backstage, materials.switches, materials.clock, materials.stageTop])
      m.lightMapIntensity = (m.userData.wash as number) * wash;
  });

  // Trying what's on the stage: a beat, a chord, a riff, a mic check.
  // With band mode on, `target` is played where it is (worldInstruments.ts).
  const tryOnStage = (instrument: Instrument | "mic", target?: WorldInstrument) => {
    if (target && worldState["mode.band"] === true && instrument !== "mic") {
      if (target.id.startsWith("stage-") && bandOnStage.current) {
        showCaption("演奏中です", "The band's playing: after the song", 4);
        return;
      }
      if (moves) {
        track(`livehouse.${instrument}`, `Played the ${instrument} at Seilter`);
        const caption = playCaption(playWorldInstrument(target, moves), target.kind);
        if (caption) showCaption(...caption);
        return;
      }
    }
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

  const { x0, x1, z0 } = HALL;
  const ix0 = x0 + WALL;
  const iz1 = HALL.z1 - WALL;
  const up = G + BUILDING.storey;
  const nav = { navIgnore: true };
  const W = SHOP_WINDOW;
  const R = RECEPTION;
  const [bx, , bz] = BOARD_AT;
  return (
    <group ref={area}>
      <mesh geometry={geometry.out} material={materials.out} castShadow receiveShadow />
      <mesh geometry={geometry.inside} material={materials.inside} receiveShadow />
      <mesh geometry={geometry.pipes} material={materials.pipes} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.shopIn} material={materials.shopIn} raycast={noRaycast} userData={nav} />
      {(Object.keys(materials.lit) as (keyof typeof materials.lit)[]).map((k) => (
        <mesh key={k} geometry={geometry.lit[k]} material={materials.lit[k]} raycast={noRaycast} userData={nav} />
      ))}
      <mesh geometry={geometry.flyers} material={materials.flyers} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.tiles} material={materials.tiles} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.shell} material={materials.shell} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.posters} material={materials.stairPosters} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.scrawls} material={materials.scrawls} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.floor} material={materials.floor} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.curtain} material={materials.curtain} raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.mosaic} material={materials.mosaic} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.stageTop} material={materials.stageTop} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.landing} material={materials.landing} receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.front} material={materials.front} receiveShadow raycast={noRaycast} userData={nav} />
      <FacadeGlow />

      {/* Street level: the name over the door, the sign down the corner (both faces). */}

      {[-1, 1].map((s) => (
        <SignBulbs key={s} on={outsideOn} hex={VERTICAL_SIGN_HEX} at={[x1 - 0.32 + s * 0.13, up + 1.85, z0 - 0.38]} rotY={(s * Math.PI) / 2} out={0.025} inset={0.05} step={0.1} />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[x1 - 0.32 + s * 0.14, up + 1.85, z0 - 0.38]} rotation={[0, (s * Math.PI) / 2, 0]} material={materials.vertical} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[0.66, 3.2]} />
        </mesh>
      ))}
      {/* The stand sign's two lit faces; the neon down the stair, seen through the door. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[STAND_SIGN[0] + s * 0.09, G + 0.7, STAND_SIGN[2]]} rotation={[0, (s * Math.PI) / 2, 0]} material={materials.stand} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[0.5, 1.0]} />
        </mesh>
      ))}
      <mesh position={[DOOR_MID, G + 2.0, STAIR.z1 - 0.014]} rotation={[0, Math.PI, 0]} material={materials.stairNeon} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.5, 0.47]} />
      </mesh>
      <PooledLight position={[DOOR_MID, G + 1.9, STAIR.z1 - 0.4]} color="#ffb3cf" intensity={outsideOn ? 0.9 : 0} distance={3.5} />
      {/* Tonight's bill on its easel, each face on its board. */}
      {[-1, 1].map((s) => {
        const tilt = s * -0.2;
        const off = s * 0.024;
        return (
          <mesh key={s} position={[bx, G + 0.47 + 0.05 * Math.cos(tilt) - off * Math.sin(tilt), bz + s * 0.13 + 0.05 * Math.sin(tilt) + off * Math.cos(tilt)]} rotation={[tilt, s < 0 ? Math.PI : 0, 0]} material={materials.board} raycast={noRaycast} userData={nav}>
            <planeGeometry args={[0.6, 0.8]} />
          </mesh>
        );
      })}
      {/* The shop: its fascia, the room through its window, the glass. */}
      <mesh position={[(W.x0 + W.x1) / 2, G + 3.08, z0 - 0.02]} rotation={[0, Math.PI, 0]} material={materials.shopSign} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[W.x1 - W.x0 + 0.4, 0.42]} />
      </mesh>
      <mesh position={[(W.x0 + W.x1) / 2, G + 1.65, SHOP_BACK - 0.01]} rotation={[0, Math.PI, 0]} material={materials.shop} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[W.x1 - W.x0 + 0.6, 3.1]} />
      </mesh>
      <mesh position={[(W.x0 + W.x1) / 2, (W.y0 + W.y1) / 2, z0 + 0.05]} rotation={[0, Math.PI, 0]} material={materials.glass} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[W.x1 - W.x0, W.y1 - W.y0]} />
      </mesh>
      {/* The vending machine in the nook, its glow on the pavement. */}
      <Clickable onClick={() => shop("vending")}>
        <VendingMachine at={[(VENDING.x0 + VENDING.x1) / 2, G, (VENDING.z0 + VENDING.z1) / 2]} size={[VENDING.x1 - VENDING.x0, 1.83, VENDING.z1 - VENDING.z0]} look={SEILTER_VENDING} />
      </Clickable>
      {/* The standee by the street: a ring of little bulbs round each face. */}
      {[-1, 1].map((s) => (
        <SignBulbs key={`standee-${s}`} on={outsideOn} hex={STANDEE_RING} at={[STAND_SIGN[0], G + 0.68, STAND_SIGN[2]]} rotY={(s * Math.PI) / 2} out={0.085} inset={0.03} step={0.075} />
      ))}
      {/* Upstairs: the studio's windows lit, the rest dark behind the glass. */}
      {UPPER_WINDOWS.map((x, i) => (
        <mesh key={x} position={[x, up + 1.9, z0 - 0.025]} rotation={[0, Math.PI, 0]} material={i === 1 || i === 2 ? materials.studio : materials.dark} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[1.56, 1.31]} />
        </mesh>
      ))}

      {/* Reception: its sign and the name in neon on the stairwell's end wall, the neon's glow. */}
      {/* Clear of the side wall: centred over the counter it ran 15 cm into the corner. */}
      <mesh position={[STAIR.x0 + 0.012, LANDING_Y + 1.85, R.z0 + 0.45]} rotation={[0, Math.PI / 2, 0]} material={materials.reception} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.8, 0.5]} />
      </mesh>
      <mesh position={[STAIR.x0 + 0.05, LANDING_Y + 2.55, 78.9]} rotation={[0, Math.PI / 2, 0]} material={materials.nameNeon} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.0, 0.26]} />
      </mesh>
      <ReceptionGate getSelfPosition={getSelfPosition} />
      <SeilterScreens />
      <SeilterBackrooms />
      <SignBulbs on={signsOn} hex={RECEPTION_SIGN_HEX} at={[STAIR.x0 + 0.005, LANDING_Y + 2.55, 78.9]} rotY={Math.PI / 2} out={0.055} step={0.08} />
      <PooledLight position={[STAIR.x0 + 0.8, LANDING_Y + 2.4, 78.9]} color="#ffb3d9" intensity={signsOn ? 1.4 : 0} distance={4} />
      {/* The staff room's door, its sign over it on the hall's side. */}
      <SoundDoor
        hinge={[STAFF_DOOR[0], FLOOR_Y, (STAIR2_WALLS.north.z0 + STAIR2_WALLS.north.z1) / 2]}
        stickers={41}
        width={STAFF_DOOR[1] - STAFF_DOOR[0]}
        height={2.05}
        swing={1}
        shut={staffClosed}
        onToggle={() => setWorldState?.(STAFF_DOOR_KEY, staffClosed ? "open" : "shut")}
      />
      <mesh position={[(STAFF_DOOR[0] + STAFF_DOOR[1]) / 2, FLOOR_Y + 2.42, STAIR2_WALLS.north.z1 + 0.012]} material={materials.staffSign} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.8, 0.3]} />
      </mesh>
      <SoundDoor hinge={[HALL_DOOR[0], LANDING_Y, (PARTITION.z0 + PARTITION.z1) / 2]} width={HALL_DOOR[1] - HALL_DOOR[0]} height={HALL_DOOR_HEIGHT} shut={shut} stickers={11} onToggle={() => setWorldState?.(DOOR_KEY, shut ? "open" : "shut")} />
      {/* The staff room's light (its own, on whatever the hall's switches say), and its glow on the floor and the desk. */}
      <PooledLight position={[(STAFF_ROOM.x0 + STAFF_ROOM.x1) / 2, CEILING_Y - 0.3, (STAFF_ROOM.z0 + STAFF_ROOM.z1) / 2]} color="#f4f8ff" intensity={2.6} distance={6} />
      {[
        [(STAFF_ROOM.x0 + STAFF_ROOM.x1) / 2, FLOOR_Y + 0.012, (STAFF_ROOM.z0 + STAFF_ROOM.z1) / 2, 3.6, "#f4f8ff"],
        [STAFF_ROOM.x0 + 0.35, FLOOR_Y + 0.775, 80.9, 0.9, "#ffe2a8"],
      ].map(([x, y, z, size, c], i) => (
        <mesh key={i} position={[x as number, y as number, z as number]} rotation={[-Math.PI / 2, 0, 0]} scale={[size as number, size as number, 1]} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={softGlow()} color={c as string} transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-4} />
        </mesh>
      ))}
      <SoundDoor
        hinge={[BACKSTAGE_DOOR[1], STAGE_Y, (BACKSTAGE_WALL.z0 + BACKSTAGE_WALL.z1) / 2]}
        stickers={23}
        width={BACKSTAGE_DOOR[1] - BACKSTAGE_DOOR[0]}
        height={BACKSTAGE_DOOR_HEIGHT}
        turn={Math.PI}
        swing={1}
        shut={backShut}
        onToggle={() => setWorldState?.(BACKSTAGE_DOOR_KEY, backShut ? "open" : "shut")}
      />
      {/* Backstage's door from the hall, at the top of the nook's steps, swinging in. */}
      {/* Backstage's whiteboard: tonight's timetable. */}
      <mesh position={[BACKSTAGE.x0 + 0.033, STAGE_Y + 1.55, 91.35]} rotation={[0, Math.PI / 2, 0]} material={materials.timetable} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.6, 0.7]} />
      </mesh>
      <SoundDoor
        hinge={[(BACKSTAGE_SIDE.x0 + BACKSTAGE_SIDE.x1) / 2, STAGE_Y, SIDE_DOOR[0]]}
        stickers={37}
        width={SIDE_DOOR[1] - SIDE_DOOR[0]}
        height={2.0}
        turn={-Math.PI / 2}
        swing={-1}
        shut={sideClosed}
        onToggle={() => setWorldState?.(SIDE_DOOR_KEY, sideClosed ? "open" : "shut")}
      />
      <mesh position={[BACKSTAGE_SIDE.x1 + 0.012, STAGE_Y + 2.28, (SIDE_DOOR[0] + SIDE_DOOR[1]) / 2]} rotation={[0, Math.PI / 2, 0]} material={materials.backstage} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.6, 0.22]} />
      </mesh>
      {/* Upstairs: Seilter Studio, up the outside stair (SeilterUpstairs.tsx). */}
      <SeilterUpstairs worldState={worldState} setWorldState={setWorldState} onTry={tryOnStage} />
      {/* The exit signs: over the hall's door on its far side, and at the stair's foot, for the way out. */}
      <mesh position={[HALL_DOOR_MID, LANDING_Y + HALL_DOOR_HEIGHT + 0.36, PARTITION.z1 + 0.04]} material={materials.exit} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.36, 0.18]} />
      </mesh>
      <mesh position={[STAIR2.footX + 0.06, CEILING_Y - 0.15, (STAIR2.turnZ + STAIR2.turnZ1) / 2]} rotation={[0, Math.PI / 2, 0]} material={materials.exit} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.36, 0.18]} />
      </mesh>

      {/* The bar: a drink over it (its menu, Shops.tsx); its menu over the backbar, DRINK in neon on the wall at its end, the fridge. */}
      <Spot at={[(BAR.x0 + BAR.x1) / 2, FLOOR_Y + 1.2, (BAR.z0 + BAR.z1) / 2]} size={[BAR.x1 - BAR.x0, 0.35, BAR.z1 - BAR.z0 + 0.2]} onClick={() => shop("seilter")} label={["ドリンク ¥600", "Drinks: ¥600 each"]} />
      <mesh position={[(BACKBAR.x0 + BACKBAR.x1) / 2, FLOOR_Y + 2.3, PARTITION.z1 + 0.012]} material={materials.menu} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[2.0, 0.75]} />
      </mesh>
      <mesh position={[DRINK_STORE.x1 + 0.012, FLOOR_Y + 2.45, (DRINK_STORE_DOOR[0] + DRINK_STORE_DOOR[1]) / 2]} rotation={[0, Math.PI / 2, 0]} material={materials.neon} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.3, 0.48]} />
      </mesh>
      <mesh position={[(FRIDGE.x0 + FRIDGE.x1) / 2, FLOOR_Y + 1.0, FRIDGE.z1 + 0.004]} material={materials.fridge} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[FRIDGE.x1 - FRIDGE.x0 - 0.12, 1.5]} />
      </mesh>
      {/* The PA's two screens, toward whoever works the desk. */}
      {PA_SCREENS.map((z, i) => (
        <mesh key={z} position={[PA_DESK.x0 + 0.042, FLOOR_Y + 1.47, z]} rotation={[0, Math.PI / 2, 0]} material={i === 0 ? materials.meters : materials.daw} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[0.42, 0.26]} />
        </mesh>
      ))}
      <PooledLight position={[(BAR.x0 + BAR.x1) / 2, CEILING_Y - 0.6, BAR.z0 + 0.2]} color="#ffcf8a" intensity={barOn ? 3 : 0} distance={6} />
      {/* The lockers' doors; the posters on the back wall; the clock. */}
      <mesh position={[LOCKERS.x0 - 0.006, FLOOR_Y + 0.9, (LOCKERS.z0 + LOCKERS.z1) / 2]} rotation={[0, -Math.PI / 2, 0]} material={materials.lockers} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[LOCKERS.z1 - LOCKERS.z0, 1.8]} />
      </mesh>
      <mesh position={[-51.6, FLOOR_Y + 1.75, iz1 - 0.012]} rotation={[0, Math.PI, 0]} material={materials.posters} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[2.4, 0.8]} />
      </mesh>
      <StageClock face={materials.clock} />
      <CheapClock at={STAFF_CLOCK} />
      {/* The PA booth's own lamp; the switches beside it, each its labelled group of lights. */}
      <PooledLight position={[PA_DESK.x0 + 0.35, FLOOR_Y + 1.5, PA_DESK.z0 + 0.4]} color="#ffd9a0" intensity={paOn ? 1.2 : 0} distance={3} />
      <mesh position={[SWITCHES.x - 0.018, SWITCHES.y + 0.22, SWITCHES.z0 + ((LIGHT_GROUPS.length - 1) * SWITCHES.step) / 2]} rotation={[0, -Math.PI / 2, 0]} material={materials.switches} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[LIGHT_GROUPS.length * SWITCHES.step, 0.075]} />
      </mesh>
      {LIGHT_GROUPS.map((g, i) => (
        <group key={g.key} position={[SWITCHES.x - 0.027, SWITCHES.y, SWITCHES.z0 + i * SWITCHES.step]} rotation={[0, -Math.PI / 2, 0]}>
          <LightSwitch on={on[g.key]} onToggle={setWorldState && ((v) => setWorldState(g.key, v))} />
        </group>
      ))}
      {/* The name over the stage, on its curtain. */}
      <mesh position={[ix0 + 0.072, STAGE_Y + 1.95, (STAGE.z0 + STAGE.z1) / 2]} rotation={[0, Math.PI / 2, 0]} material={materials.signStage} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[2.2, 0.69]} />
      </mesh>
      <SignBulbs on={signsOn} hex={STAGE_SIGN_HEX} at={[ix0 + 0.02, STAGE_Y + 1.95, (STAGE.z0 + STAGE.z1) / 2]} rotY={Math.PI / 2} out={0.075} step={0.1} />
      <MangoBox />
      {/* The request panel on the stage's front: ask Seisoku Band for a song (SeilterBand.tsx). */}
      <mesh position={[STAGE.x1 + 0.006, FLOOR_Y + 0.34, (STAGE.z0 + STAGE.z1) / 2]} rotation={[0, Math.PI / 2, 0]} material={materials.request} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.1, 0.34]} />
      </mesh>
      <Spot
        at={[STAGE.x1 + 0.25, FLOOR_Y + 0.45, (STAGE.z0 + STAGE.z1) / 2]}
        size={[0.5, 0.6, 1.3]}
        onClick={() => {
          if (showLeft() > 0) return;
          const next = ((lastShow?.song ?? -1) + 1) % SONGS.length;
          trophyEvent(`seilter.request.${SONGS[next].id}`);
          track(`livehouse.show.${SONGS[next].id}`, `Asked Seilter's band for "${SONGS[next].title}"`);
          setWorldState?.(SHOW_KEY, showValue(next, Date.now()));
        }}
        label={playingNow ? ["演奏中", "Seisoku Band is playing"] : ["リクエスト", "Ask Seisoku Band for a song"]}
      />
      {/* Backstage: the sign by its door (the stage's side), the mirror's glass, its bulb's light. */}
      <mesh position={[(BACKSTAGE_DOOR[0] + BACKSTAGE_DOOR[1]) / 2, STAGE_Y + 2.32, BACKSTAGE_WALL.z0 - 0.012]} rotation={[0, Math.PI, 0]} material={materials.backstage} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[0.6, 0.22]} />
      </mesh>
      <DressingMirror at={[ix0 + 0.014, STAGE_Y + 1.57, 90.25]} width={1.0} height={0.75} />
      <PooledLight position={[-61.7, CEILING_Y - 0.4, 90.6]} color="#ffe6b8" intensity={2} distance={4.5} />

      <primitive object={gear.kit} />
      <primitive object={gear.keys} />
      <primitive object={gear.guitar} />
      <primitive object={gear.bass} />
      <primitive object={gear.spareBass} />
      <group ref={showEffects}>
        <Beams on={stageOn} />
        <MirrorBall map={materials.textures.mirror} on={stageOn} />
        <Haze on={stageOn} />
      </group>
      <Spot aside={() => playingHere("stage-kit")} at={[STAGE_GEAR.kit[0], STAGE_Y + 0.7, STAGE_GEAR.kit[1]]} size={[1.1, 1.2, 1.3]} onClick={() => tryOnStage("kit", { id: "stage-kit", kind: "kit", at: [STAGE_GEAR.kit[0], STAGE_Y, STAGE_GEAR.kit[1]], yaw: -Math.PI / 2, obstacle: STAGE_KIT_DRUMS })} label={["ドラム", "Drums: play a beat"]} />
      <Spot aside={() => playingHere("stage-keys")} at={[STAGE_GEAR.keys[0], STAGE_Y + 0.9, STAGE_GEAR.keys[1]]} size={[0.5, 0.4, 1.1]} onClick={() => tryOnStage("keys", { id: "stage-keys", kind: "keys", at: [STAGE_GEAR.keys[0], STAGE_Y, STAGE_GEAR.keys[1]], yaw: -Math.PI / 2, obstacle: STAGE_KEYBOARD })} label={["キーボード", "Keys: play a chord"]} />
      <Spot at={[STAGE_GEAR.guitar[0], STAGE_Y + 0.75, STAGE_GEAR.guitar[1]]} size={[0.4, 1.1, 0.45]} onClick={() => tryOnStage("electric", { id: "stage-guitar", kind: "electric" })} label={["ギター", "Guitar: play a riff"]} />
      <Spot at={[STAGE_GEAR.bass[0], STAGE_Y + 0.8, STAGE_GEAR.bass[1]]} size={[0.4, 1.2, 0.45]} onClick={() => tryOnStage("bass", { id: "stage-bass", kind: "bass" })} label={["ベース", "Bass: play a line"]} />
      <Spot at={[STAGE_GEAR.mics[1][0] - 0.3, STAGE_Y + 1.5, STAGE_GEAR.mics[1][1]]} size={[0.4, 0.4, 0.4]} onClick={() => tryOnStage("mic")} label={["マイク", "Mic check"]} />

      {/* Real light where it counts, beside the ones above: the stair's tubes, and the door at night. */}
      <PooledLight position={[-55.0, LANDING_Y + 1.6, (STAIR.z0 + STAIR.z1) / 2]} color="#ffe2b8" intensity={2.5} distance={6} />
      <PooledLight position={[DOOR_MID - 0.4, G + 2.3, z0 - 0.7]} color="#fff1d8" intensityRef={lampLevel} distance={7} />
    </group>
  );
}
