// Draws what a game mode puts on the piste: arches, gates, the keg and the beams of light that say "look there".
import * as THREE from 'three';
import * as M from './mountain.js';

const g = {}, at = new THREE.Vector3(), hot = (r, g2, b, o = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g2, b), transparent: o < 1, opacity: o, depthWrite: o === 1, side: THREE.DoubleSide });
function board(text, back, ink) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 112; const x = c.getContext('2d'); x.fillStyle = back; x.fillRect(0, 0, 1024, 112); x.fillStyle = ink; x.font = '78px "Dela Gothic One", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const i of [-340, 0, 340]) x.fillText(text, 512 + i, 60); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class ModeView {
  constructor(scene, lite) {
    const solid = lite ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial; this.all = new THREE.Group(); scene.add(this.all); this.pools = {}; this.junk = []; const keep = x => (this.junk.push(x), x);
    // An arch as wide as the piste, one unit from the middle to a post
    const post = keep(new THREE.CapsuleGeometry(.55, 8.4, 4, 10)), bar = keep(new THREE.BoxGeometry(2, 1.5, .7)), line = keep(new THREE.BoxGeometry(2, .22, .8)), foot = keep(new THREE.CircleGeometry(1, 4));
    const arch = (body, glow, map) => () => {
      const o = new THREE.Group(), sign = new THREE.Mesh(bar, map), a = [-1, 1].map(e => { const m = new THREE.Mesh(post, body); m.userData.e = e; m.position.y = 4.2; m.castShadow = true; return m; }), l = [7.7, 9.6].map(y => { const m = new THREE.Mesh(line, glow); m.position.y = y; return m; }); sign.position.y = 8.65; o.add(sign, ...a, ...l); o.userData = { a, wide: [sign, ...l] }; return o;
    };
    const on = keep(board('TIME', '#ff5a1f', '#fff4c8')), off = keep(board('TIME', '#3a4650', '#8fa3ad'));
    this.make = {
      arch: arch(keep(new solid({ color: '#ff6a2e', emissive: '#ff4b1f', emissiveIntensity: .7 })), keep(hot(4, 1.9, .3)), keep(new THREE.MeshBasicMaterial({ map: on, side: THREE.DoubleSide }))),
      archDone: arch(keep(new solid({ color: '#48545d' })), keep(hot(.2, .28, .32)), keep(new THREE.MeshBasicMaterial({ map: off, side: THREE.DoubleSide }))),
      beam: () => { const o = new THREE.Group(), m = new THREE.Mesh(this.gBeam, this.mBeam), tip = new THREE.Mesh(this.gTip, this.mTip); m.position.y = 15; tip.position.y = .3; o.add(m, tip); o.userData = { m, tip }; return o; },
      keg: () => this.barrel(solid, keep),
    };
    this.gBeam = keep(new THREE.CylinderGeometry(1, 1, 30, 14, 1, true)); this.gTip = keep(new THREE.ConeGeometry(.55, .9, 4)); this.gTip.rotateX(Math.PI); this.mTip = keep(hot(3.4, .8, .2));
    this.mBeam = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float h;void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float h;void main(){gl_FragColor=vec4(1.6,.45,.12,.42*pow(1.-h,1.5));}' }));
    // Gates: a red and a blue pair of poles, each with a cloth. Ridden ones turn green, missed ones grey
    const pole = keep(new THREE.CylinderGeometry(.075, .075, 3.6, 6)), cloth = keep(new THREE.PlaneGeometry(1.5, 1.1)); cloth.translate(-.75, 0, 0);
    const pair = (c, glow) => { const mp = keep(new solid({ color: c, emissive: c, emissiveIntensity: glow })), mc = keep(new solid({ color: c, emissive: c, emissiveIntensity: glow * .8, side: THREE.DoubleSide })); return () => { const o = new THREE.Group(), s = [-1, 1].map(e => { const p = new THREE.Group(), a = new THREE.Mesh(pole, mp), b = new THREE.Mesh(cloth, mc); a.position.y = 1.6; a.castShadow = true; b.position.y = 2.6; b.scale.x = e; p.add(a, b); o.add(p); return p; }); o.userData = { s }; return o; }; };
    Object.assign(this.make, { gateRight: pair('#ff2f2a', .9), gateLeft: pair('#1f7bff', 1.1), gateDone: pair('#22d69a', .45), gateMissed: pair('#5c666e', .1) });
  }
  barrel(solid, keep) {
    const o = new THREE.Group(), pts = Array.from({ length: 11 }, (_, i) => { const t = i / 10 * 2 - 1; return new THREE.Vector2(.42 - .1 * t * t, t * .52); });
    const wood = new THREE.Mesh(keep(new THREE.LatheGeometry([new THREE.Vector2(0, -.5), ...pts, new THREE.Vector2(0, .5)], 16)), keep(new solid({ color: '#a4552a', emissive: '#5a1f08', emissiveIntensity: .6 }))); o.add(wood);
    const iron = keep(new solid({ color: '#23262c' })), hoop = keep(new THREE.TorusGeometry(.4, .035, 6, 20)); for (const [y, s] of [[-.33, .98], [-.13, 1.05], [.13, 1.05], [.33, .98]]) { const m = new THREE.Mesh(hoop, iron); m.rotation.x = Math.PI / 2; m.position.y = y; m.scale.setScalar(s); o.add(m); }
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, .5, 0), new THREE.Vector3(0, .85, 0), new THREE.Vector3(.22, .95, 0)); o.add(new THREE.Mesh(keep(new THREE.TubeGeometry(curve, 8, .03, 5)), keep(new solid({ color: '#e8dcb6' }))));
    const spark = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(.12, 0)), keep(hot(6, 3, .6))); spark.position.set(.22, .95, 0); o.add(spark); o.userData = { spark }; return o;
  }
  update(run, fx, time) {
    const L = []; run.mode.show(L); const n = {};
    for (const t of L) {
      const pool = this.pools[t.k] ||= [], i = n[t.k] = (n[t.k] ?? -1) + 1; let o = pool[i]; if (!o) { o = pool[i] = this.make[t.k](); this.all.add(o); } o.visible = true;
      if (t.k === 'arch' || t.k === 'archDone') {
        if (o.userData.s === t.s) continue; o.userData.s = t.s; const W = M.widthAt(t.s) - .4; M.toWorld(t.s, 0, at); o.position.set(at.x, M.terrain(t.s, 0), at.z); o.rotation.y = -M.headAt(t.s);
        for (const m of o.userData.wide) m.scale.x = W; for (const m of o.userData.a) { m.position.x = m.userData.e * W; m.position.y = M.terrain(t.s, m.userData.e * W) - o.position.y + 4.2; }
      } else if (t.i !== undefined) {
        if (o.userData.i === t.i) continue; o.userData.i = t.i; o.userData.s.forEach((p, k) => { const q = M.toWorld(t.s, t.p + (k ? 1 : -1) * t.half, at); p.position.set(q.x, M.ground(q.x, q.z, g).h, q.z); p.rotation.y = -M.headAt(t.s); });
      } else {
        const p = t.who.view || t.who.sim.pos, near = t.who === run.me;
        if (t.k === 'keg') {
          const beat = 1 + .1 * Math.max(0, Math.sin(time * (t.hot ? 16 : 7))); o.position.set(p.x, p.y + 2.55 + .05 * Math.sin(time * 5), p.z); o.rotation.y = time * 1.6; o.scale.setScalar(beat * (near ? .85 : 1.15)); o.userData.spark.scale.setScalar(.8 + Math.random() * .7);
          const v = t.who.sim.vel, c = Math.cos(o.rotation.y) * .22, s = -Math.sin(o.rotation.y) * .22; for (let k = 0; k < (t.hot ? 3 : 1); k++) fx.spark.add(p.x + c, p.y + 3.5, p.z + s, v.x * .8 + (Math.random() - .5) * 4, v.y * .8 + 1.5 + Math.random() * 3, v.z * .8 + (Math.random() - .5) * 4, .07, .4, 4, 2, .5, 1);
        } else { o.position.set(p.x, p.y + t.up, p.z); o.userData.m.scale.set(t.r * .5, 1, t.r * .5); o.userData.tip.rotation.y = time * 2; o.userData.tip.position.y = .35 + Math.sin(time * 6) * .15; }
      }
    }
    for (const k in this.pools) this.pools[k].forEach((o, i) => { if (i > (n[k] ?? -1)) o.visible = false; });
  }
  dispose() { this.all.removeFromParent(); for (const x of this.junk) x.dispose(); }
}
