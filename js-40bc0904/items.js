// Item races: gift boxes, what is inside them and what it does to people. Rules only: no drawing, no sound, no buttons.
// Everything that happens is either state on this object or an event on a rider, so the same rules can run on one machine for a room of players.
import { Vector3 } from 'three';
import * as M from './mountain.js';
import { TUNE } from './sim.js';
import { clamp } from './util.js';

// odds: how often each place in the race gets the item, from first to last. off: no longer in the boxes
export const ITEMS = {
  ball: { name: 'Snowball', d: 'Locks on to the rider ahead and knocks the speed out of them.', out: 'Carve or jump just before it lands', odds: [26, 26, 20, 16, 12, 10] },
  lax: { name: 'Laxative', d: 'You leave a brown trail for a few seconds. Then you get two to throw.', out: 'Steer around the trail', off: true, odds: [0, 0, 0, 0, 0, 0] },
  snow: { name: 'Yellow Snow', d: 'Drops a slick patch behind you. Whoever falls in stays yellow all race.', out: 'Steer around it or jump', odds: [30, 20, 12, 6, 4, 2] },
  stew: { name: 'Bean Stew', d: 'A fart-powered boost. The green cloud chokes whoever is close behind.', out: 'Swing out of the cloud', off: true, odds: [0, 0, 0, 0, 0, 0] },
  salami: { name: 'Frozen Salami', d: 'One swing, two metres of it. Sends everyone right next to you flying.', out: 'Keep your distance', odds: [0, 9, 14, 14, 10, 8] },
  plunger: { name: 'Plunger', d: 'Sticks to the rider ahead and drags you up to them.', out: 'Be in the air when it lands', odds: [0, 9, 14, 16, 14, 12] },
  loo: { name: 'Portaloo', d: 'Drops on the rider ahead, who slides on inside it, steering blind.', out: 'Swerve when the shadow gets small', odds: [0, 0, 8, 14, 14, 10] },
  slipper: { name: "Granny's Slipper", d: 'Flies to whoever is in the lead. You hear her coming.', out: 'Jump just before it lands', odds: [0, 0, 0, 6, 11, 13] },
  goat: { name: 'Angry Goat', d: 'Ride it for five seconds. It headbutts everyone in the way.', out: 'Get off its line', odds: [0, 0, 0, 0, 11, 17] },
  plough: { name: 'Runaway Snowplough', d: 'Thunders down the middle of the track ahead of you and throws everyone aside.', out: 'Get to the edge of the track', odds: [0, 0, 0, 0, 0, 8] },
};
/** Not in the boxes: what a laxative leaves you with. */
export const EXTRA = { poop: { name: 'Fresh One', d: 'Throw it at the rider ahead. It covers their view.', out: 'Carve or jump just before it lands' } };
export const itemOf = id => ITEMS[id] || EXTRA[id];

const REACH = 150, ROLL = 1.15, REFILL = 2.6, SAFE = 3.2; // metres you can aim, seconds a box spins, seconds until a box is back, seconds of peace after a hit
export const PATCH = { brown: { R: 1.35, life: 13 }, yellow: { R: 3.1, life: 30 }, cloud: { R: 2.9, life: 3.4 } };
const a = new Vector3(), g = {}, w = {};

export const DIRTY = 4.5; // seconds until the last lump has dropped off
const MARKS = ['goat', 'loo', 'smear', 'choke', 'dirty', 'slick', 'wobble', 'held']; // everything an item leaves on a rider. Yellow is not here: it lasts the race

export class Items {
  /** racers: [{ sim, def, bot }], me: the player on this machine. */
  constructor(racers, me, rnd = Math.random) {
    this.racers = racers; this.me = me; this.rnd = rnd; this.shots = []; this.patches = []; this.lines = []; this.loos = []; this.plough = null; this.ploughCd = 25; this.id = 0; this.threat = null; this.meCd = 0; this.time = 0;
    this.boxes = M.boxes.flatMap(b => b.ps.map(p => { M.toWorld(b.s, p, w); return { s: b.s, p, x: w.x, z: w.z, y: M.terrain(b.s, p), off: 0 }; }));
    for (const r of racers) { const S = r.sim; S.plain = S.short = true; S.canShell = S.shell = false; S.meter = 0; S.yellow = 0; this.clean(S); r.item = null; r.roll = 0; r.lax = 0; r.swing = 0; r.wait = 1; r.tally = { used: 0, hits: 0, taken: 0, boxes: 0 }; }
  }
  /** Back on the track after a fall: nothing sticks to a rider any more. */
  clean(S) { for (const k of MARKS) S[k] = 0; S.push.t = 0; }
  place(r) { return 1 + this.racers.filter(x => x !== r && (x.done ? !r.done || x.done < r.done : !r.done && x.sim.s > r.sim.s)).length; }
  leader() { return this.racers.filter(x => !x.done && !x.out).sort((x, y) => y.sim.s - x.sim.s)[0]; }
  ahead(r, reach = REACH) { const s = r.sim.s; return this.racers.filter(x => x !== r && !x.done && x.sim.oob <= 0 && x.sim.s > s + 2 && x.sim.s < s + reach).sort((x, y) => x.sim.s - y.sim.s); }
  /** Who the player's item would go for right now. */
  target(r = this.me, id = r.item?.id) { if (id === 'slipper') { const L = this.leader(); return L === r ? null : L; } if (!['ball', 'poop', 'plunger', 'loo'].includes(id)) return null; const L = this.ahead(r); return L.find(x => x.sim.mode !== 'crash') || L[0] || null; }

  /** Pick by place. With fewer riders the odds stretch, so last place is always last place. */
  draw(r) {
    const n = this.racers.length, k = n > 1 ? Math.round((this.place(r) - 1) / (n - 1) * 5) : 2, lead = this.leader(), gap = lead ? lead.sim.s - r.sim.s : 0;
    const L = Object.entries(ITEMS).map(([id, x]) => [id, x.odds[k] * (id === 'plough' && (gap < 90 || this.ploughCd > 0 || this.plough) || id === 'slipper' && gap < 40 || id === 'goat' && gap < 30 ? 0 : 1)]);
    let x = this.rnd() * L.reduce((s, q) => s + q[1], 0); for (const [id, o] of L) if ((x -= o) < 0) return id; return 'ball';
  }
  give(r, id, n = 1) { r.item = { id, n }; r.roll = 0; r.wait = .8 + this.rnd() * 3.5; r.sim.emit('gotItem', { id }); }

  /** A hit gets through unless the rider was hit a moment ago. */
  strike(x, by, how, told = false) {
    const S = x.sim; if (x.net && !told) return false; // another player's rider: their machine decides and tells us
    if (!told && S.goat > 0) { S.emit('shrug'); return false; } if (!told && (S.immune > 0 || S.hitCd > 0 || S.oob > 0 || S.mode === 'crash' || x.done)) return false;
    S.hitCd = SAFE; if (!told) this.onStrike?.(x, by, how); x.tally.taken++; if (by && by !== x) { by.tally.hits++; this.onHit?.(x, by); } S.push.t = 0; S.emit('hurt', { by: by?.def.name, me: by === this.me, how });
    const v = k => { if (x.net) return; if (S.mode === 'rail') S.railV *= k; else { S.vel.x *= k; S.vel.z *= k; } };
    if (how === 'ball') { S.wobble = .9; v(.72); } if (how === 'poop') { S.wobble = .8; v(.76); S.dirty = DIRTY; S.smear = 2.6; }
    if (how === 'brown') { S.slick = 1; S.wobble = .4; v(.84); S.dirty = DIRTY; } if (how === 'yellow') { S.slick = 1.3; v(.8); S.yellow = 1; } if (how === 'cloud') { S.choke = 1.4; v(.9); }
    if (how === 'loo') { S.held = 1.9; S.loo = 1.9; v(.86); }
    if (how === 'salami' || how === 'goat' || how === 'plough' || how === 'slipper') { if (!x.net) this.fling(S, how === 'slipper' ? 6 : 8.5); v(how === 'slipper' ? .55 : .78); }
    return true;
  }
  fling(S, up) { if (S.mode === 'rail') { S.rail = null; S.railCd = 1; } S.launch(up, this.rnd() < .5 ? -5 : 5); }

  /** Another player's rider used something. */
  replay(r, id, to) { r.item = { id, n: 1 }; this.use(r, { to }); }
  use(r, told = null) {
    const S = r.sim, it = r.item; if (!it || !told && (S.oob > 0 || S.mode === 'crash' || S.held > 0 || r.done)) return false;
    const id = it.id, to = told ? told.to : this.target(r, id); if (['ball', 'poop', 'plunger', 'loo', 'slipper'].includes(id) && !to) { S.emit('notarget'); return false; }
    if (--it.n <= 0) r.item = null; r.tally.used++; r.wait = .6 + this.rnd(); S.emit('useItem', { id }); if (!told) this.onUse?.(r, id, to);
    if (id === 'ball' || id === 'poop') this.shoot(r, to, id);
    if (id === 'slipper') this.shoot(r, to, id);
    if (id === 'lax') { r.trail = new Set(); r.lax = 4.2; r.drop = 0; S.push = { t: 4.2, a: 2.5, cap: 1.08 }; }
    if (id === 'snow') this.lay(r, 'yellow', 3.4);
    if (id === 'stew') { S.push = { t: 2.1, a: 16, cap: 1.34 }; r.gas = 2.1; r.drop = 0; }
    if (id === 'salami') { r.swing = .5; r.swung = false; }
    if (id === 'plunger') { this.lines.push({ id: ++this.id, r, to, t: 0, T: .55, on: false }); if (to === this.me) this.meCd = 6; }
    if (id === 'loo') { this.loos.push({ id: ++this.id, r, to, t: 0, T: 1.5, x: 0, y: 0, z: 0 }); if (to === this.me) this.meCd = 6; }
    if (id === 'goat') { S.goat = 5; S.push = { t: 5, a: 12, cap: 1.24 }; }
    if (id === 'plough') { this.plough = { r, s: S.s - 14, p: 0, t: 0, T: 9, v: 58, met: new Set([r]) }; this.ploughCd = 45; S.push = { t: 6, a: 11, cap: 1.22 }; }
    return true;
  }
  shoot(r, to, id) {
    const from = r.sim.pos.clone(); from.y += 1.3; const d = from.distanceTo(to.sim.pos), granny = id === 'slipper';
    this.shots.push({ id: ++this.id, kind: id, r, to, from, pos: from.clone(), aim: to.sim.pos.clone(), t: 0, T: granny ? clamp(d / 70, 2.8, 5) : clamp(d / 40, 1, 2.6), lock: granny ? 0 : .32, h: granny ? 9 + d * .03 : 1.6 + d * .045 }); if (to === this.me) this.meCd = 6;
  }
  lay(r, kind, back) {
    const S = r.sim; let s = S.s - back; if (S.oob > 0 || M.pitAt(s) || S.mode === 'rail') return null; M.toWorld(s, S.p, w); const m = { id: ++this.id, kind, r, s, p: S.p, x: w.x, y: M.ground(w.x, w.z, g).h, z: w.z, t: 0, met: kind === 'brown' ? r.trail : new Set() }; // one trail gets a rider only once
    this.patches.push(m); if (this.patches.length > (this.most || 60)) this.patches.shift(); return m;
  }

  player(r) { const I = r.sim.input; if (I.fire || I.shove) { I.fire = I.shove = false; this.use(r); } }
  /** Computer riders wait for a sensible moment, and don't gang up on the player. */
  think(r, dt) {
    if (r.net) return; const it = r.item, S = r.sim; if (r.bot) { if (S.goat > 0) { const x = this.ahead(r, 45)[0]; r.bot.hunt = x && x.sim.hitCd <= 0 ? x.sim : null; r.butts = true; } else if (r.butts) { r.butts = false; r.bot.hunt = null; } }
    if (!it || r.done || (r.wait -= dt) > 0 || S.mode === 'crash' || S.held > 0) return; const id = it.id, to = this.target(r, id), old = r.wait < -14;
    const near = this.racers.filter(x => x !== r && !x.done && x.sim.hitCd <= 0 && x.sim.immune <= 0 && x.sim.pos.distanceTo(S.pos) < 5).length, behind = this.racers.some(x => x !== r && !x.done && x.sim.s < S.s - 6 && x.sim.s > S.s - 70);
    const go = { ball: to && !(to.sim.hitCd > 0), poop: to && !(to.sim.hitCd > 0), slipper: to && !(to.sim.hitCd > 0), plunger: to && to.sim.s - S.s > 14 && S.mode === 'ground', loo: to && !(to.sim.hitCd > 0), lax: behind || old, snow: behind || old, stew: S.mode === 'ground' && Math.abs(S.input.steer) < .35, salami: near > 0, goat: S.mode === 'ground', plough: true }[id];
    if (!go && !old) return; if (to === this.me && this.meCd > 0 && ['ball', 'poop', 'loo', 'plunger', 'slipper'].includes(id)) return; if (this.rnd() < dt * 2.2 && !this.use(r) && old) r.item = null;
  }

  step(dt) {
    this.time += dt; this.meCd -= dt; this.ploughCd -= dt;
    for (const b of this.boxes) {
      if (b.off > 0) { b.off -= dt; continue; }
      for (const r of this.racers) { const S = r.sim; if (r.net || Math.abs(S.s - b.s) > 2.4 || S.oob > 0 || r.done) continue; const dx = S.pos.x - b.x, dz = S.pos.z - b.z; if (dx * dx + dz * dz > 3.6 || S.pos.y - b.y > 3.4) continue; b.off = REFILL; this.onBox?.(this.boxes.indexOf(b)); S.emit('box', { x: b.x, y: b.y, z: b.z, got: !r.item && !r.roll }); r.tally.boxes++; if (!r.item && !r.roll) r.roll = ROLL; break; }
    }
    for (const r of this.racers) {
      const S = r.sim; if (r.roll > 0 && (r.roll -= dt) <= 0) this.give(r, this.draw(r));
      for (const k of ['goat', 'loo', 'smear', 'choke', 'dirty']) if (S[k] > 0) S[k] = Math.max(0, S[k] - dt); if (S.mode === 'crash' && S.dirty > 1.2) S.dirty = 1.2; // rolling through the snow takes it off
      if (S.oob > 0) r.off = true; else if (r.off) { r.off = false; this.clean(S); r.lax = r.gas = r.swing = 0; } if (S.choke > 0 && S.mode === 'ground') S.vel.multiplyScalar(1 - .1 * dt);
      if (r.lax > 0) { r.lax -= dt; if ((r.drop -= dt) <= 0) { r.drop = .2; if (S.mode === 'ground') this.lay(r, 'brown', 1.6); } if (r.lax <= 0 && !r.done) this.give(r, 'poop', 2); }
      if (r.gas > 0) { r.gas -= dt; if ((r.drop -= dt) <= 0) { r.drop = .22; this.lay(r, 'cloud', 2); } }
      if (r.swing > 0) { r.swing -= dt; if (r.swing < .3 && !r.swung) { r.swung = true; let n = 0; for (const x of this.racers) if (x !== r && x.sim.pos.distanceTo(S.pos) < 6.4 && this.strike(x, r, 'salami')) n++; S.emit('slap', { n }); } }
      if (S.goat > 0) for (const x of this.racers) if (x !== r && x.sim.pos.distanceTo(S.pos) < 3.3) this.strike(x, r, 'goat');
    }
    this.fly(dt); this.pull(dt); this.drop(dt); this.drive(dt); this.floor(dt); this.watch(this.me);
  }
  fly(dt) {
    for (const b of this.shots) {
      b.t += dt; const T = b.to.sim, left = b.T - b.t, granny = b.kind === 'slipper';
      if (left > b.lock) { b.aim.copy(T.pos).addScaledVector(T.vel, Math.max(0, left)); if (T.mode === 'air' && !granny) b.aim.y -= TUNE.gAir * left * left / 2; b.aim.y = Math.max(b.aim.y, M.ground(b.aim.x, b.aim.z, g).h); }
      const k = clamp(b.t / b.T); b.pos.lerpVectors(b.from, a.copy(b.aim).setY(b.aim.y + 1), k); b.pos.y = Math.max(b.pos.y + Math.sin(k * Math.PI) * b.h, M.ground(b.pos.x, b.pos.z, g).h + .4); if (left > 0) continue;
      b.dead = true; const dx = T.pos.x - b.aim.x, dz = T.pos.z - b.aim.z, high = T.pos.y - M.ground(T.pos.x, T.pos.z, g).h;
      const hit = granny ? !(T.mode === 'air' && high > .7 && T.airT < .75) : dx * dx + dz * dz < 4.6 && high < 1.3; // she only misses someone who has just jumped
      if (!(hit && this.strike(b.to, b.r, b.kind)) && !hit) T.emit('dodged');
    }
    this.shots = this.shots.filter(b => !b.dead);
  }
  pull(dt) {
    for (const h of this.lines) {
      const A = h.r.sim, B = h.to.sim; h.t += dt; if (h.t < h.T) continue;
      if (!h.on) { h.on = true; if (B.mode === 'air' && B.airT < 1.2) { B.emit('dodged'); h.dead = true; continue; } if (!(B.goat > 0) && !(B.hitCd > 0)) { B.emit('hurt', { by: h.r.def.name, me: h.r === this.me, how: 'plunger' }); h.to.tally.taken++; h.r.tally.hits++; this.onHit?.(h.to, h.r); h.drag = true; } A.push = { t: 2.3, a: 14, cap: 1.32 }; }
      if (h.drag && B.mode === 'ground') B.vel.multiplyScalar(1 - .13 * dt); if (h.t > h.T + 2.3 || A.s > B.s - 2 || A.mode === 'crash' || h.to.done || B.oob > 0) { h.dead = true; A.push.t = Math.min(A.push.t, .5); }
    }
    this.lines = this.lines.filter(h => !h.dead);
  }
  drop(dt) {
    for (const o of this.loos) {
      o.t += dt; const T = o.to.sim, left = o.T - o.t; if (left > .34) { o.x = T.pos.x + T.vel.x * left; o.z = T.pos.z + T.vel.z * left; } o.ground = M.ground(o.x, o.z, g).h; o.y = o.ground + Math.max(0, left / o.T) ** 2 * 32; if (left > 0) continue;
      o.dead = true; const dx = T.pos.x - o.x, dz = T.pos.z - o.z; if (dx * dx + dz * dz < 6 && this.strike(o.to, o.r, 'loo')) continue; if (dx * dx + dz * dz >= 6) T.emit('dodged'); T.emit('crumble', { x: o.x, y: o.ground, z: o.z });
    }
    this.loos = this.loos.filter(o => !o.dead);
  }
  drive(dt) {
    const o = this.plough; if (!o) return; o.t += dt; o.s += o.v * dt; if (o.t > o.T || o.s > M.LENGTH) { this.plough = null; return; }
    M.toWorld(o.s, o.p, o); o.y = M.pitAt(o.s) ? M.baseY(o.s) : M.ground(o.x, o.z, g).h; for (const x of this.racers) if (!o.met.has(x) && Math.abs(x.sim.s - o.s) < 5 && Math.abs(x.sim.p - o.p) < 4.6 && x.sim.pos.y - o.y < 5) { o.met.add(x); this.strike(x, o.r, 'plough'); }
  }
  floor(dt) {
    for (const m of this.patches) {
      m.t += dt; const L = PATCH[m.kind]; if (m.t > L.life) { m.dead = true; continue; } if (m.t < .25) continue;
      for (const r of this.racers) { const S = r.sim; if (Math.abs(S.s - m.s) > 5 || m.met.has(r) || r === m.r && m.t < 5 || S.mode === 'crash' || m.kind !== 'cloud' && S.mode !== 'ground') continue; const dx = S.pos.x - m.x, dz = S.pos.z - m.z, R = L.R * (m.kind === 'cloud' ? Math.min(1, .4 + m.t) : 1); if (dx * dx + dz * dz > R * R || S.pos.y - m.y > 3) continue; m.met.add(r); this.strike(r, m.r, m.kind); }
    }
    this.patches = this.patches.filter(m => !m.dead);
  }
  /** The next thing about to hit the player, and how to get out of it. */
  watch(R) {
    let t = null; const S = R.sim, add = (key, kind, left, of, how) => { if (!t || left < t.left) t = { key, kind, left, of, how }; };
    if (!R.done && S.oob <= 0 && S.mode !== 'crash') {
      for (const b of this.shots) if (b.to === R) add('s' + b.id, b.kind === 'slipper' ? "Granny's slipper" : b.kind === 'poop' ? 'Something brown is coming' : 'Snowball', b.T - b.t, b.T, itemOf(b.kind).out);
      for (const h of this.lines) if (h.to === R && !h.on) add('h' + h.id, 'Plunger', h.T - h.t, h.T, 'Jump'); for (const o of this.loos) if (o.to === R) add('l' + o.id, 'Portaloo above you', o.T - o.t, o.T, 'Swerve');
      const o = this.plough; if (o && o.r !== R) { const left = (S.s - o.s) / Math.max(5, o.v - S.speed); if (left > -.1 && left < 3.2) add('plough', 'Snowplough behind you', left, 3.2, 'Get to the edge'); }
      if (S.mode === 'ground' && S.speed > 6) for (const m of this.patches) if (m.r !== R && m.kind !== 'cloud' && !m.met.has(R)) { const left = (m.s - S.s) / S.speed; if (left < 0 || left > 1.3) continue; const x = S.pos.x + S.vel.x * left - m.x, z = S.pos.z + S.vel.z * left - m.z; if (x * x + z * z < (PATCH[m.kind].R + 1.4) ** 2) add('p' + (m.kind === 'brown' ? 'b' + m.r.def.id : m.id), m.kind === 'brown' ? 'Brown trail' : 'Yellow snow', left, 1.3, 'Steer around it'); }
    }
    if (t && t.key !== this.last) S.emit('threat', { kind: t.kind }); this.last = t?.key || null; this.threat = t;
  }
}
