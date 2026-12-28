import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The trees of the scenery: the treeline round the grounds (Outdoors.tsx)
 * and the mountain's forest (Mountain.tsx). Each a single geometry, drawn
 * instanced, so a whole forest is one draw; smooth-shaded and coloured
 * by vertex so they read as boughs and leaves, not facets; and swaying a
 * little in the wind, in the vertex shader, for nothing.
 */

/**
 * A tropical treeline's tree, for the Filipino theme (materials.ts): a
 * short trunk under a broad, lumpy crown, the shape of a mango or an
 * acacia, where the Japanese default is a cone. Built in the cone's own
 * frame (6 m tall, its origin at the middle) so the same instances fit.
 * The trunk is darkened with a vertex colour; the crown takes each
 * instance's tint as the cone does.
 */
export function broadleafTree(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.16, 0.3, 3.2, 8, 1, true).translate(0, -1.4, 0);
  // Lumps of leaves, smooth (shared normals), lumpy (pushed in and out
  // a little), and shaded darker underneath and inside, lighter on top.
  const lumps: [number, number, number, number, number][] = [
    [2.1, 0, 0.9, 0, 0.62],
    [1.4, 1.25, 0.45, 0.5, 0.7],
    [1.3, -1.05, 0.55, -0.6, 0.7],
    [1.15, 0.2, 1.75, -0.2, 0.75],
  ];
  const crown = lumps.map(([r, x, y, z, squash], i) => {
    const g = mergeVertices(new THREE.IcosahedronGeometry(r, 1).deleteAttribute("normal").deleteAttribute("uv"));
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const n = 1 + 0.1 * Math.sin(p.getX(k) * 3.1 + i) * Math.cos(p.getZ(k) * 2.7 - i) + 0.06 * Math.sin(p.getY(k) * 5.3);
      p.setXYZ(k, p.getX(k) * n + x, p.getY(k) * n * squash + y, p.getZ(k) * n + z);
    }
    return g;
  });
  const paint = (g: THREE.BufferGeometry, shade: (y: number, out: number) => [number, number, number], centre?: THREE.Vector3) => {
    if (g.attributes.uv) g.deleteAttribute("uv");
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position;
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const out = centre ? Math.hypot(p.getX(i) - centre.x, p.getZ(i) - centre.z) : 0;
      colors.set(shade(p.getY(i), out), i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g.index ? g.toNonIndexed() : g;
  };
  const leaf = (y: number, out: number): [number, number, number] => {
    const k = THREE.MathUtils.clamp(0.62 + (y - 0.2) * 0.17 + out * 0.08, 0.55, 1.18);
    return [k, k * 1.02, k * 0.94];
  };
  const parts = [paint(trunk, () => [0.5, 0.4, 0.3]), ...crown.map((g) => paint(g, leaf, new THREE.Vector3(0, 0, 0)))];
  return mergeGeometries(parts) ?? new THREE.BufferGeometry();
}

/**
 * The Japanese treeline's tree, a conifer: a trunk under four tiers of
 * boughs, each a cone flared out at its skirt and drooping at its rim,
 * smooth-shaded, darker deep in each tier and at its underside, lighter at
 * the tips. Built in the old cone's frame (6 m tall, its origin at the
 * middle) so the same instances fit. Still one draw for all of them.
 */
export function coniferTree(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const shade = (g: THREE.BufferGeometry, color: (x: number, y: number, z: number) => number, tint: [number, number, number]) => {
    const plain = g.index ? g.toNonIndexed() : g;
    plain.deleteAttribute("uv");
    const p = plain.attributes.position;
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = color(p.getX(i), p.getY(i), p.getZ(i));
      colors.set([k * tint[0], k * tint[1], k * tint[2]], i * 3);
    }
    plain.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return plain;
  };
  parts.push(shade(new THREE.CylinderGeometry(0.1, 0.2, 1.6, 7, 1, true).translate(0, -2.4, 0), () => 1, [0.52, 0.4, 0.32]));
  // Tiers from the bottom: [radius, height, its base's height].
  const tiers: [number, number, number][] = [
    [1.6, 2.4, -2.0],
    [1.3, 2.1, -0.95],
    [0.98, 1.8, 0.05],
    [0.62, 1.55, 0.95],
  ];
  tiers.forEach(([radius, height, base], t) => {
    const g = new THREE.ConeGeometry(radius, height, 9, 1, false).translate(0, base + height / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const out = Math.hypot(x, z) / radius;
      // The skirt droops at its rim and is ragged, bough by bough.
      const a = Math.atan2(z, x);
      const rag = 1 + 0.09 * Math.sin(a * 5 + t * 1.7) + 0.05 * Math.sin(a * 11 - t);
      p.setXYZ(i, x * rag, y - 0.22 * out * out * (y < base + 0.05 ? 1 : 0.6), z * rag);
    }
    g.computeVertexNormals();
    parts.push(
      shade(g, (x, y, z) => {
        const out = Math.hypot(x, z) / radius;
        const up = (y - base) / height;
        // Darker deep inside and under the tier, lighter out at the tips and up top.
        return THREE.MathUtils.clamp(0.66 + 0.32 * out + 0.2 * up + 0.05 * t, 0.55, 1.15);
      }, [1, 1, 1])
    );
  });
  return mergeGeometries(parts) ?? new THREE.BufferGeometry();
}

/** The trees' sway: a slow lean in the wind, the tops most, each tree on its own beat. */
export const swayUniforms = { uTime: { value: 0 }, uWind: { value: 0.5 } };
/** Sways an instanced tree material's trees. `base` and `height` are the
 *  tree's own: where its foot is, and how tall it is (the top moves most). */
export function swaying(material: THREE.Material | null, base = -3, height = 6) {
  if (!material || material.userData.sway) return;
  material.userData.sway = true;
  material.defines = { ...material.defines, SWAY_BASE: base.toFixed(3), SWAY_HEIGHT: height.toFixed(3) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, swayUniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uWind;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
      {
        vec3 root = instanceMatrix[3].xyz;
        float up = clamp((position.y - SWAY_BASE) / SWAY_HEIGHT, 0.0, 1.0);
        float k = up * up * uWind;
        float beat = uTime * 0.9 + root.x * 0.13 + root.z * 0.17;
        // In the tree's own size: a fiftieth of its height at the top, at most.
        transformed.x += (sin(beat) * 0.02 + sin(beat * 2.3) * 0.007) * k * SWAY_HEIGHT;
        transformed.z += (cos(beat * 0.8) * 0.013) * k * SWAY_HEIGHT;
      }
      #endif`
    );
  };
  material.needsUpdate = true;
}

/** A tree standing on its own origin, a metre tall and a metre across (for
 *  a forest that scales each one: Mountain.tsx). */
export function unitTree(tropical: boolean): THREE.BufferGeometry {
  const g = tropical ? broadleafTree() : coniferTree();
  // Both are 6 m tall about their middle, about 3 m across.
  return g.translate(0, 3, 0).scale(1 / 3, 1 / 6, 1 / 3);
}
