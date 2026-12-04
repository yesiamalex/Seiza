// The chairlift up Mt. Makiling (plan.ts, the plan; this, what you see): its two stations, three towers,
// the cable, and its chairs, each with a safety bar and footrest that come
// down once it leaves a station. Click a seat on any chair to ride it,
// wherever it is; stand up to get off (you step off where its seat says).
// In every built-in world the mountain stands in (Scene.tsx), with its
// collision, its stations' floors and its clearing through the forest
// (layout's shared scenery). After dark its stations are lit, and a string
// of fairy lights runs the cable and up each tower: one mesh, no lights.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SEAT_HEIGHT, setSharedScenery, type Seat } from "../layout";
import { PooledLight } from "../LightPool";
import { addMovingSeats } from "../movingSeats";
import { track } from "../../analytics/track";
import { Builder, canvasTexture, FONT, lampNeed, noRaycast, paint, useDrawDistance, type Vec3 } from "../kit";
import {
  BOOTH,
  chairAt,
  XMAS_TREE,
  CHAIRS,
  DECK_HALF,
  DECK_SPANS,
  DECKS,
  DIR,
  exitFor,
  groundAt,
  HANG,
  HEADING,
  LENGTH,
  liftClearings,
  liftFloors,
  liftObstacles,
  linePoint,
  LOOP,
  poseAtDistance,
  SEAT_OFFSETS,
  seatHeight,
  stationPosts,
  TOWERS,
  WHEEL,
} from "./plan";
import { clock, frameClock } from "../rideClock";

const STEEL = "#5e6b74";
const DARK = "#2c323b";
const CONCRETE = "#a7a39a";
const CUSHION = "#d9682c";
const RAIL = "#c9cdd2";
const ORANGE = "#e0a33a";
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
    const span = Math.abs(front - back);
    const mid = (back + front) / 2;
    const halfW = WHEEL + 1.4;
    b.box([2 * halfW, 0.14, span], at(mid, 0, roof + 0.07), "#3d5a6e", [0, HEADING, 0]);
    // A fascia round the roof in the line's orange, the soffit pale under it.
    for (const side of [-1, 1]) b.box([0.08, 0.34, span + 0.08], at(mid, side * (halfW + 0.04), roof + 0.04), ORANGE, [0, HEADING, 0]);
    for (const edge of [back, front]) b.box([2 * halfW + 0.16, 0.34, 0.08], at(edge + Math.sign(edge - mid) * 0.04, 0, roof + 0.04), ORANGE, [0, HEADING, 0]);
    b.box([2 * halfW - 0.06, 0.02, span - 0.06], at(mid, 0, roof - 0.01), "#ece7da", [0, HEADING, 0]);
    // A timber windbreak across the back, behind the wheel, up to the roof:
    // boards, and battens over their joints.
    const wallS = back + Math.sign(back - mid) * 0.1;
    const wallH = roof + 0.2 - deck;
    b.box([2 * halfW, wallH, 0.08], at(wallS, 0, deck + wallH / 2), "#7a5232", [0, HEADING, 0]);
    for (let k = -6; k <= 6; k++) b.box([0.035, wallH, 0.11], at(wallS, k * (halfW / 6.3), deck + wallH / 2), "#5e3d24", [0, HEADING, 0]);
    // Railings down the deck's outer edges.
    for (const side of [-1, 1]) {
      const edge = side * (DECK_HALF - 0.08);
      b.bar(at(s0 + 0.3, edge, deck + 0.95), at(s1 - 0.3, edge, deck + 0.95), 0.03, RAIL);
      for (let s = s0 + 0.3; s <= s1 - 0.29; s += 1.6) b.bar(at(s, edge, deck), at(s, edge, deck + 0.95), 0.025, RAIL);
    }
  }
  // The attendant's booth by the bottom station.
  b.box([BOOTH.size, 2.3, BOOTH.size], at(BOOTH.s, BOOTH.side, DECKS.bottom + 1.15), "#e9e2d3", [0, HEADING, 0]);
  b.box([BOOTH.size + 0.2, 0.12, BOOTH.size + 0.2], at(BOOTH.s, BOOTH.side, DECKS.bottom + 2.36), "#3d5a6e", [0, HEADING, 0]);
  // (Its window is lit: buildGlow.)
  b.box([1.6, 0.06, 1.6], at(BOOTH.s, BOOTH.side, DECKS.bottom + 2.28), ORANGE, [0, HEADING, 0]);
  // The Christmas tree, on the ground across from the booth: three tiers on a trunk, in a planter.
  {
    const [tx, tz] = linePoint(XMAS_TREE.s, XMAS_TREE.side);
    const g = groundAt(tx, tz);
    b.box([0.7, 0.35, 0.7], [tx, g + 0.175, tz], "#8a3b2f", [0, HEADING, 0]);
    b.cylinder(0.09, 0.11, 0.5, [tx, g + 0.55, tz], "#5e3d24");
    for (const [y, r, h] of [
      [0.75, 1.0, 1.3],
      [1.45, 0.78, 1.1],
      [2.05, 0.52, 0.95],
    ]) b.cylinder(0, r, h, [tx, g + y + h / 2, tz], "#2c6a3c", undefined, 12);
  }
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

/** Where each station's lamps are: set in the soffit, two either side of the chairs' way. */
const STATION_LAMPS: Vec3[] = (["bottom", "top"] as const).flatMap((end) => {
  const roof = DECKS[end] + SEAT_HEIGHT + HANG + 1.15;
  const along = end === "bottom" ? [0.4, 3.6] : [LENGTH - 0.4, LENGTH - 3.6];
  return along.flatMap((s) => [-1, 1].map((side) => at(s, side * (WHEEL + 0.95), roof - 0.025)));
});

/** A soft round glow, for a fairy light seen from anywhere and a lamp's pool on the deck. */
function glowTexture() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.18, "rgba(255,255,255,0.85)");
    g.addColorStop(0.45, "rgba(255,255,255,0.22)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** What glows after dark: the stations' lamps and the booth's window (lit
 *  faces), and the fairy lights: down the cable, round each tower, along the
 *  stations' eaves and the booth's, spiralling the tree, in two sets that
 *  twinkle in turn. Each light a point with a soft halo, one draw a set. */
function buildGlow() {
  const lamps = new Builder();
  for (const p of STATION_LAMPS) lamps.box([0.7, 0.03, 0.26], p, "#fff3d6", [0, HEADING, 0]);
  lamps.box([1.0, 0.7, 0.02], at(BOOTH.s + BOOTH.size / 2 + 0.012, BOOTH.side, DECKS.bottom + 1.5), "#ffe2a8", [0, HEADING, 0]);
  const sets = [
    { position: [] as number[], color: [] as number[] },
    { position: [] as number[], color: [] as number[] },
  ];
  const palette = ["#ff3b3b", "#ffc93b", "#3bff7a", "#3ba8ff", "#fff4dc", "#ff5bd0"].map((c) => new THREE.Color(c));
  let n = 0;
  const bulb = (p: Vec3, color?: THREE.Color) => {
    const set = sets[n % 2];
    const c = color ?? palette[n % palette.length];
    set.position.push(p[0], p[1], p[2]);
    set.color.push(c.r, c.g, c.b);
    n++;
  };
  const string = (a: Vec3, b: Vec3, every: number, sag = 0) => {
    const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / every));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      bulb([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]);
    }
  };
  // Down the cable, both ways, under it.
  for (let d = 0; d < LOOP; d += 0.9) {
    const p = poseAtDistance(d);
    bulb([p.x, p.y + HANG - 0.06, p.z]);
  }
  // Round each tower's column, and along its crossarm.
  for (const t of TOWERS) {
    const cable = seatHeight(t.s) + HANG;
    const ground = groundAt(...linePoint(t.s));
    const [x, z] = linePoint(t.s);
    for (let y = ground + 0.5, a = 0; y < cable; y += 0.1, a += 0.62) bulb([x + Math.cos(a) * 0.27, y, z + Math.sin(a) * 0.27]);
    string(at(t.s, -(WHEEL + 0.45), cable + 0.3), at(t.s, WHEEL + 0.45, cable + 0.3), 0.3);
  }
  // Swagged along each station's eaves, all the way round.
  for (const end of ["bottom", "top"] as const) {
    const roof = DECKS[end] + SEAT_HEIGHT + HANG + 1.15 - 0.16;
    const back = end === "bottom" ? -1.9 : LENGTH + 1.9;
    const front = end === "bottom" ? 5.0 : LENGTH - 5.0;
    const w = WHEEL + 1.48;
    const corners: Vec3[] = [at(back, -w, roof), at(front, -w, roof), at(front, w, roof), at(back, w, roof)];
    for (let k = 0; k < 3; k++) {
      const a = corners[k];
      const b = corners[k + 1];
      const pieces = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.8));
      for (let i = 0; i < pieces; i++) {
        const t0 = i / pieces;
        const t1 = (i + 1) / pieces;
        const lerp = (t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1], a[2] + (b[2] - a[2]) * t];
        string(lerp(t0), lerp(t1), 0.3, 0.18);
      }
    }
  }
  // Round the booth's roof.
  {
    const y = DECKS.bottom + 2.24;
    const h = BOOTH.size / 2 + 0.12;
    const c: Vec3[] = [at(BOOTH.s - h, BOOTH.side - h, y), at(BOOTH.s + h, BOOTH.side - h, y), at(BOOTH.s + h, BOOTH.side + h, y), at(BOOTH.s - h, BOOTH.side + h, y)];
    for (let k = 0; k < 4; k++) string(c[k], c[(k + 1) % 4], 0.25, 0.08);
  }
  // Spiralling the tree, its star on top.
  const [tx, tz] = linePoint(XMAS_TREE.s, XMAS_TREE.side);
  const tg = groundAt(tx, tz);
  for (let y = 0.85, a = 0; y < 2.9; y += 0.035, a += 0.5) {
    const r = 1.0 * (1 - (y - 0.75) / 2.35) + 0.05;
    bulb([tx + Math.cos(a) * r, tg + y, tz + Math.sin(a) * r]);
  }
  const star = new THREE.OctahedronGeometry(0.16);
  star.translate(tx, tg + 3.12, tz);
  lamps.raw(star, "#ffd84a");
  const points = sets.map(({ position, color }) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    return g;
  });
  return { lamps: lamps.build(), points };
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
  const seats = useMemo<ChairSeats>(() => ({ seats: SEAT_OFFSETS.map((_, k) => ({ id: `makiling-lift-${index}-${k}`, position: [0, 0, 0], rotationY: 0, label: "Chairlift", moving: true })) }), [index]);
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
  const signs = useMemo(() => ({ bottom: signTexture("マキリンリフト", "Makiling chairlift · up to the summit"), top: signTexture("ふもと方面", "Down to the meadow · the chairlift") }), []);
  const glow = useMemo(buildGlow, []);
  const halo = useMemo(glowTexture, []);
  const glowMaterials = useMemo(
    () => ({
      lamps: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      fairy: [0, 1].map(() => new THREE.PointsMaterial({ size: 0.42, map: halo, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })),
      // The station signs: lightboxes, lit from inside after dark.
      signs: { bottom: new THREE.MeshBasicMaterial({ map: signs.bottom, toneMapped: false }), top: new THREE.MeshBasicMaterial({ map: signs.top, toneMapped: false }) },
      pool: new THREE.MeshBasicMaterial({ map: halo, color: "#ffe2b0", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    }),
    [halo, signs]
  );
  const poolGeometry = useMemo(() => new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), []);
  // Its collision, floors and clearing, while it's here.
  useEffect(() => {
    setSharedScenery({ obstacles: liftObstacles(), floors: liftFloors(), clearings: liftClearings() });
    return () => setSharedScenery(null);
  }, []);
  // One reading of the ride clock a frame, before anyone reads a seat
  // (the train and buses of a world that has them share it).
  useFrame(() => frameClock(true), -1000);
  useEffect(() => () => frameClock(false), []);
  useEffect(
    () => () => {
      line.dispose();
      chairGeometry.dispose();
      barGeometry.dispose();
      material.dispose();
      signs.bottom.dispose();
      signs.top.dispose();
      glow.lamps.dispose();
      glow.points.forEach((g) => g.dispose());
      glowMaterials.lamps.dispose();
      glowMaterials.fairy.forEach((m) => m.dispose());
      glowMaterials.pool.dispose();
      glowMaterials.signs.bottom.dispose();
      glowMaterials.signs.top.dispose();
      poolGeometry.dispose();
      halo.dispose();
    },
    [line, chairGeometry, barGeometry, material, signs, glow, glowMaterials, poolGeometry, halo]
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
  const lampLevel = useRef(0);
  useFrame(({ clock: frames }) => {
    const now = clock();
    const sway = frames.elapsedTime;
    // Lit after dark: the lamps full, pools of their light on the decks, the
    // fairy lights in turn, slowly; by day the lamps off, the bulbs faint.
    const night = lampNeed();
    lampLevel.current = 6 * night;
    glowMaterials.lamps.color.setScalar(0.4 + 0.6 * night);
    // By day about as bright as the sunlit wall round it; by night, lit.
    for (const m of [glowMaterials.signs.bottom, glowMaterials.signs.top]) m.color.setScalar(0.75 + 0.25 * night);
    glowMaterials.pool.opacity = 0.32 * night;
    const twinkle = 0.5 + 0.5 * Math.sin(sway * 1.3);
    glowMaterials.fairy[0].opacity = 0.18 + night * (0.35 + 0.65 * twinkle);
    glowMaterials.fairy[1].opacity = 0.18 + night * (1 - 0.65 * twinkle);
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
    // On the windbreak's outer face.
    const s = end === "bottom" ? -2.08 : LENGTH + 2.08;
    const y = DECKS[end] + SEAT_HEIGHT + HANG + 1.15 - 0.5;
    const [x, z] = linePoint(s);
    // Facing out of the station's open end: down the hill at the bottom, up it at the top.
    return { position: [x - DIR[0] * 0.02 * (end === "bottom" ? 1 : -1), y, z - DIR[1] * 0.02 * (end === "bottom" ? 1 : -1)] as Vec3, rotationY: end === "bottom" ? HEADING + Math.PI : HEADING };
  };

  return (
    <group ref={area}>
      <mesh geometry={line} material={material} castShadow receiveShadow raycast={noRaycast} userData={{ navIgnore: true, overheadWhole: true }} />
      <mesh geometry={glow.lamps} material={glowMaterials.lamps} raycast={noRaycast} userData={{ navIgnore: true }} />
      {glow.points.map((g, i) => (
        <points key={i} geometry={g} material={glowMaterials.fairy[i]} raycast={noRaycast} frustumCulled={false} userData={{ navIgnore: true }} />
      ))}
      {STATION_LAMPS.map((p, i) => (
        <mesh key={i} geometry={poolGeometry} material={glowMaterials.pool} position={[p[0], p[1] - (SEAT_HEIGHT + HANG + 1.15 - 0.025) + 0.03, p[2]]} raycast={noRaycast} userData={{ navIgnore: true }} />
      ))}
      {STATION_LAMPS.filter((_, i) => i % 2 === 0).map((p, i) => (
        <PooledLight key={i} position={[p[0], p[1] - 0.3, p[2]]} color="#fff1d8" intensityRef={lampLevel} distance={10} />
      ))}
      {(["bottom", "top"] as const).map((end) => {
        const sign = signAt(end);
        return (
          <mesh key={end} position={sign.position} rotation={[0, sign.rotationY, 0]} material={glowMaterials.signs[end]} raycast={noRaycast} userData={{ navIgnore: true }}>
            <planeGeometry args={[2.6, 0.8]} />
          </mesh>
        );
      })}
      {Array.from({ length: CHAIRS }, (_, i) => (
        <Chair key={i} index={i} chairGeometry={chairGeometry} barGeometry={barGeometry} material={material} sit={sit} register={register} />
      ))}
    </group>
  );
}
