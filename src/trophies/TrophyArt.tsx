/**
 * A trophy, drawn: a medal on two ribbons. Its rim a scalloped rosette in
 * its tier's metal, a knurled ring inside that, then an enamel disc in its
 * own colour with its picture (the motif) in cream, a shine across it, and
 * on top a knot (bronze), a gem (silver), a crown (gold) or a star
 * (platinum), with sparkles for the best two. Plain SVG: crisp at any size,
 * nothing to load. Greyed out (by the page's CSS) until earned.
 */
import { useId, type ReactNode } from "react";
import type { Tier, Trophy } from "./trophies";

const METAL: Record<Tier, [string, string, string, string]> = {
  // highlight, light, mid, shadow
  bronze: ["#ffe2c4", "#e9a46c", "#b56a35", "#6e3a17"],
  silver: ["#ffffff", "#e4e9ef", "#a9b3be", "#5e6874"],
  gold: ["#fffbe0", "#ffd75e", "#d99a22", "#8a5a10"],
  platinum: ["#ffffff", "#d9f1ff", "#a9b8f0", "#6a6aa8"],
};
const CREAM = "#fff6e2";

/** The scalloped rosette's outline: `n` bumps round a circle. */
function rosette(cx: number, cy: number, r: number, bump: number, n: number) {
  let d = "";
  for (let i = 0; i <= n * 4; i++) {
    const a = (i / (n * 4)) * Math.PI * 2 - Math.PI / 2;
    const rr = r + bump * Math.max(0, Math.cos(((i % 4) / 4) * Math.PI * 2)) ** 0.6;
    d += `${i ? "L" : "M"}${(cx + Math.cos(a) * rr).toFixed(2)} ${(cy + Math.sin(a) * rr).toFixed(2)}`;
  }
  return d + "Z";
}

/** A four-pointed sparkle. */
const sparkle = (x: number, y: number, s: number) => `M${x} ${y - s} Q${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y} Q${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s} Q${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y} Q${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s}Z`;

export function TrophyArt({ trophy, size = 96 }: { trophy: Trophy; size?: number }) {
  const uid = useId().replace(/:/g, "");
  const [hi, light, mid, dark] = METAL[trophy.tier];
  const id = (k: string) => `t${uid}${k}`;
  const best = trophy.tier === "gold" || trophy.tier === "platinum";
  return (
    <svg viewBox="0 0 120 140" width={size} height={(size * 140) / 120} aria-hidden style={{ display: "block", overflow: "visible" }}>
      <defs>
        <linearGradient id={id("m")} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor={hi} />
          <stop offset="0.3" stopColor={light} />
          <stop offset="0.62" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={id("r")} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={dark} />
          <stop offset="0.5" stopColor={light} />
          <stop offset="1" stopColor={mid} />
        </linearGradient>
        <radialGradient id={id("d")} cx="0.38" cy="0.32" r="0.8">
          <stop offset="0" stopColor={trophy.hue} stopOpacity="0.55" />
          <stop offset="0.45" stopColor={trophy.hue} />
          <stop offset="1" stopColor="#0b0b12" />
        </radialGradient>
        {trophy.tier === "platinum" && (
          <linearGradient id={id("p")} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffd6f2" />
            <stop offset="0.35" stopColor="#d6f2ff" />
            <stop offset="0.7" stopColor="#e2ffd6" />
            <stop offset="1" stopColor="#c9c2ff" />
          </linearGradient>
        )}
      </defs>
      {/* The ribbons, behind: two tails, notched, a stripe down each. */}
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(60 92) rotate(${side * 16})`}>
          <path d="M-11 0 L11 0 L11 42 L0 34 L-11 42 Z" fill={trophy.hue} stroke="#0b0b12" strokeOpacity="0.45" strokeWidth="1" />
          <path d="M-3 0 L3 0 L3 37 L0 34.5 L-3 37 Z" fill={light} opacity="0.75" />
        </g>
      ))}
      {/* The rosette, its knurled ring, the inner bezel. */}
      <path d={rosette(60, 62, 44, 4.5, 18)} fill={`url(#${id("m")})`} stroke={dark} strokeWidth="1.2" />
      <circle cx="60" cy="62" r="39.5" fill={`url(#${id("r")})`} stroke={dark} strokeWidth="0.8" />
      <g stroke={dark} strokeWidth="0.9" opacity="0.55">
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * Math.PI * 2;
          return <line key={i} x1={60 + Math.cos(a) * 36.2} y1={62 + Math.sin(a) * 36.2} x2={60 + Math.cos(a) * 39} y2={62 + Math.sin(a) * 39} />;
        })}
      </g>
      <circle cx="60" cy="62" r="35.5" fill={trophy.tier === "platinum" ? `url(#${id("p")})` : light} stroke={dark} strokeWidth="0.8" />
      {/* The enamel, and its picture. */}
      <circle cx="60" cy="62" r="32.5" fill={`url(#${id("d")})`} />
      <circle cx="60" cy="62" r="29.5" fill="none" stroke={CREAM} strokeOpacity="0.28" strokeWidth="0.8" strokeDasharray="1.5 2.4" />
      <g transform="translate(60 62)" fill="none" stroke={CREAM} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {MOTIFS[trophy.motif]?.(trophy.hue) ?? MOTIFS.burst(trophy.hue)}
      </g>
      {/* The shine. */}
      <path d="M33 46 A30 30 0 0 1 72 32" fill="none" stroke="#fff" strokeOpacity="0.38" strokeWidth="3" strokeLinecap="round" />
      <path d={rosette(60, 62, 44, 4.5, 18)} fill="none" stroke="#fff" strokeOpacity="0.25" strokeWidth="0.8" transform="translate(-0.6 -0.6)" />
      {/* On top, by tier. */}
      <g transform="translate(60 15)">
        {trophy.tier === "bronze" && (
          <>
            <ellipse cx="-6" cy="0" rx="7" ry="4" fill={`url(#${id("m")})`} stroke={dark} strokeWidth="0.9" />
            <ellipse cx="6" cy="0" rx="7" ry="4" fill={`url(#${id("m")})`} stroke={dark} strokeWidth="0.9" />
            <circle r="3.4" fill={mid} stroke={dark} strokeWidth="0.9" />
          </>
        )}
        {trophy.tier === "silver" && (
          <>
            <path d="M-8 2 L0 -9 L8 2 L0 7 Z" fill="#bfe6ff" stroke={dark} strokeWidth="0.9" />
            <path d="M-8 2 L0 -1 L8 2 M0 -9 L0 -1" stroke="#fff" strokeWidth="0.7" opacity="0.8" fill="none" />
          </>
        )}
        {trophy.tier === "gold" && (
          <>
            <path d="M-13 5 L-15 -7 L-7 -1 L0 -11 L7 -1 L15 -7 L13 5 Z" fill={`url(#${id("m")})`} stroke={dark} strokeWidth="0.9" />
            {[-15, 0, 15].map((x) => (
              <circle key={x} cx={x} cy={x === 0 ? -11 : -7} r="2" fill="#e8475a" stroke={dark} strokeWidth="0.5" />
            ))}
            <rect x="-13" y="3" width="26" height="3.5" rx="1" fill={mid} stroke={dark} strokeWidth="0.7" />
          </>
        )}
        {trophy.tier === "platinum" && <path d={sparkle(0, -2, 12)} fill={`url(#${id("p")})`} stroke={dark} strokeWidth="0.9" />}
      </g>
      {best && (
        <g fill="#fff">
          <path d={sparkle(98, 30, 5)} opacity="0.95" />
          <path d={sparkle(22, 88, 3.5)} opacity="0.8" />
          <path d={sparkle(92, 96, 2.6)} opacity="0.7" />
        </g>
      )}
    </svg>
  );
}

// --- the pictures in the middle: each in a 48-unit square round (0, 0) ---------------------

const fish = (x: number, y: number, s = 1, fill = false): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-12 0 Q-2 -9 9 0 Q-2 9 -12 0 Z" fill={fill ? CREAM : "none"} />
    <path d="M9 0 L16 -6 L14 0 L16 6 Z" fill={CREAM} />
    <circle cx="-6" cy="-1.5" r="1.3" fill={fill ? "#0b0b12" : CREAM} stroke="none" />
  </g>
);
const burst = (x: number, y: number, r: number, n = 12): ReactNode => (
  <g>
    {Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return (
        <g key={i}>
          <line x1={x + Math.cos(a) * r * 0.3} y1={y + Math.sin(a) * r * 0.3} x2={x + Math.cos(a) * r * 0.85} y2={y + Math.sin(a) * r * 0.85} />
          <circle cx={x + Math.cos(a) * r} cy={y + Math.sin(a) * r} r={r * 0.09 + 0.4} fill={CREAM} stroke="none" />
        </g>
      );
    })}
  </g>
);
const shinai = (angle: number): ReactNode => (
  <g transform={`rotate(${angle})`}>
    <line x1="0" y1="-21" x2="0" y2="15" strokeWidth="2.6" />
    <line x1="-2.5" y1="-8" x2="2.5" y2="-8" />
    <line x1="-2.5" y1="-15" x2="2.5" y2="-15" />
    <ellipse cx="0" cy="9" rx="4.5" ry="1.6" fill={CREAM} />
    <line x1="0" y1="10" x2="0" y2="21" strokeWidth="3.4" />
  </g>
);
const star = (x: number, y: number, r: number) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${(x + Math.cos(a) * rr).toFixed(2)} ${(y + Math.sin(a) * rr).toFixed(2)}`;
  }).join(" L")}Z`;
const text = (t: string, y: number, size: number, weight = 900) => (
  <text x="0" y={y} textAnchor="middle" fontSize={size} fontWeight={weight} fill={CREAM} stroke="none" style={{ fontFamily: "system-ui, 'Hiragino Sans', 'Yu Gothic', sans-serif" }}>
    {t}
  </text>
);

export const MOTIFS: Record<string, (hue: string) => ReactNode> = {
  hook: () => (
    <>
      <path d="M2 -22 L2 -8 Q2 -1 8 -1 Q13 -1 13 -6 L10 -4" />
      {fish(-3, 10, 1.05, true)}
      <path d="M-18 18 Q-12 15 -6 18 T6 18 T18 18" strokeWidth="1.6" opacity="0.7" />
    </>
  ),
  slipper: (hue) => (
    <g transform="rotate(-18)">
      <path d="M-4 -21 C7 -22 11 -12 9 -2 C7 8 9 14 5 20 C1 24 -8 23 -9 16 C-10 8 -12 0 -12 -8 C-12 -16 -9 -20 -4 -21 Z" fill={CREAM} />
      <path d="M-2 -13 L-11 1 M-2 -13 L8 0" stroke={hue} strokeWidth="3.4" />
      <circle cx="-2" cy="-13" r="2" fill={hue} stroke="none" />
      <path d="M-6 8 Q-2 10 3 8" stroke={hue} strokeWidth="1" opacity="0.6" />
    </g>
  ),
  ruler: () => (
    <>
      {fish(0, -6, 1.25, true)}
      <rect x="-21" y="8" width="42" height="9" rx="1.5" />
      {Array.from({ length: 9 }, (_, i) => (
        <line key={i} x1={-17 + i * 4.25} y1="8" x2={-17 + i * 4.25} y2={i % 2 ? 11 : 13} strokeWidth="1.2" />
      ))}
    </>
  ),
  splash: () => (
    <>
      <path d="M-6 -20 L2 -6 L10 -20 Q2 -14 -6 -20 Z" fill={CREAM} />
      <path d="M2 -6 L2 2" />
      <path d="M-20 8 Q-14 3 -8 8 T4 8 T16 8 T22 6" />
      <path d="M-14 16 Q-8 12 -2 16 T10 16" strokeWidth="1.6" opacity="0.7" />
      <circle cx="-12" cy="-4" r="1.8" fill={CREAM} stroke="none" />
      <circle cx="14" cy="-6" r="1.4" fill={CREAM} stroke="none" />
      <circle cx="-16" cy="-12" r="1.1" fill={CREAM} stroke="none" />
    </>
  ),
  hundred: () => (
    <>
      {text("100", 4, 19)}
      {fish(0, 15, 0.75)}
      <path d="M-18 -14 L-12 -18 M18 -14 L12 -18" strokeWidth="1.6" />
    </>
  ),
  diver: () => (
    <>
      {/* A mask and snorkel, and bubbles rising. */}
      <rect x="-15" y="-4" width="24" height="14" rx="5" fill={CREAM} fillOpacity="0.9" />
      <path d="M-3 -4 L-3 10" strokeWidth="1.8" />
      <path d="M12 6 L16 6 L16 -18 Q16 -21 19 -21" strokeWidth="2.6" />
      <circle cx="-8" cy="-12" r="2.5" strokeWidth="1.5" />
      <circle cx="-3" cy="-19" r="1.8" strokeWidth="1.4" />
      <circle cx="-9" cy="-23" r="1.3" strokeWidth="1.2" />
      <path d="M-20 18 Q-10 13 0 18 T20 18" strokeWidth="1.6" opacity="0.7" />
    </>
  ),
  chest: () => (
    <>
      {/* A treasure chest, open, light coming off its gold. */}
      <rect x="-15" y="0" width="30" height="16" rx="2" fill={CREAM} fillOpacity="0.88" />
      <path d="M-15 0 Q-15 -14 0 -16 Q15 -14 15 0" />
      <path d="M-8 0 L-8 16 M8 0 L8 16" strokeWidth="1.8" />
      <rect x="-3" y="3" width="6" height="5" rx="1" strokeWidth="1.4" />
      <path d="M-10 -4 Q0 -9 10 -4" strokeWidth="1.6" />
      <path d="M-18 -14 L-14 -10 M0 -24 L0 -19 M18 -14 L14 -10" strokeWidth="1.8" />
    </>
  ),
  whaleshark: () => (
    <>
      {/* A whale shark: broad head, spotted back, tall tail. */}
      <path d="M-22 2 Q-20 -9 -4 -8 Q10 -7 16 -1 Q10 5 -4 6 Q-20 8 -22 2 Z" fill={CREAM} fillOpacity="0.9" />
      <path d="M16 -1 L24 -12 L22 -1 L25 7 Z" fill={CREAM} fillOpacity="0.9" />
      <path d="M-2 -8 L3 -15 L6 -7" />
      <circle cx="-12" cy="-3" r="1.1" fill="#0b0b12" stroke="none" />
      <circle cx="-4" cy="-3" r="1" fill="#0b0b12" stroke="none" />
      <circle cx="3" cy="-2" r="1" fill="#0b0b12" stroke="none" />
      <circle cx="-8" cy="1" r="0.9" fill="#0b0b12" stroke="none" />
      <circle cx="8" cy="0" r="0.9" fill="#0b0b12" stroke="none" />
      <path d="M-21 3 L-15 3" strokeWidth="1.4" />
      <path d="M-20 16 Q-10 11 0 16 T20 16" strokeWidth="1.6" opacity="0.7" />
    </>
  ),
  marlin: () => (
    <>
      <path d="M-14 2 Q0 -8 14 0 Q0 8 -14 2 Z" fill={CREAM} />
      <path d="M-13 1 L-25 -3" strokeWidth="2" />
      <path d="M-7 -3 Q-2 -17 9 -3" />
      <path d="M14 0 L22 -10 M14 0 L22 10" strokeWidth="2.8" />
      <circle cx="-9" cy="0" r="1.2" fill="#0b0b12" stroke="none" />
      <path d="M-20 16 Q-10 10 0 16 T20 16" strokeWidth="1.6" opacity="0.7" />
    </>
  ),
  school: () => (
    <>
      {fish(-2, -12, 0.8, true)}
      {fish(-9, 4, 0.8)}
      {fish(8, 10, 0.8, true)}
      <circle cx="0" cy="0" r="22" strokeWidth="1" strokeDasharray="2 3" opacity="0.6" />
    </>
  ),
  wheel: () => (
    <>
      <circle r="17" strokeWidth="3.4" />
      <circle r="3.2" fill={CREAM} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return <line key={i} x1={Math.cos(a) * 3} y1={Math.sin(a) * 3} x2={Math.cos(a + 0.4) * 16} y2={Math.sin(a + 0.4) * 16} strokeWidth="1" />;
      })}
      <path d="M-22 -18 L-17 -18 M-23 -13 L-19 -13" strokeWidth="1.6" opacity="0.7" />
    </>
  ),
  moped: () => (
    <>
      <circle cx="-12" cy="11" r="6" />
      <circle cx="13" cy="11" r="6" />
      <circle cx="-12" cy="11" r="1.4" fill={CREAM} />
      <circle cx="13" cy="11" r="1.4" fill={CREAM} />
      <path d="M-12 11 L-7 -3 L6 -3 Q13 -3 15 5 L13 11" />
      <path d="M2 -6 L13 -6" strokeWidth="3.2" />
      <path d="M-7 -3 L-11 -15 L-5 -17" />
      <circle cx="-12" cy="-13" r="1.8" fill={CREAM} stroke="none" />
      <path d="M20 -8 L24 -8 M19 -3 L23 -3" strokeWidth="1.4" opacity="0.7" />
    </>
  ),
  road: () => (
    <>
      <path d="M-5 -16 L5 -16 L20 20 L-20 20 Z" fill={CREAM} fillOpacity="0.18" />
      <path d="M0 -14 L0 -9 M0 -4 L0 3 M0 9 L0 18" strokeWidth="2.6" />
      <path d="M-5 -16 L-20 20 M5 -16 L20 20" strokeWidth="1.6" />
      <path d="M8 -24 L8 -12 M8 -24 L17 -21 L8 -18" fill={CREAM} />
    </>
  ),
  garage: () => (
    <>
      <path d="M-21 -2 L0 -19 L21 -2" />
      <path d="M-17 -4 L-17 19 L17 19 L17 -4" />
      {[2, 7, 12].map((y) => (
        <line key={y} x1="-11" y1={y} x2="11" y2={y} strokeWidth="1.2" opacity="0.6" />
      ))}
      <circle cx="0" cy="-6" r="4.5" strokeWidth="1.6" />
      <circle cx="0" cy="-6" r="1" fill={CREAM} />
    </>
  ),
  chairlift: () => (
    <>
      <path d="M-25 -16 L25 -6" strokeWidth="1.8" />
      <path d="M0 -11 L0 2" />
      <path d="M-9 2 L9 2 M-9 2 L-9 11 L9 11 M9 2 L9 11" fill={CREAM} fillOpacity="0.25" />
      <path d="M-4 11 L-6 20 M4 11 L5 20" strokeWidth="2.6" />
      <circle cx="-17" cy="16" r="1.4" fill={CREAM} stroke="none" />
      <path d="M14 20 L18 12 L22 20" strokeWidth="1.4" opacity="0.7" />
    </>
  ),
  rover: () => (
    <>
      <path d="M14 -18 A9 9 0 1 0 22 -6 A7 7 0 1 1 14 -18 Z" fill={CREAM} />
      <rect x="-17" y="-2" width="26" height="9" rx="2" fill={CREAM} fillOpacity="0.25" />
      {[-13, -4, 5].map((x) => (
        <circle key={x} cx={x} cy="12" r="3.6" />
      ))}
      <path d="M-10 -2 L-10 -10 M-14 -13 Q-10 -9 -6 -13" />
      <path d="M-22 18 L22 18" strokeWidth="1.4" opacity="0.6" />
    </>
  ),
  torii: () => (
    <>
      <path d="M-23 -15 Q0 -21 23 -15" strokeWidth="4.2" />
      <path d="M-19 -8 L19 -8" strokeWidth="3" />
      <path d="M-12 -15 L-13 20 M12 -15 L13 20" strokeWidth="4" />
      <path d="M0 -17 L0 -8" strokeWidth="2.6" />
      <path d="M-17 20 L-9 20 M9 20 L17 20" strokeWidth="2.4" />
    </>
  ),
  ladle: () => (
    <>
      <path d="M-20 -18 L6 4" strokeWidth="2.4" />
      <rect x="2" y="0" width="13" height="10" rx="1.5" transform="rotate(-12 8 5)" fill={CREAM} fillOpacity="0.25" />
      <path d="M12 14 Q13 18 12 21 M7 15 Q8 19 7 22" strokeWidth="1.6" />
      <path d="M-20 18 Q-12 14 -4 18 T12 18" strokeWidth="1.4" opacity="0.6" />
    </>
  ),
  omikuji: () => (
    <>
      <rect x="-9" y="-21" width="18" height="40" rx="2" fill={CREAM} fillOpacity="0.15" />
      {text("吉", 4, 15, 800)}
      <path d="M-9 -12 L9 -12 M-9 12 L9 12" strokeWidth="1.2" />
      <path d="M-14 -21 Q0 -27 14 -21" strokeWidth="1.6" opacity="0.7" />
    </>
  ),
  pagoda: () => (
    <>
      {[
        [-18, 12, 18],
        [-14, 2, 14],
        [-10, -8, 10],
      ].map(([x0, y, x1], i) => (
        <g key={i}>
          <path d={`M${x0} ${y} Q0 ${y - 7} ${x1} ${y}`} strokeWidth="2.4" />
          <rect x={x0 + 5} y={y} width={(x1 - x0) - 10} height="5" strokeWidth="1.4" />
        </g>
      ))}
      <path d="M0 -15 L0 -23" />
      <circle cx="0" cy="-17" r="1.4" fill={CREAM} />
      <path d="M-20 20 L20 20" strokeWidth="2" />
    </>
  ),
  stamp: (hue) => (
    <>
      <circle r="19" fill="#d8443a" fillOpacity="0.9" stroke={CREAM} strokeWidth="1.6" />
      <circle r="15.5" stroke={CREAM} strokeWidth="1" strokeDasharray="2 1.6" />
      {text("参", 6, 17, 800)}
      <path d="M-24 -20 L-18 -14 M24 -20 L18 -14" strokeWidth="1.4" opacity="0.6" stroke={hue === "#000" ? CREAM : CREAM} />
    </>
  ),
  zzz: () => (
    <>
      <rect x="-19" y="10" width="38" height="9" rx="4" fill={CREAM} fillOpacity="0.25" />
      <path d="M-11 10 Q-11 -2 0 -2 Q11 -2 11 10" />
      <circle cx="0" cy="-8" r="4.5" />
      {text("Z", -12, 9)}
      <g transform="translate(9 -6)">{text("z", -12, 7)}</g>
      <g transform="translate(15 -12)">{text("z", -12, 6)}</g>
    </>
  ),
  legs: () => (
    <>
      <path d="M-16 14 Q-16 2 -4 2 L12 2 Q18 2 18 8 L18 14 Z" fill={CREAM} fillOpacity="0.22" />
      <path d="M-6 -20 L-12 -8 L-6 -8 L-11 2" strokeWidth="2.2" />
      <path d="M8 -22 L3 -11 L8 -11 L4 -2" strokeWidth="2.2" />
      <path d="M20 -12 L16 -5 L20 -5 L17 1" strokeWidth="1.6" />
      <path d="M-20 -14 L-24 -8" strokeWidth="1.4" opacity="0.7" />
    </>
  ),
  burst: () => (
    <>
      {burst(0, -3, 17, 14)}
      <circle cx="0" cy="-3" r="2.4" fill={CREAM} stroke="none" />
      <path d="M0 22 L0 15" strokeWidth="1.4" strokeDasharray="1.5 2" />
    </>
  ),
  bursts: () => (
    <>
      {burst(-9, -8, 10, 10)}
      {burst(10, -12, 7, 8)}
      {burst(7, 9, 8, 9)}
    </>
  ),
  cone: () => (
    <>
      <path d="M-8 4 L0 23 L8 4 Z" fill="#d9a45a" stroke={CREAM} />
      <path d="M-5 9 L3 17 M-2 6 L5 13 M5 9 L-3 17" stroke="#8a5a2a" strokeWidth="0.9" />
      <circle cx="-4" cy="-1" r="6" fill="#8a5ac8" stroke={CREAM} strokeWidth="1.4" />
      <circle cx="5" cy="-2" r="5.6" fill="#f2d36a" stroke={CREAM} strokeWidth="1.4" />
      <circle cx="0" cy="-10" r="6" fill="#7a4a2a" stroke={CREAM} strokeWidth="1.4" />
      <circle cx="-2" cy="-12" r="1.2" fill={CREAM} stroke="none" />
    </>
  ),
  stool: () => (
    <>
      <ellipse cx="-4" cy="-6" rx="11" ry="3.5" fill={CREAM} fillOpacity="0.3" />
      <path d="M-12 -5 L-15 20 M4 -5 L7 20 M-4 -3 L-4 20" />
      <path d="M-13 10 Q-4 13 5 10" strokeWidth="1.6" />
      <circle cx="14" cy="-10" r="6" fill="#8a5a2a" stroke={CREAM} strokeWidth="1.6" />
      <path d="M15 -16 L19 -23" strokeWidth="1.6" />
      <path d="M11 -12 Q14 -8 17 -12" strokeWidth="1" />
    </>
  ),
  lifeguard: () => (
    <>
      <path d="M-12 20 L-5 -6 M12 20 L5 -6" />
      <path d="M-9 8 L9 8 M-11 14 L11 14" strokeWidth="1.6" />
      <path d="M-8 -6 L8 -6 L8 -14" strokeWidth="2.4" />
      <path d="M-8 -6 L-8 -14" strokeWidth="1.6" />
      <path d="M8 -14 L8 -24 L16 -21 L8 -18" fill={CREAM} />
      <circle cx="-17" cy="-8" r="5.5" strokeWidth="2.8" />
      <circle cx="-17" cy="-8" r="2" strokeWidth="1" />
    </>
  ),
  shinai: () => (
    <>
      {shinai(-38)}
      {shinai(38)}
    </>
  ),
  "shinai-star": () => (
    <>
      <g transform="translate(0 4)">
        {shinai(-38)}
        {shinai(38)}
      </g>
      <path d={star(0, -14, 6.5)} fill={CREAM} stroke="none" />
    </>
  ),
  bag: () => (
    <>
      <path d="M-14 -6 L14 -6 L17 20 L-17 20 Z" fill={CREAM} fillOpacity="0.2" />
      <path d="M-7 -6 Q-7 -18 0 -18 Q7 -18 7 -6" />
      <circle cx="11" cy="6" r="6.5" fill={CREAM} />
      {text("¥", 9.5, 9, 900)}
    </>
  ),
  book: () => (
    <>
      <path d="M0 -12 Q-10 -18 -21 -14 L-21 16 Q-10 12 0 18 Q10 12 21 16 L21 -14 Q10 -18 0 -12 Z" fill={CREAM} fillOpacity="0.18" />
      <path d="M0 -12 L0 18" />
      {[-6, 0, 6].map((y) => (
        <g key={y} strokeWidth="1.1" opacity="0.75">
          <path d={`M-17 ${y - 3} Q-10 ${y - 6} -4 ${y - 2}`} />
          <path d={`M4 ${y - 2} Q10 ${y - 6} 17 ${y - 3}`} />
        </g>
      ))}
    </>
  ),
  guitar: () => (
    <g transform="rotate(35)">
      <path d="M0 2 C-9 2 -11 9 -8 13 C-12 17 -9 24 0 24 C9 24 12 17 8 13 C11 9 9 2 0 2 Z" fill={CREAM} fillOpacity="0.22" />
      <circle cx="0" cy="13" r="3" />
      <path d="M0 2 L0 -18" strokeWidth="3" />
      <rect x="-3" y="-25" width="6" height="7" rx="1" fill={CREAM} />
      <path d="M-1 20 L-1 -18 M1 20 L1 -18" strokeWidth="0.5" />
    </g>
  ),
  note: () => (
    <>
      <path d="M-4 12 L-4 -16 L14 -20 L14 8" />
      <path d="M-4 -9 L14 -13" strokeWidth="1.6" />
      <ellipse cx="-9" cy="13" rx="5.5" ry="4" transform="rotate(-20 -9 13)" fill={CREAM} />
      <ellipse cx="9" cy="9" rx="5.5" ry="4" transform="rotate(-20 9 9)" fill={CREAM} />
      <path d="M-20 -14 Q-17 -20 -14 -14 M-22 -6 Q-17 -14 -12 -6" strokeWidth="1.3" opacity="0.75" />
    </>
  ),
  setlist: () => (
    <>
      <rect x="-15" y="-21" width="30" height="40" rx="2" fill={CREAM} fillOpacity="0.15" />
      <path d="M-3 -24 L3 -24 L3 -19 L-3 -19 Z" fill={CREAM} />
      {[-11, -2, 7].map((y) => (
        <path key={y} d={`M0 ${y - 1} L10 ${y - 1}`} strokeWidth="1.6" />
      ))}
      <path d="M-11 -11 L-8 -8 L-4 -14 M-11 -2 L-8 1 L-4 -5 M-11 7 L-8 10 L-4 4" strokeWidth="1.5" />
    </>
  ),
  glass: () => (
    <>
      <path d="M-11 -12 L11 -12 L9 20 L-9 20 Z" fill={CREAM} fillOpacity="0.2" />
      <path d="M-11 -12 Q-11 -20 -4 -18 Q0 -24 5 -18 Q11 -20 11 -12" fill={CREAM} />
      <path d="M11 -4 Q19 -4 19 4 Q19 12 10 12" />
      {[[-4, 4], [2, 10], [-2, 14]].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="1.2" fill={CREAM} stroke="none" />
      ))}
    </>
  ),
  refill: () => (
    <>
      <path d="M-10 -8 L10 -8 L8 20 L-8 20 Z" fill={CREAM} fillOpacity="0.2" />
      <path d="M-9 2 L9 2" strokeWidth="1.4" opacity="0.7" />
      <path d="M3 -8 L8 -22 L13 -22" />
      <path d="M-22 -2 A13 13 0 0 1 -14 -18" strokeWidth="1.6" />
      <path d="M-14 -18 L-19 -18 M-14 -18 L-14 -13" strokeWidth="1.6" />
      <path d="M22 6 A13 13 0 0 1 16 20" strokeWidth="1.6" />
      <path d="M16 20 L21 20 M16 20 L16 15" strokeWidth="1.6" />
    </>
  ),
  onigiri: () => (
    <>
      <path d="M0 -20 Q4 -20 7 -15 L18 6 Q21 16 12 17 L-12 17 Q-21 16 -18 6 L-7 -15 Q-4 -20 0 -20 Z" fill={CREAM} />
      <path d="M-10 3 L10 3 L11 17 L-11 17 Z" fill="#1f2a24" stroke="none" />
      <path d="M-4 -9 L-2 -6 M3 -11 L5 -8" stroke="#1f2a24" strokeWidth="1.2" opacity="0.4" />
    </>
  ),
  coins: () => (
    <>
      <rect x="-20" y="-18" width="26" height="17" rx="2.5" fill={CREAM} fillOpacity="0.2" />
      <path d="M-20 -12 L6 -12" strokeWidth="3" />
      <path d="M-15 -5 L-8 -5" strokeWidth="1.4" />
      {[14, 8, 2].map((y) => (
        <ellipse key={y} cx="9" cy={y} rx="10" ry="3.6" fill="#3a6a4a" />
      ))}
      <ellipse cx="9" cy="-4" rx="10" ry="3.6" fill={CREAM} />
      {text("¥", -1.5, 6, 900)}
    </>
  ),
  receipt: () => (
    <>
      <path d="M-13 -22 L13 -22 L13 20 L9 17 L5 20 L1 17 L-3 20 L-7 17 L-11 20 L-13 18 Z" fill={CREAM} fillOpacity="0.15" />
      {[-15, -9, -3, 3].map((y) => (
        <path key={y} d={`M-8 ${y} L2 ${y} M6 ${y} L9 ${y}`} strokeWidth="1.4" />
      ))}
      <path d="M-8 10 L9 10" strokeWidth="2.2" />
      <path d={star(17, -18, 4)} fill={CREAM} stroke="none" />
    </>
  ),
  books: () => (
    <>
      <rect x="-20" y="-14" width="8" height="32" rx="1" fill={CREAM} fillOpacity="0.25" />
      <rect x="-11" y="-20" width="9" height="38" rx="1" />
      <rect x="-1" y="-10" width="7" height="28" rx="1" fill={CREAM} fillOpacity="0.25" />
      <path d="M9 18 L16 -16 L22 -15 L15 19 Z" />
      <path d="M-11 -12 L-2 -12 M-11 10 L-2 10 M-20 -6 L-12 -6" strokeWidth="1.2" />
      <path d="M-24 18 L24 18" />
    </>
  ),
  drum: () => (
    <>
      <ellipse cx="0" cy="-6" rx="17" ry="6" fill={CREAM} fillOpacity="0.25" />
      <path d="M-17 -6 L-17 12 Q0 22 17 12 L17 -6" />
      <path d="M-17 0 L-10 14 M-6 2 L0 17 M6 2 L10 16 M17 0" strokeWidth="1.2" opacity="0.7" />
      <path d="M-10 -24 L2 -9 M12 -25 L4 -9" strokeWidth="2.6" />
      <circle cx="-10" cy="-24" r="2" fill={CREAM} stroke="none" />
      <circle cx="12" cy="-25" r="2" fill={CREAM} stroke="none" />
    </>
  ),
  skateboard: () => (
    <g transform="rotate(-14)">
      <path d="M-22 -2 Q-24 -6 -19 -6 L19 -6 Q24 -6 22 -2 L20 0 L-20 0 Z" fill={CREAM} fillOpacity="0.3" />
      <circle cx="-13" cy="5" r="3.4" fill={CREAM} />
      <circle cx="13" cy="5" r="3.4" fill={CREAM} />
      <path d="M-14 -14 Q-6 -24 4 -18 M8 -20 L14 -24 M10 -14 L17 -16" strokeWidth="1.4" opacity="0.8" />
    </g>
  ),
  boat: () => (
    <>
      <path d="M-20 4 L20 4 L13 14 L-13 14 Z" fill={CREAM} fillOpacity="0.3" />
      <path d="M-24 6 Q-4 -2 24 6" strokeWidth="1.6" />
      <path d="M0 4 L0 -20 L12 -2 Z" fill={CREAM} />
      <path d="M-22 20 Q-14 16 -6 20 T10 20 T24 20" strokeWidth="1.6" opacity="0.7" />
    </>
  ),
  bell: () => (
    <>
      <path d="M-12 8 L-12 -2 A12 12 0 0 1 12 -2 L12 8 L15 12 L-15 12 Z" fill={CREAM} fillOpacity="0.25" />
      <circle cx="0" cy="16" r="3" fill={CREAM} />
      <path d="M0 -14 L0 -18" />
      <path d="M-20 -10 Q-23 -2 -20 6 M20 -10 Q23 -2 20 6" strokeWidth="1.5" opacity="0.8" />
    </>
  ),
  buddy: () => (
    <>
      <circle cx="-7" cy="-12" r="6" fill={CREAM} />
      <circle cx="9" cy="-8" r="5.5" fill={CREAM} fillOpacity="0.55" />
      <path d="M-15 10 Q-7 -3 1 10 M3 12 Q9 1 16 12" />
      <circle cx="-14" cy="17" r="4" strokeWidth="1.6" />
      <circle cx="14" cy="17" r="4" strokeWidth="1.6" />
      <path d="M-10 17 L10 17" strokeWidth="1.6" />
    </>
  ),
  mountain: () => (
    <>
      <path d="M-24 16 L-6 -14 L2 -2 L8 -10 L24 16 Z" fill={CREAM} fillOpacity="0.22" />
      <path d="M-11 -6 L-6 -14 L-1 -6 L-4 -4 L-6 -7 L-8 -4 Z" fill={CREAM} />
      <path d="M8 -10 L8 -24 L16 -21 L8 -18" fill={CREAM} />
      <path d="M-10 16 L-10 10 L-2 10 L-2 16 M-12 10 L0 10" strokeWidth="1.4" />
    </>
  ),
  fire: () => (
    <>
      <path d="M0 -22 C8 -12 14 -4 10 6 C8 12 -8 12 -10 6 C-13 -2 -6 -6 -4 -12 C-2 -6 2 -4 2 -8 C2 -14 0 -18 0 -22 Z" fill={CREAM} fillOpacity="0.85" />
      <path d="M-18 18 L18 10 M-18 10 L18 18" strokeWidth="3" />
    </>
  ),
  tent: () => (
    <>
      <path d="M-22 16 L0 -18 L22 16 Z" fill={CREAM} fillOpacity="0.22" />
      <path d="M0 -18 L-6 16 M0 -18 L6 16" strokeWidth="1.4" />
      <path d="M-4 16 Q0 4 4 16 Z" fill={CREAM} />
      <path d="M0 -18 L0 -24 M14 -18 L16 -16 M18 -12 L20 -10" strokeWidth="1.4" />
    </>
  ),
  umbrella: () => (
    <>
      <path d="M-20 -4 A20 18 0 0 1 20 -4 Q15 -8 10 -4 Q5 -8 0 -4 Q-5 -8 -10 -4 Q-15 -8 -20 -4 Z" fill={CREAM} fillOpacity="0.85" />
      <path d="M0 -4 L4 20" />
      <path d="M-18 16 L14 16 L18 10" strokeWidth="2.6" />
      <circle cx="16" cy="-18" r="3.5" strokeWidth="1.5" />
    </>
  ),
  waves: () => (
    <>
      <circle cx="-2" cy="-10" r="5" fill={CREAM} />
      <path d="M-18 -2 Q-10 -8 -4 -2 M6 -6 Q12 -10 18 -4" strokeWidth="2" />
      <path d="M-22 6 Q-15 1 -8 6 T6 6 T20 6" />
      <path d="M-20 15 Q-13 10 -6 15 T8 15 T22 15" strokeWidth="1.6" opacity="0.7" />
    </>
  ),
  chair: () => (
    <>
      <path d="M-10 -20 L-10 4 L12 4" strokeWidth="2.8" />
      <path d="M-10 -20 L-4 -20 L-4 2" strokeWidth="1.4" opacity="0.7" />
      <path d="M-10 4 L-12 20 M12 4 L14 20 M-6 4 L-6 20 M8 4 L9 20" />
      <path d="M-13 4 L14 4" strokeWidth="3.4" />
    </>
  ),
  daikichi: () => (
    <>
      <rect x="-9" y="-22" width="18" height="40" rx="2" fill={CREAM} fillOpacity="0.92" />
      {text("大", -6, 12, 900)}
      {text("吉", 9, 12, 900)}
      <path d={star(16, -16, 5)} fill={CREAM} stroke="none" />
      <path d={star(-17, 10, 3.5)} fill={CREAM} stroke="none" />
    </>
  ),
  knot: () => (
    <>
      <path d="M-24 -8 L24 -8" strokeWidth="1.6" />
      <path d="M-4 -8 C-12 -2 -4 6 0 0 C4 6 12 -2 4 -8" fill={CREAM} fillOpacity="0.3" />
      <path d="M-2 0 L-6 18 M2 0 L6 18" strokeWidth="1.8" />
      <path d="M-18 -8 L-16 0 M16 -8 L18 -2" strokeWidth="1.2" opacity="0.7" />
    </>
  ),
  cushion: () => (
    <>
      <path d="M-20 10 Q-20 4 -14 4 L14 4 Q20 4 20 10 Q20 16 14 16 L-14 16 Q-20 16 -20 10 Z" fill={CREAM} fillOpacity="0.3" />
      <circle cx="0" cy="-14" r="5.5" fill={CREAM} />
      <path d="M-8 4 Q-8 -6 0 -6 Q8 -6 8 4" fill={CREAM} />
    </>
  ),
  bun: () => (
    <>
      <path d="M-18 4 Q-18 -8 0 -8 Q18 -8 18 4 Z" fill="#d9a45a" stroke={CREAM} />
      <path d="M-17 6 L17 6" strokeWidth="5" stroke="#8a5ac8" />
      <path d="M-18 9 Q-18 16 0 16 Q18 16 18 9 Z" fill="#d9a45a" stroke={CREAM} />
      <path d="M-8 -4 L-6 -6 M2 -5 L4 -7 M10 -3 L12 -5" strokeWidth="1.2" />
    </>
  ),
  target: () => (
    <>
      <path d="M-4 -22 L4 -22 L5 18 L-5 18 Z" fill={CREAM} fillOpacity="0.3" />
      <path d="M-5 -12 L5 -12 M-5 -2 L5 -2 M-5 8 L5 8" strokeWidth="1.6" />
      <path d="M-14 20 L14 20" strokeWidth="2.6" />
      <path d="M-20 -10 L-10 -4 M20 -14 L10 -6" strokeWidth="1.6" opacity="0.8" />
    </>
  ),
  fan: () => (
    <>
      <path d="M0 14 L-20 -10 A26 26 0 0 1 20 -10 Z" fill={CREAM} fillOpacity="0.85" />
      {[-12, -4, 4, 12].map((x) => (
        <path key={x} d={`M0 14 L${x * 1.5} -14`} strokeWidth="1" opacity="0.5" stroke="#3a2a1a" />
      ))}
      <path d="M0 14 L0 20" strokeWidth="3" />
    </>
  ),
  train: () => (
    <>
      <rect x="-14" y="-20" width="28" height="32" rx="6" fill={CREAM} fillOpacity="0.25" />
      <rect x="-10" y="-15" width="20" height="10" rx="2" fill={CREAM} />
      <circle cx="-7" cy="4" r="2.4" fill={CREAM} />
      <circle cx="7" cy="4" r="2.4" fill={CREAM} />
      <path d="M-8 12 L-13 20 M8 12 L13 20 M-15 20 L15 20" />
    </>
  ),
  bus: () => (
    <>
      <rect x="-20" y="-14" width="40" height="24" rx="4" fill={CREAM} fillOpacity="0.25" />
      {[-15, -6, 3].map((x) => (
        <rect key={x} x={x} y="-10" width="7" height="7" rx="1" fill={CREAM} />
      ))}
      <path d="M12 -10 L17 -10 L17 6 L12 6 Z" fill={CREAM} fillOpacity="0.6" />
      <circle cx="-11" cy="12" r="4" fill={CREAM} />
      <circle cx="11" cy="12" r="4" fill={CREAM} />
    </>
  ),
  chopsticks: () => (
    <>
      <path d="M-16 4 Q-16 20 0 20 Q16 20 16 4 Z" fill={CREAM} fillOpacity="0.3" />
      <path d="M-18 4 L18 4" />
      <path d="M-8 -2 Q-4 -10 2 -6 M2 0 Q6 -8 10 -4" strokeWidth="1.4" opacity="0.8" />
      <path d="M6 2 L22 -22 M10 2 L24 -18" strokeWidth="2" />
    </>
  ),
  drop: () => (
    <>
      <path d="M0 -22 C10 -8 14 0 14 6 A14 14 0 0 1 -14 6 C-14 0 -10 -8 0 -22 Z" fill={CREAM} fillOpacity="0.85" />
      <path d="M-6 4 Q-6 10 0 12" strokeWidth="2" stroke="#2a7ab8" />
    </>
  ),
  sun: () => (
    <>
      <circle r="9" fill={CREAM} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return <path key={i} d={`M${(Math.cos(a) * 14).toFixed(1)} ${(Math.sin(a) * 14).toFixed(1)} L${(Math.cos(a) * 21).toFixed(1)} ${(Math.sin(a) * 21).toFixed(1)}`} />;
      })}
      <path d="M-4 -2 L-2 0 M2 -2 L4 0 M-3 4 Q0 2 3 4" stroke="#c84a2a" strokeWidth="1.4" />
    </>
  ),
  bento: () => (
    <>
      <rect x="-20" y="-14" width="40" height="30" rx="3" fill={CREAM} fillOpacity="0.2" />
      <path d="M2 -14 L2 16 M2 0 L20 0" />
      <circle cx="-9" cy="1" r="6" fill={CREAM} />
      <circle cx="-9" cy="1" r="1.8" fill="#c8302b" stroke="none" />
      <circle cx="9" cy="-7" r="3" fill={CREAM} />
      <circle cx="15" cy="-6" r="2.6" fill={CREAM} />
      <path d="M7 8 L17 8 M7 12 L15 12" strokeWidth="1.6" />
    </>
  ),
  soda: () => (
    <>
      <path d="M-10 -8 L10 -8 L6 18 L-6 18 Z" fill="#57b36a" fillOpacity="0.6" />
      <path d="M-11 -8 Q-11 -20 0 -20 Q11 -20 11 -8 Z" fill={CREAM} />
      <circle cx="4" cy="-22" r="3" fill="#d1302b" stroke="none" />
      <path d="M-4 -18 L-12 -26" strokeWidth="1.6" />
      <circle cx="-2" cy="4" r="1.3" fill={CREAM} stroke="none" />
      <circle cx="2" cy="10" r="1" fill={CREAM} stroke="none" />
    </>
  ),
  plate: () => (
    <>
      <ellipse cx="0" cy="6" rx="22" ry="10" fill={CREAM} fillOpacity="0.25" />
      <ellipse cx="-3" cy="3" rx="10" ry="6" fill="#7a3a1a" stroke={CREAM} />
      <path d="M-9 1 Q-3 -3 3 1" stroke="#c8402f" strokeWidth="2" />
      <circle cx="12" cy="5" r="4" fill={CREAM} />
      <path d="M-24 -16 L-16 -2 M20 -18 L14 -4" strokeWidth="1.6" />
    </>
  ),
  burger: () => (
    <>
      <path d="M-18 -4 Q-18 -18 0 -18 Q18 -18 18 -4 Z" fill="#d9a45a" stroke={CREAM} />
      <path d="M-19 0 L19 0" strokeWidth="3" stroke="#57b36a" />
      <rect x="-18" y="3" width="36" height="6" rx="3" fill="#6a3a1a" stroke={CREAM} />
      <path d="M-18 12 L18 12 Q18 18 0 18 Q-18 18 -18 12 Z" fill="#d9a45a" stroke={CREAM} />
      <path d="M-8 -12 L-7 -13 M0 -14 L1 -15 M8 -12 L9 -13" strokeWidth="1.2" />
    </>
  ),
  can: () => (
    <>
      <rect x="-9" y="-18" width="18" height="34" rx="3" fill={CREAM} fillOpacity="0.3" />
      <ellipse cx="0" cy="-18" rx="9" ry="3" fill={CREAM} />
      <path d="M-9 -4 L9 -4 M-9 6 L9 6" strokeWidth="1.4" />
      <path d="M14 12 L22 20 M14 20 L22 12" strokeWidth="1.4" opacity="0.7" />
      <path d="M-20 -10 Q-16 -14 -20 -18" strokeWidth="1.4" opacity="0.7" />
    </>
  ),
  coffee: () => (
    <>
      <path d="M-14 -4 L12 -4 L10 16 L-12 16 Z" fill={CREAM} fillOpacity="0.3" />
      <path d="M12 0 Q20 0 20 6 Q20 12 11 12" />
      <path d="M-6 -10 Q-9 -14 -6 -18 M2 -10 Q-1 -14 2 -20" strokeWidth="1.6" />
      <path d="M-20 20 L20 20" strokeWidth="2.4" />
    </>
  ),
  card: () => (
    <>
      <rect x="-20" y="-14" width="32" height="22" rx="3" fill={CREAM} fillOpacity="0.25" />
      <path d="M-20 -7 L12 -7" strokeWidth="3.4" />
      <path d="M-15 2 L-6 2" strokeWidth="1.4" />
      <circle cx="13" cy="11" r="8" fill={CREAM} />
      {text("¥", 14.5, 10, 900)}
    </>
  ),
  hands: () => (
    <>
      <path d="M-24 14 L-9 3" strokeWidth="6" />
      <path d="M24 14 L9 3" strokeWidth="6" opacity="0.6" />
      <path d="M-11 4 Q-12 -6 -2 -7 L8 -6 Q12 -5 11 0 Q10 6 2 7 L-6 7 Q-10 7 -11 4 Z" fill={CREAM} />
      <path d="M-3 -7 L-3 6 M2 -6 L2 7" stroke="#3a2a2a" strokeWidth="0.9" opacity="0.45" />
      <path d="M-8 -16 L-6 -12 M0 -20 L0 -14 M8 -16 L6 -12" strokeWidth="1.6" />
    </>
  ),
  heart: () => <path d="M0 18 C-24 2 -18 -20 0 -8 C18 -20 24 2 0 18 Z" fill={CREAM} fillOpacity="0.85" />,
  hearts: () => (
    <>
      <path d="M-6 14 C-24 2 -20 -14 -6 -5 C8 -14 12 2 -6 14 Z" fill={CREAM} fillOpacity="0.85" />
      <path d="M12 0 C2 -7 5 -16 12 -11 C19 -16 22 -7 12 0 Z" fill={CREAM} fillOpacity="0.5" />
      <path d="M14 12 Q18 6 22 12 M-22 -14 Q-18 -20 -14 -14" strokeWidth="1.3" opacity="0.7" />
    </>
  ),
  palm: () => (
    <>
      <path d="M-10 16 L-10 -2 M-10 -2 L-12 -16 M-5 -3 L-5 -20 M0 -2 L2 -18 M4 0 L8 -12 M-10 4 L-18 -4" strokeWidth="3" />
      <path d="M-10 16 Q4 18 6 4 L4 0" strokeWidth="3" />
      <path d="M12 -18 L18 -22 M14 -10 L21 -10 M12 -2 L18 2" strokeWidth="1.6" />
    </>
  ),
  wave: () => (
    <>
      <path d="M-4 18 L-4 -2 M-4 -2 L-8 -16 M0 -3 L0 -20 M4 -2 L7 -17 M8 0 L13 -11 M-4 4 L-12 -4" strokeWidth="3" />
      <path d="M-4 18 Q10 18 12 4 L8 0" strokeWidth="3" />
      <path d="M-20 -14 Q-24 -6 -20 2 M18 -22 Q24 -14 22 -6" strokeWidth="1.5" opacity="0.8" />
    </>
  ),
  paw: () => (
    <>
      <ellipse cx="0" cy="8" rx="9" ry="8" fill={CREAM} />
      {[[-12, -4], [-5, -13], [5, -13], [12, -4]].map(([x, y]) => (
        <ellipse key={x} cx={x} cy={y} rx="4" ry="5" fill={CREAM} />
      ))}
    </>
  ),
  fist: () => (
    <>
      <path d="M-14 -8 Q-14 -16 -6 -16 L10 -16 Q16 -16 16 -8 L16 6 Q16 14 6 14 L-6 14 Q-14 14 -14 6 Z" fill={CREAM} fillOpacity="0.3" />
      <path d="M-6 -16 L-6 -4 M2 -16 L2 -4 M10 -16 L10 -4 M-14 -2 L6 -2" strokeWidth="1.6" />
      <path d="M-22 -18 L-17 -13 M-24 -6 L-18 -6 M-22 6 L-17 2" strokeWidth="1.6" />
    </>
  ),
  dizzy: () => (
    <>
      <circle r="10" fill={CREAM} fillOpacity="0.3" />
      <path d="M-6 -4 L-2 0 M-2 -4 L-6 0 M2 -4 L6 0 M6 -4 L2 0" strokeWidth="1.6" />
      <path d="M-3 5 Q0 3 3 5" strokeWidth="1.4" />
      <ellipse cx="0" cy="-14" rx="16" ry="4" strokeWidth="1.2" strokeDasharray="2 2.4" />
      <path d={star(-14, -14, 3)} fill={CREAM} stroke="none" />
      <path d={star(13, -15, 2.5)} fill={CREAM} stroke="none" />
    </>
  ),
  lightning: () => <path d="M4 -24 L-12 2 L-1 2 L-6 22 L12 -6 L1 -6 Z" fill={CREAM} fillOpacity="0.85" />,
  orb: () => (
    <>
      <circle r="10" fill={CREAM} fillOpacity="0.85" />
      <circle r="16" strokeWidth="1.4" strokeDasharray="3 3" />
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        return <path key={i} d={`M${(Math.cos(a) * 19).toFixed(1)} ${(Math.sin(a) * 19).toFixed(1)} L${(Math.cos(a) * 24).toFixed(1)} ${(Math.sin(a) * 24).toFixed(1)}`} strokeWidth="1.6" />;
      })}
    </>
  ),
  elements: () => (
    <>
      {["#ffe27a", "#ff7a7a", "#8ae0c8", "#b08aff", "#ff9a4a", "#a8dcff", "#7aa8ff", "#ffffff"].map((c, i) => {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        return <circle key={i} cx={(Math.cos(a) * 15).toFixed(1)} cy={(Math.sin(a) * 15).toFixed(1)} r="4.2" fill={c} stroke={CREAM} strokeWidth="1" />;
      })}
      <path d={star(0, 0, 7)} fill={CREAM} stroke="none" />
    </>
  ),
  skull: () => (
    <>
      <path d="M-13 4 Q-16 -18 0 -18 Q16 -18 13 4 L9 6 L9 13 L-9 13 L-9 6 Z" fill={CREAM} fillOpacity="0.88" />
      <circle cx="-5" cy="-5" r="3.4" fill="#2a1a2a" stroke="none" />
      <circle cx="5" cy="-5" r="3.4" fill="#2a1a2a" stroke="none" />
      <path d="M-4 13 L-4 8 M0 13 L0 8 M4 13 L4 8" stroke="#2a1a2a" strokeWidth="1.2" />
      <path d="M-22 18 L-14 14 M22 18 L14 14" strokeWidth="1.6" />
    </>
  ),
  lightstick: () => (
    <g transform="rotate(20)">
      <rect x="-3.5" y="4" width="7" height="16" rx="2" fill={CREAM} />
      <rect x="-5" y="-22" width="10" height="26" rx="5" fill="#ff6ad5" fillOpacity="0.7" stroke={CREAM} />
      <path d="M-12 -18 L-16 -22 M12 -14 L17 -16 M10 -26 L13 -30" strokeWidth="1.5" />
    </g>
  ),
  gong: () => (
    <>
      <path d="M-24 4 L24 4" strokeWidth="1.4" />
      {[-16, -5, 6, 17].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="0" rx="5" ry="3" fill={CREAM} fillOpacity="0.6" />
          <circle cx={x} cy="-1" r="1.6" fill={CREAM} stroke="none" />
        </g>
      ))}
      <path d="M-8 18 L2 6 M8 20 L14 8" strokeWidth="2" />
    </>
  ),
  ticket: () => (
    <>
      <path d="M-20 -10 L20 -10 L20 -3 A3 3 0 0 0 20 3 L20 10 L-20 10 L-20 3 A3 3 0 0 0 -20 -3 Z" fill={CREAM} fillOpacity="0.85" />
      <path d="M8 -10 L8 10" stroke="#2a4a8a" strokeDasharray="2 2" strokeWidth="1.2" />
      <path d="M-14 -3 L2 -3 M-14 3 L-2 3" stroke="#2a4a8a" strokeWidth="1.6" />
      <path d={star(14, 0, 3.5)} fill="#2a4a8a" stroke="none" />
    </>
  ),
  console: () => (
    <>
      <path d="M-20 8 L20 8 L16 18 L-16 18 Z" fill={CREAM} fillOpacity="0.3" />
      <rect x="-18" y="-16" width="16" height="12" rx="1.5" fill={CREAM} fillOpacity="0.85" />
      <rect x="2" y="-16" width="16" height="12" rx="1.5" fill={CREAM} fillOpacity="0.85" />
      <path d="M-10 -4 L-10 8 M10 -4 L10 8" strokeWidth="1.6" />
      <circle cx="-8" cy="13" r="1.6" fill={CREAM} stroke="none" />
      <circle cx="0" cy="13" r="1.6" fill={CREAM} stroke="none" />
      <circle cx="8" cy="13" r="1.6" fill={CREAM} stroke="none" />
    </>
  ),
  bed: () => (
    <>
      <path d="M-20 -18 L-20 18 M20 -18 L20 18" />
      <path d="M-20 -6 L20 -6 M-20 12 L20 12" strokeWidth="2.6" />
      <rect x="-17" y="-12" width="8" height="5" rx="2" fill={CREAM} />
      <rect x="-17" y="6" width="8" height="5" rx="2" fill={CREAM} />
      <text x="10" y="-10" textAnchor="middle" fontSize="7" fontWeight="900" fill={CREAM} stroke="none">z</text>
    </>
  ),
  sprout: () => (
    <>
      <path d="M-14 8 L14 8 L11 20 L-11 20 Z" fill={CREAM} fillOpacity="0.3" />
      <path d="M0 8 L0 -8" />
      <path d="M0 -4 C-4 -16 -16 -16 -18 -12 C-14 -6 -6 -4 0 -4 Z" fill={CREAM} fillOpacity="0.85" />
      <path d="M0 -8 C4 -20 16 -20 18 -16 C14 -10 6 -8 0 -8 Z" fill={CREAM} fillOpacity="0.6" />
    </>
  ),
  question: () => (
    <>
      <path d="M-9 -10 Q-9 -20 0 -20 Q10 -20 10 -11 Q10 -4 2 -1 Q0 1 0 6" strokeWidth="3.4" />
      <circle cx="0" cy="14" r="2.8" fill={CREAM} stroke="none" />
      <path d="M-20 -6 Q-24 0 -20 6 M20 -6 Q24 0 20 6" strokeWidth="1.4" opacity="0.7" />
    </>
  ),
  frame: () => (
    <>
      <rect x="-18" y="-16" width="36" height="28" rx="1" strokeWidth="3" />
      <path d="M-14 8 L-4 -4 L2 2 L8 -6 L14 8 Z" fill={CREAM} fillOpacity="0.6" />
      <circle cx="-8" cy="-8" r="3" fill={CREAM} stroke="none" />
      <path d="M-6 18 L6 18" strokeWidth="1.6" />
    </>
  ),
  cards: () => (
    <>
      <rect x="-18" y="-14" width="20" height="28" rx="2" transform="rotate(-12 -8 0)" fill={CREAM} fillOpacity="0.3" />
      <rect x="-6" y="-16" width="20" height="28" rx="2" fill={CREAM} fillOpacity="0.85" />
      <path d="M-2 -10 L10 -10 M-2 -5 L10 -5 M-2 0 L6 0" stroke="#2a5a5a" strokeWidth="1.4" />
      <circle cx="16" cy="12" r="4" strokeWidth="1.6" />
    </>
  ),
  moon: () => (
    <>
      <path d="M-4 -19 A18 18 0 1 0 14 10 A14 14 0 1 1 -4 -19 Z" fill={CREAM} />
      <circle cx="14" cy="-12" r="5" strokeWidth="1.6" />
      <path d="M10 -13 Q14 -10 18 -13" strokeWidth="1" />
      <path d={star(-17, 14, 3)} fill={CREAM} stroke="none" />
      <path d={star(19, 15, 2)} fill={CREAM} stroke="none" />
    </>
  ),
  globe: () => (
    <>
      <circle r="15" />
      <ellipse rx="6" ry="15" strokeWidth="1.4" />
      <path d="M-15 0 L15 0 M-13 -7 L13 -7 M-13 7 L13 7" strokeWidth="1.2" />
      <path d="M-22 12 Q-4 -30 22 -10" strokeWidth="1.4" strokeDasharray="2 2.4" />
      <path d="M22 -10 L17 -11 M22 -10 L19 -6" strokeWidth="1.6" />
    </>
  ),
  crown: () => (
    <>
      <path d="M-17 8 L-20 -12 L-9 -3 L0 -18 L9 -3 L20 -12 L17 8 Z" fill={CREAM} fillOpacity="0.25" />
      <path d="M-17 8 L17 8 L16 14 L-16 14 Z" fill={CREAM} />
      {[-20, 0, 20].map((x) => (
        <circle key={x} cx={x} cy={x ? -12 : -18} r="2.4" fill={CREAM} stroke="none" />
      ))}
      <path d="M-22 18 Q-26 6 -20 -2 M22 18 Q26 6 20 -2" strokeWidth="1.4" />
      {[-24, -23, -22].map((y, i) => (
        <g key={i}>
          <ellipse cx={-23 + i} cy={12 - i * 6} rx="2.6" ry="1.4" transform={`rotate(-50 ${-23 + i} ${12 - i * 6})`} fill={CREAM} stroke="none" />
          <ellipse cx={23 - i} cy={12 - i * 6} rx="2.6" ry="1.4" transform={`rotate(50 ${23 - i} ${12 - i * 6})`} fill={CREAM} stroke="none" />
        </g>
      ))}
    </>
  ),
};
