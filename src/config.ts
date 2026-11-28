// One place for the numbers that shape the game.
// Change a value here and it changes everywhere — like a constants class in Java.

/** The "virtual screen". Everything is positioned in this 800×450 world,
 *  and Phaser scales it to fit any phone, tablet or laptop. */
export const W = 800;
export const H = 450;

/** We render at 2× (1600×900) and zoom the camera in 2×, so things stay
 *  sharp on high-resolution tablet screens while our maths stays in 800×450. */
export const RENDER_SCALE = 2;

/** Where the grass starts (the y position everything stands on). */
export const GROUND_Y = 372;

/** Fort and hero positions. A goo that gets past FORT_RIGHT hurts the fort. */
export const FORT_X = 22;
export const FORT_RIGHT = 132;
export const HERO_X = 172;

/** Top bar height — taps up here don't throw snowballs. */
export const HUD_H = 46;

export const START_HEARTS = 3;

/** Snowball tuning. */
export const BALL_SPEED = 760; // pixels per second
export const THROW_COOLDOWN = 0.18; // seconds between throws

/** Power-up and boss tuning. Make the game easier or harder from here. */
export const POWER = {
  DROP_CHANCE: 0.14, // chance a splatted goo drops a power-up (0.14 = 14%)
  MAX_ON_SCREEN: 2,
  LIFETIME: 7, // seconds a power-up floats before vanishing
  TAP_RADIUS: 34, // how close a tap must be to grab one (big = easier for small fingers)
  DURATION: { triple: 8, giant: 7, freeze: 4 }, // seconds each one lasts
  TRIPLE_SPREAD: 0.17, // angle between the three snowballs (radians)
  BOSS_HP: 12, // hits to beat the first King Goo
  BOSS_HP_STEP: 6, // extra hits for each later King Goo
  BOSS_SPLIT_EVERY: 4, // a little goo splits off every N hits
};

/** A hit within this many ms of the last one keeps the combo going. */
export const COMBO_WINDOW_MS = 1300;

/** Colours used across the UI. */
export const NAVY = 0x1d2b53;
export const NAVY_CSS = '#1d2b53';
export const YELLOW_CSS = '#ffe14d';
export const ICE_CSS = '#b9f2ff';

/** Rounded, kid-friendly font, with safe fallbacks if it can't load. */
export const FONT = 'Fredoka, "Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif';
