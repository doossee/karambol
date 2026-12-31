import * as THREE from 'three';
import { own } from './assets.js';
import { PHONE } from './phone.js';

export const M = (x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
export const seeded = s => () => {
  s |= 0;
  s = s + 0x6D2B79F5 | 0;
  let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

// Merges many small shapes into one mesh with vertex colours.
export class Batch {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
    this.i = [];
  }
  add(g, m, color = '#fff', uvs = null) {
    const base = this.p.length / 3;
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const U = g.attributes.uv;
    const v = new THREE.Vector3();
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const col = new THREE.Color(color);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m);
      this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.n.push(v.x, v.y, v.z);
      this.u.push((U ? U.getX(i) : 0) * (uvs ? uvs[0] : 1), (U ? U.getY(i) : 0) * (uvs ? uvs[1] : 1));
      this.c.push(col.r, col.g, col.b);
    }
    if (g.index)
      for (let i = 0; i < g.index.count; i++)
        this.i.push(base + g.index.getX(i));
    else
      for (let i = 0; i < P.count; i++)
        this.i.push(base + i);
    return this;
  }
  mesh(mat, shadow = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    if (PHONE)
      for (const k of 'pnuci')
        this[k] = [];
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = shadow;
    return m;
  }
}

export const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
export const CYL = new THREE.CylinderGeometry(1, 1, 1, 14).translate(0, 0.5, 0);
export const CONE = new THREE.ConeGeometry(1, 1, 10).translate(0, 0.5, 0);
export const BALL = new THREE.SphereGeometry(1, 20, 14);
export const DOME = new THREE.LatheGeometry([[0, 1.5], [0.12, 1.36], [0.5, 1.14], [0.88, 0.78], [1.04, 0.42], [1, 0.1], [0.94, 0]].reverse().map(p => new THREE.Vector2(...p)), 20);
export function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), k = PHONE && w * h >= 2 ** 20 ? .5 : 1;
  c.width = w * k;
  c.height = h * k;
  x.scale(k, k);
  draw(x, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat)
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return own(t);
}

// Power-up glyphs, drawn in a 100x100 box. Shared by the balls and the HUD.
export function glyph(x, k, color) {
  x.strokeStyle = x.fillStyle = color;
  x.lineWidth = 9;
  x.lineCap = x.lineJoin = 'round';
  const line = (...p) => {
    x.beginPath();
    p.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q));
    x.stroke();
  };
  const ring = (cx, cy, r, a = 0, b = 7) => {
    x.beginPath();
    x.arc(cx, cy, r, a, b);
    x.stroke();
  };
  const dot = (cx, cy, r) => {
    x.beginPath();
    x.arc(cx, cy, r, 0, 7);
    x.fill();
  };
  if (k === 0) {
    ring(50, 50, 27);
    dot(50, 50, 9);
    line([50, 10], [50, 24]);
    line([50, 76], [50, 90]);
    line([10, 50], [24, 50]);
    line([76, 50], [90, 50]);
  }
  if (k === 1) {
    for (const o of [30, 70]) {
      line([o, 84], [o, 48]);
      dot(o, 28, 14);
    }
  }
  if (k === 2) {
    dot(50, 50, 10);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      line([50 + Math.cos(a) * 23, 50 + Math.sin(a) * 23], [50 + Math.cos(a) * 40, 50 + Math.sin(a) * 40]);
    }
  }
  if (k === 3) {
    x.lineWidth = 15;
    x.lineCap = 'butt';
    line([28, 18], [28, 50]);
    line([72, 18], [72, 50]);
    ring(50, 50, 22, 0, Math.PI);
  }
  if (k === 4) {
    x.beginPath();
    x.ellipse(50, 56, 36, 21, 0, 0, 7);
    x.stroke();
    x.beginPath();
    x.ellipse(50, 60, 21, 10, 0, 0, 7);
    x.fill();
  }
  if (k === 5) {
    for (const o of [0, 25])
      line([26 + o, 22], [52 + o, 50], [26 + o, 78]);
  }
  if (k === 6) {
    x.beginPath();
    x.moveTo(50, 12);
    x.lineTo(82, 25);
    x.quadraticCurveTo(82, 68, 50, 88);
    x.quadraticCurveTo(18, 68, 18, 25);
    x.closePath();
    x.stroke();
  }
  if (k === 7) {
    x.lineWidth = 17;
    line([50, 22], [50, 78]);
    line([22, 50], [78, 50]);
  }
}

export const glyphURL = (k, color) => {
  const c = document.createElement('canvas');
  c.width = c.height = 100;
  glyph(c.getContext('2d'), k, color);
  return c.toDataURL();
};
