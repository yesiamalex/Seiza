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
import type { Obstacle } from "../../../src/scene/layout";

export interface WorldInstrument {
  /** Its id on the room's wire (lower-case, digits, dashes). */
  id: string;
  kind: Instrument;
  /** A kit or keys: where their player is (feet) and faces (an avatar's yaw: (−sin, −cos)). */
  at?: [number, number, number];
  yaw?: number;
  /** A kit's drums or a keyboard's collision: out of its own player's way
   *  while they play it (a player's 0.4 m reach overlaps it from the stool),
   *  solid again once they've let go. Only on their own device: everyone
   *  else still walks round it. */
  obstacle?: Obstacle;
}

export interface Moves {
  warp: (position: [number, number, number]) => void;
  faceToward: (x: number, z: number) => void;
}

/** Walk this far from a kit or keys you're at, and you've let go of it. */
const LEAVE = 1.0;
/** The kit or keys this visitor is at. */
let at: WorldInstrument | null = null;

/** "held": the kit or keys you're already at, clicked: that click was a
 *  note (the band layer's), not a request to let go of it. */
export type PlayResult = "playing" | "put-back" | "busy" | "held";

/** Done at a kit or keys: its collision back where it was. */
function letGo() {
  if (at?.obstacle) at.obstacle.disabled = false;
  at = null;
}

/** Clicked: go to it and play it, take it, put it back, or find it's in use. */
export function playWorldInstrument(target: WorldInstrument, moves: Moves): PlayResult {
  const holder = instrumentsInUse().get(target.id);
  // At it already: its click box is over the very keys and drums you're
  // playing, and every note you clicked put it away. You let go by walking
  // off or taking up another instead. (A worn one's empty stand still takes
  // it back: that's away from the instrument in your hands.)
  if (holder === "local" && target.at) return "held";
  if (holder === "local") {
    setInstrument(null);
    letGo();
    return "put-back";
  }
  if (holder) return "busy";
  letGo();
  if (target.at) {
    if (target.obstacle) target.obstacle.disabled = true;
    const [x, y, z] = target.at;
    const yaw = target.yaw ?? 0;
    moves.warp([x, y, z]);
    moves.faceToward(x - Math.sin(yaw), z - Math.cos(yaw));
    at = target;
  }
  setInstrument(target.kind, target.id);
  return "playing";
}

/** Whether this visitor is playing this one, where it is: its Spot stands
 *  aside (its label and glow were over the very keys being played). */
export const playingHere = (id: string) => band.get().from === id;

/** Once a frame: let go of a kit or keys you've walked away from. */
export function leaveIfAway(self: readonly [number, number, number]) {
  if (!at) return;
  const me = band.get();
  if (me.from !== at.id) {
    letGo();
    return;
  }
  const [x, , z] = at.at!;
  if (Math.hypot(self[0] - x, self[2] - z) > LEAVE) {
    setInstrument(null);
    letGo();
  }
}

/** Leaving the world: done with any kit or keys. */
export function leaveWorldInstrument() {
  letGo();
}

/** Whether a world instrument's own copy is out of the room just now (a guitar in someone's hands). */
export function takenAway(id: string): boolean {
  return instrumentsInUse().has(id);
}

/** What to say after a click, English and Japanese. */
export function playCaption(result: PlayResult, kind: Instrument): [string, string] | null {
  if (result === "held") return null;
  if (result === "busy") return ["使用中です", "Someone's playing that one"];
  if (result === "put-back") return ["元に戻しました", kind === "kit" || kind === "keys" ? "You've stepped away from it" : "Back on its stand"];
  return kind === "kit" ? ["どうぞ", "It's yours: play it from the band menu or your keys"] : kind === "keys" ? ["どうぞ", "The keys are yours: play them from the band menu or your keys"] : ["どうぞ", "Taken off its stand: put it back from the band menu, or click the stand"];
}
