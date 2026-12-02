// Seichi (聖地), Nishi-machi's live house: across the ring road's north side
// from the lantern alley, on the flat ground before the mountain. A small
// hall with a stage along the back, standing room before it, a bar down
// the east side where Seina-san, who runs it, pours the drinks, and the PA
// desk by the door. Its own place: no real venue's name, look, or people.
//
//        z 86 ─────────────── back wall ───────────────
//             │  stage (raised): kit, keys, amps    │ PA  │ backbar
//        z 83.2 ─ stage edge ─────────────────────  │     │ Seina
//             │  standing room                      │ bar │
//        z 78 ──door────────── front (south) ─── PA desk ──
//          x −64                                        x −50
//        z 77: the ring road's north side
import { SEAT_HEIGHT, type Obstacle, type Rect, type WorldFloor } from "../../../src/scene/layout";
import { G } from "./plan";

export const HALL = { x0: -64, x1: -50, z0: 78, z1: 86, height: 3.8 };
export const WALL = 0.2;
/** The door, in the front wall (x from, x to). */
export const DOOR: [number, number] = [-62.6, -60.8];
/** The stage: along the back, raised. */
export const STAGE = { x0: HALL.x0 + WALL, x1: -55.2, z0: 83.2, z1: HALL.z1 - WALL, height: 0.5 };
/** The bar down the east side, and the backbar shelves behind it. */
export const BAR = { x0: -53.2, x1: -52.6, z0: 80.2, z1: 84.8 };
export const BACKBAR = { x0: HALL.x1 - WALL - 0.45, x1: HALL.x1 - WALL, z0: 79.6, z1: 85.4 };
/** The PA desk, by the front wall, facing the stage. */
export const PA_DESK = { x0: -57.6, x1: -56.0, z0: HALL.z0 + WALL + 0.25, z1: HALL.z0 + WALL + 0.95 };
/** Where Seina-san works, behind the bar, facing the room. */
export const SEINA = { at: [-51.7, 82.4] as [number, number], face: [-56, 82.4] as [number, number] };

/** The stage's floor height. */
export const STAGE_Y = G + STAGE.height;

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

const o = (x0: number, x1: number, z0: number, z1: number): Obstacle => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, halfX: (x1 - x0) / 2, halfZ: (z1 - z0) / 2, rotationY: 0 });
const r = (x0: number, x1: number, z0: number, z1: number): Rect => ({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
const around = ([x, z]: [number, number], hx: number, hz = hx) => o(x - hx, x + hx, z - hz, z + hz);

/** Its walls (the door open), the bar, the PA desk, and the gear on stage. */
export function liveHouseObstacles(): Obstacle[] {
  const { x0, x1, z0, z1 } = HALL;
  return [
    o(x0, x0 + WALL, z0, z1),
    o(x1 - WALL, x1, z0, z1),
    o(x0, x1, z1 - WALL, z1),
    o(x0, DOOR[0], z0, z0 + WALL),
    o(DOOR[1], x1, z0, z0 + WALL),
    o(BAR.x0, BAR.x1, BAR.z0, BAR.z1),
    o(BACKBAR.x0, BACKBAR.x1, BACKBAR.z0, BACKBAR.z1),
    o(PA_DESK.x0, PA_DESK.x1, PA_DESK.z0, PA_DESK.z1),
    around(STAGE_GEAR.kit, 0.75, 0.6),
    around(STAGE_GEAR.keys, 0.6, 0.3),
    ...STAGE_GEAR.amps.map((a) => around(a, 0.42, 0.25)),
    // The PA stacks either side of the stage's front.
    around([STAGE.x1 + 0.45, 84.6], 0.35),
  ];
}

/** The stage, a step up (you can get up on it). */
export const liveHouseFloors = (): WorldFloor[] => [{ rect: r(STAGE.x0, STAGE.x1, STAGE.z0, STAGE.z1), height: STAGE_Y }];

export const liveHouseCeilings = (): { rect: Rect; height: number }[] => [{ rect: r(HALL.x0 + WALL, HALL.x1 - WALL, HALL.z0 + 0.02, HALL.z1 - 0.02), height: G + HALL.height - 0.3 }];

/** Inside it: its own room for sound (a band inside is muffled out on the road). */
export const liveHouseRoomAt = (x: number, z: number): "livehouse" | null => (x > HALL.x0 && x < HALL.x1 && z > HALL.z0 && z < HALL.z1 ? "livehouse" : null);

/** No trees on it, or between it and the road. */
export const liveHouseClearings = (): Rect[] => [r(HALL.x0 - 3, HALL.x1 + 3, HALL.z0 - 2, HALL.z1 + 3)];

/** Stools along the bar, on the room's side. */
export const BAR_STOOLS: [number, number][] = [81.0, 82.1, 83.2, 84.3].map((z) => [BAR.x0 - 0.45, z]);
export const STOOL_HEIGHT = SEAT_HEIGHT + 0.25;
