// What you see on Seiza Moon (moon.ts, the numbers): the regolith to the
// horizon, a black sky of stars, the Sun low in the east, the Earth high
// over the base and lit by that same Sun (so it shows its true phase), and
// the base: the habitat and greenhouse domes and their airlocks, the
// lander, the rover, the solar panels, the dish, and Seiza's flag.
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Builder, canvasTexture, FONT, noRaycast, paint } from "../../seisugbo/client/kit";
import { viewerPosition } from "../../../src/xr/viewer";
import { AIRLOCK, ANTENNA, DOMES, DOOR_ANGLE, domePoint, EARTH, FLAG, heightAt, LANDER, ROVER, SKY_R, SOLAR, SUN_DIR, TABLE } from "./moon";

const nav = { navIgnore: true };

/** A seeded random, so every visitor's craters, stars, and Earth are the same. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// --- the ground ---------------------------------------------------------------------------------

function regolithTexture() {
  const rand = seeded(7);
  return canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#8d8a86";
      ctx.fillRect(0, 0, w, h);
      // Grains, pebbles, and little pits.
      for (let i = 0; i < 9000; i++) {
        const v = 110 + Math.floor(rand() * 60);
        ctx.fillStyle = `rgba(${v},${v - 2},${v - 5},${0.25 + rand() * 0.35})`;
        ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
      }
      for (let i = 0; i < 140; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 2 + rand() * 7;
        ctx.fillStyle = "rgba(60,58,56,0.35)";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(200,198,192,0.25)";
        ctx.beginPath();
        ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [60, 60]
  );
}

function Ground() {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(900, 900, 240, 240);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    return g;
  }, []);
  const texture = useMemo(regolithTexture, []);
  useEffect(
    () => () => {
      geometry.dispose();
      texture.dispose();
    },
    [geometry, texture]
  );
  return (
    <mesh geometry={geometry} receiveShadow userData={nav}>
      <meshLambertMaterial map={texture} color="#b4b0aa" />
    </mesh>
  );
}

// --- the sky ------------------------------------------------------------------------------------

/** The Earth, painted: oceans, continents, ice caps, cloud. */
function earthTexture() {
  const rand = seeded(42);
  return canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = "#1f4f9a";
    ctx.fillRect(0, 0, w, h);
    // Continents: clusters of soft blobs, greens and tans.
    const lands = [
      [0.18, 0.32, 0.12],
      [0.24, 0.62, 0.08],
      [0.5, 0.3, 0.1],
      [0.53, 0.58, 0.09],
      [0.7, 0.34, 0.15],
      [0.82, 0.68, 0.06],
    ];
    for (const [cx, cy, size] of lands) {
      for (let i = 0; i < 70; i++) {
        const x = (cx + (rand() - 0.5) * size * 1.6) * w;
        const y = (cy + (rand() - 0.5) * size * 1.4) * h;
        const r = (0.015 + rand() * 0.04) * w;
        ctx.fillStyle = rand() < 0.6 ? "#3f7a3a" : rand() < 0.5 ? "#8a7a4a" : "#56803f";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Ice caps.
    ctx.fillStyle = "#eef3f7";
    ctx.fillRect(0, 0, w, h * 0.07);
    ctx.fillRect(0, h * 0.93, w, h * 0.07);
    // Cloud: long soft streaks.
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.25 + rand() * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(rand() * w, (0.1 + rand() * 0.8) * h, 20 + rand() * 70, 4 + rand() * 9, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** A soft round glow, for the Sun's corona and the Earth's thin atmosphere. */
function glowTexture(inner: string) {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.3, inner.replace(/[\d.]+\)$/, "0.35)"));
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

const earthAt = (): THREE.Vector3 =>
  new THREE.Vector3(Math.sin(EARTH.azimuth) * Math.cos(EARTH.elevation), Math.sin(EARTH.elevation), -Math.cos(EARTH.azimuth) * Math.cos(EARTH.elevation)).multiplyScalar(EARTH.distance);

/** Stars, the Sun, and the Earth: they follow you, so they're always as far away. */
function Sky() {
  const group = useRef<THREE.Group>(null);
  const earth = useRef<THREE.Mesh>(null);
  const stars = useMemo(() => {
    const rand = seeded(11);
    const n = 2600;
    const positions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      // Even over the sphere; the ground hides those below.
      const u = rand() * 2 - 1;
      const t = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      positions.set([s * Math.cos(t) * SKY_R, u * SKY_R, s * Math.sin(t) * SKY_R], i * 3);
      const b = 0.45 + rand() * 0.55;
      const warm = rand();
      colors.set([b * (warm > 0.8 ? 1 : 0.85), b * 0.9, b * (warm < 0.2 ? 1 : 0.85)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);
  const textures = useMemo(() => ({ earth: earthTexture(), sun: glowTexture("rgba(255,250,235,1)"), atmosphere: glowTexture("rgba(120,180,255,0.55)") }), []);
  useEffect(
    () => () => {
      stars.dispose();
      Object.values(textures).forEach((t) => t.dispose());
    },
    [stars, textures]
  );
  const eye = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }, delta) => {
    if (group.current) group.current.position.copy(viewerPosition(camera, eye));
    // The Earth turns, once in a (shortened) day.
    if (earth.current) earth.current.rotation.y += delta * 0.01;
  });
  const sun = new THREE.Vector3(...SUN_DIR).multiplyScalar(SKY_R * 0.92);
  const earthPos = earthAt();
  return (
    <group ref={group}>
      <points geometry={stars} raycast={noRaycast} userData={nav} renderOrder={-10}>
        <pointsMaterial vertexColors size={1.6} sizeAttenuation={false} depthWrite={false} toneMapped={false} />
      </points>
      <mesh position={sun} raycast={noRaycast} userData={nav}>
        <sphereGeometry args={[4.2, 24, 16]} />
        <meshBasicMaterial color="#fffdf4" toneMapped={false} />
      </mesh>
      <sprite position={sun} scale={[60, 60, 1]} raycast={noRaycast} userData={nav}>
        <spriteMaterial map={textures.sun} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      {/* Lit by the same light as the ground: its sunlit side faces the Sun, so it shows a real phase. */}
      <mesh ref={earth} position={earthPos} rotation={[0.41, 0, 0]} raycast={noRaycast} userData={nav}>
        <sphereGeometry args={[EARTH.radius, 48, 32]} />
        <meshLambertMaterial map={textures.earth} emissive="#0b1a33" emissiveIntensity={0.35} />
      </mesh>
      <sprite position={earthPos} scale={[EARTH.radius * 2.6, EARTH.radius * 2.6, 1]} raycast={noRaycast} userData={nav} renderOrder={-5}>
        <spriteMaterial map={textures.atmosphere} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
    </group>
  );
}

/** Sunlight, hard and white, its shadows kept round you; earthshine and a faint fill. */
function Lights() {
  const light = useRef<THREE.DirectionalLight>(null);
  const scene = useThree((s) => s.scene);
  const eye = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    scene.add(l.target);
    return () => {
      scene.remove(l.target);
    };
  }, [scene]);
  useEffect(() => {
    const before = scene.background;
    scene.background = new THREE.Color("#000000");
    return () => {
      scene.background = before;
    };
  }, [scene]);
  useFrame(({ camera }) => {
    const l = light.current;
    if (!l) return;
    viewerPosition(camera, eye);
    l.target.position.set(eye.x, 0, eye.z);
    l.position.set(eye.x + SUN_DIR[0] * 80, SUN_DIR[1] * 80, eye.z + SUN_DIR[2] * 80);
  });
  return (
    <>
      <directionalLight
        ref={light}
        intensity={3.1}
        color="#fffaf0"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-near={1}
        shadow-camera-far={200}
      />
      {/* Earthshine from above, and the bright ground bouncing a little back up. */}
      <hemisphereLight args={["#2b3a5c", "#5a5752", 0.55]} />
      <ambientLight intensity={0.08} />
    </>
  );
}

// --- the base -----------------------------------------------------------------------------------

const WHITE = "#e9e7e2";
const PANEL = "#c9cdd2";
const STEEL = "#7d838a";
const DARK = "#2c3038";
const GOLD = "#d4a017";
const SOLAR_BLUE = "#1d3a6e";

function buildBase() {
  const b = new Builder();
  const lit = new Builder();
  // The domes' floors and their airlocks: a half-tube out from each doorway, a door frame at its mouth.
  for (const dome of DOMES) {
    b.cylinder(dome.r - 0.05, dome.r - 0.05, 0.08, [dome.x, 0.04, dome.z], "#9a9ea4", undefined, 40);
    const [ax, az] = domePoint(dome, dome.door, dome.r + AIRLOCK.length / 2 - 0.2);
    const tube = new THREE.CylinderGeometry(AIRLOCK.radius, AIRLOCK.radius, AIRLOCK.length, 24, 1, true, -Math.PI / 2, Math.PI);
    tube.rotateX(Math.PI / 2);
    tube.rotateY(dome.door);
    tube.translate(ax, 1.1, az);
    b.raw(tube, PANEL);
    // A ring at the outer mouth, and the floor through it.
    const [mx, mz] = domePoint(dome, dome.door, dome.r + AIRLOCK.length - 0.2);
    const ring = new THREE.TorusGeometry(AIRLOCK.radius, 0.08, 6, 24, Math.PI);
    ring.rotateY(dome.door);
    ring.translate(mx, 1.1, mz);
    b.raw(ring, STEEL);
    b.box([AIRLOCK.radius * 2, 0.08, AIRLOCK.length], [ax, 0.04, az], "#9a9ea4", [0, dome.door, 0]);
    lit.box([0.4, 0.05, 0.05], [mx, 2.3, mz], "#bfe6ff", [0, dome.door, 0]);
  }
  // The habitat: a round table, consoles round the wall, bunks, a big screen showing Earth.
  const hab = DOMES[0];
  b.cylinder(0.75, 0.75, 0.06, [TABLE.x, 0.76, TABLE.z], WHITE, undefined, 28);
  b.cylinder(0.12, 0.2, 0.74, [TABLE.x, 0.37, TABLE.z], STEEL, undefined, 12);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const [x, z] = [TABLE.x + Math.sin(a) * 1.25, TABLE.z + Math.cos(a) * 1.25];
    b.cylinder(0.24, 0.24, 0.08, [x, 0.42, z], "#e07a3f", undefined, 16);
    b.bar([x, 0, z], [x, 0.4, z], 0.04, STEEL);
  }
  for (const a of [Math.PI * 0.6, Math.PI * 0.85, Math.PI * 1.15, Math.PI * 1.4]) {
    const [x, z] = domePoint(hab, a, hab.r - 1.0);
    b.box([1.3, 0.9, 0.6], [x, 0.45, z], DARK, [0, a, 0]);
    lit.box([1.1, 0.5, 0.02], [x - Math.sin(a) * 0.05, 1.25, z - Math.cos(a) * 0.05], ["#4fd8ff", "#7cff9e", "#ffcf5a", "#ff8f6b"][Math.round(a * 3) % 4], [-0.35, a, 0]);
  }
  for (const a of [Math.PI * 1.7, Math.PI * 1.9]) {
    const [x, z] = domePoint(hab, a, hab.r - 1.3);
    b.box([0.9, 0.5, 2.0], [x, 0.25, z], STEEL, [0, a + Math.PI / 2, 0]);
    b.box([0.85, 0.15, 1.9], [x, 0.58, z], "#5f7fb0", [0, a + Math.PI / 2, 0]);
  }
  // The greenhouse: raised beds of green, grow lights over them.
  const gh = DOMES[1];
  for (let row = -1; row <= 1; row++) {
    const z = gh.z + row * 1.4;
    b.box([4.2, 0.5, 0.7], [gh.x + 0.2, 0.25, z], "#6b5a48");
    const rand = seeded(100 + row);
    for (let k = 0; k < 9; k++) {
      const x = gh.x - 1.6 + k * 0.45;
      const tall = 0.2 + rand() * 0.35;
      b.cylinder(0.02, 0.16, tall, [x, 0.5 + tall / 2, z + (rand() - 0.5) * 0.3], k % 3 === 0 ? "#3f8f3a" : k % 3 === 1 ? "#5aa84a" : "#c8402f", undefined, 6);
    }
    lit.box([4.0, 0.04, 0.1], [gh.x + 0.2, 2.2, z], "#e07ad6");
  }
  // The lander: four legs and pads, the gold-foiled descent stage, the cabin on top, a ladder, the engine bell.
  const L = LANDER;
  const lg = heightAt(L.x, L.z);
  b.box([2.4, 1.2, 2.4], [L.x, lg + 1.6, L.z], GOLD);
  b.box([1.8, 1.4, 1.8], [L.x, lg + 2.9, L.z], PANEL, [0, Math.PI / 4, 0]);
  lit.box([0.3, 0.3, 0.02], [L.x, lg + 3.1, L.z + 1.28], "#bfe6ff", [0, 0, 0]);
  b.cylinder(0.3, 0.6, 0.7, [L.x, lg + 0.7, L.z], DARK, undefined, 16);
  for (const [dx, dz] of [
    [1.7, 1.7],
    [-1.7, 1.7],
    [1.7, -1.7],
    [-1.7, -1.7],
  ]) {
    b.bar([L.x + dx * 0.55, lg + 2.0, L.z + dz * 0.55], [L.x + dx, lg + 0.12, L.z + dz], 0.07, STEEL);
    b.cylinder(0.32, 0.36, 0.1, [L.x + dx, heightAt(L.x + dx, L.z + dz) + 0.05, L.z + dz], STEEL, undefined, 14);
  }
  for (let k = 0; k < 6; k++) b.bar([L.x - 0.25, lg + 0.3 + k * 0.25, L.z + 1.3], [L.x + 0.25, lg + 0.3 + k * 0.25, L.z + 1.3], 0.02, STEEL);
  // The rover: a frame on six mesh wheels, two seats, a mast with a dish, a little solar wing.
  {
    const R = ROVER;
    const c = Math.cos(R.heading);
    const s = Math.sin(R.heading);
    const at = (lx: number, y: number, lz: number): [number, number, number] => [R.x + lx * c + lz * s, y, R.z - lx * s + lz * c];
    b.box([1.8, 0.2, 3.0], at(0, 0.5, 0), STEEL, [0, R.heading, 0]);
    for (const side of [-1, 1]) {
      for (const lz of [-1.1, 0, 1.1]) b.cylinder(0.36, 0.36, 0.24, at(side * 1.0, 0.36, lz), "#4a4d52", [0, R.heading, Math.PI / 2], 14);
      b.box([0.55, 0.08, 0.55], at(side * 0.42, 0.6, 0.2), "#3a5a8a", [0, R.heading, 0]);
      b.box([0.55, 0.5, 0.08], at(side * 0.42, 0.88, -0.08), "#3a5a8a", [0, R.heading, 0]);
    }
    b.bar(at(0, 0.6, 1.2), at(0, 1.9, 1.2), 0.03, STEEL);
    b.cylinder(0.4, 0.05, 0.12, at(0, 1.95, 1.2), WHITE, [0.4, R.heading, 0], 16);
    b.box([1.2, 0.03, 0.7], at(0, 1.0, -1.2), SOLAR_BLUE, [0.3, R.heading, 0]);
  }
  // The solar array: panels on posts, angled to the low Sun.
  for (let k = 0; k < 3; k++) {
    const x = SOLAR.x + (k - 1) * 3.2;
    const z = SOLAR.z;
    const g = heightAt(x, z);
    b.bar([x, g, z], [x, g + 1.6, z], 0.06, STEEL);
    b.box([2.8, 0.05, 1.8], [x, g + 1.7, z], SOLAR_BLUE, [0, -1.1, 1.0]);
  }
  // The dish, on its tripod, pointed up at the Earth.
  {
    const A = ANTENNA;
    const g = heightAt(A.x, A.z);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      b.bar([A.x + Math.sin(a) * 0.8, g, A.z + Math.cos(a) * 0.8], [A.x, g + 2.0, A.z], 0.05, STEEL);
    }
    const dish = new THREE.SphereGeometry(1.4, 24, 8, 0, Math.PI * 2, 0, 0.75);
    dish.rotateX(-0.9);
    dish.translate(A.x, g + 2.6, A.z - 0.2);
    b.raw(dish, WHITE);
    b.bar([A.x, g + 2.2, A.z], [A.x, g + 3.3, A.z - 1.0], 0.03, STEEL);
  }
  // The flag's pole and its rod (no air to fly it: a rod along its top holds it out).
  {
    const g = heightAt(FLAG.x, FLAG.z);
    b.bar([FLAG.x, g, FLAG.z], [FLAG.x, g + 2.6, FLAG.z], 0.03, "#d8d8d8");
    b.bar([FLAG.x, g + 2.55, FLAG.z], [FLAG.x + 1.5, g + 2.55, FLAG.z], 0.02, "#d8d8d8");
  }
  return { solid: b.build(), lit: lit.build() };
}

/** Seiza's flag: its seven stars, the constellation it's named for, on deep blue. */
function flagTexture() {
  return canvasTexture(384, 256, (ctx, w, h) => {
    ctx.fillStyle = "#1b2a5a";
    ctx.fillRect(0, 0, w, h);
    const stars: [number, number][] = [
      [0.18, 0.3],
      [0.33, 0.24],
      [0.46, 0.36],
      [0.58, 0.42],
      [0.7, 0.62],
      [0.84, 0.56],
      [0.82, 0.78],
    ];
    ctx.strokeStyle = "rgba(242,209,107,0.6)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    stars.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
    ctx.stroke();
    ctx.fillStyle = "#f2d16b";
    for (const [x, y] of stars) {
      ctx.beginPath();
      ctx.arc(x * w, y * h, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 34px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("SEIZA", w / 2, h * 0.92);
  });
}

function Base() {
  const geometry = useMemo(buildBase, []);
  const materials = useMemo(() => {
    // A little wash, so a dome's inside (facing away from the Sun) isn't black.
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    return {
      white,
      solid: paint({ lightMap: white, lightMapIntensity: 0.6 }),
      lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      shell: new THREE.MeshLambertMaterial({ color: WHITE, side: THREE.DoubleSide, lightMap: white, lightMapIntensity: 0.55 }),
      glass: new THREE.MeshLambertMaterial({ color: "#bfe6ff", transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
    };
  }, []);
  // Each dome: its cap, and the band below it with the doorway left open.
  const shells = useMemo(
    () =>
      DOMES.map((dome) => {
        const doorHeight = 2.4;
        const band = Math.asin(Math.min(0.99, doorHeight / dome.r));
        const cap = new THREE.SphereGeometry(dome.r, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2 - band);
        // phi is measured from +x toward −z in three.js; the doorway faces `door` (0 toward +z).
        const doorPhi = dome.door + Math.PI / 2;
        const lower = new THREE.SphereGeometry(dome.r, 40, 6, doorPhi + DOOR_ANGLE, Math.PI * 2 - DOOR_ANGLE * 2, Math.PI / 2 - band, band);
        return { dome, cap, lower };
      }),
    []
  );
  const flag = useMemo(flagTexture, []);
  useEffect(
    () => () => {
      Object.values(geometry).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
      shells.forEach((s) => {
        s.cap.dispose();
        s.lower.dispose();
      });
      flag.dispose();
    },
    [geometry, materials, shells, flag]
  );
  const g = heightAt(FLAG.x, FLAG.z);
  return (
    <>
      <mesh geometry={geometry.solid} material={materials.solid} castShadow receiveShadow userData={nav} />
      <mesh geometry={geometry.lit} material={materials.lit} raycast={noRaycast} userData={nav} />
      {shells.map(({ dome, cap, lower }) => {
        const material = dome.id === "greenhouse" ? materials.glass : materials.shell;
        return (
          <group key={dome.id} position={[dome.x, 0, dome.z]}>
            <mesh geometry={cap} material={material} castShadow={dome.id !== "greenhouse"} receiveShadow raycast={noRaycast} userData={nav} />
            <mesh geometry={lower} material={material} castShadow={dome.id !== "greenhouse"} receiveShadow raycast={noRaycast} userData={nav} />
          </group>
        );
      })}
      <mesh position={[FLAG.x + 0.75, g + 2.05, FLAG.z]} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[1.5, 1.0]} />
        <meshLambertMaterial map={flag} side={THREE.DoubleSide} />
      </mesh>
    </>
  );
}

export function MoonScene() {
  return (
    <>
      <Lights />
      <Sky />
      <Ground />
      <Base />
    </>
  );
}
