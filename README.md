# Block Buddies vs. the Goo

A tap-to-throw browser game: protect the block fort by splatting goo monsters with snowballs.
Works on tablets, phones and laptops. Scores go to a shared, kid-safe Top 10.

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

The link is printed at the end: `https://block-buddies-1be86.web.app`.

## How the code is organised

| File | What it does |
| --- | --- |
| `src/main.ts` | Starts the game: waits for the font, sets up Phaser and the screens. |
| `src/config.ts` | All the tuning numbers (sizes, speeds, positions) in one place. |
| `src/art.ts` | Every picture, drawn from little text "pixel maps". Edit the letters to redesign a sprite. |
| `src/audio.ts` | Sound effects and music, made with the browser's synthesizer (no sound files). |
| `src/ui.ts` | Shared pieces: buttons, text, scenery, fort, score list, mute button. |
| `src/names.ts` | The preset name words and hero colours. |
| `src/leaderboard.ts` | Reading and saving scores (plus the `?mock` pretend mode). |
| `src/firebase.ts` | Which Firebase project to talk to. |
| `src/prefs.ts` | Remembers sound on/off and favourite colour on this device. |
| `src/scenes/` | One file per screen: Boot, Title, Game, GameOver, Scores. |
| `firestore.rules` | The leaderboard's security rules (what visitors may read and write). |

## Easy things to change

- **Difficulty:** `startWave()` and `spawnGoo()` in `src/scenes/GameScene.ts` (goos per wave, speed, gap).
- **Name words:** `src/names.ts` **and** `firestore.rules` (both lists must match), then `firebase deploy`.
- **Hero or goo look:** the pixel maps at the top of `src/art.ts`.
