// Cinder Run's abilities: a third of the Fuse pays for one, and with a full Fuse the next one is the big version.
// Everybody has all of them, each on its own button. Rules only: powerView.js draws what `balls`, `mines` and `hooks` hold.
import { Vector3 } from 'three';
import * as M from './mountain.js';
import { clamp, rng, wrapPi } from './util.js';

/** Name, big version, what a rider reads who got hit by it, what it pays the one who did it, icon. */
export const ARMS = {
  boost: { name: 'Superboost', big: 'Battering ram', hit: 'Rammed', trick: 'Ram', color: '#ff5a1f' },
  spring: { name: 'Springboard', big: 'Earthshaker', hit: 'Shaken off your feet', trick: 'Earthshaker', color: '#ffd23d' },
  ball: { name: 'Snowball', big: 'Three snowballs', hit: 'Snowball', trick: 'Bullseye', color: '#8fe6ff' },
  hook: { name: 'Grapple', big: 'Switcheroo', hit: 'Hooked', trick: 'Hooked', color: '#ff3d9a' },
  mine: { name: 'Mine', big: 'Minefield', hit: 'Mine', trick: 'Gotcha', color: '#ff4a2e' },
  ice: { name: 'Black ice', big: 'Ice sheet', hit: 'Black ice', trick: 'Slippery', color: '#4fb4ff' },
  white: { name: 'Whiteout', big: 'Blizzard', hit: 'Whiteout', trick: 'Snow blind', color: '#e8f4ff' },
};
export const COST = 1 / 3;
/** Buttons as bits, for input.powers. Drop leaves a mine, ice or a white cloud behind, one after the other. */
export const BIT = { boost: 1, spring: 2, ball: 4, hook: 8, drop: 16 };
const DROPS = ['mine', 'ice', 'white'], ALL = Object.keys(ARMS), LIKES = { rika: 'ball', dez: 'hook', moose: 'mine', zsofi: 'white', kofi: 'ice', ada: 'boost' };
const MINE_R = 1.9, ICE_R = 4.6, WHITE_R = 4.8, REACH_ME = 160, REACH = 90, v = new Vector3(), g = {};

export class Arsenal {
  constructor(racers, me, seed, demo) {
    this.racers = racers; this.me = me; this.demo = demo; this.rnd = rng(seed); this.balls = []; this.mines = []; this.hooks = []; this.meCd = 6; this.threat = null; this.over = false; this.used = this.landed = 0;
    for (const r of racers) r.arms = { cd: 0, think: 4 + this.rnd() * 5, ram: 0, held: 0, drop: 0, quake: false, likes: LIKES[r.def.id] || 'ball' };
  }
  nextDrop(r) { return DROPS[r.arms.drop]; }
  /** The nearest rider ahead, between `from` and `reach` metres. */
  front(r, reach, from) { let best = null; for (const o of this.racers) { const d = o.sim.s - r.sim.s; if (o === r || o.sim.oob > 0 || d < from || d > reach) continue; reach = d; best = o; } return best; }
  back(r, reach) { let best = null; for (const o of this.racers) { const d = r.sim.s - o.sim.s; if (o === r || o.sim.oob > 0 || d < 6 || d > reach) continue; reach = d; best = o; } return best; }
  reach(r) { return r === this.me ? REACH_ME : REACH; }
  /** The rider the player's throw would go to. */
  target() { return this.me.sim.meter >= COST ? this.front(this.me, REACH_ME, 3) : null; }
  use(r, w) {
    const S = r.sim, k = r.arms; if (this.over || k.cd > 0 || S.oob > 0 || S.mode === 'crash') return false;
    const big = S.meter >= 1, reach = this.reach(r), to = this.front(r, reach, w === 'hook' ? 7 : 3), poor = S.meter < COST - 1e-6;
    if (poor || (w === 'hook' && !to) || (w === 'spring' && S.mode !== 'ground')) { S.emit('armDry', { id: w, poor }); k.cd = .3; return false; }
    S.meter = Math.max(0, S.meter - (big ? 2 : 1) * COST); k.cd = .8; this.used++; S.emit('arm', { id: w, big });
    if (w === 'boost') { S.rocket = big ? 2.7 : 2; if (big) k.ram = 2.7; }
    else if (w === 'spring') { S.launch(big ? 19 : 15.5, 0); k.quake = big; }
    else if (w === 'ball') this.throwAt(r, to, big, reach);
    else if (w === 'hook') this.hooks.push({ r, to, t: 0, out: r === this.me ? .14 : 1, big, tight: false }); // time to jump out of the way
    else { this.lay(r, w, big); k.drop = (DROPS.indexOf(w) + 1) % 3; }
    return true;
  }
  throwAt(r, to, big, reach) {
    const S = r.sim; let at = to;
    for (let n = 0; n < (big ? 3 : 1); n++) {
      const pos = S.pos.clone().setY(S.pos.y + 1.5), aim = new Vector3(); if (at) aim.copy(at.sim.pos); else { M.toWorld(S.s + 60, clamp(S.p, -8, 8), aim); aim.y = M.terrain(S.s + 60, S.p); }
      this.balls.push({ r, to: at, pos, from: pos.clone(), aim, t: 0, T: clamp(aim.distanceTo(pos) / 34, 1, 2.4) + n * .22, locked: false, blast: big });
      if (!at) continue; let near = reach, next = null; // the big one spreads over the next riders ahead
      for (const o of this.racers) { const d = o.sim.s - at.sim.s; if (o !== r && o !== at && o.sim.oob <= 0 && d > 0 && d < near) { near = d; next = o; } } at = next || at;
    }
  }
  /** Leave something on the snow behind the rider. A mine goes ahead instead while jump is held: riding over your own is as good as a ramp. */
  lay(r, w, big) {
    const S = r.sim, ahead = w === 'mine' && r === this.me && S.input.jump, ds = ahead ? clamp(S.speed * 1.05 + 5, 22, 52) : -5, row = w === 'mine' && big && !ahead ? 1 : 0;
    for (let n = -row; n <= row; n++) {
      const s = clamp(S.s + ds, 5, M.LENGTH - 5), W = M.widthAt(s) - 1; if (M.pitAt(s)) continue; M.toWorld(s, clamp(S.p + n * 6, -W, W), v);
      this.mines.push({ kind: w, r, x: v.x, y: M.ground(v.x, v.z, g).h, z: v.z, R: w === 'mine' ? MINE_R * (ahead ? 1.8 : 1) : (w === 'ice' ? ICE_R : WHITE_R) * (big ? 1.8 : 1), t: 0, life: w === 'mine' ? 40 : w === 'ice' ? 22 : 7, own: ahead ? 0 : 1.5 });
    }
    while (this.mines.length > 14) this.mines.shift();
  }
  /** The rider behind it scores, and the one who got hit reads who it was. */
  hit(by, at, w) {
    this.landed++; at.sim.emit('armHit', { id: w, by: by.def.name, self: by === at }); if (by === at) return; if (at === this.me) this.meCd = 9;
    if (by.sim.mode !== 'crash' && by.sim.oob <= 0) by.sim.addTrick(ARMS[w].trick, 300); by.sim.emit('armDid', { id: w, who: at.def.name }); this.onHit?.(at, by);
  }
  shake(r, reach, w, high, mess) { for (const o of this.racers) if (o !== r && o.sim.pos.distanceTo(r.sim.pos) <= reach && o.sim.struck()) { o.sim.launch(high, mess, .8); this.hit(r, o, w); } }
  step(dt) {
    this.meCd -= dt;
    for (const r of this.racers) {
      const S = r.sim, k = r.arms; k.cd -= dt; k.ram -= dt;
      if (r !== this.me || this.demo) this.decide(r, dt);
      else { const P = S.input.powers || 0, hit = P & ~k.held; k.held = P; if (hit) this.use(r, hit & 1 ? 'boost' : hit & 2 ? 'spring' : hit & 4 ? 'ball' : hit & 8 ? 'hook' : this.nextDrop(r)); }
      if (k.ram > 0) this.shake(r, 2.7, 'boost', 6, 4);
      if (k.quake && S.mode === 'ground' && S.landT < .1) { k.quake = false; S.emit('quake'); this.shake(r, 15, 'spring', 5, 2.5); }
      if (S.mode === 'crash' || S.oob > 0) { k.quake = false; k.ram = 0; }
    }
    this.stepBalls(dt); this.stepTraps(dt); this.stepHooks(dt);
    const c = this.demo ? null : this.coming(this.me), w = this.threat; this.threat = !c ? null : w?.key === c.id ? { ...w, left: c.t } : { key: c.id, kind: { ball: 'Snowball', hook: 'Grapple', boost: 'Battering ram', mine: 'Mine ahead', ice: 'Ice ahead' }[c.id], how: { ball: 'Swerve just before it lands', hook: 'Jump now', boost: 'Get out of the way', mine: 'Steer round it, or jump', ice: 'Steer round it, or jump' }[c.id], left: c.t, of: c.t }; if (c && w?.key !== c.id) this.me.sim.emit('threat', {});
  }
  stepBalls(dt) {
    for (const b of this.balls) {
      b.t += dt; const left = b.T - b.t;
      if (b.to && !b.locked) { const o = b.to.sim; b.aim.copy(o.pos).setY(o.pos.y + .7); if (o.oob <= 0) b.aim.addScaledVector(o.vel, Math.max(0, left)); if (left < (b.r === this.me ? .12 : .5)) b.locked = true; } // leads the target, and from here on it can be dodged
      const t = clamp(b.t / b.T); b.pos.lerpVectors(b.from, b.aim, t); b.pos.y += (2 + b.T * 2.4) * 4 * t * (1 - t);
    }
    this.balls = this.balls.filter(b => {
      if (b.t < b.T) return true;
      for (const o of this.racers) { const S = o.sim; if (o === b.r || v.copy(S.pos).setY(S.pos.y + .7).distanceTo(b.aim) > 2.1 || !S.struck()) continue; S.splat(); this.hit(b.r, o, 'ball'); return false; }
      if (b.to === this.me) this.me.sim.emit('dodged'); return false;
    });
  }
  stepTraps(dt) {
    this.mines = this.mines.filter(t => {
      t.t += dt; if (t.t > t.life) return false;
      for (const o of this.racers) {
        const S = o.sim, high = S.pos.y - t.y; if (t.t < (o === t.r ? t.own : .15) || S.mode === 'crash' || S.oob > 0 || S.mode === 'rail') continue;
        if (Math.hypot(S.pos.x - t.x, S.pos.z - t.z) > t.R || high > (t.kind === 'white' ? 3.5 : t.kind === 'mine' ? 1.3 : .5) || high < -2.5) continue;
        if (o === t.r) { if (t.kind !== 'mine') continue; S.launch(15, 0); S.emit('mine', { x: t.x, y: t.y, z: t.z, own: true }); this.hit(o, o, 'mine'); return false; } // nobody slips on their own ice
        if (!S.struck()) continue;
        if (t.kind === 'mine') { S.launch(9.5, 4, .78); S.emit('mine', { x: t.x, y: t.y, z: t.z }); this.hit(t.r, o, 'mine'); return false; }
        if (t.kind === 'ice') { S.slick = 1.7; S.vel.multiplyScalar(.9); } else { S.blind = 2; S.vel.multiplyScalar(.88); } this.hit(t.r, o, t.kind);
      }
      return true;
    });
  }
  stepHooks(dt) {
    this.hooks = this.hooks.filter(h => {
      h.t += dt; const a = h.r.sim, b = h.to.sim;
      if (!h.tight && h.t >= h.out) {
        // A jump at the last moment snaps the line of a rival
        const away = h.r !== this.me && b.mode === 'air' && b.airT < .9; if (away || a.mode === 'crash' || a.oob > 0 || !b.struck()) { if (away && h.to === this.me) b.emit('dodged'); return false; }
        h.tight = true; if (h.big) this.swap(a, b);
        else {
          const V = Math.max(a.speed, Math.min(54, b.speed + 6)); if (a.mode === 'rail') a.railV = V; else a.vel.setLength(V); a.rocket = Math.max(a.rocket, 1.15);
          if (b.mode === 'rail') b.railV *= .74; else b.vel.multiplyScalar(.74);
        }
        this.hit(h.r, h.to, 'hook');
      }
      return !(h.tight && (h.t > h.out + .7 || a.s > b.s - 3));
    });
  }
  /** Trade places. Both keep their combos. */
  swap(a, b) { const at = [a.s, a.p, b.s, b.p], va = Math.max(a.speed, 24), vb = Math.max(b.speed, 20), ca = a.combo, cb = b.combo; a.reset(at[2], at[3], Math.max(va, vb)); b.reset(at[0], at[1], vb * .9); a.combo = ca; b.combo = cb; a.emit('swap'); b.emit('swap'); }
  /** What a computer rider does with the Fuse: mostly the thing they like best, when it makes sense. */
  decide(r, dt) {
    const k = r.arms, S = r.sim; if ((k.think -= dt) > 0 || S.meter < COST || S.mode === 'crash' || S.oob > 0) return; k.think = .5;
    const w = this.rnd() < .55 ? k.likes : ALL[Math.floor(this.rnd() * ALL.length)], leave = o => o === this.me && this.meCd > 0, snow = S.mode === 'ground';
    let bend = 0; for (let d = 10; d < 70; d += 10) bend = Math.max(bend, Math.abs(wrapPi(M.headAt(S.s + d) - M.headAt(S.s)))); let good = false, o;
    if (w === 'boost') good = snow && bend < .5; else if (w === 'spring') good = snow && bend < .4 && !M.sectionAt(S.s + 30).tunnel && this.rnd() < .4;
    else if (w === 'ball') { o = this.front(r, REACH, 6); good = o && !leave(o); } else if (w === 'hook') { o = this.front(r, REACH, 12); good = o && !leave(o) && snow; } else { o = this.back(r, 60); good = o && !leave(o) && snow; }
    if (good && this.use(r, w)) k.think = 6 + this.rnd() * 6;
  }
  /** What is on its way to this rider, and in how many seconds. */
  coming(r) {
    const S = r.sim; let w = null; const add = (id, t) => { if (!w || t < w.t) w = { id, t }; };
    for (const b of this.balls) if (b.to === r && b.r !== r) add('ball', b.T - b.t); for (const h of this.hooks) if (h.to === r && !h.tight) add('hook', h.out - h.t);
    for (const o of this.racers) { const d = S.s - o.sim.s; if (o !== r && o.arms.ram > 0 && d > 0 && d < 30) add('boost', d / 14); }
    const V = Math.max(8, Math.hypot(S.vel.x, S.vel.z));
    for (const t of this.mines) { if (t.r === r || t.kind === 'white') continue; const dx = t.x - S.pos.x, dz = t.z - S.pos.z, along = (dx * S.vel.x + dz * S.vel.z) / V; if (along > 0 && along < V * 1.3 && Math.abs(dx * S.vel.z - dz * S.vel.x) / V < t.R + 1) add(t.kind, along / V); }
    return w;
  }
}
