import * as THREE from "three";

/**
 * The specials' light, drawn once on small canvases and shared by every
 * burst: what turns flat shapes into something that glows. White on
 * black (or clear), so each burst tints it its element's colour, and drawn
 * additively, so overlapping glows brighten rather than block.
 *
 * - glare: a soft round glow with a star of streaks through it, the flare
 *   of something too bright to look at.
 * - halo: a plain soft glow, for cores and orbs.
 * - shock: a shockwave's ring, bright at its edge and soft inside.
 * - sigil: a circle of power on the ground: rings, ticks, and runes.
 * - swirl: spiral arms wound round a bright centre, for Uzu's sphere.
 * - aura: rising streaks of light that tile upward, for Nen's hold.
 */

type Draw = (ctx: CanvasRenderingContext2D, size: number) => void;
const made = new Map<string, THREE.Texture | null>();

function canvas(name: string, size: number, draw: Draw, wrap = false): THREE.Texture | null {
  if (made.has(name)) return made.get(name)!;
  if (typeof document === "undefined") {
    made.set(name, null);
    return null;
  }
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) {
    made.set(name, null);
    return null;
  }
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(c);
  if (wrap) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  made.set(name, texture);
  return texture;
}

const radial = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, stops: [number, string][]) => {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
};

export const glareTexture = () =>
  canvas("glare", 256, (ctx, s) => {
    const m = s / 2;
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = radial(ctx, m, m, m, [
      [0, "rgba(255,255,255,1)"],
      [0.08, "rgba(255,255,255,0.85)"],
      [0.25, "rgba(255,255,255,0.28)"],
      [0.6, "rgba(255,255,255,0.06)"],
      [1, "rgba(255,255,255,0)"],
    ]);
    ctx.fillRect(0, 0, s, s);
    // The streaks: a long level one, a shorter upright one, two faint diagonals.
    const streak = (angle: number, length: number, width: number, alpha: number) => {
      ctx.save();
      ctx.translate(m, m);
      ctx.rotate(angle);
      const g = ctx.createLinearGradient(-length, 0, length, 0);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, length, width, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    streak(0, m, 3, 0.9);
    streak(Math.PI / 2, m * 0.7, 2.5, 0.7);
    streak(Math.PI / 4, m * 0.45, 1.5, 0.35);
    streak(-Math.PI / 4, m * 0.45, 1.5, 0.35);
  });

export const haloTexture = () =>
  canvas("halo", 128, (ctx, s) => {
    const m = s / 2;
    ctx.fillStyle = radial(ctx, m, m, m, [
      [0, "rgba(255,255,255,1)"],
      [0.2, "rgba(255,255,255,0.7)"],
      [0.5, "rgba(255,255,255,0.18)"],
      [1, "rgba(255,255,255,0)"],
    ]);
    ctx.fillRect(0, 0, s, s);
  });

export const shockTexture = () =>
  canvas("shock", 256, (ctx, s) => {
    const m = s / 2;
    ctx.fillStyle = radial(ctx, m, m, m, [
      [0, "rgba(255,255,255,0)"],
      [0.62, "rgba(255,255,255,0.04)"],
      [0.86, "rgba(255,255,255,0.35)"],
      [0.95, "rgba(255,255,255,1)"],
      [1, "rgba(255,255,255,0)"],
    ]);
    ctx.fillRect(0, 0, s, s);
  });

export const sigilTexture = () =>
  canvas("sigil", 512, (ctx, s) => {
    const m = s / 2;
    ctx.translate(m, m);
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.shadowColor = "white";
    ctx.shadowBlur = 8;
    const ring = (r: number, w: number) => {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    ring(m * 0.96, 5);
    ring(m * 0.88, 2);
    ring(m * 0.62, 3);
    ring(m * 0.3, 2);
    // Ticks round the outer band, long every fourth.
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const long = i % 4 === 0;
      ctx.lineWidth = long ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * m * 0.88, Math.sin(a) * m * 0.88);
      ctx.lineTo(Math.cos(a) * m * (long ? 0.78 : 0.83), Math.sin(a) * m * (long ? 0.78 : 0.83));
      ctx.stroke();
    }
    // Runes between the middle rings: small strokes in a fixed pattern.
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(0, -m * 0.75);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const x0 = (rand() - 0.5) * 18;
        const y0 = (rand() - 0.5) * 18;
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + (rand() - 0.5) * 20, y0 + (rand() - 0.5) * 20);
      }
      ctx.stroke();
      ctx.restore();
    }
    // A six-pointed star of two triangles inside.
    for (const turn of [0, Math.PI]) {
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let k = 0; k <= 3; k++) {
        const a = turn + (k / 3) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(a) * m * 0.6;
        const y = Math.sin(a) * m * 0.6;
        if (k) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  });

export const swirlTexture = () =>
  canvas("swirl", 512, (ctx, s) => {
    const m = s / 2;
    ctx.fillStyle = radial(ctx, m, m, m, [
      [0, "rgba(255,255,255,1)"],
      [0.25, "rgba(255,255,255,0.5)"],
      [0.7, "rgba(255,255,255,0.08)"],
      [1, "rgba(255,255,255,0)"],
    ]);
    ctx.fillRect(0, 0, s, s);
    // Spiral arms, thick near the middle and thinning out, wound tight.
    ctx.translate(m, m);
    ctx.lineCap = "round";
    for (let arm = 0; arm < 5; arm++) {
      const start = (arm / 5) * Math.PI * 2;
      for (let i = 0; i < 60; i++) {
        const t = i / 60;
        const a = start + t * Math.PI * 3.2;
        const r = 6 + t * m * 0.92;
        const a2 = start + (t + 1 / 60) * Math.PI * 3.2;
        const r2 = 6 + (t + 1 / 60) * m * 0.92;
        ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - t)})`;
        ctx.lineWidth = 2 + 10 * (1 - t);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.lineTo(Math.cos(a2) * r2, Math.sin(a2) * r2);
        ctx.stroke();
      }
    }
  });

export const auraTexture = () =>
  canvas(
    "aura",
    128,
    (ctx, s) => {
      // Upright streaks of different widths and strengths, tiling top to
      // bottom and side to side, fading at neither end (the mesh fades them).
      let seed = 11;
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 26; i++) {
        const x = rand() * s;
        const w = 2 + rand() * 7;
        const y = rand() * s;
        const h = s * (0.3 + rand() * 0.6);
        const alpha = 0.25 + rand() * 0.6;
        for (const dy of [-s, 0, s]) {
          const g = ctx.createLinearGradient(0, y + dy, 0, y + dy + h);
          g.addColorStop(0, "rgba(255,255,255,0)");
          g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
          g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = g;
          for (const dx of [-s, 0, s]) ctx.fillRect(x + dx - w / 2, y + dy, w, h);
        }
      }
    },
    true
  );
