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

- **The street** (`client/Town.tsx`, laid out in `client/plan.ts`): a
  shōtengai of two-storey houses with tiled roofs, balconies and wind chimes,
  utility poles and their wires, a curved traffic mirror, vending machines
  by the crossing (click one for a drink; lit windows of bottles and cans
  with their prices, coin and card slots, a glow on the pavement by night;
  `client/VendingMachine.tsx`, Seilter's too), a fish shop, a surf shop.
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
  watch from. Click a seat inside to ride; stand up to get off. Gates in the
  railway fence slide open as you come near and shut behind you, like the
  chairlift's: halfway along Seishore-Kaigan's platform (the way from the
  chairlift), past Yamanomae's shelter, and at the far end of the line
  (`client/FenceGates.tsx`), each with a small lamp on its post. After dark
  the platforms are lit from lamp posts behind the fence, and Seikai-ji by
  stone lanterns before its hall, bronze lanterns under its eaves and two
  paper lanterns under its gate, 星 and 海 (`client/LineLights.tsx`).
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
  clothes shop beside it (mannequins in its window, a rail of clothes
  behind them) and a rehearsal studio upstairs. Its name runs down the
  corner in a ring of chasing bulbs, and inside, over reception, in a
  slanted hexagon of them. Tonight's bill is chalked on a board,
  and a vending machine stands on the pavement by the outside stair's foot
  (click it for a drink). The lit stand sign on the pavement has a ring of little bulbs
  round each face. By night the sign
  throws a warm halo on the tiled building, and light spills onto the
  pavement from the doorway, the stairwell and the shop's window. The stairwell's street
  side is open over a railing, with a flowerbed along the pavement, so you
  look down the stairs as you pass. Turn right in at the door and go down:
  brown tiles to above head height, posters here and there, a flat, dark
  ceiling. Reception is at the foot of the stair, a booth's front across
  the stairwell's end under its sign: the counter, a monitor on the door
  camera, and beside it a half gate that swings away as you walk into it,
  so you can get behind to the stool and sit.
  On your left, a heavy soundproof door (shut it, and the band is muffled
  more on the stair and the street) leads to a narrower stair, papered in more posters,
  that turns and runs down beside the hall behind a balustrade. At its foot
  is the bar on your left (click the counter for a drink, 600 yen
  whatever it is), where Seina-san, who runs the place, tells you how a gig
  night goes in Japan (the drink ticket, OPEN and START). Turn
  right into the low black hall: the stage on your right, with a kit, keys,
  a guitar and a bass, amps, mics and wedges under a truss of coloured
  lights; ahead, the big round clock among its pipes, a bench under it; on
  your left, the PA booth, its light switches grouped on the wall beside
  it (stage, house, bar, PA, signs, outside). A mirror ball's specks sweep
  the walls, dust drifts through the light, and the walls carry posters for
  the town's (made-up) bands and years of bands' signatures. Facing the
  stage, a door on its left by the clock wall leads backstage (it shuts
  too, and muffles the hall): a sofa, a mirror ringed with bulbs, a rack of
  clothes. South of the stage, behind a door marked STAFF ONLY, is the
  staff room: sage and plaster walls under its own strip light, a desk
  with a PC (two screens), a little table with two chairs to sit on,
  lockers, shelves of cables and merch, road cases, a fridge with a kettle
  on it, a TV on the stage camera, a clock, a framed gig photo and jackets
  on a hook. Over the bar, a TV hangs from the ceiling on the stage camera
  too.
- **Seilter Studio, upstairs** (`client/SeilterUpstairs.tsx`): up a steel
  stair outside, along the building's east side, to a door on the first
  floor. Inside is a small lobby (a desk with a PC and the booking board,
  a sofa, a plant, a vending machine) and, through a heavy door with
  練習中 lit over it while it's shut, the rehearsal room: padded walls,
  bass traps and wooden diffusers, carpet, ceiling light panels, a kit,
  keys, a guitar and a bass on stands, two rental guitars on the wall,
  amps, mic stands, a small PA, a mixer cart, a sofa and a wall of
  mirror. The lobby has gig posters and a screen over its sofa with the
  studio's rates. Click an instrument or a mic to try it. Shut, the room all but
  holds its noise in. The building's storeys are real: upstairs and the
  hall below are separate floors (`WorldFloor.above` and `Obstacle.under`
  in `src/scene/layout.ts`).
- Seilter's doors are ordinary doors: click or tap one and it swings open
  or shut, its lever dipping. Each carries its own stickers and a flyer.
  The doors, light switches and requests answer at once, even when the
  connection is slow (they catch up with everyone else's when it's back).
  Its mirrors (backstage and in the studio) are the main world's kind:
  only people are drawn live, over a still of the room, so they don't
  cost a second drawing of the room. Each draws only the people in its
  own room (`reach` on `MirrorGlass`), not a hall full of them. There are seats at the bar, on the
  bench, backstage, in the staff room and upstairs.
- **Seilter's people:** PA-san does the sound; the house band, Seisoku
  Band (星束バンド), hangs about the stage and the floor (their shy guitarist
  near a mango box in the corner), and a touring bassist drifts between the
  bar and the stage, drink in hand. Now and then the band gathers round the
  pillar's ledge to talk (set lists, crepes, who's hungry). Click the
  REQUEST panel on the stage's front and they play one of their own songs
  (`client/seilterSongs.ts`, `client/SeilterBand.tsx`): they walk to their
  places, the house lights go down and the stage's come up (back to the
  switches after the bows), Akane says hello, Hikari counts it in, and they
  play it, each
  with their instrument in hand and their own face for it (Michi shuts her
  eyes for her solo). PA-san takes the desk; Seina-san and Yoino-san watch
  from in front of it; a few regulars come down the stairs with light
  sticks. Everyone has a line or two along the way, and Akane's lyrics show
  as she sings. Everyone in the world sees the same show. Click anything on the stage to try it; with band mode on, it's
  yours to play, where it is: at the kit you sit on its stool, at the keys
  you stand at them, and a guitar or bass comes off its stand into your
  hands, the stand left empty for everyone till you put it down, as the
  music shop's and the rehearsal studio's do too
  (`client/worldInstruments.ts`). Inspired by Shimokitazawa's basement live houses, with its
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
