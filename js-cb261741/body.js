// A human skeleton that bends the way people do: a curved back, collarbones that follow the arms, twist spread along the limbs, wrists
// with limits and fingers that close. Poses say where things should be; solve() finds joints that can do it. It came from the Unreal version.
//
// Every bone's resting rotation is none, so a bone's rotation is how far it turned from the resting pose. The body faces +x, y is up,
// and the side with index 0 (the front foot of a regular rider, its left) is at -z.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
/** Working values, handed out in order and taken back when a solve starts, so that nothing is left behind for the browser to clean up. */
const VP = [], QP = []; let vi = 0, qi = 0;
const v = (x, y, z) => { const o = VP[vi] ||= V(); vi++; return o.set(x || 0, y || 0, z || 0); }, vc = a => v(a.x, a.y, a.z), qn = () => { const o = QP[qi] ||= Q(); qi++; return o.identity(); };

// ---- bones ----
export const B = { pelvis: 0, spine1: 1, spine2: 2, spine3: 3, spine4: 4, spine5: 5, neck1: 6, neck2: 7, head: 8 }, SIDE = 9, N = 31;
/** Within a side. Limbs have three bones for each stretch (its start, middle and end), so that twist spreads out. Fingers: thumb first, three each. */
export const P = { clav: 0, armA: 1, armM: 2, armE: 3, foreA: 4, foreM: 5, foreE: 6, hand: 7, finger: 8, thighA: 23, thighM: 24, thighE: 25, shinA: 26, shinM: 27, shinE: 28, foot: 29, ball: 30 };
export const BONES = SIDE + 2 * N, side = (i, part) => SIDE + i * N + part;

// ---- where the joints are at rest, in metres, for someone of standard size: arms half down, legs nearly straight ----
export const REST = [], ARM0 = [], HAND0 = [];
{
  REST.push(...[[0, .945], [-.008, .985], [-.016, 1.05], [-.018, 1.125], [-.014, 1.205], [-.008, 1.3], [-.018, 1.43], [-.006, 1.48], [.008, 1.535]].map(([x, y]) => V(x, y, 0)));
  for (const s of [-1, 1]) {
    const at = (x, y, z) => V(x, y, z * s), d0 = at(-.04, -.70, .71).normalize(), d1 = at(.17, -.70, .69).normalize(), sh = at(-.012, 1.385, .183), el = sh.clone().addScaledVector(d0, .285), wr = el.clone().addScaledVector(d1, .252), mid = (a, b) => a.clone().lerp(b, .5);
    // The hand's own directions: along the fingers, towards the thumb, and out of the palm
    const y = d1.clone(), z = V(1, 0, 0).addScaledVector(y, -y.x).normalize(), palm = V().crossVectors(z, y).multiplyScalar(s), inHand = (x, a, b) => wr.clone().addScaledVector(palm, -x).addScaledVector(y, a).addScaledVector(z, b);
    if (palm.z * s > 0) palm.negate();
    const F = [[[-.012, .022, .030], [-.024, .054, .050], [-.031, .084, .058]], [[0, .089, .028], [-.001, .125, .031], [-.005, .149, .032]], [[.002, .093, .006], [.001, .133, .006], [-.003, .160, .006]], [[0, .089, -.016], [-.001, .126, -.018], [-.005, .150, -.019]], [[-.004, .081, -.036], [-.005, .110, -.040], [-.009, .129, -.042]]];
    const hp = at(0, .9, .095), kn = at(.015, .49, .13), an = at(-.02, .095, .155);
    REST.push(at(0, 1.395, .025), sh, mid(sh, el), el, el, mid(el, wr), wr, wr, ...F.flat().map(p => inHand(...p)), hp, mid(hp, kn), kn, kn, mid(kn, an), an, an, at(.12, .02, .158));
    HAND0.push({ along: y, thumb: z, palm: palm.clone(), at: wr });
  }
}
const len = (a, b) => REST[a].distanceTo(REST[b]);
export const LEG = len(side(0, P.thighA), side(0, P.shinA)) + len(side(0, P.shinA), side(0, P.foot)), ARM = len(side(0, P.armA), side(0, P.foreA)) + len(side(0, P.foreA), side(0, P.hand)), ANKLE = REST[side(0, P.foot)].y;

// ---- poses ----
/** A hand in the air: where from the shoulder (ahead, up, outwards, in arm lengths), and what elbow, palm, wrist and fingers do. */
const free = (x, y, z, elbow = 0, roll = 0, bend = 0, curl = .32) => ({ reach: V(x, y, z), elbow, roll, bend, curl, hold: 0, grip: V(), palm: V(0, 1, 0), point: V(0, 0, -1) });
/** A hand on the board: the palm against the edge, the fingers wrapped around it. */
const grab = (grip, palm, point = [0, -1, 0], elbow = 0) => ({ reach: V(.5, -.8, .1), elbow, roll: 0, bend: 0, curl: .62, hold: 1, grip: V(...grip), palm: V(...palm), point: V(...point) });
/** hips: x and z in metres, y in leg lengths above the bindings. fold: how far the chest leans over the toes, lean: towards the nose. twist: the
    chest turned to the nose. round: how much of the fold the back does. hip: how much of the twist the hips take. knees: how far apart.
    tilt, tip: the board pulled up under the rider, its toe edge or its nose up. */
const pose = (hips, fold, lean, twist, round, hip, knees, front, back, tilt = 0, tip = 0) => ({ hips: V(...hips), fold, lean, twist, round, hip, knees, tilt, tip, hand: [front, back] });
const E = .135, END = .755;
export const POSES = {
  ride: pose([-.10, .80, .02], .42, .02, .62, .45, .45, .30, free(.36, -.50, .42, .25), free(.34, -.62, .30, .20)),
  tuck: pose([-.17, .58, .05], .92, .18, .95, .50, .55, .25, free(.66, -.30, .02, .10, -.2), free(.10, -.48, .22, .05, 0, 0, .7)),
  charge: pose([-.18, .55, 0], .80, 0, .40, .45, .45, .40, free(.05, -.70, .45, .10), free(-.10, -.66, .50, .10)),
  brake: pose([-.30, .66, .06], .62, -.06, .50, .40, .45, .35, free(.42, -.18, .62, .55), free(.30, -.12, .66, .55)),
  air: pose([-.08, .62, 0], .50, .04, .50, .50, .45, .45, free(.36, -.24, .62, .40), free(.24, -.16, .68, .40)),
  flip: pose([-.12, .50, 0], .95, 0, .20, .60, .40, .35, free(.52, -.50, .12, .10), free(.52, -.50, .12, .10)),
  rail: pose([-.10, .70, 0], .36, 0, .50, .40, .45, .45, free(.28, -.16, .80, .35), free(.12, -.10, .84, .35)),
  nose: pose([-.10, .72, -.17], .36, -.10, .60, .40, .45, .35, free(.30, -.05, .74, .40), free(.16, -.34, .72, .30)),
  tail: pose([-.10, .72, .17], .36, .14, .60, .40, .45, .35, free(.36, -.30, .66, .30), free(.14, .02, .78, .40)),
  shove: pose([-.04, .74, -.04], .55, .14, .35, .40, .55, .35, free(.86, .02, .10, .30, 0, .5, .1), free(-.10, -.45, .55, .30)),
  crash: pose([0, .62, 0], .55, 0, .20, .50, .40, .50, free(.50, .05, .60, .50, 0, 0, .1), free(.20, .10, .72, .50, 0, 0, .1)),
  cheer: pose([-.04, .90, 0], .04, 0, .20, .30, .40, .25, free(.22, .86, .34, 0, 0, 0, 1), free(.16, .88, .32, 0, 0, 0, 1)),
  idle: pose([-.05, .90, .03], .10, .02, .30, .40, .40, .20, free(.14, -.88, .20), free(.10, -.90, .18)),
  point: pose([-.05, .90, 0], .10, .05, .35, .40, .40, .20, free(.90, -.02, .14, .15, 0, 0, .25), free(0, -.56, .34, .75, .3, .3, .6)),
  proud: pose([-.05, .91, .03], .04, -.02, .15, .30, .40, .20, free(.04, -.58, .32, .80, .3, .3, .6), free(.04, -.58, .32, .80, .3, .3, .6)),
  wave: pose([-.05, .90, .03], .06, -.05, .20, .30, .40, .20, free(.26, .62, .42, .20, 0, 0, .12), free(.08, -.88, .20)),

  indy: pose([-.16, .44, .03], 1.05, -.12, .10, .60, .40, .30, free(-.12, .16, .82, .40), grab([E, 0, .05], [-1, .1, 0]), .30),
  mute: pose([-.16, .44, -.03], 1.05, .12, .30, .60, .40, .30, grab([E, 0, -.05], [-1, .1, 0]), free(-.12, .20, .82, .40), .28, .08),
  method: pose([.24, .62, .02], -.15, .40, .42, .30, .40, .35, grab([-E, 0, -.08], [1, .1, 0]), free(.05, .62, .62, .20), -1, -.1),
  stale: pose([.20, .56, .06], .05, -.55, 0, .45, .40, .30, free(.40, .22, .70, .40), grab([-E, 0, .08], [1, .1, 0]), -.95, .12),
  noseGrab: pose([-.10, .44, -.14], .70, .62, .50, .55, .40, .35, grab([0, .05, -END], [0, .2, 1]), free(-.10, .20, .80, .40), .05, .42),
  tailGrab: pose([-.10, .44, .14], .70, -.62, -.20, .55, .40, .35, free(.10, .22, .80, .40), grab([0, .05, END], [0, .2, -1]), .05, -.42),
  rocket: pose([-.08, .42, -.14], .62, .70, .95, .60, .45, .35, grab([-.06, .05, -END], [0, .2, 1]), grab([.07, .05, -END], [0, .2, 1]), 0, .45),
  crail: pose([-.12, .45, -.12], .85, .58, -.12, .60, .40, .35, free(-.05, .24, .80, .40), grab([.10, .02, -END * .84], [-.7, .2, .7]), .22, .34),
  roast: pose([-.06, .44, .05], 1.0, -.10, .35, .60, .40, .85, free(.05, .30, .80, .40), grab([-E, 0, .04], [1, .1, 0], [.2, -1, 0]), .12, 0),
  seatbelt: pose([-.12, .45, .14], .80, -.62, -.45, .60, .45, .35, grab([.08, .03, END * .86], [-.6, .2, -.8]), free(-.10, .24, .78, .40), .18, -.36),
  double: pose([-.18, .42, 0], 1.15, 0, .10, .60, .40, .45, grab([E, 0, -.10], [-1, .1, 0]), grab([E, 0, .10], [-1, .1, 0]), .35),
};
/** Which pose goes with the directions held: 1 indy, 2 mute, 4 method, 8 stalefish, and pairs of them. */
export const grabPose = g => ({ 1: 'indy', 2: 'mute', 4: 'method', 8: 'stale', 3: 'rocket', 5: 'noseGrab', 6: 'tailGrab', 9: 'crail', 10: 'roast', 12: 'seatbelt' })[g] || 'double';

const NUM = ['fold', 'lean', 'twist', 'round', 'hip', 'knees', 'tilt', 'tip'], HNUM = ['elbow', 'roll', 'bend', 'curl', 'hold'];
export const newPose = () => pose([0, .8, 0], 0, 0, 0, .3, .45, .35, free(0, 0, 0), free(0, 0, 0));
/** o = a moved towards b by t. o may be a. */
export function blend(o, a, b, t) {
  o.hips.lerpVectors(a.hips, b.hips, t); for (const k of NUM) o[k] = lerp(a[k], b[k], t);
  for (let i = 0; i < 2; i++) {
    const h = a.hand[i], j = b.hand[i], r = o.hand[i], g = h.hold < .02 ? 1 : j.hold < .02 ? 0 : t; // a hand that holds nothing has no grip worth blending with
    r.reach.lerpVectors(h.reach, j.reach, t); r.grip.lerpVectors(h.grip, j.grip, g); r.palm.lerpVectors(h.palm, j.palm, g); r.point.lerpVectors(h.point, j.point, g); for (const k of HNUM) r[k] = lerp(h[k], j[k], t);
  }
  return o;
}
/** The same pose with the shoulders open towards the other end of the board. */
export function mirror(o, a) {
  o.hips.set(a.hips.x, a.hips.y, -a.hips.z); for (const k of NUM) o[k] = a[k]; o.lean = -a.lean; o.twist = -a.twist; o.tip = -a.tip;
  for (let i = 0; i < 2; i++) { const h = a.hand[1 - i], r = o.hand[i]; r.reach.copy(h.reach); for (const k of ['grip', 'palm', 'point']) r[k].set(h[k].x, h[k].y, -h[k].z); for (const k of HNUM) r[k] = h[k]; }
  return o;
}

// ---- small tools ----
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), m0 = new THREE.Matrix4();
const turn = (axis, angle) => qn().setFromAxisAngle(axis, angle), mul = (a, b) => qn().multiplyQuaternions(a, b), inv = a => { const o = qn(); o.copy(a).conjugate(); return o; }, rot = (r, a) => vc(a).applyQuaternion(r), rot3 = (r, x, y, z) => v(x, y, z).applyQuaternion(r), slerp = (a, b, t) => qn().slerpQuaternions(a, b, t);
const sub = (a, b) => v(a.x - b.x, a.y - b.y, a.z - b.z), add = (a, b, k = 1) => v(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k), cross = (a, b) => v().crossVectors(a, b), flat = (a, n) => add(a, n, -a.dot(n)), norm = a => vc(a).normalize();
const axes = (x, y, z) => qn().setFromRotationMatrix(m0.makeBasis(x, y, z));
/** The rotation that takes direction a (with b beside it) to c (with d beside it). */
function align(a, b, c, d) { const y0 = norm(a), x0 = flat(b, y0).normalize(), y1 = norm(c), x1 = flat(d, y1).normalize(); return mul(axes(x1, y1, cross(x1, y1)), inv(axes(x0, y0, cross(x0, y0)))).normalize(); }
const wrap = a => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a; };
/** How far q turns around an axis, whatever else it does. */
const twistOf = (q, n) => wrap(2 * Math.atan2(q.x * n.x + q.y * n.y + q.z * n.z, q.w));
/** Squeezes a value softly into a range instead of stopping it hard. */
const soft = (x, lo, hi) => { const m = (lo + hi) / 2, h = (hi - lo) / 2; return m + h * Math.tanh((x - m) / h); };
/** The joint of a two-bone limb. `end` moves to where the limb can really reach. */
function joint(from, end, l0, l1, pole, straightest, tightest) {
  const t = sub(end, from); let L = t.length(); if (L > 1e-6) t.divideScalar(L); else t.set(0, -1, 0);
  L = clamp(L, Math.sqrt(l0 * l0 + l1 * l1 - 2 * l0 * l1 * Math.cos(tightest)), (l0 + l1) * straightest); end.copy(from).addScaledVector(t, L);
  const x = (l0 * l0 - l1 * l1 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l0 * l0 - x * x)); let out = flat(pole, t); out = out.lengthSq() > 1e-8 ? out.normalize() : flat(X, t).normalize();
  return add(from, t, x).addScaledVector(out, h);
}
const SHARE = [.12, .34, .60, .84, 1], TWO = [0, 1];

export class Body {
  /** size: 1 is 1.77 m tall. */
  constructor(size = 1) {
    this.J = REST.map(p => p.clone().multiplyScalar(size)); this.size = size; this.leg = LEG * size; this.arm = ARM * size; this.ankle = ANKLE * size;
    this.pos = REST.map(() => V()); this.rot = REST.map(() => Q()); this.chest = V(1, 0, 0); this.up = V(0, 1, 0); this.bend = { elbow: [0, 0], knee: [0, 0], hip: [0, 0] };
  }
  /** p: a pose. foot: two { pos, rot }, the middle of each sole with x towards the toes. board: { pos, rot } that grips are measured from.
      look: which way the eyes want to go. whole: turns the entire body. All in one space. */
  solve(p, foot, board, look, whole = this.none ||= Q()) {
    vi = qi = 0; const J = this.J, { pos, rot: R } = this, leg = this.leg, arm = this.arm;
    // ---- hips and chest: turn towards the nose, then lean over the toes and towards the nose ----
    const torso = (forward, lean, twist) => mul(whole, mul(mul(turn(Z, -forward), turn(X, -lean)), turn(Y, twist)));
    let Rp = torso(p.fold * (1 - p.round), p.lean * .45, p.twist * p.hip), Rc = torso(p.fold * (1 + p.round * .25), p.lean, p.twist);
    // Ankles are given; the hips move until both legs can reach without locking or folding flat
    const ankle = TWO.map(i => add(foot[i].pos, rot3(foot[i].rot, -.035, J[side(i, P.foot)].y, 0))), ground = add(foot[0].pos, foot[1].pos).multiplyScalar(.5);
    const hips = add(add(ground, rot3(foot[0].rot, 0, this.ankle, 0)), rot3(whole, p.hips.x, p.hips.y * leg, p.hips.z)), hipAt = TWO.map(i => sub(J[side(i, P.thighA)], J[0]));
    const legs = () => { for (let k = 0; k < 6; k++) for (const i of TWO) { const d = add(hips, rot(Rp, hipAt[i])).sub(ankle[i]), L = d.length(), w = clamp(L, leg * .33, leg * .992); if (L > 1e-6) hips.addScaledVector(d, (w - L) / L * .6); } };
    legs();
    const put = (b, at, r) => { pos[b].copy(at); R[b].copy(r); }, on = (parent, b) => add(pos[parent], rot(R[parent], sub(J[b], J[parent])));
    const back = () => { put(0, hips, Rp); for (let i = 0; i < 5; i++) put(1 + i, on(i, 1 + i), slerp(Rp, Rc, SHARE[i])); };
    back();
    // A hand that holds the board brings the body along: hips first, then the back bends further
    let fold = p.fold, lean = p.lean; const wi = inv(whole), v1 = vi, q1 = qi;
    if (p.hand[0].hold > .01 || p.hand[1].hold > .01) for (let k = 0; k < 16; k++) {
      const pull = v(); let most = 0;
      for (const i of TWO) {
        const h = p.hand[i]; if (h.hold < .01) continue;
        const at = on(5, side(i, P.armA)), d = add(board.pos, rot(board.rot, add(h.grip, h.point, -arm * .17))).sub(at), miss = Math.max(0, d.length() - arm * .965) * h.hold; pull.addScaledVector(d.normalize(), miss); most = Math.max(most, miss);
      }
      if (most < .004) break;
      hips.addScaledVector(pull, .3); const high = rot(wi, sub(hips, ground)).y, least = leg * .44; if (high < least) hips.add(rot3(whole, 0, least - high, 0)); legs();
      const n = rot(wi, pull); fold = clamp(fold + n.x * 1.3 - n.y * .5 * Math.sign(p.fold), -.5, 1.5); lean = clamp(lean - n.z * 1.3, -.95, .95);
      Rp = torso(fold * (1 - p.round), lean * .45, p.twist * p.hip); Rc = torso(fold * (1 + p.round * .25), lean, p.twist); back();
    }
    this.chest.set(1, 0, 0).applyQuaternion(Rc); this.up.set(0, 1, 0).applyQuaternion(Rc);

    // ---- the head looks where it wants, as far as a neck can turn, and stays fairly level ----
    const l = rot(inv(Rc), norm(look)), yaw = soft(Math.atan2(-l.z, l.x), -1.35, 1.35), pitch = soft(Math.asin(clamp(l.y, -1, 1)), -.75, 1), Rh = mul(mul(Rc, turn(Y, yaw)), turn(Z, pitch)), hx = rot(Rh, X);
    const level = flat(rot(Rh, Y).lerp(rot(whole, Y), .45), hx), Rl = level.lengthSq() > .05 ? axes(hx, level.normalize(), cross(hx, level)) : Rh;
    put(6, on(5, 6), slerp(Rc, Rl, .28)); put(7, on(6, 7), slerp(Rc, Rl, .60)); put(8, on(7, 8), Rl);

    for (const i of TWO) {
      const s = i ? 1 : -1, b = part => side(i, part), h = p.hand[i], H0 = HAND0[i], ci = inv(Rc);
      // ---- collarbone: the shoulder goes some of the way with the hand ----
      const sh0 = on(5, b(P.armA)), hand = v().lerpVectors(add(sh0, rot3(Rc, h.reach.x, h.reach.y, h.reach.z * s), arm), sh0, 0), held = align(H0.along, H0.palm, rot(board.rot, h.point), rot(board.rot, h.palm));
      // It is the palm that touches the board, not the wrist
      const wrist = hand.lerp(add(board.pos, rot(board.rot, h.grip)).sub(rot(held, add(sub(J[b(P.finger + 6)], J[b(P.hand)]).multiplyScalar(.95), H0.palm, .02))), h.hold);
      let t = rot(ci, sub(wrist, sh0)).divideScalar(arm); const far = clamp((t.length() - .8) / .4);
      const lift = soft(.42 * clamp(t.y + .25, -.4, 1.3) + .12 * clamp(t.z * s), -.16, .62), fwd = soft(.3 * clamp(t.x, -.9, 1) * (1 + far) - .1 * clamp(t.z * s, -1, 1), -.3, .5), drop = -.22 * far * clamp(-t.y);
      const Rk = mul(mul(Rc, turn(X, -s * (lift + drop))), turn(Y, s * fwd)); put(b(P.clav), on(5, b(P.clav)), Rk); const sh = on(b(P.clav), b(P.armA));

      // ---- arm. Elbows hang: down, a little out and back. With the hand high they point outwards and ahead instead ----
      const a0 = sub(J[b(P.foreA)], J[b(P.armA)]), f0 = sub(J[b(P.hand)], J[b(P.foreA)]), h0 = cross(a0, f0).normalize(), aim = rot(ci, sub(wrist, sh)).normalize(), high = smooth(.1, .9, aim.y), over = clamp(-aim.z * s);
      const pole = v(-.55 + .95 * high - .1 * over + .05 * h.elbow, -.8 + .35 * high + .75 * h.elbow, s * (.42 + .55 * high + .5 * over + .75 * h.elbow)), elbow = joint(sh, wrist, a0.length(), f0.length(), rot(Rc, pole), .988, .62), a1 = sub(elbow, sh), f1 = sub(wrist, elbow);
      let h1 = cross(a1, f1); h1 = h1.lengthSq() > 1e-9 ? h1.normalize() : rot(Rk, h0); this.bend.elbow[i] = Math.acos(clamp(a1.dot(f1) / (a1.length() * f1.length()), -1, 1));
      const full = align(a0, h0, a1, h1), loose = mul(qn().setFromUnitVectors(rot(Rk, a0).normalize(), norm(a1)), Rk).normalize();
      put(b(P.armA), sh, slerp(loose, full, .15)); put(b(P.armM), add(sh, a1, .5), slerp(loose, full, .55)); put(b(P.armE), elbow, full);
      const fore = align(f0, h0, f1, h1), fd = norm(f1);

      // ---- hand: free ones follow the forearm, holding ones the board, and a wrist only goes so far ----
      const wide = H0.thumb, rolled0 = mul(turn(fd, h.roll * s), fore), freeHand = mul(turn(rot(rolled0, cross(H0.palm, H0.along)).normalize(), h.bend), rolled0); let want = slerp(freeHand, held, smooth(0, 1, h.hold));
      const tw = soft(twistOf(mul(want, inv(fore)).normalize(), fd), -1.75, 1.75), rolled = mul(turn(fd, tw), fore), off = rolled.angleTo(want); if (off > 1e-4) want = slerp(rolled, want, Math.min(1, soft(off, -1.05, 1.05) / off));
      put(b(P.foreA), elbow, mul(turn(fd, tw * .12), fore)); put(b(P.foreM), add(elbow, f1, .5), mul(turn(fd, tw * .5), fore)); put(b(P.foreE), wrist, mul(turn(fd, tw * .92), fore)); put(b(P.hand), wrist, want);
      const close = cross(H0.along, H0.palm).normalize(), thumb = cross(sub(J[b(P.finger + 2)], J[b(P.finger)]), add(H0.palm, wide, -.6)).normalize();
      for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) { // fingers close towards the palm, the outer ones a little more; the thumb closes across it
        const c = b(P.finger + f * 3 + k), before = k ? c - 1 : b(P.hand), curl = h.curl * (f === 0 ? (k ? .65 : .35) : (k === 0 ? .95 : k === 1 ? 1.35 : .8) * (.85 + .07 * f)); put(c, on(before, c), mul(turn(rot(R[before], f ? close : thumb), curl), R[before]));
      }

      // ---- leg ----
      const F = foot[i], hip = add(hips, rot(Rp, hipAt[i])), t0 = sub(J[b(P.shinA)], J[b(P.thighA)]), c0 = sub(J[b(P.foot)], J[b(P.shinA)]), k0 = flat(X, norm(t0)).normalize(), toes = rot(F.rot, X), an = vc(ankle[i]);
      const knee = joint(hip, an, t0.length(), c0.length(), add(add(toes, rot3(F.rot, 0, 0, s), p.knees), rot(F.rot, Y), .15), .9985, .6), t1 = sub(knee, hip), c1 = sub(an, knee), t1n = norm(t1), cd = norm(c1), kk = sub(knee, add(hip, an).multiplyScalar(.5)), bent = kk.lengthSq() > 1e-8;
      // The kneecap looks where the knee points; at rest that is ahead
      const k1 = flat(bent ? kk : toes, t1n).normalize(), k2 = flat(bent ? kk : toes, cd).normalize(), tFull = align(t0, k0, t1, k1), tLoose = mul(qn().setFromUnitVectors(rot(Rp, t0).normalize(), t1n), Rp).normalize();
      this.bend.knee[i] = Math.acos(clamp(t1n.dot(cd), -1, 1)); this.bend.hip[i] = Math.acos(clamp(t1n.dot(rot(Rp, t0).normalize()), -1, 1));
      put(b(P.thighA), hip, slerp(tLoose, tFull, .2)); put(b(P.thighM), add(hip, t1, .5), slerp(tLoose, tFull, .6)); put(b(P.thighE), knee, tFull);
      const shin = align(c0, flat(X, norm(c0)), c1, k2), turned = clamp(twistOf(mul(F.rot, inv(shin)).normalize(), cd), -.7, .7);
      put(b(P.shinA), knee, shin); put(b(P.shinM), add(knee, c1, .5), mul(turn(cd, turned * .4), shin)); put(b(P.shinE), an, mul(turn(cd, turned * .85), shin)); put(b(P.foot), an, F.rot); put(b(P.ball), on(b(P.foot), b(P.ball)), F.rot);
    }
  }
}
export const STANCE = .27, SOLE = .05;
/** Feet strapped in: the front toes turned towards the nose, the back ones a little towards the tail. */
const TOES = [Q().setFromAxisAngle(Y, .28), Q().setFromAxisAngle(Y, -.12)];
export function strapped(foot, board) { for (const i of TWO) { foot[i].pos.set(0, SOLE, i ? STANCE : -STANCE).applyQuaternion(board.rot).add(board.pos); foot[i].rot.multiplyQuaternions(board.rot, TOES[i]); } return foot; }
