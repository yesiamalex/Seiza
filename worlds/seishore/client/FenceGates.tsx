// The railway fence's gates (plan.ts's FENCE_GATES): steel posts either
// side of each opening and a barred leaf that slides open along the fence,
// on the meadow side, as anyone comes within a couple of metres, and shut
// again once they've gone, the chairlift's gates' way (src/scene/lift).
// While shut, each blocks its gap; open, it's a way through. One mesh for
// the posts, one small one a leaf; a few distance checks a frame.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Builder, lampNeed, noRaycast, paint } from "../../seisugbo/client/kit";
import { roomLights } from "../../../src/scene/roomLights";
import { LampLight } from "./Lamps";
import type { PlayerState } from "../../../src/multiplayer/types";
import { playDoorSlide } from "../../../src/audio/sfx";
import { FENCE, FENCE_GATE_WIDTH, FENCE_GATES, G } from "./plan";

const GREEN = "#6b7f6a";
const DARK = "#3f4a40";
const W = FENCE_GATE_WIDTH;
/** The leaf runs just off the fence, on the meadow side, so it slides past it. */
const LEAF_X = FENCE.x - 0.11;
/** How near (metres) opens it. */
const NEAR = 2.1;

/** Each gate's lamp: on its far post, a small lantern with a cap, lit by night. */
const lampAt = (z: number) => z + W / 2;
const LAMP_Y = G + 1.42;

function buildPosts() {
  const b = new Builder();
  const glow = new Builder();
  for (const g of FENCE_GATES) {
    for (const s of [-1, 1]) {
      const z = g.z + (s * W) / 2;
      b.box([0.1, 1.25, 0.1], [FENCE.x, G + 0.625, z], DARK);
      b.box([0.14, 0.04, 0.14], [FENCE.x, G + 1.27, z], DARK);
    }
    // The lamp: a dark frame round a frosted box, a little hipped cap.
    const z = lampAt(g.z);
    for (const dx of [-0.065, 0.065]) for (const dz of [-0.065, 0.065]) b.box([0.02, 0.17, 0.02], [FENCE.x + dx, LAMP_Y, z + dz], DARK);
    glow.box([0.11, 0.15, 0.11], [FENCE.x, LAMP_Y, z], "#fff1cf");
    b.raw(new THREE.ConeGeometry(0.12, 0.08, 4).rotateY(Math.PI / 4).translate(FENCE.x, LAMP_Y + 0.125, z), DARK);
  }
  return { posts: b.build(), glow: glow.build() };
}
const LAMPS = FENCE_GATES.map((g) => ({ x: FENCE.x, y: LAMP_Y, z: lampAt(g.z), floor: G }));

/** A leaf: top, middle and bottom rails, its ends, bars between, two wheels. Origin at its foot's middle. */
function buildLeaf() {
  const b = new Builder();
  const w = W - 0.06;
  const h = 1.05;
  for (const y of [0.1, 0.55, h]) b.box([0.04, 0.045, w], [0, y, 0], GREEN);
  for (const z of [-w / 2, w / 2]) b.box([0.05, h - 0.04, 0.05], [0, h / 2 + 0.06, z], DARK);
  for (let z = -w / 2 + 0.13; z < w / 2 - 0.06; z += 0.13) b.box([0.02, h - 0.1, 0.02], [0, (h + 0.1) / 2, z], GREEN);
  for (const z of [-w / 2 + 0.2, w / 2 - 0.2]) b.cylinder(0.04, 0.04, 0.03, [0, 0.04, z], DARK, [0, 0, Math.PI / 2], 10);
  return b.build();
}

/** Who opens them: you (getSelfPosition) and everyone else here
 *  (getPlayers), where the town reckons them. (An avatar's own matrix is
 *  no good for this here: the town's frame isn't the scene's.) */
export function FenceGates({ getSelfPosition, getPlayers }: { getSelfPosition: () => [number, number, number]; getPlayers: () => Record<string, PlayerState> }) {
  const { posts, glow } = useMemo(buildPosts, []);
  const glowMaterial = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []);
  const lit = useRef(0);
  const leaf = useMemo(buildLeaf, []);
  const material = useMemo(() => paint(), []);
  const leaves = useRef<(THREE.Group | null)[]>([]);
  const state = useMemo(() => FENCE_GATES.map(() => ({ open: 0, opening: false })), []);
  useEffect(
    () => () => {
      posts.dispose();
      glow.dispose();
      glowMaterial.dispose();
      leaf.dispose();
      material.dispose();
      // Gone, the gates are fence again.
      for (const g of FENCE_GATES) g.obstacle.disabled = false;
    },
    [posts, glow, glowMaterial, leaf, material]
  );
  useFrame((_, delta) => {
    // The lamps, with the town's outdoor lights.
    lit.current += ((roomLights.pond ? lampNeed() : 0) - lit.current) * (1 - Math.exp(-delta / 0.3));
    glowMaterial.color.setScalar(0.35 + 0.65 * lit.current);
    const self = getSelfPosition();
    const others = Object.values(getPlayers());
    const by = (p: readonly number[], z: number) => Math.hypot(p[0] - FENCE.x, p[2] - z) < NEAR && Math.abs(p[1] - G) < 2.5;
    FENCE_GATES.forEach((g, i) => {
      const near = by(self, g.z) || others.some((o) => by(o.position, g.z));
      const s = state[i];
      if (near !== s.opening) {
        s.opening = near;
        const far = Math.hypot(self[0] - FENCE.x, self[1] - G, self[2] - g.z);
        if (far < 25) playDoorSlide(0.9, far);
      }
      s.open += ((near ? 1 : 0) - s.open) * (1 - Math.exp(-5 * Math.min(delta, 0.05)));
      // Solid until it's mostly open; solid again as soon as it starts to shut.
      g.obstacle.disabled = near && s.open > 0.6;
      const l = leaves.current[i];
      if (l) l.position.z = g.z + s.open * (W - 0.1);
    });
  });
  return (
    <group>
      <mesh geometry={posts} material={material} castShadow raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={glow} material={glowMaterial} raycast={noRaycast} userData={{ navIgnore: true }} />
      <LampLight at={LAMPS} reach={6} pool={3} strength={3} />
      {FENCE_GATES.map((g, i) => (
        <group
          key={g.z}
          ref={(el) => {
            leaves.current[i] = el;
          }}
          position={[LEAF_X, G, g.z]}
        >
          <mesh geometry={leaf} material={material} castShadow raycast={noRaycast} userData={{ navIgnore: true }} />
        </group>
      ))}
    </group>
  );
}
