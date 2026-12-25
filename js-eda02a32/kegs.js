// The Keg Run's kegs over a ramp hang where a perfect jump at the rider's own speed flies. Their places come from real jumps, ridden here:
// straight up the middle, let go right at the lip, and steered through the zigzag. They never follow where somebody steers.
import * as M from './mountain.js';
import { RiderSim, TUNE, underRoof } from './sim.js';
import { walls, ball } from './solid.js';
import { clamp, wrapPi } from './util.js';

const RIDER = { speed: 6, edge: 5.5, air: 6, spin: 6.5, guts: 5.5 }, w = {};
const SLOW = .9; // slower than this part of the usual speed of a ramp and they stay out of reach: braking is no way to get them
const LOW = 28, TOP = 64, STEP = 3; // m/s: nobody gets the kegs nearer than the first, nobody rides faster than the second, and in between they are worked out this far apart
/** course.pace: km/h at the lip of each big ramp, in riding order (measured with pace.mjs). That is where the kegs wait until somebody comes. */
export function hangKegs(course) {
  const L = M.kickers.filter(k => k.sparks).sort((a, b) => a.s - b.s || a.p - b.p); if (!L.length || L[0].hung) return;
  L.forEach((k, i) => { k.hung = true; k.pace = (course.pace?.[i] || 130) / 3.6; k.arcs = []; perfect(k, k.pace).forEach((q, j) => { const p = M.pickups[k.sparks[j]]; M.toCourse(q.x, q.z, w); Object.assign(p, q, { s: w.s, p: w.p }); }); }); M.sortPickups();
}
/** Puts the five kegs over ramp k where a perfect jump at speed v flies. Only the speed counts: they always hang over the middle of the ramp and its own zigzag, wherever the rider is or points. */
export function kegsAt(k, v, at) {
  const x = (Math.min(TOP, Math.max(LOW, k.pace * SLOW, v)) - LOW) / STEP, i = Math.min(Math.floor(x), Math.ceil((TOP - LOW) / STEP) - 1), f = x - i, a = k.arcs[i] ||= perfect(k, LOW + i * STEP), b = k.arcs[i + 1] ||= perfect(k, LOW + (i + 1) * STEP);
  a.forEach((p, j) => { const q = b[j], o = at[j]; o.x = p.x + (q.x - p.x) * f; o.y = p.y + (q.y - p.y) * f; o.z = p.z + (q.z - p.z) * f; if (M.course.city) free(o); }); return at;
}
/** Where a perfect jump over this ramp at speed v passes, at the five moments that get a keg. */
function perfect(k, v) {
  const S = new RiderSim(RIDER), lip = k.s + k.len, bend = M.bendOf(k), F = bend ? M.ARC.f2 : M.ARC.f; S.free = S.steers = true; S.plain = false; S.keep = () => {}; S.reset(Math.max(5, k.s - 26), k.p, v);
  for (let t = 0; S.mode === 'ground' && t < 600; t++) { const I = S.input; M.toWorld(S.s + 10, k.p, w); I.steer = clamp(wrapPi(Math.atan2(w.x - S.pos.x, -(w.z - S.pos.z)) - S.yaw) * 3, -1, 1); I.jump = (lip - S.s) / Math.max(S.speed, 1) > .05; const sp = Math.hypot(S.vel.x, S.vel.z); if (sp > 1) S.vel.multiplyScalar(v / sp); S.step(1 / 120); }
  const x0 = S.pos.clone(), v0 = S.vel.clone(), h = 1 / 120, g = {}, side = Math.abs(k.p) > M.widthAt(k.s) - 2;
  // One flight that is planned to last T seconds, with a steady push to the side where the piste bends away. to: when it really ends, off: how far it gets off the piste
  const fly = (T, lean) => {
    const out = []; let { x, y, z } = x0, vx = v0.x, vy = v0.y, vz = v0.z, off = 0, t = 0, n = 0;
    for (; t < 6; t += h) {
      const hs = Math.hypot(vx, vz), slow = hs > TUNE.softCap ? 1 - S.over(hs) * .6 * h / hs : 1, a = (bend * M.ARC.pull(t / T, T) + lean) * h / hs, c = Math.cos(a) * slow, s = Math.sin(a) * slow, o = vx; vx = o * c - vz * s; vz = o * s + vz * c; vy -= TUNE.gAir * h; x += vx * h; y += vy * h; z += vz * h;
      if (M.gates.length) { M.toCourse(x, z, w); const g = M.gates.find(g => g.s - w.s <= 170 && w.s <= g.to); if (g) { const H = M.headAt(w.s), o = { y }, u = { y: vy }; underRoof(g, w.s, Math.abs(w.p), o, u, vx * Math.sin(H) - vz * Math.cos(H)); y = o.y; vy = u.y; } }
      if (out.length < F.length && t >= T * F[out.length]) { out.push({ x, y: y + .9, z }); if (!side) { M.toCourse(x, z, w); const d = Math.abs(w.p) - M.widthAt(w.s) + 2.5; if (d > off) off = d, n = Math.sign(w.p); } }
      if (t > .3 && y <= M.ground(x, z, g).h) break;
    }
    while (out.length < F.length) out.push({ x, y: y + .9, z }); return { out, to: t, off, n };
  };
  let T = S.ttl, f = fly(T, 0); for (let i = 0; i < 3 && f.to < T - .04; i++) f = fly(T = f.to, 0); // under a roof it is over sooner than it looked
  for (let lean = 1, n = -f.n; f.off > 0 && lean <= 14; lean++) { const q = fly(T, n * lean); if (q.off < f.off) f = q; }
  if (M.course.city) for (const q of f.out) free(q); return f.out;
}
/** Between houses and signs a keg makes room: down or up to where a rider passes, and never past the edge of a roof. */
function free(q) {
  M.toCourse(q.x, q.z, w); const W = M.widthAt(w.s) - 1.5; if (Math.abs(w.p) > W) { const s = w.s, p = Math.sign(w.p) * W, h = q.y - M.ground(q.x, q.z, {}).h; M.toWorld(s, p, q); q.y = M.terrain(s, p) + clamp(h, 1.2, 30); }
  if (!walls()) return; const y = q.y, low = M.ground(q.x, q.z, {}).h + 1; for (let d = 0; d < 14; d += .5) for (const e of [-1, 1]) { const h = Math.max(low, y + d * e); if (!ball(q.x, h, q.z, .9)) { q.y = h; return; } }
}
