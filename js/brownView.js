// The Brown Run's own mess on top of the item race drawings: gobs, sweetcorn, toilet paper, toppled Portaloos, salami slices. Looks only.
import * as THREE from 'three';
import * as M from './mountain.js';
import { ItemView } from './itemView.js';
import { clamp, TAU } from './util.js';

const g = {}, n = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), s3 = new THREE.Vector3();
const ball = new THREE.IcosahedronGeometry(1, 2), low = new THREE.IcosahedronGeometry(1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 18), box = new THREE.BoxGeometry(1, 1, 1);
const LUMPS = 240, CORN = 200, PAPER = 18, R = Math.random;

export class BrownView extends ItemView {
  constructor(scene, lite, items) {
    super(scene, lite, items); this.t0 = null; this.bits = []; const inst = (geo, c, N, o) => { const m = new THREE.InstancedMesh(geo, this.mat(c, o), N); m.frustumCulled = false; m.count = 0; m.castShadow = true; this.all.add(m); return m; };
    this.lump = inst(low, '#6b3d18', LUMPS, { emissive: '#2c1606', emissiveIntensity: .5 }); this.corn = inst(low, '#ffd23a', CORN, { emissive: '#8a6200', emissiveIntensity: .6 });
    this.paper = items.racers.map(() => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PAPER * 6), 3).setUsage(THREE.DynamicDrawUsage)); const I = []; for (let i = 0; i < PAPER - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); G.setIndex(I); const m = new THREE.Mesh(G, this.sheet ||= new THREE.MeshBasicMaterial({ color: '#f7f4ea', side: THREE.DoubleSide })); m.frustumCulled = false; m.visible = false; this.all.add(m); return m; });
    this.ball0 = this.make.ball; Object.assign(this.make, {
      // Somebody spat in it first
      ball: o => { this.part(o, ball, '#fbfdf2', [0, 0, 0], .46, [0, 0, 0], { emissive: '#77806a', emissiveIntensity: .5 }); const G = { emissive: '#4f7d12', emissiveIntensity: .7 }; this.part(o, ball, '#a9d63a', [.2, .26, .24], [.27, .2, .24], [0, 0, 0], G); this.part(o, ball, '#a9d63a', [-.05, .4, .1], [.15, .1, .14], [0, 0, 0], G); this.part(o, ball, '#c6e86a', [.36, .02, .3], [.1, .24, .1], [0, 0, 0], G); const p = this.part(o, ball, '#ffe14a', [0, 0, 0], .49, [0, 0, 0], { emissive: '#a07a00', emissiveIntensity: .7 }); p.name = 'pee'; },
      loo2: o => { this.make.loo(o); const d = this.part(o, box, '#cfe3f5', [.95, 1.3, 1.45], [.06, 2.3, 1.2]); d.name = 'door'; this.part(o, box, '#2a1a10', [0, 1.35, .9], [1.3, 2.3, .05]); this.part(o, ball, '#5a3416', [.1, .35, 1.1], [.6, .35, .5]); this.part(o, ball, '#6b3d18', [-.4, .2, 1.4], [.4, .24, .45]); },
      slice: o => { this.part(o, cyl, '#b5443a', [0, 0, 0], [.3, .045, .3], [0, 0, 0], { emissive: '#5a1712', emissiveIntensity: .6 }); this.part(o, cyl, '#6d221e', [0, 0, 0], [.32, .035, .32]); for (let i = 0; i < 8; i++) { const a = i * 2.4, r = .26 * Math.sqrt((i + .5) / 8); for (const e of [-1, 1]) this.part(o, low, '#ffe6da', [r * Math.cos(a), e * .024, r * Math.sin(a)], [.045, .008, .04]); } },
      roll: o => { this.part(o, cyl, '#fbf8ee', [0, 0, 0], [.24, .3, .24], [0, 0, Math.PI / 2]); this.part(o, cyl, '#8a7355', [0, 0, 0], [.09, .31, .09], [0, 0, Math.PI / 2]); },
      stuck: o => { this.make.plunger(o); },
    });
  }
  /** Something that flies off and bounces. */
  bit(kind, p, vel, k, size = 1, life = 1.8) { for (let i = 0; i < k && this.bits.length < 60; i++) this.bits.push({ kind, p: p.clone().add(w.set(R() - .5, R() * .6, R() - .5)), v: new THREE.Vector3(vel.x * .75 + (R() - .5) * 11, 3 + R() * 6, vel.z * .75 + (R() - .5) * 11), a: R() * 6, b: R() * 6, s: size * (.8 + R() * .5), t: life * (.7 + R() * .5) }); }
  update(I, fx, time) {
    super.update(I, fx, time); const dt = clamp(time - (this.t0 ?? time), 0, .1), me = I.me.sim; this.t0 = time; const near = s => s > me.s - 30 && s < me.s + 170;
    const B = this.pools.ball || []; I.shots.forEach((b, i) => { const o = B[i]; if (!o?.visible) return; const pee = o.getObjectByName('pee'); if (pee) pee.visible = b.lv > 1; const y = b.lv > 1; fx.snow.add(b.pos.x, b.pos.y - .2, b.pos.z, (R() - .5) * 2, -1, (R() - .5) * 2, .2, .6, y ? .95 : .62, y ? .8 : .82, y ? .15 : .22, .9, 12, .6); });
    // What the laxative leaves: lumps, with sweetcorn in them
    let a = 0, c = 0; for (const m of I.patches) {
      if (m.kind !== 'brown' || !near(m.s) || a > LUMPS - 4 || c > CORN - 4) continue; const k = Math.min(1, m.t * 5) * clamp((13 - m.t) / 2), h = m.id * 12.9898; const f = i => { const x = Math.sin(h + i * 78.233) * 43758.5; return x - Math.floor(x); };
      for (let i = 0; i < 2; i++) { const an = f(i) * TAU, d = f(i + 3) * .9, z = .16 + f(i + 6) * .2; m4.compose(v.set(m.x + Math.cos(an) * d, m.y + z * .4, m.z + Math.sin(an) * d), q.setFromAxisAngle(Y, an), s3.set(z * 1.5 * k, z * .8 * k, z * k)); this.lump.setMatrixAt(a++, m4); }
      for (let i = 0; i < 2; i++) { const an = f(i + 9) * TAU, d = f(i + 12) * 1.1; m4.compose(v.set(m.x + Math.cos(an) * d, m.y + .13, m.z + Math.sin(an) * d), q.setFromAxisAngle(Y, an), s3.set(.075 * k, .06 * k, .1 * k)); this.corn.setMatrixAt(c++, m4); }
    }
    this.lump.count = a; this.corn.count = c; this.lump.instanceMatrix.needsUpdate = this.corn.instanceMatrix.needsUpdate = true;
    // A toppled Portaloo lies on what came out of it
    this.pool('loo2', I.patches.filter(m => m.kind === 'spill' && near(m.s)), (o, m) => { const h = M.ground(m.x, m.z, g); M.normalAt(m.x, m.z, h.ramp, n); const k = Math.min(1, m.t / .45); q.setFromUnitVectors(Y, n); q2.setFromAxisAngle(Y, m.id * 1.7); o.quaternion.copy(q).multiply(q2).multiply(q2.setFromAxisAngle(v.set(1, 0, 0), Math.PI / 2 * k * k)); o.position.set(m.x, m.y + .85 * k, m.z); o.scale.setScalar(clamp((14 - m.t) * 1.5)); o.getObjectByName('door').rotation.y = Math.sin(time * 7) * .15 * Math.max(0, 1 - m.t / 3); });
    const head = (r, o) => { r.model.head.getWorldPosition(o.position); r.model.head.getWorldQuaternion(o.quaternion); };
    this.pool('stuck', I.racers.filter(r => r.stuckT > 0 && r.sim.oob <= 0 && r.model.group.visible), (o, r) => { head(r, o); o.translateY(.2); o.rotateX(-Math.PI / 2 + Math.sin(time * 16) * .22 * Math.min(1, r.stuckT)); o.rotateZ(Math.sin(time * 13) * .1); o.scale.setScalar(.85 * clamp(r.stuckT * 3)); });
    const F = I.racers.filter(r => r.sliceT > 0 && r.sim.oob <= 0 && r.model.group.visible); this.pool('slice', [...F.map(r => ({ r })), ...this.bits.filter(b => b.kind === 'slice')], (o, x) => { if (x.r) { head(x.r, o); o.translateZ(-.2); o.translateY(.02); o.rotateX(Math.PI / 2); o.rotateY(time * .4); o.scale.setScalar(.62 * clamp(x.r.sliceT * 3)); return; } o.position.copy(x.p); o.rotation.set(x.a, x.b, 0); o.scale.setScalar(x.s * clamp(x.t * 3)); });
    this.pool('roll', this.bits.filter(b => b.kind === 'roll'), (o, x) => { o.position.copy(x.p); o.rotation.set(x.a * 2, x.b * .3, 0); o.scale.setScalar(x.s); });
    for (const b of this.bits) { b.t -= dt; b.v.y -= 20 * dt; b.p.addScaledVector(b.v, dt); b.a += dt * 11; b.b += dt * 7; const h = M.ground(b.p.x, b.p.z, g).h + .12; if (b.p.y < h) { b.p.y = h; b.v.y = Math.abs(b.v.y) * .45; b.v.x *= .8; b.v.z *= .8; } } this.bits = this.bits.filter(b => b.t > 0);
    I.racers.forEach((r, i) => {
      const S = r.sim, L = this.paper[i], vis = r.model.group.visible && S.oob <= 0; for (const k of ['stuckT', 'sliceT', 'paperT']) if (r[k] > 0) r[k] -= dt;
      if (S.oob > 0) r.stuckT = r.sliceT = r.paperT = 0;
      if (r.lax > 0 && vis) for (let k = 0; k < 5; k++) { const x = R() < .12; fx.snow.add(S.pos.x - S.f.x * .35, S.pos.y + .62, S.pos.z - S.f.z * .35, S.vel.x * .55 - S.f.x * 5 + (R() - .5) * 4, 1 + R() * 2.6, S.vel.z * .55 - S.f.z * 5 + (R() - .5) * 4, x ? .13 : .16 + R() * .2, .8, x ? 1 : .36, x ? .82 : .19, x ? .2 : .06, .96, 15, .9); }
      if (r.gas > 0 && vis && r.gasLv > 1) fx.burst(v.set(S.pos.x - S.f.x * .7, S.pos.y + .6, S.pos.z - S.f.z * .7), 3, 5, R() < .5 ? { r: .6, g: 3, b: .4 } : { r: 4, g: 1.6, b: .2 }, .34, .35);
      // Paper stuck to the board, for a while
      const on = r.paperT > 0 && vis; if (L.visible = on) { const T = r.tail ||= []; T.unshift(S.pos.x - S.f.x * .7, S.pos.y + .1, S.pos.z - S.f.z * .7); let P = L.geometry.attributes.position, d = 0, j = 0, lx = T[0], ly = T[1], lz = T[2]; const len = .34 * Math.min(1, r.paperT);
        for (let k = 0; k < PAPER; k++) { while (j + 5 < T.length && d < k * len) { const X = T[j + 3], Y0 = T[j + 4], Z = T[j + 5]; d += Math.hypot(X - lx, Y0 - ly, Z - lz); lx = X; ly = Y0; lz = Z; j += 3; } const y = ly + .2 + k * .03 + Math.sin(time * 15 - k * .9) * .03 * k, sx = Math.sin(time * 9 - k * .5) * .03 * k; P.setXYZ(k * 2, lx + S.f.z * (.13 + sx), y, lz - S.f.x * (.13 + sx)); P.setXYZ(k * 2 + 1, lx - S.f.z * (.13 - sx), y + .03, lz + S.f.x * (.13 - sx)); } P.needsUpdate = true; if (T.length > 240) T.length = 240; } else if (r.tail?.length) r.tail.length = 0;
    });
  }
  dispose() { super.dispose(); this.lump.dispose(); this.corn.dispose(); this.paper.forEach(m => m.geometry.dispose()); this.sheet?.dispose(); }
}

// ---- on the player's goggles ----
const uri = s => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="none">${s}</svg>`)}")`;
/** One splash: a ragged blob with arms, runs and drops around it. */
function splash(x, y, r, c, light, rnd, runs = 2) {
  const N = 13, P = []; for (let i = 0; i < N * 2; i++) { const a = i / N * Math.PI, d = r * (i % 2 ? .72 + rnd() * .16 : .95 + rnd() * rnd() * .75); P.push([x + Math.cos(a) * d * 1.1, y + Math.sin(a) * d]); }
  let p = ''; for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2; p += (i ? 'Q' + A.map(z => z.toFixed(0)).join(' ') + ' ' : 'M') + mx.toFixed(0) + ' ' + my.toFixed(0); } p += `Q${P[0].map(z => z.toFixed(0)).join(' ')} ${((P[0][0] + P[1][0]) / 2).toFixed(0)} ${((P[0][1] + P[1][1]) / 2).toFixed(0)}Z`;
  let o = `<path d="${p}" fill="${c}"/>`; for (let i = 0; i < 7; i++) { const a = rnd() * 6.3, d = r * (1.35 + rnd() * .8), z = r * (.05 + rnd() * .1); o += `<ellipse cx="${(x + Math.cos(a) * d).toFixed(0)}" cy="${(y + Math.sin(a) * d).toFixed(0)}" rx="${z.toFixed(0)}" ry="${(z * 1.2).toFixed(0)}" fill="${c}"/>`; }
  for (let i = 0; i < runs; i++) { const X = x + (rnd() - .5) * r * 1.1, L = r * (1.4 + rnd() * 1.6), W = r * (.07 + rnd() * .06); o += `<path d="M${X - W} ${y}V${y + L}a${W} ${W * 1.4} 0 0 0 ${W * 2} 0V${y}Z" fill="${c}"/>`; }
  return o + `<path d="M${x - r * .55} ${y - r * .3}q${r * .2} ${-r * .38} ${r * .62} ${-r * .34}" stroke="${light}" stroke-width="${r * .09}" stroke-linecap="round" fill="none" opacity=".7"/><ellipse cx="${x + r * .3}" cy="${y - r * .52}" rx="${r * .07}" ry="${r * .05}" fill="${light}" opacity=".7"/>`;
}
export function goggles() {
  let z = 5; const rnd = () => (z = z * 16807 % 2147483647) / 2147483647, corn = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="15" ry="11" fill="#ffd23a" stroke="#b98500" stroke-width="3" transform="rotate(${rnd() * 90 | 0} ${x} ${y})"/>`;
  const poo = splash(420, 250, 190, '#4b2a10', '#a87442', rnd, 3) + splash(1180, 380, 215, '#56310f', '#b07c48', rnd, 3) + splash(760, 690, 120, '#432509', '#9a6a3a', rnd, 1) + splash(1420, 120, 80, '#4b2a10', '#a87442', rnd, 1) + corn(380, 280) + corn(470, 205) + corn(1150, 420) + corn(1240, 330) + corn(745, 700);
  const spit = splash(520, 280, 170, '#eef3d6ee', '#ffffff', rnd, 3) + splash(1110, 330, 190, '#f3f7e2ee', '#ffffff', rnd, 2) + splash(540, 290, 90, '#a9d63aee', '#e6ffa0', rnd, 3) + splash(1130, 350, 70, '#b5dc4aee', '#ecffb0', rnd, 2) + splash(830, 700, 90, '#eef3d6ee', '#ffffff', rnd, 1);
  const disc = (x, y, r) => { let o = `<circle cx="${x}" cy="${y}" r="${r}" fill="#6d221e"/><circle cx="${x}" cy="${y}" r="${r * .92}" fill="#b5443a"/>`; for (let i = 0; i < 22; i++) { const a = i * 2.4, d = r * .84 * Math.sqrt((i + .5) / 22), k = r * (.05 + rnd() * .06); o += `<ellipse cx="${(x + Math.cos(a) * d).toFixed(0)}" cy="${(y + Math.sin(a) * d).toFixed(0)}" rx="${k.toFixed(0)}" ry="${(k * .8).toFixed(0)}" fill="#ffe6da"/>`; } return o + `<path d="M${x - r * .5} ${y - r * .55}q${r * .4} ${-r * .3} ${r * .8} ${-r * .05}" stroke="#ffb9ad" stroke-width="${r * .06}" stroke-linecap="round" fill="none" opacity=".8"/>`; };
  const grease = splash(800, 420, 330, '#ffd9b03c', '#ffffff', rnd, 5), slice = grease + disc(470, 300, 150) + disc(1160, 420, 175) + disc(830, 730, 105);
  const css = document.createElement('style'), wall = '#17508c', dark = '#103c6b', T = (x, y, s, t, r = 0, c = '#d9ecff') => `<text x="${x}" y="${y}" font-family="Comic Sans MS,Segoe Print,cursive" font-size="${s}" fill="${c}" opacity=".85" transform="rotate(${r} ${x} ${y})">${t}</text>`;
  // The inside of the door: you see out through the moon and the slots on top
  const door = `<path fill-rule="evenodd" fill="${wall}" d="M-80 -60H1680V960H-80ZM965 235a205 205 0 1 0 0 370a205 205 0 0 1 0 -370ZM420 70H1180a14 14 0 0 1 14 14v26a14 14 0 0 1 -14 14H420a-14 14 0 0 1 -14 -14V84a14 14 0 0 1 14 -14Z"/><path d="M250 -60V960M1350 -60V960" stroke="${dark}" stroke-width="22"/><path d="M250 655H1350" stroke="${dark}" stroke-width="12"/><rect x="1130" y="520" width="120" height="66" rx="10" fill="#c9d4de"/><rect x="1150" y="538" width="80" height="28" rx="6" fill="#d2261b"/><g transform="translate(300 690)"><rect width="190" height="30" rx="9" fill="#c9d4de"/><circle cx="95" cy="62" r="56" fill="#f7f4ea"/><circle cx="95" cy="62" r="17" fill="#8a7355"/><path d="M151 62v120l-20 -14l-16 18l-18 -16V118" fill="#f7f4ea"/></g>`
    + T(310, 300, 44, 'Kofi was here', -7) + T(310, 372, 34, 'for 3 hours', -7) + T(1000, 700, 40, 'do NOT look down', 4, '#ffe08a') + T(760, 800, 34, 'free samples', -3) + T(1030, 300, 32, 'Out of paper.', 5) + T(1030, 344, 32, 'Used my scarf.', 5) + `<path d="M620 720q40 -40 70 0t70 0" stroke="#d9ecff" stroke-width="6" fill="none" opacity=".7"/>` + splash(1470, 640, 90, '#56310f', '#b07c48', rnd, 2) + splash(120, 200, 70, '#4b2a10', '#a87442', rnd, 2);
  css.textContent = `#smear.poo{background:${uri(poo)} center/100% 100%!important}#smear.spit{background:${uri(spit)} center/100% 100%!important}#smear.slice{background:${uri(slice)} center/100% 100%!important}.brown #inloo{background:${uri(door)} center/108% 108%!important;-webkit-mask:none!important;mask:none!important;animation:loosway .5s infinite alternate ease-in-out}@keyframes loosway{from{transform:rotate(-1.1deg)}to{transform:rotate(1.1deg)}}`; document.head.append(css);
}
