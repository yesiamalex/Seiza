// Builds home.seiza.cc from index.html (the template), so the page keeps up
// with the repository. Writes public/index.html and public/sitemap.xml:
//
// - The worlds: Seiza and every world its portals go to, from
//   public/worlds/default/world.json. A new portal shows up on the page.
// - What's new: the months written before it was automatic
//   (changelog.json), plus the commits since its `through` date that carry
//   a "News:" line written for visitors (see news.mjs).
//
//   node home/build.mjs
//
// Nothing to install: plain Node. Where git history isn't there (a shallow
// clone), the changelog is just the hand-written part.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { item } from "./news.mjs";

const here = (path) => new URL(path, import.meta.url);
const read = (path) => JSON.parse(readFileSync(here(path), "utf8"));

// --- worlds ---------------------------------------------------------------------

const seiza = read("../public/worlds/default/world.json");
const portals = seiza.portals ?? { worlds: [] };
const worlds = [
  {
    name: "Seiza",
    nameJa: "星座",
    url: "https://seiza.cc",
    color: "#e8c37a",
    blurb: "Where it all began: a hall, a classroom, a garden, a campsite under the stars, and the beach.",
    blurbJa: "すべての始まり。広間、教室、庭、星空の下のキャンプ場、そして浜辺。",
  },
  ...portals.worlds.map((w) => ({
    name: w.label,
    nameJa: w.labelJa ?? w.label,
    url: w.url ?? portals.urlPattern.replace("{id}", w.id),
    color: w.color,
    blurb: w.blurb,
    blurbJa: w.blurbJa ?? w.blurb,
  })),
];

// --- what's new ---------------------------------------------------------------------

const log = read("changelog.json");
// `through` is a day, or an exact time when a day was only partly written up.
const since = log.through.includes("T") ? log.through : `${log.through}T23:59:59+08:00`;
// Never waits on a person (no credential prompts) or long on the network:
// a build that hangs here never deploys at all.
const git = (...args) =>
  execFileSync("git", args, {
    cwd: new URL(".", import.meta.url),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    timeout: args[0] === "fetch" ? 90_000 : 20_000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" },
  }).trim();

/**
 * Every commit since `through`, as [day, message, sha], newest first. A
 * deploy from git (Cloudflare's Workers Builds) clones only the latest
 * commit, so a shallow clone is first deepened back to `through`: commits
 * and trees only, no file contents, so it stays small. If that can't be done
 * (no network to the remote), GitHub's public commit list stands in. With
 * neither, the hand-written months stand alone.
 */
async function history() {
  const read = () => {
    const out = git("log", `--since=${since}`, "--no-merges", "--date=short", "--pretty=%ad%x1f%B%x1f%H%x1e");
    return out.split("\x1e").map((record) => record.trim()).filter(Boolean).map((record) => record.split("\x1f"));
  };
  // Complete when the clone isn't shallow, or its oldest commit is from before `through`.
  const complete = () => {
    if (git("rev-parse", "--is-shallow-repository") !== "true") return true;
    const oldest = git("log", "--format=%cI", "--reverse", "--max-count=100000").split("\n")[0];
    return Date.parse(oldest) <= Date.parse(since);
  };
  try {
    if (!complete()) {
      const day = new Date(Date.parse(since) - 2 * 86400_000).toISOString().slice(0, 10);
      const head = git("rev-parse", "HEAD");
      for (const filter of [["--filter=blob:none"], []]) {
        try {
          git("fetch", "--quiet", `--shallow-since=${day}`, ...filter, "origin", head);
          break;
        } catch {
          // The remote won't filter (or fetch by commit): try plainly.
        }
      }
    }
    if (complete()) return { commits: read(), from: "git" };
  } catch {
    // No git here at all.
  }
  try {
    const commits = [];
    for (let page = 1; page <= 5; page++) {
      const response = await fetch(`https://api.github.com/repos/yesiamalex/Seiza/commits?sha=main&per_page=100&page=${page}&since=${encodeURIComponent(since)}`, {
        // A GITHUB_TOKEN build variable, if set, lifts GitHub's 60-an-hour limit
        // (shared by every build on the same machine); it isn't needed otherwise.
        headers: { Accept: "application/vnd.github+json", "User-Agent": "seiza-home-build", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) },
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) break;
      const list = await response.json();
      for (const c of list) {
        if ((c.parents?.length ?? 0) > 1) continue;
        // The day in the Philippines, as git's own dates are on the maintainer's machine.
        const day = new Date(Date.parse(c.commit.author.date) + 8 * 3600_000).toISOString().slice(0, 10);
        commits.push([day, String(c.commit.message), c.sha]);
      }
      if (list.length < 100) break;
    }
    if (commits.length) return { commits, from: "GitHub" };
  } catch {
    // Offline: the hand-written months stand alone.
  }
  return { commits: [], from: "nowhere" };
}
const { commits, from } = await history();

/** The commits that opened a world: each added a world's world.json. Tagged
 *  "World" on the page. (From git only; GitHub's list doesn't say which
 *  files a commit added.) */
let openings = new Set();
try {
  openings = new Set(git("log", `--since=${since}`, "--diff-filter=A", "--format=%H", "--", ":(top,glob)worlds/*/world/world.json", ":(top,glob)worlds/*/world.json").split("\n").filter(Boolean));
} catch {
  // No git: a world's commit reads as new, like any other.
}

// A commit's line for visitors: news.mjs, which the page uses too, for
// commits made after this build (see the page's "Just landed").
const months = log.months.map((m) => ({ ...m, items: [...m.items] }));
// A month written by hand can say what it was about in a line, shown above
// its changes; one made only of commits has none.
let told = 0;
for (const [date, message, sha] of [...commits].reverse()) {
  const entry = item(message);
  if (!entry) continue;
  if (openings.has(sha)) entry.tag = "world";
  if (months.some((m) => m.items.some((i) => i.text === entry.text))) continue;
  const month = date.slice(0, 7);
  let block = months.find((m) => m.month === month);
  if (!block) months.push((block = { month, items: [] }));
  // Newest first within a month, ahead of the hand-written items.
  block.items.unshift(entry);
  told++;
}
months.sort((a, b) => b.month.localeCompare(a.month));

// --- the page ----------------------------------------------------------------------
// Everything is written into the HTML itself, not fetched by script, so
// search engines and link previews see the worlds and the news, and the
// page works without JavaScript.

const SITE = "https://home.seiza.cc/";
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const TAGS = { new: "New", world: "World", better: "Better" };
// The same in Japanese, for the page's language switch.
const TAGS_JA = { new: "新機能", world: "ワールド", better: "改善" };

const worldCards = worlds
  .map(
    (w, i) => `      <a class="world" href="${esc(w.url)}" style="--c: ${esc(w.color)}" aria-label="${esc(`${w.name}: ${w.blurb}`)}" data-ja-label="${esc(`${w.name}: ${w.blurbJa}`)}">
        <span class="board">
          <span class="head" aria-hidden="true"><span class="ja">星環線 発車案内</span><span class="en">Seikansen departures</span><span class="clock" data-in="0">--:--</span></span>
          <span class="row"><span class="time" data-in="${(i + 1) * 3}" aria-hidden="true">--:--</span><span class="kind" aria-hidden="true">星環線</span><h3><span class="ja" aria-hidden="true">${esc(w.nameJa)} 行き</span><span class="en">${esc(w.name)}</span></h3><span class="plat" aria-hidden="true">${i + 1}</span></span>
          <span class="stripe" aria-hidden="true"></span>
        </span>
        <p data-ja="${esc(esc(w.blurbJa))}">${esc(w.blurb)}</p>
        <span class="go">${esc(w.url.replace("https://", ""))}</span>
      </a>`
  )
  .join("\n");

/**
 * The Seikansen's line map: every world a station on one line, in order,
 * each a link; and the train, three cars long, coming in from the left,
 * stopping with its nose at each station in turn, and running off the far
 * end before it comes round again. Its stops are worked out here, so the
 * page needs no script for it.
 */
const TRAIN_W = 168;
const n = worlds.length;
// Each station sits in the middle of its share of the line (the stations
// are a row of equal cells, inside the map's 22px padding).
const PAD = 22;
const noseAt = (i) => `calc(${PAD}px + ${((i + 0.5) / n).toFixed(4)} * (100% - ${2 * PAD}px) - ${TRAIN_W}px)`;
const MOVE = 1;
const DWELL = 0.7;
const units = (n + 1) * MOVE + n * DWELL;
const run = Math.round(units * 1.6); // seconds round the whole line
let clock = 0;
const frames = [`0% { left: -${TRAIN_W + 10}px; }`];
for (let i = 0; i < n; i++) {
  clock += MOVE;
  const arrive = (clock / units) * 100;
  clock += DWELL;
  const leave = (clock / units) * 100;
  frames.push(`${arrive.toFixed(2)}% { left: ${noseAt(i)}; animation-timing-function: ease-in; }`, `${leave.toFixed(2)}% { left: ${noseAt(i)}; animation-timing-function: ease-in-out; }`);
}
frames.push("100% { left: calc(100% + 10px); }");
const lineMap = `    <figure class="linemap" aria-label="The Seikansen line, through every world">
      <style>@keyframes linemap-run { ${frames.join(" ")} } .linemap-train { width: ${TRAIN_W}px; animation-duration: ${run}s; } @media (prefers-reduced-motion: reduce) { .linemap-train { left: ${noseAt(0)}; } }</style>
      <div class="linemap-scroll">
        <div class="linemap-inner" style="--n: ${n}">
          <div class="linemap-rail" aria-hidden="true" style="background: linear-gradient(90deg, ${worlds.map((w, i) => `${esc(w.color)} ${((i / Math.max(1, n - 1)) * 100).toFixed(1)}%`).join(", ")})"></div>
          <div class="linemap-track" aria-hidden="true"><svg class="linemap-train" viewBox="0 0 168 20"><path d="M7,4 H52 V17 H2 V10 C2,6.5 4,4 7,4 Z" fill="#f4f5f2"/><rect x="54" y="4" width="50" height="13" fill="#f4f5f2"/><path d="M106,4 H146 C158,4 165,10 167,15 V17 H106 Z" fill="#f4f5f2"/><rect x="2" y="12" width="164" height="2" fill="#e8c37a"/><g fill="#1b2340"><rect x="8" y="7" width="40" height="3.5" rx="1"/><rect x="58" y="7" width="42" height="3.5" rx="1"/><rect x="110" y="7" width="26" height="3.5" rx="1"/><path d="M148,6 C155,7 159,10 161,12 H150 Z"/></g><g fill="#c9ccd0"><rect x="52" y="6" width="2" height="9"/><rect x="104" y="6" width="2" height="9"/></g></svg></div>
          <ol class="linemap-stations">
${worlds.map((w) => `            <li style="--c: ${esc(w.color)}"><a href="${esc(w.url)}"><span class="stop" aria-hidden="true"></span><span class="name">${esc(w.name)}</span></a></li>`).join("\n")}
          </ol>
        </div>
      </div>
      <figcaption data-ja="${esc("<span lang=\"ja\">星環線</span>(Seikansen):EcoSeiztemのすべてのワールドがひとつの線に。どのワールドの駅からも、ほかのワールドへ行けます。")}">The Seikansen <span lang="ja">星環線</span>: every world of the EcoSeiztem on one line. A station in each takes you to the rest.</figcaption>
    </figure>`;

/** How many of a month's items show before its "Show all" (the page's
 *  script folds the rest; without it, everything shows). */
const MONTH_PREVIEW = 6;
const changes = months
  .map(({ month, summary, items }, index) => {
    const [y, m] = month.split("-").map(Number);
    const list = items
      .map((i, k) => `          <li data-tag="${esc(i.tag)}"${k >= MONTH_PREVIEW ? ' class="extra"' : ""}><span class="tag ${esc(i.tag)}" data-ja="${esc(TAGS_JA[i.tag] ?? TAGS[i.tag] ?? i.tag)}">${esc(TAGS[i.tag] ?? i.tag)}</span><span>${esc(i.text)}</span></li>`)
      .join("\n");
    // "17 changes · 9 new · 2 worlds · 6 better", under the month's name.
    const kinds = Object.keys(TAGS)
      .map((tag) => [tag, items.filter((i) => i.tag === tag).length])
      .filter(([, n]) => n > 0)
      .map(([tag, n]) => `${n} ${tag === "world" ? (n === 1 ? "world" : "worlds") : TAGS[tag].toLowerCase()}`);
    const counts = [`${items.length} change${items.length === 1 ? "" : "s"}`, ...kinds].join(" · ");
    const countsJa = [`${items.length}件の変更`, ...Object.keys(TAGS)
      .map((tag) => [tag, items.filter((i) => i.tag === tag).length])
      .filter(([, n]) => n > 0)
      .map(([tag, n]) => `${TAGS_JA[tag]}${n}`)].join(" · ");
    return `      <div class="month">
        <h3><time datetime="${esc(month)}" data-ja="${y}年${m}月">${MONTH_NAMES[m - 1]} ${y}</time>${index === 0 ? ' <span class="latest" data-ja="最新">Latest</span>' : ""}<small data-ja="${esc(countsJa)}">${esc(counts)}</small></h3>
        <div>
${summary ? `          <p class="summary">${esc(summary)}</p>
` : ""}        <ul>
${list}
        </ul>
        </div>
      </div>`;
  })
  .join("\n");

// Structured data: what Seiza is, who made it, and the worlds, for search
// results that show it as software and list the worlds.
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE}#site`,
      url: SITE,
      name: "Seiza",
      alternateName: ["SeizaXR", "正座", "星座"],
      inLanguage: ["en", "ja"],
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE}#app`,
      name: "Seiza",
      url: SITE,
      applicationCategory: "EducationalApplication",
      applicationSubCategory: "Multiplayer WebXR",
      operatingSystem: "Web browser: Windows, macOS, Linux, Android, iOS, Meta Quest",
      description:
        "Free, open-source multiplayer WebXR for learning: shared 3D worlds where a class meets as avatars, from a phone, a laptop, or a VR headset, hosted on the school's own Cloudflare account.",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      license: "https://www.gnu.org/licenses/agpl-3.0.html",
      isAccessibleForFree: true,
      inLanguage: ["en", "ja"],
      keywords: [
        "virtual classroom",
        "WebXR classroom",
        "social VR for education",
        "metaverse for schools",
        "open-source metaverse",
        "browser VR without an app",
        "Meta Quest classroom",
        "virtual campus",
        "digital twin campus",
        "virtual exhibition",
        "language practice in VR",
        "Japanese practice in VR",
        "VRM avatars",
        "spatial voice chat",
        "self-hosted VR",
        "Cloudflare Workers",
        "Philippines",
        "Moon in VR",
        "space education",
        "UP Open University",
      ].join(", "),
      featureList: [
        "Spatial voice chat and screen sharing",
        "VRM avatars, an avatar designer, and Avaturn avatars",
        "VR body tracking on headsets",
        "Gestures and consent-based together gestures",
        "Worlds to walk: campuses, a Japanese seaside town with a train, buses, and a chairlift, a Filipino home, and a base on the Moon",
        "Guides who answer questions offline",
        "Rides, pets, band and fantasy modes",
        "Host tools: gather, kneel everyone in a circle, mute, lock",
        "Anonymous research counts and heatmaps for hosts",
        "English and Japanese",
        "Self-hosted on Cloudflare Workers",
      ],
      author: { "@id": `${SITE}#author` },
      sameAs: ["https://github.com/yesiamalex/Seiza", "https://seiza.cc"],
    },
    {
      "@type": "SoftwareSourceCode",
      name: "Seiza source code",
      codeRepository: "https://github.com/yesiamalex/Seiza",
      programmingLanguage: "TypeScript",
      license: "https://www.gnu.org/licenses/agpl-3.0.html",
      author: { "@id": `${SITE}#author` },
    },
    {
      "@type": "Person",
      "@id": `${SITE}#author`,
      name: "Ziedell Alexander Figueroa",
      url: "https://zafigueroa.vercel.app",
      jobTitle: "Full-stack and XR developer",
      sameAs: ["https://github.com/yesiamalex"],
    },
    {
      "@type": "ItemList",
      name: "Seiza worlds",
      itemListElement: worlds.map((w, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: { "@type": "VirtualLocation", name: w.name, url: w.url, description: w.blurb },
      })),
    },
  ],
};

// The page asks GitHub for anything committed after the newest commit here,
// so "What's new" keeps up between deploys.
let built = log.through.includes("T") ? log.through : `${log.through}T23:59:59+08:00`;
try {
  built = execFileSync("git", ["log", "-1", "--format=%cI"], { cwd: new URL(".", import.meta.url), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || built;
} catch {
  // No git: from the hand-written part on.
}
copyFileSync(here("news.mjs"), here("public/news.mjs"));

// The gallery: pictures and clips from the README's own (docs/media),
// copied in at build so they live in one place in the repository. Grouped by
// what a visitor can do, not by when it was made. A caption invites: a title
// that's something to do, then a sentence for someone who has never been in.
const GALLERY = [
  {
    id: "explore", title: "Explore", titleJa: "めぐる",
    shots: [
      { file: "seigazing.jpg", title: "Look up at the stars", caption: "Seiza means \"constellation\". These are the real ones, and each has a story to tell.", titleJa: "星を見上げる", captionJa: "Seizaは「星座」。空に浮かぶのは本物の星座で、ひとつひとつに物語があります。", alt: "Seigazing: a clear night sky over the station, the real stars where they are tonight, with Orion, Taurus, Gemini and Canis Major drawn in thin lines and named; Orion's card is open: The hunter. The three stars of his belt are the Tatlong Maria, the Three Marys, in the Philippines. Betelgeuse, his red shoulder, is a supergiant that will one day explode." },
      { file: "makiling-climb.gif", title: "Climb Mt. Makiling", caption: "Take the trail to the summit, and bring the dog.", titleJa: "マキリン山に登る", captionJa: "犬と一緒に、頂上までの山道を歩きましょう。", alt: "An avatar walks up a dirt trail on a forested hill toward a flagpole and a summit marker, a dog trotting beside her." },
      { file: "bangka-sundown.jpg", title: "Take a bangka out at sundown", caption: "The Philippines' outrigger boat, rocking on a gentle swell.", titleJa: "夕暮れの海をバンカで", captionJa: "フィリピンのアウトリガーボートで、おだやかな波に揺られて。", alt: "Sundown at the beach: a bangka, a white outrigger canoe with bamboo floats and a lamp on its bow, moored at the pier on a calm sea, the pier's string lights on under a pink and orange sky." },
      { file: "swim.gif", title: "Swim out to sea", caption: "Past the shallows, with a capybara for company.", titleJa: "海へ泳ぎ出す", captionJa: "浅瀬の向こうまで、カピバラと並んで。", alt: "An avatar swims a breaststroke in the sea, her head above the water, a capybara paddling alongside." },
      { file: "dive.gif", title: "Dive to the reef", caption: "Coral, giant clams, a whale shark, and an old wreck with a chest in it.", titleJa: "サンゴ礁へ潜る", captionJa: "サンゴにシャコガイ、ジンベエザメ、そして宝箱の眠る古い沈没船。", alt: "Under the sea on a sunny morning: a diver swims past along the sandy bottom, arms sweeping, light rippling over the sand, with a coral head, an old wrecked boat with clay jars, and a whale shark in the blue behind." },
      { file: "garden.jpg", title: "Wade in the garden pond", caption: "Mind the koi.", titleJa: "庭の池を歩く", captionJa: "鯉を驚かせないように、そっと。", alt: "The garden at dusk: an avatar wades in the pond among koi and lily pads." },
      { file: "campfire.gif", title: "Sit by the campfire", caption: "Pull up a chair and stay until the stars are out.", titleJa: "たき火を囲む", captionJa: "椅子に腰かけて、星が出るまでゆっくりと。", alt: "Night at the campsite: an avatar sits in a folding chair by a crackling campfire, sparks rising, the tent behind it with its lantern lit, and dark pines under the stars." },
    ],
  },
  {
    id: "together", title: "Be together", titleJa: "集まる",
    shots: [
      { file: "classroom.jpg", title: "Hold a class", caption: "Share your slides, write on the board, and see whose hand is up.", titleJa: "授業をひらく", captionJa: "スライドを映して、黒板に書いて、挙がった手に気づく。", alt: "A classroom with students at desks, one raising a hand, the teacher at the board, and a screen." },
      { file: "together-consent.gif", title: "Ask for a hug", caption: "It only happens if they say yes.", titleJa: "ハグをたずねる", captionJa: "相手が「はい」と答えたときだけ。", alt: "One avatar asks another for a hug; after Yes, they step close and hug." },
      { file: "slow-dance.gif", title: "Share a slow dance", caption: "Two people, one yes, and a song.", titleJa: "スローダンス", captionJa: "誘って、うなずいて、ふたりで踊る。", alt: "Two avatars slow dance, one hand in hand, swaying and turning together." },
      { file: "designer.jpg", title: "Come as you like", caption: "Design your avatar right in the browser, or bring your own.", titleJa: "好きな姿で", captionJa: "アバターはブラウザでデザイン。手持ちのモデルも使えます。", alt: "The avatar designer: a preview of a designed avatar beside controls for its look." },
    ],
  },
  {
    id: "play", title: "Play", titleJa: "遊ぶ",
    shots: [
      { file: "fireworks.gif", title: "Light up the sky", caption: "Seinabi, a Japanese summer festival of fireworks, seen by the whole room.", titleJa: "夜空に花火を", captionJa: "日本の夏祭りのような花火「セイナビ」を、部屋のみんなで。", alt: "Night from the end of Seishore's pier, its rail lights glowing: Seinabi's fireworks go up over the sea, left and right, each burst flashing and lighting the sky in its colour: peonies with cores of another colour, rings, a crescendo sweeping across, then three golden willows." },
      { file: "band.gif", title: "Start a band", caption: "Drums, taiko, keys, guitars, and a crowd with light sticks.", titleJa: "バンドを組む", captionJa: "ドラム、和太鼓、キーボード、ギター。客席ではペンライトが揺れます。", alt: "On a beach at dusk, a taiko player, a drummer, a keyboard player, and an acoustic, an electric and a bass guitarist play while two fans wave light sticks." },
      { file: "fantasy.gif", title: "Cross blades", caption: "Pick a weapon and an element, and face a necromancer.", titleJa: "剣を交える", captionJa: "武器と属性を選んで、死霊使いに挑みましょう。", alt: "On a beach at dusk, a fighter trades katana cuts with a necromancer, who casts a bolt and raises three small skeletons; then the katana's special bursts between them in a dome of flame." },
      { file: "mage.gif", title: "Call down a star", caption: "Take up a mage's staff, cast glowing orbs, then bring a star down from the sky.", titleJa: "星を呼ぶ", captionJa: "魔法使いの杖で光の球を放ち、空から星を落としましょう。", alt: "A mage on the beach at dusk, seen from behind, the pier's lamps and a pink glow far off: she swings her staff and sends glowing orbs out over the shallows, then a rune circle opens round her feet, a star falls from the sky, and crystals burst up from the sand where it lands." },
      { file: "fishing.gif", title: "Cast a line", caption: "Fifteen Philippine fish to find. This one is a galunggong.", titleJa: "釣り糸を垂らす", captionJa: "フィリピンの魚は15種類。これはガルンゴンです。", alt: "On a sunny afternoon an avatar stands at the end of the beach's pier beside a bangka and casts; the float lands out on the sea, bobs, dips, and with a strike a galunggong flies up on the line as a card comes up: New! Round scad, Galunggong, 22.8 cm, 130 g, common, the everyday fish of Filipino tables, fried crisp." },
      { file: "ride-night.gif", title: "Go for a night ride", caption: "By moped, bicycle, or skateboard.", titleJa: "夜のドライブ", captionJa: "原付でも、自転車でも、スケートボードでも。", alt: "At night a rider on a moped and a rider on a bike roll along side by side, the moped's headlight lighting the ground ahead." },
      { file: "pets.gif", title: "Bring a pet", caption: "A dog, a cat, or a capybara that keeps you company.", titleJa: "ペットと一緒に", captionJa: "犬、猫、カピバラ。どこへでもついてきます。", alt: "At golden hour on the mountain, an avatar stands with a sitting dog, a sitting cat, and a capybara lying in the grass." },
      { file: "trophies.jpg", title: "Collect trophies", caption: "122 to earn across every world, and yours alone until you share one.", titleJa: "トロフィーを集める", captionJa: "全ワールドで122個。共有するまでは、あなただけのものです。", alt: "The trophies page, 41 of 117, open at Food and drink: medals on ribbons, One-Drink Minimum, Maximum Vibes (a mug), Konbini Gourmet (an onigiri) and Itadakimasu (a bowl and chopsticks) earned in bronze, each with its date, its line and a Share button; Free Refills Is a Lifestyle greyed out at 3 of 5; and below, Hydration Station's water drop in silver, a cream soda, and two still to earn." },
    ],
  },
  {
    id: "places", title: "Worlds", titleJa: "ワールド",
    shots: [
      { file: "seishore-livehouse.jpg", title: "Find Seilter after dark", caption: "The live house on a corner of Seishore, our Japanese seaside town.", titleJa: "夜のSeilterへ", captionJa: "日本の海辺の町、シーショアの角にあるライブハウスです。", alt: "Night in Seishore's west quarter: Seilter's building, its name down a tall sign on the corner a letter to a colour, a B1 stand sign at its door, its stairwell open to the street behind a railing, and the practice studio's signs lit in the windows upstairs; a vending machine and the bus stop along the pavement." },
      { file: "seishore-livehouse-hall.jpg", title: "Catch a show downstairs", caption: "Seisoku Band is on. Light sticks welcome.", titleJa: "地下でライブを", captionJa: "出演は星束バンド。ペンライトを持ってどうぞ。", alt: "Inside Seilter's basement hall during a show: Seisoku Band on the stage under coloured spotlights, a lead and a rhythm guitarist and a bassist at their mics and the drummer behind, the SEILTER sign at the back, and a fan in front waving a light stick." },
      { file: "seilter-bar.jpg", title: "Pull up a stool", caption: "Seina-san has a drink ready for every ticket.", titleJa: "バーでひと休み", captionJa: "チケット1枚につきワンドリンク。セイナさんがお待ちしています。", alt: "Seilter's drink bar: Seina-san behind the counter by the beer taps, a drinks menu and a blue neon DRINK sign on the wall, bottles on lit shelves, a glowing fridge, and three red stools along a front papered with gig posters." },
      { file: "chairlift-lights.jpg", title: "Ride the chairlift", caption: "Up Mt. Makiling from Seishore, dressed for Christmas.", titleJa: "チェアリフトに乗る", captionJa: "シーショアからマキリン山へ。クリスマスの明かりに包まれて。", alt: "At night, the chairlift's bottom station glows under its roof, fairy lights in every colour swagged along its eaves and the cable, a Christmas tree lit beside it." },
      { file: "moon-jump.gif", title: "Jump on the Moon", caption: "At Seiza Moon, you weigh a sixth of what you do on Earth.", titleJa: "月でジャンプ", captionJa: "セイザ・ムーンでは、体の重さが地球の6分の1。", alt: "On the Moon, a jump in a sixth of Earth's gravity: from beside a sign reading Tonight we Seiza Moon, the view rises over the base (the white habitat dome with Mira at its airlock, the glass greenhouse, the dish station, the gold-foiled lander, a flag) and floats slowly back down, the Earth hanging in a black, starry sky." },
      { file: "moon-mira.jpg", title: "Meet Mira", caption: "She looks after the Moon base, and knows it better than anyone.", titleJa: "ミラに会う", captionJa: "月面基地の管理人。基地のことなら、なんでも聞いてください。", alt: "Mira, the Moon base's caretaker, in a white suit and a clear space helmet, stands before the habitat's airlock, its doors marked 気密室 AIRLOCK under a sign reading 居住モジュール HABITAT; the greenhouse's airlock open beside it, spacesuits on their rack inside, and the Earth over the dome." },
      { file: "moon-greenhouse.jpg", title: "Visit a greenhouse in space", caption: "Lettuce and tomatoes, growing under the stars.", titleJa: "宇宙の温室をのぞく", captionJa: "星空の下で、レタスとトマトが育っています。", alt: "Inside the Moon base's glass greenhouse: frame ribs against a starry sky, three beds of lettuce and tomatoes, a hydroponic rack and a water tank under pink grow lights, and a potting bench of seedlings." },
    ],
  },
];
const SHOTS = GALLERY.flatMap((group) => group.shots.map((shot) => ({ ...shot, group: group.id })));
mkdirSync(here("public/media"), { recursive: true });
// The hall's clip leads the hero; the rest run along the filmstrip.
for (const file of ["hero.gif", ...SHOTS.map((shot) => shot.file)]) copyFileSync(new URL(`../docs/media/${file}`, import.meta.url), here(`public/media/${file}`));
const gallery = SHOTS.map(
  (g) => `        <figure class="shot" data-group="${esc(g.group)}">
          <a href="media/${esc(g.file)}"><img src="media/${esc(g.file)}" alt="${esc(g.alt)}" width="640" height="360" loading="lazy" decoding="async"></a>
          <figcaption data-ja="${esc(`<b>${esc(g.titleJa)}</b> ${esc(g.captionJa)}`)}"><b>${esc(g.title)}</b> ${esc(g.caption)}</figcaption>
        </figure>`
).join("\n");
const galleryGroups = GALLERY.map(
  (g, i) => `        <button type="button" data-group="${esc(g.id)}" aria-pressed="${i === 0}" data-ja="${esc(g.titleJa)}">${esc(g.title)}</button>`
).join("\n");

const template = readFileSync(here("index.html"), "utf8");
const page = template
  .replace("<!--JSONLD-->", `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`)
  .replace("<!--WORLDS-->", worldCards)
  .replace("<!--LINEMAP-->", lineMap)
  .replace("<!--GALLERY-GROUPS-->", galleryGroups)
  .replace("<!--GALLERY-->", gallery)
  .replace("<!--CHANGES-->", changes)
  .replaceAll("<!--WORLD_COUNT-->", String(worlds.length))
  .replace("<!--LIVE_SINCE-->", esc(built));
writeFileSync(here("public/index.html"), page);

const today = new Date().toISOString().slice(0, 10);
writeFileSync(
  here("public/sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>
${worlds.map((w) => `  <url><loc>${esc(w.url.replace(/\/?$/, "/"))}</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>`).join("\n")}
</urlset>
`
);


console.log(`home: ${worlds.length} worlds, ${commits.length} commit(s) since ${log.through} (from ${from}), ${told} with news, ${openings.size} world(s) opened`);
