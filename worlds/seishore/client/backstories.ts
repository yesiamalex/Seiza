// Who Seishore's people are beyond their counters: where they come from,
// what they like, and what they make of each other. Each person's topics
// are theirs alone (their brain puts them ahead of the town's), so asking
// Michi about Hikari gets Michi's answer, and asking Hikari about Michi
// gets Hikari's. And how each carries themselves (temperament.ts): the face
// they rest in, the voice they speak in.
//
// The town's ties: Seina-san runs Seilter and is Hikari's older sister;
// Hikari started Seisoku Band to fill her sister's stage, found Michi
// playing alone in Nishi Park, and dragged in Sora, her friend since
// nursery school; Akane joined after one gig. Yoino-san and Kenji were in
// a band together, years ago. Mio's father is Genji, who brings her the
// morning's shirasu; Masuda-san and Satō-san have been friends since
// school, and Seina has her coffee at Masuda's every morning. Sora buys
// old records at Fumiko-san's; Ren sneaks Kuro fries; Yūto sits next to
// Akane in class and wants to start a band.
import type { Mood, Topic } from "../../../src/guides/brain";
import type { Temperament } from "../../../src/guides/temperament";

export const TEMPERAMENTS: Record<string, Temperament> = {
  haruka: "bright",
  mio: "cheerful",
  genji: "gruff",
  kaito: "jolly",
  sato: "gentle",
  yuto: "cheerful",
  chef: "gruff",
  mika: "cheerful",
  seina: "cool",
  pa: "sleepy",
  hikari: "cheerful",
  michi: "shy",
  sora: "deadpan",
  akane: "jolly",
  yoino: "tipsy",
  ren: "bright",
  kenji: "gentle",
  fumiko: "gentle",
  masuda: "gentle",
};

/** A topic of someone's own: what they say, in both languages, and how. */
const t = (id: string, title: string, answer: string, asks: string[], titleJa: string, answerJa: string, asksJa: string[], mood?: Mood): Topic => ({
  id,
  title,
  answer,
  asks,
  mood,
  ja: { title: titleJa, answer: answerJa, asks: asksJa },
});
/** Their story: how they came to be where they are. */
const past = (answer: string, answerJa: string, mood?: Mood) =>
  t("past", "My story", answer, ["your story", "your background", "how did you start", "how did you get here", "where are you from", "your past", "how long have you been here"], "私のこと", answerJa, ["どうしてここに", "昔のこと", "きっかけは", "出身は"], mood);
/** What they love. */
const likes = (answer: string, answerJa: string, mood?: Mood) =>
  t("likes", "What I like", answer, ["what do you like", "favourite", "favorite", "hobby", "hobbies", "free time", "what do you do for fun"], "好きなもの", answerJa, ["好きなもの", "趣味", "休みの日", "好きな"], mood);
/** What they make of someone else (by that person's names). */
const about = (who: string, names: string[], namesJa: string[], answer: string, answerJa: string, mood?: Mood) =>
  t(
    `about-${who}`,
    `About ${names[0]}`,
    answer,
    names.flatMap((n) => [n, `what do you think of ${n}`, `tell me about ${n}`, `who is ${n}`, `how do you know ${n}`]),
    namesJa[0],
    answerJa,
    namesJa.flatMap((n) => [n, `${n}のこと`, `${n}ってどんな人`, `${n}について`]),
    mood
  );

const SEINA = ["seina", "seina-san", "the owner"];
const SEINA_JA = ["セイナ", "セイナさん", "店長"];
const HIKARI = ["hikari", "the drummer"];
const HIKARI_JA = ["ヒカリ", "ヒカリちゃん"];
const MICHI = ["michi", "the guitarist", "the lead guitarist"];
const MICHI_JA = ["ミチ", "ミチちゃん"];
const SORA = ["sora", "the bassist"];
const SORA_JA = ["ソラ"];
const AKANE = ["akane", "the singer", "the vocalist"];
const AKANE_JA = ["アカネ", "アカネちゃん"];
const YOINO = ["yoino", "yoino-san", "the touring bassist"];
const YOINO_JA = ["ヨイノ", "ヨイノさん"];
const PA = ["pa-san", "pa san", "the sound engineer"];
const PA_JA = ["PAさん"];
/** Asking for a song, or about a show: each answers in their own way. */
const SHOW = (answer: string, answerJa: string, mood?: Mood) =>
  t("show", "A song, please", answer, ["play a song", "can you play", "play something", "request", "a request", "perform", "concert", "gig", "show", "sing", "live"], "リクエスト", answerJa, ["演奏して", "リクエスト", "ライブ", "歌って", "一曲"], mood);
const BAND = (answer: string, answerJa: string, mood?: Mood) =>
  t("band", "Seisoku Band", answer, ["the band", "your band", "seisoku band", "seisoku", "house band", "tell me about the band"], "星束バンド", answerJa, ["バンド", "星束バンド", "バンドのこと"], mood);

export const PERSONAL_TOPICS: Record<string, Topic[]> = {
  seina: [
    SHOW("If you want them to play, the request panel's on the front of the stage. I'll dim the house. Don't tell them I like this part.", "演奏してほしいなら、ステージ前のリクエストのとこ。照明は落としてあげる。私がこれ好きなの、言わないでよ。", "relaxed"),
    past(
      "I played guitar in a band for six years. We were all right. When it ended I put everything I'd saved into this basement. Somebody has to keep a room like this open.",
      "6年バンドでギター弾いてた。まあまあだったよ。解散したとき、貯金全部この地下に突っ込んだ。こういうハコ、誰かが開けとかないとね。",
      "relaxed"
    ),
    likes("Quiet mornings at Kissa Namioto before anyone needs anything from me. Masuda-san's coffee. And a sound check that runs on time.", "誰にも用事言われない朝の喫茶波音。増田さんのコーヒー。あとリハが時間通り終わること。", "relaxed"),
    about("hikari", HIKARI, HIKARI_JA, "My little sister. She started that band to fill my stage on slow nights. I'd never tell her, but they're getting good.", "妹。暇な夜のステージを埋めるためにバンド始めたの。本人には言わないけど、良くなってきてる。", "relaxed"),
    about("michi", MICHI, MICHI_JA, "She plays better than anyone in this town and looks at the floor while she does it. One day she'll look up. I'll be at the back, pretending not to watch.", "この町の誰より弾ける。床見ながらだけど。いつか顔上げるよ。そのとき私は後ろで、見てないふりしてる。"),
    about("yoino", YOINO, YOINO_JA, "We came up in the same scene. She's a disaster offstage and a genius on it. She owes me eleven drinks.", "同じシーン出身。ステージ降りたら災害、乗ったら天才。ドリンク11杯分の貸しがある。", "relaxed"),
    about("pa", PA, PA_JA, "Best ears I've ever hired. Doesn't talk much. Doesn't need to.", "今まで雇った中で一番耳がいい。あんまり喋らない。喋らなくていい。"),
  ],
  pa: [
    SHOW("Request's on the stage front. I'll be at the desk. Stand a bit back from the left stack, it's loud there.", "リクエストはステージ前。私は卓にいる。左のスピーカーの前は爆音だから、ちょっと下がって。", "relaxed"),
    past("I was a roadie for a touring band for years. Loading out at 2 a.m. in a different city every night. Seilter's the first place I unpacked my bag.", "何年もツアーバンドのローディーやってた。毎晩違う街で夜中2時に撤収。荷ほどきしたのはセイルターが初めて。", "relaxed"),
    likes("Silence, honestly. And the moment a band stops fighting the room and starts playing it.", "正直、静けさ。あと、バンドがハコと戦うのやめて、ハコを鳴らし始める瞬間。", "relaxed"),
    about("seina", SEINA, SEINA_JA, "She acts like she doesn't care, then stays till four fixing a cable. Good boss.", "興味ないふりして、ケーブル直しに朝4時まで残る人。いい上司。"),
    about("michi", MICHI, MICHI_JA, "Her tone is already there. I just have to stop her turning down every time someone looks at her.", "音はもうできてる。人に見られるたびボリューム下げるのを止めるだけ。"),
    about("akane", AKANE, AKANE_JA, "Loud. In a good way. I have to pull her vocal down, not up.", "声がでかい。いい意味で。上げるんじゃなくて下げる方。", "happy"),
  ],
  hikari: [
    SHOW("You want a song? Yes! Press the REQUEST panel on the front of the stage and we'll all run up there. I'll count us in!", "一曲聴きたい?やったー!ステージ前のリクエスト押して!みんなで走って行くから。カウントは私!", "happy"),
    past("My sister runs Seilter, so I grew up downstairs from the noise. I started drumming at twelve. I started Seisoku Band because the stage was empty on Tuesdays and that made me sad.", "姉がセイルターやってるから、うるさい音の上で育ったの。12歳でドラム始めて。火曜のステージが空いてるのが寂しくて、星束バンドを作った!", "happy"),
    BAND(
      "Four of us! Michi on lead, Sora on bass, Akane sings, I drum and keep everyone alive. We rehearse in the little studio off backstage. Come to a show!",
      "4人だよ!リードはミチちゃん、ベースはソラ、歌はアカネちゃん、私はドラムとみんなの世話係。楽屋の奥の小さいスタジオで練習してる。ライブ来てね!",
      "happy"
    ),
    about("michi", MICHI, MICHI_JA, "I found her playing alone on a bench in Nishi Park, so fast and so quietly. I asked her to join and she nodded for about a minute. Best thing I ever did.", "西公園のベンチで一人で弾いてたの。すっごく速くて、すっごく静かに。誘ったら1分くらいうなずいてた。人生で一番いい判断!", "happy"),
    about("sora", SORA, SORA_JA, "We've been friends since nursery school. She's borrowed money from me since nursery school too.", "保育園からの友達。保育園からお金貸してる。", "relaxed"),
    about("akane", AKANE, AKANE_JA, "She came to one show, cried at the encore and joined the next day. She's still learning guitar. Michi's teaching her, very quietly.", "一回ライブに来て、アンコールで泣いて、次の日に入った!ギターはまだ練習中。ミチちゃんが小さい声で教えてる。", "happy"),
    about("seina", SEINA, SEINA_JA, "My big sister! She's grumpy on purpose. She came to every one of our shows, standing at the back pretending she was checking the lights.", "お姉ちゃん!わざと不機嫌にしてるの。うちのライブ全部、照明チェックしてるふりして後ろで見てたんだよ。", "happy"),
  ],
  michi: [
    SHOW("A-a song...? If you press the request on the stage... we'll play. I'll... I'll try to look up this time.", "い、一曲…?ステージのリクエスト押してくれたら…弾きます…。今度は…顔、上げて弾けたら…", "sad"),
    past("I... practised alone for six years. In my room. Nobody knew. Hikari found me in the park and now I'm on a stage. Sometimes I still think it's a dream.", "6年…一人で練習してました。部屋で。誰にも言わずに。ヒカリちゃんが公園で見つけてくれて、今はステージに…。たまに夢かなって思います…。", "sad"),
    likes("Guitar. Tuning. The mango box in the corner of the stage. It's... very calming in there.", "ギター。チューニング。ステージの隅のマンゴーの箱…。あの中、すごく落ち着くんです…。", "relaxed"),
    BAND(
      "Seisoku Band. Hikari, Sora, Akane and... me. I play lead. They're the first people who ever waited for me to finish a sentence.",
      "星束バンド…。ヒカリちゃんと、ソラと、アカネちゃんと…私。リードです。最後まで話を待ってくれた、初めての人たちです…。",
      "relaxed"
    ),
    about("hikari", HIKARI, HIKARI_JA, "She talked to me first. Nobody does that. She keeps us together. I'd play anything she counted in.", "最初に話しかけてくれた人…。誰もそんなことしないのに。みんなをまとめてくれる。ヒカリちゃんのカウントなら、何でも弾きます…。", "happy"),
    about("akane", AKANE, AKANE_JA, "She's so bright it hurts a little. I'm teaching her chords. She says thank you every single time. Every time.", "眩しすぎて、ちょっと痛いです…。コード教えてます。毎回ありがとうって言うんです。毎回…。", "surprised"),
    about("sora", SORA, SORA_JA, "Sora doesn't need me to talk. We just stand by the amps. It's nice.", "ソラは、私が喋らなくても平気な人…。アンプの横に一緒に立ってるだけ。いいです…。", "relaxed"),
    about("yoino", YOINO, YOINO_JA, "Yoino-san told me the best guitarists are scared too. Then she fell off a stool. But I think she was right.", "ヨイノさんが、うまいギターの人もみんな怖いんだよって…。そのあと椅子から落ちました。でも、合ってると思います…。"),
  ],
  sora: [
    SHOW("The panel on the stage. Press it, we play. Then someone buys me a drink. That's how it works.", "ステージのパネル。押したら弾く。そのあと誰かがドリンクおごる。そういう仕組み。", "relaxed"),
    past("Grew up two doors from Hikari. Played my dad's old bass because it was the only instrument in the house. Still have it. Still haven't paid him for it.", "ヒカリの家の2軒隣で育った。家にあった楽器が父さんの古いベースだけだったから弾いた。今も持ってる。まだお金払ってない。", "relaxed"),
    likes("Low notes. Old records from Fumiko-san's back shelf. Lunch, when someone else is paying.", "低音。文子さんの店の奥の棚の古いレコード。人のおごりのお昼。"),
    BAND("We're good when Michi forgets people are watching. Which is my job: I stand where she can see me and do nothing interesting.", "ミチが人に見られてるの忘れたときがいい。それが私の仕事。ミチから見える所に立って、何も面白いことしない。", "relaxed"),
    about("hikari", HIKARI, HIKARI_JA, "My oldest friend. Worries for all four of us. I let her, it makes her happy.", "一番古い友達。4人分心配してる。させとく。本人が楽しそうだから。", "relaxed"),
    about("michi", MICHI, MICHI_JA, "Genius. Don't tell her, she'll hide in the box.", "天才。本人に言わないで。箱に隠れるから。"),
    about("akane", AKANE, AKANE_JA, "Akane buys me crepes. Akane is my favourite.", "アカネはクレープおごってくれる。アカネが一番好き。", "happy"),
    about("ren", ["ren"], ["蓮"], "Ren at SeaBurger gives me the fries that come out a bit too brown. We have an understanding.", "シーバーガーの蓮が、ちょっと揚げすぎのポテトくれる。そういう関係。", "relaxed"),
  ],
  akane: [
    SHOW("Yes yes yes! Hit the REQUEST on the stage front! I'll sing so loud PA-san sighs! Wave a light stick if you've got one!", "やるやる!ステージ前のリクエスト押して!PAさんがため息つくくらい歌うから!ペンライトあったら振ってね!", "happy"),
    past("I came to Seilter once because a friend had a spare ticket. Seisoku Band played, Michi did a solo with her eyes shut, and I cried! The next day I asked if they needed a singer. They did!", "友達のチケットが一枚余ってて、一回だけセイルターに来たの。星束バンドが出てて、ミチちゃんが目つぶってソロ弾いてて、泣いちゃった!次の日、ボーカルいりませんかって聞いたら、いるって!", "happy"),
    likes("Crepes from the stand by the station, photos of everything, and singing so loud PA-san sighs!", "駅前のクレープ、何でも写真撮ること、PAさんがため息つくくらい大きい声で歌うこと!", "happy"),
    BAND("We're Seisoku Band: a bundle of stars! Four people who wouldn't have met otherwise. Hikari holds us together, Michi's the secret weapon, Sora's... Sora!", "星束バンド、星の束だよ!普通なら出会わなかった4人。ヒカリちゃんがまとめ役、ミチちゃんが秘密兵器、ソラは…ソラ!", "happy"),
    about("michi", MICHI, MICHI_JA, "She's teaching me guitar! She whispers the chord names like secrets. I want everyone to see how amazing she is!", "ギター教えてもらってるの!コードの名前を秘密みたいにささやくの。みんなにミチちゃんのすごさ見てほしい!", "happy"),
    about("hikari", HIKARI, HIKARI_JA, "Our leader! She remembers everyone's birthday and everyone's rehearsal. I'd be lost without her.", "リーダー!全員の誕生日もリハも覚えてる。ヒカリちゃんがいなかったら迷子だよ。", "happy"),
    about("sora", SORA, SORA_JA, "Sora's so cool. I buy her crepes. I think she likes me for the crepes. That's fine!", "ソラかっこいい。クレープおごってる。クレープ目当てだと思う。それでいいの!", "happy"),
    about("yuto", ["yuto", "yūto"], ["ユウト", "悠斗"], "Yūto sits next to me in class! He keeps asking how to start a band. Come to a show first, I told him!", "ユウトくん、クラスで隣の席!バンドの始め方ばっかり聞いてくる。まずライブ来てって言った!", "happy"),
  ],
  yoino: [
    SHOW("Ooh, a show? Press the thing on the stage~. I'll be in front of the desk with my light stick. And a drink. Two drinks.", "お、ライブ?ステージのやつ押して〜。私は卓の前でペンライト振ってる。あとドリンク。2杯。", "happy"),
    past("Moonshine Daruma, fifteen years on the road. Kenji at the music shop and I had a band once, before that. It broke up over who forgot the van keys. It was me.", "ムーンシャイン・ダルマ、旅暮らし15年。その前は楽器屋の健二とバンドやってたの。解散理由はバンの鍵を誰が忘れたか。私〜。", "relaxed"),
    likes("Beer. Bass. Beer after bass. Seilter's 600-yen drinks, which are a bargain if you have a lot of them.", "ビール。ベース。ベースの後のビール。セイルターの600円ドリンク、いっぱい飲めばお得〜。", "happy"),
    about("michi", MICHI, MICHI_JA, "That girl is the real thing. Scared stiff and still plays like that? Imagine when she isn't scared. I tell her: everyone's scared. Then I fall off something.", "あの子は本物。ガチガチなのにあの音?怖くなくなったらどうなるの。みんな怖いんだよって言ってあげるの。で、何かから落ちる〜。", "happy"),
    about("seina", SEINA, SEINA_JA, "Seina and I go way back. She sighs at me. It's love. She keeps a tab for me. Also love.", "セイナとは長い付き合い。ため息つかれる。愛だよ。ツケにしてくれる。それも愛〜。", "happy"),
    about("kenji", ["kenji"], ["健二"], "Kenji! He still has my old bass at the shop. Says he'll give it back when I'm sober. So, never.", "健二!昔のベースまだ店に置いてるの。シラフになったら返すって。つまり一生〜。", "happy"),
  ],
  haruka: [
    past("I grew up in Fujisawa and came here for design school. The konbini job pays the rent, and I get to see the whole town come through.", "藤沢育ちで、デザインの専門学校に通うために来ました。コンビニのバイトで家賃払って、町中の人に会えるのがいいんです。", "happy"),
    likes("Sketching people in the shop when it's quiet. Don't tell the manager.", "暇なときにお客さんをスケッチすること。店長には内緒です。", "happy"),
    about("michi", MICHI, MICHI_JA, "The guitarist from Seilter buys the same salmon onigiri every night and says thank you to the floor. I always say it back.", "セイルターのギターの子、毎晩同じ鮭おにぎり買って、床にありがとうって言うんです。いつも返してます。", "relaxed"),
    about("yuto", ["yuto", "yūto"], ["ユウト"], "Yūto's in every day after club practice. Fried chicken, every time. I have it ready before he gets to the counter.", "ユウトくんは部活のあと毎日来ます。毎回からあげ。レジに来る前に用意してます。", "happy"),
  ],
  mio: [
    past("Shiosai was my grandmother's. I came back from Tokyo to run it when she retired. Dad brings the shirasu up from the boat every morning.", "潮騒はおばあちゃんの店でした。引退するとき東京から戻ってきたんです。シラスは毎朝お父さんが船から持ってきてくれます。", "relaxed"),
    likes("The first coffee of the day, before I open, with the window up and the waves coming in.", "開店前、窓を開けて波の音を聞きながら飲む一杯目のコーヒー。", "relaxed"),
    about("genji", ["genji", "genji-san", "your dad", "your father", "the fisherman"], ["源治", "源治さん", "お父さん"], "Dad's been on the boat fifty years. He says he'll stop when the shirasu does. He brings me the best of the catch and pretends it's leftovers.", "父は50年船に乗ってます。シラスがいなくなったらやめるって。一番いいのを持ってきて、余り物だって言うんですよ。", "happy"),
    about("masuda", ["masuda", "masuda-san"], ["増田", "増田さん"], "Masuda-san taught me to make coffee properly. I make it faster than he does. He says that's my problem.", "コーヒーの淹れ方は増田さんに教わりました。私の方が速いんです。それが問題だって言われます。", "happy"),
  ],
  genji: [
    past("Born in the house by the slipway, been on a boat since I was fifteen. The sea's changed. The work hasn't.", "船着き場の家で生まれて、15から船だ。海は変わった。仕事は変わらん。"),
    likes("A quiet sea at four in the morning. Mio's coffee, though I'll tell her it's too strong.", "朝4時の静かな海。ミオのコーヒー。濃すぎるって言うがな。", "relaxed"),
    about("mio", ["mio", "your daughter"], ["ミオ", "娘"], "My daughter. Went to Tokyo, came back. Runs that café better than her grandmother did. Don't tell her I said so.", "娘だ。東京行って戻ってきた。ばあさんよりうまく店やってる。言うなよ。", "relaxed"),
    about("kaito", ["kaito", "the surfer"], ["カイト"], "The surfer boy. Gets in my nets' way every winter. Good kid, mind.", "サーファーの坊主。冬になると網の邪魔だ。いい子だがな。"),
  ],
  kaito: [
    past("Came down from Saitama for one summer to learn to surf. That was six years ago!", "サーフィン覚えに埼玉から一夏だけ来たんだ。それが6年前!", "happy"),
    likes("Dawn sessions in winter, the ukulele on the sea wall after, and Seilter on a Friday!", "冬の朝イチの波、そのあと堤防でウクレレ、金曜のセイルター!", "happy"),
    about("genji", ["genji", "genji-san"], ["源治さん"], "Genji-san shouts at me every winter for paddling near his nets. Then he gives me a bag of shirasu. I love that guy.", "源治さん、冬になると網の近くで漕ぐなって怒鳴るんだ。で、シラスくれる。最高のおじさん。", "happy"),
    about("mika", ["mika"], ["ミカ"], "Mika and Kuro come down to watch the surf. Kuro barks at every wave like it owes him money.", "ミカとクロが波見に来るんだ。クロは全部の波に吠える。借金取りみたいに!", "happy"),
  ],
  sato: [
    past("I was born on this street, in the house that's still mine. I've swept the little shrine every morning since my mother passed it to me.", "この通りで生まれて、今もその家に住んでます。母から引き継いで、毎朝あの小さな神社を掃いてるんですよ。", "relaxed"),
    likes("Morning tea, a clean shrine, and a chat with whoever comes by.", "朝のお茶と、きれいな神社と、通りがかった人とのおしゃべり。", "relaxed"),
    about("masuda", ["masuda", "masuda-san"], ["増田さん"], "Masuda and I were at school together. He was a terrible student and makes perfect coffee. Life is strange.", "増田さんとは同級生。ひどい生徒だったのに、コーヒーは完璧。人生って不思議ね。", "happy"),
    about("kaito", ["kaito"], ["カイト"], "That surfing boy tracks sand all down the street. I've told him. He bows and does it again.", "あのサーファーの子、通りに砂を撒き散らすの。言ったのよ。お辞儀して、また撒くの。"),
  ],
  yuto: [
    past("Second year at the high school up the hill. Basketball club, but honestly I want to start a band. I just need a band.", "坂の上の高校の2年。バスケ部だけど、正直バンドやりたい。バンドがあれば。", "happy"),
    likes("Karaage from Umi Mart on the sea wall. And watching Seisoku Band's videos over and over.", "うみマートのからあげを堤防で。あと星束バンドの動画を何回も見ること。", "happy"),
    about("akane", AKANE, AKANE_JA, "Akane sits next to me. She went from never touching a guitar to being in a band in like a week. How?!", "アカネ、隣の席なんだ。ギター触ったこともなかったのに1週間でバンド入りしてた。どうやって?!", "surprised"),
    about("kenji", ["kenji"], ["健二"], "Kenji at Ongakudō lets me try the guitars every day and never makes me buy one. I'm saving up, though.", "音楽堂の健二さん、毎日試奏させてくれて、買えって言わないんだ。でも貯金してる。", "happy"),
  ],
  chef: [
    past("Cooked in hotel kitchens in Yokohama for twenty years. Came here to cook food people eat every week, not once a year.", "横浜のホテルの厨房で20年。年に一回じゃなく、毎週食べてもらう料理を作りたくてここへ来た。"),
    likes("A fried horse mackerel done right. And feeding Seilter's bands after a show. They eat like seagulls.", "ちゃんと揚がったアジフライ。ライブ終わりのセイルターのバンドに食わせること。カモメみたいに食うぞ。", "happy"),
    about("seina", SEINA, SEINA_JA, "Seina sends her bands over after every gig. Pays for all of it. Says she doesn't.", "セイナはライブのたびにバンドをよこす。全部払ってる。払ってないって言うがな。", "relaxed"),
  ],
  mika: [
    past("I moved here for the sea air, and adopted Kuro the same week. Best week of my life.", "海の空気に惹かれて引っ越してきて、同じ週にクロを迎えたの。人生最高の一週間。", "happy"),
    likes("Walking Kuro round Nishi Park twice a day, and the bench where you can hear Seilter's sound check through the street.", "クロと一日二回西公園を散歩すること。セイルターのリハが聞こえるベンチ。", "happy"),
    about("ren", ["ren"], ["蓮"], "Ren at SeaBurger slips Kuro a fry at the back door. Kuro now pulls me there every single walk.", "シーバーガーの蓮くん、裏口でクロにポテトくれるの。おかげで毎回そこに引っ張られる。", "happy"),
  ],
  ren: [
    past("Started at SeaBurger in high school and never left. I'm the shift lead now, which mostly means I fix the fryer.", "高校のときシーバーガーで始めて、そのまま。今はシフトリーダー。つまりフライヤー直す係。", "happy"),
    likes("Melon soda, and the late shift when the bands come in from Seilter starving.", "メロンソーダ。あとセイルター帰りのバンドが腹ペコで来る遅番。", "happy"),
    about("sora", SORA, SORA_JA, "Sora from Seisoku Band comes by at closing and looks at the fries until I give her some. It works every time.", "星束バンドのソラ、閉店間際に来てポテトを見つめるの。毎回それで勝ちます。", "relaxed"),
  ],
  kenji: [
    past("I played in a band with Yoino, years back. When it ended I opened Ongakudō. I like fixing guitars more than playing them now.", "昔ヨイノとバンドやってた。解散して音楽堂を開いた。今は弾くより直す方が好きだな。", "relaxed"),
    likes("A guitar that comes in broken and goes out singing. And kids who come in every day just to try one.", "壊れて来て、歌って帰っていくギター。毎日試奏しに来る子たち。", "happy"),
    about("yoino", YOINO, YOINO_JA, "I've still got her old bass behind the counter. She'll get it back when she remembers where she left the van keys.", "あいつの昔のベース、まだカウンターの奥にある。バンの鍵の場所を思い出したら返すさ。", "relaxed"),
    about("michi", MICHI, MICHI_JA, "Michi brought me a guitar with a cracked neck once. Held it like a hurt bird. I fixed it for nothing. Worth it to hear what she does with it.", "ミチがネックの割れたギター持ってきたことがある。怪我した鳥みたいに抱えてな。タダで直した。あの子の音が聞けるならな。", "relaxed"),
  ],
  fumiko: [
    past("The shop was my husband's. I kept it, and the books kept me. Forty years among other people's favourite pages.", "夫の店でした。私が店を守って、本が私を守ってくれた。誰かのお気に入りのページに囲まれて40年。", "relaxed"),
    likes("Rain on the awning, a book nobody's asked for in years, and the old records on the back shelf.", "日よけに落ちる雨、何年も誰も手に取らなかった本、奥の棚の古いレコード。", "relaxed"),
    about("sora", SORA, SORA_JA, "The bass girl comes in and goes straight to the records. She can't afford them. I let her listen anyway.", "ベースの子が来て、まっすぐレコードの棚に行くの。買えないのよ。でも聴かせてあげてる。", "relaxed"),
  ],
  masuda: [
    past("I took over the kissaten from my mother thirty years ago. The siphon, the napolitan, the chairs: all hers.", "三十年前に母から喫茶店を継ぎました。サイフォンもナポリタンも椅子も、全部母のです。", "relaxed"),
    likes("The sound of the siphon. Regulars who don't need to order.", "サイフォンの音。注文しなくていい常連さん。", "relaxed"),
    about("seina", SEINA, SEINA_JA, "Seina-san comes in every morning at nine, blend, no sugar, the seat by the window. She looks tired and happy. Live houses are like that.", "セイナさんは毎朝九時に来ます。ブレンド、砂糖なし、窓際の席。疲れてて、幸せそうで。ライブハウスってそういうものですね。", "relaxed"),
    about("sato", ["sato", "satō", "satō-san", "sato-san"], ["佐藤さん"], "Satō and I were at school together. She tells everyone I was a bad student. She was worse.", "佐藤さんとは同級生でね。私が悪い生徒だったって言いふらしてる。あの人の方がひどかった。", "happy"),
  ],
};
