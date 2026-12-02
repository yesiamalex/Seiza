// The Moon's rover, drivable: sit in its left seat and W / S (or the arrow
// keys) drive it forward and back, A / D steer; Space gets you out. A
// passenger can ride in the right seat. Everyone else sees it go where its
// driver goes: each of their rovers follows whoever is sitting in its
// driver's seat (the driver's own position and facing, which the room
// already shares), so nothing more is sent. Left alone for a while, it
// drives itself back to where it's parked.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { PlayerState } from "../../../src/multiplayer/types";
import { SEAT_HEIGHT, type Seat } from "../../../src/scene/layout";
import { track } from "../../../src/analytics/track";
import { L, useLang } from "../../../src/i18n/lang";
import { Builder, noRaycast, paint } from "../../seisugbo/client/kit";
import { heightAt, moonObstacles, rover, ROVER_HOME, ROVER_OBSTACLE, WALK_R } from "./moon";

const nav = { navIgnore: true };
const STEEL = "#7d838a";
const DARK = "#2c3038";
const PANEL = "#c9cdd2";
const WHITE = "#e9e7e2";
const ORANGE = "#e07a3f";
/** The seats, in the rover's own frame (x to its left, z ahead): the driver's on the left. */
const SEATS = [
  { id: "moon-rover-l", lx: 0.42, drives: true },
  { id: "moon-rover-r", lx: -0.42, drives: false },
];
const SEAT_LZ = 0.2;
const SEAT_Y = 0.55;
/** What drives it, from any of the three: the keys, the buttons on a phone (RoverPad), a headset's left stick (read each frame). */
export const roverPad = { up: false, down: false, left: false, right: false };
/** Whether you're driving, for the phone's buttons to show. */
let drivingNow = false;
const drivingListeners = new Set<() => void>();
export const isDriving = () => drivingNow;
export function onDrivingChange(listener: () => void) {
  drivingListeners.add(listener);
  return () => drivingListeners.delete(listener);
}
function setDriving(on: boolean) {
  if (on === drivingNow) return;
  drivingNow = on;
  for (const l of drivingListeners) l();
}

/** Wheels, in its own frame. */
const WHEELS: [number, number][] = [-1, 1].flatMap((side) => [-1.1, 0, 1.1].map((lz): [number, number] => [side * 1.0, lz]));
const WHEEL_R = 0.36;
/** Top speeds (m/s) ahead and in reverse, how fast it picks up and brakes, how fast it turns. */
const FAST = 4.2;
const BACK = 1.6;
const ACCEL = 2.2;
const BRAKE = 5;
const TURN = 0.95;
/** Left alone this long (seconds), it goes home, at this pace. */
const IDLE_SECONDS = 45;
const HOMING = 1.6;

/** A point in the rover's frame, in the world, for a pose. */
const toWorld = (pose: { x: number; z: number; heading: number }, lx: number, lz: number): [number, number] => {
  const c = Math.cos(pose.heading);
  const s = Math.sin(pose.heading);
  return [pose.x + lx * c + lz * s, pose.z - lx * s + lz * c];
};

/** The rover's body, built facing +z with its middle at the origin (the wheels are their own, to turn). */
function buildRover() {
  const b = new Builder();
  const lit = new Builder();
  b.box([1.8, 0.2, 3.0], [0, 0.5, 0], STEEL);
  for (const side of [-1, 1]) {
    for (const lz of [-1.1, 0, 1.1]) b.box([0.3, 0.04, 0.8], [side * 1.0, 0.76, lz], ORANGE);
    b.box([0.55, 0.08, 0.55], [side * 0.42, 0.6, SEAT_LZ], "#3a5a8a");
    b.box([0.55, 0.5, 0.08], [side * 0.42, 0.88, -0.08], "#3a5a8a");
  }
  // The dashboard: a console with screens, a hand controller between the seats.
  b.box([1.2, 0.35, 0.3], [0, 0.85, 0.85], DARK, [-0.4, 0, 0]);
  lit.box([0.4, 0.2, 0.02], [0.3, 0.92, 0.72], "#4fd8ff", [-0.4, 0, 0]);
  lit.box([0.4, 0.2, 0.02], [-0.3, 0.92, 0.72], "#7cff9e", [-0.4, 0, 0]);
  b.bar([0.15, 0.6, 0.45], [0.15, 0.85, 0.45], 0.025, DARK);
  b.cylinder(0.04, 0.04, 0.06, [0.15, 0.88, 0.45], ORANGE, undefined, 8);
  // The mast and its dish, a solar wing, a cargo bin of tools behind, a cable reel, headlamps.
  b.bar([0, 0.6, 1.2], [0, 1.9, 1.2], 0.03, STEEL);
  b.cylinder(0.4, 0.05, 0.12, [0, 1.95, 1.2], WHITE, [0.4, 0, 0], 16);
  b.box([1.2, 0.03, 0.7], [0, 1.0, -1.2], "#1d3a6e", [0.3, 0, 0]);
  b.box([1.1, 0.4, 0.6], [0, 0.8, -0.95], PANEL);
  b.bar([-0.3, 1.0, -0.95], [-0.3, 1.35, -0.85], 0.02, ORANGE);
  b.bar([0.25, 1.0, -0.95], [0.35, 1.3, -1.0], 0.02, STEEL);
  b.cylinder(0.18, 0.18, 0.2, [-0.7, 0.75, -1.3], DARK, [0, 0, Math.PI / 2], 14);
  for (const side of [-1, 1]) lit.box([0.16, 0.08, 0.04], [side * 0.6, 0.62, 1.52], "#fff6d8");
  return { body: b.build(), lit: lit.build() };
}

function buildWheel() {
  const b = new Builder();
  // Wire-mesh tyre, a hub, and treads round it.
  b.cylinder(WHEEL_R, WHEEL_R, 0.24, [0, 0, 0], "#4a4d52", [0, 0, Math.PI / 2], 16);
  b.cylinder(0.14, 0.14, 0.26, [0, 0, 0], PANEL, [0, 0, Math.PI / 2], 10);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    b.box([0.26, 0.04, 0.06], [0, Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R], "#2c3038", [a, 0, 0]);
  }
  return b.build();
}

export function Rover({ sit, occupiedSeatId, players, selfId }: { sit?: (seat: Seat) => void; occupiedSeatId: string | null; players: Record<string, PlayerState>; selfId: string | null }) {
  const gl = useThree((s) => s.gl);
  const group = useRef<THREE.Group>(null);
  const wheels = useRef<(THREE.Mesh | null)[]>([]);
  const geometry = useMemo(buildRover, []);
  const wheel = useMemo(buildWheel, []);
  const materials = useMemo(() => ({ body: paint(), lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) }), []);
  useEffect(
    () => () => {
      geometry.body.dispose();
      geometry.lit.dispose();
      wheel.dispose();
      materials.body.dispose();
      materials.lit.dispose();
    },
    [geometry, wheel, materials]
  );
  // Its seats: moving, kept to it every frame.
  const seats = useMemo<(Seat & { drives?: boolean })[]>(
    () => SEATS.map((s) => ({ id: s.id, position: [0, 0, 0], rotationY: 0, label: s.drives ? "Rover: drive with W A S D (Space to get out)" : "Rover seat", moving: true, drives: s.drives })),
    []
  );
  const driving = occupiedSeatId === SEATS[0].id;
  useEffect(() => {
    if (driving) track("rover.drive", "Drove the rover on the Moon");
    setDriving(driving);
    return () => setDriving(false);
  }, [driving]);

  // Keys, while you drive.
  const keys = useRef({ up: false, down: false, left: false, right: false });
  useEffect(() => {
    if (!driving) return;
    const k = keys.current;
    const set = (e: KeyboardEvent, on: boolean) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (e.code === "KeyW" || e.code === "ArrowUp") k.up = on;
      else if (e.code === "KeyS" || e.code === "ArrowDown") k.down = on;
      else if (e.code === "KeyA" || e.code === "ArrowLeft") k.left = on;
      else if (e.code === "KeyD" || e.code === "ArrowRight") k.right = on;
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    const blur = () => Object.assign(k, { up: false, down: false, left: false, right: false });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      blur();
    };
  }, [driving]);

  const playersRef = useRef(players);
  playersRef.current = players;
  /** What's in the way, but not the rover itself, nor the airlocks' doors (it can't fit through those anyway). */
  const solid = useMemo(() => moonObstacles().filter((o) => o !== ROVER_OBSTACLE), []);
  const hits = (x: number, z: number) =>
    Math.hypot(x, z) > WALK_R - 2 ||
    solid.some((o) => {
      if (o.disabled) return false;
      const c = Math.cos(o.rotationY);
      const s = Math.sin(o.rotationY);
      const dx = x - o.x;
      const dz = z - o.z;
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      return Math.abs(lx) < o.halfX + 1.3 && Math.abs(lz) < o.halfZ + 1.3;
    });
  const [hover, setHover] = useState(-1);
  useEffect(() => {
    if (hover < 0) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hover]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const k = keys.current;
    const before = { x: rover.x, z: rover.z };
    let driven = false;
    if (driving) {
      driven = true;
      // A headset's left stick: forward and back, left and right.
      let stickY = 0;
      let stickX = 0;
      const session = gl.xr.getSession();
      if (session) for (const source of session.inputSources) {
        if (source.handedness !== "left" || !source.gamepad) continue;
        const axes = source.gamepad.axes;
        stickX = axes[2] ?? axes[0] ?? 0;
        stickY = axes[3] ?? axes[1] ?? 0;
      }
      const dead = (v: number) => (Math.abs(v) < 0.2 ? 0 : v);
      const throttle = Math.max(-1, Math.min(1, (k.up || roverPad.up ? 1 : 0) - (k.down || roverPad.down ? 1 : 0) - dead(stickY)));
      const want = throttle > 0 ? FAST * throttle : throttle < 0 ? BACK * throttle : 0;
      const rate = Math.sign(want - rover.speed) === Math.sign(rover.speed) || want === 0 ? (want === 0 ? BRAKE : ACCEL) : BRAKE;
      rover.speed += Math.max(-rate * dt, Math.min(rate * dt, want - rover.speed));
      const steer = Math.max(-1, Math.min(1, (k.left || roverPad.left ? 1 : 0) - (k.right || roverPad.right ? 1 : 0) - dead(stickX)));
      rover.heading += steer * TURN * Math.max(-1, Math.min(1, rover.speed / 2)) * dt;
      const nx = rover.x + Math.sin(rover.heading) * rover.speed * dt;
      const nz = rover.z + Math.cos(rover.heading) * rover.speed * dt;
      if (hits(nx, nz)) rover.speed = 0;
      else {
        rover.x = nx;
        rover.z = nz;
      }
    } else {
      // Someone else driving: it goes where they sit, facing as they face.
      const others = Object.entries(playersRef.current).filter(([id]) => id !== selfId);
      const [sx, sz] = toWorld(rover, SEATS[0].lx, SEAT_LZ);
      const driver = others.find(([, p]) => Math.hypot(p.position[0] - sx, p.position[2] - sz) < 1.0 && p.position[1] > heightAt(p.position[0], p.position[2]) + 0.3);
      if (driver) {
        driven = true;
        const p = driver[1];
        const heading = p.rotationY - Math.PI;
        const c = Math.cos(heading);
        const s = Math.sin(heading);
        const x = p.position[0] - (SEATS[0].lx * c + SEAT_LZ * s);
        const z = p.position[2] - (-SEATS[0].lx * s + SEAT_LZ * c);
        const ease = 1 - Math.exp(-10 * dt);
        rover.x += (x - rover.x) * ease;
        rover.z += (z - rover.z) * ease;
        rover.heading += Math.atan2(Math.sin(heading - rover.heading), Math.cos(heading - rover.heading)) * ease;
      }
      rover.speed = 0;
    }
    // Left alone a while: home, at a walk, then turned to how it's parked.
    if (driven) rover.idle = 0;
    else rover.idle += dt;
    if (!driven && rover.idle > IDLE_SECONDS) {
      const dx = ROVER_HOME.x - rover.x;
      const dz = ROVER_HOME.z - rover.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.15) {
        const want = Math.atan2(dx, dz);
        rover.heading += Math.atan2(Math.sin(want - rover.heading), Math.cos(want - rover.heading)) * Math.min(1, 2 * dt);
        const step = Math.min(d, HOMING * dt);
        rover.x += (dx / d) * step;
        rover.z += (dz / d) * step;
      } else rover.heading += Math.atan2(Math.sin(ROVER_HOME.heading - rover.heading), Math.cos(ROVER_HOME.heading - rover.heading)) * Math.min(1, 2 * dt);
    }
    // Into place: on the ground, its wheels turned by how far it went, its seats and its collision with it.
    const ground = heightAt(rover.x, rover.z);
    const g = group.current;
    if (g) {
      g.position.set(rover.x, ground, rover.z);
      g.rotation.y = rover.heading;
    }
    const moved = Math.hypot(rover.x - before.x, rover.z - before.z) * (driving && rover.speed < 0 ? -1 : 1);
    for (const w of wheels.current) if (w) w.rotation.x += moved / WHEEL_R;
    seats.forEach((seat, i) => {
      const [x, z] = toWorld(rover, SEATS[i].lx, SEAT_LZ);
      seat.position[0] = x;
      // Its cushion's top, less a seat's height (where Seiza puts the hips).
      seat.position[1] = ground + SEAT_Y + 0.09 - SEAT_HEIGHT;
      seat.position[2] = z;
      // Facing ahead: an avatar at yaw y faces (−sin y, −cos y).
      seat.rotationY = rover.heading + Math.PI;
      seat.exit = toWorld(rover, Math.sign(SEATS[i].lx) * 1.8, SEAT_LZ);
    });
    ROVER_OBSTACLE.x = rover.x;
    ROVER_OBSTACLE.z = rover.z;
    ROVER_OBSTACLE.rotationY = rover.heading;
    // Someone in it, it's not in your way; empty, it is.
    ROVER_OBSTACLE.disabled = driving || occupiedSeatId === SEATS[1].id;
  }, -0.5);

  return (
    <group ref={group}>
      <mesh geometry={geometry.body} material={materials.body} castShadow receiveShadow raycast={noRaycast} userData={nav} />
      <mesh geometry={geometry.lit} material={materials.lit} raycast={noRaycast} userData={nav} />
      {WHEELS.map(([lx, lz], i) => (
        <mesh
          key={i}
          ref={(m) => {
            wheels.current[i] = m;
          }}
          geometry={wheel}
          material={materials.body}
          position={[lx, WHEEL_R, lz]}
          castShadow
          raycast={noRaycast}
          userData={nav}
        />
      ))}
      {sit &&
        SEATS.map((s, i) => (
          <group key={s.id} position={[s.lx, SEAT_Y + 0.1, SEAT_LZ]}>
            <mesh
              visible={false}
              position={[0, 0.3, 0]}
              userData={nav}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHover(i);
              }}
              onPointerOut={() => setHover(-1)}
              onClick={(e) => {
                e.stopPropagation();
                sit(seats[i]);
              }}
            >
              <boxGeometry args={[0.55, 0.8, 0.6]} />
              <meshBasicMaterial />
            </mesh>
            <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={hover === i} raycast={noRaycast} userData={nav}>
              <circleGeometry args={[0.26, 24]} />
              <meshBasicMaterial color="#ffd9a0" transparent opacity={0.6} depthWrite={false} />
            </mesh>
          </group>
        ))}
    </group>
  );
}

/** On a touch screen, while you drive: hold the arrows to drive and steer, and a button to get out. */
export function RoverPad({ touch, getOut }: { touch: boolean; getOut: () => void }) {
  const driving = useSyncExternalStore(onDrivingChange, isDriving, isDriving);
  useLang();
  // Let go of everything when the pad goes away, so the rover doesn't keep rolling.
  useEffect(() => {
    if (!driving) roverPad.up = roverPad.down = roverPad.left = roverPad.right = false;
  }, [driving]);
  if (!driving || !touch) return null;
  const hold = (key: keyof typeof roverPad) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      roverPad[key] = true;
    },
    onPointerUp: () => (roverPad[key] = false),
    onPointerLeave: () => (roverPad[key] = false),
    onPointerCancel: () => (roverPad[key] = false),
  });
  const pad: React.CSSProperties = { width: 62, height: 62, borderRadius: 14, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(16,18,24,0.72)", color: "#fff", fontSize: 26, touchAction: "none", userSelect: "none" };
  return (
    <div style={{ position: "fixed", left: 0, right: 0, bottom: "calc(env(safe-area-inset-bottom) + 96px)", display: "flex", justifyContent: "space-between", alignItems: "flex-end", padding: "0 16px", pointerEvents: "none", zIndex: 30 }}>
      <div style={{ display: "flex", gap: 10, pointerEvents: "auto" }}>
        <button type="button" aria-label="Steer left" style={pad} {...hold("left")}>◀</button>
        <button type="button" aria-label="Steer right" style={pad} {...hold("right")}>▶</button>
      </div>
      <button type="button" onClick={getOut} style={{ ...pad, width: "auto", height: 44, padding: "0 16px", fontSize: 15, pointerEvents: "auto" }}>
        {L("Get out", "降りる")}
      </button>
      <div style={{ display: "grid", gap: 10, pointerEvents: "auto" }}>
        <button type="button" aria-label="Drive forward" style={pad} {...hold("up")}>▲</button>
        <button type="button" aria-label="Reverse" style={pad} {...hold("down")}>▼</button>
      </div>
    </div>
  );
}
