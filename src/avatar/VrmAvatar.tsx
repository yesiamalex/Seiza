import { memo, useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useVrmLoader } from "./useVrmLoader";
import { stirPond } from "../scene/pondActivity";
import { extendHairCollision } from "./springColliders";
import { markForMirrors } from "../scene/Mirror";
import type { VRM } from "@pixiv/three-vrm";
import { avatarDetail, type AvatarDetail } from "../multiplayer/avatarDetail";
import { leanCrowd } from "../scene/graphics";
import { warmPrograms, warmTextures } from "../scene/warmPrograms";
import { outOfSight } from "./outOfSight";
import { skipMatricesWhileHidden } from "../scene/skipHidden";

/** The stand-in capsule, onto the mirrors' layer: once, when it mounts (one
 *  function for every avatar, so a re-render doesn't walk it again). */
const markStandIn = (g: THREE.Group | null) => {
  if (g) markForMirrors(g);
};

export interface VrmAvatarProps {
  url: string;
  position?: [number, number, number];
  rotationY?: number;
  onLoaded?: (vrm: VRM | null) => void;
  /** Update every Nth frame (see AvatarAnimator's prop of the same name). */
  updateEvery?: () => number;
  /** Lower its detail when it's far away or out of view (avatarDetail.ts).
   *  On for everyone else's avatar, a guide, a townsperson; off for your
   *  own and a preview, which are always right in front of you. */
  lod?: boolean;
}

/** Every avatar with level of detail on, for how crowded the scene is. */
/** The longest an arriving avatar waits for its shaders before it's shown anyway. */
const WARM_WAIT_MS = 4000;
const crowd = new Set<object>();
/** How often each avatar rechecks where it is, seconds. */
const LOD_CHECK = 0.25;
/** Out of sight, its animation steps this rarely (it's posed when it's back). */
const HIDDEN_EVERY = 30;
const scratchFeet = new THREE.Vector3();
/** An avatar's size for the view test: a sphere round its middle. */
const BODY_RADIUS = 1.1;
const FULL: AvatarDetail = { every: 1, springs: true, outlines: true };
/** For three.js's own frustum culling of an avatar's skinned meshes: a
 *  sphere round its middle, big enough for any pose (arms out, a kick,
 *  lying down), so it's skipped only when it's really off screen. */
const CULL_CENTRE = new THREE.Vector3(0, 1.0, 0);
const CULL_RADIUS = 2.2;
const scratchFrustum = new THREE.Frustum();
const scratchMatrix = new THREE.Matrix4();
const scratchSphere = new THREE.Sphere();
const scratchEye = new THREE.Vector3();

/** Its outlines, each a second pass over the avatar: an uploaded VRM's MToon
 *  outline materials (its own, per avatar), or a designed avatar's outline
 *  meshes (whose materials are shared between avatars, so the meshes). */
/** How near an avatar casts its shadow (metres): further, in a headset or on lean graphics. */
const SHADOW_NEAR = 18;
/** How near an avatar's textures go up to the GPU before it's ever seen. */
const WARM_TEXTURES_WITHIN = 30;
/** The renderer frame an out-of-sight avatar was last drawn in to send its
 *  body to the GPU: one a frame, so a room's worth don't all go at once. */
let primedFrame = -1;
function takePrimeSlot(frame: number): boolean {
  if (frame === primedFrame) return false;
  primedFrame = frame;
  return true;
}
const SHADOW_NEAR_TIGHT = 10;
/** How many vertices of an uploaded avatar may cast its shadow (its biggest meshes first). */
const CASTER_VERTEX_BUDGET = 45_000;

function outlinesOf(vrm: VRM): { visible: boolean }[] {
  const found: { visible: boolean }[] = [];
  vrm.scene.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.name === "SeizaDesignerOutline") {
      found.push(mesh);
      return;
    }
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if ((m as { isOutline?: boolean }).isOutline) found.push(m);
  });
  return found;
}

// Beyond this much movement in one frame, treat it as a teleport and let
// the spring bones start fresh instead of whipping across the gap.
const TELEPORT_DISTANCE = 1.5;
const SHADOW_RADIUS = 0.34;
/** Whether avatars also cast into the sun's shadow map. Off: see the blob. */
const AVATARS_CAST_SHADOWS = false;

/**
 * Soft blob shadow under every avatar.
 *
 * Avatars deliberately don't cast real shadows: a skinned mesh has to be
 * re-rendered into the shadow map every frame it moves, which is exactly the
 * per-frame cost the rest of the world avoids (see Scene.tsx), and redrawn
 * any less often, a body shades itself from a stale copy and flickers as it
 * walks (tried, 2026-12: back to this). A single
 * textured disc costs one draw call, always points the right way, and does
 * the job a contact shadow actually does — telling you where someone's feet
 * are.
 */
let shadowTexture: THREE.Texture | null | undefined;
function getShadowTexture(): THREE.Texture | null {
  if (shadowTexture !== undefined) return shadowTexture;
  if (typeof document === "undefined") return (shadowTexture = null);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return (shadowTexture = null);
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, "rgba(0,0,0,0.55)");
  gradient.addColorStop(0.55, "rgba(0,0,0,0.28)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  shadowTexture = new THREE.CanvasTexture(canvas);
  return shadowTexture;
}
// Spring-bone integration explodes on long frames (tab switch, hitch).
const MAX_SPRING_DELTA = 1 / 30;

/**
 * Renders one avatar — local, remote, or preview — from any avatar URL
 * useVrmLoader understands (a .vrm file or a designer spec).
 *
 * Orientation: VRM 0.x models face -Z and VRM 1.0 models face +Z (the two
 * specs convert from Unity's axes differently). Seiza's convention is that
 * an avatar at rotationY 0 faces -Z — the direction the camera looks by
 * default — so VRM 1.0 models (including designer avatars) get an extra
 * half turn here. Without it, every VRM 1.0 upload walked backwards.
 *
 * Spring bones (hair, skirts): three-vrm simulates them in world space, so
 * any instant jump in the model's world position flings them. Two guards:
 * the update delta is capped, and a teleport resets the simulation.
 */
function VrmAvatarParts({ url, position = [0, 0, 0], rotationY = 0, onLoaded, updateEvery, lod = true, self = false, remote = false }: VrmAvatarProps & { self?: boolean; remote?: boolean }) {
  const { vrm, error } = useVrmLoader(url || null, self, remote);
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;
  const lastWorld = useRef<THREE.Vector3 | null>(null);
  const scratch = useRef(new THREE.Vector3());
  const updateEveryRef = useRef(updateEvery);
  updateEveryRef.current = updateEvery;
  const throttle = useRef({ frame: 0, pending: 0 });
  const root = useRef<THREE.Group>(null);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const [warmed, setWarmed] = useState<VRM | null>(null);
  const shown = vrm && warmed === vrm ? vrm : null;
  const detail = useRef<{ now: AvatarDetail; checked: number; outlines: { visible: boolean }[]; outlinesShown: boolean; springsOn: boolean; casters: THREE.Object3D[]; castersOn: boolean; hidden: boolean; texturesWarmed: boolean; primed: boolean; priming: number }>({
    now: FULL,
    checked: Infinity,
    outlines: [],
    outlinesShown: true,
    springsOn: true,
    casters: [],
    castersOn: true,
    hidden: false,
    texturesWarmed: false,
    primed: false,
    priming: 0,
  });
  useEffect(() => {
    if (!lod) return;
    const token = {};
    crowd.add(token);
    return () => {
      crowd.delete(token);
    };
  }, [lod]);
  useEffect(() => {
    const d = detail.current;
    d.outlines = vrm ? outlinesOf(vrm) : [];
    d.texturesWarmed = false;
    d.primed = false;
    // Avatars cast no real shadow, only the blob under them (see the blob's
    // note): a body in the sun's shadow map, redrawn a few times a second
    // while it moves every frame, shaded itself from a stale copy of
    // itself, and flickered as it walked. A designed avatar sets castShadow
    // on its own meshes, so it's taken off here. They still catch the
    // world's shadows.
    d.casters = [];
    vrm?.scene.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) node.castShadow = false;
    });
    if (AVATARS_CAST_SHADOWS)
      vrm?.scene.traverse((node) => {
        if ((node as THREE.Mesh).isMesh && node.castShadow) d.casters.push(node);
      });
    // An uploaded VRM comes with none set (a designed avatar sets its own):
    // its body casts one too, cheaply, its biggest skinned meshes up to a
    // budget of vertices (the body and clothes, not every strand and
    // accessory), and never its outline pass.
    if (AVATARS_CAST_SHADOWS && vrm && d.casters.length === 0) {
      const meshes: THREE.Mesh[] = [];
      vrm.scene.traverse((node) => {
        const mesh = node as THREE.SkinnedMesh;
        if (!mesh.isSkinnedMesh || mesh.name === "SeizaDesignerOutline") return;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        if (materials.every((m) => (m as { isOutline?: boolean }).isOutline)) return;
        meshes.push(mesh);
      });
      meshes.sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count);
      let budget = CASTER_VERTEX_BUDGET;
      for (const mesh of meshes) {
        const n = mesh.geometry.attributes.position.count;
        if (n > budget && d.casters.length > 0) continue;
        mesh.castShadow = true;
        d.casters.push(mesh);
        budget -= n;
      }
    }
    d.castersOn = true;
    // Culled frame by frame by three.js when it's off screen, with a sphere
    // generous enough that no pose is ever clipped (the loader turns culling
    // off, because a skinned mesh's own bounds are its rest pose). Your own
    // avatar and previews stay as they are.
    if (vrm && lod) {
      // In each mesh's own space, measured from the avatar's root, so a
      // model whose meshes sit under scaled or moved nodes still gets a
      // sphere round the whole body.
      vrm.scene.updateMatrixWorld(true);
      const rootInverse = new THREE.Matrix4().copy(vrm.scene.matrixWorld).invert();
      const relative = new THREE.Matrix4();
      vrm.scene.traverse((node) => {
        const mesh = node as THREE.SkinnedMesh;
        if (!mesh.isSkinnedMesh) return;
        relative.multiplyMatrices(rootInverse, mesh.matrixWorld);
        const scale = relative.getMaxScaleOnAxis();
        if (!Number.isFinite(scale) || scale <= 0) return;
        const centre = CULL_CENTRE.clone().applyMatrix4(relative.clone().invert());
        mesh.boundingSphere = new THREE.Sphere(centre, CULL_RADIUS / scale);
        mesh.frustumCulled = true;
      });
    }
    d.outlinesShown = true;
    d.springsOn = true;
    d.now = FULL;
    d.checked = Infinity;
  }, [vrm, lod]);

  // Announced once it's in the scene (shown, after its shaders), not as soon
  // as it loads: what's given it (a ride, an instrument's stand, a health
  // bar) hangs on its parent, and before it had one they were skipped and
  // never added (others saw you sitting on the sea, not in your bangka).
  useEffect(() => {
    // Once per model: lets long hair collide with the hips and thighs, not
    // just the torso, so crouching and kneeling don't pass it through the
    // legs (see springColliders.ts).
    if (shown) extendHairCollision(shown);
    // People are what mirrors reflect (scene/Mirror.tsx), until they go.
    const unmark = shown ? markForMirrors(shown.scene) : null;
    onLoadedRef.current?.(shown);
    lastWorld.current = null;
    return () => unmark?.();
  }, [shown]);

  useEffect(() => {
    if (error) console.error("VRM load failed:", error);
  }, [error]);

  // Shown once its shaders are compiled (warmPrograms), off the main thread
  // (after the effects above, which decide what it casts shadows with):
  // drawn straight away, someone arriving in their own VRM compiled them on
  // the spot, and everyone else's world stopped for a moment. The stand-in
  // stays meanwhile; never more than WARM_WAIT_MS.
  useEffect(() => {
    if (!vrm) return;
    let live = true;
    const show = () => live && setWarmed(vrm);
    const timer = window.setTimeout(show, WARM_WAIT_MS);
    warmPrograms(gl, vrm.scene, camera, scene).then(show, show);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [vrm, gl, camera, scene]);
  useFrame(({ camera }, frameDelta) => {
    if (!vrm) return;
    // Where it is, a few times a second: in view or not, how far, how crowded.
    const d = detail.current;
    d.checked += frameDelta;
    if (lod && d.checked > LOD_CHECK) {
      d.checked = 0;
      const view = gl.xr.isPresenting ? gl.xr.getCamera() : camera;
      scratchMatrix.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
      scratchFrustum.setFromProjectionMatrix(scratchMatrix);
      vrm.scene.getWorldPosition(scratchSphere.center);
      scratchSphere.center.y += 0.9;
      scratchSphere.radius = BODY_RADIUS;
      view.getWorldPosition(scratchEye);
      const distance = scratchSphere.center.distanceTo(scratchEye);
      const tight = gl.xr.isPresenting || leanCrowd();
      d.now = avatarDetail({ inView: scratchFrustum.intersectsSphere(scratchSphere), distance, crowd: crowd.size, tight });
      // Out of sight altogether (a storey away in another room, or far off:
      // outOfSight.ts): not drawn, not walked by the scene's matrix update,
      // posed only now and then; its hair reset when it's back.
      scratchFeet.copy(scratchSphere.center).setY(scratchSphere.center.y - 0.9);
      const hidden = outOfSight(scratchEye, scratchFeet, distance);
      // Near, seen or not yet: its textures up ahead of its first frame on
      // screen (warmTextures), so walking into view isn't a stall. Only
      // near: a whole town's people, uploaded, are memory a phone can't spare.
      if (!d.texturesWarmed && distance < WARM_TEXTURES_WITHIN) {
        d.texturesWarmed = true;
        warmTextures(gl, vrm.scene);
      }
      if (hidden && !d.hidden) d.springsOn = false;
      d.hidden = hidden;
      // Out of sight but near (a storey up or down: Seilter's band in the
      // studio over the hall, before a show): drawn for a frame anyway, out
      // of sight through the floor, so its body's on the GPU before it walks
      // into view. A body's first frame sends it all (a designed one's 5 MB
      // and more), and when a show began four came down at once: 42 MB in a
      // frame. One a frame, across the room, and once each.
      const r = root.current;
      if (r && hidden && !d.primed && distance < WARM_TEXTURES_WITHIN && takePrimeSlot(gl.info.render.frame)) {
        d.primed = true;
        d.priming = 2;
        r.visible = true;
      }
      // Every check, not only on a change: the model's group only exists
      // once its shaders are warm, after the first checks have run.
      if (r && r.visible === hidden && d.priming === 0) {
        // Hidden, its matrices aren't walked either (skipHidden.ts): a body's
        // hundred-odd bones each frame, for someone nobody can see.
        skipMatricesWhileHidden(r);
        r.visible = !hidden;
      }
      // For its animator too (AvatarAnimator reads it): posing a body behind
      // you every frame cost as much as drawing the ones in front.
      vrm.scene.userData.seizaDetailEvery = hidden ? HIDDEN_EVERY : d.now.every;
      // Its shadow only near: far off, a figure's shadow is a few pixels, but
      // drawing it means skinning the whole body a second time, each frame.
      const shadows = distance < (tight ? SHADOW_NEAR_TIGHT : SHADOW_NEAR);
      if (shadows !== d.castersOn) {
        d.castersOn = shadows;
        for (const m of d.casters) m.castShadow = shadows;
      }
      if (d.now.outlines !== d.outlinesShown) {
        d.outlinesShown = d.now.outlines;
        for (const m of d.outlines) m.visible = d.now.outlines;
      }
    }
    // Drawn once while out of sight (above): hidden again after its frame.
    if (d.priming > 0 && --d.priming === 0 && d.hidden && root.current) {
      skipMatricesWhileHidden(root.current);
      root.current.visible = false;
    }
    if (d.hidden) return;
    const every = Math.max(1, Math.round(updateEveryRef.current?.() ?? 1), d.now.every);
    const t = throttle.current;
    t.frame += 1;
    t.pending += frameDelta;
    if (every > 1 && t.frame % every !== 0) return;
    const delta = t.pending;
    t.pending = 0;
    const world = vrm.scene.getWorldPosition(scratch.current);
    if (lastWorld.current && world.distanceTo(lastWorld.current) > TELEPORT_DISTANCE) {
      vrm.springBoneManager?.reset();
    }
    lastWorld.current = (lastWorld.current ?? new THREE.Vector3()).copy(world);
    if (d.now.springs) {
      // Hair back on after a while still: from where it is, not a fling.
      if (!d.springsOn) vrm.springBoneManager?.reset();
      d.springsOn = true;
      vrm.update(Math.min(delta, MAX_SPRING_DELTA));
    } else {
      // Far away: everything VRM.update does but the hair and clothes physics.
      d.springsOn = false;
      vrm.humanoid.update();
      vrm.lookAt?.update(delta);
      vrm.expressionManager?.update();
      vrm.nodeConstraintManager?.update();
    }
    // Wading ripples (pondActivity.ts): a distance check, and only does
    // anything for an avatar actually standing in the pond.
    stirPond(vrm.scene.uuid, world.x, world.z);
  });

  if (!shown) {
    // No avatar URL, or it failed to load (or it's still compiling) — a neutral stand-in rather than
    // an invisible player. A person too, to a mirror: drawn live there, and
    // left out of its still of the room (unmarked, the still kept the
    // capsule you arrived as, standing in the mirror after you'd loaded).
    return (
      <group position={position} rotation={[0, rotationY, 0]} ref={markStandIn}>
        <mesh position={[0, 0.9, 0]} castShadow>
          <capsuleGeometry args={[0.28, 1.0, 6, 12]} />
          <meshStandardMaterial color="#9aa0aa" roughness={0.7} />
        </mesh>
      </group>
    );
  }

  const facingOffset = shown.meta.metaVersion === "1" ? Math.PI : 0;
  const shadow = getShadowTexture();
  return (
    <group ref={root} position={position} rotation={[0, rotationY, 0]}>
      <primitive object={shown.scene} rotation={[0, facingOffset, 0]} />
      {shadow && (
        <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} userData={{ navIgnore: true }} renderOrder={-1}>
          <circleGeometry args={[SHADOW_RADIUS, 20]} />
          <meshBasicMaterial map={shadow} transparent depthWrite={false} opacity={0.75} />
        </mesh>
      )}
    </group>
  );
}

/** Memoized: a remote player's avatar re-renders with every step they take
 *  (its position changes), and this needn't (its props don't). */
export const VrmAvatar = memo(VrmAvatarParts);
