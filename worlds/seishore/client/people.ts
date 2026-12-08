// Seishore's people: who they are, how they look (designed avatars, built
// in code, so there's nothing to download), where they spend their day,
// and what they say now and then (Japanese, with English under it). What
// they know is the same for all of them (knowledge.ts), each in their own
// voice. Lightweight: no language model, the guides' own small retriever,
// answering from what's written here.
import type { Persona } from "../../../src/guides/brain";
import type { Chatter } from "../../../src/guides/Guide";
import type { Stop } from "../../../src/guides/route";
import { encodeAvatarSpec, type AvatarSpec } from "../../../src/avatar/designer/avatarSpec";
import { at, G, type Node } from "./plan";
import { STAFF } from "./nishi";
import type { Stance } from "../../../src/guides/stance";
import { FLOOR_Y, PA_DESK, SEINA, STAGE_Y } from "./livehouse";

export interface Townsperson {
  id: string;
  name: string;
  role: string;
  persona: Persona;
  avatar: string;
  stops: Stop[];
  /** Metres a second on their round: a stroll is about 1. */
  speed: number;
  faceAt?: [number, number];
  chatter: Chatter[];
}

const look = (spec: Partial<AvatarSpec>): string =>
  encodeAvatarSpec({
    skin: "#eec1a0",
    hairStyle: "short",
    hairColor: "#1f1a17",
    eyeColor: "#2e2118",
    top: "tshirt",
    topColor: "#4f8fc9",
    bottom: "pants",
    bottomColor: "#2f3b52",
    shoeColor: "#f2f0eb",
    accessories: [],
    accessoryColor: "#1f1f1f",
    height: 1,
    build: 1,
    shoulders: 1,
    waist: 0.9,
    ...spec,
  });

const round = (...stops: [Node, number][]): Stop[] => stops.map(([node, wait]) => ({ at: at(node), wait }));

const INVITE = "Ask me about the town, the konbini, the sea, the shrine, or how to say something in Japanese.";
const INVITE_JA = "町のこと、コンビニ、海、神社、日本語の言い方、何でも聞いてね。";

export const PEOPLE: Townsperson[] = [
  {
    id: "haruka",
    name: "Haruka",
    role: "clerk",
    persona: {
      name: "Haruka",
      nameJa: "はるか",
      self: "I'm Haruka. I work the counter at Umi Mart, the konbini on the corner, mostly evenings, while I study. Everyone in town comes through here sooner or later.",
      selfJa: "はるかです。角のコンビニ「うみマート」で、だいたい夜、レジに立っています。大学に通いながらね。町の人はみんな、いつかはここに来ますよ。",
      invite: INVITE,
      inviteJa: INVITE_JA,
    },
    avatar: look({ hairStyle: "ponytail", hairColor: "#3a2a20", top: "longsleeve", topColor: "#2bb3a3", bottom: "pants", bottomColor: "#1d2433", accessories: ["cap"], accessoryColor: "#2bb3a3", height: 0.95, build: 0.92, shoulders: 0.88, waist: 0.8 }),
    stops: round(["clerk", 600]),
    speed: 0.8,
    faceAt: [19.4, 53.5],
    chatter: [
      { ja: "いらっしゃいませー!", en: "Welcome in!" },
      { ja: "温めますか?", en: "Shall I heat that up for you?" },
      { ja: "袋はご利用ですか?", en: "Would you like a bag?" },
      { ja: "ありがとうございましたー!", en: "Thank you very much!" },
    ],
  },
  {
    id: "mio",
    name: "Mio",
    role: "café",
    persona: {
      name: "Mio",
      nameJa: "美緒",
      self: "I'm Mio. I run Shiosai, the little café on the street: shiosai means the sound of the waves. Coffee, and a shirasu bowl when the boats bring it in.",
      selfJa: "美緒です。通りの小さなカフェ「潮騒」をやっています。潮騒は波の音のこと。コーヒーと、船がしらすを揚げた日はしらす丼をどうぞ。",
      invite: INVITE,
      inviteJa: INVITE_JA,
    },
    avatar: look({ hairStyle: "bob", hairColor: "#4a2f22", top: "blazer", topColor: "#e8c37a", bottom: "skirt", bottomColor: "#3d7a5a", accessories: ["glasses"], accessoryColor: "#4a2f22", height: 0.97, build: 0.95, shoulders: 0.9, waist: 0.82 }),
    stops: round(["barista", 600]),
    faceAt: [4.3, 53.5],
    speed: 0.8,
    chatter: [
      { ja: "いらっしゃいませ、どうぞ!", en: "Welcome, come on in!" },
      { ja: "今日のおすすめはしらす丼です。", en: "Today's special is a whitebait rice bowl." },
      { ja: "コーヒー、いかがですか?", en: "How about a coffee?" },
      { ja: "海、きれいでしょう?", en: "Lovely, the sea, isn't it?" },
    ],
  },
  {
    id: "genji",
    name: "Genji-san",
    role: "fisherman",
    persona: {
      name: "Genji-san",
      nameJa: "源さん",
      self: "Genji. Been fishing off this beach fifty years: shirasu mostly, the little whitebait the Shonan coast is known for. Up before the sun, done by noon.",
      selfJa: "源だよ。この浜で五十年、漁をしてる。だいたいしらすだな、湘南名物の小さいやつ。日の出前に出て、昼には終わりだ。",
      invite: "Ask me about the sea, the fish, or the town. I'll tell you what I know.",
      inviteJa: "海のこと、魚のこと、町のこと、知ってることなら話すよ。",
    },
    avatar: look({ skin: "#d9a07a", hairStyle: "buzz", hairColor: "#e7e2dc", top: "longsleeve", topColor: "#2f3b52", bottom: "pants", bottomColor: "#6b6f78", shoeColor: "#1f1f1f", accessories: ["cap"], accessoryColor: "#f2f0eb", height: 0.94, build: 1.05, shoulders: 1.05, waist: 1.05 }),
    stops: round(["boats", 300], ["shoreline", 40]),
    speed: 0.6,
    faceAt: [44, 50],
    chatter: [
      { ja: "今日は波が穏やかだねえ。", en: "The sea's calm today." },
      { ja: "しらす、食べたことあるかい?", en: "Ever had shirasu?" },
      { ja: "朝が一番いい時間だよ。", en: "Morning's the best time of day." },
      { ja: "とんびに気をつけな、食べ物取られるぞ。", en: "Mind the kites: they'll take your food." },
    ],
  },
  {
    id: "kaito",
    name: "Kaito",
    role: "surfer",
    persona: {
      name: "Kaito",
      nameJa: "海斗",
      self: "Kaito! I work at Kaze Surf and I'm in the water most mornings. Winter's the best: the beach is empty and the swell's good.",
      selfJa: "海斗です!「風サーフ」で働いてて、朝はだいたい海にいます。冬が最高。ビーチはすいてるし、波もいい。",
      invite: INVITE,
      inviteJa: INVITE_JA,
    },
    avatar: look({ skin: "#b87a55", hairStyle: "short", hairColor: "#8a5a33", top: "hoodie", topColor: "#1d2433", bottom: "shorts", bottomColor: "#4f8fc9", shoeColor: "#1f1f1f", height: 1.05, build: 1.02, shoulders: 1.1, waist: 0.88 }),
    stops: round(["surf", 60], ["laneEast", 0], ["rail", 0], ["crossing", 0], ["gapLand", 0], ["wallGap", 0], ["beach", 90], ["wallGap", 0], ["gapLand", 0], ["crossing", 0], ["rail", 0], ["laneEast", 0]),
    speed: 1.05,
    chatter: [
      { ja: "いい波来てるよ!", en: "Good waves coming in!" },
      { ja: "冬の海はすいてて最高。", en: "The sea in winter: empty, and the best." },
      { ja: "ウェットスーツは五ミリね。", en: "A five-millimetre wetsuit, mind." },
    ],
  },
  {
    id: "sato",
    name: "Satō-san",
    role: "neighbour",
    persona: {
      name: "Satō-san",
      nameJa: "佐藤さん",
      self: "I'm Satō. I've lived on this street all my life, and I look after the little shrine up by the meadow: I sweep it every morning.",
      selfJa: "佐藤です。ずっとこの通りに住んでいて、原っぱの上の小さな神社のお世話をしているの。毎朝お掃除してるのよ。",
      invite: "Ask me about the shrine, the town, or anything you like, dear.",
      inviteJa: "神社のこと、町のこと、何でも聞いてちょうだい。",
    },
    avatar: look({ skin: "#f6d7c3", hairStyle: "bun", hairColor: "#e7e2dc", top: "longsleeve", topColor: "#8c2f39", bottom: "skirt", bottomColor: "#2f3b52", shoeColor: "#6b6f78", height: 0.9, build: 0.95, shoulders: 0.88, waist: 0.98 }),
    stops: round(["shrine", 120], ["torii", 0], ["camp", 0], ["laneWest", 0], ["arrive", 0], ["dinerDoor", 0], ["cafe", 40], ["dinerDoor", 0], ["arrive", 0], ["laneWest", 0], ["camp", 0], ["torii", 0]),
    speed: 0.6,
    chatter: [
      { ja: "こんにちは、いいお天気ですね。", en: "Hello, lovely weather today." },
      { ja: "神社にお参りしていってね。", en: "Do pay a visit at the shrine." },
      { ja: "気をつけてね。", en: "Take care, now." },
      { ja: "風鈴の音、涼しいでしょう。", en: "The wind chimes: a cool sound, isn't it?" },
    ],
  },
  {
    id: "yuto",
    name: "Yūto",
    role: "student",
    persona: {
      name: "Yūto",
      nameJa: "悠斗",
      self: "Yūto, second year at the high school up the hill. After club practice I always get something at the konbini and eat it on the sea wall.",
      selfJa: "悠斗です。丘の上の高校の二年。部活のあとは、いつもコンビニで何か買って、堤防で食べるんだ。",
      invite: INVITE,
      inviteJa: INVITE_JA,
    },
    avatar: look({ hairStyle: "short", hairColor: "#1f1a17", top: "blazer", topColor: "#1d2433", bottom: "pants", bottomColor: "#1d2433", accessories: ["tie", "headphones"], accessoryColor: "#8c2f39", height: 1.02, build: 0.95, shoulders: 0.98, waist: 0.85 }),
    stops: round(
      ["arrive", 30],
      ["dinerDoor", 0],
      ["cafe", 0],
      ["cafeDoor", 0],
      ["laneMid", 0],
      ["fish", 0],
      ["konbiniDoor", 0],
      ["konbiniIn", 12],
      ["konbiniDoor", 0],
      ["laneEast", 0],
      ["rail", 0],
      ["crossing", 0],
      ["gapLand", 0],
      ["promenadeSouth", 40],
      ["gapLand", 0],
      ["crossing", 0],
      ["rail", 0],
      ["laneEast", 0],
      ["konbiniDoor", 0],
      ["fish", 0],
      ["laneMid", 0],
      ["cafeDoor", 0],
      ["cafe", 0],
      ["dinerDoor", 0]
    ),
    speed: 1.1,
    chatter: [
      { ja: "やばい、遅れる!", en: "Oh no, I'll be late!" },
      { ja: "部活のあとのアイス、最高。", en: "Ice cream after practice: the best." },
      { ja: "電車、何分だっけ?", en: "What time's the train again?" },
    ],
  },
];

// --- the chef, and people who are just here ---------------------------------------------

/** The family restaurant's chef, at the pass: someone you can talk to. */
export const CHEF: Townsperson = {
  id: "chef",
  name: "Takeda-san",
  role: "chef",
  persona: {
    name: "Takeda-san",
    nameJa: "武田さん",
    self: "Takeda, the cook at Hama Kitchen. Family restaurants are for everyone: kids, students doing homework over the drink bar, grandparents after the shrine. Today's set is horse mackerel, fried.",
    selfJa: "はまキッチンの料理長、武田です。ファミレスはみんなのもの。子どもも、ドリンクバーで宿題する学生も、お参り帰りのおじいちゃんおばあちゃんも。今日の定食はアジフライですよ。",
    invite: "Ask me about the food, the town, or anything you like.",
    inviteJa: "料理のこと、町のこと、何でもどうぞ。",
  },
  avatar: look({ skin: "#e8b590", hairStyle: "buzz", hairColor: "#1f1a17", top: "longsleeve", topColor: "#f2f0eb", bottom: "pants", bottomColor: "#1f1f1f", shoeColor: "#1f1f1f", accessories: ["cap"], accessoryColor: "#f2f0eb", height: 1.0, build: 1.08, shoulders: 1.06, waist: 1.05 }),
  stops: round(["chef", 600]),
  speed: 0.8,
  faceAt: [4.6, 57.5],
  chatter: [
    { ja: "へい、いらっしゃい!", en: "Hey, welcome in!" },
    { ja: "アジフライ定食、あがり!", en: "Horse mackerel set, up!" },
    { ja: "熱いから気をつけてね。", en: "Careful, it's hot." },
  ],
};

export interface Extra {
  avatar: string;
  chatter?: Chatter[];
}

/** Customers, at the seats plan.ts keeps for them (CUSTOMER_SEATS). */
export const CUSTOMERS: Record<string, Extra> = {
  "seishore-cafe-0-w": {
    avatar: look({ hairStyle: "long", hairColor: "#4a2f22", top: "longsleeve", topColor: "#e8c37a", bottom: "skirt", bottomColor: "#2f3b52", accessories: ["glasses"], height: 0.96, build: 0.92, shoulders: 0.88, waist: 0.8 }),
    chatter: [
      { ja: "このコーヒー、おいしい。", en: "This coffee's good." },
      { ja: "窓から海が見えるの、いいね。", en: "Nice, seeing the sea from the window." },
    ],
  },
  "seishore-diner-0-n": {
    avatar: look({ skin: "#d9a07a", hairStyle: "short", hairColor: "#1f1a17", top: "hoodie", topColor: "#3d7a5a", height: 1.0 }),
    chatter: [
      { ja: "ドリンクバー行ってくる。", en: "I'm going to the drink bar." },
      { ja: "宿題、あと少し…", en: "Homework, nearly done…" },
    ],
  },
  "seishore-diner-1-s": { avatar: look({ hairStyle: "bun", hairColor: "#e7e2dc", top: "longsleeve", topColor: "#8c2f39", bottom: "skirt", height: 0.9, waist: 1.0 }) },
  "seishore-diner-1-n": {
    avatar: look({ hairStyle: "buzz", hairColor: "#e7e2dc", top: "blazer", topColor: "#6b6f78", height: 0.95, build: 1.02, waist: 1.02 }),
    chatter: [{ ja: "お参りのあとはここに限る。", en: "After the shrine, it has to be here." }],
  },
  "seishore-diner-2-s": {
    avatar: look({ hairStyle: "ponytail", hairColor: "#8a5a33", top: "tshirt", topColor: "#e993b8", bottom: "shorts", height: 0.9, build: 0.9 }),
    chatter: [{ ja: "おいしい!", en: "Delicious!" }],
  },
};

/** The drivers, in uniform and cap; and passengers along for the ride. */
export const DRIVER = look({ hairStyle: "short", hairColor: "#1f1a17", top: "blazer", topColor: "#1d2433", bottom: "pants", bottomColor: "#1d2433", shoeColor: "#1f1f1f", accessories: ["cap", "tie"], accessoryColor: "#1d2433" });
export const PASSENGERS = [
  look({ hairStyle: "bob", hairColor: "#1f1a17", top: "blazer", topColor: "#2f3b52", bottom: "skirt", bottomColor: "#2f3b52", accessories: ["tie"], accessoryColor: "#8c2f39", height: 0.95, build: 0.92 }),
  look({ hairStyle: "none", top: "longsleeve", topColor: "#6b6f78", bottom: "pants", accessories: ["glasses"], height: 0.98, build: 1.04, waist: 1.08 }),
  look({ skin: "#b87a55", hairStyle: "short", hairColor: "#8a5a33", top: "hoodie", topColor: "#4f8fc9", bottom: "shorts", height: 1.04 }),
];

// --- Nishi-machi ---------------------------------------------------------------------------

/** Nishi-machi's people: Mika, who walks her shiba, Kuro, round Nishi park (NishiScene.tsx draws the dog). */
export const NISHI_PEOPLE: Townsperson[] = [
  {
    id: "mika",
    name: "Mika",
    role: "dog walker",
    persona: {
      name: "Mika",
      nameJa: "美香",
      self: "I'm Mika, and this is Kuro, my shiba. We walk round Nishi park twice a day. Kuro knows every bench, and SeaBurger's back door.",
      selfJa: "美香です。この子は柴犬のクロ。西公園を一日二回お散歩するの。クロはベンチを全部覚えてて、シーバーガーの裏口もね。",
      invite: "Ask me about Nishi-machi: the shops, the loop bus, the rakugo café, or the dojo.",
      inviteJa: "西町のこと、お店、循環バス、寄席カフェ、道場のこと、聞いてね。",
    },
    avatar: look({ skin: "#f6d7c3", hairStyle: "ponytail", hairColor: "#4a2f22", top: "hoodie", topColor: "#e8c37a", bottom: "pants", bottomColor: "#3d7a5a", shoeColor: "#f2f0eb", accessories: ["cap"], accessoryColor: "#d97b3f", height: 0.97, build: 0.94, shoulders: 0.92, waist: 0.85 }),
    // Along the park's gravel path, and back (the ground there is OUTER_GROUND_Y).
    stops: [
      { at: [-58, G, 41.5], wait: 25 },
      { at: [-47, G, 41.5], wait: 8 },
      { at: [-36, G, 41.5], wait: 30 },
      { at: [-47, G, 41.5], wait: 8 },
    ],
    speed: 0.8,
    chatter: [
      { ja: "クロ、待って〜!", en: "Kuro, wait for me!" },
      { ja: "よしよし、いい子ね。", en: "There, there, good dog." },
      { ja: "触ってもいいよ。おとなしいから。", en: "You can pet him. He's gentle." },
      { ja: "落語カフェ、今日は満員かな。", en: "I wonder if the rakugo café's full today." },
    ],
  },
];

/** Someone who works behind a counter: there all day, facing the customers. */
const behind = (spot: { at: [number, number]; face: [number, number]; y?: number }): Pick<Townsperson, "stops" | "faceAt" | "speed"> => ({
  stops: [{ at: [spot.at[0], spot.y ?? G, spot.at[1]], wait: 600 }],
  faceAt: spot.face,
  speed: 0.6,
});
const NISHI_INVITE = "Ask me about Nishi-machi, the shops, or anything you like.";
const NISHI_INVITE_JA = "西町のこと、お店のこと、何でも聞いてね。";

NISHI_PEOPLE.push(
  {
    id: "seina",
    name: "Seina-san",
    role: "runs Seilter",
    persona: {
      name: "Seina-san",
      nameJa: "セイナさん",
      self: "Seina. I run Seilter, the live house down the stairs across from the lantern alley. Bands most nights. No show, the stage is open, so if you're going to play, play. I pour the drinks too. Don't make it weird.",
      selfJa: "セイナ。横丁の向かい、階段降りたとこのライブハウス「セイルター」をやってる。ほぼ毎晩ライブ。ない日はステージ開放だから、弾くなら弾けば。ドリンクも私。…別に、見てるわけじゃないから。",
      invite: "Ask me about the live house, the bands, or how a gig night goes.",
      inviteJa: "ライブハウスのこと、バンドのこと、ライブの日の流れ、何でも聞いて。",
    },
    // A live house owner of the cool, unbothered kind: tall and slim, long
    // straight golden hair, a little of it tied up at the side, fair, in black from top to boots; blunt, and
    // kinder than she lets on.
    avatar: look({ skin: "#f8e0cf", hairStyle: "sidetail", hairColor: "#f0cf6a", eyeColor: "#8c2f39", top: "longsleeve", topColor: "#17171a", bottom: "pants", bottomColor: "#22252e", shoeColor: "#111113", accessories: ["tuft"], height: 1.1, build: 0.88, shoulders: 0.94, waist: 0.84 }),
    ...behind(SEINA),
    chatter: [
      { ja: "…いらっしゃい。ドリンク代、600円。", en: "...Hey. Drink's 600 yen." },
      { ja: "今夜のトリ、悪くない。最後までいれば。", en: "Tonight's headliner isn't bad. Stay till the end, if you want." },
      { ja: "ステージ空いてるけど。弾かないの?", en: "Stage is free. You're not going to play?" },
      { ja: "前の方、詰めて。後ろの子が見えないでしょ。", en: "Squeeze up at the front. The ones at the back can't see." },
      { ja: "初ライブ?緊張してるのは音でバレるよ。…ま、それも込みでいいんだけど。", en: "First gig? Nerves show in the sound. ...That's part of it, though." },
      { ja: "別に応援してるとかじゃないから。", en: "It's not like I'm rooting for you or anything." },
    ],
  },
  // The rest of Seilter's regulars, all its own: the sound engineer, the
  // house band (Seisoku Band, 星束バンド: "a bundle of stars"), and a
  // touring bassist who's always had one too many.
  {
    id: "pa",
    name: "PA-san",
    role: "sound, Seilter",
    persona: {
      name: "PA-san",
      nameJa: "PAさん",
      self: "Everyone calls me PA-san. I do the sound at Seilter: the mixing desk, the monitors, the lights. If the vocals are buried, that's on me. If the guitar's too loud, that's on the guitarist.",
      selfJa: "みんなPAさんって呼ぶ。セイルターの音響担当。卓、モニター、照明。ボーカルが埋もれたら私のせい。ギターがでかすぎたら、ギターのせい。",
      invite: "Ask me about sound checks, monitors, or how to sound good in a small room.",
      inviteJa: "リハのこと、モニターのこと、小さいハコでいい音を出すコツ、何でも。",
    },
    // Sleepy-eyed, long dark hair over one eye, all black, the headphones always on.
    avatar: look({ skin: "#f1d3bf", hairStyle: "hime", hairColor: "#24202a", eyeColor: "#222222", top: "hoodie", topColor: "#1c1c20", bottom: "pants", bottomColor: "#1c1c20", shoeColor: "#111113", accessories: ["headphones", "earrings"], accessoryColor: "#3a3d42", height: 1.02, build: 0.9, shoulders: 0.9, waist: 0.84 }),
    // At the desk, then round its north end (never through it) up to the
    // stage's front to check a monitor, and back the same way.
    stops: [
      { at: [PA_DESK.x1 + 0.4, FLOOR_Y, (PA_DESK.z0 + PA_DESK.z1) / 2], wait: 90 },
      { at: [PA_DESK.x1 + 0.4, FLOOR_Y, PA_DESK.z1 + 0.45], wait: 0 },
      { at: [PA_DESK.x0 - 0.5, FLOOR_Y, PA_DESK.z1 + 0.45], wait: 0 },
      { at: [-58.6, FLOOR_Y, 88.1], wait: 15 },
      { at: [-58.6, FLOOR_Y, 85.3], wait: 20 },
      { at: [-58.6, FLOOR_Y, 88.1], wait: 0 },
      { at: [PA_DESK.x0 - 0.5, FLOOR_Y, PA_DESK.z1 + 0.45], wait: 0 },
      { at: [PA_DESK.x1 + 0.4, FLOOR_Y, PA_DESK.z1 + 0.45], wait: 0 },
    ],
    speed: 0.6,
    chatter: [
      { ja: "…チェック、ワン、ツー。もう少しモニター上げる?", en: "...Check, one, two. Want a bit more in the monitor?" },
      { ja: "リハは時間厳守で。", en: "Sound check runs to the minute." },
      { ja: "音作りは、足すより引く。", en: "Good sound is more taking away than adding." },
      { ja: "照明、次の曲で青にするね。", en: "I'll go blue on the lights for the next song." },
    ],
  },
  {
    id: "hikari",
    name: "Hikari",
    role: "drums",
    persona: {
      name: "Hikari",
      nameJa: "ヒカリ",
      self: "Hikari! I play drums in Seisoku Band, Seilter's house band. I'm the one who keeps everybody together, and books the rehearsals, and reminds everyone about the rehearsals.",
      selfJa: "ヒカリです!セイルターのハウスバンド、星束バンドでドラム叩いてます。みんなをまとめるのと、リハの予約と、リハのリマインドが私の係!",
      invite: "Ask me about the band, starting one, or our next gig!",
      inviteJa: "バンドのこと、バンドの始め方、次のライブのこと、何でも聞いて!",
    },
    avatar: look({ skin: "#f4d2bb", hairStyle: "sidetail", hairColor: "#e9c46a", eyeColor: "#7a5230", top: "tshirt", topColor: "#f2f0eb", bottom: "shorts", bottomColor: "#2f3b52", shoeColor: "#e8c37a", accessories: ["ribbon", "tuft"], accessoryColor: "#c8302b", height: 0.93, build: 0.94, shoulders: 0.9, waist: 0.84 }),
    // Round the stage, by her kit, never off it for long.
    stops: [
      { at: [-61.3, STAGE_Y, 87.5], wait: 60 },
      { at: [-60.3, STAGE_Y, 85.4], wait: 15 },
      { at: [-60.3, STAGE_Y, 88.1], wait: 20 },
    ],
    speed: 0.7,
    chatter: [
      { ja: "星束バンド、次のライブは来週!来てね!", en: "Seisoku Band plays next week! Come!" },
      { ja: "ミチちゃん、こっち向いて〜!", en: "Michi, face the crowd this time!" },
      { ja: "ワン、ツー、スリー、フォー!", en: "One, two, three, four!" },
      { ja: "バンドって、一人じゃできないからいいんだよね。", en: "That's the best thing about a band: you can't do it alone." },
    ],
  },
  {
    id: "michi",
    name: "Michi",
    role: "lead guitar",
    persona: {
      name: "Michi",
      nameJa: "ミチ",
      self: "M-Michi. Lead guitar. Seisoku Band. I practise a lot. Like, a lot. Talking is... harder than solos.",
      selfJa: "み、ミチです…。ギター…星束バンドの。練習は、いっぱいしてます。いっぱい。話すのは…ソロより難しい…。",
      invite: "You can ask about guitar. Guitar is fine. Guitar is safe.",
      inviteJa: "ギターのことなら…聞いてください。ギターなら…大丈夫です。",
    },
    // Shy: by the amp, facing it, not the room; now and then out along the
    // stage's front, then round behind the keys to the mango box in the corner.
    avatar: look({ skin: "#f6d7c3", hairStyle: "long", hairColor: "#b9a3d6", eyeColor: "#3e6fb0", top: "hoodie", topColor: "#8f8fa8", bottom: "skirt", bottomColor: "#2f2f33", shoeColor: "#f2f0eb", accessories: ["hairclip"], accessoryColor: "#3e6fb0", height: 0.95, build: 0.9, shoulders: 0.86, waist: 0.82 }),
    stops: [
      { at: [-62.85, STAGE_Y, 87.9], wait: 60 },
      { at: [-60.4, STAGE_Y, 87.6], wait: 8 },
      { at: [-60.4, STAGE_Y, 85.4], wait: 1 },
      { at: [-62.2, STAGE_Y, 85.4], wait: 1 },
      { at: [-62.7, STAGE_Y, 84.6], wait: 50 },
      { at: [-62.2, STAGE_Y, 85.4], wait: 1 },
      { at: [-60.4, STAGE_Y, 85.4], wait: 1 },
      { at: [-60.4, STAGE_Y, 87.6], wait: 1 },
    ],
    speed: 0.5,
    chatter: [
      { ja: "…(チューニング中)", en: "...(tuning, very quietly)" },
      { ja: "ひっ…!あ、お客さん…。", en: "Eep...! Oh. A, a customer..." },
      { ja: "アンプの方が、話しやすい…。", en: "The amp is easier to talk to..." },
      { ja: "ソロ、ちゃんと前で弾けたら…いいな…。", en: "Maybe one day I'll play the solo facing forward..." },
      { ja: "この箱…落ち着く…。", en: "This box... is very calming..." },
    ],
  },
  {
    id: "sora",
    name: "Sora",
    role: "bass",
    persona: {
      name: "Sora",
      nameJa: "ソラ",
      self: "Sora. Bass. Seisoku Band. I like low notes, old records and not paying for lunch.",
      selfJa: "ソラ。ベース。星束バンド。好きなのは低音と古いレコードと、おごってもらうお昼。",
      invite: "Ask about bass. Or lend me 500 yen.",
      inviteJa: "ベースのこと聞いて。あと500円貸して。",
    },
    avatar: look({ skin: "#f2d6c4", hairStyle: "shaggy", hairColor: "#4d6fbf", eyeColor: "#c8a227", top: "longsleeve", topColor: "#1d2433", bottom: "pants", bottomColor: "#2f2f33", shoeColor: "#1f1f1f", accessories: ["hairclip", "earrings"], accessoryColor: "#e8c37a", height: 1.02, build: 0.88, shoulders: 0.9, waist: 0.82 }),
    // Leaning on the pillar; over to the bar to see if anyone's buying.
    stops: [
      { at: [-51.7, FLOOR_Y, 82.3], wait: 60 },
      { at: [-58.5, FLOOR_Y, 87.5], wait: 40 },
    ],
    speed: 0.6,
    chatter: [
      { ja: "…ベースは、聴こえないくらいがちょうどいい。", en: "...The bass is right when you don't notice it." },
      { ja: "お腹すいた。", en: "I'm hungry." },
      { ja: "その500円、ドリンクより私に使わない?", en: "That 500 yen. Spend it on me instead of a drink?" },
      { ja: "この柱、落ち着く。", en: "This pillar's comforting." },
    ],
  },
  {
    id: "akane",
    name: "Akane",
    role: "vocals, guitar",
    persona: {
      name: "Akane",
      nameJa: "アカネ",
      self: "Hi hi! Akane, vocals and rhythm guitar in Seisoku Band! I joined after one gig here and now I basically live at Seilter. Want a photo?",
      selfJa: "やっほー!星束バンドのボーカルとギター、アカネです!ここで一回ライブ見て加入して、今はほぼセイルターに住んでる感じ!写真撮る?",
      invite: "Ask me anything! The band, singing, the best crepe in town!",
      inviteJa: "何でも聞いて!バンドのこと、歌のこと、町で一番のクレープ屋さんも!",
    },
    avatar: look({ skin: "#f6d7c3", hairStyle: "twintails", hairColor: "#c8402f", eyeColor: "#c8a227", top: "tshirt", topColor: "#e993b8", bottom: "skirt", bottomColor: "#1d2433", shoeColor: "#f2f0eb", accessories: [], accessoryColor: "#f2f0eb", height: 0.96, build: 0.92, shoulders: 0.88, waist: 0.82 }),
    // Everywhere: the front of the stage, the stair's foot to greet people, the floor.
    stops: [
      { at: [-58.6, FLOOR_Y, 86.5], wait: 40 },
      { at: [-56.0, FLOOR_Y, 89.8], wait: 25 },
      { at: [-51.9, FLOOR_Y, 83.3], wait: 30 },
    ],
    speed: 0.8,
    chatter: [
      { ja: "今日もキラキラしてこー!", en: "Let's shine today too!" },
      { ja: "一緒に写真撮ろ!", en: "Take a photo with me!" },
      { ja: "初めて?ようこそセイルターへ!", en: "First time? Welcome to Seilter!" },
      { ja: "ミチちゃんのギター、ほんとすごいんだから。", en: "Michi's guitar is seriously amazing, you know." },
    ],
  },
  {
    id: "yoino",
    name: "Yoino-san",
    role: "touring bassist",
    persona: {
      name: "Yoino-san",
      nameJa: "宵乃さん",
      self: "Yoino~. Bassist in Moonshine Daruma, we're touring, we play everywhere, we sleep... somewhere. Seilter's my favourite stop. The drinks are 600 yen and Seina-san only sighs at me a little.",
      selfJa: "宵乃〜。ムーンシャイン・ダルマのベース。ツアー中で、どこでも弾いて、どこかで寝る〜。セイルターは一番好きなハコ。ドリンク600円だし、セイナさんもちょっとため息つくだけだし〜。",
      invite: "Ask me about touring, the bass, or where to get a drink after~",
      inviteJa: "ツアーのこと、ベースのこと、打ち上げの店、何でも聞いて〜",
    },
    // A touring musician: long dark red hair, a worn jacket, a little unsteady.
    avatar: look({ skin: "#f0cbb4", hairStyle: "long", hairColor: "#7a2f3a", eyeColor: "#6b4aa0", top: "blazer", topColor: "#7a6a4a", bottom: "skirt", bottomColor: "#2b2b2e", shoeColor: "#3a2a20", accessories: ["earrings"], accessoryColor: "#c9a227", height: 1.03, build: 0.9, shoulders: 0.9, waist: 0.84 }),
    stops: [
      { at: [-51.6, FLOOR_Y, 82.4], wait: 45 },
      { at: [-56.3, FLOOR_Y, 88.8], wait: 20 },
      { at: [-53.6, FLOOR_Y, 90.3], wait: 40 },
    ],
    speed: 0.45,
    chatter: [
      { ja: "かんぱ〜い!…あれ、もう空?", en: "Cheeers! ...Huh, empty already?" },
      { ja: "セイナさ〜ん、おかわり〜。", en: "Seina-saaan, another one~" },
      { ja: "ベースはね、心臓の音なの。どくん、どくん。", en: "The bass is a heartbeat, see. Ba-dum, ba-dum." },
      { ja: "ステージ立つと、ちょっと酔いがさめるんだよね〜。", en: "Getting on stage sobers me up a bit~" },
    ],
  },
  {
    id: "ren",
    name: "Ren",
    role: "SeaBurger crew",
    persona: { name: "Ren", nameJa: "蓮", self: "Ren, on the counter at SeaBurger. The teriyaki burger's the one everybody comes back for, and the melon soda's the colour of summer.", selfJa: "シーバーガーのレジ担当、蓮です。みんながまた食べに来るのはてりやきバーガー。メロンソーダは夏の色です。", invite: NISHI_INVITE, inviteJa: NISHI_INVITE_JA },
    avatar: look({ skin: "#d9a07a", hairStyle: "short", hairColor: "#1f1a17", top: "tshirt", topColor: "#c8402f", bottom: "pants", bottomColor: "#1f1f1f", accessories: ["cap"], accessoryColor: "#f2c94c", height: 1.0, build: 0.96 }),
    ...behind(STAFF.burger),
    chatter: [
      { ja: "いらっしゃいませ!店内でお召し上がりですか?", en: "Welcome! Eating in today?" },
      { ja: "お席までお持ちします!", en: "We'll bring it to your table!" },
      { ja: "二階の席、海が見えますよ。", en: "You can see the sea from upstairs." },
    ],
  },
  {
    id: "kenji",
    name: "Kenji",
    role: "music shop",
    persona: { name: "Kenji", nameJa: "健二", self: "Kenji. I run Ongakudō, the music shop. Every instrument on the wall is there to be tried: pick one up, play a chord, nobody minds.", selfJa: "健二です。楽器店「音楽堂」をやっています。壁の楽器は全部試奏OK。手に取って、コードを鳴らしてみて。", invite: NISHI_INVITE, inviteJa: NISHI_INVITE_JA },
    avatar: look({ hairStyle: "long", hairColor: "#1f1a17", top: "longsleeve", topColor: "#1d2433", bottom: "pants", bottomColor: "#2f3b52", accessories: ["glasses"], accessoryColor: "#1f1f1f", height: 1.03, build: 0.94 }),
    ...behind(STAFF.music),
    chatter: [
      { ja: "試奏どうぞ!", en: "Go ahead, try one!" },
      { ja: "このウクレレ、いい音でしょう。", en: "That ukulele has a lovely sound, hasn't it?" },
      { ja: "弦の張り替えもやってますよ。", en: "We restring guitars too." },
    ],
  },
  {
    id: "fumiko",
    name: "Fumiko-san",
    role: "bookseller",
    persona: { name: "Fumiko-san", nameJa: "文子さん", self: "Fumiko. Hon-no-Mori is a secondhand bookshop: everything here has been read at least once, and most of it more than that. Take one off the shelf and read a page.", selfJa: "文子です。「本の森」は古本屋。ここにある本は、どれも一度は誰かに読まれた本です。棚から一冊取って、読んでみてくださいね。", invite: NISHI_INVITE, inviteJa: NISHI_INVITE_JA },
    avatar: look({ skin: "#f6d7c3", hairStyle: "bun", hairColor: "#e7e2dc", top: "longsleeve", topColor: "#3f6e4a", bottom: "skirt", bottomColor: "#2f3b52", accessories: ["glasses"], accessoryColor: "#8a5a33", height: 0.93, build: 0.92, waist: 0.95 }),
    ...behind(STAFF.books),
    chatter: [
      { ja: "いらっしゃいませ。ごゆっくりどうぞ。", en: "Welcome. Take your time." },
      { ja: "その本、いい本ですよ。", en: "That one's a good book." },
      { ja: "本日も買取やってます。", en: "We're buying books today too." },
    ],
  },
  {
    id: "masuda",
    name: "Masuda-san",
    role: "kissaten master",
    persona: { name: "Masuda-san", nameJa: "増田さん", self: "Masuda. I've made the coffee at Kissa Namioto for thirty years, by siphon, one cup at a time. The napolitan is my mother's recipe.", selfJa: "増田です。喫茶「波音」で三十年、サイフォンで一杯ずつコーヒーを淹れています。ナポリタンは母のレシピです。", invite: NISHI_INVITE, inviteJa: NISHI_INVITE_JA },
    avatar: look({ skin: "#e8b590", hairStyle: "short", hairColor: "#6b6f78", top: "blazer", topColor: "#3a2c22", bottom: "pants", bottomColor: "#1f1f1f", accessories: ["tie"], accessoryColor: "#8c2f39", height: 0.98, build: 1.02, waist: 1.0 }),
    ...behind(STAFF.kissa),
    chatter: [
      { ja: "いらっしゃい。", en: "Welcome." },
      { ja: "今日のブレンドは少し深めです。", en: "Today's blend is a little darker." },
      { ja: "クリームソーダ、人気ですよ。", en: "The cream soda's popular." },
    ],
  }
);

/** Whose voice each person speaks in (speech.ts picks one of the device's
 *  of that kind): the women in a woman's, the men in a man's. */
export const VOICES: Record<string, "female" | "male"> = {
  haruka: "female", mio: "female", genji: "male", kaito: "male", sato: "female", yuto: "male", chef: "male",
  mika: "female", seina: "female", pa: "female", hikari: "female", michi: "female", sora: "female", akane: "female", yoino: "female",
  ren: "male", kenji: "male", fumiko: "female", masuda: "male",
};

/** How some stand when they're just standing (src/guides/stance.ts): Seina-san,
 *  behind her bar, a hand on her waist and her weight on one leg. */
export const STANCES: Record<string, Stance> = {
  seina: "hipHand",
};
