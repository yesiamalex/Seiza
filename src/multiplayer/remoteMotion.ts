/**
 * Where to draw another player between their position updates.
 *
 * Positions arrive about five times a second (each client sends at most
 * every NETWORK_TICK_MS, and the room server batches them on the same
 * beat), so chasing the latest one moves an avatar in pulses: a lurch
 * toward the new spot, a slow-down, a pause, the next lurch. Instead this
 * keeps a velocity from the updates already arriving and carries the
 * avatar along it between them, a short way, so it walks at an even pace
 * about where its player is. Nothing extra is sent, so it costs the
 * network and the room server nothing; per avatar it's a few
 * multiplications a frame.
 *
 * Plain numbers, no three.js, so it's tested on its own
 * (remoteMotion.test.ts).
 */

/** Furthest ahead of the last update an avatar is carried, in seconds:
 *  a little more than the gap between updates, so a late one doesn't make
 *  the avatar stop and start. */
export const MAX_LEAD_S = 0.25;
/** With no update for this long, the player has stopped (a still client
 *  sends nothing): the velocity is dropped. */
export const STOPPED_AFTER_S = 0.45;
/** Updates closer together than this (two in one server batch) say
 *  nothing reliable about speed, so they move the target but don't change
 *  the velocity. */
const MIN_SAMPLE_GAP_S = 0.08;
/** Faster than any walk or run: a teleport, a warp, a respawn. */
// (It was 9, under a moped's top speed of 9.6, so a moped's rider kept
// losing their speed and lurched along on everyone else's screen.)
const MAX_SPEED = 20;
/** How much of each new speed reading is taken: smooths the jitter of
 *  arrival times without lagging behind a change of direction. */
const VELOCITY_BLEND = 0.6;

export class RemoteMotion {
  private x = 0;
  private y = 0;
  private z = 0;
  private vx = 0;
  private vz = 0;
  private at = -Infinity;
  private started = false;

  /** A position update arrived at `nowS` (seconds). The same position
   *  again means the player has stopped (presence.ts sends it once). */
  observe(x: number, y: number, z: number, nowS: number): void {
    if (this.started && x === this.x && y === this.y && z === this.z) {
      this.vx = 0;
      this.vz = 0;
      this.at = nowS;
      return;
    }
    if (this.started) {
      const gap = nowS - this.at;
      if (gap >= MIN_SAMPLE_GAP_S && gap < 1) {
        const sx = (x - this.x) / gap;
        const sz = (z - this.z) / gap;
        if (Math.hypot(sx, sz) > MAX_SPEED) {
          this.vx = 0;
          this.vz = 0;
        } else {
          this.vx += (sx - this.vx) * VELOCITY_BLEND;
          this.vz += (sz - this.vz) * VELOCITY_BLEND;
        }
      } else if (gap >= 1) {
        // After a long pause the old speed means nothing.
        this.vx = 0;
        this.vz = 0;
      }
    }
    this.x = x;
    this.y = y;
    this.z = z;
    this.at = nowS;
    this.started = true;
  }

  /** Where the player most likely is at `nowS`, written into `out`. Height
   *  isn't predicted: jumps and steps come from the updates themselves. */
  predict(nowS: number, out: [number, number, number]): [number, number, number] {
    const age = nowS - this.at;
    const lead = age > STOPPED_AFTER_S ? 0 : Math.min(Math.max(age, 0), MAX_LEAD_S);
    out[0] = this.x + this.vx * lead;
    out[1] = this.y;
    out[2] = this.z + this.vz * lead;
    return out;
  }

  /** Forgets the velocity: the next update is a fresh start (a snap). */
  reset(): void {
    this.vx = 0;
    this.vz = 0;
  }
}

/**
 * Someone on a ride, drawn a moment in the past: RIDE_DELAY_S behind the
 * newest update, moving between two positions that really arrived, so it
 * never guesses and never overshoots. Coasting ahead (RemoteMotion) at a
 * moped's 9.6 m/s overshot a turn or a stop by metres and pulled back; with
 * updates late on a weak connection it stopped and jumped. A passenger sat
 * on that ride (theirs or yours) sits on it as drawn here, so the two
 * always agree.
 *
 * When even the buffer runs dry (an update later than the delay), it goes
 * on along its last stretch a little way, then holds, and the drawing's own
 * smoothing glides it on when the next update lands: never a snap.
 */
export const RIDE_DELAY_S = 0.2;
/** How far past the newest update it carries on when the buffer runs dry, in seconds. */
const DRY_LEAD_S = 0.15;
/** Updates batched together (two in one server beat) are spread at least this far apart in time. */
const MIN_SPACING_S = 0.06;

interface TrailSample {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export class RemoteTrail {
  private samples: TrailSample[] = [];

  observe(x: number, y: number, z: number, yaw: number, nowS: number): void {
    const last = this.samples[this.samples.length - 1];
    // When it arrived; a bunched one a little after the one before.
    const t = last ? Math.max(nowS, last.t + MIN_SPACING_S) : nowS;
    this.samples.push({ t, x, y, z, yaw });
    while (this.samples.length > 2 && this.samples[1].t < nowS - 1.5) this.samples.shift();
    if (this.samples.length > 16) this.samples.shift();
  }

  /** Where to draw them at `nowS`, written into `out`; its heading returned. Null with nothing to go on. */
  sample(nowS: number, out: [number, number, number]): number | null {
    const n = this.samples.length;
    if (n === 0) return null;
    const at = nowS - RIDE_DELAY_S;
    const first = this.samples[0];
    const last = this.samples[n - 1];
    if (n === 1 || at <= first.t) {
      out[0] = first.x;
      out[1] = first.y;
      out[2] = first.z;
      return first.yaw;
    }
    if (at >= last.t) {
      // Dry: on along the last stretch, a short way, then hold.
      const prev = this.samples[n - 2];
      const span = Math.max(1e-3, last.t - prev.t);
      const k = Math.min(at - last.t, DRY_LEAD_S) / span;
      const reach = Math.min(k, 1);
      out[0] = last.x + (last.x - prev.x) * reach;
      out[1] = last.y;
      out[2] = last.z + (last.z - prev.z) * reach;
      return last.yaw;
    }
    let i = n - 1;
    while (i > 0 && this.samples[i - 1].t > at) i--;
    const a = this.samples[i - 1];
    const b = this.samples[i];
    const k = (at - a.t) / Math.max(1e-6, b.t - a.t);
    out[0] = a.x + (b.x - a.x) * k;
    out[1] = a.y + (b.y - a.y) * k;
    out[2] = a.z + (b.z - a.z) * k;
    const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    return a.yaw + turn * k;
  }

  /** Forgets the trail (a warp, a respawn): the next update starts it afresh. */
  reset(): void {
    this.samples.length = 0;
  }
}
