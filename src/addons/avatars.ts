import type { VRM } from "@pixiv/three-vrm";

/**
 * Every loaded avatar in the room, by player id, for room modes that hand
 * someone a sword or a light stick. This visitor's own is under LOCAL_AVATAR
 * (their id isn't known until the room answers). Registered by
 * RemotePlayers.tsx and App.tsx; read from a frame loop, so not React state.
 */
export const LOCAL_AVATAR = "local";

const avatars = new Map<string, VRM>();
let version = 0;

/** App's own sit and stand, for a room mode that seats someone (a ride's
 *  back seat: ExerSeiza). App fills these in. */
export const addonSeats: { sit: (seat: import("../scene/layout").Seat) => void; stand: () => void } = { sit: () => {}, stand: () => {} };

export function setAddonAvatar(id: string, vrm: VRM | null) {
  if (vrm) avatars.set(id, vrm);
  else avatars.delete(id);
  version += 1;
}

export function getAddonAvatar(id: string): VRM | null {
  return avatars.get(id) ?? null;
}

/** Each loaded avatar, this visitor's own and everyone else's. */
export function forEachAddonAvatar(fn: (vrm: VRM, id: string) => void) {
  avatars.forEach(fn);
}

/** The roots of every loaded avatar: what a wall check leaves out. */
export function avatarRoots(): Set<object> {
  const roots = new Set<object>();
  avatars.forEach((vrm) => roots.add(vrm.scene));
  return roots;
}

/** Changes whenever an avatar is loaded, swapped, or gone. */
export function addonAvatarsVersion() {
  return version;
}
