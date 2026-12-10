import * as THREE from "three";

/**
 * Where your own avatar's eyes are this frame, for the flat-screen
 * first-person camera: SelfView measures it, PlayerRig puts the camera
 * there. Plain module state for the same reason trackingStore is — it's
 * written and read once a frame from frame loops.
 */
export const selfViewStore = {
  /** True once an avatar is measured; the camera falls back to the
   *  player's fixed eye height until then. */
  valid: false,
  /** Between the eyes, in the space of the group the avatar is drawn in,
   *  so PlayerRig can place it with this frame's position and facing. */
  eye: new THREE.Vector3(),
  /** How the head is turned by animation, in that same space: a bow, a
   *  nod, a head shake, a glance toward a pointing hand. The camera turns
   *  with it on top of where the player is looking. Identity when the head
   *  is only idling. */
  turn: new THREE.Quaternion(),
  /** The bone SelfView shrank to hide your own head from your camera (first
   *  person, and VR), or null when it's shown; and your avatar. A mirror
   *  (scene/Mirror.tsx) shows the head for its own pass. */
  hiddenHead: null as THREE.Object3D | null,
  avatar: null as THREE.Object3D | null,
  /** The head as the animation posed it, before the moods layered on top
   *  (a seiza shiver, panting, a dozing nod), relative to the avatar's
   *  scene: AvatarAnimator writes it for your own avatar, and SelfView
   *  sees from it. Those moods are for others to see; riding them, your
   *  own view shook, and a shared screen with it. */
  calmHead: { matrix: new THREE.Matrix4(), valid: false },
  /** How far the add-ons' body poses (src/addons/body.ts's poseBody: a
   *  ride's seat, a drummer's stool) moved your own avatar's hips last
   *  frame, in the world: on a screen the first-person eye goes down with
   *  them, or the camera floated over the folded neck of a body sat below
   *  it. SelfView reads it and starts it again from zero each frame. */
  bodyShift: new THREE.Vector3(),
  /** In a headset (SelfView says): there the headset is your head, so your
   *  own body isn't lowered from under it (others still see you seated). */
  presenting: false,
};
