/**
 * The beach alive: seagulls wheeling over the water, calling now and then
 * (from where they are, so a gull overhead is loud and one far out faint);
 * and under a moving bangka, the wake's rush, louder the faster it goes.
 * Synthesised, like every sound in Seiza.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { noiseHit, toneHit, voice } from "../../addons/sound";
import { sfxOutput } from "../../audio/sfx";
import { ride } from "../../addons/exer/ride";
import { noRaycast } from "../kit";
import { coastX, SHORE } from "../layout";
import { viewerPosition } from "../../xr/viewer";

/** A gull's cry: a falling squeal, two or three of them, a little hoarse. */
function gullCry(distance: number) {
  const v = voice(0.55, distance, 70, 3);
  if (!v) return;
  const n = 2 + Math.floor(Math.random() * 2);
  for (let k = 0; k < n; k++) {
    const f = 1500 + Math.random() * 500;
    toneHit(v, { frequency: f, sweepTo: f * 0.62, duration: 0.24, gain: 0.07, type: "sawtooth", delay: k * 0.3, attack: 0.02 });
    toneHit(v, { frequency: f * 1.5, sweepTo: f * 0.9, duration: 0.2, gain: 0.03, type: "triangle", delay: k * 0.3 + 0.01 });
    noiseHit(v, { frequency: f, q: 4, duration: 0.2, gain: 0.04, type: "bandpass", delay: k * 0.3 });
  }
}

/** The wake: a loop of noise through a band of the sea's hiss, its level set each frame. */
function startWake() {
  const out = sfxOutput();
  if (!out) return null;
  const { ctx } = out;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 900;
  band.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(band).connect(gain).connect(out.out);
  source.start();
  return {
    set(level: number, speed: number) {
      gain.gain.setTargetAtTime(level, ctx.currentTime, 0.2);
      band.frequency.setTargetAtTime(700 + speed * 120, ctx.currentTime, 0.3);
    },
    stop() {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      source.stop(ctx.currentTime + 0.5);
    },
  };
}

const GULLS = 5;

export function BeachLife() {
  // The gulls: a white body, grey-tipped wings in a shallow V, flapping now and then.
  const gulls = useMemo(() => {
    const body = new THREE.SphereGeometry(1, 6, 4).scale(0.07, 0.06, 0.2);
    const wing = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -0.06), new THREE.Vector3(0.5, 0.06, 0.02), new THREE.Vector3(0, 0, 0.08)]);
    wing.computeVertexNormals();
    const white = new THREE.MeshLambertMaterial({ color: "#f2f2ee", side: THREE.DoubleSide });
    const grey = new THREE.MeshLambertMaterial({ color: "#9aa2aa", side: THREE.DoubleSide });
    return Array.from({ length: GULLS }, (_, i) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(body, white));
      const left = new THREE.Mesh(wing, i % 2 ? grey : white);
      const right = new THREE.Mesh(wing, i % 2 ? grey : white);
      right.scale.x = -1;
      g.add(left, right);
      g.userData = { left, right, z: 30 + i * 12, d: 22 + (i % 3) * 14, r: 9 + (i % 2) * 6, h: 7 + i * 1.3, speed: 0.12 + (i % 3) * 0.04, phase: i * 1.7 };
      g.traverse((o) => ((o as THREE.Mesh).raycast = noRaycast));
      return g;
    });
  }, []);
  const wake = useRef<ReturnType<typeof startWake>>(null);
  const nextCry = useRef(4);
  useEffect(
    () => () => {
      wake.current?.stop();
      wake.current = null;
    },
    []
  );
  const eye = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime;
    viewerPosition(camera, eye);
    for (const g of gulls) {
      const u = g.userData;
      const a = t * u.speed + u.phase;
      const cx = coastX(u.z) + u.d;
      g.position.set(cx + Math.cos(a) * u.r, SHORE.seaY + u.h + Math.sin(t * 0.4 + u.phase) * 0.8, u.z + Math.sin(a) * u.r);
      g.rotation.y = -a;
      // Gliding mostly, a few beats now and then.
      const flap = Math.sin(t * 9 + u.phase) * (Math.sin(t * 0.5 + u.phase) > 0.6 ? 0.5 : 0.08);
      u.left.rotation.z = flap;
      u.right.rotation.z = -flap;
    }
    // A gull calls, the nearest's voice from where it is.
    if (t > nextCry.current) {
      nextCry.current = t + 4 + Math.random() * 9;
      const g = gulls[Math.floor(Math.random() * gulls.length)];
      gullCry(g.position.distanceTo(eye));
    }
    // The wake under your bangka.
    const r = ride.get();
    if (r.vehicle === "boat") {
      wake.current ??= startWake();
      // Under the motor (which at a boat's pace putters at about 0.09): noise
      // reads louder than a tone at the same level, and at 0.22 it drowned it.
      wake.current?.set(Math.min(0.06, r.speed * 0.016), r.speed);
    } else if (wake.current) {
      wake.current.stop();
      wake.current = null;
    }
  });
  return (
    <>
      {gulls.map((g, i) => (
        <primitive key={i} object={g} />
      ))}
    </>
  );
}
