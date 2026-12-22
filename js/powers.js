// Short Fuse: abilities bought with Fuse segments. Rules only, no rendering.
import { Vector3 } from 'three';
import * as M from './mountain.js';
import { TUNE } from './sim.js';
import { clamp } from './util.js';

export const SEG = 1 / 3; // one segment of the Fuse
export const POWERS = {
  ball: { name: 'Snowball', d: 'Locks on to the rider in front and always hits. They wobble, slow down and lose their combo.', blast: 'Three at once' },
  boost: { name: 'Superboost', d: 'A two-second rocket burst. Works in the air too.', blast: 'Knocks riders out of your way' },
  mine: { name: 'Powder Mine', d: 'Drops behind you and launches whoever crosses it. Hold jump to throw it ahead and ride over it yourself.', blast: 'A row of three' },
  spring: { name: 'Springboard', d: 'A huge jump from anywhere, even flat snow.', blast: 'Your landing shakes riders nearby' },
  hook: { name: 'Grapple', d: 'Hook the rider ahead and sling yourself past them.', blast: 'Swap places with them' },
  ice: { name: 'Ice Patch', d: 'Leaves a slick stretch behind you where nobody can turn.', blast: 'Covers the full width' },
  white: { name: 'Whiteout', d: 'Leaves a cloud of powder that blinds whoever rides into it.', blast: 'A wall of three clouds' },
  shove: { name: 'Shove', d: 'Knocks over a rider right next to you.', free: true },
};
export const FIRE = ['ball', 'boost', 'mine'];
/** The ability each rival always brings, so players learn who to watch. */
export const RIVAL = { rika: 'ball', dez: 'hook', moose: 'mine', zsofi: 'white', kofi: 'ball', ada: 'boost' };
const RANGE = 90, MY_RANGE = 160, ARM = 1, OWN_ARM = .7, MAX_MINES = 14;
const LAID = { mine: { R: 1.9, life: 40 }, ice: { R: 4.6, life: 22, warn: 'Ice ahead' }, white: { R: 4.8, life: 7, warn: 'Whiteout ahead' } }; // what can lie on the snow
const a = new Vector3(), g = {}, w = {};

export class Powers {
  /** racers: [{ sim, def, bot, kit }], me: the player's racer */
  constructor(racers, me, rnd = Math.random) {
    this.racers = racers; this.me = me; this.rnd = rnd; this.balls = []; this.mines = []; this.hooks = []; this.owed = []; this.meCd = 6; this.threat = null; this.id = 0;
    for (const r of racers) { const S = r.sim; S.short = true; S.canShell = S.shell = r === me ? r.reflex === 'shell' : r.def.id === 'ada'; S.cat = r === me && r.reflex === 'cat'; S.meter = r === me ? SEG : 0; r.wait = 4 + rnd() * 5; r.tally = { used: 0, hits: 0, taken: 0, blocked: 0 }; }
  }
  /** Upgraded abilities cost the player half a segment. */
  cost(S, id) { return S === this.me.sim && this.me.lv?.[id] > 1 ? SEG / 2 : SEG; }
  /** What pressing the button would do now: 'blast', 'ready' or '' when there isn't enough Fuse. */
  state(S, id) { if (POWERS[id].free) return S.shoveCd > 0 ? '' : 'ready'; if (S.od > 0 && S.blast) return 'blast'; const c = this.cost(S, id); return (S.od > 0 ? S.od > TUNE.litTime * c : S.meter >= c - .001) ? 'ready' : ''; }
  ahead(r) { const s = r.sim.s; return this.racers.filter(x => x !== r && !x.done && x.sim.oob <= 0 && x.sim.s > s + 4 && x.sim.s < s + (r === this.me ? MY_RANGE : RANGE)).sort((x, y) => x.sim.s - y.sim.s); }

  /** The rider the player's next snowball goes to: the nearest one ahead who is still standing. */
  target() { const L = this.ahead(this.me); return L.find(x => x.sim.mode !== 'crash') || L[0] || null; }

  use(r, id) {
    const S = r.sim; if (S.powerCd > 0 || S.oob > 0 || S.mode === 'crash') return false;
    const st = this.state(S, id); if (!st) { S.emit('nofuse'); return false; }
    const blast = st === 'blast', cost = this.cost(S, id); let goals; if (id === 'spring' && S.mode !== 'ground') { S.emit('nofuse'); return false; }
    if (id === 'ball' || id === 'hook') { goals = this.ahead(r); if (!goals.length) { S.emit('notarget'); return false; } if (r === this.me) { const t = this.target(); goals = [t, ...goals.filter(x => x !== t)]; } }
    if (blast) { if (!S.det) S.blast = false; } else if (S.od > 0) S.od -= TUNE.litTime * cost; else S.meter = Math.max(0, S.meter - cost);
    S.powerCd = blast && S.det ? 4 : .8; r.tally.used++; S.emit('power', { id, blast });
    if (id === 'boost') { S.rocket = 2; S.ram = blast; }
    if (id === 'ball') for (let i = 0; i < (blast ? 3 : 1); i++) this.throwBall(r, goals[i % goals.length], blast, i);
    if (LAID[id]) this.dropMines(r, blast, id);
    if (id === 'spring') { S.launch(15.5, 0); S.quake = blast; }
    if (id === 'hook') { this.hooks.push({ id: ++this.id, r, to: goals[0], blast, t: 0, T: r === this.me ? .12 : 1 }); if (goals[0] === this.me) this.meCd = this.loud ? 5 : 9; }
    return true;
  }
  throwBall(r, to, blast, i) {
    const S = r.sim, from = S.pos.clone(); from.y += 1.3; const d = from.distanceTo(to.sim.pos);
    this.balls.push({ id: ++this.id, r, to, blast, from, pos: from.clone(), aim: to.sim.pos.clone(), t: 0, T: clamp(d / 34, 1.15, 2.4) + i * .2, lock: blast ? .15 : .5, sure: r === this.me, h: 2 + d * .05 });
    if (to === this.me) this.meCd = this.loud ? 5 : 9;
  }
  dropMines(r, blast, kind = 'mine') {
    const S = r.sim, front = kind === 'mine' && S.input.jump, d = front ? clamp(S.speed * 1.05 + 5, 22, 52) : -4; let s = S.s + d, p0 = S.p; while (M.pitAt(s)) s -= 5;
    if (front) { const k = d / Math.max(S.speed, 1); M.toCourse(S.pos.x + S.vel.x * k, S.pos.z + S.vel.z * k, g); p0 = (S.p + g.p) / 2; } // between the line of the piste and the line being ridden
    const gap = kind === 'mine' ? 6 : 8.4; for (const o of blast ? [-gap, 0, gap] : [0]) {
      const W = M.widthAt(s) - 1.5, p = clamp(p0 + o, -W, W); M.toWorld(s, p, w); M.ground(w.x, w.z, g);
      this.mines.push({ id: ++this.id, kind, r, s, p, x: w.x, y: g.h, z: w.z, t: 0 });
    }
    while (this.mines.length > MAX_MINES) this.mines.shift();
  }
  hit(r, by) { this.onHit?.(r, by); by.tally.hits++; r.tally.taken++; if (r === this.me) this.payback(by); r.sim.grudge = null; if (by !== r) by.sim.addTrick('Bullseye', 300); }

  /** Reflexes that answer back: a snowball for whoever hit you, and a blast when you go down. */
  payback(by) { if (this.me.reflex === 'payback' && by !== this.me) { this.owed.push({ to: by, t: 1.1 }); this.me.sim.emit('payback'); } }
  crashed() { if (this.me.reflex === 'bang') { this.me.sim.emit('bang'); this.shake(9, 'Caught in the blast', true); } }
  /** Everyone within reach of the player loses their balance, or goes down. */
  shake(R, why, floor) { for (const x of this.racers) if (x !== this.me && !x.done && x.sim.pos.distanceTo(this.me.sim.pos) < R && x.sim.struck()) { if (floor) x.sim.crash(why); else x.sim.splat(); this.hit(x, this.me); } }
  /** The line goes tight. */
  pull(h) {
    const A = h.r.sim, B = h.to.sim, mine = h.r === this.me; if (A.mode === 'crash' || A.oob > 0 || B.oob > 0 || h.to.done) return;
    if (!mine && B.mode === 'air') { B.emit('dodged'); return; } if (mine) { B.hitCd = 0; B.immune = 0; }
    const sh = B.shell, got = B.struck(); if (!got && sh && !B.shell) h.to.tally.blocked++; if (!got && !mine) return;
    if (h.blast && got) { const s = A.s, p = A.p, v = A.speed; A.reset(B.s, B.p, Math.max(v, B.speed)); B.reset(s, p, v * .75); A.emit('swap'); }
    else { if (A.mode === 'ground') A.vel.setLength(Math.max(A.speed, Math.min(52, B.speed + 5))); A.rocket = 1.15; if (got) { B.vel.multiplyScalar(.74); B.emit('hooked'); } }
    if (got) this.hit(h.to, h.r);
  }

  /** The player's buttons. The second slot can hold the free shove. */
  player(r) { const I = r.sim.input; if (I.fire) { I.fire = false; this.use(r, r.kit[0]); } if (I.shove && r.kit[1] !== 'shove') { I.shove = false; this.use(r, r.kit[1]); } }
  /** Rivals keep Fuse back for their ability and wait for a sensible moment. */
  think(r, dt) {
    const S = r.sim, I = S.input, id = r.kit[0]; I.shove = false; r.wait -= dt;
    if (S.od <= 0) { r.burn = S.meter > (r.burn ? .38 : .8); I.boost = I.boost && r.burn; }
    if (r.wait > 0 || r.done || S.mode === 'crash' || !this.state(S, id) || this.rnd() > dt * .8) return;
    const near = id === 'ball' || id === 'hook' ? this.ahead(r)[0] : null, laid = !!LAID[id], mine = laid && this.racers.some(x => x !== r && !x.done && x.sim.s < S.s - 12 && x.sim.s > S.s - 60);
    if (id === 'hook' && (!near || near.sim.s - S.s < 9 || S.mode !== 'ground')) return;
    if ((id === 'ball' || id === 'hook') && (!near || near.sim.hitCd > 0 || near === this.me && this.meCd > 0)) return;
    if (laid && (!mine || S.mode !== 'ground' || I.jump)) return;
    if (id === 'boost' && (S.mode !== 'ground' || Math.abs(I.steer) > .25 || S.speed > 44 || M.pipeAt(S.s) > .3)) return;
    if (this.use(r, id)) r.wait = 5 + this.rnd() * 5;
  }

  step(dt) {
    this.meCd -= dt; const me = this.me.sim;
    if (me.mode === 'crash' && !this.down) this.crashed(); this.down = me.mode === 'crash';
    if (me.quake && me.mode === 'ground' && me.landT < .1) { me.quake = false; me.emit('quake'); this.shake(15); } if (me.mode === 'crash') me.quake = false;
    for (const o of this.owed) if ((o.t -= dt) <= 0 && !o.to.done) this.throwBall(this.me, o.to, false, 0); this.owed = this.owed.filter(o => o.t > 0);
    for (const h of this.hooks) { const was = h.t; h.t += dt; if (was < h.T && h.t >= h.T) this.pull(h); } this.hooks = this.hooks.filter(h => h.t < h.T + .3);
    for (const b of this.balls) {
      b.t += dt; const T = b.to.sim, left = b.T - b.t;
      // Aim at where the rider will be, then commit. After that, a carve or a jump gets out of the way.
      if (b.sure || left > b.lock) { b.aim.copy(T.pos).addScaledVector(T.vel, Math.max(0, left)); if (T.mode === 'air') b.aim.y -= TUNE.gAir * left * left / 2; b.aim.y = Math.max(b.aim.y, M.ground(b.aim.x, b.aim.z, g).h); }
      const k = clamp(b.t / b.T); b.pos.lerpVectors(b.from, a.copy(b.aim).setY(b.aim.y + 1), k); b.pos.y = Math.max(b.pos.y + Math.sin(k * Math.PI) * b.h, M.ground(b.pos.x, b.pos.z, g).h + .4);
      if (left > 0) continue;
      b.dead = true; const dx = T.pos.x - b.aim.x, dz = T.pos.z - b.aim.z;
      if (b.sure) { T.hitCd = 0; T.immune = 0; } // the player can't aim, so their throw never misses
      if (dx * dx + dz * dz < 4.4 && T.pos.y - b.aim.y < .95 && T.pos.y - b.aim.y > -1.7 && T.oob <= 0 && !b.to.done) { const sh = T.shell; if (T.struck()) { T.splat(); this.hit(b.to, b.r); } else if (sh && !T.shell) b.to.tally.blocked++; }
      else if (b.to === this.me) T.emit('dodged');
    }
    this.balls = this.balls.filter(b => !b.dead);
    for (const m of this.mines) {
      m.t += dt; if (m.t < .3) continue; const L = LAID[m.kind || 'mine']; if (m.t > L.life) { m.dead = true; continue; }
      for (const r of this.racers) {
        const S = r.sim, own = r === m.r, soft = L.warn; if (own && m.t < OWN_ARM) continue; const R = own ? 3.4 : L.R; if (soft && (own || S.mode === 'crash' || m.met?.has(r)) || !own && m.t < (soft ? .3 : ARM) || S.mode !== 'ground' || S.oob > 0 || Math.abs(S.s - m.s) > 6) continue;
        const dx = S.pos.x - m.x, dz = S.pos.z - m.z; if (dx * dx + dz * dz > R * R) continue;
        if (soft) { (m.met ||= new Set()).add(r); const sh = S.shell; if (S.struck()) { if (m.kind === 'ice') { S.slick = 1.7; S.vel.multiplyScalar(.9); S.emit('slick'); } else { S.blind = 2; S.vel.multiplyScalar(.88); S.emit('blind'); } this.hit(r, m.r); } else if (sh && !S.shell) r.tally.blocked++; continue; }
        m.dead = true; S.emit('mine', { x: m.x, y: m.y, z: m.z, own });
        if (own) S.launch(13 + 4 * S.charge, 0); else { const sh = S.shell; if (S.struck()) { S.launch(9.5, this.rnd() < .5 ? -4 : 4); this.hit(r, m.r); } else if (sh && !S.shell) r.tally.blocked++; }
        break;
      }
    }
    this.mines = this.mines.filter(m => !m.dead);
    for (const r of this.racers) {
      const S = r.sim; if (!(S.rocket > 0 && S.ram)) { r.warned = 0; continue; }
      if (r !== this.me) { const d = me.s - S.s; r.warned = d > -2 && d < 30 && Math.abs(me.p - S.p) < 6 ? (r.warned || 0) + dt : r.warned || 0; }
      for (const x of this.racers) if (x !== r && !x.done && x.sim.pos.distanceTo(S.pos) < 2.6 && (x !== this.me || r.warned > .8)) { const sh = x.sim.shell; if (x.sim.struck()) { x.sim.crash('Rammed'); this.hit(x, r); } else if (sh && !x.sim.shell) x.tally.blocked++; }
    }
    this.watch(me);
  }
  /** Find the next thing about to hit the player, so the screen can warn about it. */
  watch(S) {
    let t = null; const add = (key, kind, left, of, how) => { if (!t || left < t.left) t = { key, kind, left, of, how }; };
    if (!this.me.done && S.oob <= 0 && S.mode !== 'crash') {
      for (const b of this.balls) if (b.to === this.me) add('b' + b.id, 'Snowball', b.T - b.t, b.T, 'Carve or jump');
      if (S.mode === 'ground' && S.speed > 6) for (const m of this.mines) if (m.r !== this.me) {
        const ds = m.s - S.s, left = ds / S.speed; if (ds < 0 || left > 1.5) continue;
        const x = S.pos.x + S.vel.x * left - m.x, z = S.pos.z + S.vel.z * left - m.z; const L = LAID[m.kind || 'mine']; if (!m.met?.has(this.me) && x * x + z * z < (L.R + 3.3) ** 2) add('m' + m.id, L.warn || 'Mine ahead', left, 1.5, 'Steer around it or jump');
      }
      for (const h of this.hooks) if (h.to === this.me && h.t < h.T) add('h' + h.id, `${h.r.def.name} has hooked you`, h.T - h.t, h.T, 'Jump to snap the line');
      for (const r of this.racers) if (r.warned > 0 && r.sim.rocket > 0 && r.sim.s < S.s + 1) add('r' + r.def.id, `${r.def.name} is ramming`, r.sim.rocket, 2, 'Get off their line');
    }
    if (t && t.key !== this.last) S.emit('threat', { kind: t.kind }); this.last = t?.key || (this.balls.length ? this.last : null); this.threat = t;
  }
}
