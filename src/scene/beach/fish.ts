/**
 * The fish you can catch off Seiza's beach: Philippine sea fish, the ones a
 * bangka's line brings up on a good day, common to once-in-a-lifetime. Each
 * with its names (English, Filipino, Japanese), how rare it is, how big it
 * runs, its colours (for its picture in the catch card and the log), and a
 * line about it. Plain data, no three.js: the fishing (fishing.ts) and its
 * screens (FishingHud.tsx) read it.
 */

export type Rarity = 1 | 2 | 3 | 4;

export interface FishKind {
  id: string;
  en: string;
  fil: string;
  ja: string;
  rarity: Rarity;
  /** How likely, among the others, on any bite. */
  weight: number;
  /** Length range, centimetres. */
  size: [number, number];
  /** Its picture: back, belly, fins and tail; and a pattern. */
  colors: [string, string, string];
  pattern?: "stripes" | "spots" | "band";
  /** Its body's shape: long and slim, or deep. */
  shape?: "slim" | "deep" | "long";
  fact: [string, string];
  /** Not a fish at all. */
  junk?: boolean;
}

export const FISH: FishKind[] = [
  { id: "galunggong", en: "Round scad", fil: "Galunggong", ja: "ムロアジ", rarity: 1, weight: 16, size: [14, 25], colors: ["#5d7f9a", "#dfe6ea", "#8aa2b4"], shape: "slim", fact: ["The everyday fish of Filipino tables, fried crisp.", "フィリピンの食卓の定番。カリッと揚げて食べる。"] },
  { id: "tamban", en: "Sardine", fil: "Tamban", ja: "イワシ", rarity: 1, weight: 15, size: [10, 18], colors: ["#3f6f9a", "#e6ecf0", "#7d97ad"], shape: "slim", fact: ["Swims in great silver schools; most become canned sardines.", "銀色の大群で泳ぐ。多くは缶詰のイワシになる。"] },
  { id: "sapsap", en: "Ponyfish", fil: "Sapsap", ja: "ヒイラギ", rarity: 1, weight: 12, size: [7, 14], colors: ["#a8b4ba", "#eef2f4", "#d9c36a"], shape: "deep", fact: ["Small, flat and slippery: it glows faintly in the dark.", "小さく平たく、ぬるぬる。暗闇でかすかに光る。"] },
  { id: "alumahan", en: "Indian mackerel", fil: "Alumahan", ja: "グルクマ", rarity: 1, weight: 11, size: [18, 32], colors: ["#3f7a72", "#e8ede6", "#c9b45a"], pattern: "stripes", shape: "slim", fact: ["Feeds with its mouth wide open, straining the water.", "口を大きく開けて泳ぎ、水をこして食べる。"] },
  { id: "dalagang-bukid", en: "Redbelly fusilier", fil: "Dalagang-bukid", ja: "タカサゴ", rarity: 2, weight: 8, size: [18, 32], colors: ["#3f7ac9", "#e8566a", "#f2c94c"], shape: "slim", fact: ["Its name means 'maiden of the field', for its bright colours.", "名前は「野の乙女」。鮮やかな色から。"] },
  { id: "bisugo", en: "Threadfin bream", fil: "Bisugo", ja: "イトヨリダイ", rarity: 2, weight: 7, size: [15, 28], colors: ["#e88a9a", "#f6e6e6", "#f2c94c"], pattern: "stripes", fact: ["Pink with golden stripes, and a long thread off its tail.", "ピンクに金色の縞、尾から長い糸を引く。"] },
  { id: "danggit", en: "Rabbitfish", fil: "Danggit", ja: "アイゴ", rarity: 2, weight: 7, size: [14, 26], colors: ["#8a7a52", "#e6dcc0", "#6a5a3a"], pattern: "spots", shape: "deep", fact: ["Cebu's famous dried danggit, crisp at breakfast. Mind its spines.", "セブ名物の干しダンギット。トゲに注意。"] },
  { id: "tulingan", en: "Bullet tuna", fil: "Tulingan", ja: "ヒラソウダ", rarity: 2, weight: 6, size: [25, 42], colors: ["#2f4a7a", "#e6ecf0", "#3a5a8a"], pattern: "stripes", fact: ["A small tuna, cooked slowly in vinegar as sinaing na tulingan.", "小さなマグロ。酢で煮込む「シナイン」に。"] },
  { id: "bangus", en: "Milkfish", fil: "Bangus", ja: "サバヒー", rarity: 2, weight: 5, size: [30, 60], colors: ["#8a9aa6", "#f2f4f6", "#a6b2ba"], shape: "slim", fact: ["The national fish of the Philippines: try daing na bangus.", "フィリピンの国魚。開きにした「ダイン」が人気。"] },
  { id: "pampano", en: "Pompano", fil: "Pampano", ja: "コバンアジ", rarity: 3, weight: 3, size: [25, 45], colors: ["#9aa6b0", "#f2f0e6", "#e8c46a"], shape: "deep", fact: ["Silver and deep-bodied, a prize for the grill.", "銀色で体高があり、焼き魚の逸品。"] },
  { id: "maya-maya", en: "Red snapper", fil: "Maya-maya", ja: "フエダイ", rarity: 3, weight: 3, size: [30, 70], colors: ["#c8402f", "#f2c9b8", "#a8302a"], fact: ["Deep red, from the reefs' edges; the fish for a fiesta.", "深紅の魚。サンゴ礁の縁にすむ、祭りのごちそう。"] },
  { id: "lapu-lapu", en: "Grouper", fil: "Lapu-lapu", ja: "ハタ", rarity: 3, weight: 2.5, size: [35, 80], colors: ["#7a5a3a", "#d8c0a0", "#5a3f2a"], pattern: "spots", shape: "deep", fact: ["Named for the chief who beat Magellan at Mactan in 1521.", "1521年、マクタンでマゼランを破った首長の名から。"] },
  { id: "talakitok", en: "Giant trevally", fil: "Talakitok", ja: "ロウニンアジ", rarity: 3, weight: 2, size: [45, 100], colors: ["#5a6470", "#d8dde2", "#3a4048"], shape: "deep", fact: ["A hard-fighting hunter: it hunts in packs over the reef.", "群れで狩りをする、引きの強いハンター。"] },
  { id: "tanigue", en: "Spanish mackerel", fil: "Tanigue", ja: "サワラ", rarity: 3, weight: 1.6, size: [60, 120], colors: ["#3f5f8a", "#e6ecf0", "#5a7aa6"], pattern: "spots", shape: "long", fact: ["Long and fast; sliced raw into kinilaw with vinegar and chili.", "細長く速い。酢と唐辛子で和える「キニラウ」に。"] },
  { id: "malasugi", en: "Blue marlin", fil: "Malasugi", ja: "クロカジキ", rarity: 4, weight: 0.35, size: [160, 320], colors: ["#1d3a6a", "#e6ecf0", "#2f5a9a"], pattern: "band", shape: "long", fact: ["Once in a lifetime: a spear-nosed giant of the open sea.", "一生に一度の獲物。槍のような口の大海の巨魚。"] },
  { id: "tsinelas", en: "Lost flip-flop", fil: "Tsinelas", ja: "なくしたサンダル", rarity: 1, weight: 3, size: [24, 28], colors: ["#2f6fd0", "#f2efe6", "#2f6fd0"], junk: true, fact: ["Not a fish. Someone's walking home in one slipper.", "魚じゃない。誰かが片方だけで帰っている。"] },
];

export const fishById = (id: string) => FISH.find((f) => f.id === id);

/** One of them, by how likely each is; rarer ones a little likelier out in a boat. */
export function pickFish(random: () => number, inBoat: boolean): FishKind {
  const weighted = FISH.map((f) => ({ f, w: f.weight * (inBoat && f.rarity >= 3 ? 1.8 : 1) * (inBoat && f.junk ? 0.5 : 1) }));
  let roll = random() * weighted.reduce((t, x) => t + x.w, 0);
  for (const { f, w } of weighted) if ((roll -= w) <= 0) return f;
  return FISH[0];
}

/** Its length (cm), skewed small, and its weight (kg) from that. */
export function sizeOf(kind: FishKind, random: () => number): { cm: number; kg: number } {
  const t = random() ** 1.6;
  const cm = Math.round((kind.size[0] + t * (kind.size[1] - kind.size[0])) * 10) / 10;
  const k = kind.junk ? 0 : kind.shape === "long" ? 0.0075 : kind.shape === "deep" ? 0.016 : 0.011;
  return { cm, kg: Math.round(k * cm ** 3) / 1000 };
}

/** How likely a bite turns into a catch, struck in time: the big ones fight. */
export const holdChance = (kind: FishKind) => (kind.junk ? 1 : [0, 0.95, 0.85, 0.7, 0.45][kind.rarity]);

export const RARITY_LABEL: Record<Rarity, [string, string]> = {
  1: ["Common", "よくいる"],
  2: ["Uncommon", "ちょっと珍しい"],
  3: ["Rare", "珍しい"],
  4: ["Legendary", "伝説"],
};
