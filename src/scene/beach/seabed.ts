/**
 * The seabed past the reef, where you dive (Underwater.tsx, SeaLife.tsx,
 * Wreck.tsx): where everything on it lies and the paths the big animals
 * swim, in one place, so the bubbles find the vents and the fish find the
 * wreck. Places are given along the coast (z) and out from the sand's top
 * (d, metres): the bed drops a tenth of a metre for every metre out past
 * the shallows, so 40 m out it's about 2.5 m deep and 55 m out about 4 m.
 */
import { coastX, shoreY } from "../layout";

export type Spot = [number, number];

/** The world x, z of a place `d` metres out from the sand's top at `z`. */
export const out = (z: number, d: number): Spot => [coastX(z) + d, z];
/** The seabed's height under a point. */
export const bedAt = (x: number, z: number) => shoreY(Math.max(0, x - coastX(z)));

/** Big coral heads (bommies): where, and how wide. */
export const BOMMIES = [
  { at: out(42, 40), r: 3.2 },
  { at: out(54, 46), r: 3.6 },
  { at: out(71, 43), r: 3 },
  { at: out(84, 50), r: 3.4 },
  { at: out(33, 51), r: 2.8 },
  { at: out(64, 54), r: 2.6 },
];

/** Meadows of sea grass on the sand between, shallower: where, how wide. */
export const MEADOWS = [
  { at: out(36, 24), r: 4 },
  { at: out(47, 33), r: 5 },
  { at: out(60, 35), r: 4.5 },
  { at: out(76, 31), r: 5 },
  { at: out(90, 38), r: 4 },
];

/** Giant clams (taklobo), each turned its own way. */
export const CLAMS: { at: Spot; turn: number; size: number }[] = [
  { at: out(45, 43), turn: 0.4, size: 1 },
  { at: out(51, 49), turn: 2.1, size: 0.8 },
  { at: out(67, 47), turn: 4.2, size: 1.15 },
  { at: out(73, 40), turn: 1.2, size: 0.75 },
  { at: out(80, 46), turn: 5.3, size: 0.95 },
  { at: out(38, 47), turn: 3.1, size: 0.85 },
];

/** Anemones, each with its clownfish. */
export const ANEMONES: Spot[] = [out(43.5, 38.2), out(55.5, 44), out(69.5, 41.5), out(85.5, 48.5)];

/** The wreck: an old balangay, the plank boat of the islands' first
 *  traders, settled on the sand on its side; and its cargo spilled round it. */
export const WRECK = { at: out(61, 48), yaw: 0.55 };
/** The chest it carried, a little way off its side. */
export const CHEST = { at: out(59.2, 49.6), yaw: -0.4 };

/** Where bubbles seep up from the seabed, among a few dark rocks. */
export const VENTS: Spot[] = [out(78.2, 52.4), out(78.9, 52.9), out(77.6, 53.1)];

/** A school of sardines (tamban) balled up off the wreck. */
export const BAIT = { at: out(64, 51), radius: 1.6, count: 140 };

/** The green turtle's round (pawikan): a loop over the reef. */
export const TURTLE = { at: out(58, 42), rx: 8, rz: 11, seconds: 70 };
/** A spotted eagle ray's (pagi), the other way, wider. */
export const RAY = { at: out(50, 47), rx: 5, rz: 16, seconds: 55 };
/** And the whale shark (butanding), slow along the outer edge. */
export const SHARK = { at: out(62, 53), rx: 3, rz: 28, seconds: 120 };
