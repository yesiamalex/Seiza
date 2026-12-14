import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import { createVRMAnimationClip } from "@pixiv/three-vrm-animation";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { parseVrm } from "../../avatar/selfAvatar";
import { loadVrmAnimation } from "../../avatar/vrmAnimation";
import { BUILTIN_GESTURES, LOCOMOTION_CLIPS } from "../../avatar/builtinMotions.generated";
import { shrinkTextures } from "../../scene/graphics";

/**
 * An uploaded pet's model: fetched, told apart (a person, or anything
 * else), and made cheap to draw. All of it here, when it loads, rather than
 * when it's uploaded, so a pet uploaded before any of this is drawn just as
 * cheaply as one uploaded since: nothing to re-upload or migrate.
 */

/** A pet's textures, at most this many pixels across: it's knee-high. Its
 *  upload is made this small too (PetHud), so that's all anyone downloads. */
export const PET_TEXTURE = 256;
/** The avatars' clips are authored for walking and running at these
 *  speeds (AvatarAnimator), for someone this tall (metres). */
const WALK_SPEED = 3.2;
const RUN_SPEED = 6.1;
const AUTHORED_HEIGHT = 1.6;
/** Farther than this from the camera, a person-pet's pose is worked out
 *  every third frame (its clips still keep time). */
const FAR = 15;

// ---- fetching ---------------------------------------------------------------------

/**
 * A model's bytes, fetched once however many pets use it. Tried again a
 * few times, and a failure not kept: an upload is read back the moment it's
 * stored, by the uploader first, and storage that takes a moment to show a
 * new file answered "not found" just then. Kept, that answer left the
 * uploader with no pet until they reloaded, while everyone else, asking a
 * moment later, saw it.
 */
const fetched = new Map<string, Promise<ArrayBuffer | null>>();
const RETRY_MS = [800, 2500, 6000];
export function petModelBytes(url: string): Promise<ArrayBuffer | null> {
  let pending = fetched.get(url);
  if (pending) return pending;
  pending = (async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(url);
        if (response.ok) return await response.arrayBuffer();
        if (response.status !== 404 || attempt >= RETRY_MS.length) return null;
      } catch {
        if (attempt >= RETRY_MS.length) return null;
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS[attempt]));
    }
  })();
  fetched.set(url, pending);
  // Given up on: the next pet that asks tries afresh.
  void pending.then((bytes) => {
    if (!bytes) fetched.delete(url);
  });
  return pending;
}

/** Whether a .glb is a VRM (a person, with a humanoid skeleton): its JSON
 *  names the VRM extension (VRM 0's or 1's). */
export function isVrm(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 20) return false;
  const view = new DataView(bytes);
  if (view.getUint32(0, true) !== 0x46546c67) return false; // "glTF"
  const length = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a) return false; // "JSON"
  const json = new TextDecoder().decode(new Uint8Array(bytes, 20, Math.min(length, bytes.byteLength - 20)));
  return /"extensionsUsed"\s*:\s*\[[^\]]*"(VRM|VRMC_vrm)"/.test(json);
}

/** Anything else (an animal, a robot): parsed once per model, cloned per pet. */
const parsed = new Map<string, Promise<GLTF | null>>();
export function petGltf(url: string, bytes: ArrayBuffer): Promise<GLTF | null> {
  let pending = parsed.get(url);
  if (!pending) {
    // Meshopt too: models the repo's own tools made smaller are compressed.
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    pending = loader.parseAsync(bytes.slice(0), "").then(
      (gltf) => {
        cheapen(gltf.scene, false);
        return gltf;
      },
      () => null
    );
    parsed.set(url, pending);
  }
  return pending;
}

// ---- drawing cheaply --------------------------------------------------------------

/** Never drawn: an outline pass's slot, kept so the mesh's groups line up. */
const hidden = new THREE.MeshBasicMaterial({ visible: false });

/**
 * Every material a plain lit one (Lambert: one light sum a pixel, no
 * reflections), keeping its picture and colour, its textures shrunk, and
 * outlines (a toon avatar's second pass) not drawn. A person also loses its
 * face's blend shapes (a pet's face doesn't change) and its shadow; an
 * animal keeps its shadow, a few meshes at most.
 */
function cheapen(root: THREE.Object3D, person: boolean) {
  shrinkTextures(root, PET_TEXTURE);
  const made = new Map<THREE.Material, THREE.Material>();
  const plain = (m: THREE.Material): THREE.Material => {
    const known = made.get(m);
    if (known) return known;
    const source = m as THREE.Material & { map?: THREE.Texture | null; color?: THREE.Color; isOutline?: boolean };
    const next = source.isOutline
      ? hidden
      : new THREE.MeshLambertMaterial({
          map: source.map ?? null,
          color: source.color?.clone() ?? new THREE.Color(0xffffff),
          transparent: m.transparent,
          opacity: m.opacity,
          alphaTest: m.alphaTest,
          side: m.side,
          depthWrite: m.depthWrite,
        });
    made.set(m, next);
    return next;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    o.userData.navIgnore = true;
    o.frustumCulled = false;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(plain) : plain(mesh.material);
    mesh.castShadow = !person;
    mesh.receiveShadow = false;
    if (person && mesh.geometry.morphAttributes && Object.keys(mesh.geometry.morphAttributes).length) {
      mesh.geometry.morphAttributes = {};
      mesh.morphTargetInfluences = undefined;
      mesh.morphTargetDictionary = undefined;
    }
  });
  for (const [m, next] of made) if (m !== next) m.dispose();
}

// ---- a person as a pet --------------------------------------------------------------

/** A person-pet: its VRM, the group it stands in, and its pose for a frame. */
export interface PersonPet {
  root: THREE.Group;
  vrm: VRM;
  /** Poses it for this frame: how fast it's going (m/s), how far it's
   *  settled (0 standing to 1 kneeling), and how far from the camera.
   *  False while it has no walk to pose it with (the clips still loading,
   *  or failed): its caller bobs it along instead. */
  update: (dt: number, speed: number, rest: number, distance: number) => boolean;
  dispose: () => void;
}

const restClip = BUILTIN_GESTURES.find((g) => g.name === "seiza")?.url ?? null;

/**
 * A VRM uploaded as a pet: a small person who walks behind you on the
 * avatars' own walk and run, stands in their idle, and kneels in seiza when
 * you sit. Drawn as cheaply as a person can be: joined into a few meshes,
 * plain lit materials, small textures, no outline, no shadow, no face
 * shapes, no hair or skirt physics; and far off, posed every third frame.
 * Each pet parses its own copy (a VRM's skeleton can't be shared).
 */
export async function personPet(bytes: ArrayBuffer, url: string, height: number): Promise<PersonPet> {
  const vrm = await parseVrm(bytes.slice(0), url, PET_TEXTURE);
  cheapen(vrm.scene, true);
  // As tall as asked, feet on the ground, facing -z as pets here do (a VRM 1
  // faces +z; a VRM 0 already faces -z).
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const tall = Math.max(box.max.y - box.min.y, 1e-3);
  const scale = height / tall;
  vrm.scene.scale.setScalar(scale);
  vrm.scene.position.y = -box.min.y * scale;
  vrm.scene.rotation.y = vrm.meta.metaVersion === "1" ? Math.PI : 0;
  const root = new THREE.Group();
  root.add(vrm.scene);
  // The clips' speeds, at this size.
  const size = (tall * scale) / AUTHORED_HEIGHT;
  const walkAt = WALK_SPEED * size;
  const runAt = RUN_SPEED * size;

  const mixer = new THREE.AnimationMixer(vrm.scene);
  const actions: Partial<Record<"idle" | "walk" | "run" | "rest", THREE.AnimationAction>> = {};
  let gone = false;
  const urls = { idle: LOCOMOTION_CLIPS.idle, walk: LOCOMOTION_CLIPS.walk, run: LOCOMOTION_CLIPS.run, rest: restClip };
  void Promise.allSettled(
    Object.entries(urls).map(async ([name, clipUrl]) => {
      if (!clipUrl) return;
      const animation = await loadVrmAnimation(clipUrl);
      if (gone) return;
      const action = mixer.clipAction(createVRMAnimationClip(animation, vrm));
      if (name === "rest") {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      action.setEffectiveWeight(0);
      action.play();
      actions[name as keyof typeof actions] = action;
    })
  );

  let frame = 0;
  let held = 0;
  const update = (dt: number, speed: number, rest: number, distance: number) => {
    held += dt;
    if (!actions.walk) return false;
    if (distance > FAR && frame++ % 3 !== 0) return true;
    const step = held;
    held = 0;
    const moving = THREE.MathUtils.clamp(speed / (walkAt * 0.4), 0, 1);
    const running = THREE.MathUtils.smoothstep(speed, walkAt * 1.05, runAt * 0.9);
    const { idle, walk, run, rest: kneel } = actions;
    if (walk) {
      walk.setEffectiveWeight(moving * (1 - running));
      walk.timeScale = THREE.MathUtils.clamp(speed / walkAt, 0.5, 2.2);
    }
    if (run) {
      run.setEffectiveWeight(moving * running);
      run.timeScale = THREE.MathUtils.clamp(speed / runAt, 0.6, 1.8);
    }
    const settled = (1 - moving) * (kneel ? rest : 0);
    if (kneel) {
      // Knelt from the start of the clip each time it settles, held there.
      if (settled < 0.01) kneel.time = 0;
      kneel.setEffectiveWeight(settled);
    }
    // Whatever's left is standing (and all of it, before the clips load).
    idle?.setEffectiveWeight(Math.max(0, 1 - moving - settled));
    mixer.update(step);
    // The clips move the normalized skeleton; this puts the pose on the
    // model (cheap: no springs, no expressions, no look-at).
    vrm.humanoid.update();
    return true;
  };

  const dispose = () => {
    gone = true;
    mixer.stopAllAction();
    vrm.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (m === hidden) continue;
        (m as THREE.MeshLambertMaterial).map?.dispose();
        m.dispose();
      }
    });
  };
  return { root, vrm, update, dispose };
}
