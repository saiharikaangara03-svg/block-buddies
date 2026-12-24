// Goo Run: the hero runs by himself. HUG the goos and they follow in a parade;
// bring them home through the gate at the end of the level. Bump into something
// and some of them run off. Every level is faster, and after every third a King blocks
// the road and rolls things at you.
//
// The trick behind every running game: the hero stays put and the WORLD moves
// toward him, like running on a treadmill. So "an obstacle's z" is how far
// ahead it still is, and z = 0 is where the hero stands.

import * as THREE from 'three';
import { type GameId, HERO_MOVES, LEVELS_PER_WORLD, MAGIC, MAX_HEARTS, type Mode, RUN, RUN_LANES } from './config';
import { music, sfx } from './audio';
import type { Result } from './game';
import type { Hud } from './hud';
import {
  GOO_COLORS, type GooModel, type Hero, makeArch, makeBall, makeBeam, makeBoulder, makeBubble, makeCoin, makeCrate, makeDeck, makeGate, makeGoo, makeGooHero, makeHero, makeKing, makeLob, makeLog, makePit, makePlane, makePlank, makePower,
  makePup, makeRiver, makeRock, makeRoller, makeRope, makeWall, type Pup, ROPE_LENGTH,
} from './models';
import { fetchTopScores, type ScoreEntry } from './leaderboard';
import { type ItemKind, PATTERNS, type Put } from './patterns';
import { addSaved } from './prefs';
import type { Stage } from './stage';
import { RUN_UPGRADES, type RunUpgradeId, type SpellId, type Upgrade } from './upgrades';
import { RUN_WORLDS, WORLDS } from './worlds';

const V = THREE.Vector3;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
const FAR = -80; // where things appear, hidden in the haze
const KING_Z = -17;
const GAME: GameId = 'run';

/** Size of each thing for bump checks: half its length, half its width, bottom, top. */
const SHAPE: Record<ItemKind, [number, number, number, number]> = {
  rock: [0.55, 0.85, 0, 0.8], wall: [0.45, 0.95, 0, 3.2], slider: [0.45, 0.95, 0, 3.2], crate: [0.6, 0.65, 0, 1.3],
  log: [0.4, 9, 0, 0.8], river: [1.15, 9, 0, 0.15], beam: [0.25, 9, 1.3, 9], boulder: [0.85, 0.95, 0, 2.1],
  goo: [0.7, 0.85, 0, 1.15], bomb: [0.7, 0.85, 0, 1.15], golden: [0.7, 0.85, 0, 1.15], flyer: [0.6, 0.85, 1.25, 9],
  gate: [0.3, 9, 0, 0], pit: [0, 0, 0, 0], coin: [0.5, 0.8, 0, 0], heart: [0.7, 1, 0, 0], star: [0.7, 1, 0, 0], magnet: [0.7, 1, 0, 0], orb: [0.7, 1.1, 0, 0],
  ball: [0.65, 0.8, 0, 1.4], roller: [0.4, 9, 0, 0.9],
};
const GOOD = new Set<ItemKind>(['coin', 'heart', 'star', 'magnet', 'orb']);
/** Grumpy goos: stomp them or splat them. */
const GOOS = new Set<ItemKind>(['bomb']);
const FRIENDS = new Set<ItemKind>(['goo', 'golden']);

type BuddyLook = 'purple' | 'orange' | 'steel' | 'gold';
const BUDDY_LOOKS = ['purple', 'orange', 'steel'] as const;
/** The last goo you hugged decides which magic you get. */
const MAGIC_OF: Partial<Record<BuddyLook, SpellId>> = { purple: 'gooey', orange: 'blocks', steel: 'frosty' };
const SPELL_NAME: Record<SpellId, string> = { gooey: 'GOO', blocks: 'BLOCKS', frosty: 'FROST' };
const PARADE_SHOWN = 7;
/** Bring this many home in one level to get a heart back. */
const THANKS = 8;
/** Snowballs fly over these. */
const LOW = new Set<ItemKind>(['goo', 'golden', 'gate', 'pit', 'log', 'river', 'beam', 'roller', 'rock']);

/** A hole in the road. */
interface Pit {
  half: number;
  planks: number[];
  covered?: boolean; // closed by magic
  ropes: { lane: number; m: THREE.Group; string: THREE.Mesh; disc: THREE.Mesh; used: boolean }[];
}

export interface Item {
  kind: ItemKind;
  root: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  roll: number; // extra speed of its own, on top of the road
  t: number;
  alive: boolean;
  goo?: GooModel;
  look?: BuddyLook;
  pit?: Pit;
  colors: number[];
}

interface Marker { m: THREE.Mesh; left: number; go: () => void }
type State = 'idle' | 'run' | 'king' | 'won' | 'choose' | 'over';
const RAINBOW = [0xff5a7a, 0xffa53d, 0xffe14d, 0x7ee08a, 0x36c5f0, 0xb07aff];
type Move = 'left' | 'right' | 'jump' | 'duck' | 'throw';

const keys = matchMedia('(hover: hover) and (pointer: fine)').matches;
/** Shown just before the first time you need each move. */
const HINTS: Partial<Record<ItemKind, [string, string]>> = {
  wall: ['side', keys ? 'Arrow keys: move!' : 'Swipe left or right!'],
  rock: ['side', keys ? 'Arrow keys: move!' : 'Swipe left or right!'],
  log: ['jump', keys ? 'Up arrow: jump!' : 'Swipe up to jump!'],
  river: ['jump', keys ? 'Up arrow: jump!' : 'Swipe up to jump!'],
  beam: ['duck', keys ? 'Down arrow: duck!' : 'Swipe down to duck!'],
  pit: ['jump', keys ? 'Up arrow: jump!' : 'Swipe up to jump!'],
  goo: ['hug', 'Hug the goos!'],
  bomb: ['stomp', keys ? 'Grumpy goo! Jump on him or click!' : 'Grumpy goo! Jump on him or tap!'],
  flyer: ['duck', keys ? 'Down arrow: duck!' : 'Swipe down to duck!'],
};

const ROPE_HINT: [string, string] = ['rope', 'Jump and grab the yo-yo!'];
const PLANK_HINT: [string, string] = ['plank', 'Get on the train track!'];

export class Run {
  state: State = 'idle';
  mode: Mode = 'easy';
  score = 0;
  hearts = 3;
  level = 1;
  lane = 1;
  items: Item[] = [];
  king: { model: GooModel; root: THREE.Group; hp: number; max: number; t: number; wait: number; turn: number; wobble: number } | null = null;
  onOver: (r: Result) => void = () => {};
  readonly layer = new THREE.Group();
  /** Exposed for automated play-tests. */
  y = 0;
  vy = 0;
  ducking = 0;
  speed = 0;

  private stage: Stage;
  private hud: Hud;
  private hero!: Hero;
  private pup: Pup | null = null;
  private x = 0;
  private t = 0;
  private clock = 0; // seconds into this level
  private gateSent = false;
  /** Goos following you. All of them are counted; only the first few are drawn. */
  buddies: BuddyLook[] = [];
  private parade: GooModel[] = [];
  private trail: { x: number; y: number; t: number }[] = [];
  private hugs = 0;
  private home = 0; // brought home in this run
  private rivals: ScoreEntry[] = []; // scores still to beat, lowest first
  private leader: number | undefined; // the best score on the board (unknown when offline)
  private meters = 0;
  private untilNext = 0; // road left before the next pattern
  private lastPattern = -1;
  private placed = 0; // patterns so far in this world
  private jumps = 0;
  private wantJump = 0; // a jump pressed just before landing still counts
  private safe = 0;
  private slowed = 0;
  private star = 0;
  private magnet = 0;
  private guards = 0;
  private cooldown = 0;
  private swing = 0;
  /** Holding a rope right now? */
  rope: { pit: Item; hold: Pit['ropes'][number] } | null = null;
  /** Floating over a hole in a rescue bubble? */
  bubble: Item | null = null;
  private bubbleMesh = makeBubble();
  private fell = false;
  /** Magic: which spell, how full, and seconds left while it's on. */
  spell: SpellId = 'blocks';
  charge = 0;
  magic = 0;
  private gooMe!: GooModel;
  private stomps = 0;
  private hopStreak = 0;
  private coins = 0;
  private points = 0;
  private lv!: Record<RunUpgradeId, number>;
  private shots: { m: THREE.Mesh; big: boolean; atKing: boolean }[] = [];
  private markers: Marker[] = [];
  private tasks: { in: number; run: () => void }[] = [];
  private hinted = new Set<string>();
  private touch: { x: number; y: number; time: number; used: boolean } | null = null;

  constructor(stage: Stage, hud: Hud) {
    this.stage = stage;
    this.hud = hud;
    stage.scene.add(this.layer);
  }

  private get R() {
    return RUN[this.mode];
  }
  /** How many worlds deep, counting on past 3. */
  get world() {
    return Math.floor((this.level - 1) / LEVELS_PER_WORLD);
  }
  private get place() {
    return RUN_WORLDS[this.world % RUN_WORLDS.length];
  }
  private after(seconds: number, run: () => void): void {
    this.tasks.push({ in: seconds, run });
  }

  // ---------- start and stop ----------

  clear(): void {
    this.layer.clear();
    this.items = [];
    this.shots = [];
    this.markers = [];
    this.tasks = [];
    this.king = null;
    this.pup = null;
    this.buddies = [];
    this.parade = [];
    this.trail = [];
    this.touch = null;
    this.state = 'idle';
    this.rope = this.bubble = null;
    this.stage.setHoles([]);
    this.stage.roadSpeed = 0;
    this.stage.followX = 0;
  }

  start(mode: Mode, color: string): void {
    this.clear();
    this.mode = mode;
    this.lv = { jump2: 0, pull: 0, guard: 0, rich: 0, star2: 0, magic: 0, heart: 0 };
    this.hearts = this.R.hearts;
    this.score = this.points = this.coins = this.stomps = this.meters = 0;
    this.level = 1;
    this.x = this.y = this.vy = this.ducking = this.safe = this.slowed = this.star = this.magnet = this.guards = this.cooldown = this.swing = 0;
    this.lane = 1;
    this.hinted.clear();
    this.hero = makeHero(color);
    this.hero.root.traverse((o) => (o.receiveShadow = true));
    this.layer.add(this.hero.root);
    this.fell = false;
    this.bubbleMesh.visible = false;
    this.layer.add(this.bubbleMesh);
    this.stage.setWorld(this.place);
    this.stage.setView('run', true);
    this.hud.setScore(0);
    this.hud.setHearts(this.hearts);
    this.hud.setBoss(null);
    this.hud.setCombo(0);
    this.hud.setLoot(RUN_UPGRADES, this.lv);
    this.hud.setTimers({}, {});
    this.hugs = this.home = 0;
    this.hud.setBuddies(0);
    this.findRivals();
    this.gooMe = makeGooHero(color);
    this.gooMe.body.rotation.y = Math.PI;
    this.gooMe.body.visible = false;
    this.layer.add(this.gooMe.body);
    this.charge = this.magic = this.speed = 0;
    this.hud.setCharge(0);
    this.hud.glow(null);
    music.start();
    this.hud.setWave('LEVEL 1', 0);
    this.spell = 'gooey';
    this.hud.setPower(this.spell, SPELL_NAME[this.spell]);
    this.enterWorld();
  }

  /** Public so play-tests can jump ahead. */
  enterWorld(): void {
    this.state = 'run';
    this.clock = 0;
    this.gateSent = false;
    this.placed = 0;
    this.speed = this.fullSpeed;
    // fill the road we can already see, so the fun starts right away
    let z = -this.speed * 2.6;
    while (z > FAR) z -= this.placePattern(z);
    this.untilNext = FAR - z;
    this.guards = this.lv.guard;
    this.showPup();
    music.setMood(this.place, false, this.level);
    sfx.wave();
    const w = WORLDS[this.place];
    this.hud.banner(`LEVEL ${this.level}`, this.level > 1 ? w.name : 'Hug the goos. Bring them home!', w.banner);
  }

  private get fullSpeed(): number {
    return Math.min(this.R.speedMax, this.R.speed + (this.level - 1) * this.R.speedPerLevel);
  }

  /** Through the finish gate: the next level starts without stopping. */
  private finishLevel(): void {
    const prize = this.level * 10 + this.bringHome();
    this.addPoints(prize);
    sfx.saved();
    for (const x of [-3.4, 3.4]) this.stage.burst(tmp.set(x, 3, -3), [0xffe14d, 0xff5a7a, 0x36c5f0, 0x7ee08a, 0xffffff], 26, 10, 0.24);
    if (this.level % LEVELS_PER_WORLD === 0) {
      this.addKing();
      return;
    }
    this.level++;
    this.clock = 0;
    this.gateSent = false;
    music.setMood(this.place, false, this.level);
    this.hud.banner(`LEVEL ${this.level}`, `Faster! +${prize} points`, '#ffe14d');
  }

  // ---------- the race for number 1 ----------

  /** Looks up the leaderboard, so there's always someone just ahead to beat. */
  private findRivals(): void {
    const mode = this.mode;
    const layerHero = this.hero; // a new game makes a new hero: then this answer is old
    this.rivals = [];
    this.leader = undefined;
    this.hud.setRival(null);
    fetchTopScores(`${GAME}-${mode}`, 10).then((top) => {
      if (layerHero !== this.hero || this.state === 'idle') return;
      this.leader = top[0]?.score ?? 0;
      this.rivals = top.filter((e) => e.score > this.score).sort((a, b) => a.score - b.score);
      this.showRival();
    }).catch(() => { /* no internet: just run */ });
  }

  private showRival(): void {
    const next = this.rivals[0];
    this.hud.setRival(next ? { name: next.name, score: next.score, last: this.rivals.length === 1 } : null);
  }

  private checkRivals(): void {
    if (!this.rivals.length || this.score <= this.rivals[0].score) return;
    let passed = this.rivals[0];
    while (this.rivals.length && this.score > this.rivals[0].score) passed = this.rivals.shift()!;
    if (this.rivals.length) this.hud.shout(`YOU PASSED ${passed.name.toUpperCase()}!`, '#9df0e5');
    else {
      this.hud.shout("YOU'RE NUMBER 1!", '#ffe14d');
      this.stage.burst(tmp.set(this.x, 2.5, -1), [0xffe14d, 0xff5a7a, 0x36c5f0, 0xffffff], 50, 9, 0.24);
    }
    sfx.ready();
    this.showRival();
  }

  // ---------- the buddy parade ----------

  /** Hug a goo: he joins the parade, and his colour decides your magic. */
  private hug(it: Item): void {
    this.remove(it);
    const count = it.kind === 'golden' ? 3 : 1;
    const look = it.look ?? 'purple';
    for (let i = 0; i < count; i++) this.addBuddy(look);
    this.hugs += count;
    this.addPoints(it.kind === 'golden' ? 10 : 2, it);
    this.stage.burst(tmp.set(it.x, 1.6, 0), [0xff5a7a, 0xff9bb0, 0xffffff], 14, 5, 0.2, 5);
    if (it.kind === 'golden') sfx.golden();
    else {
      sfx.pop();
      sfx.coin();
    }
    if (this.magic <= 0 && it.kind === 'goo') this.setSpell(MAGIC_OF[look] ?? 'gooey');
    this.fill(MAGIC.GOO * count);
  }

  private setSpell(spell: SpellId): void {
    if (this.spell === spell) return;
    this.spell = spell;
    this.hud.setPower(spell, SPELL_NAME[spell]);
  }

  private addBuddy(look: BuddyLook): void {
    this.buddies.push(look);
    this.hud.setBuddies(this.buddies.length);
    if (this.parade.length >= PARADE_SHOWN) return;
    const m = makeGoo(look, false);
    m.body.rotation.y = Math.PI;
    this.layer.add(m.body);
    this.parade.push(m);
  }

  private dropBuddies(n: number): number {
    const lost = Math.min(n, this.buddies.length);
    this.buddies.length -= lost;
    while (this.parade.length > this.buddies.length) {
      const m = this.parade.pop()!;
      tmp.copy(m.body.position);
      this.stage.burst(tmp, [0xffffff, 0xcf9dff, 0xffc070], 12, 6, 0.2);
      m.body.removeFromParent();
    }
    this.hud.setBuddies(this.buddies.length);
    return lost;
  }

  /** They do what you just did, a moment later: a wave of little jumps. */
  private moveParade(): void {
    this.trail.unshift({ x: this.x, y: this.y, t: this.t });
    while (this.trail.length > 2 && this.trail[this.trail.length - 1].t < this.t - 0.9) this.trail.pop();
    this.parade.forEach((m, i) => {
      const when = this.t - 0.1 - i * 0.085;
      const was = this.trail.find((p) => p.t <= when) ?? this.trail[this.trail.length - 1];
      const hop = Math.abs(Math.sin(this.t * 9 + i * 0.9));
      m.body.position.set(was.x + (i % 2 ? 0.62 : -0.62), Math.max(this.state === 'over' ? 0 : was.y, 0) + hop * 0.35, 1.25 + i * 0.62);
      m.body.scale.set(0.62 - hop * 0.05, 0.54 + hop * 0.1, 0.62 - hop * 0.05);
    });
  }

  /** Through the front door: everyone in the parade is safe. */
  private bringHome(): number {
    const n = this.buddies.length;
    if (!n) return 0;
    this.home += n;
    addSaved(n);
    for (const m of this.parade) {
      this.stage.burst(tmp.copy(m.body.position), [0xff5a7a, 0xffe14d, 0xffffff], 10, 8, 0.22);
      m.body.removeFromParent();
    }
    this.parade = [];
    this.buddies = [];
    this.hud.setBuddies(0);
    this.hud.shout(`${n} ${n === 1 ? 'BUDDY' : 'BUDDIES'} HOME! +${n * 5}`, '#ffb3d1');
    // a big group says thank you with a heart
    if (n >= THANKS && this.hearts < this.R.hearts) {
      this.gainHeart();
      this.hud.shout('THANK YOU! +1 HEART', '#ff9bb0');
    }
    return n * 5;
  }

  // ---------- moves ----------

  move(m: Move): void {
    if (this.state !== 'run' && this.state !== 'king' && this.state !== 'won') return;
    if (m === 'left' || m === 'right') {
      const to = clamp(this.lane + (m === 'left' ? -1 : 1), 0, 2);
      if (to !== this.lane) sfx.duck();
      this.lane = to;
    } else if (m === 'jump') this.wantJump = 0.16;
    else if (m === 'duck') {
      this.ducking = HERO_MOVES.DUCK;
      if (this.y > 0) this.vy = -20; // slam down
      sfx.duck();
    } else this.throwSnow();
  }

  /** A swipe acts the moment the finger has moved far enough, not when it lifts. */
  pointerDown(x: number, y: number): void {
    this.touch = { x, y, time: this.t, used: false };
  }
  pointerMove(x: number, y: number): void {
    const s = this.touch;
    if (!s) return;
    const dx = x - s.x;
    const dy = y - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    this.move(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'duck');
    // keep the finger down and swipe again: that works too
    this.touch = { x, y, time: this.t, used: true };
  }
  pointerUp(): void {
    if (this.touch && !this.touch.used) this.move('throw');
    this.touch = null;
  }

  private throwSnow(): void {
    if (this.cooldown > 0) return;
    this.cooldown = 0.38;
    this.swing = 1;
    this.addShot(false);
    sfx.throw();
  }

  private addShot(big: boolean): void {
    const m = makeBall();
    m.scale.setScalar(big ? 3.4 : 1.35);
    m.position.set(this.x + 0.3, this.y + (big ? 1.8 : 1.1), -0.6);
    this.layer.add(m);
    this.shots.push({ m, big, atKing: big });
  }

  private moveHero(dt: number): void {
    const M = HERO_MOVES;
    this.x += clamp(RUN_LANES[this.lane] - this.x, -M.SIDE * dt, M.SIDE * dt);
    this.wantJump = Math.max(0, this.wantJump - dt);
    this.ducking = Math.max(0, this.ducking - dt);

    if (!this.rope?.pit.alive) this.rope = null;
    if (!this.bubble?.alive) this.bubble = null;
    if (this.rope) {
      this.ride(this.rope);
      return;
    }
    if (this.bubble) {
      // float over the hole, then pop
      this.y += (1.3 + Math.sin(this.t * 5) * 0.15 - this.y) * Math.min(1, dt * 7);
      this.vy = 0;
      this.safe = Math.max(this.safe, 0.6);
      if (this.bubble.z - this.bubble.pit!.half > 0.6) {
        this.bubble = null;
        this.stage.burst(tmp.set(this.x, this.y + 1, 0), [0xaee8ff, 0xffffff], 18, 6, 0.16);
        sfx.pop();
      }
      return;
    }

    const onGround = this.y <= 0 && this.vy <= 0;
    if (onGround) this.jumps = this.hopStreak = 0;
    if (this.wantJump > 0 && (onGround || this.jumps < 1 + this.lv.jump2)) {
      this.wantJump = this.ducking = 0;
      this.jumps++;
      this.vy = this.on('gooey') ? MAGIC.JUMP : M.JUMP;
      sfx.jump();
      this.stage.burst(tmp.set(this.x, this.y + 0.1, 0), [0xffffff, 0xe8dcc0], 7, 3, 0.16);
    }
    this.vy -= M.GRAVITY * dt;
    this.y += this.vy * dt;
    if (this.y <= 0) {
      this.y = 0;
      this.vy = 0;
    }
  }

  // ---------- magic ----------

  private fill(n: number): void {
    if (this.magic > 0 || this.charge >= MAGIC.COST) return;
    this.charge = Math.min(MAGIC.COST, this.charge + n);
    this.hud.setCharge(this.charge / MAGIC.COST);
    if (this.charge >= MAGIC.COST) {
      sfx.ready();
      this.hud.shout('MAGIC READY!', '#ffb3f5');
    }
  }

  private get magicTime(): number {
    return MAGIC.SECONDS + this.lv.magic * 2;
  }

  private on(spell: SpellId): boolean {
    return this.magic > 0 && this.spell === spell;
  }

  cast(): void {
    if (this.charge < MAGIC.COST || (this.state !== 'run' && this.state !== 'king')) return;
    this.charge = 0;
    this.magic = this.magicTime;
    const show = { blocks: ['BLOCK MAGIC!', '#ffe14d'], gooey: ['YOU ARE A GOO!', '#8ff5e6'], frosty: ['FROST MAGIC!', '#b9f2ff'] }[this.spell];
    this.hud.shout(show[0], show[1]);
    this.hud.glow(show[1]);
    this.stage.ring(tmp.set(this.x, 1, 0), 0xffffff, 6, 0.5);
    this.stage.burst(tmp.set(this.x, 1.2, 0), RAINBOW, 60, 11, 0.26);
    sfx.golden();
    if (this.spell === 'frosty') sfx.freeze();
    if (this.spell === 'blocks' && this.king) for (let i = 0; i < 3; i++) this.after(i * 0.35, () => this.king && this.addShot(true));
  }

  private runMagic(dt: number): void {
    if (this.magic <= 0) return;
    this.magic = Math.max(0, this.magic - dt);
    this.hud.setCharge(Math.min(0.99, this.magic / this.magicTime));
    if (Math.random() < 0.6) this.stage.burst(tmp.set(this.x + rand(-0.6, 0.6), this.y + rand(0.2, 1.8), 0.5), [RAINBOW[Math.floor(this.t * 12) % RAINBOW.length]], 1, 1.5, 0.22, 3);

    if (this.spell !== 'gooey') for (const it of [...this.items]) {
      if (!it.alive || it.z < -34) continue;
      if (it.pit) this.coverPit(it, this.spell === 'blocks');
      else if (this.spell === 'frosty') it.roll = 0;
      else if (!GOOD.has(it.kind) && !GOOS.has(it.kind) && !FRIENDS.has(it.kind) && it.kind !== 'gate' && it.z < -1) {
        // walls, logs, beams ... all become coins
        this.remove(it);
        this.stage.burst(tmp.set(it.x, 1, it.z), [0xffc928, 0xffe680, 0xffffff], 14, 7, 0.28);
        const lanes = SHAPE[it.kind][1] > 5 ? [0, 1, 2] : [clamp(Math.round(it.x / 2.4) + 1, 0, 2)];
        for (const l of lanes) this.add('coin', l, it.z);
      }
    }
    if (this.magic > 0) return;
    this.charge = 0;
    this.hud.setCharge(0);
    this.hud.glow(null);
    this.safe = Math.max(this.safe, 1.2); // a moment to get used to normal again
    sfx.pop();
  }

  /** Blocks (or ice) fly in and close the hole. */
  private coverPit(it: Item, gold: boolean): void {
    const p = it.pit!;
    if (p.covered) return;
    p.covered = true;
    p.planks = [0, 1, 2];
    const deck = makeDeck(p.half * 2, gold);
    deck.receiveShadow = true;
    it.root.add(deck);
    for (let i = -1; i <= 1; i++) this.stage.burst(tmp.set(i * 2.4, 0.4, it.z), gold ? [0xffc928, 0xff8cd9] : [0xb5ebff, 0xffffff], 9, 6, 0.3);
    if (gold) sfx.powerUp();
    else sfx.ice();
  }

  // ---------- holes, planks and ropes ----------

  /** Swinging: the rope carries him, dipping in the middle, up at the end. */
  private ride({ pit, hold }: NonNullable<Run['rope']>): void {
    const half = pit.pit!.half;
    const s = clamp((pit.z + half) / (half * 2), 0, 1); // 0 = near edge, 1 = far edge
    this.x += (RUN_LANES[hold.lane] - this.x) * 0.3;
    this.y = 1.25 - Math.sin(s * Math.PI) * 0.85;
    this.vy = 0;
    if (pit.z - half < -1.4) return;
    // let go with a happy hop
    this.rope = null;
    this.vy = 8.5;
    this.jumps = 1;
    this.addPoints(5, pit);
    this.hud.shout('WHEEE! +5', '#9df0e5');
    sfx.jump();
  }

  private checkPits(): void {
    if (this.rope || this.bubble || this.state === 'over') return;
    for (const it of this.items) {
      const p = it.pit;
      if (!p || !it.alive) continue;
      const near = it.z + p.half;
      const far = it.z - p.half;
      // a jump at the edge grabs the rope
      if (!p.covered && near > -1.3 && near < 3.4 && this.y > 0.15) {
        const hold = p.ropes.find((r) => !r.used && Math.abs(RUN_LANES[r.lane] - this.x) < 1.35);
        if (hold) {
          hold.used = true;
          this.lane = hold.lane;
          this.rope = { pit: it, hold };
          this.ducking = 0;
          sfx.powerUp();
          return;
        }
      }
      if (near < 0.4 || far > -0.4 || this.y > 0) continue;
      if (p.planks.some((l) => Math.abs(RUN_LANES[l] - this.x) < 1.15)) continue;
      if (this.star > 0) continue; // giants just step over
      this.fallIn(it);
      return;
    }
  }

  private fallIn(it: Item): void {
    if (this.safe <= 0 && this.hurt('Splash!')) {
      this.fell = true;
      return;
    }
    this.bubble = it;
    this.slowed = 0; // don't make him wait over the hole
    sfx.freeze();
  }

  private drawPit(it: Item): void {
    const p = it.pit!;
    for (const r of p.ropes) {
      const held = this.rope?.hold === r;
      const x = RUN_LANES[r.lane];
      const sway = Math.sin(this.t * 2.2 + r.lane) * 0.25;
      if (held) tmp.set(this.x + 0.1, this.y + 2.2, 0);
      else if (r.used) tmp.set(x + sway, 3, it.z - p.half + 2);
      else tmp.set(x + sway * 0.4, 2.5, it.z + p.half - 0.7);
      r.m.position.set(tmp.x, tmp.y, tmp.z - it.z);
      tmp2.set(x, 10.2, it.z);
      r.string.scale.z = tmp.distanceTo(tmp2) / ROPE_LENGTH;
      r.disc.rotation.x = this.t * (held ? 14 : 2);
      it.root.updateMatrixWorld();
      r.m.lookAt(tmp2);
    }
  }

  /** Is this spot over a hole? Goos won't step into one. */
  private overPit(z: number): boolean {
    return this.items.some((i) => i.pit && i.alive && Math.abs(i.z - z) < i.pit.half + 0.6);
  }

  private drawHero(dt: number): void {
    const h = this.hero;
    const big = this.star > 0 ? 1.55 : 1;
    const size = h.root.scale.x + (0.88 * big - h.root.scale.x) * Math.min(1, dt * 8);
    h.root.scale.setScalar(size);
    const duck = this.ducking > 0 && this.y < 0.6;
    h.root.position.set(this.x, this.y + (duck ? 0.25 : 0), duck ? 0.5 : 0);
    h.root.rotation.set(0, Math.PI, 0);
    const lean = clamp(RUN_LANES[this.lane] - this.x, -1, 1);
    h.root.rotation.z = lean * 0.18;
    h.root.rotation.y = Math.PI - lean * 0.5;
    if (duck) h.root.rotation.x = -1.25; // slide on his back, feet first
    const step = this.t * (9 + this.speed * 0.45);
    const air = this.y > 0.05;
    const s = duck ? 0.2 : Math.sin(step) * 1.05;
    h.legL.rotation.x = air ? -0.9 : s;
    h.legR.rotation.x = air ? 0.7 : -s;
    this.swing = Math.max(0, this.swing - dt * 5);
    h.armL.rotation.x = air ? -2.4 : -s;
    h.armR.rotation.x = this.swing > 0 ? -2.9 + (1 - this.swing) * 2.6 : air ? -2.4 : s;
    h.head.position.y = 12 * 0.115 + (air || duck ? 0 : Math.abs(Math.cos(step)) * 0.05);
    if (this.rope) {
      const p = this.rope.pit;
      const s = clamp((p.z + p.pit!.half) / (p.pit!.half * 2), 0, 1);
      const tilt = Math.cos(s * Math.PI); // legs trail behind, then kick forward
      h.root.rotation.x = tilt * 0.55;
      h.armL.rotation.x = h.armR.rotation.x = -3;
      h.legL.rotation.x = tilt * 0.7 - 0.2;
      h.legR.rotation.x = tilt * 0.7 + 0.25;
    }
    this.bubbleMesh.visible = !!this.bubble;
    this.bubbleMesh.position.set(this.x, this.y + 1.1, 0);
    if (this.state === 'over') {
      if (this.fell) {
        this.y = Math.max(-12, this.y - dt * 13);
        h.root.position.y = this.y;
        h.armL.rotation.x = h.armR.rotation.x = -2.8;
      } else {
        h.root.rotation.x = 1.4;
        h.root.position.y = 0.3;
      }
    }
    // blink while he can't be hurt
    const goo = this.on('gooey');
    h.root.visible = !goo && (this.safe <= 0 || !!this.bubble || this.state === 'over' || Math.floor(this.t * 12) % 2 === 0);
    const me = this.gooMe.body;
    me.visible = goo;
    if (goo) {
      const s = Math.abs(Math.sin(this.t * 9));
      const up = this.y > 0.05 ? 0.12 : 0;
      me.position.set(this.x, this.y + (up ? 0 : s * 0.35), 0);
      me.scale.set(1.1 - s * 0.15 - up, 0.85 + s * 0.2 + up, 1.1 - s * 0.15 - up);
    }
    if (this.star > 0 && Math.random() < 0.5) this.stage.burst(tmp.set(this.x + rand(-1, 1), rand(0.3, 2.6), 0.4), [0xffe14d, 0xff8cd9, 0x7ee0ff], 1, 2, 0.2, 4);
    if (!air && Math.random() < 0.25) this.stage.burst(tmp.set(this.x, 0.1, 0.4), [0xffffff, 0xe8dcc0], 1, 2, 0.14);

    const p = this.pup;
    if (p) {
      p.root.visible = this.guards > 0;
      p.root.position.x += (this.x + (this.lane === 2 ? -1.3 : 1.3) - p.root.position.x) * Math.min(1, dt * 7);
      p.root.position.y = Math.abs(Math.sin(step * 0.6)) * 0.3;
      p.legs.forEach((l, i) => (l.rotation.x = Math.sin(step * 1.2 + (i % 3 ? 0 : Math.PI)) * 0.8));
      p.tail.rotation.z = Math.sin(this.t * 14) * 0.5;
    }
  }

  private showPup(): void {
    if (!this.lv.guard || this.pup) return;
    this.pup = makePup();
    this.pup.root.rotation.y = Math.PI;
    this.pup.root.position.set(1.3, 0, 1);
    this.pup.root.scale.setScalar(0.85);
    this.layer.add(this.pup.root);
  }

  // ---------- things on the road ----------

  add(kind: ItemKind, lane: number, z: number, y?: number, hole?: Pick<Put, 'len' | 'planks' | 'ropes'>): Item {
    const w = WORLDS[this.place];
    const d = w.decor;
    let goo: GooModel | undefined;
    let look: BuddyLook | undefined;
    let pit: Pit | undefined;
    let colors: number[] = [w.dirt, 0xffffff];
    let root: THREE.Object3D;
    const gooOf = (kindOf: BuddyLook | 'bomb') => {
      goo = makeGoo(kindOf, false);
      if (kindOf !== 'bomb') look = kindOf;
      colors = GOO_COLORS[kindOf].slice();
      const g = new THREE.Group();
      g.add(goo.body);
      return g;
    };
    switch (kind) {
      case 'rock': root = makeRock(); break;
      case 'wall': case 'slider': root = makeWall(); break;
      case 'crate': root = makeCrate(); break;
      case 'log': root = makeLog(); break;
      case 'river': root = makeRiver(); break;
      case 'beam': root = makeBeam(); break;
      case 'pit': {
        const len = hole?.len ?? 4;
        root = makePit(len, w.dirt, d === 'crystals' ? 'lava' : d === 'toys' ? 'rug' : 'water');
        pit = { half: len / 2, planks: hole?.planks ?? [], ropes: [] };
        for (const l of pit.planks) {
          const m = makePlank(len);
          m.position.x = RUN_LANES[l];
          root.add(m);
        }
        if (hole?.ropes?.length) root.add(makeArch());
        for (const l of hole?.ropes ?? []) {
          const yo = makeRope();
          root.add(yo.root);
          pit.ropes.push({ lane: l, m: yo.root, string: yo.string, disc: yo.disc, used: false });
        }
        break;
      }
      case 'gate': root = makeGate(); break;
      case 'boulder': root = makeBoulder(); break;
      case 'goo': root = gooOf(BUDDY_LOOKS[Math.floor(Math.random() * 3)]); break;
      case 'bomb': root = gooOf('bomb'); break;
      case 'golden': root = gooOf('gold'); break;
      case 'flyer': root = makePlane(); break;
      case 'coin': root = makeCoin(); break;
      case 'ball': root = makeLob(); break;
      case 'roller': root = makeRoller(); break;
      case 'orb': root = makeBall(); root.scale.setScalar(3); break;
      default: root = makePower(kind);
    }
    const wide = SHAPE[kind][1] > 5;
    const base = kind === 'coin' ? 0.9 : kind === 'boulder' ? 1.05 : kind === 'ball' ? 0.75 : kind === 'roller' ? 0.5 : kind === 'orb' || kind === 'heart' || kind === 'star' || kind === 'magnet' ? 1.2 : 0;
    const it: Item = { kind, root, x: wide ? 0 : RUN_LANES[lane], y: y ?? base, z, roll: 0, t: rand(0, 6), alive: true, goo, look, pit, colors };
    root.position.set(it.x, it.y, z);
    this.layer.add(root);
    this.items.push(it);
    return it;
  }

  private remove(it: Item): void {
    it.alive = false;
    it.root.removeFromParent();
  }

  private spawn(dt: number): void {
    this.untilNext -= this.speed * dt;
    if (!this.gateSent && this.clock >= this.R.length) {
      // the finish gate goes in a clear bit of road
      if (this.untilNext > 0) return;
      this.gateSent = true;
      this.add('gate', 1, FAR);
      this.untilNext = this.speed * 1.1;
    }
    // before a King the road stays empty after the gate
    if (this.gateSent && this.level % LEVELS_PER_WORLD === 0) return;
    if (this.untilNext <= 0) this.untilNext += this.placePattern(FAR);
  }

  /** Puts one obstacle recipe on the road at z. Returns how much road it needs. */
  private placePattern(z: number): number {
    const at = (s: number) => s * this.speed;
    const tier = this.level - 1;
    // the newest tricks come up a bit more often than the old ones
    const open = PATTERNS.map((p, i) => ({ p, i, w: p.tier > tier || i === this.lastPattern ? 0 : p.weight * (p.tier >= tier - 1 ? 1.6 : 1) }));
    let r = Math.random() * open.reduce((s, o) => s + o.w, 0);
    let chosen = open.find((o) => (r -= o.w) <= 0 && o.w > 0) ?? open[0];
    if (this.level === 1 && this.placed < 3) chosen = open[this.placed < 1 ? 0 : 2]; // a gentle start
    this.lastPattern = chosen.i;
    this.placed++;
    const list: Put[] = chosen.p.make(at);
    for (const p of list) {
      const golden = p.kind === 'goo' && Math.random() < 0.1;
      this.add(golden ? 'golden' : p.kind, p.lane, z - p.dz, p.y, p);
    }
    const last = Math.max(...list.filter((p) => p.kind !== 'coin').map((p) => p.dz + (p.len ?? 0) / 2));
    const gap = Math.max(this.R.gapMin, this.R.gap - (this.level - 1) * this.R.gapStep) * rand(0.9, 1.2);
    // a gift floats in the gap now and then
    if (Math.random() < 0.13) {
      const kind = this.hearts < this.R.hearts && Math.random() < 0.45 ? 'heart' : Math.random() < 0.5 ? 'star' : 'magnet';
      this.add(kind, Math.floor(rand(0, 3)), z - last - at(gap * 0.5));
    }
    return last + at(gap);
  }

  private moveItems(dt: number): void {
    const pull = this.magnet > 0 ? 9 : [0, 3.4, 6][this.lv.pull];
    for (const it of this.items) {
      if (!it.alive) continue;
      it.t += dt;
      if (it.kind === 'boulder' && it.z > -32) it.roll = 5;
      if (it.goo && it.z > -24 && !this.on('frosty')) it.roll = this.overPit(it.z + 1) ? 0 : 3; // they run at you!
      it.z += (this.speed + it.roll) * dt;
      const b = it.root;
      if (it.kind === 'slider') it.x = Math.sin(it.t * 1.5) * 2.4;
      if (it.kind === 'coin') {
        b.rotation.y = this.t * 4;
        if (pull && it.z > -pull && it.z < 2) {
          const k = Math.min(1, dt * 9);
          it.x += (this.x - it.x) * k;
          it.y += (this.y + 1 - it.y) * k;
          it.z += (0 - it.z) * k;
        }
      } else if (it.kind === 'ball' || it.kind === 'boulder' || it.kind === 'roller') b.rotation.x += dt * (it.kind === 'roller' ? 9 : 7);
      else if (it.kind === 'orb' || it.kind === 'star' || it.kind === 'magnet' || it.kind === 'heart') {
        b.rotation.y = this.t * 2.5;
        it.y = 1.2 + Math.sin(it.t * 4) * 0.15;
      } else if (it.kind === 'flyer') {
        it.y = 1.6 + Math.sin(it.t * 4) * 0.1;
        b.rotation.z = Math.sin(it.t * 3) * 0.25;
      } else if (it.goo) {
        const g = it.goo;
        const s = Math.abs(Math.sin(it.t * 4));
        g.body.position.y = s * 0.22;
        g.body.scale.set(1.08 - s * 0.1, 0.9 + s * 0.12, 1.08 - s * 0.1);
      }
      b.position.set(it.x, it.y, it.z);

      if (it.pit) this.drawPit(it);
      const hint = it.pit?.ropes.length ? ROPE_HINT : it.pit?.planks.length ? PLANK_HINT : HINTS[it.kind];
      if (hint && this.world === 0 && it.z + (it.pit?.half ?? 0) > -this.speed * 1.9 && it.z < -6 && !this.hinted.has(hint[0])) {
        this.hinted.add(hint[0]);
        this.hud.shout(hint[1], '#ffffff');
      }
      if (it.z - (it.pit?.half ?? 0) > 9) this.remove(it);
      else this.touchCheck(it);
    }
    if (this.items.length > 40 || this.items.some((i) => !i.alive)) this.items = this.items.filter((i) => i.alive);
  }

  private touchCheck(it: Item): void {
    if (!it.alive || this.state === 'over') return;
    if (it.kind === 'gate') {
      if (it.z > 0 && it.t < 900) {
        it.t = 999; // only once
        this.finishLevel();
      }
      return;
    }
    if (it.pit) return; // see checkPits
    const [half, wide, lo, hi] = SHAPE[it.kind];
    if (Math.abs(it.z) > half + 0.35 || Math.abs(it.x - this.x) > wide + 0.3) return;
    if (GOOD.has(it.kind)) {
      const mid = this.y + (this.ducking > 0 ? 0.6 : 1.1);
      if (Math.abs(it.y - mid) < 1.45) this.collect(it);
      return;
    }
    if (FRIENDS.has(it.kind)) {
      if (this.y < 2.2) this.hug(it);
      return;
    }
    const goo = this.on('gooey');
    const tall = this.ducking > 0 || goo ? 1.05 : 2.1;
    if (goo && (GOOS.has(it.kind) || it.kind === 'ball')) {
      // nobody can be grumpy with another goo: they want a hug too
      this.remove(it);
      this.addPoints(4, it);
      if (it.kind === 'bomb') this.addBuddy('purple');
      this.stage.burst(tmp.set(it.x, 1.6, 0), [0xff5a7a, 0xff9bb0, 0xffffff], 14, 5, 0.2, 5);
      this.hud.pop('hug!', this.stage.toScreen(tmp.set(it.x, 2.6, 0), scr));
      sfx.coin();
      return;
    }
    if (this.y >= hi || this.y + tall <= lo) return; // cleared it!
    if ((this.star > 0 && it.kind !== 'river') || (this.on('frosty') && GOOS.has(it.kind))) {
      this.smash(it);
      return;
    }
    if (GOOS.has(it.kind) && this.vy < 0 && this.y > 0.25) {
      this.stomp(it);
      return;
    }
    this.bonk(it);
  }

  private collect(it: Item): void {
    this.remove(it);
    if (it.kind === 'coin') {
      this.coins++;
      this.addPoints(1 + this.lv.rich);
      this.fill(MAGIC.COIN);
      this.stage.burst(tmp.set(it.x, it.y, 0), [0xffe14d], 3, 4, 0.13);
      sfx.coin();
      return;
    }
    this.stage.burst(tmp.set(it.x, it.y, 0), [0xffe14d, 0xffffff], 20, 7);
    if (it.kind === 'orb') {
      this.addShot(true);
      this.swing = 1;
      this.hud.shout('POWER SNOWBALL!', '#b9f2ff');
      sfx.avalanche();
      return;
    }
    sfx.powerUp();
    if (it.kind === 'heart') {
      this.gainHeart();
      this.hud.shout('+1 HEART!', '#ff9bb0');
    } else if (it.kind === 'star') {
      this.star = this.starTime;
      this.hud.shout('GIANT! SMASH IT ALL!', '#ffe14d');
      sfx.golden();
    } else {
      this.magnet = 9;
      this.hud.shout('COIN MAGNET!', '#ffe14d');
    }
  }

  private get starTime(): number {
    return 5.5 + this.lv.star2 * 2;
  }

  private smash(it: Item): void {
    this.remove(it);
    this.stage.burst(tmp.set(it.x, 1, it.z), [...it.colors, 0xffffff, 0xffe14d], 26, 10, 0.32);
    this.stage.shake(0.25, 0.15);
    this.addPoints(2, it);
    sfx.boom();
  }

  private stomp(it: Item): void {
    this.vy = HERO_MOVES.JUMP * 0.86;
    this.jumps = 1;
    this.hopStreak++;
    this.splat(it, this.hopStreak - 1);
    sfx.stomp();
    if (this.hopStreak > 1) this.hud.shout(`HOP x${this.hopStreak}!`, '#ff9be0');
  }

  private splat(it: Item, bonus = 0): void {
    if (!it.alive) return;
    this.remove(it);
    this.stomps++;
    this.fill(MAGIC.GOO);
    this.addPoints(2 + bonus, it);
    this.stage.burst(tmp.set(it.x, 0.8, it.z), [it.colors[0], it.colors[0], it.colors[1], 0xffffff], 20, 7, 0.24);
    if (it.kind === 'bomb') this.boom(it);
  }

  /** Boom Goos and boom boxes clear everything near them. */
  private boom(at: Item): void {
    sfx.boom();
    tmp2.set(at.x, 1, at.z);
    this.stage.ring(tmp2, 0xffc04d, 5);
    this.stage.burst(tmp2, [0xff7a1f, 0xffd23f, 0xffffff, 0x555566], 34, 11, 0.32);
    this.stage.shake(0.3, 0.25);
    for (const o of [...this.items]) {
      if (!o.alive || o === at || GOOD.has(o.kind) || o.kind === 'river' || o.kind === 'gate' || o.pit || FRIENDS.has(o.kind) || Math.abs(o.z - at.z) > 5) continue;
      if (GOOS.has(o.kind)) this.splat(o);
      else {
        this.remove(o);
        this.addPoints(1, o);
        this.stage.burst(tmp.set(o.x, 1, o.z), o.colors, 12, 8, 0.3);
      }
    }
  }

  private bonk(it: Item): void {
    if (this.safe > 0 || this.rope || this.bubble) return;
    if (it.kind !== 'river' && it.kind !== 'beam') this.remove(it);
    this.stage.burst(tmp.set(this.x, 1, -0.4), [...it.colors, 0xffffff], 22, 7);
    this.hurt(it.kind === 'river' ? 'Splash!' : 'Bonk!');
  }

  /** Lose a heart (or let the pup take it). Returns true if that was the last one. */
  private hurt(what: string): boolean {
    this.safe = this.R.safe;
    if (this.guards > 0) {
      this.guards--;
      sfx.bark();
      this.hud.shout('PUP SAVED YOU!', '#d9c4ff');
      return false;
    }
    this.slowed = 1;
    // a bump also scares some buddies away
    if (this.buddies.length) {
      const lost = this.dropBuddies(3);
      this.hud.shout(`${lost} ${lost === 1 ? 'BUDDY' : 'BUDDIES'} RAN OFF!`, '#ffc0ca');
    }
    this.hearts--;
    this.hud.setHearts(this.hearts);
    this.hud.hurt();
    this.stage.shake(0.5, 0.3);
    sfx.hurt();
    if (this.hearts > 0) return false;
    this.state = 'over';
    this.touch = null;
    music.stop();
    sfx.gameOver();
    this.hud.banner('Oh no!', what, '#ffffff');
    this.after(2, () => this.onOver({
      game: GAME, score: this.score, mode: this.mode, level: this.level, leader: this.leader, summary: `Level ${this.level} · ${Math.floor(this.meters)} metres · ${this.home} buddies home · ${this.score} points`,
    }));
    return true;
  }

  private gainHeart(): void {
    this.hearts = Math.min(MAX_HEARTS, this.hearts + 1);
    this.hud.setHearts(this.hearts);
  }

  private addPoints(n: number, at?: Item): void {
    this.points += n;
    if (at) this.hud.pop(`+${n}`, this.stage.toScreen(tmp.set(at.x, 2, at.z), scr));
  }

  private moveShots(dt: number): void {
    for (const s of [...this.shots]) {
      const p = s.m.position;
      p.z -= 38 * dt;
      s.m.rotation.x -= dt * 12;
      let gone = p.z < -52;
      const k = this.king;
      if (k) {
        // near the King, snow curves toward him
        p.x += (k.root.position.x - p.x) * Math.min(1, dt * (s.atKing ? 7 : 3));
        if (p.z < KING_Z + 1.6 && Math.abs(p.x - k.root.position.x) < 2.6) {
          this.hitKing(s.big ? 6 : 1);
          gone = true;
        }
      }
      if (!gone && !s.big) for (const it of this.items) {
        if (!it.alive || GOOD.has(it.kind) || LOW.has(it.kind)) continue;
        if (Math.abs(it.z - p.z) > SHAPE[it.kind][0] + 0.6 || Math.abs(it.x - p.x) > SHAPE[it.kind][1] + 0.35) continue;
        gone = true;
        if (GOOS.has(it.kind)) {
          this.splat(it);
          sfx.splat();
        } else if (it.kind === 'crate') {
          this.remove(it);
          this.boom(it);
        } else if (it.kind === 'ball') {
          this.remove(it);
          this.addPoints(1, it);
          this.stage.burst(p, [0x8be028, 0xd4ff8a], 16, 6);
          sfx.splat();
        }
        break;
      }
      if (gone) {
        this.stage.burst(p, [0xffffff, 0xdff1ff], s.big ? 26 : 6, s.big ? 8 : 4, 0.18);
        s.m.removeFromParent();
        this.shots.splice(this.shots.indexOf(s), 1);
      }
    }
  }

  // ---------- the King ----------

  private addKing(): void {
    this.state = 'king';
    const w = WORLDS[this.place].king;
    const model = makeKing(String(this.place), w.body);
    const root = new THREE.Group();
    root.add(model.body);
    root.position.set(0, 14, KING_Z);
    this.layer.add(root);
    const hp = Math.round(this.R.kingHp * (1 + this.world * 0.3));
    this.king = { model, root, hp, max: hp, t: 0, wait: 2.6, turn: 0, wobble: 0 };
    this.hud.setBoss(1, w.name);
    this.hud.banner(w.name + '!', keys ? 'Dodge! Click to throw snow!' : 'Dodge! Tap to throw snow!', '#ff8f8f');
    music.setMood(this.place, true);
    sfx.bossAppear();
  }

  private moveKing(dt: number): void {
    const k = this.king!;
    k.t += dt;
    k.wobble = Math.max(0, k.wobble - dt * 3);
    const s = Math.abs(Math.sin(k.t * 3));
    const drop = Math.max(0, 14 - k.t * 16); // he falls from the sky
    if (drop === 0 && k.t - dt < 0.88) this.stage.shake(0.6, 0.4);
    k.root.position.set(Math.sin(k.t * 0.9) * 2.6, drop + s * 0.7, KING_Z);
    k.root.scale.set(1.05 - s * 0.08, 0.94 + s * 0.1, 1.05 - s * 0.08);
    k.root.rotation.z = Math.sin(k.wobble * 18) * k.wobble * 0.3;
    k.model.mat.emissive.setHex(k.wobble > 0.7 ? 0x666666 : 0);
    if (this.on('frosty')) k.model.mat.emissive.setHex(0x1a5a88); // frozen: no attacks
    else k.wait -= dt;
    if (k.wait > 0) return;
    k.wait = this.R.kingGap * rand(0.9, 1.1);
    k.turn++;
    k.wobble = 0.5;
    this.attack(k.turn);
    // later Kings do two things quickly one after the other
    if (this.world >= 2 && k.turn % 3 === 0) {
      this.after(0.95, () => this.king && this.attack(1));
      k.wait += 0.9;
    }
  }

  /** Red stripes show where it's coming, a moment before it does. */
  private attack(turn: number): void {
    const fast = Math.min(36, this.speed + (this.mode === 'hard' ? 9 : 7));
    const roll = Math.max(3, fast - this.speed);
    const orb = turn % 3 === 0;
    const wide = this.world > 0 && !orb && Math.random() < 0.4;
    const warn = this.mode === 'hard' ? 0.5 : 0.8;
    sfx.warn();
    if (wide) {
      const duck = this.world > 1 && Math.random() < 0.45;
      this.warnLane(0, 7.6, warn, () => (this.add(duck ? 'beam' : 'roller', 1, KING_Z + 2).roll = roll));
      this.hud.shout(duck ? 'DUCK!' : 'JUMP!', '#ffffff');
      return;
    }
    const free = Math.floor(rand(0, 3));
    let lanes = [0, 1, 2].filter((l) => l !== free);
    if (this.mode === 'easy' && this.world === 0 && turn < 5) lanes = [this.lane]; // go easy at first
    for (const l of lanes) this.warnLane(RUN_LANES[l], 2, warn, () => (this.add('ball', l, KING_Z + 2).roll = roll));
    if (orb) this.after(warn, () => this.king && (this.add('orb', lanes.includes(free) ? (lanes[0] + 1) % 3 : free, KING_Z - 1).roll = roll));
  }

  private warnLane(x: number, wide: number, left: number, go: () => void): void {
    const m = new THREE.Mesh(stripe, new THREE.MeshBasicMaterial({ color: 0xff2442, transparent: true, opacity: 0.4, depthWrite: false }));
    m.scale.set(wide, 1, 19);
    m.position.set(x, 0.06, KING_Z + 11);
    this.layer.add(m);
    this.markers.push({ m, left, go });
  }

  private moveMarkers(dt: number): void {
    for (const k of [...this.markers]) {
      k.left -= dt;
      (k.m.material as THREE.MeshBasicMaterial).opacity = 0.3 + Math.sin(this.t * 22) * 0.18;
      if (k.left > 0) continue;
      k.m.removeFromParent();
      (k.m.material as THREE.Material).dispose();
      this.markers.splice(this.markers.indexOf(k), 1);
      if (this.king) k.go();
    }
  }

  private hitKing(damage: number): void {
    const k = this.king;
    if (!k || k.t < 0.9) return;
    k.hp -= damage;
    k.wobble = 1;
    this.addPoints(damage > 1 ? 5 : 1);
    this.hud.setBoss(Math.max(0, k.hp / k.max));
    const c = WORLDS[this.place].king.body;
    this.stage.burst(tmp.set(k.root.position.x, 3, KING_Z + 1.8), [c[0], c[1]], damage > 1 ? 40 : 10, 8, 0.3);
    if (damage > 1) this.stage.shake(0.4, 0.3);
    sfx.bossHit();
    if (k.hp > 0) return;

    this.king = null;
    k.root.removeFromParent();
    for (const m of this.markers) m.m.removeFromParent();
    this.markers = [];
    for (const it of this.items) if (!GOOD.has(it.kind)) this.remove(it);
    this.state = 'won';
    const prize = 25 + this.world * 15;
    this.addPoints(prize);
    this.hud.setBoss(null);
    this.hud.banner(`${WORLDS[this.place].king.name} SPLATTED!`, `+${prize} points`, '#ffe14d');
    sfx.bossDefeated();
    const x = k.root.position.x;
    for (let i = 0; i < 4; i++) this.after(i * 0.15, () => this.stage.burst(tmp.set(x + rand(-1.5, 1.5), rand(1, 4), KING_Z), [...c, 0xffffff, 0xffc928], 45, 11, 0.36));
    // he drops his treasure: coins everywhere
    for (let i = 0; i < 24; i++) this.add('coin', i % 3, KING_Z - Math.floor(i / 3) * 2.2);
    this.after(3.4, () => {
      this.state = 'choose';
      this.touch = null;
      this.hud.choose(this.offer(), this.lv, (id) => this.take(id as RunUpgradeId | null));
    });
  }

  offer(): Upgrade[] {
    const open = RUN_UPGRADES.filter((u) => (u.id === 'heart' ? this.hearts < MAX_HEARTS : this.lv[u.id as RunUpgradeId] < u.max));
    const out: Upgrade[] = [];
    // hurt? then a heart is always one of the choices
    const heart = open.findIndex((u) => u.id === 'heart');
    if (heart >= 0 && this.hearts < this.R.hearts) out.push(...open.splice(heart, 1));
    while (out.length < 3 && open.length) out.push(...open.splice(Math.floor(Math.random() * open.length), 1));
    return out;
  }

  take(id: RunUpgradeId | null): void {
    if (this.state !== 'choose') return;
    if (id === 'heart') this.gainHeart();
    if (id) this.lv[id]++;
    this.hud.setLoot(RUN_UPGRADES, this.lv);
    sfx.pick();
    this.state = 'won';
    this.level++;
    sfx.newWorld();
    this.hud.fade(() => {
      if (this.state !== 'won') return; // went home meanwhile
      for (const it of this.items) this.remove(it);
      this.stage.setWorld(this.place);
      this.enterWorld();
    });
  }

  // ---------- the loop ----------

  step(dt: number): void {
    if (this.state === 'idle') return;
    this.t += dt;
    for (const task of [...this.tasks]) {
      task.in -= dt;
      if (task.in > 0) continue;
      const i = this.tasks.indexOf(task);
      if (i < 0) continue;
      this.tasks.splice(i, 1);
      task.run();
    }
    if ((this.state as State) === 'idle') return;
    const still = this.state === 'over' || this.state === 'choose';

    // speed: a bit faster all the time, slower for a moment after a bonk
    const R = this.R;
    this.slowed = Math.max(0, this.slowed - dt);
    const want = still ? 0 : this.fullSpeed * (1 - this.slowed * 0.55) * (this.star > 0 ? 1.15 : 1) * (this.on('frosty') ? 0.6 : 1);
    this.speed += (want - this.speed) * Math.min(1, dt * (still ? 4 : 6));
    this.stage.roadSpeed = this.speed;

    if (!still) {
      this.meters += this.speed * dt;
      this.cooldown = Math.max(0, this.cooldown - dt);
      this.safe = Math.max(0, this.safe - dt);
      const hadStar = this.star > 0;
      this.star = Math.max(0, this.star - dt);
      if (hadStar && !this.star) this.safe = Math.max(this.safe, 1); // shrink safely
      this.magnet = Math.max(0, this.magnet - dt);
      this.hud.setTimers({ star: this.star, magnet: this.magnet }, { star: this.starTime, magnet: 9 });
      this.moveHero(dt);
      this.runMagic(dt);
      if (this.state === 'run') {
        this.clock += dt;
        this.spawn(dt);
      }
      this.moveItems(dt);
      this.checkPits();
      this.moveShots(dt);
      this.moveMarkers(dt);
      if (this.king) this.moveKing(dt);
      this.score = Math.floor(this.meters / 10) + this.points;
      this.hud.setScore(this.score);
      this.checkRivals();
      this.hud.setWave(`LEVEL ${this.level}${this.mode === 'hard' ? ' HARD' : ''}`, this.state === 'run' ? this.clock / (R.length - FAR / this.speed) : 1);
    }
    else if (this.speed > 0.05) {
      // slowing to a stop: things on the road still slide along with it
      for (const it of this.items) {
        it.z += this.speed * dt;
        it.root.position.z = it.z;
      }
    }
    this.stage.setHoles(this.items.filter((i) => i.pit && i.alive).map((i) => [i.z - i.pit!.half, i.z + i.pit!.half]));
    this.drawHero(dt);
    this.moveParade();
    this.stage.followX = this.x;
  }
}

const tmp = new V();
const tmp2 = new V();
const scr = { x: 0, y: 0, k: 1 };
const stripe = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
