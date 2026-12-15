import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { upToTheFirstWall } from "./clickThrough";

const hit = (object: THREE.Object3D, distance: number) => ({ object, distance, point: new THREE.Vector3() }) as THREE.Intersection;
const pressable = <T extends THREE.Object3D>(o: T) => Object.assign(o, { __r3f: { eventCount: 1 } });
const box = (material: THREE.Material = new THREE.MeshLambertMaterial()) => new THREE.Mesh(new THREE.BoxGeometry(), material);

describe("a click, through the world", () => {
  it("stops at a wall: the chair behind it doesn't hear it", () => {
    const wall = box();
    const chair = pressable(box());
    expect(upToTheFirstWall([hit(wall, 2), hit(chair, 5)]).map((h) => h.object)).toEqual([wall]);
  });

  it("goes on past what you can press, what isn't drawn, glass, a glow, and people", () => {
    const sign = pressable(box());
    const clickBox = box();
    clickBox.visible = false;
    const glass = box(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2 }));
    const glow = box(new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending }));
    const person = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial());
    const chair = pressable(box());
    const wall = box();
    const items = [hit(sign, 1), hit(clickBox, 2), hit(glass, 3), hit(glow, 4), hit(person, 5), hit(chair, 6), hit(wall, 7), hit(box(), 8)];
    expect(upToTheFirstWall(items).map((h) => h.object)).toEqual([sign, clickBox, glass, glow, person, chair, wall]);
  });

  it("counts a pressable thing's parts as pressable, and a hidden group's walls as not there", () => {
    const parent = pressable(new THREE.Group());
    const part = box();
    parent.add(part);
    const hidden = new THREE.Group();
    hidden.visible = false;
    const ghostWall = box();
    hidden.add(ghostWall);
    const chair = pressable(box());
    expect(upToTheFirstWall([hit(part, 1), hit(ghostWall, 2), hit(chair, 3)]).map((h) => h.object)).toEqual([part, ghostWall, chair]);
  });
});
