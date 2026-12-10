/**
 * Whether you can reach someone to talk to them: near enough (talking
 * distance, not across a hall), and nothing solid between your view and
 * them. Clicking a guide through a wall, or from the far end of town,
 * opened a chat with someone you couldn't see. Every guide in every world
 * asks this, for a click and for a gaze alike.
 *
 * "Solid" is anything the pointer would hit: a wall, a door, a counter,
 * another person. See-through things (glass, a fence's gaps drawn as a
 * texture) and hidden helpers don't count, and neither does the one
 * asking nor you yourself (your own avatar, seen from behind).
 */
import * as THREE from "three";
import { getAddonAvatar, LOCAL_AVATAR } from "../addons/avatars";

/** Talking distance: from you (your feet, not a third-person camera) to them. */
export const REACH_METRES = 8;

const ray = new THREE.Raycaster();
/** A sprite's raycast faces it to the raycaster's camera, and throws without
 *  one (a sweat drop, a mood mark, in the way of a tap on a guide): this one
 *  stands at the eye. Sprites never block anyway (below). */
const eyeCamera = new THREE.PerspectiveCamera();
ray.camera = eyeCamera;
const toTarget = new THREE.Vector3();
const hits: THREE.Intersection[] = [];

function within(object: THREE.Object3D, root: THREE.Object3D | null | undefined) {
  if (!root) return false;
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (o === root) return true;
  return false;
}

function shown(object: THREE.Object3D) {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

function seeThrough(object: THREE.Object3D) {
  const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
  if (!material) return true;
  const list = Array.isArray(material) ? material : [material];
  return list.every((m) => !m.visible || !m.colorWrite || (m.transparent && m.opacity < 0.9));
}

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
  ray.set(eye, toTarget.divideScalar(distance));
  eyeCamera.position.copy(eye);
  eyeCamera.lookAt(point);
  eyeCamera.updateMatrixWorld();
  ray.near = 0.05;
  ray.far = distance - 0.05;
  hits.length = 0;
  ray.intersectObject(scene, true, hits);
  const me = getAddonAvatar(LOCAL_AVATAR)?.scene;
  for (const hit of hits) {
    const o = hit.object;
    if (within(o, own) || within(o, me)) continue;
    if (!shown(o) || seeThrough(o) || (o as THREE.Sprite).isSprite || (o as THREE.Line).isLine || (o as THREE.Points).isPoints) continue;
    return false;
  }
  return true;
}
