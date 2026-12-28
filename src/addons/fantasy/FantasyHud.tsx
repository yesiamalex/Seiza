import { useEffect, useState } from "react";
import { L, useLang } from "../../i18n/lang";
import { Docked } from "../../ui/StatusDock";
import { Action, actionButtonStyle } from "../../ui/ActionDock";
import { useStore } from "../store";
import { freeEscape } from "../../ui/escape";
import { Choices, Hint, MODE_ACCENTS, ModeButton, SwordIcon } from "../ui";
import { fantasy, KO_SECONDS, pressCancel, pressEnd, pressStart, setElement, setGuard, setWeapon } from "./combat";
import { ELEMENT_COLORS, ELEMENT_LABELS, ELEMENTS, isBladed, MAX_HP, WEAPON_SPECS, WEAPONS, type Weapon } from "./weapons";
import { record, usedWeapons } from "./record";

const ACCENT = MODE_ACCENTS.fantasy;
const NONE = "none" as const;

/** Fantasy mode's button in the bar: pick a weapon and an element. */
export function FantasyButton() {
  useLang();
  const state = useStore(fantasy);
  // Escape sheathes it, once nothing's open for it to close first.
  useEffect(() => {
    if (!state.weapon) return;
    const onKey = (e: KeyboardEvent) => {
      if (freeEscape(e)) setWeapon(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.weapon]);
  return (
    <ModeButton id="fantasy" accent={ACCENT} icon={<SwordIcon />} label={L("Fantasy", "ファンタジー")} title={L("Fantasy mode: weapons", "ファンタジーモード:武器")}>
      <strong style={{ color: ACCENT }}>{L("Fantasy mode", "ファンタジーモード")}</strong>
      <Choices<Weapon | typeof NONE>
        title={L("Weapon", "武器")}
        options={[NONE, ...WEAPONS]}
        value={state.weapon ?? NONE}
        onChange={(w) => setWeapon(w === NONE ? null : w)}
        accent={ACCENT}
        render={(w) => (w === NONE ? L("None", "なし") : L(...WEAPON_SPECS[w].label))}
      />
      {state.weapon && <small style={{ marginTop: -6, color: ACCENT, opacity: 0.9 }}>{L(...WEAPON_SPECS[state.weapon].note)}</small>}
      <RecordTable />
      <Choices
        title={L("Special attack", "必殺技")}
        options={ELEMENTS}
        value={state.element}
        onChange={setElement}
        accent={ACCENT}
        render={(e) => (
          <>
            <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: ELEMENT_COLORS[e] }} />
            {L(...ELEMENT_LABELS[e])}
          </>
        )}
      />
      <Hint accent={ACCENT}>
        {L(
          "**Click** to swing (on a phone, the sword button). A blow lands only where the blade really meets a body; where two blades meet, both bounce off. **Hold F** (the shield button) to raise your blade across your chest: it catches more blows, not all of them. When the bar under your health is full, **hold the click** for your special. An arrow flies, so step out of its way. Arrows, bolts and spells fly to the crosshair in the middle of the screen. The **Necromancer**'s rod casts slow bolts instead, and its special raises three undead who fight for you a while. The **Mage**'s staff throws spells that burst where they land, hurting everyone near; its special marks a circle where you look and drops a falling star on it, so get out of a glowing circle fast. In VR, **just swing**: your blade cuts and parries wherever you put it. Draw your hand back over your shoulder with the bar full, and your next hard swing is the special. Draw a bow for real: with your right hand at the bow, **hold the trigger**, pull back, and let go to shoot where the arrow points. Only people holding a weapon can be hit, so choose None to step out.",
          "**クリック**で振る(スマホは剣ボタン)。刃が実際に体に当たったときだけダメージが入り、刃同士が当たると両方はじかれます。**Fキー長押し**(盾ボタン)で刃を胸の前に構えると、受けられる攻撃が増えます(全部ではありません)。体力の下のゲージが満タンなら、**クリック長押し**で必殺技。矢は飛んでくるので、よければ当たりません。矢・魔法弾・呪文は画面中央の照準に向かって飛びます。**ネクロマンサー**の杖は遅い魔法弾を放ち、必殺技ではアンデッド3体がしばらく代わりに戦います。**魔法使い**の杖は着弾点で弾ける魔法を放ち、周りの全員に当たります。必殺技は見ている場所に魔法陣を描き、そこへ流れ星を落とします。光る円が見えたらすぐ離れて。VRでは**そのまま振るだけ**で、刃の当たった所で攻撃・受け流しになります。ゲージ満タンで手を肩の後ろへ引くと、次の強い一振りが必殺技。弓は本物のように引きます。右手を弓に寄せて**トリガーを押したまま**引き、離すと矢の向きに飛びます。武器を持っている人だけが攻撃を受けるので、抜けたいときは「なし」を選んでください。"
        )}
      </Hint>
    </ModeButton>
  );
}

const GOLD = "#e8c37a";
/** Knockouts, downs, and assists over one: how well a weapon's going. */
const ratio = (r: { k: number; d: number; a: number }) => (r.k + r.a) / Math.max(1, r.d);

/** Little marks for the record: crossed blades, a skull, joined hands, a flame. */
const KoIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
    <path d="M4 4l11 11M20 4L9 15M14 18l4 2 2-4M10 18l-4 2-2-4" />
  </svg>
);
const DownIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5 11a7 7 0 1 1 14 0v3l-2 1v4H7v-4l-2-1z" />
    <circle cx="9.5" cy="11.5" r="1.4" fill="currentColor" />
    <circle cx="14.5" cy="11.5" r="1.4" fill="currentColor" />
  </svg>
);
const AssistIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 12l4-4 4 3 3-3 4 1 3 3-6 6-3-2-3 2z" />
  </svg>
);
const FlameIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z" />
  </svg>
);

/** One of the record's numbers, as a small badge: its mark, the number, its name. */
function Stat({ icon, value, label, color, title, compact = false }: { icon: JSX.Element; value: string | number; label: string; color: string; title: string; compact?: boolean }) {
  return (
    <span title={title} aria-label={`${title} ${value}`} style={{ display: "inline-flex", alignItems: "center", gap: compact ? 3 : 4, padding: compact ? "1px 6px 1px 4px" : "2px 7px 2px 5px", borderRadius: 6, background: "linear-gradient(180deg, rgba(40,22,30,0.85), rgba(16,12,18,0.85))", border: `1px solid ${color}66`, boxShadow: `inset 0 1px 0 rgba(255,255,255,0.08), 0 0 8px ${color}22`, color, fontVariantNumeric: "tabular-nums", lineHeight: 1.2 }}>
      {icon}
      <b style={{ color: "#fff", fontSize: 12 }}>{value}</b>
      {!compact && <span style={{ fontSize: 9, letterSpacing: 0.6, textTransform: "uppercase", opacity: 0.8 }}>{label}</span>}
    </span>
  );
}

/** The record for the weapon in hand, under the bars: knockouts, downs,
 *  assists, and its best combo, as small badges on one line, and a run of
 *  hits (`combo`) at its end rather than on a line of its own. */
function RecordLine({ weapon, combo }: { weapon: Weapon; combo?: JSX.Element | null }) {
  const r = useStore(record)[weapon];
  if (!r && !combo) return null;
  return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 4, fontSize: 11, textShadow: "none", whiteSpace: "nowrap" }}>
      {r && (
        <>
          <Stat compact icon={<KoIcon />} value={r.k} label="K" color={ACCENT} title={L("Knockouts", "撃破")} />
          <Stat compact icon={<DownIcon />} value={r.d} label="D" color="#b9a7b0" title={L("Knocked out", "ダウン")} />
          <Stat compact icon={<AssistIcon />} value={r.a} label="A" color="#8fd3ff" title={L("Assists", "アシスト")} />
          <Stat compact icon={<FlameIcon />} value={`×${r.combo}`} label={L("best", "最高")} color={GOLD} title={L("Best combo", "最高コンボ")} />
        </>
      )}
      {combo}
    </div>
  );
}

/** Your record with each weapon used so far, on this device: a card a
 *  weapon, its knockouts, downs, and assists as badges, its ratio, its best
 *  combo; the weapon going best crowned. */
function RecordTable() {
  const rows = useStore(record);
  const used = usedWeapons(rows);
  if (used.length === 0) return null;
  const champion = [...used].sort((a, b) => ratio(rows[b]!) - ratio(rows[a]!))[0];
  const total = used.reduce((t, w) => ({ k: t.k + rows[w]!.k, d: t.d + rows[w]!.d, a: t.a + rows[w]!.a }), { k: 0, d: 0, a: 0 });
  return (
    <div aria-label={L("Your record", "あなたの戦績")} style={{ display: "grid", gap: 6, padding: 8, borderRadius: 10, background: "linear-gradient(160deg, rgba(255,107,129,0.12), rgba(16,12,18,0.4) 60%)", border: `1px solid ${ACCENT}44` }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ color: ACCENT, fontSize: 12, letterSpacing: 0.4, textTransform: "uppercase" }}>{L("Your record", "戦績")}</strong>
        <small style={{ opacity: 0.75, fontVariantNumeric: "tabular-nums" }} title={L("(Knockouts + assists) per down, all weapons", "(撃破+アシスト)÷ダウン、全武器")}>
          {L("Ratio", "KDA比")} <b style={{ color: "#fff" }}>{ratio(total).toFixed(1)}</b>
        </small>
      </div>
      {used.map((w) => {
        const r = rows[w]!;
        const best = w === champion && used.length > 1;
        return (
          <div key={w} style={{ display: "grid", gap: 4, padding: "6px 8px", borderRadius: 8, background: "rgba(10,8,12,0.5)", border: `1px solid ${best ? GOLD + "88" : "rgba(255,255,255,0.08)"}` }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, fontSize: 12 }}>
              <span style={{ fontWeight: 700 }}>
                {best && <span aria-label={L("Going best", "絶好調")} title={L("Going best", "絶好調")} style={{ color: GOLD, marginRight: 4 }}>♛</span>}
                {L(...WEAPON_SPECS[w].label)}
              </span>
              <small style={{ opacity: 0.75, fontVariantNumeric: "tabular-nums" }}>{ratio(r).toFixed(1)}</small>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, fontSize: 11 }}>
              <Stat icon={<KoIcon />} value={r.k} label="K" color={ACCENT} title={L("Knockouts", "撃破")} />
              <Stat icon={<DownIcon />} value={r.d} label="D" color="#b9a7b0" title={L("Knocked out", "ダウン")} />
              <Stat icon={<AssistIcon />} value={r.a} label="A" color="#8fd3ff" title={L("Assists", "アシスト")} />
              <Stat icon={<FlameIcon />} value={`×${r.combo}`} label={L("best", "最高")} color={GOLD} title={L("Best combo", "最高コンボ")} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** A small ring with a dot, in the middle of the view. */
function Crosshair({ color, ready }: { color: string; ready: boolean }) {
  const size = ready ? 26 : 20;
  return (
    <div
      aria-hidden
      style={{
        position: "fixed",
        left: "50%",
        top: "50%",
        width: size,
        height: size,
        marginLeft: -size / 2,
        marginTop: -size / 2,
        borderRadius: "50%",
        border: `2px solid ${color}`,
        boxShadow: ready ? `0 0 10px ${color}, inset 0 0 6px ${color}` : "0 0 2px rgba(0,0,0,0.6)",
        pointerEvents: "none",
        zIndex: 23,
        transition: "width 0.2s, height 0.2s, margin 0.2s",
        display: "grid",
        placeItems: "center",
      }}
    >
      <div style={{ width: 4, height: 4, borderRadius: "50%", background: color, boxShadow: "0 0 2px rgba(0,0,0,0.6)" }} />
    </div>
  );
}

/** Health, the special's meter, and on a phone, the attack button. */
export function FantasyStatus({ touch }: { touch: boolean }) {
  useLang();
  const state = useStore(fantasy);
  const flash = useFlash(state.hurt);
  const [koSince, setKoSince] = useState<number | null>(null);
  useEffect(() => setKoSince(state.ko ? Date.now() : null), [state.ko]);
  const [, tick] = useState(0);
  useEffect(() => {
    if (koSince === null) return;
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, [koSince]);
  const full = state.meter >= 100;
  // The attack and guard, by the right thumb (ActionDock): kept mounted so
  // they can fade out when the weapon's put away or you're knocked out.
  const actions = (
    <Action order={0} show={touch && Boolean(state.weapon) && !state.ko}>
      {state.weapon && isBladed(state.weapon) && (
        <button
          type="button"
          className="seiza-round"
          aria-label={L("Guard (hold)", "防御(長押し)")}
          aria-pressed={state.guard}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setGuard(true);
          }}
          onPointerUp={() => setGuard(false)}
          onPointerCancel={() => setGuard(false)}
          onContextMenu={(e) => e.preventDefault()}
          style={actionButtonStyle(state.guard ? "#cfe6ff" : "rgba(255,255,255,0.8)", "secondary")}
        >
          <ShieldIcon />
        </button>
      )}
      <button
        type="button"
        className="seiza-round"
        aria-label={L("Attack (hold for special)", "攻撃(長押しで必殺技)")}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pressStart();
        }}
        onPointerUp={pressEnd}
        onPointerCancel={pressCancel}
        onContextMenu={(e) => e.preventDefault()}
        style={actionButtonStyle(full ? ELEMENT_COLORS[state.element] : ACCENT, "primary", attackFill(full ? ELEMENT_COLORS[state.element] : ACCENT, state.charge))}
      >
        <SwordIcon />
      </button>
    </Action>
  );
  if (!state.weapon) return actions;

  const left = koSince === null ? 0 : Math.max(0, Math.ceil(KO_SECONDS - (Date.now() - koSince) / 1000));
  return (
    <>
      {flash && <div aria-hidden style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 25, boxShadow: "inset 0 0 120px rgba(255,40,60,0.55)" }} />}
      {/* The crosshair, for what's shot rather than swung: arrows, bolts and
          spells fly to what's under it, and a bow's or staff's special lands
          there. In the element's colour when the special's ready. */}
      {!isBladed(state.weapon) && !state.ko && <Crosshair color={full ? ELEMENT_COLORS[state.element] : "rgba(255,255,255,0.85)"} ready={full} />}
      <Docked order={0}>
      <div
        role="status"
        style={{
          width: "min(250px, calc(100vw - 32px))",
          display: "grid",
          gap: 3,
          pointerEvents: "none",
          zIndex: 24,
          fontFamily: "system-ui, sans-serif",
          color: "white",
          textShadow: "0 1px 3px rgba(0,0,0,0.7)",
        }}
      >
        <Bar share={state.hp / MAX_HP} color={state.hp > 35 ? "#5dff8a" : "#ff4d4d"} height={9} />
        <Bar share={state.meter / 100} color={full ? ELEMENT_COLORS[state.element] : "rgba(255,255,255,0.55)"} height={5} glow={full} />
        {(state.ko || state.primed || full) && <small
          style={{
            textAlign: "center",
            fontSize: full && !state.ko ? 13 : 11,
            fontWeight: full && !state.ko ? 800 : 400,
            letterSpacing: full && !state.ko ? 0.3 : 0,
            color: full && !state.ko ? ELEMENT_COLORS[state.element] : undefined,
            opacity: 0.95,
          }}
        >
          {state.ko
            ? L(`Knocked out. Back in ${left}…`, `ダウン。あと${left}秒で復帰…`)
            : state.primed
              ? L("Special ready: swing hard!", "必殺技の準備完了:強く振って!")
              : full
                ? state.charge > 0
                  ? L("Charging…", "チャージ中…")
                  : touch
                    ? L("Hold the attack button: special!", "攻撃ボタン長押しで必殺技!")
                    : L("Hold the click: special!", "クリック長押しで必殺技!")
                : null}
        </small>}
        {state.charge > 0 && <Bar share={state.charge} color="#ffffff" height={3} />}
        <RecordLine
          weapon={state.weapon}
          combo={state.chain >= 2 && !state.ko ? (
          // Hits in a row fill the special faster (combat.ts), so say so.
          // Keyed by the count, so each hit in the run pops it again (GlobalStyles).
          <div key={state.chain} className="seiza-combo-pop" style={{ display: "inline-flex", alignItems: "baseline", gap: 5, padding: "1px 10px", borderRadius: 999, background: "rgba(16,12,18,0.7)", border: `1px solid ${full ? ELEMENT_COLORS[state.element] : GOLD}`, color: full ? ELEMENT_COLORS[state.element] : "#ffe3a3", boxShadow: `0 0 12px ${full ? ELEMENT_COLORS[state.element] : GOLD}55` }}>
            <span style={{ fontSize: 10, letterSpacing: 1, textTransform: "uppercase", opacity: 0.85 }}>{L("Combo", "コンボ")}</span>
            <b style={{ fontSize: 14, fontStyle: "italic", fontVariantNumeric: "tabular-nums" }}>×{state.chain}</b>
          </div>
          ) : null}
        />
      </div>
      </Docked>
      {actions}
    </>
  );
}

const ShieldIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

function Bar({ share, color, height, glow }: { share: number; color: string; height: number; glow?: boolean }) {
  return (
    <div style={{ height, borderRadius: height, background: "rgba(10,12,16,0.65)", border: "1px solid rgba(255,255,255,0.14)", overflow: "hidden" }}>
      <div
        style={{
          width: `${Math.max(0, Math.min(1, share)) * 100}%`,
          height: "100%",
          background: color,
          transition: "width 160ms linear",
          boxShadow: glow ? `0 0 10px ${color}` : undefined,
        }}
      />
    </div>
  );
}

/** True for a moment after each hit taken. */
function useFlash(hurt: number) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (hurt === 0) return;
    setOn(true);
    const timer = setTimeout(() => setOn(false), 180);
    return () => clearTimeout(timer);
  }, [hurt]);
  return on;
}

/** The attack button's charge, sweeping round under the glass. */
const attackFill = (color: string, charge: number) => `conic-gradient(${color} ${charge * 360}deg, rgba(16,17,22,0.82) 0deg)`;
