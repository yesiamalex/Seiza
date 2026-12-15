import * as THREE from "three";
import type { BodyPose } from "../body";
import type { HandTarget } from "../rig";

/**
 * ExerSeiza's rides: a Japanese mamachari (a step-through city bike with a
 * front basket and a bell), a skateboard, and a moped. Each is built from
 * a few merged shapes in metres, front toward -z, wheels on the ground,
 * and knows how fast it goes, how a slope slows it, and how its rider sits.
 */
export const VEHICLES = ["bike", "skateboard", "moped", "rover", "boat"] as const;
export type Vehicle = (typeof VEHICLES)[number];

/** What any room with ExerSeiza on offers. A world can add rides of its
 *  own, there and nowhere else: the Moon's rover (setWorldVehicles). */
export const EVERYDAY_VEHICLES: readonly Vehicle[] = ["bike", "skateboard", "moped"];
let worldVehicles: readonly Vehicle[] = [];
/** A world's own rides, offered whether or not ExerSeiza is on in the room. Set once, as the world loads. */
export function setWorldVehicles(list: readonly Vehicle[]) {
  worldVehicles = list;
}
export const getWorldVehicles = () => worldVehicles;
/** Rides a place hands out itself, not from the ride menu: the beach's
 *  bangka, taken from its pier. They keep the rides' layer running (so
 *  everyone sees who's out on the water) without a ride button for them. */
let shoreVehicles: readonly Vehicle[] = [];
export function setShoreVehicles(list: readonly Vehicle[]) {
  shoreVehicles = list;
}
export const getShoreVehicles = () => shoreVehicles;
/** The rides to choose from: the everyday ones where ExerSeiza is on, and this world's own. */
export const rideChoices = (everyday: boolean): Vehicle[] => [...(everyday ? EVERYDAY_VEHICLES : []), ...worldVehicles];

export const VEHICLE_LABELS: Record<Vehicle, [string, string]> = {
  bike: ["Bike", "自転車"],
  skateboard: ["Skateboard", "スケートボード"],
  moped: ["Moped", "原付"],
  rover: ["Moon rover", "月面ローバー"],
  boat: ["Bangka", "バンカーボート"],
};

export interface VehicleSpec {
  /** Top speed on the flat, as a multiple of walking (3.2 m/s). */
  speed: number;
  /** How much a slope changes that: 3 halves it on a 1-in-6 climb. A motor
   *  cares less than legs do. */
  slope: number;
  /** Wheel radius, metres, for how fast they turn. */
  wheel: number;
  /** Has a bell (or a horn) to ring. */
  bell: "bell" | "horn" | null;
  /** How quickly it gets up to speed and slows again, per second: a bike
   *  answers the pedals, a moped's motor winds up, a board rolls on. */
  ease: number;
  /** How fast it turns to a new way, radians a second (a flat screen's A,
   *  D or stick): a boat swings round slowly, a bike quickly. */
  turn: number;
}

export const VEHICLE_SPECS: Record<Vehicle, VehicleSpec> = {
  bike: { speed: 1.9, slope: 3, wheel: 0.33, bell: "bell", ease: 2.6, turn: 2.2 },
  skateboard: { speed: 1.5, slope: 3.5, wheel: 0.03, bell: null, ease: 1.4, turn: 1.9 },
  moped: { speed: 3, slope: 1, wheel: 0.22, bell: "horn", ease: 1.8, turn: 1.7 },
  // An electric buggy on six wire wheels: quick off the mark, unbothered by
  // slopes, a top speed like a real one's (about 18 km/h). No horn: no air.
  rover: { speed: 1.6, slope: 0.4, wheel: 0.36, bell: null, ease: 1.3, turn: 1.5 },
  // A bangka with a little long-tail engine: about 20 km/h flat out, slow to
  // get going and slow to stop, as a boat is. Its horn is a toot.
  boat: { speed: 1.8, slope: 0, wheel: 0, bell: "horn", ease: 0.7, turn: 0.8 },
};

/**
 * How a slope changes a ride's speed: `gradient` is rise over run (0.1 is
 * 10%), uphill positive. Slower up, a little faster down, within limits.
 */
export function slopeFactor(vehicle: Vehicle, gradient: number) {
  const g = Math.max(-0.3, Math.min(0.3, gradient));
  return Math.max(0.35, Math.min(1.35, 1 - VEHICLE_SPECS[vehicle].slope * g));
}

const material = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
const tube = (r: number, a: THREE.Vector3, b: THREE.Vector3) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
};
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function mesh(parts: THREE.BufferGeometry[], mat: THREE.Material) {
  const geometry = parts.length === 1 ? parts[0] : mergeAll(parts);
  const m = new THREE.Mesh(geometry, mat);
  m.castShadow = true;
  m.userData.navIgnore = true;
  return m;
}
function mergeAll(parts: THREE.BufferGeometry[]) {
  // A small local merge (positions and normals), so this file needs no utils import.
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const count = flat.reduce((n, g) => n + g.getAttribute("position").count, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  let at = 0;
  for (const g of flat) {
    position.set(g.getAttribute("position").array as Float32Array, at * 3);
    normal.set(g.getAttribute("normal").array as Float32Array, at * 3);
    at += g.getAttribute("position").count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(position, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  return merged;
}

/** A wheel, spinning about x: a tyre and a hub, its own object. */
/** A box with its corners worn round: smoother panels than a plain box. */
function rounded(w: number, h: number, d: number, round = 0.45) {
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
  const at = g.getAttribute("position");
  const p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    p.lerp(p.clone().setLength(0.5 * Math.SQRT2 * 0.82), round * (p.length() > 0.6 ? 1 : 0.5));
    at.setXYZ(i, p.x * w, p.y * h, p.z * d);
  }
  g.computeVertexNormals();
  return g;
}

/** A mudguard: a strip of arc over a wheel of radius r at (y, z). */
const mudguard = (r: number, y: number, z: number, arc = Math.PI * 0.7) =>
  new THREE.TorusGeometry(r + 0.035, 0.022, 3, 18, arc).rotateZ(Math.PI / 2 - arc / 2 + 0.25).rotateY(Math.PI / 2).scale(1.6, 1, 1).translate(0, y, z);

function wheel(r: number, z: number, y = r) {
  const group = new THREE.Group();
  group.position.set(0, y, z);
  group.add(mesh([new THREE.TorusGeometry(r, r * 0.09, 8, 28).rotateY(Math.PI / 2)], material("#26262a", { roughness: 0.8 })));
  const spokes = [0, 1, 2, 3, 4, 5].map((i) => new THREE.BoxGeometry(0.006, r * 1.9, 0.006).rotateX((i / 6) * Math.PI));
  group.add(mesh([...spokes, new THREE.CylinderGeometry(r * 0.12, r * 0.12, 0.06, 10).rotateZ(Math.PI / 2)], material("#c9cdd3", { metalness: 0.7, roughness: 0.3 })));
  group.userData.wheel = r;
  return group;
}

export interface Built {
  root: THREE.Group;
  /** The wheels, to spin as it goes. */
  wheels: THREE.Object3D[];
}

/**
 * A bangka, the Philippines' outrigger boat: a long, narrow hull painted
 * white with a band of blue and a red trim, pointed and upswept at both
 * ends; two bamboo outriggers (katig) on curved crossbeams; plank thwarts;
 * a little long-tail engine at the stern on its shaft. Its driver sits on
 * the stern thwart (the rider's origin), the hull running ahead of them
 * (−z); its passenger on the one forward. The waterline is the rider's
 * floor (the sea's surface): the hull sits down into it.
 */
/**
 * A bangka's hull, hollow: lofted from U-shaped sections along its length,
 * its sheer rising to both ends and its keel rocking up to meet them. An
 * outside (painted: white topsides, a blue band at the waterline, red trim
 * under the gunwale), an inside (bare wood), and the rim between them.
 * `at(u)` for u from -1 (bow, −z) to 1 (stern): its half-beam, its
 * gunwale's height and its keel's.
 */
function hullGeometry(length: number, mid: number, at: (u: number) => { beam: number; top: number; keel: number }) {
  const STATIONS = 28;
  const ROUND = 14;
  const THICK = 0.035;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const white = new THREE.Color("#f2efe6");
  const blue = new THREE.Color("#2f6fd0");
  const red = new THREE.Color("#c8302b");
  const wood = new THREE.Color("#8a6a4a");
  const rim = new THREE.Color("#6a4a32");
  // One shell's grid: (station, round) points, painted by height.
  const shell = (inner: boolean) => {
    const start = positions.length / 3;
    for (let i = 0; i <= STATIONS; i++) {
      const u = -1 + (2 * i) / STATIONS;
      const { beam, top, keel } = at(u);
      const bw = inner ? Math.max(0.005, beam - THICK) : beam;
      const kd = inner ? Math.min(top - 0.02, keel + THICK * 1.4) : keel;
      const z = mid + (u * length) / 2;
      for (let j = 0; j <= ROUND; j++) {
        const t = (j / ROUND) * Math.PI;
        // Round-bilged: sides that flare out, a fuller bottom.
        const c = Math.cos(t);
        const x = bw * Math.sign(c) * Math.pow(Math.abs(c), 0.75);
        const y = top + (kd - top) * Math.pow(Math.sin(t), 0.8);
        positions.push(x, y, z);
        let col = wood;
        if (!inner) col = y > top - 0.06 ? red : y > 0.0 && y < 0.09 ? blue : white;
        colors.push(col.r, col.g, col.b);
      }
    }
    const w = ROUND + 1;
    for (let i = 0; i < STATIONS; i++)
      for (let j = 0; j < ROUND; j++) {
        const p = start + i * w + j;
        if (inner) indices.push(p, p + 1, p + w, p + 1, p + w + 1, p + w);
        else indices.push(p, p + w, p + 1, p + 1, p + w, p + w + 1);
      }
    return start;
  };
  const outer = shell(false);
  const inner = shell(true);
  // The rim: each gunwale's outer edge to its inner, all along both sides.
  const w = ROUND + 1;
  const rimStart = positions.length / 3;
  for (const j of [0, ROUND]) {
    for (let i = 0; i <= STATIONS; i++) {
      for (const base of [outer, inner]) {
        const p = (base + i * w + j) * 3;
        positions.push(positions[p], positions[p + 1] + 0.012, positions[p + 2]);
        colors.push(rim.r, rim.g, rim.b);
      }
    }
  }
  for (let side = 0; side < 2; side++) {
    const s0 = rimStart + side * (STATIONS + 1) * 2;
    for (let i = 0; i < STATIONS; i++) {
      const o0 = s0 + i * 2;
      const n0 = o0 + 1;
      const o1 = o0 + 2;
      const n1 = o0 + 3;
      if (side === 0) indices.push(o0, n0, o1, n0, n1, o1);
      else indices.push(o0, o1, n0, n0, o1, n1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function buildBangka(root: THREE.Group, wheels: THREE.Object3D[]) {
  const L = 4.2;
  const B = 0.38;
  const AFT = 0.75;
  const mid = AFT - L / 2;
  // Its shape along its length: fine and high at the ends, full amidships.
  const at = (u: number) => {
    const a = Math.abs(u);
    const beam = B * Math.pow(Math.max(0, 1 - Math.pow(a, 2.4)), 0.6) + 0.01;
    const top = 0.34 + 0.2 * Math.pow(a, 3);
    const keel = -0.2 + 0.36 * Math.pow(a, 2.2);
    return { beam, top, keel };
  };
  const hull = hullGeometry(L, mid, at);
  root.add(mesh([hull], new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })));
  const zAt = (u: number) => mid + (u * L) / 2;
  const uAt = (z: number) => ((z - mid) * 2) / L;
  // Inside: ribs following its curve, floorboards along the bottom.
  const woodDark = material("#6a4a32", { roughness: 0.85 });
  const ribs: THREE.BufferGeometry[] = [];
  for (let k = -6; k <= 6; k++) {
    const u = k / 7.5;
    const { beam, top, keel } = at(u);
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j <= 10; j++) {
      const t = (j / 10) * Math.PI;
      const c = Math.cos(t);
      pts.push(new THREE.Vector3((beam - 0.04) * Math.sign(c) * Math.pow(Math.abs(c), 0.75), top - 0.03 + (keel + 0.06 - (top - 0.03)) * Math.pow(Math.sin(t), 0.8), zAt(u)));
    }
    ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.014, 4, false));
  }
  const planks: THREE.BufferGeometry[] = [];
  for (const x of [-0.14, -0.05, 0.05, 0.14])
    planks.push(new THREE.BoxGeometry(0.08, 0.015, L * 0.62).translate(x, at(0).keel + 0.07 + Math.abs(x) * 0.25, mid + 0.05));
  root.add(mesh([...ribs, ...planks], woodDark));
  // A lid over the inside at the waterline, drawn into depth only, after
  // everything solid and before the sea: the sea, see-through and passing
  // through the hull, showed inside the boat. Cut to where the inside of
  // the hull crosses a little above the water.
  {
    const LID = 0.06;
    const edge: [number, number][] = [];
    for (let i = 0; i <= 28; i++) {
      const u = -1 + (2 * i) / 28;
      const { beam, top, keel } = at(u);
      const kd = keel + 0.05;
      if (kd >= LID) continue;
      const sin = Math.pow((top - LID) / (top - kd), 1.25);
      const c = Math.sqrt(Math.max(0, 1 - sin * sin));
      edge.push([Math.max(0.005, beam - 0.035) * Math.pow(c, 0.75) * 0.98, zAt(u)]);
    }
    if (edge.length > 2) {
      const shape = new THREE.Shape();
      shape.moveTo(edge[0][0], -edge[0][1]);
      for (const [x, z] of edge.slice(1)) shape.lineTo(x, -z);
      for (const [x, z] of [...edge].reverse()) shape.lineTo(-x, -z);
      const lid = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, LID, 0), new THREE.MeshBasicMaterial({ colorWrite: false }));
      lid.renderOrder = 1;
      lid.raycast = () => {};
      root.add(lid);
    }
  }
  // Thwarts: the driver's at the stern, the passenger's forward, one between (where riders sit: unchanged).
  const wood = material("#b08a5a", { roughness: 0.7 });
  const thwarts = [0.05, -1.25, -2.3].map((z) => new THREE.BoxGeometry(at(uAt(z)).beam * 2 - 0.04, 0.04, 0.22).translate(0, 0.32, z));
  root.add(mesh(thwarts, wood));
  // The bow's eyes, a sweep of blue up each end, the stern's transom post.
  const eyes: THREE.BufferGeometry[] = [];
  const pupils: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const u = -0.78;
    const { beam, top } = at(u);
    const x = side * (beam + 0.004);
    eyes.push(new THREE.CircleGeometry(0.06, 14).rotateY((side * Math.PI) / 2).translate(x, top - 0.12, zAt(u)));
    pupils.push(new THREE.CircleGeometry(0.03, 12).rotateY((side * Math.PI) / 2).translate(x + side * 0.002, top - 0.12, zAt(u) - 0.01));
  }
  root.add(mesh(eyes, material("#f2efe6", { roughness: 0.4 })), mesh(pupils, material("#141416", { roughness: 0.4 })));
  root.add(mesh([new THREE.ConeGeometry(0.035, 0.42, 8).rotateX(-0.55).translate(0, at(-1).top + 0.12, zAt(-1) - 0.06), new THREE.ConeGeometry(0.035, 0.36, 8).rotateX(0.55).translate(0, at(1).top + 0.1, zAt(1) + 0.05)], material("#2f6fd0")));
  // The outriggers: bamboo floats with their nodes, pointed ends, on three
  // arched crossbeams lashed with rope where they meet.
  const bamboo = material("#c9b06a", { roughness: 0.6 });
  const floats: THREE.BufferGeometry[] = [];
  const beams: THREE.BufferGeometry[] = [];
  const rope: THREE.BufferGeometry[] = [];
  const FL = L * 0.82;
  for (const sx of [-1, 1]) {
    floats.push(new THREE.CylinderGeometry(0.07, 0.07, FL, 10).rotateX(Math.PI / 2).translate(sx * 1.55, 0.08, mid));
    for (const e of [-1, 1]) floats.push(new THREE.ConeGeometry(0.07, 0.3, 10).rotateX((e * Math.PI) / 2).translate(sx * 1.55, 0.08, mid + e * (FL / 2 + 0.15)));
    for (let k = -3; k <= 3; k++) floats.push(new THREE.TorusGeometry(0.072, 0.01, 4, 12).translate(sx * 1.55, 0.08, mid + k * 0.48));
    for (const z of [mid - 1.1, mid + 0.1, mid + 1.2]) {
      const hullTop = at(uAt(z)).top;
      const arch = new THREE.QuadraticBezierCurve3(new THREE.Vector3(sx * 0.12, hullTop + 0.04, z), new THREE.Vector3(sx * 0.9, hullTop + 0.26, z), new THREE.Vector3(sx * 1.55, 0.13, z));
      beams.push(new THREE.TubeGeometry(arch, 10, 0.035, 6, false));
      for (let r = 0; r < 3; r++) rope.push(new THREE.TorusGeometry(0.075, 0.012, 4, 10).rotateY(Math.PI / 2).translate(sx * (1.5 + r * 0.05), 0.12, z));
      rope.push(new THREE.TorusGeometry(0.05, 0.012, 4, 10).rotateX(Math.PI / 2).translate(sx * (at(uAt(z)).beam - 0.02), hullTop + 0.02, z));
    }
  }
  root.add(mesh(floats, bamboo), mesh(beams, bamboo), mesh(rope, material("#d9c39a", { roughness: 0.9 })));
  // Aboard: a paddle along the floor, a fuel can by the engine, a coil of line in the bow.
  root.add(
    mesh(
      [new THREE.CylinderGeometry(0.018, 0.018, 1.5, 6).rotateX(Math.PI / 2).translate(0.12, at(0).keel + 0.12, mid - 0.2), new THREE.BoxGeometry(0.14, 0.01, 0.4).translate(0.12, at(0).keel + 0.12, mid - 1.1)],
      material("#a07a4a", { roughness: 0.7 })
    )
  );
  root.add(mesh([new THREE.BoxGeometry(0.18, 0.22, 0.12).translate(-0.16, 0.06, AFT - 0.35)], material("#c8302b", { roughness: 0.5 })));
  root.add(mesh([new THREE.TorusGeometry(0.09, 0.02, 5, 14).rotateX(Math.PI / 2).translate(0, at(-0.6).keel + 0.12, zAt(-0.6)), new THREE.TorusGeometry(0.07, 0.02, 5, 14).rotateX(Math.PI / 2).translate(0.01, at(-0.6).keel + 0.15, zAt(-0.6))], material("#d9c39a", { roughness: 0.9 })));
  // The long-tail engine at the stern: a little air-cooled motor (its
  // crankcase, the finned cylinder, a red fuel tank with its cap, the pull
  // starter behind, an air cleaner, the muffler in its guard) on a pivot
  // post; the long shaft down behind it into the water, sleeved where it
  // leaves the motor; the tiller forward to the driver's hand; the prop.
  const metal = material("#3a3d42", { metalness: 0.5, roughness: 0.45 });
  const X = 0.12;
  const Z = AFT + 0.05;
  // Down and aft from under the motor, 0.28 rad below level, to the prop.
  const SHAFT = 0.28;
  root.add(
    mesh(
      [
        rounded(0.2, 0.14, 0.22, 0.25).translate(X, 0.55, Z),
        new THREE.CylinderGeometry(0.03, 0.03, 0.24, 8).translate(X, 0.42, Z),
        new THREE.BoxGeometry(0.17, 0.02, 0.17).translate(X, 0.475, Z),
        new THREE.CylinderGeometry(0.02, 0.02, 1.35, 6).rotateX(Math.PI / 2 + SHAFT).translate(X, 0.3, AFT + 0.7),
        new THREE.CylinderGeometry(0.032, 0.032, 0.34, 8).rotateX(Math.PI / 2 + SHAFT).translate(X, 0.43, AFT + 0.25),
        new THREE.CylinderGeometry(0.014, 0.014, 0.6, 6).rotateX(Math.PI / 2 + 0.2).translate(X, 0.7, AFT - 0.22),
      ],
      metal
    )
  );
  const fins: THREE.BufferGeometry[] = [new THREE.BoxGeometry(0.08, 0.1, 0.09).translate(X + 0.04, 0.66, Z - 0.01)];
  for (let k = 0; k < 6; k++) fins.push(new THREE.BoxGeometry(0.14, 0.01, 0.14).translate(X + 0.04, 0.62 + k * 0.017, Z - 0.01));
  root.add(mesh(fins, material("#6a6e73", { metalness: 0.4, roughness: 0.5 })));
  root.add(
    mesh(
      [
        rounded(0.19, 0.08, 0.17, 0.6).translate(X - 0.03, 0.75, Z - 0.03),
        new THREE.CylinderGeometry(0.075, 0.075, 0.05, 16).rotateX(Math.PI / 2).translate(X, 0.58, Z + 0.135),
      ],
      material("#c8302b", { roughness: 0.45 })
    )
  );
  root.add(
    mesh(
      [
        new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10).translate(X - 0.07, 0.8, Z - 0.07),
        new THREE.CylinderGeometry(0.036, 0.036, 0.15, 12).rotateX(Math.PI / 2).translate(X + 0.15, 0.56, Z + 0.02),
        new THREE.CylinderGeometry(0.012, 0.012, 0.06, 6).rotateX(Math.PI / 2).translate(X + 0.15, 0.56, Z + 0.12),
      ],
      material("#b8bcc0", { metalness: 0.7, roughness: 0.35 })
    )
  );
  root.add(
    mesh(
      [
        new THREE.CylinderGeometry(0.045, 0.045, 0.06, 14).rotateZ(Math.PI / 2).translate(X - 0.13, 0.63, Z - 0.02),
        new THREE.BoxGeometry(0.06, 0.014, 0.014).translate(X + 0.03, 0.58, Z + 0.175),
        new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8).rotateZ(Math.PI / 2).translate(X, 0.76, AFT - 0.51),
      ],
      material("#17181b", { roughness: 0.8 })
    )
  );
  // The prop, turned like a wheel (ExerLayer spins a wheel about its x),
  // on a mount laid along the shaft: three pitched blades round a hub,
  // a nose cone behind.
  const propMount = new THREE.Group();
  propMount.rotation.order = "YXZ";
  propMount.rotation.y = Math.PI / 2;
  propMount.rotation.z = SHAFT;
  propMount.position.set(X, 0.1, AFT + 1.32);
  const prop = new THREE.Group();
  prop.userData.wheel = 0.05;
  const blades: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.022, 0.022, 0.05, 10).rotateZ(Math.PI / 2), new THREE.ConeGeometry(0.022, 0.05, 10).rotateZ(Math.PI / 2).translate(-0.05, 0, 0)];
  for (let k = 0; k < 3; k++) blades.push(new THREE.SphereGeometry(1, 10, 6).scale(0.01, 0.065, 0.034).rotateY(0.5).translate(0, 0.075, 0).rotateX((k * Math.PI * 2) / 3));
  prop.add(mesh(blades, material("#c9b48a", { metalness: 0.6, roughness: 0.35 })));
  propMount.add(prop);
  root.add(propMount);
  wheels.push(prop);
  bowLamp(root, at(uAt(-2.98)).top, wood, metal);
}

/**
 * The bangka's headlamp, the kind a fisherman rigs for the night: a round
 * steel lamp with a chrome rim, a peak over it and a guard across its glass,
 * held in a yoke on a wooden post lashed to a plank across the bow; its
 * cable runs down to a battery in a crate behind. Tipped a little down, over
 * the bow's point. Ahead of it, its light on the water (the sea has a shader
 * of its own, which a lamp in the scene doesn't light) and a glow at the
 * glass, both brightened by night (ExerLayer, which finds them as "beam").
 */
function bowLamp(root: THREE.Group, deck: number, wood: THREE.Material, steel: THREE.Material) {
  const Z = -2.98;
  const Y = 1.0;
  root.add(
    mesh([new THREE.BoxGeometry(0.46, 0.03, 0.2).translate(0, deck + 0.015, Z), new THREE.CylinderGeometry(0.024, 0.03, Y - 0.14 - deck, 8).translate(0, (Y - 0.14 + deck) / 2, Z), new THREE.BoxGeometry(0.26, 0.15, 0.2).translate(0, deck - 0.1, Z + 0.3)], wood)
  );
  root.add(mesh([0, 1, 2].map((k) => new THREE.TorusGeometry(0.034, 0.009, 4, 12).rotateX(Math.PI / 2).translate(0, deck + 0.05 + k * 0.018, Z)), material("#d9c39a", { roughness: 0.9 })));
  // The battery's top in its crate, and the cable from it up the post.
  const cable = new THREE.CatmullRomCurve3([v(0.05, deck - 0.02, Z + 0.26), v(0.06, deck + 0.08, Z + 0.14), v(0.03, deck + 0.2, Z + 0.035), v(0.03, Y - 0.2, Z + 0.035), v(0.02, Y - 0.06, Z + 0.16), v(0, Y, Z + 0.1)]);
  root.add(mesh([new THREE.BoxGeometry(0.2, 0.05, 0.14).translate(0, deck - 0.02, Z + 0.3), new THREE.TubeGeometry(cable, 24, 0.007, 5, false)], material("#17181b", { roughness: 0.7 })));
  const head = new THREE.Group();
  head.position.set(0, Y, Z);
  head.rotation.x = -0.1;
  // The shell: a deep round bowl, closed behind, open to the bow (-z).
  const shell = new THREE.LatheGeometry([[0, 0.13], [0.035, 0.125], [0.075, 0.095], [0.1, 0.04], [0.108, -0.03], [0.108, -0.05]].map(([r, d]) => new THREE.Vector2(r, d)), 24).rotateX(Math.PI / 2);
  const peak = new THREE.CylinderGeometry(0.116, 0.122, 0.085, 18, 1, true, -1.05, 2.1).rotateX(-Math.PI / 2).translate(0, 0, -0.085);
  const shellMaterial = material("#23405e", { metalness: 0.35, roughness: 0.4, side: THREE.DoubleSide });
  head.add(mesh([shell, peak], shellMaterial));
  const chrome = material("#d5d9de", { metalness: 0.8, roughness: 0.25 });
  head.add(
    mesh(
      [
        new THREE.TorusGeometry(0.104, 0.012, 8, 28).translate(0, 0, -0.052),
        // The guard: two bars across, one down.
        ...[-0.036, 0.036].map((y) => new THREE.CylinderGeometry(0.0035, 0.0035, 0.2, 5).rotateZ(Math.PI / 2).translate(0, y, -0.084)),
        new THREE.CylinderGeometry(0.0035, 0.0035, 0.208, 5).translate(0, 0, -0.088),
        // The yoke's two knobs.
        ...[-1, 1].map((s) => new THREE.CylinderGeometry(0.017, 0.017, 0.024, 10).rotateZ(Math.PI / 2).translate(s * 0.134, 0, 0)),
      ],
      chrome
    )
  );
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 6, 0, Math.PI * 2, 0, 0.52).rotateX(-Math.PI / 2).translate(0, 0, 0.12), new THREE.MeshBasicMaterial({ color: "#fff0c4", toneMapped: false }));
  lens.name = "lens";
  lens.userData.navIgnore = true;
  head.add(lens);
  root.add(head);
  // The yoke: half a hoop under the lamp, standing on the post.
  root.add(mesh([new THREE.TorusGeometry(0.125, 0.009, 6, 18, Math.PI).rotateZ(Math.PI).translate(0, Y, Z), new THREE.CylinderGeometry(0.026, 0.026, 0.03, 10).translate(0, Y - 0.135, Z)], steel));
  const shine = { transparent: true, opacity: 0.04, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide };
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(5, 10).rotateX(-Math.PI / 2).translate(0, 0.1, -8.2), new THREE.MeshBasicMaterial({ ...shine, map: waterShine(), color: new THREE.Color("#ffcf80").multiplyScalar(2.4) }));
  beam.name = "beam";
  beam.userData.navIgnore = true;
  beam.renderOrder = 2; // after the sea, which would dim it
  const halo = new THREE.MeshBasicMaterial({ ...shine, map: lightPool(), color: "#ffe6b4" });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).translate(0, 0.056, 0), halo);
  glow.onBeforeRender = () => void (halo.opacity = Math.min(1, beam.material.opacity * 1.6));
  glow.position.set(0, Y, Z - 0.11);
  glow.userData.navIgnore = true;
  glow.renderOrder = 2;
  beam.add(glow);
  for (const o of [beam, glow, lens]) o.raycast = () => {};
  root.add(beam);
}

export function buildVehicle(kind: Vehicle): Built {
  const root = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  if (kind === "bike") {
    // A mamachari: cream step-through frame, front basket, chain guard, bell.
    const frame = material("#efe2c4", { roughness: 0.4, metalness: 0.2 });
    const chrome = material("#c9cdd3", { metalness: 0.75, roughness: 0.3 });
    wheels.push(wheel(0.33, -0.55), wheel(0.33, 0.55));
    root.add(...wheels);
    root.add(
      mesh(
        [
          tube(0.022, v(0, 0.36, 0.06), v(0, 0.82, -0.42)), // down tube, low: the step-through
          tube(0.022, v(0, 0.36, 0.06), v(0, 0.86, 0.22)), // seat tube
          tube(0.018, v(0, 0.36, 0.06), v(0, 0.33, 0.55)), // chain stay
          tube(0.016, v(0, 0.72, 0.18), v(0, 0.33, 0.55)), // seat stay
          tube(0.02, v(0, 0.82, -0.42), v(0, 0.33, -0.55)), // fork
          new THREE.BoxGeometry(0.03, 0.05, 0.42).translate(0.05, 0.36, 0.34), // chain guard
          new THREE.BoxGeometry(0.06, 0.012, 0.5).translate(0, 0.69, 0.56), // rear rack
        ],
        frame
      )
    );
    root.add(
      mesh(
        [
          tube(0.014, v(0, 0.82, -0.42), v(0, 0.98, -0.42)), // stem
          tube(0.013, v(-0.28, 0.98, -0.4), v(0.28, 0.98, -0.4)), // handlebar
          new THREE.CylinderGeometry(0.022, 0.026, 0.05, 12).rotateX(Math.PI / 2).translate(0, 0.78, -0.53), // headlamp
          new THREE.CylinderGeometry(0.085, 0.085, 0.01, 20).rotateZ(Math.PI / 2).translate(0.045, 0.36, 0.06), // chainring
          tube(0.01, v(0.06, 0.36, 0.06), v(0.06, 0.28, 0.0)), // crank, right
          tube(0.01, v(-0.04, 0.36, 0.06), v(-0.04, 0.44, 0.12)), // crank, left
          tube(0.008, v(0.04, 0.33, 0.4), v(0.09, 0.015, 0.47)), // kickstand
          new THREE.CylinderGeometry(0.012, 0.012, 0.06, 6).translate(-0.04, 0.82, 0.24), // saddle springs
          new THREE.CylinderGeometry(0.012, 0.012, 0.06, 6).translate(0.04, 0.82, 0.24),
          new THREE.BoxGeometry(0.36, 0.012, 0.012).translate(0, 0.97, -0.53), // the basket's rim
          new THREE.BoxGeometry(0.36, 0.012, 0.012).translate(0, 0.97, -0.79),
          new THREE.BoxGeometry(0.33, 0.006, 0.25).translate(0, 0.75, -0.66), // and its floor
        ],
        chrome
      )
    );
    // A brass dome bell by the right grip, its lever to the thumb.
    root.add(
      mesh(
        [
          new THREE.SphereGeometry(0.038, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(0.17, 0.995, -0.4),
          new THREE.CylinderGeometry(0.039, 0.039, 0.008, 16).translate(0.17, 0.995, -0.4),
          new THREE.BoxGeometry(0.008, 0.006, 0.04).rotateY(0.5).translate(0.2, 0.99, -0.38),
        ],
        material("#f0c056", { metalness: 0.85, roughness: 0.18 })
      )
    );
    root.add(mesh([new THREE.CylinderGeometry(0.016, 0.016, 0.1, 10).rotateZ(Math.PI / 2).translate(0.25, 0.98, -0.4), new THREE.CylinderGeometry(0.016, 0.016, 0.1, 10).rotateZ(Math.PI / 2).translate(-0.25, 0.98, -0.4)], material("#1d1b1a", { roughness: 0.85 }))); // grips
    root.add(mesh([mudguard(0.33, 0.33, -0.55), mudguard(0.33, 0.33, 0.55)], frame));
    root.add(mesh([new THREE.SphereGeometry(0.5, 14, 8).scale(0.18, 0.07, 0.27).translate(0, 0.875, 0.24)], material("#5a3a28", { roughness: 0.55 }))); // a sprung leather saddle
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 12).translate(0, 0, 0.001).rotateY(Math.PI).translate(0, 0.78, -0.556), new THREE.MeshBasicMaterial({ color: "#fff6d6", toneMapped: false }));
    lens.userData.navIgnore = true;
    root.add(lens);
    // The basket: a wire box, open on top.
    const basket = new THREE.Group();
    const wire = material("#b8bdc4", { metalness: 0.6, roughness: 0.35, wireframe: true });
    basket.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.26, 4, 3, 3), wire));
    basket.position.set(0, 0.86, -0.66);
    root.add(basket);
  } else if (kind === "skateboard") {
    root.add(mesh([new THREE.BoxGeometry(0.21, 0.018, 0.78).translate(0, 0.085, 0)], material("#d9733f", { roughness: 0.6 })));
    root.add(mesh([new THREE.BoxGeometry(0.16, 0.02, 0.05).translate(0, 0.06, -0.27), new THREE.BoxGeometry(0.16, 0.02, 0.05).translate(0, 0.06, 0.27)], material("#b9bec6", { metalness: 0.7 })));
    for (const z of [-0.27, 0.27])
      for (const x of [-0.08, 0.08]) {
        const w = new THREE.Group();
        w.position.set(x, 0.03, z);
        w.add(mesh([new THREE.CylinderGeometry(0.03, 0.03, 0.035, 12).rotateZ(Math.PI / 2)], material("#f2efe6")));
        w.userData.wheel = 0.03;
        wheels.push(w);
        root.add(w);
      }
  } else if (kind === "rover") {
    buildRover(root, wheels);
  } else if (kind === "boat") {
    buildBangka(root, wheels);
  } else {
    // A moped: a step-through body with a leg shield, a long seat, a headlight.
    const body = material("#8fc5d8", { roughness: 0.35, metalness: 0.15 });
    wheels.push(wheel(0.22, -0.58), wheel(0.22, 0.56));
    root.add(...wheels);
    root.add(
      mesh(
        [
          rounded(0.3, 0.06, 0.62, 0.3).translate(0, 0.3, 0.02), // floorboard
          rounded(0.34, 0.52, 0.09).translate(0, 0.56, -0.36), // leg shield
          rounded(0.35, 0.32, 0.54).translate(0, 0.48, 0.42), // rear body
          rounded(0.17, 0.2, 0.16).translate(0, 0.85, -0.45), // headset cowl, under the bar, the lamp in its face
          new THREE.CylinderGeometry(0.05, 0.05, 0.5, 10).translate(0, 0.62, -0.44).rotateX(0), // steering column
          mudguard(0.22, 0.22, -0.58, Math.PI * 0.6), // front mudguard
        ],
        body
      )
    );
    root.add(mesh([rounded(0.27, 0.09, 0.52, 0.5).translate(0, 0.7, 0.36)], material("#2b2724", { roughness: 0.75 }))); // seat
    root.add(
      mesh(
        [
          tube(0.012, v(-0.14, 0.76, 0.6), v(0.14, 0.76, 0.6)), // grab rail behind the seat
          tube(0.01, v(-0.14, 0.76, 0.6), v(-0.14, 0.72, 0.42)),
          tube(0.01, v(0.14, 0.76, 0.6), v(0.14, 0.72, 0.42)),
          tube(0.008, v(-0.2, 0.98, -0.46), v(-0.24, 1.12, -0.44)), // mirrors' stalks
          tube(0.008, v(0.2, 0.98, -0.46), v(0.24, 1.12, -0.44)),
          new THREE.CylinderGeometry(0.035, 0.035, 0.01, 14).rotateX(Math.PI / 2).translate(-0.245, 1.15, -0.44),
          new THREE.CylinderGeometry(0.035, 0.035, 0.01, 14).rotateX(Math.PI / 2).translate(0.245, 1.15, -0.44),
          tube(0.025, v(0.16, 0.28, 0.1), v(0.17, 0.3, 0.72)), // exhaust
          new THREE.TorusGeometry(0.066, 0.01, 6, 18).translate(0, 0.9, -0.535), // the headlight's bezel
        ],
        material("#c9cdd3", { metalness: 0.8, roughness: 0.25 })
      )
    );
    root.add(mesh([new THREE.CylinderGeometry(0.018, 0.018, 0.1, 10).rotateZ(Math.PI / 2).translate(0.27, 0.98, -0.46), new THREE.CylinderGeometry(0.018, 0.018, 0.1, 10).rotateZ(Math.PI / 2).translate(-0.27, 0.98, -0.46)], material("#1d1b1a", { roughness: 0.85 }))); // grips
    const tail = new THREE.Mesh(rounded(0.1, 0.04, 0.03).translate(0, 0.6, 0.7), new THREE.MeshBasicMaterial({ color: "#ff3b3b", toneMapped: false }));
    tail.userData.navIgnore = true;
    root.add(tail);
    root.add(mesh([tube(0.015, v(-0.3, 0.98, -0.46), v(0.3, 0.98, -0.46))], material("#c9cdd3", { metalness: 0.75, roughness: 0.3 })));
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10).translate(0, 0.9, -0.52), new THREE.MeshBasicMaterial({ color: "#fff6d6", toneMapped: false }));
    light.userData.navIgnore = true;
    root.add(light);
    // Where it shines: a soft pool of light on the ground ahead, one flat
    // card (ExerLayer brightens it at night; your own moped also casts a
    // real spotlight). A see-through cone read as a traffic cone.
    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 4).rotateX(-Math.PI / 2).translate(0, 0.03, -2.7),
      new THREE.MeshBasicMaterial({ map: lightPool(), color: "#fff2c8", transparent: true, opacity: 0.04, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 })
    );
    beam.name = "beam";
    beam.userData.navIgnore = true;
    root.add(beam);
  }
  return { root, wheels };
}

/**
 * The Moon's rover, an open two-seat buggy in the manner of the ones that
 * drove there: a flat chassis on six mesh wheels under orange fenders,
 * two bucket seats, a T-handle between them, a console of screens, a
 * high-gain dish on a mast, a solar wing and a tool bin behind. Ahead is
 * -z. The rider sits in the left seat, at the origin, so its middle is to
 * their right; a passenger rides in the right one (ExerLayer's BEHIND).
 */
export const ROVER_MID = 0.42;

/** The rover's surfaces, drawn once on small canvases and shared. */
const roverTextures = new Map<string, THREE.Texture | null>();
function roverTexture(name: string, size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void, repeat: [number, number] = [1, 1]) {
  if (roverTextures.has(name)) return roverTextures.get(name)!;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  roverTextures.set(name, t);
  return t;
}
const roverRand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
/** Solar cells: dark blue squares, silver lines between and across them. */
const solarCells = () =>
  roverTexture("cells", 256, (ctx, n) => {
    ctx.fillStyle = "#c9ced6";
    ctx.fillRect(0, 0, n, n);
    const cell = n / 4;
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const g = ctx.createLinearGradient(i * cell, j * cell, (i + 1) * cell, (j + 1) * cell);
        g.addColorStop(0, "#1d3f86");
        g.addColorStop(1, "#13285a");
        ctx.fillStyle = g;
        ctx.fillRect(i * cell + 3, j * cell + 3, cell - 6, cell - 6);
        ctx.strokeStyle = "rgba(200,210,230,0.45)";
        ctx.lineWidth = 1.5;
        for (let k = 1; k < 4; k++) {
          ctx.beginPath();
          ctx.moveTo(i * cell + (k * cell) / 4, j * cell + 3);
          ctx.lineTo(i * cell + (k * cell) / 4, (j + 1) * cell - 3);
          ctx.stroke();
        }
      }
  }, [3, 2]);
/** Gold foil, crinkled: patches of brighter and darker gold. */
const goldFoil = () =>
  roverTexture("foil", 256, (ctx, n) => {
    ctx.fillStyle = "#c9a640";
    ctx.fillRect(0, 0, n, n);
    const r = roverRand(5);
    for (let i = 0; i < 90; i++) {
      const x = r() * n, y = r() * n, w = 10 + r() * 40, h = 10 + r() * 40;
      ctx.fillStyle = r() < 0.5 ? `rgba(255,236,150,${0.15 + r() * 0.35})` : `rgba(110,80,20,${0.15 + r() * 0.3})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + r() * h * 0.4);
      ctx.lineTo(x + w * 0.7, y + h);
      ctx.lineTo(x - w * 0.2, y + h * 0.6);
      ctx.fill();
    }
  });
/** The chassis' plating: panels with seams, bolts at their corners. */
const plating = () =>
  roverTexture("plating", 256, (ctx, n) => {
    ctx.fillStyle = "#8a9098";
    ctx.fillRect(0, 0, n, n);
    ctx.strokeStyle = "#5c6168";
    ctx.lineWidth = 3;
    for (const v of [n / 3, (2 * n) / 3]) {
      ctx.beginPath();
      ctx.moveTo(v, 0);
      ctx.lineTo(v, n);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, n / 2);
    ctx.lineTo(n, n / 2);
    ctx.stroke();
    ctx.fillStyle = "#b8bec6";
    for (const x of [8, n / 3 - 8, n / 3 + 8, (2 * n) / 3 - 8, (2 * n) / 3 + 8, n - 8])
      for (const y of [8, n / 2 - 8, n / 2 + 8, n - 8]) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    const r = roverRand(9);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(0,0,0,${r() * 0.08})`;
      ctx.fillRect(r() * n, r() * n, 2 + r() * 6, 1);
    }
  }, [2, 3]);
/** Seat fabric: a woven blue. */
const weave = () =>
  roverTexture("weave", 64, (ctx, n) => {
    ctx.fillStyle = "#3a5a8a";
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < n; i += 4) {
      ctx.fillStyle = i % 8 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.12)";
      ctx.fillRect(i, 0, 2, n);
      ctx.fillRect(0, i, n, 2);
    }
  }, [4, 4]);
/** The tool bin's side: white, hazard stripes along its foot, its name. */
const binSide = () =>
  roverTexture("bin", 256, (ctx, n) => {
    ctx.fillStyle = "#e9e7e2";
    ctx.fillRect(0, 0, n, n);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, n * 0.78, n, n * 0.22);
    ctx.clip();
    for (let x = -n; x < n * 2; x += 28) {
      ctx.fillStyle = "#e8c13a";
      ctx.beginPath();
      ctx.moveTo(x, n);
      ctx.lineTo(x + 14, n);
      ctx.lineTo(x + 14 + n * 0.22, n * 0.78);
      ctx.lineTo(x + n * 0.22, n * 0.78);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = "#2c3038";
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SEIZA ROVER", n / 2, n * 0.38);
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("月面ローバー", n / 2, n * 0.6);
    ctx.strokeStyle = "#e07a3f";
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, n - 20, n * 0.66);
  });
/** The dashboard's screens: a map with the route, and the battery and speed. */
const screenTexture = (which: "map" | "gauges") =>
  roverTexture(`screen-${which}`, 128, (ctx, n) => {
    ctx.fillStyle = "#06121c";
    ctx.fillRect(0, 0, n, n);
    if (which === "map") {
      ctx.strokeStyle = "rgba(124,255,158,0.25)";
      for (let i = 0; i < n; i += 16) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, n);
        ctx.moveTo(0, i);
        ctx.lineTo(n, i);
        ctx.stroke();
      }
      ctx.strokeStyle = "#7cff9e";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(14, 110);
      ctx.bezierCurveTo(40, 60, 80, 100, 112, 22);
      ctx.stroke();
      ctx.fillStyle = "#ffcf5a";
      ctx.beginPath();
      ctx.arc(62, 80, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#4fd8ff";
      ctx.font = "bold 18px sans-serif";
      ctx.fillText("BATT", 10, 26);
      ctx.fillStyle = "rgba(79,216,255,0.25)";
      ctx.fillRect(10, 34, 108, 14);
      ctx.fillStyle = "#4fd8ff";
      ctx.fillRect(10, 34, 82, 14);
      ctx.fillText("18 km/h", 10, 82);
      ctx.strokeStyle = "#4fd8ff";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(96, 104, 16, Math.PI, Math.PI * 1.7);
      ctx.stroke();
    }
  });
function buildRover(root: THREE.Group, wheels: THREE.Object3D[]) {
  const x = ROVER_MID;
  const steel = material("#7d838a", { metalness: 0.55, roughness: 0.4 });
  const dark = material("#2c3038", { roughness: 0.6 });
  const orange = material("#e07a3f", { roughness: 0.5 });
  const seatBlue = material("#ffffff", { roughness: 0.85, map: weave() });
  const white = material("#e9e7e2", { roughness: 0.45 });
  const gold = material("#ffffff", { metalness: 0.7, roughness: 0.32, map: goldFoil() });
  const plated = material("#ffffff", { metalness: 0.45, roughness: 0.5, map: plating() });
  const bin = material("#ffffff", { roughness: 0.5, map: binSide() });
  for (const side of [-1, 1])
    for (const z of [-1.1, 0, 1.1]) {
      const w = new THREE.Group();
      w.position.set(x + side * 1.0, 0.36, z);
      // A fat mesh tyre with treads round it, and a hub.
      w.add(mesh([new THREE.CylinderGeometry(0.36, 0.36, 0.24, 20).rotateZ(Math.PI / 2)], material("#4a4d52", { roughness: 0.9 })));
      const treads: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 12; k++) treads.push(new THREE.BoxGeometry(0.25, 0.035, 0.06).translate(0, 0.365, 0).rotateX((k / 12) * Math.PI * 2));
      w.add(mesh(treads, dark));
      w.add(mesh([new THREE.CylinderGeometry(0.13, 0.13, 0.26, 12).rotateZ(Math.PI / 2)], steel));
      w.userData.wheel = 0.36;
      wheels.push(w);
      root.add(w);
    }
  const arms: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) for (const z of [-1.1, 0, 1.1]) arms.push(new THREE.BoxGeometry(0.22, 0.12, 0.2).translate(x + side * 0.88, 0.4, z));
  root.add(mesh([rounded(1.8, 0.16, 3.0, 0.15).translate(x, 0.48, 0)], plated));
  root.add(mesh(arms, steel));
  const fenders: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) for (const z of [-1.1, 0, 1.1]) fenders.push(new THREE.BoxGeometry(0.3, 0.035, 0.82).translate(x + side * 1.0, 0.78, z));
  root.add(mesh(fenders, orange));
  // Gold foil on the battery box under the seats.
  root.add(mesh([new THREE.BoxGeometry(1.5, 0.1, 0.9).translate(x, 0.6, 0.15)], gold));
  // Two bucket seats.
  const seats: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) seats.push(rounded(0.52, 0.08, 0.5, 0.4).translate(x + side * ROVER_MID, 0.68, 0.12), rounded(0.5, 0.5, 0.08, 0.4).translate(x + side * ROVER_MID, 0.95, 0.4));
  root.add(mesh(seats, seatBlue));
  // Seat frames, footrests, the T-handle between the seats, a grab bar on the left.
  const frame: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const sx = x + side * ROVER_MID;
    frame.push(tube(0.018, v(sx - 0.24, 0.66, 0.42), v(sx - 0.24, 1.18, 0.44)), tube(0.018, v(sx + 0.24, 0.66, 0.42), v(sx + 0.24, 1.18, 0.44)), tube(0.015, v(sx - 0.24, 1.18, 0.44), v(sx + 0.24, 1.18, 0.44)));
    frame.push(new THREE.BoxGeometry(0.46, 0.03, 0.22).translate(sx, 0.58, -0.55));
  }
  frame.push(tube(0.022, v(0.3, 0.6, -0.28), v(0.3, 0.84, -0.28)), tube(0.018, v(0.25, 0.86, -0.28), v(0.35, 0.86, -0.28)));
  frame.push(tube(0.018, v(-0.3, 0.62, -0.36), v(-0.3, 0.86, -0.28)), tube(0.018, v(-0.3, 0.86, -0.28), v(-0.3, 0.86, 0.0)));
  root.add(mesh(frame, steel));
  // The console ahead, and two lit screens on it.
  root.add(mesh([rounded(1.1, 0.3, 0.26, 0.3).translate(x, 0.82, -0.98)], dark));
  for (const dx of [-0.26, 0.26]) {
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.18), new THREE.MeshBasicMaterial({ map: screenTexture(dx < 0 ? "map" : "gauges"), toneMapped: false }));
    screen.position.set(x + dx, 0.9, -0.84);
    screen.rotation.x = -0.35;
    screen.userData.navIgnore = true;
    root.add(screen);
  }
  // The mast and its dish, a low-gain antenna, the solar wing, the tool bin and its tools.
  root.add(mesh([tube(0.03, v(x - 0.55, 0.56, -1.2), v(x - 0.55, 1.75, -1.2)), tube(0.012, v(x + 0.6, 0.56, -1.25), v(x + 0.6, 1.35, -1.25))], steel));
  root.add(mesh([new THREE.SphereGeometry(0.34, 18, 8, 0, Math.PI * 2, 0, 0.75).rotateX(-Math.PI / 2 - 0.35).translate(x - 0.55, 1.82, -1.1)], white));
  root.add(mesh([new THREE.CylinderGeometry(0.03, 0.03, 0.18, 8).rotateX(-0.35).translate(x - 0.55, 1.86, -1.25)], gold));
  root.add(mesh([new THREE.BoxGeometry(1.2, 0.03, 0.62).rotateX(0.12).translate(x, 0.84, 1.3)], material("#ffffff", { metalness: 0.4, roughness: 0.3, map: solarCells() })));
  // The wing's silver frame.
  root.add(mesh([new THREE.BoxGeometry(1.26, 0.035, 0.04).rotateX(0.12).translate(x, 0.845, 1.0), new THREE.BoxGeometry(1.26, 0.035, 0.04).rotateX(0.12).translate(x, 0.82, 1.6), new THREE.BoxGeometry(0.04, 0.035, 0.66).rotateX(0.12).translate(x - 0.62, 0.84, 1.3), new THREE.BoxGeometry(0.04, 0.035, 0.66).rotateX(0.12).translate(x + 0.62, 0.84, 1.3)], steel));
  root.add(mesh([new THREE.BoxGeometry(1.15, 0.24, 0.5).translate(x, 0.68, 0.98)], bin));
  root.add(mesh([tube(0.015, v(x - 0.3, 0.8, 1.0), v(x - 0.36, 1.02, 1.06)), tube(0.015, v(x + 0.2, 0.8, 1.0), v(x + 0.32, 0.98, 0.98))], orange));
  // Its shadow on the ground, soft, one draw: a ridden rover casts no real one.
  const footprint = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 3.6).rotateX(-Math.PI / 2).translate(x, 0.02, 0),
    new THREE.MeshBasicMaterial({ map: groundShadow(), transparent: true, depthWrite: false, opacity: 0.7, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  footprint.name = "footprint";
  footprint.userData.navIgnore = true;
  footprint.renderOrder = -1;
  root.add(footprint);
  // Headlamps, lit.
  for (const dx of [-0.6, 0.6]) {
    const lamp = new THREE.Mesh(rounded(0.16, 0.08, 0.04).translate(x + dx, 0.6, -1.52), new THREE.MeshBasicMaterial({ color: "#fff6d8", toneMapped: false }));
    lamp.userData.navIgnore = true;
    root.add(lamp);
  }
}

/** A soft dark patch, for a ride's shadow on the ground. */
let shade: THREE.CanvasTexture | null = null;
function groundShadow(): THREE.Texture | null {
  if (shade || typeof document === "undefined") return shade;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, "rgba(0,0,0,0.5)");
  g.addColorStop(0.6, "rgba(0,0,0,0.3)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  shade = new THREE.CanvasTexture(canvas);
  return shade;
}

/** A boat lamp's light on the water: a fan opening out ahead, brightest a
 *  little way out, broken into streaks across it as the ripples break it. */
let shineMap: THREE.CanvasTexture | null = null;
function waterShine(): THREE.Texture | null {
  if (shineMap || typeof document === "undefined") return shineMap;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  // How bright it is `t` of the way out (0 at the bow), and how wide.
  const lit = (t: number) => Math.min(1, t / 0.12) * Math.pow(1 - t, 1.2);
  const half = (t: number) => 8 + 50 * Math.pow(t, 0.8);
  for (let y = 0; y < 256; y++) {
    const t = 1 - y / 255;
    const w = half(t);
    const g = ctx.createLinearGradient(64 - w, 0, 64 + w, 0);
    for (const [at, a] of [[0, 0], [0.25, 0.3], [0.5, 0.75], [0.75, 0.3], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${(a * lit(t)).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(64 - w, y, w * 2, 1);
  }
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 150; k++) {
    const t = 0.06 + 0.9 * random();
    const off = random() + random() - 1;
    const x = 64 + off * half(t) * 0.85;
    const w = 4 + 11 * random();
    ctx.fillStyle = `rgba(255,255,255,${(1.1 * lit(t) * (1 - Math.abs(off)) * (0.4 + 0.6 * random())).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, (1 - t) * 255, w, 0.7 + random() * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  shineMap = new THREE.CanvasTexture(canvas);
  return shineMap;
}

/** The headlight's pool: brightest by the wheel, fading out ahead and to the sides. */
let pool: THREE.CanvasTexture | null = null;
function lightPool(): THREE.Texture | null {
  if (pool || typeof document === "undefined") return pool;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  // An ellipse that's faded to nothing well inside the card's edges.
  ctx.scale(1, 2);
  const glow = ctx.createRadialGradient(32, 36, 0, 32, 36, 27);
  glow.addColorStop(0, "rgba(255,255,255,1)");
  glow.addColorStop(0.5, "rgba(255,255,255,0.45)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  pool = new THREE.CanvasTexture(canvas);
  return pool;
}

/** The ride's own height in metres where the rider's hands go: the grips. */
const GRIPS: Partial<Record<Vehicle, { x: number; y: number; z: number }>> = {
  bike: { x: 0.25, y: 0.995, z: -0.39 },
  moped: { x: 0.27, y: 0.995, z: -0.45 },
  // The T-handle between the seats on the right, the grab bar on the left.
  rover: { x: 0.3, y: 0.86, z: -0.28 },
};

/** The metre height these rides are drawn for: an eye height of 1.55. */
export const RIDE_EYE = 1.55;

/** How a ride is going, for the rider's body to answer: seconds, metres a
 *  second, how fast it's turning (radians a second, left positive), and
 *  how long it's been in the air (a jump), seconds. */
export interface RideMotion {
  t: number;
  speed: number;
  turn: number;
  air: number;
  /** Eased 0 to 1: off the ground (a jump), and stopped (a foot down). */
  aloft?: number;
  stopped?: number;
  /** Eased 0 to 1: being pushed backward with the feet, and how far along those steps are. */
  backing?: number;
  backPhase?: number;
}
const STILL: RideMotion = { t: 0, speed: 0, turn: 0, air: 0 };
const mix = (a: [number, number, number], b: [number, number, number], k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Pushing a ride backward with the feet: both down, stepping back one
 *  after the other, leaning a little forward over the bars. */
function walkBack(out: BodyPose, motion: RideMotion, wide: number) {
  const back = motion.backing ?? 0;
  if (back <= 0) return;
  const a = (motion.backPhase ?? 0) * Math.PI * 2;
  out.left = mix(out.left, [-wide, -0.04 + 0.1 * Math.sin(a), 0.035 * Math.max(0, Math.cos(a))], back);
  out.right = mix(out.right, [wide, -0.04 - 0.1 * Math.sin(a), 0.035 * Math.max(0, -Math.cos(a))], back);
  out.lean += 0.08 * back;
}

/** The trick a skateboarder does in the air, by jump: a kickflip, a 360
 *  shove-it, a grab, in turn. */
export const TRICKS = ["kickflip", "shove-it", "grab"] as const;
export type Trick = (typeof TRICKS)[number];

/**
 * How the rider sits or stands, for a pedal stroke at `phase` (radians,
 * from the distance ridden), in the body frame the hand and foot targets
 * use: eye heights, x right, y up, z back. With `motion`, the body
 * answers the ride as a real one does: leaning into a turn, the shoulders
 * rocking with the pedals, a moped's bump of the road, a board's carving
 * sway and pumping knees, and tucked up in the air over a jump.
 */
export function riderPose(kind: Vehicle, phase: number, out: BodyPose, motion: RideMotion = STILL, trick: Trick = "kickflip"): BodyPose {
  const moving = Math.min(1, motion.speed / 3);
  // Into the turn: a left turn leans left (tilt is toward the right).
  const into = Math.max(-0.3, Math.min(0.3, -motion.turn * 0.22)) * moving;
  out.twist = 0;
  out.tilt = 0;
  out.shiftX = 0;
  out.nod = 0;
  out.carry = 0;
  out.head = 0.85;
  if (kind === "bike") {
    // Leaning to the bars, feet going round on the pedals, half a turn apart.
    out.lean = 0.32;
    out.drop = 0.03;
    out.shiftZ = 0.11;
    // Over the top and forward, down and back: a forward stroke as the phase
    // (the distance ridden) grows. Offsets are [right, back, lift].
    const pedal = (p: number): [number, number, number] => [0, -0.06 - 0.07 * Math.sin(p), 0.12 + 0.07 * Math.cos(p)];
    out.left = [-0.05, ...pedal(phase).slice(1)] as [number, number, number];
    out.right = [0.05, ...pedal(phase + Math.PI).slice(1)] as [number, number, number];
    // The shoulders and hips rock with each stroke; lower to the bars when fast.
    out.twist = 0.07 * Math.sin(phase) * moving;
    out.tilt = into + 0.025 * Math.sin(phase) * moving;
    out.nod = 0.03 * Math.sin(phase * 2) * moving;
    out.lean += 0.05 * moving;
    // Stopped, the left foot comes off its pedal to the ground, to balance.
    const stop = motion.stopped ?? 0;
    if (stop > 0) {
      out.left = mix(out.left, [-0.13, -0.02, 0], stop);
      out.tilt += -0.06 * stop;
    }
    walkBack(out, motion, 0.13);
  } else if (kind === "moped") {
    // Sat upright on the long seat, feet flat on the floorboard.
    out.lean = 0.12;
    out.drop = 0.16;
    out.shiftZ = 0.06;
    out.left = [-0.05, -0.12, 0.13];
    out.right = [0.05, -0.12, 0.13];
    // Stopped, both feet come off the floorboard to the ground.
    const stop = motion.stopped ?? 0;
    if (stop > 0) {
      out.left = mix(out.left, [-0.15, -0.1, 0], stop);
      out.right = mix(out.right, [0.15, -0.1, 0], stop);
    }
    walkBack(out, motion, 0.15);
    // The road comes up through the seat; into the turns, less than a bike.
    out.tilt = into * 0.8;
    out.drop += 0.006 * Math.sin(motion.t * 11) * moving;
    out.nod = 0.015 * Math.sin(motion.t * 7) * moving;
  } else if (kind === "boat") {
    // Sat on the stern thwart, feet on the hull's floor a little ahead,
    // knees bent up from them, leaning in a touch; the swell rocking them a
    // little all the while (the waves themselves: ExerLayer, from the sea).
    // (The feet were lifted level with the hips, legs held out stiff over
    // the floor, the body tipped back to match.)
    out.lean = 0.12;
    out.drop = 0.3;
    out.shiftZ = 0.06;
    out.left = [-0.12, -0.3, 0];
    out.right = [0.12, -0.3, 0];
    out.tilt = into * 0.25;
    out.nod = 0;
  } else if (kind === "rover") {
    // Sat back in a bucket seat, feet forward on the deck, a hand on the
    // T-handle; the ground's bumps come up through the wheels.
    out.lean = 0.02;
    out.drop = 0.2;
    out.shiftZ = 0.08;
    out.left = [-0.09, -0.26, 0.22];
    out.right = [0.09, -0.26, 0.22];
    out.tilt = into * 0.35;
    out.drop += 0.008 * Math.sin(motion.t * 9) * moving;
    out.nod = 0.012 * Math.sin(motion.t * 6.3) * moving;
  } else {
    // Standing on the board, one foot ahead of the other, knees soft.
    out.lean = 0.08;
    out.drop = 0.05;
    out.shiftZ = 0;
    out.twist = 0.25;
    out.left = [0.02, -0.17, 0.04];
    out.right = [-0.02, 0.13, 0.04];
    // Carving: a slow sway from edge to edge, the knees pumping, more into a turn.
    out.tilt = into * 1.3 + 0.05 * Math.sin(motion.t * 1.4) * moving;
    out.twist = 0.25 + 0.05 * Math.sin(motion.t * 1.4) * moving;
    out.drop = 0.05 + 0.025 * (0.5 + 0.5 * Math.sin(motion.t * 2.1)) * moving;
    // Into the tuck and out of it smoothly (aloft eases), never a snap:
    // knees up over the board, the feet with it; a grab reaches down.
    const up = motion.aloft ?? (motion.air > 0 ? 1 : 0);
    if (up > 0) {
      out.drop += ((trick === "grab" ? 0.24 : 0.17) - out.drop) * up;
      out.lean += ((trick === "grab" ? 0.35 : 0.18) - out.lean) * up;
      out.left = mix(out.left, [0.02, -0.17, 0.1], up);
      out.right = mix(out.right, [-0.02, 0.13, 0.1], up);
    }
  }
  return out;
}

/** Where each hand grips, or null (on a skateboard the arms hang free). */
export function gripTarget(kind: Vehicle, side: "left" | "right", out: HandTarget): HandTarget | null {
  const grip = GRIPS[kind];
  if (!grip) return null;
  const m = side === "right" ? 1 : -1;
  out.pos[0] = (m * grip.x) / RIDE_EYE;
  out.pos[1] = grip.y / RIDE_EYE;
  out.pos[2] = grip.z / RIDE_EYE + 0.05;
  out.blade[0] = -m;
  out.blade[1] = 0;
  out.blade[2] = 0;
  out.fingers[0] = 0;
  out.fingers[1] = -0.3;
  out.fingers[2] = -1;
  out.curl = 0.9;
  return out;
}
