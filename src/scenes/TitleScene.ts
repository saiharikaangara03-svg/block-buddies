import Phaser from 'phaser';
import { GROUND_Y, HERO_X, ICE_CSS, W, YELLOW_CSS } from '../config';
import { gooKey, heroKey } from '../art';
import { getHeroColor } from '../prefs';
import { makeButton, makeFort, makeMuteButton, Scenery, setupCamera, txt } from '../ui';

/** Title screen: the logo, a bouncing PLAY button, and Top Scores. */
export class TitleScene extends Phaser.Scene {
  private scenery!: Scenery;

  constructor() {
    super('Title');
  }

  create(): void {
    setupCamera(this);
    this.scenery = new Scenery(this);
    makeFort(this);

    const hero = this.add.image(HERO_X, GROUND_Y, heroKey(getHeroColor())).setOrigin(0.5, 1).setDepth(12);
    this.tweens.add({ targets: hero, scaleY: 0.96, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // a few goos bouncing around on the right, just for fun
    const goos: [string, number][] = [[gooKey('purple'), 610], [gooKey('pink'), 690], [gooKey('lime', true), 745]];
    goos.forEach(([key, x], i) => {
      const g = this.add.image(x, GROUND_Y, key).setOrigin(0.5, 1).setDepth(10);
      this.tweens.add({ targets: g, y: GROUND_Y - 16, duration: 380 + i * 60, yoyo: true, repeat: -1, ease: 'Quad.easeOut', delay: i * 140 });
    });
    const flyer = this.add.image(650, 200, gooKey('teal')).setDepth(10);
    this.tweens.add({ targets: flyer, y: 180, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // logo
    const logo = txt(this, W / 2, 78, 'BLOCK BUDDIES', 58, YELLOW_CSS, { stroke: 10, shadow: true });
    const sub = txt(this, W / 2, 128, 'vs. the GOO', 34, '#e2b8ff', { stroke: 7, shadow: true });
    logo.setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: logo, scale: 1, alpha: 1, duration: 600, ease: 'Back.easeOut' });
    this.tweens.add({ targets: sub, angle: { from: -3, to: 3 }, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    txt(this, W / 2, 172, 'Tap to throw snowballs. Protect the fort!', 18, ICE_CSS, { stroke: 4 });

    // two ways to play: Easy for little kids, Hard for grown-ups
    const easy = makeButton(this, W / 2 - 118, 238, 210, 62, '▶  EASY', () => this.scene.start('Game', { mode: 'easy' }), {
      fontSize: 28,
    });
    this.tweens.add({ targets: easy, scale: 1.06, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    makeButton(this, W / 2 + 118, 238, 210, 62, '▶  HARD', () => this.scene.start('Game', { mode: 'hard' }), {
      fill: 0xff6b6b,
      shade: 0xc23a3a,
      fontSize: 28,
    });

    makeButton(this, W / 2, 314, 210, 46, 'Top Scores', () => this.scene.start('Scores'), {
      fill: 0x7ee0ff,
      shade: 0x3aa8cc,
      fontSize: 22,
    });

    makeMuteButton(this, W - 26, 26).setDepth(60);
  }

  update(_time: number, delta: number): void {
    this.scenery.update(delta / 1000);
  }
}
