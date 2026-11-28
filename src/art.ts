// All the game's pictures, drawn in code — no image files needed.
//
// Each sprite is a little "pixel map": one string per row, one letter per
// pixel, and a palette saying which colour each letter is ('.' = see-through).
// Want to redesign the hero? Change the letters below and save.

import Phaser from 'phaser';
import { HERO_COLORS } from './names';

type Palette = Record<string, string>;

// ---------- pixel maps ----------

// The hero: knit hat with a pom-pom, scarf, and a body in the player's colour (B).
const HERO = [
  '....OO....',
  '..HHHHHH..',
  '.HHHHHHHH.',
  '.WWWWWWWW.',
  '.SSSSSSSS.',
  '.SESSSSES.',
  '.SSSSSSSS.',
  '.SRSMMSRS.',
  '..SSSSSS..',
  '.CCCCCCCC.',
  'BBCCBBBBBB',
  'BBCCBBBBBB',
  'BBBBBBBBBB',
  'MBBBBBBBBM',
  '.BBBBBBBB.',
  '.PPP..PPP.',
  '.PPP..PPP.',
  '.PPP..PPP.',
  'KKKK..KKKK',
];

const GOO = [
  '.....GGGG.....',
  '...GGGGGGGG...',
  '..GLLGGGGGGG..',
  '.GLLGGGGGGGGG.',
  '.GLGWWGGGWWGG.',
  'GGGGWKGGGWKGGG',
  'GGGGWKGGGWKGGG',
  'GGGGGGGGGGGGGG',
  'GGGGGGKKGGGGGG',
  'GGGGGGGGGGGGGG',
  '.GGGGGGGGGGGG.',
  '.DGGDGGGDGGDG.',
  '.D..D...D..D..',
];

// A goo with little wings, for the flying kind.
const FLYER = [
  '.......GGGG.......',
  '.....GGGGGGGG.....',
  'AA..GLLGGGGGGG..AA',
  'AAAGLLGGGGGGGGGAAA',
  '.AAGLGWWGGGWWGGAA.',
  '..GGGGWKGGGWKGGG..',
  '..GGGGWKGGGWKGGG..',
  '..GGGGGGGGGGGGGG..',
  '..GGGGGGKKGGGGGG..',
  '...GGGGGGGGGGGG...',
  '....GGGGGGGGGG....',
];

const HEART = [
  '.RR.RR.',
  'RLRRRRR',
  'RRRRRRR',
  '.RRRRR.',
  '..RRR..',
  '...R...',
];

const CLOUD = [
  '.....WWWW.......',
  '...WWWWWWWW.WWW.',
  '..WWWWWWWWWWWWWW',
  '.WWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWW',
  '.SSSSSSSSSSSSSS.',
];

// ---------- palettes ----------

const HERO_BASE: Palette = {
  O: '#ffffff', H: '#1d2b53', W: '#ffffff', S: '#ffd9b0', E: '#1d2b53',
  R: '#ff9a9a', M: '#c0504d', C: '#e8364f', P: '#3d4f7a', K: '#2a2a2a',
};

export const GOO_TYPES = {
  purple: { G: '#b65cff', L: '#dcaaff', D: '#8a3fd1' },
  pink: { G: '#ff6fb5', L: '#ffb3d9', D: '#d94a91' },
  teal: { G: '#38c9b8', L: '#9df0e5', D: '#22998b', A: '#ffffff' },
  lime: { G: '#7ed957', L: '#c4f5ad', D: '#4fa832' },
} as const;

const FACE: Palette = { W: '#ffffff', K: '#1d2b53' };

// ---------- texture makers ----------

/** Turns a pixel map into a texture. `u` = how many screen pixels per map pixel. */
function pixelTexture(scene: Phaser.Scene, key: string, rows: string[], palette: Palette, u: number): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, rows[0].length * u, rows.length * u);
  if (!tex) return;
  const ctx = tex.getContext();
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const colour = palette[ch];
      if (!colour) return;
      ctx.fillStyle = colour;
      ctx.fillRect(x * u, y * u, u, u);
    });
  });
  tex.refresh();
  // Keep pixel edges crisp when the camera zooms in (no blurry smoothing).
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

/** Draws smooth shapes at 2× size; the game shows them at half size so they stay sharp. */
function hiResTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w * 2, h * 2);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.scale(2, 2);
  draw(ctx);
  tex.refresh();
}

export const heroKey = (colour: string) => `hero-${colour}`;
export const gooKey = (type: keyof typeof GOO_TYPES, big = false) => `goo-${type}${big ? '-big' : ''}`;

/** Called once at start-up (BootScene) to create every texture. */
export function makeTextures(scene: Phaser.Scene): void {
  for (const colour of HERO_COLORS) {
    pixelTexture(scene, heroKey(colour), HERO, { ...HERO_BASE, B: colour }, 4);
  }

  pixelTexture(scene, gooKey('purple'), GOO, { ...FACE, ...GOO_TYPES.purple }, 3);
  pixelTexture(scene, gooKey('pink'), GOO, { ...FACE, ...GOO_TYPES.pink }, 3);
  pixelTexture(scene, gooKey('lime', true), GOO, { ...FACE, ...GOO_TYPES.lime }, 5);
  pixelTexture(scene, gooKey('teal'), FLYER, { ...FACE, ...GOO_TYPES.teal }, 3);

  pixelTexture(scene, 'heart', HEART, { R: '#ff3b5c', L: '#ffb3c1' }, 3);
  pixelTexture(scene, 'heart-empty', HEART, { R: '#5b6a8a', L: '#5b6a8a' }, 3);
  pixelTexture(scene, 'cloud', CLOUD, { W: '#ffffff', S: '#d8eeff' }, 6);
  pixelTexture(scene, 'px', ['X'], { X: '#ffffff' }, 4); // a tiny square for particles

  hiResTexture(scene, 'snowball', 16, 16, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(8, 8, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfe6ff';
    ctx.beginPath();
    ctx.arc(9.5, 9.5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(7, 7, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9cc8f2';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(8, 8, 7, 0, Math.PI * 2);
    ctx.stroke();
  });

  hiResTexture(scene, 'flake', 8, 8, (ctx) => {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(4, 4, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  hiResTexture(scene, 'shadow', 48, 10, (ctx) => {
    ctx.fillStyle = 'rgba(20, 40, 20, 0.28)';
    ctx.beginPath();
    ctx.ellipse(24, 5, 23, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Sky: a soft vertical gradient, drawn at full 1600×900 resolution.
  if (!scene.textures.exists('sky')) {
    const sky = scene.textures.createCanvas('sky', 1600, 900);
    if (sky) {
      const ctx = sky.getContext();
      const g = ctx.createLinearGradient(0, 0, 0, 900);
      g.addColorStop(0, '#5fb4f5');
      g.addColorStop(0.65, '#a9dcff');
      g.addColorStop(1, '#e4f5ff');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1600, 900);
      // a soft sun glow
      const sun = ctx.createRadialGradient(1320, 150, 10, 1320, 150, 260);
      sun.addColorStop(0, 'rgba(255,250,210,0.95)');
      sun.addColorStop(0.25, 'rgba(255,245,190,0.55)');
      sun.addColorStop(1, 'rgba(255,245,190,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, 1600, 900);
      sky.refresh();
    }
  }
}
