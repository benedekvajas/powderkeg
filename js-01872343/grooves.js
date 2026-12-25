// What boards press into the snow: a picture from above of the ground around the player, red where it is pressed down and green where a
// rim is pushed up. It repeats every WINDOW metres and moves along with the player. The snow in scenery.js reads it.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';

const WINDOW = 64, MOST = 48;
/** For the snow: the picture, and where it holds (middle x and z, how far from there, 0 when off). */
export const groove = { map: { value: null }, at: { value: new THREE.Vector4(0, 0, WINDOW * .46, 0) } };
const wrap = x => ((x % WINDOW) + WINDOW) % WINDOW;

export class Grooves {
  constructor(size) {
    this.n = size; this.rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); this.fresh = true; this.last = new Map(); this.x = this.z = 0;
    // One stroke of a board: u along it, v across. Pressed in the middle, a rim at both edges
    const g = this.g = new THREE.BufferGeometry(), at = k => new THREE.BufferAttribute(new Float32Array(MOST * 4 * k), k).setUsage(THREE.DynamicDrawUsage), ix = []; for (let i = 0; i < MOST; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); g.setAttribute('position', at(3)); g.setAttribute('uv', at(2)); g.setIndex(ix);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'varying vec2 q;varying float d;void main(){q=uv;d=position.z;gl_Position=vec4(position.xy*2.-1.,0.,1.);}',
      fragmentShader: 'varying vec2 q;varying float d;void main(){float v=abs(q.y),u=min(q.x,1.-q.x),p=1.-smoothstep(.62,1.,v),r=smoothstep(.8,1.08,v)*(1.-smoothstep(1.12,1.6,v)),e=smoothstep(0.,.06,u);gl_FragColor=vec4(p*d*e,r*d*e,0.,1.);}' })); this.m.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.m); this.cam = new THREE.Camera(); groove.map.value = this.rt.texture;
  }
  clear() { this.fresh = true; this.last.clear(); }
  /** Moves the picture along and draws this moment's strokes. racers: [{ sim, model }] */
  update(R, racers, pos) {
    const was = R.getRenderTarget(), auto = R.autoClear, col = R.getClearColor(this.cc ||= new THREE.Color()), al = R.getClearAlpha(), rt = this.rt, N = this.n, k = N / WINDOW, dx = pos.x - this.x, dz = pos.z - this.z; let strokes = 0;
    if (Math.abs(dx) > WINDOW * .4 || Math.abs(dz) > WINDOW * .4) this.fresh = true;
    // What comes into view on the far side still shows the old place: wipe it first
    const wipe = []; if (this.fresh) { wipe.push([0, 0, N, N]); this.last.clear(); this.x = pos.x; this.z = pos.z; }
    else for (const [axis, d, c] of [[0, dx, this.x], [1, dz, this.z]]) {
      if (Math.abs(d) < .25) continue; const from = d > 0 ? c + WINDOW / 2 : c - WINDOW / 2 + d, a = Math.floor(wrap(from) * k), n = Math.ceil(Math.abs(d) * k) + 2; for (const s of [0, -N]) { const lo = Math.max(0, a + s), hi = Math.min(N, a + s + n); if (hi > lo) wipe.push(axis ? [0, lo, N, hi - lo] : [lo, 0, hi - lo, N]); } if (axis) this.z = pos.z; else this.x = pos.x;
    }
    this.fresh = false; const P = this.g.attributes.position, U = this.g.attributes.uv;
    for (const r of racers) {
      const S = r.sim, down = (S.mode === 'ground' || S.mode === 'crash') && !(S.oob > 0) && Math.max(Math.abs(S.pos.x - this.x), Math.abs(S.pos.z - this.z)) < WINDOW * .45; let L = this.last.get(r); if (!L) this.last.set(r, L = { x: 0, z: 0, on: false });
      if (down && L.on) {
        const ax = S.pos.x - L.x, az = S.pos.z - L.z, l = Math.hypot(ax, az); if (l < .02) continue;
        if (l < 5) {
          // A board across the slope sweeps a wide path, a straight one cuts a narrow groove
          const ux = ax / l, uz = az / l, f = Math.hypot(S.f.x, S.f.z) || 1, over = Math.abs(ux * S.f.z - uz * S.f.x) / f, w = lerp(.17, .75, clamp(over)) * (1 + .35 * (S.slide || 0) + .5 * (S.deep || 0)) * (S.mode === 'crash' ? 1.5 : 1), depth = clamp(.42 + .5 * Math.abs(S.lean || 0) + .3 * (S.deep || 0) + (S.landT < .12 ? .4 : 0)), W = w * 1.6, e = .1, x0 = wrap(L.x), z0 = wrap(L.z);
          for (const sx of [0, -WINDOW, WINDOW]) for (const sz of [0, -WINDOW, WINDOW]) {
            const X = x0 + sx, Z = z0 + sz, m = l + W + e; if (X < -m || X > WINDOW + m || Z < -m || Z > WINDOW + m || strokes >= MOST) continue; let j = strokes++ * 4;
            for (const [u, v] of [[0, -1], [1, -1], [0, 1], [1, 1]]) { const t = u ? l + e : -e; P.setXYZ(j, (X + ux * t - uz * v * W) / WINDOW, (Z + uz * t + ux * v * W) / WINDOW, depth); U.setXY(j++, u, v * 1.6); }
          }
        }
      }
      L.x = S.pos.x; L.z = S.pos.z; L.on = down;
    }
    if (wipe.length || strokes) {
      R.autoClear = false; R.setClearColor(0, 0); for (const [x, y, w, h] of wipe) { rt.scissor.set(x, y, w, h); rt.scissorTest = true; R.setRenderTarget(rt); R.clear(true, false, false); } rt.scissorTest = false;
      if (strokes) { this.g.setDrawRange(0, strokes * 6); P.needsUpdate = U.needsUpdate = true; R.setRenderTarget(rt); R.render(this.scene, this.cam); }
      R.setRenderTarget(was); R.setClearColor(col, al); R.autoClear = auto;
    }
    groove.at.value.set(this.x, this.z, WINDOW * .46, 1);
  }
  dispose() { this.rt.dispose(); this.g.dispose(); this.m.material.dispose(); groove.at.value.w = 0; groove.map.value = null; }
}
