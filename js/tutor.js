// The Keg Run's tutorial: one short hill, over and over, and one thing at a time. Every step is passed by doing it.
import * as M from './mountain.js';
import * as C from './career.js';
import { Match, LAUNCH } from './brown.js';
import { HILL } from './tracks.js';
import { TUNE } from './sim.js';
import { clamp, wrapPi } from './util.js';

const GRAB = /Indy|Mute|Method|Stalefish/, FLIP = /Kickflip|Heelflip|Impossible|Shove-it/i;
/** t: title. d: what to do, with button pictures. more: why, only on the card. fuse: how full the Fuse is at least. on(T, event): 'ok' when done, or a hint what went wrong. each(T, dt): the same, every step of the clock. */
export const STEPS = [
  { id: 'start', t: 'Light the fuse', d: 'You stand on a powder keg. When the spark reaches it, it blows. Press {jump} just before that, while the spark is in the green.', more: 'Every race starts like this. In the green the blast throws you ahead. Too late and you get all of it.', kept: 'Press {jump} when the spark is in the green.' },
  { id: 'steer', t: 'Steer', d: 'Steer left and right with {lr}. Hold {up} to tuck and go faster, {down} to brake.', kept: 'Steer to both sides with {lr}.', each: (T, dt) => { const S = T.S, k = S.input.steer; if (S.mode === 'ground' && Math.abs(k) > .5) T.n[k > 0 ? 'r' : 'l'] = (T.n[k > 0 ? 'r' : 'l'] || 0) + dt; return T.n.l > .4 && T.n.r > .4 ? 'ok' : ''; } },
  { id: 'jump', t: 'A perfect jump', d: 'Ride up a ramp and hold {jump}. Let go right at the edge.', more: 'The closer to the edge, the higher you fly. High jumps leave time for tricks.', on: (T, e) => e.type === 'perfect' ? 'ok' : e.type === 'offramp' ? e.how === 'rolled' ? 'You rolled off. Hold {jump} on the ramp and let go at the edge' : e.how === 'early' ? 'Too early. Wait until the board is at the edge' : 'Close. Let go a little nearer to the edge' : '' },
  { id: 'kegs', t: 'The kegs', d: 'The small kegs over a ramp show the way of a perfect jump. They zigzag, so steer after them in the air with {lr}. Get {need} of the five in one jump.', more: 'Kegs fill your Fuse, bottom left. They are yours alone, nobody can take them.', need: 3, on: (T, e) => e.type !== 'landed' || !e.near ? '' : e.kegs >= T.need ? 'ok' : e.kegs ? `${e.kegs} of 5. Steer earlier, first one way, then back` : 'Jump right at the edge, from the middle of the ramp' },
  { id: 'grab', t: 'Grab the board', d: 'Jump, then hold {grabs} in the air. Let go before you land.', more: 'Tricks fill the Fuse, and the Fuse pays for speed and abilities. The same trick again gives less.', on: (T, e) => e.type === 'trick' && GRAB.test(e.name) ? 'ok' : e.type === 'crash' ? 'Let go of the board before you land' : '' },
  { id: 'flip', t: 'Flip tricks', d: 'Tap {drift} in the air. The board spins round under your feet.', table: [['{drift}', 'Kickflip'], ['{drift} + {right}', 'Heelflip'], ['{drift} + {up}', 'Impossible'], ['{drift} + {down}', 'Shove-it']], more: 'Hold {drift} longer and the board goes round again: double, triple. Different flips in one jump make a combo.', on: (T, e) => e.type === 'trick' && FLIP.test(e.name) ? 'ok' : e.type === 'crash' ? 'You landed before the board was back. Tap right after the jump' : e.type === 'landed' && e.air > 1.2 ? 'Tap {drift} while you are in the air' : '' },
  { id: 'combo', t: 'Two in one jump', d: 'Tap {drift} right after the jump, then hold {grabs} until just before you land.', more: 'Different tricks in one jump fill the Fuse much faster than one.', on: (T, e) => e.type === 'trick' && FLIP.test(e.name) && GRAB.test(e.name) ? 'ok' : e.type === 'trick' && FLIP.test(e.name) ? 'Flip done. Now grab as well, before you land' : e.type === 'trick' && GRAB.test(e.name) ? 'Grab done. Tap {drift} first, straight after the jump' : e.type === 'crash' ? 'Too late to land. Flip early, let go early' : '' },
  { id: 'boost', t: 'Boost', d: 'Press {boost} once. One of the three parts of the Fuse goes up in one hard push.', more: `Holding the button does nothing more, and the next boost needs ${Math.round(TUNE.jet.rest)} seconds. From a full Fuse it is a big boost, more than twice as long. It also gets you going again when a hit slows you down.`, fuse: .7, each: (T, dt) => (T.n.b = (T.n.b || 0) + (T.S.jet > 0 ? dt : 0)) > .9 ? 'ok' : '' },
  { id: 'use', t: 'Use an ability', d: 'The marker shows who your Snowball would hit. Throw it with {a1}.', more: 'The Fuse has three parts, and an ability costs one of them, only the Plunger costs two. In a match you carry up to two abilities, on {a1} and {a2}. After you use one, its box counts down until you can use it again. Whoever gets hit is safe for eight seconds.', fuse: .4, ahead: 38, each: T => T.me.tally.hits > T.hits0 ? 'ok' : '', on: (T, e) => e.type === 'missed' ? 'It missed. Throw again when they are on the snow' : '' },
  { id: 'dodge', t: 'Get out of the way', d: 'Now {who} throws at you. When the red box appears, jump with {jump} or swerve hard just before it lands.', more: 'The red box always says what is coming, from whom, and how to get away. The bar in it shows how long you have.', ahead: -32, each: (T, dt) => T.attack(dt), on: (T, e) => e.type === 'dodged' ? 'ok' : e.type === 'hurt' ? 'Got you. Move when the bar in the red box is almost empty' : '' },
];

export class Tutor {
  constructor(g) { this.g = g; }
  /** The hill, with one other rider on it. */
  open(i = 0, tries = 0) {
    const g = this.g, B = g.brown, me = g.rider(), o = C.RIDERS.find(d => d.id !== me.id); g.net.leave(); B.mine = 0; B.seats = [{ r: me.id }, { r: o.id, b: 1, k: .55, w: .95, y: .1, t: 0, s: 5 }];
    const m = B.m = new Match(6); m.d.kit = m.d.kit.map((_, k) => k < 2 ? [{ id: 'ball', lv: 1 }, null] : [null, null]); m.d.grid[0] = [2, 4, 0, 1, 3, 5]; m.d.fuse[0] = [5, 11, 23][tries % 3];
    this.i = i; this.tries = tries; this.on = true; this.up = false; if (!tries) this.say = ''; g.start({ id: 'brown', brown: true, tutor: this, type: 'race', course: HILL.id, zone: HILL.zone.id, name: HILL.name, from: HILL.from, to: HILL.to, goals: [], race: 0 });
  }
  get S() { return this.g.me.sim; } get me() { return this.g.me; } get step() { return STEPS[this.i]; } get who() { return this.g.racers[1]?.def.name || ''; }
  /** Everybody is on the line. On a second try the card has been read. */
  ready() { this.dummy = this.g.racers[1]; this.dummy.wait = 1e9; this.dummy.bot.dare = 0; const s = this.say; this.arm(); if (this.tries) { this.card = false; this.say = s; } }
  /** A new step: its own counters, and a card that waits until it has been read. */
  arm() { if (this.step?.fuse && this.S.meter < this.step.fuse) this.S.meter = this.step.fuse; this.n = {}; this.fails = 0; this.need = this.step?.need || 0; this.hits0 = this.me.tally.hits; this.aim = 3; this.say = ''; this.air = null; this.wait = this.i ? 1.15 : 0; this.card = true; }
  /** The card is up and time stands still. */
  show() { this.card = false; this.up = this.g.paused = true; this.g.ui.teachCard(this); }
  go() { this.up = false; this.held = true; this.g.brown.sq.held = true; this.g.paused = false; this.g.ui.hide(); this.g.ui.teach(this); }
  /** The button that closed the card is not a jump. */
  mute(I) { if (this.held && (I.jump || I.drift || I.boost)) I.jump = I.drift = I.boost = false; else this.held = false; }
  hint(t) { if (!t) return; this.say = t; if (++this.fails === 3 && this.need > 1) { this.need--; this.fails = 0; } this.g.ui.teach(this); }
  done() {
    const g = this.g; g.audio.fx('bank'); g.audio.fx('clean', .7); g.ui.call('Done', this.step.t, 'var(--mint)'); this.i++; if (this.step) { this.arm(); g.ui.teach(this, true); return; }
    this.on = false; g.ui.teach(null); const S = g.brown.save; S.taught = 1; for (const k of ['br-use', 'br-fuse', 'steer', 'grab', 'br-boost', 'pickup', 'br-bend', 'br-flip', 'br-out', 'brown']) C.save.seen[k] = 1; C.store(); g.audio.fx('cheer', 1.2); const ev = g.ev; setTimeout(() => { if (g.ev === ev && g.state === 'play') { g.attract(HILL); g.ui.taught(); } }, 1700);
  }
  result(r) { if (r === 'ok') this.done(); else this.hint(r); }
  /** The keg has gone up. */
  launched(how) {
    if (this.step?.id !== 'start') return; if (how === 'green' || how === 'near') return this.done(); const ev = this.g.ev, n = this.tries + 1;
    if (n >= 3) { this.g.ui.call('Good enough', 'You can try again at the start of every race'); this.i++; this.arm(); return; }
    this.say = how === 'none' ? 'Too early. Wait until the spark is in the green. Once more' : 'The keg got you. Jump just before the spark reaches it. Once more'; this.g.ui.teach(this); setTimeout(() => { if (this.g.ev === ev && this.g.state === 'play') this.open(0, n); }, 2100);
  }
  /** What a jump was like, in words of its own: how the rider left the ramp, and what came of it. */
  events(E) {
    const S = this.S, out = []; for (const e of E) {
      out.push(e); if (e.type === 'takeoff') { const k = M.kickers.find(k => S.s > k.s - 2 && S.s < k.s + k.len + 6 && Math.abs(S.p - k.p) < k.w / 2 + 1.5); this.air = { k, taken: new Set(S.taken), left: k ? k.s + k.len - S.s : 99, charge: e.charge, t: 0, perfect: false }; }
      if (e.type === 'perfect' && this.air) this.air.perfect = true;
      if ((e.type === 'land' || e.type === 'crash') && this.air) { const A = this.air, kegs = A.k?.sparks ? A.k.sparks.filter(i => S.taken.has(i) && !A.taken.has(i)).length : 0; this.air = null; out.push({ type: 'landed', kegs, near: !!A.k, air: A.t }); }
    }
    const A = this.air; if (A) { A.t += 1 / 120; if (A.k && !A.told && A.t > .3) { A.told = true; if (!A.perfect) out.push({ type: 'offramp', how: !A.charge ? 'rolled' : A.left > 6 ? 'early' : 'near' }); } }
    return out;
  }
  /** Every step of the clock, after the riders have moved. */
  tick(dt) {
    const g = this.g, S = this.S, D = this.dummy; if (!D) return; this.loop(S, D);
    if (this.on && this.step) {
      if (this.card) { if ((this.wait -= dt) <= 0 && (g.countT > 0 || S.mode === 'ground' && S.oob <= 0)) this.show(); }
      else if (g.countT <= 0) { const T = this.step, i = this.i; if (T.fuse && S.od <= 0 && S.meter < T.fuse && (this.refill = (this.refill || 0) + dt) > 1) S.meter = Math.min(T.fuse, S.meter + dt * .8); else if (S.meter >= (T.fuse || 0)) this.refill = 0; if (T.each) this.result(T.each(this, dt)); if (T.on && this.i === i) for (const e of this.events(S.events.filter(e => !e.seen))) { e.seen = true; if (this.i !== i) break; this.result(T.on(this, e)); } }
    }
    const want = this.step?.ahead ?? 60, gap = D.sim.s - S.s; D.pace = clamp(.95 + (want - gap) * .012, .45, 1.5); D.wait = 1e9; D.sim.fuseCap = .3;
    if (Math.abs(want - gap) > 130 || want < 0 && gap > -12) this.put(D, S.s + (want < 0 ? want : 95));
    if (S.hitCd > 2.5 && this.step?.id === 'dodge') S.hitCd = 2.5; if (this.step?.id === 'use' && D.sim.hitCd > 0 && this.me.tally.hits === this.hits0) { D.sim.hitCd = 0; this.me.cool[0] = Math.min(this.me.cool[0], 3); }
  }
  put(D, s) { const S = this.S; if (s < HILL.from + 4 || s > HILL.to + 90) return; D.sim.reset(s, clamp(S.p + (S.p > 0 ? -4 : 4), -9, 9), Math.max(18, S.speed)); D.pp.copy(D.sim.pos); D.pq.copy(D.sim.q); }
  /** The other rider throws a snowball every few seconds. */
  attack(dt) { const g = this.g, S = this.S, D = this.dummy; if (S.hitCd > 0 || S.mode !== 'ground' || g.items.shots.length || (this.aim -= dt) > 0) return ''; const gap = S.s - D.sim.s; if (gap < 14 || gap > 90 || S.s > HILL.to - 90) return ''; this.aim = 3.2; D.sim.meter = 1; D.sim.fuseCap = 1; D.cd = 0; D.cool = [0, 0]; D.sim.oob = 0; g.items.use(D, 0); return ''; }
  /** At the bottom it starts again at the top. */
  loop(S, D) {
    const g = this.g; if (S.s < HILL.to || S.mode !== 'ground' && S.s < HILL.to + 120) return; const c = S.combo, m = S.meter, od = S.od, gap = clamp(D.sim.s - S.s, -60, 90), v = Math.max(20, Math.min(30, S.speed));
    S.reset(HILL.from + 34, clamp(S.p, -8, 8), v); Object.assign(S, { combo: c, meter: m, od }); S.reps = {}; S.taken.clear(); this.air = null; D.sim.reset(Math.max(HILL.from + 6, HILL.from + 34 + gap), 4, v); g.items.shots.length = 0; g.fx.riders.forEach(r => { r.track.clear(); r.tr.forEach(t => t.clear()); }); for (const r of [g.me, D]) { r.pp.copy(r.sim.pos); r.pq.copy(r.sim.q); } g.flash = .5; g.snapCam();
  }
}
