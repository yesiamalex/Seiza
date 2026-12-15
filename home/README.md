# home.seiza.cc

Seiza's homepage: what Seiza is, the worlds, what's new, and how to host
your own. It's a static page in `public/`, served straight from storage; a
small Worker (`worker.mjs`) wakes only for `/api/…`.

## English and Japanese

The language button in the bar (日本語 ⇄ EN) works like the worlds' own
(`src/i18n/lang.ts`): each visitor's choice, remembered on their device
under the same `seiza.lang` key, and Japanese by default on a browser set
to Japanese. The English stays in the HTML, so search engines and visitors
without JavaScript get the whole page. Each element's Japanese sits beside
it: `data-ja` holds its markup, `data-ja-label` its `aria-label`. Text the
page's script writes asks `SeizaLang.L(en, ja)` and redraws on
`SeizaLang.on(...)`.

When you add text to `index.html`, give it a `data-ja`. The worlds'
Japanese names and blurbs come from `labelJa` and `blurbJa` in
`public/worlds/default/world.json`, and the gallery's from `titleJa` and
`captionJa` in `build.mjs`. The changelog's items are in English only; their
months, counts, and tags are in both.

## Writing for visitors

This page, the README, and the worlds' own blurbs are read by people who
have never been in. Say what they can do there, in a sentence a friend would
say. A caption is an invitation ("Take a bangka out at sundown"), not a note
on what changed or how it's built. Pictures are grouped by what you can do
(`GALLERY` in `build.mjs`), not by when they were taken.

## Counts

Plain counts of visits to this page, in a Durable Object: each visit
counts once, by its country (Cloudflare's two letters), the site it came
from (host name only), phone or computer, and the hour; and each world
opened from the page. No ids or tokens, nothing that tells one visitor from
another. A browser with Do Not Track or Global Privacy Control on counts
as a visit, by its country, the hour, and phone or computer, but not the
site it came from, and it sends no worlds opened from the page (the day's
`quiet` says how many there were). The page shows every visit so far by country, at
its foot: the visit's own request (`/api/hit`) answers with them, so a
visit is one Worker request and one storage write (`/api/visitors` gives
them without counting). admin.seiza.cc reads the days (`/api/stats`, only
with the token). Three years are kept.

For admin to read them, set the token once: `npx wrangler secret put
SEIZA_STATS_TOKEN --config home/wrangler.jsonc` (the same one the worlds and
the admin page have). The page's own count needs no token.

## How it stays current

`build.mjs` writes two files the page reads (both git-ignored):

- `public/worlds.json`: Seiza and every world its portals go to, from
  `public/worlds/default/world.json`. Add a portal, and the world shows up
  here on the next deploy.
- "What's new", in the page itself: the months in `changelog.json`, written
  by hand, and any commit since its `through` date whose message has a line
  for visitors (see `news.mjs`):

  ```text
  feat(sky): ...

  News: Look up on a clear night and find the real constellations.
  ```

  Most commits don't need one: leave it out, and the page says nothing. It's
  tagged **New** on a `feat` and **Better** on anything else; a commit that
  adds a world's `world.json` is tagged **World**.
- `public/news.mjs`: a copy of `news.mjs`, for the page itself.

Between deploys, the page keeps up on its own: a "Just landed" strip
above the months asks GitHub's public commit list for commits made after the
build's newest, and shows any with a `News:` line, using the same `news.mjs`.
There's no key and no tracking, the text is only ever set as text, and if
GitHub doesn't answer (offline, or its limit of 60 requests an hour per
visitor), the strip just stays hidden. A deploy folds those commits into
the months. Visitors' browsers do contact `api.github.com` for this.

To rewrite a month by hand, add it to `changelog.json` and move `through`
past it: a day, or an exact time (`2026-11-22T19:46:57+08:00`) when the
day was only partly written up, so later commits that day still show. A hand-written month can also have a `summary`: one line on what
it was about, shown above its changes.

On the page, each month is headed by its counts (changes, new, worlds,
better) and its summary, if it has one. It shows its first six changes with a "Show all", the two latest
months show and the rest fold behind a button, and chips filter by kind.
All of it is the page's script working on what the build wrote into the
HTML, so without JavaScript, and for search engines, every change shows.

## Deploy

```bash
node home/build.mjs
npx wrangler deploy --config home/wrangler.jsonc
```

This also attaches the `home.seiza.cc` custom domain, if `seiza.cc` is on
the same Cloudflare account. Otherwise, remove `routes` from
`wrangler.jsonc` and add the domain in the dashboard under **Settings >
Domains & Routes**.

### Deploy from git (Workers Builds)

Create a Worker from the repository in the Cloudflare dashboard
(**Workers & Pages > Create > Import a repository**), then under
**Settings > Build**:

- **Root directory:** `home`
- **Build command:** `node build.mjs`
- **Deploy command:** `npx wrangler deploy`
- **Non-production branch deploy command** (if shown):
  `npx wrangler versions upload`

"What's new" needs the commit history, and a deploy from git clones only the
latest commit. So the build deepens the clone back to `through` first
(commits and trees, no file contents). If it can't reach the repository,
it asks GitHub's public commit list instead. Its log line says which it
used: `(from git)`, `(from GitHub)`, or `(from nowhere)`, when only the
hand-written months show. Neither step waits long: a build that hung here
would never deploy. GitHub allows 60 requests an hour without a key, shared
by every build on the same machine; a `GITHUB_TOKEN` build variable (a
read-only token is enough) lifts that, but the git step usually makes it
unnecessary.

Preview it locally: `node home/build.mjs`, then any static server, for
example `npx serve home/public`.
