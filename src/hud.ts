// Everything flat you see during a game: score, hearts, wave bar, banners, the
// Avalanche button and the treasure cards. It's plain HTML over the 3D canvas,
// so it stays sharp and is styled in style.css.

import type { GooKind } from './config';
import { button, el, icon } from './dom';
import { thumb } from './thumbs';
import type { Upgrade } from './upgrades';

type Timed = 'triple' | 'giant' | 'freeze' | 'star' | 'magnet';
type Id = Upgrade['id'];
type Levels = Partial<Record<Id, number>>;

export class Hud {
  readonly root = el('div.hud');
  onAvalanche: () => void = () => {};
  onPause: () => void = () => {};

  private score = el('div.score', '0');
  private hearts = el('div.hearts');
  private waveName = el('span', 'WAVE 1');
  private waveFill = el('i');
  private wave = el('div.wave', this.waveName, el('div.bar', this.waveFill));
  private bossName = el('span');
  private bossFill = el('i');
  private boss = el('div.boss', this.bossName, el('div.bar', this.bossFill));
  private combo = el('div.combo');
  private buddies = el('div.buddies');
  private rival = el('div.rival');
  private loot = el('div.loot');
  private center = el('div.center');
  private shouts = el('div.shouts');
  private card = el('div.newgoo');
  private pops = el('div.pops');
  private red = el('div.ouch');
  private mess = el('div.mess');
  private white = el('div.white');
  private chooser = el('div.screen.choose');
  private ava: HTMLButtonElement;
  private avaText = el('b', 'AVALANCHE');
  private avaPic = el('span');
  private timers = {} as Record<Timed, { box: HTMLElement; fill: HTMLElement }>;
  private lastWave = '';
  private lastScore = -1;
  private choosing: ((id: Id | null) => void) | null = null;
  private offered: Upgrade[] = [];

  constructor(muteButton: HTMLElement) {
    this.ava = button(el('span.ava-in', this.avaPic, this.avaText), 'ava', () => this.onAvalanche());
    this.ava.setAttribute('aria-label', 'Avalanche');
    const pause = button(icon('pause'), 'round', () => this.onPause());
    pause.setAttribute('aria-label', 'Pause');
    const timers = el('div.timers');
    for (const k of ['triple', 'giant', 'freeze', 'star', 'magnet'] as Timed[]) {
      const fill = el('i');
      const box = el('div.timer', thumb(k), el('div.bar', fill));
      timers.append(box);
      this.timers[k] = { box, fill };
    }
    this.root.append(
      this.red, this.mess, this.pops,
      el('div.top', el('div.left', this.score, this.hearts), this.wave, el('div.right', muteButton, pause)),
      this.boss, this.buddies, this.rival, this.combo, timers, this.loot, this.shouts, this.center, this.card, this.ava, this.white, this.chooser,
    );
    this.root.hidden = true;
  }

  show(on: boolean): void {
    this.root.hidden = !on;
    this.setPower('charge', 'AVALANCHE');
    this.rival.hidden = this.buddies.hidden = true;
    if (on) return;
    for (const e of [this.center, this.shouts, this.pops, this.mess]) e.replaceChildren();
    this.card.classList.remove('on');
    this.boss.classList.remove('on');
    this.combo.classList.remove('on');
    this.closeChooser();
  }

  setScore(n: number): void {
    if (n === this.lastScore) return;
    this.lastScore = n;
    this.score.textContent = String(n);
    bump(this.score);
  }

  setHearts(n: number): void {
    const show = Math.max(3, n);
    this.hearts.replaceChildren(...Array.from({ length: show }, (_x, i) => {
      const h = icon('heart');
      if (i >= n) h.classList.add('off');
      return h;
    }));
    this.hearts.setAttribute('aria-label', `${n} hearts`);
  }

  setWave(label: string, done: number): void {
    if (label !== this.lastWave) this.waveName.textContent = this.lastWave = label;
    this.waveFill.style.transform = `scaleX(${Math.min(1, done)})`;
  }

  setBoss(frac: number | null, name?: string): void {
    this.boss.classList.toggle('on', frac !== null);
    if (name) this.bossName.textContent = name;
    this.bossFill.style.transform = `scaleX(${frac ?? 0})`;
  }

  /** What the big round button does: the Avalanche, or the magic you picked. */
  setPower(pic: Id, label: string): void {
    this.avaPic.replaceChildren(thumb(pic));
    this.avaText.textContent = label;
    this.ava.setAttribute('aria-label', label);
  }

  /** Tints the edges of the screen while magic is on. */
  glow(color: string | null): void {
    this.root.style.setProperty('--glow', color ?? 'transparent');
  }

  /** How many goos are in your parade. */
  setBuddies(n: number): void {
    this.buddies.hidden = false;
    if (!this.buddies.children.length) this.buddies.append(thumb('buddy'), el('b'));
    this.buddies.lastElementChild!.textContent = `x${n}`;
    if (n) bump(this.buddies);
  }

  /** The next player to beat on the leaderboard. */
  setRival(r: { name: string; score: number; last: boolean } | null): void {
    this.rival.hidden = !r;
    if (r) this.rival.replaceChildren(r.last ? icon('crown') : '', el('span', r.last ? 'Number 1: ' : 'Beat '), el('b', r.name), el('span', ` ${r.score}`));
  }

  setCharge(frac: number): void {
    const f = Math.min(1, frac);
    this.ava.style.setProperty('--f', String(f));
    this.ava.classList.toggle('ready', f >= 1);
  }

  setCombo(n: number): void {
    this.combo.classList.toggle('on', n >= 3);
    if (n >= 3) {
      this.combo.textContent = `COMBO x${n}`;
      bump(this.combo);
    }
  }

  setTimers(left: Partial<Record<Timed, number>>, max: Partial<Record<Timed, number>>): void {
    for (const k of Object.keys(this.timers) as Timed[]) {
      const t = this.timers[k];
      const l = left[k] ?? 0;
      t.box.classList.toggle('on', l > 0);
      if (l > 0) t.fill.style.transform = `scaleX(${Math.min(1, l / (max[k] ?? 1))})`;
    }
  }

  /** Little pictures of the upgrades you own, with stars for their level. */
  setLoot(all: Upgrade[], lv: Levels): void {
    this.loot.replaceChildren(...all.filter((u) => u.id !== 'heart' && (lv[u.id] ?? 0) > 0).map((u) => {
      const box = el('div.lootbox', thumb(u.id), el('b', String(lv[u.id])));
      box.title = u.name;
      return box;
    }));
  }

  banner(title: string, sub: string, color: string): void {
    const t = el('h2', title);
    t.style.color = color;
    const b = el('div.banner', t, sub ? el('p', sub) : null);
    this.center.replaceChildren(b);
    b.addEventListener('animationend', (e) => e.target === b && b.remove());
  }

  shout(text: string, color: string): void {
    const s = el('div.shout', text);
    s.style.color = color;
    s.addEventListener('animationend', () => s.remove());
    this.shouts.append(s);
    while (this.shouts.children.length > 2) this.shouts.firstChild!.remove();
  }

  newGoo(kind: GooKind, info: { name: string; tip: string }): void {
    this.card.replaceChildren(thumb(kind), el('div', el('small', 'New goo!'), el('b', info.name), el('span', info.tip)));
    this.card.classList.remove('on');
    void this.card.offsetWidth; // restart the slide-in animation
    this.card.classList.add('on');
  }

  pop(text: string, at: { x: number; y: number }): void {
    if (this.pops.children.length > 10) this.pops.firstChild!.remove();
    const p = el('div.pop', text);
    p.style.left = `${at.x}px`;
    p.style.top = `${at.y}px`;
    p.addEventListener('animationend', () => p.remove());
    this.pops.append(p);
  }

  hurt(): void {
    this.red.classList.remove('on');
    void this.red.offsetWidth;
    this.red.classList.add('on');
  }

  /** Splat! Goo on the screen that slides off after a moment. */
  goo(): void {
    for (let i = 0; i < 3; i++) {
      const d = el('div.blob');
      const size = 14 + Math.random() * 16;
      d.style.cssText = `left:${15 + Math.random() * 65}%;top:${18 + Math.random() * 40}%;width:${size}vmin;height:${size * 0.9}vmin;animation-delay:${i * 0.08}s`;
      d.addEventListener('animationend', () => d.remove());
      this.mess.append(d);
    }
  }

  /** Fade to white, change the world behind it, fade back. */
  fade(swap: () => void): void {
    this.white.classList.add('on');
    setTimeout(() => {
      swap();
      this.white.classList.remove('on');
    }, 420);
  }

  // ---------- treasure ----------

  choose(offer: Upgrade[], lv: Levels, done: (id: Id | null) => void, title = 'Pick a treasure!'): void {
    if (!offer.length) {
      done(null);
      return;
    }
    this.offered = offer;
    this.choosing = done;
    const cards = offer.map((u) => {
      const have = lv[u.id] ?? 0;
      const stars = el('div.stars');
      if (u.max < 10) for (let i = 0; i < u.max; i++) {
        const s = icon('star');
        if (i > have) s.classList.add('off');
        if (i === have) s.classList.add('next');
        stars.append(s);
      }
      const c = button(el('span.card-in', thumb(u.id), el('b', u.name), el('span', u.tips[Math.min(have, u.tips.length - 1)]), stars), 'card', () => this.pickCard(u.id));
      c.style.setProperty('--c', u.color);
      return c;
    });
    this.chooser.replaceChildren(el('h2', title), el('div.cards', ...cards));
    // a short pause, so a finger still tapping goos doesn't choose by accident
    this.chooser.classList.add('on', 'wait');
    setTimeout(() => this.chooser.classList.remove('wait'), 550);
  }

  /** Also used by the 1 / 2 / 3 keys. */
  pickIndex(i: number): void {
    if (this.choosing && this.offered[i] && !this.chooser.classList.contains('wait')) this.pickCard(this.offered[i].id);
  }

  private pickCard(id: Id): void {
    if (this.chooser.classList.contains('wait')) return;
    const done = this.choosing;
    this.closeChooser();
    done?.(id);
  }

  private closeChooser(): void {
    this.choosing = null;
    this.chooser.classList.remove('on', 'wait');
  }
}

function bump(e: HTMLElement): void {
  e.classList.remove('bump');
  void e.offsetWidth;
  e.classList.add('bump');
}
