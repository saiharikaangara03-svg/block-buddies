// One place for the numbers that shape the game.
// Change a value here and it changes everywhere — like a constants class in Java.
//
// The 3D world uses "units" (1 unit = one ground block):
//   x = left / right,  y = up / down,  z = near / far.
// The fort stands at z = 0 and goos walk toward it from far away (z = -31).

export type Mode = 'easy' | 'hard';
/** The two games: Goo Run (move or get bonked!) and Fort Defence. */
export type GameId = 'run' | 'fort';

/** The three paths goos can take: left, middle, right. */
export const LANES = [-5, 0, 5];
export const SPAWN_Z = -31;
/** A goo that gets this close bonks the fort. */
export const FORT_Z = -1.4;
/** How high the top of the fort wall is (the hero stands here). */
export const WALL_TOP = 2.5;

export const START_HEARTS = 3;
export const MAX_HEARTS = 5;

/** Snowballs. */
export const THROW = {
  SPEED: 30, // units per second
  COOLDOWN: 0.3, // seconds between throws (Fast Hands makes this smaller)
  RADIUS: 0.3,
};

/** Power-up gems that goos sometimes drop. */
export const POWER = {
  LIFETIME: 9,
  DURATION: { triple: 8, giant: 7, freeze: 4 },
};

/** Hits this close together (seconds) keep the combo going. */
export const COMBO_WINDOW = 1.5;

/** Goos that behave differently. `mini` and `king` are never picked at random. */
export type GooKind = 'walker' | 'flyer' | 'big' | 'splitter' | 'bomb' | 'helmet' | 'digger' | 'golden' | 'mini' | 'king';

/**
 * How each mode plays. Same game, different numbers — like two config
 * profiles (dev vs prod) for the same app.
 */
export interface Tuning {
  goosBase: number; // goos in wave 1 = goosBase + goosPerWave
  goosPerWave: number;
  goosMax: number;
  gapStart: number; // seconds between goos in wave 1 ...
  gapStep: number; // ... shrinks by this much each wave ...
  gapMin: number; // ... but never below this
  speedBase: number; // walking speed, units per second
  speedPerWave: number;
  speedMax: number;
  toughFrom: number; // from this wave on, some goos wear a bucket (one extra hit) ...
  toughStep: number; // ... and this much more of them every wave
  /** First wave where each kind can appear. */
  from: Partial<Record<GooKind, number>>;
  /** Chance that goos arrive in a formation instead of one by one. */
  formation: number;
  tapSlop: number; // how near a goo (in pixels) a tap still counts as "on it"
  homing: boolean; // snowballs curve toward the goo you tapped
  dropChance: number; // chance a splatted goo drops a power-up gem
  avalancheAt: number; // splats needed to fill the Avalanche button
  bossHp: number;
  bossHpStep: number;
  bossSpeed: number;
  lobGap: number; // seconds between the King's goo-balls
  lobHurts: boolean; // Hard: a goo-ball costs a heart. Easy: just a messy screen
}

export const DIFFICULTY: Record<Mode, Tuning> = {
  easy: {
    goosBase: 5, goosPerWave: 2.4, goosMax: 80,
    gapStart: 1.9, gapStep: 0.13, gapMin: 0.3,
    speedBase: 2.1, speedPerWave: 0.27, speedMax: 11,
    toughFrom: 7, toughStep: 0.08,
    from: { flyer: 2, helmet: 3, bomb: 4, splitter: 6, big: 7, digger: 8 },
    formation: 0.18,
    tapSlop: 38, homing: true,
    dropChance: 0.13, avalancheAt: 18,
    bossHp: 18, bossHpStep: 24, bossSpeed: 1.05, lobGap: 4, lobHurts: false,
  },
  hard: {
    goosBase: 8, goosPerWave: 3.4, goosMax: 110,
    gapStart: 1.35, gapStep: 0.11, gapMin: 0.2,
    speedBase: 2.9, speedPerWave: 0.36, speedMax: 13,
    toughFrom: 4, toughStep: 0.09,
    from: { flyer: 1, helmet: 2, bomb: 2, splitter: 3, big: 4, digger: 6 },
    formation: 0.32,
    tapSlop: 18, homing: false,
    dropChance: 0.09, avalancheAt: 26,
    bossHp: 24, bossHpStep: 36, bossSpeed: 1.2, lobGap: 3.4, lobHurts: true,
  },
};

/** By now a player owns most treasures, so from this wave on goos also keep
 *  getting faster and tougher. This is what finally ends a very long game. */
export const LATE_WAVE = 14;

/** What a "NEW GOO!" card says the first time each kind shows up. */
export const GOO_INFO: Partial<Record<GooKind, { name: string; tip: string }>> = {
  flyer: { name: 'Flappy Goo', tip: 'He flies over walls!' },
  helmet: { name: 'Bucket Goo', tip: 'Knock his bucket off first!' },
  bomb: { name: 'Boom Goo', tip: 'Pop him near his friends!' },
  splitter: { name: 'Splitter Goo', tip: 'He breaks into two!' },
  big: { name: 'Big Goo', tip: 'He needs three hits!' },
  digger: { name: 'Digger Goo', tip: 'Wait for him to pop up!' },
};

// ---------- Goo Run ----------

/** Where the three running lanes are (x). */
export const RUN_LANES = [-2.4, 0, 2.4];

export const HERO_MOVES = {
  JUMP: 12.4, // take-off speed
  GRAVITY: 38,
  SIDE: 25, // how fast he slides over to the next lane
  DUCK: 0.6, // seconds
};

/** A King waits at the end of every third level, then a new world starts. */
export const LEVELS_PER_WORLD = 3;

/** Magic: coins and goos fill it up, the big button lets it out. */
export const MAGIC = { COST: 30, COIN: 1, GOO: 3, SECONDS: 6.5, JUMP: 16.2 };

export interface RunTuning {
  hearts: number;
  speed: number; // units per second in level 1
  speedPerLevel: number;
  speedMax: number;
  gap: number; // seconds between obstacles in level 1 ...
  gapStep: number; // ... shrinks by this much each level ...
  gapMin: number; // ... but never below this
  length: number; // seconds of running in a level
  kingHp: number;
  kingGap: number; // seconds between the King's attacks
  safe: number; // seconds you can't be hurt after a bonk
}

export const RUN: Record<Mode, RunTuning> = {
  easy: { hearts: 4, speed: 15, speedPerLevel: 0.9, speedMax: 32, gap: 1.5, gapStep: 0.06, gapMin: 0.66, length: 17, kingHp: 22, kingGap: 1.9, safe: 1.7 },
  hard: { hearts: 3, speed: 20, speedPerLevel: 1.2, speedMax: 40, gap: 1.0, gapStep: 0.04, gapMin: 0.52, length: 20, kingHp: 36, kingGap: 1.35, safe: 1.2 },
};
