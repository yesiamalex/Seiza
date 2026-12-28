import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildArrow, ELEMENT_COLORS, ELEMENTS, type Element } from "./weapons";
import { auraTexture, glareTexture, haloTexture, shockTexture, sigilTexture, swirlTexture } from "./glow";

/**
 * Fantasy mode's effects, all pooled and built once: a trail behind each
 * swinging blade, sparks where a blow lands, a burst for a special, and
 * arrows in flight. Additive and unlit, so they glow without a single
 * light, and nothing here allocates per frame.
 */

const additive = (color = "#ffffff", extra: THREE.MeshBasicMaterialParameters = {}) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...extra });

// --- blade trails -------------------------------------------------------------------

const TRAIL_SAMPLES = 14;
const TRAIL_LIFE = 0.2;
/** A blade's swing, uncoloured: pale steel. */
const STEEL_STREAK = new THREE.Color("#dfe8ff");

/** A ribbon from the last few positions of a blade's base and tip. */
export class Trail {
  readonly mesh: THREE.Mesh;
  private base = new Float32Array(TRAIL_SAMPLES * 3);
  private tip = new Float32Array(TRAIL_SAMPLES * 3);
  private times = new Float32Array(TRAIL_SAMPLES).fill(-1e9);
  private head = 0;
  private positions: THREE.BufferAttribute;
  private colors: THREE.BufferAttribute;
  private color = new THREE.Color();

  constructor() {
    const geometry = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(new Float32Array(TRAIL_SAMPLES * 2 * 3), 3);
    this.colors = new THREE.BufferAttribute(new Float32Array(TRAIL_SAMPLES * 2 * 3), 3);
    this.positions.setUsage(THREE.DynamicDrawUsage);
    this.colors.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", this.positions);
    geometry.setAttribute("color", this.colors);
    const index: number[] = [];
    for (let i = 0; i < TRAIL_SAMPLES - 1; i++) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, additive("#ffffff", { vertexColors: true, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.userData.navIgnore = true;
  }

  /** `strength`: how much of the colour, over a pale steel streak: a light
   *  saber's is all its element's colour, other blades a tint of it, dimmer. */
  setColor(color: string, strength = 1) {
    this.color.set(color);
    if (strength < 1) this.color.lerp(STEEL_STREAK, 1 - strength).multiplyScalar(0.8);
  }

  push(base: THREE.Vector3, tip: THREE.Vector3, time: number) {
    this.head = (this.head + 1) % TRAIL_SAMPLES;
    base.toArray(this.base, this.head * 3);
    tip.toArray(this.tip, this.head * 3);
    this.times[this.head] = time;
  }

  update(time: number) {
    let live = false;
    for (let i = 0; i < TRAIL_SAMPLES; i++) {
      // Newest first, so the ribbon runs from the blade back along its path.
      const s = (this.head - i + TRAIL_SAMPLES) % TRAIL_SAMPLES;
      const age = time - this.times[s];
      const fade = age < TRAIL_LIFE ? (1 - age / TRAIL_LIFE) * (1 - i / TRAIL_SAMPLES) : 0;
      if (fade > 0) live = true;
      const p = this.positions.array as Float32Array;
      const c = this.colors.array as Float32Array;
      // A faded sample collapses onto the newest one, out of sight.
      const from = fade > 0 ? s : this.head;
      for (let k = 0; k < 3; k++) {
        p[i * 6 + k] = this.base[from * 3 + k];
        p[i * 6 + 3 + k] = this.tip[from * 3 + k];
      }
      const r = this.color.r * fade, g = this.color.g * fade, b = this.color.b * fade;
      c[i * 6] = r * 0.35; c[i * 6 + 1] = g * 0.35; c[i * 6 + 2] = b * 0.35;
      c[i * 6 + 3] = r; c[i * 6 + 4] = g; c[i * 6 + 5] = b;
    }
    this.mesh.visible = live;
    if (live) {
      this.positions.needsUpdate = true;
      this.colors.needsUpdate = true;
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

// --- sparks ---------------------------------------------------------------------------

let dot: THREE.Texture | null = null;
function dotTexture() {
  if (dot || typeof document === "undefined") return dot;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.6)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  dot = new THREE.CanvasTexture(canvas);
  return dot;
}

const SPARKS = 320;

class Sparks {
  readonly points: THREE.Points;
  private position: THREE.BufferAttribute;
  private colorAttr: THREE.BufferAttribute;
  private velocity = new Float32Array(SPARKS * 3);
  private life = new Float32Array(SPARKS);
  private maxLife = new Float32Array(SPARKS).fill(1);
  private tint = new Float32Array(SPARKS * 3);
  private gravity = new Float32Array(SPARKS);
  private next = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.colorAttr = new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", this.position);
    geometry.setAttribute("color", this.colorAttr);
    this.points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.09,
        map: dotTexture(),
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.points.frustumCulled = false;
    this.points.userData.navIgnore = true;
  }

  burst(at: THREE.Vector3, color: THREE.Color, count: number, speed: number, options: { up?: number; gravity?: number; life?: number } = {}) {
    const p = this.position.array as Float32Array;
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % SPARKS;
      at.toArray(p, i * 3);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const v = speed * (0.4 + Math.random() * 0.8);
      this.velocity[i * 3] = Math.sin(phi) * Math.cos(theta) * v;
      this.velocity[i * 3 + 1] = Math.abs(Math.cos(phi)) * v * 0.6 + (options.up ?? 0);
      this.velocity[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * v;
      this.maxLife[i] = this.life[i] = (options.life ?? 0.4) * (0.6 + Math.random() * 0.6);
      this.gravity[i] = options.gravity ?? 7;
      color.toArray(this.tint, i * 3);
    }
  }

  update(dt: number) {
    const p = this.position.array as Float32Array;
    const c = this.colorAttr.array as Float32Array;
    let live = false;
    for (let i = 0; i < SPARKS; i++) {
      if (this.life[i] <= 0) {
        c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = 0;
        continue;
      }
      live = true;
      this.life[i] -= dt;
      this.velocity[i * 3 + 1] -= this.gravity[i] * dt;
      for (let k = 0; k < 3; k++) p[i * 3 + k] += this.velocity[i * 3 + k] * dt;
      const fade = Math.max(0, this.life[i] / this.maxLife[i]);
      for (let k = 0; k < 3; k++) c[i * 3 + k] = this.tint[i * 3 + k] * fade;
    }
    this.points.visible = live;
    if (live) {
      this.position.needsUpdate = true;
      this.colorAttr.needsUpdate = true;
    }
  }

  dispose() {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

// --- specials ---------------------------------------------------------------------------

const BOLT_POINTS = 12;
/** The pieces round a burst: rays, feathers, beads, flames, or crystals. */
const SHARDS = 18;

/** Each element's pieces, built once and shared by every burst. */
const PIECES: Partial<Record<Element, THREE.BufferGeometry>> = {};
function piecesFor(element: Element): THREE.BufferGeometry {
  const made = PIECES[element];
  if (made) return made;
  let g: THREE.BufferGeometry;
  switch (element) {
    case "spectro":
      // A ray: long and thin, from its foot.
      g = new THREE.BoxGeometry(0.03, 1, 0.03).translate(0, 0.5, 0);
      break;
    case "havoc": {
      // A feather: a tapered vane on a quill.
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.quadraticCurveTo(0.07, 0.12, 0.02, 0.32);
      s.lineTo(0, 0.36);
      s.quadraticCurveTo(-0.06, 0.18, 0, 0);
      g = new THREE.ShapeGeometry(s, 4);
      break;
    }
    case "electro":
    case "uzu":
      g = new THREE.SphereGeometry(0.05, 8, 6);
      break;
    case "nen":
      // A soft orb.
      g = new THREE.IcosahedronGeometry(0.07, 1);
      break;
    case "glacio":
      // A crystal: six-sided, pointed.
      g = new THREE.ConeGeometry(0.1, 1, 6).translate(0, 0.5, 0);
      break;
    default: {
      // A tongue of flame: a teardrop, full low down, licking to a point
      // (and Aero's, unused: it has its wind instead).
      const profile: THREE.Vector2[] = [];
      for (let i = 0; i <= 10; i++) {
        const y = i / 10;
        profile.push(new THREE.Vector2(0.16 * Math.sin(Math.PI * Math.pow(y, 0.55)) * (1 - 0.35 * y), y));
      }
      g = new THREE.LatheGeometry(profile, 8);
    }
  }
  return (PIECES[element] = g);
}

/** Aero's wind: three ribbons wound round a rising column. */
function buildWhirl() {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const s = i / 40;
      const a = s * Math.PI * 4 + (k * Math.PI * 2) / 3;
      const r = 0.35 + s * 0.75;
      points.push(new THREE.Vector3(Math.cos(a) * r, s * 2.6, Math.sin(a) * r));
    }
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, 0.025 + k * 0.008, 4, false));
  }
  const merged = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  for (const p of parts) p.dispose();
  return merged;
}

/** A textured, glowing material: tinted per burst, drawn additively (glow.ts). */
const glowing = (map: THREE.Texture | null, extra: THREE.MeshBasicMaterialParameters = {}) => additive("#ffffff", { map, side: THREE.DoubleSide, ...extra });

/** An open column whose streaks fade out at its top and its foot (vertex colours). */
function buildAura() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 32, 8, true).translate(0, 0.5, 0);
  const position = g.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const v = Math.sin(Math.PI * y) * (1 - 0.4 * y);
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = v;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  // Round it twice, so the streaks are finer.
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 2);
  return g;
}

/** A crescent blade: an outer arc and an inner one off-centre, thick in its middle, to points at its ends. */
function buildCrescent() {
  const shape = new THREE.Shape();
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI * 0.42 + (i / steps) * Math.PI * 0.84;
    if (i) shape.lineTo(Math.cos(a), Math.sin(a));
    else shape.moveTo(Math.cos(a), Math.sin(a));
  }
  for (let i = steps; i >= 0; i--) {
    const a = -Math.PI * 0.42 + (i / steps) * Math.PI * 0.84;
    shape.lineTo(0.2 + Math.cos(a) * 0.78, Math.sin(a) * 0.86);
  }
  return new THREE.ShapeGeometry(shape, 1);
}

/** How many glowing motes a burst has: embers, snow, sparks, soul-lights. */
const GLOW_MOTES = 28;
const moteMatrix = new THREE.Matrix4();
const moteAt = new THREE.Vector3();
const moteS = new THREE.Vector3();

const faceQ = new THREE.Quaternion();
/** Turns a flat card to face the camera, spun `spin` about its own middle. */
function face(mesh: THREE.Object3D, camera: THREE.Camera, spin = 0) {
  mesh.quaternion.copy(camera.getWorldQuaternion(faceQ));
  if (spin) mesh.rotateZ(spin);
}

/** How long each element's burst lasts: Havoc's feathers and Glacio's
 *  mist linger. */
const BURST_SECONDS: Record<Element, number> = { spectro: 1.1, havoc: 1.6, aero: 1.3, electro: 1.1, fusion: 1.2, glacio: 1.5, uzu: 1.0, nen: 2.8 };
const GATHER_SECONDS = 0.42;
const HAVOC_DARK = new THREE.Color("#3a0e2c");
const WHITE = new THREE.Color("#ffffff");
/** Motes that aren't just the element's colour: embers, snow, sinking dark-red sparks. */
const MOTE_COLORS: Partial<Record<Element, THREE.Color>> = {
  fusion: new THREE.Color("#ffb347"),
  glacio: new THREE.Color("#eefaff"),
  havoc: new THREE.Color("#a0182e"),
  spectro: new THREE.Color("#ffe9a0"),
};

/**
 * One special's burst, the same everywhere it's seen. Gathering first,
 * while the wielder winds up: a ring closing in, and for some elements
 * more (Havoc's dark drawn in onto them, Aero's wind tightening, Spectro's
 * rays converging). Then the release: a flash and two shockwaves for all,
 * and each element's own:
 *
 * - Spectro: golden rays fanning out of a tall shaft of light.
 * - Havoc: a dark dome welling up, and dark feathers drifting out and down.
 * - Aero: a whirlwind winding up round the spot, rising and widening.
 * - Electro: bolts from the sky, and beads of spark circling round.
 * - Fusion: tongues of flame flickering up from a column of fire.
 * - Glacio: crystals breaking up out of the ground, and a cold mist
 *   sublimating off them as they sink (snowflakes are FantasyEffects').
 * - Uzu: a sphere of spiralling wind round a white-hot core, rings
 *   orbiting it and motes drawn into it, bursting into a spinning disc.
 * - Nen: a faint column of the mind's hold round the spot, and soft orbs
 *   rising slowly up it while it lasts.
 *
 * Each also lights the place round it for a moment (`light`, read by
 * FantasyLayer for a real pooled light).
 *
 * And over all of it, the glow (glow.ts, `adorn`): a circle of power
 * turning on the ground, soft-edged shockwaves, a glare with a star of
 * streaks where it's brightest, a soft halo. Uzu's sphere is two spiral
 * cards turning against each other round a white-hot core, with rings
 * orbiting it, that bursts into a spinning spiral disc; Nen's hold, and
 * Fusion's heat, a column of streaks rising round the spot. And each its
 * own: Spectro's second circle coming down from the sky, Havoc's dark
 * slashes sweeping round, Aero's blades flung out, Electro's storm
 * overhead, and motes that move as each element does (embers rising, snow
 * drifting down, sparks jumping, soul-lights spiralling up, Uzu's pulled in).
 */
class Burst {
  readonly group = new THREE.Group();
  private ring: THREE.Mesh;
  private ring2: THREE.Mesh;
  private flash: THREE.Mesh;
  private pillar: THREE.Mesh;
  private dark: THREE.Mesh;
  private whirl: THREE.Mesh;
  private shards: THREE.InstancedMesh;
  private bolts: THREE.Mesh[] = [];
  private sigil: THREE.Mesh;
  private glare: THREE.Mesh;
  private halo: THREE.Mesh;
  private swirlA: THREE.Mesh;
  private swirlB: THREE.Mesh;
  private swirlDisc: THREE.Mesh;
  private aura: THREE.Mesh;
  private orbits: THREE.Mesh[] = [];
  private skySigil: THREE.Mesh;
  private crescents: THREE.Mesh[] = [];
  private motes: THREE.InstancedMesh;
  private start = -1e9;
  private element: Element = "spectro";
  private nextBolt = 0;
  private gathering = false;
  /** How bright the burst's light is now, 0 to 1. */
  light = 0;
  readonly color = new THREE.Color();

  constructor() {
    // Shockwaves: soft rings bright at their edge (a flat ring had a hard edge each side).
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glowing(shockTexture()));
    this.ring2 = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glowing(shockTexture()));
    this.sigil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowing(sigilTexture()));
    this.glare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowing(glareTexture()));
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowing(haloTexture()));
    this.swirlA = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowing(swirlTexture()));
    this.swirlB = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowing(swirlTexture()));
    this.swirlDisc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowing(swirlTexture()));
    this.aura = new THREE.Mesh(buildAura(), glowing(auraTexture(), { vertexColors: true }));
    for (let k = 0; k < 3; k++) this.orbits.push(new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 6, 64), additive("#ffffff")));
    // Spectro's second circle, coming down out of the sky (facing down).
    this.skySigil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2), glowing(sigilTexture()));
    // Havoc's slashes and Aero's wind blades: one shape, its own material each (Havoc's is dark).
    const crescent = buildCrescent();
    for (let k = 0; k < 4; k++) this.crescents.push(new THREE.Mesh(crescent, additive("#ffffff", { side: THREE.DoubleSide })));
    this.motes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), glowing(haloTexture()), GLOW_MOTES);
    for (const m of [this.skySigil, this.motes, ...this.crescents]) m.frustumCulled = false;
    for (const m of [this.sigil, this.glare, this.halo, this.swirlA, this.swirlB, this.swirlDisc, this.aura, ...this.orbits]) m.frustumCulled = false;
    // The glare and halo draw last, over the rest of the burst.
    this.glare.renderOrder = 3;
    this.halo.renderOrder = 2;
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), additive("#ffffff"));
    // A column of rising streaks, faded at its foot and its top, not a solid tube.
    this.pillar = new THREE.Mesh(buildAura(), glowing(auraTexture(), { vertexColors: true }));
    // Havoc's dark is dark, so it can't be added light: drawn over the scene.
    this.dark = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({ color: HAVOC_DARK, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.whirl = new THREE.Mesh(buildWhirl(), additive("#ffffff", { side: THREE.DoubleSide }));
    this.shards = new THREE.InstancedMesh(piecesFor("fusion"), additive("#ffffff", { side: THREE.DoubleSide }), SHARDS);
    this.shards.frustumCulled = false;
    this.group.add(this.ring, this.ring2, this.flash, this.pillar, this.dark, this.whirl, this.shards, this.sigil, this.aura, this.swirlDisc, ...this.orbits, this.swirlA, this.swirlB, this.halo, this.glare, this.skySigil, this.motes, ...this.crescents);
    for (let b = 0; b < 3; b++) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BOLT_POINTS * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const index: number[] = [];
      for (let i = 0; i < BOLT_POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      geometry.setIndex(index);
      const bolt = new THREE.Mesh(geometry, additive("#ffffff", { side: THREE.DoubleSide }));
      bolt.frustumCulled = false;
      this.bolts.push(bolt);
      this.group.add(bolt);
    }
    this.group.visible = false;
    this.group.traverse((o) => (o.userData.navIgnore = true));
  }

  get busy() {
    return this.group.visible;
  }

  /** `gathering`: the wind-up at the wielder, rather than the release. */
  fire(element: Element, at: THREE.Vector3, time: number, gathering = false) {
    this.element = element;
    this.start = time;
    this.nextBolt = 0;
    this.gathering = gathering;
    this.group.position.copy(at);
    this.color.set(ELEMENT_COLORS[element]);
    for (const mesh of [this.ring, this.ring2, this.flash, this.pillar, this.whirl, this.sigil, this.aura, this.swirlDisc, ...this.bolts]) (mesh.material as THREE.MeshBasicMaterial).color.copy(this.color);
    // What's brightest runs toward white at its heart.
    const hot = this.color.clone().lerp(WHITE, 0.45);
    for (const mesh of [this.glare, this.swirlA, this.swirlB, ...this.orbits]) (mesh.material as THREE.MeshBasicMaterial).color.copy(hot);
    (this.halo.material as THREE.MeshBasicMaterial).color.copy(hot);
    (this.skySigil.material as THREE.MeshBasicMaterial).color.copy(hot);
    (this.motes.material as THREE.MeshBasicMaterial).color.copy(MOTE_COLORS[element] ?? hot);
    // Havoc's slashes are dark, drawn over the scene; Aero's blades are light.
    for (const c of this.crescents) {
      const m = c.material as THREE.MeshBasicMaterial;
      const dark = element === "havoc";
      if ((m.blending === THREE.NormalBlending) !== dark) {
        m.blending = dark ? THREE.NormalBlending : THREE.AdditiveBlending;
        m.needsUpdate = true;
      }
      m.color.copy(dark ? HAVOC_DARK : hot);
    }
    // Havoc's feathers are dark too; the rest of the pieces glow.
    const pieces = this.shards.material as THREE.MeshBasicMaterial;
    const dark = element === "havoc";
    if ((pieces.blending === THREE.NormalBlending) !== dark) {
      pieces.blending = dark ? THREE.NormalBlending : THREE.AdditiveBlending;
      pieces.needsUpdate = true;
    }
    pieces.color.copy(dark ? HAVOC_DARK : this.color);
    this.shards.geometry = piecesFor(element);
    // Glacio's mist is white with a cold tint, not the element's colour.
    if (element === "glacio") (this.flash.material as THREE.MeshBasicMaterial).color.set("#dff8ff");
    this.group.visible = true;
  }

  update(time: number, camera: THREE.Camera) {
    if (!this.group.visible) return;
    const age = time - this.start;
    const e = this.element;
    posed = this.shards;
    const opacity = (mesh: THREE.Object3D, value: number) => ((mesh as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = Math.max(0, value));
    const show = (mesh: THREE.Object3D, on: boolean) => (mesh.visible = on);
    if (this.gathering) {
      if (age > GATHER_SECONDS) {
        this.group.visible = false;
        this.light = 0;
        return;
      }
      const k = age / GATHER_SECONDS;
      this.ring.scale.setScalar(2.4 - 2 * k * k);
      this.ring.position.y = 0.06;
      opacity(this.ring, 0.25 + 0.6 * k);
      for (const mesh of [this.ring2, this.pillar, ...this.bolts]) show(mesh, false);
      this.flash.scale.setScalar(0.15 + 0.35 * k);
      this.flash.position.y = 1;
      opacity(this.flash, 0.35 * k);
      // The dark drawn in onto them, closing round them.
      show(this.dark, e === "havoc");
      if (e === "havoc") {
        this.dark.scale.setScalar(2.2 - 1.8 * k);
        this.dark.position.y = 1;
        opacity(this.dark, 0.15 + 0.45 * k);
      }
      // The wind tightening round them, spinning faster; Uzu's, wound tight into a sphere in the hand.
      show(this.whirl, e === "aero" || e === "uzu");
      if (e === "aero") {
        this.whirl.position.y = 0;
        this.whirl.rotation.set(0, 0, 0);
        this.whirl.scale.set(1.6 - 0.9 * k, 0.6 + 0.2 * k, 1.6 - 0.9 * k);
        this.whirl.rotation.y = -age * (6 + 10 * k);
        opacity(this.whirl, 0.5 * k);
      } else if (e === "uzu") {
        this.whirl.scale.set(0.5 - 0.25 * k, 0.32 - 0.12 * k, 0.5 - 0.25 * k);
        this.whirl.position.y = 0.75;
        this.whirl.rotation.set(0.5, -age * 30, 0);
        opacity(this.whirl, 0.85 * k);
      }
      // Light gathering in from all round.
      show(this.shards, e === "spectro");
      if (e === "spectro") {
        for (let i = 0; i < SHARDS; i++) {
          rayDirection(i, shardDir);
          const r = 2.2 * (1 - k);
          pieceMatrix(i, shardAt.set(0, 1, 0).addScaledVector(shardDir, r + 0.3), shardQ.setFromUnitVectors(UP, shardDir.negate()), shardS.set(1, 0.6 * (1 - k) + 0.05, 1));
        }
        this.shards.instanceMatrix.needsUpdate = true;
        opacity(this.shards, 0.7 * k);
      }
      this.light = 0.35 * k;
      this.adorn(time, age, camera, k);
      return;
    }
    const life = BURST_SECONDS[e];
    if (age > life) {
      this.group.visible = false;
      this.light = 0;
      return;
    }

    // ---- what every element shares: two shockwaves and a flash ----------
    const grow = 1 - Math.pow(1 - Math.min(1, age / 0.5), 3);
    show(this.ring, true);
    show(this.ring2, true);
    this.ring.scale.setScalar(0.3 + grow * 3.6);
    this.ring.position.y = 0.08;
    opacity(this.ring, (e === "havoc" ? 0.7 : e === "nen" ? 0.35 : 1) - age / 0.7);
    const late = Math.max(0, age - 0.12);
    this.ring2.scale.setScalar(0.3 + (1 - Math.pow(1 - Math.min(1, late / 0.6), 3)) * 4.6);
    this.ring2.position.y = 0.1;
    opacity(this.ring2, (e === "nen" ? 0.25 : 0.7) * (1 - late / 0.75));
    if (e === "glacio") {
      // A cold mist breathing out and lingering, rather than a flash.
      this.flash.scale.set(0.6 + age * 2.2, 0.4 + age * 1.1, 0.6 + age * 2.2);
      this.flash.position.y = 0.4;
      opacity(this.flash, 0.22 * Math.min(1, age / 0.15) * (1 - age / life));
    } else if (e === "uzu") {
      // The sphere itself, pulsing as it spins, then bursting.
      this.flash.scale.setScalar((0.42 + 0.05 * Math.sin(time * 40)) * (age < 0.5 ? 1 : 1 + (age - 0.5) * 3));
      this.flash.position.y = 1.0;
      // Faint: the spiral cards and the halo are the sphere now; this is its body.
      opacity(this.flash, age < 0.5 ? 0.3 : 0.3 - (age - 0.5) * 0.6);
    } else if (e === "nen") {
      this.flash.scale.setScalar(0.3 + Math.min(1, age / 0.3) * 0.5);
      this.flash.position.y = 1.2;
      opacity(this.flash, 0.25 * (1 - age / life));
    } else {
      this.flash.scale.setScalar(0.3 + Math.min(1, age / 0.12) * (e === "fusion" ? 1.25 : e === "havoc" ? 0.6 : 0.9));
      this.flash.position.y = 0.9;
      opacity(this.flash, (e === "spectro" ? 0.75 : 0.55) - age * 2.2);
    }

    // ---- the column: Spectro's tall shaft of light, Electro's, Fusion's
    // fire, and Havoc's plunging down from above onto the spot; Aero and
    // Glacio have their own instead ----------------------------------------
    // (Fusion has its heat aura instead: adorn.)
    const column = e === "spectro" || e === "electro" || e === "havoc";
    show(this.pillar, column || e === "nen");
    if (e === "nen") {
      // The hold: a faint column round them while it lasts, breathing.
      this.pillar.position.y = 0;
      this.pillar.scale.set(0.62 + 0.04 * Math.sin(time * 3), 2.6, 0.62 + 0.04 * Math.sin(time * 3));
      opacity(this.pillar, 0.2 * Math.min(1, age / 0.3) * (1 - age / life) * (0.7 + 0.3 * Math.sin(time * 4)));
    } else if (e === "havoc") {
      const fall = Math.min(1, age / 0.12);
      this.pillar.scale.set(0.22 + age * 0.3, 0.01 + fall * 6, 0.22 + age * 0.3);
      this.pillar.position.y = 6 * (1 - fall);
      opacity(this.pillar, 0.6 * (1 - age / 0.6));
    } else if (column) {
      this.pillar.position.y = 0;
      const rise = Math.min(1, age / 0.25);
      const wide = e === "spectro" ? 0.32 : 0.45;
      this.pillar.scale.set(wide + age * 0.6, 0.5 + rise * 8, wide + age * 0.6);
      opacity(this.pillar, (e === "spectro" ? 0.8 : 0.6) * (1 - age / 0.8));
    }

    // ---- Havoc: a dark dome welling up and fading --------------------------
    show(this.dark, e === "havoc");
    if (e === "havoc") {
      const swell = 1 - Math.pow(1 - Math.min(1, age / 0.35), 2);
      this.dark.scale.set(0.4 + swell * 1.5, 0.25 + swell * 0.9, 0.4 + swell * 1.5);
      this.dark.position.y = 0;
      opacity(this.dark, 0.4 * (1 - age / life));
    }

    // ---- Aero: the whirlwind; Uzu: the spiral wound round its sphere -------
    show(this.whirl, e === "aero" || e === "uzu");
    if (e === "aero") {
      const up = Math.min(1, age / 0.3);
      this.whirl.position.y = 0;
      this.whirl.rotation.set(0, -age * 9, 0);
      this.whirl.scale.set(0.8 + age * 1.6, 0.4 + up * 1.2, 0.8 + age * 1.6);
      opacity(this.whirl, 0.75 * (1 - age / life));
    } else if (e === "uzu") {
      const open = age < 0.5 ? 0 : (age - 0.5) * 2;
      this.whirl.position.y = 0.62 - open * 0.3;
      this.whirl.rotation.set(0.55, -age * 34, 0.2);
      this.whirl.scale.set(0.34 + open * 1.2, 0.3 + open * 0.4, 0.34 + open * 1.2);
      opacity(this.whirl, 0.9 * (1 - age / life));
    }

    // ---- the pieces -----------------------------------------------------------
    // Aero has its wind; Uzu its glowing motes (adorn) in place of beads.
    show(this.shards, e !== "aero" && e !== "uzu");
    if (e !== "aero" && e !== "uzu") {
      const up = age < 0.18 ? age / 0.18 : Math.max(0, 1 - (age - 0.18) / 0.7);
      let fade = 0.85 * up;
      for (let i = 0; i < SHARDS; i++) {
        const a = (i / SHARDS) * Math.PI * 2 + 0.35;
        const ring = 0.9 + (i % 3) * 0.35;
        switch (e) {
          case "spectro": {
            // Rays fanning out of the light, lengthening as they go.
            rayDirection(i, shardDir);
            const out = Math.min(1, age / 0.3);
            pieceMatrix(i, shardAt.set(0, 1, 0).addScaledVector(shardDir, 0.2 + out * 0.5), shardQ.setFromUnitVectors(UP, shardDir), shardS.set(1, 0.3 + out * (1.6 + (i % 3) * 0.5), 1));
            fade = 0.8 * (1 - age / 0.75);
            break;
          }
          case "havoc": {
            // Feathers thrown up and out, drifting down, turning as they fall.
            const t = age;
            const r = 0.4 + t * (1.2 + (i % 4) * 0.35);
            const y = 0.4 + 2.2 * t - 1.4 * t * t + (i % 3) * 0.2;
            pieceMatrix(i, shardAt.set(Math.cos(a) * r, Math.max(0.02, y), Math.sin(a) * r), shardQ.setFromEuler(shardE.set(t * (3 + (i % 3)), a + t * 2, Math.sin(t * 5 + i) * 0.8)), shardS.setScalar(1.9));
            fade = 0.9 * Math.min(1, age / 0.1) * (1 - age / life);
            break;
          }
          case "electro": {
            // Beads of spark circling round in two rising rings.
            const lap = i % 2 ? 1 : -1;
            const r = 0.7 + age * 1.6;
            const turn = a + lap * age * 9;
            pieceMatrix(i, shardAt.set(Math.cos(turn) * r, 0.5 + (i % 2) * 0.6 + age * 0.8 + 0.08 * Math.sin(time * 40 + i), Math.sin(turn) * r), shardQ.identity(), shardS.setScalar(0.6 + 0.6 * Math.abs(Math.sin(time * 25 + i))));
            fade = 0.95 * (1 - age / life);
            break;
          }
          case "glacio": {
            // Crystals breaking up out of the ground round the spot, leaning
            // out, and sinking back as they turn to mist.
            const tall = 1.1 * (0.6 + (i % 3) * 0.35);
            const lean = 0.3 + (i % 2) * 0.15;
            pieceMatrix(i, shardAt.set(Math.cos(a) * ring * 0.9, 0, Math.sin(a) * ring * 0.9), shardQ.setFromEuler(shardE.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean)), shardS.set(1, Math.max(0.001, tall * up), 1));
            break;
          }
          case "nen": {
            // Soft orbs rising slowly round the one held, drifting round.
            const climb = ((age * 0.6 + i / SHARDS) % 1) * 2.4;
            const turn = a + age * 0.8;
            pieceMatrix(i, shardAt.set(Math.cos(turn) * 0.62, climb, Math.sin(turn) * 0.62), shardQ.identity(), shardS.setScalar(0.7 + 0.3 * Math.sin(time * 3 + i)));
            fade = 0.65 * Math.min(1, age / 0.3) * (1 - age / life);
            break;
          }
          default: {
            // Fusion: tongues of flame licking up round the spot, each
            // flickering in height and width, swaying, and drawn in toward
            // the middle as they burn.
            const tall = 1.1 * (0.6 + (i % 3) * 0.35) * (0.75 + 0.35 * Math.sin(time * 23 + i * 1.7));
            const fat = 0.9 + 0.35 * Math.sin(time * 17 + i * 2.3);
            const sway = 0.12 * Math.sin(time * 9 + i);
            const r = ring * (0.75 - 0.25 * Math.min(1, age / 0.8));
            pieceMatrix(i, shardAt.set(Math.cos(a) * r, 0, Math.sin(a) * r), shardQ.setFromEuler(shardE.set(Math.sin(a) * sway, time * 2 + i, -Math.cos(a) * sway)), shardS.set(fat, Math.max(0.001, tall * up), fat));
          }
        }
      }
      this.shards.instanceMatrix.needsUpdate = true;
      opacity(this.shards, fade);
    }

    // ---- Electro: bolts from the sky ------------------------------------------
    const bolting = e === "electro" && age < 0.5;
    for (const bolt of this.bolts) bolt.visible = bolting;
    if (bolting && time >= this.nextBolt) {
      this.nextBolt = time + 0.05;
      for (const bolt of this.bolts) jag(bolt, camera, this.group.position);
    }

    // The light: Electro flickers, Fusion wavers, Havoc is a dim glow.
    const fade = Math.max(0, 1 - age / 0.7);
    this.light =
      e === "electro" ? fade * (0.55 + 0.45 * Math.sin(time * 60)) : e === "fusion" ? fade * (0.8 + 0.2 * Math.sin(time * 17)) : e === "havoc" ? 0.45 * fade : e === "nen" ? 0.35 * Math.max(0, 1 - age) : fade * fade;
    this.adorn(time, age, camera, null);
  }

  /**
   * The glow over the shapes (glow.ts), in the wind-up (`gather`, 0 to 1)
   * or the release (`gather` null): the circle of power, the glare and
   * halo, Uzu's spiralling sphere, the auras.
   */
  private adorn(time: number, age: number, camera: THREE.Camera, gather: number | null) {
    const e = this.element;
    const life = BURST_SECONDS[e];
    const opacity = (mesh: THREE.Object3D, value: number) => ((mesh as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = Math.max(0, Math.min(1, value)));
    const releasing = gather === null;
    const k = gather ?? 1;
    const t = releasing ? Math.min(1, age / life) : 0;
    const uzu = e === "uzu";
    const nen = e === "nen";
    // Electro's light stutters; the rest breathe.
    const flicker = e === "electro" ? 0.55 + 0.45 * Math.abs(Math.sin(time * 73) * Math.sin(time * 41)) : 1;

    // ---- the circle of power on the ground, turning -------------------------
    this.sigil.visible = true;
    this.sigil.position.y = 0.04;
    this.sigil.rotation.y = time * (nen ? 0.35 : 0.9 + (releasing ? 0 : 2 * k)) * (e === "havoc" ? -1 : 1);
    this.sigil.scale.setScalar(releasing ? 2.5 + 0.5 * Math.min(1, age / 0.4) : 1.2 + 1.2 * k);
    opacity(this.sigil, releasing ? (nen ? 0.5 : 0.75) * Math.min(1, age / 0.08 + 0.6) * (1 - t) : 0.65 * k);

    // ---- where it's brightest: Uzu's sphere, Nen's held one, the flash -------
    const heart = uzu ? (releasing ? 1.0 : 0.75) : nen ? 1.2 : e === "spectro" ? 1.3 : releasing ? 0.9 : 1.0;
    const gl = this.glare;
    const ha = this.halo;
    gl.visible = ha.visible = true;
    gl.position.y = ha.position.y = heart;
    face(gl, camera, uzu ? time * 0.6 : 0);
    face(ha, camera);
    if (!releasing) {
      gl.scale.setScalar((0.5 + 1.3 * k) * (uzu ? 1.2 : 1));
      opacity(gl, 0.7 * k * flicker);
      ha.scale.setScalar(0.3 + 0.7 * k);
      opacity(ha, 0.6 * k);
    } else if (uzu) {
      // Held, blazing and pulsing as it spins; then it bursts, flaring wide.
      const held = age < 0.5;
      const pulse = 1 + 0.08 * Math.sin(time * 38);
      gl.scale.setScalar(held ? 2.2 * pulse : 2.2 + (age - 0.5) * 9);
      opacity(gl, held ? 0.4 : 0.8 - (age - 0.5) * 1.6);
      ha.scale.setScalar(held ? 0.32 * pulse : 0.32 + (age - 0.5) * 4);
      opacity(ha, held ? 0.55 : 0.55 - (age - 0.5) * 1.1);
    } else if (nen) {
      gl.scale.setScalar(1.4 + 0.15 * Math.sin(time * 3));
      opacity(gl, 0.4 * Math.min(1, age / 0.3) * (1 - t));
      ha.scale.setScalar(0.9 + 0.1 * Math.sin(time * 4));
      opacity(ha, 0.35 * (1 - t));
    } else {
      // A flare at the release, fading as the rest plays out.
      const flare = Math.exp(-age * 7);
      gl.scale.setScalar((e === "fusion" ? 3.2 : e === "spectro" ? 4.2 : e === "havoc" ? 1.8 : 3) * (0.55 + 0.8 * flare));
      opacity(gl, (e === "havoc" ? 0.45 : 0.95) * (0.35 + 0.65 * flare) * (1 - t) * flicker);
      ha.scale.setScalar(1.8 * (1 - 0.4 * t));
      opacity(ha, 0.45 * (1 - t) * (1 - t) * flicker);
    }

    // ---- Uzu: the spiralling sphere, its orbits, the disc it bursts into -----
    for (const m of [this.swirlA, this.swirlB, ...this.orbits]) m.visible = uzu && (!releasing || age < 0.75);
    this.swirlDisc.visible = uzu && releasing && age >= 0.45;
    if (uzu) {
      const held = !releasing || age < 0.5;
      const grow = releasing ? (held ? 1 : 1 + (age - 0.5) * 5) : 0.25 + 0.75 * k;
      const fadeOut = held ? 1 : Math.max(0, 1 - (age - 0.5) * 4);
      const r = 0.48 * grow;
      this.swirlA.position.y = this.swirlB.position.y = heart;
      face(this.swirlA, camera, -time * 16);
      face(this.swirlB, camera, time * 11 + 1);
      this.swirlA.scale.setScalar(r * 2.3);
      this.swirlB.scale.setScalar(r * 1.7);
      opacity(this.swirlA, 0.95 * k * fadeOut);
      opacity(this.swirlB, 0.75 * k * fadeOut);
      this.orbits.forEach((o, i) => {
        o.position.y = heart;
        o.rotation.set(time * (7 + i * 3) + i * 1.3, time * (11 - i * 2), i * 1.1);
        o.scale.setScalar(r * (1.05 + i * 0.12));
        opacity(o, (0.7 - i * 0.12) * k * fadeOut);
      });
      if (this.swirlDisc.visible) {
        const open = (age - 0.45) / 0.55;
        this.swirlDisc.position.y = 0.95;
        this.swirlDisc.rotation.set(0.12, -time * 14, 0.08);
        this.swirlDisc.scale.setScalar(1 + open * 7);
        opacity(this.swirlDisc, 0.85 * Math.min(1, open * 5) * (1 - open));
      }
    }

    // ---- Nen's hold, Fusion's heat: streaks rising round the spot ------------
    const aura = nen || (e === "fusion" && releasing);
    this.aura.visible = aura;
    if (aura) {
      const map = (this.aura.material as THREE.MeshBasicMaterial).map;
      if (map) map.offset.y = -time * (nen ? 0.45 : 1.1);
      const wide = nen ? 0.72 + 0.04 * Math.sin(time * 3) : 0.95;
      this.aura.scale.set(wide, (nen ? 2.9 : 2.2) * (releasing ? Math.min(1, age / 0.3) : k), wide);
      this.aura.rotation.y = time * (nen ? 0.25 : -0.6);
      opacity(this.aura, (nen ? 0.55 : 0.4) * (releasing ? Math.min(1, age / 0.25) * (1 - t) : 0.6 * k) * (0.85 + 0.15 * Math.sin(time * 5)));
    }

    // ---- Spectro: a second circle coming down out of the sky, onto them ------
    this.skySigil.visible = e === "spectro" && releasing;
    if (this.skySigil.visible) {
      const fall = 1 - Math.pow(1 - Math.min(1, age / 0.55), 3);
      this.skySigil.position.y = 7 - 4.6 * fall;
      this.skySigil.rotation.y = -time * 1.4;
      this.skySigil.scale.setScalar(3.2 - 1.2 * fall);
      opacity(this.skySigil, 0.8 * Math.min(1, age / 0.1) * (1 - t));
    }

    // ---- Havoc's slashes sweeping round them; Aero's blades flung out -------
    const blades = releasing && (e === "havoc" || e === "aero");
    this.crescents.forEach((c, i) => {
      c.visible = blades && (e === "aero" || i < 2);
      if (!c.visible) return;
      if (e === "havoc") {
        // Two great dark arcs, a sweep each, one high, one low, crossing.
        const sweep = Math.min(1, age / 0.35);
        const along = 1 - Math.pow(1 - sweep, 3);
        c.position.set(0, i ? 0.7 : 1.4, 0);
        c.rotation.set(-Math.PI / 2 + (i ? 0.35 : -0.35), 0, (i ? -1 : 1) * (along * Math.PI * 1.6) + i * Math.PI);
        c.scale.setScalar(1.2 + along * 0.9);
        opacity(c, 0.85 * Math.min(1, age / 0.05) * (1 - Math.min(1, age / 0.9)));
      } else {
        // Wind blades, upright, thrown out four ways, spinning as they go.
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const out = 0.5 + age * 5.5;
        c.position.set(Math.cos(a) * out, 1 + 0.25 * Math.sin(age * 6 + i), Math.sin(a) * out);
        c.rotation.set(0, -a + Math.PI / 2, age * 14 + i);
        c.scale.setScalar(0.55 + age * 0.5);
        opacity(c, 0.8 * (1 - Math.min(1, age / 0.8)));
      }
    });

    // ---- the motes: each element's own drift ---------------------------------
    this.motes.visible = true;
    camera.getWorldQuaternion(faceQ);
    let moteFade = releasing ? (1 - t) * Math.min(1, age / 0.1) : 0.8 * k;
    for (let i = 0; i < GLOW_MOTES; i++) {
      const seed = i * 12.9898;
      const r0 = 0.5 + ((Math.sin(seed) + 1) / 2) * 1.0;
      const a0 = (i / GLOW_MOTES) * Math.PI * 2 + Math.sin(seed * 3) * 0.5;
      const phase = (age * 0.7 + i / GLOW_MOTES) % 1;
      let size = 0.09 + 0.05 * Math.sin(seed * 7);
      switch (e) {
        case "fusion": {
          // Embers: up out of the fire, wiggling, shrinking as they cool.
          const y = phase * 3.2;
          moteAt.set(Math.cos(a0) * r0 * 0.7 + 0.12 * Math.sin(time * 6 + i), y, Math.sin(a0) * r0 * 0.7 + 0.12 * Math.cos(time * 5 + i));
          size *= 1.2 - phase;
          break;
        }
        case "glacio": {
          // Snow: drifting down and out through the mist, swaying.
          const y = 2.6 - phase * 2.6;
          const r = r0 * (0.6 + phase * 0.9);
          moteAt.set(Math.cos(a0 + time * 0.3) * r + 0.1 * Math.sin(time * 2 + i), y, Math.sin(a0 + time * 0.3) * r);
          size *= 0.8;
          break;
        }
        case "spectro": {
          // Motes of light rising slowly up the shaft.
          moteAt.set(Math.cos(a0) * r0 * 0.4, 0.2 + phase * 4.5, Math.sin(a0) * r0 * 0.4);
          size *= 0.9 + 0.4 * Math.sin(time * 9 + i);
          break;
        }
        case "electro": {
          // Sparks jumping about a ring, never still.
          const jump = Math.floor(time * 18 + i * 3.1);
          const ja = a0 + Math.sin(jump * 2.7) * 0.6;
          moteAt.set(Math.cos(ja) * (0.8 + age * 1.2), 0.3 + ((Math.sin(jump * 1.3 + i) + 1) / 2) * 1.8, Math.sin(ja) * (0.8 + age * 1.2));
          size *= 0.6 + Math.abs(Math.sin(time * 40 + i));
          break;
        }
        case "havoc": {
          // Dark-red embers sinking out of the dark.
          moteAt.set(Math.cos(a0) * r0 * (0.8 + phase * 0.6), 2.4 - phase * 2.3, Math.sin(a0) * r0 * (0.8 + phase * 0.6));
          break;
        }
        case "aero": {
          // Caught in the whirlwind: spiralling up and out.
          const turn = a0 + time * 5;
          const r = 0.4 + phase * 1.8;
          moteAt.set(Math.cos(turn) * r, phase * 3, Math.sin(turn) * r);
          size *= 0.7;
          break;
        }
        case "uzu": {
          // Held, drawn in to the sphere in a spiral; burst, flung out.
          const turn = a0 + time * 9;
          const r = releasing && age >= 0.5 ? 0.3 + (age - 0.5) * 7 * (0.6 + r0 * 0.4) : 1.6 * (1 - phase) * r0;
          moteAt.set(Math.cos(turn) * r, heart + Math.sin(turn * 0.5) * r * 0.25, Math.sin(turn) * r);
          size *= 0.8;
          break;
        }
        default: {
          // Nen: soul-lights spiralling slowly up the aura.
          const turn = a0 + time * 0.9;
          moteAt.set(Math.cos(turn) * 0.75, phase * 2.8, Math.sin(turn) * 0.75);
          size *= 1.3 * (0.8 + 0.2 * Math.sin(time * 4 + i));
        }
      }
      moteMatrix.compose(moteAt, faceQ, moteS.setScalar(Math.max(0.001, size)));
      this.motes.setMatrixAt(i, moteMatrix);
    }
    this.motes.instanceMatrix.needsUpdate = true;
    if (e === "havoc") moteFade *= 0.9;
    opacity(this.motes, moteFade);

    // ---- Electro: the storm overhead the bolts come down from ----------------
    if (e === "electro" && releasing && age < 0.6) {
      // (The glare doubles as it, raised, while the bolts fall.)
      gl.position.y = 6.5;
      gl.scale.setScalar(3.5);
      opacity(gl, 0.6 * flicker * (1 - age / 0.6));
    }
  }

  dispose() {
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh === (this.shards as unknown)) return;
      mesh.geometry?.dispose();
      (mesh.material as THREE.Material | undefined)?.dispose();
    });
    (this.shards.material as THREE.Material).dispose();
  }
}

const shardMatrix = new THREE.Matrix4();
const shardAt = new THREE.Vector3();
const shardDir = new THREE.Vector3();
const shardQ = new THREE.Quaternion();
const shardE = new THREE.Euler();
const shardS = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
let posed: THREE.InstancedMesh | null = null;
function pieceMatrix(i: number, at: THREE.Vector3, q: THREE.Quaternion, s: THREE.Vector3) {
  shardMatrix.compose(at, q, s);
  posed!.setMatrixAt(i, shardMatrix);
}
/** The i-th of Spectro's rays: spread round, tipped up a little. */
function rayDirection(i: number, out: THREE.Vector3) {
  const a = (i / SHARDS) * Math.PI * 2;
  const tip = ((i % 3) - 0.6) * 0.45;
  return out.set(Math.cos(a) * Math.cos(tip), Math.sin(tip), Math.sin(a) * Math.cos(tip));
}

const side = new THREE.Vector3();
const toCamera = new THREE.Vector3();
/** A new zig-zag from above down to the burst, as a ribbon facing the camera. */
function jag(bolt: THREE.Mesh, camera: THREE.Camera, origin: THREE.Vector3) {
  const attr = bolt.geometry.getAttribute("position") as THREE.BufferAttribute;
  const p = attr.array as Float32Array;
  toCamera.copy(camera.position).sub(origin).setY(0).normalize();
  side.set(-toCamera.z, 0, toCamera.x).multiplyScalar(0.06);
  const sway = (Math.random() - 0.5) * 2;
  for (let i = 0; i < BOLT_POINTS; i++) {
    const s = i / (BOLT_POINTS - 1);
    const jitter = i === 0 || i === BOLT_POINTS - 1 ? 0 : (Math.random() - 0.5) * 0.7;
    const x = sway * (1 - s) + jitter * toCamera.z;
    const z = -jitter * toCamera.x;
    const y = 7 * (1 - s);
    p[i * 6] = x - side.x; p[i * 6 + 1] = y; p[i * 6 + 2] = z - side.z;
    p[i * 6 + 3] = x + side.x; p[i * 6 + 4] = y; p[i * 6 + 5] = z + side.z;
  }
  attr.needsUpdate = true;
}

// --- arrows ---------------------------------------------------------------------------

const ahead = new THREE.Vector3();

const ARROW_SPEED = 30;
export const arrowSeconds = (distance: number) => distance / ARROW_SPEED;
/** A rod's bolt, slower than an arrow: it can be seen coming, and dodged. */
export const BOLT_SPEED = 11;

/** A rod's bolt: a bright core in a glow and a halo (tinted at each cast). */
function buildBolt(): THREE.Group {
  const group = new THREE.Group();
  const layer = (radius: number, tint: number, opacity: number) => {
    const m = additive("#ffffff", { opacity });
    m.userData.tint = tint;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), m);
    mesh.userData.navIgnore = true;
    group.add(mesh);
  };
  layer(0.06, 0.7, 1);
  layer(0.13, 0.2, 0.55);
  layer(0.24, 0, 0.22);
  return group;
}

interface Flight {
  mesh: THREE.Group;
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
  seconds: number;
  live: boolean;
  onLanded: (at: THREE.Vector3) => void;
  /** What it meets on the stretch it just flew, if anything: it stops
   *  there. A real projectile, so a target can step out of its way. */
  meets: ArrowTest | null;
  last: THREE.Vector3;
  /** A rod's bolt: straight, slow, wavering, not an arrow's arc. */
  bolt: boolean;
}

export type ArrowTest = (from: THREE.Vector3, to: THREE.Vector3) => THREE.Vector3 | null;

class Arrows {
  readonly group = new THREE.Group();
  private plain: Flight[] = [];
  private special = {} as Record<Element, Flight>;
  private all: Flight[] = [];

  constructor() {
    const flight = (mesh: THREE.Group): Flight => {
      mesh.visible = false;
      this.group.add(mesh);
      return { mesh, from: new THREE.Vector3(), to: new THREE.Vector3(), start: 0, seconds: 1, live: false, onLanded: () => {}, meets: null, last: new THREE.Vector3(), bolt: false };
    };
    for (let i = 0; i < 8; i++) this.plain.push(flight(buildArrow()));
    for (const element of ELEMENTS) this.special[element] = flight(buildArrow(ELEMENT_COLORS[element]));
    for (let i = 0; i < 6; i++) this.bolts.push({ ...flight(buildBolt()), bolt: true });
    this.all = [...this.plain, ...Object.values(this.special), ...this.bolts];
  }
  private bolts: Flight[] = [];

  /** A rod's bolt, in its element's colour (a mage's spell is quicker,
   *  and a falling star quicker still). */
  fireBolt(from: THREE.Vector3, to: THREE.Vector3, element: Element, time: number, onLanded: (at: THREE.Vector3) => void, meets: ArrowTest | null, speed = BOLT_SPEED) {
    const f = this.bolts.find((b) => !b.live) ?? this.bolts[0];
    const color = new THREE.Color(ELEMENT_COLORS[element]);
    f.mesh.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m?.userData.tint) m.color.copy(color).lerp(new THREE.Color("#ffffff"), m.userData.tint as number);
    });
    this.launch(f, from, to, time, onLanded, meets, from.distanceTo(to) / speed);
  }

  fire(from: THREE.Vector3, to: THREE.Vector3, element: Element | null, time: number, onLanded: (at: THREE.Vector3) => void, meets: ArrowTest | null) {
    const f = element ? this.special[element] : (this.plain.find((a) => !a.live) ?? this.plain[0]);
    this.launch(f, from, to, time, onLanded, meets, arrowSeconds(from.distanceTo(to)));
  }

  private launch(f: Flight, from: THREE.Vector3, to: THREE.Vector3, time: number, onLanded: (at: THREE.Vector3) => void, meets: ArrowTest | null, seconds: number) {
    f.from.copy(from);
    f.to.copy(to);
    f.start = time;
    f.seconds = Math.max(0.05, seconds);
    f.onLanded = onLanded;
    f.meets = meets;
    f.last.copy(from);
    f.live = true;
    f.mesh.visible = true;
    f.mesh.position.copy(from);
    f.mesh.lookAt(to);
  }

  update(time: number) {
    for (const f of this.all) {
      if (!f.live) continue;
      const s = (time - f.start) / f.seconds;
      if (s >= 1) {
        f.live = false;
        f.mesh.visible = false;
        f.onLanded(f.to);
        continue;
      }
      // A shallow arc, highest midway, longer shots arcing more; the arrow
      // turned along it.
      const arc = (from: THREE.Vector3, to: THREE.Vector3, t: number, out: THREE.Vector3) =>
        out.lerpVectors(from, to, t).setY(out.y + Math.sin(Math.PI * t) * Math.min(1.6, from.distanceTo(to) * 0.04));
      if (f.bolt) {
        // Straight on, wavering a little, spinning.
        f.mesh.position.lerpVectors(f.from, f.to, s);
        f.mesh.position.y += 0.06 * Math.sin(time * 14);
        f.mesh.rotation.z = time * 9;
      } else arc(f.from, f.to, s, f.mesh.position);
      const met = f.meets?.(f.last, f.mesh.position);
      if (met) {
        f.live = false;
        f.mesh.visible = false;
        f.onLanded(met);
        continue;
      }
      f.last.copy(f.mesh.position);
      if (!f.bolt) f.mesh.lookAt(arc(f.from, f.to, Math.min(1, s + 0.02), ahead));
    }
  }

  dispose() {
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      (mesh.material as THREE.Material | undefined)?.dispose();
    });
  }
}

// --- a mage's rings -------------------------------------------------------------------------

/** A mage's spell, quicker than a rod's bolt; its falling star quicker still. */
export const SPELL_SPEED = 19;
/** A spell's burst: how wide its ring grows, metres, and how long it lasts. */
const SPELL_RING = { radius: 2.0, seconds: 0.45 };
const STARFALL_RUNE = { radius: 4.2, seconds: 0 };

let runeMap: THREE.CanvasTexture | null = null;
/** A magic circle: rings, a band of runes between them, a star inside. */
function runeTexture(): THREE.Texture | null {
  if (runeMap || typeof document === "undefined") return runeMap;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(128, 128);
  ctx.strokeStyle = "#ffffff";
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "#ffffff";
  ctx.shadowBlur = 4;
  for (const [r, w] of [[124, 3], [116, 1.5], [88, 1.5], [80, 3]]) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The runes: little made-up glyphs of strokes, round the band.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.lineWidth = 2;
  for (let k = 0; k < 22; k++) {
    ctx.save();
    ctx.rotate((k / 22) * Math.PI * 2);
    ctx.translate(0, -102);
    ctx.beginPath();
    for (let j = 0; j < 3; j++) {
      const x = (random() - 0.5) * 10;
      const y = (random() - 0.5) * 12;
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - 0.5) * 12, y + (random() - 0.5) * 12);
    }
    ctx.stroke();
    if (random() < 0.5) {
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // A seven-pointed star, drawn in one line, and a ring at its heart.
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let k = 0; k <= 7; k++) {
    const a = ((k * 3) / 7) * Math.PI * 2 - Math.PI / 2;
    ctx[k ? "lineTo" : "moveTo"](Math.cos(a) * 78, Math.sin(a) * 78);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.stroke();
  runeMap = new THREE.CanvasTexture(canvas);
  runeMap.colorSpace = THREE.SRGBColorSpace;
  return runeMap;
}

let ringMap: THREE.CanvasTexture | null = null;
/** A soft ring, bright at its edge, fading in toward the middle. */
function ringTexture(): THREE.Texture | null {
  if (ringMap || typeof document === "undefined") return ringMap;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.6, "rgba(255,255,255,0.12)");
  g.addColorStop(0.88, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ringMap = new THREE.CanvasTexture(canvas);
  return ringMap;
}

interface RingSlot {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  start: number;
  /** How long it grows and fades (a spell's ring), or 0. */
  seconds: number;
  /** How long a rune holds before its star falls. */
  hold: number;
  radius: number;
  rune: boolean;
}

/** Flat rings of light on the ground: a spell's burst, a falling star's mark. */
class Rings {
  readonly group = new THREE.Group();
  private slots: RingSlot[] = [];

  constructor() {
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    // Six runes (a falling star's, and one under each of a pack's rising
    // undead, two necromancers at once) and six plain rings.
    for (let i = 0; i < 12; i++) {
      const rune = i < 6;
      const material = additive("#ffffff", { map: rune ? runeTexture() : ringTexture(), opacity: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      mesh.renderOrder = 3;
      mesh.userData.navIgnore = true;
      mesh.raycast = () => {};
      this.group.add(mesh);
      this.slots.push({ mesh, material, start: 0, seconds: 0, hold: 0, radius: 1, rune });
    }
  }

  private take(rune: boolean) {
    const free = this.slots.filter((s) => s.rune === rune);
    return free.find((s) => !s.mesh.visible) ?? free.reduce((a, b) => (a.start < b.start ? a : b));
  }

  ring(at: THREE.Vector3, color: string, o: { radius: number; seconds: number }, time: number) {
    const s = this.take(false);
    Object.assign(s, { start: time, seconds: o.seconds, hold: 0, radius: o.radius });
    s.material.color.set(color);
    s.mesh.position.copy(at).setY(at.y + 0.05);
    s.mesh.visible = true;
  }

  rune(at: THREE.Vector3, color: string, o: { radius: number }, time: number, hold: number) {
    const s = this.take(true);
    Object.assign(s, { start: time, seconds: 0, hold, radius: o.radius });
    s.material.color.set(color);
    s.mesh.position.copy(at).setY(at.y + 0.04);
    s.mesh.visible = true;
  }

  update(time: number) {
    for (const s of this.slots) {
      if (!s.mesh.visible) continue;
      const t = time - s.start;
      if (s.rune) {
        // Drawn out from the middle, turning, brightening as the star
        // comes; a flash as it lands, then it fades away.
        const after = t - s.hold;
        if (after > 0.7) {
          s.mesh.visible = false;
          continue;
        }
        const grow = Math.min(1, t / 0.35);
        s.mesh.scale.setScalar(s.radius * (1 - Math.pow(1 - grow, 3)) * (after > 0 ? 1 + after * 0.25 : 1));
        s.mesh.rotation.y = t * 0.9;
        s.material.opacity = after > 0 ? 1.4 * (1 - after / 0.7) : 0.35 + 0.55 * Math.min(1, t / Math.max(0.1, s.hold)) + 0.1 * Math.sin(t * 18);
      } else {
        const k = t / s.seconds;
        if (k >= 1) {
          s.mesh.visible = false;
          continue;
        }
        s.mesh.scale.setScalar(s.radius * (0.25 + 0.75 * (1 - Math.pow(1 - k, 2))));
        s.material.opacity = 1.2 * (1 - k);
      }
    }
  }

  dispose() {
    for (const s of this.slots) s.material.dispose();
    this.slots[0]?.mesh.geometry.dispose();
  }
}

// --- a mage's falling star ------------------------------------------------------------------

/** How high over its mark a falling star's sigil opens, and how far off to one side. */
const SKY = { height: 17, off: new THREE.Vector3(-4, 0, -2.5) };
/** How long the star takes to fall from the sigil, seconds. */
const FALL_SECONDS = 0.42;
const DUST = new THREE.Color("#b9ab92");

/**
 * The star's tail: an open cone, its wide end at the star, fading to
 * nothing along its length (vertex colours, drawn additively: black adds
 * nothing). Along +y from the star, so it's turned to point back up its path.
 */
function buildTail() {
  const g = new THREE.CylinderGeometry(0.02, 0.42, 5, 14, 6, true).translate(0, 2.5, 0);
  const position = g.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const k = Math.pow(1 - position.getY(i) / 5, 1.6);
    colors.set([k, k, k], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/** A thin column of light, its foot bright, fading upward: the caster's call to the sky. */
function buildBeam() {
  const g = new THREE.CylinderGeometry(0.06, 0.16, 1, 10, 4, true).translate(0, 0.5, 0);
  const position = g.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const k = 1 - 0.85 * position.getY(i);
    colors.set([k, k, k], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

interface Star {
  group: THREE.Group;
  core: THREE.Mesh;
  glow: THREE.Mesh;
  halo: THREE.Mesh;
  tail: THREE.Mesh;
  sigil: THREE.Mesh;
  beam: THREE.Mesh;
  closing: THREE.Mesh;
  element: Element;
  at: THREE.Vector3;
  sky: THREE.Vector3;
  from: THREE.Vector3 | null;
  start: number;
  delay: number;
  shed: number;
  landed: boolean;
  onLanded: (at: THREE.Vector3) => void;
  live: boolean;
}

/**
 * A mage's falling star, start to finish, run from the frame loop: a beam
 * from the caster up into the sky, a sigil opening high over the mark, the
 * rune on the ground with a ring closing in on its middle as the moment
 * comes; then the star itself, a white-hot core in its element's glow with
 * a long fading tail, shedding its element as it falls (Electro crackling,
 * Fusion's embers, Glacio's snow, Havoc dark at its heart), and on landing
 * a shockwave and a ring of dust thrown out.
 */
class Stars {
  readonly group = new THREE.Group();
  private stars: Star[] = [];
  private tailGeometry = buildTail();
  private beamGeometry = buildBeam();
  private plane = new THREE.PlaneGeometry(2, 2);
  private sphere = new THREE.SphereGeometry(1, 16, 10);
  private dir = new THREE.Vector3();
  private q = new THREE.Quaternion();

  constructor(
    private sparks: Sparks,
    private rings: Rings,
    private scratch: THREE.Color
  ) {
    for (let i = 0; i < 2; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
        const m = new THREE.Mesh(geometry, material);
        m.userData.navIgnore = true;
        m.raycast = () => {};
        m.frustumCulled = false;
        group.add(m);
        return m;
      };
      const core = mesh(this.sphere, additive("#ffffff"));
      const glow = mesh(this.sphere, additive("#ffffff", { opacity: 0.45 }));
      const halo = mesh(this.plane, glowing(haloTexture(), { opacity: 0.8 }));
      const tail = mesh(this.tailGeometry, additive("#ffffff", { vertexColors: true, side: THREE.DoubleSide }));
      const sigil = mesh(this.plane.clone().rotateX(Math.PI / 2), glowing(runeTexture(), { opacity: 0 }));
      const beam = mesh(this.beamGeometry, additive("#ffffff", { vertexColors: true, opacity: 0 }));
      const closing = mesh(this.plane.clone().rotateX(-Math.PI / 2), glowing(ringTexture(), { opacity: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      this.group.add(group);
      this.stars.push({ group, core, glow, halo, tail, sigil, beam, closing, element: "spectro", at: new THREE.Vector3(), sky: new THREE.Vector3(), from: null, start: 0, delay: 1, shed: 0, landed: false, onLanded: () => {}, live: false });
    }
  }

  fall(element: Element, at: THREE.Vector3, from: THREE.Vector3 | null, time: number, delay: number, onLanded: (at: THREE.Vector3) => void) {
    const s = this.stars.find((x) => !x.live) ?? this.stars.reduce((a, b) => (a.start < b.start ? a : b));
    Object.assign(s, { element, start: time, delay, shed: time, landed: false, onLanded, live: true });
    s.at.copy(at);
    s.sky.copy(at).add(SKY.off).setY(at.y + SKY.height);
    s.from = from ? from.clone() : null;
    const color = ELEMENT_COLORS[element];
    // Havoc burns dark at its heart; the rest white-hot.
    (s.core.material as THREE.MeshBasicMaterial).color.set(element === "havoc" ? "#5a1440" : element === "glacio" ? "#eafcff" : "#ffffff");
    for (const m of [s.glow, s.halo, s.tail, s.sigil, s.beam, s.closing]) (m.material as THREE.MeshBasicMaterial).color.set(color);
    s.group.visible = true;
  }

  update(time: number, camera: THREE.Camera) {
    for (const s of this.stars) {
      if (!s.live) continue;
      const t = time - s.start;
      const fallFrom = s.delay - FALL_SECONDS;
      const color = ELEMENT_COLORS[s.element];
      // The beam: up from the caster at once, fading as the sigil takes over.
      const beamLife = 0.7;
      const beam = s.beam.material as THREE.MeshBasicMaterial;
      if (s.from && t < beamLife) {
        s.beam.visible = true;
        s.beam.position.copy(s.from);
        s.beam.scale.set(1 + t * 2, (SKY.height + 4) * Math.min(1, t / 0.12), 1 + t * 2);
        beam.opacity = 0.9 * (1 - t / beamLife);
      } else s.beam.visible = false;
      // The sigil in the sky: opening, turning, brightest as the star breaks through.
      const sigil = s.sigil.material as THREE.MeshBasicMaterial;
      const open = Math.min(1, t / 0.4);
      const gone = Math.max(0, (t - s.delay) / 0.4);
      s.sigil.visible = gone < 1;
      s.sigil.position.copy(s.sky);
      s.sigil.scale.setScalar(2.6 * (1 - Math.pow(1 - open, 3)) * (1 + gone * 0.5));
      s.sigil.rotation.y = -t * 1.3;
      sigil.opacity = (0.4 + 0.6 * Math.min(1, t / Math.max(0.1, fallFrom))) * (1 - gone);
      // The ring closing on the mark: the time left, read off the ground.
      const closing = s.closing.material as THREE.MeshBasicMaterial;
      const left = Math.max(0, 1 - t / s.delay);
      s.closing.visible = t < s.delay;
      s.closing.position.copy(s.at).setY(s.at.y + 0.06);
      s.closing.scale.setScalar(0.3 + 4.0 * left);
      closing.opacity = 0.35 + 0.65 * (1 - left);
      // The star, from the sigil to the mark.
      const k = (t - fallFrom) / FALL_SECONDS;
      const falling = k >= 0 && k < 1;
      for (const m of [s.core, s.glow, s.halo, s.tail]) m.visible = falling;
      if (falling) {
        const at = this.dir.lerpVectors(s.sky, s.at, k * k * (0.4 + 0.6 * k) + 0.0001);
        const pos = at.clone();
        s.core.position.copy(pos);
        s.core.scale.setScalar(0.28);
        s.glow.position.copy(pos);
        s.glow.scale.setScalar(0.62 + 0.08 * Math.sin(time * 40));
        s.halo.position.copy(pos);
        s.halo.scale.setScalar(1.6);
        s.halo.quaternion.copy(camera.quaternion);
        // The tail points back up the path, longer as it speeds.
        s.tail.position.copy(pos);
        this.q.setFromUnitVectors(UP, this.dir.subVectors(s.sky, s.at).normalize());
        s.tail.quaternion.copy(this.q);
        s.tail.scale.set(1, 0.6 + 0.9 * k, 1);
        // Its element shed along the way.
        if (time - s.shed > 0.025) {
          s.shed = time;
          this.shed(s.element, pos, color);
        }
      }
      if (k >= 1 && !s.landed) {
        s.landed = true;
        this.land(s.element, s.at, color, time);
        s.onLanded(s.at.clone());
      }
      if (t > s.delay + 0.6) {
        s.live = false;
        s.group.visible = false;
      }
    }
  }

  /** What the star sheds as it falls, by its element. */
  private shed(element: Element, at: THREE.Vector3, color: string) {
    const p = MOTES[element];
    const tint = this.scratch.set(p.color ?? color);
    switch (element) {
      case "electro":
        // Crackling: quick white-violet sparks thrown wide, gone at once.
        this.sparks.burst(at, this.scratch.set("#f2ecff"), 4, 6, { up: 0, gravity: 0, life: 0.12 });
        this.sparks.burst(at, tint.set(p.color ?? color), 2, 3, { up: 0, gravity: 2, life: 0.25 });
        break;
      case "fusion":
        this.sparks.burst(at, tint, 4, 1.2, { up: 1.5, gravity: -1.2, life: 0.8 });
        break;
      case "glacio":
        this.sparks.burst(at, tint, 3, 0.6, { up: 0.2, gravity: 0.6, life: 1.4 });
        break;
      case "havoc":
        this.sparks.burst(at, tint, 3, 1.4, { up: 0, gravity: 3, life: 0.5 });
        break;
      case "aero":
      case "uzu":
        // Spiralling off: thrown sideways and lifted.
        this.sparks.burst(at, tint, 3, 2.6, { up: 1.2, gravity: 0.8, life: 0.5 });
        break;
      default:
        this.sparks.burst(at, tint, 3, 0.8, { up: 0.6, gravity: -0.4, life: 0.8 });
    }
  }

  /** The landing: a shockwave out over the rune, a white ring inside it, dust thrown up. */
  private land(element: Element, at: THREE.Vector3, color: string, time: number) {
    this.rings.ring(at, color, { radius: 5.2, seconds: 0.6 }, time);
    this.rings.ring(at, "#ffffff", { radius: 2.4, seconds: 0.3 }, time);
    this.sparks.burst(at.clone().setY(at.y + 0.15), this.scratch.copy(DUST), 40, 4.5, { up: 1.6, gravity: 4, life: 0.8 });
    if (element === "electro") this.sparks.burst(at.clone().setY(at.y + 0.3), this.scratch.set("#f2ecff"), 30, 9, { up: 0.5, gravity: 1, life: 0.2 });
  }

  dispose() {
    for (const s of this.stars) for (const m of [s.core, s.glow, s.halo, s.tail, s.sigil, s.beam, s.closing]) (m.material as THREE.Material).dispose();
    this.tailGeometry.dispose();
    this.beamGeometry.dispose();
    this.plane.dispose();
    this.sphere.dispose();
    for (const s of this.stars) {
      s.sigil.geometry.dispose();
      s.closing.geometry.dispose();
    }
  }
}

// --- the whole set ------------------------------------------------------------------------

/**
 * What flies off each element's burst: Spectro's golden motes floating up,
 * Havoc's dark-rose sparks falling, Aero's specks thrown up on the wind,
 * Electro's quick crackle, Fusion's embers rising, Glacio's snowflakes
 * drifting slowly down.
 */
const MOTES: Record<Element, { count: number; speed: number; up: number; gravity: number; life: number; height: number; color?: string }> = {
  spectro: { count: 40, speed: 2, up: 1.2, gravity: -0.6, life: 1.1, height: 1 },
  havoc: { count: 30, speed: 3, up: 0.5, gravity: 5, life: 0.7, height: 0.5, color: "#ff4f9a" },
  aero: { count: 44, speed: 3.5, up: 4.5, gravity: 2.5, life: 1, height: 0.3 },
  electro: { count: 46, speed: 6.5, up: 0, gravity: 5, life: 0.35, height: 0.8, color: "#d4c2ff" },
  fusion: { count: 46, speed: 2.4, up: 3, gravity: -1.5, life: 1, height: 0.4, color: "#ffb35c" },
  glacio: { count: 56, speed: 1.4, up: 2.2, gravity: 0.9, life: 2, height: 0.5, color: "#f4fdff" },
  uzu: { count: 44, speed: 5.5, up: 0.6, gravity: 1, life: 0.6, height: 1, color: "#bfe6ff" },
  nen: { count: 30, speed: 0.7, up: 1.4, gravity: -0.4, life: 2.2, height: 0.4, color: "#f3dcff" },
};

/** Everything above in one group, added to the scene once. */
export class FantasyEffects {
  readonly group = new THREE.Group();
  private sparks = new Sparks();
  private bursts = [new Burst(), new Burst(), new Burst(), new Burst()];
  private arrows = new Arrows();
  private rings = new Rings();
  private scratch = new THREE.Color();
  private stars = new Stars(this.sparks, this.rings, new THREE.Color());
  private trailing = new THREE.Vector3();

  constructor() {
    this.group.name = "seiza-fantasy-effects";
    this.group.add(this.sparks.points, this.arrows.group, this.rings.group, this.stars.group, ...this.bursts.map((b) => b.group));
  }

  sparksAt(at: THREE.Vector3, color: string, count = 14, speed = 3) {
    this.sparks.burst(at, this.scratch.set(color), count, speed);
  }

  /** The bursts' lights: where each is, how bright, and in what colour. */
  get lights(): { at: THREE.Vector3; level: number; color: THREE.Color }[] {
    return this.bursts.map((b) => ({ at: b.group.position, level: b.group.visible ? b.light : 0, color: b.color }));
  }

  /** A special winding up at its wielder's feet. */
  gather(element: Element, at: THREE.Vector3, time: number) {
    (this.bursts.find((b) => !b.busy) ?? this.bursts[0]).fire(element, at, time, true);
    const lift = at.clone().setY(at.y + 1);
    const p = MOTES[element];
    this.sparks.burst(lift, this.scratch.set(p.color ?? ELEMENT_COLORS[element]), 16, p.speed * 0.4, { up: 1.2, gravity: p.gravity * 0.3 - 0.4, life: 0.5 });
  }

  special(element: Element, at: THREE.Vector3, time: number) {
    (this.bursts.find((b) => !b.busy) ?? this.bursts[0]).fire(element, at, time);
    const p = MOTES[element];
    const color = this.scratch.set(p.color ?? ELEMENT_COLORS[element]);
    this.sparks.burst(at.clone().setY(at.y + p.height), color, p.count, p.speed, p);
  }

  arrow(from: THREE.Vector3, to: THREE.Vector3, element: Element | null, time: number, onLanded: (at: THREE.Vector3) => void = () => {}, meets: ArrowTest | null = null) {
    this.arrows.fire(from, to, element, time, onLanded, meets);
  }

  /** A rod's magic bolt, slower than an arrow, straight at its mark. */
  bolt(from: THREE.Vector3, to: THREE.Vector3, element: Element, time: number, onLanded: (at: THREE.Vector3) => void = () => {}, meets: ArrowTest | null = null) {
    this.arrows.fireBolt(from, to, element, time, onLanded, meets);
  }

  /** A mage's spell: an orb quicker than a rod's bolt, trailing sparkles,
   *  that bursts in a ring of light where it lands. */
  spell(from: THREE.Vector3, to: THREE.Vector3, element: Element, time: number, onLanded: (at: THREE.Vector3) => void = () => {}, meets: ArrowTest | null = null) {
    const color = ELEMENT_COLORS[element];
    let last = time;
    const sparkle = this.trailing;
    this.arrows.fireBolt(
      from,
      to,
      element,
      time,
      (at) => {
        this.rings.ring(at, color, SPELL_RING, time);
        this.sparks.burst(at, this.scratch.set(color), 26, 3.2, { up: 1.2, gravity: 2, life: 0.55 });
        this.sparks.burst(at, this.scratch.set("#ffffff"), 10, 1.6, { up: 0.6, gravity: 0.5, life: 0.35 });
        onLanded(at);
      },
      (a, b) => {
        // A few sparkles shed along the way, a dozen a second.
        const now = performance.now() / 1000;
        if (now - last > 0.08) {
          last = now;
          sparkle.copy(b);
          this.sparks.burst(sparkle, this.scratch.set(color), 2, 0.4, { up: 0.2, gravity: -0.3, life: 0.45 });
        }
        return meets ? meets(a, b) : null;
      },
      SPELL_SPEED
    );
  }

  /** One of a necromancer's undead rising: a small rune in the element's
   *  colour where it climbs out, and the element breaking out of the ground. */
  raise(element: Element, at: THREE.Vector3, time: number, rise: number) {
    const color = ELEMENT_COLORS[element];
    this.rings.rune(at, color, { radius: 0.85 }, time, rise);
    const p = MOTES[element];
    this.sparks.burst(at.clone().setY(at.y + 0.15), this.scratch.set(p.color ?? color), Math.round(p.count * 0.5), p.speed * 0.6, { up: p.up * 0.7 + 0.6, gravity: p.gravity, life: p.life * 0.8 });
  }

  /** A wisp of the element coming off one of the undead as it walks. */
  wisp(element: Element, at: THREE.Vector3) {
    const p = MOTES[element];
    this.sparks.burst(at, this.scratch.set(p.color ?? ELEMENT_COLORS[element]), 2, 0.35, { up: 0.5, gravity: Math.min(p.gravity, 0) - 0.3, life: 0.9 });
  }

  /** Where a rod's bolt lands: a small ring of its element, and its motes. */
  boltLanded(element: Element, at: THREE.Vector3, time: number) {
    const color = ELEMENT_COLORS[element];
    this.rings.ring(at, color, { radius: 0.9, seconds: 0.35 }, time);
    const p = MOTES[element];
    this.sparks.burst(at, this.scratch.set(p.color ?? color), 14, p.speed * 0.5, { up: p.up * 0.5 + 0.4, gravity: p.gravity, life: p.life * 0.6 });
  }

  /** A mage's falling star: a rune circle on the ground where it will
   *  fall, turning and brightening for `delay` seconds, a ring closing on
   *  it; a beam up from the caster (at `from`, if known) and a sigil opening
   *  in the sky; then the star streaks down out of it (Stars). `onLanded`
   *  at the moment it hits. */
  starfall(element: Element, at: THREE.Vector3, time: number, delay: number, onLanded: (at: THREE.Vector3) => void = () => {}, from: THREE.Vector3 | null = null) {
    this.rings.rune(at, ELEMENT_COLORS[element], STARFALL_RUNE, time, delay);
    this.stars.fall(element, at, from, time, delay, onLanded);
  }

  update(time: number, dt: number, camera: THREE.Camera) {
    this.rings.update(time);
    this.stars.update(time, camera);
    this.sparks.update(dt);
    for (const burst of this.bursts) burst.update(time, camera);
    this.arrows.update(time);
  }

  dispose() {
    this.sparks.dispose();
    for (const burst of this.bursts) burst.dispose();
    this.arrows.dispose();
    this.rings.dispose();
    this.stars.dispose();
  }
}
