// What Seiza Moon's guide knows, in English and Japanese: the moon, its
// gravity and sky, the Earth from here, and the base. Real facts, kept
// simple; answered offline by Seiza's own small retriever, never a model.
import type { Knowledge, Persona, Place, Topic } from "../../../src/guides/brain";
import { DOMES, LANDER, ROVER } from "./moon";

const place = (id: string, label: string, labelJa: string, x: number, z: number): Place => ({ id, label, labelJa, at: [x, 0, z] });
const habitat = DOMES[0];
const greenhouse = DOMES[1];

const PLACES = {
  habitat: place("habitat", "the habitat dome", "居住ドーム", habitat.x, habitat.z + habitat.r + 2.5),
  greenhouse: place("greenhouse", "the greenhouse dome", "温室ドーム", greenhouse.x - greenhouse.r - 2.5, greenhouse.z),
  lander: place("lander", "the lander", "着陸船", LANDER.x + 3, LANDER.z + 2),
  rover: place("rover", "the rover", "探査車", ROVER.x + 2.5, ROVER.z + 1),
};

const topics: Topic[] = [
  {
    id: "where",
    title: "Where we are",
    answer:
      "You're on the Moon, about 384,000 km from Earth: a small research base on a plain of grey dust called regolith. Look up, high over the habitat: that's Earth. The Moon keeps the same face toward Earth, so from here Earth hangs in the same spot in the sky, day and night, and only its phase changes.",
    asks: ["where am i", "what is this place", "how far is earth", "moon", "distance to earth"],
    ja: { title: "ここはどこ", answer: "ここは月。地球から約38万4千キロ離れた、レゴリスという灰色の砂に覆われた平原の小さな研究基地です。居住ドームの上を見上げて。あれが地球。月はいつも同じ面を地球に向けているから、ここから見る地球は空の同じ場所にずっと浮かんでいて、満ち欠けだけが変わるんです。", asks: ["ここはどこ", "月", "地球までの距離"] },
  },
  {
    id: "gravity",
    title: "Gravity",
    answer:
      "Gravity here is about one sixth of Earth's, so you weigh a sixth as much. Try jumping: you go about six times as high and float down slowly. Astronauts found it easier to hop than to walk. It's also why a small rocket could take them home: leaving the Moon takes far less push than leaving Earth.",
    asks: ["gravity", "why do i jump so high", "low gravity", "weight", "jump", "how much do i weigh"],
    ja: { title: "重力", answer: "ここの重力は地球の約6分の1。体重も6分の1になります。ジャンプしてみて。6倍くらい高く跳んで、ゆっくり降りてくるでしょう。宇宙飛行士は歩くより跳ねる方が楽だったそうです。小さなロケットで地球に帰れたのも、月から飛び立つのは地球よりずっと少ない力で済むからなんです。", asks: ["重力", "ジャンプ", "体重"] },
  },
  {
    id: "sky",
    title: "The black sky",
    answer:
      "The sky is black even with the Sun up, because the Moon has almost no air to scatter sunlight the way Earth's blue sky does. That's also why the shadows are so sharp and so dark, and why the stars shine without twinkling. And no air means no sound outside: out here, it's silent.",
    asks: ["why is the sky black", "sky", "no air", "stars", "sound", "why is it quiet", "atmosphere", "shadows"],
    ja: { title: "黒い空", answer: "太陽が出ていても空が黒いのは、月にはほとんど空気がないから。地球の青空は空気が太陽の光を散らしているんです。だから影がくっきり真っ暗で、星はまたたかずに光ります。空気がないので、外では音も聞こえません。ここは静かな世界です。", asks: ["空が黒い", "空気", "星", "音", "影"] },
  },
  {
    id: "earth",
    title: "Earth from the Moon",
    answer:
      "Earth looks about four times as wide as the Moon looks from Earth, and much brighter. It goes through phases like the Moon does, the opposite way round: when Earth's people see a new moon, we see a full Earth. The faint light on the Moon's dark side at night is earthshine, sunlight bounced off Earth.",
    asks: ["earth", "why is earth half lit", "earth phases", "earthshine", "how big is earth"],
    ja: { title: "月から見た地球", answer: "地球は、地球から見る月の約4倍の大きさで、ずっと明るく見えます。月と同じように満ち欠けしますが、向きは逆。地球で新月の時、ここからは満地球(まんちきゅう)が見えるんです。夜の月をうっすら照らす光は地球照。地球に反射した太陽の光です。", asks: ["地球", "満ち欠け", "地球照"] },
  },
  {
    id: "day",
    title: "A day on the Moon",
    answer:
      "A day on the Moon, sunrise to sunrise, lasts about 29.5 Earth days: two weeks of sunlight, then two weeks of night. In the sun the ground reaches about 120 °C; at night it drops to about −170 °C. That's why the base is built to keep heat in and out, and why the solar panels need batteries for the long night.",
    asks: ["how long is a day", "day", "night", "temperature", "how hot", "how cold", "lunar day"],
    ja: { title: "月の一日", answer: "月の一日(日の出から次の日の出まで)は地球の約29.5日。2週間昼が続いて、2週間夜が続きます。日なたの地面は約120℃、夜は約−170℃まで下がります。だから基地は熱を防ぐ造りで、太陽電池には長い夜のための蓄電池が欠かせないんです。", asks: ["一日", "昼", "夜", "温度", "暑い", "寒い"] },
  },
  {
    id: "craters",
    title: "Craters",
    answer:
      "The craters are where rocks from space hit the Moon, over billions of years. With no wind or rain to wear them away, they stay. Each has a bowl, a raised rim, and a spray of dust thrown out around it. Walk out to one: the nearest big ones are a short way from the base.",
    asks: ["craters", "what are the holes", "crater", "rocks", "meteor"],
    ja: { title: "クレーター", answer: "クレーターは、何十億年もの間に宇宙から岩がぶつかった跡。風も雨もないので、削られずに残るんです。お椀のようなくぼみ、盛り上がったふち、まわりに飛び散った砂。基地から少し歩くと、大きなクレーターがありますよ。", asks: ["クレーター", "穴", "隕石"] },
  },
  {
    id: "base",
    title: "The base",
    answer:
      "The base is two domes: the habitat, where the crew eats, works and talks to Earth, and the greenhouse, where plants grow under lights in soil made from regolith. Outside are the lander that brought the crew, the rover for long drives, the solar panels, and the dish that talks to Earth. You can sit at the habitat's table, or take the rover for a drive.",
    asks: ["base", "what is here", "habitat", "dome", "where do they live", "rooms", "tour"],
    place: PLACES.habitat,
    ja: { title: "基地", answer: "基地はドームが2つ。乗組員が食事をしたり働いたり地球と話したりする居住ドームと、レゴリスから作った土で植物を育てる温室ドーム。外には乗組員を運んだ着陸船、遠出用の探査車、太陽電池パネル、地球と通信するアンテナがあります。居住ドームのテーブルや探査車に座れますよ。", asks: ["基地", "居住ドーム", "ドーム", "案内"] },
  },
  {
    id: "greenhouse",
    title: "The greenhouse",
    answer:
      "In the greenhouse, plants grow under pink-purple lights, the red and blue that plants use most. Growing food here means less to carry from Earth, and plants make oxygen and use up the carbon dioxide people breathe out. Scientists have really grown plants in Moon soil brought back by Apollo.",
    asks: ["greenhouse", "plants", "food", "how do you eat", "oxygen", "pink lights"],
    place: PLACES.greenhouse,
    ja: { title: "温室", answer: "温室では、ピンクがかった紫のライトの下で植物が育ちます。植物がいちばん使う赤と青の光です。ここで食べ物を育てれば地球から運ぶ量が減るし、植物は酸素を作って、人の吐く二酸化炭素を使ってくれます。アポロが持ち帰った月の土で、実際に植物を育てた研究もあるんですよ。", asks: ["温室", "植物", "食べ物", "酸素"] },
  },
  {
    id: "lander",
    title: "The lander",
    answer:
      "The lander is what brought the crew down from orbit: four legs to stand on uneven ground, gold foil to keep the Sun's heat off, and an engine underneath. On the Moon there's no air to slow you down, so you can't parachute; the engine does all the braking.",
    asks: ["lander", "rocket", "how did they get here", "spaceship", "gold foil"],
    place: PLACES.lander,
    ja: { title: "着陸船", answer: "着陸船は乗組員を軌道から降ろした乗り物。でこぼこの地面に立つ4本の脚、太陽の熱を防ぐ金色の断熱材、下にはエンジン。月には空気がないのでパラシュートは使えません。ブレーキは全部エンジンでかけるんです。", asks: ["着陸船", "ロケット", "宇宙船"] },
  },
  {
    id: "rover",
    title: "The rover",
    answer:
      "The rover is for going further than you'd want to walk in a suit. It runs on batteries charged by the solar panels, and its wire-mesh wheels grip the dust without needing air. Click it to drive: W or the pad to go where you look, A and D to go left or right, or in VR the right trigger to go and the left to brake. There's a second seat, so a friend can ride beside you, and when you get out it's back in its spot.",
    asks: ["rover", "car", "moon buggy", "drive", "vehicle"],
    place: PLACES.rover,
    ja: { title: "探査車", answer: "探査車は、宇宙服で歩くには遠い場所へ行くための乗り物。太陽電池で充電した電池で走り、金網のタイヤは空気なしで砂をつかみます。座ってみて。席は2つあります。", asks: ["探査車", "車", "ローバー"] },
  },
];

export const moonKnowledge = (): Knowledge => ({
  topics,
  bilingual: true,
  subject: "the Moon, its gravity and sky, the Earth from here, and the base",
  subjectJa: "月、重力と空、ここから見た地球、基地のこと",
  starters: ["Where am I?", "Why can I jump so high?", "Why is the sky black?", "What's that big blue planet?", "What's in the base?"],
  startersJa: ["ここはどこ?", "どうしてこんなに高く跳べるの?", "どうして空が黒いの?", "あの青い星は何?", "基地には何があるの?"],
  synonyms: { jumping: "jump", hop: "jump", planet: "earth", world: "earth", dust: "regolith", plant: "plants", buggy: "rover" },
});

export const MIRA: Persona = {
  name: "Mira",
  nameJa: "ミラ",
  self: "I'm Mira, the base's caretaker. I keep the lights on, the plants watered, and the visitors from bouncing into the antenna. Ask me anything about the Moon.",
  selfJa: "ミラです。この基地の管理人。明かりをつけて、植物に水をやって、お客さんがアンテナにぶつからないように見張ってます。月のこと、何でも聞いてね。",
  invite: "Ask me about the Moon, the gravity, the Earth up there, or the base.",
  inviteJa: "月のこと、重力のこと、空の地球のこと、基地のこと、何でも聞いて。",
};
