// Seilter Studio's own surfaces and signs (SeilterUpstairs.tsx), each drawn
// once onto a canvas: nothing downloaded.
import * as THREE from "three";
import { canvasTexture, FONT } from "../../../src/scene/kit";

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** The rehearsal room's walls: fabric panels in warm charcoal, each a little
 *  different, dark seams between, the weave, a scuff or two. One panel a tile. */
export function studioPanelTexture() {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const r = seeded(307);
      ctx.fillStyle = "#121011";
      ctx.fillRect(0, 0, w, h);
      for (const [x, y] of [
        [0, 0],
        [128, 0],
        [0, 128],
        [128, 128],
      ]) {
        const v = (r() - 0.5) * 8;
        ctx.fillStyle = `rgb(${62 + v},${56 + v},${54 + v})`;
        ctx.fillRect(x + 3, y + 3, 122, 122);
        // The weave: fine vertical and horizontal threads.
        for (let i = 0; i < 520; i++) {
          ctx.fillStyle = r() < 0.5 ? "rgba(255,240,225,0.045)" : "rgba(0,0,0,0.09)";
          if (r() < 0.5) ctx.fillRect(x + 3 + r() * 120, y + 3 + r() * 120, 1, 3);
          else ctx.fillRect(x + 3 + r() * 120, y + 3 + r() * 120, 3, 1);
        }
        // Stretched over a frame: lighter at the middle, darker at the edges.
        const g = ctx.createRadialGradient(x + 64, y + 60, 10, x + 64, y + 64, 90);
        g.addColorStop(0, "rgba(255,240,225,0.06)");
        g.addColorStop(1, "rgba(0,0,0,0.2)");
        ctx.fillStyle = g;
        ctx.fillRect(x + 3, y + 3, 122, 122);
      }
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = `rgba(14,12,12,${0.08 + r() * 0.08})`;
        ctx.beginPath();
        ctx.ellipse(r() * w, r() * h, 6 + r() * 12, 4 + r() * 8, r(), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [1, 1]
  );
}

/** The rehearsal room's ceiling: perforated acoustic tiles in a dark grid. One tile a tile. */
export function ceilingTileTexture() {
  return canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      const r = seeded(311);
      ctx.fillStyle = "#151517";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#3a3a3e";
      ctx.fillRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = "rgba(10,10,12,0.75)";
      for (let y = 9; y < h - 6; y += 7) for (let x = 9; x < w - 6; x += 7) if (r() < 0.92) ctx.fillRect(x, y, 2, 2);
    },
    [1, 1]
  );
}

/** The drum rug: a worn Persian-ish rug, deep red and charcoal, a border, a
 *  medallion, the house's star faded at its middle. Its own size: one rug. */
export function drumRugTexture() {
  return canvasTexture(512, 456, (ctx, w, h) => {
    const r = seeded(331);
    ctx.fillStyle = "#4a1c1d";
    ctx.fillRect(0, 0, w, h);
    // Borders: an outer dark band, a gold line, a band of little diamonds, an inner line.
    const band = (inset: number, width: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(inset + width / 2, inset + width / 2, w - 2 * inset - width, h - 2 * inset - width);
    };
    band(0, 26, "#1f1a1c");
    band(26, 4, "#c99a4a");
    band(30, 26, "#2b2a3a");
    ctx.fillStyle = "#c99a4a";
    for (let x = 44; x < w - 40; x += 22)
      for (const y of [43, h - 43]) {
        ctx.beginPath();
        ctx.moveTo(x, y - 7);
        ctx.lineTo(x + 7, y);
        ctx.lineTo(x, y + 7);
        ctx.lineTo(x - 7, y);
        ctx.fill();
      }
    for (let y = 66; y < h - 60; y += 22)
      for (const x of [43, w - 43]) {
        ctx.beginPath();
        ctx.moveTo(x, y - 7);
        ctx.lineTo(x + 7, y);
        ctx.lineTo(x, y + 7);
        ctx.lineTo(x - 7, y);
        ctx.fill();
      }
    band(56, 3, "#d8c7a0");
    // The field: a lattice of faint diamonds.
    ctx.strokeStyle = "rgba(201,154,74,0.22)";
    ctx.lineWidth = 2;
    for (let k = -h; k < w + h; k += 44) {
      ctx.beginPath();
      ctx.moveTo(k, 60);
      ctx.lineTo(k + (h - 120), h - 60);
      ctx.moveTo(k + (h - 120), 60);
      ctx.lineTo(k, h - 60);
      ctx.stroke();
    }
    // The medallion, and a five-pointed star at its middle.
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = "#2b2a3a";
    ctx.beginPath();
    ctx.ellipse(cx, cy, 120, 96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c99a4a";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#8a2f39";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? 26 : 62;
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#e0b867";
    ctx.lineWidth = 3;
    ctx.stroke();
    // Worn: lighter where the drummer's feet and the stool go, specks, a fringe of threads.
    for (const [x, y, rad] of [
      [cx - 60, cy + 70, 70],
      [cx + 80, cy + 20, 60],
    ]) {
      const g = ctx.createRadialGradient(x, y, 4, x, y, rad);
      g.addColorStop(0, "rgba(230,200,170,0.16)");
      g.addColorStop(1, "rgba(230,200,170,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = r() < 0.5 ? "rgba(255,230,200,0.05)" : "rgba(0,0,0,0.08)";
      ctx.fillRect(r() * w, r() * h, 1, 2);
    }
  });
}

/** By the door: the studio's rules, printed and laminated. */
export function rulesTexture() {
  return canvasTexture(256, 360, (ctx, w, h) => {
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1d1d1f";
    ctx.fillRect(0, 0, w, 58);
    ctx.fillStyle = "#e8c37a";
    ctx.font = `900 22px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("STUDIO RULES", w / 2, 26);
    ctx.fillStyle = "#f4f1ea";
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText("スタジオご利用のルール", w / 2, 48);
    const rules: [string, string][] = [
      ["飲食禁止 (ふた付きの飲み物はOK)", "No food. Drinks with lids only."],
      ["機材は丁寧に", "Be gentle with the gear."],
      ["終了10分前に片付け開始", "Pack up 10 minutes before time."],
      ["アンプはスタンバイで", "Leave the amps on standby."],
      ["マイクは元の場所へ", "Mics back where you found them."],
      ["延長は受付まで!", "Running over? Ask at the desk!"],
    ];
    ctx.textAlign = "left";
    rules.forEach(([ja, en], i) => {
      const y = 92 + i * 44;
      ctx.fillStyle = "#c8302b";
      ctx.font = `900 18px ${FONT}`;
      ctx.fillText(`${i + 1}`, 14, y);
      ctx.fillStyle = "#1d1d1f";
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText(ja, 36, y);
      ctx.fillStyle = "#5a5d62";
      ctx.font = `500 12px ${FONT}`;
      ctx.fillText(en, 36, y + 17);
    });
    ctx.fillStyle = "#1d1d1f";
    ctx.font = `800 13px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("SEILTER STUDIO 2F", w / 2, h - 12);
    // The laminate's shine.
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0.3, "rgba(255,255,255,0)");
    g.addColorStop(0.42, "rgba(255,255,255,0.18)");
    g.addColorStop(0.5, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Today's set list, in marker, taped to the floor by the mic. */
export function setlistTexture() {
  return canvasTexture(192, 256, (ctx, w, h) => {
    ctx.fillStyle = "#f6f4ee";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(232,195,122,0.75)";
    ctx.fillRect(w / 2 - 30, -4, 60, 18);
    ctx.fillRect(w / 2 - 30, h - 14, 60, 18);
    ctx.fillStyle = "#1d1d1f";
    ctx.font = `900 22px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText("SET LIST", 16, 44);
    ctx.font = `700 18px ${FONT}`;
    ["1. 星の束", "2. 地下の彗星", "— MC —", "3. 潮風シグナル", "(アンコール?)"].forEach((line, i) => {
      ctx.fillStyle = line.startsWith("—") || line.startsWith("(") ? "#c8302b" : "#1d1d1f";
      ctx.fillText(line, 16, 84 + i * 34);
    });
  });
}

/** The lobby's lower wall: glazed tiles, deep green, a little uneven. One tile across, two up. */
export function wainscotTexture() {
  return canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      const r = seeded(337);
      ctx.fillStyle = "#d9d2c4";
      ctx.fillRect(0, 0, w, h);
      for (const [x, y, tw, th] of [
        [0, 0, 128, 64],
        [-64, 64, 128, 64],
        [64, 64, 128, 64],
      ]) {
        const v = (r() - 0.5) * 12;
        ctx.fillStyle = `rgb(${38 + v},${74 + v},${64 + v})`;
        ctx.fillRect(x + 2, y + 2, tw - 4, th - 4);
        const g = ctx.createLinearGradient(x, y, x, y + th);
        g.addColorStop(0, "rgba(255,255,255,0.16)");
        g.addColorStop(0.3, "rgba(255,255,255,0.02)");
        g.addColorStop(1, "rgba(0,0,0,0.12)");
        ctx.fillStyle = g;
        ctx.fillRect(x + 2, y + 2, tw - 4, th - 4);
      }
    },
    [1, 1]
  );
}

/** The lobby's upper wall: warm plaster, a little mottled. */
export function lobbyPlasterTexture() {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const r = seeded(347);
      ctx.fillStyle = "#e9dfcf";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2200; i++) {
        ctx.fillStyle = r() < 0.5 ? `rgba(255,250,240,${0.08 + r() * 0.1})` : `rgba(150,130,105,${0.04 + r() * 0.06})`;
        ctx.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 4);
      }
      for (let i = 0; i < 6; i++) {
        const g = ctx.createRadialGradient(r() * w, r() * h, 2, r() * w, r() * h, 30 + r() * 50);
        g.addColorStop(0, "rgba(160,135,105,0.1)");
        g.addColorStop(1, "rgba(160,135,105,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    },
    [1, 1]
  );
}

/** The lobby's floor: oiled oak boards, staggered, worn by the door. One tile, 1.2 m. */
export function lobbyFloorTexture() {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const r = seeded(353);
      ctx.fillStyle = "#3a2717";
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const rh = h / rows;
      for (let row = 0; row < rows; row++) {
        let x = -r() * 120;
        while (x < w) {
          const len = 90 + r() * 120;
          const v = (r() - 0.5) * 22;
          ctx.fillStyle = `rgb(${128 + v},${88 + v * 0.8},${54 + v * 0.6})`;
          ctx.fillRect(x + 1, row * rh + 1, len - 2, rh - 2);
          // The grain.
          for (let k = 0; k < 6; k++) {
            ctx.strokeStyle = `rgba(60,36,18,${0.12 + r() * 0.12})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            const y = row * rh + 3 + r() * (rh - 6);
            ctx.moveTo(x + 2, y);
            ctx.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 4, x + len * 0.7, y + (r() - 0.5) * 4, x + len - 2, y);
            ctx.stroke();
          }
          x += len;
        }
      }
    },
    [1, 1]
  );
}

/** The front of the reception desk: black, 受付 RECEPTION on it, band stickers all over. */
export function deskFrontTexture() {
  return canvasTexture(512, 320, (ctx, w, h) => {
    const r = seeded(359);
    ctx.fillStyle = "#1b1819";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e8c37a";
    ctx.font = `900 46px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("受付", w / 2, 92);
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText("RECEPTION", w / 2, 124);
    ctx.fillStyle = "rgba(232,195,122,0.6)";
    ctx.fillRect(w / 2 - 90, 136, 180, 3);
    const colors = ["#c8302b", "#f2c14e", "#2f6fd0", "#f2efe6", "#57b36a", "#e993b8", "#ff8a3c", "#8a5cff"];
    const words = ["SEISOKU", "TIDE POOL", "NIGHT", "KITE", "GULL", "★", "LIVE!", "ROCK", "SEILTER", "♪"];
    for (let i = 0; i < 22; i++) {
      const x = r() * w;
      const y = 160 + r() * (h - 180);
      if (Math.abs(x - w / 2) < 100 && y < 150) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((r() - 0.5) * 0.7);
      const sw = 40 + r() * 50;
      const sh = 20 + r() * 24;
      ctx.fillStyle = colors[Math.floor(r() * colors.length)];
      if (r() < 0.3) {
        ctx.beginPath();
        ctx.arc(0, 0, sh * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
      ctx.fillStyle = "rgba(20,18,20,0.85)";
      ctx.font = `900 ${Math.round(sh * 0.45)}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText(words[Math.floor(r() * words.length)], 0, sh * 0.16);
      ctx.restore();
    }
  });
}

/** The mat inside the stair's door. */
export function doormatTexture() {
  return canvasTexture(256, 160, (ctx, w, h) => {
    const r = seeded(367);
    ctx.fillStyle = "#24211f";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle = r() < 0.5 ? "rgba(255,240,220,0.04)" : "rgba(0,0,0,0.12)";
      ctx.fillRect(r() * w, r() * h, 1, 2);
    }
    ctx.strokeStyle = "#8a2f39";
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = "#c9b48a";
    ctx.textAlign = "center";
    ctx.font = `900 34px ${FONT}`;
    ctx.fillText("WELCOME", w / 2, 78);
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText("いらっしゃいませ", w / 2, 110);
  });
}

/** The lobby's neon: SEILTER in pink, STUDIO in cyan, a pick between, on black. Added (its black adds nothing). */
export function lobbyNeonTexture() {
  return canvasTexture(512, 200, (ctx, w, h) => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    const tube = (text: string, x: number, y: number, size: number, color: string, core: string) => {
      ctx.font = `800 ${size}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      // A tight, strong halo round a vivid tube: glowing, not glaring (a
      // wide, blurred one smeared over the wall, seen as close as the lobby
      // lets you; a faint one read as plain lettering).
      // Sized to the lettering: the small word with the big word's halo filled
      // in its letters and went white.
      const k = size / 84;
      for (const [blur, alpha, width] of [
        [18, 0.5, 8],
        [7, 0.85, 5],
      ] as [number, number, number][]) {
        ctx.shadowColor = color;
        ctx.shadowBlur = blur * k;
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = width * k;
        ctx.strokeText(text, x, y);
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.lineWidth = 3.5 * Math.max(0.8, k);
      ctx.strokeStyle = core;
      ctx.strokeText(text, x, y);
    };
    tube("SEILTER", w / 2, 92, 84, "#ff4fa3", "#ff8cc4");
    tube("STUDIO", w / 2 + 40, 168, 50, "#2fc8ff", "#7fdcff");
    // The pick.
    ctx.shadowColor = "#ffd27a";
    ctx.shadowBlur = 16;
    ctx.strokeStyle = "#ffd27a";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(110, 130);
    ctx.quadraticCurveTo(110, 178, 132, 186);
    ctx.quadraticCurveTo(154, 178, 154, 130);
    ctx.quadraticCurveTo(132, 116, 110, 130);
    ctx.stroke();
    ctx.shadowBlur = 0;
  });
}

/** A glow that fades from the top down: the wash an LED strip throws down a wall. */
export function washGradientTexture() {
  return canvasTexture(8, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.15, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/**
 * The front desk's screen: the studio's booking system. Today's rooms and
 * their hours, which is booked by whom, the clock, and Studio A's state in
 * big letters: 練習中 (in session) while its door's shut, 空き (free) when not.
 * Drawn again when that changes.
 */
export function drawBookingScreen(ctx: CanvasRenderingContext2D, w: number, h: number, inSession: boolean) {
  ctx.fillStyle = "#0e1420";
  ctx.fillRect(0, 0, w, h);
  // The title bar.
  ctx.fillStyle = "#18233a";
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = "#e8c37a";
  ctx.font = `900 18px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("SEILTER STUDIO", 12, 23);
  ctx.fillStyle = "#9fb3d8";
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText("予約管理 / Bookings", 172, 22);
  ctx.textAlign = "right";
  ctx.fillStyle = "#e6ecf5";
  ctx.font = `800 16px ${FONT}`;
  ctx.fillText("19:42", w - 12, 23);
  // Studio A's state, big.
  ctx.fillStyle = inSession ? "#3a1218" : "#10301f";
  ctx.fillRect(12, 46, w - 24, 64);
  ctx.strokeStyle = inSession ? "#ff5a6a" : "#5ce08a";
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 46, w - 24, 64);
  ctx.textAlign = "left";
  ctx.fillStyle = "#e6ecf5";
  ctx.font = `800 15px ${FONT}`;
  ctx.fillText("STUDIO A", 24, 70);
  ctx.fillStyle = "#9fb3d8";
  ctx.font = `600 12px ${FONT}`;
  ctx.fillText(inSession ? "星束バンド  18:00–21:00" : "次の予約  21:00  Tide Pool", 24, 94);
  ctx.textAlign = "right";
  ctx.fillStyle = inSession ? "#ff7a88" : "#7cf0a2";
  ctx.font = `900 30px ${FONT}`;
  ctx.fillText(inSession ? "練習中" : "空き", w - 24, 90);
  // The day's grid: hours across, rooms down, bookings as blocks.
  const hours = [12, 14, 16, 18, 20, 22];
  const gx = 74;
  const gw = w - gx - 14;
  const gy = 132;
  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#6f82a8";
  hours.forEach((hr, i) => ctx.fillText(`${hr}:00`, gx + (i / (hours.length - 1)) * gw, gy - 6));
  const rooms: [string, [number, number, string, string][]][] = [
    ["A", [[13, 15, "#2f6fd0", "Kite & Gull"], [18, 21, "#c8302b", "星束バンド"], [21, 23, "#2f5d57", "Tide Pool"]]],
    ["B", [[12, 14, "#8a5cff", "個人練"], [16, 18, "#e0913a", "Night Crossing"], [19, 22, "#2f6fd0", "Paper Lantern"]]],
    ["C", [[15, 17, "#57b36a", "レッスン"], [20, 22, "#8a5cff", "個人練"]]],
  ];
  rooms.forEach(([name, slots], i) => {
    const y = gy + 6 + i * 40;
    ctx.fillStyle = "#18233a";
    ctx.fillRect(12, y, w - 26, 32);
    ctx.fillStyle = "#e6ecf5";
    ctx.font = `800 13px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText(`STUDIO ${name}`, 16, y + 21);
    for (const [from, to, color, who] of slots) {
      const x0 = gx + ((from - 12) / 10) * gw;
      const x1 = gx + ((Math.min(22, to) - 12) / 10) * gw;
      ctx.fillStyle = color;
      ctx.fillRect(x0 + 1, y + 4, x1 - x0 - 2, 24);
      ctx.fillStyle = "#fff";
      ctx.font = `700 11px ${FONT}`;
      ctx.fillText(who, x0 + 6, y + 20, x1 - x0 - 10);
    }
  });
  // Now: a line across the grid.
  const nx = gx + ((19.7 - 12) / 10) * gw;
  ctx.strokeStyle = "#ffd27a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(nx, gy);
  ctx.lineTo(nx, gy + 6 + 3 * 40);
  ctx.stroke();
  // The footer: a hint for the desk.
  ctx.fillStyle = "#6f82a8";
  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("延長・機材レンタルは受付まで  ·  Extensions & rentals at the desk", 12, h - 12);
}

/** A keyboard's keys, seen from above. */
export function keycapsTexture() {
  return canvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = "#18191c";
    ctx.fillRect(0, 0, w, h);
    const rows = [14, 14, 13, 12];
    rows.forEach((n, row) => {
      const kw = (w - 10) / 14.5;
      const off = row * 3;
      for (let k = 0; k < n; k++) {
        ctx.fillStyle = "#2c2e33";
        ctx.fillRect(5 + off + k * kw, 5 + row * 18, kw - 2, 15);
      }
    });
    ctx.fillStyle = "#2c2e33";
    ctx.fillRect(60, 5 + 4 * 18, 130, 14);
  });
}

export const STUDIO_ACCENTS = {
  magenta: new THREE.Color("#ff3d9a"),
  violet: new THREE.Color("#8a5cff"),
  amber: new THREE.Color("#ffb347"),
  cyan: new THREE.Color("#3de0ff"),
};

/** Over the studio's switches: what each is. */
export function switchPlateTexture(labels: string[]) {
  return canvasTexture(64 * labels.length, 40, (ctx, w, h) => {
    ctx.fillStyle = "#1d1d1f";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e8e2d2";
    ctx.textAlign = "center";
    labels.forEach((label, i) => {
      const [top, bottom] = label.split("|");
      ctx.font = `800 13px ${FONT}`;
      ctx.fillText(top, 32 + i * 64, 17);
      ctx.font = `600 11px ${FONT}`;
      ctx.fillText(bottom ?? "", 32 + i * 64, 33);
    });
  });
}

/** STUDIO A, backlit, over the mirror. */
export function studioASignTexture() {
  return canvasTexture(384, 96, (ctx, w, h) => {
    ctx.fillStyle = "#0d0c0e";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(232,195,122,0.7)";
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.shadowColor = "#fff1d6";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#fff4e2";
    ctx.font = `900 46px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("STUDIO A", w / 2, 64);
    ctx.shadowBlur = 0;
  });
}
