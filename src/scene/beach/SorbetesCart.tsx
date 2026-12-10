/**
 * Mang Isko's sorbetes cart at Seiside, and the man himself: a wooden
 * kariton painted in stripes and flowers on bicycle wheels, three steel
 * tubs under their lids, a striped umbrella over it, the bell; Mang Isko
 * beside it, added to this world's guides (talk to him like any of them).
 * Click the cart for a scoop (SorbetesMenu), and eat it (heat.ts's
 * consume: the cone to your mouth, as everyone sees).
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Builder, Clickable, canvasTexture, noRaycast, paint } from "../kit";
import { coastX, shoreY } from "../layout";
import { Guide } from "../../guides/Guide";
import { addGuide, removeGuide } from "../../guides/store";
import { createBrain } from "../../guides/brain";
import { encodeAvatarSpec } from "../../avatar/designer/avatarSpec";
import { getAddonAvatar, LOCAL_AVATAR } from "../../addons/avatars";
import { L } from "../../i18n/lang";
import { bell, ISKO, openMenu, SORBETES_KNOWLEDGE } from "./sorbetes";
import { CART_X, CART_Z } from "./resortPlan";

/** The cart, at the top of the sand by the loungers' north end. */
const CART_Y = shoreY(CART_X - coastX(CART_Z));

const ISKO_LOOK = encodeAvatarSpec({
  skin: "#c98a5e",
  hairStyle: "short",
  hairColor: "#2a2420",
  eyeColor: "#2e2118",
  top: "tshirt",
  topColor: "#f2efe6",
  bottom: "shorts",
  bottomColor: "#2f3b52",
  shoeColor: "#3a2a20",
  accessories: ["cap", "mustache"],
  accessoryColor: "#e94f3d",
  height: 0.97,
  build: 1.02,
  shoulders: 1,
  waist: 1.02,
});

/** The cart's side panels: bright stripes, a flower, SORBETES. */
function cartSideTexture() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    const bands = ["#e94f3d", "#f2c94c", "#2f9a5a", "#2f6fd0", "#e993b8"];
    bands.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(0, (i * h) / bands.length, w, h / bands.length + 1);
    });
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillRect(18, 34, w - 36, 60);
    ctx.fillStyle = "#c8302b";
    ctx.font = "900 34px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SORBETES", w / 2, 58);
    ctx.fillStyle = "#2f6fd0";
    ctx.font = "700 15px system-ui, sans-serif";
    ctx.fillText("Mang Isko · ₱20", w / 2, 84);
    for (const x of [16, w - 16]) {
      ctx.fillStyle = "#f2c94c";
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.ellipse(x + Math.cos((k * Math.PI * 2) / 5) * 7, 64 + Math.sin((k * Math.PI * 2) / 5) * 7, 5, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function buildCart() {
  const b = new Builder();
  const x = CART_X;
  const y = CART_Y;
  const z = CART_Z;
  // The box on two bicycle wheels and a stand; the handles toward the sea.
  b.box([0.7, 0.62, 1.1], [x, y + 0.75, z], "#f2efe6");
  b.box([0.74, 0.05, 1.14], [x, y + 1.08, z], "#8a6a4a");
  for (const dz of [-0.6, 0.6]) {
    b.raw(new THREE.TorusGeometry(0.32, 0.025, 6, 20).translate(x, y + 0.32, z + dz), "#1d1d1f");
    for (let k = 0; k < 6; k++) b.bar([x, y + 0.32, z + dz], [x + Math.cos((k * Math.PI) / 3) * 0.3, y + 0.32 + Math.sin((k * Math.PI) / 3) * 0.3, z + dz], 0.006, "#c9ccd0");
  }
  b.bar([x, y + 0.32, z - 0.6], [x, y + 0.32, z + 0.6], 0.02, "#c9ccd0");
  b.bar([x + 0.35, y + 0.95, z - 0.4], [x + 0.95, y + 0.9, z - 0.4], 0.02, "#8a6a4a");
  b.bar([x + 0.35, y + 0.95, z + 0.4], [x + 0.95, y + 0.9, z + 0.4], 0.02, "#8a6a4a");
  b.bar([x + 0.95, y + 0.9, z - 0.4], [x + 0.95, y + 0.9, z + 0.4], 0.02, "#8a6a4a");
  b.bar([x + 0.3, y + 0.45, z], [x + 0.35, y, z], 0.02, "#8a6a4a");
  // The three tubs' lids through the top, each a dome with a knob.
  for (const dz of [-0.32, 0, 0.32]) {
    b.cylinder(0.14, 0.14, 0.04, [x, y + 1.12, z + dz], "#c9ccd0", undefined, 16);
    b.raw(new THREE.SphereGeometry(0.13, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).translate(x, y + 1.14, z + dz), "#d9dde2");
    b.cylinder(0.02, 0.02, 0.05, [x, y + 1.21, z + dz], "#1d1d1f", undefined, 8);
  }
  // Cones stacked in their holder; the bell on its hook.
  b.cylinder(0.05, 0.05, 0.18, [x - 0.28, y + 1.18, z + 0.5], "#c9ccd0", undefined, 10);
  for (let k = 0; k < 4; k++) b.raw(new THREE.ConeGeometry(0.035, 0.1, 10).rotateX(Math.PI).translate(x - 0.28, y + 1.29 + k * 0.025, z + 0.5), "#d9a65a");
  b.bar([x + 0.3, y + 1.1, z - 0.55], [x + 0.3, y + 1.4, z - 0.55], 0.008, "#2b2d30");
  b.raw(new THREE.ConeGeometry(0.05, 0.08, 12, 1, true).translate(x + 0.3, y + 1.36, z - 0.55), "#c9a227");
  // The umbrella: a pole, eight striped panels.
  b.bar([x - 0.25, y + 1.1, z], [x - 0.25, y + 2.25, z], 0.02, "#c9ccd0");
  return b.build();
}

function buildCanopy() {
  const b = new Builder();
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * Math.PI * 2;
    const a1 = ((k + 1) / 8) * Math.PI * 2;
    const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(CART_X - 0.25, CART_Y + 2.35, CART_Z), new THREE.Vector3(CART_X - 0.25 + Math.cos(a1) * 0.95, CART_Y + 2.02, CART_Z + Math.sin(a1) * 0.95), new THREE.Vector3(CART_X - 0.25 + Math.cos(a0) * 0.95, CART_Y + 2.02, CART_Z + Math.sin(a0) * 0.95)]);
    tri.computeVertexNormals();
    b.raw(tri, k % 2 ? "#f2efe6" : "#e94f3d");
  }
  return b.build();
}

export function Sorbetes() {
  const parts = useMemo(() => ({ cart: buildCart(), canopy: buildCanopy() }), []);
  const materials = useMemo(() => ({ solid: paint(), canopy: paint({ side: THREE.DoubleSide }), side: new THREE.MeshLambertMaterial({ map: cartSideTexture() }) }), []);
  useEffect(
    () => () => {
      parts.cart.dispose();
      parts.canopy.dispose();
      materials.solid.dispose();
      materials.canopy.dispose();
      materials.side.map?.dispose();
      materials.side.dispose();
    },
    [parts, materials]
  );
  // Mang Isko joins this world's guides, beside its own.
  useEffect(() => {
    addGuide({ id: "isko", name: ISKO.name, brain: createBrain(SORBETES_KNOWLEDGE, ISKO) });
    return () => removeGuide("isko");
  }, []);
  const selfPosition = useMemo(() => new THREE.Vector3(), []);
  const getSelfPosition = useMemo(
    () => (): [number, number, number] => {
      const vrm = getAddonAvatar(LOCAL_AVATAR);
      if (vrm) vrm.scene.getWorldPosition(selfPosition);
      return [selfPosition.x, selfPosition.y, selfPosition.z];
    },
    [selfPosition]
  );

  const nextBell = useRef(20);
  useFrame(({ clock }) => {
    // Now and then, the bell: heard from where the cart is.
    if (clock.elapsedTime > nextBell.current) {
      nextBell.current = clock.elapsedTime + 25 + Math.random() * 30;
      const [px, , pz] = getSelfPosition();
      const d = Math.hypot(px - CART_X, pz - CART_Z);
      if (d < 28) bell(d);
    }
  });

  return (
    <>
      <mesh geometry={parts.cart} material={materials.solid} castShadow receiveShadow userData={{ navIgnore: true }} />
      <mesh geometry={parts.canopy} material={materials.canopy} castShadow raycast={noRaycast} userData={{ navIgnore: true }} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[CART_X, CART_Y + 0.75, CART_Z + s * 0.556]} rotation={[0, s > 0 ? 0 : Math.PI, 0]} material={materials.side} raycast={noRaycast} userData={{ navIgnore: true }}>
          <planeGeometry args={[0.68, 0.56]} />
        </mesh>
      ))}
      <Clickable onClick={() => openMenu(true)}>
        <mesh position={[CART_X, CART_Y + 0.9, CART_Z]} visible={false} userData={{ navIgnore: true, label: L("Sorbetes: buy a scoop", "ソルベテスを買う") }}>
          <boxGeometry args={[0.9, 1.0, 1.3]} />
          <meshBasicMaterial />
        </mesh>
      </Clickable>
      <Guide
        id="isko"
        name={ISKO.name}
        role={L("sorbetes, and fish", "ソルベテスと魚")}
        avatarUrl={ISKO_LOOK}
        stops={[{ at: [CART_X - 0.75, CART_Y, CART_Z + 0.2], wait: 9999 }]}
        faceAt={[CART_X + 4, CART_Z]}
        getSelfPosition={getSelfPosition}
        temperament="jolly"
        voice="male"
        speak
        chatter={[
          { ja: "ソルベテス!冷たいソルベテスだよ!", en: "Sorbetes! Cold sorbetes!" },
          { ja: "ウベとチーズ、一緒にどう?", en: "Ube and cheese together, try it!" },
          { ja: "今日は沖でタカサゴが釣れてるよ。", en: "The fusiliers are biting past the reef today." },
          { ja: "暑いね!一すくいどう?", en: "Hot day! A scoop?" },
        ]}
      />
    </>
  );
}
