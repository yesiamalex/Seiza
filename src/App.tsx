import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { setModelAsk } from "./guides/store";
import { Canvas, events as pointerEvents } from "@react-three/fiber";
import { XR, createXRStore } from "@react-three/xr";
import { wallsStop, wallsStopRays } from "./scene/clickThrough";
import { Pointer as XrPointer } from "@pmndrs/pointer-events";
import * as THREE from "three";
import { loadWorldConfig, type WorldConfig } from "./config/worldConfig";
import { setWorldTheme } from "./scene/materials";
import { Scene } from "./scene/Scene";
import { VrmAvatar } from "./avatar/VrmAvatar";
import { AvatarAnimator, type AnimatorLayerWeights } from "./avatar/AvatarAnimator";
import {
  buildGestureRegistry,
  CROUCH_GESTURE_NAME,
  findGesture,
  SEIZA_GESTURE_NAME,
  SIT_GESTURE_NAME,
  LIE_GESTURE_NAME,
  type GestureDefinition,
} from "./avatar/gestures";
import { carriedTotal, setPlacedObstacles, type Seat } from "./scene/layout";
import { TABLE } from "./scene/Table";
import { MIRROR, WorldMirrors } from "./scene/Mirror";
import { Grab } from "./edit/Grab";
import { roomLights } from "./scene/roomLights";
import { setPlayerFilter, usePlayerFilter } from "./multiplayer/playerFilter";
import {
  answerTogether,
  askTogether,
  nearbyPeople,
  onTogetherEnd,
  onTogetherStart,
  setAllowRequests,
  setTogetherConnection,
  togetherAskingLine,
  togetherAskLine,
  togetherLabel,
  useTogether,
} from "./interactions/together";
import { TogetherPrompt } from "./interactions/TogetherPrompt";
import { duetPosture, LASTING_TOGETHER, TOGETHER_GESTURES, togetherSpacing, type PlayerState, type TogetherGesture } from "./multiplayer/types";
import type { VRM } from "@pixiv/three-vrm";
import { useRoomSocket } from "./multiplayer/useRoomSocket";
import { RemotePlayers } from "./multiplayer/RemotePlayers";
import { ParticipantRoster } from "./admin/ParticipantRoster";
import { DeparturesBoard, DeparturesButton } from "./worlds/Departures";
import { AdminButton } from "./admin/AdminButton";
import { PlayerRig, type ViewMode } from "./player/PlayerRig";
import { TouchControls } from "./player/TouchControls";
import { createTouchMoveInput, type TouchMoveInput } from "./player/touchInput";
import { useNavMesh } from "./nav/useNavMesh";
import { useRealtimeMedia, VOICE_ENABLED } from "./media/useRealtimeMedia";
import { XrBodyTracker } from "./xr/body/XrBodyTracker";
import { TrackedBody } from "./xr/body/TrackedBody";
import { reachScale, setAvatarReach } from "./avatar/avatarReach";
import { SelfView } from "./xr/body/SelfView";
import { selfViewStore } from "./xr/body/selfViewStore";
import { LOCAL_TRACKING_SOURCE } from "./xr/body/trackingStore";
import { XrHud, type XrHudModel } from "./xr/hud/XrHud";
import { XrCardHost } from "./xr/XrCard";
import { setXrControls, useXrControls } from "./xr/controls";
import { ComfortVignette, setComfortVignette, useComfortVignette } from "./xr/ComfortVignette";
import {
  enduranceExpression,
  enduranceTremble,
  NUMB_AFTER,
  NUMB_DURATION,
  seizaSeconds,
  useSeizaEndurance,
  setSeizaReactions,
  useSeizaReactions,
} from "./avatar/seizaEndurance";
import { SeizaMood } from "./avatar/SeizaMood";
import { formatSeizaTime, loadSeizaTimerView, saveSeizaTimerView, SeizaTimer, SeizaTimerBadge, type SeizaTimerView } from "./ui/SeizaTimer";
import { MediaControls, MegaphoneChip } from "./media/MediaControls";
import { CameraBadge } from "./media/CameraBadge";
import { ScreenZoomOverlay } from "./media/ScreenZoomOverlay";
import { ImageViewer } from "./edit/ImageViewer";
import { getLang, L, setLang, useLang } from "./i18n/lang";
import { LangToggle } from "./i18n/LangToggle";
import { gestureLabel } from "./i18n/gestureLabels";
import { PresentSourceChooser } from "./media/PresentSourceChooser";
import { type TransformMode, WorldObjects, zoomedScreen as xrZoom } from "./edit/WorldObjects";
import { EditToolbar } from "./edit/EditToolbar";
import { TextEditorDialog } from "./edit/TextEditorDialog";
import { GesturePanel } from "./interactions/GesturePanel";
import { ChatPanel } from "./chat/ChatPanel";
import { HUD } from "./ui/HUD";
import { useExclusiveMenu } from "./ui/exclusiveMenu";
import { FpsCounter } from "./ui/FpsCounter";
import { PerfProbe } from "./ui/perfProbe";
import { rosterKey } from "./multiplayer/roster";
import { GraphicsToggle } from "./ui/GraphicsToggle";
import { DEFAULT_AVATAR_SPEC, decodeAvatarSpec, encodeAvatarSpec } from "./avatar/designer/avatarSpec";
import { OVERHEAD, Overhead } from "./admin/Overhead";
import { guardXrFrames } from "./xr/frameGuard";
import { takeTraveller } from "./worlds/handoff";
import { registerSelfWarp } from "./player/selfWarp";
import { connectFx } from "./fx/bus";
import { unlockAudio } from "./media/audioContext";
import { castsShadows, getGraphicsChoice, PIXEL_CAP, useGraphicsLevel } from "./scene/graphics";
import { Toast } from "./ui/Toast";
import { ControlsGuide, hasSeenControlsGuide } from "./ui/ControlsGuide";
import { TopCenterCluster } from "./ui/TopCenterCluster";
import { hasMoved, NETWORK_TICK_MS, shouldSendState, shouldStepAway, type SentState } from "./multiplayer/presence";
import { JoinScreen, type JoinedIdentity } from "./ui/JoinScreen";
import { Arrival, prewarmArrival } from "./loading/Arrival";
import { HoldWorld, setWorldShowing, WarmUp } from "./loading/WarmUp";
import { AdaptiveResolution } from "./loading/AdaptiveResolution";
import { CameraViewToggle } from "./ui/CameraViewToggle";
import { AvatarChooser, avatarUrlForChoice } from "./ui/AvatarChooser";
import { useMediaQuery, useWantsTouchControls } from "./ui/useMediaQuery";
import { saveProfile, type StoredAvatarChoice } from "./profile/profileStore";
import { connectDrinks, currentHeatIndex, HEAT_LEVEL_LABELS, heatExpression, heatLevel, LOCAL_HEAT, setHeatReactions, useHeatReactions, useHeatStage } from "./avatar/heat";
import { DrinkLayer, HeatLayer } from "./avatar/HeatLayer";
import { SwimLayer } from "./avatar/SwimLayer";
import { diveInput } from "./scene/beach/dive";
import { FaintOverlay, HeatChip, WakeChoice, wakeSpot } from "./avatar/HeatChip";
import { StatusDock } from "./ui/StatusDock";
import { ActionDock } from "./ui/ActionDock";
import { AVATAR_DESIGN_PRESETS } from "./avatar/designer/avatarSpec";
import { deliverWorldMessage, hasWorldModule, unwrapWorldMessage, WorldExtension, WorldOverlay, wrapWorldMessage } from "./worlds/WorldExtension";
import { addonSeats } from "./addons/avatars";
import { connectTrack } from "./analytics/track";
import { openTrophies, trophies, trophyEvent } from "./trophies/trophies";
import { sayInHeadset } from "./xr/notice";
import { sessionScale, storedScale } from "./xr/xrScale";
import { useHeadsetVr } from "./xr/headsetVr";
import { TrophiesPanel, TrophyButton, TrophyToast, useTrophyXrSections } from "./trophies/TrophiesPanel";
import { ConstellationCard } from "./ui/ConstellationCard";
import { useFishingXrSections } from "./scene/beach/FishingHud";
import { useDiveXrSections } from "./scene/beach/DiveHud";
import { useSorbetesXrSections } from "./scene/beach/SorbetesMenu";
import { useSeinabiXrSections } from "./fx/seinabi/SeinabiHud";
import { AddonBarButtons, AddonOverlay, AddonScene, addonHandsBusy, addonHoldsClicks, connectAddonBus, ridingNow, useAddonRideScale, LOCAL_AVATAR, RoomFilters, RoomModes, setAddonAvatar, useAddonRooted, useAddonXrSections } from "./addons";
import { PortalCard, Portals } from "./worlds/Portals";
import { BAR_LABEL_CLASS, barButtonActiveStyle, barButtonStyle, inputStyle, panelStyle, pillButtonStyle, primaryButtonStyle, TOP_MENU_Z } from "./ui/styles";
import { CloseIcon, LockIcon, PersonIcon, VrHeadsetIcon } from "./ui/icons";
import { isTextObjectKind, type PresentSource, type WorldObject, type WorldObjectKind } from "./multiplayer/types";
import { SEIKANSEN, stopId } from "./worlds/seikansen";

// Keep baseline immersive VR compatible with headsets that do not implement
// optional scene-understanding or DOM-overlay features. These are not needed
// for Seiza's controller-based locomotion or in-world UI.
//
// Development aid, on localhost only: ?xrEmulate=gaze stands the built-in
// headset emulator in for a phone in a Cardboard-style viewer (stereo, and
// no controllers or hands), to check the headset interface's gaze mode
// without a phone. It needs a browser with no WebXR of its own, which the
// emulator then fills in.
/** How far off a seat can be sat in from a click, metres; one that moves (a
 *  chairlift's, a train's), less: you board those where they stop. */
const SEAT_REACH = 15;
const MOVING_SEAT_REACH = 6;
const xrEmulateGaze =
  typeof window !== "undefined" && window.location.hostname === "localhost" && new URLSearchParams(window.location.search).get("xrEmulate") === "gaze";
const xrStore = createXRStore({
  meshDetection: false,
  planeDetection: false,
  domOverlay: false,
  // Gaze and screen taps are handled by Seiza's own gaze selection
  // (src/xr/hud/gaze.ts), which catches every way a phone viewer reports a
  // tap; the library's would press buttons a second time.
  gaze: false,
  screenInput: false,
  // The library asks for the headset's highest refresh rate by default:
  // 120 Hz on a Quest 2 or 3, 8 ms a frame, which avatars, shadows, and
  // a full room can't hold, so frames drop and the view judders. 72 Hz is
  // the Quest's own default and holds; a headset without it keeps its own.
  frameRate: (rates) => (Array.from(rates).includes(72) ? 72 : false),
  // The browser's own "Enter VR" (Quest Browser offers it in its address
  // bar when a page asks): VR, not passthrough AR, which the library would
  // offer first wherever AR is supported. Seiza's worlds have their own sky.
  offerSession: "immersive-vr",
  // How sharp, chosen once per session from how the last one ran and the
  // graphics setting (xr/xrScale.ts): a headset can't change it mid-session.
  frameBufferScaling: () => sessionScale(storedScale(), getGraphicsChoice()),
  ...(xrEmulateGaze ? { emulate: { type: "metaQuest3" as const, stereoEnabled: true, syntheticEnvironment: false } } : {}),
});
if (xrEmulateGaze) {
  xrStore.subscribe((state) => {
    const device = state.emulator;
    if (!device) return;
    for (const input of [...Object.values(device.controllers), ...Object.values(device.hands)]) if (input) input.connected = false;
    // So a test can turn the emulated head (look down, look around).
    (window as unknown as { __seizaXrDevice?: unknown }).__seizaXrDevice = device;
  });
}
/** Whether a headset session is running, for DOM outside the canvas. */
function useXrSessionActive(): boolean {
  return useSyncExternalStore(
    (listener) => xrStore.subscribe(listener),
    () => xrStore.getState().session != null
  );
}
/** Development only: `?at=x,y,z,yaw` starts you somewhere else than the
 *  world's spawn point, for checking a spot (or screenshotting it) without
 *  walking there. Ignored in a production build. */
const DEV_SPAWN = (() => {
  if (!import.meta.env.DEV || typeof location === "undefined") return null;
  const parts = new URLSearchParams(location.search).get("at")?.split(",").map(Number);
  if (!parts || parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return { point: [parts[0], parts[1], parts[2]] as [number, number, number], yaw: parts[3] ?? 0 };
})();

/** A position that never changes, for an animator that shouldn't walk. */
const STILL: [number, number, number] = [0, 0, 0];
const OBJECT_COLORS = ["#c94f4f", "#4f8fc9", "#4fc97e", "#c9a94f", "#9a4fc9"];
/** The designer presets' names in Japanese, for the headset menu. */
const DESIGN_PRESET_JA: Record<string, string> = { businessman: "ビジネスマン", businesswoman: "ビジネスウーマン", casual: "カジュアル", student: "学生", creative: "クリエイティブ" };
// Boards and screens get the app's accent rather than a random colour.
const ACCENT_OBJECT_COLOR = "#e8c37a";
// How far a "share my screen" from the toolbar will reach for a display.
const SHARE_REACH = 30;
/** How far from the target a teleport or gather lands (metres). */
const GATHER_RADIUS = 1.1;
// Custom clips don't declare a duration up front. AvatarAnimator reports
// the real end; this only bounds how long a stuck gesture can stay "active".
const GESTURE_FALLBACK_SECONDS = 10;
/** Someone holding a pose this close to a seat is in it, so it's taken:
 *  a seat puts its sitter exactly on its spot, and no two seats are this
 *  close together. */
const SEAT_TAKEN_RADIUS = 0.3;
/** How many people the headset menu's admin section lists: the nearest. */
const XR_ADMIN_PEOPLE = 5;
/** How long a first "Remove" press in the headset menu waits for the second. */
const XR_REMOVE_CONFIRM_MS = 4000;
/** How often to recheck who's near enough to ask for a together gesture. */
const NEARBY_CHECK_MS = 300;

/** Number-key slots for the gesture menu: 1–9, then 0 for the tenth. */
function gestureKeyIndex(code: string): number | null {
  if (!/^Digit[0-9]$/.test(code)) return null;
  const digit = Number(code.slice(5));
  return digit === 0 ? 9 : digit - 1;
}

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement ||
  (target instanceof HTMLElement && target.isContentEditable);

/** A world's station names, Japanese and English, as the line (and every
 *  board on it) has them; a world not on the line, its own title's. */
function stationNames(world: WorldConfig): { en: string; ja: string } {
  const stop = SEIKANSEN.worlds.find((w) => w.id === stopId(world.id));
  const en = stop?.label ?? world.displayName.split(" — ")[0];
  return { en, ja: stop?.labelJa ?? (world.displayNameJa ?? world.displayName).split(" — ")[0] };
}

export default function App() {
  // Everything in the HUD redraws in the visitor's language (src/i18n/).
  useLang();
  const xrSessionActive = useXrSessionActive();
  const [world, setWorld] = useState<WorldConfig | null>(null);
  const [worldError, setWorldError] = useState<Error | null>(null);
  // Off the train from another world (worlds/handoff.ts): with a designer
  // avatar, straight onto this world's train (its loading screen); with
  // only a name, the join screen with it filled in.
  const [traveller] = useState(() => (typeof window === "undefined" ? null : takeTraveller()));
  const [joined, setJoined] = useState<JoinedIdentity | null>(() => {
    // Development's overhead map capture (admin/Overhead.tsx) goes straight in.
    if (OVERHEAD) return { displayName: "Map", choice: { kind: "designer", spec: DEFAULT_AVATAR_SPEC }, url: encodeAvatarSpec(DEFAULT_AVATAR_SPEC), localUrl: null, remember: false };
    const spec = traveller?.avatar ? decodeAvatarSpec(traveller.avatar) : null;
    return traveller && spec ? { displayName: traveller.name, choice: { kind: "designer", spec }, url: traveller.avatar!, localUrl: null, remember: false } : null;
  });
  // Arriving that way skips the join screen's button, which is what lets a
  // page play sound: the first tap or key does it instead.
  useEffect(() => {
    if (!traveller?.avatar) return;
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [traveller]);
  // Arriving: through a portal (src/loading/Arrival.tsx) until the world is
  // ready to be seen (WarmUp), then gone.
  const [worldShown, setWorldShown] = useState(false);
  // For what draws the world on its own (a mirror's still): not while it's hidden.
  useEffect(() => setWorldShowing(worldShown), [worldShown]);
  // Low graphics (older phones, scene/graphics.ts): a pixel per pixel, no sun shadows.
  const graphics = useGraphicsLevel();
  const [arrived, setArrived] = useState(false);
  // In a headset's own browser, arriving asks: into VR, or the screen first.
  const headsetVr = useHeadsetVr();
  const [localVrm, setLocalVrm] = useState<VRM | null>(null);
  const [localGesture, setLocalGesture] = useState<{ gesture: GestureDefinition; seq: number } | null>(null);
  const localGestureRef = useRef<{ gesture: GestureDefinition; seq: number } | null>(null);
  localGestureRef.current = localGesture;
  const [seat, setSeat] = useState<Seat | null>(null);
  // A held full-body pose: sitting when on a seat, kneeling for seiza.
  const [posture, setPostureState] = useState<GestureDefinition | null>(null);
  // These mirror the state for the frame loop and callbacks, which must not
  // send a stand-up message on every frame a movement key is held.
  const seatRef = useRef<Seat | null>(null);
  const postureRef = useRef<GestureDefinition | null>(null);
  // A together gesture's two-shot: while one plays, the camera steps out
  // to the side to frame both people, then back (see PlayerRig's
  // showcaseRef). `since` is when it began, so the gesture that's about
  // to start isn't mistaken for one that already ended.
  const [showcase, setShowcase] = useState<{ a: [number, number]; b: [number, number]; since: number } | null>(null);
  const showcaseRef = useRef<{ a: [number, number]; b: [number, number] } | null>(null);
  showcaseRef.current = showcase;
  const [editMode, setEditMode] = useState(false);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  // Touch devices start in third person: seeing your own avatar makes the
  // D-pad's directions obvious. Desktop starts in first person. Both look
  // around by dragging; neither uses pointer lock.
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches ? "third" : "first"
  );
  const [chatOpen, setChatOpen] = useState(false);
  const [transformMode, setTransformMode] = useState<TransformMode>("translate");
  // Read by the key handler, which is bound once and must not be rebound
  // every time Edit Mode flips.
  const editModeRef = useRef(false);
  editModeRef.current = editMode;
  // Same reason as editModeRef: the key handler is bound once.
  const crouchGestureRef = useRef<GestureDefinition | null>(null);
  const [xrError, setXrError] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  // One panel open at a time across the whole HUD (see exclusiveMenu.ts).
  useExclusiveMenu("chat", chatOpen, () => setChatOpen(false));
  // The line's departures board, opened from the roster (Departures.tsx).
  const [departuresOpen, setDeparturesOpen] = useState(false);
  useExclusiveMenu("avatar", avatarMenuOpen, () => setAvatarMenuOpen(false));
  // Edit mode's panel counts too, but opening another panel only tucks it
  // away: edit mode itself ends only by its own close button (or Done).
  // Minimised, the world is all yours to walk and edit in, which on a
  // small phone the panel otherwise covers.
  const [editPanelOpen, setEditPanelOpen] = useState(true);
  useExclusiveMenu("edit", editMode && editPanelOpen, () => setEditPanelOpen(false));
  const [avatarMessage, setAvatarMessage] = useState<string | null>(null);
  /** Id of the screen object currently blown up to fill the viewport. */
  const [zoomedScreenId, setZoomedScreenId] = useState<string | null>(null);
  // A placed picture opened large (ImageViewer), by object id.
  const [openImageId, setOpenImageId] = useState<string | null>(null);
  /** A free screen that was clicked and is waiting for the player to
   *  choose what to put on it. */
  const [pendingPresentId, setPendingPresentId] = useState<string | null>(null);
  const moveTargetRef = useRef<THREE.Vector3 | null>(null);
  const movePathRef = useRef<THREE.Vector3[] | null>(null);
  // Environment geometry the navmesh is generated from — Scene's own
  // group, so avatars and edit gizmos elsewhere in the graph aren't
  // baked into the walkable surface.
  const navSourceRef = useRef<THREE.Group | null>(null);
  // A world made of its own model brings a navmesh baked from it, which is
  // also its ground for walking (src/nav/navGround.ts).
  const navMesh = useNavMesh(navSourceRef, world?.environment === "model" ? world.navMeshUrl ?? null : null);
  const touchInputRef = useRef<TouchMoveInput>(createTouchMoveInput());
  const showTouchControls = useWantsTouchControls();
  const hasHoverPointer = useMediaQuery("(hover: hover)");
  // Shown once on a first visit; "?" or the help button reopens it.
  const [guideOpen, setGuideOpen] = useState(() => !hasSeenControlsGuide());
  const gestureSeqRef = useRef(0);
  const gestureTimerRef = useRef<number | null>(null);

  useEffect(() => {
    loadWorldConfig()
      .then((loaded) => {
        // Before the scene is built: its materials follow the theme.
        setWorldTheme(loaded.theme);
        setWorld(loaded);
      })
      .catch(setWorldError);
  }, []);

  const gestures = useMemo(
    () => (world ? buildGestureRegistry({ enabledGestures: world.enabledGestures, customGestures: world.customGestures }) : []),
    [world]
  );
  // The menu and number keys only offer gestures a player triggers
  // directly; `sit` is hidden because chairs trigger it.
  const menuGestures = useMemo(() => gestures.filter((g) => !g.hidden), [gestures]);
  const sitGesture = useMemo(() => findGesture(gestures, SIT_GESTURE_NAME), [gestures]);
  const lieGesture = useMemo(() => findGesture(gestures, LIE_GESTURE_NAME), [gestures]);
  // The kneeling pose the app is named for, offered as its own button on
  // touch (requestGesture already toggles it, so one handler does both).
  /** The model guide's answers being waited for, by question id. */
  const guideAnswersRef = useRef(new Map<string, (answer: { text: string; ok: boolean }) => void>());
  const seizaHereRef = useRef<(position: [number, number, number], face: [number, number]) => void>(() => {});
  const seizaGesture = useMemo(() => findGesture(gestures, SEIZA_GESTURE_NAME), [gestures]);
  // An admin's "seiza everyone here": to your place in the circle, facing
  // the middle, kneeling (off any seat first).
  seizaHereRef.current = (position, face) => {
    requestWarp(new THREE.Vector3(position[0], position[1], position[2]));
    faceYawRef.current = Math.atan2(position[0] - face[0], position[2] - face[1]);
    if (!seizaGesture) return;
    seatRef.current = null;
    setSeat(null);
    applyPosture(seizaGesture);
  };
  const crouchGesture = useMemo(() => findGesture(gestures, CROUCH_GESTURE_NAME), [gestures]);
  // Crouch is an ordinary held gesture, so the existing machinery already
  // plays it, holds it, releases it and syncs it. All that is left is to
  // notice it is active and slow the walk down.
  const crouching = localGesture?.gesture.name === CROUCH_GESTURE_NAME;
  crouchGestureRef.current = crouchGesture;

  useEffect(() => () => {
    if (gestureTimerRef.current !== null) window.clearTimeout(gestureTimerRef.current);
  }, []);

  // A blob: URL for your own uploaded avatar lives as long as it's in use.
  const localAvatarUrl = joined?.localUrl ?? null;
  useEffect(() => {
    if (!localAvatarUrl) return;
    return () => URL.revokeObjectURL(localAvatarUrl);
  }, [localAvatarUrl]);

  const voiceSignalHandlerRef = useRef<(from: string, data: unknown) => void>(() => {});
  // Forward-reference: the callback passed into useRoomSocket has to
  // exist before `media` does (useRealtimeMedia needs selfId/players,
  // which only exist *after* useRoomSocket returns) — same trick
  // voiceSignalHandlerRef above already uses.
  const forceMuteHandlerRef = useRef<(muted: boolean) => void>(() => {});
  // Set by an admin's "teleport to this person" / "gather everyone
  // here" — see PlayerRig's warpTargetRef doc comment.
  const warpTargetRef = useRef<THREE.Vector3 | null>(null);
  const positionRef = useRef<[number, number, number]>([0, 0, 0]);
  const rotationRef = useRef(0);
  /**
   * Teleport/gather: hand the point to PlayerRig, and also move the
   * networked position right away. PlayerRig applies the warp inside the
   * render loop, which browsers pause in background tabs and minimised
   * windows; without this, a gathered player in such a tab didn't move for
   * anyone else until they switched back to it, so gathering looked broken.
   */
  const requestWarp = (target: THREE.Vector3) => {
    warpTargetRef.current = target;
    positionRef.current = [target.x, target.y, target.z];
  };
  // For a world's own code (WorldExtension): stable, so its effects don't rerun.
  const warpTo = useCallback((p: [number, number, number]) => {
    warpTargetRef.current = new THREE.Vector3(p[0], p[1], p[2]);
    positionRef.current = [p[0], p[1], p[2]];
  }, []);
  const getSelfPosition = useCallback(() => positionRef.current, []);
  // The built-in scenery's way to move you (the beach's pier: selfWarp.ts).
  useEffect(() => {
    registerSelfWarp(warpTo);
    return () => registerSelfWarp(null);
  }, [warpTo]);
  // On the join screen, the arrival train's thread starts loading, so it's
  // ready (and can show your avatar sooner) when you board.
  useEffect(() => {
    if (!joined) prewarmArrival();
  }, [joined]);
  const faceYawRef = useRef<number | null>(null);
  // Avatars face -Z at yaw 0 (facingVector in layout.ts).
  const faceToward = useCallback((x: number, z: number) => {
    const [px, , pz] = positionRef.current;
    if (Math.hypot(x - px, z - pz) > 1e-3) faceYawRef.current = Math.atan2(-(x - px), -(z - pz));
  }, []);
  // Read by the gather handler, which is created before selfId exists.
  const selfIdRef = useRef<string | null>(null);
  const roomId = world && joined ? world.id : "";
  // Set while an idle background tab has stepped out of the room (see the
  // away effect below); the socket closes and rejoins when it flips back.
  const [away, setAway] = useState(false);
  const {
    selfId,
    players,
    objects,
    messages,
    send,
    addObject,
    moveObject,
    removeObject,
    holdObject,
    dropObject,
    sendChat,
    setPosture: sendPosture,
    setCalm,
    setHeatCalm,
    setObjectText,
    setObjectLink,
    setObjectModel,
    scaleObject,
    presentOnObject,
    setMedia,
    connected,
    connectionState,
    editorPasswordRequired,
    isEditor,
    editorAuthPending,
    editorAuthFailed,
    authEditor,
    adminKeyRequired,
    isAdmin,
    adminAuthPending,
    adminAuthFailed,
    authAdmin,
    wasKicked,
    adminKick,
    adminSetMute,
    adminGatherAll,
    adminBring,
    adminSeizaAll,
    guideAsk,
    roomPasswordSet,
    passwordRequired,
    joinWithPassword,
    adminSetRoomPassword,
    roomFull,
    environmentUrl,
    setEnvironment,
    skyboxUrl,
    setSkybox,
    roomSky,
    setRoomSky,
    worldState,
    setWorldState,
    lights,
    setLight,
  } = useRoomSocket(
    roomId,
    joined?.displayName ?? "",
    joined?.url ?? "",
    useCallback((from: string, data: unknown) => voiceSignalHandlerRef.current(from, data), []),
    useMemo(
      () => ({
        onForceMute: (muted: boolean) => forceMuteHandlerRef.current(muted),
        onSeizaRequest: (position: [number, number, number], face: [number, number]) => seizaHereRef.current(position, face),
        onGuideAnswer: (id: string, text: string, ok: boolean) => {
          const resolve = guideAnswersRef.current.get(id);
          guideAnswersRef.current.delete(id);
          resolve?.({ text, ok });
        },
        onGatherRequest: (position: [number, number, number]) => {
          // Everyone lands on their own spot in a ring around the admin
          // (picked from their connection id, so it's stable and spread
          // out) instead of all on one point inside the admin's avatar.
          const id = selfIdRef.current ?? "";
          let hash = 0;
          for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
          const angle = ((hash % 360) / 360) * Math.PI * 2;
          requestWarp(new THREE.Vector3(
            position[0] + Math.sin(angle) * GATHER_RADIUS,
            position[1],
            position[2] + Math.cos(angle) * GATHER_RADIUS
          ));
        },
      }),
      []
    ),
    away
  );  // An admin in a world with a model guide (Seizorai's sandbox) may switch its answers to the
  // model, in the chat; the room checks again that they're an admin (worker/guideModel.ts).
  useEffect(() => {
    if (!isAdmin || !world?.llmGuide) {
      setModelAsk(null);
      return;
    }
    const waiting = guideAnswersRef.current;
    setModelAsk(
      (question, notes, lang) =>
        new Promise((resolve) => {
          const id = Math.random().toString(36).slice(2, 12);
          waiting.set(id, resolve);
          guideAsk(id, question, notes, lang);
          window.setTimeout(() => {
            if (waiting.delete(id)) resolve({ text: "", ok: false });
          }, 20_000);
        })
    );
    return () => setModelAsk(null);
  }, [isAdmin, world?.llmGuide, guideAsk]);

  // Placed tables are solid: people walk round them, on their own floor.
  // Only tables, which are the furniture meant to stand in the way; a
  // placed box or model of any size could wall someone in.
  // A placed mirror too, thin as it is, so nobody walks through the glass.
  useEffect(() => {
    const solid = Object.values(objects).filter((o) => o.kind === "table" || o.kind === "mirror");
    setPlacedObstacles(
      solid.map((o) => ({
        x: o.position[0],
        z: o.position[2],
        halfX: (o.kind === "mirror" ? MIRROR.width / 2 + 0.06 : TABLE.width / 2) * (o.scale ?? 1),
        halfZ: (o.kind === "mirror" ? 0.12 : TABLE.depth / 2) * (o.scale ?? 1),
        rotationY: o.rotationY,
        floorY: o.position[1],
      }))
    );
  }, [objects]);
  useEffect(() => () => setPlacedObstacles([]), []);
  // Fittings that read the switches every frame (text boards, world code).
  Object.assign(roomLights, lights);
  selfIdRef.current = selfId;

  // A world built with its own code (Seisugbo, the Moon, Seishore…) is
  // built as it is: a model uploaded as a room's "environment" is for the
  // plain Seiza deployment, and laid over a built world it was a stray
  // model through the floor with its own floors and collision (in a
  // headset, Seisugbo threw people onto it). Ignored there, and not offered.
  const environmentAllowed = !!world && !hasWorldModule(world.id);
  const roomEnvironment = environmentAllowed ? environmentUrl : null;

  // Rebuild the walkable surface whenever the environment changes — on
  // first load, and on every editor environment swap. Debounced inside
  // the hook, since a swapped glTF is still streaming when this fires.
  useEffect(() => {
    if (!joined) return;
    navMesh.rebuild();
  }, [joined, roomEnvironment, navMesh]);

  const sendSignal = useCallback((to: string, data: unknown) => send({ type: "voiceSignal", to, data }), [send]);
  // Room modes (src/addons/): their events go out on the room socket.
  useEffect(() => {
    connectAddonBus(connected ? (mode, data) => send({ type: "addon", mode, data }) : null);
    connectFx(connected ? (kind, data) => send({ type: "fx", kind, data }) : null);
    connectDrinks(connected ? (item) => send({ type: "drink", item }) : null);
    // A world's own things done, for the room's research counts, only where it keeps them.
    connectTrack(connected && worldState["stats.on"] === true ? (key, label, core) => send({ type: "track", key, ...(label ? { label } : {}), ...(core ? { core: true } : {}) }) : null);
    return () => {
      connectAddonBus(null);
      connectFx(null);
      connectDrinks(null);
      connectTrack(null);
    };
  }, [connected, send, worldState]);
  useEffect(() => {
    setAddonAvatar(LOCAL_AVATAR, localVrm);
    return () => setAddonAvatar(LOCAL_AVATAR, null);
  }, [localVrm]);
  // Who is on a world screen, as a stable set: the media mesh reaches them
  // (and they reach everyone) past its usual budget.
  const presenterKey = Object.values(objects)
    .map((object) => (object.kind === "screen" ? object.presenterId : null))
    .filter((id): id is string => !!id)
    .sort()
    .join(" ");
  const presenters = useMemo(() => new Set(presenterKey ? presenterKey.split(" ") : []), [presenterKey]);
  // And where their screens are: a shared tab's sound plays from there.
  const screenSpots = useMemo(() => {
    const spots = new Map<string, [number, number, number]>();
    for (const object of Object.values(objects)) {
      if (object.kind === "screen" && object.presenterId && (object.presenterSource ?? "screen") === "screen") spots.set(object.presenterId, object.position);
    }
    return spots;
  }, [objects]);
  const media = useRealtimeMedia({ selfId, players, sendSignal, presenters, screenSpots });
  // The relay also carries a world's own private messages (WorldExtension).
  voiceSignalHandlerRef.current = (from, data) => {
    const world = unwrapWorldMessage(data);
    if (world) deliverWorldMessage(from, world.data);
    else media.handleSignal(from, data);
  };
  const sendWorldMessage = useCallback((to: string, data: unknown) => sendSignal(to, wrapWorldMessage(data)), [sendSignal]);
  const filter = usePlayerFilter();
  // Chat from someone this viewer blocked doesn't show (playerFilter.ts).
  const shownMessages = useMemo(
    () => (filter.blocked.size ? messages.filter((m) => !filter.blocked.has(m.senderId)) : messages),
    [messages, filter]
  );
  // Muted for you while your headset was off (the away effect below): an
  // admin's mute in the meantime is theirs to lift, not the headset's.
  const headsetMutedRef = useRef(false);
  forceMuteHandlerRef.current = (muted: boolean) => {
    headsetMutedRef.current = false;
    media.forceMute(muted);
  };
  const mediaRef = useRef(media);
  mediaRef.current = media;

  // Tell the room which of our streams is which, so receivers can put each
  // one where it belongs (spatial audio, the panel beside us, a screen).
  useEffect(() => {
    if (!connected) return;
    setMedia(media.localMedia);
  }, [connected, media.localMedia, setMedia]);

  const lookYawRef = useRef(0);
  const lookPitchRef = useRef(0);
  // What the local avatar's animation is doing, for body tracking to
  // step aside from (see TrackedBody).
  const localLayerWeightsRef = useRef<AnimatorLayerWeights>({ gesture: 0, posture: 0 });

  // media.updateSpatial is recreated whenever `players` changes (i.e.
  // often) — read it through a ref inside the interval below rather than
  // as an effect dependency, so the interval doesn't need to be torn
  // down and rebuilt on every remote-player update.
  const updateSpatialRef = useRef(media.updateSpatial);
  updateSpatialRef.current = media.updateSpatial;

  useEffect(() => {
    if (!connected) return;
    // Starts empty on every (re)connect, so the first tick always sends
    // and a rejoining player never sits at the room's origin.
    let last: SentState | null = null;
    const interval = window.setInterval(() => {
      const position = positionRef.current;
      const rotationY = rotationRef.current;
      const headPitch = lookPitchRef.current;
      const now = Date.now();
      if (shouldSendState(last, { position, rotationY, headPitch }, now, document.hidden)) {
        send({ type: "state", position, rotationY, headPitch });
        last = { position: [position[0], position[1], position[2]], rotationY, headPitch, at: now, moved: hasMoved(last, position) };
      }
      updateSpatialRef.current(position);
    }, NETWORK_TICK_MS);
    return () => window.clearInterval(interval);
  }, [connected, send]);

  // ---- stepping out when idle in the background ----------------------
  // A tab left open and forgotten kept a seat in the room, and its
  // heartbeat, indefinitely. After an hour hidden and untouched, with
  // nothing being sent (listening alone doesn't count as sending, so a
  // muted listener steps out too), it leaves the room; the first key,
  // click, or return to the tab rejoins. Voice keeps playing in a hidden
  // tab right up to that point, since listening from another tab is real
  // use.
  const lastInputAtRef = useRef(Date.now());
  const hiddenSinceRef = useRef<number | null>(typeof document !== "undefined" && document.hidden ? Date.now() : null);
  const sendingMediaRef = useRef(false);
  sendingMediaRef.current = (media.micEnabled && !media.muted) || media.cameraOn || media.screenOn;
  useEffect(() => {
    const wake = () => {
      lastInputAtRef.current = Date.now();
      setAway(false);
    };
    const onVisibility = () => {
      if (document.hidden) {
        hiddenSinceRef.current = Date.now();
      } else {
        hiddenSinceRef.current = null;
        wake();
      }
    };
    const inputs = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    for (const type of inputs) window.addEventListener(type, wake, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    // In a headset the page stays "visible" even with the headset off: the
    // session says so instead (hidden, or blurred behind the system menu).
    // Off counts as hidden, so an hour with the headset on the desk steps
    // you out as an hour in another tab would; back on, you're back.
    //
    // And off, your mic goes quiet: a headset on the desk would otherwise
    // send the room whatever is near it (a TV, a call, family), and an open
    // mic counts as being here, so it would never step out. Back on, the
    // mic comes back as it was. Sound keeps playing: people listen with the
    // headset pushed up, and its speakers are in the strap.
    let xrSession: XRSession | null = null;
    const onXrVisibility = () => {
      if (!xrSession) return;
      const media = mediaRef.current;
      if (xrSession.visibilityState === "hidden") {
        hiddenSinceRef.current ??= Date.now();
        if (media.micEnabled && !media.muted) {
          headsetMutedRef.current = true;
          media.forceMute(true);
        }
      } else {
        if (headsetMutedRef.current) {
          headsetMutedRef.current = false;
          if (media.muted) {
            media.forceMute(false);
            sayInHeadset({ title: L("Mic back on", "マイクをオンに戻しました"), sub: L("It was off while the headset was off.", "ヘッドセットを外している間はオフでした。"), seconds: 3 });
          }
        }
        if (!document.hidden) {
          hiddenSinceRef.current = null;
          wake();
        }
      }
    };
    const unsubscribeXr = xrStore.subscribe((state) => {
      if (state.session === xrSession) return;
      xrSession?.removeEventListener("visibilitychange", onXrVisibility);
      xrSession = state.session ?? null;
      xrSession?.addEventListener("visibilitychange", onXrVisibility);
      // A session ending with the headset off isn't "still hidden". The mic
      // it muted stays muted (whoever is back at the page sees it, and turns
      // it on when they're ready), with a word on why.
      if (!xrSession && !document.hidden) hiddenSinceRef.current = null;
      if (!xrSession && headsetMutedRef.current) {
        headsetMutedRef.current = false;
        setNotice(L("Your mic was muted when the headset came off. Unmute it when you're ready.", "ヘッドセットを外したときにマイクをミュートしました。準備ができたらミュートを解除してください。"));
      }
    });
    // Background timers are throttled to about once a minute anyway.
    const check = window.setInterval(() => {
      const step = shouldStepAway({
        hiddenSince: hiddenSinceRef.current,
        lastInputAt: lastInputAtRef.current,
        sendingMedia: sendingMediaRef.current,
        now: Date.now(),
      });
      if (step) setAway(true);
    }, 60_000);
    return () => {
      for (const type of inputs) window.removeEventListener(type, wake);
      document.removeEventListener("visibilitychange", onVisibility);
      unsubscribeXr();
      xrSession?.removeEventListener("visibilitychange", onXrVisibility);
      window.clearInterval(check);
    };
  }, []);
  const wasAwayRef = useRef(false);
  useEffect(() => {
    if (wasAwayRef.current && !away) {
      setNotice(L("You were away for over an hour, so Seiza stepped you out of the room to save bandwidth. You're back in now.", "1時間以上離れていたため、通信量を節約するために部屋から一時退出していました。いま戻りました。"));
    }
    wasAwayRef.current = away;
  }, [away]);

  const endGesture = useCallback(() => {
    if (gestureTimerRef.current !== null) window.clearTimeout(gestureTimerRef.current);
    gestureTimerRef.current = null;
    // Clear it locally too. Only the server was told before, so your own
    // avatar kept the finished gesture as "current", and with it that
    // gesture's facial expression, until the next gesture replaced it.
    setLocalGesture(null);
    send({ type: "gesture", gesture: null });
  }, [send]);

  const applyPosture = useCallback(
    (next: GestureDefinition | null) => {
      postureRef.current = next;
      setPostureState(next);
      sendPosture(next?.name ?? null);
    },
    [sendPosture]
  );

  const playersRef = useRef(players);
  playersRef.current = players;
  const sitDown = useCallback(
    (target: Seat) => {
      // One to a seat: someone sitting or lying there already is right on
      // its spot, since that's where a seat puts you.
      const [sx, , sz] = target.position;
      const taken = Object.values(playersRef.current).some(
        (player) =>
          player.id !== selfIdRef.current &&
          player.posture !== null &&
          Math.hypot(player.position[0] - sx, player.position[2] - sz) < SEAT_TAKEN_RADIUS
      );
      if (taken) {
        setNotice(L(`Someone's already in the ${target.label.toLowerCase()}.`, "そこにはもう誰かがいます。"));
        return;
      }
      seatRef.current = target;
      setSeat(target);
      trophyEvent("sit", { id: target.id });
      const lying = target.pose === "lie" && lieGesture;
      applyPosture(lying ? lieGesture : sitGesture);
      // Lying, the view starts straight up the body (see PlayerRig).
      if (lying) faceYawRef.current = target.rotationY;
      moveTargetRef.current = null;
      movePathRef.current = null;
    },
    [applyPosture, lieGesture, sitGesture]
  );

  // Sitting from a click: within reach. A chair across a room, yes; a
  // chairlift's chair passing tens of metres off, no (you board it at the
  // station). Seated for you otherwise (a ride's back seat), anywhere.
  const sitFromClick = useCallback(
    (target: Seat) => {
      const [x, , z] = positionRef.current;
      const away = Math.hypot(target.position[0] - x, target.position[2] - z);
      if (away > (target.moving ? MOVING_SEAT_REACH : SEAT_REACH)) {
        setNotice(target.moving ? L("Get on it where it stops: walk up to it first.", "乗り場で乗ってください。まず近くまで歩いて。") : L("Walk a little closer to sit there.", "もう少し近づくと座れます。"));
        return;
      }
      sitDown(target);
    },
    [sitDown]
  );

  // A room mode's seat (a ride's back seat) sits and stands through these.
  useEffect(() => {
    addonSeats.sit = sitDown;
    return () => {
      addonSeats.sit = () => {};
    };
  }, [sitDown]);

  /** Leaves a seat, or drops a held pose like seiza. */
  const standUp = useCallback(() => {
    if (!seatRef.current && !postureRef.current) return;
    seatRef.current = null;
    setSeat(null);
    applyPosture(null);
  }, [applyPosture]);

  const requestGesture = useCallback(
    (name: string) => {
      const gesture = findGesture(gestures, name);
      if (!gesture) return;
      trophyEvent("gesture", { id: gesture.name });
      // A held full-body pose (seiza) is a posture, and its key toggles it:
      // press once to kneel, again to stand. Moving stands up too.
      if (gesture.hold && gesture.fullBody) {
        if (postureRef.current?.name === gesture.name) standUp();
        else {
          seatRef.current = null;
          setSeat(null);
          applyPosture(gesture);
        }
        return;
      }
      // Re-triggering a gesture that's already being held would restart the
      // clip on every key repeat, which is exactly the spam a held pose is
      // meant to avoid.
      if (gesture.hold && localGestureRef.current?.gesture.name === name) return;
      gestureSeqRef.current += 1;
      // The definition stays set after a one-shot clip ends; AvatarAnimator
      // plays only when `seq` changes, so there's nothing to reset.
      setLocalGesture({ gesture, seq: gestureSeqRef.current });
      send({ type: "gesture", gesture: name });
      if (gestureTimerRef.current !== null) window.clearTimeout(gestureTimerRef.current);
      gestureTimerRef.current = null;
      // A held pose ends when the player lets go, so it gets no timer.
      if (!gesture.hold) {
        gestureTimerRef.current = window.setTimeout(endGesture, ((gesture.duration ?? GESTURE_FALLBACK_SECONDS) + 1) * 1000);
      }
    },
    [gestures, send, endGesture, applyPosture, standUp]
  );

  /** Lets go of a held pose. With no name, releases whatever is held. */
  const releaseGesture = useCallback(
    (name?: string) => {
      const current = localGestureRef.current;
      if (!current?.gesture.hold) return;
      if (name && current.gesture.name !== name) return;
      setLocalGesture(null);
      send({ type: "gesture", gesture: null });
    },
    [send]
  );

  // Keyboard: C toggles the avatar menu, Escape closes it, and 1–9 plus 0
  // play gestures. A hold gesture (raise hand) lasts as long as the key is
  // down, so these listen for keyup too.
  useEffect(() => {
    const heldKeys = new Set<string>();
    const gestureFor = (code: string) => {
      const index = gestureKeyIndex(code);
      return index === null ? null : (menuGestures[index] ?? null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // Modifier check: otherwise Ctrl+C (copy) would toggle the menu.
      if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
      if (event.code === "KeyC") {
        setAvatarMenuOpen((open) => !open);
        return;
      }
      if (event.code === "Escape") {
        setAvatarMenuOpen(false);
        return;
      }
      if (event.code === "KeyV") {
        setViewMode((mode) => (mode === "first" ? "third" : "first"));
        return;
      }
      if (event.key === "?") {
        setGuideOpen((open) => !open);
        return;
      }
      if (event.code === "KeyY" && !event.repeat) {
        openTrophies(!trophies.get().open);
        return;
      }
      // Crouch, held rather than toggled. Z and not Ctrl: crouch-walking
      // means holding the key while pressing W, and Ctrl+W closes the tab
      // in every Chromium browser — a shortcut a page cannot intercept.
      // Shift is already run, and Minecraft's own Shift-to-sneak is
      // therefore taken; C and V are the avatar menu and the view toggle.
      // (Not while swimming: there Z dives, beach/dive.ts.)
      if (joined && crouchGestureRef.current && event.code === "KeyZ" && !diveInput.allowed) {
        if (!event.repeat && !heldKeys.has(event.code)) {
          heldKeys.add(event.code);
          requestGesture(crouchGestureRef.current.name);
        }
        return;
      }
      // Gizmo mode, the way every 3D editor does it. Only while editing,
      // so G and R stay free for gestures the rest of the time — which
      // is also why these are checked before the gesture lookup below.
      if (editModeRef.current) {
        if (event.code === "KeyG") {
          setTransformMode("translate");
          return;
        }
        if (event.code === "KeyR") {
          setTransformMode("rotate");
          return;
        }
        // Shift+S, since S alone walks backward.
        if (event.code === "KeyS" && event.shiftKey) {
          setTransformMode("scale");
          return;
        }
      }
      if (!joined) return;
      const gesture = gestureFor(event.code);
      if (!gesture || event.repeat || heldKeys.has(event.code)) return;
      heldKeys.add(event.code);
      requestGesture(gesture.name);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "KeyZ" && heldKeys.delete(event.code)) {
        if (crouchGestureRef.current) releaseGesture(crouchGestureRef.current.name);
        return;
      }
      if (!heldKeys.delete(event.code)) return;
      const gesture = gestureFor(event.code);
      if (gesture?.hold) releaseGesture(gesture.name);
    };
    // Switching tabs mid-press never delivers the keyup, which would
    // otherwise leave a hand raised forever.
    const onBlur = () => {
      heldKeys.clear();
      releaseGesture();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [menuGestures, requestGesture, releaseGesture, joined]);

  const handleSpawn = useCallback(
    /**
     * `url` is the asset this object is made of, if it needs one: the model
     * for a "model", the picture or clip for an "image"/"video". They're
     * carried in different fields on the wire (see WorldObject.src) but
     * there's only ever one of them per object, so callers pass one URL.
     */
    (kind: WorldObjectKind, url?: string, pitch = 0) => {
      const [px, py, pz] = positionRef.current;
      // In front of the camera, not the avatar: in third person those differ,
      // and you want the object where you're looking.
      const yaw = lookYawRef.current;
      const flat = Math.abs(pitch) > 0.6;
      const picture = kind === "image" || kind === "video";
      // Put each kind where it's actually used: a note on a desk, a board at
      // eye level, a screen or a picture a little above that, a chair on the
      // floor (its own geometry is measured up from its base).
      const furniture = kind === "chair" || kind === "bed" || kind === "table" || kind === "mirror" || kind === "ball";
      const distance = flat ? 1.1 : kind === "chair" ? 1.4 : kind === "bed" || kind === "table" ? 2.2 : 2;
      const height =
        furniture
          ? 0
          : flat
            ? 0.78
            : kind === "screen"
              ? 1.9
              : picture
                ? 1.75
                : kind === "text"
                  ? 1.6
                  : // A sign spawns at waist height, which is under
                    // SIGN_POST_MAX_Y, so it arrives standing on a post.
                    // Raise it past that and the post drops away and it
                    // becomes a wall plaque.
                    kind === "sign"
                    ? 1.1
                    : 1;
      const spawnPosition: [number, number, number] = [
        px - Math.sin(yaw) * distance,
        py + height,
        pz - Math.cos(yaw) * distance,
      ];
      addObject({
        kind,
        modelUrl: kind === "model" ? url : undefined,
        src: picture ? url : undefined,
        color:
          isTextObjectKind(kind) || kind === "screen" || picture
            ? ACCENT_OBJECT_COLOR
            : OBJECT_COLORS[Math.floor(Math.random() * OBJECT_COLORS.length)],
        position: spawnPosition,
        // A placed object's face is its local +Z, so taking the placer's
        // yaw turns boards, screens, and pictures toward them, lays a note
        // the right way up to read, and turns a chair to sit in facing the
        // way they look. It was yaw + π, which showed everyone the back of
        // what they had just placed (and their writing on its far side).
        // A bed is the exception: turned round, foot toward the placer, so
        // the headboard doesn't hide the mattress.
        rotationY: kind === "bed" ? yaw + Math.PI : yaw,
        pitch,
        scale: 1,
        text: isTextObjectKind(kind) ? "" : undefined,
      });
    },
    [addObject]
  );

  // --- boards, notes and screens --------------------------------------------
  const [editingText, setEditingText] = useState<WorldObject | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The same words in view in a headset, where the toast can't be seen.
  useEffect(() => {
    if (notice) sayInHeadset({ title: notice, seconds: Math.min(10, 4 + notice.length / 40) });
  }, [notice]);
  // A world that keeps research counts (worker/stats.ts) says so, once a visit.
  const statsOn = worldState["stats.on"] === true;
  useEffect(() => {
    if (!statsOn) return;
    try {
      if (sessionStorage.getItem("seiza.statsNoticed")) return;
      sessionStorage.setItem("seiza.statsNoticed", "1");
    } catch {
      // No storage: say it anyway.
    }
    setNotice(L("This world keeps anonymous counts for research: how many visit and from which country, what they use, and where people gather. Never who you are, and nothing is recorded.", "この世界では研究のために匿名の集計をしています:訪問数と接続元の国、使われた機能、人が集まる場所。あなたが誰かは記録せず、録音・録画もしません。"));
  }, [statsOn]);

  // ---- seiza endurance (see avatar/seizaEndurance.ts) -------------------
  const seizaReactions = useSeizaReactions();
  // Heat reactions (src/avatar/heat.ts): your own switch, and your stage.
  // No heat off Earth (world.json `space`: Seiza Moon): its numbers follow
  // a daytime sky that a world in space doesn't have.
  const heatOn = world?.space !== true;
  const heatReactions = useHeatReactions() && heatOn;
  const localHeat = useHeatStage(LOCAL_HEAT);
  const seiza = useSeizaEndurance(posture?.name === SEIZA_GESTURE_NAME && seizaReactions);
  useEffect(() => {
    if (seiza.phase) trophyEvent(`seiza.${seiza.phase}`);
  }, [seiza.phase]);
  // Off also means others never see this avatar doze: tell the room, on
  // every (re)connection, since a new connection starts without the flag.
  useEffect(() => {
    if (selfId) setCalm(!seizaReactions);
  }, [selfId, seizaReactions, setCalm]);
  useEffect(() => {
    if (selfId) setHeatCalm(!heatReactions);
  }, [selfId, heatReactions, setHeatCalm]);
  const [seizaView, setSeizaViewState] = useState<SeizaTimerView>(loadSeizaTimerView);
  const setSeizaView = useCallback((view: SeizaTimerView) => {
    setSeizaViewState(view);
    saveSeizaTimerView(view);
  }, []);
  const [seizaBest, setSeizaBest] = useState(() => {
    try {
      return Number(localStorage.getItem("seiza-best-seconds")) || 0;
    } catch {
      return 0;
    }
  });
  const [numbLegs, setNumbLegs] = useState(false);
  const seizaStartRef = useRef<number | null>(null);
  useEffect(() => {
    if (seiza.startedAt != null) {
      seizaStartRef.current = seiza.startedAt;
      return;
    }
    const start = seizaStartRef.current;
    if (start == null) return;
    seizaStartRef.current = null;
    // Switched off mid-sit, not stood up: nothing to score.
    if (!seizaReactions) return;
    // Just stood up: score it, and make the legs pay for a long sit.
    const seconds = seizaSeconds(start);
    const record = seconds > seizaBest;
    if (record) {
      setSeizaBest(seconds);
      try {
        localStorage.setItem("seiza-best-seconds", String(Math.floor(seconds)));
      } catch {
        // Not remembered in a private window; the record still shows now.
      }
    }
    const time = formatSeizaTime(seconds);
    if (seconds >= NUMB_AFTER) {
      setNumbLegs(true);
      window.setTimeout(() => setNumbLegs(false), NUMB_DURATION * 1000);
      setNotice(L(`${time} in seiza, and your legs have fallen asleep. しびれた… ${record ? "New personal best." : ""}`, `正座 ${time}、足がしびれました… ${record ? "自己ベスト更新!" : ""}`).trim());
    } else if (record && seconds >= 60) {
      setNotice(L(`${time} in seiza. New personal best.`, `正座 ${time}。自己ベスト更新!`));
    }
    // seizaBest is read for the comparison only; re-running on it would
    // score the same sit twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seiza.startedAt]);
  // When this deployment has an admin key configured, it supersedes the
  // editor password for gating Edit Mode entirely (see ADMIN.md) — a
  // deployment either uses the plain shared editor password (the
  // original, still-default behavior below) or the admin key, not a mix
  // of both gating the same toggle.
  const canEditWorld =
    world?.editingEnabled !== false && (adminKeyRequired ? isAdmin : !editorPasswordRequired || isEditor);

  // Restructuring the room (canEditWorld) and taking part in it are two
  // different permissions, deliberately. Anyone who has joined may write
  // on a board that already exists and may present on a screen that's
  // free; only an editor/admin may place, move, or delete those objects
  // or swap the environment. The server enforces exactly this split —
  // see the comments on objectSetText and objectPresent in worker/room.ts
  // — and this constant exists so the UI stops pretending otherwise.
  const canParticipate = world?.editingEnabled !== false;

  // Feeds EditToolbar's single auth gate from whichever secret actually
  // governs it for this deployment — see authLabel's doc comment on
  // EditToolbarProps for why the gate itself doesn't change, only which
  // state/handler/copy it's wired to.
  const editGateProps = adminKeyRequired
    ? {
        editorPasswordRequired: true,
        isEditor: isAdmin,
        editorAuthPending: adminAuthPending,
        editorAuthFailed: adminAuthFailed,
        onAuthEditor: authAdmin,
        authLabel: "admin key",
      }
    : {
        editorPasswordRequired,
        isEditor,
        editorAuthPending,
        editorAuthFailed,
        onAuthEditor: authEditor,
        authLabel: "editor password",
      };

  // Admin moderation actions. Kick/mute are simple pass-throughs — the
  // server is the actual authority and re-checks admin status itself
  // (see types.ts) — but "teleport to this person" and "gather everyone
  // here" both end in the same local warp, so they share this helper.
  const teleportToPlayer = useCallback(
    (targetId: string) => {
      const target = players[targetId];
      if (!target) return;
      // Arrive a step in front of them, facing distance rather than inside
      // their avatar. Avatars face -Z at yaw 0 (see PlayerRig).
      const yaw = target.rotationY ?? 0;
      requestWarp(new THREE.Vector3(
        target.position[0] - Math.sin(yaw) * GATHER_RADIUS,
        target.position[1],
        target.position[2] - Math.cos(yaw) * GATHER_RADIUS
      ));
    },
    [players]
  );

  const screens = useMemo(() => Object.values(objects).filter((object) => object.kind === "screen"), [objects]);
  const myScreenId = useMemo(() => screens.find((screen) => screen.presenterId === selfId)?.id ?? null, [screens, selfId]);
  const myScreenIdRef = useRef<string | null>(null);
  myScreenIdRef.current = myScreenId;

  const handleEditText = useCallback(
    (object: WorldObject) => {
      // Writing on an existing board is participation, not editing — the
      // only thing that can withhold it is a world with editing switched
      // off wholesale in its config.
      if (!canParticipate) {
        setNotice(L("Writing on boards is turned off in this world.", "このワールドではボードへの書き込みはできません。"));
        return;
      }
      setEditingText(object);
    },
    [canParticipate]
  );

  const openImage = useCallback((object: WorldObject) => setOpenImageId(object.id), []);
  const closeImage = useCallback(() => setOpenImageId(null), []);

  const presentOn = useCallback(
    async (object: WorldObject, explicitSource?: PresentSource) => {
      const source: PresentSource = explicitSource ?? "screen";
      if (object.presenterId === selfId) {
        presentOnObject(object.id, false);
        // Only stop the capture that was feeding this screen. Stopping
        // the screen share when the surface was showing a camera would
        // kill an unrelated share.
        if ((object.presenterSource ?? "screen") === "screen") media.stopScreen();
        return;
      }
      if (object.presenterId) {
        // Someone else has this screen. Clicking it used to be a refusal;
        // showing them what's on it is the more useful answer, and it is
        // free — the stream is already arriving.
        setZoomedScreenId(object.id);
        return;
      }
      // A free screen can carry either stream, and clicking it cannot
      // know which was meant, so ask rather than assume. `source` is
      // only passed explicitly from the chooser below and from the media
      // panel's own two buttons; a bare click lands here and opens it.
      if (!explicitSource) {
        setPendingPresentId(object.id);
        return;
      }
      // Capture first, claim second: claiming and then having the picker
      // dismissed would lock a screen to a presenter with nothing to show.
      const started =
        source === "camera"
          ? media.cameraOn || (await media.startCamera())
          : media.screenOn || (await media.startScreen());
      if (!started) return;
      presentOnObject(object.id, true, source);
    },
    [media, presentOnObject, selfId]
  );

  /** "Share your screen" (or camera) from the toolbar picks the nearest
   *  free display. */
  const shareOnNearestScreen = useCallback((source: PresentSource = "screen"): string | null => {
    const free = screens.filter((screen) => !screen.presenterId || screen.presenterId === selfId);
    if (free.length === 0) return L("There's no screen in this world yet. Place one from Edit world, then click it.", "このワールドにはまだスクリーンがありません。ワールド編集で置いてから、クリックしてください。");
    const [px, py, pz] = positionRef.current;
    const nearest = free
      .map((screen) => ({
        screen,
        distance: Math.hypot(screen.position[0] - px, screen.position[1] - py, screen.position[2] - pz),
      }))
      .sort((a, b) => a.distance - b.distance)[0];
    if (nearest.distance > SHARE_REACH) return L("Walk closer to a screen, then click it to present.", "スクリーンに近づいてから、クリックして発表してください。");
    void presentOn(nearest.screen, source);
    return null;
  }, [presentOn, screens, selfId]);

  const stopSharing = useCallback(() => {
    const id = myScreenIdRef.current;
    if (id) presentOnObject(id, false);
    media.stopScreen();
  }, [media, presentOnObject]);

  // A share can also end on its own, from the browser's own "Stop sharing"
  // button. Give the screen back rather than leaving it claimed and blank.
  // Only when a screen share actually ends (on to off), and only a screen
  // showing it: run on anything else, this gave back a screen showing your
  // camera, or one you'd only just claimed.
  const screenOn = media.screenOn;
  const wasSharingRef = useRef(screenOn);
  useEffect(() => {
    const ended = wasSharingRef.current && !screenOn;
    wasSharingRef.current = screenOn;
    if (!ended) return;
    const id = myScreenIdRef.current;
    const mine = id ? objects[id] : null;
    if (id && (mine?.presenterSource ?? "screen") === "screen") presentOnObject(id, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenOn, presentOnObject]);

  // Most recent message per speaker, for the bubbles over their heads
  // (ChatBubble.tsx). Derived from the chat log that already exists
  // rather than carried on a second channel, so a bubble and the panel
  // can never disagree about what somebody said.
  const lastMessages = useMemo(() => {
    const latest: Record<string, { id: string; text: string }> = {};
    // Newest wins: the log is chronological, so a later message simply
    // overwrites the entry for that sender.
    for (const message of shownMessages) {
      latest[message.senderId] = { id: message.id, text: message.text };
    }
    return latest;
  }, [shownMessages]);

  const resolveScreenStream = useCallback(
    (object: WorldObject) => {
      if (!object.presenterId) return null;
      // A screen is just a surface; the presenter chooses whether it
      // carries their shared screen or their webcam.
      const source = object.presenterSource ?? "screen";
      if (object.presenterId === selfId) {
        return source === "camera" ? media.localCameraStream : media.localScreenStream;
      }
      const streamId = players[object.presenterId]?.media?.[source];
      return media.getStream(object.presenterId, streamId);
    },
    // streamsVersion is the signal that a remote stream has arrived.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [media.getStream, media.localScreenStream, media.localCameraStream, media.streamsVersion, players, selfId]
  );

  // The zoom overlay closes itself if the presentation ends underneath
  // it — the object is deleted, the presenter leaves, or they stop
  // sharing — rather than leaving a frozen last frame on screen. Not
  // while the picture is only on its way: it used to close the instant
  // it opened whenever the stream hadn't arrived yet, so zooming in on
  // a share that had just started (or restarted) did nothing.
  const zoomedScreen = zoomedScreenId ? objects[zoomedScreenId] : null;
  const zoomedStream = zoomedScreen ? resolveScreenStream(zoomedScreen) : null;
  const zoomedPresenterName =
    zoomedScreen?.presenterId === selfId
      ? L("Your screen", "あなたの画面")
      : L(`${players[zoomedScreen?.presenterId ?? ""]?.displayName ?? "Someone"}'s screen`, `${players[zoomedScreen?.presenterId ?? ""]?.displayName ?? "だれか"} さんの画面`);
  const zoomedPresenting = !!zoomedScreen?.presenterId && (zoomedScreen.presenterId === selfId || !!players[zoomedScreen.presenterId]);
  useEffect(() => {
    if (zoomedScreenId && !zoomedPresenting) setZoomedScreenId(null);
  }, [zoomedScreenId, zoomedPresenting]);
  // In a headset, the zoom is a theatre in the room (WorldObjects' zoomedScreen),
  // not the page's overlay, which a headset can't show. Closing it there closes this.
  const xrZoomedScreen = xrSessionActive && zoomedPresenting ? zoomedScreenId : null;
  useEffect(() => xrZoom.set(xrZoomedScreen), [xrZoomedScreen]);
  const inXrRef = useRef(xrSessionActive);
  inXrRef.current = xrSessionActive;
  useEffect(() => xrZoom.subscribe(() => {
    if (xrZoom.get() === null && inXrRef.current) setZoomedScreenId(null);
  }), []);
  // Zoomed in either way, the screen's sound is heard in full.
  const zoomedPeer = zoomedPresenting && zoomedScreen?.presenterId !== selfId ? (zoomedScreen?.presenterId ?? null) : null;
  useEffect(() => media.setZoomedScreenPeer(zoomedPeer), [media.setZoomedScreenPeer, zoomedPeer]);

  // The screen awaiting a choice. Closes itself if that screen is
  // deleted, or claimed by somebody else while the prompt is open.
  const pendingPresentScreen = pendingPresentId ? objects[pendingPresentId] : null;
  useEffect(() => {
    if (!pendingPresentId) return;
    const target = objects[pendingPresentId];
    if (!target || target.presenterId) setPendingPresentId(null);
  }, [pendingPresentId, objects]);


  // The first person into an empty room places whatever the world config says
  // it should start with. Only when alone, so two people arriving together
  // don't both place a set.
  const seededRef = useRef(false);
  useEffect(() => {
    if (seededRef.current || !world || !joined || !connected) return;
    const defaults = world.defaultObjects ?? [];
    if (defaults.length === 0) return;
    if (Object.keys(objects).length > 0) {
      seededRef.current = true; // this room already has its furniture
      return;
    }
    if (!canEditWorld || Object.keys(players).length !== 1) return;
    seededRef.current = true;
    for (const object of defaults) {
      addObject({
        kind: object.kind,
        modelUrl: object.modelUrl,
        color: object.color ?? ACCENT_OBJECT_COLOR,
        position: object.position,
        rotationY: object.rotationY ?? 0,
        pitch: object.pitch ?? 0,
        scale: object.scale ?? 1,
        text: object.text,
      });
    }
  }, [addObject, canEditWorld, connected, joined, objects, players, world]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedObjectId) return;
    removeObject(selectedObjectId);
    setSelectedObjectId(null);
  }, [selectedObjectId, removeObject]);

  const handleSnapToFloor = useCallback(() => {
    if (!selectedObjectId) return;
    const object = objects[selectedObjectId];
    if (!object) return;
    const halfHeight = object.kind === "model" ? 0 : 0.5 * object.scale;
    moveObject(object.id, [object.position[0], halfHeight, object.position[2]], object.rotationY);
  }, [objects, selectedObjectId, moveObject]);

  // Double-click (or double-tap) the floor to walk there, in either view.
  // Disabled while editing, where a floor click shouldn't yank you away.
  const handleFloorClick = useCallback(
    (point: THREE.Vector3) => {
      // With a weapon drawn or an instrument out (src/addons/), a click is
      // an attack or a note.
      if (editMode || addonHoldsClicks()) return;
      // Walking somewhere is also a way of getting up.
      standUp();
      const destination = point.clone();
      const from = new THREE.Vector3(positionRef.current[0], positionRef.current[1], positionRef.current[2]);
      // Route around walls/pillars when a navmesh is available; fall back
      // to a straight-line walk when it isn't (see useNavMesh).
      const path = navMesh.findPath(from, destination);
      if (path && path.length > 1) {
        const waypoints = path.slice(1); // path[0] is where we already are
        moveTargetRef.current = waypoints.shift() ?? destination;
        movePathRef.current = waypoints;
      } else {
        moveTargetRef.current = destination;
        movePathRef.current = null;
      }
    },
    [editMode, navMesh, standUp]
  );

  const playersForNames = useRef(players);
  playersForNames.current = players;
  const nameOfPlayer = useCallback((id: string) => playersForNames.current[id]?.displayName ?? L("Someone", "だれか"), []);
  // For a world's scene: the roster (src/multiplayer/roster.ts), the same
  // object until someone comes, goes, or changes state (not their steps);
  // and everyone as of the latest movement, live, through getPlayers.
  const rosterSignature = rosterKey(players);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const roster = useMemo(() => players, [rosterSignature]);
  const getPlayers = useCallback(() => playersForNames.current, []);
  // Together gestures (src/interactions/together.ts): the store reaches the
  // room server through `send`; on a mutual yes, turn to the partner and play.
  useEffect(() => setTogetherConnection(send, nameOfPlayer), [send, nameOfPlayer]);
  const requestGestureRef = useRef(requestGesture);
  requestGestureRef.current = requestGesture;
  const standUpRef = useRef(standUp);
  standUpRef.current = standUp;
  useEffect(() => {
    addonSeats.stand = () => standUpRef.current();
  }, []);
  useEffect(() => {
    const offStart = onTogetherStart(({ gesture, partner, role }) => {
      // Every together gesture: each steps (only themselves) to arm's
      // length from the midpoint between them and faces the other, so hands
      // meet wherever the two stood when one asked. Both sides do the same
      // sum from the same two positions, so they land facing each other.
      const other = playersForNames.current[partner];
      if (other) {
        const [sx, sy, sz] = positionRef.current;
        const [px, , pz] = other.position;
        const mx = (sx + px) / 2, mz = (sz + pz) / 2;
        let dx = sx - mx, dz = sz - mz;
        const length = Math.hypot(dx, dz);
        if (length < 1e-3) {
          // Standing on the same spot: step back along the way this player faces.
          dx = Math.sin(rotationRef.current);
          dz = Math.cos(rotationRef.current);
        } else {
          dx /= length;
          dz /= length;
        }
        // Scaled by both partners' arms, which both sides know (each has
        // both avatars loaded), so both work out the same spacing.
        const half = (togetherSpacing(gesture) * (reachScale(selfIdRef.current) + reachScale(partner))) / 4;
        warpTo([mx + dx * half, sy, mz + dz * half]);
        faceToward(mx - dx * half, mz - dz * half);
        setShowcase({ a: [mx + dx * half, mz + dz * half], b: [mx - dx * half, mz - dz * half], since: performance.now() });
      }
      // After the step lands: a warp stands the player up first. A lasting
      // one (the slow dance) is this player's part, held until either stops.
      const clip = LASTING_TOGETHER.includes(gesture) ? duetPosture(gesture, role) : gesture;
      window.setTimeout(() => requestGestureRef.current(clip), 150);
    });
    // The partner stopped, walked off, or left: stop this side too.
    const offEnd = onTogetherEnd(() => {
      if (postureRef.current && LASTING_TOGETHER.some((g) => postureRef.current?.name.startsWith(g))) standUpRef.current();
    });
    return () => {
      offStart();
      offEnd();
    };
  }, [faceToward, warpTo]);
  // The two-shot lasts as long as the gesture, or the held one (the slow
  // dance), and a moment after, so the end of it is seen too.
  useEffect(() => {
    if (!showcase || localGesture || posture || performance.now() - showcase.since < 1000) return;
    const timer = window.setTimeout(() => setShowcase(null), 600);
    return () => window.clearTimeout(timer);
  }, [showcase, localGesture, posture]);
  useEffect(() => {
    if (!showcase) return;
    // Never longer than this, whatever happens to the gesture.
    const timer = window.setTimeout(() => setShowcase(null), 60_000);
    return () => window.clearTimeout(timer);
  }, [showcase]);
  const together = useTogether();
  // Offered when this world has the clips: a lasting one (the slow dance)
  // is its two parts, lead and follow, rather than a clip of its own.
  const togetherGestures = TOGETHER_GESTURES.filter((name) =>
    LASTING_TOGETHER.includes(name)
      ? gestures.some((g) => g.name === duetPosture(name, "lead")) && gestures.some((g) => g.name === duetPosture(name, "follow"))
      : gestures.some((g) => g.name === name)
  );
  // Who's within reach, rechecked a few times a second. Worked out only
  // when the app happened to re-render, it went stale whenever you walked
  // up to someone standing still (your own movement doesn't re-render
  // anything), so the menu said nobody was near until something else did.
  useEffect(() => {
    if (!selfId) return;
    setAvatarReach(selfId, localVrm);
    return () => setAvatarReach(selfId, null);
  }, [selfId, localVrm]);
  const [nearby, setNearby] = useState<PlayerState[]>([]);
  const togetherOffered = togetherGestures.length > 0;
  useEffect(() => {
    if (!togetherOffered) {
      setNearby([]);
      return;
    }
    const check = () =>
      setNearby((previous) => {
        const next = nearbyPeople(playersRef.current, selfIdRef.current, positionRef.current);
        const same = next.length === previous.length && next.every((p, i) => p.id === previous[i].id && p.displayName === previous[i].displayName);
        return same ? previous : next;
      });
    check();
    const timer = window.setInterval(check, NEARBY_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [togetherOffered]);
  const waitingRequest = together.incoming[0] ?? null;
  const comfortVignette = useComfortVignette();
  // Removing someone from the headset menu takes two presses: the first
  // arms it ("Sure?") for a few seconds. There's no confirm dialog in VR.
  const [xrRemoveArmed, setXrRemoveArmed] = useState<string | null>(null);
  // The same two presses for removing the nearest object from the headset.
  const [xrRemoveObjectArmed, setXrRemoveObjectArmed] = useState<string | null>(null);
  useEffect(() => {
    if (!xrRemoveObjectArmed) return;
    const timer = window.setTimeout(() => setXrRemoveObjectArmed(null), XR_REMOVE_CONFIRM_MS);
    return () => window.clearTimeout(timer);
  }, [xrRemoveObjectArmed]);
  useEffect(() => {
    if (!xrRemoveArmed) return;
    const timer = window.setTimeout(() => setXrRemoveArmed(null), XR_REMOVE_CONFIRM_MS);
    return () => window.clearTimeout(timer);
  }, [xrRemoveArmed]);
  // The room modes' choices (weapons, elements, instruments), for the
  // headset menu: what their buttons on the flat control bar offer.
  // Editors and admins also get the switches that turn the modes on.
  const addonXrSections = useAddonXrSections(worldState, { allowed: (canEditWorld || isAdmin) && connected, setWorldState }, xrSessionActive);
  const fishingXrSections = useFishingXrSections();
  const diveXrSections = useDiveXrSections();
  const sorbetesXrSections = useSorbetesXrSections();
  const seinabiXrSections = useSeinabiXrSections(canEditWorld && connected);
  const trophyXrSections = useTrophyXrSections();
  // At a drum pad, keys, or a kit, which stand on the floor: no walking off.
  const rooted = useAddonRooted(worldState);
  // On a ride: how much faster than walking the thumbstick goes.
  const rideScale = useAddonRideScale(worldState);
  // How a headset player moves, turns, and feels things (src/xr/controls.ts).
  const xrControls = useXrControls();

  // A world visited (once joined: the join screen isn't a visit).
  const visitedWorld = joined ? world?.id : undefined;
  useEffect(() => {
    if (visitedWorld) trophyEvent("world", { id: visitedWorld });
  }, [visitedWorld]);

  if (worldError) return <CenteredMessage text={L(`Couldn't load world: ${worldError.message}`, `ワールドを読み込めませんでした:${worldError.message}`)} />;
  if (!world) return <CenteredMessage text={L("Loading world…", "ワールドを読み込み中…")} />;
  if (roomFull) return <CenteredMessage text={L(`This world is currently full (${roomFull} people). Please try again later.`, `このワールドは満員です(${roomFull}人)。しばらくしてからもう一度お試しください。`)} />;
  if (wasKicked) return <CenteredMessage text={L("An admin removed you from this room. Reload the page if you'd like to rejoin.", "管理者によって部屋から退出させられました。もう一度入るにはページを再読み込みしてください。")} />;
  if (passwordRequired) return <RoomPasswordGate onSubmit={joinWithPassword} />;
  if (!joined) return <JoinScreen world={world} onJoin={setJoined} initialName={traveller?.name} />;

  const editingEnabled = world.editingEnabled !== false;
  const voiceVisible = world.voiceEnabled;
  const currentWorld = world;

  async function enterVR() {
    setXrError(null);
    if (!("xr" in navigator)) {
      setXrError(L("WebXR is not available in this browser or device.", "このブラウザまたは端末ではWebXRを使えません。"));
      return;
    }
    try {
      await xrStore.enterVR();
    } catch (error) {
      console.warn("Unable to start immersive VR:", error);
      setXrError(L("This device cannot start immersive VR. Try a WebXR-compatible browser or continue in desktop mode.", "この端末ではVRを開始できません。WebXR対応のブラウザを使うか、このまま画面で続けてください。"));
    }
  }

  // The headset menu (src/xr/hud): the same controls as the flat control
  // bar, handed over as data so that module knows nothing about rooms or
  // media.
  // In a headset, the avatar menu's quick looks: the designer's presets and
  // the world's own avatars. Designing one, uploading, and Avaturn need a
  // keyboard and files, so they stay on the flat screen.
  const wearFromHeadset = (choice: StoredAvatarChoice) => {
    setJoined((identity) => (identity ? { ...identity, choice, url: avatarUrlForChoice(choice), localUrl: null } : identity));
    if (joined.remember) void saveProfile(currentWorld.id, { displayName: joined.displayName, avatar: choice });
  };
  const wornUrl = avatarUrlForChoice(joined.choice);
  const avatarSection = {
    id: "avatar",
    tab: "avatar",
    title: L("Avatar", "アバター"),
    note: L("Everyone sees the change. Design your own on a flat screen.", "変更は全員に見えます。自分でデザインするのは画面モードで。"),
    choices: [
      ...AVATAR_DESIGN_PRESETS.map((p) => {
        const choice: StoredAvatarChoice = { kind: "designer", spec: p.spec };
        return { id: p.id, label: L(p.label, DESIGN_PRESET_JA[p.id] ?? p.label), active: avatarUrlForChoice(choice) === wornUrl, onPress: () => wearFromHeadset(choice) };
      }),
      ...(currentWorld.defaultAvatars ?? []).map((p, i) => ({
        id: `preset${i}`,
        label: p.label,
        active: p.url === wornUrl,
        onPress: () => wearFromHeadset({ kind: "preset", url: p.url }),
      })),
    ],
  };
  // For editors: put things in front of you, or take away the nearest.
  // Moving one is grabbing it (in a headset, the grip).
  const nearestObject = (() => {
    const [px, , pz] = positionRef.current;
    let best: { id: string; d: number } | null = null;
    for (const o of Object.values(objects)) {
      const d = Math.hypot(o.position[0] - px, o.position[2] - pz);
      if (d < 3 && (!best || d < best.d)) best = { id: o.id, d };
    }
    return best?.id ?? null;
  })();
  const PLACEABLE: [WorldObjectKind, string, string][] = [
    ["text", "Board", "ボード"],
    ["sign", "Sign", "看板"],
    ["screen", "Screen", "スクリーン"],
    ["chair", "Chair", "椅子"],
    ["table", "Table", "テーブル"],
    ["mirror", "Mirror", "鏡"],
    ["ball", "Ball", "ボール"],
  ];
  const editSection =
    canEditWorld && connected
      ? {
          id: "edit",
          tab: "edit",
          title: L("Edit: place in front of you", "編集:目の前に置く"),
          note: L("Grip an object to pick it up and move it.", "グリップで物をつかんで動かせます。"),
          choices: [
            ...PLACEABLE.map(([kind, en, ja]) => ({ id: kind, label: L(en, ja), active: false, onPress: () => handleSpawn(kind) })),
            {
              id: "remove",
              label: xrRemoveObjectArmed && xrRemoveObjectArmed === nearestObject ? L("Sure? Remove", "本当に削除?") : L("Remove nearest", "近くの物を削除"),
              active: xrRemoveObjectArmed !== null && xrRemoveObjectArmed === nearestObject,
              onPress: () => {
                if (!nearestObject) return;
                if (xrRemoveObjectArmed === nearestObject) {
                  removeObject(nearestObject);
                  setXrRemoveObjectArmed(null);
                } else setXrRemoveObjectArmed(nearestObject);
              },
            },
          ],
        }
      : null;

  const xrHudModel: XrHudModel = {
    sections: [
      // The megaphone, for a host with their mic on: everyone hears them.
      ...((canEditWorld || isAdmin) && media.micEnabled
        ? [
            {
              id: "megaphone",
              tab: "play",
              title: L("Megaphone", "メガホン"),
              note: L("Everyone in the room hears you, wherever they are.", "部屋の全員に、どこにいても聞こえます。"),
              columns: 2,
              choices: [
                { id: "off", label: L("Off", "オフ"), active: !media.megaphone, onPress: () => media.setMegaphone(false) },
                { id: "on", label: L("On", "オン"), active: media.megaphone, onPress: () => media.setMegaphone(true) },
              ],
            },
          ]
        : []),
      ...sorbetesXrSections,
      ...fishingXrSections,
      ...diveXrSections,
      ...addonXrSections,
      avatarSection,
      ...seinabiXrSections,
      ...trophyXrSections,
      ...(editSection ? [editSection] : []),
      {
        id: "controls",
        tab: "settings",
        title: L("Comfort and controls", "快適さと操作"),
        note:
          xrControls.moving === "teleport"
            ? L("Teleport: push the left stick forward to aim, let go to jump. With hands, pinch and hold.", "テレポート:左スティックを前に倒して狙い、離すと移動。ハンドではつまんで長押し。")
            : L("The left stick walks, the right turns. With hands, pinch and hold to teleport.", "左スティックで歩き、右で回転。ハンドではつまんで長押しでテレポート。"),
        choices: [
          { id: "walk", label: L("Stick walks", "スティック移動"), active: xrControls.moving === "walk", onPress: () => setXrControls({ moving: "walk" }) },
          { id: "teleport", label: L("Teleport", "テレポート"), active: xrControls.moving === "teleport", onPress: () => setXrControls({ moving: "teleport" }) },
          { id: "vibration", label: L("Vibration", "振動"), active: xrControls.vibration, onPress: () => setXrControls({ vibration: !xrControls.vibration }) },
          { id: "smooth", label: L("Smooth turn", "なめらか回転"), active: xrControls.turning === "smooth", onPress: () => setXrControls({ turning: "smooth" }) },
          { id: "snap30", label: L("Snap 30°", "30°ずつ回転"), active: xrControls.turning === "snap30", onPress: () => setXrControls({ turning: "snap30" }) },
          { id: "snap45", label: L("Snap 45°", "45°ずつ回転"), active: xrControls.turning === "snap45", onPress: () => setXrControls({ turning: "snap45" }) },
        ],
      },
    ],
    title: L(currentWorld.displayName, currentWorld.displayNameJa ?? currentWorld.displayName),
    people: Math.max(1, Object.keys(players).length),
    voice: !(VOICE_ENABLED && voiceVisible)
      ? "unavailable"
      : media.micEnabled
        ? media.muted
          ? "muted"
          : "live"
        : media.connecting
          ? "connecting"
          : "off",
    onVoice: () => (media.micEnabled ? media.toggleMute() : void media.enableMic()),
    // Seiza gets its own toggle below rather than a slot in the grid: it
    // is a posture, so "is it on" is a different question from "is this
    // gesture playing".
    gestures: menuGestures
      .filter((g) => g.name !== SEIZA_GESTURE_NAME)
      // A held full-body pose (the dance) toggles, like seiza: press to
      // start, press again to stop, lit while it's on.
      .map((g) => ({ name: g.name, label: gestureLabel(g), hold: g.hold && !g.fullBody })),
    activeGesture: localGesture?.gesture.name ?? posture?.name ?? null,
    onGestureStart: requestGesture,
    onGestureEnd: (name) => releaseGesture(name),
    seiza: seizaGesture
      ? { active: posture?.name === SEIZA_GESTURE_NAME, toggle: () => requestGesture(seizaGesture.name) }
      : null,
    crouch: crouchGesture
      ? { active: crouching, start: () => requestGesture(crouchGesture.name), end: () => releaseGesture(crouchGesture.name) }
      : null,
    standUp: seat || posture ? standUp : null,
    comfort: { active: comfortVignette, toggle: () => setComfortVignette(!comfortVignette) },
    onLanguage: () => setLang(getLang() === "ja" ? "en" : "ja"),
    // The people nearest you, listed by name so the rows don't reorder
    // under your pointer as everyone moves.
    admin: isAdmin
      ? {
          onGather: adminGatherAll,
          people: Object.values(players)
            .filter((p) => p.id !== selfId)
            .map((p) => ({ p, d: Math.hypot(p.position[0] - positionRef.current[0], p.position[2] - positionRef.current[2]) }))
            .sort((a, b) => a.d - b.d)
            .slice(0, XR_ADMIN_PEOPLE)
            .map(({ p }) => p)
            .sort((a, b) => a.displayName.localeCompare(b.displayName))
            .map((p) => ({ id: p.id, name: p.displayName, mic: Boolean(p.media?.mic), removeArmed: xrRemoveArmed === p.id })),
          onMute: (id, mute) => adminSetMute(id, mute),
          onGoTo: teleportToPlayer,
          onRemove: (id) => {
            if (xrRemoveArmed === id) {
              setXrRemoveArmed(null);
              adminKick(id);
            } else setXrRemoveArmed(id);
          },
        }
      : null,
    chat: messages.slice(-3).map((m) => ({ id: m.id, name: m.senderName, text: m.text })),
    onExit: () => void xrStore.getState().session?.end(),
    request: waitingRequest
      ? {
          text: togetherAskLine(nameOfPlayer(waitingRequest.peer), waitingRequest.gesture),
          accept: () => answerTogether(waitingRequest.id, true),
          decline: () => answerTogether(waitingRequest.id, false),
        }
      : null,
    together:
      nearby[0] && togetherGestures.length
        ? {
            name: nearby[0].displayName,
            gestures: togetherGestures.map((name) => ({ name, label: togetherLabel(name) })),
            onAsk: (gesture) => askTogether(nearby[0].id, gesture as TogetherGesture),
            waiting: together.outgoing
              ? togetherAskingLine(nameOfPlayer(together.outgoing.peer), together.outgoing.gesture)
              : null,
          }
        : null,
  };

  // The pixel ratio drawn at: the graphics setting's cap. AdaptiveResolution
  // lowers it from inside the canvas when the frame rate struggles.
  const baseDpr = Math.max(0.75, Math.min(PIXEL_CAP[graphics], Math.max(1, typeof window === "undefined" ? 1 : window.devicePixelRatio)));
  return (
    <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
      <Canvas
        // near/far are deliberately tight around the world's actual size.
        // The default 0.1–1000 range spends most of the depth buffer on
        // distance nothing occupies, which shows up as surfaces flickering
        // against each other when the camera moves.
        camera={{ position: [0, 1.6, 4], near: 0.12, far: 260 }}
        shadows={castsShadows(graphics)}
        // Rendering at the full device pixel ratio means four times the
        // pixels on a typical high-density screen, which is what pushed
        // weaker GPUs into dropped frames and lost contexts.
        // And when the frame rate stays low, a little lower again, from inside
        // the canvas (AdaptiveResolution), without re-rendering this.
        dpr={baseDpr}
        gl={{ powerPreference: "high-performance" }}
        // A click or hover stops at the first wall: a chair or a guide behind
        // one answered a click on the wall (clickThrough.ts).
        events={(store) => wallsStop(pointerEvents(store))}
        fallback={<CenteredMessage text={L("3D graphics are unavailable in this browser.", "このブラウザでは3Dグラフィックスを使えません。")} />}
        onCreated={({ gl, get }) => {
          // Checking each shader for errors reads its log the first time it's
          // drawn, and on Windows (Direct3D under WebGL) that first read holds
          // the page for ~100 ms a program, however long ago it compiled:
          // someone arriving in their own VRM froze everyone for most of a
          // second. The messages are for development; a build goes without.
          gl.debug.checkShaderErrors = import.meta.env.DEV;
          // A headset's controller rays stop at walls too, as the mouse does (clickThrough.ts).
          wallsStopRays(XrPointer, () => get().scene);
          // One error in a headset frame would freeze the headset for good (frameGuard.ts).
          guardXrFrames(gl, () => {
            const state = get();
            state.gl.render(state.scene, state.camera);
          });
          gl.domElement.addEventListener("webglcontextlost", (event) => {
            event.preventDefault();
            setWebglLost(true);
          });
          gl.domElement.addEventListener("webglcontextrestored", () => setWebglLost(false));
        }}
      >
        <XR store={xrStore}>
          <AdaptiveResolution base={baseDpr} />
          <PerfProbe />
          {OVERHEAD && <Overhead />}
          {!worldShown && <WarmUp worldId={world.id} avatarReady={!!localVrm} root={navSourceRef} onReady={() => setWorldShown(true)} />}
          {!worldShown && <HoldWorld />}
          {/* A room-level environment uploaded through the editor wins
              over the deployment's static world.json sceneUrl. The group
              wrapper is what the navmesh is generated from. */}
          <group ref={navSourceRef}>
            <Scene
              sceneUrl={roomEnvironment ?? world.sceneUrl}
              builtin={world.environment !== "model"}
              viewDistance={world.viewDistance}
              environmentIsCustom={!!roomEnvironment}
              environmentCollision={currentWorld.environmentCollision !== false}
              meadowTree={currentWorld.meadowTree ?? true}
              mountain={currentWorld.mountain ?? true}
              skyboxUrl={skyboxUrl}
              onFloorDoubleClick={handleFloorClick}
              // In Edit Mode a click belongs to the object gizmos, so the
              // seats stop accepting clicks entirely.
              onSit={editMode ? undefined : sitFromClick}
              occupiedSeatId={seat?.id ?? null}
              lights={lights}
              onToggleLight={setLight}
              // Placed objects cast shadows and can be dragged, so the
              // otherwise-frozen shadow map refreshes when they change.
              shadowRefreshKey={objects}
              sky={world.sky}
              space={world.space === true}
              roomSky={roomSky}
            />
            {/* The world's own exhibits and controls, if it ships any. */}
            <WorldExtension
              worldId={world.id}
              sit={editMode ? undefined : sitFromClick}
              occupiedSeatId={seat?.id ?? null}
              canEdit={canEditWorld}
              connected={connected}
              objects={objects}
              removeObject={removeObject}
              roomSky={roomSky}
              setRoomSky={setRoomSky}
              worldState={worldState}
              setWorldState={setWorldState}
              lights={lights}
              setLight={setLight}
              selfId={selfId}
              players={roster}
              getPlayers={getPlayers}
              getSelfPosition={getSelfPosition}
              playGesture={requestGesture}
              warp={warpTo}
              faceToward={faceToward}
              sendWorldMessage={sendWorldMessage}
              setPlayerFilter={setPlayerFilter}
              findPath={navMesh.findPath}
            />
            {/* Room modes an editor switched on (src/addons/). */}
            {/* Heat reactions: sweat, panting, and a slower walk after a hot one. */}
            {heatOn && <HeatLayer selfId={selfId} players={players} getSelfPosition={getSelfPosition} />}
            <DrinkLayer />
            <SwimLayer selfId={selfId} players={players} />
            <AddonScene worldState={worldState} selfId={selfId} players={players} getSelfPosition={getSelfPosition} editMode={editMode} selfSeated={!!posture || !!seat} />
            {world.portals && <Portals config={world.portals} builtin={world.environment !== "model"} />}
            {/* Picking things up and throwing balls (edit/Grab.tsx). */}
            <Grab objects={objects} canEdit={canEditWorld} handsBusy={addonHandsBusy} hold={holdObject} drop={dropObject} self={() => ({ position: positionRef.current, yaw: rotationRef.current })} />
            {/* The world's own mirror, near arrival (scene/Mirror.tsx). */}
            <WorldMirrors
              spots={world.mirrors}
              spawn={world.spawnPoint}
              facing={world.spawnRotationY ?? 0}
              portals={world.portals}
              needsGround={world.environment === "model" || !!world.navMeshUrl}
            />
          </group>
          <PlayerRig
            rooted={rooted}
            rideScale={rideScale}
            gravityScale={world.gravity ?? 1}
            spawnPoint={DEV_SPAWN?.point ?? [world.spawnPoint.x, world.spawnPoint.y, world.spawnPoint.z]}
            spawnRotationY={DEV_SPAWN?.yaw ?? world.spawnRotationY}
            positionRef={positionRef}
            rotationRef={rotationRef}
            lookYawRef={lookYawRef}
            lookPitchRef={lookPitchRef}
            // Numb legs after a long seiza walk like a crouch: slow and low.
            crouching={crouching || numbLegs}
            editMode={editMode}
            // A together gesture's two-shot is seen from outside, even in
            // first person; the view comes back when it ends.
            viewMode={showcase ? "third" : viewMode}
            showcaseRef={showcaseRef}
            moveTargetRef={moveTargetRef}
            movePathRef={movePathRef}
            touchInputRef={touchInputRef}
            sitAnchor={seat}
            postureHeld={!!posture}
            // Seiza kneels; reading stands, the eyes a little down to the page.
            postureEyeHeight={posture?.name === "seiza" ? 0.82 : posture?.name === "read" ? 1.5 : null}
            onStandUp={standUp}
            // Without these two, admin "teleport to" and "gather everyone"
            // set a warp target nothing ever read, so both did nothing.
            warpTargetRef={warpTargetRef}
            faceYawRef={faceYawRef}
            onWarped={standUp}
            outsideOnly={
              <>
                {/* Your own camera, so you can see what everyone else sees. */}
                <CameraBadge stream={media.localCameraStream} mirrored />
                <SeizaMood phase={seiza.phase} />
              </>
            }
          >
            {/* The very model the join screen built (selfAvatar.ts): not loaded again. */}
            <VrmAvatar url={joined.localUrl ?? joined.url} onLoaded={setLocalVrm} lod={false} self />
            <AvatarAnimator
              vrm={localVrm}
              // Riding, the legs pedal or stand on the board: no walk.
              // Riding, or sat in a seat that moves (a train's, a bus's, a cable car's): no walk, no footsteps.
              getPosition={() => (ridingNow(null) || seatRef.current?.moving ? STILL : positionRef.current)}
              getCarried={() => carriedTotal}
              gesture={localGesture?.gesture ?? null}
              gestureSeq={localGesture?.seq ?? 0}
              onGestureEnd={endGesture}
              posture={posture}
              speakingLevel={media.localSpeakingLevel}
              layerWeightsRef={localLayerWeightsRef}
              expression={enduranceExpression(seiza.phase) ?? (heatReactions ? heatExpression(localHeat) : undefined)}
              pant={heatReactions && localHeat >= 2 ? (localHeat === 3 ? 1 : 0.6) : 0}
              doze={seiza.phase === "dozing"}
              tremble={numbLegs ? 0.6 : enduranceTremble(seiza.phase)}
              calmHead={selfViewStore.calmHead}
            />
            {/* VR only: your own hands and body following yours. */}
            <TrackedBody vrm={localVrm} source={LOCAL_TRACKING_SOURCE} layerWeightsRef={localLayerWeightsRef} />
            {/* First person, VR or screen: your body seen from your eyes,
                with your head hidden from your own camera. */}
            <SelfView vrm={localVrm} firstPerson={viewMode === "first" && !showcase} lying={posture?.ground === "body"} />
          </PlayerRig>
          <XrBodyTracker positionRef={positionRef} rotationRef={rotationRef} onSend={(pose) => send({ type: "tracking", pose })} />
          <XrHud model={xrHudModel} />
          <XrCardHost />
          <ComfortVignette />
          <RemotePlayers
            players={players}
            selfId={selfId}
            speakingLevels={media.speakingLevels}
            lastMessages={lastMessages}
            gestures={gestures}
            getStream={media.getStream}
            streamsVersion={media.streamsVersion}
          />
          <WorldObjects
            objects={objects}
            editMode={editMode && canEditWorld}
            selectedId={selectedObjectId}
            transformMode={transformMode}
            onSelect={setSelectedObjectId}
            onMove={moveObject}
            onScale={scaleObject}
            onEditText={handleEditText}
            onPresentToggle={(object) => void presentOn(object)}
            onOpenImage={openImage}
            resolveScreenStream={resolveScreenStream}
            onSit={editMode ? undefined : sitFromClick}
            occupiedSeatId={seat?.id ?? null}
          />
        </XR>
      </Canvas>
      {!arrived && (
        <Arrival
          ready={worldShown}
          worldId={currentWorld.id === "default" ? "default" : currentWorld.id}
          avatarUrl={joined.localUrl ?? joined.url}
          worldName={L(currentWorld.displayName, currentWorld.displayNameJa ?? currentWorld.displayName).split(" — ")[0]}
          // The station's board: its name on the line in Japanese and in English (seikansen.ts).
          nameEn={stationNames(currentWorld).en}
          nameJa={stationNames(currentWorld).ja}
          tagline={currentWorld.tagline ? L(currentWorld.tagline, currentWorld.taglineJa ?? currentWorld.tagline) : undefined}
          onDone={() => setArrived(true)}
          onEnterVr={headsetVr ? () => void enterVR() : undefined}
        />
      )}

      {pendingPresentScreen && (
        <PresentSourceChooser
          cameraOn={media.cameraOn}
          onCancel={() => setPendingPresentId(null)}
          onChoose={(source) => {
            const target = pendingPresentScreen;
            setPendingPresentId(null);
            void presentOn(target, source);
          }}
        />
      )}

      {zoomedScreen && zoomedPresenting && !xrSessionActive && (
        <ScreenZoomOverlay
          stream={zoomedStream}
          label={zoomedPresenterName}
          onClose={() => setZoomedScreenId(null)}
        />
      )}

      <HUD
        connectionState={connectionState}
        worldName={L(world.displayName, world.displayNameJa ?? world.displayName)}
        touchControlsVisible={showTouchControls}
        editing={editMode}
        topLeft={(
          <ParticipantRoster
            worldName={L(world.displayName, world.displayNameJa ?? world.displayName)}
            connectionState={connectionState}
            players={players}
            selfId={selfId}
            isAdmin={isAdmin}
            onMute={(targetId, muted) => adminSetMute(targetId, muted)}
            onKick={(targetId) => adminKick(targetId)}
            onTeleportTo={teleportToPlayer}
            onBring={adminBring}
            onSeizaAll={adminSeizaAll}
            onGatherAll={adminGatherAll}
            footer={<DeparturesButton worldId={world.id} traveller={{ name: joined.displayName, avatar: joined.url }} onOpen={() => setDeparturesOpen(true)} />}
          />
        )}
        topRight={(
          <>
            <TopCenterCluster
              side={
                seiza.startedAt != null && seizaView === "badge" ? (
                  <SeizaTimerBadge startedAt={seiza.startedAt} onOpen={() => setSeizaView("full")} />
                ) : undefined
              }
            >
              {adminKeyRequired && (
                <AdminButton
                  isAdmin={isAdmin}
                  authPending={adminAuthPending}
                  authFailed={adminAuthFailed}
                  onSubmit={authAdmin}
                  roomPasswordSet={roomPasswordSet}
                  onSetRoomPassword={adminSetRoomPassword}
                >
                  <RoomModes worldState={worldState} setWorldState={setWorldState} disabled={!connected} />
                  <RoomFilters worldState={worldState} setWorldState={setWorldState} disabled={!connected} />
                </AdminButton>
              )}
              <button
                type="button"
                aria-label={L("Controls guide", "操作ガイド")}
                title={L("Controls (?)", "操作方法 (?)")}
                aria-expanded={guideOpen}
                // Opens only. While the guide is open, a press here already
                // closes it as an outside press (on pointerdown), so a toggle
                // would close it and then reopen it on the click.
                onClick={() => setGuideOpen(true)}
                style={{ ...pillButtonStyle, width: 36, height: 36, padding: 0, justifyContent: "center", flexShrink: 0, pointerEvents: "auto", fontWeight: 600 }}
              >
                ?
              </button>
              <TrophyButton />
              <GraphicsToggle compact style={{ height: 36, flexShrink: 0, pointerEvents: "auto", padding: "0 10px", fontSize: 13 }} />
              <LangToggle style={{ height: 36, flexShrink: 0, pointerEvents: "auto" }} />
            </TopCenterCluster>
            <div style={{ position: "relative", pointerEvents: "auto", flexShrink: 0 }}>
            <button
              type="button"
              aria-expanded={avatarMenuOpen}
              style={avatarMenuOpen ? { ...pillButtonStyle, background: "rgba(232,195,122,0.24)", borderColor: "rgba(232,195,122,0.7)" } : pillButtonStyle}
              onClick={() => setAvatarMenuOpen((open) => !open)}
              title={L("Avatar (C)", "アバター (C)")}
              aria-label={L("Avatar", "アバター")}
            >
              {/* A figure, and the word beside it (on a narrow phone, the figure alone: GlobalStyles). */}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
              </svg>
              <span className="seiza-avatar-label">{L("Avatar", "アバター")}</span> {hasHoverPointer && <kbd style={{ opacity: 0.7, fontSize: 10 }}>C</kbd>}
            </button>
            {avatarMenuOpen && (
              <div
                className="seiza-popover-down"
                role="dialog"
                aria-label={L("Avatar", "アバター")}
                style={{
                  ...panelStyle,
                  position: "absolute",
                  top: "calc(100% + 8px)",
                  right: 0,
                  zIndex: TOP_MENU_Z,
                  width: "min(360px, calc(100vw - 32px))",
                  maxHeight: "calc(100svh - 96px)",
                  overflowY: "auto",
                  boxSizing: "border-box",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <strong>{L("Avatar", "アバター")}</strong>
                  <button type="button" aria-label={L("Close", "閉じる")} onClick={() => setAvatarMenuOpen(false)} style={{ ...pillButtonStyle, padding: 6 }}>
                    <CloseIcon size={14} />
                  </button>
                </div>
                <AvatarChooser
                  world={currentWorld}
                  value={joined.choice}
                  rememberLocally={joined.remember}
                  onChange={(selection) => {
                    setJoined((identity) => (identity ? { ...identity, ...selection } : identity));
                    if (joined.remember) void saveProfile(currentWorld.id, { displayName: joined.displayName, avatar: selection.choice });
                    setAvatarMessage(L("Avatar updated for everyone in the room.", "部屋の全員にアバターが更新されました。"));
                  }}
                />
                {avatarMessage && <small style={{ color: "#7CFF9E" }}>{avatarMessage}</small>}
                <label style={{ display: "flex", alignItems: "flex-start", gap: 10, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.08)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={seizaReactions}
                    onChange={(e) => setSeizaReactions(e.target.checked)}
                    style={{ marginTop: 2, accentColor: "#e8c37a" }}
                  />
                  <span style={{ display: "grid", gap: 2 }}>
                    <span>{L("Seiza reactions", "正座のリアクション")}</span>
                    <small style={{ opacity: 0.6, lineHeight: 1.4 }}>
                      {L(
                        "Your avatar dozes off and winces the longer it kneels. Turn off to keep it composed for meetings; you still see everyone else's.",
                        "正座が長くなるとアバターが居眠りしたり、しびれて顔をしかめたりします。会議では落ち着いたままにするにはオフにしてください。ほかの人のリアクションは見えます。"
                      )}
                    </small>
                  </span>
                </label>
                {heatOn && (
                <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
                  <input type="checkbox" checked={heatReactions} onChange={(e) => setHeatReactions(e.target.checked)} style={{ marginTop: 2, accentColor: "#ff9a5a" }} />
                  <span style={{ display: "grid", gap: 2 }}>
                    <span>{L("Heat reactions", "暑さのリアクション")}</span>
                    <small style={{ opacity: 0.6, lineHeight: 1.4 }}>
                      {L(
                        `A long walk in the heat makes your avatar sweat, pant, frown, and slow down, as on a real street; shade and rest cool it. It follows the sky's time of day: the heat index here is ${Math.round(currentHeatIndex())} °C now (${L(...HEAT_LEVEL_LABELS[heatLevel(currentHeatIndex())])}). Turn off to stay fresh; you still see everyone else's.`,
                        `暑い中を長く歩くと、本物の街のように汗をかき、息が上がり、顔をしかめ、歩みが遅くなります。日陰や休憩で回復します。空の時刻に合わせて変わり、いまの暑さ指数は${Math.round(currentHeatIndex())} °C(${L(...HEAT_LEVEL_LABELS[heatLevel(currentHeatIndex())])})です。オフにすると涼しいままです。ほかの人のリアクションは見えます。`
                      )}
                    </small>
                  </span>
                </label>
                )}
                {heatReactions && <WakeChoice />}
              </div>
            )}
            </div>
          </>
        )}
      >
        {(seat || posture) && (
          <button
            type="button"
            className="seiza-bar-btn"
            style={barButtonActiveStyle}
            onClick={standUp}
            aria-label={L("Stand up", "立つ")}
            title={L("Stand up (or just move)", "立つ(または移動する)")}
          >
            <PersonIcon />
            <span className={BAR_LABEL_CLASS}>{L("Stand up", "立つ")}</span>
          </button>
        )}
        <button
          type="button"
          className="seiza-bar-btn"
          style={barButtonStyle}
          onClick={() => void enterVR()}
          aria-label={L("Enter VR", "VRに入る")}
          title={L("Enter VR", "VRに入る")}
        >
          <VrHeadsetIcon />
          <span className={BAR_LABEL_CLASS}>VR</span>
        </button>
        <CameraViewToggle viewMode={viewMode} onToggle={() => setViewMode((v) => (v === "first" ? "third" : "first"))} />
        <div className="seiza-bar-divider" aria-hidden />
        <MediaControls
          media={media}
          canMegaphone={canEditWorld || isAdmin}
          voiceEnabled={voiceVisible}
          onShareScreen={shareOnNearestScreen}
          onStopScreen={stopSharing}
        />
        <GesturePanel
          gestures={menuGestures}
          lastGesture={localGesture ? { name: localGesture.gesture.name, seq: localGesture.seq } : null}
          onRequestGesture={requestGesture}
          onReleaseGesture={releaseGesture}
          activePosture={posture?.name ?? null}
          showShortcuts={hasHoverPointer}
          together={
            togetherGestures.length
              ? {
                  gestures: togetherGestures.map((name) => ({ name, label: togetherLabel(name) })),
                  nearby: nearby.map((p) => ({ id: p.id, name: p.displayName })),
                  allow: together.allow,
                  onAllowChange: setAllowRequests,
                  waiting: !!together.outgoing,
                  onAsk: askTogether,
                }
              : null
          }
        />
        <AddonBarButtons worldState={worldState} selfId={selfId} />
        <div className="seiza-bar-divider" aria-hidden />
        <ChatPanel
          open={chatOpen}
          onToggle={() => setChatOpen((v) => !v)}
          messages={shownMessages}
          selfId={selfId}
          onSend={sendChat}
          connected={connected}
        />
        <div className="seiza-bar-divider" aria-hidden />
        <EditToolbar
          enabled={editingEnabled}
          connected={connected}
          editMode={editMode}
          panelOpen={editPanelOpen}
          onToggleEditMode={() => {
            // Minimised, the bar button brings the tools back rather than
            // ending edit mode out from under the player.
            if (editMode && !editPanelOpen) {
              setEditPanelOpen(true);
              return;
            }
            setEditPanelOpen(true);
            setEditMode((v) => !v);
            setSelectedObjectId(null);
          }}
          onMinimize={() => setEditPanelOpen(false)}
          onExit={() => {
            setEditMode(false);
            setSelectedObjectId(null);
          }}
          onSpawn={handleSpawn}
          selectedId={selectedObjectId}
          transformMode={transformMode}
          onTransformModeChange={setTransformMode}
          onSnapToFloor={handleSnapToFloor}
          onDeselect={() => setSelectedObjectId(null)}
          onDeleteSelected={handleDeleteSelected}
          selectedImage={selectedObjectId && objects[selectedObjectId]?.kind === "image" ? objects[selectedObjectId] : null}
          onSetLink={setObjectLink}
          selectedModel={selectedObjectId && objects[selectedObjectId]?.kind === "model" ? objects[selectedObjectId] : null}
          onReplaceModel={setObjectModel}
          editorPasswordRequired={editGateProps.editorPasswordRequired}
          isEditor={editGateProps.isEditor}
          editorAuthPending={editGateProps.editorAuthPending}
          editorAuthFailed={editGateProps.editorAuthFailed}
          onAuthEditor={editGateProps.onAuthEditor}
          authLabel={editGateProps.authLabel}
          environmentUrl={roomEnvironment}
          onSetEnvironment={setEnvironment}
          environmentAllowed={environmentAllowed}
          skyboxUrl={skyboxUrl}
          onSetSkybox={setSkybox}
          worldSky={world.sky}
          roomSky={roomSky}
          onSetRoomSky={setRoomSky}
        >
          <RoomModes worldState={worldState} setWorldState={setWorldState} disabled={!connected} />
        </EditToolbar>
      </HUD>
      {/* A world's own cards and controls (WorldExtension). Beside the HUD,
          not inside it: on a phone the HUD's controls fold into a drawer,
          which hid every world card until the drawer was opened. */}
      <WorldOverlay />
      <AddonOverlay worldState={worldState} touch={showTouchControls} />
      <StatusDock />
      <ActionDock />
      <MegaphoneChip players={players} selfId={selfId} self={media.megaphone && media.micEnabled && !media.muted} />
      {heatOn && <HeatChip />}
      <FaintOverlay respawn={() => warpTo(wakeSpot(getSelfPosition(), [world.spawnPoint.x, world.spawnPoint.y, world.spawnPoint.z]))} />
      {!xrSessionActive && <DeparturesBoard open={departuresOpen} worldId={world.id} traveller={{ name: joined.displayName, avatar: joined.url }} onClose={() => setDeparturesOpen(false)} />}
      {world.portals && <PortalCard config={world.portals} inXr={xrSessionActive} traveller={{ name: joined.displayName, avatar: joined.url }} />}
      {openImageId && objects[openImageId]?.kind === "image" && <ImageViewer object={objects[openImageId]} onClose={closeImage} />}
      {/* Someone is talking but the browser still holds audio back (the
          Join click usually unlocks it; see src/media/audioContext.ts). */}
      {media.audioBlocked && (
        <button
          type="button"
          onClick={media.unlockAudio}
          style={{ ...pillButtonStyle, position: "fixed", top: 64, left: "50%", transform: "translateX(-50%)", zIndex: 45, pointerEvents: "auto", fontWeight: 600 }}
        >
          🔈 {L("Tap to hear the room", "タップして音声を聞く")}
        </button>
      )}
      <TogetherPrompt
        nameOf={nameOfPlayer}
        near={nearby[0] ? { id: nearby[0].id, name: nearby[0].displayName } : null}
        busy={!!localGesture || !!posture || !!seat}
        gestures={togetherGestures.map((name) => ({ name, label: togetherLabel(name) }))}
      />
      {showTouchControls && !webglLost && (
        <TouchControls
          inputRef={touchInputRef}
          // Only offered when this deployment actually has the clip —
          // world.json can narrow the built-in gesture list, and a
          // button that silently does nothing is worse than no button.
          onToggleSeiza={seizaGesture ? () => requestGesture(seizaGesture.name) : undefined}
          seizaActive={posture?.name === SEIZA_GESTURE_NAME}
          onCrouchStart={crouchGesture ? () => requestGesture(crouchGesture.name) : undefined}
          onCrouchEnd={crouchGesture ? () => releaseGesture(crouchGesture.name) : undefined}
          crouching={crouching}
        />
      )}
      {!webglLost && <FpsCounter aboveTouchControls={showTouchControls} />}
      {editingText && (
        <TextEditorDialog
          initialText={editingText.text ?? ""}
          surface={Math.abs(editingText.pitch ?? 0) > 0.6 ? "note" : "board"}
          onSave={(text) => {
            setObjectText(editingText.id, text);
            setEditingText(null);
          }}
          onCancel={() => setEditingText(null)}
        />
      )}
      {webglLost && (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "auto", background: "rgba(6,7,9,0.86)", color: "white", fontFamily: "system-ui, sans-serif", padding: 24, textAlign: "center" }}>
          <div style={{ maxWidth: 420 }}>
            <h2>{L("3D graphics paused", "3D表示が一時停止しています")}</h2>
            <p>{L("The browser lost its graphics context. We are waiting for it to recover. Reload this page if the scene does not return.", "ブラウザがグラフィックスを失いました。回復を待っています。画面が戻らない場合はページを再読み込みしてください。")}</p>
          </div>
        </div>
      )}
      {/* An XR error outranks a plain notice, but either one must be able
          to leave the screen — see Toast.tsx for why that's stated so
          firmly. Whichever is showing is the one `onDismiss` clears. */}
      <ControlsGuide open={guideOpen} onClose={() => setGuideOpen(false)} touch={showTouchControls} />
      <TrophiesPanel />
      <TrophyToast ready={arrived} />
      <ConstellationCard />
      {seiza.startedAt != null && seizaView !== "badge" && (
        <SeizaTimer
          startedAt={seiza.startedAt}
          best={seizaBest}
          view={seizaView}
          onViewChange={setSeizaView}
          onTurnOff={() => {
            setSeizaReactions(false);
            setNotice(L("Your avatar will now kneel composed, for everyone. Others' reactions still show. Turn yours back on in the Avatar menu.", "あなたのアバターは落ち着いて正座するようになりました。ほかの人のリアクションは表示されます。アバターメニューで元に戻せます。"));
          }}
        />
      )}
      {(xrError || notice) && (
        <Toast
          message={xrError ?? notice ?? ""}
          tone={xrError ? "error" : "info"}
          onDismiss={() => (xrError ? setXrError(null) : setNotice(null))}
        />
      )}
    </div>
  );
}

function CenteredMessage({ text }: { text: string }) {
  return (
    <div
      style={{
        display: "grid",
        placeItems: "center",
        width: "100%",
        height: "100%",
        padding: 16,
        boxSizing: "border-box",
        color: "white",
        background: "#0c0e16",
        fontFamily: "system-ui, sans-serif",
        textAlign: "center",
      }}
    >
      <p>{text}</p>
    </div>
  );
}

/**
 * Shown instead of the world whenever useRoomSocket's `passwordRequired`
 * is true (see that flag's doc comment) — a returning admin who's
 * already inside can set/change this from AdminButton, but reaching it
 * from the outside always goes through this gate first, no exceptions.
 */
function RoomPasswordGate({ onSubmit }: { onSubmit: (password: string) => void }) {
  const [password, setPassword] = useState("");
  return (
    <div
      style={{
        display: "grid",
        placeItems: "center",
        width: "100%",
        height: "100%",
        padding: 16,
        boxSizing: "border-box",
        color: "white",
        background: "#0c0e16",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (password) onSubmit(password);
        }}
        style={{ ...panelStyle, width: "min(320px, 90vw)", padding: 20, display: "flex", flexDirection: "column", gap: 12 }}
      >
        <strong style={{ fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}>
          <LockIcon size={16} /> {L("This room requires a password", "この部屋にはパスワードが必要です")}
        </strong>
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={L("Room password", "部屋のパスワード")}
          style={inputStyle}
          autoFocus
        />
        <button type="submit" style={primaryButtonStyle} disabled={!password}>
          {L("Join", "参加")}
        </button>
      </form>
    </div>
  );
}
