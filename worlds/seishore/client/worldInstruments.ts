// Seishore's instruments, played where they are (band mode on): the music
// shop's, Seilter's stage's, and the rehearsal studio's.
//
// - A kit or keys: you go to it (seated behind the kit, standing at the
//   keys, facing it) and play that one; no copy appears in front of you
//   (band.ts's `from`). Walk off and you let go of it.
// - A guitar, a bass, anything worn: you take it off its stand or hook, and
//   the stand stands empty, for everyone, until you put it down (another
//   instrument, none, or a click on the empty stand), as the band takes the
//   stage's gear for a song.
//
// One of these played by someone else is theirs till they're done.
import { band, instrumentsInUse, setInstrument } from "../../../src/addons/band/band";
import type { Instrument } from "../../../src/addons/band/instruments";

export interface WorldInstrument {
  /** Its id on the room's wire (lower-case, digits, dashes). */
  id: string;
  kind: Instrument;
  /** A kit or keys: where their player is (feet) and faces (an avatar's yaw: (−sin, −cos)). */
  at?: [number, number, number];
  yaw?: number;
}

export interface Moves {
  warp: (position: [number, number, number]) => void;
  faceToward: (x: number, z: number) => void;
}

/** Walk this far from a kit or keys you're at, and you've let go of it. */
const LEAVE = 1.0;
/** The kit or keys this visitor is at. */
let at: WorldInstrument | null = null;

export type PlayResult = "playing" | "put-back" | "busy";

/** Clicked: go to it and play it, take it, put it back, or find it's in use. */
export function playWorldInstrument(target: WorldInstrument, moves: Moves): PlayResult {
  const holder = instrumentsInUse().get(target.id);
  if (holder === "local") {
    setInstrument(null);
    at = null;
    return "put-back";
  }
  if (holder) return "busy";
  if (target.at) {
    const [x, y, z] = target.at;
    const yaw = target.yaw ?? 0;
    moves.warp([x, y, z]);
    moves.faceToward(x - Math.sin(yaw), z - Math.cos(yaw));
    at = target;
  } else at = null;
  setInstrument(target.kind, target.id);
  return "playing";
}

/** Once a frame: let go of a kit or keys you've walked away from. */
export function leaveIfAway(self: readonly [number, number, number]) {
  if (!at) return;
  const me = band.get();
  if (me.from !== at.id) {
    at = null;
    return;
  }
  const [x, , z] = at.at!;
  if (Math.hypot(self[0] - x, self[2] - z) > LEAVE) {
    setInstrument(null);
    at = null;
  }
}

/** Whether a world instrument's own copy is out of the room just now (a guitar in someone's hands). */
export function takenAway(id: string): boolean {
  return instrumentsInUse().has(id);
}

/** What to say after a click, English and Japanese. */
export function playCaption(result: PlayResult, kind: Instrument): [string, string] {
  if (result === "busy") return ["使用中です", "Someone's playing that one"];
  if (result === "put-back") return ["元に戻しました", kind === "kit" || kind === "keys" ? "You've stepped away from it" : "Back on its stand"];
  return kind === "kit" ? ["どうぞ", "It's yours: play it from the band menu or your keys"] : kind === "keys" ? ["どうぞ", "The keys are yours: play them from the band menu or your keys"] : ["どうぞ", "Taken off its stand: put it back from the band menu, or click the stand"];
}
