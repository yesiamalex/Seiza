/**
 * Life on the seabed past the reef, for divers (seabed.ts says where):
 *
 * - **Coral heads** (bommies): massive boulder corals, table corals on their
 *   stalks, staghorn thickets, barrel sponges, sea fans, soft corals; sea
 *   urchins, blue starfish and sea cucumbers on the sand round them.
 * - **Sea grass** meadows, sargassum and anemones, swaying in the surge.
 * - **Giant clams** (taklobo), their mantles bright blue and green, that
 *   close as you come near and open again when you've gone.
 * - **Fish**: reef fish round every coral head, clownfish in the anemones,
 *   and a ball of sardines off the wreck that scatters from divers.
 * - **A green turtle** (pawikan) on its round, **a spotted eagle ray**
 *   (pagi) beating its wings, and, slow along the outer edge, **a whale
 *   shark** (butanding), its back spotted white.
 *
 * Drawn only while you're under (Underwater.tsx's test), except the sea
 * grass, which shows through the shallows. All of it lit by the caustics.
 * About a dozen draw calls in all: every fish is one instanced mesh, every
 * coral one merged mesh, everything that sways one more.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Builder, noRaycast, paint, type Vec3 } from "../kit";
import { SHORE } from "../layout";
import { trophyEvent } from "../../trophies/trophies";
import { viewerPosition } from "../../xr/viewer";
import { eachDiver } from "../../avatar/SwimLayer";
import { withCaustics } from "./caustics";
import { eyeUnderSea } from "./dive";
import { ANEMONES, BAIT, bedAt, BOMMIES, CLAMS, MEADOWS, RAY, SHARK, TURTLE, VENTS, WRECK, type Spot } from "./seabed";

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const sway = { value: 0 };

// --- the corals --------------------------------------------------------------------

const CORAL = ["#d9775c", "#e89ab8", "#b86aa8", "#e8c45a", "#6fbfae", "#d65e5e", "#a8c868", "#8a9ad8"];

function buildCorals(): THREE.BufferGeometry {
  const b = new Builder();
  const r = seeded(4711);
  const pick = <T,>(list: T[]) => list[Math.floor(r() * list.length)];
  const lumpy = (radius: number, at: Vec3, squash: number, color: string, wob = 0.12) => {
    const g = new THREE.IcosahedronGeometry(radius, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const k = 1 + wob * Math.sin(x * 9 + z * 5) * Math.sin(y * 7 + x * 3);
      p.setXYZ(i, x * k, Math.max(y * squash * k, -radius * 0.2), z * k);
    }
    g.computeVertexNormals();
    b.raw(g.translate(at[0], at[1], at[2]), color);
  };
  for (const head of BOMMIES) {
    const [hx, hz] = head.at;
    const hy = bedAt(hx, hz);
    // The head itself: a heap of boulder coral, the others growing on it.
    for (let k = 0; k < 5; k++) {
      const a = r() * Math.PI * 2;
      const d = r() * head.r * 0.45;
      const s = head.r * (0.28 + r() * 0.22);
      lumpy(s, [hx + Math.cos(a) * d, hy + s * 0.25, hz + Math.sin(a) * d], 0.75, pick(["#a8936a", "#9a8a72", "#b8a27a", "#8f9a74"]));
    }
    for (let k = 0; k < 22; k++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * head.r;
      const x = hx + Math.cos(a) * d;
      const z = hz + Math.sin(a) * d;
      // On the heap toward its middle, on the sand toward its rim.
      const y = bedAt(x, z) + Math.max(0, (1 - d / head.r) * head.r * 0.42);
      const c = pick(CORAL);
      const kind = r();
      if (kind < 0.18) {
        // A table coral: a flat plate on a short stalk.
        const w = 0.35 + r() * 0.45;
        b.cylinder(0.05, 0.08, 0.25, [x, y + 0.12, z], c, undefined, 6);
        const plate = new THREE.CylinderGeometry(w, w * 0.92, 0.05, 14, 1);
        const pp = plate.attributes.position;
        for (let i = 0; i < pp.count; i++) pp.setY(i, pp.getY(i) + 0.04 * Math.sin(pp.getX(i) * 6) * Math.sin(pp.getZ(i) * 5));
        plate.computeVertexNormals();
        b.raw(plate.rotateX((r() - 0.5) * 0.25).translate(x, y + 0.26, z), c);
      } else if (kind < 0.36) {
        // Staghorn: branching arms, and arms off those.
        for (let n = 0; n < 5; n++) {
          const t = r() * Math.PI * 2;
          const lean = 0.2 + r() * 0.5;
          const len = 0.3 + r() * 0.3;
          const mid: Vec3 = [x + Math.cos(t) * Math.sin(lean) * len, y + Math.cos(lean) * len, z + Math.sin(t) * Math.sin(lean) * len];
          b.bar([x, y, z], mid, 0.03, c, 5);
          const t2 = t + (r() - 0.5) * 1.2;
          const tip: Vec3 = [mid[0] + Math.cos(t2) * 0.15, mid[1] + 0.2, mid[2] + Math.sin(t2) * 0.15];
          b.bar(mid, tip, 0.022, c, 5);
        }
      } else if (kind < 0.5) {
        // A barrel sponge: a wide open vase.
        const h = 0.4 + r() * 0.5;
        const g = new THREE.CylinderGeometry(0.28 + r() * 0.15, 0.18, h, 12, 3, true);
        const gp = g.attributes.position;
        for (let i = 0; i < gp.count; i++) {
          const ang = Math.atan2(gp.getZ(i), gp.getX(i));
          const k = 1 + 0.06 * Math.sin(ang * 12);
          gp.setX(i, gp.getX(i) * k);
          gp.setZ(i, gp.getZ(i) * k);
        }
        g.computeVertexNormals();
        b.raw(g.translate(x, y + h / 2, z), pick(["#8a5a4a", "#9a6a5a", "#7a4a5a"]));
      } else if (kind < 0.64) {
        // A sea fan: lace standing across the current.
        const fan = new THREE.CircleGeometry(0.45 + r() * 0.35, 12, 0, Math.PI);
        b.raw(fan.rotateY(r() * Math.PI).translate(x, y, z), pick(["#c85a8a", "#e8a03a", "#b8484a"]));
      } else if (kind < 0.8) {
        // Brain coral.
        lumpy(0.2 + r() * 0.2, [x, y, z], 0.6, c, 0.08);
      } else {
        // Finger coral: a cluster of upright stubs.
        for (let n = 0; n < 6; n++) {
          const ox = (r() - 0.5) * 0.3;
          const oz = (r() - 0.5) * 0.3;
          b.cylinder(0.025, 0.035, 0.18 + r() * 0.2, [x + ox, y + 0.1, z + oz], c, undefined, 5);
        }
      }
    }
    // On the sand round it: urchins, a blue starfish or two, sea cucumbers.
    for (let k = 0; k < 9; k++) {
      const a = r() * Math.PI * 2;
      const d = head.r * (0.9 + r() * 0.8);
      const x = hx + Math.cos(a) * d;
      const z = hz + Math.sin(a) * d;
      const y = bedAt(x, z);
      const what = r();
      if (what < 0.45) {
        // An urchin: a black ball of spines.
        b.raw(new THREE.SphereGeometry(0.07, 6, 4).translate(x, y + 0.06, z), "#1a1418");
        for (let n = 0; n < 10; n++) {
          const u = r() * Math.PI * 2;
          const v = r() * 1.2;
          b.bar([x, y + 0.06, z], [x + Math.cos(u) * Math.sin(v) * 0.22, y + 0.06 + Math.cos(v) * 0.22, z + Math.sin(u) * Math.sin(v) * 0.22], 0.005, "#120e12", 3);
        }
      } else if (what < 0.75) {
        // A blue starfish (Linckia): five long arms.
        const turn = r() * Math.PI;
        for (let n = 0; n < 5; n++) {
          const u = turn + (n * Math.PI * 2) / 5;
          b.bar([x, y + 0.015, z], [x + Math.cos(u) * 0.16, y + 0.012, z + Math.sin(u) * 0.16], 0.018, "#2f6ad8", 5);
        }
      } else {
        // A sea cucumber, lying on the sand.
        const u = r() * Math.PI;
        b.raw(new THREE.CapsuleGeometry(0.045, 0.22, 3, 6).rotateZ(Math.PI / 2).rotateY(u).translate(x, y + 0.04, z), "#3a2a20");
      }
    }
  }
  // The giant clams' lower shells (their upper shells and mantles move: see Clams).
  for (const c of CLAMS) {
    const [x, z] = c.at;
    b.raw(clamShell(c.size).rotateY(c.turn).translate(x, bedAt(x, z), z), "#d8d0b8");
  }
  // Dark rocks round the vents.
  for (const [vx, vz] of VENTS)
    for (let k = 0; k < 3; k++) {
      const a = r() * Math.PI * 2;
      const s = 0.18 + r() * 0.2;
      const x = vx + Math.cos(a) * 0.35;
      const z = vz + Math.sin(a) * 0.35;
      lumpy(s, [x, bedAt(x, z) + s * 0.2, z], 0.7, "#3a3836", 0.2);
    }
  return b.build();
}

/** A giant clam's shell: a deep fluted half-bowl, hinge at the back, its
 *  opening along x; for the lower half, as it lies. */
function clamShell(size: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.42 * size, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    // The flutes: big wavy ribs running out from the hinge.
    const rib = 1 + 0.12 * Math.sin(Math.atan2(z, x) * 5) * Math.min(1, Math.hypot(x, z) / (0.3 * size));
    p.setXYZ(i, x * rib, p.getY(i) * 0.55 * rib, z * 0.62 * rib);
  }
  g.computeVertexNormals();
  return g.translate(0, 0.2 * size, 0);
}

// --- what sways ----------------------------------------------------------------------

function buildSwaying(): THREE.BufferGeometry {
  const b = new Builder();
  const r = seeded(97);
  // Sea grass: clumps of long thin blades.
  for (const m of MEADOWS)
    for (let k = 0; k < 70; k++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * m.r;
      const x = m.at[0] + Math.cos(a) * d;
      const z = m.at[1] + Math.sin(a) * d;
      const y = bedAt(x, z);
      const green = r() < 0.5 ? "#4f8a4a" : "#6a9a48";
      for (let n = 0; n < 4; n++) {
        const ox = x + (r() - 0.5) * 0.12;
        const oz = z + (r() - 0.5) * 0.12;
        b.bar([ox, y, oz], [ox + (r() - 0.5) * 0.18, y + 0.3 + r() * 0.35, oz + (r() - 0.5) * 0.18], 0.008, green, 3);
      }
    }
  // Sargassum: brown bushes on the coral heads' rims.
  for (const head of BOMMIES)
    for (let k = 0; k < 4; k++) {
      const a = r() * Math.PI * 2;
      const x = head.at[0] + Math.cos(a) * head.r * 0.9;
      const z = head.at[1] + Math.sin(a) * head.r * 0.9;
      const y = bedAt(x, z);
      for (let n = 0; n < 8; n++) b.bar([x, y, z], [x + (r() - 0.5) * 0.5, y + 0.35 + r() * 0.4, z + (r() - 0.5) * 0.5], 0.012, r() < 0.5 ? "#8a6a2a" : "#a07a34", 3);
    }
  // Anemones: a ring of fat tentacles round a mouth.
  for (const [x, z] of ANEMONES) {
    const y = bedAt(x, z) + 0.05;
    b.raw(new THREE.CylinderGeometry(0.16, 0.2, 0.12, 10).translate(x, y, z), "#d86a5a");
    for (let n = 0; n < 34; n++) {
      const a = r() * Math.PI * 2;
      const d = r() * 0.17;
      const bx = x + Math.cos(a) * d;
      const bz = z + Math.sin(a) * d;
      b.bar([bx, y + 0.05, bz], [bx + Math.cos(a) * 0.12, y + 0.22 + r() * 0.08, bz + Math.sin(a) * 0.12], 0.016, r() < 0.7 ? "#e8d8a0" : "#c8e0b0", 4);
    }
  }
  // Soft corals: feathery fronds on the coral heads.
  for (const head of BOMMIES)
    for (let k = 0; k < 5; k++) {
      const a = r() * Math.PI * 2;
      const d = r() * head.r * 0.5;
      const x = head.at[0] + Math.cos(a) * d;
      const z = head.at[1] + Math.sin(a) * d;
      const y = bedAt(x, z) + (1 - d / head.r) * head.r * 0.42;
      const c = r() < 0.5 ? "#e87ab0" : "#f0a860";
      for (let n = 0; n < 6; n++) b.bar([x, y, z], [x + (r() - 0.5) * 0.3, y + 0.25 + r() * 0.2, z + (r() - 0.5) * 0.3], 0.02, c, 4);
    }
  return b.build();
}

/** Lambert, swaying with the surge: each vertex by how far up its blade it
 *  is (the bars' own v, 0 at the root and 1 at the tip). */
function swayMaterial(): THREE.MeshLambertMaterial {
  const m = paint({ side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSway = sway;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uSway;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      {
        float lift = uv.y * uv.y;
        float ph = position.x * 0.7 + position.z * 0.9;
        transformed.x += (sin(uSway * 1.1 + ph) * 0.09 + sin(uSway * 2.3 + ph * 1.7) * 0.025) * lift;
        transformed.z += cos(uSway * 0.9 + ph * 1.2) * 0.06 * lift;
      }`
    );
  };
  return withCaustics(m);
}

// --- fish -----------------------------------------------------------------------------

/** A fish a metre long, nose at -z, tail at +z, darker on its back. The
 *  instance's colour tints it; `bands` paints a clownfish's white bars. */
function fishGeometry(bands = false): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(1, 10, 7).scale(0.15, 0.27, 0.42).translate(0, 0, -0.06);
  const tail = new THREE.BufferGeometry();
  tail.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.3, 0, 0.2, 0.58, 0, -0.2, 0.58, 0, 0, 0.3, 0, -0.2, 0.58, 0, 0.2, 0.58], 3));
  tail.setAttribute("normal", new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0], 3));
  const fin = new THREE.BufferGeometry();
  fin.setAttribute("position", new THREE.Float32BufferAttribute([0, 0.22, -0.2, 0, 0.36, 0.05, 0, 0.2, 0.18, 0, 0.22, -0.2, 0, 0.2, 0.18, 0, 0.36, 0.05], 3));
  fin.setAttribute("normal", new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0], 3));
  const parts = [body.toNonIndexed(), tail, fin];
  for (const p of parts) p.deleteAttribute("uv");
  const g = new THREE.BufferGeometry();
  const merged = parts.reduce<number[]>((all, p) => all.concat(Array.from(p.attributes.position.array)), []);
  const normals = parts.reduce<number[]>((all, p) => all.concat(Array.from(p.attributes.normal.array)), []);
  g.setAttribute("position", new THREE.Float32BufferAttribute(merged, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  const colors: number[] = [];
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let shade = y > 0.05 ? 0.72 : y < -0.1 ? 1.15 : 1;
    if (bands && (Math.abs(z + 0.22) < 0.06 || Math.abs(z - 0.08) < 0.05)) shade = 3.2;
    colors.push(shade, shade, shade);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  parts.forEach((p) => p.dispose());
  body.dispose();
  return g;
}

/** Lambert for fish: the tail beats (more toward the tail), each fish its own beat. */
function fishMaterial(beat = 14): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSway = sway;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uSway;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      {
        float seed = float(gl_InstanceID) * 1.618;
        float back = clamp(position.z + 0.15, 0.0, 1.0);
        transformed.x += sin(uSway * ${beat.toFixed(1)} + seed * 6.28 - position.z * 5.0) * 0.12 * back * back;
      }`
    );
  };
  m.customProgramCacheKey = () => `seiza-fish-${beat}`;
  return withCaustics(m);
}

/** The fish round the coral heads, and the sardines; and their colours. */
const REEF_FISH = ["#ffd23a", "#38c6ff", "#ff8a3a", "#f2efe6", "#7cf0b0", "#ff6ab0", "#a0e040", "#5a7aff"];
const AROUND = 10;

// --- the big ones ----------------------------------------------------------------------

/** A green turtle: shell, head and four flippers (the flippers apart, to beat). */
function turtleParts() {
  const body = new Builder();
  const shell = new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.85, 0.42, 1.15);
  // Scutes: the shell's plates, lighter and darker in a pattern.
  const sp = shell.attributes.position;
  const scuteColor = new Float32Array(sp.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < sp.count; i++) {
    const k = Math.sin(sp.getX(i) * 9) * Math.sin(sp.getZ(i) * 7);
    c.set("#5a4a2a").lerp(new THREE.Color("#8a7038"), 0.5 + 0.5 * k);
    c.toArray(scuteColor, i * 3);
  }
  body.raw(shell, "#ffffff");
  const shellGeometry = body.build();
  // (Builder painted it white; the scutes' colours go back on.)
  shellGeometry.setAttribute("color", new THREE.BufferAttribute(scuteColor.slice(0, shellGeometry.attributes.position.count * 3), 3));
  const rest = new Builder();
  rest.raw(new THREE.SphereGeometry(0.5, 14, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.82, 0.16, 1.1), "#d8c890");
  rest.raw(new THREE.SphereGeometry(0.13, 10, 8).scale(1, 0.85, 1.25).translate(0, 0.02, -0.68), "#6a6a4a");
  rest.raw(new THREE.SphereGeometry(0.018, 6, 4).translate(0.075, 0.06, -0.74), "#101010");
  rest.raw(new THREE.SphereGeometry(0.018, 6, 4).translate(-0.075, 0.06, -0.74), "#101010");
  const flipper = new THREE.SphereGeometry(0.5, 10, 4).scale(0.62, 0.05, 0.16).translate(0.3, 0, 0.05);
  const rear = new THREE.SphereGeometry(0.5, 8, 4).scale(0.26, 0.04, 0.12).translate(0.12, 0, 0);
  return { shell: shellGeometry, rest: rest.build(), flipper: paintWhole(flipper, "#6a6a4a"), rear: paintWhole(rear, "#6a6a4a") };
}

function paintWhole(g: THREE.BufferGeometry, color: string) {
  const b = new Builder();
  b.raw(g, color);
  return b.build();
}

/** A spotted eagle ray, wings out along x: a diamond, thick in the middle,
 *  dark with white spots above (pale below: see rayMaterial), a long tail. */
function rayGeometry(): THREE.BufferGeometry {
  const S = 18;
  const T = 9;
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  const dark = new THREE.Color("#1e2838");
  const spot = new THREE.Color("#e8eef2");
  const c = new THREE.Color();
  for (let j = 0; j <= T; j++) {
    const t = (j / T) * 2 - 1;
    for (let i = 0; i <= S; i++) {
      const s = (i / S) * 2 - 1;
      // Broadest a little forward of the middle, swept back to the tips.
      const width = 0.95 * Math.pow(1 - Math.abs(t + 0.15) / 1.15, 0.7);
      const x = s * width;
      const z = t * 0.55 + Math.abs(s) * Math.abs(s) * 0.25;
      const y = 0.08 * (1 - s * s) * (1 - t * t);
      pos.push(x, y, z);
      const spotted = Math.sin(x * 28) * Math.sin(z * 31) > 0.82;
      c.copy(spotted ? spot : dark);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < T; j++)
    for (let i = 0; i < S; i++) {
      const a = j * (S + 1) + i;
      index.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const tail = new Builder();
  tail.raw(g, "#ffffff");
  // (The body keeps its own spots: Builder painted it white.)
  const built = tail.build();
  built.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  const rest = new Builder();
  rest.bar([0, 0.02, 0.45], [0, 0.0, 1.9], 0.012, "#1e2838", 4);
  rest.raw(new THREE.SphereGeometry(0.1, 8, 6).scale(1, 0.6, 1.4).translate(0, 0.03, -0.6), "#1e2838");
  const merged = new THREE.BufferGeometry();
  const restGeometry = rest.build();
  const toArrays = (geom: THREE.BufferGeometry) => {
    const n = geom.index ? geom.toNonIndexed() : geom;
    return { p: Array.from(n.attributes.position.array), n: Array.from(n.attributes.normal.array), c: Array.from(n.attributes.color.array) };
  };
  const a1 = toArrays(built);
  const a2 = toArrays(restGeometry);
  merged.setAttribute("position", new THREE.Float32BufferAttribute([...a1.p, ...a2.p], 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute([...a1.n, ...a2.n], 3));
  merged.setAttribute("color", new THREE.Float32BufferAttribute([...a1.c, ...a2.c], 3));
  built.dispose();
  restGeometry.dispose();
  g.dispose();
  return merged;
}

/** The ray's wings beat in a wave from the body out to the tips; its belly is pale. */
function rayMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSway = sway;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uSway;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      {
        float span = abs(position.x);
        transformed.y += sin(uSway * 1.9 - span * 2.2) * 0.32 * pow(span, 1.5);
        transformed.y += sin(uSway * 1.9 - position.z * 1.5) * 0.04 * step(0.4, position.z) * (position.z - 0.4);
      }`
    );
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.86, 0.88, 0.9);");
  };
  m.customProgramCacheKey = () => "seiza-ray";
  return withCaustics(m);
}

/** A whale shark's body, nose at -z, 4.6 m: broad flat head, the body
 *  thickest behind it, tapering to the tail; on its own map, its spots. */
function sharkBody(): THREE.BufferGeometry {
  const RINGS = 40;
  const AROUND_N = 20;
  const LENGTH = 4.6;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= RINGS; i++) {
    const f = i / RINGS;
    const z = -LENGTH / 2 + f * LENGTH;
    // The profile: a blunt wide mouth, fullest a third back, thin at the tail.
    const r = 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + f * 0.95)), 0.75) * (1 - 0.55 * f);
    const wide = 1.3 - 0.35 * f;
    const tall = 0.8 + 0.15 * f;
    for (let j = 0; j <= AROUND_N; j++) {
      const a = (j / AROUND_N) * Math.PI * 2;
      // The ridges along its back: a little peak at the top and the shoulders.
      const ridge = 1 + 0.05 * Math.max(0, Math.cos(a * 3)) * Math.min(1, f * 3);
      pos.push(Math.cos(a) * r * wide * ridge, Math.sin(a) * r * tall * ridge, z);
      uv.push(j / AROUND_N, f);
    }
  }
  for (let i = 0; i < RINGS; i++)
    for (let j = 0; j < AROUND_N; j++) {
      const a = i * (AROUND_N + 1) + j;
      index.push(a, a + 1, a + AROUND_N + 1, a + 1, a + AROUND_N + 2, a + AROUND_N + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Its fins: two dorsal, two pectoral, and the tall crescent of its tail. */
function sharkFins(): THREE.BufferGeometry {
  const b = new Builder();
  const tri = (a: Vec3, c: Vec3, d: Vec3, color: string) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...c, ...d], 3));
    g.computeVertexNormals();
    b.raw(g, color);
  };
  const fin = "#33414f";
  tri([0, 0.32, -0.3], [0, 0.85, 0.15], [0, 0.3, 0.55], fin);
  tri([0, 0.2, 1.1], [0, 0.45, 1.35], [0, 0.18, 1.5], fin);
  tri([0.45, -0.12, -0.55], [1.25, -0.35, 0.05], [0.4, -0.1, 0.15], fin);
  tri([-0.45, -0.12, -0.55], [-1.25, -0.35, 0.05], [-0.4, -0.1, 0.15], fin);
  // The tail: the upper lobe long, the lower shorter, both swept back.
  tri([0, 0.05, 2.1], [0, 1.25, 2.85], [0, 0.1, 2.5], fin);
  tri([0, -0.05, 2.1], [0, -0.75, 2.65], [0, -0.05, 2.5], fin);
  // The mouth: a dark line across the front.
  b.box([0.95, 0.03, 0.05], [0, -0.06, -2.3], "#141a20");
  b.raw(new THREE.SphereGeometry(0.03, 6, 4).translate(0.55, 0.05, -2.0), "#0a0a0a");
  b.raw(new THREE.SphereGeometry(0.03, 6, 4).translate(-0.55, 0.05, -2.0), "#0a0a0a");
  return b.build();
}

/** The whale shark's coat: blue-grey above with white spots in rows and
 *  pale lines between, white below. */
function sharkCoat(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const w = 256;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // u runs round the body (0 at its right side, a quarter up on top), v nose to tail.
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "#5a6a78");
  g.addColorStop(0.25, "#3a4856");
  g.addColorStop(0.5, "#5a6a78");
  g.addColorStop(0.62, "#d8dde0");
  g.addColorStop(0.88, "#d8dde0");
  g.addColorStop(1, "#5a6a78");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const random = seeded(5);
  ctx.fillStyle = "rgba(235,240,240,0.9)";
  for (let row = 0; row < 70; row++) {
    const v = (row / 70) * h;
    for (let k = 0; k < 14; k++) {
      const u = ((k + (row % 2) * 0.5) / 14) * w * 0.56 - w * 0.03;
      if (u < 0) continue;
      ctx.beginPath();
      ctx.arc(u + (random() - 0.5) * 3, v + (random() - 0.5) * 3, 1.6 + random() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.strokeStyle = "rgba(220,228,232,0.35)";
  ctx.lineWidth = 1.2;
  for (let k = 0; k < 9; k++) {
    const u = (k / 9) * w * 0.56;
    ctx.beginPath();
    ctx.moveTo(u, h * 0.12);
    ctx.lineTo(u, h * 0.9);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The whale shark bends from a third of the way back, more toward its tail. */
function sharkBend(m: THREE.MeshLambertMaterial, key: string) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSway = sway;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uSway;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      {
        float back = max(0.0, position.z + 0.8) / 3.6;
        transformed.x += sin(uSway * 1.15 - position.z * 1.1) * 0.28 * back * back;
      }`
    );
  };
  m.customProgramCacheKey = () => `seiza-shark-${key}`;
  return withCaustics(m);
}

// --- the scene ------------------------------------------------------------------------

/** Where an animal on a loop is at `seconds`: its place, the way it faces. */
function onLoop(loop: { at: Spot; rx: number; rz: number; seconds: number }, seconds: number, out: { x: number; z: number; yaw: number; a: number }) {
  const a = (seconds / loop.seconds) * Math.PI * 2;
  out.a = a;
  out.x = loop.at[0] + Math.sin(a) * loop.rx;
  out.z = loop.at[1] + Math.cos(a) * loop.rz;
  const dx = Math.cos(a) * loop.rx;
  const dz = -Math.sin(a) * loop.rz;
  out.yaw = Math.atan2(-dx, -dz);
  return out;
}

const scratchEye = new THREE.Vector3();
const near: THREE.Vector3[] = [];
/** How far behind a clam's middle its hinge is (its rim's back edge). */
const CLAM_HINGE = 0.26;
const X_AXIS = new THREE.Vector3(1, 0, 0);
const hingeQ = new THREE.Quaternion();

export function SeaLife() {
  const parts = useMemo(() => {
    const coralMaterial = withCaustics(paint({ side: THREE.DoubleSide }));
    const swayMat = swayMaterial();
    // Fish: the reef's round the heads, and the sardines; and clownfish, banded.
    const total = BOMMIES.length * AROUND + BAIT.count;
    const fish = new THREE.InstancedMesh(fishGeometry(), fishMaterial(), total);
    const r = seeded(31);
    const color = new THREE.Color();
    for (let i = 0; i < total; i++) {
      if (i < BOMMIES.length * AROUND) color.set(REEF_FISH[Math.floor(r() * REEF_FISH.length)]);
      else color.set("#a8c0d0").offsetHSL(0, 0, (r() - 0.5) * 0.08);
      fish.setColorAt(i, color);
    }
    const clown = new THREE.InstancedMesh(fishGeometry(true), fishMaterial(18), ANEMONES.length * 2);
    for (let i = 0; i < clown.count; i++) clown.setColorAt(i, color.set("#ff7a1a"));
    // Clams: the upper shells and the mantles between, which open and close.
    // The lid: the bowl turned over, its hinge (the back of its rim) at its origin.
    const clamTop = new THREE.InstancedMesh(paintWhole(clamShell(1).scale(1, -1, 1).translate(0, 0.2, CLAM_HINGE), "#e0d8c0"), withCaustics(paint({ side: THREE.DoubleSide })), CLAMS.length);
    const mantleGeometry = new THREE.SphereGeometry(0.36, 16, 6).scale(1, 0.18, 0.5);
    const mantlePaint = mantleGeometry.attributes.position;
    const mc: number[] = [];
    const blue = new THREE.Color("#2a8ad8");
    const green = new THREE.Color("#3ac89a");
    for (let i = 0; i < mantlePaint.count; i++) {
      const k = 0.5 + 0.5 * Math.sin(mantlePaint.getX(i) * 30) * Math.sin(mantlePaint.getZ(i) * 24);
      color.copy(blue).lerp(green, k);
      mc.push(color.r, color.g, color.b);
    }
    mantleGeometry.setAttribute("color", new THREE.Float32BufferAttribute(mc, 3));
    const mantle = new THREE.InstancedMesh(mantleGeometry, withCaustics(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color("#0a2a3a") })), CLAMS.length);
    for (const m of [fish, clown, clamTop, mantle]) {
      m.frustumCulled = false;
      m.raycast = noRaycast;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    const turtle = turtleParts();
    const turtleMaterial = withCaustics(paint());
    const ray = rayGeometry();
    const rayMat = rayMaterial();
    const shark = { body: sharkBody(), fins: sharkFins(), coat: sharkCoat() };
    const sharkSkin = sharkBend(new THREE.MeshLambertMaterial({ map: shark.coat, color: shark.coat ? "#ffffff" : "#4a5a68" }), "skin");
    const sharkFin = sharkBend(paint({ side: THREE.DoubleSide }), "fins");
    return { corals: buildCorals(), swaying: buildSwaying(), coralMaterial, swayMat, fish, clown, clamTop, mantle, turtle, turtleMaterial, ray, rayMat, shark, sharkSkin, sharkFin };
  }, []);
  useEffect(
    () => () => {
      parts.corals.dispose();
      parts.swaying.dispose();
      parts.coralMaterial.dispose();
      parts.swayMat.dispose();
      for (const m of [parts.fish, parts.clown, parts.clamTop, parts.mantle]) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        m.dispose();
      }
      for (const g of Object.values(parts.turtle)) g.dispose();
      parts.turtleMaterial.dispose();
      parts.ray.dispose();
      parts.rayMat.dispose();
      parts.shark.body.dispose();
      parts.shark.fins.dispose();
      parts.shark.coat?.dispose();
      parts.sharkSkin.dispose();
      parts.sharkFin.dispose();
    },
    [parts]
  );

  const deep = useRef<THREE.Group>(null);
  const turtle = useRef<THREE.Group>(null);
  const flippers = useRef<(THREE.Object3D | null)[]>([]);
  const ray = useRef<THREE.Mesh>(null);
  const shark = useRef<THREE.Group>(null);
  const time = useRef(0);
  const clamOpen = useRef(CLAMS.map(() => 1));
  const bait = useRef({ x: BAIT.at[0], z: BAIT.at[1], spread: 1, pace: 1 });
  const metShark = useRef(false);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const s = useMemo(() => new THREE.Vector3(), []);
  const loop = useMemo(() => ({ x: 0, z: 0, yaw: 0, a: 0 }), []);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    time.current += dt;
    const t = time.current;
    sway.value = t;
    const eye = viewerPosition(state.camera, scratchEye);
    const under = eyeUnderSea(eye);
    if (deep.current) deep.current.visible = under;
    if (!under) return;

    // Who's in the water near things: every diver's head, and your eyes.
    near.length = 0;
    near.push(eye.clone());
    eachDiver((_, head) => near.push(head.clone()));
    const nearest = (x: number, y: number, z: number) => near.reduce((best, p) => Math.min(best, Math.hypot(p.x - x, p.y - y, p.z - z)), Infinity);

    // Reef fish: a loose school round each coral head, darting now and then.
    let i = 0;
    const fish = parts.fish;
    BOMMIES.forEach((head, h) => {
      const top = bedAt(head.at[0], head.at[1]) + head.r * 0.42;
      for (let k = 0; k < AROUND; k++, i++) {
        const dir = k % 3 === 0 ? -1 : 1;
        const a = dir * t * (0.35 + (k % 4) * 0.08) + (k / AROUND) * Math.PI * 2 + h;
        const rr = head.r * (0.75 + 0.3 * Math.sin(k * 2.7 + t * 0.4));
        v.set(head.at[0] + Math.cos(a) * rr, Math.min(SHORE.seaY - 0.4, top + 0.2 + 0.4 * Math.sin(k * 1.3 + t * 0.6)), head.at[1] + Math.sin(a) * rr);
        q.setFromEuler(e.set(0, -a + (dir > 0 ? Math.PI : 0), 0));
        const size = 0.13 + (k % 3) * 0.04;
        fish.setMatrixAt(i, m4.compose(v, q, s.set(size, size, size)));
      }
    });
    // The sardines: a ball wheeling off the wreck; it parts and slides away from a diver.
    const b = bait.current;
    const close = nearest(b.x, bedAt(b.x, b.z) + 1.4, b.z);
    let awayX = 0;
    let awayZ = 0;
    if (close < 4) {
      const p = near.reduce((best, n) => (Math.hypot(n.x - b.x, n.z - b.z) < Math.hypot(best.x - b.x, best.z - b.z) ? n : best), near[0]);
      const d = Math.max(0.3, Math.hypot(b.x - p.x, b.z - p.z));
      awayX = ((b.x - p.x) / d) * 2.5;
      awayZ = ((b.z - p.z) / d) * 2.5;
    }
    b.x += (BAIT.at[0] + awayX - b.x) * (1 - Math.exp(-dt * (close < 4 ? 1.2 : 0.3)));
    b.z += (BAIT.at[1] + awayZ - b.z) * (1 - Math.exp(-dt * (close < 4 ? 1.2 : 0.3)));
    b.spread += ((close < 4 ? 1.6 : 1) - b.spread) * (1 - Math.exp(-dt * 2));
    b.pace += ((close < 4 ? 2.2 : 1) - b.pace) * (1 - Math.exp(-dt * 2));
    const centreY = Math.min(SHORE.seaY - 0.9, bedAt(b.x, b.z) + 1.5);
    for (let k = 0; k < BAIT.count; k++, i++) {
      const lane = k / BAIT.count;
      const tilt = (lane - 0.5) * 2.2;
      const a = t * 0.9 * b.pace + lane * Math.PI * 14;
      const rr = BAIT.radius * b.spread * Math.sqrt(1 - tilt * tilt * 0.18) * (0.7 + 0.3 * Math.sin(k * 3.7));
      v.set(b.x + Math.cos(a) * rr, centreY + tilt * 0.55 * b.spread + 0.08 * Math.sin(t * 2 + k), b.z + Math.sin(a) * rr);
      q.setFromEuler(e.set(0, -a, 0));
      fish.setMatrixAt(i, m4.compose(v, q, s.set(0.11, 0.11, 0.11)));
    }
    fish.instanceMatrix.needsUpdate = true;
    // Clownfish: never far from their anemone, darting in and out of it.
    ANEMONES.forEach(([ax, az], n) => {
      for (let k = 0; k < 2; k++) {
        const j = n * 2 + k;
        const a = t * (1.1 + k * 0.4) + n + k * Math.PI;
        const shy = nearest(ax, bedAt(ax, az) + 0.3, az) < 1.5 ? 0.35 : 1;
        v.set(ax + Math.cos(a) * 0.22 * shy, bedAt(ax, az) + 0.25 + 0.06 * Math.sin(t * 3 + j), az + Math.sin(a) * 0.22 * shy);
        q.setFromEuler(e.set(0, -a + Math.PI, 0));
        parts.clown.setMatrixAt(j, m4.compose(v, q, s.set(0.09, 0.09, 0.09)));
      }
    });
    parts.clown.instanceMatrix.needsUpdate = true;
    // Giant clams: shut fast when someone comes close, open again slowly.
    CLAMS.forEach((c, n) => {
      const y = bedAt(c.at[0], c.at[1]);
      const wary = nearest(c.at[0], y + 0.3, c.at[1]) < 1.8;
      clamOpen.current[n] += ((wary ? 0 : 1) - clamOpen.current[n]) * (1 - Math.exp(-dt * (wary ? 5 : 0.4)));
      const open = clamOpen.current[n];
      // The lid hinges up from the back of its rim.
      q.setFromEuler(e.set(0, c.turn, 0));
      v.set(0, 0.2 * c.size, -CLAM_HINGE * c.size).applyQuaternion(q).add(s.set(c.at[0], y, c.at[1]));
      q.multiply(hingeQ.setFromAxisAngle(X_AXIS, -0.55 * open));
      parts.clamTop.setMatrixAt(n, m4.compose(v, q, s.set(c.size, c.size, c.size)));
      q.setFromEuler(e.set(0, c.turn, 0));
      v.set(c.at[0], y + 0.2 * c.size + 0.05 * open * c.size, c.at[1]);
      parts.mantle.setMatrixAt(n, m4.compose(v, q, s.set(c.size * (0.55 + 0.45 * open), c.size * (0.4 + 0.6 * open), c.size * (0.55 + 0.45 * open))));
    });
    parts.clamTop.instanceMatrix.needsUpdate = true;
    parts.mantle.instanceMatrix.needsUpdate = true;

    // The turtle, rising and settling on its round, its front flippers beating.
    if (turtle.current) {
      onLoop(TURTLE, t, loop);
      const bed = bedAt(loop.x, loop.z);
      const y = THREE.MathUtils.lerp(bed + 0.9, SHORE.seaY - 0.7, 0.5 + 0.5 * Math.sin(loop.a * 2));
      turtle.current.position.set(loop.x, y, loop.z);
      turtle.current.rotation.set(0.12 * Math.cos(loop.a * 2), loop.yaw, 0.08 * Math.sin(t * 0.7));
      const beat = Math.sin(t * 1.8);
      const f = flippers.current;
      if (f[0]) f[0].rotation.set(0, 0.25 * beat, 0.6 * beat);
      if (f[1]) f[1].rotation.set(0, -0.25 * beat, -0.6 * beat);
      if (f[2]) f[2].rotation.set(0, 0.3 * Math.sin(t * 1.8 + 1), 0);
      if (f[3]) f[3].rotation.set(0, -0.3 * Math.sin(t * 1.8 + 1), 0);
    }
    if (ray.current) {
      onLoop({ ...RAY, seconds: -RAY.seconds }, t, loop);
      const bed = bedAt(loop.x, loop.z);
      ray.current.position.set(loop.x, Math.min(SHORE.seaY - 0.8, bed + 1.1 + 0.25 * Math.sin(t * 0.5)), loop.z);
      ray.current.rotation.set(0.05 * Math.sin(t * 1.9), loop.yaw, 0.12 * Math.sin(loop.a));
    }
    if (shark.current) {
      onLoop(SHARK, t, loop);
      const bed = bedAt(loop.x, loop.z);
      const y = Math.max(bed + 1.0, SHORE.seaY - 1.55 + 0.25 * Math.sin(t * 0.21));
      shark.current.position.set(loop.x, y, loop.z);
      shark.current.rotation.set(0, loop.yaw, 0.04 * Math.sin(t * 0.6));
      if (!metShark.current && Math.hypot(eye.x - loop.x, eye.y - y, eye.z - loop.z) < 4.5) {
        metShark.current = true;
        trophyEvent("dive.shark");
      }
    }
  });

  return (
    <group userData={{ navIgnore: true }}>
      <mesh geometry={parts.swaying} material={parts.swayMat} raycast={noRaycast} />
      <group ref={deep} visible={false}>
        <mesh geometry={parts.corals} material={parts.coralMaterial} raycast={noRaycast} />
        <primitive object={parts.fish} />
        <primitive object={parts.clown} />
        <primitive object={parts.clamTop} />
        <primitive object={parts.mantle} />
        <group ref={turtle}>
          <mesh geometry={parts.turtle.shell} material={parts.turtleMaterial} raycast={noRaycast} />
          <mesh geometry={parts.turtle.rest} material={parts.turtleMaterial} raycast={noRaycast} />
          {[
            [0.3, -0.02, -0.32, 1],
            [-0.3, -0.02, -0.32, -1],
            [0.24, -0.03, 0.4, 1],
            [-0.24, -0.03, 0.4, -1],
          ].map(([x, y, z, side], k) => (
            <group key={k} position={[x, y, z]} ref={(o) => (flippers.current[k] = o)}>
              <mesh geometry={k < 2 ? parts.turtle.flipper : parts.turtle.rear} material={parts.turtleMaterial} scale={[side, 1, 1]} rotation={[0, k < 2 ? -0.35 * side : 0.5 * side, 0]} raycast={noRaycast} />
            </group>
          ))}
        </group>
        <mesh ref={ray} geometry={parts.ray} material={parts.rayMat} raycast={noRaycast} />
        <group ref={shark}>
          <mesh geometry={parts.shark.body} material={parts.sharkSkin} raycast={noRaycast} />
          <mesh geometry={parts.shark.fins} material={parts.sharkFin} raycast={noRaycast} />
        </group>
      </group>
    </group>
  );
}

/** Kept here for the tests: the plan's places are all in the sea. */
export const SEA_LIFE_PLACES = { BOMMIES, MEADOWS, CLAMS, ANEMONES, VENTS, WRECK };
