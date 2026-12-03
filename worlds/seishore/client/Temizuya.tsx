// The shrine's temizuya: where you rinse your hands and mouth before you
// pray. A stone basin of clear water on a stone footing, a bamboo spout
// running into it, three ladles resting on a bamboo rack across it, under
// a small timber pavilion with a gabled roof of dark tiles. Click it to
// rinse your hands: the water, and a word on how it's done.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { playWaterRipple } from "../../../src/audio/sfx";
import { track } from "../../../src/analytics/track";
import { Builder, Clickable, noRaycast, paint } from "../../seisugbo/client/kit";
import { showCaption } from "./caption";
import { TEMIZUYA, Y } from "./plan";

const STONE = "#9c988f";
const STONE_DARK = "#7f7b73";
const WOOD = "#7a4f2e";
const WOOD_DARK = "#5b3a22";
const BAMBOO = "#8aa94f";
const TILE = "#3c3f44";

/** Built facing +z (the path), at the origin; placed and turned by TEMIZUYA. */
function build() {
  const b = new Builder();
  // The stone footing, and the basin on it: a thick-walled trough.
  b.box([1.7, 0.12, 1.2], [0, 0.06, 0], STONE_DARK);
  const L = 1.05;
  const W = 0.55;
  const H = 0.55;
  const wall = 0.1;
  const top = 0.12 + H;
  b.box([L, 0.12, W], [0, 0.18, 0], STONE);
  b.box([L, H - 0.12, wall], [0, 0.12 + 0.12 + (H - 0.12) / 2, W / 2 - wall / 2], STONE);
  b.box([L, H - 0.12, wall], [0, 0.12 + 0.12 + (H - 0.12) / 2, -W / 2 + wall / 2], STONE);
  b.box([wall, H - 0.12, W - wall * 2], [L / 2 - wall / 2, 0.12 + 0.12 + (H - 0.12) / 2, 0], STONE);
  b.box([wall, H - 0.12, W - wall * 2], [-L / 2 + wall / 2, 0.12 + 0.12 + (H - 0.12) / 2, 0], STONE);
  // A carved rim round its top, a little proud.
  b.box([L + 0.04, 0.04, W + 0.04], [0, top + 0.0, 0], "#aaa69c");
  // The spout: bamboo from a post at the back, sloping down over the water.
  b.bar([L / 2 + 0.18, 0.12, -0.05], [L / 2 + 0.18, top + 0.45, -0.05], 0.05, BAMBOO);
  b.bar([L / 2 + 0.18, top + 0.4, -0.05], [L / 2 - 0.25, top + 0.22, -0.05], 0.03, BAMBOO);
  // The ladles' rack across the basin, two bamboo rails; the ladles on it.
  for (const z of [-0.08, 0.08]) b.bar([-L / 2 + 0.04, top + 0.03, z], [L / 2 - 0.04, top + 0.03, z], 0.014, BAMBOO);
  for (const x of [-0.28, 0, 0.28]) {
    b.bar([x, top + 0.05, -0.2], [x, top + 0.05, 0.26], 0.008, "#d8c49a");
    b.cylinder(0.042, 0.038, 0.06, [x, top + 0.07, -0.22], "#d8c49a", undefined, 10);
  }
  // The pavilion: four posts, tie beams, and a gabled roof of dark tiles.
  const px = 0.85;
  const pz = 0.6;
  const postTop = 2.25;
  for (const [x, z] of [
    [-px, -pz],
    [px, -pz],
    [-px, pz],
    [px, pz],
  ]) {
    b.box([0.1, postTop, 0.1], [x, postTop / 2, z], WOOD);
    b.box([0.16, 0.08, 0.16], [x, 0.04, z], STONE);
  }
  for (const z of [-pz, pz]) b.box([px * 2 + 0.16, 0.1, 0.1], [0, postTop - 0.05, z], WOOD_DARK);
  for (const x of [-px, px]) b.box([0.1, 0.1, pz * 2 + 0.16], [x, postTop - 0.05, 0], WOOD_DARK);
  b.box([0.08, 0.4, 0.08], [0, postTop + 0.2, 0], WOOD);
  // The two slopes, the ridge, and the gable boards.
  const rise = 0.5;
  const run = pz + 0.32;
  const slope = Math.atan2(rise, run);
  const length = Math.hypot(rise, run);
  for (const s of [-1, 1]) {
    b.box([px * 2 + 0.6, 0.08, length], [0, postTop + rise / 2 + 0.05, (s * run) / 2], TILE, [s * slope, 0, 0]);
    // Ridges of tile along it.
    for (let k = 1; k < 4; k++) b.box([px * 2 + 0.6, 0.025, 0.04], [0, postTop + rise * (1 - k / 4) + 0.1, s * run * (k / 4)], "#2c2f33", [s * slope, 0, 0]);
  }
  b.box([px * 2 + 0.7, 0.12, 0.14], [0, postTop + rise + 0.08, 0], "#2c2f33");
  return b.build();
}

export function Temizuya() {
  const geometry = useMemo(build, []);
  const material = useMemo(() => paint(), []);
  // The water: clear, a little blue-green, catching the light; and the thin stream from the spout.
  const water = useMemo(() => new THREE.MeshPhongMaterial({ color: "#7fb9c4", transparent: true, opacity: 0.72, shininess: 120, specular: new THREE.Color("#ffffff") }), []);
  const stream = useMemo(() => new THREE.MeshBasicMaterial({ color: "#d8f2ff", transparent: true, opacity: 0.55, depthWrite: false }), []);
  const surface = useRef<THREE.Mesh>(null);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      water.dispose();
      stream.dispose();
    },
    [geometry, material, water, stream]
  );
  // A gentle ripple where the stream falls in.
  useFrame(({ clock }) => {
    if (surface.current) surface.current.position.y = 0.12 + 0.48 + 0.004 * Math.sin(clock.elapsedTime * 6);
  });
  const rinse = () => {
    playWaterRipple(0.9);
    track("shrine.temizuya", "Rinsed hands at the temizuya");
    showCaption("左手、右手、口をすすいで、柄を清めます", "Rinse the left hand, the right, your mouth, then the ladle's handle", 4.5);
  };
  return (
    <group position={[TEMIZUYA.x, Y, TEMIZUYA.z]} rotation-y={TEMIZUYA.yaw}>
      <mesh geometry={geometry} material={material} castShadow receiveShadow userData={{ navIgnore: true }} />
      <mesh ref={surface} position={[0, 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]} material={water} raycast={noRaycast} userData={{ navIgnore: true }}>
        <planeGeometry args={[0.85, 0.35]} />
      </mesh>
      <mesh position={[1.05 / 2 - 0.25, 0.12 + 0.55 + 0.1, -0.05]} material={stream} raycast={noRaycast} userData={{ navIgnore: true }}>
        <cylinderGeometry args={[0.008, 0.012, 0.22, 6]} />
      </mesh>
      <Clickable onClick={rinse}>
        <mesh position={[0, 0.6, 0]} visible={false} userData={{ navIgnore: true }}>
          <boxGeometry args={[1.3, 1.0, 0.9]} />
          <meshBasicMaterial />
        </mesh>
      </Clickable>
    </group>
  );
}
