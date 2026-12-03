import { useEffect } from "react";
import { advance, useThree } from "@react-three/fiber";

/** How often the world steps while its tab is in the background. Enough
 *  for a bell, an engine or a footstep to keep their rhythm; the picture
 *  nobody is looking at costs a few frames a second, not sixty. */
const HIDDEN_HZ = 8;

/**
 * Keeps the world going in a background tab.
 *
 * A hidden tab gets no animation frames, and most of the world's sound is
 * started from them: the crossing bell, an engine, the trains, a fire's
 * crackle, other people's footsteps. So switching tabs went silent, though
 * voices and the steady loops kept playing. While the tab is hidden this
 * steps the scene itself, a few times a second, from a worker's timer
 * (a page's own timers are slowed to once a second in the background;
 * a worker's are not). It stops the moment the tab is shown again, and
 * never runs in a headset, which draws its own frames.
 */
export function HiddenTicker() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (typeof Worker === "undefined" || typeof Blob === "undefined") return;
    let worker: Worker | null = null;
    let url = "";
    const stop = () => {
      worker?.terminate();
      worker = null;
      if (url) URL.revokeObjectURL(url);
      url = "";
    };
    const start = () => {
      if (worker) return;
      try {
        url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${Math.round(1000 / HIDDEN_HZ)});`], { type: "text/javascript" }));
        worker = new Worker(url);
        worker.onmessage = () => {
          if (!document.hidden || gl.xr.isPresenting) return;
          try {
            advance(performance.now());
          } catch {
            // A bad frame in the background must not stop the ticking.
          }
        };
      } catch {
        stop(); // No workers from blobs here (a strict policy): stay quiet.
      }
    };
    const onVisibility = () => (document.hidden ? start() : stop());
    document.addEventListener("visibilitychange", onVisibility);
    if (document.hidden) start();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [gl]);
  return null;
}
