// An animated rider. The body is sculpted in sculpt/rider.py; limbs are solved with two-bone IK so hands really hold the board,
// and the clothes bend with the bones.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, rng, TAU } from './util.js';
import SHAPES from './riderShapes.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c = V(), d = V(), e = V(), Y = V(0, 1, 0);
const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eu = new THREE.Euler();

// Poses: pelvis position, torso up, front hand, back hand, twist toward travel
const P = (pel, up, hf, hb, tw = .55) => ({ pel, up, hf, hb, tw });
const POSE = {
  ride: P([-.06, .76, .02], [.26, 1, -.08], [.34, .98, -.6], [.06, 1.0, .58], .65),
  tuck: P([-.16, .56, .07], [.62, .8, -.5], [.4, .66, -.5], [.02, .84, .34], .95),
  charge: P([-.2, .5, 0], [.62, .85, 0], [.16, .55, -.72], [-.12, .66, .74], .4),
  brake: P([-.32, .6, .1], [.42, 1, .1], [.3, 1.2, -.7], [-.1, 1.2, .8], .5),
  air: P([-.04, .62, 0], [.28, 1, -.05], [.26, 1.12, -.76], [.02, 1.22, .78], .5),
  flip: P([-.1, .5, 0], [.6, .75, 0], [.3, .55, -.42], [.3, .55, .42], .2),
  rail: P([-.06, .68, 0], [.2, 1, 0], [.2, 1.18, -.82], [.0, 1.22, .82], .5),
  nose: P([-.06, .66, -.3], [.2, 1, .12], [.2, 1.3, -.72], [0, 1.05, .74], .6),
  tail: P([-.06, .66, .3], [.2, 1, -.2], [.25, 1.05, -.6], [0, 1.4, .8], .6),
  shove: P([-.02, .7, -.05], [.35, 1, -.2], [.95, 1.12, -.2], [-.3, 1.05, .5], .3),
  crash: P([0, .62, 0], [.3, .9, 0], [.4, 1.2, -.6], [-.4, 1.2, .6], .2),
  cheer: P([-.03, .86, 0], [.05, 1, 0], [.12, 1.98, -.42], [.02, 1.98, .42], .15),
  idle: P([-.05, .84, .02], [.1, 1, 0], [.26, .78, -.36], [.12, .74, .38], .25),
};
const GRAB = {
  1: P([-.12, .46, .04], [.72, .72, .16], [-.35, 1.3, -.72], [.17, .05, .04], .2),   // indy
  2: P([-.12, .46, -.04], [.72, .72, -.16], [.17, .05, -.04], [-.4, 1.35, .72], .2), // mute
  4: P([.24, .5, 0], [-.42, .95, -.12], [-.18, .05, -.1], [.25, 1.65, .5], .5),      // method
  8: P([.1, .46, .06], [-.2, .92, .3], [.5, 1.3, -.7], [-.18, .05, .12], .1),        // stalefish
  n: P([-.06, .48, -.16], [.4, .7, -.66], [.02, .14, -.77], [-.3, 1.3, .7], .4),
  t: P([-.06, .48, .16], [.4, .7, .62], [-.2, 1.4, -.7], [.02, .14, .77], .1),
  r: P([-.02, .46, -.08], [.5, .72, -.55], [.1, .13, -.76], [-.08, .13, -.74], .6),
  d: P([-.12, .44, 0], [.8, .6, 0], [.17, .05, -.16], [.17, .05, .18], .1),
};
const GRABMAP = { 1: '1', 2: '2', 4: '4', 8: '8', 3: 'd', 5: 'n', 9: 't', 6: 'n', 10: 't', 12: 'r' };

function boardGeometry() {
  const nz = 40, nx = 6, pos = [], uv = [], idx = [], L = .81; const w = z => { const t = Math.abs(z) / L; return t > .74 ? .15 * Math.sqrt(Math.max(0, 1 - ((t - .74) / .26) ** 2)) : .15 - .014 * Math.cos(t / .74 * Math.PI / 2); };
  const lift = z => Math.pow(Math.max(0, Math.abs(z) - .56) / .25, 2) * .1;
  for (const side of [0, 1]) for (let i = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) { const z = (i / nz * 2 - 1) * L, x = (j / nx * 2 - 1) * Math.max(w(z), .004); pos.push(x, lift(z) + (side ? .026 : 0), z); uv.push((side ? .5 : 0) + (x / .15 * .5 + .5) * .5, i / nz); }
  const n = (nz + 1) * (nx + 1); for (let s = 0; s < 2; s++) for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const k = s * n + i * (nx + 1) + j; if (s) idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); else idx.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); }
  for (let i = 0; i < nz; i++) for (const j of [0, nx]) { const k = i * (nx + 1) + j, t = k + n, u = k + nx + 1, w2 = t + nx + 1; if (j) idx.push(k, u, t, t, u, w2); else idx.push(k, t, u, t, w2, u); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function boardTexture(k, name) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 1024; const x = cv.getContext('2d'), r = rng(name.length * 91 + name.charCodeAt(0));
  for (const s of [0, 1]) {
    x.save(); x.beginPath(); x.rect(s * 128, 0, 128, 1024); x.clip(); x.translate(s * 128, 0); x.fillStyle = s ? k.jacket : k.accent; x.fillRect(0, 0, 128, 1024);
    x.fillStyle = s ? k.accent : k.pants; for (let i = 0; i < 9; i++) { const y = i * 128 + r() * 40; x.beginPath(); x.moveTo(-10, y); x.lineTo(140, y - 90 - r() * 50); x.lineTo(140, y - 30); x.lineTo(-10, y + 46 + r() * 30); x.fill(); }
    x.fillStyle = k.hat; x.beginPath(); x.arc(64, 512, 52, 0, TAU); x.fill();
    x.save(); x.translate(64, s ? 512 : 300); x.rotate(-Math.PI / 2); x.fillStyle = '#fff'; x.font = '78px "Dela Gothic One", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name.toUpperCase(), s ? 0 : -110, 6); x.restore(); x.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let BOARD;
// ---- Sculpted parts ----
const raw = (t, C) => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new C(u.buffer); };
const GEO = new Map();
/** One sculpted part. `fat` pushes the surface out along its normals, for bigger or slimmer riders. */
function shape(name, fat = 0) {
  const key = name + fat; if (GEO.has(key)) return GEO.get(key); const o = SHAPES[name], q = raw(o.p, Int16Array), n = raw(o.n, Int8Array), P = new Float32Array(q.length), g = new THREE.BufferGeometry();
  for (let i = 0; i < q.length; i++) P[i] = q[i] * o.s; g.setAttribute('rest', new THREE.BufferAttribute(P, 3)); const X = fat ? P.map((v, i) => v + n[i] / 127 * fat) : P;
  g.setAttribute('position', new THREE.BufferAttribute(X, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setAttribute('ao', new THREE.BufferAttribute(raw(o.a, Uint8Array), 1, true)); g.setIndex(new THREE.BufferAttribute(raw(o.i, Uint16Array), 1));
  if (o.b) { g.setAttribute('skinIndex', new THREE.BufferAttribute(raw(o.b, Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(raw(o.w, Uint8Array), 4, true)); }
  GEO.set(key, g); return g;
}
// Cuts and colours, painted where a point sits on the clothes at rest. A = main colour, B = second colour, C = third.
const PAINT = {
  skin: 'c = mix(A, A * vec3(1.16, .8, .72), .5 * smoothstep(.03, .0, length(vec2(abs(R.x) - .046, R.y + .034))) * step(R.z, -.03)); c = mix(c, A * vec3(.86, .48, .46), smoothstep(.0235, .02, abs(R.x)) * smoothstep(.0135, .009, abs(R.y + .071)) * step(R.z, -.07));',
  plain: 'c = A;',
  knit: 'c = A * (.86 + .14 * smoothstep(-.4, .6, sin(atan(R.x, R.z) * 46.))); c = mix(c, B, step(abs(R.y - .072 - .02 * clamp(-R.z, 0., .1)), .024) * .999);',
  hair: 'c = A * (.8 + .32 * hash(floor(vec3(R.x * 240., 0., R.z * 240.))));',
  pants: 'c = A; float leg = smoothstep(.0, .01, abs(R.x - (.16 - abs(R.y - .49) * .55)) - .2); float side = abs(R.z) - (.1 + (.75 - R.y) * .32); c = mix(c, B, step(.075, side) * step(R.y, .72) * step(abs(R.x - .33 * (1. - abs(R.y - .49) / .3)) , .018)); c *= 1. - .22 * step(.0, R.x - .24) * step(abs(R.y - .49), .1); c *= seam(R.y - .845) * seam(abs(R.y - .49) - .1);',
};
const CUT = {
  yoke: 'float e = R.y - 1.1 - .32 * abs(R.x) - .06 * sin(t * 9.); c = mix(A, B, line(e)); c = mix(c, C, line(.9 - R.y)); c *= seam(e) * seam(.9 - R.y); if (arm > .0) c = mix(c, B, line(.03 - abs(arm - .3)));',
  block: 'float e = R.y - .98 + .5 * R.z * sign(R.x); c = mix(B, A, line(e)); c = mix(c, C, line(.02 - abs(e - .035))); c *= seam(e); if (arm > .0) { c = mix(A, B, line(arm - .24)); c *= seam(arm - .24); }',
  plaid: 'vec2 q = arm > .0 ? vec2(arm, ang * .05) : vec2(R.y, atan(R.z, abs(R.x) + .05) * .13); vec2 k = step(.5, fract(q / .085)); c = A * (1. - .42 * k.x) * (1. - .42 * k.y); c = mix(c, B, .75 * max(step(.955, fract(q.x / .085 + .27)), step(.955, fract(q.y / .085 + .27))));',
  drum: 'c = A; float e = abs(R.y - 1.0); c = mix(c, B, line(.052 - e)); c = mix(c, C, line(.014 - e)); c *= seam(.052 - e); if (arm > .0) { c = mix(A, B, line(.035 - abs(arm - .17))); c = mix(c, C, line(.035 - abs(arm - .27))); }',
  zig: 'float w = abs(fract(atan(R.z, R.x) * 1.9) - .5) * .13, e = R.y - 1.0 - w; c = mix(A, B, line(.034 - abs(e))); c = mix(c, C, line(.016 - abs(e + .072))); if (arm > .0) { c = mix(A, B, line(arm - .3)); c *= seam(arm - .3); }',
  race: 'c = A * .9; float e = abs(t - .062); c = mix(c, B, line(.02 - e) * step(.0, .5 - arm)); c = mix(c, B, line(.006 - abs(R.y - .9))); if (arm > .0) c = mix(c, B, line(.016 - abs(ang)));',
};
const RIM = { value: new THREE.Color('#a9d4ff') };
/** Cloth, skin and hard parts: rest-pose paint, baked soft shading, and a cool edge light that keeps riders readable against dark snow. */
function paint(mat, code, A, B = A, C = A, o = {}) {
  const u = { pA: { value: new THREE.Color(A) }, pB: { value: new THREE.Color(B) }, pC: { value: new THREE.Color(C) }, pRim: RIM, pMap: { value: o.print || null }, pEdge: { value: o.rim ?? .3 } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest; attribute float ao; varying vec3 vR; varying float vAO; varying vec3 vNr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = rest; vAO = ao; vNr = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vR; varying float vAO; varying vec3 vNr; uniform vec3 pA, pB, pC, pRim; uniform float pEdge; ${o.print ? 'uniform sampler2D pMap;' : ''}
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float line(float e) { float w = fwidth(e) * .7 + 1e-5; return smoothstep(-w, w, e); }
      float seam(float e) { return 1. - .45 * smoothstep(.0045, .0015, abs(e)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 R = vR, c = pA, A = pA, B = pB, C = pC; float t = abs(R.z);
        float sd = R.z < 0. ? -1. : 1.; vec3 el = vec3(${SHAPES.rest.el[1].map(v => v.toFixed(4))}), sh = vec3(0., 1.225, .2), ha = vec3(.13, .8, .41), M = vec3(R.x, R.y, R.z * sd); float a1 = dot(M - sh, normalize(el - sh)), a2 = dot(M - el, normalize(ha - el)), arm = t > .2 - .3 * max(0., 1.0 - R.y) && a1 > .02 ? (a2 > 0. ? .29 + a2 : a1) : 0.; vec3 ax = normalize(a2 > 0. ? ha - el : el - sh), rr = M - (a2 > 0. ? el : sh); rr -= ax * dot(rr, ax); float ang = atan(rr.x, rr.z);
        ${code}
        ${o.print ? 'if (R.x < -.02 && arm <= 0. && vNr.x < -.15) { vec2 q = vec2(.5 + R.z / .34, (R.y - .85) / .34); if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { vec4 k = texture2D(pMap, q); c = mix(c, k.rgb, k.a); } }' : ''}
        ${o.weave ? 'c *= .93 + .1 * hash(floor(R * 420.)) ;' : ''}
        diffuseColor.rgb *= c * mix(.34, 1., vAO); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float r = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 3.2); totalEmissiveRadiance += pRim * r * pEdge * vAO * (.35 + .65 * diffuseColor.rgb); }');
  };
  mat.customProgramCacheKey = () => code + (o.print ? 'p' : '') + (o.weave ? 'w' : ''); return mat;
}
/** The emblem and name on the back of the jacket. */
function backPrint(k, name) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; const ink = k.ink || '#ffffff'; x.lineJoin = 'round';
  x.save(); x.translate(256, 205); x.fillStyle = k.accent; x.strokeStyle = ink; x.lineWidth = 16;
  const E = {
    bowl: () => { x.beginPath(); x.arc(0, 0, 118, 0, Math.PI); x.closePath(); x.fill(); x.stroke(); for (const i of [-60, 0, 60]) { x.beginPath(); x.moveTo(i, -26); x.bezierCurveTo(i + 34, -62, i - 34, -88, i, -128); x.stroke(); } },
    arrow: () => { x.beginPath(); x.moveTo(-130, -40); x.lineTo(20, -40); x.lineTo(20, -104); x.lineTo(136, 6); x.lineTo(20, 116); x.lineTo(20, 52); x.lineTo(-130, 52); x.lineTo(-92, 6); x.closePath(); x.fill(); x.stroke(); },
    antlers: () => { x.lineWidth = 26; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 14, 100); x.quadraticCurveTo(s * 130, 60, s * 122, -96); x.moveTo(s * 84, 34); x.lineTo(s * 46, -70); x.moveTo(s * 116, -8); x.lineTo(s * 160, -62); x.stroke(); } x.beginPath(); x.arc(0, 104, 30, 0, TAU); x.fill(); },
    drum: () => { x.beginPath(); x.ellipse(0, -30, 112, 42, 0, 0, TAU); x.fill(); x.stroke(); x.beginPath(); x.moveTo(-112, -30); x.lineTo(-112, 66); x.bezierCurveTo(-112, 122, 112, 122, 112, 66); x.lineTo(112, -30); x.stroke(); x.beginPath(); x.moveTo(-150, -130); x.lineTo(-10, -40); x.moveTo(150, -130); x.lineTo(20, -46); x.stroke(); },
    sun: () => { for (let i = 0; i < 12; i++) { x.save(); x.rotate(i / 12 * TAU); x.beginPath(); x.moveTo(-17, -80); x.lineTo(0, -140); x.lineTo(17, -80); x.fill(); x.restore(); } x.beginPath(); x.arc(0, 0, 66, 0, TAU); x.fill(); x.stroke(); },
    peak: () => { x.beginPath(); x.moveTo(-140, 100); x.lineTo(-20, -110); x.lineTo(24, -34); x.lineTo(56, -78); x.lineTo(146, 100); x.closePath(); x.fill(); x.stroke(); },
  };
  E[k.emblem || 'peak'](); x.restore(); x.font = '96px "Dela Gothic One", Impact, sans-serif'; x.lineWidth = 18; x.strokeStyle = k.jacket; x.strokeText(name.toUpperCase(), 256, 408); x.fillStyle = ink; x.fillText(name.toUpperCase(), 256, 408);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** A flat, uneven splat, one unit across, facing z. */
let LUMP; const lump = () => { const g = new THREE.IcosahedronGeometry(1, 3), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), k = 1 + .16 * Math.sin(Math.atan2(y, x) * 3 + 1) + .1 * Math.sin(Math.atan2(y, x) * 5); P.setXYZ(i, x * k, y * k, P.getZ(i) * .5); } g.computeVertexNormals(); return g; };
const BONES = 11; let BIND; // pelvis, waist, chest, then upper and lower arms and legs, front side first

export class RiderModel {
  /** look: { jacket, pants, accent, hat, skin, hair, head, cut, emblem, big } */
  constructor(look, name, lite = false) {
    this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body); this.look = look; const fat = ((look.big || 1) - 1) * .13 - (look.slim ? .007 : 0);
    const M = (color, r = .75, o = {}) => lite ? new THREE.MeshLambertMaterial({ color, ...o }) : new THREE.MeshStandardMaterial({ color, roughness: r, ...o });
    const add = (g, m, p = this.body) => { const x = new THREE.Mesh(g, m); x.castShadow = !lite; p.add(x); return x; }, Z = lite ? '_' : '', at = (n, m, p) => add(shape(n + Z), m, p);
    const W = (r, code, a, b, c, o) => paint(M('#fff', r), code, a, b, c, o), mj = this.mj = W(.82, CUT[look.cut || 'yoke'], look.jacket, look.accent, look.trim || look.pants, { print: backPrint(look, name), weave: 1 }), mp = W(.88, PAINT.pants, look.pants, look.accent, look.jacket, { weave: 1 }), ms = W(.55, PAINT.skin, look.skin), md = W(.5, PAINT.plain, '#20272f'), mb = W(.6, PAINT.plain, look.boots || '#e8e4da'), ma = W(.6, PAINT.plain, look.accent), mg = W(.7, PAINT.plain, look.gloves || '#262d36'), mhair = W(.62, PAINT.hair, look.hair), knit = W(.95, PAINT.knit, look.hat, look.accent), mh = W(.45, PAINT.plain, look.hat);
    BOARD ||= boardGeometry(); this.board = new THREE.Group(); this.body.add(this.board); add(BOARD, M('#fff', .32, { map: boardTexture(look, name), side: THREE.DoubleSide }), this.board);
    // Clothes on bones
    this.bones = Array.from({ length: BONES }, () => { const b = new THREE.Bone(); this.body.add(b); return b; });
    if (!BIND) { const r = SHAPES.rest, v = k => V(...k); this.frame(V(0, .8, 0), V(1, 0, 0), V(0, 1, 0), 0); for (const i of [0, 1]) { this.limb(3 + i * 2, v(r.sh[i]), v(r.el[i]), v(r.ha[i])); this.limb(7 + i * 2, v(r.hp[i]), v(r.kn[i]), v(r.an[i])); } BIND = this.bones.map(b => { b.updateMatrix(); return b.matrix.clone().invert(); }); }
    const sk = this.skeleton = new THREE.Skeleton(this.bones, BIND); for (const [n, m] of [['jacket', mj], ['pants', mp]]) { const x = new THREE.SkinnedMesh(shape(n + Z, fat), m); x.bind(sk, new THREE.Matrix4()); x.castShadow = !lite; x.frustumCulled = false; this.body.add(x); }
    this.L = [0, 1].map(() => { const boot = new THREE.Group(); this.body.add(boot); at('boot', mb, boot); at('sole', md, boot); at('binding', md, boot); at('straps', ma, boot); return { boot }; });
    this.A = [0, 1].map(i => { const hand = new THREE.Group(), m = at('glove', i ? mg : mg, hand); m.scale.set(1.12, 1.12, i ? -1.12 : 1.12); this.body.add(hand); return { hand }; });
    // Head: a face behind goggles, then hair or a hat
    this.head = new THREE.Group(); this.body.add(this.head); const H = this.head, k = look.head, hat = { pom: 'beanie' }[k] || k; H.scale.setScalar(1.13 + ((look.big || 1) - 1) * .3); at('face', ms, H); at('frame', W(.4, PAINT.plain, look.frame || '#1b2129'), H);
    at('lens', new THREE.MeshStandardMaterial({ color: look.lens || '#ff9a2e', emissive: look.lens || '#ff9a2e', emissiveIntensity: .22, roughness: .14, metalness: .55 }), H); at('strap_' + hat, ma, H);
    at(hat, hat === 'beanie' ? knit : hat === 'buns' || hat === 'mohawk' ? mhair : mh, H); if (k === 'pom') at('pom', ma, H); if (k === 'beanie' || k === 'cap' || k === 'pom') at('nape', mhair, H); if (look.long) at('tail', mhair, H); if (look.beard) at('beard', mhair, H);
    this.mats = [mj, mp, ms, md, mb, ma, mg, mhair, knit, mh];
    // Scarf: a sculpted wrap around the neck and a loose end that blows in the wind
    const ms2 = W(.92, PAINT.plain, look.scarf || look.accent); this.wrap = new THREE.Group(); this.body.add(this.wrap); at('wrap', ms2, this.wrap);
    this.scarfM = new THREE.MeshStandardMaterial({ roughness: .92, vertexColors: true }); const sg = new THREE.BufferGeometry(), N = this.SN = 10, si = [], sc = [], c0 = new THREE.Color(look.scarf || look.accent), c1 = new THREE.Color(look.scarf2 || look.jacket); if (c1.getHex() === c0.getHex()) c1.set('#ffffff');
    // Four sides per piece, each with its own colour, so the stripes at the end stay crisp
    for (let i = 0; i < N - 1; i++) for (let k = 0; k < 4; k++) { const x = (i * 4 + k) * 4; for (let j = 0; j < 4; j++) (i === N - 2 || i === N - 4 ? c1 : c0).toArray(sc, sc.length); si.push(x, x + 2, x + 1, x + 1, x + 2, x + 3); }
    for (const [k, v] of [['position', 3], ['normal', 3]]) sg.setAttribute(k, new THREE.BufferAttribute(new Float32Array((N - 1) * 16 * v), v)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3)); sg.setIndex(si); this.rings = Array.from({ length: N }, () => ({ q: V(), a: V(), b: V(), w: 0 }));
    this.scarf = new THREE.Mesh(sg, this.scarfM); this.scarf.frustumCulled = false; this.scarf.castShadow = !lite; this.sp = Array.from({ length: N }, () => V()); this.so = this.sp.map(x => x.clone()); this.scarfOn = false;
    this.cur = { pel: V(-.05, .8, 0), up: V(.2, 1, 0), hf: V(.3, 1, -.6), hb: V(0, 1, .6), tw: .5 }; this.roll = 0; this.t = Math.random() * 9; this.airK = 0; this.superK = 0; this.lookY = 0;
    this.com = V(); this.see = 1; const S = this.solid = new Set(); if (!lite) for (const g of [this.group, this.scarf]) g.traverse(o => { if (o.material) { o.material.alphaHash = true; S.add(o.material); } });
  }
  /** See-through riders: 1 is solid. Used for a rival between the camera and the player. */
  fade(k) { if (Math.abs(k - this.see) < .01) return; this.see = k; for (const m of this.solid) m.opacity = k; }
  setPose(p, k, dt) { const C = this.cur, s = (v, t) => v.lerp(a.set(t[0], t[1], t[2]), 1 - Math.exp(-k * dt)); s(C.pel, p.pel); s(C.up, p.up); s(C.hf, p.hf); s(C.hb, p.hb); C.tw = damp(C.tw, p.tw, k, dt); }
  /** Hips, waist and chest share the twist of the upper body between them. */
  frame(pel, chest, up, tw) {
    const B = this.bones, x = this.fx ||= V(), y = this.fy ||= V(), hang = clamp(up.y); // hanging upside down turns the hips with the chest
    for (const [i, k, h] of [[0, .3, 0], [1, .68, .15], [2, 1, .33]]) {
      const m = i === 2 ? 1 : k + (1 - k) * (1 - hang); y.copy(Y).lerp(up, m).normalize(); x.set(1, 0, 0).lerp(chest, m); x.addScaledVector(y, -x.dot(y)).normalize(); orient(B[i], x, y); B[i].position.copy(pel).addScaledVector(up, h); if (i === 0) B[0].position.copy(pel);
    }
  }
  /** Two bones from a through the joint e to c, turned so the crease of the cloth stays on the inside of the bend. */
  limb(k, a, e, c) {
    t1.subVectors(e, a); t2.subVectors(c, a); const h = this.hin ||= [], z = h[k] ||= V(0, 0, 1); t1.cross(t2); if (t1.lengthSq() > 1e-6) z.copy(t1.normalize());
    for (const [i, p, r] of [[k, a, e], [k + 1, e, c]]) { const y = t3.subVectors(r, p).normalize(), x = t2.crossVectors(y, z).normalize(); t1.crossVectors(x, y); this.bones[i].quaternion.setFromRotationMatrix(mx.makeBasis(x, y, t1)); this.bones[i].position.copy(p); }
  }
  /** Pose from the simulation. `display` = menu turntable. */
  update(S, dt, opt = {}) {
    this.t += dt; const t = this.t, C = this.cur; let P = POSE.ride, k = 9, roll = 0, bp = null, bq = null, sup = -1, u = 0, root = null, footFree = 0;
    const air = S.mode === 'air' && S.airT > .05;
    if (S.mode === 'crash') { P = POSE.crash; k = 12; }
    else if (S.mode === 'rail') P = S.railStyle === 'Nosepress' ? POSE.nose : S.railStyle === 'Tailpress' ? POSE.tail : POSE.rail;
    else if (air) { P = S.grabNow ? GRAB[GRABMAP[S.grabNow] || 'd'] : Math.abs(S.wFlip) > 2.5 ? POSE.flip : POSE.air; k = S.grabNow ? 13 : 8; if (S.super) { sup = S.super.i; u = clamp(S.super.t / 1.15); } }
    else { if (S.press) P = S.press > 0 ? POSE.nose : POSE.tail; else if (S.charge > .02 || S.input.jump) P = POSE.charge; else if ((S.drift || 0) * Math.abs(S.lean) > .3) P = POSE.ride; else if (S.input.pitch < -.3) P = POSE.brake; else if (S.input.pitch > .3 || S.boosting) P = POSE.tuck; roll = -S.lean * (.6 + .25 * (S.drift || 0)); }
    if (S.shoveT > 0) { P = POSE.shove; k = 22; }
    if (opt.pose) { P = POSE[opt.pose]; k = 6; roll = 0; }
    if (sup < 0 && S.mode === 'rail' && S.super) { sup = S.super.i; u = clamp(S.super.t / 1.15); }
    this.setPose(P, k, dt); this.roll = damp(this.roll, roll, 10, dt);
    const land = S.landT < .35 && S.mode === 'ground' && !opt.pose ? Math.sin(S.landT / .35 * Math.PI) * .2 : 0;
    const pel = this.pel ||= V(), up = this.upv ||= V(), hf = this.hf ||= V(), hb = this.hb ||= V();
    // Riding switch, the shoulders open toward the other end of the board: the same pose, mirrored
    const face = S.switch && !opt.pose ? 1 : 0; this.sw = damp(this.sw ?? face, face && !(S.grabNow || sup >= 0) ? 1 : 0, 9, dt); const sw = this.sw, mz = 1 - 2 * sw;
    pel.copy(C.pel); pel.z *= mz; up.copy(C.up); up.z *= mz; up.normalize(); hf.copy(C.hf).lerp(a.set(C.hb.x, C.hb.y, -C.hb.z), sw); hb.copy(C.hb).lerp(a.set(C.hf.x, C.hf.y, -C.hf.z), sw); pel.y -= land; hf.y -= land * .5; hb.y -= land * .5;
    if (S.mode === 'crash') { for (const [v, o] of [[hf, 0], [hb, 2]]) { v.x += Math.sin(t * 13 + o) * .3; v.y += Math.cos(t * 11 + o) * .3; } }
    else if (!S.grabNow && sup < 0) { hf.y += Math.sin(t * 2.1) * .015; hb.y += Math.sin(t * 2.1 + 1) * .02; pel.y += Math.sin(t * 2.1) * .006; if (S.mode === 'ground' && !opt.pose) { const q = this.roll * (face ? -1 : 1), z = Math.abs(q); pel.y -= .17 * z; pel.x -= .05 * q; hf.y -= .12 * z; hb.y -= .12 * z; hf.x += .1 * q; hb.x += .1 * q; hf.z -= .14 * z; hb.z += .14 * z; up.x += q * .5; up.normalize(); } /* leaning in, the board tips further than the chest and the body sinks into the turn */ if (S.mode === 'ground' && S.speed > 5 && !opt.pose) { const j = Math.min(1, S.speed / 40) * .012; pel.y += Math.sin(t * 41) * j; hf.x += Math.sin(t * 23) * j * 1.5; } if (S.mode === 'rail' || S.press) { const k = clamp(Math.abs(S.bal || 0) * 1.4), w = Math.sin(t * 11) * .1 * k; pel.y -= .05 * k; hf.y += (S.bal || 0) * .28 * (S.switch ? -1 : 1) + w; hb.y -= (S.bal || 0) * .28 * (S.switch ? -1 : 1) + w; } }

    // Signature tricks move board and body apart, then bring them back
    const board = this.board; board.position.set(0, 0, 0); board.quaternion.identity(); this.body.position.set(0, 0, 0); this.body.quaternion.identity();
    const env = sup >= 0 ? smooth(0, .16, u) * (1 - smooth(.86, 1, u)) : 0, f0 = this.f0 ||= [V(), V()]; f0[0].set(0, .05, -.27); f0[1].set(0, .05, .27);
    if (sup >= 0) {
      const B = (x, y, z, rx, ry, rz) => { board.position.set(x * env, y * env, z * env); board.quaternion.slerpQuaternions(q2.identity(), q.setFromEuler(eu.set(rx, ry, rz)), env); };
      const mix = (v, x, y, z) => v.lerp(a.set(x, y, z), env);
      if (sup === 0) { board.position.set(0, 2.08 * env, 0); board.quaternion.setFromAxisAngle(Y, u * TAU * 4); mix(pel, 0, 1, 0); mix(up, .05, 1, 0); mix(hf, .05, 2.05, -.08); mix(hb, -.05, 2.05, .08); mix(f0[0], .1, .12 + Math.sin(t * 15) * .1, -.2); mix(f0[1], -.1, .12 - Math.sin(t * 15) * .1, .2); }
      if (sup === 1) { B(0, 2.25, 0, 0, 0, Math.PI / 2); mix(pel, 0, 1, 0); mix(up, 0, 1, 0); mix(hf, .1, 2.1, -.24); mix(hb, .1, 2.1, .24); mix(f0[0], 0, .1, -.09); mix(f0[1], 0, .1, .09); this.body.quaternion.setFromAxisAngle(a.set(1, 0, 0), -1.35 * env); this.body.position.set(0, .9 * env, .9 * env); }
      if (sup === 2) { const st = Math.sin(t * 24); B(.3, .95, -.02, -.5, 0, -Math.PI / 2 + .2); mix(pel, -.05, .82, 0); mix(up, -.18 + .1 * st, 1, 0); mix(hf, .38, 1.22 + Math.sin(t * 9) * .05, -.42); mix(hb, .42, .86 + st * .1, .2); mix(f0[0], .1, .02, -.42); mix(f0[1], .35, .35 + .1 * st, .4); }
      if (sup === 3) { board.position.set(0, -.12 * env, 0); board.quaternion.setFromAxisAngle(a.set(0, 0, 1), smooth(.08, .92, u) * TAU * 5); mix(pel, -.05, .9, 0); mix(up, .1, 1, 0); mix(hf, .2, 1.7, -.7); mix(hb, .1, 1.7, .7); mix(f0[0], .12, .46, -.2); mix(f0[1], .12, .46, .2); }
      if (sup === 4) { mix(pel, 0, 1.12, 0); up.lerp(a.set(.02, -1, 0), env).normalize(); mix(hf, 0, .06, -.2); mix(hb, .1 + .8 * smooth(.3, .5, u) * (1 - smooth(.6, .8, u)), .06 + .9 * smooth(.3, .5, u) * (1 - smooth(.6, .8, u)), .22); mix(f0[0], .05 + Math.sin(t * 8) * .2, 1.92, -.3); mix(f0[1], -.05 - Math.sin(t * 8) * .2, 1.92, .3); }
      if (sup === 5) { const w = smooth(.12, .88, u) * TAU; board.position.set(Math.sin(w) * 3.4, Math.sin(w / 2) * 1.2, -(1 - Math.cos(w)) * 2.4); board.quaternion.setFromAxisAngle(Y, u * TAU * 5); mix(pel, 0, .9, 0); mix(up, .1, 1, -.1); mix(hf, .5, 1.5, -.75); mix(hb, -.25, 1.05, .35); mix(f0[0], .2, .12, -.25); mix(f0[1], -.18, .28, .3); }
      up.normalize();
    }
    const gp = S.mode === 'rail' && sup < 0 ? (S.railStyle === 'Nosepress' ? 1 : S.railStyle === 'Tailpress' ? -1 : 0) : air ? 0 : S.press; this.pr = damp(this.pr || 0, gp * (S.switch ? -1 : 1), 12, dt);
    if (Math.abs(this.pr) > .01 && sup < 0) { board.quaternion.setFromAxisAngle(a.set(1, 0, 0), this.pr * -.24); board.position.set(0, .13 * Math.abs(this.pr), 0); for (const f of f0) f.applyQuaternion(board.quaternion).add(board.position); }

    // Root placement: flips turn around the body, not the board
    this.airK = damp(this.airK, air ? 1 : 0, air ? 7 : 16, dt); if (S.mode === 'crash') this.airK = 1;
    const G = this.group; G.quaternion.copy(S.q); if (face) G.quaternion.multiply(q.setFromAxisAngle(Y, Math.PI));
    this.com.set(0, .78, 0).applyQuaternion(G.quaternion); G.position.copy(S.pos).add(a.set(0, .78, 0).sub(this.com).multiplyScalar(this.airK));
    if (sup !== 1) { this.body.quaternion.setFromAxisAngle(a.set(0, 0, 1), this.roll * (face ? -1 : 1)); }
    // Tipping on a rail or in a butter, around the line of travel
    this.tipB = damp(this.tipB || 0, !opt.pose && sup < 0 && (S.mode === 'rail' || (S.press && !air)) ? S.bal || 0 : 0, 14, dt);
    if (Math.abs(this.tipB) > .01) { a.copy(S.vel).normalize().applyQuaternion(q.copy(G.quaternion).invert()); a.y = 0; if (a.lengthSq() > .2) this.body.quaternion.premultiply(q.setFromAxisAngle(a.normalize(), this.tipB * .55)); }

    // Solve the skeleton
    const chest = this.chest ||= V(), side = this.side ||= V(), tw = C.tw * mz * (sup >= 0 ? 1 - env : 1);
    chest.set(Math.cos(tw), 0, -Math.sin(tw)); chest.addScaledVector(up, -chest.dot(up)).normalize(); side.crossVectors(up, chest).normalize(); // toward the front shoulder
    if (side.z > 0 && up.y > 0) side.negate(); if (side.z < 0 && up.y < 0) side.negate(), side.negate();
    this.frame(pel, chest, up, tw);
    const neck = this.neck ||= V(); neck.copy(pel).addScaledVector(up, .5);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, l = this.L[i], foot = f0[i];
      a.copy(pel).add(b.set(0, -.05, s * .1)); c.copy(foot); if (sup < 0 || env < .5) c.y += .17; else c.addScaledVector(up, sup === 4 ? 0 : .12);
      l.boot.position.copy(foot); if (sup === 4) l.boot.quaternion.setFromAxisAngle(d.set(1, 0, 0), Math.PI * env); else l.boot.quaternion.copy(sup === 0 || sup === 3 || sup === 5 || sup === 2 ? q2.identity() : board.quaternion); if (sup < 0) l.boot.rotateY(s * -.16);
      ik(a, c, .44, .42, d.set(1, .1, s * .35), e); this.limb(7 + i * 2, a, e, c);
      const A = this.A[i]; a.copy(neck).addScaledVector(up, -.075).addScaledVector(side, -s * .2);
      const h = i ? hb : hf; // The elbow follows the shoulder's own swing, so sleeves never wring themselves out
      const Q = this.bones[2].quaternion, r = t1.copy(ARM[i].dir).applyQuaternion(Q); q.setFromUnitVectors(r, t2.subVectors(h, a).normalize()); d.copy(ARM[i].pole).applyQuaternion(Q).applyQuaternion(q).addScaledVector(chest, -.22).y -= .18; ik(a, h, .29, .27, d, e, c); this.limb(3 + i * 2, a, e, c); A.hand.quaternion.copy(this.bones[4 + i * 2].quaternion).multiply(PALM[i]); A.hand.position.copy(c).addScaledVector(b.subVectors(c, e).normalize(), .035);
    }
    this.head.position.copy(neck).addScaledVector(up, .165).addScaledVector(chest, .02);
    // Look where you are going: down the hill, toward spins and landings
    this.lookY = damp(this.lookY, air ? clamp(S.wSpin * .09, -.6, .6) : S.lean * .35 || 0, 6, dt);
    if (!opt.pose && sup < 0 && S.mode !== 'crash' && S.vel.lengthSq() > 9) {
      // Eyes on the line of travel, as far as a neck can turn from the shoulders
      a.copy(S.vel); if (air) a.y *= .4; a.normalize().applyQuaternion(q.copy(G.quaternion).multiply(this.body.quaternion).invert()); const x = a.dot(chest), z = a.dot(side); let g = Math.atan2(z, x); if (Math.abs(g) > 2.3 && this.headA) g = Math.abs(g) * Math.sign(this.headA);
      this.headA = damp(this.headA || 0, clamp(g, -1.45, 1.45), air ? 9 : 12, dt); b.copy(chest).multiplyScalar(Math.cos(this.headA)).addScaledVector(side, Math.sin(this.headA)); b.addScaledVector(up, air ? clamp(S.vel.y * .02, -.35, .1) : -.06).normalize(); headTo(this.head, b, up);
    } else {
    const fwd = opt.pose ? a.copy(chest).lerp(b.set(0, 0, -1), .15) : a.set(-this.lookY * -1, 0, -1); if (sup === 4) fwd.set(0, 0, -1); fwd.addScaledVector(up, -fwd.dot(up) * .75).normalize(); headTo(this.head, fwd, up); }
    this.wrap.position.copy(neck); orient(this.wrap, chest, up);
    if (this.scarfOn && dt > 1e-4) this.stepScarf(S, dt);
  }
  attachScarf(scene) { scene.add(this.scarf); this.scarfOn = true; this.scarfInit = false; }
  /** The scarf's loose end: a chain of points kept relative to the neck, blown back by the wind of riding, kept off the body. */
  stepScarf(S, dt) {
    dt = Math.min(dt, .034); this.body.updateWorldMatrix(true, false); const N = this.SN, p = this.sp, o = this.so, m = this.body.matrixWorld;
    const root = this.scRoot ||= V(), was = this.scWas ||= V(), ax = this.scA ||= V(), top = this.scT ||= V(), hd = this.scH ||= V(), jerk = this.scJ ||= V();
    root.copy(this.neck).addScaledVector(this.chest, -.165).addScaledVector(this.upv, .035).applyMatrix4(m); ax.copy(this.pel).applyMatrix4(m).sub(root); top.copy(this.neck).applyMatrix4(m).sub(root); hd.copy(this.head.position).applyMatrix4(m).sub(root);
    const back = a.copy(this.chest).negate().transformDirection(m);
    if (!this.scarfInit || root.distanceToSquared(was) > 25) { for (let i = 0; i < N; i++) { p[i].copy(back).multiplyScalar(i * .03).setY(p[i].y - i * .085); o[i].copy(p[i]); } was.copy(root); this.scarfInit = true; }
    jerk.subVectors(root, was).addScaledVector(S.vel, -dt).clampLength(0, .12); was.copy(root); // how the neck moved within the ride: spins and landings swing the scarf
    const steps = Math.max(1, Math.round(dt * 120)), h = dt / steps, sp = S.vel.length(), L = .092;
    d.crossVectors(S.vel, Y); if (d.lengthSq() < 1) d.set(1, 0, 0); d.normalize();
    for (let k = 0; k < steps; k++) {
      this.scP = (this.scP || 0) + h * (5 + Math.min(sp, 45) * .42);
      for (let i = 1; i < N; i++) {
        const q = p[i], w = i / (N - 1); b.subVectors(q, o[i]).multiplyScalar(1 / h); o[i].copy(q); // b = speed of this point
        c.copy(S.vel).multiplyScalar(-1); c.y *= .55; c.sub(b).multiplyScalar(3.4).addScaledVector(b, -1.2); c.y -= 9.8; const f = (1.5 + Math.min(sp, 40) * 1.5) * w; c.addScaledVector(d, Math.sin(this.scP - i * .85) * f); c.y += Math.sin(this.scP * .83 - i * .7 + 1) * f * .8;
        b.addScaledVector(c, h).clampLength(0, 14); q.addScaledVector(b, h).addScaledVector(jerk, -1 / steps);
      }
      p[0].set(0, 0, 0);
      for (let n = 0; n < 5; n++) for (let i = 1; i < N; i++) {
        b.subVectors(p[i], p[i - 1]); const l = b.length() || 1; b.multiplyScalar((L - l) / l); if (i > 1) { p[i].addScaledVector(b, .5); p[i - 1].addScaledVector(b, -.5); } else p[i].add(b);
        // Stay outside the back and the head
        b.subVectors(top, ax); const u = clamp(c.subVectors(p[i], ax).dot(b) / b.lengthSq()); c.copy(ax).addScaledVector(b, u); b.subVectors(p[i], c); const r = b.length(); if (r < .225) p[i].copy(c).addScaledVector(r > .02 ? b.multiplyScalar(1 / r) : back, .225);
        b.subVectors(p[i], hd); const q = b.length(); if (q < .2) p[i].copy(hd).addScaledVector(b.multiplyScalar(1 / (q || 1)), .2);
      }
    }
    // A flat band that keeps its width and rolls gently along its length
    const P = this.scarf.geometry.attributes.position, wd = this.scW ||= V(0, 1, 0); this.scarf.position.copy(root); const t = this.scTan ||= V();
    c.copy(this.side).transformDirection(m).lerp(Y, .55); if (wd.dot(c) < 0) c.negate(); wd.lerp(c, 1 - Math.exp(-6 * dt)).normalize(); a.copy(wd);
    for (let i = 0; i < N; i++) {
      t.subVectors(p[Math.min(N - 1, i + 1)], p[Math.max(0, i - 1)]).normalize(); a.addScaledVector(t, -a.dot(t)).normalize(); b.crossVectors(t, a); a.addScaledVector(b, Math.sin(this.scP * .6 - i * .8) * .16).normalize(); b.crossVectors(t, a).normalize();
      const R = this.rings[i]; R.q.copy(p[i]); R.a.copy(a); R.b.copy(b); R.w = lerp(.036, .062, smooth(0, .35, i / (N - 1)));
    }
    const Nn = this.scarf.geometry.attributes.normal, th = .01; let j = 0;
    for (let i = 0; i < N - 1; i++) for (const [x0, y0, x1, y1, nx, ny] of [[-1, 1, 1, 1, 0, 1], [1, 1, 1, -1, 1, 0], [1, -1, -1, -1, 0, -1], [-1, -1, -1, 1, -1, 0]]) for (const [R, x, y] of [[this.rings[i], x0, y0], [this.rings[i], x1, y1], [this.rings[i + 1], x0, y0], [this.rings[i + 1], x1, y1]]) {
      const e = R.w * x, f = th * y; P.setXYZ(j, R.q.x + R.a.x * e + R.b.x * f, R.q.y + R.a.y * e + R.b.y * f, R.q.z + R.a.z * e + R.b.z * f); Nn.setXYZ(j++, R.a.x * nx + R.b.x * ny, R.a.y * nx + R.b.y * ny, R.a.z * nx + R.b.z * ny);
    }
    P.needsUpdate = Nn.needsUpdate = true;
  }
  /** Colour the clothes for the rest of the race, or clean them again. */
  stain(c) { if (this.stained === c) return; this.stained = c; for (const m of [this.mj, this.mats[1]]) m.color.set(c || '#fff'); }
  /** Brown lumps on the clothes. left: seconds until the last one is gone. Returns how many are still on. */
  muck(left) {
    if (!(left > 0) && !this.lumps) return 0;
    if (!this.lumps) { // each sits on the nearest spot of the clothes or the hat and moves with that part of the body
      const m = this.scarfM.isMeshStandardMaterial && this.solid.size ? new THREE.MeshStandardMaterial({ color: '#4a2811', roughness: .5, alphaHash: true, opacity: this.see }) : new THREE.MeshLambertMaterial({ color: '#4a2811' }); if (this.solid.size) this.solid.add(m); this.muckM = m;
      const J = this.body.children.filter(o => o.isSkinnedMesh), hat = this.head.children.at(-1), up = V(0, 0, 1);
      this.lumps = [[0, -.2, 1.2, .06, .085, 1.7], [0, -.2, .98, -.1, .1, .5], [0, .2, 1.1, .02, .08, 2.6], [0, .02, 1.22, -.24, .07, 3.1], [0, -.06, 1.05, .3, .062, 1.1], [1, -.16, .78, .1, .088, .8], [1, .1, .5, -.2, .075, 2.1], [1, -.1, .3, .22, .06, 1.4], [2, -.12, .16, .02, .06, 2.3]].map(([k, x, y, z, r, off]) => {
        const src = k === 2 ? hat : J[k], g = src.geometry, P = g.attributes.position, at = a.set(x, y, z), o = new THREE.Mesh(LUMP ||= lump(), m); let best = 1e9, i = 0; for (let j = 0; j < P.count; j++) { const d = b.fromBufferAttribute(P, j).distanceToSquared(at); if (d < best) { best = d; i = j; } }
        o.position.fromBufferAttribute(P, i); o.quaternion.setFromUnitVectors(up, c.fromBufferAttribute(g.attributes.normal, i).normalize()); o.rotateZ(off * 5); o.updateMatrix(); let part = this.head;
        if (k < 2) { const w = g.attributes.skinWeight, s = g.attributes.skinIndex; let n = 0; for (let j = 1; j < 4; j++) if (w.getComponent(i, j) > w.getComponent(i, n)) n = j; const B = s.getComponent(i, n); part = this.bones[B]; o.matrix.premultiply(BIND[B]); }
        o.matrix.decompose(o.position, o.quaternion, o.scale); o.castShadow = J[0].castShadow; part.add(o); return { o, r, off };
      });
    }
    let n = 0; for (const { o, r, off } of this.lumps) { const k = clamp((left - off) * 4); o.visible = k > 0; if (k > 0) { n++; o.scale.setScalar(r * k); } } return n;
  }
  setGlow(color, k) { this.mj.emissive.set(color); this.mj.emissiveIntensity = k; }
  /** World position of board tips, for trails. */
  tip(end, out) { this.board.updateWorldMatrix(true, false); return out.set(0, .03, end * .78).applyMatrix4(this.board.matrixWorld); }
  dispose() { this.muckM?.dispose(); this.group.removeFromParent(); this.scarf.removeFromParent(); this.skeleton.dispose(); }
}
const mx = new THREE.Matrix4(), t1 = V(), t2 = V(), t3 = V(), PALM = [new THREE.Quaternion(), new THREE.Quaternion()];
const ARM = [0, 1].map(i => { const r = SHAPES.rest, s = V(...r.sh[i]), dir = V(...r.ha[i]).sub(s).normalize(), e = V(...r.el[i]).sub(s); return { dir, pole: e.addScaledVector(dir, -e.dot(dir)).normalize() }; });
function orient(o, x, y) { t1.crossVectors(x, y); o.quaternion.setFromRotationMatrix(mx.makeBasis(x, y, t1)); }
function headTo(o, f, y) { t1.copy(f).negate(); t2.crossVectors(y, t1).normalize(); t1.crossVectors(t2, y).normalize(); o.quaternion.setFromRotationMatrix(mx.makeBasis(t2, y, t1)); }
/** Two-bone IK. Writes the joint to `joint`; `end` receives the reachable end point. */
function ik(p, target, l0, l1, pole, joint, end) {
  t1.subVectors(target, p); let L = t1.length() || .001; const m = (l0 + l1) * .998; t1.divideScalar(L); if (L > m) L = m; if (end) end.copy(p).addScaledVector(t1, L); else if (L === m) target.copy(p).addScaledVector(t1, L);
  const x = (l0 * l0 - l1 * l1 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l0 * l0 - x * x)); t2.copy(pole).addScaledVector(t1, -pole.dot(t1)).normalize(); joint.copy(p).addScaledVector(t1, x).addScaledVector(t2, h);
}
