import { describe, expect, it } from "vitest";
import { isVrm } from "./petModel";

/** A .glb holding just this JSON. */
function glb(json: object): ArrayBuffer {
  let text = JSON.stringify(json);
  while (text.length % 4) text += " ";
  const body = new TextEncoder().encode(text);
  const out = new ArrayBuffer(20 + body.length);
  const view = new DataView(out);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, out.byteLength, true);
  view.setUint32(12, body.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(out, 20).set(body);
  return out;
}

describe("isVrm", () => {
  it("knows a person (VRM 0 or 1) from anything else", () => {
    expect(isVrm(glb({ asset: { version: "2.0" }, extensionsUsed: ["VRMC_vrm", "VRMC_springBone"] }))).toBe(true);
    expect(isVrm(glb({ asset: { version: "2.0" }, extensionsUsed: ["KHR_materials_unlit", "VRM"] }))).toBe(true);
    expect(isVrm(glb({ asset: { version: "2.0" }, extensionsUsed: ["EXT_meshopt_compression"] }))).toBe(false);
    expect(isVrm(glb({ asset: { version: "2.0" } }))).toBe(false);
    expect(isVrm(new TextEncoder().encode("not a model at all").buffer as ArrayBuffer)).toBe(false);
  });
});
