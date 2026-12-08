/**
 * A caught fish, as held up to show: its body to its size in its own
 * colours (back, belly, fins), head up, held by the tail; and a little
 * sign over the angler: its name and how long it is. Seen by everyone
 * (RemoteFishing.tsx), and by you (FishingRig.tsx).
 */
import * as THREE from "three";
import { canvasTexture, FONT } from "../kit";
import type { FishKind } from "./fish";

export function buildFishModel(kind: FishKind, cm: number): THREE.Group {
  const g = new THREE.Group();
  const len = Math.max(0.08, Math.min(1.6, cm / 100));
  const deep = kind.shape === "deep" ? 0.42 : kind.shape === "long" ? 0.12 : 0.24;
  const [back, belly, fins] = kind.colors;
  const mat = (c: string) => new THREE.MeshLambertMaterial({ color: c });
  // Its body along +y (head up), back to one side; the tail at the hand.
  const half = (from: number, colour: string) =>
    new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 6, from, Math.PI).scale(deep * len, len * 0.8, 0.1 * len).translate(0, len * 0.55, 0), mat(colour));
  g.add(half(0, back), half(Math.PI, belly));
  const tail = new THREE.Mesh(new THREE.ConeGeometry(deep * len * 0.45, len * 0.22, 3).rotateY(Math.PI / 2).scale(1, 1, 0.15).translate(0, len * 0.08, 0), mat(fins));
  tail.rotation.z = Math.PI;
  tail.position.y = len * 0.18;
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(deep * len * 0.18, len * 0.3, 3).scale(1, 1, 0.1).translate(deep * len * 0.42, len * 0.55, 0), mat(fins));
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012 + len * 0.02, 6, 4).translate(deep * len * 0.18, len * 0.88, 0.05 * len), new THREE.MeshBasicMaterial({ color: "#111" }));
  g.add(tail, dorsal, eye);
  g.traverse((o) => {
    o.userData.navIgnore = true;
    (o as THREE.Mesh).raycast = () => {};
  });
  return g;
}

/** The fish shown over its angler: lying on its side, turning slowly (spin it each frame). */
export function fishTrophy(kind: FishKind, cm: number): THREE.Group {
  const holder = new THREE.Group();
  const model = buildFishModel(kind, cm);
  // Head first, level; scaled so even a sardine reads from a few metres.
  const len = Math.max(0.08, Math.min(1.6, cm / 100));
  model.rotation.z = -Math.PI / 2;
  model.position.x = -len * 0.55 * Math.max(1, 0.35 / len);
  model.scale.setScalar(Math.max(1, 0.35 / len));
  holder.add(model);
  return holder;
}

/** The sign over the angler: the fish's name, its size. */
export function catchLabel(name: string, cm: number, junk: boolean): THREE.Sprite {
  const map = canvasTexture(512, 112, (ctx, w, h) => {
    ctx.fillStyle = "rgba(18,18,22,0.82)";
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 28);
    ctx.fill();
    ctx.fillStyle = "#ffcf5a";
    const text = junk ? name : `${name} · ${cm.toFixed(0)} cm`;
    // As big as fits.
    let px = 46;
    ctx.font = `800 ${px}px ${FONT}`;
    while (px > 18 && ctx.measureText(text).width > w - 48) ctx.font = `800 ${(px -= 2)}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, transparent: true }));
  sprite.scale.set(1.0, 0.22, 1);
  sprite.raycast = () => {};
  return sprite;
}

export function disposeObject(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      (mat as THREE.MeshBasicMaterial).map?.dispose();
      mat.dispose();
    }
  });
}
