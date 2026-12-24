// Every 3D model in the game, built from blocks — no model files to download.
//
// Moving parts (arms, wings, tail) are separate pieces, so the game can swing
// them. Shapes are built once and shared, so 40 goos cost about the same
// memory as one. All faces look toward +z (toward the player's camera).

import * as THREE from 'three';
import { Vox } from './voxel';

const WHITE = 0xffffff;
const INK = 0x1b1430;
const GOLD = 0xffc928;
/** Toy-box colours: red, yellow, blue, green, orange, purple. */
const TOY = [0xe8384f, 0xffc928, 0x2f8df0, 0x3fbf5a, 0xff8a1f, 0x9b5cf0];
const anyToy = () => Math.floor(Math.random() * TOY.length);
const SKIN = 0xffcf9f;

/** Normal block paint, and paint that glows in the dark. */
export const paintMat = new THREE.MeshLambertMaterial({ vertexColors: true });
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });

const cache = new Map<string, THREE.BufferGeometry>();
function geo(name: string, size: number, build: (v: Vox) => void, speckle?: number): THREE.BufferGeometry {
  let g = cache.get(name);
  if (!g) {
    const v = new Vox();
    build(v);
    g = v.geometry(size, speckle);
    cache.set(name, g);
  }
  return g;
}

export function mesh(g: THREE.BufferGeometry, m: THREE.Material = paintMat, shadow = true): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.castShadow = shadow;
  return o;
}

const hex = (css: string) => new THREE.Color(css).getHex();
const darker = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

// ---------- the hero ----------

export interface Hero {
  root: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
}

export function makeHero(css: string): Hero {
  const C = hex(css);
  const D = darker(C, 0.62);
  const S = 0.115;
  const root = new THREE.Group();

  const head = new THREE.Group();
  head.position.y = 12 * S;
  head.add(mesh(geo(`hero-head-${css}`, S, (v) => {
    v.box(-4, 0, -4, 8, 6, 8, SKIN);
    // knit hat with a stripe and a pom-pom
    v.box(-5, 5, -5, 10, 2, 10, WHITE);
    v.box(-4, 7, -4, 8, 2, 8, C);
    v.box(-3, 9, -3, 6, 1, 6, C);
    v.box(-4, 7, -4, 8, 1, 8, D);
    v.box(-1, 10, -1, 2, 2, 2, WHITE);
    v.face(-3, 4, ['KW..KW', 'KK..KK', 'K....K', '.KKKK.'], { K: INK, W: WHITE });
    v.paint(-4, 2, 0xff9f9f).paint(3, 2, 0xff9f9f);
    v.box(-4, 4, -5, 8, 1, 1, 0x7a4a22); // hair peeking out behind
  }, 0.03)));

  const body = mesh(geo(`hero-body-${css}`, S, (v) => {
    v.box(-4, 5, -2, 8, 7, 4, C);
    v.box(-4, 5, -2, 8, 1, 4, D);
    v.box(-1, 6, 2, 1, 5, 1, WHITE); // zip
    v.box(-4, 10, -3, 8, 2, 6, WHITE); // scarf
    for (let i = -4; i < 4; i += 2) v.box(i, 10, -3, 1, 2, 6, 0xff5a7a);
    v.box(2, 5, -4, 2, 5, 1, 0xff5a7a).box(2, 5, -4, 2, 1, 1, WHITE); // scarf tail
    v.box(-3, 6, -4, 4, 4, 2, 0x8a5a34).box(-3, 8, -5, 4, 1, 1, 0x6b4423); // backpack
  }, 0.03));

  const limb = (side: number, y: number, x: number, g: THREE.BufferGeometry) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * x * S, y * S, 0);
    pivot.add(mesh(g));
    return pivot;
  };
  const armGeo = geo(`hero-arm-${css}`, S, (v) => {
    v.box(-1, -6, -1, 3, 7, 3, C);
    v.box(-1, -7, -1, 3, 2, 3, WHITE); // mittens
  }, 0.03);
  const legGeo = geo('hero-leg', S, (v) => {
    v.box(-1, -5, -1, 3, 5, 3, 0x34508f);
    v.box(-1, -5, -1, 3, 2, 4, 0x5b3a20);
  }, 0.03);
  const armL = limb(-1, 11, 5, armGeo);
  const armR = limb(1, 11, 4.4, armGeo);
  const legL = limb(-1, 5, 2.5, legGeo);
  const legR = limb(1, 5, 1.5, legGeo);
  root.add(head, body, armL, armR, legL, legR);
  return { root, head, armL, armR, legL, legR };
}

// ---------- goos ----------

export type GooLook = 'purple' | 'pink' | 'teal' | 'lime' | 'orange' | 'bomb' | 'steel' | 'brown' | 'gold' | 'mini';

/** main, light, dark */
export const GOO_COLORS: Record<GooLook, [number, number, number]> = {
  purple: [0x9b4dff, 0xcf9dff, 0x6b22c9],
  pink: [0xff5fb0, 0xffa9d6, 0xcc2f82],
  teal: [0x19c9b7, 0x86f2e4, 0x0b8f86],
  lime: [0x86d81f, 0xc8f573, 0x559a08],
  orange: [0xff8a1f, 0xffc070, 0xc65a00],
  bomb: [0xe23030, 0xff7a6a, 0x961414],
  steel: [0x5b7cfa, 0xa3b8ff, 0x3350c4],
  brown: [0xa8703c, 0xd6a36c, 0x74481f],
  gold: [0xffd02e, 0xfff3a0, 0xd79a00],
  mini: [0xff8a1f, 0xffc070, 0xc65a00],
};

const EYES = ['WWW..WWW', 'WKK..KKW', 'WKK..KKW'];

function gooGeo(name: string, [G, L, D]: number[], face: string[], extra?: (v: Vox) => void): THREE.BufferGeometry {
  return geo(`goo-${name}`, 0.13, (v) => {
    v.blob(6.4, 6.2, 5.6, 4.6, (x, y, z) => (y < 1 ? D : y > 8 && x < 1 && x > -5 && z > -2 ? L : y < 3 && (x + z) % 3 === 0 ? D : G), 2.9);
    // drippy skirt around the bottom
    for (let x = -7; x < 7; x++) for (let z = -6; z < 6; z++) {
      if ((x / 7.2) ** 2 + (z / 6.4) ** 2 < 1 && !v.has(x, 0, z) && (x * 7 + z * 3) % 4 !== 0) v.set(x, 0, z, D);
    }
    for (let y = -4; y < 0; y++) for (let x = -7; x < 7; x++) for (let z = -7; z < 7; z++) v.remove(x, y, z);
    v.face(-4, 8, EYES, { W: WHITE, K: INK });
    v.face(-4, 4, face, { K: INK, W: WHITE, R: 0xff7a8a });
    extra?.(v);
  }, 0.03);
}

export interface GooModel {
  body: THREE.Group; // squash, hop and tilt this
  mat: THREE.MeshPhongMaterial; // own copy, so one goo can turn icy blue
  wings?: [THREE.Object3D, THREE.Object3D];
  helmet?: THREE.Object3D;
  spark?: THREE.Object3D;
}

const jelly = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x555555 });

/** `bucket` puts a metal bucket on any goo, which takes one extra hit to knock off. */
export function makeGoo(look: GooLook, bucket = look === 'steel'): GooModel {
  const c = GOO_COLORS[look];
  const mat = jelly.clone();
  const body = new THREE.Group();
  const out: GooModel = { body, mat };

  if (look === 'orange' || look === 'mini') {
    body.add(mesh(gooGeo(look, c, ['..KKKK..'], (v) => {
      if (look === 'orange') {
        // a zig-zag crack over the top
        for (let y = 9; y < 12; y++) v.paint(y % 2 ? 0 : -1, y, INK);
        for (let z = -4; z < 4; z++) v.set(z % 2 ? 0 : -1, 10, z, INK);
      }
    }), mat));
  } else if (look === 'bomb') {
    body.add(mesh(gooGeo(look, c, ['..KWWK..', '..KKKK..'], (v) => {
      v.face(-4, 9, ['KK....KK', '.KK..KK.'], { K: INK }); // cross eyebrows
      v.box(-2, 10, -2, 4, 2, 4, 0x4a4a5a);
      v.box(-1, 12, -1, 1, 3, 1, 0xe8d8b0);
    }), mat));
    const spark = mesh(sparkGeo(), glowMat, false);
    spark.position.set(-0.05, 2.05, -0.05);
    body.add(spark);
    out.spark = spark;
  } else if (look === 'lime') {
    body.add(mesh(gooGeo(look, c, ['.KKKKKK.', '.KW..WK.'], (v) => {
      v.box(-6, 9, -1, 2, 3, 2, 0xfff3c4).box(4, 9, -1, 2, 3, 2, 0xfff3c4); // horns
    }), mat));
  } else if (look === 'teal') {
    body.add(mesh(gooGeo(look, c, ['..K..K..', '...KK...']), mat));
    const wing = geo('wing', 0.13, (v) => {
      ['.LLLL.', 'LLLLLL', 'WLLLLL', '.WLLL.', '..WL..'].forEach((r, i) => [...r].forEach((ch, x) => ch !== '.' && v.set(x, 0, 2 - i, ch === 'W' ? WHITE : c[1])));
    });
    const wings = [1, -1].map((s) => {
      const p = new THREE.Group();
      p.position.set(s * 0.7, 0.85, 0);
      const w = mesh(wing, wingMat);
      w.scale.set(s * 1.5, 1.2, 1.7);
      p.add(w);
      body.add(p);
      return p;
    });
    out.wings = [wings[0], wings[1]];
  } else if (look === 'brown') {
    body.add(mesh(gooGeo(look, c, ['..KWKW..'], (v) => {
      v.blob(5.4, 3.4, 5.2, 9, () => 0xffc21a, 2.4);
      for (let y = 5; y < 9; y++) for (let x = -7; x < 7; x++) for (let z = -7; z < 7; z++) if (v.has(x, y, z)) v.set(x, y, z, c[0]);
      v.face(-4, 8, EYES, { W: WHITE, K: INK });
      v.box(-4, 9, 4, 8, 1, 3, 0xffc21a).box(-1, 10, 4, 2, 2, 2, 0xfff8c0); // hard hat with a lamp
    }), mat));
  } else {
    body.add(mesh(gooGeo(look, c, look === 'gold' ? ['.K....K.', '..KKKK..'] : ['..K..K..', '...KK...']), mat));
    if (look === 'gold') body.add(lift(mesh(crownGeo(), paintMat), 1.35, 0.55));
  }

  if (bucket) {
    const helmet = mesh(geo('bucket', 0.13, (v) => {
      v.box(-6, 0, -6, 12, 1, 12, 0x7f8a99);
      v.box(-5, 1, -5, 10, 5, 10, 0xb9c4d2);
      v.box(-5, 3, -5, 10, 1, 10, 0x8f9bab);
      v.box(-3, 6, -1, 6, 1, 2, 0x7f8a99);
    }));
    helmet.position.y = 1.2;
    body.add(helmet);
    out.helmet = helmet;
  }
  return out;
}

const sparkGeo = () => geo('spark', 0.13, (v) => v.box(-1, -1, -1, 2, 2, 2, 0xffe14d).set(0, 1, 0, WHITE), 0);

const wingMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

function lift(o: THREE.Object3D, y: number, scale: number): THREE.Object3D {
  o.position.y = y;
  o.scale.setScalar(scale);
  return o;
}

function crownGeo(): THREE.BufferGeometry {
  return geo('crown', 0.13, (v) => {
    v.box(-5, 0, -5, 10, 3, 10, GOLD);
    for (let x = -5; x < 5; x++) for (let z = -5; z < 5; z++) {
      const edge = x === -5 || x === 4 || z === -5 || z === 4;
      if (!edge) for (let y = 0; y < 3; y++) v.remove(x, y, z);
      else if ((x + z + 10) % 3 === 0 || (Math.abs(x + 0.5) > 4 && Math.abs(z + 0.5) > 4)) v.set(x, 3, z, GOLD).set(x, 4, z, 0xffe680);
    }
    v.box(-1, 1, 5, 2, 1, 1, 0xff3b5c).box(-4, 1, 5, 1, 1, 1, 0x36c5f0).box(3, 1, 5, 1, 1, 1, 0x36c5f0);
  });
}

/** The boss. Same jelly recipe, much bigger, with a crown and angry eyebrows. */
export function makeKing(id: string, colors: [number, number, number]): GooModel {
  const mat = jelly.clone();
  const body = new THREE.Group();
  body.add(mesh(gooGeo(`king-${id}`, colors, ['.KKKKKK.', '.KWKWKK.', '.KKKKKK.'], (v) => {
    v.face(-4, 9, ['KK....KK', '.KK..KK.'], { K: INK });
  }), mat));
  body.add(lift(mesh(crownGeo()), 1.3, 0.8));
  body.scale.setScalar(2.7);
  const root = new THREE.Group();
  root.add(body);
  return { body: root, mat };
}

// ---------- helpers and things on the field ----------

export function makeSnowman(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(geo('snowman', 0.12, (v) => {
    v.blob(5, 4.4, 5, 4, () => WHITE);
    for (let y = -2; y < 0; y++) for (let x = -5; x < 5; x++) for (let z = -5; z < 5; z++) v.remove(x, y, z);
    for (let x = -4; x < 4; x++) for (let y = 7; y < 14; y++) for (let z = -4; z < 4; z++) {
      if (Math.hypot(x + 0.5, y - 10, z + 0.5) < 4) v.set(x, y, z, WHITE);
    }
    v.box(-4, 7, -4, 8, 1, 8, 0x3a7bd5).box(2, 4, 4, 2, 4, 1, 0x3a7bd5);
    v.box(-4, 13, -4, 8, 1, 8, 0x2a2a3a).box(-3, 14, -3, 6, 3, 6, 0x2a2a3a).box(-3, 14, -3, 6, 1, 6, 0xff5a7a);
    v.paint(-2, 11, INK).paint(1, 11, INK);
    v.box(-1, 10, 3, 1, 1, 4, 0xff8a1f);
    v.paint(-1, 5, INK).paint(-1, 3, INK);
    v.box(-8, 5, 0, 4, 1, 1, 0x6b4423).box(4, 5, 0, 4, 1, 1, 0x6b4423).set(-8, 6, 0, 0x6b4423).set(7, 6, 0, 0x6b4423);
  }, 0.02)));
  return g;
}

export interface Pup {
  root: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Group[];
}

export function makePup(): Pup {
  const S = 0.11;
  const F = 0xe9eef7;
  const B = 0x7a8aa8;
  const root = new THREE.Group();
  root.add(mesh(geo('pup', S, (v) => {
    v.box(-3, 4, -6, 6, 5, 11, F).box(-3, 8, -6, 6, 1, 11, B); // body
    v.box(-4, 7, 4, 8, 7, 6, F).box(-4, 12, 4, 8, 2, 6, B); // head
    v.box(-4, 14, 5, 2, 3, 2, B).box(2, 14, 5, 2, 3, 2, B); // ears
    v.box(-2, 7, 10, 4, 3, 2, WHITE).box(-1, 9, 12, 2, 1, 1, INK); // nose
    v.set(-3, 11, 9, INK).set(2, 11, 9, INK).set(-3, 10, 9, INK).set(2, 10, 9, INK);
    v.box(-1, 6, 11, 2, 1, 1, 0xff7a8a); // tongue
    v.box(-4, 6, 3, 8, 2, 1, 0xff3b5c).set(0, 5, 4, GOLD); // collar
  }, 0.03)));
  const leg = geo('pup-leg', S, (v) => v.box(-1, -4, -1, 2, 4, 2, F).box(-1, -4, -1, 2, 1, 3, WHITE));
  const legs = [[-2, 3], [2, 3], [-2, -4], [2, -4]].map(([x, z]) => {
    const p = new THREE.Group();
    p.position.set(x * S, 4 * S, z * S);
    p.add(mesh(leg));
    root.add(p);
    return p;
  });
  const tail = new THREE.Group();
  tail.position.set(0, 8 * S, -6 * S);
  tail.add(mesh(geo('pup-tail', S, (v) => v.box(-1, 0, -2, 2, 2, 2, B).box(-1, 1, -4, 2, 3, 2, F).box(-1, 3, -4, 2, 2, 2, WHITE))));
  root.add(tail);
  return { root, tail, legs };
}

export function makeCrate(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(geo('crate', 0.13, (v) => {
    v.box(-5, 0, -5, 10, 10, 10, 0xe8364f);
    v.box(-5, 4, -5, 10, 3, 10, 0xfff3d6);
    for (const y of [0, 9]) for (let i = -5; i < 5; i++) for (const e of [-5, 4]) v.set(i, y, e, 0xa31d34).set(e, y, i, 0xa31d34);
    // a yellow star-burst on each visible side
    v.box(-1, 3, 4, 2, 5, 2, 0xffc21a).box(-3, 4, 4, 6, 3, 2, 0xffc21a).box(-1, 4, 5, 2, 2, 1, 0xff7a1f);
    v.box(0, 10, 0, 1, 3, 1, 0x3a3a4a);
  })));
  const spark = mesh(sparkGeo(), glowMat, false);
  spark.position.set(0.05, 1.8, 0.05);
  spark.name = 'spark';
  g.add(spark);
  return g;
}

export function makeIceBlock(): THREE.Mesh {
  return mesh(geo('ice', 0.25, (v) => {
    v.box(-4, 0, -2, 8, 6, 4, 0x9fe3ff);
    v.box(-4, 5, -2, 8, 1, 4, 0xffffff);
    for (const [x, y] of [[-3, 4], [-2, 3], [1, 2], [2, 3], [2, 1]]) v.set(x, y, 1, 0xe8fbff);
  }), iceMat);
}
export const iceMat = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.88, shininess: 90, specular: 0xaaaaaa });

export function makeBall(): THREE.Mesh {
  return mesh(geo('ball', 0.1, (v) => v.blob(3.2, 3.2, 3.2, 0, (x, y) => (y < -1 ? 0xcfe6ff : (x + y) % 3 === 0 ? 0xeaf6ff : WHITE), 2), 0.02));
}

export function makeLob(): THREE.Mesh {
  return mesh(geo('lob', 0.17, (v) => v.blob(4, 4, 4, 0, (x, y) => (y > 1 && x < 0 ? 0xd4ff8a : y < -2 ? 0x4e9a10 : 0x8be028), 2.2)), jelly);
}

export function makeShard(): THREE.Mesh {
  return mesh(geo('shard', 0.15, (v) => {
    [1, 2, 3, 3, 2, 2, 1].forEach((r, i) => v.box(-r, i * 2 - 6, -r, r * 2, 2, r * 2, i > 3 ? 0xffffff : 0x7fd8ff));
  }), iceMat);
}

export function makeMound(color: number): THREE.Mesh {
  return mesh(geo(`mound-${color}`, 0.16, (v) => {
    v.blob(6, 3.4, 5, 0, (x, _y, z) => ((x + z) % 2 ? color : darker(color, 0.8)), 2);
    for (let y = -4; y < 0; y++) for (let x = -7; x < 7; x++) for (let z = -7; z < 7; z++) v.remove(x, y, z);
  }));
}

export type PowerKind = 'triple' | 'giant' | 'freeze' | 'heart' | 'star' | 'magnet';

/** Pictures on the power-up gems. */
const POWER_ART: Record<PowerKind, { color: number; rows: string[] }> = {
  triple: { color: 0xffb000, rows: ['...WW...', '...WW...', '........', '.WW..WW.', '.WW..WW.', '........'] },
  giant: { color: 0x3a7bd5, rows: ['..WWWW..', '.WWWWWW.', '.WWWWWW.', '.WWWWWW.', '.WWWWWW.', '..WWWW..'] },
  freeze: { color: 0x18b8e0, rows: ['...WW...', '.W.WW.W.', '..WWWW..', '..WWWW..', '.W.WW.W.', '...WW...'] },
  star: { color: 0x8a4dff, rows: ['...YY...', '...YY...', '.YYYYYY.', '..YYYY..', '..YYYY..', '.YY..YY.'] },
  magnet: { color: 0x2fae5a, rows: ['.WW..WW.', '.RR..RR.', '.RR..RR.', '.RR..RR.', '.RRRRRR.', '..RRRR..'] },
  heart: { color: 0xffffff, rows: ['.RR..RR.', '.RRRRRR.', '.RRRRRR.', '..RRRR..', '...RR...', '........'] },
};

export function makePower(kind: PowerKind): THREE.Group {
  const { color, rows } = POWER_ART[kind];
  const g = new THREE.Group();
  g.add(mesh(geo(`power-${kind}`, 0.13, (v) => {
    v.box(-5, -5, -5, 10, 10, 10, color);
    for (const a of [-5, 4]) for (const b of [-5, 4]) for (let i = -5; i < 5; i++) {
      v.set(a, b, i, 0xffe680).set(a, i, b, 0xffe680).set(i, a, b, 0xffe680);
    }
    rows.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch === '.') return;
      const c = ch === 'R' ? 0xff3b5c : ch === 'Y' ? 0xffe14d : WHITE;
      const px = x - 4;
      const py = 2 - y;
      v.set(px, py, 5, c).set(-1 - px, py, -6, c).set(5, py, px, c).set(-6, py, px, c);
    }));
  }, 0.02), glowish));
  return g;
}
const glowish = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x333333 });

// ---------- the fort ----------

export interface Fort {
  root: THREE.Group;
  mat: THREE.MeshLambertMaterial;
  flags: THREE.Mesh[];
}

export function makeFort(): Fort {
  const mat = paintMat.clone();
  const root = new THREE.Group();
  const stone = [0xb4bcc8, 0xa7b0bd, 0xc0c8d2];
  root.add(mesh(geo('fort', 0.5, (v) => {
    const brick = (x: number, y: number, z: number) => stone[Math.abs(Math.floor((x + (y % 2 ? 1 : 0)) / 2) * 7 + y * 3 + z) % 3];
    const wall = (x0: number, y0: number, z0: number, w: number, h: number, d: number) => {
      for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) for (let z = z0; z < z0 + d; z++) v.set(x, y, z, brick(x, y, z));
    };
    wall(-17, 0, -1, 34, 5, 5);
    for (let x = -14; x < 14; x += 4) {
      wall(x, 5, -1, 2, 1, 1);
      v.set(x, 6, -1, WHITE).set(x + 1, 6, -1, WHITE); // snow on top
    }
    for (const s of [-1, 1]) {
      const x = s < 0 ? -20 : 14;
      wall(x, 0, -2, 6, 8, 7);
      for (let i = 0; i < 6; i += 2) for (const z of [-2, 4]) v.box(x + i, 8, z, 1, 1, 1, stone[0]).set(x + i, 9, z, WHITE);
      v.box(x + 2, 4, -3, 2, 2, 1, 0xffd97a); // lit window
      v.box(x + 1, 3, -3, 4, 1, 1, 0x6b4423);
    }
    // gate
    v.box(-3, 0, -2, 6, 4, 1, 0x7a4e2a).box(-2, 0, -2, 1, 4, 1, 0x6b4423).box(1, 0, -2, 1, 4, 1, 0x6b4423);
    v.box(-4, 0, -2, 1, 5, 1, 0x7f8a99).box(3, 0, -2, 1, 5, 1, 0x7f8a99).box(-4, 4, -2, 8, 1, 1, 0x7f8a99);
    v.set(1, 2, -3, GOLD);
  }, 0.03), mat));

  const flags = [-1, 1].map((s) => {
    const pole = mesh(geo('pole', 0.15, (v) => v.box(0, 0, 0, 1, 14, 1, 0x6b4423).set(0, 14, 0, GOLD)));
    pole.position.set(s * 8.5, 4, 0.7);
    const flag = mesh(geo('flag', 0.15, (v) => {
      v.box(0, 0, 0, 8, 5, 1, 0xff5a7a).box(0, 2, 0, 8, 1, 1, 0xffe14d);
      v.remove(7, 2, 0);
    }));
    flag.position.set(0.15, 1.3, 0);
    pole.add(flag);
    root.add(pole);
    return flag;
  });
  return { root, mat, flags };
}

// ---------- scenery pieces ----------

export const decorGeo = {
  trees: () => [
    geo('tree', 0.28, (v) => {
      v.box(-1, 0, -1, 2, 6, 2, 0x7a4e2a);
      v.box(-4, 5, -4, 8, 4, 8, 0x3fa34a).box(-3, 9, -3, 6, 3, 6, 0x4fb858).box(-1, 12, -1, 3, 1, 3, 0x63c96a);
      for (const [x, y, z] of [[4, 6, 1], [-5, 7, -2], [1, 6, 4], [-3, 8, 4]]) v.set(x, y, z, 0xff4d5e); // apples
    }),
    geo('tree2', 0.26, (v) => {
      v.box(-1, 0, -1, 2, 5, 2, 0x6b4423);
      v.blob(5, 4.6, 5, 8.5, (x, y) => (y > 9 ? 0x9bdc4a : x % 3 === 0 ? 0x6fbf35 : 0x7ecb3f), 2.4);
    }),
  ],
  pines: () => [
    geo('pine', 0.28, (v) => {
      v.box(-1, 0, -1, 2, 3, 2, 0x6b4423);
      [[5, 3], [4, 5], [4, 7], [3, 9], [2, 11], [1, 13]].forEach(([r, y]) => {
        v.box(-r, y, -r, r * 2, 2, r * 2, 0x2f7f56);
        for (let x = -r; x < r; x++) for (let z = -r; z < r; z++) if ((x * 5 + z * 3) % 4 !== 0) v.set(x, y + 1, z, WHITE);
      });
    }),
  ],
  cacti: () => [
    geo('cactus', 0.25, (v) => {
      v.box(-1, 0, -1, 3, 12, 3, 0x3f9b4a);
      v.box(-5, 5, 0, 4, 2, 2, 0x3f9b4a).box(-5, 7, 0, 2, 3, 2, 0x55b85f);
      v.box(2, 7, 0, 4, 2, 2, 0x3f9b4a).box(4, 9, 0, 2, 3, 2, 0x55b85f);
      v.box(0, 12, 0, 1, 1, 1, 0xff6fae).set(-5, 10, 0, 0xff6fae);
    }),
    geo('mesa-rock', 0.3, (v) => v.box(-3, 0, -2, 6, 3, 5, 0xc9763f).box(-2, 3, -1, 4, 2, 3, 0xdd8c50)),
  ],
  toys: () => [
    // a wobbly tower of building bricks
    geo('brick-tower', 0.4, (v) => {
      [[0, 0, 4], [1, 0, 3], [-1, 1, 4], [0, -1, 3], [1, 0, 2]].forEach(([dx, dz, r], i) => {
        const c = TOY[(i * 2 + 1) % TOY.length];
        v.box(dx - r, i * 3, dz - r, r * 2, 3, r * 2, c);
        for (let x = -r; x < r; x += 2) for (let z = -r; z < r; z += 2) v.set(dx + x, i * 3 + 3, dz + z, c);
      });
    }),
    // a teddy bear, sitting
    geo('teddy', 0.32, (v) => {
      const F = 0xc98a4e;
      const L = 0xf0cfa0;
      v.blob(4.6, 4.4, 4, 4, () => F, 2.5);
      for (let x = -5; x < 5; x++) for (let y = 7; y < 15; y++) for (let z = -4; z < 4; z++) if (Math.hypot((x + 0.5) / 4.6, (y - 10.5) / 3.9, (z + 0.5) / 3.8) < 1) v.set(x, y, z, F);
      v.box(-6, 13, -1, 3, 3, 2, F).box(3, 13, -1, 3, 3, 2, F).box(-7, 3, 1, 3, 3, 4, F).box(4, 3, 1, 3, 3, 4, F);
      v.box(-6, 0, 2, 4, 3, 5, F).box(2, 0, 2, 4, 3, 5, F).box(-5, 1, 7, 2, 1, 1, L).box(3, 1, 7, 2, 1, 1, L);
      v.box(-2, 9, 3, 4, 3, 2, L).box(-1, 11, 5, 2, 1, 1, INK).box(-3, 12, 3, 1, 1, 1, INK).box(2, 12, 3, 1, 1, 1, INK);
      v.box(-2, 7, 3, 4, 1, 2, 0xff5a7a);
    }),
    // a giant pencil standing up
    geo('pencil', 0.35, (v) => {
      v.box(-2, 0, -2, 4, 2, 4, 0xff8cb0).box(-2, 2, -2, 4, 1, 4, 0xc8ced8);
      for (let x = -2; x < 2; x++) v.box(x, 3, -2, 1, 16, 4, x & 1 ? 0xffc928 : 0xf0b010);
      v.box(-2, 19, -2, 4, 1, 4, 0xf3d6a6).box(-1, 20, -1, 2, 2, 2, 0xf3d6a6).box(-1, 22, -1, 1, 1, 1, INK);
    }),
  ],
  crystals: () => [
    geo('rock-spike', 0.3, (v) => v.box(-3, 0, -3, 6, 3, 6, 0x3d3350).box(-2, 3, -2, 4, 3, 4, 0x483d5e).box(-1, 6, -1, 2, 4, 2, 0x54486c)),
  ],
};

/** Shiny crystals for the cave. They glow, so they use the glowing paint. */
export const crystalGeo = () => geo('crystal', 0.2, (v) => {
  v.box(-1, 0, -1, 3, 9, 3, 0xb65cff).box(0, 9, 0, 1, 2, 1, 0xf0d0ff);
  v.box(-4, 0, 0, 2, 5, 2, 0x8f3fe0).box(3, 0, -2, 2, 6, 2, 0xd08aff);
});

export const cloudGeo = () => geo('cloud', 0.8, (v) => v.box(-5, 0, -2, 10, 2, 4, WHITE).box(-3, 2, -1, 5, 2, 3, WHITE).box(1, 1, -2, 3, 2, 3, WHITE), 0.01);

export const tuftGeo = (decor: string) => geo(`tuft-${decor}`, 0.12, (v) => {
  if (decor === 'trees') v.box(0, 0, 0, 1, 3, 1, 0x4fa83a).set(0, 3, 0, WHITE).set(1, 3, 0, 0xffe14d).set(-1, 3, 0, 0xff8cc6).box(2, 0, 1, 1, 2, 1, 0x4fa83a).box(-2, 0, -1, 1, 2, 1, 0x4fa83a);
  else if (decor === 'pines') v.box(-2, 0, -2, 4, 2, 4, 0xdbe9fa).box(-1, 2, -1, 2, 1, 2, WHITE);
  else if (decor === 'cacti') v.box(-1, 0, -1, 3, 2, 3, 0xc98f45).box(2, 0, 0, 2, 1, 2, 0xdba45c);
  else if (decor === 'toys') v.box(-3, 0, -1, 4, 2, 2, 0xe8384f).set(-3, 2, 0, 0xe8384f).set(-1, 2, 0, 0xe8384f).box(2, 0, 1, 2, 2, 2, 0x3fbf5a).set(2, 2, 1, 0x3fbf5a);
  else v.box(-2, 0, -1, 4, 2, 3, 0x6d617f).set(0, 2, 0, 0x7d7090);
});

// ---------- Goo Run: things on the road ----------

export const makeCoin = () => mesh(geo('coin', 0.1, (v) => {
  ['..YYYY..', '.YLLLLY.', 'YLLOOLLY', 'YLOLLLLY', 'YLOLLLLY', 'YLLOOLLY', '.YLLLLY.', '..YYYY..'].forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch !== '.') for (const z of [0, 1]) v.set(x - 4, 3 - y, z, ch === 'Y' ? 0xf0a000 : ch === 'O' ? 0xe08a00 : 0xffd83a);
  }));
}, 0), glowish, false);

/** Low: a toy car. Jump over it or go around. */
export const makeRock = () => {
  const c = anyToy();
  return mesh(geo(`car-${c}`, 0.15, (v) => {
    for (const x of [-6, 5]) for (const z of [-3, 2]) v.box(x, 0, z, 1, 2, 2, 0x2a2a3a);
    v.box(-5, 1, -4, 10, 2, 8, TOY[c]).box(-4, 3, -3, 8, 2, 5, WHITE).box(-3, 3, 2, 6, 2, 1, 0x7fd0f5).box(-4, 5, -3, 8, 1, 5, TOY[c]);
    v.box(-5, 2, 4, 2, 1, 1, 0xffe680).box(3, 2, 4, 2, 1, 1, 0xffe680).box(-2, 1, 4, 4, 1, 1, 0xc8ced8);
  }));
};

const LETTERS: Record<string, string[]> = {
  B: ['###.', '#..#', '###.', '#..#', '###.'],
  U: ['#..#', '#..#', '#..#', '#..#', '.##.'],
  D: ['###.', '#..#', '#..#', '#..#', '###.'],
  Y: ['#..#', '#..#', '.###', '...#', '.##.'],
};
/** Tall: two big letter blocks. You must go around. */
export const makeWall = () => {
  const a = anyToy();
  const b = (a + 1 + Math.floor(Math.random() * 4)) % TOY.length;
  const l = pickLetter();
  const k = pickLetter();
  return mesh(geo(`letters-${a}-${b}-${l}-${k}`, 0.25, (v) => {
    [[a, l], [b, k]].forEach(([c, letter], i) => {
      const y = i * 7;
      v.box(-4, y, -2, 8, 7, 4, TOY[c as number]).box(-3, y + 1, 1, 6, 5, 1, 0xfff6e0);
      LETTERS[letter as string].forEach((r, n) => [...r].forEach((ch, x) => ch === '#' && v.set(x - 2, y + 5 - n, 1, TOY[c as number])));
    });
  }));
};
const pickLetter = () => 'BUDY'[Math.floor(Math.random() * 4)];

/** Lies across the whole road: a giant crayon. Jump! */
export const makeLog = () => {
  const c = anyToy();
  return mesh(geo(`crayon-${c}`, 0.18, (v) => {
    const dark = darker(TOY[c], 0.6);
    for (let x = -21; x < 21; x++) for (let y = 0; y < 5; y++) for (let z = -2; z < 3; z++) {
      const r = x > 15 ? 2.7 - (x - 15) * 0.42 : 2.7;
      if (Math.hypot(y - 2, z) < r) v.set(x, y, z, x > 15 ? TOY[c] : x === -17 || x === 12 || x === -18 || x === 13 ? dark : x < -18 || x > 13 ? TOY[c] : 0xfff3d6);
    }
    for (let x = -12; x < 8; x++) if (x % 5) v.set(x, 4, 0, dark).set(x, 2, 2, dark);
  }));
};

/** Hangs across the whole road: a ruler on two pencils. Duck! */
export const makeBeam = () => {
  const g = new THREE.Group();
  g.add(mesh(geo('ruler', 0.2, (v) => {
    for (const x of [-20, 18]) v.box(x, 0, -1, 2, 14, 2, 0xff8a1f).box(x, 14, -1, 2, 1, 2, 0xf3d6a6).box(x, 15, -1, 1, 1, 1, INK);
    v.box(-18, 7, -1, 36, 7, 2, 0xffe27a);
    for (let x = -18; x < 18; x++) for (let y = 13; y > (x % 5 === 0 ? 10 : 11); y--) if (x % 5 === 0 || x & 1) v.set(x, y, 0, 0x7a5a1a);
    // an arrow pointing down on each lane
    for (const c of [-12, 0, 12]) v.box(c - 1, 10, 1, 2, 2, 1, 0xe8384f).box(c - 3, 9, 1, 6, 1, 1, 0xe8384f).box(c - 2, 8, 1, 4, 1, 1, 0xe8384f).box(c - 1, 7, 1, 2, 1, 1, 0xe8384f);
  })));
  return g;
};

/** Spilled rainbow paint across the road: jump! */
export const makeRiver = () => {
  const g = new THREE.Group();
  g.add(mesh(geo('paint', 0.4, (v) => {
    for (let x = -10; x < 10; x++) for (let z = -3; z < 3; z++) if (Math.abs(z + 0.5) < 2.6 || (x * 7 + z) % 3) v.set(x, 0, z, TOY[(z + 3) % TOY.length]);
  }, 0.06), glowMat, false));
  g.children[0].scale.y = 0.12;
  const pot = mesh(geo('paint-pot', 0.2, (v) => {
    v.box(-3, 0, -3, 6, 6, 6, 0xc8ced8).box(-2, 5, -2, 4, 1, 4, TOY[0]);
    for (const y of [1, 4]) for (let i = -3; i < 3; i++) for (const e of [-3, 2]) v.set(i, y, e, 0x8f9bab).set(e, y, i, 0x8f9bab);
  }));
  pot.position.set(4.6, 0.6, 0);
  pot.rotation.z = Math.PI / 2;
  g.add(pot);
  return g;
};

/** A beach ball rolling at you. */
export const makeBoulder = () => mesh(geo('beach-ball', 0.2, (v) => v.blob(5.2, 5.2, 5.2, 0, (x, y, z) => {
  if (Math.abs(x + 0.5) > 4) return WHITE;
  const slice = Math.floor(((Math.atan2(y + 0.5, z + 0.5) + Math.PI) / (Math.PI * 2)) * 6) % 6;
  return slice & 1 ? WHITE : TOY[[0, 2, 1][slice >> 1]];
}, 2)));

/** The end of a level: home! A big toy house you run through. */
export const makeGate = () => mesh(geo('home', 0.25, (v) => {
  for (const x of [-22, 16]) {
    v.box(x, 0, -2, 6, 32, 3, 0xffb3cf);
    for (let y = 3; y < 30; y += 9) v.box(x + 1, y, 1, 4, 5, 1, 0xffe9a6).box(x + 1, y + 2, 1, 4, 1, 1, WHITE);
  }
  v.box(-22, 32, -2, 44, 4, 3, WHITE);
  for (let i = 0; i < 11; i++) v.box(-24 + i * 2, 36 + i, -3, 48 - i * 4, 1, 5, i & 1 ? 0xe8384f : 0xd02c46);
  // a heart over the door
  ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'].forEach((r, n) => [...r].forEach((ch, x) => ch === '#' && v.box((x - 4) * 1, 42 - n, 2, 1, 1, 1, 0xffe14d)));
}));

/** A paper plane that swoops at head height: duck or dodge. */
export const makePlane = () => mesh(geo('plane', 0.16, (v) => {
  for (let z = 0; z < 12; z++) {
    const w = 6 - Math.floor(z / 2);
    v.box(-w, 2, z - 6, w * 2, 1, 1, z % 4 === 3 ? 0xcfe0f7 : WHITE).box(-1, 0, z - 6, 2, 2, 1, 0xe3edfb);
  }
  v.box(-1, 3, -6, 2, 1, 6, 0xe8384f);
}));

/** The wide roller Kings push at you. */
export const makeRoller = () => mesh(geo('roller', 0.2, (v) => {
  for (let x = -18; x < 18; x++) for (let y = -2; y < 3; y++) for (let z = -2; z < 3; z++) {
    if (Math.hypot(y, z) < 2.8) v.set(x, y, z, Math.floor((x + 40) / 4) & 1 ? 0xff5a4d : WHITE);
  }
}));

// ---------- Goo Run: pits, planks and ropes ----------

/** The inside of a hole in the road: rock walls, and a rug, a river or lava far below.
 *  The road itself is cut open by stage.ts. */
const TOY_SOFT = [0xffd3e4, 0xc9e8ff, 0xfff0b8, 0xd3f3d0];
export const makePit = (len: number, rock: number, below: 'water' | 'lava' | 'rug') => {
  const g = new THREE.Group();
  const h = len / 2;
  const deep = 8;
  g.add(mesh(geo(`pit-${len}-${rock}`, 1, (v) => {
    for (let y = -deep; y < 0; y++) {
      const c = darker(rock, 0.45 + 0.6 * ((y + deep) / deep));
      for (let x = -9; x < 9; x++) v.set(x, y, -h - 1, c);
      for (let z = -h; z < h; z++) v.set(-9, y, z, c).set(8, y, z, c);
    }
  }, 0.1), paintMat, false));
  g.add(mesh(geo(`pit-floor-${len}-${below}`, 1, (v) => {
    for (let x = -8; x < 8; x++) for (let z = -h; z < h; z++) v.set(x, -deep, z, below === 'rug' ? TOY_SOFT[(Math.max(Math.abs(x + 0.5), Math.abs(((z + 200) % 16) - 7.5)) >> 1) % 4] : below === 'lava' ? ((x + z) % 3 ? 0xe04a12 : 0xffb03a) : (x * 2 + z) % 5 ? 0x1f7fb8 : 0x7fd0ea);
  }, 0.08), glowMat, false));
  g.position.y = -0.03;
  g.children[0].position.y = -0.03; // just under the road's edge
  return g;
};

/** A toy train track: a bridge for one lane. */
export const makePlank = (len: number) => mesh(geo(`track-${len}`, 0.25, (v) => {
  const n = (len + 1) * 2;
  for (let z = -n; z < n; z++) {
    if (z % 4 === 0 || z % 4 === 1 || z % 4 === -3) v.box(-5, -1, z, 10, 1, 1, 0xd9a05e);
    else v.box(-3, -1, z, 6, 1, 1, 0xc48b4a);
    for (const x of [-4, 3]) v.set(x, 0, z, Math.floor(z / 6) & 1 ? 0xe8384f : 0x2f8df0);
  }
}));

/** Brick towers with a crayon on top: the yo-yos hang from it. */
export const makeArch = () => mesh(geo('toy-arch', 0.5, (v) => {
  for (const x of [-20, 16]) for (let y = -16; y < 20; y += 3) v.box(x, y, -2, 4, 3, 4, TOY[((y + 16) / 3 + (x < 0 ? 0 : 2)) % TOY.length]);
  for (let x = -21; x < 21; x++) v.box(x, 20, -1, 1, 3, 3, x > 16 || x < -18 ? 0x9b5cf0 : x === -17 || x === 15 ? 0x5b2fb0 : 0xfff3d6);
}));

/** A yo-yo on its string, 5 long, pointing along +z so it can be aimed and stretched. */
export const ROPE_LENGTH = 5;
export const makeRope = () => {
  const g = new THREE.Group();
  const string = mesh(geo('string', 0.125, (v) => {
    for (let z = 0; z < 40; z++) v.box(-1, -1, z, 1, 1, 1, (z >> 1) & 1 ? 0xffffff : 0xff8cb0);
  }));
  const disc = mesh(geo('yoyo', 0.14, (v) => {
    for (let y = -4; y < 4; y++) for (let z = -4; z < 4; z++) {
      const d = Math.hypot(y + 0.5, z + 0.5);
      if (d < 4.2) for (const x of [-3, -2, 1, 2]) v.set(x, y, z, d < 1.8 ? 0xffe14d : d < 3 ? 0xffffff : 0xe8384f);
      if (d < 2) v.set(-1, y, z, 0xc8ced8).set(0, y, z, 0xc8ced8);
    }
  }));
  g.add(string, disc);
  return { root: g, string, disc };
};

/** Rescue bubble. */
export const makeBubble = () => new THREE.Mesh(
  new THREE.SphereGeometry(1.7, 20, 14),
  new THREE.MeshPhongMaterial({ color: 0xaee8ff, transparent: true, opacity: 0.35, shininess: 120, specular: 0xffffff, depthWrite: false }),
);

/** Dominoes and star lamps beside the road in the toy room. */
export const ruinGeo = () => geo('dominoes', 0.2, (v) => {
  for (let i = -2; i < 3; i++) {
    const z = i * 4;
    v.box(-3, 0, z, 6, 10, 2, 0xfffaf0).box(-3, 5, z, 6, 1, 2, 0x8a8fa3);
    const dots = [[-2, 8], [1, 6], [0, 7], [-2, 1], [1, 3], [0, 2], [-2, 3], [1, 1]].slice(0, 5 + ((i + 2) % 4));
    for (const [x, y] of dots) v.set(x, y, z + 1, INK).set(x, y, z, INK);
  }
});
export const torchGeo = () => geo('lamp-post', 0.25, (v) => {
  for (let y = 0; y < 13; y++) v.box(-1, y, -1, 2, 1, 2, y & 2 ? WHITE : 0xff7ab0);
  v.box(-2, 0, -2, 4, 1, 4, 0xff7ab0);
});
export const flameGeo = () => geo('star-lamp', 0.25, (v) => {
  ['...##...', '...##...', '########', '.######.', '..####..', '.##..##.'].forEach((r, n) => [...r].forEach((ch, x) => ch === '#' && v.box(x - 4, 18 - n, -1, 1, 1, 2, 0xffe14d)));
}, 0.05);

/** Magic floor over a hole: golden blocks, or ice. */
export const makeDeck = (len: number, gold: boolean) => mesh(geo(`deck-${len}-${gold}`, 0.5, (v) => {
  for (let x = -8; x < 8; x++) for (let z = -len; z < len; z++) v.set(x, -1, z, gold ? ((x >> 1) + (z >> 1) & 1 ? 0xffc928 : 0xffe680) : (x * 3 + z) % 4 ? 0xb5ebff : 0xffffff);
  if (gold) for (const x of [-8, 7]) for (let z = -len; z < len; z += 3) v.set(x, 0, z, 0xff8cd9);
}));

/** Goo Magic: the hero as a goo, still wearing his hat. */
export function makeGooHero(css: string): GooModel {
  const g = makeGoo('teal');
  g.wings?.forEach((w) => (w.visible = false));
  const C = hex(css);
  g.body.add(lift(mesh(geo(`goo-hat-${css}`, 0.13, (v) => {
    v.box(-6, 0, -6, 12, 2, 12, WHITE).box(-5, 2, -5, 10, 2, 10, C).box(-3, 4, -3, 6, 1, 6, C).box(-1, 5, -1, 2, 2, 2, WHITE);
  })), 1.12, 1));
  return g;
}

/** A little house for Buddy Town. */
export const makeHouse = (n: number) => mesh(geo(`house-${n}`, 0.3, (v) => {
  const wall = TOY_SOFT[n % 4];
  const roof = TOY[n % TOY.length];
  v.box(-5, 0, -4, 10, 7, 8, wall);
  for (let i = 0; i < 6; i++) v.box(-6 + i, 7 + i, -5, 12 - i * 2, 1, 10, roof);
  for (const z of [-5, 4]) v.box(-1, 0, z, 3, 4, 1, 0x7a4e2a).box(-4, 3, z, 2, 2, 1, 0xffe9a6).box(3, 3, z, 2, 2, 1, 0xffe9a6);
}));
