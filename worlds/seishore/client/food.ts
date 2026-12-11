// Food on the town's counters: a café's cake case, a family restaurant's
// pass with plates waiting under the heat lamps, a konbini's nikuman
// steamer and oden pot, a burger tray, a kissa's cream soda and pudding.
// Small, low-poly, built onto whatever Builder the room is made with; each
// sits on a surface at (x, y, z), y being that surface's height.
import * as THREE from "three";
import type { Builder } from "../../seisugbo/client/kit";

const PLATE = "#f7f5f0";

/** A plain round plate. */
export function plate(b: Builder, x: number, y: number, z: number, r = 0.1) {
  b.cylinder(r, r * 0.82, 0.014, [x, y + 0.007, z], PLATE, undefined, 18);
}

/** A wedge of cake on a little plate: sponge, cream between, a topping.
 *  Each layer is a solid wedge (a pie-slice shape stood up), so its cut
 *  faces show: as a slice of a cylinder it had no sides, and read as thin
 *  slivers floating over the plate. */
export function cakeSlice(b: Builder, x: number, y: number, z: number, kind: "short" | "choco" | "cheese" | "matcha", yaw = 0) {
  plate(b, x, y, z, 0.075);
  const sponge = { short: "#f3dca8", choco: "#4a2a1c", cheese: "#f2df9a", matcha: "#8fb35a" }[kind];
  const cream = { short: "#fbf8f2", choco: "#6b3a26", cheese: "#f6ecc8", matcha: "#eef2df" }[kind];
  const R = 0.085;
  const SPREAD = 0.62;
  const sector = new THREE.Shape();
  sector.moveTo(0, 0);
  sector.absarc(0, 0, R, -SPREAD / 2, SPREAD / 2, false);
  sector.lineTo(0, 0);
  // Its point toward the plate's middle, the wedge centred on the plate.
  const back = -R * 0.55;
  const layer = (h: number, y0: number, color: string, inset = 0) => {
    const g = new THREE.ExtrudeGeometry(sector, { depth: h, bevelEnabled: false, curveSegments: 8 });
    g.rotateX(-Math.PI / 2);
    if (inset) g.scale(1 - inset, 1, 1 - inset);
    g.translate(back, 0, 0);
    g.rotateY(yaw);
    g.translate(x, y + 0.014 + y0, z);
    b.raw(g, color);
  };
  let h = 0;
  if (kind === "cheese") {
    layer(0.01, 0, "#8a5a33");
    h = 0.01;
  }
  layer(0.022, h, sponge);
  layer(0.007, h + 0.022, cream);
  layer(0.022, h + 0.029, sponge);
  layer(0.008, h + 0.051, cream);
  const top = y + 0.014 + h + 0.059;
  // The topping, on the slice's broad end: a strawberry, a chocolate curl,
  // a rosette of cream, a dusting of matcha.
  const along = back + R * 0.75;
  const tx = x + Math.cos(-yaw) * along;
  const tz = z + Math.sin(-yaw) * along;
  if (kind === "short") b.raw(new THREE.ConeGeometry(0.012, 0.024, 8).translate(tx, top + 0.012, tz), "#d9362b");
  else if (kind === "choco") b.raw(new THREE.CylinderGeometry(0.006, 0.006, 0.035, 6).rotateZ(Math.PI / 2).rotateY(yaw).translate(tx, top + 0.006, tz), "#2a160e");
  else b.raw(new THREE.SphereGeometry(0.01, 8, 6).translate(tx, top + 0.006, tz), kind === "matcha" ? "#6f9a3a" : cream);
}

/** A finished plate at the pass: omurice under its ketchup, or the hamburg
 *  steak with rice and salad, as the tables have it. */
export function meal(b: Builder, x: number, y: number, z: number, kind: "omurice" | "hamburg") {
  plate(b, x, y, z, 0.12);
  const top = y + 0.014;
  if (kind === "omurice") {
    b.raw(new THREE.SphereGeometry(0.07, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.35, 0.55, 0.85).translate(x, top, z), "#f2c94c");
    b.raw(new THREE.TorusGeometry(0.03, 0.006, 6, 16, Math.PI * 1.5).rotateX(-Math.PI / 2).translate(x, top + 0.038, z), "#c4301f");
    b.raw(new THREE.SphereGeometry(0.02, 8, 6).translate(x + 0.08, top + 0.01, z + 0.04), "#5aa64a");
  } else {
    b.cylinder(0.05, 0.053, 0.026, [x + 0.03, top + 0.013, z], "#6e3b22", undefined, 14);
    b.cylinder(0.044, 0.044, 0.003, [x + 0.03, top + 0.0275, z], "#8a3f1c", undefined, 14);
    b.raw(new THREE.SphereGeometry(0.045, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1).translate(x - 0.055, top, z), "#f6f4ee");
    b.raw(new THREE.SphereGeometry(0.03, 10, 6).scale(1, 0.3, 0.8).translate(x - 0.01, top + 0.004, z - 0.07), "#7fc35a");
    b.raw(new THREE.SphereGeometry(0.014, 10, 8).translate(x - 0.012, top + 0.014, z - 0.072), "#d9362b");
  }
}

/** Nikuman in a steamer case: a glass box of white buns on a rack. */
export function nikumanSteamer(b: Builder, glass: Builder, x: number, y: number, z: number) {
  b.box([0.42, 0.05, 0.34], [x, y + 0.025, z], "#c9ccd0");
  // The glass a few millimetres inside the base and the lid: flush, its top
  // and bottom shared their faces and flickered.
  glass.box([0.41, 0.296, 0.33], [x, y + 0.2, z], "#ffffff");
  b.box([0.42, 0.03, 0.34], [x, y + 0.365, z], "#c8402f");
  for (const ry of [0.06, 0.2])
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 2; j++) b.raw(new THREE.SphereGeometry(0.045, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 1).translate(x - 0.12 + i * 0.12, y + ry, z - 0.07 + j * 0.14), ry > 0.1 ? "#f6efe2" : "#f8f6f0");
  b.box([0.4, 0.008, 0.32], [x, y + 0.19, z], "#9da3a8");
}

/** The oden pot: a steel tray of broth in sections, the pieces in it. An
 *  open pan, its rim standing a little above the broth (the broth flush with
 *  a solid box's top fought it for the same face). */
export function odenPot(b: Builder, x: number, y: number, z: number) {
  const W = 0.44;
  const D = 0.32;
  const T = 0.014;
  b.box([W, 0.12, D], [x, y + 0.06, z], "#b9bec2");
  for (const s of [-1, 1]) {
    b.box([W, 0.032, T], [x, y + 0.136, z + s * (D / 2 - T / 2)], "#c9ced2");
    b.box([T, 0.032, D - 2 * T], [x + s * (W / 2 - T / 2), y + 0.136, z], "#c9ced2");
  }
  b.box([W - 2 * T - 0.004, 0.016, D - 2 * T - 0.004], [x, y + 0.128, z], "#c9a15a");
  b.box([0.008, 0.024, D - 2 * T - 0.006], [x, y + 0.134, z], "#9da3a8");
  b.box([W - 2 * T - 0.006, 0.024, 0.008], [x, y + 0.134, z], "#9da3a8");
  const pieces: [number, number, string][] = [
    [-0.12, -0.07, "#f6f4ee"], // daikon
    [-0.05, -0.07, "#e8c17a"], // atsuage
    [0.08, -0.07, "#f2f0e6"], // egg
    [0.14, -0.07, "#6a4a32"], // konnyaku
    [-0.12, 0.07, "#d9b07a"], // chikuwa
    [0.08, 0.07, "#f6f4ee"],
  ];
  for (const [dx, dz, color] of pieces) b.raw(new THREE.SphereGeometry(0.03, 10, 6).scale(1, 0.7, 1).translate(x + dx, y + 0.145, z + dz), color);
}

/** A tray with a burger, fries in their carton, and a drink. */
export function burgerTray(b: Builder, x: number, y: number, z: number) {
  b.box([0.36, 0.012, 0.27], [x, y + 0.006, z], "#c8402f");
  b.box([0.3, 0.002, 0.22], [x, y + 0.013, z], "#f6efe2");
  const bx = x - 0.07;
  const top = y + 0.014;
  b.cylinder(0.05, 0.048, 0.018, [bx, top + 0.009, z], "#d99a4a", undefined, 14);
  b.cylinder(0.053, 0.053, 0.016, [bx, top + 0.026, z], "#5a2e1a", undefined, 14);
  b.box([0.085, 0.004, 0.085], [bx, top + 0.035, z], "#f2c94c", [0, 0.4, 0]);
  b.cylinder(0.055, 0.055, 0.006, [bx, top + 0.039, z], "#7fc35a", undefined, 14);
  b.raw(new THREE.SphereGeometry(0.052, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1).translate(bx, top + 0.042, z), "#d99a4a");
  for (let i = 0; i < 5; i++) b.raw(new THREE.SphereGeometry(0.003, 4, 3).translate(bx - 0.02 + i * 0.01, top + 0.073, z - 0.01 + (i % 2) * 0.02), "#f8f2e0");
  // Fries, standing in their carton.
  b.box([0.07, 0.08, 0.04], [x + 0.07, top + 0.04, z - 0.05], "#c8402f");
  for (let i = 0; i < 7; i++) b.box([0.008, 0.06, 0.008], [x + 0.045 + i * 0.008, top + 0.085 + (i % 3) * 0.006, z - 0.05 + ((i % 2) - 0.5) * 0.012], "#f2c94c");
  // The drink, its lid and straw.
  b.cylinder(0.035, 0.028, 0.12, [x + 0.1, top + 0.06, z + 0.06], "#f4f2ec", undefined, 12);
  b.cylinder(0.037, 0.037, 0.008, [x + 0.1, top + 0.124, z + 0.06], "#e94f3d", undefined, 12);
  b.bar([x + 0.1, top + 0.12, z + 0.06], [x + 0.11, top + 0.18, z + 0.065], 0.003, "#f2f0eb");
}

/** A kissa's classics: a cream soda (green, ice cream on top, a cherry), a
 *  custard pudding with its caramel, and thick toast with butter. */
export function creamSoda(b: Builder, glass: Builder | null, x: number, y: number, z: number) {
  b.cylinder(0.035, 0.035, 0.006, [x, y + 0.003, z], "#e8f4ff", undefined, 12);
  b.cylinder(0.007, 0.007, 0.05, [x, y + 0.03, z], "#e8f4ff", undefined, 6);
  b.cylinder(0.04, 0.028, 0.13, [x, y + 0.115, z], "#43c46a", undefined, 14);
  glass?.cylinder(0.044, 0.03, 0.15, [x, y + 0.125, z], "#ffffff", undefined, 14);
  b.raw(new THREE.SphereGeometry(0.035, 12, 8).translate(x, y + 0.19, z), "#fbf6ea");
  b.raw(new THREE.SphereGeometry(0.01, 8, 6).translate(x + 0.01, y + 0.225, z), "#d9362b");
}
export function pudding(b: Builder, x: number, y: number, z: number) {
  plate(b, x, y, z, 0.06);
  b.cylinder(0.025, 0.035, 0.045, [x, y + 0.036, z], "#f2cf6a", undefined, 14);
  b.cylinder(0.025, 0.025, 0.006, [x, y + 0.061, z], "#7a3e1a", undefined, 14);
  b.raw(new THREE.SphereGeometry(0.012, 8, 6).translate(x, y + 0.07, z), "#fbf8f2");
}
export function toast(b: Builder, x: number, y: number, z: number) {
  plate(b, x, y, z, 0.08);
  b.box([0.1, 0.035, 0.1], [x, y + 0.032, z], "#e0a85a");
  b.box([0.09, 0.002, 0.09], [x, y + 0.05, z], "#f2d58a");
  b.box([0.025, 0.008, 0.02], [x, y + 0.055, z], "#fff3b8");
}
