// The obstacle "recipes" for Goo Run. Each one places a few things on the road
// and must always leave a way through: a free lane, something low enough to
// jump, or something high enough to duck under.
//
// lane: 0 = left, 1 = middle, 2 = right.  dz: how much further along the road.
// `at` turns seconds into road length, so gaps stay fair when the game is fast.

export type ItemKind =
  | 'rock' | 'wall' | 'slider' | 'crate' | 'log' | 'river' | 'beam' | 'boulder' // obstacles
  | 'goo' | 'bomb' | 'flyer' | 'golden' // goos: stomp or splat them
  | 'coin' | 'heart' | 'star' | 'magnet' // good things
  | 'ball' | 'roller' | 'orb' // King fight
  | 'gate'; // the finish line of a level

export interface Put { kind: ItemKind; lane: number; dz: number; y?: number }

export interface Pattern {
  /** Stage where it starts to appear. Stage 0 is level 1, stage 1 is level 2, ... */
  tier: number;
  weight: number;
  make: (at: (seconds: number) => number) => Put[];
}

const lane = () => Math.floor(Math.random() * 3);
const others = (l: number) => [0, 1, 2].filter((x) => x !== l);
const put = (kind: ItemKind, l: number, dz = 0, y?: number): Put => ({ kind, lane: l, dz, y });

/** A line of coins down one lane. */
const line = (l: number, from = -5, n = 5): Put[] => Array.from({ length: n }, (_x, i) => put('coin', l, from + i * 2));
/** Coins in a rainbow shape over something you have to jump. */
const arc = (l: number, at: (s: number) => number): Put[] =>
  [-2, -1, 0, 1, 2].map((i) => put('coin', l, i * at(0.11), 2.75 - i * i * 0.28));

export const PATTERNS: Pattern[] = [
  { tier: 0, weight: 2, make: () => { const l = lane(); return [put('rock', l), ...line(others(l)[0])]; } },
  { tier: 0, weight: 2, make: (at) => { const l = lane(); return [put('rock', l), put('rock', others(l)[0]), put('rock', others(l)[1]), ...arc(l, at)]; } },
  { tier: 0, weight: 2, make: () => { const l = lane(); return [...others(l).map((o) => put('wall', o)), ...line(l)]; } },
  { tier: 0, weight: 2, make: (at) => [put('log', 1), ...arc(lane(), at)] },
  { tier: 1, weight: 2, make: (at) => [put('river', 1), ...arc(lane(), at)] },
  { tier: 1, weight: 2, make: () => [put('beam', 1), ...line(lane(), -3, 4)] },
  { tier: 1, weight: 3, make: (at) => { const l = lane(); return [put('goo', l), put('goo', l, at(0.55)), put('goo', others(l)[0], at(0.28))]; } },
  // goo rush! a line of them: bounce from one to the next
  { tier: 0, weight: 3, make: (at) => { const l = lane(); return [0, 1, 2].map((i) => put('goo', l, at(i * 0.5))); } },
  { tier: 1, weight: 3, make: (at) => { const l = lane(); return [0, 1, 2, 3, 4].map((i) => put('goo', (l + (i >> 1)) % 3, at(i * 0.42))); } },
  // shoulder to shoulder: jump them, stomp one, or throw snow
  { tier: 2, weight: 2.5, make: (at) => [0, 1, 2].flatMap((l) => [put('goo', l), put(l === 1 ? 'bomb' : 'goo', l, at(0.9))]) },
  { tier: 4, weight: 2, make: (at) => { const l = lane(); return [put('flyer', l), put('goo', others(l)[0]), put('goo', others(l)[1]), put('goo', l, at(0.7)), put('goo', others(l)[0], at(1.2))]; } },
  // a wall of three: the middle box can be jumped, or popped with a snowball
  { tier: 2, weight: 1.5, make: () => { const l = lane(); return [...others(l).map((o) => put('wall', o)), put('crate', l)]; } },
  { tier: 2, weight: 1.5, make: () => { const l = lane(); return [put('bomb', l), ...others(l).map((o) => put('goo', o))]; } },
  { tier: 2, weight: 1.5, make: () => { const l = lane(); return [put('flyer', l), put('wall', others(l)[0]), ...line(l, -3, 4)]; } },
  // zig-zag
  { tier: 2, weight: 2, make: (at) => {
    const a = lane();
    const b = a === 1 ? (Math.random() < 0.5 ? 0 : 2) : 1;
    return [...others(a).map((o) => put('wall', o)), ...others(b).map((o) => put('wall', o, at(0.85))), ...line(a, -4, 3), ...line(b, at(0.85) - 2, 3)];
  } },
  { tier: 2, weight: 1.5, make: () => { const l = lane(); return [put('boulder', l, 13), ...line(others(l)[0], 0, 6)]; } },
  { tier: 3, weight: 1.5, make: (at) => [put('log', 1), put('beam', 1, at(1.05)), ...arc(1, at)] },
  { tier: 3, weight: 1.5, make: () => [put('slider', 1), ...line(lane(), 3, 4)] },
  { tier: 4, weight: 1.5, make: (at) => [put('river', 1), put('log', 1, at(1.05)), ...arc(1, at)] },
  { tier: 4, weight: 1.5, make: () => { const l = lane(); return others(l).map((o) => put('boulder', o, 13)); } },
  { tier: 5, weight: 1.5, make: (at) => { const l = lane(); return [put('beam', 1), ...others(l).map((o) => put('wall', o, at(0.95))), put('goo', l, at(0.95))]; } },
  { tier: 6, weight: 1.5, make: (at) => {
    const a = lane();
    return [put('log', 1), ...others(a).map((o) => put('wall', o, at(1))), put('beam', 1, at(1.9))];
  } },
];
