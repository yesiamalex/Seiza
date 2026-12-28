// The rakugo café's show. The teller kneels on the kōza and tells whole
// stories, a pun to warm the room first, then the tale itself: one person
// playing everyone in it, turning a little to one side for one character
// and to the other side for the next (kamishimo). He walks on to the
// debayashi, bows, tells it, bows again to laughter and applause, and the
// mekuri card by the stage turns to the next name on the bill. The show
// runs while you're in the café, and waits where it was when you leave.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import { VrmAvatar } from "../../../src/avatar/VrmAvatar";
import { AvatarAnimator } from "../../../src/avatar/AvatarAnimator";
import { buildGestureRegistry, findGesture, SEIZA_GESTURE_NAME, SIT_GESTURE_NAME } from "../../../src/avatar/gestures";
import { bubbleTexture, type Chatter } from "../../../src/guides/Guide";
import { track } from "../../../src/analytics/track";
import { SEAT_HEIGHT } from "../../../src/scene/layout";
import { canvasTexture, FONT, noRaycast } from "../../seisugbo/client/kit";
import { shopById, shopFront, YOSE } from "./nishi";
import { G } from "./plan";
import { applause, debayashi, haneDaiko, laughter } from "./sounds";

const GESTURES = buildGestureRegistry({});
const SIT = findGesture(GESTURES, SIT_GESTURE_NAME);
const SEIZA = findGesture(GESTURES, SEIZA_GESTURE_NAME);
const STILL = new THREE.Vector3();

/** One line of a story: who says it (-1 and 1 the two characters, 0 the teller himself), and whether it gets a laugh. */
interface Line extends Chatter {
  side: -1 | 0 | 1;
  laugh?: boolean;
}
interface Story {
  title: [string, string];
  lines: Line[];
}

/** The puns a teller warms the room up with, one before each story. */
const PUNS: Line[] = [
  { side: -1, ja: "隣の空き地に囲いができたってね。", en: "\"They've put a fence round the lot next door.\"" },
  { side: 1, ja: "へぇ〜。", en: "\"Hey!\" (a fence is a hei)", laugh: true },
];
const PUNS_ALONE: Line[] = [
  { side: 0, ja: "布団が吹っ飛んだ!", en: "The futon has flown off! (futon ga futtonda)", laugh: true },
  { side: 0, ja: "アルミ缶の上にあるミカン。", en: "A mikan on an aluminium can. (arumi-kan no ue ni aru mikan)", laugh: true },
  { side: 0, ja: "猫が寝転んだ。", en: "The cat lay down. (neko ga nekoronda)", laugh: true },
];

/** The bill: classic tales, told short. */
const STORIES: Story[] = [
  {
    title: ["時そば", "Toki-soba"],
    lines: [
      { side: 0, ja: "昔は夜中に、屋台のそば屋がおりまして。", en: "In the old days, soba stalls stayed open late into the night." },
      { side: -1, ja: "おい、そば屋!かけを一杯!", en: "Hey, soba man! One bowl, plain!" },
      { side: 1, ja: "へい、お待ち!", en: "Here you are, sir!" },
      { side: -1, ja: "(ずずっ)うまい!いくらだい?", en: "(slurp) Delicious! What do I owe?" },
      { side: 1, ja: "十六文で。", en: "Sixteen coins." },
      { side: -1, ja: "ひい、ふう、みい…八つ。今、何刻だい?", en: "One, two, three… eight. What hour is it?" },
      { side: 1, ja: "へい、九つで。", en: "Nine, sir." },
      { side: -1, ja: "十、十一…十六!あばよ!", en: "Ten, eleven… sixteen! Goodnight!", laugh: true },
      { side: 0, ja: "見ていた男、翌晩まねをして…", en: "A fellow watching tried it himself the next night…" },
      { side: -1, ja: "…八つ。今、何刻だい?", en: "…eight. What hour is it?" },
      { side: 1, ja: "へい、四つで。", en: "Four, sir." },
      { side: -1, ja: "五つ、六つ、七つ、八つ…", en: "Five, six, seven, eight…" },
    ],
  },
  {
    title: ["まんじゅうこわい", "Manjū kowai"],
    lines: [
      { side: 0, ja: "長屋の若い衆が、怖いものの話。", en: "The lads of the row house, talking about what scares them." },
      { side: -1, ja: "おれは蛇だね。", en: "Snakes, for me." },
      { side: 1, ja: "おれは…まんじゅうが怖い。", en: "Me… I'm scared of manjū." },
      { side: 0, ja: "面白がって、まんじゅうを山ほど放り込む。", en: "For a laugh, they throw a heap of manjū into his room." },
      { side: 1, ja: "ひゃあ、怖い怖い!(もぐもぐ)", en: "Oh no, how frightening! (munch, munch)", laugh: true },
      { side: -1, ja: "食ってやがる!本当は何が怖いんだ?", en: "He's eating them! What are you really scared of?" },
      { side: 1, ja: "今は…熱いお茶が一杯、怖い。", en: "Right now… a nice hot cup of tea." },
    ],
  },
  {
    title: ["寿限無", "Jugemu"],
    lines: [
      { side: 0, ja: "生まれた子に、めでたい言葉を全部つけた。", en: "A father gave his newborn every lucky name he could find." },
      { side: 0, ja: "寿限無寿限無五劫の擦り切れ…長久命の長助。", en: "Jugemu-Jugemu-Gokō-no-Surikire… Chōkyūmei-no-Chōsuke.", laugh: true },
      { side: 1, ja: "おばさん!寿限無寿限無…長助くんにぶたれた!", en: "Ma'am! Jugemu-Jugemu… Chōsuke hit me on the head!" },
      { side: -1, ja: "まあ!うちの寿限無寿限無五劫の擦り切れ…が?", en: "Oh dear! Our Jugemu-Jugemu-Gokō-no-Surikire… did?" },
      { side: 1, ja: "…あれ、こぶが引っ込んじゃった。", en: "…Oh. The bump's gone down." },
    ],
  },
];

const MAKURA: Line = { side: 0, ja: "えー、毎度ばかばかしいお笑いを一席。", en: "Well, here's another silly little story for you." };

/** How long a line stays up: long enough to read both languages. */
const lineSeconds = (l: Line) => Math.min(6.5, Math.max(3.6, 1.6 + l.en.length / 17));
/** The parts of a show, in seconds: between stories, the walk-on, the bows, the laugh at the end. */
const SHOW = { between: 10, walkOn: 3.2, bow: 1.4, curtain: 3.6 };
/** How far he turns for each side's character, and how deep he bows. */
const TURN = 0.42;
const BOW = 0.42;

type Step = { kind: "wait" } | { kind: "walkOn" } | { kind: "bow" } | { kind: "line"; line: Line } | { kind: "curtain" };

/** A story's whole programme: the walk-on, a bow, the makura and a pun, the tale, the curtain. */
function programme(story: Story, n: number): { step: Step; seconds: number }[] {
  const pun = n % 2 === 0 ? PUNS : [PUNS_ALONE[Math.floor(n / 2) % PUNS_ALONE.length]];
  const lines = [MAKURA, ...pun, ...story.lines];
  return [
    { step: { kind: "wait" }, seconds: SHOW.between },
    { step: { kind: "walkOn" }, seconds: SHOW.walkOn },
    { step: { kind: "bow" }, seconds: SHOW.bow },
    ...lines.map((line) => ({ step: { kind: "line" as const, line }, seconds: lineSeconds(line) })),
    { step: { kind: "curtain" }, seconds: SHOW.curtain },
  ];
}

/** The mekuri card: the story's name, read downwards, its romaji under it. */
function mekuriTexture(story: Story) {
  return canvasTexture(160, 384, (ctx, w, h) => {
    ctx.fillStyle = "#f6f0e2";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#2a2420";
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    const chars = [...story.title[0]];
    const size = Math.min(78, 300 / chars.length);
    ctx.fillStyle = "#1d1a17";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${size}px ${FONT}`;
    chars.forEach((c, i) => ctx.fillText(c, w / 2, 24 + size * (i + 0.5), w - 20));
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText(story.title[1], w / 2, h - 24, w - 16);
  });
}

/** A speech bubble over someone's head, shown and faded by its owner. */
function useBubble() {
  const material = useMemo(() => new THREE.SpriteMaterial({ depthWrite: false, transparent: true, opacity: 0 }), []);
  useEffect(
    () => () => {
      material.map?.dispose();
      material.dispose();
    },
    [material]
  );
  const show = (line: Chatter | null) => {
    material.map?.dispose();
    material.map = line ? bubbleTexture(line) : null;
    material.needsUpdate = true;
  };
  return { material, show };
}

/** Someone in the audience: seated, facing the stage, laughing when it's funny. */
function Listener({ avatar, at, laugh }: { avatar: string; at: [number, number]; laugh: React.MutableRefObject<number> }) {
  const [vrm, setVrm] = useState<VRM | null>(null);
  const body = useRef<THREE.Group>(null);
  const sprite = useRef<THREE.Sprite>(null);
  const bubble = useBubble();
  const seed = useMemo(() => Math.random() * 10, []);
  const shown = useRef(false);
  useFrame(({ clock }) => {
    const l = laugh.current;
    if (l > 0 && !shown.current) bubble.show({ ja: Math.random() < 0.5 ? "ははは!" : "あははは!", en: "(laughing)" });
    shown.current = l > 0;
    if (sprite.current) {
      sprite.current.visible = l > 0;
      bubble.material.opacity = Math.min(1, l * 3);
    }
    // Shoulders shaking with it.
    if (body.current) body.current.position.y = l > 0 ? Math.abs(Math.sin(clock.elapsedTime * 11 + seed)) * 0.025 * Math.min(1, l * 2) : 0;
  });
  return (
    <group position={[at[0], G + 0.4 - SEAT_HEIGHT, at[1]]} rotation={[0, Math.PI, 0]}>
      <group ref={body}>
        <VrmAvatar url={avatar} onLoaded={setVrm} updateEvery={() => 2} />
        <AvatarAnimator vrm={vrm} updateEvery={() => 2} getPosition={() => STILL} posture={SIT} gesture={null} gestureSeq={0} />
      </group>
      <sprite ref={sprite} material={bubble.material} position={[0, 1.55, 0]} scale={[0.8, 0.21, 1]} visible={false} raycast={noRaycast} userData={{ navIgnore: true }} />
    </group>
  );
}

/** The fan, closed: a teller's one prop. */
function fanGeometry() {
  return new THREE.BoxGeometry(0.022, 0.24, 0.014).translate(0, 0.08, 0);
}

export function Rakugo({ teller, listeners, getSelfPosition }: { teller: string; listeners: string[]; getSelfPosition: () => [number, number, number] }) {
  const yose = shopById("yose");
  const f = shopFront(yose);
  const st = YOSE.stage;
  const [vrm, setVrm] = useState<VRM | null>(null);
  const turn = useRef<THREE.Group>(null);
  const bow = useRef<THREE.Group>(null);
  const sprite = useRef<THREE.Sprite>(null);
  const bubble = useBubble();
  const laugh = useRef(0);
  const [storyIndex, setStoryIndex] = useState(0);
  const show = useRef({ n: 0, steps: programme(STORIES[0], 0), at: 0, left: SHOW.between * 0.4, yaw: 0, pitch: 0 });
  const card = useMemo(() => mekuriTexture(STORIES[storyIndex]), [storyIndex]);
  useEffect(() => () => card.dispose(), [card]);
  const fan = useMemo(() => new THREE.Mesh(fanGeometry(), new THREE.MeshLambertMaterial({ color: "#2a2420" })), []);
  // The fan in the right hand, resting closed on the lap.
  useEffect(() => {
    const hand = vrm?.humanoid.getNormalizedBoneNode("rightHand");
    if (!hand) return;
    hand.add(fan);
    fan.position.set(-0.07, 0, 0.03);
    fan.rotation.set(0, 0, Math.PI / 2);
    return () => {
      hand.remove(fan);
    };
  }, [vrm, fan]);
  useEffect(
    () => () => {
      fan.geometry.dispose();
      (fan.material as THREE.Material).dispose();
    },
    [fan]
  );

  const distance = () => {
    const [x, , z] = getSelfPosition();
    return Math.hypot(x - YOSE.teller[0], z - YOSE.teller[1]);
  };
  /** Starts a step: its sound, its bubble, its laugh. */
  const begin = (step: Step) => {
    const d = distance();
    bubble.show(step.kind === "line" ? step.line : null);
    if (step.kind === "walkOn") debayashi(d);
    if (step.kind === "curtain") {
      laugh.current = 2.4;
      laughter(d, 4);
      applause(d);
      haneDaiko(d + 2);
      track("rakugo.heard", "Heard a whole rakugo story");
    }
  };
  const endLine = (step: Step) => {
    if (step.kind === "line" && step.line.laugh) {
      laugh.current = 1.4;
      laughter(distance(), 2);
    }
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const s = show.current;
    laugh.current = Math.max(0, laugh.current - dt);
    // The show runs while you're in the café, and waits for you otherwise.
    const [x, , z] = getSelfPosition();
    const inside = (x > yose.x0 && x < yose.x1 && z > f.z0 && z < f.z1);
    if (inside) {
      s.left -= dt;
      if (s.left <= 0) {
        endLine(s.steps[s.at].step);
        s.at++;
        if (s.at >= s.steps.length) {
          s.n++;
          const next = s.n % STORIES.length;
          s.steps = programme(STORIES[next], s.n);
          s.at = 0;
          setStoryIndex(next);
        }
        s.left = s.steps[s.at].seconds;
        begin(s.steps[s.at].step);
      }
    }
    const step = s.steps[s.at].step;
    const done = s.steps[s.at].seconds - s.left;
    // Turned to whoever is speaking; bowed, hands to the floor, at the start and the end.
    const yaw = step.kind === "line" ? -step.line.side * TURN : 0;
    const bowing = step.kind === "bow" || (step.kind === "curtain" && done < 2.2);
    s.yaw += (yaw - s.yaw) * Math.min(1, dt * 6);
    s.pitch += ((bowing ? -BOW : 0) - s.pitch) * Math.min(1, dt * 4);
    if (turn.current) turn.current.rotation.y = s.yaw;
    if (bow.current) bow.current.rotation.x = s.pitch;
    // The bubble: up for a line, faded in and out at its ends.
    const showing = step.kind === "line" && inside;
    if (sprite.current) sprite.current.visible = showing;
    if (showing) bubble.material.opacity = Math.min(1, done / 0.25, s.left / 0.35);
  });

  const stand: [number, number, number] = [st.x1 + 0.25, G + 0.78, st.z0 + 0.3 - 0.045];
  return (
    <>
      <group position={[YOSE.teller[0], G + 0.68, YOSE.teller[1]]}>
        <group ref={turn}>
          <group ref={bow}>
            <VrmAvatar url={teller} onLoaded={setVrm} updateEvery={() => 2} />
            <AvatarAnimator vrm={vrm} updateEvery={() => 2} getPosition={() => STILL} posture={SEIZA} gesture={null} gestureSeq={0} />
          </group>
        </group>
        <sprite ref={sprite} material={bubble.material} position={[0, 1.65, 0]} scale={[1.6, 0.41, 1]} visible={false} raycast={noRaycast} userData={{ navIgnore: true }} />
      </group>
      {/* The mekuri: the name of the story on now, or next. */}
      <mesh position={stand} rotation={[0, Math.PI, 0]} raycast={noRaycast} userData={{ navIgnore: true }}>
        <planeGeometry args={[0.36, 0.86]} />
        <meshLambertMaterial map={card} side={THREE.DoubleSide} />
      </mesh>
      {YOSE.taken.map(([row, col], i) => (
        <Listener key={i} avatar={listeners[i % listeners.length]} at={[YOSE.cols[col], YOSE.rows[row]]} laugh={laugh} />
      ))}
    </>
  );
}
