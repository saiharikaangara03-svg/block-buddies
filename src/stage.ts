// The "theatre": camera, lights, the 3D place around the fort, weather, and
// all the flying bits (goo splats, snow puffs, sparks). It knows nothing about
// rules or scores — game.ts tells it what to show. Like a view layer.

import * as THREE from 'three';
import { LANES } from './config';
import { cloudGeo, crystalGeo, decorGeo, flameGeo, glowMat, makeFort, mesh, paintMat, ruinGeo, torchGeo, tuftGeo, type Fort } from './models';
import { Vox } from './voxel';
import { WORLDS, type World } from './worlds';

/** Where a path is at distance z. Paths wiggle a little, and goos follow them. */
export function pathX(lane: number, z: number): number {
  return LANES[lane] + Math.sin(z * 0.24 + lane * 2.1) * 1.3 * Math.min(1, -z / 12);
}

interface Spot { x: number; z: number; s: number; a: number }

function rng(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) & 0xfffffff) / 0x10000000;
}

/** Ground height in blocks: flat where the game happens, hills around it. */
function heightAt(x: number, z: number): number {
  const wave = Math.sin(x * 0.35 + z * 0.11) + Math.cos(z * 0.27 - x * 0.13);
  const side = Math.max(0, Math.abs(x) - 11) * 0.42;
  const back = Math.max(0, -z - 37) * 0.5;
  const behind = Math.max(0, z - 15) * 0.4;
  const h = side + back + behind;
  return h > 0 ? Math.max(0, Math.min(9, Math.round(h + wave * 0.8))) : 0;
}

/** Holes in Goo Run's road: [z of the far edge, z of the near edge] each. */
const MAX_HOLES = 6;
const holes = { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector2(1, -1)) };

/** Makes a material that simply isn't drawn inside the holes. A tiny extra test
 *  runs on the graphics card for every pixel: "am I over a hole? then skip me". */
function withHoles<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.holes = holes;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoad;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 roadAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        roadAt = instanceMatrix * roadAt;
      #endif
      vRoad = (modelMatrix * roadAt).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRoad;
      uniform vec2 holes[${MAX_HOLES}];`).replace('void main() {', `void main() {
      if (abs(vRoad.x) < 7.97) for (int i = 0; i < ${MAX_HOLES}; i++) if (vRoad.z > holes[i].x && vRoad.z < holes[i].y) discard;`);
  };
  return m;
}
const roadMat = withHoles(paintMat.clone());

const MAX_BITS = 420;
const ROAD = 48; // length of one piece of running road

export type View = 'title' | 'play' | 'run';

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 160);
  readonly fort: Fort;
  view: View = 'title';
  /** Goo Run: the hero's x (the camera follows) and how fast the road slides by. */
  followX = 0;
  roadSpeed = 0;
  world = -1;

  private canvas: HTMLCanvasElement;
  private sun = new THREE.DirectionalLight();
  private sky = new THREE.HemisphereLight();
  private place = new THREE.Group(); // mountains, clouds, weather: always there
  private field = new THREE.Group(); // the fort's battlefield
  private road = new THREE.Group(); // Goo Run's endless road
  private streaks: THREE.InstancedMesh;
  private roadBits: THREE.Group[] = [];
  private owned: { dispose(): void }[] = [];
  private clouds: THREE.Object3D[] = [];
  private weather!: THREE.Points;
  private lava: THREE.Mesh | null = null;
  private streakZ = Array.from({ length: 26 }, (_x, i) => 8 - i * 2.7);
  private t = 0;
  private shakeLeft = 0;
  private shakePower = 0;
  private fortFlash = 0;
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private camPos = new THREE.Vector3(0, 9, 14);
  private camLook = new THREE.Vector3();
  private camFrom = new THREE.Vector3();
  private camLookFrom = new THREE.Vector3();
  private camT = 1;

  // little flying cubes: one InstancedMesh, so hundreds cost one draw call
  private bits: THREE.InstancedMesh;
  private bitData = Array.from({ length: MAX_BITS }, () => ({ life: 0, max: 1, size: 0, grav: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0 }));
  private bitNext = 0;
  private rings: { m: THREE.Mesh; life: number; max: number; size: number }[] = [];
  private decals: { m: THREE.Mesh; life: number }[] = [];
  private decalNext = 0;

  // if the device struggles, lower the picture quality a notch at a time
  private slow = 0;
  private quality = 0;
  private ratio = Math.min(window.devicePixelRatio || 1, 2);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1536);
    const c = this.sun.shadow.camera;
    c.left = -20; c.right = 20; c.top = 24; c.bottom = -20; c.near = 1; c.far = 90;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.bias = -0.0005;
    this.sun.position.set(-14, 30, 6);
    this.sun.target.position.set(0, 0, -11);
    this.scene.add(this.sun, this.sun.target, this.sky, this.place, this.field, this.road);

    this.fort = makeFort();
    this.fort.root.traverse((o) => (o.receiveShadow = true));
    this.scene.add(this.fort.root);

    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), MAX_BITS);
    this.bits.frustumCulled = false;
    this.bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_BITS; i++) {
      this.bits.setMatrixAt(i, HIDE);
      this.bits.setColorAt(i, new THREE.Color(1, 1, 1));
    }
    this.scene.add(this.bits);

    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      m.visible = false;
      this.scene.add(m);
      this.rings.push({ m, life: 0, max: 1, size: 1 });
    }
    const blob = new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(blob, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.visible = false;
      this.scene.add(m);
      this.decals.push({ m, life: 0 });
    }

    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, fog: false }), 26);
    this.streaks.frustumCulled = false;
    this.scene.add(this.streaks);

    this.setWorld(0);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  // ---------- building the place ----------

  setWorld(index: number): void {
    if (index === this.world) return;
    this.world = index;
    const w = WORLDS[index];
    this.owned.forEach((o) => o.dispose());
    this.owned = [];
    this.place.clear();
    this.field.clear();
    this.road.clear();
    this.clouds = [];
    this.lava = null;

    this.scene.fog = new THREE.Fog(w.fog, 34, 82);
    this.scene.background = this.keep(skyTexture(w));
    this.sun.color.setHex(w.sun);
    this.sun.intensity = w.sunPower;
    this.sky.color.setHex(w.ambient[0]);
    this.sky.groundColor.setHex(w.ambient[1]);
    this.sky.intensity = w.ambientPower;

    this.buildGround(w);
    this.buildMountains(w);
    this.buildDecor(w);
    this.buildRoad(w);
    this.buildWeather(w);
  }

  private keep<T extends { dispose(): void }>(o: T): T {
    this.owned.push(o);
    return o;
  }

  private buildGround(w: World): void {
    const v = new Vox();
    for (let x = -34; x < 34; x++) {
      for (let z = -50; z < 27; z++) {
        const h = heightAt(x + 0.5, z + 0.5);
        const near = LANES.some((_l, i) => Math.abs(pathX(i, z + 0.5) - (x + 0.5)) < 1.15);
        const onPath = near && z < 0 && h === 0;
        const c = onPath ? w.path : w.ground;
        const alt = (Math.floor(x / 2) + Math.floor(z / 2)) & 1;
        v.set(x, h - 1, z, c[alt]);
        for (let y = Math.max(-1, h - 3); y < h - 1; y++) v.set(x, y, z, w.dirt);
      }
    }
    const m = mesh(this.keep(v.geometry(1, 0.035)), paintMat, false);
    m.receiveShadow = true;
    this.field.add(m);

    if (w.decor === 'crystals') {
      // glowing lava streams between the paths
      const l = new Vox();
      for (const s of [-1, 1]) for (let z = -36; z < -2; z++) {
        const cx = Math.round(s * 8.6 + Math.sin(z * 0.3 + s) * 0.9);
        l.set(cx, 0, z, 0xffa62b).set(cx + 1, 0, z, z % 3 ? 0xff5a1f : 0xffd23f);
      }
      this.lava = mesh(this.keep(l.geometry(1, 0.1)), glowMat, false);
      this.lava.scale.y = 0.08;
      this.field.add(this.lava);
    }
  }

  private buildMountains(w: World): void {
    const v = new Vox();
    const r = rng(41 + this.world);
    for (let i = 0; i < 17; i++) {
      const a = (i / 17) * Math.PI * 2;
      const cx = Math.round(Math.sin(a) * (21 + r() * 4));
      const cz = Math.round(-Math.cos(a) * (19 + r() * 4)) - 4;
      const tall = 4 + Math.floor(r() * 4);
      const flat = w.decor === 'cacti';
      const temple = w.decor === 'toys'; // giant stacks of books
      for (let y = 0; y < tall; y++) {
        const rad = flat ? 4 - (y > tall / 2 ? 1 : 0) : Math.ceil((tall - y) * 0.75);
        if (temple) {
          const book = [0xf07a9a, 0x6fb7f5, 0xffd75e, 0x8bd48a, 0xb79cf5][(i + y) % 5];
          const off = ((i * 7 + y * 5) % 3) - 1;
          v.box(cx - 4 + off, y, cz - 3, 8, 1, 6, book);
          continue;
        }
        const cap = flat ? y % 3 === 2 : y > tall - 3 && tall > 4;
        v.box(cx - rad, y, cz - rad, rad * 2, 1, rad * 2, w.far[cap ? 1 : 0]);
      }
    }
    const m = mesh(this.keep(v.geometry(3, 0.04)), paintMat, false);
    m.position.y = -2;
    this.place.add(m);
  }

  private buildDecor(w: World): void {
    const r = rng(97 + this.world * 13);
    const spots: Spot[] = [];
    for (let tries = 0; spots.length < 44 && tries < 600; tries++) {
      const x = (r() * 2 - 1) * 30;
      const z = -46 + r() * 66;
      if (Math.abs(x) < 10.5 && z > -39 && z < 17) continue;
      if (Math.abs(x) < 15 && z > -3) continue; // don't block the camera
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 3)) continue;
      spots.push({ x, z, s: 0.85 + r() * 0.6, a: Math.floor(r() * 4) * (Math.PI / 2) });
    }
    const scatter = (g: THREE.BufferGeometry, m: THREE.Material, list: Spot[], shadow: boolean) => this.scatter(this.field, g, m, list, shadow, heightAt);
    const shapes = decorGeo[w.decor]();
    shapes.forEach((g, i) => scatter(g, paintMat, spots.filter((_s, k) => k % shapes.length === i), true));
    if (w.decor === 'crystals') scatter(crystalGeo(), glowMat, spots.filter((_s, k) => k % 2 === 0).map((s) => ({ ...s, x: s.x + 1.4, s: s.s * 0.9 })), false);

    const tufts: Spot[] = [];
    while (tufts.length < 70) {
      const x = (r() * 2 - 1) * 13;
      const z = -38 + r() * 35;
      if (LANES.some((_l, i) => Math.abs(pathX(i, z) - x) < 1.6)) continue;
      tufts.push({ x, z, s: 0.7 + r() * 0.7, a: r() * 6 });
    }
    scatter(tuftGeo(w.decor), paintMat, tufts, false);

    if (w.clouds) {
      for (let i = 0; i < 7; i++) {
        const c = mesh(cloudGeo(), cloudMat, false);
        c.position.set((r() * 2 - 1) * 45, 15 + r() * 7, -30 - r() * 28);
        c.scale.setScalar(0.7 + r() * 0.7);
        this.clouds.push(c);
        this.place.add(c);
      }
    }
  }

  /** Plant copies of one shape in many spots (one draw call for all of them). */
  private scatter(into: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, list: Spot[], shadow: boolean, height: (x: number, z: number) => number): void {
    const im = this.keep(new THREE.InstancedMesh(g, m, list.length));
    const o = new THREE.Object3D();
    list.forEach((p, i) => {
      o.position.set(p.x, height(p.x, p.z), p.z);
      o.rotation.y = p.a;
      o.scale.setScalar(p.s);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    });
    im.castShadow = shadow;
    im.computeBoundingSphere();
    into.add(im);
  }

  /** Goo Run's road: the same piece three times in a row. When a piece slides
   *  behind the camera it jumps to the front, like a treadmill. */
  private buildRoad(w: World): void {
    const turn = (Math.PI * 2) / ROAD; // whole waves per piece, so the ends match up
    const height = (x: number, z: number) => {
      const side = (Math.abs(x) - 7.5) * 0.5;
      return side > 0 ? Math.max(0, Math.min(8, Math.round(side + Math.sin(z * turn * 3 + x * 0.5) + Math.cos(z * turn * 2 - x * 0.3) * 0.8))) : 0;
    };
    const v = new Vox();
    for (let x = -26; x < 26; x++) for (let z = 0; z < ROAD; z++) {
      const h = height(x + 0.5, z + 0.5);
      const on = Math.abs(x + 0.5) < 4;
      const alt = (Math.floor(x / 2) + Math.floor(z / 2)) & 1;
      const c = Math.abs(x + 0.5) === 4.5 ? w.dirt : on ? w.path[alt] : w.ground[alt];
      v.set(x, h - 1, z, c);
      for (let y = Math.max(-1, h - 3); y < h - 1; y++) v.set(x, y, z, w.dirt);
    }
    const g = this.keep(v.geometry(1, 0.035));
    const dashes: Spot[] = [];
    for (let z = 1; z < ROAD; z += 4) for (const x of [-1.2, 1.2]) dashes.push({ x, z, s: 1, a: 0 });
    const r = rng(7 + this.world);
    const spots: Spot[] = [];
    while (spots.length < 26) spots.push({ x: (r() < 0.5 ? -1 : 1) * (8 + r() * 15), z: r() * ROAD, s: 0.8 + r() * 0.6, a: w.decor === 'toys' ? (r() - 0.5) * 0.9 : r() * 6 }); // toys look at you
    const tufts: Spot[] = [];
    while (tufts.length < 34) tufts.push({ x: (r() < 0.5 ? -1 : 1) * (5.2 + r() * 4), z: r() * ROAD, s: 0.8 + r() * 0.7, a: r() * 6 });
    // the toy room has dominoes and star lamps beside the road
    const ruins: Spot[] = [];
    const torches: Spot[] = [];
    for (const s of [-1, 1]) {
      for (let z = 3; z < ROAD; z += 6) if (r() < 0.7) ruins.push({ x: s * 4.7, z, s: 1, a: 0 });
      for (let z = s > 0 ? 6 : 18; z < ROAD; z += 24) torches.push({ x: s * 5.6, z, s: 1, a: 0 });
    }
    const shapes = decorGeo[w.decor]();
    this.roadBits = [0, 1, 2].map((i) => {
      const piece = new THREE.Group();
      const m = mesh(g, roadMat, false);
      m.receiveShadow = true;
      piece.add(m);
      shapes.forEach((s, k) => this.scatter(piece, s, paintMat, spots.filter((_p, j) => j % shapes.length === k), true, height));
      if (w.decor === 'crystals') this.scatter(piece, crystalGeo(), glowMat, spots.filter((_p, j) => j % 2 === 0).map((p) => ({ ...p, x: p.x + 1.3 })), false, height);
      this.scatter(piece, tuftGeo(w.decor), roadMat, tufts, false, height);
      if (w.decor === 'toys') {
        this.scatter(piece, dashGeo, dashMat, dashes, false, () => 0.02);
        this.scatter(piece, ruinGeo(), roadMat, ruins, true, () => 0);
        this.scatter(piece, torchGeo(), roadMat, torches, true, () => 0);
        this.scatter(piece, flameGeo(), flameMat, torches, false, () => 0);
      } else this.scatter(piece, dashGeo, dashMat, dashes, false, () => 0.02);
      piece.position.z = 14 - ROAD * (i + 1);
      this.road.add(piece);
      return piece;
    });
    this.showParts();
  }

  /** Only the scenery for the current game is drawn. */
  private showParts(): void {
    const run = this.view === 'run';
    this.road.visible = run;
    this.field.visible = this.fort.root.visible = !run;
    this.streaks.visible = run && !this.calm;
  }

  private buildWeather(w: World): void {
    const n = { snow: 90, blizzard: 420, dust: 160, embers: 170 }[w.weather];
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      p[i * 3] = (Math.random() * 2 - 1) * 20;
      p[i * 3 + 1] = Math.random() * 14;
      p[i * 3 + 2] = 8 - Math.random() * 38;
    }
    const g = this.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const color = w.weather === 'embers' ? 0xffa040 : w.weather === 'dust' ? 0xfff0cc : 0xffffff;
    const m = this.keep(new THREE.PointsMaterial({ color, size: w.weather === 'dust' ? 0.12 : 0.17, transparent: true, opacity: 0.85 }));
    this.weather = new THREE.Points(g, m);
    this.weather.frustumCulled = false;
    this.place.add(this.weather);
  }

  // ---------- effects ----------

  /** Burst of little cubes. */
  burst(at: THREE.Vector3, colors: number[], count: number, power = 6, size = 0.2, grav = 16): void {
    if (this.quality > 1) count = Math.ceil(count / 2);
    for (let i = 0; i < count; i++) {
      const b = this.bitData[this.bitNext];
      const a = Math.random() * Math.PI * 2;
      const up = Math.random();
      b.p.copy(at);
      b.v.set(Math.cos(a) * power * (0.3 + Math.random() * 0.7), power * (0.35 + up * 0.8), Math.sin(a) * power * (0.3 + Math.random() * 0.7));
      b.max = b.life = 0.5 + Math.random() * 0.45;
      b.size = size * (0.6 + Math.random() * 0.8);
      b.grav = grav;
      b.r = Math.random() * 6;
      this.bits.setColorAt(this.bitNext, tmpC.setHex(colors[i % colors.length]));
      this.bitNext = (this.bitNext + 1) % MAX_BITS;
    }
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }

  /** An expanding, fading bubble — explosions and icy blasts. */
  ring(at: THREE.Vector3, color: number, size: number, dur = 0.35): void {
    const r = this.rings.find((x) => x.life <= 0) ?? this.rings[0];
    r.life = r.max = dur;
    r.size = size;
    r.m.position.copy(at);
    (r.m.material as THREE.MeshBasicMaterial).color.setHex(color);
    r.m.visible = true;
  }

  /** A goo puddle on the ground that slowly fades. */
  puddle(x: number, z: number, color: number, size: number): void {
    const d = this.decals[this.decalNext];
    this.decalNext = (this.decalNext + 1) % this.decals.length;
    d.life = 4;
    d.m.position.set(x, 0.03 + this.decalNext * 0.001, z);
    d.m.scale.setScalar(size);
    d.m.rotation.y = Math.random() * 6;
    (d.m.material as THREE.MeshBasicMaterial).color.setHex(color);
    d.m.visible = true;
  }

  shake(power: number, dur = 0.3): void {
    if (this.calm) return;
    this.shakePower = Math.max(power, this.shakeLeft > 0 ? this.shakePower : 0);
    this.shakeLeft = Math.max(this.shakeLeft, dur);
  }

  hurtFort(): void {
    this.fortFlash = 0.5;
  }

  // ---------- camera ----------

  setView(view: View, instant = false): void {
    if (view === this.view && !instant) return;
    if ((view === 'run') !== (this.view === 'run')) instant = true; // different place: cut, don't fly
    this.view = view;
    this.showParts();
    this.camFrom.copy(this.camera.position);
    this.camLookFrom.copy(this.camLook);
    this.camT = instant ? 1 : 0;
  }

  resize(): void {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private aimCamera(dt: number): void {
    const tall = this.camera.aspect < 1; // phone held upright
    // the faster he runs, the wider the view: that's what makes speed feel fast
    const rush = this.view === 'run' && !this.calm ? THREE.MathUtils.clamp((this.roadSpeed - 12) * 0.55, 0, 13) : 0;
    const wantFov = (tall ? 62 : this.view === 'run' ? 56 : 50) + rush;
    if (Math.abs(this.camera.fov - wantFov) > 0.05) {
      this.camera.fov += (wantFov - this.camera.fov) * (this.view === 'run' && this.camT >= 1 ? Math.min(1, dt * 3) : 1);
      this.camera.updateProjectionMatrix();
    }
    const pos = tmpA;
    const look = tmpB;
    if (this.view === 'title') {
      const a = this.calm ? 0.25 : Math.sin(this.t * 0.18) * 0.4;
      const far = tall ? 17 : 13;
      pos.set(Math.sin(a) * far, tall ? 5.5 : 4.6, -Math.cos(a) * far);
      look.set(0, tall ? 2.6 : 2.4, 0);
    } else if (this.view === 'run') {
      const k = tall ? 1.35 : 1;
      pos.set(this.followX * 0.65, 5.4 * k, 7.6 * k);
      look.set(this.followX * 0.5, tall ? 0.6 : 1.1, -8);
    } else {
      // step back far enough that all three paths fit across the screen
      const half = Math.tan(THREE.MathUtils.degToRad(wantFov / 2)) * this.camera.aspect;
      const back = Math.max(1, 7.6 / (half * 10.6));
      pos.set(0, 9.2 * Math.min(back, 1.9), 8.2 * Math.min(back, 1.9));
      look.set(0, tall ? 0.5 : 2.3, -9);
    }
    // the sun moves behind the camera, so whoever we look at is well lit
    const day = this.view === 'title' ? 1 - this.camT : this.camT;
    this.sun.position.set(-14 + (1 - day) * 5, 30 - (1 - day) * 8, 6 - (1 - day) * 30);
    if (this.camT < 1) {
      this.camT = Math.min(1, this.camT + dt / 1.1);
      const e = this.camT * this.camT * (3 - 2 * this.camT);
      pos.lerpVectors(this.camFrom, pos, e);
      // swing up and over the fort instead of through it
      pos.y += Math.sin(e * Math.PI) * 6;
      look.lerpVectors(this.camLookFrom, look, e);
    }
    this.camPos.copy(pos);
    this.camLook.copy(look);
    if (this.shakeLeft > 0) {
      this.shakeLeft -= dt;
      const k = this.shakePower * Math.min(1, this.shakeLeft * 5);
      pos.x += (Math.random() - 0.5) * k;
      pos.y += (Math.random() - 0.5) * k;
    }
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  /** Where a 3D point is on screen, in CSS pixels. */
  toScreen(p: THREE.Vector3, out: { x: number; y: number; k: number }): typeof out {
    tmpA.copy(p);
    const dist = tmpA.distanceTo(this.camera.position);
    tmpA.project(this.camera);
    out.x = (tmpA.x * 0.5 + 0.5) * window.innerWidth;
    out.y = (-tmpA.y * 0.5 + 0.5) * window.innerHeight;
    // pixels per 3D unit at that distance
    out.k = window.innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * dist);
    return out;
  }

  /** The 3D spot under a screen point: on the ground, or in the air if they tapped the sky. */
  toWorld(px: number, py: number, out: THREE.Vector3): THREE.Vector3 {
    ndc.set((px / window.innerWidth) * 2 - 1, -(py / window.innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, this.camera);
    const { origin, direction } = ray.ray;
    const ground = direction.y < 0 ? (0.4 - origin.y) / direction.y : Infinity;
    const wall = (-34 - origin.z) / Math.min(direction.z, -0.01); // furthest we ever throw
    return out.copy(direction).multiplyScalar(Math.min(ground, wall)).add(origin);
  }

  // ---------- every frame ----------

  /** `dt` in seconds. Call before render(). */
  update(dt: number): void {
    this.t += dt;
    this.aimCamera(dt);

    for (const c of this.clouds) {
      c.position.x += dt * 0.5;
      if (c.position.x > 50) c.position.x = -50;
    }
    this.fort.flags.forEach((f, i) => (f.rotation.y = Math.sin(this.t * 3 + i) * 0.3));
    if (this.fortFlash > 0) {
      this.fortFlash = Math.max(0, this.fortFlash - dt);
      this.fort.mat.emissive.setRGB(this.fortFlash * 1.4, 0, 0);
      this.fort.root.position.x = Math.sin(this.t * 70) * this.fortFlash * 0.15;
    }
    if (this.roadSpeed) for (const p of this.roadBits) {
      p.position.z += this.roadSpeed * dt;
      if (p.position.z > 14) p.position.z -= ROAD * 3;
    }
    if (this.streaks.visible) this.moveStreaks(dt);
    if (this.lava) this.lava.position.y = Math.sin(this.t * 1.5) * 0.02;
    glowMat.color.setScalar(0.9 + Math.sin(this.t * 4) * 0.1);

    this.moveWeather(dt);

    const o = dummy;
    for (let i = 0; i < MAX_BITS; i++) {
      const b = this.bitData[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      if (b.life <= 0) {
        this.bits.setMatrixAt(i, HIDE);
        continue;
      }
      b.v.y -= b.grav * dt;
      b.p.addScaledVector(b.v, dt);
      b.p.z += this.roadSpeed * dt;
      if (b.p.y < 0.08) {
        b.p.y = 0.08;
        b.v.multiplyScalar(0.5);
        b.v.y = Math.abs(b.v.y) * 0.6;
      }
      o.position.copy(b.p);
      o.rotation.set(b.r + b.life * 7, b.r, b.life * 5);
      o.scale.setScalar(b.size * Math.min(1, (b.life / b.max) * 1.8));
      o.updateMatrix();
      this.bits.setMatrixAt(i, o.matrix);
    }
    this.bits.instanceMatrix.needsUpdate = true;

    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      const k = 1 - Math.max(0, r.life) / r.max;
      r.m.scale.setScalar(r.size * (0.3 + 0.7 * Math.sqrt(k)));
      (r.m.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - k);
      r.m.visible = r.life > 0;
    }
    for (const d of this.decals) {
      if (d.life <= 0) continue;
      d.life -= dt;
      (d.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, Math.min(0.55, d.life * 0.3));
      d.m.visible = d.life > 0;
    }
  }

  /** Tell the road where its holes are (called every frame by Goo Run). */
  setHoles(list: [number, number][]): void {
    holes.value.forEach((h, i) => (list[i] ? h.set(list[i][0] - 0.02, list[i][1] + 0.02) : h.set(1, -1)));
  }

  /** White lines rushing past at the sides, like in a racing game. */
  private moveStreaks(dt: number): void {
    const show = Math.min(1, Math.max(0, (this.roadSpeed - 11) / 10));
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      this.streakZ[i] += this.roadSpeed * 2.2 * dt;
      if (this.streakZ[i] > 8) this.streakZ[i] -= 70;
      dummy.position.set(side * (5 + ((i * 37) % 50) / 10), 0.8 + ((i * 53) % 60) / 10, this.streakZ[i]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 0.05 + show);
      dummy.updateMatrix();
      this.streaks.setMatrixAt(i, show > 0 ? dummy.matrix : HIDE);
    }
    this.streaks.instanceMatrix.needsUpdate = true;
  }

  private moveWeather(dt: number): void {
    const kind = WORLDS[this.world].weather;
    const a = this.weather.geometry.attributes.position as THREE.BufferAttribute;
    const p = a.array as Float32Array;
    const vy = kind === 'embers' ? 1.3 : kind === 'dust' ? -0.1 : kind === 'blizzard' ? -4 : -1.2;
    const vx = kind === 'dust' ? 5 : kind === 'blizzard' ? 2.5 : 0.2;
    for (let i = 0; i < p.length; i += 3) {
      p[i] += (vx + Math.sin(this.t + i) * 0.6) * dt;
      p[i + 1] += vy * dt;
      if (p[i] > 20) p[i] -= 40;
      if (p[i + 1] < 0) p[i + 1] += 14;
      if (p[i + 1] > 14) p[i + 1] -= 14;
    }
    a.needsUpdate = true;
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** Called with the real time between frames; drops quality if it's sluggish. */
  watchSpeed(realDt: number): void {
    if (realDt > 0.25) return; // tab was in the background
    this.slow = Math.max(0, this.slow + (realDt > 1 / 38 ? 1 : -0.6));
    if (this.slow < 70 || this.quality >= 3) return;
    this.slow = 0;
    this.quality++;
    if (this.quality < 3) this.ratio = Math.max(0.8, this.ratio * 0.72);
    else this.sun.castShadow = false;
    this.resize();
  }
}

const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const dummy = new THREE.Object3D();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Color();
const ndc = new THREE.Vector2();
const ray = new THREE.Raycaster();
const dashGeo = new THREE.BoxGeometry(0.14, 0.03, 1.7);
const dashMat = withHoles(new THREE.MeshLambertMaterial({ color: 0xffffff }));
const flameMat = withHoles(glowMat.clone());
const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, fog: false });

function skyTexture(w: World): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, w.sky[0]);
  grad.addColorStop(0.16, w.sky[1]);
  grad.addColorStop(0.34, w.sky[2]);
  grad.addColorStop(1, w.sky[2]);
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
