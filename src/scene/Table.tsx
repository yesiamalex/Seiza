import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { getWorldMaterials, type WorldMaterials } from "./materials";

/** A table's footprint and height, in metres: a meeting or classroom table
 *  that seats two a side, at the height the chairs are made for. */
export const TABLE = { width: 1.6, depth: 0.8, height: 0.74, top: 0.04 } as const;

/** The four legs as one mesh (one draw, not four), the same for every table: made once, never disposed. */
let legs: THREE.BufferGeometry | null = null;
function tableLegs() {
  const legX = TABLE.width / 2 - 0.08;
  const legZ = TABLE.depth / 2 - 0.08;
  const legH = TABLE.height - TABLE.top;
  return (legs ??= mergeGeometries(
    [
      [-legX, -legZ],
      [legX, -legZ],
      [-legX, legZ],
      [legX, legZ],
    ].map(([x, z]) => new THREE.BoxGeometry(0.05, legH, 0.05).translate(x, legH / 2, z))
  )!);
}

/**
 * One table, placed in Edit Mode (src/edit/WorldObjects.tsx) or by a world's
 * defaults: a light top on a steel frame, the same materials as the chairs
 * it goes with. Local space: the long side runs along X.
 */
export function Table({ m = getWorldMaterials() }: { m?: WorldMaterials }) {
  return (
    <group>
      <mesh position={[0, TABLE.height - TABLE.top / 2, 0]} material={m.furnitureTop} castShadow receiveShadow>
        <boxGeometry args={[TABLE.width, TABLE.top, TABLE.depth]} />
      </mesh>
      {/* An apron under the top's edge, so it reads as a made table. */}
      <mesh position={[0, TABLE.height - TABLE.top - 0.04, 0]} material={m.metal}>
        <boxGeometry args={[TABLE.width - 0.12, 0.06, TABLE.depth - 0.12]} />
      </mesh>
      <mesh geometry={tableLegs()} material={m.metal} castShadow dispose={null} />
    </group>
  );
}
