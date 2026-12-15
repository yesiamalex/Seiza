/**
 * The beach made a resort, where the meadow comes out onto the sand: sun
 * loungers to lie on under striped umbrellas, a towel on each, little side
 * tables with a drink; a nipa-hut beach bar (a kubo) at the north end; a
 * lifeguard's chair; and the pier, out over the water, with a bangka moored
 * off its end: click it to take it out (fishing.ts and the rides add-on do
 * the rest). One mesh for all of it but the moored boat and the umbrellas'
 * canvas.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { boatOnWaves } from "./seaWaves";
import { Builder, Clickable, canvasTexture, noRaycast, paint } from "../kit";
import { SeatPad } from "../SeatPad";
import { bedSeat, makeObstacle, PIER, pierHeight, SEAT_HEIGHT, setBeachObstacles, SHORE, type Obstacle, type Seat } from "../layout";
import { CART_X, CART_Z, KUBO, LIFEGUARD, LIFEGUARD_SEAT, LOUNGE_Z, loungeX, MOORED, PAIR, sandAt, STOOL_DZ, STOOL_TOP, TORCHES } from "./resortPlan";
import { ResortLights } from "./ResortLights";
import { buildVehicle } from "../../addons/exer/vehicles";
import { setVehicle } from "../../addons/exer/ride";
import { warpSelf } from "../../player/selfWarp";
import { L } from "../../i18n/lang";

/** Facing the sea (+x): an avatar at yaw y faces (-sin y, -cos y). */
const TO_SEA = -Math.PI / 2;

export function resortSeats(): Seat[] {
  const seats: Seat[] = [];
  for (const z of LOUNGE_Z)
    for (const dz of PAIR) {
      const x = loungeX(z);
      // Lying back on it, head up the beach, feet to the sea: hips a little seaward of its middle.
      seats.push(bedSeat(`beach-lounger-${z}-${dz > 0 ? 1 : 0}`, [x + 0.15, z + dz], sandAt(x, z) + 0.38, TO_SEA, "Sun lounger", [x - 1.2, z + dz]));
    }
  // Up in the lifeguard's chair, watching the water (a seat's position is
  // where its sitter's feet would be on a floor a chair's height below).
  {
    const [lx, lz] = LIFEGUARD;
    const top = sandAt(lx, lz) + LIFEGUARD_SEAT;
    seats.push({ id: "beach-lifeguard", position: [lx + 0.05, top - SEAT_HEIGHT, lz], rotationY: TO_SEA, label: "Lifeguard's chair", exit: [lx + 1.4, lz] });
  }
  // At the kubo's bar, on a stool, facing the counter (up the beach, −x).
  {
    const [kx, , kz] = KUBO;
    const y = sandAt(kx, kz);
    STOOL_DZ.forEach((dz, k) => seats.push({ id: `beach-kubo-stool-${k}`, position: [kx + 1.25, y + STOOL_TOP - SEAT_HEIGHT, kz + dz], rotationY: Math.PI / 2, label: "Bar stool", exit: [kx + 1.95, kz + dz] }));
  }
  return seats;
}

/** What you bump into on the beach: each pair of loungers with its table
 *  and umbrella, the kubo's posts, counter and stools, the lifeguard's chair,
 *  the pier's rails. */
export function resortObstacles(): Obstacle[] {
  const out: Obstacle[] = [];
  for (const z of LOUNGE_Z) out.push(makeObstacle(loungeX(z) - 0.05, z, 0.92, 0.86));
  const [kx, , kz] = KUBO;
  for (const dx of [-1.4, 1.4]) for (const dz of [-1.2, 1.2]) out.push(makeObstacle(kx + dx, kz + dz, 0.12, 0.12));
  out.push(makeObstacle(kx + 0.5, kz, 0.3, 1.4));
  for (const dz of STOOL_DZ) out.push(makeObstacle(kx + 1.25, kz + dz, 0.16, 0.16));
  const [lx, lz] = LIFEGUARD;
  out.push(makeObstacle(lx, lz, 0.66, 0.66));
  for (const [x, z] of TORCHES) out.push(makeObstacle(x, z, 0.07, 0.07));
  // Mang Isko's sorbetes cart: its box on the wheels, the handles out toward the sea.
  out.push(makeObstacle(CART_X + 0.3, CART_Z, 0.66, 0.66));
  // The pier's rails, both sides of its level part: walk out along it, not off it.
  for (const z of [PIER.z0 + 0.08, PIER.z1 - 0.08]) out.push(makeObstacle((PIER.ramp + PIER.x1) / 2, z, (PIER.x1 - PIER.ramp) / 2, 0.05));
  // At its end: the lamp, the harbour light, the bollards.
  out.push(makeObstacle(PIER.x1 - 0.15, PIER.z0 + 0.12, 0.13, 0.13), makeObstacle(PIER.x1 - 0.12, PIER.z1 - 0.12, 0.08, 0.08));
  for (const dz of [-0.55, 0.55]) out.push(makeObstacle(PIER.x1 - 0.3, (PIER.z0 + PIER.z1) / 2 + dz, 0.1, 0.1));
  return out;
}

function build() {
  const b = new Builder();
  const canvas = new Builder();
  const WHITE = "#f2efe6";
  const TEAK = "#9a6e45";
  // --- loungers, towels, side tables, umbrellas ------------------------------------
  const stripes = [
    ["#e94f3d", "#f2efe6"],
    ["#2f6fd0", "#f2efe6"],
    ["#2bb3a3", "#f2efe6"],
    ["#f2c94c", "#e8742a"],
    ["#e993b8", "#f2efe6"],
  ];
  LOUNGE_Z.forEach((z, i) => {
    const x = loungeX(z);
    const y = sandAt(x, z);
    for (const dz of PAIR) {
      const lz = z + dz;
      // The frame: legs, the flat seat, the raised back (up the beach, −x).
      for (const [lx, lzz] of [
        [-0.85, -0.28],
        [-0.85, 0.28],
        [0.75, -0.28],
        [0.75, 0.28],
      ])
        b.box([0.05, 0.28, 0.05], [x + lx, y + 0.14, lz + lzz], TEAK);
      b.box([1.3, 0.06, 0.62], [x + 0.2, y + 0.31, lz], TEAK);
      for (let k = 0; k < 9; k++) b.box([0.1, 0.012, 0.6], [x - 0.38 + k * 0.145, y + 0.346, lz], "#b08a5a");
      b.box([0.62, 0.06, 0.62], [x - 0.68, y + 0.52, lz], TEAK, [0, 0, -0.75]);
      // A towel along it, its colour the umbrella's.
      b.box([1.62, 0.015, 0.5], [x - 0.02, y + 0.36, lz], stripes[i][0], [0, 0, 0]);
      b.box([0.12, 0.016, 0.5], [x + 0.72, y + 0.362, lz], WHITE);
    }
    // The side table between them, a drink with its straw and a slice of calamansi.
    b.cylinder(0.18, 0.18, 0.03, [x + 0.25, y + 0.42, z], WHITE, undefined, 14);
    b.cylinder(0.025, 0.025, 0.4, [x + 0.25, y + 0.2, z], "#c9ccd0", undefined, 8);
    b.cylinder(0.035, 0.03, 0.11, [x + 0.25, y + 0.49, z], "#ffcf5a", undefined, 10);
    b.bar([x + 0.26, y + 0.48, z], [x + 0.29, y + 0.6, z + 0.02], 0.004, "#e94f3d");
    b.cylinder(0.022, 0.022, 0.008, [x + 0.22, y + 0.555, z + 0.02], "#7cc35a", [Math.PI / 2, 0, 0], 10);
    // The umbrella: its pole, its canvas in eight panels of two colours, a fringe.
    b.bar([x - 0.2, y - 0.2, z], [x - 0.2, y + 2.35, z], 0.025, WHITE);
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2;
      const a1 = ((k + 1) / 8) * Math.PI * 2;
      const tri = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x - 0.2, y + 2.45, z),
        new THREE.Vector3(x - 0.2 + Math.cos(a1) * 1.35, y + 2.05, z + Math.sin(a1) * 1.35),
        new THREE.Vector3(x - 0.2 + Math.cos(a0) * 1.35, y + 2.05, z + Math.sin(a0) * 1.35),
      ]);
      tri.computeVertexNormals();
      canvas.raw(tri, stripes[i][k % 2]);
      canvas.box([0.06, 0.08, 0.02], [x - 0.2 + Math.cos((a0 + a1) / 2) * 1.3, y + 2.0, z + Math.sin((a0 + a1) / 2) * 1.3], stripes[i][(k + 1) % 2], [0, -(a0 + a1) / 2, 0]);
    }
    b.cylinder(0.04, 0.04, 0.06, [x - 0.2, y + 2.47, z], WHITE, undefined, 8);
  });

  // --- the kubo: a nipa-hut beach bar at the north end --------------------------------
  {
    const [kx, , kz] = KUBO;
    const y = sandAt(kx, kz);
    const BAMBOO = "#c9b06a";
    for (const [dx, dz] of [
      [-1.4, -1.2],
      [1.4, -1.2],
      [-1.4, 1.2],
      [1.4, 1.2],
    ])
      b.cylinder(0.08, 0.09, 2.5, [kx + dx, y + 1.25, kz + dz], BAMBOO, undefined, 8);
    // Its roof of nipa thatch: two steep slopes, a ridge, the eaves' fringe.
    for (const s of [-1, 1]) {
      b.box([3.6, 0.12, 2.0], [kx + s * 0.85, y + 3.0, kz], "#8a7040", [0, 0, -s * 0.62]);
      for (let k = 0; k < 18; k++) b.box([0.05, 0.22, 0.12], [kx + s * 1.7, y + 2.42, kz - 1.75 + k * 0.205], "#7a6236", [0, 0, -s * 0.3]);
    }
    b.box([0.2, 0.18, 3.7], [kx, y + 3.55, kz], "#6a5430");
    // Its counter, facing the sea; bottles on a shelf; stools; a sign.
    b.box([2.6, 1.05, 0.5], [kx + 0.5, y + 0.52, kz], "#8a6a4a", [0, Math.PI / 2, 0]);
    b.box([0.6, 0.05, 2.8], [kx + 0.5, y + 1.07, kz], "#b08a5a");
    b.box([0.25, 0.04, 2.2], [kx - 1.2, y + 1.5, kz], BAMBOO);
    for (let k = 0; k < 7; k++) b.cylinder(0.04, 0.04, 0.24, [kx - 1.2, y + 1.64, kz - 0.9 + k * 0.3], ["#2f6f4a", "#c8302b", "#f2c94c", "#8a5a33", "#2f6fd0", "#e8742a", "#f2efe6"][k], undefined, 8);
    for (const dz of STOOL_DZ) {
      const sz = kz + dz;
      b.cylinder(0.18, 0.18, 0.05, [kx + 1.25, y + STOOL_TOP - 0.025, sz], "#8a6a4a", undefined, 12);
      b.cylinder(0.03, 0.03, 0.7, [kx + 1.25, y + 0.35, sz], BAMBOO, undefined, 6);
    }
    b.box([0.04, 0.4, 1.6], [kx + 1.45, y + 2.2, kz], "#6a5430");
    b.box([0.045, 0.3, 1.45], [kx + 1.46, y + 2.2, kz], "#f2c94c");
  }

  // --- the lifeguard's chair, by the water ---------------------------------------------
  {
    const [lx, lz] = LIFEGUARD;
    const y = sandAt(lx, lz);
    for (const [dx, dz] of [
      [-0.5, -0.5],
      [0.5, -0.5],
      [-0.5, 0.5],
      [0.5, 0.5],
    ])
      b.bar([lx + dx * 1.2, y, lz + dz * 1.2], [lx + dx * 0.6, y + 1.8, lz + dz * 0.6], 0.04, WHITE);
    b.box([0.85, 0.06, 0.85], [lx, y + LIFEGUARD_SEAT - 0.03, lz], "#e94f3d");
    b.box([0.06, 0.7, 0.8], [lx - 0.4, y + 2.2, lz], "#e94f3d");
    for (let k = 0; k < 5; k++) b.box([0.04, 0.03, 0.8], [lx + 0.5 - k * 0.04, y + 0.3 + k * 0.34, lz], WHITE);
    b.cylinder(0.02, 0.02, 1.4, [lx - 0.4, y + 2.6, lz + 0.35], WHITE, undefined, 6);
    canvas.box([0.02, 0.5, 0.7], [lx - 0.4, y + 3.05, lz + 0.7], "#e94f3d");
  }

  // --- the pier --------------------------------------------------------------------------------
  {
    const P = PIER;
    const zc = (P.z0 + P.z1) / 2;
    const w = P.z1 - P.z0;
    // Its deck: planks across it, up the ramp from the sand then level out over the water.
    for (let x = P.x0 + 0.1; x < P.x1; x += 0.24) {
      const y = pierHeight(x + 0.1);
      const rise = Math.atan2(pierHeight(x + 0.22) - pierHeight(x), 0.22);
      b.box([0.22, 0.05, w], [x + 0.11, y - 0.025, zc], x % 0.48 < 0.24 ? "#8a6a4a" : "#7d5e40", [0, 0, rise]);
    }
    // Its posts, in pairs, down into the sea bed; its stringers; a rail each side on the level part.
    for (let x = P.ramp; x <= P.x1 + 0.01; x += 2.05) {
      for (const z of [P.z0 + 0.08, P.z1 - 0.08]) {
        const bed = sandAt(x, z);
        b.cylinder(0.08, 0.09, P.deck - bed + 0.9, [x, (P.deck + 0.85 + bed) / 2, z], "#6a5240", undefined, 8);
      }
    }
    for (const z of [P.z0 + 0.08, P.z1 - 0.08]) {
      b.box([P.x1 - P.ramp, 0.12, 0.08], [(P.ramp + P.x1) / 2, P.deck - 0.11, z], "#5a4636");
      b.box([P.x1 - P.ramp, 0.06, 0.06], [(P.ramp + P.x1) / 2, P.deck + 0.85, z], "#8a6a4a");
      b.box([P.x1 - P.ramp, 0.04, 0.04], [(P.ramp + P.x1) / 2, P.deck + 0.45, z], "#8a6a4a");
    }
    // A life ring and a sign at its end (its lamp: ResortLights).
    b.raw(new THREE.TorusGeometry(0.28, 0.07, 8, 18).rotateY(Math.PI / 2).translate(P.x1 - 0.6, P.deck + 0.55, P.z1 - 0.02), "#e94f3d");
    for (const a of [0.6, 2.2, 3.8, 5.4]) b.box([0.04, 0.03, 0.074], [P.x1 - 0.6 + 0.24 * Math.cos(a), P.deck + 0.55 + 0.24 * Math.sin(a), P.z1 - 0.02], "#f2efe6", [a, Math.PI / 2, 0]);
    // The end: a board across its face, a pair of bollards, a ladder down
    // into the water with its grab rails, a coil of rope, a bucket, and
    // two rod holders lashed to the rail.
    b.box([0.05, 0.16, w], [P.x1 + 0.02, P.deck - 0.08, zc], "#5a4636");
    for (const dz of [-0.55, 0.55]) {
      b.cylinder(0.07, 0.08, 0.22, [P.x1 - 0.3, P.deck + 0.11, zc + dz], "#2b2d30", undefined, 10);
      b.cylinder(0.1, 0.1, 0.04, [P.x1 - 0.3, P.deck + 0.24, zc + dz], "#2b2d30", undefined, 10);
    }
    for (const dz of [-0.22, 0.22]) {
      b.bar([P.x1 + 0.06, SHORE.seaY - 0.7, zc + dz], [P.x1 + 0.06, P.deck, zc + dz], 0.018, "#8f969c");
      b.bar([P.x1 + 0.06, P.deck, zc + dz], [P.x1 - 0.12, P.deck + 0.85, zc + dz], 0.018, "#8f969c");
    }
    for (let y = P.deck - 0.3; y > SHORE.seaY - 0.65; y -= 0.28) b.bar([P.x1 + 0.06, y, zc - 0.22], [P.x1 + 0.06, y, zc + 0.22], 0.014, "#8f969c");
    for (let k = 0; k < 3; k++) b.raw(new THREE.TorusGeometry(0.13 - k * 0.02, 0.018, 5, 16).rotateX(Math.PI / 2).translate(P.x1 - 0.55, P.deck + 0.02 + k * 0.03, zc + 0.15), "#d9c39a");
    b.cylinder(0.11, 0.09, 0.24, [P.x1 - 1.1, P.deck + 0.12, P.z0 + 0.3], "#2f6fd0", undefined, 12);
    b.raw(new THREE.TorusGeometry(0.1, 0.006, 4, 12, Math.PI).translate(P.x1 - 1.1, P.deck + 0.24, P.z0 + 0.3), "#3a3d42");
    for (const x of [P.x1 - 1.6, P.x1 - 2.0]) {
      b.cylinder(0.025, 0.025, 0.4, [x, P.deck + 0.72, P.z1 - 0.13], "#f2efe6", [0.25, 0, 0], 8);
      for (const y of [0.62, 0.84]) b.box([0.06, 0.02, 0.1], [x, P.deck + y, P.z1 - 0.11], "#d9c39a");
    }
    b.box([0.5, 0.35, 0.04], [P.x1 - 0.6, P.deck + 1.05, P.z0 + 0.06], "#f2efe6");
    b.box([0.44, 0.06, 0.045], [P.x1 - 0.6, P.deck + 1.16, P.z0 + 0.06], "#2f6fd0");
    // A cleat at the end, the mooring line down to the boat.
    b.box([0.2, 0.06, 0.08], [P.x1 - 0.2, P.deck + 0.03, zc], "#3a3d42");
    b.box([0.2, 0.06, 0.08], [MOORED[0] + 2.2, P.deck + 0.03, P.z1 - 0.12], "#3a3d42");
    b.bar([MOORED[0] + 2.2, P.deck + 0.05, P.z1 - 0.12], [MOORED[0] + 2.4, SHORE.seaY + 0.42, MOORED[1] - 0.25], 0.012, "#d9c39a");
  }
  return { solid: b.build(), canvas: canvas.build() };
}

/** A painted sign: a name in big letters, a line under it. */
function signTexture(name: string, line: string, ground: string, ink: string, accent: string) {
  return canvasTexture(512, 112, (ctx, w, h) => {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = ink;
    ctx.font = "900 54px system-ui, sans-serif";
    ctx.fillText(name, w / 2, 46);
    ctx.fillStyle = accent;
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.fillText(line, w / 2, 88);
  });
}

export function Resort({ onSit, occupiedSeatId }: { onSit?: (seat: Seat) => void; occupiedSeatId?: string | null }) {
  const parts = useMemo(build, []);
  const seats = useMemo(resortSeats, []);
  useEffect(() => {
    setBeachObstacles(resortObstacles());
    return () => setBeachObstacles([]);
  }, []);
  const materials = useMemo(() => ({ solid: paint(), canvas: paint({ side: THREE.DoubleSide }) }), []);
  // The moored bangka: the rides' own model, bow to the sea.
  const boat = useMemo(() => {
    const built = buildVehicle("boat");
    built.root.position.set(MOORED[0], SHORE.seaY, MOORED[1]);
    built.root.rotation.y = -Math.PI / 2;
    built.root.traverse((o) => (o.userData.navIgnore = true));
    // Tied up, its lamp's off: plain glass, nothing on the water.
    const beam = built.root.getObjectByName("beam");
    if (beam) beam.visible = false;
    const lens = built.root.getObjectByName("lens") as THREE.Mesh | undefined;
    if (lens) lens.material = new THREE.MeshStandardMaterial({ color: "#c9d2d6", roughness: 0.15, metalness: 0.2 });
    return built.root;
  }, []);
  useEffect(
    () => () => {
      parts.solid.dispose();
      parts.canvas.dispose();
      materials.solid.dispose();
      materials.canvas.dispose();
    },
    [parts, materials]
  );
  // Moored, it rides the waves too (seaWaves.ts): the swell by the pier rose
  // through its hull and showed the sea inside it. Eased, as a heavy hull is.
  const afloat = useMemo(() => ({ heave: 0, pitch: 0, roll: 0, goal: { heave: 0, pitch: 0, roll: 0 } }), []);
  useFrame((_, delta) => {
    // Bow to the sea (+x).
    const goal = boatOnWaves(MOORED[0], MOORED[1], 1, 0, afloat.goal);
    const ease = 1 - Math.exp(-3 * Math.min(delta, 0.1));
    afloat.heave += (goal.heave - afloat.heave) * ease;
    afloat.pitch += (goal.pitch - afloat.pitch) * ease;
    afloat.roll += (goal.roll - afloat.roll) * ease;
    boat.position.y = SHORE.seaY + afloat.heave;
    // Its own pitch and roll, under the turn that points it to sea.
    boat.rotation.set(afloat.pitch, -Math.PI / 2, afloat.roll, "YXZ");
  });
  const takeBoat = () => {
    // In it, just past the pier's end; the boat's yours to drive.
    warpSelf([MOORED[0] + 0.2, SHORE.seaY, MOORED[1]]);
    setVehicle("boat");
  };
  // The names: SEISIDE on the kubo's eaves, SEISDA on the pier's end.
  const signs = useMemo(
    () => ({
      kubo: new THREE.MeshLambertMaterial({ map: signTexture("SEISIDE", "beach bar · resort", "#f2c94c", "#7a3a1a", "#c8302b") }),
      pier: new THREE.MeshLambertMaterial({ map: signTexture("SEISDA", "fishing · pangingisda", "#f2efe6", "#1f4f8f", "#2f9a5a") }),
    }),
    []
  );
  useEffect(
    () => () => {
      for (const m of Object.values(signs)) {
        m.map?.dispose();
        m.dispose();
      }
    },
    [signs]
  );
  const kuboY = sandAt(KUBO[0], KUBO[2]);
  return (
    <>
      <mesh position={[KUBO[0] + 1.475, kuboY + 2.2, KUBO[2]]} rotation={[0, Math.PI / 2, 0]} material={signs.kubo} raycast={noRaycast} userData={{ navIgnore: true }}>
        <planeGeometry args={[1.4, 0.29]} />
      </mesh>
      <mesh position={[PIER.x1 - 0.6, PIER.deck + 1.0, PIER.z0 + 0.036]} rotation={[0, Math.PI, 0]} material={signs.pier} raycast={noRaycast} userData={{ navIgnore: true }}>
        <planeGeometry args={[0.48, 0.105]} />
      </mesh>
      <mesh geometry={parts.solid} material={materials.solid} castShadow receiveShadow userData={{ navIgnore: true }} />
      <mesh geometry={parts.canvas} material={materials.canvas} castShadow raycast={noRaycast} userData={{ navIgnore: true }} />
      <primitive object={boat} />
      <ResortLights />
      <Clickable onClick={takeBoat}>
        <mesh position={[MOORED[0] + 1.35, SHORE.seaY + 0.5, MOORED[1]]} visible={false} userData={{ navIgnore: true, label: L("Take the bangka out", "バンカーで海へ") }}>
          <boxGeometry args={[4.4, 1.2, 1.6]} />
          <meshBasicMaterial />
        </mesh>
      </Clickable>
      {onSit && seats.map((seat) => <SeatPad key={seat.id} seat={seat} onSit={onSit} occupied={occupiedSeatId === seat.id} />)}
      {/* Up on its legs, the lifeguard's seat is seen from below, where its pad
          (flat, facing up) can't be clicked: the chair itself, its seat and
          back, is what takes the click. */}
      {/* The same for the kubo's stools: the whole stool, not only the small
          pad on its top, which is hard to find without a hover (a phone). */}
      {onSit &&
        STOOL_DZ.map((dz, k) => (
          <Clickable key={k} onClick={() => onSit(seats.find((seat) => seat.id === `beach-kubo-stool-${k}`)!)}>
            <mesh position={[KUBO[0] + 1.25, kuboY + STOOL_TOP / 2 + 0.05, KUBO[2] + dz]} visible={false} userData={{ navIgnore: true, label: L("Sit at the bar", "カウンターに座る") }}>
              <boxGeometry args={[0.5, STOOL_TOP + 0.1, 0.5]} />
              <meshBasicMaterial />
            </mesh>
          </Clickable>
        ))}
      {/* The loungers too: the whole lounger, not its seat's pad, flat and
          edge-on from where you stand (on a phone, a tap rarely found it). */}
      {onSit &&
        LOUNGE_Z.flatMap((z) =>
          PAIR.map((dz) => (
            <Clickable key={`${z}-${dz}`} onClick={() => onSit(seats.find((seat) => seat.id === `beach-lounger-${z}-${dz > 0 ? 1 : 0}`)!)}>
              <mesh position={[loungeX(z) - 0.05, sandAt(loungeX(z), z) + 0.35, z + dz]} visible={false} userData={{ navIgnore: true, label: L("Lie on the lounger", "デッキチェアに寝そべる") }}>
                <boxGeometry args={[1.8, 0.7, 0.66]} />
                <meshBasicMaterial />
              </mesh>
            </Clickable>
          ))
        )}
      {/* The lifeguard's chair: all of it, legs and ladder included, from the sand to its back. */}
      {onSit && (
        <Clickable onClick={() => onSit(seats.find((seat) => seat.id === "beach-lifeguard")!)}>
          <mesh position={[LIFEGUARD[0], sandAt(...LIFEGUARD) + (LIFEGUARD_SEAT + 0.75) / 2, LIFEGUARD[1]]} visible={false} userData={{ navIgnore: true, label: L("Sit in the lifeguard's chair", "監視台に座る") }}>
            <boxGeometry args={[1.3, LIFEGUARD_SEAT + 0.75, 1.3]} />
            <meshBasicMaterial />
          </mesh>
        </Clickable>
      )}
    </>
  );
}
