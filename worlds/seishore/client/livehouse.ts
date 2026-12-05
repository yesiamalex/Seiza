// Seilter (セイルター), Nishi-machi's live house: in the basement (B1) of a
// two-storey building on the ring road's north side, across from the
// lantern alley, as so many of Tokyo's small venues are. At street level a
// vintage clothes shop, the venue's door with its sign over it and its
// name down a sign on the corner, the rehearsal studio upstairs. Through
// the door, a stair down along the front wall, flyers and stickers on every
// surface, to the lobby: reception facing you at its end, the lockers on
// your right, and on your left the hall's heavy soundproof door. Then the
// hall: a low black
// ceiling with its ducts, a pillar in the floor, the stage along the back,
// the bar down the east side where Seina-san, who runs it, pours the
// drinks, the PA desk facing the stage. Its own place: no real venue's
// name, look, or people.
//
//        z 86 ─────────────── back wall ──────────────────────
//             │  stage (raised): kit, keys, amps     │     │ backbar
//        z 83.2 ─ stage edge ─────────────────────── │ bar │ Seina
//             │  standing room      ▪ pillar         │     │
//        z 80.6  ─ lobby wall ─▯door▯─┐ (PA desk)            │
//        z 79.75   lobby          └─ partition ──────────────
//             │受付  lockers│ stair, down westward ◂◂◂◂ landing│door
//        z 78 ────────────────── front (south) ──────────────
//          x −64                                           x −50
//        z 77: the ring road's north side
import { SEAT_HEIGHT, type Obstacle, type Rect, type ViewWall, type WorldFloor } from "../../../src/scene/layout";
import { G } from "./plan";

/** The basement room's footprint, and its height, floor to ceiling. */
export const HALL = { x0: -64, x1: -50, z0: 78, z1: 86, height: 3.2 };
export const WALL = 0.2;
/** The basement's floor, a storey under the street. */
export const FLOOR_Y = G - 3.6;
/** Its ceiling's underside (the ground floor's slab over it). */
export const CEILING_Y = FLOOR_Y + HALL.height;
/** The building over it: its height above the street, a storey's. */
export const BUILDING = { height: 7.0, storey: 3.4 };
/** The street door, at the east end of the front (x from, x to). */
export const DOOR: [number, number] = [-51.95, -50.45];
/** The stair: a strip along the inside of the front wall, its landing at
 *  the street door (x from `top` east), its flight descending west to the
 *  lobby at x0, in `steps` steps. */
export const STAIR = { x0: -57.9, x1: HALL.x1 - WALL, z0: HALL.z0 + WALL, z1: 79.6, top: -52.2, steps: 20 };
/** The wall between the stair and the hall, from the basement floor to the ground floor's ceiling. */
export const PARTITION = { x0: STAIR.x0, x1: HALL.x1 - WALL, z0: STAIR.z1, z1: STAIR.z1 + 0.15 };
/** The lobby at the stair's foot: shut off from the hall, as a live house's
 *  is, for the sound. */
export const LOBBY = { x0: HALL.x0 + WALL, x1: STAIR.x0, z0: HALL.z0 + WALL, z1: 80.6 };
/** The lobby's wall to the hall, and its end where it meets the partition. */
export const LOBBY_WALL = { x0: LOBBY.x0, x1: STAIR.x0 + 0.15, z0: LOBBY.z1, z1: LOBBY.z1 + 0.15 };
export const LOBBY_END = { x0: STAIR.x0, x1: STAIR.x0 + 0.15, z0: PARTITION.z0, z1: LOBBY_WALL.z1 };
/** The hall's door: on your left as you come down the stair, a heavy
 *  soundproof door, held open (x from, x to). Its leaf swings out into the
 *  lobby, hinged at its west side. */
export const HALL_DOOR: [number, number] = [-60.6, -59.5];
export const HALL_DOOR_HEIGHT = 2.1;
/** Reception, facing you at the lobby's end as you come down (its counter
 *  across, someone's stool behind); the lockers on your right. */
export const RECEPTION = { x0: -62.75, x1: -62.2, z0: 78.75, z1: 80.05 };
export const LOCKERS = { x0: -61.9, x1: -59.2, z0: HALL.z0 + WALL, z1: HALL.z0 + WALL + 0.4 };
/** The door's leaf, open against nothing, out into the lobby. */
export const DOOR_LEAF = { x0: HALL_DOOR[0] - 0.09, x1: HALL_DOOR[0] - 0.02, z0: LOBBY.z1 - (HALL_DOOR[1] - HALL_DOOR[0]), z1: LOBBY.z1 };
/** The pillar in the floor, holding up the building, posters round it. */
export const PILLAR = { x: -58.7, z: 81.9, half: 0.25 };
/** The stage: along the back, raised. */
export const STAGE = { x0: HALL.x0 + WALL, x1: -55.2, z0: 83.2, z1: HALL.z1 - WALL, height: 0.5 };
/** The bar down the east side, and the backbar shelves behind it. */
export const BAR = { x0: -53.2, x1: -52.6, z0: 80.4, z1: 84.8 };
export const BACKBAR = { x0: HALL.x1 - WALL - 0.45, x1: HALL.x1 - WALL, z0: 80.1, z1: 85.4 };
/** The PA desk, at the back of the standing room, facing the stage. */
export const PA_DESK = { x0: -57.0, x1: -55.4, z0: PARTITION.z1 + 0.2, z1: PARTITION.z1 + 0.85 };
/** Where Seina-san works, behind the bar, facing the room. */
export const SEINA = { at: [-51.7, 82.4] as [number, number], face: [-56, 82.4] as [number, number], y: FLOOR_Y };

/** The stage's floor height. */
export const STAGE_Y = FLOOR_Y + STAGE.height;

/** What's on the stage, each where it stands (x, z), its front toward the room (−z). */
export const STAGE_GEAR = {
  kit: [-59.4, 85.0] as [number, number],
  keys: [-62.6, 84.2] as [number, number],
  guitar: [-57.0, 84.3] as [number, number],
  bass: [-56.1, 84.6] as [number, number],
  mics: [
    [-60.6, 83.75],
    [-58.2, 83.75],
    [-56.6, 83.75],
  ] as [number, number][],
  /** Amps against the back wall: guitar stack, bass rig. */
  amps: [
    [-57.6, 85.4],
    [-55.9, 85.4],
  ] as [number, number][],
};

/** A cardboard mango box, in the stage's back corner behind the keys: somewhere for the shy to hide. */
export const MANGO_BOX = { x: -63.35, z: 85.35, w: 0.55, d: 0.42, h: 0.42 };

/** The stair's floor at x: the landing at the street, then evenly down to the basement. */
export function stairHeight(x: number): number {
  if (x >= STAIR.top) return G;
  const t = Math.max(0, (x - STAIR.x0) / (STAIR.top - STAIR.x0));
  return FLOOR_Y + t * (G - FLOOR_Y);
}

const o = (x0: number, x1: number, z0: number, z1: number): Obstacle => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, halfX: (x1 - x0) / 2, halfZ: (z1 - z0) / 2, rotationY: 0 });
const r = (x0: number, x1: number, z0: number, z1: number): Rect => ({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
const around = ([x, z]: [number, number], hx: number, hz = hx) => o(x - hx, x + hx, z - hz, z + hz);

/** A vending machine in the nook beside the building, facing the street, lit. */
export const VENDING = { x0: HALL.x1 + 0.03, x1: HALL.x1 + 1.03, z0: HALL.z0 + 0.05, z1: HALL.z0 + 0.8 };

/** Its walls (the street door open), the partition, the lobby's wall (its door open), the bar, the PA desk, the pillar, reception, lockers, and the gear on stage. */
export function liveHouseObstacles(): Obstacle[] {
  const { x0, x1, z0, z1 } = HALL;
  return [
    o(x0, x0 + WALL, z0, z1),
    o(x1 - WALL, x1, z0, z1),
    o(x0, x1, z1 - WALL, z1),
    o(x0, DOOR[0], z0, z0 + WALL),
    o(DOOR[1], x1, z0, z0 + WALL),
    o(PARTITION.x0, PARTITION.x1, PARTITION.z0, PARTITION.z1),
    o(LOBBY_WALL.x0, HALL_DOOR[0], LOBBY_WALL.z0, LOBBY_WALL.z1),
    o(HALL_DOOR[1], LOBBY_WALL.x1, LOBBY_WALL.z0, LOBBY_WALL.z1),
    o(LOBBY_END.x0, LOBBY_END.x1, LOBBY_END.z0, LOBBY_END.z1),
    o(DOOR_LEAF.x0, DOOR_LEAF.x1, DOOR_LEAF.z0, DOOR_LEAF.z1),
    o(VENDING.x0, VENDING.x1, VENDING.z0, VENDING.z1),
    o(BAR.x0, BAR.x1, BAR.z0, BAR.z1),
    o(BACKBAR.x0, BACKBAR.x1, BACKBAR.z0, BACKBAR.z1),
    o(PA_DESK.x0, PA_DESK.x1, PA_DESK.z0, PA_DESK.z1),
    o(RECEPTION.x0, RECEPTION.x1, RECEPTION.z0, RECEPTION.z1),
    o(LOCKERS.x0, LOCKERS.x1, LOCKERS.z0, LOCKERS.z1),
    around([PILLAR.x, PILLAR.z], PILLAR.half),
    around(STAGE_GEAR.kit, 0.75, 0.6),
    around(STAGE_GEAR.keys, 0.6, 0.3),
    ...STAGE_GEAR.amps.map((a) => around(a, 0.42, 0.25)),
    // The PA stacks either side of the stage's front.
    around([STAGE.x1 + 0.45, 84.6], 0.35),
    around([MANGO_BOX.x, MANGO_BOX.z], MANGO_BOX.w / 2, MANGO_BOX.d / 2),
  ];
}

/** The stage, a step up; the stair, down from the street; the basement's floor. */
export const liveHouseFloors = (): WorldFloor[] => [
  { rect: r(STAGE.x0, STAGE.x1, STAGE.z0, STAGE.z1), height: STAGE_Y },
  { rect: r(STAIR.x0, STAIR.x1, STAIR.z0, STAIR.z1), height: (x) => stairHeight(x) },
  { rect: r(HALL.x0 + WALL, HALL.x1 - WALL, HALL.z0 + WALL, HALL.z1 - WALL), height: FLOOR_Y },
];

/** Ceilings, for the camera (the first that holds a point is its limit): the
 *  stair's shaft, the basement's; then the building over all of it, for
 *  the rain. */
export const liveHouseCeilings = (): { rect: Rect; height: number }[] => [
  { rect: r(STAIR.x0, STAIR.x1, STAIR.z0, STAIR.z1), height: G + BUILDING.storey - 0.3 },
  { rect: r(HALL.x0 + WALL, HALL.x1 - WALL, HALL.z0 + WALL, HALL.z1 - WALL), height: CEILING_Y - 0.25 },
  { rect: r(HALL.x0, HALL.x1, HALL.z0, HALL.z1), height: G + BUILDING.height },
];

/** The walls the third-person camera keeps to your side of: the building's,
 *  above and below the street (the street door and the hall's door open),
 *  the partition, the lobby's wall, and the stair shaft's end. */
export function liveHouseViewWalls(): ViewWall[] {
  const { x0, x1, z0, z1 } = HALL;
  const top = G + BUILDING.height;
  const wall = (a: number, b: number, c: number, d: number, y0: number, y1: number): ViewWall => ({ rect: r(a, b, c, d), y0, y1 });
  const shaftTop = G + 3.2;
  return [
    wall(x0, x0 + WALL, z0, z1, FLOOR_Y, top),
    wall(x1 - WALL, x1, z0, z1, FLOOR_Y, top),
    wall(x0, x1, z1 - WALL, z1, FLOOR_Y, top),
    wall(x0, DOOR[0], z0, z0 + WALL, FLOOR_Y, top),
    wall(DOOR[1], x1, z0, z0 + WALL, FLOOR_Y, top),
    wall(DOOR[0], DOOR[1], z0, z0 + WALL, G + 2.4, top),
    wall(DOOR[0], DOOR[1], z0, z0 + WALL, FLOOR_Y, G),
    wall(PARTITION.x0, PARTITION.x1, PARTITION.z0, PARTITION.z1, FLOOR_Y, shaftTop),
    wall(LOBBY_WALL.x0, HALL_DOOR[0], LOBBY_WALL.z0, LOBBY_WALL.z1, FLOOR_Y, CEILING_Y),
    wall(HALL_DOOR[1], LOBBY_WALL.x1, LOBBY_WALL.z0, LOBBY_WALL.z1, FLOOR_Y, CEILING_Y),
    wall(HALL_DOOR[0], HALL_DOOR[1], LOBBY_WALL.z0, LOBBY_WALL.z1, FLOOR_Y + HALL_DOOR_HEIGHT, CEILING_Y),
    wall(LOBBY_END.x0, LOBBY_END.x1, LOBBY_END.z0, LOBBY_END.z1, FLOOR_Y, CEILING_Y),
    wall(STAIR.x0 - 0.15, STAIR.x0, STAIR.z0, STAIR.z1, CEILING_Y, shaftTop),
  ];
}

/** Where the ground opens for the stair's flight (the landing is at street level). */
export const liveHouseHoles = (): Rect[] => [r(STAIR.x0, STAIR.top, STAIR.z0, STAIR.z1)];

/** Inside it: its own room for sound (a band inside is muffled out on the road). */
export const liveHouseRoomAt = (x: number, z: number): "livehouse" | null => (x > HALL.x0 && x < HALL.x1 && z > HALL.z0 && z < HALL.z1 ? "livehouse" : null);

/** No trees on it, or between it and the road. */
export const liveHouseClearings = (): Rect[] => [r(HALL.x0 - 3, HALL.x1 + 3, HALL.z0 - 2, HALL.z1 + 3)];

/** Stools along the bar, on the room's side. */
export const BAR_STOOLS: [number, number][] = [81.2, 82.2, 83.2, 84.2].map((z) => [BAR.x0 - 0.45, z]);
export const STOOL_HEIGHT = SEAT_HEIGHT + 0.25;
