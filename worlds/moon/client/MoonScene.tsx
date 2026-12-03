// What you see on Seiza Moon (moon.ts, the numbers): the regolith to the
// horizon, strewn with boulders, the crew's bootprints and the rover's
// tracks worn into it near the base; a black sky of stars, the Sun low in
// the east with its glare, the Earth high over the base and lit by that
// same Sun (so it shows its true phase); the welcome sign; and the base
// (Base.tsx).
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useXR } from "@react-three/xr";
import * as THREE from "three";
import { canvasTexture, FONT, noRaycast } from "../../seisugbo/client/kit";
import { Base } from "./Base";
import { viewerPosition } from "../../../src/xr/viewer";
import { EARTH, heightAt, ROCKS, ROVER, SKY_R, SUN_DIR, WELCOME } from "./moon";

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
  const presenting = useXR((s) => s.session != null);
  const group = useRef<THREE.Group>(null);
  const earth = useRef<THREE.Mesh>(null);
  const sunGlare = useRef<THREE.Mesh>(null);
  const earthGlow = useRef<THREE.Mesh>(null);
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
    // The glows face you, wherever you look from.
    sunGlare.current?.lookAt(eye);
    earthGlow.current?.lookAt(eye);
    // The Earth turns, once in a (shortened) day.
    if (earth.current) earth.current.rotation.y += delta * 0.01;
  });
  const sun = new THREE.Vector3(...SUN_DIR).multiplyScalar(SKY_R * 0.92);
  const earthPos = earthAt();
  return (
    <group ref={group}>
      <points geometry={stars} raycast={noRaycast} userData={nav} renderOrder={-10}>
        {/* Bigger in a headset, whose screens have far more pixels to a degree. */}
        <pointsMaterial vertexColors size={presenting ? 3 : 1.6} sizeAttenuation={false} depthWrite={false} depthTest={false} toneMapped={false} />
      </points>
      <mesh position={sun} raycast={noRaycast} userData={nav} renderOrder={-9}>
        <sphereGeometry args={[1.55, 24, 16]} />
        <meshBasicMaterial color="#fffdf4" toneMapped={false} depthTest={false} depthWrite={false} />
      </mesh>
      {/* The glare: a plane turned to you, drawn first with the rest of the sky (a sprite went missing in some headsets). */}
      <mesh ref={sunGlare} position={sun} scale={[56, 56, 1]} raycast={noRaycast} userData={nav} renderOrder={-8} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={textures.sun} blending={THREE.AdditiveBlending} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* Lit by the same light as the ground: its sunlit side faces the Sun, so it shows a real phase. */}
      <mesh ref={earth} position={earthPos} rotation={[0.41, 0, 0]} raycast={noRaycast} userData={nav} renderOrder={-9}>
        <sphereGeometry args={[EARTH.radius, 48, 32]} />
        <meshLambertMaterial map={textures.earth} emissive="#0b1a33" emissiveIntensity={0.35} depthTest={false} depthWrite={false} />
      </mesh>
      <mesh ref={earthGlow} position={earthPos} scale={[EARTH.radius * 2.6, EARTH.radius * 2.6, 1]} raycast={noRaycast} userData={nav} renderOrder={-8} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={textures.atmosphere} blending={THREE.AdditiveBlending} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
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
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
        shadow-camera-left={-32}
        shadow-camera-right={32}
        shadow-camera-top={32}
        shadow-camera-bottom={-32}
        shadow-camera-near={1}
        shadow-camera-far={200}
      />
      {/* Earthshine from above, and the bright ground bouncing a little back up. */}
      <hemisphereLight args={["#2b3a5c", "#5a5752", 0.55]} />
      <ambientLight intensity={0.08} />
    </>
  );
}

// --- the plain: boulders, and the trails the crew have worn -------------------------------------

/** A boulder's shape: a lumpy, faceted stone (one, instanced). */
function rockGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  const rand = seeded(77);
  for (let i = 0; i < p.count; i++) {
    const k = 0.75 + rand() * 0.45;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

function Rocks() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(rockGeometry, []);
  const material = useMemo(() => new THREE.MeshLambertMaterial({ color: "#8a8680", flatShading: true }), []);
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const o = new THREE.Object3D();
    ROCKS.forEach((r, i) => {
      o.position.set(r.x, heightAt(r.x, r.z) + r.s * 0.25, r.z);
      o.rotation.set(0, r.yaw, (r.yaw % 0.4) - 0.2);
      o.scale.setScalar(r.s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, new THREE.Color().setHSL(0.08, 0.04, 0.38 + (i % 7) * 0.035));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material]
  );
  return <instancedMesh ref={mesh} args={[geometry, material, ROCKS.length]} castShadow receiveShadow userData={nav} />;
}

/** Bootprints, in pairs, toward the top of the strip; and a rover's two treads. */
function printsTexture() {
  return canvasTexture(64, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let y = 8; y < h; y += 46) {
      for (const [x, dy] of [
        [20, 0],
        [44, 23],
      ]) {
        ctx.fillStyle = "rgba(40,38,36,0.55)";
        ctx.beginPath();
        ctx.ellipse(x, y + dy, 7, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(25,24,22,0.5)";
        for (let k = 0; k < 4; k++) ctx.fillRect(x - 6, y + dy - 9 + k * 6, 12, 2);
      }
    }
  });
}
function tracksTexture() {
  return canvasTexture(128, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (const x of [8, w - 40]) {
      ctx.fillStyle = "rgba(45,43,40,0.45)";
      ctx.fillRect(x, 0, 32, h);
      ctx.fillStyle = "rgba(25,24,22,0.5)";
      for (let y = 0; y < h; y += 12) ctx.fillRect(x + 2, y, 28, 4);
    }
  });
}

/** Where the crew have walked: the arrival to the habitat's airlock, and out to the lander, the flag, the rover, the greenhouse. */
const PATHS: [number, number][][] = [
  [
    [0, 13],
    [0, 0.2],
  ],
  [
    [-0.5, 4],
    [-15, 4.5],
  ],
  [
    [0.5, 5],
    [5.6, 6],
  ],
  [
    [-0.6, 8],
    [-5, 10],
  ],
  [
    [2.5, -1],
    [6.8, -5.4],
  ],
  [
    [-4, -2],
    [-12, -13],
  ],
];

function Trails() {
  const textures = useMemo(() => {
    const prints = printsTexture();
    prints.wrapS = prints.wrapT = THREE.RepeatWrapping;
    const tracks = tracksTexture();
    tracks.wrapS = tracks.wrapT = THREE.RepeatWrapping;
    return { prints, tracks };
  }, []);
  const strips = useMemo(() => {
    const out: { geometry: THREE.PlaneGeometry; at: [number, number, number]; yaw: number; tracks: boolean }[] = [];
    const add = (a: [number, number], b: [number, number], width: number, tracks: boolean) => {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const g = new THREE.PlaneGeometry(width, length);
      g.rotateX(-Math.PI / 2);
      // The pattern repeats along the strip, about a metre of it a tile.
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * length * (tracks ? 0.6 : 1));
      out.push({ geometry: g, at: [(a[0] + b[0]) / 2, 0.012, (a[1] + b[1]) / 2], yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), tracks });
    };
    for (const p of PATHS) add(p[0], p[1], 0.55, false);
    // The rover's tracks: back the way it came, curving off the plain.
    const back: [number, number] = [-Math.sin(ROVER.heading), -Math.cos(ROVER.heading)];
    const start: [number, number] = [ROVER.x + back[0] * 1.6, ROVER.z + back[1] * 1.6];
    const mid: [number, number] = [start[0] + back[0] * 8, start[1] + back[1] * 8];
    add(start, mid, 2.1, true);
    add(mid, [mid[0] - 9, mid[1] - 3], 2.1, true);
    return out;
  }, []);
  const materials = useMemo(
    () => ({
      prints: new THREE.MeshLambertMaterial({ map: textures.prints, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      tracks: new THREE.MeshLambertMaterial({ map: textures.tracks, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    }),
    [textures]
  );
  useEffect(
    () => () => {
      strips.forEach((s) => s.geometry.dispose());
      Object.values(materials).forEach((m) => m.dispose());
      Object.values(textures).forEach((t) => t.dispose());
    },
    [strips, materials, textures]
  );
  return (
    <>
      {strips.map((s, i) => (
        <mesh key={i} geometry={s.geometry} material={s.tracks ? materials.tracks : materials.prints} position={s.at} rotation={[0, s.yaw, 0]} receiveShadow raycast={noRaycast} userData={nav} />
      ))}
    </>
  );
}

/** "Tonight we Seiza Moon!": the welcome, lit, between the arrival and the base. */
function welcomeTexture() {
  return canvasTexture(1024, 320, (ctx, w, h) => {
    ctx.fillStyle = "#0d1430";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#c9d4f2";
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    // A scatter of stars across the board.
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 211) % w, (i * 97) % h, 3, 3);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "#8fb4ff";
    ctx.shadowBlur = 24;
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 96px ${FONT}`;
    ctx.fillText("Tonight we Seiza Moon!", w / 2, h * 0.42, w - 60);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffd36b";
    ctx.font = `700 52px ${FONT}`;
    ctx.fillText("今夜は月でセイザ!", w / 2, h * 0.76, w - 60);
  });
}

function Welcome() {
  const texture = useMemo(welcomeTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const at: [number, number, number] = [WELCOME.x, 0, WELCOME.z];
  return (
    <group position={at} rotation={[0, WELCOME.yaw, 0]}>
      {[-1.7, 1.7].map((x) => (
        <mesh key={x} position={[x, 1.2, 0]} castShadow raycast={noRaycast} userData={nav}>
          <cylinderGeometry args={[0.05, 0.05, 2.4, 10]} />
          <meshLambertMaterial color="#7d838a" />
        </mesh>
      ))}
      <mesh position={[0, 2.0, 0.03]} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[3.4, 1.06]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {/* Its back: the board, not the lettering read backwards. */}
      <mesh position={[0, 2.0, 0.02]} rotation={[0, Math.PI, 0]} raycast={noRaycast} userData={nav}>
        <planeGeometry args={[3.4, 1.06]} />
        <meshLambertMaterial color="#3a3f47" />
      </mesh>
    </group>
  );
}

export function MoonScene({ people }: { people: () => [number, number][] }) {
  return (
    <>
      <Lights />
      <Sky />
      <Ground />
      <Rocks />
      <Trails />
      <Welcome />
      <Base people={people} />
    </>
  );
}
