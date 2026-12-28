import { useEffect, useRef, type MutableRefObject, type ReactNode, useState, useCallback } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useXR, useXRControllerLocomotion, XROrigin } from "@react-three/xr";
import * as THREE from "three";
import type { TouchMoveInput } from "./touchInput";
import { isGizmoDragging } from "../edit/gizmoState";
import { readXrHead } from "../xr/body/xrPose";
import { turningOptions, useXrControls } from "../xr/controls";
import { Teleport } from "../xr/Teleport";
import { drive } from "./drive";
import { diveDepth, diveFloor, diveInput, diveStep } from "../scene/beach/dive";
import { selfViewStore } from "../xr/body/selfViewStore";
import { selfLift, takeSelfPush } from "./selfPush";
import {
  CAMERA_RADIUS,
  ceilingHeightAt,
  jumpCeilingAt,
  clampToRooms,
  limitViewByWalls,
  constrainWalker,
  takePlatformCarry,
  floorHeightAt,
  viewFloorAt,
  getGround,
  SEATED_EYE_HEIGHT,
  standUpSpot,
  type Seat,
} from "../scene/layout";

/**
 * Scratch for the rig's every-frame maths: one of each, reused, so moving
 * about makes no garbage (a collection pause is a dropped frame, and in a
 * headset a dropped frame is felt). Never kept across frames.
 */
const SCRATCH = {
  forward: new THREE.Vector3(),
  right: new THREE.Vector3(),
  move: new THREE.Vector3(),
  heading: new THREE.Vector3(),
  toTarget: new THREE.Vector3(),
  pivot: new THREE.Vector3(),
  back: new THREE.Vector3(),
  view: new THREE.Vector3(),
  ahead: new THREE.Vector3(),
  lookEuler: new THREE.Euler(),
  look: new THREE.Euler(),
  headPitch: new THREE.Euler(),
  rigInverse: new THREE.Quaternion(),
};

export type ViewMode = "first" | "third";

const EYE_HEIGHT = 1.6;
const MOVE_SPEED = 3.2; // meters/second — matches the walk clip (AvatarAnimator.tsx)
const RUN_MULTIPLIER = 1.9; // hold Shift, or double-tap forward on the D-pad
// How fast a player slides onto a seat, and turns to face the way it faces.
const SIT_EASE_RATE = 9;
const SIT_TURN_RATE = 6;
const POSTURE_CAMERA_EASE_RATE = 6;
// The walkable area is already inset by the player's radius (layout.ts);
// this is that inset, so the camera can be allowed closer to walls.
const PLAYER_RADIUS_MARGIN = 0.4;
/** First person: how far ahead of the avatar's eyes the camera sits, and
 *  how much further when looking down — where a real head would have
 *  tipped forward to — so it looks at the chest rather than into the
 *  collar. */
const EYE_CAMERA_AHEAD = 0.04;
const EYE_CAMERA_AHEAD_LOOKING_DOWN = 0.2;
const eyeTurnScratch = new THREE.Quaternion();
/** How far first person may look down or up, head and look combined. Short
 *  of vertical, so a bow plus looking down can't flip the view over. */
const SELF_VIEW_PITCH_LIMIT = 1.4;

const THIRD_PERSON_MIN_DISTANCE = 1.2;
const THIRD_PERSON_MAX_DISTANCE = 7;
const THIRD_PERSON_DEFAULT_DISTANCE = 3;
/** Height above the feet the third-person camera orbits around — roughly
 *  the chest, so the whole avatar sits in frame at any angle. */
const ORBIT_PIVOT_HEIGHT = 1.15;
/** How close walls may bring the orbit camera before it gives up on
 *  showing you and looks out from your head instead (a tiny room, a
 *  corner): from FAR it starts easing in, at NEAR it's at your eyes and
 *  your avatar is out of the way. Rotating then turns the view, not the
 *  back of your head. */
const CRAMPED_FAR = 0.95;
const CRAMPED_NEAR = 0.45;
/** The third-person camera under a ceiling: how far below it it keeps,
 *  and how near it's drawn in before it comes down instead. */
const CEILING_MARGIN = 0.3;
const CEILING_REACH = 1.3;
/** The same pivot while seated on a chair, above the seat (which is what
 *  `feetY` is while seated), and while kneeling in seiza, above the floor.
 *  A fixed standing-height pivot left a seated or kneeling avatar at the
 *  very bottom of the frame, looking over its head at the room. */
const ORBIT_PIVOT_SEATED = 0.5;
const ORBIT_PIVOT_KNEELING = 0.62;
const ORBIT_PIVOT_LYING = 0.3;
/** Diving, you lie flat at eye height with your legs out behind you,
 *  toward the camera: it turns round your body there instead, and rises
 *  this far to look down over your legs rather than into them. */
const DIVE_PIVOT_HEIGHT = EYE_HEIGHT - 0.15;
const DIVE_CAMERA_RISE = 1.3;
const DIVE_PIVOT_BACK = 0.7;
/** Eye height above a bed's surface, lying on it: for the camera to ease
 *  toward on a screen (the view itself is the avatar's own eyes there),
 *  and for the playspace in a headset. */
const LYING_EYE_HEIGHT = 0.25;
/** Lying down, how far the view can turn from straight up the body
 *  either way: the head turns on the pillow, the body stays put. */
const LYING_LOOK_YAW = 1.3;
/** Lying down, how low the view may come toward the feet, as an angle
 *  above level: lower and it runs down into your own chest. */
const LYING_MIN_ELEVATION = 0.25;
/** Lying down in a headset, how far behind the hips the head lies, so your
 *  eyes are on the pillow rather than above your stomach. */
const LYING_HEAD_BEHIND = 0.62;
const FOV_MIN = 50;
const FOV_MAX = 90;
const FOV_DEFAULT = 75;
const WHEEL_ZOOM_SENSITIVITY = 0.014; // meters (third person) per wheel delta unit
const WHEEL_FOV_SENSITIVITY = 0.07; // degrees (first person) per wheel delta unit
const PINCH_ZOOM_SENSITIVITY = 0.02; // meters per pixel of pinch
const PINCH_FOV_SENSITIVITY = 0.12; // degrees per pixel of pinch
const MOVE_TARGET_ARRIVE_DISTANCE = 0.25;
const JUMP_SPEED = 5; // initial upward velocity, m/s
/** Crouching speed, as a fraction of a walk. Slow enough to read as
 *  deliberate, not so slow that crossing a room becomes a chore. */
const CROUCH_MULTIPLIER = 0.42;
/** How far the view drops while crouched. Matched to the pose rather
 *  than chosen: the clip lowers the hips ~6cm and folds the spine, which
 *  takes the head down about twice that. */
const CROUCH_EYE_DROP = 0.12;
/** How fast a VR playspace settles onto a new floor height. Slower than
 *  the desktop clamp on purpose: an instant step up is a jolt, and a jolt
 *  in a headset costs more than a floor that arrives a moment late. */
const XR_FLOOR_EASE_RATE = 8;
/** How far a seated VR player has to drive before it counts as standing
 *  up, rather than as drift or a snap turn. */
const XR_SEAT_RELEASE_DISTANCE = 0.25;
/** Up, for turning the view with a vehicle that turns. */
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const wantVelocity = new THREE.Vector3();
/** How fast a ride is pushed backward with the feet, m/s. */
const BACK_UP_SPEED = 0.6;
/** How far a seated VR player's head can wander from the seat (leaning,
 *  looking round) before it counts as standing up and walking off for real.
 *  Without it, getting up out of a real chair left the avatar sitting in
 *  the virtual one, headless, for you to see. */
const XR_SEAT_LEAVE_DISTANCE = 0.7;
/** How far from the playspace origin a headset can plausibly be. Bigger
 *  than any real room, small enough to catch a stale desktop camera pose
 *  in the first frames of a session. */
const XR_MAX_PLAUSIBLE_HEAD_OFFSET = 12;
/** A VR player's body turns to follow their head once the head is this
 *  far round (radians), and stops once it is back within the second.
 *  Roughly where a real torso starts to follow a turning head. */
const XR_BODY_TURN_START = THREE.MathUtils.degToRad(55);
const XR_BODY_TURN_STOP = THREE.MathUtils.degToRad(8);
const XR_BODY_TURN_RATE = 5;
/** Faster than this (m/s) counts as walking, and a walking body faces
 *  where it is looking. */
const XR_MOVING_SPEED = 0.3;
const GRAVITY = 14; // m/s^2
const GROUNDED_EPSILON = 0.01;
/** How far a left-drag must travel in Edit Mode before it counts as
 *  looking around rather than a click on an object. */
const LOOK_DRAG_THRESHOLD_PX = 4;
const MOUSE_LOOK_SENSITIVITY = 0.0025; // radians per pixel
const TOUCH_LOOK_SENSITIVITY = 0.0042; // fingers cover fewer pixels than a mouse sweep
const PITCH_LIMIT = Math.PI / 2 - 0.05;
/**
 * At an instrument that stands in front of you (a kit, keys, a drum pad),
 * the view eases down onto it once, so its keys and drums are on screen to
 * be clicked: level, they were below the frame (from your eyes) or behind
 * your own back (from the camera over your shoulder). Only ever down to
 * here, never up: looking lower already, it's left be; and you can look
 * anywhere after.
 */
const AT_INSTRUMENT_PITCH = { first: -0.85, third: -0.5 };
const AT_INSTRUMENT_EASE_SECONDS = 0.9;
/**
 * First-person head bob.
 *
 * Driven by distance travelled rather than by a clock, so the rhythm stays
 * locked to the footsteps at any speed and doesn't drift when you speed up,
 * slow down or get pushed along a wall. One stride is a full cycle: the
 * head dips twice in it (once per foot) and sways once, which is what a
 * walk actually does.
 *
 * It moves the render camera only. `virtualCameraRef` — which is what the
 * networked position, the avatar's placement and every raycast are taken
 * from — never sees it, so bobbing can't nudge you through a wall or make
 * clicking a seat harder to land.
 */
const BOB_STRIDE = 3.2; // metres per full cycle, matching the walk clip
const BOB_VERTICAL = 0.009; // metres of dip at walking pace
const BOB_LATERAL = 0.005; // metres of sway at walking pace
const BOB_ROLL = 0.0015; // radians of roll at walking pace
/** How fast the bob fades in when you start moving and out when you stop. */
const BOB_EASE_RATE = 7;
/** Running bobs harder, but not proportionally — 1.9x the speed at 1.9x the
 *  amplitude is nauseating rather than energetic. */
const BOB_MAX_AMOUNT = 0.5;
/** Eye height while kneeling in seiza, measured from the floor. */
const SEIZA_EYE_HEIGHT = 0.82;
/** A frame that moves further than this isn't a step, it's a teleport
 *  (spawning, standing up off a seat) — don't advance the stride for it. */
const BOB_TELEPORT_DISTANCE = 0.6;
/** This frame's share of any push (selfPush.ts). */
const pushStep = { x: 0, z: 0 };

// How quickly the avatar turns to face where it's walking (1/s). Turning
// smoothly instead of snapping to the camera is also what keeps spring-bone
// hair from whipping around every time the view is dragged.
const AVATAR_TURN_RATE = 12;

interface PlayerRigProps {
  spawnPoint: [number, number, number];
  /** Yaw the camera and avatar start at (see WorldConfig.spawnRotationY). */
  spawnRotationY?: number;
  positionRef: MutableRefObject<[number, number, number]>;
  /** The yaw other players see: the avatar's facing. In third person that
   *  follows movement direction; in first person it follows the view. */
  rotationRef: MutableRefObject<number>;
  /** The camera's yaw, e.g. for placing new objects in front of the view. */
  lookYawRef?: MutableRefObject<number>;
  /** Vertical look angle, in radians, for turning the avatar's head so
   *  other people can see where this player is looking. Written only in
   *  first person; third person parks it at 0 — see the note where it is
   *  assigned. */
  lookPitchRef?: MutableRefObject<number>;
  /** In edit mode the left mouse button (and a single finger) belongs to
   *  selecting and dragging objects, so looking moves to the right or
   *  middle mouse button and a two-finger drag. */
  editMode?: boolean;
  /** True while the player holds the crouch pose: moves slower, and the
   *  camera sits lower. */
  crouching?: boolean;
  viewMode: ViewMode;
  /** Set by a floor double-click/tap (Scene.tsx → App.tsx) to walk the
   *  player there; cleared on arrival or as soon as manual movement starts. */
  moveTargetRef: MutableRefObject<THREE.Vector3 | null>;
  /** Remaining navmesh waypoints after `moveTargetRef`, consumed in
   *  order as each is reached (see src/nav/useNavMesh.ts). Empty/absent
   *  means "walk straight at the target". */
  movePathRef?: MutableRefObject<THREE.Vector3[] | null>;
  /** On-screen D-pad / jump state for touch devices — see
   *  TouchControls.tsx. Read every frame alongside the keyboard so both
   *  input paths drive exactly the same movement code. */
  touchInputRef?: MutableRefObject<TouchMoveInput>;
  /** Seat the player is sitting on, or null when standing. While seated,
   *  movement input stands them up instead of walking. */
  /** Gravity, as a share of Earth's (world.json `gravity`): the moon's is 0.165. */
  gravityScale?: number;
  sitAnchor?: Pick<Seat, "position" | "rotationY" | "pose" | "exit" | "moving" | "drives"> | null;
  /** True while the player holds any pose that moving should cancel, such
   *  as kneeling in seiza (which has no seat to sit on). */
  postureHeld?: boolean;
  /** At an instrument that stands on the floor (a room mode's drum pad,
   *  keys, or kit): it stays where it was set up, and so do they. Walking,
   *  jumping, and the thumbstick do nothing, and the body keeps facing it
   *  in first person, wherever they look; putting it away frees them. */
  rooted?: boolean;
  /** Riding (src/addons/exer): the thumbstick goes this many times walking pace. */
  rideScale?: number;
  /** Eye height for a held floor posture, or null when the posture is seated. */
  postureEyeHeight?: number | null;
  onStandUp?: () => void;
  /** An instant relocation (as opposed to moveTargetRef's walk-there) —
   *  used for the admin "teleport to this person" / "gather everyone
   *  here" actions in App.tsx. Set `.current` to a world-space point to
   *  warp there on the next frame; PlayerRig clears it back to null once
   *  applied, so setting the same point twice in a row (e.g. gathering
   *  to an admin who hasn't moved since the last gather) still warps
   *  each time rather than being a no-op on an unchanged ref value. */
  warpTargetRef?: MutableRefObject<THREE.Vector3 | null>;
  onWarped?: () => void;
  /** A heading (yaw, radians) to turn the player to on the next frame,
   *  without moving them or leaving a seat; cleared once applied. Ignored
   *  in a headset: turning someone's view for them there makes people
   *  sick, so they turn themselves. */
  faceYawRef?: MutableRefObject<number | null>;
  /** Two people doing a together gesture (where each stands, x and z):
   *  while set, the third-person camera moves out to the side of them to
   *  frame both, instead of looking over this player's shoulder at the
   *  other's face. Ignored in a headset. */
  showcaseRef?: MutableRefObject<{ a: [number, number]; b: [number, number] } | null>;
  /** Your own avatar. Always drawn: in first person its head is hidden from
   *  the camera instead (SelfView), so you can look down at your body. */
  children?: ReactNode;
  /** Things attached to your avatar that only make sense seen from outside
   *  it, like your camera badge: shown in third person and VR, as before,
   *  and hidden in flat-screen first person, where they would sit against
   *  the camera. */
  outsideOnly?: ReactNode;
}

const showcaseLook = new THREE.Vector3();
const showcaseShot = new THREE.Vector3();
const crampedAhead = new THREE.Vector3();
const crampedEye = new THREE.Vector3();
const crampedLook = new THREE.Vector3();

function lerpAngle(from: number, to: number, t: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;
}

const approach = (current: number, target: number, rate: number, delta: number) =>
  current + (target - current) * (1 - Math.exp(-rate * delta));

/**
 * Owns local movement and the camera: WASD / D-pad / click-to-move, jump,
 * drag-to-look, scroll and pinch zoom, a first/third-person toggle, and VR
 * thumbstick locomotion via the XR origin.
 *
 * Looking is always click-and-drag (or touch-drag), the way FrameVR works.
 * There is no pointer lock anywhere: the cursor stays free for the HUD,
 * for double-clicking the floor to walk, and for edit-mode gizmos, and
 * the same code path works on phones, where pointer lock doesn't exist.
 *
 * A detached, never-rendered virtual camera holds the player's eye
 * position and look direction. The render camera is derived from it each
 * frame: identical in first person, pulled back behind it in third person.
 * positionRef always reflects the virtual camera (the real player
 * position), never the offset third-person view, so other players see you
 * where you actually are.
 */
export function PlayerRig({
  spawnPoint,
  spawnRotationY = 0,
  positionRef,
  rotationRef,
  lookYawRef,
  lookPitchRef,
  editMode = false,
  crouching = false,
  viewMode,
  moveTargetRef,
  movePathRef,
  touchInputRef,
  sitAnchor = null,
  gravityScale = 1,
  postureHeld = false,
  rooted = false,
  rideScale = 1,
  postureEyeHeight = null,
  onStandUp,
  warpTargetRef,
  onWarped,
  faceYawRef,
  showcaseRef,
  children,
  outsideOnly,
}: PlayerRigProps) {
  const { camera, gl } = useThree();
  const isPresenting = useXR((s) => s.session != null);
  const keysRef = useRef<Record<string, boolean>>({});
  const rigRef = useRef<THREE.Group>(null);
  /** Whether a cramped orbit view has hidden your avatar (to show it again). */
  const crampedHidRef = useRef(false);
  const xrOriginRef = useRef<THREE.Group>(null);
  const virtualCameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  if (!virtualCameraRef.current) virtualCameraRef.current = new THREE.PerspectiveCamera();
  const thirdPersonDistanceRef = useRef(THIRD_PERSON_DEFAULT_DISTANCE);
  /** How far into the together two-shot the camera is, 0 to 1, and which
   *  side of the pair it picked (kept, so it never swings across them). */
  const showcaseBlendRef = useRef(0);
  const showcaseSideRef = useRef(0);
  const lastShowcaseRef = useRef<{ a: [number, number]; b: [number, number] } | null>(null);
  // Eased, so sitting down or standing up glides the framing rather than
  // jumping it.
  const orbitPivotHeightRef = useRef(ORBIT_PIVOT_HEIGHT);
  /** 0 to 1: how far the third-person camera has moved to its diving place. */
  const diveViewRef = useRef(0);
  const verticalVelocityRef = useRef(0);
  const avatarYawRef = useRef(0);
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const sitAnchorRef = useRef(sitAnchor);
  const previousSitAnchorRef = useRef(sitAnchor);
  sitAnchorRef.current = sitAnchor;
  const postureHeldRef = useRef(postureHeld);
  postureHeldRef.current = postureHeld;
  const rootedRef = useRef(rooted);
  rootedRef.current = rooted;
  /** Taking up an instrument that stands in front of you (rooted): seconds
   *  left of easing the view down onto it (see AT_INSTRUMENT_PITCH). */
  const rootedWasRef = useRef(false);
  const lookDownLeftRef = useRef(0);
  const postureEyeHeightRef = useRef(postureEyeHeight);
  postureEyeHeightRef.current = postureEyeHeight;
  const lastPostureEyeHeightRef = useRef(SEIZA_EYE_HEIGHT);
  if (postureEyeHeight !== null) lastPostureEyeHeightRef.current = postureEyeHeight;
  const postureCameraBlendRef = useRef(0);
  const seatedExitRef = useRef(false);
  /** A moving seat's heading last frame, so the view turns as it does. */
  const seatYawRef = useRef<number | null>(null);
  const onStandUpRef = useRef(onStandUp);
  onStandUpRef.current = onStandUp;
  const onWarpedRef = useRef(onWarped);
  onWarpedRef.current = onWarped;
  // Eye height over whatever the player is standing on, updated each frame
  // so stepping onto the tatami platform raises them instead of sinking them.
  const groundEyeYRef = useRef(spawnPoint[1] + EYE_HEIGHT);
  // Head bob: how far through the current stride, how much of the bob is
  // faded in, and where the player was last frame (the bob is driven by
  // distance covered, not by a clock — see BOB_STRIDE).
  const bobPhaseRef = useRef(0);
  const bobAmountRef = useRef(0);
  const bobLastPositionRef = useRef<THREE.Vector2 | null>(null);
  // Motion sensitivity is a real accessibility need and a bobbing camera is
  // one of the worst offenders, so the OS setting turns it off outright.
  const crouchingRef = useRef(crouching);
  crouchingRef.current = crouching;
  /** Eased, so standing up isn't a jump cut. */
  const crouchEyeDropRef = useRef(0);
  const reducedMotionRef = useRef(false);

  // Into and out of a headset where you are. The flat screen and the
  // headset each keep their own position (the virtual camera, and the XR
  // origin), and neither followed the other: entering VR put you wherever
  // the headset last was, and leaving it put you back where you'd stood
  // before you went in.
  const wasPresentingRef = useRef(false);
  useEffect(() => {
    if (isPresenting === wasPresentingRef.current) return;
    wasPresentingRef.current = isPresenting;
    const vcam = virtualCameraRef.current!;
    const origin = xrOriginRef.current;
    if (isPresenting) {
      // The playspace's centre where your feet are, facing the way you
      // were looking. The head's own offset in the room is corrected from
      // the first frames that report it (see the XR branch).
      if (!origin) return;
      const yaw = new THREE.Euler().setFromQuaternion(vcam.quaternion, "YXZ").y;
      origin.position.set(vcam.position.x, vcam.position.y - EYE_HEIGHT, vcam.position.z);
      origin.rotation.set(0, yaw, 0);
      return;
    }
    // Back on the flat screen at the last place the headset stood, facing
    // the way your head did.
    const [x, y, z] = positionRef.current;
    vcam.position.set(x, y + EYE_HEIGHT, z);
    vcam.quaternion.setFromEuler(new THREE.Euler(0, lookYawRef?.current ?? rotationRef.current, 0, "YXZ"));
    avatarYawRef.current = rotationRef.current;
    groundEyeYRef.current = y + EYE_HEIGHT;
    verticalVelocityRef.current = 0;
    moveTargetRef.current = null;
    if (movePathRef) movePathRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPresenting]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedMotionRef.current = query.matches;
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    virtualCameraRef.current!.position.set(spawnPoint[0], spawnPoint[1] + EYE_HEIGHT, spawnPoint[2]);
    virtualCameraRef.current!.quaternion.setFromEuler(new THREE.Euler(0, spawnRotationY, 0, "YXZ"));
    avatarYawRef.current = spawnRotationY;
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = FOV_DEFAULT;
      camera.updateProjectionMatrix();
    }
    // Only meant to run once, at mount, to place the camera at spawn —
    // re-running on spawnPoint identity changes would yank the camera
    // out from under a player mid-session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Ignore key events aimed at a text input (e.g. the chat box) —
    // otherwise typing "s" there also walks the player backward.
    const isTypingTarget = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable);
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      keysRef.current[e.code] = true;
      if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        // Manual input cancels an in-progress click-to-move, including
        // any remaining navmesh waypoints — otherwise releasing WASD
        // would resume walking the old route.
        moveTargetRef.current = null;
        if (movePathRef) movePathRef.current = null;
      }
      if (e.code === "Space") {
        e.preventDefault(); // Space otherwise scrolls the page or re-clicks a focused button
        if (sitAnchorRef.current) {
          onStandUpRef.current?.();
          return;
        }
        if (rootedRef.current || drive.noJump) return;
        // Swimming, Space is up (beach/dive.ts), not a jump.
        if (diveInput.allowed) return;
        const vcam = virtualCameraRef.current!;
        if (vcam.position.y <= groundEyeYRef.current + GROUNDED_EPSILON) {
          verticalVelocityRef.current = JUMP_SPEED;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => (keysRef.current[e.code] = false);
    // Releasing keys while the window is unfocused never fires keyup, which
    // left players walking forever after alt-tabbing mid-step.
    const onBlur = () => (keysRef.current = {});
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [moveTargetRef, movePathRef]);

  // Look and zoom input. One pointer-event handler covers mouse, pen, and
  // touch; deltas come from clientX/clientY because movementX/Y reports 0
  // for touch on some browsers (notably iOS Safari).
  useEffect(() => {
    if (isPresenting) return;
    const el = gl.domElement;
    const previousTouchAction = el.style.touchAction;
    // Without this the browser claims touch drags for scrolling/zooming the
    // page and the canvas never sees pointermove on mobile.
    el.style.touchAction = "none";

    const zoom = (meters: number, degrees: number) => {
      if (viewModeRef.current === "third") {
        thirdPersonDistanceRef.current = THREE.MathUtils.clamp(
          thirdPersonDistanceRef.current + meters,
          THIRD_PERSON_MIN_DISTANCE,
          THIRD_PERSON_MAX_DISTANCE
        );
      } else if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = THREE.MathUtils.clamp(camera.fov + degrees, FOV_MIN, FOV_MAX);
        camera.updateProjectionMatrix();
      }
    };
    const look = (dx: number, dy: number, sensitivity: number) => {
      const vcam = virtualCameraRef.current!;
      const euler = new THREE.Euler().setFromQuaternion(vcam.quaternion, "YXZ");
      euler.y -= dx * sensitivity;
      euler.x = THREE.MathUtils.clamp(euler.x - dy * sensitivity, -PITCH_LIMIT, PITCH_LIMIT);
      vcam.quaternion.setFromEuler(euler);
    };

    const pointers = new Map<number, { x: number; y: number; type: string }>();
    let pendingLook: number | null = null;
    let lookPointer: number | null = null;
    let pinch: { distance: number; midX: number; midY: number } | null = null;

    const measurePinch = () => {
      const [a, b] = [...pointers.values()];
      return { distance: Math.hypot(a.x - b.x, a.y - b.y), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
    };

    const onPointerDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      if (e.pointerType === "mouse") {
        if (e.button === 1 || e.button === 2) {
          if (e.button === 1) e.preventDefault(); // middle-click autoscroll
          lookPointer = e.pointerId;
          el.setPointerCapture(e.pointerId);
          el.style.cursor = "grabbing";
          return;
        }
        if (e.button !== 0) return;
        if (!editMode) {
          lookPointer = e.pointerId;
          el.setPointerCapture(e.pointerId);
          el.style.cursor = "grabbing";
          return;
        }
        // Edit Mode: a left-drag might be grabbing a gizmo or might be
        // looking around, and which one is not knowable yet. Hold it as
        // a candidate and decide on the first movement (see
        // promoteToLook), by which point the gizmo has claimed it if it
        // was going to.
        pendingLook = e.pointerId;
        return;
      }
      if (pointers.size === 2) {
        lookPointer = null;
        pendingLook = null;
        pinch = measurePinch();
      } else if (pointers.size === 1) {
        // Same deferral on touch. Previously a single finger could not
        // look at all in Edit Mode, so on a phone you could place an
        // object and then have no way to turn and see it.
        if (editMode) pendingLook = e.pointerId;
        else lookPointer = e.pointerId;
      }
    };

    /**
     * Turns a held left-drag into a look, unless a gizmo took it.
     *
     * The threshold keeps a click that happens to jitter by a pixel from
     * spinning the camera, and the gizmo check runs here rather than at
     * pointerdown because TransformControls sets its dragging flag from
     * its own handler — at pointerdown time the answer isn't in yet.
     */
    const promoteToLook = (e: PointerEvent, dx: number, dy: number) => {
      if (pendingLook !== e.pointerId) return;
      if (isGizmoDragging()) {
        pendingLook = null;
        return;
      }
      if (Math.hypot(dx, dy) < LOOK_DRAG_THRESHOLD_PX) return;
      pendingLook = null;
      lookPointer = e.pointerId;
      if (e.pointerType === "mouse") {
        el.setPointerCapture(e.pointerId);
        el.style.cursor = "grabbing";
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const tracked = pointers.get(e.pointerId);
      if (!tracked) return;
      const dx = e.clientX - tracked.x;
      const dy = e.clientY - tracked.y;
      tracked.x = e.clientX;
      tracked.y = e.clientY;

      if (pinch && pointers.size >= 2) {
        const next = measurePinch();
        const spread = pinch.distance - next.distance; // fingers closing → zoom out
        zoom(spread * PINCH_ZOOM_SENSITIVITY, spread * PINCH_FOV_SENSITIVITY);
        // Two-finger drag looks around, which is the only touch look in
        // edit mode (one finger is for objects there).
        look(next.midX - pinch.midX, next.midY - pinch.midY, TOUCH_LOOK_SENSITIVITY);
        pinch = next;
        return;
      }
      promoteToLook(e, dx, dy);
      if (lookPointer === e.pointerId) {
        look(dx, dy, tracked.type === "mouse" ? MOUSE_LOOK_SENSITIVITY : TOUCH_LOOK_SENSITIVITY);
      }
    };

    const onPointerEnd = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      // A candidate that never moved far enough was a click, not a look.
      if (pendingLook === e.pointerId) pendingLook = null;
      if (lookPointer === e.pointerId) {
        lookPointer = null;
        el.style.cursor = "";
      }
      if (pointers.size < 2) pinch = null;
      // Lifting one finger of a pinch hands looking back to the other,
      // instead of making the player lift and re-press it.
      if (pointers.size === 1 && !editMode) {
        const [[id, remaining]] = [...pointers.entries()];
        if (remaining.type !== "mouse") lookPointer = id;
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(e.deltaY * WHEEL_ZOOM_SENSITIVITY, e.deltaY * WHEEL_FOV_SENSITIVITY);
    };
    // Right-drag looks, so the browser menu must not pop up over it.
    const onContextMenu = (e: Event) => e.preventDefault();

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", onPointerEnd);
    el.addEventListener("pointercancel", onPointerEnd);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("contextmenu", onContextMenu);
    return () => {
      el.style.touchAction = previousTouchAction;
      el.style.cursor = "";
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerEnd);
      el.removeEventListener("pointercancel", onPointerEnd);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("contextmenu", onContextMenu);
    };
  }, [isPresenting, editMode, camera, gl]);

  // The left stick walks you, unless you're at an instrument (rooted) or
  // teleport is how you move (src/xr/Teleport.tsx); the right stick turns,
  // smoothly or in snaps, as the player chose in the headset menu. Turning
  // stays at an instrument: you can always turn to face it.
  const controls = useXrControls();
  // Swimming (drive.swim) slows the stick too: read as it changes, not every frame.
  const [swimScale, setSwimScale] = useState(1);
  useFrame(() => {
    if (drive.swim !== swimScale) setSwimScale(drive.swim);
  });
  // In a seat you drive from, the stick drives it: no walking off with it.
  // The library's own mover turns smooth turning the wrong way (its sign is
  // flipped against its snap turn: right on the stick turned you left), and
  // turns the playspace about its centre, which swings you round the room
  // when you're standing away from it. So it hands us the stick, and we
  // move and turn: smooth turning the right way, both about your head.
  const smoothTurningRef = useRef(controls.turning === "smooth");
  smoothTurningRef.current = controls.turning === "smooth";
  const turnHead = useRef(new THREE.Vector3()).current;
  const turnQuaternion = useRef(new THREE.Quaternion()).current;
  const locomote = useCallback(
    (velocity: THREE.Vector3, turn: number, delta: number) => {
      const origin = xrOriginRef.current;
      if (!origin) return;
      origin.position.x += velocity.x * delta;
      origin.position.z += velocity.z * delta;
      if (!turn) return;
      const yaw = smoothTurningRef.current ? -turn : turn;
      if (!readXrHead(gl, turnHead, turnQuaternion)) {
        origin.rotation.y += yaw;
        return;
      }
      // rotation.y = h maps (x, z) to (x cos h + z sin h, −x sin h + z cos h).
      const dx = origin.position.x - turnHead.x;
      const dz = origin.position.z - turnHead.z;
      const c = Math.cos(yaw);
      const sn = Math.sin(yaw);
      origin.position.x = turnHead.x + dx * c + dz * sn;
      origin.position.z = turnHead.z - dx * sn + dz * c;
      origin.rotation.y += yaw;
    },
    [gl, turnHead, turnQuaternion]
  );
  useXRControllerLocomotion(locomote, rooted || sitAnchor?.drives || controls.moving === "teleport" ? false : { speed: MOVE_SPEED * 0.6 * rideScale * swimScale }, turningOptions(controls.turning));

  // Scratch vectors for the XR branch, reused rather than allocated 72
  // times a second (90Hz headsets are the ones that can least afford it).
  const xrHead = useRef(new THREE.Vector3()).current;
  const xrDesired = useRef(new THREE.Vector3()).current;
  const xrCorrected = useRef(new THREE.Vector3()).current;
  const xrEuler = useRef(new THREE.Euler(0, 0, 0, "YXZ")).current;
  const xrQuaternion = useRef(new THREE.Quaternion()).current;
  const xrSeatOrigin = useRef(new THREE.Vector3()).current;
  const xrSeatLast = useRef(new THREE.Vector3()).current;
  const xrWasSeatedRef = useRef(false);
  const velocityRef = useRef(new THREE.Vector3());
  const xrBodyYawRef = useRef(0);
  const xrTurningRef = useRef(false);

  /**
   * Publishes a VR player's pose the way the desktop path's
   * applyTransforms does, and puts their own body there.
   *
   * Facing comes from the headset, not from the XR origin. The origin's
   * yaw only changes on a snap turn, so taking the body's direction from
   * it meant a player could turn to face someone, in the room and on
   * their own screen, while their avatar went on facing a wall for
   * everyone else.
   *
   * But the *body* lags the head rather than copying it. A glance to the
   * side is a head turn, and with body tracking (src/xr/body) the head
   * now turns on its own; if the body swung round with every glance,
   * looking at someone would rotate your whole avatar toward them, which
   * is not what a person does. The body catches up once the head has
   * turned well past the shoulders, or as soon as you move. Seated, it
   * faces the way the seat does.
   *
   * `xrQuaternion` must already hold this frame's head orientation (see
   * readXrHead, called at the top of the XR branch).
   */
  const publishXrPose = (feetX: number, feetY: number, feetZ: number, delta: number, seatYaw: number | null) => {
    xrEuler.setFromQuaternion(xrQuaternion, "YXZ");
    const headYaw = xrEuler.y;
    const previous = positionRef.current;
    const moving = Math.hypot(feetX - previous[0], feetZ - previous[2]) / Math.max(delta, 1e-3) > XR_MOVING_SPEED;
    const goal = seatYaw ?? headYaw;
    const apart = Math.abs(Math.atan2(Math.sin(goal - xrBodyYawRef.current), Math.cos(goal - xrBodyYawRef.current)));
    if (apart > XR_BODY_TURN_START) xrTurningRef.current = true;
    if (xrTurningRef.current || moving || seatYaw !== null) {
      xrBodyYawRef.current = lerpAngle(xrBodyYawRef.current, goal, 1 - Math.exp(-XR_BODY_TURN_RATE * delta));
    }
    if (apart < XR_BODY_TURN_STOP) xrTurningRef.current = false;

    positionRef.current = [feetX, feetY, feetZ];
    rotationRef.current = xrBodyYawRef.current;
    if (lookYawRef) lookYawRef.current = headYaw;
    if (lookPitchRef) lookPitchRef.current = xrEuler.x;
    if (rigRef.current) {
      rigRef.current.position.set(feetX, feetY, feetZ);
      rigRef.current.rotation.set(0, xrBodyYawRef.current, 0);
    }
  };

  useFrame((_, rawDelta) => {
    // A long hitch (tab in background) would otherwise launch the player
    // through the bounds or deep into the floor in a single step.
    const delta = Math.min(rawDelta, 0.1);

    // An instant relocation (admin teleport/gather — see warpTargetRef's
    // doc comment) takes effect before anything else this frame, and
    // before the isPresenting branch below, since it has to relocate
    // whichever of the two position sources (the XR origin, or the
    // virtual camera) that branch is about to read from.
    if (warpTargetRef?.current) {
      const target = warpTargetRef.current;
      warpTargetRef.current = null;
      // A model world's ground puts the walker on the level nearest the
      // target's height. Left to find it on the next step, it would search
      // from the level the walker left: a lift would go nowhere, and a
      // warp from the plaza could pick a pocket under a building's floor.
      const ground = getGround();
      if (ground) target.y = ground.place(target.x, target.y, target.z);
      moveTargetRef.current = null; // cancel any in-flight click-to-walk
      if (movePathRef) movePathRef.current = null;
      verticalVelocityRef.current = 0;
      groundEyeYRef.current = target.y + EYE_HEIGHT;
      virtualCameraRef.current!.position.set(target.x, target.y + EYE_HEIGHT, target.z);
      const xrOrigin = xrOriginRef.current;
      if (xrOrigin) {
        if (isPresenting) {
          // Put the *head* on the target. Moving the origin there instead
          // leaves a roomscale player standing however far off-target
          // they happen to be within their own room, which for an admin
          // "gather everyone here" is the whole point missed.
          readXrHead(gl, xrHead, xrQuaternion);
          xrOrigin.position.x += target.x - xrHead.x;
          xrOrigin.position.z += target.z - xrHead.z;
          xrOrigin.position.y = target.y;
        } else {
          xrOrigin.position.set(target.x, target.y, target.z);
        }
      }
      // Leave any seat behind *here*, before the seated branch below sees
      // it: otherwise it eases the camera back onto the chair, and the
      // "just left a seat" step then puts the player beside that chair,
      // undoing the warp. onWarped (App's standUp) clears the seat and any
      // held posture for good on the next render.
      sitAnchorRef.current = null;
      previousSitAnchorRef.current = null;
      seatedExitRef.current = false;
      onWarpedRef.current?.();
    }

    // A turn asked for by a world's own code (faceToward): the look
    // direction and the avatar both swing to it, pitch kept. Not in a
    // headset (see faceYawRef).
    if (faceYawRef && faceYawRef.current !== null) {
      const yaw = faceYawRef.current;
      faceYawRef.current = null;
      if (!isPresenting) {
        const vcam = virtualCameraRef.current!;
        const euler = new THREE.Euler().setFromQuaternion(vcam.quaternion, "YXZ");
        euler.y = yaw;
        vcam.quaternion.setFromEuler(euler);
        avatarYawRef.current = yaw;
      }
    }

    if (isPresenting) {
      const origin = xrOriginRef.current;
      if (!origin) return;

      // Where the headset actually is, which is not where the origin is:
      // a player can walk around their room without the origin moving at
      // all. Everything below works from the head and corrects the origin
      // underneath it, so roomscale movement counts as movement — it
      // collides, it steps up onto the tatami, and other people see it.
      readXrHead(gl, xrHead, xrQuaternion);

      // The same two-step the desktop path uses, applied to the head and
      // then pushed back through the origin. The player's body cannot be
      // moved, so a physical step into a wall is resolved by sliding the
      // world instead — which is the usual WebXR compromise, and better
      // than letting someone stand inside a bench.
      // Standing in a moving bus or train: the playspace goes with it (not
      // turned with it, which in a headset is a fast way to feel ill).
      const xrCarried = takePlatformCarry(xrHead.x, xrHead.z);
      if (xrCarried) {
        origin.position.x += xrCarried.x - xrHead.x;
        origin.position.z += xrCarried.z - xrHead.z;
        xrHead.x = xrCarried.x;
        xrHead.z = xrCarried.z;
      }
      xrDesired.set(xrHead.x, 0, xrHead.z);
      // Sanity guard for the frames around session start, where the
      // camera's world matrix can still hold the desktop camera's pose.
      // Correcting against that would shove the playspace halfway across
      // the world once; ignoring a frame costs nothing.
      const headOffset = Math.hypot(xrHead.x - origin.position.x, xrHead.z - origin.position.z);
      if (headOffset < XR_MAX_PLAUSIBLE_HEAD_OFFSET) {
        xrCorrected.copy(xrDesired);
        constrainWalker(xrCorrected);
        origin.position.x += xrCorrected.x - xrDesired.x;
        origin.position.z += xrCorrected.z - xrDesired.z;
      } else {
        xrCorrected.copy(origin.position).setY(0);
      }

      // Stand on whatever is underfoot. Without this the whole playspace
      // stays at spawn height and the tatami platform's step up is a
      // surface you walk through rather than onto.
      // How tall this player physically is, measured rather than assumed,
      // so sitting lands their eyes on the seat whoever they are.
      const standingEye = Math.max(0.4, xrHead.y - origin.position.y);
      // Out of your depth, as deep as you've dived (the headset's menu).
      const xrFloorY = diveFloor(floorHeightAt(xrCorrected.x, xrCorrected.z, origin.position.y + 1.5), xrCorrected.x, xrCorrected.z, standingEye, delta);

      const xrSeat = sitAnchorRef.current;
      if (xrSeat) {
        // A seat that moves (behind someone on a ride) carries the playspace along.
        if (xrSeat.moving && xrWasSeatedRef.current) {
          const dx = xrSeat.position[0] - xrSeatLast.x;
          const dz = xrSeat.position[2] - xrSeatLast.z;
          origin.position.x += dx;
          origin.position.z += dz;
          xrSeatOrigin.x += dx;
          xrSeatOrigin.z += dz;
        }
        xrSeatLast.set(xrSeat.position[0], 0, xrSeat.position[2]);
        // Pushing the stick is how you stand up, exactly as moving is on
        // desktop — there is no HUD in a headset to find a button on.
        const moved = Math.hypot(origin.position.x - xrSeatOrigin.x, origin.position.z - xrSeatOrigin.z);
        // Or by getting up and walking away, in the room you're really in.
        const headBehind = xrSeat.pose === "lie" ? LYING_HEAD_BEHIND : 0;
        const wandered = Math.hypot(
          xrCorrected.x - (xrSeat.position[0] + Math.sin(xrSeat.rotationY) * headBehind),
          xrCorrected.z - (xrSeat.position[2] + Math.cos(xrSeat.rotationY) * headBehind)
        );
        if (xrWasSeatedRef.current && (moved > XR_SEAT_RELEASE_DISTANCE || wandered > XR_SEAT_LEAVE_DISTANCE)) {
          onStandUpRef.current?.();
        } else {
          if (!xrWasSeatedRef.current) {
            xrWasSeatedRef.current = true;
            // Your head goes where the avatar's is: over the seat, or lying
            // down, on the pillow behind the hips.
            const behind = xrSeat.pose === "lie" ? LYING_HEAD_BEHIND : 0;
            origin.position.x += xrSeat.position[0] + Math.sin(xrSeat.rotationY) * behind - xrCorrected.x;
            origin.position.z += xrSeat.position[2] + Math.cos(xrSeat.rotationY) * behind - xrCorrected.z;
          }
          // Lower the playspace instead of the person: their eyes end up
          // at seat height whether they are physically standing or
          // sitting in a real chair.
          origin.position.y = THREE.MathUtils.damp(
            origin.position.y,
            xrSeat.position[1] + (xrSeat.pose === "lie" ? LYING_EYE_HEIGHT : SEATED_EYE_HEIGHT) - standingEye,
            POSTURE_CAMERA_EASE_RATE,
            delta
          );
          xrSeatOrigin.set(origin.position.x, 0, origin.position.z);
          publishXrPose(xrSeat.position[0], xrSeat.position[1], xrSeat.position[2], delta, xrSeat.rotationY);
          return;
        }
      }
      xrWasSeatedRef.current = false;
      // Damped rather than snapped: a step up read as a jolt otherwise,
      // and in a headset a jolt is worse than a slow floor.
      origin.position.y = THREE.MathUtils.damp(origin.position.y, xrFloorY, XR_FLOOR_EASE_RATE, delta);
      publishXrPose(xrCorrected.x, xrFloorY, xrCorrected.z, delta, null);
      return;
    }

    const vcam = virtualCameraRef.current!;
    const keys = keysRef.current;
    // Swimming: Z down, Space up (beach/dive.ts).
    diveInput.keyDown = !!keys.KeyZ;
    diveInput.keyUp = !!keys.Space;
    const forward = SCRATCH.forward;
    vcam.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = SCRATCH.right.crossVectors(forward, vcam.up).normalize();

    const touch = touchInputRef?.current;
    const move = SCRATCH.move.set(0, 0, 0);
    let jumpPressed = false;
    // On a ride, back (S, or the pad pulled back) is the brake: a quicker stop,
    // then, stopped, a slow push backward with the feet (see the velocity below).
    const riding = drive.ease > 0;
    const backWanted = !!(keys.KeyS || keys.ArrowDown || (touch && touch.y < -0.3));
    const braking = riding && backWanted && !(keys.KeyW || keys.ArrowUp);
    if (keys.KeyW || keys.ArrowUp) move.add(forward);
    if (!riding && (keys.KeyS || keys.ArrowDown)) move.sub(forward);
    // A and D go sideways, on foot and on a ride alike: with W at an angle
    // ahead, alone straight across, the ride turning to face the way it
    // goes (the view stays where you put it). With S, see braking below.
    const strafe = Math.max(-1, Math.min(1, (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + (touch ? touch.x : 0)));
    if (strafe !== 0 && !braking) move.addScaledVector(right, strafe);
    if (touch) {
      if (touch.y !== 0 && !(riding && touch.y < 0)) move.addScaledVector(forward, touch.y);
      if (touch.jumpRequested) {
        touch.jumpRequested = false; // consume — one press, one jump
        jumpPressed = true;
        // Swimming, it's a stroke up toward the surface instead.
        if (diveInput.allowed) diveStep(-1);
        else if (!sitAnchorRef.current && !rootedRef.current && !drive.noJump && vcam.position.y <= groundEyeYRef.current + GROUNDED_EPSILON) {
          verticalVelocityRef.current = JUMP_SPEED;
        }
      }
      // Any on-screen movement cancels an in-progress tap-to-walk, same
      // as WASD does — otherwise the two fight over the player.
      if (touch.x !== 0 || touch.y !== 0) {
        moveTargetRef.current = null;
        if (movePathRef) movePathRef.current = null;
      }
    }
    const running = !!(keys.ShiftLeft || keys.ShiftRight) || !!touch?.running;
    if (rootedRef.current && !rootedWasRef.current) lookDownLeftRef.current = AT_INSTRUMENT_EASE_SECONDS;
    rootedWasRef.current = rootedRef.current;
    if (lookDownLeftRef.current > 0) {
      lookDownLeftRef.current = rootedRef.current && !gl.xr.isPresenting ? lookDownLeftRef.current - delta : 0;
      const euler = SCRATCH.lookEuler.setFromQuaternion(vcam.quaternion, "YXZ");
      const goal = viewModeRef.current === "first" ? AT_INSTRUMENT_PITCH.first : AT_INSTRUMENT_PITCH.third;
      if (euler.x > goal) {
        euler.x = THREE.MathUtils.damp(euler.x, goal, 6, delta);
        vcam.quaternion.setFromEuler(euler);
      } else lookDownLeftRef.current = 0;
    }
    if (rootedRef.current) {
      move.set(0, 0, 0);
      jumpPressed = false;
      moveTargetRef.current = null;
      if (movePathRef) movePathRef.current = null;
    }

    /**
     * Advances the head bob and returns the offsets to apply to the render
     * camera this frame. Runs whatever the view mode, so switching between
     * first and third person doesn't snap the bob back to neutral or leave
     * it stale, and always returns zeroes when the player is seated,
     * airborne, standing still or has asked for reduced motion.
     */
    const updateHeadBob = (grounded: boolean) => {
      const previous = bobLastPositionRef.current;
      const travelled = previous ? Math.hypot(vcam.position.x - previous.x, vcam.position.z - previous.y) : 0;
      bobLastPositionRef.current = (previous ?? new THREE.Vector2()).set(vcam.position.x, vcam.position.z);
      const teleported = travelled > BOB_TELEPORT_DISTANCE;

      const speed = delta > 0 && !teleported ? travelled / delta : 0;
      const target = grounded && !reducedMotionRef.current ? Math.min(BOB_MAX_AMOUNT, speed / MOVE_SPEED) : 0;
      bobAmountRef.current += (target - bobAmountRef.current) * (1 - Math.exp(-BOB_EASE_RATE * delta));
      if (!teleported) bobPhaseRef.current = (bobPhaseRef.current + travelled / BOB_STRIDE) % 1;

      const amount = bobAmountRef.current;
      // Below this the offsets are sub-millimetre; skip the trigonometry
      // and, more importantly, stop the phase from mattering while stopped.
      if (amount < 0.002) return null;
      const angle = bobPhaseRef.current * Math.PI * 2;
      return {
        // Twice per stride: the head drops on each footfall, not each pair.
        vertical: Math.sin(angle * 2) * BOB_VERTICAL * amount,
        lateral: Math.sin(angle) * BOB_LATERAL * amount,
        roll: -Math.sin(angle) * BOB_ROLL * amount,
      };
    };

    // Writes out everything downstream reads: the networked transform, the
    // render camera, and the group the local avatar is rendered in.
    const applyTransforms = (feetY: number, grounded = true) => {
      const bob = updateHeadBob(grounded);
      const lookEuler = SCRATCH.lookEuler.setFromQuaternion(vcam.quaternion, "YXZ");
      const lookYaw = lookEuler.y;
      positionRef.current = [vcam.position.x, feetY, vcam.position.z];
      rotationRef.current = avatarYawRef.current;
      if (lookYawRef) lookYawRef.current = lookYaw;
      if (lookPitchRef) {
        // First person only, deliberately. In third person the camera
        // orbits the avatar rather than sitting behind its eyes (see
        // just below), so the camera's pitch is "how far above the
        // character am I looking down at them from" — nothing to do with
        // where the character is looking. Feeding that to the neck made
        // an avatar stare at the floor whenever its owner angled the
        // orbit camera down. Parking it at 0 puts the head level, which
        // is the correct neutral, and the remote side eases into it
        // rather than snapping.
        lookPitchRef.current = viewMode === "first" ? lookEuler.x : 0;
      }

      if (viewMode === "third") {
        // Orbit around the avatar rather than sitting behind the eye and
        // looking the same way it does. The old arrangement meant that
        // tilting down showed the top of the head and pushed the character
        // off to the edge; orbiting keeps them centred at any angle, and
        // zooming moves toward them instead of past them.
        const pivotTarget = sitAnchorRef.current
          ? sitAnchorRef.current.pose === "lie"
            ? ORBIT_PIVOT_LYING
            : ORBIT_PIVOT_SEATED
          : postureHeldRef.current && (postureEyeHeightRef.current ?? SEIZA_EYE_HEIGHT) < 1.2
            ? ORBIT_PIVOT_KNEELING
            : ORBIT_PIVOT_HEIGHT;
        orbitPivotHeightRef.current = THREE.MathUtils.damp(orbitPivotHeightRef.current, pivotTarget, 4, delta);
        diveViewRef.current = THREE.MathUtils.damp(diveViewRef.current, diveDepth() > 0.25 ? 1 : 0, 3, delta);
        const diveView = diveViewRef.current;
        const pivot = SCRATCH.pivot.set(vcam.position.x, feetY + THREE.MathUtils.lerp(orbitPivotHeightRef.current, DIVE_PIVOT_HEIGHT, diveView), vcam.position.z);
        // Your head is where your eyes are; lying flat, the middle of you is
        // back toward your feet.
        pivot.x += Math.sin(avatarYawRef.current) * DIVE_PIVOT_BACK * diveView;
        pivot.z += Math.cos(avatarYawRef.current) * DIVE_PIVOT_BACK * diveView;
        const back = SCRATCH.back.set(0, 0, 1).applyQuaternion(vcam.quaternion).multiplyScalar(thirdPersonDistanceRef.current * (1 + 0.25 * diveView));
        camera.position.copy(pivot).add(back);
        camera.position.y += DIVE_CAMERA_RISE * diveView;

        // A together gesture: out to the side of the two, so both are in
        // the picture, eased in and out.
        const show = showcaseRef?.current ?? null;
        showcaseBlendRef.current = THREE.MathUtils.damp(showcaseBlendRef.current, show ? 1 : 0, 3, delta);
        if (!show && showcaseBlendRef.current < 0.002) showcaseSideRef.current = 0;
        const pair = show ?? lastShowcaseRef.current;
        if (show) lastShowcaseRef.current = show;
        if (pair && showcaseBlendRef.current > 0.002) {
          const [ax, az] = pair.a;
          const [bx, bz] = pair.b;
          const apart = Math.max(0.3, Math.hypot(bx - ax, bz - az));
          // Square to the line between them, on whichever side the camera
          // already was.
          const sideX = -(bz - az) / apart;
          const sideZ = (bx - ax) / apart;
          const midX = (ax + bx) / 2;
          const midZ = (az + bz) / 2;
          if (showcaseSideRef.current === 0) {
            showcaseSideRef.current = (camera.position.x - midX) * sideX + (camera.position.z - midZ) * sideZ >= 0 ? 1 : -1;
          }
          const away = Math.max(2.4, apart * 1.3 + 1.6) * showcaseSideRef.current;
          const k = THREE.MathUtils.smoothstep(showcaseBlendRef.current, 0, 1);
          showcaseLook.set(midX, feetY + 1.05, midZ);
          camera.position.lerp(showcaseShot.set(midX + sideX * away, feetY + 1.45, midZ + sideZ * away), k);
          pivot.lerp(showcaseLook, k);
        }
        // Keep the camera inside the building: zooming out through a wall
        // showed the room from outside, and rising over the top showed the
        // room from above with no roof on it.
        clampToRooms(camera.position, PLAYER_RADIUS_MARGIN - CAMERA_RADIUS);
        // A world's own walls (a basement's, a shop's): kept on your side of them.
        limitViewByWalls(pivot, camera.position);
        // In a model world, walls are the navmesh's edges (navGround.ts).
        getGround()?.limitView?.(pivot, camera.position);
        // The view's own floor: the hill's whole surface and the sea's, not
        // just where you can walk (viewFloorAt), so it never ends up inside
        // either, at any speed or zoom.
        // (Floors and ceilings on your storey: see WorldFloor.above.)
        const storey = pivot.y + 0.45;
        const floor = viewFloorAt(camera.position.x, camera.position.z, storey);
        let lifted = Math.max(camera.position.y, floor + 0.4);
        // Swimming, you're in the sea up to your eyes, so the point the
        // camera turns round is under the view's floor (the water's top).
        // The line to the camera then starts at the water, not under it:
        // measured from under it, the whole sea looked like a hill in the
        // way, and the camera was thrown up into the sky.
        const pivotFloor = viewFloorAt(pivot.x, pivot.z, storey) + 0.4;
        const swimming = pivotFloor - 0.4 > feetY + 0.3;
        const from = Math.max(pivot.y, pivotFloor);
        // On a hill (Mt. Makiling): not looking up at you from down the
        // slope, and the slope never between you and the camera. The line
        // from you to it is lifted wherever the ground would rise over it.
        if (!swimming && Math.abs(floor - feetY) > 0.3) lifted = Math.max(lifted, pivot.y - 0.3);
        for (let i = 1; i < 6; i++) {
          const k = i / 6;
          const ground = viewFloorAt(pivot.x + (camera.position.x - pivot.x) * k, pivot.z + (camera.position.z - pivot.z) * k, storey) + 0.4;
          const line = from + (lifted - from) * k;
          if (ground > line) lifted = from + (ground - from) / k;
        }
        // Under a ceiling: drawn in along the line to you, so the angle you
        // chose holds, and kept a little under it (CEILING_MARGIN, less when
        // there's little headroom), not flat against it. Only to arm's
        // length (CEILING_REACH): in a small room, any nearer and it
        // comes down instead, flatter, over your shoulder, rather than
        // pinned to the ceiling looking down on your head.
        const overhead = ceilingHeightAt(camera.position.x, camera.position.z, pivot.y);
        const ceiling = overhead - Math.min(CEILING_MARGIN, Math.max(0, overhead - from - 0.1));
        if (lifted > ceiling && ceiling > from + 0.05) {
          let t = (ceiling - from) / (lifted - from);
          const reach = Math.hypot(camera.position.x - pivot.x, camera.position.z - pivot.z);
          if (reach * t < CEILING_REACH) t = Math.min(1, CEILING_REACH / Math.max(reach, 1e-3));
          camera.position.x = pivot.x + (camera.position.x - pivot.x) * t;
          camera.position.z = pivot.z + (camera.position.z - pivot.z) * t;
        }
        camera.position.y = Math.min(lifted, ceiling);
        // Too little room behind you: ease from the orbit to your own eyes,
        // looking where you're facing, your avatar out of the way.
        const room = THREE.MathUtils.smoothstep(camera.position.distanceTo(pivot), CRAMPED_NEAR, CRAMPED_FAR);
        if (room < 1 && !show) {
          const ahead = crampedAhead.set(0, 0, -1).applyQuaternion(vcam.quaternion);
          crampedEye.copy(pivot).addScaledVector(ahead, 0.12);
          camera.position.lerpVectors(crampedEye, camera.position, room);
          camera.lookAt(crampedLook.copy(pivot).addScaledVector(ahead, 2 * (1 - room)));
        } else camera.lookAt(pivot);
        const hide = room < 0.5 && !show;
        if (selfViewStore.avatar && hide !== crampedHidRef.current) {
          selfViewStore.avatar.visible = !hide;
          crampedHidRef.current = hide;
        }
      } else {
        if (crampedHidRef.current && selfViewStore.avatar) {
          selfViewStore.avatar.visible = true;
          crampedHidRef.current = false;
        }
        camera.position.copy(vcam.position);
        camera.quaternion.copy(vcam.quaternion);
        if (bob) {
          camera.position.y += bob.vertical;
          camera.position.addScaledVector(right, bob.lateral);
          // Local-space roll, so it tilts about the view axis rather than
          // about world Z — which would look like the horizon sliding.
          camera.rotateZ(bob.roll);
        }
      }

      if (rigRef.current) {
        rigRef.current.position.set(positionRef.current[0], positionRef.current[1], positionRef.current[2]);
        rigRef.current.rotation.set(0, avatarYawRef.current, 0);

        // First person on a screen: see from your avatar's own eyes, so the
        // view kneels into seiza with the body rather than ahead of it,
        // and dips with a bow. The walk clip already moves the head, so
        // the synthetic bob above is replaced rather than added to.
        if (viewMode === "first" && !isPresenting && selfViewStore.valid) {
          const rig = rigRef.current;
          rig.updateWorldMatrix(true, false);
          camera.position.copy(selfViewStore.eye);
          rig.localToWorld(camera.position);
          // The head's turn is in the body's frame: rig·turn·rig⁻¹ in world.
          // Reduced motion keeps the eye height but not the turning.
          camera.quaternion.copy(vcam.quaternion);
          if (!reducedMotionRef.current) {
            // The look pitch is capped against the head's own: a bow already
            // tips the view well down, and looking down on top of it went
            // past vertical, flipping the view over to look back at your own
            // shoulders. Your look itself is kept, so the view returns to it
            // as you rise.
            const look = SCRATCH.look.setFromQuaternion(vcam.quaternion, "YXZ");
            const headPitch = SCRATCH.headPitch.setFromQuaternion(selfViewStore.turn, "YXZ").x;
            look.x = THREE.MathUtils.clamp(look.x, -SELF_VIEW_PITCH_LIMIT - headPitch, SELF_VIEW_PITCH_LIMIT - headPitch);
            camera.quaternion
              .setFromEuler(look)
              .premultiply(eyeTurnScratch.copy(rig.quaternion).multiply(selfViewStore.turn).multiply(SCRATCH.rigInverse.copy(rig.quaternion).invert()));
          }
          // Ahead along the ground, not along the view: looking straight
          // down, "along the view" is down into the collar.
          const view = camera.getWorldDirection(SCRATCH.view);
          const ahead = SCRATCH.ahead.set(view.x, 0, view.z);
          if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, -1).applyQuaternion(rig.quaternion);
          // Not lying down: there "ahead" is down the length of your body.
          if (sitAnchorRef.current?.pose !== "lie") {
            camera.position.addScaledVector(ahead.normalize(), EYE_CAMERA_AHEAD + EYE_CAMERA_AHEAD_LOOKING_DOWN * Math.max(0, -view.y));
          }
          // Lying down, you can look down your body toward your feet, but
          // not so low that the view runs into your own chest: below
          // LYING_MIN_ELEVATION the camera tips back up, and your look is
          // nudged up by as much, so looking back up answers at once.
          const lyingSeat = sitAnchorRef.current?.pose === "lie" ? sitAnchorRef.current : null;
          if (lyingSeat) {
            const [fx, fz] = [-Math.sin(lyingSeat.rotationY), -Math.cos(lyingSeat.rotationY)];
            const elevation = Math.asin(THREE.MathUtils.clamp(view.y, -1, 1));
            // Toward the feet or straight down; looking back past the pillow
            // can go lower, there's nothing of you there.
            if (view.x * fx + view.z * fz > -0.3 && elevation < LYING_MIN_ELEVATION) {
              const lift = LYING_MIN_ELEVATION - elevation;
              camera.rotateX(lift);
              const look = new THREE.Euler().setFromQuaternion(vcam.quaternion, "YXZ");
              look.x = Math.min(look.x + lift, PITCH_LIMIT);
              vcam.quaternion.setFromEuler(look);
            }
          }
          clampToRooms(camera.position, PLAYER_RADIUS_MARGIN - CAMERA_RADIUS);
        }
      }
      return lookYaw;
    };

    // Seated: hold the player on the chair until they ask to get up. Any
    // movement input is that request, which is also why sitting can't trap
    // anyone — there's no "stand up" button to find first.
    const sit = sitAnchorRef.current;
    const leftSeat = !sit && previousSitAnchorRef.current;
    if (leftSeat) {
      // Step clear of the seat rather than standing up inside it. Which way
      // is clear depends on the seat — see standUpSpot.
      const previous = previousSitAnchorRef.current!;
      const [x, , z] = previous.exit ? [previous.exit[0], 0, previous.exit[1]] : standUpSpot(previous.position, previous.rotationY);
      vcam.position.x = x;
      vcam.position.z = z;
      seatedExitRef.current = true;
    }
    previousSitAnchorRef.current = sit;

    if (!sit?.moving) seatYawRef.current = null;
    if (sit) {
      if ((move.lengthSq() > 0 && !sit.drives) || jumpPressed) {
        onStandUpRef.current?.();
      } else {
        const lying = sit.pose === "lie";
        const seatEye = new THREE.Vector3(sit.position[0], sit.position[1] + (lying ? LYING_EYE_HEIGHT : SEATED_EYE_HEIGHT), sit.position[2]);
        // A moving seat (a ride's back seat) is kept to exactly, or the view would trail it;
        // and as it turns (a bus round a corner, or its U-turn), the view turns with it.
        if (sit.moving) {
          vcam.position.copy(seatEye);
          const last = seatYawRef.current;
          if (last !== null) {
            const turn = THREE.MathUtils.euclideanModulo(sit.rotationY - last + Math.PI, Math.PI * 2) - Math.PI;
            // A small step is the ride turning; a big one is a different seat.
            if (turn !== 0 && Math.abs(turn) < 0.5) vcam.rotateOnWorldAxis(WORLD_UP, turn);
          }
          seatYawRef.current = sit.rotationY;
        } else vcam.position.lerp(seatEye, 1 - Math.exp(-POSTURE_CAMERA_EASE_RATE * delta));
        verticalVelocityRef.current = 0;
        moveTargetRef.current = null;
        if (movePathRef) movePathRef.current = null;
        if (lying) {
          // The body lies the way the bed does, whichever way you look.
          // In first person the view is the avatar's own eyes, looking up
          // from the pillow, so looking around turns the head on it, as
          // far as a head turns.
          avatarYawRef.current = sit.rotationY;
          if (viewMode === "first") {
            const look = new THREE.Euler().setFromQuaternion(vcam.quaternion, "YXZ");
            const turn = THREE.MathUtils.euclideanModulo(look.y - sit.rotationY + Math.PI, Math.PI * 2) - Math.PI;
            const clamped = THREE.MathUtils.clamp(turn, -LYING_LOOK_YAW, LYING_LOOK_YAW);
            if (clamped !== turn) {
              look.y = sit.rotationY + clamped;
              vcam.quaternion.setFromEuler(look);
            }
            // How far down toward the feet you may look is held on the
            // camera itself (see applyTransforms), where the head's tilt and
            // this look have been put together.
          }
        } else if (viewMode === "first") {
          avatarYawRef.current = SCRATCH.look.setFromQuaternion(vcam.quaternion, "YXZ").y;
        } else {
          avatarYawRef.current = lerpAngle(avatarYawRef.current, sit.rotationY, 1 - Math.exp(-SIT_TURN_RATE * delta));
        }
        applyTransforms(sit.position[1], false);
        return;
      }
    } else if (postureHeldRef.current && (move.lengthSq() > 0 || jumpPressed)) {
      // Kneeling has no seat to leave, but moving still ends it.
      onStandUpRef.current?.();
    }

    const heading = SCRATCH.heading.set(0, 0, 0);
    const want = wantVelocity.set(0, 0, 0);
    if (move.lengthSq() > 0) {
      heading.copy(move).normalize();
      // Crouching wins over running: holding both should not sprint.
      const speedScale = crouchingRef.current ? CROUCH_MULTIPLIER : running ? RUN_MULTIPLIER : 1;
      // On a ride (src/addons/exer), drive.scale is its speed and the slope's;
      // a smart trainer's own speed, if it's that and only A or D is held.
      const pedalled = drive.cruise > 0 && !rootedRef.current && !(keys.KeyW || keys.ArrowUp || (touch && touch.y > 0));
      want.copy(heading).multiplyScalar(pedalled ? drive.cruise : MOVE_SPEED * speedScale * drive.scale * drive.heat * drive.swim);
    } else if (drive.cruise > 0 && !rootedRef.current) {
      // A smart trainer's speed rolls the rider on where they look.
      heading.copy(forward);
      want.copy(forward).multiplyScalar(drive.cruise);
    } else if (moveTargetRef.current) {
      const target = moveTargetRef.current;
      const toTarget = SCRATCH.toTarget.set(target.x - vcam.position.x, 0, target.z - vcam.position.z);
      if (toTarget.length() < MOVE_TARGET_ARRIVE_DISTANCE) {
        // Reached this waypoint — advance along the navmesh path, or stop
        // if that was the last one.
        moveTargetRef.current = movePathRef?.current?.shift() ?? null;
      } else {
        heading.copy(toTarget).normalize();
        want.copy(heading).multiplyScalar(MOVE_SPEED * drive.scale * drive.heat * drive.swim);
      }
    }
    // On a ride, it turns to the new way at its own pace (drive.turn): A or
    // D swings a boat round over a couple of seconds and a bike quicker,
    // rather than every ride snapping to it at once. The ride faces where
    // it goes, so the avatar's yaw is the ride's.
    if (riding && heading.lengthSq() > 0 && !rootedRef.current) {
      const yaw = avatarYawRef.current;
      const goal = Math.atan2(-heading.x, -heading.z);
      const apart = Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw));
      const most = drive.turn * delta;
      const next = yaw + THREE.MathUtils.clamp(apart * (1 - Math.exp(-5 * delta)), -most, most);
      avatarYawRef.current = next;
      const speed = want.length();
      heading.set(-Math.sin(next), 0, -Math.cos(next));
      want.copy(heading).multiplyScalar(speed);
    }
    // On a ride, speed builds and fades (drive.ease); on foot it's at once.
    const velocity = velocityRef.current;
    // Braking: down to a stop four times quicker than coasting (the VR brake's
    // pace), then, held, backing up slowly, facing ahead all the while.
    // (Over the back-up speed: backing up itself isn't rolling, or the
    // brake would catch it every moment and it would stutter.)
    const rolling = velocity.length() > BACK_UP_SPEED * 1.25;
    if (braking) {
      if (rolling) want.set(0, 0, 0);
      // Backing up, A or D takes it back at an angle, still facing ahead.
      else want.copy(forward).multiplyScalar(-1).addScaledVector(right, strafe).normalize().multiplyScalar(BACK_UP_SPEED);
      heading.set(0, 0, 0);
    }
    if (drive.ease > 0) velocity.lerp(want, 1 - Math.exp(-(braking && rolling ? drive.ease * 4 : drive.ease) * delta));
    else velocity.copy(want);
    if (velocity.lengthSq() < 1e-4) velocity.set(0, 0, 0);
    // Standing in something that moves (a bus, a train, layout.ts's
    // takePlatformCarry): carried along with it, turning as it turns.
    const carried = takePlatformCarry(vcam.position.x, vcam.position.z);
    if (carried) {
      vcam.position.x = carried.x;
      vcam.position.z = carried.z;
      if (carried.turn) {
        vcam.rotateOnWorldAxis(WORLD_UP, carried.turn);
        avatarYawRef.current += carried.turn;
      }
    }
    // Held in the air by a hold, you can't walk off.
    if (!isPresenting && selfLift()?.held) velocity.set(0, 0, 0);
    vcam.position.addScaledVector(velocity, delta);
    // Gravity/jump — applied every frame so landing is a clean clamp back to
    // eye height rather than separate ground detection. The ground is not
    // always y=0: the tatami platform is a step up, and a model world's
    // ground has stairs and upper floors (layout.ts, constrainWalker).
    // A room mode's lunge or knockback (selfPush.ts), before the walls
    // have their say. Never in a headset.
    takeSelfPush(delta, pushStep);
    if (!isPresenting && (pushStep.x !== 0 || pushStep.z !== 0)) {
      vcam.position.x += pushStep.x;
      vcam.position.z += pushStep.z;
    }
    const floorY = diveFloor(constrainWalker(vcam.position), vcam.position.x, vcam.position.z, EYE_HEIGHT, delta);
    const postureTarget = postureHeldRef.current
      ? postureEyeHeightRef.current ?? SEIZA_EYE_HEIGHT
      : lastPostureEyeHeightRef.current;
    const postureBlendTarget = postureHeldRef.current ? 1 : 0;
    postureCameraBlendRef.current = approach(
      postureCameraBlendRef.current,
      postureBlendTarget,
      POSTURE_CAMERA_EASE_RATE,
      delta
    );
    const postureBlend = postureCameraBlendRef.current;
    const postureEye = postureBlend > 0.001 ? THREE.MathUtils.lerp(EYE_HEIGHT, postureTarget, postureBlend) : null;
    // Crouching lowers the view with the body. Not in VR: there the
    // headset is the camera, and moving the floor under someone who is
    // physically standing still is how you make them ill. Not while
    // sitting or kneeling either — those own the camera height already.
    crouchEyeDropRef.current = approach(
      crouchEyeDropRef.current,
      crouchingRef.current && !isPresenting && postureEye === null ? CROUCH_EYE_DROP : 0,
      POSTURE_CAMERA_EASE_RATE,
      delta
    );
    const crouchDrop = crouchEyeDropRef.current;
    const groundEyeY = floorY + (postureEye ?? EYE_HEIGHT) - crouchDrop;
    groundEyeYRef.current = groundEyeY;
    if (postureEye !== null || seatedExitRef.current) {
      verticalVelocityRef.current = 0;
      vcam.position.y = THREE.MathUtils.damp(vcam.position.y, groundEyeY, POSTURE_CAMERA_EASE_RATE, delta);
      if (seatedExitRef.current && Math.abs(vcam.position.y - groundEyeY) < 0.01) seatedExitRef.current = false;
    } else if (diveInput.allowed) {
      // Swimming, diving or not: you hold your depth, never fall to it.
      verticalVelocityRef.current = 0;
      vcam.position.y = THREE.MathUtils.damp(vcam.position.y, groundEyeY, 12, delta);
    } else {
      verticalVelocityRef.current -= GRAVITY * gravityScale * delta;
      vcam.position.y += verticalVelocityRef.current * delta;
      // A roof overhead stops the jump, your head just under it (eyes 0.15 m
      // below the top of it); never lower than standing, so it can't press
      // you into the floor where a roof curves down to meet its wall.
      const roofEye = Math.max(jumpCeilingAt(vcam.position.x, vcam.position.z) - 0.15, groundEyeY);
      if (vcam.position.y > roofEye) {
        vcam.position.y = roofEye;
        verticalVelocityRef.current = Math.min(0, verticalVelocityRef.current);
      }
      if (vcam.position.y <= groundEyeY) {
        vcam.position.y = groundEyeY;
        verticalVelocityRef.current = 0;
      }
    }
    if (vcam.position.y <= groundEyeY && postureEye === null && !seatedExitRef.current) {
      verticalVelocityRef.current = 0;
    }
    // Lifted off the ground (selfPush.ts's liftSelf: a blast's hop, a hold):
    // up there, gravity waiting. Never in a headset.
    const lifted = isPresenting ? null : selfLift();
    if (lifted && lifted.height > 0.001) {
      vcam.position.y = Math.max(vcam.position.y, groundEyeY + lifted.height);
      verticalVelocityRef.current = 0;
    }

    if (rootedRef.current) {
      // Facing the instrument, wherever they look.
    } else if (viewMode === "first" && !riding) {
      avatarYawRef.current = SCRATCH.look.setFromQuaternion(vcam.quaternion, "YXZ").y;
    } else if (heading.lengthSq() > 0) {
      // On a ride, in first person too: it faces the way it goes, never
      // crabwise, and stays put while you look round.
      // Avatars face -Z at yaw 0, so facing direction (x, z) is yaw atan2(-x, -z).
      const targetYaw = Math.atan2(-heading.x, -heading.z);
      avatarYawRef.current = lerpAngle(avatarYawRef.current, targetYaw, 1 - Math.exp(-AVATAR_TURN_RATE * delta));
    }

    applyTransforms(
      // The body's feet, derived from the eye. The crouch drop has to be
      // added back here or the avatar would sink into the floor by it:
      // the clip already lowers the body, and this would lower it twice.
      postureEye !== null ? floorY : vcam.position.y - EYE_HEIGHT + crouchDrop,
      vcam.position.y <= groundEyeY + GROUNDED_EPSILON
    );
  });

  return (
    <>
      <XROrigin ref={xrOriginRef} position={spawnPoint} rotation-y={spawnRotationY} />
      {isPresenting && <Teleport originRef={xrOriginRef} blocked={rooted || sitAnchor !== null} />}
      {/* Own avatar body, in every view. In first person, flat screen or
          VR, the head is hidden from the camera instead (SelfView), so you
          can look down at your own body and, in VR, your hands. */}
      <group ref={rigRef}>
        {children}
        <group visible={isPresenting || viewMode === "third"}>{outsideOnly}</group>
      </group>
    </>
  );
}
