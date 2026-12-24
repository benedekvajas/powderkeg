// The Keg Run's kegs over a ramp hang still. Their places come from one real jump, ridden here before the race:
// straight up the middle, at the speed a good rider has there, let go right at the lip, and steered through the zigzag.
import * as M from './mountain.js';
import { RiderSim, TUNE, underRoof } from './sim.js';
import { clamp, wrapPi } from './util.js';

const RIDER = { speed: 6, edge: 5.5, air: 6, spin: 6.5, guts: 5.5 }, w = {};
/** course.pace: km/h at the lip of each big ramp, in riding order (measured with pace.mjs). */
export function hangKegs(course) {
  const L = M.kickers.filter(k => k.sparks).sort((a, b) => a.s - b.s || a.p - b.p); if (!L.length || L[0].hung) return;
  L.forEach((k, i) => { k.hung = true; perfect(k, (course.pace?.[i] || 130) / 3.6).forEach((q, j) => { const p = M.pickups[k.sparks[j]]; M.toCourse(q.x, q.z, w); Object.assign(p, q, { s: w.s, p: w.p }); }); }); M.sortPickups();
}
/** Where a perfect jump over this ramp at speed v passes, at the five moments that get a keg. */
function perfect(k, v) {
  const S = new RiderSim(RIDER), lip = k.s + k.len, bend = M.bendOf(k), F = bend ? M.ARC.f2 : M.ARC.f; S.free = S.steers = true; S.plain = false; S.reset(Math.max(5, k.s - 26), k.p, v);
  for (let t = 0; S.mode === 'ground' && t < 600; t++) { const I = S.input; M.toWorld(S.s + 10, k.p, w); I.steer = clamp(wrapPi(Math.atan2(w.x - S.pos.x, -(w.z - S.pos.z)) - S.yaw) * 3, -1, 1); I.jump = (lip - S.s) / Math.max(S.speed, 1) > .05; const sp = Math.hypot(S.vel.x, S.vel.z); if (sp > 1) S.vel.multiplyScalar(v / sp); S.step(1 / 120); }
  const T = S.ttl, h = 1 / 120, out = []; let { x, y, z } = S.pos, vx = S.vel.x, vy = S.vel.y, vz = S.vel.z;
  for (let t = 0; out.length < F.length && t < 6; t += h) {
    const hs = Math.hypot(vx, vz), slow = hs > TUNE.softCap ? 1 - S.over(hs) * .6 * h / hs : 1, a = bend * M.ARC.pull(t / T, T) * h / hs, c = Math.cos(a) * slow, s = Math.sin(a) * slow, o = vx; vx = o * c - vz * s; vz = o * s + vz * c; vy -= TUNE.gAir * h; x += vx * h; y += vy * h; z += vz * h;
    if (M.gates.length) { M.toCourse(x, z, w); const g = M.gates.find(g => g.s - w.s <= 170 && w.s <= g.to); if (g) { const H = M.headAt(w.s), o = { y }, u = { y: vy }; underRoof(g, w.s, Math.abs(w.p), o, u, vx * Math.sin(H) - vz * Math.cos(H)); y = o.y; vy = u.y; } }
    if (t >= T * F[out.length]) out.push({ x, y: y + .9, z });
  }
  return out;
}
