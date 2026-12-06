// Seilter (セイルター), Nishi-machi's live house: under a two-storey building
// on the ring road's north side, across from the lantern alley, as so many of
// Tokyo's small venues are. At street level a vintage clothes shop, the
// venue's door with its sign over it and its name down a sign on the corner,
// the rehearsal studio upstairs, a vending machine in the nook beside it.
//
// From the street door, turn right and down a stair along the front wall,
// papered in old flyers, to a landing part-way down: reception, at the
// stairwell's end, facing you (someone's stool behind it). On your left, the
// hall's heavy soundproof door, open or shut. Through it, a narrow landing,
// then a turn to the left and a stair further down, posters on every wall: at
// its foot, the bar on your left. Look right: ahead, the back wall with the
// big round clock and the pipes along it, a bench under it; on your left, the
// PA booth, the lights' switches beside it; on your right, the stage, along
// the west wall. Facing the stage, the door on its left leads backstage, a
// small room behind it by the clock wall: a sofa, the mirror with its bulbs.
// Its own place: no real venue's name, look, or people.
//
//   z 92 ──────────── back wall: the clock, the pipes ────────────────────
//        │ backstage (sofa, │  bench under the clock                    │
//   z 89.2 ── mirror)  ▯door│                                ┌PA booth┐ │
//        │ stage (raised,  │       ◯ ball   ▪ pillar         │switches│ │
//        │ facing east)    │                                 └────────┘ │
//   z 83.5 ── store ───────┐┌ landing ─ stair 2, down east ▸▸▸ foot  lockers
//        │ (staff only)    ││  ▴             bar ─ counter ─ Seina ────  │
//   z 79.75 ──────── partition ─▯door▯──────────────────────────────────
//        │                 │受付 reception │ stair 1, down west ◂◂◂ landing│door│
//   z 78 ─────────────────────── front (the street) ───────────────────
//      x −64                                                        x −50
import { SEAT_HEIGHT, type Obstacle, type Rect, type Seat, type ViewWall, type WorldFloor } from "../../../src/scene/layout";
import { G } from "./plan";

/** The building's footprint, and the basement's under all of it; its height, floor to ceiling. */
export const HALL = { x0: -64, x1: -50, z0: 78, z1: 92, height: 3.2 };
export const WALL = 0.2;
/** The basement's floor, a storey under the street. */
export const FLOOR_Y = G - 3.6;
/** Its ceiling's underside (the ground floor's slab over it). */
export const CEILING_Y = FLOOR_Y + HALL.height;
/** The building over it: its height above the street, a storey's. */
export const BUILDING = { height: 7.0, storey: 3.4 };
/** The street door, at the east end of the front (x from, x to). */
export const DOOR: [number, number] = [-51.95, -50.45];

/** Reception's landing, part-way down. */
export const LANDING_Y = G - 1.8;
/** The first stair: a strip along the inside of the front wall, its top
 *  landing at the street door (x from `top` east), its flight down west to
 *  `foot`, then reception's landing to the stairwell's end at x0. */
export const STAIR = { x0: -59.2, x1: HALL.x1 - WALL, z0: HALL.z0 + WALL, z1: 79.6, top: -52.2, foot: -55.2, steps: 10 };
/** The stairwell's shaft, up to the ground floor's ceiling (above its own ceiling). */
export const SHAFT_TOP = G + 3.2;
/** The stairwell's ceiling, flat, this far over the street landing. */
export const STAIR_CEILING_OVER = 2.7;
/** The stairwell's end wall, behind reception. */
export const STAIR_END = { x0: STAIR.x0 - WALL, x1: STAIR.x0, z0: STAIR.z0, z1: STAIR.z1 };
/** The stairwell's side on the street: open from its end wall to a pier by
 *  the door, over a low parapet with a railing on it, under a lintel at its
 *  ceiling, so the street looks down the stairs. */
export const STREET_OPENING = { x0: STAIR.x0, x1: DOOR[0] - 0.35, parapet: G + 0.4, lintel: G + STAIR_CEILING_OVER };
/** The flowerbed along the pavement, in front of the parapet. */
export const FLOWERBED = { x0: STAIR_END.x0, x1: STREET_OPENING.x1, z0: HALL.z0 - 0.42, z1: HALL.z0, h: 0.45 };
/** The wall between the stairwell and everything north of it, the hall's door in it. */
export const PARTITION = { x0: STAIR_END.x0, x1: HALL.x1 - WALL, z0: STAIR.z1, z1: STAIR.z1 + 0.15 };
/** Reception: a counter across the stairwell's end, facing the stair, and its stool. */
/** Reception's counter stops short of the partition: a gap to slip behind it
 *  by, wide enough for you (0.8 m across), and room behind it for the stool. */
export const RECEPTION = { x0: -58.3, x1: -57.8, z0: 78.3, z1: 78.7 };
export const RECEPTION_STOOL: [number, number] = [-58.78, 78.5];
/** Where you stand when you get up off its stool: out past the counter, by the gap. */
export const RECEPTION_EXIT: [number, number] = [-57.3, 79.15];

/** The hall's door, in the partition: on your left as you come down (x from, x to).
 *  A heavy soundproof door; it swings in, over the landing beyond, hinged at
 *  its west side; anyone can open or shut it, and the room keeps which
 *  (DOOR_KEY in its world state). */
export const HALL_DOOR: [number, number] = [-57.4, -56.3];
export const HALL_DOOR_HEIGHT = 2.1;
export const DOOR_KEY = "livehouse.door";
/** Whether the hall's door is shut, as the room keeps it (open unless someone shut it). */
export const doorShut = (state: Record<string, unknown>) => state[DOOR_KEY] === "shut";
/** Its leaf, open (along the landing's west side) and shut (across the doorway). */
export const DOOR_LEAF = { x0: HALL_DOOR[0] - 0.08, x1: HALL_DOOR[0] - 0.01, z0: STAIR.z1 + 0.15, z1: STAIR.z1 + 0.15 + (HALL_DOOR[1] - HALL_DOOR[0]) };

/** The second stair, through the door: a level landing north to the turn,
 *  then, to the left, a flight east down to the hall's floor. */
export const STAIR2 = { x0: -57.6, x1: -56.1, turnZ: 82.5, turnZ1: 83.5, footX: -52.5, steps: 12 };
/** Its shaft's ceiling, over both flights. */
export const STAIR2_TOP = G + 0.6;
/** Its walls: west of the landing (the store behind), east of it (the bar's
 *  end behind), south of the flight (the drink store, then the bar), north
 *  of both (the hall): along the flight's north side, and its south past
 *  the store, only a balustrade, so the bar sees through to the stage. */
export const STAIR2_WALLS = {
  west: { x0: STAIR2.x0 - WALL, x1: STAIR2.x0, z0: PARTITION.z1, z1: STAIR2.turnZ1 + 0.15 },
  east: { x0: STAIR2.x1, x1: STAIR2.x1 + 0.15, z0: PARTITION.z1, z1: STAIR2.turnZ },
  south: { x0: STAIR2.x1, x1: STAIR2.footX, z0: STAIR2.turnZ - 0.15, z1: STAIR2.turnZ },
  north: { x0: STAIR2.x0 - WALL, x1: STAIR2.footX, z0: STAIR2.turnZ1, z1: STAIR2.turnZ1 + 0.15 },
};

/** The hall's south side: the line of wall along the store and the second stair. */
export const HALL_Z0 = STAIR2_WALLS.north.z1;
/** The stage: along the west wall, raised, facing east into the hall. */
export const STAGE = { x0: HALL.x0 + WALL, x1: -59.6, z0: HALL_Z0, z1: 89.2, height: 0.6 };
/** The stage's floor height. */
export const STAGE_Y = FLOOR_Y + STAGE.height;
/** Backstage: a small room past the stage's north end, by the clock wall,
 *  at the stage's height, through a door on the stage's left as you face it. */
export const BACKSTAGE = { x0: HALL.x0 + WALL, x1: STAGE.x1, z0: STAGE.z1 + 0.2, z1: HALL.z1 - WALL };
export const BACKSTAGE_WALL = { x0: HALL.x0 + WALL, x1: STAGE.x1, z0: STAGE.z1, z1: STAGE.z1 + 0.2 };
/** Its east wall, to the hall. */
export const BACKSTAGE_SIDE = { x0: STAGE.x1, x1: STAGE.x1 + 0.2, z0: STAGE.z1, z1: HALL.z1 - WALL };
/** The practice room off backstage: very small, soundproofed, its floor at
 *  the stage's height, through a door in backstage's side wall. */
export const STUDIO = { x0: BACKSTAGE_SIDE.x1, x1: -56.9, z0: 90.55, z1: HALL.z1 - WALL };
/** Its walls on the hall: along its south side, and its east (the bench's end beside it). */
export const STUDIO_WALLS = {
  south: { x0: STUDIO.x0, x1: STUDIO.x1, z0: STUDIO.z0 - WALL, z1: STUDIO.z0 },
  east: { x0: STUDIO.x1, x1: STUDIO.x1 + WALL, z0: STUDIO.z0 - WALL, z1: STUDIO.z1 },
};
/** Its door, along z in backstage's side wall; shut unless someone opens it (they're practising). */
export const STUDIO_DOOR: [number, number] = [90.75, 91.7];
export const STUDIO_DOOR_HEIGHT = 2.0;
export const STUDIO_DOOR_KEY = "livehouse.studio";
export const studioShut = (state: Record<string, unknown>) => state[STUDIO_DOOR_KEY] !== "open";
/** Backstage's door from the hall: in its side wall, up three steps from
 *  the nook beside the studio (backstage is at the stage's height). */
export const SIDE_DOOR: [number, number] = [89.4, 90.35];
export const SIDE_DOOR_KEY = "livehouse.side";
export const sideShut = (state: Record<string, unknown>) => state[SIDE_DOOR_KEY] === "shut";
/** The nook off the hall in front of it, and its steps up (x from `foot` west to the door). */
export const SIDE_STEPS = { x0: BACKSTAGE_SIDE.x1, x1: BACKSTAGE_SIDE.x1 + 1.0, z0: SIDE_DOOR[0] - 0.05, z1: STUDIO_WALLS.south.z0, steps: 3 };
/** How high the steps are at x: the stage's height at the door, the hall's floor at their foot. */
export function sideStepHeight(x: number): number {
  const S = SIDE_STEPS;
  const k = Math.min(S.steps, Math.max(0, Math.floor(((S.x1 - x) / (S.x1 - S.x0)) * S.steps)));
  return FLOOR_Y + (k / S.steps) * (STAGE_Y - FLOOR_Y);
}
/** Backstage's side wall round its two doors (the hall's, the studio's). */
const SIDE_PIECES = [
  { ...BACKSTAGE_SIDE, z1: SIDE_DOOR[0] },
  { ...BACKSTAGE_SIDE, z0: SIDE_DOOR[1], z1: STUDIO_DOOR[0] },
  { ...BACKSTAGE_SIDE, z0: STUDIO_DOOR[1] },
];
/** The kit in the studio's east end (its throne; the drums before it, to -z), facing the room. */
export const STUDIO_KIT: [number, number] = [-57.6, 91.45];
export const BACKSTAGE_DOOR: [number, number] = [-61.5, -60.5];
/** Backstage's sofa, along its back wall, facing in. */
export const SOFA = { x0: -63.2, x1: -61.4, z0: HALL.z1 - WALL - 0.75, z1: HALL.z1 - WALL };
/** The store, under the street side, west of the stairs: staff only, shut. */
export const STORE = { x0: HALL.x0 + WALL, x1: STAIR2_WALLS.west.x0, z0: HALL.z0 + WALL, z1: STAIR2_WALLS.north.z0 };
/** The staff room behind the store's wall (its part north of the stairwell's
 *  hollow), and its door from the hall, clear of the PA stack; shut unless opened. */
export const STAFF_ROOM = { x0: HALL.x0 + WALL, x1: STAIR2_WALLS.west.x0, z0: PARTITION.z1, z1: STAIR2_WALLS.north.z0 };
export const STAFF_DOOR: [number, number] = [-58.8, -57.85];
export const STAFF_DOOR_KEY = "livehouse.staff";
export const staffShut = (state: Record<string, unknown>) => state[STAFF_DOOR_KEY] !== "open";

/** The drink store: the corner between the second stair's landing and the
 *  bar, under the flight; its door behind the counter, for the staff. */
export const DRINK_STORE = { x0: STAIR2.x1 + 0.15, x1: -54.45, z0: PARTITION.z1, z1: STAIR2.turnZ - 0.15 };
export const DRINK_STORE_WALL = { x0: DRINK_STORE.x1 - 0.15, x1: DRINK_STORE.x1, z0: PARTITION.z1, z1: STAIR2.turnZ - 0.15 };
export const DRINK_STORE_DOOR: [number, number] = [80.25, 80.95];
/** The bar: along the partition, on your left at the second stair's foot,
 *  all of it out in the hall (nothing between it and the stage). */
export const BAR = { x0: -54.2, x1: -51.4, z0: 81.1, z1: 81.6 };
export const BACKBAR = { x0: DRINK_STORE.x1, x1: -51.0, z0: PARTITION.z1, z1: PARTITION.z1 + 0.35 };
/** The drinks fridge at the backbar's east end, glass door to the room. The
 *  way in behind the bar is between it and the bar's end, a metre wide. */
export const FRIDGE = { x0: -50.85, x1: HALL.x1 - WALL - 0.05, z0: PARTITION.z1, z1: PARTITION.z1 + 0.6 };
/** Where Seina-san works, behind the bar, facing the room. */
export const SEINA = { at: [-52.6, 80.6] as [number, number], face: [-52.6, 83.5] as [number, number], y: FLOOR_Y };
/** Stools along the bar, on the room's side (facing it). */
export const BAR_STOOLS: [number, number][] = [-53.75, -52.8, -51.85].map((x) => [x, BAR.z1 + 0.28]);
export const STOOL_HEIGHT = SEAT_HEIGHT + 0.25;

/** The PA booth: on the east wall, facing the stage across the hall; the lights' switches beside it. */
export const PA_DESK = { x0: -52.5, x1: -51.8, z0: 86.05, z1: 88.4 };
export const SWITCHES = { x: HALL.x1 - WALL - 0.01, z0: 88.75, y: FLOOR_Y + 1.35, step: 0.3 };
/** The lockers, on the east wall toward the bar. */
export const LOCKERS = { x0: HALL.x1 - WALL - 0.4, x1: HALL.x1 - WALL, z0: 83.9, z1: 85.9 };
/** The pillar in the floor, holding up the building. */
export const PILLAR = { x: -56.4, z: 86.2, half: 0.25 };
/** A bench under the clock, on the back wall. */
export const BENCH = { x0: -56.5, x1: -53.6, z0: HALL.z1 - WALL - 0.45, z1: HALL.z1 - WALL };

/** What's on the stage, each where it stands (x, z), its front toward the room (+x). */
export const STAGE_GEAR = {
  kit: [-62.5, 86.5] as [number, number],
  keys: [-61.6, 84.45] as [number, number],
  guitar: [-61.1, 88.5] as [number, number],
  bass: [-62.0, 88.75] as [number, number],
  mics: [
    [-60.05, 85.3],
    [-60.05, 86.5],
    [-60.05, 87.7],
  ] as [number, number][],
  /** Amps against the west wall: the guitar's half stack, the bass rig. */
  amps: [
    [-63.45, 84.75],
    [-63.45, 88.3],
  ] as [number, number][],
};
/** A cardboard mango box, in the stage's front corner by the keys: tall
 *  enough to sit in, for the shy. */
export const MANGO_BOX = { x: -63.35, z: 84.05, w: 0.6, d: 0.5, h: 0.95 };

/** The first stair's floor at x: the street landing, evenly down to reception's landing. */
export function stairHeight(x: number): number {
  if (x >= STAIR.top) return G;
  if (x <= STAIR.foot) return LANDING_Y;
  return LANDING_Y + ((x - STAIR.foot) / (STAIR.top - STAIR.foot)) * (G - LANDING_Y);
}
/** The second stair's floor: its level landing, then its flight east, evenly down to the hall's floor. */
export function stair2Height(x: number): number {
  if (x <= STAIR2.x1) return LANDING_Y;
  const t = Math.min(1, (x - STAIR2.x1) / (STAIR2.footX - STAIR2.x1));
  return LANDING_Y - t * (LANDING_Y - FLOOR_Y);
}

const o = (x0: number, x1: number, z0: number, z1: number): Obstacle => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, halfX: (x1 - x0) / 2, halfZ: (z1 - z0) / 2, rotationY: 0 });
const ob = (b: { x0: number; x1: number; z0: number; z1: number }) => o(b.x0, b.x1, b.z0, b.z1);
const r = (x0: number, x1: number, z0: number, z1: number): Rect => ({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
const around = ([x, z]: [number, number], hx: number, hz = hx) => o(x - hx, x + hx, z - hz, z + hz);

/** The hall door's leaf as it blocks you: open, along the second stair's
 *  west side; shut, across the doorway. One of the two is off at a time
 *  (the scene flips them). */
export const LEAF_OPEN = ob(DOOR_LEAF);
export const LEAF_SHUT: Obstacle = { ...o(HALL_DOOR[0], HALL_DOOR[1], PARTITION.z0, PARTITION.z1), disabled: true };
/** Backstage's door, from the stage: open or shut like the hall's (its key
 *  in the world state), hinged at its east jamb, its leaf swinging in to
 *  lie by the side wall, out of the room's way. */
export const BACKSTAGE_DOOR_KEY = "livehouse.backstage";
export const BACKSTAGE_DOOR_HEIGHT = 2.05;
export const backstageShut = (state: Record<string, unknown>) => state[BACKSTAGE_DOOR_KEY] === "shut";
export const BACKSTAGE_LEAF_OPEN = o(BACKSTAGE_DOOR[1] - 0.08, BACKSTAGE_DOOR[1] - 0.01, BACKSTAGE_WALL.z1, BACKSTAGE_WALL.z1 + (BACKSTAGE_DOOR[1] - BACKSTAGE_DOOR[0]));
export const BACKSTAGE_LEAF_SHUT: Obstacle = { ...o(BACKSTAGE_DOOR[0], BACKSTAGE_DOOR[1], BACKSTAGE_WALL.z0, BACKSTAGE_WALL.z1), disabled: true };
/** The side door's leaf: shut across its doorway, or swung into backstage along its wall to the stage. */
export const SIDE_LEAF_OPEN: Obstacle = o(BACKSTAGE_SIDE.x0 - (SIDE_DOOR[1] - SIDE_DOOR[0]), BACKSTAGE_SIDE.x0, SIDE_DOOR[0] - 0.08, SIDE_DOOR[0] + 0.05);
export const SIDE_LEAF_SHUT: Obstacle = { ...o(BACKSTAGE_SIDE.x0, BACKSTAGE_SIDE.x1, SIDE_DOOR[0], SIDE_DOOR[1]), disabled: true };
/** The staff room's leaf: shut across its doorway, or swung in along its side. */
export const STAFF_LEAF_OPEN: Obstacle = { ...o(STAFF_DOOR[0] - 0.05, STAFF_DOOR[0] + 0.08, STAIR2_WALLS.north.z0 - (STAFF_DOOR[1] - STAFF_DOOR[0]), STAIR2_WALLS.north.z0), disabled: true };
export const STAFF_LEAF_SHUT: Obstacle = o(STAFF_DOOR[0], STAFF_DOOR[1], STAIR2_WALLS.north.z0, STAIR2_WALLS.north.z1);
/** The studio's leaf: shut across its doorway, or swung in along the room's south side. */
export const STUDIO_LEAF_OPEN: Obstacle = { ...o(STUDIO.x0, STUDIO.x0 + (STUDIO_DOOR[1] - STUDIO_DOOR[0]), STUDIO_DOOR[0] - 0.05, STUDIO_DOOR[0] + 0.08), disabled: true };
export const STUDIO_LEAF_SHUT: Obstacle = o(BACKSTAGE_SIDE.x0, BACKSTAGE_SIDE.x1, STUDIO_DOOR[0], STUDIO_DOOR[1]);

/** A vending machine in the nook beside the building, facing the street, lit. */
export const VENDING = { x0: HALL.x1 + 0.03, x1: HALL.x1 + 1.03, z0: HALL.z0 + 0.05, z1: HALL.z0 + 0.8 };

/** Its walls (the doors open), the stairs' walls, the bar, the PA booth, the
 *  pillar, reception, lockers, the bench, backstage's things, and the gear
 *  on stage. */
export function liveHouseObstacles(): Obstacle[] {
  const { x0, x1, z0, z1 } = HALL;
  const W = STAIR2_WALLS;
  return [
    o(x0, x0 + WALL, z0, z1),
    o(x1 - WALL, x1, z0, z1),
    o(x0, x1, z1 - WALL, z1),
    o(x0, DOOR[0], z0, z0 + WALL),
    o(DOOR[1], x1, z0, z0 + WALL),
    ob(STAIR_END),
    o(PARTITION.x0, HALL_DOOR[0], PARTITION.z0, PARTITION.z1),
    o(HALL_DOOR[1], PARTITION.x1, PARTITION.z0, PARTITION.z1),
    LEAF_OPEN,
    LEAF_SHUT,
    BACKSTAGE_LEAF_OPEN,
    BACKSTAGE_LEAF_SHUT,
    STUDIO_LEAF_OPEN,
    STUDIO_LEAF_SHUT,
    SIDE_LEAF_OPEN,
    SIDE_LEAF_SHUT,
    ob(W.west),
    ob(W.east),
    o(W.south.x0, DRINK_STORE.x1, W.south.z0, W.south.z1),
    o(DRINK_STORE.x1, W.south.x1, W.south.z0, W.south.z1),
    o(DRINK_STORE_WALL.x0, DRINK_STORE_WALL.x1, DRINK_STORE_WALL.z0, DRINK_STORE_DOOR[0]),
    o(DRINK_STORE_WALL.x0, DRINK_STORE_WALL.x1, DRINK_STORE_DOOR[1], DRINK_STORE_WALL.z1),
    ob(FRIDGE),
    ob(W.north),
    o(BACKSTAGE_WALL.x0, BACKSTAGE_DOOR[0], BACKSTAGE_WALL.z0, BACKSTAGE_WALL.z1),
    o(BACKSTAGE_DOOR[1], BACKSTAGE_WALL.x1, BACKSTAGE_WALL.z0, BACKSTAGE_WALL.z1),
    ...SIDE_PIECES.map(ob),
    // The studio: its walls on the hall, its kit, the amps along its east wall.
    ob(STUDIO_WALLS.south),
    ob(STUDIO_WALLS.east),
    o(STUDIO_KIT[0] - 0.5, STUDIO_KIT[0] + 0.6, STUDIO_KIT[1] - 0.72, STUDIO_KIT[1] + 0.2),
    // The amps along its north wall, west of the kit; the guitar on its stand.
    o(STUDIO.x0 + 0.15, STUDIO.x0 + 1.25, STUDIO.z1 - 0.45, STUDIO.z1),
    o(STUDIO.x1 - 0.4, STUDIO.x1, STUDIO.z0, STUDIO.z0 + 0.35),
    // The store's wall along the hall (the second stair's north wall goes on along it).
    o(STORE.x0, STAFF_DOOR[0], STAIR2_WALLS.north.z0, STAIR2_WALLS.north.z1),
    o(STAFF_DOOR[1], STORE.x1, STAIR2_WALLS.north.z0, STAIR2_WALLS.north.z1),
    STAFF_LEAF_OPEN,
    STAFF_LEAF_SHUT,
    // The staff room's things: the desk and its chair, the lockers, the road cases, the shelves.
    o(STAFF_ROOM.x0, STAFF_ROOM.x0 + 0.7, 80.6, 81.9),
    o(-61.6, -60.3, STAFF_ROOM.z0, STAFF_ROOM.z0 + 0.45),
    o(STAFF_ROOM.x0, STAFF_ROOM.x0 + 1.1, 82.7, STAFF_ROOM.z1),
    o(-60.0, -58.4, STAFF_ROOM.z0, STAFF_ROOM.z0 + 0.45),
    o(STAFF_ROOM.x1 - 0.52, STAFF_ROOM.x1, 80.38, 80.92),
    ob(RECEPTION),
    ob(BAR),
    ob(BACKBAR),
    ob(PA_DESK),
    ob(LOCKERS),
    ob(BENCH),
    ob(SOFA),
    // Backstage: the dressing table under its mirror, the rack of clothes.
    o(HALL.x0 + WALL, HALL.x0 + WALL + 0.45, 89.6, 90.9),
    o(-61.3, -60.5, 91.35, BACKSTAGE.z1),
    around([PILLAR.x, PILLAR.z], PILLAR.half),
    around(STAGE_GEAR.kit, 0.6, 0.75),
    around(STAGE_GEAR.keys, 0.3, 0.6),
    ...STAGE_GEAR.amps.map((a) => around(a, 0.25, 0.42)),
    // The PA stacks either side of the stage's front.
    around([STAGE.x1 + 0.4, STAGE.z0 + 0.45], 0.32),
    around([STAGE.x1 + 0.4, STAGE.z1 - 0.4], 0.32),
    around([MANGO_BOX.x, MANGO_BOX.z], MANGO_BOX.w / 2, MANGO_BOX.d / 2),
    ob(VENDING),
    ob(FLOWERBED),
    // The building's hollows no one goes in: behind the stairwell's end wall
    // (under the shop) and the store behind its shut door. Solid, so getting
    // up off a seat can never land anyone in them.
    o(HALL.x0 + WALL, STAIR_END.x0, HALL.z0 + WALL, PARTITION.z1),
  ];
}

/** The walls the third-person camera keeps to your side of: the building's,
 *  the partition, the stairs', backstage's (the doors open), and the
 *  bulkhead where the second stair meets the hall. */
export function liveHouseViewWalls(shut = false, backstage = false, studio = true, side = false, staff = true): ViewWall[] {
  const { x0, x1, z0, z1 } = HALL;
  const top = G + BUILDING.height;
  const wall = (b: { x0: number; x1: number; z0: number; z1: number }, y0: number, y1: number): ViewWall => ({ rect: r(b.x0, b.x1, b.z0, b.z1), y0, y1 });
  const W = STAIR2_WALLS;
  return [
    wall({ x0, x1: x0 + WALL, z0, z1 }, FLOOR_Y, top),
    wall({ x0: x1 - WALL, x1, z0, z1 }, FLOOR_Y, top),
    wall({ x0, x1, z0: z1 - WALL, z1 }, FLOOR_Y, top),
    wall({ x0, x1: STREET_OPENING.x0, z0, z1: z0 + WALL }, FLOOR_Y, top),
    wall({ x0: STREET_OPENING.x0, x1: STREET_OPENING.x1, z0, z1: z0 + WALL }, FLOOR_Y, STREET_OPENING.parapet),
    wall({ x0: STREET_OPENING.x0, x1: STREET_OPENING.x1, z0, z1: z0 + WALL }, STREET_OPENING.lintel, top),
    wall({ x0: STREET_OPENING.x1, x1: DOOR[0], z0, z1: z0 + WALL }, FLOOR_Y, top),
    wall({ x0: DOOR[1], x1, z0, z1: z0 + WALL }, FLOOR_Y, top),
    wall({ x0: DOOR[0], x1: DOOR[1], z0, z1: z0 + WALL }, G + 2.4, top),
    wall({ x0: DOOR[0], x1: DOOR[1], z0, z1: z0 + WALL }, FLOOR_Y, G),
    wall(STAIR_END, FLOOR_Y, SHAFT_TOP),
    wall({ x0: PARTITION.x0, x1: HALL_DOOR[0], z0: PARTITION.z0, z1: PARTITION.z1 }, FLOOR_Y, SHAFT_TOP),
    wall({ x0: HALL_DOOR[1], x1: PARTITION.x1, z0: PARTITION.z0, z1: PARTITION.z1 }, FLOOR_Y, SHAFT_TOP),
    wall({ x0: HALL_DOOR[0], x1: HALL_DOOR[1], z0: PARTITION.z0, z1: PARTITION.z1 }, shut ? FLOOR_Y : LANDING_Y + HALL_DOOR_HEIGHT, SHAFT_TOP),
    wall({ x0: HALL_DOOR[0], x1: HALL_DOOR[1], z0: PARTITION.z0, z1: PARTITION.z1 }, FLOOR_Y, LANDING_Y),
    wall(W.west, FLOOR_Y, STAIR2_TOP),
    wall(W.east, FLOOR_Y, STAIR2_TOP),
    wall({ ...W.south, x1: DRINK_STORE.x1 }, FLOOR_Y, STAIR2_TOP),
    wall({ ...W.south, x0: DRINK_STORE.x1 }, CEILING_Y, STAIR2_TOP),
    wall({ ...W.north, x1: STAIR2.x1 }, FLOOR_Y, STAIR2_TOP),
    wall({ ...W.north, x0: STAIR2.x1 }, CEILING_Y, STAIR2_TOP),
    wall({ x0: STORE.x0, x1: STAFF_DOOR[0], z0: W.north.z0, z1: W.north.z1 }, FLOOR_Y, CEILING_Y),
    wall({ x0: STAFF_DOOR[1], x1: STORE.x1, z0: W.north.z0, z1: W.north.z1 }, FLOOR_Y, CEILING_Y),
    wall({ x0: STAFF_DOOR[0], x1: STAFF_DOOR[1], z0: W.north.z0, z1: W.north.z1 }, staff ? FLOOR_Y : FLOOR_Y + 2.05, CEILING_Y),
    wall({ x0: STAIR2.footX - 0.15, x1: STAIR2.footX, z0: STAIR2.turnZ, z1: STAIR2.turnZ1 }, CEILING_Y, STAIR2_TOP),
    wall({ x0: BACKSTAGE_WALL.x0, x1: BACKSTAGE_DOOR[0], z0: BACKSTAGE_WALL.z0, z1: BACKSTAGE_WALL.z1 }, FLOOR_Y, CEILING_Y),
    wall({ x0: BACKSTAGE_DOOR[1], x1: BACKSTAGE_WALL.x1, z0: BACKSTAGE_WALL.z0, z1: BACKSTAGE_WALL.z1 }, FLOOR_Y, CEILING_Y),
    wall({ x0: BACKSTAGE_DOOR[0], x1: BACKSTAGE_DOOR[1], z0: BACKSTAGE_WALL.z0, z1: BACKSTAGE_WALL.z1 }, backstage ? FLOOR_Y : STAGE_Y + BACKSTAGE_DOOR_HEIGHT, CEILING_Y),
    ...SIDE_PIECES.map((b) => wall(b, FLOOR_Y, CEILING_Y)),
    wall({ ...BACKSTAGE_SIDE, z0: STUDIO_DOOR[0], z1: STUDIO_DOOR[1] }, studio ? FLOOR_Y : STAGE_Y + STUDIO_DOOR_HEIGHT, CEILING_Y),
    wall({ ...BACKSTAGE_SIDE, z0: SIDE_DOOR[0], z1: SIDE_DOOR[1] }, side ? FLOOR_Y : STAGE_Y + STUDIO_DOOR_HEIGHT, CEILING_Y),
    wall(STUDIO_WALLS.south, FLOOR_Y, CEILING_Y),
    wall(STUDIO_WALLS.east, FLOOR_Y, CEILING_Y),
  ];
}

/** Where the ground opens: over the first stair's flight and reception's
 *  landing, and over the second stair's shaft (the street landing is at
 *  street level). */
export const liveHouseHoles = (): Rect[] => [r(STAIR.x0, STAIR.top, STAIR.z0, STAIR.z1), r(STAIR2_WALLS.west.x0, STAIR2.footX, PARTITION.z1, STAIR2_WALLS.north.z1)];

/** Backstage and the studio off it (at the stage's height, their doorways too), the stage, the first
 *  stair, the door's threshold, the second stair, the basement's floor. */
export const liveHouseFloors = (): WorldFloor[] => [
  { rect: r(BACKSTAGE_DOOR[0], BACKSTAGE_DOOR[1], BACKSTAGE_WALL.z0, BACKSTAGE_WALL.z1), height: STAGE_Y },
  { rect: r(BACKSTAGE.x0, BACKSTAGE.x1, BACKSTAGE.z0, BACKSTAGE.z1), height: STAGE_Y },
  { rect: r(BACKSTAGE_SIDE.x0, STUDIO.x0 + 0.01, STUDIO_DOOR[0], STUDIO_DOOR[1]), height: STAGE_Y },
  { rect: r(BACKSTAGE_SIDE.x0, BACKSTAGE_SIDE.x1 + 0.01, SIDE_DOOR[0], SIDE_DOOR[1]), height: STAGE_Y },
  { rect: r(SIDE_STEPS.x0, SIDE_STEPS.x1, SIDE_STEPS.z0, SIDE_STEPS.z1), height: (x) => sideStepHeight(x) },
  { rect: r(STUDIO.x0, STUDIO.x1, STUDIO.z0, STUDIO.z1), height: STAGE_Y },
  { rect: r(STAGE.x0, STAGE.x1, STAGE.z0, STAGE.z1), height: STAGE_Y },
  { rect: r(STAIR.x0, STAIR.x1, STAIR.z0, STAIR.z1), height: (x) => stairHeight(x) },
  { rect: r(HALL_DOOR[0], HALL_DOOR[1], PARTITION.z0, PARTITION.z1 + 0.01), height: LANDING_Y },
  { rect: r(STAIR2.x0, STAIR2.footX, PARTITION.z1, STAIR2.turnZ1), height: (x) => stair2Height(x), holds: (x, z) => x < STAIR2.x1 || z >= STAIR2.turnZ },
  { rect: r(HALL.x0 + WALL, HALL.x1 - WALL, HALL.z0 + WALL, HALL.z1 - WALL), height: FLOOR_Y },
];

/** Ceilings, for the camera (the first that holds a point is its limit): the
 *  stairwell's, the second stair's shaft, the basement's; then the building
 *  over all of it, for the rain. */
export const liveHouseCeilings = (): { rect: Rect; height: number }[] => [
  // The stairwell's flat ceiling, at the street landing's; the second stair's, its lid.
  { rect: r(STAIR.x0, STAIR.x1, STAIR.z0, STAIR.z1), height: G + STAIR_CEILING_OVER - 0.25 },
  { rect: r(STAIR2.x0, STAIR2.x1, PARTITION.z1, STAIR2.turnZ1), height: STAIR2_TOP - 0.25 },
  { rect: r(STAIR2.x1, STAIR2.footX, STAIR2.turnZ, STAIR2.turnZ1), height: STAIR2_TOP - 0.25 },
  // (Under the ducts and the truss: up among them the camera looked stuck to the ceiling.)
  { rect: r(HALL.x0 + WALL, HALL.x1 - WALL, HALL.z0 + WALL, HALL.z1 - WALL), height: CEILING_Y - 0.6 },
  { rect: r(HALL.x0, HALL.x1, HALL.z0, HALL.z1), height: G + BUILDING.height },
];

/** The doors as the scene last saw them, for sound. */
const doors = { hall: false, backstage: false, studio: true, side: false };
export function setLiveHouseDoors(hall: boolean, backstage: boolean, studio: boolean, side = false) {
  doors.hall = hall;
  doors.backstage = backstage;
  doors.studio = studio;
  doors.side = side;
}
/** Its rooms for sound: everything past the hall's door, backstage past
 *  its own, the studio past its. The stairwell is open to the street, so
 *  it is outdoors. */
export function liveHouseRoomAt(x: number, z: number): "livehouse" | "livehouse-backstage" | "livehouse-studio" | null {
  if (!(x > HALL.x0 && x < HALL.x1 && z > PARTITION.z0 && z < HALL.z1)) return null;
  if (x > BACKSTAGE_SIDE.x0 + WALL / 2 && x < STUDIO.x1 && z > STUDIO.z0) return "livehouse-studio";
  if (x < BACKSTAGE.x1 && z > BACKSTAGE_WALL.z0) return "livehouse-backstage";
  return "livehouse";
}
/**
 * How many walls its doors make: the hall's door, open, still leaves the
 * band around a corner and up a stair from the street (one); shut, two.
 * Backstage has two doors (from the stage, from the hall): either open,
 * no wall at all; both shut, one more. The studio is
 * soundproofed: shut, it all but holds the practice in (two walls more).
 */
export function liveHouseSoundWalls(a: string, b: string): number | undefined {
  const pair = (p: string, q: string) => (a === p && b === q) || (a === q && b === p);
  const hall = doors.hall ? 2 : 1;
  const back = doors.backstage && doors.side ? 1 : 0;
  const studio = doors.studio ? 2 : 0;
  if (pair("livehouse", "outside")) return hall;
  if (pair("livehouse-backstage", "livehouse")) return back;
  if (pair("livehouse-backstage", "outside")) return hall + back;
  if (pair("livehouse-studio", "livehouse-backstage")) return studio;
  if (pair("livehouse-studio", "livehouse")) return studio + back;
  if (pair("livehouse-studio", "outside")) return studio + back + hall;
  return undefined;
}

/** No trees on it, or between it and the road. */
export const liveHouseClearings = (): Rect[] => [r(HALL.x0 - 3, HALL.x1 + 3, HALL.z0 - 2, HALL.z1 + 3)];

/** Seats: reception's stool (facing the stair), the bar's stools (facing
 *  the bar), the bench under the clock (facing the hall), and backstage's
 *  sofa (facing the room). An avatar at yaw y faces (−sin y, −cos y). */
export function liveHouseSeats(): Seat[] {
  const stool = FLOOR_Y + STOOL_HEIGHT - SEAT_HEIGHT;
  const benchY = FLOOR_Y + 0.46 - SEAT_HEIGHT;
  const sofaY = STAGE_Y + 0.44 - SEAT_HEIGHT;
  const sofaZ = (SOFA.z0 + SOFA.z1) / 2 - 0.05;
  return [
    { id: "livehouse-reception", position: [RECEPTION_STOOL[0], LANDING_Y + 0.66 - SEAT_HEIGHT, RECEPTION_STOOL[1]], rotationY: -Math.PI / 2, label: "Reception", surfaceHeight: 0.66, exit: RECEPTION_EXIT },
    ...BAR_STOOLS.map(([x, z], i): Seat => ({ id: `livehouse-bar-${i}`, position: [x, stool, z], rotationY: 0, label: "Bar stool", surfaceHeight: STOOL_HEIGHT })),
    ...[-56.1, -55.05, -54.0].map((x, i): Seat => ({ id: `livehouse-bench-${i}`, position: [x, benchY, (BENCH.z0 + BENCH.z1) / 2], rotationY: 0, label: "Bench", surfaceHeight: 0.46 })),
    ...[-62.75, -61.85].map((x, i): Seat => ({ id: `livehouse-sofa-${i}`, position: [x, sofaY, sofaZ], rotationY: 0, label: "Backstage sofa", surfaceHeight: 0.44 })),
  ];
}

/** The light switches beside the PA booth: each its group of lights, kept by
 *  the room (on unless someone switched it off). */
export const LIGHT_GROUPS = [
  { key: "light.seilter.stage", en: "Stage lights", ja: "ステージ照明" },
  { key: "light.seilter.house", en: "House lights", ja: "客席照明" },
  { key: "light.seilter.bar", en: "Bar", ja: "バー" },
  { key: "light.seilter.pa", en: "PA booth", ja: "PAブース" },
  { key: "light.seilter.signs", en: "Signs inside", ja: "店内サイン" },
  { key: "light.seilter.outside", en: "Outside: signs and door", ja: "外:看板と入口" },
] as const;
export type LightGroup = (typeof LIGHT_GROUPS)[number]["key"];
export const lightOn = (state: Record<string, unknown>, key: LightGroup) => state[key] !== false;
