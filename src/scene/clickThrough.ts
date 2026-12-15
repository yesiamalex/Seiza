import type * as THREE from "three";

/**
 * What a click (or a hover) reaches: everything along the ray up to and
 * including the first solid thing that isn't itself something to press.
 * React Three Fiber hands a click to every object on the ray that has a
 * handler, nearest first, and a plain wall has none: so a chair, a guide,
 * or a chairlift's chair behind a wall answered a click on the wall, and a
 * hover lit them up through it. Now the wall stops it, as it would your hand.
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
    if (o.userData.clickThrough) return false;
  }
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return materials.some((m) => m && m.visible && m.colorWrite !== false && !(m.transparent && m.opacity < 0.6) && m.blending !== 2 /* additive: a glow */);
}
