import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGraphicsLevel, type GraphicsLevel } from "./graphics";

/**
 * Sharper, steadier shadows for the same cost: the sun's shadow map is
 * spent where you are rather than on a fixed square of the world.
 *
 * Each sky light that casts shadows keeps its own direction, but just
 * before its shadow map is drawn, its frustum is moved to centre on the
 * viewer, and snapped to a whole shadow texel in the light's own frame.
 * The snap is what stops shadow edges crawling and shimmering as you move
 * (the classic fix): the map's texels stay put in the world, and only
 * whole rows of them come and go at the edges.
 *
 * And it's tighter than before: 1024 texels over 40 m (3.9 cm each,
 * against 5.9 over the 60 m most worlds used), or on High graphics off a
 * headset, 2048 over 48 m (2.3 cm). The soft filter (PCF soft) blurs over
 * about a texel and a half, so that's how soft-but-crisp an avatar's
 * shadow reads. The map is only redrawn now and then (Scene's
 * OnDemandShadows), and when you've moved REDRAW_AFTER from where it was
 * last drawn, which is what makes the larger map affordable.
 *
 * The bias against acne is set from the texel size too (see adopt).
 *
 * Shadows further than the frustum's half-width from you aren't drawn,
 * which is the trade every single-map sun makes: far ones are the ones
 * you least see. A light can keep its own frustum with
 * `userData.shadowFixed = true`.
 */
const SETTINGS: Record<"sharp" | "lean", { size: number; half: number }> = {
  sharp: { size: 2048, half: 24 },
  lean: { size: 1024, half: 20 },
};

/** Where the viewer is, as of this frame, and where the map was last drawn round. */
const focus = new THREE.Vector3();
const drawnAt = new THREE.Vector3(Infinity, 0, 0);
/** Gone this far from where it was drawn, the map is drawn again round you. */
const REDRAW_AFTER = 4;
const up = new THREE.Vector3(0, 1, 0);
const scratch = {
  lightAt: new THREE.Vector3(),
  targetAt: new THREE.Vector3(),
  dir: new THREE.Vector3(),
  x: new THREE.Vector3(),
  y: new THREE.Vector3(),
  z: new THREE.Vector3(),
  centre: new THREE.Vector3(),
};

type Focused = THREE.DirectionalLight & { userData: { shadowFocus?: (typeof SETTINGS)["sharp"] } };

/** Recentres a light's shadow on `focus`, snapped to its texels, keeping its direction. */
function aim(light: Focused) {
  const settings = light.userData.shadowFocus;
  if (!settings) return;
  const s = scratch;
  const { size, half } = settings;
  // Its direction, as whatever placed it this frame left it.
  light.updateMatrixWorld();
  light.target.updateMatrixWorld();
  light.getWorldPosition(s.lightAt);
  light.target.getWorldPosition(s.targetAt);
  s.dir.subVectors(s.lightAt, s.targetAt);
  if (s.dir.lengthSq() < 1e-6) return;
  // The shadow camera's own axes, as Matrix4.lookAt builds them: z from the
  // target to the light, x = up × z, y = z × x.
  s.z.copy(s.dir).normalize();
  s.x.crossVectors(up, s.z);
  s.centre.copy(focus);
  if (s.x.lengthSq() > 1e-6) {
    s.x.normalize();
    s.y.crossVectors(s.z, s.x);
    const texel = (half * 2) / size;
    const u = s.centre.dot(s.x);
    const v = s.centre.dot(s.y);
    s.centre.addScaledVector(s.x, Math.round(u / texel) * texel - u).addScaledVector(s.y, Math.round(v / texel) * texel - v);
  }
  // Move it (in its parent's frame: the target is usually unparented, so world).
  const parent = light.parent;
  const lightPos = s.lightAt.copy(s.centre).add(s.dir);
  if (parent) parent.worldToLocal(lightPos);
  light.position.copy(lightPos);
  light.target.position.copy(s.centre);
  if (light.target.parent) light.target.parent.worldToLocal(light.target.position);
  light.updateMatrixWorld();
  light.target.updateMatrixWorld();
  const cam = light.shadow.camera;
  if (cam.right !== half) {
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.updateProjectionMatrix();
  }
}

/** Marks a light for focusing and wraps its shadow's matrix update, once. */
function adopt(light: Focused, settings: (typeof SETTINGS)["sharp"]) {
  const shadow = light.shadow as THREE.DirectionalLightShadow & { __focusWrapped?: boolean };
  if (light.shadow.mapSize.x !== settings.size) {
    light.shadow.mapSize.set(settings.size, settings.size);
    // A map at the old size is let go; the next shadow render makes one at the new.
    light.shadow.map?.dispose();
    light.shadow.map = null;
  }
  light.userData.shadowFocus = settings;
  // Against shadow acne (a surface shading itself in zigzag stripes, worst
  // on avatars, which curve and both cast and catch): look the shadow up a
  // texel and a half out along the surface's normal. A fixed 2 or 3 cm was
  // half a texel at the old sizes, too little; this follows the texel.
  light.shadow.normalBias = ((settings.half * 2) / settings.size) * 1.4;
  light.shadow.bias = -0.0002;
  if (shadow.__focusWrapped) return;
  shadow.__focusWrapped = true;
  const update = shadow.updateMatrices.bind(shadow);
  // Called by the renderer just before this light's shadow map is drawn,
  // after every frame callback has placed the light.
  shadow.updateMatrices = (l: THREE.Light) => {
    drawnAt.copy(focus);
    aim(l as Focused);
    update(l);
  };
}

export function ShadowFocus() {
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const level: GraphicsLevel = useGraphicsLevel();
  const lastScan = useRef(-Infinity);
  const presentingWas = useRef<boolean | null>(null);
  useEffect(() => {
    // Let go of every light this focused when the level changes or this goes.
    return () => {
      scene.traverse((o) => {
        if ((o as THREE.DirectionalLight).isDirectionalLight) delete (o as Focused).userData.shadowFocus;
      });
    };
  }, [scene, level]);
  useEffect(() => {
    lastScan.current = -Infinity;
  }, [level]);
  useFrame(({ clock }) => {
    const presenting = gl.xr.isPresenting;
    const view = presenting ? gl.xr.getCamera() : camera;
    view.getWorldPosition(focus);
    if (Math.hypot(focus.x - drawnAt.x, focus.z - drawnAt.z) > REDRAW_AFTER) {
      drawnAt.copy(focus);
      gl.shadowMap.needsUpdate = true;
    }
    // Now and then, and when going in or out of a headset: which lights, at what size.
    const now = clock.elapsedTime;
    if (now - lastScan.current < 2 && presenting === presentingWas.current) return;
    lastScan.current = now;
    presentingWas.current = presenting;
    const settings = level === "high" && !presenting ? SETTINGS.sharp : SETTINGS.lean;
    scene.traverse((o) => {
      const light = o as Focused;
      if (!light.isDirectionalLight || !light.castShadow || light.userData.shadowFixed) return;
      if (light.userData.shadowFocus !== settings) adopt(light, settings);
    });
    gl.shadowMap.needsUpdate = true;
  });
  return null;
}
