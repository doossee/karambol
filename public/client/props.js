import * as THREE from 'three';
import { Batch, BOX, M } from './kit.js';
import { CLIP } from './crowd.js';

// Street objects: each is modelled once from simple shapes and drawn many times. Squares of the map far from the camera are skipped.
const V2 = l => l.map(p => new THREE.Vector2(...p));
export const lathe = (l, n = 16) => new THREE.LatheGeometry(V2(l), n);
// Things of the cities' own that are too small or too high up for their shadow to be noticed at speed.
const FLAT = new Set(['dormer', 'stack', 'door']);
// Names the cities use for things of the stock (see stock.js): model and look. null: this city means a thing of its own.
// pick: a stand with papers says so (see `shop` in prints.js).
const KNOWN = {
  any: { bike: ['bicycle', { wear: 4 }], bin: ['binring', { wear: 4 }], stall: ['books', { a: '#1b3d2b' }], planter: ['planter', { a: '#24352c' }], topiary: ['topiary', { a: '#c9bfa9' }], hydrant: ['hydrant', { a: '#8f1f1a' }], mailbox: ['mailbox', { a: '#1d3766' }], cart: ['cart', { a: '#c3c7c8', b: '#c8302a' }], parasol: ['parasol', { b: '#e2dccb' }], cone: ['cone', {}], grate: ['grate', {}] },
  paris: { bin: ['binring', { wear: 1 }], kiosk: ['kiosk', { pick: .01 }] }, newyork: { bin: ['binring', { wear: 2 }], planter: ['planter', { a: '#5a5f63' }], flag: ['wallflag', { turn: -Math.PI / 2 }] }, rio: { bin: ['binring', { wear: 8 }], kiosk: ['kiosk', { pick: .8 }] },
  tokyo: { pole: ['pole', { wear: 3 }] }, dubai: { tent: null, planter: ['planter', { a: '#b9ab90' }] }, samarkand: {},
};
export class Props {
  constructor(scene, mats, low, life, id) { Object.assign(this, { scene, mats, low, life, id, kinds: {}, cells: [] }); }
  // draw(b): b(material) gives a Batch to add shapes to. reach: metres at which it is still drawn.
  def(name, reach, draw, shadow = true) {
    const B = {};
    draw(k => B[k] ||= new Batch());
    this.ready(name, reach, Object.entries(B).map(([k, b]) => [b.mesh(null).geometry, k]), shadow);
  }
  // Ready geometry from a model file: [[geometry, material], ...].
  ready(name, reach, parts, shadow = true) {
    const box = new THREE.Box3();
    for (const [g] of parts) {
      g.computeBoundingBox();
      box.union(g.boundingBox);
    }
    this.kinds[name] = { reach, shadow, geo: parts, at: new Map(), top: box.max.y, foot: [box.min.x, box.max.x, box.min.z, box.max.z] };
  }
  // Takes a thing from the stock of models; false when only the city itself has it.
  lend(name, x, y, z, ry, s, col, sy) {
    const { stock, traffic } = this.life, own = KNOWN[this.id][name], [model, look] = own || KNOWN.any[name] || [name, {}];
    if (own === null)
      return false;
    // The barrier of the road stands where a railing at the kerb would be.
    if (name === 'guard')
      return true;
    if (name.startsWith('car-')) {
      traffic.park(x, y, z, ry, { a: col });
      return true;
    }
    if (!stock.has(model)) {
      const pose = !this.kinds[name] && name in CLIP;
      if (pose)
        this.life.person(name, x, y, z, ry);
      return pose;
    }
    const k = look.s || 1;
    // Newspaper boxes stand in threes, each in its own colour.
    for (const o of name === 'newsbox' ? [-.55, 0, .55] : [0]) {
      const a = o < 0 ? '#8f241c' : o > 0 ? '#c9921c' : col || look.a || '#1f4f8c';
      stock.put(model, x + Math.cos(ry) * o, y, z - Math.sin(ry) * o, ry + (look.turn || 0), { ...look, a, s: s * k, sy: sy * k });
    }
    return true;
  }
  put(name, x, y, z, ry = 0, s = 1, col = null, sy = s, sz = s) {
    if (this.lend(name, x, y, z, ry, s, col, sy))
      return;
    const K = this.kinds[name], C = Math.max(70, K.reach * .5), k = `${Math.floor(x / C)},${Math.floor(z / C)}`;
    if (!this.life.seen(x, y, z, K.top * sy))
      return;
    if (K.foot[1] - K.foot[0] < 8)
      this.life.room.take(x, z, ry, K.foot.map(v => v * s));
    (K.at.get(k) || K.at.set(k, []).get(k)).push([M(x, y, z, ry, s, sy, sz), col]);
  }
  build() {
    const c = new THREE.Color();
    for (const [name, K] of Object.entries(this.kinds))
      for (const list of K.at.values())
        for (const [geo, mat] of K.geo) {
          const o = new THREE.InstancedMesh(geo, this.mats[mat], list.length);
          list.forEach(([m, col], i) => {
            o.setMatrixAt(i, m);
            if (list.some(q => q[1]))
              o.setColorAt(i, c.set(mat.endsWith('paint') && col || '#fff'));
          });
          o.castShadow = K.shadow && !FLAT.has(name) && mat !== 'glow' && (!mat.startsWith('c-') || mat === 'c-paint');
          o.receiveShadow = true;
          o.computeBoundingSphere();
          this.scene.add(o);
          this.cells.push({ o, reach: K.reach * (this.low ? .55 : 1) + o.boundingSphere.radius, c: o.boundingSphere.center });
        }
  }
  update(p) {
    for (const c of this.cells)
      c.o.visible = Math.hypot(c.c.x - p.x, c.c.z - p.z) < c.reach;
  }
}

const box = (b, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) => b.add(BOX, M(x, y, z, ry, w, h, d, rx, rz), c);
const STONE = '#cfc6b4';
// front of every object looks along +z
export function streetKinds(P) {
  P.def('dormer', 420, b => {
    const s = b('plain'), z = '#7f868c';
    for (const x of [-.62, .62])
      box(s, STONE, x, 0, .1, .2, 1.75, .34);
    box(s, STONE, 0, 1.7, .1, 1.5, .2, .42);
    box(s, STONE, 0, 0, .12, 1.44, .12, .4);
    b('pane').add(BOX, M(0, .1, .05, 0, 1.1, 1.62, .1), '#1c2226');
    box(s, '#e9e4d6', 0, .1, .12, .07, 1.62, .06);
    box(s, '#e9e4d6', 0, .95, .12, 1.1, .05, .06);
    s.add(new THREE.CylinderGeometry(.78, .78, 1.5, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).rotateY(-Math.PI / 2), M(0, 1.88, -.6, Math.PI / 2, 1, .45, 1), z);
    for (const x of [-.68, .68])
      box(s, z, x, .1, -.72, .1, 1.8, 1.5);
  });
  P.def('stack', 420, b => {
    const p = b('plain');
    box(p, '#a88a72', 0, 0, 0, .8, 2.5, 1);
    box(p, '#c0b6a2', 0, 2.5, 0, .95, .16, 1.1);
    for (let k = -2; k < 3; k++)
      p.add(lathe([[.1, 0], [.085, .5], [.12, .54]], 7), M(0, 2.66, k * .19, 0, 1, 1 + (k & 1) * .3, 1), '#a4583a');
  });
  P.def('door', 240, b => {
    const p = b('plain'), c = b('paint'), S = new THREE.Shape();
    S.moveTo(-1.35, 0);
    S.lineTo(-1.35, 2.7);
    S.absarc(0, 2.7, 1.35, Math.PI, 0, true);
    S.lineTo(1.35, 0);
    c.add(new THREE.ShapeGeometry(S, 10), M(0, 0, .13), '#fff');
    const R = new THREE.Shape();
    R.moveTo(-1.75, 0);
    R.lineTo(-1.75, 4.6);
    R.lineTo(1.75, 4.6);
    R.lineTo(1.75, 0);
    R.lineTo(1.35, 0);
    R.lineTo(1.35, 2.7);
    R.absarc(0, 2.7, 1.35, 0, Math.PI, false);
    R.lineTo(-1.35, 0);
    p.add(new THREE.ExtrudeGeometry(R, { depth: .22, bevelEnabled: false, curveSegments: 10 }), M(), STONE);
    box(p, '#0c0d0d', 0, 0, .14, .04, 3.9, .02);
    for (const x of [-.68, .68])
      for (const y of [.35, 1.6])
        box(c, '#bbb', x, y, .13, .9, 1.0, .04);
    box(p, '#e3dac6', 0, 4.05, .1, .5, .6, .3);
    box(p, '#b99a4a', .2, 1.3, .16, .06, .14, .08);
  });
}
