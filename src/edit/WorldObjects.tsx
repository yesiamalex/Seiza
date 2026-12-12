import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TransformControls, useGLTF } from "@react-three/drei";
import { mergeStaticMeshes, tameCostlyMaterials } from "./modelTools";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { createPortal, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { OBJECT_SCALE_RANGE, isTextObjectKind, type WorldObject } from "../multiplayer/types";
import { placedBedSeat, placedChairSeat, type Seat } from "../scene/layout";
import { Bed } from "../scene/Bed";
import { Chair } from "../scene/Chair";
import { Table } from "../scene/Table";
import { Mirror } from "../scene/Mirror";
import { Ball } from "../scene/Ball";
import { flatPick, heldNow } from "./heldStore";
import { SeatPad } from "../scene/SeatPad";
import { VideoPanel } from "../media/VideoPanel";
import { createScreenPlaceholder, createTextTexture } from "./textTexture";
import { setGizmoDragging } from "./gizmoState";
import { lightZoneAt, nightNeed, roomLights, signWashTexture } from "../scene/roomLights";
import { viewerPosition } from "../xr/viewer";
import { diagnoseVideo, videoProblemText, type VideoProblem } from "../media/videoLink";
import { createStore, useStore } from "../addons/store";
import { clock } from "../scene/rideClock";
import { voiceAudioContext } from "../media/audioContext";
import { screenVolume } from "../media/meshPolicy";
import { soundZoneAt, throughWalls, wallsBetween } from "../scene/layout";
import { L, useLang } from "../i18n/lang";

/** What the gizmo does: move, turn, or resize (always evenly, every way at once). */
export type TransformMode = "translate" | "rotate" | "scale";

/** The viewer's eyes in the world (see viewerPosition). */
const scratchEye = new THREE.Vector3();

interface WorldObjectsProps {
  objects: Record<string, WorldObject>;
  editMode: boolean;
  selectedId: string | null;
  transformMode: TransformMode;
  onSelect: (id: string) => void;
  onMove: (id: string, position: [number, number, number], rotationY: number) => void;
  /** Resize it: the new scale, when a Resize drag ends. */
  onScale?: (id: string, scale: number) => void;
  /** Click a board or a note to write on it. */
  onEditText?: (object: WorldObject) => void;
  /** Click a screen to start presenting on it, or to stop. */
  onPresentToggle?: (object: WorldObject) => void;
  /** Click a picture to see it large, with its link if it has one. */
  onOpenImage?: (object: WorldObject) => void;
  /** The live picture for a screen, when somebody is presenting on it. */
  resolveScreenStream?: (object: WorldObject) => MediaStream | null;
  /** Sit on a placed chair. Omitted in edit mode, where a click selects the
   *  chair to move instead — the same rule the built-in seats follow. */
  onSit?: (seat: Seat) => void;
  /** Id of the seat this player currently occupies, built-in or placed. */
  occupiedSeatId?: string | null;
}

/** Renders every synced world object; in edit mode, the selected one gets
 *  a drag/rotate gizmo (see src/edit/EditToolbar.tsx for spawn/delete UI). */
export function WorldObjects({
  objects,
  editMode,
  selectedId,
  transformMode,
  onSelect,
  onMove,
  onScale,
  onEditText,
  onPresentToggle,
  onOpenImage,
  resolveScreenStream,
  onSit,
  occupiedSeatId,
}: WorldObjectsProps) {
  return (
    <>
      {Object.values(objects).map((obj) => (
        <PlacedObject
          key={obj.id}
          object={obj}
          editMode={editMode}
          selected={obj.id === selectedId}
          onSelect={onSelect}
          onMove={onMove}
          onScale={onScale}
          transformMode={transformMode}
          onEditText={onEditText}
          onOpenImage={onOpenImage}
          onPresentToggle={onPresentToggle}
          screenStream={obj.kind === "screen" ? (resolveScreenStream?.(obj) ?? null) : null}
          onSit={onSit}
          occupiedSeatId={occupiedSeatId}
        />
      ))}
    </>
  );
}

interface PlacedObjectProps {
  object: WorldObject;
  editMode: boolean;
  selected: boolean;
  transformMode: TransformMode;
  onSelect: (id: string) => void;
  onMove: (id: string, position: [number, number, number], rotationY: number) => void;
  /** Resize it: the new scale, when a Resize drag ends. */
  onScale?: (id: string, scale: number) => void;
  onEditText?: (object: WorldObject) => void;
  onPresentToggle?: (object: WorldObject) => void;
  onOpenImage?: (object: WorldObject) => void;
  screenStream: MediaStream | null;
  onSit?: (seat: Seat) => void;
  occupiedSeatId?: string | null;
}

function PlacedObject({
  object,
  editMode,
  selected,
  onSelect,
  onMove,
  onScale,
  transformMode,
  onEditText,
  onPresentToggle,
  onOpenImage,
  screenStream,
  onSit,
  occupiedSeatId,
}: PlacedObjectProps) {
  const groupRef = useRef<THREE.Group>(null);
  const hovering = useRef(false);
  // Held or thrown (edit/Grab.tsx, heldStore.ts): drawn where it is now,
  // and back where the room has it once that stops.
  const wasHeld = useRef(false);
  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const held = heldNow(object.id);
    if (held) {
      group.position.set(held.position[0], held.position[1], held.position[2]);
      group.rotation.y = held.rotationY;
      wasHeld.current = true;
    } else if (wasHeld.current) {
      wasHeld.current = false;
      group.position.set(object.position[0], object.position[1], object.position[2]);
      group.rotation.y = object.rotationY;
    }
  });

  // Boards and screens are used, not just arranged, so they answer clicks
  // outside edit mode too. The server still decides whether a write is
  // allowed (worker/room.ts).
  const interactive =
    !editMode &&
    (object.kind === "ball" ||
      (isTextObjectKind(object.kind) && !!onEditText) || (object.kind === "screen" && !!onPresentToggle) || (object.kind === "image" && !!onOpenImage) || object.kind === "video");

  useEffect(
    () => () => {
      if (hovering.current) document.body.style.cursor = "";
    },
    []
  );

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (editMode) {
      event.stopPropagation();
      onSelect(object.id);
      return;
    }
    if (object.kind === "ball") {
      // Picked up: Grab.tsx holds it in front of you, and the next click throws it.
      event.stopPropagation();
      flatPick.id = object.id;
    } else if (isTextObjectKind(object.kind) && onEditText) {
      event.stopPropagation();
      onEditText(object);
    } else if (object.kind === "screen" && onPresentToggle) {
      event.stopPropagation();
      onPresentToggle(object);
    } else if (object.kind === "image" && onOpenImage) {
      event.stopPropagation();
      onOpenImage(object);
    } else if (object.kind === "video") {
      // Zoomed in, for this viewer: a big copy in front of them (VideoTheatre).
      event.stopPropagation();
      zoomedVideo.set(zoomedVideo.get() === object.id ? null : object.id);
    }
  };

  const handleChangeEnd = () => {
    const group = groupRef.current;
    if (!group) return;
    if (transformMode === "scale") {
      const scale = THREE.MathUtils.clamp(group.scale.x, OBJECT_SCALE_RANGE.min, OBJECT_SCALE_RANGE.max);
      group.scale.setScalar(scale);
      if (Math.abs(scale - object.scale) > 1e-4) onScale?.(object.id, scale);
      return;
    }
    onMove(object.id, [group.position.x, group.position.y, group.position.z], group.rotation.y);
  };
  // Resizing evenly: whichever handle is dragged, every axis follows it, so
  // a model is made bigger or smaller, never squashed.
  const evenScale = () => {
    const group = groupRef.current;
    if (!group || transformMode !== "scale") return;
    const { x, y, z } = group.scale;
    const base = object.scale;
    const pick = [x, y, z].reduce((a, c) => (Math.abs(c - base) > Math.abs(a - base) ? c : a), base);
    group.scale.setScalar(THREE.MathUtils.clamp(pick, OBJECT_SCALE_RANGE.min, OBJECT_SCALE_RANGE.max));
  };

  // Yaw first, then tilt, which is how placing something flat on a desk and
  // then turning it reads to a person.
  const rotation = useMemo(
    () => new THREE.Euler(object.pitch ?? 0, object.rotationY, 0, "YXZ"),
    [object.pitch, object.rotationY]
  );

  return (
    <>
      <group
        ref={groupRef}
        position={object.position}
        rotation={rotation}
        scale={object.scale}
        onClick={handleClick}
        onPointerOver={
          interactive
            ? (event) => {
                event.stopPropagation();
                hovering.current = true;
                document.body.style.cursor = "pointer";
              }
            : undefined
        }
        onPointerOut={
          interactive
            ? () => {
                hovering.current = false;
                document.body.style.cursor = "";
              }
            : undefined
        }
      >
        <ObjectGeometry object={object} screenStream={screenStream} />
      </group>
      {/* The chair's click pad is a sibling of the chair, not a child: the
          seat is already in world coordinates, so putting it inside a group
          that carries the object's own rotation and scale would apply both
          of them twice. */}
      {object.kind === "chair" && onSit && (
        <SeatPad
          seat={placedChairSeat(object.id, object.position, object.rotationY, object.scale)}
          onSit={onSit}
          occupied={occupiedSeatId === object.id}
        />
      )}
      {object.kind === "bed" && onSit && (
        <SeatPad
          seat={placedBedSeat(object.id, object.position, object.rotationY, object.scale)}
          onSit={onSit}
          occupied={occupiedSeatId === object.id}
        />
      )}
      {editMode && selected && groupRef.current && (
        <TransformControls
          object={groupRef.current}
          mode={transformMode}
          onObjectChange={evenScale}
          // Reported so PlayerRig can tell a gizmo drag from a
          // look-around drag — see gizmoState.ts.
          onMouseDown={() => setGizmoDragging(true)}
          onMouseUp={() => {
            setGizmoDragging(false);
            handleChangeEnd();
          }}
        />
      )}
    </>
  );
}

function ObjectGeometry({ object, screenStream }: { object: WorldObject; screenStream: MediaStream | null }) {
  if (object.kind === "model" && object.modelUrl) {
    return <ModelGeometry url={object.modelUrl} />;
  }
  // Chairs use the room's own furniture materials rather than the object's
  // colour: a chair is furniture, and one that matches the classroom's
  // chairs is what makes a placed one look placed rather than pasted in.
  if (object.kind === "chair") return <Chair />;
  if (object.kind === "bed") return <Bed />;
  if (object.kind === "table") return <Table />;
  if (object.kind === "mirror") return <Mirror />;
  if (object.kind === "ball") return <Ball color={object.color} />;
  if (object.kind === "image" && object.src) return <ImageObject object={object} />;
  if (object.kind === "video" && object.src) return <VideoObject object={object} />;
  switch (object.kind) {
    case "text":
      return <TextSurfaceObject object={object} />;
    case "sign":
      return <SignObject object={object} />;
    case "screen":
      return <ScreenObject object={object} stream={screenStream} />;
    case "sphere":
      return (
        <mesh castShadow receiveShadow>
          <sphereGeometry args={[0.5, 24, 16]} />
          <meshStandardMaterial color={object.color} roughness={0.7} />
        </mesh>
      );
    case "cylinder":
      return (
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[0.5, 0.5, 1, 20]} />
          <meshStandardMaterial color={object.color} roughness={0.7} />
        </mesh>
      );
    case "box":
    default:
      return (
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={object.color} roughness={0.7} />
        </mesh>
      );
  }
}

/**
 * A board or a note. Which one it is comes from how it's tilted: anything
 * lying flat is a sheet of paper, anything upright is a framed board. That
 * avoids carrying a second field over the wire for what is really the same
 * object used two ways.
 */
/**
 * A signboard: a dark panel with large centred lettering, on a post when
 * it is standing on the ground and bare when it is mounted up a wall.
 *
 * The post is decided by height rather than by a separate field or a
 * second object kind. A sign near the floor is a garden or corridor sign
 * and needs legs; one at head height or above is a plaque and would look
 * absurd with a post running down through the wall behind it. Deriving
 * it means the same object does both jobs and there is nothing extra to
 * get wrong when placing one.
 */
const SIGN_POST_MAX_Y = 1.5;

function SignObject({ object }: { object: WorldObject }) {
  const drawn = useMemo(() => createTextTexture(object.text ?? "", "sign", object.color), [object.text, object.color]);
  useEffect(() => () => drawn?.texture.dispose(), [drawn]);
  if (!drawn) return null;

  const height = 0.62;
  const width = height * drawn.aspect;
  // Object transforms are applied by the parent group, so the sign's own
  // height above the floor is what the post has to span.
  const standing = object.position[1] <= SIGN_POST_MAX_Y;
  const postHeight = Math.max(0, object.position[1] - height / 2);

  return (
    <group>
      {/* Panel, with its frame set back so the two don't fight for the
          same pixels — the same lesson as the notice board below. */}
      <mesh position={[0, 0, -0.035]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.06, height + 0.06, 0.06]} />
        <meshStandardMaterial color="#6f4a2e" roughness={0.7} />
      </mesh>
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={drawn.texture} toneMapped={false} />
      </mesh>
      {/* Readable from behind too, rather than vanishing. */}
      <mesh position={[0, 0, -0.071]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={drawn.texture} toneMapped={false} />
      </mesh>

      {standing && postHeight > 0.05 && (
        <group position={[0, -height / 2 - postHeight / 2, -0.035]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.035, 0.042, postHeight, 10]} />
            <meshStandardMaterial color="#6f4a2e" roughness={0.8} />
          </mesh>
          {/* A small base, so it reads as planted rather than floating. */}
          <mesh position={[0, -postHeight / 2 + 0.02, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.13, 0.15, 0.04, 12]} />
            <meshStandardMaterial color="#5d4028" roughness={0.9} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function TextSurfaceObject({ object }: { object: WorldObject }) {
  const flat = Math.abs(object.pitch ?? 0) > 0.6;
  const drawn = useMemo(
    () => createTextTexture(object.text ?? "", flat ? "note" : "board", object.color),
    [object.text, flat, object.color]
  );
  useEffect(() => () => drawn?.texture.dispose(), [drawn]);
  // Washed from the top as if by a lamp over it, while the room's lights are
  // on at night, so the writing stays readable. A light map, not a light:
  // it costs nothing to draw.
  const face = useMemo(
    () => new THREE.MeshStandardMaterial({ map: drawn?.texture ?? null, roughness: 0.85, lightMap: signWashTexture(), lightMapIntensity: 0 }),
    [drawn]
  );
  useEffect(() => () => face.dispose(), [face]);
  const zone = lightZoneAt(object.position[0], object.position[2]);
  const wash = useRef(0);
  useFrame((_, delta) => {
    const target = (roomLights[zone] ? 2.2 : 0.25) * nightNeed();
    wash.current += (target - wash.current) * (1 - Math.exp(-delta / 0.12));
    face.lightMapIntensity = wash.current;
  });
  if (!drawn) return null;

  const height = flat ? 0.6 : 1;
  const width = height * drawn.aspect;

  return (
    <group>
      {/* The frame sits behind the writing surface and is deliberately a
          little smaller in front: its front face used to land at exactly
          z=0, the same plane as the text, so the two fought for pixels and
          the brown showed through the white. */}
      {!flat && (
        <mesh position={[0, 0, -0.045]} castShadow receiveShadow>
          <boxGeometry args={[width + 0.1, height + 0.1, 0.07]} />
          <meshStandardMaterial color="#9d6a41" roughness={0.65} />
        </mesh>
      )}
      {flat && (
        <mesh position={[0, 0, -0.008]} receiveShadow>
          <boxGeometry args={[width + 0.01, height + 0.01, 0.006]} />
          <meshStandardMaterial color="#ffffff" roughness={0.95} />
        </mesh>
      )}
      <mesh position={[0, 0, 0.004]} material={face}>
        <planeGeometry args={[width, height]} />
      </mesh>
    </group>
  );
}

/** A picture or a clip is one unit tall at scale 1, and as wide as its own
 *  aspect ratio makes it — so placing one never distorts it. */
const PICTURE_HEIGHT = 1;
/** Stop decoding a world video past this far from the camera. */
const VIDEO_DISTANCE = 26;

/**
 * A picture hung in the world.
 *
 * The texture is loaded directly rather than through drei's useTexture
 * because a failed load must not take the room down with it: these URLs
 * come from whoever placed the object, and a 404 or a deleted asset is an
 * ordinary thing that should leave a blank frame on the wall, not a
 * suspended tree that never resolves.
 */
function ImageObject({ object }: { object: WorldObject }) {
  const [state, setState] = useState<{ texture: THREE.Texture; aspect: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const src = object.src ?? "";

  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    setState(null);
    setFailed(false);
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      src,
      (texture) => {
        if (cancelled) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        const { width, height } = texture.image as { width: number; height: number };
        setState({ texture, aspect: height > 0 ? width / height : 1 });
      },
      undefined,
      () => {
        if (!cancelled) setFailed(true);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => () => state?.texture.dispose(), [state]);

  const aspect = state?.aspect ?? 1.5;
  const width = PICTURE_HEIGHT * aspect;

  return (
    <group>
      {/* Frame. Also what you see while the picture is still loading, and
          all you see if it never arrives. */}
      <mesh position={[0, 0, -0.03]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.08, PICTURE_HEIGHT + 0.08, 0.05]} />
        <meshStandardMaterial color={failed ? "#5a4038" : object.color} roughness={0.6} />
      </mesh>
      {state && (
        <mesh position={[0, 0, 0.004]}>
          <planeGeometry args={[width, PICTURE_HEIGHT]} />
          <meshBasicMaterial map={state.texture} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * A video playing on a panel in the world, from a URL: the room keeps the
 * link, and every viewer plays it at the same moment (the shared wall
 * clock), so it's one showing for the room. Its sound is the room's, as a
 * real one's would be: from the panel, by distance and through walls
 * (routeVideoSound); clicked, it's zoomed in on for that viewer (Theatre),
 * heard in full, on a screen or in a headset.
 *
 * Decoding is gated on distance for the same reason VideoPanel gates remote
 * cameras: a room with several of these would otherwise decode all of them
 * every frame whether or not anyone can see them.
 */
/** The video this viewer has zoomed in on, if any (one at a time). */
export const zoomedVideo = createStore<string | null>(null);
/** The shared screen this viewer has zoomed in on in a headset (App sets
 *  it; on a flat screen the zoom is ScreenZoomOverlay instead). */
export const zoomedScreen = createStore<string | null>(null);

/** How far in front of the viewer the zoomed copy hangs, and how wide. */
const THEATRE_DISTANCE = 1.7;
const THEATRE_WIDTH = 2.6;
/** Walk this far from where you zoomed in and it goes back to the wall. */
const THEATRE_LEAVE = 3.5;
/** Off the shared clock by more than this (seconds), and it's put back in step. */
const SYNC_SLACK = 0.6;

/**
 * Something zoomed in on (a placed video, a shared screen): the same
 * picture (its own texture, no second download) on a big panel in the
 * room, hung in front of you where you were looking when you clicked, so
 * it works the same on a screen and in a headset (the scene's own, not a
 * page over it). Click it, press Esc, or walk off, and it's gone. Hung
 * once, not stuck to your head: comfortable in VR.
 */
function Theatre({ texture, aspect, onClose }: { texture: THREE.Texture; aspect: number; onClose: () => void }) {
  const scene = useThree((state) => state.scene);
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const place = useMemo(() => {
    const eye = gl.xr.isPresenting ? gl.xr.getCamera() : camera;
    const at = viewerPosition(eye, new THREE.Vector3());
    const facing = new THREE.Vector3();
    eye.getWorldDirection(facing);
    facing.y = 0;
    if (facing.lengthSq() < 1e-6) facing.set(0, 0, -1);
    facing.normalize();
    const position = at.clone().addScaledVector(facing, THEATRE_DISTANCE);
    return { from: at, position, yaw: Math.atan2(-facing.x, -facing.z) };
    // Placed once, where you were looking as you clicked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useFrame((state) => {
    if (viewerPosition(state.camera, scratchEye).distanceTo(place.from) > THEATRE_LEAVE) onClose();
  });
  const height = THEATRE_WIDTH / aspect;
  return createPortal(
    <group position={place.position} rotation={[0, place.yaw, 0]}>
      <mesh position={[0, 0, -0.02]}>
        <planeGeometry args={[THEATRE_WIDTH + 0.08, height + 0.08]} />
        <meshBasicMaterial color="#0b0d12" />
      </mesh>
      <mesh
        onClick={(event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          onClose();
        }}
      >
        <planeGeometry args={[THEATRE_WIDTH, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>,
    scene
  );
}

/**
 * A shared screen, zoomed in on in a headset: the stream that's already
 * arriving for the wall panel, drawn again on the theatre's (no second
 * subscription, nothing asked of the presenter). Its sound is the room's
 * screen audio, which plays at full for whoever's zoomed in
 * (useRealtimeMedia's setZoomedScreenPeer), so this element stays muted.
 */
function StreamTheatre({ stream, onClose }: { stream: MediaStream; onClose: () => void }) {
  const [aspect, setAspect] = useState(16 / 9);
  const { video, texture } = useMemo(() => {
    const element = document.createElement("video");
    element.muted = true;
    element.playsInline = true;
    element.autoplay = true;
    element.srcObject = stream;
    const created = new THREE.VideoTexture(element);
    created.colorSpace = THREE.SRGBColorSpace;
    created.minFilter = THREE.LinearFilter;
    created.generateMipmaps = false;
    return { video: element, texture: created };
  }, [stream]);
  useEffect(() => {
    const sized = () => video.videoWidth > 0 && setAspect(video.videoWidth / video.videoHeight);
    video.addEventListener("resize", sized);
    video.addEventListener("loadedmetadata", sized);
    void video.play().catch(() => {});
    return () => {
      video.removeEventListener("resize", sized);
      video.removeEventListener("loadedmetadata", sized);
      video.pause();
      video.srcObject = null;
      texture.dispose();
    };
  }, [video, texture]);
  return <Theatre texture={texture} aspect={aspect} onClose={onClose} />;
}

/** A placed video's sound, as loud as a screen's in the room, under the voices. */
const VIDEO_LOUDNESS = 0.8;

interface VideoSound {
  context: AudioContext;
  gain: GainNode;
  muffle: BiquadFilterNode;
  walls: GainNode;
}

/**
 * A placed video's sound in the room, as a real one's would be: from its
 * panel, fading with distance (as a shared screen's does: screenVolume),
 * quieter and muffled through each wall or shut door between (the walls'
 * sound zones), and in full for whoever's zoomed in. Through the page's
 * shared audio (audioContext.ts), so it follows the same unlocking as the
 * voices. Made once, on first coming near (an element can feed only one).
 */
function routeVideoSound(video: HTMLVideoElement): VideoSound | null {
  try {
    const context = voiceAudioContext();
    const source = context.createMediaElementSource(video);
    const gain = context.createGain();
    gain.gain.value = 0;
    const muffle = context.createBiquadFilter();
    muffle.type = "lowpass";
    muffle.Q.value = Math.SQRT1_2;
    muffle.frequency.value = 20000;
    const walls = context.createGain();
    source.connect(gain).connect(muffle).connect(walls).connect(context.destination);
    return { context, gain, muffle, walls };
  } catch {
    // No Web Audio, or the element was already taken: it stays silent, as before.
    return null;
  }
}

/**
 * Its sound on. A video may start by itself only while muted, so it starts
 * that way and is unmuted once the page may play sound (after any click or
 * tap in it: joining is one). Where a browser still won't (Safari, most
 * strictly), it goes back to playing muted and tries again inside the
 * next tap, click or key, which a browser always allows.
 */
function soundOn(video: HTMLVideoElement) {
  let retrying = false;
  const retry = () => {
    if (retrying) return;
    retrying = true;
    const inGesture = () => {
      removeEventListener("pointerdown", inGesture, true);
      removeEventListener("keydown", inGesture, true);
      retrying = false;
      video.muted = false;
      void video.play().catch(() => {
        video.muted = true;
        void video.play().catch(() => {});
      });
    };
    addEventListener("pointerdown", inGesture, true);
    addEventListener("keydown", inGesture, true);
  };
  // Unmuted without leave, some browsers pause it: back to muted, and wait.
  const paused = () => {
    if (!video.muted) {
      video.muted = true;
      void video.play().catch(() => {});
      retry();
    }
  };
  video.addEventListener("pause", paused, { once: true });
  window.setTimeout(() => video.removeEventListener("pause", paused), 1000);
  video.muted = false;
  void video.play().catch(paused);
}

/** A note on a video panel's face: why it can't play, or "tap to play". */
function videoNoteTexture(title: string, body: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#1d212b";
  ctx.fillRect(0, 0, 640, 360);
  ctx.fillStyle = "#ffd27a";
  ctx.font = "700 34px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(title, 320, 70, 600);
  ctx.fillStyle = "#e8ecf2";
  ctx.font = "400 22px system-ui, sans-serif";
  // Wrapped to the panel, by words (by characters for Japanese).
  const words = body.includes(" ") ? body.split(" ") : [...body];
  const join = body.includes(" ") ? " " : "";
  let line = "";
  let y = 122;
  for (const word of words) {
    const next = line ? line + join + word : word;
    if (ctx.measureText(next).width > 580 && line) {
      ctx.fillText(line, 320, y);
      line = word;
      y += 30;
      if (y > 340) break;
    } else line = next;
  }
  if (y <= 340) ctx.fillText(line, 320, y);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function VideoObject({ object }: { object: WorldObject }) {
  const lang = useLang();
  const zoomed = useStore(zoomedVideo) === object.id;
  const meshRef = useRef<THREE.Mesh>(null);
  const [aspect, setAspect] = useState(16 / 9);
  const [failed, setFailed] = useState(false);
  // Why it won't play (asked of its host: videoLink.ts), or that this
  // browser wants a tap first (iPhone Low Power Mode refuses even muted autoplay).
  const [problem, setProblem] = useState<VideoProblem | "tap" | null>(null);
  // Its sound in the room (routeVideoSound), once it's first been near.
  const sound = useRef<VideoSound | null>(null);
  const elapsed = useRef(0);
  const playing = useRef(false);
  const src = object.src ?? "";

  const video = useMemo(() => {
    if (!src || typeof document === "undefined") return null;
    const element = document.createElement("video");
    element.src = src;
    element.crossOrigin = "anonymous";
    element.muted = true;
    element.loop = true;
    element.playsInline = true;
    element.preload = "metadata";
    element.autoplay = false;
    return element;
  }, [src]);

  const texture = useMemo(() => {
    if (!video) return null;
    const created = new THREE.VideoTexture(video);
    created.colorSpace = THREE.SRGBColorSpace;
    created.minFilter = THREE.LinearFilter;
    created.magFilter = THREE.LinearFilter;
    created.generateMipmaps = false;
    return created;
  }, [video]);

  useEffect(() => {
    if (!video) return;
    const onMetadata = () => {
      if (video.videoWidth > 0) setAspect(video.videoWidth / video.videoHeight);
    };
    const onError = () => {
      setFailed(true);
      void diagnoseVideo(video.currentSrc || video.src).then(setProblem);
    };
    video.addEventListener("loadedmetadata", onMetadata);
    video.addEventListener("error", onError);
    return () => {
      video.removeEventListener("loadedmetadata", onMetadata);
      video.removeEventListener("error", onError);
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [video]);

  useEffect(() => () => texture?.dispose(), [texture]);

  useFrame((state, delta) => {
    const mesh = meshRef.current;
    if (!mesh || !video) return;
    elapsed.current += delta;
    if (elapsed.current < 0.25) return;
    elapsed.current = 0;
    const near = zoomed || viewerPosition(state.camera, scratchEye).distanceTo(mesh.getWorldPosition(scratchPosition)) <= VIDEO_DISTANCE;
    mesh.visible = near && !failed;
    // Its sound: from the panel, by distance and walls, in full when zoomed.
    if (near && playing.current && !failed && !sound.current) {
      sound.current = routeVideoSound(video);
      if (sound.current) soundOn(video);
    }
    const voice = sound.current;
    if (voice && voice.context.state !== "closed") {
      const now = voice.context.currentTime;
      let level = 0;
      let through = throughWalls(0);
      if (zoomed) level = 1;
      else if (near) {
        const at = mesh.getWorldPosition(scratchPosition);
        const eye = viewerPosition(state.camera, scratchEye);
        level = screenVolume(at.x - eye.x, at.z - eye.z);
        through = throughWalls(wallsBetween(soundZoneAt(at.x, at.z, at.y), soundZoneAt(eye.x, eye.z, eye.y)));
      }
      voice.gain.gain.setTargetAtTime(level * VIDEO_LOUDNESS, now, 0.1);
      voice.walls.gain.setTargetAtTime(through.volume, now, 0.25);
      voice.muffle.frequency.setTargetAtTime(through.cutoff, now, 0.25);
    }
    // Everyone in the room at the same moment of it: where the shared wall
    // clock (the trains' and the chairlift's) says the loop is, put back
    // only if it's drifted, so a looping clip is one showing for the room.
    const length = video.duration;
    if (playing.current && Number.isFinite(length) && length >= 1 && video.readyState >= 2) {
      const target = clock() % length;
      const off = Math.abs(video.currentTime - target);
      if (Math.min(off, length - off) > SYNC_SLACK) video.currentTime = target;
    }
    if (near && !playing.current && problem !== "tap") {
      playing.current = true;
      void video.play().catch((err: unknown) => {
        playing.current = false;
        if ((err as DOMException)?.name === "NotAllowedError") setProblem("tap");
      });
    } else if (!near && playing.current) {
      playing.current = false;
      video.pause();
    }
  });

  const width = PICTURE_HEIGHT * aspect;
  const closeTheatre = useMemo(() => () => zoomedVideo.set(null), []);
  // Gone, its sound chain goes with it.
  useEffect(
    () => () => {
      const voice = sound.current;
      sound.current = null;
      try {
        voice?.gain.disconnect();
        voice?.walls.disconnect();
      } catch {
        // Already torn down.
      }
    },
    [video]
  );
  const note = useMemo(() => {
    if (!problem || typeof document === "undefined") return null;
    if (problem === "tap") return videoNoteTexture(L("Tap to play", "タップして再生"), L("This browser wants a tap before it plays video (Low Power Mode on an iPhone does this).", "このブラウザは再生前にタップが必要です(iPhoneの低電力モードなど)。"));
    return videoNoteTexture(L("This video can't play here", "この動画はここで再生できません"), L(...videoProblemText(problem)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem, lang]);
  useEffect(() => () => note?.dispose(), [note]);

  return (
    <group>
      <mesh position={[0, 0, -0.04]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.1, PICTURE_HEIGHT + 0.1, 0.06]} />
        <meshStandardMaterial color={failed ? "#5a3838" : "#1d212b"} roughness={0.6} />
      </mesh>
      {zoomed && texture && !failed && <Theatre texture={texture} aspect={aspect} onClose={closeTheatre} />}
      {note && (
        <mesh
          position={[0, 0, 0.012]}
          onClick={
            problem === "tap"
              ? (e: ThreeEvent<MouseEvent>) => {
                  e.stopPropagation();
                  playing.current = true;
                  void video?.play().then(
                    () => setProblem(null),
                    () => {
                      playing.current = false;
                    }
                  );
                }
              : undefined
          }
        >
          <planeGeometry args={[width, PICTURE_HEIGHT]} />
          <meshBasicMaterial map={note} toneMapped={false} />
        </mesh>
      )}
      {texture && (
        <mesh ref={meshRef} position={[0, 0, 0.005]} visible={false}>
          <planeGeometry args={[width, PICTURE_HEIGHT]} />
          <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/** Reused rather than allocated per frame, per video. */
const scratchPosition = new THREE.Vector3();

const SCREEN_WIDTH = 3.2;
/** How far a presented screen keeps playing, for a screen at scale 1. */
const SCREEN_VIEW_DISTANCE = 80;
const SCREEN_HEIGHT = 1.8;

/** A display someone can present a shared screen on. */
function ScreenObject({ object, stream }: { object: WorldObject; stream: MediaStream | null }) {
  const placeholder = useMemo(() => createScreenPlaceholder("Click to present here"), []);
  useEffect(() => () => placeholder?.dispose(), [placeholder]);
  const presenting = !!object.presenterId;
  const zoomed = useStore(zoomedScreen) === object.id;
  const closeZoom = useMemo(() => () => zoomedScreen.set(null), []);

  return (
    <group>
      <mesh position={[0, 0, -0.06]} castShadow receiveShadow>
        <boxGeometry args={[SCREEN_WIDTH + 0.16, SCREEN_HEIGHT + 0.16, 0.12]} />
        <meshStandardMaterial color={presenting ? object.color : "#252a35"} roughness={0.6} />
      </mesh>
      {/* The idle face stays behind the video rather than being swapped out,
          so there's something to look at while a stream is connecting. */}
      {placeholder && (
        <mesh position={[0, 0, 0.005]}>
          <planeGeometry args={[SCREEN_WIDTH, SCREEN_HEIGHT]} />
          <meshBasicMaterial map={placeholder} toneMapped={false} />
        </mesh>
      )}
      <group position={[0, 0, 0.012]}>
        {/* Shown as far as it still reads, a big screen further: a
            presentation matters, and one stream decodes cheaply (and three
            uploads it only while the screen is in view). */}
        <VideoPanel stream={stream} width={SCREEN_WIDTH} height={SCREEN_HEIGHT} maxDistance={SCREEN_VIEW_DISTANCE * Math.max(1, object.scale ?? 1)} />
      </group>
      {zoomed && stream && <StreamTheatre stream={stream} onClose={closeZoom} />}
    </group>
  );
}

/**
 * Anyone can paste an arbitrary model URL via EditToolbar, so a 404/bad
 * file is expected, not exceptional — this boundary keeps one broken
 * paste from crashing the whole scene (see Scene.tsx's SceneLoadBoundary
 * for the same pattern applied to the deployer-supplied scene.glb).
 */
class ModelLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("A placed model failed to load (shown as a red box):", error);
  }
  render() {
    if (this.state.failed) {
      return (
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#993333" wireframe />
        </mesh>
      );
    }
    return this.props.children;
  }
}

function ModelGeometry({ url }: { url: string }) {
  return (
    <ModelLoadBoundary>
      <Suspense fallback={null}>
        <LoadedModel url={url} />
      </Suspense>
    </ModelLoadBoundary>
  );
}

function LoadedModel({ url }: { url: string }) {
  const { scene, animations } = useGLTF(url);
  // useGLTF hands every user of a URL the same scene, and one object can
  // only be in one place: a model placed twice showed once. Each placement
  // gets its own copy (skeletons and all, for a placed avatar); the
  // geometry and textures stay shared, so a copy costs little memory.
  // A static model's meshes that share a material are merged first (once
  // per model, modelTools.ts): it looks the same and draws in far fewer calls.
  const copy = useMemo(() => {
    // Glass and water that don't redraw the world behind them (modelTools.ts).
    tameCostlyMaterials(scene);
    mergeStaticMeshes(scene, animations);
    return cloneSkinned(scene);
  }, [scene, animations]);
  return <primitive object={copy} />;
}
