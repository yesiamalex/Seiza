/**
 * Whether an avatar can't possibly be seen from here: far off, or a storey
 * above or below you in another room. Floors are solid everywhere, so from
 * Seilter's hall (a basement) the town's people overhead were walked through
 * every frame, posed, skinned and drawn through the ceiling; with every
 * avatar out of the way, the live house ran at a steady 60 instead of
 * flickering between 60 and 30.
 *
 * Deliberately cautious: outside (or in a world with no rooms of its own,
 * a model world) only distance counts, and on the same storey nothing
 * changes, so people seen through a shop's window stay.
 */
import type * as THREE from "three";
import { soundZoneAt } from "../scene/layout";

/** Past this, nobody is drawn (distance has made them too small to matter anyway). */
export const SIGHT_METRES = 60;
/** More than this between your feet and theirs is another storey. */
const STOREY_METRES = 2.6;
/** From your eyes down to your feet (a third-person camera, a little higher, is still on your storey). */
const EYE_HEIGHT = 1.5;

/** `eye`: the camera; `feet`: where the avatar stands; `distance`: between them. */
export function outOfSight(eye: THREE.Vector3, feet: THREE.Vector3, distance: number): boolean {
  if (distance > SIGHT_METRES) return true;
  const myFeet = eye.y - EYE_HEIGHT;
  if (Math.abs(feet.y - myFeet) <= STOREY_METRES) return false;
  const mine = soundZoneAt(eye.x, eye.z, myFeet + 1);
  const theirs = soundZoneAt(feet.x, feet.z, feet.y + 1);
  // A storey apart in two different places, at least one of them a room.
  return mine !== theirs && !(mine === "open" && theirs === "open") && (mine !== "outside" || theirs !== "outside");
}
