/**
 * How someone stands when they're just standing: a stance laid over the
 * idle animation (addons/body.ts, the same overlay the band's players and
 * the rides use), eased in while they stand and out when they walk off or
 * gesture. Cheap: a few bone rotations and two small IK solves an avatar.
 *
 * - "hipHand": weight on the right leg, the hips out to that side and the
 *   left knee eased, the spine curving back over them; the right hand on the
 *   waist. A live-house owner leaning on nothing.
 */
import type { VRM } from "@pixiv/three-vrm";
import { newBodyPose, poseBody, type BodyPose } from "../addons/body";
import { newTrackedHand, poseHands, rigFor, toTrackedHand, type HandTarget } from "../addons/rig";
import { sharedOverlay } from "../xr/body/bodyIk";

export type Stance = "hipHand";

interface StanceShape {
  body: BodyPose;
  right: HandTarget | null;
  left: HandTarget | null;
}

const STANCES: Record<Stance, StanceShape> = {
  hipHand: {
    // In eye heights and radians (body.ts): hips right, the left foot in a
    // little and forward (its knee eases), the chest back toward the left.
    body: { ...newBodyPose(), shiftX: 0.04, drop: 0.008, tilt: -0.09, twist: 0.06, left: [0.02, -0.03, 0], carry: 0, head: 0.75 },
    // The right hand flat on the waist: fingers forward and down, thumb up.
    right: { pos: [0.205, 0.58, 0.035], blade: [0, 1, 0.2], fingers: [-0.15, -0.45, -1], curl: 0.2 },
    left: null,
  },
};

const tracked = { right: newTrackedHand(), left: newTrackedHand() };

/** Lays `stance` over the avatar this frame at `weight` (0–1). `frame`: the same for every caller in a frame. */
export function applyStance(vrm: VRM, stance: Stance, weight: number, frame: number) {
  if (weight <= 0.01) return;
  const rig = rigFor(vrm);
  if (!rig) return;
  const shape = STANCES[stance];
  const overlay = sharedOverlay(vrm, frame);
  poseBody(rig, overlay, shape.body, weight, weight);
  poseHands(rig, overlay, shape.right ? toTrackedHand("right", shape.right, tracked.right) : null, shape.left ? toTrackedHand("left", shape.left, tracked.left) : null, weight);
}
