// The chairlift up Mt. Makiling (plan.ts, the plan; this, what you see): its two stations, three towers,
// the cable, and its chairs, each with a safety bar and footrest that come
// down once it leaves a station. Click a seat on any chair to ride it,
// wherever it is; stand up to get off (you step off where its seat says).
// In every built-in world the mountain stands in (Scene.tsx), with its
// collision, its stations' floors and its clearing through the forest
// (layout's shared scenery). After dark its stations are lit, and a string
// of fairy lights runs the cable and up each tower: one mesh, no lights.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SEAT_HEIGHT, setSharedScenery, type Seat } from "../layout";
import { PooledLight } from "../LightPool";
import { addMovingSeats } from "../movingSeats";
import { track } from "../../analytics/track";
import { Builder, canvasTexture, FONT, lampNeed, noRaycast, paint, useDrawDistance, type Vec3 } from "../kit";
import {
  BOOTH,
  chairAt,
  XMAS_TREE,
  CHAIRS,
  DECK_HALF,
  DECK_SPANS,
  DECKS,
  DIR,
  exitFor,
  GATE_SLIDE,
  GATE_WIDTH,
  GATES,
  groundAt,
  KIOSK,
  PODIUMS,
  railRuns,
  HANG,
  HEADING,
  LENGTH,
  liftClearings,
  liftFloors,
  liftObstacles,
  linePoint,
  LOOP,
  poseAtDistance,
  SEAT_OFFSETS,
  seatHeight,
  stationPosts,
  TOWERS,
  WHEEL,
  BACK,
} from "./plan";
import { clock, frameClock } from "../rideClock";
import { forEachAddonAvatar, getAddonAvatar, LOCAL_AVATAR } from "../../addons/avatars";
import { playDoorSlide } from "../../audio/sfx";

const STEEL = "#5e6b74";
const DARK = "#2c323b";
const CONCRETE = "#a7a39a";
const CUSHION = "#d9682c";
const RAIL = "#c9cdd2";
const ORANGE = "#e0a33a";
const YELLOW = "#e8c13a";
const CREAM = "#e9e2d3";
const ROOF = "#3d5a6e";
const GLASS = "#2f4350";
/** A gate's leaf runs just inside the railing, sliding back behind it. */
const LEAF_IN = 0.17;
/** Where the safety bar turns, above and behind the seat. */
const PIVOT: Vec3 = [0, 1.15, -0.3];
/** Raised in a station: swung up over the riders' heads. */
const RAISED = -2.2;

const at = (s: number, side: number, y: number): Vec3 => {
  const [x, z] = linePoint(s, side);
  return [x, y, z];
};

/** Turned to the line, then tilted about its own across axis (the podium's
 *  panel). The Builder reads a rotation in three's default XYZ order, which
 *  tilts about the world's x axis before turning: on a line that doesn't run
 *  along z, that skewed the panel on a diagonal. */
const tiltedToLine = (tilt: number): Vec3 => {
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, HEADING, 0, "YXZ")), "XYZ");
  return [e.x, e.y, e.z];
};
/** A point on something so turned: `centre` plus (across, up, along) in its own frame. */
const onTilted = (centre: Vec3, rotation: Vec3, across: number, up: number, along: number): Vec3 => {
  const v = new THREE.Vector3(across, up, along).applyEuler(new THREE.Euler(...rotation));
  return [centre[0] + v.x, centre[1] + v.y, centre[2] + v.z];
};
/** The podium's panel: how it's tilted, and where its middle is above the deck. */
const PANEL_TILT = tiltedToLine(-0.35);
const PANEL_Y = 1.03;

/** The stations, towers, and cable: one geometry. */
function buildLine() {
  const b = new Builder();
  for (const end of ["bottom", "top"] as const) {
    const deck = DECKS[end];
    const [s0, s1] = DECK_SPANS[end];
    const wheelS = end === "bottom" ? 0 : LENGTH;
    const cable = deck + SEAT_HEIGHT + HANG;
    // The deck: a thin pad at the bottom, a plinth set into the slope at the top.
    const depth = end === "bottom" ? 0.2 : 3.2;
    b.box([DECK_HALF * 2, depth, s1 - s0], at((s0 + s1) / 2, 0, deck - depth / 2), CONCRETE, [0, HEADING, 0]);
    // Yellow edges where the chairs come in, as on a real loading line.
    for (const side of [-1, 1]) b.box([0.12, 0.012, s1 - s0 - 0.4], at((s0 + s1) / 2, side * (WHEEL + 0.75), deck + 0.006), "#e8c13a", [0, HEADING, 0]);
    // The bull wheel, on its column, under the roof.
    b.cylinder(0.24, 0.3, cable - deck, at(wheelS, 0, deck + (cable - deck) / 2), STEEL);
    const torus = new THREE.TorusGeometry(WHEEL, 0.07, 6, 36);
    torus.rotateX(Math.PI / 2);
    torus.translate(...at(wheelS, 0, cable));
    b.raw(torus, DARK);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const [x, z] = linePoint(wheelS);
      b.bar([x, cable, z], [x + Math.cos(a) * WHEEL, cable, z + Math.sin(a) * WHEEL], 0.035, STEEL);
    }
    b.box([1.0, 0.55, 1.0], at(wheelS, 0, cable + 0.32), end === "top" ? "#e0a33a" : STEEL, [0, HEADING, 0]);
    // The roof, on four posts.
    const roof = cable + 1.15;
    const posts = stationPosts(end);
    for (const [x, z] of posts) b.bar([x, deck, z], [x, roof, z], 0.07, STEEL);
    const back = end === "bottom" ? -BACK : LENGTH + BACK;
    const front = end === "bottom" ? 5.0 : LENGTH - 5.0;
    const span = Math.abs(front - back);
    const mid = (back + front) / 2;
    const halfW = WHEEL + 1.4;
    b.box([2 * halfW, 0.14, span], at(mid, 0, roof + 0.07), "#3d5a6e", [0, HEADING, 0]);
    // A fascia round the roof in the line's orange, the soffit pale under it.
    for (const side of [-1, 1]) b.box([0.08, 0.34, span + 0.08], at(mid, side * (halfW + 0.04), roof + 0.04), ORANGE, [0, HEADING, 0]);
    for (const edge of [back, front]) b.box([2 * halfW + 0.16, 0.34, 0.08], at(edge + Math.sign(edge - mid) * 0.04, 0, roof + 0.04), ORANGE, [0, HEADING, 0]);
    b.box([2 * halfW - 0.06, 0.02, span - 0.06], at(mid, 0, roof - 0.01), "#ece7da", [0, HEADING, 0]);
    // A timber windbreak across the back, behind the wheel, up to the roof:
    // boards, and battens over their joints. Far enough back that a chair
    // swinging round the wheel (its end 2.25 m out) clears it.
    const wallS = back + Math.sign(back - mid) * 0.1;
    const wallH = roof + 0.2 - deck;
    b.box([2 * halfW, wallH, 0.08], at(wallS, 0, deck + wallH / 2), "#7a5232", [0, HEADING, 0]);
    for (let k = -6; k <= 6; k++) b.box([0.035, wallH, 0.11], at(wallS, k * (halfW / 6.3), deck + wallH / 2), "#5e3d24", [0, HEADING, 0]);
    // Railings down the deck's outer edges, a top and a middle rail,
    // broken where a gate is.
    for (const side of [-1, 1] as const) {
      const edge = side * (DECK_HALF - 0.08);
      for (const [a, c] of railRuns(end, side)) {
        b.bar(at(a, edge, deck + 0.95), at(c, edge, deck + 0.95), 0.03, RAIL);
        b.bar(at(a, edge, deck + 0.5), at(c, edge, deck + 0.5), 0.018, RAIL);
        const n = Math.max(1, Math.round((c - a) / 1.6));
        for (let k = 0; k <= n; k++) {
          const s = a + ((c - a) * k) / n;
          b.bar(at(s, edge, deck), at(s, edge, deck + 0.95), 0.025, RAIL);
        }
      }
    }
    // Each gate's frame: two stout posts banded yellow and black at their
    // feet, a header across them with the line's orange board, and the
    // track its leaf runs in, on the deck inside the rail.
    for (const g of GATES.filter((g) => g.end === end)) {
      const edge = g.side * (DECK_HALF - 0.08);
      for (const e of [g.s - GATE_WIDTH / 2, g.s + GATE_WIDTH / 2]) {
        b.box([0.11, 2.25, 0.11], at(e, edge, deck + 1.125), STEEL, [0, HEADING, 0]);
        for (let k = 0; k < 4; k++) b.box([0.12, 0.08, 0.12], at(e, edge, deck + 0.06 + k * 0.08), k % 2 ? "#1b1d21" : YELLOW, [0, HEADING, 0]);
      }
      b.box([0.12, 0.12, GATE_WIDTH + 0.12], at(g.s, edge, deck + 2.25), STEEL, [0, HEADING, 0]);
      b.box([0.05, 0.3, GATE_WIDTH * 0.7], at(g.s, edge + g.side * 0.07, deck + 2.0), ORANGE, [0, HEADING, 0]);
      const track = GATE_WIDTH + GATE_SLIDE;
      b.box([0.09, 0.018, track], at(g.s + GATE_WIDTH / 2 - track / 2, edge - g.side * LEAF_IN, deck + 0.009), DARK, [0, HEADING, 0]);
    }
    // The operator's podium: a pedestal, its sloping panel toward the
    // chairs, and a signal light on a pole behind it.
    for (const p of PODIUMS.filter((p) => p.end === end)) {
      b.box([0.42, 1.0, 0.36], at(p.s, p.side, deck + 0.5), "#d8d4ca", [0, HEADING, 0]);
      const panel = at(p.s, p.side, deck + PANEL_Y);
      b.box([0.5, 0.06, 0.44], panel, DARK, PANEL_TILT);
      b.box([0.46, 0.12, 0.08], at(p.s, p.side, deck + 0.06), DARK, [0, HEADING, 0]);
      // The big red stop, a green go, a key; (its screen glows: buildGlow).
      // Each sat on the panel's face, in its frame, so they lean with it.
      b.cylinder(0.06, 0.06, 0.06, onTilted(panel, PANEL_TILT, 0.12, 0.03 + 0.03, -0.1), "#c8282a", PANEL_TILT, 12);
      b.cylinder(0.035, 0.035, 0.04, onTilted(panel, PANEL_TILT, 0.12, 0.03 + 0.02, 0.02), "#2fa84f", PANEL_TILT, 10);
      b.cylinder(0.025, 0.025, 0.04, onTilted(panel, PANEL_TILT, 0.12, 0.03 + 0.02, 0.12), YELLOW, PANEL_TILT, 8);
      b.bar(at(p.s - 0.42, p.side - 0.2, deck), at(p.s - 0.42, p.side - 0.2, deck + 2.0), 0.03, STEEL);
      b.box([0.14, 0.42, 0.14], at(p.s - 0.42, p.side - 0.2, deck + 2.15), "#1b1d21", [0, HEADING, 0]);
      // A fire extinguisher at its foot.
      b.cylinder(0.07, 0.07, 0.42, at(p.s + 0.32, p.side - 0.08, deck + 0.24), "#c8282a", undefined, 10);
      b.box([0.05, 0.06, 0.05], at(p.s + 0.32, p.side - 0.08, deck + 0.48), DARK);
    }
    // A clock on the windbreak's inner face, over the wheel.
    {
      const face = back + Math.sign(back - mid) * 0.1 + Math.sign(mid - back) * 0.085; // against the battens
      const cy = roof - 0.6;
      const [cx, cz] = linePoint(face);
      b.cylinder(0.3, 0.3, 0.05, [cx, cy, cz], "#f4f1ea", [Math.PI / 2, HEADING, 0], 20);
      b.cylinder(0.33, 0.33, 0.04, [cx - DIR[0] * Math.sign(mid - back) * 0.01, cy, cz - DIR[1] * Math.sign(mid - back) * 0.01], DARK, [Math.PI / 2, HEADING, 0], 20);
    }
  }
  // The top station's control kiosk: a cream cabin with a band of glass
  // all round (lit after dark: buildGlow), its roof overhanging.
  {
    const deck = DECKS.top;
    const { s, side, across, along, height } = KIOSK;
    b.box([across, height, along], at(s, side, deck + height / 2), CREAM, [0, HEADING, 0]);
    b.box([across + 0.24, 0.1, along + 0.24], at(s, side, deck + height + 0.05), ROOF, [0, HEADING, 0]);
    b.box([across + 0.26, 0.05, along + 0.26], at(s, side, deck + height + 0.12), ORANGE, [0, HEADING, 0]);
    b.box([across + 0.04, 0.1, along + 0.04], at(s, side, deck + 0.05), DARK, [0, HEADING, 0]);
    // A whip aerial.
    b.bar(at(s + 0.3, side - 0.25, deck + height + 0.1), at(s + 0.3, side - 0.25, deck + height + 1.1), 0.012, DARK);
  }
  // The control room by the bottom station: a cream cabin on a plinth, its
  // windows open onto a room you can look into (up the line, and over the
  // deck): the operator's console under them with its two screens (lit:
  // buildGlow), a radio and a mug, an office chair, the timetable and a
  // clock on the walls, a hard hat on its hook. Its door on the far side
  // with a step and a lamp, an air conditioner on its downhill wall, an
  // aerial and a beacon on the roof. (Too small to walk into: its
  // collision is the whole cabin.)
  {
    const d = DECKS.bottom;
    const { s, side, size } = BOOTH;
    const h = size / 2;
    const W = 0.06;
    const r: Vec3 = [0, HEADING, 0];
    b.box([size + 0.16, 0.16, size + 0.16], at(s, side, d + 0.08), CONCRETE, r);
    // The walls (box x runs across the line, z along it): whole on the
    // door's side and the downhill side; round a window on the other two.
    b.box([size, 2.3, W], at(s - h + W / 2, side, d + 1.15), CREAM, r);
    b.box([W, 2.3, size - 2 * W], at(s, side - h + W / 2, d + 1.15), CREAM, r);
    const LOW = 1.15;
    const HIGH = 1.85;
    const HALF = 0.5;
    const jamb = h - HALF;
    b.box([size, LOW, W], at(s + h - W / 2, side, d + LOW / 2), CREAM, r);
    b.box([size, 2.3 - HIGH, W], at(s + h - W / 2, side, d + (2.3 + HIGH) / 2), CREAM, r);
    for (const k of [-1, 1]) b.box([jamb, HIGH - LOW, W], at(s + h - W / 2, side + k * (HALF + jamb / 2), d + (LOW + HIGH) / 2), CREAM, r);
    // The two side walls stand between the end walls, and the ceiling within
    // all four: sharing the corners, their faces had flickered at the edges.
    b.box([W, LOW, size - 2 * W], at(s, side + h - W / 2, d + LOW / 2), CREAM, r);
    b.box([W, 2.3 - HIGH, size - 2 * W], at(s, side + h - W / 2, d + (2.3 + HIGH) / 2), CREAM, r);
    for (const k of [-1, 1]) b.box([W, HIGH - LOW, jamb - W], at(s + k * (HALF + (jamb - W) / 2), side + h - W / 2, d + (LOW + HIGH) / 2), CREAM, r);
    b.box([size - 2 * W, W, size - 2 * W], at(s, side, d + 2.3 - W / 2), CREAM, r);
    b.box([size - 2 * W, 0.02, size - 2 * W], at(s, side, d + 0.17), "#5b6068", r);
    b.box([size + 0.2, 0.12, size + 0.2], at(s, side, d + 2.36), ROOF, r);
    // An orange band round the roof's edge, standing proud of it (the
    // same size, their sides shared a plane and flickered).
    b.box([size + 0.24, 0.06, size + 0.24], at(s, side, d + 2.36), ORANGE, r);
    // Each window's frame and its middle bar, and a sill under it.
    for (const y of [LOW, HIGH]) {
      b.box([2 * HALF + 0.08, 0.04, 0.05], at(s + h + 0.01, side, d + y), DARK, r);
      b.box([0.05, 0.04, 2 * HALF + 0.08], at(s, side + h + 0.01, d + y), DARK, r);
    }
    // The sides stand a centimetre into the opening: flush with the wall's
    // edge, the two faces shared a plane and flickered against each other.
    for (const k of [-1, 0, 1]) {
      b.box([k ? 0.05 : 0.03, HIGH - LOW, 0.05], at(s + h + 0.01, side + k * (HALF + 0.015), d + (LOW + HIGH) / 2), DARK, r);
      b.box([0.05, HIGH - LOW, k ? 0.05 : 0.03], at(s + k * (HALF + 0.015), side + h + 0.01, d + (LOW + HIGH) / 2), DARK, r);
    }
    b.box([2 * HALF + 0.12, 0.05, 0.1], at(s + h + 0.04, side, d + LOW - 0.07), CONCRETE, r);
    b.box([0.1, 0.05, 2 * HALF + 0.12], at(s, side + h + 0.04, d + LOW - 0.07), CONCRETE, r);
    // The console along the window up the line: its cabinet, its top, the
    // two screens' cases, a row of buttons, the radio with its aerial, a mug.
    const cs = s + h - W - 0.2;
    b.box([size - 2 * W, 0.72, 0.36], at(cs, side, d + 0.18 + 0.36), "#d8d4ca", r);
    b.box([size - 2 * W, 0.04, 0.42], at(cs - 0.02, side, d + 0.92), "#3f444b", r);
    for (const k of [-1, 1]) {
      b.box([0.34, 0.25, 0.04], at(cs + 0.1, side + k * 0.27, d + 1.12), DARK, r);
      b.box([0.06, 0.06, 0.08], at(cs + 0.1, side + k * 0.27, d + 0.96), DARK, r);
    }
    for (let k = 0; k < 5; k++) b.cylinder(0.018, 0.018, 0.02, at(cs - 0.12, side - 0.2 + k * 0.1, d + 0.95), ["#c8282a", "#2fa84f", YELLOW, "#2f6fd0", "#2fa84f"][k], undefined, 8);
    b.box([0.1, 0.16, 0.07], at(cs - 0.05, side + 0.5, d + 1.02), "#1b1d21", r);
    b.bar(at(cs - 0.05, side + 0.53, d + 1.1), at(cs - 0.05, side + 0.53, d + 1.32), 0.006, DARK);
    b.cylinder(0.032, 0.03, 0.08, at(cs - 0.14, side - 0.48, d + 0.98), "#f4f1ea", undefined, 10);
    // The chair, turned to the console: its seat, back, post, and feet.
    const ch = s - 0.08;
    b.cylinder(0.19, 0.19, 0.06, at(ch, side + 0.05, d + 0.62), "#2d3a52", undefined, 14);
    b.box([0.36, 0.42, 0.05], at(ch - 0.2, side + 0.05, d + 0.92), "#2d3a52", r);
    b.cylinder(0.025, 0.025, 0.4, at(ch, side + 0.05, d + 0.39), DARK, undefined, 8);
    b.box([0.5, 0.03, 0.05], at(ch, side + 0.05, d + 0.2), DARK, r);
    b.box([0.05, 0.03, 0.5], at(ch, side + 0.05, d + 0.2), DARK, r);
    // On the walls: the timetable on the downhill wall, a clock and a hard
    // hat on its hook on the door's.
    const back = s - h + W;
    b.box([0.62, 0.42, 0.02], at(back + 0.01, side + 0.12, d + 1.55), "#f4f1ea", r);
    b.box([0.62, 0.06, 0.022], at(back + 0.012, side + 0.12, d + 1.73), "#2f6fd0", r);
    for (let k = 0; k < 5; k++) b.box([k % 2 ? 0.4 : 0.48, 0.018, 0.024], at(back + 0.013, side + 0.12 - (k % 2 ? 0.04 : 0), d + 1.64 - k * 0.06), "#3f444b", r);
    const wall = side - h + W;
    b.cylinder(0.12, 0.12, 0.03, at(s + 0.25, wall + 0.015, d + 1.85), "#f4f1ea", [0, HEADING, Math.PI / 2], 18);
    b.cylinder(0.13, 0.13, 0.025, at(s + 0.25, wall + 0.01, d + 1.85), DARK, [0, HEADING, Math.PI / 2], 18);
    b.raw(new THREE.SphereGeometry(0.13, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(...at(s - 0.35, wall + 0.14, d + 1.62)), YELLOW);
    // The door, on the side away from the deck, a step up to it.
    b.box([0.03, 1.95, 0.78], at(s, side - h - 0.006, d + 1.14), ROOF, r);
    b.box([0.06, 0.04, 0.14], at(s + 0.28, side - h - 0.03, d + 1.12), RAIL, r);
    b.box([0.34, 0.12, 0.9], at(s, side - h - 0.17, d + 0.06), CONCRETE, r);
    b.box([0.06, 0.12, 0.2], at(s, side - h - 0.03, d + 2.2), DARK, r);
    // The air conditioner: a box on brackets, its fan's grille.
    const ac = s - h - 0.2;
    b.box([0.7, 0.5, 0.3], at(ac, side, d + 0.85), "#d8d4ca", r);
    b.cylinder(0.17, 0.17, 0.02, at(ac - 0.155, side + 0.1, d + 0.85), DARK, [Math.PI / 2, HEADING, 0], 14);
    for (const k of [-0.25, 0.25]) b.box([0.04, 0.04, 0.3], at(ac, side + k, d + 0.58), DARK, r);
    // On the roof: an aerial, and a beacon (lit: buildGlow).
    b.bar(at(s - 0.4, side - 0.4, d + 2.42), at(s - 0.4, side - 0.4, d + 3.5), 0.014, DARK);
    b.cylinder(0.1, 0.12, 0.08, at(s + 0.35, side + 0.35, d + 2.46), DARK, undefined, 12);
  }
  // The Christmas tree, on the ground across from the booth: three tiers on a trunk, in a planter.
  {
    const [tx, tz] = linePoint(XMAS_TREE.s, XMAS_TREE.side);
    const g = groundAt(tx, tz);
    b.box([0.7, 0.35, 0.7], [tx, g + 0.175, tz], "#8a3b2f", [0, HEADING, 0]);
    b.cylinder(0.09, 0.11, 0.5, [tx, g + 0.55, tz], "#5e3d24");
    for (const [y, r, h] of [
      [0.75, 1.0, 1.3],
      [1.45, 0.78, 1.1],
      [2.05, 0.52, 0.95],
    ]) b.cylinder(0, r, h, [tx, g + y + h / 2, tz], "#2c6a3c", undefined, 12);
  }
  // The towers: a column, a crossarm, a train of sheaves under each cable.
  for (const t of TOWERS) {
    const cable = seatHeight(t.s) + HANG;
    const ground = groundAt(...linePoint(t.s));
    b.cylinder(0.17, 0.26, cable - ground + 0.6, at(t.s, 0, (cable + ground + 0.4) / 2), STEEL);
    b.box([0.7, 0.3, 0.7], at(t.s, 0, ground + 0.15), CONCRETE, [0, HEADING, 0]);
    b.box([2 * WHEEL + 0.9, 0.2, 0.22], at(t.s, 0, cable + 0.42), STEEL, [0, HEADING, 0]);
    for (const side of [-1, 1]) {
      b.bar(at(t.s, side * WHEEL, cable + 0.32), at(t.s, side * WHEEL, cable + 0.1), 0.04, STEEL);
      b.box([0.16, 0.12, 1.1], at(t.s, side * WHEEL, cable + 0.04), DARK, [0, HEADING, 0]);
    }
    // A ladder up the column's downhill side, in a few rungs.
    for (let y = ground + 0.6; y < cable - 0.2; y += 0.45) b.bar(at(t.s - 0.24, -0.16, y), at(t.s - 0.24, 0.16, y), 0.018, STEEL);
  }
  // The cable, round the whole loop, just above each chair's grip.
  let prev: Vec3 | null = null;
  for (let d = 0; d <= LOOP + 0.01; d += 1) {
    const p = poseAtDistance(d);
    const point: Vec3 = [p.x, p.y + HANG + 0.02, p.z];
    if (prev) b.bar(prev, point, 0.022, "#1f2228", 3);
    prev = point;
  }
  return b.build();
}

/** Where each station's lamps are: set in the soffit, two either side of the chairs' way. */
const STATION_LAMPS: Vec3[] = (["bottom", "top"] as const).flatMap((end) => {
  const roof = DECKS[end] + SEAT_HEIGHT + HANG + 1.15;
  const along = end === "bottom" ? [0.4, 3.6] : [LENGTH - 0.4, LENGTH - 3.6];
  return along.flatMap((s) => [-1, 1].map((side) => at(s, side * (WHEEL + 0.95), roof - 0.025)));
});

/** A soft round glow, for a fairy light seen from anywhere and a lamp's pool on the deck. */
function glowTexture() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.18, "rgba(255,255,255,0.85)");
    g.addColorStop(0.45, "rgba(255,255,255,0.22)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** What glows after dark: the stations' lamps and the booth's window (lit
 *  faces), and the fairy lights: down the cable, round each tower, along the
 *  stations' eaves and the booth's, spiralling the tree, in two sets that
 *  twinkle in turn. Each light a point with a soft halo, one draw a set. */
/** The booth's glass: a cool sheen by day; after dark, warm with the room's light. */
const GLASS_DAY = new THREE.Color("#bcd3ea");
const GLASS_NIGHT = new THREE.Color("#ffd9a0");

function buildGlow() {
  const lamps = new Builder();
  for (const p of STATION_LAMPS) lamps.box([0.7, 0.03, 0.26], p, "#fff3d6", [0, HEADING, 0]);
  // The booth: the panel in its ceiling, its console's two screens (facing in, toward the chair).
  lamps.box([0.5, 0.02, 0.5], at(BOOTH.s, BOOTH.side, DECKS.bottom + 2.235), "#fff1d0", [0, HEADING, 0]);
  for (const k of [-1, 1]) lamps.box([0.3, 0.2, 0.01], at(BOOTH.s + BOOTH.size / 2 - 0.26 + 0.1 - 0.025, BOOTH.side + k * 0.27, DECKS.bottom + 1.12), "#7fe0ff", [0, HEADING, 0]);
  // The booth's beacon, the lamp over its door.
  lamps.cylinder(0.075, 0.075, 0.14, at(BOOTH.s + 0.35, BOOTH.side + 0.35, DECKS.bottom + 2.57), "#ffb23a", undefined, 12);
  lamps.box([0.05, 0.05, 0.16], at(BOOTH.s, BOOTH.side - BOOTH.size / 2 - 0.06, DECKS.bottom + 2.13), "#fff1d0", [0, HEADING, 0]);
  // The kiosk's band of glass, all round.
  {
    const { s, side, across, along } = KIOSK;
    const y = DECKS.top + 1.55;
    lamps.box([across + 0.02, 0.75, along - 0.2], at(s, side, y), "#ffe2a8", [0, HEADING, 0]);
    lamps.box([across - 0.2, 0.75, along + 0.02], at(s, side, y), "#ffe2a8", [0, HEADING, 0]);
  }
  // The podiums' screens, and their signal lights: green for go.
  for (const p of PODIUMS) {
    const d = DECKS[p.end];
    lamps.box([0.16, 0.012, 0.11], onTilted(at(p.s, p.side, d + PANEL_Y), PANEL_TILT, -0.06, 0.03 + 0.006, 0.08), "#7fe0ff", PANEL_TILT);
    for (const [k, c] of [[0, "#3a1010"], [1, "#3a2a08"], [2, "#3dff7a"]] as const)
      lamps.box([0.15, 0.1, 0.15], at(p.s - 0.42, p.side - 0.2, d + 2.29 - k * 0.13), c, [0, HEADING, 0]);
  }
  const sets = [
    { position: [] as number[], color: [] as number[] },
    { position: [] as number[], color: [] as number[] },
  ];
  const palette = ["#ff3b3b", "#ffc93b", "#3bff7a", "#3ba8ff", "#fff4dc", "#ff5bd0"].map((c) => new THREE.Color(c));
  let n = 0;
  const bulb = (p: Vec3, color?: THREE.Color) => {
    const set = sets[n % 2];
    const c = color ?? palette[n % palette.length];
    set.position.push(p[0], p[1], p[2]);
    set.color.push(c.r, c.g, c.b);
    n++;
  };
  const string = (a: Vec3, b: Vec3, every: number, sag = 0) => {
    const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / every));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      bulb([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]);
    }
  };
  // Down the cable, both ways, under it.
  for (let d = 0; d < LOOP; d += 0.9) {
    const p = poseAtDistance(d);
    bulb([p.x, p.y + HANG - 0.06, p.z]);
  }
  // Round each tower's column, and along its crossarm.
  for (const t of TOWERS) {
    const cable = seatHeight(t.s) + HANG;
    const ground = groundAt(...linePoint(t.s));
    const [x, z] = linePoint(t.s);
    for (let y = ground + 0.5, a = 0; y < cable; y += 0.1, a += 0.62) bulb([x + Math.cos(a) * 0.27, y, z + Math.sin(a) * 0.27]);
    string(at(t.s, -(WHEEL + 0.45), cable + 0.3), at(t.s, WHEEL + 0.45, cable + 0.3), 0.3);
  }
  // Swagged along each station's eaves, all the way round.
  for (const end of ["bottom", "top"] as const) {
    const roof = DECKS[end] + SEAT_HEIGHT + HANG + 1.15 - 0.16;
    const back = end === "bottom" ? -BACK : LENGTH + BACK;
    const front = end === "bottom" ? 5.0 : LENGTH - 5.0;
    const w = WHEEL + 1.48;
    const corners: Vec3[] = [at(back, -w, roof), at(front, -w, roof), at(front, w, roof), at(back, w, roof)];
    for (let k = 0; k < 3; k++) {
      const a = corners[k];
      const b = corners[k + 1];
      const pieces = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.8));
      for (let i = 0; i < pieces; i++) {
        const t0 = i / pieces;
        const t1 = (i + 1) / pieces;
        const lerp = (t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1], a[2] + (b[2] - a[2]) * t];
        string(lerp(t0), lerp(t1), 0.3, 0.18);
      }
    }
  }
  // Round the booth's roof.
  {
    const y = DECKS.bottom + 2.24;
    const h = BOOTH.size / 2 + 0.12;
    const c: Vec3[] = [at(BOOTH.s - h, BOOTH.side - h, y), at(BOOTH.s + h, BOOTH.side - h, y), at(BOOTH.s + h, BOOTH.side + h, y), at(BOOTH.s - h, BOOTH.side + h, y)];
    for (let k = 0; k < 4; k++) string(c[k], c[(k + 1) % 4], 0.25, 0.08);
  }
  // Spiralling the tree, its star on top.
  const [tx, tz] = linePoint(XMAS_TREE.s, XMAS_TREE.side);
  const tg = groundAt(tx, tz);
  for (let y = 0.85, a = 0; y < 2.9; y += 0.035, a += 0.5) {
    const r = 1.0 * (1 - (y - 0.75) / 2.35) + 0.05;
    bulb([tx + Math.cos(a) * r, tg + y, tz + Math.sin(a) * r]);
  }
  const star = new THREE.OctahedronGeometry(0.16);
  star.translate(tx, tg + 3.12, tz);
  lamps.raw(star, "#ffd84a");
  const points = sets.map(({ position, color }) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    return g;
  });
  // The booth's two windows' glass (see-through, tinted: GLASS_DAY and GLASS_NIGHT).
  const glass = new Builder();
  const h = BOOTH.size / 2 - 0.03;
  glass.box([1.0, 0.7, 0.01], at(BOOTH.s + h, BOOTH.side, DECKS.bottom + 1.5), "#ffffff", [0, HEADING, 0]);
  glass.box([0.01, 0.7, 1.0], at(BOOTH.s, BOOTH.side + h, DECKS.bottom + 1.5), "#ffffff", [0, HEADING, 0]);
  return { lamps: lamps.build(), points, glass: glass.build() };
}

/** A chair: seat for two, backrest, armrests, its hanger and grip. Origin at the seat's middle, facing +z. */
function buildChair() {
  const b = new Builder();
  b.box([1.2, 0.07, 0.46], [0, -0.035, 0.02], CUSHION);
  b.box([1.26, 0.05, 0.5], [0, -0.095, 0.02], DARK);
  b.box([1.2, 0.46, 0.06], [0, 0.26, -0.25], CUSHION, [-0.12, 0, 0]);
  b.box([1.26, 0.05, 0.06], [0, 0.5, -0.29], DARK);
  for (const x of [-0.62, 0.62]) {
    b.box([0.05, 0.04, 0.42], [x, 0.22, 0.0], DARK);
    b.bar([x, -0.1, 0.22], [x, 0.22, 0.18], 0.022, DARK);
    b.bar([x, -0.1, -0.22], [x, 0.5, -0.29], 0.025, DARK);
    b.bar([x, 0.5, -0.29], [0, 0.78, -0.32], 0.03, DARK);
  }
  // The hanger, up to the grip on the cable overhead.
  b.bar([0, 0.78, -0.32], [0, HANG - 0.12, 0], 0.035, DARK);
  b.box([0.14, 0.16, 0.42], [0, HANG - 0.04, 0], "#16181c");
  // The bar's hinge.
  b.box([1.1, 0.05, 0.05], PIVOT, DARK);
  return b.build();
}

/** The safety bar and its footrest, from the hinge (lowered: across the riders' laps). */
function buildBar() {
  const b = new Builder();
  for (const x of [-0.5, 0.5]) {
    b.bar([x, 0, 0], [x, -0.73, 0.63], 0.02, RAIL);
    b.bar([x * 0.9, -0.73, 0.63], [x * 0.9, -1.55, 0.76], 0.018, RAIL);
  }
  b.bar([-0.56, -0.73, 0.63], [0.56, -0.73, 0.63], 0.024, RAIL);
  b.bar([-0.5, -1.55, 0.76], [0.5, -1.55, 0.76], 0.022, RAIL);
  return b.build();
}

/** A gate's sliding leaf: a steel frame of bars, wheels under it, a yellow
 *  handle at its leading edge. Origin at its foot's middle, along +z. */
function buildLeaf() {
  const b = new Builder();
  const w = GATE_WIDTH - 0.06;
  const h = 1.05;
  for (const y of [0.1, 0.56, h]) b.box([0.05, 0.05, w], [0, y, 0], STEEL);
  for (const z of [-w / 2, w / 2]) b.box([0.06, h - 0.04, 0.06], [0, h / 2 + 0.06, z], STEEL);
  for (let z = -w / 2 + 0.12; z < w / 2 - 0.06; z += 0.12) b.bar([0, 0.12, z], [0, h - 0.02, z], 0.011, RAIL);
  for (const x of [-0.05, 0.05]) b.box([0.03, 0.24, 0.035], [x, 0.78, w / 2 - 0.1], YELLOW);
  for (const z of [-w / 2 + 0.18, w / 2 - 0.18]) b.cylinder(0.045, 0.045, 0.035, [0, 0.045, z], DARK, [0, 0, Math.PI / 2], 10);
  return b.build();
}

/** A board on a station's roof: the lift's name, and where it goes. */
function signTexture(ja: string, en: string) {
  return canvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = "#1e3a4f";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e0a33a";
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 56px ${FONT}`;
    ctx.fillText(ja, w / 2, 62, w - 40);
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText(en, w / 2, 122, w - 40);
  });
}

interface ChairSeats {
  seats: Seat[];
}

/** One chair's place on the line (its frame and bar are drawn for all the
 *  chairs at once, instanced, by Lift), and the click targets on its two seats. */
function Chair({ index, sit, register }: { index: number; sit?: (seat: Seat) => void; register: (index: number, group: THREE.Group, bar: THREE.Group, spots: (THREE.Mesh | null)[], seats: ChairSeats) => void }) {
  const group = useRef<THREE.Group>(null);
  const bar = useRef<THREE.Group>(null);
  const spots = useRef<(THREE.Mesh | null)[]>([]);
  const [hover, setHover] = useState(-1);
  const seats = useMemo<ChairSeats>(() => ({ seats: SEAT_OFFSETS.map((_, k) => ({ id: `makiling-lift-${index}-${k}`, position: [0, 0, 0], rotationY: 0, label: "Chairlift", moving: true })) }), [index]);
  useEffect(() => {
    if (group.current && bar.current) register(index, group.current, bar.current, spots.current, seats);
  }, [index, register, seats]);
  useEffect(() => {
    if (hover < 0) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hover]);
  return (
    <group ref={group}>
      <group ref={bar} position={PIVOT} />
      {sit &&
        SEAT_OFFSETS.map((x, k) => (
          <group key={k} position={[x, 0, 0]}>
            <mesh
              ref={(m) => {
                spots.current[k] = m;
              }}
              position={[0, 0.3, 0]}
              visible={false}
              userData={{ navIgnore: true }}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHover(k);
              }}
              onPointerOut={() => setHover(-1)}
              onClick={(e) => {
                e.stopPropagation();
                sit(seats.seats[k]);
                track("lift.ride", "Rode the chairlift");
              }}
            >
              <boxGeometry args={[0.52, 0.8, 0.6]} />
              <meshBasicMaterial />
            </mesh>
            <mesh position={[0, 0.03, 0.02]} rotation={[-Math.PI / 2, 0, 0]} visible={hover === k} raycast={noRaycast} userData={{ navIgnore: true }}>
              <circleGeometry args={[0.24, 24]} />
              <meshBasicMaterial color="#ffd9a0" transparent opacity={0.6} depthWrite={false} />
            </mesh>
          </group>
        ))}
    </group>
  );
}

export function Lift({ sit }: { sit?: (seat: Seat) => void }) {
  const area = useRef<THREE.Group>(null);
  useDrawDistance(area, linePoint(LENGTH / 2), 120);
  const line = useMemo(buildLine, []);
  const chairGeometry = useMemo(buildChair, []);
  const barGeometry = useMemo(buildBar, []);
  const leafGeometry = useMemo(buildLeaf, []);
  const leaves = useRef<(THREE.Group | null)[]>([]);
  // Each gate: how far open (0 shut, 1 open), and whether it's opening.
  const gateState = useMemo(() => GATES.map(() => ({ open: 0, opening: false })), []);
  const material = useMemo(() => paint(), []);
  const signs = useMemo(() => ({ bottom: signTexture("マキリンリフト", "Makiling chairlift · up to the summit"), top: signTexture("ふもと方面", "Down to the meadow · the chairlift") }), []);
  const glow = useMemo(buildGlow, []);
  const halo = useMemo(glowTexture, []);
  const glowMaterials = useMemo(
    () => ({
      lamps: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      glass: new THREE.MeshBasicMaterial({ color: GLASS_DAY, transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false }),
      fairy: [0, 1].map(() => new THREE.PointsMaterial({ size: 0.42, map: halo, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })),
      // The station signs: lightboxes, lit from inside after dark.
      signs: { bottom: new THREE.MeshBasicMaterial({ map: signs.bottom, toneMapped: false }), top: new THREE.MeshBasicMaterial({ map: signs.top, toneMapped: false }) },
      pool: new THREE.MeshBasicMaterial({ map: halo, color: "#ffe2b0", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    }),
    [halo, signs]
  );
  // The pools of lamplight on the decks: one geometry for them all.
  const poolGeometry = useMemo(() => {
    const one = new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2);
    const all = mergeGeometries(STATION_LAMPS.map((p) => one.clone().translate(p[0], p[1] - (SEAT_HEIGHT + HANG + 1.15 - 0.025) + 0.03, p[2])));
    one.dispose();
    return all;
  }, []);
  // The chairs and their bars, eight of each in one draw each.
  const chairMesh = useRef<THREE.InstancedMesh>(null);
  const barMesh = useRef<THREE.InstancedMesh>(null);
  const scratch = useMemo(() => new THREE.Matrix4(), []);
  // Its collision, floors and clearing, while it's here.
  useEffect(() => {
    setSharedScenery({ obstacles: liftObstacles(), floors: liftFloors(), clearings: liftClearings() });
    return () => setSharedScenery(null);
  }, []);
  // One reading of the ride clock a frame, before anyone reads a seat
  // (the train and buses of a world that has them share it).
  useFrame(() => frameClock(true), -1000);
  useEffect(() => () => frameClock(false), []);
  useEffect(
    () => () => {
      line.dispose();
      chairGeometry.dispose();
      barGeometry.dispose();
      leafGeometry.dispose();
      material.dispose();
      signs.bottom.dispose();
      signs.top.dispose();
      glow.lamps.dispose();
      glow.points.forEach((g) => g.dispose());
      glowMaterials.lamps.dispose();
      glowMaterials.glass.dispose();
      glow.glass.dispose();
      glowMaterials.fairy.forEach((m) => m.dispose());
      glowMaterials.pool.dispose();
      glowMaterials.signs.bottom.dispose();
      glowMaterials.signs.top.dispose();
      poolGeometry.dispose();
      halo.dispose();
    },
    [line, chairGeometry, barGeometry, leafGeometry, material, signs, glow, glowMaterials, poolGeometry, halo]
  );

  // Each chair's parts, filled in as they mount, moved every frame.
  const chairs = useRef<({ group: THREE.Group; bar: THREE.Group; spots: (THREE.Mesh | null)[]; seats: ChairSeats } | null)[]>(Array(CHAIRS).fill(null));
  const register = useMemo(
    () => (index: number, group: THREE.Group, bar: THREE.Group, spots: (THREE.Mesh | null)[], seats: ChairSeats) => {
      chairs.current[index] = { group, bar, spots, seats };
    },
    []
  );
  // Its seats move: others sat in them are drawn in them (movingSeats.ts).
  useEffect(() => addMovingSeats(() => chairs.current.flatMap((c) => (c ? c.seats.seats : []))), []);
  // Before the player's rig reads its seat (priority 0), so a rider and their chair move together.
  const lampLevel = useRef(0);
  // The gates: open while anyone (you, or anyone else here) is within a
  // couple of metres, shut once they've gone. Shut, each blocks its gap.
  useEffect(
    () => () => {
      for (const g of GATES) g.obstacle.disabled = false;
    },
    []
  );
  useFrame((_, delta) => {
    if (!area.current?.visible) return;
    const self = getAddonAvatar(LOCAL_AVATAR)?.scene.matrixWorld.elements;
    GATES.forEach((g, i) => {
      const [gx, gz] = linePoint(g.s, g.side * (DECK_HALF - 0.08));
      const gy = DECKS[g.end];
      let near = false;
      forEachAddonAvatar((vrm) => {
        const e = vrm.scene.matrixWorld.elements;
        if (!near && Math.hypot(e[12] - gx, e[14] - gz) < 2.1 && Math.abs(e[13] - gy) < 2.5) near = true;
      });
      const state = gateState[i];
      if (near !== state.opening) {
        state.opening = near;
        const far = self ? Math.hypot(self[12] - gx, self[13] - gy, self[14] - gz) : Infinity;
        if (far < 25) playDoorSlide(0.9, far);
      }
      state.open += ((near ? 1 : 0) - state.open) * (1 - Math.exp(-5 * Math.min(delta, 0.05)));
      // Solid until it's mostly open; solid again as soon as it starts to shut.
      g.obstacle.disabled = near && state.open > 0.6;
      const leaf = leaves.current[i];
      if (leaf) {
        const [x, z] = linePoint(g.s - GATE_SLIDE * state.open, g.side * (DECK_HALF - 0.08 - LEAF_IN));
        leaf.position.set(x, gy, z);
      }
    });
  });
  useFrame(({ clock: frames }) => {
    const now = clock();
    const sway = frames.elapsedTime;
    // Lit after dark: the lamps full, pools of their light on the decks, the
    // fairy lights in turn, slowly; by day the lamps off, the bulbs faint.
    const night = lampNeed();
    lampLevel.current = 6 * night;
    glowMaterials.lamps.color.setScalar(0.4 + 0.6 * night);
    glowMaterials.glass.color.copy(GLASS_DAY).lerp(GLASS_NIGHT, night);
    glowMaterials.glass.opacity = 0.16 + 0.2 * night;
    // By day about as bright as the sunlit wall round it; by night, lit.
    for (const m of [glowMaterials.signs.bottom, glowMaterials.signs.top]) m.color.setScalar(0.75 + 0.25 * night);
    glowMaterials.pool.opacity = 0.32 * night;
    const twinkle = 0.5 + 0.5 * Math.sin(sway * 1.3);
    glowMaterials.fairy[0].opacity = 0.18 + night * (0.35 + 0.65 * twinkle);
    glowMaterials.fairy[1].opacity = 0.18 + night * (1 - 0.65 * twinkle);
    for (let i = 0; i < CHAIRS; i++) {
      const c = chairs.current[i];
      if (!c) continue;
      const p = chairAt(i, now);
      c.group.position.set(p.x, p.y, p.z);
      c.group.rotation.set(0.025 * p.bar * Math.sin(sway * 1.1 + i), p.heading, 0);
      c.bar.rotation.x = RAISED * (1 - p.bar);
      c.group.updateMatrix();
      c.bar.updateMatrix();
      chairMesh.current?.setMatrixAt(i, c.group.matrix);
      barMesh.current?.setMatrixAt(i, scratch.multiplyMatrices(c.group.matrix, c.bar.matrix));
      const cos = Math.cos(p.heading);
      const sin = Math.sin(p.heading);
      const exit = exitFor(p.x, p.z);
      c.seats.seats.forEach((seat, k) => {
        const off = SEAT_OFFSETS[k];
        seat.position[0] = p.x + off * cos;
        seat.position[1] = p.y - SEAT_HEIGHT;
        seat.position[2] = p.z - off * sin;
        // An avatar at yaw y faces (−sin y, −cos y): facing the way the chair goes.
        seat.rotationY = p.heading + Math.PI;
        seat.exit = exit;
      });
      // Any chair can be clicked, like any seat that moves (a train's, a
      // ride's): you're seated in it wherever it is on the line.
    }
    if (chairMesh.current) chairMesh.current.instanceMatrix.needsUpdate = true;
    if (barMesh.current) barMesh.current.instanceMatrix.needsUpdate = true;
  }, -0.5);

  const signAt = (end: "bottom" | "top") => {
    // On the windbreak's outer face.
    const s = end === "bottom" ? -(BACK + 0.18) : LENGTH + BACK + 0.18;
    const y = DECKS[end] + SEAT_HEIGHT + HANG + 1.15 - 0.5;
    const [x, z] = linePoint(s);
    // Facing out of the station's open end: down the hill at the bottom, up it at the top.
    return { position: [x - DIR[0] * 0.02 * (end === "bottom" ? 1 : -1), y, z - DIR[1] * 0.02 * (end === "bottom" ? 1 : -1)] as Vec3, rotationY: end === "bottom" ? HEADING + Math.PI : HEADING };
  };

  return (
    <group ref={area}>
      <mesh geometry={line} material={material} castShadow receiveShadow raycast={noRaycast} userData={{ navIgnore: true, overheadWhole: true }} />
      <mesh geometry={glow.lamps} material={glowMaterials.lamps} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={glow.glass} material={glowMaterials.glass} raycast={noRaycast} userData={{ navIgnore: true }} />
      {glow.points.map((g, i) => (
        <points key={i} geometry={g} material={glowMaterials.fairy[i]} raycast={noRaycast} frustumCulled={false} userData={{ navIgnore: true }} />
      ))}
      <mesh geometry={poolGeometry} material={glowMaterials.pool} raycast={noRaycast} userData={{ navIgnore: true }} />
      {STATION_LAMPS.filter((_, i) => i % 2 === 0).map((p, i) => (
        <PooledLight key={i} position={[p[0], p[1] - 0.3, p[2]]} color="#fff1d8" intensityRef={lampLevel} distance={10} />
      ))}
      {(["bottom", "top"] as const).map((end) => {
        const sign = signAt(end);
        return (
          <mesh key={end} position={sign.position} rotation={[0, sign.rotationY, 0]} material={glowMaterials.signs[end]} raycast={noRaycast} userData={{ navIgnore: true }}>
            <planeGeometry args={[2.6, 0.8]} />
          </mesh>
        );
      })}
      {GATES.map((g, i) => (
        <group
          key={i}
          ref={(leaf) => {
            leaves.current[i] = leaf;
          }}
          position={at(g.s, g.side * (DECK_HALF - 0.08 - LEAF_IN), DECKS[g.end])}
          rotation={[0, HEADING, 0]}
        >
          <mesh geometry={leafGeometry} material={material} castShadow raycast={noRaycast} userData={{ navIgnore: true }} />
        </group>
      ))}
      {Array.from({ length: CHAIRS }, (_, i) => (
        <Chair key={i} index={i} sit={sit} register={register} />
      ))}
      {/* All along the line: not culled as one (the line's own draw distance hides them). */}
      <instancedMesh ref={chairMesh} args={[chairGeometry, material, CHAIRS]} castShadow frustumCulled={false} raycast={noRaycast} userData={{ navIgnore: true }} />
      <instancedMesh ref={barMesh} args={[barGeometry, material, CHAIRS]} frustumCulled={false} raycast={noRaycast} userData={{ navIgnore: true }} />
    </group>
  );
}
