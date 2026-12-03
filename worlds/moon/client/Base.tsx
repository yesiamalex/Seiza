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
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Builder, canvasTexture, FONT, noRaycast, paint } from "../../seisugbo/client/kit";
import { playDoorSlide } from "../../../src/audio/sfx";
import seizaMark from "../../../public/favicon.svg?raw";
import { HAB_SCREENS, HUT_SCREENS } from "./screens";
import { playAirlock } from "./sounds";
import { AIRLOCK, AIRLOCK_DOORS, ANTENNA, BUNKS, bunk, DECK, DOMES, GALLEY_ANGLE, HAB_CONSOLES, HUT, HUT_CHAIR, HUT_CONSOLE, HUT_RACK, LADDER, LOCKER_ANGLES, RACK_OFF, BED_ROWS, DECK_GAP, HUT_FLOOR, DOOR_ANGLE, DOOR_OBSTACLES, DOOR_REACH, HUT_DOOR_OBSTACLE, domePoint, FLAG, heightAt, LANDER, SOLAR, TABLE, type AirlockDoor } from "./moon";

const nav = { navIgnore: true };
const WHITE = "#e9e7e2";
const PANEL = "#c9cdd2";
const STEEL = "#7d838a";
const DARK = "#2c3038";
const RAIL = "#d8d8d8";
const CONCRETE = "#a7a39a";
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

/** Steel decking: diamond plate, its welded seams. */
function deckTexture() {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#8e9399";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16)
        for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) {
          ctx.fillStyle = "rgba(220,224,230,0.55)";
          ctx.save();
          ctx.translate(x + 4, y + 4);
          ctx.rotate(((x + y) / 16) % 2 ? 0.7 : -0.7);
          ctx.fillRect(-4, -1.2, 8, 2.4);
          ctx.restore();
        }
      ctx.strokeStyle = "rgba(60,64,70,0.6)";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
    },
    [6, 6]
  );
}

/** An airlock door's face: a panelled leaf, a round porthole, hazard stripes along its foot, its name. */
function doorTexture() {
  return canvasTexture(256, 448, (ctx, w, h) => {
    ctx.fillStyle = "#d9dde2";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(90,96,104,0.7)";
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeRect(30, 250, w - 60, 120);
    // The porthole: a thick rim, dark glass, a glint.
    ctx.fillStyle = "#7d838a";
    ctx.beginPath();
    ctx.arc(w / 2, 130, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#14243a";
    ctx.beginPath();
    ctx.arc(w / 2, 130, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(200,230,255,0.6)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(w / 2, 130, 30, Math.PI * 1.1, Math.PI * 1.5);
    ctx.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.fillStyle = "#4a4f58";
      ctx.fillRect(w / 2 + Math.cos(a) * 51 - 3, 130 + Math.sin(a) * 51 - 3, 6, 6);
    }
    // Hazard stripes along the foot.
    ctx.save();
    ctx.beginPath();
    ctx.rect(14, h - 60, w - 28, 46);
    ctx.clip();
    for (let x = -60; x < w + 60; x += 32) {
      ctx.fillStyle = "#e8c13a";
      ctx.beginPath();
      ctx.moveTo(x, h - 14);
      ctx.lineTo(x + 16, h - 14);
      ctx.lineTo(x + 46, h - 60);
      ctx.lineTo(x + 30, h - 60);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = "#2c3038";
    ctx.textAlign = "center";
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText("気密室", w / 2, 300);
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText("AIRLOCK", w / 2, 334);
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
    // Portholes round the habitat, out of the way of its door: a steel rim,
    // and dark glass facing out and in (the stars beyond, from inside).
    if (dome.id === "habitat") {
      const y = 1.7;
      const rr = Math.sqrt(dome.r * dome.r - y * y);
      const aim = new THREE.Object3D();
      for (let k = 0; k < 8; k++) {
        const a = dome.door + 0.75 + k * ((Math.PI * 2 - 1.5) / 7);
        const nx = Math.sin(a) * rr;
        const nz = Math.cos(a) * rr;
        const normal = new THREE.Vector3(nx, y, nz).normalize();
        for (const [lift, color, flip] of [
          [0.03, "#1c2a44", false],
          [-0.03, "#0b1428", true],
        ] as const) {
          const disc = new THREE.CircleGeometry(0.3, 24);
          aim.position.set(dome.x + nx + normal.x * lift, y + normal.y * lift, dome.z + nz + normal.z * lift);
          const toward = flip ? -1 : 1;
          aim.lookAt(aim.position.x + normal.x * toward, aim.position.y + normal.y * toward, aim.position.z + normal.z * toward);
          aim.updateMatrix();
          disc.applyMatrix4(aim.matrix);
          lit.raw(disc, color);
        }
        const rim = new THREE.TorusGeometry(0.32, 0.04, 6, 24);
        aim.position.set(dome.x + nx, y, dome.z + nz);
        aim.lookAt(aim.position.x + normal.x, aim.position.y + normal.y, aim.position.z + normal.z);
        aim.updateMatrix();
        rim.applyMatrix4(aim.matrix);
        b.raw(rim, STEEL);
      }
    }
    // An orange safety band round the dome's foot, outside, stopping either
    // side of the doorway rather than running across it. (A torus's angle θ,
    // laid flat, points along (cos θ, sin θ) in x and z; the door is at π/2 − door.)
    const band = new THREE.TorusGeometry(dome.r + 0.02, 0.07, 6, 64, Math.PI * 2 - DOOR_ANGLE * 2);
    band.rotateZ(Math.PI / 2 - dome.door + DOOR_ANGLE);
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
    // (Its glass is its own mesh, AirlockGlass; here its steel ribs and spine.)
    for (const along of [-AIRLOCK.length / 2 + 0.2, 0, AIRLOCK.length / 2 - 0.2]) {
      const rib = new THREE.TorusGeometry(AIRLOCK.radius + 0.01, 0.045, 6, 28, Math.PI);
      rib.rotateY(dome.door);
      rib.translate(ax + Math.sin(dome.door) * along, 1.1, az + Math.cos(dome.door) * along);
      b.raw(rib, STEEL);
    }
    b.bar([ax - Math.sin(dome.door) * (AIRLOCK.length / 2), 1.1 + AIRLOCK.radius + 0.01, az - Math.cos(dome.door) * (AIRLOCK.length / 2)], [ax + Math.sin(dome.door) * (AIRLOCK.length / 2), 1.1 + AIRLOCK.radius + 0.01, az + Math.cos(dome.door) * (AIRLOCK.length / 2)], 0.04, STEEL);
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
      // Beside it, inside the tube: a keypad panel, lit, and a round pressure gauge.
      const into = door.which === "inner" ? 0.45 : -0.45;
      const kx = door.x + across[0] * (AIRLOCK.radius - 0.22) + Math.sin(dome.door) * into;
      const kz = door.z + across[1] * (AIRLOCK.radius - 0.22) + Math.cos(dome.door) * into;
      b.box([0.22, 0.32, 0.06], [kx, 1.3, kz], DARK, [0, dome.door + Math.PI / 2, 0]);
      lit.box([0.16, 0.08, 0.065], [kx, 1.38, kz], "#4fd8ff", [0, dome.door + Math.PI / 2, 0]);
      for (let k = 0; k < 6; k++) lit.box([0.035, 0.035, 0.066], [kx + Math.sin(dome.door) * (-0.05 + (k % 3) * 0.05), 1.24 - Math.floor(k / 3) * 0.06, kz + Math.cos(dome.door) * (-0.05 + (k % 3) * 0.05)], "#7cff9e", [0, dome.door + Math.PI / 2, 0]);
      b.cylinder(0.08, 0.08, 0.04, [kx, 1.65, kz], WHITE, [0, dome.door, Math.PI / 2], 14);
      // A status light over each: green.
      lit.box([0.16, 0.06, 0.04], [door.x, 2.48, door.z], "#7cff9e", [0, dome.door, 0]);
    }
    // The gear rack, just inside: a frame, two suits on hooks, helmets on the shelf, boots below.
    const rackAngle = dome.door + RACK_OFF;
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
  HAB_CONSOLES.forEach((a, i) => {
    const [x, z] = domePoint(hab, a, hab.r - 1.0);
    b.box([1.3, 0.9, 0.6], [x, 0.45, z], DARK, [0, a, 0]);
    b.box([1.3, 0.05, 0.62], [x, 0.92, z], "#4a4f58", [0, a, 0]);
    const [mx, mz] = domePoint(hab, a, hab.r - 0.8);
    b.bar([mx, 0.94, mz], [mx, 1.08, mz], 0.03, STEEL);
    b.box([0.4, 0.03, 0.22], [mx, 0.95, mz], STEEL, [0, a, 0]);
    b.box([1.0, 0.6, 0.05], [mx, 1.38, mz], DARK, [0, a, 0]);
    lit.box([0.04, 0.02, 0.01], [mx - Math.sin(a) * 0.03 + Math.cos(a) * 0.42, 1.1, mz - Math.cos(a) * 0.03 - Math.sin(a) * 0.42], screens[i], [0, a, 0]);
    for (let k = 0; k < 6; k++) lit.box([0.05, 0.02, 0.05], [x + Math.cos(a) * (-0.4 + k * 0.16), 0.95, z - Math.sin(a) * (-0.4 + k * 0.16)], k % 2 ? "#ff6b5a" : "#7cff9e", [0, a, 0]);
  });
  // The galley: a counter, a water dispenser, cupboards above.
  {
    const a = GALLEY_ANGLE;
    const [x, z] = domePoint(hab, a, hab.r - 0.9);
    b.box([1.6, 0.92, 0.6], [x, 0.46, z], "#d9d6cf", [0, a, 0]);
    b.box([1.6, 0.04, 0.62], [x, 0.94, z], "#9aa0a6", [0, a, 0]);
    b.box([1.4, 0.5, 0.35], [x - Math.sin(a) * 0.12, 1.9, z - Math.cos(a) * 0.12], "#d9d6cf", [0, a, 0]);
    const [wx, wz] = [x + Math.cos(a) * 0.5, z - Math.sin(a) * 0.5];
    b.cylinder(0.12, 0.12, 0.4, [wx, 1.16, wz], "#9cc7da", undefined, 14);
    lit.box([0.04, 0.04, 0.02], [wx - Math.sin(a) * 0.13, 1.0, wz - Math.cos(a) * 0.13], "#4fd8ff", [0, a, 0]);
  }
  // Lockers by the galley, each with a vent and a name tag.
  LOCKER_ANGLES.forEach((a, k) => {
    const [x, z] = domePoint(hab, a, hab.r - 0.55);
    b.box([0.48, 1.9, 0.45], [x, 0.95, z], k % 2 ? "#5f7fb0" : "#4f6f9f", [0, a, 0]);
    b.box([0.3, 0.06, 0.01], [x - Math.sin(a) * 0.23, 1.6, z - Math.cos(a) * 0.23], "#c9cdd2", [0, a, 0]);
  });
  // Bunks, one over the other, blankets on, a pillow at the head; both beds to lie in.
  for (const a of BUNKS) {
    const bk = bunk(a);
    for (const y of [0.3, 1.25]) {
      b.box([0.9, 0.12, 2.0], [bk.x, y, bk.z], STEEL, [0, a + Math.PI / 2, 0]);
      b.box([0.85, 0.15, 1.9], [bk.x, y + 0.13, bk.z], "#5f7fb0", [0, a + Math.PI / 2, 0]);
      b.box([0.6, 0.1, 0.32], [bk.pillow[0], y + 0.25, bk.pillow[1]], "#ecebe6", [0, a + Math.PI / 2, 0]);
      b.box([0.88, 0.04, 0.9], [bk.x + bk.along[0] * 0.45, y + 0.22, bk.z + bk.along[1] * 0.45], "#e07a3f", [0, a + Math.PI / 2, 0]);
    }
    for (const end of [-1, 1]) b.bar([bk.x + bk.along[0] * end * 0.95, 0, bk.z + bk.along[1] * end * 0.95], [bk.x + bk.along[0] * end * 0.95, 1.55, bk.z + bk.along[1] * end * 0.95], 0.03, STEEL);
    // Up to the top berth: a ladder at the foot on the room side, and a rail so nobody rolls out.
    const room: [number, number] = [-Math.sin(a), -Math.cos(a)];
    const at = (along: number, out: number, y: number): [number, number, number] => [bk.x + bk.along[0] * along + room[0] * out, y, bk.z + bk.along[1] * along + room[1] * out];
    for (const side of [0.62, 0.9]) b.bar(at(side, 0.47, 0), at(side, 0.47, 1.62), 0.02, STEEL);
    for (const y of [0.42, 0.72, 1.02, 1.32]) b.bar(at(0.62, 0.47, y), at(0.9, 0.47, y), 0.015, STEEL);
    b.bar(at(-0.9, 0.44, 1.68), at(0.4, 0.44, 1.68), 0.02, STEEL);
    for (const along of [-0.9, 0.4]) b.bar(at(along, 0.44, 1.38), at(along, 0.44, 1.68), 0.018, STEEL);
  }
  // The greenhouse: raised beds of crops grown as Seinag's permagarden grows
  // them (leaves as faceted clusters, not cones): pechay and lettuce
  // rosettes, staked tomatoes, peppers, basil; a three-tier hydroponic rack
  // of seedlings; a water tank; grow lights; drip lines along each bed.
  const gh = DOMES[1];
  const blob = (r: number, at: [number, number, number], color: string, scale: [number, number, number] = [1, 1, 1]) => {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(...scale);
    g.translate(...at);
    b.raw(g, color);
  };
  const LEAF = ["#4f9a3a", "#5aa84a", "#3f8a35"];
  BED_ROWS.forEach((row, ri) => {
    const z = gh.z + row * 1.45;
    // The bed: a timber frame, dark soil, a drip line along it.
    b.box([3.8, 0.45, 0.7], [gh.x + 0.6, 0.225, z], "#7a5a3a");
    b.box([3.7, 0.05, 0.6], [gh.x + 0.6, 0.47, z], "#3a2e24");
    b.bar([gh.x - 1.25, 0.52, z + 0.18], [gh.x + 2.45, 0.52, z + 0.18], 0.012, "#2c3038", 4);
    const rand = seeded(100 + ri);
    for (let k = 0; k < 8; k++) {
      const x = gh.x - 1.0 + k * 0.45;
      const y = 0.5;
      const crop = (k + ri * 2) % 4;
      const j = (rand() - 0.5) * 0.08;
      if (crop === 0) {
        // Pechay or lettuce: a rosette of leaves, a heart in the middle.
        for (const [ox, oz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          blob(0.11, [x + ox * 0.1, y + 0.07, z + oz * 0.1 + j], LEAF[(k + ox + 2) % 3], [ox ? 1.5 : 0.75, 0.45, oz ? 1.5 : 0.75]);
        blob(0.07, [x, y + 0.14, z + j], "#7ac85a", [0.9, 1.5, 0.9]);
      } else if (crop === 1) {
        // Tomatoes on a stake: clusters of leaves up it, red and ripening fruit.
        b.bar([x + 0.06, y, z], [x + 0.06, y + 1.1, z], 0.014, "#8a6a42", 4);
        for (let n = 0; n < 3; n++) blob(0.13 - n * 0.02, [x + (n % 2 ? 0.05 : -0.03), y + 0.22 + n * 0.28, z + (n % 2 ? -0.03 : 0.04)], LEAF[n % 3], [1.1, 0.8, 1.1]);
        blob(0.045, [x + 0.1, y + 0.32, z + 0.07], "#c8402f");
        blob(0.04, [x - 0.09, y + 0.56, z + 0.07], "#e0702f");
        blob(0.035, [x + 0.08, y + 0.7, z - 0.05], "#c8402f");
      } else if (crop === 2) {
        // Peppers: a bushy plant, red and yellow fruit hanging under it.
        blob(0.035, [x, y + 0.12, z], "#4a7a32", [1, 3.2, 1]);
        blob(0.18, [x, y + 0.32, z], LEAF[k % 3], [1, 0.7, 1]);
        blob(0.12, [x + 0.08, y + 0.43, z - 0.05], LEAF[(k + 1) % 3]);
        blob(0.045, [x + 0.12, y + 0.22, z + 0.07], "#d23a2a", [0.8, 1.6, 0.8]);
        blob(0.04, [x - 0.11, y + 0.24, z - 0.06], "#e8c13a", [0.8, 1.6, 0.8]);
      } else {
        // Basil: a low, round clump.
        blob(0.12, [x, y + 0.08, z + j], "#5aa84a", [1.2, 0.8, 1.2]);
        blob(0.07, [x + 0.05, y + 0.16, z - 0.03], "#7ac85a");
      }
    }
    lit.box([3.6, 0.04, 0.1], [gh.x + 0.6, 2.15, z], "#e07ad6");
  });
  {
    // The hydroponic rack against the back, seedlings in rows on its trays, and the tank feeding it.
    const [x, z] = domePoint(gh, gh.door + Math.PI, gh.r - 0.7);
    for (const y of [0.45, 1.0, 1.55]) {
      b.box([0.5, 0.05, 2.2], [x, y, z], STEEL);
      b.box([0.42, 0.06, 2.1], [x, y + 0.05, z], "#2f6fd0");
      for (let k = 0; k < 7; k++) {
        const sz = z - 0.9 + k * 0.3;
        for (const [ox, oz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          blob(0.05, [x + ox * 0.05, y + 0.12, sz + oz * 0.05], LEAF[(k + ox + 3) % 3], [ox ? 1.5 : 0.75, 0.45, oz ? 1.5 : 0.75]);
      }
      lit.box([0.06, 0.02, 2.0], [x, y + 0.42, z], "#e07ad6");
    }
    for (const dz of [-1.05, 1.05]) b.bar([x, 0, z + dz], [x, 1.7, z + dz], 0.025, STEEL);
    const [tx, tz] = domePoint(gh, gh.door + Math.PI * 0.72, gh.r - 0.9);
    b.cylinder(0.45, 0.45, 1.3, [tx, 0.65, tz], "#9cc7da", undefined, 18);
    b.cylinder(0.47, 0.47, 0.06, [tx, 1.32, tz], STEEL, undefined, 18);
    b.box([0.12, 0.6, 0.02], [tx, 0.7, tz + 0.46], "#4fd8ff");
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

  // --- the dish, "the satellite": up its mast a deck, by a ladder; at its foot, the control hut ---
  {
    const A = ANTENNA;
    const g = heightAt(A.x, A.z);
    const top = g + DECK.y;
    // The tripod, under the deck, braced, on its feet.
    const feet = [0, 1, 2].map((k) => {
      const a = (k / 3) * Math.PI * 2;
      return [A.x + Math.sin(a) * 1.0, A.z + Math.cos(a) * 1.0] as [number, number];
    });
    feet.forEach(([fx, fz], k) => {
      const a = (k / 3) * Math.PI * 2;
      b.bar([fx, g, fz], [A.x + Math.sin(a) * 0.35, top - 0.08, A.z + Math.cos(a) * 0.35], 0.07, STEEL);
      b.cylinder(0.2, 0.26, 0.1, [fx, g + 0.05, fz], CONCRETE, undefined, 12);
      const [nx, nz] = feet[(k + 1) % 3];
      b.bar([fx, g + 0.9, fz], [(fx + nx) / 2 + (A.x - (fx + nx) / 2) * 0.35, g + 1.2, (fz + nz) / 2 + (A.z - (fz + nz) / 2) * 0.35], 0.025, STEEL);
    });
    // The deck: a grated disc, a kick plate round its edge, and its railing
    // (a top rail and a mid rail on posts), open where the ladder comes up.
    b.cylinder(DECK.r, DECK.r, 0.08, [A.x, top - 0.04, A.z], "#9a9ea4", undefined, 32);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      b.bar([A.x + Math.cos(a) * 0.3, top + 0.002, A.z + Math.sin(a) * 0.3], [A.x + Math.cos(a) * (DECK.r - 0.05), top + 0.002, A.z + Math.sin(a) * (DECK.r - 0.05)], 0.012, "#6d7278", 3);
    }
    const ring = (radius: number, y: number, tube: number, color: string) => {
      const arc = new THREE.TorusGeometry(radius, tube, 6, 48, Math.PI * 2 - DECK_GAP * 2);
      arc.rotateX(Math.PI / 2);
      arc.rotateY(-DECK_GAP);
      arc.translate(A.x, y, A.z);
      b.raw(arc, color);
    };
    const railR = DECK.r - 0.05;
    ring(railR, top + 1.0, 0.024, RAIL);
    ring(railR, top + 0.55, 0.018, RAIL);
    for (let k = 0; k <= 12; k++) {
      const a = DECK_GAP + (k / 12) * (Math.PI * 2 - DECK_GAP * 2);
      const [px, pz] = [A.x + Math.cos(a) * railR, A.z + Math.sin(a) * railR];
      b.bar([px, top, pz], [px, top + 1.0, pz], 0.02, RAIL);
      // The kick plate, a short panel between each pair of posts.
      if (k < 12) {
        const a2 = DECK_GAP + ((k + 0.5) / 12) * (Math.PI * 2 - DECK_GAP * 2);
        const span = ((Math.PI * 2 - DECK_GAP * 2) / 12) * railR;
        b.box([span, 0.12, 0.02], [A.x + Math.cos(a2) * railR, top + 0.06, A.z + Math.sin(a2) * railR], ORANGE, [0, -a2 + Math.PI / 2, 0]);
      }
    }
    // The ladder: two rails from the ground up past the deck's edge, rungs, a safety hoop at the top.
    for (const dz of [-LADDER.half, LADDER.half]) b.bar([LADDER.foot, g, LADDER.z + dz], [LADDER.top, top + 1.0, LADDER.z + dz], 0.028, RAIL);
    for (let k = 1; k <= 8; k++) {
      const t = k / 9;
      const x = LADDER.foot + (LADDER.top - LADDER.foot) * t;
      b.bar([x, g + (top - g) * t, LADDER.z - LADDER.half], [x, g + (top - g) * t, LADDER.z + LADDER.half], 0.02, RAIL);
    }
    // The mast, up from the deck to the dish's yoke.
    const pivotY = top + 1.75;
    b.cylinder(0.14, 0.19, pivotY - 0.3 - top, [A.x, top + (pivotY - 0.3 - top) / 2, A.z], STEEL, undefined, 14);
    b.cylinder(0.28, 0.28, 0.16, [A.x, pivotY - 0.3, A.z], DARK, undefined, 16);
    for (const side of [-1, 1]) b.bar([A.x + side * 0.26, pivotY - 0.3, A.z], [A.x + side * 0.26, pivotY + 0.05, A.z], 0.04, STEEL);
    // The dish: a true parabola, its back on the yoke, tilted up at the Earth (north, up);
    // its feed horn at the focus on three struts, a red beacon on it, a counterweight behind.
    const tilt = new THREE.Matrix4().makeRotationX(-(Math.PI / 2 - 0.42));
    const toWorld = new THREE.Matrix4().makeTranslation(A.x, pivotY, A.z).multiply(tilt);
    const P = (x: number, y: number, z: number): [number, number, number] => new THREE.Vector3(x, y, z).applyMatrix4(toWorld).toArray() as [number, number, number];
    const F = 0.7;
    const bowl = new THREE.LatheGeometry(Array.from({ length: 13 }, (_, i) => new THREE.Vector2((i / 12) * 1.4, ((i / 12) * 1.4) ** 2 / (4 * F))), 40);
    bowl.applyMatrix4(toWorld);
    b.raw(bowl, WHITE);
    const rim = new THREE.TorusGeometry(1.4, 0.035, 6, 40);
    rim.rotateX(Math.PI / 2);
    rim.translate(0, 1.4 ** 2 / (4 * F), 0);
    rim.applyMatrix4(toWorld);
    b.raw(rim, PANEL);
    const back = new THREE.CylinderGeometry(0.3, 0.38, 0.22, 16);
    back.translate(0, -0.05, 0);
    back.applyMatrix4(toWorld);
    b.raw(back, DARK);
    const horn = new THREE.CylinderGeometry(0.05, 0.12, 0.28, 12);
    horn.translate(0, F, 0);
    horn.applyMatrix4(toWorld);
    b.raw(horn, DARK);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.3;
      const r = 1.25;
      b.bar(P(Math.cos(a) * r, r ** 2 / (4 * F), Math.sin(a) * r), P(0, F - 0.1, 0), 0.014, STEEL);
    }
    lit.box([0.08, 0.08, 0.08], P(0, F + 0.18, 0), "#ff3b2f");
    b.box([0.45, 0.3, 0.3], P(0, -0.35, 0.55), DARK);
    // A service box against the railing's far side, its lights blinking.
    const sb: [number, number] = [A.x - 1.05, A.z - 0.35];
    b.box([0.55, 0.62, 0.34], [sb[0], top + 0.31, sb[1]], PANEL, [0, 0.32, 0]);
    b.box([0.5, 0.04, 0.3], [sb[0], top + 0.63, sb[1]], STEEL, [0, 0.32, 0]);
    for (let j = 0; j < 4; j++) lit.box([0.01, 0.04, 0.04], [sb[0] + 0.28, top + 0.46, sb[1] - 0.08 + j * 0.06], j % 2 ? "#7cff9e" : "#ff6b5a", [0, 0.32, 0]);

    // The control hut, on a concrete plinth set into the slope: walls with a
    // doorway on the south, a step up, a roof with an aerial, a lit sign band.
    const H = HUT;
    const fl = HUT_FLOOR;
    const front = H.z + H.d / 2;
    const t = 0.12;
    const side = (H.w - H.door) / 2;
    b.box([H.w + 0.36, fl - g + 0.7, H.d + 0.36], [H.x, (fl + g - 0.7) / 2, H.z], CONCRETE);
    b.box([H.w - 0.24, 0.02, H.d - 0.24], [H.x, fl + 0.01, H.z], "#8e9399");
    const wy = fl + H.h / 2;
    b.box([t, H.h, H.d], [H.x - H.w / 2 + t / 2, wy, H.z], WHITE);
    b.box([t, H.h, H.d], [H.x + H.w / 2 - t / 2, wy, H.z], WHITE);
    b.box([H.w, H.h, t], [H.x, wy, H.z - H.d / 2 + t / 2], WHITE);
    b.box([side, H.h, t], [H.x - H.w / 2 + side / 2, wy, front - t / 2], WHITE);
    b.box([side, H.h, t], [H.x + H.w / 2 - side / 2, wy, front - t / 2], WHITE);
    b.box([H.door, H.h - 2.15, t], [H.x, fl + 2.15 + (H.h - 2.15) / 2, front - t / 2], WHITE);
    for (const dx of [-H.door / 2, H.door / 2]) b.box([0.08, 2.15, t + 0.06], [H.x + dx, fl + 1.08, front - t / 2], STEEL);
    b.box([H.door + 0.16, 0.08, t + 0.06], [H.x, fl + 2.19, front - t / 2], STEEL);
    // The step up to the door, its edge striped.
    b.box([H.door + 0.3, fl - g + 0.02, 0.45], [H.x, (fl + g) / 2, front + 0.4], CONCRETE);
    b.box([H.door + 0.3, 0.012, 0.06], [H.x, fl + 0.016, front + 0.6], "#e8c13a");
    // Windows: the west wall's, one on the east, and one either side of the
    // door; each framed in steel and glazed on both faces of the wall.
    const pane = (x: number, z: number, along: "x" | "z", w: number, h: number) => {
      const out = along === "z" ? [0.02, h, w] : [w, h, 0.02];
      const frame = along === "z" ? [t + 0.06, h + 0.1, w + 0.1] : [w + 0.1, h + 0.1, t + 0.06];
      b.box(frame as [number, number, number], [x, fl + 1.5, z], STEEL);
      for (const k of [-1, 1]) {
        const ox = along === "z" ? k * (t / 2 + 0.035) : 0;
        const oz = along === "x" ? k * (t / 2 + 0.035) : 0;
        lit.box(out as [number, number, number], [x + ox, fl + 1.5, z + oz], k < 0 ? "#1c2a44" : "#24365a");
        // A glint across the glass.
        lit.box((along === "z" ? [0.021, 0.04, w * 0.6] : [w * 0.6, 0.04, 0.021]) as [number, number, number], [x + ox * 1.01, fl + 1.62, z + oz * 1.01], "#6d86b0");
      }
    };
    pane(H.x - H.w / 2 + t / 2, H.z - 0.3, "z", 0.8, 0.5);
    pane(H.x + H.w / 2 - t / 2, H.z + 0.2, "z", 0.8, 0.5);
    pane(H.x - H.w / 2 + side / 2, front - t / 2, "x", 0.5, 0.45);
    pane(H.x + H.w / 2 - side / 2, front - t / 2, "x", 0.5, 0.45);
    b.box([H.w + 0.2, 0.14, H.d + 0.2], [H.x, fl + H.h + 0.07, H.z], PANEL);
    b.box([H.w + 0.24, 0.1, 0.1], [H.x, fl + H.h - 0.3, front + 0.01], ORANGE);
    b.bar([H.x + 1.0, fl + H.h + 0.14, H.z - 1.0], [H.x + 1.0, fl + H.h + 1.5, H.z - 1.0], 0.02, STEEL);
    lit.box([0.06, 0.06, 0.06], [H.x + 1.0, fl + H.h + 1.53, H.z - 1.0], "#ff3b2f");
    // Inside: the console along the north wall, a keyboard, a headset; three
    // monitors over it on an arm (their screens are their own, textured);
    // the server rack; the chair; a clock, a map of the Moon; an
    // extinguisher; a cable tray and a light overhead.
    const C = HUT_CONSOLE;
    b.box([2.0, 0.82, 0.6], [C.x, fl + 0.41, C.z], DARK);
    b.box([2.04, 0.05, 0.66], [C.x, fl + 0.845, C.z + 0.02], "#4a4f58");
    b.box([0.7, 0.02, 0.2], [C.x, fl + 0.88, C.z + 0.12], "#2c3038");
    for (let k = 0; k < 12; k++) b.box([0.04, 0.012, 0.04], [C.x - 0.27 + k * 0.05, fl + 0.895, C.z + 0.1], "#4a4f58");
    b.box([0.12, 0.02, 0.18], [C.x + 0.55, fl + 0.88, C.z + 0.12], "#2c3038");
    for (let k = 0; k < 10; k++) lit.box([0.04, 0.012, 0.03], [C.x - 0.9 + k * 0.05, fl + 0.88, C.z - 0.2], k % 3 ? "#7cff9e" : "#ff6b5a");
    b.box([1.9, 0.05, 0.05], [C.x, fl + 1.12, C.z - 0.22], STEEL);
    for (const dx of [-0.65, 0, 0.65]) {
      b.box([0.6, 0.4, 0.04], [C.x + dx, fl + 1.38, C.z - 0.24], DARK);
      b.bar([C.x + dx, fl + 1.12, C.z - 0.22], [C.x + dx, fl + 1.2, C.z - 0.24], 0.02, STEEL);
    }
    const Rk = HUT_RACK;
    b.box([0.6, 1.9, 0.9], [Rk.x, fl + 0.95, Rk.z], "#2a2d33");
    for (let k = 0; k < 8; k++) {
      b.box([0.02, 0.16, 0.8], [Rk.x + 0.31, fl + 0.3 + k * 0.2, Rk.z], "#3a3f47");
      for (let j = 0; j < 4; j++) lit.box([0.01, 0.03, 0.03], [Rk.x + 0.325, fl + 0.3 + k * 0.2, Rk.z - 0.3 + j * 0.2], (k + j) % 3 === 0 ? "#ff6b5a" : "#7cff9e");
    }
    const S = HUT_CHAIR;
    b.cylinder(0.24, 0.24, 0.08, [S.x, fl + 0.42, S.z], ORANGE, undefined, 16);
    b.box([0.45, 0.45, 0.06], [S.x, fl + 0.7, S.z + 0.22], ORANGE);
    b.bar([S.x, fl, S.z], [S.x, fl + 0.4, S.z], 0.04, STEEL);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      b.bar([S.x, fl + 0.05, S.z], [S.x + Math.cos(a) * 0.28, fl + 0.03, S.z + Math.sin(a) * 0.28], 0.02, DARK);
    }
    b.cylinder(0.16, 0.16, 0.03, [H.x + H.w / 2 - 0.07, fl + 1.95, H.z - 0.6], WHITE, [0, 0, Math.PI / 2], 20);
    lit.box([0.005, 0.02, 0.12], [H.x + H.w / 2 - 0.09, fl + 1.97, H.z - 0.6], "#2c3038");
    b.cylinder(0.08, 0.08, 0.45, [H.x + H.w / 2 - 0.2, fl + 0.3, front - 0.35], "#c8302b", undefined, 12);
    b.box([1.8, 0.06, 0.25], [H.x, fl + H.h - 0.15, H.z - H.d / 2 + 0.3], STEEL);
    lit.box([1.2, 0.04, 0.2], [H.x, fl + H.h - 0.06, H.z + 0.2], "#fff3d6");
    // Cables: from the hut to the habitat along the ground, and the dish's own to the hut.
    const hab2 = DOMES[0];
    const [ex, ez] = domePoint(hab2, Math.atan2(H.x + H.w / 2 - hab2.x, H.z - hab2.z), hab2.r);
    b.bar([H.x + H.w / 2 + 0.2, g + 0.05, H.z], [ex, 0.05, ez], 0.04, DARK);
    b.bar([feet[2][0], g + 0.05, feet[2][1]], [H.x + H.w / 2 + 0.2, g + 0.05, H.z - 0.6], 0.035, DARK);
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
/** Each airlock's tunnel: glass, seen from both sides (it was a one-sided panel, see-through from outside). */
function AirlockGlass({ material }: { material: THREE.Material }) {
  const geometry = useMemo(() => {
    const parts = DOMES.map((dome) => {
      const [ax, az] = domePoint(dome, dome.door, dome.r + AIRLOCK.length / 2 - 0.2);
      const tube = new THREE.CylinderGeometry(AIRLOCK.radius, AIRLOCK.radius, AIRLOCK.length, 28, 1, true, -Math.PI / 2, Math.PI);
      tube.rotateX(Math.PI / 2);
      tube.rotateY(dome.door);
      tube.translate(ax, 1.1, az);
      return tube;
    });
    const merged = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} renderOrder={1} raycast={noRaycast} userData={nav} />;
}

/** How near someone must come for the hut's door to open, metres. */
const HUT_DOOR_REACH = 1.9;

/** The control hut's door: a panel with a small window that slides aside into the wall as someone comes near. */
function HutDoor({ people }: { people: () => [number, number][] }) {
  const leaf = useRef<THREE.Group>(null);
  const open = useRef(0);
  const wants = useRef(false);
  const built = useMemo(() => {
    const b = new Builder();
    const lit = new Builder();
    b.box([HUT.door - 0.04, 2.1, 0.05], [0, 1.05, 0], PANEL);
    b.box([HUT.door - 0.04, 0.12, 0.055], [0, 0.3, 0], ORANGE);
    b.box([0.04, 0.22, 0.07], [HUT.door / 2 - 0.16, 1.05, 0], STEEL);
    for (const z of [-0.03, 0.03]) lit.box([0.3, 0.4, 0.005], [0, 1.55, z], "#24365a");
    b.box([0.38, 0.48, 0.052], [0, 1.55, 0], STEEL);
    return { solid: b.build(), lit: lit.build() };
  }, []);
  const materials = useMemo(() => ({ solid: paint({ side: THREE.DoubleSide }), lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) }), []);
  useEffect(
    () => () => {
      built.solid.dispose();
      built.lit.dispose();
      materials.solid.dispose();
      materials.lit.dispose();
    },
    [built, materials]
  );
  const front = HUT.z + HUT.d / 2 - 0.06;
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const near = people();
    const want = near.some(([x, z]) => Math.hypot(x - HUT.x, z - front) < HUT_DOOR_REACH);
    if (want !== wants.current) {
      wants.current = want;
      const [sx, sz] = near[0] ?? [0, 0];
      const d = Math.hypot(sx - HUT.x, sz - front);
      if (d < 12) playDoorSlide(0.45, d);
    }
    open.current += ((want ? 1 : 0) - open.current) * (1 - Math.exp(-7 * dt));
    HUT_DOOR_OBSTACLE.disabled = open.current > 0.5;
    if (leaf.current) leaf.current.position.x = HUT.x + open.current * (HUT.door - 0.1);
  });
  return (
    <group ref={leaf} position={[HUT.x, HUT_FLOOR, front - 0.03]}>
      <mesh geometry={built.solid} material={materials.solid} castShadow receiveShadow userData={nav} />
      <mesh geometry={built.lit} material={materials.lit} raycast={noRaycast} userData={nav} />
    </group>
  );
}

function AirlockDoors({ people }: { people: () => [number, number][] }) {
  const leaves = useRef<THREE.Group[]>([]);
  const open = useRef(AIRLOCK_DOORS.map(() => 0));
  const wants = useRef(AIRLOCK_DOORS.map(() => false));
  const geometry = useMemo(() => new THREE.BoxGeometry(AIRLOCK.radius, 2.2, 0.07), []);
  const face = useMemo(doorTexture, []);
  const material = useMemo(() => new THREE.MeshLambertMaterial({ map: face }), [face]);
  const stripe = useMemo(() => new THREE.MeshBasicMaterial({ color: "#e8c13a", toneMapped: false }), []);
  const stripeGeometry = useMemo(() => new THREE.BoxGeometry(AIRLOCK.radius * 0.8, 0.08, 0.075), []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      face.dispose();
      stripe.dispose();
      stripeGeometry.dispose();
    },
    [geometry, material, face, stripe, stripeGeometry]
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
        if (d < 14) {
          playDoorSlide(0.55, d);
          playAirlock(want, d);
        }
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

/** The screens on the habitat's consoles and the hut's monitors: each its own picture (screens.ts). */
function Screens() {
  const textures = useMemo(() => ({ hab: HAB_SCREENS.map((make) => make()), hut: HUT_SCREENS.map((make) => make()) }), []);
  useEffect(() => () => [...textures.hab, ...textures.hut].forEach((t) => t.dispose()), [textures]);
  const hab = DOMES[0];
  const C = HUT_CONSOLE;
  return (
    <>
      {HAB_CONSOLES.map((a, i) => {
        const [x, z] = domePoint(hab, a, hab.r - 0.8 - 0.03);
        return (
          <mesh key={`hab-${i}`} position={[x, 1.38, z]} rotation={[0, a + Math.PI, 0]} raycast={noRaycast} userData={nav}>
            <planeGeometry args={[0.92, 0.52]} />
            <meshBasicMaterial map={textures.hab[i]} toneMapped={false} />
          </mesh>
        );
      })}
      {[-0.65, 0, 0.65].map((dx, i) => (
        <mesh key={`hut-${i}`} position={[C.x + dx, HUT_FLOOR + 1.38, C.z - 0.24 + 0.025]} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[0.54, 0.34]} />
          <meshBasicMaterial map={textures.hut[i]} toneMapped={false} />
        </mesh>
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
      deck: deckTexture(),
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
      deck: new THREE.MeshLambertMaterial({ map: textures.deck, lightMap: white, lightMapIntensity: 0.6 }),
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
      {/* Steel decking over each dome's floor. */}
      {DOMES.map((dome) => (
        <mesh key={`deck-${dome.id}`} position={[dome.x, 0.085, dome.z]} rotation={[-Math.PI / 2, 0, 0]} material={materials.deck} receiveShadow raycast={noRaycast} userData={nav}>
          <circleGeometry args={[dome.r - 0.2, 48]} />
        </mesh>
      ))}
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
      <AirlockGlass material={materials.glass} />
      <HutDoor people={people} />
      <Screens />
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
