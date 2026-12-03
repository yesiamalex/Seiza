// The base's lights, and a switch for each space: the habitat, the
// greenhouse, the control hut. A switch by the door inside, a rocker you
// click; the ring of light round each dome's top and the hut's ceiling
// panel go dark with it, and so does the room. They're the room's own
// light switches, kept by the room server as the classroom's are (world
// zones, "w.moon-…"): everyone sees the same, and whoever comes later finds
// them as they were left.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { noRaycast } from "../../seisugbo/client/kit";
import { lightOn, type LightZone } from "../../../src/multiplayer/types";
import { LightSwitch } from "../../../src/scene/LightSwitch";
import { DOMES, HUT, HUT_FLOOR, domePoint, doorHalf } from "./moon";

type Space = "habitat" | "greenhouse" | "hut";
const SPACES: Space[] = ["habitat", "greenhouse", "hut"];
const zoneOf = (space: Space): LightZone => `w.moon-${space}`;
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
    // The hut's door is on its south (+z) wall: the switch beside it, facing
    // in (−z), close by the door frame and below the window beside the door.
    hut: { at: [HUT.x - HUT.door / 2 - 0.13, HUT_FLOOR + 1.05, HUT.z + HUT.d / 2 - 0.132], yaw: Math.PI },
  };
})();

/** The classroom switch (src/scene/LightSwitch.tsx): it looks, glows in the dark and clicks the same. */
function Switch({ space, on, onToggle }: { space: Space; on: boolean; onToggle: (on: boolean) => void }) {
  const { at, yaw } = SWITCHES[space];
  return (
    <group position={at} rotation-y={yaw} onDoubleClick={(event) => event.stopPropagation()}>
      <LightSwitch on={on} onToggle={onToggle} />
    </group>
  );
}

export function MoonLights({ roomLights, setLight }: { roomLights: Partial<Record<LightZone, boolean>>; setLight?: (zone: LightZone, on: boolean) => void }) {
  const lights = Object.fromEntries(SPACES.map((s) => [s, lightOn(roomLights, zoneOf(s))])) as Record<Space, boolean>;
  const toggle = (space: Space) => (on: boolean) => setLight?.(zoneOf(space), on);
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
            <pointLight position={[d.x, d.r * 0.8, d.z]} color="#fff1dc" intensity={on ? 14 : 0} distance={d.r * 2.4} decay={1.4} />
            <Switch space={d.id as Space} on={on} onToggle={toggle(d.id as Space)} />
          </group>
        );
      })}
      <mesh position={[HUT.x, HUT_FLOOR + HUT.h - 0.03, HUT.z]} raycast={noRaycast} userData={nav}>
        <boxGeometry args={[0.9, 0.03, 0.4]} />
        <meshBasicMaterial color={glow(lights.hut)} toneMapped={false} />
      </mesh>
      <pointLight position={[HUT.x, HUT_FLOOR + HUT.h - 0.3, HUT.z]} color="#fff1dc" intensity={lights.hut ? 4 : 0} distance={5} decay={1.4} />
      <Switch space="hut" on={lights.hut} onToggle={toggle("hut")} />
    </>
  );
}
