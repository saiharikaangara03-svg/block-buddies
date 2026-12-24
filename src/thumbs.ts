// Takes little "photos" of our own 3D models for the cards and buttons, so the
// pictures always match the game and there are no image files to keep in sync.

import * as THREE from 'three';
import { makeBall, makeCoin, makeDeck, makeGooHero, makeCrate, makeGoo, makeHero, makeIceBlock, makePower, makePup, makeShard, makeSnowman, type GooLook } from './models';
import type { RunUpgradeId, SpellId, UpgradeId } from './upgrades';
import type { GooKind } from './config';

type Name = SpellId | UpgradeId | RunUpgradeId | 'star' | 'magnet' | 'buddy' | GooKind | 'triple' | 'giant' | 'freeze';
const pics: Partial<Record<Name, string>> = {};

export function thumb(name: Name): HTMLImageElement {
  const i = new Image();
  i.className = 'thumb';
  i.alt = '';
  i.draggable = false;
  i.src = pics[name] ?? 'data:,';
  return i;
}

function balls(spots: [number, number, number][]): THREE.Group {
  const g = new THREE.Group();
  for (const [x, y, s] of spots) {
    const b = makeBall();
    b.position.set(x, y, 0);
    b.scale.setScalar(s);
    g.add(b);
  }
  return g;
}

const goo = (look: GooLook) => () => makeGoo(look).body;

const HERO = '#ff8c1a';
const jumper = () => {
  const h = makeHero('#3a7bd5');
  h.legL.rotation.x = -1;
  h.legR.rotation.x = 0.9;
  h.armL.rotation.x = h.armR.rotation.x = -2.6;
  const puff = balls([[-0.5, -0.35, 0.8], [0.1, -0.5, 1], [0.6, -0.3, 0.7]]);
  h.root.add(puff);
  return h.root;
};
const coins = () => {
  const g = new THREE.Group();
  [[-0.45, 0, 0.2], [0.5, 0.1, 0], [0, 0.65, -0.2]].forEach(([x, y, z]) => {
    const c = makeCoin();
    c.position.set(x, y, z);
    g.add(c);
  });
  return g;
};

const MODELS: Partial<Record<Name, () => THREE.Object3D>> = {
  fast: () => {
    const h = makeHero('#ffb000');
    h.armR.rotation.x = -2.7;
    h.armL.rotation.x = 0.7;
    const b = makeBall();
    b.position.set(0.55, 2.35, 0.55);
    h.root.add(b);
    return h.root;
  },
  extra: () => balls([[-0.5, 0, 1.3], [0.5, 0, 1.3], [0, 0.8, 1.3]]),
  splash: () => balls([[0, 0, 2.6], [-1.2, 0.7, 0.6], [1.2, 0.8, 0.7], [-1, -0.8, 0.5], [1.1, -0.7, 0.5], [0.2, 1.3, 0.6]]),
  frost: () => {
    const g = new THREE.Group();
    [[0, 0, 1], [-0.8, -0.4, 0.6], [0.8, -0.3, 0.7]].forEach(([x, y, s]) => {
      const m = makeShard();
      m.position.set(x, y, 0);
      m.scale.setScalar(s);
      g.add(m);
    });
    return g;
  },
  blocks: () => makeDeck(4, true),
  gooey: () => makeGooHero(HERO).body,
  frosty: () => makePower('freeze'),
  magic: () => makePower('star'),
  jump2: jumper,
  rich: coins,
  guard: () => makePup().root,
  star2: () => makePower('star'),
  star: () => makePower('star'),
  pull: () => makePower('magnet'),
  magnet: () => makePower('magnet'),
  snowman: makeSnowman,
  pup: () => makePup().root,
  ice: makeIceBlock,
  crate: makeCrate,
  charge: () => balls([[0, 0, 4], [-1.7, -0.7, 1.7], [1.7, -0.7, 1.7]]),
  heart: () => makePower('heart'),
  triple: () => makePower('triple'),
  giant: () => makePower('giant'),
  freeze: () => makePower('freeze'),
  buddy: goo('purple'),
  flyer: goo('teal'), helmet: goo('steel'), bomb: goo('bomb'), splitter: goo('orange'), big: goo('lime'), digger: goo('brown'),
};

/** Photograph everything once at start-up. */
export function takePhotos(): void {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(200, 200, false);
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(-3, 6, 7);
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0x9fb4e0, 1.7));
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  const box = new THREE.Box3();
  const ball = new THREE.Sphere();
  for (const [name, make] of Object.entries(MODELS) as [Name, () => THREE.Object3D][]) {
    const m = make();
    m.rotation.y = name === 'pup' ? 0.75 : 0.45;
    scene.add(m);
    box.setFromObject(m).getBoundingSphere(ball);
    cam.position.set(0, 0.32, 1).normalize().multiplyScalar(ball.radius * 3.75).add(ball.center);
    cam.lookAt(ball.center);
    r.render(scene, cam);
    pics[name] = r.domElement.toDataURL('image/png');
    scene.remove(m);
  }
  r.dispose();
  r.forceContextLoss();
}
