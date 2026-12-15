import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { nearestSolid } from "./solidRay";

let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const spread = (n: number) => (random() - 0.5) * n;
const place = (o: THREE.Object3D) => {
  o.position.set(spread(30), spread(30), spread(30));
  o.rotation.set(spread(6), spread(6), spread(6));
  o.scale.set(0.5 + random() * 2, (random() < 0.2 ? -1 : 1) * (0.5 + random()), 0.5 + random() * 2);
};

describe("the nearest solid thing along a ray", () => {
  it("is where three.js's own raycaster finds it, for every kind of mesh", () => {
    const scene = new THREE.Scene();
    const sides = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide];
    const shapes = [new THREE.BoxGeometry(3, 2, 1), new THREE.SphereGeometry(1.5, 12, 8), new THREE.TorusGeometry(2, 0.5).toNonIndexed(), new THREE.PlaneGeometry(6, 6)];
    for (let i = 0; i < 60; i++) {
      const holder = new THREE.Group();
      place(holder);
      const mesh = new THREE.Mesh(shapes[i % 4], new THREE.MeshBasicMaterial({ side: sides[i % 3] }));
      place(mesh);
      holder.add(mesh);
      scene.add(holder);
    }
    const many = new THREE.InstancedMesh(shapes[1], new THREE.MeshBasicMaterial(), 80);
    const at = new THREE.Object3D();
    for (let i = 0; i < 80; i++) {
      place(at);
      at.updateMatrix();
      many.setMatrixAt(i, at.matrix);
    }
    many.setMatrixAt(3, new THREE.Matrix4().makeScale(0, 0, 0));
    place(many);
    scene.add(many);
    scene.updateMatrixWorld(true);

    const raycaster = new THREE.Raycaster();
    raycaster.near = 0.5;
    raycaster.far = 40;
    let hits = 0;
    for (let i = 0; i < 400; i++) {
      const origin = new THREE.Vector3(spread(40), spread(40), spread(40));
      const direction = new THREE.Vector3(spread(2), spread(2), spread(2)).normalize();
      raycaster.set(origin, direction);
      const theirs = raycaster.intersectObject(scene, true)[0]?.distance ?? Infinity;
      const ours = nearestSolid(scene, origin, direction, 0.5, 40, () => false, () => true);
      if (theirs === Infinity) expect(ours).toBe(Infinity);
      else {
        hits++;
        expect(ours).toBeCloseTo(theirs, 3);
      }
    }
    expect(hits).toBeGreaterThan(100);
  });

  it("goes round what's left out, people's skinned meshes, and what's see-through", () => {
    const scene = new THREE.Scene();
    const wall = (z: number, opacity = 1) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 0.2), new THREE.MeshBasicMaterial({ opacity }));
      mesh.position.z = z;
      scene.add(mesh);
      return mesh;
    };
    const left = wall(-1);
    wall(-2, 0.2);
    const person = new THREE.SkinnedMesh(new THREE.BoxGeometry(4, 4, 0.2), new THREE.MeshBasicMaterial());
    person.position.z = -3;
    scene.add(person);
    wall(-5);
    scene.updateMatrixWorld(true);
    const look = (far: number) => nearestSolid(scene, new THREE.Vector3(), new THREE.Vector3(0, 0, -1), 0.05, far, (o) => o === left, (m) => m.opacity > 0.5);
    expect(look(20)).toBeCloseTo(4.9);
    expect(look(4)).toBe(Infinity);
  });
});
