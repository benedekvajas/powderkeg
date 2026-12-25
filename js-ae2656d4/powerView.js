// What the abilities look like on the mountain.
import * as THREE from 'three';
import * as M from './mountain.js';

const g = {}, up = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3();
export class PowerView {
  constructor(scene, lite) {
    const mat = lite ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial; this.scene = scene; this.all = new THREE.Group(); scene.add(this.all); this.balls = []; this.mines = []; this.shells = new Map();
    this.gBall = new THREE.IcosahedronGeometry(.42, 1); this.mBall = new mat({ color: '#f6fbff', emissive: '#5d7f9c', emissiveIntensity: .5 });
    this.gCore = new THREE.IcosahedronGeometry(.5, 1); this.mCore = new mat({ color: '#1b2330' }); this.gRing = new THREE.TorusGeometry(1.05, .14, 6, 28); this.gBeam = new THREE.CylinderGeometry(.13, .13, 6, 6);
    const glow = (c, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), transparent: true, opacity: o, depthWrite: false });
    this.mine = { them: [glow([2.6, .14, .05], 1), glow([2.4, .14, .05], .6)], me: [glow([.05, 2, 1.5], 1), glow([.05, 1.8, 1.4], .6)] };
    this.gPatch = new THREE.CircleGeometry(4.6, 30); this.mIce = new THREE.MeshBasicMaterial({ color: new THREE.Color(.35, 1.1, 1.5), transparent: true, opacity: .62, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5 }); this.mRim = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, .2, .1), side: THREE.DoubleSide, transparent: true, polygonOffset: true, polygonOffsetFactor: -7 }); this.gRim = new THREE.RingGeometry(4.45, 4.75, 40); this.patches = [];
    this.gPuff = new THREE.IcosahedronGeometry(1, 2); this.mPuff = new mat({ color: '#f2f8fd', emissive: '#7f9db5', emissiveIntensity: .45, transparent: true, opacity: .72, depthWrite: false });
    this.gLine = new THREE.CylinderGeometry(.07, .07, 1, 5); this.gLine.rotateX(Math.PI / 2); this.mLine = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, .3) }); this.lines = [];
    this.gShell = new THREE.IcosahedronGeometry(1.08, 4); // a bubble: clear in the middle, icy at the rim
    this.mShell = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 n,e;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normalize(position);e=-m.xyz;gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec3 n,e;void main(){float r=1.-min(abs(dot(normalize(n),normalize(e))),1.);gl_FragColor=vec4(.72,.93,1.,.3*pow(r,3.));}' });
    this.mark = new THREE.Mesh(new THREE.RingGeometry(1.5, 2, 36), new THREE.MeshBasicMaterial({ color: '#ff2f1f', transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6 })); this.mark.renderOrder = 4; this.mark.visible = false; this.all.add(this.mark);
    // Arrow over the rider the player's snowball will hit
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.beginPath(); x.moveTo(8, 12); x.lineTo(56, 12); x.lineTo(32, 54); x.closePath(); x.lineJoin = 'round'; x.lineWidth = 8; x.strokeStyle = '#0b1c26'; x.stroke(); x.fillStyle = '#ffd93b'; x.fill();
    this.lock = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, sizeAttenuation: false, toneMapped: false })); this.lock.scale.setScalar(.045); this.lock.renderOrder = 9; this.lock.visible = false; this.all.add(this.lock);
  }
  newBall() { const m = new THREE.Mesh(this.gBall, this.mBall); this.all.add(m); return m; }
  newMine() { const o = new THREE.Group(), core = new THREE.Mesh(this.gCore, this.mCore), ring = new THREE.Mesh(this.gRing, this.mine.them[0]), beam = new THREE.Mesh(this.gBeam, this.mine.them[1]); core.position.y = .35; ring.rotation.x = Math.PI / 2; ring.position.y = .3; beam.position.y = 3.3; o.add(core, ring, beam); o.userData = { ring, beam }; this.all.add(o); return o; }
  update(P, fx, time) {
    const pool = (have, want, make) => { while (have.length < want) have.push(make()); have.forEach((m, i) => { m.visible = i < want; }); };
    pool(this.balls, P.balls.length, () => this.newBall()); P.balls.forEach((b, i) => { const m = this.balls[i], c = fx.amb; m.position.copy(b.pos); m.rotation.set(time * 9, time * 7, 0); m.scale.setScalar(b.blast ? 1.35 : 1); for (let k = 0; k < 2; k++) fx.snow.add(b.pos.x, b.pos.y, b.pos.z, Math.random() - .5, Math.random(), Math.random() - .5, .45, .45, c.r, c.g, c.b, .6, 2, 1.4); });
    const hard = P.mines.filter(b => !b.kind || b.kind === 'mine'), soft = P.mines.filter(b => b.kind === 'ice' || b.kind === 'white');
    pool(this.patches, soft.length, () => { const o = new THREE.Group(), a = new THREE.Mesh(this.gPatch, this.mIce), b = new THREE.Mesh(this.gRim, this.mRim), c = new THREE.Group(); [[0, 0, 1.5, 2.6], [2.4, 1, 1.1, 2], [-2.3, .8, 1.2, 2.1], [1, -2.2, 1, 2], [-1.2, -2, 1.3, 1.9], [.4, 2.4, 1.6, 1.9]].forEach(([x, y, z, r]) => { const m = new THREE.Mesh(this.gPuff, this.mPuff); m.position.set(x, y, z); m.scale.setScalar(r); c.add(m); }); o.add(a, b, c); this.all.add(o); return o; });
    soft.forEach((b, i) => {
      const o = this.patches[i], ice = b.kind === 'ice', q = M.ground(b.x, b.z, g); M.normalAt(b.x, b.z, q.ramp, n); o.position.set(b.x, b.y + .16, b.z); o.quaternion.setFromUnitVectors(up, n); o.scale.setScalar(Math.min(1, b.t * 2.2) * Math.max(1, (b.R || 0) / (ice ? 4.6 : 4.8))); o.children[0].visible = ice; o.children[2].visible = !ice; if (!ice) o.children[2].children.forEach((m, k) => { m.rotation.z = time * .5 + k; m.position.z += Math.sin(time * 3 + k) * .004; }); o.children[1].visible = b.r !== P.me;
      if (!ice) for (let k = 0; k < 5; k++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * Math.max(4.4, (b.R || 0) - .4), c = fx.amb; fx.snow.add(b.x + Math.cos(a) * d, b.y + Math.random() * 2.4, b.z + Math.sin(a) * d, Math.cos(a) * .6, .5 + Math.random(), Math.sin(a) * .6, 1, 2.6, c.r, c.g, c.b, .55, .4, 1.3); }
    });
    pool(this.lines, P.hooks.length, () => { const m = new THREE.Mesh(this.gLine, this.mLine); this.all.add(m); return m; });
    P.hooks.forEach((h, i) => { const m = this.lines[i], a = h.r.view || h.r.sim.pos, b = h.to.view || h.to.sim.pos, k = Math.min(1, h.t / .14); m.position.copy(a).lerp(b, k / 2); m.position.y += 1; m.scale.set(1, 1, Math.max(.1, a.distanceTo(b) * k)); m.lookAt(b.x, b.y + 1, b.z); });
    pool(this.mines, hard.length, () => this.newMine()); hard.forEach((b, i) => { const m = this.mines[i], set = this.mine[b.r === P.me ? 'me' : 'them'], { ring, beam } = m.userData; ring.material = set[0]; beam.material = set[1]; const k = b.t < 1 ? .35 + b.t * .65 : 1 + Math.sin(time * 8) * .08; m.position.set(b.x, b.y, b.z); m.scale.setScalar(k); });
    for (const r of P.racers) { let m = this.shells.get(r); if (!m) { m = new THREE.Mesh(this.gShell, this.mShell); this.shells.set(r, m); this.all.add(m); } m.visible = !!r.sim.shell && r.model.group.visible && r.sim.oob <= 0; if (m.visible) { m.position.copy(r.view || r.sim.pos); m.position.y += .85; m.rotation.y = time * .7; } }
    const mine = P.balls.find(x => x.r === P.me), has = !P.me.done && ['ball', 'hook'].some(k => P.me.kit?.includes(k) && P.state(P.me.sim, k)), aim = mine ? mine.to : has ? P.target() : null;
    this.lock.visible = !!aim; if (aim) { this.lock.position.copy(aim.view || aim.sim.pos); this.lock.position.y += 2.5; this.lock.scale.setScalar(mine ? .06 + .012 * Math.sin(time * 18) : .045); }
    const b = P.balls.find(x => x.to === P.me); this.mark.visible = !!b;
    if (b) { const q = M.ground(b.aim.x, b.aim.z, g); M.normalAt(b.aim.x, b.aim.z, q.ramp, n); this.mark.position.set(b.aim.x, q.h + .14, b.aim.z); this.mark.quaternion.setFromUnitVectors(up, n); this.mark.scale.setScalar(1 + Math.max(0, b.T - b.t) * .8); }
  }
  dispose() { this.all.removeFromParent(); for (const k of [this.gPuff, this.mPuff, this.gPatch, this.gRim, this.gLine, this.mIce, this.mRim, this.mLine, this.gBall, this.gCore, this.gRing, this.gBeam, this.gShell, this.mark.geometry, this.lock.material.map, this.lock.material]) k.dispose(); }
}
