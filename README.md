# Block Buddies vs. the Goo

A tap-to-throw browser game: protect the block fort by splatting goo monsters with snowballs.
Works on tablets, phones and laptops. Scores go to a shared, kid-safe Top 10.

- **Easy / Hard modes:** Easy is kid-friendly; Hard has bigger, faster waves, goos arriving in
  pairs and a tougher King. Each mode has its own Top 10.
- **Splitter goo:** the orange goo with a crack cracks into two small, fast goos when hit.
- **Power-ups:** splatted goos sometimes drop a glowing block. Tap it (or hit it with a
  snowball) for Triple Snowballs, Giant Snowballs, Freeze, or an extra heart.
- **Boss every 5 waves:** the King Goo — lots of hits, bounces back when he bonks the fort,
  and little goos split off him.
- **Four worlds:** Grassy Hills → Snowy Peaks → Desert Dunes → Lava Cave, changing after each boss.
- **Type your own name** (up to 10 letters) for the leaderboard; rude words are blocked.

Built with **Phaser 4** (game engine), **TypeScript**, **Vite** (dev server and build) and
**Firebase** (Firestore for the leaderboard, Hosting for the public link).

## Run it on your computer

```bash
npm install        # first time only: downloads Phaser, Firebase, Vite
npm run dev        # starts the game at http://localhost:5173
```

- `http://localhost:5173/?mock` uses a pretend leaderboard, so you can test without touching real scores.
- `npm run dev -- --host` prints a Network address you can open on a phone or tablet on the same Wi-Fi.

## Put it online

```bash
npm install -g firebase-tools   # first time only
firebase login                  # first time only
npm run build                   # packs the game into the dist/ folder
firebase deploy                 # uploads the game + the leaderboard rules
```

`firebase deploy` also uploads `firestore.rules`. If saving a score says
**"The leaderboard needs updating!"**, the rules on Firebase are older than the game — run `firebase deploy` again.

The link is printed at the end: `https://block-buddies-1be86.web.app`.

## How the code is organised

| File | What it does |
| --- | --- |
| `src/main.ts` | Starts the game: waits for the font, sets up Phaser and the screens. |
| `src/config.ts` | All the tuning numbers (sizes, speeds, positions, power-ups, boss) in one place. |
| `src/worlds.ts` | The colour "recipes" for each world. Copy one to add a new world. |
| `src/art.ts` | Every picture, drawn from little text "pixel maps". Edit the letters to redesign a sprite. |
| `src/audio.ts` | Sound effects and music, made with the browser's synthesizer (no sound files). |
| `src/ui.ts` | Shared pieces: buttons, text, scenery, fort, score list, mute button, the name box helper. |
| `src/names.ts` | Name rules (10 letters max, blocked words) and hero colours. |
| `src/leaderboard.ts` | Reading and saving scores (plus the `?mock` pretend mode). |
| `src/firebase.ts` | Which Firebase project to talk to. |
| `src/prefs.ts` | Remembers sound on/off, favourite colour and last name on this device. |
| `src/scenes/` | One file per screen: Boot, Title, Game, GameOver, Scores. |
| `firestore.rules` | The leaderboard's security rules (what visitors may read and write). |

## Easy things to change

- **Difficulty:** `startWave()` and `spawnGoo()` in `src/scenes/GameScene.ts` (goos per wave, speed, gap).
- **Easy / Hard:** the `DIFFICULTY` table in `src/config.ts` (goos per wave, speed, gaps, when each goo type appears).
- **Power-ups and boss:** the `POWER` block in `src/config.ts` (drop chance, how long each lasts, boss hits).
- **Blocked name words:** `BLOCKED` in `src/names.ts` **and** the list in `firestore.rules` (both must match), then `firebase deploy`.
- **Worlds:** `src/worlds.ts` (colours, decorations, weather).
- **Hero or goo look:** the pixel maps at the top of `src/art.ts`.
