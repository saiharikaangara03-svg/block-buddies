// The worlds the game travels through. A new world starts after each boss
// (wave 6, 11, 16, ...). After the last world it loops back to the first.
//
// Each world is just a "recipe" of colours — Scenery in ui.ts reads it and
// draws the picture. Think of it like a theme file: same layout, new paint.
// Want a fifth world? Copy one block below, change the colours, done.

export type Weather = 'snow' | 'blizzard' | 'dust' | 'embers';
export type Decor = 'trees' | 'pines' | 'cacti' | 'crystals';

export interface World {
  name: string;
  /** Sky gradient, top → middle → bottom. */
  sky: [string, string, string];
  /** Glow in the sky (sun / moon / lava glow). null = none. */
  glow: string | null;
  /** Far-away mountains and their tops. */
  far: number;
  farCap: number;
  /** Near hills (two shades). */
  hill: number;
  hill2: number;
  decor: Decor;
  /** Ground: top strip (two alternating shades), its light edge, and the dirt below. */
  top: [number, number];
  topEdge: number;
  dirt: number;
  dirtSpeck: [number, number];
  weather: Weather;
  clouds: boolean;
  /** Text colour for the world banner. */
  banner: string;
}

export const WORLDS: World[] = [
  {
    name: 'Grassy Hills',
    sky: ['#5fb4f5', '#a9dcff', '#e4f5ff'],
    glow: 'rgba(255,250,210,0.95)',
    far: 0xb7d9f2,
    farCap: 0xffffff,
    hill: 0x8fd47a,
    hill2: 0x7cc766,
    decor: 'trees',
    top: [0x5fbf4a, 0x55b041],
    topEdge: 0x7fd86a,
    dirt: 0x7a5230,
    dirtSpeck: [0x6a4627, 0x8a6240],
    weather: 'snow',
    clouds: true,
    banner: '#9df0e5',
  },
  {
    name: 'Snowy Peaks',
    sky: ['#7a9cc6', '#c3d6ee', '#f1f6ff'],
    glow: 'rgba(255,255,255,0.7)',
    far: 0xdfe9f5,
    farCap: 0xffffff,
    hill: 0xf4f8ff,
    hill2: 0xe2ecf8,
    decor: 'pines',
    top: [0xffffff, 0xf0f6ff],
    topEdge: 0xffffff,
    dirt: 0x8fb3d9,
    dirtSpeck: [0x7aa0c8, 0xa9c8e8],
    weather: 'blizzard',
    clouds: true,
    banner: '#ffffff',
  },
  {
    name: 'Desert Dunes',
    sky: ['#ff9f43', '#ffd07a', '#fff1c9'],
    glow: 'rgba(255,255,220,0.95)',
    far: 0xd9774a,
    farCap: 0xe8956a,
    hill: 0xf2c46d,
    hill2: 0xe8b456,
    decor: 'cacti',
    top: [0xf5d27e, 0xedc66b],
    topEdge: 0xfde3a0,
    dirt: 0xc98f45,
    dirtSpeck: [0xb57c38, 0xdba45c],
    weather: 'dust',
    clouds: false,
    banner: '#ffe14d',
  },
  {
    name: 'Lava Cave',
    sky: ['#1a0f2e', '#3b1d3f', '#6e2a2a'],
    glow: 'rgba(255,110,40,0.55)',
    far: 0x2b2238,
    farCap: 0x3d3150,
    hill: 0x3a3045,
    hill2: 0x2e2638,
    decor: 'crystals',
    top: [0x4a4458, 0x3f3a4c],
    topEdge: 0xff7a2e,
    dirt: 0x2a2433,
    dirtSpeck: [0xff5a1f, 0xffa040],
    weather: 'embers',
    clouds: false,
    banner: '#ff9a4d',
  },
];

/** Waves 1–5 are world 0, 6–10 world 1, and so on, looping. */
export function worldForWave(wave: number): number {
  return Math.floor((wave - 1) / 5) % WORLDS.length;
}

export const skyKey = (i: number) => `sky-${i}`;
