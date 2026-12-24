// The obstacle "recipes" for Goo Run. Each one places a few things on the road
// and must always leave a way through: a free lane, something low enough to
// jump, or something high enough to duck under.
//
// lane: 0 = left, 1 = middle, 2 = right.  dz: how much further along the road.
// `at` turns seconds into road length, so gaps stay fair when the game is fast.

export type ItemKind =
  | 'rock' | 'wall' | 'slider' | 'crate' | 'log' | 'river' | 'beam' | 'boulder' // obstacles
  | 'goo' | 'golden' // friends: hug them!
  | 'bomb' // a grumpy red goo: jump on him, throw snow, or go around
  | 'flyer' // a paper plane
  | 'coin' | 'heart' | 'star' | 'magnet' // good things
  | 'ball' | 'roller' | 'orb' // King fight
  | 'pit' // a hole in the road; may have planks or ropes
  | 'gate'; // the finish line of a level

export interface Put {
  kind: ItemKind;
  lane: number;
  dz: number;
  y?: number;
  /** Pits only: how long, and which lanes have a plank or a rope. */
  len?: number;
  planks?: number[];
  ropes?: number[];
}

export interface Pattern {
  /** Stage where it starts to appear. Stage 0 is level 1, stage 1 is level 2, ... */
  tier: number;
  weight: number;
  make: (at: (seconds: number) => number) => Put[];
}

const lane = () => Math.floor(Math.random() * 3);
const others = (l: number) => [0, 1, 2].filter((x) => x !== l);
const put = (kind: ItemKind, l: number, dz = 0, y?: number): Put => ({ kind, lane: l, dz, y });

/** Pits come in even lengths, so their models can be shared. */
const even = (n: number) => Math.max(4, Math.min(30, Math.round(n / 2) * 2));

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
  { tier: 1, weight: 3, make: (at) => { const l = lane(); return [put('goo', l), put('bomb', others(l)[0]), put('goo', others(l)[1], at(0.45)), put('bomb', l, at(0.45))]; } },
  // a hole: jump it
  { tier: 0, weight: 2.5, make: (at) => { const len = even(at(0.28)); return [{ kind: 'pit', lane: 1, dz: len / 2, len }, ...arc(lane(), at).map((c) => ({ ...c, dz: c.dz + len / 2 }))]; } },
  // a long hole with a rope: jump, grab it, swing across!
  { tier: 0, weight: 3, make: (at) => {
    const l = lane();
    const len = even(at(0.95));
    const dz = at(0.45) + len / 2;
    const ropes = Math.random() < 0.6 ? [l, others(l)[Math.floor(Math.random() * 2)]] : [l];
    return [{ kind: 'pit', lane: 1, dz, len, ropes }, ...line(l, 0, 3), ...line(l, dz - 4, 5).map((c) => ({ ...c, y: 1.5 }))];
  } },
  // a long hole with plank bridges: get on one!
  { tier: 1, weight: 2, make: (at) => {
    const l = lane();
    const len = even(at(0.8));
    const planks = Math.random() < 0.4 ? [l, others(l)[0]] : [l];
    return [{ kind: 'pit', lane: 1, dz: at(0.4) + len / 2, len, planks }, ...line(l, at(0.4), 6)];
  } },
  // a goo waits on the bridge
  { tier: 3, weight: 1.5, make: (at) => {
    const l = lane();
    const len = even(at(1));
    const dz = at(0.4) + len / 2;
    return [{ kind: 'pit', lane: 1, dz, len, planks: [l] }, put('golden', l, dz + 1)];
  } },
  // rope, then a quick jump
  { tier: 4, weight: 1.5, make: (at) => {
    const l = lane();
    const len = even(at(0.95));
    const dz = at(0.45) + len / 2;
    return [{ kind: 'pit', lane: 1, dz, len, ropes: [l, others(l)[0]] }, put('log', 1, dz + len / 2 + at(1.1)), ...line(l, 0, 3)];
  } },
  // friends waiting for a hug, with a grumpy one in the way
  { tier: 0, weight: 3, make: (at) => { const l = lane(); const o = others(l)[0]; return [put('goo', l), put('bomb', l, at(0.5)), put('goo', o, at(0.5)), put('goo', o, at(0.8))]; } },
  { tier: 1, weight: 3, make: (at) => { const l = lane(); return [0, 1, 2, 3, 4].map((i) => put(i & 1 ? 'bomb' : 'goo', (l + (i >> 1)) % 3, at(i * 0.42))); } },
  // shoulder to shoulder: find the friend, or stomp a grump
  { tier: 2, weight: 2.5, make: (at) => { const a = lane(); const b = lane(); return [0, 1, 2].flatMap((l) => [put(l === a ? 'goo' : 'bomb', l), put(l === b ? 'goo' : 'bomb', l, at(0.9))]); } },
  { tier: 4, weight: 2, make: (at) => { const l = lane(); return [put('flyer', l), put('bomb', others(l)[0]), put('goo', others(l)[1]), put('goo', l, at(0.7)), put('bomb', others(l)[0], at(1.2))]; } },
  // a wall of three: the middle box can be jumped, or popped with a snowball
  { tier: 2, weight: 1.5, make: () => { const l = lane(); return [...others(l).map((o) => put('wall', o)), put('crate', l)]; } },
  { tier: 2, weight: 1.5, make: () => { const l = lane(); return [put('goo', l), ...others(l).map((o) => put('bomb', o))]; } },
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
