// Works out the ceiling lights for each indoor floor of SeiOU's buildings,
// from the campus model and navmesh, and writes them to
// worlds/seiou/world/models/lights.json:
//
//   node worlds/seiou/scripts/place-lights.mjs
//
// A floor gets a fixture wherever it's walkable on a grid and the model has
// a ceiling 2.2 to 6 m overhead: indoors, not a roof or an atrium. The
// fixture hangs just under that ceiling. Each floor is one light zone, with
// its switch beside the floor's lift kiosk (client/Lifts.tsx), so floors
// with no ceiling (roofs, roof decks) have no zone.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { importNavMesh, init, NavMeshQuery } from "recast-navigation";
import { overhead, worldTriangles } from "./nav-tools.mjs";

const MODELS = join(dirname(fileURLToPath(import.meta.url)), "..", "world", "models");
const BOXES = {
  main: [104, 126, -23, 23],
  tlh: [116, 148, 44, 82],
  ccdl: [263, 291, -113, -79],
  ar: [308, 364, -125, -71],
  wcmpb: [192, 258, 120, 184],
};
/** Metres between fixtures. */
const GRID = 4.5;
/** Most fixtures on one floor: enough to light it, few enough to stay cheap
 *  (each is a glowing panel; only the nearest few are real lights). */
const MAX_PER_FLOOR = 24;

await init();
await MeshoptDecoder.ready;
const query = new NavMeshQuery(importNavMesh(new Uint8Array(readFileSync(join(MODELS, "campus.navmesh")))).navMesh);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
const { positions, indices } = worldTriangles(await io.read(join(MODELS, "campus.glb")));
const above = overhead(positions, indices);
const plan = JSON.parse(readFileSync(join(MODELS, "floors.json"), "utf8"));

const zones = [];
for (const [id, { floors }] of Object.entries(plan)) {
  const [x0, x1, z0, z1] = BOXES[id];
  floors.forEach((floor, index) => {
    const y = floor.at[1];
    const fixtures = [];
    for (let x = x0 + GRID / 2; x < x1; x += GRID)
      for (let z = z0 + GRID / 2; z < z1; z += GRID) {
        const r = query.findClosestPoint({ x, y, z }, { halfExtents: { x: 0.3, y: 0.6, z: 0.3 } });
        if (!r.success || !r.polyRef || Math.hypot(r.point.x - x, r.point.z - z) > 0.05) continue;
        const ceiling = above(x, r.point.y + 0.3, z) + 0.3;
        if (ceiling < 2.2 || ceiling > 6) continue;
        fixtures.push([+x.toFixed(2), +(r.point.y + ceiling - 0.05).toFixed(2), +z.toFixed(2)]);
      }
    if (fixtures.length < 2) return;
    // Thin evenly to the cap.
    const step = Math.max(1, fixtures.length / MAX_PER_FLOOR);
    const kept = [];
    for (let i = 0; i < fixtures.length && kept.length < MAX_PER_FLOOR; i += step) kept.push(fixtures[Math.floor(i)]);
    zones.push({ key: `light.${id}.${index}`, building: id, floor: index, fixtures: kept });
  });
}
for (const z of zones) console.log(`[seiou] ${z.key}: ${z.fixtures.length} lights`);
console.log(`[seiou] ${zones.length} zones, ${zones.reduce((n, z) => n + z.fixtures.length, 0)} lights`);
writeFileSync(join(MODELS, "lights.json"), JSON.stringify({ zones }, null, 1));
