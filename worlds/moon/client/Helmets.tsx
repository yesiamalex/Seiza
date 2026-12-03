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
import { MIRROR_LAYER } from "../../../src/scene/Mirror";
import { insideDome } from "./moon";
import { petHeadBubble, petHeads } from "../../../src/addons/pet/pets";

/** Mira's avatar, handed over when it loads (Guide's onAvatar). */
const extra = new Map<string, VRM>();
export function setHelmetWearer(id: string, vrm: VRM | null) {
  if (vrm) extra.set(id, vrm);
  else extra.delete(id);
}

/** Head-bone metres: a bubble a little above and in front of the head's root. */
const BUBBLE = { r: 0.2, y: 0.1, z: 0.02 };

/**
 * The head's real size, hair and all, in head-bone metres: every vertex
 * that moves with the head (its bone, or a hair bone under it), in the
 * model's rest pose. A fixed bubble let big anime hair poke through it.
 * Long hair hanging below the jaw, and stray strands, are left out.
 */
function fitHead(vrm: VRM, head: THREE.Object3D, metres: number): { centre: THREE.Vector3; radius: THREE.Vector3 } | null {
  const under = new Set<THREE.Object3D>();
  head.traverse((o) => under.add(o));
  const points: THREE.Vector3[] = [];
  const v = new THREE.Vector3();
  const toHead = new THREE.Matrix4();
  vrm.scene.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const bones = mesh.skeleton.bones;
    const headIndex = bones.indexOf(head as THREE.Bone);
    if (headIndex < 0) return;
    const ofHead = bones.map((bone) => under.has(bone));
    const position = mesh.geometry.getAttribute("position");
    const index = mesh.geometry.getAttribute("skinIndex");
    const weight = mesh.geometry.getAttribute("skinWeight");
    if (!position || !index || !weight) return;
    toHead.multiplyMatrices(mesh.skeleton.boneInverses[headIndex], mesh.bindMatrix);
    // Every few vertices is plenty for a size, and cheap on a big model.
    const step = position.count > 40000 ? 3 : 1;
    for (let i = 0; i < position.count; i += step) {
      let best = 0;
      let bestWeight = -1;
      for (let k = 0; k < 4; k++) {
        const w = weight.getComponent(i, k);
        if (w > bestWeight) {
          bestWeight = w;
          best = index.getComponent(i, k);
        }
      }
      if (!ofHead[best]) continue;
      v.fromBufferAttribute(position, i).applyMatrix4(toHead).multiplyScalar(metres);
      // The head and the hair round it, not a ponytail down the back.
      if (v.y < -0.06 || v.y > 0.45 || Math.hypot(v.x, v.z) > 0.36) continue;
      points.push(v.clone());
    }
  });
  if (points.length < 50) return null;
  const box = new THREE.Box3().setFromPoints(points);
  const centre = box.getCenter(new THREE.Vector3());
  // How far out it goes each way, past the odd strand (the 97th percentile).
  const reach = (axis: "x" | "y" | "z") => {
    const d = points.map((p) => Math.abs(p[axis] - centre[axis])).sort((a, b) => a - b);
    return d[Math.floor(d.length * 0.97)] + 0.03;
  };
  const clamp = (x: number) => Math.max(0.16, Math.min(0.32, x));
  return { centre, radius: new THREE.Vector3(clamp(reach("x")), clamp(reach("y")), clamp(reach("z"))) };
}

/**
 * The bone to size a helmet from: the one above the neck. First person
 * hides your own head by shrinking the neck (SelfView), and a mirror puts
 * it back for its own picture, so the neck's and the head's scales flip
 * within a frame; sized from either, a helmet flickered in mirrors and, in
 * first person, swelled round your view. The bone above never changes.
 */
const steadyBone = (vrm: VRM, head: THREE.Object3D) => (vrm.humanoid?.getRawBoneNode("neck") ?? head).parent ?? vrm.scene;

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
  bubble.name = "bubble";
  lamp.name = "lamp";
  visorRim.name = "rim";
  for (const part of [bubble, collar, lamp, visorRim]) {
    part.userData.navIgnore = true;
    part.raycast = () => {};
    // Avatars cast no real shadow (VrmAvatar), and nor does what they wear.
    part.castShadow = false;
    // In mirrors from the first frame, not from the mirror's next sweep.
    part.layers.enable(MIRROR_LAYER);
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

/** A pet's helmet: a bubble round its head, a collar at its neck (petHeadBubble). */
function buildPetHelmet(materials: ReturnType<typeof helmetMaterials>, kind: Parameters<typeof petHeadBubble>[0]) {
  const { centre, radius, neck } = petHeadBubble(kind);
  const helmet = new THREE.Group();
  helmet.name = "moon-pet-helmet";
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), materials.glass);
  bubble.position.copy(centre);
  bubble.renderOrder = 2;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(neck, 0.018, 8, 24), materials.collar);
  collar.rotation.x = Math.PI / 2 - 0.5;
  collar.position.set(0, 0, 0.01);
  for (const part of [bubble, collar]) {
    part.userData.navIgnore = true;
    part.raycast = () => {};
    part.castShadow = false;
    part.layers.enable(MIRROR_LAYER);
    helmet.add(part);
  }
  return helmet;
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
  const petWorn = useMemo(() => new Map<THREE.Object3D, THREE.Group>(), []);
  useEffect(
    () => () => {
      for (const [head, helmet] of petWorn) {
        head.remove(helmet);
        helmet.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      }
      petWorn.clear();
    },
    [petWorn]
  );
  const scale = useMemo(() => new THREE.Vector3(), []);
  const sceneScale = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    // The pets too: a bubble on each, off in the domes like everyone's.
    for (const [head, helmet] of petWorn) {
      if (petHeads.has(head as THREE.Bone)) continue;
      head.remove(helmet);
      helmet.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      petWorn.delete(head);
    }
    for (const [head, kind] of petHeads) {
      let helmet = petWorn.get(head);
      if (!helmet) {
        helmet = buildPetHelmet(materials, kind);
        head.add(helmet);
        petWorn.set(head, helmet);
      }
      head.getWorldPosition(at);
      helmet.visible = !insideDome(at.x, at.z);
    }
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
        // Sized to this head and its hair.
        steadyBone(vrm, head).getWorldScale(scale);
        vrm.scene.getWorldScale(sceneScale);
        const fit = scale.x > 1e-6 ? fitHead(vrm, head, scale.x / sceneScale.x) : null;
        if (fit) {
          const { centre, radius } = fit;
          const bubble = helmet.getObjectByName("bubble")!;
          bubble.position.copy(centre);
          bubble.scale.set(radius.x / BUBBLE.r, radius.y / BUBBLE.r, radius.z / BUBBLE.r);
          const rim = helmet.getObjectByName("rim")!;
          rim.position.copy(centre);
          rim.scale.copy(bubble.scale);
          helmet.getObjectByName("lamp")!.position.set(centre.x + radius.x, centre.y + 0.02, centre.z);
        }
        head.add(helmet);
        w = { helmet, head };
        worn.set(vrm, w);
      }
      // Head-sized whatever the model's own scale: undo the armature's (one
      // in centimetres), measured at the steady bone (steadyBone). The neck's
      // and head's own scales still reach the helmet through its parents, so
      // it hides with your head in first person and shows in a mirror.
      steadyBone(vrm, w.head).getWorldScale(scale);
      vrm.scene.getWorldScale(sceneScale);
      if (scale.x > 1e-6) w.helmet.scale.set(sceneScale.x / scale.x, sceneScale.y / scale.y, sceneScale.z / scale.z);
      // In a dome, it's off.
      vrm.scene.getWorldPosition(at);
      w.helmet.visible = !insideDome(at.x, at.z);
    }
  });
  return null;
}
