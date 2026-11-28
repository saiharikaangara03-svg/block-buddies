import Phaser from 'phaser';
import {
  BALL_SPEED,
  COMBO_WINDOW_MS,
  DIFFICULTY,
  FORT_RIGHT,
  GROUND_Y,
  H,
  HERO_X,
  HUD_H,
  ICE_CSS,
  type Mode,
  NAVY,
  POWER,
  START_HEARTS,
  THROW_COOLDOWN,
  W,
  YELLOW_CSS,
} from '../config';
import { GOO_TYPES, gooKey, heroKey, powerKey, type PowerKind } from '../art';
import { music, sfx } from '../audio';
import { getHeroColor } from '../prefs';
import { makeFort, makeMuteButton, Scenery, setupCamera, txt, worldPoint } from '../ui';
import { WORLDS, worldForWave } from '../worlds';

type GooKind = 'walker' | 'flyer' | 'big' | 'splitter' | 'mini' | 'king';

interface Goo {
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  kind: GooKind;
  hp: number;
  maxHp: number;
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
  r: number; // how big it is, for hit checks
  giant: boolean; // giant balls go straight through goos
  hits: Set<Goo>; // goos this ball already hit (so a giant ball hits each goo once)
}

/** A power-up block floating in the air, waiting to be tapped or hit. */
interface Power {
  img: Phaser.GameObjects.Image;
  kind: PowerKind;
  life: number; // seconds left before it disappears
  baseY: number;
  t: number;
}

/** Power-ups that last a while (the heart is instant, so it's not here). */
type TimedPower = 'triple' | 'giant' | 'freeze';

type State = 'banner' | 'playing' | 'over';

const hex = (css: string) => Phaser.Display.Color.HexStringToColor(css).color;
const FROZEN_TINT = 0x5cc8ff;

/** Frozen goos turn icy blue ("screen" mode lightens them toward blue, like frost). */
function setFrozenLook(img: Phaser.GameObjects.Image, frozen: boolean): void {
  if (frozen) img.setTint(FROZEN_TINT).setTintMode(Phaser.TintModes.SCREEN);
  else img.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
}

const POWER_MESSAGES: Record<PowerKind, string> = {
  triple: 'TRIPLE SNOWBALLS!',
  giant: 'GIANT SNOWBALLS!',
  freeze: 'FREEZE!',
  heart: '+1 HEART!',
};

/** The game itself: throw snowballs, splat goos, protect the fort. */
export class GameScene extends Phaser.Scene {
  private scenery!: Scenery;
  private hero!: Phaser.GameObjects.Image;
  private fort!: Phaser.GameObjects.Container;
  private splatFx!: Phaser.GameObjects.Particles.ParticleEmitter;

  private goos: Goo[] = [];
  private balls: Ball[] = [];
  private powers: Power[] = [];

  private state: State = 'banner';
  private mode: Mode = 'easy';
  private wave = 0;
  private toSpawn = 0;
  private spawnGap = 1.5;
  private spawnTimer = 0;
  private cooldown = 0;
  private bossPending = false; // the boss arrives when the banner goes away
  private boss: Goo | null = null;

  private score = 0;
  private splats = 0;
  private hearts = START_HEARTS;
  private combo = 0;
  private lastHitAt = -99999;

  /** Seconds left on each timed power-up (0 = off). */
  private timers: Record<TimedPower, number> = { triple: 0, giant: 0, freeze: 0 };

  private scoreText!: Phaser.GameObjects.Text;
  private waveText!: Phaser.GameObjects.Text;
  private heartIcons: Phaser.GameObjects.Image[] = [];
  private powerIcons!: Record<TimedPower, Phaser.GameObjects.Image>;
  private powerBars!: Phaser.GameObjects.Graphics;
  private bossBar!: Phaser.GameObjects.Graphics;
  private bossLabel!: Phaser.GameObjects.Text;

  constructor() {
    super('Game');
  }

  /** The numbers for the mode being played (see DIFFICULTY in config.ts). */
  private get D() {
    return DIFFICULTY[this.mode];
  }

  /** Phaser reuses the scene object on "Play again", so reset everything here.
   *  `data.mode` comes from the button that started the game. */
  init(data?: { mode?: Mode }): void {
    this.mode = data?.mode === 'hard' ? 'hard' : 'easy';
    this.goos = [];
    this.balls = [];
    this.powers = [];
    this.heartIcons = [];
    this.state = 'banner';
    this.wave = 0;
    this.toSpawn = 0;
    this.spawnTimer = 0;
    this.cooldown = 0;
    this.bossPending = false;
    this.boss = null;
    this.score = 0;
    this.splats = 0;
    this.hearts = START_HEARTS;
    this.combo = 0;
    this.lastHitAt = -99999;
    this.timers = { triple: 0, giant: 0, freeze: 0 };
  }

  create(): void {
    setupCamera(this);
    this.scenery = new Scenery(this, 0);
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
      // Tapping right on a power-up grabs it instead of throwing.
      const power = this.powers.find((pw) => Phaser.Math.Distance.Between(x, y, pw.img.x, pw.img.y) < POWER.TAP_RADIUS);
      if (power) {
        this.collectPower(power);
        return;
      }
      this.throwAt(x, y);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => music.stop());
    music.start();
    this.startWave(1);
  }

  // ---------- HUD (score, wave, hearts, power-ups, boss bar) ----------

  private buildHud(): void {
    const bar = this.add.graphics().setDepth(50);
    bar.fillStyle(NAVY, 0.88).fillRect(0, 0, W, HUD_H);
    bar.fillStyle(0xffffff, 0.12).fillRect(0, HUD_H - 3, W, 3);

    this.scoreText = txt(this, 18, HUD_H / 2, 'SCORE 0', 22, YELLOW_CSS, { originX: 0, stroke: 0 }).setDepth(51);
    this.waveText = txt(this, W / 2, HUD_H / 2, 'WAVE 1', 22, this.mode === 'hard' ? '#ff9a9a' : ICE_CSS, { stroke: 0 }).setDepth(51);

    for (let i = 0; i < START_HEARTS; i++) {
      this.heartIcons.push(this.add.image(W - 160 + i * 30, HUD_H / 2, 'heart').setDepth(51));
    }
    makeMuteButton(this, W - 26, HUD_H / 2).setDepth(52);

    // active power-up icons (top-left, under the bar) with a shrinking timer bar each
    const icon = (k: TimedPower) => this.add.image(0, 0, powerKey(k)).setScale(0.5).setDepth(49).setVisible(false);
    this.powerIcons = { triple: icon('triple'), giant: icon('giant'), freeze: icon('freeze') };
    this.powerBars = this.add.graphics().setDepth(49);

    // boss health bar (top-middle), hidden until the King Goo shows up
    this.bossBar = this.add.graphics().setDepth(49);
    this.bossLabel = txt(this, W / 2, HUD_H + 12, 'KING GOO', 14, '#ffffff', { stroke: 4 }).setDepth(49).setVisible(false);
  }

  private setScore(points: number): void {
    this.score += points;
    this.scoreText.setText(`SCORE ${this.score}`);
    this.tweens.add({ targets: this.scoreText, scale: 1.25, duration: 90, yoyo: true });
  }

  private refreshHearts(): void {
    this.heartIcons.forEach((h, i) => h.setTexture(i < this.hearts ? 'heart' : 'heart-empty'));
  }

  private drawPowerHud(): void {
    this.powerBars.clear();
    let i = 0;
    for (const k of ['triple', 'giant', 'freeze'] as TimedPower[]) {
      const left = this.timers[k];
      const icon = this.powerIcons[k];
      if (left <= 0) {
        icon.setVisible(false);
        continue;
      }
      const x = 26 + i * 40;
      const y = HUD_H + 22;
      icon.setPosition(x, y).setVisible(true);
      // blink in the last 1.5 seconds so the player knows it's ending
      icon.setAlpha(left < 1.5 && Math.floor(left * 6) % 2 === 0 ? 0.4 : 1);
      const frac = left / POWER.DURATION[k];
      this.powerBars.fillStyle(NAVY, 0.8).fillRect(x - 15, y + 17, 30, 5);
      this.powerBars.fillStyle(0xffe14d, 1).fillRect(x - 14, y + 18, 28 * frac, 3);
      i++;
    }
  }

  private drawBossBar(): void {
    this.bossBar.clear();
    const b = this.boss;
    this.bossLabel.setVisible(!!b);
    if (!b) return;
    const bw = 240;
    const x = W / 2 - bw / 2;
    const y = HUD_H + 22;
    this.bossBar.fillStyle(NAVY, 0.9).fillRoundedRect(x - 3, y - 3, bw + 6, 16, 6);
    this.bossBar.fillStyle(0x5b2030, 1).fillRoundedRect(x, y, bw, 10, 4);
    this.bossBar.fillStyle(0xff3b5c, 1).fillRoundedRect(x, y, Math.max(4, (bw * b.hp) / b.maxHp), 10, 4);
    this.bossBar.fillStyle(0xffffff, 0.3).fillRect(x + 2, y + 1, Math.max(0, (bw * b.hp) / b.maxHp - 4), 3);
  }

  // ---------- waves and worlds ----------

  private isBossWave(n: number): boolean {
    return n % 5 === 0;
  }

  private startWave(n: number): void {
    this.wave = n;
    this.state = 'banner';
    const boss = this.isBossWave(n);
    const bossNum = n / 5;
    const D = this.D;
    if (boss) {
      // a boss wave: the King Goo plus a few helpers
      this.toSpawn = D.bossHelpers + bossNum;
      this.spawnGap = this.mode === 'hard' ? 1.8 : 2.6;
      this.bossPending = true;
    } else {
      this.toSpawn = D.goosBase + n * D.goosPerWave; // Easy: wave 1 = 6 goos, wave 2 = 8, ...
      this.spawnGap = Math.max(D.gapMin, D.gapStart - n * D.gapStep); // they come closer together each wave
    }
    this.spawnTimer = boss ? 2 : 0.3;
    this.waveText.setText(this.mode === 'hard' ? `WAVE ${n} · HARD` : `WAVE ${n}`);

    const title = boss ? 'BOSS WAVE!' : `WAVE ${n}!`;
    const banner = txt(this, W / 2, 190, title, 64, boss ? '#ff6b6b' : YELLOW_CSS, { stroke: 10, shadow: true }).setDepth(45);
    const hintText = n === 1 ? 'Tap anywhere to throw!' : boss ? 'The King Goo is coming!' : null;
    const hint = hintText ? txt(this, W / 2, 245, hintText, 24, '#ffffff', { stroke: 5 }).setDepth(45) : null;
    banner.setScale(0.2);
    if (boss) sfx.bossAppear();
    else sfx.wave();
    this.tweens.add({ targets: banner, scale: 1, duration: 450, ease: 'Back.easeOut' });
    this.time.delayedCall(1500, () => {
      this.tweens.add({ targets: [banner, hint].filter(Boolean), alpha: 0, y: '-=30', duration: 300, onComplete: () => {
        banner.destroy();
        hint?.destroy();
      } });
      if (this.state !== 'banner') return;
      this.state = 'playing';
      if (this.bossPending) {
        this.bossPending = false;
        this.spawnKing();
      }
    });
  }

  /** After a wave: either straight on to the next one, or travel to a new world first. */
  private nextWave(): void {
    const n = this.wave + 1;
    const world = worldForWave(n);
    if (world === this.scenery.world) {
      this.startWave(n);
      return;
    }
    // a bright flash, repaint the scenery behind it, then announce the new world
    sfx.newWorld();
    const flash = this.add.rectangle(0, 0, W, H, 0xffffff, 0).setOrigin(0).setDepth(44);
    this.tweens.add({
      targets: flash,
      fillAlpha: 1,
      duration: 350,
      yoyo: true,
      hold: 150,
      onYoyo: () => this.scenery.setWorld(world),
      onComplete: () => flash.destroy(),
    });
    const w = WORLDS[world];
    const name = txt(this, W / 2, 180, w.name.toUpperCase(), 54, w.banner, { stroke: 10, shadow: true }).setDepth(46);
    const sub = txt(this, W / 2, 232, `World ${world + 1}`, 26, '#ffffff', { stroke: 5 }).setDepth(46);
    name.setScale(0.2).setAlpha(0);
    sub.setAlpha(0);
    this.tweens.add({ targets: name, scale: 1, alpha: 1, duration: 450, delay: 400, ease: 'Back.easeOut' });
    this.tweens.add({ targets: sub, alpha: 1, duration: 300, delay: 600 });
    this.time.delayedCall(2300, () => {
      this.tweens.add({ targets: [name, sub], alpha: 0, duration: 300, onComplete: () => {
        name.destroy();
        sub.destroy();
      } });
      if (this.state !== 'over') this.startWave(n);
    });
  }

  private spawnGoo(forceKind?: GooKind, x = W + 40): void {
    const n = this.wave;
    const roll = Math.random();
    let kind: GooKind = forceKind ?? 'walker';
    const D = this.D;
    if (!forceKind) {
      if (n >= D.bigFrom && roll < 0.18) kind = 'big';
      else if (n >= D.splitterFrom && roll < 0.18 + D.splitterChance) kind = 'splitter';
      else if (n >= D.flyerFrom && roll < 0.55) kind = 'flyer';
    }

    const baseSpeed = D.speedBase + n * D.speedPerWave;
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
    } else if (kind === 'splitter') {
      key = gooKey('orange');
      colors = [hex(GOO_TYPES.orange.G), hex(GOO_TYPES.orange.L)];
      speed *= 0.9;
      points = 2;
    } else if (kind === 'mini') {
      // the two little pieces of a splitter: small and fast
      key = 'goo-mini';
      colors = [hex(GOO_TYPES.orange.G), hex(GOO_TYPES.orange.L)];
      speed *= 1.7;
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

    this.addGoo({ key, kind, hp, points, speed, baseY, colors, x });
  }

  /** The boss: big, slow, lots of hits. Every boss is a bit tougher than the last. */
  private spawnKing(): void {
    const bossNum = this.wave / 5;
    const hp = Math.round((POWER.BOSS_HP + (bossNum - 1) * POWER.BOSS_HP_STEP) * this.D.bossHpScale);
    this.boss = this.addGoo({
      key: 'king',
      kind: 'king',
      hp,
      points: 20 + bossNum * 10,
      speed: 20 + bossNum * 3,
      baseY: GROUND_Y,
      colors: [hex(GOO_TYPES.king.G), hex(GOO_TYPES.king.Y)],
      x: W + 70,
    });
    this.cameras.main.shake(400, 0.004);
  }

  private addGoo(o: { key: string; kind: GooKind; hp: number; points: number; speed: number; baseY: number; colors: number[]; x: number }): Goo {
    const img = this.add.image(o.x, o.baseY, o.key).setDepth(o.kind === 'king' ? 11 : 10);
    img.setOrigin(0.5, o.kind === 'flyer' ? 0.5 : 1);
    const shadowScale = o.kind === 'king' ? 2.4 : o.kind === 'big' ? 0.75 : 0.45;
    const shadow = this.add.image(img.x, GROUND_Y + 2, 'shadow').setScale(shadowScale).setDepth(9);
    shadow.setAlpha(o.kind === 'flyer' ? 0.5 : 1);
    if (this.timers.freeze > 0) setFrozenLook(img, true);

    const goo: Goo = {
      img,
      shadow,
      kind: o.kind,
      hp: o.hp,
      maxHp: o.hp,
      points: o.points,
      speed: o.speed,
      baseY: o.baseY,
      t: Math.random() * 3,
      radius: img.width * (o.kind === 'king' ? 0.4 : 0.45),
      scale: 1,
      colors: o.colors,
    };
    this.goos.push(goo);
    return goo;
  }

  /** Where to aim at a goo (its middle). */
  private centerY(g: Goo): number {
    return g.kind === 'flyer' ? g.img.y : g.img.y - g.img.displayHeight / 2;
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
    const angle = Math.atan2(dy, dx);

    const giant = this.timers.giant > 0;
    // triple: one straight at the tap, one a little up, one a little down
    const spread = this.timers.triple > 0 ? [-POWER.TRIPLE_SPREAD, 0, POWER.TRIPLE_SPREAD] : [0];
    for (const off of spread) {
      const a = angle + off;
      const img = this.add.image(hx, hy, 'snowball').setScale(giant ? 1.3 : 0.5).setDepth(15);
      this.balls.push({
        img,
        vx: Math.cos(a) * BALL_SPEED,
        vy: Math.sin(a) * BALL_SPEED,
        r: giant ? 20 : 7,
        giant,
        hits: new Set(),
      });
    }

    // little throw animation and an aim ring where they tapped
    this.tweens.add({ targets: this.hero, angle: { from: -12, to: 0 }, duration: 160, ease: 'Back.easeOut' });
    const ring = this.add.circle(tx, ty, 10).setStrokeStyle(3, 0xffffff).setDepth(16);
    this.tweens.add({ targets: ring, scale: 2, alpha: 0, duration: 280, onComplete: () => ring.destroy() });
    sfx.throw();
  }

  // ---------- power-ups ----------

  /** Maybe drop a power-up where a goo was splatted. */
  private maybeDropPower(x: number, y: number, always = false): void {
    if (!always && (this.powers.length >= POWER.MAX_ON_SCREEN || Math.random() > this.D.dropChance)) return;
    let kind: PowerKind;
    if (this.hearts < START_HEARTS && Math.random() < 0.25) kind = 'heart';
    else kind = Phaser.Utils.Array.GetRandom(['triple', 'giant', 'freeze'] as PowerKind[]);

    // float up to a comfy height that's easy to tap, and not too close to the fort
    const px = Phaser.Math.Clamp(x, HERO_X + 90, W - 40);
    const baseY = Phaser.Math.Clamp(y - 50, HUD_H + 70, GROUND_Y - 70);
    const img = this.add.image(x, y, powerKey(kind)).setDepth(20).setScale(0.15);
    this.tweens.add({ targets: img, x: px, y: baseY, scale: 0.7, duration: 450, ease: 'Back.easeOut' });
    this.powers.push({ img, kind, life: POWER.LIFETIME, baseY, t: 0 });
  }

  private collectPower(p: Power): void {
    this.powers = this.powers.filter((x) => x !== p);
    sfx.powerUp();

    if (p.kind === 'heart') {
      this.hearts = Math.min(START_HEARTS, this.hearts + 1);
      this.refreshHearts();
      const h = this.heartIcons[this.hearts - 1];
      if (h) this.tweens.add({ targets: h, scale: 1.7, duration: 150, yoyo: true });
    } else {
      this.timers[p.kind] = POWER.DURATION[p.kind];
      if (p.kind === 'freeze') {
        sfx.freeze();
        this.goos.forEach((g) => setFrozenLook(g.img, true));
      }
    }

    // sparkle, then the block zooms away
    this.splatFx.setParticleTint(0xffe14d);
    this.splatFx.explode(12, p.img.x, p.img.y);
    this.tweens.killTweensOf(p.img);
    this.tweens.add({ targets: p.img, scale: 1.2, alpha: 0, duration: 220, onComplete: () => p.img.destroy() });

    const msg = txt(this, W / 2, 140, POWER_MESSAGES[p.kind], 34, YELLOW_CSS, { stroke: 7 }).setDepth(46);
    msg.setScale(0.4);
    this.tweens.add({ targets: msg, scale: 1, duration: 220, ease: 'Back.easeOut' });
    this.tweens.add({ targets: msg, alpha: 0, y: 120, delay: 700, duration: 300, onComplete: () => msg.destroy() });
  }

  private updatePowers(dt: number): void {
    for (const p of [...this.powers]) {
      p.t += dt;
      p.life -= dt;
      if (p.t > 0.45) p.img.y = p.baseY + Math.sin(p.t * 3) * 5; // gentle bob after it lands
      p.img.angle = Math.sin(p.t * 2) * 8;
      if (p.life < 2) p.img.setAlpha(Math.floor(p.life * 6) % 2 ? 0.35 : 1); // blink: "grab me soon!"
      if (p.life <= 0) {
        this.powers = this.powers.filter((x) => x !== p);
        this.tweens.add({ targets: p.img, alpha: 0, scale: 0.15, duration: 200, onComplete: () => p.img.destroy() });
      }
    }

    for (const k of ['triple', 'giant', 'freeze'] as TimedPower[]) {
      if (this.timers[k] <= 0) continue;
      this.timers[k] = Math.max(0, this.timers[k] - dt);
      if (k === 'freeze' && this.timers.freeze === 0) this.goos.forEach((g) => setFrozenLook(g.img, false));
    }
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
    this.updatePowers(dt);
    const frozen = this.timers.freeze > 0;

    // spawn (paused while everything is frozen)
    if (this.state === 'playing' && this.toSpawn > 0 && !frozen) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnGoo();
        this.toSpawn--;
        // Hard mode: sometimes a second goo comes right behind the first
        if (this.toSpawn > 0 && Math.random() < this.D.pairChance) {
          this.spawnGoo(undefined, W + 40 + Phaser.Math.Between(50, 90));
          this.toSpawn--;
        }
        this.spawnTimer = this.spawnGap * Phaser.Math.FloatBetween(0.7, 1.3);
      }
    }

    // move goos
    for (const g of [...this.goos]) {
      if (frozen) continue;
      g.t += dt;
      g.img.x -= g.speed * dt;
      g.shadow.x = g.img.x;
      if (g.kind === 'flyer') {
        g.img.y = g.baseY + Math.sin(g.t * 3) * 18;
        g.img.angle = Math.sin(g.t * 6) * 6;
      } else {
        // hop: up and down, squashing when it lands
        const fast = g.kind === 'king' ? 2.2 : g.kind === 'big' ? 3.5 : g.kind === 'mini' ? 8 : 5;
        const s = Math.abs(Math.sin(g.t * fast));
        g.img.y = GROUND_Y - s * (g.kind === 'king' ? 8 : g.kind === 'big' ? 10 : g.kind === 'mini' ? 9 : 14);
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

      if (b.img.x > W + 30 || b.img.y < HUD_H - 10 || b.img.y > H) {
        this.removeBall(b);
        continue;
      }
      if (b.img.y > GROUND_Y + 4) {
        this.splatFx.setParticleTint(0xffffff);
        this.splatFx.explode(b.giant ? 14 : 6, b.img.x, GROUND_Y);
        this.removeBall(b);
        continue;
      }

      // a snowball flying through a power-up grabs it too
      const power = this.powers.find((p) => Phaser.Math.Distance.Between(b.img.x, b.img.y, p.img.x, p.img.y) < b.r + 16);
      if (power) this.collectPower(power);

      const hits = this.goos.filter(
        (g) => !b.hits.has(g) && Phaser.Math.Distance.Between(b.img.x, b.img.y, g.img.x, this.centerY(g)) < g.radius + b.r,
      );
      if (hits.length === 0) continue;
      if (b.giant) {
        // giant snowballs smash through everything in their way
        hits.forEach((g) => {
          b.hits.add(g);
          this.hitGoo(g, time, 3);
        });
      } else {
        this.removeBall(b);
        this.hitGoo(hits[0], time, 1);
      }
    }

    // combo runs out if there's a pause between hits
    if (this.combo > 0 && time - this.lastHitAt > COMBO_WINDOW_MS) this.combo = 0;

    this.drawPowerHud();
    this.drawBossBar();

    // wave cleared?
    if (this.state === 'playing' && this.toSpawn === 0 && this.goos.length === 0 && !this.bossPending) {
      this.state = 'banner';
      const clear = txt(this, W / 2, 200, 'Wave cleared!', 40, '#9df0e5', { stroke: 8 }).setDepth(45);
      this.tweens.add({ targets: clear, y: 170, alpha: 0, delay: 700, duration: 400, onComplete: () => clear.destroy() });
      this.time.delayedCall(1200, () => this.nextWave());
    }
  }

  private removeBall(b: Ball): void {
    b.img.destroy();
    this.balls = this.balls.filter((x) => x !== b);
  }

  private removeGoo(g: Goo): void {
    this.goos = this.goos.filter((x) => x !== g);
    g.shadow.destroy();
    if (g === this.boss) this.boss = null;
  }

  private hitGoo(g: Goo, time: number, damage: number): void {
    g.hp = Math.max(0, g.hp - damage);
    const cy = this.centerY(g);

    if (g.hp > 0) {
      if (g.kind === 'king') {
        this.hitKing(g, cy);
        return;
      }
      // big goo: wobble and shrink a bit, needs one more hit
      sfx.bonk();
      g.scale = 0.8;
      g.speed *= 0.8;
      this.splatFx.setParticleTint(g.colors[0]);
      this.splatFx.explode(8, g.img.x, cy);
      this.tweens.add({ targets: g.img, angle: { from: -15, to: 0 }, duration: 250, ease: 'Back.easeOut' });
      return;
    }

    if (g.kind === 'king') {
      this.kingDefeated(g, cy);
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
      const c = txt(this, W / 2, 112, `COMBO x${this.combo}!`, 34, '#ff8cd9', { stroke: 7 }).setDepth(46);
      c.setScale(0.4);
      this.tweens.add({ targets: c, scale: 1, duration: 200, ease: 'Back.easeOut' });
      this.tweens.add({ targets: c, alpha: 0, delay: 500, duration: 300, onComplete: () => c.destroy() });
    }

    this.removeGoo(g);
    if (g.kind === 'splitter') {
      // crack! two little goos pop out — one where it was, one a bit behind
      this.spawnGoo('mini', g.img.x);
      this.spawnGoo('mini', g.img.x + 34);
      sfx.bonk();
    }
    this.maybeDropPower(g.img.x, cy);
    this.tweens.add({
      targets: g.img,
      scaleX: g.scale * 1.6,
      scaleY: g.scale * 0.2,
      alpha: 0,
      duration: 160,
      onComplete: () => g.img.destroy(),
    });
  }

  /** The King Goo got hit but is still standing: wobble, get pushed back, sometimes split. */
  private hitKing(g: Goo, cy: number): void {
    sfx.bossHit();
    this.splatFx.setParticleTint(g.colors[0]);
    this.splatFx.explode(10, g.img.x - 30, cy);
    g.img.x = Math.min(g.img.x + 8, W + 40); // knocked back a little
    this.tweens.add({ targets: g.img, angle: { from: -8, to: 0 }, duration: 220, ease: 'Back.easeOut' });
    this.setScore(1);

    // every few hits a little goo splits off
    if ((g.maxHp - g.hp) % POWER.BOSS_SPLIT_EVERY === 0) {
      this.spawnGoo('walker', g.img.x - 40);
    }
  }

  private kingDefeated(g: Goo, cy: number): void {
    this.removeGoo(g);
    this.splats++;
    this.setScore(g.points);
    sfx.bossDefeated();
    this.cameras.main.shake(500, 0.01);
    for (const c of [...g.colors, 0xffffff, g.colors[0]]) {
      this.splatFx.setParticleTint(c);
      this.splatFx.explode(24, g.img.x + Phaser.Math.Between(-30, 30), cy + Phaser.Math.Between(-30, 30));
    }
    this.tweens.add({
      targets: g.img,
      scaleX: 1.8,
      scaleY: 0.1,
      alpha: 0,
      duration: 350,
      onComplete: () => g.img.destroy(),
    });

    const msg = txt(this, W / 2, 170, 'KING GOO SPLATTED!', 46, YELLOW_CSS, { stroke: 9, shadow: true }).setDepth(46);
    const pts = txt(this, W / 2, 220, `+${g.points}`, 32, '#ffffff', { stroke: 6 }).setDepth(46);
    msg.setScale(0.3);
    this.tweens.add({ targets: msg, scale: 1, duration: 400, ease: 'Back.easeOut' });
    this.tweens.add({ targets: [msg, pts], alpha: 0, delay: 1400, duration: 400, onComplete: () => {
      msg.destroy();
      pts.destroy();
    } });

    this.maybeDropPower(g.img.x, cy, true); // a reward for beating the boss
  }

  private gooReachedFort(g: Goo): void {
    if (this.state === 'over') return; // two goos arriving together can't end the game twice
    const cy = this.centerY(g);
    this.splatFx.setParticleTint(g.colors[0]);
    this.splatFx.explode(16, g.img.x, cy);

    if (g.kind === 'king') {
      // the King bonks the fort and bounces back to the far side — he doesn't give up!
      g.img.x = W - 60;
      g.shadow.x = g.img.x;
      g.t = 0;
      const msg = txt(this, W / 2, 150, 'BONK! He bounced back!', 30, '#ffffff', { stroke: 6 }).setDepth(46);
      this.tweens.add({ targets: msg, alpha: 0, delay: 900, duration: 300, onComplete: () => msg.destroy() });
    } else {
      this.removeGoo(g);
      g.img.destroy();
    }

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
    for (const p of this.powers) p.img.destroy();
    this.powers = [];
    for (const g of this.goos) {
      this.tweens.add({ targets: [g.img, g.shadow], alpha: 0, duration: 400 });
    }
    this.boss = null;
    this.drawBossBar();
    this.timers = { triple: 0, giant: 0, freeze: 0 };
    this.drawPowerHud();

    const msg = txt(this, W / 2, 190, 'Oh no! The goo got in!', 44, '#ffffff', { stroke: 9, shadow: true }).setDepth(47);
    msg.setScale(0.3);
    this.tweens.add({ targets: msg, scale: 1, duration: 400, ease: 'Back.easeOut' });

    this.time.delayedCall(1900, () => {
      this.scene.start('GameOver', { score: this.score, splats: this.splats, wave: this.wave, mode: this.mode });
    });
  }
}
