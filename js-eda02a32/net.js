// Racing friends, in the item race and the Keg Run (whose match between the races is in crew.js). Every player runs their own rider and tells the others where it is; one of them also runs the computer riders.
// Items are shared as "this rider used that", and each player decides for themselves whether something hit them, so what you see is what hits you.
// Everything goes through one small object per player that the page host passes round (the artifact's "room"). It can arrive late, or not at all.
import { Vector3, Quaternion } from 'three';
import * as M from './mountain.js';
import { TUNE, SUPERS } from './sim.js';
import { ITEMS, EXTRA } from './items.js';
import { KIT } from './brown.js';
import { Crew } from './crew.js';
import { RIDERS } from './career.js';
import { TRACKS } from './tracks.js';
import { clamp, cleanName } from './util.js';

const V = 9, SEND = 50, GONE = 6000, LOADING = 20000, MODES = ['ground', 'air', 'rail', 'crash'], RAILS = ['', 'Nosepress', 'Tailpress', 'Boardslide'], HOWS = [...Object.keys(ITEMS), ...Object.keys(EXTRA), 'brown', 'yellow', 'cloud', 'peel', 'missed', 'held'];
const num = (x, a = -1e6, b = 1e6) => typeof x === 'number' && x >= a && x <= b ? x : 0, int = (x, n) => Number.isInteger(x) && x >= 0 && x < n ? x : -1;
export const riderOf = id => RIDERS.find(r => r.id === id) || RIDERS[0], g = {};

/** Someone else's rider: carried along between messages, and eased onto the right line when the next one arrives. */
export class Puppet {
  constructor(r) { this.r = r; r.net = this; this.at = 0; this.p = new Vector3(); this.v = new Vector3(); this.q = new Quaternion(); this.off = new Vector3(); this.t = new Vector3(); this.on = false; this.mode = 'ground'; r.sim.step = dt => this.step(dt); }
  release() {
    const S = this.r.sim; if (this.on) { this.aim(clamp((performance.now() - this.when) / 1000, 0, .7)); if (S.pos.distanceTo(this.t) > 14) { S.pos.copy(this.t); S.vel.copy(this.v); S.q.copy(this.q); M.toCourse(S.pos.x, S.pos.z, g); S.s = g.s; S.p = g.p; } } S.flick = S.super = null; S.grabNow = 0; S.boosting = false; delete S.step; this.r.net = null; S.rail = null; S.railCd = .5; if (S.mode !== 'ground') { S.mode = 'air'; S.airT = .2; S.vel.y = Math.max(S.vel.y, 0); } S.input.steer = S.input.pitch = 0; S.input.jump = false;
  }
  /** a: what the owner sent, late: seconds since it left them. */
  take(a, late) {
    const S = this.r.sim; this.p.set(num(a[1]) / 100, num(a[2]) / 100, num(a[3]) / 100); this.v.set(num(a[4]) / 10, num(a[5]) / 10, num(a[6]) / 10).clampLength(0, 90); this.q.set(num(a[7]) / 1e3, num(a[8]) / 1e3, num(a[9]) / 1e3, num(a[10]) / 1e3); if (this.q.lengthSq() < .5) this.q.identity(); this.q.normalize();
    const f = num(a[13]) | 0, mode = f & 4 ? S.mode : MODES[int(a[11], 4)] || 'ground', G = M.ground(this.p.x, this.p.z, g).h; this.high = this.p.y - G; this.late = clamp(late, 0, .3); this.at = 0; this.when = performance.now();
    this.aim(0); if (this.on) { this.off.subVectors(S.pos, this.t); if (this.off.length() > 14) this.off.set(0, 0, 0); } this.on = true;
    if (mode !== this.mode) { if (mode === 'crash') S.emit('crash', { why: 'Knocked down' }); if (mode === 'air' && this.mode === 'ground') S.emit('takeoff', { charge: 0 }); if (mode === 'ground' && this.mode === 'air') { S.landT = 0; S.emit('land', { impact: 6, air: S.airT }); } if (mode === 'air') S.airT = 0; this.mode = mode; }
    S.mode = mode; S.lean = num(a[12], -200, 200) / 100; S.carve = clamp(Math.abs(S.lean)); S.slide = f & 256 ? .8 : 0; S.drift = f & 256 ? 1 : 0; S.switch = !!(f & 1); S.oob = f & 4 ? .3 : 0; S.charge = f & 8 ? .5 : 0; S.input.jump = !!(f & 8); S.input.pitch = f & 2 ? 1 : f & 16 ? -1 : 0; S.railStyle = RAILS[f >> 5 & 3]; if (f & 128) S.immune = Math.max(S.immune, .3);
    const x = num(a[15], 0, 65535) | 0, k = x >> 8 & 7, u = x >> 4 & 15, m = num(a[16], -1000, 100); S.grabNow = x & 15; if (x & 4096 && !this.jets && S.rule === 'press') S.emit('jet', {}); S.boosting = this.jets = !!(x & 4096); if (!k) S.flick = null; else if (S.flick?.i !== k - 1 && TUNE.flick[k - 1]) { S.flick = { i: k - 1, t: 0, T: TUNE.flick[k - 1].t, n: 1 }; S.emit('flick', { i: k - 1 }); } if (!u) S.super = null; else if (S.super?.i !== u - 1 && SUPERS[u - 1]) S.super = { i: u - 1, t: 0 }; S.od = m < 0 ? -m / 10 : 0; S.meter = m > 0 ? m / 100 : 0;
  }
  aim(age) {
    const t = age + this.late, m = this.mode; this.t.copy(this.p).addScaledVector(this.v, t); if (m === 'air') this.t.y = Math.max(this.p.y + this.v.y * t - TUNE.gAir * t * t / 2, M.ground(this.t.x, this.t.z, g).h);
    else if (m === 'ground' && Math.abs(this.high) < .8) this.t.y = M.ground(this.t.x, this.t.z, g).h + this.high;
  }
  step(dt) {
    const S = this.r.sim; for (const k of ['hitCd', 'immune', 'shoveT', 'slick', 'wobble', 'held']) S[k] -= dt; S.landT += dt; S.airT = S.mode === 'air' ? S.airT + dt : 0; S.push.t = 0; if (S.flick && (S.flick.t += dt) > S.flick.T) { S.flick.t -= S.flick.T; S.flick.n = 2; } if (S.super) S.super.t += dt; if (!this.on) return;
    this.at += dt; this.aim(Math.min(this.at, .7)); this.off.multiplyScalar(Math.exp(-7 * dt)); S.pos.copy(this.t).add(this.off); S.vel.copy(this.v); if (this.at > .7) S.vel.set(0, 0, 0); S.q.slerp(this.q, 1 - Math.exp(-14 * dt)); S.f.set(0, 0, -1).applyQuaternion(S.q); S.n.set(0, 1, 0).applyQuaternion(S.q);
    M.toCourse(S.pos.x, S.pos.z, g); S.s = g.s; S.p = g.p;
  }
}

export class Net {
  constructor(game) { this.direct = document.querySelector('meta[name="powderkeg:direct"]'); this.g = game; this.kind = 'items'; this.crew = new Crew(this); this.room = null; this.why = ''; this.here = false; this.race = null; this.track = TRACKS[0].id; this.lag = {}; this.quick = {}; this.heard = {}; this.seen = {}; this.acts = []; this.n = 0; this.last = 0; this.key = ''; }
  /** Is there anybody to connect to? Only the online copy, opened by someone signed in, has a room. */
  async connect() {
    if (this.room) return true; if (this.direct) return this.joining ||= this.connectDirect().finally(() => { this.joining = null; }); if (typeof window.claude?.use !== 'function') { this.why = 'offline'; return false; }
    const room = await Promise.race([Promise.resolve(window.claude.use('room')).catch(() => null), new Promise(r => setTimeout(() => r(null), 15000))]); if (!room) { this.why = 'refused'; return false; }
    this.room = room; room.onPeers(() => {}, () => { this.room = null; this.why = 'refused'; }); setInterval(() => { if (document.hidden) this.update(); }, 500); return true;
  }
  /** The website version has no host page that connects people, so players meet by room code. */
  async connectDirect() {
    if (location.protocol === 'file:') { this.why = 'offline'; return false; }
    try { await this.closing; const D = this.D ||= await import('./direct.js'), code = this.code = D.cleanCode(this.code).length === 6 ? this.code : D.newCode(); this.trouble = ''; this.lag = {}; this.quick = {}; this.heard = {};
      const room = await D.openRoom(code, this.direct.content, c => { if (c === 'relay-failed' || c === 'peer-connect-failed' || c === 'room-full') this.trouble = c; }); if (this.code !== code || this.room) { room.close(); return !!this.room; } this.room = room; return true;
    } catch (e) { console.warn(e); this.why = 'refused'; return false; }
  }
  /** Opened through an invitation link (…#room=ABC234, or #items=ABC234 for the item race): straight to that room, unless a race is on. */
  invited() { const m = this.direct && /^#(room|items)=([A-Za-z0-9]{6})$/.exec(location.hash); if (!m) return; const code = m[2].toUpperCase(); if (this.g.state === 'play') return; const kind = m[1] === 'room' ? 'brown' : 'items'; if (kind !== this.kind && this.here) this.leave(); this.kind = kind; if (this.room && this.code === code && this.here) return; const go = () => kind === 'brown' ? this.g.ui.brFriends() : this.g.ui.lobby(); if (this.room) this.move(code).then(go); else { this.code = code; go(); } }
  get hash() { return (this.kind === 'brown' ? '#room=' : '#items=') + this.code; }
  get link() { return location.href.split('#')[0] + this.hash; }
  /** Leave this room and go to another one. */
  async move(code) { await this.joining; this.leave(); this.code = code; return this.enter(); }
  async enter() { if (!await this.connect()) return false; if (!this.here) { this.here = true; this.j = Date.now(); this.key = ''; } return true; }
  leave() { this.endRace(); this.crew.drop(); this.crew.level = 'off'; if (this.here && this.room) this.room.presence({ pk: null }).catch(() => {}); if (this.direct && this.room) { this.closing = this.room.close(); this.room = null; history.replaceState(null, '', location.pathname + location.search); } this.here = false; }

  // ---- who is here ----
  /** Everyone with the lobby open or in a race, the one who joined first on top. */
  /** Somebody in the room has a different version of the game, so they can't ride together. */
  get mixed() { return !!this.room && this.room.peers().some(p => { const v = p.presence?.pk?.v; return p.kind !== 'agent' && !p.sameTab && typeof v === 'number' && v !== V; }); }
  members(kind = this.kind) {
    const L = []; if (!this.room) return L; const now = performance.now();
    for (const p of this.room.peers()) {
      const d = p.presence?.pk; if (p.kind === 'agent' || !d || typeof d !== 'object' || d.v !== V && !p.sameTab || (d.m || 'items') !== kind) continue; if (p.sameTab && !this.here) continue;
      const h = this.heard[p.peer] ||= { t: -1, at: now }; if (d.t !== h.t) { h.t = d.t; h.at = now; h.fresh = true; }
      L.push({ id: p.peer, me: p.sameTab, d, h, j: num(d.j, 0, 1e14), name: cleanName(d.n) || riderOf(d.r).name, rider: riderOf(d.r) });
    }
    return L.sort((a, b) => a.j - b.j || (a.id < b.id ? -1 : 1));
  }
  get myId() { return this.room?.peers().find(p => p.sameTab)?.peer; }
  delay(id) { return this.lag[id] ? Math.round(this.lag[id]) : 0; }
  /** Website version: is this player only reached through the relay server? */
  far(id, long) { return !!this.room?.far?.(id, long); }
  delayWord(id) { return this.delay(id) ? `${this.far(id) ? 'Relayed, delay' : 'Delay'} ${this.delay(id)} ms` : ''; }
  /** What the lobby says about it. */
  farWord(L) { const F = L.filter(m => !m.me && this.far(m.id, true)); return F.length ? ` Your networks do not allow a direct connection to ${F.map(m => m.name).join(', ')}, so a relay server passes everything on. It works, with more delay.` : ''; }

  // ---- a race ----
  /** The first in the lobby starts it: fixes who sits where and which computer riders fill up. */
  begin() {
    if (this.kind === 'brown') return this.crew.begin(); const L = this.members().filter(m => !m.d.in).slice(0, 6), taken = new Set(L.map(m => m.rider.id)); if (!L.length || !L[0].me) return;
    const seats = L.map(m => ({ p: m.id, n: m.name, r: m.rider.id })), k = .55, free = [...RIDERS.filter(r => !taken.has(r.id)), ...RIDERS]; for (const d of free) if (seats.length < 6 && !seats.some(s => s.b && s.r === d.id)) seats.push({ b: 1, r: d.id, k: +(k * .7 + .25 + Math.random() * .15).toFixed(2), w: +(.85 + k * .245 + (Math.random() - .5) * .04).toFixed(3), s: Math.random() * 1e6 | 0 });
    this.offer = { id: Math.random().toString(36).slice(2, 9), track: this.track, seats }; this.go = null; this.join(this.offer);
  }
  /** Read a race that another player set up. Nothing in it is trusted further than its shape. */
  static read(o) {
    if (!o || typeof o.id !== 'string' || o.id.length > 12 || !TRACKS.some(t => t.id === o.track) || !Array.isArray(o.seats) || o.seats.length > 6) return null;
    return { id: o.id, track: o.track, seats: o.seats.map(s => s && s.b ? { b: 1, r: riderOf(s.r).id, k: num(s.k, 0, 1) || .6, w: num(s.w, .5, 1.2) || .97, s: num(s.s) | 0 } : { p: String(s?.p || ''), n: cleanName(s?.n), r: riderOf(s?.r).id }) };
  }
  join(race) { this.race = race; this.lastRace = race.id; this.n = 0; this.acts = []; this.seen = {}; this.ok = false; this.gone = {}; this.started = performance.now(); this.key = ''; if (!race.brown) this.g.startNet(race); }
  endRace() { if (!this.race) return; this.race = null; this.offer = null; this.go = null; this.ok = false; this.acts = []; this.key = ''; }
  /** Called once the race is loaded, with the riders in seat order. */
  ready(seats, items) {
    this.R = seats; this.I = items; this.ok = true; this.key = ''; const seat = r => this.R.indexOf(r);
    this.brown = !!this.race.brown; items.onUse = this.brown ? (r, k, to) => this.act('u', seat(r), k.id, k.lv, to.map(seat)) : (r, id, to) => this.act('u', seat(r), id, to ? seat(to) : -1); if (this.brown) for (const r of seats) r.sim.onShove = x => { const to = seats.find(q => q.sim === x); if (!r.net) this.act('s', seat(r), to ? seat(to) : -1); }; items.onStrike = (x, by, how) => this.act('h', seat(x), by ? seat(by) : -1, how); items.onBox = i => this.act('b', i);
  }
  act(...a) { this.acts.push([++this.n, ...a]); if (this.acts.length > 14) this.acts.shift(); }
  /** Is somebody riding themselves? While their window is hidden the computer rides for them. */
  alive(m) { return !!m && (m.me ? !this.hid : m.d.in === this.race?.id && !m.d.hid && performance.now() - m.h.at < (this.g.hold ? LOADING : GONE)); }

  pack(r, i) {
    const S = r.sim, q = S.q, h = x => Math.round(x * 100), k = x => Math.round(x * 1000), f = (S.switch ? 1 : 0) | (S.input.pitch > .3 || S.push.t > 0 ? 2 : 0) | (S.oob > 0 ? 4 : 0) | (S.charge > .02 ? 8 : 0) | (S.input.pitch < -.3 ? 16 : 0) | Math.max(0, RAILS.indexOf(S.mode === 'rail' ? S.railStyle : '')) << 5 | (S.immune > 0 ? 128 : 0) | (S.slide > .4 && S.mode === 'ground' ? 256 : 0), x = (S.grabNow || 0) & 15 | (S.super ? S.super.i + 1 & 15 : 0) << 4 | (S.flick ? S.flick.i + 1 : 0) << 8 | (S.boosting ? 4096 : 0);
    return [i, h(S.pos.x), h(S.pos.y), h(S.pos.z), Math.round(S.vel.x * 10), Math.round(S.vel.y * 10), Math.round(S.vel.z * 10), k(q.x), k(q.y), k(q.z), k(q.w), MODES.indexOf(S.mode), h(clamp(S.lean, -2, 2)), f, r.done ? h(r.done) : 0, x, S.od > 0 ? -Math.ceil(Math.min(90, S.od) * 10) : Math.round(clamp(S.meter) * 100)];
  }
  /** Called every frame. */
  update() {
    if (!this.room || !this.here) return; const now = performance.now(), L = this.members(), me = this.myId; if (!document.hidden) this.seenAt = now; const hid = now - (this.seenAt || now) > 1200, away = this.last && now - this.last > 4000 || this.hid && !hid; this.hid = hid; this.last = now; const by = Object.fromEntries(L.map(m => [m.id, m]));
    for (const m of L) if (m.h.fresh && !m.me) { m.h.fresh = false; const e = m.d.e?.[me]; if (Array.isArray(e)) { const d = (now - num(e[0]) - num(e[1], 0, 1e5)) / 2; if (d >= 0 && d < 3000) { const q = this.quick[m.id] ||= []; q.push(d); if (q.length > 24) q.shift(); } if (d >= 0 && d < 3000) this.lag[m.id] = this.lag[m.id] ? this.lag[m.id] + (d - this.lag[m.id]) * (d < this.lag[m.id] ? .3 : .06) : d; } if (this.race && this.ok && m.d.in === this.race.id) this.listen(m); }
    if (this.kind === 'brown') this.crew.update(L, by, me); if (!this.race) { const h = this.kind === 'items' && L[0], o = h && !h.me && Net.read(h.d.race); if (o && o.id !== this.lastRace && h.d.in === o.id && h.d.go !== o.id && o.seats.some(s => s.p === me)) this.join(o); }
    else if (this.ok) this.run(L, by, me, away);
    // Send: often in a race, now and then in the lobby
    const lobby = JSON.stringify([this.name, this.rider, this.track, this.race?.id, this.ok, this.go, hid, this.crew.key]); if (now - (this.sent || 0) < (this.race && this.ok ? SEND - 4 : lobby !== this.key ? 0 : 400)) return; this.sent = now; this.key = lobby;
    const e = {}; for (const m of L) if (!m.me && m.h.t > 0) e[m.id] = [m.h.t, Math.round(now - m.h.at)];
    const o = { v: V, m: this.kind, hid: hid ? 1 : 0, j: this.j, n: this.name, r: this.rider, k: this.track, t: Math.round(now), e, in: this.race?.id || null, ok: this.ok, race: this.offer || null, go: this.go || null, gs: this.go && this.goT ? Math.round(now - this.goT) : 0, ...(this.kind === 'brown' ? this.crew.share() : {}) }; if (this.race && this.ok) { o.R = this.R.map((r, i) => r.net ? null : this.pack(r, i)).filter(Boolean); o.A = this.acts; }
    this.room.presence({ pk: o }).catch(() => {});
  }
  run(L, by, me, away) {
    const g = this.g, S = this.race.seats, host = S.find(s => s.p && this.alive(by[s.p]))?.p; this.host = host;
    // Whoever is first on the list says go, once everyone has loaded
    if (g.hold) { const h = by[host]; if (host === me && (S.every(s => !s.p || !(this.race.brown ? this.crew.here(by[s.p]) && !by[s.p].d.hid : this.alive(by[s.p])) || by[s.p].d.ok && by[s.p].d.in === this.race.id || s.p === me) && performance.now() - this.started > 1500 || performance.now() - this.started > 25000)) { this.go = this.race.id; this.goT = performance.now(); } if (this.go === this.race.id || h?.d.go === this.race.id) { g.hold = false; g.go(host === me ? 0 : ((this.quick[host] ? Math.min(...this.quick[host]) : 0) + Math.min(3000, num(h?.d.gs, 0, 1e7)) + performance.now() - (h?.h.at || performance.now())) / 1000); } }
    S.forEach((s, i) => {
      const r = this.R[i]; if (r === g.me) { if (away && !g.finished) this.catchUp(L, i); return; }
      // a player who has not loaded yet only counts as gone after the wait at the start
      const there = s.p && (this.alive(by[s.p]) || by[s.p] && g.hold), quit = s.p && !there && !g.hold && this.race.brown && !this.race.cpu && !by[s.p]?.d.hid, mine = there || quit ? false : host === me; if (s.p && !there && !this.gone[i] && !g.hold) { this.gone[i] = 1; if (!r.done) g.ui.note(quit ? `${r.def.name} left the race` : by[s.p]?.d.hid ? `${r.def.name} switched to another window. The computer rides for them` : `${r.def.name} left. A computer rider took over`); } if (there && this.gone[i]) { this.gone[i] = 0; g.ui.note(`${r.def.name} is back`); }
      if (quit && !r.out && !r.done) g.dropOut(r); else if (!quit && r.out) g.bench(r, false); // no computer rider takes over in a room without them
      if (mine && r.net) { r.net.release(); g.drive(r, s); } else if (!mine && !r.net) { r.bot = null; new Puppet(r); }
    });
  }
  owner(i) { const s = this.race.seats[i]; return s?.p && !this.gone[i] ? s.p : this.host; }
  listen(m) {
    const late = (this.lag[m.id] || 60) / 1000, now = performance.now(); if (Array.isArray(m.d.R)) for (const a of m.d.R.slice(0, 6)) { if (!Array.isArray(a)) continue; const i = int(a[0], this.R.length), r = this.R[i]; if (!r?.net || this.owner(i) !== m.id) continue; r.net.take(a, late); if (a[14] && !r.done) { r.done = num(a[14], 0, 1e6) / 100; this.g.tableChanged = true; } }
    if (Array.isArray(m.d.A)) for (const a of m.d.A.slice(0, 14)) { if (!Array.isArray(a) || !(a[0] > (this.seen[m.id] || 0))) continue; this.seen[m.id] = a[0];
      if (a[1] === 'b') { const b = this.I.boxes[int(a[2], this.I.boxes.length)]; if (b) b.off = 2.6; continue; } const i = int(a[2], this.R.length), r = this.R[i]; if (!r?.net || this.owner(i) !== m.id) continue;
      if (this.brown) { const to = this.R[int(a[3], this.R.length)] || null; if (a[1] === 'u' && KIT[a[3]] && Array.isArray(a[5])) this.I.use(r, 0, { k: { id: a[3], lv: a[4] === 2 ? 2 : 1 }, to: a[5].slice(0, 5).map(k => this.R[int(k, this.R.length)]).filter(Boolean) }); if (a[1] === 'h' && HOWS.includes(a[4])) this.I.hear(r, to, a[4]); if (a[1] === 't' && ['green', 'near', 'none'].includes(a[3])) { r.start = a[3]; this.g.brown.off(r, this.g.countT, a[3]); } if (a[1] === 's') { r.sim.shoveT = .35; if (to && !to.net && to.sim.mode !== 'crash' && to.sim.oob <= 0 && to.sim.immune <= 0) to.sim.jostle(r.sim); } continue; }
      if (a[1] === 'u' && (ITEMS[a[3]] || EXTRA[a[3]])) this.I.replay(r, a[3], this.R[int(a[4], this.R.length)] || null); if (a[1] === 'h' && HOWS.includes(a[4])) this.I.strike(r, this.R[int(a[3], this.R.length)] || null, a[4], true); }
  }
  /** Back after the window was hidden: carry on from where the computer rider got to. */
  catchUp(L, i) { let a = null; for (const m of L) if (!m.me && m.d.in === this.race.id && Array.isArray(m.d.R)) a ||= m.d.R.find(a => a?.[0] === i); if (!a) return; if (a[14] && !this.g.me.done) this.g.me.done = num(a[14], 0, 1e6) / 100; const S = this.g.me.sim; M.toCourse(num(a[1]) / 100, num(a[3]) / 100, g); if (g.s > S.s + 5) { S.reset(g.s, clamp(g.p, -12, 12), 22); this.g.me.pp.copy(S.pos); this.g.snapCam(); } }
}
