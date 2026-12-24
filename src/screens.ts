// The full-screen menus: title, pause, game over (type your name) and scores.

import type { GameId, Mode } from './config';
import { button, el, icon } from './dom';
import { isMuted, sfx, toggleMute } from './audio';
import { fetchTopScores, saveErrorKind, submitScore, type ScoreEntry, useMock } from './leaderboard';
import { checkName, cleanName, HERO_COLORS, NAME_MAX } from './names';
import { getGame, getHeroColor, getLastName, getSaved, setGame, setHeroColor, setLastName } from './prefs';
import type { Result } from './game';

export interface ScreenActions {
  play(game: GameId, mode: Mode): void;
  home(): void;
  resume(): void;
  recolor(color: string): void;
}

const GAME_NAMES: Record<GameId, string> = { run: 'Goo Run', fort: 'Fort' };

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
    const row = el('li', el('span.rank', String(i + 1)), chip, el('span.who', e.name, e.level ? el('small', `Level ${e.level}`) : null), el('b', String(e.score)));
    if (i === 0) {
      row.classList.add('champ');
      row.firstElementChild!.replaceChildren(icon('crown'));
    }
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

  private async fill(box: HTMLElement, game: GameId, mode: Mode, mine?: string): Promise<void> {
    const t = this.token;
    box.replaceChildren(el('p.note', 'Loading…'));
    try {
      const top = await fetchTopScores(`${game}-${mode}`, 10);
      if (t !== this.token) return;
      box.replaceChildren(scoreList(top, mine));
      if (mine && !top.some((e) => e.id === mine)) box.append(el('p.note', 'Saved! Beat the Top 10 to get on the board.'));
    } catch {
      if (t === this.token) box.replaceChildren(el('p.note', 'Scores are taking a nap. Try again soon!'));
    }
  }

  title(): void {
    let game = getGame();
    const saved = getSaved();
    const tips: Record<GameId, string> = { run: 'Hug goos. Bring your buddies home!', fort: 'Throw snowballs. Protect the fort!' };
    const tip = el('p.tip', tips[game]);
    const tabs = (['run', 'fort'] as GameId[]).map((g) => {
      const b = button(GAME_NAMES[g], g === game ? 'tab.on' : 'tab', () => {
        game = g;
        setGame(g);
        sfx.click();
        tip.textContent = tips[g];
        tabs.forEach((x) => x.classList.toggle('on', x === b));
      });
      return b;
    });
    this.open('title',
      el('div.logo', el('h1', 'BLOCK BUDDIES'), el('p', '& the GOO'), saved ? el('div.town', `Buddy Town: ${saved} saved${saved < 80 ? ` · next house at ${(Math.floor(saved / 10) + 1) * 10}` : ''}`) : null),
      el('div.menu',
        el('div.pick', el('div.row', ...tabs), tip),
        el('div.row',
          button('EASY', 'big', () => (sfx.click(), this.act.play(game, 'easy'))),
          button('HARD', 'big.red', () => (sfx.click(), this.act.play(game, 'hard')))),
        el('div.row', swatches((c) => this.act.recolor(c)), button('Top scores', 'blue', () => (sfx.click(), this.scores(game, 'easy'))), muteButton())),
    );
  }

  scores(game: GameId, mode: Mode): void {
    const box = el('div.listbox');
    const tab = (g: GameId, m: Mode, label: string, on: boolean) => button(label, on ? 'tab.on' : 'tab', () => (sfx.click(), this.scores(g, m)));
    this.open('scores.dim',
      el('div.panel', el('h2', 'Top scores'), 
        el('div.row', tab('run', mode, GAME_NAMES.run, game === 'run'), tab('fort', mode, GAME_NAMES.fort, game === 'fort')),
        el('div.row', tab(game, 'easy', 'Easy', mode === 'easy'), tab(game, 'hard', 'Hard', mode === 'hard')), box),
      button('Home', 'blue', () => (sfx.click(), this.title())));
    void this.fill(box, game, mode);
  }

  pause(): void {
    this.open('pause.dim',
      el('div.panel', el('h2', 'Paused'),
        button('Keep playing', 'big', () => (sfx.click(), this.act.resume())),
        button('Quit to home', 'blue', () => (sfx.click(), this.act.home()))));
  }

  over(r: Result): void {
    let saved = false;
    // highest score wins the crown
    const first = r.game === 'run' && r.score > 0 && r.leader !== undefined && r.score > r.leader;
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

    const save = button(r.score > 0 ? (first ? 'Claim the crown' : 'Save score') : 'Score a point first!', 'big', () => {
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
      submitScore(`${r.game}-${r.mode}`, { name, color: getHeroColor(), score: Math.min(100000, r.score), level: r.level }).then(
        (id) => {
          if (t !== this.token) return;
          save.textContent = first ? 'Champion!' : 'Saved!';
          sfx.saved();
          void this.fill(box, r.game, r.mode, id);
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
      el('div.headline', el('h2', first ? "You're number 1!" : 'Great job!'), el('p', r.summary)),
      el('div.two',
        el('div.panel', el('h3', 'Type your hero name'), input, hint, swatches((c) => this.act.recolor(c)), save),
        el('div.panel', el('h3', `${GAME_NAMES[r.game]} · ${r.mode === 'hard' ? 'Hard' : 'Easy'}`), box, useMock ? el('p.hint', 'Practice scoreboard (test mode)') : null)),
      el('div.row',
        button('Play again', 'big', () => (sfx.click(), this.act.play(r.game, r.mode))),
        button('Home', 'blue', () => (sfx.click(), this.act.home()))),
    );
    void this.fill(box, r.game, r.mode);
  }
}
