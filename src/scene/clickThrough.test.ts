import { describe, expect, it } from "vitest";
import * as THREE from "three";
import type { EventManager } from "@react-three/fiber";
import { upToTheFirstWall, wallsStop, wallsStopRays } from "./clickThrough";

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

/** A room: you at the origin looking down -z, a wall 3 m ahead, a chair 6 m
 *  ahead behind it, and a stool 2 m ahead with its own back just before it. */
function room() {
  const scene = new THREE.Scene();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 0.2), new THREE.MeshLambertMaterial());
  wall.position.z = -3;
  const chair = pressable(box());
  chair.position.z = -6.5;
  const stool = pressable(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshLambertMaterial()));
  stool.position.z = -2;
  const stoolBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.05), new THREE.MeshLambertMaterial());
  stoolBack.position.z = -1.75;
  scene.add(wall, chair, stool, stoolBack);
  scene.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, -1));
  return { scene, chair, stool, raycaster };
}

describe("a press, with walls the pointer never saw", () => {
  it("a click stops at a plain wall; a hover only gets the cheap cut", () => {
    const { scene, chair, stool, raycaster } = room();
    const items = [hit(stool, 1.8), hit(chair, 6)];
    let pressed: THREE.Intersection[] = [];
    const manager: EventManager<HTMLElement> = wallsStop({
      enabled: true,
      priority: 1,
      handlers: { onClick: () => (pressed = manager.filter!(items, { scene, raycaster } as never)) } as never,
    });
    (manager.handlers as unknown as Record<string, (e: unknown) => void>).onClick({});
    expect(pressed.map((h) => h.object)).toEqual([stool]);
    expect(manager.filter!(items, { scene, raycaster } as never).map((h) => h.object)).toEqual([stool, chair]);
  });

  it("a headset's ray press stops at a wall, but not at a chair's own back, nor on a teleport arc", () => {
    const { scene, chair, stool } = room();
    const downs: THREE.Object3D[] = [];
    class FakePointer {
      buttonsDown = new Set<number>();
      buttonsDownTime = new Map<number, number>();
      constructor(public intersection: object) {}
      down(_event: { button: number }) {
        downs.push((this.intersection as { object: THREE.Object3D }).object);
      }
    }
    wallsStopRays(FakePointer, () => scene);
    const at = (object: THREE.Object3D, z: number, type = "ray") =>
      new FakePointer({ object, point: new THREE.Vector3(0, 0, z), pointerPosition: new THREE.Vector3(), details: { type } });
    const blocked = at(chair, -6);
    blocked.down({ button: 0 });
    at(stool, -1.8).down({ button: 0 });
    at(chair, -6, "lines").down({ button: 0 });
    expect(downs).toEqual([stool, chair]);
    expect(blocked.buttonsDown.has(0)).toBe(true);
  });
});
