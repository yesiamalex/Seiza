// The Moon's own sounds, synthesized like the room modes' (src/addons/sound.ts).
import { noiseHit, toneHit, voice } from "../../../src/addons/sound";

/**
 * An airlock door working: the seal's latches letting go (a low clunk and
 * a knock), then, opening, the air rushing to equalize (a long hiss that
 * falls from high to low as the pressure evens out); closing, the seal
 * catching with a short, sharp hiss and a thud. Heard within 14 m.
 */
export function playAirlock(opening: boolean, distance: number) {
  const v = voice(1, distance, 14, opening ? 2.2 : 1.2);
  if (!v) return;
  // The latches.
  toneHit(v, { frequency: 78, sweepTo: 44, duration: 0.22, gain: 0.32, type: "sine" });
  noiseHit(v, { frequency: 420, q: 2, duration: 0.08, gain: 0.16, type: "bandpass" });
  if (opening) {
    // The air evening out: bright at first, settling lower and quieter.
    noiseHit(v, { frequency: 5200, sweepTo: 1300, q: 0.7, duration: 1.6, gain: 0.2, attack: 0.04, delay: 0.12, type: "bandpass" });
    noiseHit(v, { frequency: 900, sweepTo: 300, q: 0.6, duration: 1.2, gain: 0.1, attack: 0.08, delay: 0.15, type: "bandpass" });
  } else {
    // The seal catching.
    noiseHit(v, { frequency: 3800, sweepTo: 2600, q: 1.2, duration: 0.35, gain: 0.14, attack: 0.01, delay: 0.3, type: "bandpass" });
    toneHit(v, { frequency: 62, sweepTo: 40, duration: 0.18, gain: 0.3, type: "sine", delay: 0.42 });
  }
}
