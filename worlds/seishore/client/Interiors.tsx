// What's on the konbini's shelves, in its fridges, on its walls: drawn once
// on canvases and laid over the plain shelves (Town.tsx builds them), so a
// shelf reads as onigiri, sandwiches, bento, cup noodles and snacks, a
// fridge as rows of bottles and cans behind glass, the magazine rack as
// covers; the brand's stripes round the walls, its sale posters, and the
// hot case by the register, lit, with karaage in it.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { canvasTexture, noRaycast } from "../../seisugbo/client/kit";
import { COUNTER, FRIDGES, GONDOLAS, KONBINI, KONBINI_HEIGHT, MAGAZINES, Y, frontOf } from "./plan";

const FONT = "system-ui, sans-serif";
type Ctx = CanvasRenderingContext2D;

function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/** One shelf face: four rows of goods, each row its kind, a price strip under each. */
function shelfTexture(side: number) {
  return canvasTexture(
    1024,
    384,
    (ctx: Ctx, w, h) => {
    const r = seeded(17 + side * 31);
    ctx.fillStyle = "#f1f2f0";
    ctx.fillRect(0, 0, w, h);
    const rowH = h / 4;
    const kinds = side % 2 ? ["onigiri", "sandwich", "bento", "sweets"] : ["noodles", "chips", "bread", "candy"];
    kinds.forEach((kind, row) => {
      const top = row * rowH;
      // The shelf's lip and its yellow price strip.
      ctx.fillStyle = "#d9dbd8";
      ctx.fillRect(0, top + rowH - 18, w, 18);
      ctx.fillStyle = "#ffe14d";
      ctx.fillRect(0, top + rowH - 14, w, 10);
      for (let x = 30; x < w; x += 128) {
        ctx.fillStyle = "#c8302b";
        ctx.font = `800 9px ${FONT}`;
        ctx.fillText(`¥${[128, 150, 198, 240, 298][Math.floor(r() * 5)]}`, x, top + rowH - 6);
      }
      const n = kind === "bento" ? 6 : kind === "noodles" ? 9 : 11;
      const slot = w / n;
      for (let i = 0; i < n; i++) {
        const x = i * slot + slot * 0.1;
        const iw = slot * 0.8;
        const base = top + rowH - 20;
        ctx.save();
        if (kind === "onigiri") {
          ctx.fillStyle = "#fbfbf7";
          ctx.beginPath();
          ctx.moveTo(x + iw / 2, base - 62);
          ctx.lineTo(x + iw, base);
          ctx.lineTo(x, base);
          ctx.fill();
          ctx.fillStyle = "#1f2a1f";
          ctx.fillRect(x + iw * 0.28, base - 26, iw * 0.44, 26);
          ctx.fillStyle = ["#e94f3d", "#3d8fd9", "#57b36a", "#f08a3c"][i % 4];
          ctx.fillRect(x + iw * 0.3, base - 40, iw * 0.4, 8);
        } else if (kind === "sandwich") {
          ctx.fillStyle = "#e9d9a6";
          ctx.beginPath();
          ctx.moveTo(x, base);
          ctx.lineTo(x + iw, base);
          ctx.lineTo(x + iw, base - 58);
          ctx.fill();
          ctx.fillStyle = ["#f2c14e", "#57b36a", "#e94f3d"][i % 3];
          ctx.fillRect(x + iw * 0.55, base - 26, iw * 0.42, 8);
          ctx.strokeStyle = "rgba(255,255,255,0.7)";
          ctx.strokeRect(x, base - 58, iw, 58);
        } else if (kind === "bento") {
          ctx.fillStyle = "#1d1d1d";
          ctx.fillRect(x, base - 46, iw, 46);
          const fills = ["#f4f2ec", "#c8572f", "#57b36a", "#f2c14e", "#e94f3d"];
          for (let c = 0; c < 4; c++) {
            ctx.fillStyle = fills[(c + i) % fills.length];
            ctx.fillRect(x + 4 + (c % 2) * (iw / 2 - 2), base - 42 + Math.floor(c / 2) * 20, iw / 2 - 6, 18);
          }
        } else if (kind === "noodles") {
          ctx.fillStyle = ["#e94f3d", "#f2c14e", "#3d8fd9"][i % 3];
          ctx.beginPath();
          ctx.moveTo(x + iw * 0.1, base);
          ctx.lineTo(x + iw * 0.9, base);
          ctx.lineTo(x + iw, base - 70);
          ctx.lineTo(x, base - 70);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x, base - 76, iw, 8);
          ctx.fillStyle = "#1d1d1d";
          ctx.font = `800 16px ${FONT}`;
          ctx.fillText("麺", x + iw / 2 - 8, base - 34);
        } else if (kind === "chips") {
          ctx.fillStyle = ["#f08a3c", "#57b36a", "#9b59b6", "#e94f3d"][i % 4];
          ctx.beginPath();
          ctx.ellipse(x + iw / 2, base - 36, iw / 2, 36, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.8)";
          ctx.fillRect(x + iw * 0.2, base - 44, iw * 0.6, 10);
        } else if (kind === "bread") {
          ctx.fillStyle = "#d9a35a";
          ctx.beginPath();
          ctx.ellipse(x + iw / 2, base - 24, iw / 2, 24, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.6)";
          ctx.strokeRect(x, base - 52, iw, 52);
        } else {
          ctx.fillStyle = ["#e94f3d", "#3d8fd9", "#f2c14e", "#ff8ac0"][i % 4];
          ctx.fillRect(x, base - 40, iw, 40);
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(x + iw / 2, base - 20, iw * 0.18, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    });
  },
    // Repeated along the shelf: goods their own size, not stretched to its length.
    [2.6, 1]
  );
}

/** A fridge's shelves: bottles and cans, five rows, behind glass. */
function fridgeTexture() {
  return canvasTexture(1024, 512, (ctx: Ctx, w, h) => {
    ctx.fillStyle = "#dfe8ee";
    ctx.fillRect(0, 0, w, h);
    const rows = 5;
    const rowH = h / rows;
    const drinks: [string, string, string][] = [
      ["#2f8f4a", "#e8f2e3", "お茶"],
      ["#3d8fd9", "#e3f0fa", "水"],
      ["#c8302b", "#f7e6e4", "C"],
      ["#5a3a22", "#f2e6da", "珈琲"],
      ["#f2c14e", "#fff6d8", "ス"],
      ["#7ac4e8", "#ffffff", "ポ"],
    ];
    for (let row = 0; row < rows; row++) {
      const top = row * rowH;
      ctx.fillStyle = "#b9c2c8";
      ctx.fillRect(0, top + rowH - 8, w, 8);
      const can = row % 2 === 1;
      const n = can ? 26 : 20;
      for (let i = 0; i < n; i++) {
        const [cap, body, label] = drinks[(i + row * 2) % drinks.length];
        const bw = w / n;
        const x = i * bw + bw * 0.15;
        const iw = bw * 0.7;
        const base = top + rowH - 8;
        if (can) {
          ctx.fillStyle = cap;
          ctx.fillRect(x, base - 54, iw, 54);
          ctx.fillStyle = "rgba(255,255,255,0.35)";
          ctx.fillRect(x + iw * 0.15, base - 50, iw * 0.15, 46);
        } else {
          ctx.fillStyle = body;
          ctx.fillRect(x, base - 76, iw, 64);
          ctx.fillStyle = cap;
          ctx.fillRect(x + iw * 0.3, base - 90, iw * 0.4, 14);
          ctx.fillRect(x, base - 50, iw, 20);
          ctx.fillStyle = "#ffffff";
          ctx.font = `800 12px ${FONT}`;
          ctx.fillText(label, x + 2, base - 36);
        }
      }
    }
  });
}

/** The magazine rack's covers, a row of them side by side: a masthead,
 *  a cover picture (a figure against a colour), cover lines, the price
 *  and a barcode. `back` draws the other faces, the ones the window sees:
 *  back-cover ads and the spines' colours. */
function magazineTexture(seed: number, back = false) {
  return canvasTexture(1024, 160, (ctx: Ctx, w, h) => {
    const r = seeded(seed);
    const n = 11;
    const titles = ["週刊", "MONTH", "旅", "JUMP", "食", "CAR", "ゲーム", "FASHION", "釣り", "SPORTS"];
    const colors = ["#e94f3d", "#3d8fd9", "#f2c14e", "#1d1d1d", "#ff8ac0", "#57b36a", "#8a5cd0", "#f08a3c"];
    ctx.fillStyle = "#cfd2d0";
    ctx.fillRect(0, 0, w, h);
    for (let k = 0; k < n; k++) {
      const x = (k * w) / n + 4;
      const cw = w / n - 8;
      const color = colors[Math.floor(r() * colors.length)];
      const y0 = 6 + Math.floor(r() * 6);
      const ch = h - y0 - 4;
      // A thinner one behind, peeking out: the stack has depth.
      ctx.fillStyle = colors[Math.floor(r() * colors.length)];
      ctx.fillRect(x + 3, y0 - 4, cw, ch);
      if (back) {
        // A back cover: an ad, a product on white, a logo strip.
        ctx.fillStyle = "#f7f5ef";
        ctx.fillRect(x, y0, cw, ch);
        ctx.fillStyle = color;
        ctx.fillRect(x, y0 + ch - 22, cw, 22);
        ctx.beginPath();
        ctx.arc(x + cw / 2, y0 + ch * 0.42, cw * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = `800 11px ${FONT}`;
        ctx.fillText(["NEW", "SALE", "¥980", "ドリンク", "CM"][k % 5], x + 6, y0 + ch - 7);
        continue;
      }
      const sky = ctx.createLinearGradient(0, y0, 0, y0 + ch);
      sky.addColorStop(0, `hsl(${Math.floor(r() * 360)}, 55%, 72%)`);
      sky.addColorStop(1, `hsl(${Math.floor(r() * 360)}, 45%, 48%)`);
      ctx.fillStyle = sky;
      ctx.fillRect(x, y0, cw, ch);
      // The cover star: a head and shoulders.
      ctx.fillStyle = ["#f3d2b5", "#d9a982", "#ffe0c8"][k % 3];
      ctx.beginPath();
      ctx.arc(x + cw * 0.55, y0 + ch * 0.5, cw * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colors[(k + 3) % colors.length];
      ctx.beginPath();
      ctx.ellipse(x + cw * 0.55, y0 + ch * 0.95, cw * 0.36, ch * 0.3, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#2a1d17";
      ctx.beginPath();
      ctx.arc(x + cw * 0.55, y0 + ch * 0.45, cw * 0.18, Math.PI, 0);
      ctx.fill();
      // The masthead, across the top.
      ctx.fillStyle = color;
      ctx.fillRect(x, y0, cw, 26);
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 17px ${FONT}`;
      ctx.fillText(titles[k % titles.length], x + 5, y0 + 20);
      // Cover lines down the side, the price and a barcode at the foot.
      for (let l = 0; l < 3; l++) {
        ctx.fillStyle = l === 1 ? "#ffe14d" : "#ffffff";
        ctx.fillRect(x + 5, y0 + 34 + l * 14, cw * (0.25 + r() * 0.2), 6);
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x + cw - 30, y0 + ch - 18, 26, 14);
      ctx.fillStyle = "#1d1d1d";
      for (let b = 0; b < 9; b++) ctx.fillRect(x + cw - 28 + b * 2.6, y0 + ch - 16, b % 3 ? 1 : 1.8, 10);
      ctx.fillStyle = "#c8302b";
      ctx.font = `800 10px ${FONT}`;
      ctx.fillText(`¥${[390, 480, 550, 680][Math.floor(r() * 4)]}`, x + 5, y0 + ch - 6);
    }
  });
}

/** A sale poster: a bold line and a price. */
function posterTexture(line: string, price: string, color: string) {
  return canvasTexture(256, 360, (ctx: Ctx, w, h) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, 90);
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 34px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("SALE", w / 2, 60);
    ctx.fillStyle = "#1d1d1d";
    ctx.font = `900 40px ${FONT}`;
    ctx.fillText(line, w / 2, 170);
    ctx.fillStyle = color;
    ctx.font = `900 56px ${FONT}`;
    ctx.fillText(price, w / 2, 270);
  });
}

/** The brand's stripes, round the walls under the ceiling. */
function stripeTexture() {
  return canvasTexture(256, 64, (ctx: Ctx, w, h) => {
    for (const [y, hh, c] of [
      [0, 22, "#2f6fd0"],
      [22, 20, "#ffffff"],
      [42, 12, "#57b36a"],
      [54, 10, "#f08a3c"],
    ] as const) {
      ctx.fillStyle = c;
      ctx.fillRect(0, y, w, hh);
    }
  });
}

export function KonbiniDressing() {
  const tex = useMemo(
    () => ({
      shelves: [0, 1, 2, 3].map(shelfTexture),
      fridge: fridgeTexture(),
      mags: [magazineTexture(5), magazineTexture(23)],
      backs: magazineTexture(41, true),
      stripe: stripeTexture(),
      posters: [posterTexture("おにぎり", "¥100", "#e94f3d"), posterTexture("からあげ", "¥198", "#f08a3c"), posterTexture("新発売", "NEW", "#2f6fd0")],
    }),
    []
  );
  const mats = useMemo(
    () => ({
      shelves: tex.shelves.map((t) => new THREE.MeshLambertMaterial({ map: t })),
      fridge: new THREE.MeshBasicMaterial({ map: tex.fridge, toneMapped: false }),
      glass: new THREE.MeshPhongMaterial({ color: "#dff4ff", transparent: true, opacity: 0.18, shininess: 100, depthWrite: false }),
      mags: tex.mags.map((t) => new THREE.MeshLambertMaterial({ map: t })),
      backs: new THREE.MeshLambertMaterial({ map: tex.backs }),
      ledge: new THREE.MeshLambertMaterial({ color: "#b9bdbf" }),
      stripe: new THREE.MeshLambertMaterial({ map: tex.stripe }),
      posters: tex.posters.map((t) => new THREE.MeshLambertMaterial({ map: t })),
      frame: new THREE.MeshLambertMaterial({ color: "#9aa3aa" }),
      hot: new THREE.MeshBasicMaterial({ color: "#ffb35a", toneMapped: false }),
      karaage: new THREE.MeshLambertMaterial({ color: "#b5651d", emissive: new THREE.Color("#3a1a05") }),
    }),
    [tex]
  );
  useEffect(
    () => () => {
      [...tex.shelves, tex.fridge, ...tex.mags, tex.backs, tex.stripe, ...tex.posters].forEach((t) => t.dispose());
      Object.values(mats).flat().forEach((m) => (m as THREE.Material).dispose());
    },
    [tex, mats]
  );
  const f = frontOf(KONBINI);
  const nav = { navIgnore: true };
  const fw = FRIDGES.x1 - FRIDGES.x0 - 0.1;
  return (
    <group>
      {/* The goods, on both faces of each shelf. */}
      {GONDOLAS.flatMap((g, gi) =>
        [-1, 1].map((side) => (
          <mesh
            key={`${gi}${side}`}
            position={[(g.x0 + g.x1) / 2 + side * ((g.x1 - g.x0) / 2 + 0.005), Y + 0.75, (g.z0 + g.z1) / 2]}
            rotation={[0, side * (Math.PI / 2), 0]}
            material={mats.shelves[gi * 2 + (side > 0 ? 1 : 0)]}
            raycast={noRaycast}
            userData={nav}
          >
            <planeGeometry args={[g.z1 - g.z0 - 0.2, 1.2]} />
          </mesh>
        ))
      )}
      {/* The fridges: their drinks, lit, behind glass doors in steel frames. */}
      <mesh position={[(FRIDGES.x0 + FRIDGES.x1) / 2, Y + 1.05, FRIDGES.z1 + 0.012]} material={mats.fridge} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[fw, 1.8]} />
      </mesh>
      <mesh position={[(FRIDGES.x0 + FRIDGES.x1) / 2, Y + 1.05, FRIDGES.z1 + 0.04]} material={mats.glass} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[fw, 1.8]} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[FRIDGES.x0 + 0.05 + (i * fw) / 5, Y + 1.05, FRIDGES.z1 + 0.045]} material={mats.frame} raycast={noRaycast} userData={nav}>
          <boxGeometry args={[0.04, 1.86, 0.03]} />
        </mesh>
      ))}
      {/* The magazines, along the window: two tiers of covers facing the
          shop, each on its ledge, and their backs to the glass, so the
          rack is dressed from the street too. */}
      {[
        { y: 1.05, z: MAGAZINES.z0 - 0.01, mat: mats.mags[0] },
        { y: 0.6, z: MAGAZINES.z0 - 0.04, mat: mats.mags[1] },
      ].map(({ y, z, mat }) => (
        <group key={y}>
          <mesh position={[(MAGAZINES.x0 + MAGAZINES.x1) / 2, Y + y, z]} rotation={[-0.35, Math.PI, 0]} material={mat} raycast={noRaycast} userData={nav}>
            <planeGeometry args={[MAGAZINES.x1 - MAGAZINES.x0 - 0.1, 0.34]} />
          </mesh>
          <mesh position={[(MAGAZINES.x0 + MAGAZINES.x1) / 2, Y + y - 0.17, z - 0.04]} material={mats.ledge} raycast={noRaycast} userData={nav}>
            <boxGeometry args={[MAGAZINES.x1 - MAGAZINES.x0 - 0.04, 0.03, 0.07]} />
          </mesh>
        </group>
      ))}
      <mesh position={[(MAGAZINES.x0 + MAGAZINES.x1) / 2, Y + 0.72, MAGAZINES.z1 + 0.006]} material={mats.backs} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[MAGAZINES.x1 - MAGAZINES.x0 - 0.1, 0.5]} />
      </mesh>
      {/* The brand's stripes round the walls, under the ceiling, and three posters. */}
      <mesh position={[(KONBINI.x0 + KONBINI.x1) / 2, Y + KONBINI_HEIGHT - 0.85, f.back + 0.21]} material={mats.stripe} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[KONBINI.x1 - KONBINI.x0 - 0.4, 0.3]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh
          key={s}
          position={[s < 0 ? KONBINI.x0 + 0.21 : KONBINI.x1 - 0.21, Y + KONBINI_HEIGHT - 0.85, (f.front + f.back) / 2]}
          rotation={[0, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
          material={mats.stripe}
          raycast={noRaycast}
          userData={nav}
        >
          <planeGeometry args={[Math.abs(f.front - f.back) - 0.4, 0.3]} />
        </mesh>
      ))}
      {mats.posters.map((m, i) => (
        <mesh key={i} position={[KONBINI.x0 + 0.21, Y + 1.75, f.back + 2.4 + i * 1.1]} rotation={[0, Math.PI / 2, 0]} material={m} raycast={noRaycast} userData={nav}>
          <planeGeometry args={[0.5, 0.7]} />
        </mesh>
      ))}
      {/* The hot case by the register: lit inside, karaage in it. */}
      <mesh position={[COUNTER.x0 + 0.3, Y + 1.12, COUNTER.z0 + 0.7]} material={mats.hot} raycast={noRaycast} userData={nav}>
        <boxGeometry args={[0.44, 0.04, 0.54]} />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} position={[COUNTER.x0 + 0.18 + (i % 4) * 0.08, Y + 1.17, COUNTER.z0 + 0.55 + Math.floor(i / 4) * 0.25]} material={mats.karaage} raycast={noRaycast} userData={nav}>
          <icosahedronGeometry args={[0.035, 0]} />
        </mesh>
      ))}
    </group>
  );
}
