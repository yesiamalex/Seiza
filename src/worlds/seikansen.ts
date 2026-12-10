/**
 * The Seikansen (星環線): every world on the line, the same list in every
 * world, so the departures board (Departures.tsx) is there wherever you are,
 * not only in a world with a station of its own (world.json's `portals`).
 *
 * It is the default world's own station list, so there is still one place
 * to add a world, with Seiza itself, the line's first stop, at its head.
 */
import { portals } from "../../public/worlds/default/world.json";
import type { PortalConfig, PortalWorld } from "../config/worldConfig";

/** Seiza's default world, which isn't on its own station list. */
export const SEIZA_STOP: PortalWorld = {
  id: "seiza",
  label: "Seiza",
  labelJa: "Seiza",
  color: "#f2d16b",
  blurb: "Where the family began: the hall, the classroom, the garden, and the beach, through Japan's seasons.",
  blurbJa: "すべての始まり。ホール、教室、庭、浜辺を日本の四季とともに。",
  url: "https://seiza.cc",
};

export const SEIKANSEN: PortalConfig = {
  ...(portals as PortalConfig),
  worlds: [SEIZA_STOP, ...(portals as PortalConfig).worlds.filter((w) => w.id !== SEIZA_STOP.id)],
};

/** A world's id on the line: the default world is the line's "seiza". */
export function stopId(worldId: string): string {
  return worldId === "default" ? SEIZA_STOP.id : worldId;
}
