import Phaser from 'phaser';
import { ICE_CSS, type Mode, NAVY, W, YELLOW_CSS } from '../config';
import { checkName, cleanName, HERO_COLORS, NAME_MAX } from '../names';
import { fetchTopScores, saveErrorKind, submitScore, type ScoreEntry } from '../leaderboard';
import { sfx } from '../audio';
import { getHeroColor, getLastName, setHeroColor, setLastName } from '../prefs';
import { makeButton, makeMuteButton, makeScoreList, panel, pinHtml, Scenery, setupCamera, txt, type Button } from '../ui';

interface Result {
  score: number;
  splats: number;
  wave: number;
  mode: Mode;
}

/** After the game: type a hero name, pick a colour, save, see the Top 10. */
export class GameOverScene extends Phaser.Scene {
  private scenery!: Scenery;
  private result: Result = { score: 0, splats: 0, wave: 1, mode: 'easy' };
  private name = '';
  private nameBox?: HTMLInputElement;
  private color = HERO_COLORS[0];
  private saved = false;
  private listLayer?: Phaser.GameObjects.Container;
  private listStatus!: Phaser.GameObjects.Text;

  constructor() {
    super('GameOver');
  }

  init(data: Result): void {
    this.result = { score: data.score ?? 0, splats: data.splats ?? 0, wave: data.wave ?? 1, mode: data.mode === 'hard' ? 'hard' : 'easy' };
    this.saved = false;
    this.listLayer = undefined;
    this.color = getHeroColor();
    this.name = cleanName(getLastName());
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

    makeButton(this, W / 2 - 110, 414, 190, 46, '▶  Play again', () => this.scene.start('Game', { mode: this.result.mode }), { fontSize: 22 }).setDepth(60);
    makeButton(this, W / 2 + 110, 414, 150, 46, 'Home', () => this.scene.start('Title'), {
      fill: 0x7ee0ff,
      shade: 0x3aa8cc,
      fontSize: 22,
    }).setDepth(60);
    makeMuteButton(this, W - 26, 26).setDepth(60);
  }

  // ---------- left panel: type a name ----------

  private buildNamePicker(): void {
    const x0 = 28;
    const y0 = 98;
    const pw = 360;
    panel(this, x0, y0, pw, 282).setDepth(50);
    txt(this, x0 + pw / 2, y0 + 22, 'Type your hero name', 19, '#ffffff', { stroke: 0 }).setDepth(51);

    // A real HTML text box placed on top of the game, so tablets show their
    // keyboard. pinHtml keeps it lined up with the game as the screen resizes.
    const box = document.createElement('input');
    box.className = 'name-box';
    box.type = 'text';
    box.maxLength = NAME_MAX;
    box.placeholder = 'Your name';
    box.autocomplete = 'off';
    box.spellcheck = false;
    box.setAttribute('autocorrect', 'off');
    box.setAttribute('autocapitalize', 'words');
    box.setAttribute('enterkeyhint', 'done');
    pinHtml(this, box, x0 + pw / 2, y0 + 62);
    this.nameBox = box;
    box.value = this.name;

    const hint = txt(this, x0 + pw / 2, y0 + 102, `Up to ${NAME_MAX} letters`, 14, ICE_CSS, { stroke: 0, weight: '500' }).setDepth(51);
    const showHint = (msg: string, bad = false) => hint.setText(msg).setColor(bad ? '#ffb3c1' : ICE_CSS);

    box.addEventListener('input', () => {
      const cleaned = cleanName(box.value);
      if (cleaned !== box.value) box.value = cleaned; // quietly drop emoji and symbols
      this.name = cleaned;
      const left = NAME_MAX - cleaned.length;
      showHint(left === 0 ? 'That\'s the max — 10 letters!' : `${left} letter${left === 1 ? '' : 's'} left`);
      this.refreshSave();
    });
    // "Done"/Enter on the keyboard closes it, so the save button is visible again
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') box.blur();
    });
    // taps on the box shouldn't count as taps on the game behind it
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.showSaveError = (msg) => showHint(msg, true);
    this.showNameProblem = (problem) => {
      if (problem === 'rude') showHint('Oops! Try a different name.', true);
      else if (problem === 'empty') showHint('Type a name first!', true);
      else if (problem === 'letters') showHint('Letters and numbers only.', true);
    };

    // colour swatches
    txt(this, x0 + pw / 2, y0 + 140, 'Hero colour', 15, ICE_CSS, { stroke: 0 }).setDepth(51);
    const swatches: (() => void)[] = [];
    HERO_COLORS.forEach((col, i) => {
      const sx = x0 + pw / 2 + (i - 2) * 46;
      const sy = y0 + 172;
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
      y0 + 238,
      200,
      44,
      canSave ? 'SAVE SCORE' : 'Splat a goo first!',
      () => this.save(save),
      { fontSize: canSave ? 22 : 17 },
    );
    save.setDepth(54);
    this.saveButton = save;
    this.refreshSave();
  }

  private saveButton?: Button;
  private showNameProblem: (p: ReturnType<typeof checkName>) => void = () => {};
  private showSaveError: (msg: string) => void = () => {};

  /** The save button only lights up when there's a score and a name typed. */
  private refreshSave(): void {
    if (!this.saveButton || this.saved) return;
    this.saveButton.setEnabled(this.result.score > 0 && this.name.trim().length > 0);
  }

  private save(button: Button): void {
    if (this.saved) return;
    const name = this.name.trim();
    const problem = checkName(name);
    if (problem) {
      this.showNameProblem(problem);
      sfx.bonk();
      return;
    }
    this.saved = true;
    setLastName(name);
    if (this.nameBox) {
      this.nameBox.blur();
      this.nameBox.disabled = true;
    }
    button.setEnabled(false);
    button.setLabel('Saving…');
    submitScore(this.result.mode, { name, color: this.color, score: this.result.score })
      .then((id) => {
        if (!this.scene.isActive()) return;
        button.setLabel('Saved! ✓');
        sfx.saved();
        this.loadScores(id);
      })
      .catch((err: unknown) => {
        if (!this.scene.isActive()) return;
        // Say *why* it failed, and leave the full error in the browser console (F12)
        console.warn('Saving the score failed:', err);
        if (saveErrorKind(err) === 'rules') {
          this.showSaveError('The leaderboard needs updating!');
          console.warn('Firestore refused the score. Run "firebase deploy" so the latest firestore.rules are live.');
        } else {
          this.showSaveError('No internet? Try again!');
        }
        this.saved = false;
        if (this.nameBox) this.nameBox.disabled = false;
        button.setEnabled(true);
        button.setLabel('Try again');
      });
  }

  // ---------- right panel: top 10 ----------

  private buildScoreboard(): void {
    panel(this, 412, 98, 360, 282, 0xffe14d, 0x1d2b53).setDepth(50);
    txt(this, 592, 120, this.result.mode === 'hard' ? 'TOP SCORES · HARD' : 'TOP SCORES · EASY', 22, YELLOW_CSS, { stroke: 0 }).setDepth(51);
    this.listStatus = txt(this, 592, 240, 'Loading…', 18, '#ffffff', { stroke: 0 }).setDepth(51);
    this.loadScores();
  }

  private loadScores(highlightId?: string): void {
    fetchTopScores(this.result.mode, 10)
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
