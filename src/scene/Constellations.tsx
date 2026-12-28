import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { CONSTELLATIONS, equatorial, openConstellation, skyTurnNow, type Constellation } from "../sky/constellations";
import { skyState } from "../sky/skyState";
import { L, useLang } from "../i18n/lang";
import { sayInHeadset } from "../xr/notice";
import { viewerPosition } from "../xr/viewer";
import { trackCore } from "../analytics/track";

/**
 * Seigazing (src/sky/constellations.ts): the real constellations' brighter
 * stars over the sky's random field, turned for the sky's site and instant;
 * their figures faint whenever the stars are out, coming out in full with
 * their names while you look up at a clear night sky;
 * a name, pressed, telling you about its constellation.
 *
 * As cheap as a sky can be: the stars one draw (a point each), the figures
 * one more, all turned by one matrix a frame (no star's own maths), and
 * nothing drawn at all by day or under cloud. The names are made the first
 * time anyone looks up at night, not before. On a sphere a little inside
 * the sky's dome (so inside every view distance, a headset's included),
 * following the viewer, behind everything in the world and hidden by roofs.
 */
export function Constellations({ radius }: { radius: number }) {
  const lang = useLang();
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const group = useRef<THREE.Group>(null);
  const built = useMemo(() => buildSky(radius), [radius]);
  useEffect(() => () => built.dispose(), [built]);
  // The names, made once anyone's looked up at night (and again in the
  // other language).
  const [named, setNamed] = useState(false);
  const labels = useMemo(() => (named ? buildLabels(radius) : null), [named, radius, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => labels?.dispose(), [labels]);
  const gaze = useRef(0);
  const names = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    // As the dome's stars: out at night, under a clear sky.
    const vis = skyState.active ? skyState.night * skyState.night * (1 - 0.9 * skyState.cloud) : 0;
    g.visible = vis > 0.01;
    if (!g.visible) {
      gaze.current = 0;
      namesShown = false;
      return;
    }
    // Turned for the site and instant, centred on the viewer.
    skyTurnNow(turn3);
    g.matrix.setFromMatrix3(turn3);
    viewerPosition(camera, scratch);
    g.matrix.setPosition(scratch);
    g.matrixWorldNeedsUpdate = true;
    const u = built.points.material.uniforms;
    u.uVis.value = vis;
    u.uTime.value = (u.uTime.value + delta) % 600;
    u.uPixel.value = gl.xr.isPresenting ? 1.6 : gl.getPixelRatio();
    // Looking up (a quarter of the way to straight up, or more) at a night
    // sky worth it: the figures and names come out, slowly; look down and
    // they go.
    const view = gl.xr.isPresenting ? gl.xr.getCamera() : camera;
    view.getWorldDirection(look);
    const want = look.y > 0.42 && vis > 0.35 ? 1 : 0;
    gaze.current += (want - gaze.current) * (1 - Math.exp(-(want ? 1.2 : 2.5) * Math.min(delta, 0.1)));
    const shown = gaze.current * vis;
    // The figures are always there, faintly, whenever the stars are (one
    // draw, already made); looking up brings them out in full, and the
    // names with them.
    const figures = vis * (FAINT + (1 - FAINT) * gaze.current);
    built.lines.material.uniforms.uLines.value = figures;
    built.lines.visible = figures > 0.01;
    if (shown > 0.04 && !named) {
      setNamed(true);
      // Counted once a visit (the room's counts, if it keeps them).
      trackCore("stars.look");
    }
    namesShown = shown > 0.04;
    if (labels) labels.material.forEach((m) => (m.opacity = shown));
    if (names.current) names.current.visible = namesShown;
  });

  return (
    <group ref={group} matrixAutoUpdate={false} visible={false} userData={{ navIgnore: true }}>
      <primitive object={built.points} />
      <primitive object={built.lines} />
      {labels && (
        <group ref={names} visible={false}>
          {labels.sprites.map(({ sprite, c }) => (
            <primitive key={c.id} object={sprite} onClick={(e: ThreeEvent<MouseEvent>) => press(e, c, gl.xr.isPresenting)} />
          ))}
        </group>
      )}
    </group>
  );
}

const turn3 = new THREE.Matrix3();
/** How strongly the figures show while you're not looking up at them, of full. */
const FAINT = 0.3;
/** Whether the names are out to be pressed: a ray finds a sprite whether
 *  it's drawn or not, so a hidden name answers no click. */
let namesShown = false;
const scratch = new THREE.Vector3();
const look = new THREE.Vector3();

/** A name pressed. (Never through a roof: a click stops at the first wall,
 *  for the sky as for everything, clickThrough.ts.) */
function press(e: ThreeEvent<MouseEvent>, c: Constellation, inHeadset: boolean) {
  e.stopPropagation();
  openConstellation(c.id);
  trackCore(`star.${c.id}`);
  // A headset can't see the page's card: its own panel says it instead,
  // the story's first sentence and when to look.
  if (!inHeadset) return;
  const first = L(...c.about).split(/(?<=[.。])\s*/)[0];
  sayInHeadset({ kicker: `星座 · Seiza · ${L(...c.name)}`, title: first, sub: L(...c.when), seconds: 12 });
}

// --- the stars and their figures ----------------------------------------------------------

const STAR_VERTEX = /* glsl */ `
  attribute float aMag;
  attribute float aWarm;
  uniform float uVis;
  uniform float uPixel;
  uniform float uTime;
  varying float vAlpha;
  varying float vWarm;
  void main() {
    vec3 dir = normalize(mat3(modelMatrix) * position);
    float bright = clamp(1.25 - aMag * 0.22, 0.18, 1.0);
    float twinkle = 0.88 + 0.12 * sin(uTime * (1.3 + fract(aMag * 3.7) * 2.0) + position.x * 0.05);
    vAlpha = uVis * bright * twinkle * smoothstep(-0.02, 0.14, dir.y);
    vWarm = aWarm;
    gl_PointSize = clamp(4.6 - aMag * 0.8, 1.6, 5.4) * uPixel;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;
const STAR_FRAGMENT = /* glsl */ `
  uniform vec3 uCool;
  uniform vec3 uWarm;
  varying float vAlpha;
  varying float vWarm;
  void main() {
    float a = smoothstep(0.5, 0.08, length(gl_PointCoord - 0.5)) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(mix(uCool, uWarm, vWarm), a);
  }
`;
const LINE_VERTEX = /* glsl */ `
  uniform float uLines;
  varying float vAlpha;
  void main() {
    vec3 dir = normalize(mat3(modelMatrix) * position);
    vAlpha = uLines * smoothstep(-0.02, 0.14, dir.y);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;
const LINE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    gl_FragColor = vec4(uColor, vAlpha * 0.45);
  }
`;

function buildSky(radius: number) {
  const positions: number[] = [];
  const mags: number[] = [];
  const warms: number[] = [];
  const lines: number[] = [];
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  for (const c of CONSTELLATIONS) {
    for (const star of c.stars) {
      if (star.mag >= 8) continue;
      equatorial(star, v).multiplyScalar(radius);
      positions.push(v.x, v.y, v.z);
      mags.push(star.mag);
      warms.push(star.warm ? 1 : 0);
    }
    for (const [a, b] of c.lines) {
      // A little short of each star at either end, so a line never runs over it.
      equatorial(c.stars[a], v);
      equatorial(c.stars[b], w);
      const from = v.clone().lerp(w, 0.06).normalize().multiplyScalar(radius);
      const to = v.clone().lerp(w, 0.94).normalize().multiplyScalar(radius);
      lines.push(from.x, from.y, from.z, to.x, to.y, to.z);
    }
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  starGeometry.setAttribute("aMag", new THREE.Float32BufferAttribute(mags, 1));
  starGeometry.setAttribute("aWarm", new THREE.Float32BufferAttribute(warms, 1));
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false } as const;
  const points = new THREE.Points(
    starGeometry,
    new THREE.ShaderMaterial({
      vertexShader: STAR_VERTEX,
      fragmentShader: STAR_FRAGMENT,
      uniforms: { uVis: { value: 0 }, uPixel: { value: 1 }, uTime: { value: 0 }, uCool: { value: new THREE.Color("#e4ecff") }, uWarm: { value: new THREE.Color("#ffd0a0") } },
      ...additive,
    })
  );
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
  const segments = new THREE.LineSegments(
    lineGeometry,
    new THREE.ShaderMaterial({ vertexShader: LINE_VERTEX, fragmentShader: LINE_FRAGMENT, uniforms: { uLines: { value: 0 }, uColor: { value: new THREE.Color("#9dbcff") } }, ...additive })
  );
  // Never culled (they follow the viewer), drawn after the dome, before
  // anything see-through of the world's own.
  for (const o of [points, segments]) {
    o.frustumCulled = false;
    o.renderOrder = -900;
    o.raycast = () => {};
  }
  segments.visible = false;
  return {
    points,
    lines: segments,
    dispose() {
      starGeometry.dispose();
      lineGeometry.dispose();
      points.material.dispose();
      segments.material.dispose();
    },
  };
}

// --- the names --------------------------------------------------------------------------------

function buildLabels(radius: number) {
  const material: THREE.SpriteMaterial[] = [];
  const sprites: { sprite: THREE.Sprite; c: Constellation }[] = [];
  const v = new THREE.Vector3();
  for (const c of CONSTELLATIONS) {
    // Under the figure's middle, so the name doesn't cover its stars.
    const mid = new THREE.Vector3();
    let n = 0;
    for (const star of c.stars) if (star.mag < 8) {
      mid.add(equatorial(star, v));
      n++;
    }
    mid.divideScalar(n).normalize();
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.font = "600 32px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = 6;
    ctx.fillStyle = "rgba(214,228,255,0.95)";
    ctx.fillText(L(...c.name), 128, 32, 248);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false, toneMapped: false, opacity: 0 });
    material.push(m);
    const sprite = new THREE.Sprite(m);
    sprite.position.copy(mid).multiplyScalar(radius * 0.985);
    // About 9° across: readable, never more than a corner of the view.
    const width = radius * 0.16;
    sprite.scale.set(width, width / 4, 1);
    sprite.renderOrder = -899;
    sprite.userData.navIgnore = true;
    sprite.raycast = function (raycaster, hits) {
      if (namesShown) THREE.Sprite.prototype.raycast.call(this, raycaster, hits);
    };
    sprites.push({ sprite, c });
  }
  return {
    material,
    sprites,
    dispose() {
      for (const m of material) {
        m.map?.dispose();
        m.dispose();
      }
    },
  };
}
