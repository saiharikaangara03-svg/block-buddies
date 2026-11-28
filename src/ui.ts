// Shared building blocks every screen uses: camera setup, text, buttons,
// the scenery, the fort, the mute button and the score list.
// Like shared Angular components: build once, reuse on every screen.

import Phaser from 'phaser';
import { FONT, FORT_X, GROUND_Y, H, NAVY, NAVY_CSS, RENDER_SCALE, W, YELLOW_CSS } from './config';
import { isMuted, sfx, toggleMute } from './audio';
import type { ScoreEntry } from './leaderboard';
import { skyKey, WORLDS } from './worlds';

/** Zoom the camera 2× so our 800×450 world fills the 1600×900 canvas sharply. */
export function setupCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setZoom(RENDER_SCALE);
  cam.centerOn(W / 2, H / 2);
}

/** Pointer position in our 800×450 world (accounts for the camera zoom). */
export function worldPoint(scene: Phaser.Scene, p: Phaser.Input.Pointer): { x: number; y: number } {
  const v = scene.cameras.main.getWorldPoint(p.x, p.y);
  return { x: v.x, y: v.y };
}

interface TextOpts {
  stroke?: number;
  strokeColor?: string;
  weight?: string;
  originX?: number;
  shadow?: boolean;
}

/** Big, rounded, outlined text — the game's "voice". */
export function txt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  value: string,
  size: number,
  color = '#ffffff',
  opts: TextOpts = {},
): Phaser.GameObjects.Text {
  const t = scene.add
    .text(x, y, value, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      fontStyle: opts.weight ?? '700',
      color,
      stroke: opts.strokeColor ?? NAVY_CSS,
      strokeThickness: opts.stroke ?? Math.max(3, Math.round(size / 6)),
      align: 'center',
    })
    .setOrigin(opts.originX ?? 0.5, 0.5)
    .setResolution(RENDER_SCALE);
  if (opts.shadow) t.setShadow(0, 3, 'rgba(29,43,83,0.55)', 0, true, false);
  return t;
}

interface ButtonStyle {
  fill?: number;
  shade?: number;
  fontSize?: number;
}

export type Button = Phaser.GameObjects.Container & {
  setEnabled(on: boolean): void;
  setLabel(s: string): void;
  /** Bright when on, grey when off — but still tappable either way (used for tabs). */
  setHighlight(on: boolean): void;
};

/** A chunky, tappable button that squishes when pressed. */
export function makeButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  onClick: () => void,
  style: ButtonStyle = {},
): Button {
  const fill = style.fill ?? 0xffb000;
  const shade = style.shade ?? 0xc27c00;
  const c = scene.add.container(x, y) as Button;
  const g = scene.add.graphics();
  const draw = (f: number, s: number) => {
    g.clear();
    g.fillStyle(s, 1).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, 14);
    g.fillStyle(f, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    g.fillStyle(0xffffff, 0.28).fillRoundedRect(-w / 2 + 7, -h / 2 + 5, w - 14, h * 0.32, 8);
    g.lineStyle(3, NAVY, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
  };
  draw(fill, shade);
  const t = txt(scene, 0, 0, label, style.fontSize ?? 24, NAVY_CSS, { stroke: 0 });
  c.add([g, t]);
  c.setSize(w, h + 6);
  c.setInteractive({ useHandCursor: true });

  let enabled = true;
  c.setEnabled = (on: boolean) => {
    enabled = on;
    draw(on ? fill : 0x8a94ad, on ? shade : 0x5b6a8a);
    c.setAlpha(on ? 1 : 0.85);
  };
  c.setLabel = (s: string) => t.setText(s);
  c.setHighlight = (on: boolean) => draw(on ? fill : 0x8a94ad, on ? shade : 0x5b6a8a);

  c.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
    ev.stopPropagation(); // don't also count as a "throw" tap
    if (!enabled) return;
    sfx.click();
    scene.tweens.add({ targets: c, scale: 0.9, duration: 70, yoyo: true, onComplete: () => onClick() });
  });
  return c;
}

/** Round sound on/off button for the top-right corner. */
export function makeMuteButton(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const draw = () => {
    g.clear();
    g.fillStyle(0xffffff, 0.9).fillCircle(0, 0, 15);
    g.lineStyle(2, NAVY, 1).strokeCircle(0, 0, 15);
    // speaker
    g.fillStyle(NAVY, 1);
    g.fillRect(-8, -3, 4, 6);
    g.fillTriangle(-5, 0, 1, -7, 1, 7);
    if (isMuted()) {
      g.lineStyle(2.5, 0xe8364f, 1);
      g.lineBetween(3, -5, 10, 5);
      g.lineBetween(10, -5, 3, 5);
    } else {
      g.lineStyle(2, NAVY, 1);
      g.beginPath();
      g.arc(1, 0, 5, -0.9, 0.9);
      g.strokePath();
      g.beginPath();
      g.arc(1, 0, 9, -0.9, 0.9);
      g.strokePath();
    }
  };
  draw();
  c.add(g);
  c.setSize(34, 34);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
    ev.stopPropagation();
    toggleMute();
    sfx.click();
    draw();
  });
  return c;
}

/** Sky, mountains, hills, decorations, ground and weather — painted from a
 *  world "recipe" in worlds.ts. setWorld() repaints it for the next world. */
export class Scenery {
  private clouds: { img: Phaser.GameObjects.Image; speed: number }[] = [];
  private parts: Phaser.GameObjects.GameObject[] = [];
  private scene: Phaser.Scene;
  world = 0;

  constructor(scene: Phaser.Scene, world = 0) {
    this.scene = scene;
    this.setWorld(world);
  }

  /** Throw away the old picture and paint the new world. */
  setWorld(index: number): void {
    this.parts.forEach((p) => p.destroy());
    this.parts = [];
    this.clouds = [];
    this.world = index;
    const scene = this.scene;
    const w = WORLDS[index];
    const keep = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.parts.push(o);
      return o;
    };

    keep(scene.add.image(0, 0, skyKey(index)).setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(-10));

    if (w.clouds) {
      for (let i = 0; i < 4; i++) {
        const img = keep(
          scene.add
            .image(Phaser.Math.Between(0, W), Phaser.Math.Between(60, 170), 'cloud')
            .setAlpha(0.95)
            .setScale(Phaser.Math.FloatBetween(0.7, 1.15))
            .setDepth(-9),
        );
        this.clouds.push({ img, speed: Phaser.Math.FloatBetween(6, 14) });
      }
    }

    // far mountains (flat-topped mesas in the desert, spiky rocks in the cave)
    const far = keep(scene.add.graphics().setDepth(-8));
    far.fillStyle(w.far, 1);
    if (w.decor === 'cacti') {
      far.fillRect(60, 250, 150, GROUND_Y - 250);
      far.fillTriangle(30, GROUND_Y, 60, 250, 60, GROUND_Y);
      far.fillTriangle(210, 250, 240, GROUND_Y, 210, GROUND_Y);
      far.fillRect(470, 220, 190, GROUND_Y - 220);
      far.fillTriangle(430, GROUND_Y, 470, 220, 470, GROUND_Y);
      far.fillTriangle(660, 220, 700, GROUND_Y, 660, GROUND_Y);
      far.fillStyle(w.farCap, 1).fillRect(60, 250, 150, 8).fillRect(470, 220, 190, 8);
    } else {
      far.fillTriangle(-40, GROUND_Y, 120, 200, 280, GROUND_Y);
      far.fillTriangle(180, GROUND_Y, 360, 170, 540, GROUND_Y);
      far.fillTriangle(450, GROUND_Y, 640, 210, 840, GROUND_Y);
      far.fillStyle(w.farCap, 1);
      far.fillTriangle(120, 200, 98, 225, 142, 225);
      far.fillTriangle(360, 170, 333, 202, 387, 202);
      far.fillTriangle(640, 210, 618, 236, 662, 236);
    }
    if (w.decor === 'crystals') {
      // stalactites hanging from the cave roof
      far.fillStyle(w.farCap, 1);
      for (let x = 0; x < W; x += 46) {
        const len = 30 + ((x * 13) % 50);
        far.fillTriangle(x, 40, x + 30, 40, x + 15, 40 + len);
      }
    }

    // near hills
    const near = keep(scene.add.graphics().setDepth(-7));
    near.fillStyle(w.hill, 1);
    near.fillEllipse(130, GROUND_Y + 20, 420, 150);
    near.fillEllipse(520, GROUND_Y + 30, 520, 170);
    near.fillEllipse(820, GROUND_Y + 10, 300, 140);
    near.fillStyle(w.hill2, 1);
    near.fillEllipse(330, GROUND_Y + 30, 360, 110);
    near.fillEllipse(700, GROUND_Y + 30, 300, 100);
    if (w.decor === 'crystals') {
      // glowing lava pools on the hills
      near.fillStyle(0xff5a1f, 1).fillEllipse(520, GROUND_Y - 30, 120, 16);
      near.fillStyle(0xffb347, 1).fillEllipse(520, GROUND_Y - 31, 80, 8);
    }

    // decorations on the hills
    const deco = keep(scene.add.graphics().setDepth(-6));
    [[262, 330], [292, 336], [598, 326], [742, 336]].forEach(([tx, ty]) => {
      if (w.decor === 'trees') {
        deco.fillStyle(0x6b4423, 1).fillRect(tx - 3, ty, 6, 14);
        deco.fillStyle(0x3f9b4a, 1).fillRect(tx - 12, ty - 22, 24, 22);
        deco.fillStyle(0x4fb35a, 1).fillRect(tx - 12, ty - 22, 24, 6);
      } else if (w.decor === 'pines') {
        deco.fillStyle(0x6b4423, 1).fillRect(tx - 3, ty + 2, 6, 12);
        deco.fillStyle(0x2f7a4a, 1);
        deco.fillTriangle(tx - 14, ty + 4, tx + 14, ty + 4, tx, ty - 14);
        deco.fillTriangle(tx - 11, ty - 8, tx + 11, ty - 8, tx, ty - 26);
        deco.fillStyle(0xffffff, 1);
        deco.fillTriangle(tx - 5, ty - 18, tx + 5, ty - 18, tx, ty - 26);
      } else if (w.decor === 'cacti') {
        deco.fillStyle(0x3f9b4a, 1);
        deco.fillRect(tx - 4, ty - 24, 8, 38);
        deco.fillRect(tx - 12, ty - 14, 8, 5).fillRect(tx - 12, ty - 22, 5, 10);
        deco.fillRect(tx + 4, ty - 8, 8, 5).fillRect(tx + 8, ty - 18, 5, 12);
        deco.fillStyle(0x5fbf5a, 1).fillRect(tx - 4, ty - 24, 3, 38);
      } else {
        // glowing crystals
        deco.fillStyle(0xb65cff, 1);
        deco.fillTriangle(tx - 8, ty + 14, tx, ty + 14, tx - 4, ty - 10);
        deco.fillTriangle(tx - 2, ty + 14, tx + 8, ty + 14, tx + 4, ty - 18);
        deco.fillStyle(0xe2b8ff, 1);
        deco.fillTriangle(tx + 1, ty + 14, tx + 4, ty + 14, tx + 4, ty - 14);
      }
    });

    // ground: top strip and dirt below
    const ground = keep(scene.add.graphics().setDepth(-5));
    ground.fillStyle(w.dirt, 1).fillRect(0, GROUND_Y + 12, W, H - GROUND_Y);
    for (let x = 0; x < W; x += 20) {
      ground.fillStyle((x / 20) % 2 ? w.top[0] : w.top[1], 1).fillRect(x, GROUND_Y, 20, 14);
      ground.fillStyle(w.topEdge, 1).fillRect(x, GROUND_Y, 20, 3);
      ground.fillStyle(w.dirtSpeck[0], 1).fillRect(x + 4, GROUND_Y + 26 + ((x * 7) % 34), 6, 6);
      ground.fillStyle(w.dirtSpeck[1], 1).fillRect(x + 12, GROUND_Y + 40 + ((x * 3) % 24), 4, 4);
    }

    // weather
    if (w.weather === 'embers') {
      keep(
        scene.add
          .particles(0, 0, 'ember', {
            x: { min: 0, max: W },
            y: H + 10,
            lifespan: 6000,
            speedY: { min: -60, max: -25 },
            speedX: { min: -12, max: 12 },
            scale: { start: 0.5, end: 0 },
            tint: [0xff5a1f, 0xffa040, 0xffd23f],
            frequency: 180,
            maxAliveParticles: 50,
          })
          .setDepth(40),
      );
    } else {
      const blizzard = w.weather === 'blizzard';
      const dust = w.weather === 'dust';
      keep(
        scene.add
          .particles(0, 0, 'flake', {
            x: dust ? W + 10 : { min: 0, max: W + 200 },
            y: dust ? { min: 150, max: GROUND_Y } : -10,
            lifespan: 14000,
            speedY: dust ? { min: -4, max: 4 } : blizzard ? { min: 40, max: 80 } : { min: 18, max: 40 },
            speedX: dust ? { min: -90, max: -50 } : blizzard ? { min: -60, max: -30 } : { min: -8, max: 8 },
            scale: { min: 0.25, max: 0.6 },
            alpha: { start: 0.9, end: 0.5 },
            tint: dust ? 0xf5deb0 : 0xffffff,
            frequency: blizzard ? 90 : dust ? 260 : 320,
            maxAliveParticles: blizzard ? 120 : 60,
          })
          .setDepth(40),
      );
    }
  }

  update(dt: number): void {
    for (const c of this.clouds) {
      c.img.x -= c.speed * dt;
      if (c.img.x < -70) {
        c.img.x = W + 70;
        c.img.y = Phaser.Math.Between(60, 170);
      }
    }
  }
}

/** The block fort. Returns the container so the game can shake or flash it. */
export function makeFort(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const fort = scene.add.container(FORT_X, GROUND_Y).setDepth(5);
  const g = scene.add.graphics();
  const bw = 26;
  const bh = 20;
  const rows = 6;
  const width = 104;
  const top = -rows * bh;
  // brick wall with offset rows
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 ? -bw / 2 : 0;
    for (let x = offset; x < width; x += bw) {
      const x0 = Math.max(x, 0);
      const x1 = Math.min(x + bw, width);
      const shade = (r + Math.round(x / bw)) % 3;
      g.fillStyle([0x9aa3ad, 0x8d96a1, 0xa6aeb7][shade], 1);
      g.fillRect(x0, top + r * bh, x1 - x0, bh);
      g.fillStyle(0xffffff, 0.18).fillRect(x0, top + r * bh, x1 - x0, 3);
      g.lineStyle(1.5, 0x5c636b, 1).strokeRect(x0, top + r * bh, x1 - x0, bh);
    }
  }
  // battlements
  for (let i = 0; i < 4; i++) {
    if (i % 2) continue;
    g.fillStyle(0x9aa3ad, 1).fillRect(i * bw, top - bh, bw, bh);
    g.lineStyle(1.5, 0x5c636b, 1).strokeRect(i * bw, top - bh, bw, bh);
  }
  g.fillStyle(0x9aa3ad, 1).fillRect(width - bw, top - bh, bw, bh);
  g.lineStyle(1.5, 0x5c636b, 1).strokeRect(width - bw, top - bh, bw, bh);
  // snow on top
  g.fillStyle(0xffffff, 1);
  g.fillRect(0, top - bh - 4, bw, 6);
  g.fillRect(width - bw, top - bh - 4, bw, 6);
  g.fillRect(2 * bw, top - bh - 4, bw, 6);
  g.fillRect(bw, top - 4, bw, 6);
  // door and window
  g.fillStyle(0x6b4423, 1).fillRoundedRect(36, -46, 32, 46, { tl: 14, tr: 14, bl: 0, br: 0 });
  g.fillStyle(0x4a2f17, 1).fillRect(51, -40, 2, 40);
  g.fillStyle(0xffd23f, 1).fillCircle(61, -22, 2.5);
  g.fillStyle(0x1d2b53, 1).fillRect(44, top + 18, 16, 20);
  g.fillStyle(0xffe9a6, 0.9).fillRect(46, top + 20, 12, 16);
  fort.add(g);

  // flag that waves
  const pole = scene.add.rectangle(width / 2 + 2, top - bh - 2, 4, 46, 0x4a3320).setOrigin(0.5, 1);
  const flag = scene.add.rectangle(width / 2 + 4, top - bh - 46, 30, 18, 0xff6b9d).setOrigin(0, 0);
  flag.setStrokeStyle(2, NAVY);
  fort.add([pole, flag]);
  scene.tweens.add({ targets: flag, scaleX: 0.8, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return fort;
}

/** A score table: rank, colour chip, name, score. Highlights one row if given. */
export function makeScoreList(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  entries: ScoreEntry[],
  highlightId?: string,
  rowH = 23,
): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  if (entries.length === 0) {
    c.add(txt(scene, width / 2, 90, 'No scores yet —\nbe the first!', 18, '#ffffff', { stroke: 0 }));
    return c;
  }
  entries.forEach((e, i) => {
    const ry = i * rowH + rowH / 2;
    if (e.id === highlightId) {
      const hl = scene.add.rectangle(width / 2, ry, width, rowH - 2, 0x3d5aa8).setStrokeStyle(2, 0xffe14d);
      c.add(hl);
      scene.tweens.add({ targets: hl, alpha: 0.6, duration: 500, yoyo: true, repeat: -1 });
    }
    const rankColor = i === 0 ? '#ffd700' : i === 1 ? '#e0e6f0' : i === 2 ? '#ffb27a' : '#ffffff';
    c.add(txt(scene, 18, ry, `${i + 1}`, 16, rankColor, { stroke: 0 }));
    const chip = scene.add.rectangle(42, ry, 14, 14, Phaser.Display.Color.HexStringToColor(e.color).color);
    chip.setStrokeStyle(1.5, 0xffffff);
    c.add(chip);
    c.add(txt(scene, 56, ry, e.name, 15, '#ffffff', { stroke: 0, originX: 0, weight: '500' }));
    c.add(txt(scene, width - 10, ry, `${e.score}`, 16, YELLOW_CSS, { stroke: 0, originX: 1 }));
  });
  return c;
}

/**
 * Pins a real HTML element (like a text box) over the game at world position x, y,
 * and keeps it lined up and scaled when the screen size changes.
 * The game canvas is 2× our 800×450 world, so world → screen is just a scale.
 * The element is removed automatically when the scene ends.
 */
export function pinHtml(scene: Phaser.Scene, el: HTMLElement, x: number, y: number): void {
  el.style.position = 'fixed';
  el.style.transformOrigin = 'center center';
  el.style.zIndex = '5';
  document.body.appendChild(el);

  const place = () => {
    const r = scene.game.canvas.getBoundingClientRect();
    const k = r.width / W; // screen pixels per world unit
    el.style.left = `${r.left + x * k}px`;
    el.style.top = `${r.top + y * k}px`;
    el.style.transform = `translate(-50%, -50%) scale(${k})`;
  };
  place();
  scene.scale.on(Phaser.Scale.Events.RESIZE, place);
  window.addEventListener('resize', place);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.scale.off(Phaser.Scale.Events.RESIZE, place);
    window.removeEventListener('resize', place);
    el.remove();
  });
}

/** A dark rounded panel. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, border = 0xb9f2ff, fill = 0x2e3f75): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(NAVY, 0.45).fillRoundedRect(x + 4, y + 6, w, h, 16);
  g.fillStyle(fill, 0.96).fillRoundedRect(x, y, w, h, 16);
  g.lineStyle(3, border, 1).strokeRoundedRect(x, y, w, h, 16);
  return g;
}
