// Builds home.seiza.cc from index.html (the template), so the page keeps up
// with the repository. Writes public/index.html and public/sitemap.xml:
//
// - The worlds: Seiza and every world its portals go to, from
//   public/worlds/default/world.json. A new portal shows up on the page.
// - What's new: the months written before it was automatic
//   (changelog.json), plus every commit since its `through` date, in plain
//   words (see item()).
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
    blurb: "The home world: a hall, a classroom, a pond, a meadow with a campsite, and the beach.",
    blurbJa: "ホームのワールド。広間、教室、池、キャンプ場のある草原、そして浜辺。",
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
 * Every commit since `through`, as [day, subject, sha], newest first. A
 * deploy from git (Cloudflare's Workers Builds) clones only the latest
 * commit, so a shallow clone is first deepened back to `through`: commits
 * and trees only, no file contents, so it stays small. If that can't be done
 * (no network to the remote), GitHub's public commit list stands in. With
 * neither, the hand-written months stand alone.
 */
async function history() {
  const read = () => {
    const out = git("log", `--since=${since}`, "--no-merges", "--date=short", "--pretty=%ad%x09%s%x09%H");
    return out ? out.split("\n").map((line) => line.split("\t")) : [];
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
        commits.push([day, String(c.commit.message).split("\n")[0], c.sha]);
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

// Plain words for visitors: news.mjs, which the page uses too, for commits
// made after this build (see the page's "Just landed").
const WORLD_NAMES = Object.fromEntries(portals.worlds.map((w) => [w.id, w.label]));

const months = log.months.map((m) => ({ ...m, items: [...m.items] }));
// A month written by hand can say what it was about in a line, shown above
// its changes; one made only of commits has none.
for (const [date, subject, sha] of [...commits].reverse()) {
  const entry = item(subject, WORLD_NAMES);
  if (!entry) continue;
  if (openings.has(sha)) entry.tag = "world";
  if (months.some((m) => m.items.some((i) => i.text === entry.text))) continue;
  const month = date.slice(0, 7);
  let block = months.find((m) => m.month === month);
  if (!block) months.push((block = { month, items: [] }));
  // Newest first within a month, ahead of the hand-written items.
  block.items.unshift(entry);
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
// copied in at build so they live in one place in the repository.
const GALLERY = [
  { file: "seigazing.jpg", titleJa: "星座を見る", captionJa: "今夜の位置にある本物の星座。名前を押すとカードが出ます", title: "Seigazing", caption: "the real constellations where they are tonight, a card for any name you press", alt: "Seigazing: a clear night sky over the station, the real stars where they are tonight, with Orion, Taurus, Gemini and Canis Major drawn in thin lines and named; Orion's card is open: The hunter. The three stars of his belt are the Tatlong Maria, the Three Marys, in the Philippines. Betelgeuse, his red shoulder, is a supergiant that will one day explode." },
  { file: "seilter-bar.jpg", titleJa: "Seilterのバー", captionJa: "チケットごとにワンドリンク。カウンターにはセイナさん", title: "Seilter's bar", caption: "one drink with every ticket, from Seina-san", alt: "Seilter's drink bar under the stairs: Seina-san behind the counter with the beer tap, the register facing her and a card reader facing you, a lit fridge of drinks, bottles on lit shelves, the DRINK ¥600 menu and a blue neon DRINK sign, red stools along a front papered with gig posters, and Sora the bassist waiting by the counter." },
  { file: "bangka-sundown.jpg", titleJa: "夕暮れのバンカ", captionJa: "海に出ると、うねりがやさしく揺らします", title: "The bangka at sundown", caption: "take it out and the swell rocks it gently", alt: "Sundown at the beach: the bangka, a white outrigger canoe with bamboo floats, moored at the pier on a calm sea, the pier's string lights and lamp on, the beach huts and umbrellas behind under a pink and orange sky." },
  { file: "seishore-livehouse.jpg", titleJa: "夜のSeilter", captionJa: "シーショアのライブハウス。角の看板に一文字ずつ違う色の名前", title: "Seilter, at night", caption: "Seishore's live house, its name a letter to a colour down the corner sign", alt: "Night in Seishore's west quarter: Seilter's building, its name down a tall sign on the corner a letter to a colour, a B1 stand sign at its door, its stairwell open to the street behind a railing, and the practice studio's signs lit in the windows upstairs; a vending machine and the bus stop along the pavement." },
  { file: "seishore-livehouse-hall.jpg", titleJa: "地下のホール", captionJa: "星束バンドのライブ", title: "Down in the hall", caption: "Seisoku Band plays a show", alt: "Inside Seilter's basement hall during a show: Seisoku Band on the stage under coloured spotlights, a lead and a rhythm guitarist and a bassist at their mics and the drummer behind, the SEILTER sign at the back, and a fan in front waving a light stick." },
  { file: "chairlift-lights.jpg", titleJa: "クリスマスのチェアリフト", captionJa: "ケーブルに沿ったイルミネーションと、駅のそばのツリー", title: "The chairlift at Christmas", caption: "fairy lights along the cable, a tree by the station", alt: "At night, the chairlift's bottom station glows under its roof, fairy lights in every colour swagged along its eaves and the cable, a Christmas tree lit beside it." },
  { file: "fireworks.gif", titleJa: "セイナビ", captionJa: "部屋のみんなで見る花火。編集パネルから打ち上げ", title: "Seinabi", caption: "fireworks for the whole room, launched from the Edit panel", alt: "Night from the end of Seishore's pier, its rail lights glowing: Seinabi's fireworks go up over the sea, left and right, each burst flashing and lighting the sky in its colour: peonies with cores of another colour, rings, a crescendo sweeping across, then three golden willows." },
  { file: "fishing.gif", titleJa: "桟橋で釣り", captionJa: "ガルンゴンが一匹。釣るたびにカードが出ます", title: "Fishing off the pier", caption: "a galunggong, and a card for every catch", alt: "On a sunny afternoon an avatar stands at the end of the beach's pier beside a bangka and casts; the float lands out on the sea, bobs, dips, and with a strike a galunggong flies up on the line as a card comes up: New! Round scad, Galunggong, 22.8 cm, 130 g, common, the everyday fish of Filipino tables, fried crisp." },
  { file: "trophies.jpg", titleJa: "トロフィー", captionJa: "端末だけに残り、共有するかはあなた次第", title: "Trophies", caption: "kept on your device, shared only if you want", alt: "The trophies page, 41 of 117, open at Food and drink: medals on ribbons, One-Drink Minimum, Maximum Vibes (a mug), Konbini Gourmet (an onigiri) and Itadakimasu (a bowl and chopsticks) earned in bronze, each with its date, its line and a Share button; Free Refills Is a Lifestyle greyed out at 3 of 5; and below, Hydration Station's water drop in silver, a cream soda, and two still to earn." },
  { file: "moon-jump.gif", titleJa: "Seiza Moon", captionJa: "地球の6分の1の重力で、基地の上をジャンプ", title: "Seiza Moon", caption: "a jump in a sixth of Earth's gravity, over the base", alt: "On the Moon, a jump in a sixth of Earth's gravity: from beside a sign reading Tonight we Seiza Moon, the view rises over the base (the white habitat dome with Mira at its airlock, the glass greenhouse, the dish station, the gold-foiled lander, a flag) and floats slowly back down, the Earth hanging in a black, starry sky." },
  { file: "moon-mira.jpg", titleJa: "月のミラ", captionJa: "基地の管理人。エアロックの前で、ヘルメット姿", title: "Mira, on the Moon", caption: "the base's caretaker, in her helmet at the airlock", alt: "Mira, the Moon base's caretaker, in a white suit and a clear space helmet, stands before the habitat's airlock, its doors marked 気密室 AIRLOCK under a sign reading 居住モジュール HABITAT; the greenhouse's airlock open beside it, spacesuits on their rack inside, and the Earth over the dome." },
  { file: "moon-greenhouse.jpg", titleJa: "月の温室", captionJa: "育成ライトの下のレタスとトマト", title: "The Moon's greenhouse", caption: "lettuce and tomatoes under grow lights", alt: "Inside the Moon base's glass greenhouse: frame ribs against a starry sky, three beds of lettuce and tomatoes, a hydroponic rack and a water tank under pink grow lights, and a potting bench of seedlings." },
  { file: "makiling-climb.gif", titleJa: "マキリン山へ", captionJa: "実際の形の山を、犬と一緒に歩いて", title: "Up Mt. Makiling", caption: "its real shape, with a dog along for the walk", alt: "An avatar walks up a dirt trail on a forested hill toward a flagpole and a summit marker, a dog trotting beside her." },
  { file: "swim.gif", titleJa: "泳ぐ", captionJa: "浅瀬の向こうへ、カピバラと並んで", title: "Swimming", caption: "out past the shallows, beside a capybara", alt: "An avatar swims a breaststroke in the sea, her head above the water, a capybara paddling alongside." },
  { file: "pets.gif", titleJa: "ペット", captionJa: "止まるとおすわりする犬、猫、カピバラ", title: "Pets", caption: "a dog, a cat, or a capybara that sits when you stop", alt: "At golden hour on the mountain, an avatar stands with a sitting dog, a sitting cat, and a capybara lying in the grass." },
  { file: "ride-night.gif", titleJa: "夜の乗り物", captionJa: "原付のヘッドライトと、かご付きの自転車", title: "Rides at night", caption: "a moped's headlight, and a bike with a basket", alt: "At night a rider on a moped and a rider on a bike roll along side by side, the moped's headlight lighting the ground ahead." },
  { file: "fantasy.gif", titleJa: "ファンタジーモード", captionJa: "刀で死霊使いと戦う", title: "Fantasy mode", caption: "a katana against a necromancer", alt: "On a beach at dusk, a fighter trades katana cuts with a necromancer, who casts a bolt and raises three small skeletons; then the katana's special bursts between them in a dome of flame." },
  { file: "band.gif", titleJa: "バンドモード", captionJa: "和太鼓、ドラム、キーボード、ギター、ベース、ペンライト", title: "Band mode", caption: "taiko, drums, keys, guitars and bass, and light sticks", alt: "On a beach at dusk, a taiko player, a drummer, a keyboard player, and an acoustic, an electric and a bass guitarist play while two fans wave light sticks." },
  { file: "together-consent.gif", titleJa: "ハグ", captionJa: "「はい」のあとだけ", title: "A hug", caption: "only after a yes", alt: "One avatar asks another for a hug; after Yes, they step close and hug." },
  { file: "campsite.jpg", titleJa: "キャンプ場", captionJa: "夜、たき火のそばで", title: "The campsite", caption: "at night, by the fire", alt: "Night at the campsite: an avatar sits by a campfire under a starry sky, a tent to one side." },
  { file: "classroom.jpg", titleJa: "教室", captionJa: "手を挙げる生徒と、黒板の前の先生", title: "The classroom", caption: "a hand up, the teacher at the board", alt: "A classroom with students at desks, one raising a hand, the teacher at the board, and a screen." },
  { file: "garden.jpg", titleJa: "庭", captionJa: "鯉の泳ぐ池を歩いて", title: "The garden", caption: "wading in the pond among the koi", alt: "The garden at dusk: an avatar wades in the pond among koi and lily pads." },
  { file: "designer.jpg", titleJa: "アバターデザイナー", captionJa: "ブラウザで、インストールなしで", title: "The avatar designer", caption: "in the browser, nothing to install", alt: "The avatar designer: a preview of a designed avatar beside controls for its look." },
];
mkdirSync(here("public/media"), { recursive: true });
// The hall's clip leads the hero; the rest run along the filmstrip, newest first.
for (const file of ["hero.gif", ...GALLERY.map((g) => g.file)]) copyFileSync(new URL(`../docs/media/${file}`, import.meta.url), here(`public/media/${file}`));
const gallery = GALLERY.map(
  (g) => `        <figure class="shot">
          <a href="media/${esc(g.file)}"><img src="media/${esc(g.file)}" alt="${esc(g.alt)}" width="640" height="360" loading="lazy" decoding="async"></a>
          <figcaption data-ja="${esc(`<b>${esc(g.titleJa)}</b>、${esc(g.captionJa)}`)}"><b>${esc(g.title)}</b>, ${esc(g.caption)}</figcaption>
        </figure>`
).join("\n");

const template = readFileSync(here("index.html"), "utf8");
const page = template
  .replace("<!--JSONLD-->", `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`)
  .replace("<!--WORLDS-->", worldCards)
  .replace("<!--LINEMAP-->", lineMap)
  .replace("<!--GALLERY-->", gallery)
  .replace("<!--CHANGES-->", changes)
  .replaceAll("<!--WORLD_COUNT-->", String(worlds.length))
  .replace("<!--LIVE_SINCE-->", esc(built))
  .replace("<!--WORLD_NAMES-->", esc(JSON.stringify(WORLD_NAMES)));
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


console.log(`home: ${worlds.length} worlds, ${commits.length} commit(s) since ${log.through} (from ${from}), ${openings.size} world(s) opened`);
