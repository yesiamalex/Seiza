import { useCallback, useEffect, useRef, useState } from "react";
import { soundZoneAt, throughWalls, wallsBetween } from "../scene/layout";
import {
  BUSY_BACKOFF_MS,
  hasAnyMedia,
  isSending,
  planPeers,
  tuneOpus,
  VOICE_MAX_BITRATE,
  voiceVolume,
  screenVolume,
  MEGAPHONE_VOLUME,
} from "./meshPolicy";
import type { PlayerMedia, PlayerState } from "../multiplayer/types";
import { audioRunning, closeVoiceAudioContext, onAudioStateChange, unlockAudio, voiceAudioContext } from "./audioContext";
import { isPlayerBlocked } from "../multiplayer/playerFilter";

// On unless a deployer explicitly turns it off. The per-world switch is
// `voiceEnabled` in world.json (see App.tsx); this env var is the
// build-level override.
export const VOICE_ENABLED = import.meta.env.VITE_SEIZA_VOICE_ENABLED !== "false";

/**
 * Peer-to-peer media mesh: microphone, camera, and screen sharing over one
 * connection per peer, signalled through the room server (worker/room.ts's
 * "voiceSignal" relay). No media server — audio and video flow directly
 * between browsers, with an optional TURN relay if the deployer sets one.
 *
 * Every participant connects to every other (O(n²)), which is the right
 * trade for classroom-sized rooms and needs no extra infrastructure. Past
 * the soft cap (see meshPolicy.ts), each client keeps its nearest peers (anyone who can
 * be heard first), so in a big room you hear the people around you, as
 * you would in a hall.
 *
 * Costs are kept down deliberately:
 * - capture resolution and frame rate are constrained at the source, and
 *   each outgoing video track gets a bitrate cap;
 * - connections exist only while someone actually has media on;
 * - remote video is decoded only while something on screen is showing it
 *   (see VideoPanel), so an idle share costs nothing to a viewer looking
 *   the other way;
 * - a muted mic sends nothing at all, and voice is capped at 24 kbps
 *   (see tuneOpus for why it isn't also cut during silence).
 */
/**
 * Voices are made louder than they arrive, then held under a limiter, so a
 * quiet microphone or a laptop's small speakers are still easy to hear and
 * a loud one doesn't distort. One chain per page, shared by every voice.
 */
const VOICE_BOOST = 1.8;
const voiceOutputs = new WeakMap<AudioContext, AudioNode>();
function voiceOutput(context: AudioContext): AudioNode {
  let input = voiceOutputs.get(context);
  if (!input) {
    const boost = context.createGain();
    boost.gain.value = VOICE_BOOST;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 10;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    boost.connect(limiter).connect(context.destination);
    input = boost;
    voiceOutputs.set(context, input);
  }
  return input;
}

/** setLocalDescription(), with this app's voice preferences written in. */
async function setTunedLocalDescription(connection: RTCPeerConnection) {
  const description = connection.signalingState === "have-remote-offer" ? await connection.createAnswer() : await connection.createOffer();
  await connection.setLocalDescription({ type: description.type, sdp: tuneOpus(description.sdp ?? "") });
}

// A webcam thumbnail beside an avatar is small on screen, so capture it
// small: a 320x240 stream at 15fps is a fraction of the bandwidth and the
// encode cost of the 720p default most cameras hand out.
const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15, max: 20 } },
};
// Shared screens are mostly still text, so trade frame rate for sharpness.
/**
 * A screen share, and its sound where the browser can share one. Sound
 * comes with a share only in some cases (Chrome and Edge: a browser tab with
 * "Share tab audio" on, or on Windows and ChromeOS a whole screen with
 * "Share system audio"; Safari, Firefox and a window never), so a share
 * without it is told so (screenNoAudio) instead of going out silent.
 * The sound as it is, not a voice's: no echo cancelling, noise
 * suppression or levelling, which flatten music and film. Members the
 * browser doesn't know are ignored by it.
 */
const SCREEN_CONSTRAINTS = {
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
  // Up to 20 a second for something moving (see screenFramerate): a still
  // screen gives a frame only when it changes, so this costs nothing then.
  video: { width: { max: 1280 }, height: { max: 720 }, frameRate: { ideal: 15, max: 20 } },
  // Chrome and Edge: offer "Share system audio" for a whole screen, and
  // leave Seiza's own tab off the list (sharing it shows the share inside itself).
  systemAudio: "include",
  selfBrowserSurface: "exclude",
  surfaceSwitching: "include",
} as MediaStreamConstraints;
/** The picture alone, for a browser that refuses the request above. */
const SCREEN_VIDEO_ONLY = { video: SCREEN_CONSTRAINTS.video } as MediaStreamConstraints;
const CAMERA_MAX_BITRATE = 250_000;
const SCREEN_MAX_BITRATE = 1_200_000;
/**
 * Tighter ceilings for a connection that turned out to need a TURN relay.
 *
 * A direct peer-to-peer stream costs the deployer nothing — the bytes go
 * between the two browsers. A relayed one is billed: Cloudflare Realtime
 * TURN includes 1,000 GB/month and charges $0.05/GB beyond it, and it is
 * metered on relayed traffic in both directions. Screen share is by far
 * the biggest lever there, at roughly half a gigabyte per hour per
 * receiving peer at the direct cap.
 *
 * So relayed senders are throttled rather than cut off. The picture is
 * worse, and a legible screen share at 600 kbps is a far better outcome
 * than an unexpected bill or a policy of refusing to relay at all.
 * Nothing changes for the direct connections, which are the majority.
 */
const RELAYED_CAMERA_MAX_BITRATE = 120_000;
const RELAYED_SCREEN_MAX_BITRATE = 600_000;
/**
 * What one sender's video may add up to across all its connections.
 *
 * Every viewer gets their own copy (there is no server in the middle), so
 * a presenter seen by a whole class sends the screen thirty times. Past a
 * handful of viewers the per-connection ceiling is divided between them,
 * down to a floor that still reads: a screen is mostly still, and the
 * encoder ("detail") lowers the frame rate before the sharpness.
 */
// Sized to a home connection's upload (often 5–10 Mbps on Wi-Fi), with
// room left for the voice and the room's own connection: at 8 Mbps a
// share to a full room filled the uplink, and then everything on it
// dropped, voice and the room too, the share itself last.
const SCREEN_UPLOAD_BUDGET = 3_500_000;
const SCREEN_MIN_BITRATE = 150_000;

/**
 * What a share is showing, as the encoder should treat it. "detail" (slides,
 * a document, code): sharp, and frames dropped first when the connection is
 * tight. "motion" (a video, a demo, scrolling, a game): smooth, and
 * sharpness given up first. Every share was "detail" at 8 frames a second,
 * so anything moving came out as a slideshow. Told apart by how many new
 * frames the capture gives (a still screen gives next to none): see
 * nextScreenMode.
 */
export type ScreenMode = "detail" | "motion";
/** New frames a second, captured, that mean it's moving, and that mean it's
 *  still; and how many readings (2 s apart) in a row it takes to switch,
 *  so a slide change or a moment's pause doesn't flip it. */
const MOVING_FPS = 8;
const STILL_FPS = 3;
const TO_MOTION_READINGS = 2;
const TO_DETAIL_READINGS = 3;
/** The share's mode after this reading (`recent`: the latest readings,
 *  newest last). */
export function nextScreenMode(mode: ScreenMode, recent: readonly number[]): ScreenMode {
  if (mode === "detail") {
    const last = recent.slice(-TO_MOTION_READINGS);
    return last.length === TO_MOTION_READINGS && last.every((fps) => fps >= MOVING_FPS) ? "motion" : "detail";
  }
  const last = recent.slice(-TO_DETAIL_READINGS);
  return last.length === TO_DETAIL_READINGS && last.every((fps) => fps <= STILL_FPS) ? "detail" : "motion";
}
/**
 * The most frames a second a share sends each viewer. Moving, as smooth as
 * a few viewers can take, less as more watch: each viewer's device puts
 * every frame onto the wall (a 720p frame is 3.7 MB to the GPU), and the
 * presenter's upload is split between them (SCREEN_UPLOAD_BUDGET). Still,
 * 15 is plenty: it only sends a frame when something changes.
 */
export function screenFramerate(mode: ScreenMode, viewers: number): number {
  if (mode === "detail") return 15;
  return viewers <= 3 ? 20 : viewers <= 8 ? 15 : 10;
}
const CAMERA_UPLOAD_BUDGET = 1_500_000;
const CAMERA_MIN_BITRATE = 60_000;

/**
 * What gives way first when the uplink is full: voice is kept, the screen
 * share next, a webcam thumbnail last. The browser shares a connection's
 * bandwidth out by this (and marks the packets so a router can too).
 * Nothing here lowers the voice: it only makes it the last thing squeezed.
 */
type Priority = "very-low" | "low" | "medium" | "high";
function prioritise(encoding: RTCRtpEncodingParameters, priority: Priority) {
  const e = encoding as RTCRtpEncodingParameters & { priority?: Priority; networkPriority?: Priority };
  e.priority = priority;
  e.networkPriority = priority;
}

/** Sets a sender's caps and priority; where a browser refuses the priority,
 *  the caps alone, so they're never lost to it. */
function setSendParameters(sender: RTCRtpSender, parameters: RTCRtpSendParameters, maxBitrate: number | undefined) {
  sender.setParameters(parameters).catch(() => {
    try {
      const again = sender.getParameters();
      if (maxBitrate === undefined) return;
      if (!again.encodings || again.encodings.length === 0) again.encodings = [{}];
      again.encodings[0].maxBitrate = maxBitrate;
      sender.setParameters(again).catch(() => {
        // A closing connection, or mid-negotiation: not fatal.
      });
    } catch {
      // Gone: nothing to cap.
    }
  });
}
/** A sender's ceiling on one of `peers` connections (see the budgets above). */
export function shareOf(cap: number, budget: number, floor: number, peers: number): number {
  return Math.min(cap, Math.max(floor, Math.floor(budget / Math.max(1, peers))));
}

/**
 * ICE servers, in order of preference.
 *
 * STUN alone only discovers your public address; it cannot get packets
 * through a symmetric NAT or CGNAT, which is what most mobile networks
 * and plenty of campus/corporate ones use. That is the whole explanation
 * for the long-standing "video works when we're on the same Wi-Fi and
 * fails when we're not" report: both peers behind permissive NATs
 * connect directly, and one restrictive NAT on either side kills it.
 * A TURN server relays the media in exactly that case.
 *
 * Three sources, tried in order:
 *  1. /api/turn-credentials — short-lived credentials minted by this
 *     deployment's own Worker (worker/index.ts). Preferred, because the
 *     Cloudflare API token stays server-side and the credential expires.
 *  2. VITE_SEIZA_TURN_* — a static TURN server baked in at build time.
 *     Kept for deployments already using it, but note it is compiled
 *     into the client bundle, so the credential is public.
 *  3. STUN only — the default, and fine for most pairs.
 */
const STUN_ONLY: RTCIceServer[] = [{ urls: "stun:stun.cloudflare.com:3478" }];

function buildStaticIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [...STUN_ONLY];
  const turnUrls = import.meta.env.VITE_SEIZA_TURN_URLS as string | undefined;
  if (turnUrls) {
    servers.push({
      urls: turnUrls.split(",").map((u) => u.trim()),
      username: import.meta.env.VITE_SEIZA_TURN_USERNAME as string | undefined,
      credential: import.meta.env.VITE_SEIZA_TURN_CREDENTIAL as string | undefined,
    });
  }
  return servers;
}

/** Shape of the Worker's /api/turn-credentials response. */
interface IceServerResponse {
  iceServers?: RTCIceServer | RTCIceServer[];
  /** Seconds the credential lasts. */
  ttl?: number;
}

/** A credential's life when the server doesn't say. */
const DEFAULT_TURN_TTL_SECONDS = 7200;

/**
 * TURN credentials from this deployment's Worker: the list and how long
 * it lasts; "none" when the deployment has no TURN key (404), so it isn't
 * asked again; null when it failed this time (try again).
 */
async function fetchIceServers(signal: AbortSignal): Promise<{ servers: RTCIceServer[]; ttl: number } | "none" | null> {
  try {
    const response = await fetch("/api/turn-credentials", { signal, cache: "no-store" });
    // 404 is the documented "this deployment has no TURN key" answer,
    // not a failure worth logging.
    if (response.status === 404) return "none";
    if (!response.ok) return null;
    const body = (await response.json()) as IceServerResponse;
    // Cloudflare's current endpoint answers with an array, its older one
    // with a single object. Accept either.
    const list = Array.isArray(body.iceServers) ? body.iceServers : body.iceServers ? [body.iceServers] : [];
    if (list.length === 0) return null;
    // Keep STUN in the list: TURN relaying costs bandwidth, so a direct
    // path should still win when one exists. TURN is the fallback ICE
    // turns to by itself when no direct path works (UDP 3478 and 443,
    // TCP 80, TLS 443 and 5349, for networks that block the others).
    const ttl = typeof body.ttl === "number" && body.ttl > 0 ? body.ttl : DEFAULT_TURN_TTL_SECONDS;
    return { servers: [...STUN_ONLY, ...list], ttl };
  } catch {
    return null;
  }
}

interface RemoteAudio {
  element: HTMLAudioElement;
  gain: GainNode;
  analyser: AnalyserNode;
  /** Walls between: a low-pass (wide open in the same room, where it's
   *  inaudible) and their own volume, after the level meter, so lip sync
   *  reads the voice as it is. */
  muffle: BiquadFilterNode;
  walls: GainNode;
}

interface Peer {
  connection: RTCPeerConnection;
  /** Perfect-negotiation role: the polite peer yields when offers collide. */
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  /** True once this connection has already been given one ICE restart
   *  after failing, so a permanently unreachable peer is torn down
   *  instead of retried forever. */
  restartedIce: boolean;
  /** True once getStats() has shown this connection going through a TURN
   *  relay, which is the case the deployer pays for — see the relayed
   *  bitrate ceilings above. */
  relayed: boolean;
  streams: Map<string, MediaStream>;
  audio: Map<string, RemoteAudio>;
  /** Candidates that arrived before the remote description did. Adding one
   *  early throws, and a dropped candidate can be the one route that would
   *  have connected — which shows up as a stream that never paints. */
  pendingCandidates: RTCIceCandidateInit[];
  /** The sender carrying our microphone. Muting swaps its track for null
   *  (nothing is sent) rather than sending silence. */
  micSender: RTCRtpSender | null;
  createdAt: number;
  /** This connection's own id, sent with every signal from it, so the
   *  other side can tell it from an earlier connection between the two of
   *  us (see handleSignal). */
  session: string;
  /** The other side's connection id, once it has sent one. */
  remoteSession: string | null;
  /** Signals from them, handled one at a time, in order. */
  queue: Promise<void>;
  /** When we last sent an offer (an answer should follow). */
  offerAt: number;
  /** When the connection last went "disconnected", or 0. */
  disconnectedAt: number;
}

/** A fresh connection id. */
const newSession = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

/**
 * How long a connection may sit stuck before it's dropped and made again:
 * an offer with no answer, a connection that never connects, or one
 * that's lost the other side. And how long to wait before trying again
 * (doubling each time, up to the most).
 */
const OFFER_TIMEOUT_MS = 10_000;
const CONNECT_TIMEOUT_MS = 20_000;
/** A connection gone quiet: first re-routed (an ICE restart, the same
 *  connection), and only rebuilt if that doesn't bring it back. On a
 *  congested uplink, rebuilding every quiet connection after 8 s made a
 *  storm of renegotiations that kept it congested. */
const DISCONNECTED_RESTART_MS = 6_000;
const DISCONNECTED_TIMEOUT_MS = 20_000;
const RETRY_MS = 1_500;
const RETRY_MAX_MS = 30_000;

export interface RealtimeMediaState {
  micEnabled: boolean;
  connecting: boolean;
  muted: boolean;
  devices: MediaDeviceInfo[];
  selectedDeviceId: string | null;
  speakingLevels: Record<string, number>;
  /** This client's own mic RMS, for driving your own avatar's lip sync. */
  localSpeakingLevel: number;
  localSpeaking: boolean;
  /** The mic's level right now, 0 to about 0.5 (RMS; silent while muted
   *  or off), read straight from it: for a meter that moves every frame
   *  without re-rendering anything. */
  readMicLevel: () => number;
  /** Talking with the mic muted, just now: for a "you're muted" nudge. */
  talkingWhileMuted: boolean;
  cameraOn: boolean;
  screenOn: boolean;
  /** Last thing that went wrong, for the UI to show. */
  error: string | null;
  /** Sharing a screen without sound: the browser or what was picked didn't include any. */
  screenNoAudio: boolean;
  /** Whose shared screen is zoomed in on here: its sound at full for this viewer. */
  setZoomedScreenPeer: (peerId: string | null) => void;
  /** Someone can be heard, but the browser is still holding audio back
   *  until a tap or a key (see audioContext.ts). The UI offers a button. */
  audioBlocked: boolean;
  /** Starts audio; call from a click or key handler. */
  unlockAudio: () => void;
  /** Which local stream is which, to publish over the room protocol. */
  localMedia: PlayerMedia;
  localCameraStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  enableMic: () => Promise<void>;
  disableMic: () => void;
  toggleMute: () => void;
  /** On the megaphone: everyone in the room hears you (a host's). */
  megaphone: boolean;
  setMegaphone: (on: boolean) => void;
  /** See forceMute's implementation comment above for what this does and
   *  why it exists alongside toggleMute. */
  forceMute: (muted: boolean) => void;
  selectDevice: (deviceId: string) => Promise<void>;
  /** Resolves true once capture actually started. */
  startCamera: () => Promise<boolean>;
  stopCamera: () => void;
  /** Resolves false if the picker was dismissed or capture failed. */
  startScreen: () => Promise<boolean>;
  stopScreen: () => void;
  /** A remote stream by peer and stream id, or null if it isn't here yet. */
  getStream: (peerId: string, streamId: string | null | undefined) => MediaStream | null;
  /** Changes whenever remote streams appear or disappear. */
  streamsVersion: number;
  handleSignal: (from: string, data: unknown) => void;
  /** Call periodically (the existing position-sync loop does) to update
   *  per-peer volume from distance and refresh speaking levels. */
  updateSpatial: (localPosition: [number, number, number]) => void;
}

interface UseRealtimeMediaArgs {
  selfId: string | null;
  players: Record<string, PlayerState>;
  sendSignal: (to: string, data: unknown) => void;
  /** Who is presenting on a world screen (a shared screen or a camera).
   *  A presenter connects to everyone, past the voice budget, and everyone
   *  connects to a presenter first: otherwise, in a big class, the people
   *  furthest away would see an empty screen. */
  presenters?: ReadonlySet<string>;
  /** Where each presenter's screen is: a shared tab's sound plays from
   *  there, across the room, rather than from the presenter's avatar. */
  screenSpots?: ReadonlyMap<string, [number, number, number]>;
}

const NO_SPOTS: ReadonlyMap<string, [number, number, number]> = new Map();

const NO_PRESENTERS: ReadonlySet<string> = new Set();

/** Which outgoing stream each slot was opened for (see outgoing in the hook). */
const slotOwner = new WeakMap<RTCRtpTransceiver, string>();

export function useRealtimeMedia({ selfId, players, sendSignal, presenters = NO_PRESENTERS, screenSpots = NO_SPOTS }: UseRealtimeMediaArgs): RealtimeMediaState {
  // Read synchronously by createPeer, so it has to be a ref rather than
  // state: a peer connection is built the instant someone joins, which
  // can easily be before the credential fetch resolves. It starts as
  // STUN-only (always usable) and is upgraded in place when the answer
  // arrives; peers created before that keep working, and the ICE restart
  // in onconnectionstatechange picks the new list up if one of them
  // actually fails.
  const iceServersRef = useRef<RTCIceServer[]>(buildStaticIceServers());

  // Fetched on load, again (backing off) if that fails, and fresh before
  // each runs out: Cloudflare disconnects a relayed connection soon after
  // its credential expires, so a long meeting on a relay would drop at
  // the two-hour mark. Fresh credentials go to every live connection too
  // (setConfiguration, as Cloudflare's docs say), for its next ICE
  // restart or relay refresh.
  useEffect(() => {
    const controller = new AbortController();
    let timer = 0;
    let failures = 0;
    const load = async () => {
      const got = await fetchIceServers(controller.signal);
      if (controller.signal.aborted || got === "none") return;
      if (!got) {
        failures += 1;
        timer = window.setTimeout(() => void load(), Math.min(120_000, 5_000 * 2 ** (failures - 1)));
        return;
      }
      failures = 0;
      iceServersRef.current = got.servers;
      for (const peer of peersRef.current.values()) {
        try {
          peer.connection.setConfiguration({ ...peer.connection.getConfiguration(), iceServers: got.servers });
        } catch {
          // A closing connection; the next one is made with the new list.
        }
      }
      timer = window.setTimeout(() => void load(), Math.max(60_000, got.ttl * 1000 * 0.75));
    };
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);

  const [micEnabled, setMicEnabled] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [talkingWhileMuted, setTalkingWhileMuted] = useState(false);
  const lastMutedNudgeRef = useRef(-Infinity);
  const [megaphone, setMegaphoneState] = useState(false);
  const megaphoneRef = useRef(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  /** Bumped whenever the mic's track is swapped, for what listens to it. */
  const [micTrackVersion, setMicTrackVersion] = useState(0);
  /** A mic swap underway, so two (a device change fires several events)
   *  don't run at once and leave the second's track unsent. */
  const swapRef = useRef<Promise<void>>(Promise.resolve());
  /** Asked for by the microphone list (an id), or the system's default (""). */
  const chosenDeviceRef = useRef("");
  const [speakingLevels, setSpeakingLevels] = useState<Record<string, number>>({});
  const [localSpeakingLevel, setLocalSpeakingLevel] = useState(0);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Sharing a screen, but the browser gave it no sound (see SCREEN_CONSTRAINTS). */
  const [screenNoAudio, setScreenNoAudio] = useState(false);
  /** Whose shared screen this viewer has zoomed in on (on a flat screen or in
   *  a headset): its sound plays at full for them, wherever they stand. */
  const zoomedScreenPeerRef = useRef<string | null>(null);
  const setZoomedScreenPeer = useCallback((peerId: string | null) => {
    zoomedScreenPeerRef.current = peerId;
  }, []);
  const [localMedia, setLocalMedia] = useState<PlayerMedia>({});
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [streamsVersion, setStreamsVersion] = useState(0);

  const micStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  /** What the share is showing (ScreenMode), as last read. */
  const screenModeRef = useRef<ScreenMode>("detail");
  const audioContextRef = useRef<AudioContext | null>(null);
  const localAnalyserRef = useRef<AnalyserNode | null>(null);
  /** What feeds it, let go when the mic changes or goes. */
  const localSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const peersRef = useRef<Map<string, Peer>>(new Map());
  const selfIdRef = useRef(selfId);
  selfIdRef.current = selfId;
  const sendSignalRef = useRef(sendSignal);
  sendSignalRef.current = sendSignal;
  const playersRef = useRef(players);
  playersRef.current = players;
  const screenSpotsRef = useRef(screenSpots);
  screenSpotsRef.current = screenSpots;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  /** Where we are, as of the last updateSpatial call (for peer ranking). */
  const localPositionRef = useRef<[number, number, number] | null>(null);
  /** Peers that answered "busy", and until when to leave them be. */
  const busyUntilRef = useRef(new Map<string, number>());
  /** When the room has more peers than the budget, the ones we'd accept
   *  a connection from; null while everyone fits. */
  const acceptableRef = useRef<Set<string> | null>(null);
  /** How many connections the send caps were last worked out for. */
  const capsForRef = useRef(0);
  /** Connections to someone that have had to be dropped and made again,
   *  in a row, for the back-off. */
  const failuresRef = useRef(new Map<string, number>());
  /** Bumped to have the roster effect plan connections again (after one
   *  is dropped by the other side, or a retry's wait is over). */
  const [replanTick, setReplanTick] = useState(0);
  const replan = useCallback(() => setReplanTick((n) => n + 1), []);

  const bumpStreams = useCallback(() => setStreamsVersion((version) => version + 1), []);

  // The shared voice context (audioContext.ts), which the Join button has
  // usually unlocked already.
  const ensureAudioContext = useCallback(() => {
    audioContextRef.current = voiceAudioContext();
    return audioContextRef.current;
  }, []);

  // Lets people who never turn their own mic on hear everyone else. The
  // Join button unlocks audio; if the browser suspends it later (a call,
  // an app switch, iOS being iOS), any tap, click, or key starts it again.
  // pointerdown alone isn't enough: a touch's pointerdown doesn't count as
  // a gesture in Chrome, its touchend and click do.
  const [audioOn, setAudioOn] = useState(audioRunning);
  useEffect(() => {
    const unlock = () => {
      if (!audioRunning()) unlockAudio();
    };
    const events = ["pointerdown", "pointerup", "click", "keydown", "touchend"] as const;
    for (const name of events) window.addEventListener(name, unlock, { capture: true, passive: true });
    const stop = onAudioStateChange(() => setAudioOn(audioRunning()));
    setAudioOn(audioRunning());
    return () => {
      for (const name of events) window.removeEventListener(name, unlock, { capture: true });
      stop();
    };
  }, []);

  /**
   * A phone pauses the mic and camera when the page goes to the background
   * (minimized, another app, battery saver): their tracks go silent or end,
   * and nothing told us, so this end still showed them live while nobody
   * heard or saw anything. Now a paused mic is published as muted and a
   * paused camera as off, and both come back on their own when the page
   * does (resumeAfterBackground, below).
   */
  const pausedRef = useRef({ mic: false, camera: false });
  /** The camera was on when the phone stopped it: start it again on return. */
  const resumeCameraRef = useRef(false);

  /**
   * What each kind of local media goes out as: one stream id each, for the
   * hook's whole life, whatever is captured underneath.
   *
   * A stopped share leaves its slot (a transceiver) behind, and the next
   * share reuses it rather than adding another, so the session's
   * description doesn't grow with every share. But Chrome keeps the
   * stream id a slot was first opened with, whatever setStreams says:
   * the second share arrived filed under the first one's id, and nobody
   * found it. So the id is never meant to change: a slot is reused only
   * by the kind it was opened for, and the id published is that kind's.
   */
  const outgoingRef = useRef<Record<"mic" | "camera" | "screen", MediaStream> | null>(null);
  const outgoing = useCallback(() => (outgoingRef.current ??= { mic: new MediaStream(), camera: new MediaStream(), screen: new MediaStream() }), []);
  /** The stream a captured one goes out as (see outgoing above). */
  const outFor = useCallback(
    (stream: MediaStream) =>
      stream === micStreamRef.current ? outgoing().mic : stream === cameraStreamRef.current ? outgoing().camera : stream === screenStreamRef.current ? outgoing().screen : stream,
    [outgoing]
  );

  const publishLocalMedia = useCallback(() => {
    const paused = pausedRef.current;
    setLocalMedia({
      mic: micStreamRef.current ? outgoing().mic.id : null,
      camera: paused.camera || !cameraStreamRef.current ? null : outgoing().camera.id,
      screen: screenStreamRef.current ? outgoing().screen.id : null,
      ...(micStreamRef.current && (mutedRef.current || paused.mic) ? { micMuted: true } : {}),
      ...(micStreamRef.current && megaphoneRef.current ? { megaphone: true } : {}),
    });
  }, []);

  /** On the megaphone, or off it (the room lets only hosts). */
  const setMegaphone = useCallback(
    (on: boolean) => {
      megaphoneRef.current = on;
      setMegaphoneState(on);
      publishLocalMedia();
    },
    [publishLocalMedia]
  );

  /** Follows a local track the phone may pause or end. */
  const watchTrack = useCallback(
    (track: MediaStreamTrack, kind: "mic" | "camera") => {
      const mark = (paused: boolean) => {
        if (pausedRef.current[kind] === paused) return;
        pausedRef.current = { ...pausedRef.current, [kind]: paused };
        publishLocalMedia();
      };
      track.addEventListener("mute", () => mark(true));
      track.addEventListener("unmute", () => mark(false));
      track.addEventListener("ended", () => {
        mark(true);
        // Ended by something else (unplugged, a Bluetooth headset gone, the
        // system switching): the mic's taken again (stopping it ourselves,
        // to swap it, fires nothing).
        if (kind === "mic" && micStreamRef.current?.getAudioTracks().includes(track)) recoverMicRef.current();
      });
    },
    [publishLocalMedia]
  );
  /** Takes the mic again after its device went (see the devicechange
   *  effect, which fills this in). */
  const recoverMicRef = useRef<() => void>(() => {});

  /**
   * Adds our tracks to a connection, holding the mic back while muted.
   *
   * A track goes into a slot (transceiver) this side has stopped sending on
   * where it can, rather than a new one: every new slot adds to the offer,
   * which grew with each share stopped and started until it was too big to
   * relay, and the second or third share silently never arrived. Where the
   * browser can't relabel a reused slot's stream (setStreams), a new slot.
   */
  const addLocalTracks = useCallback((peer: Peer, stream: MediaStream) => {
    const out = outFor(stream);
    for (const track of stream.getTracks()) {
      const transceivers = peer.connection.getTransceivers();
      const free = transceivers.find(
        (t) =>
          slotOwner.get(t) === out.id &&
          t.currentDirection !== "stopped" &&
          (t.direction === "recvonly" || t.direction === "inactive") &&
          t.sender.track === null &&
          t.sender !== peer.micSender &&
          t.receiver.track?.kind === track.kind
      );
      let sender: RTCRtpSender;
      if (free) {
        free.direction = free.direction === "recvonly" ? "sendrecv" : "sendonly";
        void free.sender.replaceTrack(track).catch(() => {});
        sender = free.sender;
      } else {
        sender = peer.connection.addTrack(track, out);
        const opened = peer.connection.getTransceivers().find((t) => t.sender === sender);
        if (opened) slotOwner.set(opened, out.id);
      }
      if (stream === micStreamRef.current && track.kind === "audio") {
        peer.micSender = sender;
        if (mutedRef.current) void sender.replaceTrack(null);
      }
    }
  }, [outFor]);

  /** Starts or stops actually sending the mic on every connection. */
  const syncMicSending = useCallback((isMuted: boolean) => {
    const track = micStreamRef.current?.getAudioTracks()[0] ?? null;
    for (const peer of peersRef.current.values()) {
      peer.micSender?.replaceTrack(isMuted ? null : track).catch(() => {
        // A closing connection refuses; nothing to fix.
      });
    }
  }, []);

  const localStreams = useCallback(
    () => [micStreamRef.current, cameraStreamRef.current, screenStreamRef.current].filter((s): s is MediaStream => !!s),
    []
  );

  /** Bitrate caps, applied once a sender exists for each video track. */
  const applySendCaps = useCallback((peer: Peer) => {
    const relayed = peer.relayed;
    if (peer.micSender) {
      const parameters = peer.micSender.getParameters();
      if (!parameters.encodings || parameters.encodings.length === 0) parameters.encodings = [{}];
      parameters.encodings[0].maxBitrate = VOICE_MAX_BITRATE;
      prioritise(parameters.encodings[0], "high");
      setSendParameters(peer.micSender, parameters, VOICE_MAX_BITRATE);
    }
    for (const sender of peer.connection.getSenders()) {
      // A shared tab's sound: between the voice and the picture.
      if (sender.track?.kind === "audio" && sender !== peer.micSender) {
        const parameters = sender.getParameters();
        if (!parameters.encodings || parameters.encodings.length === 0) parameters.encodings = [{}];
        prioritise(parameters.encodings[0], "medium");
        setSendParameters(sender, parameters, undefined);
        continue;
      }
      if (!sender.track || sender.track.kind !== "video") continue;
      const isScreen = screenStreamRef.current?.getTracks().includes(sender.track) ?? false;
      const parameters = sender.getParameters();
      if (!parameters.encodings || parameters.encodings.length === 0) parameters.encodings = [{}];
      const peers = peersRef.current.size;
      parameters.encodings[0].maxBitrate = isScreen
        ? shareOf(relayed ? RELAYED_SCREEN_MAX_BITRATE : SCREEN_MAX_BITRATE, SCREEN_UPLOAD_BUDGET, SCREEN_MIN_BITRATE, peers)
        : shareOf(relayed ? RELAYED_CAMERA_MAX_BITRATE : CAMERA_MAX_BITRATE, CAMERA_UPLOAD_BUDGET, CAMERA_MIN_BITRATE, peers);
      if (isScreen) parameters.encodings[0].maxFramerate = screenFramerate(screenModeRef.current, peers);
      prioritise(parameters.encodings[0], isScreen ? "low" : "very-low");
      setSendParameters(sender, parameters, parameters.encodings[0].maxBitrate);
    }
  }, []);

  /**
   * Asks the connection whether it ended up going through a TURN relay,
   * and re-applies the send caps if so.
   *
   * There is no event for this and no way to know in advance: ICE picks
   * the candidate pair itself, and only the selected pair says whether
   * the local side is a relay candidate. So it is read once from
   * getStats() on connect. A failure to read it leaves the direct caps
   * in place, which is the right way to be wrong — it degrades the bill,
   * never the call.
   */
  const checkRelayed = useCallback(
    async (peer: Peer) => {
      try {
        const stats = await peer.connection.getStats();
        let selectedPairId: string | undefined;
        stats.forEach((report) => {
          if (report.type === "transport" && report.selectedCandidatePairId) {
            selectedPairId = report.selectedCandidatePairId as string;
          }
          // Firefox reports no transport.selectedCandidatePairId; it
          // flags the pair itself instead.
          if (report.type === "candidate-pair" && report.selected) selectedPairId = report.id;
        });
        if (!selectedPairId) return;
        const pair = stats.get(selectedPairId) as { localCandidateId?: string } | undefined;
        if (!pair?.localCandidateId) return;
        const local = stats.get(pair.localCandidateId) as { candidateType?: string } | undefined;
        const relayed = local?.candidateType === "relay";
        if (relayed === peer.relayed) return;
        peer.relayed = relayed;
        applySendCaps(peer);
      } catch {
        // Stats are best-effort; keeping the direct caps is the safe miss.
      }
    },
    [applySendCaps]
  );

  const detachAudio = useCallback((peer: Peer, streamId: string) => {
    const audio = peer.audio.get(streamId);
    if (!audio) return;
    audio.element.pause();
    audio.element.srcObject = null;
    try {
      audio.gain.disconnect();
      audio.analyser.disconnect();
      audio.muffle.disconnect();
      audio.walls.disconnect();
    } catch {
      // Already torn down.
    }
    peer.audio.delete(streamId);
  }, []);

  const attachAudio = useCallback(
    (peer: Peer, stream: MediaStream) => {
      if (peer.audio.has(stream.id)) return;
      const context = ensureAudioContext();
      // Allowed once the page has had a user gesture (joining counts in most
      // browsers); otherwise the gesture listener above resumes it.
      if (context.state !== "running") void context.resume().catch(() => {});
      const gain = context.createGain();
      gain.gain.value = 0;
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      // Butterworth (no bump at the corner), open to 20 kHz until a wall's between.
      const muffle = context.createBiquadFilter();
      muffle.type = "lowpass";
      muffle.Q.value = Math.SQRT1_2;
      muffle.frequency.value = 20000;
      const walls = context.createGain();
      context.createMediaStreamSource(stream).connect(gain).connect(analyser).connect(muffle).connect(walls).connect(voiceOutput(context));
      // The element is what keeps the stream flowing in Chrome, but it must
      // stay muted or the audio plays twice: once flat through the element
      // and once spatialised through the graph above.
      const element = new Audio();
      element.srcObject = stream;
      element.muted = true;
      element.autoplay = true;
      void element.play().catch(() => {});
      peer.audio.set(stream.id, { element, gain, analyser, muffle, walls });
    },
    [ensureAudioContext]
  );

  /**
   * Closes our connection with someone. Unless it was their side that
   * ended it, they're told ("bye", to their connection), so both ends let
   * go together: before, one side could close while the other kept a dead
   * connection, and the next share's offer went into it and was lost.
   */
  const closePeer = useCallback(
    (peerId: string, tell = true) => {
      const peer = peersRef.current.get(peerId);
      if (!peer) return;
      if (tell) sendSignalRef.current(peerId, { kind: "bye", session: peer.session, ...(peer.remoteSession ? { to: peer.remoteSession } : {}) });
      for (const streamId of Array.from(peer.audio.keys())) detachAudio(peer, streamId);
      peer.connection.close();
      peersRef.current.delete(peerId);
      setSpeakingLevels((previous) => {
        if (!(peerId in previous)) return previous;
        const next = { ...previous };
        delete next[peerId];
        return next;
      });
      bumpStreams();
    },
    [detachAudio, bumpStreams]
  );

  /** A connection that's stuck or failed: dropped, and made again after a
   *  wait that doubles each time in a row it happens. */
  const resetPeer = useCallback(
    (peerId: string) => {
      const failures = (failuresRef.current.get(peerId) ?? 0) + 1;
      failuresRef.current.set(peerId, failures);
      closePeer(peerId);
      const wait = Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** (failures - 1));
      busyUntilRef.current.set(peerId, Date.now() + wait);
      window.setTimeout(replan, wait + 50);
    },
    [closePeer, replan]
  );

  /** A signal to someone on this connection, marked with whose it is. */
  const signalPeer = useCallback((peerId: string, peer: Peer, data: Record<string, unknown>) => {
    sendSignalRef.current(peerId, { ...data, session: peer.session, ...(peer.remoteSession ? { to: peer.remoteSession } : {}) });
  }, []);

  const createPeer = useCallback(
    (peerId: string) => {
      if (peersRef.current.has(peerId)) return peersRef.current.get(peerId)!;
      const connection = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const peer: Peer = {
        connection,
        // Deterministic and opposite on the two sides, which is all the
        // perfect-negotiation pattern needs to break an offer collision.
        polite: (selfIdRef.current ?? "") > peerId,
        makingOffer: false,
        ignoreOffer: false,
        restartedIce: false,
        relayed: false,
        streams: new Map(),
        audio: new Map(),
        pendingCandidates: [],
        micSender: null,
        createdAt: Date.now(),
        session: newSession(),
        remoteSession: null,
        queue: Promise.resolve(),
        offerAt: 0,
        disconnectedAt: 0,
      };
      peersRef.current.set(peerId, peer);

      connection.onicecandidate = (event) => {
        if (event.candidate) signalPeer(peerId, peer, { kind: "ice", candidate: event.candidate.toJSON() });
      };

      // Fires whenever tracks are added or removed on either side, which is
      // what makes starting a camera mid-call work.
      connection.onnegotiationneeded = async () => {
        try {
          peer.makingOffer = true;
          await setTunedLocalDescription(connection);
          if (connection.localDescription) {
            if (connection.localDescription.type === "offer") peer.offerAt = Date.now();
            signalPeer(peerId, peer, { kind: "sdp", description: connection.localDescription.toJSON() });
          }
        } catch (err) {
          console.warn("Media negotiation failed:", err);
        } finally {
          peer.makingOffer = false;
        }
      };

      connection.onconnectionstatechange = () => {
        if (peersRef.current.get(peerId) !== peer) return;
        if (connection.connectionState === "connected") {
          applySendCaps(peer);
          void checkRelayed(peer);
          peer.restartedIce = false;
          failuresRef.current.delete(peerId);
          return;
        }
        if (connection.connectionState !== "failed") return;
        // One ICE restart before giving up. By the time a connection
        // fails the TURN credentials fetched on mount have almost
        // certainly arrived, so the retry gathers candidates from a
        // better list than the original attempt had — which is exactly
        // the cross-network case. Only once: a restart loop against a
        // genuinely unreachable peer just burns battery.
        if (!peer.restartedIce) {
          peer.restartedIce = true;
          try {
            connection.setConfiguration({ iceServers: iceServersRef.current });
            connection.restartIce();
            return;
          } catch (err) {
            console.warn("ICE restart failed:", err);
          }
        }
        resetPeer(peerId);
      };

      connection.ontrack = (event) => {
        const stream = event.streams[0];
        if (!stream) return;
        peer.streams.set(stream.id, stream);
        if (event.track.kind === "audio") attachAudio(peer, stream);
        const forget = () => {
          if (stream.getTracks().some((track) => track.readyState === "live")) return;
          peer.streams.delete(stream.id);
          detachAudio(peer, stream.id);
          bumpStreams();
        };
        event.track.addEventListener("ended", forget);
        stream.addEventListener("removetrack", forget);
        // A received track arrives `muted` and only unmutes when its first
        // frame does. Anything that resolved this stream in between saw a
        // track carrying no picture yet, so nudge the consumers again —
        // the other half of the black-screen fix in VideoPanel.tsx.
        event.track.addEventListener("unmute", bumpStreams);
        bumpStreams();
      };

      for (const stream of localStreams()) addLocalTracks(peer, stream);
      return peer;
    },
    [applySendCaps, attachAudio, resetPeer, signalPeer, detachAudio, localStreams, bumpStreams, addLocalTracks]
  );

  /** Sends a newly started local stream to everyone already connected. */
  const publishStream = useCallback(
    (stream: MediaStream) => {
      for (const peer of peersRef.current.values()) addLocalTracks(peer, stream);
    },
    [addLocalTracks]
  );

  const unpublishStream = useCallback((stream: MediaStream) => {
    const tracks = new Set(stream.getTracks());
    const isMic = stream === micStreamRef.current;
    for (const peer of peersRef.current.values()) {
      for (const sender of peer.connection.getSenders()) {
        // A muted mic's sender has no track, so it's found by identity.
        if ((sender.track && tracks.has(sender.track)) || (isMic && sender === peer.micSender)) {
          if (sender === peer.micSender) peer.micSender = null;
          try {
            peer.connection.removeTrack(sender);
          } catch {
            // The connection may already be closing.
          }
        }
      }
    }
  }, []);

  const handleSignal = useCallback(
    (from: string, raw: unknown) => {
      // Another browser wrote this, so its shape is checked before use: a
      // malformed or oversized signal is dropped, not trusted.
      const data = parseSignal(raw);
      if (!data) return;
      if (data.kind === "busy") {
        // They're over budget and we didn't make their cut: leave it a
        // while rather than retrying at once.
        busyUntilRef.current.set(from, Date.now() + BUSY_BACKOFF_MS);
        closePeer(from, false);
        return;
      }
      let peer = peersRef.current.get(from);
      if (data.kind === "bye") {
        // They've closed their end. Ours goes too, if it's the one they
        // mean (an old bye for a connection since replaced is ignored),
        // and connections are planned again: if either of us still has
        // something to send, a fresh one is made at once.
        if (peer && (!data.to || data.to === peer.session)) {
          closePeer(from, false);
          replan();
        }
        return;
      }
      const offer = data.kind === "sdp" && data.description.type === "offer";
      if (peer && data.session) {
        // From a newer connection of theirs than the one ours is paired
        // with: they started over. An offer replaces ours with a fresh
        // connection; anything else from it is stray and dropped.
        if (peer.remoteSession && data.session !== peer.remoteSession) {
          if (!offer) return;
          closePeer(from, false);
          peer = undefined;
        } else if (data.to && data.to !== peer.session) {
          // Meant for a connection of ours that's gone (they'll have had
          // its bye, and will start over).
          return;
        }
      }
      // A signal for a connection we don't have: only an offer starts one
      // (an older client marks none, and is let through as before).
      if (!peer && data.session && !offer) return;
      // Their offer crossed our very first one (two people starting to
      // share at once). Perfect negotiation has the polite side roll its
      // offer back and answer theirs, but Chromium, rolling back a
      // connection's first offer, takes its transport with it, and the
      // answer then gathers no candidates at all: both ends sat at "new"
      // until the watchdog gave up, and its retry could cross the same way.
      // So the polite side takes their offer on a fresh connection instead,
      // under the same session (they already know ours by it), with
      // nothing to tell them: they never had ours.
      if (offer && peer && peer.polite && !peer.connection.remoteDescription && (peer.makingOffer || peer.connection.signalingState !== "stable")) {
        const session = peer.session;
        closePeer(from, false);
        peer = createPeer(from);
        peer.session = session;
      }
      // An offer can arrive before we know the sender has media, so accept
      // the connection and let the roster effect tidy up if it's unwanted,
      // unless the room is over budget and they aren't among the peers
      // this side would choose.
      const acceptable = acceptableRef.current;
      if (!peer && acceptable && !acceptable.has(from)) {
        sendSignalRef.current(from, { kind: "busy" });
        return;
      }
      const current = peer ?? createPeer(from);
      if (data.session && data.kind === "sdp") current.remoteSession = data.session;
      const { connection } = current;

      // One at a time, in the order they came: an answer and the
      // candidates after it, or two offers close together, must not
      // overlap (setRemoteDescription is asynchronous).
      current.queue = current.queue.then(async () => {
        if (peersRef.current.get(from) !== current) return;
        try {
          if (data.kind === "sdp") {
            const description = data.description;
            const collision = description.type === "offer" && (current.makingOffer || connection.signalingState !== "stable");
            current.ignoreOffer = !current.polite && collision;
            if (current.ignoreOffer) return;
            // An answer when we aren't waiting for one is a late answer to
            // an offer already superseded: applying it would throw.
            if (description.type === "answer" && connection.signalingState !== "have-local-offer") return;
            await connection.setRemoteDescription(description);
            // Anything that arrived early can go in now that there's a
            // remote description to attach it to.
            for (const candidate of current.pendingCandidates.splice(0)) {
              await connection.addIceCandidate(candidate).catch(() => {});
            }
            if (description.type === "offer") {
              await setTunedLocalDescription(connection);
              if (connection.localDescription) signalPeer(from, current, { kind: "sdp", description: connection.localDescription.toJSON() });
            }
            applySendCaps(current);
          } else {
            if (!connection.remoteDescription) {
              // Bounded, so a peer can't fill memory with candidates for an
              // offer it never sends.
              if (current.pendingCandidates.length < MAX_PENDING_CANDIDATES) current.pendingCandidates.push(data.candidate);
              return;
            }
            try {
              await connection.addIceCandidate(data.candidate);
            } catch (err) {
              if (!current.ignoreOffer) throw err;
            }
          }
        } catch (err) {
          console.warn("Media signalling failed:", err);
          // A connection that can't take the other side's description is
          // no use to either of us: start over, both ends.
          if (data.kind === "sdp" && peersRef.current.get(from) === current) resetPeer(from);
        }
      });
    },
    [applySendCaps, createPeer, closePeer, resetPeer, replan, signalPeer]
  );

  /** The local mic's analyser, on `stream`. The last one's source is let go:
   *  an analyser is worked by the audio thread for as long as anything
   *  feeds it, connected onward or not. */
  const listenTo = useCallback((context: AudioContext, stream: MediaStream) => {
    localSourceRef.current?.disconnect();
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    const source = context.createMediaStreamSource(stream);
    source.connect(analyser);
    localSourceRef.current = source;
    localAnalyserRef.current = analyser;
  }, []);

  // Muted, a copy of the mic is listened to (here only, never sent) for
  // talking into it anyway, the "you're muted" nudge. Only while muted, a
  // look five times a second, so it costs next to nothing; it says so after
  // about half a second of voice, then not again for a while.
  useEffect(() => {
    if (!muted || !micEnabled) return;
    const track = micStreamRef.current?.getAudioTracks()[0];
    if (!track || track.readyState !== "live") return;
    const copy = track.clone();
    copy.enabled = true;
    const context = ensureAudioContext();
    const source = context.createMediaStreamSource(new MediaStream([copy]));
    const analyser = context.createAnalyser();
    // 43 ms a look at 48 kHz: a syllable, not a single wave of it. (Only
    // the waveform is read: no FFT is ever run.)
    analyser.fftSize = 2048;
    source.connect(analyser);
    // The last eight looks (1.6 s), a bit each: speech comes in syllables
    // with gaps, so it's how many, not how many in a row.
    let heard = 0;
    let hide = 0;
    const look = window.setInterval(() => {
      heard = ((heard << 1) | (rmsLevel(analyser) > MUTED_VOICE ? 1 : 0)) & 0xff;
      let count = 0;
      for (let b = heard; b; b &= b - 1) count++;
      if (count < 4 || performance.now() - lastMutedNudgeRef.current < MUTED_NUDGE_GAP_MS) return;
      heard = 0;
      lastMutedNudgeRef.current = performance.now();
      setTalkingWhileMuted(true);
      window.clearTimeout(hide);
      hide = window.setTimeout(() => setTalkingWhileMuted(false), MUTED_NUDGE_MS);
    }, 200);
    return () => {
      window.clearInterval(look);
      window.clearTimeout(hide);
      source.disconnect();
      copy.stop();
      setTalkingWhileMuted(false);
    };
  }, [muted, micEnabled, selectedDeviceId, micTrackVersion, ensureAudioContext]);

  const readMicLevel = useCallback(() => (localAnalyserRef.current ? rmsLevel(localAnalyserRef.current) : 0), []);

  const enableMic = useCallback(async () => {
    if (micStreamRef.current) return;
    setConnecting(true);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      chosenDeviceRef.current = "";
      const context = ensureAudioContext();
      await context.resume();
      listenTo(context, stream);
      for (const track of stream.getAudioTracks()) {
        track.enabled = !mutedRef.current;
        watchTrack(track, "mic");
      }

      const deviceList = await navigator.mediaDevices.enumerateDevices();
      setDevices(deviceList.filter((device) => device.kind === "audioinput"));
      setSelectedDeviceId(stream.getAudioTracks()[0]?.getSettings().deviceId ?? null);
      publishStream(stream);
      setMicEnabled(true);
      publishLocalMedia();
    } catch (err) {
      console.error("Could not enable the microphone:", err);
      setError("Could not use the microphone. Check the browser's permission for this site.");
    } finally {
      setConnecting(false);
    }
  }, [ensureAudioContext, listenTo, publishLocalMedia, publishStream, watchTrack]);

  const disableMic = useCallback(() => {
    const stream = micStreamRef.current;
    if (stream) {
      unpublishStream(stream);
      stream.getTracks().forEach((track) => track.stop());
    }
    micStreamRef.current = null;
    localSourceRef.current?.disconnect();
    localSourceRef.current = null;
    localAnalyserRef.current = null;
    setMicEnabled(false);
    setLocalSpeaking(false);
    publishLocalMedia();
  }, [publishLocalMedia, unpublishStream]);
  const disableMicRef = useRef(disableMic);
  disableMicRef.current = disableMic;

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    micStreamRef.current?.getAudioTracks().forEach((track) => (track.enabled = !next));
    syncMicSending(next);
    publishLocalMedia();
  }, [syncMicSending, publishLocalMedia]);

  /** Sets mute to an explicit value rather than flipping it — used when
   *  an admin's adminSetMute arrives (see App.tsx): the target's own
   *  client is what actually has to act on it, since media is
   *  peer-to-peer and the server never has access to anyone's audio to
   *  mute directly. A no-op if the mic isn't on — nothing to mute yet. */
  const forceMute = useCallback((next: boolean) => {
    if (!micStreamRef.current) return;
    mutedRef.current = next;
    setMuted(next);
    micStreamRef.current.getAudioTracks().forEach((track) => (track.enabled = !next));
    syncMicSending(next);
    publishLocalMedia();
  }, [syncMicSending, publishLocalMedia]);

  /**
   * Swaps the microphone for another (`deviceId`), or the system's default
   * (""), in place: replaceTrack, so nobody's connection renegotiates and
   * everyone hears the new one at once. One at a time. Throws if the
   * browser won't give it, leaving the old one going.
   */
  const swapMic = useCallback(
    (deviceId: string): Promise<void> => {
      const run = async () => {
        if (!micStreamRef.current) return;
        // The system's default: `true`, since only Chrome names it "default".
        const stream = await navigator.mediaDevices.getUserMedia({ audio: deviceId && deviceId !== "default" ? { deviceId: { exact: deviceId } } : true });
        const track = stream.getAudioTracks()[0];
        const previous = micStreamRef.current;
        if (!track || !previous) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        track.enabled = !mutedRef.current;
        watchTrack(track, "mic");
        // The mic's own sender, not whichever audio sender comes first: a
        // shared tab's audio is an audio sender too. While muted it stays
        // empty and picks the new track up on unmute.
        if (!mutedRef.current) {
          for (const peer of peersRef.current.values()) void peer.micSender?.replaceTrack(track).catch(() => {});
        }
        micStreamRef.current = stream;
        previous.getAudioTracks().forEach((old) => old.stop());
        listenTo(ensureAudioContext(), stream);
        setSelectedDeviceId(track.getSettings().deviceId ?? (deviceId || null));
        setMicTrackVersion((n) => n + 1);
        pausedRef.current = { ...pausedRef.current, mic: track.muted };
        publishLocalMedia();
      };
      const next = swapRef.current.then(run, run);
      swapRef.current = next.catch(() => {});
      return next;
    },
    [ensureAudioContext, listenTo, publishLocalMedia, watchTrack]
  );

  /** The microphone list: that one, from now on (and after it's unplugged
   *  and plugged back in). */
  const selectDevice = useCallback(
    async (deviceId: string) => {
      chosenDeviceRef.current = deviceId;
      try {
        await swapMic(deviceId);
      } catch (err) {
        console.warn("Could not switch the microphone:", err);
        setError("Could not switch to that microphone. It may be in use by another app.");
      }
    },
    [swapMic]
  );

  // Microphones come and go (a headset plugged in or out, Bluetooth
  // connecting, the system's default changing). The list is kept current,
  // and if the one in use is gone, or the default was asked for and the
  // default is now another, the mic's taken again from the right one.
  // Before, its track just ended: the room was told it was muted, and
  // nobody heard it again until it was turned off and on.
  useEffect(() => {
    const devicesApi = navigator.mediaDevices;
    if (!devicesApi?.addEventListener) return;
    let timer = 0;
    const recover = async () => {
      const stream = micStreamRef.current;
      if (!stream) return;
      const list = (await devicesApi.enumerateDevices().catch(() => [])).filter((d) => d.kind === "audioinput");
      if (list.length) setDevices(list);
      const track = stream.getAudioTracks()[0];
      const using = track?.getSettings().deviceId ?? "";
      const chosen = chosenDeviceRef.current;
      const chosenThere = chosen !== "" && chosen !== "default" && list.some((d) => d.deviceId === chosen);
      // Following the default: is it still the device in use? Chrome lists
      // "default" with the same groupId as the device it stands for.
      const def = list.find((d) => d.deviceId === "default");
      const usingGroup = track?.getSettings().groupId;
      const defaultMoved = !chosenThere && def !== undefined && usingGroup !== undefined && def.groupId !== usingGroup && using !== "default";
      const gone = !track || track.readyState === "ended" || (using !== "" && using !== "default" && list.length > 0 && !list.some((d) => d.deviceId === using));
      if (!gone && !defaultMoved) return;
      try {
        await swapMic(chosenThere ? chosen : "");
      } catch (err) {
        console.warn("Could not take the microphone again:", err);
        disableMicRef.current();
        setError("Your microphone was disconnected. Turn it on again to keep talking.");
      }
    };
    const soon = () => {
      // A plug fires several events in a row: once, after they settle.
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void recover(), 400);
    };
    recoverMicRef.current = soon;
    devicesApi.addEventListener("devicechange", soon);
    return () => {
      window.clearTimeout(timer);
      devicesApi.removeEventListener("devicechange", soon);
    };
  }, [swapMic]);

  const stopCamera = useCallback(() => {
    const stream = cameraStreamRef.current;
    if (stream) {
      unpublishStream(stream);
      stream.getTracks().forEach((track) => track.stop());
    }
    cameraStreamRef.current = null;
    setLocalCameraStream(null);
    setCameraOn(false);
    publishLocalMedia();
  }, [publishLocalMedia, unpublishStream]);

  /**
   * The camera's picture ended while it was on. In the background (a phone
   * stopping it): off, and back on with the page. Otherwise (unplugged,
   * another app took it, the system swapped it): a camera is taken again
   * and swapped in place, as the mic is, so everyone's picture comes back
   * without anyone renegotiating; off only if none can be had.
   */
  const cameraEndedRef = useRef<(track: MediaStreamTrack) => void>(() => {});
  const adoptCameraTrack = useCallback(
    (track: MediaStreamTrack) => {
      track.contentHint = "motion";
      watchTrack(track, "camera");
      track.addEventListener("ended", () => cameraEndedRef.current(track));
    },
    [watchTrack]
  );
  const swapCamera = useCallback(async () => {
    const old = cameraStreamRef.current;
    if (!old) return;
    const stream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
    const track = stream.getVideoTracks()[0];
    if (!track || cameraStreamRef.current !== old) {
      stream.getTracks().forEach((t) => t.stop());
      if (!track) throw new Error("No camera");
      return;
    }
    adoptCameraTrack(track);
    const before = new Set(old.getVideoTracks());
    for (const peer of peersRef.current.values())
      for (const sender of peer.connection.getSenders()) if (sender.track && before.has(sender.track)) void sender.replaceTrack(track).catch(() => {});
    cameraStreamRef.current = stream;
    old.getTracks().forEach((t) => t.stop());
    setLocalCameraStream(stream);
    pausedRef.current = { ...pausedRef.current, camera: false };
    publishLocalMedia();
  }, [adoptCameraTrack, publishLocalMedia]);
  cameraEndedRef.current = (track) => {
    if (!cameraStreamRef.current?.getVideoTracks().includes(track)) return;
    if (document.hidden) {
      resumeCameraRef.current = true;
      stopCamera();
      return;
    }
    void swapCamera().catch(() => stopCamera());
  };

  const startCamera = useCallback(async (): Promise<boolean> => {
    if (cameraStreamRef.current) return true;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
      cameraStreamRef.current = stream;
      for (const track of stream.getVideoTracks()) adoptCameraTrack(track);
      pausedRef.current = { ...pausedRef.current, camera: false };
      publishStream(stream);
      setLocalCameraStream(stream);
      setCameraOn(true);
      publishLocalMedia();
      return true;
    } catch (err) {
      console.error("Could not start the camera:", err);
      setError("Could not use the camera. Check the browser's permission for this site.");
      return false;
    }
  }, [publishLocalMedia, publishStream, adoptCameraTrack]);

  // Back from the background: a moment for the phone to give the tracks
  // back by itself, then anything still stopped is started again (the mic
  // swapped in place, as choosing another microphone does; the camera
  // started afresh). If the browser won't, it's turned off and says so,
  // rather than showing a mic nobody can hear.
  const resumeRef = useRef<() => Promise<void>>(async () => {});
  resumeRef.current = async () => {
    if (document.hidden) return;
    const mic = micStreamRef.current?.getAudioTracks()[0];
    if (mic && (mic.readyState === "ended" || mic.muted)) {
      try {
        await swapMic(chosenDeviceRef.current || (mic.getSettings().deviceId ?? ""));
      } catch {
        disableMic();
        setError("Your phone stopped the microphone while Seiza was in the background. Turn it on again to keep talking.");
      }
    }
    const camera = cameraStreamRef.current?.getVideoTracks()[0];
    if (camera && camera.muted) stopCamera();
    if (resumeCameraRef.current || (camera && camera.muted)) {
      resumeCameraRef.current = false;
      await startCamera();
    }
  };
  useEffect(() => {
    let timer = 0;
    const onVisibility = () => {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => void resumeRef.current(), 500);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const stopScreen = useCallback(() => {
    const stream = screenStreamRef.current;
    if (stream) {
      unpublishStream(stream);
      stream.getTracks().forEach((track) => track.stop());
    }
    screenStreamRef.current = null;
    setLocalScreenStream(null);
    setScreenOn(false);
    setScreenNoAudio(false);
    publishLocalMedia();
  }, [publishLocalMedia, unpublishStream]);

  const startScreen = useCallback(async (): Promise<boolean> => {
    if (screenStreamRef.current) return true;
    setError(null);
    try {
      // Keep Seiza in front after the picker closes. By default Chrome
      // switches to the tab or window you chose to share, which hid the
      // world and paused its rendering, so the presenter couldn't see their
      // own share in it while everyone else could. Where the browser
      // supports Conditional Focus, ask it not to switch; elsewhere this
      // is skipped and sharing works as before.
      type FocusController = { setFocusBehavior?: (behavior: string) => void };
      const Controller = (window as unknown as { CaptureController?: new () => FocusController }).CaptureController;
      const controller = Controller ? new Controller() : undefined;
      const withController = (options: MediaStreamConstraints) => (controller ? ({ ...options, controller } as DisplayMediaStreamOptions) : options);
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia(withController(SCREEN_CONSTRAINTS));
      } catch (err) {
        // A browser that won't take the audio request at all (a TypeError
        // or a constraint it can't meet) still shares the picture.
        const name = (err as DOMException)?.name;
        if (name !== "TypeError" && name !== "OverconstrainedError" && name !== "NotSupportedError") throw err;
        stream = await navigator.mediaDevices.getDisplayMedia(withController(SCREEN_VIDEO_ONLY));
      }
      try {
        // Must be called straight after getDisplayMedia resolves; it
        // throws for a whole-screen share, where there is nothing to focus.
        controller?.setFocusBehavior?.("no-focus-change");
      } catch {
        // Fine: focus behaviour is a nicety, not a requirement.
      }
      screenStreamRef.current = stream;
      setScreenNoAudio(stream.getAudioTracks().length === 0);
      for (const track of stream.getVideoTracks()) {
        // Sharpness over frame rate to start, which a slide or a document
        // needs; motion's taken up if it turns out to be moving (below).
        track.contentHint = "detail";
        screenModeRef.current = "detail";
        // The browser's own "Stop sharing" button ends the track, and the
        // app has to notice that rather than pretend it's still sharing.
        track.addEventListener("ended", () => stopScreen());
      }
      publishStream(stream);
      setLocalScreenStream(stream);
      setScreenOn(true);
      publishLocalMedia();
      return true;
    } catch (err) {
      // Cancelling the picker lands here too, which isn't an error worth showing.
      if ((err as DOMException)?.name !== "NotAllowedError") {
        console.error("Could not start screen sharing:", err);
        setError("Could not start screen sharing.");
      }
      return false;
    }
  }, [publishLocalMedia, publishStream, stopScreen]);

  // What the share's showing, read every 2 s from how many new frames its
  // capture gives (the browser's own count, before encoding; a still screen
  // gives next to none), and the encoder told: smooth for something moving,
  // sharp for something still (ScreenMode). One stats read from one
  // connection every 2 s, and only while sharing to someone.
  useEffect(() => {
    if (!screenOn) return;
    const recent: number[] = [];
    let busy = false;
    const timer = window.setInterval(async () => {
      const track = screenStreamRef.current?.getVideoTracks()[0];
      if (!track || busy) return;
      let sender: RTCRtpSender | undefined;
      for (const peer of peersRef.current.values()) {
        sender = peer.connection.getSenders().find((x) => x.track === track);
        if (sender) break;
      }
      if (!sender) return;
      busy = true;
      try {
        let fps: number | null = null;
        (await sender.getStats()).forEach((report) => {
          if (report.type === "media-source" && report.kind === "video" && typeof report.framesPerSecond === "number") fps = report.framesPerSecond;
        });
        if (fps === null) return;
        recent.push(fps);
        if (recent.length > 4) recent.shift();
        const mode = nextScreenMode(screenModeRef.current, recent);
        if (mode === screenModeRef.current) return;
        screenModeRef.current = mode;
        track.contentHint = mode;
        for (const peer of peersRef.current.values()) applySendCaps(peer);
      } catch {
        // Stats are best-effort: it stays as it was.
      } finally {
        busy = false;
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [screenOn, applySendCaps]);

  // Connect to and disconnect from peers as the roster and everyone's media
  // change. A connection exists only when at least one side has something to
  // send, so a quiet room costs nothing.
  const localActive = micEnabled || cameraOn || screenOn;
  // While everyone fits in the budget this connects to all of them, as it
  // always has. Past it, the nearest win (see rankPeers) instead of
  // whoever happened to be first in the roster, which used to leave a
  // late arrival standing beside you unheard.
  useEffect(() => {
    if (!selfId) return;
    const plan = planPeers({
      selfId,
      players,
      localActive,
      localMegaphone: megaphoneRef.current && micEnabled,
      localPresenting: screenOn || presenters.has(selfId),
      presenters,
      here: localPositionRef.current,
      existing: peersRef.current,
      busyUntil: busyUntilRef.current,
      now: Date.now(),
    });
    acceptableRef.current = plan.acceptable;
    for (const id of plan.close) closePeer(id);
    for (const id of plan.closeBusy) {
      // Tell them, so they back off instead of reconnecting straight away.
      sendSignalRef.current(id, { kind: "busy" });
      closePeer(id);
    }
    for (const id of plan.create) createPeer(id);
    // More or fewer viewers: each one's share of the upload changes.
    if (peersRef.current.size !== capsForRef.current) {
      capsForRef.current = peersRef.current.size;
      for (const peer of peersRef.current.values()) applySendCaps(peer);
    }
  }, [players, selfId, localActive, screenOn, presenters, megaphone, createPeer, closePeer, applySendCaps, replanTick]);

  // A watchdog over every connection: one stuck (an offer never answered,
  // never connecting, or the other side lost for a while) is dropped and
  // made again, so a share always gets through in the end instead of
  // waiting on a connection that will never carry it.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      for (const [id, peer] of Array.from(peersRef.current.entries())) {
        const { connection } = peer;
        const state = connection.connectionState;
        if (state === "disconnected") peer.disconnectedAt ||= now;
        else peer.disconnectedAt = 0;
        const unanswered = connection.signalingState === "have-local-offer" && peer.offerAt > 0 && now - peer.offerAt > OFFER_TIMEOUT_MS;
        const neverConnected = (state === "new" || state === "connecting") && now - peer.createdAt > CONNECT_TIMEOUT_MS;
        const quiet = peer.disconnectedAt > 0 ? now - peer.disconnectedAt : 0;
        if (quiet > DISCONNECTED_RESTART_MS && quiet <= DISCONNECTED_TIMEOUT_MS && !peer.restartedIce) {
          peer.restartedIce = true;
          try {
            connection.setConfiguration({ iceServers: iceServersRef.current });
            connection.restartIce();
          } catch {
            // Left to the timeout below.
          }
        }
        const lost = quiet > DISCONNECTED_TIMEOUT_MS;
        if (unanswered || neverConnected || lost) resetPeer(id);
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [resetPeer]);

  // The network back (wifi again, out of a tunnel, a phone off mobile
  // data): every connection not carrying is started over now, rather than
  // after the wait its failures built up while there was no network (up
  // to RETRY_MAX_MS), so voices, cameras, and shares come back with it.
  useEffect(() => {
    const back = () => {
      failuresRef.current.clear();
      busyUntilRef.current.clear();
      for (const peer of peersRef.current.values()) {
        if (peer.connection.connectionState === "connected") continue;
        peer.restartedIce = true;
        try {
          peer.connection.setConfiguration({ iceServers: iceServersRef.current });
          peer.connection.restartIce();
        } catch {
          // Left to the watchdog.
        }
      }
      replan();
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [replan]);

  useEffect(
    () => () => {
      for (const id of Array.from(peersRef.current.keys())) closePeer(id);
      for (const stream of [micStreamRef.current, cameraStreamRef.current, screenStreamRef.current]) {
        stream?.getTracks().forEach((track) => track.stop());
      }
      closeVoiceAudioContext();
      audioContextRef.current = null;
    },
    [closePeer]
  );

  const getStream = useCallback((peerId: string, streamId: string | null | undefined) => {
    if (!streamId) return null;
    return peersRef.current.get(peerId)?.streams.get(streamId) ?? null;
  }, []);

  const updateSpatial = useCallback(
    (localPosition: [number, number, number]) => {
      localPositionRef.current = localPosition;
      if (peersRef.current.size === 0 && !localAnalyserRef.current) return;
      if (localAnalyserRef.current) {
        // Kept as a raw level as well as a boolean: the boolean drives
        // the "you are talking" chrome, the level drives your own
        // avatar's lip sync, and rounding it here rather than in the
        // consumer keeps React from re-rendering on every imperceptible
        // flicker of room tone.
        const level = rmsLevel(localAnalyserRef.current);
        setLocalSpeaking(level > 0.05);
        setLocalSpeakingLevel((previous) => (Math.abs(previous - level) > 0.01 ? level : previous));
      }

      const levels: Record<string, number> = {};
      const localZone = soundZoneAt(localPosition[0], localPosition[2], localPosition[1] + 1.5);
      for (const [peerId, peer] of peersRef.current.entries()) {
        const player = playersRef.current[peerId];
        if (player) {
          // Silent for someone this viewer has blocked (playerFilter.ts).
          // On the megaphone, heard wherever you are.
          const near = voiceVolume(player.position[0] - localPosition[0], player.position[2] - localPosition[2]);
          const volume = isPlayerBlocked(peerId) ? 0 : player.media?.megaphone ? Math.max(near, MEGAPHONE_VOLUME) : near;
          // Walls between you (layout.ts): quieter and muffled from the next
          // room, more so further. The megaphone carries through them.
          const wall = player.media?.megaphone ? throughWalls(0) : throughWalls(wallsBetween(soundZoneAt(player.position[0], player.position[2], player.position[1] + 1.5), localZone));
          // A shared tab's sound comes from the screen showing it, heard
          // across the room (a video in a lesson reaches the back row).
          const spot = player.media?.screen ? screenSpotsRef.current.get(peerId) : undefined;
          for (const [streamId, audio] of peer.audio.entries()) {
            const now = audio.gain.context.currentTime;
            let level = volume;
            let through = wall;
            if (streamId === player.media?.screen && zoomedScreenPeerRef.current === peerId && !isPlayerBlocked(peerId)) {
              // Zoomed in on it: heard as if at the screen, in full, through no walls.
              level = 1;
              through = throughWalls(0);
            } else if (spot && streamId === player.media?.screen && !isPlayerBlocked(peerId)) {
              level = Math.max(volume, screenVolume(spot[0] - localPosition[0], spot[2] - localPosition[2]));
              through = throughWalls(wallsBetween(soundZoneAt(spot[0], spot[2], spot[1] + 1.5), localZone));
            }
            audio.gain.gain.setTargetAtTime(level, now, 0.1);
            audio.walls.gain.setTargetAtTime(through.volume, now, 0.25);
            audio.muffle.frequency.setTargetAtTime(through.cutoff, now, 0.25);
          }
        }
        // Speaking means their microphone, not the audio from a shared tab.
        const micId = player?.media?.mic;
        const mic = micId ? peer.audio.get(micId) : undefined;
        const analysers = mic ? [mic] : Array.from(peer.audio.values());
        // So an unchanged room stays unchanged: a new object every tick
        // re-rendered the whole app (and every avatar in it) five times a
        // second whenever anyone was in voice. Room tone below what lip
        // sync shows (0.045) and the speaking light's 0.05 is 0, and the
        // rest in hundredths, which nothing shows the difference of. Only
        // the level that's read; the audio itself is untouched.
        const level = analysers.reduce((loudest, audio) => Math.max(loudest, rmsLevel(audio.analyser)), 0);
        levels[peerId] = level < 0.045 ? 0 : Math.round(level * 100) / 100;
      }
      setSpeakingLevels((previous) => {
        const ids = Object.keys(levels);
        if (ids.length === Object.keys(previous).length && ids.every((id) => previous[id] === levels[id])) return previous;
        return levels;
      });
    },
    []
  );

  return {
    micEnabled,
    connecting,
    muted,
    devices,
    selectedDeviceId,
    speakingLevels,
    localSpeaking,
    localSpeakingLevel,
    readMicLevel,
    talkingWhileMuted,
    cameraOn,
    screenOn,
    screenNoAudio,
    setZoomedScreenPeer,
    error,
    audioBlocked: !audioOn && Object.values(players).some((p) => p.id !== selfId && isSending(p.media)),
    unlockAudio,
    localMedia,
    localCameraStream,
    localScreenStream,
    enableMic,
    disableMic,
    toggleMute,
    forceMute,
    megaphone,
    setMegaphone,
    selectDevice,
    startCamera,
    stopCamera,
    startScreen,
    stopScreen,
    getStream,
    streamsVersion,
    handleSignal,
    updateSpatial,
  };
}

/** A mic level (RMS) that's a voice, not the room, for the muted nudge. */
const MUTED_VOICE = 0.05;
/** How long the nudge shows, and the least time between two. */
const MUTED_NUDGE_MS = 4000;
const MUTED_NUDGE_GAP_MS = 15000;

let levelData = new Uint8Array(0);
function rmsLevel(analyser: AnalyserNode): number {
  if (levelData.length !== analyser.frequencyBinCount) levelData = new Uint8Array(analyser.frequencyBinCount);
  const data = levelData;
  analyser.getByteTimeDomainData(data);
  let sumSquares = 0;
  for (let i = 0; i < data.length; i++) {
    const normalized = (data[i] - 128) / 128;
    sumSquares += normalized * normalized;
  }
  return Math.sqrt(sumSquares / data.length);
}

/** ICE candidates kept for a peer before its offer arrives. A real call
 *  gathers a handful per network interface. */
const MAX_PENDING_CANDIDATES = 64;
/** A real SDP offer or answer is a few KB, a bit more per stream in it.
 *  (Stopped streams' slots are reused, so it doesn't grow with each share;
 *  this is room to spare. The room server's own cap is above it.) */
const MAX_SDP_CHARS = 80 * 1024;

/** Which connections a signal is between: the sender's (`session`) and,
 *  once it knows it, the receiver's (`to`). Absent from older clients. */
type Sessions = { session?: string; to?: string };
type Signal = Sessions &
  (
    | { kind: "busy" }
    | { kind: "bye" }
    | { kind: "sdp"; description: RTCSessionDescriptionInit }
    | { kind: "ice"; candidate: RTCIceCandidateInit }
  );

const sessionField = (value: unknown) => (typeof value === "string" && value.length > 0 && value.length <= 64 ? value : undefined);

/** A signal from another browser, checked, or null to ignore it. */
export function parseSignal(raw: unknown): Signal | null {
  if (typeof raw !== "object" || raw === null) return null;
  const data = raw as Record<string, unknown>;
  const ids: Sessions = {};
  const session = sessionField(data.session);
  const to = sessionField(data.to);
  if (session) ids.session = session;
  if (to) ids.to = to;
  if (data.kind === "busy") return { kind: "busy", ...ids };
  if (data.kind === "bye") return { kind: "bye", ...ids };
  if (data.kind === "sdp") {
    const d = data.description as Record<string, unknown> | undefined;
    if (!d || (d.type !== "offer" && d.type !== "answer") || typeof d.sdp !== "string" || d.sdp.length > MAX_SDP_CHARS) return null;
    return { kind: "sdp", description: { type: d.type, sdp: d.sdp }, ...ids };
  }
  if (data.kind === "ice") {
    const c = data.candidate as Record<string, unknown> | undefined;
    if (!c || typeof c.candidate !== "string" || c.candidate.length > 1024) return null;
    return {
      kind: "ice",
      ...ids,
      candidate: {
        candidate: c.candidate,
        sdpMid: typeof c.sdpMid === "string" ? c.sdpMid : null,
        sdpMLineIndex: typeof c.sdpMLineIndex === "number" ? c.sdpMLineIndex : null,
        usernameFragment: typeof c.usernameFragment === "string" ? c.usernameFragment : null,
      },
    };
  }
  return null;
}
