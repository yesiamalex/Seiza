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
import { ride } from "../../../src/addons/exer/ride";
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
  /** Up on the dish's deck (reached by its ladder; off its edge, you're back on the ground). */
  private up = false;
  /** Where the walker stood last, for a rover that mustn't go in. */
  private last: [number, number] | null = null;
  snapshot(): () => void {
    const { up, last } = this;
    return () => {
      this.setUp(up);
      this.last = last;
    };
  }
  private setUp(up: boolean) {
    if (up === this.up) return;
    this.up = up;
    // Up on the deck, the tripod's legs are below you, not in your way.
    for (const leg of LEG_OBSTACLES) leg.disabled = up;
  }
  private height(x: number, z: number, step: boolean): number {
    const ground = heightAt(x, z);
    const climb = ladderAt(x, z);
    if (climb !== null) {
      if (step) this.setUp(climb > 0.8);
      return ground + (DECK.y - ground) * climb;
    }
    const deck = onDeck(x, z);
    if (step && !deck) this.setUp(false);
    if (this.up && deck) return DECK.y;
    // Floors laid over the ground: a dome's decking, an airlock's, the hut's.
    return Math.max(ground, floorOver(x, z));
  }
  /** The roof over (x, z): a dome's shell (a sphere, lower toward its
   *  wall), an airlock's arch, the hut's ceiling. In a sixth of Earth's
   *  gravity a jump goes over seven metres up, out through all of them. */
  ceilingAt(x: number, z: number): number {
    if (Math.abs(x - HUT.x) < HUT.w / 2 && Math.abs(z - HUT.z) < HUT.d / 2) return HUT_FLOOR + HUT.h - 0.05;
    for (const dome of DOMES) {
      const d = Math.hypot(x - dome.x, z - dome.z);
      if (d < dome.r) return Math.sqrt(dome.r * dome.r - d * d) - 0.12;
      const along = (x - dome.x) * Math.sin(dome.door) + (z - dome.z) * Math.cos(dome.door);
      const across = (x - dome.x) * Math.cos(dome.door) - (z - dome.z) * Math.sin(dome.door);
      if (along > dome.r - 0.3 && along < dome.r + AIRLOCK.length && Math.abs(across) < AIRLOCK.radius)
        return 1.1 + Math.sqrt(Math.max(0, AIRLOCK.radius * AIRLOCK.radius - across * across)) - 0.08;
    }
    return Infinity;
  }
  constrain(position: THREE.Vector3): number {
    const r = Math.hypot(position.x, position.z);
    if (r > WALK_R) {
      position.x *= WALK_R / r;
      position.z *= WALK_R / r;
    }
    // On the deck, its railing holds you in: the one way off is the ladder.
    if (this.up) {
      const dx = position.x - ANTENNA.x;
      const dz = position.z - ANTENNA.z;
      const d = Math.hypot(dx, dz);
      const inGap = Math.abs(Math.atan2(dz, dx)) < DECK_GAP && Math.abs(dz) < LADDER.half;
      const edge = DECK.r - 0.32;
      if (d > edge && !inGap) {
        position.x = ANTENNA.x + (dx / d) * edge;
        position.z = ANTENNA.z + (dz / d) * edge;
      }
    }
    // A dome's wall is sealed all round but its doorway: going from inside
    // to out (or out to in) anywhere else, you're held at the wall on the
    // side you were. Its collision is a ring of thin panels, and a long
    // step or a slow frame could carry you over one's middle and out.
    // (A jump further than a step is a warp or a teleport, not a walk through it.)
    if (this.last && Math.hypot(position.x - this.last[0], position.z - this.last[1]) < 2.5) {
      for (const dome of DOMES) {
        const wasIn = Math.hypot(this.last[0] - dome.x, this.last[1] - dome.z) < dome.r - 0.1;
        const dx = position.x - dome.x;
        const dz = position.z - dome.z;
        const d = Math.hypot(dx, dz);
        const isIn = d < dome.r - 0.1;
        if (wasIn === isIn || d < 1e-6) continue;
        const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - dome.door), Math.cos(Math.atan2(dx, dz) - dome.door)));
        if (off < doorHalf(dome)) continue;
        const keep = wasIn ? dome.r - 0.45 : dome.r + 0.35;
        position.x = dome.x + (dx / d) * keep;
        position.z = dome.z + (dz / d) * keep;
      }
    }
    // An airlock's tube, the same: in it, you stay in it but through its
    // ends; outside, you don't come in through its sides. Its side walls are
    // thin, and a running jump could clear one's middle in a frame.
    if (this.last && Math.hypot(position.x - this.last[0], position.z - this.last[1]) < 2.5) {
      for (const dome of DOMES) {
        const frame = (px: number, pz: number) => ({
          along: (px - dome.x) * Math.sin(dome.door) + (pz - dome.z) * Math.cos(dome.door),
          across: (px - dome.x) * Math.cos(dome.door) - (pz - dome.z) * Math.sin(dome.door),
        });
        const was = frame(this.last[0], this.last[1]);
        const now = frame(position.x, position.z);
        const inTube = (f: { along: number; across: number }) => f.along > dome.r - 0.2 && f.along < dome.r + AIRLOCK.length - 0.2;
        if (!inTube(was) || !inTube(now)) continue;
        const wasIn = Math.abs(was.across) < AIRLOCK.radius;
        const isIn = Math.abs(now.across) < AIRLOCK.radius;
        if (wasIn === isIn) continue;
        const keep = Math.sign(now.across) * (wasIn ? AIRLOCK.radius - 0.35 : AIRLOCK.radius + 0.35);
        position.x = dome.x + Math.sin(dome.door) * now.along + Math.cos(dome.door) * keep;
        position.z = dome.z + Math.cos(dome.door) * now.along - Math.sin(dome.door) * keep;
      }
    }
    // A rover doesn't fit through an airlock, into a dome, or up a ladder:
    // driving one, those are walls.
    if (ride.get().vehicle === "rover" && this.last && (floorOver(position.x, position.z) > 0 || ladderAt(position.x, position.z) !== null)) {
      position.x = this.last[0];
      position.z = this.last[1];
    }
    this.last = [position.x, position.z];
    return this.height(position.x, position.z, true);
  }
  /**
   * Keeps a third-person camera in the room you're in: a dome, an airlock's
   * tunnel, the control hut. Let out through a dome's shell, the camera
   * looked back at its outside, white, and you vanished behind it every
   * time it swung past the wall as you walked: the flicker indoors.
   */
  limitView(from: THREE.Vector3, camera: THREE.Vector3): void {
    const dx = camera.x - from.x;
    const dy = camera.y - from.y;
    const dz = camera.z - from.z;
    // How far along from→camera it may go, 0 to 1.
    let keep = 1;
    const dome = DOMES.find((d) => Math.hypot(from.x - d.x, from.z - d.z) < d.r - 0.1);
    if (dome) {
      // Inside its sphere (centred on the ground), a little short of the shell.
      const R = dome.r - 0.35;
      const px = from.x - dome.x;
      const pz = from.z - dome.z;
      const a = dx * dx + dy * dy + dz * dz;
      const b = px * dx + from.y * dy + pz * dz;
      const c = px * px + from.y * from.y + pz * pz - R * R;
      if (a > 1e-9 && c < 0) keep = Math.min(keep, (-b + Math.sqrt(b * b - a * c)) / a);
    } else {
      // In a box: an airlock's tunnel (along and across its door's axis), or the hut.
      const inBox = (cx: number, cz: number, yaw: number, halfAlong: number, halfAcross: number, top: number, open: boolean) => {
        const s = Math.sin(yaw);
        const co = Math.cos(yaw);
        const along = (x: number, z: number) => (x - cx) * s + (z - cz) * co;
        const across = (x: number, z: number) => (x - cx) * co - (z - cz) * s;
        const fa = along(from.x, from.z);
        const fc = across(from.x, from.z);
        if (Math.abs(fa) > halfAlong || Math.abs(fc) > halfAcross) return;
        const da = along(camera.x, camera.z) - fa;
        const dc = across(camera.x, camera.z) - fc;
        const limit = (p: number, d: number, half: number) => (d > 1e-9 ? (half - p) / d : d < -1e-9 ? (-half - p) / d : Infinity);
        keep = Math.min(keep, limit(fc, dc, halfAcross), dy > 1e-9 ? (top - from.y) / dy : Infinity);
        // Along a tunnel the ends are open doors: the camera may look out of them.
        if (open) keep = Math.min(keep, limit(fa, da, halfAlong + 0.6));
        else keep = Math.min(keep, limit(fa, da, halfAlong));
      };
      for (const d of DOMES) {
        const mid = d.r + AIRLOCK.length / 2 - 0.1;
        inBox(d.x + Math.sin(d.door) * mid, d.z + Math.cos(d.door) * mid, d.door, AIRLOCK.length / 2 + 0.15, AIRLOCK.radius - 0.25, 2.1, true);
      }
      inBox(HUT.x, HUT.z, 0, HUT.d / 2 - 0.1, HUT.w / 2 - 0.25, HUT_FLOOR + HUT.h - 0.3, false);
    }
    if (keep < 1) {
      keep = Math.max(0, keep);
      camera.set(from.x + dx * keep, from.y + dy * keep, from.z + dz * keep);
    }
  }
  floorAt(x: number, z: number): number {
    return this.height(x, z, false);
  }
  isWalkable(x: number, z: number): boolean {
    return Math.hypot(x, z) <= WALK_R;
  }
  place(x: number, y: number, z: number): number {
    this.setUp(onDeck(x, z) && y > DECK.y - 0.6);
    this.last = [x, z];
    return this.height(x, z, false);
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
/** Half the angle of a dome's doorway, measured on its wall: as wide as
 *  its airlock's tube and no wider. (DOOR_ANGLE, a fixed 0.42 rad, left a
 *  metre or more of open wall either side of the tube to walk through.) */
export const doorHalf = (dome: { r: number }) => Math.asin(Math.min(0.95, (AIRLOCK.radius + 0.08) / dome.r));
export const AIRLOCK = { length: 3, radius: 1.3 };

export const LANDER = { x: -17, z: 3 };
/** Where the rover is parked (ahead is +z turned by heading), and is again once its driver gets out. */
export const ROVER_HOME = { x: -6, z: 11, heading: 0.5 };
/** Its home, by its old name (the guide's directions, the tracks it left). */
export const ROVER = ROVER_HOME;
/** Its collision while parked (Rover.tsx switches it off while it's out). */
export const ROVER_OBSTACLE: Obstacle = { x: ROVER_HOME.x, z: ROVER_HOME.z, halfX: 1.1, halfZ: 1.7, rotationY: ROVER_HOME.heading };
export const SOLAR = { x: 17, z: 11 };
export const ANTENNA = { x: -13, z: -15 };
export const FLAG = { x: 6, z: 6 };
/** The habitat's table, and its four seats round it. */
export const TABLE = { x: 0, z: -11.5 };
export const ARRIVAL = { x: 0, z: 14 };
/** The welcome sign, between the arrival and the base: its middle and its turn. */
export const WELCOME = { x: 3.4, z: 9.6, yaw: -0.3 };
/** In the greenhouse, between its airlock and its beds: a research bench
 *  with two stools on the north side. (Its door faces −x, so it sits just
 *  inside it.) And a bench to sit and look at the plants, back to the wall
 *  beside the gear rack (not in front of it): `angle` round the dome from
 *  its door's side, its middle, and the way along it. */
export const GH_TABLE = { x: 15 - 2.6, z: -6 - 2.4 };
export const GH_BENCH = (() => {
  // The rack is at the door + 0.62 rad (RACK_OFF); half a metre past its end.
  const angle = -Math.PI / 2 + 0.62 + 0.52;
  const d = 5 - 0.85;
  return { angle, x: 15 + Math.sin(angle) * d, z: -6 + Math.cos(angle) * d, along: [Math.cos(angle), -Math.sin(angle)] as [number, number] };
})();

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
    // Walled all round but for the doorway, which is exactly the tube's
    // width: whole segments where they fit, a short one either side of the
    // door filling what's left to the tube's side.
    const half = doorHalf(dome);
    const n = Math.round(dome.r * 4);
    const step = (Math.PI * 2 - half * 2) / n;
    for (let i = 0; i < n; i++) {
      const a = dome.door + half + (i + 0.5) * step;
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
  list.push(ROVER_OBSTACLE);
  list.push({ x: TABLE.x, z: TABLE.z, halfX: 0.75, halfZ: 0.75, rotationY: 0 });
  // Out on the regolith: the solar array (its posts, and room under its
  // panels for nobody's head), the flag's pole, the welcome sign.
  for (let k = 0; k < 3; k++) list.push({ x: SOLAR.x + (k - 1) * 3.2, z: SOLAR.z, halfX: 1.25, halfZ: 0.75, rotationY: 0 });
  list.push({ x: FLAG.x, z: FLAG.z, halfX: 0.14, halfZ: 0.14, rotationY: 0 });
  list.push({ x: WELCOME.x, z: WELCOME.z, halfX: 1.8, halfZ: 0.12, rotationY: WELCOME.yaw });
  // The greenhouse's research bench (its bench to sit on is low enough to step past).
  list.push({ x: GH_TABLE.x, z: GH_TABLE.z, halfX: 0.65, halfZ: 0.38, rotationY: 0 });
  // The airlocks' doors, shared: AirlockDoors opens them (disabled while open).
  list.push(...DOOR_OBSTACLES, ...rockObstacles(), ...furnitureObstacles(), ...stationObstacles());
  return list;
}

/** The habitat's bunks (round its wall, the angle from its door): both berths
 *  of each a bed to lie in. Well round from the doorway, to your right as
 *  you face the door from inside, so the way in stays clear. */
export const BUNKS = [Math.PI * 1.55, Math.PI * 1.75];
export const BUNK_TOP = 0.505;
/** How much higher the upper berth's mattress is (Base: frames at 0.3 and 1.25). */
export const BUNK_RISE = 0.95;
/** Along a bunk (its feet end), and where its pillow is. */
export function bunk(a: number) {
  const [x, z] = domePoint(DOMES[0], a, DOMES[0].r - 1.3);
  const along: [number, number] = [Math.cos(a), -Math.sin(a)];
  return { x, z, along, pillow: [x - along[0] * 0.75, z - along[1] * 0.75] as [number, number] };
}

/** Seats: round the habitat's table, the control hut's chair, and the bunks to lie in (the rover's are its own, Rover.tsx). */
export function moonSeats(): Seat[] {
  const seats: Seat[] = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const x = TABLE.x + Math.sin(a) * 1.25;
    const z = TABLE.z + Math.cos(a) * 1.25;
    // Facing the table: an avatar at yaw y faces (−sin y, −cos y).
    return { id: `moon-table-${i}`, position: [x, 0, z] as [number, number, number], rotationY: a, label: "Habitat seat" };
  });
  seats.push({ id: "moon-hut-chair", position: [HUT_CHAIR.x, 0, HUT_CHAIR.z], rotationY: 0, label: "Control seat" });
  // A swivel chair at each of the habitat's consoles, facing it (outward).
  HAB_CONSOLES.forEach((a, i) => {
    const [x, z] = domePoint(DOMES[0], a, DOMES[0].r - 1.75);
    seats.push({ id: `moon-console-${i}`, position: [x, 0, z], rotationY: a + Math.PI, label: "Console chair" });
  });
  // The greenhouse: two stools at the research bench (facing it, north), two
  // places on the bench facing into the dome, its beds.
  for (const dx of [-0.35, 0.35]) seats.push({ id: `moon-gh-stool-${dx > 0 ? 1 : 0}`, position: [GH_TABLE.x + dx, 0, GH_TABLE.z + 0.75], rotationY: 0, label: "Research stool" });
  for (const d of [-0.4, 0.4]) seats.push({ id: `moon-gh-bench-${d > 0 ? 1 : 0}`, position: [GH_BENCH.x + GH_BENCH.along[0] * d, 0, GH_BENCH.z + GH_BENCH.along[1] * d], rotationY: GH_BENCH.angle, label: "Greenhouse bench" });
  BUNKS.forEach((a, i) => {
    const b = bunk(a);
    // Feet toward the bunk's far end: an avatar at yaw y faces (−sin y, −cos y).
    const yaw = Math.atan2(-b.along[0], -b.along[1]);
    const hips: [number, number] = [b.pillow[0] + b.along[0] * LIE_HIPS_FROM_PILLOW, b.pillow[1] + b.along[1] * LIE_HIPS_FROM_PILLOW];
    const exit = domePoint(DOMES[0], a, DOMES[0].r - 2.5);
    seats.push(bedSeat(`moon-bunk-${i}`, hips, BUNK_TOP, yaw, "Bunk", exit));
    seats.push(bedSeat(`moon-bunk-up-${i}`, hips, BUNK_TOP + BUNK_RISE, yaw, "Upper bunk", exit));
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
/** The sky's things are kept within 235 m (a headset may draw no further than 260), each sized for that distance so it looks the same; drawn first, behind everything, as a skybox is. */
export const EARTH = { distance: 215, elevation: 0.42, azimuth: -0.25, radius: 8.1 };
export const SKY_R = 235;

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

// --- furniture: where it stands, for its drawing (Base.tsx) and its collision alike -------------

/** The habitat's consoles round its wall (angles from its door), the galley, the lockers. */
export const HAB_CONSOLES = [Math.PI * 0.6, Math.PI * 0.85, Math.PI * 1.15, Math.PI * 1.4];
export const GALLEY_ANGLE = Math.PI * 0.33;
export const LOCKER_ANGLES = [0, 1, 2, 3].map((k) => Math.PI * 0.47 + k * 0.08);
/** Each dome's rack of suits and helmets, just inside: its angle from the door. */
export const RACK_OFF = 0.62;
/** The greenhouse's raised beds (rows across it), its hydroponic rack at the back, its water tank. */
export const BED_ROWS = [-1, 0, 1];

const box = (x: number, z: number, hx: number, hz: number, rotationY = 0): Obstacle => ({ x, z, halfX: hx, halfZ: hz, rotationY });

/** Everything indoors you'd walk into: consoles, galley, lockers, bunks, racks, beds, the hydroponic rack, the tank. */
export function furnitureObstacles(): Obstacle[] {
  const hab = DOMES[0];
  const gh = DOMES[1];
  const list: Obstacle[] = [];
  for (const a of HAB_CONSOLES) list.push(box(...domePoint(hab, a, hab.r - 1.0), 0.65, 0.3, a));
  list.push(box(...domePoint(hab, GALLEY_ANGLE, hab.r - 0.9), 0.8, 0.3, GALLEY_ANGLE));
  for (const a of LOCKER_ANGLES) list.push(box(...domePoint(hab, a, hab.r - 0.55), 0.24, 0.23, a));
  for (const a of BUNKS) list.push(box(...domePoint(hab, a, hab.r - 1.3), 0.45, 1.0, a + Math.PI / 2));
  for (const dome of DOMES) {
    const a = dome.door + RACK_OFF;
    list.push(box(...domePoint(dome, a, dome.r - 0.75), 0.95, 0.28, a + Math.PI));
  }
  for (const row of BED_ROWS) list.push(box(gh.x + 0.6, gh.z + row * 1.45, 1.9, 0.35));
  list.push(box(...domePoint(gh, gh.door + Math.PI, gh.r - 0.7), 0.25, 1.1));
  list.push(box(...domePoint(gh, gh.door + Math.PI * 0.72, gh.r - 0.9), 0.45, 0.45));
  return list;
}

// --- the dish station: a deck up its mast (by ladder), and a control hut you walk into ---------

/** The deck round the dish's mast: its height, its radius. */
export const DECK = { y: 2.2, r: 1.5 };
/** The ladder up to it, on the side toward the base: its foot and its top, and half its width. */
export const LADDER = { foot: ANTENNA.x + DECK.r + 0.7, top: ANTENNA.x + DECK.r - 0.05, z: ANTENNA.z, half: 0.32 };
/** The control hut, west of the dish, its door on the south (+z) side. */
export const HUT = { x: ANTENNA.x - 3.4, z: ANTENNA.z + 0.4, w: 3.0, d: 3.4, h: 2.5, door: 1.1 };
/** Its console along the north wall, its server rack, its chair. */
export const HUT_CONSOLE = { x: HUT.x, z: HUT.z - HUT.d / 2 + 0.45 };
export const HUT_RACK = { x: HUT.x - HUT.w / 2 + 0.4, z: HUT.z + 0.4 };
export const HUT_CHAIR = { x: HUT.x + 0.2, z: HUT.z - 0.35 };

/** How far up the ladder a point is (0 at its foot, 1 at the deck), or null if not on it. */
export function ladderAt(x: number, z: number): number | null {
  if (Math.abs(z - LADDER.z) > LADDER.half || x > LADDER.foot || x < LADDER.top) return null;
  return (LADDER.foot - x) / (LADDER.foot - LADDER.top);
}
export const onDeck = (x: number, z: number) => Math.hypot(x - ANTENNA.x, z - ANTENNA.z) < DECK.r;

/** The station's collision: the hut's walls (its doorway open), console, rack; the dish's mast and feet; the deck's edge left open (you can step off). */
export function stationObstacles(): Obstacle[] {
  const { x, z, w, d, door } = HUT;
  const t = 0.12;
  const front = z + d / 2;
  const side = (w - door) / 2;
  return [
    box(x - w / 2 + t / 2, z, t / 2, d / 2),
    box(x + w / 2 - t / 2, z, t / 2, d / 2),
    box(x, z - d / 2 + t / 2, w / 2, t / 2),
    box(x - w / 2 + side / 2, front - t / 2, side / 2, t / 2),
    box(x + w / 2 - side / 2, front - t / 2, side / 2, t / 2),
    HUT_DOOR_OBSTACLE,
    box(HUT_CONSOLE.x, HUT_CONSOLE.z, 1.0, 0.3),
    box(HUT_RACK.x, HUT_RACK.z, 0.3, 0.45),
    box(ANTENNA.x, ANTENNA.z, 0.18, 0.18),
    ...LEG_OBSTACLES,
  ];
}

/** The hut's door, shut: solid across its doorway until someone comes near (Base's HutDoor opens it). */
export const HUT_DOOR_OBSTACLE: Obstacle = { x: HUT.x, z: HUT.z + HUT.d / 2 - 0.06, halfX: HUT.door / 2, halfZ: 0.08, rotationY: 0 };

/** The tripod's feet: solid on the ground, switched off while you're up on the deck (MoonGround). */
export const LEG_OBSTACLES: Obstacle[] = [0, 1, 2].map((k) => {
  const a = (k / 3) * Math.PI * 2;
  return box(ANTENNA.x + Math.sin(a) * 1.0, ANTENNA.z + Math.cos(a) * 1.0, 0.24, 0.24);
});
/** The railing's opening where the ladder comes up (radians either side of +x). */
export const DECK_GAP = 0.32;
/** The hut's floor: on its plinth, a little over the highest ground under it. */
export const HUT_FLOOR = (() => {
  let top = -Infinity;
  for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) top = Math.max(top, heightAt(HUT.x + (dx * HUT.w) / 2, HUT.z + (dz * HUT.d) / 2));
  return top + 0.14;
})();
/** A floor laid over the ground here, if any: a dome's decking, an airlock's floor, the hut's. 0 where there's none. */
export function floorOver(x: number, z: number): number {
  if (Math.abs(x - HUT.x) < HUT.w / 2 && Math.abs(z - HUT.z) < HUT.d / 2) return HUT_FLOOR;
  for (const dome of DOMES) {
    if (Math.hypot(x - dome.x, z - dome.z) < dome.r - 0.15) return 0.09;
    // Its airlock: along the tube from the wall, within its width.
    const along = (x - dome.x) * Math.sin(dome.door) + (z - dome.z) * Math.cos(dome.door);
    const across = (x - dome.x) * Math.cos(dome.door) - (z - dome.z) * Math.sin(dome.door);
    if (along > dome.r - 0.3 && along < dome.r + AIRLOCK.length - 0.15 && Math.abs(across) < AIRLOCK.radius) return 0.1;
  }
  return 0;
}
