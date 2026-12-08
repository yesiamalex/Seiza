/**
 * Fewer draws for the same avatar. A VRoid export cuts each mesh into many
 * small parts (primitives) that share one set of vertices and mostly the
 * same few materials: Seiza's built-in avatars have 67 to 131 parts for 14
 * to 17 materials. Every part is its own draw on the GPU (and an outlined
 * one is drawn twice), so two avatars on screen cost hundreds of draws.
 *
 * This joins the parts of a mesh that share a material, vertices, blend
 * shapes, and how they're drawn into one: only their triangle lists are put
 * end to end. Nothing else in the file changes, so the rig, expressions
 * (which point at meshes, not parts), spring bones and materials are
 * untouched; the triangles are the same, in the same order.
 *
 * Done on the file's bytes as it's loaded (selfAvatar.ts's parseVrm, and the
 * train's), so it helps every avatar, already uploaded ones too. Anything it
 * doesn't expect (compressed geometry, parts without a triangle list, a
 * layout it can't read) is left exactly as it was, and any error returns
 * the file unchanged.
 */
import { readGlb, writeGlb, type GltfJson } from "./import/glbContainer";

interface Primitive {
  attributes: Record<string, number>;
  indices?: number;
  material?: number;
  mode?: number;
  targets?: Record<string, number>[];
  extensions?: Record<string, unknown>;
  [key: string]: unknown;
}
interface Accessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
  sparse?: unknown;
  [key: string]: unknown;
}
interface BufferView {
  buffer?: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
  target?: number;
}
interface Json extends GltfJson {
  meshes?: { primitives: Primitive[] }[];
  accessors?: Accessor[];
  bufferViews?: BufferView[];
  buffers?: { byteLength: number; uri?: string }[];
}

const UNSIGNED_BYTE = 5121;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;

function readIndices(json: Json, bin: Uint8Array, index: number): Uint32Array | null {
  const accessor = json.accessors?.[index];
  if (!accessor || accessor.sparse || accessor.type !== "SCALAR" || accessor.bufferView === undefined) return null;
  const view = json.bufferViews?.[accessor.bufferView];
  if (!view || (view.buffer ?? 0) !== 0 || view.byteStride) return null;
  const start = bin.byteOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const size = accessor.componentType === UNSIGNED_INT ? 4 : accessor.componentType === UNSIGNED_SHORT ? 2 : accessor.componentType === UNSIGNED_BYTE ? 1 : 0;
  if (!size || (accessor.byteOffset ?? 0) + accessor.count * size > view.byteLength) return null;
  const data = new DataView(bin.buffer, start, accessor.count * size);
  const out = new Uint32Array(accessor.count);
  for (let i = 0; i < accessor.count; i++) out[i] = size === 4 ? data.getUint32(i * 4, true) : size === 2 ? data.getUint16(i * 2, true) : data.getUint8(i);
  return out;
}

/** How a part is drawn and from what: parts alike in all of it can be one. */
function keyOf(p: Primitive): string | null {
  if (p.indices === undefined || (p.mode ?? 4) !== 4 || p.extensions) return null;
  return JSON.stringify([p.material ?? -1, p.attributes, p.targets ?? [], p.extras ?? null]);
}

/** The file with each mesh's like parts joined; the same bytes if nothing joins (or anything's unexpected). */
export function joinPrimitives(bytes: ArrayBuffer): { bytes: ArrayBuffer; before: number; after: number } {
  try {
    const { json: raw, bin } = readGlb(new Uint8Array(bytes));
    const json = raw as Json;
    const used = json.extensionsUsed ?? [];
    if (!bin || !json.meshes || (json.buffers ?? []).length !== 1 || json.buffers?.[0]?.uri || used.includes("KHR_draco_mesh_compression") || used.includes("EXT_meshopt_compression")) {
      return { bytes, before: 0, after: 0 };
    }
    let before = 0;
    let after = 0;
    const added: Uint8Array[] = [];
    let binLength = bin.byteLength;
    for (const mesh of json.meshes) {
      before += mesh.primitives.length;
      const groups = new Map<string, Primitive[]>();
      const order: (string | Primitive)[] = [];
      for (const p of mesh.primitives) {
        const key = keyOf(p);
        if (key === null) {
          order.push(p);
          continue;
        }
        if (!groups.has(key)) {
          groups.set(key, []);
          order.push(key);
        }
        groups.get(key)!.push(p);
      }
      const primitives: Primitive[] = [];
      for (const entry of order) {
        if (typeof entry !== "string") {
          primitives.push(entry);
          continue;
        }
        const parts = groups.get(entry)!;
        if (parts.length === 1) {
          primitives.push(parts[0]);
          continue;
        }
        const lists = parts.map((p) => readIndices(json, bin, p.indices!));
        if (lists.some((l) => !l)) {
          primitives.push(...parts);
          continue;
        }
        const count = lists.reduce((n, l) => n + l!.length, 0);
        let max = 0;
        for (const l of lists) for (const i of l!) if (i > max) max = i;
        const wide = max > 65535;
        const data = wide ? new Uint32Array(count) : new Uint16Array(count);
        let at = 0;
        for (const l of lists) {
          data.set(l!, at);
          at += l!.length;
        }
        const raw = new Uint8Array(data.buffer);
        const pad = (4 - (binLength % 4)) % 4;
        if (pad) added.push(new Uint8Array(pad));
        binLength += pad;
        json.bufferViews!.push({ buffer: 0, byteOffset: binLength, byteLength: raw.byteLength, target: 34963 });
        json.accessors!.push({ bufferView: json.bufferViews!.length - 1, componentType: wide ? UNSIGNED_INT : UNSIGNED_SHORT, count, type: "SCALAR" });
        added.push(raw);
        binLength += raw.byteLength;
        primitives.push({ ...parts[0], indices: json.accessors!.length - 1 });
      }
      mesh.primitives = primitives;
      after += primitives.length;
    }
    if (after === before) return { bytes, before, after };
    const out = new Uint8Array(binLength);
    out.set(bin, 0);
    let at = bin.byteLength;
    for (const chunk of added) {
      out.set(chunk, at);
      at += chunk.byteLength;
    }
    json.buffers![0].byteLength = binLength;
    const glb = writeGlb(json, out);
    return { bytes: glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), before, after };
  } catch {
    return { bytes, before: 0, after: 0 };
  }
}

/**
 * The joined file, worked out once per download: your avatar's bytes are
 * shared (vrmBytes.ts) by the join screen's preview, the train and the
 * world, so the join (about 10 ms for a built-in avatar) is done for the
 * first and handed on to the rest. The train gets the joined file, and
 * its own check finds nothing left to join (under a millisecond).
 */
const joined = new WeakMap<ArrayBuffer, ArrayBuffer>();
export function joinedOnce(bytes: ArrayBuffer): ArrayBuffer {
  let out = joined.get(bytes);
  if (!out) {
    out = joinPrimitives(bytes).bytes;
    joined.set(bytes, out);
    joined.set(out, out);
  }
  return out;
}
