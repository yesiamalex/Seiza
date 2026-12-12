import { useEffect, useState } from "react";
import type { WorldConfig } from "../config/worldConfig";
import {
  ensureUploadedAvatarAvailable,
  forgetProfile,
  loadProfile,
  loadUploadedAvatarFile,
  saveProfile,
  type StoredAvatarChoice,
} from "../profile/profileStore";
import { AvatarPreview } from "./AvatarPreview";
import { prepareArrival } from "../loading/Arrival";
import { AvatarChooser, avatarUrlForChoice, initialAvatarChoice, type AvatarSelection } from "./AvatarChooser";
import { ACCENT_COLOR, inputStyle, primaryButtonStyle } from "./styles";
import { Credit } from "./Credit";
import { InstallButton } from "./InstallButton";
import { useMediaQuery } from "./useMediaQuery";
import { unlockAudio } from "../media/audioContext";
import { warmAvatar, warmWorld } from "../loading/warm";
import { L, useLang } from "../i18n/lang";
import { LangToggle } from "../i18n/LangToggle";
import { GraphicsToggle } from "./GraphicsToggle";
import { DeparturesButton } from "../worlds/Departures";

export interface JoinedIdentity extends AvatarSelection {
  displayName: string;
  /** Whether this visitor asked to be remembered in this browser. */
  remember: boolean;
}

interface JoinScreenProps {
  world: WorldConfig;
  onJoin: (identity: JoinedIdentity) => void;
  /** Your name, come with you from another world's train (worlds/handoff.ts). */
  initialName?: string;
}

// IndexedDB normally answers in a few milliseconds. If it's blocked or
// hangs (some privacy modes), show the form with defaults instead of a
// blank screen.
const PROFILE_LOAD_TIMEOUT_MS = 1500;

// A hand-placed star field, two depths. No images and no third-party
// fonts: this app runs entirely on infrastructure the deployer owns.
const STAR_DOTS_FAR = [
  [6, 12], [18, 4], [33, 22], [47, 8], [61, 18], [74, 6], [88, 24], [95, 14],
  [10, 38], [26, 46], [41, 34], [58, 42], [70, 52], [84, 38], [92, 58],
  [14, 66], [29, 74], [45, 62], [63, 70], [77, 80], [90, 68],
  [8, 88], [22, 92], [37, 84], [52, 94], [68, 88], [82, 96], [96, 84],
]
  .map(([x, y]) => `radial-gradient(1px 1px at ${x}% ${y}%, rgba(255,255,255,0.55), transparent 100%)`)
  .join(",");
const STAR_DOTS_NEAR = [
  [12, 20], [44, 10], [67, 30], [83, 15], [24, 55], [58, 60], [90, 45], [36, 85], [72, 78], [15, 95],
]
  .map(([x, y]) => `radial-gradient(1.6px 1.6px at ${x}% ${y}%, rgba(240,210,154,0.85), transparent 100%)`)
  .join(",");

/**
 * Pre-join gate: display name, avatar (design / preset / upload), and a
 * "remember me" choice. Returning visitors get their name and avatar back
 * from this browser's IndexedDB (src/profile/profileStore.ts), including an
 * uploaded file, which renders instantly from disk and is silently
 * re-uploaded if the deployment's copy has expired.
 */
export function JoinScreen({ world, onJoin, initialName }: JoinScreenProps) {
  // The narrowest phones: the graphics pill's short label, so the pills fit one row.
  const narrow = useMediaQuery("(max-width: 340px)");
  const lang = useLang();
  const [loaded, setLoaded] = useState(false);
  const [returning, setReturning] = useState(false);
  const [displayName, setDisplayName] = useState(() => initialName || `guest-${Math.random().toString(36).slice(2, 7)}`);
  // While you choose, the world and your avatar are already on their way.
  useEffect(() => warmWorld(world), [world]);
  const [selection, setSelection] = useState<AvatarSelection>(() => {
    const choice = initialAvatarChoice(world);
    return { choice, url: avatarUrlForChoice(choice), localUrl: null };
  });
  useEffect(() => warmAvatar(selection.url), [selection.url]);
  const [remember, setRemember] = useState(true);
  const [stagedPreview, setStagedPreview] = useState<string | null>(null);
  // Settled on one for a moment: the train's thread builds it too, so it's
  // seated from the train's first frame (Arrival.tsx's prepareArrival).
  const chosenUrl = selection.localUrl ?? selection.url;
  useEffect(() => {
    if (!chosenUrl) return;
    const timer = window.setTimeout(() => prepareArrival(chosenUrl), 500);
    return () => window.clearTimeout(timer);
  }, [chosenUrl]);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), PROFILE_LOAD_TIMEOUT_MS));
    (async () => {
      const profile = await Promise.race([loadProfile(world.id), timeout]);
      if (cancelled) return;
      if (profile) {
        let choice: StoredAvatarChoice = profile.avatar;
        let localUrl: string | null = null;
        if (choice.kind === "upload") {
          const local = await loadUploadedAvatarFile(world.id);
          if (local) localUrl = URL.createObjectURL(local.blob);
        }
        if (choice.kind === "preset" && !(world.defaultAvatars ?? []).some((p) => p.url === (choice as { url: string }).url) && choice.url !== world.defaultAvatarUrl) {
          // The deployer removed that preset since the last visit.
          choice = initialAvatarChoice(world);
        }
        if (choice.kind === "default") choice = initialAvatarChoice(world);
        if (cancelled) return;
        setDisplayName(initialName || profile.displayName || displayName);
        setSelection({ choice, url: avatarUrlForChoice(choice), localUrl });
        setReturning(true);
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
    // Runs once per world; displayName is only a fallback here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world]);

  const canSubmit = loaded && displayName.trim().length > 0 && !joining;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    // Inside the Join click or Enter, before anything awaits: the gesture
    // that lets voices play as soon as you're in (src/media/audioContext.ts).
    unlockAudio();
    setError(null);
    setJoining(true);
    try {
      let { choice, url } = selection;
      if (choice.kind === "upload") {
        const available = await ensureUploadedAvatarAvailable(world.id, choice.remoteUrl);
        if (!available) {
          throw new Error("Your saved avatar file is no longer on this deployment and no local copy was found. Upload it again or pick another avatar.");
        }
        choice = { ...choice, remoteUrl: available };
        url = available;
      }
      const name = displayName.trim();
      if (remember) await saveProfile(world.id, { displayName: name, avatar: choice });
      else await forgetProfile(world.id);
      onJoin({ displayName: name, choice, url, localUrl: selection.localUrl, remember });
    } catch (err) {
      setError(err instanceof Error ? err.message : L("Couldn't join.", "参加できませんでした。"));
      setJoining(false);
    }
  }

  return (
    <div className="seiza-join-screen" lang={lang}>
      <style>{`
        .seiza-join-screen {
          position: relative; width: 100%; height: 100vh; height: 100svh; height: 100dvh; box-sizing: border-box;
          display: grid; place-items: center; overflow-x: hidden; overflow-y: auto;
          padding: max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom));
          font-family: system-ui, sans-serif; color: white;
          background: radial-gradient(120% 100% at 50% 0%, #1b2030 0%, #0c0e16 55%, #060709 100%);
        }
        .seiza-join-form {
          position: relative; width: min(860px, 100%); box-sizing: border-box;
          display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); gap: 28px; padding: 28px 32px;
          background: rgba(16,17,24,0.72); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
          border-radius: 16px; border: 1px solid rgba(255,255,255,0.08); box-shadow: 0 24px 60px rgba(0,0,0,0.5);
        }
        .seiza-join-col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
        /* The preview fills its column, so it ends level with the form beside
           it whatever that holds (a tab's presets, an upload): never shorter
           than a comfortable look at the avatar. */
        .seiza-join-stage { flex: 1 1 auto; display: flex; min-height: clamp(240px, 40svh, 400px); }
        .seiza-join-pills { position: absolute; top: 16px; right: 16px; z-index: 2; display: flex; gap: 8px; }
        /* On a phone, or a screen too short for the corner (a phone held
           sideways), the pills get a row of their own above the form, ending
           where it ends, instead of sitting over it. */
        @media (max-width: 720px), (max-height: 560px) {
          .seiza-join-screen { place-items: start center; align-content: start; gap: 12px; }
          .seiza-join-pills { position: static; width: min(860px, 100%); justify-content: flex-end; flex-wrap: wrap; }
        }
        @media (max-width: 720px) {
          .seiza-join-form { grid-template-columns: 1fr; padding: 18px; gap: 18px; }
          /* Stacked on a phone, there's nothing beside it to match: its own height. */
          .seiza-join-stage { flex: none; height: clamp(240px, 44svh, 440px); min-height: 0; }
          .seiza-join-title { font-size: 21px !important; }
        }
        @media (max-width: 420px) { .seiza-join-form { padding: 14px; } }
        /* Narrow phones: Install by its icon alone, so the row stays one row. */
        .seiza-install-hint { width: 210px; }
        @media (max-width: 379px) { .seiza-install-label { display: none; } .seiza-install-hint { width: 180px; } }
      `}</style>

      <div aria-hidden style={{ position: "absolute", inset: 0, backgroundImage: STAR_DOTS_FAR, opacity: 0.9, pointerEvents: "none" }} />
      <div aria-hidden style={{ position: "absolute", inset: 0, backgroundImage: STAR_DOTS_NEAR, pointerEvents: "none" }} />

      <div className="seiza-join-pills">
        <InstallButton />
        <GraphicsToggle compact={narrow} />
        <LangToggle />
      </div>
      <form onSubmit={handleSubmit} className="seiza-join-form seiza-rise-in">
        <div className="seiza-join-col">
          <div>
            <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: ACCENT_COLOR, opacity: 0.85 }}>Seiza · 星座</div>
            <h1 className="seiza-join-title" style={{ margin: "2px 0 0", fontSize: 26, fontWeight: 600, letterSpacing: "-0.01em" }}>
              {L(world.displayName, world.displayNameJa ?? world.displayName)}
            </h1>
            <div style={{ width: 40, height: 2, marginTop: 10, background: `linear-gradient(90deg, ${ACCENT_COLOR}, transparent)` }} />
          </div>
          {/* Your avatar, built once here and handed to the train and the world (selfAvatar.ts, prepareArrival). */}
          <div className="seiza-join-stage">
            <AvatarPreview url={stagedPreview ?? selection.localUrl ?? selection.url} self={!stagedPreview} height="100%" />
          </div>
        </div>

        <div className="seiza-join-col">
          {returning && <small style={{ color: ACCENT_COLOR }}>{L("Welcome back. Your name and avatar were remembered on this device.", "おかえりなさい。名前とアバターはこの端末に保存されています。")}</small>}
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, opacity: 0.9 }}>
            {L("Display name", "表示名")}
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={32} required autoComplete="nickname" style={inputStyle} />
          </label>

          {loaded ? (
            <AvatarChooser
              world={world}
              value={selection.choice}
              rememberLocally={remember}
              onStagedPreview={setStagedPreview}
              onChange={(next) => {
                setSelection((previous) => {
                  if (previous.localUrl && previous.localUrl !== next.localUrl) URL.revokeObjectURL(previous.localUrl);
                  return next;
                });
                setError(null);
              }}
            />
          ) : (
            <small style={{ opacity: 0.6 }}>{L("Loading your saved profile…", "保存したプロフィールを読み込み中…")}</small>
          )}

          <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12, opacity: 0.85 }}>
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} style={{ marginTop: 2 }} />
            <span>{L("Remember my name and avatar on this device. Turn off on shared computers.", "名前とアバターをこの端末に保存する。共用のパソコンではオフにしてください。")}</span>
          </label>

          {error && <p style={{ color: "#ff8a80", margin: 0, fontSize: 12 }}>{error}</p>}

          <button type="submit" style={{ ...primaryButtonStyle, opacity: canSubmit ? 1 : 0.6 }} disabled={!canSubmit}>
            {joining ? L("Joining…", "参加中…") : L("Enter world", "ワールドに入る")}
          </button>
          {/* The line's other worlds, from this app (worlds/Departures.tsx). */}
          <DeparturesButton worldId={world.id} traveller={displayName.trim() ? { name: displayName.trim(), ...(selection.url ? { avatar: selection.url } : {}) } : null} />
          <Credit />
        </div>
      </form>
    </div>
  );
}
