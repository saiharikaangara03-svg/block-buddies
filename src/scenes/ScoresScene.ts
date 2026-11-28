import Phaser from 'phaser';
import { W, YELLOW_CSS } from '../config';
import { fetchTopScores } from '../leaderboard';
import { makeButton, makeScoreList, panel, Scenery, setupCamera, txt } from '../ui';

/** "Top Scores" screen reached from the title. */
export class ScoresScene extends Phaser.Scene {
  private scenery!: Scenery;

  constructor() {
    super('Scores');
  }

  create(): void {
    setupCamera(this);
    this.scenery = new Scenery(this);

    const px = W / 2 - 200;
    panel(this, px, 30, 400, 335, 0xffe14d, 0x1d2b53).setDepth(50);
    txt(this, W / 2, 58, 'TOP SCORES', 30, YELLOW_CSS, { stroke: 6 }).setDepth(51);
    const status = txt(this, W / 2, 190, 'Loading…', 20).setDepth(51);

    fetchTopScores(10)
      .then((scores) => {
        if (!this.scene.isActive()) return;
        status.destroy();
        makeScoreList(this, px + 20, 82, 360, scores, undefined, 27).setDepth(51);
      })
      .catch(() => {
        if (this.scene.isActive()) status.setText('Scores are taking a nap.\nTry again soon!');
      });

    makeButton(this, W / 2, 404, 180, 48, '◀  Back', () => this.scene.start('Title'), { fontSize: 22 }).setDepth(60);
  }

  update(_time: number, delta: number): void {
    this.scenery.update(delta / 1000);
  }
}
