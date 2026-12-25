// The Keg Run: three short races, six riders, five abilities. Rules only: no drawing, no sound, no buttons.
// Match keeps the points and the picking between the races, Brown runs the abilities during a race.
import * as M from './mountain.js';
import { Items, PATCH } from './items.js';
import { TUNE } from './sim.js';
import { RUNS, HALOGEN } from './tracks.js';
import { hangKegs } from './kegs.js';
import { clamp, lerp, rng } from './util.js';

/** Flip tricks on the button that drifts in the other modes. A trial: false takes them out everywhere. */
export const FLIPS = true;
export const COST = 1 / 3;                 // the Fuse has three parts. An ability takes one of them, or as many as its `parts` say
export const POINTS = [10, 7, 5, 3, 2, 1]; // for each place. The last race counts double
export const EACH = 2;                     // how many of each ability lie on the table between the races
export const WAIT = 1;                     // seconds between two abilities
export const COOL = 12;                    // seconds until the same ability can be used again

/** What there is. d: what it does. up: what the upgrade adds. out: how to get away. hit: what the rider who was hit reads. trick: what it pays. need: when it can be used. */
export const KIT = {
  ball: { name: 'Snowball', up: 'Triple Snowball', d: 'Buries the rider ahead in snow. They are blinded and slow for three seconds.', d2: 'Three at once, for the next three riders ahead. Hits push you for longer.', out: 'Jump, or swerve just before it lands', hit: 'Snowball in the face', trick: 'Bullseye', aim: 1, color: '#8fe6ff' },
  banana: { name: 'Banana', up: 'Whole Bunch', d: 'Drops four peels behind you. Whoever hits one spins around and nearly stops.', d2: 'Drops seven peels, right across the track. You eat the bananas first: a push of speed, hit or not.', out: 'Steer around the peels, or jump over them', hit: 'You slipped on a banana', trick: 'Slippery', color: '#ffe14a' },
  plunger: { name: 'Plunger', up: 'Royal Plunger', d: 'Sticks to the rider ahead, drags them back and slings you far past them.', d2: 'Costs one part of the Fuse instead of two, and reaches further.', out: 'Jump just before it lands', hit: 'Plunger on your back', trick: 'Suction', aim: 1, parts: 2, color: '#ff5a3c' },
  loo: { name: 'Portaloo', up: 'Festival Season', d: 'Locks the rider ahead in a toilet cabin. They slide on slowly, seeing almost nothing.', d2: 'Two at once, for the next two riders ahead. Hits push you for longer.', out: 'Swerve when the shadow gets small', hit: 'You are in a Portaloo', trick: 'Occupied', aim: 1, color: '#4fb4ff' },
  salami: { name: 'Frozen Salami', up: 'Family Size', d: 'Slaps every rider right beside you out of the race for a moment. Each hit pushes you forward.', d2: 'Reaches further, slaps twice, and hits push you for longer.', out: 'Keep your distance', hit: 'Salami to the face', trick: 'Slapped', near: 1, color: '#ff8f9c' },
};
export const KINDS = Object.keys(KIT);
export const parts = (id, lv = 1) => (lv > 1 ? 1 : KIT[id].parts) || 1; // an upgraded one never costs more than one part
export const price = (id, lv) => parts(id, lv) * COST;
/** The numbers behind it, for the plain and the upgraded version. Tuned with arena.mjs. */
export const P = {
  ball: [{ n: 1, keep: .45, wob: 1, slow: 3.4, top: 16, push: 2.7 }, { n: 3, keep: .45, wob: 1, slow: 3.4, top: 16, push: 3.8 }],
  banana: [{ n: 4, gap: .26, wide: 2.2, keep: .35, spin: 1.4, slow: 2, top: 11, push: 2.4 }, { n: 7, gap: .14, wide: 3.4, keep: .35, spin: 1.4, slow: 2, top: 11, push: 2.4, eat: 1.8 }],
  plunger: [{ reach: 110, t: 3.2, a: 17, cap: 1.44, top: 17, sling: 1.4, slow: 1.6 }, { reach: 200, t: 3.4, a: 17, cap: 1.44, top: 17, sling: 1.4, slow: 1.6 }],
  loo: [{ n: 1, t: 3.2, keep: .75, slow: 3.2, top: 25, push: 1.4 }, { n: 2, t: 3.2, keep: .75, slow: 3.2, top: 25, push: 2.1 }],
  salami: [{ R: 7, n: 1, keep: .5, slow: 2, top: 14, push: 1.5 }, { R: 10.5, n: 2, keep: .5, slow: 2.4, top: 14, push: 3.2 }],
};
/** Whoever is behind fills the Fuse faster: `more` on top of the usual at `far` metres behind the leader, nothing up to `near`. */
export const CHASE = { near: 25, far: 250, more: 1 };
const REACH = 150, SAFE = 8, SEES = .25, FLUSH = .95, WEIGH = 2.2, LONG = 6; // metres abilities can aim, seconds of peace after a hit, how fast a weighed down rider loses speed, the longest push there is in seconds
PATCH.peel = { R: 1.7, life: 45 };

// ---- the start: the burning fuse ----
// Everybody stands on a powder keg. A spark runs along a winding fuse towards it, and when it gets there the keg blows: that is GO.
// Jump just before the bang and the blast throws you forward. Too early and you are back down before it comes, too late and you get all of it.
export const SHAPES = ['waves', 'loops', 'zigzag', 'spiral'], WET = 0, ROPE = 1, POWDER = 2, PACE = [.42, 1, 1.95];
/** The fuse of a race, from a number that everybody in it has. T: seconds it burns. legs: [share of its length, what it is there, seconds the spark dies down at the end of it]. w: seconds before the bang that are perfect. */
export function fuseOf(seed) {
  const rnd = rng(seed), n = 4 + (rnd() * 3 | 0), legs = []; let last = ROPE; for (let i = 0; i < n; i++) { const k = i === n - 1 ? last === ROPE && rnd() < .6 ? POWDER : ROPE : [WET, ROPE, POWDER].filter(x => x !== last)[rnd() * 2 | 0]; legs.push([i === n - 1 ? .16 + rnd() * .06 : .1 + rnd() * .14, k, 0]); last = k; }
  const sum = legs.reduce((a, l) => a + l[0], 0); for (const l of legs) l[0] = Math.round(l[0] / sum * 1000) / 1000; const o = 1 + (rnd() * (n - 2) | 0); legs[o][2] = Math.round((.2 + rnd() * .3) * 100) / 100; // it nearly goes out once
  return { shape: SHAPES[rnd() * SHAPES.length | 0], flip: rnd() < .5, z: rnd() * 1e6 | 0, T: Math.round((2.7 + rnd() * 1.6) * 100) / 100, w: Math.round((.1 + rnd() * .04) * 1000) / 1000, legs };
}
export const NEAR = .2; // seconds before the perfect part that are still good
/** Speed over the line in m/s, seconds of push after it, and how hard the blast throws you up. */
export const LAUNCH = { green: { v: 21, push: 1.1, up: 7 }, near: { v: 18, push: .4, up: 4 }, none: { v: 14, push: 0, up: 0 }, burst: { v: 7, push: 0, up: 2.5 } };
export class Spark {
  constructor(q) {
    q = this.q = typeof q === 'number' ? fuseOf(q) : q; this.left = 9; this.end = ''; this.held = true; this.at = 0; let t = 0, x = 0; this.K = [[0, 0]]; const slow = q.legs.reduce((a, [l, k]) => a + l / PACE[k], 0), rest = q.legs.reduce((a, l) => a + l[2], 0);
    for (const [l, k, stop] of q.legs) { t += l / PACE[k] / slow * (q.T - rest); x += l; this.K.push([t, Math.min(1, x)]); if (stop) { t += stop; this.K.push([t, Math.min(1, x + .004)]); } } this.K.at(-1)[1] = 1;
  }
  get lit() { return this.left <= this.q.T; }
  /** How far along the fuse the spark is, `left` seconds before the bang. */
  where(left) { const t = this.q.T - left, K = this.K; if (t <= 0) return 0; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const [a, x] = K[i - 1], [b, y] = K[i]; return x + (y - x) * (t - a) / Math.max(1e-6, b - a); } return 1; }
  /** left: seconds until the bang. hold: the jump button. Pressing it settles things, once. */
  step(left, hold) { const tap = hold && !this.held; this.held = hold; this.left = left; const x = this.where(left); this.fast = (x - this.at); this.at = x; if (tap && this.lit && !this.end) { this.end = left <= this.q.w ? 'green' : left <= this.q.w + NEAR ? 'near' : 'none'; this.off = left; } return this.end; }
  /** The bang. Whoever still stands there gets it. */
  bang() { return this.end ||= 'burst'; }
  /** What a computer rider makes of it. k: skill, 0 to 1. */
  static luck(k, rnd = Math.random) { const r = rnd(); return r < .12 + .55 * k ? 'green' : r < .5 + .4 * k ? 'near' : r < .9 + .08 * k ? 'none' : 'burst'; }
}

// ---- the match ----
const mix = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Seats are numbers from 0. Everything here is plain data, so it can travel between players as it is. */
export class Match {
  /** one: a single race through Halogen instead of three. Everybody has two abilities from the start, one dealt and one of their own choice. */
  constructor(n = 6, rnd = Math.random, one = false) {
    this.rnd = rnd; const K = [...KINDS].sort((a, b) => a < b ? -1 : 1), deal = mix([...K, K[rnd() * K.length | 0]], rnd); // five abilities, six riders: one is dealt twice
    this.d = { fuse: [0, 1, 2].map(() => 1 + rnd() * 999998 | 0), grid: [0, 1, 2].map(() => mix(Array.from({ length: n }, (_, i) => i), rnd)), race: 0, pts: Array(n).fill(0), last: Array.from({ length: n }, (_, i) => i), kit: Array.from({ length: n }, (_, i) => [{ id: deal[i % deal.length], lv: 1 }, null]), places: [], gain: [], left: null, turn: 0, order: [], one: +!!one };
    if (one) for (const k of this.d.kit) k[1] = this.other(k[0].id); // until somebody picks
  }
  /** An ability at random, but not this one. */
  other(no) { const L = KINDS.filter(id => id !== no); return { id: L[this.rnd() * L.length | 0], lv: 1 }; }
  /** Somebody comes in between two races and gets a new place at the end of the list. was: what leave() gave back for somebody who was here before. */
  join(was) {
    const d = this.d, i = d.pts.length, kit = was ? was.kit.map(k => k && { ...k }) : [this.other(), null]; if ((d.one || d.places.length > 1) && !kit[1]) kit[1] = this.other(kit[0].id); // whoever comes before the last race gets two abilities, like everybody else, and then an upgrade
    d.pts.push(was?.pts || 0); d.gain.push(was?.got === d.race ? was.gain : 0); d.kit.push(kit); d.last.push(i); d.grid.forEach(L => L.push(i)); d.places.forEach((L, j) => { if (L[was?.at[j]] === -1) L[was.at[j]] = i; });
    if (d.left) if (was?.got === d.race && was.picked) { d.order.unshift(i); d.turn++; } else d.order.push(i); return i; // picks last, but nobody picks twice
  }
  /** Somebody is gone for good: their place closes up. The races they rode keep a gap (-1), so that nobody else's results change. Returns what they had. */
  leave(i) {
    const d = this.d, k = d.order.indexOf(i), was = { pts: d.pts[i], kit: d.kit[i], gain: d.gain[i] || 0, at: d.places.map(L => L.indexOf(i)), got: d.race, picked: +(k >= 0 && k < d.turn) }, out = L => { const x = L.indexOf(i); if (x >= 0) L.splice(x, 1); L.forEach((s, j) => { if (s > i) L[j]--; }); }; if (k >= 0 && k < d.turn) d.turn--;
    for (const L of [d.pts, d.gain, d.kit]) L.splice(i, 1); for (const L of [d.last, d.order, ...d.grid]) out(L); for (const L of d.places) L.forEach((s, j) => { L[j] = s === i ? -1 : s > i ? s - 1 : s; }); return was;
  }
  get runs() { return this.d.one ? [HALOGEN] : RUNS; }
  get over() { return this.d.places.length === this.runs.length; }
  get course() { return this.runs[this.d.race]; }
  /** What each place is worth in this race. */
  worth(place, race = this.d.race) { return POINTS[place - 1] * (race === 2 && !this.d.one ? 2 : 1); }
  /** Seats from first to last. order: how the race stands or ended, first to last. With `live` its points are counted in already. */
  table(order = this.d.last, live = false) { const p = this.d.pts.map((x, i) => x + (live ? this.worth(order.indexOf(i) + 1) : 0)); return p.map((x, i) => ({ seat: i, pts: x })).sort((a, b) => b.pts - a.pts || order.indexOf(a.seat) - order.indexOf(b.seat)); }
  /** A race is over. order: seats from first to last. */
  finish(order) {
    const d = this.d; d.last = [...order]; d.places.push([...order]); d.gain = d.pts.map((_, i) => this.worth(order.indexOf(i) + 1)); d.pts = d.pts.map((x, i) => x + d.gain[i]);
    if (this.over) return; d.race++; d.left = Object.fromEntries(KINDS.map(k => [k, EACH])); d.turn = 0; d.order = this.table().map(x => x.seat).reverse();
  }
  /** The second ability of a single race, before it starts. Everybody picks for themselves, and there is enough of everything. */
  second(seat, id) { const d = this.d, k = d.kit[seat]; if (!d.one || this.over || !k || !KINDS.includes(id) || k[0].id === id) return false; k[1] = { id, lv: 1 }; return true; }
  /** Whose turn it is to pick, or -1 when everybody has. */
  get picker() { const d = this.d; return d.left && d.turn < d.order.length ? d.order[d.turn] : -1; }
  /** What picking this would do: 'new', 'up', 'swap', or why not: 'gone', 'have', 'max'. After the first race everybody gets a second ability, after the second everything on the table is the upgraded version: take your own one, or swap one of yours for another. */
  can(seat, id) {
    const d = this.d, k = d.kit[seat], own = k.find(x => x?.id === id); if (!d.left?.[id]) return 'gone';
    if (!k[1]) return own ? 'have' : 'new'; return own ? own.lv > 1 ? 'max' : 'up' : 'swap';
  }
  /** slot: which of the two to give up for a new one. */
  pick(seat, id, slot = 1) {
    const d = this.d, how = this.can(seat, id); if (seat !== this.picker || !['new', 'up', 'swap'].includes(how)) return false;
    const k = d.kit[seat]; d.left[id]--; if (how === 'new') k[1] = { id, lv: 1 }; else if (how === 'up') k.find(x => x.id === id).lv = 2; else k[slot] = { id, lv: 2 }; d.turn++; d.did = { seat, id, how, slot }; return true;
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
    super(racers, me, rnd); hangKegs(M.course); this.spare = !!me; this.feed = []; this.most = 160;
    for (const r of racers) { const S = r.sim; S.plain = false; S.soft = S.free = S.steers = true; S.flicks = FLIPS; S.rule = 'press'; S.meter = 0; r.kit ||= [null, null]; r.cd = r.rest = 0; r.cool = [0, 0]; r.human = r === me; r.wait = 3 + rnd() * 2; r.swings = 0; r.peels = 0; r.plan = null; r.tally = { used: 0, hits: 0, taken: 0, by: {} }; }
  }
  /** How full the Fuse is. */
  bar(S) { return S.meter; }
  goals(r, k) {
    if (!KIT[k.id].aim) return []; const q = P[k.id][k.lv - 1], L = this.ahead(r, q.reach || REACH), up = L.filter(x => x.sim.mode !== 'crash'); return (up.length ? up : L).slice(0, q.n || 1);
  }
  /** What pressing the button would do: 'ready', or what is missing: 'empty', 'cool' (its own pause is not over), 'poor', 'wait' (for the other one), 'alone'. */
  state(r, slot) {
    const k = r.kit[slot]; if (!k) return 'empty'; if (r.cool[slot] > 0) return 'cool'; if (this.bar(r.sim) < price(k.id, k.lv) - .001) return 'poor'; if (r.cd > 0) return 'wait'; if (KIT[k.id].aim && !this.goals(r, k).length) return 'alone'; return 'ready';
  }
  /** told: another player's rider did it, and this is who they aimed at. */
  use(r, slot, told = null) {
    const S = r.sim, k = told ? told.k : r.kit[slot]; if (!k) return false; const id = k.id, q = P[id][k.lv - 1];
    if (!told) { if (S.oob > 0 || S.mode === 'crash' || r.done) return false; const st = this.state(r, slot); if (st !== 'ready') { S.emit('dry', { slot, st, id, lv: k?.lv, left: r.cool[slot] }); return false; } S.meter = Math.max(0, S.meter - price(id, k.lv)); r.cool[slot] = COOL; }
    const to = told ? told.to : this.goals(r, k); r.cd = WAIT; r.wait = .8 + this.rnd() * 1.6; r.tally.used++; r.tally.by[id] = (r.tally.by[id] || 0) + 1; S.emit('useItem', { id, lv: k.lv, slot }); if (!told) this.onUse?.(r, k, to);
    if (id === 'ball') to.forEach((x, i) => { this.shoot(r, x, 'ball'); const b = this.shots.at(-1); b.T += i * .22; b.lv = k.lv; });
    if (id === 'banana') { r.peels = q.n; r.peelQ = q; r.drop = .1; if (q.eat && !r.net && S.oob <= 0) this.thank(r, q.eat); }
    if (id === 'salami') { S.shoveT = .5; r.swing = .5; r.swung = false; r.swings = q.n - 1; r.reach = q.R; }
    if (id === 'plunger') for (const x of to) { this.lines.push({ id: ++this.id, r, to: x, t: 0, T: .55, on: false, q, k: k.lv }); this.near(x); }
    if (id === 'loo') to.forEach((x, i) => { this.loos.push({ id: ++this.id, r, to: x, t: -i * .25, T: 1.5, x: 0, y: 0, z: 0 }); this.near(x); });
    return true;
  }
  /** Computer riders leave a person alone for a while after somebody aimed at them. */
  near(x) { x.rest = 5; if (x === this.me) this.meCd = 5; }
  player(r) { const I = r.sim.input, now = (I.a1 ? 1 : 0) | (I.a2 ? 2 : 0), hit = now & ~(r.held || 0); r.held = now; if (hit & 1) this.use(r, 0); if (hit & 2) this.use(r, 1); }

  /** A hit gets through unless the rider was hit a moment ago. */
  strike(x, by, how, told = false) {
    const S = x.sim; if (x.net && !told) return false; if (!told && (S.immune > 0 || S.hitCd > 0 || S.oob > 0 || S.mode === 'crash' || x.done)) return false; if (!told && this.blasts(S, how)) return false;
    S.hitCd = SAFE; if (!told) this.onStrike?.(x, by, how); x.tally.taken++; const net = !!x.net, kind = how === 'peel' ? 'banana' : how, mine = by && by !== x;
    if (mine) { by.tally.hits++; if (!by.net && by.sim.mode !== 'crash' && by.sim.oob <= 0) by.sim.addTrick(KIT[kind].trick, 300); if (!by.net && by.sim.mode !== 'crash') this.thank(by, P[kind][(by.kit.find(k => k?.id === kind)?.lv || 1) - 1].push); this.onHit?.(x, by); } this.log(by, kind, x);
    S.push.t = 0; S.emit('hurt', { by: by?.def.name, me: by === this.me, how, kind }); // on another player's rider only what can be seen of it: what it does to them is up to their own machine
    const v = k => { if (net) return; if (S.mode === 'rail') S.railV *= k; else { S.vel.x *= k; S.vel.z *= k; } }, q = P[kind][0]; if (!net) S.dropCombo();
    this.weigh(S, q); if (how === 'ball') { S.wobble = q.wob; S.smear = q.slow; S.stain = 'snow'; S.snowed = q.slow; v(q.keep); }
    if (how === 'peel') { S.slick = S.whirl = S.whirlT = q.spin; v(q.keep); }
    if (how === 'loo') { S.loo = q.t; x.boxed = by; if (!S.player) S.blind = q.t * .7; v(q.keep); }
    if (how === 'salami') { if (!net) this.fling(S, 9); v(q.keep); }
    return true;
  }
  /** Nothing gets through to a rider who is boosting: a boost costs a whole Fuse and is never wasted. */
  blasts(S, how) { if (!(S.jet > 0)) return false; S.emit('blasted', { how }); return true; }
  /** The push for a hit. Two hits at once push for longer. */
  thank(r, t) { const q = r.sim.push, on = q.t > 0; r.sim.push = { t: Math.min(LONG, (on ? q.t : 0) + t), a: Math.max(14, on ? q.a : 0), cap: Math.max(1.26, on ? q.cap : 0) }; }
  /** Too much on the board to go fast: over `top` m/s the rider loses speed for `slow` seconds. */
  weigh(S, q, t = q.slow) { S.heavy = t; S.heavyTop = q.top; }
  /** Another player's machine tells what happened to their rider. */
  hear(x, by, how) { const h = this.lines.find(h => h.to === x && h.r === by && !h.told); if (how === 'missed' || how === 'held') { if (h) h.told = how === 'held' ? 'hit' : 'miss'; return; } if (how === 'plunger') { if (h) h.told = 'hit'; if (by) this.stick(x, by, true); return; } if (how === 'peel') { let b = null; for (const m of this.patches) if (m.r === by && Math.abs(m.s - x.sim.s) < 60 && (!b || Math.abs(m.s - x.sim.s) < Math.abs(b.s - x.sim.s))) b = m; if (b) this.eaten(b, x); } this.strike(x, by, how, true); }
  /** Who did what to whom, newest last, for the list on the screen. */
  log(by, id, to) { this.feed.push({ by, id, to, t: this.time }); if (this.feed.length > 4) this.feed.shift(); }

  /** Computer riders wait for a sensible moment, use an ability or save up for the boost, and don't gang up on the player. */
  think(r, dt) {
    if (r.net || !r.bot) return; this.dodge(r); const S = r.sim, taste = r.taste ?? .78; if (!r.plan) r.plan = this.rnd() < taste ? 'use' : 'boost'; this.dash(r, dt);
    if (r.done || (r.wait -= dt) > 0 || r.plan !== 'use' || S.mode === 'crash') return; r.wait = .25 + this.rnd() * (.9 - (r.bot.skill || .5) * .6);
    const L = [0, 1].filter(i => this.state(r, i) === 'ready' && this.good(r, r.kit[i])); if (L.length) { r.full = 0; if (this.use(r, L[this.rnd() * L.length | 0])) r.plan = null; return; } if (this.idle(r) && S.meter > .66) r.plan = 'boost'; // both take their pause, and there is Fuse to spare
    if (S.meter > .99 && (r.full = (r.full || 0) + r.wait) > 3) { r.full = 0; r.plan = 'boost'; } // nothing to throw at anybody, and a full Fuse takes no more
  }
  /** Nothing to use for another few seconds. */
  idle(r) { return [0, 1].every(i => !r.kit[i] || r.cool[i] > 3); }
  /** When a computer rider with a full Fuse boosts: to get going again after a hit, and otherwise on a clear stretch. The better the rider, the less they waste it. */
  dash(r, dt) {
    const S = r.sim, k = r.bot.skill ?? .5, slow = S.heavy > .8 && this.rnd() < dt * (.5 + 2 * k); if (r.done || S.meter < .999 || S.jet > 0 || S.blind > 0 || S.loo > 0 || !(slow || r.plan === 'boost')) return;
    if (S.mode !== 'rail' && (S.mode !== 'ground' || Math.abs(S.input.steer) > (k > .5 ? .35 : .8) || S.deep > .5)) return; if (!slow && (this.rnd() > dt * 3 || k > .4 && S.mode === 'ground' && M.kickers.some(q => q.s + q.len > S.s && q.s + q.len < S.s + S.speed * 1.2 && Math.abs(q.p - S.p) < q.w / 2))) return; if (S.fire()) r.plan = null;
  }
  /** What a computer rider does about something that is coming: jump over it or swerve. The better the rider, the more often they see it and the better they time it. */
  dodge(r) {
    const S = r.sim, I = S.input, k = r.bot.skill ?? .5; if (r.done || S.oob > 0 || S.mode === 'crash') { r.duck = null; return; }
    let t = null; const add = (key, id, left, of, m) => { if (left > 0 && S.hitCd < left && (!t || left < t.left)) t = { key, id, left, of, m }; };
    for (const b of this.shots) if (b.to === r) add('s' + b.id, 'ball', b.T - b.t); for (const h of this.lines) if (h.to === r && !h.on) add('h' + h.id, 'plunger', h.T - h.t); for (const o of this.loos) if (o.to === r) add('l' + o.id, 'loo', o.T - o.t);
    if (S.mode === 'ground' && S.speed > 6) for (const m of this.patches) if (m.r !== r && !m.met.has(r) && m.s > S.s && m.s < S.s + S.speed * 1.2) { const left = (m.s - S.s) / S.speed, x = S.pos.x + S.vel.x * left - m.x, z = S.pos.z + S.vel.z * left - m.z, R = PATCH[m.kind].R; if (x * x + z * z < (R + .9) ** 2) add('m' + m.id, 'banana', left, 0, m); }
    if (!t) { if (r.duck?.load) I.jump = false; r.duck = null; return; }
    if (r.duck?.key !== t.key) r.duck = { key: t.key, sees: this.rnd() < (SEES + k * .45) * (t.id === 'plunger' ? .5 : 1), // half a second is hardly enough for anybody
      off: (this.rnd() + this.rnd() - 1) * (1 - k) * .45, side: Math.abs(S.p) > M.widthAt(S.s) - 7 ? -Math.sign(S.p) : this.rnd() < .5 ? -1 : 1 };
    const D = r.duck, left = t.left + D.off; if (!D.sees || S.mode === 'air') return;
    if (t.id === 'ball') { if (left < 1 && left > .45) { I.jump = D.load = true; } else if (left <= .45 && D.load) I.jump = D.load = false; }
    if (t.id === 'plunger') { if (left < .4 && left > .14) { I.jump = D.load = true; } else if (left <= .14 && D.load) I.jump = D.load = false; }
    if (t.id === 'loo' && left < .5) { I.jump = false; I.steer = D.side; I.pitch = 0; }
    if (t.id === 'banana') { const p = S.p + (t.m.s - S.s) * Math.tan(clamp(S.yaw - M.headAt(S.s), -1, 1)); I.steer = clamp(Math.sign(p - t.m.p || D.side) * .9, -1, 1); }
  }
  good(r, k) {
    const S = r.sim, id = k.id, q = P[id][k.lv - 1], to = this.goals(r, k), others = this.racers.filter(x => x !== r && !x.done && x.sim.oob <= 0 && x.sim.hitCd <= 0), gap = x => x.sim.s - S.s, k9 = r.bot.skill ?? .5, open = (x, t) => x.sim.hitCd <= t && (x.sim.mode === 'ground' ? !M.kickers.some(f => f.s + f.len > x.sim.s && f.s + f.len < x.sim.s + x.sim.speed * t && Math.abs(f.p - x.sim.p) < f.w / 2 + 2) : x.sim.mode === 'rail' || x.sim.ttl < t - .3) || this.rnd() > .55 + k9 * .5; if (this.spare && to.some(x => x.human && x.rest > 0)) return false;
    if (id === 'ball' || id === 'loo') return to.some(x => x.sim.hitCd <= 0 && open(x, id === 'loo' ? 1.5 : clamp(gap(x) / 40, 1, 2.6))); // not at somebody who is about to be in the air
    if (id === 'plunger') return to[0] && gap(to[0]) > 14 + 5 * k9 && S.mode === 'ground' && (to[0].sim.hitCd <= 0 && to[0].sim.mode !== 'air' || this.rnd() > .6 + k9 * .4); if (id === 'salami') return others.some(x => x.sim.pos.distanceTo(S.pos) < q.R - 1.2);
    const back = others.some(x => gap(x) < -5 && gap(x) > -60 + 20 * k9 && (Math.abs(x.sim.p - S.p) < 7 || this.rnd() > .5 + k9 * .5)); return back && S.mode === 'ground';
  }

  step(dt) {
    this.time += dt; this.meCd -= dt; let top = 0; for (const r of this.racers) if (!r.out && r.sim.s > top) top = r.sim.s;
    for (const r of this.racers) { r.chase = r.done ? 0 : clamp((top - r.sim.s - CHASE.near) / (CHASE.far - CHASE.near)) * CHASE.more; r.sim.fillRate = 1 + r.chase; }
    for (const r of this.racers) { const S = r.sim; if (!(S.heavy > 0)) continue; S.heavy -= dt; if (r.net || S.mode === 'crash' || S.oob > 0) continue; if (S.mode === 'rail') S.railV = Math.min(S.railV, lerp(S.railV, S.heavyTop, WEIGH * dt)); else { const v = Math.hypot(S.vel.x, S.vel.z); if (v > S.heavyTop) { const k = 1 - WEIGH * dt * (1 - S.heavyTop / v); S.vel.x *= k; S.vel.z *= k; } } }
    for (const r of this.racers) {
      const S = r.sim; r.cd -= dt; r.rest -= dt; for (const i of [0, 1]) if (r.cool[i] > 0 && (r.cool[i] -= dt) <= 0 && r.kit[i]) S.emit('cooled', { slot: i, id: r.kit[i].id }); for (const k of ['loo', 'smear', 'whirl', 'soot', 'snowed']) if (S[k] > 0) { const was = S[k]; S[k] = Math.max(0, was - dt); if (k === 'loo') { if (was > FLUSH && S.loo <= FLUSH) S.emit('flush'); if (!S.loo) S.emit('freed'); } }
      if (S.oob > 0) r.off = true; else if (r.off) { r.off = false; this.clean(S); S.whirl = S.soot = S.snowed = S.heavy = r.peels = r.swing = r.swings = 0; }
      if (r.peels > 0 && (r.drop -= dt) <= 0) { const q = r.peelQ, i = q.n - r.peels--; r.drop = q.gap; if (this.leave(r, 'peel', 1.6, (i % 2 ? 1 : -1) * Math.ceil(i / 2) * q.wide)) S.emit('peel'); }
      if (r.swing > 0) { r.swing -= dt; if (r.swing < .3 && !r.swung) { r.swung = true; let n = 0; for (const x of this.racers) if (x !== r && x.sim.pos.distanceTo(S.pos) < r.reach && (x.net || this.strike(x, r, 'salami'))) n++; S.emit('slap', { n }); } if (r.swing <= 0 && r.swings > 0) { r.swings--; S.shoveT = r.swing = .5; r.swung = false; } }
    }
    this.fly(dt); this.pull(dt); this.drop(dt); this.floor(dt); if (this.me) this.watch(this.me);
  }
  /** Something left on the snow, `off` metres to the side. */
  leave(r, kind, back, off) { const S = r.sim, p = S.p; S.p += off; const m = super.lay(r, kind, back); S.p = p; return m; }
  /** Somebody slipped on it, so it is gone. */
  eaten(m, x) { m.dead = true; x.sim.emit('peelfly', { x: m.x, y: m.y, z: m.z }); }
  pull(dt) {
    for (const h of this.lines) {
      const A = h.r.sim, B = h.to.sim, q = h.q; h.t += dt; if (h.t < h.T) continue;
      if (!h.on) {
        const far = !!h.to.net; if (far && !h.told && h.t < h.T + 1) continue; // it hangs there until their machine says whether it stuck
        h.on = true; h.T = Math.max(h.T, far ? h.t - dt : 0); if (far ? h.told !== 'hit' : B.mode === 'air' && B.airT < 1.2) { if (!far) this.onStrike?.(h.to, h.r, 'missed'); B.emit('dodged'); h.dead = true; continue; } if (!far) { if (this.stick(h.to, h.r)) { h.drag = true; this.weigh(B, q, q.t); } else this.onStrike?.(h.to, h.r, 'held'); } A.push = { t: q.t, a: q.a, cap: q.cap };
      }
      const past = A.s > B.s - 2; if (!past && h.t <= h.T + q.t && A.mode !== 'crash' && !h.to.done && B.oob <= 0) continue;
      h.dead = true; if (h.drag) this.weigh(B, q, past ? q.slow : .4); A.push = past ? { t: q.sling, a: q.a, cap: q.cap } : { t: .5, a: q.a, cap: q.cap }; A.emit('unstick', { to: h.drag ? h.to : null, past }); // up to them: let go and fly past
    }
    this.lines = this.lines.filter(h => !h.dead);
  }
  /** The plunger holds on to somebody: no slip, just a drag. */
  stick(x, by, told = false) { const S = x.sim; if (!told && (S.hitCd > 0 || this.blasts(S, 'plunger'))) return false; if (!told) this.onStrike?.(x, by, 'plunger'); S.hitCd = 1; x.tally.taken++; by.tally.hits++; if (!by.net) by.sim.addTrick(KIT.plunger.trick, 300); this.onHit?.(x, by); this.log(by, 'plunger', x); S.emit('hurt', { by: by.def.name, me: by === this.me, how: 'plunger', kind: 'plunger' }); S.hitCd = SAFE; return true; }
  floor(dt) {
    for (const m of this.patches) {
      m.t += dt; const L = PATCH[m.kind]; if (m.t > L.life) { m.dead = true; continue; } if (m.t < .25) continue;
      for (const r of this.racers) { const S = r.sim; if (Math.abs(S.s - m.s) > 6 || r === m.r || m.met.has(r) || S.mode !== 'ground') continue; const dx = S.pos.x - m.x, dz = S.pos.z - m.z; if (dx * dx + dz * dz > L.R * L.R || S.pos.y - m.y > 3) continue; m.met.add(r); if (this.strike(r, m.r, m.kind)) { this.eaten(m, r); break; } }
    }
    this.patches = this.patches.filter(m => !m.dead);
  }
  /** The next thing about to hit the player, who sent it, and how to get out of it. */
  watch(R) {
    let t = null; const S = R.sim, add = (key, by, id, left, of) => { if (!t || left < t.left) t = { key, kind: `${by.def.name}'s ${KIT[id].name}`, left, of, how: KIT[id].out }; };
    if (!R.done && S.oob <= 0 && S.mode !== 'crash') {
      for (const b of this.shots) if (b.to === R) add('s' + b.id, b.r, 'ball', b.T - b.t, b.T); for (const h of this.lines) if (h.to === R && !h.on) add('h' + h.id, h.r, 'plunger', h.T - h.t, h.T); for (const o of this.loos) if (o.to === R) add('l' + o.id, o.r, 'loo', o.T - o.t, o.T);
      if (S.mode === 'ground' && S.speed > 6 && S.hitCd <= 0) for (const m of this.patches) if (m.r !== R && !m.met.has(R)) { const left = (m.s - S.s) / S.speed; if (left < 0 || left > 1.3) continue; const x = S.pos.x + S.vel.x * left - m.x, z = S.pos.z + S.vel.z * left - m.z; if (x * x + z * z < (PATCH[m.kind].R + 1) ** 2) add(m.kind + m.r.seat, m.r, 'banana', left, 1.3); }
    }
    if (t && S.jet > t.left) t = null; if (t && t.key !== this.last) S.emit('threat', { kind: t.kind }); this.last = t?.key || null; this.threat = t;
  }
  /** Riders the player's abilities would hit if the button were pressed now, for the marker above their heads. */
  marks() { const r = this.me; return r.done ? [] : [...new Set([0, 1].flatMap(i => r.kit[i] && this.state(r, i) === 'ready' ? this.goals(r, r.kit[i]) : []))]; }
  /** What the button of a slot would do right now, for the screen. */
  info(r, slot) {
    const k = r.kit[slot]; if (!k) return { st: 'empty' }; const st = this.state(r, slot), S = r.sim, to = st === 'ready' || st === 'poor' || st === 'wait' ? this.goals(r, k) : [], near = KIT[k.id].near ? this.racers.filter(x => x !== r && !x.done && x.sim.pos.distanceTo(S.pos) < P[k.id][k.lv - 1].R).length : -1;
    return { st, k, to, near, left: r.cool[slot] };
  }
}
