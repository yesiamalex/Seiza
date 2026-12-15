/**
 * Whether you can reach someone to talk to them: near enough (talking
 * distance, not across a hall), and nothing solid between your view and
 * them. Clicking a guide through a wall, or from the far end of town,
 * opened a chat with someone you couldn't see. Every guide in every world
 * asks this, for a click and for a gaze alike.
 *
 * "Solid" is a wall, a door, a counter. See-through things (glass, a fence's
 * gaps drawn as a texture) and hidden helpers don't count, and neither do
 * people: a friend standing between you, or your own avatar from behind.
 */
import * as THREE from "three";
import { avatarRoots } from "../addons/avatars";
import { nearestSolid } from "../scene/solidRay";

/** Talking distance: from you (your feet, not a third-person camera) to them. */
export const REACH_METRES = 8;

const toTarget = new THREE.Vector3();
const solid = (m: THREE.Material) => m.visible && m.colorWrite && !(m.transparent && m.opacity < 0.9);

/**
 * From `eye` (the camera), to `point` on them: is anything solid in the way,
 * and are they within reach of `self` (where you stand)?
 */
export function canReach(own: THREE.Object3D, point: THREE.Vector3, eye: THREE.Vector3, self: [number, number, number] | null): boolean {
  if (self && Math.hypot(point.x - self[0], point.z - self[2]) > REACH_METRES) return false;
  let scene: THREE.Object3D = own;
  while (scene.parent) scene = scene.parent;
  const distance = toTarget.subVectors(point, eye).length();
  if (distance < 1e-3) return true;
  const people = avatarRoots();
  return nearestSolid(scene, eye, toTarget.divideScalar(distance), 0.05, distance - 0.05, (o) => !o.visible || o === own || people.has(o), solid) === Infinity;
}
