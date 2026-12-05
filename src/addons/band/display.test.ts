import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { buildOnDisplay } from "./BandLayer";

// Where a direction built into the model ends up, once on display.
function shown(group: THREE.Group, local: THREE.Vector3) {
  group.updateMatrixWorld(true);
  const model = group.children[0].children[0];
  return local.clone().transformDirection(model.matrixWorld);
}
const NECK = new THREE.Vector3(-0.88, 0.47, -0.04).normalize();

describe("buildOnDisplay", () => {
  for (const kind of ["guitar", "electric", "bass", "ukulele"] as const)
    for (const how of ["stand", "wall"] as const)
      it(`stands a ${kind} on a ${how}: neck up, face out along +z`, () => {
        const g = buildOnDisplay(kind, how);
        const neck = shown(g, NECK);
        const face = shown(g, new THREE.Vector3(0, 0, -1));
        expect(neck.y).toBeGreaterThan(0.95);
        expect(face.z).toBeGreaterThan(0.95);
        const box = new THREE.Box3().setFromObject(g);
        if (how === "stand") expect(box.min.y).toBeCloseTo(0.16, 2);
        else expect(box.min.z).toBeGreaterThanOrEqual(-0.001);
      });
  it("hangs the violin with its strings out", () => {
    const g = buildOnDisplay("violin", "wall");
    expect(shown(g, new THREE.Vector3(0, 0, -1)).y).toBeGreaterThan(0.95);
    expect(shown(g, new THREE.Vector3(0, 1, 0)).z).toBeGreaterThan(0.95);
  });
});
