# Block Buddies & the Goo

A 3D blocky browser game: hug the goos, lead them home in a parade, and grow Buddy Town. Or defend the fort!
Works on tablets, phones (sideways or upright) and laptops. Scores go to a shared, kid-safe Top 10.

There are two games, picked on the title screen:

### Goo Run
You're a tiny toy in a giant toy room. Hug the friendly goos and they follow you in a parade.
Bring them home through the house at the end of each level. Highest score wins the crown!

| Move | Tablet | Keyboard |
| --- | --- | --- |
| Change lane | swipe left / right | arrow keys or A / D |
| Jump | swipe up | up arrow, W or Space |
| Duck | swipe down | down arrow or S |
| Throw snow | tap | click, F or Enter |
| Use magic | the big round button | M or E |

On a phone, hold it upright and play with one thumb. Sideways works too.

- **Buddy parade:** hug purple, orange and blue goos. Bump into something and you lose a heart, and up to three buddies run off.
- **Home:** every buddy you bring home is worth 5 points. Bring 8 or more in one level to get a lost heart back.
- **Buddy Town:** saved goos show up on the title screen, with a new house for every 10. It's remembered on each device.
- **Magic comes from your friends:** the last goo you hugged decides it. Orange: *Blocks* (build bridges, turn walls into
  coins). Purple: *Goo* (become a goo; even grumpy ones love you). Blue: *Frost* (slow time, freeze holes).
- **Grumpy red goos** want no hugs: jump on them, throw snow, or go around.
- **Toys in the way:** letter blocks, toy cars, crayons, rulers, paint spills, beach balls and paper planes.
- **Yo-yos and train tracks** take you across the big holes.
- **Gifts:** star (become a giant and smash everything), coin magnet, heart.
- **Levels:** run through the finish gate to reach the next one (+10 points × the level).
- **Beat the leaderboard:** the game shows the next player to pass. Pass them all and you're number 1.
- **A King waits after every third level,** then a new world starts. Dodge the red stripes, throw snow, grab the big snowball for a power shot.
- **Pick a treasure after each King:** Double Jump, Snow Pup, Coin Magnet, Gold Rush, Longer Star, Big Heart.

### Fort
Tap a goo to throw at it, or hold your finger down to keep throwing.

- **Three winding paths** and seven goos with their own trick: Flappy (flies over walls), Bucket (knock the
  bucket off), Boom (blows up his friends), Splitter, Big, Digger (hides underground) and the
  rare Golden Goo (+10 and a power-up).
- **Pick a treasure after every wave:** Fast Hands, Extra Snowball, Big Splash, Frosty Snow, Snowman Pal,
  Snow Pup, Ice Wall, Boom Boxes, Snow Power, Big Heart. Pick one again to make it stronger.
- **Avalanche:** splat goos to fill the round button, then roll giant snowballs down every path (or press Space).
- **Five worlds, five Kings** (every 5 waves): King Goo throws goo-balls, the Frost King has an ice shield,
  the Sand King digs, and the Lava King does all three.

### Both games

- **Easy / Hard**, and every game and mode has its own Top 10. In Fort, Easy gently steers snowballs toward the goo you tapped.
- **Type your own name** (up to 10 letters) for the leaderboard; rude words are blocked.

Built with **three.js** (3D engine), **TypeScript**, **Vite** (dev server and build) and
**Firebase** (Firestore for the leaderboard, Hosting for the public link).
All models and sounds are made in code, so there are no asset files to download or license.

## Run it on your computer

```bash
npm install        # first time only: downloads three.js, Firebase, Vite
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
| `src/main.ts` | Entry point: input, pause, and the loop that runs about 60 times a second. |
| `src/config.ts` | The tuning numbers: Easy/Hard table, speeds, when each goo appears. |
| `src/run.ts` | Goo Run's rules: moving, jumping, bumping into things, Kings. |
| `src/patterns.ts` | Goo Run's obstacle recipes. |
| `src/game.ts` | The Fort game's rules: waves, goos, snowballs, helpers, Kings, score. |
| `src/upgrades.ts` | The treasure cards (name, text, how many levels). |
| `src/worlds.ts` | The "recipe" for each world and which tricks its King knows. |
| `src/voxel.ts` | Turns coloured blocks into a 3D shape. |
| `src/models.ts` | Every 3D model: hero, goos, Kings, pup, snowman, fort, trees. |
| `src/stage.ts` | The view: camera, lights, scenery, weather, splats and explosions. |
| `src/hud.ts` | What you see while playing: score, hearts, banners, treasure cards. |
| `src/screens.ts` | Menus: title, pause, game over, top scores. |
| `src/thumbs.ts` | Takes pictures of our 3D models for the cards. |
| `src/dom.ts`, `src/style.css` | Small HTML helpers and the styling. |
| `src/audio.ts` | Sound effects and music, made with the browser's synthesizer. |
| `src/names.ts`, `src/leaderboard.ts`, `src/firebase.ts`, `src/prefs.ts` | Name rules, scores, Firebase settings, saved preferences. |
| `firestore.rules` | The leaderboard's security rules. |

Think of it like Angular: `run.ts` and `game.ts` are services with the logic, `stage.ts` and `hud.ts` are the views.

## Easy things to change

- **Difficulty:** the `RUN` table (Goo Run) and `DIFFICULTY` table (Fort) in `src/config.ts`.
- **A new obstacle recipe:** copy a line in `src/patterns.ts`. Always leave a way through!
- **A new treasure:** add a line in `src/upgrades.ts`, use `this.lv.yourId` in `src/game.ts`, add a picture in `src/thumbs.ts`.
- **A new world:** copy a block in `src/worlds.ts`.
- **A model's look:** `src/models.ts`. `v.box(x, y, z, width, height, depth, colour)` places blocks, like LEGO.
- **Blocked name words:** `BLOCKED` in `src/names.ts` **and** the list in `firestore.rules` (both must match), then `firebase deploy`.
