/**
 * Where the beach resort's things stand (Resort.tsx, SorbetesCart.tsx), as
 * plain numbers, so a world that adds its own things to the beach (Tulay's
 * cottages and palms) can keep clear of them, and a test can check it does.
 */
import { coastX, PIER, shoreY, type Rect } from "../layout";

/** The sand's height at (x, z). */
export const sandAt = (x: number, z: number) => shoreY(Math.max(0, x - coastX(z)));

/** The loungers: in pairs up the beach, a little up from the water, facing the sea (+x). */
export const LOUNGE_Z = [43.5, 47.5, 56.5, 60.5, 64.5];
export const loungeX = (z: number) => coastX(z) + 4.2;
export const PAIR = [-0.55, 0.55];

/** Where the bangka is tied up (its driver's seat): alongside the pier's north
 *  side, bow to the sea, so the water off the pier's end is clear to cast
 *  into (moored across the end, every cast landed in the boat). Its hull
 *  runs from 0.75 m behind this to 3.45 m ahead. */
export const MOORED: [number, number] = [PIER.x1 - 3.0, PIER.z1 + 2.0];

/** The lifeguard's chair: up on its legs by the water, facing the sea. */
export const LIFEGUARD: [number, number] = [coastX(40) + 8.5, 39.5];
/** Its seat's top, above the sand. */
export const LIFEGUARD_SEAT = 1.85;

/** The kubo, the beach bar at the north end (its sign hangs off the eaves toward the sea). */
export const KUBO: [number, number, number] = [coastX(70) + 2.6, 0, 70.5];
/** Its bar stools: in a row seaward of its counter, their tops this high. */
export const STOOL_DZ = [-0.8, 0, 0.8];
export const STOOL_TOP = 0.745;

/** Isko's sorbetes cart, by the foot of the pier. */
export const CART_Z = 52.6;
export const CART_X = coastX(CART_Z) + 1.6;

/** Tiki torches on the sand (ResortLights.tsx): up the landward side of the
 *  loungers, by the kubo, and either side of the pier's foot. */
export const TORCHES: [number, number][] = [
  ...[41.2, 50.0, 54.5, 67.6].map((z): [number, number] => [coastX(z) + 2.3, z]),
  [PIER.x0 - 0.4, PIER.z0 - 0.45],
  [PIER.x0 - 0.4, PIER.z1 + 0.45],
];

/** Ground each of them takes up, with room round it to walk: what anything
 *  else on the sand must keep out of. */
export function resortFootprints(): Rect[] {
  const box = (x: number, z: number, hx: number, hz: number): Rect => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });
  return [
    // Each pair of loungers under its umbrella (1.35 m round its pole).
    ...LOUNGE_Z.map((z) => box(loungeX(z) - 0.1, z, 1.6, 1.5)),
    // The lifeguard's chair, its legs splayed.
    box(LIFEGUARD[0], LIFEGUARD[1], 0.9, 0.9),
    // The kubo under its eaves, and its stools.
    box(KUBO[0] + 0.1, KUBO[2], 2.0, 2.0),
    // The cart, Isko beside it.
    box(CART_X, CART_Z, 1.4, 1.2),
    // The torches.
    ...TORCHES.map(([x, z]) => box(x, z, 0.35, 0.35)),
    // The pier, from its foot on the sand.
    { minX: PIER.x0 - 0.5, maxX: PIER.x1, minZ: PIER.z0 - 0.3, maxZ: PIER.z1 + 0.3 },
  ];
}
