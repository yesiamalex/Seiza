import { useEffect, useRef } from "react";
import { hudPointer } from "../../xr/hud/hudPointer";
import { pinRemote, placePinned, unpinRemote } from "../../multiplayer/remotePins";
import { boardTurn, Combo, getSkateView, loadBest, manualIsHeld, publishSkate, saveBest, SKATE_TRICK_SECONDS, SKATE_TRICKS, takeAsked, type SkateTrick } from "./skeitza";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { boatOnWaves } from "../../scene/beach/seaWaves";
import { warmPrograms } from "../../scene/warmPrograms";
import { addPooledLight, type PooledLightHandle } from "../../scene/LightPool";
import type { VRM } from "@pixiv/three-vrm";
import { sharedOverlay, type PoseOverlay } from "../../xr/body/bodyIk";
import { LOCAL_TRACKING_SOURCE, trackingStore } from "../../xr/body/trackingStore";
import { TRACKING_STALE_MS } from "../../xr/body/trackingWire";
import type { PlayerState } from "../../multiplayer/types";
import { floorHeightAt } from "../../scene/layout";
import { buzz } from "../../xr/controls";
import { drive } from "../../player/drive";
import { getAddonAvatar, LOCAL_AVATAR } from "../avatars";
import { newBodyPose, poseBody, type BodyPose } from "../body";
import { onAddonEvent, sendAddonEvent } from "../bus";
import { disposeTree, feetAndEye, newTrackedHand, poseHands, rigFor, toTrackedHand, type HandTarget } from "../rig";
import { latestReading, sendGradient } from "../sport";
import { skidSound } from "./ride";
import { setFaceCue, type FaceCue } from "../../avatar/useFacialExpressions";
import { trophyEvent } from "../../trophies/trophies";

/** Riders' faces (useFacialExpressions' cues). */
const TRICK_FACE: FaceCue = { happy: 0.8, surprised: 0.3 };
const SKID_FACE: FaceCue = { surprised: 0.6 };
const FAST_FACE: FaceCue = { happy: 0.45 };
import { announceRide, getOffBehind, myPassenger, nearRide, parseExerEvent, passenger, passengers, playBell, releaseBell, remoteRiders, resetRide, ride, rideHitSound, ringBell, setVehicle, startBoatEngine, startEngine, startHorn, startRoll, startRover, type Engine } from "./ride";
import { SEAT_HEIGHT } from "../../scene/layout";
import { skyState } from "../../sky/skyState";
import { ROVER_MID, buildVehicle, gripTarget, RIDE_EYE, riderPose, slopeFactor, TRICKS, VEHICLE_SPECS, type RideMotion, type Vehicle } from "./vehicles";
import { addSeaLamp } from "../../scene/beach/seaLamps";

/** Scratch for reading a rider's yaw each frame (never kept). */
const YAW = new THREE.Euler();

/** Walking speed (PlayerRig's MOVE_SPEED), m/s: rides go a multiple of it. */
const WALK = 3.2;
/** How far ahead the slope is read, metres. */
const SLOPE_AHEAD = 1.5;
/** The right controller's A and B buttons (xr-standard mapping). */
const A_BUTTON = 4;
const B_BUTTON = 5;

/** Getting on or off, or changing rides: each half (the old ride going,
 *  the new one coming) takes this long, seconds. */
const SWAP = 0.3;
/** A moped's engine is heard within this far, metres. */
const ENGINE_RANGE = 28;
/** A bike's or a board's wheels, within this far. */
const ROLL_RANGE = 18;
/** A board clicks over a crack in the paving about this often, metres. */
const CRACK_EVERY = 1.6;
const ease = (g: number) => g * g * (3 - 2 * g);

interface Holder {
  vrm: VRM;
  overlay: PoseOverlay;
  /** The ride shown, which may still be going or coming (grow 0 to 1). */
  vehicle: Vehicle | null;
  grow: number;
  base: number;
  beam: THREE.Mesh | null;
  /** Your own moped's headlight: a light of the lamps' pool (LightPool). */
  lamp: PooledLightHandle | null;
  /** A bangka's headlamp, for the sea to light its waves by. */
  seaLamp: ReturnType<typeof addSeaLamp> | null;
  engine: Engine | null;
  engineAt: number;
  /** A bike's or a board's wheels rolling (startRoll), and when last set. */
  roll: Engine | null;
  rollAt: number;
  /** Off the ground last frame, and since when (seconds), for the pop and the landing. */
  wasAir: boolean;
  airSince: number;
  /** Metres rolled since the last crack in the paving (a board's). */
  rolled: number;
  /** How the ride is going (vehicles.ts's RideMotion), for the body. */
  motion: RideMotion;
  yaw: number | null;
  /** Which trick the next jump does (a skateboard's), by turn, and how far
   *  through it is (seconds): it always finishes, landed or not. */
  trick: number;
  trickT: number;
  /** Skeitza: the trick the board's doing now (anyone's), and a manual. */
  skate: { trick: SkateTrick; t: number } | null;
  manual: boolean;
  /** When it last skidded (performance.now), so a stop skids once. */
  skidAt: number;
  prop: THREE.Group | null;
  wheels: THREE.Object3D[];
  detach: () => void;
  weight: number;
  phase: number;
  last: THREE.Vector3 | null;
  speed: number;
  body: BodyPose;
  hands: { right: HandTarget; left: HandTarget };
  tracked: { right: ReturnType<typeof newTrackedHand>; left: ReturnType<typeof newTrackedHand> };
  /** A boat riding the sea's waves: how far up, bow up, right side up, eased. */
  sea: { heave: number; pitch: number; roll: number };
}

const target = (): HandTarget => ({ pos: [0, 0, 0], blade: [0, 1, 0], fingers: [0, 0, -1], curl: 0.9 });
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const scaleV = new THREE.Vector3();
const turnQ = new THREE.Quaternion();
const waveGoal = { heave: 0, pitch: 0, roll: 0 };
/** A board trick's length, seconds: inside a jump's ~0.65 s in the air. */
const TRICK_TIME = 0.55;

export function ExerLayer({ selfId, players, getSelfPosition, selfSeated }: { selfId: string | null; players: Record<string, PlayerState>; getSelfPosition: () => [number, number, number]; selfSeated: boolean }) {
  const { gl, camera, scene } = useThree();
  const holders = useRef(new Map<string, Holder>()).current;
  const comboRef = useRef(new Combo(loadBest()));
  const comboShownRef = useRef("");
  /** Horns sounding from others, until they let go. */
  const horns = useRef(new Map<string, () => void>()).current;
  const selfIdRef = useRef(selfId);
  selfIdRef.current = selfId;
  const playersRef = useRef(players);
  playersRef.current = players;
  const selfRef = useRef(getSelfPosition);
  selfRef.current = getSelfPosition;
  const seatedRef = useRef(selfSeated);
  seatedRef.current = selfSeated;
  const local = useRef({ last: null as [number, number, number] | null, heading: new THREE.Vector3(0, 0, -1), aWas: false, sentGradientAt: 0, storeAt: 0, speed: 0, gradient: 0, distance: 0, climb: 0, vehicle: null as Vehicle | null, braking: false, bWas: false, vrSpeed: 0, triggerWas: false, triggerOnMenu: false });

  useEffect(() => sendAddonEvent("exer", { k: "hi" }), []);
  // The first moped stalled a frame while its paint compiled: made here
  // in the background as soon as ExerSeiza is on. (Its headlight is one of
  // the lamps' pooled lights, which needs nothing compiled.)
  useEffect(() => {
    void warmPrograms(gl, buildVehicle("moped").root, camera, scene);
  }, [gl, scene, camera]);
  useEffect(
    () =>
      onAddonEvent("exer", (from, data) => {
        const event = parseExerEvent(data);
        if (!event || from === selfIdRef.current) return;
        if (event.k === "hi") {
          if (ride.get().vehicle) announceRide();
          return;
        }
        if (event.k === "lo") {
          remoteRiders.set(from, { vehicle: event.vehicle });
          return;
        }
        if (event.k === "pa") {
          if (event.driver) passengers.set(from, event.driver);
          else passengers.delete(from);
          return;
        }
        if (event.k === "tr" || event.k === "mn") {
          const h = holders.get(from);
          if (h && event.k === "tr") h.skate = { trick: event.trick, t: 0 };
          if (h && event.k === "mn") h.manual = event.on;
          return;
        }
        if (event.k === "off") {
          if (event.id === selfIdRef.current && passenger.get().driver === from) getOffBehind();
          return;
        }
        const stopHorn = horns.get(from);
        horns.delete(from);
        stopHorn?.();
        if (event.k === "hu") return;
        const vehicle = remoteRiders.get(from)?.vehicle;
        const bell = vehicle ? VEHICLE_SPECS[vehicle].bell : null;
        const vrm = getAddonAvatar(from);
        const distance = vrm ? camera.getWorldPosition(v1).distanceTo(vrm.scene.getWorldPosition(v2)) : undefined;
        // A horn sounds until they let go ("hu"); a bell rings out.
        if (bell === "horn") horns.set(from, startHorn(distance));
        else if (bell) playBell(distance);
      }),
    [camera]
  );
  // Sitting down gets off the ride; standing up gets off a ride you're behind.
  useEffect(() => {
    if (selfSeated && ride.get().vehicle) setVehicle(null);
    if (!selfSeated && passenger.get().driver) getOffBehind();
  }, [selfSeated]);
  useEffect(
    () => () => {
      for (const h of holders.values()) release(h);
      holders.clear();
      for (const stop of horns.values()) stop();
      horns.clear();
      resetRide();
    },
    [holders]
  );

  // Whoever rides behind you, put on your ride at the last moment before the
  // frame is drawn: you move after everyone else each frame (the player rig,
  // your avatar), so pinned during the frame they sat where you were a frame
  // ago, and shook behind you as you rode. (A scene's onBeforeRender runs
  // after every frame callback, right before drawing.)
  useEffect(() => {
    const previous = scene.onBeforeRender;
    const late = new THREE.Vector3();
    const lateQ = new THREE.Quaternion();
    scene.onBeforeRender = function (...args) {
      previous.apply(this, args);
      const self = selfIdRef.current;
      if (!self) return;
      for (const [id, driver] of passengers) {
        if (driver !== self || id === self) continue;
        const h = holders.get(LOCAL_AVATAR);
        const spot = h?.vehicle ? BEHIND[h.vehicle] : undefined;
        if (!h?.prop || !spot) continue;
        h.prop.updateWorldMatrix(true, false);
        h.prop.localToWorld(late.set(spot.x, spot.y, spot.z));
        const yaw = new THREE.Euler().setFromQuaternion(h.prop.getWorldQuaternion(lateQ), "YXZ").y + spot.turn;
        pinRemote(id, late.x, late.y - SEAT_HEIGHT, late.z, yaw);
        placePinned(id);
      }
    };
    return () => {
      scene.onBeforeRender = previous;
    };
  }, [scene, holders]);

  /** The back seat, moved with the ride you're behind; and the ride you
   *  could get on behind, and who's behind you, for the HUD. */
  const tendPassengers = () => {
    const mine = passenger.get();
    if (mine.driver && mine.seat && mine.kind) {
      const h = holders.get(mine.driver);
      const spot = BEHIND[mine.kind];
      // The driver gone (left the page, dropped out): off, where you are.
      // Their moped was being taken down with them, and a seat worked out
      // from it for that last frame landed at the world's origin, which
      // carried you there (onto Seisugbo's tatami) before you got off.
      const driverHere = !!playersRef.current[mine.driver];
      // The driver's moped where it is now: their avatar has just moved
      // (RemotePlayers runs first), its matrices not yet updated for it.
      h?.prop?.updateWorldMatrix(true, false);
      if (h?.prop) h.prop.localToWorld(seatAt.set(spot?.x ?? 0, spot?.y ?? 0, spot?.z ?? 0));
      const jumped = Math.hypot(seatAt.x - mine.seat.position[0], seatAt.z - mine.seat.position[2]) > 4;
      if (!driverHere || !h?.prop || !h.prop.parent || h.vehicle !== mine.kind || !spot || jumped) {
        getOffBehind();
      } else {
        const yaw = new THREE.Euler().setFromQuaternion(h.prop.getWorldQuaternion(seatQ), "YXZ").y;
        mine.seat.position[0] = seatAt.x;
        mine.seat.position[1] = seatAt.y - SEAT_HEIGHT;
        mine.seat.position[2] = seatAt.z;
        mine.seat.rotationY = yaw + spot.turn;
      }
    }
    // A ride near enough, with room behind (and you on foot).
    const self = getAddonAvatar(LOCAL_AVATAR);
    let near: { driver: string; kind: Vehicle } | null = null;
    if (self && !ride.get().vehicle && !mine.driver && !seatedRef.current) {
      self.scene.getWorldPosition(v1);
      let best = 2.2;
      for (const [id, r] of remoteRiders) {
        if (!r.vehicle || !BEHIND[r.vehicle] || [...passengers.values()].includes(id)) continue;
        const vrm = getAddonAvatar(id);
        if (!vrm) continue;
        const d = vrm.scene.getWorldPosition(v2).distanceTo(v1);
        if (d < best) {
          best = d;
          near = { driver: id, kind: r.vehicle };
        }
      }
    }
    if (nearRide.get().driver !== (near?.driver ?? null)) nearRide.set(near ? { driver: near.driver, name: playersRef.current[near.driver]?.displayName ?? "", kind: near.kind } : { driver: null, name: "", kind: null });
    // Everyone else riding along, on their driver's ride as drawn here.
    for (const id of pinned) if (!passengers.has(id)) {
      unpinRemote(id);
      pinned.delete(id);
    }
    for (const [id, driver] of passengers) {
      if (id === selfIdRef.current) continue;
      const h = holders.get(driver === selfIdRef.current ? LOCAL_AVATAR : driver);
      const spot = h?.vehicle ? BEHIND[h.vehicle] : undefined;
      if (!h?.prop || !spot) continue;
      h.prop.updateWorldMatrix(true, false);
      h.prop.localToWorld(seatAt.set(spot.x, spot.y, spot.z));
      const yaw = new THREE.Euler().setFromQuaternion(h.prop.getWorldQuaternion(seatQ), "YXZ").y + spot.turn;
      pinRemote(id, seatAt.x, seatAt.y - SEAT_HEIGHT, seatAt.z, yaw);
      pinned.add(id);
    }
    const behindMe = [...passengers].find(([, d]) => d === selfIdRef.current)?.[0] ?? null;
    if (myPassenger.get().id !== behindMe) myPassenger.set({ id: behindMe, name: behindMe ? playersRef.current[behindMe]?.displayName ?? "" : "" });
  };

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const frame = state.clock.elapsedTime;
    const me = ride.get();
    const l = local.current;
    // A new ride (or getting off) starts the counts again.
    if (me.vehicle !== l.vehicle) {
      l.vehicle = me.vehicle;
      l.speed = l.gradient = l.distance = l.climb = 0;
    }

    // --- this visitor's ride: speed, distance, the slope ahead ----------------------
    const at = selfRef.current();
    if (l.last && me.vehicle) {
      const dx = at[0] - l.last[0];
      const dz = at[2] - l.last[2];
      const step = Math.hypot(dx, dz);
      if (step < 2) {
        l.speed += (step / Math.max(dt, 1e-3) - l.speed) * (1 - Math.exp(-6 * dt));
        l.distance += step;
        l.climb += Math.max(0, at[1] - l.last[1]);
        if (step > 1e-3) l.heading.set(dx / step, 0, dz / step);
      }
    } else l.speed = 0;
    l.last = at;
    if (me.vehicle) {
      const here = floorHeightAt(at[0], at[2]);
      const ahead = floorHeightAt(at[0] + l.heading.x * SLOPE_AHEAD, at[2] + l.heading.z * SLOPE_AHEAD);
      l.gradient += ((ahead - here) / SLOPE_AHEAD - l.gradient) * (1 - Math.exp(-3 * dt));
      drive.scale = VEHICLE_SPECS[me.vehicle].speed * slopeFactor(me.vehicle, l.gradient);
      drive.ease = VEHICLE_SPECS[me.vehicle].ease;
      drive.turn = VEHICLE_SPECS[me.vehicle].turn;
      drive.noJump = me.vehicle === "boat";
      // A smart trainer (SportSeiza) sets the speed itself, and hears the slope.
      const reading = latestReading();
      drive.cruise = reading?.speed ?? 0;
      if (frame - l.sentGradientAt > 1) {
        l.sentGradientAt = frame;
        sendGradient(Math.round(l.gradient * 1000) / 10);
      }
      // The panel's numbers, five times a second.
      if (frame - l.storeAt > 0.2) {
        l.storeAt = frame;
        ride.set((s) => ({ ...s, speed: l.speed, gradient: l.gradient, distance: l.distance, climb: l.climb }));
      }
    } else if (l.distance) {
      l.distance = l.climb = l.gradient = 0;
    }

    // --- in a headset: the right trigger rides on, the left brakes, A rings ---------
    const session = gl.xr.getSession();
    if (session && me.vehicle) {
      let trigger = 0;
      let brake = 0;
      let a = false;
      let b = false;
      for (const s of session.inputSources) {
        if (!s.gamepad) continue;
        if (s.handedness === "left") brake = s.gamepad.buttons[0]?.value ?? 0;
        if (s.handedness !== "right") continue;
        trigger = s.gamepad.buttons[0]?.value ?? 0;
        // A pull on the menu presses its button, not the throttle, to its release.
        if (trigger > 0.5 && !l.triggerWas && hudPointer.over) l.triggerOnMenu = true;
        if (trigger <= 0.5) l.triggerOnMenu = false;
        l.triggerWas = trigger > 0.5;
        if (l.triggerOnMenu || hudPointer.over) trigger = 0;
        a = !!s.gamepad.buttons[A_BUTTON]?.pressed;
        b = !!s.gamepad.buttons[B_BUTTON]?.pressed;
      }
      // B gets off.
      if (b && !l.bWas) {
        l.bWas = true;
        setVehicle(null);
        buzz(gl, "right", 0.3, 40);
        return;
      }
      l.bWas = b;
      // A rings the bell, or sounds the horn while held.
      if (a && !l.aWas) {
        ringBell();
        buzz(gl, "right", 0.2, 30);
      }
      if (!a && l.aWas) releaseBell();
      l.aWas = a;
      const world = trackingStore.getLocalWorld();
      const origin = gl.xr.getCamera().parent;
      // The brake stops everything, a smart trainer's speed included.
      const braking = brake > 0.5;
      if (braking && !l.braking) buzz(gl, "left", 0.25, 40);
      l.braking = braking;
      // Speed builds while the trigger's held and fades when it's let go
      // (the brake stops much sooner), as on a screen (PlayerRig).
      const want = braking ? 0 : drive.cruise > 0 ? drive.cruise : trigger > 0.5 ? WALK * drive.scale : 0;
      l.vrSpeed += (want - l.vrSpeed) * (1 - Math.exp(-(braking ? drive.ease * 4 : drive.ease) * dt));
      if (l.vrSpeed < 0.02) l.vrSpeed = 0;
      const speed = l.vrSpeed;
      if (speed > 0 && world && origin && !seatedRef.current) {
        // Along where you face, level; the walls still have their say
        // (PlayerRig corrects the head against them every frame).
        v1.set(0, 0, -1).applyQuaternion(world.head.quaternion).setY(0);
        if (v1.lengthSq() > 1e-6) origin.position.addScaledVector(v1.normalize(), speed * dt);
      }
    }

    // --- Skeitza: your own tricks, and the combo they make (skeitza.ts) --------------
    const skate = (h: Holder, airborne: boolean, step: number) => {
      const combo = comboRef.current;
      const asked = takeAsked();
      if (h.vehicle !== "skateboard") {
        if (combo.tricks.length || combo.current) combo.reset();
        if (h.manual) h.manual = false;
        return;
      }
      const begin = (trick: SkateTrick) => {
        h.skate = { trick, t: 0 };
        sendAddonEvent("exer", { k: "tr", t: trick });
      };
      for (const trick of asked) {
        const started = combo.ask(trick, airborne);
        if (started) begin(started);
      }
      const manual = manualIsHeld() && !airborne && h.speed > 0.5;
      if (manual !== h.manual) {
        h.manual = manual;
        sendAddonEvent("exer", { k: "mn", v: manual ? 1 : 0 });
      }
      const { started, result } = combo.step(step, airborne, manual);
      if (started) begin(started);
      if (result?.kind === "landed") {
        if (result.best) saveBest(result.score);
        trophyEvent("skate.landed", { n: result.score });
      }
      // To the HUD only when something it shows has changed.
      const shownNow = [combo.tricks.join(","), combo.current, combo.manuals, Math.round(combo.manualSeconds * 4), result?.kind ?? ""].join("|");
      if (shownNow !== comboShownRef.current || result) {
        comboShownRef.current = shownNow;
        const previous = getSkateView();
        publishSkate({
          tricks: [...combo.tricks],
          manual: combo.manuals,
          points: combo.points,
          multiplier: combo.multiplier,
          current: combo.current,
          best: combo.best,
          result: result ?? previous.result,
          resultAt: result ? performance.now() : previous.resultAt,
        });
      }
    };

    // --- every rider's ride under them, and how they sit on it ----------------------
    const seen = new Set<string>();
    const tend = (key: string, vehicle: Vehicle | null) => {
      const vrm = getAddonAvatar(key);
      if (!vrm) return;
      const rig = rigFor(vrm);
      seen.add(key);
      let h = holders.get(key);
      if (h && h.vrm !== vrm) {
        release(h);
        holders.delete(key);
        h = undefined;
      }
      if (!h) {
        h = { vrm, overlay: sharedOverlay(vrm, frame), vehicle: null, grow: 0, base: 1, beam: null, lamp: null, seaLamp: null, engine: null, engineAt: 0, roll: null, rollAt: 0, wasAir: false, airSince: 0, rolled: 0, motion: { t: 0, speed: 0, turn: 0, air: 0, aloft: 0, stopped: 0, backing: 0, backPhase: 0 }, yaw: null, trick: 0, trickT: 0, skate: null, manual: false, skidAt: 0, prop: null, wheels: [], detach: () => {}, weight: 0, phase: 0, last: null, speed: 0, body: newBodyPose(), hands: { right: target(), left: target() }, tracked: { right: newTrackedHand(), left: newTrackedHand() }, sea: { heave: 0, pitch: 0, roll: 0 } };
        holders.set(key, h);
      }
      h.overlay = sharedOverlay(vrm, frame);
      // A change of ride: the old one shrinks away (and the rider eases off
      // it), then the new one grows in under them.
      if (vehicle !== h.vehicle && h.vehicle && h.grow > 0) h.grow = Math.max(0, h.grow - dt / SWAP);
      // Not until the avatar is in the scene (VrmAvatar shows it once its
      // shaders are ready, a moment after it loads): taken as done before,
      // the ride was never built, and others never saw you in your bangka.
      else if (vehicle !== h.vehicle && vehicle && (!rig || !vrm.scene.parent)) {
        // Next frame.
      } else if (vehicle !== h.vehicle) {
        dropProp(h);
        h.vehicle = vehicle;
        h.grow = 0;
        const anchor = vrm.scene.parent;
        if (vehicle && rig && anchor) {
          const built = buildVehicle(vehicle);
          // It moves with its rider every frame: no real shadow (see VrmAvatar's blob), a soft one of its own if it has one.
          built.root.traverse((o) => (o.castShadow = false));
          h.base = feetAndEye(rig, v1) / RIDE_EYE / anchor.getWorldScale(scaleV).y;
          anchor.add(built.root);
          h.prop = built.root;
          h.wheels = built.wheels;
          h.beam = (built.root.getObjectByName("beam") as THREE.Mesh | undefined) ?? null;
          // Your own moped's headlight: one of the lamps' pooled lights
          // (LightPool), not a light of its own (a light more in the scene
          // recompiled every lit material's shader, over a second's stall
          // as you got on). Low and a few steps ahead, where its beam meets
          // the road; everyone's, not only yours: the pool's four lights
          // go to whichever fixtures matter most to your view, so a room of
          // riders costs no more to draw than one.
          if (vehicle === "moped") {
            const at = new THREE.Object3D();
            at.position.set(0, 1.1, -2.6);
            built.root.add(at);
            h.lamp = addPooledLight(at, "#fff2d0", 12);
          }
          // A bangka's lamp the same way: out past its bow (its rider sits
          // at the stern, the bow a good 3 m on), over the water you're
          // heading into, warmer than a moped's. On the boat, so it rides
          // the waves with it. Everyone's, as a moped's is.
          if (vehicle === "boat") {
            const at = new THREE.Object3D();
            at.position.set(0, 1.0, -4.3);
            built.root.add(at);
            h.lamp = addPooledLight(at, "#ffe2b0", 13);
            // And on the water itself, from its glass.
            const lens = built.root.getObjectByName("lens");
            if (lens) h.seaLamp = addSeaLamp(lens);
          }
          const root = built.root;
          h.detach = () => anchor.remove(root);
        }
      } else if (h.grow < 1) h.grow = Math.min(1, h.grow + dt / SWAP);
      const shown = ease(h.grow);
      if (h.prop) h.prop.scale.setScalar(h.base * Math.max(0.001, shown));
      const night = skyState.night ?? 0;
      if (h.beam) (h.beam.material as THREE.MeshBasicMaterial).opacity = (0.04 + 0.22 * night) * shown;
      if (h.seaLamp) h.seaLamp.power = (0.08 + 0.92 * night) * shown;
      if (h.lamp) h.lamp.intensity = (1.5 + 10.5 * night) * shown;
      // A moped's engine, heard nearby, putting along faster as it goes.
      const distance = camera.getWorldPosition(v1).distanceTo(vrm.scene.getWorldPosition(v2));
      if ((h.vehicle === "moped" || h.vehicle === "rover" || h.vehicle === "boat") && distance < ENGINE_RANGE) {
        // (The rover hums through the suit; the bangka puts along on the water.)
        h.engine ??= h.vehicle === "rover" ? startRover() : h.vehicle === "boat" ? startBoatEngine() : startEngine();
        if (h.engine && frame - h.engineAt > 0.1) {
          h.engineAt = frame;
          h.engine.set(h.speed, shown * (1 - distance / ENGINE_RANGE));
        }
      } else if (h.engine) {
        h.engine.stop();
        h.engine = null;
      }
      // A bike's or a board's wheels on the ground, nearby.
      const rolls = h.vehicle === "bike" || h.vehicle === "skateboard";
      if (rolls && distance < ROLL_RANGE) {
        h.roll ??= startRoll(h.vehicle as "bike" | "skateboard");
        if (h.roll && frame - h.rollAt > 0.08) {
          h.rollAt = frame;
          h.roll.set(h.speed, h.wasAir ? 0 : shown * (1 - distance / ROLL_RANGE));
        }
      } else if (h.roll) {
        h.roll.stop();
        h.roll = null;
      }
      // How far it went, for the wheels and the pedals.
      const p = vrm.scene.getWorldPosition(v2);
      const mx = h.last ? p.x - h.last.x : 0;
      const mz = h.last ? p.z - h.last.z : 0;
      const step = Math.hypot(mx, mz);
      h.last = (h.last ?? new THREE.Vector3()).copy(p);
      // Which way it's going along itself (ahead is -z, turned by its yaw):
      // pushed backward, the wheels turn back and the pedals rest.
      const facing = YAW.setFromQuaternion((vrm.scene.parent ?? vrm.scene).getWorldQuaternion(turnQ), "YXZ").y;
      const ahead = step > 1e-4 ? (-mx * Math.sin(facing) - mz * Math.cos(facing)) / step : 1;
      const backward = ahead < -0.5;
      const wasSpeed = h.speed;
      if (step < 2 && h.vehicle) {
        h.speed += (step / Math.max(dt, 1e-3) - h.speed) * (1 - Math.exp(-6 * dt));
        for (const w of h.wheels) w.rotation.x -= (backward ? -step : step) / (w.userData.wheel as number);
        // A crank turn every 4.4 m, as a real bike is geared (about 80 rpm at a
        // ride's speed): faster read as backward, the wagon-wheel effect.
        if (!backward) h.phase += step / 0.7;
        else h.motion.backPhase = ((h.motion.backPhase ?? 0) + step / 0.45) % 1;
      }
      h.motion.backing! += ((backward && h.speed < 1.5 ? 1 : 0) - h.motion.backing!) * (1 - Math.exp(-6 * dt));
      // A hard stop from speed skids: heard from anyone's ride, where it is.
      if (h.vehicle && wasSpeed > 1.5 && (wasSpeed - h.speed) / dt > 3 && performance.now() - h.skidAt > 700) {
        h.skidAt = performance.now();
        skidSound(h.vehicle, wasSpeed, camera.getWorldPosition(v1).distanceTo(p));
      }
      const source = key === LOCAL_AVATAR ? LOCAL_TRACKING_SOURCE : key;
      const sample = trackingStore.get(source);
      const inHeadset = sample !== null && performance.now() - sample.receivedAt < TRACKING_STALE_MS;
      const seated = key === LOCAL_AVATAR ? seatedRef.current : !!playersRef.current[key]?.posture;
      h.weight += ((h.vehicle && !inHeadset && !seated ? shown : 0) - h.weight) * (1 - Math.exp(-12 * dt));
      // How it's going: how fast it turns (from the rider's heading), and
      // whether it's off the ground (a jump), for the body and the ride.
      const m = h.motion;
      m.t = frame;
      m.speed = h.speed;
      const anchorYaw = YAW.setFromQuaternion((vrm.scene.parent ?? vrm.scene).getWorldQuaternion(turnQ), "YXZ").y;
      if (h.yaw !== null) m.turn += (Math.atan2(Math.sin(anchorYaw - h.yaw), Math.cos(anchorYaw - h.yaw)) / Math.max(dt, 1e-3) - m.turn) * (1 - Math.exp(-5 * dt));
      h.yaw = anchorYaw;
      const airborne = p.y - floorHeightAt(p.x, p.z) > 0.15;
      if (airborne) m.air += dt;
      else m.air = 0;
      // Leaving the ground and coming down: a board's pop and landing, a bike's thump.
      if (h.vehicle && h.vehicle !== "moped" && airborne !== h.wasAir) {
        const heard = distance < ROLL_RANGE + 6 ? distance : undefined;
        if (heard !== undefined) {
          if (airborne && h.vehicle === "skateboard") rideHitSound("skateboard", "pop", 1, heard);
          else if (!airborne && frame - h.airSince > 0.12) rideHitSound(h.vehicle, "land", (frame - h.airSince) / 0.6, heard);
        }
        h.airSince = frame;
      }
      h.wasAir = airborne;
      if (key === LOCAL_AVATAR) skate(h, airborne, dt);
      if (h.skate) {
        h.skate.t += dt;
        if (h.skate.t >= SKATE_TRICK_SECONDS) h.skate = null;
      }
      // A board over the paving's cracks, now and then.
      if (h.vehicle === "skateboard" && !airborne && h.speed > 1) {
        h.rolled += h.speed * dt;
        if (h.rolled > CRACK_EVERY) {
          h.rolled = 0;
          if (distance < ROLL_RANGE) rideHitSound("skateboard", "crack", 1, distance);
        }
      }
      // Eased, so the body goes into a tuck or puts a foot down gradually.
      m.aloft! += ((airborne ? 1 : 0) - m.aloft!) * (1 - Math.exp(-7 * dt));
      m.stopped! += ((h.speed < 0.3 ? 1 : 0) - m.stopped!) * (1 - Math.exp(-4 * dt));
      // A trick runs its whole course once begun, then the next jump does the next one.
      // (A board's tricks are Skeitza's, chosen: see skate() above.)
      if (h.vehicle !== "skateboard" && (airborne || h.trickT > 0)) h.trickT += dt;
      if (h.trickT >= TRICK_TIME) {
        h.trickT = 0;
        h.trick = (h.trick + 1) % TRICKS.length;
      }
      // The face: thrilled in a trick, startled by a skid, smiling at speed.
      setFaceCue(vrm, "exer", !h.vehicle ? null : h.trickT > 0 || h.skate ? TRICK_FACE : performance.now() - h.skidAt < 900 ? SKID_FACE : h.speed > 4 ? FAST_FACE : null);
      if (h.prop) {
        // The ride banks into a turn, a bike most; a board does its trick.
        const bank = Math.max(-0.35, Math.min(0.35, m.turn * (h.vehicle === "bike" ? 0.12 : h.vehicle === "moped" ? 0.08 : h.vehicle === "rover" ? 0.02 : h.vehicle === "boat" ? 0.04 : 0.1))) * Math.min(1, h.speed / 3);
        h.prop.rotation.set(0, 0, bank);
        h.prop.position.y = 0;
        if (h.vehicle === "skateboard" && h.skate) {
          const k = Math.min(1, h.skate.t / SKATE_TRICK_SECONDS);
          const turn = boardTurn(h.skate.trick, k);
          h.prop.rotation.z += turn.roll;
          h.prop.rotation.y = turn.yaw;
          h.prop.position.y = 0.06 * Math.sin(Math.PI * k);
        } else if (h.vehicle === "skateboard" && h.manual) h.prop.rotation.x = 0.22;
        // A bangka rides the waves drawn round it (seaWaves.ts): up and down
        // with the water under its middle, bow and stern with the slope,
        // and a little side to side (the outriggers steady it), eased as a
        // heavy hull is. It sat on the flat sea while the waves rose through
        // it, and showed the sea inside. Only the boat and its rider's body
        // move: the view (first person, a headset) stays level, so the
        // horizon holds still and nobody's made seasick.
        if (h.vehicle === "boat") {
          const parent = h.prop.parent;
          vrm.scene.getWorldPosition(v1);
          (parent ?? vrm.scene).getWorldQuaternion(turnQ);
          const fx = -2 * (turnQ.x * turnQ.z + turnQ.w * turnQ.y);
          const fz = -(1 - 2 * (turnQ.x * turnQ.x + turnQ.y * turnQ.y));
          const fl = Math.hypot(fx, fz) || 1;
          const ax = fx / fl;
          const az = fz / fl;
          const goal = boatOnWaves(v1.x, v1.z, ax, az, waveGoal);
          const ease = 1 - Math.exp(-3 * dt);
          h.sea.heave += (goal.heave - h.sea.heave) * ease;
          h.sea.pitch += (goal.pitch - h.sea.pitch) * ease;
          h.sea.roll += (goal.roll - h.sea.roll) * ease;
          const s = parent ? parent.getWorldScale(scaleV).y : 1;
          h.prop.position.y = h.sea.heave / (s || 1);
          h.prop.rotation.x = h.sea.pitch;
          h.prop.rotation.z += h.sea.roll;
        }
      }
      if (!rig || !h.vehicle || h.weight < 0.01) return;
      // Pedals turn only while moving; standing still, feet rest level.
      const skateMove = h.skate ? SKATE_TRICKS[h.skate.trick].move : null;
      riderPose(h.vehicle, h.speed > 0.2 ? h.phase : Math.PI / 2, h.body, m, h.vehicle === "skateboard" ? (skateMove === "grab" ? "grab" : "kickflip") : TRICKS[h.trick]);
      // A manual: weight back over the tail.
      if (h.vehicle === "skateboard" && h.manual) h.body.lean -= 0.12;
      // Sat in a boat, the body goes with it on the waves (its view doesn't).
      if (h.vehicle === "boat") {
        h.body.drop -= h.sea.heave;
        h.body.tilt += h.sea.roll;
        h.body.lean -= h.sea.pitch * 0.8;
      }
      poseBody(rig, h.overlay, h.body, h.weight, h.weight);
      const right = gripTarget(h.vehicle, "right", h.hands.right);
      const left = gripTarget(h.vehicle, "left", h.hands.left);
      if (right && left) poseHands(rig, h.overlay, toTrackedHand("right", right, h.tracked.right), toTrackedHand("left", left, h.tracked.left), h.weight);
    };
    tend(LOCAL_AVATAR, me.vehicle);
    tendPassengers();
    for (const [id, r] of remoteRiders) if (r.vehicle || holders.has(id)) tend(id, r.vehicle);
    for (const [key, h] of holders)
      if (!seen.has(key)) {
        release(h);
        holders.delete(key);
      }
  }, -0.35);

  return null;
}

function dropProp(h: Holder) {
  h.detach();
  if (h.prop) disposeTree(h.prop);
  h.prop = null;
  h.wheels = [];
  h.beam = null;
  h.lamp?.remove();
  h.lamp = null;
  h.seaLamp?.remove();
  h.seaLamp = null;
  h.detach = () => {};
}

/** Where a passenger sits, in a ride's own frame (metres, for its 1.55 m
 *  rider; -z ahead): side-saddle on a bike's carrier facing right, as in
 *  so many anime ride-homes, or astride behind on a moped. */
const BEHIND: Partial<Record<Vehicle, { x: number; y: number; z: number; turn: number }>> = {
  bike: { x: 0.12, y: 0.8, z: 0.44, turn: -Math.PI / 2 },
  moped: { x: 0, y: 0.76, z: 0.52, turn: 0 },
  // The rover's other bucket seat, beside the driver.
  rover: { x: ROVER_MID * 2, y: 0.7, z: 0.12, turn: 0 },
  // The bangka's forward thwart, facing ahead.
  boat: { x: 0, y: 0.32, z: -1.25, turn: 0 },
};
const seatAt = new THREE.Vector3();
/** Remote passengers this client has pinned to a seat (remotePins.ts). */
const pinned = new Set<string>();
const seatQ = new THREE.Quaternion();

function release(h: Holder) {
  h.overlay.restore();
  setFaceCue(h.vrm, "exer", null);
  dropProp(h);
  h.engine?.stop();
  h.engine = null;
  h.roll?.stop();
  h.roll = null;
}
