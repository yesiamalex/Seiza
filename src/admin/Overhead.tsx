import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";

/**
 * Development only: `?overhead=minX,minZ,maxX,maxZ[,cut]` renders the world
 * straight down, as a floor plan, for the admin page's heatmap
 * (scripts/capture-maps.mjs saves it to admin/public/maps/). North (−Z) is up.
 *
 * Three passes, so a plan reads as a plan:
 * - everything lower than `cut` (2.6 m, about a door's top): roofs and
 *   ceilings cut away, so rooms show their floors and furniture;
 * - the walls, as dark lines: upright surfaces between knee and door height,
 *   drawn from four slightly tilted views so a wall seen edge-on still shows
 *   its thickness;
 * - anything standing far taller than `cut` (a mountain), or marked
 *   `userData.overheadWhole` (a chairlift up it), whole.
 * Sky, stars, clouds and avatars are left out. When the page sets
 * `window.__mapGo`, it draws once at `ppm` pixels a metre (`&ppm=`, 8 by
 * default) and leaves the picture in `window.__map` (a WebP data URL).
 */
export const OVERHEAD = (() => {
  if (!import.meta.env.DEV || typeof location === "undefined") return null;
  const q = new URLSearchParams(location.search);
  const v = q.get("overhead")?.split(",").map(Number);
  if (!v || v.length < 4 || v.some((n) => !Number.isFinite(n))) return null;
  const ppm = Number(q.get("ppm"));
  return { minX: v[0], minZ: v[1], maxX: v[2], maxZ: v[3], cut: v[4] ?? 2.6, ppm: ppm > 0 ? ppm : 8 };
})();

declare global {
  interface Window {
    __mapGo?: boolean;
    __map?: string;
    __mapReport?: string;
  }
}

/** Upright surfaces only, flat and dark: the walls in a plan. */
function wallMaterial(): THREE.Material {
  const m = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      /}\s*$/,
      "  if (abs(normalize(normal).z) > 0.45) discard;\n  gl_FragColor = vec4(0.12, 0.12, 0.16, 1.0);\n}\n"
    );
  };
  return m;
}

export function Overhead() {
  const { gl, scene, camera } = useThree();
  const done = useRef(false);
  useFrame(() => {
    // Until asked, the world draws as it always does (models load, shaders
    // compile); this hook taking over the drawing is what lets it.
    if (done.current || !window.__mapGo || !OVERHEAD) {
      gl.render(scene, camera);
      return;
    }
    done.current = true;
    try {
      window.__map = draw(gl, scene, OVERHEAD);
    } catch (error) {
      window.__mapReport = String(error);
    }
    gl.render(scene, camera);
  }, 1);
  return null;
}

type Spec = NonNullable<typeof OVERHEAD>;

function draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, spec: Spec): string {
  const { minX, minZ, maxX, maxZ, cut, ppm } = spec;
  const width = Math.round((maxX - minX) * ppm);
  const height = Math.round((maxZ - minZ) * ppm);
  // Twice the pixels, drawn down to size: smooth edges.
  const scale = Math.min(2, 8192 / Math.max(width, height));
  const rw = Math.round(width * scale);
  const rh = Math.round(height * scale);

  // What draws in which pass. Hidden things stay hidden.
  scene.updateMatrixWorld(true);
  const low: THREE.Object3D[] = [];
  const tall: THREE.Object3D[] = [];
  const skipped: THREE.Object3D[] = [];
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const visibleChain = (o: THREE.Object3D) => {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  scene.traverse((o) => {
    const drawable = (o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite;
    if (!drawable || !visibleChain(o)) return;
    if (!(o as THREE.Mesh).isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh) return void skipped.push(o);
    box.setFromObject(o);
    if (box.isEmpty()) return void skipped.push(o);
    box.getSize(size);
    // The sky's dome and anything floating (clouds, the sun, birds).
    if ((Math.max(size.x, size.z) > 900 && size.y > 40) || box.min.y > 35) return void skipped.push(o);
    // A mesh can ask to be drawn whole (userData.overheadWhole): something up
    // a slope, above the cut, that a plan should still show (a chairlift).
    (box.max.y > cut + 14 || o.userData.overheadWhole ? tall : low).push(o);
  });
  const all = [...low, ...tall, ...skipped];
  const showOnly = (list: THREE.Object3D[]) => {
    for (const o of all) o.visible = false;
    for (const o of list) o.visible = true;
  };

  const ortho = new THREE.OrthographicCamera(minX, maxX, -minZ, -maxZ, 0.1, 2000);
  // Looking down, north (−Z) up the picture.
  ortho.position.set(0, 900, 0);
  ortho.up.set(0, 0, -1);
  ortho.lookAt(0, 0, 0);
  ortho.left = minX;
  ortho.right = maxX;
  ortho.top = -minZ;
  ortho.bottom = -maxZ;
  ortho.updateProjectionMatrix();
  ortho.updateMatrixWorld(true);
  const plain = ortho.projectionMatrix.clone();
  // A view tilted a few degrees, about a pivot height: the camera-space
  // shear x += k (z − z0), where camera z is the world's height above the pivot.
  const tilted = (kx: number, ky: number, pivotY: number) => {
    const z0 = 900 - pivotY;
    const shear = new THREE.Matrix4().set(1, 0, kx, kx * z0, 0, 1, ky, ky * z0, 0, 0, 1, 0, 0, 0, 0, 1);
    ortho.projectionMatrix.copy(plain).multiply(shear);
    ortho.projectionMatrixInverse.copy(ortho.projectionMatrix).invert();
  };

  const saved = {
    size: gl.getSize(new THREE.Vector2()),
    ratio: gl.getPixelRatio(),
    clipping: gl.clippingPlanes,
    autoClear: gl.autoClear,
    clear: gl.getClearColor(new THREE.Color()),
    clearAlpha: gl.getClearAlpha(),
    fog: scene.fog,
    background: scene.background,
    override: scene.overrideMaterial,
    visible: new Map(all.map((o) => [o, o.visible])),
  };
  const walls = wallMaterial();
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  try {
    gl.setPixelRatio(1);
    gl.setSize(rw, rh, false);
    gl.setRenderTarget(null);
    scene.fog = null;
    scene.background = null;
    gl.setClearColor("#0b142d", 1);

    // 1. Below the cut.
    showOnly(low);
    gl.autoClear = true;
    gl.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), cut)];
    gl.render(scene, ortho);
    gl.autoClear = false;

    // 2. The walls, knee to door height.
    const knee = Math.min(0.9, cut - 0.6);
    gl.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), cut), new THREE.Plane(new THREE.Vector3(0, 1, 0), -knee)];
    scene.overrideMaterial = walls;
    const k = Math.tan((7 * Math.PI) / 180);
    const pivot = (knee + cut) / 2;
    for (const [kx, ky] of [[k, 0], [-k, 0], [0, k], [0, -k]]) {
      tilted(kx, ky, pivot);
      gl.clearDepth();
      gl.render(scene, ortho);
    }
    scene.overrideMaterial = saved.override;
    ortho.projectionMatrix.copy(plain);
    ortho.projectionMatrixInverse.copy(plain).invert();

    // 3. The tall things, whole, over what they stand above.
    gl.clippingPlanes = [];
    showOnly(low);
    gl.clearDepth();
    // The low pass's depth again, without its colour, so a mountain's foot
    // goes behind what stands in front of it.
    scene.overrideMaterial = depthOnly;
    gl.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), cut)];
    gl.render(scene, ortho);
    scene.overrideMaterial = saved.override;
    gl.clippingPlanes = [];
    showOnly(tall);
    gl.render(scene, ortho);

    out.getContext("2d")!.drawImage(gl.domElement, 0, 0, rw, rh, 0, 0, width, height);
    window.__mapReport = `low ${low.length}, tall ${tall.length}, skipped ${skipped.length}, ${width}×${height}`;
  } finally {
    for (const [o, v] of saved.visible) o.visible = v;
    scene.fog = saved.fog;
    scene.background = saved.background;
    scene.overrideMaterial = saved.override;
    gl.clippingPlanes = saved.clipping;
    gl.autoClear = saved.autoClear;
    gl.setClearColor(saved.clear, saved.clearAlpha);
    gl.setPixelRatio(saved.ratio);
    gl.setSize(saved.size.x, saved.size.y, false);
    walls.dispose();
    depthOnly.dispose();
  }
  return out.toDataURL("image/webp", 0.86);
}
