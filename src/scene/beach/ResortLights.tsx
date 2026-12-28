/**
 * The beach resort after dark: strings of warm bulbs swagged from umbrella
 * to umbrella down the loungers, bulbs along the kubo's eaves and capiz
 * lanterns under its roof, bulbs along the pier's rails out to its lamp,
 * and bamboo tiki torches flickering along the sand. Faint by day, lit as
 * the sun goes (lampNeed), the bulbs twinkling slowly in turn.
 *
 * Cheap: the bulbs are two point clouds (one per twinkle), the poles and
 * lanterns one mesh, the flames another; three of Seiza's shared lights
 * (LightPool) for real light, at the kubo, the pier's end and the middle
 * of the loungers, taken only at night.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Builder, canvasTexture, lampNeed, noRaycast, paint, type Vec3 } from "../kit";
import { PIER } from "../layout";
import { PooledLight } from "../LightPool";
import { KUBO, LOUNGE_Z, loungeX, sandAt, TORCHES } from "./resortPlan";
import { flameGeometry, flameMaterial, risingGeometry, risingMaterial, shadeSmoke, tickFlames, torchFlames, type Rising, type Tongue } from "../flames";

/** Warm white, amber, and now and then a blush of pink: a resort's string lights. */
const BULB_COLORS = ["#ffe2b0", "#ffc98a", "#ffd9a8", "#ffb47a", "#ffd0dc"];

/** A soft round glow: a bulb seen from anywhere. */
function haloTexture() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.2, "rgba(255,255,255,0.8)");
    g.addColorStop(0.5, "rgba(255,255,255,0.18)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Where each bulb hangs, split in two for the twinkle; the poles, wires
 *  and lantern frames; the flames. */
function build() {
  const bulbs: [Vec3[], Vec3[]] = [[], []];
  const wire = new Builder();
  const flames: Tongue[] = [];
  const sparks: Rising[] = [];
  const smoke: Rising[] = [];
  const glass = new Builder();
  let n = 0;
  const bulb = (p: Vec3) => bulbs[n++ % 2].push(p);
  /** A swag of bulbs from `a` to `b`, `drop` at its middle, a bulb every `every` metres. */
  const swag = (a: Vec3, b: Vec3, drop: number, every = 0.55) => {
    wire.sag(a, b, drop, 0.006, "#2a2522", 8);
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const count = Math.max(2, Math.round(length / every));
    for (let i = 1; i < count; i++) {
      const t = i / count;
      bulb([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - drop * 4 * t * (1 - t) - 0.04, a[2] + (b[2] - a[2]) * t]);
    }
  };

  // Down the loungers, umbrella top to umbrella top (their finials at 2.47 m).
  const tops: Vec3[] = LOUNGE_Z.map((z) => {
    const x = loungeX(z) - 0.2;
    return [x, sandAt(x, z) + 2.47, z];
  });
  for (let i = 1; i < tops.length; i++) {
    const long = tops[i][2] - tops[i - 1][2] > 5;
    // The long one (over the way to the pier) sags less, to clear heads.
    swag(tops[i - 1], tops[i], long ? 0.32 : 0.4, long ? 0.6 : 0.5);
  }
  // On to the kubo's eave at the north end.
  {
    const [kx, , kz] = KUBO;
    const ky = sandAt(kx, kz);
    swag(tops[tops.length - 1], [kx + 1.7, ky + 2.45, kz - 1.75], 0.45);
    // Along both eaves of the kubo, and across its seaward front.
    for (const s of [-1, 1]) swag([kx + s * 1.7, ky + 2.45, kz - 1.75], [kx + s * 1.7, ky + 2.45, kz + 1.75], 0.12, 0.35);
    // Capiz lanterns under the roof: a bamboo hoop, shell panes, a glow.
    for (const dz of [-0.9, 0.9]) {
      const at: Vec3 = [kx + 0.2, ky + 2.35, kz + dz];
      wire.bar([at[0], ky + 2.85, at[2]], [at[0], at[1] + 0.22, at[2]], 0.006, "#2a2522");
      wire.cylinder(0.17, 0.12, 0.34, at, "#f3e6c8", undefined, 8);
      wire.cylinder(0.18, 0.18, 0.025, [at[0], at[1] + 0.17, at[2]], "#c9b06a", undefined, 8);
      bulb(at);
      bulb([at[0], at[1] - 0.06, at[2]]);
    }
  }
  // Along both rails of the pier's level part, out to its end.
  for (const z of [PIER.z0 + 0.08, PIER.z1 - 0.08]) {
    for (let x = PIER.ramp + 0.3; x < PIER.x1 - 0.1; x += 0.7) bulb([x, PIER.deck + 0.92, z]);
  }
  // The lamp at its end: an iron post on a stepped foot, a collar or two,
  // and a lantern on top: four corner posts round its glass (lit: glass),
  // a plate under it, a peaked cap and a finial over it.
  {
    const [lx, lz] = [PIER.x1 - 0.15, PIER.z0 + 0.12];
    const d = PIER.deck;
    const IRON = "#24272b";
    wire.cylinder(0.12, 0.14, 0.08, [lx, d + 0.04, lz], IRON, undefined, 12);
    wire.cylinder(0.08, 0.1, 0.22, [lx, d + 0.19, lz], IRON, undefined, 12);
    wire.cylinder(0.04, 0.05, 1.75, [lx, d + 1.17, lz], IRON, undefined, 10);
    for (const y of [0.34, 1.0, 2.0]) wire.cylinder(0.062, 0.062, 0.05, [lx, d + y, lz], IRON, undefined, 12);
    const ly = d + 2.25;
    wire.box([0.27, 0.03, 0.27], [lx, ly - 0.17, lz], IRON);
    for (const [dx, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) wire.box([0.025, 0.34, 0.025], [lx + dx * 0.115, ly, lz + dz * 0.115], IRON);
    wire.raw(new THREE.ConeGeometry(0.21, 0.16, 4).rotateY(Math.PI / 4).translate(lx, ly + 0.25, lz), IRON);
    wire.raw(new THREE.SphereGeometry(0.035, 8, 6).translate(lx, ly + 0.36, lz), IRON);
    glass.box([0.2, 0.3, 0.2], [lx, ly, lz], "#ffd58a");
    bulb([lx, ly, lz]);
    bulb([lx, ly - 0.05, lz]);
  }
  // And a harbour light, green, on a short white post at the other corner:
  // the end of the pier, to a boat coming in.
  {
    const [gx, gz] = [PIER.x1 - 0.12, PIER.z1 - 0.12];
    wire.cylinder(0.04, 0.05, 1.1, [gx, PIER.deck + 0.55, gz], "#f2efe6", undefined, 8);
    wire.cylinder(0.075, 0.075, 0.03, [gx, PIER.deck + 1.12, gz], "#24272b", undefined, 10);
    glass.cylinder(0.06, 0.06, 0.12, [gx, PIER.deck + 1.2, gz], "#3dff8a", undefined, 10);
    wire.cylinder(0.075, 0.06, 0.04, [gx, PIER.deck + 1.28, gz], "#24272b", undefined, 10);
    bulb([gx, PIER.deck + 1.2, gz]);
  }

  // Tiki torches: a bamboo pole, a woven cup, a flame.
  for (const [x, z] of TORCHES) {
    const y = sandAt(x, z);
    wire.cylinder(0.035, 0.045, 1.55, [x, y + 0.775, z], "#b0904f", undefined, 6);
    for (const h of [0.35, 0.8, 1.25]) wire.cylinder(0.05, 0.05, 0.03, [x, y + h, z], "#7a5f33", undefined, 6);
    wire.cylinder(0.09, 0.05, 0.2, [x, y + 1.62, z], "#6a5030", undefined, 8);
    // Its flame (flames.ts): a few tongues from the cup's rim, each torch out of step.
    flames.push(...torchFlames([x, y + 1.7, z], 1, x * 1.7 + z));
    // A spark now and then, and a thin wisp off the sea breeze (inland, +x).
    sparks.push({ at: [x, y + 1.82, z], count: 6, spread: 0.05, rise: 1.1, life: 1.3, size: 0.03, drift: [0.3, 0] });
    smoke.push({ at: [x, y + 2.05, z], count: 6, spread: 0.03, rise: 1.8, life: 4.5, size: 0.28, drift: [0.9, 0.1] });
    bulb([x, y + 1.86, z]);
  }

  const cloud = (points: Vec3[], seed: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
    const color = new THREE.Color();
    const colors: number[] = [];
    points.forEach((_, i) => {
      color.set(BULB_COLORS[(i * 7 + seed) % BULB_COLORS.length]);
      colors.push(color.r, color.g, color.b);
    });
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.computeBoundingSphere();
    return g;
  };
  return { points: [cloud(bulbs[0], 0), cloud(bulbs[1], 3)], wire: wire.build(), flames: flameGeometry(flames), sparks: risingGeometry(sparks, 11), smoke: risingGeometry(smoke, 12), glass: glass.build() };
}

/** Where the shared lights go: inside the kubo, over the pier's end, and the loungers' middle. */
const LIGHTS: Vec3[] = [
  [KUBO[0] + 0.2, sandAt(KUBO[0], KUBO[2]) + 2.2, KUBO[2]],
  [PIER.x1 - 0.4, PIER.deck + 1.6, (PIER.z0 + PIER.z1) / 2],
  [loungeX(60.5) - 0.2, sandAt(loungeX(60.5), 60.5) + 2.2, 58.5],
];

export function ResortLights() {
  const parts = useMemo(build, []);
  const materials = useMemo(() => {
    const halo = haloTexture();
    return {
      halo,
      bulbs: [0, 1].map(() => new THREE.PointsMaterial({ size: 0.3, map: halo, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })),
      wire: paint(),
      flames: flameMaterial(),
      sparks: risingMaterial("sparks"),
      smoke: risingMaterial("smoke", "#8a8680"),
      // Lamp glass: lit after dark, a pale pane by day.
      glass: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    };
  }, []);
  useEffect(
    () => () => {
      parts.points.forEach((g) => g.dispose());
      parts.wire.dispose();
      parts.flames.dispose();
      parts.sparks.dispose();
      parts.smoke.dispose();
      materials.sparks.dispose();
      materials.smoke.dispose();
      parts.glass.dispose();
      materials.glass.dispose();
      materials.halo.dispose();
      materials.bulbs.forEach((m) => m.dispose());
      materials.wire.dispose();
      materials.flames.dispose();
    },
    [parts, materials]
  );
  const level = useRef(0);
  // Each torch's own light: soft, warm, short (a few metres of sand round
  // it), flickering with its flame. From Seiza's shared pool, like every
  // lamp here, so only the nearest few are ever lit: the cost stays put
  // however many torches there are.
  const torchLevel = useRef(0);
  const torchLights = useMemo(() => TORCHES.map(([x, z]): Vec3 => [x, sandAt(x, z) + 1.95, z]), []);
  useFrame(({ clock }) => {
    const night = lampNeed();
    const t = clock.elapsedTime;
    level.current = 3.2 * night;
    // Slow, and out of step: one string brightens as the other dims.
    const twinkle = 0.5 + 0.5 * Math.sin(t * 0.9);
    materials.bulbs[0].opacity = 0.15 + night * (0.55 + 0.45 * twinkle);
    materials.bulbs[1].opacity = 0.15 + night * (1 - 0.45 * twinkle);
    // The flames: never quite still, and dimmer by day.
    const flicker = 0.82 + 0.1 * Math.sin(t * 11.3) + 0.08 * Math.sin(t * 17.9 + 1.7);
    materials.flames.color.setScalar((0.55 + 0.45 * night) * flicker);
    tickFlames(t);
    // Sparks show only after dark; the wisp is there all day, fainter.
    materials.sparks.userData.amount.value = night;
    materials.smoke.userData.amount.value = 0.5 + 0.5 * night;
    shadeSmoke(materials.smoke, 1 - night);
    torchLevel.current = (0.25 + 1.75 * night) * flicker;
    materials.glass.color.setScalar(0.45 + 0.55 * night);
  });
  return (
    <>
      {parts.points.map((g, i) => (
        <points key={i} geometry={g} material={materials.bulbs[i]} raycast={noRaycast} userData={{ navIgnore: true }} />
      ))}
      <mesh geometry={parts.wire} material={materials.wire} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={parts.flames} material={materials.flames} raycast={noRaycast} userData={{ navIgnore: true }} />
      <points geometry={parts.sparks} material={materials.sparks} raycast={noRaycast} userData={{ navIgnore: true }} />
      <points geometry={parts.smoke} material={materials.smoke} raycast={noRaycast} userData={{ navIgnore: true }} />
      <mesh geometry={parts.glass} material={materials.glass} raycast={noRaycast} userData={{ navIgnore: true }} />
      {torchLights.map((p, i) => (
        <PooledLight key={`torch${i}`} position={p} color="#ff9a45" intensityRef={torchLevel} distance={5.5} />
      ))}
      {LIGHTS.map((p, i) => (
        <PooledLight key={i} position={p} color={i === 1 ? "#ffd9a0" : "#ffc480"} intensityRef={level} distance={9} />
      ))}
    </>
  );
}
