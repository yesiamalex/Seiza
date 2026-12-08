import { FX_KINDS, MAX_ADDON_EVENT_CHARS, type FxKind } from "../multiplayer/types";

/**
 * What anyone can show the whole room, whatever modes are on: a catch held
 * up on the beach, a fireworks show. Like the room modes' channel
 * (addons/bus.ts), but always open; the server rate-limits it, and shows
 * the fireworks one at a time. Every event comes from another browser, so
 * each handler checks every field it uses.
 */
export type FxEvent = Record<string, unknown>;
type Handler = (from: string, data: FxEvent) => void;

const handlers: Record<FxKind, Set<Handler>> = { fish: new Set(), fireworks: new Set() };
let sender: ((kind: FxKind, data: FxEvent) => void) | null = null;

/** App's side: where outgoing events go (the room socket), or null offline. */
export function connectFx(send: ((kind: FxKind, data: FxEvent) => void) | null) {
  sender = send;
}

/** Whether there's a room to send to (alone and offline, things just happen here). */
export const fxConnected = () => sender !== null;

export function sendFx(kind: FxKind, data: FxEvent) {
  sender?.(kind, data);
}

export function onFx(kind: FxKind, handler: Handler): () => void {
  handlers[kind].add(handler);
  return () => handlers[kind].delete(handler);
}

/** The socket's side. */
export function deliverFx(from: unknown, kind: unknown, data: unknown) {
  if (typeof from !== "string" || !(FX_KINDS as readonly unknown[]).includes(kind)) return;
  if (typeof data !== "object" || data === null || Array.isArray(data)) return;
  try {
    if (JSON.stringify(data).length > MAX_ADDON_EVENT_CHARS + 128) return;
  } catch {
    return;
  }
  for (const handler of handlers[kind as FxKind]) {
    try {
      handler(from, data as FxEvent);
    } catch (error) {
      console.warn(`[seiza] A ${String(kind)} event handler failed.`, error);
    }
  }
}
