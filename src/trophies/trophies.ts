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
import { SEIKANSEN } from "../worlds/seikansen";
import { readSharedCookie, writeSharedCookie } from "../profile/sharedProfile";
import { decodeShared, encodeShared, mergeShared } from "./sharedTrophies";

export type Tier = "bronze" | "silver" | "gold" | "platinum";
export type TrophyGroup = "fishing" | "rides" | "outdoors" | "shrines" | "seiza" | "festival" | "town" | "food" | "together" | "fantasy" | "band" | "worlds" | "meta";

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
/** Built-in gestures in the menu, together gestures, fantasy's weapons and
 *  elements, band mode's instruments (all but the light stick), the pets,
 *  the foods and drinks a hand can hold (heat.ts's Consumable), and the
 *  sorbetes' flavours. Kept here as counts and lists rather than imported,
 *  so the trophies don't pull those modules in. */
const GESTURES = ["wave", "bow", "seiza", "nod", "clap", "cheer", "shrug", "point", "gassho", "raisehand", "dance"];
const TOGETHER = ["handshake", "highfive", "fistbump", "dap", "hug", "slowdance"];
const WEAPON_COUNT = 8;
const ELEMENT_COUNT = 8;
const INSTRUMENTS = ["drums", "kit", "taiko", "keys", "kulintang", "guitar", "ukulele", "electric", "bass", "violin", "shaker"];
const PETS = ["dog", "cat", "capybara"];
const FOODS = ["water", "tea", "coffeeCan", "cup", "onigiri", "sandwich", "meal", "sorbetes"];
const FLAVOUR_COUNT = 7;
/** Every stop on the Seikansen. */
const WORLD_COUNT = SEIKANSEN.worlds.length;
/** Which place a seat is in: its id without the numbers and sides that
 *  tell one bench or stool of a row from the next ("summit-bench-2-l" is
 *  "summit-bench"). */
export const placeOf = (seat: string) =>
  seat
    .split("-")
    .filter((part) => part && !/^[\d.]+$/.test(part) && part !== "l" && part !== "r")
    .join("-");
const sat = (prefix: string) => (e: TrophyEvent) => (e.key === "sit" && e.id?.startsWith(prefix) ? true : null);
const oneOf = (prefix: string, list: readonly string[]) => (e: TrophyEvent) => (e.key.startsWith(prefix) && list.includes(e.key.slice(prefix.length)) ? e.key.slice(prefix.length) : null);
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
  { id: "variety", group: "fishing", tier: "bronze", motif: "school", hue: "#3a8aa8", goal: 5, name: ["Variety Pack", "いろいろ詰め合わせ"], how: ["Catch five different kinds of fish.", "5種類の魚を釣る。"], quip: ["A balanced diet, from a balanced ocean.", "バランスのいい海から、バランスのいい食事。"], rule: (e) => (e.key === "fish.catch" && e.id && e.id !== "tsinelas" ? e.id : null) },
  { id: "catch-10", group: "fishing", tier: "bronze", motif: "hook", hue: "#2a5f8a", goal: 10, name: ["Dinner for the Barangay", "町内会の晩ごはん"], how: ["Catch ten fish.", "魚を10匹釣る。"], quip: ["Everyone's invited. Bring rice.", "全員招待。ごはんは持参で。"], rule: (e) => (e.key === "fish.catch" && e.id !== "tsinelas" ? "+" : null) },
  // --- rides ---
  { id: "first-ride", group: "rides", tier: "bronze", motif: "wheel", hue: "#b85a2f", name: ["Two Wheels, Zero Licence", "免許なし、車輪あり"], how: ["Get on any ride (ExerSeiza).", "乗りものに乗る(ExerSeiza)。"], quip: ["Insurance not included.", "保険は付いていません。"], rule: starts("ride.") },
  { id: "moped", group: "rides", tier: "bronze", motif: "moped", hue: "#c8402f", name: ["Vroom Vroom, Responsibly", "ブンブン、安全運転で"], how: ["Ride the moped.", "原付に乗る。"], quip: ["Helmet: imaginary. Vibes: real.", "ヘルメットは想像上、気分は本物。"], rule: is("ride.moped") },
  { id: "long-ride", group: "rides", tier: "silver", motif: "road", hue: "#8a6a2f", name: ["Are We There Yet?", "まだ着かないの?"], how: ["Ride three kilometres in one go.", "一度に3キロ走る。"], quip: ["We were not, in fact, there yet.", "まだ着いていなかった。"], rule: (e) => (e.key === "ride.distance" && (e.n ?? 0) >= 3000 ? true : null) },
  { id: "all-rides", group: "rides", tier: "gold", motif: "garage", hue: "#9a3a2a", goal: RIDES.length, name: ["Vehicle Collector (Garage Not Included)", "乗りものコレクター(車庫なし)"], how: ["Ride every ride: bike, skateboard, moped, rover and boat.", "自転車、スケボー、原付、ローバー、ボート、すべてに乗る。"], quip: ["Parking is now your problem.", "駐車場はあなたの問題になった。"], rule: (e) => (e.key.startsWith("ride.") && RIDES.includes(e.key.slice(5)) ? e.key.slice(5) : null) },
  { id: "chairlift", group: "rides", tier: "bronze", motif: "chairlift", hue: "#3d5a6e", name: ["Feet Dangling, Heart Racing", "足ぶらぶら、心臓ばくばく"], how: ["Ride the chairlift up Mt. Makiling.", "マキリン山のチェアリフトに乗る。"], quip: ["Do not drop your phone. You are holding a controller.", "スマホを落とさないで。持っているのはコントローラー。"], rule: (e) => (e.key === "lift.ride" || (e.key === "sit" && e.id?.startsWith("makiling-lift")) ? true : null) },
  { id: "rover", group: "rides", tier: "silver", motif: "rover", hue: "#4a4a6a", name: ["One Small Drive for a Person", "人には小さなドライブ"], how: ["Drive the rover on the Moon.", "月でローバーを運転する。"], quip: ["No speed limit. No road. No air.", "速度制限なし、道なし、空気なし。"], rule: (e) => (e.key === "rover.drive" || e.key === "ride.rover" ? true : null) },
  { id: "bike", group: "rides", tier: "bronze", motif: "wheel", hue: "#2f7a5a", name: ["Basket Case", "前カゴ族"], how: ["Ride the bike.", "自転車に乗る。"], quip: ["The basket holds one onigiri and all your dreams.", "カゴにはおにぎり1個と夢が全部入る。"], rule: is("ride.bike") },
  { id: "skateboard", group: "rides", tier: "bronze", motif: "skateboard", hue: "#6a3a8a", name: ["Sidewalk Surfer", "歩道のサーファー"], how: ["Ride the skateboard.", "スケボーに乗る。"], quip: ["Gravity: undefeated. You: trying.", "重力は無敗。あなたは挑戦中。"], rule: is("ride.skateboard") },
  { id: "boat", group: "rides", tier: "bronze", motif: "boat", hue: "#2a6a9a", name: ["Captain of a Very Small Ship", "とても小さな船の船長"], how: ["Take the boat out from the beach.", "浜からボートを出す。"], quip: ["Crew: you. Passengers: also you.", "乗組員はあなた。乗客もあなた。"], rule: is("ride.boat") },
  { id: "kickflip", group: "rides", tier: "bronze", motif: "skateboard", hue: "#8a3a6a", name: ["Kickflip, Allegedly", "キックフリップ(自称)"], how: ["Land a skateboard trick.", "スケボーのトリックを決める。"], quip: ["Nobody saw it. It counts.", "誰も見てない。でもカウント。"], rule: is("skate.landed") },
  { id: "skate-1000", group: "rides", tier: "silver", motif: "skateboard", hue: "#4a2a7a", name: ["Combo Meal, Large", "コンボ大盛り"], how: ["Land a skateboard combo worth 1,000 points.", "1,000点のスケボーコンボを決める。"], quip: ["Manual, flip, grab, spin, regret nothing.", "マニュアル、フリップ、グラブ、スピン、後悔なし。"], rule: (e) => (e.key === "skate.landed" && (e.n ?? 0) >= 1000 ? true : null) },
  { id: "bell", group: "rides", tier: "bronze", motif: "bell", hue: "#b8862a", goal: 20, name: ["Ding Ding, Coming Through", "チリンチリン、通ります"], how: ["Ring a bike's bell or sound a horn twenty times.", "ベルかクラクションを20回鳴らす。"], quip: ["The pigeons have filed a noise complaint.", "ハトから騒音の苦情。"], rule: (e) => (e.key === "bell.ring" ? "+" : null) },
  { id: "passenger", group: "rides", tier: "bronze", motif: "buddy", hue: "#a8542a", name: ["Backseat Driver", "後部座席の指示係"], how: ["Ride behind someone on their bike or moped.", "誰かの自転車か原付のうしろに乗る。"], quip: ["'Left. No, your other left.'", "「左。いや、もう片方の左。」"], rule: is("ride.behind") },
  { id: "lift-5", group: "rides", tier: "silver", motif: "chairlift", hue: "#2a4a6a", goal: 5, name: ["Season Pass Holder", "シーズンパス保持者"], how: ["Ride the chairlift five times.", "チェアリフトに5回乗る。"], quip: ["The operator now waves first.", "係員さんが先に手を振ってくれる。"], rule: (e) => (e.key === "lift.ride" ? "+" : null) },
  // --- outdoors ---
  { id: "summit", group: "outdoors", tier: "silver", motif: "mountain", hue: "#3a6a3a", name: ["Top of the Mountain, Bottom of the Snacks", "山頂、おやつは底をつく"], how: ["Sit on a bench at the summit of Mt. Makiling.", "マキリン山の山頂のベンチに座る。"], quip: ["The view was worth the legs.", "この景色は足の痛みに見合う。"], rule: sat("summit-bench") },
  { id: "campfire", group: "outdoors", tier: "bronze", motif: "fire", hue: "#a8462a", name: ["Marshmallows Not Included", "マシュマロは別売り"], how: ["Sit by the campfire.", "キャンプファイヤーのそばに座る。"], quip: ["Someone's about to tell a ghost story.", "誰かが怪談を始めそう。"], rule: sat("camp-chair") },
  { id: "tent", group: "outdoors", tier: "bronze", motif: "tent", hue: "#c8662f", name: ["Sleeping Bag Burrito", "寝袋ブリトー"], how: ["Lie down in the tent's sleeping bag.", "テントの寝袋に横になる。"], quip: ["Zipped in. Not coming out till breakfast.", "ファスナー閉めた。朝ごはんまで出ない。"], rule: sat("camp-bed") },
  { id: "lounger", group: "outdoors", tier: "bronze", motif: "umbrella", hue: "#2a8aa8", name: ["Do Not Disturb (Sunbathing)", "日光浴中につき起こさないで"], how: ["Lie on a sun lounger on the beach.", "浜辺のサンラウンジャーに寝そべる。"], quip: ["SPF: vibes.", "日焼け止め:気分。"], rule: sat("beach-lounger") },
  { id: "swim", group: "outdoors", tier: "bronze", motif: "waves", hue: "#1f6a9a", name: ["Breaststroke, Mostly", "だいたい平泳ぎ"], how: ["Swim in the sea.", "海で泳ぐ。"], quip: ["The capybara was faster. It always is.", "カピバラの方が速かった。いつもそう。"], rule: is("swim") },
  { id: "dive", group: "outdoors", tier: "bronze", motif: "diver", hue: "#1a5a8a", name: ["Holding My Breath", "息を止めて"], how: ["Dive under the sea.", "海に潜る。"], quip: ["Bubbles out, fish in. Not literally.", "泡は出て、魚は寄ってくる。"], rule: is("dive") },
  { id: "dive-deep", group: "outdoors", tier: "silver", motif: "diver", hue: "#123a6a", name: ["Three Metres Under", "水深3メートル"], how: ["Dive three metres deep.", "3メートルの深さまで潜る。"], quip: ["Your ears popped. The fish did not care.", "耳がツンとした。魚は気にしていない。"], rule: is("dive.deep") },
  { id: "dive-shark", group: "outdoors", tier: "silver", motif: "whaleshark", hue: "#2a4a6a", name: ["Gentle Giant", "やさしい巨人"], how: ["Swim near the whale shark.", "ジンベエザメのそばを泳ぐ。"], quip: ["The biggest fish in the sea, and it eats plankton.", "海でいちばん大きな魚。食べるのはプランクトン。"], rule: is("dive.shark") },
  { id: "dive-treasure", group: "outdoors", tier: "gold", motif: "chest", hue: "#8a6a1a", name: ["Finders Keepers (Not Really)", "見つけた者勝ち(ではない)"], how: ["Open the chest by the sunken balangay.", "沈んだバランガイのそばの宝箱を開ける。"], quip: ["The gold stays. The story's yours.", "金貨はそのまま。思い出は持ち帰り。"], rule: is("dive.treasure") },
  { id: "sitter-10", group: "outdoors", tier: "silver", motif: "chair", hue: "#6a5a3a", goal: 10, name: ["Professional Sitter", "プロの座り手"], how: ["Sit in ten different places.", "10か所の違う場所に座る。"], quip: ["Standing is for people with somewhere to be.", "立つのは用事がある人のもの。"], rule: (e) => (e.key === "sit" && e.id && !e.id.startsWith("ride-") ? placeOf(e.id) : null) },
  { id: "sitter-30", group: "outdoors", tier: "gold", motif: "chair", hue: "#8a6a2a", goal: 30, name: ["Chair Connoisseur", "椅子ソムリエ"], how: ["Sit in thirty different seats.", "30の違う席に座る。"], quip: ["You have opinions about lumbar support now.", "腰のサポートに一家言できた。"], rule: (e) => (e.key === "sit" && e.id && !e.id.startsWith("ride-") ? e.id : null) },
  // --- shrines ---
  { id: "shrine", group: "shrines", tier: "bronze", motif: "torii", hue: "#b8322a", name: ["Two Bows, Two Claps, One Wish", "二礼二拍手一願い"], how: ["Pray at the shrine.", "神社でお参りする。"], quip: ["The wish was 'better gacha luck'. Probably.", "願いはたぶん「ガチャ運」。"], rule: is("pray.shrine") },
  { id: "temizuya", group: "shrines", tier: "bronze", motif: "ladle", hue: "#3a7a8a", name: ["Wash Your Hands, Spiritually", "心の手洗い"], how: ["Rinse your hands at the temizuya.", "手水舎で手を清める。"], quip: ["Twenty seconds, with feeling.", "20秒、心をこめて。"], rule: is("shrine.temizuya") },
  { id: "omikuji", group: "shrines", tier: "bronze", motif: "omikuji", hue: "#a8323a", name: ["Gacha, But Make It Holy", "神聖なガチャ"], how: ["Draw an omikuji fortune.", "おみくじを引く。"], quip: ["Pity system: tie the bad ones to the rack.", "天井システム:凶は結んで帰る。"], rule: is("omikuji") },
  { id: "temple", group: "shrines", tier: "bronze", motif: "pagoda", hue: "#6a4a2a", name: ["An Incense-tive Plan", "お線香で作戦会議"], how: ["Pray at the temple.", "お寺でお参りする。"], quip: ["The smoke goes where the prayers go.", "煙は祈りと同じ方へ。"], rule: is("pray.temple") },
  { id: "pilgrim", group: "shrines", tier: "gold", motif: "stamp", hue: "#8a2a2a", goal: SHRINE_RITES.length, name: ["Spiritual Speedrun, Any%", "参拝RTA"], how: ["Do all four: the shrine, the temple, the temizuya and an omikuji.", "神社、お寺、手水舎、おみくじの4つをすべて。"], quip: ["The gods would like you to slow down.", "神さまは「ゆっくりで」と言っている。"], rule: (e) => (SHRINE_RITES.includes(e.key) ? e.key : null) },
  { id: "daikichi", group: "shrines", tier: "silver", motif: "daikichi", hue: "#c8302a", name: ["Daikichi Energy", "大吉オーラ"], how: ["Draw a great blessing (daikichi) from the omikuji.", "おみくじで大吉を引く。"], quip: ["Spend it wisely. Or on gacha.", "大切に使おう。またはガチャに。"], rule: is("omikuji.daikichi") },
  { id: "kyo", group: "shrines", tier: "bronze", motif: "knot", hue: "#4a3a5a", secret: true, name: ["Tied to the Rack", "結んで帰る"], how: ["Draw bad luck (kyō) from the omikuji.", "おみくじで凶を引く。"], quip: ["Tied up and left with the shrine. Not your problem now.", "結んで神社に預けた。もうあなたの問題じゃない。"], rule: is("omikuji.kyo") },
  { id: "omikuji-10", group: "shrines", tier: "silver", motif: "omikuji", hue: "#8a2a3a", goal: 10, name: ["Fortune Hunter", "運勢ハンター"], how: ["Draw ten omikuji fortunes.", "おみくじを10回引く。"], quip: ["Statistically, you're due for a daikichi.", "統計的には、そろそろ大吉。"], rule: (e) => (e.key === "omikuji" ? "+" : null) },
  { id: "regular", group: "shrines", tier: "silver", motif: "torii", hue: "#9a2a2a", goal: 10, name: ["On First-Name Terms with the Kami", "神さまと顔なじみ"], how: ["Pray ten times, at the shrine or the temple.", "神社かお寺で10回お参りする。"], quip: ["They've started saving you a spot.", "あなたの場所を取っておいてくれるようになった。"], rule: (e) => (e.key === "pray.shrine" || e.key === "pray.temple" ? "+" : null) },
  // --- seiza ---
  { id: "seiza-doze", group: "seiza", tier: "silver", motif: "zzz", hue: "#4a5a8a", name: ["Meditation? No, a Nap", "瞑想?いいえ、昼寝です"], how: ["Doze off kneeling in seiza.", "正座したまま居眠りする。"], quip: ["Enlightenment postponed.", "悟りは延期。"], rule: is("seiza.dozing") },
  { id: "seiza-agony", group: "seiza", tier: "gold", motif: "legs", hue: "#7a3a5a", secret: true, name: ["My Legs Have Left the Group", "足がグループを退出しました"], how: ["Stay in seiza until your legs give out.", "足が限界になるまで正座を続ける。"], quip: ["Pins, needles, and a new respect for chairs.", "しびれと、椅子への新たな敬意。"], rule: is("seiza.agony") },
  { id: "seiza-first", group: "seiza", tier: "bronze", motif: "cushion", hue: "#5a6a8a", name: ["Knees, Meet Floor", "ひざと床、はじめまして"], how: ["Kneel in seiza.", "正座する。"], quip: ["Correct posture. Questionable circulation.", "姿勢は正しい。血行は怪しい。"], rule: is("seiza.composed") },
  { id: "seiza-numb", group: "seiza", tier: "bronze", motif: "legs", hue: "#6a4a7a", name: ["Pins and Needles", "しびれてきた"], how: ["Stay in seiza until your feet go numb.", "足がしびれるまで正座する。"], quip: ["Your feet have entered airplane mode.", "足が機内モードに入りました。"], rule: is("seiza.numb") },
  // --- the festival ---
  { id: "seinabi", group: "festival", tier: "bronze", motif: "burst", hue: "#2a2a5a", name: ["Hanabi Hype Person", "花火の盛り上げ係"], how: ["Launch a Seinabi fireworks show (Edit panel).", "セイナビの花火を打ち上げる(編集パネル)。"], quip: ["Tamaya!", "たまや〜!"], rule: starts("seinabi.") },
  { id: "all-shows", group: "festival", tier: "silver", motif: "bursts", hue: "#3a2a6a", goal: 3, name: ["Festival Committee Chair", "花火大会実行委員長"], how: ["Launch all three shows: Matsuri, Yanagi and Senrin.", "祭り、柳、千輪の3つすべてを打ち上げる。"], quip: ["You are now responsible for the noise complaints.", "騒音の苦情はあなた宛てです。"], rule: (e) => (e.key.startsWith("seinabi.") ? e.key.slice(8) : null) },
  { id: "sorbetes", group: "festival", tier: "bronze", motif: "cone", hue: "#d86a8a", name: ["Brain Freeze, Any%", "頭キーンRTA"], how: ["Buy sorbetes from Mang Isko.", "マン・イスコからソルベテスを買う。"], quip: ["Ube, keso, tsokolate. In that order.", "ウベ、チーズ、チョコ。この順番で。"], rule: is("sorbetes.buy") },
  { id: "sorbetes-bun", group: "festival", tier: "bronze", motif: "bun", hue: "#c88a3a", name: ["Ice Cream Sandwich, Pinoy Style", "パンにはさんだアイス"], how: ["Have your sorbetes in a bun.", "ソルベテスをパンにはさんでもらう。"], quip: ["Bread and ice cream: a perfect marriage.", "パンとアイス、完璧な結婚。"], rule: (e) => (e.key === "sorbetes.buy" && e.id === "bun" ? true : null) },
  { id: "sorbetes-triple", group: "festival", tier: "bronze", motif: "cone", hue: "#b85a8a", name: ["Triple Scoop Logic", "三段重ねの理論"], how: ["Have three flavours of sorbetes at once.", "ソルベテスを3種盛りにする。"], quip: ["Why choose, when you can stack?", "選ばなくていい、重ねればいい。"], rule: (e) => (e.key === "sorbetes.buy" && (e.n ?? 0) >= 3 ? true : null) },
  { id: "sorbetes-all", group: "festival", tier: "silver", motif: "cone", hue: "#8a4ab8", goal: FLAVOUR_COUNT, name: ["Flavour of the Month, Every Month", "全部の味が今月の味"], how: ["Taste every one of Mang Isko's flavours.", "マン・イスコの味をすべて食べる。"], quip: ["Mang Isko has named a flavour after you. It's ube.", "イスコおじさんがあなたの名前の味を作った。ウベ味。"], rule: (e) => (e.key === "sorbetes.flavour" && e.id ? e.id : null) },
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
  { id: "drink-ticket", group: "food", tier: "bronze", motif: "glass", hue: "#a8642a", name: ["One-Drink Minimum, Maximum Vibes", "ワンドリンク制、気分は無制限"], how: ["Buy a drink at Seilter's bar.", "Seilterのバーでドリンクを買う。"], quip: ["The ticket was the real souvenir.", "本当のお土産はドリンクチケット。"], rule: starts("buy.seilter.") },
  { id: "drinkbar", group: "food", tier: "silver", motif: "refill", hue: "#2a7a8a", goal: 5, name: ["Free Refills Is a Lifestyle", "おかわり自由という生き方"], how: ["Help yourself at Hama Kitchen's drink bar five times.", "はまキッチンのドリンクバーで5回おかわりする。"], quip: ["Melon soda, cola, oolong, repeat. The famiresu way.", "メロンソーダ、コーラ、ウーロン茶、繰り返し。"], rule: (e) => (e.key === "drinkbar.refill" ? "+" : null) },
  { id: "konbini", group: "food", tier: "bronze", motif: "onigiri", hue: "#2a6a9a", name: ["Konbini Gourmet", "コンビニグルメ"], how: ["Buy something at Umi Mart, the konbini.", "コンビニ「うみマート」で何か買う。"], quip: ["You opened the onigiri wrapper right on the first try. Legend.", "おにぎりの包装を一発で開けた。伝説。"], rule: starts("buy.konbini.") },
  { id: "atm", group: "town", tier: "bronze", motif: "coins", hue: "#3a6a4a", name: ["Cash Is Still King Here", "ここではまだ現金が王様"], how: ["Take out cash at the konbini's ATM.", "コンビニのATMでお金を下ろす。"], quip: ["Fee: zero. Feelings: rich.", "手数料ゼロ、気分はお金持ち。"], rule: is("atm") },
  { id: "all-shops", group: "town", tier: "gold", motif: "receipt", hue: "#4a5a2a", goal: SHOP_COUNT, name: ["Shopping District Regular", "商店街の常連"], how: ["Buy something at every counter in Seishore: the vending machine, Umi Mart, Shiosai, Hama Kitchen, SeaBurger, Kissa Namioto and Seilter's bar.", "シーショアのすべての店で買う:自販機、うみマート、潮騒、はまキッチン、シーバーガー、波音、Seilterのバー。"], quip: ["The shopkeepers now know your order. And your name. And your business.", "店の人はもう注文も名前も事情も知っている。"], rule: (e) => (e.key.startsWith("buy.") ? (e.key.split(".")[1] || null) : null) },
  { id: "bibliophile", group: "town", tier: "silver", motif: "books", hue: "#4a2a5a", goal: BOOK_COUNT, name: ["Standing Reader, Professional", "プロの立ち読み"], how: ["Read every book on Hon-no-Mori's shelves.", "「本の森」の本をすべて読む。"], quip: ["Fumiko-san has stopped saying 'Can I help you?'", "文子さんは「何かお探しですか」と言わなくなった。"], rule: after("book.") },
  { id: "jam", group: "town", tier: "silver", motif: "drum", hue: "#8a3a2a", goal: INSTRUMENT_COUNT, name: ["Try Before You Buy (Never Buy)", "試奏だけして買わない人"], how: ["Try every instrument in the music shop.", "楽器店のすべての楽器を試奏する。"], quip: ["The staff have heard the same riff seven ways today.", "店員さんは今日、同じリフを7通り聴いた。"], rule: after("try.") },
  { id: "dojo-5", group: "town", tier: "silver", motif: "shinai", hue: "#4a3a2a", goal: 5, name: ["Bruises Build Character", "あざは人格を作る"], how: ["Spar with the sensei five times.", "先生と5回手合わせする。"], quip: ["The sensei now remembers your name. Ominous.", "先生があなたの名前を覚えた。不穏。"], rule: (e) => (e.key === "dojo.bout" ? "+" : null) },
  { id: "makiwara", group: "town", tier: "bronze", motif: "target", hue: "#7a5a3a", goal: 30, name: ["The Makiwara Had It Coming", "巻藁は覚悟していた"], how: ["Hit a practice target thirty times (Fantasy mode).", "練習台を30回打つ(ファンタジーモード)。"], quip: ["It's straw. It forgives you.", "わらだから、許してくれる。"], rule: (e) => (e.key === "fantasy.practice" ? "+" : null) },
  { id: "rakugo", group: "town", tier: "bronze", motif: "fan", hue: "#8a5a2a", name: ["The Futon Has Flown", "布団が吹っ飛んだ"], how: ["Take a seat for the rakugo teller at the yose café.", "寄席カフェで落語家の前に座る。"], quip: ["You laughed at the pun. You're one of us now.", "ダジャレで笑った。もう仲間だ。"], rule: sat("seishore-nishi-yose") },
  { id: "train", group: "town", tier: "bronze", motif: "train", hue: "#2a6a4a", name: ["Window Seat, Facing Forward", "進行方向の窓側席"], how: ["Take a seat on Seishore's train.", "シーショアの電車で席に座る。"], quip: ["The sea goes by. You go by. Everyone's going by.", "海が過ぎる。あなたも過ぎる。みんな過ぎていく。"], rule: sat("seishore-train") },
  { id: "bus", group: "town", tier: "bronze", motif: "bus", hue: "#d8742a", name: ["Next Stop: Everywhere", "次は、どこへでも"], how: ["Ride Nishi's orange loop bus.", "西町のオレンジの循環バスに乗る。"], quip: ["You pressed the stop button. Power.", "降車ボタンを押した。権力。"], rule: sat("seishore-bus") },
  { id: "borrow-bike", group: "town", tier: "bronze", motif: "wheel", hue: "#3a8a5a", name: ["Borrowed, Not Stolen", "借りただけ、盗んでない"], how: ["Borrow one of Nishi's free bikes.", "西町の無料自転車を借りる。"], quip: ["It finds its own way home. Unlike you.", "自転車は自分で帰る。あなたと違って。"], rule: is("bike") },
  // --- food and drink ---
  { id: "first-bite", group: "food", tier: "bronze", motif: "chopsticks", hue: "#a85a3a", name: ["Itadakimasu", "いただきます"], how: ["Eat or drink something.", "何か食べるか飲む。"], quip: ["Virtual calories. Real happiness.", "バーチャルなカロリー、本物の幸せ。"], rule: starts("eat.") },
  { id: "hydrate", group: "food", tier: "silver", motif: "drop", hue: "#2a7ab8", goal: 10, name: ["Hydration Station", "水分補給ステーション"], how: ["Drink water ten times.", "水を10回飲む。"], quip: ["Your virtual kidneys thank you.", "バーチャルな腎臓が感謝している。"], rule: (e) => (e.key === "eat.water" ? "+" : null) },
  { id: "faint", group: "food", tier: "bronze", motif: "sun", hue: "#c84a2a", secret: true, name: ["Should Have Brought an Umbrella", "日傘を持ってくるべきだった"], how: ["Faint from the heat.", "暑さで倒れる。"], quip: ["Please drink water. In real life too.", "水を飲んで。現実でも。"], rule: is("heat.faint") },
  { id: "tasting", group: "food", tier: "gold", motif: "bento", hue: "#8a3a2a", goal: FOODS.length, name: ["Tasting Menu", "食べ歩きコース"], how: ["Have one of everything: water, tea, a canned coffee, a cup of something, an onigiri, a sandwich, a meal, and sorbetes.", "水、お茶、缶コーヒー、カップの飲みもの、おにぎり、サンドイッチ、ごはん、ソルベテス、すべてを口にする。"], quip: ["The food critic in you has been unlocked.", "あなたの中の料理評論家が解放された。"], rule: oneOf("eat.", FOODS) },
  { id: "kissa", group: "food", tier: "silver", motif: "soda", hue: "#3a8a4a", goal: 2, name: ["Showa Retro Speedrun", "昭和レトロRTA"], how: ["Order the cream soda and the napolitan at Kissa Namioto.", "喫茶 波音でクリームソーダとナポリタンを頼む。"], quip: ["The jukebox approves.", "ジュークボックスも満足げ。"], rule: (e) => (e.key === "buy.kissa.cream" || e.key === "buy.kissa.napolitan" ? e.key.slice(10) : null) },
  { id: "hamburg", group: "food", tier: "bronze", motif: "plate", hue: "#8a4a2a", name: ["Family Restaurant Royalty", "ファミレスの王様"], how: ["Order the hamburg steak set at Hama Kitchen.", "はまキッチンでハンバーグセットを頼む。"], quip: ["Rice or bread? Yes.", "ライスかパン?両方。"], rule: is("buy.famiresu.hamburg") },
  { id: "burger", group: "food", tier: "bronze", motif: "burger", hue: "#a8642a", name: ["Upstairs Seating Only", "二階席専門"], how: ["Order a burger at SeaBurger.", "シーバーガーでバーガーを頼む。"], quip: ["Teriyaki sauce on the sleeve, as tradition demands.", "袖にてりやきソース、伝統どおり。"], rule: (e) => (e.key === "buy.burger.teri" || e.key === "buy.burger.shrimp" ? true : null) },
  { id: "vending", group: "food", tier: "bronze", motif: "can", hue: "#c83a3a", name: ["Coins In, Can Out", "コイン入れて、缶出てくる"], how: ["Buy something from a vending machine.", "自動販売機で何か買う。"], quip: ["That clunk. Best sound in Japan.", "あのガコン。日本一いい音。"], rule: starts("buy.vending.") },
  { id: "cafe", group: "food", tier: "bronze", motif: "coffee", hue: "#6a4a3a", name: ["Pour-Over Patience", "ハンドドリップの忍耐"], how: ["Order a hand-drip coffee at Shiosai.", "潮騒でハンドドリップを頼む。"], quip: ["Four minutes for one cup. Worth it.", "1杯に4分。その価値あり。"], rule: is("buy.cafe.drip") },
  { id: "pay-both", group: "food", tier: "bronze", motif: "card", hue: "#3a5a8a", goal: 2, name: ["Cashless? Cashful.", "キャッシュレス?キャッシュフル。"], how: ["Pay by card once and in cash once.", "カードと現金、両方で払う。"], quip: ["The wallet is a single, very confused entity.", "財布はひとつ、とても混乱中。"], rule: (e) => (e.key === "pay.card" || e.key === "pay.cash" ? e.key : null) },
  // --- together ---
  { id: "first-together", group: "together", tier: "bronze", motif: "hands", hue: "#b85a6a", name: ["Personal Space: Negotiated", "パーソナルスペース、交渉成立"], how: ["Do a together gesture with someone (they say yes first).", "誰かといっしょのジェスチャーをする(相手の同意のあとで)。"], quip: ["Consent: the best ice-breaker.", "同意は最高のアイスブレイク。"], rule: starts("together.") },
  { id: "hug", group: "together", tier: "bronze", motif: "heart", hue: "#c84a6a", name: ["Hug Received, Hug Returned", "ハグ受信、ハグ返信"], how: ["Hug someone.", "誰かとハグする。"], quip: ["Ten out of ten. Would hug again.", "10点満点。またハグしたい。"], rule: is("together.hug") },
  { id: "highfive", group: "together", tier: "bronze", motif: "palm", hue: "#d8842a", name: ["Up Top!", "イェーイ!"], how: ["High-five someone.", "誰かとハイタッチする。"], quip: ["Nobody left hanging.", "誰も置いてけぼりにしない。"], rule: is("together.highfive") },
  { id: "slowdance", group: "together", tier: "silver", motif: "hearts", hue: "#8a3a7a", name: ["Prom, But Virtual", "バーチャルなプロム"], how: ["Slow dance with someone.", "誰かとスローダンスを踊る。"], quip: ["Nobody stepped on anyone's feet. Probably.", "誰も足を踏まなかった。たぶん。"], rule: is("together.slowdance") },
  { id: "all-together", group: "together", tier: "gold", motif: "hands", hue: "#9a3a5a", goal: TOGETHER.length, name: ["Social Butterfly, Certified", "認定・社交の蝶"], how: ["Do every together gesture: handshake, high five, fist bump, dap, hug, and slow dance.", "握手、ハイタッチ、グータッチ、ダップ、ハグ、スローダンス、すべてをする。"], quip: ["Your friends list called. It's full.", "フレンドリストから連絡。満員です。"], rule: oneOf("together.", TOGETHER) },
  { id: "gesture", group: "together", tier: "bronze", motif: "wave", hue: "#4a7aa8", name: ["Body Language Learner", "ボディランゲージ入門"], how: ["Use a gesture.", "ジェスチャーを使う。"], quip: ["Words are overrated anyway.", "言葉なんて過大評価。"], rule: (e) => (e.key === "gesture" && e.id && GESTURES.includes(e.id) ? true : null) },
  { id: "all-gestures", group: "together", tier: "silver", motif: "wave", hue: "#3a5a9a", goal: GESTURES.length, name: ["Fluent in Emote", "エモート、ペラペラ"], how: ["Use every gesture in the menu.", "メニューのジェスチャーをすべて使う。"], quip: ["You could do a whole speech without a microphone.", "マイクなしでスピーチできる。"], rule: (e) => (e.key === "gesture" && e.id && GESTURES.includes(e.id) ? e.id : null) },
  { id: "pat", group: "together", tier: "bronze", motif: "paw", hue: "#8a6a3a", name: ["Good Boy Detector", "いい子センサー"], how: ["Pat a pet.", "ペットをなでる。"], quip: ["Verdict: good. They're all good.", "判定:いい子。全員いい子。"], rule: is("pet.pat") },
  { id: "pat-20", group: "together", tier: "silver", motif: "paw", hue: "#6a4a2a", goal: 20, name: ["Head Pat Economy", "なでなで経済"], how: ["Pat pets twenty times.", "ペットを20回なでる。"], quip: ["Payment accepted in pats only.", "お支払いはなでなでのみ。"], rule: (e) => (e.key === "pet.pat" ? "+" : null) },
  { id: "all-pets", group: "together", tier: "silver", motif: "paw", hue: "#7a5a3a", goal: PETS.length, name: ["Capybara Was Always the Answer", "答えはいつもカピバラ"], how: ["Bring each kind of pet along: a dog, a cat, and a capybara.", "犬、猫、カピバラ、すべてのペットを連れて歩く。"], quip: ["The capybara is unbothered by this achievement.", "カピバラはこの実績に動じない。"], rule: (e) => (e.key === "pet.adopt" && e.id && PETS.includes(e.id) ? e.id : null) },
  // --- fantasy ---
  { id: "first-ko", group: "fantasy", tier: "bronze", motif: "fist", hue: "#a83a3a", name: ["Critical Hit!", "クリティカル!"], how: ["Knock someone out in Fantasy mode.", "ファンタジーモードで誰かをノックアウトする。"], quip: ["They'll be back in a second. Literally.", "すぐ戻ってくる。文字どおり。"], rule: is("fantasy.k") },
  { id: "ko-10", group: "fantasy", tier: "silver", motif: "fist", hue: "#8a2a2a", goal: 10, name: ["Leaderboard Material", "ランキング入り候補"], how: ["Knock out ten opponents.", "10回ノックアウトする。"], quip: ["Mercy is a stat you didn't level.", "慈悲は上げなかったステータス。"], rule: (e) => (e.key === "fantasy.k" ? "+" : null) },
  { id: "knocked-out", group: "fantasy", tier: "bronze", motif: "dizzy", hue: "#5a4a7a", name: ["Respawning…", "リスポーン中…"], how: ["Get knocked out.", "ノックアウトされる。"], quip: ["A strategic nap.", "戦略的な昼寝。"], rule: is("fantasy.d") },
  { id: "assist", group: "fantasy", tier: "bronze", motif: "palm", hue: "#3a6a8a", name: ["Team Player", "チームプレイヤー"], how: ["Land a hit on someone a teammate then knocks out.", "誰かに当てて、仲間がノックアウトする。"], quip: ["You softened them up. Teamwork.", "あなたが削った。チームワーク。"], rule: is("fantasy.a") },
  { id: "combo-10", group: "fantasy", tier: "silver", motif: "lightning", hue: "#c8a02a", name: ["Button Masher, Professional", "プロの連打職人"], how: ["Chain ten hits in a combo.", "10連続コンボを決める。"], quip: ["Your thumb has a six-pack now.", "親指に腹筋が割れた。"], rule: (e) => (e.key === "fantasy.combo" && (e.n ?? 0) >= 10 ? true : null) },
  { id: "special", group: "fantasy", tier: "bronze", motif: "orb", hue: "#6a3aa8", name: ["Ultimate Ready", "必殺技、準備完了"], how: ["Unleash a special.", "必殺技を放つ。"], quip: ["You shouted its name. In your head. Probably.", "技名を叫んだ。心の中で。たぶん。"], rule: is("fantasy.special") },
  { id: "all-elements", group: "fantasy", tier: "gold", motif: "elements", hue: "#3a2a6a", goal: ELEMENT_COUNT, name: ["Elemental Completionist", "全属性コンプリート"], how: ["Unleash a special in every element.", "すべての属性で必殺技を放つ。"], quip: ["The weather forecast is now just you.", "天気予報はもうあなたのこと。"], rule: (e) => (e.key === "fantasy.special" && e.id ? e.id : null) },
  { id: "summon", group: "fantasy", tier: "bronze", motif: "skull", hue: "#4a2a5a", name: ["Skeleton Crew", "骸骨クルー"], how: ["Raise the undead with a necromancer's rod.", "ネクロマンサーの杖で死者を呼び起こす。"], quip: ["They work for free. They have no choice.", "無給で働く。選択肢がない。"], rule: is("fantasy.summon") },
  { id: "starfall", group: "fantasy", tier: "bronze", motif: "orb", hue: "#2a4a8a", name: ["Make a Wish", "流れ星に願いを"], how: ["Call down a falling star as a mage.", "魔法使いとして流れ星を落とす。"], quip: ["It was a wish. A very pointed wish.", "願いごとだった。とても鋭い願いごと。"], rule: is("fantasy.starfall") },
  { id: "all-weapons", group: "fantasy", tier: "gold", motif: "shinai-star", hue: "#6a4a1a", goal: WEAPON_COUNT, name: ["Armoury Tour", "武器庫ツアー"], how: ["Knock someone out with every weapon.", "すべての武器でノックアウトする。"], quip: ["Even the bow. Especially the bow.", "弓でも。特に弓で。"], rule: (e) => (e.key === "fantasy.k" && e.id ? e.id : null) },
  // --- band ---
  { id: "first-note", group: "band", tier: "bronze", motif: "note", hue: "#6a2a8a", name: ["Garage Band, Minus the Garage", "ガレージのないガレージバンド"], how: ["Play an instrument in Band mode.", "バンドモードで楽器を演奏する。"], quip: ["The neighbours have been informed.", "ご近所には連絡済み。"], rule: oneOf("band.", INSTRUMENTS) },
  { id: "lightstick", group: "band", tier: "bronze", motif: "lightstick", hue: "#c83a8a", name: ["Front Row Energy", "最前列の熱量"], how: ["Wave a light stick.", "ペンライトを振る。"], quip: ["Your arm is tired. Your heart is not.", "腕は疲れた。心は疲れない。"], rule: is("band.lightstick") },
  { id: "taiko", group: "band", tier: "bronze", motif: "drum", hue: "#a8322a", name: ["Don, Don, Ka!", "ドン、ドン、カッ!"], how: ["Play the taiko.", "太鼓を叩く。"], quip: ["Felt in the chest, heard in the next town.", "胸に響き、隣町まで聞こえる。"], rule: is("band.taiko") },
  { id: "kulintang", group: "band", tier: "bronze", motif: "gong", hue: "#b8862a", name: ["Gong Show (Respectfully)", "ゴングの調べ(敬意をこめて)"], how: ["Play the kulintang.", "クリンタンを演奏する。"], quip: ["Eight gongs, one very happy you.", "ゴング8つ、とても幸せなあなた1人。"], rule: is("band.kulintang") },
  { id: "all-instruments", group: "band", tier: "gold", motif: "drum", hue: "#5a2a6a", goal: INSTRUMENTS.length, name: ["One-Person Band", "ひとりバンド"], how: ["Play every instrument in Band mode.", "バンドモードのすべての楽器を演奏する。"], quip: ["You're the whole lineup. Merch is just your face.", "メンバー全員があなた。グッズはあなたの顔。"], rule: oneOf("band.", INSTRUMENTS) },
  // --- the worlds ---
  { id: "moon", group: "worlds", tier: "silver", motif: "moon", hue: "#1a1a3a", name: ["One Sixth of a Commute", "通勤の6分の1"], how: ["Visit Seiza Moon.", "Seiza Moonを訪れる。"], quip: ["Jumping is mandatory now.", "ジャンプが義務になった。"], rule: (e) => (e.key === "world" && e.id === "moon" ? true : null) },
  { id: "board", group: "worlds", tier: "bronze", motif: "ticket", hue: "#2a4a8a", name: ["All Aboard the Seikansen", "星環線にご乗車ください"], how: ["Board a train to another world from a station or the departures board.", "駅か発車案内から、ほかのワールドへの列車に乗る。"], quip: ["Please mind the gap between the worlds.", "ワールドの間にご注意ください。"], rule: is("board") },
  { id: "all-worlds", group: "worlds", tier: "gold", motif: "train", hue: "#1a3a6a", goal: WORLD_COUNT, name: ["Seikansen Season Pass", "星環線の定期券"], how: ["Visit every world on the Seikansen line.", "星環線のすべてのワールドを訪れる。"], quip: ["The conductor knows your name, your seat and your snack.", "車掌さんは名前も席もおやつも知っている。"], rule: (e) => (e.key === "world" && e.id ? e.id : null) },
  { id: "moon-console", group: "worlds", tier: "bronze", motif: "console", hue: "#2a2a4a", name: ["Houston, I Have a Chair", "ヒューストン、椅子があります"], how: ["Take a seat at the Moon base's console.", "月面基地のコンソールに座る。"], quip: ["You pressed nothing. The base thanks you.", "何も押さなかった。基地は感謝している。"], rule: sat("moon-console") },
  { id: "moon-bunk", group: "worlds", tier: "bronze", motif: "bed", hue: "#3a3a5a", name: ["Sleeping in a Sixth of Gravity", "6分の1重力で眠る"], how: ["Lie down in a bunk on the Moon.", "月の二段ベッドに横になる。"], quip: ["You floated off the mattress twice.", "マットレスから2回浮いた。"], rule: sat("moon-bunk") },
  { id: "greenhouse", group: "worlds", tier: "bronze", motif: "sprout", hue: "#2a5a3a", name: ["Space Gardener", "宇宙の庭師"], how: ["Sit in the Moon base's greenhouse.", "月面基地の温室に座る。"], quip: ["The lettuce is doing better than you.", "レタスの方が元気。"], rule: sat("moon-gh-") },
  { id: "guide", group: "worlds", tier: "bronze", motif: "question", hue: "#4a6a8a", name: ["Curious Traveller", "好奇心旺盛な旅人"], how: ["Ask a guide about something.", "ガイドに何か質問する。"], quip: ["They had an answer. They always have an answer.", "答えがあった。いつも答えがある。"], rule: (e) => (e.key.startsWith("asked.") && e.key !== "asked.unanswered" ? true : null) },
  { id: "stumped", group: "worlds", tier: "bronze", motif: "question", hue: "#6a3a3a", secret: true, name: ["Stumped the Guide", "ガイドを困らせた"], how: ["Ask a guide something it can't answer.", "ガイドが答えられない質問をする。"], quip: ["It's thinking about it. Forever.", "考えている。永遠に。"], rule: is("asked.unanswered") },
  { id: "gallery", group: "worlds", tier: "silver", motif: "frame", hue: "#7a3a2a", goal: 5, name: ["Gallery Regular", "ギャラリーの常連"], how: ["Look closely at five works in Seisugbo's collection.", "Seisugboのコレクションから5点をじっくり見る。"], quip: ["You stood at a respectful distance. Mostly.", "ちょうどいい距離で見た。だいたい。"], rule: after("piece.") },
  { id: "cards", group: "worlds", tier: "silver", motif: "cards", hue: "#2a5a5a", goal: 5, name: ["Read the Whole Campus", "キャンパスを読み尽くす"], how: ["Read five of Seinag's information cards.", "Seinagの案内カードを5枚読む。"], quip: ["You now know where the microgrid is. Use this power wisely.", "マイクログリッドの場所を知った。賢く使おう。"], rule: after("card.") },
  { id: "hopper", group: "worlds", tier: "gold", motif: "globe", hue: "#2a5a7a", goal: 5, name: ["Frequent Flyer, Infrequent Sleeper", "旅好き、寝不足"], how: ["Visit five different worlds.", "5つの違うワールドを訪れる。"], quip: ["Your passport needs a passport.", "パスポートにパスポートが要る。"], rule: (e) => (e.key === "world" && e.id ? e.id : null) },
];

/** The last one: every other trophy. */
const ALL_BUT_LAST = TROPHIES.length;
TROPHIES.push({ id: "everything", group: "meta", tier: "platinum", motif: "crown", hue: "#2a2a2a", goal: ALL_BUT_LAST, name: ["Touch Grass (Virtually)", "(バーチャルで)外の空気を吸おう"], how: ["Earn every other trophy.", "ほかのトロフィーをすべて獲得する。"], quip: ["You did everything. Now go outside. Or don't. We're not your mum.", "全部やった。外へ行こう。行かなくてもいい。"], rule: (e) => (e.key === "trophy" && e.id !== "everything" ? (e.id ?? null) : null) });

export const GROUP_LABELS: Record<TrophyGroup, [string, string]> = {
  fishing: ["Fishing", "釣り"],
  rides: ["Rides", "乗りもの"],
  outdoors: ["Outdoors", "アウトドア"],
  shrines: ["Shrines", "神社とお寺"],
  seiza: ["Seiza", "正座"],
  festival: ["Festival", "お祭り"],
  town: ["Town and beach", "町と浜"],
  food: ["Food and drink", "食べものと飲みもの"],
  together: ["Together", "いっしょに"],
  fantasy: ["Fantasy", "ファンタジー"],
  band: ["Band", "バンド"],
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

// Progress alone (a bell rung, a practice hit) is saved a moment later, in
// one go, rather than on every event: storage and the cookie are written at
// most every couple of seconds however busy things get. Earning one saves
// at once; leaving the page saves what's waiting.
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function saveSoon() {
  if (saveTimer !== null) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    save(trophies.get());
  }, 2000);
}
function saveNow() {
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = null;
  save(trophies.get());
}

// Back from another world's tab (or the installed app's): what's been earned there.
if (typeof document !== "undefined") {
  addEventListener("pagehide", () => {
    if (saveTimer !== null) saveNow();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") {
      if (saveTimer !== null) saveNow();
      return;
    }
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
  /** Fantasy mode's record per weapon: knockouts, times knocked out, assists, best combo. */
  fantasy: Record<string, { k: number; d: number; a: number; combo: number }>;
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
  const fantasy = readJson("seiza-fantasy-record");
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
    fantasy: fantasy && typeof fantasy === "object" ? (fantasy as History["fantasy"]) : {},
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

  if (h.skateBest > 0) {
    out.skateboard = true;
    out.kickflip = true;
  }
  if (h.skateBest >= 1000) out["skate-1000"] = true;

  const weapons = Object.entries(h.fantasy).filter(([, r]) => r && typeof r === "object");
  const sum = (what: "k" | "d" | "a") => weapons.reduce((t, [, r]) => t + (Number(r[what]) || 0), 0);
  if (sum("k") > 0) {
    out["first-ko"] = true;
    out["ko-10"] = sum("k");
    out["all-weapons"] = weapons.filter(([, r]) => Number(r.k) > 0).map(([w]) => w);
  }
  if (sum("d") > 0) out["knocked-out"] = true;
  if (sum("a") > 0) out.assist = true;
  if (weapons.some(([, r]) => Number(r.combo) >= 10)) out["combo-10"] = true;

  if (h.seizaBest > 0) out["seiza-first"] = true;
  if (h.seizaBest >= 60) out["seiza-doze"] = true;
  if (h.seizaBest >= 120) out["seiza-numb"] = true;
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

/** Something happened: each trophy's rule has its say. Cheap: a hundred-odd
 *  one-line functions (microseconds), no network at all, and storage
 *  written only when something changed, progress batched (saveSoon). The
 *  busy callers tell it only what can matter: band mode once per
 *  instrument a visit, fantasy's combo only at the length that counts. */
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
  if (won.length) saveNow();
  else saveSoon();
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
