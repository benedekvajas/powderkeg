// The city's shapes: made by the C++ builder in a worker, once per visit, then kept. Also what riders can run into.
/** Runs inside the worker, so it may use nothing from outside. */
function work() {
  const none = () => 0; let X;
  const SHEET = [['pos', Float32Array], ['nk', Int8Array], ['col', Uint8Array], ['uv', Float32Array], ['lit', Uint8Array], ['idx', Uint32Array]], REST = [['dots', Float32Array], ['lamps', Float32Array], ['people', Float32Array], ['things', Float32Array], ['hard', Float32Array], ['cells', Int32Array]];
  const send = (m, move = []) => self.postMessage(m, move);
  const take = (names, first = 0) => { // copies out of the builder's memory
    const B = X.memory.buffer, H = new Uint32Array(B, X.head(), 32), o = {}; names.forEach(([n, T], k) => { o[n] = new T(B, H[(first + k) * 2] ? H[(first + k) * 2 + 1] : 0, H[(first + k) * 2]).slice(); });
    if (o.idx && o.pos.length < 196608) o.idx = new Uint16Array(o.idx); return o;
  };
  const buffers = o => Object.values(o).map(a => a.buffer).filter(Boolean), at = p => [...new Float32Array(X.memory.buffer, p, 3)];
  self.onmessage = async e => {
    try {
      const { code, size, far } = e.data, bytes = Uint8Array.from(atob(code), c => c.charCodeAt(0));
      X = (await WebAssembly.instantiate(bytes, { wasi_snapshot_preview1: { fd_close: none, fd_seek: none, fd_write: none } })).instance.exports; X._initialize?.();
      const n = X.begin();
      for (let v = 0; v < 20; v++) for (const lod of [0, 1]) { X.tower(v, lod ? far : 0); const o = take([...SHEET, ['dots', Float32Array]]); send({ tower: v, lod, ...o }, buffers(o)); }
      X.towers(); { const o = take([['towers', Float32Array]]); send(o, buffers(o)); }
      for (let i = -1; i < X.streets(); i++) { const org = at(X.street(i)), o = take(SHEET); send({ street: i, org, ...o }, buffers(o)); }
      for (let i = 0; i < n; i++) { const org = at(X.stretch(i)), o = take([...SHEET, ...REST]); send({ stretch: i, n, org, ...o }, buffers(o)); }
      send({ ready: true });
      for (let i = 0; i < 19; i++) { const p = X.texture(i, size), a = new Uint8Array(X.memory.buffer, p, size * size * 4).slice(); send({ texture: i, size, data: a }, [a.buffer]); }
      send({ done: true }); self.close();
    } catch (x) { send({ error: String(x) }); }
  };
}

export const city = { parts: [], towers: [], lods: [[], []], streets: [], textures: [], ready: false, failed: '', count: 76, onTexture: null };
let going = null;
/** Build the city. Resolves when all of its shapes are there; the pictures on its walls follow. */
export function loadCity(size = 512, tell = null) {
  city.tell = tell; if (going) return going;
  return going = (async () => {
    try {
      const code = (await import('./cityCode.js')).default, url = URL.createObjectURL(new Blob([`(${work})()`], { type: 'text/javascript' })), w = new Worker(url);
      await new Promise((ok, no) => {
        w.onerror = e => no(new Error(e.message || 'worker')); w.onmessage = ({ data: d }) => {
          if (d.error) no(new Error(d.error)); else if (d.texture !== undefined) { city.textures[d.texture] = d; city.onTexture?.(d); }
          else if (d.tower !== undefined) city.lods[d.lod][d.tower] = d; else if (d.towers) city.towers = d.towers; else if (d.street !== undefined) city.streets.push(d);
          else if (d.stretch !== undefined) { city.count = d.n; city.parts[d.stretch] = d; addSolids(d); city.tell?.((d.stretch + 1) / d.n); }
          else if (d.ready) { city.ready = true; ok(); } else if (d.done) URL.revokeObjectURL(url);
        };
        w.postMessage({ code, size, far: 3 });
      });
    } catch (e) { console.error('The city could not be built', e); city.failed = String(e); city.ready = true; } // plain snow then, but everything else works
    return city;
  })();
}

// ---- What riders can run into: triangles in a grid of 2 m cells -----------------------------------------------
const MASK = (1 << 19) - 1, head = new Int32Array(MASK + 1).fill(-1), spot = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & MASK;
let next = new Int32Array(0), tri = new Int32Array(0), used = 0, T = new Float32Array(0), count = 0;
const grow = (a, n) => { if (a.length >= n) return a; const b = new a.constructor(Math.max(n, a.length * 1.6 | 0)); b.set(a); return b; };
function addSolids(d) {
  const C = d.cells, n = C.length / 4; next = grow(next, used + n); tri = grow(tri, used + n); T = grow(T, (count + d.hard.length / 9) * 9); T.set(d.hard, count * 9);
  for (let k = 0; k < n; k++) { const h = spot(C[k * 4], C[k * 4 + 1], C[k * 4 + 2]); next[used] = head[h]; tri[used] = count + C[k * 4 + 3]; head[h] = used++; }
  count += d.hard.length / 9; d.hard = d.cells = null;
}
export const touch = { depth: 0, x: 0, y: 0, z: 0 };
let qx = 0, qy = 0, qz = 0;
/** The nearest point of triangle t to a point, into qx, qy, qz. */
function nearest(px, py, pz, t) {
  const o = t * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3] - ax, by = T[o + 4] - ay, bz = T[o + 5] - az, cx = T[o + 6] - ax, cy = T[o + 7] - ay, cz = T[o + 8] - az;
  const x = px - ax, y = py - ay, z = pz - az, d1 = bx * x + by * y + bz * z, d2 = cx * x + cy * y + cz * z, put = (u, w) => { qx = ax + bx * u + cx * w; qy = ay + by * u + cy * w; qz = az + bz * u + cz * w; };
  if (d1 <= 0 && d2 <= 0) return put(0, 0);
  const bb = bx * bx + by * by + bz * bz, bc = bx * cx + by * cy + bz * cz, cc = cx * cx + cy * cy + cz * cz, d3 = d1 - bb, d4 = d2 - bc; if (d3 >= 0 && d4 <= d3) return put(1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return put(d1 / (d1 - d3), 0);
  const d5 = d1 - bc, d6 = d2 - cc; if (d6 >= 0 && d5 <= d6) return put(0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return put(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const k = (d4 - d3) / (d4 - d3 + d5 - d6); return put(1 - k, k); }
  const k = 1 / (va + vb + vc); put(vb * k, vc * k);
}
/** The deepest touch of a ball, into `touch`. False: it touches nothing. */
export function ball(x, y, z, r) {
  touch.depth = 0; const x0 = Math.floor((x - r) / 2), x1 = Math.floor((x + r) / 2), y0 = Math.floor((y - r) / 2), y1 = Math.floor((y + r) / 2), z0 = Math.floor((z - r) / 2), z1 = Math.floor((z + r) / 2);
  for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) for (let k = z0; k <= z1; k++) for (let e = head[spot(i, j, k)]; e >= 0; e = next[e]) {
    nearest(x, y, z, tri[e]); const a = x - qx, b = y - qy, c = z - qz, l = Math.hypot(a, b, c); if (l < r && l > 1e-6 && r - l > touch.depth) { touch.depth = r - l; touch.x = a / l; touch.y = b / l; touch.z = c / l; }
  }
  return touch.depth > 0;
}
