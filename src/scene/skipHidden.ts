import type * as THREE from "three";

/**
 * While `object` is hidden, its matrices aren't walked either. three
 * recomputes every object's world matrix every frame, drawn or not: from
 * Seilter's basement half the town's 6,000 objects (far-off areas, people a
 * storey away) were walked for nothing, the biggest share of a phone's
 * frame. Its matrices are kept as they last were, so what reads them
 * meanwhile (a click target, the navigation) still finds it where it last
 * was, and anything asking for a world position (getWorldPosition) brings
 * its own up to date; the first frame it's shown again, the scene's update
 * reaches it again. Walked at least once first, so a thing hidden from the
 * start has its matrices.
 */
export function skipMatricesWhileHidden(object: THREE.Object3D) {
  if (object.userData.seizaSkipsHidden) return;
  object.userData.seizaSkipsHidden = true;
  const walk = object.updateMatrixWorld;
  let walked = false;
  object.updateMatrixWorld = function (force?: boolean) {
    if (!this.visible && walked) return;
    walked = true;
    walk.call(this, force);
  };
}
