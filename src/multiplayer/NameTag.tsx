import { Billboard, Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { memo, useRef } from "react";
import * as THREE from "three";

interface NameTagProps {
  name: string;
  position: [number, number, number];
  speaking: boolean;
  /** On the megaphone (heard by the whole room): amber, a megaphone over the name. */
  megaphone?: boolean;
}

const HEAD_CLEARANCE = 1.9;
const RING_RADIUS_INNER = 0.35;
const RING_RADIUS_OUTER = 0.45;
const GREEN = "#7CFF9E";
/** The megaphone's amber, as on its button and chip (MediaControls.tsx). */
const AMBER = "#f2b84b";

/** Floating, always-camera-facing label + a pulsing ring at the feet
 *  while the player's mic is active (reuses the voice level data already
 *  computed in useRealtimeMedia — see App.tsx/RemotePlayers.tsx wiring). */
function NameTagParts({ name, position, speaking, megaphone = false }: NameTagProps) {
  return (
    <>
      <Billboard position={[position[0], position[1] + HEAD_CLEARANCE, position[2]]}>
        <Text
          fontSize={0.16}
          color={speaking ? (megaphone ? AMBER : GREEN) : "white"}
          outlineWidth={0.012}
          outlineColor="black"
          anchorX="center"
          anchorY="bottom"
        >
          {name}
        </Text>
        {/* A glyph over the head, in addition to the ring at the feet. The
            ring is easy to miss in a crowd or when someone is standing
            behind furniture; the thing you actually look at to find out who
            is talking is the name, so the indicator belongs next to it.
            Flat shapes, shared by every tag, rather than an icon texture. */}
        <SpeakerGlyph active={speaking} megaphone={megaphone} />
      </Billboard>
      <SpeakingRing position={position} active={speaking} megaphone={megaphone} />
    </>
  );
}

// --- the glyphs' shapes and paints, made once for every tag ---------------------------------

const shape = (points: [number, number][]) => new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))));

/** A speaker: its box and flared cone, facing right. */
const SPEAKER = shape([
  [-0.07, -0.02],
  [-0.045, -0.02],
  [-0.012, -0.05],
  [-0.012, 0.05],
  [-0.045, 0.02],
  [-0.07, 0.02],
]);
/** A megaphone: a long horn flaring to the right, its handle under it. */
const MEGAPHONE = (() => {
  const horn = shape([
    [-0.085, -0.017],
    [-0.085, 0.017],
    [-0.06, 0.02],
    [0.0, 0.058],
    [0.0, -0.058],
    [-0.06, -0.02],
  ]);
  const handle = shape([
    [-0.055, -0.02],
    [-0.035, -0.02],
    [-0.042, -0.06],
    [-0.058, -0.06],
  ]);
  const both = new THREE.BufferGeometry();
  const merged = [horn, handle].map((g) => g.toNonIndexed());
  const position = new Float32Array(merged.reduce((n, g) => n + g.attributes.position.array.length, 0));
  let at = 0;
  for (const g of merged) {
    position.set(g.attributes.position.array as Float32Array, at);
    at += g.attributes.position.array.length;
  }
  both.setAttribute("position", new THREE.BufferAttribute(position, 3));
  return both;
})();
/** Three sound arcs, rippling out in turn. */
const ARCS = [0.03, 0.052, 0.074].map((r) => new THREE.RingGeometry(r, r + 0.011, 18, 1, -Math.PI / 3.2, (Math.PI * 2) / 3.2));
const paints = (color: string) => ({
  body: new THREE.MeshBasicMaterial({ color }),
  arcs: ARCS.map(() => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false })),
});
const PAINT = { speaker: paints(GREEN), megaphone: paints(AMBER) };
const RING = new THREE.RingGeometry(RING_RADIUS_INNER, RING_RADIUS_OUTER, 32);
const RING_PAINT = { speaker: new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.85 }), megaphone: new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.9 }) };

/** Arcs' opacity at a moment: each swells in turn, outward, about twice a second.
 *  One clock for every tag, so it's worked out once a frame (glyphRipple). */
let rippleFrame = -1;
function glyphRipple(elapsed: number, frame: number) {
  if (frame === rippleFrame) return;
  rippleFrame = frame;
  for (const paint of [PAINT.speaker, PAINT.megaphone])
    paint.arcs.forEach((m, i) => {
      const phase = (elapsed * 2.2 - i * 0.28) % 1;
      m.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(phase * Math.PI));
    });
}

/** A speaker and its arcs just above the name; for a megaphone, a megaphone
 *  in amber, there (its arcs still) even between words. */
function SpeakerGlyph({ active, megaphone }: { active: boolean; megaphone: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const arcs = useRef<THREE.Group>(null);

  useFrame(({ clock, gl }) => {
    if (!ref.current) return;
    // Someone on the megaphone keeps a smaller one over their name while quiet.
    const target = active ? 1.25 : megaphone ? 0.9 : 0;
    const next = ref.current.scale.x + (target - ref.current.scale.x) * 0.2;
    // Collapse rather than fade, so an inactive glyph occupies nothing
    // and never shows as a speck at distance.
    ref.current.scale.setScalar(Math.max(0.0001, next));
    ref.current.visible = next > 0.02;
    if (arcs.current) arcs.current.visible = active;
    if (active) glyphRipple(clock.elapsedTime, gl.info.render.frame);
  });

  const paint = megaphone ? PAINT.megaphone : PAINT.speaker;
  return (
    <group ref={ref} position={[0, 0.3, 0]} scale={0.0001}>
      <mesh geometry={megaphone ? MEGAPHONE : SPEAKER} material={paint.body} position={[megaphone ? 0.01 : 0, 0, 0]} />
      <group ref={arcs} position={[megaphone ? 0.012 : -0.006, 0, 0]}>
        {ARCS.map((g, i) => (
          <mesh key={i} geometry={g} material={paint.arcs[i]} />
        ))}
      </group>
    </group>
  );
}

function SpeakingRing({ position, active, megaphone }: { position: [number, number, number]; active: boolean; megaphone: boolean }) {
  const ref = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const target = active ? 1 : 0;
    // Smoothly grow/shrink rather than popping, and fully collapse (not
    // just fade) when inactive so it doesn't sit there as a flat disc.
    const current = ref.current.scale.x;
    const next = current + (target - current) * 0.2;
    const pulse = active ? 0.92 + Math.sin(clock.elapsedTime * 6) * 0.08 : 1;
    ref.current.scale.setScalar(Math.max(0.0001, next * pulse));
  });

  return <mesh ref={ref} geometry={RING} material={megaphone ? RING_PAINT.megaphone : RING_PAINT.speaker} position={[position[0], position[1] + 0.05, position[2]]} rotation={[-Math.PI / 2, 0, 0]} />;
}

/** Memoized: a remote player's avatar re-renders with every step they take
 *  (its position changes), and this needn't (its props don't). */
export const NameTag = memo(NameTagParts);
