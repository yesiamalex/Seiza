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

/** Each remote player's drawn group, so a pin can be applied at the very
 *  last moment before drawing (ExerLayer's late pass, for whoever rides
 *  behind you: you move after everyone else each frame). */
const groups = new Map<string, { position: { set(x: number, y: number, z: number): unknown }; rotation: { y: number }; updateMatrixWorld(force?: boolean): void }>();
export function setRemoteGroup(id: string, group: (typeof groups extends Map<string, infer G> ? G : never) | null) {
  if (group) groups.set(id, group);
  else groups.delete(id);
}
/** Puts a pinned remote player where their pin is, now (matrices too). */
export function placePinned(id: string): void {
  const pin = pins.get(id);
  const group = groups.get(id);
  if (!pin || !group) return;
  group.position.set(pin.x, pin.y, pin.z);
  group.rotation.y = pin.yaw;
  group.updateMatrixWorld(true);
}
