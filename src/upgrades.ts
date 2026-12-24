// The treasure you can pick after every wave. Three are offered, you take one.
// Each can be picked again to make it stronger, up to `max` levels.
//
// Adding a new one: add a line here, then use `this.lv.yourId` in game.ts.

export type UpgradeId = 'fast' | 'extra' | 'splash' | 'frost' | 'snowman' | 'pup' | 'ice' | 'crate' | 'heart' | 'charge';

export interface Upgrade {
  id: UpgradeId;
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
