import Phaser from 'phaser';
import { type Mode, W, YELLOW_CSS } from '../config';
import { fetchTopScores } from '../leaderboard';
import { makeButton, makeScoreList, panel, Scenery, setupCamera, txt, type Button } from '../ui';

/** "Top Scores" screen reached from the title, with an Easy / Hard tab each. */
export class ScoresScene extends Phaser.Scene {
  private scenery!: Scenery;
  private mode: Mode = 'easy';
  private list?: Phaser.GameObjects.Container;
  private status!: Phaser.GameObjects.Text;
  private tabs!: Record<Mode, Button>;
  private loadId = 0; // ignore answers from an older tab if the player switches quickly

  constructor() {
    super('Scores');
  }

  init(data?: { mode?: Mode }): void {
    this.mode = data?.mode === 'hard' ? 'hard' : 'easy';
    this.list = undefined;
  }

  create(): void {
    setupCamera(this);
    this.scenery = new Scenery(this);

    const px = W / 2 - 200;
    panel(this, px, 30, 400, 335, 0xffe14d, 0x1d2b53).setDepth(50);
    txt(this, W / 2, 56, 'TOP SCORES', 28, YELLOW_CSS, { stroke: 6 }).setDepth(51);
    this.status = txt(this, W / 2, 210, 'Loading…', 20).setDepth(51);

    // two tabs: tap one to see that mode's Top 10
    const tab = (mode: Mode, x: number, label: string) =>
      makeButton(this, x, 92, 120, 32, label, () => this.show(mode), { fontSize: 17 }).setDepth(52);
    this.tabs = { easy: tab('easy', W / 2 - 66, 'EASY'), hard: tab('hard', W / 2 + 66, 'HARD') };

    makeButton(this, W / 2, 404, 180, 48, '◀  Back', () => this.scene.start('Title'), { fontSize: 22 }).setDepth(60);
    this.show(this.mode);
  }

  private show(mode: Mode): void {
    this.mode = mode;
    // the chosen tab is bright, the other one grey
    this.tabs.easy.setHighlight(mode === 'easy');
    this.tabs.hard.setHighlight(mode === 'hard');
    this.list?.destroy();
    this.list = undefined;
    this.status.setText('Loading…').setVisible(true);

    const id = ++this.loadId;
    fetchTopScores(mode, 10)
      .then((scores) => {
        if (!this.scene.isActive() || id !== this.loadId) return;
        this.status.setVisible(false);
        this.list = makeScoreList(this, W / 2 - 180, 116, 360, scores, undefined, 24).setDepth(51);
      })
      .catch(() => {
        if (this.scene.isActive() && id === this.loadId) this.status.setText('Scores are taking a nap.\nTry again soon!');
      });
  }

  update(_time: number, delta: number): void {
    this.scenery.update(delta / 1000);
  }
}
