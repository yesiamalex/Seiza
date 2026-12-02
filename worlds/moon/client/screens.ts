// What the base's screens show: the habitat's consoles (power, life support,
// the link to Earth, the greenhouse's camera) and the control hut's (the
// dish's signal, where it's pointing, the telemetry). Drawn once each, on
// canvases: dark, legible, a title and a figure or a graph.
import { canvasTexture, FONT } from "../../seisugbo/client/kit";

type Ctx = CanvasRenderingContext2D;
const W = 512;
const H = 288;

function frame(ctx: Ctx, title: string, accent: string) {
  ctx.fillStyle = "#081018";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = "#081018";
  ctx.font = `800 20px ${FONT}`;
  ctx.textBaseline = "middle";
  ctx.fillText(title, 14, 18);
  ctx.textAlign = "right";
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText("● LIVE", W - 12, 18);
  ctx.textAlign = "left";
}
const text = (ctx: Ctx, s: string, x: number, y: number, size = 18, color = "#d6e6f2", weight = 600) => {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
};
const bar = (ctx: Ctx, x: number, y: number, w: number, share: number, color: string) => {
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  ctx.fillRect(x, y, w, 14);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * share, 14);
};
const graph = (ctx: Ctx, x: number, y: number, w: number, h: number, f: (t: number) => number, color: string) => {
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  for (let k = 0; k <= 4; k++) {
    ctx.beginPath();
    ctx.moveTo(x, y + (h * k) / 4);
    ctx.lineTo(x + w, y + (h * k) / 4);
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const v = f(t);
    if (i) ctx.lineTo(x + t * w, y + h - v * h);
    else ctx.moveTo(x + t * w, y + h - v * h);
  }
  ctx.stroke();
};

export const HAB_SCREENS = [
  () =>
    canvasTexture(W, H, (ctx) => {
      frame(ctx, "POWER · 電力", "#ffcf5a");
      text(ctx, "Solar array", 16, 66);
      text(ctx, "4.2 kW", 380, 66, 22, "#ffcf5a", 800);
      bar(ctx, 16, 80, 480, 0.84, "#ffcf5a");
      text(ctx, "Batteries", 16, 124);
      text(ctx, "76 %", 400, 124, 22, "#7cff9e", 800);
      bar(ctx, 16, 138, 480, 0.76, "#7cff9e");
      graph(ctx, 16, 170, 480, 100, (t) => 0.15 + 0.7 * Math.max(0, Math.sin(t * Math.PI)), "#ffcf5a");
    }),
  () =>
    canvasTexture(W, H, (ctx) => {
      frame(ctx, "LIFE SUPPORT · 生命維持", "#7cff9e");
      const rows: [string, string, number, string][] = [
        ["O₂", "21.0 %", 0.7, "#7cff9e"],
        ["CO₂", "0.04 %", 0.08, "#4fd8ff"],
        ["Pressure", "101 kPa", 0.9, "#7cff9e"],
        ["Temperature", "21 °C", 0.55, "#ffcf5a"],
        ["Humidity", "45 %", 0.45, "#4fd8ff"],
      ];
      rows.forEach(([name, value, share, color], i) => {
        text(ctx, name, 16, 66 + i * 46);
        text(ctx, value, 360, 66 + i * 46, 20, color, 800);
        bar(ctx, 16, 78 + i * 46, 480, share, color);
      });
    }),
  () =>
    canvasTexture(W, H, (ctx) => {
      frame(ctx, "EARTH LINK · 地球との通信", "#4fd8ff");
      // The Earth, half lit, and the beam to it.
      ctx.fillStyle = "#1f4f9a";
      ctx.beginPath();
      ctx.arc(110, 160, 70, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3f7a3a";
      ctx.beginPath();
      ctx.ellipse(95, 140, 26, 18, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath();
      ctx.arc(110, 160, 70, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = "#4fd8ff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(185, 160);
      ctx.lineTo(300, 160);
      ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, "384,400 km", 300, 110, 22, "#ffffff", 800);
      text(ctx, "Delay 1.28 s", 300, 150);
      text(ctx, "Signal ▮▮▮▮▯", 300, 190, 18, "#7cff9e");
      text(ctx, "Next contact: now", 300, 230, 16, "#9fb4c4", 500);
    }),
  () =>
    canvasTexture(W, H, (ctx) => {
      frame(ctx, "GREENHOUSE CAM · 温室", "#e07ad6");
      ctx.fillStyle = "#1a1030";
      ctx.fillRect(16, 46, 480, 226);
      // Rows of green under pink light.
      for (let r = 0; r < 3; r++) {
        ctx.fillStyle = "#3a2e24";
        ctx.fillRect(40 + r * 20, 120 + r * 50, 420 - r * 40, 20);
        for (let k = 0; k < 9 - r; k++) {
          ctx.fillStyle = ["#4f9a3a", "#5aa84a", "#7ac85a"][(k + r) % 3];
          ctx.beginPath();
          ctx.arc(60 + r * 20 + k * (46 - r * 2), 116 + r * 50, 14 - r * 2, 0, Math.PI * 2);
          ctx.fill();
          if ((k + r) % 4 === 1) {
            ctx.fillStyle = "#c8402f";
            ctx.beginPath();
            ctx.arc(66 + r * 20 + k * (46 - r * 2), 108 + r * 50, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.fillStyle = "rgba(224,122,214,0.18)";
      ctx.fillRect(16, 46, 480, 226);
      text(ctx, "CAM 2 · 04:12", 26, 260, 14, "#ffffff", 600);
    }),
];

export const HUT_SCREENS = [
  () =>
    canvasTexture(W, H, (ctx) => {
      frame(ctx, "SIGNAL · 信号", "#7cff9e");
      graph(ctx, 16, 56, 480, 150, (t) => 0.5 + 0.38 * Math.sin(t * 38) * Math.exp(-((t - 0.5) ** 2) * 3), "#7cff9e");
      text(ctx, "S-band 2.2 GHz", 16, 236);
      text(ctx, "SNR 18 dB", 330, 236, 20, "#7cff9e", 800);
      text(ctx, "Downlink 2.4 Mbps", 16, 266, 16, "#9fb4c4", 500);
    }),
  () =>
    canvasTexture(W, H, (ctx) => {
      frame(ctx, "DISH · アンテナ", "#4fd8ff");
      // An azimuth dial and an elevation arc, both on the Earth.
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(130, 160, 90, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "#4fd8ff";
      ctx.beginPath();
      ctx.moveTo(130, 160);
      ctx.lineTo(130 - 90 * Math.sin(0.25), 160 - 90 * Math.cos(0.25));
      ctx.stroke();
      text(ctx, "N", 124, 60, 16, "#9fb4c4");
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.beginPath();
      ctx.arc(300, 240, 150, -Math.PI / 2, 0);
      ctx.stroke();
      ctx.strokeStyle = "#ffcf5a";
      ctx.beginPath();
      ctx.moveTo(300, 240);
      ctx.lineTo(300 + 150 * Math.cos(0.42), 240 - 150 * Math.sin(0.42));
      ctx.stroke();
      text(ctx, "Az 346°", 330, 70, 20, "#4fd8ff", 800);
      text(ctx, "El 24°", 330, 104, 20, "#ffcf5a", 800);
      text(ctx, "Tracking Earth", 330, 140, 16, "#7cff9e", 600);
    }),
  () =>
    canvasTexture(W, H, (ctx) => {
      frame(ctx, "TELEMETRY · テレメトリ", "#ffcf5a");
      const lines = ["BASE   habitat  OK", "BASE   greenhouse  OK", "POWER  4.2 kW  in", "BATT   76 %", "ROVER  parked", "DISH   locked · Earth", "TEMP   out  +118 °C", "SUN    up 6 d 4 h"];
      lines.forEach((l, i) => text(ctx, l, 16, 62 + i * 27, 17, i === 6 ? "#ff8f6b" : "#cfe3d4", 600));
    }),
];

export const SCREEN_W = W;
export const SCREEN_H = H;
