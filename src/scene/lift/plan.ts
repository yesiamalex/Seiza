// The chairlift up Mt. Makiling: from beside the meadow's north end, by
// the town, to just below the summit. Open chairs for two on one loop of
// cable, your feet hanging over the slope as it climbs.
//
//        top station (−21, 123), on the flattest ground near the summit
//          ╲  ╲      the up line on one side, the down line on the other,
//           ╲  ╲     three towers between
//            ╲  ╲
//        bottom station (6, 78), past the meadow's north end
//
// Like the bus and the train, where every chair is comes from the clock,
// so everyone sees the same chair in the same place with nothing sent. The
// chairs slow right down through each station (as a real detachable lift's
// do) so there's time to sit in one; you can only get on there.
import { SEAT_HEIGHT, type Obstacle, type Rect, type WorldFloor } from "../layout";
import { MOUNTAIN, mountainHeight } from "../mountainShape";

/** The ground's height, off the meadow: the outer ground, or the mountain's slope. */
export const groundAt = (x: number, z: number) => MOUNTAIN.y + mountainHeight(x, z);

const BOTTOM: [number, number] = [6, 78];
const TOP: [number, number] = [-21, 123];
/** The line's length, centre of one wheel to the other. */
export const LENGTH = Math.hypot(TOP[0] - BOTTOM[0], TOP[1] - BOTTOM[1]);
/** Uphill, along the line. */
export const DIR: [number, number] = [(TOP[0] - BOTTOM[0]) / LENGTH, (TOP[1] - BOTTOM[1]) / LENGTH];
/** Across it: the up line on this side, the down line on the other. */
export const ACROSS: [number, number] = [DIR[1], -DIR[0]];
/** The wheels' radius: half the gap between the two lines. */
export const WHEEL = 1.6;
/** From the cable down to the seat. */
export const HANG = 2.1;
/** How far each station reaches along the line from its wheel. */
export const STATION = 5;
/** Metres a second: through a station, and out on the line. */
const SLOW = 0.45;
const FAST = 1.6;
export const CHAIRS = 8;
/** Two to a chair, either side of its middle. */
export const SEAT_OFFSETS = [-0.3, 0.3];

/** A point on the line's middle, `s` metres up from the bottom wheel, `side` metres across. */
export function linePoint(s: number, side = 0): [number, number] {
  return [BOTTOM[0] + DIR[0] * s + ACROSS[0] * side, BOTTOM[1] + DIR[1] * s + ACROSS[1] * side];
}

/** Each station's deck: its level, and the seat height in it. */
const BOTTOM_DECK = groundAt(...BOTTOM) + 0.12;
const TOP_DECK = (() => {
  // On a slope: as high as most of the ground it stands on.
  let sum = 0;
  let n = 0;
  for (let s = LENGTH - STATION; s <= LENGTH + 2; s += 1)
    for (const side of [-WHEEL, 0, WHEEL]) {
      sum += groundAt(...linePoint(s, side));
      n++;
    }
  return sum / n + 0.25;
})();
export const DECKS = { bottom: BOTTOM_DECK, top: TOP_DECK };

/** The towers: how far up the line, and how high a seat passes them above the ground. */
export const TOWERS = [
  { s: 16, clear: 4.6 },
  { s: 29, clear: 5.2 },
  { s: 41, clear: 4.4 },
].map((t) => ({ ...t, seat: groundAt(...linePoint(t.s)) + t.clear }));

/** Where the seats are held level and the cable rests: stations' ends and the towers. */
const SUPPORTS: [number, number][] = [
  [0, BOTTOM_DECK + SEAT_HEIGHT],
  [STATION, BOTTOM_DECK + SEAT_HEIGHT],
  ...TOWERS.map((t): [number, number] => [t.s, t.seat]),
  [LENGTH - STATION, TOP_DECK + SEAT_HEIGHT],
  [LENGTH, TOP_DECK + SEAT_HEIGHT],
];

/** A seat's height `s` metres up the line: straight between supports, sagging a little between towers. */
export function seatHeight(s: number): number {
  const c = Math.max(0, Math.min(LENGTH, s));
  for (let i = 1; i < SUPPORTS.length; i++) {
    const [s0, y0] = SUPPORTS[i - 1];
    const [s1, y1] = SUPPORTS[i];
    if (c > s1 && i < SUPPORTS.length - 1) continue;
    const u = s1 > s0 ? (c - s0) / (s1 - s0) : 0;
    // Level through the stations; sagging a little between towers.
    const sag = i === 1 || i === SUPPORTS.length - 1 ? 0 : (s1 - s0) * 0.015;
    return y0 + (y1 - y0) * u - sag * 4 * u * (1 - u);
  }
  return SUPPORTS[SUPPORTS.length - 1][1];
}

// --- the loop --------------------------------------------------------------------------------
//
// Measured along it: up the line (on +ACROSS), round the top wheel, down the
// line (on −ACROSS), round the bottom wheel, and up again.
const ARC = Math.PI * WHEEL;
export const LOOP = 2 * LENGTH + 2 * ARC;

export interface ChairPose {
  x: number;
  y: number;
  z: number;
  /** Which way it travels, and its rider faces (three.js rotation.y). */
  heading: number;
  /** How far down its safety bar is: 0 raised (in a station), 1 down. */
  bar: number;
  /** Where you can get on it now, if anywhere. */
  boarding: "bottom" | "top" | null;
}

/** Where on the line a point of the loop is: `s` up it, which side, and how far out of a station. */
function onLine(d: number): { s: number; side: 1 | -1; out: number; arc: "top" | "bottom" | null } {
  const m = ((d % LOOP) + LOOP) % LOOP;
  if (m < LENGTH) return { s: m, side: 1, out: Math.min(m - STATION, LENGTH - STATION - m), arc: null };
  if (m < LENGTH + ARC) return { s: LENGTH, side: 1, out: -STATION, arc: "top" };
  if (m < 2 * LENGTH + ARC) {
    const s = LENGTH - (m - LENGTH - ARC);
    return { s, side: -1, out: Math.min(s - STATION, LENGTH - STATION - s), arc: null };
  }
  return { s: 0, side: -1, out: -STATION, arc: "bottom" };
}

const smooth = (u: number) => {
  const t = Math.max(0, Math.min(1, u));
  return t * t * (3 - 2 * t);
};
/** Its speed at a point of the loop: slow in the stations, speeding up over 3 m out of them. */
const speedAt = (d: number) => SLOW + (FAST - SLOW) * smooth(onLine(d).out / 3);

/** The time each point of the loop is reached, from the start, every 5 cm. */
const STEP = 0.05;
const TIMES = (() => {
  const n = Math.ceil(LOOP / STEP);
  const t = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) t[i] = t[i - 1] + STEP / speedAt((i - 0.5) * STEP);
  return t;
})();
/** Once round, seconds. */
export const ROUND = TIMES[TIMES.length - 1];

/** How far round the loop something that started at 0 is after `seconds`. */
function distanceAt(seconds: number): number {
  const t = ((seconds % ROUND) + ROUND) % ROUND;
  let lo = 0;
  let hi = TIMES.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (TIMES[mid] <= t) lo = mid;
    else hi = mid;
  }
  const f = (t - TIMES[lo]) / (TIMES[hi] - TIMES[lo] || 1);
  return (lo + f) * STEP;
}

/** A point of the loop, as a chair there would be. */
export function poseAtDistance(d: number): ChairPose {
  const p = onLine(d);
  const bar = smooth(p.out / 1.5);
  if (p.arc) {
    const m = ((d % LOOP) + LOOP) % LOOP;
    const u = (p.arc === "top" ? m - LENGTH : m - 2 * LENGTH - ARC) / ARC;
    // Round from one side to the other, by the wheel's far side.
    const angle = Math.PI * u;
    const out = p.arc === "top" ? 1 : -1;
    const [cx, cz] = linePoint(p.s);
    const side = (p.arc === "top" ? 1 : -1) * Math.cos(angle);
    const along = out * Math.sin(angle) * WHEEL;
    const x = cx + ACROSS[0] * side * WHEEL + DIR[0] * along;
    const z = cz + ACROSS[1] * side * WHEEL + DIR[1] * along;
    // Moving: the derivative of that position along u.
    const ds = -(p.arc === "top" ? 1 : -1) * Math.sin(angle);
    const da = out * Math.cos(angle);
    const vx = ACROSS[0] * ds + DIR[0] * da;
    const vz = ACROSS[1] * ds + DIR[1] * da;
    // Swinging round a station's wheel: in the station, so you can get on it.
    return { x, y: p.arc === "top" ? TOP_DECK + SEAT_HEIGHT : BOTTOM_DECK + SEAT_HEIGHT, z, heading: Math.atan2(vx, vz), bar: 0, boarding: p.arc };
  }
  const [x, z] = linePoint(p.s, p.side * WHEEL);
  const heading = p.side > 0 ? Math.atan2(DIR[0], DIR[1]) : Math.atan2(-DIR[0], -DIR[1]);
  // On anywhere in a station: coming in, round the wheel, or going out. Only
  // the stretch just past each wheel used to take riders, and a chair
  // right there in the station, coming in, wouldn't.
  const boarding = p.s < STATION - 0.3 ? "bottom" : p.s > LENGTH - STATION + 0.3 ? "top" : null;
  return { x, y: seatHeight(p.s), z, heading, bar, boarding };
}

/** Chair `i` at a moment (seconds, the shared clock). */
export function chairAt(i: number, seconds: number): ChairPose {
  return poseAtDistance(distanceAt(seconds + (i * ROUND) / CHAIRS));
}

/** Where standing up from a chair leaves you: off the nearer station's deck, to the side. */
export function exitFor(x: number, z: number): [number, number] {
  const bottom = linePoint(1.5, -(WHEEL + 1.7));
  const top = linePoint(LENGTH - 1.5, WHEEL + 1.7);
  return Math.hypot(x - bottom[0], z - bottom[1]) < Math.hypot(x - top[0], z - top[1]) ? bottom : top;
}

// --- what it stands on, and in the way -------------------------------------------------------

/** The posts holding each station's roof: either side, behind the wheel and toward the line. */
export function stationPosts(end: "bottom" | "top"): [number, number][] {
  const back = end === "bottom" ? -1.6 : LENGTH + 1.6;
  const front = end === "bottom" ? STATION - 0.6 : LENGTH - STATION + 0.6;
  const out = WHEEL + 1.0;
  return [back, front].flatMap((s) => [linePoint(s, out), linePoint(s, -out)]);
}

/** How far behind each wheel its station's roof reaches; the timber
 *  windbreak stands 0.1 m further back. A chair swinging round the wheel
 *  reaches 2.25 m behind it (the wheel's 1.6 m and half the chair's width):
 *  at 2.0 it swung through the boards. */
export const BACK = 2.4;

/** The decks, along the line from behind each wheel to the station's end, a little wider than the chairs' path. */
export const DECK_HALF = WHEEL + 1.9;
export const DECK_SPANS = { bottom: [-2.6, STATION + 0.6] as [number, number], top: [LENGTH - STATION - 0.6, LENGTH + 2.6] as [number, number] };

const box = (x: number, z: number, half: number): Obstacle => ({ x, z, halfX: half, halfZ: half, rotationY: 0 });

/** The line's heading (three.js rotation.y): its +z uphill. */
export const HEADING = Math.atan2(DIR[0], DIR[1]);
/** Where the attendant's booth stands by the bottom station: along the line, and across it. */
export const BOOTH = { s: -0.5, side: -(WHEEL + 1.9 + 0.9), size: 1.4 };
/** A Christmas tree by the bottom station, across from the booth: along the line, across it. */
export const XMAS_TREE = { s: 1.2, side: WHEEL + 1.9 + 1.4, radius: 1.0 };

const along = (s: number, side: number, halfX: number, halfZ: number): Obstacle => {
  const [x, z] = linePoint(s, side);
  return { x, z, halfX, halfZ, rotationY: HEADING };
};

/** Steel gates in the decks' side railings, so you can walk straight in from
 *  beside a station rather than round to its end: both sides at the bottom,
 *  on the flat; the uphill side at the top, where the slope meets the deck.
 *  Each slides back along the rail (toward the bottom wheel) as anyone comes
 *  up to it, and closes behind them. `s` is its middle along the line. */
export const GATE_WIDTH = 1.6;
export const GATE_SLIDE = GATE_WIDTH + 0.05;
export const GATES: { end: "bottom" | "top"; s: number; side: 1 | -1; obstacle: Obstacle }[] = [
  { end: "bottom" as const, s: 3.6, side: -1 as const },
  { end: "bottom" as const, s: 3.6, side: 1 as const },
  { end: "top" as const, s: LENGTH + 0.4, side: 1 as const },
].map((g) => ({ ...g, obstacle: along(g.s, g.side * (DECK_HALF - 0.08), 0.06, GATE_WIDTH / 2) }));

/** A deck side's railing, as the stretches either side of any gate in it. */
export function railRuns(end: "bottom" | "top", side: 1 | -1): [number, number][] {
  const [s0, s1] = DECK_SPANS[end];
  const runs: [number, number][] = [];
  let from = s0 + 0.3;
  for (const g of GATES.filter((g) => g.end === end && g.side === side).sort((a, b) => a.s - b.s)) {
    runs.push([from, g.s - GATE_WIDTH / 2]);
    from = g.s + GATE_WIDTH / 2;
  }
  runs.push([from, s1 - 0.3]);
  return runs;
}

/** The operators' podiums, inside each deck's railing on the booth's side:
 *  the stop button, the speed dial, a signal light on a pole beside it. */
export const PODIUMS: { end: "bottom" | "top"; s: number; side: number }[] = [
  { end: "bottom", s: -0.6, side: -2.95 },
  { end: "top", s: LENGTH - 0.9, side: -2.95 },
];
/** The top station's control kiosk, in the deck's back corner across from its gate: middle along and across, and its size. */
export const KIOSK = { s: LENGTH + 0.75, side: -2.92, across: 0.9, along: 1.15, height: 2.25 };

/** Its collision: each wheel's column, the roofs' posts, the towers, the
 *  railings down each deck's sides and the gates in them (shut, until they
 *  open), the booth. */
export function liftObstacles(): Obstacle[] {
  const rails = (["bottom", "top"] as const).flatMap((end) =>
    ([-1, 1] as const).flatMap((side) => railRuns(end, side).map(([a, b]) => along((a + b) / 2, side * (DECK_HALF - 0.08), 0.06, (b - a) / 2)))
  );
  return [
    ...rails,
    ...GATES.map((g) => g.obstacle),
    along(BOOTH.s, BOOTH.side, BOOTH.size / 2, BOOTH.size / 2),
    // The booth's air conditioner, on its downhill wall.
    along(BOOTH.s - BOOTH.size / 2 - 0.2, BOOTH.side, 0.36, 0.2),
    ...PODIUMS.map((p) => along(p.s - 0.1, p.side, 0.24, 0.32)),
    along(KIOSK.s, KIOSK.side, KIOSK.across / 2, KIOSK.along / 2),
    along(XMAS_TREE.s, XMAS_TREE.side, 0.55, 0.55),
    // The stations' timber windbreaks, across the back behind each wheel.
    along(-(BACK + 0.1), 0, WHEEL + 1.4, 0.07),
    along(LENGTH + BACK + 0.1, 0, WHEEL + 1.4, 0.07),
    box(...linePoint(0), 0.32),
    box(...linePoint(LENGTH), 0.32),
    ...stationPosts("bottom").map(([x, z]) => box(x, z, 0.12)),
    ...stationPosts("top").map(([x, z]) => box(x, z, 0.12)),
    ...TOWERS.map((t) => box(...linePoint(t.s), 0.3)),
  ];
}

function deckFloor(end: "bottom" | "top"): WorldFloor {
  const [s0, s1] = DECK_SPANS[end];
  const corners = [linePoint(s0, DECK_HALF), linePoint(s0, -DECK_HALF), linePoint(s1, DECK_HALF), linePoint(s1, -DECK_HALF)];
  const rect: Rect = {
    minX: Math.min(...corners.map((c) => c[0])),
    maxX: Math.max(...corners.map((c) => c[0])),
    minZ: Math.min(...corners.map((c) => c[1])),
    maxZ: Math.max(...corners.map((c) => c[1])),
  };
  const level = DECKS[end];
  return {
    rect,
    holds: (x, z) => {
      const dx = x - BOTTOM[0];
      const dz = z - BOTTOM[1];
      const s = dx * DIR[0] + dz * DIR[1];
      const side = dx * ACROSS[0] + dz * ACROSS[1];
      return s >= s0 && s <= s1 && Math.abs(side) <= DECK_HALF;
    },
    // Where the slope rises above the deck, the ground (it shows through at the uphill edge).
    height: (x, z) => Math.max(level, groundAt(x, z)),
  };
}
export const liftFloors = (): WorldFloor[] => [deckFloor("bottom"), deckFloor("top")];

/** No trees on the line, or round the stations. */
export function liftClearings(): Rect[] {
  const out: Rect[] = [];
  for (let s = -4; s <= LENGTH + 4; s += 3) {
    const [x, z] = linePoint(s);
    out.push({ minX: x - 5, maxX: x + 5, minZ: z - 5, maxZ: z + 5 });
  }
  return out;
}
