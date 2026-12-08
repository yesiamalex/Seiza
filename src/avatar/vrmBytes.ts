/**
 * A .vrm's bytes, downloaded once for everyone who wants them at the same
 * moment. On arriving, the train's avatar (loading/) and the world's
 * (useVrmLoader) both want yours: two downloads of a model of tens of
 * megabytes, side by side, used to halve each other's speed, so the train's
 * copy came about when the world did. Now they share one.
 *
 * Yours is kept a minute after it lands (for the train and the world to
 * pick up); anyone else's is let go the moment it's in (`keep` false):
 * a room of thirty arriving at once held every one of their files.
 */
const inFlight = new Map<string, Promise<ArrayBuffer>>();
const KEEP_MS = 60_000;

export function vrmBytes(url: string, keep = true): Promise<ArrayBuffer> {
  const have = inFlight.get(url);
  if (have) return have;
  const bytes = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status} for ${url}`))));
  inFlight.set(url, bytes);
  const forget = () => {
    if (inFlight.get(url) === bytes) inFlight.delete(url);
  };
  bytes.then(() => (keep ? setTimeout(forget, KEEP_MS) : forget()), forget);
  return bytes;
}

/** Where a .vrm's relative resources would be (it's a self-contained GLB, but the loader asks). */
export const vrmBase = (url: string) => url.slice(0, url.lastIndexOf("/") + 1);
