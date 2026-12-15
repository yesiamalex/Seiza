import { ShadowFocus } from "./ShadowFocus";
import { HiddenTicker } from "./HiddenTicker";
import { Component, Suspense, memo, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { LightZone } from "../multiplayer/types";
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { Box3, PerspectiveCamera, Vector3 } from "three";
import { BaseEnvironment } from "./BaseEnvironment";
import { Outdoors } from "./Outdoors";
import { ImageSkybox, SunsetSky, SUNSET_HORIZON_COLOR } from "./SunsetSky";
import { Constellations } from "./Constellations";
import { deriveObstaclesFromObject, OBSTACLES, setActiveObstacles } from "./layout";
import type { Seat } from "./layout";
import { LightPool } from "./LightPool";
import { SkyDriver } from "../sky/SkyDriver";
import { MEADOW_TREE_AT, MeadowTree, Seasons } from "./Seasons";
import { ModelMountain, Mountain } from "./Mountain";
import { Lift } from "./lift/Lift";
import { setMountain } from "./layout";

/** A world without the mountain: its ground isn't walkable either. */
function NoMountain() {
  useEffect(() => {
    setMountain(false);
    return () => setMountain(true);
  }, []);
  return null;
}
import { Rain } from "./Rain";
import { Beach } from "./Beach";
import type { SkyConfig } from "../sky/skyState";
import type { RoomSky } from "../multiplayer/types";

interface SceneProps {
  sceneUrl?: string;
  /** How far the camera sees, in metres (world.json `viewDistance`): the
   *  sky's size and the fog follow it. Default 260. */
  viewDistance?: number;
  /** Seiza's own rooms and grounds. False for a world made of its own
   *  model (world.json `environment: "model"`): only `sceneUrl` is drawn,
   *  and a double-click on it walks there. */
  builtin?: boolean;
  /** True when `sceneUrl` is a model somebody uploaded through the
   *  in-world editor at runtime, rather than the deployment's own
   *  configured `world.json` scene. Only an uploaded one gets collision
   *  derived from it — see SceneModel. */
  environmentIsCustom?: boolean;
  /** Also derive collision boxes from an uploaded environment's own
   *  geometry, on top of the built-in room's (see SceneModel). Off
   *  means the uploaded model's geometry is walked straight through.
   *  Defaults on. */
  environmentCollision?: boolean;
  skyboxUrl?: string | null;
  onFloorDoubleClick?: (point: THREE.Vector3) => void;
  onSit?: (seat: Seat) => void;
  occupiedSeatId?: string | null;
  /** Light-switch state per zone (see BaseEnvironment's switches). */
  lights?: Record<LightZone, boolean>;
  onToggleLight?: (zone: LightZone, on: boolean) => void;
  /** Any value that changes when shadow-casting geometry changes. */
  shadowRefreshKey?: unknown;
  /** The world's sky (world.json `sky`). Absent or "fixed" keeps the
   *  original still sunset; "realtime" moves it (src/sky/). */
  sky?: SkyConfig;
  /** Out in space: none of the sky, haze, or daylight below (world.json `space`). */
  space?: boolean;
  /** The room's own sky from the edit panel. While set, the sky moves
   *  even if the world's own sky is the still sunset. */
  roomSky?: RoomSky | null;
  /** The tree on the meadow (world.json `meadowTree`): where it stands, or
   *  false for none. Default: on, where it usually stands. */
  meadowTree?: boolean | { x: number; z: number };
  /** Mt. Makiling beyond the meadow's far end (world.json `mountain`), or,
   *  in a model world, where the world puts it. */
  mountain?: boolean | { x: number; z: number; y?: number };
}

/** How often the shadow map is redrawn: every two seconds, for what
 *  changes slowly (a door, the sky's sun). Avatars and rides cast no real
 *  shadow (a blob, see VrmAvatar), so nothing that moves every frame is in
 *  it; ShadowFocus also asks for one when you've moved far enough that
 *  its square should follow you. 12 a second was tried: bodies shaded
 *  themselves from the stale copies and flickered. */
const SHADOW_HZ = 0.5;
const SHADOW_HZ_XR = 0.5;

/**
 * The built-in world doesn't move, so re-rendering the whole scene into the
 * shadow map on every single frame was pure waste — and it was the most
 * expensive thing on the page after the avatars. This renders shadows on
 * demand instead: once at startup, whenever shadow-casting geometry
 * changes, and on a slow heartbeat for anything that loads late.
 *
 * Avatars don't cast shadows (see VrmAvatar.tsx), so nothing that moves
 * continuously depends on this being per-frame.
 */
/** Sets the camera's far plane to the world's view distance. */
function ViewDistance({ far }: { far: number }) {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const before = camera.far;
    camera.far = far;
    camera.updateProjectionMatrix();
    return () => {
      camera.far = before;
      camera.updateProjectionMatrix();
    };
  }, [camera, far]);
  return null;
}

function OnDemandShadows({ refreshKey }: { refreshKey?: unknown }) {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);
  const since = useRef(0);
  useFrame((_, delta) => {
    since.current += delta;
    if (since.current < 1 / (gl.xr.isPresenting ? SHADOW_HZ_XR : SHADOW_HZ)) return;
    since.current = 0;
    gl.shadowMap.needsUpdate = true;
  });

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
  }, [gl, refreshKey]);

  return null;
}

function SceneModel({
  sceneUrl,
  generateCollision,
  onFloorDoubleClick,
}: {
  sceneUrl: string;
  generateCollision: boolean;
  /** For a model world, where the model is the floor: walk to the spot. */
  onFloorDoubleClick?: (point: THREE.Vector3) => void;
}) {
  const { scene } = useGLTF(sceneUrl);

  // A deployer-supplied scene is layered *over* BaseEnvironment rather
  // than replacing it (see the render tree below, and sceneUrl's doc
  // comment in worldConfig.ts), so the built-in room is still standing
  // and its hand-written OBSTACLES are still correct. Geometry brought
  // in by this model, however, has no collision at all: OBSTACLES is a
  // literal list in layout.ts and has never seen it. So the derived
  // boxes are ADDED to the built-in ones, never substituted for them —
  // substituting would delete the collision on walls that are still
  // there, which is a worse bug than the one it fixes.
  //
  // Opt-out rather than mandatory, because derived boxes are
  // approximations from mesh bounding boxes: a deployment whose model
  // is meant to be walked through, or whose derived boxes come out
  // wrong, turns this off and falls back to the built-in room's
  // collision alone.
  //
  // Click-to-move needs no equivalent: useNavMesh already rebuilds from
  // whatever is in the scene graph, so it adapts to this model on its own.
  useEffect(() => {
    if (!generateCollision) return;
    const derived = deriveObstaclesFromObject(scene);
    if (derived.length === 0) {
      console.warn("No collision could be derived from this environment; nothing it adds will be solid.");
      return;
    }
    setActiveObstacles([...OBSTACLES, ...derived]);
    // Reverting is always available and always safe: clearing the
    // uploaded environment from the editor unmounts this component, and
    // this teardown puts the built-in room's own obstacles back exactly
    // as they were. Nothing about the derived set is persisted.
    return () => setActiveObstacles(null);
  }, [scene, generateCollision]);

  // Shadows, as the built-in worlds have them: everything catches them,
  // and what stands up casts them. A model comes with neither switched on,
  // so a campus's floors never showed anyone's shadow. Flat things (floors,
  // ground, rugs) don't cast, which keeps the shadow pass to what makes a
  // shadow; see-through ones (glass) cast nothing, or windows went black.
  useEffect(() => {
    const box = new Box3();
    const size = new Vector3();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.receiveShadow = true;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const clear = materials.every((m) => m && m.transparent && m.opacity < 0.9);
      box.setFromObject(mesh).getSize(size);
      mesh.castShadow = !clear && size.y > 0.25;
    });
  }, [scene]);

  return (
    <primitive
      object={scene}
      onDoubleClick={
        onFloorDoubleClick &&
        ((event: { stopPropagation: () => void; point: THREE.Vector3 }) => {
          event.stopPropagation();
          onFloorDoubleClick(event.point.clone());
        })
      }
    />
  );
}

/**
 * useGLTF suspends while loading (Suspense's fallback covers that fine)
 * but *throws the error* once the fetch rejects — e.g. no scene.glb at
 * this URL, the common case for a fresh deploy. Suspense alone doesn't
 * catch that; without this boundary a missing/broken deployer scene
 * would crash the whole app instead of just falling back to
 * BaseEnvironment underneath it.
 */
class SceneLoadBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("Deployer-supplied scene failed to load; showing the base environment instead.", error);
  }
  render() {
    return this.state.failed ? this.props.fallback ?? null : this.props.children;
  }
}

// Late afternoon: the sun sits low, off the classroom's window wall, so the
// light comes through the windows and rakes across the floor. Shared by the
// light and the sky so the shadows fall the way the sky says they should.
// The lower it sits, the more the atmosphere shader reddens — at the old
// 14° elevation the sky came out pale blue rather than a sunset.
const SUN: [number, number, number] = [-34, 4.6, 14];
/** Haze, so the treeline fades into the sky instead of ending at a hard
 *  edge. It starts well past the building, so nothing indoors is touched. */
const FOG_COLOR = "#e5b489";
const FOG_NEAR = 55;
const FOG_FAR = 210;

/**
 * Lighting is lights and a procedural sky shader, not an image-based
 * environment map. drei's `<Environment preset>` downloads an HDR from a
 * third-party CDN at runtime, which this project shouldn't depend on: a
 * deployment is meant to run entirely on infrastructure the deployer owns,
 * and the room would otherwise go dark whenever that CDN is blocked or
 * offline. `<Sky>` is a shader, so it costs no download.
 *
 * The shadow camera is widened by hand because the default only covers a
 * few metres around the origin — with the built-in world's two rooms, the
 * classroom would have had no shadows at all.
 */
/**
 * Memoized, and worth being careful about: the built-in world is a few
 * hundred meshes, and without this every unrelated state change in App —
 * playing a gesture, a voice level tick five times a second — re-rendered
 * all of them. Keep every prop here stable (see App.tsx's callbacks).
 */
export const Scene = memo(function Scene({
  sceneUrl,
  viewDistance = 260,
  builtin = true,
  environmentIsCustom = false,
  environmentCollision = true,
  skyboxUrl = null,
  onFloorDoubleClick,
  onSit,
  occupiedSeatId,
  lights,
  onToggleLight,
  shadowRefreshKey,
  sky,
  space = false,
  roomSky = null,
  meadowTree = true,
  mountain = true,
}: SceneProps) {
  const moving = sky?.cycle === "realtime" || roomSky !== null;
  const treeX = typeof meadowTree === "object" ? meadowTree.x : MEADOW_TREE_AT[0];
  const treeZ = typeof meadowTree === "object" ? meadowTree.z : MEADOW_TREE_AT[1];
  // Stable while the numbers are, so the tree and its petals don't rebuild.
  const treeAt = useMemo<[number, number] | null>(() => (meadowTree === false ? null : [treeX, treeZ]), [meadowTree === false, treeX, treeZ]); // eslint-disable-line react-hooks/exhaustive-deps
  // Inside the camera's far plane, and the fog reaches full just before it,
  // so nothing pops in at the edge (the defaults are the original 200, 55,
  // and 210 for the 260 m the built-in world uses).
  const skyRadius = viewDistance * (200 / 260);
  const fogNear = Math.max(FOG_NEAR, viewDistance * 0.25);
  const fogFar = viewDistance * (FOG_FAR / 260);
  const vibrance = sky?.vibrance ?? 1;
  // A room sky over a still-sunset world still needs a site to put the sun.
  const skyConfig = useMemo<SkyConfig>(
    () => (sky?.cycle === "realtime" ? sky : { cycle: "realtime", site: sky?.site ?? "manila" }),
    [sky]
  );
  return (
    <>
      <OnDemandShadows refreshKey={shadowRefreshKey} />
      <ShadowFocus />
      <HiddenTicker />
      <ViewDistance far={viewDistance} />
      {space ? null : skyboxUrl ? (
        <SceneLoadBoundary fallback={<SunsetSky sunPosition={SUN} dynamic={moving} radius={skyRadius} vibrance={vibrance} />}>
          <Suspense fallback={<SunsetSky sunPosition={SUN} dynamic={moving} radius={skyRadius} vibrance={vibrance} />}>
            <ImageSkybox url={skyboxUrl} radius={skyRadius} />
          </Suspense>
        </SceneLoadBoundary>
      ) : (
        <SunsetSky sunPosition={SUN} dynamic={moving} radius={skyRadius} vibrance={vibrance} />
      )}
      {/* Seigazing: the real constellations, a little inside the dome (so
          inside every view distance, a headset's too), with a moving sky. */}
      {!space && !skyboxUrl && moving && <Constellations radius={skyRadius * 0.95} />}
      {!space && <fog attach="fog" args={[SUNSET_HORIZON_COLOR, fogNear, fogFar]} />}
      {/* Seiza's own grounds: the meadow, the treeline, and the beach and
          sea past the meadow's east side, in every world built on them. */}
      {builtin && <Outdoors />}
      {builtin && <Beach onSit={onSit} occupiedSeatId={occupiedSeatId} />}
      {builtin && treeAt && <MeadowTree at={treeAt} />}
      {builtin && mountain !== false && <Mountain />}
      {/* The chairlift up it, wherever it stands. */}
      {builtin && mountain !== false && <Lift sit={onSit} />}
      {builtin && mountain === false && <NoMountain />}
      {!builtin && typeof mountain === "object" && <ModelMountain at={mountain} onSit={onSit} occupiedSeatId={occupiedSeatId} />}
      {/* Warm sky above, warmer bounce off the wooden floor below. A big
          share of the light comes from here rather than the sun, which is
          what keeps the shadows soft. */}
      {/* A moving sky brings its own lights, which follow the sun (see
          SkyDriver); the fixed sunset keeps these. */}
      {space ? null : moving ? (
        <>
          <SkyDriver config={skyConfig} room={roomSky} />
          <Rain />
          <Seasons builtin={builtin} tree={treeAt} />
        </>
      ) : (
        <>
          <hemisphereLight args={["#ffe3c2", "#d9b48a", 1.05]} />
          <ambientLight intensity={0.42} color="#ffeada" />
          <directionalLight
            position={SUN}
            intensity={0.95}
            color="#ffcd96"
            castShadow
            // 1024 is plenty for a room this size and a quarter of the fill
            // cost of 2048 on the frames where shadows do get re-rendered.
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0004}
            shadow-normalBias={0.02}
            shadow-camera-left={-30}
            shadow-camera-right={30}
            shadow-camera-top={30}
            shadow-camera-bottom={-30}
            shadow-camera-near={1}
            shadow-camera-far={80}
          />
        </>
      )}
      {/* The lamps' shared point lights (see LightPool.tsx). */}
      <LightPool />
      {builtin && (
        <BaseEnvironment
          onFloorDoubleClick={onFloorDoubleClick}
          onSit={onSit}
          occupiedSeatId={occupiedSeatId}
          lights={lights}
          onToggleLight={onToggleLight}
        />
      )}
      {sceneUrl && (
        <SceneLoadBoundary>
          <Suspense fallback={null}>
            {/* Collision is derived only for a model uploaded at
                runtime. A deployment's own configured scene is part of
                how that world was authored: whoever set it up also owns
                layout.ts and can put real obstacles there, and deriving
                boxes underneath them would silently double up. */}
            <SceneModel
              sceneUrl={sceneUrl}
              generateCollision={builtin && environmentIsCustom && environmentCollision}
              onFloorDoubleClick={builtin ? undefined : onFloorDoubleClick}
            />
          </Suspense>
        </SceneLoadBoundary>
      )}
    </>
  );
});
