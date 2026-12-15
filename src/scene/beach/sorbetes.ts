/**
 * Mang Isko, the beach's sorbetero: what he knows (sorbetes, the fish off
 * this beach and how to catch them, the bangka), answered on this device by
 * Seiza's own small retriever like any guide's; his flavours, and buying a
 * scoop (a store: the menu reads it, the cone in your hand follows it).
 */
import { trackCore } from "../../analytics/track";
import type { Knowledge, Persona, Topic } from "../../guides/brain";
import { createStore } from "../../addons/store";
import { trophyEvent } from "../../trophies/trophies";
import { noiseHit, toneHit, voice } from "../../addons/sound";
import { FISH } from "./fish";
import { busyConsuming, consume } from "../../avatar/heat";

export const ISKO: Persona = {
  name: "Mang Isko",
  nameJa: "イスコおじさん",
  self: "Mang Isko! I've pushed this sorbetes cart up and down beaches for thirty years, and I fished these waters before that. Click the cart for a scoop. Ask me anything about sorbetes, or about the fish out there.",
  selfJa: "イスコです!このソルベテスの屋台を30年、浜から浜へ押して歩いてきた。その前はこの海で漁師をしていたよ。屋台をクリックすれば一すくい。ソルベテスのことでも、海の魚のことでも聞いておくれ。",
  invite: "Ask me about sorbetes, the fish out there, or how to catch them!",
  inviteJa: "ソルベテスのこと、海の魚のこと、釣り方、何でも聞いて!",
};

const t = (id: string, title: string, answer: string, asks: string[], ja?: { title: string; answer: string; asks: string[] }): Topic => ({ id, title, answer, asks, ja });

const topics: Topic[] = [
  t("sorbetes", "Sorbetes", "Sorbetes is Filipino street ice cream, sold from a cart like mine. People call it 'dirty ice cream', but only because it's sold on the street: it's made fresh, often with carabao's or coconut milk and cassava flour, so it's lighter and a bit stretchy.", ["sorbetes", "what is sorbetes", "dirty ice cream", "ice cream", "why dirty"], { title: "ソルベテス", answer: "ソルベテスはフィリピンの屋台アイス。僕のみたいな屋台で売る。「ダーティー・アイスクリーム」と呼ばれるけど、道端で売るからそう呼ばれるだけ。水牛やココナッツのミルクとキャッサバ粉で作るから、軽くてちょっともちっとしているんだ。", asks: ["ソルベテス", "アイス", "ダーティー"] }),
  t("flavors", "The flavours", "Ube (purple yam), keso (cheese, yes, cheese, it's wonderful), tsokolate, mangga, langka (jackfruit) and buko (young coconut). Order two or three in one cone: ube and keso together is the classic.", ["flavors", "flavours", "what flavors", "ube", "keso", "cheese ice cream", "mango", "langka", "buko", "best flavor"], { title: "味", answer: "ウベ(紫ヤム芋)、ケソ(チーズ!これがうまい)、チョコ、マンゴー、ランカ(ジャックフルーツ)、ブコ(若いココナッツ)。ひとつのコーンに二、三種類のせるのが定番。ウベとケソの組み合わせが一番人気だよ。", asks: ["味", "ウベ", "チーズ", "マンゴー", "おすすめ"] }),
  t("bread", "In a bun", "You can have it in a cone, a cup, or in bread: a scoop pressed into a soft pan de sal or a bun. Ice cream sandwich, Filipino way. Try it.", ["bread", "bun", "pandesal", "pan de sal", "cone", "cup", "sandwich"], { title: "パンにはさむ", answer: "コーン、カップ、それとパン!柔らかいパンデサルにアイスをはさむんだ。フィリピン流のアイスサンド。ぜひどうぞ。", asks: ["パン", "コーン", "カップ"] }),
  t("cart", "The cart", "My kariton: a wooden cart painted bright, three metal tubs inside sitting in ice and rock salt. The salt makes the ice colder than ice alone, so the sorbetes keeps all day in the sun. And the bell, so you hear me coming!", ["cart", "kariton", "how does it stay cold", "salt", "bell", "why salt"], { title: "屋台", answer: "カリトン:派手に塗った木の屋台。中に金属の容器が三つ、氷と岩塩に浸かっている。塩を混ぜると氷だけより冷たくなるから、一日中日なたでも溶けない。それとベル。来たのが聞こえるようにね!", asks: ["屋台", "どうして冷たい", "塩", "ベル"] }),
  t("price", "How much", "Twenty pesos a scoop, thirty in the bun. Click the cart!", ["how much", "price", "cost", "pesos", "buy", "can i buy", "order"], { title: "値段", answer: "一すくい20ペソ、パンにはさむと30ペソ。屋台をクリックしてね!", asks: ["いくら", "値段", "買う", "注文"] }),
  t("fishing", "How to fish here", "Walk out to the end of the pier, or take the bangka out past the reef and stop. Cast, and watch the float. When it dips, strike, quick! Big ones fight, so you'll lose a few. Out in the boat you get the rarer fish.", ["how to fish", "fishing", "fish", "catch fish", "where to fish", "how do i fish", "rod", "float", "strike"], { title: "釣り方", answer: "桟橋の先まで歩くか、バンカーで沖に出て止まる。投げたらウキを見て、沈んだらすぐ合わせる!大物は暴れるから逃がすこともある。船で沖に出たほうが珍しい魚がかかるよ。", asks: ["釣り", "釣り方", "どこで釣る", "ウキ"] }),
  t("bangka", "The bangka", "A bangka is our outrigger boat: a long narrow hull and two bamboo floats, the katig, on either side so she doesn't tip. Take her from the end of the pier. Someone can ride with you up front.", ["bangka", "boat", "outrigger", "katig", "ride the boat", "take the boat", "how do i get a boat"], { title: "バンカー", answer: "バンカーはアウトリガー付きの舟。細長い船体の両側に竹のうき、カティグがついていて転覆しない。桟橋の先から乗れるよ。前の席にもう一人乗れる。", asks: ["バンカー", "船", "ボート", "舟"] }),
  t("reef", "The reef", "Past the shallows the bottom drops and there's a reef: corals, fans, sponges, little fish in schools. The water's clear, look down from the boat. Good fishing round the edges.", ["reef", "coral", "corals", "snorkel", "what's under the water", "fish under the water"], { title: "サンゴ礁", answer: "浅瀬の先で底が深くなって、サンゴ礁がある。サンゴ、ウミウチワ、海綿、小魚の群れ。水が澄んでいるから、船から下を見てごらん。礁の縁はよく釣れるよ。", asks: ["サンゴ", "サンゴ礁", "海の中"] }),
  t("rarest", "The rarest catch", "The malasugi, the blue marlin. A giant with a spear for a nose. I've seen one caught off a bangka twice in my life. Go out in the boat and be patient.", ["rarest", "rare fish", "legendary", "biggest fish", "marlin", "best catch"], { title: "一番珍しい魚", answer: "マラスギ、クロカジキだね。槍みたいな口の巨魚。バンカーで釣れたのを見たのは人生で二回だけ。船で出て、気長に待つことだ。", asks: ["一番珍しい", "カジキ", "大物"] }),
  t("national-fish", "The national fish", "Bangus, milkfish, is our national fish. Best as daing na bangus: split, marinated in vinegar and garlic, fried for breakfast with garlic rice and egg.", ["national fish", "milkfish", "bangus", "daing"], { title: "国魚", answer: "国魚はバンゴス、サバヒー。開いて酢とにんにくに漬け、揚げた「ダイン」が一番。朝ごはんにガーリックライスと卵と一緒に。", asks: ["国魚", "バンゴス"] }),
];

// Each fish: what he'd say about it, asked by any of its names.
for (const f of FISH.filter((x) => !x.junk))
  topics.push(
    t(`fish-${f.id}`, `${f.fil} (${f.en})`, `${f.fil}, the ${f.en.toLowerCase()}: ${f.fact[0]} They run ${f.size[0]} to ${f.size[1]} cm here.`, [f.fil.toLowerCase(), f.en.toLowerCase(), f.id.replace(/-/g, " ")], {
      title: `${f.ja}(${f.fil})`,
      answer: `${f.ja}、フィリピンでは「${f.fil}」。${f.fact[1]} ここでは${f.size[0]}〜${f.size[1]}センチくらい。`,
      asks: [f.ja, f.fil],
    })
  );

export const SORBETES_KNOWLEDGE: Knowledge = {
  topics,
  starters: ["What is sorbetes?", "What flavours do you have?", "How do I fish here?", "What's the rarest fish?"],
  startersJa: ["ソルベテスって何?", "何味がある?", "どうやって釣るの?", "一番珍しい魚は?"],
  subject: "sorbetes, the fish off this beach, fishing, and the bangka",
  subjectJa: "ソルベテス、この海の魚、釣り、バンカーのこと",
};

// --- buying a scoop ---------------------------------------------------------------

export interface Flavor {
  id: string;
  en: string;
  fil: string;
  ja: string;
  color: string;
}
export const FLAVORS: Flavor[] = [
  { id: "ube", en: "Ube", fil: "Ube", ja: "ウベ", color: "#8a5ab8" },
  { id: "keso", en: "Cheese", fil: "Keso", ja: "チーズ", color: "#f2dd8a" },
  { id: "tsokolate", en: "Chocolate", fil: "Tsokolate", ja: "チョコ", color: "#6a3f2a" },
  { id: "mangga", en: "Mango", fil: "Mangga", ja: "マンゴー", color: "#f2b23a" },
  { id: "langka", en: "Jackfruit", fil: "Langka", ja: "ジャックフルーツ", color: "#e8c86a" },
  { id: "buko", en: "Young coconut", fil: "Buko", ja: "ココナッツ", color: "#f4f2ea" },
];

export interface Scoop {
  flavors: string[];
  /** In a cone, or pressed into a bun. */
  holder: "cone" | "bun";
  /** When it was bought (performance.now()): it's eaten after a while. */
  at: number;
}

export const sorbetes = createStore<{ menu: boolean; scoop: Scoop | null }>({ menu: false, scoop: null });

/** How long a scoop lasts in hand before it's eaten (ms). */
export const SCOOP_MS = 90_000;

export function openMenu(open: boolean) {
  sorbetes.set({ ...sorbetes.get(), menu: open });
}

/** Buys a scoop and has it: the eating everyone sees (heat.ts's consume, a
 *  cone in hand up to the mouth), as with the town's shops. False while
 *  you're still finishing the last. */
export function buy(flavors: string[], holder: "cone" | "bun"): boolean {
  if (!flavors.length || busyConsuming()) return false;
  sorbetes.set({ menu: false, scoop: { flavors: flavors.slice(0, 3), holder, at: performance.now() } });
  bell();
  trophyEvent("sorbetes.buy", { id: holder, n: Math.min(3, flavors.length) });
  for (const f of flavors.slice(0, 3)) trophyEvent("sorbetes.flavour", { id: f });
  trackCore("had.sorbetes");
  return consume("sorbetes");
}

/** The sorbetero's bell: a brass hand bell, rung twice. */
export function bell(distance?: number) {
  const v = voice(0.6, distance, 28, 2);
  if (!v) return;
  for (let k = 0; k < 4; k++) {
    toneHit(v, { frequency: 2093, duration: 0.5, gain: 0.06, type: "sine", delay: k * 0.13 });
    toneHit(v, { frequency: 3140, duration: 0.3, gain: 0.025, type: "sine", delay: k * 0.13 });
    noiseHit(v, { frequency: 5000, q: 6, duration: 0.05, gain: 0.03, type: "bandpass", delay: k * 0.13 });
  }
}
