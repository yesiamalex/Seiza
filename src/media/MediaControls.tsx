import { useEffect, useRef, useState } from "react";
import { useExclusiveMenu } from "../ui/exclusiveMenu";
import type { RealtimeMediaState } from "./useRealtimeMedia";
import type { PlayerMedia, PresentSource } from "../multiplayer/types";
import { Docked } from "../ui/StatusDock";
import { VOICE_ENABLED } from "./useRealtimeMedia";
import { BAR_LABEL_CLASS, barButtonActiveStyle, barButtonStyle, chipStyle, panelStyle, pillButtonActiveStyle, pillButtonStyle, popoverStyle } from "../ui/styles";
import { CameraIcon, MicIcon, MicOffIcon, ScreenShareIcon } from "../ui/icons";
import { L, useLang } from "../i18n/lang";

interface MediaControlsProps {
  media: RealtimeMediaState;
  /** Whether voice is switched on for this world (world.json voiceEnabled). */
  voiceEnabled: boolean;
  /** Starts a share on the nearest free screen; returns why not, if not. */
  /** Puts one of this player's streams on the nearest free screen.
   *  Returns a reason when it can't, or null on success. */
  onShareScreen: (source?: PresentSource) => string | null;
  onStopScreen: () => void;
  /** A host (editor or admin) may use the megaphone. */
  canMegaphone?: boolean;
}

/**
 * Microphone, camera and screen sharing in one control.
 *
 * The details panel (voice, camera, screens) is opened by
 * the Video button rather than sitting on screen
 * permanently, and each capture stays off until asked for, so a visitor who
 * only wants to look around never gives up a device or an upload.
 */
/** Which browser, for what it can share with a screen (sound or not). */
function shareBrowser(): "safari" | "firefox" | "mac" | "other" {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/Firefox\//.test(ua)) return "firefox";
  if (/Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg\//.test(ua)) return "safari";
  if (/Macintosh|Mac OS X/.test(ua)) return "mac";
  return "other";
}

/** How to share sound with a screen on this browser, or that it can't. */
function screenSoundAdvice(): [string, string] {
  switch (shareBrowser()) {
    case "safari":
      return ["Safari shares the picture only, never its sound. To share sound, use Chrome or Edge and share a browser tab.", "Safariは映像だけを共有し、音は共有できません。音も共有するには、ChromeかEdgeでブラウザのタブを共有してください。"];
    case "firefox":
      return ["Firefox shares the picture only, never its sound. To share sound, use Chrome or Edge and share a browser tab.", "Firefoxは映像だけを共有し、音は共有できません。音も共有するには、ChromeかEdgeでブラウザのタブを共有してください。"];
    case "mac":
      return ["On a Mac, sound comes with a browser tab: share a tab and keep \u201cAlso share tab audio\u201d on. A window, and on most Macs the whole screen, shares no sound.", "Macでは、音はブラウザのタブと一緒に共有されます。タブを選び「タブの音声も共有する」をオンのままにしてください。ウィンドウや(多くのMacでは)画面全体では音は共有されません。"];
    default:
      return ["Sound comes with a browser tab (keep \u201cShare tab audio\u201d on) or, on Windows, the whole screen (\u201cShare system audio\u201d on). A window shares no sound.", "音は、ブラウザのタブ(「タブの音声を共有」をオン)か、Windowsなら画面全体(「システム音声を共有」をオン)で共有されます。ウィンドウでは音は共有されません。"];
  }
}

export function MediaControls({ media, voiceEnabled, onShareScreen, onStopScreen, canMegaphone = false }: MediaControlsProps) {
  useLang();
  const [open, setOpen] = useState(false);
  useExclusiveMenu("media", open, () => setOpen(false));
  const [shareProblem, setShareProblem] = useState<string | null>(null);
  // A share that went out without sound: said in the status strip for a few
  // seconds (it may have started from a screen in the world, panel closed),
  // and in the panel for as long as it lasts.
  const [noSoundChip, setNoSoundChip] = useState(false);
  useEffect(() => {
    if (!(media.screenOn && media.screenNoAudio)) return setNoSoundChip(false);
    setNoSoundChip(true);
    const timer = window.setTimeout(() => setNoSoundChip(false), 12000);
    return () => window.clearTimeout(timer);
  }, [media.screenOn, media.screenNoAudio]);
  const voiceAvailable = VOICE_ENABLED && voiceEnabled;
  const megaphoneButton = useRef<HTMLButtonElement>(null);

  const peerCount = Object.keys(media.speakingLevels).length;
  const anyoneSpeaking = Object.values(media.speakingLevels).some((level) => level > 0.05);
  const onAir = media.megaphone && !!canMegaphone;

  return (
    <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 4 }}>
      {noSoundChip && (
        <Docked order={3}>
          <div role="status" title={L(...screenSoundAdvice())} style={chipStyle("#ffb347")}>
            <span aria-hidden>🔇</span>
            {L("Sharing without sound: see Share (camera button) for why", "音なしで共有中:理由は共有メニュー(カメラボタン)へ")}
          </div>
        </Docked>
      )}
      {voiceAvailable && !media.micEnabled && (
        <button
          type="button"
          className="seiza-bar-btn"
          style={barButtonStyle}
          onClick={() => void media.enableMic()}
          disabled={media.connecting}
          aria-label={media.connecting ? L("Connecting microphone", "マイクに接続中") : L("Enable voice chat", "ボイスチャットを有効にする")}
          title={media.connecting ? L("Connecting microphone…", "マイクに接続中…") : L("Enable voice chat", "ボイスチャットを有効にする")}
        >
          <MicIcon />
          <span className={BAR_LABEL_CLASS}>{media.connecting ? L("Connecting…", "接続中…") : L("Voice", "ボイス")}</span>
        </button>
      )}
      {voiceAvailable && media.micEnabled && (
        <button
          type="button"
          className="seiza-bar-btn"
          // On the megaphone, the mic's on air to the whole room: amber, as the megaphone is.
          style={media.muted ? barButtonStyle : onAir ? MEGAPHONE_ON : barButtonActiveStyle}
          onClick={media.toggleMute}
          aria-pressed={!media.muted}
          aria-label={media.muted ? L("Unmute microphone", "マイクのミュートを解除") : L("Mute microphone", "マイクをミュート")}
          title={media.muted ? L("Unmute", "ミュート解除") : L("Mute", "ミュート")}
        >
          {media.muted ? <MicOffIcon /> : <MicIcon />}
          {/* On the megaphone, its bars amber too, and they swell the megaphone's glow. */}
          {!media.muted && <MicMeter key={onAir ? "air" : "room"} read={media.readMicLevel} color={onAir ? AMBER : "#7CFF9E"} onLevel={onAir ? (v) => glow(megaphoneButton.current, v) : undefined} />}
          <span className={BAR_LABEL_CLASS}>{media.muted ? L("Unmute", "ミュート解除") : L("Mute", "ミュート")}</span>
        </button>
      )}
      {/* Talking into a muted mic: a nudge above it, which unmutes on a tap. */}
      <div role="status" aria-live="polite" style={{ position: "absolute", bottom: "calc(100% + 10px)", left: 0, zIndex: 20, pointerEvents: "none" }}>
        {voiceAvailable && media.micEnabled && media.muted && media.talkingWhileMuted && (
          <button type="button" className="seiza-muted-nudge" onClick={media.toggleMute} style={MUTED_NUDGE}>
            <MicOffIcon />
            {L("You're muted. Unmute?", "ミュート中です。解除しますか?")}
          </button>
        )}
      </div>
      {/* The megaphone, beside the mic it carries: a host's, with the mic on. */}
      {voiceAvailable && media.micEnabled && canMegaphone && (
        <button
          ref={megaphoneButton}
          type="button"
          className="seiza-bar-btn"
          style={media.megaphone ? MEGAPHONE_ON : barButtonStyle}
          onClick={() => media.setMegaphone(!media.megaphone)}
          aria-pressed={media.megaphone}
          aria-label={media.megaphone ? L("Turn the megaphone off", "メガホンをオフ") : L("Megaphone: everyone in the room hears you, wherever they are", "メガホン:部屋の全員に、どこにいても聞こえます")}
          title={media.megaphone ? L("Megaphone on: everyone hears you", "メガホン中:全員に聞こえます") : L("Megaphone: everyone in the room hears you", "メガホン:部屋の全員に聞こえます")}
        >
          {/* On air: a glow round it that swells with the voice it's
              carrying (driven by the mic's meter, beside it). */}
          <MegaphoneIcon />
          <span className={BAR_LABEL_CLASS}>{L("Megaphone", "メガホン")}</span>
        </button>
      )}
      <button
        type="button"
        aria-label={L("Camera, screen sharing and audio settings", "カメラ、画面共有、音声の設定")}
        aria-expanded={open}
        className="seiza-bar-btn"
        title={L("Camera and screen sharing", "カメラと画面共有")}
        style={media.cameraOn || media.screenOn ? barButtonActiveStyle : barButtonStyle}
        onClick={() => setOpen((value) => !value)}
      >
        {/* Your camera on: yourself, live, where its icon was. */}
        {media.cameraOn && media.localCameraStream ? <SelfThumb stream={media.localCameraStream} /> : <CameraIcon />}
        <span className={BAR_LABEL_CLASS}>{L("Video", "ビデオ")}</span>
        {media.screenOn && <LiveDot />}
      </button>
      {open && (
        <div
          className="seiza-popover"
          style={{ ...panelStyle, ...popoverStyle, display: "flex", flexDirection: "column", gap: 8, width: "min(280px, calc(100vw - 32px))" }}
        >
          <strong style={{ fontSize: 13 }}>{L("Share", "共有")}</strong>
          <button
            type="button"
            style={media.cameraOn ? pillButtonActiveStyle : pillButtonStyle}
            onClick={() => (media.cameraOn ? media.stopCamera() : void media.startCamera())}
          >
            <CameraIcon /> {media.cameraOn ? L("Turn camera off", "カメラをオフ") : L("Turn camera on", "カメラをオン")}
          </button>
          <small style={{ opacity: 0.6 }}>{L("Your camera shows on a small panel beside your avatar.", "カメラの映像はアバターの横の小さなパネルに表示されます。")}</small>
          <button
            type="button"
            style={media.screenOn ? pillButtonActiveStyle : pillButtonStyle}
            onClick={() => {
              setShareProblem(null);
              if (media.screenOn) onStopScreen();
              else setShareProblem(onShareScreen());
            }}
          >
            <ScreenShareIcon /> {media.screenOn ? L("Stop sharing", "共有を停止") : L("Share your screen", "画面を共有")}
          </button>
          <small style={{ opacity: 0.6 }}>{L("Shares onto the nearest screen. You can also click a screen in the world.", "いちばん近いスクリーンに共有します。ワールドのスクリーンをクリックしても共有できます。")}</small>
          {media.screenOn && media.screenNoAudio ? (
            <small role="status" style={{ color: "#ffb347" }}>
              {L("Sharing the picture without sound. ", "音なしで映像を共有しています。")}
              {L(...screenSoundAdvice())}
            </small>
          ) : (
            !media.screenOn && <small style={{ opacity: 0.6 }}>{L(...screenSoundAdvice())}</small>
          )}
          {/* A screen is just a surface, so it can carry a webcam as
              easily as a desktop — useful for putting a presenter's face
              up at the front of the room rather than on the small panel
              beside their avatar. */}
          <button
            type="button"
            style={pillButtonStyle}
            onClick={() => {
              setShareProblem(null);
              setShareProblem(onShareScreen("camera"));
            }}
          >
            <CameraIcon /> {L("Put my camera on a screen", "カメラ映像をスクリーンに映す")}
          </button>
          <small style={{ opacity: 0.6 }}>{L("Turns your camera on if it isn't already.", "カメラがオフならオンにします。")}</small>
          {shareProblem && <small style={{ color: "#ffb347" }}>{shareProblem}</small>}
          {media.error && <small style={{ color: "#ff8a80" }}>{media.error}</small>}

          {voiceAvailable && media.micEnabled && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: 8 }}>
              <small style={{ opacity: 0.8 }}>
                {peerCount === 0
                  ? L("No one else is connected yet.", "まだほかに誰も接続していません。")
                  : L(`${peerCount} peer${peerCount === 1 ? "" : "s"} connected.`, `${peerCount}人と接続中。`)}
                {anyoneSpeaking ? L(" Someone is talking.", "誰かが話しています。") : ""}
              </small>
              <small style={{ opacity: 0.6 }}>{L("Voices fade with distance, so walking closer makes someone easier to hear.", "声は距離で小さくなります。近づくと聞きやすくなります。")}</small>
              {media.devices.length > 1 && (
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                  {L("Microphone", "マイク")}
                  <select
                    value={media.selectedDeviceId ?? ""}
                    onChange={(event) => void media.selectDevice(event.target.value)}
                    style={{
                      background: "#1b2030",
                      color: "white",
                      colorScheme: "dark",
                      border: "1px solid rgba(255,255,255,0.2)",
                      borderRadius: 6,
                      padding: "6px 8px",
                    }}
                  >
                    {media.devices.map((device) => (
                      <option key={device.deviceId} value={device.deviceId} style={{ background: "#1b2030", color: "white" }}>
                        {device.label || L("Microphone", "マイク")}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button type="button" style={pillButtonStyle} onClick={media.disableMic}>
                {L("Leave voice", "ボイスから抜ける")}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Who's on the megaphone, so everyone knows whose voice reaches them. */
export function MegaphoneChip({ players, selfId, self }: { players: Record<string, { displayName: string; media?: PlayerMedia }>; selfId: string | null; self: boolean }) {
  useLang();
  const names = [...(self ? [L("You", "あなた")] : []), ...Object.entries(players).filter(([id, p]) => id !== selfId && p.media?.megaphone && !p.media.micMuted).map(([, p]) => p.displayName)];
  if (!names.length) return null;
  return (
    <Docked order={-1}>
      <div role="status" style={{ ...chipStyle("#f2b84b"), pointerEvents: "none" }}>
        {L(`📣 ${names.join(", ")} on the megaphone`, `📣 ${names.join("、")}がメガホンで話しています`)}
      </div>
    </Docked>
  );
}

const MegaphoneIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 10v4a1 1 0 0 0 1 1h3l7 5V4L7 9H4a1 1 0 0 0-1 1z" />
    <path d="M18 8.5a5 5 0 0 1 0 7" />
  </svg>
);

const AMBER = "#f2b84b";
const MUTED_NUDGE = {
  ...pillButtonStyle,
  pointerEvents: "auto",
  display: "inline-flex",
  alignItems: "center",
  gap: 7,
  whiteSpace: "nowrap",
  background: "rgba(16,18,24,0.92)",
  border: "1px solid rgba(255,138,128,0.7)",
  boxShadow: "0 6px 18px rgba(0,0,0,0.35)",
} as const;
const MEGAPHONE_ON = { ...barButtonActiveStyle, background: "rgba(242,184,75,0.2)", border: "1px solid rgba(242,184,75,0.6)" };

/** The megaphone button's glow, `v` 0 to 1: a ring that swells with the voice. */
function glow(button: HTMLButtonElement | null, v: number) {
  if (button) button.style.boxShadow = v > 0.02 ? `0 0 ${4 + v * 14}px ${v * 4}px rgba(242,184,75,${(0.18 + v * 0.42).toFixed(2)})` : "";
}

/** How loud a mic level reads, 0 to 1: speech is about 0.02 to 0.25 RMS,
 *  and a square root spreads the quiet end out so a soft voice still moves it. */
const loudness = (rms: number) => Math.min(1, Math.sqrt(Math.max(0, rms - 0.008) / 0.2));
/** Each bar's share of it: the middle one rises highest, like a level meter's. */
const BAR_GAIN = [0.75, 1.15, 0.9];
/** A bar's height in silence, of its full height: short bars, not dots. */
const REST = 0.36;

/**
 * Three bars that rise and fall with your voice, read straight from the mic
 * every frame (no re-render): quick to rise, slower to fall, as a meter is.
 * `onLevel` gets the same 0 to 1 level, for something else to move with it.
 */
function MicMeter({ read, color, onLevel }: { read: () => number; color: string; onLevel?: (v: number) => void }) {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const onLevelRef = useRef(onLevel);
  onLevelRef.current = onLevel;
  useEffect(() => {
    let level = 0;
    let frame = 0;
    const tick = () => {
      const target = loudness(read());
      level += (target - level) * (target > level ? 0.6 : 0.18);
      bars.current.forEach((bar, i) => {
        if (bar) bar.style.transform = `scaleY(${(REST + (1 - REST) * Math.min(1, level * BAR_GAIN[i])).toFixed(3)})`;
      });
      onLevelRef.current?.(level);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      onLevelRef.current?.(0);
    };
  }, [read]);
  return (
    <span aria-hidden style={{ display: "inline-flex", alignItems: "center", gap: 2, height: 14 }}>
      {BAR_GAIN.map((_, i) => (
        <span
          key={i}
          ref={(el) => {
            bars.current[i] = el;
          }}
          style={{ display: "block", width: 3, height: 14, borderRadius: 2, background: color, transform: `scaleY(${REST})`, transformOrigin: "50% 50%" }}
        />
      ))}
    </span>
  );
}

/** Your own camera, live, small and round, mirrored as a mirror shows you. */
function SelfThumb({ stream }: { stream: MediaStream }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.srcObject = stream;
    void el.play().catch(() => {});
    return () => {
      el.srcObject = null;
    };
  }, [stream]);
  return (
    <video
      ref={video}
      aria-hidden
      muted
      playsInline
      autoPlay
      style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover", transform: "scaleX(-1)", boxShadow: "0 0 0 1.5px #7CFF9E", flexShrink: 0, background: "#1b2030" }}
    />
  );
}

/** A screen going out: a red dot that breathes (still, for reduced motion). */
const LiveDot = () => <span aria-hidden className="seiza-live-dot" />;
