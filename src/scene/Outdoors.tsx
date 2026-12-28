import { useSyncExternalStore, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { seasonWeight, skyState } from "../sky/skyState";
import { SEASONS, type Season } from "../sky/seasons";
import { coastX, FIELD, getGroundHoles, getGroundHolesVersion, onGroundHoles, getTreeClearingsVersion, inTreeClearing, onTreeClearings, POND_CENTER, POND_WATER_RADIUS, setTreeObstacles, type Obstacle } from "./layout";
import { onMountain } from "./mountainShape";
import { buildMeadowGeometry } from "./meadow";
import { getWorldTheme } from "./materials";
import { broadleafTree, coniferTree, swaying, swayUniforms } from "./trees";
import { Grass, type GrassHandle } from "./Grass";

/**
 * What you see through the windows.
 *
 * Everything here is procedural — no downloaded textures, no bundled
 * models — because a deployment is meant to run entirely on the deployer's
 * own infrastructure, and because none of it needs to survive close
 * inspection: you only ever see it from inside, through a window, at
 * distance.
 *
 * It replaces a flat brown disc and a flat green ring, which read as
 * cardboard. The three things that actually sell an exterior at this
 * distance are a ground that varies, a silhouette where the ground meets
 * the sky, and haze to sit them apart — so that's what this is, at a cost
 * of four draw calls.
 *
 * Everything is tagged navIgnore so the navmesh doesn't decide the whole
 * countryside is walkable.
 */

const GROUND_RADIUS = 170;
/** Trees ring the building from just past the walls out to the treeline. */
const TREE_INNER = 38;
const TREE_OUTER = 130;
const TREE_COUNT = 260;
const HILL_COUNT = 9;
/** How far past the meadow's edge trees stay away. */
const FIELD_TREE_MARGIN = 2;

/** Deterministic, so every client in the room sees the same landscape. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ground colouring, painted once into a canvas: grass close in, dry and
 * hazy toward the horizon where the sun is. A gradient does most of the
 * work; the blotches stop it looking like a lighting bug.
 */
function makeGroundTexture(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const gradient = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
  gradient.addColorStop(0, "#8d9a5c");
  gradient.addColorStop(0.35, "#7e8b52");
  gradient.addColorStop(0.7, "#9c9160");
  gradient.addColorStop(1, "#c2a074");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const random = mulberry32(90210);
  for (let i = 0; i < 260; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = 3 + random() * 14;
    // Tint toward the colour already under the blotch, so patches read as
    // uneven grass rather than as spots painted on top.
    ctx.fillStyle = random() > 0.5 ? "rgba(112,128,74,0.22)" : "rgba(168,146,96,0.2)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * The lawn's fine detail, close up: blades and clumps, tileable, in two
 * channels, red for the blades (a metre or two across) and green for
 * clumps and bare patches (several metres). Multiplied over the ground's
 * own colour near you and faded out with distance (groundDetail), so the
 * ground reads as grass underfoot, not a smooth painted colour, for one
 * more texture read.
 */
function makeDetailTexture(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "rgb(128,128,0)";
  ctx.fillRect(0, 0, size, size);
  const random = mulberry32(5150);
  // Drawn at each offset it wraps to, so the texture tiles without a seam.
  const wrapped = (draw: (ox: number, oy: number) => void) => {
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) draw(ox, oy);
  };
  // Clumps and thin patches: big soft blotches in green.
  for (let i = 0; i < 70; i++) {
    const x = random() * size, y = random() * size, r = 10 + random() * 30;
    const v = random() > 0.5 ? 255 : 0;
    wrapped((ox, oy) => {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      g.addColorStop(0, `rgba(128,${v},0,0.35)`);
      g.addColorStop(1, "rgba(128,128,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    });
  }
  // Blades: short strokes, light and dark, leaning every which way a little, in red.
  ctx.lineCap = "round";
  for (let i = 0; i < 2600; i++) {
    const x = random() * size, y = random() * size;
    const lean = (random() - 0.5) * 1.2;
    const length = 3 + random() * 6;
    const v = random() > 0.45 ? 200 + random() * 55 : 30 + random() * 60;
    ctx.strokeStyle = `rgba(${v | 0},128,0,0.55)`;
    ctx.lineWidth = 0.8 + random() * 0.8;
    wrapped((ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + Math.sin(lean) * length, y + oy - Math.cos(lean) * length);
      ctx.stroke();
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** How much of the detail shows (none under snow), shared by the lawn's materials. */
const detailUniforms = { uDetail: { value: null as THREE.Texture | null }, uDetailAmount: { value: 1 } };

/** Adds the detail texture to an unlit ground material (see makeDetailTexture). */
function groundDetail(material: THREE.MeshBasicMaterial | null) {
  if (!material || material.userData.detail) return;
  material.userData.detail = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, detailUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGroundWorld;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGroundWorld;\nuniform sampler2D uDetail;\nuniform float uDetailAmount;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          float far = distance(vGroundWorld.xz, cameraPosition.xz);
          float blades = texture2D(uDetail, vGroundWorld.xz * 0.45).r;
          float clumps = texture2D(uDetail, vGroundWorld.xz * 0.06).g;
          float close = (1.0 - smoothstep(12.0, 55.0, far)) * uDetailAmount;
          float wide = (1.0 - smoothstep(60.0, 140.0, far)) * uDetailAmount;
          diffuseColor.rgb *= mix(1.0, 0.7 + 0.6 * blades, close * 0.85) * mix(1.0, 0.86 + 0.28 * clumps, wide);
        }`
      );
  };
  material.needsUpdate = true;
}

/** The ground under snow, painted the same way: white, with grass
 *  showing through in patches and blue-grey drifts. */
function makeSnowTexture(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
  gradient.addColorStop(0, "#eef2f6");
  gradient.addColorStop(0.6, "#e4eaf1");
  gradient.addColorStop(1, "#d6dce4");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const random = mulberry32(4242);
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = random() > 0.7 ? "rgba(120,132,92,0.22)" : "rgba(176,190,212,0.28)";
    ctx.beginPath();
    ctx.arc(random() * size, random() * size, 2 + random() * 11, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** How each season tints the grass and hills (multiplied in); winter swaps
 *  in snow instead. */
const SEASON_GROUND: Record<Season, THREE.Color> = {
  spring: new THREE.Color(1.0, 1.05, 0.95),
  summer: new THREE.Color(0.9, 1.1, 0.82),
  autumn: new THREE.Color(1.15, 0.92, 0.66),
  winter: new THREE.Color(1, 1, 1),
};
const SEASON_HILLS: Record<Season, THREE.Color> = {
  spring: new THREE.Color(0.98, 1.05, 0.96),
  summer: new THREE.Color(0.9, 1.08, 0.86),
  autumn: new THREE.Color(1.22, 0.86, 0.62),
  winter: new THREE.Color(1, 1, 1),
};
/** In autumn some of the treeline turns (the rest are evergreens), and in
 *  spring a few trees are in blossom. */
const AUTUMN_COLORS = ["#b8442a", "#d4732a", "#c99a2e", "#9c3524"].map((c) => new THREE.Color(c));
const BLOSSOM = new THREE.Color("#f0bccb");
const SNOW_DUST = new THREE.Color("#dfe6ee");
/** The treeline material's own colour, which every tree's colour is
 *  multiplied by: a seasonal colour is divided by it first, so it comes
 *  out as itself rather than darkened to the pines' green. */
const TREE_MATERIAL = "#54683a";

const treeMaterialColor = new THREE.Color(TREE_MATERIAL);
const treeMaterialInverse = new THREE.Color(1 / treeMaterialColor.r, 1 / treeMaterialColor.g, 1 / treeMaterialColor.b);

/** A season-by-season tint, mixed by how much of each season is showing
 *  (seasonWeight), with no tint for whatever share is no season at all. */
function blendSeasonTint(table: Record<Season, THREE.Color>, out: THREE.Color): THREE.Color {
  out.setRGB(0, 0, 0);
  let total = 0;
  for (const season of SEASONS) {
    const weight = seasonWeight(season);
    if (weight <= 0) continue;
    out.r += table[season].r * weight;
    out.g += table[season].g * weight;
    out.b += table[season].b * weight;
    total += weight;
  }
  out.r += 1 - total;
  out.g += 1 - total;
  out.b += 1 - total;
  return out;
}
const seasonTint = new THREE.Color();
const WINTER_HILLS = new THREE.Color("#bcc4ce");

/** The treeline's colours for a season, from its own colours. */
function seasonalTreeColors(base: number[], season: Season | null): Float32Array {
  const out = new Float32Array(base);
  if (!season) return out;
  const random = mulberry32(777);
  const c = new THREE.Color();
  const hsl = { h: 0, s: 0, l: 0 };
  for (let i = 0; i < base.length / 3; i++) {
    const pick = random();
    const which = random();
    c.setRGB(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]);
    // How light this tree is (0.22 near to 0.4 far): distant ones are
    // hazier, and keep it.
    const haze = (c.getHSL(hsl).l - 0.22) / 0.18;
    const shade = 0.55 + 0.5 * haze;
    if (season === "summer") c.multiply(SEASON_GROUND.summer);
    else {
      let target: THREE.Color | null = null;
      if (season === "autumn" && pick < 0.35) target = AUTUMN_COLORS[Math.floor(which * AUTUMN_COLORS.length)];
      else if (season === "spring" && pick < 0.1) target = BLOSSOM;
      if (target) c.copy(target).multiplyScalar(shade).multiply(treeMaterialInverse);
      else if (season === "winter") c.multiply(treeMaterialColor).lerp(SNOW_DUST, 0.45).multiply(treeMaterialInverse);
    }
    out[i * 3] = c.r;
    out[i * 3 + 1] = c.g;
    out[i * 3 + 2] = c.b;
  }
  return out;
}

/** How dark the unlit ground and hills get in full night, and the cool
 *  tint they take on: moonlit rather than black. */
const NIGHT_BRIGHTNESS = 0.22;
const NIGHT_TINT = new THREE.Color(0.75, 0.82, 1.0);
/** The blades against the ground texture's grass: its middle colour. */
const BLADE_TINT = new THREE.Color("#8d9a5c").multiplyScalar(1.05);

export function Outdoors() {
  const ground = useMemo(makeGroundTexture, []);
  // The treeline's trees: cones, or broadleaf trees in a Filipino world.
  const tropical = getWorldTheme() === "filipino";
  const treeGeometry = useMemo(() => (tropical ? broadleafTree() : coniferTree()), [tropical]);
  useEffect(() => () => treeGeometry.dispose(), [treeGeometry]);
  const detail = useMemo(makeDetailTexture, []);
  useEffect(() => () => detail?.dispose(), [detail]);
  detailUniforms.uDetail.value = detail;
  const grass = useMemo<GrassHandle>(() => ({ color: new THREE.Color("#8d9a5c"), snow: 0 }), []);
  const snow = useMemo(makeSnowTexture, []);
  const treeMesh = useRef<THREE.InstancedMesh | null>(null);
  /** The season blend the treeline's colours were last set for. */
  const shownBlend = useRef("");
  /** The treeline's colours for each season, worked out once each. */
  const treeColorsBySeason = useRef(new Map<string, Float32Array>());
  const groundMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const meadowMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const hillMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const groundMesh = useRef<THREE.Mesh>(null);
  const meadowMesh = useRef<THREE.Mesh>(null);
  const tint = useMemo(() => new THREE.Color(), []);

  // The ground and hills are unlit, so with a moving sky (src/sky/) they
  // follow it by hand: dimmer and cooler after dusk, a little greyer under
  // cloud. With the fixed sunset skyState is inactive and their colours are
  // never touched.
  useFrame(({ clock }) => {
    swayUniforms.uTime.value = clock.elapsedTime % 1000;
    swayUniforms.uWind.value = THREE.MathUtils.clamp((skyState.weatherState?.windSpeed() ?? 4) / 8, 0.25, 1.6);
    groundDetail(groundMaterial.current);
    groundDetail(meadowMaterial.current);
    // The blades take the lawn's own colour: a little greener, like the
    // grass in the middle of the ground texture.
    if (meadowMaterial.current) grass.color.copy(meadowMaterial.current.color).multiply(BLADE_TINT);
    grass.snow = snow ? seasonWeight("winter") : 0;
    detailUniforms.uDetailAmount.value = 1 - grass.snow;
    if (!skyState.active) return;
    const k = THREE.MathUtils.lerp(1, NIGHT_BRIGHTNESS, skyState.night) * (1 - 0.25 * skyState.cloud * (1 - skyState.night));
    tint.setRGB(1, 1, 1).lerp(NIGHT_TINT, skyState.night).multiplyScalar(k);
    // A change of season blends in over a few seconds (skyState's
    // seasonWeight): the tints mix, and the grass and snow textures, which
    // can't mix, swap at the middle of it, behind the grass going pale
    // toward it and the snow coming up out of grey after it.
    const snowShare = snow ? seasonWeight("winter") : 0;
    const swap = snowShare <= 0 || snowShare >= 1 ? 1 : snowShare <= 0.5 ? 1 + 0.9 * (snowShare / 0.5) : 0.55 + 0.45 * ((snowShare - 0.5) / 0.5);
    blendSeasonTint(SEASON_GROUND, seasonTint);
    for (const material of [groundMaterial.current, meadowMaterial.current]) {
      if (!material) continue;
      material.color.set(ground ? "#ffffff" : "#8d9a5c").multiply(tint).multiply(seasonTint).multiplyScalar(swap);
      // The same kind of texture either way, so swapping needs no new shader.
      const map = snowShare > 0.5 ? snow : ground;
      if (map && material.map !== map) material.map = map;
    }
    if (hillMaterial.current) {
      blendSeasonTint(SEASON_HILLS, seasonTint);
      hillMaterial.current.color.set("#6c6b58").multiply(seasonTint).lerp(WINTER_HILLS, snowShare).multiply(tint);
    }
    // The treeline's colours change only while the season does.
    const mesh = treeMesh.current;
    const from = skyState.seasonFrom;
    const to = skyState.season;
    const mix = skyState.seasonMix;
    const blend = `${from}|${to}|${mix.toFixed(3)}`;
    if (mesh?.instanceColor && blend !== shownBlend.current) {
      shownBlend.current = blend;
      const colorsFor = (season: Season | null) => {
        // By how many trees too: a world clearing ground for its road
        // changes the count, and colours made for the old count don't fit.
        const key = `${season ?? "none"}|${treeColors.length}`;
        let colors = treeColorsBySeason.current.get(key);
        if (!colors) treeColorsBySeason.current.set(key, (colors = seasonalTreeColors(treeColors, season)));
        return colors;
      };
      const target = mesh.instanceColor.array as Float32Array;
      const end = colorsFor(to);
      // The mesh not yet given this many trees' colours: next time.
      if (end.length !== target.length) shownBlend.current = "";
      else if (mix >= 1) target.set(end);
      else {
        const start = colorsFor(from);
        for (let i = 0; i < target.length; i++) target[i] = start[i] + (end[i] - start[i]) * mix;
      }
      mesh.instanceColor.needsUpdate = true;
    }
  });

  /**
   * The outer ground, with the pond cut out of it.
   *
   * This disc is unlit and sits at y = -0.06, just under the decking —
   * which means it also ran straight across the top of the sunken pond
   * basin. That was invisible while the water was opaque, and became the
   * whole problem the moment the water was made see-through: looking
   * into the pond showed this flat green circle rather than the bed and
   * the koi below it. The pond reading as "green" was never the water's
   * colour; it was the lawn, seen through it.
   *
   * A ShapeGeometry with a hole rather than moving or shrinking the
   * ground, so the lawn still meets the decking everywhere else exactly
   * as before.
   */
  const holes = useSyncExternalStore(onGroundHoles, getGroundHolesVersion, getGroundHolesVersion);
  const groundGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    // The grass stops where the sand starts (Beach.tsx): the disc's edge
    // follows the shore on its east side instead of the circle.
    const SEGMENTS = 160;
    for (let i = 0; i <= SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2;
      const x = Math.cos(a) * GROUND_RADIUS;
      const y = Math.sin(a) * GROUND_RADIUS;
      const point: [number, number] = [Math.min(x, coastX(-y)), y];
      if (i === 0) shape.moveTo(...point);
      else shape.lineTo(...point);
    }
    const hole = new THREE.Path();
    // The mesh is rotated -90 degrees about X, which maps shape (x, y)
    // onto world (x, 0, -y) — hence the negated pond Z. Slightly wider
    // than the water so the cut edge hides under the basin rim.
    hole.absarc(POND_CENTER[0], -POND_CENTER[1], POND_WATER_RADIUS + 0.1, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    // And the sunken meadow, which has its own ground (meadowGeometry
    // below), its edges meeting this one's level all the way round.
    const field = new THREE.Path();
    field.moveTo(FIELD.minX, -FIELD.minZ);
    field.lineTo(FIELD.minX, -FIELD.maxZ);
    field.lineTo(FIELD.maxX, -FIELD.maxZ);
    field.lineTo(FIELD.maxX, -FIELD.minZ);
    field.closePath();
    shape.holes.push(field);
    // And wherever a world opens the ground (a stair down to a basement).
    for (const r of getGroundHoles()) {
      const cut = new THREE.Path();
      cut.moveTo(r.minX, -r.minZ);
      cut.lineTo(r.minX, -r.maxZ);
      cut.lineTo(r.maxX, -r.maxZ);
      cut.lineTo(r.maxX, -r.minZ);
      cut.closePath();
      shape.holes.push(cut);
    }
    const geometry = new THREE.ShapeGeometry(shape, 64);
    // ShapeGeometry uses raw shape coordinates as UVs; at this radius
    // that would repeat the grass texture hundreds of times. Rewrite
    // them to CircleGeometry's 0..1 convention so the texture looks the
    // same as it did before the hole existed.
    const position = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, position.getX(i) / (GROUND_RADIUS * 2) + 0.5, position.getY(i) / (GROUND_RADIUS * 2) + 0.5);
    }
    uv.needsUpdate = true;
    return geometry;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holes]);
  useEffect(() => () => groundGeometry.dispose(), [groundGeometry]);
  // The meadow's ground, textured to run on from the disc's: the disc's
  // UVs are its shape coordinates (x, -z) scaled into 0..1.
  const meadowGeometry = useMemo(
    () => buildMeadowGeometry((x, z) => [x / (GROUND_RADIUS * 2) + 0.5, -z / (GROUND_RADIUS * 2) + 0.5]),
    []
  );
  useEffect(() => () => meadowGeometry.dispose(), [meadowGeometry]);
  useEffect(() => () => ground?.dispose(), [ground]);
  useEffect(() => () => snow?.dispose(), [snow]);

  const clearings = useSyncExternalStore(onTreeClearings, getTreeClearingsVersion, getTreeClearingsVersion);
  // One instanced draw call for every tree, and another for the hills.
  const { trees, treeColors, hills, treeCount, hillCount, trunks } = useMemo(() => {
    const random = mulberry32(1337);
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();

    const trees: number[] = [];
    const treeColors: number[] = [];
    // The trunks of those near enough to walk to, so you go round them.
    const trunks: Obstacle[] = [];
    const tint = new THREE.Color();
    for (let i = 0; i < TREE_COUNT; i++) {
      // Squared interpolation biases trees outward, so the ground nearest
      // the building stays open instead of crowding the windows.
      const t = random() ** 0.6;
      const radius = THREE.MathUtils.lerp(TREE_INNER, TREE_OUTER, t);
      const angle = random() * Math.PI * 2;
      const height = THREE.MathUtils.lerp(4.5, 9, random());
      // The cone's origin is its middle, so lift it half its height and
      // then sink it slightly, or every tree is buried to the waist.
      position.set(Math.cos(angle) * radius, height / 2 - 0.4, Math.sin(angle) * radius);
      // None on the meadow you can walk out onto (or so close that a
      // branch would hang over its edge): the trees beyond it mark where
      // it ends instead.
      // Nor on the beach or in the sea, nor right at the top of the sand.
      if (
        (position.x > FIELD.minX - FIELD_TREE_MARGIN &&
          position.x < FIELD.maxX + FIELD_TREE_MARGIN &&
          position.z > FIELD.minZ - FIELD_TREE_MARGIN &&
          position.z < FIELD.maxZ + FIELD_TREE_MARGIN) ||
        position.x > coastX(position.z) - 5 ||
        // nor on Mt. Makiling, which has its own forest (Mountain.tsx).
        onMountain(position.x, position.z, 4) ||
        // nor on the way from the meadow down to the beach,
        (position.x > FIELD.maxX - 2 && position.z > FIELD.minZ && position.z < FIELD.maxZ) ||
        // nor anywhere the world keeps clear (a road, a railway).
        inTreeClearing(position.x, position.z, 2)
      ) {
        // Draw the rest of this tree's randoms anyway, so every other tree
        // stays exactly where it was.
        for (let skip = 0; skip < 5; skip++) random();
        continue;
      }
      quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * Math.PI);
      scale.set(0.7 + random() * 0.5, height / 6, 0.7 + random() * 0.5);
      matrix.compose(position, quaternion, scale);
      trees.push(...matrix.elements);
      if (radius < 80) trunks.push({ x: position.x, z: position.z, halfX: 0.35, halfZ: 0.35, rotationY: 0 });
      // Nearer trees keep their colour; distant ones wash toward the haze.
      tint.setHSL(0.25 - random() * 0.05, 0.3, THREE.MathUtils.lerp(0.22, 0.4, t * random()));
      treeColors.push(tint.r, tint.g, tint.b);
    }

    const hills: number[] = [];
    for (let i = 0; i < HILL_COUNT; i++) {
      const angle = (i / HILL_COUNT) * Math.PI * 2 + random() * 0.4;
      const radius = 150 + random() * 30;
      position.set(Math.cos(angle) * radius, -4, Math.sin(angle) * radius);
      quaternion.identity();
      const spread = 55 + random() * 70;
      scale.set(spread, 16 + random() * 16, spread);
      // Over the sea, a hill would be an island in the way of the horizon.
      if (position.x > coastX(position.z) - spread * 0.6) continue;
      // Nor in front of the mountain, or through it.
      if (onMountain(position.x, position.z, spread * 0.6)) continue;
      matrix.compose(position, quaternion, scale);
      hills.push(...matrix.elements);
    }

    return { trees, treeColors, hills, treeCount: trees.length / 16, hillCount: hills.length / 16, trunks };
    // Rebuilt when a world clears ground of trees.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearings]);
  useEffect(() => {
    setTreeObstacles(trunks);
    return () => setTreeObstacles([]);
  }, [trunks]);

  const applyInstances = (mesh: THREE.InstancedMesh | null, elements: number[], colors?: number[]) => {
    if (!mesh) return;
    // A world clearing ground for its road (setTreeClearings) changes how
    // many trees there are; React can hand this the mesh made for the old
    // count, so size its buffer to these trees rather than overflow it.
    if (mesh.instanceMatrix.array.length !== elements.length) {
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(16, elements.length)), 16);
      mesh.count = elements.length / 16;
    }
    mesh.instanceMatrix.set(elements);
    mesh.instanceMatrix.needsUpdate = true;
    if (colors) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(colors), 3);
      mesh.instanceColor.needsUpdate = true;
      // The shader only compiles the per-instance colour path if the
      // attribute is there when it builds, and it may already have built.
      (mesh.material as THREE.Material).needsUpdate = true;
    }
    // Instanced meshes compute their bounds from instance 0 only, which
    // would frustum-cull the whole treeline the moment you look away from
    // the first tree.
    mesh.frustumCulled = false;
  };

  return (
    <group userData={{ navIgnore: true }}>
      {/* Ground. Unlit on purpose: it sits far outside the shadow camera,
          so lighting it would only ever come out flat anyway, and this way
          it costs nothing. */}
      <mesh
        ref={groundMesh}
        geometry={groundGeometry}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.06, 0]}
        userData={{ navIgnore: true }}
      >
        <meshBasicMaterial ref={groundMaterial} map={ground ?? undefined} color={ground ? "#ffffff" : "#8d9a5c"} fog />
      </mesh>
      <mesh ref={meadowMesh} geometry={meadowGeometry} userData={{ navIgnore: true }}>
        <meshBasicMaterial ref={meadowMaterial} map={ground ?? undefined} color={ground ? "#ffffff" : "#8d9a5c"} fog />
      </mesh>

      {/* Distant hills, sunk into the ground so only their tops show. */}
      <instancedMesh
        ref={(mesh) => applyInstances(mesh, hills)}
        args={[undefined, undefined, Math.max(1, hillCount)]}
        userData={{ navIgnore: true }}
      >
        <coneGeometry args={[1, 1, 7, 1]} />
        <meshBasicMaterial ref={hillMaterial} color="#6c6b58" fog />
      </instancedMesh>

      {/* Treeline. Six-sided cones: from inside a building, that is a tree. */}
      <instancedMesh
        ref={(mesh) => {
          treeMesh.current = mesh;
          shownBlend.current = "";
          applyInstances(mesh, trees, treeColors);
        }}
        args={[undefined, undefined, treeCount]}
        userData={{ navIgnore: true }}
      >
        <primitive object={treeGeometry} attach="geometry" />
        <meshLambertMaterial ref={(m) => swaying(m)} color={tropical ? "#7f9a5a" : TREE_MATERIAL} vertexColors fog />
      </instancedMesh>
      <Grass handle={grass} lawn={() => [groundMesh.current, meadowMesh.current].filter((m): m is THREE.Mesh => !!m)} />
    </group>
  );
}
