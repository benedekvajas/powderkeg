// Small coloured shapes, and a way to draw many of them at once.
import * as THREE from 'three';

export const col = h => new THREE.Color(h);
const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), eu = new THREE.Euler(), nm = new THREE.Matrix3();
export const mat = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => m4.compose(v.set(x, y, z), q.setFromEuler(eu.set(rx, ry, rz, 'YXZ')), sc.set(sx, sy, sz)).clone();

/** Collects many small coloured shapes into one draw call. */
export class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.parts = []; /* where each shape starts, for solid.js */ this.soft = false; /* true: riders go through what is added now, such as melted cheese */ }
  add(geo, m, color, shade) {
    const P = geo.attributes.position, N = geo.attributes.normal, base = this.p.length / 3; this.parts.push([base, this.i.length, this.soft]); nm.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      const ly = P.getY(i); v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); if (!(v.lengthSq() > .5)) v.set(0, 1, 0); this.n.push(v.x, v.y, v.z); // a direction of zero length turns into a black hole on screen
      const k = shade ? shade(v, ly) : 1; if (k.isColor) this.c.push(k.r, k.g, k.b); else this.c.push(color.r * k, color.g * k, color.b * k);
    }
    if (geo.index) for (const i of geo.index.array) this.i.push(base + i); else for (let i = 0; i < P.count; i++) this.i.push(base + i);
  }
  quad(a, b, c, d, color) {
    const base = this.p.length / 3; this.parts.push([base, this.i.length, this.soft]); const n = new THREE.Vector3().subVectors(c, a).cross(new THREE.Vector3().subVectors(d, b)).normalize(); if (!(n.lengthSq() > .5)) n.set(0, 1, 0); // from the diagonals, so two corners may be the same point
    for (const k of [a, b, c, d]) { this.p.push(k.x, k.y, k.z); this.n.push(n.x, n.y, n.z); this.c.push(color.r, color.g, color.b); }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  mesh(material) {
    if (!this.i.length) return null; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    return new THREE.Mesh(g, material);
  }
}
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 8), cyl6: new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), cone: new THREE.ConeGeometry(1, 1, 8), orb: new THREE.IcosahedronGeometry(1, 1), dia: new THREE.OctahedronGeometry(1, 0),
  prism: (() => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(0, .5); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); return g; })(),
};

