import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Keeps local-only test models out of every build.
 *
 * `public/__poselab/` holds VRM files for the local pose lab, some of which
 * may not be redistributed. The folder is gitignored, but Vite copies all of
 * `public/` into `dist/`, so a deploy from this machine would have served
 * them publicly. The dev server still serves the folder, so the pose lab
 * keeps working.
 */
function excludeLocalOnlyAssets(): Plugin {
  return {
    name: "seiza-exclude-local-only-assets",
    apply: "build",
    closeBundle() {
      rmSync(resolve(__dirname, "dist/__poselab"), { recursive: true, force: true });
    },
  };
}

/**
 * Serves a separate world's files in development, as its build.mjs does in
 * a build: /worlds/<id>/... from worlds/<id>/world/... (its world.json, and
 * any pictures it ships). So `VITE_SEIZA_WORLD_ID=seisugbo npm run dev`
 * runs that world with hot reload. Files in public/worlds/ win, as before.
 */
function serveWorldFolders(): Plugin {
  const types: Record<string, string> = { ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
  return {
    name: "seiza-serve-world-folders",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = req.url?.split("?")[0].match(/^\/worlds\/([a-z0-9-]+)\/(.+)$/);
        if (!match || match[2].includes("..")) return next();
        const file = resolve(__dirname, "worlds", match[1], "world", match[2]);
        if (!existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
        res.end(readFileSync(file));
      });
    },
  };
}

/**
 * Makes Seiza installable as an app, straight from the browser (a phone's
 * home screen, a computer's apps; the join screen's Install button, in
 * src/ui/install.ts): a web app manifest, named and drawn for the world
 * being built.
 *
 * A world's build (worlds/<id>/build.mjs) runs this build with
 * VITE_SEIZA_WORLD_ID set, so installing Seizora gives "Seizora" with its
 * own icon; Seiza's default world is "Seiza". The icons are pictures drawn
 * once and committed (scripts/app-icons.mjs), so a build only copies them.
 * No service worker: the app needs the network for its rooms anyway, and a
 * cached old version is the classic way an installed web app breaks after
 * a deploy.
 */
function appManifest(): Plugin {
  const worldId = process.env.VITE_SEIZA_WORLD_ID || "default";
  const worldDir = worldId === "default" ? resolve(__dirname, "public", "worlds", "default") : resolve(__dirname, "worlds", worldId, "world");
  const iconDir = worldId === "default" ? null : resolve(__dirname, "worlds", worldId, "icons");
  const manifest = () => {
    let displayName = "Seiza";
    try {
      displayName = JSON.parse(readFileSync(resolve(worldDir, "world.json"), "utf8")).displayName ?? displayName;
    } catch {
      // No world config here: Seiza's name.
    }
    // "Seizora — Solar Futures Lab": the name before the dash, under an icon.
    const short = worldId === "default" ? "Seiza" : displayName.split(" — ")[0];
    const icon = (src: string, sizes: string, purpose: string) => ({ src, sizes, type: "image/png", purpose });
    return JSON.stringify(
      {
        id: "/",
        name: worldId === "default" ? "Seiza" : displayName,
        short_name: short,
        description: "Meet as avatars in shared 3D worlds, on a phone, a laptop, or a VR headset.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "any",
        background_color: "#111111",
        theme_color: "#111111",
        icons: [icon("/icons/app-192.png", "192x192", "any"), icon("/icons/app-512.png", "512x512", "any"), icon("/icons/app-maskable-512.png", "512x512", "maskable")],
      },
      null,
      2
    );
  };
  return {
    name: "seiza-app-manifest",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0];
        if (path === "/manifest.webmanifest") {
          res.setHeader("Content-Type", "application/manifest+json");
          res.end(manifest());
          return;
        }
        // A world's own icons over Seiza's, as in its build.
        const icon = path?.match(/^\/icons\/([a-z0-9-]+\.png)$/)?.[1];
        if (icon && iconDir && existsSync(resolve(iconDir, icon))) {
          res.setHeader("Content-Type", "image/png");
          res.end(readFileSync(resolve(iconDir, icon)));
          return;
        }
        next();
      });
    },
    writeBundle(options) {
      const out = options.dir ?? resolve(__dirname, "dist");
      writeFileSync(resolve(out, "manifest.webmanifest"), manifest());
      if (iconDir && existsSync(iconDir)) {
        mkdirSync(resolve(out, "icons"), { recursive: true });
        for (const file of readdirSync(iconDir)) copyFileSync(resolve(iconDir, file), resolve(out, "icons", file));
      }
    },
  };
}

// Static frontend dev server only. The Worker (worker/index.ts, which
// also hosts the room server as a bound Durable Object — worker/room.ts)
// runs separately via `npm run worker:dev` — see DOCS.md's "Local
// development" section.
export default defineConfig({
  plugins: [react(), excludeLocalOnlyAssets(), serveWorldFolders(), appManifest()],
  build: {
    outDir: "dist",
    sourcemap: true,
  },
  server: {
    port: 5173,
    proxy: {
      "/api": { target: "http://127.0.0.1:8787", changeOrigin: true },
      "/rooms": { target: "ws://127.0.0.1:8787", ws: true, changeOrigin: true },
    },
  },
});
