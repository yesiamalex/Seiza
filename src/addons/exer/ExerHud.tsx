import { useEffect, useSyncExternalStore, type CSSProperties } from "react";
import { L, useLang } from "../../i18n/lang";
import { pillButtonStyle } from "../../ui/styles";
import { Docked } from "../../ui/StatusDock";
import { useStore } from "../store";
import { Choices, Hint, MODE_ACCENTS, ModeButton } from "../ui";
import { activeRideSource, connectRideSource, disconnectRideSource, latestReading, onRideSourcesChange, rideSources } from "../sport";
import { getOffBehind, letOff, myPassenger, nearRide, passenger, releaseBell, rideBehind, ride, ringBell, setVehicle } from "./ride";
import { rideChoices, VEHICLE_LABELS, VEHICLE_SPECS, type Vehicle } from "./vehicles";

const ACCENT = MODE_ACCENTS.exer;
const NONE = "none" as const;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** On a keyboard: T goes through the rides (Shift+T back), on foot after
 *  the last; while riding, B rings the bell (or the horn), Esc gets off. */
function useBellKey(choices: Vehicle[]) {
  const key = choices.join();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (e.key.toLowerCase() === "t") {
        const order = [null, ...choices];
        const at = order.indexOf(ride.get().vehicle);
        setVehicle(order[(at + (e.shiftKey ? order.length - 1 : 1)) % order.length]);
        return;
      }
      if (!ride.get().vehicle) return;
      if (e.key.toLowerCase() === "b") ringBell();
      else if (e.key === "Escape") setVehicle(null);
    };
    // The horn sounds while B is held.
    const onUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "b") releaseBell();
    };
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", releaseBell);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", releaseBell);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

const useSources = () => useSyncExternalStore(onRideSourcesChange, () => rideSources().length, () => 0);

/** ExerSeiza's button in the bar: get on a bike, a skateboard, or a moped. */
export function ExerButton({ everyday = true }: { everyday?: boolean }) {
  useLang();
  const choices = rideChoices(everyday);
  useBellKey(choices);
  useSources();
  const state = useStore(ride);
  const bell = state.vehicle ? VEHICLE_SPECS[state.vehicle].bell : null;
  const sources = rideSources();
  const active = activeRideSource();
  return (
    <ModeButton id="exer" accent={ACCENT} icon={<BikeIcon />} label={L("Ride", "乗る")} title={L("ExerSeiza: ride a bike, a skateboard, or a moped", "ExerSeiza:自転車・スケボー・原付に乗る")}>
      <strong style={{ color: ACCENT }}>ExerSeiza</strong>
      <Choices<Vehicle | typeof NONE>
        title={L("Ride", "乗りもの")}
        options={[NONE, ...choices]}
        value={state.vehicle ?? NONE}
        onChange={(v) => setVehicle(v === NONE ? null : v)}
        accent={ACCENT}
        render={(v) => (v === NONE ? L("On foot", "徒歩") : L(...VEHICLE_LABELS[v]))}
      />
      {bell && (
        <button type="button" style={pillButtonStyle} {...holdToSound}>
          {bell === "bell" ? L("Ring the bell", "ベルを鳴らす") : L("Sound the horn", "クラクション")} <kbd style={{ opacity: 0.6, fontSize: 10 }}>B</kbd>
        </button>
      )}
      {state.vehicle && <RideStats />}
      {sources.length > 0 && (
        <div style={{ display: "grid", gap: 6 }}>
          <small style={{ opacity: 0.7 }}>{L("Smart trainer (SportSeiza)", "スマートトレーナー(SportSeiza)")}</small>
          {sources.map((s) => (
            <button key={s.id} type="button" style={toggle(active?.id === s.id)} onClick={() => (active?.id === s.id ? disconnectRideSource() : void connectRideSource(s.id))}>
              {L(...s.label)} · {active?.id === s.id ? L("Disconnect", "切断") : L("Connect", "接続")}
            </button>
          ))}
        </div>
      )}
      <Hint accent={ACCENT}>
        {L(
          "**T** goes through the rides (Shift+T back). **W** (or the pad) rides where you look, **A** and **D** ride to the side (with W at an angle, the ride turning to face the way it goes), **S** (or the pad pulled back) brakes and, stopped, backs up (at an angle with A or D), faster than walking, slower uphill. **B** rings the bike's bell, or sounds the moped's horn while held, and **Esc** (or **Get off** at the top) gets off. In VR, **hold the right trigger** to ride on (let go to coast to a stop), **squeeze the left trigger** to brake, press **A** for the bell (hold it for the moped's horn), and **B** to get off.",
          "**T**で乗りものを切り替え(Shift+Tで戻る)。**W**(またはパッド)で見ている方へ進み、**A**と**D**で横へ(**W**と一緒なら斜め前へ。乗りものは進む向きへ向きます)、**S**(またはパッドを後ろへ)でブレーキ、止まってからは後ろへ下がります(**A**か**D**と一緒なら斜め後ろへ)。歩くより速く、上り坂では遅くなります。**B**で自転車のベル、押している間は原付のクラクション、**Esc**(または上の「降りる」)で降ります。VRでは**右トリガーを押している間**進み(離すと止まります)、**左トリガー**でブレーキ、**A**でベル(原付は押している間クラクション)、**B**で降ります。"
        )}
      </Hint>
    </ModeButton>
  );
}

function RideStats() {
  const state = useStore(ride);
  const reading = latestReading();
  const parts = [`${(state.speed * 3.6).toFixed(1)} km/h`, `${Math.round(state.distance)} m`, L(`slope ${(state.gradient * 100).toFixed(1)}%`, `勾配 ${(state.gradient * 100).toFixed(1)}%`)];
  if (state.climb >= 1) parts.push(L(`climbed ${Math.round(state.climb)} m`, `上昇 ${Math.round(state.climb)} m`));
  if (reading?.cadence !== undefined) parts.push(`${Math.round(reading.cadence)} rpm`);
  if (reading?.power !== undefined) parts.push(`${Math.round(reading.power)} W`);
  if (reading?.heartRate !== undefined) parts.push(`${Math.round(reading.heartRate)} bpm`);
  return <small style={{ fontVariantNumeric: "tabular-nums" }}>{parts.join(" · ")}</small>;
}

/** Over the world while riding: the numbers; and on a computer, Get off
 *  beside them. On a phone, the bell (or horn) and Get off are round buttons
 *  by the thumb instead (RideTouchButtons), like Fantasy's attack and guard. */
export function ExerStatus({ touch, above = false }: { touch: boolean; above?: boolean }) {
  useLang();
  const state = useStore(ride);
  if (!state.vehicle) return null;
  const bell = VEHICLE_SPECS[state.vehicle].bell;
  return (
    <>
      <Docked order={1}>
        <div style={statusStyle}>
          <RideStats />
          {!touch && (
            <button type="button" style={{ ...pillButtonStyle, padding: "6px 12px" }} onClick={() => setVehicle(null)} title={L("Get off (Esc)", "降りる(Esc)")}>
              {L("Get off", "降りる")}
            </button>
          )}
        </div>
      </Docked>
      {touch && (
        <>
          {bell && (
            <button type="button" className="seiza-round" aria-label={bell === "bell" ? L("Ring the bell", "ベルを鳴らす") : L("Sound the horn (hold)", "クラクション(長押し)")} style={roundButton(ACCENT, 66, 18, above)} {...holdToSound}>
              {bell === "bell" ? <BellIcon /> : <HornIcon />}
            </button>
          )}
          <button type="button" className="seiza-round" aria-label={L("Get off", "降りる")} onClick={() => setVehicle(null)} style={roundButton("rgba(255,255,255,0.8)", 52, 96, above)}>
            <GetOffIcon />
          </button>
        </>
      )}
    </>
  );
}

/** A round button by the right thumb, over the touch controls' jump and
 *  seiza buttons: `right` in from the edge; higher when Fantasy's attack and
 *  guard are there too (`above`). Never higher than leaves room for the top
 *  bar (on a phone on its side it ran up past the screen's top, into the
 *  Avatar pill); on a short screen, over to the left of the jump buttons
 *  instead, so it needn't climb over them. */
const roundButton = (color: string, size: number, right: number, above: boolean): CSSProperties => ({
  ...pillButtonStyle,
  position: "fixed",
  right: `calc(${right}px + clamp(0px, (520px - 100dvh) * 1.4, 170px) + env(safe-area-inset-right, 0px))`,
  bottom: `min(calc(${(above ? 296 : 210) + (66 - size) / 2}px + env(safe-area-inset-bottom, 0px)), calc(100dvh - ${size + 76}px))`,
  width: size,
  height: size,
  padding: 0,
  justifyContent: "center",
  borderRadius: "50%",
  zIndex: 26,
  touchAction: "none",
  userSelect: "none",
  WebkitUserSelect: "none",
  color,
  background: "rgba(16,17,22,0.82)",
  border: `2px solid ${color}`,
  boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
  pointerEvents: "auto",
});

const BellIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
  </svg>
);
const HornIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 10v4h3l7 4V6L6 10z" />
    <path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11" />
  </svg>
);
const GetOffIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M14 4h5v16h-5" />
    <path d="M10 12H3M6 8l-4 4 4 4" />
  </svg>
);

/** Near a bike or moped someone's riding: get on behind them (E); behind
 *  someone: get off (E); riding with someone behind: let them off. */
export function RideAlong({ touch = false, above = false }: { touch?: boolean; above?: boolean }) {
  useLang();
  const near = useStore(nearRide);
  const behind = useStore(passenger);
  const mine = useStore(myPassenger);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || e.key.toLowerCase() !== "e") return;
      if (passenger.get().driver) getOffBehind();
      else {
        const { driver, kind } = nearRide.get();
        if (driver && kind) rideBehind(driver, kind);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const chip = (text: string, action: string, onClick: () => void, key?: string) => (
    <Docked order={4}>
      <div style={{ ...statusStyle, fontSize: 13 }}>
        <span>{text}</span>
        <button type="button" style={{ ...pillButtonStyle, padding: "5px 12px" }} onClick={onClick}>
          {action} {key && <kbd style={{ opacity: 0.6, fontSize: 10 }}>{key}</kbd>}
        </button>
      </div>
    </Docked>
  );
  // Riding behind on a phone: the same round Get off as the driver's, by the thumb.
  if (behind.driver && touch)
    return (
      <>
        <Docked order={4}>
          <div style={{ ...statusStyle, fontSize: 13 }}>{L("Riding behind", "うしろに乗っています")}</div>
        </Docked>
        <button type="button" className="seiza-round" aria-label={L("Get off", "降りる")} onClick={getOffBehind} style={roundButton(ACCENT, 66, 18, above)}>
          <GetOffIcon />
        </button>
      </>
    );
  if (behind.driver) return chip(L("Riding behind", "うしろに乗っています"), L("Get off", "降りる"), getOffBehind, "E");
  if (mine.id) return chip(L(`${mine.name || "Someone"} is riding behind you`, `${mine.name || "誰か"}がうしろに乗っています`), L("Let off", "降ろす"), () => letOff(mine.id!));
  if (near.driver && near.kind) return chip(near.kind === "bike" ? L(`Ride on ${near.name}'s carrier`, `${near.name}の荷台に乗る`) : near.kind === "rover" ? L(`Ride beside ${near.name}`, `${near.name}のとなりに乗る`) : near.kind === "boat" ? L(`Get in ${near.name}'s bangka`, `${near.name}のバンカーに乗る`) : L(`Ride behind ${near.name}`, `${near.name}のうしろに乗る`), L("Get on", "乗る"), () => rideBehind(near.driver!, near.kind!), "E");
  return null;
}

const statusStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "6px 12px",
  borderRadius: 999,
  background: "rgba(16,18,24,0.72)",
  color: "#fff",
  border: `1px solid ${ACCENT}`,
  pointerEvents: "auto",
};

const toggle = (on: boolean): CSSProperties => ({
  ...pillButtonStyle,
  justifyContent: "center",
  ...(on ? { background: "rgba(95,211,154,0.25)", border: `1px solid ${ACCENT}` } : {}),
});

export const BikeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="5.5" cy="17" r="3.5" />
    <circle cx="18.5" cy="17" r="3.5" />
    <path d="M5.5 17l4-8h5l4 8M9.5 9L8 6H6M14.5 9l-3 8" />
  </svg>
);

/** A bell or horn button: the horn sounds while it's held, the bell rings
 *  on the press (Enter or Space on a keyboard too). */
const holdToSound = {
  onPointerDown: (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    ringBell();
  },
  onPointerUp: releaseBell,
  onPointerCancel: releaseBell,
  onLostPointerCapture: releaseBell,
  onClick: (e: React.MouseEvent) => {
    if (e.detail !== 0) return;
    ringBell();
    setTimeout(releaseBell, 300);
  },
  onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
};
