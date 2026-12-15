import * as THREE from "three";
import { createStore } from "../addons/store";
import { skyState } from "./skyState";

/**
 * Seigazing: the real constellations in Seiza's night sky. 星座, seiza, is
 * "constellation": the name was always about these. Their brighter stars
 * sit where they really are, for the sky's site and simulated instant (its
 * own clock, the sun's), turning through the night with the sky's random
 * field of fainter stars (SunsetSky), which turns with them. Look up on a
 * clear night and their figures and names come out; a name tells you about
 * its constellation (ConstellationCard, or a headset's own panel).
 *
 * Positions are J2000 right ascension (hours) and declination (degrees),
 * to the arcminute, and visual magnitudes, from the standard catalogues
 * (Yale Bright Star Catalogue values). Precession since 2000 is a third of
 * a degree: nothing at this scale.
 */

export interface SkyStar {
  /** Right ascension, hours; declination, degrees. */
  ra: number;
  dec: number;
  /** Visual magnitude (smaller is brighter); 9 for a point only a figure's
   *  line uses, already drawn by another constellation (Alpheratz). */
  mag: number;
  /** A warm (orange or red) star: Betelgeuse, Antares. */
  warm?: boolean;
}

export interface Constellation {
  id: string;
  name: [string, string];
  stars: SkyStar[];
  /** Its figure: pairs of indices into `stars`. */
  lines: [number, number][];
  /** When it's up in the evening from the Philippines. */
  when: [string, string];
  /** What to know about it. */
  about: [string, string];
}

const s = (ra: number, dec: number, mag: number, warm = false): SkyStar => ({ ra, dec, mag, warm });

export const CONSTELLATIONS: Constellation[] = [
  {
    id: "orion",
    name: ["Orion", "オリオン座"],
    // Betelgeuse, Rigel, Bellatrix, Saiph, Alnitak, Alnilam, Mintaka, Meissa
    stars: [s(5.919, 7.407, 0.5, true), s(5.242, -8.202, 0.1), s(5.419, 6.35, 1.6), s(5.796, -9.67, 2.1), s(5.679, -1.943, 1.8), s(5.604, -1.202, 1.7), s(5.533, -0.299, 2.2), s(5.586, 9.934, 3.4)],
    lines: [[7, 0], [7, 2], [0, 4], [2, 6], [6, 5], [5, 4], [4, 3], [6, 1]],
    when: ["December to April evenings", "12月〜4月の夕方"],
    about: [
      "The hunter. The three stars of his belt are the Tatlong Maria, the Three Marys, in the Philippines. Betelgeuse, his red shoulder, is a supergiant that will one day explode.",
      "狩人オリオン。ベルトの三つ星はフィリピンでは「タトロン・マリア(三人のマリア)」。赤い肩のベテルギウスは、いつか超新星爆発を起こす赤色超巨星。",
    ],
  },
  {
    id: "taurus",
    name: ["Taurus", "おうし座"],
    // Aldebaran, Elnath, ζ, ε (Ain), γ, δ¹, Alcyone (the Pleiades)
    stars: [s(4.599, 16.509, 0.9, true), s(5.438, 28.608, 1.7), s(5.628, 21.143, 3.0), s(4.477, 19.18, 3.5, true), s(4.33, 15.628, 3.7), s(4.382, 17.543, 3.8), s(3.791, 24.105, 2.9)],
    lines: [[4, 5], [5, 3], [3, 1], [4, 0], [0, 2]],
    when: ["November to March evenings", "11月〜3月の夕方"],
    about: [
      "The bull, with red Aldebaran for its eye. Over its shoulder, the Pleiades: Subaru in Japanese, the little cluster on the car maker's badge.",
      "おうし座。赤く光る目はアルデバラン。肩のあたりのプレアデス星団は「すばる」で、自動車メーカーのエンブレムもこの星団。",
    ],
  },
  {
    id: "gemini",
    name: ["Gemini", "ふたご座"],
    // Castor, Pollux, Alhena, Mebsuta (ε), Wasat (δ), Mekbuda (ζ), Tejat (μ)
    stars: [s(7.577, 31.888, 1.6), s(7.755, 28.026, 1.1, true), s(6.629, 16.399, 1.9), s(6.732, 25.131, 3.0), s(7.335, 21.982, 3.5), s(7.069, 20.57, 3.8), s(6.383, 22.514, 2.9, true)],
    lines: [[0, 1], [0, 3], [3, 6], [1, 4], [4, 5], [5, 2]],
    when: ["January to April evenings", "1月〜4月の夕方"],
    about: ["The twins, Castor and Pollux. Castor is six stars in one: three pairs, all circling each other.", "ふたご座のカストルとポルックス。カストルは実は6つの星が組になった連星。"],
  },
  {
    id: "canis-major",
    name: ["Canis Major", "おおいぬ座"],
    // Sirius, Mirzam, Adhara, Wezen, Aludra
    stars: [s(6.753, -16.716, -1.46), s(6.378, -17.956, 2.0), s(6.977, -28.972, 1.5), s(7.14, -26.393, 1.8), s(7.402, -29.303, 2.4)],
    lines: [[1, 0], [0, 3], [3, 2], [3, 4]],
    when: ["January to April evenings", "1月〜4月の夕方"],
    about: [
      "The great dog, with Sirius: the brightest star in the night sky, 8.6 light-years away. With Procyon and Betelgeuse it makes the Winter Triangle.",
      "おおいぬ座のシリウスは夜空でいちばん明るい恒星(8.6光年)。プロキオン、ベテルギウスと「冬の大三角」をつくる。",
    ],
  },
  {
    id: "canis-minor",
    name: ["Canis Minor", "こいぬ座"],
    // Procyon, Gomeisa
    stars: [s(7.655, 5.225, 0.4), s(7.453, 8.289, 2.9)],
    lines: [[0, 1]],
    when: ["January to April evenings", "1月〜4月の夕方"],
    about: ["The little dog. Procyon means 'before the dog': it rises a little ahead of Sirius.", "こいぬ座のプロキオンは「犬の前に」の意味。シリウスより少し先に昇る。"],
  },
  {
    id: "leo",
    name: ["Leo", "しし座"],
    // Regulus, Denebola, Algieba, Zosma, Chertan, η, Adhafera, Rasalas (μ), ε
    stars: [s(10.14, 11.967, 1.4), s(11.818, 14.572, 2.1), s(10.333, 19.842, 2.0, true), s(11.235, 20.524, 2.6), s(11.237, 15.43, 3.3), s(10.122, 16.763, 3.5), s(10.278, 23.417, 3.4), s(9.879, 26.007, 3.9, true), s(9.764, 23.774, 3.0)],
    lines: [[8, 7], [7, 6], [6, 2], [2, 5], [5, 0], [2, 3], [3, 1], [1, 4], [4, 0], [3, 4]],
    when: ["March to June evenings", "3月〜6月の夕方"],
    about: [
      "The lion. His mane is a backwards question mark, the Sickle. Regulus sits almost on the sun's path, so now and then the moon passes right over it.",
      "しし座。たてがみの裏返しの「?」は「ししの大がま」。レグルスは太陽の通り道のほぼ上にあり、ときどき月に隠される。",
    ],
  },
  {
    id: "ursa-major",
    name: ["The Big Dipper", "北斗七星"],
    // Dubhe, Merak, Phecda, Megrez, Alioth, Mizar, Alkaid
    stars: [s(11.062, 61.751, 1.8, true), s(11.031, 56.382, 2.4), s(11.897, 53.695, 2.4), s(12.257, 57.033, 3.3), s(12.901, 55.96, 1.8), s(13.399, 54.925, 2.2), s(13.792, 49.313, 1.9)],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]],
    when: ["March to June evenings, low in the north", "3月〜6月の夕方、北の低い空"],
    about: [
      "Seven stars of the Great Bear, Hokuto Shichisei in Japanese. Run a line out from its last two stars to find Polaris. From the Philippines it hangs low in the north.",
      "おおぐま座の北斗七星。ひしゃくの先の2つの星を延ばすと北極星。フィリピンでは北の低い空にかかる。",
    ],
  },
  {
    id: "ursa-minor",
    name: ["Polaris and the Little Dipper", "北極星とこぐま座"],
    // Polaris, δ, ε, ζ, Kochab, Pherkad, η
    stars: [s(2.53, 89.264, 2.0), s(17.537, 86.586, 4.4), s(16.766, 82.037, 4.2), s(15.734, 77.795, 4.3), s(14.845, 74.156, 2.1, true), s(15.346, 71.834, 3.0), s(16.292, 75.755, 5.0)],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]],
    when: ["All year, due north", "一年中、真北"],
    about: [
      "Polaris barely moves: the sky turns around it. It stands as many degrees above the horizon as you are north of the equator: about 15° in Manila, 35° in Kamakura.",
      "北極星はほとんど動かず、空はそのまわりを回る。その高さはその土地の緯度と同じ:マニラで約15°、鎌倉で約35°。",
    ],
  },
  {
    id: "cassiopeia",
    name: ["Cassiopeia", "カシオペヤ座"],
    // Caph, Schedar, γ, Ruchbah, Segin
    stars: [s(0.153, 59.15, 2.3), s(0.675, 56.537, 2.2, true), s(0.945, 60.717, 2.2), s(1.43, 60.235, 2.7), s(1.907, 63.67, 3.4)],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4]],
    when: ["October to January evenings, low in the north", "10月〜1月の夕方、北の低い空"],
    about: ["The queen's W. It finds Polaris from the other side of the sky to the Big Dipper.", "カシオペヤ座のW。北斗七星とは反対側から北極星を探せる。"],
  },
  {
    id: "cygnus",
    name: ["Cygnus", "はくちょう座"],
    // Deneb, Sadr, Albireo, Gienah (ε), δ
    stars: [s(20.691, 45.28, 1.3), s(20.371, 40.257, 2.2), s(19.512, 27.96, 3.1, true), s(20.77, 33.97, 2.5, true), s(19.749, 45.131, 2.9)],
    lines: [[0, 1], [1, 2], [4, 1], [1, 3]],
    when: ["July to October evenings", "7月〜10月の夕方"],
    about: [
      "The swan flying down the Milky Way, also called the Northern Cross. Deneb, its tail, is a supergiant more than a thousand light-years away, one of the farthest stars you can see.",
      "天の川を飛ぶはくちょう座(北十字)。尾のデネブは1000光年以上離れた超巨星で、肉眼で見える最も遠い星のひとつ。",
    ],
  },
  {
    id: "lyra",
    name: ["Lyra", "こと座"],
    // Vega, ζ¹, Sheliak, Sulafat, δ²
    stars: [s(18.616, 38.784, 0.03), s(18.746, 37.605, 4.3), s(18.835, 33.363, 3.5), s(18.983, 32.69, 3.3), s(18.908, 36.899, 4.3)],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]],
    when: ["June to October evenings", "6月〜10月の夕方"],
    about: [
      "The lyre, with Vega: Orihime, the weaver princess of Tanabata, kept from Altair by the Milky Way except on the seventh night of the seventh month.",
      "こと座のベガは七夕の織姫。天の川を隔てた彦星アルタイルと会えるのは7月7日の夜だけ。",
    ],
  },
  {
    id: "aquila",
    name: ["Aquila", "わし座"],
    // Altair, Tarazed, Alshain, δ, λ, θ, ζ
    stars: [s(19.846, 8.868, 0.8), s(19.771, 10.613, 2.7, true), s(19.922, 6.407, 3.7), s(19.425, 3.115, 3.4), s(19.104, -4.883, 3.4), s(20.188, -0.821, 3.2), s(19.09, 13.863, 3.0)],
    lines: [[1, 0], [0, 2], [0, 3], [3, 4], [2, 5], [1, 6]],
    when: ["July to October evenings", "7月〜10月の夕方"],
    about: [
      "The eagle, with Altair: Hikoboshi, the cowherd of Tanabata. Vega, Altair and Deneb make the Summer Triangle.",
      "わし座のアルタイルは七夕の彦星。ベガ、アルタイル、デネブで「夏の大三角」。",
    ],
  },
  {
    id: "scorpius",
    name: ["Scorpius", "さそり座"],
    // Antares, β, δ, π, σ, τ, ε, μ¹, ζ², η, θ (Sargas), ι¹, κ, λ (Shaula), υ
    stars: [
      s(16.49, -26.432, 1.0, true), s(16.091, -19.806, 2.6), s(16.006, -22.622, 2.3), s(15.981, -26.114, 2.9), s(16.353, -25.593, 2.9), s(16.598, -28.216, 2.8),
      s(16.836, -34.293, 2.3, true), s(16.864, -38.047, 3.0), s(16.91, -42.362, 3.6, true), s(17.203, -43.239, 3.3), s(17.622, -42.998, 1.9), s(17.793, -40.127, 3.0),
      s(17.708, -39.03, 2.4), s(17.56, -37.104, 1.6), s(17.513, -37.296, 2.7),
    ],
    lines: [[1, 2], [2, 3], [2, 4], [4, 0], [0, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14]],
    when: ["May to September evenings", "5月〜9月の夕方"],
    about: [
      "The scorpion, red Antares at its heart: its name means 'rival of Mars'. From the Philippines its tail curls up far higher than it ever does from Japan.",
      "さそり座の心臓アンタレスは「火星に対抗するもの」の意味。フィリピンでは、日本よりずっと高くまで尾が昇る。",
    ],
  },
  {
    id: "sagittarius",
    name: ["Sagittarius", "いて座"],
    // Kaus Australis (ε), Nunki (σ), Ascella (ζ), Kaus Media (δ), Kaus Borealis (λ), Alnasl (γ), φ, τ
    stars: [s(18.403, -34.385, 1.8), s(18.921, -26.297, 2.0), s(19.044, -29.88, 2.6), s(18.35, -29.828, 2.7, true), s(18.466, -25.422, 2.8, true), s(18.097, -30.424, 3.0, true), s(18.761, -26.991, 3.2), s(19.116, -27.67, 3.3, true)],
    lines: [[5, 3], [5, 0], [3, 0], [3, 4], [4, 6], [3, 6], [6, 1], [1, 7], [7, 2], [2, 6], [2, 0]],
    when: ["June to October evenings", "6月〜10月の夕方"],
    about: [
      "The archer, or the Teapot. The centre of our galaxy lies just past its spout, so the Milky Way is at its thickest here, like steam from the pot.",
      "いて座、別名ティーポット。注ぎ口の先に銀河系の中心があり、天の川がいちばん濃く、湯気のように見える。",
    ],
  },
  {
    id: "crux",
    name: ["The Southern Cross", "みなみじゅうじ座"],
    // Acrux, Mimosa, Gacrux, δ
    stars: [s(12.443, -63.099, 0.8), s(12.795, -59.689, 1.3), s(12.519, -57.113, 1.6, true), s(12.253, -58.749, 2.8)],
    lines: [[0, 2], [1, 3]],
    when: ["March to June evenings, low in the south", "3月〜6月の夕方、南の低い空"],
    about: [
      "The Southern Cross. From most of Japan it never rises; from the Philippines it stands low in the south on March to June evenings, its long arm pointing to the south pole of the sky.",
      "南十字星。日本の大部分からは見えないが、フィリピンでは南の低い空に立つ。長い軸は天の南極を指している。",
    ],
  },
  {
    id: "centaurus",
    name: ["Alpha Centauri", "ケンタウルス座α星"],
    // α Cen, Hadar (β)
    stars: [s(14.66, -60.834, -0.27, true), s(14.064, -60.373, 0.6)],
    lines: [[0, 1]],
    when: ["April to July evenings, low in the south", "4月〜7月の夕方、南の低い空"],
    about: [
      "The pointers to the Southern Cross. Alpha Centauri is the nearest star system to the Sun: its light left 4.4 years ago.",
      "南十字星を指す2つの星。ケンタウルス座α星は太陽にいちばん近い恒星系で、その光は4.4年前に出たもの。",
    ],
  },
  {
    id: "pegasus",
    name: ["Pegasus", "ペガスス座"],
    // Markab, Scheat, Algenib, Alpheratz, Enif, Homam (ζ), θ
    stars: [s(23.079, 15.205, 2.5), s(23.063, 28.083, 2.4, true), s(0.221, 15.184, 2.8), s(0.14, 29.09, 2.1), s(21.736, 9.875, 2.4, true), s(22.691, 10.831, 3.4), s(22.17, 6.198, 3.5)],
    lines: [[0, 1], [1, 3], [3, 2], [2, 0], [0, 5], [5, 6], [6, 4]],
    when: ["September to December evenings", "9月〜12月の夕方"],
    about: ["The winged horse, and its Great Square: in Japan, the autumn square, the signpost of autumn's sky.", "天馬ペガスス。大きな四角形は日本では「秋の四辺形」、秋の空の目印。"],
  },
  {
    id: "andromeda",
    name: ["Andromeda", "アンドロメダ座"],
    // Alpheratz (drawn with Pegasus), δ, Mirach, Almach
    stars: [s(0.14, 29.09, 9), s(0.655, 30.861, 3.3, true), s(1.162, 35.621, 2.1, true), s(2.065, 42.33, 2.2, true)],
    lines: [[0, 1], [1, 2], [2, 3]],
    when: ["October to January evenings", "10月〜1月の夕方"],
    about: [
      "The chained princess. Near Mirach, on a dark night, a faint smudge: the Andromeda Galaxy, 2.5 million light-years away, the farthest thing your eyes can see.",
      "アンドロメダ座。暗い夜、ミラクの近くにぼんやりした光:250万光年先のアンドロメダ銀河、肉眼で見える最も遠いもの。",
    ],
  },
  {
    id: "bootes",
    name: ["Boötes", "うしかい座"],
    // Arcturus, Izar, Muphrid, Seginus, δ, Nekkar
    stars: [s(14.261, 19.182, -0.05, true), s(14.75, 27.074, 2.4, true), s(13.911, 18.398, 2.7), s(14.535, 38.308, 3.0), s(15.258, 33.315, 3.5, true), s(15.032, 40.39, 3.5, true)],
    lines: [[0, 1], [1, 4], [4, 5], [5, 3], [3, 0], [0, 2]],
    when: ["April to July evenings", "4月〜7月の夕方"],
    about: [
      "The herdsman, with orange Arcturus. Follow the curve of the Big Dipper's handle out to Arcturus, then on to Spica: the Spring Curve.",
      "うしかい座のオレンジ色のアークトゥルス。北斗七星の柄のカーブを延ばしてアークトゥルス、さらにスピカへ:「春の大曲線」。",
    ],
  },
  {
    id: "virgo",
    name: ["Virgo", "おとめ座"],
    // Spica, Porrima, Vindemiatrix
    stars: [s(13.42, -11.161, 1.0), s(12.694, -1.449, 2.7), s(13.036, 10.959, 2.8, true)],
    lines: [[0, 1], [1, 2]],
    when: ["April to July evenings", "4月〜7月の夕方"],
    about: ["The maiden, with blue-white Spica, 'the ear of wheat' in her hand.", "おとめ座の青白いスピカは、手に持つ「麦の穂」。"],
  },
  {
    id: "piscis-austrinus",
    name: ["Fomalhaut", "フォーマルハウト"],
    stars: [s(22.961, -29.622, 1.2)],
    lines: [],
    when: ["September to December evenings", "9月〜12月の夕方"],
    about: ["The lonely star of autumn: the only bright star in its whole part of the sky.", "「秋のひとつ星」。そのあたりの空でただひとつの明るい星。"],
  },
];

/** A star's direction on the sky in the equatorial frame (x toward 0h on
 *  the equator, y toward 6h, z toward the north celestial pole). */
export function equatorial(star: SkyStar, out = new THREE.Vector3()): THREE.Vector3 {
  const ra = (star.ra / 12) * Math.PI;
  const dec = (star.dec / 180) * Math.PI;
  return out.set(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec));
}

/**
 * The turn from the equatorial frame to Seiza's world axes (east +x, up +y,
 * north -z) for a local sidereal angle and latitude, radians: one matrix a
 * frame for every star, instead of each one's altitude and azimuth.
 */
export function skyTurn(sidereal: number, latitude: number, out = new THREE.Matrix3()): THREE.Matrix3 {
  const sl = Math.sin(sidereal);
  const cl = Math.cos(sidereal);
  const sp = Math.sin(latitude);
  const cp = Math.cos(latitude);
  // For a star at hour angle H = L - ra, dec δ (x, y, z its equatorial
  // direction): east = -cosδ sinH = -sinL x + cosL y; up = sinφ sinδ +
  // cosφ cosδ cosH = cosφ (cosL x + sinL y) + sinφ z; north = cosφ sinδ -
  // sinφ cosδ cosH; and world z is minus north.
  return out.set(-sl, cl, 0, cp * cl, cp * sl, sp, sp * cl, sp * sl, -cp);
}

/** The sky's turn now (skyState), into `out`. */
export function skyTurnNow(out: THREE.Matrix3): THREE.Matrix3 {
  return skyTurn(skyState.sidereal, skyState.latitude, out);
}

/** Which constellation's card is open (ConstellationCard), if any. */
export const stargazing = createStore<{ open: string | null }>({ open: null });
export const openConstellation = (id: string | null) => stargazing.set({ open: id });
export const constellationById = (id: string | null) => CONSTELLATIONS.find((c) => c.id === id) ?? null;
