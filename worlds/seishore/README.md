# Seishore

**[Seishore](https://seishore.seiza.cc)** is a small Japanese seaside town,
inspired by Yuigahama in Kamakura, a much-loved stretch of coast south of
Tokyo. Come for an afternoon by the sea, a ride on the coastal train, or a
show at the live house, and practise your Japanese or English with the people
who live there. Its shops and signs are its own; it imitates no real business.

<table>
  <tr>
    <td width="50%"><img src="../../docs/media/seishore-livehouse.jpg" alt="Night in Seishore's west quarter: Seilter's building, its name down a tall sign on the corner a letter to a colour, a B1 stand sign at its door, its stairwell open to the street behind a railing, and the practice studio's signs lit in the windows upstairs; a vending machine and the bus stop along the pavement."></td>
    <td width="50%"><img src="../../docs/media/seishore-livehouse-hall.jpg" alt="Inside Seilter's basement hall during a show: Seisoku Band on the stage under coloured spotlights, a lead and a rhythm guitarist and a bassist at their mics and the drummer behind, the SEILTER sign at the back, and a fan in front waving a light stick."></td>
  </tr>
  <tr>
    <td align="center"><sub>Find Seilter, the live house on the corner</sub></td>
    <td align="center"><sub>Catch Seisoku Band downstairs</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="../../docs/media/seilter-bar.jpg" alt="Seilter's drink bar: Seina-san behind the counter by the beer taps, a drinks menu and a blue neon DRINK sign on the wall, bottles on lit shelves, a glowing fridge, and three red stools along a front papered with gig posters."></td>
    <td width="50%"><img src="../../docs/media/chairlift-lights.jpg" alt="At night, the chairlift's bottom station glows under its roof, fairy lights in every colour along its eaves and the cable, a Christmas tree lit beside it."></td>
  </tr>
  <tr>
    <td align="center"><sub>Pull up a stool at Seina-san’s bar</sub></td>
    <td align="center"><sub>Ride the chairlift, dressed for Christmas</sub></td>
  </tr>
</table>

## What's in it

**By the sea**

- **The street:** a shōtengai of two-storey houses with tiled roofs and wind
  chimes, a fish shop, a surf shop, and vending machines by the crossing.
- **Shops to step into:** Umi Mart, the konbini; Shiosai, the café; and Hama
  Kitchen, the family restaurant. Order something, and it comes to your table.
- **The Shiokaze Line:** a two-car train along the coast, from
  Seishore-Kaigan by the street to Yamanomae at the mountain's foot, over a
  level crossing after the famous one at Kamakura-Kōkōmae. Click a seat to
  ride, and stand up to get off.
- **The bus,** up and down the coast road. Like the train, it announces its
  stops in Japanese and English.
- **The shrine,** by the campsite: rinse your hands, throw a coin, ring the
  bell, and draw a fortune (omikuji). Captions show each step. **The temple,**
  Seikai-ji, is by Yamanomae, lit by lanterns after dark.
- **The chairlift,** up Mt. Makiling nearly to the summit, with fairy lights
  down its cable.

**Nishi-machi, the west quarter**

- **Nishi-dōri,** a second shopping street: a bookshop (take a book down and
  read it), a music shop (try the instruments), a burger shop, a kissaten, a
  yose café where the teller performs whole rakugo stories, and a dojo. In
  fantasy mode, challenge the two students (both at once) or the sensei to
  a match: they fight back, and each has a health bar.
- **The yokochō,** a lantern alley of stalls, and Nishi Park behind it.
- **A community bus** round the ring road, and a rack that lends you a bike.

**Seilter (セイルター), the live house**

- **The way in:** down the stairs from the street to reception, then through
  a heavy soundproof door to the hall.
- **The bar:** pull up a stool. Every drink is 600 yen, and Seina-san, who
  runs the place, will tell you how a gig night goes in Japan.
- **The hall:** a low black room with a mirror ball, a lit stage, and
  instruments anyone can try.
- **The show:** press REQUEST on the front of the stage, and Seisoku Band
  (星束バンド) plays one of its own songs. The lights go down, a few regulars
  come in with light sticks, and everyone in the world sees the same show.
- **Behind the scenes:** a dressing room, a staff room, and, up the outside
  stair, a rehearsal studio with a wall of mirror.

It's inspired by Shimokitazawa's basement live houses, with its own name (a
pun on "Sei"), signs, bands, and people.

**The people**

Haruka at the konbini, Mio at the café, Takeda-san the chef, Genji-san the
fisherman, Kaito the surfer, Satō-san the neighbour, Yūto the student, and
the regulars at Seilter. Click one to ask about the town, its food, the train,
or how to say something. Every answer is in Japanese and English, and was
written by a person: there's no language model.

## How it's built

| What | Where |
|---|---|
| The street | `client/Town.tsx`, laid out in `client/plan.ts`; `client/VendingMachine.tsx` |
| The train and the bus | `client/Transit.tsx`, timetable in `client/vehicles.ts`; `client/FenceGates.tsx`, `client/LineLights.tsx` |
| Nishi-machi | `client/nishi.ts`, `client/NishiScene.tsx` |
| Seilter | `client/livehouse.ts` (the plan), `client/LiveHouseScene.tsx`; upstairs, `client/SeilterUpstairs.tsx` |
| The band and its songs | `client/SeilterBand.tsx`, `client/seilterSongs.ts`; `client/worldInstruments.ts` |
| The people | `client/people.ts`, `client/knowledge.ts` |
| The chairlift | `src/scene/lift/`, shared with every built-in world the mountain stands in |

- **The same for everyone.** The train, the bus, and the chairlift run off
  the clock, so every visitor sees them in the same place with nothing sent
  over the network.
- **Doors, switches, and requests** answer at once, even on a slow
  connection, and catch up with everyone else's when it's back. A shut door
  muffles what's behind it.
- **Storeys are real.** The studio and the hall below it are separate floors
  (`WorldFloor.above` and `Obstacle.under` in `src/scene/layout.ts`).
- **Mirrors** draw only the people in their own room, live, over a still of
  the room (`reach` on `MirrorGlass`).
- **Sounds** are all made in code: the surf, kites and gulls, the crossing's
  bell, the rail joints, the kitchen's sizzle. People's Japanese lines are
  spoken in the browser's own voice, if it has one.
- **The sky** is Kamakura's (`"site": "shonan"`), with its sun and seasons.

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
