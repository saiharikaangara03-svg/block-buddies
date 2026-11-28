// All the game's pictures, drawn in code — no image files needed.
//
// Each sprite is a little "pixel map": one string per row, one letter per
// pixel, and a palette saying which colour each letter is ('.' = see-through).
// Want to redesign the hero? Change the letters below and save.

import Phaser from 'phaser';
import { HERO_COLORS } from './names';
import { skyKey, WORLDS } from './worlds';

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

// The splitter: a goo with a zig-zag crack down the middle — hit it and it
// breaks into two little fast goos.
const SPLITTER = [
  '.....GGGG.....',
  '...GGGGKGGG...',
  '..GLLGKGGGGG..',
  '.GLLGGGKGGGGG.',
  '.GLGWWGKGWWGG.',
  'GGGGWKKGGWKGGG',
  'GGGGWKGKGWKGGG',
  'GGGGGGGKGGGGGG',
  'GGGGGGKKGGGGGG',
  'GGGGGGGKGGGGGG',
  '.GGGGGKGGGGGG.',
  '.DGGDGGKDGGDG.',
  '.D..D...D..D..',
];

// King Goo, the boss: a big goo wearing a crown, with grumpy eyebrows.
const KING = [
  '..Y...YY...Y..',
  '..YY.YYYY.YY..',
  '..YRYYYBYYRY..',
  '..YYYYYYYYYY..',
  '.....GGGG.....',
  '...GGGGGGGG...',
  '..GLLGGGGGGG..',
  '.GLLKKGGGKKGG.',
  '.GLGWWGGGWWGG.',
  'GGGGWKGGGWKGGG',
  'GGGGWKGGGWKGGG',
  'GGGGGGGGGGGGGG',
  'GGGGGKKKKGGGGG',
  'GGGGGGGGGGGGGG',
  '.GGGGGGGGGGGG.',
  '.DGGDGGGDGGDG.',
  '.D..D...D..D..',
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
  orange: { G: '#ff9f1a', L: '#ffd08a', D: '#d97a00' },
  king: { G: '#e8364f', L: '#ff9aa8', D: '#a8203a', Y: '#ffd23f', R: '#3a7bd5', B: '#52c41a' },
} as const;

/** The power-up blocks: colour of the block and what's drawn on it. */
export const POWER_COLORS = {
  triple: '#3a7bd5',
  giant: '#ff8c1a',
  freeze: '#38c9e8',
  heart: '#e85d75',
} as const;
export type PowerKind = keyof typeof POWER_COLORS;
export const powerKey = (kind: PowerKind) => `power-${kind}`;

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
  pixelTexture(scene, gooKey('orange'), SPLITTER, { ...FACE, ...GOO_TYPES.orange }, 4);
  pixelTexture(scene, 'goo-mini', GOO, { ...FACE, ...GOO_TYPES.orange }, 2);
  pixelTexture(scene, 'king', KING, { ...FACE, ...GOO_TYPES.king }, 8);
  makePowerTextures(scene);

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

  hiResTexture(scene, 'ember', 8, 8, (ctx) => {
    ctx.fillStyle = 'rgba(255,255,255,1)';
    ctx.fillRect(1, 1, 6, 6);
  });

  // One sky per world: a soft vertical gradient plus a glow, at full 1600×900.
  WORLDS.forEach((w, i) => {
    if (scene.textures.exists(skyKey(i))) return;
    const sky = scene.textures.createCanvas(skyKey(i), 1600, 900);
    if (!sky) return;
    const ctx = sky.getContext();
    const g = ctx.createLinearGradient(0, 0, 0, 900);
    g.addColorStop(0, w.sky[0]);
    g.addColorStop(0.65, w.sky[1]);
    g.addColorStop(1, w.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1600, 900);
    if (w.glow) {
      // the lava cave glows from below; everywhere else the sun is up top
      const [gx, gy, r] = w.weather === 'embers' ? [800, 900, 700] : [1320, 150, 260];
      const sun = ctx.createRadialGradient(gx, gy, 10, gx, gy, r);
      sun.addColorStop(0, w.glow);
      sun.addColorStop(0.25, w.glow.replace(/[\d.]+\)$/, '0.5)'));
      sun.addColorStop(1, w.glow.replace(/[\d.]+\)$/, '0)'));
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, 1600, 900);
    }
    sky.refresh();
  });
}

/** Power-up blocks: a chunky rounded block with a picture on it. */
function makePowerTextures(scene: Phaser.Scene): void {
  const S = 30;
  (Object.keys(POWER_COLORS) as PowerKind[]).forEach((kind) => {
    hiResTexture(scene, powerKey(kind), S, S, (ctx) => {
      // block with a darker bottom edge and a shine on top, like a Minecraft block
      ctx.fillStyle = '#1d2b53';
      roundRect(ctx, 0, 0, S, S, 7);
      ctx.fill();
      ctx.fillStyle = POWER_COLORS[kind];
      roundRect(ctx, 2, 2, S - 4, S - 4, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      roundRect(ctx, 5, 4, S - 10, 7, 3);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineCap = 'round';
      const c = S / 2;
      if (kind === 'triple') {
        [[c - 7, c + 3], [c, c - 4], [c + 7, c + 3]].forEach(([x, y]) => {
          ctx.beginPath();
          ctx.arc(x, y + 2, 3.6, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (kind === 'giant') {
        ctx.beginPath();
        ctx.arc(c, c + 1, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cfe6ff';
        ctx.beginPath();
        ctx.arc(c + 2.5, c + 3.5, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'freeze') {
        ctx.lineWidth = 2.4;
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(c - Math.cos(a) * 9, c + 1 - Math.sin(a) * 9);
          ctx.lineTo(c + Math.cos(a) * 9, c + 1 + Math.sin(a) * 9);
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(c, c + 8);
        ctx.bezierCurveTo(c - 12, c - 1, c - 6, c - 10, c, c - 4);
        ctx.bezierCurveTo(c + 6, c - 10, c + 12, c - 1, c, c + 8);
        ctx.fill();
      }
    });
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
