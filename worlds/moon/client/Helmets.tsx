// Helmets on the Moon: a clear bubble on everyone's head (yours, everyone
// else's, Mira's), a white collar ring at the neck, a lamp on one side. In
// the domes, where the air is, it comes off, and goes back on when you
// step out through the airlock. Your own is clear from inside, so it never
// clouds your view.
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import { getAddonAvatar, LOCAL_AVATAR } from "../../../src/addons/avatars";
import { insideDome } from "./moon";

/** Mira's avatar, handed over when it loads (Guide's onAvatar). */
const extra = new Map<string, VRM>();
export function setHelmetWearer(id: string, vrm: VRM | null) {
  if (vrm) extra.set(id, vrm);
  else extra.delete(id);
}

/** Head-bone metres: a bubble a little above and in front of the head's root. */
const BUBBLE = { r: 0.2, y: 0.1, z: 0.02 };

function buildHelmet(materials: ReturnType<typeof helmetMaterials>) {
  const helmet = new THREE.Group();
  helmet.name = "moon-helmet";
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(BUBBLE.r, 28, 20), materials.glass);
  bubble.position.set(0, BUBBLE.y, BUBBLE.z);
  bubble.renderOrder = 2;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 10, 28), materials.collar);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, -0.06, 0.01);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 12), materials.lamp);
  lamp.rotation.z = Math.PI / 2;
  lamp.position.set(0.2, BUBBLE.y + 0.02, BUBBLE.z);
  const visorRim = new THREE.Mesh(new THREE.TorusGeometry(BUBBLE.r * 0.98, 0.008, 6, 32, Math.PI), materials.collar);
  visorRim.position.set(0, BUBBLE.y, BUBBLE.z);
  for (const part of [bubble, collar, lamp, visorRim]) {
    part.userData.navIgnore = true;
    part.raycast = () => {};
    part.castShadow = part !== bubble;
    helmet.add(part);
  }
  return helmet;
}

function helmetMaterials() {
  return {
    // Clear, a faint blue sheen; from inside (back faces) not drawn at all.
    glass: new THREE.MeshPhongMaterial({ color: "#cfe8ff", transparent: true, opacity: 0.16, shininess: 120, specular: new THREE.Color("#ffffff"), depthWrite: false, side: THREE.FrontSide }),
    collar: new THREE.MeshLambertMaterial({ color: "#e9e7e2" }),
    lamp: new THREE.MeshBasicMaterial({ color: "#fff6d8", toneMapped: false }),
  };
}

export function Helmets({ ids }: { ids: string[] }) {
  const materials = useMemo(helmetMaterials, []);
  const worn = useMemo(() => new Map<VRM, { helmet: THREE.Group; head: THREE.Object3D }>(), []);
  useEffect(
    () => () => {
      for (const { helmet, head } of worn.values()) {
        head.remove(helmet);
        helmet.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      }
      worn.clear();
      Object.values(materials).forEach((m) => m.dispose());
    },
    [materials, worn]
  );
  const at = useMemo(() => new THREE.Vector3(), []);
  const scale = useMemo(() => new THREE.Vector3(), []);
  const sceneScale = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const wearers = new Set<VRM>();
    for (const id of [LOCAL_AVATAR, ...ids]) {
      const vrm = getAddonAvatar(id);
      if (vrm) wearers.add(vrm);
    }
    for (const vrm of extra.values()) wearers.add(vrm);
    // Off with the helmets of anyone gone.
    for (const [vrm, { helmet, head }] of worn) {
      if (wearers.has(vrm)) continue;
      head.remove(helmet);
      worn.delete(vrm);
    }
    for (const vrm of wearers) {
      let w = worn.get(vrm);
      if (!w) {
        const head = vrm.humanoid?.getRawBoneNode("head");
        if (!head) continue;
        const helmet = buildHelmet(materials);
        head.add(helmet);
        w = { helmet, head };
        worn.set(vrm, w);
      }
      // Head-sized whatever the model's own scale: undo the bones' (an
      // armature in centimetres), but not the self-view's shrinking of your
      // own head in first person, so your helmet goes with it.
      w.head.getWorldScale(scale);
      vrm.scene.getWorldScale(sceneScale);
      if (scale.x > sceneScale.x * 0.05) w.helmet.scale.set(sceneScale.x / scale.x, sceneScale.y / scale.y, sceneScale.z / scale.z);
      // In a dome, it's off.
      vrm.scene.getWorldPosition(at);
      w.helmet.visible = !insideDome(at.x, at.z);
    }
  });
  return null;
}
