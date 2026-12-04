// Shrinks the instrument models (THIRD_PARTY_ASSETS.md) the way the worlds'
// own models are (worlds/seiou/scripts/build-campus.mjs): duplicates
// merged, vertices welded, textures to WebP at most 512 px, everything
// joined into as few meshes as it can be, quantized, and meshopt-compressed
// (three.js decodes it; src/addons/band/instrumentModels.ts sets the decoder).
//
//   node scripts/optimize-instruments.mjs <source.glb> <name>
//
// writes public/models/instruments/<name>.glb. Keep the originals outside
// the repository; only the optimized files are committed.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTTextureWebP } from "@gltf-transform/extensions";
import { dedup, flatten, join as joinMeshes, meshopt, prune, quantize, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const [source, name] = process.argv.slice(2);
if (!source || !name || !/^[a-z0-9-]+$/.test(name)) {
  console.error("Usage: node scripts/optimize-instruments.mjs <source.glb> <name>");
  process.exit(1);
}
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(source);
const before = (await io.writeBinary(doc)).length;
await doc.transform(dedup(), prune(), weld());
// Textures to WebP, at most 512 px. One that's already small (a flat-colour
// atlas, a few KB) is kept as it is: there's nothing to gain, and sharp's
// colour-space step fails on some here. Done here rather than with
// textureCompress() for the same reason.
let webp = false;
for (const texture of doc.getRoot().listTextures()) {
  const image = texture.getImage();
  if (!image) continue;
  const { width = 0, height = 0 } = await sharp(Buffer.from(image)).metadata();
  if (image.length < 64 * 1024 && Math.max(width, height) <= 512) continue;
  const out = await sharp(Buffer.from(image)).resize(512, 512, { fit: "inside", withoutEnlargement: true }).ensureAlpha().webp({ quality: 85 }).toBuffer();
  texture.setImage(new Uint8Array(out)).setMimeType("image/webp").setURI("");
  webp = true;
}
if (webp) doc.createExtension(EXTTextureWebP).setRequired(true);
await doc.transform(
  flatten(),
  joinMeshes({ keepNamed: false }),
  weld(),
  prune(),
  quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
  meshopt({ encoder: MeshoptEncoder, level: "medium" })
);
const glb = await io.writeBinary(doc);
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "models", "instruments", `${name}.glb`);
writeFileSync(out, glb);
console.log(`${name}.glb: ${(before / 1024).toFixed(0)} KB -> ${(glb.length / 1024).toFixed(0)} KB`);
