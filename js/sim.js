// Riding, air, rails, tricks and scoring for one rider. Knows nothing about rendering or input devices.
import { Vector3, Quaternion, Matrix4 } from 'three';
import * as M from './mountain.js';
import { clamp, lerp, damp, wrapPi, TAU } from './util.js';

export const TUNE = {
  gGround: 18, gAir: 18,
  drag: .0047, tuckDrag: .0037, roll: .45, brake: 15,
  boostPush: 7.5, boostUse: .17,
  popBase: 3, popCharge: 5,
  softCap: 42, capDrag: .035, // extra drag above this speed keeps the ride readable
  airAssist: .55,              // how strongly long airs bend back over the course, rad/s
  stick: .06,
  comboTime: 2.6,
  litTime: 15,        // a full Fuse burns this long: free boost, signature tricks unlocked
  litBoost: 2,        // a lit Fuse burns this much faster while boosting: speed now, or signature tricks
  tier2: 4, tier3: 9, // charges earned from signature tricks: Hot from 4, Detonation at 9
  detTime: 60,
  meterPer: 1 / 9000,
  // Balancing on rails and in butters: calm for `grace` seconds, then the pull and the gusts grow over `build` seconds
  balance: { grace: 1, build: 9, pull0: 1.2, pull1: 10, gust: 4.6, push: 8, damp: 2.6 },
};
export const GRABS = ['Indy', 'Mute', 'Method', 'Stalefish'];
const COMBO_GRAB = { 3: 'Rocket', 5: 'Nosegrab', 9: 'Crail', 6: 'Tailgrab', 10: 'Roast Beef', 12: 'Seatbelt' };
export const SUPERS = ['Propeller', 'Comet', 'Six String', 'Sawblade', 'Handstand', 'Boomerang'];
// 50-50, then one grind per grab button: L1, R1, L2, R2
export const GRINDS = ['50-50', 'Nosepress', 'Tailpress', 'Boardslide', 'Bluntslide'];
const SUPER_T = 1.15, SUPER_PICK = .16; // seconds a signature trick takes, and how long a second grab can still change it

const UP = new Vector3(0, 1, 0);
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion(), m1 = new Matrix4();
const g1 = {}, w1 = {}, r1 = {};

/** Rotation whose up is `up` and whose -Z looks along `f`. */
export function basis(up, f, out) {
  const z = v3.copy(f).negate().addScaledVector(up, f.dot(up)).normalize();
  const x = v4.crossVectors(up, z).normalize();
  z.crossVectors(x, up);
  return out.setFromRotationMatrix(m1.makeBasis(x, up, z));
}
export const newInput = () => ({ steer: 0, pitch: 0, jump: false, boost: false, grabs: 0, shove: false, fire: false, reset: false });

export class RiderSim {
  constructor(stats) {
    this.stats = stats; // each 0..10: speed, edge, air, spin, guts
    this.pos = new Vector3(); this.vel = new Vector3(); this.q = new Quaternion();
    this.f = new Vector3(0, 0, -1); this.n = new Vector3(0, 1, 0);
    this.airRight = new Vector3(1, 0, 0);
    this.input = newInput(); this.events = []; this.power = 1;
    this.reset(20, 0);
    this.score = 0; this.meter = 0; this.od = 0; this.charges = 0; this.det = 0; this.taken = new Set();
    this.short = false; this.shell = false; this.blast = false; this.ram = false; this.rocket = 0; this.wobble = 0; this.hitCd = 0; this.powerCd = 0; // used by the Short Fuse abilities
    this.gear = {}; this.mo = 0; this.straightT = 0; this.slick = 0; this.blind = 0; this.cat = false; this.quake = false; // gear and abilities of a Short Fuse run
    this.plain = false; this.push = { t: 0, a: 0, cap: 1 }; this.held = 0; this.padHit = null; // item races: no tricks, no Fuse
    this.bestTrick = { name: '', pts: 0 }; this.bestAir = 0; this.topSpeed = 0; this.crashes = 0; this.maxCombo = 0;
  }
  reset(s, p, speed = 0) {
    M.toWorld(s, p, this.pos); this.pos.y = M.terrain(s, p);
    const h = M.headAt(s); this.f.set(Math.sin(h), 0, -Math.cos(h));
    M.normalAt(this.pos.x, this.pos.z, null, this.n);
    this.f.addScaledVector(this.n, -this.f.dot(this.n)).normalize();
    this.vel.copy(this.f).multiplyScalar(speed);
    basis(this.n, this.f, this.q);
    this.s = s; this.p = p; this.mode = 'ground'; this.switch = false; this.ramp = null;
    this.charge = 0; this.windS = 0; this.windF = 0; this.airT = 0; this.ttl = 0; this.tick = 0;
    this.wSpin = 0; this.wFlip = 0; this.lean = 0; this.rail = null; this.railCd = 0; this.railCd2 = 0; this.bal = 0; this.balV = 0; this.balT = 0; this.bumped = null; this.crashT = 0;
    this.combo = { items: [], base: 0, t: 0 }; this.grabNow = 0; this.boosting = false; this.press = 0; this.pressT = 0; this.pressPts = 0;
    this.super = null; this.canPress = true; this.hang = null; this.clearAir(); this.route = null; this.strip = 0; this.oob = 0; this.shoveCd = 0; this.shoveT = 0; this.immune = 1.2; this.landT = 9; this.reps = this.reps || {};
  }
  emit(type, data) { this.events.push({ type, ...data }); }
  get speed() { return this.vel.length(); }
  get yaw() { return Math.atan2(this.f.x, -this.f.z); }
  get mult() { return Math.min(10, 1 + Math.max(0, this.combo.items.length - 1) * .5); }

  // ---- scoring ----
  addTrick(name, pts) {
    if (this.plain) return;
    const n = this.reps[name] = (this.reps[name] || 0) + 1;
    pts = Math.round(pts * Math.max(.35, Math.pow(.86, n - 1)) / 10) * 10;
    const c = this.combo;
    c.items.push(name); c.base += pts; c.t = TUNE.comboTime * (1 + (this.gear?.combo || 0));
    if (pts > this.bestTrick.pts) this.bestTrick = { name, pts };
    this.fill(pts * Math.sqrt(this.mult) * TUNE.meterPer);
    this.emit('trick', { name, pts, mult: this.mult });
  }
  fill(x) {
    if (this.od > 0 || this.plain) return;
    this.meter = Math.min(this.fuseCap || 1, this.meter + x * (this.fillRate || 1));
    if (this.meter >= 1) { this.od = TUNE.litTime; this.blast = true; this.emit('overdrive'); }
  }
  bank() {
    const c = this.combo; if (!c.items.length) return;
    const total = Math.round(c.base * this.mult / 10) * 10;
    this.score += total; this.maxCombo = Math.max(this.maxCombo, total);
    this.emit('bank', { total, n: c.items.length, mult: this.mult });
    this.combo = { items: [], base: 0, t: 0 };
  }

  // ---- one fixed step ----
  step(dt) {
    const I = this.input; this.tick++;
    this.railCd -= dt; this.railCd2 -= dt; this.shoveCd -= dt; this.shoveT -= dt; this.immune -= dt; this.landT += dt; this.hitCd -= dt; this.powerCd -= dt;
    if (this.det > 0) { this.det -= dt; this.od = Math.max(this.od, .5); if (this.det <= 0) { this.det = 0; this.od = 0; this.meter = .5; this.charges = TUNE.tier2; this.emit('detEnd'); } }
    else if (this.od > 0) { this.od -= dt * (this.boosting && this.rocket <= 0 ? TUNE.litBoost : 1); if (this.od <= 0) { this.od = 0; this.blast = false; this.meter = this.short ? 1 / 3 : .3; this.emit('odEnd'); } }
    if (this.oob > 0) { this.oob -= dt; this.vel.y -= TUNE.gAir * dt; this.pos.addScaledVector(this.vel, dt); if (this.oob <= 0) { if (this.clear && !this.clear(this.spot().s)) { this.oob = .1; this.vel.set(0, 0, 0); } else this.respawn(); } return; }
    if (I.reset && this.mode !== 'crash') { I.reset = false; this.fall('Reset'); return; }
    // A direction held since before the jump (tucking, carving) must be let go before it spins or flips the rider
    if (this.oldS && Math.sign(I.steer) !== this.oldS) this.oldS = 0;
    if (this.oldF && Math.sign(I.pitch) !== this.oldF) this.oldF = 0;
    if (this.oldS && this.mode === 'air' && this.airT > .4) this.oldS = 0;
    if (this.slick > 0) { this.slick -= dt; if (this.mode === 'ground') I.steer *= .1; }
    if (this.blind > 0) { this.blind -= dt; if (!this.player) { I.steer = Math.sin(this.blind * 5 + this.p) * .55; I.pitch = -.35; I.boost = false; I.jump = false; } }
    if (this.wobble > 0) { this.wobble -= dt; I.steer = clamp(I.steer * .35 + Math.sin(this.wobble * 17) * .8, -1, 1); }
    if (this.held > 0) { this.held -= dt; I.steer = 0; I.pitch = 0; I.jump = false; this.charge = 0; }
    if (this.plain) { I.grabs = 0; I.boost = false; this.windS = this.windF = 0; this.oldS = this.oldF = 9; } // the stick never spins or flips the rider here
    this.aS = this.oldS ? 0 : I.steer; this.aF = this.oldF ? 0 : I.pitch;
    this.boosting = false;
    if (this.mode === 'ground') this.ground(dt, I);
    else if (this.mode === 'air') this.air(dt, I);
    else if (this.mode === 'rail') this.grind(dt, I);
    else this.tumble(dt, I);
    if (this.plain && this.mode === 'air') this.drift(dt, I.steer);
    if (this.rocket > 0) this.burn(dt); if (this.strip > 0) this.strip -= dt; if (this.push.t > 0) this.shoved(dt); if (M.pads.length) this.onPad(); if (M.course.tubes) this.inTube();
    this.follow(dt);
    const c = this.combo;
    if (c.items.length && this.mode === 'ground' && !this.press) { c.t -= dt; if (c.t <= 0) this.bank(); }
    this.topSpeed = Math.max(this.topSpeed, this.mode === 'crash' ? 0 : this.speed);
    if (this.oob <= 0 && this.mode !== 'rail') this.bounds();
    this.collect();
  }

  ground(dt, I) {
    const st = this.stats, v = this.vel, n = this.n, f = this.f;
    M.ground(this.pos.x, this.pos.z, g1); this.s = g1.s; this.p = g1.p;
    // Carry heading and speed over the curve of the snow instead of losing them to it
    M.normalAt(this.pos.x, this.pos.z, g1.ramp, v1);
    q1.setFromUnitVectors(n, v1); f.applyQuaternion(q1);
    const sp0 = v.length(), bite = -v.dot(v1);
    v.addScaledVector(v1, bite);
    if (bite < sp0 * .35) v.setLength(Math.max(sp0 - Math.max(0, bite - 3) * .1, .01));
    n.copy(v1); f.addScaledVector(n, -f.dot(n)).normalize();
    this.ramp = g1.ramp;

    let sp = v.length();
    const ice = this.slick > 0 ? 1 : M.iceAt(this.s), wall = 1 - n.y;
    // Steering turns the board about the snow normal
    const hold = I.jump ? .5 : 1, brake = I.jump ? 0 : Math.max(0, -I.pitch), tuck = I.jump ? .5 : Math.max(0, I.pitch);
    const lean0 = this.lean; this.lean = damp(this.lean, I.steer * hold, 16, dt);
    let rate = lerp(2.5, 1.12, clamp(sp / 42)) * (.86 + st.edge * .034) * (1 - ice * .22) * (1 + brake * .55) * (1 - tuck * .22);
    let turn = this.lean * rate * (this.press ? .4 : 1); // in a butter the stick is mostly for balance
    // A held carve settles across the hill instead of turning back up it
    const across = wrapPi(this.yaw - M.headAt(this.s)); if (sp > 9 && across * turn > 0 && M.pipeAt(this.s) < .5) turn *= clamp((1.3 - Math.abs(across)) / .35);
    if (Math.abs(I.steer) < .1 && wall < .25 && sp > 6) turn += clamp(wrapPi(M.headAt(this.s) - this.yaw), -.6, .6) * .55;
    // Setting the edge swings the nose at once, so the first tenth of a second already does something
    const set = this.lean - lean0; if (set * I.steer > 0) turn += set / dt * .12;
    f.applyAxisAngle(n, -turn * dt);

    // Slope, drag, boost
    v1.set(0, -TUNE.gGround, 0).addScaledVector(n, TUNE.gGround * n.y);
    v.addScaledVector(v1, dt * (g1.ramp && v1.dot(v) < 0 ? .3 : 1)); // ramps launch, they don't stall
    if (sp < 13) { // slow boards drift to the fall line
      v2.copy(v1).normalize(); const k = (1 - sp / 13) * v1.length() / 9 * dt * (Math.abs(I.steer) > .2 ? .5 : 1.8);
      f.addScaledVector(v2, k).addScaledVector(n, -f.dot(n)).normalize();
    }
    const G = this.gear; this.mo = brake > .2 ? 0 : Math.min(1, this.mo + dt / 14); this.straightT = Math.abs(I.steer) < .15 ? Math.min(1, this.straightT + dt / .8) : 0;
    const geared = this.gearTop = 1 + (G.top || 0) + (G.mo || 0) * this.mo + (G.straight || 0) * this.straightT;
    const top = (1 + (st.speed - 5) * .014) * this.power * geared;
    const free = this.od > 0 || this.freeBoost;
    if (I.boost && (free || this.meter > .01)) {
      this.boosting = true; if (!free) this.meter = Math.max(0, this.meter - TUNE.boostUse * dt);
      v.addScaledVector(f, TUNE.boostPush * dt * ((free ? 1.12 : 1) * (this.charges >= TUNE.tier2 ? 1.12 : 1)));
    }
    if (this.strip > 0) v.addScaledVector(f, 11 * dt);
    let vf = v.dot(f);
    if (vf < -1.5) { f.negate(); vf = -vf; this.switch = !this.switch; }
    v2.copy(v).addScaledVector(f, -vf); // sideways slip
    const slip = v2.length(), grip = (8 + st.edge * .5) * (1 - ice * .62);
    v2.multiplyScalar(Math.exp(-grip * dt));
    const keep = Math.sqrt(Math.max(0, vf * vf + .8 * (slip * slip - v2.lengthSq())));
    vf = keep;
    const k = lerp(TUNE.drag, TUNE.tuckDrag, tuck) / (top * top);
    vf -= (k * vf * vf + TUNE.roll + brake * TUNE.brake * clamp(vf / 12) + Math.abs(this.lean) * (.6 - st.edge * .03) + (this.press ? 2 : 0)) * dt;
    vf -= this.over(vf) * dt;
    if (!brake) vf += 6.5 * Math.max(0, 1 - vf / 27) * dt; // skating and pumping: quick to get going, no help at speed
    v.copy(f).multiplyScalar(Math.max(vf, 0)).add(v2);
    this.slip = slip;

    // Butters keep a combo breathing between jumps
    if (I.grabs && !I.jump) {
      const kind = I.grabs & 5 ? 1 : -1;
      if (!this.press && this.canPress && !this.pressLock) { this.press = kind; this.pressT = 0; this.poise(this.lean * .25); }
      if (this.press) { this.pressT += dt; if (this.sway(dt, I.steer, 1.3)) { this.press = 0; this.canPress = false; this.pressLock = true; this.topple(false); v.multiplyScalar(.86); } }
    } else { this.pressLock = false; }
    if (this.press && (!I.grabs || this.pressLock)) this.endPress();
    if (this.pressLock) this.press = 0;

    // Ollie: hold to load, release to pop
    if (I.jump) {
      if (!this.charge) this.hold(I);
      this.charge = Math.min(1, this.charge + dt * 1.9);
      this.windS = damp(this.windS, this.oldS ? 0 : I.steer, 4, dt); this.windF = damp(this.windF, this.oldF ? 0 : I.pitch, 4, dt);
    } else if (this.charge > 0) {
      const near = this.ramp ? (this.ramp.s + this.ramp.len - this.s) / Math.max(sp, 1) : 9, perfect = near < .11 && this.charge > .5;
      const pop = this.popFor(this.charge) * (perfect ? 1.14 : 1); if (perfect) this.nailed();
      // Pop is mostly up, so a kicker adds height rather than throwing riders backwards
      v2.copy(n).lerp(UP, this.ramp ? .6 : .25).normalize();
      if (M.pipeAt(this.s) > .5 && wall > .4) v2.copy(UP);
      v.addScaledVector(v2, pop); this.pos.y += .06;
      this.takeoff(this.windS, this.windF, this.charge); return;
    }

    // Move and decide whether the board still touches
    const ox = this.pos.x, oz = this.pos.z;
    if (this.plain && !this.route) this.herd(dt);
    this.pos.addScaledVector(v, dt);
    M.ground(this.pos.x, this.pos.z, g1);
    if (this.rampSide(g1, ox, oz)) return;
    const gap = this.pos.y - g1.h; sp = v.length();
    if (gap < TUNE.stick * (sp * dt) ** 2 * (1 + tuck) + .002) this.pos.y = g1.h;
    else {
      // Still winding up at the lip: a slightly late release counts, and holding on still gives a smaller pop
      const late = this.charge > .15 && I.jump ? { c: this.charge, s: this.windS, f: this.windF, t: 0, ramp: !!this.ramp } : null;
      this.takeoff(0, 0, 0); this.hang = late; return;
    }
    basis(n, f, q2); this.q.slerp(q2, 1 - Math.exp(-16 * dt));
    this.railSide();
    this.hitThings();
  }
  /** Side routes: speed strips push, and riding a route from its gate to its end counts as a trick. */
  follow(dt) {
    let R = this.route;
    if (!R) { const r = M.routeAt(this.s, this.p); if (!r || this.mode === 'crash' || this.s < r.s0 + 26 || this.s > r.s0 + 70) return; R = this.route = { r, off: 0, hit: -1 }; this.emit('route', { r }); }
    const r = R.r, d = Math.abs(this.p - M.routeP(r, this.s));
    if (this.s > r.s1 - 6) { this.route = null; this.emit('routeEnd', { r, ok: true }); this.addTrick(r.name, 700); this.fill(.1); return; }
    R.off = d > r.w + 2.6 ? R.off + dt : 0; if (R.off > .5 || this.oob > 0) { this.route = null; this.emit('routeEnd', { r, ok: false }); return; }
    if (this.mode !== 'ground') return; const i = r.strips.findIndex(q => this.s > q && this.s < q + 9); if (i < 0 || i === R.hit || d > 2.6) return;
    R.hit = i; this.strip = 1; this.emit('strip');
  }
  /** Item races: steer a little in the air instead of spinning. */
  drift(dt, x) {
    if (this.magnet > this.tick - 4) return; const v = this.vel, h = M.headAt(this.s), off = wrapPi(Math.atan2(v.x, -v.z) - h); if (x * off > .55) return;
    const a = x * .75 * dt, c = Math.cos(a), s = Math.sin(a), vx = v.x; v.x = vx * c - v.z * s; v.z = vx * s + v.z * c;
  }
  /** Item races: far up the bank the board turns back toward the track by itself. */
  herd(dt) {
    const over = Math.abs(this.p) - M.widthAt(this.s) - 5; if (over < 0 || M.routeAt(this.s, this.p, 5)) return; const off = wrapPi(this.yaw - M.headAt(this.s)) * Math.sign(this.p); if (off < -.5) return;
    const a = -Math.sign(this.p) * clamp(over / 9) * 2.4 * dt, c = Math.cos(a), s = Math.sin(a), v = this.vel, f = this.f, x = v.x, y = f.x; v.x = x * c - v.z * s; v.z = x * s + v.z * c; f.x = y * c - f.z * s; f.z = y * s + f.z * c;
  }
  /** Something other than the slope is driving the rider: { t seconds, a push, cap how far past normal top speed }. */
  shoved(dt) {
    const P = this.push; P.t -= dt; if (this.mode === 'crash') { P.t = 0; return; } if (this.mode === 'rail') { this.railV += P.a * .7 * dt; return; }
    if (this.mode === 'ground') v2.copy(this.f); else v2.set(this.vel.x, 0, this.vel.z).normalize(); this.vel.addScaledVector(v2, P.a * dt);
  }
  /** Boost pads on the snow. */
  onPad() {
    if (this.mode !== 'ground') return; const q = M.pads.find(q => this.s > q.s && this.s < q.s + 8 && Math.abs(this.p - q.p) < q.w / 2 + .5);
    if (!q) { this.padHit = null; return; } if (q === this.padHit) return; this.padHit = q; this.strip = 1.3; this.vel.addScaledVector(this.f, 5); this.emit('strip', { pad: true });
  }
  /** Underground: the walls and the roof keep riders in. */
  inTube() {
    const r = M.tubeAt(this.s, this.p); this.under = r; if (!r) return; const mid = M.routeP(r, this.s), d = this.p - mid, over = Math.abs(d) - r.w;
    if (over > 0) { const h = M.headAt(this.s), nx = Math.cos(h) * -Math.sign(d), nz = Math.sin(h) * -Math.sign(d), out = -(this.vel.x * nx + this.vel.z * nz); this.pos.x += nx * over; this.pos.z += nz * over; if (out > 0) { this.vel.x += nx * out * 1.15; this.vel.z += nz * out * 1.15; } }
    const y = M.terrain(this.s, mid) + M.TUBE - 2.1; if (this.pos.y > y) { this.pos.y = y; this.vel.y = Math.min(this.vel.y, 0); }
  }
  /** Superboost: a short rocket burn that works on snow, rails and in the air. */
  burn(dt) {
    this.rocket -= dt; if (this.mode === 'crash') { this.rocket = 0; return; } this.boosting = true;
    if (this.mode === 'rail') { this.railV += 11 * dt; return; }
    if (this.mode === 'ground') v2.copy(this.f); else v2.set(this.vel.x, 0, this.vel.z).normalize();
    this.vel.addScaledVector(v2, 17 * dt);
  }
  /** Something is about to hit this rider. True when it gets through. */
  struck() {
    if (this.hitCd > 0 || this.immune > 0 || this.oob > 0 || this.mode === 'crash') return false;
    if (this.shell) { this.shell = false; this.hitCd = 1.5; this.emit('shellBreak'); return false; }
    this.hitCd = 4; return true;
  }
  dropCombo() { this.combo = { items: [], base: 0, t: 0 }; this.press = 0; }
  splat() { if (this.gear.tough) { this.wobble = .35; this.emit('shrug'); return; } this.dropCombo(); this.wobble = 1; this.rocket = 0; if (this.mode === 'rail') this.railV *= .75; else { this.vel.x *= .72; this.vel.z *= .72; } this.emit('splat'); }
  /** Thrown into the air by a mine. `mess` is unwanted rotation for whoever didn't plant it. */
  launch(up, mess) {
    if (mess) { this.dropCombo(); this.vel.multiplyScalar(.78); } else if (this.press) this.endPress();
    this.vel.y = Math.max(this.vel.y, 0) + up; this.pos.y += .1; this.takeoff(0, 0, 0); if (mess) { this.wFlip = mess; this.wSpin = mess * .6; } this.emit('launch', { own: !mess });
  }
  popFor(c) { return TUNE.popBase + TUNE.popCharge * c * (.82 + this.stats.air * .036); }
  nailed() { this.vel.addScaledVector(this.f, 2); this.emit('perfect'); }
  latePop(dt, I) {
    const h = this.hang; h.t += dt; if (I.jump && h.t < .2) return; this.hang = null;
    const perfect = !I.jump && h.ramp && h.t < .11 && h.c > .5, k = Math.min(1, h.c * 1.4); this.vel.y += this.popFor(h.c) * (I.jump ? .55 : perfect ? 1.14 : .92); if (perfect) this.nailed();
    this.wSpin += h.s * (3 + this.stats.spin * .3) * k; this.wFlip += h.f * (2 + this.stats.spin * .2) * k; this.pred(); this.emit('takeoff', { t: this.ttl, charge: h.c });
  }
  over(v) { const o = v - TUNE.softCap * Math.max(1, this.power) * (this.gearTop || 1) * (this.push.t > 0 ? this.push.cap : this.rocket > 0 ? 1.36 : this.strip > 0 ? 1.2 : this.boosting ? 1.1 : 1); return o > 0 ? Math.min(30, TUNE.capDrag * o * o + o * .25) : 0; }
  hold(I) { if (this.fresh) return; this.oldS = Math.abs(I.steer) > .2 ? Math.sign(I.steer) : 0; this.oldF = Math.abs(I.pitch) > .2 ? Math.sign(I.pitch) : 0; }
  endPress() {
    if (this.press && this.pressT > .25) this.addTrick(this.press > 0 ? 'Nose Butter' : 'Tail Butter', 90 + this.pressT * 160);
    if (this.press) this.canPress = false; // one butter per landing, so a combo needs the next jump or rail
    this.press = 0; this.pressT = 0;
  }
  /** Riding into the side of a ramp slides you along it. */
  rampSide(g, ox, oz) {
    if (!g.ramp || g.ramp === this.ramp || M.rampRise(g.ramp, g.s) < .8 || this.pos.y > g.h - .8) return false;
    const h = M.headAt(g.s), sd = Math.sign(g.p - g.ramp.p) || 1;
    v2.set(Math.cos(h), 0, Math.sin(h));
    const inw = this.vel.dot(v2) * sd;
    if (inw < 0) this.vel.addScaledVector(v2, -inw * sd * 1.2);
    this.pos.x = ox; this.pos.z = oz; this.pos.addScaledVector(v2, sd * .15);
    this.f.copy(this.vel).addScaledVector(this.n, -this.vel.dot(this.n)).normalize();
    return true;
  }

  clearAir() { this.hang = null; this.spin = 0; this.flip = 0; this.grabTime = 0; this.grabName = ''; this.tweak = 0; this.airSupers = []; this.airT = 0; }
  takeoff(ws, wf, charge) {
    if (this.press) this.endPress();
    if (!charge && !this.rail) this.hold(this.input);
    this.mode = 'air'; this.clearAir(); this.charge = 0; this.super = null;
    const st = this.stats;
    this.wSpin = ws * (3 + st.spin * .3) * Math.min(1, charge * 1.4); this.wFlip = wf * (2 + st.spin * .2) * Math.min(1, charge * 1.4);
    this.windS = this.windF = 0;
    const h = Math.hypot(this.vel.x, this.vel.z);
    if (h > 1) this.airRight.set(-this.vel.z / h, 0, this.vel.x / h);
    this.inPipe = 0;
    if (M.pipeAt(this.s) > .5 && Math.abs(this.p) > 11.5) {
      // Come back down onto the wall, not onto the deck
      const a = M.headAt(this.s), sd = Math.sign(this.p); v2.set(Math.cos(a), 0, Math.sin(a));
      this.vel.addScaledVector(v2, -this.vel.dot(v2) - sd * 1.5); this.inPipe = sd;
      this.airRight.set(Math.cos(a), 0, Math.sin(a));
    }
    this.pred(); this.emit('takeoff', { t: this.ttl, charge });
  }
  /** Seconds until touchdown on the current arc. */
  pred() {
    let x = this.pos.x, y = this.pos.y, z = this.pos.z, vy = this.vel.y; const h = .07;
    let t = 0;
    for (; t < 6; t += h) {
      vy -= TUNE.gAir * h; x += this.vel.x * h; y += vy * h; z += this.vel.z * h;
      M.ground(x, z, r1); if (y <= r1.h) break;
    }
    this.ttl = t; this.landX = x; this.landZ = z; this.landRamp = r1.ramp; this.landS = r1.s; this.landP = r1.p;
  }

  air(dt, I) {
    const st = this.stats, v = this.vel; if (this.hang) this.latePop(dt, I);
    this.airT += dt; v.y -= TUNE.gAir * dt;
    this.pos.addScaledVector(v, dt);
    const hs = Math.hypot(v.x, v.z);
    if (hs > TUNE.softCap) { const k = 1 - this.over(hs) * .6 * dt / hs; v.x *= k; v.z *= k; }
    this.airGuide(dt, hs);
    if (this.tick % 5 === 0) this.pred(); else this.ttl = Math.max(0, this.ttl - dt);

    this.signatureTrick(dt, I);

    // Grabs
    this.grabNow = this.super ? 0 : I.grabs;
    if (this.grabNow) {
      this.grabTime += dt; this.grabName = this.nameGrab(I.grabs); if (I.boost) this.tweak += dt;
    }

    // Rotation. Letting go near the snow lets the rider spot the landing.
    const maxS = 5.6 + st.spin * .34, maxF = 4.1 + st.spin * .24, acc = 13 + st.spin;
    const wS = this.aS * maxS, wF = this.aF * maxF, near = this.ttl < .55;
    const busy = Math.abs(this.aS) > .2 || Math.abs(this.aF) > .2;
    if (Math.abs(this.aS) > .2) this.wSpin += clamp(wS - this.wSpin, -acc * dt, acc * dt); else this.wSpin *= Math.exp(-(near ? 9 : 1.7) * dt);
    if (Math.abs(this.aF) > .2) this.wFlip += clamp(wF - this.wFlip, -acc * .8 * dt, acc * .8 * dt); else this.wFlip *= Math.exp(-(near ? 9 : 1.9) * dt);
    this.spin += this.wSpin * dt; this.flip += this.wFlip * dt;
    q1.setFromAxisAngle(this.airRight, -this.wFlip * dt); q2.setFromAxisAngle(UP, -this.wSpin * dt);
    this.q.premultiply(q1).multiply(q2).normalize();
    // Coming in with a flip nearly round: finish it for the rider
    const late = this.ttl < .34 && busy; if (late) { this.wFlip *= Math.exp(-7 * dt); }
    if (late || !busy && (near || this.airT > .15 && Math.abs(this.wSpin) + Math.abs(this.wFlip) < 1.2)) {
      this.landingPose(q2);
      const ang = this.q.angleTo(q2), k = near ? 7 + st.guts * .5 : 1.8;
      this.q.slerp(q2, Math.min(1, dt * k * (ang < 2.1 ? 1 : .45)));
    }

    M.ground(this.pos.x, this.pos.z, g1); this.s = g1.s; this.p = g1.p;
    if (this.railCd <= 0) { this.railPull(dt); if (this.findRail()) return; }
    if (this.pos.y <= g1.h) {
      if (g1.ramp && this.pos.y < g1.h - 1.6 && M.rampRise(g1.ramp, g1.s) > 1.8 && this.ramp !== g1.ramp) { this.ramp = null; this.rampSide(g1, this.pos.x, this.pos.z); return; }
      this.land(g1);
    }
    this.hitThings();
  }
  /** Bend a long air back toward the course when it would land off the piste. */
  airGuide(dt, hs) {
    if (this.inPipe || hs < 8 || this.landP === undefined || this.magnet > this.tick - 4) return;
    if (this.route && this.landS < this.route.r.s1) return;
    const W = M.widthAt(this.landS) - 5, over = Math.abs(this.landP) - W; if (over < 0) return;
    const a = -Math.sign(this.landP) * clamp(over / 8) * TUNE.airAssist * dt, c = Math.cos(a), s = Math.sin(a), v = this.vel, x = v.x;
    v.x = x * c - v.z * s; v.z = x * s + v.z * c;
  }
  /** Signature tricks: Fuse lit + boost + grab, in the air or on a rail. */
  signatureTrick(dt, I) {
    const pick = g => g === 1 ? 0 : g === 2 ? 1 : g === 4 ? 2 : g === 8 ? 3 : (g === 3 || g === 12) ? 4 : 5;
    if (this.super) {
      const S = this.super; S.t += dt;
      // Two-grab signatures: the second button may land a moment later
      if (S.t < SUPER_PICK && I.grabs && (I.grabs & S.g) === S.g && I.grabs !== S.g) { S.g = I.grabs; S.i = pick(S.g); this.emit('superStart', { i: S.i }); }
      if (!S.done && S.t >= SUPER_T) {
        S.done = true; this.airSupers.push(S.i);
        if (!this.det) {
          this.od = Math.min(TUNE.litTime + 4, this.od + 4); this.charges++; this.emit('charge', { n: this.charges });
          if (this.charges >= TUNE.tier3) { this.det = TUNE.detTime; this.emit('detonate'); }
        }
        this.emit('super', { i: S.i });
      }
      if (S.t >= SUPER_T + .15 || (!I.grabs && S.t > .3 && !S.done)) this.super = null;
    } else if (this.od > 0 && I.boost && I.grabs && !this.superLock) {
      const g = I.grabs, i = pick(g), room = this.mode === 'rail' ? 9 : this.ttl;
      this.superLock = true; if (room < SUPER_T + .05) this.emit('noroom'); else { this.super = { i, g, t: 0 }; this.emit('superStart', { i }); }
    }
    if (!I.grabs) this.superLock = false;
  }
  superPts() { let x = 0; for (const i of this.airSupers) x += (this.signature === i ? 4800 : 3200) * (this.charges >= TUNE.tier2 ? 1.4 : 1); return x; }
  nameGrab(b) { return GRABS[[1, 2, 4, 8].indexOf(b)] || COMBO_GRAB[b] || 'Double Grab'; }
  landingPose(out) {
    M.normalAt(this.landX ?? this.pos.x, this.landZ ?? this.pos.z, this.landRamp, v1);
    v2.copy(this.vel); if (this.inPipe) v2.y = Math.min(v2.y, -3);
    v2.addScaledVector(v1, -v2.dot(v1)); if (v2.lengthSq() < .01) v2.copy(this.f); v2.normalize();
    const loc = new Vector3(0, 0, -1).applyQuaternion(this.q);
    if (loc.dot(v2) < 0) v2.negate();
    return basis(v1, v2, out);
  }

  land(g) {
    const v = this.vel;
    this.pos.y = g.h; M.normalAt(this.pos.x, this.pos.z, g.ramp, this.n); this.ramp = g.ramp;
    const n = this.n, up = v1.set(0, 1, 0).applyQuaternion(this.q), tilt = Math.acos(clamp(up.dot(n), -1, 1));
    const impact = -v.dot(n);
    const limit = 1.12 + this.stats.guts * .035;
    const late = (this.super && !this.super.done) || (this.grabNow && this.airT > .5 && this.tweak > 0 && this.input.boost);
    this.grabNow = 0;
    if (this.airT > .35 && (tilt > limit || late) && this.cat) { this.cat = false; this.f.copy(v).addScaledVector(n, -v.dot(n)).normalize(); basis(n, this.f, this.q); this.emit('cat'); }
    else if (this.airT > .35 && (tilt > limit || late)) { this.super = null; this.crash(late ? 'Let go of the board before landing' : 'Land board down'); return; }
    this.super = null; this.mode = 'ground'; this.landT = 0; this.canPress = true;
    const sp = v.length(); v.addScaledVector(n, impact);
    // Steep landings turn the drop into speed
    const flat = v.length(); if (flat < sp) v.setLength(lerp(flat, sp, clamp(.55 - impact * .012, 0, .5)));
    const fw = v2.set(0, 0, -1).applyQuaternion(this.q); fw.addScaledVector(n, -fw.dot(n)).normalize();
    const dir = v3.copy(v).normalize(); let al = fw.dot(dir);
    // Which end leads decides regular or switch
    if (al < 0) { fw.negate(); al = -al; this.switch = !this.switch; q1.setFromAxisAngle(UP, Math.PI); this.q.multiply(q1); }
    const off = Math.acos(clamp(al, 0, 1));
    if (off > 1.05) v.multiplyScalar(.72);
    this.f.copy(fw).lerp(dir, .75).addScaledVector(n, -fw.dot(n) * .25); this.f.addScaledVector(n, -this.f.dot(n)).normalize();
    this.bestAir = Math.max(this.bestAir, this.airT);
    const clean = tilt < .3 && off < .4;
    const scored = this.scoreAir(clean);
    if (clean && scored) v.addScaledVector(this.f, 3.2);
    if (this.short && clean && scored && !this.shell && this.canShell !== false) { this.shell = true; this.emit('shellUp'); }
    this.emit('land', { impact, clean, scored, air: this.airT, sketchy: off > 1.05 });
    this.clearAirSoon = true;
  }
  /** Turn what happened in the air into a named trick. */
  scoreAir(clean) {
    const half = Math.floor((Math.abs(this.spin) + .7) / Math.PI), flips = Math.floor((Math.abs(this.flip) + 1.1) / TAU);
    const parts = []; let pts = 0;
    if (flips) { parts.push(['', '', 'Double ', 'Triple ', 'Quad '][Math.min(flips, 4)] + (this.flip > 0 ? 'Frontflip' : 'Backflip')); pts += 520 * Math.pow(flips, 1.55); }
    if (half) { parts.unshift(`${half * 180}`); pts += 110 * Math.pow(half, 1.45); }
    if (half && flips) pts *= 1.2;
    if (this.airSupers.length) { for (const i of this.airSupers) parts.push(SUPERS[i]); pts += this.superPts(); }
    if (this.grabTime > .22) { parts.push((this.tweak > .25 ? 'Tweaked ' : '') + this.grabName); pts += 120 + Math.min(this.grabTime, 3) * 330 + Math.min(this.tweak, 2.5) * 260; }
    if (!parts.length) { if (this.airT < 1.4) return false; parts.push('Big Air'); }
    if (this.switchTake) parts.unshift('Switch');
    pts += Math.max(0, this.airT - .8) * 130; if (clean) pts *= 1.15;
    this.addTrick(parts.join(' '), pts); return true;
  }
  /** Live label for the HUD while airborne. */
  airLabel() {
    const a = []; const half = Math.floor((Math.abs(this.spin) + .7) / Math.PI), flips = Math.floor((Math.abs(this.flip) + 1.1) / TAU);
    if (half) a.push(half * 180); if (flips) a.push((flips > 1 ? flips + '× ' : '') + (this.flip > 0 ? 'Frontflip' : 'Backflip'));
    for (const i of this.airSupers) a.push(SUPERS[i]);
    if (this.super && !this.super.done) a.push(SUPERS[this.super.i]); else if (this.grabTime > .2) a.push(this.grabName);
    return a.join(' ');
  }

  // ---- balance ----
  /** Start balancing: `lean` is how far off centre the rider begins, -1 to 1. */
  poise(lean) { this.bal = clamp(lean, -.55, .55); this.balV = 0; this.balT = 0; this.balP = Math.random() * TAU; }
  /** An upside-down pendulum: it tips further by itself, the stick pushes back, and the longer it goes the harder it pulls.
      The first moments hold still, so a short grind or butter needs no skill. True when the rider slips. */
  sway(dt, steer, hard) {
    const B = TUNE.balance, calm = this.easy ? .35 : 1; this.balT += dt; const k = Math.min(2.2, Math.max(0, this.balT - B.grace) / B.build), g = this.stats.guts * .03;
    const pull = lerp(B.pull0, B.pull1, k) * hard * calm * (1 - g), t = this.balT * 1.6, gust = (Math.sin(t * 1.9 + this.balP) + .7 * Math.sin(t * 3.1 + this.balP * 2.3)) * lerp(.35, B.gust, k) * hard * calm;
    this.balV += (this.bal * pull + gust + steer * B.push - this.balV * B.damp) * dt; this.bal += this.balV * dt;
    if (this.balT < B.grace) { this.bal = clamp(this.bal, -.6, .6); return false; }
    return Math.abs(this.bal) >= 1;
  }
  /** Lost the balance: the combo is gone and the board catches, but the rider stays up. */
  topple(rail) { this.dropCombo(); this.wobble = Math.max(this.wobble, .45); this.super = null; this.emit('slip', { rail }); }

  // ---- rails ----
  /** The rail under or beside the board, with the closest point in r1 and how far along it is. */
  nearRail(reach) {
    for (const r of M.rails) {
      if (r.s - 3 > this.s) { if (r.s > this.s + 200) break; continue; } if (this.s > r.end - 3) continue;
      let d = clamp((this.s - r.s) / r.len) * r.total;
      for (let k = 0; k < 2; k++) { M.railPoint(r, d, r1); d = clamp(d + (this.pos.x - r1.x) * r1.tx + (this.pos.z - r1.z) * r1.tz, 0, r.total); }
      M.railPoint(r, d, r1); if (Math.hypot(this.pos.x - r1.x, this.pos.z - r1.z) < reach) return { r, d };
    }
    return null;
  }
  /** On the snow a rail is something to go around: it nudges the board aside. Only a jump gets you on. */
  railSide() {
    const q = this.nearRail(.6); if (!q || r1.y - this.pos.y > 1.7 || r1.y - this.pos.y < .1) return;
    const l = Math.hypot(r1.tx, r1.tz) || 1, nx = -r1.tz / l, nz = r1.tx / l, sd = Math.sign((this.pos.x - r1.x) * nx + (this.pos.z - r1.z) * nz) || 1, into = -(this.vel.x * nx + this.vel.z * nz) * sd;
    this.pos.x = r1.x + nx * sd * .62; this.pos.z = r1.z + nz * sd * .62; if (into > 0) { this.vel.x += nx * sd * into * 1.1; this.vel.z += nz * sd * into * 1.1; this.f.copy(this.vel).addScaledVector(this.n, -this.vel.dot(this.n)).normalize(); }
    if (this.bumped !== q.r) { this.bumped = q.r; this.emit('railSide'); }
  }
  /** A jump that is nearly right gets bent onto the rail: you choose to jump, the board finds the line. */
  railPull(dt) {
    if (this.airT < .12) return; const q = this.nearRail(this.plain ? 8 : 2.6), big = q?.r.fast; if (!q || this.pos.y < r1.y - .1 || this.pos.y > r1.y + (big ? 14 : 5)) return;
    const l = Math.hypot(r1.tx, r1.tz) || 1, nx = -r1.tz / l, nz = r1.tx / l, off = (this.pos.x - r1.x) * nx + (this.pos.z - r1.z) * nz, vl = this.vel.x * nx + this.vel.z * nz; if (Math.abs(vl) > (big ? 12 : 7) && vl * off > 0) return; if (big) { this.magnet = this.tick; // the rail after a high pass is hard to miss: line up first, then come down on it
      const along = this.vel.x * r1.tx + this.vel.y * r1.ty + this.vel.z * r1.tz, want = r1.ty * along - clamp((this.pos.y - r1.y) * 1.7, .9, 11) * clamp(1.5 - Math.abs(off) / 1.6); this.vel.y += clamp(want - this.vel.y, -34 * dt, 46 * dt);
    }
    const a = clamp(-off * 16 - vl * 7, big ? -34 : -20, big ? 34 : 20) * dt; this.vel.x += nx * a; this.vel.z += nz * a;
  }
  /** Coming down on a rail from a jump. */
  findRail() {
    const v = this.vel, q = this.nearRail(1.35); if (!q || this.airT < .1) return false; const { r, d } = q;
    const dx = this.pos.x - r1.x, dz = this.pos.z - r1.z, dy = this.pos.y - r1.y, l = Math.hypot(r1.tx, r1.tz) || 1;
    const along = v.x * r1.tx + v.y * r1.ty + v.z * r1.tz, fall = v.y - r1.ty * along; if (dy > .45 || dy < -.5 || fall > .6 || along < this.speed * .45 || along < 4) return false;
    const off = (-dx * r1.tz + dz * r1.tx) / l, back = this.railCd2 > 0 && this.railMem?.r === r;
    // How the board points when it touches decides the first grind
    v1.set(0, 0, -1).applyQuaternion(this.q); const turn = Math.abs(Math.atan2(v1.x * r1.tz - v1.z * r1.tx, v1.x * r1.tx + v1.z * r1.tz)), side = Math.min(turn, Math.PI - turn) > .8;
    this.super = null; const scored = this.airT > .3 && this.scoreAir(false); this.bestAir = Math.max(this.bestAir, this.airT);
    this.mode = 'rail'; this.rail = r; this.railD = d; this.railV = Math.max(along, 11); this.railT = 0; this.railPts = 0; this.segT = 0; this.clearAir(); this.charge = 0; this.oldG = this.input.grabs;
    if (!back) this.railMem = { r, done: new Set() }; const t = this.balT; this.poise(clamp(off * .3, -.35, .35)); if (back) this.balT = Math.max(0, t * .6); // hopping resets some of the wobble, not all
    this.railStyle = side ? 'Boardslide' : '50-50'; this.railA = side ? Math.PI / 2 : 0;
    this.emit('rail', { scored }); return true;
  }
  /** Put the grind so far into the combo. Each kind counts once per rail. */
  scoreGrind(last) {
    const done = this.railMem.done, n = this.railStyle, su = this.airSupers.map(i => SUPERS[i]);
    if (su.length || (this.segT > .28 && !done.has(n)) || (last && !done.size && this.railT > .12)) { done.add(n); this.addTrick([...su, n].join(' to '), 70 + this.railPts + this.superPts()); }
    this.airSupers = []; this.railPts = 0; this.segT = 0;
  }
  grind(dt, I) {
    const r = this.rail; this.railT += dt; this.segT += dt; this.airT = 0;
    this.railD += this.railV * dt; M.railPoint(r, this.railD, r1);
    this.railV += (-TUNE.gGround * r1.ty * .8 - .5 - .0025 * this.railV * this.railV) * dt;
    if (I.boost && (this.od > 0 || this.meter > .01)) { this.boosting = true; if (!this.od) this.meter = Math.max(0, this.meter - TUNE.boostUse * dt); this.railV += TUNE.boostPush * dt; }
    if (r.fast) this.railV += Math.max(0, 60 - this.railV) * .55 * dt; // greased rails: faster the longer you stay on
    this.railV = Math.max(this.railV, 11); this.lean = 0;
    this.signatureTrick(dt, I);
    // A grab button switches the grind. The new one unsettles the board a little.
    const hit = I.grabs & ~this.oldG; this.oldG = I.grabs; const g = this.super ? 0 : hit & 1 ? 1 : hit & 2 ? 2 : hit & 4 ? 3 : hit & 8 ? 4 : 0;
    if (g) { const next = GRINDS[g] === this.railStyle ? GRINDS[0] : GRINDS[g]; this.scoreGrind(false); this.railStyle = next; this.balV += (Math.random() < .5 ? -1 : 1) * .55 * (this.easy ? .3 : 1); this.emit('grind', { name: next }); }
    this.railA = damp(this.railA, this.railStyle === 'Boardslide' ? Math.PI / 2 : this.railStyle === 'Bluntslide' ? -Math.PI / 2 : 0, 11, dt);
    this.railPts += dt * (this.railMem.done.has(this.railStyle) ? 90 : this.railStyle === '50-50' ? 300 : 430);
    this.pos.set(r1.x, r1.y + .12, r1.z);
    const t = v1.set(r1.tx, r1.ty, r1.tz); this.vel.copy(t).multiplyScalar(this.railV);
    this.f.copy(t); this.n.set(0, 1, 0).addScaledVector(t, -t.y).normalize();
    basis(this.n, t, q2); q1.setFromAxisAngle(UP, -this.railA); q2.multiply(q1); this.q.slerp(q2, 1 - Math.exp(-14 * dt));
    M.toCourse(this.pos.x, this.pos.z, g1); this.s = g1.s; this.p = g1.p;
    if (!this.super && this.sway(dt, I.steer, 1.6)) {
      const sd = Math.sign(this.bal), l = Math.hypot(t.x, t.z) || 1; this.rail = null; this.railCd = .7; this.railCd2 = 0; this.airSupers = []; this.topple(true);
      this.vel.multiplyScalar(.82); this.vel.x -= t.z / l * sd * 4; this.vel.z += t.x / l * sd * 4; this.vel.y += 1.5; this.takeoff(0, 0, 0); return;
    }
    if (I.jump) { this.charge = Math.min(1, this.charge + dt * 2.2); this.windS = damp(this.windS, I.steer, 4, dt); this.windF = damp(this.windF, I.pitch, 4, dt); }
    const pop = !I.jump && this.charge > 0;
    if (pop || this.railD >= r.total) {
      // A tap hops straight up and comes back to the rail; a loaded jump can leave to the side
      const ch = this.charge, hop = pop && ch < .4; this.scoreGrind(true);
      this.rail = null; this.railCd = .14; this.railCd2 = 1.4;
      this.vel.y += hop ? 4.6 : ch > 0 ? TUNE.popBase + TUNE.popCharge * ch : 2.2;
      if (pop && !hop) { v2.crossVectors(t, UP).normalize(); this.vel.addScaledVector(v2, I.steer * 3); }
      const ws = this.windS, wf = this.windF, su = this.super; this.takeoff(ws, wf, ch); this.super = su;
    }
  }

  // ---- trouble ----
  crash(why) {
    if (this.mode === 'crash') return;
    const lost = Math.round(this.combo.base * this.mult);
    this.combo = { items: [], base: 0, t: 0 }; this.press = 0; this.rail = null; this.super = null; this.grabNow = 0; this.charge = 0;
    this.mode = 'crash'; this.crashT = 0; this.crashes++; this.wake = 1.45 - this.stats.guts * .05; this.vel.multiplyScalar(.72); this.vel.y += 3.5;
    this.mo = 0; this.meter = Math.max(0, this.meter - .2); this.emit('crash', { why, lost });
    this.tumbleW = new Vector3(-6 - Math.random() * 5, (Math.random() - .5) * 5, (Math.random() - .5) * 6);
    this.pos.y += .2;
  }
  tumble(dt, I) {
    this.crashT += dt; const v = this.vel;
    if (I.jump && !this.mash) this.wake -= .14; this.mash = I.jump;
    v.y -= TUNE.gAir * 1.3 * dt; this.pos.addScaledVector(v, dt);
    M.ground(this.pos.x, this.pos.z, g1); this.s = g1.s; this.p = g1.p;
    const y = g1.h + .25;
    if (this.pos.y < y) {
      this.pos.y = y; M.normalAt(this.pos.x, this.pos.z, null, this.n);
      const d = v.dot(this.n); if (d < 0) v.addScaledVector(this.n, -d * 1.3);
      v.multiplyScalar(Math.exp(-1.15 * dt)); this.tumbleW.multiplyScalar(Math.exp(-.9 * dt));
    }
    q1.setFromAxisAngle(v1.copy(this.tumbleW).normalize(), this.tumbleW.length() * dt); this.q.multiply(q1).normalize();
    if (this.crashT > this.wake && this.pos.y <= y + .6) {
      this.mode = 'ground'; this.pos.y = g1.h; this.ramp = g1.ramp; M.normalAt(this.pos.x, this.pos.z, g1.ramp, this.n);
      const h = M.headAt(this.s), sp = Math.max(16, v.length()); this.f.set(Math.sin(h), 0, -Math.cos(h)); this.f.addScaledVector(this.n, -this.f.dot(this.n)).normalize();
      v.copy(this.f).multiplyScalar(sp); this.immune = 1.5; I.jump = false; this.emit('up');
    }
  }
  hitThings() {
    if (this.mode !== 'ground' && this.mode !== 'air') return;
    const b = Math.floor(this.s / 20);
    for (let i = b - 1; i <= b + 1; i++) for (const o of M.obBucket.get(i) || []) {
      const dx = this.pos.x - o.x, dz = this.pos.z - o.z, R = o.r * o.scale + .45, d = dx * dx + dz * dz;
      if (d > R * R || this.pos.y > o.y + o.h * o.scale) continue;
      const l = Math.sqrt(d) || 1, nx = dx / l, nz = dz / l, into = -(this.vel.x * nx + this.vel.z * nz);
      this.pos.x = o.x + nx * R; this.pos.z = o.z + nz * R;
      if (into > 0) { this.vel.x += nx * into * 1.4; this.vel.z += nz * into * 1.4; }
      if (into > 17 && this.immune <= 0) { this.emit('hit', { kind: o.kind }); this.crash('Steer around the ' + (M.course.words?.[o.kind] || { tree: 'trees', rock: 'rocks', spire: 'ice' }[o.kind] || 'obstacles')); return; }
      if (this.mode === 'ground') { this.f.copy(this.vel).addScaledVector(this.n, -this.vel.dot(this.n)).normalize(); }
    }
  }
  bounds() {
    const W = M.widthAt(this.s), a = Math.abs(this.p), side = M.sideAt(this.s, this.p > 0);
    const q = M.pitAt(this.s);
    if (q) { const lip = lerp(M.baseY(q.s), M.baseY(q.s + q.len), clamp((this.s - q.s) / q.len)); if (this.pos.y < lip - 5) { this.fall('Fell in the gap'); return; } }
    if (side < 0 && a > W + 9 && this.pos.y < M.baseY(this.s) - 7) { this.fall('Off the mountain'); return; }
    if (a > W + 34 || this.pos.y < M.terrain(this.s, this.p) - 14) this.fall('Out of bounds');
  }
  fall(why) {
    if (this.oob > 0) return;
    this.combo = { items: [], base: 0, t: 0 }; this.super = null; this.rail = null; this.press = 0; this.grabNow = 0; this.charge = 0;
    this.oob = .75; if (this.mode !== 'crash') this.mode = 'air'; this.emit('fall', { why });
  }
  /** Where a fallen rider comes back. `clear(s)` can make rivals wait until the player can't see that spot. */
  spot() {
    let s = this.s; const q = M.pits.find(q => s > q.s - 6 && s < q.s + q.len + 14); if (q) s = q.s + q.len + 14;
    const ridge = M.sectionAt(s).ridge;
    let p = ridge ? (this.p < 0 ? -1 : 1) * 15 : clamp(this.p, -3, 3);
    return { s, p };
  }
  respawn() { const { s, p } = this.spot(); this.reset(s, p, 17); this.oob = 0; this.emit('respawn');
  }
  collect() {
    const P = M.pickups; let lo = 0, hi = P.length; while (lo < hi) { const m = (lo + hi) >> 1; if (P[m].s < this.s - 4) lo = m + 1; else hi = m; }
    for (let i = lo; i < P.length && P[i].s < this.s + 4; i++) {
      const o = P[i]; if (this.taken.has(i)) continue;
      const dx = o.x - this.pos.x, dy = o.y - this.pos.y - .9, dz = o.z - this.pos.z;
      if (dx * dx + dy * dy * .5 + dz * dz < 4.4) { this.taken.add(i); this.fill(.03); if (this.combo.items.length) this.combo.t = Math.max(this.combo.t, 1.4); this.emit('pickup', { i }); }
    }
  }
}

/** Keep riders from overlapping and resolve shoves. */
export function interact(list) {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (Math.abs(a.s - b.s) > 3 || a.mode === 'rail' || b.mode === 'rail') continue;
    v1.subVectors(a.pos, b.pos); const d = v1.length();
    if (d < 1.15 && d > .01) { v1.multiplyScalar((1.15 - d) * .25 / d); v1.y = 0; a.pos.add(v1); b.pos.sub(v1); }
  }
  for (const a of list) if (a.input.shove && a.shoveCd <= 0 && (a.mode === 'ground' || a.mode === 'air')) {
    a.shoveCd = 1.1; a.shoveT = .35; let hit = null, best = 3.4 + (a.gear.reach || 0);
    for (const b of list) if (b !== a && !(b.player && !a.player) && b.mode !== 'crash' && b.immune <= 0 && b.oob <= 0) { const d = a.pos.distanceTo(b.pos); if (d < best) { best = d; hit = b; } }
    a.emit('shove', { hit: !!hit });
    if (hit && hit.short && !hit.struck()) continue;
    if (hit) { hit.crash('Knocked down'); hit.grudge = a.player ? null : a; a.emit('floored', { who: hit }); a.addTrick('Takedown', 500); a.fill(.12); }
  }
}
