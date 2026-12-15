# Admin and moderation

How to be in charge of a room: what you can do, how to set it up, and what
the limits are.

## Quick start

1. Set an admin key on your Worker (once). See [Set a Worker secret](#set-a-worker-secret).

   ```bash
   npx wrangler secret put SEIZA_ADMIN_KEY
   ```

2. Join your room, select **Admin** at the top right, and enter the key.
3. Select the world's name at the top left to see who's here. Each person's
   row has your controls.

You sign in again each time you reload. That's
[on purpose](#why-do-i-have-to-enter-the-admin-key-again-after-reloading).

## What an admin can do

**With one person,** from their row in the list:

| Control | What it does |
|---|---|
| **Mute** / **Unmute** | Turns their microphone off or on. They can turn it back on themselves. |
| **Teleport** | Takes you to them. |
| **Bring** | Brings them to you. |
| **Remove** | Disconnects them, with a message saying an admin did. They can rejoin with the same link, unless you [change the room password](#room-entry-password-who-can-join). |

**With everyone:**

| Control | What it does |
|---|---|
| **Gather everyone** | Brings the whole room to you. |
| **Seiza everyone** | Seats the room around you in a circle, kneeling and facing you. |
| **Megaphone** | The whole room hears you at nearly full volume, wherever they are. Turn your mic on, then press **Megaphone** beside Mute (in a headset: the wrist menu's Play page). Editors can use it too. |
| **Room entry password** | Asks for a password at the door. See [below](#room-entry-password-who-can-join). |
| **Filter chat** | Stars out rude words in chat. On by default. |
| **Filter names** | Someone who joins with a rude name comes in as a guest. On by default in SeiOU, Seinag, ISCOLab, and Tulay. People already in the room keep their name until they rejoin. |

The password and the filters are behind the **Admin** button; the rest is in
the list of people. An admin can also edit the world, with the pencil icon.

### How the language filters work

The room server applies them, so nobody's browser can skip them. The words
are in `src/moderation/profanity.ts`: English, Tagalog, Cebuano, and a few
Japanese. They match whole words, so "class" and "assume" pass, and common
disguises like sh1t or f.u.c.k don't.

To set a world's defaults, use the `SEIZA_CHAT_FILTER` (`"off"` to start
with chat unfiltered) and `SEIZA_NAME_FILTER` (`"on"`) vars in its
`wrangler.jsonc`.

## What Seiza doesn't provide

- **A mute that can't be undone.** Voices travel directly between browsers,
  so the server asks the person's browser to mute, and never handles the
  audio itself.
- **A ban list.** Only a changed room password keeps someone out.
- **Accounts, or ranks of admin.** Anyone with the key has every control,
  over other admins too.

## The three secrets

Each secret opens a different thing, so a leak of one isn't a leak of all.

| Secret | Opens | Changed by |
|---|---|---|
| `SEIZA_ADMIN_KEY` | Editing the world **and** moderating people | Whoever deploys it, as a Worker secret |
| `SEIZA_EDITOR_PASSWORD` | Editing the world only | Whoever deploys it, as a Worker secret |
| Room entry password | Joining the room | Any signed-in admin, in the app |

> **Note:** Voice and video across networks (TURN) need two more Worker
> secrets, and both are required: `CLOUDFLARE_TURN_KEY_ID` and
> `CLOUDFLARE_TURN_KEY_API_TOKEN`. See
> [Voice and video across networks](DOCS.md#voice-and-video-across-networks).

### Do I need both `SEIZA_EDITOR_PASSWORD` and `SEIZA_ADMIN_KEY`?

No. Set only `SEIZA_ADMIN_KEY`: it does everything the editor password does,
and more. Once it's set, the app asks for it alone, and there's nowhere to
enter the editor password.

Set only the editor password if you want people to edit the world without
being able to mute or remove anyone.

## Set a Worker secret

You can set any of the Worker secrets in two ways.

**From the command line:**

```bash
npx wrangler secret put SEIZA_ADMIN_KEY
```

**From the Cloudflare dashboard:**

1. Go to **Workers & Pages** and select your Worker.
2. Go to **Settings > Variables and Secrets** and select **Add**.
3. Choose the **Secret** type, enter the secret's name and value, and save.

## Room entry password: who can join

1. Sign in as an admin.
2. Select the **Admin** button at the top right.
3. Enter a password under **Room entry password** and select **Require
   password**.

Anyone joining after that has to enter it. People already in the room stay.
To open the room again, select **Remove password**.

You can change it as often as you like, for every class or event, with no
redeploy. It's kept in the room's own storage (`worker/room.ts`), apart from
the Worker secrets, because it only lets someone in: a leaked one is no worse
than a forwarded link.

## Why it works this way

### Why do I have to enter the admin key again after reloading?

The key is never saved in the browser, for two reasons:

- **Shared devices.** On a classroom computer or a borrowed laptop, the next
  person would be an admin without being asked.
- **Script injection.** Seiza shows text and loads links that visitors
  provide. If a bug ever let a script in, there would be no key to steal.

### Why can't I change the admin key from inside the app?

A form to change the key would have to be protected by the key, which is no
help when it's lost or leaked. It would also put the key on screen more often.
Run `npx wrangler secret put SEIZA_ADMIN_KEY` again instead: the new key works
at once, with no redeploy.
