// The Moon's rover, parked by the base. Click it and you're in the
// driver's seat: it's a ride (ExerSeiza's, src/addons/exer), the Moon's
// own, so it drives the way a moped does on any screen or headset (W or
// the pad ahead, A and D to the side; in VR the right trigger, the left to
// brake, B to get out), sounds like an electric buggy, and a friend can
// ride beside you. While anyone's out driving it, it isn't here; when
// they get out, it's back in its spot.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { track } from "../../../src/analytics/track";
import { buildVehicle, ROVER_MID } from "../../../src/addons/exer/vehicles";
import { remoteRiders, ride, setVehicle } from "../../../src/addons/exer/ride";
import { heightAt, ROVER_HOME, ROVER_OBSTACLE } from "./moon";

/** Its yaw as a ride (ahead is -z), from its parked heading (ahead is +z). */
const YAW = ROVER_HOME.heading + Math.PI;
/** Where its driver sits, left of its middle: rotation.y = h takes (x, 0) to (x cos h, −x sin h). */
const DRIVER: [number, number] = [ROVER_HOME.x - ROVER_MID * Math.cos(YAW), ROVER_HOME.z + ROVER_MID * Math.sin(YAW)];

/** Whether the rover is out: someone, here or anywhere in the room, driving it. */
const roverOut = () => ride.get().vehicle === "rover" || [...remoteRiders.values()].some((r) => r.vehicle === "rover");

export function Rover({ warp, faceToward }: { warp: (p: [number, number, number]) => void; faceToward: (x: number, z: number) => void }) {
  const built = useMemo(() => {
    const b = buildVehicle("rover");
    // Parked, it casts a real shadow; the soft footprint is for riding.
    const footprint = b.root.getObjectByName("footprint");
    if (footprint) footprint.visible = false;
    return b;
  }, []);
  useEffect(
    () => () =>
      built.root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        (Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []).forEach((m) => m.dispose());
      }),
    [built]
  );
  const group = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (!hover) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hover]);
  useFrame(() => {
    const out = roverOut();
    if (group.current) group.current.visible = !out;
    // Out, it's not in anyone's way here.
    ROVER_OBSTACLE.disabled = out;
  });

  const ground = heightAt(ROVER_HOME.x, ROVER_HOME.z);
  const getIn = () => {
    if (roverOut()) return;
    track("rover.drive", "Drove the rover on the Moon");
    warp([DRIVER[0], heightAt(DRIVER[0], DRIVER[1]), DRIVER[1]]);
    // Facing the way it does (an avatar at yaw y faces (−sin y, −cos y)).
    faceToward(DRIVER[0] - Math.sin(YAW) * 5, DRIVER[1] - Math.cos(YAW) * 5);
    setVehicle("rover");
  };
  return (
    <group ref={group} position={[DRIVER[0], ground, DRIVER[1]]} rotation-y={YAW}>
      <primitive object={built.root} />
      {/* What a click lands on: the whole buggy, unseen. */}
      <mesh
        visible={false}
        position={[ROVER_MID, 0.8, 0]}
        userData={{ navIgnore: true }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
        }}
        onPointerOut={() => setHover(false)}
        onClick={(e) => {
          e.stopPropagation();
          getIn();
        }}
      >
        <boxGeometry args={[2.1, 1.4, 3.2]} />
        <meshBasicMaterial />
      </mesh>
      <mesh position={[0, 0.72, 0.12]} rotation={[-Math.PI / 2, 0, 0]} visible={hover} raycast={() => null} userData={{ navIgnore: true }}>
        <circleGeometry args={[0.28, 24]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={0.6} depthWrite={false} />
      </mesh>
    </group>
  );
}
