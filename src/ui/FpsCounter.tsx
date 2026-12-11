import { useEffect, useRef, useState } from "react";
import { onPerfReport, perfReport, setPerfOpen, type PerfReport } from "./perfProbe";
import { JUMP_COLUMN_HEIGHT_CSS, TOUCH_WRAPPER_BOTTOM_OFFSET_PX } from "../player/touchControlsMetrics";

/**
 * A small frames-per-second readout in the bottom-right corner.
 *
 * Counts requestAnimationFrame callbacks, which is the same clock the 3D
 * canvas renders on, and writes straight to the DOM twice a second rather
 * than through React state, so measuring the frame rate never costs a
 * re-render of its own. On touch screens it sits just above the jump
 * button instead of underneath it.
 *
 * Tap it for what the frames are going on (perfProbe.tsx): frame times,
 * draws, memory, and the heaviest things in view, read on the device itself.
 */
export function FpsCounter({ aboveTouchControls }: { aboveTouchControls: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - last;
      if (elapsed >= 500) {
        const fps = Math.round((frames * 1000) / elapsed);
        const el = ref.current;
        if (el) {
          el.textContent = `${fps} FPS`;
          el.style.color = fps >= 50 ? "#7CFF9E" : fps >= 30 ? "#e8c37a" : "#ff7a72";
        }
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const [open, setOpen] = useState(false);
  const [report, setReport] = useState<PerfReport | null>(null);
  useEffect(() => {
    setPerfOpen(open);
    if (!open) return;
    return onPerfReport(() => setReport(perfReport()));
  }, [open]);
  useEffect(() => () => setPerfOpen(false), []);

  return (
    <>
    {open && <PerfPanel report={report} aboveTouchControls={aboveTouchControls} />}
    <div
      ref={ref}
      role="button"
      aria-label="Frame rate: tap for details"
      onClick={() => setOpen((o) => !o)}
      style={{
        position: "absolute",
        right: "calc(12px + env(safe-area-inset-right, 0px))",
        bottom: aboveTouchControls
          ? `calc(env(safe-area-inset-bottom, 0px) + ${TOUCH_WRAPPER_BOTTOM_OFFSET_PX}px + ${JUMP_COLUMN_HEIGHT_CSS} + 10px)`
          : "calc(10px + env(safe-area-inset-bottom, 0px))",
        zIndex: 6,
        cursor: "pointer",
        userSelect: "none",
        padding: "3px 7px",
        borderRadius: 6,
        background: "rgba(16,17,22,0.55)",
        color: "#7CFF9E",
        font: "600 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        letterSpacing: 0.3,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      -- FPS
    </div>
    </>
  );
}

function PerfPanel({ report, aboveTouchControls }: { report: PerfReport | null; aboveTouchControls: boolean }) {
  const lines = report
    ? [
        `frame ${report.frameP50} ms · p95 ${report.frameP95} · worst ${report.frameMax}`,
        `draws ${report.calls} · ${Math.round(report.triangles / 1000)}k triangles`,
        `programs ${report.programs} · textures ${report.textures} · geometries ${report.geometries}`,
        `${report.level} · pixel ratio ${report.pixelRatio} · ${report.canvas}`,
        `${report.heapMb !== null ? `memory ${report.heapMb} MB · ` : ""}avatar parts ${report.skinned}`,
        "heaviest in view:",
        ...report.heaviest.map((h) => `  ${h}`),
        ...(report.costly.length ? ["costly materials in view:", ...report.costly.map((c) => `  ${c}`)] : []),
      ]
    : ["measuring…"];
  const bottom = aboveTouchControls
    ? `(env(safe-area-inset-bottom, 0px) + ${TOUCH_WRAPPER_BOTTOM_OFFSET_PX}px + ${JUMP_COLUMN_HEIGHT_CSS} + 36px)`
    : "(36px + env(safe-area-inset-bottom, 0px))";
  return (
    <pre
      style={{
        position: "absolute",
        right: "calc(12px + env(safe-area-inset-right, 0px))",
        bottom: `calc${bottom}`,
        zIndex: 6,
        margin: 0,
        // On a phone it sits high, above the jump button: never taller than
        // the room left above it (under the top bar), scrolling past that.
        maxWidth: "min(calc(100vw - 24px), 380px)",
        maxHeight: `calc(100dvh - ${bottom} - 64px - env(safe-area-inset-top, 0px))`,
        overflowY: "auto",
        overscrollBehavior: "contain",
        boxSizing: "border-box",
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        pointerEvents: "auto",
        padding: "6px 9px",
        borderRadius: 8,
        background: "rgba(16,17,22,0.8)",
        color: "#e8ecf2",
        font: "500 11px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
      }}
    >
      {lines.join("\n")}
    </pre>
  );
}
