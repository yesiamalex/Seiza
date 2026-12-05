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
import { AIRLOCK, AIRLOCK_DOORS, ANTENNA, BUNKS, bunk, DECK, DOMES, GALLEY_ANGLE, HAB_CONSOLES, HUT, HUT_CHAIR, HUT_CONSOLE, HUT_RACK, LADDER, LOCKER_ANGLES, RACK_OFF, BED_ROWS, DECK_GAP, HUT_FLOOR, doorHalf, DOOR_OBSTACLES, DOOR_REACH, HUT_DOOR_OBSTACLE, domePoint, FLAG, GH_BENCH, GH_TABLE, heightAt, LANDER, SOLAR, TABLE, type AirlockDoor } from "./moon";

const nav = { navIgnore: true };
const WHITE = "#e9e7e2";
const PANEL = "#c9cdd2";
const STEEL = "#7d838a";
const DARK = "#2c3038";
const RAIL = "#d8d8d8";
const CONCRETE = "#a7a39a";
const ORANGE = "#e07a3f";

/**
 * A spacesuit hung on its rack, its front toward `face`: a hard upper torso
 * with its chest controls and a mission patch, the life-support pack on its
 * back, bearing rings at the neck, shoulders, elbows, waist, and knees, soft
 * sleeves and legs between them with a coloured stripe (red for one suit,
 * blue for the other, as crews tell theirs apart), dark gloves, and boots.
 */
function hangSuit(b: Builder, lit: Builder, x: number, z: number, face: number, accent: string) {
  const fwd: [number, number] = [Math.sin(face), Math.cos(face)];
  const side: [number, number] = [Math.cos(face), -Math.sin(face)];
  const at = (s: number, y: number, f = 0): [number, number, number] => [x + side[0] * s + fwd[0] * f, y, z + side[1] * s + fwd[1] * f];
  const turn: [number, number, number] = [0, face, 0];
  const place = (g: THREE.BufferGeometry, p: [number, number, number], color: string) => {
    g.rotateY(face);
    g.translate(...p);
    b.raw(g, color);
  };
  const RING = "#b6bcc4";
  const GLOVE = "#4f5967";
  const BOOT = "#3b3f46";
  // The hard upper torso, rounded over the shoulders; the neck ring on top.
  place(new THREE.CylinderGeometry(0.24, 0.21, 0.5, 20).scale(1, 1, 0.68), at(0, 1.33), WHITE);
  place(new THREE.SphereGeometry(0.24, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 0.68), at(0, 1.58), WHITE);
  place(new THREE.TorusGeometry(0.11, 0.026, 8, 22).rotateX(Math.PI / 2), at(0, 1.68), RING);
  // Its chest controls: a grey box, three lit buttons, a dial.
  b.box([0.26, 0.13, 0.07], at(0, 1.36, 0.165), PANEL, turn);
  ["#7cff9e", "#ffb02e", "#4fd8ff"].forEach((c, k) => lit.box([0.03, 0.03, 0.01], at(-0.07 + k * 0.05, 1.37, 0.203), c, turn));
  place(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 12).rotateX(Math.PI / 2), at(0.09, 1.34, 0.205), "#2c3038");
  // The mission patch, on the left of the chest.
  place(new THREE.CylinderGeometry(0.045, 0.045, 0.006, 16).rotateX(Math.PI / 2), at(-0.15, 1.5, 0.15), accent);
  place(new THREE.CylinderGeometry(0.03, 0.03, 0.007, 16).rotateX(Math.PI / 2), at(-0.15, 1.5, 0.151), "#f4f2ec");
  // The life-support pack on its back: a white case, its grey side panels, the radio's stub.
  b.box([0.46, 0.6, 0.2], at(0, 1.33, -0.25), WHITE, turn);
  for (const s of [-1, 1]) b.box([0.02, 0.5, 0.16], at(s * 0.235, 1.33, -0.25), PANEL, turn);
  b.bar(at(0.16, 1.63, -0.3), at(0.16, 1.82, -0.3), 0.008, "#9aa0a6");
  // Waist: its bearing ring, and the soft brief under it.
  place(new THREE.TorusGeometry(0.205, 0.024, 8, 24).rotateX(Math.PI / 2).scale(1, 1, 0.7), at(0, 1.07), RING);
  place(new THREE.CylinderGeometry(0.21, 0.19, 0.18, 18).scale(1, 1, 0.7), at(0, 0.97), WHITE);
  // Arms, from the shoulder's bearing, out a little and down: sleeve, elbow ring, sleeve, wrist ring, glove.
  for (const s of [-1, 1]) {
    const shoulder = at(s * 0.29, 1.52);
    const elbow = at(s * 0.33, 1.2, 0.02);
    const wrist = at(s * 0.31, 0.96, 0.05);
    b.bar(at(s * 0.25, 1.53), at(s * 0.32, 1.51), 0.088, RING);
    b.bar(shoulder, elbow, 0.072, WHITE);
    b.bar(at(s * 0.31, 1.4, 0.01), at(s * 0.315, 1.36, 0.012), 0.076, accent);
    b.bar(at(s * 0.33, 1.23, 0.018), at(s * 0.33, 1.18, 0.022), 0.079, RING);
    b.bar(elbow, wrist, 0.065, WHITE);
    b.bar(at(s * 0.31, 0.99, 0.048), at(s * 0.31, 0.95, 0.05), 0.07, RING);
    place(new THREE.SphereGeometry(0.06, 12, 10).scale(0.9, 1.25, 0.7), at(s * 0.31, 0.87, 0.06), GLOVE);
  }
  // Legs: thigh, the stripe, knee ring, shin, and the boots, their soles.
  for (const s of [-1, 1]) {
    b.bar(at(s * 0.11, 0.92), at(s * 0.12, 0.56), 0.09, WHITE);
    b.bar(at(s * 0.115, 0.78), at(s * 0.116, 0.72), 0.094, accent);
    b.bar(at(s * 0.12, 0.58), at(s * 0.12, 0.52), 0.095, RING);
    b.bar(at(s * 0.12, 0.54), at(s * 0.12, 0.16), 0.085, WHITE);
    b.box([0.17, 0.15, 0.3], at(s * 0.12, 0.085, 0.04), BOOT, turn);
    b.box([0.18, 0.03, 0.32], at(s * 0.12, 0.015, 0.04), "#1f2226", turn);
  }
  // Its name strip, over the chest's right.
  b.box([0.14, 0.05, 0.01], at(0.13, 1.5, 0.152), ORANGE, turn);
}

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
      const y = PORTHOLE_Y;
      const rr = Math.sqrt(dome.r * dome.r - y * y);
      const aim = new THREE.Object3D();
      for (const a of portholeAngles(dome)) {
        const nx = Math.sin(a) * rr;
        const nz = Math.cos(a) * rr;
        const normal = new THREE.Vector3(nx, y, nz).normalize();
        // (Its glass is PortholeGlass: the shell has a real hole here now.)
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
    const band = new THREE.TorusGeometry(dome.r + 0.02, 0.07, 6, 64, Math.PI * 2 - doorHalf(dome) * 2);
    band.rotateZ(Math.PI / 2 - dome.door + doorHalf(dome));
    band.rotateX(Math.PI / 2);
    band.translate(dome.x, 0.55, dome.z);
    if (dome.id === "habitat") b.raw(band, ORANGE);
    // (Its ring of light round the top inside is MoonLights', to switch.)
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
    // Where the tube meets the dome: a collar plate, the doorway's full
    // width and height with the tube's profile cut out of it, so the arch's
    // shoulders don't leave two open corners onto the regolith.
    {
      const hw = Math.sin(doorHalf(dome)) * dome.r + 0.06;
      const R = AIRLOCK.radius;
      const collar = new THREE.Shape();
      collar.moveTo(-hw, 0);
      collar.lineTo(hw, 0);
      collar.lineTo(hw, 2.5);
      collar.lineTo(-hw, 2.5);
      collar.closePath();
      const hole = new THREE.Path();
      hole.moveTo(-R, 0);
      hole.lineTo(-R, 1.1);
      hole.absarc(0, 1.1, R, Math.PI, 0, true);
      hole.lineTo(R, 0);
      hole.closePath();
      collar.holes.push(hole);
      const plate = new THREE.ShapeGeometry(collar, 24);
      plate.rotateY(dome.door);
      const [px, pz] = domePoint(dome, dome.door, Math.cos(doorHalf(dome)) * dome.r - 0.02);
      plate.translate(px, 0, pz);
      b.raw(plate, WHITE);
    }
    b.bar([ax - Math.sin(dome.door) * (AIRLOCK.length / 2), 1.1 + AIRLOCK.radius + 0.01, az - Math.cos(dome.door) * (AIRLOCK.length / 2)], [ax + Math.sin(dome.door) * (AIRLOCK.length / 2), 1.1 + AIRLOCK.radius + 0.01, az + Math.cos(dome.door) * (AIRLOCK.length / 2)], 0.04, STEEL);
    b.box([AIRLOCK.radius * 2, 0.1, AIRLOCK.length], [ax, 0.05, az], "#9a9ea4", [0, dome.door, 0]);
    // Kick plates along the foot of its glass walls, steel, so the glass
    // stands on something instead of meeting the floor's edge.
    for (const side of [-1, 1]) b.box([0.06, 0.14, AIRLOCK.length], [ax + Math.cos(dome.door) * side * (AIRLOCK.radius - 0.03), 0.17, az - Math.sin(dome.door) * side * (AIRLOCK.radius - 0.03)], STEEL, [0, dome.door, 0]);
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
    [-0.45, 0.45].forEach((d, i) => {
      const [sx, sz] = along(d);
      hangSuit(b, lit, sx, sz, face, i === 0 ? "#c8302b" : "#2f6fd0");
      // Its helmet on the shelf above: the shell, a gold visor, its two lamps.
      const helmet = new THREE.SphereGeometry(0.17, 18, 14);
      helmet.translate(sx, 2.06, sz);
      b.raw(helmet, WHITE);
      const visor = new THREE.SphereGeometry(0.172, 18, 10, face + Math.PI / 2 - 0.9, 1.8, 0.9, 0.9);
      visor.translate(sx, 2.06, sz);
      b.raw(visor, "#c9961a");
      for (const side of [-1, 1]) {
        const [lx, lz] = [sx + Math.cos(face) * side * 0.12 + Math.sin(face) * 0.1, sz - Math.sin(face) * side * 0.12 + Math.cos(face) * 0.1];
        b.box([0.05, 0.04, 0.06], [lx, 2.2, lz], "#d9dde2", [0, face, 0]);
        lit.box([0.035, 0.025, 0.01], [lx + Math.sin(face) * 0.031, 2.2, lz + Math.cos(face) * 0.031], "#fff6d8", [0, face, 0]);
      }
    });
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
  // A swivel chair at each console: a padded seat and back on a gas post,
  // a five-spoke base on casters (moonSeats sits you in it, facing the screen).
  HAB_CONSOLES.forEach((a) => {
    const [x, z] = domePoint(hab, a, hab.r - 1.75);
    const out = [Math.sin(a), Math.cos(a)];
    b.cylinder(0.22, 0.22, 0.07, [x, 0.46, z], "#5d7a9a", undefined, 16);
    b.box([0.4, 0.42, 0.06], [x - out[0] * 0.21, 0.74, z - out[1] * 0.21], "#5d7a9a", [0, a, 0]);
    b.bar([x - out[0] * 0.18, 0.46, z - out[1] * 0.18], [x - out[0] * 0.2, 0.56, z - out[1] * 0.2], 0.02, STEEL);
    b.bar([x, 0.08, z], [x, 0.43, z], 0.025, STEEL);
    for (let k = 0; k < 5; k++) {
      const s = a + (k / 5) * Math.PI * 2;
      const fx = x + Math.sin(s) * 0.26;
      const fz = z + Math.cos(s) * 0.26;
      b.bar([x, 0.07, z], [fx, 0.05, fz], 0.016, STEEL);
      b.raw(new THREE.SphereGeometry(0.025, 8, 6).translate(fx, 0.025, fz), DARK);
    }
    // The armrests.
    for (const side of [-1, 1]) {
      const ax = x + Math.cos(a) * side * 0.22;
      const az = z - Math.sin(a) * side * 0.22;
      b.box([0.05, 0.03, 0.26], [ax, 0.66, az], DARK, [0, a, 0]);
      b.bar([ax, 0.5, az], [ax, 0.65, az], 0.012, STEEL);
    }
  });
  // The galley: a counter with a steel top, a sink and its tap, a kettle and
  // mugs, a cutting board; a water cooler with its bottle, two taps and a
  // drip tray; cupboards above with handles; a backsplash.
  {
    const a = GALLEY_ANGLE;
    const [x, z] = domePoint(hab, a, hab.r - 0.9);
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    // Along the counter (across the dome's radius), and into the room.
    const at = (side: number, inward: number, y: number): [number, number, number] => [x + ca * side - sa * inward, y, z - sa * side - ca * inward];
    b.box([1.6, 0.88, 0.6], [x, 0.44, z], "#d9d6cf", [0, a, 0]);
    for (const side of [-0.4, 0.4]) b.box([0.7, 0.8, 0.01], at(side, 0.301, 0.46), "#c9c5bc", [0, a, 0]);
    for (const side of [-0.12, 0.12]) b.box([0.012, 0.012, 0.14], at(side, 0.31, 0.75), STEEL, [0, a, Math.PI / 2]);
    b.box([1.62, 0.04, 0.64], [x, 0.9, z], "#b9bec2", [0, a, 0]);
    b.box([1.6, 0.3, 0.02], at(0, -0.3, 1.07), "#e8ecef", [0, a, 0]);
    // The sink: its basin let into the top, the water standing in it, the tap.
    b.box([0.42, 0.015, 0.34], at(-0.35, 0.02, 0.92), "#7f858c", [0, a, 0]);
    b.box([0.38, 0.004, 0.3], at(-0.35, 0.02, 0.925), "#6f9aa3", [0, a, 0]);
    b.bar(at(-0.35, -0.2, 0.92), at(-0.35, -0.2, 1.12), 0.015, STEEL);
    b.bar(at(-0.35, -0.2, 1.12), at(-0.35, -0.05, 1.1), 0.012, STEEL);
    b.box([0.06, 0.02, 0.02], at(-0.27, -0.2, 0.96), STEEL, [0, a, 0]);
    // The kettle, two mugs, a cutting board with a knife.
    b.cylinder(0.07, 0.08, 0.17, at(0.05, -0.08, 1.005), "#c8402f", undefined, 14);
    b.cylinder(0.02, 0.02, 0.03, at(0.05, -0.08, 1.105), "#2b2d30", undefined, 8);
    b.bar(at(0.05, -0.15, 1.05), at(0.05, -0.15, 1.12), 0.01, "#2b2d30");
    for (const k of [0, 1]) b.cylinder(0.035, 0.032, 0.09, at(0.2 + k * 0.1, 0.12, 0.965), k ? "#f4f2ec" : "#2f6fd0", undefined, 12);
    b.box([0.32, 0.02, 0.22], at(0.2, -0.08, 0.93), "#c9a46a", [0, a, 0]);
    b.box([0.18, 0.005, 0.025], at(0.2, -0.06, 0.943), STEEL, [0, a + 0.3, 0]);
    // The cupboards above, two doors with handles.
    b.box([1.4, 0.5, 0.35], at(0, -0.12, 1.9), "#d9d6cf", [0, a, 0]);
    for (const side of [-0.35, 0.35]) {
      b.box([0.66, 0.46, 0.01], at(side, 0.056, 1.9), "#e6e3dc", [0, a, 0]);
      b.box([0.012, 0.1, 0.02], at(side + (side < 0 ? 0.28 : -0.28), 0.07, 1.8), STEEL, [0, a, 0]);
    }
    // The water cooler, beside the counter: a pale base, a blue bottle
    // upside down on it, a cold tap and a hot one, a drip tray.
    const cool = (inward: number, y: number) => at(0.98, inward, y);
    b.box([0.3, 1.0, 0.3], cool(0, 0.5), "#e6e8ea", [0, a, 0]);
    b.cylinder(0.12, 0.12, 0.34, cool(0, 1.19), "#7fc4e0", undefined, 16);
    b.cylinder(0.05, 0.12, 0.06, cool(0, 1.03), "#7fc4e0", undefined, 16);
    b.cylinder(0.04, 0.04, 0.03, cool(0, 1.375), "#2f6fd0", undefined, 12);
    for (const [k, color] of [[-0.07, "#2f6fd0"], [0.07, "#d9362b"]] as const) b.box([0.04, 0.05, 0.05], [cool(0.17, 0.78)[0] + ca * k, 0.78, cool(0.17, 0.78)[2] - sa * k], color, [0, a, 0]);
    b.box([0.22, 0.02, 0.1], cool(0.19, 0.62), "#9da3a8", [0, a, 0]);
    lit.box([0.04, 0.04, 0.02], cool(0.155, 0.9), "#4fd8ff", [0, a, 0]);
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
  // A research bench by the door: a white top on steel legs, a microscope,
  // seedling trays under a little grow light, a tablet of readings; two
  // stools. And a bench facing the beds, to sit among the plants.
  {
    const { x, z } = GH_TABLE;
    b.box([1.3, 0.05, 0.75], [x, 0.78, z], "#eef1f4");
    for (const [dx, dz] of [[-0.6, -0.32], [0.6, -0.32], [-0.6, 0.32], [0.6, 0.32]]) b.box([0.05, 0.76, 0.05], [x + dx, 0.38, z + dz], STEEL);
    b.box([1.2, 0.03, 0.65], [x, 0.2, z], STEEL);
    // The microscope: a heavy foot, its curved arm, the stage with its clips
    // and a slide on it, the light under the stage, the nosepiece and its
    // three objectives, the body tube, two eyepieces angled toward the stool,
    // and the focus knobs either side.
    {
      const mx = x - 0.35;
      const mz = z - 0.05;
      const ink = "#2c3038";
      b.box([0.16, 0.03, 0.2], [mx, 0.82, mz], ink);
      b.box([0.14, 0.012, 0.18], [mx, 0.838, mz], "#3a3f47");
      b.bar([mx, 0.84, mz - 0.08], [mx, 1.0, mz - 0.09], 0.022, ink);
      b.bar([mx, 1.0, mz - 0.09], [mx, 1.12, mz - 0.04], 0.02, ink);
      b.box([0.14, 0.012, 0.12], [mx, 0.91, mz + 0.01], ink);
      lit.raw(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 12).translate(mx, 0.918, mz + 0.01), "#fff6d6");
      b.box([0.075, 0.002, 0.026], [mx, 0.918, mz + 0.01], "#dff3ff");
      lit.box([0.01, 0.003, 0.01], [mx, 0.9205, mz + 0.01], "#c79bff");
      for (const side of [-1, 1]) b.bar([mx + side * 0.035, 0.919, mz - 0.02], [mx + side * 0.03, 0.919, mz + 0.03], 0.003, STEEL);
      b.cylinder(0.025, 0.025, 0.03, [mx, 0.88, mz + 0.01], "#3a3f47", undefined, 10);
      lit.raw(new THREE.CylinderGeometry(0.01, 0.01, 0.004, 10).translate(mx, 0.896, mz + 0.01), "#fff6d6");
      for (const side of [-1, 1]) b.cylinder(0.022, 0.022, 0.015, [mx + side * 0.03, 0.97, mz - 0.075], "#4a4f58", [0, 0, Math.PI / 2], 12);
      b.cylinder(0.033, 0.03, 0.025, [mx, 1.06, mz + 0.01], "#e8e8ea", undefined, 14);
      for (let k = 0; k < 3; k++) {
        const s = (k / 3) * Math.PI * 2;
        b.bar([mx + Math.sin(s) * 0.018, 1.048, mz + 0.01 + Math.cos(s) * 0.018], [mx + Math.sin(s) * 0.02, 1.0, mz + 0.01 + Math.cos(s) * 0.02], 0.007, k === 0 ? "#e8c13a" : "#c9ccd0");
      }
      b.bar([mx, 1.07, mz + 0.0], [mx, 1.14, mz - 0.02], 0.022, "#e8e8ea");
      for (const side of [-1, 1]) b.bar([mx + side * 0.018, 1.14, mz - 0.02], [mx + side * 0.024, 1.19, mz + 0.03], 0.011, ink);
    }
    // Lab glass along the back of the bench: a beaker, a flask, a rack of
    // test tubes, a pipette, a notebook and pen.
    b.cylinder(0.035, 0.035, 0.09, [x + 0.52, 0.85, z - 0.28], "#dff3ff", undefined, 12);
    b.cylinder(0.033, 0.033, 0.04, [x + 0.52, 0.825, z - 0.28], "#9fe07a", undefined, 12);
    b.cylinder(0.012, 0.045, 0.1, [x + 0.42, 0.855, z - 0.28], "#dff3ff", undefined, 12);
    b.box([0.16, 0.05, 0.05], [x + 0.25, 0.83, z - 0.3], STEEL);
    for (let i = 0; i < 5; i++) b.cylinder(0.007, 0.007, 0.09, [x + 0.19 + i * 0.03, 0.855, z - 0.3], ["#e94f3d", "#9fe07a", "#8fd3ff", "#f2c94c", "#c79bff"][i], undefined, 6);
    b.bar([x + 0.05, 0.81, z + 0.05], [x + 0.18, 0.81, z + 0.15], 0.004, "#f4f2ec");
    b.box([0.2, 0.012, 0.26], [x - 0.08, 0.81, z + 0.1], "#2f5fa8", [0, 0.2, 0]);
    b.box([0.18, 0.002, 0.24], [x - 0.08, 0.817, z + 0.1], "#f4f2ec", [0, 0.2, 0]);
    b.bar([x + 0.04, 0.82, z + 0.12], [x + 0.03, 0.82, z + 0.25], 0.004, "#2b2d30");
    // Seedling trays, their sprouts.
    for (const k of [0, 1]) {
      const tx = x + 0.12 + k * 0.3;
      b.box([0.26, 0.05, 0.36], [tx, 0.83, z - 0.1], "#2a2a2a");
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) b.box([0.03, 0.04, 0.03], [tx - 0.08 + i * 0.08, 0.875, z - 0.23 + j * 0.085], "#6fbf4a");
    }
    b.bar([x + 0.27, 0.8, z - 0.3], [x + 0.27, 1.25, z - 0.3], 0.012, STEEL);
    b.box([0.62, 0.03, 0.12], [x + 0.27, 1.25, z - 0.18], STEEL);
    lit.box([0.56, 0.01, 0.08], [x + 0.27, 1.234, z - 0.18], "#f2a6ff");
    // A tablet of readings, propped toward the stools.
    b.box([0.24, 0.16, 0.015], [x - 0.02, 0.88, z + 0.18], "#1b1d22", [-0.5, 0, 0]);
    lit.box([0.21, 0.13, 0.002], [x - 0.02, 0.882, z + 0.19], "#7ee0c4", [-0.5, 0, 0]);
    for (const dx of [-0.35, 0.35]) {
      b.cylinder(0.17, 0.17, 0.05, [x + dx, 0.47, z + 0.75], "#3c6e8f", undefined, 16);
      b.bar([x + dx, 0.02, z + 0.75], [x + dx, 0.45, z + 0.75], 0.025, STEEL);
      b.cylinder(0.16, 0.18, 0.02, [x + dx, 0.01, z + 0.75], STEEL, undefined, 12);
    }
  }
  {
    // Along the wall, its back to it, facing into the dome.
    const { x, z, angle, along } = GH_BENCH;
    const out: [number, number] = [Math.sin(angle), Math.cos(angle)];
    const turn: [number, number, number] = [0, angle, 0];
    b.box([1.5, 0.06, 0.42], [x, 0.44, z], "#9a6e45", turn);
    b.box([1.5, 0.4, 0.06], [x + out[0] * 0.2, 0.68, z + out[1] * 0.2], "#9a6e45", turn);
    for (const d of [-0.65, 0.65]) b.box([0.06, 0.42, 0.38], [x + along[0] * d, 0.21, z + along[1] * d], STEEL, turn);
  }
  // The greenhouse's frame: ribs over the glass.
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    let prev: [number, number, number] | null = null;
    for (let t = 0; t <= 8; t++) {
      const th = (t / 8) * (Math.PI / 2);
      const p: [number, number, number] = [gh.x + Math.sin(a) * Math.cos(th) * gh.r, Math.sin(th) * gh.r, gh.z + Math.cos(a) * Math.cos(th) * gh.r];
      if (prev && !(t <= 3 && Math.abs(((a - gh.door + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < doorHalf(gh))) b.bar(prev, p, 0.035, WHITE);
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
    // Each wall built round its window's opening (HUT_WINDOWS), the glass
    // in it its own clear mesh (HutGlass): you see out, and in.
    const holed = (along: "x" | "z", cx: number, cz: number, len: number) => {
      const win = HUT_WINDOWS.find((w) => w.along === along && Math.abs((along === "z" ? w.x - cx : w.z - cz)) < 0.01 && Math.abs(along === "z" ? w.z - cz : w.x - cx) < len / 2);
      const put = (a0: number, a1: number, y0: number, y1: number) => {
        if (a1 - a0 < 1e-3 || y1 - y0 < 1e-3) return;
        const mid = (a0 + a1) / 2;
        if (along === "z") b.box([t, y1 - y0, a1 - a0], [cx, (y0 + y1) / 2, mid], WHITE);
        else b.box([a1 - a0, y1 - y0, t], [mid, (y0 + y1) / 2, cz], WHITE);
      };
      const c0 = along === "z" ? cz : cx;
      const lo = c0 - len / 2;
      const hi = c0 + len / 2;
      if (!win) return put(lo, hi, fl, fl + H.h);
      const wc = along === "z" ? win.z : win.x;
      const y0 = fl + 1.5 - win.h / 2;
      const y1 = fl + 1.5 + win.h / 2;
      put(lo, hi, fl, y0);
      put(lo, hi, y1, fl + H.h);
      put(lo, wc - win.w / 2, y0, y1);
      put(wc + win.w / 2, hi, y0, y1);
    };
    holed("z", H.x - H.w / 2 + t / 2, H.z, H.d);
    holed("z", H.x + H.w / 2 - t / 2, H.z, H.d);
    b.box([H.w, H.h, t], [H.x, wy, H.z - H.d / 2 + t / 2], WHITE);
    holed("x", H.x - H.w / 2 + side / 2, front - t / 2, side);
    holed("x", H.x + H.w / 2 - side / 2, front - t / 2, side);
    // The wall over the doorway starts inside the lintel: level with the
    // lintel underside, the two undersides fought over one plane and flickered.
    b.box([H.door, H.h - 2.2, t], [H.x, fl + 2.2 + (H.h - 2.2) / 2, front - t / 2], WHITE);
    for (const dx of [-H.door / 2, H.door / 2]) b.box([0.08, 2.15, t + 0.06], [H.x + dx, fl + 1.08, front - t / 2], STEEL);
    b.box([H.door + 0.16, 0.08, t + 0.06], [H.x, fl + 2.19, front - t / 2], STEEL);
    // The step up to the door, its edge striped.
    b.box([H.door + 0.3, fl - g + 0.02, 0.45], [H.x, (fl + g) / 2, front + 0.4], CONCRETE);
    b.box([H.door + 0.3, 0.012, 0.06], [H.x, fl + 0.016, front + 0.6], "#e8c13a");
    // Windows: the west wall's, one on the east, and one either side of the
    // door; each framed in steel and glazed on both faces of the wall.
    // A steel frame round each opening: four bars, the opening left clear.
    for (const { x, z, along, w, h } of HUT_WINDOWS) {
      const y = fl + 1.5;
      const d = t + 0.06;
      const bar = 0.05;
      const across = (len: number, off: number, dy: number) =>
        b.box((along === "z" ? [d, bar, len] : [len, bar, d]) as [number, number, number], [x + (along === "x" ? off : 0), y + dy, z + (along === "z" ? off : 0)], STEEL);
      const upright = (off: number) =>
        b.box((along === "z" ? [d, h + bar * 2, bar] : [bar, h + bar * 2, d]) as [number, number, number], [x + (along === "x" ? off : 0), y, z + (along === "z" ? off : 0)], STEEL);
      // A centimetre into the opening: flush with its edge, the frame's face
      // and the wall's cut face fought over the same plane and flickered.
      across(w + bar * 2, 0, h / 2 + bar / 2 - 0.01);
      across(w + bar * 2, 0, -h / 2 - bar / 2 + 0.01);
      upright(-w / 2 - bar / 2 + 0.01);
      upright(w / 2 + bar / 2 - 0.01);
    }
    b.box([H.w + 0.2, 0.14, H.d + 0.2], [H.x, fl + H.h + 0.07, H.z], PANEL);
    // Above the door's lintel, not across it (it ran through the lintel).
    b.box([H.w + 0.24, 0.1, 0.1], [H.x, fl + H.h - 0.1, front + 0.01], ORANGE);
    b.bar([H.x + 1.0, fl + H.h + 0.14, H.z - 1.0], [H.x + 1.0, fl + H.h + 1.5, H.z - 1.0], 0.02, STEEL);
    lit.box([0.06, 0.06, 0.06], [H.x + 1.0, fl + H.h + 1.53, H.z - 1.0], "#ff3b2f");
    // Inside: the console along the north wall, a keyboard, a headset; three
    // monitors over it on an arm (their screens are their own, textured);
    // the server rack; the chair; a clock, a map of the Moon; an
    // extinguisher; a cable tray (its light overhead is MoonLights', on the switch).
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
    const parts = DOMES.flatMap((dome) => {
      const [ax, az] = domePoint(dome, dome.door, dome.r + AIRLOCK.length / 2 - 0.2);
      const tube = new THREE.CylinderGeometry(AIRLOCK.radius, AIRLOCK.radius, AIRLOCK.length, 28, 1, true, -Math.PI / 2, Math.PI);
      tube.rotateX(Math.PI / 2);
      tube.rotateY(dome.door);
      tube.translate(ax, 1.1, az);
      // The arch springs from 1.1 m up: glass walls below it, down to the
      // floor (they were open, a window onto the regolith either side).
      const sides = [-1, 1].map((side) => {
        const wall = new THREE.PlaneGeometry(AIRLOCK.length, 0.86);
        wall.rotateY(Math.PI / 2 + dome.door);
        wall.translate(ax + Math.cos(dome.door) * side * AIRLOCK.radius, 0.24 + 0.43, az - Math.sin(dome.door) * side * AIRLOCK.radius);
        return wall;
      });
      return [tube, ...sides];
    });
    const merged = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} renderOrder={1} raycast={noRaycast} userData={nav} />;
}

/** How far the hut door slides into its wall: its far edge stays inside the east wall. */
const HUT_DOOR_SLIDE = HUT.w / 2 - 0.08 - (HUT.door - 0.04) / 2;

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
      // A sealed door, like the airlocks': its latches, then the air evening out
      // (the plain slide it had was too faint to hear).
      if (d < 14) playAirlock(want, d);
    }
    open.current += ((want ? 1 : 0) - open.current) * (1 - Math.exp(-7 * dt));
    HUT_DOOR_OBSTACLE.disabled = open.current > 0.5;
    // Into the wall, not out through its east side (a full door width did).
    if (leaf.current) leaf.current.position.x = HUT.x + open.current * HUT_DOOR_SLIDE;
  });
  return (
    // In the middle of the wall: nearer its inside face, the handle stood
    // out of the wall once the door was open.
    <group ref={leaf} position={[HUT.x, HUT_FLOOR, front]}>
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

/** The control hut's windows: the west wall's, one on the east, one either side of its door. */
const HUT_T = 0.12;
const HUT_SIDE = (HUT.w - HUT.door) / 2;
const HUT_FRONT = HUT.z + HUT.d / 2;
const HUT_WINDOWS: { x: number; z: number; along: "x" | "z"; w: number; h: number }[] = [
  { x: HUT.x - HUT.w / 2 + HUT_T / 2, z: HUT.z - 0.3, along: "z", w: 0.8, h: 0.5 },
  { x: HUT.x + HUT.w / 2 - HUT_T / 2, z: HUT.z + 0.2, along: "z", w: 0.8, h: 0.5 },
  { x: HUT.x - HUT.w / 2 + HUT_SIDE / 2, z: HUT_FRONT - HUT_T / 2, along: "x", w: 0.5, h: 0.45 },
  { x: HUT.x + HUT.w / 2 - HUT_SIDE / 2, z: HUT_FRONT - HUT_T / 2, along: "x", w: 0.5, h: 0.45 },
];

/** The hut's window glass, clear, in the openings its walls leave. */
function HutGlass({ material }: { material: THREE.Material }) {
  const geometry = useMemo(() => {
    const parts = HUT_WINDOWS.map(({ x, z, along, w, h }) => {
      const pane = new THREE.PlaneGeometry(w, h);
      if (along === "z") pane.rotateY(Math.PI / 2);
      pane.translate(x, HUT_FLOOR + 1.5, z);
      return pane;
    });
    const all = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    return all;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} renderOrder={1} raycast={noRaycast} />;
}

/** The habitat's portholes: how high, and where round its wall. */
const PORTHOLE_Y = 1.7;
const PORTHOLE_R = 0.3;
const portholeAngles = (dome: (typeof DOMES)[number]) => Array.from({ length: 8 }, (_, k) => dome.door + 0.75 + k * ((Math.PI * 2 - 1.5) / 7));

/** The habitat's lower shell with its portholes cut out: an alpha map in
 *  the sphere's own (phi, theta) coordinates, an ellipse per porthole, so the
 *  glass in them looks out on the real Moon instead of a painted dark disc. */
function portholeCutouts(dome: (typeof DOMES)[number], phiStart: number, phiLength: number, thetaStart: number, thetaLength: number) {
  const W = 2048;
  const H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#000000";
  const rr = Math.sqrt(dome.r * dome.r - PORTHOLE_Y * PORTHOLE_Y);
  const theta = Math.acos(PORTHOLE_Y / dome.r);
  for (const a of portholeAngles(dome)) {
    // three's sphere puts phi at x = −cos φ, z = sin φ: a wall angle a is φ = a + π/2.
    const phi = (((a + Math.PI / 2 - phiStart) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const u = phi / phiLength;
    // Unflipped, the canvas's top row is uv v = 0: the band's bottom edge.
    const v = 1 - (theta - thetaStart) / thetaLength;
    ctx.beginPath();
    ctx.ellipse(u * W, v * H, ((PORTHOLE_R - 0.02) / rr / phiLength) * W, ((PORTHOLE_R - 0.02) / dome.r / thetaLength) * H, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  return texture;
}

/** The portholes' glass: clear, both faces, in the holes the shell now has. */
function PortholeGlass({ material }: { material: THREE.Material }) {
  const geometry = useMemo(() => {
    const dome = DOMES.find((d) => d.id === "habitat")!;
    const rr = Math.sqrt(dome.r * dome.r - PORTHOLE_Y * PORTHOLE_Y);
    const aim = new THREE.Object3D();
    const parts = portholeAngles(dome).map((a) => {
      const nx = Math.sin(a) * rr;
      const nz = Math.cos(a) * rr;
      const normal = new THREE.Vector3(nx, PORTHOLE_Y, nz).normalize();
      const disc = new THREE.CircleGeometry(PORTHOLE_R, 24);
      aim.position.set(dome.x + nx, PORTHOLE_Y, dome.z + nz);
      aim.lookAt(aim.position.x + normal.x, aim.position.y + normal.y, aim.position.z + normal.z);
      aim.updateMatrix();
      disc.applyMatrix4(aim.matrix);
      return disc;
    });
    const all = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    return all;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} renderOrder={1} raycast={noRaycast} />;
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
        const phiStart = doorPhi + doorHalf(dome);
        const phiLength = Math.PI * 2 - doorHalf(dome) * 2;
        const lower = new THREE.SphereGeometry(dome.r, 48, 6, phiStart, phiLength, Math.PI / 2 - band, band);
        const cutouts = dome.id === "habitat" ? portholeCutouts(dome, phiStart, phiLength, Math.PI / 2 - band, band) : null;
        return { dome, cap, lower, cutouts };
      }),
    []
  );
  // The habitat's lower wall: the shell, with its portholes cut through.
  const pierced = useMemo(() => {
    const cut = shells.find((x) => x.cutouts)?.cutouts ?? null;
    const m = materials.shell.clone() as THREE.MeshLambertMaterial;
    m.alphaMap = cut;
    m.alphaTest = 0.5;
    return m;
  }, [materials, shells]);
  useEffect(() => () => pierced.dispose(), [pierced]);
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
        s.cutouts?.dispose();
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
            <mesh geometry={lower} material={dome.id === "habitat" ? pierced : material} castShadow={dome.id !== "greenhouse"} receiveShadow raycast={noRaycast} userData={nav} />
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
      <PortholeGlass material={materials.glass} />
      <HutGlass material={materials.glass} />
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
