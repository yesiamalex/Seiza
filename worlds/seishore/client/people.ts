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
import { SEINA } from "./livehouse";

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
const behind = (spot: { at: [number, number]; face: [number, number] }): Pick<Townsperson, "stops" | "faceAt" | "speed"> => ({
  stops: [{ at: [spot.at[0], G, spot.at[1]], wait: 600 }],
  faceAt: spot.face,
  speed: 0.6,
});
const NISHI_INVITE = "Ask me about Nishi-machi, the shops, or anything you like.";
const NISHI_INVITE_JA = "西町のこと、お店のこと、何でも聞いてね。";

NISHI_PEOPLE.push(
  {
    id: "seina",
    name: "Seina-san",
    role: "runs Seichi, the live house",
    persona: {
      name: "Seina-san",
      nameJa: "セイナさん",
      self: "Seina. I run Seichi, the live house across the road from the lantern alley. Bands most nights; when there's no show, the stage is open, so go on, pick up the guitar. And yes, I pour the drinks too.",
      selfJa: "セイナ。横丁の向かいのライブハウス「聖地」をやってる。ほぼ毎晩ライブがあって、ない日はステージ開放。ほら、ギター持ってみなよ。ドリンクも私が出してる。",
      invite: "Ask me about the live house, the bands, or how a gig night goes.",
      inviteJa: "ライブハウスのこと、バンドのこと、ライブの日の流れ、何でも聞いて。",
    },
    avatar: look({ skin: "#eec1a0", hairStyle: "bob", hairColor: "#1f1a17", top: "blazer", topColor: "#1b1b1d", bottom: "pants", bottomColor: "#26262b", shoeColor: "#1b1b1d", accessories: ["headphones"], accessoryColor: "#c8407e", height: 1.04, build: 0.95, waist: 0.95 }),
    ...behind(SEINA),
    chatter: [
      { ja: "いらっしゃい。ドリンク代、500円ね。", en: "Hey. That's 500 yen for your drink." },
      { ja: "今夜のトリ、いいよ。最後までいな。", en: "Tonight's headliner is good. Stay till the end." },
      { ja: "ステージ、空いてる時は鳴らしていいよ。", en: "When the stage is free, go ahead and play." },
      { ja: "前の方、ちょっと詰めてあげて。", en: "Squeeze up a bit at the front." },
      { ja: "初ライブ?緊張は音にしちゃえば大丈夫。", en: "First gig? Turn the nerves into sound and you'll be fine." },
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
