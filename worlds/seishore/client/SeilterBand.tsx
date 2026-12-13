// Seilter's nights, on the stage: Seisoku Band hangs out by the pillar now
// and then, talking; when someone asks for a song (the request at the
// stage's front), they walk to their places and play it, PA-san takes the
// desk, Seina-san and Yoino-san watch from in front of it, and a few
// regulars come down the stairs to cheer. Everyone's own lines, in their
// own voices, along the way.
//
// What happens when (the songs, the cues, the talks) is seilterSongs.ts; this
// puts it in the world. Where people go and what they do and say goes out
// through a little store (useCrewOrders) to the townspeople's Guides; the
// music is band mode's own instruments, scheduled off the shared clock; and
// the players' bodies and hands are band mode's own playing poses
// (BandLayer's, moves.ts', body.ts'), on the townspeople's avatars, only
// while you're near enough to see them.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import type { WorldStateValue } from "../../../src/multiplayer/types";
import type { Chatter, GuidePost } from "../../../src/guides/Guide";
import { buildKit, buildLightStick, buildStick, buildWorn, guitarPose, kitPose, newHands, stickPose, type Hands } from "../../../src/addons/band/BandLayer";
import { KIT, playNote, warmNote, type Instrument } from "../../../src/addons/band/instruments";
import { scheduled, silence } from "../../../src/addons/sound";
import { sfxOutput } from "../../../src/audio/sfx";
import { bandBody, bandFace, updateGroove, type Groove } from "../../../src/addons/band/moves";
import { blendBody, copyBody, newBodyPose, poseBody, type BodyPose } from "../../../src/addons/body";
import { disposeTree, feetAndEye, holdInHand, poseHands, rigFor, toTrackedHand, wearOnChest, type HandTarget } from "../../../src/addons/rig";
import { sharedOverlay } from "../../../src/xr/body/bodyIk";
import { setFaceCue, type FaceCue } from "../../../src/avatar/useFacialExpressions";
import { soundZoneAt, wallsBetween } from "../../../src/scene/layout";
import { FLOOR_Y, LANDING_Y, PA_DESK, PILLAR, STAGE_GEAR, STAGE_Y, STAIR2 } from "./livehouse";
import { arrange, CUES, cueSeconds, hangoutAt, lyricTimes, MEMBERS, MUTE, parseShow, showAt, showSeconds, SHOW_KEY, SONGS, stepSeconds, TALKS, type Arrangement, type Member, type SongEvent } from "./seilterSongs";

/** Where you hear the band from, each frame (scratch, never kept). */
const EAR = new THREE.Vector3();

type Point = [number, number, number];

// --- what everyone's asked to do: read by the townspeople's Guides ------------------------------

export interface CrewOrder {
  post: GuidePost | null;
  act: string | null;
  say: { line: Chatter; seq: number } | null;
}
let orders: Record<string, CrewOrder> = {};
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** Each townsperson's orders from Seilter's night (none when there's nothing on). */
export function useCrewOrders(): Record<string, CrewOrder> {
  return useSyncExternalStore(subscribe, () => orders);
}
function publish(next: Record<string, CrewOrder>) {
  orders = next;
  for (const l of listeners) l();
}

/** The townspeople's avatars, as their Guides load them (for the players' hands). */
const avatars = new Map<string, VRM>();
export function registerCrewAvatar(id: string, vrm: VRM) {
  avatars.set(id, vrm);
}

/** Whether the band's up there now, holding the stage's instruments (the scene hides its own). */
export const bandOnStage = { current: false };

/** The show's lights: from Akane's hello to the bows, the house lights down
 *  and the stage's up, whatever the switches say; after, the switches again. */
let showLightsDown = false;
const lightListeners = new Set<() => void>();
export function useShowLights(): boolean {
  return useSyncExternalStore(
    (l) => {
      lightListeners.add(l);
      return () => lightListeners.delete(l);
    },
    () => showLightsDown
  );
}
function setShowLights(down: boolean) {
  if (down === showLightsDown) return;
  showLightsDown = down;
  for (const l of lightListeners) l();
}

// --- where everyone goes -------------------------------------------------------------------------

const STAGE_FACE: [number, number] = [-52, 86.5];
const HALL_FACE: [number, number] = [-61, 86.5];
/** The band's places: Hikari at her kit, Akane at the middle mic, Michi
 *  and Sora either side, all facing the room. */
const ON_STAGE: Record<Member, Point> = {
  hikari: [STAGE_GEAR.kit[0], STAGE_Y, STAGE_GEAR.kit[1]],
  akane: [STAGE_GEAR.mics[1][0] - 0.42, STAGE_Y, STAGE_GEAR.mics[1][1]],
  michi: [STAGE_GEAR.mics[2][0] - 0.55, STAGE_Y, STAGE_GEAR.mics[2][1] + 0.1],
  sora: [STAGE_GEAR.mics[0][0] - 0.55, STAGE_Y, STAGE_GEAR.mics[0][1] - 0.1],
};
/** Up onto the stage from the hall, at its front. */
const upOnto = (z: number): Point[] => [
  [-59.3, FLOOR_Y, z],
  [-59.9, STAGE_Y, z],
];
/** Round the pillar's ledge, leaning on it, facing in. */
const BY_PILLAR: Record<Member, Point> = {
  hikari: [PILLAR.x, FLOOR_Y, PILLAR.z + 0.72],
  akane: [PILLAR.x + 0.72, FLOOR_Y, PILLAR.z],
  sora: [PILLAR.x, FLOOR_Y, PILLAR.z - 0.72],
  michi: [PILLAR.x - 0.72, FLOOR_Y, PILLAR.z + 0.15],
};
const pzc = (PA_DESK.z0 + PA_DESK.z1) / 2;
/** Round the PA desk's north end, never through it. */
const ROUND_THE_DESK: Point[] = [
  [PA_DESK.x0 - 0.5, FLOOR_Y, PA_DESK.z1 + 0.45],
  [PA_DESK.x1 + 0.4, FLOOR_Y, PA_DESK.z1 + 0.45],
];
const STAFF: Record<string, { at: Point; face: [number, number]; path: Point[] }> = {
  pa: { at: [PA_DESK.x1 + 0.4, FLOOR_Y, pzc], face: HALL_FACE, path: ROUND_THE_DESK },
  // Out from behind the bar by its east end, up past the desk's front.
  seina: {
    at: [PA_DESK.x0 - 0.65, FLOOR_Y, pzc - 0.45],
    face: HALL_FACE,
    path: [
      [-50.55, FLOOR_Y, 80.6],
      [-50.55, FLOOR_Y, 82.3],
      [PA_DESK.x0 - 0.5, FLOOR_Y, PA_DESK.z0 - 0.4],
    ],
  },
  yoino: { at: [PA_DESK.x0 - 0.7, FLOOR_Y, pzc + 0.45], face: HALL_FACE, path: [[-53.0, FLOOR_Y, 85.4]] },
};
/** Regulars who come down to watch: in by the second stair's landing, out the same way. */
const LANDING: Point = [(STAIR2.x0 + STAIR2.x1) / 2, LANDING_Y, 80.4];
const DOWN_THE_STAIRS: Point[] = [
  [(STAIR2.x0 + STAIR2.x1) / 2, LANDING_Y, (STAIR2.turnZ + STAIR2.turnZ1) / 2],
  [STAIR2.footX + 0.3, FLOOR_Y, (STAIR2.turnZ + STAIR2.turnZ1) / 2],
];
const AUDIENCE: Record<string, { at: Point; path: Point[] }> = {
  yuto: { at: [-57.7, FLOOR_Y, 85.5], path: [...DOWN_THE_STAIRS, [-54.2, FLOOR_Y, 84.5]] },
  kenji: { at: [-58.3, FLOOR_Y, 84.7], path: [...DOWN_THE_STAIRS, [-54.2, FLOOR_Y, 84.5]] },
  kaito: { at: [-57.4, FLOOR_Y, 87.4], path: [...DOWN_THE_STAIRS, [-54.4, FLOOR_Y, 88.0]] },
  ren: { at: [-58.4, FLOOR_Y, 87.0], path: [...DOWN_THE_STAIRS, [-54.4, FLOOR_Y, 88.0]] },
};
/** The light sticks they wave, a colour each (Yoino-san's too, from in front of the desk). */
const FANS: Record<string, { color: string; at: Point }> = {
  yuto: { color: "#4fb8ff", at: AUDIENCE.yuto.at },
  kenji: { color: "#ffd24a", at: AUDIENCE.kenji.at },
  kaito: { color: "#ff6aa8", at: AUDIENCE.kaito.at },
  ren: { color: "#7cff9e", at: AUDIENCE.ren.at },
  yoino: { color: "#c38bff", at: STAFF.yoino.at },
};
interface Fan {
  detach: () => void;
  hands: Hands;
  drawn: HandTarget;
  weight: number;
}

// --- the players' hands ------------------------------------------------------------------------

interface Player {
  instrument: Instrument;
  prop: THREE.Object3D | null;
  detach: () => void;
  hands: Hands;
  drawn: { right: HandTarget; left: HandTarget };
  groove: Groove;
  body: BodyPose;
  settled: BodyPose | null;
  weight: number;
  note: { n: number; at: number } | null;
  prev: { n: number; at: number } | null;
}
const INSTRUMENTS: Record<Member, Instrument> = { hikari: "kit", michi: "electric", akane: "electric", sora: "bass" };
const target = (): HandTarget => ({ pos: [0, 0.6, -0.3], blade: [0, 1, 0], fingers: [0, 0, -1], curl: 0.6 });
function easeHand(drawn: HandTarget, goal: HandTarget, k: number) {
  for (let i = 0; i < 3; i++) {
    drawn.pos[i] += (goal.pos[i] - drawn.pos[i]) * k;
    drawn.blade[i] += (goal.blade[i] - drawn.blade[i]) * k;
    drawn.fingers[i] += (goal.fingers[i] - drawn.fingers[i]) * k;
  }
  drawn.curl = (drawn.curl ?? 0.6) + ((goal.curl ?? 0.6) - (drawn.curl ?? 0.6)) * k;
}
const scratchFeet = new THREE.Vector3();
const scratchScale = new THREE.Vector3();

/** Picks up their instrument: a guitar or bass on the chest; the kit (its own, at their size) in front, sticks in hand. */
function takeUp(member: Member, vrm: VRM): Player | null {
  const rig = rigFor(vrm);
  if (!rig) return null;
  const instrument = INSTRUMENTS[member];
  let prop: THREE.Object3D | null = null;
  let detach = () => {};
  if (instrument === "kit") {
    const anchor = vrm.scene.parent;
    if (anchor) {
      const kit = buildKit();
      kit.scale.setScalar(feetAndEye(rig, scratchFeet) / anchor.getWorldScale(scratchScale).y);
      kit.traverse((o) => (o.userData.navIgnore = true));
      anchor.add(kit);
      prop = kit;
      const sticks = [buildStick("stick"), buildStick("stick")];
      const letGo = [holdInHand(vrm, "right", sticks[0]), holdInHand(vrm, "left", sticks[1])];
      detach = () => {
        anchor.remove(kit);
        disposeTree(kit);
        letGo.forEach((f) => f());
        sticks.forEach(disposeTree);
      };
    }
  } else {
    const worn = buildWorn(instrument === "bass" ? "bass" : "electric");
    const off = wearOnChest(vrm, rig, worn);
    prop = worn;
    detach = () => {
      off();
      disposeTree(worn);
    };
  }
  return { instrument, prop, detach, hands: newHands(), drawn: { right: target(), left: target() }, groove: { energy: 0.2 }, body: newBodyPose(), settled: null, weight: 0, note: null, prev: null };
}

/** Each one's face while playing: their own way of being into it. */
function playingFace(member: Member, soloing: boolean, instrument: Instrument): FaceCue {
  if (member === "michi") return soloing ? { blink: 0.85, relaxed: 0.45 } : { relaxed: 0.35, sad: 0.15 };
  if (member === "akane") return { happy: 0.85 };
  if (member === "sora") return { relaxed: 0.45 };
  return { ...bandFace(instrument), happy: 0.6 };
}

// --- the night ---------------------------------------------------------------------------------

const arrangements = new Map<number, Arrangement>();
const arrangementOf = (song: number) => {
  let a = arrangements.get(song);
  if (!a) arrangements.set(song, (a = arrange(SONGS[song])));
  return a;
};

/** How far the music carries before it isn't worth playing, and the hands before they aren't worth posing. */
const HEAR_RANGE = 45;
const SEE_RANGE = 24;
/** The band's level against everything else (voices, the room): about
 *  6 dB down from band mode's own, which is a player's instrument in their
 *  hands. A whole band at that, every note, drowned the room out. */
const BAND_LEVEL = 0.5;

/** How long a frame may spend making the song's string sounds ahead (ms). */
const WARM_MS_PER_FRAME = 2;

/** How far ahead notes are scheduled on the audio clock (seconds): more
 *  than a hitch, not just a slow frame. At 0.18, a page held up for longer
 *  (an avatar arriving, a reconnect on a poor connection) bunched up or
 *  dropped the notes in between, and the song glitched; at 0.6 a phone's
 *  longer stalls (people arriving for the show, in their own avatars) still
 *  dropped the music while the voices, spoken by the system, carried on.
 *  The audio clock plays what's scheduled however the page is doing. */
const LOOKAHEAD = 1.5;

/** Whose ringing a note stops: each guitarist's and the bass's own last note, and the hi-hat's (closing it chokes it open). */
function chokeOf(e: SongEvent): string | undefined {
  if (e.instrument === "kit") return e.note === KIT.hat || e.note === KIT.openHat ? "seilter-hat" : undefined;
  return `seilter-${e.who}`;
}

/** Each song's string notes, once each, in the order they're first played: what to warm. */
const warmLists = new Map<number, SongEvent[]>();
function warmList(song: number, arrangement: Arrangement): SongEvent[] {
  let list = warmLists.get(song);
  if (!list) {
    const seen = new Set<string>();
    list = arrangement.events.filter((e) => {
      if (e.instrument === "kit" || e.note === MUTE) return false;
      const key = `${e.instrument}:${e.note}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    warmLists.set(song, list);
  }
  return list;
}
const STAGE_MIDDLE = new THREE.Vector3(-61.2, STAGE_Y + 1.2, 86.5);

export function SeilterNights({ worldState }: { worldState: Record<string, WorldStateValue> }) {
  const camera = useThree((s) => s.camera);
  // (In development, ?seilterShow=1@20 starts song 1, twenty seconds in, to
  // look at; @-30 starts it thirty seconds from now. A script filming it can
  // set window.__seilterShow = { song, start } instead, when it's ready.)
  const devShow = useRef(
    import.meta.env.DEV && typeof location !== "undefined"
      ? (() => {
          const m = /^(\d+)@(-?\d+)$/.exec(new URLSearchParams(location.search).get("seilterShow") ?? "");
          return m ? { song: Number(m[1]) % SONGS.length, start: Date.now() - Number(m[2]) * 1000 } : null;
        })()
      : null
  ).current;
  const show = devShow ?? parseShow(worldState[SHOW_KEY]);
  const showRef = useRef(show);
  showRef.current = show;
  const state = useRef({
    key: "",
    says: new Map<string, number>(),
    seq: 0,
    lastT: -1,
    step: -1,
    eventAt: 0,
    countBeat: -1,
    /** The strings warmed for this show so far (a few a frame while everyone gathers). */
    warmed: "",
    warmAt: 0,
    /** Hands to move when their notes sound (scheduled a little ahead). */
    poses: [] as { at: number; who: Member; note: number; kick: boolean }[],
    lastPublish: 0,
    talkLine: "",
  });
  const players = useRef(new Map<Member, Player>());
  const fans = useRef(new Map<string, Fan>());
  const frame = useRef(0);

  // Everyone back to their own rounds when the live house goes.
  useEffect(
    () => () => {
      for (const [member, p] of players.current) {
        p.detach();
        setFaceCue(avatars.get(member), "band", null);
      }
      players.current.clear();
      for (const f of fans.current.values()) f.detach();
      fans.current.clear();
      bandOnStage.current = false;
      setShowLights(false);
      publish({});
    },
    []
  );

  useFrame((_, delta) => {
    frame.current++;
    const now = Date.now();
    const s = state.current;
    const pinned = import.meta.env.DEV ? (window as unknown as { __seilterShow?: { song: number; start: number } }).__seilterShow : undefined;
    const sh = pinned ?? showRef.current;
    const song = sh ? SONGS[sh.song] : null;
    const arrangement = sh ? arrangementOf(sh.song) : null;
    const seconds = sh ? (now - sh.start) / 1000 : 0;
    const live = sh && song && arrangement && seconds >= 0 && seconds < showSeconds(song, arrangement);
    const moment = live ? showAt(song!, arrangement!, seconds) : null;
    const ear = camera.getWorldPosition(EAR);
    const away = ear.distanceTo(STAGE_MIDDLE);

    // --- orders, a few times a second -----------------------------------------------------------
    const next: Record<string, CrewOrder> = {};
    const order = (id: string): CrewOrder => (next[id] ??= { post: null, act: null, say: null });
    const say = (id: string, line: Chatter, key: string) => {
      // Each line once: a new seq when it's new.
      if (!s.says.has(key)) s.says.set(key, ++s.seq);
      order(id).say = { line, seq: s.says.get(key)! };
    };
    if (live && moment) {
      const key = `show-${sh!.start}`;
      for (const m of MEMBERS) {
        const o = order(m);
        // Off the stage, up onto it at its front.
        const z = ON_STAGE[m][2];
        o.post = { key, arrive: !!devShow || !!pinned, at: ON_STAGE[m], face: STAGE_FACE, path: m === "hikari" || m === "michi" ? undefined : upOnto(z) };
        o.act = null;
      }
      for (const [id, spot] of Object.entries(STAFF)) {
        const o = order(id);
        o.post = { key, arrive: !!devShow || !!pinned, at: spot.at, face: spot.face, path: spot.path };
        o.act = null;
      }
      for (const [id, spot] of Object.entries(AUDIENCE)) {
        const o = order(id);
        o.post = { key, arrive: !!devShow || !!pinned, at: spot.at, face: HALL_FACE, path: spot.path, via: LANDING };
        o.act = null;
      }
      // The cues and Akane's words, as their moments come (not ones long past, joining late).
      for (const [i, cue] of CUES.entries()) {
        const at = cueSeconds(cue, song!, arrangement!);
        if (seconds >= at && seconds < at + 4) say(cue.who, cue.line(song!), `${key}-cue-${i}`);
      }
      for (const [i, lyric] of lyricTimes(song!, arrangement!).entries()) if (seconds >= lyric.at && seconds < lyric.at + 4) say("akane", lyric.line, `${key}-lyric-${i}`);
    } else {
      const hang = hangoutAt(now / 1000);
      if (hang) {
        const key = `hang-${Math.floor(now / 1000 / 420)}`;
        const BY = BY_PILLAR;
        for (const m of MEMBERS) {
          const fromStage = m === "hikari" || m === "michi";
          order(m).post = { key, at: BY[m], face: [PILLAR.x, PILLAR.z], path: fromStage ? [[-59.9, STAGE_Y, BY[m][2]], [-59.3, FLOOR_Y, BY[m][2]]] : undefined };
        }
        if (hang.line >= 0) {
          const said = TALKS[hang.talk][hang.line];
          say(said.who, said.line, `${key}-talk-${hang.talk}-${hang.line}-${Math.floor((now / 1000) % 420 / (6 * TALKS[hang.talk].length))}`);
        }
      }
    }
    // Only when something changed (Guides re-render on a new object).
    const sig = JSON.stringify(Object.entries(next).map(([id, o]) => [id, o.post?.key, o.act, o.say?.seq]));
    if (sig !== s.key) {
      s.key = sig;
      publish(next);
    }

    // --- the music ------------------------------------------------------------------------------
    const playing = !!(live && moment && (moment.phase === "play" || moment.phase === "count"));
    bandOnStage.current = !!(live && moment && moment.phase !== "gather");
    setShowLights(!!(live && moment && moment.phase !== "gather" && moment.phase !== "done"));
    // Warm the song's strings while the band walks on, a couple of
    // milliseconds' worth a frame (at least one), so the first chorus
    // doesn't stall a frame making them. Three a frame, whatever they
    // took, was ten milliseconds and more in each of a song's first frames.
    if (live && song && arrangement) {
      const key = `${sh!.song}`;
      if (s.warmed !== key) {
        s.warmed = key;
        s.warmAt = 0;
      }
      const notes = warmList(sh!.song, arrangement);
      const until = performance.now() + WARM_MS_PER_FRAME;
      for (let k = 0; s.warmAt < notes.length && (k === 0 || performance.now() < until); k++, s.warmAt++) warmNote(notes[s.warmAt].instrument, notes[s.warmAt].note);
    }
    const t = performance.now() / 1000;
    if (playing && away < HEAR_RANGE) {
      // Through the walls it's quieter, as voices are.
      const walls = wallsBetween(soundZoneAt(ear.x, ear.z, ear.y), soundZoneAt(STAGE_MIDDLE.x, STAGE_MIDDLE.z, STAGE_MIDDLE.y));
      const distance = away * (walls === 0 ? 1 : walls === 1 ? 2.4 : 4.5);
      const ctx = sfxOutput()?.ctx;
      if (moment!.phase === "count") {
        const beat = Math.floor((moment!.t * song!.bpm) / 60);
        if (beat !== s.countBeat) {
          s.countBeat = beat;
          if (ctx) scheduled(ctx.currentTime, { velocity: BAND_LEVEL }, () => playNote("kit", KIT.rim, distance));
        }
        s.step = -1;
        s.eventAt = 0;
      } else if (ctx) {
        // Scheduled on the audio clock a little ahead, each note at its own
        // moment: a slow frame can't drag the band, and none comes late.
        const each = stepSeconds(song!);
        const songT = moment!.songT;
        const until = Math.floor((songT + LOOKAHEAD) / each);
        const events = arrangement!.events;
        if (until < s.step) s.eventAt = 0;
        // Joining late (or back from a stall), only what's still to come.
        while (s.eventAt < events.length && events[s.eventAt].step * each < songT - 0.05) s.eventAt++;
        while (s.eventAt < events.length && events[s.eventAt].step <= until) {
          const e = events[s.eventAt++];
          const lead = Math.max(0, e.step * each - songT);
          const at = ctx.currentTime + lead;
          const choke = chokeOf(e);
          if (e.note === MUTE) {
            if (choke) silence(choke, at);
            continue;
          }
          scheduled(at, { velocity: (e.v ?? 1) * BAND_LEVEL, choke }, () => playNote(e.instrument, e.note, distance));
          s.poses.push({ at: t + lead, who: e.who, note: e.note, kick: e.instrument === "kit" && e.note === KIT.kick });
        }
        s.step = until;
      }
    } else {
      s.step = -1;
      s.eventAt = 0;
      s.countBeat = -1;
    }
    // The hands, as their notes sound. (Kicks are the foot's: the hands stay where they were.)
    if (s.poses.length) {
      let keep = 0;
      for (const pose of s.poses) {
        if (pose.at > t) {
          s.poses[keep++] = pose;
          continue;
        }
        const p = players.current.get(pose.who);
        if (p && !pose.kick) {
          p.prev = p.note;
          p.note = { n: pose.note, at: pose.at };
        }
      }
      s.poses.length = keep;
    }

    // --- the players' bodies and hands ------------------------------------------------------------
    const showing = !!(live && moment && moment.phase !== "gather" && moment.phase !== "done");
    const spot = new THREE.Vector3();
    const soloing = moment?.section === "solo";
    const dt = Math.min(delta, 0.1);
    for (const m of MEMBERS) {
      const vrm = avatars.get(m);
      // Playing only once they're at their place on the stage (not on the way).
      const there = !!vrm && Math.hypot(vrm.scene.getWorldPosition(spot).x - ON_STAGE[m][0], spot.z - ON_STAGE[m][2]) < 0.6;
      const holding = showing && there;
      let p = players.current.get(m);
      if (holding && vrm && !p && away < SEE_RANGE + 6) {
        p = takeUp(m, vrm) ?? undefined;
        if (p) players.current.set(m, p);
      }
      if (!p || !vrm) continue;
      const rig = rigFor(vrm);
      p.weight += ((holding ? 1 : 0) - p.weight) * (1 - Math.exp(-4 * dt));
      if (!holding && p.weight < 0.02) {
        p.detach();
        setFaceCue(vrm, "band", null);
        players.current.delete(m);
        continue;
      }
      if (!rig || away > SEE_RANGE) continue;
      const now2 = performance.now() / 1000;
      const overlay = sharedOverlay(vrm, frame.current);
      const energy = updateGroove(p.groove, p.instrument, p.note, false, now2, dt);
      setFaceCue(vrm, "band", holding ? playingFace(m, soloing && m === "michi", p.instrument) : null);
      bandBody(p.instrument, p.note, energy, 0, now / 1000, now2, p.body);
      if (!p.settled) p.settled = copyBody(p.body, newBodyPose());
      else blendBody(p.settled, p.body, 1 - Math.exp(-6 * dt));
      poseBody(rig, overlay, p.settled, p.weight, p.weight);
      if (p.instrument === "kit") kitPose(p.hands, p.note, now2, p.prev);
      else if (p.prop) guitarPose(p.hands, rig, p.prop, p.instrument === "bass" ? "bass" : "electric", p.note, now2);
      const k = 1 - Math.exp(-(p.note && now2 - p.note.at < 0.5 ? 26 : 8) * dt);
      easeHand(p.drawn.right, p.hands.right, k);
      easeHand(p.drawn.left, p.hands.left, k);
      poseHands(rig, overlay, toTrackedHand("right", p.drawn.right), toTrackedHand("left", p.drawn.left), p.weight);
    }

    // --- the fans' light sticks, waved two beats to a sweep ----------------------------------------
    const cheering = !!(live && moment && (moment.phase === "play" || moment.phase === "bow"));
    const wave = moment && song ? (moment.songT * song.bpm) / 60 / 2 / 0.9 : 0;
    for (const [id, fanSpot] of Object.entries(FANS)) {
      const vrm = avatars.get(id);
      const there = !!vrm && Math.hypot(vrm.scene.getWorldPosition(spot).x - fanSpot.at[0], spot.z - fanSpot.at[2]) < 0.6;
      const up = cheering && there;
      let f = fans.current.get(id);
      if (up && vrm && !f && away < SEE_RANGE + 6) {
        const stick = buildLightStick(FANS[id].color);
        const letGo = holdInHand(vrm, "right", stick);
        f = {
          detach: () => {
            letGo();
            disposeTree(stick);
          },
          hands: newHands(),
          drawn: target(),
          weight: 0,
        };
        fans.current.set(id, f);
      }
      if (!f || !vrm) continue;
      f.weight += ((up ? 1 : 0) - f.weight) * (1 - Math.exp(-4 * dt));
      if (!up && f.weight < 0.02) {
        f.detach();
        fans.current.delete(id);
        continue;
      }
      const rig = rigFor(vrm);
      if (!rig || away > SEE_RANGE) continue;
      stickPose(f.hands, true, false, wave);
      easeHand(f.drawn, f.hands.right, 1 - Math.exp(-10 * dt));
      poseHands(rig, sharedOverlay(vrm, frame.current), toTrackedHand("right", f.drawn), null, f.weight);
    }
  }, -0.4);

  return null;
}
