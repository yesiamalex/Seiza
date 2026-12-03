// The chairlift up Mt. Makiling (lift.ts, the plan; this, what you see): its two stations, three towers,
// the cable, and its chairs, each with a safety bar and footrest that come
// down once it leaves a station. Click a seat on any chair to ride it,
// wherever it is; stand up to get off (you step off where its seat says).
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SEAT_HEIGHT, type Seat } from "../../../src/scene/layout";
import { addMovingSeats } from "../../../src/scene/movingSeats";
import { track } from "../../../src/analytics/track";
import { Builder, canvasTexture, FONT, noRaycast, paint, useDrawDistance, type Vec3 } from "../../seisugbo/client/kit";
import {
  chairAt,
  CHAIRS,
  DECK_HALF,
  DECK_SPANS,
  DECKS,
  DIR,
  exitFor,
  groundAt,
  HANG,
  LENGTH,
  linePoint,
  LOOP,
  poseAtDistance,
  SEAT_OFFSETS,
  seatHeight,
  stationPosts,
  TOWERS,
  WHEEL,
} from "./lift";
import { clock } from "./vehicles";

const STEEL = "#5e6b74";
const DARK = "#2c323b";
const CONCRETE = "#a7a39a";
const CUSHION = "#d9682c";
const RAIL = "#c9cdd2";
/** The line's heading (three.js rotation.y): its +z uphill. */
const HEADING = Math.atan2(DIR[0], DIR[1]);
/** Where the safety bar turns, above and behind the seat. */
const PIVOT: Vec3 = [0, 1.15, -0.3];
/** Raised in a station: swung up over the riders' heads. */
const RAISED = -2.2;

const at = (s: number, side: number, y: number): Vec3 => {
  const [x, z] = linePoint(s, side);
  return [x, y, z];
};

/** The stations, towers, and cable: one geometry. */
function buildLine() {
  const b = new Builder();
  for (const end of ["bottom", "top"] as const) {
    const deck = DECKS[end];
    const [s0, s1] = DECK_SPANS[end];
    const wheelS = end === "bottom" ? 0 : LENGTH;
    const cable = deck + SEAT_HEIGHT + HANG;
    // The deck: a thin pad at the bottom, a plinth set into the slope at the top.
    const depth = end === "bottom" ? 0.2 : 3.2;
    b.box([DECK_HALF * 2, depth, s1 - s0], at((s0 + s1) / 2, 0, deck - depth / 2), CONCRETE, [0, HEADING, 0]);
    // Yellow edges where the chairs come in, as on a real loading line.
    for (const side of [-1, 1]) b.box([0.12, 0.012, s1 - s0 - 0.4], at((s0 + s1) / 2, side * (WHEEL + 0.75), deck + 0.006), "#e8c13a", [0, HEADING, 0]);
    // The bull wheel, on its column, under the roof.
    b.cylinder(0.24, 0.3, cable - deck, at(wheelS, 0, deck + (cable - deck) / 2), STEEL);
    const torus = new THREE.TorusGeometry(WHEEL, 0.07, 6, 36);
    torus.rotateX(Math.PI / 2);
    torus.translate(...at(wheelS, 0, cable));
    b.raw(torus, DARK);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const [x, z] = linePoint(wheelS);
      b.bar([x, cable, z], [x + Math.cos(a) * WHEEL, cable, z + Math.sin(a) * WHEEL], 0.035, STEEL);
    }
    b.box([1.0, 0.55, 1.0], at(wheelS, 0, cable + 0.32), end === "top" ? "#e0a33a" : STEEL, [0, HEADING, 0]);
    // The roof, on four posts.
    const roof = cable + 1.15;
    const posts = stationPosts(end);
    for (const [x, z] of posts) b.bar([x, deck, z], [x, roof, z], 0.07, STEEL);
    const back = end === "bottom" ? -1.9 : LENGTH + 1.9;
    const front = end === "bottom" ? 5.0 : LENGTH - 5.0;
    b.box([2 * (WHEEL + 1.4), 0.14, Math.abs(front - back)], at((back + front) / 2, 0, roof + 0.07), "#3d5a6e", [0, HEADING, 0]);
    // Railings down the deck's outer edges.
    for (const side of [-1, 1]) {
      const edge = side * (DECK_HALF - 0.08);
      b.bar(at(s0 + 0.3, edge, deck + 0.95), at(s1 - 0.3, edge, deck + 0.95), 0.03, RAIL);
      for (let s = s0 + 0.3; s <= s1 - 0.29; s += 1.6) b.bar(at(s, edge, deck), at(s, edge, deck + 0.95), 0.025, RAIL);
    }
  }
  // The attendant's booth by the bottom station.
  b.box([1.4, 2.3, 1.4], at(-0.5, -(DECK_HALF + 0.9), DECKS.bottom + 1.15), "#e9e2d3", [0, HEADING, 0]);
  b.box([1.6, 0.12, 1.6], at(-0.5, -(DECK_HALF + 0.9), DECKS.bottom + 2.36), "#3d5a6e", [0, HEADING, 0]);
  b.box([1.0, 0.7, 0.02], at(-0.5 + 0.71, -(DECK_HALF + 0.9), DECKS.bottom + 1.5), "#9cc7da", [0, HEADING, 0]);
  // The towers: a column, a crossarm, a train of sheaves under each cable.
  for (const t of TOWERS) {
    const cable = seatHeight(t.s) + HANG;
    const ground = groundAt(...linePoint(t.s));
    b.cylinder(0.17, 0.26, cable - ground + 0.6, at(t.s, 0, (cable + ground + 0.4) / 2), STEEL);
    b.box([0.7, 0.3, 0.7], at(t.s, 0, ground + 0.15), CONCRETE, [0, HEADING, 0]);
    b.box([2 * WHEEL + 0.9, 0.2, 0.22], at(t.s, 0, cable + 0.42), STEEL, [0, HEADING, 0]);
    for (const side of [-1, 1]) {
      b.bar(at(t.s, side * WHEEL, cable + 0.32), at(t.s, side * WHEEL, cable + 0.1), 0.04, STEEL);
      b.box([0.16, 0.12, 1.1], at(t.s, side * WHEEL, cable + 0.04), DARK, [0, HEADING, 0]);
    }
    // A ladder up the column's downhill side, in a few rungs.
    for (let y = ground + 0.6; y < cable - 0.2; y += 0.45) b.bar(at(t.s - 0.24, -0.16, y), at(t.s - 0.24, 0.16, y), 0.018, STEEL);
  }
  // The cable, round the whole loop, just above each chair's grip.
  let prev: Vec3 | null = null;
  for (let d = 0; d <= LOOP + 0.01; d += 1) {
    const p = poseAtDistance(d);
    const point: Vec3 = [p.x, p.y + HANG + 0.02, p.z];
    if (prev) b.bar(prev, point, 0.022, "#1f2228", 3);
    prev = point;
  }
  return b.build();
}

/** A chair: seat for two, backrest, armrests, its hanger and grip. Origin at the seat's middle, facing +z. */
function buildChair() {
  const b = new Builder();
  b.box([1.2, 0.07, 0.46], [0, -0.035, 0.02], CUSHION);
  b.box([1.26, 0.05, 0.5], [0, -0.095, 0.02], DARK);
  b.box([1.2, 0.46, 0.06], [0, 0.26, -0.25], CUSHION, [-0.12, 0, 0]);
  b.box([1.26, 0.05, 0.06], [0, 0.5, -0.29], DARK);
  for (const x of [-0.62, 0.62]) {
    b.box([0.05, 0.04, 0.42], [x, 0.22, 0.0], DARK);
    b.bar([x, -0.1, 0.22], [x, 0.22, 0.18], 0.022, DARK);
    b.bar([x, -0.1, -0.22], [x, 0.5, -0.29], 0.025, DARK);
    b.bar([x, 0.5, -0.29], [0, 0.78, -0.32], 0.03, DARK);
  }
  // The hanger, up to the grip on the cable overhead.
  b.bar([0, 0.78, -0.32], [0, HANG - 0.12, 0], 0.035, DARK);
  b.box([0.14, 0.16, 0.42], [0, HANG - 0.04, 0], "#16181c");
  // The bar's hinge.
  b.box([1.1, 0.05, 0.05], PIVOT, DARK);
  return b.build();
}

/** The safety bar and its footrest, from the hinge (lowered: across the riders' laps). */
function buildBar() {
  const b = new Builder();
  for (const x of [-0.5, 0.5]) {
    b.bar([x, 0, 0], [x, -0.73, 0.63], 0.02, RAIL);
    b.bar([x * 0.9, -0.73, 0.63], [x * 0.9, -1.55, 0.76], 0.018, RAIL);
  }
  b.bar([-0.56, -0.73, 0.63], [0.56, -0.73, 0.63], 0.024, RAIL);
  b.bar([-0.5, -1.55, 0.76], [0.5, -1.55, 0.76], 0.022, RAIL);
  return b.build();
}

/** A board on a station's roof: the lift's name, and where it goes. */
function signTexture(ja: string, en: string) {
  return canvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = "#1e3a4f";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e0a33a";
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 56px ${FONT}`;
    ctx.fillText(ja, w / 2, 62, w - 40);
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText(en, w / 2, 122, w - 40);
  });
}

interface ChairSeats {
  seats: Seat[];
}

/** One chair: its frame, its bar, and the click targets on its two seats. */
function Chair({ index, chairGeometry, barGeometry, material, sit, register }: { index: number; chairGeometry: THREE.BufferGeometry; barGeometry: THREE.BufferGeometry; material: THREE.Material; sit?: (seat: Seat) => void; register: (index: number, group: THREE.Group, bar: THREE.Group, spots: (THREE.Mesh | null)[], seats: ChairSeats) => void }) {
  const group = useRef<THREE.Group>(null);
  const bar = useRef<THREE.Group>(null);
  const spots = useRef<(THREE.Mesh | null)[]>([]);
  const [hover, setHover] = useState(-1);
  const seats = useMemo<ChairSeats>(() => ({ seats: SEAT_OFFSETS.map((_, k) => ({ id: `seishore-lift-${index}-${k}`, position: [0, 0, 0], rotationY: 0, label: "Chairlift", moving: true })) }), [index]);
  useEffect(() => {
    if (group.current && bar.current) register(index, group.current, bar.current, spots.current, seats);
  }, [index, register, seats]);
  useEffect(() => {
    if (hover < 0) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hover]);
  return (
    <group ref={group}>
      <mesh geometry={chairGeometry} material={material} castShadow raycast={noRaycast} userData={{ navIgnore: true }} />
      <group ref={bar} position={PIVOT}>
        <mesh geometry={barGeometry} material={material} raycast={noRaycast} userData={{ navIgnore: true }} />
      </group>
      {sit &&
        SEAT_OFFSETS.map((x, k) => (
          <group key={k} position={[x, 0, 0]}>
            <mesh
              ref={(m) => {
                spots.current[k] = m;
              }}
              position={[0, 0.3, 0]}
              visible={false}
              userData={{ navIgnore: true }}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHover(k);
              }}
              onPointerOut={() => setHover(-1)}
              onClick={(e) => {
                e.stopPropagation();
                sit(seats.seats[k]);
                track("lift.ride", "Rode the chairlift");
              }}
            >
              <boxGeometry args={[0.52, 0.8, 0.6]} />
              <meshBasicMaterial />
            </mesh>
            <mesh position={[0, 0.03, 0.02]} rotation={[-Math.PI / 2, 0, 0]} visible={hover === k} raycast={noRaycast} userData={{ navIgnore: true }}>
              <circleGeometry args={[0.24, 24]} />
              <meshBasicMaterial color="#ffd9a0" transparent opacity={0.6} depthWrite={false} />
            </mesh>
          </group>
        ))}
    </group>
  );
}

export function Lift({ sit }: { sit?: (seat: Seat) => void }) {
  const area = useRef<THREE.Group>(null);
  useDrawDistance(area, linePoint(LENGTH / 2), 120);
  const line = useMemo(buildLine, []);
  const chairGeometry = useMemo(buildChair, []);
  const barGeometry = useMemo(buildBar, []);
  const material = useMemo(() => paint(), []);
  const signs = useMemo(() => ({ bottom: signTexture("マキリンリフト", "Makiling chairlift · up to the summit"), top: signTexture("星ショア方面", "Down to Seishore · the chairlift") }), []);
  useEffect(
    () => () => {
      line.dispose();
      chairGeometry.dispose();
      barGeometry.dispose();
      material.dispose();
      signs.bottom.dispose();
      signs.top.dispose();
    },
    [line, chairGeometry, barGeometry, material, signs]
  );

  // Each chair's parts, filled in as they mount, moved every frame.
  const chairs = useRef<({ group: THREE.Group; bar: THREE.Group; spots: (THREE.Mesh | null)[]; seats: ChairSeats } | null)[]>(Array(CHAIRS).fill(null));
  const register = useMemo(
    () => (index: number, group: THREE.Group, bar: THREE.Group, spots: (THREE.Mesh | null)[], seats: ChairSeats) => {
      chairs.current[index] = { group, bar, spots, seats };
    },
    []
  );
  // Its seats move: others sat in them are drawn in them (movingSeats.ts).
  useEffect(() => addMovingSeats(() => chairs.current.flatMap((c) => (c ? c.seats.seats : []))), []);
  // Before the player's rig reads its seat (priority 0), so a rider and their chair move together.
  useFrame(({ clock: frameClock }) => {
    const now = clock();
    const sway = frameClock.elapsedTime;
    for (let i = 0; i < CHAIRS; i++) {
      const c = chairs.current[i];
      if (!c) continue;
      const p = chairAt(i, now);
      c.group.position.set(p.x, p.y, p.z);
      c.group.rotation.set(0.025 * p.bar * Math.sin(sway * 1.1 + i), p.heading, 0);
      c.bar.rotation.x = RAISED * (1 - p.bar);
      const cos = Math.cos(p.heading);
      const sin = Math.sin(p.heading);
      const exit = exitFor(p.x, p.z);
      c.seats.seats.forEach((seat, k) => {
        const off = SEAT_OFFSETS[k];
        seat.position[0] = p.x + off * cos;
        seat.position[1] = p.y - SEAT_HEIGHT;
        seat.position[2] = p.z - off * sin;
        // An avatar at yaw y faces (−sin y, −cos y): facing the way the chair goes.
        seat.rotationY = p.heading + Math.PI;
        seat.exit = exit;
      });
      // Any chair can be clicked, like any seat that moves (a train's, a
      // ride's): you're seated in it wherever it is on the line.
    }
  }, -0.5);

  const signAt = (end: "bottom" | "top") => {
    const s = end === "bottom" ? -1.9 : LENGTH + 1.9;
    const y = DECKS[end] + SEAT_HEIGHT + HANG + 1.15 - 0.32;
    const [x, z] = linePoint(s);
    // Facing out of the station's open end: down the hill at the bottom, up it at the top.
    return { position: [x - DIR[0] * 0.02 * (end === "bottom" ? 1 : -1), y, z - DIR[1] * 0.02 * (end === "bottom" ? 1 : -1)] as Vec3, rotationY: end === "bottom" ? HEADING + Math.PI : HEADING };
  };

  return (
    <group ref={area}>
      <mesh geometry={line} material={material} castShadow receiveShadow raycast={noRaycast} userData={{ navIgnore: true, overheadWhole: true }} />
      {(["bottom", "top"] as const).map((end) => {
        const sign = signAt(end);
        return (
          <mesh key={end} position={sign.position} rotation={[0, sign.rotationY, 0]} raycast={noRaycast} userData={{ navIgnore: true }}>
            <planeGeometry args={[2.6, 0.8]} />
            <meshLambertMaterial map={signs[end]} />
          </mesh>
        );
      })}
      {Array.from({ length: CHAIRS }, (_, i) => (
        <Chair key={i} index={i} chairGeometry={chairGeometry} barGeometry={barGeometry} material={material} sit={sit} register={register} />
      ))}
    </group>
  );
}
