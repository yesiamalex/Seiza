/**
 * A caught fish, as held up to show: its body to its size in its own
 * colours (back, belly, fins), head up, held by the tail; and a little
 * sign over the angler: its name and how long it is. Seen by everyone
 * (RemoteFishing.tsx), and by you (FishingRig.tsx).
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { canvasTexture, FONT } from "../kit";
import type { FishKind } from "./fish";

// Built lying down, the way it's shown: head toward +x, back up (+y), its
// two sides facing ±z, the tail's root at x = 0. Three meshes whatever the
// fish: the body (its colours, pattern, gill line and lateral line painted
// into the vertices), every fin in one, and both eyes in one.

const col = new THREE.Color();
const tmp = new THREE.Color();

/** How deep the body is, halfway, against its length; and how thick. */
const DEPTH = { slim: 0.1, deep: 0.19, long: 0.062, normal: 0.135 } as const;

/** The body's outline, 0 at the tail's root to 1 at the nose: a narrow
 *  wrist before the tail, deepest a little ahead of the middle, a rounded head. */
function profile(t: number, deep: boolean) {
  const peak = deep ? 0.5 : 0.56;
  const rise = t < peak ? Math.sin(((t / peak) * Math.PI) / 2) : Math.cos((((t - peak) / (1 - peak)) * Math.PI) / 2);
  const wrist = 0.16 + 0.84 * rise ** (t < peak ? 0.9 : 0.55);
  return t > 0.995 ? 0 : wrist;
}

function bodyGeometry(kind: FishKind, L: number) {
  const shape = kind.shape ?? "normal";
  const H = L * DEPTH[shape];
  const W = H * (shape === "deep" ? 0.36 : 0.52);
  const [back, belly, fins] = kind.colors;
  const cBack = new THREE.Color(back);
  const cBelly = new THREE.Color(belly);
  const cFin = new THREE.Color(fins);
  const RINGS = 30;
  const AROUND = 22;
  const pos: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS;
    const p = profile(t, shape === "deep");
    const h = H * p;
    const w = W * Math.max(0.12, p) * (t > 0.85 ? 0.85 + 0.15 * (1 - (t - 0.85) / 0.15) : 1);
    for (let j = 0; j < AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2;
      const up = Math.sin(a);
      // A little keeled along the back, fuller in the belly.
      const y = h * up * (up > 0 ? 1 : 0.92);
      const z = w * Math.cos(a);
      pos.push(t * L, y, z);
      // Back to belly, a soft line between; then the pattern.
      const v = up;
      col.copy(cBelly).lerp(cBack, THREE.MathUtils.smoothstep(v, -0.25, 0.45));
      if (kind.pattern === "stripes" && t > 0.12 && t < 0.86) {
        for (const at of [0.2, 0.52]) if (Math.abs(v - at) < 0.09) col.lerp(cFin, 0.75);
      }
      if (kind.pattern === "spots" && t > 0.1 && t < 0.88) {
        const n = Math.sin(t * 61.3 + Math.cos(a * 3.1) * 4.7) * Math.sin(a * 7.3 + t * 17.1);
        if (n > 0.55 && v > -0.4) col.lerp(cFin, 0.8);
      }
      if (kind.pattern === "band" && v > -0.1 && t > 0.25 && t < 0.75) {
        const bar = Math.abs(((t * 9) % 1) - 0.5);
        if (bar < 0.12) col.lerp(tmp.set("#9fc7ff"), 0.55);
      }
      // The gill cover's edge, and the lateral line.
      if (t > 0.74 && t < 0.775 && Math.abs(v) < 0.8) col.multiplyScalar(0.72);
      if (Math.abs(v - 0.12) < 0.05 && t > 0.1 && t < 0.74) col.lerp(tmp.set("#ffffff"), 0.25);
      // Darker toward the tail's wrist, lighter at the cheek.
      if (t < 0.12) col.lerp(cFin, 0.4);
      if (t > 0.8 && v < 0.2 && v > -0.6) col.lerp(tmp.set("#ffffff"), 0.18);
      colors.push(col.r, col.g, col.b);
    }
  }
  for (let i = 0; i < RINGS; i++)
    for (let j = 0; j < AROUND; j++) {
      const a = i * AROUND + j;
      const b = i * AROUND + ((j + 1) % AROUND);
      const c = a + AROUND;
      const d = b + AROUND;
      index.push(a, c, b, b, c, d);
    }
  // Close the tail's root.
  const tailCentre = pos.length / 3;
  pos.push(0, 0, 0);
  colors.push(cFin.r, cFin.g, cFin.b);
  for (let j = 0; j < AROUND; j++) index.push(tailCentre, j, (j + 1) % AROUND);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return { g, H, W };
}

/** A flat fin from an outline, its rays painted as light and dark stripes
 *  from its root outward, lighter at the edge. */
function fin(outline: [number, number][], colour: THREE.Color, rays = 7) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ShapeGeometry(shape, 6);
  const p = g.getAttribute("position");
  const [x0, y0] = outline[0];
  let far = 0;
  for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i) - x0, p.getY(i) - y0));
  const colors: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const dx = p.getX(i) - x0;
    const dy = p.getY(i) - y0;
    const r = Math.hypot(dx, dy) / (far || 1);
    const ray = 0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) * rays * 2);
    col.copy(colour).multiplyScalar(0.8 + 0.25 * ray).lerp(tmp.set("#ffffff"), 0.32 * r * r);
    colors.push(col.r, col.g, col.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.deleteAttribute("uv");
  return g;
}

/** Scalloped, spiny top edge from (x0, 0) to (x1, 0), `n` spines high `hgt`. */
function spiny(x0: number, x1: number, hgt: number, n: number, sweep = 0.4): [number, number][] {
  const pts: [number, number][] = [[x1, 0]];
  for (let k = 0; k <= n * 2; k++) {
    const u = k / (n * 2);
    const x = x1 + (x0 - x1) * u;
    // Tallest near the front, a dip between each spine.
    const env = Math.sin(Math.min(1, u * 1.15 + 0.08) * Math.PI) ** 0.7;
    const y = hgt * env * (k % 2 ? 0.72 : 1);
    pts.push([x - hgt * sweep * env, y]);
  }
  pts.push([x0, 0]);
  return pts;
}

export function buildFishModel(kind: FishKind, cm: number): THREE.Group {
  if (kind.junk) return buildTsinelas(cm);
  const g = new THREE.Group();
  const L = Math.max(0.08, Math.min(3.2, cm / 100));
  const shape = kind.shape ?? "normal";
  const marlin = kind.id === "malasugi";
  const tuna = shape === "long" || kind.id === "tulingan";
  const { g: body, H, W } = bodyGeometry(kind, L);
  const cFin = new THREE.Color(kind.colors[2]);
  const cBack = new THREE.Color(kind.colors[0]);
  const top = (t: number) => H * profile(t, shape === "deep");

  // The tail: a deep fork, or a swept crescent on the fast ones.
  const T = Math.max(H * 1.1, L * (tuna ? 0.2 : 0.15));
  const tailOutline: [number, number][] = tuna
    ? [[0.02 * L, 0], [-0.02 * L, T * 0.25], [-0.16 * L, T * 1.05], [-0.1 * L, T * 0.55], [-0.06 * L, 0], [-0.1 * L, -T * 0.55], [-0.16 * L, -T * 1.05], [-0.02 * L, -T * 0.25]]
    : [[0.02 * L, 0], [-0.02 * L, T * 0.3], [-0.14 * L, T * 0.85], [-0.15 * L, T * 0.7], [-0.09 * L, 0.05 * T], [-0.15 * L, -T * 0.7], [-0.14 * L, -T * 0.85], [-0.02 * L, -T * 0.3]];
  const fins: THREE.BufferGeometry[] = [fin(tailOutline, cFin, 9)];

  // Along the back: a sail on the marlin, spines on the rest.
  const d0 = marlin ? 0.18 : 0.36;
  const d1 = marlin ? 0.8 : 0.72;
  const dorsalH = marlin ? H * 1.5 : H * (shape === "deep" ? 0.55 : 0.6);
  const dorsal = fin(spiny(d0 * L, d1 * L, dorsalH, marlin ? 12 : 7, marlin ? 0.15 : 0.35), cFin, 8);
  // Sat on the curve of the back: lift each vertex by the back's height there.
  const dp = dorsal.getAttribute("position");
  for (let i = 0; i < dp.count; i++) dp.setY(i, dp.getY(i) + top(dp.getX(i) / L) * 0.94);
  fins.push(dorsal);
  // Underneath, behind the middle: the anal fin.
  const anal = fin(spiny(0.2 * L, 0.36 * L, H * 0.42, 4, 0.5), cFin, 5);
  const ap = anal.getAttribute("position");
  for (let i = 0; i < ap.count; i++) ap.setY(i, -ap.getY(i) - top(ap.getX(i) / L) * 0.86);
  fins.push(anal);
  // Finlets toward the tail, tuna-style.
  if (tuna)
    for (let k = 0; k < 4; k++) {
      const x = (0.08 + k * 0.035) * L;
      const s = H * 0.18;
      for (const sign of [1, -1]) {
        const f = fin([[x, 0], [x - s * 0.6, s * sign], [x - s * 0.9, 0]], cFin, 2);
        f.translate(0, sign * top(x / L) * 0.9, 0);
        fins.push(f);
      }
    }
  // A pectoral fin each side, behind the gill, swept back and a little out;
  // and the pelvic fins below it.
  for (const side of [1, -1]) {
    const pec = fin([[0, 0], [-0.13 * L, H * 0.18], [-0.16 * L, H * 0.02], [-0.1 * L, -H * 0.12]], cFin, 6);
    pec.rotateX(side * 0.25).rotateY(side * -0.35).translate(0.72 * L, -H * 0.15, side * W * 0.75);
    const pel = fin([[0, 0], [-0.08 * L, -H * 0.3], [-0.11 * L, -H * 0.22]], cFin, 4);
    pel.rotateX(side * -0.4).translate(0.6 * L, -top(0.6) * 0.8, side * W * 0.2);
    fins.push(pec, pel);
  }
  // The marlin's spear.
  if (marlin) {
    const bill = new THREE.ConeGeometry(H * 0.07, L * 0.28, 8).rotateZ(-Math.PI / 2).translate(L * 1.12, H * 0.03, 0);
    const bc: number[] = [];
    for (let i = 0; i < bill.getAttribute("position").count; i++) bc.push(cBack.r * 0.8, cBack.g * 0.8, cBack.b * 0.8);
    bill.setAttribute("color", new THREE.Float32BufferAttribute(bc, 3));
    bill.deleteAttribute("uv");
    fins.push(bill.toNonIndexed());
  }
  const finGeo = mergeGeometries(fins.map((f) => (f.index ? f.toNonIndexed() : f)));
  fins.forEach((f) => f.dispose());

  // Eyes, both sides: a gold iris, a black pupil, a glint of light.
  const eyeT = marlin ? 0.9 : 0.86;
  const eyeR = Math.max(0.006, H * (shape === "deep" ? 0.14 : 0.2) * (L < 0.3 ? 1.15 : 1));
  const eyes: THREE.BufferGeometry[] = [];
  const surface = (t: number, up: number) => W * Math.max(0.12, profile(t, shape === "deep")) * Math.sqrt(Math.max(0, 1 - up * up)) * 0.85;
  const paint = (geo: THREE.BufferGeometry, c: string) => {
    tmp.set(c);
    const n = geo.getAttribute("position").count;
    geo.setAttribute("color", new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(() => [tmp.r, tmp.g, tmp.b]), 3));
    geo.deleteAttribute("uv");
    geo.deleteAttribute("normal");
    return geo.index ? geo.toNonIndexed() : geo;
  };
  for (const side of [1, -1]) {
    const y = top(eyeT) * 0.3;
    const z = surface(eyeT, 0.3) * side;
    eyes.push(paint(new THREE.SphereGeometry(eyeR, 12, 8).scale(1, 1, 0.45).translate(L * eyeT, y, z), "#e8c45a"));
    eyes.push(paint(new THREE.SphereGeometry(eyeR * 0.58, 10, 6).scale(1, 1, 0.45).translate(L * eyeT + eyeR * 0.05, y, z + side * eyeR * 0.22), "#0c0c10"));
    eyes.push(paint(new THREE.SphereGeometry(eyeR * 0.18, 6, 4).translate(L * eyeT + eyeR * 0.25, y + eyeR * 0.3, z + side * eyeR * 0.42), "#ffffff"));
    // The mouth: a short dark line at the nose.
    eyes.push(paint(new THREE.BoxGeometry(L * 0.05, Math.max(0.002, H * 0.025), W * 0.5).translate(L * 0.975, -top(0.95) * 0.15, side * W * 0.02), "#2a1a1a"));
  }
  const eyeGeo = mergeGeometries(eyes);
  eyes.forEach((e) => e.dispose());

  // Wet and a little shiny: Phong, not Lambert, for the glint along its side.
  g.add(new THREE.Mesh(body, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: new THREE.Color("#7a8a99") })));
  g.add(new THREE.Mesh(finGeo, new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.9, shininess: 30, specular: new THREE.Color("#333") })));
  g.add(new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ vertexColors: true })));
  return finish(g);
}

/**
 * The lost tsinelas: a rubber flip-flop, the classic two-tone, a white
 * footbed on a coloured sole, its strap a Y from the toe post, a tread
 * underneath, and a strand of seaweed caught on it for its trouble. Toe
 * toward +x, footbed up.
 */
export function buildTsinelas(cm: number): THREE.Group {
  const g = new THREE.Group();
  const L = Math.max(0.2, Math.min(0.32, cm / 100));
  const [sole, bed] = ["#2f6fd0", "#f2efe6"];
  // The outline of a foot: a round heel, in at the arch, out at the ball, round toes.
  const outline = new THREE.Shape();
  const pts: [number, number][] = [];
  for (let k = 0; k <= 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    const x = Math.cos(a);
    const u = (x + 1) / 2; // 0 heel, 1 toe
    const halfW = (0.3 + 0.12 * Math.sin(u * Math.PI * 0.95) ** 2 - 0.07 * Math.exp(-(((u - 0.42) / 0.12) ** 2))) * (Math.sin(a) > 0 ? 1 : 0.9);
    pts.push([(x * L) / 2, Math.sin(a) * halfW * L * 0.62]);
  }
  pts.forEach(([x, y], k) => (k ? outline.lineTo(x, y) : outline.moveTo(x, y)));
  const T = 0.016;
  const soleGeo = new THREE.ExtrudeGeometry(outline, { depth: T, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 4 });
  soleGeo.rotateX(-Math.PI / 2);
  const bedGeo = new THREE.ExtrudeGeometry(outline, { depth: 0.005, bevelEnabled: false, curveSegments: 4 });
  bedGeo.rotateX(-Math.PI / 2).translate(0, T + 0.002, 0);
  const soleMesh = new THREE.Mesh(soleGeo, new THREE.MeshPhongMaterial({ color: sole, shininess: 20 }));
  const bedMesh = new THREE.Mesh(bedGeo, new THREE.MeshPhongMaterial({ color: bed, shininess: 8 }));
  bedMesh.scale.set(0.985, 1, 0.97);
  g.add(soleMesh, bedMesh);

  // The strap: from the post between the toes, a tube to each side of the arch.
  const top = T + 0.007;
  const post = new THREE.Vector3(L * 0.3, top, -L * 0.02);
  const knot = new THREE.Vector3(L * 0.22, top + 0.03, 0);
  const strapGeo: THREE.BufferGeometry[] = [];
  for (const side of [1, -1]) {
    const curve = new THREE.CatmullRomCurve3([knot, new THREE.Vector3(L * 0.08, top + 0.04, side * L * 0.08), new THREE.Vector3(-L * 0.05, top + 0.022, side * L * 0.14), new THREE.Vector3(-L * 0.09, top, side * L * 0.165)]);
    strapGeo.push(new THREE.TubeGeometry(curve, 16, 0.0075, 6).scale(1, 0.75, 1));
  }
  strapGeo.push(new THREE.CylinderGeometry(0.005, 0.006, knot.y - top + 0.004, 6).translate(post.x, (knot.y + top) / 2, post.z));
  strapGeo.push(new THREE.SphereGeometry(0.011, 8, 6).scale(1.3, 0.8, 1).translate(knot.x, knot.y, knot.z));
  const strap = mergeGeometries(strapGeo.map((s) => (s.index ? s.toNonIndexed() : s)).map((s) => (s.deleteAttribute("uv"), s)));
  g.add(new THREE.Mesh(strap, new THREE.MeshPhongMaterial({ color: sole, shininess: 40 })));

  // The tread: a few raised ribs underneath, across the sole.
  const tread: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) {
    const x = (-0.38 + k * 0.12) * L;
    tread.push(new THREE.BoxGeometry(0.006, 0.003, L * 0.18).translate(x, -0.004, 0));
  }
  g.add(new THREE.Mesh(mergeGeometries(tread), new THREE.MeshLambertMaterial({ color: "#1f4fa0" })));

  // And its souvenir from the sea: a ribbon of seaweed caught on the strap.
  const weed = new THREE.CatmullRomCurve3([knot.clone().add(new THREE.Vector3(-0.01, 0.005, 0)), new THREE.Vector3(L * 0.1, top + 0.06, L * 0.12), new THREE.Vector3(L * 0.02, top + 0.02, L * 0.24), new THREE.Vector3(-L * 0.06, top - 0.04, L * 0.27)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(weed, 20, 0.004, 4).scale(1, 1, 1), new THREE.MeshLambertMaterial({ color: "#3f7a3a" })));
  return finish(g);
}

function finish(g: THREE.Group) {
  g.traverse((o) => {
    o.userData.navIgnore = true;
    (o as THREE.Mesh).raycast = () => {};
  });
  return g;
}

/** The fish shown over its angler: lying on its side, turning slowly (spin it each frame).
 *  Scaled so even a sardine reads from a few metres; a marlin, kept to arm's length or so. */
export function fishTrophy(kind: FishKind, cm: number): THREE.Group {
  const holder = new THREE.Group();
  const model = buildFishModel(kind, cm);
  if (kind.junk) {
    // Held up by its strap, toe up a little, its footbed turned to show.
    model.rotation.set(-1.1, 0, 0.35);
    model.scale.setScalar(1.6);
    holder.add(model);
    return holder;
  }
  const len = Math.max(0.08, Math.min(3.2, cm / 100));
  const scale = len < 0.35 ? 0.35 / len : len > 1.6 ? 1.6 / len : 1;
  model.scale.setScalar(scale);
  // Centred over the head, nose to tail.
  model.position.x = -len * 0.5 * scale;
  holder.add(model);
  return holder;
}

/** The sign over the angler: the fish's name, its size. */
export function catchLabel(name: string, cm: number, junk: boolean): THREE.Sprite {
  const map = canvasTexture(512, 112, (ctx, w, h) => {
    ctx.fillStyle = "rgba(18,18,22,0.82)";
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 28);
    ctx.fill();
    ctx.fillStyle = "#ffcf5a";
    const text = junk ? name : `${name} · ${cm.toFixed(0)} cm`;
    // As big as fits.
    let px = 46;
    ctx.font = `800 ${px}px ${FONT}`;
    while (px > 18 && ctx.measureText(text).width > w - 48) ctx.font = `800 ${(px -= 2)}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, transparent: true }));
  sprite.scale.set(1.0, 0.22, 1);
  sprite.raycast = () => {};
  return sprite;
}

export function disposeObject(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      (mat as THREE.MeshBasicMaterial).map?.dispose();
      mat.dispose();
    }
  });
}
