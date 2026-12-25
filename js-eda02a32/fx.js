// Particles, trails, snowfall, avalanche and the final screen pass.
import * as THREE from 'three';
import * as M from './mountain.js';
import { clamp, lerp, rng, TAU } from './util.js';

/** Soft bumps that repeat: r large, g fine, b and a the slope of the large ones. */
function puffTexture() {
  const n = 128, d = new Uint8Array(n * n * 4), layer = (cells, seed) => { const r = rng(seed), g = Array.from({ length: cells * cells }, () => r()); return (x, y) => { const u = x / n * cells, v = y / n * cells, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h), at = (p, q) => g[(((q % cells) + cells) % cells) * cells + (((p % cells) + cells) % cells)]; return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b); }; };
  const A = layer(6, 3), B = layer(14, 5), C = layer(32, 7), D = layer(64, 9), big = (x, y) => A(x, y) * .7 + B(x, y) * .3;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; d[k] = big(x, y) * 255; d[k + 1] = (C(x, y) * .6 + D(x, y) * .4) * 255; d[k + 2] = clamp(.5 + (big(x + 3, y) - big(x - 3, y)) * 1.2) * 255; d[k + 3] = clamp(.5 + (big(x, y + 3) - big(x, y - 3)) * 1.2) * 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// Powder in the air: each puff lit like a soft ball of snow, thinning out into grains instead of fading away evenly
const POWDER = `varying vec4 k;varying float sd;uniform sampler2D nt;uniform vec3 sun;uniform float night;
  void main(){vec2 q=gl_PointCoord-.5;float r=length(q)*2.;if(r>1.)discard;float cs=cos(sd*40.),sn=sin(sd*40.);vec4 n=texture2D(nt,mat2(cs,sn,-sn,cs)*q*.62+vec2(sd*7.,sd*13.));
    float body=1.-smoothstep(.05,1.,r+(n.r-.5)*.8),L=clamp(k.a*1.15,0.,1.),thick=body*1.25+(n.g-.5)*.75-(1.-L)*.72,a=smoothstep(.02,.62,thick)*smoothstep(0.,.05,body)*min(1.,L*1.7);if(a<.004)discard;
    vec2 s=mat2(cs,-sn,sn,cs)*(n.ba-.5),m=q*2.-s*1.5;vec3 N=normalize(vec3(m.x,-m.y,sqrt(max(0.,1.-dot(m,m))+.08)));float lit=clamp(dot(N,sun)*.62+.42,0.,1.),up=N.y*.5+.5,thru=pow(clamp(-sun.z,0.,1.),5.)*(1.-.7*clamp(thick,0.,1.));
    vec3 day=mix(vec3(.60,.71,.92),vec3(1.16,1.15,1.12),lit)+vec3(.5,.45,.37)*thru,dark=mix(.62,1.12,up)*vec3(1.,.97,1.05);gl_FragColor=vec4(k.rgb*mix(day,dark,night),a*.86);}`;
class Particles {
  constructor(scene, max, additive, powder) {
    this.max = max; this.i = 0; const g = new THREE.BufferGeometry();
    this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 4); this.z = new Float32Array(max); this.v = new Float32Array(max * 3); this.life = new Float32Array(max); this.T = new Float32Array(max); this.s0 = new Float32Array(max); this.gr = new Float32Array(max); this.a0 = new Float32Array(max); this.grow = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.z, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { h: { value: 800 }, nt: { value: powder ? puffTexture() : null }, sun: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 } },
      vertexShader: 'attribute vec4 col;attribute float size;varying vec4 k;varying float sd;uniform float h;void main(){k=col;sd=fract(float(gl_VertexID)*.61803);vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(size*h/max(-m.z,.3),260.);k.a*=smoothstep(1.2,4.2,-m.z);}',
      fragmentShader: powder ? POWDER : 'varying vec4 k;void main(){float d=length(gl_PointCoord-.5)*2.;float a=1.-smoothstep(.1,1.,d);if(a*k.a<.004)discard;gl_FragColor=vec4(k.rgb,a*k.a);}' });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; scene.add(this.pts); this.g = g;
  }
  add(x, y, z, vx, vy, vz, size, life, r, g, b, a, grav = 6, grow = 1) {
    const i = this.i = (this.i + 1) % this.max, j = i * 3; this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z; this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz; this.life[i] = this.T[i] = life; this.s0[i] = size; this.gr[i] = grav; this.grow[i] = grow; this.a0[i] = a; const k = i * 4; this.c[k] = r; this.c[k + 1] = g; this.c[k + 2] = b;
  }
  step(dt) {
    const f = Math.exp(-1.6 * dt);
    for (let i = 0; i < this.max; i++) { if (this.life[i] <= 0) { this.z[i] = 0; continue; } const l = this.life[i] -= dt, j = i * 3, t = 1 - l / this.T[i]; this.v[j] *= f; this.v[j + 2] *= f; this.v[j + 1] = this.v[j + 1] * f - this.gr[i] * dt; this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt; this.z[i] = l > 0 ? this.s0[i] * (1 + t * this.grow[i]) : 0; this.c[i * 4 + 3] = this.a0[i] * (1 - t) * Math.min(1, t * 12); }
    for (const k of ['position', 'col', 'size']) this.g.attributes[k].needsUpdate = true;
  }
}

export class Ribbon {
  constructor(scene, n, material) { this.n = n; this.len = 0; const g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 6); this.a = new Float32Array(n * 2); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('al', new THREE.BufferAttribute(this.a, 1)); const x = []; for (let i = 0; i < n - 1; i++) x.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(x); this.g = g; this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; scene.add(this.mesh); this.pts = []; }
  push(x, y, z, sx, sy, sz, al) { this.pts.unshift([x, y, z, sx, sy, sz, al]); if (this.pts.length > this.n) this.pts.pop(); }
  move(x, y, z, sx, sy, sz, al) { if (this.pts.length) this.pts[0] = [x, y, z, sx, sy, sz, al]; }
  write(fade, taper) {
    const P = this.p, A = this.a, L = this.pts.length;
    for (let i = 0; i < this.n; i++) { const q = this.pts[Math.min(i, L - 1)] || [0, -9999, 0, 0, 0, 0, 0], t = i / this.n, w = taper ? 1 - t : 1, j = i * 6; P[j] = q[0] + q[3] * w; P[j + 1] = q[1] + q[4] * w; P[j + 2] = q[2] + q[5] * w; P[j + 3] = q[0] - q[3] * w; P[j + 4] = q[1] - q[4] * w; P[j + 5] = q[2] - q[5] * w; const a = i >= L ? 0 : q[6] * (fade ? 1 - t : Math.min(1, (1 - t) * 5)); A[i * 2] = A[i * 2 + 1] = a; }
    this.g.attributes.position.needsUpdate = this.g.attributes.al.needsUpdate = true;
  }
  clear() { this.pts.length = 0; }
}
const ribbonMat = (color, add) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { c: { value: new THREE.Color(color) }, near: { value: add ? 3 : 0 } }, vertexShader: 'attribute float al;varying float a,e;uniform float near;void main(){e=float(gl_VertexID%2)*2.-1.;vec4 m=modelViewMatrix*vec4(position,1.);a=al*smoothstep(near,near+3.5,length(m.xyz));gl_Position=projectionMatrix*m;}', fragmentShader: `uniform vec3 c;varying float a,e;void main(){float k=a${add ? '' : '*(1.-smoothstep(.55,1.,abs(e)))*(.7+.55*smoothstep(.1,.6,abs(e)))'};if(k<.004)discard;gl_FragColor=vec4(c,k);}` });

const t0 = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
export class FX {
  constructor(scene, q) {
    this.scene = scene; this.grooved = !!q.groove; this.snow = new Particles(scene, q.particles, false, !q.lite); this.spark = new Particles(scene, Math.round(q.particles * .6), true); this.r = Math.random; this.rich = clamp(q.particles / 3000, .35, 1); this.amb = new THREE.Color(1, 1, 1); this.riders = new Map();
    const n = q.flakes; const b = new Float32Array(n * 3), rnd = rng(4); for (let i = 0; i < n * 3; i++) b[i] = rnd() * 60;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(b, 3));
    this.flakeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { o: { value: new THREE.Vector3() }, h: { value: 800 }, c: { value: new THREE.Color() }, k: { value: .8 } }, vertexShader: 'uniform vec3 o;uniform float h;varying float a;void main(){vec3 p=mod(position-o,60.)-30.;vec4 m=viewMatrix*vec4(p+cameraPosition,1.);gl_Position=projectionMatrix*m;float d=-m.z;gl_PointSize=clamp(.055*h/max(d,.5),1.,14.);a=smoothstep(1.,4.,d)*(1.-smoothstep(18.,30.,length(p)));}', fragmentShader: 'uniform vec3 c;uniform float k;varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,a*k*(1.-smoothstep(.2,1.,d)));}' });
    this.flakes = new THREE.Points(g, this.flakeM); this.flakes.frustumCulled = false; this.flakes.renderOrder = 6; scene.add(this.flakes); this.off = new THREE.Vector3();
    // Pickups
    this.pm = new THREE.InstancedMesh(kegGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .84 }), M.pickups.length); this.pm.frustumCulled = false; scene.add(this.pm); this.mx = new THREE.Matrix4(); this.py = new THREE.Quaternion();
    // The rider's shadow where they will land, not straight below them
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: shadeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 })); this.shade.renderOrder = 4; this.shade.visible = false; scene.add(this.shade);
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(.8, 24), new THREE.MeshBasicMaterial({ color: '#0a1c30', transparent: true, opacity: .35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 })); this.blob.renderOrder = 4; scene.add(this.blob);
    // Wind streaks: the sense of speed that plain white snow can't give
    const N = this.wn = q.lite ? 26 : 64; this.wp = new Float32Array(N * 6); this.wo = Array.from({ length: N }, () => new THREE.Vector3((Math.random() - .5) * 26, Math.random() * 9, (Math.random() - .5) * 44)); const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(this.wp, 3));
    this.wind = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })); this.wind.frustumCulled = false; this.wind.renderOrder = 6; scene.add(this.wind);
    this.hoop = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(.1, .95, .8), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); this.hoop.visible = false; this.hoop.renderOrder = 5; scene.add(this.hoop);
  }
  /** A quick ring on the snow for a clean landing or a bang. Never for a jump: in the air the only thing on the snow is the landing shadow. */
  ringAt(p) { const g = M.ground(p.x, p.z, gg); M.normalAt(p.x, p.z, g.ramp, t1); this.hoop.position.set(p.x, g.h + .15, p.z); this.hoop.quaternion.setFromUnitVectors(t0.set(0, 0, 1), t1); this.hoopT = .45; }
  streaks(dt, S, cam, on) {
    this.hoopT = Math.max(0, (this.hoopT || 0) - dt); this.hoop.visible = this.hoopT > 0; if (this.hoop.visible) { const k = 1 - this.hoopT / .45; this.hoop.scale.setScalar(.8 + k * 2); this.hoop.material.opacity = .55 * (1 - k); if (S) this.hoop.position.addScaledVector(S.vel, dt * .8); }
    const k = on && S ? clamp((S.speed - 24) / 26) : 0; this.wind.visible = k > .01; if (!this.wind.visible) return; const V = S.vel, c = cam.position, P = this.wp, L = .014 + k * .016;
    this.wind.material.opacity = k * .42; this.wind.material.color.copy(this.amb).multiplyScalar(1.5);
    this.wo.forEach((o, i) => { const j = i * 6; if (o.distanceToSquared(c) > 900 || o.x === 0) o.set(c.x + (Math.random() - .5) * 26 + V.x * .45, c.y - 2 + Math.random() * 9 + V.y * .45, c.z + (Math.random() - .5) * 26 + V.z * .45); const near = Math.hypot(o.x - S.pos.x, o.z - S.pos.z) < 1.6 ? 0 : L; P[j] = o.x; P[j + 1] = o.y; P[j + 2] = o.z; P[j + 3] = o.x + V.x * near; P[j + 4] = o.y + V.y * near; P[j + 5] = o.z + V.z * near; });
    this.wind.geometry.attributes.position.needsUpdate = true;
  }
  rider(id, color) { const r = { track: new Ribbon(this.scene, 150, ribbonMat('#5f86b8')), tr: [0, 1].map(() => new Ribbon(this.scene, 34, ribbonMat(new THREE.Color(color).multiplyScalar(2.2), true))), last: new THREE.Vector3(1e9, 0, 0), gap: true }; r.track.mesh.material.uniforms.c.value.set('#4f78ad'); this.riders.set(id, r); return r; }
  clearRiders() { for (const r of this.riders.values()) for (const k of [r.track, ...r.tr]) { k.mesh.removeFromParent(); k.g.dispose(); } this.riders.clear(); }
  puff(p, n, sp, size, vel, up = 2.5) { const c = this.amb; for (let i = 0; i < n; i++) { const a = this.r() * TAU, k = this.r(); this.snow.add(p.x + Math.cos(a) * .3, p.y + .1, p.z + Math.sin(a) * .3, Math.cos(a) * sp * k + vel.x * .4, this.r() * up, Math.sin(a) * sp * k + vel.z * .4, size * (.5 + this.r()), .5 + this.r() * .7, c.r, c.g, c.b, .5, 5, 2.2); } }
  burst(p, n, sp, color, size = .3, life = .8, grav = 4) { const c = t2.set(color.r, color.g, color.b); for (let i = 0; i < n; i++) { const a = this.r() * TAU, e = Math.acos(2 * this.r() - 1), k = sp * (.5 + this.r() * .5); this.spark.add(p.x, p.y, p.z, Math.sin(e) * Math.cos(a) * k, Math.cos(e) * k, Math.sin(e) * Math.sin(a) * k, size, life * (.5 + this.r() * .5), c.x, c.y, c.z, 1, grav, -.5); } }
  firework(s) { const w = M.toWorld(s, (this.r() - .5) * 90, {}), y = M.baseY(s) + 32 + this.r() * 26; const c = new THREE.Color().setHSL([.03, .12, .46, .55, .95][this.r() * 5 | 0], 1, .6).multiplyScalar(3); this.burst(t0.set(w.x, y, w.z), 90, 17, c, 1.1, 1.9, 3.2); }
  updateRider(id, S, model, dt, isPlayer) {
    const R = this.riders.get(id); if (!R) return; const v = S.vel, sp = S.speed, c = this.amb, r = this.r, g = S.mode === 'ground';
    if (g && !S.oob) {
      t0.crossVectors(S.n, S.f).normalize(); const w = .1 + Math.abs(S.lean) * .06 + (S.slide || 0) * .5;
      const far = R.last.distanceTo(S.pos) > .8; const P = [S.pos.x + S.n.x * .035, S.pos.y + .035, S.pos.z + S.n.z * .035, t0.x * w, t0.y * w, t0.z * w, .34 * (1 - M.iceAt(S.s) * .5)];
      if (R.gap) { R.track.push(...P.slice(0, 6), 0); R.track.push(...P); R.gap = false; R.last.copy(S.pos); } else if (far) { R.track.push(...P); R.last.copy(S.pos); } else R.track.move(...P);
      const share = (isPlayer ? 1 : .35) * dt * 60 * this.rich, sl = S.slide || 0, dp = S.deep || 0, some = x => Math.floor(x) + (r() < x % 1 ? 1 : 0);
      const carve = (S.carve || 0) * .95 + sl * .9 * clamp(sp / 14) + (S.input.pitch < -.3 ? .7 * clamp(sp / 9) : 0) + dp * .55 * clamp(sp / 18), n = (carve * 11 + clamp(sp / 45) * 1.4) * share, sd = S.lean < 0 ? -1 : 1;
      // A hard carve also throws clumps: small, quick, falling in an arc ahead of the soft cloud
      const hard = clamp((carve - .45) / .8); for (let i = some(hard * 7 * share); i > 0; i--) { const o = (r() - .6) * 1.4, th = 4 + r() * 7; this.snow.add(S.pos.x + S.f.x * o + t0.x * sd * .2, S.pos.y + .05, S.pos.z + S.f.z * o + t0.z * sd * .2, v.x * .7 + t0.x * sd * th * hard, v.y * .6 + 2 + r() * 4 * hard, v.z * .7 + t0.z * sd * th * hard, .03 + r() * r() * .09, .45 + r() * .5, c.r, c.g, c.b, .95, 14, .2); }
      // An edge that has broken loose pushes up a sheet of snow, which hangs in the air behind the rider
      const loose = Math.max(sl * clamp((S.slip || 0) / 11), dp * .5) * clamp(sp / 12), out = v.dot(t0) >= 0 ? 1 : -1; for (let i = some(loose * 9 * share); i > 0; i--) { const k = r(), o = (r() - .5) * 1.7, e = out * (2 + 5 * r()) * loose; this.snow.add(S.pos.x + S.f.x * o + t0.x * out * .25, S.pos.y + .05, S.pos.z + S.f.z * o + t0.z * out * .25, v.x * .62 + t0.x * e, v.y * .55 + 1.5 + (2 + 5.5 * k) * loose, v.z * .62 + t0.z * e, .22 + r() * .42, .55 + r() * .75, c.r, c.g, c.b, .8, 7.5, 2.8); }
      for (let i = some(n); i > 0; i--) { const o = (r() - .5) * 1.5, k = carve * (2 + r() * 5); this.snow.add(S.pos.x - S.f.x * o - t0.x * sd * -.15, S.pos.y + .07, S.pos.z - S.f.z * o - t0.z * sd * -.15, v.x * .55 + t0.x * sd * k * .8 + (r() - .5) * 2, v.y * .5 + 1 + carve * (1 + r() * 3.4), v.z * .55 + t0.z * sd * k * .8 + (r() - .5) * 2, .14 + r() * .3 + carve * .18, .35 + r() * (.5 + .5 * Math.min(1, carve)), c.r, c.g, c.b, .55 + .35 * Math.min(1, carve), 9, 2.4); }
    } else if (!R.gap) { R.gap = true; const q = R.track.pts[0]; if (q) R.track.push(...q.slice(0, 6), 0); }
    R.track.mesh.material.uniforms.near.value = this.grooved ? 23 : 0; R.track.write(false, false); // close by, the real groove is there instead
    const hot = S.boosting || S.super || (S.mode === 'air' && S.od > 0) ? 1 : S.mode === 'air' && S.airT > .3 ? .13 : S.mode === 'rail' ? .5 : 0;
    [1, -1].forEach((e, i) => { model.tip(e, t1); const T = R.tr[i]; T.push(t1.x, t1.y, t1.z, 0, .05 + hot * .035, 0, hot * (S.boosting && S.rule === 'press' ? .3 : .75)); T.write(true, true); });
    // Counted per second, not per picture: a fast screen would otherwise pile up two or three times the light
    const press = S.rule === 'press', per = n => { n *= dt * 60; return Math.floor(n) + (r() < n % 1 ? 1 : 0); }, fire = press ? .4 : 1;
    if (S.boosting && !S.super) for (let i = per(press ? isPlayer ? 7 : 4 : isPlayer ? 3 : 1); i > 0; i--) { const o = r() * (press ? 1.9 : 1); this.spark.add(S.pos.x - S.f.x * (.6 + o), S.pos.y + .1 + r() * .2, S.pos.z - S.f.z * (.6 + o), v.x * .6 + (r() - .5) * 3, v.y * .6 + r() * 2.5, v.z * .6 + (r() - .5) * 3, .22 + r() * .3, .2 + r() * .3, (S.det ? 1.4 : 3.2) * fire, (S.det ? 2.6 : press ? .85 : 1.1) * fire, (S.det ? 3.6 : press ? .12 : .25) * fire, press ? .7 : .9, -2, -.4); }
    if (S.boosting && !S.super && press) for (let i = per(isPlayer ? 7 : 4); i > 0; i--) { const o = r(), k = r(); this.snow.add(S.pos.x - S.f.x * (.7 + o), S.pos.y + .1 + r() * .16, S.pos.z - S.f.z * (.7 + o), v.x * .72 + (r() - .5) * 2.4, v.y * .7 + r() * 2.2, v.z * .72 + (r() - .5) * 2.4, .12 + r() * .24, .12 + r() * .24, 1.15, .34 + k * .3, .03 + k * .06, .8, -2, -.6); } // tongues of fire that keep their orange on white snow, where light alone only makes it whiter
    if (S.mode === 'rail') for (let i = per(isPlayer ? 4 : 1); i > 0; i--) this.spark.add(S.pos.x, S.pos.y - .08, S.pos.z, v.x * .5 + (r() - .5) * 5, v.y * .5 + r() * 4, v.z * .5 + (r() - .5) * 5, .04 + r() * .06, .25 + r() * .4, 5, 2.4, .8, 1, 14, -.5);
    if (S.mode === 'crash' && S.pos.y < M.ground(S.pos.x, S.pos.z, {}).h + .5) this.puff(S.pos, isPlayer ? 2 : 1, 2 + sp * .1, .5, v);
  }
  update(dt, cam, env, S, time, playing) {
    this.amb.copy(env.hemi.color).multiplyScalar(.34 * env.hemi.intensity / 1.4).add(t2Color.copy(env.sun.color).multiplyScalar(env.sun.intensity * .19)); const h = cam.userData.pxh || 800; const f = h / (2 * Math.tan(cam.fov * Math.PI / 360));
    this.amb.lerp(WHITE, .42 + env.night * .26); // coloured evenings, but the spray still reads as snow
    this.snow.mat.uniforms.h.value = this.spark.mat.uniforms.h.value = this.flakeM.uniforms.h.value = f; this.flakeM.uniforms.c.value.copy(this.amb).multiplyScalar(1.15);
    this.snow.mat.uniforms.night.value = env.night; this.snow.mat.uniforms.sun.value.copy(env.sun.position).sub(env.sun.target.position).normalize().transformDirection(cam.matrixWorldInverse);
    this.snow.step(dt); this.spark.step(dt); this.off.x += 1.6 * dt; this.off.y -= 2.4 * dt; const o = this.flakeM.uniforms.o.value; o.set(cam.position.x - this.off.x, cam.position.y - this.off.y, cam.position.z);
    this.flakeM.uniforms.k.value = lerp(.55, .9, env.night);
    this.streaks(dt, S, cam, playing);
    // Pickups near the rider only
    const s = S ? S.s : 0; let n = 0; this.py.setFromAxisAngle(t0.set(0, 1, 0), time * 1.7).multiply(KEG_TILT); this.keg = (this.keg || 0) - dt;
    const A = S && playing ? S.mode === 'air' ? S.arc : S.mode === 'ground' ? S.aimArc(90) : null : null; // the sparks over a ramp slide to where a perfect jump would take this rider
    for (const p of M.pickups) {
      if (p.s < s - (p.k ? 90 : 20)) continue; if (p.s > s + 320) break; if (S && playing && S.taken.has(p.i)) continue; let big = 1;
      if (p.k) { const own = p.k.hung, o = own ? S?.kegs?.k === p.k ? S.kegs.at[p.j] : p : A?.k === p.k ? A.at[p.j] : p, c = p.k.now ||= []; let q = c[p.j]; if (!q || !playing) q = c[p.j] = { x: p.x, y: p.y, z: p.z }; const f = own && o !== p ? 1 : 1 - Math.exp(-dt * (o === p ? 4 : S.mode === 'air' ? 16 : 9)); q.x += (o.x - q.x) * f; q.y += (o.y - q.y) * f; q.z += (o.z - q.z) * f; t0.set(q.x, q.y, q.z); big = own ? 1.6 : o === p ? 1.35 : 1.8; } else t0.set(p.x, p.y, p.z);
      t0.y += Math.sin(time * 3 + p.i) * .12; this.mx.compose(t0, this.py, t1.set(big, big, big)); this.pm.setMatrixAt(n++, this.mx);
    } if (n && this.keg < 0) { this.keg = .035; const i = Math.floor(this.r() * Math.min(n, 14)); this.pm.getMatrixAt(i, this.mx); t0.set(0, .98, 0).applyMatrix4(this.mx); this.spark.add(t0.x, t0.y, t0.z, (this.r() - .5) * 2.4, 1 + this.r() * 2, (this.r() - .5) * 2.4, .13 + this.r() * .1, .3, 6, 3.4, .9, 1, 5, -.4); } this.pm.count = n; this.pm.instanceMatrix.needsUpdate = true;
    const air = playing && S && S.mode === 'air' && !S.oob, m = this.shade; m.visible = air && S.airT > .12 && S.ttl > .04; this.blob.visible = !!(this.alwaysBlob && playing && S && !S.oob && !m.visible);
    if (m.visible) {
      const g = M.ground(S.landX, S.landZ, gg); M.normalAt(S.landX, S.landZ, g.ramp, t1); m.quaternion.setFromUnitVectors(t0.set(0, 0, 1), t1); m.position.set(S.landX, g.h + .1, S.landZ);
      const far = cam.position.distanceTo(m.position); m.scale.setScalar(clamp(far * .18, 1.5, 13)); m.material.opacity = clamp((S.airT - .12) * 6) * clamp(1.05 - S.ttl * .12, .8, 1); // the rider hangs in front of it for the camera, so it keeps the size on the screen that shows on both sides of them. It closes in and darkens towards the landing
    }
    this.blob.scale.setScalar(.55); if (this.blob.visible) { const g = M.ground(S.pos.x, S.pos.z, gg); M.normalAt(S.pos.x, S.pos.z, g.ramp, t1); this.blob.position.set(S.pos.x, g.h + .08, S.pos.z); this.blob.quaternion.setFromUnitVectors(t0.set(0, 0, 1), t1); this.blob.material.opacity = .38 * clamp(1.2 - (S.pos.y - g.h) / 22, .25, 1); }
  }
}
/** A round shadow with a soft edge. */
function shadeTexture() {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  for (const [t, a] of [[0, .74], [.4, .7], [.58, .56], [.76, .26], [.9, .07], [1, 0]]) g.addColorStop(t, `rgba(6,16,34,${a})`); x.fillStyle = g; x.fillRect(0, 0, N, N); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const WHITE = new THREE.Color(1, 1, 1), KEG_TILT = new THREE.Quaternion().setFromEuler(new THREE.Euler(.2, 0, .3));
/** The pickups: a little powder keg, glowing from inside, with a lit fuse. All its shading is painted on. */
function kegGeometry() {
  const P = [], C = [], I = [], N = 18, ring = (y, r, c, stave) => { const o = P.length / 3; for (let i = 0; i <= N; i++) { const a = i / N * TAU, k = (.8 + .28 * Math.cos(a - .7)) * (stave && i % 3 === 0 ? .55 : 1); P.push(Math.cos(a) * r, y, Math.sin(a) * r); C.push(c[0] * k, c[1] * k, c[2] * k); } return o; }, join = (a, b) => { for (let i = 0; i < N; i++) I.push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1); };
  const wood = [2.3, .4, .015], hot = [3.3, .85, .04], iron = [.16, .05, .03], R = y => .47 - .13 * (y / .62) ** 2, Y = [-.62, -.4, -.14, .14, .4, .62];
  for (let i = 0; i < 5; i++) join(ring(Y[i], R(Y[i]), i === 2 ? hot : wood, true), ring(Y[i + 1], R(Y[i + 1]), i === 2 ? hot : wood, true));
  for (const [a, b] of [[-.6, -.47], [-.23, -.13], [.13, .23], [.47, .6]]) join(ring(a, R(a) + .03, iron), ring(b, R(b) + .03, iron));
  for (const y of [-.58, .58]) { const o = ring(y, R(.62), [1.2, .3, .03]), m = P.length / 3; P.push(0, y, 0); C.push(.7, .16, .02); for (let i = 0; i < N; i++) y > 0 ? I.push(m, o + i + 1, o + i) : I.push(m, o + i, o + i + 1); }
  let last = -1; for (const [y, r, c] of [[.56, .06, [.5, .4, .3]], [.8, .05, [.9, .75, .55]], [.86, .14, [7, 4.4, 1.4]], [.98, .17, [8, 5.4, 2]], [1.12, .02, [7, 4, 1]]]) { const o = ring(y, r, c); if (last >= 0) join(last, o); last = o; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
const t2Color = new THREE.Color(), gg = {};

export class Avalanche {
  constructor(scene, mat) { const g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 + Math.sin(P.getX(i) * 7) * Math.cos(P.getZ(i) * 6 + P.getY(i) * 5) * .13; P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * k); } g.setAttribute('normal', P.clone()); g.normalizeNormals(); this.n = 150; this.m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#eef5ff', roughness: 1, flatShading: false }), this.n); this.m.frustumCulled = false; scene.add(this.m); const r = rng(8); this.k = Array.from({ length: this.n }, () => ({ u: r() * 2 - 1, d: r(), z: 1.6 + r() * 4.2, h: r(), w: r() * 9 })); this.mx = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); }
  update(s, t, fx) { this.s = s; const w = {}; this.k.forEach((k, i) => { const ph = (t * 1.5 + k.w) % 1, ss = s - k.d * 26 + ph * 4 - 1, W = M.widthAt(Math.max(ss, 1)) + 9, p = k.u * W; M.toWorld(ss, p, w); const y = M.terrain(Math.max(ss, 0), clamp(p, -W, W)) + k.h * (3 + k.d * 11) + Math.sin(ph * Math.PI) * 2.6; this.mx.compose(t0.set(w.x, y, w.z), this.q.setFromEuler(this.e.set(-t * 5 - k.w, k.w, 0)), t1.setScalar(k.z * (.85 + .3 * Math.sin(ph * Math.PI)))); this.m.setMatrixAt(i, this.mx); if (Math.random() < .09) fx.snow.add(w.x, y + k.z * .5, w.z, (Math.random() - .5) * 10, 3 + Math.random() * 6, -20 - Math.random() * 14, 3 + Math.random() * 4, 1 + Math.random(), fx.amb.r, fx.amb.g, fx.amb.b, .3, 2, 1.6); }); this.m.instanceMatrix.needsUpdate = true; }
  dispose() { this.m.removeFromParent(); }
}

export const FinalShader = {
  uniforms: { tDiffuse: { value: null }, blur: { value: 0 }, vig: { value: .24 }, tint: { value: new THREE.Vector3(1, 1, 1) }, flash: { value: 0 }, asp: { value: 1.6 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float blur,vig,flash,asp;uniform vec3 tint;
    void main(){vec2 d=u-vec2(.5,.46);float r=length(d*vec2(asp,1.));vec3 c=texture2D(tDiffuse,u).rgb;
      if(blur>.002){float k=blur*smoothstep(.18,.95,r);float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5);vec3 a=vec3(0.);for(int i=0;i<9;i++){float t=(float(i)+j)/9.;vec2 q=u-d*k*t;a+=vec3(texture2D(tDiffuse,q-d*k*.10).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,q+d*k*.10).b);}c=a/9.;}
      float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.12);c*=mix(vec3(1.),tint,.5);c*=1.-vig*smoothstep(.45,1.25,r);c=mix(c,vec3(1.),flash);gl_FragColor=vec4(c,1.);}`,
};
