# Seishore

**Seishore** is a small Japanese seaside town, after Yuigahama in Kamakura on
the Shonan coast, a much-loved and livable stretch of coast south of Tokyo:
a getaway for an afternoon, and a place to practise Japanese and English
with the people who live there. It's built on Seiza's own grounds (the
meadow, the coast, the beach) at `seishore.seiza.cc`. Its shop names and
signs are its own; it imitates no real business.

<img src="../../docs/media/seishore-livehouse.jpg" width="720" alt="Night in Seishore's west quarter: Seilter, the live house, its name lit over the door a letter to a colour, beside a vintage clothes shop's bright window.">

## What's in it

- **The street** (`client/Town.tsx`, laid out in `client/plan.ts`): a
  shōtengai of two-storey houses with tiled roofs, balconies and wind chimes,
  utility poles and their wires, a curved traffic mirror, vending machines
  (click one for a drink), a fish shop, a surf shop.
- **Rooms you walk into:** Umi Mart, the konbini (shelves, fridges,
  magazines, the counter and its clerk, the door chime, the fridges' hum, a
  greeting as you come in); Shiosai, the café (tables for two you can sit
  at, coffee steaming); Hama Kitchen, the family restaurant (booths, the
  kitchen's pass and its chef, the drink bar, customers at their tables).
- **The Shiokaze Line** (`client/Transit.tsx`, timetable in
  `client/vehicles.ts`): a two-car train along the coast between
  Seishore-Kaigan station, by the street, and Yamanomae, at the mountain's
  foot. A level crossing at the top of the street, after the famous one by
  Kamakura-Kōkōmae station, with its bell, lights and barriers, and a bench to
  watch from. Click a seat inside to ride; stand up to get off.
- **The bus:** up and down the coast road, stopping by the sea. Sit inside
  and ride it too. Both have drivers and passengers, and announce their
  stops in Japanese and English. Every visitor sees them in the same place:
  the timetable runs off the clock, with nothing sent over the network.
- **Nishi-machi** (`client/nishi.ts`, `client/NishiScene.tsx`), the west
  quarter past the meadow: Nishi-dōri, a second shopping street through a
  lit arch, with a bookshop (take a book down and read it; everyone sees
  you reading), a music shop (try the instruments), a burger shop, a
  kissaten, a yose café, and a dojo where the sensei spars with you; behind
  it a yokochō, a lantern alley of stalls, and Nishi Park. A community bus
  goes round the quarter's ring road, four stops on the way, and a rack by
  the meadow lends you a bike.
- **Seilter (セイルター), the live house** (`client/livehouse.ts`,
  `client/LiveHouseScene.tsx`): across the ring road's north side from the
  lantern alley, in the basement (B1) of a two-storey building with a vintage
  clothes shop beside it and a rehearsal studio upstairs: its name lit over
  the door and down the corner, a letter to a colour, tonight's bill chalked
  on a board, a vending machine in the nook beside it. A stair papered in
  old flyers goes down to the lobby, where reception faces you and the
  lockers stand on your right; on your left, a heavy soundproof door, held
  open, leads into a low black hall: a checkered stage with a kit, keys, a guitar
  and a bass, amps, mics and wedges under a truss of coloured lights, a big
  round clock on the wall behind it, a mirror ball whose specks sweep the
  walls as it turns, dust drifting through the light, posters for the town's
  (made-up) bands, the PA booth, and the bar, where Seina-san, who runs the
  place, tells you how a gig night goes in Japan (the drink ticket, OPEN and
  START). PA-san does the sound; the house band, Seisoku Band (星束バンド),
  hangs about the stage and the floor (their shy guitarist near a mango box
  in the corner), and a touring bassist drifts between the bar and the stage,
  drink in hand. Click anything on the stage to try it; with band mode on, it's
  yours to play. Inspired by Shimokitazawa's basement live houses, with its
  own name (a pun on "Sei"), signs, bands and people.
- **The chairlift** (the base world's now, `src/scene/lift/`, in every built-in world the mountain stands in): from past the
  meadow's north end up Mt. Makiling, nearly to the summit, over three
  towers. Open chairs for two; they slow right down through each station,
  so click a seat as one creeps past, and the safety bar and footrest come
  down once you're out, your feet hanging over the slope. Stand up to get
  off at the other end. Like the train, it runs off the clock, so everyone
  sees the same chairs. Lit after dark, with fairy lights down its cable.
- **The shrine** by the campsite: click its offering box and you throw a
  coin, ring the bell, bow twice, clap twice, pray, and bow (captions show
  each step); a fortune box (omikuji) beside it. **The temple**, Seikai-ji, by
  Yamanomae: hands together, no clapping, incense smoke.
- **People** (`client/people.ts`, `client/knowledge.ts`): Haruka at the
  konbini, Mio at the café, Takeda-san the chef, Genji-san the fisherman,
  Kaito the surfer, Satō-san the neighbour, Yūto the student. Each says
  things now and then in a bubble, Japanese with English under it, and aloud
  in Japanese when you're close (the browser's own voice, if it has one).
  Click one to ask about the town, its food, the shrine and the temple, the
  train, or how to say something; every answer shows both languages. No
  language model: Seiza's guides' own small retriever, answering from what's
  written here.
- **Sounds**, all made in code: the surf, black kites and gulls, wind
  chimes, the crossing's bell, the train's motors and rail joints, the bus's
  diesel and air doors, the kitchen's sizzle.
- **Sky:** Kamakura's (`"site": "shonan"`), its sun and seasons, and Seiza's
  Japanese seasons.

## Deploy

```bash
npx wrangler login
node worlds/seishore/build.mjs
npx wrangler deploy --config worlds/seishore/wrangler.jsonc
```

Then, in the Cloudflare dashboard, for the `seishore` Worker:

1. **Settings > Variables and Secrets:** add `SEIZA_ADMIN_KEY` (or
   `SEIZA_EDITOR_PASSWORD`), and `CLOUDFLARE_TURN_KEY_ID` and
   `CLOUDFLARE_TURN_KEY_API_TOKEN`. Secrets belong to one Worker.
2. **Settings > Domains & Routes > Add > Custom domain:** `seishore.seiza.cc`.

Run it locally:

```bash
VITE_SEIZA_WORLD_ID=seishore npm run dev   # PowerShell: $env:VITE_SEIZA_WORLD_ID="seishore"; npm run dev
npm run worker:dev                         # in a second terminal
```
