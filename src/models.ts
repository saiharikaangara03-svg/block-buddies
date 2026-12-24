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
  jungle: () => [
    // tall jungle tree with hanging vines
    geo('jungle-tree', 0.32, (v) => {
      v.box(-1, 0, -1, 3, 15, 3, 0x6b4a2a).box(-3, 0, 0, 2, 2, 1, 0x6b4a2a).box(2, 0, -2, 2, 2, 1, 0x5a3d22);
      v.box(-7, 14, -6, 14, 2, 13, 0x2f7a35).box(-5, 16, -5, 10, 2, 10, 0x3c9340).box(-3, 18, -3, 6, 1, 6, 0x57b04a);
      for (const [x, z, n] of [[-7, -3, 7], [-6, 5, 5], [6, 1, 8], [3, 6, 6], [5, -6, 5], [-2, -6, 9]]) v.box(x, 14 - n, z, 1, n, 1, 0x4fa83a);
    }),
    // fern
    geo('fern', 0.24, (v) => {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) for (let i = 0; i < 6; i++) v.set(dx * i, [1, 3, 4, 4, 3, 1][i], dz * i, i % 2 ? 0x3f9a3c : 0x5fbf4a);
      v.box(0, 0, 0, 1, 3, 1, 0x3f7a30);
    }),
    // an old goo idol, carved in stone, with gold eyes
    geo('idol', 0.3, (v) => {
      v.box(-5, 0, -4, 10, 2, 8, 0x8a7c5c);
      v.box(-4, 2, -3, 8, 7, 6, 0xb0a07a).box(-3, 9, -2, 6, 1, 4, 0xb0a07a).box(-5, 4, -1, 1, 3, 2, 0x9a8b68).box(4, 4, -1, 1, 3, 2, 0x9a8b68);
      for (const z of [-4, 3]) v.box(-3, 5, z, 2, 2, 1, GOLD).box(1, 5, z, 2, 2, 1, GOLD).box(-2, 3, z, 4, 1, 1, 0x4a4030);
      for (const [x, y, z] of [[-4, 8, -3], [-4, 7, 2], [2, 9, 1], [3, 8, -3], [-3, 9, 0], [0, 9, -2]]) v.set(x, y, z, 0x5fa848);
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
  else if (decor === 'jungle') v.box(0, 0, 0, 1, 5, 1, 0x5fbf4a).box(2, 0, 1, 1, 3, 1, 0x3f9a3c).box(-2, 0, -1, 1, 4, 1, 0x4fa83a).set(0, 5, 0, 0xff7a3a).set(-2, 4, -1, 0xffe14d);
  else v.box(-2, 0, -1, 4, 2, 3, 0x6d617f).set(0, 2, 0, 0x7d7090);
});

// ---------- Goo Run: things on the road ----------

export const makeCoin = () => mesh(geo('coin', 0.1, (v) => {
  ['..YYYY..', '.YLLLLY.', 'YLLOOLLY', 'YLOLLLLY', 'YLOLLLLY', 'YLLOOLLY', '.YLLLLY.', '..YYYY..'].forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch !== '.') for (const z of [0, 1]) v.set(x - 4, 3 - y, z, ch === 'Y' ? 0xf0a000 : ch === 'O' ? 0xe08a00 : 0xffd83a);
  }));
}, 0), glowish, false);

/** Each world has its own colours for walls and rocks. */
const STONE: Record<string, [number, number, number]> = {
  trees: [0x9aa3ad, 0xb4bcc8, 0x6fcb4f],
  pines: [0x7fbfe8, 0xa6daf7, 0xffffff],
  cacti: [0xc9763f, 0xdd8c50, 0xf6d58a],
  crystals: [0x5b4a78, 0x76609a, 0xff8a2a],
  jungle: [0x94866a, 0xb3a37e, 0x5fa848],
};

/** Low: jump over it or go around. */
export const makeRock = (decor: string) => mesh(geo(`rock-${decor}`, 0.15, (v) => {
  const [a, b, top] = STONE[decor];
  v.box(-6, 0, -4, 12, 3, 8, a).box(-5, 3, -3, 9, 2, 6, b).box(-4, 5, -2, 6, 1, 4, top).box(4, 0, 2, 3, 2, 3, b);
}));

/** Tall: you must go around. */
export const makeWall = (decor: string) => mesh(geo(`wall-${decor}`, 0.25, (v) => {
  const [a, b, top] = STONE[decor];
  for (let y = 0; y < 11; y++) for (let x = -4; x < 4; x++) for (let z = -2; z < 2; z++) v.set(x, y, z, (Math.floor((x + (y & 2)) / 4) + (y >> 1)) & 1 ? a : b);
  v.box(-4, 11, -2, 8, 1, 4, top).box(-4, 12, -2, 2, 1, 4, top).box(2, 12, -2, 2, 1, 4, top);
  // a big red X that says "not this way"
  for (let i = 0; i < 5; i++) v.set(i - 2, 3 + i, 1, 0xff3b4d).set(2 - i, 3 + i, 1, 0xff3b4d);
}));

/** Lies across the whole road: jump! */
export const makeLog = () => mesh(geo('log', 0.18, (v) => {
  for (let x = -21; x < 21; x++) for (let y = 0; y < 5; y++) for (let z = -2; z < 3; z++) {
    if (Math.hypot(y - 2, z) < 2.7) v.set(x, y, z, Math.abs(x + 0.5) > 20 ? 0xe8c08a : (x + y * 3) % 7 === 0 ? 0x6b4423 : 0x8a5a30);
  }
  for (const x of [-14, -4, 9]) v.box(x, 4, -1, 2, 2, 2, 0x5fbf4a);
}));

/** Hangs across the whole road: duck! */
export const makeBeam = () => {
  const g = new THREE.Group();
  g.add(mesh(geo('beam', 0.2, (v) => {
    v.box(-20, 0, -1, 2, 15, 2, 0x7a4e2a).box(18, 0, -1, 2, 15, 2, 0x7a4e2a);
    for (let x = -18; x < 18; x++) for (let y = 7; y < 14; y++) for (const z of [-1, 0]) v.set(x, y, z, (Math.floor((x + y + 40) / 3)) & 1 ? 0xffd23f : 0x2a2a3a);
    // an arrow pointing down on each lane
    for (const c of [-12, 0, 12]) v.box(c - 1, 11, 1, 2, 2, 1, WHITE).box(c - 4, 10, 1, 8, 1, 1, WHITE).box(c - 3, 9, 1, 6, 1, 1, WHITE).box(c - 2, 8, 1, 4, 1, 1, WHITE).box(c - 1, 7, 1, 2, 1, 1, WHITE);
  })));
  return g;
};

/** Checkered finish line. */
export const makeGate = () => mesh(geo('gate', 0.25, (v) => {
  v.box(-18, 0, -1, 2, 36, 2, 0xffc21a).box(16, 0, -1, 2, 36, 2, 0xffc21a);
  for (let x = -18; x < 18; x++) for (let y = 32; y < 38; y++) for (const z of [-1, 0]) v.set(x, y, z, ((x + 18) >> 1) + (y >> 1) & 1 ? 0x1b1430 : WHITE);
  for (const x of [-18, 16]) v.box(x, 38, -1, 2, 2, 2, 0xff3b5c);
}));

/** Water (or lava!) across the road: jump! */
export const makeRiver = (lava: boolean, bank: number) => {
  const g = new THREE.Group();
  g.add(mesh(geo(`river-${lava}`, 0.4, (v) => {
    for (let x = -18; x < 18; x++) for (let z = -3; z < 3; z++) v.set(x, 0, z, lava ? ((x + z) % 3 ? 0xff5a1f : 0xffc23f) : (x * 2 + z) % 5 ? 0x2f9df0 : 0x9fdcff);
  }, 0.08), glowMat, false));
  g.children[0].scale.y = 0.1;
  g.add(mesh(geo(`bank-${bank}`, 0.4, (v) => {
    for (let x = -18; x < 18; x++) for (const z of [-4, 3]) if ((x * 7 + z) % 5) v.set(x, 0, z, bank);
  })));
  g.children[1].scale.y = 0.45;
  return g;
};

export const makeBoulder = (decor: string) => mesh(geo(`boulder-${decor}`, 0.2, (v) => {
  const [a, b] = STONE[decor];
  v.blob(5.2, 5.2, 5.2, 0, (x, y, z) => ((x * 3 + y * 5 + z * 7) % 5 === 0 ? darker(a, 0.75) : (x + y + z) & 1 ? a : b), 2.1);
}));

/** The wide roller Kings push at you. */
export const makeRoller = () => mesh(geo('roller', 0.2, (v) => {
  for (let x = -18; x < 18; x++) for (let y = -2; y < 3; y++) for (let z = -2; z < 3; z++) {
    if (Math.hypot(y, z) < 2.8) v.set(x, y, z, Math.floor((x + 40) / 4) & 1 ? 0xff5a4d : WHITE);
  }
}));

// ---------- Goo Run: pits, planks and ropes ----------

/** The inside of a hole in the road: rock walls and a glowing river far below.
 *  The road itself is cut open by stage.ts. */
export const makePit = (len: number, rock: number, lava: boolean) => {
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
  g.add(mesh(geo(`pit-floor-${len}-${lava}`, 1, (v) => {
    for (let x = -8; x < 8; x++) for (let z = -h; z < h; z++) v.set(x, -deep, z, lava ? ((x + z) % 3 ? 0xe04a12 : 0xffb03a) : (x * 2 + z) % 5 ? 0x1f7fb8 : 0x7fd0ea);
  }, 0.08), glowMat, false));
  g.position.y = -0.03;
  g.children[0].position.y = -0.03; // just under the road's edge
  return g;
};

/** A wobbly wooden bridge for one lane. */
export const makePlank = (len: number) => mesh(geo(`plank-${len}`, 0.25, (v) => {
  const n = (len + 1) * 2;
  for (let z = -n; z < n; z++) {
    if (z % 4 !== 0) v.box(-4, -1, z, 8, 1, 1, Math.floor(z / 4) & 1 ? 0xa8713c : 0x945f2e);
    for (const x of [-5, 4]) v.set(x, -1, z, 0xd8b878);
    if (z % 10 === 0) for (const x of [-5, 4]) v.box(x, 0, z, 1, 4, 1, 0x7a4e2a);
  }
  for (let z = -n; z < n; z++) for (const x of [-5, 4]) v.set(x, z % 10 === 0 ? 4 : 3, z, 0xd8b878);
}));

/** A stone arch over the pit that the ropes hang from. */
export const makeArch = (decor: string) => mesh(geo(`arch-${decor}`, 0.5, (v) => {
  const [a, b, top] = STONE[decor];
  for (const x of [-19, 16]) for (let y = -14; y < 22; y++) v.box(x, y, -1, 3, 1, 3, (y >> 1) & 1 ? a : b);
  for (let x = -19; x < 19; x++) v.box(x, 20, -1, 1, 3, 3, (x >> 1) & 1 ? a : b).set(x, 23, x % 2 ? 0 : -1, top);
  v.box(-2, 19, 1, 4, 5, 2, GOLD).box(-1, 21, 3, 1, 1, 1, INK).box(1, 21, 3, 1, 1, 1, INK); // little gold goo face
}));

/** One rope, 5 long, pointing along +z so it can be aimed and stretched. */
export const ROPE_LENGTH = 5;
export const makeRope = () => mesh(geo('rope', 0.125, (v) => {
  for (let z = 0; z < 40; z++) {
    v.box(-1, -1, z, 2, 2, 1, (z >> 1) & 1 ? 0xf0cf8a : 0xc99a4e);
    if (z % 9 === 5) v.set(1, 0, z, 0x5fbf4a).set(2, 0, z, 0x7ed957).set(-2, -1, z + 1, 0x5fbf4a);
  }
  v.box(-2, -2, 0, 4, 4, 3, 0xff5a4d); // red knot: grab here
}));

/** Rescue bubble. */
export const makeBubble = () => new THREE.Mesh(
  new THREE.SphereGeometry(1.7, 20, 14),
  new THREE.MeshPhongMaterial({ color: 0xaee8ff, transparent: true, opacity: 0.35, shininess: 120, specular: 0xffffff, depthWrite: false }),
);

/** Broken temple walls and torches along the road. */
export const ruinGeo = () => geo('ruin', 0.25, (v) => {
  const [a, b, moss] = STONE.jungle;
  for (let z = -7; z < 7; z++) for (let y = 0; y < 4 - (Math.abs(z * 5) % 3); y++) v.box(-1, y, z, 3, 1, 1, (z + (y & 1)) >> 1 & 1 ? a : b);
  for (let z = -7; z < 7; z += 3) v.set(0, 4 - (Math.abs(z * 5) % 3), z, moss);
});
export const torchGeo = () => geo('torch-post', 0.25, (v) => {
  const [a, b] = STONE.jungle;
  for (let y = 0; y < 12; y++) v.box(-1, y, -1, 3, 1, 3, (y >> 1) & 1 ? a : b);
  v.box(-2, 12, -2, 5, 1, 5, GOLD);
});
export const flameGeo = () => geo('flame', 0.25, (v) => v.box(-1, 13, -1, 3, 2, 3, 0xff8a1f).box(0, 15, 0, 1, 2, 1, 0xffe14d).box(0, 13, 1, 1, 2, 1, 0xffe14d), 0.1);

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
