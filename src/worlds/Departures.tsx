/**
 * The station in the app: every world on the Seikansen (星環線) from the
 * join screen, before you've even stepped onto this one's platform. A
 * departures board laid out like an app shelf: each world's own icon (its
 * favicon, from its own address, so it is always that world's current
 * one), its name and platform; pick one for its blurb and a button to
 * board, which opens that world in a new tab with your name carried over
 * (handoff.ts), the way the station in the world does (Portals.tsx).
 *
 * Each world is its own deployment and its own app, so this is a way to
 * get to them from one installed app, not one app that holds them all.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { PortalConfig, PortalWorld } from "../config/worldConfig";
import { L, useLang } from "../i18n/lang";
import { CloseIcon, TrainIcon } from "../ui/icons";
import { portalUrl } from "./Portals";
import { boardingUrl, type Traveller } from "./handoff";
import { SEIKANSEN, stopId } from "./seikansen";
import { useExclusiveMenu } from "../ui/exclusiveMenu";
import { motion, usePresence } from "../ui/motion";
import { standalone } from "../ui/install";
import { trophyEvent } from "../trophies/trophies";

const BAND = "#1d2433";
const AMBER = "#ffc35a";

interface Stop {
  world: PortalWorld;
  url: string;
  icon: string;
  color: string;
  platform: number;
}

/** The worlds with an address, in the board's order, numbered as platforms. */
export function departures(config: PortalConfig | undefined): Stop[] {
  if (!config) return [];
  const stops: Stop[] = [];
  for (const world of config.worlds) {
    const url = portalUrl(config, world);
    if (!url) continue;
    const base = url.endsWith("/") ? url : `${url}/`;
    const icon = new URL("favicon.svg", base.startsWith("/") ? window.location.origin + base : base).href;
    stops.push({ world, url, icon, color: world.color ?? "#9fb4ff", platform: stops.length + 1 });
  }
  return stops;
}

/** A world's icon on a tile of its own colour; its initial if the icon can't be fetched (offline). */
function AppIcon({ stop, size }: { stop: Stop; size: number }) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: size * 0.26,
        display: "grid",
        placeItems: "center",
        background: `linear-gradient(160deg, ${stop.color}55, ${stop.color}1f)`,
        border: `1px solid ${stop.color}88`,
        boxShadow: `0 6px 18px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.12)`,
      }}
    >
      {failed ? (
        <span style={{ fontWeight: 800, fontSize: size * 0.42, color: stop.color }}>{stop.world.label.charAt(0)}</span>
      ) : (
        <img src={stop.icon} alt="" width={size * 0.62} height={size * 0.62} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} style={{ display: "block" }} />
      )}
    </span>
  );
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

function Board({ stops, here, traveller, onClose, closing = false }: { stops: Stop[]; here: string; traveller: Traveller | null; onClose: () => void; closing?: boolean }) {
  const lang = useLang();
  const inApp = standalone();
  const clock = useClock();
  const [picked, setPicked] = useState<Stop | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // In the world, one panel at a time: this puts away whatever opened it.
  useExclusiveMenu("departures", true, onClose);
  // Once, on opening: focus to the close button, and Escape to close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      opener?.focus?.();
    };
  }, []);
  // The line's colours, end to end, under the board's band.
  const stripe = useMemo(() => {
    const n = stops.length;
    return `linear-gradient(90deg, ${stops.map((s, i) => `${s.color} ${(i / n) * 100}% ${((i + 1) / n) * 100}%`).join(", ")})`;
  }, [stops]);
  const name = (w: PortalWorld) => (lang === "ja" ? w.labelJa ?? w.label : w.label);
  const blurb = (w: PortalWorld) => (lang === "ja" ? w.blurbJa ?? w.blurb : w.blurb);
  return (
    <div
      className={`seiza-departures-backdrop ${motion("backdrop", closing).className}`}
      style={{ ...motion("backdrop", closing).style, pointerEvents: closing ? "none" : undefined }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-label={L("Departures: other worlds", "発車案内:ほかのワールド")} className={`seiza-departures ${motion("rise", closing).className}`} style={motion("rise", closing).style}>
        <div style={{ background: BAND, padding: "12px 14px 10px", display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ color: AMBER }}>
            <TrainIcon size={22} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 10.5, letterSpacing: "0.18em", textTransform: "uppercase", opacity: 0.7 }}>星環線 · Seikansen</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{L("Departures", "発車案内")}</div>
          </div>
          <span aria-label={L(`The time is ${clock}`, `現在 ${clock}`)} style={{ fontFamily: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace", fontSize: 20, fontWeight: 700, color: AMBER, letterSpacing: "0.06em", textShadow: `0 0 10px ${AMBER}66` }}>
            {clock}
          </span>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={L("Close the departures board", "発車案内を閉じる")} className="seiza-departures-close">
            <CloseIcon size={16} />
          </button>
        </div>
        <div aria-hidden style={{ height: 4, background: stripe }} />

        <div className="seiza-departures-grid" role="list">
          {stops.map((stop) => {
            const isHere = stop.world.id === here;
            const isPicked = picked?.world.id === stop.world.id;
            return (
              <div role="listitem" key={stop.world.id}>
                <button
                  type="button"
                  className="seiza-departures-tile"
                  disabled={isHere}
                  aria-pressed={isPicked}
                  onClick={() => setPicked(isPicked ? null : stop)}
                  style={{ borderColor: isPicked ? stop.color : "transparent", background: isPicked ? `${stop.color}1a` : undefined }}
                >
                  <AppIcon stop={stop} size={60} />
                  <span style={{ fontSize: 13, fontWeight: 650, lineHeight: 1.2 }}>{name(stop.world)}</span>
                  <span style={{ fontSize: 10.5, opacity: 0.6 }}>
                    {isHere ? L("You are here", "現在地") : L(`Platform ${stop.platform}`, `${stop.platform}番線`)}
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        <div className="seiza-departures-detail" aria-live="polite">
          {picked ? (
            <>
              <AppIcon stop={picked} size={48} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 15 }}>{name(picked.world)}</strong>
                  <span style={{ fontSize: 11, opacity: 0.6 }}>
                    {L(`Platform ${picked.platform}`, `${picked.platform}番線`)} · {new URL(picked.url, window.location.href).host}
                  </span>
                </div>
                {blurb(picked.world) && <div style={{ fontSize: 12.5, opacity: 0.82, lineHeight: 1.45, marginTop: 3 }}>{blurb(picked.world)}</div>}
              </div>
              <a
                href={boardingUrl(picked.url, traveller)}
                // In the installed app, the next world opens in this window
                // (a new tab would leave the app for the browser).
                target={inApp ? undefined : "_blank"}
                rel="noopener noreferrer"
                onClick={() => {
                  trophyEvent("board", { id: picked.world.id });
                  onClose();
                }}
                className="seiza-departures-board"
                style={{ background: picked.color }}
              >
                {L("Board", "乗車")} {inApp ? "→" : "↗"}
              </a>
            </>
          ) : (
            <span style={{ fontSize: 12.5, opacity: 0.7, lineHeight: 1.45 }}>
              {inApp
                ? L("Pick a world to see where its train goes. It opens here, in the app, with your name.", "ワールドを選ぶと行き先が見られます。このアプリの中で、あなたの名前のまま開きます。")
                : L("Pick a world to see where its train goes. It opens in a new tab, with your name, and this world stays open here.", "ワールドを選ぶと行き先が見られます。新しいタブで、あなたの名前のまま開き、このワールドはここに開いたままです。")}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

const CSS = `
  .seiza-departures-backdrop { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 12px; box-sizing: border-box; background: rgba(4,6,10,0.62); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
  .seiza-departures { width: min(720px, 100%); max-height: calc(100dvh - 24px); display: flex; flex-direction: column; overflow: hidden; border-radius: 16px; background: rgb(14,16,23); border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 30px 80px rgba(0,0,0,0.6); color: white; font-family: system-ui, sans-serif; text-align: left; }
  .seiza-departures-close { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; border: 1px solid rgba(255,255,255,0.18); background: rgba(255,255,255,0.08); color: white; cursor: pointer; }
  .seiza-departures-grid { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 6px; padding: 14px; }
  .seiza-departures-tile { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 6px 10px; border-radius: 14px; border: 1.5px solid transparent; background: transparent; color: inherit; font: inherit; cursor: pointer; text-align: center; transition: background 160ms ease, transform 160ms ease; }
  .seiza-departures-tile:hover:not(:disabled) { background: rgba(255,255,255,0.06); }
  .seiza-departures-tile:active:not(:disabled) { transform: scale(0.97); }
  .seiza-departures-tile:disabled { cursor: default; opacity: 0.55; }
  .seiza-departures-tile:focus-visible, .seiza-departures-board:focus-visible, .seiza-departures-close:focus-visible { outline: 2px solid ${AMBER}; outline-offset: 2px; }
  .seiza-departures-detail { display: flex; align-items: center; gap: 12px; padding: 12px 14px calc(12px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid rgba(255,255,255,0.08); background: rgba(255,255,255,0.03); min-height: 52px; }
  .seiza-departures-board { flex-shrink: 0; padding: 10px 18px; border-radius: 999px; color: #10131a; font-weight: 800; font-size: 14px; text-decoration: none; white-space: nowrap; }
  @media (max-width: 480px) {
    .seiza-departures-grid { grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); padding: 10px; gap: 2px; }
    .seiza-departures-detail { flex-wrap: wrap; align-items: flex-start; }
    .seiza-departures-detail > div { flex: 1 1 calc(100% - 64px) !important; }
    .seiza-departures-board { flex: 1 1 100%; text-align: center; }
  }
  /* A phone on its side: shorter tiles, and the hint only once there's a pick, so the shelf shows. */
  @media (max-height: 480px) {
    .seiza-departures-tile { padding: 8px 4px 6px; gap: 4px; }
    .seiza-departures-detail:not(:has(a)) { display: none; }
  }
  .seiza-departures-open { display: flex; align-items: center; gap: 10px; width: 100%; box-sizing: border-box; padding: 9px 12px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.05); color: white; font: inherit; font-size: 13px; cursor: pointer; text-align: left; }
  .seiza-departures-open:hover { background: rgba(255,255,255,0.09); }
`;

/**
 * A row that opens the departures board, with a few of the worlds' icons on
 * it: on the join screen, and in the world under who's here. The same line
 * in every world (seikansen.ts); `config` only for a deployment of its own.
 */
export function DeparturesButton({ config = SEIKANSEN, worldId, traveller, onOpen }: { config?: PortalConfig; worldId: string; traveller: Traveller | null; onOpen?: () => void }) {
  useLang();
  const here = stopId(worldId);
  const stops = useMemo(() => departures(config), [config]);
  const [open, setOpen] = useState(false);
  const [mounted, closing] = usePresence(open);
  if (stops.length === 0) return null;
  const shown = stops.filter((s) => s.world.id !== here).slice(0, 4);
  const more = stops.length - shown.length - (stops.some((s) => s.world.id === here) ? 1 : 0);
  const peek: CSSProperties = { marginLeft: -8, borderRadius: 9, boxShadow: "0 0 0 2px rgb(16,17,24)" };
  return (
    <>
      <style>{CSS}</style>
      <button type="button" className="seiza-departures-open" onClick={() => (onOpen ? onOpen() : setOpen(true))} aria-haspopup="dialog">
        <span style={{ color: AMBER }}>
          <TrainIcon size={18} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontWeight: 650 }}>{L("Other worlds", "ほかのワールド")}</span>
          <span style={{ display: "block", fontSize: 11, opacity: 0.6 }}>{L("Departures on the Seikansen line", "星環線の発車案内")}</span>
        </span>
        <span aria-hidden style={{ display: "flex", alignItems: "center", paddingLeft: 8 }}>
          {shown.map((stop) => (
            <span key={stop.world.id} style={peek}>
              <AppIcon stop={stop} size={26} />
            </span>
          ))}
          {more > 0 && <span style={{ marginLeft: 6, fontSize: 11, opacity: 0.65 }}>+{more}</span>}
        </span>
      </button>
      {/* On the page itself: the join form's frosted glass (a backdrop
          filter) would otherwise be the box this "fixed" board is placed in. */}
      {mounted && createPortal(<Board stops={stops} here={here} traveller={traveller} onClose={() => setOpen(false)} closing={closing} />, document.body)}
    </>
  );
}

/** The board on its own, for a world to open from wherever it likes (the
 *  roster's Other worlds row), so it outlives the panel that opened it. */
export function DeparturesBoard({ config = SEIKANSEN, worldId, traveller, open, onClose }: { config?: PortalConfig; worldId: string; traveller: Traveller | null; open: boolean; onClose: () => void }) {
  useLang();
  const stops = useMemo(() => departures(config), [config]);
  const [mounted, closing] = usePresence(open);
  if (stops.length === 0 || !mounted) return null;
  return createPortal(
    <>
      <style>{CSS}</style>
      <Board stops={stops} here={stopId(worldId)} traveller={traveller} onClose={onClose} closing={closing} />
    </>,
    document.body
  );
}
