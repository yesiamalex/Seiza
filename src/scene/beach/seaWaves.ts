import { coastX, SHORE } from "../layout";

/**
 * The sea's waves, on this side of the shader: the same sums Beach.tsx's
 * sea draws (keep them in step), so what floats on it can ride them. A
 * bangka sat on the flat sea level while the waves drawn round it rose and
 * fell through its hull, and the sea showed inside it whenever a crest
 * came higher than its lid at the waterline.
 *
 * `sea.time` and `sea.wave` are the shader's own uTime and uWave, set each
 * frame by Beach.tsx's sea.
 */
export const sea = { time: 0, wave: 0.12 };

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const TO_WATER = SHORE.toWater;
const K = [0.23, 0.11, 0.57];
const W = [1.2, 0.8, 2.1];
const A = [0.55, 0.3, 0.15];
const norm = (x: number, z: number) => {
  const l = Math.hypot(x, z);
  return [x / l, z / l];
};
const D = [norm(1, 0.18), norm(1, -0.4), norm(0.6, 1)];

/** How far above (or below) its level the sea's surface is at (x, z), metres. */
export function seaRise(x: number, z: number, time = sea.time, wave = sea.wave): number {
  const d = x - coastX(z);
  const amp = wave * smoothstep(TO_WATER, TO_WATER + 14, d);
  let h = 0;
  for (let i = 0; i < 3; i++) h += A[i] * amp * Math.sin((D[i][0] * x + D[i][1] * z) * K[i] + time * W[i]);
  const sw = 0.42 * d + 0.785 * time + 0.6 * Math.sin(z * 0.045);
  const base = 0.5 + 0.5 * Math.sin(sw);
  const rise = smoothstep(TO_WATER + 26, TO_WATER + 5, d) * smoothstep(TO_WATER + 0.4, TO_WATER + 3, d);
  h += (0.05 + 1.1 * wave) * rise * Math.pow(base, 2.5);
  h += 0.055 * Math.sin(time * 0.55 + z * 0.03) * (1 - smoothstep(TO_WATER, TO_WATER + 8, d));
  return h;
}

/** A bangka on the waves: its middle this far ahead of its origin (where
 *  its rider sits, at the stern), half its length, half its beam with the
 *  outriggers, metres. */
const HULL_AHEAD = 1.2;
const HULL_HALF = 2.2;
const BEAM_HALF = 0.7;
/** The outriggers steady it: this much of the water's side-to-side slope. */
const ROLL_SHARE = 0.4;

/**
 * Where a bangka at (x, z), its bow heading (ax, az) (a unit vector), sits
 * on the waves: how far up (the water under its middle), bow up (radians,
 * from the slope along it), and right side up (across it, steadied).
 */
export function boatOnWaves(x: number, z: number, ax: number, az: number, out = { heave: 0, pitch: 0, roll: 0 }) {
  const cx = x + ax * HULL_AHEAD;
  const cz = z + az * HULL_AHEAD;
  out.heave = seaRise(cx, cz);
  out.pitch = Math.atan2(seaRise(cx + ax * HULL_HALF, cz + az * HULL_HALF) - seaRise(cx - ax * HULL_HALF, cz - az * HULL_HALF), HULL_HALF * 2);
  // Right of the heading (ax, az) is (-az, ax).
  out.roll = ROLL_SHARE * Math.atan2(seaRise(cx - az * BEAM_HALF, cz + ax * BEAM_HALF) - seaRise(cx + az * BEAM_HALF, cz - ax * BEAM_HALF), BEAM_HALF * 2);
  return out;
}

