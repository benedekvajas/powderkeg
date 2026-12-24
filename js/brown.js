// The Brown Run: three short races, six riders, six abilities. Rules only: no drawing, no sound, no buttons.
// Match keeps the points and the picking between the races, Brown runs the abilities during a race.
import * as M from './mountain.js';
import { Items, PATCH } from './items.js';
import { TUNE } from './sim.js';
import { RUNS } from './tracks.js';
import { clamp } from './util.js';

/** Flip tricks on the button that drifts in the other modes. A trial: false takes them out everywhere. */
export const FLIPS = true;
export const COST = 1 / 3;                 // what an ability takes, always: a third of the bar
export const POINTS = [10, 7, 5, 3, 2, 1]; // for each place. The last race counts double
export const EACH = 2;                     // how many of each ability lie on the table between the races
export const WAIT = 1;                     // seconds between two abilities

/** What there is. d: what it does. up: what the upgrade adds. out: how to get away. hit: what the rider who was hit reads. trick: what it pays. need: when it can be used. */
export const KIT = {
  ball: { name: 'Snowball', up: 'Yellow Snowballs', d: 'Hits the rider ahead and slows them down.', d2: 'Three at once, for the next three riders ahead.', out: 'Jump, or swerve just before it lands', hit: 'Snowball in the face', trick: 'Bullseye', aim: 1, color: '#8fe6ff' },
  lax: { name: 'Laxative', up: 'Double Dose', d: 'You leave a brown trail. Riders who touch it slip.', d2: 'The trail is twice as wide and lasts longer.', out: 'Steer around the trail, or jump over it', hit: 'You rode through it', trick: 'Skid Mark', color: '#a8662a' },
  stew: { name: 'Bean Stew', up: 'Second Helping', d: 'A fart pushes you forward. The cloud chokes riders behind you.', d2: 'A longer push and a much bigger cloud.', out: 'Swing out of the green cloud', hit: 'You breathed it in', trick: 'Gas Attack', color: '#9dff4a' },
  plunger: { name: 'Plunger', up: 'Used Plunger', d: 'Sticks to the rider ahead and pulls you up to them.', d2: 'Reaches further, pulls harder and slows them more.', out: 'Jump just before it lands', hit: 'Plunger on your back', trick: 'Suction', aim: 1, color: '#ff5a3c' },
  loo: { name: 'Portaloo', up: 'Festival Season', d: 'Drops on the rider ahead. They steer from inside, seeing almost nothing.', d2: 'Two at once, for the next two riders ahead.', out: 'Swerve when the shadow gets small', hit: 'You are in a Portaloo', trick: 'Occupied', aim: 1, color: '#4fb4ff' },
  salami: { name: 'Frozen Salami', up: 'Family Size', d: 'Slaps every rider right beside you off their line.', d2: 'Reaches further and slaps twice.', out: 'Keep your distance', hit: 'Salami to the face', trick: 'Slapped', near: 1, color: '#ff8f9c' },
};
export const KINDS = Object.keys(KIT);
/** The numbers behind it, for the plain and the upgraded version. Tuned with arena.mjs. */
export const P = {
  ball: [{ n: 1, keep: .58, wob: 1 }, { n: 3, keep: .58, wob: 1 }],
  lax: [{ t: 5, wide: 0, keep: .66, slick: 1 }, { t: 6.5, wide: 1.5, keep: .66, slick: 1 }],
  stew: [{ t: 1.7, a: 6, cap: 1.16, R: 3.2 }, { t: 2.6, a: 7, cap: 1.2, R: 4.6 }],
  plunger: [{ reach: 110, t: 1.8, a: 8, cap: 1.2, drag: .13 }, { reach: 200, t: 2.4, a: 10, cap: 1.25, drag: .26 }],
  loo: [{ n: 1, t: 2.2, keep: .84 }, { n: 2, t: 2.2, keep: .84 }],
  salami: [{ R: 7, n: 1, keep: .78 }, { R: 9.4, n: 2, keep: .78 }],
};
const REACH = 150, SAFE = 3.2; // metres abilities can aim, seconds of peace after a hit
PATCH.spill = { R: 2.6, life: 14 };

// ---- the start: hold your pressure ----
/** What the needle has to hit. The same for everybody in a race, never the same twice. z: where the green begins, w: how wide it is, T: seconds from empty to bursting, a: how much the needle speeds up on the way. */
export const gaugeOf = rnd => ({ z: .42 + rnd() * .3, w: .07 + rnd() * .03, T: .8 + rnd() * .75, a: 1 + rnd() * .8 });
export const NEAR = .1; // either side of the green
/** Speed over the line in m/s, and seconds of push after it. */
export const LAUNCH = { green: { v: 21, push: 1.1 }, near: { v: 18, push: .4 }, none: { v: 14, push: 0 }, burst: { v: 7, push: 0 } };
export class Squeeze {
  constructor(q) { this.q = q; this.t = 0; this.x = 0; this.end = ''; this.on = false; }
  /** hold: the jump button. Letting go settles it, and so does waiting too long. */
  step(dt, hold) {
    if (this.end) return; if (hold) { this.on = true; this.t += dt; this.x = Math.min(1, (this.t / this.q.T) ** this.q.a); if (this.x >= 1) this.end = 'burst'; } else if (this.on) { this.on = false; if (this.x < .1) this.t = this.x = 0; /* only touched it */ else this.settle(); }
  }
  settle() { const { z, w } = this.q, x = this.x; this.end ||= x < .1 ? 'none' : x < z - NEAR ? 'none' : x < z ? 'near' : x <= z + w ? 'green' : x <= z + w + NEAR ? 'near' : 'burst'; return this.end; }
  /** What a computer rider makes of it. k: skill, 0 to 1. */
  static luck(k, rnd = Math.random) { const r = rnd(); return r < .12 + .55 * k ? 'green' : r < .5 + .4 * k ? 'near' : r < .9 + .08 * k ? 'none' : 'burst'; }
}

// ---- the match ----
const mix = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Seats are numbers from 0. Everything here is plain data, so it can travel between players as it is. */
export class Match {
  constructor(n = 6, rnd = Math.random) {
    this.rnd = rnd; const deal = mix([...KINDS].sort((a, b) => a < b ? -1 : 1), rnd);
    this.d = { gauge: [0, 1, 2].map(() => gaugeOf(rnd)), grid: [0, 1, 2].map(() => mix([0, 1, 2, 3, 4, 5], rnd)), race: 0, pts: Array(n).fill(0), last: Array.from({ length: n }, (_, i) => i), kit: Array.from({ length: n }, (_, i) => [{ id: deal[i % 6], lv: 1 }, null]), places: [], gain: [], left: null, turn: 0, order: [] };
  }
  get final() { return this.d.race === 2; }
  get over() { return this.d.places.length === 3; }
  get course() { return RUNS[this.d.race]; }
  /** What each place is worth in this race. */
  worth(place, race = this.d.race) { return POINTS[place - 1] * (race === 2 ? 2 : 1); }
  /** Seats from first to last. order: how the race stands or ended, first to last. With `live` its points are counted in already. */
  table(order = this.d.last, live = false) { const p = this.d.pts.map((x, i) => x + (live ? this.worth(order.indexOf(i) + 1) : 0)); return p.map((x, i) => ({ seat: i, pts: x })).sort((a, b) => b.pts - a.pts || order.indexOf(a.seat) - order.indexOf(b.seat)); }
  /** A race is over. order: seats from first to last. */
  finish(order) {
    const d = this.d; d.last = [...order]; d.places.push([...order]); d.gain = d.pts.map((_, i) => this.worth(order.indexOf(i) + 1)); d.pts = d.pts.map((x, i) => x + d.gain[i]);
    if (this.over) return; d.race++; d.left = Object.fromEntries(KINDS.map(k => [k, EACH])); d.turn = 0; d.order = this.table().map(x => x.seat).reverse();
  }
  /** Whose turn it is to pick, or -1 when everybody has. */
  get picker() { const d = this.d; return d.left && d.turn < d.order.length ? d.order[d.turn] : -1; }
  /** What picking this would do: 'new', 'up', 'swap', or why not: 'gone', 'have', 'max'. After the first race everybody gets a second ability, after the second they can upgrade or swap. */
  can(seat, id) {
    const d = this.d, k = d.kit[seat], own = k.find(x => x?.id === id); if (!d.left?.[id]) return 'gone';
    if (!k[1]) return own ? 'have' : 'new'; return own ? own.lv > 1 ? 'max' : 'up' : 'swap';
  }
  /** slot: which of the two to give up for a new one. */
  pick(seat, id, slot = 1) {
    const d = this.d, how = this.can(seat, id); if (seat !== this.picker || !['new', 'up', 'swap'].includes(how)) return false;
    const k = d.kit[seat]; d.left[id]--; if (how === 'new') k[1] = { id, lv: 1 }; else if (how === 'up') k.find(x => x.id === id).lv = 2; else k[slot] = { id, lv: 1 }; d.turn++; d.did = { seat, id, how, slot }; return true;
  }
  /** Keep what you have. Only after the second race. */
  skip() { if (this.picker >= 0) this.d.turn++; }
  /** A computer rider's choice. */
  choose(seat, rnd = this.rnd) {
    const ok = KINDS.filter(id => ['new', 'up', 'swap'].includes(this.can(seat, id))), ups = ok.filter(id => this.can(seat, id) === 'up'), good = this.course.good, x = ups.length && rnd() < .7 ? ups : ok.filter(id => good.includes(id) && rnd() < .6);
    const id = (x.length ? x : ok)[rnd() * (x.length || ok.length) | 0], slot = rnd() < .5 ? 0 : 1; return { id, slot };
  }
}

// ---- during a race ----
export class Brown extends Items {
  /** racers have kit: [{ id, lv }, or null]. me: the player on this machine. */
  constructor(racers, me, rnd = Math.random) {
    super(racers, me, rnd); this.spare = !!me; this.feed = []; this.most = 160;
    for (const r of racers) { const S = r.sim; S.plain = false; S.soft = S.free = S.steers = true; S.flicks = FLIPS; S.rule = 'classic'; S.meter = 0; r.kit ||= [null, null]; r.cd = r.rest = 0; r.human = r === me; r.wait = 3 + rnd() * 2; r.swings = 0; r.gas = 0; r.plan = null; r.tally = { used: 0, hits: 0, taken: 0, by: {} }; }
  }
  /** How much of the bar is there: the Fuse, or what is left of a lit one. */
  bar(S) { return S.od > 0 ? S.det > 0 ? 1 : S.od / TUNE.litTime : S.meter; }
  goals(r, k) {
    if (!KIT[k.id].aim) return []; const q = P[k.id][k.lv - 1], L = this.ahead(r, q.reach || REACH), up = L.filter(x => x.sim.mode !== 'crash'); return (up.length ? up : L).slice(0, q.n || 1);
  }
  /** What pressing the button would do: 'ready', or what is missing: 'empty', 'poor', 'wait', 'alone'. */
  state(r, slot) {
    const k = r.kit[slot]; if (!k) return 'empty'; if (this.bar(r.sim) < COST - .001) return 'poor'; if (r.cd > 0) return 'wait'; if (KIT[k.id].aim && !this.goals(r, k).length) return 'alone'; return 'ready';
  }
  /** told: another player's rider did it, and this is who they aimed at. */
  use(r, slot, told = null) {
    const S = r.sim, k = told ? told.k : r.kit[slot]; if (!k) return false; const id = k.id, q = P[id][k.lv - 1];
    if (!told) { if (S.oob > 0 || S.mode === 'crash' || r.done) return false; const st = this.state(r, slot); if (st !== 'ready') { S.emit('dry', { slot, st, id }); return false; } if (S.od > 0) { if (!S.det) S.od = Math.max(.01, S.od - TUNE.litTime * COST); } else S.meter = Math.max(0, S.meter - COST); }
    const to = told ? told.to : this.goals(r, k); r.cd = WAIT; r.wait = .8 + this.rnd() * 1.6; r.tally.used++; r.tally.by[id] = (r.tally.by[id] || 0) + 1; S.emit('useItem', { id, lv: k.lv, slot }); if (!told) this.onUse?.(r, k, to);
    if (id === 'ball') to.forEach((x, i) => { this.shoot(r, x, 'ball'); const b = this.shots.at(-1); b.T += i * .22; b.lv = k.lv; });
    if (id === 'lax') { r.trail = new Set(); r.lax = q.t; r.laxLv = k.lv; r.drop = .5; }
    if (id === 'stew') { S.push = { t: q.t, a: q.a, cap: q.cap }; r.gas = q.t; r.gasLv = k.lv; r.drop = 0; r.stink = new Set(); }
    if (id === 'salami') { S.shoveT = .5; r.swing = .5; r.swung = false; r.swings = q.n - 1; r.reach = q.R; }
    if (id === 'plunger') for (const x of to) { this.lines.push({ id: ++this.id, r, to: x, t: 0, T: .55, on: false, q }); this.near(x); }
    if (id === 'loo') to.forEach((x, i) => { this.loos.push({ id: ++this.id, r, to: x, t: -i * .25, T: 1.5, x: 0, y: 0, z: 0 }); this.near(x); });
    return true;
  }
  /** Computer riders leave a person alone for a while after somebody aimed at them. */
  near(x) { x.rest = 5; if (x === this.me) this.meCd = 5; }
  player(r) { const I = r.sim.input, now = (I.a1 ? 1 : 0) | (I.a2 ? 2 : 0), hit = now & ~(r.held || 0); r.held = now; if (hit & 1) this.use(r, 0); if (hit & 2) this.use(r, 1); }

  /** A hit gets through unless the rider was hit a moment ago. */
  strike(x, by, how, told = false) {
    const S = x.sim; if (x.net && !told) return false; if (!told && (S.immune > 0 || S.hitCd > 0 || S.oob > 0 || S.mode === 'crash' || x.done)) return false;
    S.hitCd = SAFE; if (!told) this.onStrike?.(x, by, how); x.tally.taken++; const net = !!x.net, kind = { brown: 'lax', cloud: 'stew', spill: 'loo' }[how] || how, mine = by && by !== x;
    if (mine) { by.tally.hits++; if (!by.net && by.sim.mode !== 'crash' && by.sim.oob <= 0) by.sim.addTrick(KIT[kind].trick, 300); this.onHit?.(x, by); } this.log(by, kind, x);
    S.push.t = 0; S.emit('hurt', { by: by?.def.name, me: by === this.me, how, kind }); // on another player's rider only what can be seen of it: what it does to them is up to their own machine
    const v = k => { if (net) return; if (S.mode === 'rail') S.railV *= k; else { S.vel.x *= k; S.vel.z *= k; } }, q = P[kind][0]; if (!net) S.dropCombo();
    if (how === 'ball') { S.wobble = q.wob; S.smear = 1.6; S.stain = 'spit'; v(q.keep); }
    if (how === 'brown') { S.slick = q.slick; S.wobble = .4; v(q.keep); S.dirty = 4.5; S.smear = 2.2; S.stain = 'poo'; }
    if (how === 'spill') { S.slick = .7; v(.86); S.dirty = 4.5; }
    if (how === 'cloud') { S.choke = 1.6; v(.88); if (!net) S.meter = Math.max(0, S.meter - .06); }
    if (how === 'loo') { S.loo = q.t; x.boxed = by; if (!S.player) S.blind = q.t * .7; v(q.keep); }
    if (how === 'salami') { if (!net) this.fling(S, 8); v(q.keep); }
    return true;
  }
  /** Another player's machine tells what happened to their rider. */
  hear(x, by, how) { const h = this.lines.find(h => h.to === x && h.r === by && !h.told); if (how === 'missed' || how === 'held') { if (h) h.told = how === 'held' ? 'hit' : 'miss'; return; } if (how === 'plunger') { if (h) h.told = 'hit'; if (by) this.stick(x, by, true); return; } this.strike(x, by, how, true); }
  /** Who did what to whom, newest last, for the list on the screen. */
  log(by, id, to) { this.feed.push({ by, id, to, t: this.time }); if (this.feed.length > 4) this.feed.shift(); }

  /** Computer riders wait for a sensible moment, share out their Fuse between boost and abilities, and don't gang up on the player. */
  think(r, dt) {
    if (r.net || !r.bot) return; const S = r.sim, taste = r.taste ?? .65; if (!r.plan) r.plan = this.rnd() < taste ? 'use' : this.rnd() < .4 ? 'full' : 'boost'; r.bot.hoard = r.plan !== 'boost'; if (S.od > 0 && r.plan === 'full') r.plan = 'use'; if (r.plan === 'boost' && S.meter < .08) r.plan = null;
    if (r.done || (r.wait -= dt) > 0 || r.plan !== 'use' || S.mode === 'crash') return; r.wait = .25 + this.rnd() * (.9 - (r.bot.skill || .5) * .6);
    const L = [0, 1].filter(i => this.state(r, i) === 'ready' && this.good(r, r.kit[i])); if (!L.length) return; if (this.use(r, L[this.rnd() * L.length | 0])) r.plan = null;
  }
  good(r, k) {
    const S = r.sim, id = k.id, q = P[id][k.lv - 1], to = this.goals(r, k), others = this.racers.filter(x => x !== r && !x.done && x.sim.oob <= 0 && x.sim.hitCd <= 0), gap = x => x.sim.s - S.s; if (this.spare && to.some(x => x.human && x.rest > 0)) return false;
    if (id === 'ball' || id === 'loo') return to.some(x => x.sim.hitCd <= 0 && (x.sim.mode === 'ground' || this.rnd() < .3));
    if (id === 'plunger') return to[0] && gap(to[0]) > 14 && S.mode === 'ground'; if (id === 'salami') return others.some(x => x.sim.pos.distanceTo(S.pos) < q.R - 1.2);
    const back = others.some(x => gap(x) < -5 && gap(x) > -60); if (id === 'lax') return back && S.mode === 'ground'; return S.mode === 'ground' && Math.abs(S.input.steer) < .35;
  }

  step(dt) {
    this.time += dt; this.meCd -= dt;
    for (const r of this.racers) {
      const S = r.sim; r.cd -= dt; r.rest -= dt; for (const k of ['loo', 'smear', 'choke', 'dirty']) if (S[k] > 0) { S[k] = Math.max(0, S[k] - dt); if (k === 'loo' && !S.loo) this.tip(r); } if (S.mode === 'crash' && S.dirty > 1.2) S.dirty = 1.2;
      if (S.oob > 0) r.off = true; else if (r.off) { r.off = false; this.clean(S); r.lax = r.gas = r.swing = r.swings = 0; } if (S.choke > 0 && S.mode === 'ground') S.vel.multiplyScalar(1 - .12 * dt);
      if (r.lax > 0) { r.lax -= dt; if ((r.drop -= dt) <= 0) { r.drop = .16; if (S.mode === 'ground') { const w = P.lax[r.laxLv - 1].wide; for (const o of w ? [-w, w] : [0]) this.leave(r, 'brown', 1.6, o, r.trail); S.emit('squirt'); } } }
      if (r.gas > 0) { r.gas -= dt; if ((r.drop -= dt) <= 0) { r.drop = .2; this.leave(r, 'cloud', 2, 0, r.stink, P.stew[r.gasLv - 1].R); } }
      if (r.swing > 0) { r.swing -= dt; if (r.swing < .3 && !r.swung) { r.swung = true; let n = 0; for (const x of this.racers) if (x !== r && x.sim.pos.distanceTo(S.pos) < r.reach && (x.net || this.strike(x, r, 'salami'))) n++; S.emit('slap', { n }); } if (r.swing <= 0 && r.swings > 0) { r.swings--; S.shoveT = r.swing = .5; r.swung = false; } }
    }
    this.fly(dt); this.pull(dt); this.drop(dt); this.floor(dt); if (this.me) this.watch(this.me);
  }
  /** The Portaloo falls over, and what was in it ends up on the snow. */
  tip(r) { const by = r.boxed || r, m = super.lay(r, 'spill', 1); if (m) { m.met = new Set([r]); m.r = by; } r.sim.emit('tip'); }
  /** Something left on the snow, `off` metres to the side. met: who it can't get (again). */
  leave(r, kind, back, off, met, R = 0) { const S = r.sim, p = S.p; S.p += off; const m = super.lay(r, kind, back); S.p = p; if (m) { m.met = met; m.R = R; } }
  pull(dt) {
    for (const h of this.lines) {
      const A = h.r.sim, B = h.to.sim, q = h.q; h.t += dt; if (h.t < h.T) continue;
      if (!h.on) {
        const far = !!h.to.net; if (far && !h.told && h.t < h.T + 1) continue; // it hangs there until their machine says whether it stuck
        h.on = true; h.T = Math.max(h.T, far ? h.t - dt : 0); if (far ? h.told !== 'hit' : B.mode === 'air' && B.airT < 1.2) { if (!far) this.onStrike?.(h.to, h.r, 'missed'); B.emit('dodged'); h.dead = true; continue; } if (!far) { if (this.stick(h.to, h.r)) h.drag = true; else this.onStrike?.(h.to, h.r, 'held'); } A.push = { t: q.t, a: q.a, cap: q.cap };
      }
      if (h.drag && B.mode === 'ground') B.vel.multiplyScalar(1 - q.drag * dt); if (h.t > h.T + q.t || A.s > B.s - 2 || A.mode === 'crash' || h.to.done || B.oob > 0) { h.dead = true; A.push.t = Math.min(A.push.t, .5); A.emit('unstick', { to: h.drag ? h.to : null }); }
    }
    this.lines = this.lines.filter(h => !h.dead);
  }
  /** The plunger holds on to somebody: no slip, just a drag. */
  stick(x, by, told = false) { const S = x.sim; if (!told && S.hitCd > 0) return false; if (!told) this.onStrike?.(x, by, 'plunger'); S.hitCd = 1; x.tally.taken++; by.tally.hits++; if (!by.net) by.sim.addTrick(KIT.plunger.trick, 300); this.onHit?.(x, by); this.log(by, 'plunger', x); S.emit('hurt', { by: by.def.name, me: by === this.me, how: 'plunger', kind: 'plunger' }); return true; }
  floor(dt) {
    for (const m of this.patches) {
      m.t += dt; const L = PATCH[m.kind]; if (m.t > L.life) { m.dead = true; continue; } if (m.t < .25) continue;
      for (const r of this.racers) { const S = r.sim; if (Math.abs(S.s - m.s) > 6 || r === m.r || m.met.has(r) || S.mode === 'crash' || m.kind !== 'cloud' && S.mode !== 'ground') continue; const dx = S.pos.x - m.x, dz = S.pos.z - m.z, R = (m.R || L.R) * (m.kind === 'cloud' ? Math.min(1, .4 + m.t) : 1); if (dx * dx + dz * dz > R * R || S.pos.y - m.y > 3) continue; m.met.add(r); this.strike(r, m.r, m.kind); }
    }
    this.patches = this.patches.filter(m => !m.dead);
  }
  /** The next thing about to hit the player, who sent it, and how to get out of it. */
  watch(R) {
    let t = null; const S = R.sim, add = (key, by, id, left, of) => { if (!t || left < t.left) t = { key, kind: `${by.def.name}'s ${KIT[id].name}`, left, of, how: KIT[id].out }; };
    if (!R.done && S.oob <= 0 && S.mode !== 'crash') {
      for (const b of this.shots) if (b.to === R) add('s' + b.id, b.r, 'ball', b.T - b.t, b.T); for (const h of this.lines) if (h.to === R && !h.on) add('h' + h.id, h.r, 'plunger', h.T - h.t, h.T); for (const o of this.loos) if (o.to === R) add('l' + o.id, o.r, 'loo', o.T - o.t, o.T);
      if (S.mode === 'ground' && S.speed > 6 && S.hitCd <= 0) for (const m of this.patches) if (m.r !== R && !m.met.has(R)) { const left = (m.s - S.s) / S.speed; if (left < 0 || left > 1.3) continue; const x = S.pos.x + S.vel.x * left - m.x, z = S.pos.z + S.vel.z * left - m.z; if (x * x + z * z < ((m.R || PATCH[m.kind].R) + 1.4) ** 2) add(m.kind + m.r.seat, m.r, { brown: 'lax', cloud: 'stew', spill: 'loo' }[m.kind], left, 1.3); }
    }
    if (t && t.key !== this.last) S.emit('threat', { kind: t.kind }); this.last = t?.key || null; this.threat = t;
  }
  /** Riders the player's abilities would hit if the button were pressed now, for the marker above their heads. */
  marks() { const r = this.me; return r.done ? [] : [...new Set([0, 1].flatMap(i => r.kit[i] && this.state(r, i) === 'ready' ? this.goals(r, r.kit[i]) : []))]; }
  /** What the button of a slot would do right now, for the screen. */
  info(r, slot) {
    const k = r.kit[slot]; if (!k) return { st: 'empty' }; const st = this.state(r, slot), S = r.sim, to = st === 'ready' || st === 'poor' || st === 'wait' ? this.goals(r, k) : [], near = KIT[k.id].near ? this.racers.filter(x => x !== r && !x.done && x.sim.pos.distanceTo(S.pos) < P[k.id][k.lv - 1].R).length : -1;
    return { st, k, to, near };
  }
}
