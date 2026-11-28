import Phaser from 'phaser';
import { ICE_CSS, NAVY, W, YELLOW_CSS } from '../config';
import { FIRST_WORDS, HERO_COLORS, SECOND_WORDS } from '../names';
import { fetchTopScores, submitScore, type ScoreEntry } from '../leaderboard';
import { sfx } from '../audio';
import { getHeroColor, setHeroColor } from '../prefs';
import { makeButton, makeMuteButton, makeScoreList, panel, Scenery, setupCamera, txt, type Button } from '../ui';

interface Result {
  score: number;
  splats: number;
  wave: number;
}

/** After the game: pick a hero name from word buttons, save, see the Top 10. */
export class GameOverScene extends Phaser.Scene {
  private scenery!: Scenery;
  private result: Result = { score: 0, splats: 0, wave: 1 };
  private first = FIRST_WORDS[0];
  private second = SECOND_WORDS[0];
  private color = HERO_COLORS[0];
  private saved = false;
  private listLayer?: Phaser.GameObjects.Container;
  private listStatus!: Phaser.GameObjects.Text;

  constructor() {
    super('GameOver');
  }

  init(data: Result): void {
    this.result = { score: data.score ?? 0, splats: data.splats ?? 0, wave: data.wave ?? 1 };
    this.saved = false;
    this.listLayer = undefined;
    this.color = getHeroColor();
  }

  create(): void {
    setupCamera(this);
    this.scenery = new Scenery(this);
    this.add.rectangle(0, 0, W, 450, NAVY, 0.55).setOrigin(0).setDepth(45);

    const title = txt(this, W / 2, 34, 'GREAT JOB!', 40, YELLOW_CSS, { stroke: 8, shadow: true }).setDepth(50);
    title.setScale(0.4);
    this.tweens.add({ targets: title, scale: 1, duration: 450, ease: 'Back.easeOut' });
    const goos = this.result.splats === 1 ? 'goo' : 'goos';
    txt(this, W / 2, 72, `You splatted ${this.result.splats} ${goos}!   Score: ${this.result.score}`, 20, '#ffffff', {
      stroke: 4,
    }).setDepth(50);

    this.buildNamePicker();
    this.buildScoreboard();

    makeButton(this, W / 2 - 110, 414, 190, 46, '▶  Play again', () => this.scene.start('Game'), { fontSize: 22 }).setDepth(60);
    makeButton(this, W / 2 + 110, 414, 150, 46, 'Home', () => this.scene.start('Title'), {
      fill: 0x7ee0ff,
      shade: 0x3aa8cc,
      fontSize: 22,
    }).setDepth(60);
    makeMuteButton(this, W - 26, 26).setDepth(60);
  }

  // ---------- left panel: build a name ----------

  private buildNamePicker(): void {
    const x0 = 28;
    const y0 = 98;
    const pw = 360;
    panel(this, x0, y0, pw, 282).setDepth(50);
    txt(this, x0 + pw / 2, y0 + 22, 'Pick your hero name', 19, '#ffffff', { stroke: 0 }).setDepth(51);

    const preview = txt(this, x0 + pw / 2, y0 + 54, '', 24, YELLOW_CSS, { stroke: 5 }).setDepth(51);
    const updatePreview = () => preview.setText(`${this.first} ${this.second}`);

    const chipRow = (words: string[], y: number, get: () => string, set: (w: string) => void) => {
      const chips: { word: string; draw: () => void }[] = [];
      const cw = 80;
      const gap = 6;
      const startX = x0 + (pw - (words.length * cw + (words.length - 1) * gap)) / 2;
      words.forEach((word, i) => {
        const cx = startX + i * (cw + gap) + cw / 2;
        const g = this.add.graphics().setDepth(51);
        const t = txt(this, cx, y, word, 15, '#ffffff', { stroke: 0 }).setDepth(52);
        const draw = () => {
          const on = get() === word;
          g.clear();
          g.fillStyle(on ? 0xffb000 : 0x4a5c9c, 1).fillRoundedRect(cx - cw / 2, y - 17, cw, 34, 10);
          g.lineStyle(2, on ? 0xffffff : NAVY, 1).strokeRoundedRect(cx - cw / 2, y - 17, cw, 34, 10);
          t.setColor(on ? '#1d2b53' : '#ffffff');
        };
        const zone = this.add.zone(cx, y, cw, 34).setInteractive({ useHandCursor: true }).setDepth(53);
        zone.on('pointerdown', () => {
          if (this.saved) return;
          set(word);
          sfx.click();
          chips.forEach((c) => c.draw());
          updatePreview();
          this.tweens.add({ targets: t, scale: 1.2, duration: 80, yoyo: true });
        });
        chips.push({ word, draw });
        draw();
      });
    };

    chipRow(FIRST_WORDS, y0 + 96, () => this.first, (w) => (this.first = w));
    chipRow(SECOND_WORDS, y0 + 138, () => this.second, (w) => (this.second = w));
    updatePreview();

    // colour swatches
    txt(this, x0 + pw / 2, y0 + 176, 'Hero colour', 15, ICE_CSS, { stroke: 0 }).setDepth(51);
    const swatches: (() => void)[] = [];
    HERO_COLORS.forEach((col, i) => {
      const sx = x0 + pw / 2 + (i - 2) * 46;
      const sy = y0 + 206;
      const g = this.add.graphics().setDepth(51);
      const draw = () => {
        const on = this.color === col;
        g.clear();
        g.fillStyle(Phaser.Display.Color.HexStringToColor(col).color, 1).fillRoundedRect(sx - 16, sy - 16, 32, 32, 8);
        g.lineStyle(on ? 4 : 2, on ? 0xffffff : NAVY, 1).strokeRoundedRect(sx - 16, sy - 16, 32, 32, 8);
      };
      const zone = this.add.zone(sx, sy, 38, 38).setInteractive({ useHandCursor: true }).setDepth(53);
      zone.on('pointerdown', () => {
        if (this.saved) return;
        this.color = col;
        setHeroColor(col); // the hero wears this colour next game too
        sfx.click();
        swatches.forEach((redraw) => redraw());
      });
      swatches.push(draw);
      draw();
    });

    const canSave = this.result.score > 0;
    const save: Button = makeButton(
      this,
      x0 + pw / 2,
      y0 + 254,
      200,
      40,
      canSave ? 'SAVE SCORE' : 'Splat a goo first!',
      () => this.save(save),
      { fontSize: canSave ? 22 : 17 },
    );
    save.setDepth(54);
    if (!canSave) save.setEnabled(false);
  }

  private save(button: Button): void {
    if (this.saved) return;
    this.saved = true;
    button.setEnabled(false);
    button.setLabel('Saving…');
    submitScore({ first: this.first, second: this.second, color: this.color, score: this.result.score })
      .then((id) => {
        if (!this.scene.isActive()) return;
        button.setLabel('Saved! ✓');
        sfx.saved();
        this.loadScores(id);
      })
      .catch(() => {
        if (!this.scene.isActive()) return;
        this.saved = false;
        button.setEnabled(true);
        button.setLabel('Try again');
      });
  }

  // ---------- right panel: top 10 ----------

  private buildScoreboard(): void {
    panel(this, 412, 98, 360, 282, 0xffe14d, 0x1d2b53).setDepth(50);
    txt(this, 592, 120, 'TOP SCORES', 22, YELLOW_CSS, { stroke: 0 }).setDepth(51);
    this.listStatus = txt(this, 592, 240, 'Loading…', 18, '#ffffff', { stroke: 0 }).setDepth(51);
    this.loadScores();
  }

  private loadScores(highlightId?: string): void {
    fetchTopScores(10)
      .then((scores: ScoreEntry[]) => {
        if (!this.scene.isActive()) return;
        this.listStatus.setVisible(false);
        this.listLayer?.destroy();
        this.listLayer = makeScoreList(this, 424, 138, 336, scores, highlightId).setDepth(51);
        if (highlightId && !scores.some((s) => s.id === highlightId)) {
          this.listStatus.setText('Saved! Beat the Top 10\nto get on the board.').setY(360).setVisible(true);
        }
      })
      .catch(() => {
        if (this.scene.isActive()) this.listStatus.setText('Scores are taking a nap.\nTry again soon!');
      });
  }

  update(_time: number, delta: number): void {
    this.scenery.update(delta / 1000);
  }
}
