// Sky, light, fog and far peaks. The mood follows the rider down: morning at the peak, sunset in the trees, night in town.
import * as THREE from 'three';
import { clamp, lerp, rng, noise } from './util.js';
import * as M from './mountain.js';

const { X, Z1, Z2 } = M;

const C = h => new THREE.Color(h);
const KEYS = [
  { s: 0, top: '#0a4db0', hor: '#8fc6ee', fog: '#a5cdec', sun: '#fff0d2', I: 3.9, hs: '#b9d8ff', hg: '#93a9c9', H: 1.15, az: -.9, el: .62, den: .0007, night: 0 },
  { s: X(2100), top: '#1259b8', hor: '#a6d0ee', fog: '#b4d3ea', sun: '#ffeccb', I: 3.8, hs: '#c0dbff', hg: '#9fb2cf', H: 1.15, az: -.85, el: .5, den: .0009, night: 0 },
  { s: Z1 - 150, top: '#3f7cc4', hor: '#f0dcc0', fog: '#e2d6cc', sun: '#ffe0ae', I: 2.9, hs: '#cfdff5', hg: '#b5b5c2', H: 1.6, az: -.8, el: .42, den: .0021, night: 0 },
  { s: X(3200), top: '#2c5fae', hor: '#ffbe7c', fog: '#eab48c', sun: '#ffba70', I: 3.6, hs: '#a9bfe8', hg: '#b48f86', H: 1.35, az: -.75, el: .34, den: .0011, night: 0 },
  { s: X(4900), top: '#27407f', hor: '#ff8a4c', fog: '#c4715c', sun: '#ff8038', I: 3.7, hs: '#7f92cc', hg: '#a0605a', H: 1.25, az: -.65, el: .19, den: .0013, night: .12 },
  { s: Z2 - 50, top: '#101c48', hor: '#c8564a', fog: '#4c3a58', sun: '#ff6a3c', I: 2.1, hs: '#5467a8', hg: '#553f58', H: 1.3, az: -.6, el: .1, den: .0018, night: .55 },
  { s: Z2 + 450, top: '#050d24', hor: '#1f4a78', fog: '#15304f', sun: '#a9c4ff', I: 1.35, hs: '#4468a6', hg: '#28405f', H: 1.55, az: .7, el: .7, den: .0017, night: 1 },
  { s: 99999, top: '#040a1e', hor: '#1b4470', fog: '#122a47', sun: '#a9c4ff', I: 1.35, hs: '#4468a6', hg: '#28405f', H: 1.55, az: .7, el: .75, den: .0016, night: 1 },
].map(mix);
function mix(k) { return { ...k, top: C(k.top), hor: C(k.hor), fog: C(k.fog), sun: C(k.sun), hs: C(k.hs), hg: C(k.hg) }; }
const own = new Map();
/** The light of the course being ridden. */
const keys = () => { const k = M.course.keys; if (!k) return KEYS; if (!own.has(k)) own.set(k, k.map(mix)); return own.get(k); };

export class Environment {
  constructor(scene) {
    this.scene = scene;
    this.fog = scene.fog = new THREE.FogExp2(0xffffff, .001);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.3);
    this.fill = new THREE.DirectionalLight(0xffffff, .5); // from the camera, keeps riders readable
    scene.add(this.sun, this.sun.target, this.hemi, this.fill, this.fill.target);
    this.dir = new THREE.Vector3(); this.night = 0;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(3200, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: C(0) }, hor: { value: C(0) }, fogc: { value: C(0) }, sunc: { value: C(0) }, dir: { value: this.dir }, night: { value: 0 }, time: { value: 0 }, aurora: { value: 1 } },
      vertexShader: 'varying vec3 v;void main(){v=normalize(position);vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 v;uniform vec3 top,hor,fogc,sunc,dir;uniform float night,time,aurora;
        float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
        float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=h(vec3(i,1.)),b=h(vec3(i+vec2(1,0),1.)),c=h(vec3(i+vec2(0,1),1.)),d=h(vec3(i+vec2(1,1),1.));return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
        float fb(vec2 p){return n2(p)*.55+n2(p*2.1+3.)*.28+n2(p*4.3+9.)*.17;}
        void main(){vec3 d=normalize(v);float y=max(d.y,0.);
          vec3 c=mix(hor,top,pow(smoothstep(0.,.75,y),.62));c=mix(fogc,c,smoothstep(-.02,.13,d.y));
          float s=max(dot(d,dir),0.);
          c+=sunc*(pow(s,6.)*.22+pow(s,48.)*.35)*(1.-night*.8);
          c+=sunc*smoothstep(mix(.9993,.9991,night),.9997,s)*mix(14.,3.,night);
          vec2 q=d.xz/(max(d.y,0.)+.16);float cl=smoothstep(.56,.95,fb(q*1.3+time*.006)*1.1)*smoothstep(.02,.22,d.y)*(1.-night*.75);
          c=mix(c,mix(hor*1.12+sunc*.12,vec3(1.),.25*(1.-night)),cl*.55);
          if(night>.6){vec3 g=floor(d*210.);float r=h(g);c+=vec3(.85,.93,1.)*step(.9972,r)*(.4+.6*h(g+3.))*smoothstep(.05,.4,d.y)*smoothstep(.6,1.,night)*(.7+.3*sin(time*2.+r*900.));
            float a=atan(d.x,-d.z);float w=sin(a*2.6+time*.05+sin(a*5.+time*.11)*.5);float band=exp(-pow((d.y-.36-w*.09)*6.,2.));
            float ray=.45+.55*n2(vec2(a*26.+time*.25,time*.12));c+=mix(vec3(.05,.95,.55),vec3(.1,.45,1.),smoothstep(.3,.55,d.y))*band*ray*.34*aurora*smoothstep(.65,1.,night);}
          gl_FragColor=vec4(c,1.);}`,
    }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; scene.add(this.sky);
    this.far = new THREE.Group(); this.layers = [];
    for (let l = 0; l < 3; l++) {
      const m = new THREE.Mesh(range(l), hazy());
      m.frustumCulled = false; m.renderOrder = -8 + (2 - l); this.layers.push(m); this.far.add(m);
    }
    scene.add(this.far);
  }
  shadows(size, ext) {
    const s = this.sun.shadow; this.sun.castShadow = size > 0; this.ext = ext; if (!size) return;
    if (s.map) { s.map.dispose(); s.map = null; }
    s.mapSize.set(size, size); s.camera.left = s.camera.bottom = -ext; s.camera.right = s.camera.top = ext; s.camera.near = 1; s.camera.far = 420; s.bias = -.0004; s.normalBias = .12; s.camera.updateProjectionMatrix();
  }
  /** Set the mood for course position s, with the light rig around `focus`. */
  update(s, focus, cam, time) {
    const KEYS = keys(); let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].s < s) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = clamp((s - a.s) / (b.s - a.s)), u = this.sky.material.uniforms, L = k => lerp(a[k], b[k], t);
    u.top.value.lerpColors(a.top, b.top, t); u.hor.value.lerpColors(a.hor, b.hor, t); u.fogc.value.lerpColors(a.fog, b.fog, t);
    this.sun.color.lerpColors(a.sun, b.sun, t); u.sunc.value.copy(this.sun.color);
    // The sun sets and the moon rises: dip the light while the direction swings over
    const swing = a.az * b.az < 0 ? Math.abs(t * 2 - 1) : 1; this.sun.intensity = L('I') * lerp(.25, 1, swing);
    this.hemi.color.lerpColors(a.hs, b.hs, t); this.hemi.groundColor.lerpColors(a.hg, b.hg, t); this.hemi.intensity = L('H');
    this.night = u.night.value = L('night'); u.time.value = time; u.aurora.value = M.course.city ? .3 : 1; // the city is brighter than the sky
    this.fog.color.copy(u.fogc.value); this.fog.density = L('den');
    const az = L('az'), el = L('el'); this.dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    const e = this.ext || 60, step = e / 512, fx = Math.round(focus.x / step) * step, fz = Math.round((focus.z - e * .45) / step) * step, fy = Math.round((focus.y - e * .14) / step) * step;
    this.sun.target.position.set(fx, fy, fz); this.sun.position.set(fx, fy, fz).addScaledVector(this.dir, 200);
    this.fill.position.copy(cam.position); this.fill.target.position.copy(focus); this.fill.intensity = lerp(.8, 1.1, this.night); this.fill.color.copy(this.hemi.color);
    this.sky.position.copy(cam.position); this.far.position.set(cam.position.x, cam.position.y - 240 + clamp(s / M.LENGTH) * 390, cam.position.z);
    for (let l = 0; l < 3; l++) this.layers[l].material.color.copy(this.hemi.color).lerp(this.sun.color, .45).multiplyScalar(lerp(.95, .2, this.night));
    for (let l = 0; l < 3; l++) { const U = this.layers[l].material.userData; U.fogc.value.copy(u.fogc.value).lerp(u.hor.value, .5); U.haze.value = [.1, .26, .44][l] + this.night * .1; }
  }
}
/** Far peaks fade into the horizon colour from the bottom up. */
function hazy() {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }); m.userData = { fogc: { value: C('#fff') }, haze: { value: .4 } };
  m.onBeforeCompile = s => { s.uniforms.fogc = m.userData.fogc; s.uniforms.haze = m.userData.haze; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=position.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;uniform vec3 fogc;uniform float haze;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,fogc,clamp(haze+(1.-smoothstep(-80.,260.,vH))*.7,0.,1.));'); };
  return m;
}
function range(l) {
  const R = [1500, 2100, 2800][l], H = [300, 520, 760][l], n = 220, pos = [], col = [], idx = []; const rnd = rng(9 + l);
  const off = rnd() * 99;
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, wrapN = f => (noise(Math.cos(a) * f + off, Math.sin(a) * f) + 1) / 2;
    const ridge = Math.pow(1 - Math.abs(wrapN(5) * 2 - 1), 1.3) * .62 + wrapN(17) * .26 + wrapN(48) * .12;
    const top = H * (.25 + ridge), x = Math.sin(a) * R, z = -Math.cos(a) * R;
    const lit = .72 + .5 * wrapN(70), rows = [[-900, 0], [top * .3, .12 * lit], [top * .68, .62 * lit], [top, 1.05]];
    rows.forEach(([y, c], k) => { const j = k === 1 || k === 2 ? (rnd() - .5) * 55 : 0; pos.push(x * (1 - k * .03) + j, y + j * .6, z * (1 - k * .03)); col.push(lerp(.3, 1, c), lerp(.42, 1, c), lerp(.6, 1.03, c)); });
    if (i < n) for (let k = 0; k < 3; k++) { const q = i * 4 + k; idx.push(q, q + 4, q + 1, q + 1, q + 4, q + 5); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
