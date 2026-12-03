// Seishore's light after dark, and indoors at any hour.
//
// The town's surfaces kept their colour by night (a wash of light painted
// into them), but people, food and goods are lit only by the sky, so by
// night the streets read as dark and the shops' insides as bright rooms full
// of dark figures. Real light where people are, from Seiza's shared pool
// (src/scene/LightPool.tsx: only the few that matter to the view are lit, so
// the cost doesn't grow with the count):
//
// - FacadeLamps: a lamp on a bracket over each shopfront and house front,
//   its head glowing and a soft pool of light on the ground under it by
//   night, and a real light for the near ones.
// - RoomLights: a ceiling light in each shop and restaurant, always on.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PooledLight } from "../../../src/scene/LightPool";
import { roomLights } from "../../../src/scene/roomLights";
import { Builder, lampNeed, noRaycast, paint } from "../../seisugbo/client/kit";

/** A lamp over a front: where on the wall (x, z), its height, and which way the street is (+1 or -1 along z). */
export interface LampSpot {
  x: number;
  z: number;
  y: number;
  out: number;
  /** The ground under it, for its pool of light. */
  floor: number;
}

const POOL_SIZE = 5;
let poolTexture: THREE.CanvasTexture | null = null;
/** A soft, warm round of light on the ground. */
function groundPool(): THREE.CanvasTexture | null {
  if (poolTexture || typeof document === "undefined") return poolTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(0.45, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  poolTexture = new THREE.CanvasTexture(c);
  return poolTexture;
}

const WARM = new THREE.Color("#ffe2b0");
const DIM = new THREE.Color("#5a5650");

export function FacadeLamps({ spots }: { spots: LampSpot[] }) {
  const built = useMemo(() => {
    const b = new Builder();
    for (const s of spots) {
      // A bracket out from the wall, a shade, under it the lamp.
      b.bar([s.x, s.y + 0.25, s.z], [s.x, s.y + 0.25, s.z + s.out * 0.5], 0.025, "#2c2f33");
      b.bar([s.x, s.y + 0.02, s.z], [s.x, s.y + 0.25, s.z + s.out * 0.3], 0.02, "#2c2f33");
      b.cylinder(0.06, 0.2, 0.14, [s.x, s.y + 0.2, s.z + s.out * 0.5], "#2c2f33", undefined, 12);
    }
    const heads = new Builder();
    for (const s of spots) heads.cylinder(0.12, 0.12, 0.08, [s.x, s.y + 0.1, s.z + s.out * 0.5], "#ffffff", undefined, 12);
    return { fittings: b.build(), heads: heads.build() };
  }, [spots]);
  const materials = useMemo(
    () => ({
      fittings: paint(),
      heads: new THREE.MeshBasicMaterial({ vertexColors: true, color: DIM.clone(), toneMapped: false }),
      pools: new THREE.MeshBasicMaterial({ map: groundPool(), color: WARM, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    }),
    []
  );
  const pools = useMemo(() => {
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), materials.pools, spots.length);
    const m = new THREE.Matrix4();
    spots.forEach((s, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, s.floor + 0.02, s.z + s.out * 1.1), new THREE.Quaternion(), new THREE.Vector3(POOL_SIZE, 1, POOL_SIZE))));
    mesh.frustumCulled = false;
    mesh.userData.navIgnore = true;
    mesh.raycast = noRaycast;
    return mesh;
  }, [spots, materials]);
  useEffect(
    () => () => {
      built.fittings.dispose();
      built.heads.dispose();
      pools.geometry.dispose();
      Object.values(materials).forEach((m) => m.dispose());
    },
    [built, pools, materials]
  );
  // Lit at dusk, with the outdoor-lights switch, as the poles' lamps are.
  const level = useRef(0);
  const intensity = useRef(0);
  useFrame((_, delta) => {
    const target = roomLights.pond ? lampNeed() : 0;
    level.current += (target - level.current) * (1 - Math.exp(-delta / 0.3));
    materials.heads.color.copy(DIM).lerp(WARM, level.current);
    materials.pools.opacity = 0.32 * level.current;
    intensity.current = 5 * level.current;
  });
  return (
    <>
      <mesh geometry={built.fittings} material={materials.fittings} castShadow raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={built.heads} material={materials.heads} raycast={noRaycast} userData={{ navIgnore: true }} />
      <primitive object={pools} />
      {spots.map((s, i) => (
        <PooledLight key={i} position={[s.x, s.y + 0.05, s.z + s.out * 0.5]} color="#ffe2b0" intensityRef={intensity} distance={9} />
      ))}
    </>
  );
}

/** A room's ceiling light: where (its middle, under the ceiling), and how far it reaches. */
export interface RoomLight {
  at: [number, number, number];
  reach: number;
  color?: string;
}

export const ALWAYS_ON = { current: 4.5 };

/** The shops' and restaurants' own light, on whatever the hour: they're lit inside. */
export function RoomLights({ rooms }: { rooms: RoomLight[] }) {
  return (
    <>
      {rooms.map((r, i) => (
        <PooledLight key={i} position={r.at} color={r.color ?? "#fff4e6"} intensityRef={ALWAYS_ON} distance={r.reach} />
      ))}
    </>
  );
}
