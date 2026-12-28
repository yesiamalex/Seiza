// Where what you order is brought: every place at every table in town (the
// café's, the family restaurant's, and Nishi-machi's kissaten and SeaBurger
// upstairs), and what's been put down at each. An order goes to the place
// nearest you, replacing whatever was there; you eat or drink it from the
// table. Away from any table, it's simply handed to you.
import { useSyncExternalStore } from "react";
import { consume, type Consumable, type Look } from "../../../src/avatar/heat";
import type { Chatter, GuidePost } from "../../../src/guides/Guide";
import type { ShopId } from "./shop";
import { floorHeightAt } from "../../../src/scene/layout";
import { showCaption } from "./caption";

/** A place at a table: where a dish is set down. */
export interface Place {
  id: string;
  at: [number, number, number];
}

/** How what's brought looks: a cup and saucer, a plate, or a tray (the burger shop's). */
export type Dish = "cup" | "plate" | "tray";

export interface Served {
  place: string;
  at: [number, number, number];
  item: Consumable;
  dish: Dish;
  /** Which dish it is (curry, a latte), so it looks like itself. */
  look?: Look;
  /** What it is, for the caption when you have it. */
  name: [string, string];
}

let places: Place[] = [];
const served = new Map<string, Served>();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => {
  version++;
  for (const l of listeners) l();
};

/** The places a part of town has (each scene adds its own, under its own key). */
const byScene = new Map<string, Place[]>();
export function setPlaces(scene: string, list: Place[] | null): void {
  if (list) byScene.set(scene, list);
  else byScene.delete(scene);
  places = [...byScene.values()].flat();
}

/** Where you are, as the scene last saw you (the camera's feet; y its eyes). */
const self = { x: 0, z: 0, y: 1.6 };
export function setSelf(x: number, z: number, y = self.y): void {
  self.x = x;
  self.z = z;
  self.y = y;
}

/** How near a table has to be for an order to be brought to it. */
export const SERVE_REACH = 4;

/** The nearest place to (x, z) within reach, or null. */
export function nearestPlace(x: number, z: number, reach = SERVE_REACH): Place | null {
  let best: Place | null = null;
  let bestD = reach;
  for (const p of places) {
    const d = Math.hypot(p.at[0] - x, p.at[2] - z);
    if (d < bestD) [best, bestD] = [p, d];
  }
  return best;
}

/** Brings an order to the place nearest you (replacing what's there). False if no table is near. */
export function serveNearYou(item: Consumable, dish: Dish, name: [string, string], look?: Look): boolean {
  const place = nearestPlace(self.x, self.z);
  if (!place) return false;
  served.set(place.id, { place: place.id, at: place.at, item, dish, name, look });
  changed();
  return true;
}

// --- brought out by the staff ------------------------------------------------------------------

/** Who brings each sit-down shop's orders out (townspeople ids, people.ts):
 *  Hama Kitchen's cook, the café's barista, the kissa's master, SeaBurger's crew. */
export const SERVERS: Partial<Record<ShopId, string>> = { famiresu: "chef", cafe: "mio", kissa: "masuda", burger: "ren" };
export const STAFF = new Set(Object.values(SERVERS));

/** An order on its way: who's bringing it, where to, and what. */
interface Delivery {
  post: GuidePost;
  say: { line: Chatter; seq: number } | null;
  /** The table it's for, or null to hand it to you where you are. */
  place: Place | null;
  item: Consumable;
  dish: Dish;
  look?: Look;
  name: [string, string];
  /** When it set out (performance.now), to give up waiting on someone stuck. */
  since: number;
  arrived: boolean;
  /** Told you your hands are full (once), while they wait for you to finish. */
  waited: boolean;
}
const deliveries = new Map<string, Delivery>();
/** Where each of the staff was last seen (their Guide's onPlace), and when. */
const staffAt = new Map<string, { x: number; z: number; seen: number }>();
let deliveryVersion = 0;
let deliveryView: Record<string, Delivery> = {};
const deliveryListeners = new Set<() => void>();
const deliveriesChanged = () => {
  deliveryVersion++;
  deliveryView = Object.fromEntries(deliveries);
  for (const l of deliveryListeners) l();
};
/** Longest anyone takes to bring an order before it simply arrives, seconds. */
const GIVE_UP = 30;
/** How close they come before setting it down or handing it over, metres. */
const ARRIVED = 0.45;
let says = 0;

/** Each member of staff's errand now, by their id (their Guide's post, a line to say). */
export function useDeliveries(): Record<string, Delivery> {
  useSyncExternalStore(
    (l) => {
      deliveryListeners.add(l);
      return () => deliveryListeners.delete(l);
    },
    () => deliveryVersion
  );
  return deliveryView;
}

/** Whether `id` is out with an order. */
export const isDelivering = (id: string) => deliveries.has(id);

/**
 * Has `staff` bring an order out: to the table nearest you (set down
 * there), or, away from any table, to you (into your hands). False if they
 * aren't about (not loaded, or off somewhere), so the caller serves it as
 * before; true once they're on their way.
 */
export function deliver(staff: string, item: Consumable, dish: Dish, name: [string, string], look?: Look): boolean {
  const from = staffAt.get(staff);
  if (!from || performance.now() - from.seen > 1500 || deliveries.has(staff)) return false;
  const place = nearestPlace(self.x, self.z);
  const target = place ? { x: place.at[0], z: place.at[2] } : { x: self.x, z: self.z };
  // Stand a little short of it, on the side they come from.
  const dx = from.x - target.x;
  const dz = from.z - target.z;
  const d = Math.hypot(dx, dz) || 1;
  const gap = place ? 0.55 : 0.75;
  const x = target.x + (dx / d) * gap;
  const z = target.z + (dz / d) * gap;
  const y = floorHeightAt(x, z, place ? place.at[1] : self.y);
  deliveries.set(staff, {
    post: { key: `serve-${performance.now()}`, at: [x, y, z], face: [target.x, target.z] },
    say: null,
    place,
    item,
    dish,
    look,
    name,
    since: performance.now(),
    arrived: false,
    waited: false,
  });
  deliveriesChanged();
  return true;
}

/** Where a member of staff is, each frame: an order set down when they reach it. */
export function staffPlace(id: string, x: number, z: number): void {
  const now = performance.now();
  staffAt.set(id, { x, z, seen: now });
  const d = deliveries.get(id);
  if (!d || d.arrived) return;
  const there = Math.hypot(x - d.post.at[0], z - d.post.at[2]) < ARRIVED;
  if (!there && now - d.since < GIVE_UP * 1000) return;
  if (d.place) {
    served.set(d.place.id, { place: d.place.id, at: d.place.at, item: d.item, dish: d.dish, look: d.look, name: d.name });
    changed();
    showCaption("お待たせいたしました", `${d.name[1]}: it's on your table`);
  } else if (consume(d.item, d.look)) {
    showCaption("お待たせいたしました", `Here you are: ${d.name[1]}`);
  } else if (now - d.since < (GIVE_UP + 20) * 1000) {
    // Your hands are full: they wait by you until you've finished.
    if (!d.waited) showCaption("まだ手がふさがっています", "Your hands are full: they'll wait till you've finished");
    d.waited = true;
    return;
  }
  d.arrived = true;
  d.say = { line: { ja: "お待たせいたしました。", en: d.place ? `${d.name[1]}: enjoy` : `Here you are: ${d.name[1]}`, mood: "happy" }, seq: ++says };
  deliveriesChanged();
  // A bow and the line, then back to work.
  window.setTimeout(() => {
    deliveries.delete(id);
    deliveriesChanged();
  }, 1800);
}

/** Takes what's been served at a place (to eat it): gone from the table. */
export function takeServed(place: string): Served | null {
  const s = served.get(place) ?? null;
  if (s) {
    served.delete(place);
    changed();
  }
  return s;
}

/** Everything on the tables now; re-renders when it changes. */
export function useServed(): Served[] {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version
  );
  return [...served.values()];
}

/** Clears the tables (leaving the world). */
export function clearServed(): void {
  served.clear();
  changed();
  deliveries.clear();
  deliveriesChanged();
}
