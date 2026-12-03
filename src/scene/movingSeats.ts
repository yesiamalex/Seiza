import type { Seat } from "./layout";

/**
 * The seats that move (a train's, a bus's, a chairlift's), as each client
 * draws them this frame, for placing other people sat in them.
 *
 * A moving vehicle is worked out on every client from the same clock, so
 * each screen already knows exactly where every one of its seats is. Someone
 * else's position comes over the network a few times a second and is
 * smoothed besides, so drawn from it, a rider trailed behind their own seat
 * on everyone else's screen. RemotePlayers puts a seated rider onto the
 * nearest moving seat here instead, every frame: in it, with nothing more
 * sent.
 */
type Source = () => readonly Seat[];
const sources = new Set<Source>();

/** A world's vehicles add their seats (read each frame). Returns the remover. */
export function addMovingSeats(source: Source): () => void {
  sources.add(source);
  return () => sources.delete(source);
}

/** Whether any moving seats are about: a cheap test before searching them. */
export const hasMovingSeats = () => sources.size > 0;

/**
 * The moving seat nearest (x, y, z), within `within` metres across the
 * ground and a metre up or down, or null. `prefer` (a seat taken last frame)
 * is kept while it's within `keep`, so a rider doesn't hop between two
 * seats side by side as their position wobbles.
 */
export function nearestMovingSeat(x: number, y: number, z: number, within: number, prefer?: Seat | null, keep = within): Seat | null {
  if (prefer && Math.abs(prefer.position[1] - y) < 1.2 && Math.hypot(prefer.position[0] - x, prefer.position[2] - z) < keep) return prefer;
  let best: Seat | null = null;
  let bestD = within;
  for (const source of sources)
    for (const seat of source()) {
      if (Math.abs(seat.position[1] - y) > 1.2) continue;
      const d = Math.hypot(seat.position[0] - x, seat.position[2] - z);
      if (d < bestD) {
        bestD = d;
        best = seat;
      }
    }
  return best;
}
