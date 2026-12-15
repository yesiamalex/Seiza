# Seiza Moon

**Tonight we [Seiza Moon](https://moon.seiza.cc).** Walk the grey plains of a
small research base in a sixth of Earth's gravity, drive the rover, step
inside to see what's growing, and look up to find the Earth hanging overhead.

<table>
  <tr>
    <td width="50%"><img src="../../docs/media/moon-jump.gif" alt="On the Moon, a jump in a sixth of Earth's gravity: from beside a sign reading Tonight we Seiza Moon, the view rises over the base (the white habitat dome with Mira at its airlock, the glass greenhouse, the dish station, the gold-foiled lander, a flag) and floats slowly back down, the Earth hanging in a black, starry sky."></td>
    <td width="50%"><img src="../../docs/media/moon-mira.jpg" alt="Mira, the Moon base's caretaker, in a white suit and a clear space helmet, stands before the habitat's airlock, its doors marked 気密室 AIRLOCK under a sign reading 居住モジュール HABITAT; the greenhouse's airlock open beside it, spacesuits on their rack inside, and the Earth over the dome."></td>
  </tr>
  <tr>
    <td align="center"><sub>Jump in a sixth of Earth’s gravity</sub></td>
    <td align="center"><sub>Meet Mira, who looks after the base</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="../../docs/media/moon-habitat.jpg" alt="Inside the Moon base's habitat dome: panelled walls with round windows, bunk beds, four consoles with lit screens and their chairs, a round table with orange stools and a little tree, and blue lockers."></td>
    <td width="50%"><img src="../../docs/media/moon-greenhouse.jpg" alt="Inside the Moon base's glass greenhouse: frame ribs against a starry sky, three beds of lettuce and tomatoes, a hydroponic rack and a water tank under pink grow lights, and a potting bench of seedlings."></td>
  </tr>
  <tr>
    <td align="center"><sub>Step into the habitat, where the crew lives</sub></td>
    <td align="center"><sub>See lettuce and tomatoes growing under the stars</sub></td>
  </tr>
</table>

## What's in it

- **The ground** (`client/moon.ts`): rolling regolith with craters (a bowl,
  a raised rim, a spray of ejecta), levelled round the base, rising to hills
  toward the horizon. You can walk 110 m out in any direction.
- **Gravity** at 0.165 of Earth's (world.json `gravity`): jumps go about six
  times as high and float down.
- **The sky** (`client/MoonScene.tsx`, world.json `space`): black, even in
  sunlight, thick with stars that don't twinkle; the Sun low in the east,
  so the craters and the base cast long, hard shadows; and the Earth high
  over the habitat, lit by that same Sun, so it shows a true phase.
- **The base:** the habitat dome (a table to sit at, consoles, bunks) and
  the glass greenhouse dome (beds of plants under pink grow lights), each
  through its own airlock; the lander with its gold foil, ladder, and
  engine bell; the rover (two seats to sit in); the solar array; the dish
  pointed at Earth; and Seiza's flag, held out by a rod along its top,
  since there's no air to fly it.
- **Mira** (`client/knowledge.ts`), the base's caretaker, answers questions
  in English and Japanese: where you are, gravity, why the sky is black,
  Earth's phases and earthshine, a lunar day, craters, the base, the
  greenhouse, the lander, and the rover. Real facts, kept simple, answered
  offline by Seiza's own small retriever.
- **Helmets** (`client/Helmets.tsx`): everyone wears a clear one outside,
  Mira too; it comes off inside the domes, where the air is.
- **Airlocks** (`client/Base.tsx`): doors that slide open as you come and
  take turns, never both open at once; a rack of suits and helmets inside
  each. The habitat's lower bunks are beds you can lie in.
- **"Tonight we Seiza Moon!"** on a sign at arrival and on its loading
  screen (world.json `tagline`), where the Seikansen runs out through space.
- It's silent outside: there's no air to carry sound. And no heat: Seiza's
  heat follows a daytime sky the Moon doesn't have.

## Deploy

```bash
npx wrangler login
node worlds/moon/build.mjs
npx wrangler deploy --config worlds/moon/wrangler.jsonc
```

Then, in the Cloudflare dashboard, for the `moon` Worker:

1. **Settings > Variables and Secrets:** add `SEIZA_ADMIN_KEY` (or
   `SEIZA_EDITOR_PASSWORD`), and `CLOUDFLARE_TURN_KEY_ID` and
   `CLOUDFLARE_TURN_KEY_API_TOKEN`. Secrets belong to one Worker.
2. **Settings > Domains & Routes > Add > Custom domain:** `moon.seiza.cc`.

Run it locally:

```bash
VITE_SEIZA_WORLD_ID=moon npm run dev   # PowerShell: $env:VITE_SEIZA_WORLD_ID="moon"; npm run dev
npm run worker:dev                     # in a second terminal
```
