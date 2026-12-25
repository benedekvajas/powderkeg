// The Keg Run inside the game: who rides, what happens between the races, and what a hit looks and sounds like.
import * as THREE from 'three';
import * as M from './mountain.js';
import * as C from './career.js';
import * as In from './input.js';
import { Match, Brown, KIT, KINDS, P, parts, FLIPS, Spark, fuseOf, LAUNCH } from './brown.js';
import { RUNS, HALOGEN } from './tracks.js';
import { clamp } from './util.js';
import { goggles } from './brownView.js';
import { ICON } from './icons.js';

/** Everybody rides with the same numbers, so only riding and picking decide. */
export const EVEN = { speed: 6, edge: 5.5, air: 6, spin: 6.5, guts: 5.5 };
/** How good the computer riders are (levels.mjs measures it). w: pace, k: skill, t: how much less they throw. The five of them spread out around it. */
export const LEVELS = { easy: { name: 'Easy', w: .64, k: .14, t: .65 }, normal: { name: 'Normal', w: .845, k: .42 }, hard: { name: 'Hard', w: .93, k: .8 } };
const LIMIT = 30; // seconds the others get once the first rider is over the line
const KEG = 1.02, g0 = {}; // how high a rider stands on the start line
const v = new THREE.Vector3(), WATER = { r: .35, g: .75, b: 1.15 };
/** Race i of a match, or the single one through Halogen. */
export const raceOf = (i, one) => { const t = one ? HALOGEN : RUNS[i]; return { id: 'brown', brown: true, type: 'race', course: t.id, zone: t.zone.id, name: t.name, from: t.from, to: t.to, goals: [], race: i, one: !!one }; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };

export class BrownRun {
  constructor(g) { goggles(); this.g = g; this.m = null; this.mine = 0; this.seats = []; }
  get save() { return C.save.brown ||= { level: 'normal', played: 0, won: 0, best: 0 }; }
  /** What is kept of the single races through Halogen. */
  get city() { return this.save.city ||= { played: 0, won: 0, best: 0, time: 0 }; }
  /** Alone against five computer riders, each a little better or worse than the chosen level. `one`: a single race through Halogen, else a match of three. */
  begin() {
    this.g.net.leave(); const L = LEVELS[this.save.level] || LEVELS.normal, me = this.g.rider(), off = shuffle([-1, -.5, 0, .5, 1]);
    this.mine = 0; this.seats = [{ r: me.id }, ...shuffle(C.RIDERS.filter(d => d.id !== me.id)).map((d, i) => ({ r: d.id, b: 1, k: clamp(L.k + off[i] * .15, .05, .98), w: L.w + off[i] * .03, y: .35 + Math.random() * .55, t: (.4 + Math.random() * .5) * (L.t || 1), s: Math.random() * 1e6 | 0 }))];
    this.m = new Match(6, Math.random, this.one); this.g.ui.deal();
  }
  /** What a rider is called. */
  name(i) { const s = this.seats[i]; return s.n || this.def(i).name; }
  def(i) { return C.RIDERS.find(d => d.id === this.seats[i].r); }
  /** net: the race as the friends in it know it. */
  ride(net) { const g = this.g; g.start({ ...raceOf(this.m.d.race, this.m.d.one), ...(net ? { net } : {}) }).then(() => { if (net && g.net.race !== net && g.net.crew.s) g.net.crew.show(false); }); }

  pick(id, slot) { return this.m.pick(this.mine, id, slot); }
  keep() { if (this.m.picker === this.mine) this.m.skip(); }
  /** Everybody on the start line, with their own abilities. Returns the rules for this race. */
  cast(ev, pl) {
    const g = this.g, X = this.m.d.grid[ev.race].map((i, _, L) => (i - (L.length - 1) / 2) * 3);
    this.R = this.seats.map((s, i) => {
      const d = this.def(i), n = this.name(i); let r = pl; if (i !== this.mine) r = g.add({ ...d, name: n, full: s.n || d.full }, EVEN, ev.from, 0, s.b ? { skill: s.k, style: s.y, seed: s.s + ev.race, aggro: .12 } : null); else if (s.n) pl.def = { ...pl.def, name: n, full: n };
      r.seat = i; r.kit = this.m.d.kit[i].map(k => k && { ...k }); r.taste = s.t; r.pace = s.b ? s.w : 0; r.start = ''; r.hop = 0; r.sim.reset(ev.from, X[i]); r.keg = r.sim.pos.clone(); r.began = i === this.mine ? '' : Spark.luck(s.k ?? .5); r.leave = { green: .06, near: .2, none: .55 + Math.random() * .9, burst: -1 }[r.began] ?? -1; r.sim.pos.y += KEG; r.pp.copy(r.sim.pos); return r;
    });
    this.sq = new Spark(this.m.d.fuse[ev.race]); this.first = this.left = this.all = 0; this.held = null; this.rules = new Brown(g.racers, pl); for (const r of this.R) r.human = !this.seats[r.seat].b; ev.tutor?.ready(); return this.rules;
  }
  /** Seconds on the start line. There is no countdown: the fuse burns for as long as it burns. */
  lead() { const T = fuseOf(this.m.d.fuse[this.m.d.race]).T; return window.__manual ? T + .4 : T + (this.m.d.race ? 3.6 : 4.4); }
  /** On the start line, every frame. Everybody stands on a keg, and jumps off it when they think it is time. */
  burn(dt, hold) {
    this.g.ev.tutor?.tick(dt); if (this.g.paused) return;
    const g = this.g, Q = this.sq, A = g.audio, left = g.countT, was = Q.end, lit = Q.lit; Q.step(left, hold); if (g.itemView) g.itemView.lit = Q.lit ? 2 : 1; if (left < Q.q.T + 1.3) { g.ui.introDone(); g.ui.fuse(Q); }
    if (Q.lit && !lit) A.fx('match'); A.hiss = Q.lit ? clamp(.35 + Q.fast / Math.max(dt, .001) * Q.q.T * .4) * (Q.fast < 1e-3 ? .3 : 1) : 0;
    if (Q.end && !was) { A.fx({ green: 'perfect', near: 'clean', none: 'low' }[Q.end]); if (Q.end === 'green') { A.fx('cheer', .8); In.rumble(.3, .9, 160); } this.off(g.me, left, Q.end); if (g.ev.net) g.net.act?.('t', this.mine, Q.end); }
    for (const r of this.R) { if (r !== g.me && !r.net && !r.hop && left <= r.leave) this.off(r, left, r.began); this.stand(r, left); }
  }
  /** Off the keg: a jump that ends on the snow in front of it, unless the bang comes first. */
  off(r, left, how) { r.began = how; r.hop = left; r.sim.shoveT = 0; if (r !== this.g.me) return; this.g.audio.fx('pop'); }
  stand(r, left) {
    const S = r.sim, t = r.hop ? r.hop - left : 0, k = clamp(t / .55), at = r.keg; S.pos.set(at.x + S.f.x * 2.6 * k, 0, at.z + S.f.z * 2.6 * k); S.pos.y = M.ground(S.pos.x, S.pos.z, g0).h + KEG * (1 - k) + 4.6 * k * (1 - k); S.charge = !r.hop && left < 1.2 ? .6 : 0;
  }
  /** The keg blows and everybody leaves together, but not equally fast. */
  launch() {
    const g = this.g, Q = this.sq, A = g.audio; Q.bang(); A.hiss = 0; for (const r of this.R) {
      const S = r.sim, how = r.began = r === g.me ? Q.end : r.net ? r.start || 'none' : r.began, L = LAUNCH[how], up = Math.max(L.up, 0); S.vel.copy(S.f).multiplyScalar(L.v); S.strip = L.push; S.input.jump = false; if (up || S.pos.y > r.keg.y + .3) S.launch(up, 0); S.events.length = 0;
      this.blast(r, how === 'burst'); if (how === 'burst') { S.soot = 5; S.wobble = .8; if (r === g.me) S.smear = 2.4, S.stain = 'soot'; }
    }
    A.fx('kegblast'); g.shake = Q.end === 'burst' ? 1 : .55; g.flash = .3; In.rumble(1, .8, Q.end === 'burst' ? 700 : 320); if (Q.end === 'green') { A.fx('strip'); g.kick = 1; } if (Q.end === 'burst') { setTimeout(() => A.fx('cough', .9), 420); setTimeout(() => A.fx('haha', .8), 900); }
    if (g.itemView) g.itemView.lit = 0; g.ui.fuse(Q, true); g.ev.tutor?.launched(Q.end); setTimeout(() => { if (this.sq === Q) g.ui.fuse(null); }, 1300);
  }
  /** Fire, smoke and staves. */
  blast(r, full) {
    const g = this.g, p = v.set(r.keg.x, r.keg.y + .5, r.keg.z), S = r.sim; g.fx.burst(p, 34, 13, { r: 6, g: 2.6, b: .5 }, .45, .6); g.fx.burst(p, 16, 6, { r: 9, g: 6, b: 2.4 }, .8, .3); g.fx.puff(p, full ? 40 : 22, 7, 1.1, S.vel, 5); this.smoke(p, full ? 26 : 12, 5); g.itemView?.bit('stave', p, S.vel, 7, 1, 1.6);
  }
  smoke(p, n, k = 3) { for (let i = 0; i < n; i++) { const c = .1 + Math.random() * .14; this.g.fx.snow.add(p.x + (Math.random() - .5), p.y + Math.random(), p.z + (Math.random() - .5), (Math.random() - .5) * k, 1.5 + Math.random() * k, (Math.random() - .5) * k, .9 + Math.random() * .8, 1.6, c, c, c * 1.1, .6, -1, 1.2); } }
  /** Riders from first to last, right now. */
  order() { const at = r => r.done || (r.out ? 2e6 : 1e6) - r.sim.s; return [...this.R].sort((a, b) => at(a) - at(b)); }
  step(dt) {
    if (this.g.ev.tutor) return this.g.ev.tutor.tick(dt);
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
  settled() { const n = this.m.d.places.length; this.over = this.R && this.g.ev?.brown && this.g.ev.race === n - 1 ? this.g.me.tally : null; this.times = this.over ? this.R.map(r => [r.seat, r.done, Math.max(0, this.g.ev.to - r.sim.s)]) : []; if (this.m.over) this.tallyUp(); }
  tallyUp() { const one = this.m.d.one, S = one ? this.city : this.save, T = this.m.table(), p = 1 + T.findIndex(x => x.seat === this.mine); S.played++; if (p === 1) S.won++; S.best = S.best ? Math.min(S.best, p) : p; const t = one && this.over && this.g.me.done; this.record = false; if (t) { this.record = !S.time || t < S.time; if (this.record) S.time = +t.toFixed(3); } C.store(); }

  // ---- in the race, drawn and heard ----
  look(S, dt) {
    for (const r of this.R) { const q = r.sim; if (q.snowed > 0) q.snowT = (q.snowT || 0) + dt; else if (q.snowT) { q.snowT = 0; if (q.oob <= 0) this.thaw(r); } r.model.stain(q.soot > 0 ? '#3a3230' : ''); if (q.soot > 0 && Math.random() < dt * 22 * Math.min(1, q.soot)) this.smoke(v.copy(q.pos).setY(q.pos.y + 1.1), 1, 1.4); }
    const g = this.g, set = (id, k) => { const o = clamp(k).toFixed(2); if (this[id + 'O'] !== o) { this[id + 'O'] = o; document.querySelector('#' + id).style.opacity = o; } };
    if (S.smear > 0 && this.stain !== S.stain) document.querySelector('#smear').className = this.stain = S.stain || ''; const slide = S.smear > 0 && S.stain === 'snow' ? Math.max(0, 1 - S.smear / P.ball[0].slow) : 0; if (slide !== this.slid) { this.slid = slide; document.querySelector('#smear').style.transform = slide ? `translateY(${(slide * slide * 62).toFixed(1)}%)` : ''; } set('smear', S.smear > 0 ? S.smear / .7 : 0); set('inloo', S.loo > 0 ? S.loo / .2 : 0); const hud = document.querySelector('#hud'); if (hud.classList.contains('boxed') !== S.loo > 0) hud.classList.toggle('boxed', S.loo > 0); g.steam(S, dt); g.ui.brownHud(this, S);
  }
  /** The snowman falls apart. */
  thaw(r) { const g = this.g, p = v.copy(r.sim.pos).setY(r.sim.pos.y + 1), d = p.distanceTo(g.cam.position), near = d < 60; if (!near) return; g.itemView?.bit('lump', p, r.sim.vel, 9, 1, 1.3); g.fx.puff(p, r === g.me ? 34 : 20, 7, .7, r.sim.vel, 4); g.audio.fx('land', r === g.me ? .7 : .4 * clamp(1 - d / 60)); }
  tips(S) {
    if (this.g.ev.tutor) return;
    const g = this.g, U = g.ui, me = g.me, ground = S.mode === 'ground', air = S.mode === 'air' && S.airT > .1 && S.ttl > .8, near = L => L.some(k => k.s > S.s && k.s < S.s + 60 && Math.abs((k.p ?? k.p0) - S.p) < 14), k0 = me.kit[0], can = i => this.rules.state(me, i) === 'ready', K = C.save.seen;
    const T = [['br-use', can(0), `You can pay for your ${k0 && KIT[k0.id].name}: press {a1}`], ['br-two', me.kit[1] && can(1) && K['br-use'], `Your second ability is on {a2}: ${me.kit[1] && KIT[me.kit[1].id].name}`], ['br-fuse', ground && near(M.kickers), 'Tricks fill the Fuse: let go of {jump} at the lip, then spin with {lr} or grab with {grabs}'],
      ['steer', ground, '{lr} carves, {up} tucks for speed, {down} brakes'], ['grab', air, 'Hold {grabs} to grab, {lr} to spin. Let go before you land'], ['br-free', ground && S.heavy > .7 && S.meter > .999, 'Slowed down by a hit? {boost} gets you going again'], ['br-boost', ground && S.meter > .999, 'Fuse full: {boost} burns all of it in one boost'],
      ['rail', ground && K.grab && near(M.rails), 'Rail ahead: {jump} onto it, then balance with {lr}'], ['pickup', S.meter < .9 && ground && this.t0 > 20 && near(M.kickers), 'Five kegs over a ramp show a perfect jump: let go of {jump} right at the edge'], ['br-bend', air && !!S.arc?.bend && S.arc.w > .5 && K.pickup, 'The kegs zigzag: steer after them in the air with {lr}'], ['br-flip', FLIPS && air && S.ttl > 1.1 && K.grab && K.pickup, 'Tap {drift} in the air for a flip trick, {lr} or {ud} picks which one'], ['br-out', !!this.rules.threat, 'The red box says what is coming and how to get out of the way']];
    this.t0 = g.st.time; for (const [id, when, text] of T) if (when && U.tip(id, text)) return;
  }
  fx(r, e, me, near, pan) {
    const g = this.g, S = r.sim, A = g.audio, U = g.ui, fx = g.fx, K = C.save.seen, mine = r === g.me, up = h => v.copy(S.pos).setY(S.pos.y + h);
    const spray = (c, n, k = 11, y = 2, size = .35) => { for (let i = 0; i < n; i++) fx.snow.add(S.pos.x, S.pos.y + .8, S.pos.z, S.vel.x + (Math.random() - .5) * k, y + Math.random() * 6, S.vel.z + (Math.random() - .5) * k, size, .9, c.r, c.g, c.b, .9, 9, 1.2); };
    const later = (ms, f) => setTimeout(() => { if (g.state === 'play' && g.items === this.rules) f(); }, ms), sound = (k, vol = near) => A.fx(k, vol, pan), view = g.itemView, close = mine || e.me ? 1 : near;
    if (e.type === 'useItem') {
      sound({ ball: 'heave', banana: 'peel', salami: 'swingbig', plunger: 'throw', loo: 'whistle' }[e.id]);
      if (me) { g.shake = Math.max(g.shake, .25); In.rumble(.5, .4, 160); const k = e.slot ? 'br-two' : 'br-use'; if (!K[k]) { K[k] = 1; C.store(); U.untip(k); } U.slotDo(e.slot, 'hit'); }
    }
    if (e.type === 'jet') {
      A.fx('rocket', mine ? 1 : near * .6, pan); A.fx('kegblast', mine ? .75 : near * .35, pan); fx.burst(up(.4), mine ? 60 : 24, 17, { r: 1.7, g: .6, b: .1 }, .4, .6); fx.puff(up(.1), mine ? 60 : 20, 12, .9, S.vel, 5); fx.ringAt(S.pos);
      if (mine) { g.kick = 2.6; g.shake = Math.max(g.shake, .85); g.flash = Math.max(g.flash, .1); In.rumble(1, .9, 600); U.slotDo(2, 'hit'); if (!K['br-boost']) { K['br-boost'] = 1; C.store(); U.untip('br-boost'); } if (e.freed && !K['br-free']) { K['br-free'] = 1; C.store(); U.untip('br-free'); } }
    }
    if (e.type === 'peel') { sound('plop', near * .6); if (me) In.rumble(.2, .1, 50); } if (e.type === 'peelfly') view?.bit('peel', v.set(e.x, e.y + .4, e.z), S.vel, 1, 1.2, 2);
    if (e.type === 'slap') { if (e.n) { sound('smack'); if (near) { fx.burst(up(1), 26, 11, { r: 4, g: 3, b: 1 }, .3, .4); spray({ r: .97, g: 1, b: 1.05 }, 14, 9, 3, .2); } } if (me && !e.n) U.call('Nobody in reach', 'The salami only hits riders right beside you'); }
    if (e.type === 'hurt') {
      A.fx({ ball: 'snowhit', banana: 'slip', loo: 'doorslam', plunger: 'suck', salami: 'smack' }[e.kind], close, pan); if (e.kind !== 'loo' && Math.random() < .75) later(90, () => A.fx('yelp', close * .8, pan));
      if (e.how === 'ball') { spray({ r: .97, g: 1, b: 1.05 }, mine ? 46 : 28, 10); spray({ r: .97, g: 1, b: 1.05 }, 12, 6, 3, .6); fx.puff(up(1), mine ? 30 : 18, 7, .7, S.vel, 4); }
      if (e.how === 'peel') fx.puff(up(.2), mine ? 34 : 20, 8, .7, S.vel, 3);
      if (e.how === 'loo') { fx.puff(up(.4), mine ? 60 : 34, 11, .9, S.vel, 5); later(420, () => { if (S.loo > 0) A.fx('muffle', mine ? 1 : close * .9, pan); }); }
      if (e.how === 'salami') { fx.puff(up(1), mine ? 40 : 24, 8, .7, S.vel, 5); r.sliceT = 5; view?.bit('slice', up(1.2), S.vel, 7); if (mine) { S.smear = 1.4; S.stain = 'slice'; } } if (e.how === 'plunger') { fx.puff(up(1), 20, 5, .5, S.vel, 4); later(260, () => A.fx('creak', close * .8, pan)); }
      if (mine) { g.shake = 1; In.rumble(.9, .7, 260); U.call(KIT[e.kind].hit, e.kind === 'loo' ? `Dropped by ${e.by}. Look through the moon, you can still steer` : `${e.by}'s ${KIT[e.kind].name}`, '#ffb09f'); }
      else if (e.me) { later(160, () => A.fx(Math.random() < .5 ? 'ooh' : 'haha', .85)); U.call(`You hit ${r.def.name}`, `${KIT[e.kind].name}. The hit gave you a push and some Fuse back`, 'var(--mint)'); In.rumble(.2, .5, 90); }
    }
    if (e.type === 'flush') sound('flush', mine ? 1 : near); if (e.type === 'freed') { sound('pop2'); spray(WATER, mine ? 60 : 36, 13, 4); view?.cabin(up(0), S.vel); view?.bit('roll', up(1), S.vel, 3, 1, 4); r.paperT = 6; if (mine) { g.shake = .5; In.rumble(.6, .5, 200); } }
    if (e.type === 'unstick') { sound('pop2'); if (e.to) e.to.stuckT = 4; } if (e.type === 'crumble') { fx.puff(v.set(e.x, e.y + 1, e.z), 40, 9, .9, S.vel, 7); fx.burst(v, 30, 10, { r: .5, g: 1.4, b: 3 }, .4, .7); sound('doorslam'); view?.bit('roll', v, S.vel, 2, 1, 4); }
    if (!me) return;
    if (e.type === 'blasted') { sound('snowhit', mine ? .8 : near * .6); spray({ r: .97, g: 1, b: 1.05 }, mine ? 40 : 16, 12, 3); if (mine) { g.shake = Math.max(g.shake, .4); U.call('Blasted through', 'Nothing can hit you while you boost', 'var(--mint)'); } }
    if (e.type === 'jostled') { g.shake = .4; U.call('Shoved', '', '#ffb09f'); } if (e.type === 'threat') { A.fx('warn'); K['br-out'] = 1; } if (e.type === 'dodged') { U.call('Dodged', '', 'var(--mint)'); A.fx('clean', .6); }
    if (e.type === 'cooled') { U.slotDo(e.slot, 'back'); if (this.rules.state(r, e.slot) !== 'poor') A.fx('pick', .7); }
    if (e.type === 'jetNo') { U.slotDo(2, 'no'); if (this.t0 > (this.jetNoT || 0) || this.t0 < (this.jetNoT || 0) - 3) { this.jetNoT = this.t0 + 1.5; A.fx('low', .7); if (e.why === 'poor') { U.deny(); U.call('Not enough Fuse', 'A boost takes a full one. Do tricks'); } } }
    if (e.type === 'dry') { A.fx('low'); U.slotDo(e.slot, 'no'); if (e.st === 'cool') U.small(`${e.lv > 1 ? KIT[e.id].up : KIT[e.id].name} is ready in ${Math.ceil(e.left)} s`); if (e.st === 'poor') { U.deny(); U.call('Not enough Fuse', `${KIT[e.id].name} takes ${parts(e.id, e.lv) > 1 ? 'two' : 'one'} of its three parts. Do a trick`); } if (e.st === 'alone') U.call('No one ahead of you', `${KIT[e.id].name} needs a rider in front`); if (e.st === 'empty') U.call('No second ability yet', 'You pick it after this race'); }
  }
}
