// The worlds the game travels through. A new world starts after each boss
// (wave 6, 11, 16, ...). After the last world it loops back to the first.
//
// Each world is a "recipe": colours, weather, trees and which tricks its King
// knows. scenery.ts reads the recipe and builds the 3D place from it.
// Want a fifth world? Copy one block, change the values, done.

export type Weather = 'snow' | 'blizzard' | 'dust' | 'embers';
export type Decor = 'trees' | 'pines' | 'cacti' | 'crystals' | 'jungle';

export interface World {
  name: string;
  sky: [string, string, string]; // top, middle, horizon
  fog: number;
  sun: number;
  sunPower: number;
  ambient: [number, number]; // light from the sky, light bounced off the ground
  ambientPower: number;
  ground: [number, number];
  path: [number, number];
  dirt: number;
  far: [number, number]; // mountains, and their tops
  decor: Decor;
  weather: Weather;
  clouds: boolean;
  banner: string;
  king: {
    name: string;
    hint: string;
    body: [number, number, number]; // main, light, dark
    lob: boolean; // throws goo-balls (tap them!)
    shield: boolean; // ice shards circle him; break them first
    dig: boolean; // ducks underground and pops up on another path
  };
}

export const WORLDS: World[] = [
  {
    name: 'Grassy Hills',
    sky: ['#3f9bf0', '#8fd0ff', '#e6f7ff'],
    fog: 0xd3edff, sun: 0xfff1d0, sunPower: 2.6, ambient: [0xcfe8ff, 0x7fae5a], ambientPower: 1.5,
    ground: [0x6fcb4f, 0x64bd46], path: [0xe0b878, 0xd6ab69], dirt: 0x8a5d38,
    far: [0x8dbfe0, 0xffffff],
    decor: 'trees', weather: 'snow', clouds: true, banner: '#fff07a',
    king: { name: 'KING GOO', hint: 'Tap his goo-balls before they land!', body: [0xe84a6f, 0xff8fa8, 0xb02c50], lob: true, shield: false, dig: false },
  },
  {
    name: 'Snowy Peaks',
    sky: ['#4f7fc4', '#a9c9ee', '#f4f9ff'],
    fog: 0xe3eefb, sun: 0xffffff, sunPower: 2.1, ambient: [0xe0ecff, 0xa9c4e6], ambientPower: 1.6,
    ground: [0xf4f9ff, 0xe6f0fc], path: [0xa8cdf0, 0x98c0e8], dirt: 0x86a9d0,
    far: [0xaac4e2, 0xffffff],
    decor: 'pines', weather: 'blizzard', clouds: true, banner: '#ffffff',
    king: { name: 'FROST KING', hint: 'Break his ice shield first!', body: [0x3aa7e8, 0xa6e4ff, 0x2272b8], lob: false, shield: true, dig: false },
  },
  {
    name: 'Desert Dunes',
    sky: ['#ff8a3c', '#ffc46b', '#fff0c4'],
    fog: 0xffe2a8, sun: 0xffe0a0, sunPower: 2.7, ambient: [0xffe6bd, 0xc98f45], ambientPower: 1.4,
    ground: [0xf3cd74, 0xe9c066], path: [0xd39a52, 0xc98e47], dirt: 0xb57c38,
    far: [0xd9774a, 0xf0a070],
    decor: 'cacti', weather: 'dust', clouds: false, banner: '#ffe14d',
    king: { name: 'SAND KING', hint: 'He digs! Watch where he pops up!', body: [0xf08a24, 0xffc46b, 0xb55f10], lob: true, shield: false, dig: true },
  },
  {
    name: 'Lava Cave',
    sky: ['#12081f', '#3a1734', '#8a2f22'],
    fog: 0x4a1c2c, sun: 0xffb58a, sunPower: 1.9, ambient: [0xa58ad6, 0xff6a2a], ambientPower: 1.5,
    ground: [0x5d5470, 0x524a64], path: [0x8a6a72, 0x7d5e67], dirt: 0x342c42,
    far: [0x33253f, 0xff6a2a],
    decor: 'crystals', weather: 'embers', clouds: false, banner: '#ffb05c',
    king: { name: 'LAVA KING', hint: 'He knows ALL the tricks!', body: [0xc22f1f, 0xffa030, 0x7a160f], lob: true, shield: true, dig: true },
  },
  {
    name: 'Goo Temple',
    sky: ['#2f8f8a', '#8fd6a8', '#fff0b8'],
    fog: 0xcfe3a6, sun: 0xffe2a0, sunPower: 2.9, ambient: [0xd6f0c8, 0x6a7a3a], ambientPower: 1.35,
    ground: [0x4c9a3c, 0x418a35], path: [0xb8a883, 0xa69670], dirt: 0x6e5f45,
    far: [0xa39570, 0xe8c04a],
    decor: 'jungle', weather: 'snow', clouds: true, banner: '#ffe08a',
    king: { name: 'TEMPLE KING', hint: 'He throws and he digs!', body: [0x2fae5a, 0x9df0a0, 0x1c7a3c], lob: true, shield: false, dig: true },
  },
];

/** Goo Run visits them in this order (numbers are places in the list above). */
export const RUN_WORLDS = [4, 0, 1, 2, 3];

/** Waves 1–5 are world 0, 6–10 world 1, and so on, looping. */
export function worldForWave(wave: number): number {
  return Math.floor((wave - 1) / 5) % WORLDS.length;
}
