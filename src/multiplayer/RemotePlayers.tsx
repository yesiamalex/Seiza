import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import { VrmAvatar } from "../avatar/VrmAvatar";
import { setAvatarReach } from "../avatar/avatarReach";
import { AvatarAnimator, type AnimatorLayerWeights } from "../avatar/AvatarAnimator";
import { TrackedBody } from "../xr/body/TrackedBody";
import { findGesture, SEIZA_GESTURE_NAME, type GestureDefinition } from "../avatar/gestures";
import { enduranceExpression, enduranceTremble, useSeizaEndurance } from "../avatar/seizaEndurance";
import { SeizaMood } from "../avatar/SeizaMood";
import { ChatBubble } from "../chat/ChatBubble";
import { CameraBadge } from "../media/CameraBadge";
import { NameTag } from "./NameTag";
import { avatarUpdateEvery } from "./avatarDetail";
import { leanCrowd, setRemoteCrowd } from "../scene/graphics";
import { avatarModelBudget, createAvatarBudget, sameSet } from "./avatarBudget";
import { isDesignerAvatarUrl } from "../avatar/designer/avatarSpec";
import { isPlayerHidden } from "./playerFilter";
import type { PlayerState } from "./types";
import { RemoteMotion, RemoteTrail } from "./remoteMotion";
import { remotePin, setRemoteGroup } from "./remotePins";
import { hasMovingSeats, nearestMovingSeat } from "../scene/movingSeats";
import type { Seat } from "../scene/layout";
import { viewerPosition } from "../xr/viewer";
import { setAddonAvatar } from "../addons/avatars";
import { ridesWithMe, ridingNow } from "../addons";

import { heatExpression, useHeatStage } from "../avatar/heat";

/** Scratch for the per-frame, per-player maths below (never held across calls). */
const goalScratch = new THREE.Vector3();

/** A position that never changes, for an animator that shouldn't walk. */
const STILL: [number, number, number] = [0, 0, 0];

/** The viewer's eyes in the world (see viewerPosition). */
const scratchEye = new THREE.Vector3();

interface RemotePlayersProps {
  players: Record<string, PlayerState>;
  selfId: string | null;
  speakingLevels: Record<string, number>;
  /** Most recent chat message per player id, for the floating bubbles. */
  lastMessages?: Record<string, { id: string; text: string }>;
  gestures: GestureDefinition[];
  /** A peer's live stream by id, for the camera panel beside them. */
  getStream?: (peerId: string, streamId: string | null | undefined) => MediaStream | null;
  /** Changes when remote streams appear or disappear. */
  streamsVersion?: number;
}

/**
 * At most this many camera panels are decoded at once. In a full room every
 * camera would otherwise be a live video decode, whether or not you can see
 * the person; the nearest few are the ones worth paying for.
 */
const MAX_VISIBLE_CAMERAS = 4;

const SPEAKING_THRESHOLD = 0.05;
// Position updates arrive ~5 times a second. Between them the avatar is
// carried on at its player's pace (remoteMotion.ts), and drawn following
// that with an exponential ease rather than jumping, which gives the
// animator a steady ground speed and stops spring-bone hair from whipping
// on each update.
const FOLLOW_RATE = 12;
/** Inside this radius (metres, horizontal) a remote avatar is hidden so
 *  the camera never ends up inside its mesh; it reappears a little
 *  further out so the two thresholds can't oscillate. */
// Close enough to keep a hug partner in view (together gestures stand
// people as close as 0.52 m apart), far enough that the camera never meets
// a face: that takes about 0.25 m.
const AVATAR_HIDE_DISTANCE = 0.38;
const AVATAR_SHOW_DISTANCE = 0.5;
const SNAP_DISTANCE = 6;

/** Radius of the sphere tested against the view for each avatar. */
const VIEW_RADIUS = 1.3;

/** Renders every connected player except the local one. */
export function RemotePlayers({ players, selfId, speakingLevels, lastMessages, gestures, getStream, streamsVersion = 0 }: RemotePlayersProps) {
  const [visibleCameras, setVisibleCameras] = useState<string[]>([]);
  const playersRef = useRef(players);
  playersRef.current = players;
  const sinceCheck = useRef(0);
  const detailRef = useRef(new Map<string, number>());
  const { gl } = useThree();
  const frustum = useRef(new THREE.Frustum());
  const viewProjection = useRef(new THREE.Matrix4());
  const sphere = useRef(new THREE.Sphere());
  // Whose own model is loaded (avatarBudget.ts): the nearest, up to a budget.
  const [fullModels, setFullModels] = useState<ReadonlySet<string>>(() => new Set());
  const budget = useRef(createAvatarBudget());

  // Which camera panels are close enough to be worth decoding. Recomputed a
  // couple of times a second rather than every frame — people don't move
  // fast enough for that to show.
  useFrame((state, delta) => {
    sinceCheck.current += delta;
    if (sinceCheck.current < 0.5) return;
    sinceCheck.current = 0;

    // How often each remote avatar updates (see avatarDetail.ts).
    // In a headset, the XR camera's projection covers both eyes.
    const view = gl.xr.isPresenting ? gl.xr.getCamera() : state.camera;
    viewProjection.current.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    frustum.current.setFromProjectionMatrix(viewProjection.current);
    const eye = viewerPosition(state.camera, scratchEye);
    const remotes = Object.values(playersRef.current).filter((player) => player.id !== selfId);
    setRemoteCrowd(remotes.length);
    const full = budget.current.update(
      remotes.map((p) => ({ id: p.id, distance: Math.hypot(p.position[0] - eye.x, p.position[1] - eye.y, p.position[2] - eye.z), heavy: !!p.avatarUrl && !isDesignerAvatarUrl(p.avatarUrl) })),
      avatarModelBudget(gl.xr.isPresenting || leanCrowd()),
      performance.now()
    );
    setFullModels((previous) => (sameSet(previous, full) ? previous : full));
    const detail = detailRef.current;
    detail.clear();
    for (const player of remotes) {
      sphere.current.center.set(player.position[0], player.position[1] + 0.9, player.position[2]);
      sphere.current.radius = VIEW_RADIUS;
      const every = avatarUpdateEvery({
        inView: frustum.current.intersectsSphere(sphere.current),
        distance: sphere.current.center.distanceTo(eye),
        remoteCount: remotes.length,
        tight: gl.xr.isPresenting || leanCrowd(),
      });
      if (every > 1) detail.set(player.id, every);
    }

    const nearest = Object.values(playersRef.current)
      .filter((player) => player.id !== selfId && player.media?.camera)
      .map((player) => ({
        id: player.id,
        distance: eye.distanceToSquared(goalScratch.set(player.position[0], player.position[1], player.position[2])),
      }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, MAX_VISIBLE_CAMERAS)
      .map((entry) => entry.id);
    setVisibleCameras((previous) =>
      previous.length === nearest.length && previous.every((id, index) => id === nearest[index]) ? previous : nearest
    );
  });

  return (
    <>
      {Object.values(players)
        .filter((p) => p.id !== selfId)
        .map((p) => (
          <RemotePlayerAvatar
            key={p.id}
            player={p}
            gestures={gestures}
            speakingLevel={speakingLevels[p.id] ?? 0}
            lastMessage={lastMessages?.[p.id] ?? null}
            cameraStream={getStream?.(p.id, p.media?.camera) ?? null}
            cameraActive={visibleCameras.includes(p.id)}
            detailRef={detailRef}
            streamsVersion={streamsVersion}
            fullModel={fullModels.has(p.id)}
          />
        ))}
    </>
  );
}

function lerpAngle(from: number, to: number, t: number) {
  const diff = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + diff * t;
}

/** Where a remote player's name tag sits, in their group: one array, so it never looks new. */
const ORIGIN: [number, number, number] = [0, 0, 0];

function RemotePlayerAvatar({
  player,
  speakingLevel,
  lastMessage,
  gestures,
  cameraStream,
  cameraActive,
  detailRef,
  fullModel = true,
}: {
  /** Their own model loaded (avatarBudget.ts), or the stand-in. */
  fullModel?: boolean;
  player: PlayerState;
  /** Raw mic RMS: the boolean indicator and lip sync both derive from it. */
  speakingLevel: number;
  lastMessage: { id: string; text: string } | null;
  gestures: GestureDefinition[];
  cameraStream: MediaStream | null;
  cameraActive: boolean;
  /** Only here to re-render this avatar when its stream arrives. */
  streamsVersion: number;
  /** Per-avatar update rate from the detail planner above. */
  detailRef: MutableRefObject<Map<string, number>>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const [vrm, setVrm] = useState<VRM | null>(null);
  const targetRef = useRef(player);
  targetRef.current = player;
  const smoothed = useRef<THREE.Vector3 | null>(null);
  const motion = useRef(new RemoteMotion()).current;
  // On a ride: drawn a moment behind, between real updates (remoteMotion.ts's RemoteTrail).
  const trail = useRef(new RemoteTrail()).current;
  // A new update arrives as a new position array; anything else about the
  // player changing (media, avatar) keeps the old one.
  const lastSample = useRef<[number, number, number] | null>(null);
  const predicted = useRef<[number, number, number]>([0, 0, 0]).current;
  const yaw = useRef(player.rotationY);
  const seatRef = useRef<Seat | null>(null);
  const layerWeightsRef = useRef<AnimatorLayerWeights>({ gesture: 0, posture: 0 });
  const tooClose = useRef(false);
  // Known to remotePins, for a pin applied at the last moment (ExerLayer).
  useEffect(() => {
    const group = groupRef.current;
    if (group) setRemoteGroup(player.id, group);
    return () => setRemoteGroup(player.id, null);
  }, [player.id]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const target = targetRef.current;
    const nowS = performance.now() / 1000;
    if (target.position !== lastSample.current) {
      lastSample.current = target.position;
      motion.observe(target.position[0], target.position[1], target.position[2], nowS);
      trail.observe(target.position[0], target.position[1], target.position[2], target.rotationY, nowS);
    }
    // Riding (a moped, a bike, a board, a boat, with or without someone
    // behind): from the trail, a moment behind; walking: carried ahead.
    const riding = ridingNow(target.id);
    const trailYaw = riding ? trail.sample(nowS, predicted) : null;
    if (trailYaw === null) motion.predict(nowS, predicted);
    // Per player, every frame: a scratch vector, not a new one each time.
    const goal = goalScratch.set(predicted[0], predicted[1], predicted[2]);
    const t = 1 - Math.exp(-FOLLOW_RATE * Math.min(delta, 0.1));
    if (!smoothed.current || smoothed.current.distanceTo(goal) > SNAP_DISTANCE) {
      // A warp or a respawn: jump there, and start the pace afresh.
      motion.reset();
      trail.reset();
      smoothed.current = (smoothed.current ?? new THREE.Vector3()).set(target.position[0], target.position[1], target.position[2]);
    } else {
      smoothed.current.lerp(goal, t);
    }
    yaw.current = lerpAngle(yaw.current, trailYaw ?? target.rotationY, t);
    // Riding along on someone's ride: on its seat as drawn here, every
    // frame, not where their last update put them (remotePins.ts).
    const pin = remotePin(target.id);
    if (pin) {
      smoothed.current.set(pin.x, pin.y, pin.z);
      yaw.current = pin.yaw;
      motion.reset();
      seatRef.current = null;
    } else if (target.posture && hasMovingSeats()) {
      // Sat in a seat that moves (a train's, a bus's, a chairlift's): in it,
      // where this screen draws it, every frame (movingSeats.ts). The seat is
      // matched once, as they sit, and kept while it's within reach of their
      // (late) position, so a fast train doesn't hop them a row back.
      const seat = nearestMovingSeat(target.position[0], target.position[1], target.position[2], 1.6, seatRef.current, 8);
      seatRef.current = seat;
      if (seat) {
        smoothed.current.set(seat.position[0], seat.position[1], seat.position[2]);
        yaw.current = seat.rotationY;
        motion.reset();
      }
    } else seatRef.current = null;
    group.position.copy(smoothed.current);
    group.rotation.y = yaw.current;

    // Hide an avatar that has walked into the camera.
    //
    // Two people standing on the same spot is normal here — there is no
    // body collision between players — and in first person the result is
    // the inside of someone's head filling the screen, with the camera's
    // near plane slicing through it. Hiding at close range is the
    // standard fix, and is better than clamping the near plane toward
    // zero, which wrecks depth precision for the entire scene.
    //
    // Compared in the XZ plane only: a tall avatar standing right on top
    // of you should disappear, and vertical distance to their hips
    // shouldn't rescue them. Hysteresis stops an avatar hovering at the
    // boundary from strobing.
    const camera = viewerPosition(state.camera, scratchEye);
    const dx = camera.x - group.position.x;
    const dz = camera.z - group.position.z;
    const distance = Math.hypot(dx, dz);
    const threshold = tooClose.current ? AVATAR_SHOW_DISTANCE : AVATAR_HIDE_DISTANCE;
    // Except whoever you ride with: sat behind a driver, their back is a
    // hand away from your eyes, and hiding them took the moped with them.
    tooClose.current = distance <= threshold && !ridesWithMe(target.id);
    // A player this viewer has hidden or blocked (playerFilter.ts) isn't
    // drawn at all: avatar, name tag, chat bubble, and camera.
    group.visible = !tooClose.current && !isPlayerHidden(target.id);
    // Before anything that reads where others are this frame (a ride's
    // back seat, worked out from its driver's moped at -0.35): a seat from
    // last frame's moped had its passenger shaking a frame behind it.
  }, -0.45);

  // AvatarAnimator only plays when the sequence number changes, so a
  // gesture that was already running before we joined isn't replayed.
  // Names this client's world.json doesn't define are ignored.
  const seq = player.gestureSeq ?? 0;
  const gesture = findGesture(gestures, player.activeGesture);
  // A posture is a held pose, not a gesture, so it survives them: a seated
  // player who waves stays seated here too. Unknown names are ignored, so a
  // deployment that removed a clip just shows that player standing.
  const posture = findGesture(gestures, player.posture ?? null);
  // Not for a player who opted their own avatar out. A viewer's own
  // switch never hides anyone else's: the room should see the same thing.
  const seiza = useSeizaEndurance(player.posture === SEIZA_GESTURE_NAME && !player.calm);
  // A long hot walk (src/avatar/heat.ts), worked out here from how they move.
  const heat = useHeatStage(player.id);

  const playerId = player.id;
  const updateEvery = useCallback(() => detailRef.current.get(playerId) ?? 1, [detailRef, playerId]);
  // Stable, so the animator (memoized) isn't re-rendered by each step.
  const postured = useRef(false);
  postured.current = !!player.posture;
  const getPosition = useCallback(() => (ridingNow(playerId) || postured.current ? STILL : (groupRef.current?.position ?? STILL)), [playerId]);
  // Their arm length, for how far apart to stand for a together gesture.
  useEffect(() => {
    setAvatarReach(playerId, vrm);
    // And for room modes that put things in their hands (src/addons/).
    setAddonAvatar(playerId, vrm);
    return () => {
      setAvatarReach(playerId, null);
      setAddonAvatar(playerId, null);
    };
  }, [playerId, vrm]);

  return (
    <group ref={groupRef}>
      {/* Their own model while they're among the nearest few; the light stand-in past that (avatarBudget.ts). */}
      <VrmAvatar url={fullModel ? player.avatarUrl : ""} onLoaded={setVrm} updateEvery={updateEvery} remote />
      <AvatarAnimator
        vrm={vrm}
        updateEvery={updateEvery}
        // Riding, the legs pedal or stand on the board: no walk.
        // Riding, or seated (in a train, a bus, a cable car): no walk, no footsteps.
        getPosition={getPosition}
        gesture={gesture}
        gestureSeq={seq}
        posture={posture}
        speakingLevel={speakingLevel}
        headPitch={player.headPitch ?? 0}
        layerWeightsRef={layerWeightsRef}
        expression={enduranceExpression(seiza.phase) ?? heatExpression(heat)}
        pant={heat >= 2 ? (heat === 3 ? 1 : 0.6) : 0}
        doze={seiza.phase === "dozing"}
        tremble={enduranceTremble(seiza.phase)}
      />
      <SeizaMood phase={seiza.phase} />
      {/* Only does anything while this player is in a headset. */}
      <TrackedBody vrm={vrm} source={player.id} layerWeightsRef={layerWeightsRef} />
      <NameTag name={player.displayName} position={ORIGIN} speaking={speakingLevel > SPEAKING_THRESHOLD} megaphone={!!player.media?.megaphone && !player.media.micMuted} />
      {/* Clear of both the name tag (1.9m) and the speaker glyph that
          sits just above it (~2.2m) — at 2.22 the bubble and the glyph
          drew straight through each other whenever somebody typed while
          talking, which is a common pairing rather than an edge case. */}
      <ChatBubble text={lastMessage?.text ?? null} messageId={lastMessage?.id ?? null} y={2.52} />
      <CameraBadge stream={cameraStream} active={cameraActive} />
    </group>
  );
}
