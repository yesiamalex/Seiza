/**
 * The fish of the Seisda log, drawn: each kind from its own field marks
 * (the galunggong's scutes and gill spot, the bisugo's tail thread, the
 * tulingan's wavy back and finlets, the pampano's sickle fins, the
 * lapu-lapu's round tail and big mouth, the malasugi's spear and sail…),
 * over a shared body: its outline sampled from a profile, a back-to-belly
 * gradient, scales, a wet sheen, fins with rays, a gill cover and an eye
 * with a glint. Uncaught, the same shape in silhouette. And the tsinelas,
 * a rubber flip-flop seen from above, seaweed and all.
 */
import { useId } from "react";
import type { FishKind } from "./fish";

type Tail = "fork" | "deepfork" | "lunate" | "round" | "square" | "filament";
interface Look {
  tail: Tail;
  /** Along the back: spines, one long low fin, two (spiny then soft), a sickle up front, or a sail. */
  dorsal: "spiny" | "low" | "split" | "sickle" | "sail";
  finlets?: boolean;
  /** Bony plates along the side toward the tail (jacks and scads). */
  scutes?: boolean;
  /** A dark spot on the shoulder, or a row of them. */
  spot?: "shoulder" | "row";
  /** Marks on the back: wavy lines (tunas), or upright bars. */
  bars?: "wavy" | "upright";
  mouth?: "big" | "small";
  /** A blunt, steep forehead. */
  steep?: boolean;
  bill?: boolean;
}

const LOOKS: Record<string, Look> = {
  galunggong: { tail: "fork", dorsal: "split", scutes: true, spot: "shoulder" },
  tamban: { tail: "deepfork", dorsal: "low", spot: "row", mouth: "small" },
  sapsap: { tail: "fork", dorsal: "spiny", mouth: "small", steep: true },
  alumahan: { tail: "deepfork", dorsal: "split", finlets: true, spot: "shoulder" },
  "dalagang-bukid": { tail: "deepfork", dorsal: "low", mouth: "small" },
  bisugo: { tail: "filament", dorsal: "spiny" },
  danggit: { tail: "square", dorsal: "spiny", mouth: "small" },
  tulingan: { tail: "lunate", dorsal: "split", finlets: true, bars: "wavy" },
  bangus: { tail: "deepfork", dorsal: "low", mouth: "small" },
  pampano: { tail: "deepfork", dorsal: "sickle", steep: true },
  "maya-maya": { tail: "square", dorsal: "spiny", mouth: "big" },
  "lapu-lapu": { tail: "round", dorsal: "spiny", mouth: "big" },
  talakitok: { tail: "deepfork", dorsal: "split", scutes: true, steep: true, mouth: "big" },
  tanigue: { tail: "lunate", dorsal: "split", finlets: true, bars: "wavy" },
  malasugi: { tail: "lunate", dorsal: "sail", bill: true, bars: "upright" },
};

const SHADOW = "#2a2d33";
const f = (n: number) => n.toFixed(1);

export function FishPicture({ kind, width = 140, dark = false }: { kind: FishKind; width?: number; dark?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const box = { width, height: (width * 60) / 120 };
  if (kind.junk) return <Tsinelas uid={uid} dark={dark} {...box} />;
  const look = LOOKS[kind.id] ?? { tail: "fork", dorsal: "spiny" };
  const [back, belly, fin] = dark ? [SHADOW, SHADOW, SHADOW] : kind.colors;
  const id = (k: string) => `f${uid}${k}`;

  // The body: nose at the left, the tail's root at the right, half-depth H.
  const shape = kind.shape ?? "normal";
  const H = shape === "deep" ? 17 : shape === "long" ? 8.5 : shape === "slim" ? 11 : 13.5;
  const nose = look.bill ? 22 : shape === "long" ? 8 : 12;
  const root = shape === "deep" ? 90 : 93;
  const cy = 30;
  const peak = shape === "deep" ? 0.42 : 0.38;
  const half = (u: number, top: boolean) => {
    // u: 0 at the nose, 1 at the tail's root.
    const r = u < peak ? Math.sin(((u / peak) * Math.PI) / 2) ** (top && look.steep ? 0.55 : 0.8) : Math.cos((((u - peak) / (1 - peak)) * Math.PI) / 2) ** 0.75;
    return H * (0.2 + 0.8 * r) * (top ? 1 : 0.9) * (u < 0.015 ? u / 0.015 : 1);
  };
  const X = (u: number) => nose + (root - nose) * u;
  const N = 28;
  let outline = `M${f(nose)} ${cy}`;
  for (let k = 1; k <= N; k++) outline += ` L${f(X(k / N))} ${f(cy - half(k / N, true))}`;
  for (let k = N; k >= 0; k--) outline += ` L${f(X(k / N))} ${f(cy + half(k / N, false))}`;
  outline += "Z";
  const topAt = (u: number) => cy - half(u, true);
  const botAt = (u: number) => cy + half(u, false);
  const wrist = half(1, true);

  // The tail.
  const T = Math.max(H * 1.05, 12);
  const tx = root - 1;
  const tails: Record<Tail, string> = {
    fork: `M${tx} ${cy - wrist} Q${tx + 10} ${cy - T * 0.6} ${tx + 21} ${cy - T} Q${tx + 14} ${cy - 2} ${tx + 11} ${cy} Q${tx + 14} ${cy + 2} ${tx + 21} ${cy + T} Q${tx + 10} ${cy + T * 0.6} ${tx} ${cy + wrist}Z`,
    deepfork: `M${tx} ${cy - wrist} Q${tx + 10} ${cy - T * 0.7} ${tx + 22} ${cy - T * 1.05} Q${tx + 13} ${cy - T * 0.3} ${tx + 7} ${cy} Q${tx + 13} ${cy + T * 0.3} ${tx + 22} ${cy + T * 1.05} Q${tx + 10} ${cy + T * 0.7} ${tx} ${cy + wrist}Z`,
    lunate: `M${tx} ${cy - wrist} Q${tx + 6} ${cy - T * 0.5} ${tx + 20} ${cy - T * 1.15} Q${tx + 12} ${cy - T * 0.4} ${tx + 9} ${cy} Q${tx + 12} ${cy + T * 0.4} ${tx + 20} ${cy + T * 1.15} Q${tx + 6} ${cy + T * 0.5} ${tx} ${cy + wrist}Z`,
    round: `M${tx} ${cy - wrist} C${tx + 8} ${cy - T * 0.8} ${tx + 22} ${cy - T * 0.7} ${tx + 22} ${cy} C${tx + 22} ${cy + T * 0.7} ${tx + 8} ${cy + T * 0.8} ${tx} ${cy + wrist}Z`,
    square: `M${tx} ${cy - wrist} Q${tx + 8} ${cy - T * 0.7} ${tx + 19} ${cy - T * 0.85} Q${tx + 17} ${cy} ${tx + 19} ${cy + T * 0.85} Q${tx + 8} ${cy + T * 0.7} ${tx} ${cy + wrist}Z`,
    filament: `M${tx} ${cy - wrist} Q${tx + 10} ${cy - T * 0.6} ${tx + 20} ${cy - T * 0.95} L${tx + 30} ${cy - T * 1.25} L${tx + 21} ${cy - T * 0.8} Q${tx + 13} ${cy - 2} ${tx + 11} ${cy} Q${tx + 14} ${cy + 2} ${tx + 20} ${cy + T * 0.95} Q${tx + 10} ${cy + T * 0.6} ${tx} ${cy + wrist}Z`,
  };
  // Rays fanning out across it.
  const tailRays = [-0.8, -0.5, -0.2, 0.2, 0.5, 0.8].map((k) => `M${tx + 2} ${f(cy + k * wrist * 0.6)} L${f(tx + 17)} ${f(cy + k * T * 0.85)}`).join(" ");

  // Along the back.
  const finPath = (u0: number, u1: number, hgt: number, spines: number, lean = 4) => {
    let d = `M${f(X(u0))} ${f(topAt(u0) + 1)}`;
    for (let k = 0; k <= spines * 2; k++) {
      const u = u0 + ((u1 - u0) * k) / (spines * 2);
      const env = Math.sin(Math.min(1, ((k / (spines * 2)) * 0.9 + 0.1)) * Math.PI) ** 0.6;
      d += ` L${f(X(u) + lean * env)} ${f(topAt(u) - hgt * env * (k % 2 ? 0.8 : 1))}`;
    }
    return d + ` L${f(X(u1))} ${f(topAt(u1) + 1)}Z`;
  };
  const dorsals: string[] =
    look.dorsal === "sail"
      ? [`M${f(X(0.08))} ${f(topAt(0.08) + 1)} Q${f(X(0.12))} ${f(topAt(0.12) - H * 2.4)} ${f(X(0.3))} ${f(topAt(0.3) - H * 1.6)} Q${f(X(0.55))} ${f(topAt(0.5) - H * 0.9)} ${f(X(0.62))} ${f(topAt(0.62) + 1)}Z`]
      : look.dorsal === "sickle"
        ? [`M${f(X(0.36))} ${f(topAt(0.36) + 1)} Q${f(X(0.4))} ${f(topAt(0.4) - H * 0.6)} ${f(X(0.52))} ${f(topAt(0.45) - H * 0.85)} Q${f(X(0.5))} ${f(topAt(0.55) - H * 0.4)} ${f(X(0.78))} ${f(topAt(0.78) + 1)}Z`]
        : look.dorsal === "low"
          ? [finPath(0.4, 0.62, H * 0.55, 3, 6)]
          : look.dorsal === "split"
            ? [finPath(0.26, 0.44, H * 0.6, 5), finPath(0.5, 0.66, H * 0.42, 3)]
            : [finPath(0.24, 0.72, H * 0.5, 9, 2)];
  const anal = look.dorsal === "sickle" ? `M${f(X(0.55))} ${f(botAt(0.55) - 1)} Q${f(X(0.58))} ${f(botAt(0.58) + H * 0.55)} ${f(X(0.66))} ${f(botAt(0.6) + H * 0.75)} Q${f(X(0.66))} ${f(botAt(0.7) + H * 0.3)} ${f(X(0.82))} ${f(botAt(0.82) - 1)}Z` : `M${f(X(0.6))} ${f(botAt(0.6) - 1)} L${f(X(0.66) + 3)} ${f(botAt(0.64) + H * 0.38)} L${f(X(0.8) + 2)} ${f(botAt(0.78) + H * 0.22)} L${f(X(0.82))} ${f(botAt(0.82) - 1)}Z`;
  const pelvic = `M${f(X(0.32))} ${f(botAt(0.32) - 1)} L${f(X(0.4))} ${f(botAt(0.36) + H * 0.42)} L${f(X(0.44))} ${f(botAt(0.4) - 0.5)}Z`;
  const pec = `M${f(X(0.24))} ${f(cy + H * 0.15)} Q${f(X(0.36))} ${f(cy + H * 0.02)} ${f(X(0.42))} ${f(cy + H * 0.12)} Q${f(X(0.35))} ${f(cy + H * 0.38)} ${f(X(0.24))} ${f(cy + H * 0.3)}Z`;

  const eyeX = X(look.bill ? 0.06 : 0.1);
  const eyeY = cy - H * (look.steep ? 0.28 : 0.2);
  const eyeR = Math.max(2.2, Math.min(4.2, H * (shape === "deep" ? 0.2 : 0.28)));
  const gillX = X(look.steep ? 0.22 : 0.2);

  return (
    <svg viewBox="0 0 120 60" {...box} aria-hidden style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={id("b")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={back} />
          <stop offset="0.42" stopColor={back} />
          <stop offset="0.62" stopColor={belly} />
          <stop offset="1" stopColor={belly} />
        </linearGradient>
        <linearGradient id={id("f")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={fin} stopOpacity={0.95} />
          <stop offset="1" stopColor={fin} stopOpacity={dark ? 0.95 : 0.7} />
        </linearGradient>
        <radialGradient id={id("s")} cx="0.38" cy="0.32" r="0.6">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <pattern id={id("p")} width="4.4" height="3.4" patternUnits="userSpaceOnUse">
          <path d="M0 3.4 Q2.2 0 4.4 3.4" fill="none" stroke="#000" strokeOpacity="0.16" strokeWidth="0.45" />
        </pattern>
        <clipPath id={id("c")}>
          <path d={outline} />
        </clipPath>
      </defs>

      {/* Fins behind the body. */}
      <g fill={`url(#${id("f")})`} stroke={dark ? "none" : "rgba(0,0,0,0.25)"} strokeWidth="0.5" strokeLinejoin="round">
        <path d={tails[look.tail]} />
        {dorsals.map((d, k) => (
          <path key={k} d={d} />
        ))}
        <path d={anal} />
        <path d={pelvic} />
      </g>
      {!dark && <path d={tailRays} stroke="rgba(0,0,0,0.18)" strokeWidth="0.5" fill="none" />}

      <path d={outline} fill={`url(#${id("b")})`} />
      {!dark && (
        <g clipPath={`url(#${id("c")})`}>
          <rect x="0" y="0" width="120" height="60" fill={`url(#${id("p")})`} />
          {kind.pattern === "stripes" && [0.42, 0.12, -0.18].map((k) => <path key={k} d={`M${f(X(0.16))} ${f(cy - H * k - 2)} Q${f(X(0.5))} ${f(cy - H * k - 3)} ${f(X(1))} ${f(cy - wrist * k)}`} stroke={fin} strokeWidth={Math.max(1.2, H * 0.12)} fill="none" opacity="0.85" strokeLinecap="round" />)}
          {kind.pattern === "spots" &&
            Array.from({ length: 22 }, (_, k) => {
              // Spread evenly, not in clumps or lines (the R2 sequence).
              const u = 0.2 + ((0.5 + k * 0.7548777) % 1) * 0.7;
              const v = ((0.5 + k * 0.5698403) % 1) * 1.5 - 0.8;
              return <circle key={k} cx={f(X(u))} cy={f(cy + v * half(u, v < 0))} r={f(0.9 + (k % 3) * 0.45)} fill={fin} opacity="0.8" />;
            })}
          {look.bars === "wavy" && [0.2, 0.42, 0.64].map((k) => <path key={k} d={`M${f(X(0.3))} ${f(cy - H * (0.95 - k))} q4 -3 8 0 t8 0 t8 0 t8 0 t8 0 t8 0`} stroke="#0e1a30" strokeWidth={Math.max(0.9, H * 0.09)} fill="none" opacity="0.6" />)}
          {(look.bars === "upright" || kind.pattern === "band") &&
            [0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map((u) => <path key={u} d={`M${f(X(u))} ${f(topAt(u))} L${f(X(u) + 2)} ${f(cy + H * 0.25)}`} stroke="#9fc7ff" strokeWidth="1.6" opacity="0.6" />)}
          {look.spot === "shoulder" && <ellipse cx={f(gillX + 4)} cy={f(cy - H * 0.35)} rx={f(Math.max(1.3, H * 0.13))} ry={f(Math.max(1.1, H * 0.11))} fill="#141820" opacity="0.75" />}
          {look.spot === "row" && [0.3, 0.38, 0.46, 0.54].map((u) => <circle key={u} cx={f(X(u))} cy={f(cy - H * 0.25)} r="1" fill="#1a2430" opacity="0.7" />)}
          {/* The lateral line, the sheen along the side, the belly's shine. */}
          <path d={`M${f(gillX + 2)} ${f(cy - H * 0.32)} Q${f(X(0.55))} ${f(cy - H * 0.42)} ${f(X(1))} ${f(cy)}`} stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" fill="none" />
          <ellipse cx={f(X(0.38))} cy={f(cy - H * 0.3)} rx={f((root - nose) * 0.38)} ry={f(H * 0.45)} fill={`url(#${id("s")})`} />
          <ellipse cx={f(X(0.42))} cy={f(cy + H * 0.62)} rx={f((root - nose) * 0.3)} ry={f(H * 0.18)} fill="#fff" opacity="0.18" />
        </g>
      )}
      {!dark && look.scutes && <path d={`M${f(X(0.62))} ${f(cy + 0.5)} Q${f(X(0.82))} ${f(cy)} ${f(X(1) + 1)} ${f(cy)}`} stroke={fin} strokeWidth="1.8" strokeDasharray="1.4 0.8" fill="none" opacity="0.9" />}
      {look.finlets &&
        [0.84, 0.89, 0.94].flatMap((u) => [
          <path key={`t${u}`} d={`M${f(X(u))} ${f(topAt(u) + 0.6)} l2 -2.2 l0.8 2.4Z`} fill={dark ? SHADOW : "#e8c45a"} />,
          <path key={`b${u}`} d={`M${f(X(u))} ${f(botAt(u) - 0.6)} l2 2.2 l0.8 -2.4Z`} fill={dark ? SHADOW : "#e8c45a"} />,
        ])}
      {look.bill && <path d={`M${nose + 1} ${cy - 1.6} L1 ${cy - 0.2} L${nose + 1} ${cy + 0.8}Z`} fill={dark ? SHADOW : back} />}

      {!dark && (
        <>
          {/* The gill cover, the mouth, the pectoral fin over the body, the eye. */}
          <path d={`M${f(gillX)} ${f(cy - H * 0.7)} Q${f(gillX + H * 0.28)} ${f(cy)} ${f(gillX - 1)} ${f(cy + H * 0.7)}`} stroke="rgba(0,0,0,0.28)" strokeWidth="0.9" fill="none" />
          <path d={look.mouth === "big" ? `M${nose + 0.5} ${f(cy + H * 0.08)} Q${f(nose + 6)} ${f(cy + H * 0.2)} ${f(nose + 9)} ${f(cy + H * 0.1)}` : look.mouth === "small" ? `M${nose + 0.5} ${f(cy + 0.5)} L${f(nose + 3)} ${f(cy + 1)}` : `M${nose + 0.5} ${f(cy + H * 0.05)} Q${f(nose + 4)} ${f(cy + H * 0.12)} ${f(nose + 6)} ${f(cy + H * 0.06)}`} stroke="rgba(30,10,10,0.6)" strokeWidth="0.8" fill="none" strokeLinecap="round" />
          <path d={pec} fill={`url(#${id("f")})`} stroke="rgba(0,0,0,0.2)" strokeWidth="0.4" />
          <circle cx={f(eyeX)} cy={f(eyeY)} r={f(eyeR)} fill="#f2e2a6" stroke="rgba(0,0,0,0.35)" strokeWidth="0.5" />
          <circle cx={f(eyeX + 0.2)} cy={f(eyeY)} r={f(eyeR * 0.62)} fill="#121216" />
          <circle cx={f(eyeX - eyeR * 0.25)} cy={f(eyeY - eyeR * 0.3)} r={f(eyeR * 0.22)} fill="#fff" />
        </>
      )}
    </svg>
  );
}

/** The flip-flop, from above, toe to the left: a blue rubber sole with a
 *  white footbed on it, the Y strap from its toe post, a drip or two, and
 *  the seaweed it brought up with it. */
function Tsinelas({ uid, dark, width, height }: { uid: string; dark: boolean; width: number; height: number }) {
  const id = (k: string) => `t${uid}${k}`;
  // A foot's outline: round toes at the left, in at the arch, a round heel at the right.
  const foot = (grow: number) => {
    const pts: string[] = [];
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const u = (1 - Math.cos(a)) / 2; // 0 at the toe, 1 at the heel
      const w = 13.5 + 3 * Math.sin((1 - u) * Math.PI * 0.95) ** 2 - 2.4 * Math.exp(-(((u - 0.56) / 0.13) ** 2)) - 1.8 * u;
      const tilt = (u - 0.5) * 3;
      pts.push(`${f(60 - Math.cos(a) * (48 + grow))} ${f(30 + tilt + Math.sin(a) * (w + grow))}`);
    }
    return `M${pts.join(" L")}Z`;
  };
  const blue = dark ? SHADOW : "#2f6fd0";
  return (
    <svg viewBox="0 0 120 60" width={width} height={height} aria-hidden style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={id("bed")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e2ddd0" />
        </linearGradient>
        <linearGradient id={id("strap")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5a96ef" />
          <stop offset="1" stopColor="#1f4fa0" />
        </linearGradient>
      </defs>
      {/* The sole's blue edge, a shadow under it, then the footbed. */}
      <path d={foot(2.2)} fill={dark ? SHADOW : "#1f4fa0"} transform="translate(0.8 1.4)" opacity={dark ? 1 : 0.6} />
      <path d={foot(2.2)} fill={blue} />
      {!dark && (
        <>
          <path d={foot(0)} fill={`url(#${id("bed")})`} />
          {/* Worn where the foot goes: a toe dip and a heel dip. */}
          <ellipse cx="26" cy="29" rx="9" ry="8" fill="#000" opacity="0.06" />
          <ellipse cx="91" cy="32" rx="12" ry="8.5" fill="#000" opacity="0.06" />
          <text x="91" y="34.5" textAnchor="middle" fontSize="6" fontWeight="900" fill="#2f6fd0" opacity="0.35" fontFamily="system-ui, sans-serif">
            SEIZA
          </text>
          {/* The Y strap: from the toe post to each side of the arch. */}
          <path d="M28 28 Q40 16 63 15.6" stroke={`url(#${id("strap")})`} strokeWidth="5.4" fill="none" strokeLinecap="round" />
          <path d="M28 28 Q40 42 63 45" stroke={`url(#${id("strap")})`} strokeWidth="5.4" fill="none" strokeLinecap="round" />
          <path d="M30 26.5 Q40 18 60 17" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1" fill="none" strokeLinecap="round" />
          <circle cx="27.5" cy="28" r="3.4" fill="#1f4fa0" />
          <circle cx="26.6" cy="27" r="1.1" fill="#ffffff" opacity="0.5" />
          {/* Seaweed caught on the strap, and a drip or two. */}
          <path d="M44 20 q6 -9 14 -6 q-6 2 -8 9 q5 -1 9 3" stroke="#3f7a3a" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M47 18 q4 -4 8 -3" stroke="#6aa34f" strokeWidth="0.9" fill="none" strokeLinecap="round" />
          <path d="M104 48 q1.6 2.6 0 4 q-1.6 -1.4 0 -4Z" fill="#8fd0ff" opacity="0.85" />
          <path d="M14 46 q1.3 2.1 0 3.2 q-1.3 -1.1 0 -3.2Z" fill="#8fd0ff" opacity="0.7" />
        </>
      )}
    </svg>
  );
}
