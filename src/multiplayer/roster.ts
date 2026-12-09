import type { PlayerState } from "./types";

/**
 * What the roster says about the room: everyone's state but where they are.
 * It changes when someone comes or goes, changes avatar, sits, gestures, or
 * turns a mic on; not with their steps. (Its positions are as of the last
 * such change: anything that needs where someone is reads getPlayers().)
 *
 * The room's movement arrives five times a second per tick, and `players`
 * changes with it. Handed to a world's scene, that re-rendered all of it
 * (thousands of components in Seishore) with every step anyone took: a
 * crowd walking about cost a phone its frame rate. A world's scene gets the
 * roster instead, and reads exact positions, live, through getPlayers().
 */
export function rosterKey(players: Record<string, PlayerState>): string {
  let key = "";
  for (const id of Object.keys(players).sort()) {
    const p = players[id];
    key += `${id}|${p.displayName}|${p.avatarUrl}|${p.activeGesture ?? ""}|${p.gestureSeq}|${JSON.stringify(p.posture ?? null)}|${JSON.stringify(p.media ?? null)}|${p.calm ? 1 : 0}${p.heatCalm ? 1 : 0};`;
  }
  return key;
}
