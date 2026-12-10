import type { CSSProperties } from "react";

// Small hand-authored stroke icon set (not an emoji font, not a
// third-party icon package) — simple geometric line icons at a
// consistent 18x18/1.8-stroke style, inheriting `currentColor` so they
// pick up whatever color the surrounding button/text already uses.
// Deliberately minimal: only the icons this app actually needs.

interface IconProps {
  size?: number;
  style?: CSSProperties;
}

function Svg({ size = 18, style, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: "block", flexShrink: 0, ...style }}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function MicIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <path d="M12 17v4" />
      <path d="M9 21h6" />
    </Svg>
  );
}

export function CameraIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="6" width="13" height="12" rx="2.5" />
      <path d="M15 10.5 22 7v10l-7-3.5z" />
    </Svg>
  );
}

export function ScreenShareIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="4" width="19" height="12.5" rx="2" />
      <path d="M9 20h6" />
      <path d="M12 9.5v4" />
      <path d="M9.8 11.7 12 9.5l2.2 2.2" />
    </Svg>
  );
}

export function TextBoardIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="4" width="18" height="14" rx="2" />
      <path d="M7 9h10" />
      <path d="M7 13h6" />
    </Svg>
  );
}

/** A chair seen from the side: backrest, seat, two legs. */
export function ChairIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7 4v9" />
      <path d="M7 13h10" />
      <path d="M8 13v7" />
      <path d="M16 13v7" />
      <path d="M7 9h3" />
    </Svg>
  );
}

/** A table from the side: a top and two legs. */
export function TableIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 9h18" />
      <path d="M5 9v10" />
      <path d="M19 9v10" />
      <path d="M8 12h8" />
    </Svg>
  );
}

/** A ball with a seam. */
export function BallIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8" />
      <path d="M4.5 9.5c5 2 10 2 15 0" />
      <path d="M12 4c-2.5 4-2.5 12 0 16" />
    </Svg>
  );
}

/** A standing mirror: a tall frame, a glint across the glass, two feet. */
export function MirrorIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="7" y="3" width="10" height="16" rx="1.5" />
      <path d="M10 8l3-3" />
      <path d="M10 12l5-5" />
      <path d="M6 21h4" />
      <path d="M14 21h4" />
    </Svg>
  );
}

/** A bed seen from the side: headboard, mattress, a pillow, two legs. */
export function BedIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 6v13" />
      <path d="M4 14h16v5" />
      <path d="M4 18h16" />
      <path d="M6 11.5h4" />
    </Svg>
  );
}

export function MicOffIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9 9v3a3 3 0 0 0 4.6 2.5" />
      <path d="M15 5a3 3 0 0 0-6 0v3" />
      <path d="M5 10a7 7 0 0 0 9.5 6.6" />
      <path d="M19 10a7 7 0 0 1-1.2 3.9" />
      <path d="M12 17v4" />
      <path d="M9 21h6" />
      <path d="M3 3l18 18" />
    </Svg>
  );
}

export function EditIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 20l4-1 11-11-3-3L5 16l-1 4z" />
      <path d="M14 6l3 3" />
    </Svg>
  );
}

export function ChatIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 5h16v11H8l-4 4V5z" />
    </Svg>
  );
}

export function VrHeadsetIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="7" width="20" height="11" rx="4" />
      <circle cx="8" cy="12.5" r="1.6" />
      <circle cx="16" cy="12.5" r="1.6" />
      <path d="M10.5 12.5h3" />
      <path d="M6 7V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2" />
    </Svg>
  );
}

export function EyeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  );
}

export function PersonIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="6" r="3" />
      <path d="M6 21v-3a6 6 0 0 1 12 0v3" />
    </Svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 5l14 14M19 5L5 19" />
    </Svg>
  );
}

export function WaveIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 13V6a1.5 1.5 0 0 1 3 0v5" />
      <path d="M11 11V4a1.5 1.5 0 0 1 3 0v7" />
      <path d="M14 11.5V6a1.5 1.5 0 0 1 3 0v7" />
      <path d="M17 12.5V9a1.5 1.5 0 0 1 3 0v6c0 3.3-2.7 6-6 6h-1a6 6 0 0 1-5-2.7L5.5 13.8a1.4 1.4 0 0 1 2.3-1.6L8 13" />
    </Svg>
  );
}

/*
 * The posture icons (jump, crouch, seiza) are drawn solid rather than in
 * the 1.8 stroke the rest of the set uses. They sit alone on round touch
 * buttons at about 22px, where a hairline stick figure with a dotted
 * ground read as a scribble; a filled head and thick rounded limbs survive
 * that size. Each stands on a soft shadow instead of a ground line, which
 * also says "in the air" for jump without any extra marks.
 */
const POSE = { stroke: "currentColor", strokeWidth: 2.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };

/** Side on, mid-leap: front knee driving up, back leg trailing, arms
 *  swinging, with lift lines between the feet and the shadow. A front-on
 *  figure with every limb splayed read as a starfish, not a jump. */
export function JumpIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="14.6" cy="3.9" r="2.5" fill="currentColor" stroke="none" />
      <path {...POSE} d="M13.8 7.1 11.6 12.4M13.3 8.4l4.1-2.2M13.3 8.4 9.6 6.4M11.6 12.4l3.6 1.6-1 3.6M11.6 12.4 9.4 15.6l-3 .6" />
      <path {...POSE} strokeWidth={1.6} opacity={0.6} d="M8.4 19.4v1.6M11.6 19.8v1.4M14.8 19.4v1.6" />
      <ellipse cx="11.6" cy="23" rx="4.4" ry="0.8" fill="currentColor" stroke="none" opacity="0.4" />
    </Svg>
  );
}

/** Bent low over the knees, arms hanging forward: the crouch stance. */
export function CrouchIcon(props: IconProps) {
  return (
    <Svg {...props}>
      {/* Scaled up about the centre: the figure is narrow, and at its
          natural size it filled too little of a small round button. */}
      <g transform="translate(12 12) scale(1.14) translate(-12.5 -12.6)">
      <circle cx="14.4" cy="6.2" r="2.7" fill="currentColor" stroke="none" />
      {/* A low sneak, side-on: hips dropped behind the heels, back leaning
          forward over a raised knee, arm reaching ahead. Heavier strokes
          than the other figures, because it is drawn smallest (the pad's
          centre). */}
      <path {...POSE} strokeWidth={3.3} d="M12.8 9.6 7.8 15.2l7-1.2-.8 5.8M7.8 15.2l.6 4.6M12.2 10.6l5 1.6" />
      </g>
    </Svg>
  );
}

export function SignalIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 18h1v2H4z" fill="currentColor" stroke="none" />
      <path d="M9 15h1v5H9z" fill="currentColor" stroke="none" />
      <path d="M14 11h1v9h-1z" fill="currentColor" stroke="none" />
      <path d="M19 6h1v14h-1z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function SignalOffIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 18h1v2H4z" fill="currentColor" stroke="none" opacity={0.5} />
      <path d="M9 15h1v5H9z" fill="currentColor" stroke="none" opacity={0.5} />
      <path d="M14 11h1v9h-1z" fill="currentColor" stroke="none" opacity={0.5} />
      <path d="M19 6h1v14h-1z" fill="currentColor" stroke="none" opacity={0.5} />
      <path d="M3 3l18 18" />
    </Svg>
  );
}

/* ---- Added for the admin/moderation panel (see src/admin/) ------------ */

export function ShieldIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.2l7 2.6v5.4c0 4.6-3 7.9-7 9.6-4-1.7-7-5-7-9.6V5.8z" />
      <path d="M9 12l2.1 2.1L15.3 9.7" />
    </Svg>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.2 19c.9-3.1 3.3-4.8 5.8-4.8s4.9 1.7 5.8 4.8" />
      <circle cx="17" cy="8.5" r="2.4" />
      <path d="M15.2 14.4c2.1.2 4 1.7 4.7 4.6" />
    </Svg>
  );
}

export function LocationIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 21s-6.5-5.9-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.1-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </Svg>
  );
}

export function KickIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M15 3.5H8.5A1.5 1.5 0 0 0 7 5v14a1.5 1.5 0 0 0 1.5 1.5H15" />
      <path d="M11 12h10M18 8.5l3.5 3.5-3.5 3.5" />
    </Svg>
  );
}

export function GatherIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="2" />
      <path d="M12 5v2.3M12 16.7V19M5 12h2.3M16.7 12H19" />
      <path d="M7.4 7.4l1.6 1.6M15 15l1.6 1.6M16.6 7.4L15 9M9 15l-1.6 1.6" />
    </Svg>
  );
}

/** "Seiza everyone": a figure kneeling in seiza, everyone round them in a ring (Gather's ring, kneeling). */
export function SeizaCircleIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="11.4" cy="8.6" r="1.6" />
      <path d="M11 10.9c-.6 1.4-.8 2.9-.7 4.4h4.2" />
      <path d="M11.6 11.6c.5.9.8 1.9.8 2.8" />
      {[0, 60, 120, 180, 240, 300].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return <circle key={deg} cx={12 + Math.sin(a) * 8.6} cy={12 - Math.cos(a) * 8.6} r="1.1" />;
      })}
    </Svg>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
      <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
    </Svg>
  );
}

/**
 * A figure kneeling in seiza, side on: the app's own mark (public/
 * favicon.svg), the same head and body silhouette scaled into the icon
 * grid and filled. Distinct from ChairIcon, which is furniture: this is
 * the posture.
 */
export function SeizaIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g transform="translate(-9.1 -5.7) scale(0.56)" fill="currentColor" stroke="none">
        <circle cx="34.6" cy="18.4" r="6.9" />
        <path d="M29.8 24.6C27.3 30.2 26.2 36.4 26.3 42.8C26.3 46.8 27.4 49 29.3 49.8L45.8 49.8C48.8 49.8 49.4 46.1 46.2 45C41.2 43.5 37.2 42.6 34.6 40.9C36.4 36.7 37 31.1 36.4 27C36 24.9 33.2 24 29.8 24.6Z" />
      </g>
      <ellipse cx="12" cy="22.4" rx="6.5" ry="1" fill="currentColor" stroke="none" opacity="0.45" />
    </Svg>
  );
}

/** A signboard on a post — distinct from TextBoardIcon, which is a
 *  wall-mounted notice board. */
export function SignIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="4" width="16" height="9" rx="1.5" />
      <path d="M7.5 7.5h9M7.5 10h5" />
      <path d="M12 13v7" />
      <path d="M9 20h6" />
    </Svg>
  );
}

/** Opens the mobile control drawer (see HUD.tsx). */
export function MenuIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Svg>
  );
}

/** Closes the mobile control drawer — points toward the edge it tucks into. */
export function ChevronRightIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9 5l7 7-7 7" />
    </Svg>
  );
}

export function ChevronUpIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 15l6-6 6 6" />
    </Svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 9l6 6 6-6" />
    </Svg>
  );
}

/** Shrinks a panel to a small badge. */
export function MinimizeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 12h14" />
    </Svg>
  );
}

/** Turns a feature off. */
export function PowerIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5v8M7.2 6.6a7 7 0 1 0 9.6 0" />
    </Svg>
  );
}

/** A rod, its line hanging to a float: Seisda's cast. */
export function FishingRodIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 20 18.5 4.5" />
      <path d="M6.6 17.2l-1.8-1.8" />
      <circle cx="8.4" cy="15.6" r="1.6" />
      <path d="M18.5 4.5v9.2" strokeWidth={1.2} />
      <path d="M17.2 15.4a1.3 1.3 0 0 1 2.6 0v1.4a1.3 1.3 0 0 1-2.6 0z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** A float pulled under, with a flash: strike now. */
export function StrikeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M13 2.5 7 13h4.5L10 21.5 17 10h-4.6z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** A reel and its handle: winding the line back in. */
export function ReelIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="12" r="6.5" />
      <circle cx="11" cy="12" r="2" />
      <path d="M11 12l6.5-4.5" />
      <circle cx="18.6" cy="7" r="1.6" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** An open book: the fish log. */
export function BookIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 5.5c3-1 6-1 9 1v13c-3-2-6-2-9-1z" />
      <path d="M21 5.5c-3-1-6-1-9 1v13c3-2 6-2 9-1z" />
    </Svg>
  );
}

/** A cone with two scoops: sorbetes. */
export function IceCreamIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 12.5 12 21.5l4-9" />
      <path d="M8.3 15.5h7.4M9.6 18.4h4.8" strokeWidth={1.2} />
      <circle cx="9.6" cy="10" r="3" />
      <circle cx="14.4" cy="10" r="3" />
      <circle cx="12" cy="6.2" r="2.8" />
    </Svg>
  );
}

/** Matsuri: shells going up one after another, each bigger: a crescendo. */
export function MatsuriIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 21v-5M12 21v-8M19 21v-11" strokeDasharray="1.5 2" />
      <path d="M5 11.5v-1.5M3.5 12.5l-1-1M6.5 12.5l1-1" />
      <path d="M12 7.5V5.5M9.8 8.6l-1.4-1.4M14.2 8.6l1.4-1.4M9 10.5H7M15 10.5h2" />
      <path d="M19 4.5V2M16.4 5.4l-1.7-1.7M21.6 5.4l1-1M15.6 7.5h-2M22.4 7.5h1" />
      <circle cx="19" cy="7.5" r="1.3" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** Yanagi: a willow, its golden trails drooping from the burst. */
export function YanagiIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="6" r="1.3" fill="currentColor" stroke="none" />
      <path d="M12 6c-3 0-6 3-6.5 9M12 6c-1.6 0.4-3 4-3.2 11M12 6v13M12 6c1.6 0.4 3 4 3.2 11M12 6c3 0 6 3 6.5 9" />
    </Svg>
  );
}

/** Senrin: a thousand small rings round a big one. */
export function SenrinIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="5" cy="5.5" r="1.8" />
      <circle cx="19" cy="5" r="1.6" />
      <circle cx="4.5" cy="17.5" r="1.5" />
      <circle cx="19.5" cy="18" r="1.9" />
      <circle cx="12" cy="3" r="1" />
      <circle cx="12" cy="21" r="1" />
    </Svg>
  );
}

/** A burst on a rising trail: fireworks. */
export function FireworkIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 21.5v-6" strokeDasharray="1.5 2" />
      <path d="M12 3v3M12 12v3M5 9h3M16 9h3M7 4l2 2M17 4l-2 2M7 14l2-2M17 14l-2-2" />
      <circle cx="12" cy="9" r="1.4" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** A trophy cup: the trophy page. */
export function TrophyIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z" />
      <path d="M7.5 6H5.6a2 2 0 0 0 0 4h2.1" />
      <path d="M16.5 6h1.9a2 2 0 0 1 0 4h-2.1" />
      <path d="M12 13.5V17" />
      <path d="M8.5 20.5h7" />
      <path d="M10 17h4l.5 3.5h-5z" />
    </Svg>
  );
}

/** Share: a box with an arrow leaving it. */
export function ShareIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3v12" />
      <path d="M8 7l4-4 4 4" />
      <path d="M6 11H5v9h14v-9h-1" />
    </Svg>
  );
}

export function InstallIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 4v11" />
      <path d="M8 11l4 4 4-4" />
      <path d="M5 19h14" />
    </Svg>
  );
}

/** A train from the front: the Seikansen's, for the departures board. */
export function TrainIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="5" y="3" width="14" height="14" rx="3.5" />
      <path d="M5 10h14" />
      <path d="M9 3.5v6.5M15 3.5v6.5" />
      <circle cx="8.6" cy="13.6" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="15.4" cy="13.6" r="0.9" fill="currentColor" stroke="none" />
      <path d="M8 17l-2 4M16 17l2 4" />
    </Svg>
  );
}
