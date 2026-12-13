import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/**
 * Better-looking instruments from outside the repository's own code (see
 * THIRD_PARTY_ASSETS.md for where each is from and its license): loaded
 * once, the first time one is needed, and fitted over the instrument
 * BandLayer builds, which stays as it was but unseen, so where a note is on
 * the neck, the strum, and a hand in VR all work exactly as before. Until a
 * model's loaded (or if it can't be), the built one shows.
 *
 * Each model's long axis and which end is the body are found from its own
 * vertices (the body is the wider end), so a model only needs to say which
 * way its face is, and how long the instrument is.
 */
export interface ModelFit {
  url: string;
  /** Its face is the thin axis's minus side (false) or plus side (true). */
  facePlus: boolean;
  /** Made left-handed: mirrored across its neck, so it's held right-handed. */
  mirror?: boolean;
  /** Shown in the Band panel while it's picked (CC-BY asks for it; CC0 gets it anyway). */
  credit: { title: string; author: string; source: string; license: "CC0 1.0" | "CC BY 3.0" };
}

export const LICENSE_URLS = {
  "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
} as const;

export const INSTRUMENT_MODELS: Partial<Record<string, ModelFit>> = {
  guitar: {
    url: "/models/instruments/acoustic.glb",
    facePlus: true,
    credit: { title: "Guitar", author: "nudtanunStudent", source: "https://poly.pizza/m/kcGY8EfXDO", license: "CC BY 3.0" },
  },
  electric: {
    url: "/models/instruments/guitar.glb",
    facePlus: true,
    mirror: true,
    credit: { title: "Guitar", author: "Quaternius", source: "https://poly.pizza/m/5Fp8gpomrb", license: "CC0 1.0" },
  },
  bass: {
    url: "/models/instruments/bass.glb",
    facePlus: true,
    credit: { title: "Bass Guitar", author: "Zsky", source: "https://poly.pizza/m/ByBoHTCdYZ", license: "CC BY 3.0" },
  },
};

interface Prepared {
  scene: THREE.Object3D;
  /** Model axes: tail to head, out of its face, and their centre and length. */
  along: THREE.Vector3;
  face: THREE.Vector3;
  tail: THREE.Vector3;
  length: number;
  /** Across the body, for mirroring. */
  wide: number;
}

// The models are meshopt-compressed (scripts/optimize-instruments.mjs).
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<Prepared | null>>();

function prepare(fit: ModelFit): Promise<Prepared | null> {
  let p = cache.get(fit.url);
  if (!p) {
    p = loader
      .loadAsync(fit.url)
      .then((gltf) => {
        const scene = gltf.scene;
        scene.updateMatrixWorld(true);
        const points: THREE.Vector3[] = [];
        scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 4000))) points.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
          mesh.castShadow = true;
        });
        if (!points.length) return null;
        const box = new THREE.Box3().setFromPoints(points);
        const size = box.getSize(new THREE.Vector3());
        const centre = box.getCenter(new THREE.Vector3());
        const axes = [0, 1, 2].sort((a, b) => size.getComponent(b) - size.getComponent(a));
        const [longAxis, wideAxis, thinAxis] = axes;
        // The body's end is the wider one.
        const spread = (sign: number) => {
          const near = points.filter((q) => (q.getComponent(longAxis) - centre.getComponent(longAxis)) * sign > size.getComponent(longAxis) * 0.25);
          if (!near.length) return 0;
          const vals = near.map((q) => q.getComponent(wideAxis));
          return Math.max(...vals) - Math.min(...vals);
        };
        const bodySign = spread(1) > spread(-1) ? 1 : -1;
        const along = new THREE.Vector3().setComponent(longAxis, -bodySign);
        const face = new THREE.Vector3().setComponent(thinAxis, fit.facePlus ? 1 : -1);
        const tail = centre.clone().setComponent(longAxis, centre.getComponent(longAxis) + (bodySign * size.getComponent(longAxis)) / 2);
        return { scene, along, face, tail, length: size.getComponent(longAxis), wide: wideAxis };
      })
      .catch(() => null);
    cache.set(fit.url, p);
  }
  return p;
}

export interface Frame {
  /** In the instrument group's own frame: the tail's end, tail-to-head direction, and which way the face looks. */
  tail: THREE.Vector3;
  neck: THREE.Vector3;
  face: THREE.Vector3;
  /** Tail to headstock tip, metres. */
  length: number;
}

/** Puts `kind`'s model over `group` once it's loaded, and hides what was built. */
export function dressInstrument(kind: string, group: THREE.Group, frame: Frame) {
  const fit = INSTRUMENT_MODELS[kind];
  if (!fit) return;
  const built = [...group.children];
  void prepare(fit).then((prepared) => {
    if (!prepared) return;
    const model = prepared.scene.clone(true);
    // Model axes onto the frame's: tail-to-head onto the neck, face onto face.
    const m = new THREE.Matrix4().makeBasis(prepared.along, prepared.face, new THREE.Vector3().crossVectors(prepared.along, prepared.face));
    const neck = frame.neck.clone().normalize();
    const face = frame.face.clone().addScaledVector(neck, -frame.face.dot(neck)).normalize();
    const t = new THREE.Matrix4().makeBasis(neck, face, new THREE.Vector3().crossVectors(neck, face));
    const rotate = t.multiply(m.transpose());
    const scale = frame.length / prepared.length;
    const holder = new THREE.Group();
    const flip = new THREE.Group();
    if (fit.mirror) flip.scale.setComponent(prepared.wide, -1);
    flip.add(model);
    holder.add(flip);
    // Into the frame: scaled, turned, its tail on the frame's tail.
    model.position.copy(prepared.tail).multiplyScalar(-1);
    holder.scale.setScalar(scale);
    holder.quaternion.setFromRotationMatrix(rotate);
    holder.position.copy(frame.tail);
    // Seen the same way as what it covers: the same flags for whoever looks for them.
    const like = built.find((o) => (o as THREE.Mesh).isMesh);
    model.traverse((o) => {
      if (like) Object.assign(o.userData, like.userData);
      // Its geometry, materials and textures are the cached model's, shared
      // by every copy (the stands', the shop's, each player's): disposeTree
      // leaves them be. Disposed with one copy, they went up to the GPU
      // again for the rest, a stall each time the band put its guitars down.
      o.userData.sharedModel = true;
    });
    for (const b of built) b.visible = false;
    group.add(holder);
  });
}
