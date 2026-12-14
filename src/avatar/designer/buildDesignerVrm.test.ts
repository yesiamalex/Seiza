import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { buildDesignerVrm } from "./buildDesignerVrm";
import { AVATAR_DESIGN_PRESETS, DEFAULT_AVATAR_SPEC, randomAvatarSpec } from "./avatarSpec";

// The face's eyes and mouth are painted on a canvas; under Node, one that
// takes every call and draws nothing (their meshes are all that's counted).
const anything: object = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : anything), apply: () => anything, set: () => true });
vi.stubGlobal(
  "OffscreenCanvas",
  class {
    constructor(public width: number, public height: number) {}
    getContext() {
      return anything;
    }
  }
);

/** Every mesh in a built avatar, and how many are drawn as skinned toon surfaces and outlines. */
function census(spec: Parameters<typeof buildDesignerVrm>[0]) {
  const vrm = buildDesignerVrm(spec);
  const meshes: THREE.Mesh[] = [];
  vrm.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  const toon = meshes.filter((m) => (m as THREE.SkinnedMesh).isSkinnedMesh && m.material instanceof THREE.MeshToonMaterial);
  const outlines = meshes.filter((m) => m.name === "SeizaDesignerOutline");
  return { vrm, meshes, toon, outlines };
}

describe("a designed avatar", () => {
  it("draws its opaque body in a few meshes, whatever its colours, each part's colour in its vertices", () => {
    const random = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const spec of [DEFAULT_AVATAR_SPEC, ...AVATAR_DESIGN_PRESETS.map((p) => p.spec), ...[1, 2, 3, 4, 5].map((s) => randomAvatarSpec(random(s)))]) {
      const { toon, outlines } = census(spec);
      // The body's ramp, the face's, and the hair's two-sided: three at most, and an outline each.
      expect(toon.length).toBeLessThanOrEqual(3);
      expect(outlines.length).toBeLessThanOrEqual(3);
      for (const m of [...toon, ...outlines]) {
        expect((m.material as THREE.Material & { vertexColors: boolean }).vertexColors).toBe(true);
        expect(m.geometry.getAttribute("color").count).toBe(m.geometry.getAttribute("position").count);
      }
    }
  });

  it("draws each outline from its surface's own buffers, not a second copy", () => {
    const { toon, outlines } = census(DEFAULT_AVATAR_SPEC);
    expect(outlines.length).toBeGreaterThan(0);
    for (const line of outlines) {
      const surface = toon.find((t) => t.geometry.getAttribute("position") === line.geometry.getAttribute("position"));
      expect(surface).toBeDefined();
      expect(line.geometry.getAttribute("skinIndex")).toBe(surface!.geometry.getAttribute("skinIndex"));
      expect(line.geometry.index).toBe(surface!.geometry.index);
      // Only its outlined stretch, and within the surface.
      const total = surface!.geometry.index?.count ?? surface!.geometry.getAttribute("position").count;
      expect(line.geometry.drawRange.count).toBeGreaterThan(0);
      expect(line.geometry.drawRange.count).toBeLessThanOrEqual(total);
    }
  });

  it("keeps its colours: its skin, its hair and its top each somewhere in its body", () => {
    const spec = { ...DEFAULT_AVATAR_SPEC, skin: "#d9a07a", hairColor: "#b3413b", topColor: "#2f6fd0" };
    const { toon } = census(spec);
    const seen = new Set<string>();
    for (const m of toon) {
      const c = m.geometry.getAttribute("color");
      for (let i = 0; i < c.count; i += 7) seen.add(new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)).getHexString());
    }
    for (const hex of [spec.skin, spec.hairColor, spec.topColor]) expect(seen.has(new THREE.Color(hex).getHexString())).toBe(true);
  });
});
