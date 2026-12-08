/**
 * Your own avatar, loaded once and handed on. The join screen's preview
 * starts it (that's the pre-warm: by the time you press Enter it's built),
 * and the world takes that same model: no second download, no second parse,
 * no second build. Only your own avatar comes from here (VrmAvatar's
 * `self`), never anyone else's: one model can only stand in one place.
 *
 * It's let go (disposed) only when you've changed to another avatar and
 * nothing is showing the old one.
 */
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils, type VRM } from "@pixiv/three-vrm";
import { buildDesignerVrm } from "./designer/buildDesignerVrm";
import { decodeAvatarSpec, isDesignerAvatarUrl } from "./designer/avatarSpec";
import { shrinkTextures, textureCap } from "../scene/graphics";
import { vrmBase, vrmBytes } from "./vrmBytes";
import { joinPrimitives } from "./joinPrimitives";

/** A .vrm file's bytes to a VRM, cleaned up as Seiza shows every avatar. */
export function parseVrm(bytes: ArrayBuffer, url: string, cap: number | null = textureCap()): Promise<VRM> {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  // Its like parts joined first: a VRoid avatar's hundred-odd draws down to its materials' count (joinPrimitives.ts).
  return loader.parseAsync(joinPrimitives(bytes).bytes, vrmBase(url)).then((gltf) => {
    const vrm = gltf.userData.vrm as VRM | undefined;
    if (!vrm) throw new Error(`${url} loaded but contained no VRM data`);
    // three-vrm's recommended post-load cleanup: drops vertices no bone
    // influences and merges duplicate skeletons, which cuts both memory and
    // per-frame skinning cost on typical VRoid exports.
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    // Low graphics (older phones): its textures to 1024 px, a quarter of
    // the GPU memory of 2048 px ones, so a room full of avatars fits.
    if (cap) shrinkTextures(vrm.scene, cap);
    // Skinned meshes keep their rest-pose bounding box, so an animated
    // limb can be culled while still on screen. Avatars are few; never cull.
    vrm.scene.traverse((object) => {
      object.frustumCulled = false;
    });
    return vrm;
  });
}

interface Held {
  url: string;
  vrm: Promise<VRM>;
  users: number;
}
let current: Held | null = null;
const old: Held[] = [];

function letGo(held: Held) {
  held.vrm.then((vrm) => VRMUtils.deepDispose(vrm.scene)).catch(() => {});
}

/** Your avatar at this URL: the one already built, or built now (once). Pair with releaseSelf. */
export function borrowSelf(url: string): Promise<VRM> {
  if (current?.url !== url) {
    if (current) {
      // The one before: kept while something still shows it.
      if (current.users > 0) old.push(current);
      else letGo(current);
    }
    let vrm: Promise<VRM>;
    if (isDesignerAvatarUrl(url)) {
      const spec = decodeAvatarSpec(url);
      vrm = spec ? Promise.resolve(buildDesignerVrm(spec)) : Promise.reject(new Error("Invalid designer avatar"));
    } else vrm = vrmBytes(url).then((bytes) => parseVrm(bytes, url));
    current = { url, vrm, users: 0 };
    const mine = current;
    // A failed load isn't kept: the next try starts again.
    vrm.catch(() => {
      if (current === mine) current = null;
    });
  }
  current.users++;
  return current.vrm;
}

export function releaseSelf(url: string) {
  if (current?.url === url) {
    current.users = Math.max(0, current.users - 1);
    return;
  }
  const i = old.findIndex((h) => h.url === url);
  if (i < 0) return;
  const held = old[i];
  held.users = Math.max(0, held.users - 1);
  if (held.users === 0) {
    old.splice(i, 1);
    letGo(held);
  }
}
