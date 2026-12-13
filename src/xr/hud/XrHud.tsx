import { useEffect, useMemo, useRef, useState } from "react";
import { hudPointer } from "./hudPointer";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { buzz } from "../controls";
import { playTick } from "../sounds";
import { useXR } from "@react-three/xr";
import * as THREE from "three";
import { trackingStore } from "../body/trackingStore";
import { hitTest, layoutHud, type HudButton, type XrHudModel } from "./hudPanel";
import { gazeMode, LazyYaw, registerGazeTarget } from "./gaze";
import { GazeCursor } from "./GazeCursor";
import { getLang, L, useLang } from "../../i18n/lang";
import { onFrameError } from "../frameGuard";
import { useHeadsetNote, type HeadsetNote } from "../notice";
import { wrapLines } from "../../ui/wrapLines";

export type { XrHudModel } from "./hudPanel";

/** Physical width of the panel, in metres: about a wide phone held at a
 *  comfortable distance. */
const PANEL_WIDTH = 0.3;
/** The tallest it gets: a long page is drawn a little smaller instead of
 *  reaching up past your face from your palm. */
const PANEL_MAX_HEIGHT = 0.34;
/** How far off the palm the panel floats, toward the face. */
const PALM_OFFSET = 0.12;
/** Palm-toward-face, as the cosine between the palm and the line to the
 *  eyes. Opens above the first, closes below the second — the gap is what
 *  stops the menu flickering at the boundary. */
const OPEN_FACING = 0.55;
const CLOSE_FACING = 0.25;
/** Seconds the palm may turn away before the menu closes, so pointing at
 *  a button with the other hand doesn't close it mid-press. */
const CLOSE_DELAY = 0.45;
/** Where a pinned menu goes: this far ahead of the eyes, this far below. */
const PIN_DISTANCE = 0.6;
const PIN_DROP = 0.18;
/** The X button on a left controller (xr-standard mapping). */
const PIN_BUTTON = 4;
const HINT_SECONDS = 12;
/** How long "Bea is close" stays in view. */
const NOTICE_SECONDS = 6;
/** Gaze mode (a phone in a viewer) puts the menu, and its Menu button, this
 *  much farther off than a headset's pinned menu, and as much bigger, so
 *  each looks the same size and in the same place. A viewer's lenses are
 *  fixed, and it has no way to set the lenses to your eyes: things within
 *  arm's length are the first to double or strain, so at 0.6 m they did. */
const GAZE_FARTHER = 1 / 0.6;
/** Gaze mode's menu button: this wide, this far ahead, this far below the
 *  eyes and to the right, following the view. */
const GAZE_BUTTON_WIDTH = 0.11 * GAZE_FARTHER;
const GAZE_BUTTON_DISTANCE = 0.62 * GAZE_FARTHER;
const GAZE_BUTTON_DROP = 0.3 * GAZE_FARTHER;
const GAZE_BUTTON_SIDE = 0.16 * GAZE_FARTHER;
/** Gaze mode opens the menu this far below eye level: high enough that it
 *  clears the Menu button beneath it. */
const GAZE_PIN_DROP = 0.0;

const up = new THREE.Vector3(0, 1, 0);
const palm = new THREE.Vector3();
const toHead = new THREE.Vector3();
const flatForward = new THREE.Vector3();

/**
 * The menu inside a headset: what the flat-screen control bar is
 * outside one.
 *
 * Opens when you turn your left palm toward your face — the wrist-menu
 * convention most headset software already uses, and it needs no button,
 * so it works the same with hand tracking. Controller players can also
 * press X to pin it in the air in front of them, so it stays while they
 * move and their arm can rest. Point at a button with the right hand and
 * pull the trigger (or pinch).
 *
 * A phone in a Cardboard-style viewer has no controllers and no hand
 * tracking, only gaze: look at something and tap the screen, or keep
 * looking (gaze.ts, GazeCursor.tsx). For those sessions (no tracked input
 * at all) there's a small Menu button low in view; it stays put while you
 * look around a little, so you can look at it, and catches up when you
 * turn away. Select it to open the menu in front of you, and again to
 * close it. The first-time hint says so instead.
 *
 * Mounts nothing outside a session. Everything it shows and does comes in
 * through `model` (see XrHudModel), so this module knows nothing about
 * rooms, media or gestures beyond what it is handed.
 */
/** A mesh's own raycast, its hits counted as nearest of all. */
function raycastFirst(this: THREE.Mesh, raycaster: THREE.Raycaster, intersects: THREE.Intersection[]) {
  const before = intersects.length;
  THREE.Mesh.prototype.raycast.call(this, raycaster, intersects);
  for (let i = before; i < intersects.length; i++) intersects[i].distance = 1e-3;
}

export function XrHud({ model }: { model: XrHudModel }) {
  const session = useXR((state) => state.session);
  return session ? <XrHudPanel model={model} session={session} /> : null;
}

/** Everything that changes what the panel looks like. When this string is
 *  unchanged the canvas is not redrawn — App re-renders several times a
 *  second, and re-uploading a texture each time would be waste. */
export function signatureOf(model: XrHudModel): string {
  return JSON.stringify([
    getLang(),
    model.title,
    model.people,
    model.voice,
    model.gestures.map((g) => g.name),
    model.activeGesture,
    model.seiza?.active ?? null,
    model.crouch?.active ?? null,
    model.standUp != null,
    model.comfort?.active ?? null,
    model.chat.map((m) => m.id),
    model.request?.text ?? null,
    model.together ? [model.together.name, model.together.gestures.map((g) => g.name), model.together.waiting] : null,
    model.admin ? model.admin.people.map((p) => [p.id, p.name, p.mic, p.removeArmed]) : null,
    // The room modes' sections: which weapon, instrument, or switch is lit.
    // Left out, a press did its work but the panel never redrew to show it.
    (model.sections ?? []).map((s) => [s.id, s.title, s.note ?? null, s.columns ?? null, s.choices.map((c) => [c.id, c.label, c.active])]),
  ]);
}

function XrHudPanel({ model, session }: { model: XrHudModel; session: XRSession }) {
  const gl = useThree((state) => state.gl);
  const panelRef = useRef<THREE.Mesh>(null);
  const hintRef = useRef<THREE.Mesh>(null);
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const pinnedRef = useRef(false);
  const closeTimerRef = useRef(0);
  const pinHeldRef = useRef(false);
  const everOpenedRef = useRef(false);
  const elapsedRef = useRef(0);
  const hintPlacedRef = useRef(false);
  const hoverRef = useRef<string | null>(null);
  const pressedRef = useRef<HudButton | null>(null);
  /** No controllers or hands: a phone in a viewer (see above). */
  const [gaze, setGaze] = useState(false);
  const gazeRef = useRef(false);
  const gazeButtonRef = useRef<THREE.Mesh>(null);
  const gazeYaw = useMemo(() => new LazyYaw(), []);
  /** A hold button (raise hand) pressed by gaze stays held until selected
   *  again, since a gaze can't keep a button held down. */
  const gazeHeldRef = useRef<HudButton | null>(null);

  // Buttons call through to whatever the model is *now*, not to the one
  // the layout was built from, so a re-layout only has to happen when
  // what is shown changes.
  const modelRef = useRef(model);
  modelRef.current = model;
  const signature = signatureOf(model);
  /** The page showing (hudPanel's tabs), kept while the menu closes and opens. */
  const [tab, setTab] = useState("main");
  const layout = useMemo(() => {
    const m = modelRef.current;
    const live = (): XrHudModel => modelRef.current;
    return layoutHud({
      ...m,
      tab,
      onTab: (next) => {
        setTab(next);
        playTick();
      },
      onVoice: () => live().onVoice(),
      onGestureStart: (name) => live().onGestureStart(name),
      onGestureEnd: (name) => live().onGestureEnd(name),
      seiza: m.seiza && { active: m.seiza.active, toggle: () => live().seiza?.toggle() },
      crouch: m.crouch && { active: m.crouch.active, start: () => live().crouch?.start(), end: () => live().crouch?.end() },
      standUp: m.standUp && (() => live().standUp?.()),
      comfort: m.comfort && { active: m.comfort.active, toggle: () => live().comfort?.toggle() },
      onExit: () => live().onExit(),
      together: m.together && { ...m.together, onAsk: (gesture) => live().together?.onAsk(gesture) },
      admin: m.admin && {
        ...m.admin,
        onGather: () => live().admin?.onGather(),
        onMute: (id, mute) => live().admin?.onMute(id, mute),
        onGoTo: (id) => live().admin?.onGoTo(id),
        onRemove: (id) => live().admin?.onRemove(id),
      },
    });
    // The signature (and the page) is the whole dependency on purpose: see signatureOf.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, tab]);

  // A canvas and texture for each size of page. The GPU's copy of a
  // texture is sized once, at its first upload, so a page of another height
  // drawn into the same one came out stretched (a shorter page), or didn't
  // come out at all (a taller one), leaving the last page showing while
  // presses landed on the new one's buttons.
  const sizeKey = `${layout.width}x${layout.height}`;
  const { canvas, texture } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = layout.width;
    canvas.height = layout.height;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { canvas, texture };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sizeKey]);

  const redraw = () => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    layout.draw(ctx, hoverRef.current, pressedRef.current?.id ?? null);
    texture.needsUpdate = true;
  };
  const redrawRef = useRef(redraw);
  redrawRef.current = redraw;
  useEffect(() => redraw(), [layout]); // eslint-disable-line react-hooks/exhaustive-deps

  const lang = useLang();
  /** Tracked hands, not controllers: the hint says how hands work. */
  const [hands, setHands] = useState(false);
  const handsRef = useRef(false);
  const hint = useMemo(() => makeHintTexture(gaze ? "gaze" : hands ? "hands" : "controllers"), [gaze, hands, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const gazeLabel = useMemo(() => makeGazeButtonTexture(open), [open, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => () => hint.dispose(), [hint]);
  useEffect(() => () => gazeLabel.dispose(), [gazeLabel]);

  /** Opens the menu pinned in front of you, or closes it: gaze mode's
   *  button, and the X button on a controller. */
  const placePinned = (panel: THREE.Object3D, head: THREE.Vector3, headQuaternion: THREE.Quaternion, drop = PIN_DROP, distance = PIN_DISTANCE) => {
    flatForward.set(0, 0, -1).applyQuaternion(headQuaternion).setY(0);
    if (flatForward.lengthSq() < 1e-6) flatForward.set(0, 0, -1);
    flatForward.normalize();
    panel.position.copy(head).addScaledVector(flatForward, distance).addScaledVector(up, -drop);
    panel.lookAt(head);
  };
  const toggleFromGaze = () => {
    const world = trackingStore.getLocalWorld();
    const panel = panelRef.current;
    pinnedRef.current = !pinnedRef.current;
    // At eye level, above the Menu button, so the menu never covers the
    // button that closes it (with gaze, whatever is nearest under the
    // centre of view is what gets selected).
    if (pinnedRef.current && world && panel) placePinned(panel, world.head.position, world.head.quaternion, GAZE_PIN_DROP, PIN_DISTANCE * GAZE_FARTHER);
  };

  // A request ("Bea would like a hug") can't wait for you to think of
  // opening the menu: it opens in front of you, with its Yes and No at the
  // top, and closes again once the request is answered or gone, unless
  // you'd pinned it open yourself.
  const requestText = model.request?.text ?? null;
  const autoPinnedRef = useRef(false);
  useEffect(() => {
    const world = trackingStore.getLocalWorld();
    const panel = panelRef.current;
    if (requestText) {
      if (pinnedRef.current || !world || !panel) return;
      pinnedRef.current = true;
      autoPinnedRef.current = true;
      if (gazeRef.current) placePinned(panel, world.head.position, world.head.quaternion, GAZE_PIN_DROP, PIN_DISTANCE * GAZE_FARTHER);
      else placePinned(panel, world.head.position, world.head.quaternion);
    } else if (autoPinnedRef.current) {
      autoPinnedRef.current = false;
      pinnedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestText]);

  // Someone coming within reach is told about once, in view for a few
  // seconds, the way the flat screen's "Bea is close" chip is: otherwise
  // the menu's "Ask Bea for" row is only found by opening it on a hunch.
  const nearbyName = model.together && !model.request && !model.together.waiting ? model.together.name : null;
  const noticeRef = useRef<THREE.Mesh>(null);
  const noticeUntilRef = useRef(0);
  const noticePlacedRef = useRef(false);
  // Something that went wrong in a frame (frameGuard.ts) is said here too,
  // in view, so it can be reported: in a headset there's no console to see.
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => onFrameError(setProblem), []);
  // Anything said for a headset (notice.ts): the page's notices, a world's
  // captions, a trophy earned. Shown for its seconds, then let go.
  const said = useHeadsetNote();
  const [note, setNote] = useState<HeadsetNote | null>(null);
  useEffect(() => {
    setNote(said);
    if (!said) return;
    if (said.buzz && gl.xr.isPresenting) {
      buzz(gl, "left", 0.5, 90);
      buzz(gl, "right", 0.5, 90);
      window.setTimeout(() => (buzz(gl, "left", 0.8, 140), buzz(gl, "right", 0.8, 140)), 180);
    }
    noticeUntilRef.current = elapsedRef.current + (said.seconds ?? NOTICE_SECONDS);
    noticePlacedRef.current = false;
    const clear = window.setTimeout(() => setNote(null), (said.seconds ?? NOTICE_SECONDS) * 1000);
    return () => window.clearTimeout(clear);
  }, [said, gl]);
  const notice = useMemo(() => (problem ? makeProblemTexture(problem) : note ? makeNoteTexture(note) : nearbyName ? makeNoticeTexture(nearbyName, gaze) : null), [problem, note, nearbyName, gaze, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  // Its height follows its lines.
  const noticeAspect = notice ? (notice.image as HTMLCanvasElement).height / (notice.image as HTMLCanvasElement).width : HINT_HEIGHT / HINT_WIDTH;
  useEffect(() => () => notice?.dispose(), [notice]);
  useEffect(() => {
    if (!nearbyName || openRef.current) return;
    noticeUntilRef.current = elapsedRef.current + NOTICE_SECONDS;
    noticePlacedRef.current = false;
  }, [nearbyName]);
  useEffect(() => {
    if (!problem) return;
    noticeUntilRef.current = elapsedRef.current + NOTICE_SECONDS * 2;
    noticePlacedRef.current = false;
    const clear = window.setTimeout(() => setProblem(null), NOTICE_SECONDS * 2000);
    return () => window.clearTimeout(clear);
  }, [problem]);

  // Gaze targets (gaze.ts): the Menu button, and the menu's own buttons.
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const toggleRef = useRef(toggleFromGaze);
  toggleRef.current = toggleFromGaze;
  useEffect(() => () => void (gazeMode.active = false), []);
  useEffect(() => {
    const button = gazeButtonRef.current;
    const panel = panelRef.current;
    if (!button || !panel) return;
    const buttonAt = (uv: THREE.Vector2) => {
      const l = layoutRef.current;
      const hit = hitTest(l, uv.x * l.width, (1 - uv.y) * l.height);
      return hit && !hit.disabled ? hit : null;
    };
    const offButton = registerGazeTarget(button, { keyAt: () => "menu", select: () => toggleRef.current() });
    const offPanel = registerGazeTarget(panel, {
      keyAt: (uv) => (openRef.current ? (buttonAt(uv)?.id ?? null) : null),
      select: (uv) => {
        if (!openRef.current) return;
        const hit = buttonAt(uv);
        if (!hit) return;
        if (!hit.hold) {
          hit.onPress();
          return;
        }
        const held = gazeHeldRef.current;
        held?.onRelease?.();
        gazeHeldRef.current = null;
        if (held?.id !== hit.id) {
          hit.onPress();
          gazeHeldRef.current = hit;
        }
      },
    });
    return () => {
      offButton();
      offPanel();
    };
  }, []);

  // A held button must be let go if the panel goes away under the
  // pointer, or a raised hand would stay up with nothing left to release
  // it.
  const releasePressed = () => {
    const pressed = pressedRef.current;
    pressedRef.current = null;
    if (pressed?.hold) pressed.onRelease?.();
  };
  useEffect(() => {
    if (!open) {
      releasePressed();
      hudPointer.over = false;
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    elapsedRef.current += delta;
    const world = trackingStore.getLocalWorld();
    const panel = panelRef.current;
    if (!world || !panel) return;
    const head = world.head.position;

    // Gaze mode: nothing tracked at all, only the head (and screen taps).
    let tracked = false;
    let anyHand = false;
    for (const source of session.inputSources) {
      if (source.targetRayMode === "tracked-pointer" || source.hand) tracked = true;
      if (source.hand) anyHand = true;
    }
    if (anyHand !== handsRef.current) {
      handsRef.current = anyHand;
      setHands(anyHand);
      // Hands put down the controllers mid-session: tell them again.
      if (anyHand) elapsedRef.current = 0;
    }
    if (!tracked !== gazeRef.current) {
      gazeRef.current = !tracked;
      setGaze(!tracked);
    }
    gazeMode.active = gazeRef.current;
    const gazeButton = gazeButtonRef.current;
    if (gazeButton) {
      gazeButton.visible = gazeRef.current;
      if (gazeRef.current) {
        // Anchored to a yaw that only follows once you've turned well away
        // (LazyYaw), so you can turn your head to look at the button.
        flatForward.set(0, 0, -1).applyQuaternion(world.head.quaternion).setY(0);
        if (flatForward.lengthSq() < 1e-6) flatForward.set(0, 0, -1);
        const yaw = gazeYaw.update(Math.atan2(-flatForward.x, -flatForward.z), delta);
        flatForward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        // Right of forward, in the floor plane.
        toHead.set(-flatForward.z, 0, flatForward.x);
        const goal = palm
          .copy(head)
          .addScaledVector(flatForward, GAZE_BUTTON_DISTANCE)
          .addScaledVector(toHead, GAZE_BUTTON_SIDE)
          .addScaledVector(up, -GAZE_BUTTON_DROP);
        // Follows walking at once (it's anchored to you, just not to where
        // you look); the lazy yaw does the gliding.
        gazeButton.position.copy(goal);
        gazeButton.lookAt(head);
      }
    }

    // X pins and unpins. Read as an edge, so holding it does nothing more.
    let pinPressed = false;
    for (const source of session.inputSources) {
      if (source.handedness === "left" && source.gamepad?.buttons[PIN_BUTTON]?.pressed) pinPressed = true;
    }
    if (pinPressed && !pinHeldRef.current) {
      pinnedRef.current = !pinnedRef.current;
      // Placed once, then left where it is, so you can walk away from it
      // and come back.
      if (pinnedRef.current) placePinned(panel, head, world.head.quaternion);
    }
    pinHeldRef.current = pinPressed;

    let shouldOpen = pinnedRef.current;
    if (!pinnedRef.current) {
      const left = world.left;
      if (left.active) {
        palm.set(0, -1, 0).applyQuaternion(left.quaternion);
        toHead.copy(head).sub(left.position).normalize();
        const facing = palm.dot(toHead);
        if (facing > OPEN_FACING) {
          shouldOpen = true;
          closeTimerRef.current = 0;
        } else if (openRef.current) {
          closeTimerRef.current += delta;
          shouldOpen = facing > CLOSE_FACING || closeTimerRef.current < CLOSE_DELAY;
        }
        if (shouldOpen) {
          panel.position.copy(left.position).addScaledVector(palm, PALM_OFFSET);
          panel.lookAt(head);
        }
      }
    }
    if (shouldOpen !== openRef.current) {
      openRef.current = shouldOpen;
      if (shouldOpen) everOpenedRef.current = true;
      setOpen(shouldOpen);
    }

    // First-time hint, floating ahead and a little low, lazily following
    // the gaze until the menu has been found once.
    const hintMesh = hintRef.current;
    if (hintMesh) {
      const show = !everOpenedRef.current && elapsedRef.current < HINT_SECONDS;
      hintMesh.visible = show;
      if (show) {
        flatForward.set(0, 0, -1).applyQuaternion(world.head.quaternion).setY(0);
        if (flatForward.lengthSq() > 1e-6) flatForward.normalize();
        const goal = toHead.copy(head).addScaledVector(flatForward, 0.9).addScaledVector(up, -0.25);
        // Appears in place the first time rather than gliding in from
        // wherever the mesh was created.
        if (!hintPlacedRef.current) hintMesh.position.copy(goal);
        else hintMesh.position.lerp(goal, 1 - Math.exp(-3 * delta));
        hintPlacedRef.current = true;
        hintMesh.lookAt(head);
      }
    }

    // The "someone's close" notice: ahead and a little low, like the hint,
    // until it times out or the menu opens.
    const noticeMesh = noticeRef.current;
    if (noticeMesh) {
      const show = elapsedRef.current < noticeUntilRef.current && !openRef.current;
      if (!show) noticeUntilRef.current = 0;
      noticeMesh.visible = show;
      if (show) {
        flatForward.set(0, 0, -1).applyQuaternion(world.head.quaternion).setY(0);
        if (flatForward.lengthSq() > 1e-6) flatForward.normalize();
        const goal = toHead.copy(head).addScaledVector(flatForward, 0.9).addScaledVector(up, -0.2);
        if (!noticePlacedRef.current) noticeMesh.position.copy(goal);
        else noticeMesh.position.lerp(goal, 1 - Math.exp(-3 * delta));
        noticePlacedRef.current = true;
        noticeMesh.lookAt(head);
      }
    }
  });

  const toCanvas = (event: ThreeEvent<PointerEvent>) =>
    event.uv ? { x: event.uv.x * layout.width, y: (1 - event.uv.y) * layout.height } : null;

  const onPointerMove = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    hudPointer.over = true;
    const point = toCanvas(event);
    const hit = point ? hitTest(layout, point.x, point.y) : null;
    const id = hit && !hit.disabled ? hit.id : null;
    // Sliding off a held button lets go of it, as lifting off would.
    if (pressedRef.current?.hold && pressedRef.current.id !== id) releasePressed();
    if (id !== hoverRef.current) {
      hoverRef.current = id;
      redrawRef.current();
    }
  };

  const onPointerDown = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    hudPointer.over = true;
    const point = toCanvas(event);
    const hit = point ? hitTest(layout, point.x, point.y) : null;
    if (!hit || hit.disabled) return;
    pressedRef.current = hit;
    if (hit.hold) hit.onPress();
    // A tick in the pointing hand, and in the ear, so a press is felt and
    // heard as well as seen.
    buzz(gl, "right", 0.15, 15);
    playTick();
    redrawRef.current();
  };

  const onPointerUp = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    const pressed = pressedRef.current;
    pressedRef.current = null;
    if (pressed) {
      if (pressed.hold) {
        pressed.onRelease?.();
      } else {
        // A click lands on release, and only if the ray is still on the
        // button it started on — the flat HUD's rule too.
        const point = toCanvas(event);
        const hit = point ? hitTest(layout, point.x, point.y) : null;
        if (hit?.id === pressed.id) pressed.onPress();
      }
    }
    redrawRef.current();
  };

  const onPointerLeave = () => {
    hudPointer.over = false;
    releasePressed();
    if (hoverRef.current !== null) {
      hoverRef.current = null;
      redrawRef.current();
    }
  };

  const aspect = layout.height / layout.width;
  // In gaze mode it's always pinned, farther off, and as much bigger.
  const panelWidth = Math.min(PANEL_WIDTH, PANEL_MAX_HEIGHT / aspect) * (gaze ? GAZE_FARTHER : 1);
  return (
    <>
      <mesh
        ref={panelRef}
        visible={open}
        // Unmounted pointer handling would be cleaner, but the mesh has to
        // exist for the frame loop to place it before the first open; an
        // invisible mesh with no handlers is the same thing.
        onPointerMove={open ? onPointerMove : undefined}
        onPointerDown={open ? onPointerDown : undefined}
        onPointerUp={open ? onPointerUp : undefined}
        onPointerLeave={open ? onPointerLeave : undefined}
        // Drawn over everything, so it's hit before everything too: a ray
        // through the menu to the floor or a ride behind it pressed those
        // instead of the button you could see.
        raycast={raycastFirst}
        scale={[panelWidth, panelWidth * aspect, 1]}
        renderOrder={1000}
        userData={{ navIgnore: true }}
      >
        <planeGeometry args={[1, 1]} />
        {/* Drawn over everything: a menu that sinks into your own forearm
            or a nearby wall can't be read. Unlit, so it is the HUD's own
            colours rather than the room's lighting on them. */}
        <meshBasicMaterial map={texture} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={hintRef} visible={false} scale={[0.42, 0.42 * (HINT_HEIGHT / HINT_WIDTH), 1]} renderOrder={1000} raycast={() => null}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={hint} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={noticeRef} visible={false} scale={[0.42, 0.42 * noticeAspect, 1]} renderOrder={1000} raycast={() => null}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial key={notice?.uuid ?? "none"} map={notice} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <GazeCursor session={session} />
      {/* Gaze mode's Menu button (see the comment at the top). */}
      <mesh
        ref={gazeButtonRef}
        visible={false}
        onClick={(event) => {
          event.stopPropagation();
          if (gazeRef.current) toggleFromGaze();
        }}
        scale={[GAZE_BUTTON_WIDTH, GAZE_BUTTON_WIDTH * (GAZE_HEIGHT / GAZE_WIDTH), 1]}
        renderOrder={1001}
        userData={{ navIgnore: true }}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={gazeLabel} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}

const HINT_WIDTH = 900;
const HINT_HEIGHT = 190;

const GAZE_WIDTH = 360;
const GAZE_HEIGHT = 140;

/** Text drawn no wider than `maxWidth`: the font shrinks until it fits, so
 *  a device whose system font runs wide (Android's) can't spill it past
 *  the panel's edge. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, weight: string, size: number) {
  let px = size;
  ctx.font = `${weight} ${px}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  while (px > 12 && ctx.measureText(text).width > maxWidth) {
    px -= 1;
    ctx.font = `${weight} ${px}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  }
  ctx.fillText(text, x, y);
}

/** Gaze mode's button: "Menu", or "Close" while the menu is open. */
function makeGazeButtonTexture(open: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = GAZE_WIDTH;
  canvas.height = GAZE_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = open ? "rgba(124,255,158,0.32)" : "rgba(18,18,22,0.9)";
    ctx.beginPath();
    ctx.roundRect(4, 4, GAZE_WIDTH - 8, GAZE_HEIGHT - 8, (GAZE_HEIGHT - 8) / 2);
    ctx.fill();
    ctx.strokeStyle = open ? "rgba(124,255,158,0.75)" : "rgba(255,255,255,0.35)";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitText(ctx, open ? L("Close", "閉じる") : L("Menu", "メニュー"), GAZE_WIDTH / 2, GAZE_HEIGHT / 2 + 2, GAZE_WIDTH - 60, "600", 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** "Bea is close", and how to ask them for a together gesture. */
function makeNoticeTexture(name: string, gaze: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = HINT_WIDTH;
  canvas.height = HINT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "rgba(18,18,22,0.88)";
    ctx.beginPath();
    ctx.roundRect(3, 3, HINT_WIDTH - 6, HINT_HEIGHT - 6, 40);
    ctx.fill();
    ctx.strokeStyle = "rgba(232,195,122,0.6)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const room = HINT_WIDTH - 90;
    fitText(ctx, L(`${name} is close`, `${name}さんが近くにいます`), HINT_WIDTH / 2, 72, room, "600", 44);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    fitText(
      ctx,
      gaze
        ? L("Open Menu to ask for a high five, a hug, and more", "「メニュー」からハイタッチやハグなどを頼めます")
        : L("Open the menu (left palm or X) to ask for a high five, a hug…", "メニュー(左手のひらかX)からハイタッチやハグなどを頼めます"),
      HINT_WIDTH / 2,
      130,
      room,
      "400",
      36
    );
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Something said for a headset (notice.ts): a kicker, up to three lines, a quieter line under. */
function makeNoteTexture(note: HeadsetNote): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = HINT_WIDTH;
  const ctx = canvas.getContext("2d");
  const room = HINT_WIDTH - 90;
  const FONT_STACK = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  let lines: string[] = [];
  let subLines: string[] = [];
  if (ctx) {
    ctx.font = `600 40px ${FONT_STACK}`;
    lines = wrapLines(ctx, note.title, room).slice(0, 3);
    ctx.font = `400 30px ${FONT_STACK}`;
    subLines = note.sub ? wrapLines(ctx, note.sub, room).slice(0, 2) : [];
  }
  const top = note.kicker ? 72 : 48;
  canvas.height = Math.max(HINT_HEIGHT, top + lines.length * 50 + subLines.length * 40 + 30);
  if (ctx) {
    const accent = note.accent ?? "rgba(232,195,122,0.75)";
    let fill: string | CanvasGradient = "rgba(18,18,22,0.9)";
    if (note.wash) {
      const g = ctx.createLinearGradient(0, 0, HINT_WIDTH, 0);
      g.addColorStop(0, note.wash);
      g.addColorStop(0.6, "rgba(18,18,22,0.92)");
      fill = g;
    }
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(3, 3, HINT_WIDTH - 6, canvas.height - 6, 40);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (note.kicker) {
      ctx.fillStyle = accent;
      fitText(ctx, note.kicker, HINT_WIDTH / 2, 44, room, "700", 30);
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 40px ${FONT_STACK}`;
    lines.forEach((line, k) => ctx.fillText(line, HINT_WIDTH / 2, top + 20 + k * 50));
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = `400 30px ${FONT_STACK}`;
    subLines.forEach((line, k) => ctx.fillText(line, HINT_WIDTH / 2, top + 20 + lines.length * 50 + k * 40));
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** "Something went wrong", and what, so it can be reported. */
function makeProblemTexture(message: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = HINT_WIDTH;
  canvas.height = HINT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "rgba(18,18,22,0.9)";
    ctx.beginPath();
    ctx.roundRect(3, 3, HINT_WIDTH - 6, HINT_HEIGHT - 6, 40);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,154,138,0.7)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const room = HINT_WIDTH - 90;
    fitText(ctx, L("Something went wrong, but Seiza kept going", "問題が起きましたが、そのまま続けています"), HINT_WIDTH / 2, 72, room, "600", 40);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    fitText(ctx, message.length > 80 ? `${message.slice(0, 79)}…` : message, HINT_WIDTH / 2, 130, room, "400", 28);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** "Here's how to open the menu", shown once, at the start of a session. */
function makeHintTexture(input: "gaze" | "hands" | "controllers"): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = HINT_WIDTH;
  canvas.height = HINT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "rgba(18,18,22,0.88)";
    ctx.beginPath();
    ctx.roundRect(3, 3, HINT_WIDTH - 6, HINT_HEIGHT - 6, 40);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const room = HINT_WIDTH - 90;
    if (input === "gaze") {
      fitText(ctx, L("Look at Menu, below right, and tap the screen", "右下の「メニュー」を見て画面をタップ"), HINT_WIDTH / 2, 72, room, "600", 44);
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      fitText(ctx, L("Look at any button and tap to press it", "ボタンを見てタップすると押せます"), HINT_WIDTH / 2, 130, room, "400", 36);
    } else if (input === "hands") {
      fitText(ctx, L("Turn your left palm toward you for the menu", "左の手のひらを自分に向けるとメニュー"), HINT_WIDTH / 2, 72, room, "600", 44);
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      fitText(ctx, L("Pinch to press · pinch and hold to teleport · touch keys to play", "つまんで押す・長くつまんでテレポート・鍵盤は指でタッチ"), HINT_WIDTH / 2, 130, room, "400", 36);
    } else {
      fitText(ctx, L("Turn your left palm toward you for the menu", "左の手のひらを自分に向けるとメニュー"), HINT_WIDTH / 2, 72, room, "600", 44);
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      fitText(ctx, L("Or press X to pin it in front of you", "Xボタンで目の前に固定"), HINT_WIDTH / 2, 130, room, "400", 36);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
