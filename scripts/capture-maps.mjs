// The admin page's overhead maps (admin/public/maps/): each world rendered
// straight down from its own 3D scene, roofs cut away (src/admin/Overhead.tsx),
// for the heatmap to sit on. Run it again when a world's ground changes.
//
//   node scripts/capture-maps.mjs              every world below
//   node scripts/capture-maps.mjs seishore     just these
//
// It starts Vite for each world in turn and opens it in a headless browser
// (Chrome or Edge; set SEIZA_BROWSER to its path if it isn't found). Midday,
// clear, summer, so every map looks alike whatever the day. Writes
// <world>.webp and maps.json (the ground each covers, in metres).
import { spawn, execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "admin", "public", "maps");

/** The ground each map covers (minX, minZ, maxX, maxZ, metres; north is −Z),
 *  pixels a metre, and where to stand while it draws (things far from you
 *  can be hidden, so somewhere central). */
const BUILT_IN = { bounds: [-88, -46, 62, 192], ppm: 6, at: [-10, 0, 40] };
const CAMPUS = { bounds: [-130, -182, 409, 202], ppm: 4, at: [66, 0.2, 0] };
const WORLDS = {
  default: BUILT_IN,
  seizora: BUILT_IN,
  seizorai: BUILT_IN,
  seilaya: BUILT_IN,
  seisugbo: { ...BUILT_IN, at: [5, 0, 50] },
  tulay: BUILT_IN,
  seishore: { ...BUILT_IN, at: [-15, 0, 55] },
  seiou: CAMPUS,
  seinag: CAMPUS,
  iscolab: { bounds: [-24, -18, 72, 28], ppm: 14, at: [34, 0, 12] },
  moon: { bounds: [-116, -116, 116, 116], ppm: 5, at: [0, 0, 14] },
};
const PORT = 5199;
const CDP_PORT = 9335;
/** How long a world gets to load before it's drawn. */
const SETTLE_MS = 60_000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function browserPath() {
  const candidates = [
    process.env.SEIZA_BROWSER,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ];
  const found = candidates.find((p) => p && existsSync(p));
  if (!found) throw new Error("No Chrome or Edge found: set SEIZA_BROWSER to one.");
  return found;
}

function stop(child) {
  if (!child || child.exitCode !== null) return;
  try {
    if (process.platform === "win32") execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore" });
    else process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill();
  }
}

async function waitFor(url, tries = 90) {
  for (let i = 0; i < tries; i++) {
    try {
      if ((await fetch(url)).ok) return true;
    } catch {
      // Not up yet.
    }
    await sleep(1000);
  }
  return false;
}

async function capture(id, { bounds, ppm, at }) {
  const vite = spawn(`npx vite --port ${PORT} --strictPort`, {
    cwd: ROOT,
    env: { ...process.env, VITE_SEIZA_WORLD_ID: id },
    stdio: "ignore",
    shell: true,
    detached: process.platform !== "win32",
  });
  const profile = join(tmpdir(), "seiza-map-capture");
  let browser = null;
  try {
    if (!(await waitFor(`http://localhost:${PORT}/`))) throw new Error("Vite didn't start");
    mkdirSync(profile, { recursive: true });
    browser = spawn(browserPath(), [
      "--headless=new", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, "--window-size=1280,800",
      "--ignore-gpu-blocklist", "--disable-renderer-backgrounding", "--disable-background-timer-throttling",
      "--disable-backgrounding-occluded-windows", "--disable-extensions", "about:blank",
    ], { stdio: "ignore" });
    let targets = null;
    for (let i = 0; i < 60 && !targets; i++) {
      try {
        targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json`)).json();
      } catch {
        await sleep(250);
      }
    }
    const page = targets?.find((t) => t.type === "page");
    if (!page) throw new Error("The browser didn't start");
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r));
    let next = 0;
    const pending = new Map();
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) {
        pending.get(m.id)(m);
        pending.delete(m.id);
      }
    });
    const send = (method, params = {}) => new Promise((r) => { const n = ++next; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.result?.value;
    await send("Page.enable");
    await send("Emulation.setFocusEmulationEnabled", { enabled: true });
    const query = new URLSearchParams({
      overhead: bounds.join(","), ppm: String(ppm), at: [...at, 0].join(","),
      skyHour: "11", skyWeather: "clear", skySeason: "summer",
    });
    await send("Page.navigate", { url: `http://localhost:${PORT}/?${query}` });
    await sleep(SETTLE_MS);
    await evaluate("window.__mapGo = true");
    let map = null;
    for (let i = 0; i < 120 && !map; i++) {
      await sleep(250);
      map = await evaluate("window.__map || null");
    }
    const report = await evaluate("window.__mapReport || ''");
    ws.close();
    if (!map) throw new Error(`no map (${report})`);
    writeFileSync(join(OUT, `${id}.webp`), Buffer.from(map.split(",")[1], "base64"));
    console.log(`${id}: ${report}`);
    const [minX, minZ, maxX, maxZ] = bounds;
    return { file: `${id}.webp`, minX, minZ, maxX, maxZ, ppm };
  } finally {
    stop(browser);
    stop(vite);
    await sleep(1500);
    rmSync(profile, { recursive: true, force: true });
  }
}

const wanted = process.argv.slice(2);
const ids = wanted.length ? wanted : Object.keys(WORLDS);
mkdirSync(OUT, { recursive: true });
const manifestPath = join(OUT, "maps.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
for (const id of ids) {
  if (!WORLDS[id]) {
    console.log(`${id}: not a world here (${Object.keys(WORLDS).join(", ")})`);
    continue;
  }
  try {
    manifest[id] = await capture(id, WORLDS[id]);
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  } catch (error) {
    console.log(`${id}: ${error.message}`);
  }
}
