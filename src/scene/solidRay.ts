import * as THREE from "three";

/**
 * How far along a ray the first solid thing is, through the whole world.
 *
 * three.js's own `Raycaster.intersectObject(scene, true)` finds every hit
 * of every object, and that's far too much for a press: it skins an
 * avatar's every triangle on the CPU (~40 ms each), walks hidden things,
 * and takes milliseconds a hillside. One click in a town cost three of
 * those, half a second without a frame. This one only wants the nearest
 * wall, so it:
 *
 * - never goes into what `skip` turns away (a whole avatar, anything hidden,
 *   anything pressable) and never tests a skinned mesh;
 * - forgets anything farther than the nearest wall so far;
 * - reads a mesh's triangles straight from its arrays.
 *
 * `direction` is a unit vector; the answer is in metres, or Infinity.
 */
export function nearestSolid(
  scene: THREE.Object3D,
  origin: THREE.Vector3,
  direction: THREE.Vector3,
  near: number,
  far: number,
  /** Leave this and everything in it out. */
  skip: (object: THREE.Object3D) => boolean,
  /** Whether a ray stops at this material. */
  stops: (material: THREE.Material) => boolean
): number {
  if (!(far > near)) return Infinity;
  ray.set(origin, direction);
  ray.near = near;
  let best = far;

  const walk = (object: THREE.Object3D) => {
    if (skip(object)) return;
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && !(object as THREE.SkinnedMesh).isSkinnedMesh && mesh.layers.mask & 1) best = meshHit(mesh, stops, near, best);
    for (const child of object.children) walk(child);
  };
  walk(scene);
  return best < far ? best : Infinity;
}

/**
 * The same, against a list of meshes only (none of their children): for
 * many short rays over the same few things, picked out once beforehand.
 */
export function nearestSolidIn(meshes: readonly THREE.Mesh[], origin: THREE.Vector3, direction: THREE.Vector3, near: number, far: number, stops: (material: THREE.Material) => boolean): number {
  if (!(far > near)) return Infinity;
  ray.set(origin, direction);
  ray.near = near;
  let best = far;
  for (const mesh of meshes) best = meshHit(mesh, stops, near, best);
  return best < far ? best : Infinity;
}

const ray = new THREE.Raycaster();
const found: THREE.Intersection[] = [];
const inverse = new THREE.Matrix4();
const instance = new THREE.Matrix4();
const local = new THREE.Ray();
const inInstance = new THREE.Ray();

/** A ray into a matrix's own space. Its direction isn't made a unit vector
 *  again, so a distance along it is still metres in the world. */
function into(matrix: THREE.Matrix4, from: THREE.Ray, to: THREE.Ray) {
  inverse.copy(matrix).invert();
  to.origin.copy(from.origin).applyMatrix4(inverse);
  const e = inverse.elements, d = from.direction;
  to.direction.set(e[0] * d.x + e[4] * d.y + e[8] * d.z, e[1] * d.x + e[5] * d.y + e[9] * d.z, e[2] * d.x + e[6] * d.y + e[10] * d.z);
}

/** Whether a ray meets a ball somewhere between `near` and `far`. */
function meets({ origin: o, direction: d }: THREE.Ray, x: number, y: number, z: number, radius: number, near: number, far: number): boolean {
  const cx = x - o.x, cy = y - o.y, cz = z - o.z;
  const dd = d.x * d.x + d.y * d.y + d.z * d.z;
  const along = cx * d.x + cy * d.y + cz * d.z;
  const under = along * along - dd * (cx * cx + cy * cy + cz * cz - radius * radius);
  if (!(under >= 0)) return false;
  const half = Math.sqrt(under);
  return along + half >= near * dd && along - half <= far * dd;
}

/** The nearest hit on one mesh, or `far` when there's none nearer than that. */
function meshHit(mesh: THREE.Mesh, stops: (material: THREE.Material) => boolean, near: number, far: number): number {
  const { geometry, material } = mesh;
  if (!geometry || !material || typeof mesh.raycast !== "function") return far;
  if (Array.isArray(material) ? !material.some((m) => m && stops(m)) : !stops(material)) return far;

  const instanced = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
  const position = geometry.attributes.position as THREE.BufferAttribute | undefined;
  const ordinary = mesh.raycast === (instanced ? THREE.InstancedMesh : THREE.Mesh).prototype.raycast;
  if (!ordinary || Array.isArray(material) || !position?.isBufferAttribute || position.itemSize !== 3 || position.normalized || geometry.morphAttributes.position) {
    // Its own raycast, or data laid out some other way: three.js's slower path.
    found.length = 0;
    ray.far = far;
    mesh.raycast(ray, found);
    for (const hit of found) if (hit.distance < far) far = hit.distance;
    return far;
  }

  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const ball = geometry.boundingSphere!;
  const { x, y, z } = ball.center;
  const whole = instanced ? instanced.boundingSphere : ball;
  into(mesh.matrixWorld, ray.ray, local);
  if (whole && !meets(local, whole.center.x, whole.center.y, whole.center.z, whole.radius, near, far)) return far;
  if (!instanced) return triangleHit(geometry, position, material.side, local, near, far);

  const m = instanced.instanceMatrix.array;
  for (let i = 0, o = 0; i < instanced.count; i++, o += 16) {
    const scale = Math.max(Math.hypot(m[o], m[o + 1], m[o + 2]), Math.hypot(m[o + 4], m[o + 5], m[o + 6]), Math.hypot(m[o + 8], m[o + 9], m[o + 10]));
    if (!scale) continue; // an empty place in the pool
    const bx = m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12];
    const by = m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13];
    const bz = m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14];
    if (!meets(local, bx, by, bz, ball.radius * scale, near, far)) continue;
    into(instance.fromArray(m, o), local, inInstance);
    far = triangleHit(geometry, position, material.side, inInstance, near, far);
  }
  return far;
}

/** Möller and Trumbore's test over a geometry's triangles, sides as three.js counts them. */
function triangleHit(geometry: THREE.BufferGeometry, position: THREE.BufferAttribute, side: THREE.Side, { origin, direction }: THREE.Ray, near: number, far: number): number {
  const p = position.array;
  const index = geometry.index?.array;
  const { start, count } = geometry.drawRange;
  const end = Math.min(index ? index.length : position.count, start + count) - 2;
  const ox = origin.x, oy = origin.y, oz = origin.z;
  const dx = direction.x, dy = direction.y, dz = direction.z;
  for (let i = start; i < end; i += 3) {
    const a = (index ? index[i] : i) * 3, b = (index ? index[i + 1] : i + 1) * 3, c = (index ? index[i + 2] : i + 2) * 3;
    const ax = p[a], ay = p[a + 1], az = p[a + 2];
    const ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az;
    const vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az;
    const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx;
    const det = ux * px + uy * py + uz * pz; // above zero: its front faces the ray
    if (det === 0 || (side === THREE.FrontSide && det < 0) || (side === THREE.BackSide && det > 0)) continue;
    const inv = 1 / det;
    const sx = ox - ax, sy = oy - ay, sz = oz - az;
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (!(u >= 0 && u <= 1)) continue;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (!(v >= 0 && u + v <= 1)) continue;
    const t = (vx * qx + vy * qy + vz * qz) * inv;
    if (t >= near && t < far) far = t;
  }
  return far;
}
