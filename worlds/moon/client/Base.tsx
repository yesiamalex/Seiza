// Seiza Moon's base (moon.ts has its numbers): the habitat and the
// greenhouse, each a panelled dome you walk into through an airlock whose
// doors slide open as you come and take turns, as an airlock's must (never
// both open at once); a rack of suits and helmets inside each, where yours
// comes off; the habitat's table, galley, lockers, bunks, and consoles; the
// greenhouse's beds and hydroponic racks under pink grow lights; the
// lander in its gold foil, with a ladder up to its open hatch and the
// cabin lit inside; the rover, its dashboard and its cargo; the solar
// array; the dish on its tripod, with a ladder up to its platform and its
// equipment cabinet blinking; and Seiza's flag, held out on a rod.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Builder, canvasTexture, FONT, noRaycast, paint } from "../../seisugbo/client/kit";
import { playDoorSlide } from "../../../src/audio/sfx";
import seizaMark from "../../../public/favicon.svg?raw";
import { AIRLOCK, AIRLOCK_DOORS, ANTENNA, BUNKS, bunk, DOMES, DOOR_ANGLE, DOOR_OBSTACLES, DOOR_REACH, domePoint, FLAG, heightAt, LANDER, ROVER, SOLAR, TABLE, type AirlockDoor } from "./moon";

const nav = { navIgnore: true };
const WHITE = "#e9e7e2";
const PANEL = "#c9cdd2";
const STEEL = "#7d838a";
const DARK = "#2c3038";
const RAIL = "#d8d8d8";
const ORANGE = "#e07a3f";

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// --- textures -----------------------------------------------------------------------------------

/** A dome's skin: white panels, their seams, a few bolted service hatches. */
function domeTexture() {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = "#ecebe6";
    ctx.fillRect(0, 0, w, h);
    const rand = seeded(5);
    // Each panel a shade off its neighbours.
    const cols = 24;
    const rows = 8;
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const v = 226 + Math.floor(rand() * 18);
        ctx.fillStyle = `rgb(${v},${v - 1},${v - 4})`;
        ctx.fillRect((i * w) / cols + 2, (j * h) / rows + 2, w / cols - 4, h / rows - 4);
      }
    ctx.strokeStyle = "rgba(120,124,130,0.85)";
    ctx.lineWidth = 3;
    for (let i = 0; i <= cols; i++) {
      ctx.beginPath();
      ctx.moveTo((i * w) / cols, 0);
      ctx.lineTo((i * w) / cols, h);
      ctx.stroke();
    }
    for (let j = 0; j <= rows; j++) {
      ctx.beginPath();
      ctx.moveTo(0, (j * h) / rows);
      ctx.lineTo(w, (j * h) / rows);
      ctx.stroke();
    }
    // Rivets at the panel corners.
    ctx.fillStyle = "rgba(90,94,100,0.8)";
    for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) ctx.fillRect((i * w) / cols - 2, (j * h) / rows - 2, 4, 4);
  });
}

/** Gold foil, crinkled: the lander's insulation. */
function foilTexture() {
  const rand = seeded(9);
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#c9961a";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const s = 8 + rand() * 26;
      const light = rand() < 0.5;
      ctx.fillStyle = light ? `rgba(255,230,140,${0.25 + rand() * 0.35})` : `rgba(110,70,10,${0.2 + rand() * 0.3})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + s, y + s * (rand() - 0.5));
      ctx.lineTo(x + s * (rand() - 0.5), y + s);
      ctx.closePath();
      ctx.fill();
    }
  });
}

/** Solar cells: a dark blue grid with silver busbars. */
function cellsTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#c9cdd2";
    ctx.fillRect(0, 0, w, h);
    const n = 8;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        ctx.fillStyle = (i + j) % 2 ? "#1d3a6e" : "#20407a";
        ctx.fillRect((i * w) / n + 2, (j * h) / n + 2, w / n - 4, h / n - 4);
        ctx.fillStyle = "rgba(200,210,230,0.35)";
        ctx.fillRect((i * w) / n + 2, (j * h) / n + h / n / 2 - 1, w / n - 4, 2);
      }
  });
}

/** A sign over an airlock: its name in Japanese and English. */
function signTexture(ja: string, en: string) {
  return canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = "#1b2a5a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e07a3f";
    ctx.fillRect(0, h - 12, w, 12);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 46px ${FONT}`;
    ctx.fillText(ja, w / 2, 46, w - 30);
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText(en, w / 2, 92, w - 30);
  });
}

/** Seiza's flag: Seiza's own mark (public/favicon.svg) on deep blue, its name under it. Drawn once the mark's image has loaded. */
function flagTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const paintField = () => {
    ctx.fillStyle = "#1b2a5a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 64px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("SEIZA", canvas.width / 2, canvas.height - 40);
  };
  paintField();
  const image = new Image();
  image.onload = () => {
    paintField();
    const size = 340;
    ctx.drawImage(image, (canvas.width - size) / 2, 40, size, size);
    texture.needsUpdate = true;
  };
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(seizaMark)}`;
  return texture;
}

// --- the solid build ----------------------------------------------------------------------------

function buildBase() {
  const b = new Builder();
  const lit = new Builder();
  for (const dome of DOMES) {
    // The floor: a steel deck, and a ring of skirting where it meets the wall.
    b.cylinder(dome.r - 0.05, dome.r - 0.05, 0.08, [dome.x, 0.04, dome.z], "#9a9ea4", undefined, 40);
    const skirt = new THREE.TorusGeometry(dome.r - 0.15, 0.06, 6, 48);
    skirt.rotateX(Math.PI / 2);
    skirt.translate(dome.x, 0.1, dome.z);
    b.raw(skirt, STEEL);
    // An orange safety band round the dome's foot, outside.
    const band = new THREE.TorusGeometry(dome.r + 0.02, 0.07, 6, 64);
    band.rotateX(Math.PI / 2);
    band.translate(dome.x, 0.55, dome.z);
    if (dome.id === "habitat") b.raw(band, ORANGE);
    // A ring of light round the top inside.
    const ring = new THREE.TorusGeometry(dome.r * 0.32, 0.05, 6, 32);
    ring.rotateX(Math.PI / 2);
    ring.translate(dome.x, dome.r * 0.94, dome.z);
    lit.raw(ring, "#fff3d6");
    // The airlock: a tube out from the doorway (seen from inside too), its
    // floor, a ring at each end, and the pockets the doors slide into.
    const [ax, az] = domePoint(dome, dome.door, dome.r + AIRLOCK.length / 2 - 0.2);
    const tube = new THREE.CylinderGeometry(AIRLOCK.radius, AIRLOCK.radius, AIRLOCK.length, 28, 1, true, -Math.PI / 2, Math.PI);
    tube.rotateX(Math.PI / 2);
    tube.rotateY(dome.door);
    tube.translate(ax, 1.1, az);
    b.raw(tube, PANEL);
    b.box([AIRLOCK.radius * 2, 0.1, AIRLOCK.length], [ax, 0.05, az], "#9a9ea4", [0, dome.door, 0]);
    // A walkway stripe down the middle, and lights along the ceiling.
    b.box([0.12, 0.012, AIRLOCK.length - 0.3], [ax, 0.106, az], "#e8c13a", [0, dome.door, 0]);
    lit.box([0.1, 0.04, AIRLOCK.length - 0.6], [ax, 2.36, az], "#d6f0ff", [0, dome.door, 0]);
    for (const door of AIRLOCK_DOORS.filter((d) => d.dome === dome)) {
      const ringG = new THREE.TorusGeometry(AIRLOCK.radius + 0.02, 0.09, 8, 28, Math.PI);
      ringG.rotateY(dome.door);
      ringG.translate(door.x, 1.1, door.z);
      b.raw(ringG, STEEL);
      // The door pockets either side, outside the tube, and a lintel over the leaves.
      const across: [number, number] = [Math.cos(dome.door), -Math.sin(dome.door)];
      for (const side of [-1, 1]) b.box([0.34, 2.35, 1.45], [door.x + across[0] * side * (AIRLOCK.radius + 0.55), 1.17, door.z + across[1] * side * (AIRLOCK.radius + 0.55)], WHITE, [0, dome.door + Math.PI / 2, 0]);
      b.box([AIRLOCK.radius * 2 + 0.2, 0.28, 0.16], [door.x, 2.27, door.z], STEEL, [0, dome.door, 0]);
      // A status light over each: green.
      lit.box([0.16, 0.06, 0.04], [door.x, 2.48, door.z], "#7cff9e", [0, dome.door, 0]);
    }
    // The gear rack, just inside: a frame, two suits on hooks, helmets on the shelf, boots below.
    const rackAngle = dome.door + 0.62;
    const [rx, rz] = domePoint(dome, rackAngle, dome.r - 0.75);
    const face = rackAngle + Math.PI;
    const along = (d: number): [number, number] => [rx + Math.cos(face) * d, rz - Math.sin(face) * d];
    b.box([1.9, 0.06, 0.45], [rx, 1.85, rz], STEEL, [0, face, 0]);
    for (const d of [-0.9, 0.9]) {
      const [px, pz] = along(d);
      b.bar([px, 0, pz], [px, 1.9, pz], 0.03, STEEL);
    }
    for (const d of [-0.45, 0.45]) {
      const [sx, sz] = along(d);
      // A suit, hung up: torso, arms, legs, the life-support pack behind.
      b.box([0.5, 0.62, 0.3], [sx, 1.3, sz], WHITE, [0, face, 0]);
      b.box([0.42, 0.5, 0.16], [sx - Math.sin(face) * 0.2, 1.32, sz - Math.cos(face) * 0.2], PANEL, [0, face, 0]);
      for (const arm of [-1, 1]) {
        const [hx, hz] = [sx + Math.cos(face) * arm * 0.32, sz - Math.sin(face) * arm * 0.32];
        b.bar([hx, 1.55, hz], [hx, 0.98, hz], 0.075, WHITE);
      }
      for (const leg of [-1, 1]) {
        const [lx, lz] = [sx + Math.cos(face) * leg * 0.13, sz - Math.sin(face) * leg * 0.13];
        b.bar([lx, 0.98, lz], [lx, 0.42, lz], 0.09, WHITE);
        b.box([0.16, 0.12, 0.28], [lx, 0.06, lz], "#4a4d52", [0, face, 0]);
      }
      b.box([0.14, 0.06, 0.02], [sx + Math.sin(face) * 0.16, 1.45, sz + Math.cos(face) * 0.16], ORANGE, [0, face, 0]);
      // Its helmet on the shelf above, a gold visor.
      const helmet = new THREE.SphereGeometry(0.17, 16, 12);
      helmet.translate(sx, 2.06, sz);
      b.raw(helmet, WHITE);
      const visor = new THREE.SphereGeometry(0.172, 16, 8, face + Math.PI / 2 - 0.9, 1.8, 0.9, 0.9);
      visor.translate(sx, 2.06, sz);
      b.raw(visor, "#c9961a");
    }
  }

  // --- the habitat ---
  const hab = DOMES[0];
  b.cylinder(0.75, 0.75, 0.06, [TABLE.x, 0.76, TABLE.z], WHITE, undefined, 28);
  b.cylinder(0.12, 0.2, 0.74, [TABLE.x, 0.37, TABLE.z], STEEL, undefined, 12);
  // On the table: a tablet showing Earth, two mugs, a plant in a pot.
  lit.box([0.32, 0.01, 0.22], [TABLE.x + 0.2, 0.8, TABLE.z - 0.1], "#4f8fc9", [0, 0.4, 0]);
  for (const [dx, dz] of [
    [-0.3, 0.25],
    [0.35, 0.3],
  ])
    b.cylinder(0.045, 0.04, 0.1, [TABLE.x + dx, 0.84, TABLE.z + dz], ORANGE, undefined, 10);
  b.cylinder(0.08, 0.06, 0.12, [TABLE.x - 0.2, 0.85, TABLE.z - 0.25], "#6b5a48", undefined, 10);
  b.cylinder(0.01, 0.12, 0.2, [TABLE.x - 0.2, 1.0, TABLE.z - 0.25], "#3f8f3a", undefined, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const [x, z] = [TABLE.x + Math.sin(a) * 1.25, TABLE.z + Math.cos(a) * 1.25];
    b.cylinder(0.24, 0.24, 0.08, [x, 0.42, z], ORANGE, undefined, 16);
    b.bar([x, 0, z], [x, 0.4, z], 0.04, STEEL);
  }
  // Consoles round the wall, their screens lit; a big one shows the Earth.
  const screens = ["#4fd8ff", "#7cff9e", "#ffcf5a", "#ff8f6b"];
  [Math.PI * 0.6, Math.PI * 0.85, Math.PI * 1.15, Math.PI * 1.4].forEach((a, i) => {
    const [x, z] = domePoint(hab, a, hab.r - 1.0);
    b.box([1.3, 0.9, 0.6], [x, 0.45, z], DARK, [0, a, 0]);
    b.box([1.3, 0.05, 0.62], [x, 0.92, z], "#4a4f58", [0, a, 0]);
    lit.box([1.1, 0.5, 0.02], [x - Math.sin(a) * 0.05, 1.25, z - Math.cos(a) * 0.05], screens[i], [-0.35, a, 0]);
    for (let k = 0; k < 6; k++) lit.box([0.05, 0.02, 0.05], [x + Math.cos(a) * (-0.4 + k * 0.16), 0.95, z - Math.sin(a) * (-0.4 + k * 0.16)], k % 2 ? "#ff6b5a" : "#7cff9e", [0, a, 0]);
  });
  // The galley: a counter, a water dispenser, cupboards above.
  {
    const a = Math.PI * 0.33;
    const [x, z] = domePoint(hab, a, hab.r - 0.9);
    b.box([1.6, 0.92, 0.6], [x, 0.46, z], "#d9d6cf", [0, a, 0]);
    b.box([1.6, 0.04, 0.62], [x, 0.94, z], "#9aa0a6", [0, a, 0]);
    b.box([1.4, 0.5, 0.35], [x - Math.sin(a) * 0.12, 1.9, z - Math.cos(a) * 0.12], "#d9d6cf", [0, a, 0]);
    const [wx, wz] = [x + Math.cos(a) * 0.5, z - Math.sin(a) * 0.5];
    b.cylinder(0.12, 0.12, 0.4, [wx, 1.16, wz], "#9cc7da", undefined, 14);
    lit.box([0.04, 0.04, 0.02], [wx - Math.sin(a) * 0.13, 1.0, wz - Math.cos(a) * 0.13], "#4fd8ff", [0, a, 0]);
  }
  // Lockers by the galley, each with a vent and a name tag.
  for (let k = 0; k < 4; k++) {
    const a = Math.PI * 0.47 + k * 0.08;
    const [x, z] = domePoint(hab, a, hab.r - 0.55);
    b.box([0.48, 1.9, 0.45], [x, 0.95, z], k % 2 ? "#5f7fb0" : "#4f6f9f", [0, a, 0]);
    b.box([0.3, 0.06, 0.01], [x - Math.sin(a) * 0.23, 1.6, z - Math.cos(a) * 0.23], "#c9cdd2", [0, a, 0]);
  }
  // Bunks, one over the other, blankets on, a pillow at the head; the lower one a bed to lie in.
  for (const a of BUNKS) {
    const bk = bunk(a);
    for (const y of [0.3, 1.25]) {
      b.box([0.9, 0.12, 2.0], [bk.x, y, bk.z], STEEL, [0, a + Math.PI / 2, 0]);
      b.box([0.85, 0.15, 1.9], [bk.x, y + 0.13, bk.z], "#5f7fb0", [0, a + Math.PI / 2, 0]);
      b.box([0.6, 0.1, 0.32], [bk.pillow[0], y + 0.25, bk.pillow[1]], "#ecebe6", [0, a + Math.PI / 2, 0]);
      b.box([0.88, 0.04, 0.9], [bk.x + bk.along[0] * 0.45, y + 0.22, bk.z + bk.along[1] * 0.45], "#e07a3f", [0, a + Math.PI / 2, 0]);
    }
    for (const end of [-1, 1]) b.bar([bk.x + bk.along[0] * end * 0.95, 0, bk.z + bk.along[1] * end * 0.95], [bk.x + bk.along[0] * end * 0.95, 1.55, bk.z + bk.along[1] * end * 0.95], 0.03, STEEL);
  }
  // The greenhouse: raised beds, a three-tier hydroponic rack, a water tank, grow lights.
  const gh = DOMES[1];
  for (let row = -1; row <= 1; row++) {
    const z = gh.z + row * 1.45;
    b.box([3.8, 0.5, 0.7], [gh.x + 0.6, 0.25, z], "#6b5a48");
    b.box([3.7, 0.05, 0.6], [gh.x + 0.6, 0.5, z], "#3a2e24");
    const rand = seeded(100 + row);
    for (let k = 0; k < 9; k++) {
      const x = gh.x - 1.0 + k * 0.42;
      const kind = (k + row + 3) % 3;
      if (kind === 0) {
        // Lettuce: a low round head of leaves.
        const head = new THREE.SphereGeometry(0.14, 10, 6);
        head.scale(1, 0.6, 1);
        head.translate(x, 0.58, z + (rand() - 0.5) * 0.2);
        b.raw(head, k % 2 ? "#6fbf4a" : "#5aa84a");
      } else if (kind === 1) {
        // Tomatoes: a cane, leaves, red fruit.
        b.bar([x, 0.5, z], [x, 1.25, z], 0.012, "#7a6a4a");
        b.cylinder(0.02, 0.15, 0.5, [x, 0.95, z], "#3f8f3a", undefined, 7);
        for (let t = 0; t < 3; t++) {
          const fruit = new THREE.SphereGeometry(0.04, 8, 6);
          fruit.translate(x + (rand() - 0.5) * 0.2, 0.75 + rand() * 0.4, z + (rand() - 0.5) * 0.2);
          b.raw(fruit, "#c8402f");
        }
      } else {
        // Herbs and seedlings.
        b.cylinder(0.01, 0.1, 0.25 + rand() * 0.2, [x, 0.65, z], "#7ac85a", undefined, 6);
      }
    }
    lit.box([3.6, 0.04, 0.1], [gh.x + 0.6, 2.15, z], "#e07ad6");
  }
  {
    // The hydroponic rack against the back, and the tank feeding it.
    const [x, z] = domePoint(gh, gh.door + Math.PI, gh.r - 0.7);
    for (const y of [0.45, 1.0, 1.55]) {
      b.box([0.5, 0.05, 2.2], [x, y, z], STEEL);
      for (let k = 0; k < 6; k++) b.cylinder(0.01, 0.08, 0.16, [x, y + 0.1, z - 0.9 + k * 0.36], "#6fbf4a", undefined, 6);
      lit.box([0.06, 0.02, 2.0], [x, y + 0.42, z], "#e07ad6");
    }
    for (const dz of [-1.05, 1.05]) b.bar([x, 0, z + dz], [x, 1.7, z + dz], 0.025, STEEL);
    const [tx, tz] = domePoint(gh, gh.door + Math.PI * 0.72, gh.r - 0.9);
    b.cylinder(0.45, 0.45, 1.3, [tx, 0.65, tz], "#9cc7da", undefined, 18);
    b.cylinder(0.47, 0.47, 0.06, [tx, 1.32, tz], STEEL, undefined, 18);
    b.bar([tx, 1.0, tz], [x, 1.0, z], 0.025, STEEL);
  }
  // The greenhouse's frame: ribs over the glass.
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    let prev: [number, number, number] | null = null;
    for (let t = 0; t <= 8; t++) {
      const th = (t / 8) * (Math.PI / 2);
      const p: [number, number, number] = [gh.x + Math.sin(a) * Math.cos(th) * gh.r, Math.sin(th) * gh.r, gh.z + Math.cos(a) * Math.cos(th) * gh.r];
      if (prev && !(t <= 3 && Math.abs(((a - gh.door + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < DOOR_ANGLE)) b.bar(prev, p, 0.035, WHITE);
      prev = p;
    }
  }
  for (const th of [0.45, 0.9]) {
    const hoop = new THREE.TorusGeometry(gh.r * Math.cos(th), 0.035, 6, 40);
    hoop.rotateX(Math.PI / 2);
    hoop.translate(gh.x, gh.r * Math.sin(th), gh.z);
    b.raw(hoop, WHITE);
  }

  // --- the lander ---
  const L = LANDER;
  const lg = heightAt(L.x, L.z);
  b.box([1.8, 1.4, 1.8], [L.x, lg + 2.9, L.z], PANEL, [0, Math.PI / 4, 0]);
  // Its hatch, open, facing the base; the cabin lit within, two seats and a panel.
  const hatchZ = L.z + 0.95;
  b.box([0.7, 0.9, 0.04], [L.x, lg + 2.75, hatchZ + 0.03], DARK);
  b.box([0.78, 0.06, 0.06], [L.x, lg + 3.23, hatchZ + 0.03], STEEL);
  b.box([0.66, 0.06, 0.6], [L.x, lg + 2.3, hatchZ + 0.3], STEEL, [-0.3, 0, 0]);
  lit.box([0.5, 0.25, 0.02], [L.x, lg + 3.0, hatchZ - 0.4], "#4fd8ff");
  lit.box([0.6, 0.02, 0.4], [L.x, lg + 3.55, hatchZ - 0.6], "#fff3d6");
  for (const dx of [-0.22, 0.22]) b.box([0.3, 0.4, 0.3], [L.x + dx, lg + 2.55, hatchZ - 0.55], "#5f7fb0");
  // A triangular window either side, lit; RCS thrusters at the corners; a little dish.
  for (const dx of [-0.7, 0.7]) lit.box([0.02, 0.35, 0.3], [L.x + dx, lg + 3.2, L.z + 0.55], "#9cd6ff", [0, Math.sign(dx) * 0.78, 0]);
  for (const [dx, dz] of [
    [1.0, 0],
    [-1.0, 0],
    [0, -1.0],
  ]) {
    b.box([0.14, 0.14, 0.14], [L.x + dx, lg + 3.3, L.z + dz], DARK);
    b.cylinder(0.03, 0.05, 0.12, [L.x + dx * 1.12, lg + 3.3, L.z + dz * 1.12], STEEL, [0, 0, Math.PI / 2], 8);
  }
  b.bar([L.x + 0.5, lg + 3.6, L.z - 0.5], [L.x + 0.5, lg + 4.2, L.z - 0.5], 0.02, STEEL);
  const ldish = new THREE.SphereGeometry(0.3, 14, 6, 0, Math.PI * 2, 0, 0.8);
  ldish.rotateX(-0.6);
  ldish.translate(L.x + 0.5, lg + 4.25, L.z - 0.5);
  b.raw(ldish, WHITE);
  b.cylinder(0.3, 0.6, 0.7, [L.x, lg + 0.7, L.z], DARK, undefined, 16);
  for (const [dx, dz] of [
    [1.7, 1.7],
    [-1.7, 1.7],
    [1.7, -1.7],
    [-1.7, -1.7],
  ]) {
    b.bar([L.x + dx * 0.55, lg + 2.0, L.z + dz * 0.55], [L.x + dx, lg + 0.12, L.z + dz], 0.07, STEEL);
    b.bar([L.x + dx * 0.55, lg + 1.1, L.z + dz * 0.55], [L.x + dx * 0.85, lg + 0.5, L.z + dz * 0.85], 0.035, STEEL);
    b.cylinder(0.32, 0.36, 0.1, [L.x + dx, heightAt(L.x + dx, L.z + dz) + 0.05, L.z + dz], STEEL, undefined, 14);
  }
  // The ladder: two rails down the front, rungs between, to the hatch's porch.
  for (const dx of [-0.25, 0.25]) b.bar([L.x + dx, lg + 0.15, L.z + 1.55], [L.x + dx, lg + 2.25, L.z + 1.25], 0.025, RAIL);
  for (let k = 0; k < 8; k++) {
    const t = k / 7;
    const y = lg + 0.3 + t * 1.85;
    const z = L.z + 1.55 - t * 0.3;
    b.bar([L.x - 0.25, y, z], [L.x + 0.25, y, z], 0.02, RAIL);
  }

  // --- the rover ---
  {
    const R = ROVER;
    const c = Math.cos(R.heading);
    const s = Math.sin(R.heading);
    const at = (lx: number, y: number, lz: number): [number, number, number] => [R.x + lx * c + lz * s, y, R.z - lx * s + lz * c];
    b.box([1.8, 0.2, 3.0], at(0, 0.5, 0), STEEL, [0, R.heading, 0]);
    for (const side of [-1, 1]) {
      for (const lz of [-1.1, 0, 1.1]) {
        b.cylinder(0.36, 0.36, 0.24, at(side * 1.0, 0.36, lz), "#4a4d52", [0, R.heading, Math.PI / 2], 14);
        b.cylinder(0.14, 0.14, 0.26, at(side * 1.0, 0.36, lz), PANEL, [0, R.heading, Math.PI / 2], 10);
        // A fender over each wheel.
        b.box([0.3, 0.04, 0.8], at(side * 1.0, 0.76, lz), ORANGE, [0, R.heading, 0]);
      }
      b.box([0.55, 0.08, 0.55], at(side * 0.42, 0.6, 0.2), "#3a5a8a", [0, R.heading, 0]);
      b.box([0.55, 0.5, 0.08], at(side * 0.42, 0.88, -0.08), "#3a5a8a", [0, R.heading, 0]);
    }
    // The dashboard: a console with screens, a hand controller between the seats.
    b.box([1.2, 0.35, 0.3], at(0, 0.85, 0.85), DARK, [-0.4, R.heading, 0]);
    lit.box([0.4, 0.2, 0.02], at(-0.3, 0.92, 0.72), "#4fd8ff", [-0.4, R.heading, 0]);
    lit.box([0.4, 0.2, 0.02], at(0.3, 0.92, 0.72), "#7cff9e", [-0.4, R.heading, 0]);
    b.bar(at(0, 0.6, 0.35), at(0, 0.85, 0.35), 0.025, DARK);
    // The mast and its dish, a solar wing, a cargo bin of tools behind, a cable reel.
    b.bar(at(0, 0.6, 1.2), at(0, 1.9, 1.2), 0.03, STEEL);
    b.cylinder(0.4, 0.05, 0.12, at(0, 1.95, 1.2), WHITE, [0.4, R.heading, 0], 16);
    b.box([1.2, 0.03, 0.7], at(0, 1.0, -1.2), "#1d3a6e", [0.3, R.heading, 0]);
    b.box([1.1, 0.4, 0.6], at(0, 0.8, -0.95), PANEL, [0, R.heading, 0]);
    b.bar(at(-0.3, 1.0, -0.95), at(-0.3, 1.35, -0.85), 0.02, ORANGE);
    b.bar(at(0.25, 1.0, -0.95), at(0.35, 1.3, -1.0), 0.02, STEEL);
    b.cylinder(0.18, 0.18, 0.2, at(0.7, 0.75, -1.3), DARK, [0, R.heading, Math.PI / 2], 14);
  }

  // --- the dish, "the satellite" ---
  {
    const A = ANTENNA;
    const g = heightAt(A.x, A.z);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      b.bar([A.x + Math.sin(a) * 1.0, g, A.z + Math.cos(a) * 1.0], [A.x, g + 2.1, A.z], 0.06, STEEL);
      b.cylinder(0.18, 0.22, 0.08, [A.x + Math.sin(a) * 1.0, g + 0.04, A.z + Math.cos(a) * 1.0], STEEL, undefined, 10);
    }
    // A platform round its head, a railing, and a ladder up to it.
    const deck = new THREE.CylinderGeometry(0.9, 0.9, 0.06, 20, 1, false);
    deck.translate(A.x, g + 2.0, A.z);
    b.raw(deck, "#9a9ea4");
    const rail = new THREE.TorusGeometry(0.88, 0.02, 6, 24, Math.PI * 1.6);
    rail.rotateX(Math.PI / 2);
    rail.translate(A.x, g + 2.85, A.z);
    b.raw(rail, RAIL);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 1.6;
      b.bar([A.x + Math.cos(a) * 0.88, g + 2.03, A.z + Math.sin(a) * 0.88], [A.x + Math.cos(a) * 0.88, g + 2.85, A.z + Math.sin(a) * 0.88], 0.018, RAIL);
    }
    const [lx, lz] = [A.x + 0.95, A.z + 0.35];
    for (const dz of [-0.22, 0.22]) b.bar([lx + 0.35, g, lz + dz], [lx, g + 2.0, lz + dz], 0.025, RAIL);
    for (let k = 0; k < 7; k++) {
      const t = (k + 0.5) / 7;
      b.bar([lx + 0.35 * (1 - t), g + 2.0 * t, lz - 0.22], [lx + 0.35 * (1 - t), g + 2.0 * t, lz + 0.22], 0.018, RAIL);
    }
    // The dish, its feed horn on three struts, pointed up at the Earth.
    const dish = new THREE.SphereGeometry(1.4, 28, 10, 0, Math.PI * 2, 0, 0.75);
    dish.rotateX(-0.9);
    dish.translate(A.x, g + 2.75, A.z - 0.2);
    b.raw(dish, WHITE);
    const focus: [number, number, number] = [A.x, g + 3.5, A.z - 1.15];
    b.cylinder(0.06, 0.12, 0.25, focus, DARK, [-0.9, 0, 0], 10);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      b.bar([A.x + Math.sin(a) * 0.95, g + 2.75 + Math.cos(a) * 0.55, A.z - 0.2 - Math.cos(a) * 0.5], focus, 0.012, STEEL);
    }
    b.bar([A.x, g + 2.1, A.z], [A.x, g + 2.75, A.z - 0.2], 0.08, STEEL);
    // The equipment cabinet at its foot, door ajar, racks of lights inside; a cable to the habitat.
    const [cx, cz] = [A.x - 1.4, A.z + 0.6];
    b.box([0.8, 1.3, 0.6], [cx, g + 0.65, cz], PANEL);
    b.box([0.04, 1.2, 0.55], [cx + 0.55, g + 0.65, cz + 0.15], PANEL, [0, -0.6, 0]);
    for (let k = 0; k < 4; k++) {
      b.box([0.7, 0.18, 0.02], [cx, g + 0.3 + k * 0.25, cz + 0.29], DARK);
      for (let j = 0; j < 5; j++) lit.box([0.03, 0.03, 0.01], [cx - 0.25 + j * 0.12, g + 0.32 + k * 0.25, cz + 0.305], (j + k) % 3 === 0 ? "#ff6b5a" : "#7cff9e");
    }
    const hab2 = DOMES[0];
    const [ex, ez] = domePoint(hab2, Math.atan2(cx - hab2.x, cz - hab2.z), hab2.r);
    b.bar([cx, g + 0.05, cz], [ex, 0.05, ez], 0.04, DARK);
  }

  // --- the solar array's posts and frames (the cells are their own, textured) ---
  for (let k = 0; k < 3; k++) {
    const x = SOLAR.x + (k - 1) * 3.2;
    const z = SOLAR.z;
    const g = heightAt(x, z);
    b.bar([x, g, z], [x, g + 1.6, z], 0.07, STEEL);
    b.cylinder(0.25, 0.3, 0.12, [x, g + 0.06, z], STEEL, undefined, 12);
    b.box([0.2, 0.2, 0.3], [x, g + 1.65, z], DARK);
  }
  // A cable from the array to the habitat, along the ground.
  b.bar([SOLAR.x - 3.2, 0.05, SOLAR.z], [domePoint(DOMES[0], 1.1, DOMES[0].r)[0], 0.05, domePoint(DOMES[0], 1.1, DOMES[0].r)[1]], 0.04, DARK);

  // --- the flag's pole and rod ---
  {
    const g = heightAt(FLAG.x, FLAG.z);
    b.bar([FLAG.x, g, FLAG.z], [FLAG.x, g + 2.6, FLAG.z], 0.03, RAIL);
    b.bar([FLAG.x, g + 2.55, FLAG.z], [FLAG.x + 1.5, g + 2.55, FLAG.z], 0.02, RAIL);
  }
  return { solid: b.build(), lit: lit.build() };
}

/** The airlocks' doors: two leaves each, sliding into their pockets as someone comes; an airlock's two doors take turns. */
function AirlockDoors({ people }: { people: () => [number, number][] }) {
  const leaves = useRef<THREE.Group[]>([]);
  const open = useRef(AIRLOCK_DOORS.map(() => 0));
  const wants = useRef(AIRLOCK_DOORS.map(() => false));
  const geometry = useMemo(() => new THREE.BoxGeometry(AIRLOCK.radius, 2.2, 0.07), []);
  const material = useMemo(() => new THREE.MeshLambertMaterial({ color: "#d9dde2" }), []);
  const stripe = useMemo(() => new THREE.MeshBasicMaterial({ color: "#e8c13a", toneMapped: false }), []);
  const stripeGeometry = useMemo(() => new THREE.BoxGeometry(AIRLOCK.radius * 0.8, 0.08, 0.075), []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      stripe.dispose();
      stripeGeometry.dispose();
    },
    [geometry, material, stripe, stripeGeometry]
  );
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const near = people();
    AIRLOCK_DOORS.forEach((door, i) => {
      const other = AIRLOCK_DOORS.findIndex((d) => d.dome === door.dome && d !== door);
      const someone = near.some(([x, z]) => Math.hypot(x - door.x, z - door.z) < DOOR_REACH);
      // Opens only once its partner has shut: an airlock never stands open through.
      const want = someone && open.current[other] < 0.05 && !(wants.current[other] && open.current[other] > 0);
      if (want !== wants.current[i]) {
        wants.current[i] = want;
        const [sx, sz] = near[0] ?? [0, 0];
        const d = Math.hypot(sx - door.x, sz - door.z);
        if (d < 14) playDoorSlide(0.8, d);
      }
      open.current[i] += ((want ? 1 : 0) - open.current[i]) * (1 - Math.exp(-6 * dt));
      DOOR_OBSTACLES[i].disabled = open.current[i] > 0.5;
      const group = leaves.current[i];
      if (!group) return;
      const slide = AIRLOCK.radius * 0.5 + open.current[i] * AIRLOCK.radius;
      (group.children[0] as THREE.Object3D).position.x = -slide;
      (group.children[1] as THREE.Object3D).position.x = slide;
    });
  });
  return (
    <>
      {AIRLOCK_DOORS.map((door: AirlockDoor, i) => (
        <group
          key={`${door.dome.id}-${door.which}`}
          ref={(g) => {
            if (g) leaves.current[i] = g;
          }}
          position={[door.x, 1.1, door.z]}
          rotation={[0, door.dome.door, 0]}
        >
          {[-1, 1].map((side) => (
            <group key={side} position={[side * AIRLOCK.radius * 0.5, 0, 0]}>
              <mesh geometry={geometry} material={material} castShadow receiveShadow raycast={noRaycast} userData={nav} />
              <mesh geometry={stripeGeometry} material={stripe} position={[0, 0.2, 0]} raycast={noRaycast} userData={nav} />
            </group>
          ))}
        </group>
      ))}
    </>
  );
}

export function Base({ people }: { people: () => [number, number][] }) {
  const geometry = useMemo(buildBase, []);
  const textures = useMemo(
    () => ({
      dome: domeTexture(),
      foil: foilTexture(),
      cells: cellsTexture(),
      flag: flagTexture(),
      habitat: signTexture("居住モジュール", "HABITAT"),
      greenhouse: signTexture("温室", "GREENHOUSE"),
    }),
    []
  );
  const materials = useMemo(() => {
    // A little wash, so a dome's inside (facing away from the Sun) isn't black.
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    return {
      white,
      // Both sides: a tunnel, a dish, a ring are seen from inside as well as out.
      solid: paint({ lightMap: white, lightMapIntensity: 0.6, side: THREE.DoubleSide }),
      lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      shell: new THREE.MeshLambertMaterial({ map: textures.dome, side: THREE.DoubleSide, lightMap: white, lightMapIntensity: 0.6 }),
      glass: new THREE.MeshPhongMaterial({ color: "#bfe6ff", transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, shininess: 90 }),
      foil: new THREE.MeshLambertMaterial({ map: textures.foil }),
      cells: new THREE.MeshLambertMaterial({ map: textures.cells, side: THREE.DoubleSide }),
    };
  }, [textures]);
  const shells = useMemo(
    () =>
      DOMES.map((dome) => {
        const doorHeight = 2.4;
        const band = Math.asin(Math.min(0.99, doorHeight / dome.r));
        const cap = new THREE.SphereGeometry(dome.r, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2 - band);
        // phi is measured from +x toward −z in three.js; the doorway faces `door` (0 toward +z).
        const doorPhi = dome.door + Math.PI / 2;
        const lower = new THREE.SphereGeometry(dome.r, 48, 6, doorPhi + DOOR_ANGLE, Math.PI * 2 - DOOR_ANGLE * 2, Math.PI / 2 - band, band);
        return { dome, cap, lower };
      }),
    []
  );
  const foil = useMemo(() => new THREE.BoxGeometry(2.4, 1.2, 2.4), []);
  const panel = useMemo(() => new THREE.PlaneGeometry(2.8, 1.8), []);
  useEffect(
    () => () => {
      Object.values(geometry).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
      Object.values(textures).forEach((t) => t.dispose());
      shells.forEach((s) => {
        s.cap.dispose();
        s.lower.dispose();
      });
      foil.dispose();
      panel.dispose();
    },
    [geometry, materials, textures, shells, foil, panel]
  );
  const lg = heightAt(LANDER.x, LANDER.z);
  const fg = heightAt(FLAG.x, FLAG.z);
  return (
    <>
      <mesh geometry={geometry.solid} material={materials.solid} castShadow receiveShadow userData={nav} />
      <mesh geometry={geometry.lit} material={materials.lit} raycast={noRaycast} userData={nav} />
      {shells.map(({ dome, cap, lower }) => {
        const material = dome.id === "greenhouse" ? materials.glass : materials.shell;
        return (
          <group key={dome.id} position={[dome.x, 0, dome.z]}>
            <mesh geometry={cap} material={material} castShadow={dome.id !== "greenhouse"} receiveShadow raycast={noRaycast} userData={nav} />
            <mesh geometry={lower} material={material} castShadow={dome.id !== "greenhouse"} receiveShadow raycast={noRaycast} userData={nav} />
          </group>
        );
      })}
      {/* The airlocks' names, over their outer doors. */}
      {DOMES.map((dome) => {
        const [x, z] = domePoint(dome, dome.door, dome.r + AIRLOCK.length - 0.12);
        return (
          <mesh key={dome.id} position={[x, 2.75, z]} rotation={[0, dome.door, 0]} raycast={noRaycast} userData={nav}>
            <planeGeometry args={[1.8, 0.45]} />
            <meshLambertMaterial map={dome.id === "habitat" ? textures.habitat : textures.greenhouse} side={THREE.DoubleSide} />
          </mesh>
        );
      })}
      <AirlockDoors people={people} />
      {/* The lander's descent stage, in its foil. */}
      <mesh geometry={foil} material={materials.foil} position={[LANDER.x, lg + 1.6, LANDER.z]} castShadow receiveShadow raycast={noRaycast} userData={nav} />
      {/* The solar array's cells, tilted to the low Sun. */}
      {[0, 1, 2].map((k) => {
        const x = SOLAR.x + (k - 1) * 3.2;
        return <mesh key={k} geometry={panel} material={materials.cells} position={[x, heightAt(x, SOLAR.z) + 1.78, SOLAR.z]} rotation={[-Math.PI / 2 + 0.9, -1.1, 0]} castShadow receiveShadow raycast={noRaycast} userData={nav} />;
      })}
      <mesh position={[FLAG.x + 0.75, fg + 2.05, FLAG.z]} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.5, 1.0]} />
        <meshLambertMaterial map={textures.flag} side={THREE.DoubleSide} />
      </mesh>
    </>
  );
}
