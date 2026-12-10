// Draws the installable app's icons (the web app manifest's, and the iOS
// home screen's) from each world's favicon.svg:
//
//   node scripts/app-icons.mjs
//
// Seiza's go in public/icons/, a world's in worlds/<id>/icons/, and they're
// committed: a build only copies them and writes the manifest (vite.config.ts,
// appManifest), so deploying needs nothing that draws pictures. Run this
// again after changing a favicon.
//
// Each set: 192 and 512 px as drawn; a 512 px "maskable" one, the picture
// shrunk into the middle of a square of its sky's colour, since Android
// crops an app icon to a circle or a rounded square (the outer fifth can
// go); and a 180 px one for an iPhone's home screen, square, since iOS
// rounds the corners itself (and shows transparency as black).
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const sets = [{ svg: join(ROOT, "public", "favicon.svg"), out: join(ROOT, "public", "icons") }];
for (const id of readdirSync(join(ROOT, "worlds"))) {
  const svg = join(ROOT, "worlds", id, "favicon.svg");
  if (existsSync(svg)) sets.push({ svg, out: join(ROOT, "worlds", id, "icons") });
}

const png = (image) => image.png({ compressionLevel: 9, palette: true, quality: 90, effort: 10 });

/** The favicon without its rounded corners (each draws itself inside a
 *  64 px frame with a 15 px corner): for the icons a device rounds itself. */
const square = (svg) => Buffer.from(svg.toString("utf8").replace('<rect width="64" height="64" rx="15"/>', '<rect width="64" height="64"/>'));

/** The average colour of the picture's top row: its sky, for a backing. */
async function skyColour(svg) {
  const { data, info } = await sharp(svg, { density: 300 }).resize(64, 64).flatten({ background: "#111111" }).raw().toBuffer({ resolveWithObject: true });
  let r = 0, g = 0, b = 0;
  for (let x = 0; x < info.width; x++) {
    r += data[x * info.channels];
    g += data[x * info.channels + 1];
    b += data[x * info.channels + 2];
  }
  return { r: Math.round(r / info.width), g: Math.round(g / info.width), b: Math.round(b / info.width) };
}

for (const { svg, out } of sets) {
  mkdirSync(out, { recursive: true });
  const source = readFileSync(svg);
  const full = square(source);
  if (full.equals(source)) console.warn(`${svg}: no rounded frame found; the iPhone icon keeps its corners.`);
  // Drawn large, then scaled down: sharper than drawing at each size.
  const drawn = (size, from = source) => sharp(from, { density: Math.ceil((72 * size) / 64) * 2 }).resize(size, size);
  const edge = await skyColour(full);
  await png(drawn(192)).toFile(join(out, "app-192.png"));
  await png(drawn(512)).toFile(join(out, "app-512.png"));
  const inner = await drawn(400).png().toBuffer();
  await png(sharp({ create: { width: 512, height: 512, channels: 4, background: { ...edge, alpha: 1 } } }).composite([{ input: inner, gravity: "centre" }])).toFile(join(out, "app-maskable-512.png"));
  await png(drawn(180, full).flatten({ background: edge })).toFile(join(out, "apple-touch-icon.png"));
  console.log(`${out.replace(ROOT, ".")}  sky rgb(${edge.r}, ${edge.g}, ${edge.b})`);
}
