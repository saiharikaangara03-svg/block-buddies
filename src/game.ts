// The rules of the game: waves, goos, snowballs, helpers, bosses, score.
//
// main.ts calls step(dt) about 60 times a second; dt is how many seconds
// passed. Everything moves by speed × dt, so the game runs at the same speed on
// a fast iPad and a slow phone. stage.ts draws it, hud.ts shows the numbers.

import * as THREE from 'three';
import {
  COMBO_WINDOW, DIFFICULTY, FORT_Z, type GameId, GOO_INFO, type GooKind, LANES, LATE_WAVE, MAX_HEARTS, type Mode, POWER, SPAWN_Z, START_HEARTS, THROW, WALL_TOP,
} from './config';
import { music, sfx } from './audio';
import type { Hud } from './hud';
import {
  GOO_COLORS, type GooLook, type GooModel, type Hero, makeBall, makeCrate, makeGoo, makeHero, makeIceBlock, makeKing, makeLob, makeMound, makePower,
  makeHouse, makePup, makeShard, makeSnowman, type PowerKind, type Pup,
} from './models';
import { getSaved } from './prefs';
import { pathX, type Stage } from './stage';
import { UPGRADES, type Upgrade, type UpgradeId } from './upgrades';
import { WORLDS, worldForWave } from './worlds';

const V = THREE.Vector3;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const clamp = THREE.MathUtils.clamp;

/** Anything a snowball can hit. */
interface Target {
  type: 'goo' | 'lob' | 'shard' | 'crate' | 'power';
  root: THREE.Object3D;
  c: THREE.Vector3; // its middle
  r: number; // how big it is, for hit checks
  alive: boolean;
}

export interface Goo extends Target {
  type: 'goo';
  kind: GooKind;
  model: GooModel;
  hp: number;
  maxHp: number;
  points: number;
  speed: number;
  lane: number;
  side: number; // how far off the middle of the path
  z: number;
  fly: number; // flying height, 0 = walks
  hop: number; // hops per second-ish
  hopH: number;
  size: number;
  t: number;
  slow: number; // seconds of frosty slowness left
  wobble: number; // hit reaction, fades to 0
  bare: number; // the bucket falls off when hp gets down to this
  under: boolean; // digging: can't be hit
  digAt: number; // where a digger pops up
  mound?: THREE.Object3D;
  colors: [number, number, number];
}

interface King extends Goo {
  id: number;
  lobIn: number;
  digIn: number;
  shieldIn: number;
  calledAt: number; // health the last time he called for help
  shards: Target[];
}

interface Lob extends Target { type: 'lob'; from: THREE.Vector3; to: THREE.Vector3; s: number }
interface Power extends Target { type: 'power'; kind: FortPower; life: number; t: number }
interface Crate extends Target { type: 'crate' }

interface Ball {
  m: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  s: number; // 0 = just thrown, 1 = landed
  dur: number;
  arc: number;
  r: number;
  giant: boolean;
  prey: Target | null;
  hits: Set<Target>;
}

interface Ice { m: THREE.Mesh; hp: number; max: number; x: number }
type TimedPower = 'triple' | 'giant' | 'freeze';
type State = 'idle' | 'banner' | 'playing' | 'clear' | 'choose' | 'over';
type Entry = { kind: GooKind; gap: number; lane?: number; side?: number; back?: number };

const LOOK: Record<Exclude<GooKind, 'king'>, GooLook> = {
  walker: 'purple', flyer: 'teal', big: 'lime', splitter: 'orange', bomb: 'bomb', helmet: 'steel', digger: 'brown', golden: 'gold', mini: 'mini',
};
/** hits needed, points, speed ×, size ×, hop speed, hop height */
const STATS: Record<Exclude<GooKind, 'king'>, [number, number, number, number, number, number]> = {
  walker: [1, 1, 1, 1, 5, 0.5],
  flyer: [1, 2, 1.1, 0.9, 0, 0],
  big: [3, 3, 0.68, 1.75, 3.4, 0.35],
  splitter: [1, 2, 0.9, 1.1, 5, 0.5],
  bomb: [1, 2, 0.95, 1.05, 5, 0.5],
  helmet: [2, 2, 0.9, 1.05, 4.5, 0.4],
  digger: [1, 3, 1.15, 1, 5, 0.5],
  golden: [1, 10, 1, 0.95, 7, 0.9],
  mini: [1, 1, 1.45, 0.62, 8, 0.4],
};

const ICE_Z = -8;
/** The gems this game uses (star and magnet belong to Goo Run). */
type FortPower = Exclude<PowerKind, 'star' | 'magnet'>;
const POWER_MSG: Record<FortPower, string> = { triple: 'TRIPLE SNOW!', giant: 'GIANT SNOW!', freeze: 'FREEZE!', heart: '+1 HEART!' };

export interface Result { game: GameId; score: number; mode: Mode; summary: string; level?: number; leader?: number }

export class Game {
  state: State = 'idle';
  mode: Mode = 'easy';
  wave = 0;
  score = 0;
  splats = 0;
  hearts = START_HEARTS;
  charge = 0;
  goos: Goo[] = [];
  crates: Crate[] = [];
  powers: Power[] = [];
  king: King | null = null;
  onOver: (r: Result) => void = () => {};
  /** Upgrade levels. 0 = not picked yet. */
  lv!: Record<UpgradeId, number>;

  private stage: Stage;
  private hud: Hud;
  readonly layer = new THREE.Group();
  private hero!: Hero;
  private heroX = 0;
  private heroWant = 0;
  private swing = 0;
  private t = 0;

  private balls: Ball[] = [];
  private lobs: Lob[] = [];
  private ice: Ice[] = [];
  private snowmen: { g: THREE.Group; wait: number }[] = [];
  private pup: { m: Pup; x: number; z: number; prey: Goo | null; wait: number } | null = null;
  private rollers: { m: THREE.Mesh; z: number; hits: Set<Goo> }[] = [];
  private iceCube: THREE.InstancedMesh;

  private queue: Entry[] = [];
  private queueWait = 0;
  private waveTotal = 1;
  private waveDone = 0;
  private met = new Set<GooKind>();
  private cooldown = 0;
  private combo = 0;
  private comboLeft = 0;
  private timers: Record<TimedPower, number> = { triple: 0, giant: 0, freeze: 0 };
  private tasks: { in: number; run: () => void }[] = [];

  /** Finger (or mouse) position while it's held down. */
  private aim: { x: number; y: number } | null = null;
  private tap: { x: number; y: number } | null = null;

  constructor(stage: Stage, hud: Hud) {
    this.stage = stage;
    this.hud = hud;
    stage.scene.add(this.layer);
    this.iceCube = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.9, 1.7, 1.7),
      new THREE.MeshPhongMaterial({ color: 0x9fe3ff, transparent: true, opacity: 0.5, shininess: 100, specular: 0xffffff, depthWrite: false }),
      60,
    );
    this.iceCube.frustumCulled = false;
    this.iceCube.count = 0;
    stage.scene.add(this.iceCube);
  }

  private get D() {
    return DIFFICULTY[this.mode];
  }

  private get waveLabel(): string {
    return `WAVE ${this.wave}${this.mode === 'hard' ? ' HARD' : ''}`;
  }

  private after(seconds: number, run: () => void): void {
    this.tasks.push({ in: seconds, run });
  }

  // ---------- start and stop ----------

  /** The title screen: hero on the wall, goos dancing in front. */
  showTitle(color: string): void {
    this.reset(color);
    this.state = 'idle';
    this.stage.setWorld(0);
    this.hero.root.rotation.y = Math.PI;
    const cast: [GooLook, number, number, number][] = [['purple', -3.6, -2.6, 1], ['bomb', 3.7, -2.8, 1], ['lime', 6.7, -2.6, 1.6], ['steel', -6.3, -3, 1.1], ['teal', -9.2, -2.4, 1]];
    cast.forEach(([look, x, z, s], i) => {
      const model = makeGoo(look);
      model.body.scale.setScalar(s);
      model.body.position.set(x, 0, z);
      model.body.rotation.y = Math.PI;
      model.body.userData = { i, s };
      this.layer.add(model.body);
    });
    this.showTown();
  }

  /** Buddy Town: every goo you ever brought home, and a house for every 10. */
  private showTown(): void {
    const saved = getSaved();
    const looks: GooLook[] = ['purple', 'orange', 'pink', 'mini', 'gold', 'lime'];
    for (let i = 0; i < Math.min(16, saved); i++) {
      const model = makeGoo(looks[i % looks.length]);
      const s = 0.55;
      model.body.position.set(((i * 5) % 17) - 8, 0, -5 - (i % 4) * 0.9);
      model.body.rotation.y = Math.PI + ((i % 5) - 2) * 0.2;
      model.body.userData = { i: i + 5, s };
      this.layer.add(model.body);
    }
    for (let i = 0; i < Math.min(8, Math.floor(saved / 10)); i++) {
      const h = makeHouse(i);
      h.position.set((i % 2 ? 1 : -1) * (5 + Math.floor(i / 2) * 3.4), 0, 5.5 + (i % 3));
      h.scale.setScalar(1.5);
      h.receiveShadow = true;
      this.layer.add(h);
    }
  }

  private reset(color: string): void {
    this.layer.clear();
    this.goos = [];
    this.balls = [];
    this.lobs = [];
    this.powers = [];
    this.crates = [];
    this.ice = [];
    this.snowmen = [];
    this.rollers = [];
    this.pup = null;
    this.king = null;
    this.queue = [];
    this.tasks = [];
    this.met = new Set(['walker']);
    this.timers = { triple: 0, giant: 0, freeze: 0 };
    this.lv = { fast: 0, extra: 0, splash: 0, frost: 0, snowman: 0, pup: 0, ice: 0, crate: 0, heart: 0, charge: 0 };
    this.wave = this.score = this.splats = this.charge = this.combo = this.comboLeft = this.cooldown = 0;
    this.hearts = START_HEARTS;
    this.aim = this.tap = null;
    this.iceCube.count = 0;
    this.heroX = this.heroWant = 0;
    this.hero = makeHero(color);
    this.hero.root.position.set(0, WALL_TOP, 0.5);
    this.hero.root.scale.setScalar(0.88);
    this.hero.root.traverse((o) => (o.receiveShadow = true));
    this.layer.add(this.hero.root);
  }

  start(mode: Mode, color: string): void {
    this.reset(color);
    this.mode = mode;
    this.stage.setWorld(0);
    this.stage.setView('play');
    this.hero.root.rotation.y = Math.PI;
    this.hud.setScore(0);
    this.hud.setHearts(this.hearts);
    this.hud.setCharge(0);
    this.hud.setBoss(null);
    this.hud.setLoot(UPGRADES, this.lv);
    music.setMood(0, false);
    music.start();
    this.state = 'banner';
    this.after(0.9, () => this.startWave(1));
  }

  /** Take everything off the stage (when the other game starts). */
  clear(): void {
    this.layer.clear();
    this.iceCube.count = 0;
    this.state = 'idle';
    this.tasks = [];
  }

  // ---------- input ----------

  pointerDown(x: number, y: number): void {
    this.aim = { x, y };
    this.tap = { x, y }; // remembered, so a quick tap is never lost
  }
  pointerMove(x: number, y: number): void {
    if (this.aim) this.aim = { x, y };
  }
  pointerUp(): void {
    this.aim = null;
  }

  /** What's under the finger? Generous on Easy, because fingers are small and goos move. */
  private pickAt(x: number, y: number): Target | null {
    let best: Target | null = null;
    let bestD = Infinity;
    for (const t of this.targets()) {
      const s = this.stage.toScreen(t.c, scr);
      const slop = t.type === 'goo' || t.type === 'crate' ? this.D.tapSlop : this.D.tapSlop + 14;
      const d = Math.hypot(s.x - x, s.y - y) - t.r * s.k;
      if (d > slop) continue;
      const bias = t.type === 'goo' ? 0 : t.type === 'crate' ? 12 : -25;
      if (d + bias < bestD) {
        bestD = d + bias;
        best = t;
      }
    }
    return best;
  }

  private targets(): Target[] {
    const list: Target[] = [...this.powers, ...this.lobs, ...this.crates];
    for (const g of this.goos) if (!g.under) list.push(g);
    if (this.king && !this.king.under) list.push(...this.king.shards);
    return list;
  }

  // ---------- throwing ----------

  /** Throw at a thing, or at a bare spot. Public so automated play-tests can use it. */
  throwAt(prey: Target | null, spot?: THREE.Vector3): boolean {
    if (this.cooldown > 0 || (this.state !== 'playing' && this.state !== 'banner' && this.state !== 'clear')) return false;
    this.cooldown = THROW.COOLDOWN * [1, 0.76, 0.6, 0.46][this.lv.fast];
    const aim = prey ? this.leadPoint(prey) : spot!;
    this.heroWant = clamp(aim.x * 0.75, -6.2, 6.2);
    this.swing = 1;

    const giant = this.timers.giant > 0;
    const count = 1 + this.lv.extra + (this.timers.triple > 0 ? 2 : 0);
    // the first ball goes where you tapped; extras look for goos nearby
    const others = this.goos
      .filter((g) => g !== prey && !g.under && g.c.distanceTo(aim) < 6)
      .sort((a, b) => a.c.distanceTo(aim) - b.c.distanceTo(aim));
    const from = new V(this.heroX + 0.6, WALL_TOP + 1.6, 0.1);
    for (let i = 0; i < count; i++) {
      if (i === 0) this.addBall(from, aim, prey, giant);
      else {
        const o = others[i - 1];
        const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.9;
        if (o) this.addBall(from, this.leadPoint(o), o, giant);
        else this.addBall(from, new V(aim.x + side, aim.y, aim.z), null, giant);
      }
    }
    sfx.throw();
    return true;
  }

  /** Aim a little ahead of a moving goo, so the ball and the goo arrive together. */
  private leadPoint(t: Target): THREE.Vector3 {
    const p = t.c.clone();
    if (t.type === 'goo' && this.timers.freeze <= 0) {
      const g = t as Goo;
      const time = p.distanceTo(this.hero.root.position) / THROW.SPEED;
      p.z = Math.min(p.z + g.speed * (g.slow > 0 ? 0.5 : 1) * time, FORT_Z);
      if (g.kind !== 'golden') p.x += pathX(g.lane, p.z) - pathX(g.lane, t.c.z);
    }
    return p;
  }

  private addBall(from: THREE.Vector3, to: THREE.Vector3, prey: Target | null, giant: boolean, speed = THROW.SPEED): void {
    const m = makeBall();
    const r = giant ? 1.05 : THROW.RADIUS;
    m.scale.setScalar(giant ? 3.3 : 1);
    m.position.copy(from);
    this.layer.add(m);
    const dist = from.distanceTo(to);
    this.balls.push({
      m, from: from.clone(), to: to.clone(), s: 0, dur: Math.max(0.12, dist / speed), arc: 0.4 + dist * 0.05, r, giant, prey, hits: new Set(),
    });
  }

  private moveBalls(dt: number): void {
    const targets = this.balls.length ? this.targets() : [];
    for (const b of [...this.balls]) {
      b.s += dt / b.dur;
      if (b.prey?.alive && this.D.homing) b.to.lerp(b.prey.c, Math.min(1, dt * 14));
      const s = Math.min(b.s, 1);
      b.m.position.lerpVectors(b.from, b.to, s);
      b.m.position.y += 4 * b.arc * s * (1 - s);
      b.m.rotation.x -= dt * 11;
      b.m.rotation.z += dt * 6;

      let gone = false;
      for (const t of targets) {
        if (!t.alive || b.hits.has(t)) continue;
        if (b.m.position.distanceTo(t.c) > t.r + b.r + 0.12) continue;
        b.hits.add(t);
        this.hit(t, b.giant ? 3 : 1, b.m.position);
        if (!b.giant && t.type !== 'power') {
          this.splashFrom(b.m.position, t);
          gone = true;
          break;
        }
      }
      if (!gone && b.s >= 1) {
        this.splashFrom(b.m.position, null);
        gone = true;
      }
      if (gone) {
        this.stage.burst(b.m.position, [0xffffff, 0xdff1ff], b.giant ? 16 : 6, 4, 0.16);
        this.layer.remove(b.m);
        this.balls.splice(this.balls.indexOf(b), 1);
      }
    }
  }

  /** Big Splash and Frosty Snow: what happens around the spot a ball lands. */
  private splashFrom(p: THREE.Vector3, direct: Target | null): void {
    const splash = [0, 1.2, 1.8, 2.4][this.lv.splash];
    const frost = [0, 2.2, 3.4][this.lv.frost];
    if (splash) this.stage.ring(p, 0xffffff, splash, 0.25);
    if (!splash && !frost) return;
    for (const g of [...this.goos]) {
      if (g.under) continue;
      const d = g.c.distanceTo(p) - g.r;
      if (frost && d < 2.2) g.slow = Math.max(g.slow, frost);
      if (splash && g !== direct && d < splash) this.hit(g, 1, p);
    }
  }

  private hit(t: Target, damage: number, from: THREE.Vector3): void {
    if (!t.alive) return;
    if (t.type === 'goo') this.hitGoo(t as Goo, damage, from);
    else if (t.type === 'crate') this.popCrate(t as Crate);
    else if (t.type === 'power') this.takePower(t as Power);
    else if (t.type === 'lob') {
      this.drop(this.lobs, t as Lob);
      this.stage.burst(t.c, [0x8be028, 0xd4ff8a], 18, 6);
      this.addScore(2, t.c);
      sfx.splat();
    } else {
      // an ice shard from the King's shield
      t.alive = false;
      t.root.removeFromParent();
      const k = this.king;
      if (k) {
        k.shards = k.shards.filter((s) => s !== t);
        if (!k.shards.length) {
          k.shieldIn = this.mode === 'hard' ? 11 : 15;
          this.hud.shout('SHIELD BROKEN!', '#b9f2ff');
          this.stage.ring(k.c, 0x9fe3ff, 5);
        }
      }
      this.stage.burst(t.c, [0x9fe3ff, 0xffffff], 16, 6);
      this.addScore(1, t.c);
      sfx.ice();
    }
  }

  private drop<T extends Target>(list: T[], t: T): void {
    t.alive = false;
    t.root.removeFromParent();
    const i = list.indexOf(t);
    if (i >= 0) list.splice(i, 1);
  }

  // ---------- waves ----------

  private isBossWave(n: number): boolean {
    return n % 5 === 0;
  }

  /** Writes the "guest list" for a wave: who comes, when, and on which path. */
  private planWave(n: number): Entry[] {
    const D = this.D;
    const boss = this.isBossWave(n);
    let left = boss ? 3 + Math.round(n * (this.mode === 'hard' ? 1.2 : 0.8)) : Math.min(D.goosMax, Math.round(D.goosBase + n * D.goosPerWave));
    const gap = Math.max(D.gapMin, D.gapStart - n * D.gapStep) * (boss ? 2.2 : 1);
    const open = (Object.keys(D.from) as GooKind[]).filter((k) => n >= D.from[k]!);
    const list: Entry[] = [];
    const some = (): GooKind => (open.length && Math.random() < Math.min(0.62, 0.22 + n * 0.05) ? pick(open) : 'walker');

    while (left > 0) {
      const g = gap * rand(0.75, 1.25);
      if (n > 1 && left >= 4 && Math.random() < D.formation) {
        const shape = pick(open.includes('bomb') ? ['row', 'bomb', 'train'] : ['row', 'train']);
        if (shape === 'row') {
          // one on every path at once
          const kind = open.includes('flyer') && Math.random() < 0.4 ? 'flyer' : 'walker';
          LANES.forEach((_l, i) => list.push({ kind, gap: i ? 0 : g * 1.6, lane: i }));
          left -= 3;
        } else if (shape === 'bomb') {
          // a Boom Goo in a crowd: one good hit pops them all
          const lane = Math.floor(rand(0, 3));
          list.push({ kind: 'bomb', gap: g * 1.6, lane, side: 0 });
          for (const [side, back] of [[-1.4, 0.6], [1.4, 0.6], [0, -1.6]]) list.push({ kind: 'walker', gap: 0, lane, side, back });
          left -= 4;
        } else {
          const lane = Math.floor(rand(0, 3));
          for (let i = 0; i < 4; i++) list.push({ kind: 'mini', gap: i ? 0.3 : g * 1.5, lane, side: 0 });
          left -= 3;
        }
      } else {
        list.push({ kind: some(), gap: g });
        left--;
      }
    }
    // a brand-new kind always shows up early in its first wave
    const fresh = open.filter((k) => D.from[k] === n && !this.met.has(k));
    fresh.forEach((kind, i) => list.splice(1 + i * 2, 0, { kind, gap }));
    if (n > 2 && !boss && Math.random() < 0.55) list.splice(Math.floor(list.length * rand(0.3, 0.8)), 0, { kind: 'golden', gap: 0.2 });
    return list;
  }

  /** Public so play-tests can jump ahead. */
  startWave(n: number): void {
    this.wave = n;
    this.state = 'banner';
    const boss = this.isBossWave(n);
    const world = WORLDS[worldForWave(n)];
    this.queue = this.planWave(n);
    this.waveTotal = Math.max(1, this.queue.length);
    this.waveDone = 0;
    this.queueWait = boss ? 3 : 0.4;
    this.hud.setWave(this.waveLabel, 0);
    music.setMood(worldForWave(n), boss);

    this.setUpField();
    const fresh = this.queue.map((q) => q.kind).filter((k, i, a) => a.indexOf(k) === i && !this.met.has(k) && GOO_INFO[k]);
    fresh.forEach((k) => this.met.add(k));

    if (boss) {
      sfx.bossAppear();
      this.hud.banner(world.king.name + '!', world.king.hint, '#ff8f8f');
    } else {
      sfx.wave();
      this.hud.banner(`WAVE ${n}`, n === 1 ? 'Tap a goo to throw!' : '', '#ffe14d');
    }
    if (fresh.length && !boss) this.after(2, () => fresh.slice(0, 2).forEach((k, i) => this.after(i * 3.2, () => this.hud.newGoo(k, GOO_INFO[k]!))));
    this.after(boss ? 1.6 : 1.1, () => {
      if (this.state !== 'banner') return;
      this.state = 'playing';
      if (boss) this.addKing();
    });
  }

  private endWave(): void {
    this.state = 'clear';
    this.hud.shout('WAVE CLEARED!', '#9df0e5');
    sfx.saved();
    this.addScore(this.wave);
    this.after(1.3, () => {
      this.state = 'choose';
      this.aim = this.tap = null;
      this.hud.choose(this.offer(), this.lv, (id) => this.take(id as UpgradeId | null));
    });
  }

  /** Three different treasures to choose from. */
  offer(): Upgrade[] {
    const open = UPGRADES.filter((u) => (u.id === 'heart' ? this.hearts < MAX_HEARTS : this.lv[u.id as UpgradeId] < u.max));
    const weight = (u: Upgrade) => (u.id === 'heart' ? (this.hearts < START_HEARTS ? 2.2 : 0.5) : this.lv[u.id as UpgradeId] ? 1.1 : 1);
    const out: Upgrade[] = [];
    while (out.length < 3 && open.length) {
      let r = Math.random() * open.reduce((s, u) => s + weight(u), 0);
      const i = open.findIndex((u) => (r -= weight(u)) <= 0);
      out.push(...open.splice(Math.max(0, i), 1));
    }
    return out;
  }

  take(id: UpgradeId | null): void {
    if (this.state !== 'choose') return;
    if (id === 'heart') this.gainHeart();
    if (id) this.lv[id]++;
    else this.addScore(10);
    this.hud.setLoot(UPGRADES, this.lv);
    this.hud.setCharge(this.charge / this.avalancheCost());
    sfx.pick();
    this.syncHelpers();
    this.state = 'banner';

    const next = this.wave + 1;
    const world = worldForWave(next);
    if (world === this.stage.world) {
      this.after(0.5, () => this.startWave(next));
      return;
    }
    sfx.newWorld();
    this.hud.fade(() => {
      this.clearField();
      this.stage.setWorld(world);
    });
    this.after(0.7, () => this.hud.banner(WORLDS[world].name, 'A new world!', WORLDS[world].banner));
    this.after(2.6, () => this.startWave(next));
  }

  // ---------- helpers ----------

  private clearField(): void {
    for (const c of [...this.crates]) this.drop(this.crates, c);
    for (const p of [...this.powers]) this.drop(this.powers, p);
  }

  private syncHelpers(): void {
    const spots = [-5.9, 5.9, -3.4];
    while (this.snowmen.length < this.lv.snowman) {
      const g = makeSnowman();
      const x = spots[this.snowmen.length];
      g.position.set(x, WALL_TOP, 0.7);
      g.rotation.y = Math.PI;
      this.layer.add(g);
      this.snowmen.push({ g, wait: 1 });
      this.stage.burst(g.position, [0xffffff], 20, 5);
    }
    if (this.lv.pup && !this.pup) {
      const m = makePup();
      this.pup = { m, x: 3, z: -2.4, prey: null, wait: 1 };
      this.layer.add(m.root);
      sfx.bark();
    }
  }

  /** Fresh ice and boom boxes at the start of every wave. */
  private setUpField(): void {
    if (this.lv.ice) {
      for (const i of this.ice) i.m.removeFromParent();
      this.ice = [];
      for (let k = 0; k < 6; k++) {
        const m = makeIceBlock();
        const x = -6.25 + k * 2.5;
        m.position.set(x, 0, ICE_Z);
        m.scale.set(1.25, 1, 1);
        const hp = [0, 3, 6, 10][this.lv.ice] * (this.mode === 'hard' ? 0.8 : 1);
        this.layer.add(m);
        this.ice.push({ m, hp, max: hp, x });
      }
    }
    if (this.lv.crate) {
      const want = this.lv.crate + 1;
      while (this.crates.length < want) {
        const lane = (this.crates.length + this.wave) % 3;
        const z = rand(-22, -12);
        const root = makeCrate();
        root.position.set(pathX(lane, z) + rand(-0.6, 0.6), 0, z);
        this.layer.add(root);
        this.crates.push({ type: 'crate', root, c: new V(root.position.x, 0.75, z), r: 0.8, alive: true });
      }
    }
  }

  private popCrate(c: Crate): void {
    this.drop(this.crates, c);
    this.boom(c.c, 4.4, 3);
  }

  /** An explosion. Boom Goos caught in it go off too — chain reaction! */
  private boom(at: THREE.Vector3, radius: number, damage: number): void {
    sfx.boom();
    this.stage.ring(at, 0xffc04d, radius);
    this.stage.ring(at, 0xffffff, radius * 0.6, 0.22);
    this.stage.burst(at, [0xff7a1f, 0xffd23f, 0xffffff, 0x555566], 36, 10, 0.3);
    this.stage.shake(0.35, 0.3);
    const p = at.clone();
    let n = 0;
    for (const g of [...this.goos]) {
      if (g.under || !g.alive || g.c.distanceTo(p) - g.r * 0.5 > radius) continue;
      if (g.hp <= damage) n++;
      this.hitGoo(g, damage, p);
    }
    for (const c of [...this.crates]) if (c.c.distanceTo(p) < radius) this.after(0.15, () => c.alive && this.popCrate(c));
    if (n >= 3) {
      this.addScore(n * 2, p);
      this.hud.shout(`BIG BOOM x${n}!`, '#ffb04d');
    }
  }

  private avalancheCost(): number {
    // bigger waves need a bigger snowball
    return Math.round(this.D.avalancheAt * (1 + this.wave * 0.09) * [1, 0.75, 0.58][this.lv.charge]);
  }

  get avalancheReady(): boolean {
    return this.charge >= this.avalancheCost();
  }

  /** The big one: three giant snowballs roll down all the paths. */
  avalanche(): void {
    if (!this.avalancheReady || this.state !== 'playing') return;
    this.charge = 0;
    this.hud.setCharge(0);
    this.hud.shout('AVALANCHE!', '#ffffff');
    sfx.avalanche();
    this.stage.shake(0.3, 1.5);
    LANES.forEach((_l, i) => {
      const m = makeBall();
      m.scale.setScalar(8.2);
      m.position.set(LANES[i], 2.6, -1 + i * 0.6);
      this.layer.add(m);
      this.rollers.push({ m, z: 0, hits: new Set() });
    });
  }

  private moveRollers(dt: number): void {
    for (const r of [...this.rollers]) {
      r.z -= 19 * dt;
      const i = Math.round((r.m.position.x + 5) / 5);
      r.m.position.set(LANES[clamp(i, 0, 2)], 2.6, r.z);
      r.m.rotation.x -= dt * 7.5;
      if (Math.random() < 0.6) this.stage.burst(tmp.set(r.m.position.x + rand(-2, 2), 0.3, r.z + 1.5), [0xffffff, 0xe3f3ff], 3, 5, 0.3);
      for (const g of [...this.goos]) {
        if (r.hits.has(g) || g.under || Math.abs(g.c.z - r.z) > 2.4 || Math.abs(g.c.x - r.m.position.x) > 3.2) continue;
        r.hits.add(g);
        this.hitGoo(g, g.kind === 'king' ? 4 : 5, r.m.position);
      }
      const k = this.king;
      if (k && Math.abs(k.z - r.z) < 3) for (const s of [...k.shards]) this.hit(s, 1, r.m.position);
      if (r.z < -40) {
        r.m.removeFromParent();
        this.rollers.splice(this.rollers.indexOf(r), 1);
      }
    }
  }

  private runHelpers(dt: number): void {
    const frozen = this.timers.freeze > 0;
    this.snowmen.forEach((s, i) => {
      s.g.scale.y = 1 + Math.sin(this.t * 3 + i) * 0.03;
      s.wait -= dt;
      if (s.wait > 0 || this.state !== 'playing') return;
      const near = this.nearestGoo(-23);
      if (!near) return;
      s.wait = 3;
      s.g.position.y = WALL_TOP + 0.4;
      this.after(0.12, () => (s.g.position.y = WALL_TOP));
      this.addBall(new V(s.g.position.x, WALL_TOP + 1.6, 0), this.leadPoint(near), near, false, 20);
    });

    const p = this.pup;
    if (p) {
      p.wait -= dt;
      if (p.prey && (!p.prey.alive || p.prey.under)) p.prey = null;
      if (!p.prey && p.wait <= 0 && this.state === 'playing') p.prey = this.nearestGoo(-17, true);
      const tx = p.prey ? p.prey.c.x : 3 + Math.sin(this.t * 0.7) * 1.5;
      const tz = p.prey ? p.prey.z + 0.6 : -2.5;
      const dx = tx - p.x;
      const dz = tz - p.z;
      const d = Math.hypot(dx, dz);
      const speed = (p.prey ? 9 : 7) + this.lv.pup * 1.5;
      if (d > 0.15) {
        const step = Math.min(d, speed * dt);
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
        p.m.root.rotation.y = Math.atan2(dx, dz);
      }
      const running = d > 0.5;
      p.m.root.position.set(p.x, running ? Math.abs(Math.sin(this.t * 14)) * 0.35 : 0, p.z);
      p.m.legs.forEach((l, i) => (l.rotation.x = running ? Math.sin(this.t * 20 + (i % 3 ? 0 : Math.PI)) * 0.8 : 0));
      p.m.tail.rotation.z = Math.sin(this.t * 14) * 0.5;
      if (p.prey && d < p.prey.r + 0.5) {
        sfx.bark();
        this.hitGoo(p.prey, 1, p.m.root.position);
        p.prey = null;
        p.wait = [0, 3, 2.2, 1.5][this.lv.pup];
      }
    }

    // goos stuck at the ice wall chew through it
    for (const g of this.goos) {
      if (frozen || g.fly || g.under || g.kind === 'golden') continue;
      const block = this.blockAt(g);
      if (!block) continue;
      if (g.kind === 'king') block.hp = 0;
      else block.hp -= dt * (g.kind === 'big' ? 2 : 1);
      if (block.hp <= 0) {
        block.m.removeFromParent();
        this.ice.splice(this.ice.indexOf(block), 1);
        this.stage.burst(tmp.set(block.x, 1, ICE_Z), [0x9fe3ff, 0xffffff], 22, 6, 0.28);
        sfx.ice();
      } else block.m.scale.y = 0.35 + 0.65 * (block.hp / block.max);
    }
  }

  private blockAt(g: Goo): Ice | null {
    if (g.z < ICE_Z - 1.4 || g.z > ICE_Z + 0.2) return null;
    return this.ice.find((i) => Math.abs(i.x - g.c.x) <= 1.35) ?? null;
  }

  private nearestGoo(minZ: number, onFoot = false): Goo | null {
    let best: Goo | null = null;
    for (const g of this.goos) {
      if (g.under || g.z < minZ || g.kind === 'golden' || (onFoot && g.fly)) continue;
      if (g.kind === 'king' && this.king!.shards.length) continue;
      if (!best || g.z > best.z) best = g;
    }
    return best;
  }

  // ---------- goos ----------

  addGoo(kind: Exclude<GooKind, 'king'>, o: Partial<Entry> & { z?: number; x?: number } = {}): Goo {
    const D = this.D;
    const [baseHp, points, sp, size, hop, hopH] = STATS[kind];
    const look: GooLook = kind === 'walker' && Math.random() < 0.5 ? 'pink' : LOOK[kind];
    // later waves: more and more goos put a bucket on
    const canWear = kind === 'walker' || kind === 'splitter' || kind === 'bomb' || kind === 'digger' || kind === 'flyer' || kind === 'big';
    const tough = canWear && Math.random() < Math.min(0.85, (this.wave - D.toughFrom) * D.toughStep);
    const late = Math.max(0, this.wave - LATE_WAVE);
    const hp = baseHp + (tough ? 1 + Math.floor(late / 5) : 0);
    const model = makeGoo(look, tough || kind === 'helmet');
    const root = new THREE.Group();
    root.add(model.body);
    model.body.scale.setScalar(size);
    this.layer.add(root);
    const g: Goo = {
      type: 'goo', kind, model, root, c: new V(), r: 0.85 * size, alive: true, hp, maxHp: hp, points,
      speed: Math.min(D.speedMax, D.speedBase + this.wave * D.speedPerWave) * sp * rand(0.9, 1.1) * (1 + late * 0.05),
      lane: o.lane ?? Math.floor(rand(0, 3)),
      side: o.side ?? rand(-1, 1),
      z: (o.z ?? SPAWN_Z) + (o.back ?? 0),
      fly: kind === 'flyer' ? rand(2.4, 4) : 0,
      hop, hopH, size, t: rand(0, 3), slow: 0, wobble: 0,
      bare: kind === 'helmet' ? 1 : baseHp, under: kind === 'digger', digAt: rand(-16, -10), colors: GOO_COLORS[look],
    };
    if (g.under) {
      g.mound = makeMound(WORLDS[this.stage.world].dirt);
      root.add(g.mound);
      model.body.visible = false;
    }
    if (kind === 'golden') {
      // runs across the field instead of toward the fort
      g.z = rand(-18, -11);
      g.side = -15;
      g.speed = this.mode === 'hard' ? 7 : 5;
      model.body.rotation.y = Math.PI / 2.6;
      sfx.golden();
    }
    this.goos.push(g);
    this.placeGoo(g, 0);
    return g;
  }

  private placeGoo(g: Goo, dt: number): void {
    const b = g.model.body;
    g.t += dt;
    const x = g.kind === 'golden' ? g.side : pathX(g.lane, g.z) + g.side;
    g.root.position.set(x, 0, g.z);
    g.wobble = Math.max(0, g.wobble - dt * 3);
    const tilt = Math.sin(g.wobble * 18) * g.wobble * 0.35;
    if (g.fly) {
      const y = g.fly + Math.sin(g.t * 3) * 0.35;
      b.position.y = y;
      b.rotation.z = Math.sin(g.t * 2) * 0.12 + tilt;
      const f = Math.sin(g.t * 16) * 0.7;
      g.model.wings![0].rotation.z = f;
      g.model.wings![1].rotation.z = -f;
      g.c.set(x, y + 0.65 * g.size, g.z);
    } else {
      const s = Math.abs(Math.sin(g.t * g.hop * 0.5));
      const y = s * g.hopH;
      const q = (1 - s) * 0.16 - 0.05;
      b.position.y = y;
      b.scale.set(g.size * (1 + q), g.size * (1 - q), g.size * (1 + q));
      b.rotation.z = tilt;
      g.c.set(x, y + 0.7 * g.size, g.z);
    }
    if (g.model.spark) g.model.spark.scale.setScalar(0.8 + Math.sin(g.t * 25) * 0.4);
  }

  private moveGoos(dt: number): void {
    const frozen = this.timers.freeze > 0;
    for (const g of [...this.goos]) {
      const icy = frozen || g.slow > 0;
      g.model.mat.emissive.setHex(icy ? 0x1a5a88 : g.wobble > 0.75 ? 0x666666 : 0x000000);
      if (g === this.king) {
        this.moveKing(this.king, dt, frozen);
        continue;
      }
      if (frozen) continue;
      g.slow = Math.max(0, g.slow - dt);
      const v = g.speed * (g.slow > 0 ? 0.45 : 1) * dt;
      if (g.kind === 'golden') {
        g.side += v;
        if (g.side > 15) {
          this.drop(this.goos, g);
          this.waveDone++;
          continue;
        }
      } else if (g.fly || g.under || !this.blockAt(g)) g.z += v;
      if (g.fly && g.z > -9) g.fly = Math.max(1.6, g.fly - dt * 0.9); // swoop down at the end
      if (g.under) {
        if (Math.random() < 0.2) this.stage.burst(tmp.set(g.c.x, 0.3, g.z), [WORLDS[this.stage.world].dirt], 1, 3, 0.18);
        if (g.z >= g.digAt) this.popUp(g);
      }
      this.placeGoo(g, dt);
      if (g.kind !== 'golden' && g.z > FORT_Z) this.bonkFort(g);
    }
    this.showIceCubes(frozen);
  }

  private popUp(g: Goo): void {
    g.under = false;
    g.mound?.removeFromParent();
    g.model.body.visible = true;
    this.stage.burst(tmp.set(g.root.position.x, 0.4, g.z), [WORLDS[this.stage.world].dirt, 0xffffff], 18, 7, 0.24);
    sfx.pop();
  }

  private showIceCubes(frozen: boolean): void {
    let n = 0;
    if (frozen) {
      for (const g of this.goos) {
        if (g.under || n >= 60) continue;
        const k = g.kind === 'king' ? 2.7 : g.size;
        obj.position.copy(g.c);
        obj.scale.setScalar(k);
        obj.updateMatrix();
        this.iceCube.setMatrixAt(n++, obj.matrix);
      }
      this.iceCube.instanceMatrix.needsUpdate = true;
    }
    this.iceCube.count = n;
  }

  private hitGoo(g: Goo, damage: number, from: THREE.Vector3): void {
    if (!g.alive || g.under) return;
    if (g === this.king) {
      this.hitKing(this.king, damage);
      return;
    }
    g.hp -= damage;
    g.wobble = 1;
    if (g.model.helmet && g.hp <= g.bare) {
      // the bucket flies off
      g.model.helmet.removeFromParent();
      g.model.helmet = undefined;
      this.stage.burst(tmp.set(g.c.x, g.c.y + 0.8, g.z), [0xb9c4d2, 0x7f8a99], 14, 7, 0.22);
      sfx.clang();
    }
    if (g.hp > 0) {
      if (g.model.helmet) sfx.clang();
      else sfx.bonk();
      if (g.kind === 'big') g.size = 1.15 + 0.2 * Math.min(3, g.hp);
      g.r = 0.85 * g.size;
      g.z -= 0.6;
      this.stage.burst(g.c, [g.colors[0], g.colors[1]], 8, 5);
      return;
    }
    this.splat(g, from);
  }

  private splat(g: Goo, _from: THREE.Vector3): void {
    this.drop(this.goos, g);
    this.waveDone++;
    this.splats++;
    this.combo = this.comboLeft > 0 ? this.combo + 1 : 1;
    this.comboLeft = COMBO_WINDOW;
    const bonus = this.combo >= 10 ? 3 : this.combo >= 6 ? 2 : this.combo >= 3 ? 1 : 0;
    this.addScore(g.points + bonus, g.c);
    if (this.combo >= 3) this.hud.setCombo(this.combo);
    if (this.combo >= 3 && this.combo % 3 === 0) sfx.combo(this.combo / 3);
    sfx.splat();
    this.stage.burst(g.c, [g.colors[0], g.colors[0], g.colors[1], 0xffffff], g.kind === 'big' ? 34 : 20, 7, 0.24);
    if (!g.fly) this.stage.puddle(g.c.x, g.z, g.colors[0], g.size * 1.1);

    if (!this.avalancheReady) {
      this.charge++;
      this.hud.setCharge(this.charge / this.avalancheCost());
      if (this.avalancheReady) sfx.ready();
    }
    if (g.kind === 'bomb') {
      const at = g.c.clone();
      this.after(0.1, () => this.boom(at, 3.6, 2));
    }
    if (g.kind === 'splitter') {
      this.waveTotal += 2;
      for (const s of [-0.9, 0.9]) {
        const m = this.addGoo('mini', { lane: g.lane, side: clamp(g.side + s, -1.8, 1.8), z: g.z - 0.5 });
        m.wobble = 0.7;
      }
      sfx.pop();
    }
    if (g.kind === 'golden') {
      this.hud.shout('GOLDEN GOO! +10', '#ffe14d');
      this.dropPower(g.c);
    } else if (this.powers.length < 2 && Math.random() < this.D.dropChance) this.dropPower(g.c);
  }

  private bonkFort(g: Goo): void {
    this.stage.burst(g.c, [g.colors[0], g.colors[1]], 24, 7);
    this.drop(this.goos, g);
    this.waveDone++;
    this.loseHeart();
  }

  private loseHeart(): void {
    if (this.state === 'over') return;
    this.hearts--;
    this.combo = 0;
    this.hud.setHearts(this.hearts);
    this.hud.hurt();
    this.stage.hurtFort();
    this.stage.shake(0.5, 0.35);
    sfx.hurt();
    if (this.hearts <= 0) this.gameOver();
  }

  private gainHeart(): void {
    this.hearts = Math.min(MAX_HEARTS, this.hearts + 1);
    this.hud.setHearts(this.hearts);
  }

  private gameOver(): void {
    this.state = 'over';
    this.aim = this.tap = null;
    music.stop();
    sfx.gameOver();
    this.hud.banner('Oh no!', 'The goo got in!', '#ffffff');
    this.after(2.2, () => this.onOver({ game: 'fort', score: this.score, mode: this.mode, summary: `Wave ${this.wave} · ${this.splats} goos splatted · ${this.score} points` }));
  }

  private addScore(points: number, at?: THREE.Vector3): void {
    this.score += points;
    this.hud.setScore(this.score);
    if (at) this.hud.pop(`+${points}`, this.stage.toScreen(tmp.set(at.x, at.y + 0.9, at.z), scr));
  }

  // ---------- the King ----------

  private addKing(): void {
    const index = worldForWave(this.wave);
    const w = WORLDS[index].king;
    const n = Math.floor(this.wave / 5);
    const model = makeKing(String(index), w.body);
    const root = new THREE.Group();
    root.add(model.body);
    this.layer.add(root);
    const hp = this.D.bossHp + (n - 1) * this.D.bossHpStep;
    const k: King = {
      type: 'goo', kind: 'king', id: index, model, root, c: new V(), r: 2.1, alive: true, hp, maxHp: hp, points: 20 + n * 10,
      speed: this.D.bossSpeed + n * 0.12, lane: 1, side: 0, z: -29, fly: 0, hop: 2.4, hopH: 0.9, size: 1, t: 0, slow: 0, wobble: 0,
      bare: 0, under: false, digAt: 0, colors: w.body, lobIn: 3, digIn: 6, shieldIn: w.shield ? 0.8 : Infinity, calledAt: hp, shards: [],
    };
    this.goos.push(k);
    this.king = k;
    this.hud.setBoss(1, w.name);
    this.stage.shake(0.4, 0.5);
  }

  private moveKing(k: King, dt: number, frozen: boolean): void {
    const w = WORLDS[k.id].king;
    if (!frozen) {
      k.slow = Math.max(0, k.slow - dt);
      k.z += k.speed * (k.slow > 0 ? 0.7 : 1) * dt;
      this.placeGoo(k, dt);
      k.root.position.x = k.c.x = pathX(1, k.z) * 0.3 + Math.sin(k.t * 0.5) * 4 + k.side;
      k.c.y += 1;

      if (w.lob && !k.under && (k.lobIn -= dt) <= 0 && k.z < -7) {
        k.lobIn = this.D.lobGap * rand(0.8, 1.2);
        const root = makeLob();
        const from = new V(k.c.x, k.c.y + 2, k.z);
        this.layer.add(root);
        this.lobs.push({ type: 'lob', root, c: from.clone(), r: 0.95, alive: true, from, to: new V(rand(-5, 5), 3, -0.5), s: 0 });
        k.wobble = 0.5;
        sfx.pop();
      }
      if (w.shield && !k.shards.length && (k.shieldIn -= dt) <= 0) {
        k.shieldIn = Infinity;
        for (let i = 0; i < 3; i++) {
          const root = makeShard();
          this.layer.add(root);
          k.shards.push({ type: 'shard', root, c: new V(), r: 0.75, alive: true });
        }
        sfx.freeze();
      }
      if (w.dig && !k.shards.length && (k.digIn -= dt) <= 0) {
        if (!k.under && k.z < -8) {
          k.under = true;
          k.digIn = 2;
          k.model.body.visible = false;
          k.mound = makeMound(WORLDS[k.id].dirt);
          k.mound.scale.setScalar(2.4);
          k.root.add(k.mound);
          this.stage.burst(tmp.set(k.c.x, 0.5, k.z), [WORLDS[k.id].dirt], 26, 8, 0.3);
        } else if (k.under) {
          k.digIn = 7;
          k.side = rand(-2, 2);
          this.popUp(k);
          this.stage.shake(0.25, 0.25);
        } else k.digIn = 1;
      }
      if (k.z > FORT_Z - 1.2) {
        // bonk! He bounces all the way back. He doesn't give up.
        k.z = -27;
        if (k.under) this.popUp(k);
        this.hud.shout('BONK!', '#ffffff');
        this.loseHeart();
      }
    }
    k.shards.forEach((s, i) => {
      const a = this.t * (frozen ? 0 : 1.7) + (i * Math.PI * 2) / 3;
      s.c.set(k.c.x + Math.cos(a) * 3.1, k.c.y + Math.sin(a * 2) * 0.4, k.z + Math.sin(a) * 1.6 + 0.9);
      s.root.position.copy(s.c);
      s.root.rotation.y = a * 2;
    });
  }

  private hitKing(k: King, damage: number): void {
    if (k.shards.length) {
      sfx.clang();
      this.stage.burst(k.c, [0x9fe3ff, 0xffffff], 6, 5);
      this.hud.pop('shield!', this.stage.toScreen(k.c, scr));
      return;
    }
    k.hp = Math.max(0, k.hp - damage);
    k.wobble = 1;
    k.z = Math.max(-30, k.z - 0.12);
    this.hud.setBoss(k.hp / k.maxHp, WORLDS[k.id].king.name);
    this.stage.burst(tmp.set(k.c.x, k.c.y, k.z + 1.6), [k.colors[0], k.colors[1]], 10, 7, 0.28);
    sfx.bossHit();
    this.addScore(1);
    if (k.hp <= 0) {
      this.kingDown(k);
      return;
    }
    if (k.hp <= k.calledAt - k.maxHp / 4) {
      // every quarter of his health he calls for help
      k.calledAt = k.hp;
      this.waveTotal += 3;
      LANES.forEach((_l, i) => this.addGoo('mini', { lane: i, z: Math.min(k.z, -12) }));
    }
  }

  private kingDown(k: King): void {
    this.drop(this.goos, k);
    k.shards.forEach((s) => s.root.removeFromParent());
    for (const l of [...this.lobs]) this.drop(this.lobs, l);
    this.king = null;
    this.splats++;
    this.addScore(k.points, k.c);
    this.hud.setBoss(null);
    this.hud.banner(`${WORLDS[k.id].king.name} SPLATTED!`, `+${k.points} points`, '#ffe14d');
    sfx.bossDefeated();
    this.stage.shake(0.6, 0.6);
    const at = k.c.clone();
    for (let i = 0; i < 4; i++) {
      this.after(i * 0.16, () => this.stage.burst(tmp.set(at.x + rand(-1.5, 1.5), at.y + rand(-1, 1.5), at.z), [...k.colors, 0xffffff, 0xffc928], 45, 11, 0.36));
    }
    this.stage.ring(at, k.colors[1], 7, 0.5);
    this.stage.puddle(at.x, at.z, k.colors[0], 3.5);
    this.dropPower(at);
  }

  private moveLobs(dt: number): void {
    if (this.timers.freeze > 0) return;
    for (const l of [...this.lobs]) {
      l.s += dt / 3.1;
      l.c.lerpVectors(l.from, l.to, l.s);
      l.c.y += 4 * 5.5 * l.s * (1 - l.s);
      l.root.position.copy(l.c);
      l.root.rotation.x += dt * 4;
      if (l.s < 1) continue;
      this.drop(this.lobs, l);
      this.stage.burst(l.c, [0x8be028, 0xd4ff8a], 26, 7);
      sfx.splat();
      this.hud.goo();
      if (this.D.lobHurts) this.loseHeart();
    }
  }

  // ---------- power-ups ----------

  dropPower(at: THREE.Vector3, kind?: FortPower): void {
    const k = kind ?? (this.hearts < START_HEARTS && Math.random() < 0.3 ? 'heart' : pick(['triple', 'giant', 'freeze'] as const));
    const root = makePower(k);
    root.position.set(clamp(at.x, -7, 7), 0.5, clamp(at.z, -20, -5));
    this.layer.add(root);
    this.powers.push({ type: 'power', kind: k, root, c: root.position, r: 0.9, alive: true, life: POWER.LIFETIME, t: 0 });
  }

  private takePower(p: Power): void {
    if (!p.alive) return;
    this.stage.burst(p.c, [0xffe14d, 0xffffff], 22, 8);
    this.drop(this.powers, p);
    this.hud.shout(POWER_MSG[p.kind], '#ffe14d');
    sfx.powerUp();
    if (p.kind === 'heart') this.gainHeart();
    else {
      this.timers[p.kind] = POWER.DURATION[p.kind];
      if (p.kind === 'freeze') sfx.freeze();
    }
  }

  private movePowers(dt: number): void {
    for (const p of [...this.powers]) {
      p.t += dt;
      p.life -= dt;
      p.c.y += (1.9 + Math.sin(p.t * 3) * 0.2 - p.c.y) * Math.min(1, dt * 6);
      p.root.rotation.y = p.t * 2;
      p.root.scale.setScalar(Math.min(1.15, p.t * 4));
      p.root.visible = p.life > 2 || Math.floor(p.life * 7) % 2 === 0; // blink: "grab me soon!"
      if (p.life <= 0) this.drop(this.powers, p);
    }
    for (const k of ['triple', 'giant', 'freeze'] as const) this.timers[k] = Math.max(0, this.timers[k] - dt);
    this.hud.setTimers(this.timers, POWER.DURATION);
  }

  // ---------- the loop ----------

  step(dt: number): void {
    this.t += dt;
    for (const task of [...this.tasks]) {
      task.in -= dt;
      if (task.in > 0) continue;
      const i = this.tasks.indexOf(task);
      if (i < 0) continue; // the game was reset by an earlier task
      this.tasks.splice(i, 1);
      task.run();
    }
    this.moveHero(dt);
    if (this.state === 'idle') {
      for (const o of this.layer.children) {
        if (o.userData.s === undefined) continue;
        const s = Math.abs(Math.sin(this.t * (2.4 + o.userData.i * 0.17) + o.userData.i));
        o.position.y = s * 0.6;
        o.scale.set(o.userData.s * (1.1 - s * 0.12), o.userData.s * (0.9 + s * 0.12), o.userData.s * (1.1 - s * 0.12));
      }
      return;
    }

    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.state !== 'over' && this.state !== 'choose') this.handleTap();
    if (this.comboLeft > 0 && (this.comboLeft -= dt) <= 0) {
      this.combo = 0;
      this.hud.setCombo(0);
    }
    this.movePowers(dt);
    this.moveBalls(dt);
    this.moveRollers(dt);
    if (this.state === 'over' || this.state === 'choose') return;

    if (this.state === 'playing' && this.queue.length && this.timers.freeze <= 0) {
      this.queueWait -= dt;
      while (this.queue.length && this.queueWait <= 0) {
        const e = this.queue.shift()!;
        this.addGoo(e.kind as Exclude<GooKind, 'king'>, e);
        this.queueWait += this.queue[0]?.gap ?? 0;
      }
    }
    this.moveGoos(dt);
    this.moveLobs(dt);
    this.runHelpers(dt);
    this.hud.setWave(this.waveLabel, this.waveDone / this.waveTotal);

    // nobody left? (tasks: a Boom Goo may still be about to go off)
    if (this.state === 'playing' && !this.queue.length && !this.goos.length && !this.rollers.length) this.endWave();
  }

  private handleTap(): void {
    const at = this.tap ?? this.aim;
    if (!at) return;
    const t = this.pickAt(at.x, at.y);
    if (t?.type === 'power' && this.tap) {
      this.tap = null;
      this.takePower(t as Power);
      return;
    }
    if (this.throwAt(t, t ? undefined : this.stage.toWorld(at.x, at.y, new V()))) this.tap = null;
  }

  private moveHero(dt: number): void {
    const h = this.hero;
    const d = this.heroWant - this.heroX;
    this.heroX += clamp(d, -13 * dt, 13 * dt);
    const running = Math.abs(d) > 0.25;
    h.root.position.x = this.heroX;
    h.root.position.y = WALL_TOP + (running ? Math.abs(Math.sin(this.t * 14)) * 0.15 : 0);
    if (this.state !== 'idle') {
      const face = Math.PI + clamp(d * -0.25, -0.7, 0.7);
      h.root.rotation.y += (face - h.root.rotation.y) * Math.min(1, dt * 12);
    }
    const w = running ? Math.sin(this.t * 18) * 0.9 : 0;
    h.legL.rotation.x = w;
    h.legR.rotation.x = -w;
    this.swing = Math.max(0, this.swing - dt * 5);
    // idle: a gentle sway and a wave on the title screen
    h.armL.rotation.x = -w + Math.sin(this.t * 2) * 0.08;
    h.armR.rotation.x = this.swing > 0 ? -2.9 + (1 - this.swing) * 2.6 : w;
    h.armR.rotation.z = this.state === 'idle' ? 2.6 + Math.sin(this.t * 6) * 0.35 : 0;
    h.head.rotation.y = this.state === 'idle' ? Math.sin(this.t * 0.9) * 0.2 : 0;
    h.head.position.y = 12 * 0.115 + Math.sin(this.t * 3) * 0.02;
  }
}

const tmp = new V();
const obj = new THREE.Object3D();
const scr = { x: 0, y: 0, k: 1 };
