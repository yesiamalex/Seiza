// A paper lantern (chōchin), as the yokochō's alley hangs them: its shape,
// its paper, and one lantern hung on its own from a bracket off a wall,
// lit, with its glow round it and on the floor under it (LanternGlow).
// Shared by the alley (NishiScene) and Seilter's bar.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Builder, canvasTexture, FONT, noRaycast, paint, type Vec3 } from "../../../src/scene/kit";
import { LanternGlow } from "./Lamps";

/** A paper lantern's shape: full in the middle, narrowing to its caps. 0.36 m tall. */
export const LANTERN_PROFILE = Array.from({ length: 11 }, (_, i) => new THREE.Vector2(0.04 + 0.15 * Math.sin((Math.PI * i) / 10), (i / 10) * 0.36));

/** A lantern's paper: its colour, its mark (the alley's is 西) twice round it, and the dark bands of its ribs. */
export function lanternTexture(color: string, ink: string, mark = "西") {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    for (let k = 1; k < 8; k++) ctx.fillRect(0, (k * h) / 8, w, 2);
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 64px ${FONT}`;
    for (const x of [w * 0.25, w * 0.75]) ctx.fillText(mark, x, h / 2);
  });
}

/** A lantern's black caps, its ribs, and its tassel, its paper's foot at `at`. */
export function lanternFrame(b: Builder, [x, y, z]: Vec3) {
  for (const yy of [y + 0.36, y - 0.02]) b.cylinder(0.11, 0.11, 0.04, [x, yy, z], "#1d1d1d", undefined, 12);
  for (let k = 1; k < 6; k++) b.raw(new THREE.TorusGeometry(0.17 * Math.sin((Math.PI * k) / 6) + 0.02, 0.005, 4, 18).rotateX(Math.PI / 2).translate(x, y + (k / 6) * 0.34, z), "#7a1f16");
  b.bar([x, y - 0.04, z], [x, y - 0.16, z], 0.012, "#c8302b");
}

/**
 * One lantern, hung from a bracket: `at` is its paper's foot, `wall` the
 * point on the wall the bracket comes out of (level with the cord's top).
 */
export function PaperLantern({ at, wall, floor, color = "#ff5a3a", ink = "#1d1d1d", mark = "西" }: { at: Vec3; wall: Vec3; floor: number; color?: string; ink?: string; mark?: string }) {
  const [x, y, z] = at;
  const frame = useMemo(() => {
    const b = new Builder();
    lanternFrame(b, at);
    // The cord up to the bracket, the bracket's arm out from the wall, its plate.
    b.bar([x, y + 0.38, z], [x, wall[1], z], 0.006, "#222");
    b.bar(wall, [x, wall[1], z], 0.012, "#2b2d30");
    b.cylinder(0.035, 0.035, 0.02, [x, wall[1] - 0.005, z], "#2b2d30", undefined, 10);
    const along = Math.abs(x - wall[0]) > Math.abs(z - wall[2]) ? "x" : "z";
    b.box(along === "x" ? [0.02, 0.14, 0.08] : [0.08, 0.14, 0.02], wall, "#2b2d30");
    return b.build();
  }, [x, y, z, wall, at]);
  const materials = useMemo(() => ({ frame: paint(), paper: new THREE.MeshBasicMaterial({ map: lanternTexture(color, ink, mark), toneMapped: false }) }), [color, ink, mark]);
  useEffect(
    () => () => {
      frame.dispose();
      materials.frame.dispose();
      materials.paper.map?.dispose();
      materials.paper.dispose();
    },
    [frame, materials]
  );
  const glowAt = useMemo((): [number, number, number][] => [[x, y, z]], [x, y, z]);
  return (
    <>
      <mesh geometry={frame} material={materials.frame} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh position={at} material={materials.paper} raycast={noRaycast} userData={{ navIgnore: true }}>
        <latheGeometry args={[LANTERN_PROFILE, 16]} />
      </mesh>
      <LanternGlow at={glowAt} floor={floor} />
    </>
  );
}
