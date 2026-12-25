// Computer riders. They use the same sim and the same inputs as the player.
import * as M from './mountain.js';
import { clamp, lerp, wrapPi, rng, TAU } from './util.js';
import { TUNE } from './sim.js';

const w = {};
export class Bot {
  constructor(sim, { skill = .7, style = .5, seed = 1, aggro = .2, reach = 1 } = {}) {
    this.sim = sim; sim.fresh = true; this.skill = skill; this.style = style; this.aggro = aggro; this.reach = reach; this.rnd = rng(seed);
    this.lane = (this.rnd() * 2 - 1) * .5; this.goal = null; this.seen = new Set(); this.plan = null; this.side = this.rnd() < .5 ? -1 : 1; this.wasAir = false; this.laneT = 0; this.asked = null; this.route = null;
    // Orders from a game mode: go after this rider, keep away from that one, ride through this spot
    this.chase = this.avoid = this.mark = null; this.ready = 0;
  }
  think(dt, others = []) {
    const S = this.sim, I = S.input, r = this.rnd;
    I.shove = I.reset = I.drift = false;
    if (S.mode === 'crash') { I.jump = r() < .3; I.steer = I.pitch = I.grabs = 0; I.boost = false; return; }
    if (S.mode === 'air') return this.fly(I);
    this.wasAir = false; this.plan = null; I.grabs = 0;
    if (S.mode === 'rail') { // the same balance as the player, read a little late
      this.balT = (this.balT || 0) - dt; if (this.balT < 0) { this.balT = .36 - this.skill * .16; this.hand = clamp(-(S.bal * 2.4 + S.balV * .75) + (r() - .5) * (2.6 - this.skill * 1.3), -1, 1); }
      I.steer = this.hand; I.pitch = 0; I.jump = S.railD > S.rail.total * (.6 + this.skill * .32); I.boost = S.od > 0;
      if (S.segT > .7 && r() < dt * this.style * 2.2) I.grabs = 1 << Math.floor(r() * 4); return;
    }

    const W = M.widthAt(S.s), v = S.speed, pipe = M.pipeAt(S.s) > .5;
    if ((this.laneT -= dt) < 0) { this.lane = clamp(this.lane + (r() - .5) * .7, -.6, .6); this.laneT = 1.5 + r() * 2; }
    let pT = this.lane * W;
    const sec = M.sectionAt(S.s + 40);
    if (sec.ridge || M.sectionAt(S.s).ridge) { const sd = Math.abs(S.p) > 3 ? Math.sign(S.p) : this.side; pT = sd * (15 + this.lane * 6); }

    // A side route coming up: bold and skilled riders go for it now and then
    if (!this.route) { const q = M.ROUTES.find(q => S.s > q.s0 - 105 && S.s < q.s0 - 10); if (q && this.asked !== q) { this.asked = q; if (Math.abs(S.p - q.at[0][1]) < (q.under || !S.plain ? 20 : 28) && r() < (this.dare ?? .1 + this.skill * .3)) { this.route = q; this.goal = null; } } }
    else if (S.s > this.route.s1 - 4 || (S.s > this.route.s0 + 45 && !S.route)) this.route = null;
    const line = this.route;
    // Choose the next ramp or rail worth riding
    if (this.goal && S.s > this.goal.s + (this.goal.t === 'kicker' ? this.goal.len : 0)) this.goal = null;
    if (this.mark || this.chase) { this.goal = null; this.route = null; }
    else if (!this.goal && !line) for (const f of [...M.kickers, ...M.rails]) {
      if (f.s < S.s + 8 || f.s > S.s + 95 || this.seen.has(f)) continue;
      if (f.fly) { this.seen.add(f); continue; }
      const must = f.t === 'kicker' && f.w > 30, reach = Math.abs(f.t === 'kicker' ? f.p - S.p : f.p0 - S.p) < (f.s - S.s) * (f.t === 'kicker' ? .42 : .3);
      if (!must && ((M.sectionAt(f.s).ridge && Math.sign(f.p ?? f.p0) !== Math.sign(S.p)) || !reach)) continue;
      if (!must) this.seen.add(f);
      if (must || r() < .35 + this.style * .5) { if (!this.goal || f.s < this.goal.s) this.goal = f; }
    }
    if (S.plain && !line) pT = this.lineUp(pT, W);
    const g = this.goal;
    if (g) pT = g.t === 'kicker' ? (g.w > 30 ? clamp(S.p, -9, 9) : g.p + this.lane * g.w * .3) : g.p0;
    let look = g && g.t === 'rail' ? 6 + v * .3 : 9 + v * .5;
    if (line) { look = 7 + v * .42; pT = M.routeP(line, S.s + look); for (const [s, d] of line.ob) if (s > S.s - 1 && s < S.s + 34) pT = M.routeP(line, S.s + look) - Math.sign(d) * 1.5; }
    if (pipe) { look = 15 + v * .1; pT = this.side * (this.style > .35 ? 17 : 6); if (Math.abs(S.p) > 9 && S.landT < .6) this.side = -Math.sign(S.p); }

    if (this.mark) { const d = this.mark.s - S.s; look = clamp(d, 5, 14 + v * .75); pT = lerp(S.p, this.mark.p, clamp(look / Math.max(5, d))); }
    if (this.chase) { look = clamp(this.chase.s - S.s + v * .25, 7, 14 + v * .6); pT = clamp(this.chase.p, -W + 1.5, W - 1.5); }
    if (this.avoid && Math.abs(this.avoid.s - S.s) < 22) pT = clamp(S.p + (S.p >= this.avoid.p ? 1 : -1) * W * .7, -W + 2, W - 2);
    // Out for revenge: ride alongside whoever it is
    if (this.hunt && !line) { const h = this.hunt, d = h.s - S.s; if (Math.abs(d) < 26 && M.pipeAt(S.s) < .3) { this.goal = null; pT = clamp(h.p + (S.p > h.p ? 1.5 : -1.5), -W + 2, W - 2); look = 7 + v * .3; } }
    // Dodge
    if (!line && !(g && g.w > 30)) for (let b = Math.floor(S.s / 20), i = b; i <= b + 2; i++) for (const o of M.obBucket.get(i) || []) {
      const ds = o.s - S.s; if (ds < 0 || ds > 14 + v) continue;
      const pAt = S.p + (pT - S.p) * clamp(ds / look); const m = o.r * o.scale + 1.9;
      if (Math.abs(pAt - o.p) < m) { const sd = o.p > W - 3 ? -1 : o.p < -W + 3 ? 1 : Math.sign(pAt - o.p) || 1; pT = o.p + sd * (m + 1.2); look = Math.max(8, ds); }
    }
    M.toWorld(S.s + look, pT, w);
    const want = Math.atan2(w.x - S.pos.x, -(w.z - S.pos.z)), err = wrapPi(want - S.yaw);
    I.steer = clamp(err * (pipe ? 3 : 2.6), -1, 1);
    I.pitch = Math.abs(err) > .75 && v > 24 && !pipe ? -.6 : Math.abs(err) < .25 ? 1 : 0;

    // Too fast for the next corner: sit up, then brake
    let bend = 0; for (let d = 10; d < 20 + v * 1.6; d += 12) bend = Math.max(bend, Math.abs(wrapPi(M.headAt(S.s + d + 8) - M.headAt(S.s + d - 8))) / 16);
    const safe = Math.sqrt(TUNE.hold * (S.free ? TUNE.free.hold : 1) * (.8 + S.stats.edge * .04) * (.8 + this.skill * .25) / Math.max(bend, .004));
    if (S.blind > 0) I.steer = clamp(I.steer + Math.sin(S.blind * 9) * .6, -1, 1); // can't see a thing
    if (this.chase && this.chase.s < S.s - 2) I.pitch = this.chase.s < S.s - 8 ? -.8 : -.3; // wait for them
    if (!pipe && v > safe) I.pitch = v > safe * 1.12 ? -.8 : 0;
    // Better riders swing round it instead, and come out with a push
    const slip = S.drift > .3 ? wrapPi(want - Math.atan2(S.vel.x, -S.vel.z)) : err;
    I.drift = !S.free && !pipe && (this.skill > .35 || S.rule === 'burst') && v > 16 && v > safe * lerp(1.1, .92, this.skill) && Math.abs(slip) > (this.drifts ? .12 : lerp(.5, .34, this.skill));
    if (I.drift) { I.pitch = 0; I.steer = clamp(slip * 2.6, -1, 1); } this.drifts = I.drift;

    // Load on the way up, pop at the lip
    const k = M.kickers.find(k => S.s > k.s - 10 && S.s < k.s + k.len && Math.abs(S.p - k.p) < k.w / 2);
    if (k) { if (this.lipK !== k) { this.lipK = k; this.early = (r() + r() + r()) / 3 * (1 - this.skill) * .7; } I.jump = S.s < k.s + k.len - .6 - v * (.012 + this.early); } // nobody lets go right at the lip every time
    else if (pipe) I.jump = Math.abs(S.p) > 6 && Math.abs(S.p) < 13.4 && Math.sign(S.p) === this.side && this.style > .35;
    else if (g && g.t === 'rail' && Math.abs(S.p - g.p0) < 2.6) { const ds = g.s - S.s; I.jump = ds < v * .85 && ds > v * .16; if (I.jump) I.steer *= .7; } // load, then pop onto the rail
    else I.jump = false;
    if (I.jump) { I.drift = this.drifts = false; I.pitch = 0; if (k) I.steer *= .6; }
    if (S.rule === 'classic') I.boost = S.od > 0 || (!this.hoard && Math.abs(err) < .3 && S.meter > (this.boostOn ? .06 : .45 - this.skill * .2));
    else I.boost = S.rule === 'burst' && S.meter >= 1 && (this.ready += dt) > 1.2 - this.skill && Math.abs(err) < .35; // set it off once the way is clear
    if (S.meter < 1) this.ready = 0; this.boostOn = I.boost;
    this.age = (this.age || 0) + dt;
    if (this.age > 14 && S.shoveCd < -5 && r() < this.aggro * dt * 2) for (const o of others) if (o !== S && !o.player && o.mode !== 'crash' && o.immune <= 0 && o.pos.distanceTo(S.pos) < 2.6) I.shove = true;
    // Riders remember who floored them
    if (S.grudge && S.shoveCd < 0 && S.grudge.mode !== 'crash' && S.grudge.immune <= 0 && S.grudge.pos.distanceTo(S.pos) < 3 && r() < dt * 3) { I.shove = true; S.grudge = null; }
  }
  /** Item races: aim for the next box or boost pad that is within reach. */
  lineUp(pT, W) {
    const S = this.sim; let best = null; if (this.want && S.s > this.want.s - 2) this.want = null; if (this.want) return this.want.p;
    for (const b of M.boxes) if (b.s > S.s + 10 && b.s < S.s + 85 && !this.seen.has(b)) { this.seen.add(b); const L = b.ps.filter(p => Math.abs(p - S.p) < (b.s - S.s) * .35).sort((x, y) => Math.abs(x - this.lane * W) - Math.abs(y - this.lane * W)); if (L.length && this.rnd() < .55 + this.skill * .4) best = { s: b.s, p: L[0] }; }
    for (const q of M.pads) if (!best && q.s > S.s + 8 && q.s < S.s + 60 && !this.seen.has(q)) { if (Math.abs(q.p - S.p) > (q.s - S.s) * .35 || Math.abs(q.p) > W) continue; this.seen.add(q); if (this.rnd() < .35 + this.skill * .55) best = { s: q.s + 3, p: q.p }; }
    this.want = best; return best ? best.p : pT;
  }
  fly(I) {
    const S = this.sim, r = this.rnd; if (S.plain) { I.steer = I.pitch = 0; I.jump = false; return; }
    if (!this.wasAir) {
      this.wasAir = true; const T = S.ttl - .55; this.plan = null;
      if (T > .25 && r() < .5 + this.style * .5) {
        const flip = T > .9 && r() < this.style * .75, dir = (S.free && S.arc?.w && S.arc.bend) || (r() < .5 ? -1 : 1), rate = TUNE.spinTop + S.stats.spin * .34, fr = 4.6 + S.stats.spin * .24;
        const eff = T * (.6 + this.skill * .4) * this.reach;
        const halves = flip ? 0 : Math.max(0, Math.floor((eff - .3) * rate / Math.PI));
        const flips = flip ? Math.max(0, Math.floor((eff - .25) * fr / TAU)) : 0;
        this.plan = { spin: halves * Math.PI, flips: flips * TAU, dir, grab: 1 << Math.floor(r() * 4), sup: S.od > 0 && S.ttl > 2.0, kick: S.flicks && S.ttl > .95 && r() < this.style * .4 ? 1 + (S.ttl > 1.7 && r() < this.skill * .7) + (S.ttl > 2.6 && r() < this.skill * .4) : 0, at: r() * 4 | 0 };
      }
      this.trail = S.free && S.arc?.w && r() < .35 + this.skill * .6 ? 1 + (r() - .5) * (1.3 - this.skill) : 0; // how well the kegs are followed, 1 is exactly
    }
    const P = this.plan; I.steer = I.pitch = 0; I.jump = I.drift = false; I.grabs = 0; I.boost = false; const lead = this.trail ? this.after(S) * this.trail : 0; I.steer = clamp(lead, -.7, .7);
    if (S.free && S.ttl > .15 && Math.abs(S.landP || 0) > M.widthAt(S.landS || S.s) - 4) { I.steer = -Math.sign(S.landP) * .9; if (S.ttl > .45) I.grabs = P ? P.grab : 0; return; } // coming down beside the track: first of all steer back
    if (!P) return;
    if (P.sup) { if (S.ttl > .4 && !(S.super && S.super.done) && !S.airSupers.length) { I.boost = true; I.grabs = P.grab; } return; }
    if (S.ttl > .4) {
      if (Math.abs(S.spin) + Math.abs(S.wSpin) * .25 < P.spin) I.steer = P.dir * lead < -.25 ? I.steer : P.dir;
      if (Math.abs(S.flip) + Math.abs(S.wFlip) * .25 < P.flips) I.pitch = P.dir;
    }
    if (P.kick) { if (S.flick) return; if (S.flicked.length >= P.kick || S.ttl < .85) P.kick = 0; else { I.drift = S.airT > .1 && S.tick % 2 > 0; if (I.drift) { const k = (P.at + S.flicked.length) % 4; I.steer = k === 1 ? 1 : k === 0 ? -1 : 0; I.pitch = k === 2 ? 1 : k === 3 ? -1 : 0; } return; } } if (S.flick) return;
    if (S.airT > .2 && S.ttl > .45) I.grabs = P.grab;
  }
  /** How hard to steer in the air to meet the next keg: 1 is all the way right. */
  after(S) {
    const A = S.arc; if (!A?.w) return 0; if (A.fixed) { const v = S.vel, h2 = v.x * v.x + v.z * v.z || 1; for (const o of A.at) { const x = o.x - S.pos.x, z = o.z - S.pos.z, t = (x * v.x + z * v.z) / h2; if (t < .06) continue; const q = Math.max(.12, t); return (x * -v.z + z * v.x) / Math.sqrt(h2) * 2 / (q * q) / TUNE.free.air; } return 0; }
    const F = S.constructor.when(A), j = F.findIndex(f => A.end * f > S.airT + .06); if (j < 0) return 0; const o = A.at[j], t = Math.max(.12, A.end * F[j] - S.airT), v = S.vel, hs = Math.hypot(v.x, v.z) || 1;
    return ((o.x - S.pos.x - v.x * t) * -v.z + (o.z - S.pos.z - v.z * t) * v.x) / hs * 2 / (t * t) / TUNE.free.air;
  }
}
