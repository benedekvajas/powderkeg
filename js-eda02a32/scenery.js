// Turns the mountain data into meshes, 100 m at a time.
import * as THREE from 'three';
import { phone } from './phone.js';
import * as M from './mountain.js';
import { groove } from './grooves.js';
import { clamp, lerp, smooth, noise, rng, TAU } from './util.js';
import { TRACKS, RUNS } from './tracks.js';
import { COURSES } from './courses.js';
import { ART } from './trackArt.js';
import { Batch, G, mat, col } from './shapes.js';
import { city } from './city.js';
import { Grid } from './solid.js';
import { CityView, lampsNear, power } from './cityView.js';

const v = new THREE.Vector3();
export const CHUNK = 100;
const ROW = 2;
const COLS = (() => {
  const h = []; for (let p = 1; p <= 10; p++) h.push(p); for (let p = 10.5; p <= 15; p += .5) h.push(p); for (let p = 16.3; p <= 31; p += 1.33) h.push(p);
  h.push(32.3, 33.6, 35, 36.4, 37.8, 39.4, 42, 47, 54, 64, 78, 98, 128, 175, 250, 360); return [...h.map(x => -x).reverse(), 0, ...h];
})();
const NC = COLS.length;
const PAL = {
  accent: { crown: '#ff5a1f', timber: '#ffb31a', neon: '#19f0c8' },
  neon: ['#19f0c8', '#ff3d6e', '#ffd23d', '#4da3ff', '#ff7a2e'],
};
// ---- Shared materials -----------------------------------------------------------------------------
function noiseTexture() {
  const n = 256, d = new Uint8Array(n * n * 4), per = (x, y, f) => { // tileable value noise
    const u = x / n, w = y / n, a = noise(u * f, w * f), b = noise((u - 1) * f, w * f), c = noise(u * f, (w - 1) * f), e = noise((u - 1) * f, (w - 1) * f);
    return lerp(lerp(a, b, u), lerp(c, e, u), w);
  };
  const r = rng(5);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = 128 + 110 * per(x, y, 9); d[i + 1] = 128 + 80 * per(x, y, 34) + 40 * per(x, y, 71); d[i + 2] = r() * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export const uniforms = { time: { value: 0 }, night: { value: 0 } };
const LIT = 'vGlow=glow*max(power.y,smoothstep(0.,18.,power.x+position.z));'; // the light of the lamps, while they have electricity
export function makeMaterials(lite) {
  const nt = noiseTexture(), snow = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: 0 });
  // Light mode: plain lit snow with one texture read for grain
  snow.onBeforeCompile = lite ? s => {
    s.uniforms.nt = { value: nt }; s.uniforms.power = power;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 glow;attribute vec3 aux;uniform vec4 power;varying vec3 vGlow;varying vec2 vN;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${LIT}vN=position.xz*.09;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow;varying vec2 vN;uniform sampler2D nt;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.82+.22*texture2D(nt,vN).g;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vGlow*diffuseColor.rgb;');
  } : s => {
    s.uniforms.nt = { value: nt }; s.uniforms.uNight = uniforms.night; s.uniforms.power = power; s.uniforms.gMap = groove.map; s.uniforms.gAt = groove.at;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 glow;attribute vec3 aux;uniform vec4 power;varying vec3 vGlow,vAux,vW;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${LIT}vAux=aux;vW=position;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow,vAux,vW;uniform sampler2D nt,gMap;uniform vec4 gAt;uniform float uNight;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 nA=texture2D(nt,vW.xz*.011),nB=texture2D(nt,vW.xz*.09);
        diffuseColor.rgb*=.90+.13*nA.r+.05*(nB.g-.5);
        float rib=.5+.5*sin(vAux.x*20.9);float dist=length(vViewPosition);
        float gro=vAux.z*(1.-smoothstep(12.,60.,dist));
        diffuseColor.rgb*=1.-gro*rib*.085;
        // Grooves pressed by boards: how deep, and how the ground tilts there
        vec3 press=vec3(0.);vec2 gd=abs(vW.xz-gAt.xy);float gk=gAt.w*(1.-smoothstep(gAt.z*.8,gAt.z,max(gd.x,gd.y)));
        if(gk>0.){vec2 q=vW.xz/64.;float t=max(1./2048.,length(fwidth(q))*.6);vec2 c=texture2D(gMap,q).rg,x1=texture2D(gMap,q+vec2(t,0.)).rg,x0=texture2D(gMap,q-vec2(t,0.)).rg,z1=texture2D(gMap,q+vec2(0.,t)).rg,z0=texture2D(gMap,q-vec2(0.,t)).rg;
          vec2 h=vec2((x1.g-x0.g)*.075-(x1.r-x0.r)*.13,(z1.g-z0.g)*.075-(z1.r-z0.r)*.13)/(2.*t*64.);press=vec3(-h.x,0.,-h.y)*gk;press*=min(1.,1.7/max(length(press),1e-4));vec2 m=(c*2.+x1+x0+z1+z0)/6.;diffuseColor.rgb*=mix(vec3(1.),vec3(.50,.64,.90),m.r*gk*.85);diffuseColor.rgb*=1.+.16*m.g*gk;}`)
      .replace('#include <normal_fragment_maps>', `
        vec2 e=vec2(.35,0.);float h0=texture2D(nt,vW.xz*.09).g+texture2D(nt,vW.xz*.031).r*1.6;
        float hx=texture2D(nt,(vW.xz+e.xy)*.09).g+texture2D(nt,(vW.xz+e.xy)*.031).r*1.6,hz=texture2D(nt,(vW.xz+e.yx)*.09).g+texture2D(nt,(vW.xz+e.yx)*.031).r*1.6;
        vec3 bump=vec3(h0-hx,0.,h0-hz)*(1.-vAux.y*.7);normal=normalize(normal+(viewMatrix*vec4(bump,0.)).xyz*.62*(1.-smoothstep(60.,260.,dist))+(viewMatrix*vec4(press,0.)).xyz);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.16,vAux.y);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=vGlow*diffuseColor.rgb;
        vec3 vd=normalize(vViewPosition);float sp=texture2D(nt,vW.xz*.9+vd.xy*.35).b*texture2D(nt,vW.zx*1.31-vd.yx*.27).b;
        totalEmissiveRadiance+=vec3(smoothstep(.9,.985,sp))*(1.-smoothstep(5.,34.,dist))*(1.4-uNight*.9)*vAux.z;
        float fr=pow(1.-clamp(dot(normalize(normal),vd),0.,1.),3.);totalEmissiveRadiance+=fog_tint()*fr*.10;`)
      .replace('void main() {', '#ifdef USE_FOG\nvec3 fog_tint(){return fogColor;}\n#else\nvec3 fog_tint(){return vec3(.5);}\n#endif\nvoid main() {');
    // fogColor is declared in fog_pars_fragment, which sits before main
  };
  const solid = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const tree = new THREE.MeshLambertMaterial({ vertexColors: true });
  tree.onBeforeCompile = s => { s.uniforms.time = uniforms.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3].x*.3+instanceMatrix[3].z*.17;transformed.xz+=vec2(sin(time*1.3+ph),cos(time*1.1+ph))*.012*position.y*position.y*.25;\n#endif'); };
  const crowd = new THREE.MeshLambertMaterial({ vertexColors: true });
  crowd.onBeforeCompile = s => { s.uniforms.time = uniforms.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=instanceMatrix[3].x*3.7+instanceMatrix[3].z*2.3;transformed.y+=abs(sin(time*(5.+fract(ph)*2.)+ph))*.28;if(position.y>1.05)transformed.x+=sin(time*7.+ph)*.12;').replace('#include <color_vertex>', '#include <color_vertex>\nif(position.y>1.04&&abs(position.x)<.19)vColor.rgb=vec3(.72,.42,.28);'); };
  return { snow, solid, glow, tree, crowd, signs: new THREE.MeshBasicMaterial({ map: signAtlas(), transparent: true, side: THREE.DoubleSide }) };
}
const SIGNS = ['ARCADE', 'NOODLES', 'VINYL', 'HOT WAX', 'LODGE 24H', 'BOWL-O-RAMA', 'GOULASH', 'MEGAWATT', 'KARAOKE', 'POWDERKEG', 'WAFFLES', 'SKI-FI'];
const ROUTE_COLOR = '#ff2f9e', UNDER_COLOR = '#b4ff2a', PAD_COLOR = '#ff6a00'; // side routes are pink, underground ones lime, boost pads orange, and nothing else is
const NAMED = [...M.MAIN.routes, ...TRACKS.flatMap(t => t.routes), ...RUNS.flatMap(t => t.routes), ...COURSES.flatMap(t => t.routes)]; // every route that needs a name board
const signUV = i => [(i % 2) / 2, 1 - Math.floor(i / 2) * 170 / 4096, 1 - (Math.floor(i / 2) + 1) * 170 / 4096];
function signAtlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 4096; const x = c.getContext('2d');
  [...SIGNS, ...NAMED.map(r => r.name.toUpperCase())].forEach((t, i) => {
    const X = (i % 2) * 512, Y = Math.floor(i / 2) * 170, cl = i < SIGNS.length ? PAL.neon[i % 5] : NAMED[i - SIGNS.length].under ? UNDER_COLOR : ROUTE_COLOR;
    x.fillStyle = 'rgba(6,14,26,.94)'; x.beginPath(); x.roundRect(X + 8, Y + 8, 496, 154, 26); x.fill();
    x.strokeStyle = cl; x.lineWidth = 7; x.shadowColor = cl; x.shadowBlur = 22; x.beginPath(); x.roundRect(X + 20, Y + 20, 472, 130, 18); x.stroke();
    x.font = '700 74px "Dela Gothic One", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; let w = x.measureText(t).width; x.save(); x.translate(X + 256, Y + 88); x.scale(Math.min(1, 420 / w), 1); x.fillText(t, 0, 0); x.fillText(t, 0, 0); x.restore(); x.shadowBlur = 0;
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---- Reusable shapes ----------------------------------------------------------------------------------
function pine(night) {
  const b = new Batch(), trunk = col('#4a3326'), dark = col(night ? '#2b6a60' : '#2f7350'), sn = col('#f3f8ff');
  b.add(G.cyl, mat(0, .6, 0, 0, .16, 1.4, .16), trunk);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.ConeGeometry(1.75 - i * .36, 1.9 - i * .15, 9, 3, true), P = g.attributes.position; const h = 1.9 - i * .15;
    for (let k = 0; k < P.count; k++) { const y = P.getY(k) / h + .5, a = Math.atan2(P.getZ(k), P.getX(k)); if (y < .1) { const j = 1 + .16 * Math.sin(a * 4.5 + i); P.setX(k, P.getX(k) * j); P.setZ(k, P.getZ(k) * j); P.setY(k, P.getY(k) - .12 * Math.sin(a * 4.5 + i)); } }
    g.computeVertexNormals(); const c = new THREE.Color();
    b.add(g, mat(0, 1.7 + i * 1.12, 0, i * .7), dark, (_, ly) => c.copy(dark).lerp(sn, smooth(-.3, .32, ly / h) * .92).multiplyScalar(ly / h < -.4 ? .72 : 1));
  }
  return b.mesh(null).geometry;
}
/** A parked car under a cap of snow, its nose down the street. */
function car() {
  const b = new Batch(), paint = col('#b8413a'), glass = col('#16283a'), dark = col('#10161f'), sn = col('#eef5ff');
  b.add(G.box, mat(0, .62, 0, 0, 1.9, .62, 4.4), paint); b.add(G.box, mat(0, 1.12, .2, 0, 1.62, .56, 2.3), glass); b.add(G.box, mat(0, 1.46, .2, 0, 1.72, .2, 2.5), sn); b.add(G.box, mat(0, .97, -1.55, 0, 1.8, .14, 1.2), sn); b.add(G.box, mat(0, .97, 1.8, 0, 1.8, .14, .75), sn); b.add(G.box, mat(0, .42, 0, 0, 1.98, .16, 4.55), dark);
  for (const x of [-.85, .85]) for (const z of [-1.4, 1.4]) b.add(G.cyl, mat(x, .34, z, 0, .34, .26, .34, 0, Math.PI / 2), dark);
  for (const x of [-.65, .65]) { b.add(G.box, mat(x, .68, 2.21, 0, .42, .16, .06), col('#ff4a3a').multiplyScalar(1.6)); b.add(G.box, mat(x, .68, -2.21, 0, .42, .18, .06), col('#fff0c4').multiplyScalar(1.4)); }
  return b.mesh(null).geometry;
}
/** A red and white road barrier with a snowy top. */
function barrier() {
  const b = new Batch(); for (let i = 0; i < 5; i++) b.add(G.box, mat(-1 + i * .5, .62, 0, 0, .5, .42, .16), col(i % 2 ? '#f4f0e6' : '#e0402c')); b.add(G.box, mat(0, .88, 0, 0, 2.5, .1, .22), col('#eef5ff'));
  for (const x of [-.85, .85]) { b.add(G.box, mat(x, .2, 0, 0, .1, .5, .1), col('#22323f')); b.add(G.box, mat(x, .04, 0, 0, .12, .1, .9), col('#22323f')); } return b.mesh(null).geometry;
}
/** An old, very tall fir: bare trunk below, branches high above the riders. */
function giant() {
  const b = new Batch(), trunk = col('#5a3b28'), dark = col('#2c6a48'), sn = col('#f3f8ff'), c = new THREE.Color();
  b.add(new THREE.CylinderGeometry(.55, 1.15, 25, 9), mat(0, 12, 0), trunk, (n, ly) => 1 + .25 * Math.sin(ly * 2.1 + n.x * 7)); b.add(new THREE.CylinderGeometry(1.1, 2, 1.8, 9), mat(0, .5, 0), trunk);
  for (let i = 0; i < 6; i++) { const h = 5.2 - i * .4, r = 5.4 - i * .8; b.add(new THREE.ConeGeometry(r, h, 10, 2, true), mat(0, 12 + i * 3, 0, i * .8), dark, (_, ly) => c.copy(dark).lerp(sn, smooth(-.35, .3, ly / h) * .9).multiplyScalar(ly / h < -.4 ? .7 : 1)); }
  return b.mesh(null).geometry;
}
function rock(stone = '#5d6675', cap = '#eef5ff') {
  const g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = .8 + .32 * noise(v.x * 1.7 + 4, v.z * 1.7 + v.y); P.setXYZ(i, v.x * k * 1.15, Math.max(-.3, v.y * k * 1.05 + .3), v.z * k); }
  g.computeVertexNormals(); const b = new Batch(), r = col(stone), s = col(cap), c = new THREE.Color(); b.add(g, mat(0, 0, 0), r, n => c.copy(r).lerp(s, smooth(.35, .75, n.y))); return b.mesh(null).geometry;
}
function spire() {
  const b = new Batch(), a = col('#4fb4e8'), s = col('#e9f7ff'), c = new THREE.Color(), r = rng(3);
  for (let i = 0; i < 6; i++) { const h = i ? 1.6 + r() * 2 : 5, w = i ? .35 + r() * .25 : .85, an = i * 1.25, d = i ? .75 : 0; b.add(new THREE.CylinderGeometry(w * .12, w, h, 5).toNonIndexed(), mat(Math.cos(an) * d, h / 2 - .4, Math.sin(an) * d, an, 1, 1, 1, Math.sin(an) * d * .4, -Math.cos(an) * d * .4), a, (_, ly) => c.copy(a).lerp(s, clamp(ly / h + .5) * .85)); }
  const g = b.mesh(null).geometry; g.computeVertexNormals(); return g;
}
function person() {
  const b = new Batch(), w = col('#fff'); b.add(new THREE.CapsuleGeometry(.24, .55, 3, 7), mat(0, .55, 0), w); b.add(G.orb, mat(0, 1.22, 0, 0, .17), col('#ffd9bf').multiplyScalar(1)); b.add(G.box, mat(.32, 1.2, 0, 0, .1, .6, .1, 0, -.3), w); b.add(G.box, mat(-.32, 1.2, 0, 0, .1, .6, .1, 0, .3), w); return b.mesh(null).geometry;
}

/** In the city the snow ends at the edge of the roof, or behind the fronts of the houses. */
function edge(s, right) {
  const c = M.sectionAt(clamp(s, 0, M.LENGTH - 1)), W = M.widthAt(s), wall = M.wallAt(s), far = c.park ? 150 : c.pier ? wall + 1.9 : c.port ? wall + 11 : wall > 0 ? wall + 4 : W + 30;
  return lerp(W + 1.2, far, smooth(.45, .62, M.sideAt(s, right)));
}

export class Scenery {
  constructor(scene, mats, detail = 1, lite = false) {
    this.row = lite ? 4 : ROW; this.cols = lite ? COLS.filter((p, i) => Math.abs(p) <= 15 && Math.abs(p) >= 10 || Math.abs(p) > 26 && Math.abs(p) < 40 || (i - (NC - 1) / 2) % 2 === 0 || Math.abs(p) > 300) : COLS;
    this.scene = scene; this.mats = mats; this.detail = detail; this.chunks = []; this.lights = [];
    const art = this.art = ART[M.course.art || M.course.id]; this.geo = { tree: pine(false), pineN: pine(true), giant: giant(), rock: rock(...(art?.rock || [])), spire: spire(), person: person(), car: car(), barrier: barrier(), ...art?.geo() }; if (art) this.geo.pineN = this.geo.tree;
    this.n = Math.ceil((M.LENGTH + 260) / CHUNK); this.grid = M.course.solid ? new Grid() : null; this.city = M.course.city ? new CityView(scene, mats, phone.on ? Math.min(detail, .7) : detail, lite, phone.on) : null; this.planLights();
  }
  planLights() {
    const L = (s, p, up, color, r = 16, i = 1) => { const w = M.toWorld(s, p, {}); this.lights.push({ s, x: w.x, y: M.terrain(s, p) + up, z: w.z, c: col(color).multiplyScalar(i), r }); };
    const neon = PAL.neon;
    for (const k of M.kickers) if (k.s > M.S2 - 200) { L(k.s + k.len, k.p - k.w / 2 - 1, 1, neon[0], 13, .9); L(k.s + k.len, k.p + k.w / 2 + 1, 1, neon[0], 13, .9); }
    for (const r of M.rails) if (r.neon) for (let d = 6; d < r.len; d += 13) L(r.s + d, lerp(r.p0, r.p1, d / r.len), 1, neon[(r.s | 0) % 5], 9, .8);
    for (const q of M.pads) L(q.s + 4, q.p, 1, PAD_COLOR, 9, .55);
    for (const r of M.ROUTES) if (r.under) for (const q of [r.c0 - 4, r.c1 + 4]) L(q, M.routeP(r, q), 3, UNDER_COLOR, 13, .55);
    if (this.city) { this.lights.sort((a, b) => a.s - b.s); return; } let i = 0; // the city brings its own lamps
    for (let s = Math.max(0, M.S2 + 50); s < M.LENGTH + 100; s += 22, i++) { const sec = M.sectionAt(s), W = M.widthAt(s); if (sec.tunnel || sec.yard && i % 2) continue; const sd = i % 2 ? 1 : -1; if (sec.pipe) { L(s, sd * 17, 4, i % 4 < 2 ? '#8fd0ff' : '#ff9a5a', 26, 1.1); } else { L(s, sd * (W + 1), 4, sec.town ? neon[i % 5] : '#ffb869', 24, sec.town ? 1.0 : 1.15); } }
    for (const sec of M.SECTIONS) { if (sec.tunnel) for (let s = sec.from + 5; s < sec.to; s += 9) L(s, 0, 4, sec.glow ? sec.glow : sec.hall ? '#ffc98a' : sec.cave ? '#58c4ff' : sec.name === 'The Metro' ? (s / 27 | 0) % 2 ? '#fff0c8' : '#ffd23d' : neon[Math.floor(s / 27) % 5], 15, sec.cave ? .5 : .75); if (sec.stadium) for (let s = sec.from + 20; s < sec.to; s += 34) for (const p of [-14, 14]) L(s, p, 9, '#cfe6ff', 38, .8); }
    const dusk = M.course === M.MAIN ? M.X(4000) : M.S1 < 0 ? 0 : 1e9; for (let s = dusk; s < Math.min(M.S2, M.LENGTH); s += 85) { if (M.pits.some(q => s > q.s - 10 && s < q.s + q.len + 10)) continue; const p = (s / 85 | 0) % 2 ? -(M.widthAt(s) + 1) : M.widthAt(s) + 1; L(s, p, 3, '#ff9a3d', 20, M.course === M.MAIN ? lerp(.25, 1, smooth(dusk, M.S2 - 100, s)) : 1); this.lights.at(-1).lamp = p; }
    this.lights.sort((a, b) => a.s - b.s);
  }
  /** Take this course down again. */
  dispose() { this.city?.dispose(); for (const c of this.chunks) if (c) { c.removeFromParent(); c.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) o.geometry.dispose(); }); } for (const g of Object.values(this.geo)) g.dispose(); this.chunks = []; }
  /** Hide or show the whole course. */
  hide() { this.city?.hide(); for (const c of this.chunks) if (c) c.visible = false; }
  /** Build chunk i; call over several frames behind the loading bar. */
  build(i) {
    if (this.chunks[i]) return this.chunks[i]; if (this.city && !city.ready) return null; /* its shapes are still being made */ if (this.city && city.failed) { this.city.dispose(); this.city = null; }
    const g = new THREE.Group(), s0 = i * CHUNK, s1 = s0 + CHUNK; this.chunks[i] = g; g.userData.i = i;
    const T = this.terrainMesh(s0, s1); g.add(T);
    const solid = new Batch(), glow = new Batch(), signs = { p: [], uv: [], i: [] }, inst = { tree: [], giant: [], rock: [], spire: [], big: [], car: [], barrier: [], person: [], pcol: [] }, rnd = rng(1000 + i);
    this.features(s0, s1, solid, glow, rnd); if (this.city) this.city.attach(g, i, this.geo); if (!this.city) { const a = solid.parts.length, b = glow.parts.length; this.dress(s0, s1, solid, glow, signs, inst, rnd); if (this.grid) { this.grid.take(solid, a); this.grid.take(glow, b); } } this.routes(s0, s1, solid, glow, signs); this.pads(s0, s1, solid, glow); if (M.course.tubes) this.tubes(s0, s1, solid, glow); this.art?.far(s0, s1, solid, rnd, glow);
    for (const [b, m, sh] of [[solid, this.mats.solid, true], [glow, this.mats.glow, false]]) { const x = b.mesh(m); if (x) { x.castShadow = sh; x.receiveShadow = sh; g.add(x); } }
    if (signs.i.length) { const x = new THREE.BufferGeometry(); x.setAttribute('position', new THREE.Float32BufferAttribute(signs.p, 3)); x.setAttribute('uv', new THREE.Float32BufferAttribute(signs.uv, 2)); x.setIndex(signs.i); g.add(new THREE.Mesh(x, this.mats.signs)); }
    const put = (list, geo, m, shadow = true) => { if (!list.length) return null; const x = new THREE.InstancedMesh(geo, m, list.length); list.forEach((k, j) => x.setMatrixAt(j, k)); x.castShadow = shadow; x.computeBoundingSphere(); g.add(x); return x; };
    put(inst.tree, s0 > M.S2 - 100 ? this.geo.pineN : this.geo.tree, this.mats.tree); put(inst.giant, this.geo.giant, this.mats.solid); put(inst.rock, this.geo.rock, this.mats.solid); if (this.geo.big) put(inst.big, this.geo.big, this.mats.solid); put(inst.spire, this.geo.spire, this.mats.solid); put(inst.car, this.geo.car, this.mats.solid); put(inst.barrier, this.geo.barrier, this.mats.solid);
    const pp = put(inst.person, this.geo.person, this.mats.crowd, false); if (pp) inst.pcol.forEach((c, j) => pp.setColorAt(j, c));
    g.visible = false; g.traverse(o => { o.matrixAutoUpdate = false; }); this.scene.add(g); return g;
  }
  show(s, back, ahead, cam) { this.city?.show(cam, ahead); const a = Math.floor((s - back) / CHUNK), b = Math.floor((s + ahead) / CHUNK); this.chunks.forEach((c, i) => { if (c) c.visible = i >= a && i <= b; }); }

  terrainMesh(s0, s1) {
    const ROW = this.row, COLS = this.cols, NC = COLS.length;
    const rows = CHUNK / ROW + 1, R = rows + 2, X = new Float32Array(R * NC * 3), w = {}, Q = new Float32Array(R * NC);
    for (let r = 0; r < R; r++) { const s = s0 + (r - 1) * ROW, lo = this.city ? -edge(s, false) : -1e9, hi = this.city ? edge(s, true) : 1e9; for (let c = 0; c < NC; c++) { const p = Q[r * NC + c] = clamp(COLS[c], lo, hi); M.toWorld(s, p, w); const k = (r * NC + c) * 3; X[k] = w.x; X[k + 1] = s < 0 ? M.terrain(0, p, true) - s * .2 : M.terrain(s, p, true); X[k + 2] = w.z; } }
    const n = rows * NC, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), cl = new Float32Array(n * 3), gl = new Float32Array(n * 3), aux = new Float32Array(n * 3), idx = new Uint32Array((rows - 1) * (NC - 1) * 6);
    const near = [...this.lights.filter(l => l.s > s0 - 45 && l.s < s1 + 45), ...(this.city ? lampsNear(s0 / CHUNK) : [])], pal = M.course.pal, white = col(pal?.snow || '#f6faff'), ice = col(pal ? pal.ice : M.SECTIONS.some(q => q.lake && q.to > s0 + 40 && q.from < s1 - 40) ? '#5aa9d6' : '#8fd3f2'), rk = pal ? col(pal.rock) : s0 < M.S1 ? col('#667083') : s0 < M.S2 ? col('#6b5a58') : col('#46536b'), deep = col(pal?.deep || '#1f7fc0'), yard = M.SECTIONS.find(q => q.yard && q.to > s0 && q.from < s1), box = col('#b8413a'), deck = col(s0 < M.S1 ? '#8fc4e2' : s0 < M.S2 ? '#b88958' : '#5d7f9f'), C = new THREE.Color();
    for (let r = 0; r < rows; r++) {
      const s = s0 + r * ROW, W = M.widthAt(s), pipe = M.pipeAt(s), ic = M.iceAt(s), pit = M.pitAt(s);
      for (let c = 0; c < NC; c++) {
        const k = ((r + 1) * NC + c) * 3, o = (r * NC + c) * 3, l = c ? k - 3 : k, rr = c < NC - 1 ? k + 3 : k, u = k - NC * 3, d = k + NC * 3, p = Q[(r + 1) * NC + c], a = Math.abs(p);
        let ax = X[rr] - X[l], ay = X[rr + 1] - X[l + 1], az = X[rr + 2] - X[l + 2]; if (this.city && ax * ax + az * az < 1e-4) { const h = M.headAt(s); ax = Math.cos(h); ay = 0; az = Math.sin(h); } const bx = X[u] - X[d], by = X[u + 1] - X[d + 1], bz = X[u + 2] - X[d + 2];
        let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
        pos[o] = X[k]; pos[o + 1] = X[k + 1]; pos[o + 2] = X[k + 2]; nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
        C.copy(white).lerp(ice, clamp(ic * smooth(W + 3, W - 5, a) + pipe * .3 * smooth(8, 13, a) * (1 - smooth(15, 16, a))));
        if (a < W && ny < .8 && pipe < .05) C.lerp(ice, smooth(.8, .6, ny) * .55);
        if (a > W + 3 && pipe < .4) C.lerp(rk, smooth(.66, .5, ny) * .92);
        if (pit) { const lip = lerp(M.baseY(pit.s), M.baseY(pit.s + pit.len), clamp((s - pit.s) / pit.len)); C.lerp(deep, smooth(1.5, 16, lip - X[k + 1]) * (s < M.S2 ? 1 : .4)); if (!pal && s < M.S1 && lip - X[k + 1] > 2) { gl[o + 1] += .25; gl[o + 2] += .5; } }
        for (const f of M.shelves) if (s > f.s + 30 && s < f.s + f.len + 2 && p > f.p0 - 1.4 && p < f.p1 + 1.4) { const top = p > f.p0 + .6 && p < f.p1 - .6; if (!top || s > f.s + f.len) C.lerp(yard && s > yard.from && s < yard.to ? box : deck, .85); }
        cl[o] = C.r; cl[o + 1] = C.g; cl[o + 2] = C.b;
        aux[o] = p; aux[o + 1] = clamp(ic * smooth(W + 2, W - 4, a) * .9); aux[o + 2] = (1 - smooth(W - 1, W + 4, a)) * (1 - pipe * .5) * (1 - ic * .8);
        if (a < 60) for (const q of near) { const dx = q.x - X[k], dy = q.y - X[k + 1], dz = q.z - X[k + 2], d2 = (dx * dx + dy * dy + dz * dz) / (q.r * q.r); if (d2 < 1) { const f = (1 - d2) * (1 - d2) * .42; gl[o] += q.c.r * f; gl[o + 1] += q.c.g * f; gl[o + 2] += q.c.b * f; } }
      }
    }
    // Leave a hole where an underground pass goes in or comes out
    const mouth = (s, c) => M.ROUTES.some(q => q.under && (s === q.c0 || s + ROW === q.c1) && [c, c + 1].some(k => Math.abs(COLS[k] - M.routeP(q, s)) < q.w + 3));
    let t = 0; for (let r = 0; r < rows - 1; r++) for (let c = 0; c < NC - 1; c++) { const a = r * NC + c; if (this.city && (Q[a + NC] === Q[a + NC + 1] && Q[a + 2 * NC] === Q[a + 2 * NC + 1] || M.pits.some(q => { const m = s0 + (r + .5) * ROW; return m > q.s && m < q.s + q.len; }))) continue; /* no roof there: you look down into the street */ if (M.course.tubes && mouth(s0 + r * ROW, c)) continue; idx[t++] = a; idx[t++] = a + 1; idx[t++] = a + NC; idx[t++] = a + 1; idx[t++] = a + NC + 1; idx[t++] = a + NC; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); g.setAttribute('glow', new THREE.BufferAttribute(gl, 3)); g.setAttribute('aux', new THREE.BufferAttribute(aux, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(g, this.mats.snow); m.receiveShadow = true; m.castShadow = false; return m;
  }

  features(s0, s1, B, L, rnd) {
    const P = (s, p, up = 0) => { const w = M.toWorld(s, p, {}); return new THREE.Vector3(w.x, M.terrain(s, p) + up, w.z); };
    for (const k of M.kickers) {
      if (k.s < s0 || k.s >= s1) continue;
      const z = M.zoneAt(k.s).id, acc = col(PAL.accent[z]), body = z === 'crown' ? col('#9fd6f2') : z === 'timber' ? col('#8a5a35') : col('#20344e'), top = z === 'crown' ? col('#eaf6ff') : z === 'timber' ? col('#d9b483') : col('#dbe9f7'), n = 16, hw = k.w / 2, seg = 12;
      const V = (i, j) => { const u = j / seg * 2 - 1, s = k.s + k.len * i / n - Math.abs(u) * k.len * .16 * Math.sin(Math.PI * i / n) ** .5; return P(s, k.p + u * hw, M.rampRise(k, s) + .04); }; // rows bend into chevrons
      for (let i = 0; i < n; i++) {
        const a = k.s + k.len * i / n, b = k.s + k.len * (i + 1) / n, ra = M.rampRise(k, a) + .04, rb = M.rampRise(k, b) + .04;
        for (let j = 0; j < seg; j++) { const mid = j / seg > .16 && (j + 1) / seg < .84; B.quad(V(i, j), V(i, j + 1), V(i + 1, j + 1), V(i + 1, j), i === n - 1 || (mid && i % 4 === 2) ? acc : !mid && k.w < 30 ? body : top); }
        for (const e of [-1, 1]) { const p = k.p + e * hw, q = [P(a, p, ra), P(b, p, rb), P(b, p, -1.2), P(a, p, -1.2)]; if (e > 0) q.reverse(); B.quad(...q, body); }
        if (z === 'neon' && i > 2) for (const e of [-1, 1]) { const p = k.p + e * (hw + .05); L.quad(P(a, p - .07, ra + .05), P(a, p + .07, ra + .05), P(b, p + .07, rb + .05), P(b, p - .07, rb + .05), acc.clone().multiplyScalar(3)); }
      }
      const e = k.s + k.len, r = M.rampRise(k, e); for (let j = 0; j < seg; j++) { const a = k.p + (j / seg * 2 - 1) * hw, b = k.p + ((j + 1) / seg * 2 - 1) * hw; B.quad(P(e, a, r), P(e, b, r), P(e, b, -1.5), P(e, a, -1.5), body); } // in steps, because the snow under a ramp can be curved
      for (const sd of [-1, 1]) { // flags at the lip
        const f = P(e - 1, k.p + sd * (hw + .7)); B.add(G.cyl, mat(f.x, f.y + r / 2 + 1.6, f.z, 0, .06, r + 3.4, .06), col('#20303f'));
        const yaw = -M.headAt(e); B.add(G.box, mat(f.x - Math.cos(yaw) * .55 * -sd, f.y + r + 2.5, f.z, yaw, 1.05, 1.5, .05), acc); if (z === 'neon') L.add(G.orb, mat(f.x, f.y + r + 3.5, f.z, 0, .2), acc.clone().multiplyScalar(4));
      }
    }
    for (const r of M.rails) {
      if (r.end < s0 || r.s >= s1) continue; const n = r.pts.length - 1, here = i => { const s = r.s + r.len * i / n; return s >= s0 && s < s1; }; // every piece belongs to the stretch it lies in: a long rail must not vanish under the rider because its start is far behind
      const rad = r.log ? .27 : r.neon ? .1 : .11, c = r.log ? col('#8b5e3a') : r.neon ? col(PAL.neon[(r.s | 0) % 5]).multiplyScalar(1.7) : col(r.s < M.S1 ? '#ff6a2c' : '#d8dee6'), tgt = r.neon ? L : B, a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
      r.pts.forEach((q0, i) => {
        if (!i || !here(i - 1)) return; a.copy(r.pts[i - 1]); b.copy(q0); d.subVectors(b, a); const len = d.length();
        const mm = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5).setY((a.y + b.y) / 2 - rad), new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize()), new THREE.Vector3(rad, len * 1.02, rad));
        tgt.add(r.log ? G.cyl : G.cyl6, mm, c, r.log ? n => n.y > .55 ? 1.9 : 1 : null);
        if (r.neon) B.add(G.box, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5).setY((a.y + b.y) / 2 - .34), new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize()), new THREE.Vector3(.2, len * 1.02, .2)), col('#1c2c40'));
        if (i % 4 === 1 || i === r.pts.length - 1) { const g = M.ground(b.x, b.z, {}); const h = Math.min(b.y - g.h + .6, 40); if (h < 14) B.add(G.cyl, mat(b.x, b.y - h / 2 - rad, b.z, 0, r.log ? .16 : .07, h, r.log ? .16 : .07), col(r.log ? '#5c3f28' : '#33475c')); }
      });
      const e = r.pts[0]; if (!r.neon && here(0)) B.add(G.orb, mat(e.x, e.y - rad, e.z, 0, rad * 1.35), c);
    }
  }

  /** Side routes: a gate at the start, glowing edge poles and speed strips on the snow. */
  routes(s0, s1, B, L, S) {
    for (const r of M.ROUTES) {
      if (r.s1 < s0 || r.s0 >= s1) continue; const c = col(r.under ? UNDER_COLOR : ROUTE_COLOR), hot = r.s0 > M.S2 - 100 ? 3 : 2.1, G3 = c.clone().multiplyScalar(hot), dark = col('#14222f');
      const edge = (s, e) => P3(s, M.routeP(r, s) + e * (r.w + .5), 0);
      for (let s = Math.max(s0, r.s0 + 30), n = 0; s < Math.min(s1, r.s1 - 2); s = (Math.floor(s / 9) + 1) * 9, n++) for (const e of [-1, 1]) { const a = edge(s, e); B.add(G.cyl, mat(a.x, a.y + .55, a.z, 0, .05, 1.5, .05), dark); L.add(G.orb, mat(a.x, a.y + 1.4, a.z, 0, .15), G3); }
      for (const q of r.strips) if (q >= s0 && q < s1) for (const e of [-1, 1]) { const a = P3(q, M.routeP(r, q) + e * 2.3, 0); B.add(G.box, mat(a.x, a.y + .7, a.z, -M.headAt(q), .3, 1.6, 1.3), dark); L.add(G.box, mat(a.x, a.y + .75, a.z, -M.headAt(q), .4, 1.25, 1), G3); }
      for (const q of r.strips) if (q >= s0 && q < s1) for (let k = 0; k < 3; k++) for (const e of [-1, 1]) { const y = s => .2, m = q + 1 + k * 2.6, at = (s, p) => P3(s, M.routeP(r, s) + p, y(s)); const a = at(m + 2.6, 0), b = at(m + 1, 0), o = at(m + .9, e * 1.9), u = at(m - .7, e * 1.9); L.quad(a, o, u, b, G3); L.quad(b, u, o, a, G3); }
      const g = r.s0 + 26; if (g >= s0 && g < s1) { // the gate: two posts, a beam with its name, arrows on the way in
        const a = P3(g, M.routeP(r, g) - r.w - 1, 0), b = P3(g, M.routeP(r, g) + r.w + 1, 0), y = Math.max(a.y, b.y) + 5.4, yaw = Math.atan2(-(b.z - a.z), b.x - a.x), len = Math.hypot(b.x - a.x, b.z - a.z);
        for (const k of [a, b]) { B.add(G.box, mat(k.x, (k.y + y) / 2 - .5, k.z, yaw, .5, y - k.y + 1, .5), dark); L.add(G.box, mat(k.x, (k.y + y) / 2, k.z, yaw, .16, y - k.y, .56), G3); }
        B.add(G.box, mat((a.x + b.x) / 2, y, (a.z + b.z) / 2, yaw, len + .6, 1.9, .4), dark); for (const e of [-1, 1]) L.add(G.box, mat((a.x + b.x) / 2, y + e * .98, (a.z + b.z) / 2, yaw, len + .6, .12, .46), G3);
        const i = SIGNS.length + (NAMED.includes(r) ? NAMED.indexOf(r) : NAMED.findIndex(q => q.name === r.name)), [u, vt, vb] = signUV(i), z = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(.24), n = S.p.length / 3, hw = Math.min(len / 2 - .1, 3.2), cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, dx = Math.cos(yaw), dz = -Math.sin(yaw);
        for (const [x, yy, U, V] of [[-hw, -.92, u, vb], [hw, -.92, u + .5, vb], [hw, .92, u + .5, vt], [-hw, .92, u, vt]]) { S.p.push(cx + dx * x + z.x, y + yy, cz + dz * x + z.z); S.uv.push(U, V); } S.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
      for (const q of [r.s0 - 46, r.s0 - 28, r.s0 - 10]) if (q >= s0 && q < s1) { // arrow boards on the edge of the piste point at the gate
        const W = M.widthAt(q), k = P3(q, r.side * (W + 1.2), 0), yaw = -M.headAt(q); B.add(G.cyl, mat(k.x, k.y + 1.3, k.z, 0, .07, 3, .07), dark); B.add(G.box, mat(k.x, k.y + 2.9, k.z, yaw, 2.5, 1.5, .12), dark);
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), back = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(.09), pt = (x, yy) => new THREE.Vector3(k.x + right.x * x * r.side + back.x, k.y + 2.9 + yy, k.z + right.z * x * r.side + back.z);
        for (const x of [-.75, .05]) for (const e of [-1, 1]) { const f = [pt(x, e * .55), pt(x + .3, e * .55), pt(x + .8, 0), pt(x + .5, 0)]; if (e * r.side < 0) f.reverse(); L.quad(...f.reverse(), G3); }
      }
    }
  }
  /** Boost pads: three orange arrows between two lit edges. */
  pads(s0, s1, B, L) {
    const c = col(PAD_COLOR), hot = c.clone().multiplyScalar(M.S2 < 1e5 && M.S2 < s0 ? 2.2 : 1.35), dark = col('#1b2530');
    for (const q of M.pads) {
      if (q.s < s0 || q.s >= s1) continue; const h = q.w / 2, at = (s, p, up = .15) => P3(q.s + s, q.p + p, up);
      for (let a = 0; a < 8; a += 2) B.quad(at(a, -h, .1), at(a, h, .1), at(a + 2, h, .1), at(a + 2, -h, .1), dark);
      for (let k = 0; k < 3; k++) for (const e of [-1, 1]) { const o = .5 + k * 2.5, a = at(o + 2.1, 0), b = at(o + .8, 0), x = at(o + 1.3, e * h * .84), y = at(o, e * h * .84); L.quad(a, x, y, b, hot); L.quad(b, y, x, a, hot); }
      // The slope hides a flat pad until late, so fins along both edges show it from far away
      for (const e of [-1, 1]) for (const o of [0, 2.6, 5.2]) { const x = e * (h + .12), up = 1.5 + o * .12, A = at(o, x, .1), C = at(o + 2.3, x, .1), T = at(o + 2.6, x + e * .75, up), D = at(o + .5, x + e * .75, up); L.quad(A, C, T, D, hot); L.quad(D, T, C, A, hot); }
      for (const e of [-1, 1]) for (let a = 0; a < 8; a += 2) { const w = at(a + 1, e * (h + .12), .12); B.add(G.box, mat(w.x, w.y, w.z, -M.headAt(q.s), .3, .34, 2.1, Math.atan((M.baseY(q.s + 8) - M.baseY(q.s)) / 8)), dark); L.add(G.box, mat(w.x, w.y + .2, w.z, -M.headAt(q.s), .14, .1, 2.1, Math.atan((M.baseY(q.s + 8) - M.baseY(q.s)) / 8)), hot); }
    }
  }
  /** Underground passes: a lit tube with posts and lamps, and a rocky mouth at both ends. */
  tubes(s0, s1, B, L) {
    const T = M.course.tube, wall = T.wall.map(col), post = col(T.post), lamp = col(T.glow), lime = col(UNDER_COLOR), n = 12, C = new THREE.Color();
    for (const r of M.ROUTES) {
      if (!r.under || r.c1 < s0 || r.c0 >= s1) continue; const hw = r.w + 2.3, H = M.TUBE + .5;
      const fy = (s, d) => M.terrain(s, M.routeP(r, s) + clamp(d, -r.w, r.w)), at = (s, d, y) => { const w = M.toWorld(s, M.routeP(r, s) + d, {}); return new THREE.Vector3(w.x, y, w.z); };
      const ring = (s, k, grow = 0, up = grow) => { const a = Math.PI * k / n, c = Math.cos(a), x = Math.sign(c) * Math.abs(c) ** .55 * (hw + grow); return at(s, x, fy(s, x) - .3 + Math.sin(a) ** .7 * (H + up)); };
      for (let s = Math.max(s0, r.c0); s < Math.min(s1, r.c1); s += 4) {
        const e = Math.min(s + 4, r.c1), near = .5 + .5 * Math.max(0, 1 - Math.min(s - r.c0, r.c1 - e) / 26);
        for (let k = 0; k < n; k++) { const j = k + (s / 4 | 0) * 5, g = (.36 + .3 * noise(s * .21 + k, k * .8)) * (1 + .5 * near) + (s % 12 === 0 ? .1 : 0); C.copy(wall[(j * 7 + (k >> 1)) % wall.length]).multiplyScalar(g).lerp(lamp, .05); L.quad(ring(s, k), ring(s, k + 1), ring(e, k + 1), ring(e, k), C); }
        for (let d = -3; d < 3; d++) { const a = d / 3 * hw, b = (d + 1) / 3 * hw, y = (q, x) => at(q, x, fy(q, x) + .02); B.quad(y(s, a), y(s, b), y(e, b), y(e, a), C.copy(col(T.floor)).multiplyScalar(d === -1 || d === 0 ? .62 : .5)); }
      }
      for (let s = r.c0 + 6; s < r.c1 - 2; s += 12) if (s >= s0 && s < s1) { // a frame with a lamp on each side
        const o = [ring(s, 1, -.35), ring(s, 4, -.35), ring(s, 8, -.35), ring(s, 11, -.35)]; for (let k = 0; k < 3; k++) { const d = o[k + 1].clone().sub(o[k]); L.add(G.box, new THREE.Matrix4().compose(o[k].clone().add(o[k + 1]).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(.5, d.length() + .4, .5)), C.copy(post).multiplyScalar(k === 1 ? .75 : .6)); }
        for (const k of [3, 9]) { const q = ring(s, k, -.9); L.add(G.orb, mat(q.x, q.y, q.z, 0, .32, .42, .32), lamp.clone().multiplyScalar(3.2)); }
      }
      for (const [s, f] of [[r.c0, -1], [r.c1, 1]]) if (s >= s0 && s < s1) { // the mouth
        for (let k = 0; k < n; k++) { const g = i => 4.4 + 1.7 * noise(i * 1.7 + s, 3), a = ring(s, k), b = ring(s, k + 1), c = ring(s - f * 1.5, k + 1, g(k + 1), 2.6 + .8 * noise(k * 2.1 + 2, s)), d = ring(s - f * 1.5, k, g(k), 2.6 + .8 * noise(k * 2.1 - .1, s)), a2 = ring(s + f * 1.6, k, .1), b2 = ring(s + f * 1.6, k + 1, .1), w = wall[k % wall.length]; for (const Q of [[a2, b2, c, d], [a, b, b2, a2]]) { B.quad(...Q, w); B.quad(...Q.reverse(), w); } const l = ring(s + f * 1.7, k, .06), m = ring(s + f * 1.7, k + 1, .06), l2 = ring(s + f * 1.7, k, .34), m2 = ring(s + f * 1.7, k + 1, .34); L.quad(l, m, m2, l2, lime.clone().multiplyScalar(1.8)); L.quad(l2, m2, m, l, lime.clone().multiplyScalar(1.8)); }
      }
    }
  }
  dress(s0, s1, B, L, S, I, rnd) {
    const w = {}, at = (s, p) => { M.toWorld(s, p, w); w.y = M.terrain(s, p, true); return w; }, D = this.detail, free = (s, p, m = 3, ds = 0) => !M.routeNear(s, p, m, ds);
    const inPit = s => M.pits.some(q => s > q.s - 4 && s < q.s + q.len + 4);
    for (const o of M.obstacles) if (o.s >= s0 && o.s < s1) (I[o.kind] || I.tree).push(o.kind === 'big' ? mat(o.x, o.y - .1, o.z, -M.headAt(o.s) + (rnd() - .5) * 1.2, o.r) : o.kind === 'car' || o.kind === 'barrier' ? mat(o.x, o.y - .05, o.z, -M.headAt(o.s) + (o.kind === 'car' ? (rnd() - .5) * .25 : 0)) : mat(o.x, o.y - .25, o.z, rnd() * TAU, o.scale * (o.kind === 'rock' ? 1.25 : 1)));
    const lights = this.lights.filter(l => l.s >= s0 && l.s < s1);
    for (let s = s0; s < s1; s += 2.5 / D) {
      const sec = M.sectionAt(s), z = M.zoneAt(s).id, W = M.widthAt(s);
      for (const sd of [-1, 1]) {
        if (M.sideAt(s, sd > 0) < .3 || sec.tunnel || sec.chute && rnd() < .5) continue;
        const x = rnd(), far = W + 13 + x * x * 170, p = sd * far, pr = rnd(); if (far < 48 && !free(s, p, 3.4)) continue;
        if (z === 'crown') { if (pr < .13) { at(s, p); I[rnd() < .35 ? 'spire' : 'rock'].push(mat(w.x, w.y - .4, w.z, rnd() * 6, 1 + rnd() * 2.6)); } if (M.course !== M.MAIN ? pr > .86 : s > M.X(2300) && pr > .8) { at(s, p); I.tree.push(mat(w.x, w.y - .3, w.z, rnd() * 6, .7 + rnd() * .6)); } }
        else if (z === 'timber' || !(sec.town || sec.stadium || sec.pipe || sec.yard || sec.fair || sec.hill)) { if (pr < (z === 'timber' ? .85 : .45)) { at(s, p); I.tree.push(mat(w.x, w.y - .4, w.z, rnd() * 6, .85 + rnd() * .95, .85 + rnd() * 1.2)); } }
        else if (far > W + 55 && pr < .5) { at(s, p); I.tree.push(mat(w.x, w.y - .4, w.z, rnd() * 6, 1 + rnd())); }
      }
    }
    // Course edge markers
    for (let s = Math.ceil(s0 / 25) * 25; s < s1; s += 25) { const sec = M.sectionAt(s), W = M.widthAt(s); if (sec.pipe || sec.tunnel || inPit(s) || s < 60) continue; for (const sd of [-1, 1]) { if (!free(s, sd * (W + .5), .5)) continue; at(s, sd * (W + .5)); const c = col(M.course.color || (s < M.S1 ? '#ff5a1f' : s < M.S2 ? '#ffb31a' : '#19f0c8')); B.add(G.cyl, mat(w.x, w.y + .9, w.z, 0, .045, 2, .045), col('#22323f')); (s > M.S2 - 300 ? L : B).add(G.box, mat(w.x, w.y + 1.65, w.z, -M.headAt(s), .5, .42, .05), c.clone().multiplyScalar(s > M.S2 - 300 ? 2.2 : 1)); } }
    // Corners: lit arrow boards along the outside say where the track goes, long before the rider can see it
    for (const sec of M.SECTIONS) {
      if (!sec.bend || sec.to <= s0 || sec.from >= s1) continue; const n = Math.max(2, Math.round((sec.to - sec.from) / 19)), way = Math.sign(M.headAt(sec.to) - M.headAt(sec.from)) || 1, c = col(M.course.color || (sec.from < M.S1 ? '#ff5a1f' : sec.from < M.S2 ? '#ffb31a' : '#19f0c8')), hot = c.clone().multiplyScalar(sec.from > M.S2 - 100 ? 3 : 1.7), dark = col('#14222f');
      for (let i = 0; i < n; i++) {
        const s = lerp(sec.from + 6, sec.to - 4, i / (n - 1)); if (s < s0 || s >= s1 || inPit(s)) continue; const p = -way * (M.widthAt(s) + (M.course.solid && M.sideAt(s, way < 0) > .3 ? 6 : 1.3)); if (!free(s, p, 1.5, 4)) continue; at(s, p); const y = Math.max(w.y, M.baseY(s) - .5), yaw = -M.headAt(s) - way * .35, q = { x: w.x, z: w.z };
        B.add(G.cyl, mat(q.x, y + .8, q.z, 0, .08, 2.4, .08), dark); B.add(G.box, mat(q.x, y + 2.35, q.z, yaw, 2.3, 1.7, .12), dark);
        const cx = Math.cos(yaw), sx = Math.sin(yaw), pt = (x, yy) => new THREE.Vector3(q.x + cx * x * way + sx * .09, y + 2.35 + yy, q.z - sx * x * way + cx * .09);
        for (const x of [-.8, .02]) for (const e of [-1, 1]) { const f = [pt(x, e * .66), pt(x + .34, e * .66), pt(x + .82, 0), pt(x + .48, 0)]; if (e * way > 0) f.reverse(); L.quad(...f, hot); }
      }
    }
    // Lamps
    for (const l of lights) {
      if (l.lamp !== undefined || (l.s >= M.S2 && l.r > 20 && l.r < 30)) { const o = M.ground(l.x, l.z, {}), g = o.h; if (!free(o.s, o.p, 1.2, 2)) continue; const c = l.c.clone(); B.add(G.cyl, mat(l.x, (g + l.y) / 2, l.z, 0, .08, l.y - g + .6, .08), col('#1c2937')); L.add(G.orb, mat(l.x, l.y + .5, l.z, 0, .34), c.multiplyScalar(4.5)); }
    }
    const crowdAt = (s, p, n, spread, depth = 5) => { for (let i = 0; i < n * D; i++) { const ss = s + (rnd() - .5) * spread; const pp = p + Math.sign(p) * rnd() * depth; if (inPit(ss) || !free(ss, pp, 1.5)) continue; at(ss, pp); I.person.push(mat(w.x, w.y - .05, w.z, rnd() * 6, .95 + rnd() * .2)); I.pcol.push(col(['#ff5a1f', '#ffd23d', '#19b8c8', '#e8f0f7', '#2a4a78', '#d72c4f', '#7bd33a'][rnd() * 7 | 0])); } };
    for (const k of M.kickers) if (k.s >= s0 && k.s < s1 && k.h > 6) for (const sd of [-1, 1]) if (M.sideAt(k.s, sd > 0) > .3) crowdAt(k.s + k.len, sd * (M.widthAt(k.s) + 3.5), 26, 34, 6);
    for (const sec of M.SECTIONS) {
      if (sec.to <= s0 || sec.from >= s1) continue; const a = Math.max(s0, sec.from), b = Math.min(s1, sec.to), neon = PAL.neon;
      if (sec.town) for (let s = Math.ceil(a / 16) * 16; s < b; s += 16) for (const sd of [-1, 1]) if (!inPit(s) && !inPit(s + 10) && !inPit(s - 10) && ![6, 12, 18, 24].some(k => !free(s, sd * (M.widthAt(s) + k), 1.5, 8))) this.house(s, sd, M.widthAt(s), B, L, S, rnd);
      if (sec.town) for (let s = Math.ceil(a / 32) * 32 + 8; s < b; s += 32) if (!inPit(s)) this.lanterns(s, M.widthAt(s) + 5, M.ROUTES.some(r => r.id === 'skyway' && s > r.s0 && s < r.s1) ? 17 : 9.5, B, L, rnd);
      if (sec.name === 'Lantern Park') for (let s = Math.ceil(a / 40) * 40; s < b; s += 40) this.lanterns(s, M.widthAt(s) + (free(s, M.widthAt(s) + 6, 1.5, 3) ? 6 : 17), 13, B, L, rnd);
      if (sec.tunnel) for (let s = Math.ceil(a / 9) * 9 + .5; s < b; s += 9) { const cave = sec.cave, metro = sec.name === 'The Metro' || sec.hall || sec.wall, c = sec.glow ? col(sec.glow) : sec.hall ? col('#ffd9a0') : cave ? col('#6fd0ff') : metro ? col((s / 27 | 0) % 2 ? '#fff0c8' : '#ffd23d') : col(neon[Math.floor(s / 27) % 5]); if (cave) this.icicles(s, rnd, L, B); at(s, 0); const yaw = -M.headAt(s), cs = Math.cos(yaw), sn = -Math.sin(yaw), pt = (t, r) => new THREE.Vector3(w.x + Math.cos(t) * r * cs, w.y + Math.sin(t) * r * .72, w.z + Math.cos(t) * r * sn), w9 = M.toWorld(s + 9.05, 0, {}), h9 = M.headAt(s + 9.05), y9 = w.y + M.baseY(s + 9.05) - M.baseY(s), p9 = t => new THREE.Vector3(w9.x + Math.cos(t) * 16.6 * Math.cos(-h9), y9 + Math.sin(t) * 16.6 * .72, w9.z + Math.cos(t) * 16.6 * -Math.sin(-h9)); for (let k = 0; k < 14; k++) { const t0 = Math.PI * k / 14 * 1.12 - .19, t1 = Math.PI * (k + 1) / 14 * 1.12 - .19, a0 = pt(t0, 16), a1 = pt(t1, 16), d = a1.clone().sub(a0), mm = r => new THREE.Matrix4().compose(a0.clone().add(a1).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(r, d.length(), r)); if (!cave) L.add(G.cyl6, mm(.13), c.clone().multiplyScalar(2)); else if (k % 3 === 1) L.add(G.dia, mm(.3 + (k * 7 % 5) * .1).scale(new THREE.Vector3(1, .3, 1)), c.clone().multiplyScalar(1.1)); const o0 = pt(t0, 16.6), o1 = pt(t1, 16.6); { const e0 = p9(t0), e1 = p9(t1), wall = cave ? col('#3b93cf').lerp(col('#bfeaff'), .15 + .5 * noise(s * .13 + k * .9, k * .7)) : sec.wall ? col(sec.wall[(k + (s / 9 | 0)) % sec.wall.length]) : sec.hall ? col(k % 2 ? '#8a6f5c' : '#74594c') : metro ? col(k < 4 || k > 9 ? k % 2 ? '#e8e2d0' : '#2f7f8c' : '#33424f') : col(k % 2 ? '#1a2c44' : '#223854'); if (cave || metro) L.quad(o0, o1, e1, e0, wall.clone().multiplyScalar(cave ? .75 : .42)); else B.quad(o0, o1, e1, e0, wall); B.quad(o1, o0, e0, e1, cave ? col('#eef6ff') : wall); } } }
      if (sec.pipe) for (let s = Math.ceil(a / 20) * 20; s < b; s += 20) for (const sd of [-1, 1]) { if (sec.from > M.S2) crowdAt(s, sd * 19, 12, 20, 5); else if (s % 40 === 0) crowdAt(s, sd * 19, 5, 12, 4); if (s > sec.from + 20 && s < sec.to - 20) { at(s, sd * 15.2); const t = at(s + 20, sd * 15.2), hot = sec.from > M.S2; at(s, sd * 15.2); (hot ? L : B).add(G.box, mat(w.x, w.y + .12, w.z, -M.headAt(s), .22, .22, 3), col(hot ? neon[(s / 20 | 0) % 5] : '#ff5a1f').multiplyScalar(hot ? 3 : 1)); } }
      if (sec.stadium) for (let s = Math.ceil(a / 20) * 20; s < b; s += 20) for (const sd of [-1, 1]) {
        const W = M.widthAt(s) + 5, yaw = -M.headAt(s); for (let t = 0; t < 6; t++) { at(s + 10, sd * (W + t * 2.6)); const y = M.baseY(s + 10) + 2 + t * 1.7; B.add(G.box, mat(w.x, y - 2, w.z, yaw, 2.7, 4.4, 20.4), col(t % 2 ? '#27405c' : '#31506f')); for (let c = 0; c < 9 * D; c++) { const q = M.toWorld(s + rnd() * 20, sd * (W + t * 2.6), {}); I.person.push(mat(q.x, y + .2, q.z, rnd() * 6, 1)); I.pcol.push(col(['#ff5a1f', '#ffd23d', '#19b8c8', '#e8f0f7', '#4a72b8', '#d72c4f'][rnd() * 6 | 0])); } }
        if (s % 60 === 0) { at(s, sd * (W + 21)); const y = M.baseY(s); B.add(G.cyl, mat(w.x, y + 14, w.z, 0, .45, 34, .45), col('#24384f')); for (let i = 0; i < 6; i++) L.add(G.box, mat(w.x + ((i % 3) - 1) * 1.6, y + 31 + (i / 3 | 0) * 1.6, w.z, 0, 1.2, 1.2, .5), col('#dcecff').multiplyScalar(5)); }
      }
      if (sec.mill && !sec.bend && sec.from >= s0 - 60 && sec.from + 60 < s1 && sec.from + 60 >= s0) { const s = sec.from + 75, yaw = -M.headAt(s); at(s, -30); const y = M.baseY(s) + 2, x = w.x, z = w.z; B.add(G.box, mat(x, y + 5, z, yaw, 15, 13, 34), col('#7a4b2c')); B.add(G.prism, mat(x, y + 11.4, z, yaw, 18, 11, 37), col('#eef4fb')); B.add(G.cyl, mat(x - 4, y + 13, z + 9, 0, 1, 16, 1), col('#5b5f68')); for (let i = -2; i <= 2; i++) { const q = M.toWorld(s + i * 6, -22.2, {}); L.add(G.box, mat(q.x, y + 7, q.z, yaw, .2, 2.2, 2), col('#ffb85a').multiplyScalar(2.6)); } for (let i = 0; i < 12; i++) { at(s + 40 + (i % 4) * .2, 23 + (i % 4) * 1.1); B.add(G.cyl, mat(w.x, w.y + .5 + (i / 4 | 0) * .95, w.z, yaw, .5, 9, .5, Math.PI / 2), col('#9b6b42')); } }
      if (sec.name === 'The Hollow' || sec.name === 'Treeline' || sec.name === 'Fire Road' || sec.name === 'Outskirts' || sec.name === 'Timber Bowl') for (let s = Math.ceil(a / 90) * 90 + 20; s < b; s += 90) { const sd = (s / 90 | 0) % 2 ? 1 : -1, p = sd * (M.widthAt(s) + 17); if (M.sideAt(s, sd > 0) < .3 || !free(s, p, 9, 8)) continue; at(s, p); const yaw = -M.headAt(s) + .2, y = w.y + 1.5; B.add(G.box, mat(w.x, y + .4, w.z, yaw, 7, 5, 8), col('#8a5836')); B.add(G.prism, mat(w.x, y + 2.8, w.z, yaw, 9, 7, 9.6), col('#f2f7fd')); for (const e of [-1, 1]) for (const f of [-2, 1.6]) { const o = new THREE.Vector3(e * 3.55, .7, f).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); L.add(G.box, mat(w.x + o.x, y + o.y, w.z + o.z, yaw, .1, 1.3, 1.2), col('#ffbd66').multiplyScalar(2.6)); } }
      if (sec.name === 'The Overpass' && !sec.bend) { const q = M.pits.find(q => q.s > sec.from && q.s < sec.to); if (q.s + 14 >= s0 && q.s + 14 < s1) for (let i = -11; i <= 11; i++) for (const e of [0, 1]) { const o = M.toWorld(q.s + 9 + e * 9 + (i % 3) * .6, i * 8 + e * 3, {}); L.add(G.box, mat(o.x, M.baseY(q.s) - q.depth - 3, o.z, -M.headAt(q.s), 3.4, .18, .7), col(e ? '#fff3cf' : '#ff3322').multiplyScalar(3)); } }
    }
    for (const sec of M.SECTIONS) if (sec.to > s0 && sec.from < s1) { this.landmark(sec, s0, s1, B, L, I, rnd, { free, crowdAt, inPit }); this.art?.sec(sec, s0, s1, B, L, { free, crowdAt, rnd, I, D }); }
    // Rope and safety net where the edge is open
    for (let s = Math.max(s0, 60); s < s1; s += 5) for (const sd of [-1, 1]) if (M.sideAt(s, sd > 0) < -.3 && free(s + 2.5, sd * (M.widthAt(s) + 1.6), .8, 3)) { const W = M.widthAt(s) + 1.6; const A = P3(s, sd * W, .95), Bb = P3(s + 5, sd * W, .95); const t = (y, h, c) => { const a = A.clone(), b = Bb.clone(); a.y += y; b.y += y; const a2 = a.clone(), b2 = b.clone(); a2.y -= h; b2.y -= h; B.quad(a, b, b2, a2, c); B.quad(b, a, a2, b2, c); }; t(0, .12, col('#ff5a1f')); t(-.45, .08, col('#ff5a1f')); B.add(G.cyl, mat(A.x, A.y - .3, A.z, 0, .05, 1.5, .05), col('#22323f')); }
  }
  icicles(s, rnd, L, B) {
    for (let i = 0; i < 5; i++) { const p = (rnd() - .5) * 20, w = M.toWorld(s + rnd() * 9, p, {}), y = M.baseY(s) + Math.sqrt(Math.max(0, 1 - (p / 16) ** 2)) * 11.4, h = 1.2 + rnd() * 2.4; B.add(G.cone, mat(w.x, y - h / 2, w.z, 0, .28 + rnd() * .25, -h, .3), col('#bfeaff')); }
    for (const e of [-1, 1]) if (rnd() < .6) { const w = M.toWorld(s + rnd() * 9, e * (M.widthAt(s) + 1.5), {}), y = M.baseY(s); for (let i = 0; i < 3; i++) L.add(G.dia, mat(w.x + (rnd() - .5) * 1.5, y + .7 + rnd(), w.z + (rnd() - .5) * 1.5, rnd() * 3, .3, 1 + rnd(), .3, rnd() * .6 - .3, rnd() * .6 - .3), col('#49b6ff').multiplyScalar(1.3)); }
  }
  /** What makes each of the newer sections recognisable from far away. */
  landmark(sec, s0, s1, B, L, I, rnd, { free, crowdAt, inPit }) {
    const inn = s => s >= s0 && s < s1, neon = PAL.neon, D = this.detail, put = (geo, tgt, s, p, y, c, sx, sy, sz, ry = 0, rx = 0, rz = 0) => { const w = M.toWorld(s, p, {}); tgt.add(geo, mat(w.x, y, w.z, -M.headAt(s) + ry, sx, sy, sz, rx, rz), c); }, W = s => M.widthAt(s), Y = (s, p) => M.terrain(s, p);
    const every = (step, f, off = 0) => { for (let s = sec.from + off + step / 2; s < sec.to; s += step) if (inn(s)) f(s, Math.round((s - sec.from) / step)); };
    const beam = (a, b, r, c, tgt = B) => { const d = b.clone().sub(a); tgt.add(G.cyl6, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(r, d.length(), r)), c); };
    const tilt = s => Math.atan((M.baseY(s + 8) - M.baseY(s - 8)) / 16); // boxes that lie along the slope
    const V = (s, p, y) => { const w = M.toWorld(s, p, {}); return new THREE.Vector3(w.x, y, w.z); };
    if (sec.chute) every(11, (s, i) => { for (const e of [-1, 1]) { const p = e * (W(s) + 13 + rnd() * 4), w = M.toWorld(s, p, {}); I.rock.push(mat(w.x, Y(s, p) - 1, w.z, rnd() * 6, 5 + rnd() * 3, 11 + rnd() * 9, 5 + rnd() * 3)); } });
    if (sec.name === 'Windlip' || sec.name === 'The Staircase') every(26, s => { for (const e of [-1, 1]) { const p = e * (W(s) + 16 + rnd() * 8); if (!free(s, p, 5, 6)) continue; const w = M.toWorld(s, p, {}); I.spire.push(mat(w.x, Y(s, p) - .5, w.z, rnd() * 6, 2.2 + rnd() * 1.6)); } });
    if (sec.gully) every(62, (s, i) => { const y = M.baseY(s) + 11 + i % 2, e = i % 2 ? 1 : -1, a = V(s, -W(s) - 9, y + e * 1.6), b = V(s + 5, W(s) + 9, y - e * 1.6); beam(a, b, .55, col('#6b4630')); for (let k = 1; k < 6; k++) { const q = a.clone().lerp(b, k / 6); B.add(G.box, mat(q.x, q.y + .55, q.z, -M.headAt(s), 3.2, .22, .9), col('#f3f8ff')); } }); // fallen trees across the gully
    if (sec.giants) every(17, (s, i) => { for (const e of [-1, 1]) { const p = e * (W(s) + 7 + rnd() * 26), w = M.toWorld(s, p, {}); if (free(s, p, 4, 4)) I.giant.push(mat(w.x, Y(s, p) - .6, w.z, rnd() * 6, .8 + rnd() * .5)); } });
    if (sec.lake) { // fishing huts, a jetty with lamps, and holes in the ice
      every(38, (s, i) => { const e = i % 2 ? 1 : -1, p = e * (W(s) - 2 + rnd() * 5), y = Y(s, p), c = col(['#c8443a', '#2f7f8c', '#d9a441', '#5b6f8a'][i % 4]); put(G.box, B, s, p, y + 1.3, c, 3, 2.8, 3); put(G.prism, B, s, p, y + 2.6, col('#f3f8ff'), 3.6, 2.6, 3.8); put(G.box, L, s, p - e * 1.53, y + 1.4, col('#ffc370').multiplyScalar(2.2), .08, .9, .9); put(G.cyl, B, s, p, y + 3.7, col('#39424d'), .16, 1.8, .16); });
      every(20, (s, i) => { for (const e of [-1, 1]) { const p = e * (W(s) - 6), y = Y(s, p); put(G.cyl, B, s, p, y + .9, col('#4a3326'), .09, 2.2, .09); put(G.orb, L, s, p, y + 2.1, col('#ffb45e').multiplyScalar(2.6), .2, .2, .2); } });
    }
    if (sec.trestle) { // an old railway bridge: sleepers, side beams and timber legs down into the valley
      every(2.2, s => put(G.box, B, s, 0, Y(s, 0) + .02, col('#6b4a32'), 9.4, .12, .6, 0, tilt(s)));
      every(15, s => { for (const e of [-1, 1]) { const a = V(s, e * (W(s) + 3), M.baseY(s) + 1), b = V(s, e * (W(s) + 17), M.baseY(s) - 62), c = V(s + 15, e * (W(s) + 3), M.baseY(s + 15) + 1), d = V(s + 15, e * (W(s) + 10), M.baseY(s + 15) - 32); beam(a, b, .5, col('#6b4630')); beam(a, d, .24, col('#5a3b28')); beam(a, c, .4, col('#7a5236')); } });
    }
    if (sec.lookout && !sec.bend) { const s = sec.from + 205, p = -(W(s) + 17), y = Y(s, p); if (inn(s)) { // the fire watch tower
      for (const a of [-1, 1]) for (const b of [-1, 1]) beam(V(s + a * 4, p + b * 4, y - 2), V(s + a * 2.6, p + b * 2.6, y + 21), .32, col('#7a5236')); for (let k = 0; k < 4; k++) for (const b of [-1, 1]) beam(V(s - 3.6 + k * .3, p + b * (3.8 - k * .3), y + k * 5), V(s + 3.6 - k * .3, p + b * (3.6 - k * .3), y + 5 + k * 5), .16, col('#5a3b28'));
      put(G.box, B, s, p, y + 21.4, col('#6b4630'), 9.4, .5, 9.4); put(G.box, B, s, p, y + 23.6, col('#8a5836'), 6.4, 4, 6.4); put(G.box, L, s, p, y + 24, col('#ffb85a').multiplyScalar(2.4), 6.6, 1.5, 5.4); put(G.box, L, s, p, y + 24, col('#ffb85a').multiplyScalar(2.4), 5.4, 1.5, 6.6); put(G.prism, B, s, p, y + 25.6, col('#c8443a'), 8.6, 5, 8.6); put(G.orb, L, s, p, y + 29.4, col('#ff5a1f').multiplyScalar(4), .6, .6, .6); } }
    if (sec.market) every(13, (s, i) => { for (const e of [-1, 1]) { const w = W(s) + 3.2; if (inPit(s) || !free(s, e * w, 3, 5)) continue; const y = M.baseY(s) + 1.2, c = col(neon[(i + (e > 0 ? 2 : 0)) % 5]); put(G.box, B, s, e * w, y + .3, col('#6b4630'), 2.6, 1.3, 7); for (let k = 0; k < 6; k++) put(G.box, k % 2 ? B : L, s - 3 + k * 1.2, e * (w - .5), y + 3.3, k % 2 ? col('#f4f0e6') : c.clone().multiplyScalar(1.1), 4.2, .16, 1.2, 0, 0, -e * .25); put(G.orb, L, s, e * (w - 1), y + 2.3, col('#ffcf7a').multiplyScalar(3), .26, .26, .26); crowdAt(s + 6, e * (w + .5), 3, 6, 2); } });
    if (sec.yard) { const cols = ['#2f7f8c', '#b8413a', '#d9a441', '#3f5f8a', '#7a4b6b'];
      every(19, (s, i) => { for (const e of [-1, 1]) for (const k of [0, 1]) { const p = e * (W(s) + 7 + k * 8); if (!free(s, p, 3, 9) || (i + k) % 5 === 4) continue; const y = M.baseY(s) + 2 + k * 1.6; put(G.box, B, s, p, y + 1.6, col(cols[(i * 3 + k + (e > 0 ? 1 : 0)) % 5]), 4.6, 4.8, 17, 0, tilt(s)); put(G.box, B, s, p, y + 4.15, col('#e6f0fa'), 4.8, .35, 17.2, 0, tilt(s)); put(G.box, B, s, p, y - 1.3, col('#141f2b'), 3.6, 1.6, 15, 0, tilt(s)); put(G.box, B, s, p - e * 2.33, y + 1.4, col('#1b2a3b'), .12, 3.4, 3.2); } });
      every(60, (s, i) => { for (const e of [-1, 1]) { const p = e * (W(s) + 2.2); if (!free(s, p, 1, 3)) continue; const y = Y(s, p); put(G.cyl, B, s, p, y + 3.4, col('#24384f'), .14, 7.4, .14); put(G.box, B, s, p, y + 6.6, col('#0c1722'), 1, 2.4, .5); put(G.orb, L, s, p, y + 7.2, col((i + (e > 0 ? 1 : 0)) % 2 ? '#ff3d3d' : '#23334a').multiplyScalar(4), .34, .34, .34); put(G.orb, L, s, p, y + 6.1, col((i + (e > 0 ? 1 : 0)) % 2 ? '#1c3a33' : '#19f0a0').multiplyScalar(4), .34, .34, .34); } });
    }
    if (sec.hill && !sec.bend) { // the ski jump: floodlight masts, stands beside the landing and distance lines
      every(48, (s, i) => { for (const e of [-1, 1]) { const p = e * (W(s) + 10), y = Y(s, p); put(G.cyl, B, s, p, y + 12, col('#24384f'), .4, 26, .4); for (let k = 0; k < 6; k++) put(G.box, L, s, p + (k % 3 - 1) * 1.6, y + 25 + (k / 3 | 0) * 1.6, col('#dcecff').multiplyScalar(5), 1.2, 1.2, .5); } });
      for (let k = 0; k < 6; k++) { const s = sec.from + 185 + k * 22; if (!inn(s)) continue; for (let p = -10; p < 10; p += 2) { const a = P3(s, p, .06), b = P3(s, p + 2, .06), c = P3(s + .7, p + 2, .06), d = P3(s + .7, p, .06); L.quad(a, b, c, d, col(k === 3 ? '#ff3d6e' : '#19f0c8').multiplyScalar(2)); } }
      for (let s = sec.from + 150; s < sec.from + 320; s += 24) if (inn(s)) for (const e of [-1, 1]) crowdAt(s, e * (W(s) + 3), 16, 24, 7);
    }
    if (sec.fair) { const s = sec.bend ? -1e4 : sec.from + 170, p = W(s) + 34, y = M.baseY(s) + 27, R = 23, u = V(s, p, y), ax = V(s + 1, p, y).sub(u).normalize(), up = new THREE.Vector3(0, 1, 0), pt = (a, r, o = 0) => { const q = u.clone(); q.x += Math.cos(a) * r; q.y += Math.sin(a) * r; q.z += o; return q; };
      if (inn(s)) { // the big wheel faces the riders
        for (const o of [-1.6, 1.6]) for (let k = 0; k < 32; k++) beam(pt(k / 32 * TAU, R, o), pt((k + 1) / 32 * TAU, R, o), .2, col(neon[k % 5]).multiplyScalar(2.6), L); for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; beam(pt(a, 1), pt(a, R), .1, col('#8fd0ff').multiplyScalar(1.3), L); const g = pt(a, R); B.add(G.box, mat(g.x, g.y - 1.6, g.z, 0, 2.4, 2.2, 2.6), col(['#ff5a1f', '#ffd23d', '#19b8c8', '#d72c4f'][k % 4])); }
        for (const e of [-1, 1]) for (const o of [-3, 3]) beam(pt(0, 0, o), pt(-Math.PI / 2 + e * .38, R + 9, o * 2), .5, col('#24384f')); L.add(G.orb, mat(u.x, u.y, u.z + 2, 0, 1.6), col('#ffd23d').multiplyScalar(3)); }
      every(34, (s, i) => { for (const e of [-1, 1]) { const p = e * (W(s) + 10); if (e > 0 && Math.abs(s - sec.from - 170) < 26 || !free(s, p, 5, 6)) continue; const y = M.baseY(s) + 1; for (let k = 0; k < 8; k++) { const c = col(k % 2 ? '#f4f0e6' : ['#d72c4f', '#19b8c8', '#ff8a2e'][i % 3]), a = k / 8 * TAU, b = (k + 1) / 8 * TAU, w = M.toWorld(s, p, {}), q = (t, r, h) => new THREE.Vector3(w.x + Math.cos(t) * r, y + h, w.z + Math.sin(t) * r); B.quad(q(b, 5, 0), q(a, 5, 0), q(a, 5, 4), q(b, 5, 4), c); B.quad(q(b, 5.8, 3.8), q(a, 5.8, 3.8), q(a, .1, 8.5), q(b, .1, 8.5), c); } put(G.orb, L, s, p, y + 8.8, col('#ffd23d').multiplyScalar(4), .4, .4, .4); crowdAt(s + 15, e * (W(s) + 3), 7, 16, 4); } });
      every(40, s => { this.lanterns(s, W(s) + 5, 13, B, L, rnd); });
    }
    if (sec.name === 'The Metro') every(75, (s, i) => { for (const e of [-1, 1]) { const y = M.baseY(s); put(G.box, B, s, e * (W(s) + .2), y + .9, col('#c9c2ae'), 2.4, 1.2, 40, 0, tilt(s)); put(G.box, L, s, e * (W(s) - 1), y + 1.52, col('#ffd23d').multiplyScalar(1.6), .16, .06, 40, 0, tilt(s)); crowdAt(s, e * (W(s) - .2), 6, 34, 1); } });
  }
  house(s, sd, W, B, L, S, rnd) {
    const d = 11 + rnd() * 3, h = 9 + rnd() * 13, wd = 14.6, p = sd * (W + 6 + d / 2), w = M.toWorld(s, p, {}), yaw = -M.headAt(s), y0 = M.baseY(s + 9) - 3, H = h + 3 + (M.baseY(s) - y0), c = col(['#2c4764', '#5a3440', '#33556a', '#6b4a3a', '#24405a', '#3f3a5c'][rnd() * 6 | 0]);
    B.add(G.box, mat(w.x, y0 + H / 2, w.z, yaw, d, H, wd), c); B.add(G.box, mat(w.x, y0 + H + .25, w.z, yaw, d + 1, .7, wd + .8), col('#e6f0fa'));
    if (rnd() < .5) { B.add(G.prism, mat(w.x, y0 + H + .5, w.z, yaw, d + 1.2, d * .7, wd + 1), col('#e6f0fa')); }
    const face = -sd * (d / 2 + .04), up = new THREE.Vector3(0, 1, 0), loc = (x, y, z) => new THREE.Vector3(x, 0, z).applyAxisAngle(up, yaw).add(new THREE.Vector3(w.x, y, w.z));
    const base = M.baseY(s) + 1; for (let y = base + 4.2; y < y0 + H - 2; y += 3) for (let z = -5.4; z <= 5.5; z += 2.7) { const on = rnd(); if (on < .3) continue; const k = loc(face, y, z); L.add(G.box, mat(k.x, k.y, k.z, yaw, .08, 1.5, 1.25), on > .92 ? col('#6fd6ff').multiplyScalar(1.5) : col('#ffb45e').multiplyScalar(.7 + rnd() * 1.6)); }
    const n = col(PAL.neon[rnd() * 5 | 0]); { const k = loc(face - sd * .5, base + 2.9, 0); L.add(G.box, mat(k.x, k.y, k.z, yaw, .9, .16, wd - 1), n.clone().multiplyScalar(1.9)); const g = loc(face, base + 1.4, 0); L.add(G.box, mat(g.x, g.y, g.z, yaw, .1, 2, wd - 3), n.clone().lerp(col('#ffe2b0'), .6).multiplyScalar(1.1)); }
    if (rnd() < .7) { // blade sign facing the riders
      const i = rnd() * SIGNS.length | 0, [u, vv, vb] = signUV(i), a = 2.9, zz = -5 + rnd() * 9, y = base + 5 + rnd() * 3, b = S.p.length / 3;
      const x0 = face - sd * .3, x1 = face - sd * (.3 + a * 1.9); const xl = Math.min(x0, x1), xr = Math.max(x0, x1);
      for (const [x, yy, U, V] of [[xl, y, u, vb], [xr, y, u + .5, vb], [xr, y + a * .62, u + .5, vv], [xl, y + a * .62, u, vv]]) { const k = loc(x, yy, zz); S.p.push(k.x, k.y, k.z); S.uv.push(U, V); } S.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  lanterns(s, W, h, B, L, rnd) {
    const a = M.toWorld(s, -W, {}), b = M.toWorld(s, W, {}), y = M.baseY(s) + h; let prev = null;
    for (const e of [a, b]) B.add(G.cyl, mat(e.x, y - h / 2, e.z, 0, .12, h + 3, .12), col('#24384f'));
    for (let i = 0; i <= 14; i++) { const t = i / 14, k = new THREE.Vector3(lerp(a.x, b.x, t), y - Math.sin(t * Math.PI) * 2.6, lerp(a.z, b.z, t)); if (prev) { const d = k.clone().sub(prev); B.add(G.cyl6, new THREE.Matrix4().compose(k.clone().add(prev).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(.03, d.length(), .03)), col('#1b2a3b')); } if (i && i < 14) L.add(G.orb, mat(k.x, k.y - .4, k.z, 0, .27, .34, .27), col(PAL.neon[(i + (s / 32 | 0)) % 5]).lerp(col('#ffcf7a'), .45).multiplyScalar(2.6)); prev = k; }
  }
}
const P3 = (s, p, up) => { const w = M.toWorld(s, p, {}); return new THREE.Vector3(w.x, M.terrain(s, p) + up, w.z); };

/** Inflatable arch for starts and finishes. */
export function gate(s, label, color) {
  const g = new THREE.Group(), W = Math.min(M.widthAt(s), 18) + 1, c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#04222b'; for (let i = 0; i < 16; i++) if (i < 3 || i > 12) for (let j = 0; j < 2; j++) if ((i + j) % 2) x.fillRect(i * 64, j * 64, 64, 64); x.font = '80px "Dela Gothic One", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, 512, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .35, roughness: .6 }), pole = new THREE.MeshStandardMaterial({ color, roughness: .5, emissive: color, emissiveIntensity: .3 });
  const y = Math.max(M.terrain(s, 0), M.baseY(s)) + 9; const bar = new THREE.Mesh(new THREE.BoxGeometry(W * 2, 2.6, 1), m); bar.position.y = y; g.add(bar);
  for (const e of [-1, 1]) { const p = new THREE.Mesh(new THREE.CapsuleGeometry(.9, 11, 4, 12), pole); p.position.set(e * W, y - 4.6, 0); p.castShadow = true; g.add(p); }
  const w = M.toWorld(s, 0, {}); g.position.set(w.x, 0, w.z); g.rotation.y = -M.headAt(s); return g;
}
