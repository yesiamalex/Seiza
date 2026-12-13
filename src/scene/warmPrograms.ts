import * as THREE from "three";

/**
 * Compiling shaders before anything is drawn with them, off the main
 * thread where the browser can (KHR_parallel_shader_compile). Drawn first,
 * a material compiles there and then, holding the page's thread: a second
 * or more for a new kind of thing on a slower machine. WarmUp uses these for
 * the whole world before it's shown, and VrmAvatar for each avatar that
 * arrives later (someone joining in their own VRM).
 */

/**
 * Compiles every material in `scene` and resolves once the browser has
 * them ready, without holding this thread (as renderer.compileAsync). Its
 * own, because three's polls each material's program and throws, never to
 * resolve, if a material is disposed meanwhile: while a world loads things
 * are put up and taken down all the time, and the world then waited for
 * WarmUp's longest wait for nothing. A material that's gone counts as done.
 * `into`: the scene `scene` is about to join, whose lights it will be lit by.
 */
export function compileQuietly(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, into?: THREE.Scene): Promise<void> {
  const materials = gl.compile(scene, camera, into ?? null) as unknown as Set<THREE.Material>;
  return new Promise((resolve) => {
    const check = () => {
      for (const material of materials) {
        // Every program it has, not only the last made: a transparent,
        // double-sided material (hair, a skirt) gets one for its back faces
        // and one for its front, and only the second is `currentProgram`.
        // Waiting on that alone, the first stalled its first frame anyway.
        const props = gl.properties.get(material) as { programs?: Map<string, { isReady(): boolean }> };
        const programs = props.programs ? [...props.programs.values()] : [];
        if (programs.every((program) => program.isReady())) materials.delete(material);
      }
      if (materials.size === 0) resolve();
      else window.setTimeout(check, 10);
    };
    check();
  });
}

/** What three's shadow map turns a material's side into (WebGLShadowMap). */
const SHADOW_SIDE: Record<THREE.Side, THREE.Side> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
/** How long the stand-in depth materials are kept after compiling: by then
 *  the shadow pass has drawn with the programs (and holds them itself), so
 *  letting them go frees only what they pointed at. Kept for good, as they
 *  once were, they piled up with every avatar that arrived, each holding its
 *  textures: a busy room's tab grew until it crashed. */
const RELEASE_AFTER_MS = 15_000;

/**
 * The shadow pass's programs. three makes them as it draws the shadows
 * (a depth material per kind of caster), where compileAsync never looks,
 * so the first frame with shadows compiled them on the spot: seconds, on
 * the main thread, just as the train pulled in. Each caster is given the
 * material the shadow map would draw it with (as WebGLShadowMap's
 * getDepthMaterial sets it up) and compiled into a texture, as shadows are
 * drawn; programs are shared by what they are, so the shadow pass finds
 * them ready. Then everything gets its own materials back.
 */
export function compileShadows(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, into?: THREE.Scene): Promise<unknown> {
  if (!gl.shadowMap.enabled) return Promise.resolve();
  let point = false;
  let other = false;
  (into ?? scene).traverseVisible((o) => {
    const light = o as THREE.PointLight;
    if (!light.isLight || !light.castShadow) return;
    if (light.isPointLight) point = true;
    else other = true;
  });
  const vsm = gl.shadowMap.type === THREE.VSMShadowMap;
  const compiled: Promise<unknown>[] = [];
  // One stand-in per kind of depth drawing (what makes its program differ),
  // not one per mesh: a world has thousands of casters and a few kinds.
  const made = new Map<string, THREE.Material>();
  for (const kind of [...(other ? ["depth"] : []), ...(point ? ["distance"] : [])] as const) {
    const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    scene.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      if (!(mesh.isMesh || (o as THREE.Line).isLine || (o as THREE.Points).isPoints) || !mesh.castShadow) return;
      const custom = kind === "depth" ? mesh.customDepthMaterial : mesh.customDistanceMaterial;
      const like = (m: THREE.Material): THREE.Material => {
        if (custom) return custom;
        const source = m as THREE.MeshStandardMaterial;
        const side = source.shadowSide ?? (vsm ? source.side : SHADOW_SIDE[source.side]);
        const key = [kind, side, !!source.wireframe, !!source.alphaMap, source.alphaTest > 0, !!source.map, !!source.displacementMap, source.clipShadows, source.visible].join("|");
        const known = made.get(key);
        if (known) return known;
        const r = kind === "depth" ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }) : new THREE.MeshDistanceMaterial();
        made.set(key, r);
        r.visible = source.visible;
        (r as THREE.MeshDepthMaterial).wireframe = !!source.wireframe;
        r.side = side;
        r.alphaMap = source.alphaMap ?? null;
        r.alphaTest = source.alphaTest;
        r.map = source.map ?? null;
        r.clipShadows = source.clipShadows;
        r.clippingPlanes = source.clippingPlanes;
        r.clipIntersection = source.clipIntersection;
        r.displacementMap = source.displacementMap ?? null;
        r.displacementScale = source.displacementScale ?? 1;
        r.displacementBias = source.displacementBias ?? 0;
        return r;
      };
      swapped.push([mesh, mesh.material]);
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(like) : like(mesh.material);
    });
    // Into a texture, as shadows are drawn; compileAsync's compile is
    // synchronous, so the real materials can go straight back.
    const target = new THREE.WebGLRenderTarget(1, 1);
    const before = gl.getRenderTarget();
    gl.setRenderTarget(target);
    try {
      compiled.push(compileQuietly(gl, scene, camera, into).finally(() => target.dispose()));
    } finally {
      gl.setRenderTarget(before);
      for (const [mesh, material] of swapped) mesh.material = material;
    }
  }
  const done = Promise.all(compiled);
  done.finally(() =>
    window.setTimeout(() => {
      for (const r of made.values()) {
        const m = r as THREE.MeshDepthMaterial;
        m.map = m.alphaMap = m.displacementMap = null;
        m.dispose();
      }
    }, RELEASE_AFTER_MS)
  );
  return done;
}

/**
 * Everything `object` will need once it joins `into`: drawn to the screen,
 * into a texture (a mirror), and into the shadow map.
 */
export async function warmPrograms(gl: THREE.WebGLRenderer, object: THREE.Object3D, camera: THREE.Camera, into: THREE.Scene): Promise<unknown> {
  // Each pass's setting up (the shaders' text, the programs made) is its own
  // task, a frame apart, so they don't add up to one long one.
  const screen = compileQuietly(gl, object, camera, into);
  await nextFrame();
  const target = new THREE.WebGLRenderTarget(1, 1);
  const before = gl.getRenderTarget();
  gl.setRenderTarget(target);
  const texture = compileQuietly(gl, object, camera, into).finally(() => target.dispose());
  gl.setRenderTarget(before);
  await nextFrame();
  return Promise.all([screen, texture, compileShadows(gl, object, camera, into)]);
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Its textures handed to the GPU ahead of its first frame on screen, a few
 * a frame. Compiled shaders aren't all a first frame needs: three uploads a
 * texture the first time it's drawn with, so someone who'd been out of
 * sight (people you can't see aren't drawn) arrived with every texture of
 * theirs at once. When Seilter's show began, its audience and staff came
 * down the stairs and their faces' three dozen canvases went up in one
 * frame: a 50 to 100 ms stall, the hall's worst. Queued here as an avatar is
 * made, they go up in the background long before. One that's disposed
 * meanwhile is skipped (uploaded then, it would never be freed).
 */
const textureQueue: THREE.Texture[] = [];
const dropped = new WeakSet<THREE.Texture>();
const queued = new WeakSet<THREE.Texture>();
let pumping = false;
/** Most texels uploaded in one frame (about four 256² textures; a bigger one goes up alone). */
const TEXELS_PER_FRAME = 1 << 18;

export function warmTextures(gl: THREE.WebGLRenderer, object: THREE.Object3D) {
  const seen = new Set<THREE.Texture>();
  object.traverse((node) => {
    const material = (node as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!material) return;
    for (const m of Array.isArray(material) ? material : [material])
      for (const value of Object.values(m)) {
        const t = value as THREE.Texture;
        if (t?.isTexture && !seen.has(t) && !(t as THREE.CubeTexture).isCubeTexture) seen.add(t);
      }
  });
  for (const t of seen) {
    if (queued.has(t) || (gl.properties.get(t) as { __webglInit?: boolean }).__webglInit) continue;
    queued.add(t);
    t.addEventListener("dispose", () => dropped.add(t));
    textureQueue.push(t);
  }
  if (pumping || !textureQueue.length) return;
  pumping = true;
  const pump = () => {
    let budget = TEXELS_PER_FRAME;
    while (textureQueue.length && budget > 0) {
      const t = textureQueue.shift()!;
      const init = (gl.properties.get(t) as { __webglInit?: boolean }).__webglInit;
      const image = t.image as { width?: number; height?: number } | null;
      if (dropped.has(t) || init || !image?.width) continue;
      gl.initTexture(t);
      budget -= image.width * (image.height ?? 1);
    }
    if (textureQueue.length) requestAnimationFrame(pump);
    else pumping = false;
  };
  requestAnimationFrame(pump);
}
