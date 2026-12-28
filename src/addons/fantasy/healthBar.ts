import * as THREE from "three";
import { disposeTree } from "../rig";
import { MAX_HP } from "./weapons";

const BAR_WIDTH = 0.56;
const parentQ = new THREE.Quaternion();
const low = new THREE.Color("#ff4d4d");
const high = new THREE.Color("#5dff8a");

/** A fighter's health over their head, turned to the camera. */
export class HealthBar {
  readonly group = new THREE.Group();
  private fill: THREE.Mesh;
  private back: THREE.Mesh;

  constructor() {
    this.back = new THREE.Mesh(
      new THREE.PlaneGeometry(BAR_WIDTH + 0.04, 0.075),
      new THREE.MeshBasicMaterial({ color: "#0d0f14", transparent: true, opacity: 0.7, depthWrite: false })
    );
    this.fill = new THREE.Mesh(
      new THREE.PlaneGeometry(BAR_WIDTH, 0.045).translate(BAR_WIDTH / 2, 0, 0.001),
      new THREE.MeshBasicMaterial({ color: "#5dff8a", toneMapped: false })
    );
    this.fill.position.x = -BAR_WIDTH / 2;
    this.group.add(this.back, this.fill);
    // Clear of the name tag below it.
    this.group.position.y = 2.17;
    this.group.renderOrder = 5;
    this.group.traverse((o) => (o.userData.navIgnore = true));
  }

  set(hp: number, ko: boolean) {
    const share = Math.max(0, Math.min(1, hp / MAX_HP));
    this.fill.visible = !ko && share > 0;
    this.fill.scale.x = Math.max(0.001, share);
    (this.fill.material as THREE.MeshBasicMaterial).color.copy(low).lerp(high, share);
    (this.back.material as THREE.MeshBasicMaterial).color.set(ko ? "#5a1f24" : "#0d0f14");
  }

  /** Turns to the camera, whatever the avatar's group is turned to. */
  face(camera: THREE.Camera) {
    const parent = this.group.parent;
    if (!parent) return;
    parent.getWorldQuaternion(parentQ).invert();
    camera.getWorldQuaternion(this.group.quaternion);
    this.group.quaternion.premultiply(parentQ);
  }

  dispose() {
    this.group.removeFromParent();
    disposeTree(this.group);
  }
}
