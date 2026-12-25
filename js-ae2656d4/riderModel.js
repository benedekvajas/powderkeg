// An animated rider: the body in body.js, the clothes hung in sculpt/clothes.py, and what is painted and stitched on them here.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, rng, TAU } from './util.js';
import { Body, BONES, REST, POSES, B, P, side, newPose, blend, mirror, grabPose, strapped, STANCE } from './body.js';
import SHAPES from './riderShapes.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Qn = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), d = V(), e = V(), f = V(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), q = Qn(), q2 = Qn(), mx = new THREE.Matrix4();
/** A gentle, never repeating wobble between -1 and 1. */
const wob = (t, s) => (Math.sin(t * 2.1 + s * 5.3) + Math.sin(t * 3.37 + s * 2.9) * .7 + Math.sin(t * 5.9 + s * 7.7) * .4) / 2.1;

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
// ---- Shapes ----
const raw = (t, C) => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new C(u.buffer); };
const GEO = new Map();
/** One shape. fat pushes the surface out along its normals, for bigger or slimmer riders; puff adds the rows of a down jacket; tuck pulls trousers in under the jacket; mirror makes a left hand of a right one. */
function shape(name, { fat = 0, puff = 0, mirror = 0, tuck = 0 } = {}) {
  const key = name + fat + puff + mirror + tuck; if (GEO.has(key)) return GEO.get(key);
  const o = SHAPES[name], g = new THREE.BufferGeometry(), n = raw(o.n, Int8Array), n2 = o.n2 && raw(o.n2, Int8Array), get = k => { const i = raw(o[k], Int16Array), F = new Float32Array(i.length); for (let j = 0; j < F.length; j++) F[j] = i[j] * o.s; return F; };
  const p = get('p'), r = o.r ? get('r') : p.slice(), p2 = o.p2 && get('p2'), ix = raw(o.i, Uint16Array), bi = o.b && raw(o.b, Uint8Array), N = p.length / 3, sh = REST[side(1, P.armA)], el = REST[side(1, P.foreA)], wr = REST[side(1, P.hand)];
  if (fat || puff || tuck) for (let i = 0; i < N; i++) {
    const j = i * 3; let u = fat - tuck * smooth(.79, .87, r[j + 1]);
    if (puff) { const y = r[j + 1], z = Math.abs(r[j + 2]); a.set(r[j], y, z); const t1 = b.subVectors(a, sh).dot(c.subVectors(el, sh).normalize()), t2 = b.subVectors(a, el).dot(d.subVectors(wr, el).normalize()), t = t2 > 0 ? .285 + t2 : t1, off = t2 > 0 ? b.distanceTo(d.multiplyScalar(t2)) : b.subVectors(a, sh).distanceTo(c.multiplyScalar(t1)), arm = t > 0 && off < .098; u += puff * (Math.sqrt(Math.abs(Math.sin((arm && t > .075 ? t : y - .12) / .062 * Math.PI))) - .3) * smooth(1.47, 1.4, y); }
    for (let k = 0; k < 3; k++) { p[j + k] += n[j + k] / 127 * u; if (p2) p2[j + k] += n2[j + k] / 127 * u; }
  }
  if (mirror) { for (const A of [p, n]) for (let i = 2; i < A.length; i += 3) A[i] *= -1; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } for (let i = 0; i < bi.length; i++) if (bi[i] >= side(1, 0)) bi[i] -= side(1, 0) - side(0, 0); }
  const set = (k, A, n, u = false) => g.setAttribute(k, new THREE.BufferAttribute(A, n, u)); set('position', p, 3); set('rest', r, 3); set('normal', n, 3, true); set('ao', raw(o.a, Uint8Array), 1, true); g.setIndex(new THREE.BufferAttribute(ix, 1));
  if (p2) { set('stand', p2, 3); set('standN', n2, 3, true); }
  if (bi) { set('skinIndex', bi, 4); set('skinWeight', raw(o.w, Uint8Array), 4, true); }
  GEO.set(key, g); return g;
}

// ---- Cloth ----
// Everything a rider wears, painted and stitched where a point sits on the clothes at rest. H is a height in metres that becomes a
// tilt of the surface. A, B, C: the three colours. l: how far along a limb, ang: the angle around it.
const v3 = p => `vec3(${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)})`, at = p => v3(REST[side(1, p)]);
const CLOTH = `
  varying vec3 vR; varying float vAO; uniform vec3 pA, pB, pC, pRim; uniform float pEdge, pSnow; uniform sampler2D pMap;
  float H, Rough, Fuzz, Lens, Edge; vec3 Col;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float grain(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float line(float e) { float w = fwidth(e) * .7 + 1e-5; return smoothstep(-w, w, e); }
  // How much of a detail of size w is left when a pixel covers this much of it
  float seen(float e, float w) { return clamp(1.7 - fwidth(e) / w * 1.3, 0., 1.); }
  /* A sewn seam along e = 0: the cloth dips, with a row of stitches on either side. */
  void seam(float e, float on) { float k = min(1., .004 / (fwidth(e) + 1e-6)), g = exp(-e * e / 3.4e-6 * k * k) * on; H -= g * .0012 * k; Col *= 1. - .42 * g * k; float s = exp(-pow(abs(e) - .0055, 2.) / 7e-7) * on * seen(e, .002); H -= s * .0004; Col *= 1. - .13 * s; }
  /* A zip: raised tape, dark slot. */
  void zip(float e, float on, vec3 tape) { float t = smoothstep(.0072, .0056, abs(e)) * on; H += t * .001; Col = mix(Col, tape, t); float g = smoothstep(.0023, .001, abs(e)) * on * seen(e, .004); H -= g * .0014; Col *= 1. - .75 * g; }
  /* A patch sewn on top: e is above 0 inside. */
  void patchOn(float e) { H += .0017 * smoothstep(-.0014, .0014, e); float s = exp(-pow(e - .005, 2.) / 8e-7) * seen(e, .002); H -= s * .0005; Col *= 1. - .16 * s; }
  float fade2(vec2 q) { vec2 f = fwidth(q); return clamp(1.6 - 2.6 * max(f.x, f.y), 0., 1.); }
  /* Knitting: columns of small v's. */
  void knit(vec2 q, vec2 d) { vec2 s = q / d; float k = fade2(s), f = fract(s.x) - .5, v = s.y + abs(f) * 1.25, y = (1. - 3.2 * f * f) * (.5 + .5 * cos(v * 6.2831853)) * smoothstep(0., .1, abs(f)); H += (y - .4) * .0015 * k; Col *= mix(.86, mix(.52, 1.08, clamp(y * 1.3, 0., 1.)), k); }
  void weave(vec2 q, float d, float deep) { vec2 s = q / d; float k = fade2(s), w = sin(s.x * 6.2831853) * sin(s.y * 6.2831853); H += w * deep * k; Col *= 1. + .05 * w * k; }
  void twill(vec2 q, float d, float deep) { float s = (q.x + q.y) / d, k = fade2(vec2(s)), w = sin(s * 6.2831853); H += w * deep * k; Col *= 1. + .07 * w * k; }
  void ripstop(vec2 q, float d) { vec2 s = q / d, f = abs(fract(s) - .5); float k = fade2(s), g = max(smoothstep(.42, .48, f.x), smoothstep(.42, .48, f.y)); H += g * .00016 * k; Col *= 1. - .07 * g * k; }
  const vec3 SH = ${at(P.armA)}, EL = ${at(P.foreA)}, WR = ${at(P.hand)}, HP = ${at(P.thighA)}, KN = ${at(P.shinA)}, AN = ${at(P.foot)};
  /* Where M lies on a limb of two parts: metres along it, distance from its middle, angle around it (0 outwards, +90 degrees ahead). */
  vec3 limb(vec3 M, vec3 a, vec3 b, vec3 c) { float L = distance(a, b), t1 = dot(M - a, normalize(b - a)), t2 = dot(M - b, normalize(c - b)); bool low = t2 > 0. && t1 > L * .8; vec3 x = normalize(low ? c - b : b - a), r = M - (low ? b : a); float t = low ? L + t2 : t1; r -= x * dot(r, x); vec3 o = normalize(vec3(0., 0., 1.) - x * x.z), f = cross(o, x); return vec3(t, length(r), atan(dot(r, normalize(vec3(1., 0., 0.) - x * x.x)), dot(r, o))); }
`;
const JACKET = `{ vec3 R0 = R; float sd = R.z < 0. ? -1. : 1.; vec3 W = limb(vec3(R.xy, abs(R.z)), SH, EL, WR), q = R; q.y -= .12; q.x = max(q.x, -.125); bool onArm = W.x > .0 && W.y < .099; float Arm = onArm ? W.x : 0., ang = W.z, Body = onArm ? line(.075 - Arm) : 1., Skin = 1. - Body; vec2 uv = onArm && Arm > .075 ? vec2(ang * .07, Arm) : vec2(atan(q.z, q.x) * .17, q.y); Rough = .58;`;
const CUT = {
  yoke: `float e = q.y - 1.1 - .32 * abs(q.x) - .06 * sin(t * 9.); Col = mix(mix(A, B, line(.03 - abs(Arm - .33))), mix(mix(A, B, line(e)), C, line(.86 - q.y)), Body); seam(e, Body); seam(.86 - q.y, Body); seam(abs(Arm - .33) - .03, Skin); ripstop(uv, .0052);`,
  block: `float e = q.y - .98 + .5 * q.z * (q.x > 0. ? 1. : -1.); Col = mix(mix(A, B, line(Arm - .24)), mix(mix(B, A, line(e)), C, line(.02 - abs(e - .035))), Body); seam(e, Body); seam(abs(e - .035) - .02, Body); seam(Arm - .24, Skin); ripstop(uv, .0052);`,
  plaid: `vec2 p = uv / .085, k = vec2(line(fract(p.x) - .5), line(fract(p.y) - .5)); Col = A * (1. - .45 * k.x) * (1. - .45 * k.y); Col = mix(Col, B, .7 * max(line(.022 - abs(fract(p.x + .27) - .5)), line(.022 - abs(fract(p.y + .27) - .5)))); twill(uv, .003, .00022); Rough = .93; Fuzz = .55;`,
  drum: `float e = abs(q.y - 1.); Col = mix(mix(mix(A, B, line(.035 - abs(Arm - .17))), C, line(.035 - abs(Arm - .27))), mix(mix(A, B, line(.052 - e)), C, line(.014 - e)), Body); seam(.052 - e, Body); seam(abs(Arm - .17) - .035, Skin); ripstop(uv, .0052);`,
  zig: `float w = abs(fract(atan(q.z, q.x) * 1.9) - .5) * .13, e = q.y - 1. - w; Col = mix(mix(A, B, line(Arm - .3)), mix(mix(A, B, line(.034 - abs(e))), C, line(.016 - abs(e + .072))), Body); float s = (Body > .5 ? q.y : Arm) / .062, b = abs(sin(s * 3.14159265)); H += .004 * sqrt(b) + .0022 * (grain(R * vec3(70., 45., 70.)) - .5) * (1. - b); Col *= mix(.62, 1., smoothstep(0., .22, b)); Rough = .40;`,
  race: `Col = A * .9; float e = abs(t - .062); Col = mix(Col, B, mix(line(.24 - abs(ang)), max(line(.02 - e), line(.006 - abs(q.y - .86))), Body)); seam(.02 - e, Body); seam((.24 - abs(ang)) * .06, Skin); weave(uv, .0026, .0001); Rough = .46;`,
};
const SEWN = k => `float Shell = ${k === 'zig' ? '0.' : '1.'};
  if (!onArm) {
    vec2 p = vec2(.5 + q.z / .34, (q.y - .85) / .34); if (q.x < -.02 && p.x > 0. && p.x < 1. && p.y > 0. && p.y < 1.) { vec4 k = texture2D(pMap, p); Col = mix(Col, k.rgb, k.a); }
    float Front = step(.02, q.x) * step(q.y, 1.35);
    H += .0014 * smoothstep(.019, .017, t) * Front * Shell; zip(q.z, Front, C); zip(t - .118 - (.91 - q.y) * .42, Front * step(abs(q.y - .88), .062), B); zip(q.y - 1.075, Front * step(abs(q.z + .095), .036) * Shell, B); seam(q.x + .015, step(.09, t) * Shell); seam(q.y - .706, 1.);
  } else {
    seam(Arm - .075, Shell); seam((3.05 - abs(ang)) * .06, Shell); float Tab = min(min(Arm - .462, .49 - Arm), (.95 - abs(ang + .4)) * .045); if (Shell > .5) { patchOn(Tab); Col = mix(Col, B * .8, line(Tab)); } seam(Arm - .505, 1.);
  } }`;
const PANTS = `{ float sd = R.z < 0. ? -1. : 1.; vec3 W = limb(vec3(R.xy, abs(R.z)), HP, KN, AN); float l = W.x < .41 ? W.x / .41 : 1. + (W.x - .41) / .397, ang = W.z; vec2 uv = vec2(ang * .09, W.x); Rough = .8;
  float Knee = min(min(l - .80, 1.30 - l) * .42, (.80 - abs(ang - 1.5708)) * .09), Pocket = min(min(l - .40, .72 - l) * .42, (.62 - abs(ang + .15)) * .10);
  Col = mix(A, B, line((.13 - abs(ang - .75)) * .1) * line(l - .02)); Col = mix(Col, Col * .72, line(Knee)); patchOn(Knee); Col = mix(Col, Col * .88, line(Pocket)); patchOn(Pocket); seam((l - .50) * .42, step(0., Pocket));
  float Kick = min((l - 1.76) * .42, (abs(ang) - 2.1) * .08); Col = mix(Col, vec3(.035), line(Kick)); patchOn(Kick); seam((3.0 - abs(ang)) * .09, 1.); seam(R.y - .10, 1.); twill(uv, .0034, .0002); Fuzz = .16; Low = smoothstep(1., 1.9, l); Edge = 1. - .9 * smoothstep(1.5, 2.3, abs(ang)); }`;
const PAINT = {
  skin: `Col = mix(A, A * vec3(1.16, .8, .72), .5 * smoothstep(.03, .0, length(vec2(t2 - .046, R.y + .034))) * step(R.z, -.03)); Col = mix(Col, A * vec3(.86, .48, .46), smoothstep(.0235, .02, t2) * smoothstep(.0135, .009, abs(R.y + .071)) * step(R.z, -.07)); Col *= mix(.93, 1.06, grain(R * 60.)); H += (grain(R * 420.) - .5) * .00022 * fade2(R.xy * 420.); Rough = .46;`,
  plain: `Col = A;`,
  boot: `Rough = .52; Col = mix(A, vec3(.03), line(.06 - R.y) * .7); seam(R.y - .115, 1.); seam(R.y - .195, 1.); H += (grain(R * 330.) - .5) * .0004 * fade2(R.xy * 330.); Low = .8;`,
  dark: `Col = A; Rough = .5; Low = .7;`,
  strap: `Col = A; Rough = .72; weave(vec2(R.x + R.y, R.z), .0034, .00022); Low = .5;`,
  glove: `Rough = .62; H += (grain(R * 300.) - .5) * .0005 * fade2(R.xy * 300.); Col = mix(A, B, line(-.003 - R.y) * line(R.y + .021)); seam(R.y - .002, 1.); seam(R.y + .026, 1.); Col *= 1. - .25 * line(-R.x - .006) * line(R.y - .01);`,
  knit: `float a = atan(R.x, R.z); Col = mix(A, B, line(.024 - abs(R.y - .072 - .02 * clamp(-R.z, 0., .1)))); knit(vec2(a * .105, R.y), vec2(.0072, .006)); Rough = .95; Fuzz = .6;`,
  wool: `Col = A; knit(vec2(atan(R.z, R.x) * .13, R.y * 1.7 + length(R.xz) * 1.7), vec2(.0082, .0066)); Rough = .95; Fuzz = .6;`,
  end: `Col = mix(A, B, max(line(.018 - abs(R.y - .52)), max(line(.008 - abs(R.y - .48)), line(.008 - abs(R.y - .56))))); knit(R.xy, vec2(.0082, .0066)); Rough = .95; Fuzz = .6;`,
  hair: `float s = hash(floor(vec3(R.x * 340., 0., R.z * 340.))); Col = A * mix(.62, 1.2, s); Rough = .42; Fuzz = .3;`,
  braid: `float s = hash(floor(vec3(R.x * 500., 0., 0.))); Col = A * mix(.6, 1.15, s) * (.75 + .25 * abs(sin(R.y * 95. + R.x * 20.))); Rough = .45; Fuzz = .3;`,
  lens: `Rough = .07; Lens = 1.; Col = mix(B, A, smoothstep(-.02, .06, R.y));`,
  shell: `Rough = .2; Col = mix(A, B, line(.012 - abs(t2 - .044)) * line(R.y - .09));`,
};
const RIM = { value: new THREE.Color('#a9d4ff') };
const MIX = `float zone(vec3 R) { float s = smoothstep(-.03, .03, R.z), arm = smoothstep(.17, .24, abs(R.z)) * uArm; return mix(uFold.x, mix(uFold.y, uFold.z, s), max(arm, uLeg * smoothstep(.80, .60, R.y))); }`;
/** part: what it is painted with. A, B, C: colours. o: map, rim, snow and fold uniforms shared by one rider, legs or arms that fold on their own. */
function paint(mat, part, A, B = A, C = A, o = {}) {
  const u = { pA: { value: new THREE.Color(A) }, pB: { value: new THREE.Color(B) }, pC: { value: new THREE.Color(C) }, pRim: RIM, pMap: { value: o.print || null }, pEdge: { value: o.rim ?? .24 }, pSnow: o.snow || { value: 0 }, uFold: o.fold || { value: V(0, 0, 0) } }, code = CUT[part] ? JACKET + CUT[part] + SEWN(part) : part === 'pants' ? PANTS : PAINT[part], rich = mat.isMeshStandardMaterial;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 rest; attribute float ao; varying vec3 vR; varying float vAO; ${o.fold ? `attribute vec3 stand, standN; uniform vec3 uFold; const float uArm = ${o.legs ? '0.' : '1.'}, uLeg = ${o.legs ? '1.' : '0.'}; ${MIX}` : ''}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvR = rest; vAO = ao;' + (o.fold ? 'float zk = zone(rest); objectNormal = mix(objectNormal, standN, zk);' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.fold ? 'transformed = mix(transformed, stand, zone(rest));' : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + CLOTH)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 R = vR, A = pA, B = pB, C = pC; float t = abs(R.z), t2 = abs(R.x), Low = 0.; H = 0.; Edge = 1.; Rough = .6; Fuzz = 0.; Lens = 0.; Col = A;
        ${code}
        float stick = clamp(pSnow * (.35 + 1.1 * Low) + .12 * Low, 0., 1.) * (1. - Lens), snow = smoothstep(1. - stick * .72, 1.1 - stick * .62, .6 * grain(R * 55.) + .4 * grain(R * 160.) + .1); Col = mix(Col, vec3(.86, .9, .96), snow); Rough = mix(Rough, .75, snow); H += snow * .0012;
        diffuseColor.rgb *= Col * mix(.36, 1., vAO); Fuzz *= 1. - snow; }`);
    if (rich) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = Rough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1) * faceDirection, ad = max(abs(det), 1e-12); vec3 g = sign(det) * (dFdx(H) * r1 + dFdy(H) * r2); float gl = length(g); g *= min(1., ad * .9 / max(gl, 1e-12)); normal = normalize(ad * normal - g); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 N = normalize(normal), E = normalize(vViewPosition); float ndv = clamp(dot(N, E), 0., 1.), r = pow(1. - ndv, 3.4); totalEmissiveRadiance += pRim * r * pEdge * Edge * vAO * (.35 + .65 * diffuseColor.rgb);
        #if NUM_HEMI_LIGHTS > 0
        vec3 sky = hemisphereLights[0].skyColor, low = hemisphereLights[0].groundColor; totalEmissiveRadiance += diffuseColor.rgb * Fuzz * pow(1. - ndv, 2.2) * sky * .16;
        if (Lens > .5) { vec3 w = inverseTransformDirection(reflect(-E, N), viewMatrix); float h = smoothstep(-.06, .1, w.y + .05 * sin(w.x * 7.) * sin(w.z * 5. + 1.)); vec3 tint = mix(diffuseColor.rgb, diffuseColor.gbr, .4 * r); totalEmissiveRadiance += tint * mix((low + sky) * .42, sky * mix(.85, .25, clamp(w.y * 1.4, 0., 1.)), h) * .55; }
        #endif
      }`);
  };
  mat.customProgramCacheKey = () => part + (o.print ? 'p' : '') + (o.fold ? 'f' : '') + (rich ? 'r' : ''); return mat;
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

/** Scarf ends and long hair: a tube of LINKS rings, bent every frame. */
const LINKS = 10, STEP = [.074, .055], RING = 10;
function bandGeometry(hair) {
  const n = LINKS * RING, g = new THREE.BufferGeometry(), R = new Float32Array(n * 3), ix = [], L = hair ? STEP[1] : STEP[0];
  for (let i = 0; i < LINKS; i++) for (let k = 0; k < RING; k++) { R[(i * RING + k) * 3] = hair ? k * .02 : Math.cos(k / RING * TAU) * .055; R[(i * RING + k) * 3 + 1] = i * L * (hair ? 1 : .9); }
  for (let i = 0; i < LINKS - 1; i++) for (let k = 0; k < RING; k++) { const p = i * RING + k, r = i * RING + (k + 1) % RING; ix.push(p, r, p + RING, r, r + RING, p + RING); }
  for (let k = 1; k < RING - 1; k++) { const z = n - RING; ix.push(z, z + k + 1, z + k); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('rest', new THREE.BufferAttribute(R, 3)); g.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); g.setIndex(ix); return g;
}
const TWO = [0, 1], FACE = Qn().setFromAxisAngle(Y, -Math.PI / 2), PIVOT = V(0, .45, 0), MID = V(0, .78, 0);

export class RiderModel {
  /** look: { jacket, pants, accent, hat, skin, hair, head, cut, emblem, big, slim, long, beard }. best: the finest clothes, for whoever is close to the camera. */
  constructor(look, name, lite = false, best = true) {
    this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body); this.look = look; this.lite = lite;
    const size = this.size = look.big ? 1.075 : look.slim ? .97 : 1.01, fat = look.big ? .016 : look.slim ? -.005 : .002, lod = lite ? '_' : best ? '' : '~', Z = lite ? '_' : ''; this.B = new Body(size);
    const snow = this.snow = { value: 0 }, fold = { value: V() }, foldL = { value: V() }, M = (r = .75, o = {}) => lite ? new THREE.MeshLambertMaterial({ color: '#fff', ...o }) : new THREE.MeshStandardMaterial({ color: '#fff', roughness: r, ...o });
    const W = (part, a, b, c, o = {}) => paint(M(), part, a, b, c, { snow, ...o }), add = (g, m, p = this.body) => { const x = new THREE.Mesh(g, m); x.castShadow = !lite; p.add(x); return x; }, at = (n, m, p) => add(shape(n + Z), m, p), cut = CUT[look.cut] ? look.cut : 'yoke';
    const mj = this.mj = W(cut, look.jacket, look.accent, look.trim || look.pants, { print: backPrint(look, name), fold }), mp = W('pants', look.pants, look.accent, look.jacket, { fold: foldL, legs: 1 }), ms = W('skin', look.skin), md = W('dark', '#20272f'), mb = W('boot', look.boots || '#e8e4da'), ma = W('strap', look.accent), mg = W('glove', look.gloves || '#262d36', look.accent), mhair = W('hair', look.hair), knit = W('knit', look.hat, look.accent), mh = W(look.head === 'helmet' ? 'shell' : 'plain', look.hat, look.accent);
    BOARD ||= boardGeometry(); this.board = new THREE.Group(); this.body.add(this.board); add(BOARD, lite ? new THREE.MeshLambertMaterial({ map: boardTexture(look, name), side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: '#fff', roughness: .24, map: boardTexture(look, name), side: THREE.DoubleSide }), this.board);
    // Clothes on bones. The bones are worked out in body.js, so only their matrices exist here
    const bones = Array.from({ length: BONES }, () => new THREE.Bone()), sk = this.skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); sk.update = () => {}; sk.computeBoneTexture();
    const skin = (g, m) => { const x = new THREE.SkinnedMesh(g, m); x.bindMode = 'detached'; x.bind(sk, new THREE.Matrix4()); x.castShadow = !lite; x.frustumCulled = false; this.body.add(x); return x; };
    this.folds = [fold.value, foldL.value]; this.worn = [skin(shape('jacket' + lod, { fat, puff: cut === 'zig' ? .012 : 0 }), mj), skin(shape('pants' + lod, { fat: fat * .7, tuck: .016 }), mp)]; skin(shape('glove' + lod), mg); skin(shape('glove' + lod, { mirror: 1 }), mg);
    this.boots = TWO.map(() => { const boot = new THREE.Group(); this.body.add(boot); at('boot', mb, boot); at('sole', md, boot); at('binding', md, boot); at('straps', ma, boot); boot.scale.setScalar(size); return boot; });
    // Head: a face behind goggles, then hair or a hat
    this.head = new THREE.Group(); this.body.add(this.head); const h = this.head, k = look.head, hat = { pom: 'beanie' }[k] || k; h.scale.setScalar(1.07 * size + (look.big ? .02 : 0)); at('face', ms, h); at('frame', W('dark', look.frame || '#1b2129'), h);
    at('lens', W('lens', look.lens || '#ff9a2e', new THREE.Color(look.lens || '#ff9a2e').offsetHSL(.09, 0, -.12)), h); at('strap_' + hat, ma, h);
    at(hat, hat === 'beanie' ? knit : hat === 'buns' || hat === 'mohawk' ? mhair : mh, h); if (k === 'pom') at('pom', W('knit', look.accent), h); if (k === 'beanie' || k === 'cap' || k === 'pom') at('nape', mhair, h); if (look.beard) at('beard', mhair, h);
    this.mats = [mj, mp, ms, md, mb, ma, mg, mhair, knit, mh];
    // Scarf: a sculpted wrap around the neck and loose ends that blow in the wind. Long hair hangs in place of the second end
    const sc = look.scarf || look.accent, s2 = look.scarf2 || (look.jacket === sc ? '#ffffff' : look.jacket), wool = W('wool', sc), end = W("end", sc, s2); this.wrap = new THREE.Group(); this.wrap.scale.setScalar(size); this.body.add(this.wrap); at('wrap', wool, this.wrap);
    this.scarf = new THREE.Group(); this.hair = !!look.long; this.tails = TWO.map(i => { const hair = i === 1 && this.hair, m = new THREE.Mesh(bandGeometry(hair), hair ? W('braid', look.hair) : end); m.frustumCulled = false; m.castShadow = !lite; this.scarf.add(m); const v = () => Array.from({ length: LINKS }, () => V()); return { m, hair, p: v(), was: v(), wide: V(0, 0, 1) }; });
    this.cur = blend(newPose(), POSES.ride, POSES.ride, 0); this.mir = newPose(); this.pose = newPose(); this.foot = TWO.map(() => ({ pos: V(), rot: Qn() })); this.was = TWO.map(() => ({ pos: V(), rot: Qn() })); this.bd = { pos: V(), rot: Qn() }; this.held = { pos: V(), rot: Qn() }; this.whole = Qn(); this.look3 = V(); this.lean = { pos: V(), rot: Qn() };
    this.t = Math.random() * 9; this.roll = this.airK = this.pr = this.tipB = this.headA = this.headUp = 0; this.sw = -1; this.neckWas = V(); this.fresh = true; this.phase = 0;
    this.see = 1; const S = this.solid = new Set(); if (!lite) for (const g of [this.group, this.scarf]) g.traverse(o => { if (o.material) { o.material.alphaHash = true; S.add(o.material); } });
  }
  /** See-through riders: 1 is solid. Used for a rival between the camera and the player. */
  fade(k) { if (Math.abs(k - this.see) < .01) return; this.see = k; for (const m of this.solid) m.opacity = k; }
  /** Pose from the simulation. opt.pose holds one of the poses, for menus and pictures. */
  update(S, dt, opt = {}) {
    this.t += dt; const t = this.t, body = this.B, leg = body.leg, show = !!opt.pose, rail = S.mode === 'rail', crash = S.mode === 'crash', ground = S.mode === 'ground', air = S.mode === 'air' && S.airT > .05, drift = S.drift || 0, press = S.press || 0;
    let want = 'ride', rate = 9, roll = 0, sup = -1, u = 0;
    // ---- which pose ----
    if (crash) { want = 'crash'; rate = 12; }
    else if (rail) want = S.railStyle === 'Nosepress' ? 'nose' : S.railStyle === 'Tailpress' ? 'tail' : 'rail';
    else if (air) { want = S.grabNow ? grabPose(S.grabNow) : Math.abs(S.wFlip) > 2.5 ? 'flip' : 'air'; rate = S.grabNow ? 12 : 8; if (S.free) roll = -S.lean * .35; }
    else { if (press) want = press > 0 ? 'nose' : 'tail'; else if (S.charge > .02 || S.input.jump) want = 'charge'; else if (drift * Math.abs(S.lean) > .3) want = 'ride'; else if (S.input.pitch < -.3) want = 'brake'; else if (S.input.pitch > .3 || S.boosting) want = 'tuck'; roll = -S.lean * (.6 + .25 * drift); }
    if ((air || rail) && S.super) { sup = S.super.i; u = clamp(S.super.t / 1.15); }
    if (S.shoveT > 0) { want = 'shove'; rate = 22; } if (S.whirl > 0 && !crash) { want = 'brake'; rate = 20; }
    if (show) { want = POSES[opt.pose] ? opt.pose : 'idle'; rate = opt.fast ? 60 : 6; roll = 0; }
    blend(this.cur, this.cur, POSES[want], 1 - Math.exp(-rate * dt)); this.roll = damp(this.roll, roll, 10, dt); this.airK = crash ? 1 : damp(this.airK, air ? 1 : 0, air ? 7 : 16, dt);
    const squash = S.landT < .35 && ground && !show ? Math.sin(S.landT / .35 * Math.PI) : 0, leap = air && S.popped && S.airT < .36 && !S.grabNow && !show ? Math.sin(S.airT / .36 * Math.PI) : 0; // springing off the snow
    this.snow.value = crash ? Math.min(1, this.snow.value + dt * 2.5) : Math.max(show ? 0 : .06, this.snow.value - dt * .07);
    // Riding switch, the shoulders open toward the other end of the board: the same pose, mirrored
    const face = S.switch && !show; if (this.sw < 0) this.sw = face ? 1 : 0; this.sw = damp(this.sw, face && !(S.grabNow || sup >= 0) ? 1 : 0, 9, dt);
    const p = blend(this.pose, this.cur, this.sw > .001 ? mirror(this.mir, this.cur) : this.cur, this.sw), [h0, h1] = p.hand;
    if (leap) { p.hips.y = Math.min(.98, p.hips.y + leap * .22); p.fold -= leap * .25; for (const h of p.hand) h.reach.y += .3 * leap; }
    p.hips.y -= squash * .24; p.fold += squash * .3; for (const h of p.hand) { h.reach.x += .1 * squash; h.reach.y += .16 * squash; h.reach.z += .14 * squash; }
    // ---- life ----
    if (crash) { for (const i of TWO) p.hand[i].reach.add(a.set(Math.sin(t * 13 + i * 2), Math.cos(t * 11 + i * 2), .3 * Math.sin(t * 9 + i)).multiplyScalar(.5)); p.fold += .25 * Math.sin(t * 7); }
    else if (S.whirl > 0) for (const i of TWO) p.hand[i].reach.add(a.set(.25 * Math.sin(t * 19 + i * 2.4), .45 + .3 * Math.sin(t * 23 + i * 3), .2 * Math.cos(t * 17 + i)));
    else if (!S.grabNow && sup < 0) {
      h0.reach.y += Math.sin(t * 2.1) * .025; h1.reach.y += Math.sin(t * 2.1 + 1) * .03; p.hips.y += Math.sin(t * 2.1) * .006; p.fold += Math.sin(t * 2.1 + .6) * .012;
      if (ground && !show) {
        // Knees and arms take the bumps
        const j = Math.min(1, S.speed / 40); p.hips.y += (Math.sin(t * 37) * .01 + wob(t * 3.1, 4) * .022) * j; p.fold += wob(t * 2.3, 9) * .05 * j; h0.reach.add(a.set(wob(t * 1.8, 1), wob(t * 2, 2), wob(t * 1.6, 3)).multiplyScalar(.05 * j)); h1.reach.add(a.set(wob(t * 1.7, 5), wob(t * 1.9, 6), wob(t * 1.5, 7)).multiplyScalar(.05 * j));
        // Leaning into a turn the board tips further than the chest, and the body sinks into it
        const r = this.roll * (face ? -1 : 1), z = Math.abs(r); p.fold += r * .55; p.hips.y -= .2 * z; p.hips.x -= .05 * r; for (const h of p.hand) h.reach.add(a.set(.1 * r, -.1 * z, .22 * z));
      }
      if (rail || press) { const bal = S.bal || 0, k = clamp(Math.abs(bal) * 1.4), w = Math.sin(t * 11) * .18 * k, way = S.switch ? -1 : 1; p.hips.y -= .06 * k; h0.reach.y += bal * .5 * way + w; h1.reach.y -= bal * .5 * way + w; }
    }

    // ---- the board: held where a grab wants it, tipped by presses ----
    const { bd, foot, was, held: hold, whole, lean } = this, inAir = sup >= 0 ? 0 : show ? +!!opt.board : this.airK; p.tilt *= inAir; p.tip *= inAir;
    bd.rot.setFromAxisAngle(X, p.tip).multiply(q.setFromAxisAngle(Z, p.tilt)); bd.pos.copy(PIVOT).sub(a.copy(PIVOT).applyQuaternion(bd.rot));
    const gp = rail ? (sup >= 0 ? 0 : S.railStyle === 'Nosepress' ? 1 : S.railStyle === 'Tailpress' ? -1 : 0) : air ? 0 : press; this.pr = damp(this.pr, gp * (S.switch ? -1 : 1), 12, dt);
    if (Math.abs(this.pr) > .01 && sup < 0) { q.setFromAxisAngle(X, this.pr * -.24); bd.pos.applyQuaternion(q).y += .13 * Math.abs(this.pr); bd.rot.premultiply(q); }
    strapped(foot, bd); hold.pos.copy(bd.pos); hold.rot.copy(bd.rot);
    if (S.flick && air && !show) { // a flip trick: the feet let go and tuck, the board turns underneath
      const k = S.flick, w = clamp(k.t / k.T), up = Math.sin(w * Math.PI), turn = TAU * (k.n > 1 ? w : w * w * (3 - 2 * w)), i = k.i, h = [.42, .42, .62, .24][i] * up; p.hips.y += .1 * up; p.fold += .16 * up; for (const f of foot) f.pos.y += h; bd.pos.y -= .06 * up; for (const q of p.hand) { q.reach.y += .22 * up; q.reach.x += .12 * up; }
      if (i === 2) bd.pos.y += .3 * up; bd.rot.multiply(q.setFromAxisAngle(i === 3 ? Y : i === 2 ? X : Z, i === 1 ? -turn : turn));
    } whole.identity(); lean.pos.set(0, 0, 0); lean.rot.identity();
    const env = sup >= 0 ? smooth(0, .16, u) * (1 - smooth(.86, 1, u)) : 0; if (sup >= 0) this.signature(sup, u, env, p, t);

    // ---- where the rider stands: flips turn around the body, not the board ----
    const G = this.group; G.quaternion.copy(S.q); if (S.whirl > 0) { const k = 1 - S.whirl / (S.whirlT || 1); G.quaternion.multiply(q.setFromAxisAngle(Y, TAU * 2 * k * (2 - k))); } if (face) G.quaternion.multiply(q.setFromAxisAngle(Y, Math.PI)); G.position.copy(S.pos).addScaledVector(a.copy(MID).sub(b.copy(MID).applyQuaternion(G.quaternion)), this.airK); if (S.goat > 0) G.position.y += .95;
    if (sup !== 1) { const r = this.roll * (face ? -1 : 1); lean.pos.set(0, .085 * Math.abs(Math.sin(r)) * (1 - this.airK), 0); lean.rot.setFromAxisAngle(Z, r); } // on its edge the board stands in the snow, not under it
    // Tipping on a rail or in a butter, around the line of travel
    this.tipB = damp(this.tipB, !show && sup < 0 && (rail || (press && !air)) ? S.bal || 0 : 0, 14, dt);
    if (Math.abs(this.tipB) > .01) { a.copy(S.vel).normalize().applyQuaternion(q.copy(G.quaternion).invert()).setY(0); if (a.lengthSq() > .2) lean.rot.premultiply(q.setFromAxisAngle(a.normalize(), this.tipB * .55)); }
    this.body.position.copy(lean.pos); this.body.quaternion.copy(lean.rot);

    // ---- look where you are going: down the hill, into spins, at landings ----
    const look = this.look3.set(.8, 0, -.5);
    if (sup === 4) look.set(0, 0, -1).lerp(a.set(.5, .3, -.8), env);
    else if (!show) {
      let g = 1.1 - p.twist, nod = -.08; // measured from the chest, towards the nose
      if (crash) g = 0; else if (air && Math.abs(S.wSpin) > 2.5) { g = 1.15 * Math.sign(S.wSpin); nod = -.12; }
      else if (S.vel.lengthSq() > 9) {
        a.copy(S.vel); if (air) a.y *= .6; a.normalize().applyQuaternion(q.copy(G.quaternion).multiply(lean.rot).invert()); g = Math.atan2(-a.z, a.x) - p.twist; g = Math.atan2(Math.sin(g), Math.cos(g)); if (Math.abs(g) > 2.3 && this.headA) g = Math.abs(g) * Math.sign(this.headA);
        if (ground) g += S.lean * .12 * (face ? 1 : -1); nod = clamp(a.y, -.7, .3);
      }
      this.headA = damp(this.headA, clamp(g, -1.45, 1.45), air ? 8 : 11, dt); this.headUp = damp(this.headUp, nod, 8, dt); const w = p.twist + this.headA; look.set(Math.cos(w), Math.tan(this.headUp), -Math.sin(w));
    }
    body.solve(p, foot, hold, look, whole); this.place();
    if (this.scarfOn && dt > 1e-4) this.stepTails(S, dt);
  }
  /** Puts what was solved into the picture. */
  place() {
    const { B: { pos, rot, bend }, size: s, skeleton: sk } = this, M = sk.boneMatrices;
    for (let i = 0, j = 0; i < BONES; i++, j += 16) { const r = rot[i], p = pos[i], o = REST[i], x = r.x, y = r.y, z = r.z, w = r.w, x2 = x + x, y2 = y + y, z2 = z + z, m0 = (1 - y * y2 - z * z2) * s, m1 = (x * y2 + w * z2) * s, m2 = (x * z2 - w * y2) * s, m4 = (x * y2 - w * z2) * s, m5 = (1 - x * x2 - z * z2) * s, m6 = (y * z2 + w * x2) * s, m8 = (x * z2 + w * y2) * s, m9 = (y * z2 - w * x2) * s, m10 = (1 - x * x2 - y * y2) * s; M[j] = m0; M[j + 1] = m1; M[j + 2] = m2; M[j + 4] = m4; M[j + 5] = m5; M[j + 6] = m6; M[j + 8] = m8; M[j + 9] = m9; M[j + 10] = m10; M[j + 12] = p.x - m0 * o.x - m4 * o.y - m8 * o.z; M[j + 13] = p.y - m1 * o.x - m5 * o.y - m9 * o.z; M[j + 14] = p.z - m2 * o.x - m6 * o.y - m10 * o.z; M[j + 15] = 1; }
    sk.boneTexture.needsUpdate = true; this.board.position.copy(this.bd.pos); this.board.quaternion.copy(this.bd.rot); for (const i of TWO) { this.boots[i].position.copy(this.foot[i].pos); this.boots[i].quaternion.copy(this.foot[i].rot); }
    this.head.quaternion.multiplyQuaternions(rot[B.head], FACE); this.head.position.copy(pos[B.head]).add(a.set(-.004, .094 * s, 0).applyQuaternion(rot[B.head])); this.wrap.position.copy(pos[B.neck1]).add(a.set(0, -.012, 0).applyQuaternion(rot[B.neck1])); this.wrap.quaternion.copy(rot[B.neck1]);
    // The clothes have two sets of folds: 0 as they lie when riding, 1 when standing up straight
    const st = i => smooth(.85, .25, bend.elbow[i]), kn = i => smooth(1.25, .55, bend.knee[i]); const [m0, m1] = this.folds; m0.set(smooth(1, .4, (bend.hip[0] + bend.hip[1]) / 2), st(0), st(1)); m1.set(m0.x, kn(0), kn(1));
    if (this.holders) for (const [i, h] of this.holders) { h.position.copy(pos[i]); h.quaternion.copy(rot[i]); }
  }
  /** Signature tricks move board and body apart, then bring them back. */
  signature(sup, u, env, p, t) {
    const { bd, foot, was, held: hold, whole, lean } = this, [h0, h1] = p.hand, leg = this.B.leg, ankle = this.B.ankle; hold.pos.set(0, 0, 0); hold.rot.identity(); for (const i of TWO) { was[i].pos.copy(foot[i].pos); was[i].rot.copy(foot[i].rot); }
    // Where the hips and soles go, how far the chest leans, and how the feet point
    const stand = (hx, hy, hz, f0, f1, fold, toes = 0) => { for (const i of TWO) { foot[i].pos.lerpVectors(was[i].pos, a.set(...(i ? f1 : f0)), env); foot[i].rot.copy(was[i].rot).multiply(q.setFromAxisAngle(Z, -toes * env)); } b.addVectors(foot[0].pos, foot[1].pos).multiplyScalar(.5); p.hips.lerp(a.set(hx - b.x, (hy - b.y - ankle) / leg, hz - b.z), env); p.fold = lerp(p.fold, fold, env); p.lean *= 1 - env; p.twist *= 1 - env; };
    const take = (h, x, y, z, palm, point, curl = .7) => { h.hold = env; h.grip.set(x, y, z); h.palm.set(...palm); h.point.set(...point); h.curl = lerp(h.curl, curl, env); }, let_ = (h, x, y, z, el = .3) => { h.reach.lerp(a.set(x, y, z), env); h.elbow = lerp(h.elbow, el, env); h.hold *= 1 - env; };
    if (sup === 0) { const s = Math.sin(t * 15) * .1; bd.pos.set(0, 2.12 * env, 0); bd.rot.setFromAxisAngle(Y, u * TAU * 4); stand(0, 1, 0, [.1, .08 + s, -.2], [-.1, .08 - s, .2], .02, .5); take(h0, .05, 2.08, -.09, [0, 1, 0], [1, .2, 0]); take(h1, -.05, 2.08, .09, [0, 1, 0], [1, .2, 0]); } // the board spins overhead
    else if (sup === 1) { bd.pos.set(0, 2.25 * env, 0); bd.rot.setFromAxisAngle(Z, Math.PI / 2 * env); stand(0, 1, 0, [-.05, .08, -.09], [-.05, .08, .09], 0, .9); take(h0, .06, 2.12, -.24, [0, 1, 0], [1, .2, 0]); take(h1, .06, 2.12, .24, [0, 1, 0], [1, .2, 0]); lean.pos.set(0, .9 * env, .9 * env); lean.rot.setFromAxisAngle(X, -1.35 * env); } // hanging from it like a glider
    else if (sup === 2) { const s = Math.sin(t * 24); bd.pos.set(.36 * env, .98 * env, -.02 * env); bd.rot.identity().slerp(q.setFromAxisAngle(X, -.5).multiply(q2.setFromAxisAngle(Z, -Math.PI / 2 + .2)), env); stand(-.05, .84, 0, [.1, 0, -.42], [.35, .31 + .1 * s, .4], -.18 + .1 * s); take(h0, .36, 1.25 + Math.sin(t * 9) * .05, -.42, [-.8, .3, 0], [.2, .6, .7], .8); take(h1, .46, .92 + s * .1, .16, [-1, 0, 0], [0, -.3, -1], .45); } // air guitar
    else if (sup === 3) { bd.pos.set(0, -.12 * env, 0); bd.rot.setFromAxisAngle(Z, smooth(.08, .92, u) * TAU * 5); stand(-.05, .95, 0, [.12, .42, -.2], [.12, .42, .2], .18, .4); let_(h0, .25, .42, .8); let_(h1, .15, .42, .8); } // running on it while it rolls
    else if (sup === 4) { // a handstand on the board, with a wave
      const w = smooth(.3, .5, u) * (1 - smooth(.6, .8, u)), kick = Math.sin(t * 8) * .2, y0 = p.hips.y * leg + ankle, long = lerp(y0, leg * .97 + ankle, env); whole.setFromAxisAngle(Z, -Math.PI * env);
      for (const i of TWO) { const s = i ? 1 : -1; foot[i].pos.set(s * kick * env, -long, s * lerp(STANCE, .26, env)).applyQuaternion(whole).y += lerp(y0, 1.14, env); foot[i].rot.copy(whole).multiply(was[i].rot).multiply(q.setFromAxisAngle(Z, -.7 * env)); }
      p.hips.lerp(a.set(0, .97, 0), env); p.fold *= 1 - env; p.lean *= 1 - env; p.twist *= 1 - env; take(h0, 0, .05, -.2, [0, -1, 0], [.2, 0, -1], .1); take(h1, .1 + .6 * w, .05 + .8 * w, .22 + .2 * w, [w, w - 1, 0], [.2 * (1 - w), .4 * w, 1], .1);
    } else { const w = smooth(.12, .88, u) * TAU; bd.pos.set(Math.sin(w) * 3.4, Math.sin(w / 2) * 1.2, -(1 - Math.cos(w)) * 2.4); bd.rot.setFromAxisAngle(Y, u * TAU * 5); stand(0, .92, 0, [.2, .08, -.25], [-.18, .24, .3], .12, .4); let_(h0, .85, .15, .35, .2); let_(h1, -.3, -.45, .55); } // thrown out and caught again
  }
  attachScarf(scene) { scene.add(this.scarf); this.scarfOn = true; this.fresh = true; }
  /** Two chains kept relative to the neck, blown back by the wind of riding, kept off the body. */
  stepTails(S, dt) {
    dt = Math.min(dt, .034); const { B: { pos, rot }, size: sz } = this, Q = this.tq ||= Qn(), root = this.tr ||= V(), neck = this.tn ||= V(), W = this.tw ||= { hips: V(), mid: V(), head: V(), s0: V(), s1: V(), hood: V(), back: V(), side: V(), jerk: V(), across: V(), at: V() }, vel = S.vel, speed = vel.length();
    Q.copy(this.group.quaternion).multiply(this.body.quaternion); root.copy(this.body.position).applyQuaternion(this.group.quaternion).add(this.group.position); const world = (o, v) => o.copy(v).applyQuaternion(Q).add(root), rel = (o, v) => world(o, v).sub(neck), n1 = rot[B.neck1];
    world(neck, pos[B.neck1]); rel(W.hips, pos[B.pelvis]); rel(W.mid, pos[B.spine4]); rel(W.head, a.set(0, .08, 0).applyQuaternion(rot[B.head]).add(pos[B.head])); rel(W.s0, pos[side(0, P.armA)]); rel(W.s1, pos[side(1, P.armA)]); rel(W.hood, a.set(-.10, -.05, 0).multiplyScalar(sz).applyQuaternion(n1).add(pos[B.neck1]));
    W.back.set(-1, 0, 0).applyQuaternion(n1).applyQuaternion(Q); W.side.set(0, 0, 1).applyQuaternion(n1).applyQuaternion(Q); W.jerk.subVectors(neck, this.neckWas).addScaledVector(vel, -dt).clampLength(0, .12); // how the neck moved within the ride: spins and landings swing the scarf
    const fresh = this.fresh || neck.distanceToSquared(this.neckWas) > 25, steps = Math.max(1, Math.round(dt * 150)), h = dt / steps; this.neckWas.copy(neck); this.fresh = false; W.across.crossVectors(vel, Y); if (W.across.lengthSq() < 1) W.across.copy(W.side); else W.across.normalize(); this.scarf.position.copy(neck);
    // A capsule or a ball keeps a point outside
    const outside = (p, A, C, r) => { d.subVectors(C, A); const l = d.lengthSq(), k = l > 1e-9 ? clamp(e.subVectors(p, A).dot(d) / l) : 0; e.copy(A).addScaledVector(d, k); d.subVectors(p, e); const x = d.length(); if (x < r) p.copy(e).addScaledVector(x > .01 ? d.divideScalar(x) : W.back, r); };
    const ph0 = this.phase, zero = this.tz ||= V();
    for (const i of TWO) {
      const C = this.tails[i], { p, hair } = C, L = STEP[i], grip = hair ? .1 : .26, wave = hair ? .35 : 1, off = i ? 2.1 : 0; rel(W.at, a.set(i ? (hair ? -.085 : -.150) : -.145, hair ? .10 : .035, i ? .020 : -.018).multiplyScalar(sz).applyQuaternion(n1).add(pos[B.neck1]));
      if (fresh) for (let j = 0; j < LINKS; j++) { p[j].copy(W.at).addScaledVector(W.back, j * .03).y -= j * L * .9; C.was[j].copy(p[j]); }
      this.phase = ph0; const f = Math.min(speed, 34) ** 2 * .085 * wave * (1 + .5 * wob(this.t * .7, 11 + i));
      for (let s = 0; s < steps; s++) {
        this.phase += h * (4 + Math.min(speed, 45) * .55); p[0].copy(W.at); const ph = this.phase;
        for (let j = 1; j < LINKS; j++) {
          const w = j / (LINKS - 1), v = b.subVectors(p[j], C.was[j]).divideScalar(h); C.was[j].copy(p[j]); const al = c.subVectors(p[j], p[j - 1]).normalize(), wind = d.copy(vel).multiplyScalar(-lerp(.45, 1, w)).sub(v), sl = wind.dot(al), fx = wind.addScaledVector(al, -sl), acc = e.copy(fx).multiplyScalar(grip * Math.min(28, fx.length()) + .8).addScaledVector(al, sl * .5); acc.y -= 9.8;
          // Eddies run down the cloth and grow towards its end
          a.copy(W.across).addScaledVector(al, -W.across.dot(al)); acc.addScaledVector(a, Math.sin(ph - j * .95 + off) * f * w); a.copy(Y).addScaledVector(al, -al.y); acc.addScaledVector(a, Math.sin(ph * .77 - j * .8 + 1 + off) * f * w * .9);
          v.addScaledVector(acc, h).clampLength(0, 16); p[j].addScaledVector(v, h).addScaledVector(W.jerk, -1 / steps);
        }
        for (let n = 0; n < 5; n++) for (let j = 1; j < LINKS; j++) {
          a.subVectors(p[j], p[j - 1]); const l = Math.max(1e-6, a.length()); a.multiplyScalar((L - l) / l); if (j > 1) { p[j].addScaledVector(a, .5); p[j - 1].addScaledVector(a, -.5); } else p[j].add(a);
          outside(p[j], W.hips, W.mid, .225 * sz); outside(p[j], W.mid, zero, .19 * sz); outside(p[j], W.s0, W.s1, .118 * sz); if (!hair || j > 2) outside(p[j], W.head, W.head, .165 * sz); outside(p[j], W.hood, W.hood, .15 * sz);
        }
      }
      // The band keeps its width, starts flat on the back and rolls gently along its length
      const want = a.copy(W.side).lerp(Y, hair ? 0 : .45 * clamp(speed / 20)).normalize(); if (fresh) C.wide.copy(want); if (C.wide.dot(want) < 0) want.negate(); C.wide.lerp(want, 1 - Math.exp(-7 * dt)).normalize();
      const PA = C.m.geometry.attributes.position, NA = C.m.geometry.attributes.normal, x = b.copy(W.side), al = c, up = d; let o = 0;
      for (let j = 0; j < LINKS; j++) {
        al.subVectors(p[Math.min(LINKS - 1, j + 1)], p[j ? j - 1 : 0]).normalize(); x.addScaledVector(al, -x.dot(al)); if (x.lengthSq() < 1e-6) x.copy(W.side); x.normalize(); if (j) { e.copy(C.wide).addScaledVector(al, -C.wide.dot(al)); x.lerp(e, .3); x.addScaledVector(al, -x.dot(al)).normalize(); } up.crossVectors(al, x); x.addScaledVector(up, Math.sin(this.phase * .6 - j * .8 + off) * (hair ? .05 : .2) * clamp(speed / 15)).normalize(); up.crossVectors(al, x).normalize();
        const k = j / (LINKS - 1), w = (hair ? lerp(.030, .010, k * k) : lerp(.036, .058, smooth(0, .35, k))) * sz, th = (hair ? lerp(.026, .009, k * k) : .0115) * sz;
        for (let g = 0; g < RING; g++) { const A = g / RING * TAU, ca = Math.cos(A), sa = Math.sin(A), cx = hair ? ca : Math.sign(ca) * Math.sqrt(Math.abs(ca)), sx = hair ? sa : Math.sign(sa) * Math.sqrt(Math.abs(sa)); PA.setXYZ(o, p[j].x + x.x * w * cx + up.x * th * sx, p[j].y + x.y * w * cx + up.y * th * sx, p[j].z + x.z * w * cx + up.z * th * sx); f3.set(0, 0, 0).addScaledVector(x, hair ? ca : ca ** 5).addScaledVector(up, sa).normalize(); NA.setXYZ(o++, f3.x, f3.y, f3.z); }
      }
      PA.needsUpdate = NA.needsUpdate = true;
    }
  }
  /** Colour the clothes for the rest of the race, or clean them again. */
  stain(c) { if (this.stained === c) return; this.stained = c; for (const m of [this.mj, this.mats[1]]) m.color.set(c || '#fff'); }
  /** Brown lumps on the clothes. left: seconds until the last one is gone. Returns how many are still on. */
  muck(left) {
    if (!(left > 0) && !this.lumps) return 0;
    if (!this.lumps) { // each sits on the nearest spot of the clothes or the hat and moves with that part of the body
      const m = !this.lite ? new THREE.MeshStandardMaterial({ color: '#4a2811', roughness: .5, alphaHash: true, opacity: this.see }) : new THREE.MeshLambertMaterial({ color: '#4a2811' }); if (this.solid.size) this.solid.add(m); this.muckM = m;
      const J = this.worn, hat = this.head.children.at(-1), up = V(0, 0, 1); this.holders = new Map();
      this.lumps = [[0, -.2, 1.32, .06, .085, 1.7], [0, -.2, 1.1, -.1, .1, .5], [0, .2, 1.22, .02, .08, 2.6], [0, .02, 1.3, -.28, .07, 3.1], [0, -.06, 1.15, .42, .062, 1.1], [1, -.16, .84, .1, .088, .8], [1, .12, .55, -.12, .075, 2.1], [1, -.1, .35, .15, .06, 1.4], [2, -.12, .16, .02, .06, 2.3]].map(([k, x, y, z, r, off]) => {
        const src = k === 2 ? hat : J[k], g = src.geometry, P = g.attributes.position, at = a.set(x, y, z), o = new THREE.Mesh(LUMP ||= lump(), m); let best = 1e9, i = 0; for (let j = 0; j < P.count; j++) { const d = b.fromBufferAttribute(P, j).distanceToSquared(at); if (d < best) { best = d; i = j; } }
        o.position.fromBufferAttribute(P, i); o.quaternion.setFromUnitVectors(up, c.fromBufferAttribute(g.attributes.normal, i).normalize()); o.rotateZ(off * 5); let part = this.head;
        if (k < 2) { const w = g.attributes.skinWeight, s = g.attributes.skinIndex; let n = 0; for (let j = 1; j < 4; j++) if (w.getComponent(i, j) > w.getComponent(i, n)) n = j; const n1 = s.getComponent(i, n); part = this.holders.get(n1); if (!part) { part = new THREE.Group(); part.scale.setScalar(this.size); this.body.add(part); this.holders.set(n1, part); } o.position.sub(REST[n1]); }
        o.castShadow = J[0].castShadow; part.add(o); return { o, r, off };
      });
    }
    let n = 0; for (const { o, r, off } of this.lumps) { const k = clamp((left - off) * 4); o.visible = k > 0; if (k > 0) { n++; o.scale.setScalar(r * k); } } return n;
  }
  setGlow(color, k) { this.mj.emissive.set(color); this.mj.emissiveIntensity = k; }
  /** World position of board tips, for trails. */
  tip(end, out) { this.board.updateWorldMatrix(true, false); return out.set(0, .03, end * .78).applyMatrix4(this.board.matrixWorld); }
  dispose() { this.muckM?.dispose(); this.group.removeFromParent(); this.scarf.removeFromParent(); this.skeleton.dispose(); for (const t of this.tails) t.m.geometry.dispose(); }
}
const f3 = V();
