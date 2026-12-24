// The Brown Run inside the game: who rides, what happens between the races, and what a hit looks and sounds like.
import * as THREE from 'three';
import * as M from './mountain.js';
import * as C from './career.js';
import * as In from './input.js';
import { Match, Brown, KIT, KINDS, COST, FLIPS, Squeeze, LAUNCH } from './brown.js';
import { RUNS } from './tracks.js';
import { clamp } from './util.js';
import { goggles } from './brownView.js';
import { ICON } from './icons.js';

/** Everybody rides with the same numbers, so only riding and picking decide. */
export const EVEN = { speed: 6, edge: 5.5, air: 6, spin: 6.5, guts: 5.5 };
/** How good the computer riders are. w: pace, k: skill. The five of them spread out around it. */
export const LEVELS = { easy: { name: 'Easy', w: .8, k: .2 }, normal: { name: 'Normal', w: .89, k: .45 }, hard: { name: 'Hard', w: .97, k: .8 } };
const LIMIT = 25; // seconds the others get once the first rider is over the line
const v = new THREE.Vector3(), BROWN = { r: .34, g: .18, b: .06 }, GAS = { r: .4, g: .62, b: .1 }, SICK = { r: .75, g: .7, b: .16 };
export const raceOf = i => { const t = RUNS[i]; return { id: 'brown', brown: true, type: 'race', course: t.id, zone: t.zone.id, name: t.name, from: t.from, to: t.to, goals: [], race: i }; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };

export class BrownRun {
  constructor(g) { goggles(); this.g = g; this.m = null; this.mine = 0; this.seats = []; }
  get save() { return C.save.brown ||= { level: 'normal', played: 0, won: 0, best: 0 }; }
  /** A match alone: five computer riders, each a little better or worse than the chosen level. */
  begin() {
    this.g.net.leave(); const L = LEVELS[this.save.level] || LEVELS.normal, me = this.g.rider(), off = shuffle([-1, -.5, 0, .5, 1]);
    this.mine = 0; this.seats = [{ r: me.id }, ...shuffle(C.RIDERS.filter(d => d.id !== me.id)).map((d, i) => ({ r: d.id, b: 1, k: clamp(L.k + off[i] * .15, .05, .98), w: L.w + off[i] * .03, y: .35 + Math.random() * .55, t: .4 + Math.random() * .5, s: Math.random() * 1e6 | 0 }))];
    this.m = new Match(6); this.g.ui.deal();
  }
  /** What a rider is called. */
  name(i) { const s = this.seats[i]; return s.n || this.def(i).name; }
  def(i) { return C.RIDERS.find(d => d.id === this.seats[i].r); }
  /** net: the race as the friends in it know it. */
  ride(net) { const g = this.g; g.start({ ...raceOf(this.m.d.race), ...(net ? { net } : {}) }).then(() => { if (net && g.net.race !== net && g.net.crew.s) g.net.crew.show(false); }); }

  pick(id, slot) { return this.m.pick(this.mine, id, slot); }
  keep() { if (this.m.picker === this.mine) this.m.skip(); }
  /** Everybody on the start line, with their own abilities. Returns the rules for this race. */
  cast(ev, pl) {
    const g = this.g, X = this.m.d.grid[ev.race].map(i => -7.5 + i * 3);
    this.R = this.seats.map((s, i) => {
      const d = this.def(i), n = this.name(i); let r = pl; if (i !== this.mine) r = g.add({ ...d, name: n, full: s.n || d.full }, EVEN, ev.from, 0, s.b ? { skill: s.k, style: s.y, seed: s.s + ev.race, aggro: .12 } : null); else if (s.n) pl.def = { ...pl.def, name: n, full: n };
      r.seat = i; r.kit = this.m.d.kit[i].map(k => k && { ...k }); r.taste = s.t; r.pace = s.b ? s.w : 0; r.start = ''; r.sim.reset(ev.from, X[i]); r.pp.copy(r.sim.pos); return r;
    });
    this.sq = new Squeeze(this.m.d.gauge[ev.race]); this.sqN = 0; this.first = this.left = this.all = 0; this.held = null; this.rules = new Brown(g.racers, pl); for (const r of this.R) r.human = !this.seats[r.seat].b; return this.rules;
  }
  /** The countdown: hold the jump button and let go in the green. */
  squeeze(dt, hold) {
    const Q = this.sq, A = this.g.audio, was = Q.end; if (this.g.countT < 4.4) Q.step(dt, hold); this.g.ui.gauge(Q); const n = Math.floor(Q.x * 14); if (n > this.sqN) { A.fx('pick', .45, 0, n); In.rumble(.05 + Q.x * .3, Q.x * .4, 60); } this.sqN = n; if (Q.end && !was) this.squeezed(Q);
  }
  squeezed(Q) {
    const A = this.g.audio, me = this.g.me; if (Q.end === 'green') { A.fx('perfect'); A.fx('cheer', .8); In.rumble(.3, .9, 160); } if (Q.end === 'near') A.fx('clean', .8); if (Q.end === 'none') A.fx('toot', .7);
    if (Q.end === 'burst') { A.fx('fartbig', 1); setTimeout(() => A.fx('wet', 1), 260); setTimeout(() => A.fx('haha', .9), 700); In.rumble(1, .4, 700); this.g.shake = .7; this.leak(me, 60); }
  }
  /** A start that went wrong. */
  leak(r, n) { const S = r.sim; for (let i = 0; i < n; i++) { const c = i % 3 ? BROWN : GAS; this.g.fx.snow.add(S.pos.x - S.f.x * .3, S.pos.y + .7, S.pos.z - S.f.z * .3, -S.f.x * (2 + Math.random() * 5) + (Math.random() - .5) * 5, 1 + Math.random() * 3, -S.f.z * (2 + Math.random() * 5) + (Math.random() - .5) * 5, .2 + Math.random() * .3, 1, c.r, c.g, c.b, .95, 11, 1.4); } }
  /** GO: everybody leaves together, but not equally fast. */
  launch() {
    const g = this.g, Q = this.sq; if (!Q.end) { Q.settle(); if (Q.end !== 'none') this.squeezed(Q); } for (const r of this.R) {
      const S = r.sim, how = r === g.me ? Q.end : r.net ? r.start || 'none' : Squeeze.luck(this.seats[r.seat].k), L = LAUNCH[how]; r.began = how; S.vel.copy(S.f).multiplyScalar(L.v); S.strip = L.push; if (how === 'burst' && r !== g.me) { this.leak(r, 30); g.audio.fx('fartlong', .5); } if (how === 'green') g.fx.puff(S.pos, 30, 8, .8, S.vel, 5);
    }
    if (Q.end === 'green') { g.audio.fx('strip'); g.kick = 1; } g.ui.gauge(Q, true); setTimeout(() => { if (this.sq === Q) g.ui.gauge(null); }, 900);
  }
  /** Riders from first to last, right now. */
  order() { return [...this.R].sort((a, b) => (a.done || 1e6 - a.sim.s) - (b.done || 1e6 - b.sim.s)); }
  step(dt) {
    const g = this.g, N = g.ev.net && g.net, t = g.st.time + (g.finished ? g.st.after || 0 : 0); if (!this.first && this.R.some(r => r.done)) this.first = t; this.left = this.first ? Math.max(0, LIMIT - (t - this.first)) : 0;
    if (this.first && !this.left && !this.held) { this.held = this.order(); if (!g.finished) { g.ui.call('Time is up', 'You keep the place you are in'); g.finish(false); } }
    if (!N?.race) return; const P = this.R.filter(r => N.race.seats[r.seat].p && !N.gone[r.seat]); if (!this.all && P.length && P.every(r => r.done)) this.all = t; // nobody has to wait for computer riders
    if (this.all && t - this.all > 3.8 || this.first && t - this.first > LIMIT + 3) N.crew.home((this.held || this.order()).map(r => r.seat));
  }
  /** The drawing of an ability for the name over a rider, once the browser has it ready. */
  badge(id) {
    const B = this.badges ||= {}; let p = B[id]; if (!p) { p = B[id] = new Image(); p.src = 'data:image/svg+xml,' + encodeURIComponent(ICON[id].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" ').replaceAll('currentColor', KIT[id].color)); } return p.complete && p.naturalWidth ? p : null;
  }
  /** The race is settled: hand out the points. */
  raceOver() { this.m.finish((this.held || this.order()).map(r => r.seat)); this.settled(); this.g.ui.points(); }
  settled() { const n = this.m.d.places.length; this.over = this.R && this.g.ev?.brown && this.g.ev.race === n - 1 ? this.R.map(r => ({ tally: r.tally, t: r.done })) : null; if (this.m.over) this.tallyUp(); }
  tallyUp() { const S = this.save, T = this.m.table(), p = 1 + T.findIndex(x => x.seat === this.mine); S.played++; if (p === 1) S.won++; S.best = S.best ? Math.min(S.best, p) : p; C.store(); }

  // ---- in the race, drawn and heard ----
  look(S, dt) {
    const g = this.g, set = (id, k) => { const o = clamp(k).toFixed(2); if (this[id + 'O'] !== o) { this[id + 'O'] = o; document.querySelector('#' + id).style.opacity = o; } };
    if (S.smear > 0 && this.stain !== S.stain) document.querySelector('#smear').className = this.stain = S.stain || ''; set('smear', S.smear > 0 ? S.smear / .9 : 0); set('inloo', S.loo > 0 ? S.loo / .2 : 0); const hud = document.querySelector('#hud'); if (hud.classList.contains('boxed') !== S.loo > 0) hud.classList.toggle('boxed', S.loo > 0); g.steam(S, dt); g.ui.brownHud(this, S);
  }
  tips(S) {
    const g = this.g, U = g.ui, me = g.me, ground = S.mode === 'ground', air = S.mode === 'air' && S.airT > .1 && S.ttl > .8, near = L => L.some(k => k.s > S.s && k.s < S.s + 60 && Math.abs((k.p ?? k.p0) - S.p) < 14), k0 = me.kit[0], can = i => this.rules.state(me, i) === 'ready', K = C.save.seen;
    const T = [['br-use', can(0), `You can pay for your ${k0 && KIT[k0.id].name}: press {a1}`], ['br-two', me.kit[1] && can(1) && K['br-use'], `Your second ability is on {a2}: ${me.kit[1] && KIT[me.kit[1].id].name}`], ['br-fuse', ground && near(M.kickers), 'Tricks fill the Fuse. Hold {jump}, let go at the lip, then spin with {lr} or grab with {grabs}'],
      ['steer', ground, '{lr} carves, {up} tucks for speed, {down} brakes'], ['grab', air, 'Hold {grabs} to grab, {lr} to spin. Let go before you land'], ['br-boost', ground && S.meter > .5 && !S.od, 'The Fuse also pays for speed: hold {boost}'],
      ['rail', ground && K.grab && near(M.rails), 'Rail ahead. {jump} just before it and come down on top. Balance with {lr}'], ['pickup', S.meter < .9 && ground && this.t0 > 20 && near(M.kickers), 'The five powder kegs over a ramp show a perfect jump. Let go of {jump} right at the edge to reach them'], ['br-bend', air && !!S.arc?.bend && S.arc.w > .5 && K.pickup, 'The kegs zigzag: steer after them in the air with {lr}, first one way, then the other'], ['br-flip', FLIPS && air && S.ttl > 1.1 && K.grab && K.pickup, 'Tap {drift} in the air for a flip trick. {lr} or {ud} picks which one. Its name fills in when the board is back, then you can land or do the next one'], ['br-out', !!this.rules.threat, 'Read the red box: it says what is coming and how to get out of the way'], ['sig', S.od > 0, 'Fuse lit: boost is free. On a big jump, hold {boost} with {g1} for a signature trick']];
    this.t0 = g.st.time; for (const [id, when, text] of T) if (when && U.tip(id, text)) return;
  }
  fx(r, e, me, near, pan) {
    const g = this.g, S = r.sim, A = g.audio, U = g.ui, fx = g.fx, K = C.save.seen, mine = r === g.me, up = h => v.copy(S.pos).setY(S.pos.y + h);
    const spray = (c, n, k = 11, y = 2, size = .35) => { for (let i = 0; i < n; i++) fx.snow.add(S.pos.x, S.pos.y + .8, S.pos.z, S.vel.x + (Math.random() - .5) * k, y + Math.random() * 6, S.vel.z + (Math.random() - .5) * k, size, .9, c.r, c.g, c.b, .9, 9, 1.2); };
    const later = (ms, f) => setTimeout(() => { if (g.state === 'play' && g.items === this.rules) f(); }, ms), sound = (k, vol = near) => A.fx(k, vol, pan), view = g.itemView, close = mine || e.me ? 1 : near;
    if (e.type === 'useItem') {
      sound({ ball: 'hock', lax: 'gulp', stew: e.lv > 1 ? 'fartbig' : 'fartlong', salami: 'swingbig', plunger: 'throw', loo: 'whistle' }[e.id]); if (e.id === 'lax') later(330, () => sound('gurgle')); if (e.id === 'stew') later(e.lv > 1 ? 3300 : 2000, () => sound('burp', near * .8));
      if (me) { g.shake = Math.max(g.shake, .25); In.rumble(.5, .4, 160); const k = e.slot ? 'br-two' : 'br-use'; if (!K[k]) { K[k] = 1; C.store(); U.untip(k); } if (e.id === 'stew') { g.kick = 1; In.rumble(.9, .3, e.lv > 1 ? 2400 : 1500); } U.slotUsed(e.slot); }
    }
    if (e.type === 'squirt' && near && Math.random() < .5) { sound('wet', near * .85); if (me) In.rumble(.35, .1, 70); }
    if (e.type === 'slap') { if (e.n) { sound('smack'); if (near) { fx.burst(up(1), 26, 11, { r: 4, g: 3, b: 1 }, .3, .4); spray({ r: .9, g: .75, b: .4 }, 14, 9, 3, .16); } } if (me && !e.n) U.call('Nobody in reach', 'The salami only hits riders right beside you'); }
    if (e.type === 'hurt') {
      A.fx({ ball: 'splatwet', lax: 'squelch2', stew: 'cough', loo: 'slam', plunger: 'suck', salami: 'smack' }[e.kind], close, pan); if (e.kind !== 'stew' && e.kind !== 'loo' && Math.random() < .75) later(90, () => A.fx('yelp', close * .8, pan));
      if (e.how === 'ball') { spray({ r: .95, g: .98, b: .86 }, mine ? 40 : 24, 10); spray({ r: .62, g: .82, b: .2 }, 16, 8, 3, .2); }
      if (e.how === 'brown' || e.how === 'spill') { spray(BROWN, mine ? 46 : 26); spray({ r: 1, g: .82, b: .2 }, 8, 8, 3, .13); }
      if (e.how === 'cloud') { spray(GAS, 18, 6); later(500, () => { A.fx('puke', mine ? 1 : close * .8, pan); for (let j = 0; j < 9; j++) later(120 + j * 45, () => { for (let i = 0; i < 6; i++) { const c = Math.random() < .2 ? { r: .95, g: .45, b: .1 } : SICK; fx.snow.add(S.pos.x + S.f.x * .4, S.pos.y + 1.3, S.pos.z + S.f.z * .4, S.vel.x + S.f.x * 6 + (Math.random() - .5) * 2.5, 1 + Math.random() * 2, S.vel.z + S.f.z * 6 + (Math.random() - .5) * 2.5, .16 + Math.random() * .14, .9, c.r, c.g, c.b, .96, 13, .8); } }); }); }
      if (e.how === 'loo') { fx.puff(up(.4), mine ? 60 : 34, 11, .9, S.vel, 5); later(420, () => { if (S.loo > 0) A.fx('muffle', mine ? 1 : close * .9, pan); }); }
      if (e.how === 'salami') { fx.puff(up(1), mine ? 40 : 24, 8, .7, S.vel, 5); r.sliceT = 5; view?.bit('slice', up(1.2), S.vel, 7); if (mine) { S.smear = 1.4; S.stain = 'slice'; } } if (e.how === 'plunger') { fx.puff(up(1), 20, 5, .5, S.vel, 4); later(260, () => A.fx('creak', close * .8, pan)); }
      if (mine) { g.shake = e.how === 'cloud' ? .3 : 1; In.rumble(.9, .7, 260); U.call(e.how === 'spill' ? 'You rode through the spill' : KIT[e.kind].hit, e.how === 'spill' ? `${e.by} dropped the Portaloo that leaked here` : e.kind === 'loo' ? `Dropped by ${e.by}. Look through the moon, you can still steer` : `${e.by}'s ${KIT[e.kind].name}`, '#ffb09f'); }
      else if (e.me) { later(160, () => A.fx(Math.random() < .55 ? 'eww' : 'haha', .85)); U.call(`You hit ${r.def.name}`, `${KIT[e.kind].name}. The hit gave you some Fuse back`, 'var(--mint)'); In.rumble(.2, .5, 90); }
    }
    if (e.type === 'tip') { sound('spill', mine ? 1 : near); spray({ r: .16, g: .3, b: .5 }, mine ? 40 : 30, 12); spray(BROWN, 20, 9); view?.bit('roll', up(1), S.vel, 2, 1, 4); r.paperT = 6; }
    if (e.type === 'unstick') { sound('pop2'); if (e.to) e.to.stuckT = 4; } if (e.type === 'crumble') { fx.puff(v.set(e.x, e.y + 1, e.z), 40, 9, .9, S.vel, 7); fx.burst(v, 30, 10, { r: .5, g: 1.4, b: 3 }, .4, .7); sound('slam'); view?.bit('roll', v, S.vel, 2, 1, 4); }
    if (!me) return;
    if (e.type === 'jostled') { g.shake = .4; U.call('Shoved', '', '#ffb09f'); } if (e.type === 'threat') { A.fx('warn'); K['br-out'] = 1; } if (e.type === 'dodged') { U.call('Dodged', '', 'var(--mint)'); A.fx('clean', .6); }
    if (e.type === 'dry') { A.fx('low'); if (e.st === 'poor') { U.deny(); U.call('Not enough Fuse', 'An ability takes a third of it. Do a trick'); } if (e.st === 'alone') U.call('No one ahead of you', `${KIT[e.id].name} needs a rider in front`); if (e.st === 'empty') U.call('No second ability yet', 'You pick it after this race'); }
  }
}
