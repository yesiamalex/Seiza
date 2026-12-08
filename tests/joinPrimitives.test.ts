import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { joinPrimitives } from "../src/avatar/joinPrimitives";
import { readGlb } from "../src/avatar/import/glbContainer";

// The bundled presets, when scripts/fetch-assets.mjs has fetched them.
const PRESET = "public/avatars/vroid/sample-female.vrm";

interface J {
  meshes: { primitives: { indices: number; material?: number }[] }[];
  accessors: { count: number }[];
  extensions?: Record<string, unknown>;
  nodes?: unknown[];
  materials?: unknown[];
}

describe("joining an avatar's like parts", () => {
  it("leaves something that isn't a model alone", () => {
    const junk = new Uint8Array([1, 2, 3, 4]).buffer;
    expect(joinPrimitives(junk).bytes).toBe(junk);
  });

  it.skipIf(!existsSync(PRESET))("draws a preset in far fewer parts, every triangle and all its VRM data kept", () => {
    const file = readFileSync(PRESET);
    const input = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    const { bytes, before, after } = joinPrimitives(input);
    expect(before).toBeGreaterThan(100);
    expect(after).toBeLessThanOrEqual(20);
    const a = readGlb(new Uint8Array(input)).json as unknown as J;
    const b = readGlb(new Uint8Array(bytes)).json as unknown as J;
    const triangles = (j: J) => j.meshes.reduce((n, m) => n + m.primitives.reduce((k, p) => k + j.accessors[p.indices].count, 0), 0);
    expect(triangles(b)).toBe(triangles(a));
    expect(b.meshes.length).toBe(a.meshes.length);
    expect(JSON.stringify(b.extensions)).toBe(JSON.stringify(a.extensions));
    expect(JSON.stringify(b.nodes)).toBe(JSON.stringify(a.nodes));
    expect(JSON.stringify(b.materials)).toBe(JSON.stringify(a.materials));
    // Each material still drawn, by the same mesh.
    const materials = (j: J) => j.meshes.map((m) => [...new Set(m.primitives.map((p) => p.material))].sort());
    expect(materials(b)).toEqual(materials(a));
  });
});
