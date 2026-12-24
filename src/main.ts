// Entry point: sets up the 3D stage, the game, the menus and the main loop.

import './style.css';
import { unlockAudio, music } from './audio';
import type { Mode } from './config';
import { el } from './dom';
import { Game } from './game';
import { Hud } from './hud';
import { useMock } from './leaderboard';
import { getHeroColor } from './prefs';
import { muteButton, Screens } from './screens';
import { Stage } from './stage';
import { takePhotos } from './thumbs';

// iPads stay silent until a tap. Listen in the "capture" phase so audio is
// switched on before the game reacts to that same tap.
for (const evt of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(evt, unlockAudio, { capture: true });

const app = document.getElementById('app')!;
const canvas = document.createElement('canvas');
canvas.className = 'stage';
app.append(canvas);

function boot(): void {
  const stage = new Stage(canvas);
  takePhotos();
  const hud = new Hud(muteButton());
  const game = new Game(stage, hud);
  let paused = false;

  const screens = new Screens({
    play(mode: Mode) {
      paused = false;
      screens.close();
      hud.show(false);
      hud.show(true);
      game.start(mode, getHeroColor());
    },
    home() {
      paused = false;
      music.stop();
      hud.show(false);
      stage.setView('title');
      game.showTitle(getHeroColor());
      screens.title();
    },
    resume,
    recolor(color) {
      if (game.state === 'idle') game.showTitle(color);
    },
  });
  app.append(hud.root, screens.root);

  function pause(): void {
    if (paused || game.state === 'idle' || game.state === 'over' || game.state === 'choose') return;
    paused = true;
    game.pointerUp();
    music.stop();
    screens.pause();
  }
  function resume(): void {
    paused = false;
    screens.close();
    music.start();
  }

  hud.onPause = pause;
  hud.onAvalanche = () => game.avalanche();
  game.onOver = (r) => {
    hud.show(false);
    stage.setView('title');
    game.showTitle(getHeroColor());
    screens.over(r);
  };

  // ---------- fingers, mouse and keys ----------
  canvas.addEventListener('pointerdown', (e) => game.pointerDown(e.clientX, e.clientY));
  window.addEventListener('pointermove', (e) => game.pointerMove(e.clientX, e.clientY));
  for (const evt of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(evt, () => game.pointerUp());
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.repeat) return;
    if (e.code === 'Space' && !paused && game.state !== 'idle') {
      e.preventDefault();
      game.avalanche();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (paused) resume();
      else pause();
    } else if (/^Digit[123]$/.test(e.code)) hud.pickIndex(Number(e.code.slice(5)) - 1);
  });
  // phone call, app switch, screen off: pause, so nobody loses hearts while away
  document.addEventListener('visibilitychange', () => document.hidden && pause());

  stage.setView('title', true);
  game.showTitle(getHeroColor());
  screens.title();

  // ---------- the main loop ----------
  let last = performance.now();
  let manual = false;
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const real = Math.max(0, (now - last) / 1000);
    last = now;
    if (manual) return;
    const dt = Math.min(real, 0.05); // after a hiccup, don't let goos teleport
    if (!paused) {
      game.step(dt);
      stage.update(dt);
    }
    stage.render();
    stage.watchSpeed(real);
  };
  requestAnimationFrame(frame);

  // In test mode only, let automated play-tests drive the game.
  if (useMock) Object.assign(window, { bb: { game, stage, hud, screens, manual: (on: boolean) => (manual = on) } });
}

try {
  boot();
} catch (err) {
  console.error(err);
  app.append(el('div.screen.on.dim', el('div.panel', el('h2', 'Oh no!'), el('p', 'This device could not start the 3D game. Try updating the browser, or play on another tablet.'))));
}
