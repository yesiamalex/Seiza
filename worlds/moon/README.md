# Seiza Moon

**Seiza Moon** — *tonight we Seiza Moon* — is a small research base on the
Moon, at `moon.seiza.cc`: walk the grey regolith in a sixth of Earth's
gravity, look up at the Earth hanging over the base, and step inside.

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
- It's silent outside: there's no air to carry sound.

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
