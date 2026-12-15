import * as THREE from "three";
import type { EventManager } from "@react-three/fiber";
import { getAddonAvatar, LOCAL_AVATAR } from "../addons/avatars";

/**
 * What a click (or a hover) reaches: everything along the ray up to and
 * including the first solid thing that isn't itself something to press.
 * React Three Fiber hands a click to every object on the ray that has a
 * handler, nearest first. It only looks at things that have handlers
 * (and what's inside them), so this cut catches a wall that's part of
 * something pressable, or of an uploaded world (which takes a double
 * click); a plain wall elsewhere it never sees. That's what `wallsStop`
 * (below) is for, at the moment of a press.
 *
 * What doesn't stop a click: anything you can press yourself (or part of
 * it), anything not drawn (the invisible boxes many things are clicked by),
 * see-through things (glass, a glow), and people (thin, moving, and in
 * third person your own body is between you and whatever's just ahead).
 * Lines, points and sprites never do (the sky's stars and names).
 */
export function upToTheFirstWall(items: THREE.Intersection[]): THREE.Intersection[] {
  for (let i = 0; i < items.length; i++) {
    if (blocks(items[i].object)) return items.slice(0, i + 1);
  }
  return items;
}

function blocks(object: THREE.Object3D): boolean {
  const mesh = object as THREE.Mesh;
  if (!mesh.isMesh || (object as THREE.SkinnedMesh).isSkinnedMesh) return false;
  for (let o: THREE.Object3D | null = object; o; o = o.parent) {
    if (!o.visible) return false;
    // Something to press, or part of one: it takes the click, not blocks it.
    if (((o as unknown as { __r3f?: { eventCount?: number } }).__r3f?.eventCount ?? 0) > 0) return false;
    // Pets, rides' lamps and beams, footprints, fish: never in the way.
    if (o.userData.clickThrough || o.userData.navIgnore) return false;
  }
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return materials.some((m) => m && m.visible && m.colorWrite !== false && !(m.transparent && m.opacity < 0.6) && m.blending !== 2 /* additive: a glow */);
}

/** How far past a wall a press still reaches: a seat's pad sits a little
 *  behind its chair's back, a sign a little behind its frame. Thinner
 *  than a room, so nothing in the next room is reached. */
export const WALL_SLACK = 0.3;

const ray = new THREE.Raycaster();
/** A sprite's raycast faces it to the raycaster's camera, and throws without one. */
const eye = new THREE.PerspectiveCamera();
ray.camera = eye;
const found: THREE.Intersection[] = [];
const ahead = new THREE.Vector3();

function within(object: THREE.Object3D, root: THREE.Object3D | null | undefined) {
  if (!root) return false;
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (o === root) return true;
  return false;
}

/**
 * The distance from `origin`, along `direction` (unit), to the first wall
 * nearer than `far`, or Infinity. One raycast through the whole scene: it's
 * asked once per press, never per frame or per hover.
 */
export function firstWall(scene: THREE.Object3D, origin: THREE.Vector3, direction: THREE.Vector3, far: number, near = 0.05): number {
  if (!(far > near + 0.05)) return Infinity;
  ray.set(origin, direction);
  ray.near = near;
  ray.far = far;
  eye.position.copy(origin);
  eye.lookAt(ahead.copy(origin).add(direction));
  eye.updateMatrixWorld();
  found.length = 0;
  try {
    ray.intersectObject(scene, true, found);
  } catch {
    return Infinity; // something odd in the scene: let the press through rather than lose it
  }
  const me = getAddonAvatar(LOCAL_AVATAR)?.scene;
  for (const hit of found) if (blocks(hit.object) && !within(hit.object, me)) return hit.distance;
  return Infinity;
}

/** Whether a wall stands between `origin` and `point`, more than the slack
 *  before it, and past `near` (a controller's own model and beam). */
export function walledOff(scene: THREE.Object3D, origin: THREE.Vector3, point: THREE.Vector3, near = 0.05): boolean {
  const distance = ahead.subVectors(point, origin).length();
  if (distance <= WALL_SLACK) return false;
  const direction = new THREE.Vector3().copy(ahead).divideScalar(distance);
  return firstWall(scene, origin, direction, distance - WALL_SLACK, near) < Infinity;
}

// --- The mouse, a finger, a pen: React Three Fiber's own events. ---

const PRESSES = new Set(["onClick", "onPointerDown", "onPointerUp", "onDoubleClick", "onContextMenu"]);
let pressing = false;


/**
 * React Three Fiber's events, with walls in the way: on every pointer event
 * the cheap cut above; on a press, also a look along the ray for a wall
 * nothing pressable is part of. Hovers keep only the cheap cut (a raycast
 * through the scene on every mouse move would cost too much).
 */
export function wallsStop<T>(manager: EventManager<T>): EventManager<T> {
  const handlers: Record<string, (event: Event) => void> = {};
  for (const [name, handler] of Object.entries((manager.handlers ?? {}) as Record<string, (event: Event) => void>)) {
    handlers[name] = PRESSES.has(name)
      ? (event) => {
          pressing = true;
          try {
            handler(event);
          } finally {
            pressing = false;
          }
        }
      : handler;
  }
  return {
    ...manager,
    handlers: handlers as unknown as EventManager<T>["handlers"],
    filter: (items, state) => {
      const cut = upToTheFirstWall(items);
      if (!pressing || cut.length === 0) return cut;
      const far = cut[cut.length - 1].distance;
      const wall = firstWall(state.scene, state.raycaster.ray.origin, state.raycaster.ray.direction, far);
      return wall === Infinity ? cut : cut.filter((hit) => hit.distance <= wall + WALL_SLACK);
    },
  };
}

// --- A headset's controller rays (@react-three/xr's pointers). ---

type XrPointer = {
  intersection?: { object: THREE.Object3D & { isVoidObject?: boolean }; point: THREE.Vector3; pointerPosition?: THREE.Vector3; details?: { type?: string } };
  buttonsDown: Set<number>;
  buttonsDownTime: Map<number, number>;
};

let patched = false;
/** The controller's own model and the start of its beam (a see-through
 *  material drawn at full opacity) are within this of where the ray starts. */
const CONTROLLER_CLEAR = 0.25;

/**
 * A headset's controller ray picks the nearest thing with a handler, and
 * walls have none, so a press reached through them. Here a press along a
 * controller's ray first looks for a wall in the way, and if there is one
 * it's as if the trigger was pulled at nothing: no pointerdown, so no
 * click either (a click needs its down). Only straight rays: a teleport's
 * arc goes over a railing, and a fingertip or a grab is already there.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function wallsStopRays(Pointer: { prototype: { down: (event: any) => void } }, scene: () => THREE.Object3D | null) {
  if (patched) return;
  patched = true;
  const down = Pointer.prototype.down;
  Pointer.prototype.down = function (this: XrPointer, event: { button: number }) {
    const hit = this.intersection;
    const world = scene();
    if (hit?.details?.type === "ray" && hit.pointerPosition && world && !hit.object.isVoidObject && walledOff(world, hit.pointerPosition, hit.point, CONTROLLER_CLEAR)) {
      this.buttonsDown.add(event.button);
      this.buttonsDownTime.delete(event.button);
      return;
    }
    down.call(this, event);
  };
}
