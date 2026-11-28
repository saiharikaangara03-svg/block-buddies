import Phaser from 'phaser';
import {
  BALL_SPEED,
  COMBO_WINDOW_MS,
  FORT_RIGHT,
  GROUND_Y,
  H,
  HERO_X,
  HUD_H,
  ICE_CSS,
  NAVY,
  START_HEARTS,
  THROW_COOLDOWN,
  W,
  YELLOW_CSS,
} from '../config';
import { GOO_TYPES, gooKey, heroKey } from '../art';
import { music, sfx } from '../audio';
import { getHeroColor } from '../prefs';
import { makeFort, makeMuteButton, Scenery, setupCamera, txt, worldPoint } from '../ui';

type GooKind = 'walker' | 'flyer' | 'big';

interface Goo {
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  kind: GooKind;
  hp: number;
  points: number;
  speed: number;
  baseY: number; // for flyers: the height they float around
  t: number; // own clock, for bouncing
  radius: number;
  scale: number;
  colors: number[];
}

interface Ball {
  img: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
}

type State = 'banner' | 'playing' | 'over';

const hex = (css: string) => Phaser.Display.Color.HexStringToColor(css).color;

/** The game itself: throw snowballs, splat goos, protect the fort. */
export class GameScene extends Phaser.Scene {
  private scenery!: Scenery;
  private hero!: Phaser.GameObjects.Image;
  private fort!: Phaser.GameObjects.Container;
  private splatFx!: Phaser.GameObjects.Particles.ParticleEmitter;

  private goos: Goo[] = [];
  private balls: Ball[] = [];

  private state: State = 'banner';
  private wave = 0;
  private toSpawn = 0;
  private spawnGap = 1.5;
  private spawnTimer = 0;
  private cooldown = 0;

  private score = 0;
  private splats = 0;
  private hearts = START_HEARTS;
  private combo = 0;
  private lastHitAt = -99999;

  private scoreText!: Phaser.GameObjects.Text;
  private waveText!: Phaser.GameObjects.Text;
  private heartIcons: Phaser.GameObjects.Image[] = [];

  constructor() {
    super('Game');
  }

  /** Phaser reuses the scene object on "Play again", so reset everything here. */
  init(): void {
    this.goos = [];
    this.balls = [];
    this.heartIcons = [];
    this.state = 'banner';
    this.wave = 0;
    this.toSpawn = 0;
    this.spawnTimer = 0;
    this.cooldown = 0;
    this.score = 0;
    this.splats = 0;
    this.hearts = START_HEARTS;
    this.combo = 0;
    this.lastHitAt = -99999;
  }

  create(): void {
    setupCamera(this);
    this.scenery = new Scenery(this);
    this.fort = makeFort(this);

    this.hero = this.add.image(HERO_X, GROUND_Y, heroKey(getHeroColor())).setOrigin(0.5, 1).setDepth(12);
    this.tweens.add({ targets: this.hero, scaleY: 0.96, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // One particle emitter, reused for every splat (cheaper than making new ones).
    this.splatFx = this.add
      .particles(0, 0, 'px', {
        speed: { min: 90, max: 280 },
        angle: { min: 200, max: 340 },
        gravityY: 520,
        lifespan: { min: 450, max: 800 },
        scale: { start: 1.3, end: 0 },
        rotate: { min: 0, max: 360 },
        emitting: false,
      })
      .setDepth(30);

    this.buildHud();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const { x, y } = worldPoint(this, p);
      if (y < HUD_H) return;
      this.throwAt(x, y);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => music.stop());
    music.start();
    this.startWave(1);
  }

  // ---------- HUD (score, wave, hearts) ----------

  private buildHud(): void {
    const bar = this.add.graphics().setDepth(50);
    bar.fillStyle(NAVY, 0.88).fillRect(0, 0, W, HUD_H);
    bar.fillStyle(0xffffff, 0.12).fillRect(0, HUD_H - 3, W, 3);

    this.scoreText = txt(this, 18, HUD_H / 2, 'SCORE 0', 22, YELLOW_CSS, { originX: 0, stroke: 0 }).setDepth(51);
    this.waveText = txt(this, W / 2, HUD_H / 2, 'WAVE 1', 22, ICE_CSS, { stroke: 0 }).setDepth(51);

    for (let i = 0; i < START_HEARTS; i++) {
      this.heartIcons.push(this.add.image(W - 160 + i * 30, HUD_H / 2, 'heart').setDepth(51));
    }
    makeMuteButton(this, W - 26, HUD_H / 2).setDepth(52);
  }

  private setScore(points: number): void {
    this.score += points;
    this.scoreText.setText(`SCORE ${this.score}`);
    this.tweens.add({ targets: this.scoreText, scale: 1.25, duration: 90, yoyo: true });
  }

  private refreshHearts(): void {
    this.heartIcons.forEach((h, i) => h.setTexture(i < this.hearts ? 'heart' : 'heart-empty'));
  }

  // ---------- waves ----------

  private startWave(n: number): void {
    this.wave = n;
    this.state = 'banner';
    this.toSpawn = 4 + n * 2; // wave 1 = 6 goos, wave 2 = 8, ...
    this.spawnGap = Math.max(0.55, 1.7 - n * 0.13); // they come a bit closer together each wave
    this.spawnTimer = 0.3;
    this.waveText.setText(`WAVE ${n}`);

    const banner = txt(this, W / 2, 190, `WAVE ${n}!`, 64, YELLOW_CSS, { stroke: 10, shadow: true }).setDepth(45);
    const hint = n === 1 ? txt(this, W / 2, 245, 'Tap anywhere to throw!', 24, '#ffffff', { stroke: 5 }).setDepth(45) : null;
    banner.setScale(0.2);
    sfx.wave();
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut' });
    this.time.delayedCall(1500, () => {
      this.tweens.add({ targets: [banner, hint].filter(Boolean), alpha: 0, y: '-=30', duration: 300, onComplete: () => {
        banner.destroy();
        hint?.destroy();
      } });
      if (this.state === 'banner') this.state = 'playing';
    });
  }

  private spawnGoo(): void {
    const n = this.wave;
    const roll = Math.random();
    let kind: GooKind = 'walker';
    if (n >= 3 && roll < 0.2) kind = 'big';
    else if (n >= 2 && roll < 0.5) kind = 'flyer';

    const baseSpeed = 46 + n * 7;
    let key: string;
    let colors: number[];
    let speed = baseSpeed * Phaser.Math.FloatBetween(0.85, 1.15);
    let hp = 1;
    let points = 1;
    let baseY = GROUND_Y;

    if (kind === 'big') {
      key = gooKey('lime', true);
      colors = [hex(GOO_TYPES.lime.G), hex(GOO_TYPES.lime.L)];
      speed *= 0.65;
      hp = 2;
      points = 3;
    } else if (kind === 'flyer') {
      key = gooKey('teal');
      colors = [hex(GOO_TYPES.teal.G), hex(GOO_TYPES.teal.L)];
      speed *= 1.1;
      points = 2;
      baseY = Phaser.Math.Between(140, 280);
    } else {
      const type = Math.random() < 0.5 ? 'purple' : 'pink';
      key = gooKey(type);
      colors = [hex(GOO_TYPES[type].G), hex(GOO_TYPES[type].L)];
    }

    const img = this.add.image(W + 40, baseY, key).setDepth(10);
    img.setOrigin(0.5, kind === 'flyer' ? 0.5 : 1);
    const shadow = this.add.image(img.x, GROUND_Y + 2, 'shadow').setScale(kind === 'big' ? 0.75 : 0.45).setDepth(9);
    shadow.setAlpha(kind === 'flyer' ? 0.5 : 1);

    this.goos.push({
      img,
      shadow,
      kind,
      hp,
      points,
      speed,
      baseY,
      t: Math.random() * 3,
      radius: img.width * 0.45,
      scale: 1,
      colors,
    });
  }

  // ---------- throwing ----------

  private throwAt(tx: number, ty: number): void {
    if (this.state === 'over' || this.cooldown > 0) return;
    this.cooldown = THROW_COOLDOWN;

    const hx = this.hero.x + 18;
    const hy = this.hero.y - 52;
    // always throw forward, even if the tap is behind the hero
    const dx = Math.max(tx - hx, 30);
    const dy = ty - hy;
    const len = Math.hypot(dx, dy) || 1;

    const img = this.add.image(hx, hy, 'snowball').setScale(0.5).setDepth(15);
    this.balls.push({ img, vx: (dx / len) * BALL_SPEED, vy: (dy / len) * BALL_SPEED });

    // little throw animation and an aim ring where they tapped
    this.tweens.add({ targets: this.hero, angle: { from: -12, to: 0 }, duration: 160, ease: 'Back.easeOut' });
    const ring = this.add.circle(tx, ty, 10).setStrokeStyle(3, 0xffffff).setDepth(16);
    this.tweens.add({ targets: ring, scale: 2, alpha: 0, duration: 280, onComplete: () => ring.destroy() });
    sfx.throw();
  }

  // ---------- the game loop ----------
  // Phaser calls update() about 60 times a second. `delta` is how many ms
  // passed since last time; we move things by speed × time so the game runs
  // at the same speed on a fast iPad and a slower phone.

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.scenery.update(dt);
    if (this.state === 'over') return;

    this.cooldown = Math.max(0, this.cooldown - dt);

    // spawn
    if (this.state === 'playing' && this.toSpawn > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnGoo();
        this.toSpawn--;
        this.spawnTimer = this.spawnGap * Phaser.Math.FloatBetween(0.7, 1.3);
      }
    }

    // move goos
    for (const g of [...this.goos]) {
      g.t += dt;
      g.img.x -= g.speed * dt;
      g.shadow.x = g.img.x;
      if (g.kind === 'flyer') {
        g.img.y = g.baseY + Math.sin(g.t * 3) * 18;
        g.img.angle = Math.sin(g.t * 6) * 6;
      } else {
        // hop: up and down, squashing when it lands
        const s = Math.abs(Math.sin(g.t * (g.kind === 'big' ? 3.5 : 5)));
        g.img.y = GROUND_Y - s * (g.kind === 'big' ? 10 : 14);
        const squash = (1 - s) * 0.12;
        g.img.setScale(g.scale * (1 + squash), g.scale * (1 - squash));
        g.shadow.setAlpha(0.6 + (1 - s) * 0.4);
      }
      if (g.img.x - g.radius < FORT_RIGHT) this.gooReachedFort(g);
    }

    // move snowballs and check hits
    for (const b of [...this.balls]) {
      b.img.x += b.vx * dt;
      b.img.y += b.vy * dt;
      b.img.angle += 600 * dt;

      if (b.img.x > W + 20 || b.img.y < HUD_H - 10 || b.img.y > H) {
        this.removeBall(b);
        continue;
      }
      if (b.img.y > GROUND_Y + 4) {
        this.splatFx.setParticleTint(0xffffff);
        this.splatFx.explode(6, b.img.x, GROUND_Y);
        this.removeBall(b);
        continue;
      }
      const hit = this.goos.find((g) => {
        const cy = g.kind === 'flyer' ? g.img.y : g.img.y - g.img.displayHeight / 2;
        return Phaser.Math.Distance.Between(b.img.x, b.img.y, g.img.x, cy) < g.radius + 7;
      });
      if (hit) {
        this.removeBall(b);
        this.hitGoo(hit, time);
      }
    }

    // combo runs out if there's a pause between hits
    if (this.combo > 0 && time - this.lastHitAt > COMBO_WINDOW_MS) this.combo = 0;

    // wave cleared?
    if (this.state === 'playing' && this.toSpawn === 0 && this.goos.length === 0) {
      this.state = 'banner';
      const clear = txt(this, W / 2, 200, 'Wave cleared!', 40, '#9df0e5', { stroke: 8 }).setDepth(45);
      this.tweens.add({ targets: clear, y: 170, alpha: 0, delay: 700, duration: 400, onComplete: () => clear.destroy() });
      this.time.delayedCall(1200, () => this.startWave(this.wave + 1));
    }
  }

  private removeBall(b: Ball): void {
    b.img.destroy();
    this.balls = this.balls.filter((x) => x !== b);
  }

  private removeGoo(g: Goo): void {
    this.goos = this.goos.filter((x) => x !== g);
    g.shadow.destroy();
  }

  private hitGoo(g: Goo, time: number): void {
    g.hp--;
    const cy = g.kind === 'flyer' ? g.img.y : g.img.y - g.img.displayHeight / 2;

    if (g.hp > 0) {
      // big goo: wobble and shrink a bit, needs one more hit
      sfx.bonk();
      g.scale = 0.8;
      g.speed *= 0.8;
      this.splatFx.setParticleTint(g.colors[0]);
      this.splatFx.explode(8, g.img.x, cy);
      this.tweens.add({ targets: g.img, angle: { from: -15, to: 0 }, duration: 250, ease: 'Back.easeOut' });
      return;
    }

    // combo: hits close together give a bonus point each
    this.combo = time - this.lastHitAt < COMBO_WINDOW_MS ? this.combo + 1 : 1;
    this.lastHitAt = time;
    const bonus = this.combo >= 3 ? 1 : 0;
    const pts = g.points + bonus;
    this.splats++;
    this.setScore(pts);
    sfx.splat();

    // splash of goo-coloured confetti
    this.splatFx.setParticleTint(g.colors[0]);
    this.splatFx.explode(14, g.img.x, cy);
    this.splatFx.setParticleTint(g.colors[1]);
    this.splatFx.explode(8, g.img.x, cy);
    this.splatFx.setParticleTint(0xffffff);
    this.splatFx.explode(6, g.img.x, cy);

    const pop = txt(this, g.img.x, cy - 20, `+${pts}`, 24, YELLOW_CSS, { stroke: 5 }).setDepth(46);
    this.tweens.add({ targets: pop, y: cy - 60, alpha: 0, duration: 700, ease: 'Quad.easeOut', onComplete: () => pop.destroy() });

    if (this.combo >= 3) {
      sfx.combo(this.combo);
      const c = txt(this, W / 2, 92, `COMBO x${this.combo}!`, 34, '#ff8cd9', { stroke: 7 }).setDepth(46);
      c.setScale(0.4);
      this.tweens.add({ targets: c, scale: 1, duration: 200, ease: 'Back.easeOut' });
      this.tweens.add({ targets: c, alpha: 0, delay: 500, duration: 300, onComplete: () => c.destroy() });
    }

    this.removeGoo(g);
    this.tweens.add({
      targets: g.img,
      scaleX: g.scale * 1.6,
      scaleY: g.scale * 0.2,
      alpha: 0,
      duration: 160,
      onComplete: () => g.img.destroy(),
    });
  }

  private gooReachedFort(g: Goo): void {
    if (this.state === 'over') return; // two goos arriving together can't end the game twice
    this.removeGoo(g);
    const cy = g.kind === 'flyer' ? g.img.y : g.img.y - g.img.displayHeight / 2;
    this.splatFx.setParticleTint(g.colors[0]);
    this.splatFx.explode(16, g.img.x, cy);
    g.img.destroy();

    this.hearts--;
    this.refreshHearts();
    sfx.hurt();
    this.cameras.main.shake(220, 0.006);

    // flash the fort red for a moment
    const flash = this.add.rectangle(10, 160, 130, 220, 0xff3b5c, 0.45).setOrigin(0).setDepth(6);
    this.tweens.add({ targets: flash, alpha: 0, duration: 400, onComplete: () => flash.destroy() });
    this.tweens.add({ targets: this.fort, x: this.fort.x + 4, duration: 50, yoyo: true, repeat: 3 });

    const lost = this.heartIcons[this.hearts];
    if (lost) this.tweens.add({ targets: lost, scale: 1.6, duration: 120, yoyo: true });

    if (this.hearts <= 0) this.endGame();
  }

  private endGame(): void {
    this.state = 'over';
    music.stop();
    sfx.gameOver();

    for (const b of this.balls) b.img.destroy();
    this.balls = [];
    for (const g of this.goos) {
      this.tweens.add({ targets: [g.img, g.shadow], alpha: 0, duration: 400 });
    }

    const msg = txt(this, W / 2, 190, 'Oh no! The goo got in!', 44, '#ffffff', { stroke: 9, shadow: true }).setDepth(47);
    msg.setScale(0.3);
    this.tweens.add({ targets: msg, scale: 1, duration: 400, ease: 'Back.easeOut' });

    this.time.delayedCall(1900, () => {
      this.scene.start('GameOver', { score: this.score, splats: this.splats, wave: this.wave });
    });
  }
}
