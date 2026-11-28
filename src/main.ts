// Entry point: waits for the font, then starts Phaser with our five screens.

import Phaser from 'phaser';
import './style.css';
import { H, RENDER_SCALE, W } from './config';
import { unlockAudio } from './audio';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { GameScene } from './scenes/GameScene';
import { GameOverScene } from './scenes/GameOverScene';
import { ScoresScene } from './scenes/ScoresScene';

// iPads stay silent until a tap. Listen in the "capture" phase so audio is
// switched on before the game reacts to that same tap.
for (const evt of ['pointerdown', 'touchend', 'keydown']) {
  window.addEventListener(evt, unlockAudio, { capture: true });
}

async function start(): Promise<void> {
  // Text drawn before the font arrives would stay in the fallback font, so
  // wait for it — but never more than 2.5 s (slow network or offline).
  try {
    await Promise.race([document.fonts.load('700 32px Fredoka'), new Promise((r) => setTimeout(r, 2500))]);
  } catch {
    /* use fallback font */
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'app',
    backgroundColor: '#1d2b53',
    scale: {
      mode: Phaser.Scale.FIT, // fit any screen, keep the shape
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: W * RENDER_SCALE,
      height: H * RENDER_SCALE,
    },
    input: { activePointers: 3 }, // allow fast multi-finger tapping
    scene: [BootScene, TitleScene, GameScene, GameOverScene, ScoresScene],
  });

  // Exposed only in mock mode, so automated tests can peek at the game.
  if (new URLSearchParams(location.search).has('mock')) {
    (window as unknown as { game: Phaser.Game }).game = game;
  }
}

void start();
