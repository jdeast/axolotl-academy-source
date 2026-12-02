import type { Rect } from './logic';

// Smooth territory outlines. The ownership grid is blurred (a small Gaussian), and each owner's area is traced at the
// halfway level with marching squares over the cell centers, interpolating along each edge, so edges are smooth
// curves at any zoom. The pond is cut into tiles, each holding one Path2D per owner (in cell units, filled once with
// nonzero, so pieces join without seams); only tiles whose cells changed are rebuilt. Squares fully inside one owner
// are merged into row runs. Each tile also traces one square past its edges, so neighboring tiles overlap and no
// hairline shows between them.

const R = 3; // blur radius, cells
const SIGMA = 1.4; // cells
export const TILE = 24; // cells

const KERNEL: number[] = [];
for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) KERNEL.push(Math.exp(-(dx * dx + dy * dy) / (2 * SIGMA * SIGMA)));

export class Territory {
  readonly tw: number;
  readonly th: number;
  private tiles: Path2D[][];
  /** Which owners have anything in each tile, so drawing skips empty paths. */
  private has: boolean[][];

  constructor(
    private w: number,
    private h: number,
    private owners: number,
  ) {
    this.tw = Math.ceil(w / TILE);
    this.th = Math.ceil(h / TILE);
    this.tiles = Array.from({ length: this.tw * this.th }, () => []);
    this.has = Array.from({ length: this.tw * this.th }, () => []);
  }

  /** Rebuilds the tiles near the changed cells (all of them when `changed` is null). */
  rebuild(owner: Uint8Array, changed: Rect | null) {
    const m = R + 2;
    const [x0, y0, x1, y1] = changed ? [changed.x0 - m, changed.y0 - m, changed.x1 + m, changed.y1 + m] : [0, 0, this.w - 1, this.h - 1];
    const tx0 = Math.max(0, Math.floor(x0 / TILE));
    const ty0 = Math.max(0, Math.floor(y0 / TILE));
    const tx1 = Math.min(this.tw - 1, Math.floor(x1 / TILE));
    const ty1 = Math.min(this.th - 1, Math.floor(y1 / TILE));
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) this.build(owner, tx, ty);
  }

  /** Fills the tiles that overlap the visible cells, with the context already scaled to cell units. */
  draw(c: CanvasRenderingContext2D, view: Rect, colors: string[]) {
    const tx0 = Math.max(0, Math.floor(view.x0 / TILE));
    const ty0 = Math.max(0, Math.floor(view.y0 / TILE));
    const tx1 = Math.min(this.tw - 1, Math.floor(view.x1 / TILE));
    const ty1 = Math.min(this.th - 1, Math.floor(view.y1 / TILE));
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const t = ty * this.tw + tx;
        for (let o = 1; o < this.owners; o++) {
          if (!this.has[t][o]) continue;
          c.fillStyle = colors[o];
          c.fill(this.tiles[t][o]);
        }
      }
    }
  }

  private build(owner: Uint8Array, tx: number, ty: number) {
    const { w, h, owners } = this;
    // Squares join the centers of cells (i, j) .. (i + 1, j + 1). Square i = -1 covers the half cell along the
    // pond's edge (the caller clips to the pond). This tile traces one square past each side.
    const si0 = Math.max(-1, tx * TILE - 2);
    const si1 = Math.min(w - 1, (tx + 1) * TILE + 1);
    const sj0 = Math.max(-1, ty * TILE - 2);
    const sj1 = Math.min(h - 1, (ty + 1) * TILE + 1);
    // Blurred values for the cells those squares touch (beyond the edge counts as the nearest cell inside).
    const cx0 = Math.max(0, si0);
    const cy0 = Math.max(0, sj0);
    const cx1 = Math.min(w - 1, si1 + 1);
    const cy1 = Math.min(h - 1, sj1 + 1);
    const rw = cx1 - cx0 + 1;
    const rn = rw * (cy1 - cy0 + 1);
    const F = new Float32Array(rn * owners);
    const plain = new Uint8Array(rn);
    for (let y = cy0; y <= cy1; y++) {
      for (let x = cx0; x <= cx1; x++) {
        const r = (y - cy0) * rw + (x - cx0);
        const o = owner[y * w + x];
        let same = true;
        for (let dy = -R; dy <= R && same; dy++) {
          const yy = Math.min(h - 1, Math.max(0, y + dy)) * w;
          for (let dx = -R; dx <= R; dx++) {
            if (owner[yy + Math.min(w - 1, Math.max(0, x + dx))] !== o) {
              same = false;
              break;
            }
          }
        }
        if (same) {
          plain[r] = 1;
          F[o * rn + r] = 1;
          continue;
        }
        let total = 0;
        let j = 0;
        for (let dy = -R; dy <= R; dy++) {
          const yy = Math.min(h - 1, Math.max(0, y + dy)) * w;
          for (let dx = -R; dx <= R; dx++, j++) {
            F[owner[yy + Math.min(w - 1, Math.max(0, x + dx))] * rn + r] += KERNEL[j];
            total += KERNEL[j];
          }
        }
        for (let o2 = 0; o2 < owners; o2++) F[o2 * rn + r] /= total;
      }
    }

    const paths = Array.from({ length: owners }, () => new Path2D());
    const has = new Array<boolean>(owners).fill(false);
    const at = (x: number, y: number) => (Math.min(cy1, Math.max(cy0, y)) - cy0) * rw + (Math.min(cx1, Math.max(cx0, x)) - cx0);
    const ownerAt = (x: number, y: number) => owner[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
    const xs = new Float64Array(8);
    const ys = new Float64Array(8);
    let n = 0;
    const corner = (v: number, x: number, y: number, v2: number, x2: number, y2: number) => {
      if (v >= 0.5) {
        xs[n] = x;
        ys[n++] = y;
      }
      if (v >= 0.5 !== v2 >= 0.5) {
        const t = (0.5 - v) / (v2 - v);
        xs[n] = x + (x2 - x) * t;
        ys[n++] = y + (y2 - y) * t;
      }
    };
    for (let j = sj0; j <= sj1; j++) {
      let runOwner = -1;
      let runStart = 0;
      const flush = (end: number) => {
        if (runOwner > 0) {
          paths[runOwner].rect(runStart + 0.5, j + 0.5, end - runStart, 1);
          has[runOwner] = true;
        }
        runOwner = -1;
      };
      for (let i = si0; i <= si1; i++) {
        const ka = at(i, j);
        const kb = at(i + 1, j);
        const kc = at(i + 1, j + 1);
        const kd = at(i, j + 1);
        const o = ownerAt(i, j);
        if (plain[ka] && plain[kb] && plain[kc] && plain[kd] && ownerAt(i + 1, j) === o && ownerAt(i + 1, j + 1) === o && ownerAt(i, j + 1) === o) {
          if (runOwner !== o) {
            flush(i);
            runOwner = o;
            runStart = i;
          }
          continue;
        }
        flush(i);
        for (let o2 = 1; o2 < owners; o2++) {
          const base = o2 * rn;
          const va = F[base + ka];
          const vb = F[base + kb];
          const vc = F[base + kc];
          const vd = F[base + kd];
          if (va < 0.5 && vb < 0.5 && vc < 0.5 && vd < 0.5) continue;
          // Clip the square to the part at or above the halfway level, corner by corner, clockwise.
          n = 0;
          corner(va, i + 0.5, j + 0.5, vb, i + 1.5, j + 0.5);
          corner(vb, i + 1.5, j + 0.5, vc, i + 1.5, j + 1.5);
          corner(vc, i + 1.5, j + 1.5, vd, i + 0.5, j + 1.5);
          corner(vd, i + 0.5, j + 1.5, va, i + 0.5, j + 0.5);
          const p = paths[o2];
          p.moveTo(xs[0], ys[0]);
          for (let q = 1; q < n; q++) p.lineTo(xs[q], ys[q]);
          p.closePath();
          has[o2] = true;
        }
      }
      flush(si1 + 1);
    }
    const t = ty * this.tw + tx;
    this.tiles[t] = paths;
    this.has[t] = has;
  }
}
