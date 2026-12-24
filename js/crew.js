// The Brown Run with friends: the match between the races. It is one small object with the points, the abilities and whose turn it is.
// The first player in it looks after it and everybody else copies it, so when that player leaves, the next one simply carries on.
import * as C from './career.js';
import { Match, KINDS, EACH } from './brown.js';
import { LEVELS } from './brownGame.js';
import { RUNS } from './tracks.js';
import { clamp, cleanName } from './util.js';

/** Seconds everybody gets on each screen before the match moves on by itself. */
export const TIME = { deal: 30, points: 25, pick: 20, line: 15, end: 60 };
const FRESH = 6000, num = (x, a, b, d = 0) => typeof x === 'number' && x >= a && x <= b ? x : d, int = (x, n, d = 0) => Number.isInteger(x) && x >= 0 && x < n ? x : d, list = (a, n, f) => Array.from({ length: n }, (_, i) => f(Array.isArray(a) ? a[i] : undefined, i));
/** Six different seats in some order, or the plain order when it is anything else. */
const order = a => Array.isArray(a) && a.length === 6 && new Set(a).size === 6 && a.every(x => Number.isInteger(x) && x >= 0 && x < 6) ? [...a] : [0, 1, 2, 3, 4, 5];
const rider = id => (C.RIDERS.find(r => r.id === id) || C.RIDERS[0]).id, ability = k => k && KINDS.includes(k.id) ? { id: k.id, lv: k.lv === 2 ? 2 : 1 } : null;

export class Crew {
  constructor(net) { this.net = net; this.s = null; this.mine = -1; this.said = null; this.until = 0; this.level = 'normal'; this.lastId = ''; }
  get B() { return this.net.g.brown; }
  get ui() { return this.net.g.ui; }
  /** Which screen the match is on. An answer only counts for the screen it was given on. */
  static at(s) { return `${s.id}${s.at}${s.d.race}${s.at === 'draft' ? s.d.turn + (s.seats[s.d.order[s.d.turn]]?.p ? 'h' : '') : ''}`; }
  /** Anything that has to reach the others at once. */
  get key() { return this.s ? this.s.v + JSON.stringify(this.said) : ''; }

  /** Read what another player sent. Nothing in it is trusted further than its shape. */
  static read(o) {
    if (!o || typeof o !== 'object' || typeof o.id !== 'string' || o.id.length > 12 || !/^(deal|race|points|draft|end)$/.test(o.at) || !Array.isArray(o.seats) || o.seats.length !== 6 || !o.d || typeof o.d !== 'object') return null; const d = o.d;
    return {
      id: o.id, v: num(o.v, 0, 1e6), at: o.at,
      seats: o.seats.map(s => ({ r: rider(s?.r), ...(s?.b ? { b: 1, was: cleanName(s.was) } : { p: String(s?.p || '').slice(0, 64), n: cleanName(s?.n) || 'Rider' }), k: num(s?.k, 0, 1, .45), w: num(s?.w, .5, 1.2, .89), y: num(s?.y, 0, 1, .5), t: num(s?.t, 0, 1, .6), s: num(s?.s, 0, 1e6) | 0 })),
      d: {
        gauge: list(d.gauge, 3, q => ({ z: num(q?.z, .2, .8, .5), w: num(q?.w, .03, .2, .08), T: num(q?.T, .5, 3, 1.2), a: num(q?.a, .5, 3, 1.3) })), grid: list(d.grid, 3, order), race: int(d.race, 3), pts: list(d.pts, 6, x => int(x, 100)), last: order(d.last),
        kit: list(d.kit, 6, k => [ability(k?.[0]) || { id: KINDS[0], lv: 1 }, ability(k?.[1])]), places: (Array.isArray(d.places) ? d.places : []).slice(0, 3).map(order), gain: list(d.gain, 6, x => int(x, 21)), left: d.left && typeof d.left === 'object' ? Object.fromEntries(KINDS.map(k => [k, int(d.left[k], EACH + 1)])) : null, turn: int(d.turn, 7), order: Array.isArray(d.order) && d.order.length ? order(d.order) : [],
      },
    };
  }

  // ---- who ----
  /** Still in this match, whatever their window is doing. */
  here(m) { return !!m && !!this.s && (m.me || m.d.b?.id === this.s.id && performance.now() - m.h.at < (this.net.g.hold ? 20000 : FRESH)); }
  people(by) { return this.s.seats.map((s, i) => s.p && this.here(by[s.p]) ? i : -1).filter(i => i >= 0); }
  answered(m, k) { const b = m?.me ? this.said : m?.d.b; return b && b.k === k ? b : null; }
  /** Names of everybody who still has to press the button. */
  waiting() { const by = Object.fromEntries(this.net.members().map(m => [m.id, m])), k = Crew.at(this.s); return this.people(by).filter(i => !this.answered(by[this.s.seats[i].p], k)); }

  // ---- what this player does ----
  /** Nobody looks like somebody else: whoever came later gets a free rider when theirs is taken. Returns rider ids for these people. */
  static dress(L) { const used = new Set(); return L.map(m => { const d = used.has(m.rider.id) ? C.RIDERS.find(r => !used.has(r.id) && !L.some(x => x.rider.id === r.id)) || C.RIDERS.find(r => !used.has(r.id)) || m.rider : m.rider; used.add(d.id); return d.id; }); }
  /** The first in the lobby starts a match with everybody who is there. */
  begin(again = false) {
    const N = this.net, L = N.members().filter(m => m.me || !m.d.b || again && this.answered(m, Crew.at(this.s))).slice(0, 6); if (!L.length || !again && !L[0].me) return; const looks = Crew.dress(L), taken = new Set(looks), free = C.RIDERS.filter(r => !taken.has(r.id)).sort(() => Math.random() - .5);
    for (const r of C.RIDERS) if (free.length < 6 - L.length) free.push(r); const seats = L.map((m, i) => ({ p: m.id, n: m.name, r: looks[i] })), n = 6 - seats.length, lv = LEVELS[this.level] || LEVELS.normal;
    for (let i = 0; i < n; i++) seats.push(this.robot(free[i].id, lv, n > 1 ? (i / (n - 1) * 2 - 1) : 0));
    const M2 = new Match(6); this.enter({ id: Math.random().toString(36).slice(2, 9), v: 1, at: 'deal', seats, d: M2.d });
  }
  robot(r, lv = LEVELS[this.level] || LEVELS.normal, o = 0) { const f = (x, n = 3) => +x.toFixed(n); return { r, b: 1, k: f(clamp(lv.k + o * .15, .05, .98)), w: f(lv.w + o * .03), y: f(.35 + Math.random() * .55, 2), t: f(.4 + Math.random() * .5, 2), s: Math.random() * 1e6 | 0 }; }
  enter(s) { this.s = s; this.lastId = s.id; this.said = null; this.from = -1; this.took(); }
  /** Something about the match is new: show it. */
  took() {
    const s = this.s, B = this.B, k = Crew.at(s), fresh = k !== this.k; this.mine = s.seats.findIndex(x => x.p === this.net.myId); if (this.mine < 0) return this.kicked(); B.mine = this.mine; B.seats = s.seats; if (!B.m || B.mId !== s.id) { B.m = new Match(6); B.mId = s.id; B.over = null; } B.m.d = s.d;
    if (fresh) { this.k = k; this.said = null; this.until = performance.now() + 1000 * this.time(); } this.net.key = ''; if (fresh || s.at !== 'race') this.show(fresh);
  }
  time() { const s = this.s; return s.at === 'draft' ? s.d.turn < s.d.order.length ? s.seats[s.d.order[s.d.turn]].b ? .9 : TIME.pick : TIME.line : TIME[s.at] || 0; }
  show(fresh) {
    const s = this.s, U = this.ui, g = this.net.g, B = this.B; if (s.at !== 'race' && this.net.race) { this.net.endRace(); g.hold = false; }
    if (s.at === 'race') { this.net.join({ id: `${s.id}-${s.d.race}`, brown: 1, seats: s.seats }); B.ride(this.net.race); return; }
    if (s.at === 'deal') U.deal(); if (s.at === 'points' || s.at === 'end') { if (fresh) B.settled(); U.points(); } if (s.at === 'draft') U.draft();
  }
  /** Ready to go on, or what this player picked. */
  say(x = {}) { if (!this.s) return; this.said = { id: this.s.id, k: Crew.at(this.s), ...x }; this.net.key = ''; }
  get ready() { return !!this.s && this.said?.k === Crew.at(this.s); }
  /** Out of the match, by choice or because the others went on without this player. */
  drop() { this.s = null; this.said = null; this.k = ''; this.mine = -1; if (this.B) this.B.mId = ''; }
  kicked() { this.net.endRace(); this.drop(); this.net.g.attract(); this.ui.lobby('brown'); this.ui.crewSay('The others went on without you. Stay here and you get a place after their next race.'); }

  // ---- keeping it going, called every frame while this player is in the friends' lobby or in a match ----
  update(L, by, me) {
    let s = this.s; this.busy = ''; const now = performance.now();
    for (const m of L) {
      const o = m.d.B; if (m.me || !o || typeof o !== 'object') continue;
      if (!s) { this.busy = o.at; if (o.d && o.at !== 'race' && o.at !== 'end' && Array.isArray(o.seats) && o.seats.some(x => x?.p === me) && this.ui.screen === 'lobby') { const r = Crew.read(o); if (r) { this.enter(r); if (r.d.places.length) this.ui.crewSay(`You take over a computer rider: ${this.B.def(this.mine).name}, with ${r.d.pts[this.mine]} points.`); return; } } continue; }
      if (o.id !== s.id) { if (s.at === 'end' && o.d && o.at === 'deal' && Array.isArray(o.seats) && o.was === s.id) { const r = Crew.read(o); if (r?.seats.some(x => x.p === me)) this.enter(r); else this.kicked(); return; } continue; }
      if (o.d && (o.v > s.v || o.v === s.v && this.from !== o.v && this.host !== me && m.id === this.host)) { const r = Crew.read(o); if (r) { this.from = r.v; this.s = r; this.took(); return; } }
      if (m.id === this.host && o.k === Crew.at(s) && typeof o.left === 'number' && Math.abs(now + o.left * 1000 - this.until) > 1300) this.until = now + num(o.left, 0, 120) * 1000;
    }
    if (!s) return; const who = this.people(by), up = who.filter(i => { const m = by[s.seats[i].p]; return m.me ? !this.net.hid : !m.d.hid; }); this.host = s.seats[up[0] ?? who[0]]?.p; if (this.host === me) this.lead(L, by, who, now);
  }
  /** Only the player who looks after the match gets here. */
  lead(L, by, who, now) {
    const s = this.s, k = Crew.at(s), d = s.d, m = this.B.m, up = () => { s.v++; this.took(); }, go = at => { s.at = at; up(); }, all = who.every(i => this.answered(by[s.seats[i].p], k)), over = now > this.until; if (s.at === 'race') return;
    if (s.at !== 'end' && this.fill(L, by, who)) return up();
    if (s.at === 'deal' && (all || over)) return go('race'); if (s.at === 'points' && (all || over)) return go('draft');
    if (s.at === 'end') { if (all || over && who.some(i => this.answered(by[s.seats[i].p], k))) { if (this.ready) { const was = s.id; this.begin(true); this.s.was = was; } else if (over) this.kicked(); } return; }
    if (s.at !== 'draft') return; const i = m.picker; if (i < 0) { if (all || over) go('race'); return; }
    const x = s.seats[i], real = who.includes(i), a = real && this.answered(by[x.p], k); if (a) { if (a.keep && d.race === 2) { m.skip(); return up(); } if (KINDS.includes(a.pick) && m.pick(i, a.pick, a.slot === 0 ? 0 : 1)) return up(); }
    if (x.p && !real || over) { if (real && d.race === 2) m.skip(); else { const c = m.choose(i); if (!m.pick(i, c.id, c.slot)) m.skip(); } up(); }
  }
  /** Between the races, computer riders take the places of players who left, and people waiting in the lobby take over computer riders. */
  fill(L, by, who) {
    const s = this.s; let new_ = false; s.seats.forEach((x, i) => { if (x.p && !who.includes(i)) { s.seats[i] = { ...this.robot(x.r), was: x.n }; new_ = true; } });
    for (const m of L) { if (m.me || m.d.b || s.seats.some(x => x.p === m.id) || performance.now() - m.h.at > 2500) continue; const T = this.B.m.table().map(x => x.seat).reverse(), i = T.find(i => s.seats[i].b && s.seats[i].was === m.name) ?? T.find(i => s.seats[i].b && !s.seats[i].was) ?? T.find(i => s.seats[i].b); if (i === undefined) break; s.seats[i] = { p: m.id, n: m.name, r: s.seats[i].r }; new_ = true; }
    return new_;
  }
  /** The race is over: hand out the points. order: seats from first to last. */
  home(order) { const s = this.s; if (!s || s.at !== 'race' || this.host !== this.net.myId) return; this.B.m.finish(order); s.at = this.B.m.over ? 'end' : 'points'; s.v++; this.took(); }
  /** What goes out to the others with every message. */
  share() {
    const s = this.s; if (!s) return { lv: this.level }; const lead = this.host === this.net.myId || !this.host && s.v === 1, slim = s.at === 'race' && !this.net.g.hold && this.net.ok; const o = { b: this.said?.k === Crew.at(s) ? this.said : { id: s.id } };
    if (lead) o.B = { id: s.id, v: s.v, at: s.at, race: s.d.race, k: Crew.at(s), left: Math.max(0, +((this.until - performance.now()) / 1000).toFixed(1)), ...(s.was ? { was: s.was } : {}), ...(slim ? {} : { seats: s.seats, d: s.d }) }; return o;
  }
}
