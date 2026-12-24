// The full-screen menus: title, pause, game over (type your name) and scores.

import type { Mode } from './config';
import { button, el, icon } from './dom';
import { isMuted, sfx, toggleMute } from './audio';
import { fetchTopScores, saveErrorKind, submitScore, type ScoreEntry, useMock } from './leaderboard';
import { checkName, cleanName, HERO_COLORS, NAME_MAX } from './names';
import { getHeroColor, getLastName, setHeroColor, setLastName } from './prefs';
import type { Result } from './game';

export interface ScreenActions {
  play(mode: Mode): void;
  home(): void;
  resume(): void;
  recolor(color: string): void;
}

const muteButtons: HTMLButtonElement[] = [];

export function muteButton(): HTMLButtonElement {
  const paint = (b: HTMLButtonElement) => {
    b.replaceChildren(icon(isMuted() ? 'mute' : 'sound'));
    b.setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Turn sound off');
  };
  const b = button(null, 'round', () => {
    toggleMute();
    sfx.click();
    muteButtons.forEach(paint);
  });
  muteButtons.push(b);
  paint(b);
  return b;
}

/** The five hero colours. */
function swatches(onPick: (c: string) => void): HTMLElement {
  const row = el('div.swatches');
  HERO_COLORS.forEach((c, i) => {
    const b = button(null, 'swatch', () => {
      setHeroColor(c);
      sfx.click();
      [...row.children].forEach((x) => x.classList.toggle('on', x === b));
      onPick(c);
    });
    b.style.setProperty('--c', c);
    b.setAttribute('aria-label', `Hero colour ${i + 1}`);
    b.classList.toggle('on', c === getHeroColor());
    row.append(b);
  });
  return row;
}

function scoreList(entries: ScoreEntry[], mine?: string): HTMLElement {
  if (!entries.length) return el('p.note', 'No scores yet. Be the first!');
  const list = el('ol.list');
  entries.forEach((e, i) => {
    const chip = el('i');
    chip.style.background = /^#[0-9a-f]{6}$/i.test(e.color) ? e.color : '#ffffff';
    const row = el('li', el('span.rank', String(i + 1)), chip, el('span.who', e.name), el('b', String(e.score)));
    if (e.id === mine) row.classList.add('me');
    list.append(row);
  });
  return list;
}

export class Screens {
  readonly root = el('div.screens');
  private act: ScreenActions;
  private token = 0; // ignore slow answers for a screen that's already gone

  constructor(act: ScreenActions) {
    this.act = act;
  }

  private open(name: string, ...children: (Node | null)[]): HTMLElement {
    this.token++;
    const s = el(`div.screen.on.${name}`, ...children);
    this.root.replaceChildren(s);
    return s;
  }

  close(): void {
    this.token++;
    this.root.replaceChildren();
  }

  private async fill(box: HTMLElement, mode: Mode, mine?: string): Promise<void> {
    const t = this.token;
    box.replaceChildren(el('p.note', 'Loading…'));
    try {
      const top = await fetchTopScores(mode, 10);
      if (t !== this.token) return;
      box.replaceChildren(scoreList(top, mine));
      if (mine && !top.some((e) => e.id === mine)) box.append(el('p.note', 'Saved! Beat the Top 10 to get on the board.'));
    } catch {
      if (t === this.token) box.replaceChildren(el('p.note', 'Scores are taking a nap. Try again soon!'));
    }
  }

  title(): void {
    this.open('title',
      el('div.logo', el('h1', 'BLOCK BUDDIES'), el('p', 'vs. the GOO')),
      el('div.menu',
        el('div.row',
          button('EASY', 'big', () => (sfx.click(), this.act.play('easy'))),
          button('HARD', 'big.red', () => (sfx.click(), this.act.play('hard')))),
        el('div.row', swatches((c) => this.act.recolor(c)), button('Top scores', 'blue', () => (sfx.click(), this.scores('easy'))), muteButton())),
    );
  }

  scores(mode: Mode): void {
    const box = el('div.listbox');
    const tab = (m: Mode, label: string) => button(label, m === mode ? 'tab.on' : 'tab', () => (sfx.click(), this.scores(m)));
    this.open('scores.dim',
      el('div.panel', el('h2', 'Top scores'), el('div.row', tab('easy', 'Easy'), tab('hard', 'Hard')), box),
      button('Home', 'blue', () => (sfx.click(), this.title())));
    void this.fill(box, mode);
  }

  pause(): void {
    this.open('pause.dim',
      el('div.panel', el('h2', 'Paused'),
        button('Keep playing', 'big', () => (sfx.click(), this.act.resume())),
        button('Quit to home', 'blue', () => (sfx.click(), this.act.home()))));
  }

  over(r: Result): void {
    let saved = false;
    const input = el<'input'>('input.name');
    Object.assign(input, { type: 'text', maxLength: NAME_MAX, placeholder: 'Your name', autocomplete: 'off', spellcheck: false, value: cleanName(getLastName()) });
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('autocapitalize', 'words');
    input.setAttribute('enterkeyhint', 'done');
    input.setAttribute('aria-label', 'Your hero name');
    const hint = el('p.hint', `Up to ${NAME_MAX} letters`);
    const say = (msg: string, bad = false) => {
      hint.textContent = msg;
      hint.classList.toggle('bad', bad);
    };
    const box = el('div.listbox');

    const save = button(r.score > 0 ? 'Save score' : 'Splat a goo first!', 'big', () => {
      if (saved) return;
      const name = input.value.trim();
      const problem = checkName(name);
      if (problem) {
        say(problem === 'rude' ? 'Oops! Try a different name.' : problem === 'empty' ? 'Type a name first!' : 'Letters and numbers only.', true);
        sfx.bonk();
        return;
      }
      saved = true;
      setLastName(name);
      input.blur();
      input.disabled = save.disabled = true;
      save.textContent = 'Saving…';
      const t = this.token;
      submitScore(r.mode, { name, color: getHeroColor(), score: Math.min(100000, r.score) }).then(
        (id) => {
          if (t !== this.token) return;
          save.textContent = 'Saved!';
          sfx.saved();
          void this.fill(box, r.mode, id);
        },
        (err: unknown) => {
          // Say *why* it failed, and leave the full error in the browser console (F12)
          console.warn('Saving the score failed:', err);
          if (t !== this.token) return;
          if (saveErrorKind(err) === 'rules') {
            say('The leaderboard needs updating!', true);
            console.warn('Firestore refused the score. Run "firebase deploy" so the latest firestore.rules are live.');
          } else say('No internet? Try again!', true);
          saved = false;
          input.disabled = save.disabled = false;
          save.textContent = 'Try again';
        },
      );
    });
    const refresh = () => {
      if (!saved) save.disabled = !(r.score > 0 && input.value.trim());
    };
    input.addEventListener('input', () => {
      const c = cleanName(input.value);
      if (c !== input.value) input.value = c; // quietly drop emoji and symbols
      const left = NAME_MAX - c.length;
      say(left ? `${left} letter${left === 1 ? '' : 's'} left` : "That's the max!");
      refresh();
    });
    input.addEventListener('keydown', (e) => e.key === 'Enter' && input.blur());
    refresh();

    this.open('over.dim',
      el('div.headline', el('h2', 'Great job!'), el('p', `Wave ${r.wave} · ${r.splats} goos splatted · ${r.score} points`)),
      el('div.two',
        el('div.panel', el('h3', 'Type your hero name'), input, hint, swatches((c) => this.act.recolor(c)), save),
        el('div.panel', el('h3', `Top scores · ${r.mode === 'hard' ? 'Hard' : 'Easy'}`), box, useMock ? el('p.hint', 'Practice scoreboard (test mode)') : null)),
      el('div.row',
        button('Play again', 'big', () => (sfx.click(), this.act.play(r.mode))),
        button('Home', 'blue', () => (sfx.click(), this.act.home()))),
    );
    void this.fill(box, r.mode);
  }
}
