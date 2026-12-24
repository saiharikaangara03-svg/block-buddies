// Turns little coloured blocks ("voxels") into 3D shapes the graphics card can draw.
//
// Building a model works like LEGO: put coloured cubes at x,y,z with set() or
// box(), then call geometry(). It only keeps the faces you can see from
// outside, and darkens the inner corners a little so blocks look solid.

import * as THREE from 'three';

const OFF = 512; // lets us store negative positions
const key = (x: number, y: number, z: number) => x + OFF + (y + OFF) * 1024 + (z + OFF) * 1048576;

const tmp = new THREE.Color();

export class Vox {
  private cells = new Map<number, number>();

  has(x: number, y: number, z: number): boolean {
    return this.cells.has(key(x, y, z));
  }

  set(x: number, y: number, z: number, color: number): this {
    this.cells.set(key(x, y, z), color);
    return this;
  }

  remove(x: number, y: number, z: number): this {
    this.cells.delete(key(x, y, z));
    return this;
  }

  /** A solid box with its lowest corner at x,y,z. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number): this {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) for (let k = 0; k < d; k++) this.set(x + i, y + j, z + k, color);
    return this;
  }

  /** A boxy ball. `power` 2 = round, higher = more like a cube. */
  blob(rx: number, ry: number, rz: number, cy: number, color: (x: number, y: number, z: number) => number, power = 2.6): this {
    for (let x = -Math.ceil(rx); x < Math.ceil(rx); x++) {
      for (let y = Math.floor(cy - ry); y < Math.ceil(cy + ry); y++) {
        for (let z = -Math.ceil(rz); z < Math.ceil(rz); z++) {
          const d =
            Math.abs((x + 0.5) / rx) ** power + Math.abs((y + 0.5 - cy) / ry) ** power + Math.abs((z + 0.5) / rz) ** power;
          if (d <= 1) this.set(x, y, z, color(x, y, z));
        }
      }
    }
    return this;
  }

  /** Paint the frontmost block at x,y (for faces). `out` pushes it outward by that many blocks. */
  paint(x: number, y: number, color: number, out = 0): this {
    for (let z = 30; z > -30; z--) {
      if (this.has(x, y, z)) return this.set(x, y, z + out, color);
    }
    return this;
  }

  /** Paint a small picture on the front. Rows go top to bottom; '.' = leave alone. */
  face(x0: number, yTop: number, rows: string[], colors: Record<string, number>, out = 0): this {
    rows.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch in colors) this.paint(x0 + c, yTop - r, colors[ch], out);
    }));
    return this;
  }

  /** @param size how big one block is  @param speckle random light/dark per block (0 = flat colour) */
  geometry(size: number, speckle = 0.05): THREE.BufferGeometry {
    const pos: number[] = [];
    const nor: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const p = [0, 0, 0];

    for (const [k, color] of this.cells) {
      const cx = (k % 1024) - OFF;
      const cy = (Math.floor(k / 1024) % 1024) - OFF;
      const cz = Math.floor(k / 1048576) - OFF;
      // always the same "random" for the same block, so models don't flicker
      const h = Math.abs(Math.sin(cx * 12.99 + cy * 78.23 + cz * 37.72) * 43758.5) % 1;
      tmp.setHex(color).multiplyScalar(1 + (h - 0.5) * 2 * speckle);

      for (let d = 0; d < 3; d++) {
        const u = (d + 1) % 3;
        const v = (d + 2) % 3;
        for (const s of [1, -1]) {
          const n = [0, 0, 0];
          n[d] = s;
          if (this.has(cx + n[0], cy + n[1], cz + n[2])) continue; // hidden face
          const base = pos.length / 3;
          const ao: number[] = [];
          for (const [du, dv] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
            p[0] = cx; p[1] = cy; p[2] = cz;
            if (s > 0) p[d] += 1;
            p[u] += du;
            p[v] += dv;
            pos.push(p[0] * size, p[1] * size, p[2] * size);
            nor.push(n[0], n[1], n[2]);
            // corner shading: how many neighbours crowd this corner?
            const q = [cx + n[0], cy + n[1], cz + n[2]];
            const a = [...q];
            const b = [...q];
            const c = [...q];
            a[u] += du ? 1 : -1;
            b[v] += dv ? 1 : -1;
            c[u] += du ? 1 : -1;
            c[v] += dv ? 1 : -1;
            const s1 = this.has(a[0], a[1], a[2]) ? 1 : 0;
            const s2 = this.has(b[0], b[1], b[2]) ? 1 : 0;
            const level = s1 && s2 ? 0 : 3 - s1 - s2 - (this.has(c[0], c[1], c[2]) ? 1 : 0);
            ao.push(level);
            const shade = [0.55, 0.7, 0.85, 1][level];
            col.push(tmp.r * shade, tmp.g * shade, tmp.b * shade);
          }
          const quad = ao[0] + ao[2] >= ao[1] + ao[3] ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
          if (s < 0) quad.reverse();
          for (const i of quad) idx.push(base + i);
        }
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
}
