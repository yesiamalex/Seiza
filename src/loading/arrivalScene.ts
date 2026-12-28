import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { VRMLoaderPlugin, VRMUtils, type VRM } from "@pixiv/three-vrm";
import { createVRMAnimationClip, type VRMAnimation } from "@pixiv/three-vrm-animation";
import { loadVrmAnimation } from "../avatar/vrmAnimation";
import { BUILTIN_GESTURES, LOCOMOTION_CLIPS } from "../avatar/builtinMotions.generated";
import { decodeAvatarSpec, isDesignerAvatarUrl } from "../avatar/designer/avatarSpec";
import { joinPrimitives } from "../avatar/joinPrimitives";
import { buildDesignerVrm } from "../avatar/designer/buildDesignerVrm";

/**
 * The arrival's train (see Arrival.tsx): the carriage, the night going by,
 * the constellation, the station, and your avatar, drawn on a canvas of its
 * own. Nothing here touches the page, so it runs in a worker
 * (arrival.worker.ts) on a canvas handed over to it, where the world
 * loading on the page's thread can't hold it up; or, where a browser can't
 * do that, on the page itself. What needs the page (sounds, the voice, the
 * words under it) it asks for through `emit`.
 */

/** What the train asks of the page. */
export type ArrivalEvent =
  | { k: "breath"; v: "in" | "out" }
  | { k: "sound"; v: "clack" | "sparkle" | "strap"; level?: number }
  | { k: "announce" }
  | { k: "doors" }
  | { k: "tapped" }
  | { k: "finish" }
  | { k: "lost" }
  /** Your avatar's in the seat (for development's timing of it). */
  | { k: "self" }
  /** In development: frames drawn in the last second, and the longest gap between two (ms). */
  | { k: "stats"; frames: number; longest: number };

export interface ArrivalOptions {
  worldId: string;
  color: string;
  /** The world's name in each language, for its station's sign. */
  ja: string;
  en: string;
  avatarUrl: string | null;
  /** Reduced motion: no rocking, no walking. */
  still: boolean;
  width: number;
  height: number;
  pixelRatio: number;
}

/** What the page can tell the train. */
export interface ArrivalControl {
  setReady(ready: boolean): void;
  /** Straight to the doors (once ready). */
  skip(): void;
  /** A tap at (x, y), each -1 to 1 across the view, y up. */
  tap(x: number, y: number): void;
  resize(width: number, height: number, pixelRatio: number): void;
  /** In development: a moment after arriving to hold the scene at. */
  pin(after: number | undefined): void;
  /** Your avatar's bytes, downloaded by the page (once, for the world's
   *  avatar too: avatar/vrmBytes.ts); null if that failed. */
  avatarBytes(bytes: ArrayBuffer | null): void;
  stop(): void;
}

/** One breath: in, then a longer out. */
const BREATH_IN = 4;
const BREATH_OUT = 5;
/** At least one breath in, so a quick load still reads as arriving. */
const MIN_SECONDS = 2.2;
/** After ready: slowing into the station; the doors; getting up; the turn; the walk out. */
const BRAKE = 2.8;
const DOORS_AT = 2.8;
const RISE_AT = 3.3;
const STAND_SECONDS = 1.1;
const TURN_SECONDS = 0.5;
const WALK_SECONDS = 1.5;
const STEP_OUT_SECONDS = 1.1;
/** A moment in (the train's first frames drawn), the avatar is built. Its
 *  file and its two motions are fetched from the very start (Prefetch), so
 *  by then they're usually here: it was 0.7 s, then the file, then the
 *  motions, one after another, and you sat down well into the ride. */
const AVATAR_AFTER_MS = 150;
const SIT_URL = BUILTIN_GESTURES.find((g) => g.name === "sit")?.url ?? null;
/** The carriage: its window wall, where you kneel, the door you leave by. */
const WALL_Z = -1.15;
const KNEEL: [number, number] = [-0.5, -0.35];
/** Where you sit on the long seat (its cushion's top is 0.5 m up), and the
 *  aisle you stand up into. */
const SEAT = { y: 0.05, z: -0.8 };
const DOOR_X = 2.4;
/** A small seeded random, so a world's constellation is always the same. */
function seeded(id: string) {
  let s = 2166136261;
  for (const ch of id) s = Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** The world's constellation, made from its id: seven stars in a line with one branch,
 *  placed in the patch of sky the carriage's big window looks onto. */
export function constellation(id: string): { stars: THREE.Vector3[]; lines: [number, number][] } {
  const rand = seeded(id);
  const stars: THREE.Vector3[] = [];
  for (let i = 0; i < 7; i++) stars.push(new THREE.Vector3(-21 + (i / 6) * 24 + (rand() - 0.5) * 3, 4.5 + rand() * 6, -70));
  const lines: [number, number][] = [];
  for (let i = 0; i < 6; i++) lines.push([i, i + 1]);
  lines.push([2, 4 + Math.floor(rand() * 2)]);
  return { stars, lines };
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  // In the worker there's no document: an offscreen canvas paints the same.
  const c = typeof document === "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
  draw(c.getContext("2d") as CanvasRenderingContext2D);
  const t = new THREE.CanvasTexture(c as HTMLCanvasElement);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowTexture() {
  return canvasTexture(64, 64, (ctx) => {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.25, "rgba(255,255,255,0.55)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  });
}

const FONT = "system-ui, -apple-system, 'Segoe UI', 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";

/** The station's name board (ekimeihyō): its name in Japanese, large, the
 *  English under, the line's colour along the foot, the line named. */
function stationSign(nameJa: string, nameEn: string, color: string) {
  return canvasTexture(1024, 336, (ctx) => {
    ctx.fillStyle = "#f7f7f2";
    ctx.fillRect(0, 0, 1024, 336);
    ctx.fillStyle = color;
    ctx.fillRect(0, 236, 1024, 44);
    ctx.fillStyle = "#1d2433";
    ctx.textAlign = "center";
    ctx.font = `800 120px ${FONT}`;
    ctx.fillText(nameJa, 512, 140, 960);
    ctx.font = `600 46px ${FONT}`;
    ctx.fillText(nameEn, 512, 210, 960);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText("星環線  SEIKANSEN  ·  EcoSeiztem", 512, 267);
    ctx.fillStyle = "#1d2433";
    ctx.font = `500 26px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText("◀ 星座 Seiza", 28, 318);
    ctx.textAlign = "right";
    ctx.fillText("EcoSeiztem ▶", 996, 318);
  });
}

/** An ad hung over the aisle, as on every Japanese train: the line itself. */
function lineAd(color: string) {
  return canvasTexture(512, 320, (ctx) => {
    ctx.fillStyle = "#0e1430";
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 512, 14);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.font = `800 54px ${FONT}`;
    ctx.fillText("星環線", 256, 92);
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText("SEIKANSEN", 256, 136);
    ctx.font = `500 24px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillText("Every world of the EcoSeiztem, one line", 256, 180);
    // The line map: stations as dots along a line.
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(60, 250);
    ctx.lineTo(452, 250);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i === 3 ? color : "#fff";
      ctx.beginPath();
      ctx.arc(60 + i * 65.3, 250, i === 3 ? 13 : 9, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

const smooth = (x: number) => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};

interface Self {
  vrm: VRM;
  mixer: THREE.AnimationMixer;
  seiza: THREE.AnimationAction | null;
  walk: THREE.AnimationAction | null;
  rising: boolean;
  walking: boolean;
}

/** Your avatar, for the arrival: built from its spec, or decoded from the
 *  file the join screen already fetched; and its sitting (held in `seiza`,
 *  played back to stand) and walk. */
/** What the avatar needs from the network, asked for at once, together. */
interface Prefetch {
  bytes: Promise<ArrayBuffer> | null;
  motions: Promise<[VRMAnimation | null, VRMAnimation | null]>;
}
function prefetchSelf(url: string, fromPage: Promise<ArrayBuffer | null>): Prefetch {
  return {
    bytes: isDesignerAvatarUrl(url) ? null : fromPage.then((b) => b ?? Promise.reject(new Error("no avatar"))),
    motions: Promise.all([SIT_URL ? loadVrmAnimation(SIT_URL).catch(() => null) : null, loadVrmAnimation(LOCOMOTION_CLIPS.walk).catch(() => null)]),
  };
}

/** Your avatar for the train, built before you board: from the join
 *  screen (prepareSelf), so the train has you seated from its first frame.
 *  A newer choice replaces an older one, which is let go. */
let prepared: { url: string; self: Promise<Self | null> } | null = null;
export function prepareSelf(url: string, bytes: ArrayBuffer | null) {
  if (prepared?.url === url) return;
  dropPrepared();
  prepared = { url, self: loadSelf(url, prefetchSelf(url, Promise.resolve(bytes))).catch(() => null) };
}
function dropPrepared() {
  prepared?.self.then((s) => s && VRMUtils.deepDispose(s.vrm.scene));
  prepared = null;
}
function takePrepared(url: string): Promise<Self | null> | null {
  if (prepared?.url !== url) return null;
  const self = prepared.self;
  prepared = null;
  return self;
}

/**
 * An Image, on the train's thread, where there is none: enough of one for
 * three's model loader, which makes one to ask whether WebP (and AVIF) can be
 * decoded before it loads such a texture (EXT_texture_webp). Without it,
 * every avatar whose textures are WebP, which is every VRM Seiza's upload
 * optimizer has shrunk (optimizeVrm.ts), threw there and never sat down on
 * the train. Decoded by createImageBitmap, which a worker has.
 */
function workerImage() {
  const scope = globalThis as unknown as { Image?: unknown };
  if (typeof scope.Image !== "undefined" || typeof createImageBitmap === "undefined") return;
  class WorkerImage {
    onload: (() => void) | null = null;
    onerror: ((error: unknown) => void) | null = null;
    width = 0;
    height = 0;
    private url = "";
    get src() {
      return this.url;
    }
    set src(url: string) {
      this.url = url;
      fetch(url)
        .then((r) => r.blob())
        .then((blob) => createImageBitmap(blob))
        .then(
          (bitmap) => {
            this.width = bitmap.width;
            this.height = bitmap.height;
            bitmap.close();
            this.onload?.();
          },
          (error) => this.onerror?.(error)
        );
    }
  }
  scope.Image = WorkerImage;
}

async function loadSelf(url: string, pre: Prefetch): Promise<Self | null> {
  let vrm: VRM | null = null;
  if (isDesignerAvatarUrl(url)) {
    const spec = decodeAvatarSpec(url);
    if (spec) vrm = buildDesignerVrm(spec);
  } else {
    workerImage();
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    // Its like parts joined, as in the world (joinPrimitives.ts).
    const gltf = pre.bytes ? await loader.parseAsync(joinPrimitives(await pre.bytes).bytes, url.slice(0, url.lastIndexOf("/") + 1)) : await loader.loadAsync(url);
    vrm = (gltf.userData.vrm as VRM | undefined) ?? null;
    if (vrm) {
      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons(gltf.scene);
    }
  }
  if (!vrm) return null;
  vrm.scene.traverse((o) => (o.frustumCulled = false));
  const mixer = new THREE.AnimationMixer(vrm.scene);
  const [seizaAnim, walkAnim] = await pre.motions;
  const seiza = seizaAnim ? mixer.clipAction(createVRMAnimationClip(seizaAnim, vrm)) : null;
  if (seiza) {
    // Down onto the seat, then held there.
    seiza.setLoop(THREE.LoopOnce, 1);
    seiza.clampWhenFinished = true;
    seiza.play();
  }
  const walk = walkAnim ? mixer.clipAction(createVRMAnimationClip(walkAnim, vrm)) : null;
  return { vrm, mixer, seiza, walk, rising: false, walking: false };
}

/** The frame loop: the display's own where there is one (a worker has one in
 *  most browsers), otherwise a timer. */
const nextFrame = (f: () => void): number => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(f) : (setTimeout(f, 16) as unknown as number));
const cancelFrame = (id: number) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : clearTimeout(id));

/** Builds the train on `canvas` and runs it. Throws if there's no WebGL to be had. */
export function startArrival(canvas: HTMLCanvasElement | OffscreenCanvas, options: ArrivalOptions, emit: (event: ArrivalEvent) => void): ArrivalControl {
  const { worldId, color, ja, en, avatarUrl, still } = options;
  const renderer = new THREE.WebGLRenderer({ canvas: canvas as HTMLCanvasElement, antialias: true, powerPreference: "low-power" });
  let lost = false;
  const onLost = () => {
    lost = true;
    emit({ k: "lost" });
  };
  canvas.addEventListener("webglcontextlost", onLost);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // As the world's (App.tsx): reading each shader's log on first use is slow on Windows.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  let ready = false;
  let skip = false;
  let pinned: number | undefined;
  let stopped = false;

  const tint = new THREE.Color(color);
  // To the Moon: the line runs out through space (no hills, no poles, no
  // sound from the rails), the Earth falling behind, the Moon growing ahead.
  const space = worldId === "moon";
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 200);
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x);
    return x;
  };
  const lambert = (c: string) => keep(new THREE.MeshLambertMaterial({ color: c }));
  const basic = (c: string | THREE.Color, extra: THREE.MeshBasicMaterialParameters = {}) => keep(new THREE.MeshBasicMaterial({ color: c, ...extra }));
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, at: [number, number, number], parent: THREE.Object3D = scene) => {
    const mesh = new THREE.Mesh(keep(geometry), material);
    mesh.position.set(...at);
    parent.add(mesh);
    return mesh;
  };
  const box = (size: [number, number, number], at: [number, number, number], material: THREE.Material, parent?: THREE.Object3D) => add(new THREE.BoxGeometry(...size), material, at, parent);

  // --- outside: the sky, the stars, the hills, the poles going by ----------------------------
  const sky = canvasTexture(4, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, space ? "#000000" : "#050817");
    g.addColorStop(0.62, space ? "#02030a" : "#141a3c");
    g.addColorStop(1, space ? "#070a18" : `#${tint.clone().lerp(new THREE.Color("#1d2147"), 0.6).getHexString()}`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
  });
  keep(sky);
  // Wide enough for an ultrawide's last window, looked through at a slant.
  add(new THREE.PlaneGeometry(1000, 120), basic("#ffffff", { map: sky, fog: false }), [0, 40, -90]);
  const starCount = space ? 3200 : 1000;
  const starPos = new Float32Array(starCount * 3);
  // In space they're below you too: there's no ground.
  for (let i = 0; i < starCount; i++) starPos.set([(Math.random() - 0.5) * 320, (space ? -30 : -2) + Math.random() * (space ? 75 : 40), -40 - Math.random() * 40], i * 3);
  const starGeometry = keep(new THREE.BufferGeometry());
  starGeometry.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeometry, keep(new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, color: "#dfe6ff", transparent: true, opacity: 0.85 }))));
  // The hills: a long dark line, repeating every 80 m, two of them side by side.
  const hillShape = new THREE.Shape();
  hillShape.moveTo(-40, -6);
  for (let x = -40; x <= 40; x += 2) hillShape.lineTo(x, 1.5 + 1.6 * Math.sin((x / 80) * Math.PI * 2 * 3) + 0.9 * Math.sin((x / 80) * Math.PI * 2 * 7 + 1));
  hillShape.lineTo(40, -6);
  // Seven of it side by side, one geometry: the slanted view through the end windows too.
  const hillOne = new THREE.ShapeGeometry(hillShape);
  const hillGeometry = keep(mergeGeometries([-240, -160, -80, 0, 80, 160, 240].map((dx) => hillOne.clone().translate(dx, 0, 0))));
  hillOne.dispose();
  const hillMaterial = basic("#0b1024");
  const hills = new THREE.Group();
  add(hillGeometry, hillMaterial, [0, 0, -50], hills);
  if (!space) scene.add(hills);
  // Poles along the line, a dark post and its arm every 9 m: beyond the
  // platform, so the station's name board is never behind one when the train stops.
  const poleMaterial = basic("#151a2c");
  const poles = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Group();
    box([0.16, 7, 0.16], [0, 1.5, 0], poleMaterial, p);
    box([1.4, 0.08, 0.08], [0.2, 4.6, 0], poleMaterial, p);
    p.position.set(-27 + i * 9, 0, WALL_Z - 4.4);
    poles.add(p);
  }
  if (!space) scene.add(poles);

  // Space: the Earth beside you, falling away behind; the Moon ahead, growing.
  const planet = (draw: (ctx: CanvasRenderingContext2D) => void, radius: number) => {
    const map = keep(canvasTexture(512, 256, draw));
    const mesh = new THREE.Mesh(keep(new THREE.SphereGeometry(radius, 40, 24)), keep(new THREE.MeshLambertMaterial({ map })));
    mesh.visible = space;
    scene.add(mesh);
    return mesh;
  };
  const earth = planet((ctx) => {
    ctx.fillStyle = "#1f4f9a";
    ctx.fillRect(0, 0, 512, 256);
    for (const [x, y, r, c] of [
      [90, 80, 46, "#3f7a3a"], [120, 150, 30, "#56803f"], [260, 70, 40, "#8a7a4a"], [270, 150, 34, "#3f7a3a"], [380, 90, 60, "#56803f"], [430, 180, 22, "#8a7a4a"],
    ] as [number, number, number, string][]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.7, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.ellipse((i * 97) % 512, 30 + ((i * 53) % 200), 30, 5, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#eef3f7";
    ctx.fillRect(0, 0, 512, 14);
    ctx.fillRect(0, 242, 512, 14);
  }, 6);
  const moon = planet((ctx) => {
    ctx.fillStyle = "#9a978f";
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 90; i++) {
      const x = (i * 131) % 512;
      const y = (i * 71) % 256;
      const r = 3 + ((i * 17) % 16);
      ctx.fillStyle = i % 5 === 0 ? "rgba(70,68,64,0.55)" : "rgba(110,107,100,0.5)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 14);
  // Sunlight on them both, from behind you and to the side: the Earth half lit, the Moon nearly full.
  const sunlight = new THREE.DirectionalLight("#ffffff", space ? 2.2 : 0);
  sunlight.position.set(-30, 10, 40);
  scene.add(sunlight);

  // The world's constellation, still in the sky: its stars, and the lines between, drawn a breath at a time.
  const { stars: points, lines } = constellation(worldId);
  const glowMap = keep(glowTexture());
  const bright = points.map((p) => {
    const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowMap, color: "#fff6dc", fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    s.position.copy(p);
    s.scale.setScalar(3.2);
    scene.add(s);
    return s;
  });
  const linePos = new Float32Array(lines.length * 6);
  lines.forEach(([a, b], i) => linePos.set([...points[a].toArray(), ...points[b].toArray()], i * 6));
  const lineGeometry = keep(new THREE.BufferGeometry());
  lineGeometry.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
  const lineMaterial = keep(new THREE.LineBasicMaterial({ color: tint.clone().lerp(new THREE.Color("#ffffff"), 0.5), transparent: true, opacity: 0.8 }));
  lineGeometry.setDrawRange(0, 0);
  scene.add(new THREE.LineSegments(lineGeometry, lineMaterial));
  // A shooting star, when you tap the window.
  const shootingMaterial = keep(new THREE.SpriteMaterial({ map: glowMap, color: "#fff6dc", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  const shooting = new THREE.Sprite(shootingMaterial);
  shooting.scale.set(5, 0.6, 1);
  scene.add(shooting);
  let shootingAt = -10;
  const shootingFrom = new THREE.Vector3();

  // --- the station, sliding in when you arrive -------------------------------------------------
  const station = new THREE.Group();
  station.visible = false;
  box([60, 0.3, 3.2], [0, -0.15, WALL_Z - 1.75], lambert("#bdb9b0"), station);
  box([60, 0.02, 0.22], [0, 0.01, WALL_Z - 0.4], basic("#f2c42e"), station);
  box([60, 0.12, 2.6], [0, 3.0, WALL_Z - 2.0], lambert("#3f4652"), station);
  for (let x = -28; x <= 28; x += 7) box([0.14, 3.0, 0.14], [x, 1.5, WALL_Z - 3.0], lambert("#7d7f82"), station);
  for (let x = -24; x <= 24; x += 8) box([1.2, 0.06, 0.18], [x, 2.92, WALL_Z - 1.6], basic("#fff3d6"), station);
  const signMap = keep(stationSign(ja, en, color));
  add(new THREE.PlaneGeometry(2.7, 0.89), basic("#ffffff", { map: signMap }), [KNEEL[0], 1.55, WALL_Z - 2.9], station);
  // Its legs, up to its foot (behind it, never over its name).
  for (const dx of [-1.2, 1.2]) box([0.07, 1.12, 0.07], [KNEEL[0] + dx, 0.56, WALL_Z - 2.96], lambert("#7d7f82"), station);
  if (space) add(new THREE.PlaneGeometry(140, 40).rotateX(-Math.PI / 2), lambert("#8d8a86"), [0, -0.32, WALL_Z - 20], station);
  scene.add(station);

  // --- the carriage --------------------------------------------------------------------------
  scene.add(new THREE.HemisphereLight("#fff4e0", "#3a3040", 1.0));
  const lamp = new THREE.DirectionalLight("#fff1d6", 0.8);
  lamp.position.set(0, 4, 3);
  scene.add(lamp);
  const wallMaterial = lambert("#ece7da");
  const H = 2.4;
  // Longer and deeper than the camera can see past, a wide phone's view
  // included (a landscape phone, an ultrawide): windows, seats and straps
  // run its whole length, so no stretch of it is bare.
  const LONG = 32;
  // The fixed parts are gathered by material and merged at the end: the
  // whole carriage in a handful of draws, however long it is.
  const pieces = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const piece = (size: [number, number, number], at: [number, number, number], material: THREE.Material) => {
    const g = new THREE.BoxGeometry(...size).translate(...at);
    const list = pieces.get(material);
    if (list) list.push(g);
    else pieces.set(material, [g]);
  };
  const metal = lambert("#9da3a8");
  const leather = lambert("#e6d8bd");
  const shell = lambert("#5a3a22");
  const trim = lambert("#8a5c36");
  const base = lambert("#3a3d42");
  const white = basic("#ffffff");
  box([LONG, 0.04, 5.6], [0, -0.02, 1.6], lambert("#8e8374"));
  box([LONG, 0.06, 5.6], [0, H, 1.6], basic("#e9e5da"));
  for (const end of [-1, 1]) piece([0.08, H, 5.6], [end * LONG / 2, H / 2, 1.6], wallMaterial);
  for (let lx = -12; lx <= 12; lx += 4) piece([0.16, 0.03, 2.2], [lx, H - 0.05, 0.5], white);
  // The aisle's carpet, a gold thread down each edge.
  piece([LONG, 0.006, 1.0], [0, 0.003, 0.3], lambert("#7d6656"));
  for (const side of [-1, 1]) piece([LONG, 0.007, 0.018], [0, 0.0035, 0.3 + side * 0.5], lambert("#b8975c"));
  // The window wall: big windows, the door, the panels between. Yours is
  // the wide one; the rest repeat a window's pitch either way.
  const pane = (x0: number) => ({ x0, x1: x0 + 2, y0: 0.95, y1: 1.95 });
  const openings: { x0: number; x1: number; y0: number; y1: number; door?: boolean }[] = [
    ...[-13.15, -10.3, -7.45, -4.6].map(pane),
    { x0: -1.75, x1: 0.75, y0: 0.95, y1: 1.95 },
    { x0: DOOR_X - 0.6, x1: DOOR_X + 0.6, y0: 0, y1: 2.05, door: true },
    ...[3.8, 6.65, 9.5, 12.35].map(pane),
  ];
  let x = -LONG / 2;
  for (const o of openings) {
    if (o.x0 > x) piece([o.x0 - x, H, 0.08], [(x + o.x0) / 2, H / 2, WALL_Z], wallMaterial);
    if (o.y0 > 0) piece([o.x1 - o.x0, o.y0, 0.08], [(o.x0 + o.x1) / 2, o.y0 / 2, WALL_Z], wallMaterial);
    piece([o.x1 - o.x0, H - o.y1, 0.08], [(o.x0 + o.x1) / 2, (H + o.y1) / 2, WALL_Z], wallMaterial);
    if (!o.door) for (const y of [o.y0, o.y1]) piece([o.x1 - o.x0, 0.04, 0.12], [(o.x0 + o.x1) / 2, y, WALL_Z], metal);
    x = o.x1;
  }
  piece([LONG / 2 - x, H, 0.08], [(x + LONG / 2) / 2, H / 2, WALL_Z], wallMaterial);
  // Some blinds half down (never over your window, where the constellation is).
  const blind = lambert("#f1ead8");
  for (const [x0, drop] of [[-10.3, 0.3], [-7.45, 0.5], [6.65, 0.42], [12.35, 0.28]] as const) {
    piece([2, drop, 0.02], [x0 + 1, 1.95 - drop / 2, WALL_Z + 0.06], blind);
    piece([2.02, 0.03, 0.04], [x0 + 1, 1.95 - drop, WALL_Z + 0.07], metal);
  }
  // Below the windows, a warmer panel under a wooden rail; above them, the
  // luggage rack on its brackets. Both stop either side of the door.
  for (const [a, b] of [[-LONG / 2, DOOR_X - 0.62], [DOOR_X + 0.62, LONG / 2]]) {
    piece([b - a, 0.86, 0.01], [(a + b) / 2, 0.45, WALL_Z + 0.045], lambert("#ddd3c0"));
    piece([b - a, 0.05, 0.04], [(a + b) / 2, 0.9, WALL_Z + 0.06], trim);
    piece([b - a, 0.025, 0.34], [(a + b) / 2, 2.14, WALL_Z + 0.21], metal);
    piece([b - a, 0.04, 0.02], [(a + b) / 2, 2.17, WALL_Z + 0.38], metal);
    for (let bx = a + 0.6; bx < b - 0.3; bx += 1.9) piece([0.03, 0.16, 0.32], [bx, 2.07, WALL_Z + 0.2], metal);
  }
  // The door's leaves, sliding apart on arrival into pockets inside the
  // wall, as a real train's do: thinner than the wall and in its middle,
  // so open they're hidden in it (out in front, they slid over the panel
  // under the windows, face to face with it, and flickered).
  const leafMaterial = lambert("#c9ccd0");
  // Each leaf a frame round its window, and glass in it: the night and
  // the platform show through, as through the windows.
  const doorGlass = basic("#bcd3ea", { transparent: true, opacity: 0.12, depthWrite: false });
  const leaves = [-1, 1].map((s) => {
    const leaf = new THREE.Group();
    leaf.position.set(DOOR_X + s * 0.3, 1.025, WALL_Z);
    scene.add(leaf);
    box([0.6, 1.025, 0.03], [0, -0.5125, 0], leafMaterial, leaf);
    box([0.6, 0.325, 0.03], [0, 0.8625, 0], leafMaterial, leaf);
    for (const side of [-1, 1]) box([0.12, 0.7, 0.03], [side * 0.24, 0.35, 0], leafMaterial, leaf);
    add(new THREE.PlaneGeometry(0.36, 0.7), doorGlass, [0, 0.35, 0], leaf);
    return leaf;
  });
  // Seats like a Gran Class car's: a row of big single wing-backs down
  // the window side, cream leather, a walnut shell behind each, wooden
  // armrests, a footrest, a white cover on the headrest, every one facing
  // forward (the way the train goes, toward the door), a seat's pitch
  // apart, the carriage's length. Yours is the one by the middle window:
  // from the aisle you see yourself side on, as you'd see anyone sitting
  // there. The cushion is 0.5 m up.
  const cloth = lambert("#f7f4ec");
  const cz = SEAT.z;
  const seatXs: number[] = [];
  for (let sx = KNEEL[0]; sx > -LONG / 2 + 0.8; sx -= 1.3) seatXs.push(sx);
  for (let sx = DOOR_X + 1.5; sx < LONG / 2 - 0.6; sx += 1.3) seatXs.push(sx);
  for (const sx of seatXs) {
    piece([0.36, 0.3, 0.36], [sx - 0.08, 0.15, cz], base);
    piece([0.56, 0.15, 0.6], [sx - 0.06, 0.43, cz], leather);
    piece([0.12, 0.92, 0.58], [sx - 0.36, 0.96, cz], leather);
    piece([0.05, 1.24, 0.72], [sx - 0.44, 0.84, cz], shell);
    piece([0.02, 0.26, 0.4], [sx - 0.29, 1.27, cz], cloth);
    for (const side of [-1, 1]) {
      piece([0.16, 0.38, 0.08], [sx - 0.29, 1.24, cz + side * 0.25], leather);
      piece([0.48, 0.06, 0.1], [sx - 0.06, 0.66, cz + side * 0.3], trim);
      piece([0.06, 0.18, 0.08], [sx - 0.06, 0.54, cz + side * 0.3], shell);
    }
    piece([0.22, 0.04, 0.48], [sx + 0.4, 0.12, cz], base);
  }
  for (const [material, list] of pieces) {
    add(mergeGeometries(list), material, [0, 0, 0]);
    for (const g of list) g.dispose();
  }
  // Straps on a rail over the aisle, rocking with the train: one instanced
  // mesh, each strap's swing set in its matrix every frame.
  box([LONG, 0.03, 0.03], [0, 2.08, 0.15], lambert("#c9ccd0"));
  const strapParts = [new THREE.BoxGeometry(0.025, 0.24, 0.025).translate(0, -0.12, 0), new THREE.TorusGeometry(0.055, 0.012, 6, 16).translate(0, -0.3, 0)];
  const strapGeometry = keep(mergeGeometries(strapParts));
  for (const g of strapParts) g.dispose();
  const straps: { x: number; swing: number; speed: number }[] = [];
  for (let k = -16; k <= 33; k++) straps.push({ x: -5.5 + k * 0.62, swing: 0, speed: 0 });
  const strapMesh = keep(new THREE.InstancedMesh(strapGeometry, lambert("#ece4d2"), straps.length));
  strapMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // Its bounds don't follow the swing (a few centimetres): never culled.
  strapMesh.frustumCulled = false;
  scene.add(strapMesh);
  const strapMatrix = new THREE.Matrix4();
  const strapTarget = box([LONG, 0.42, 0.16], [0, 1.88, 0.15], basic("#ffffff", { visible: false }));
  strapTarget.userData.tap = "strap";
  // The ad over the aisle, and the speaker in the ceiling.
  add(new THREE.PlaneGeometry(0.9, 0.56), basic("#ffffff", { map: keep(lineAd(color)), side: THREE.DoubleSide }), [-2.2, 1.95, 0.9]);
  const speaker = box([0.34, 0.06, 0.34], [1.0, H - 0.03, 0.9], lambert("#d9d6cc"));
  speaker.userData.tap = "speaker";
  box([0.22, 0.01, 0.22], [1.0, H - 0.065, 0.9], basic("#4a4e58"));
  // The windows, as places to tap.
  for (const o of openings.filter((o) => !o.door)) {
    const glass = add(new THREE.PlaneGeometry(o.x1 - o.x0, o.y1 - o.y0), basic("#ffffff", { visible: false }), [(o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, WALL_Z]);
    glass.userData.tap = "window";
  }
  const selfTarget = box([0.6, 1.1, 0.7], [KNEEL[0], 0.75, SEAT.z + 0.1], basic("#ffffff", { visible: false }));
  selfTarget.userData.tap = "self";

  let portrait = false;
  const resize = (w: number, h: number, pixelRatio: number) => {
    renderer.setPixelRatio(Math.min(pixelRatio, 1.25));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // A phone held upright sees less across: step back to keep you and the window in view.
    portrait = w < h;
    camera.fov = portrait ? 74 : 58;
    camera.updateProjectionMatrix();
  };
  resize(options.width, options.height, options.pixelRatio);

  let self: Self | null = null;
  let cancelled = false;
  let giveBytes: (bytes: ArrayBuffer | null) => void = () => {};
  const fromPage = new Promise<ArrayBuffer | null>((resolve) => (giveBytes = resolve));
  // Built already, at the join screen (prepareSelf): seated at once.
  // Otherwise built now, from the page's one download of it.
  const built = avatarUrl ? takePrepared(avatarUrl) : null;
  dropPrepared();
  const pre = avatarUrl && !built ? prefetchSelf(avatarUrl, fromPage) : null;
  pre?.bytes?.catch(() => {});
  const avatarTimer = setTimeout(() => {
    if (!avatarUrl || (!pre && !built)) return;
    (built ?? loadSelf(avatarUrl, pre!))
      .then((loaded) => {
        if (!loaded) return;
        if (cancelled) {
          VRMUtils.deepDispose(loaded.vrm.scene);
          return;
        }
        loaded.vrm.scene.position.set(KNEEL[0], SEAT.y, SEAT.z);
        // Its shaders built off to the side first, so it appearing isn't one long frame.
        const show = () => {
          if (cancelled) return;
          self = loaded;
          scene.add(loaded.vrm.scene);
          emit({ k: "self" });
        };
        renderer.compileAsync(loaded.vrm.scene, camera, scene).then(show, show);
      })
      .catch(() => {});
  }, built ? 0 : AVATAR_AFTER_MS);

  // Its own clock, not the wall's: a frame much longer than lately (the
  // world loading behind this screen held it up) counts as a usual one, so
  // a hitch slows the scene a moment rather than jumping it ahead; a device
  // that's simply slow runs in real time.
  let last = performance.now();
  let clock = 0;
  let usual = 1 / 60;
  let readyAt: number | null = null;
  let gone = false;
  let frame = 0;
  let breathing: "in" | "out" = "in";
  const breathLength = BREATH_IN + BREATH_OUT;
  let extraLines = 0;
  let bow = 0;
  /** How far the bow was applied last frame (to take it off again). */
  let bowed = 0;
  let lastClack = 0;
  let announced = false;
  let chimed = false;
  let lastAnnouncement = -10;
  const announce = () => emit({ k: "announce" });

  // Tapping: what's under the finger.
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  /** A tap at (x, y), each -1 to 1 across the view (y up). */
  const onTap = (x: number, y: number) => {
    if (ready) {
      skip = true;
      return;
    }
    ndc.set(x, y);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(scene.children, true).find((h) => h.object.userData.tap);
    if (!hit) return;
    emit({ k: "tapped" });
    const what = hit.object.userData.tap as string;
    if (what === "window") {
      // A shooting star across the sky behind, and the next line of the constellation.
      shootingAt = clock;
      shootingFrom.set(THREE.MathUtils.clamp(hit.point.x, -5, 6) * 14 + 10, 9 + Math.random() * 4, -60);
      extraLines++;
      emit({ k: "sound", v: "sparkle" });
    } else if (what === "strap") {
      for (const s of straps) {
        const d = Math.abs(s.x - hit.point.x);
        if (d < 1.4) s.speed += (1.4 - d) * 2.6 * (Math.random() < 0.5 ? -1 : 1);
      }
      emit({ k: "sound", v: "strap" });
    } else if (what === "speaker") {
      if (clock - lastAnnouncement > 4) {
        lastAnnouncement = clock;
        announce();
      }
    } else if (what === "self") {
      bow = 1;
    }
  };
  let statFrames = 0;
  let statLongest = 0;
  let statAt = performance.now();
  const loop = () => {
    if (stopped) return;
    frame = nextFrame(loop);
    const now = performance.now();
    if (import.meta.env.DEV) {
      statFrames++;
      statLongest = Math.max(statLongest, now - last);
      if (now - statAt >= 1000) {
        emit({ k: "stats", frames: statFrames, longest: Math.round(statLongest) });
        statFrames = 0;
        statLongest = 0;
        statAt = now;
      }
    }
    const real = Math.min(0.25, (now - last) / 1000);
    last = now;
    const dt = Math.min(real, Math.max(1 / 30, usual * 1.6), 0.1);
    usual += (Math.min(real, 0.1) - usual) * 0.1;
    clock += dt;
    const t = clock;
    if (readyAt === null && ready && t > MIN_SECONDS) readyAt = t;
    // A tap once ready: straight to the doors.
    if (readyAt !== null && skip) {
      readyAt = Math.min(readyAt, t - RISE_AT);
      skip = false;
    }
    // A moment pinned, to look at (in development: window.__arrivalAfter, passed on).
    const after = typeof pinned === "number" ? pinned : readyAt === null ? -1 : t - readyAt;

    // The train's speed: full, then braking into the station.
    const speed = after < 0 ? 1 : 1 - smooth(after / BRAKE);
    const pace = 14 * speed;
    for (const pole of poles.children) {
      pole.position.x -= pace * dt;
      if (pole.position.x < -27) pole.position.x += 54;
    }
    hills.position.x -= pace * 0.04 * dt;
    if (space) {
      // The Earth slips back and away; the Moon swings in ahead and grows,
      // and, arriving, sinks below the platform to be the ground.
      const arrive = after < 0 ? 0 : smooth(after / BRAKE);
      // However short the trip (a fast load), by the station the Earth is far behind.
      const out = Math.max(1 - Math.exp(-t / 9), arrive);
      earth.position.set(-8 - out * 26, 6 + out * 3, -40 - out * 50);
      earth.rotation.y += dt * 0.15;
      moon.position.set(46 - out * 30 - arrive * 8, 2 - arrive * 22, -70 + out * 26);
      moon.rotation.y += dt * 0.03;
    }
    if (hills.position.x < -80) hills.position.x += 80;
    const sp = starGeometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < starCount; i++) {
      let sx = sp.getX(i) - pace * 0.012 * dt * (60 / -sp.getZ(i));
      if (sx < -160) sx += 320;
      sp.setX(i, sx);
    }
    sp.needsUpdate = true;
    // The station: from out of sight ahead, coming to rest outside the window.
    if (after >= 0) {
      station.visible = true;
      const left = 1 - smooth(after / BRAKE);
      station.position.x = 45 * left * left;
    }
    if (after >= 0 && speed > 0.3 && !announced && after > 0.6) {
      announced = true;
      announce();
    }
    // The doors, once stopped.
    const doors = after < 0 ? 0 : smooth((after - DOORS_AT) / 0.6);
    if (after >= DOORS_AT && !chimed) {
      chimed = true;
      // The chime, and what every train in Japan says when its doors open.
      emit({ k: "doors" });
    }
    leaves.forEach((leaf, i) => (leaf.position.x = DOOR_X + (i ? 1 : -1) * (0.3 + 0.62 * doors)));
    // The wheels over the joints, quicker the faster.
    if (!space && speed > 0.15 && t - lastClack > 1.1 / Math.max(0.3, speed)) {
      lastClack = t;
      emit({ k: "sound", v: "clack", level: speed });
    }

    // Breathing: the view rises a little on the in-breath, settles on the out.
    const inBreath = t % breathLength < BREATH_IN;
    const phase = inBreath ? (t % breathLength) / BREATH_IN : 1 - ((t % breathLength) - BREATH_IN) / BREATH_OUT;
    const next: "in" | "out" = inBreath ? "in" : "out";
    if (next !== breathing) {
      breathing = next;
      emit({ k: "breath", v: next });
    }

    // Your avatar: sitting, facing you; at the station, up off the seat and
    // forward into the aisle, a turn to the door, the walk, and out.
    const riseAt = RISE_AT;
    const turnAt = riseAt + STAND_SECONDS;
    const walkAt = turnAt + TURN_SECONDS * 0.6;
    const outAt = walkAt + WALK_SECONDS;
    const turn = smooth((after - turnAt) / TURN_SECONDS);
    const walk = smooth((after - walkAt) / WALK_SECONDS);
    const out = smooth((after - outAt + 0.2) / STEP_OUT_SECONDS);
    if (self) {
      const a = self;
      if (after >= riseAt && !a.rising && a.seiza) {
        a.rising = true;
        a.seiza.paused = false;
        a.seiza.timeScale = -a.seiza.getClip().duration / STAND_SECONDS;
        a.seiza.time = a.seiza.getClip().duration;
        a.seiza.setLoop(THREE.LoopOnce, 1);
        a.seiza.play();
      }
      if (after >= turnAt && !a.walking && a.walk && !still) {
        a.walking = true;
        a.walk.reset().play();
        a.walk.timeScale = 1.4;
        a.walk.fadeIn(0.3);
        a.seiza?.fadeOut(0.3);
      }
      // VRM 1.0 models are built facing +Z, 0.x ones −Z.
      const facing = a.vrm.meta.metaVersion === "1" ? Math.PI : 0;
      // Seated facing forward (the way the train goes, toward the door);
      // up, a step out into the aisle, along it, and a quarter turn out.
      a.vrm.scene.rotation.y = facing + Math.PI + Math.PI / 2 + (Math.PI / 2) * smooth((after - outAt) / 0.35);
      if (!still) {
        const up = smooth((after - riseAt) / STAND_SECONDS);
        a.vrm.scene.position.x = KNEEL[0] + (DOOR_X - KNEEL[0]) * walk;
        a.vrm.scene.position.y = SEAT.y * (1 - up);
        a.vrm.scene.position.z = SEAT.z + (KNEEL[1] - SEAT.z) * up + (WALL_Z - 1.2 - KNEEL[1]) * out;
      }
      // A little bow, when you tap yourself: last frame's taken off before
      // the clip poses the body, this frame's put on after. The held seat
      // doesn't rewrite a bone that hasn't changed, so a bow added on top
      // of the last one piled up, and the head went on turning by itself.
      const spine = a.vrm.humanoid.getNormalizedBoneNode("spine");
      const neck = a.vrm.humanoid.getNormalizedBoneNode("neck");
      if (bowed) {
        spine?.rotateX(-0.35 * bowed);
        neck?.rotateX(-0.25 * bowed);
        bowed = 0;
      }
      a.mixer.update(dt);
      if (bow > 0) {
        bow = Math.max(0, bow - dt * 0.9);
        bowed = Math.sin(Math.PI * (1 - bow));
        spine?.rotateX(0.35 * bowed);
        neck?.rotateX(0.25 * bowed);
      }
      a.vrm.update(dt);
    }
    // The straps rock with the train, and swing when you set them going.
    for (let i = 0; i < straps.length; i++) {
      const s = straps[i];
      s.speed += (-s.swing * 18 - s.speed * 1.8) * dt;
      s.swing += s.speed * dt;
      strapMesh.setMatrixAt(i, strapMatrix.makeRotationZ(s.swing + (still ? 0 : 0.05 * speed * Math.sin(t * 1.7 + s.x))).setPosition(s.x, 2.08, 0.15));
    }
    strapMesh.instanceMatrix.needsUpdate = true;

    // Watching from the aisle, rocking a little with the train, and
    // following you to the door.
    const rock = still ? 0 : speed;
    const follow = still ? 0 : smooth((after - walkAt) / (WALK_SECONDS + STEP_OUT_SECONDS));
    // Upright on a phone, you in the middle of it.
    const baseX = portrait ? KNEEL[0] + 0.15 : 0.6;
    camera.position.set(baseX + (1.9 - baseX) * follow + 0.01 * Math.sin(t * 9) * rock, 1.3 + (still ? 0 : 0.015 * smooth(phase)) + 0.006 * Math.sin(t * 11) * rock, 3.4 - 0.6 * follow);
    camera.lookAt((portrait ? KNEEL[0] : 0.1) + (portrait ? 2.2 : 1.6) * follow, 1.05, -0.6);
    camera.rotateZ(0.004 * Math.sin(t * 1.3) * rock);

    // The constellation: a line every breath and a bit, and one for each shooting star.
    const drawn = Math.min(lines.length, Math.floor(t / 1.2) + 1 + extraLines + (after >= 0 ? lines.length : 0));
    lineGeometry.setDrawRange(0, drawn * 2);
    bright.forEach((s, i) => (s.material.opacity = (i <= drawn ? 0.95 : 0.35) * (0.85 + 0.15 * Math.sin(t * 3 + i))));
    // The shooting star: across and down, fading.
    const st = (t - shootingAt) / 0.9;
    shootingMaterial.opacity = st >= 0 && st <= 1 ? Math.sin(Math.PI * st) : 0;
    if (st >= 0 && st <= 1) {
      shooting.position.copy(shootingFrom).add(new THREE.Vector3(-26 * st, -7 * st, 0));
      shootingMaterial.rotation = 0.26;
    }

    if (!lost) renderer.render(scene, camera);
    if ((out >= 0.85 || (still && after > DOORS_AT + 0.8)) && !gone) {
      gone = true;
      emit({ k: "finish" });
    }
  };
  loop();
  return {
    setReady: (next) => {
      ready = next;
    },
    skip: () => {
      if (ready) skip = true;
    },
    tap: onTap,
    resize,
    pin: (after) => {
      pinned = after;
    },
    avatarBytes: (bytes) => giveBytes(bytes),
    stop: () => {
      stopped = true;
      cancelFrame(frame);
      cancelled = true;
      clearTimeout(avatarTimer);
      if (self) {
        scene.remove(self.vrm.scene);
        VRMUtils.deepDispose(self.vrm.scene);
      }
      canvas.removeEventListener("webglcontextlost", onLost);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
