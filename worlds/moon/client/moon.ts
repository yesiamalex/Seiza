// Seiza Moon's ground and its base, as numbers: the regolith's height
// anywhere (rolling, cratered, rising to hills toward the horizon, flat
// round the base), where you can walk, and where the base's walls are.
//
//                     ☾ Earth, high over the habitat
//        antenna ◎                      greenhouse ◯ (glass)
//                    habitat ◯ ── its airlock, toward arrival
//        lander ▲            · arrival ·            solar ▤
//                      rover ▭           flag ⚑
import { bedSeat, LIE_HIPS_FROM_PILLOW, SEAT_HEIGHT, type Ground, type Obstacle, type Seat } from "../../../src/scene/layout";
import type * as THREE from "three";

/** How far from the base you can walk, metres. */
export const WALK_R = 110;
/** The base's flat ground: its centre, and how far it reaches. */
const FLAT_R = 30;

/** Craters: centre, radius, depth. None on the base's flat ground. */
export const CRATERS: { x: number; z: number; r: number; d: number }[] = [
  { x: 44, z: 32, r: 12, d: 2.2 },
  { x: -48, z: -34, r: 18, d: 3.0 },
  { x: 22, z: -58, r: 9, d: 1.6 },
  { x: -34, z: 52, r: 7, d: 1.2 },
  { x: 68, z: -22, r: 14, d: 2.4 },
  { x: -74, z: 14, r: 10, d: 1.8 },
  { x: 6, z: 78, r: 16, d: 2.6 },
  { x: 52, z: 70, r: 6, d: 1.0 },
  { x: -60, z: -78, r: 13, d: 2.0 },
  { x: 86, z: 40, r: 8, d: 1.3 },
  { x: -20, z: -92, r: 11, d: 1.9 },
];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A crater's profile at `d` radii from its middle: a bowl, a raised rim, a little ejecta beyond. */
function craterShape(d: number): number {
  const bowl = d < 1 ? -(1 - d * d) : 0;
  const rim = 0.32 * Math.exp(-(((d - 1) / 0.2) ** 2));
  const ejecta = d > 1 ? 0.08 * Math.exp(-(d - 1) * 2.5) : 0;
  return bowl + rim + ejecta;
}

/** The ground's height at (x, z). */
export function heightAt(x: number, z: number): number {
  let h = 0.35 * Math.sin(x * 0.05 + 1.3) * Math.cos(z * 0.043) + 0.25 * Math.sin((x + z) * 0.09) + 0.12 * Math.sin(x * 0.23) * Math.sin(z * 0.19);
  for (const c of CRATERS) {
    const d = Math.hypot(x - c.x, z - c.z) / c.r;
    if (d < 2) h += craterShape(d) * c.d;
  }
  // Hills rising toward the horizon, beyond where you can walk.
  const r = Math.hypot(x, z);
  if (r > 170) h += ((r - 170) / 140) ** 2 * 7 * (0.6 + 0.4 * Math.sin(Math.atan2(z, x) * 5 + 0.7));
  // The base's ground, levelled.
  return h * smooth(FLAT_R - 10, FLAT_R, r);
}

/** Walking on it: anywhere within WALK_R, at the ground's height. */
export class MoonGround implements Ground {
  constrain(position: THREE.Vector3): number {
    const r = Math.hypot(position.x, position.z);
    if (r > WALK_R) {
      position.x *= WALK_R / r;
      position.z *= WALK_R / r;
    }
    return heightAt(position.x, position.z);
  }
  floorAt(x: number, z: number): number {
    return heightAt(x, z);
  }
  isWalkable(x: number, z: number): boolean {
    return Math.hypot(x, z) <= WALK_R;
  }
  place(x: number, _y: number, z: number): number {
    return heightAt(x, z);
  }
}

// --- the base ---------------------------------------------------------------------------------

/** A dome: where it stands, its radius, which way its door faces (radians, 0 toward +z). */
export interface Dome {
  id: "habitat" | "greenhouse";
  x: number;
  z: number;
  r: number;
  door: number;
}
export const DOMES: Dome[] = [
  { id: "habitat", x: 0, z: -10, r: 6.5, door: 0 },
  { id: "greenhouse", x: 15, z: -6, r: 5, door: -Math.PI / 2 },
];
/** How wide a dome's doorway is (radians round it), and its airlock's length out. */
export const DOOR_ANGLE = 0.42;
export const AIRLOCK = { length: 3, radius: 1.3 };

export const LANDER = { x: -17, z: 3 };
export const ROVER = { x: -6, z: 11, heading: 0.5 };
export const SOLAR = { x: 17, z: 11 };
export const ANTENNA = { x: -13, z: -15 };
export const FLAG = { x: 6, z: 6 };
/** The habitat's table, and its four seats round it. */
export const TABLE = { x: 0, z: -11.5 };
export const ARRIVAL = { x: 0, z: 14 };

/** A point `d` metres out from a dome's centre in the direction `angle` (0 toward +z). */
export const domePoint = (dome: Dome, angle: number, d: number): [number, number] => [dome.x + Math.sin(angle) * d, dome.z + Math.cos(angle) * d];

/** Inside a dome, where the air is (out of the airlock, in from the wall): no helmet needed. */
export const insideDome = (x: number, z: number): Dome | null => DOMES.find((d) => Math.hypot(x - d.x, z - d.z) < d.r - 0.35) ?? null;

/** An airlock's two doors: the inner one at the dome's wall, the outer one at the tunnel's mouth, each `d` out from the dome's centre. */
export interface AirlockDoor {
  dome: Dome;
  which: "inner" | "outer";
  d: number;
  x: number;
  z: number;
}
export const AIRLOCK_DOORS: AirlockDoor[] = DOMES.flatMap((dome) =>
  (["inner", "outer"] as const).map((which) => {
    const d = which === "inner" ? dome.r - 0.05 : dome.r + AIRLOCK.length - 0.25;
    const [x, z] = domePoint(dome, dome.door, d);
    return { dome, which, d, x, z };
  })
);
/** How near someone must come for a door to open, metres. */
export const DOOR_REACH = 2.1;
/** A closed door's collision: across the tunnel, its thickness along it. */
export const doorObstacle = (door: AirlockDoor): Obstacle => ({ x: door.x, z: door.z, halfX: AIRLOCK.radius, halfZ: 0.08, rotationY: door.dome.door });

/** The base's collision: each dome's wall (its doorway left open), its airlock's sides, the lander's legs, the rover, the antenna. */
export function moonObstacles(): Obstacle[] {
  const list: Obstacle[] = [];
  for (const dome of DOMES) {
    const n = Math.round(dome.r * 4);
    const step = (Math.PI * 2) / n;
    for (let i = 0; i < n; i++) {
      const a = i * step;
      const off = Math.abs(((a - dome.door + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (off < DOOR_ANGLE + step * 0.3) continue;
      const [x, z] = domePoint(dome, a, dome.r - 0.1);
      list.push({ x, z, halfX: (dome.r * step) / 2 + 0.05, halfZ: 0.15, rotationY: a });
    }
    // The airlock's walls, out from the doorway.
    for (const side of [-1, 1]) {
      const [cx, cz] = domePoint(dome, dome.door, dome.r + AIRLOCK.length / 2 - 0.2);
      const sx = Math.cos(dome.door) * side * AIRLOCK.radius;
      const sz = -Math.sin(dome.door) * side * AIRLOCK.radius;
      list.push({ x: cx + sx, z: cz + sz, halfX: 0.12, halfZ: AIRLOCK.length / 2, rotationY: dome.door });
    }
  }
  for (const [dx, dz] of [
    [1.7, 1.7],
    [-1.7, 1.7],
    [1.7, -1.7],
    [-1.7, -1.7],
  ])
    list.push({ x: LANDER.x + dx, z: LANDER.z + dz, halfX: 0.25, halfZ: 0.25, rotationY: 0 });
  list.push({ x: LANDER.x, z: LANDER.z, halfX: 1.3, halfZ: 1.3, rotationY: 0 });
  list.push({ x: ROVER.x, z: ROVER.z, halfX: 1.1, halfZ: 1.7, rotationY: ROVER.heading });
  list.push({ x: ANTENNA.x, z: ANTENNA.z, halfX: 0.6, halfZ: 0.6, rotationY: 0 });
  list.push({ x: TABLE.x, z: TABLE.z, halfX: 0.75, halfZ: 0.75, rotationY: 0 });
  // The airlocks' doors, shared: AirlockDoors opens them (disabled while open).
  list.push(...DOOR_OBSTACLES, ...rockObstacles());
  return list;
}

/** The habitat's bunks (round its wall, the angle from its door), the lower one of each a bed to lie in. */
export const BUNKS = [Math.PI * 1.7, Math.PI * 1.9];
export const BUNK_TOP = 0.505;
/** Along a bunk (its feet end), and where its pillow is. */
export function bunk(a: number) {
  const [x, z] = domePoint(DOMES[0], a, DOMES[0].r - 1.3);
  const along: [number, number] = [Math.cos(a), -Math.sin(a)];
  return { x, z, along, pillow: [x - along[0] * 0.75, z - along[1] * 0.75] as [number, number] };
}

/** Seats: round the habitat's table, the rover's two, and the bunks to lie in. */
export function moonSeats(): Seat[] {
  const seats: Seat[] = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const x = TABLE.x + Math.sin(a) * 1.25;
    const z = TABLE.z + Math.cos(a) * 1.25;
    // Facing the table: an avatar at yaw y faces (−sin y, −cos y).
    return { id: `moon-table-${i}`, position: [x, 0, z] as [number, number, number], rotationY: a, label: "Habitat seat" };
  });
  const c = Math.cos(ROVER.heading);
  const s = Math.sin(ROVER.heading);
  for (const side of [-1, 1]) {
    const lx = side * 0.42;
    const lz = 0.2;
    seats.push({ id: `moon-rover-${side > 0 ? "r" : "l"}`, position: [ROVER.x + lx * c + lz * s, 0.55, ROVER.z - lx * s + lz * c], rotationY: ROVER.heading + Math.PI, label: "Rover seat", surfaceHeight: SEAT_HEIGHT });
  }
  BUNKS.forEach((a, i) => {
    const b = bunk(a);
    // Feet toward the bunk's far end: an avatar at yaw y faces (−sin y, −cos y).
    const yaw = Math.atan2(-b.along[0], -b.along[1]);
    const hips: [number, number] = [b.pillow[0] + b.along[0] * LIE_HIPS_FROM_PILLOW, b.pillow[1] + b.along[1] * LIE_HIPS_FROM_PILLOW];
    seats.push(bedSeat(`moon-bunk-${i}`, hips, BUNK_TOP, yaw, "Bunk", domePoint(DOMES[0], a, DOMES[0].r - 2.5)));
  });
  return seats;
}

// --- the sky ----------------------------------------------------------------------------------

/** Toward the sun (normalised): low over the plain, from the east, so the craters cast long shadows. */
export const SUN_DIR: [number, number, number] = (() => {
  const v = [0.82, 0.36, 0.44];
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l] as [number, number, number];
})();
/** The Earth: high over the habitat, a little west of north. */
export const EARTH = { distance: 560, elevation: 0.42, azimuth: -0.25, radius: 21 };
export const SKY_R = 650;

/** Each airlock door's collision, one shared object a door, switched off while it's open. */
export const DOOR_OBSTACLES: Obstacle[] = AIRLOCK_DOORS.map(doorObstacle);

/** Boulders strewn over the plain (never on the base's ground): where, how big, how turned. Seeded, so everyone's are the same. */
export const ROCKS: { x: number; z: number; s: number; yaw: number }[] = (() => {
  let seed = 2024;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const out: { x: number; z: number; s: number; yaw: number }[] = [];
  while (out.length < 170) {
    const a = rand() * Math.PI * 2;
    const r = 24 + Math.sqrt(rand()) * (WALK_R + 30 - 24);
    // Mostly pebbles and stones; now and then a boulder.
    const big = rand();
    out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, s: big > 0.94 ? 0.9 + rand() * 0.9 : 0.12 + rand() * 0.45, yaw: rand() * Math.PI * 2 });
  }
  return out;
})();
/** The boulders big enough to walk round. */
export const rockObstacles = (): Obstacle[] => ROCKS.filter((r) => r.s > 0.8).map((r) => ({ x: r.x, z: r.z, halfX: r.s * 0.8, halfZ: r.s * 0.8, rotationY: 0 }));
