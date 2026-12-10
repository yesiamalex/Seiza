import { useEffect, useRef, useState } from "react";
import { useProgress } from "@react-three/drei";
import { L, useLang } from "../i18n/lang";
import { noiseBuffer, noiseHit, toneHit, voice } from "../addons/sound";
import { vrmBytes } from "../avatar/vrmBytes";
import { joinedOnce } from "../avatar/joinPrimitives";
import { isDesignerAvatarUrl } from "../avatar/designer/avatarSpec";
import { speak } from "../guides/speech";
import { stationReading } from "../guides/reading";
import { pillButtonStyle, primaryButtonStyle } from "../ui/styles";
import { startArrival, type ArrivalControl, type ArrivalEvent } from "./arrivalScene";
import type { ToArrivalWorker } from "./arrival.worker";

/**
 * Arriving in a world, by the Seikansen (星環線), the train that links
 * the EcoSeiztem's worlds: you sit on its long seat at night, facing us,
 * and breathe, slowly, while the world loads. Through the
 * window behind you the night streams past (near poles fast, the hills
 * slow, the stars slower), and hung still in the sky is the world's own
 * constellation, drawing itself a line at a breath (seiza is also the
 * word for a constellation). When the world is ready the train slows into
 * its station, the sign with its name sliding into the window; the doors
 * chime open, the conductor says where you are, and your avatar stands,
 * turns, walks to the door and steps out, and you're there.
 *
 * While you wait, tap things: the window for a shooting star (and the next
 * line of the constellation), the straps to set them swinging, the
 * speaker for the next-station announcement, yourself for a little bow.
 * Once the world's there, a tap or any key goes straight in.
 *
 * Its own small renderer, a few thousand triangles (arrivalScene.ts), on a
 * thread of its own where the browser can (arrival.worker.ts): the world
 * builds itself on this one meanwhile, and used to hold the train still for
 * seconds at a time. Reduced motion: no rocking, no
 * walking; the train arrives and the screen fades.
 */

/** Each world's colour (its station's stripe, its sign). */
const WORLD_COLORS: Record<string, string> = {
  default: "#f2d16b",
  seizora: "#ffb35c",
  seizorai: "#ffd27a",
  seilaya: "#c8607a",
  seisugbo: "#3fb6a8",
  seiou: "#d8c98a",
  seinag: "#7fa7ff",
  tulay: "#e07a3f",
  iscolab: "#5fc4e8",
  seishore: "#ff9e7a",
  moon: "#c9d4f2",
};
/** How long the flash fades. */
const FADE_SECONDS = 0.7;
/** The night sky without WebGL: a few stars and the glow of the horizon. */
const FLAT_SKY = [
  "radial-gradient(1.5px 1.5px at 12% 18%, #fff 50%, transparent 51%)",
  "radial-gradient(1px 1px at 27% 42%, #dfe6ff 50%, transparent 51%)",
  "radial-gradient(1.5px 1.5px at 41% 12%, #fff 50%, transparent 51%)",
  "radial-gradient(1px 1px at 58% 30%, #dfe6ff 50%, transparent 51%)",
  "radial-gradient(2px 2px at 66% 16%, #fff6dc 50%, transparent 51%)",
  "radial-gradient(1px 1px at 79% 38%, #fff 50%, transparent 51%)",
  "radial-gradient(1.5px 1.5px at 88% 22%, #dfe6ff 50%, transparent 51%)",
  "radial-gradient(1px 1px at 8% 52%, #fff 50%, transparent 51%)",
  "radial-gradient(1px 1px at 47% 56%, #dfe6ff 50%, transparent 51%)",
  "radial-gradient(1.5px 1.5px at 93% 58%, #fff 50%, transparent 51%)",
  "radial-gradient(120% 60% at 50% 110%, #1d2b4a 0%, #0b0f20 60%)",
].join(", ");

const TIPS: [string, string][] = [
  ["Click a seat to sit; click the floor twice to walk there.", "席をクリックで座れます。床をダブルクリックでそこへ歩きます。"],
  ["Press T on a ride to change it; S brakes.", "乗り物ではTで切り替え、Sでブレーキ。"],
  ["Hot out? Find shade, or drink some water.", "暑いときは日陰へ。水を飲むのも忘れずに。"],
  ["Talk to anyone in a world: click them.", "ワールドの人をクリックすると、話しかけられます。"],
  ["Near a pet, press P to pat it.", "ペットの近くでPを押すと、なでられます。"],
];

/** A world's own colour, or one made from its id. */
export function worldColor(id: string): string {
  if (WORLD_COLORS[id]) return WORLD_COLORS[id];
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360}, 70%, 65%)`;
}


// --- its sounds ---------------------------------------------------------------------------

/** One wheel over a rail joint: a dull thump in the floor, the steel's
 *  click on top of it, a short ring of the rail. */
function wheelHit(v: NonNullable<ReturnType<typeof voice>>, delay: number, gain: number) {
  toneHit(v, { frequency: 95, sweepTo: 60, duration: 0.11, gain: 0.2 * gain, type: "sine", delay });
  noiseHit(v, { frequency: 320, duration: 0.07, gain: 0.16 * gain, q: 1.4, type: "bandpass", delay });
  noiseHit(v, { frequency: 2300, duration: 0.025, gain: 0.05 * gain, q: 2.5, type: "bandpass", delay: delay + 0.004 });
  toneHit(v, { frequency: 740 + Math.random() * 60, duration: 0.09, gain: 0.012 * gain, type: "triangle", delay: delay + 0.005 });
}
/**
 * The wheels over a rail joint, as from inside a car: the two axles of one
 * bogie, ta-tan, and then the next bogie's, ta-tan, closer together the
 * faster the train; under it all, the low rumble of running, lasting till
 * the next joint so it never quite stops while the train moves.
 */
function clack(level: number) {
  const speed = Math.max(0.3, Math.min(1.2, level));
  // Till the next joint (the scene's 1.1 s / speed) and a little over, so they overlap.
  const run = 1.1 / speed + 0.35;
  const v = voice(0.45 * Math.min(1, 0.4 + level * 0.6), undefined, 10, run + 0.5);
  if (!v) return;
  const axle = 0.085 / speed;
  const bogies = 0.34 / speed;
  const far = 0.55 + Math.random() * 0.1;
  wheelHit(v, 0, far);
  wheelHit(v, axle, far * 0.9);
  wheelHit(v, bogies, 1);
  wheelHit(v, bogies + axle, 0.92);
  // The rumble: looped noise, low, swelling in and out over the run.
  const { ctx, t } = v;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = true;
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 90 + 60 * speed;
  low.Q.value = 0.8;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(0.09 * speed, t + 0.3);
  env.gain.setValueAtTime(0.09 * speed, t + run - 0.3);
  env.gain.linearRampToValueAtTime(0, t + run);
  source.connect(low).connect(env).connect(v.out);
  source.start(t, Math.random() * 1.5);
  source.stop(t + run + 0.05);
}
/** The doors' chime: two soft tones, up. */
function chime() {
  const v = voice(0.6, undefined, 10, 1.6);
  if (!v) return;
  toneHit(v, { frequency: 880, duration: 0.6, gain: 0.08, type: "sine", attack: 0.01 });
  toneHit(v, { frequency: 1175, duration: 0.8, gain: 0.07, type: "sine", attack: 0.01, delay: 0.32 });
}
/** A shooting star: a bright little glissando. */
function sparkle() {
  const v = voice(0.5, undefined, 10, 1.2);
  if (!v) return;
  for (let i = 0; i < 4; i++) toneHit(v, { frequency: 1500 + i * 380, duration: 0.35, gain: 0.03, type: "sine", delay: i * 0.06 });
}
/** A strap's swing: a creak and a soft tap of the ring. */
function strapSound() {
  const v = voice(0.4, undefined, 10, 0.6);
  if (!v) return;
  noiseHit(v, { frequency: 1800, duration: 0.08, gain: 0.05, q: 3 });
  toneHit(v, { frequency: 2400, duration: 0.15, gain: 0.02, type: "triangle", delay: 0.05 });
}

/** Whether this browser can draw WebGL on a canvas handed to a worker. */
function offscreenWebGL(): boolean {
  if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") return false;
  try {
    const gl = new OffscreenCanvas(1, 1).getContext("webgl2");
    if (!gl) return false;
    // Given straight back: a page only gets so many contexts.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** The train's thread, started early (from the join screen: prewarmArrival)
 *  so its code is downloaded and running by the time you board, not
 *  fetched only then. */
let spare: Worker | null = null;
const spawnArrivalWorker = () => new Worker(new URL("./arrival.worker.ts", import.meta.url), { type: "module" });
/** The avatar the waiting thread already has (prepareArrival), and the one
 *  being sent: so it's sent once, and not again on boarding. */
let preparedUrl: string | null = null;
let preparing: string | null = null;

/**
 * From the join screen: the train's thread builds your avatar now, so it's
 * there, seated, from the train's first frame. Sent the bytes of the one
 * download of it (vrmBytes.ts); a designer avatar needs none.
 */
export function prepareArrival(url: string) {
  prewarmArrival();
  const worker = spare;
  if (!worker || url === preparedUrl || url === preparing) return;
  preparing = url;
  const send = (bytes: ArrayBuffer | null) => {
    if (preparing !== url || spare !== worker) return;
    preparing = null;
    preparedUrl = url;
    worker.postMessage({ k: "prepare", url, bytes: bytes && joinedOnce(bytes) } satisfies ToArrivalWorker);
  };
  if (isDesignerAvatarUrl(url)) send(null);
  else
    vrmBytes(url).then(send, () => {
      if (preparing === url) preparing = null;
    });
}

export function prewarmArrival() {
  if (spare || typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") return;
  try {
    spare = spawnArrivalWorker();
  } catch {
    spare = null;
  }
}

export function Arrival({
  ready,
  worldId,
  worldName,
  nameEn,
  nameJa,
  tagline,
  avatarUrl,
  onDone,
  onEnterVr,
}: {
  ready: boolean;
  worldId: string;
  worldName: string;
  /** The world's name in each language, for its station's sign. */
  nameEn?: string;
  nameJa?: string;
  /** A line under the name (world.json `tagline`). */
  tagline?: string;
  avatarUrl?: string | null;
  onDone: () => void;
  /** In a headset's own browser: arriving offers VR or the screen, and this
   *  goes into VR, from the tap itself (a browser only starts VR from one). */
  onEnterVr?: () => void;
}) {
  useLang();
  const host = useRef<HTMLDivElement>(null);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const skipRef = useRef(false);
  const [fading, setFading] = useState(false);
  const [breath, setBreath] = useState<"in" | "out">("in");
  // Without its 3D view (no second WebGL context to be had, or the browser
  // took it back while the world loaded behind it): stars drawn in CSS, and
  // in once the world's ready.
  const [flat, setFlat] = useState(false);
  const [tapped, setTapped] = useState(false);
  const goneRef = useRef(false);
  const finish = () => {
    if (goneRef.current) return;
    goneRef.current = true;
    setFading(true);
    window.setTimeout(() => doneRef.current(), FADE_SECONDS * 1000);
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (!flat || !ready) return;
    const timer = window.setTimeout(() => finishRef.current(), 1200);
    return () => window.clearTimeout(timer);
  }, [flat, ready]);
  // And whatever happens, in at most 12 s after the world's ready (30 s
  // with a choice to read), onto the screen.
  const choosing = Boolean(onEnterVr);
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => finishRef.current(), choosing ? 30_000 : 12_000);
    return () => window.clearTimeout(timer);
  }, [ready, choosing]);
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  const { loaded, total } = useProgress();
  const color = worldColor(worldId);
  const en = nameEn ?? worldName;
  const ja = nameJa ?? worldName;

  // Once the world's there, a key goes straight in (a tap does too: below).
  /** Tells the train something (on its thread, or this one). */
  const controlRef = useRef<((m: ToArrivalWorker) => void) | null>(null);
  useEffect(() => {
    const skip = () => {
      if (!readyRef.current) return;
      skipRef.current = true;
      controlRef.current?.({ k: "skip" });
    };
    window.addEventListener("keydown", skip);
    return () => window.removeEventListener("keydown", skip);
  }, []);

  useEffect(() => {
    // Begun a moment after mounting, not in the same breath: React's dev
    // double mount would otherwise take the waiting thread (and the avatar
    // already built in it, prepareArrival) and throw it away at once.
    let stop: (() => void) | undefined;
    const timer = window.setTimeout(() => (stop = begin()), 0);
    return () => {
      window.clearTimeout(timer);
      stop?.();
    };

    function begin(): (() => void) | undefined {
    const el = host.current;
    if (!el) return undefined;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    el.appendChild(canvas);
    const size = () => ({ width: el.clientWidth || window.innerWidth, height: el.clientHeight || window.innerHeight, pixelRatio: window.devicePixelRatio || 1 });
    const options = {
      worldId,
      color,
      ja,
      en,
      avatarUrl: avatarUrl ?? null,
      still: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
      ...size(),
    };
    const announce = () => {
      const said = stationReading(ja);
      speak(`次は、${said}。${said}です。`, "ja-JP", { volume: 0.8, rate: 1.05, who: "announcer" });
      speak(`The next station is ${en}.`, "en-US", { volume: 0.8, who: "announcer" });
    };
    const onEvent = (e: ArrivalEvent) => {
      if (e.k === "stats") {
        const w = window as unknown as { __arrivalStats?: { frames: number; longest: number }[] };
        (w.__arrivalStats ??= []).push({ frames: e.frames, longest: e.longest });
      } else if (e.k === "self") {
        if (import.meta.env.DEV) (window as unknown as { __arrivalSelfAt?: number }).__arrivalSelfAt = performance.now();
      } else if (e.k === "breath") setBreath(e.v);
      else if (e.k === "tapped") setTapped(true);
      else if (e.k === "lost") setFlat(true);
      else if (e.k === "finish") finishRef.current();
      else if (e.k === "announce") announce();
      else if (e.k === "doors") {
        chime();
        // As every train in Japan says when its doors open.
        speak("お降りの際は、足元にご注意ください。", "ja-JP", { volume: 0.75, rate: 1.08, who: "announcer" });
        speak("Please mind your step as you leave the train.", "en-US", { volume: 0.7, who: "announcer" });
      } else if (e.k === "sound") {
        if (e.v === "clack") clack(e.level ?? 1);
        else if (e.v === "sparkle") sparkle();
        else strapSound();
      }
    };

    // On its own thread where the browser can draw WebGL there; on this one otherwise.
    let worker: Worker | null = null;
    let prepared = false;
    let here: ArrivalControl | null = null;
    const send = (m: ToArrivalWorker) => {
      if (worker) worker.postMessage(m);
      else if (here) {
        if (m.k === "ready") here.setReady(m.v);
        else if (m.k === "skip") here.skip();
        else if (m.k === "tap") here.tap(m.x, m.y);
        else if (m.k === "resize") here.resize(m.width, m.height, m.pixelRatio);
        else if (m.k === "pin") here.pin(m.v);
        else if (m.k === "avatarBytes") here.avatarBytes(m.bytes);
      }
    };
    if (offscreenWebGL() && "transferControlToOffscreen" in canvas) {
      try {
        // The waiting thread, your avatar maybe already built in it.
        prepared = !!spare && preparedUrl === (avatarUrl ?? null);
        worker = spare ?? spawnArrivalWorker();
        spare = null;
        preparedUrl = null;
        preparing = null;
        worker.onmessage = (event: MessageEvent<ArrivalEvent>) => onEvent(event.data);
        worker.onerror = () => setFlat(true);
        const offscreen = canvas.transferControlToOffscreen();
        worker.postMessage({ k: "start", canvas: offscreen, options } satisfies ToArrivalWorker, [offscreen]);
      } catch {
        worker?.terminate();
        worker = null;
      }
    }
    if (!worker) {
      try {
        here = startArrival(canvas, options, onEvent);
      } catch {
        setFlat(true);
      }
    }
    controlRef.current = send;
    send({ k: "ready", v: readyRef.current });
    // Your avatar's model: one download, for the train now and the world
    // after (vrmBytes.ts), a copy handed to the train's thread.
    let gone = false;
    if (avatarUrl && !isDesignerAvatarUrl(avatarUrl) && !prepared)
      vrmBytes(avatarUrl).then(
        (bytes) => !gone && send({ k: "avatarBytes", bytes: joinedOnce(bytes) }),
        () => !gone && send({ k: "avatarBytes", bytes: null })
      );

    const resize = () => send({ k: "resize", ...size() });
    window.addEventListener("resize", resize);
    // Taps, as where they fall across the view.
    const onTap = (event: PointerEvent) => {
      if (readyRef.current) {
        skipRef.current = true;
        send({ k: "skip" });
        return;
      }
      const rect = canvas.getBoundingClientRect();
      send({ k: "tap", x: ((event.clientX - rect.left) / rect.width) * 2 - 1, y: -((event.clientY - rect.top) / rect.height) * 2 + 1 });
    };
    el.addEventListener("pointerdown", onTap);
    // In development only: a moment pinned, to look at (window.__arrivalAfter).
    let pinned: number | undefined;
    const pinTimer = import.meta.env.DEV
      ? window.setInterval(() => {
          const next = (window as unknown as { __arrivalAfter?: number }).__arrivalAfter;
          if (next !== pinned) send({ k: "pin", v: (pinned = typeof next === "number" ? next : undefined) });
        }, 250)
      : 0;
    return () => {
      gone = true;
      window.clearInterval(pinTimer);
      el.removeEventListener("pointerdown", onTap);
      window.removeEventListener("resize", resize);
      controlRef.current = null;
      if (worker) {
        worker.postMessage({ k: "stop" } satisfies ToArrivalWorker);
        // Its context goes with it.
        worker.terminate();
      }
      here?.stop();
      canvas.remove();
    };
    }
    // The avatar and names are read once, at the start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId, color]);

  // Ready, and a key or a tap once it is: to the train.
  useEffect(() => controlRef.current?.({ k: "ready", v: ready }), [ready]);

  const share = total > 0 ? Math.min(1, loaded / total) : 0;
  return (
    <div
      ref={host}
      role="status"
      aria-label={L(`Entering ${worldName}`, `${worldName}へ移動中`)}
      onPointerDown={() => {
        if (readyRef.current) skipRef.current = true;
      }}
      // The flash: the world's own colour, fading out to the world.
      style={{ position: "fixed", inset: 0, zIndex: 80, background: fading ? color : flat ? FLAT_SKY : "#0b0f20", opacity: fading ? 0 : 1, transition: `opacity ${FADE_SECONDS}s ease, background ${FADE_SECONDS / 2}s ease`, pointerEvents: fading ? "none" : "auto", overflow: "hidden", touchAction: "manipulation" }}
    >
      <div style={{ position: "absolute", zIndex: 1, left: 0, right: 0, bottom: 34, display: "grid", justifyItems: "center", gap: 8, color: "#fff", fontFamily: "system-ui, sans-serif", textShadow: "0 1px 6px rgba(0,0,0,0.7)", pointerEvents: "none", padding: "0 16px", textAlign: "center", opacity: fading ? 0 : 1, transition: "opacity 300ms" }}>
        <span style={{ fontSize: 14, opacity: 0.85, letterSpacing: 1, transition: "opacity 600ms" }}>{ready ? (choosing ? L("Step off into VR, or look around on the screen first", "VRで降りる?まずは画面で見てみる?") : L("Tap to step off", "タップで降りる")) : breath === "in" ? L("Breathe in…", "吸って…") : L("…and out", "…吐いて")}</span>
        {ready && onEnterVr && !fading && (
          // The headset's own browser: a flat window first is gentler, and
          // everything can be set up there (name, avatar, mic); VR is one
          // tap here, or the VR button later.
          <span style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", pointerEvents: "auto", margin: "4px 0 6px", textShadow: "none" }}>
            <button type="button" style={{ ...primaryButtonStyle, fontSize: 16, padding: "14px 26px" }} onClick={() => { onEnterVr(); finishRef.current(); }}>
              {L("Into VR", "VRへ")}
            </button>
            <button type="button" style={{ ...pillButtonStyle, fontSize: 15, padding: "13px 22px" }} onClick={() => finishRef.current()}>
              {L("Stay on the screen", "画面のまま")}
            </button>
          </span>
        )}
        <strong style={{ fontSize: 18, letterSpacing: 0.3 }}>{L(`Seikansen to ${worldName}`, `星環線 ${worldName}行き`)}</strong>
        {tagline && <span style={{ fontSize: 15, fontStyle: "italic", color, opacity: 0.95 }}>{tagline}</span>}
        <span aria-hidden style={{ width: 160, height: 3, borderRadius: 2, background: "rgba(255,255,255,0.18)", overflow: "hidden" }}>
          <span style={{ display: "block", height: "100%", width: `${Math.round((ready ? 1 : 0.1 + 0.85 * share) * 100)}%`, background: color, transition: "width 400ms" }} />
        </span>
        <span style={{ fontSize: 13, opacity: 0.75 }}>{!tapped && !flat ? L("Tap the window, a strap, the speaker, or yourself", "窓、つり革、スピーカー、自分をタップしてみて") : L(...tip)}</span>
      </div>
    </div>
  );
}
