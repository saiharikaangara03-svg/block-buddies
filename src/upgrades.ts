// The treasure you can pick after every wave. Three are offered, you take one.
// Each can be picked again to make it stronger, up to `max` levels.
//
// Adding a new one: add a line here, then use `this.lv.yourId` in game.ts.

export type UpgradeId = 'fast' | 'extra' | 'splash' | 'frost' | 'snowman' | 'pup' | 'ice' | 'crate' | 'heart' | 'charge';

/** Treasures for Goo Run, offered after each King. */
export type RunUpgradeId = 'jump2' | 'pull' | 'guard' | 'rich' | 'star2' | 'magic' | 'heart';
/** The magic a player picks at the start of Goo Run. */
export type SpellId = 'blocks' | 'gooey' | 'frosty';

export interface Upgrade {
  id: UpgradeId | RunUpgradeId | SpellId;
  name: string;
  /** One short line per level — short words, so a young reader can manage. */
  tips: string[];
  max: number;
  color: string;
}

export const UPGRADES: Upgrade[] = [
  { id: 'fast', name: 'Fast Hands', tips: ['Throw faster!', 'Even faster!', 'Super fast!'], max: 3, color: '#ffb000' },
  { id: 'extra', name: 'Extra Snowball', tips: ['Throw 2 at once!', 'Throw 3 at once!'], max: 2, color: '#3a9bf5' },
  { id: 'splash', name: 'Big Splash', tips: ['Snow hits goos close by!', 'Bigger splash!', 'Huge splash!'], max: 3, color: '#7a6bff' },
  { id: 'frost', name: 'Frosty Snow', tips: ['Hits make goos slow!', 'Slow for longer!'], max: 2, color: '#19b9e0' },
  { id: 'snowman', name: 'Snowman Pal', tips: ['He throws snow for you!', 'Two snowmen!', 'Three snowmen!'], max: 3, color: '#e85d75' },
  { id: 'pup', name: 'Snow Pup', tips: ['She bops goos for you!', 'Faster pup!', 'Super pup!'], max: 3, color: '#8a6bd8' },
  { id: 'ice', name: 'Ice Wall', tips: ['Blocks the paths!', 'Stronger ice!', 'Mega ice!'], max: 3, color: '#3cc4e8' },
  { id: 'crate', name: 'Boom Boxes', tips: ['Hit them. BOOM!', 'More boom boxes!', 'Even more!'], max: 3, color: '#ff5a4d' },
  { id: 'charge', name: 'Snow Power', tips: ['Avalanche fills faster!', 'Even faster!'], max: 2, color: '#52b81a' },
  { id: 'heart', name: 'Big Heart', tips: ['Get a heart back!'], max: 99, color: '#ff3b6b' },
];

export const RUN_UPGRADES: Upgrade[] = [
  { id: 'jump2', name: 'Double Jump', tips: ['Jump again in the air!'], max: 1, color: '#ffb000' },
  { id: 'pull', name: 'Coin Magnet', tips: ['Coins fly to you!', 'Pulls from far away!'], max: 2, color: '#ff5a4d' },
  { id: 'guard', name: 'Snow Pup', tips: ['She saves you 1 time!', 'Saves you 2 times!', 'Saves you 3 times!'], max: 3, color: '#8a6bd8' },
  { id: 'rich', name: 'Gold Rush', tips: ['Coins count double!', 'Coins count triple!'], max: 2, color: '#52b81a' },
  { id: 'magic', name: 'Big Magic', tips: ['Magic lasts longer!', 'Even longer!'], max: 2, color: '#d957d9' },
  { id: 'star2', name: 'Longer Star', tips: ['Stay a giant longer!', 'Even longer!'], max: 2, color: '#3a9bf5' },
  { id: 'heart', name: 'Big Heart', tips: ['Get a heart back!'], max: 99, color: '#ff3b6b' },
];

export const SPELLS: Upgrade[] = [
  { id: 'blocks', name: 'Block Magic', tips: ['Build bridges! Turn walls into coins!'], max: 99, color: '#ffb000' },
  { id: 'gooey', name: 'Goo Magic', tips: ['Turn into a goo! Goos are your friends!'], max: 99, color: '#9b4dff' },
  { id: 'frosty', name: 'Frost Magic', tips: ['Slow down time! Freeze it all!'], max: 99, color: '#19b9e0' },
];
