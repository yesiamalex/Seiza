// Light along the line after dark: the two stations' platform lamps, and
// Seikai-ji's lanterns.
//
// - The platforms: a lamp post every few metres behind each one's fence, an
//   arm out over the platform and a long white fitting on it, the way a
//   small coastal station is lit; and a tube under each shelter's roof.
// - Seikai-ji: two tall stone lanterns before the hall's steps, bronze
//   lanterns hung under the hall's eaves, and two paper lanterns under the
//   gate, 星 and 海, for the temple's name.
//
// Each fitting is drawn once (one mesh for the metalwork and stone, one for
// what glows); the glow fades in at dusk with the town's outdoor-lights
// switch, a soft round on the ground under each, and a real light only
// from the nearest few (Seiza's shared pool: the cost doesn't grow with
// the count).
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Builder, canvasTexture, FONT, lampNeed, noRaycast, paint, type Vec3 } from "../../seisugbo/client/kit";
import { roomLights } from "../../../src/scene/roomLights";
import { floorHeightAt } from "../../../src/scene/layout";
import { LampLight, LanternGlow } from "./Lamps";
import { LANTERN_PROFILE, lanternFrame, lanternTexture } from "./PaperLantern";
import { G, PLATFORM, SHELTER_Z, STATION_LAMP_X, STATION_LAMPS, TEMPLE, TEMPLE_ALTAR, TEMPLE_LANTERNS, TEMPLE_SHOJI, TEMPLE_YARD } from "./plan";

const STEEL = "#8a9095";
const FITTING = "#d9dde0";
const STONE = "#a5a29a";
const STONE_DARK = "#8e8b84";
const BRONZE = "#5a4a2e";

/** What glows: dim by day, lit by night, in its own colours (vertex colours). */
function useGlow(day = 0.35) {
  const material = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []);
  useEffect(() => () => material.dispose(), [material]);
  const level = useRef(0);
  useFrame((_, delta) => {
    const target = roomLights.pond ? lampNeed() : 0;
    level.current += (target - level.current) * (1 - Math.exp(-delta / 0.3));
    material.color.setScalar(day + (1 - day) * level.current);
  });
  return material;
}

// --- the stations --------------------------------------------------------------------------------

/** The platform's level, and how far a lamp's arm reaches from its post
 *  behind the fence out over the platform. */
const DECK = G + 0.06;
const ARM = 0.85;

function buildStations() {
  const metal = new Builder();
  const glow = new Builder();
  const lamps: { x: number; y: number; z: number; floor: number }[] = [];
  for (const z of STATION_LAMPS.flat()) {
    const x = STATION_LAMP_X;
    // The post (from the meadow's ground, behind the fence), its base plate,
    // the arm out over the platform, a brace under it.
    const foot = floorHeightAt(x, z);
    metal.cylinder(0.11, 0.11, 0.03, [x, foot + 0.015, z], STEEL, undefined, 10);
    metal.cylinder(0.04, 0.05, DECK + 3.0 - foot, [x, (foot + DECK + 3.0) / 2, z], STEEL, undefined, 10);
    metal.bar([x, DECK + 2.95, z], [x + ARM, DECK + 2.95, z], 0.022, STEEL);
    metal.bar([x, DECK + 2.6, z], [x + ARM * 0.55, DECK + 2.94, z], 0.015, STEEL);
    // The fitting: a white housing along the platform, its lit cover underneath.
    metal.box([0.18, 0.07, 1.15], [x + ARM, DECK + 2.9, z], FITTING);
    glow.box([0.12, 0.025, 1.05], [x + ARM, DECK + 2.855, z], "#f2f7ff");
    lamps.push({ x: x + ARM, y: DECK + 2.84, z, floor: DECK });
  }
  // Under each shelter's roof, a tube along it.
  for (const z of SHELTER_Z) {
    metal.box([0.1, 0.05, 0.95], [PLATFORM.x0 + 0.45, G + 2.44, z], FITTING);
    glow.box([0.07, 0.02, 0.88], [PLATFORM.x0 + 0.45, G + 2.41, z], "#f2f7ff");
    lamps.push({ x: PLATFORM.x0 + 0.45, y: G + 2.4, z, floor: DECK });
  }
  return { metal: metal.build(), glow: glow.build(), lamps };
}

export function StationLights() {
  const built = useMemo(buildStations, []);
  const metal = useMemo(() => paint(), []);
  const glow = useGlow(0.45);
  useEffect(
    () => () => {
      built.metal.dispose();
      built.glow.dispose();
      metal.dispose();
    },
    [built, metal]
  );
  return (
    <>
      <mesh geometry={built.metal} material={metal} castShadow raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={built.glow} material={glow} raycast={noRaycast} userData={{ navIgnore: true }} />
      {/* Cool white, as a station's are; a smaller round each, there are more of them. */}
      <LampLight at={built.lamps} color="#eef4ff" reach={8} pool={3.8} strength={4} />
    </>
  );
}

// --- Seikai-ji ------------------------------------------------------------------------------------

/** A stone lantern (a tall kasuga-dōrō): plinth, shaft, the fire box's
 *  ledge, the fire box with its windows, a four-sided roof turned up at
 *  its corners, a jewel on top. Its fire box's middle, returned. */
function stoneLantern(b: Builder, glow: Builder, x: number, z: number, y: number): Vec3 {
  b.box([0.52, 0.14, 0.52], [x, y + 0.07, z], STONE_DARK);
  b.box([0.4, 0.1, 0.4], [x, y + 0.19, z], STONE);
  b.cylinder(0.09, 0.11, 0.75, [x, y + 0.615, z], STONE, undefined, 8);
  b.box([0.44, 0.1, 0.44], [x, y + 1.04, z], STONE);
  const fy = y + 1.25;
  // The fire box: four corner posts and a band top and bottom, so its windows are open.
  for (const dx of [-0.16, 0.16]) for (const dz of [-0.16, 0.16]) b.box([0.06, 0.3, 0.06], [x + dx, fy, z + dz], STONE);
  for (const dy of [-0.14, 0.14]) b.box([0.38, 0.04, 0.38], [x, fy + dy, z], STONE);
  // Its light: a paper screen in each window, glowing.
  glow.box([0.27, 0.22, 0.27], [x, fy, z], "#ffc27a");
  b.raw(new THREE.ConeGeometry(0.42, 0.26, 4, 1).rotateY(Math.PI / 4).translate(x, fy + 0.29, z), STONE_DARK);
  b.cylinder(0.06, 0.08, 0.06, [x, fy + 0.44, z], STONE);
  b.raw(new THREE.SphereGeometry(0.07, 8, 6).scale(1, 1.3, 1).translate(x, fy + 0.52, z), STONE);
  return [x, fy, z];
}

/** A bronze lantern hung from the eaves: a chain, a hexagonal body with
 *  lit lattice, a pointed hat, a little finial below. Its middle, returned. */
function hangingLantern(b: Builder, glow: Builder, x: number, z: number, top: number): Vec3 {
  const y = top - 0.55;
  b.bar([x, top, z], [x, y + 0.24, z], 0.008, "#3a3226");
  b.raw(new THREE.ConeGeometry(0.2, 0.14, 6).translate(x, y + 0.19, z), BRONZE);
  b.cylinder(0.13, 0.13, 0.03, [x, y + 0.11, z], BRONZE, undefined, 6);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    b.box([0.02, 0.2, 0.02], [x + Math.cos(a) * 0.13, y, z + Math.sin(a) * 0.13], BRONZE);
  }
  glow.cylinder(0.115, 0.115, 0.19, [x, y, z], "#ffbe6a", undefined, 6);
  b.cylinder(0.1, 0.06, 0.05, [x, y - 0.12, z], BRONZE, undefined, 6);
  b.cylinder(0.01, 0.02, 0.06, [x, y - 0.17, z], BRONZE, undefined, 6);
  return [x, y, z];
}

function buildTemple() {
  const b = new Builder();
  const glow = new Builder();
  const yard = TEMPLE_YARD.y;
  const stones = TEMPLE_LANTERNS.map(([x, z]) => stoneLantern(b, glow, x, z, yard));
  // Under the hall's eaves, before its front corners (the roof's underside at the eave is about 3.15 m up).
  const base = floorHeightAt(TEMPLE.hallX, TEMPLE.z);
  const hung = [-1.35, 1.35].map((dz) => hangingLantern(b, glow, TEMPLE.hallX + 1.55, TEMPLE.z + dz, base + 3.15));
  // The gate's two paper lanterns: their cords from the tie-beam, their frames.
  const gb = floorHeightAt(TEMPLE.gateX, TEMPLE.z);
  const paper: Vec3[] = [-0.8, 0.8].map((dz) => [TEMPLE.gateX, gb + 2.3, TEMPLE.z + dz]);
  for (const p of paper) {
    lanternFrame(b, p);
    b.bar([p[0], p[1] + 0.38, p[2]], [p[0], gb + 2.86, p[2]], 0.006, "#222");
  }
  // The altar's two candles' flames, inside the hall's open doors.
  for (const [cx, cz] of TEMPLE_ALTAR.candles) glow.raw(new THREE.ConeGeometry(0.018, 0.06, 6).translate(cx, base + TEMPLE_ALTAR.flameY + 0.02, cz), "#ffcf6a");
  // The shōji's paper, just proud of the wall under its lattice (Town.tsx).
  const shoji = new Builder();
  for (const w of TEMPLE_SHOJI) {
    const len = w.along[1] - w.along[0];
    const mid = (w.along[0] + w.along[1]) / 2;
    const y = base + (w.y[0] + w.y[1]) / 2;
    const h = w.y[1] - w.y[0];
    if (w.facing === "+x") shoji.plane(len, h, [w.at + 0.001, y, mid], "#ffe9c4", [0, Math.PI / 2, 0]);
    else shoji.plane(len, h, [mid, y, w.at + (w.facing === "+z" ? 0.001 : -0.001)], "#ffe9c4", [0, w.facing === "+z" ? 0 : Math.PI, 0]);
  }
  // Inside, over the altar: its own warm light after dark.
  const altar = [{ x: TEMPLE.hallX + 0.85, y: base + 2.3, z: TEMPLE.z, floor: base + 0.76 }];
  return { stone: b.build(), glow: glow.build(), shoji: shoji.build(), stones, hung, paper, base, gb, altar };
}

/** The hall's plaque: 星海寺 in gold on dark wood, on its front gable (its frame: Town.tsx). */
function plaqueTexture() {
  return canvasTexture(512, 220, (ctx, w, h) => {
    ctx.fillStyle = "#2a1d15";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#b08a35";
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = "#e2bf62";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 132px ${FONT}`;
    ctx.fillText("星海寺", w / 2, h / 2 + 6);
  });
}

export function TempleLights() {
  const built = useMemo(buildTemple, []);
  const stone = useMemo(() => paint(), []);
  const glow = useGlow(0.3);
  // The shōji's paper: near white by day, lit warm from inside by night.
  const shoji = useGlow(0.72);
  const plaque = useMemo(() => new THREE.MeshLambertMaterial({ map: plaqueTexture() }), []);
  // The gate's lanterns' paper: white, 星 and 海 in ink, the temple's name.
  const papers = useMemo(() => ["星", "海"].map((mark) => new THREE.MeshBasicMaterial({ map: lanternTexture("#f4ece0", "#2a1d15", mark), toneMapped: false })), []);
  useEffect(
    () => () => {
      built.stone.dispose();
      built.glow.dispose();
      built.shoji.dispose();
      stone.dispose();
      plaque.map?.dispose();
      plaque.dispose();
      for (const m of papers) {
        m.map?.dispose();
        m.dispose();
      }
    },
    [built, stone, papers, plaque]
  );
  // The paper glows as the rest does: by night, lit from inside.
  const paperLevel = useRef(0);
  useFrame((_, delta) => {
    const target = roomLights.pond ? lampNeed() : 0;
    paperLevel.current += (target - paperLevel.current) * (1 - Math.exp(-delta / 0.3));
    for (const m of papers) m.color.setScalar(0.62 + 0.38 * paperLevel.current);
  });
  return (
    <>
      <mesh geometry={built.stone} material={stone} castShadow raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={built.glow} material={glow} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={built.shoji} material={shoji} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh position={[TEMPLE.hallX + 1.9 + 0.025 + 0.038, built.base + 3.2 + 0.42, TEMPLE.z]} rotation={[0, Math.PI / 2, 0]} material={plaque} raycast={noRaycast} userData={{ navIgnore: true }}>
        <planeGeometry args={[0.84, 0.36]} />
      </mesh>
      <LampLight at={built.altar} color="#ffc27a" reach={4} pool={1.6} strength={2.5} />
      {built.paper.map((p, i) => (
        <mesh key={i} position={p} material={papers[i]} raycast={noRaycast} userData={{ navIgnore: true }}>
          <latheGeometry args={[LANTERN_PROFILE, 16]} />
        </mesh>
      ))}
      <LanternGlow at={built.stones} floor={TEMPLE_YARD.y} color="#ffb35a" />
      <LanternGlow at={built.hung} floor={built.base + 0.72} color="#ffb860" />
      <LanternGlow at={built.paper.map(([x, y, z]): Vec3 => [x, y + 0.18, z])} floor={built.gb} color="#ffd29a" />
    </>
  );
}
