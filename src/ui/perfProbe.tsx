import { useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { graphicsLevel } from "../scene/graphics";

/**
 * What this device is spending its frames on, for the FPS counter's panel
 * (tap the counter): read on the phone itself, where a slow frame actually
 * happens, rather than guessed at from a desktop. Nothing is measured while
 * the panel is closed.
 */
export interface PerfReport {
  /** Frame times over the last couple of seconds, ms. */
  frameP50: number;
  frameP95: number;
  frameMax: number;
  calls: number;
  triangles: number;
  programs: number;
  geometries: number;
  textures: number;
  /** Drawn at, and the canvas's size in device pixels. */
  pixelRatio: number;
  canvas: string;
  level: string;
  /** JS memory in use, MB (Chrome only). */
  heapMb: number | null;
  /** Avatars in the scene, and how many of their meshes are skinned. */
  skinned: number;
  /** In view now: the heaviest objects, and materials that cost a lot per pixel. */
  heaviest: string[];
  costly: string[];
}

let open = false;
let report: PerfReport | null = null;
const listeners = new Set<() => void>();
export const perfOpen = () => open;
export function setPerfOpen(next: boolean) {
  open = next;
  report = null;
  listeners.forEach((l) => l());
}
export const perfReport = () => report;
export function onPerfReport(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const frustum = new THREE.Frustum();
const matrix = new THREE.Matrix4();
const sphere = new THREE.Sphere();

/** Inside the Canvas. */
export function PerfProbe() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const kept = useRef({ times: [] as number[], next: 0 });
  useFrame((_, delta) => {
    if (!open) return;
    const { times } = kept.current;
    times.push(delta * 1000);
    if (times.length > 240) times.shift();
    const now = performance.now();
    // Draw counts are of the frame just drawn (three resets them each frame).
    const calls = gl.info.render.calls;
    const triangles = gl.info.render.triangles;
    if (now < kept.current.next) return;
    kept.current.next = now + 1000;
    const sorted = [...times].sort((a, b) => a - b);
    const at = (p: number) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0);
    // What's in view: by triangles, per top-level thing (a model, a building, an avatar).
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    const owners = new Map<THREE.Object3D, number>();
    const costly = new Map<string, number>();
    let skinned = 0;
    scene.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) skinned++;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
      if (mesh.frustumCulled && !frustum.intersectsSphere(sphere)) return;
      const index = mesh.geometry.index;
      const tris = (index ? index.count : mesh.geometry.attributes.position?.count ?? 0) / 3;
      const count = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
      let owner: THREE.Object3D = mesh;
      while (owner.parent && owner.parent !== scene && owner.parent.parent && owner.parent.parent !== scene) owner = owner.parent;
      owners.set(owner, (owners.get(owner) ?? 0) + tris * count);
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const p = m as THREE.MeshPhysicalMaterial;
        const flags = [
          p.transmission > 0 && "transmission (redraws the scene)",
          p.clearcoat > 0 && "clearcoat",
          p.sheen > 0 && "sheen",
          p.iridescence > 0 && "iridescence",
          m.transparent && "transparent",
        ].filter(Boolean);
        for (const f of flags) costly.set(f as string, (costly.get(f as string) ?? 0) + 1);
      }
    });
    const name = (o: THREE.Object3D) => o.name || o.userData?.name || o.type;
    const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    report = {
      frameP50: at(0.5),
      frameP95: at(0.95),
      frameMax: Math.round(sorted[sorted.length - 1] ?? 0),
      calls,
      triangles,
      programs: gl.info.programs?.length ?? 0,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
      pixelRatio: Math.round(gl.getPixelRatio() * 100) / 100,
      canvas: `${Math.round(size.width * gl.getPixelRatio())}×${Math.round(size.height * gl.getPixelRatio())}`,
      level: graphicsLevel(),
      heapMb: memory ? Math.round(memory.usedJSHeapSize / 1048576) : null,
      skinned,
      heaviest: [...owners]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([o, t]) => `${Math.round(t / 1000)}k  ${String(name(o)).slice(0, 28)}`),
      costly: [...costly].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${n}× ${f}`),
    };
    listeners.forEach((l) => l());
  });
  return null;
}
