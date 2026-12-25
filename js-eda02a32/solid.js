// What riders can run into on the painted tracks: the big shapes beside and over the piste, as triangles in a grid of 2 m cells.
// scenery.js fills one grid for each course while it builds the picture, so what looks solid is solid.
import * as M from './mountain.js';
import { touch, ball as cityBall } from './city.js';

const MASK = (1 << 17) - 1, spot = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & MASK;
const grow = (a, n) => { if (a.length >= n) return a; const b = new a.constructor(Math.max(n, a.length * 1.7 | 0, 256)); b.set(a); return b; };
const MARGIN = 15; // nobody gets further than this beside the track
const q = {}, near = { x: 0, y: 0, z: 0 };

/** The nearest point to (px, py, pz) on the triangle that starts at T[o], into `near`. */
function nearest(px, py, pz, T, o) {
  const ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3] - ax, by = T[o + 4] - ay, bz = T[o + 5] - az, cx = T[o + 6] - ax, cy = T[o + 7] - ay, cz = T[o + 8] - az;
  const x = px - ax, y = py - ay, z = pz - az, d1 = bx * x + by * y + bz * z, d2 = cx * x + cy * y + cz * z, put = (u, w) => { near.x = ax + bx * u + cx * w; near.y = ay + by * u + cy * w; near.z = az + bz * u + cz * w; };
  if (d1 <= 0 && d2 <= 0) return put(0, 0);
  const bb = bx * bx + by * by + bz * bz, bc = bx * cx + by * cy + bz * cz, cc = cx * cx + cy * cy + cz * cz, d3 = d1 - bb, d4 = d2 - bc; if (d3 >= 0 && d4 <= d3) return put(1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return put(d1 / (d1 - d3), 0);
  const d5 = d1 - bc, d6 = d2 - cc; if (d6 >= 0 && d5 <= d6) return put(0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return put(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const k = (d4 - d3) / (d4 - d3 + d5 - d6); return put(1 - k, k); }
  const k = 1 / (va + vb + vc); put(vb * k, vc * k);
}

export class Grid {
  constructor() { this.head = new Int32Array(MASK + 1).fill(-1); this.next = new Int32Array(0); this.tri = new Int32Array(0); this.used = 0; this.T = new Float32Array(0); this.count = 0; }
  triangle(P, a, b, c) {
    const o = this.count * 9, T = this.T = grow(this.T, o + 9); for (let k = 0; k < 3; k++) { T[o + k] = P[a * 3 + k]; T[o + 3 + k] = P[b * 3 + k]; T[o + 6 + k] = P[c * 3 + k]; } this.enter(this.count++);
  }
  /** Every cell that triangle t passes through. */
  enter(t) {
    const T = this.T, o = t * 9, lo = [0, 1, 2].map(k => Math.floor(Math.min(T[o + k], T[o + 3 + k], T[o + 6 + k]) / 2)), hi = [0, 1, 2].map(k => Math.floor(Math.max(T[o + k], T[o + 3 + k], T[o + 6 + k]) / 2));
    const one = lo.every((k, i) => k === hi[i]);
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
      if (!one) { const x = i * 2 + 1, y = j * 2 + 1, z = k * 2 + 1; nearest(x, y, z, T, o); if (Math.max(Math.abs(near.x - x), Math.abs(near.y - y), Math.abs(near.z - z)) > 1.74) continue; }
      const h = spot(i, j, k); this.next = grow(this.next, this.used + 1); this.tri = grow(this.tri, this.used + 1); this.next[this.used] = this.head[h]; this.tri[this.used] = t; this.head[h] = this.used++;
    }
  }
  /** Take over the shapes of a batch from shape number `from` on. Left out: small and thin ones, what lies flat on the snow, and what is out of reach. */
  take(batch, from) {
    const P = batch.p;
    for (let n = from; n < batch.parts.length; n++) {
      const [v0, i0, soft] = batch.parts[n]; if (soft) continue; const [v1, i1] = batch.parts[n + 1] || [P.length / 3, batch.i.length], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let by = null, d = 1e9, wide = 0;
      for (let v = v0; v < v1; v++) for (let k = 0; k < 3; k++) { const x = P[v * 3 + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
      const size = lo.map((k, i) => hi[i] - k).sort((a, b) => b - a); if (size[0] < 1.3 || size[1] < .4) continue; // a lamp, an icicle, a pole
      for (let v = v0; v < v1; v += Math.max(1, (v1 - v0) >> 3)) { M.toCourse(P[v * 3], P[v * 3 + 2], q); const a = Math.abs(q.p) - M.widthAt(q.s); if (a < d) { d = a; by = { s: q.s, p: q.p }; } wide = Math.max(wide, a); }
      if (d > MARGIN || hi[1] < M.terrain(by.s, by.p) + .7) continue;
      for (let i = i0; i < i1; i += 3) this.triangle(P, batch.i[i], batch.i[i + 1], batch.i[i + 2]);
    }
  }
  /** The deepest touch of a ball, into `touch` (see city.js). False: it touches nothing. */
  ball(x, y, z, r) {
    touch.depth = 0; const { head, next, tri, T } = this, x0 = Math.floor((x - r) / 2), x1 = Math.floor((x + r) / 2), y0 = Math.floor((y - r) / 2), y1 = Math.floor((y + r) / 2), z0 = Math.floor((z - r) / 2), z1 = Math.floor((z + r) / 2);
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) for (let k = z0; k <= z1; k++) for (let e = head[spot(i, j, k)]; e >= 0; e = next[e]) {
      nearest(x, y, z, T, tri[e] * 9); const a = x - near.x, b = y - near.y, c = z - near.z, l = Math.hypot(a, b, c); if (l < r && l > 1e-6 && r - l > touch.depth) { touch.depth = r - l; touch.x = a / l; touch.y = b / l; touch.z = c / l; }
    }
    return touch.depth > 0;
  }
}
let now = null;
/** The grid of the course that is being ridden. */
export const solids = g => { now = g; };
/** Is there anything to run into here? */
export const walls = () => M.course.city || !!now;
export const ball = (x, y, z, r) => M.course.city ? cityBall(x, y, z, r) : now ? now.ball(x, y, z, r) : false;
