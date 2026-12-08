/// <reference lib="webworker" />
// The arrival's train, on a thread of its own (see arrivalScene.ts): the
// page hands over its canvas and talks to it through these messages.
import { prepareSelf, startArrival, type ArrivalControl, type ArrivalOptions } from "./arrivalScene";

export type ToArrivalWorker =
  | { k: "start"; canvas: OffscreenCanvas; options: ArrivalOptions }
  | { k: "ready"; v: boolean }
  | { k: "skip" }
  | { k: "tap"; x: number; y: number }
  | { k: "resize"; width: number; height: number; pixelRatio: number }
  | { k: "pin"; v: number | undefined }
  /** Your avatar's bytes, from the page's one download of them (or null: it failed). */
  | { k: "avatarBytes"; bytes: ArrayBuffer | null }
  /** On the join screen, before boarding: your avatar, to have it built and seated before the train leaves. */
  | { k: "prepare"; url: string; bytes: ArrayBuffer | null }
  | { k: "stop" };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let train: ArrivalControl | null = null;

scope.onmessage = (event: MessageEvent<ToArrivalWorker>) => {
  const m = event.data;
  switch (m.k) {
    case "start":
      try {
        train = startArrival(m.canvas, m.options, (e) => scope.postMessage(e));
      } catch {
        // No WebGL here: the page shows its stars instead.
        scope.postMessage({ k: "lost" });
      }
      break;
    case "ready":
      train?.setReady(m.v);
      break;
    case "skip":
      train?.skip();
      break;
    case "tap":
      train?.tap(m.x, m.y);
      break;
    case "resize":
      train?.resize(m.width, m.height, m.pixelRatio);
      break;
    case "pin":
      train?.pin(m.v);
      break;
    case "prepare":
      prepareSelf(m.url, m.bytes);
      break;
    case "avatarBytes":
      train?.avatarBytes(m.bytes);
      break;
    case "stop":
      train?.stop();
      train = null;
      break;
  }
};
