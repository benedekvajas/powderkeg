// Riding, air, rails, tricks and scoring for one rider. Knows nothing about rendering or input devices.
import { Vector3, Quaternion, Matrix4 } from 'three';
import * as M from './mountain.js';
import { clamp, lerp, damp, wrapPi, rng, TAU } from './util.js';
import { touch } from './city.js';
import { ball, walls } from './solid.js';
import { kegsAt } from './kegs.js';

/** The value at x of a line through points [x, y]. */
const along = (L, x) => { let i = 1; while (i < L.length - 1 && x > L[i][0]) i++; const [a, b] = L[i - 1], [c, d] = L[i]; return lerp(b, d, clamp((x - a) / (c - a))); };
export const TUNE = {
  gGround: 18, gAir: 18,
  drag: .0047, tuckDrag: .0037, roll: .45, brake: 15,
  boostPush: 7.5, boostUse: .15,
  // The Keg Run's boost: rare and heavy. It takes a full Fuse, burns all of it, and throws the rider forward: `kick` m/s at once, then a push of `a` for `t` seconds on snow and rails (over a ramp the clock stands still), up to `cap` times the usual top speed.
  // soon: a press this many seconds too early still counts. trickle: how fast an empty Fuse comes back by itself, up to one part
  jet: { kick: 12, a: 20, t: 3.3, cap: 1.42, soon: .4, trickle: .015 },
  skate: 8.5, skateTop: 34,       // getting back up to speed after a corner or a fall, without any Fuse
  trickle: .055, trickleTo: .34,  // an empty Fuse comes back by itself, but only this far, per second
  carveFill: .022, driftFill: .1, // what riding corners well adds, per second
  driftKick: 5.5,                 // letting go of a long drift throws the rider forward, m/s
  popBase: 3, popCharge: 5,
  softCap: 42, capDrag: .035, // extra drag above this speed keeps the ride readable
  airAssist: .55,              // how strongly long airs bend back over the course, rad/s, with full steering help
  airSteer: 8, airSteerFull: 17, // steering in the air, sideways m/s2: along with a spin, and holding drift, which steers without spinning
  // The Keg Run has no drift: the stick alone turns harder on the snow and bends the flight more in the air. A nudge in the air only steers, holding it on also spins
  free: { max: 64, lift: 19, /* nobody goes faster than this, or leaves the snow upwards faster than that, whatever is pushing: any faster and the track is a blur to fly over */ turns: [[0, 1.9], [12, 2.1], [25, 2.3], [35, 2], [50, 1.6], [64, 1.4]], /* full stick turns the board this fast, rad/s at m/s */ answer: 10, set: .06, /* how quickly the edge takes hold, and how far the nose jumps with it. A boost turns harder: */ hot: { turn: 2, slow: .9, at: [12, 36], answer: 16, set: .12 }, hold: 2.4, tuck: .6, air: 28, carry: .8, /* off plain snow a turn goes on in the air: this much more steering right after the jump, gone after half a second */ airSpin: .25, spinAfter: .18, spinAt: .85, lead: .4, /* the nose points this far into a turn in the air, rad */
    top: 1.19, /* everybody rides this much faster than in the other modes */ fill: .7, /* and tricks fill this much of the Fuse */
    pop: [5.6, 6.4], load: 2.7, /* jumps off plain snow: m/s up for a tap, how much more for a full load, and how fast it loads. Ramps throw high enough by themselves */
    reach: 3.2, high: .16,
    rep: .72, repMin: .12, mult: 3,
    hop: [1.05, 1.4], hopSnow: [1.7, 2.2], hopDrag: .5 }, // seconds in the air: up to the first a jump is a hop, which never makes anybody faster, from the second a landed trick throws the rider forward in full. hopSnow: the same for jumps off plain snow // the same trick again is worth less here, and long combos fill the Fuse no faster than short ones: hopping along with one grab must not beat riding the ramps
  // Flip tricks, a trial: the board turns under the rider for `t` seconds and has to be back before the landing
  flick: [{ name: 'Kickflip', t: .5, pts: 150 }, { name: 'Heelflip', t: .5, pts: 150 }, { name: 'Impossible', t: .66, pts: 230 }, { name: 'Shove-it', t: .42, pts: 110 }],
  stick: .06,
  turnSlow: 3.2, turnFast: 1.75, // how fast the board turns, rad/s at a standstill and at the soft cap
  hold: 28,                      // how hard an edge can push sideways before it slides, m/s2: speed squared over this is the tightest corner
  fastRail: { rise: 44, pull: 26, top: 13 }, // the glowing rail after a high pass: this much more gravity above it on the way up and down, m/s2, up to this fall, m/s
  slash: 1.5,                    // stick back and to the side: this much more turning, but the board slides
  drift: 1.55, driftSlow: 2.4,   // drifting: how fast the way ahead turns, rad/s, at the soft cap and when slow
  driftNose: .62,                // how far the nose points into the corner meanwhile, rad
  driftScrub: 9,                 // what it costs, m/s2: worth it in a corner, not all the way down
  powder: 1,                     // how much deep snow beside the piste slows riders
  spinTop: 8, spinPick: 46, spinStop: 5, // turning in the air: top speed, how fast it gets there, how fast it stops
  comboTime: 2.6,
  litTime: 15,        // a full Fuse burns this long: free boost, signature tricks unlocked
  litBoost: 2,        // a lit Fuse burns this much faster while boosting: speed now, or signature tricks
  tier2: 4, tier3: 9, // charges earned from signature tricks: Hot from 4, Detonation at 9
  detTime: 60, finaleTime: 12, finalePts: 5000, // a signature trick landed in the last seconds of a Detonation ends it in a shockwave
  meterPer: 1 / 5400,
  // Slipstream: how long a full Fuse burns, how hard it pushes, how much faster it lets riders go, and how many seconds a whole Fuse worth of tricks adds meanwhile
  burstTime: 5.5, burstPush: 14, burstCap: 1.34, burstAdd: 4, burstDrift: 1.42,
  rocketPush: 17, rocketCap: 1.36, // the superboost
  powerTop: 1.1,                   // Cinder Run: everybody is this much faster from the start
  // Balancing on rails and in butters: calm for `grace` seconds, then the pull and the gusts grow over `build` seconds
  balance: { grace: 1, build: 9, pull0: 1.2, pull1: 10, gust: 4.6, push: 8, damp: 2.6 },
  railFree: { grace: .35, build: 8.5, pull0: 7, pull1: 14, gust: 9.5, push: 12, damp: 2.4 }, // the main mode: the rails there are short, so it starts at once
};
export const GRABS = ['Indy', 'Mute', 'Method', 'Stalefish'];
const COMBO_GRAB = { 3: 'Rocket', 5: 'Nosegrab', 9: 'Crail', 6: 'Tailgrab', 10: 'Roast Beef', 12: 'Seatbelt' };
export const SUPERS = ['Propeller', 'Comet', 'Six String', 'Sawblade', 'Handstand', 'Boomerang'];
// 50-50, then one grind per grab button: L1, R1, L2, R2
export const GRINDS = ['50-50', 'Nosepress', 'Tailpress', 'Boardslide', 'Bluntslide'];
const PIPE_WALL = 11.5, PIPE_LAND = 13.5; // of a halfpipe, from the middle: above this riders leave the wall, and here they come back
const STEP = 1 / 120; // one step of the riding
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
/** nose and grind are for people: which butter (1 nose, -1 tail) and which grind (1 to 4) the hands ask for. Computer riders leave them out and use the grab bits. */
export const newInput = () => ({ steer: 0, pitch: 0, jump: false, boost: false, drift: false, grabs: 0, nose: undefined, grind: undefined, powers: 0, shove: false, fire: false, a1: false, a2: false, reset: false });

/** A flight that would go over a hole in the mountain bends down into it, and stays under the roof. Changes the height and the speed of the rider. */
export function underRoof(g, s, a, pos, v, along) {
  const roof = M.baseY(Math.max(s, g.s)) + g.h * Math.sqrt(Math.max(.25, 1 - (Math.min(a, g.w) / (g.w + 2.5)) ** 2)) - 2, d = g.s - s;
  if (d <= 0) { if (pos.y > roof) { pos.y = Math.max(roof, pos.y - 30 * STEP); v.y = Math.min(v.y, 0); } return; }
  const t = d / Math.max(along, 6), over = pos.y + v.y * t - TUNE.gAir * t * t / 2 - roof; if (t < 3.2 && over > 0) v.y -= Math.min(110, 2.2 * over / (t * t)) * STEP;
}
export class RiderSim {
  constructor(stats) {
    this.stats = stats; // each 0..10: speed, edge, air, spin, guts
    this.pos = new Vector3(); this.vel = new Vector3(); this.q = new Quaternion();
    this.f = new Vector3(0, 0, -1); this.n = new Vector3(0, 1, 0);
    this.airRight = new Vector3(1, 0, 0);
    this.input = newInput(); this.events = []; this.power = 1; this.rnd = rng(Math.random() * 1e9 | 0); // its own dice, so a taped run can be ridden again
    // Set from outside. help: steering help, 0 to 1: turns the nose down the course and bends long jumps back over it. steers: the stick bends the flight in the air
    this.rule = 'classic'; this.help = 1; this.steers = this.finale = this.free = this.flicks = false; // rule: 'classic' boosts while there is Fuse, 'powers' only burns it for abilities, 'burst' waits until it is full, 'press' burns a full one with one press
    this.jet = this.jetAsk = 0; this.popped = this.loose = false; this.passed = new Set(); this.wallT = 0; this.pinch = 0; this.wallHit = 0;
    this.reset(20, 0);
    this.score = 0; this.meter = 0; this.od = 0; this.charges = 0; this.det = 0; this.taken = new Set();
    this.short = false; this.shell = false; this.blast = false; this.ram = false; this.rocket = 0; this.wobble = 0; this.hitCd = 0; this.powerCd = 0; // used by the Short Fuse abilities
    this.gear = {}; this.mo = 0; this.straightT = 0; this.slick = 0; this.blind = 0; this.cat = false; this.quake = false; // gear and abilities of a Short Fuse run
    this.plain = this.soft = false; this.push = { t: 0, a: 0, cap: 1 }; this.held = 0; this.padHit = null; // item races: no tricks, no Fuse
    this.bestTrick = { name: '', pts: 0 }; this.bestAir = 0; this.topSpeed = 0; this.crashes = 0; this.maxCombo = 0;
  }
  reset(s, p, speed = 0) { this.kegs = null; this.jet = this.jetAsk = 0;
    M.toWorld(s, p, this.pos); this.pos.y = M.terrain(s, p);
    const h = M.headAt(s); this.f.set(Math.sin(h), 0, -Math.cos(h));
    M.normalAt(this.pos.x, this.pos.z, null, this.n);
    this.f.addScaledVector(this.n, -this.f.dot(this.n)).normalize();
    this.vel.copy(this.f).multiplyScalar(speed);
    basis(this.n, this.f, this.q);
    this.s = s; this.p = p; this.mode = 'ground'; this.switch = false; this.ramp = null;
    this.charge = 0; this.windS = 0; this.windF = 0; this.airT = 0; this.ttl = 0; this.tick = 0; this.furthest = s; this.idle = 0;
    this.wSpin = 0; this.wFlip = 0; this.lean = 0; this.rail = null; this.railCd = 0; this.railCd2 = 0; this.bal = 0; this.balV = 0; this.balT = 0; this.bumped = null; this.crashT = 0;
    this.combo = { items: [], base: 0, t: 0 }; this.grabNow = 0; this.boosting = false; this.press = 0; this.pressT = 0; this.pressPts = 0;
    this.super = null; this.hot = 0; this.canPress = true; this.hang = null; this.clearAir(); this.route = null; this.strip = 0; this.oob = 0; this.slide = 0; this.carve = 0; this.drift = 0; this.driftT = 0; this.deep = 0; this.dry = false; this.heldDrift = this.heldFlick = false; this.next = null; this.spinT = 0; this.reverted = true; this.passing = null; this.edgeT = 0; this.edgeSide = 0; this.overRail = false; this.crossing = false; this.inPipe = 0; this.shoveCd = 0; this.shoveT = 0; this.immune = 1.2; this.landT = 9; this.reps = this.reps || {};
  }
  /** Off to another place on the course, for a mode that starts over. */
  loopTo(s, p, speed) { const c = this.combo; this.reset(s, p, speed); this.combo = c; this.reps = {}; this.taken.clear(); this.passed.clear(); }
  /** Pay out whatever is still open. */
  wrapUp() { if (this.mode === 'air' && !this.plain) this.scoreAir(false); if (this.mode === 'rail') this.scoreGrind(true); this.bank(); this.clearAir(); Object.assign(this.input, newInput()); }
  emit(type, data) { this.events.push({ type, ...data }); }
  get speed() { return this.vel.length(); }
  get yaw() { return Math.atan2(this.f.x, -this.f.z); }
  get mult() { return Math.min(10, 1 + Math.max(0, this.combo.items.length - 1) * .5); }

  // ---- scoring ----
  /** kind: what counts as the same trick again, worth less every time. */
  addTrick(name, pts, kind = name) {
    if (this.plain) return;
    const n = kind ? this.reps[kind] = (this.reps[kind] || 0) + 1 : 1;
    const F = TUNE.free; pts = Math.round(pts * (this.free ? Math.max(F.repMin, F.rep ** (n - 1)) : Math.max(.35, Math.pow(.86, n - 1))) / 10) * 10;
    const c = this.combo;
    c.items.push(name); c.base += pts; c.t = TUNE.comboTime * (1 + (this.gear?.combo || 0));
    if (pts > this.bestTrick.pts) this.bestTrick = { name, pts };
    const x = pts * Math.sqrt(this.free ? Math.min(F.mult, this.mult) : this.mult) * TUNE.meterPer; this.fill(x);
    this.emit('trick', { name, pts, mult: this.mult, fuse: this.gain(x) });
  }
  /** Slipstream: a Fuse that burns by itself. */
  get burning() { return this.rule === 'burst' && this.od > 0; }
  /** What x is worth in this mode, and for a rider who is behind. */
  gain(x) { return x * (this.fillRate || 1) * (this.free ? TUNE.free.fill : 1); }
  fill(x) {
    if (this.plain) return; x = this.gain(x);
    if (this.burning) this.od = Math.min(TUNE.burstTime, this.od + x * TUNE.burstAdd); // tricks stretch the ride
    if (this.od > 0) return; const full = this.meter >= 1;
    this.meter = Math.min(this.fuseCap || 1, this.meter + x); if (this.meter < 1 || full) return;
    if (this.rule === 'classic') { this.od = TUNE.litTime; this.blast = true; this.emit('overdrive'); } else this.emit('fuseReady');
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
    const I = this.input; this.tick++; this.dr = I.drift && !this.free; const tap = I.drift && this.flicks && !this.heldFlick; this.heldFlick = I.drift;
    this.railCd -= dt; this.railCd2 -= dt; this.shoveCd -= dt; this.shoveT -= dt; this.immune -= dt; this.landT += dt; this.hitCd -= dt; this.powerCd -= dt;
    if (this.det > 0) { this.det -= dt; this.od = Math.max(this.od, .5); if (this.det <= 0) { this.det = 0; this.od = 0; this.meter = .5; this.charges = TUNE.tier2; this.emit('detEnd'); } }
    else if (this.od > 0) { // a burst burns by itself, slower while the rider is busy with a trick
      this.od -= dt * (this.rule === 'burst' ? (this.mode === 'air' || this.mode === 'rail' ? .5 : 1) : this.boosting && this.rocket <= 0 ? TUNE.litBoost : 1);
      if (this.od <= 0) { this.od = 0; this.blast = false; this.meter = this.rule === 'burst' ? 0 : this.short ? 1 / 3 : .3; this.emit('odEnd'); }
    } else if (this.rule === 'burst' && this.meter >= 1 && I.boost && !this.heldBoost && !I.grabs && this.mode !== 'crash' && this.oob <= 0) { this.od = TUNE.burstTime; this.meter = 0; this.emit('overdrive'); }
    if (this.rule === 'press') this.asked(dt, I.boost && !this.heldBoost); this.heldBoost = I.boost;
    if (this.oob > 0) { this.oob -= dt; this.vel.y -= TUNE.gAir * dt; this.pos.addScaledVector(this.vel, dt); if (this.oob <= 0) { if (this.clear && !this.clear(this.spot().s)) { this.oob = .1; this.vel.set(0, 0, 0); } else this.respawn(); } return; }
    if (I.reset && this.mode !== 'crash') { I.reset = false; this.fall('Reset'); return; }
    // A direction held since before the jump (tucking, carving) must be let go before it spins or flips the rider
    if (this.oldS && Math.sign(I.steer) !== this.oldS) this.oldS = 0;
    if (this.oldF && Math.sign(I.pitch) !== this.oldF) this.oldF = 0;
    if (this.oldS && this.mode === 'air' && this.airT > .3) this.oldS = 0;
    const cinder = this.rule === 'powers';
    if (this.slick > 0) { this.slick -= dt; if (this.mode === 'ground' && !cinder) I.steer *= .1; }
    if (this.blind > 0) { this.blind -= dt; if (!this.player && !cinder) { I.steer = Math.sin(this.blind * 5 + this.p) * .55; I.pitch = -.35; I.boost = false; I.jump = false; } }
    if (this.wobble > 0) { this.wobble -= dt; I.steer = clamp(I.steer * .35 + Math.sin(this.wobble * 17) * .8, -1, 1); }
    if (this.held > 0) { this.held -= dt; I.steer = 0; I.pitch = 0; I.jump = false; this.charge = 0; }
    if (this.plain) { I.grabs = 0; I.nose = I.grind = 0; I.boost = false; this.windS = this.windF = 0; this.oldS = this.oldF = 9; } // the stick never spins or flips the rider here
    if (this.free) this.spinT = Math.abs(I.steer) > TUNE.free.spinAt && (this.mode === 'air' || I.jump) && Math.sign(I.steer) === this.spinTo ? this.spinT + dt : 0; this.spinTo = Math.sign(I.steer);
    this.aS = this.oldS || (this.steers && this.dr && this.mode === 'air') || (this.free && this.mode === 'air' && !this.overRail && this.spinT < TUNE.free.spinAfter) ? 0 : I.steer; /* drift held in the air, or just a nudge: the stick only steers */ this.aF = this.oldF ? 0 : I.pitch;
    // A tap that comes too early, on the way to the lip or while the board still turns, is kept and used as soon as it can be
    if (tap) this.next = { i: this.mode === 'air' ? RiderSim.flipOf(I) : -1, t: this.flick || this.super ? .9 : .3 }; if (this.next && (this.mode === 'air' && this.kick(I, this.next.i) || (this.next.t -= dt) <= 0)) this.next = null; this.boosting = false;
    if (this.mode === 'ground') this.ground(dt, I);
    else if (this.mode === 'air') this.air(dt, I);
    else if (this.mode === 'rail') this.grind(dt, I);
    else this.tumble(dt, I);
    if (this.plain && this.mode === 'air') this.plainAir(dt, I.steer);
    if (this.rocket > 0) this.burn(dt); if (this.strip > 0) this.strip -= dt; if (this.push.t > 0) this.shoved(dt); if (this.jet > 0) this.thrust(dt); if (M.pads.length) this.onPad(); if (M.course.tubes) this.inTube();
    if (this.od <= 0 && !this.boosting && this.mode !== 'crash' && !this.plain) {
      // Nobody has to crawl home with an empty Fuse: a little comes back by itself, more from corners ridden well
      const to = Math.min(this.short ? .2 : TUNE.trickleTo, this.fuseCap || 1); if (this.meter < to) this.meter = Math.min(to, this.meter + (this.rule === 'press' ? TUNE.jet.trickle : TUNE.trickle) * dt);
      if (this.mode === 'ground') this.fill((this.carve ** 2 * (1 - this.slide) * TUNE.carveFill + (this.driftT > .2 ? TUNE.driftFill * (this.rule === 'burst' ? 1.9 : 1) : 0)) * dt);
    }
    if (this.free) { const h = Math.hypot(this.vel.x, this.vel.z), F = TUNE.free; if (h > F.max) { const k = F.max / h; this.vel.x *= k; this.vel.z *= k; } if (this.vel.y > F.lift) this.vel.y = F.lift; this.railV = Math.min(this.railV || 0, F.max); }
    if (this.free) { if (this.s > this.furthest + .5) { this.furthest = this.s; this.idle = 0; } else if ((this.idle += dt) > 6) { this.idle = 0; this.fall('Stuck'); return; } } // six seconds without getting any further: back to the piste
    this.heldDrift = this.dr;
    this.follow(dt); if (this.free) this.keep(dt);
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
    const T = TUNE, ice = this.slick > 0 ? 1 : M.iceAt(this.s), wall = 1 - n.y, pipe = M.pipeAt(this.s), head = M.headAt(this.s), burst = this.rule === 'burst';
    // Steering turns the board about the snow normal
    const hold = I.jump && !this.free ? .5 : 1, brake = I.jump ? 0 : Math.max(0, -I.pitch), tuck = I.jump ? .5 : Math.max(0, I.pitch), stiff = this.free && I.jump ? 0 : tuck, F = T.free, hot = this.hot = this.free ? damp(this.hot, this.jet > 0 ? 1 : 0, 5, dt) : 1, quick = clamp((sp - F.hot.at[0]) / (F.hot.at[1] - F.hot.at[0])); // stiff: how much crouching costs in turning. In the Keg Run loading a jump costs none
    const lean0 = this.lean; this.lean = damp(this.lean, I.steer * hold, Math.abs(I.steer) > Math.abs(lean0) || I.steer * lean0 < 0 ? lerp(F.answer, F.hot.answer, hot) : 16, dt); // letting go straightens up at once
    const across = wrapPi(this.yaw - head), slashing = brake * Math.min(1, Math.abs(this.lean) * 1.6);
    const wild = lerp(T.turnSlow, T.turnFast, clamp(sp / 42));
    let rate = (this.free ? lerp(along(F.turns, sp), wild * lerp(F.hot.slow, F.hot.turn, quick), hot) : wild) * (.86 + st.edge * .034) * (1 - ice * .15) * (this.free ? 1 - stiff * .45 * F.tuck : 1 - tuck * .45);
    if (this.slick > 0) rate *= .3;
    rate *= lerp(1 - .72 * this.slide, T.slash, slashing); // an edge that slides stops turning the board, unless the rider wants it to
    // A drift swings the whole ride round, however fast: the nose points into the corner and the way ahead follows it
    this.drift = damp(this.drift, this.dr && !this.press && sp > 7 && pipe < .5 ? 1 : 0, this.dr ? 12 : 8, dt);
    const into = this.dr ? clamp(this.lean * 1.3, -1, 1) : 0, drifting = this.drift * Math.abs(into);
    if (drifting > .35) this.driftT += dt;
    // A quick tap just after touching down swings the board round once more and keeps the combo alive
    if (this.dr && !this.heldDrift && !this.reverted && this.landT < .4 && !this.press && !this.plain) {
      this.reverted = true; this.switch = !this.switch; q1.setFromAxisAngle(UP, Math.PI * .93); this.q.multiply(q1); this.addTrick('Revert', 110); this.emit('revert');
    }
    let turn = this.lean * rate * (this.press ? .4 : 1); // in a butter the stick is mostly for balance
    // Right round and back up the hill is for slashes only
    if (sp > 9 && across * turn > 0 && pipe < .5) turn *= clamp((2 - Math.abs(across)) / .5);
    if (this.help > 0 && Math.abs(I.steer) < .1 && wall < .25 && sp > 6) turn += this.help * clamp(wrapPi(head - this.yaw), -.6, .6) * .55;
    // Setting the edge swings the nose at once, so the first tenth of a second already does something
    const set = this.lean - lean0; if (set * I.steer > 0) turn += set / dt * (this.free ? lerp(F.set, F.hot.set * lerp(.5, 1, quick), hot) : .12);
    if (this.drift > .01) {
      const way = v2.copy(v).addScaledVector(n, -v.dot(n)).normalize(), off = wrapPi(Math.atan2(way.x, -way.z) - head), ahead = -Math.atan2(n.dot(v3.crossVectors(way, f)), way.dot(f));
      let swing = into * lerp(T.driftSlow, T.drift, clamp(sp / 42)) * (.9 + st.edge * .02) * (1 - ice * .2) * (burst ? T.burstDrift : 1);
      if (off * swing > 0) swing *= clamp((1.7 - Math.abs(off)) / .5); // round a corner, not back up the hill
      v.applyAxisAngle(n, -swing * this.drift * dt);
      if (Math.abs(ahead) < 1.5) turn = lerp(turn, swing + (into * T.driftNose - ahead) * 9, this.drift);
    }
    f.applyAxisAngle(n, -turn * dt);

    // Slope, drag, boost
    v1.set(0, -TUNE.gGround, 0).addScaledVector(n, TUNE.gGround * n.y);
    v.addScaledVector(v1, dt * (g1.ramp && v1.dot(v) < 0 ? .3 : 1)); // ramps launch, they don't stall
    if (sp < 13) { // slow boards drift to the fall line
      v2.copy(v1).normalize(); const k = (1 - sp / 13) * v1.length() / 9 * dt * (Math.abs(I.steer) > .2 ? .5 : 1.8);
      f.addScaledVector(v2, k).addScaledVector(n, -f.dot(n)).normalize();
    }
    const G = this.gear; this.mo = brake > .2 ? 0 : Math.min(1, this.mo + dt / 14); this.straightT = Math.abs(I.steer) < .15 ? Math.min(1, this.straightT + dt / .8) : 0;
    const geared = this.gearTop = (1 + (G.top || 0) + (G.mo || 0) * this.mo + (G.straight || 0) * this.straightT) * (this.free ? F.top : 1);
    const top = (1 + (st.speed - 5) * .014) * this.power * geared * (this.rule === 'powers' ? T.powerTop : 1);
    const free = this.od > 0 || this.freeBoost;
    if (!I.boost || free || this.meter > .2) this.dry = false;
    if (this.rule === 'classic' && I.boost && (free || (this.meter > .01 && !this.dry))) {
      this.boosting = true; if (!free && (this.meter = Math.max(0, this.meter - T.boostUse * dt)) <= .01) this.dry = true; // wait for a real push instead of stuttering
      v.addScaledVector(f, T.boostPush * dt * ((free ? 1.12 : 1) * (this.charges >= T.tier2 ? 1.12 : 1)));
    }
    if (this.burning) { this.boosting = true; v.addScaledVector(f, T.burstPush * dt); }
    if (this.strip > 0) v.addScaledVector(f, 11 * dt);
    let vf = v.dot(f);
    if (vf < -1.5) { f.negate(); vf = -vf; this.switch = !this.switch; }
    v2.copy(v).addScaledVector(f, -vf); // sideways slip
    // An edge holds up to a limit. Beyond it the board slides wide, throws up snow and loses speed, so fast corners need a brake, a slash or a drift
    const slip = v2.length(), grip = (8 + st.edge * .5) * (1 - ice * .62);
    const edge = T.hold * (.8 + st.edge * .04) * (1 - ice * .45) * (this.free ? F.hold * (1 - stiff * .52 * F.tuck) : 1 - tuck * .52) * (1 + clamp(wall * 3)) * (1 + Math.max(pipe, this.deep * .3)) * (1 - .9 * this.drift);
    const push = Math.min(slip * (1 - Math.exp(-grip * dt)), edge * dt), loose = clamp((slip - edge / grip * .92) / 5);
    if (slip > 1e-6) v2.multiplyScalar(1 - push / slip);
    this.slide = damp(this.slide, loose, loose > this.slide ? 14 : 7, dt); this.carve = damp(this.carve, clamp(push / dt / T.hold) * clamp(sp / 12), 12, dt);
    vf = Math.sqrt(Math.max(0, vf * vf + lerp(.85, .12, this.slide) * (slip * slip - v2.lengthSq())));
    const k = lerp(T.drag, T.tuckDrag, tuck) / (top * top);
    vf -= (k * vf * vf + T.roll + brake * (1 - .65 * slashing) * T.brake * clamp(vf / 12) + this.carve ** 2 * (3.4 - st.edge * .14) + (.1 * this.drift + drifting) * T.driftScrub + (this.press ? 2 : 0)) * dt;
    vf -= this.over(vf) * dt;
    this.deep = damp(this.deep, this.route || pipe > .5 || g1.ramp ? 0 : clamp((Math.abs(this.p) - M.widthAt(this.s) + .5) / 3), 8, dt);
    vf -= T.powder * this.deep * (1.5 + .13 * vf) * dt * clamp((vf - 9) / 6);
    if (!brake) vf += T.skate * Math.max(0, 1 - vf / (T.skateTop * (this.rule === 'powers' ? 1.17 : 1))) * dt; // skating and pumping: quick to get going, no help at speed
    if (this.driftT > 0 && (!this.dr || I.jump)) vf = this.endDrift(vf);
    // Rolling cleanly from one edge to the other gives a little push
    const on = this.slide < .35 && Math.abs(this.lean) > .55 && tuck < .5 ? Math.sign(this.lean) : 0;
    if (on && on === this.edgeSide) this.edgeT = Math.min(1, this.edgeT + dt); else if (on) { vf += 2.2 * clamp((this.edgeT - .25) * 2) * clamp((46 - vf) / 8); this.edgeSide = on; this.edgeT = 0; } else this.edgeT = Math.max(0, this.edgeT - dt * 1.5);
    v.copy(f).multiplyScalar(Math.max(vf, 0)).add(v2);
    this.slip = slip;

    // Butters keep a combo breathing between jumps
    if (I.grabs && !I.jump && (this.press || !this.dr)) {
      const kind = I.nose || (I.grabs & 5 ? 1 : -1);
      if (!this.press && this.canPress && !this.pressLock) { this.press = kind; this.pressT = 0; this.poise(this.lean * .25); }
      if (this.press) { this.pressT += dt; if (this.sway(dt, I.steer, 1.3)) { this.press = 0; this.canPress = false; this.pressLock = true; this.topple(false); v.multiplyScalar(.86); } }
    } else { this.pressLock = false; }
    if (this.press && (!I.grabs || this.pressLock)) this.endPress();
    if (this.pressLock) this.press = 0;

    // Ollie: hold to load, release to pop
    if (I.jump) {
      if (!this.charge) this.hold(I, false);
      this.charge = Math.min(1, this.charge + dt * (this.free ? F.load : 1.9));
      this.windS = damp(this.windS, this.oldS ? 0 : I.steer, 4, dt); this.windF = damp(this.windF, this.oldF ? 0 : I.pitch, 4, dt);
    } else if (this.charge > 0) {
      const near = this.ramp ? (this.ramp.s + this.ramp.len - this.s) / Math.max(sp, 1) : 9, perfect = near < .11 && this.charge > .5; this.lipT = near + Math.max(0, .5 - this.charge) * .5;
      const pop = this.popFor(this.charge, !this.ramp) * (perfect ? 1.14 : 1); if (perfect) this.nailed();
      // Pop is mostly up, so a kicker adds height rather than throwing riders backwards
      v2.copy(n).lerp(UP, this.ramp ? .6 : .25).normalize();
      if (pipe > .5 && wall > .4) v2.copy(UP);
      const h0 = Math.hypot(v.x, v.z); v.addScaledVector(v2, pop); this.pos.y += .06; if (this.free && !this.ramp && pipe < .5) { const h1 = Math.hypot(v.x, v.z); if (h1 > h0) { v.x *= h0 / h1; v.z *= h0 / h1; } } // up, not on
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
    this.nearThings();
  }
  /** Out of a drift: the longer it held, the harder it throws the rider out of the corner. */
  endDrift(vf) {
    const t = this.driftT; this.driftT = 0; if (t < .45) return vf; const k = clamp((t - .2) / 1.1);
    this.emit('driftKick', { k }); if (t > .8) this.addTrick('Powerslide', 60 + 130 * Math.min(t, 3));
    return vf + TUNE.driftKick * k * clamp((54 - vf) / 10);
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
  plainAir(dt, x) {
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
  /** The boost button in the Keg Run. tap: it was pressed just now. A press in the air waits for the landing, one just before the pause is over waits for that. */
  asked(dt, tap) {
    const J = TUNE.jet; if (this.mode === 'crash' || this.oob > 0 || this.plain) { this.jetAsk = 0; return; } const air = this.mode === 'air';
    if (tap) { this.jetAsk = air ? 9 : J.soon; if (air) this.emit('jetSoon'); } if (!(this.jetAsk > 0) || air) return;
    if (this.jet <= 0) { this.jetAsk = 0; if (!this.fire()) this.emit('jetNo', { why: 'poor' }); return; } if (this.jetAsk > J.soon) this.jetAsk = J.soon;
    if ((this.jetAsk -= dt) <= 0) this.emit('jetNo', { why: 'wait' });
  }
  /** The whole Fuse goes up in one push. It also gets a rider going again who is weighed down. */
  fire() {
    const J = TUNE.jet; if (this.meter < 1 - 1e-6 || this.jet > 0) return false; this.meter = 0; this.jet = J.t; const freed = this.heavy > .3; this.heavy = 0; this.boosting = true;
    if (this.mode === 'rail') this.railV += J.kick; else this.vel.addScaledVector(this.f, J.kick); this.emit('jet', { freed }); return true;
  }
  thrust(dt) {
    if (this.mode === 'crash') { this.jet = 0; return; } this.boosting = true; if (this.mode === 'air' && !this.popped) return; this.jet -= dt; const a = TUNE.jet.a * dt; if (this.mode === 'rail') this.railV += a * .7; else if (this.mode === 'ground') this.vel.addScaledVector(this.f, a); // nothing to push against in the air: the flight stays the one the kegs show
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
    this.hitCd = this.rule === 'powers' ? 7 : 4; return true;
  }
  /** Keg Run: a shove pushes riders aside, it doesn't floor them. */
  jostle(by) { const h = M.headAt(this.s), e = Math.sign(this.p - by.p) || 1; if (this.mode === 'rail') this.balV += e * 4; else { this.vel.x += Math.cos(h) * e * 7; this.vel.z += Math.sin(h) * e * 7; this.vel.x *= .9; this.vel.z *= .9; } this.wobble = Math.max(this.wobble, .5); this.immune = Math.max(this.immune, .8); this.emit('jostled'); }
  dropCombo() { this.combo = { items: [], base: 0, t: 0 }; this.press = 0; }
  splat() { if (this.gear.tough) { this.wobble = .35; this.emit('shrug'); return; } this.dropCombo(); this.wobble = 1; this.rocket = 0; if (this.mode === 'rail') this.railV *= .75; else { this.vel.x *= .72; this.vel.z *= .72; } this.emit('splat'); }
  /** Thrown into the air by a mine. `mess` is unwanted rotation for whoever didn't plant it. */
  launch(up, mess, keep = mess ? .78 : 1) {
    if (this.mode === 'crash' || this.oob > 0) return; if (this.mode === 'rail') { this.scoreGrind(true); this.rail = null; this.railCd = .7; this.railCd2 = 0; }
    if (mess) { this.dropCombo(); this.vel.multiplyScalar(keep); } else if (this.press) this.endPress();
    this.vel.y = Math.max(this.vel.y, 0) + up; this.pos.y += .1; this.takeoff(0, 0, 0); this.oldS = this.oldF = 0; if (mess) { this.wFlip = mess; this.wSpin = mess * .6; } this.emit('launch', { own: !mess });
  }
  /** How hard a jump throws the rider up, m/s. snow: off plain snow, not off a ramp. */
  popFor(c, snow) { const [a, b] = snow && this.free ? TUNE.free.pop : [TUNE.popBase, TUNE.popCharge]; return a + b * c * (.82 + this.stats.air * .036); }
  nailed() { this.vel.addScaledVector(this.f, 2); this.emit('perfect'); }
  /** lead: whatever the game bends about a good jump, towards a rail or back to the middle, its sparks bend too.
   *  hangArc: how well a jump was timed decides how close the sparks come to the flight. off: seconds from the lip. Right at the lip and at race speed they hang exactly on it; early, late or slow, the rider sinks away under them. */
  /** When the kegs come, as parts of the flight. */
  static when(A) { return A.bend ? M.ARC.f2 : M.ARC.f; }
  lead(A) { const F = RiderSim.when(A); const v = this.vel, x = v.x - A.v.x, y = v.y - A.v.y, z = v.z - A.v.z; if (x || y || z) A.at.forEach((o, j) => { const t = (A.end * F[j] - this.airT) * A.w; if (t > 0) { o.x += x * t; o.y += y * t; o.z += z * t; } }); }
  hangArc(off) {
    const A = this.arc, v = this.vel; if (!A || A.fixed) return; const w = clamp(1 - (off - .11) / .24) * clamp((v.length() - 19) / 8); A.w = w; if (!w) return; A.v = v.clone(); A.end = this.ttl + this.airT; const h = 1 / 40; let { x, y, z } = this.pos, vx = v.x, vy = v.y, vz = v.z, t = 0, j = 0;
    const F = RiderSim.when(A);
    while (j < M.ARC.n && t < 6) { const pull = A.bend && A.bend * M.ARC.pull(t / this.ttl, this.ttl); t += h; const hs = Math.hypot(vx, vz), k = hs > TUNE.softCap ? 1 - this.over(hs) * .6 * h / hs : 1, a = pull * h / hs, c = Math.cos(a) * k, s = Math.sin(a) * k, ox = vx; vx = ox * c - vz * s; vz = ox * s + vz * c; vy -= TUNE.gAir * h; x += vx * h; y += vy * h; z += vz * h; if (t >= this.ttl * F[j]) { const o = A.at[j++]; o.x = lerp(o.x, x, w); o.y = lerp(o.y, y + .9, w); o.z = lerp(o.z, z, w); } }
  }
  latePop(dt, I) {
    const h = this.hang; h.t += dt; if (I.jump && h.t < .2) return; this.hang = null;
    const perfect = !I.jump && h.ramp && h.t < .11 && h.c > .5, k = Math.min(1, h.c * 1.4); this.vel.y += this.popFor(h.c, !h.ramp) * (I.jump ? .55 : perfect ? 1.14 : .92); if (perfect) this.nailed();
    this.wSpin += h.s * (TUNE.spinTop * .6 + this.stats.spin * .3) * k; this.wFlip += h.f * (2 + this.stats.spin * .2) * k; this.popped = !h.ramp; this.pred(); this.hop = h.ramp ? 0 : this.small(this.ttl); this.hangArc(h.t); this.emit('takeoff', { t: this.ttl, charge: h.c });
  }
  over(v) { const o = v - TUNE.softCap * Math.max(1, this.power) * (this.gearTop || 1) * (this.rule === 'powers' ? TUNE.powerTop : 1) * (this.push.t > 0 || this.jet > 0 && this.mode !== 'air' ? Math.max(this.push.t > 0 ? this.push.cap : 1, this.jet > 0 ? TUNE.jet.cap : 1) : this.rocket > 0 ? TUNE.rocketCap : this.burning ? TUNE.burstCap : this.strip > 0 ? 1.2 : this.boosting ? 1.1 : 1); return o > 0 ? Math.min(30, TUNE.capDrag * o * o + o * .25) : 0; }
  /** Leaning into a turn over a bump is no spin yet. Whoever loads a jump and holds the stick means it. */
  hold(I, lip) { if (this.fresh) return; this.oldS = lip && Math.abs(I.steer) > .2 ? Math.sign(I.steer) : 0; this.oldF = Math.abs(I.pitch) > .2 ? Math.sign(I.pitch) : 0; }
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

  clearAir() { this.hang = null; this.spin = 0; this.flip = 0; this.grabTime = 0; this.grabName = ''; this.tweak = 0; this.airSupers = []; this.airT = 0; this.flick = null; this.flicked = []; }
  takeoff(ws, wf, charge) {
    if (this.press) this.endPress();
    if (!charge && !this.rail && !this.input.jump) this.hold(this.input, true);
    this.loose = this.mode === 'ground' && !this.ramp; this.popped = !!charge && this.loose; this.mode = 'air'; this.driftT = 0; this.arc = this.aimArc(); this.clearAir(); this.charge = 0; this.super = null;
    const st = this.stats;
    this.wSpin = ws * (TUNE.spinTop * .75 + st.spin * .3) * Math.min(1, .3 + charge * 1.2); this.wFlip = wf * (2 + st.spin * .2) * Math.min(1, charge * 1.4);
    this.windS = this.windF = 0;
    const h = Math.hypot(this.vel.x, this.vel.z);
    if (h > 1) this.airRight.set(-this.vel.z / h, 0, this.vel.x / h);
    this.inPipe = 0; this.crossing = false;
    if (M.pipeAt(this.s) > .5 && Math.abs(this.p) > PIPE_WALL) {
      // Straight up, to come back down onto the same wall. pipeGuide sees to the rest
      const a = M.headAt(this.s), sd = Math.sign(this.p); v2.set(Math.cos(a), 0, Math.sin(a));
      this.vel.addScaledVector(v2, -this.vel.dot(v2)); this.inPipe = sd;
      this.airRight.set(Math.cos(a), 0, Math.sin(a));
    }
    this.pred(); this.hop = charge && !this.ramp ? this.small(this.ttl) : 0; if (charge) this.hangArc(this.lipT); this.emit('takeoff', { t: this.ttl, charge });
  }
  /** The Keg Run: 1 for a hop, 0 for a real jump of t seconds. */
  small(t) { const [a, b] = this.popped ? TUNE.free.hopSnow : TUNE.free.hop; return this.free ? clamp((b - t) / (b - a)) : 0; }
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
    if (this.hop && hs > 1) { const k = Math.max(0, 1 - TUNE.free.hopDrag * TUNE.drag * hs * this.hop * dt); v.x *= k; v.z *= k; } // a hop is no way around what the snow costs
    this.airTurn(dt, hs, I); const A = this.arc?.w && !this.arc.fixed ? this.arc : null; if (A) A.v.copy(v); this.airGuide(dt, hs); this.pipeGuide(dt, I); this.overGap(dt); if (A) this.lead(A);
    if (this.tick % 5 === 0) this.pred(); else this.ttl = Math.max(0, this.ttl - dt);

    this.signatureTrick(dt, I);

    // Grabs
    if (this.flick) { // still holding the button when the board is round: it goes round again
      const k = this.flick; if (!I.drift) k.held = false; if ((k.t += dt) >= k.T) { if (k.held && k.n < 4) { k.t -= k.T; k.n++; k.T = TUNE.flick[k.i].t * .86; this.emit('flickOn', { i: k.i, n: k.n, name: RiderSim.flipName(k) }); } else this.caught(); }
    }
    this.grabNow = this.super || this.flick ? 0 : I.grabs;
    if (this.grabNow) {
      this.grabTime += dt; this.grabName = this.nameGrab(I.grabs); if (I.boost && this.rule !== 'press') this.tweak += dt;
    }

    // Rotation. Letting go near the snow lets the rider spot the landing.
    const maxS = TUNE.spinTop + st.spin * .34, maxF = 4.6 + st.spin * .24, acc = 16 + st.spin, accS = TUNE.spinPick;
    const wS = this.aS * maxS, wF = this.aF * maxF, near = this.ttl < .55;
    const busy = Math.abs(this.aS) > .2 || Math.abs(this.aF) > .2;
    if (Math.abs(this.aS) > .2) this.wSpin += clamp(wS - this.wSpin, -accS * dt, accS * dt); else this.wSpin *= Math.exp(-(this.overRail ? 16 : near ? 11 : TUNE.spinStop) * dt);
    if (Math.abs(this.aF) > .2) this.wFlip += clamp(wF - this.wFlip, -acc * .8 * dt, acc * .8 * dt); else this.wFlip *= Math.exp(-(near ? 9 : 1.9) * dt);
    this.spin += this.wSpin * dt; this.flip += this.wFlip * dt;
    q1.setFromAxisAngle(this.airRight, -this.wFlip * dt); q2.setFromAxisAngle(UP, -this.wSpin * dt);
    this.q.premultiply(q1).multiply(q2).normalize();
    // Coming in with a flip nearly round: finish it for the rider
    const late = this.ttl < .3 && busy && !this.overRail; if (late) { this.wFlip *= Math.exp(-7 * dt); }
    if (this.free) this.lean = damp(this.lean, I.steer, 12, dt);
    if (late || !busy && !this.overRail && (near || this.airT > (this.free ? .02 : .15) && Math.abs(this.wSpin) + Math.abs(this.wFlip) < 1.2)) {
      this.landingPose(q2); const lead = this.free && !late && !this.inPipe ? this.lean * TUNE.free.lead * clamp((this.ttl - .2) * 3) : 0; if (lead) q2.multiply(q1.setFromAxisAngle(UP, -lead)); // the board turns with the stick at once, and comes back straight for the landing
      const ang = this.q.angleTo(q2), k = near && !lead ? 7 + st.guts * .5 : this.steers && (this.dr || this.free) ? this.free ? 9 : 5 : 1.8; // while steering the nose follows the flight
      this.q.slerp(q2, Math.min(1, dt * k * (ang < 2.1 ? 1 : .45)));
    }
    if (this.overRail && !busy && Math.abs(this.wFlip) < 1.5) { // over a rail the board settles along it or across it, whichever is nearer
      const o = v1.set(0, 0, -1).applyQuaternion(this.q), d = this.railDir; let turn = Math.atan2(o.x * d.z - o.z * d.x, o.x * d.x + o.z * d.z); if (Math.abs(turn) > Math.PI / 2) turn -= Math.sign(turn) * Math.PI;
      const to = Math.abs(turn) > .45 ? Math.sign(turn) * Math.PI / 2 : 0; q1.setFromAxisAngle(UP, (to - turn) * Math.min(1, 9 * dt)); this.q.premultiply(q1).normalize();
    }

    M.ground(this.pos.x, this.pos.z, g1); this.s = g1.s; this.p = g1.p; this.overRail = false;
    if (this.railCd <= 0) { const A = this.arc?.w && !this.arc.fixed ? this.arc : null; if (A) A.v.copy(this.vel); this.railPull(dt); if (A) this.lead(A); if (this.findRail()) return; }
    if (this.pos.y <= g1.h) {
      if (g1.ramp && this.pos.y < g1.h - 1.6 && M.rampRise(g1.ramp, g1.s) > 1.8 && this.ramp !== g1.ramp) { this.ramp = null; this.rampSide(g1, this.pos.x, this.pos.z); return; }
      this.land(g1);
    }
    this.hitThings();
  }
  /** Whoever leaves the snow in front of a gap gets over it, also after a hit on the ramp or with a jump that came too early: the flight is stretched just as far as it takes. */
  overGap(dt) {
    if (!this.free || !M.course.gaps) return; const s = this.s, q = M.pits.find(q => s > q.s - 16 && s < q.s + q.len + 1); if (!q) return; const v = this.vel, h = M.headAt(s), x = Math.sin(h), z = -Math.cos(h); let on = v.x * x + v.z * z; if (on < 3) return;
    if (on < 20) { const k = Math.min(20 - on, 30 * dt); v.x += x * k; v.z += z * k; on += k; }
    const e = q.s + q.len + 2.5, T = Math.max(.1, (e - s) / on), need = (M.terrain(e, this.p) + .5 - this.pos.y) / T + TUNE.gAir * T / 2; if (v.y < need) v.y = Math.min(need, v.y + 50 * dt);
  }
  /** The player bends the flight: a little along with every spin, a lot while holding drift. Speed stays as it is, only the way changes. */
  airTurn(dt, hs, I) {
    if (!this.steers || this.plain || this.inPipe || hs < 1 || Math.abs(I.steer) < .1 || (this.overRail && !this.dr)) return; // a quarter turn for a boardslide must not lead away from the rail
    const F = TUNE.free, push = (this.free ? F.air * (this.loose ? 1 + F.carry * clamp(1 - this.airT * 2) : 1) * (1 - F.airSpin * clamp(Math.abs(this.wSpin) / TUNE.spinTop)) : this.dr ? TUNE.airSteerFull : TUNE.airSteer * (1 - .5 * clamp(Math.abs(this.wSpin) / TUNE.spinTop))) * (.85 + this.stats.air * .03), a = I.steer * Math.min(push / hs, this.free ? 2.2 : 1.1) * dt, c = Math.cos(a), s = Math.sin(a);
    for (const v of [this.vel, this.airRight]) { const x = v.x; v.x = x * c - v.z * s; v.z = x * s + v.z * c; } // flips go over the new way ahead
  }
  /** Off a halfpipe wall the rider comes down just under the lip they left, also where the pipe bends. Holding drift takes them across to the other wall. */
  pipeGuide(dt, I) {
    if (!this.inPipe || M.pipeAt(this.s) < .3) return; if (this.dr && !this.crossing && this.airT < .5 && this.ttl > 1.3) this.crossing = true;
    const aim = this.steers && this.dr ? I.steer * 7 : 0, a = M.headAt(this.s), to = clamp((this.crossing ? -this.inPipe * 11.5 : this.inPipe * PIPE_LAND) + aim, -PIPE_LAND, PIPE_LAND); // drift and the stick: come down further in
    v2.set(Math.cos(a), 0, Math.sin(a)); const want = clamp((to - this.p) / Math.max(this.ttl, .2), -16, 16); this.vel.addScaledVector(v2, (want - this.vel.dot(v2)) * (1 - Math.exp(-(this.crossing ? 5 : 9) * dt)));
  }
  /** Bend a long air back toward the course when it would land off the piste. */
  airGuide(dt, hs) {
    if (this.inPipe || hs < 8 || (this.steers && !this.plain && Math.abs(this.input.steer) > .1) || this.landP === undefined || this.magnet > this.tick - 4) return;
    if (this.route && this.landS < this.route.r.s1) return;
    const W = M.widthAt(this.landS) - 5, over = Math.abs(this.landP) - W; if (over < 0) return;
    const a = -Math.sign(this.landP) * clamp(over / 8) * TUNE.airAssist * lerp(.2, 1, this.plain ? 1 : this.help) * dt, c = Math.cos(a), s = Math.sin(a), v = this.vel, x = v.x;
    v.x = x * c - v.z * s; v.z = x * s + v.z * c;
  }
  /** Where the stick points picks the flip trick: alone or left a kickflip, right a heelflip, up an impossible, down a shove-it. */
  static flipOf(I) { const x = I.steer, y = I.pitch; return Math.abs(y) > .4 && Math.abs(y) >= Math.abs(x) ? (y > 0 ? 2 : 3) : x > .4 ? 1 : 0; }
  static flipName(k) { return ['', '', 'Double ', 'Triple ', 'Quad '][k.n] + TUNE.flick[k.i].name; }
  /** A flip trick: the board leaves the feet and turns, straight out of a grab too. True when it started. */
  kick(I, i = -1) {
    if (this.flick || this.super || this.airT < .06 || this.plain) return false; if (i < 0) i = RiderSim.flipOf(I);
    this.flick = { i, t: 0, T: TUNE.flick[i].t, n: 1, held: I.drift }; this.emit('flick', { i, name: TUNE.flick[i].name }); return true;
  }
  /** The board is back under the feet. */
  caught() { const k = this.flick; this.flicked.push({ i: k.i, n: k.n }); this.flick = null; this.emit('caught', { i: k.i, n: k.n, name: RiderSim.flipName(k), more: this.flicked.length }); }
  /** Signature tricks: Fuse lit + boost + grab, in the air or on a rail. */
  signatureTrick(dt, I) {
    const pick = g => g === 1 ? 0 : g === 2 ? 1 : g === 4 ? 2 : g === 8 ? 3 : (g === 3 || g === 12) ? 4 : 5;
    if (this.super) {
      const S = this.super; S.t += dt;
      // Two-grab signatures: the second button may land a moment later
      if (S.t < SUPER_PICK && I.grabs && (I.grabs & S.g) === S.g && I.grabs !== S.g) { S.g = I.grabs; S.i = pick(S.g); this.emit('superStart', { i: S.i }); }
      if (!S.done && S.t >= SUPER_T) {
        S.done = true; this.airSupers.push(S.i);
        if (this.rule === 'burst') this.od = Math.min(TUNE.burstTime, this.od + 1); else if (!this.det) {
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
    if (this.flick) { const k = this.flick, w = k.t / k.T; if (w > .86) this.caught(); else if (k.n > 1 && w < .12) { k.n--; this.caught(); } } // as good as round
    const loose = !!this.flick, late = loose || (this.super && !this.super.done) || (this.grabNow && this.airT > .5 && this.tweak > 0 && this.input.boost);
    this.grabNow = 0;
    if (this.airT > .35 && (tilt > limit || late) && this.cat) { this.cat = false; this.f.copy(v).addScaledVector(n, -v.dot(n)).normalize(); basis(n, this.f, this.q); this.emit('cat'); }
    else if (this.airT > .35 && (tilt > limit || late)) { this.super = this.flick = null; this.crash(loose ? 'The board was still turning' : late ? 'Let go of the board before landing' : 'Land board down'); return; }
    this.super = null; this.mode = 'ground'; this.landT = 0; this.canPress = true; this.reverted = this.airT < .35; this.edgeT = 0;
    const sp = v.length(); v.addScaledVector(n, impact);
    // Steep landings turn the drop into speed
    const flat = v.length(); if (flat < sp) v.setLength(lerp(flat, sp, clamp(.55 - impact * .012, 0, .5)));
    const fw = v2.set(0, 0, -1).applyQuaternion(this.q); fw.addScaledVector(n, -fw.dot(n)).normalize();
    const dir = v3.copy(v).normalize(); let al = fw.dot(dir);
    // Which end leads decides regular or switch
    if (al < 0) { fw.negate(); al = -al; this.switch = !this.switch; q1.setFromAxisAngle(UP, Math.PI); this.q.multiply(q1); }
    const off = Math.acos(clamp(al, 0, 1));
    if (off > 1.05) v.multiplyScalar(.72);
    this.f.copy(fw).lerp(dir, .4); this.f.addScaledVector(n, -this.f.dot(n)).normalize(); // a crooked landing slides
    this.bestAir = Math.max(this.bestAir, this.airT);
    const clean = tilt < .3 && off < .4;
    const scored = this.scoreAir(clean);
    if (clean && scored) v.addScaledVector(this.f, 3.2 * (1 - this.small(this.airT)));
    if (this.short && clean && scored && !this.shell && this.canShell !== false) { this.shell = true; this.emit('shellUp'); }
    if (this.finale && this.det > 0 && this.det <= TUNE.finaleTime && this.airSupers.length) { this.addTrick('Shockwave', TUNE.finalePts); this.det = this.od = 0; this.meter = .5; this.charges = TUNE.tier2; this.emit('shockwave'); this.emit('detEnd'); }
    this.emit('land', { impact, clean, scored, air: this.airT, sketchy: off > 1.05 });
  }
  /** Turn what happened in the air into a named trick. */
  scoreAir(clean) {
    const half = Math.floor((Math.abs(this.spin) + .7) / Math.PI), flips = Math.floor((Math.abs(this.flip) + 1.1) / TAU);
    const parts = []; let pts = 0;
    if (flips) { parts.push(['', '', 'Double ', 'Triple ', 'Quad '][Math.min(flips, 4)] + (this.flip > 0 ? 'Frontflip' : 'Backflip')); pts += 520 * Math.pow(flips, 1.55); }
    if (half) { parts.unshift(`${half * 180}`); pts += 110 * Math.pow(half, 1.45); }
    if (half && flips) pts *= 1.2;
    let fp = 0; const kinds = new Set(); for (const k of this.flicked) { const f = TUNE.flick[k.i], n = this.reps['*' + f.name] = (this.reps['*' + f.name] || 0) + 1; parts.push(RiderSim.flipName(k)); if (kinds.size && !kinds.has(k.i)) this.combo.items.push(f.name); kinds.add(k.i); fp += f.pts * k.n ** 1.3 * Math.max(.2, .8 ** (n - 1)); } // the same flip over and over is worth less and less, every other one in the same jump is one more in the combo
    pts += fp * (1 + .3 * Math.max(0, kinds.size - 1));
    if (this.airSupers.length) { for (const i of this.airSupers) parts.push(SUPERS[i]); pts += this.superPts(); }
    if (this.crossing) { parts.push('Transfer'); pts += 380; }
    if (this.grabTime > .22) { parts.push((this.tweak > .25 ? 'Tweaked ' : '') + this.grabName); pts += 120 + Math.min(this.grabTime, 3) * 330 + Math.min(this.tweak, 2.5) * 260; }
    if (!parts.length) { if (this.airT < 1.4) return false; parts.push('Big Air'); }
    pts += Math.max(0, this.airT - .8) * 130; if (clean) pts *= 1.15;
    const names = this.flicked.map(RiderSim.flipName); this.addTrick(parts.join(' '), pts, parts.filter(p => !names.includes(p)).join(' ')); return true; // a flip in front does not make an old trick new
  }
  /** Live label for the HUD while airborne. */
  airLabel() {
    const a = []; const half = Math.floor((Math.abs(this.spin) + .7) / Math.PI), flips = Math.floor((Math.abs(this.flip) + 1.1) / TAU);
    if (half) a.push(half * 180); if (flips) a.push((flips > 1 ? flips + '× ' : '') + (this.flip > 0 ? 'Frontflip' : 'Backflip'));
    for (const k of this.flicked) a.push(RiderSim.flipName(k)); for (const i of this.airSupers) a.push(SUPERS[i]);
    if (this.super && !this.super.done) a.push(SUPERS[this.super.i]); else if (this.grabTime > .2) a.push(this.grabName);
    return a.join(' ');
  }

  // ---- balance ----
  /** Start balancing: `lean` is how far off centre the rider begins, -1 to 1. */
  poise(lean) { this.bal = clamp(lean, -.55, .55); this.balV = 0; this.balT = 0; this.balP = this.rnd() * TAU; }
  /** An upside-down pendulum: it tips further by itself, the stick pushes back, and the longer it goes the harder it pulls.
      The first moments hold still, so a short grind or butter needs no skill. True when the rider slips. */
  sway(dt, steer, hard) {
    const B = this.free && this.mode === 'rail' ? TUNE.railFree : TUNE.balance, calm = this.easy ? .35 : 1; this.balT += dt; const k = Math.min(2.2, Math.max(0, this.balT - B.grace) / B.build), g = this.stats.guts * .03;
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
    if (this.airT < .12) return; const q = this.nearRail(this.plain ? 8 : 2.6), big = q?.r.fast; if (!q || this.pos.y < r1.y - .1 || this.pos.y > r1.y + (big ? 24 : 5)) return;
    const l = Math.hypot(r1.tx, r1.tz) || 1, nx = -r1.tz / l, nz = r1.tx / l, off = (this.pos.x - r1.x) * nx + (this.pos.z - r1.z) * nz, vl = this.vel.x * nx + this.vel.z * nz; if (Math.abs(vl) > (big ? 12 : 7) && vl * off > 0) return; if (big) { this.magnet = this.tick; // the rail after a high pass is hard to miss: the rider falls onto it faster than usual, and only waits above it while still beside the line
      const F = TUNE.fastRail, h = this.pos.y - r1.y, along = this.vel.x * r1.tx + this.vel.y * r1.ty + this.vel.z * r1.tz, fall = this.vel.y - r1.ty * along, most = Math.abs(off) > 1 ? clamp(h * 2.5 - 1, 0, F.top) : F.top;
      this.vel.y += fall > -most ? -Math.min((fall > 0 ? F.rise : F.pull) * dt, fall + most) : Math.min(60 * dt, -most - fall);
    }
    const a = clamp(-off * (big ? 30 : 16) - vl * (big ? 10 : 7), big ? -46 : -20, big ? 46 : 20) * dt; this.vel.x += nx * a; this.vel.z += nz * a;
    (this.railDir ||= new Vector3()).set(r1.tx, r1.ty, r1.tz); this.overRail = !this.plain && Math.abs(off) < 1.5 && this.pos.y < r1.y + 3; // the angle of the board is the rider's to choose now
  }
  /** Coming down on a rail from a jump. */
  findRail() {
    const v = this.vel, q = this.nearRail(1.35); if (!q || this.airT < .1 || this.flick) return false; const { r, d } = q;
    const dx = this.pos.x - r1.x, dz = this.pos.z - r1.z, dy = this.pos.y - r1.y, l = Math.hypot(r1.tx, r1.tz) || 1;
    const along = v.x * r1.tx + v.y * r1.ty + v.z * r1.tz, fall = v.y - r1.ty * along; if (dy > .45 || dy < -.5 || fall > .6 || along < this.speed * .45 || along < 4) return false;
    const off = (-dx * r1.tz + dz * r1.tx) / l, back = this.railCd2 > 0 && this.railMem?.r === r;
    // How the board points when it touches decides the first grind
    v1.set(0, 0, -1).applyQuaternion(this.q); let turn = Math.atan2(v1.x * r1.tz - v1.z * r1.tx, v1.x * r1.tx + v1.z * r1.tz); if (Math.abs(turn) > Math.PI / 2) turn -= Math.sign(turn) * Math.PI; // either end may lead
    const side = !this.plain && (Math.abs(turn) > .6 || (Math.abs(turn) > .3 && Math.abs(this.wSpin) > 4 && this.wSpin * turn < 0));
    this.super = null; const scored = this.airT > .3 && this.scoreAir(false); this.bestAir = Math.max(this.bestAir, this.airT);
    this.mode = 'rail'; this.rail = r; this.railD = d; this.railV = Math.max(along, 11); this.railT = 0; this.railPts = 0; this.segT = 0; this.clearAir(); this.charge = 0; this.oldG = this.hands(this.input);
    if (!back) this.railMem = { r, done: new Set() }; const t = this.balT; this.poise(clamp(off * .3, -.35, .35)); if (back) this.balT = Math.max(0, t * .6); // hopping resets some of the wobble, not all
    this.railStyle = side ? 'Boardslide' : '50-50'; this.railTurn = turn > 0 ? 1 : -1; this.railA = turn; this.tipT = 0; this.tip = 0;
    this.emit('rail', { scored }); return true;
  }
  /** Put the grind so far into the combo. Each kind counts once per rail. */
  scoreGrind(last) {
    const done = this.railMem.done, n = this.railStyle, su = this.airSupers.map(i => SUPERS[i]);
    if (su.length || (this.segT > .28 && !done.has(n)) || (last && !done.size && this.railT > .12)) { done.add(n); this.addTrick([...su, n].join(' to '), 70 + this.railPts + this.superPts()); }
    this.airSupers = []; this.railPts = 0; this.segT = 0;
  }
  /** Which grinds the hands ask for, as bits: a person says so directly, a computer rider uses the grab bits. */
  hands(I) { return I.grind === undefined ? I.grabs : I.grind ? 1 << (I.grind - 1) : 0; }
  grind(dt, I) {
    const r = this.rail; this.railT += dt; this.segT += dt; this.airT = 0;
    this.railD += this.railV * dt; M.railPoint(r, this.railD, r1);
    this.railV += (-TUNE.gGround * r1.ty * .8 - .5 - .0025 * this.railV * this.railV) * dt;
    if (this.burning) { this.boosting = true; this.railV += 10 * dt; }
    else if (this.rule === 'classic' && I.boost && (this.od > 0 || this.meter > .01)) { this.boosting = true; if (!this.od) this.meter = Math.max(0, this.meter - TUNE.boostUse * dt); this.railV += TUNE.boostPush * dt; }
    if (r.fast) this.railV += Math.max(0, 60 - this.railV) * .55 * dt; // greased rails: faster the longer you stay on
    this.railV = Math.max(this.railV, 11); this.lean = 0;
    this.signatureTrick(dt, I);
    // A grab switches the grind, the new one unsettles the board a little. So does the stick: forward stands on the nose, back on the tail
    const now = this.hands(I), hit = now & ~this.oldG; this.oldG = now; let g = hit & 1 ? 1 : hit & 2 ? 2 : hit & 4 ? 3 : hit & 8 ? 4 : 0;
    const tip = Math.abs(I.pitch) > .55 && Math.abs(I.pitch) > Math.abs(I.steer) ? (I.pitch > 0 ? 1 : 2) : 0; this.tipT = tip && this.railT > .15 ? this.tipT + dt : 0; if (!tip) this.tip = 0;
    if (!this.super && !this.plain && (g || (this.tipT > .1 && tip !== this.tip))) {
      let next; if (g) next = GRINDS[g] === this.railStyle ? GRINDS[0] : GRINDS[g]; else { this.tip = tip; next = GRINDS[tip]; }
      this.scoreGrind(false); this.railStyle = next; this.balV += (this.rnd() < .5 ? -1 : 1) * .55 * (this.easy ? .3 : 1); this.emit('grind', { name: next });
    }
    this.railA = damp(this.railA, this.railStyle === 'Boardslide' ? this.railTurn * Math.PI / 2 : this.railStyle === 'Bluntslide' ? -this.railTurn * Math.PI / 2 : 0, 11, dt);
    this.railPts += dt * (this.railMem.done.has(this.railStyle) ? 90 : this.railStyle === '50-50' ? 300 : 430);
    this.pos.set(r1.x, r1.y + .045, r1.z);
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
    this.mo = 0; this.meter = Math.max(0, this.meter - .2); if (this.burning) this.od = Math.max(.01, this.od - 2); this.emit('crash', { why, lost });
    this.tumbleW = new Vector3(-6 - this.rnd() * 5, (this.rnd() - .5) * 5, (this.rnd() - .5) * 6);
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
      this.passed.add(o); this.pos.x = o.x + nx * R; this.pos.z = o.z + nz * R; // touched: no close call
      if (into > 0) { this.vel.x += nx * into * 1.4; this.vel.z += nz * into * 1.4; }
      const fast = this.speed; if (into > 0) this.vel.multiplyScalar(1 - Math.min(.35, into * .02)); // a scrape costs speed, only head-on is a crash
      if (into > 14 && into > fast * .45 && this.immune <= 0) { this.emit('hit', { kind: o.kind }); this.crash('Steer around the ' + (M.course.words?.[o.kind] || { tree: 'trees', rock: 'rocks', spire: 'ice', car: 'cars', barrier: 'barriers' }[o.kind] || 'obstacles')); return; }
      if (this.mode === 'ground') { this.f.copy(this.vel).addScaledVector(this.n, -this.vel.dot(this.n)).normalize(); }
    }
    if (walls()) this.hitWalls();
  }
  /** Close past a tree or a rock at speed is worth something, once each. */
  nearThings() {
    if (this.plain) return; if (this.mode !== 'ground' || this.speed < 20) { this.passing = null; return; }
    const b = Math.floor(this.s / 20); let now = null;
    for (let i = b; i <= b + 1 && !now; i++) for (const o of M.obBucket.get(i) || []) { if (o.s <= this.s - 1.5 || this.passed.has(o)) continue; const d = Math.hypot(this.pos.x - o.x, this.pos.z - o.z) - o.r * o.scale - .45; if (d < 1.3 && d > .02) { now = o; break; } }
    const q = this.passing; if (q && now !== q && !this.passed.has(q)) { this.passed.add(q); if (this.s > q.s) { this.addTrick('Close Call', 140); this.emit('closeCall'); } }
    this.passing = now;
  }
  /** Things that hang over the piste are for looks, and nobody can plan a jump around them: a rider in the air slips just over or under. */
  duck() {
    const v = this.vel, fast = v.length(), P = this.pos; if (fast < 8) return; const dt = .7 / fast;
    for (let t = dt; t < (this.free ? 1 : .55); t += dt) {
      const x = P.x + v.x * t, y = P.y + 1.1 + v.y * t - TUNE.gAir * .5 * t * t, z = P.z + v.z * t; if (!ball(x, y, z, .95)) continue;
      const k = .9 / fast, ax = v.x * k, ay = v.y * k, az = v.z * k;
      const roof = this.free && (M.sectionAt(this.s + 40).tunnel || M.course.holes?.some(g => g.s - this.s < 170 && this.s < g.to)); // a tunnel or a house has no way over the top
      for (let off = .5; off < (this.free ? 34 : 7); off += .5) for (const way of [-1, 1]) {
        if (way > 0 && (roof || off > 7)) continue; const h = y + off * way; if (h - 1.1 < M.ground(x, z, g1).h + 1) continue;
        if (ball(x, h, z, .95) || ball(x + ax, h + ay, z + az, .95) || ball(x - ax, h - ay, z - az, .95)) continue;
        v.y += clamp((off + .4) * way / t, -26, 26) * Math.min(1, STEP * 9); return;
      }
      return;
    }
  }
  /** Walls, pillars and roofs of the city. Sliding along one costs a little speed, a roof only pushes down, and flat against a wall at speed is a crash. */
  hitWalls() {
    if (this.oob > 0) return; if (this.pinch > 0) { this.squeeze(); return; } const v = this.vel, P = this.pos, step = v.length() * STEP, over = this.mode === 'air' && Math.abs(this.p) < M.widthAt(this.s) + 3 && P.y - M.terrain(this.s, this.p) > 3.5; // signs and beams across the piste
    if (over) this.duck(); let px = 0, py = 0, pz = 0;
    for (const h of [.85, 1.4]) for (const ago of [.5, 0]) { // at full speed a step is longer than a pillar is thin, so look halfway as well
      if (ago && step < .35) continue; const b = STEP * ago; if (!ball(P.x - v.x * b + px, P.y - v.y * b + h + py, P.z - v.z * b + pz, .35)) continue;
      let { depth, x, y, z } = touch, through = false; if (x * v.x + y * v.y + z * v.z > 0 && step > .35) { x = -x; y = -y; z = -z; through = true; } // already through to the far side
      const d = through ? .35 + depth : depth; px += x * d; py += y * d; pz += z * d;
      const into = -(v.x * x + v.y * y + v.z * z), fast = this.speed, push = k => { v.x += x * into * k; v.y += y * into * k; v.z += z * into * k; }; if (into <= 0) continue;
      if (over) { push(1.02); v.multiplyScalar(.985); this.wallHit = into; continue; } // brushed something up there after all: that costs speed and height, never the run
      if (this.free && Math.abs(y) <= .6 && into > 7) { this.glance(x, z, into, fast); continue; }
      push(1.15); if (Math.abs(y) > .6) continue; v.multiplyScalar(1 - Math.min(.25, into * .011)); this.wallHit = into;
      if (into > 20 && into > fast * .68 && this.immune <= 0) { P.x += px; P.y += py; P.z += pz; this.emit('hit', { kind: 'barrier' }); this.crash('Into the wall'); return; } // more than about 43 degrees into it
    }
    if (!px && !py && !pz) { this.wallT = Math.max(0, this.wallT - STEP * .5); return; }
    if (this.mode === 'ground') py = 0; P.x += px; P.y += py; P.z += pz;
    if (this.mode === 'ground') { const k = v.dot(this.n); v4.copy(v).addScaledVector(this.n, -k); if (v4.lengthSq() > 1) this.f.copy(v4).normalize(); }
    this.wallT += STEP; if (this.free && this.wallT > .3 && this.speed < 7) this.pinch = .35;
    if (this.wallT > 1.2 && this.speed < 7) { this.wallT = 0; this.fall('Stuck'); } // wedged somewhere: back to the piste
  }
  /** Nose against something and no speed left: slip past it, back towards the middle and down the track. */
  squeeze() {
    this.pinch -= STEP; const h = M.headAt(this.s), sg = -Math.sign(this.p), v = this.vel, up = v.y; v.set(Math.sin(h) * 8 + Math.cos(h) * sg * 6, up, -Math.cos(h) * 8 + Math.sin(h) * sg * 6);
    if (this.mode === 'ground') { v4.copy(v).addScaledVector(this.n, -v.dot(this.n)); this.f.copy(v4).normalize(); v.copy(v4); }
  }
  /** Off a wall in the main mode: no crash and no standing still with the nose against it. The harder the hit, the more speed it costs, and the rider leaves along the wall, down the mountain. */
  glance(x, z, into, fast) {
    const v = this.vel, l = Math.hypot(x, z) || 1, nx = x / l, nz = z / l, h = M.headAt(this.s), a = Math.abs(this.p) > 6 ? -Math.sign(this.p) * .5 : 0; let wx = Math.sin(h) + Math.cos(h) * a, wz = -Math.cos(h) + Math.sin(h) * a;
    const k = wx * nx + wz * nz; if (k < 0) { wx -= nx * k; wz -= nz * k; } let w = Math.hypot(wx, wz); if (w < .15) { const e = this.p > 0 ? -1 : 1; wx = -nz * e * (nz < 0 ? 1 : -1); wz = nx * e * (nz < 0 ? 1 : -1); w = Math.hypot(wx, wz) || 1; }
    const hard = clamp(into / Math.max(fast, 1)), keep = Math.max(7, fast * lerp(.95, .4, hard)); v.set(wx / w * keep + nx * 3, Math.min(v.y, 2), wz / w * keep + nz * 3); this.wallHit = into; if (hard > .5 && fast > 14 && !(this.tick - this.bumped < 90)) { this.bumped = this.tick; this.emit('hit', { kind: 'barrier' }); }
  }
  bounds() {
    const W = M.widthAt(this.s), a = Math.abs(this.p), side = M.sideAt(this.s, this.p > 0);
    if (M.course.city) {
      const wall = M.wallAt(this.s) - .6;
      if (wall > 0 && a > wall && side > 0) { // a house: slide along it, or go flat against it
        const h = M.headAt(this.s), sg = Math.sign(this.p), ox = Math.cos(h) * sg, oz = Math.sin(h) * sg, into = this.vel.x * ox + this.vel.z * oz; this.pos.x -= ox * (a - wall); this.pos.z -= oz * (a - wall);
        if (into > 0) {
          this.vel.x -= ox * into * 1.35; this.vel.z -= oz * into * 1.35; this.wallHit = into;
          if (into > 20 && into > this.speed * 1.1 && this.immune <= 0 && this.mode !== 'crash') { this.emit('hit', { kind: 'barrier' }); this.crash('Into the wall'); return; }
          if (this.mode === 'ground') this.f.copy(this.vel).addScaledVector(this.n, -this.vel.dot(this.n)).normalize();
        }
      }
      if (side < 0 && a > W + 2.6 && this.pos.y < M.baseY(this.s) - Math.min(5, M.deckAt(this.s) * .6)) { this.fall('Over the edge'); return; }
    }
    if (M.gates.length || M.course.solid || M.course.kerb) this.keepIn(side, a); if (M.course.kerb) this.onRoof(side, a, W);
    const q = M.pitAt(this.s);
    if (q) { const lip = lerp(M.baseY(q.s), M.baseY(q.s + q.len), clamp((this.s - q.s) / q.len)); if (this.pos.y < lip - 5) { this.fall('Fell in the gap'); return; } }
    if (side < 0 && a > W + 9 && this.pos.y < M.baseY(this.s) - 7) { this.fall('Off the mountain'); return; }
    if (a > W + 34 || this.pos.y < M.terrain(this.s, this.p) - 14) this.fall('Out of bounds');
  }
  /** The snow kerb along a roof leads a rider who comes too wide back along the edge, also where a wide place narrows into a roof. In the air only corners hold somebody, because there the roof turns away below: on a straight roof a jump can go over the edge. */
  onRoof(side, a, W) {
    if (M.sideAt(this.s + 55, this.p > 0) < .3) { const w = M.widthAt(this.s + 55) + 4; if (side >= .3 || w < W) W = Math.min(W, w); } else if (side >= .3) return; if (a < W - 8) return;
    if (this.mode === 'ground') this.kerb(W + .8 - a); else if (this.mode === 'air' && [-60, 0, 45].some(d => M.sectionAt(this.s + d).bend)) this.kerb(W + 1 - a, true);
  }
  /** room: metres left to the top of the kerb. */
  kerb(room, up) {
    const v = this.vel, h = M.headAt(this.s), sg = Math.sign(this.p), ox = Math.cos(h) * sg, oz = Math.sin(h) * sg, k = v.x * ox + v.z * oz - clamp(room * 4, -13, 60); if (k <= 0) return;
    v.x -= ox * k; v.z -= oz * k; if (up) return; v4.copy(v).addScaledVector(this.n, -v.dot(this.n)); if (v4.lengthSq() > 1) this.f.copy(v4).normalize();
  }
  /** Where the track goes through a hole, nobody flies over it or past it, and a bank leads back to the piste before the trees begin. An open edge stays open. */
  keepIn(side, a) {
    const v = this.vel, h = M.headAt(this.s), W = M.widthAt(this.s), along = v.x * Math.sin(h) - v.z * Math.cos(h); let lim = W + 10.5, hole = false;
    for (const g of M.gates) {
      const d = g.s - this.s; if (d > 170 || this.s > g.to) continue; if (d < 100) { lim = Math.min(lim, lerp(g.w, lim, clamp(d / 100))); hole = true; }
      if (this.mode === 'air') underRoof(g, this.s, a, this.pos, v, along);
    }
    if (a < lim - 8 || side < -.3 && !hole || this.route || M.routeNear(this.s, this.p, 6)) return;
    const sg = Math.sign(this.p), ox = Math.cos(h) * sg, oz = Math.sin(h) * sg, k = v.x * ox + v.z * oz - clamp((lim - a) * 3, -12, 60); if (k <= 0) return;
    v.x -= ox * k; v.z -= oz * k; if (this.mode === 'ground') { v4.copy(v).addScaledVector(this.n, -v.dot(this.n)); if (v4.lengthSq() > 1) this.f.copy(v4).normalize(); }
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
  /** The ramp just ahead or underfoot, and where its sparks hang for this rider: on the flight of a perfect jump at the speed they have now. */
  aimArc(reach = 22) {
    const k = M.kickers.find(k => k.sparks && this.s < k.s + k.len + 3 && this.s > k.s - reach && Math.abs(this.p - k.p) < k.w / 2 + (this.s < k.s ? 2.5 : .5)); if (!k) return null; if (this.free) return this.kegs?.k === k ? this.kegs : this.hangs(k); // see kegs.js
    const v = this.vel, rel = clamp(wrapPi(Math.atan2(v.x, -v.z) - M.headAt(this.s)), -.6, .6), W = Math.max(0, k.w / 2 - .7); const bend = this.free ? M.bendOf(k) : 0; return { k, bend, at: M.arcOver(k, v.length(), rel, clamp(this.p + (k.s + k.len - this.s) * Math.tan(rel), k.p - W, k.p + W), this.popFor(1) * 1.14, bend) };
  }
  /** The Keg Run: the kegs over ramp k as they hang for this rider. */
  hangs(k) { return this.kegs = { k, bend: M.bendOf(k), at: k.sparks.map(i => { const { x, y, z } = M.pickups[i]; return { x, y, z }; }), w: 1, fixed: true, v: k.pace, to: k.pace }; }
  /** On the way to a ramp the kegs slide out or in to the rider's speed. From the lip on they stay where they are. */
  keep(dt) {
    const near = this.tick % 4 === 0 && this.mode !== 'air' && this.aimArc(90), A = this.kegs; if (!A || !A.k.arcs) return; const lip = A.k.s + A.k.len;
    if (this.s < lip + 1 && this.mode !== 'air') A.to = Math.hypot(this.vel.x, this.vel.z); else if (this.s > lip + 260 || this.s < lip - 120) { this.kegs = null; return; }
    if (this.tick % 4 === 0 && !near && this.mode !== 'air' && this.s < lip) { this.kegs = null; return; } if (Math.abs(A.to - A.v) < .02) return; A.v += (A.to - A.v) * (1 - Math.exp(-9 * dt)); kegsAt(A.k, A.v, A.at);
  }
  collect() {
    const P = M.pickups, A = this.arc; let lo = 0, hi = P.length; while (lo < hi) { const m = (lo + hi) >> 1; if (P[m].s < this.s - 4) lo = m + 1; else hi = m; }
    for (let i = lo; i < P.length && P[i].s < this.s + 4; i++) if (!P[i].k) { if (this.reach(P[i], i)) this.fill(.035); } else if (this.free && P[i].k !== this.kegs?.k) this.keg(P[i], i);
    if (this.free) { const K = this.kegs; if (K) for (let j = 0; j < K.at.length; j++) this.keg(K.at[j], K.k.sparks[j], K.k); return; } if (A && this.mode === 'air') A.at.forEach((o, j) => { if (!this.reach(o, A.k.sparks[j], 6.4, .38)) return; this.fill(.02); A.n = (A.n || 0) + 1; if (A.n === M.ARC.n) { this.fill(.06); this.emit('arc', { bend: 0 }); } });
  }
  keg(o, i, k = o.k) { if (!this.reach(o, i, TUNE.free.reach, TUNE.free.high, k)) return; const z = M.bendOf(k); this.fill(z ? .03 : .02); if (k.sparks.every(j => this.taken.has(j))) { this.fill(z ? .15 : .06); this.emit('arc', { bend: z, fuse: this.gain(z ? .3 : .16) }); } }
  reach(o, i, R = 4.4, up = .5, k = o.k) {
    if (this.taken.has(i)) return false; const dx = o.x - this.pos.x, dy = o.y - this.pos.y - .9, dz = o.z - this.pos.z; if (dx * dx + dy * dy * up + dz * dz >= R) return false;
    this.taken.add(i); if (this.combo.items.length) this.combo.t = Math.max(this.combo.t, 1.4); this.emit('pickup', { i, x: o.x, y: o.y, z: o.z, n: k ? k.sparks.filter(j => this.taken.has(j)).length - 1 : this.arc?.n || 0 }); return true;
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
    for (const b of list) if (b !== a && !(b.player && !a.player && !a.soft) && b.mode !== 'crash' && b.immune <= 0 && b.oob <= 0) { const d = a.pos.distanceTo(b.pos); if (d < best) { best = d; hit = b; } }
    a.emit('shove', { hit: !!hit });
    if (a.soft) a.onShove?.(hit); if (hit && hit.soft) { hit.jostle(a); a.shoveCd = 2.4; a.addTrick('Shove', 200); continue; }
    if (hit && hit.short && !hit.struck()) continue;
    if (hit) { hit.crash('Knocked down'); hit.grudge = a.player ? null : a; a.emit('floored', { who: hit }); a.addTrick('Takedown', 500); a.fill(.12); }
  }
}
