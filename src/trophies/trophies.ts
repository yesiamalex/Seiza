/**
 * Trophies: small things done around Seiza's worlds, kept on this device
 * (localStorage, like the fish log and your ride log) and shared by every
 * Seiza world on it through one small cookie, as your name and avatar are
 * (sharedTrophies.ts). No account, nothing read by any server: clear the
 * browser's storage and cookies and they're gone.
 *
 * The rest of the app says what happened with `trophyEvent(key, detail)`:
 * "fish.catch" with the fish's id and length, "ride.moped", "sit" with a
 * seat's id, and every analytics key (track() passes its keys on here
 * first, whether or not analytics is on: "pray.shrine", "dojo.won"…). Each
 * trophy's rule turns the events it cares about into progress: done at
 * once, a count, or a set of different things (every fish, every ride).
 */
import { createStore } from "../addons/store";
import { noiseHit, toneHit, voice } from "../addons/sound";
import { FISH } from "../scene/beach/fish";
import { readSharedCookie, writeSharedCookie } from "../profile/sharedProfile";
import { decodeShared, encodeShared, mergeShared } from "./sharedTrophies";

export type Tier = "bronze" | "silver" | "gold" | "platinum";
export type TrophyGroup = "fishing" | "rides" | "shrines" | "seiza" | "festival" | "town" | "worlds" | "meta";

export interface TrophyEvent {
  key: string;
  /** What it was about: a fish's id, a seat's, a world's. */
  id?: string;
  /** A number to go with it: a length, a distance. */
  n?: number;
}

export interface Trophy {
  id: string;
  group: TrophyGroup;
  tier: Tier;
  /** Its name (a little silly, on purpose), how to earn it, and a line once you have. */
  name: [string, string];
  how: [string, string];
  quip: [string, string];
  /** How many it takes (a count, or how many different ones), if more than one. */
  goal?: number;
  /** Its name and how hidden until earned. */
  secret?: boolean;
  /** Its picture's centre (TrophyArt.tsx), and the colour behind it. */
  motif: string;
  hue: string;
  /** What an event does for it: earn it (true), count one (a string: a
   *  different thing toward a set, "+" for one more), or nothing. */
  rule: (e: TrophyEvent) => true | string | null;
}

const is = (key: string) => (e: TrophyEvent) => (e.key === key ? true : null);
const starts = (prefix: string) => (e: TrophyEvent) => (e.key.startsWith(prefix) ? true : null);
const SHRINE_RITES = ["pray.shrine", "pray.temple", "shrine.temizuya", "omikuji"];
const RIDES = ["bike", "skateboard", "moped", "rover", "boat"];
/** Seishore's counters (worlds/seishore/client/shop.ts), its bookshop's
 *  books and its music shop's instruments (NishiScene.tsx), and Seisoku
 *  Band's songs (seilterSongs.ts): how many make a full set. */
const SHOP_COUNT = 7;
const BOOK_COUNT = 7;
const INSTRUMENT_COUNT = 7;
const SONG_COUNT = 3;
const after = (prefix: string) => (e: TrophyEvent) => (e.key.startsWith(prefix) && e.key.length > prefix.length ? e.key.slice(prefix.length) : null);

export const TROPHIES: Trophy[] = [
  // --- fishing ---
  { id: "first-catch", group: "fishing", tier: "bronze", motif: "hook", hue: "#2f7fa8", name: ["Hook, Line and Beginner's Luck", "ビギナーズラック一本釣り"], how: ["Catch your first fish.", "初めて魚を釣る。"], quip: ["The fish was also a beginner.", "魚も初心者だった。"], rule: (e) => (e.key === "fish.catch" && e.id !== "tsinelas" ? true : null) },
  { id: "tsinelas", group: "fishing", tier: "bronze", motif: "slipper", hue: "#2f6fd0", name: ["One Slipper Short of a Pair", "片方だけのサンダル"], how: ["Reel in someone's lost tsinelas.", "誰かがなくしたサンダルを釣り上げる。"], quip: ["Somewhere, someone is hopping home.", "どこかで誰かが片足で帰っている。"], rule: (e) => (e.key === "fish.catch" && e.id === "tsinelas" ? true : null) },
  { id: "big-fish", group: "fishing", tier: "silver", motif: "ruler", hue: "#3d8a6e", name: ["We're Gonna Need a Bigger Bangka", "もっと大きなバンカが要る"], how: ["Land a fish over a metre long.", "1メートルを超える魚を釣る。"], quip: ["It's not exaggeration if there's a ruler.", "定規があれば誇張じゃない。"], rule: (e) => (e.key === "fish.catch" && (e.n ?? 0) >= 100 ? true : null) },
  { id: "got-away", group: "fishing", tier: "bronze", motif: "splash", hue: "#5a7a9a", goal: 5, name: ["It Was THIS Big, I Swear", "本当にこれくらい大きかった"], how: ["Let five fish get away.", "魚に5回逃げられる。"], quip: ["Five witnesses. All fish. All gone.", "目撃者5匹、全員逃走。"], rule: (e) => (e.key === "fish.escape" ? "+" : null) },
  { id: "hundred", group: "fishing", tier: "silver", motif: "hundred", hue: "#2a6d8f", goal: 100, name: ["Professional Fish Botherer", "プロの魚びっくりさせ屋"], how: ["Catch a hundred fish.", "魚を100匹釣る。"], quip: ["The sea has filed a complaint.", "海から苦情が来ている。"], rule: (e) => (e.key === "fish.catch" && e.id !== "tsinelas" ? "+" : null) },
  { id: "marlin", group: "fishing", tier: "gold", motif: "marlin", hue: "#1d3a6a", secret: true, name: ["The Marlin Has Left the Chat", "カジキが退出しました"], how: ["Catch a blue marlin.", "クロカジキを釣る。"], quip: ["Once in a lifetime. You used it here.", "一生に一度を、ここで使った。"], rule: (e) => (e.key === "fish.catch" && e.id === "malasugi" ? true : null) },
  { id: "all-fish", group: "fishing", tier: "gold", motif: "school", hue: "#246a8c", goal: 15, name: ["Seisda, Fully Indexed", "セイスダ、全種登録"], how: ["Catch every kind of fish.", "すべての種類の魚を釣る。"], quip: ["The fish log has no more question marks. Only fish.", "図鑑から？が消えた。魚だけが残った。"], rule: (e) => (e.key === "fish.catch" && e.id && e.id !== "tsinelas" ? e.id : null) },
  // --- rides ---
  { id: "first-ride", group: "rides", tier: "bronze", motif: "wheel", hue: "#b85a2f", name: ["Two Wheels, Zero Licence", "免許なし、車輪あり"], how: ["Get on any ride (ExerSeiza).", "乗りものに乗る(ExerSeiza)。"], quip: ["Insurance not included.", "保険は付いていません。"], rule: starts("ride.") },
  { id: "moped", group: "rides", tier: "bronze", motif: "moped", hue: "#c8402f", name: ["Vroom Vroom, Responsibly", "ブンブン、安全運転で"], how: ["Ride the moped.", "原付に乗る。"], quip: ["Helmet: imaginary. Vibes: real.", "ヘルメットは想像上、気分は本物。"], rule: is("ride.moped") },
  { id: "long-ride", group: "rides", tier: "silver", motif: "road", hue: "#8a6a2f", name: ["Are We There Yet?", "まだ着かないの?"], how: ["Ride three kilometres in one go.", "一度に3キロ走る。"], quip: ["We were not, in fact, there yet.", "まだ着いていなかった。"], rule: (e) => (e.key === "ride.distance" && (e.n ?? 0) >= 3000 ? true : null) },
  { id: "all-rides", group: "rides", tier: "gold", motif: "garage", hue: "#9a3a2a", goal: RIDES.length, name: ["Vehicle Collector (Garage Not Included)", "乗りものコレクター(車庫なし)"], how: ["Ride every ride: bike, skateboard, moped, rover and boat.", "自転車、スケボー、原付、ローバー、ボート、すべてに乗る。"], quip: ["Parking is now your problem.", "駐車場はあなたの問題になった。"], rule: (e) => (e.key.startsWith("ride.") && RIDES.includes(e.key.slice(5)) ? e.key.slice(5) : null) },
  { id: "chairlift", group: "rides", tier: "bronze", motif: "chairlift", hue: "#3d5a6e", name: ["Feet Dangling, Heart Racing", "足ぶらぶら、心臓ばくばく"], how: ["Ride the chairlift up Mt. Makiling.", "マキリン山のチェアリフトに乗る。"], quip: ["Do not drop your phone. You are holding a controller.", "スマホを落とさないで。持っているのはコントローラー。"], rule: (e) => (e.key === "lift.ride" || (e.key === "sit" && e.id?.startsWith("makiling-lift")) ? true : null) },
  { id: "rover", group: "rides", tier: "silver", motif: "rover", hue: "#4a4a6a", name: ["One Small Drive for a Person", "人には小さなドライブ"], how: ["Drive the rover on the Moon.", "月でローバーを運転する。"], quip: ["No speed limit. No road. No air.", "速度制限なし、道なし、空気なし。"], rule: (e) => (e.key === "rover.drive" || e.key === "ride.rover" ? true : null) },
  // --- shrines ---
  { id: "shrine", group: "shrines", tier: "bronze", motif: "torii", hue: "#b8322a", name: ["Two Bows, Two Claps, One Wish", "二礼二拍手一願い"], how: ["Pray at the shrine.", "神社でお参りする。"], quip: ["The wish was 'better gacha luck'. Probably.", "願いはたぶん「ガチャ運」。"], rule: is("pray.shrine") },
  { id: "temizuya", group: "shrines", tier: "bronze", motif: "ladle", hue: "#3a7a8a", name: ["Wash Your Hands, Spiritually", "心の手洗い"], how: ["Rinse your hands at the temizuya.", "手水舎で手を清める。"], quip: ["Twenty seconds, with feeling.", "20秒、心をこめて。"], rule: is("shrine.temizuya") },
  { id: "omikuji", group: "shrines", tier: "bronze", motif: "omikuji", hue: "#a8323a", name: ["Gacha, But Make It Holy", "神聖なガチャ"], how: ["Draw an omikuji fortune.", "おみくじを引く。"], quip: ["Pity system: tie the bad ones to the rack.", "天井システム:凶は結んで帰る。"], rule: is("omikuji") },
  { id: "temple", group: "shrines", tier: "bronze", motif: "pagoda", hue: "#6a4a2a", name: ["An Incense-tive Plan", "お線香で作戦会議"], how: ["Pray at the temple.", "お寺でお参りする。"], quip: ["The smoke goes where the prayers go.", "煙は祈りと同じ方へ。"], rule: is("pray.temple") },
  { id: "pilgrim", group: "shrines", tier: "gold", motif: "stamp", hue: "#8a2a2a", goal: SHRINE_RITES.length, name: ["Spiritual Speedrun, Any%", "参拝RTA"], how: ["Do all four: the shrine, the temple, the temizuya and an omikuji.", "神社、お寺、手水舎、おみくじの4つをすべて。"], quip: ["The gods would like you to slow down.", "神さまは「ゆっくりで」と言っている。"], rule: (e) => (SHRINE_RITES.includes(e.key) ? e.key : null) },
  // --- seiza ---
  { id: "seiza-doze", group: "seiza", tier: "silver", motif: "zzz", hue: "#4a5a8a", name: ["Meditation? No, a Nap", "瞑想?いいえ、昼寝です"], how: ["Doze off kneeling in seiza.", "正座したまま居眠りする。"], quip: ["Enlightenment postponed.", "悟りは延期。"], rule: is("seiza.dozing") },
  { id: "seiza-agony", group: "seiza", tier: "gold", motif: "legs", hue: "#7a3a5a", secret: true, name: ["My Legs Have Left the Group", "足がグループを退出しました"], how: ["Stay in seiza until your legs give out.", "足が限界になるまで正座を続ける。"], quip: ["Pins, needles, and a new respect for chairs.", "しびれと、椅子への新たな敬意。"], rule: is("seiza.agony") },
  // --- the festival ---
  { id: "seinabi", group: "festival", tier: "bronze", motif: "burst", hue: "#2a2a5a", name: ["Hanabi Hype Person", "花火の盛り上げ係"], how: ["Launch a Seinabi fireworks show (Edit panel).", "セイナビの花火を打ち上げる(編集パネル)。"], quip: ["Tamaya!", "たまや〜!"], rule: starts("seinabi.") },
  { id: "all-shows", group: "festival", tier: "silver", motif: "bursts", hue: "#3a2a6a", goal: 3, name: ["Festival Committee Chair", "花火大会実行委員長"], how: ["Launch all three shows: Matsuri, Yanagi and Senrin.", "祭り、柳、千輪の3つすべてを打ち上げる。"], quip: ["You are now responsible for the noise complaints.", "騒音の苦情はあなた宛てです。"], rule: (e) => (e.key.startsWith("seinabi.") ? e.key.slice(8) : null) },
  { id: "sorbetes", group: "festival", tier: "bronze", motif: "cone", hue: "#d86a8a", name: ["Brain Freeze, Any%", "頭キーンRTA"], how: ["Buy sorbetes from Mang Isko.", "マン・イスコからソルベテスを買う。"], quip: ["Ube, keso, tsokolate. In that order.", "ウベ、チーズ、チョコ。この順番で。"], rule: is("sorbetes.buy") },
  // --- the town and the beach ---
  { id: "kubo", group: "town", tier: "bronze", motif: "stool", hue: "#8a6a3a", name: ["Bar Stool Philosopher", "バーのスツール哲学者"], how: ["Sit at the beach kubo's bar.", "浜辺のクボのバーに座る。"], quip: ["The bartender is a coconut. It listens.", "バーテンはココナッツ。よく聞いてくれる。"], rule: (e) => (e.key === "sit" && e.id?.startsWith("beach-kubo") ? true : null) },
  { id: "lifeguard", group: "town", tier: "bronze", motif: "lifeguard", hue: "#c84a3a", name: ["Baywatch, From a Safe Distance", "安全な距離から監視中"], how: ["Sit up in the lifeguard's chair.", "ライフガードの椅子に座る。"], quip: ["You saw a wave. It was fine.", "波を見た。大丈夫だった。"], rule: (e) => (e.key === "sit" && e.id === "beach-lifeguard" ? true : null) },
  { id: "dojo-bout", group: "town", tier: "bronze", motif: "shinai", hue: "#5a4a3a", name: ["Sensei Was Being Gentle", "先生は手加減していた"], how: ["Spar with the sensei at the dojo.", "道場で先生と手合わせする。"], quip: ["'Again,' said the sensei. Ominously.", "「もう一度」と先生。不穏に。"], rule: is("dojo.bout") },
  { id: "dojo-won", group: "town", tier: "gold", motif: "shinai-star", hue: "#7a5a2a", name: ["The Student Has Become… Lucky", "弟子は…運がよかった"], how: ["Win a bout against the sensei.", "先生との手合わせに勝つ。"], quip: ["The sensei has asked for a rematch. Please hide.", "先生が再戦を希望。隠れてください。"], rule: is("dojo.won") },
  { id: "shopper", group: "town", tier: "bronze", motif: "bag", hue: "#3a7a5a", name: ["Retail Therapy Arc", "買い物セラピー編"], how: ["Buy something in one of Seishore's shops.", "シーショアの店で何か買う。"], quip: ["Receipts: kept. Regrets: none.", "レシート保管、後悔なし。"], rule: starts("buy.") },
  { id: "bookworm", group: "town", tier: "bronze", motif: "book", hue: "#5a3a7a", name: ["Read the Room (Literally)", "文字どおり空気を読む"], how: ["Read a book at Hon-no-Mori, the secondhand bookshop.", "古本屋「本の森」で本を読む。"], quip: ["Chapter one: someone tunes a guitar for nine pages.", "第一章:9ページかけてギターを調律。"], rule: starts("book.") },
  { id: "livehouse", group: "town", tier: "silver", motif: "guitar", hue: "#6a2a5a", name: ["Local Legend (Tuesday Night)", "地元の伝説(火曜の夜)"], how: ["Play on Seilter's stage.", "Seilterのステージで演奏する。"], quip: ["The crowd: one fan and a light stick. Legendary.", "観客はファン1人とペンライト。伝説だ。"], rule: starts("livehouse.") },
  { id: "request", group: "town", tier: "bronze", motif: "note", hue: "#7a2a6a", name: ["Play the One Everyone Knows", "あの曲やって!"], how: ["Ask Seisoku Band for a song at Seilter.", "Seilterで星束バンドに曲をリクエストする。"], quip: ["They played a different one. It was better.", "違う曲だった。そっちの方がよかった。"], rule: starts("seilter.request") },
  { id: "setlist", group: "town", tier: "silver", motif: "setlist", hue: "#5a2a7a", goal: SONG_COUNT, name: ["Setlist Curator (Unpaid)", "セトリ担当(無給)"], how: ["Hear every song in Seisoku Band's set by asking for each.", "星束バンドの全曲をリクエストする。"], quip: ["The band has started taking requests from you personally.", "バンドはあなた専用のリクエスト窓口を作った。"], rule: after("seilter.request.") },
  { id: "drink-ticket", group: "town", tier: "bronze", motif: "glass", hue: "#a8642a", name: ["One-Drink Minimum, Maximum Vibes", "ワンドリンク制、気分は無制限"], how: ["Buy a drink at Seilter's bar.", "Seilterのバーでドリンクを買う。"], quip: ["The ticket was the real souvenir.", "本当のお土産はドリンクチケット。"], rule: starts("buy.seilter.") },
  { id: "drinkbar", group: "town", tier: "silver", motif: "refill", hue: "#2a7a8a", goal: 5, name: ["Free Refills Is a Lifestyle", "おかわり自由という生き方"], how: ["Help yourself at Hama Kitchen's drink bar five times.", "はまキッチンのドリンクバーで5回おかわりする。"], quip: ["Melon soda, cola, oolong, repeat. The famiresu way.", "メロンソーダ、コーラ、ウーロン茶、繰り返し。"], rule: (e) => (e.key === "drinkbar.refill" ? "+" : null) },
  { id: "konbini", group: "town", tier: "bronze", motif: "onigiri", hue: "#2a6a9a", name: ["Konbini Gourmet", "コンビニグルメ"], how: ["Buy something at Umi Mart, the konbini.", "コンビニ「うみマート」で何か買う。"], quip: ["You opened the onigiri wrapper right on the first try. Legend.", "おにぎりの包装を一発で開けた。伝説。"], rule: starts("buy.konbini.") },
  { id: "atm", group: "town", tier: "bronze", motif: "coins", hue: "#3a6a4a", name: ["Cash Is Still King Here", "ここではまだ現金が王様"], how: ["Take out cash at the konbini's ATM.", "コンビニのATMでお金を下ろす。"], quip: ["Fee: zero. Feelings: rich.", "手数料ゼロ、気分はお金持ち。"], rule: is("atm") },
  { id: "all-shops", group: "town", tier: "gold", motif: "receipt", hue: "#4a5a2a", goal: SHOP_COUNT, name: ["Shopping District Regular", "商店街の常連"], how: ["Buy something at every counter in Seishore: the vending machine, Umi Mart, Shiosai, Hama Kitchen, SeaBurger, Kissa Namioto and Seilter's bar.", "シーショアのすべての店で買う:自販機、うみマート、潮騒、はまキッチン、シーバーガー、波音、Seilterのバー。"], quip: ["The shopkeepers now know your order. And your name. And your business.", "店の人はもう注文も名前も事情も知っている。"], rule: (e) => (e.key.startsWith("buy.") ? (e.key.split(".")[1] || null) : null) },
  { id: "bibliophile", group: "town", tier: "silver", motif: "books", hue: "#4a2a5a", goal: BOOK_COUNT, name: ["Standing Reader, Professional", "プロの立ち読み"], how: ["Read every book on Hon-no-Mori's shelves.", "「本の森」の本をすべて読む。"], quip: ["Fumiko-san has stopped saying 'Can I help you?'", "文子さんは「何かお探しですか」と言わなくなった。"], rule: after("book.") },
  { id: "jam", group: "town", tier: "silver", motif: "drum", hue: "#8a3a2a", goal: INSTRUMENT_COUNT, name: ["Try Before You Buy (Never Buy)", "試奏だけして買わない人"], how: ["Try every instrument in the music shop.", "楽器店のすべての楽器を試奏する。"], quip: ["The staff have heard the same riff seven ways today.", "店員さんは今日、同じリフを7通り聴いた。"], rule: after("try.") },
  // --- the worlds ---
  { id: "moon", group: "worlds", tier: "silver", motif: "moon", hue: "#1a1a3a", name: ["One Sixth of a Commute", "通勤の6分の1"], how: ["Visit Seiza Moon.", "Seiza Moonを訪れる。"], quip: ["Jumping is mandatory now.", "ジャンプが義務になった。"], rule: (e) => (e.key === "world" && e.id === "moon" ? true : null) },
  { id: "hopper", group: "worlds", tier: "gold", motif: "globe", hue: "#2a5a7a", goal: 5, name: ["Frequent Flyer, Infrequent Sleeper", "旅好き、寝不足"], how: ["Visit five different worlds.", "5つの違うワールドを訪れる。"], quip: ["Your passport needs a passport.", "パスポートにパスポートが要る。"], rule: (e) => (e.key === "world" && e.id ? e.id : null) },
];

/** The last one: every other trophy. */
const ALL_BUT_LAST = TROPHIES.length;
TROPHIES.push({ id: "everything", group: "meta", tier: "platinum", motif: "crown", hue: "#2a2a2a", goal: ALL_BUT_LAST, name: ["Touch Grass (Virtually)", "(バーチャルで)外の空気を吸おう"], how: ["Earn every other trophy.", "ほかのトロフィーをすべて獲得する。"], quip: ["You did everything. Now go outside. Or don't. We're not your mum.", "全部やった。外へ行こう。行かなくてもいい。"], rule: (e) => (e.key === "trophy" && e.id !== "everything" ? (e.id ?? null) : null) });

export const GROUP_LABELS: Record<TrophyGroup, [string, string]> = {
  fishing: ["Fishing", "釣り"],
  rides: ["Rides", "乗りもの"],
  shrines: ["Shrines", "神社とお寺"],
  seiza: ["Seiza", "正座"],
  festival: ["Festival", "お祭り"],
  town: ["Town and beach", "町と浜"],
  worlds: ["Worlds", "ワールド"],
  meta: ["Everything", "すべて"],
};
export const TIER_LABELS: Record<Tier, [string, string]> = { bronze: ["Bronze", "ブロンズ"], silver: ["Silver", "シルバー"], gold: ["Gold", "ゴールド"], platinum: ["Platinum", "プラチナ"] };

// --- what you've earned, on this device ---------------------------------------------------

export interface TrophyState {
  /** Earned, and when (ms since 1970). */
  earned: Record<string, number>;
  /** Toward each: a count, or the different things so far. */
  progress: Record<string, number | string[]>;
  /** The last one earned, for its toast. */
  latest: { id: string; at: number } | null;
  /** The trophy page is open. */
  open: boolean;
  /** How many were just credited from before trophies existed, for one note. */
  restored: number;
}

const KEY = "seiza.trophies.v1";
/** The cookie every world on this domain reads (sharedTrophies.ts). */
const SHARED = "seiza_trophies";
/** What this page last wrote there, so an unchanged save doesn't rewrite it. */
let lastShared: string | null = null;
function load(): TrophyState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<TrophyState> | null;
    if (raw && typeof raw === "object") return { earned: raw.earned ?? {}, progress: raw.progress ?? {}, latest: null, open: false, restored: 0 };
  } catch {
    // Unreadable or blocked: start afresh.
  }
  return { earned: {}, progress: {}, latest: null, open: false, restored: 0 };
}

/** "everything": its set is the others earned, and it's earned with the last of them. */
function settleEverything(earned: Record<string, number>, progress: Record<string, number | string[]>, now = Date.now()) {
  const others = TROPHIES.filter((t) => t.id !== "everything" && earned[t.id]).map((t) => t.id);
  if (earned.everything) delete progress.everything;
  else if (others.length >= TROPHIES.length - 1) {
    earned.everything = now;
    delete progress.everything;
  } else if (others.length) progress.everything = others;
}

/** What the other worlds have earned, merged in quietly: no toast for a
 *  trophy won somewhere else. Pure, for the tests. */
export function mergeOthers(s: TrophyState, cookie: string | null): TrophyState {
  const remote = decodeShared(cookie);
  if (!remote) return s;
  const merged = mergeShared({ earned: s.earned, progress: s.progress }, remote);
  settleEverything(merged.earned, merged.progress);
  if (JSON.stringify([merged.earned, merged.progress]) === JSON.stringify([s.earned, s.progress])) return s;
  return { ...s, earned: merged.earned, progress: merged.progress };
}

export const trophies = createStore<TrophyState>(typeof localStorage === "undefined" ? { earned: {}, progress: {}, latest: null, open: false, restored: 0 } : startUp());

function startUp(): TrophyState {
  const s = withHistory(mergeOthers(load(), readSharedCookie(SHARED)));
  save(s);
  return s;
}

function save(s: TrophyState) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ earned: s.earned, progress: s.progress }));
  } catch {
    // Private window: for this visit.
  }
  // And for the other worlds, when it's changed.
  const shared = encodeShared(s, (id) => id === "everything");
  if (shared !== lastShared) {
    lastShared = shared;
    writeSharedCookie(SHARED, shared);
  }
}

// Back from another world's tab (or the installed app's): what's been earned there.
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    const s = trophies.get();
    const next = mergeOthers(s, readSharedCookie(SHARED));
    if (next === s) return;
    trophies.set(next);
    save(next);
  });
}

export function trophyById(id: string) {
  return TROPHIES.find((t) => t.id === id);
}

// --- what was done before trophies existed ----------------------------------------------
//
// Fishing, rides and seiza were already kept on this device, so anyone who
// had filled the fish log before this update finds the trophies waiting.
// Read on every load and merged, never replayed: a count takes the larger,
// a set takes the union, so nothing is counted twice, and a log that's
// since been trimmed (the ride log keeps 50) never takes anything away.

export interface History {
  /** The fish log: catches and best length (cm) per kind. */
  fish: Record<string, { count: number; best: number }>;
  /** Past rides: which vehicle, how far. */
  rides: { vehicle: string; distance: number }[];
  /** The longest seiza, in seconds. */
  seizaBest: number;
  /** A skateboard score at all means a skateboard ridden. */
  skateBest: number;
}

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export function readHistory(): History {
  const fish = readJson("seiza.fishlog.v1");
  const rides = readJson("seiza-ride-log");
  const num = (key: string) => {
    try {
      return Number(localStorage.getItem(key)) || 0;
    } catch {
      return 0;
    }
  };
  return {
    fish: fish && typeof fish === "object" ? (fish as History["fish"]) : {},
    rides: Array.isArray(rides) ? (rides as History["rides"]).filter((r) => r && typeof r.vehicle === "string") : [],
    seizaBest: num("seiza-best-seconds"),
    skateBest: num("seiza.skeitza.best"),
  };
}

/** The progress that history shows, per trophy: done, a count, or a set. */
export function historyProgress(h: History): Record<string, true | number | string[]> {
  const out: Record<string, true | number | string[]> = {};
  const fish = Object.entries(h.fish).filter(([, e]) => e && e.count > 0);
  const real = fish.filter(([id]) => FISH.some((f) => f.id === id && !f.junk));
  if (real.length) {
    out["first-catch"] = true;
    out["all-fish"] = real.map(([id]) => id);
    out.hundred = real.reduce((t, [, e]) => t + e.count, 0);
  }
  if (fish.some(([id]) => id === "tsinelas")) out.tsinelas = true;
  if (fish.some(([id]) => id === "malasugi")) out.marlin = true;
  if (real.some(([, e]) => e.best >= 100)) out["big-fish"] = true;

  const vehicles = [...new Set(h.rides.map((r) => r.vehicle))];
  if (h.skateBest > 0 && !vehicles.includes("skateboard")) vehicles.push("skateboard");
  if (vehicles.length) {
    out["first-ride"] = true;
    out["all-rides"] = vehicles.filter((v) => RIDES.includes(v));
  }
  if (vehicles.includes("moped")) out.moped = true;
  if (vehicles.includes("rover")) out.rover = true;
  if (h.rides.some((r) => r.distance >= 3000)) out["long-ride"] = true;
  // Not worlds: the ride log keeps the page's host, not the world's id.

  if (h.seizaBest >= 60) out["seiza-doze"] = true;
  if (h.seizaBest >= 180) out["seiza-agony"] = true;
  return out;
}

/** Merges history into the state, quietly: no fanfare, no toast, just a
 *  count of what it credited for a single "welcome back" note. Pure, for
 *  the tests. */
export function mergeHistory(s: TrophyState, h: History, now = Date.now()): TrophyState {
  const earned = { ...s.earned };
  const progress = { ...s.progress };
  let restored = 0;
  const earn = (id: string) => {
    if (earned[id]) return;
    earned[id] = now;
    restored++;
  };
  for (const [id, value] of Object.entries(historyProgress(h))) {
    const t = trophyById(id);
    if (!t || earned[id]) continue;
    const goal = t.goal ?? 1;
    if (value === true) earn(id);
    else if (typeof value === "number") {
      const have = Math.max(value, typeof progress[id] === "number" ? (progress[id] as number) : 0);
      if (have >= goal) earn(id);
      else progress[id] = have;
    } else {
      const set = [...new Set([...(Array.isArray(progress[id]) ? (progress[id] as string[]) : []), ...value])];
      if (set.length >= goal) earn(id);
      else progress[id] = set;
    }
  }
  // And the one for all the others.
  const before = Boolean(earned.everything);
  settleEverything(earned, progress, now);
  if (!before && earned.everything) restored++;
  if (JSON.stringify([earned, progress]) === JSON.stringify([s.earned, s.progress])) return s;
  return { ...s, earned, progress, restored };
}

function withHistory(s: TrophyState): TrophyState {
  return mergeHistory(s, readHistory());
}

/** How far along: done, out of. */
export function progressOf(t: Trophy, s: TrophyState = trophies.get()): [number, number] {
  const goal = t.goal ?? 1;
  if (s.earned[t.id]) return [goal, goal];
  const p = s.progress[t.id];
  return [Math.min(goal, Array.isArray(p) ? p.length : (p ?? 0)), goal];
}

/** Something happened: each trophy's rule has its say. Cheap: a few dozen
 *  little functions, and a write only when something changed. */
export function trophyEvent(key: string, detail: { id?: string; n?: number } = {}) {
  const e: TrophyEvent = { key, ...detail };
  let s = trophies.get();
  let changed = false;
  const won: string[] = [];
  for (const t of TROPHIES) {
    if (s.earned[t.id]) continue;
    const r = t.rule(e);
    if (r === null) continue;
    const goal = t.goal ?? 1;
    let have: number;
    if (r === true) have = goal;
    else if (r === "+") {
      have = ((s.progress[t.id] as number | undefined) ?? 0) + 1;
      s = { ...s, progress: { ...s.progress, [t.id]: have } };
      changed = true;
    } else {
      const set = (s.progress[t.id] as string[] | undefined) ?? [];
      if (set.includes(r)) continue;
      have = set.length + 1;
      s = { ...s, progress: { ...s.progress, [t.id]: [...set, r] } };
      changed = true;
    }
    if (have >= goal) {
      s = { ...s, earned: { ...s.earned, [t.id]: Date.now() }, latest: { id: t.id, at: performance.now() } };
      changed = true;
      won.push(t.id);
    }
  }
  if (!changed) return;
  trophies.set(s);
  save(s);
  for (const id of won) {
    earnedSound(trophyById(id)!.tier);
    for (const listener of earnListeners) listener(id);
    // Earning one counts toward the one for earning them all.
    trophyEvent("trophy", { id });
  }
}

const earnListeners = new Set<(id: string) => void>();
/** Told whenever one's earned (the headset buzzes). */
export function onTrophyEarned(listener: (id: string) => void) {
  earnListeners.add(listener);
  return () => void earnListeners.delete(listener);
}

export function openTrophies(open: boolean) {
  trophies.set({ ...trophies.get(), open });
}

// The fanfare: a rising arpeggio, longer for a better tier, and a shimmer.
function earnedSound(tier: Tier) {
  const v = voice(0.7, undefined, 18, 3);
  if (!v) return;
  const notes = tier === "platinum" ? [523, 659, 784, 1047, 1319, 1568] : tier === "gold" ? [523, 659, 784, 1047, 1319] : tier === "silver" ? [587, 740, 880, 1175] : [523, 659, 784];
  notes.forEach((f, k) => {
    toneHit(v, { frequency: f, duration: 0.32, gain: 0.09, type: "triangle", delay: k * 0.085 });
    toneHit(v, { frequency: f * 2, duration: 0.2, gain: 0.025, type: "sine", delay: k * 0.085 + 0.01 });
  });
  noiseHit(v, { frequency: 7000, duration: 0.6, gain: 0.03, q: 1.2, type: "bandpass", delay: notes.length * 0.085, attack: 0.05 });
}
