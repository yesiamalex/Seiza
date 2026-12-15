import * as THREE from "three";

/**
 * Lamps shining on the sea (a bangka's headlamp). The sea has a shader of
 * its own (Beach.tsx), which the scene's lights don't reach, so it's told
 * of these: each frame the nearest few to you, where they are, which way
 * they point (their own -z) and how bright, and it lights its own waves and
 * ripples by them.
 */
export interface SeaLamp {
  at: THREE.Object3D;
  /** 0 (off) to 1 (full, by night). */
  power: number;
}

/** As many as the shader takes. */
export const SEA_LAMPS = 4;

const lamps = new Set<SeaLamp>();

export function addSeaLamp(at: THREE.Object3D): SeaLamp & { remove: () => void } {
  const lamp = { at, power: 0, remove: () => void lamps.delete(lamp) };
  lamps.add(lamp);
  return lamp;
}

/** Past this the light on the water is too small to see. */
const SEEN = 120;
const order: { lamp: SeaLamp; x: number; y: number; z: number; far: number }[] = [];
const p = new THREE.Vector3();
const q = new THREE.Quaternion();

/** Fill the shader's arrays, the nearest to `eye` first; how many there are. */
export function nearestSeaLamps(eye: THREE.Vector3, at: THREE.Vector4[], to: THREE.Vector3[]): number {
  order.length = 0;
  for (const lamp of lamps) {
    if (lamp.power <= 0.001) continue;
    lamp.at.getWorldPosition(p);
    const far = p.distanceTo(eye);
    if (far < SEEN) order.push({ lamp, x: p.x, y: p.y, z: p.z, far });
  }
  if (order.length > SEA_LAMPS) order.sort((a, b) => a.far - b.far);
  const count = Math.min(order.length, SEA_LAMPS);
  for (let i = 0; i < count; i++) {
    const o = order[i];
    at[i].set(o.x, o.y, o.z, o.lamp.power);
    to[i].set(0, 0, -1).applyQuaternion(o.lamp.at.getWorldQuaternion(q));
  }
  return count;
}
