// The base's lights, and a switch for each space: the habitat, the
// greenhouse, the control hut. A switch by the door inside, a rocker you
// click; the ring of light round each dome's top and the hut's ceiling
// panel go dark with it, and so does the room. Everyone in the room sees
// the same: flipping one tells the others (a world message, as the
// temizuya's rite does). Someone arriving later finds them all on.
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { Clickable, noRaycast } from "../../seisugbo/client/kit";
import { onWorldMessage } from "../../../src/worlds/WorldExtension";
import { playDoorSlide } from "../../../src/audio/sfx";
import { DOMES, HUT, HUT_FLOOR, domePoint, doorHalf } from "./moon";

type Space = "habitat" | "greenhouse" | "hut";
const SPACES: Space[] = ["habitat", "greenhouse", "hut"];
const MESSAGE = "moon-light";
const nav = { navIgnore: true };

/** Where each space's switch is (by its door, inside) and which way it faces. */
const SWITCHES: Record<Space, { at: [number, number, number]; yaw: number }> = (() => {
  const dome = (id: string) => {
    const d = DOMES.find((x) => x.id === id)!;
    const a = d.door + doorHalf(d) + 0.14;
    const [x, z] = domePoint(d, a, d.r - 0.16);
    return { at: [x, 1.25, z] as [number, number, number], yaw: a + Math.PI };
  };
  return {
    habitat: dome("habitat"),
    greenhouse: dome("greenhouse"),
    // The hut's door is on its south (+z) wall: the switch beside it, facing in (−z).
    hut: { at: [HUT.x - HUT.door / 2 - 0.3, HUT_FLOOR + 1.25, HUT.z + HUT.d / 2 - 0.135], yaw: Math.PI },
  };
})();

function Switch({ space, on, onToggle }: { space: Space; on: boolean; onToggle: () => void }) {
  const { at, yaw } = SWITCHES[space];
  return (
    <group position={at} rotation-y={yaw}>
      <mesh raycast={noRaycast} userData={nav}>
        <boxGeometry args={[0.1, 0.15, 0.015]} />
        <meshLambertMaterial color="#eceff1" />
      </mesh>
      {/* The rocker: tipped up for on, down for off. */}
      <mesh position={[0, 0, 0.012]} rotation-x={on ? -0.25 : 0.25} raycast={noRaycast} userData={nav}>
        <boxGeometry args={[0.04, 0.07, 0.015]} />
        <meshLambertMaterial color="#c9ccd0" />
      </mesh>
      {/* A little light that says which. */}
      <mesh position={[0, 0.055, 0.009]} raycast={noRaycast} userData={nav}>
        <boxGeometry args={[0.012, 0.012, 0.004]} />
        <meshBasicMaterial color={on ? "#7cff9e" : "#ff6b5a"} toneMapped={false} />
      </mesh>
      <Clickable onClick={onToggle}>
        <mesh position={[0, 0, 0.03]} visible={false} userData={nav}>
          <boxGeometry args={[0.22, 0.26, 0.08]} />
          <meshBasicMaterial />
        </mesh>
      </Clickable>
    </group>
  );
}

export function MoonLights({ others, sendWorldMessage }: { others: string[]; sendWorldMessage?: (to: string, data: unknown) => void }) {
  const [lights, setLights] = useState<Record<Space, boolean>>({ habitat: true, greenhouse: true, hut: true });
  // Someone else flipping one.
  useEffect(
    () =>
      onWorldMessage((_from, data) => {
        const d = data as { k?: string; s?: string; on?: boolean } | null;
        if (!d || d.k !== MESSAGE || !SPACES.includes(d.s as Space)) return;
        setLights((was) => ({ ...was, [d.s as Space]: !!d.on }));
      }),
    []
  );
  const toggle = (space: Space) => {
    const on = !lights[space];
    setLights((was) => ({ ...was, [space]: on }));
    playDoorSlide(0.06);
    if (sendWorldMessage) for (const id of others) sendWorldMessage(id, { k: MESSAGE, s: space, on });
  };
  // The fittings: each dome's ring of light, the hut's ceiling panel. Their
  // glow is a plain colour, lit or dark; the light they cast is a point
  // light kept in the scene either way, its intensity turned to nothing when
  // off (adding and removing lights makes every material recompile).
  const ring = useMemo(() => DOMES.map((d) => new THREE.TorusGeometry(d.r * 0.32, 0.05, 6, 32).rotateX(Math.PI / 2)), []);
  useEffect(() => () => ring.forEach((g) => g.dispose()), [ring]);
  const glow = (on: boolean) => (on ? "#fff3d6" : "#5a5852");
  return (
    <>
      {DOMES.map((d, i) => {
        const on = lights[d.id as Space];
        return (
          <group key={d.id}>
            <mesh geometry={ring[i]} position={[d.x, d.r * 0.94, d.z]} raycast={noRaycast} userData={nav}>
              <meshBasicMaterial color={glow(on)} toneMapped={false} />
            </mesh>
            <pointLight position={[d.x, d.r * 0.8, d.z]} color="#fff1dc" intensity={on ? 9 : 0} distance={d.r * 2.4} decay={1.4} />
            <Switch space={d.id as Space} on={on} onToggle={() => toggle(d.id as Space)} />
          </group>
        );
      })}
      <mesh position={[HUT.x, HUT_FLOOR + HUT.h - 0.03, HUT.z]} raycast={noRaycast} userData={nav}>
        <boxGeometry args={[0.9, 0.03, 0.4]} />
        <meshBasicMaterial color={glow(lights.hut)} toneMapped={false} />
      </mesh>
      <pointLight position={[HUT.x, HUT_FLOOR + HUT.h - 0.3, HUT.z]} color="#fff1dc" intensity={lights.hut ? 4 : 0} distance={5} decay={1.4} />
      <Switch space="hut" on={lights.hut} onToggle={() => toggle("hut")} />
    </>
  );
}
