// The five game modes. Rules only: each one watches a run, scores it and decides when it is over.
// `run` is the game: racers (0 is the player), ev, st.time, and say, small, beep, blast, alive, dropOut, bench, put, endMode, autopilot.
import * as M from './mountain.js';
import { clamp, lerp, rng, wrapPi, fmtNum, fmtTime } from './util.js';

export const metres = x => `${fmtNum(Math.floor(Math.max(0, x)))} m`;
const signed = x => `${x < 0 ? '-' : '+'}${Math.abs(x).toFixed(2)}`;
const GOOD = 2, BAD = 4;
/** What happened to a rider in this very step. */
const news = r => r.sim.events.slice(r.at || 0);
const hindmost = run => { let w = null; for (const r of run.racers) if (!r.out && (!w || r.sim.s < w.sim.s)) w = r; return w; };
const dist = (a, b) => a.sim.pos.distanceTo(b.sim.pos);

// ---- Last Spark: the clock burns down, and only good riding feeds it ----
const EVERY = 600;
class LastSpark {
  constructor(run) { this.run = run; this.left = 40; this.from = run.ev.from; this.next = this.from + EVERY; this.arches = 0; this.gained = 0; this.beeped = 99; }
  get more() { return this.next < this.run.ev.to - 100; }
  get worth() { return Math.max(3, 11 - .5 * this.arches); }
  add(t, why) { this.left = Math.min(60, Math.max(this.left, 0) + t); this.gained += t; this.run.small(`${why}  +${t.toFixed(1)} s`); }
  step(dt) {
    const run = this.run, S = run.me.sim;
    this.left -= dt * (S.od > 0 ? .5 : 1) * (1 + .04 * this.arches); // the further down, the faster it burns
    for (const e of news(run.me)) {
      if (e.type === 'pickup') this.left = Math.min(60, this.left + .35);
      if (e.type === 'bank' && e.total >= 300) this.add(Math.min(9, .8 + e.total / 900), 'Combo');
      if (e.type === 'crash' || e.type === 'fall') { this.left -= 3; run.small('Fell  -3.0 s'); }
    }
    if (S.s >= this.next && this.more) { this.add(this.worth, 'Arch'); this.arches++; this.next += EVERY; run.beep('cheer', .7); run.beep('pad', .6); }
    const n = Math.ceil(this.left); if (n < this.beeped && n <= 5 && n > 0) run.beep('count', .8); this.beeped = n;
    // With the clock at zero a combo still keeps the spark alive: whoever banks it may ride on
    if (this.left <= 0 && S.mode !== 'air' && S.mode !== 'rail' && !S.combo.items.length) { run.say('Out of time', metres(S.s - this.from), BAD); run.endMode(1, S.s - this.from); }
  }
  /** All the way down: what is left on the clock counts too. */
  close(r) { r.score = this.run.ev.to - this.from + Math.floor(Math.max(0, this.left)) * 20; }
  show(out) {
    if (this.more) out.push({ k: 'arch', s: this.next }); if (this.next + EVERY < this.run.ev.to - 100) out.push({ k: 'arch', s: this.next + EVERY });
    if (this.arches) out.push({ k: 'archDone', s: this.next - EVERY });
  }
  board() {
    const S = this.run.me.sim, value = clamp(S.s, this.from, this.run.ev.to) - this.from;
    return { label: this.left > 0 ? S.od > 0 ? 'Clock at half speed' : 'Time left' : 'Keep the combo alive', big: Math.max(0, this.left).toFixed(1), bar: clamp(this.left / 60), hot: this.left < 6,
      sub: this.more ? `Next arch in ${metres(this.next - S.s)}, worth ${this.worth.toFixed(1)} s` : 'The finish is in sight', value, score: metres(value) };
  }
}

// ---- Knockout: whoever is last when the bell rings is out ----
class Knockout {
  constructor(run) { this.run = run; this.left = this.whole = 32; this.bells = 0; this.beeped = 99; }
  step(dt) {
    const run = this.run, w = hindmost(run), mine = w === run.me; this.left -= dt;
    const n = Math.ceil(this.left); if (n < this.beeped && n <= (mine ? 6 : 3) && n > 0) run.beep(mine ? 'warn' : 'count', .8); this.beeped = n;
    if (this.left > 0) return;
    const alive = run.alive(); this.bells++; this.left = this.whole = Math.max(15, 21 - this.bells); this.beeped = 99;
    for (const r of run.racers) if (r.bot) r.pace += .022; // whoever is left has to push harder
    if (mine) { run.say('Knocked out', 'You were last at the bell', BAD); run.endMode(alive, 0); return; }
    run.dropOut(w); run.beep('boom', .5);
    if (alive === 2) { run.say('Last one riding', '', GOOD); run.endMode(1, 0); } else run.say(`${w.def.name} is out`, alive === 3 ? 'One more. The final is between you two' : `${alive - 1} left`, 1);
  }
  show(out) { const w = hindmost(this.run); if (w && w !== this.run.me && this.left < 8) out.push({ k: 'beam', who: w, up: 2.5, r: .6 }); } // so everybody sees who is in trouble
  board() {
    const run = this.run, w = hindmost(run), L = run.racers.filter(r => !r.out).sort((a, b) => b.sim.s - a.sim.s), front = L[0]?.sim.s || 0;
    const rows = L.map(r => ({ who: r.def, text: front - r.sim.s < .5 ? 'leads' : metres(front - r.sim.s), me: r === run.me, mark: r === w }));
    for (const r of run.racers) if (r.out) rows.push({ who: r.def, text: 'out', me: r === run.me, out: true });
    return { label: 'Next one out in', big: Math.max(0, this.left).toFixed(1), bar: clamp(this.left / this.whole), hot: w === run.me, rows,
      sub: w === run.me && L.length > 1 ? `You are last. ${metres(L.at(-2).sim.s - run.me.sim.s)} to the next one` : w ? `${w.def.name} is last` : '' };
  }
}

// ---- Powder Keg: do not be the one who holds it ----
class PowderKeg {
  constructor(run) { this.run = run; this.who = this.before = null; this.left = 0; this.whole = 20; this.wait = 4; this.safe = 0; this.kegs = 0; this.beeped = 99; this.going = []; this.d = 0; }
  leaving(r) { return this.going.some(g => g.r === r); }
  /** Who the keg could go to next. Riders behind have to come to you, riders ahead you can chase. */
  nearest() {
    let w = null, best = 1e9;
    for (const r of this.run.racers) {
      if (r === this.who || r.out || this.leaving(r) || r.sim.oob > 0 || (r === this.before && this.safe > 0)) continue;
      const far = dist(r, this.who) * (r.sim.s < this.who.sim.s - 3 ? 1.6 : 1); if (far < best) { best = far; w = r; }
    }
    this.d = w ? dist(w, this.who) : 1e9; return w;
  }
  give(to) {
    const run = this.run; if (this.who) this.who.sim.freeBoost = false; this.before = this.who; this.who = to; this.safe = 2.2;
    this.left = Math.max(this.left, 4.5); // a fair chance to get rid of it again
    to.sim.freeBoost = true;
    if (to === run.me) { run.say('You have the keg', 'Touch another rider, or shove them', BAD); run.beep('warn'); }
    else if (this.before === run.me) { run.say(`${to.def.name} has it`, 'Get away', GOOD); run.beep('bank', .8); } else run.small(`${to.def.name} has the keg`);
  }
  blow() {
    const run = this.run, r = this.who, S = r.sim, alive = run.alive(); S.freeBoost = false; run.blast(S.pos); this.who = this.before = null;
    for (const o of run.racers) if (!o.out && o !== r && dist(o, r) < 9) o.sim.launch(4, 1.5, .92); // throws everybody close by off course, but costs nobody else the game
    S.immune = 0; S.vel.y += 9; S.crash('The keg went off');
    if (r === run.me) { run.say('Boom', 'The keg went off in your hands', BAD); run.endMode(alive, 0); return; }
    this.going.push({ r, t: 1.6 }); if (alive === 2) { run.say('Last one standing', '', GOOD); run.endMode(1, 0); return; }
    run.say(`${r.def.name} is out`, 'The next keg falls on whoever is last', 1); this.wait = 4;
  }
  step(dt) {
    const run = this.run; this.going = this.going.filter(g => { if ((g.t -= dt) > 0) return true; run.dropOut(g.r); return false; }); this.safe -= dt;
    if (!this.who) {
      if ((this.wait -= dt) > 0) return; const to = hindmost(run); if (this.leaving(to) || to.sim.oob > 0 || to.sim.mode === 'crash') return;
      this.kegs++; this.left = this.whole = Math.max(13, 20 - 1.5 * this.kegs); this.beeped = 99; this.give(to); return;
    }
    this.left -= dt; const n = Math.ceil(this.left); if (n < this.beeped && n <= 5 && n > 0) run.beep('count', this.who === run.me ? 1 : .5); this.beeped = n;
    if (this.who.sim.oob <= 0) { const to = this.nearest(), shoved = news(this.who).some(e => e.type === 'floored'); if (to && (this.d < 2.1 || (shoved && this.d < 4.5))) { this.give(to); return; } } // touch somebody, or shove them over
    if (this.left <= 0) this.blow();
  }
  /** The computer riders chase or run, and nobody gets so far away that the game falls apart. */
  guide() {
    const run = this.run, L = run.racers.filter(r => !r.out && r.sim.oob <= 0); if (!L.length) return;
    const mid = lerp(L.reduce((a, r) => a + r.sim.s, 0) / L.length, run.me.sim.s, .5), to = this.who && this.nearest(); // the game stays where the player can see it
    for (const r of run.racers) {
      const has = r === this.who; r.sim.power = r.bot ? r.pace * clamp(1 - (r.sim.s - mid) * .0035, .8, 1.16) * (has ? 1.05 : 1) : has ? 1.07 : 1;
      const b = r.bot || (r === run.me ? run.autopilot() : null); if (!b) continue; b.chase = has && to && this.d < 70 ? to.sim : null; b.avoid = !has && this.who ? this.who.sim : null;
    }
  }
  show(out) { if (!this.who) return; out.push({ k: 'keg', who: this.who, hot: this.left < 5 }); if (this.who !== this.run.me) out.push({ k: 'beam', who: this.who, up: 3.4, r: .7 }); }
  board() {
    const run = this.run, me = run.me, rows = run.racers.map(r => { const out = r.out || this.leaving(r); return { who: r.def, text: out ? 'out' : r === this.who ? 'keg' : '', me: r === me, out, mark: r === this.who }; });
    if (!this.who) { const w = hindmost(run); return { label: 'The next keg falls on the last rider in', big: Math.max(0, this.wait).toFixed(1), sub: w === me ? 'That is you. Overtake somebody' : w ? `${w.def.name} is last` : '', hot: w === me, rows }; }
    const mine = this.who === me, b = { label: mine ? 'You have the keg' : `${this.who.def.name} has the keg`, big: Math.max(0, this.left).toFixed(1), bar: clamp(this.left / this.whole), hot: mine, sub: '', rows };
    if (mine) { const t = this.nearest(); if (t) b.sub = `Nearest: ${t.def.name}, ${metres(this.d)}${t.sim.s < me.sim.s - 3 ? ' behind' : t.sim.s > me.sim.s + 3 ? ' ahead' : ' beside you'}`; }
    else { const d = this.who.sim.s - me.sim.s; b.sub = metres(Math.abs(d)) + (d > 0 ? ' ahead of you' : ' behind you'); } return b;
  }
}

// ---- Copycat: one rider sets a trick, the other has to beat it ----
const WORD = ['K', 'E', 'G'], LEAD = 88, HOLD = 70, LONG = 8; // how far ahead the first one starts, how much further back the player waits to see the trick, and the round from which the next letter decides
const points = S => S.score + S.combo.base * S.mult, shown = n => WORD.map((c, i) => i < n ? c : '-').join(' ');
class Copycat {
  constructor(run) {
    this.run = run; const { from, to } = run.ev; this.rival = 1; this.mine = this.theirs = this.round = this.beaten = this.duel = 0; this.iSet = this.mine0 = this.judged = this.told = false; this.t = this.after = 0;
    this.worth = [0, 0]; this.base = [0, 0]; this.done = [false, false]; this.best = ['', '']; this.pts = [0, 0];
    this.big = M.kickers.find(k => k.s > from && k.s < to && k.h > 6); this.lip = this.big ? this.big.s + this.big.len : from + 200;
    run.racers.forEach((r, i) => { if (i > 1) run.bench(r, true); }); this.start(false); for (const r of this.pair) r.sim.vel.set(0, 0, 0); // the first round starts from the line
  }
  get pair() { return [this.run.me, this.run.racers[this.rival]]; }
  get name() { return this.run.racers[this.rival].def.name; }
  letter(who) { const k = who ? 'theirs' : 'mine'; this[k] = this.duel >= LONG ? 3 : this[k] + 1; }
  start(cut) {
    const run = this.run; this.round++; this.duel++; this.mine0 = this.iSet; this.t = this.after = 0; this.judged = this.told = false;
    this.pair.forEach((r, k) => { const first = (k === 0) === this.iSet; run.put(r, run.ev.from + (first ? LEAD : k === 0 ? -HOLD : 0), k ? -2 : 2, 23); this.base[k] = points(r.sim); this.worth[k] = 0; this.done[k] = false; this.best[k] = ''; this.pts[k] = 0; });
    if (cut) run.cut(); const sudden = this.duel === LONG;
    run.say(this.iSet ? 'You set the trick' : `${this.name} sets the trick`, sudden ? 'Sudden death: the next letter decides' : this.iSet ? `${this.name} has to beat it` : 'Watch, then beat it', sudden ? BAD : this.iSet ? GOOD : 1);
  }
  step(dt) {
    const run = this.run; this.t += dt;
    this.pair.forEach((r, k) => {
      const S = r.sim; for (const e of news(r)) { if (e.type === 'trick' && e.pts > this.pts[k] && !this.done[k]) { this.pts[k] = e.pts; this.best[k] = e.name; } if (e.type === 'crash' || e.type === 'fall') { this.done[k] = true; this.worth[k] = 0; this.best[k] = 'fell'; } }
      if (this.done[k]) return; this.worth[k] = points(S) - this.base[k];
      if (S.mode === 'ground' && (S.s > run.ev.to || (S.s > this.lip + 12 && S.landT > .5))) this.done[k] = true; // down, and still standing
    });
    const A = this.iSet ? 0 : 1, B = 1 - A, a = this.worth[A], b = this.worth[B];
    if (this.done[A] && !this.told && !this.judged) { this.told = true; if (!this.iSet) run.say(a > 0 ? `${fmtNum(a)} to beat` : `${this.name} fell`, a > 0 ? this.best[1] : 'Land anything', 1); }
    if (!this.judged && ((this.done[0] && this.done[1]) || this.t > 26)) this.judge(A, B, a, b);
    if (!this.judged || (this.after += dt) < 2.2) return;
    if (this.mine >= 3) { run.say(`Beaten by ${this.name}`, ['Beat one rival for a medal', 'One rival beaten', 'Two rivals beaten'][this.beaten], BAD); run.endMode(4 - this.beaten, this.beaten); return; }
    if (this.theirs >= 3) {
      this.beaten++; if (this.rival + 1 >= run.racers.length) { run.say('Nobody left to beat', 'Three rivals, three wins', GOOD); run.endMode(1, this.beaten); return; }
      run.bench(run.racers[this.rival], true); this.rival++; run.bench(run.racers[this.rival], false); run.beep('bankbig'); this.mine = this.theirs = this.duel = 0; this.iSet = false;
    }
    this.start(true);
  }
  judge(A, B, a, b) {
    const run = this.run, me = B === 0; this.judged = true; this.after = 0; const vs = `${fmtNum(b)} against ${fmtNum(a)}`;
    if (a <= 0 && b <= 0) { run.say('Nobody lands it', 'The other one sets the next trick'); this.iSet = !this.iSet; }
    else if (b >= a) { // beaten: now the other one sets the pace. Whoever set it gets nothing worse than that
      if (a <= 0) { this.letter(me ? 1 : 0); run.say(me ? `${this.name} fell and gets a letter` : 'You fell and get a letter', shown(me ? this.theirs : this.mine), me ? GOOD : BAD); } else run.say(me ? 'You beat it' : `${this.name} beats it`, vs, me ? GOOD : BAD);
      this.iSet = !this.iSet;
    } else { this.letter(me ? 0 : 1); run.say(me ? 'You get a letter' : `${this.name} gets a letter`, `${shown(me ? this.mine : this.theirs)}, ${vs}`, me ? BAD : GOOD); }
    run.beep(me === (b >= a) ? 'cheer' : 'low');
  }
  guide() { // straight for the big ramp
    const k = this.big; if (k) for (const r of this.run.racers) { const b = r.bot || (r === this.run.me ? this.run.autopilot() : null); if (b) b.mark = r.sim.s < k.s + k.len ? { s: k.s + k.len * .5, p: k.p + clamp(r.sim.p - k.p, -3, 3) } : null; }
  }
  show(out) { const o = this.run.racers[this.rival]; if (!this.mine0 && !this.done[1] && o.sim.oob <= 0) out.push({ k: 'beam', who: o, up: 2.8, r: .8 }); } // look there
  board() {
    const n = this.name, w = this.worth, run = this.run, b = { label: `Round ${this.round}${this.mine0 ? ', you set' : `, ${n} sets`}`, sub: '' };
    if (this.mine0) { b.big = w[0] > 0 ? fmtNum(w[0]) : this.done[0] ? '0' : 'Go big'; b.sub = !this.done[0] ? `Set a trick ${n} can't beat` : this.judged || w[0] <= 0 ? this.best[0] : `${n} has to beat it`; }
    else if (!this.done[1]) { b.big = 'Watch'; b.sub = `${n} goes first`; }
    else { if (!this.judged) b.label = 'Score to beat'; b.big = fmtNum(Math.max(0, w[1])); b.sub = this.best[1]; b.bar = w[1] > 0 ? clamp(w[0] / w[1]) : 1; b.hot = !this.judged && b.bar < 1; }
    b.rows = run.racers.map((r, i) => i ? { who: r.def, text: i < this.rival ? 'K E G' : i === this.rival ? shown(this.theirs) : 'waits', out: i < this.rival, mark: i === this.rival && !this.mine0 } : { who: r.def, text: shown(this.mine), me: true, mark: this.mine0 }); return b;
  }
}

// ---- Gate Rush: a slalom against the clock and against yourself ----
const HALF = 4.4, FINE = 2, ROOM = 40; // half a gate, seconds for a miss, metres it takes to change sides
/** Where the gates of a course stand. Not on a ramp or a rail, not where riders are still in the air, and not on the far side of a rail with no room to get there. */
export function placeGates(from, to) {
  const G = [], rnd = rng(31), at = (r, s) => lerp(r.p0, r.p1, clamp((s - r.s) / r.len)); let side = 1;
  const blocked = (s, p) => {
    if (M.kickers.some(k => s > k.s - 12 && s < k.s + k.len + 110 + 18 * k.h)) return true; // the flight, and time to steer after it
    for (const r of M.rails) {
      const end = r.s + r.len; if (s > r.s - 8 && s < end + 12 && Math.abs(p - at(r, s)) < HALF + 1.4) return true; const old = G.at(-1); if (!old || r.s > s || end < old.s) continue;
      const was = old.p - at(r, old.s); if (((p - at(r, s)) * was < 0 || Math.abs(was) < HALF + 1.4) && r.s - old.s < ROOM && s - end < ROOM) return true; // a rail inside the last gate has riders on both sides
    }
    return M.obstacles.some(o => Math.abs(o.s - s) < 5 && Math.abs(o.p - p) < HALF + 1.5);
  };
  for (let s = from + 85; s < to - 40;) {
    const W = M.widthAt(s), bend = wrapPi(M.headAt(s + 14) - M.headAt(s - 14)); let stands = false;
    if (M.pipeAt(s) < .1 && !M.pits.some(q => s > q.s - 35 && s < q.s + q.len + 25)) {
      const to = Math.abs(bend) > .25 ? Math.sign(bend) : side; // in a corner on the inside, else from side to side
      for (const k of [.42, .55, .3, .12, -.2, -.42]) { const p = to * k * W; if (blocked(s, p) || Math.abs(p) + HALF > W - .5) continue; G.push({ s, p }); side = -Math.sign(p); stands = true; break; }
    }
    s += stands ? 46 + rnd() * 14 : 8;
  }
  return G;
}
class GateRush {
  constructor(run) { this.run = run; this.gates = placeGates(run.ev.from, run.ev.to); this.runs = run.racers.map(() => ({ next: 0, missed: 0, streak: 0, at: [], ok: [] })); this.diff = 0; this.has = false; }
  step() {
    const run = this.run, G = this.gates;
    run.racers.forEach((x, i) => {
      const S = x.sim, r = this.runs[i];
      while (r.next < G.length && S.s >= G[r.next].s) {
        const ok = Math.abs(S.p - G[r.next].p) < HALF + .35 && S.oob <= 0; r.ok.push(ok); r.next++;
        if (ok) { r.streak++; S.fill(.03 + .006 * Math.min(r.streak, 10)); } else { r.streak = 0; r.missed++; } // the longer the row, the faster the Fuse fills
        r.at.push(run.st.time + FINE * r.missed); if (i) continue;
        if (ok) run.beep('pick', 1, Math.min(r.streak, 12)); else { run.beep('low', .8); run.say('Missed a gate', '+2 seconds', BAD); } if (ok && r.streak % 10 === 0) run.say(`${r.streak} in a row`, '', GOOD);
        const o = this.runs[1]; if (o && o.at.length >= r.at.length) { this.diff = r.at.at(-1) - o.at[r.at.length - 1]; this.has = true; }
      }
    });
  }
  close(r) { r.time += FINE * this.runs[0].missed; r.missed = this.runs[0].missed; }
  guide() {
    this.run.racers.forEach((x, i) => {
      const b = x.bot || (i ? null : this.run.autopilot()), r = this.runs[i]; if (!b) return; let g = this.gates[r.next]; const h = this.gates[r.next + 1]; if (g && h && g.s - x.sim.s < 6) g = h; b.mark = g ? { s: g.s, p: g.p } : null;
    });
  }
  show(out) { const me = this.runs[0], s = this.run.me.sim.s; this.gates.forEach((g, i) => { if (g.s > s - 60 && g.s < s + 420) out.push({ k: i < me.ok.length ? me.ok[i] ? 'gateDone' : 'gateMissed' : i % 2 ? 'gateLeft' : 'gateRight', s: g.s, p: g.p, i, half: HALF }); }); }
  board() {
    const me = this.runs[0], run = this.run, value = run.st.time + FINE * me.missed;
    return { label: run.taped ? 'Against your best run' : 'Against the gold run', big: this.has ? signed(this.diff) : '0.00', hot: this.has && this.diff > 0, value, score: fmtTime(value),
      sub: `Gate ${me.ok.length} of ${this.gates.length}${me.missed ? `, ${me.missed} missed, +${me.missed * 2} s` : me.streak > 2 ? `, ${me.streak} in a row` : ''}` };
  }
}

/** The board once the run is over: no more clock, only how it ended. */
export function ended(run, b) {
  const t = run.ev.type, r = run.result; return { ...b, label: t === 'spark' ? 'Distance' : t === 'gates' ? 'Your time' : 'Your place', big: t === 'spark' ? metres(r.score) : t === 'gates' ? fmtTime(r.time) : ['', '1st', '2nd', '3rd', '4th', '5th', '6th'][clamp(r.place, 1, 6)], sub: '', bar: undefined, hot: false,
    rows: b.rows?.map(x => ({ ...x, mark: false, ...(x.me && t !== 'copy' && r.place > 1 ? { out: true, text: 'out' } : null) })) };
}
const MODES = { spark: LastSpark, knock: Knockout, keg: PowderKeg, copy: Copycat, gates: GateRush };
/** null for events that need no rules of their own. */
export const makeMode = run => MODES[run.ev.type] ? new MODES[run.ev.type](run) : null;

// ---- A best run, kept as what the player held in every step ----
const byte = x => (Math.round(clamp(x, -1, 1) * 127) + 128) & 255;
export const packInput = I => (byte(I.steer) | byte(I.pitch) << 8 | (I.grabs & 15) << 16 | (I.jump ? 1 << 20 : 0) | (I.boost ? 1 << 21 : 0) | (I.drift ? 1 << 22 : 0) | (I.shove ? 1 << 23 : 0) | (I.reset ? 1 << 24 : 0)) >>> 0;
export function unpackInput(b, I) { I.steer = ((b & 255) - 128) / 127; I.pitch = ((b >> 8 & 255) - 128) / 127; I.grabs = b >> 16 & 15; I.jump = !!(b >> 20 & 1); I.boost = !!(b >> 21 & 1); I.drift = !!(b >> 22 & 1); I.shove = !!(b >> 23 & 1); I.reset = !!(b >> 24 & 1); I.nose = I.grind = undefined; return I; }
/** Most steps repeat the one before, so a run is kept as pairs: what was held, and for how many steps. */
export const squeeze = L => { const o = []; for (const x of L) if (o.length && o.at(-2) === x) o[o.length - 1]++; else o.push(x, 1); return o.map(n => n.toString(36)).join(' '); };
export const unsqueeze = t => { const o = [], a = t ? t.split(' ') : []; for (let i = 0; i < a.length; i += 2) { const v = parseInt(a[i], 36); for (let n = parseInt(a[i + 1], 36); n > 0; n--) o.push(v); } return o; };
