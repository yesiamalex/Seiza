/**
 * Remote players placed by this client's own code each frame, instead of by
 * their network position: a passenger on someone's ride.
 *
 * A passenger's own updates arrive a few times a second and are smoothed
 * besides, while the ride under them moves every frame on this screen, so
 * on everyone else's screen, the driver's most of all, they trailed behind
 * their own seat by a second or more. Pinned to the seat on the ride as
 * drawn here, they sit in it. A pin not renewed for a moment lapses, and
 * the network position takes over again (RemotePlayers).
 */
interface Pin {
  x: number;
  y: number;
  z: number;
  yaw: number;
  at: number;
}

const pins = new Map<string, Pin>();
/** A pin older than this (ms) has lapsed: whoever renewed it stopped. */
const LAPSE_MS = 250;

export function pinRemote(id: string, x: number, y: number, z: number, yaw: number) {
  const pin = pins.get(id);
  const at = performance.now();
  if (pin) Object.assign(pin, { x, y, z, yaw, at });
  else pins.set(id, { x, y, z, yaw, at });
}

export function unpinRemote(id: string) {
  pins.delete(id);
}

/** Where a remote player is pinned this frame, or null. */
export function remotePin(id: string): Pin | null {
  const pin = pins.get(id);
  if (!pin) return null;
  if (performance.now() - pin.at > LAPSE_MS) {
    pins.delete(id);
    return null;
  }
  return pin;
}
