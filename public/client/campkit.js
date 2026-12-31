import * as THREE from 'three';
import { M, seeded } from './kit.js';
import { KIND } from './stuff.js';

// Things that only the camps beside the wild tracks need, made of the same corners as the shapes of street.glb: every corner has a
// substance, a colour and the share of sky light that reaches it. Front is +z, metres, 'dye' and 'paint' take the first paint of the
// copy, 'dye2' and 'paint2' the second.
const V = new THREE.Vector3(), N3 = new THREE.Matrix3(), C = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), { sin, cos, abs, max, min, PI, hypot, round } = Math;
const CUBE = new THREE.BoxGeometry(1, 1, 1);
const PRINT = { shop: 18, side: 19, banner: 20 };

class Form {
  constructor() {
    Object.assign(this, { p: [], n: [], c: [], k: [], u: [], i: [] });
  }
  // shade: share of the sky seen; near the ground, which hats never are, and on the underside it is less anyway.
  add(g, m, what, tone = '#fff', { shade = 1, cell = 0 } = {}) {
    const { position: P, normal: Q, uv: U } = g.attributes, base = this.p.length / 3, c = C.set(tone).toArray().map(v => round(Math.sqrt(v) * 255));
    N3.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      V.fromBufferAttribute(P, i).applyMatrix4(m);
      const low = this.worn ? 1 : 1 - .5 * Math.exp(-max(0, V.y) / .28);
      this.p.push(V.x, V.y, V.z);
      V.fromBufferAttribute(Q, i).applyMatrix3(N3).normalize();
      this.n.push(round(V.x * 127), round(V.y * 127), round(V.z * 127), 0);
      this.c.push(...c, round(255 * shade * low * (V.y < -.5 ? .55 : 1)));
      this.k.push(KIND[what], 0, cell, 0);
      this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    if (g.index)
      for (const v of g.index.array)
        this.i.push(base + v);
    else
      for (let i = 0; i < P.count; i++)
        this.i.push(base + i);
    return this;
  }
  // A box around a point.
  box(x, y, z, w, h, d, what, tone, o = {}) {
    return this.add(CUBE, M(x, y, z, o.ry || 0, w, h, d, o.rx || 0, o.rz || 0), what, tone, o);
  }
  // A round bar from a to b.
  rod(a, b, r, what, tone, sides = 5, o) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length();
    const turn = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
    const g = new THREE.CylinderGeometry(r, r, l, sides, 1, r < .04);
    return this.add(g, new THREE.Matrix4().compose(A.addScaledVector(d, .5), turn, new THREE.Vector3(1, 1, 1)), what, tone, o);
  }
  // A cloth or a panel: at(u, v) gives its points, u to the right and v upwards as seen from the front.
  sheet(nu, nv, at, what, tone, o) {
    const g = new THREE.PlaneGeometry(1, 1, nu, nv), P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++)
      P.setXYZ(i, ...at(U.getX(i), U.getY(i)));
    g.computeVertexNormals();
    return this.add(g, new THREE.Matrix4(), what, tone, o);
  }
  // An outline of points [z, y] as wide as w, its middle at x.
  slab(points, x, w, what, tone, o) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(p[0], p[1]))), { depth: w, bevelEnabled: false });
    return this.add(g.translate(0, 0, -w / 2), new THREE.Matrix4().makeRotationY(-PI / 2).setPosition(x, 0, 0), what, tone, o);
  }
  wheel(x, y, z, r, w, rim, sides = 14) {
    const side = new THREE.CylinderGeometry(1, 1, 1, sides).rotateZ(PI / 2);
    this.add(side, M(x, y, z, 0, w, r, r), 'rubber', '#17181a');
    return this.add(side, M(x, y, z, 0, w + .03, r * .56, r * .56), 'satin', rim);
  }
  done() {
    const g = new THREE.BufferGeometry(), foot = [9, -9, 9, -9];
    let top = 0;
    for (let i = 0; i < this.p.length; i += 3) {
      const [x, y, z] = this.p.slice(i, i + 3);
      top = max(top, y);
      if (y < 1.9) {
        foot[0] = min(foot[0], x);
        foot[1] = max(foot[1], x);
        foot[2] = min(foot[2], z);
        foot[3] = max(foot[3], z);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Int8BufferAttribute(this.n, 4, true));
    g.setAttribute('color', new THREE.Uint8BufferAttribute(this.c, 4, true));
    g.setAttribute('kind', new THREE.Uint8BufferAttribute(this.k, 4));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i);
    g.userData = { top, foot };
    return g;
  }
}

const both = f => [-1, 1].forEach(f);
// A corner rounded in three steps, for outlines of bodies.
const round3 = (z, y, r, from) => [0, 1, 2, 3].map(k => from + k * PI / 6).map(a => [z + r * cos(a), y + r * sin(a)]);
const hull = (z0, z1, y0, y1, r) => [...round3(z1 - r, y0 + r * .4, r * .4, -PI / 2), ...round3(z1 - r, y1 - r, r, 0), ...round3(z0 + r, y1 - r, r, PI / 2), ...round3(z0 + r, y0 + r * .4, r * .4, PI)];

const BUILD = {
  // Hats are put on heads that keep still; the brim lies at their origin.
  hat(f, far) {
    f.worn = true;
    const g = new THREE.LatheGeometry([[.20, .01], [.105, 0], [.095, .07], [.075, .118], [.02, .104]].map(p => new THREE.Vector2(...p)), far ? 6 : 9), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), r = hypot(x, z);
      P.setXYZ(i, x * (r > .15 ? .88 : .92), P.getY(i) + (r > .15 ? .055 * (x / r) ** 2 - .02 * (z / r) ** 2 : 0), z * 1.1);
    }
    g.computeVertexNormals();
    f.add(g, M(), 'dye', '#fff');
    if (!far)
      f.add(new THREE.CylinderGeometry(.095, .1, .022, 9, 1, true), M(0, .018, 0, 0, .94, 1, 1.12), 'satin', '#2a1c14');
  },
  felt(f, far) {
    f.worn = true;
    const g = new THREE.LatheGeometry([[.145, -.012], [.10, 0], [.088, .085], [.05, .135], [.0, .12]].map(p => new THREE.Vector2(...p)), far ? 6 : 9);
    f.add(g, M(0, 0, 0, 0, .94, 1, 1.1), 'dye', '#fff');
    if (far)
      return;
    f.add(new THREE.CylinderGeometry(.097, .102, .02, 9, 1, true), M(0, .016, 0, 0, .94, 1, 1.12), 'satin', '#c9b98a');
    f.rod([.09, .02, -.02], [.10, .20, -.07], .008, 'satin', '#e8e2d2', 3);
  },
  // A folding chair for camping; its seat has the height of a sitting figure.
  seat(f, far) {
    f.sheet(far ? 1 : 4, far ? 1 : 2, (u, v) => [(u - .5) * .5, .425 - .035 * sin(PI * u), .23 - .44 * v], 'dye', '#fff', { shade: .9 });
    f.sheet(far ? 1 : 4, far ? 1 : 2, (u, v) => [(u - .5) * .5, .42 + .5 * v, -.215 - .13 * v - .035 * sin(PI * u)], 'dye', '#fff');
    if (far)
      return;
    both(x => {
      f.rod([x * .25, 0, .25], [x * -.25, .42, .23], .011, 'steel', '#8d9296', 4).rod([x * .25, 0, -.24], [x * -.25, .42, -.21], .011, 'steel', '#8d9296', 4);
      f.rod([x * .26, .0, .25], [x * .26, .42, -.21], .011, 'steel', '#8d9296', 4).rod([x * .26, .0, -.24], [x * .26, .62, .22], .011, 'steel', '#8d9296', 4);
      f.rod([x * .26, .36, -.20], [x * .25, .93, -.35], .011, 'steel', '#8d9296', 4).box(x * .27, .63, -.02, .055, .014, .5, 'satin', '#1c1e21');
    });
  },
  // A sheet on poles, hanging between them, with its ropes.
  tarp(f, far) {
    const h = (u, v) => 2.55 - .5 * v - .11 * 4 * u * (1 - u) - .11 * 4 * v * (1 - v) + .10 * abs(cos(PI * u * 2));
    f.sheet(far ? 3 : 12, far ? 2 : 6, (u, v) => [(u - .5) * 6.2, h(u, v), (.5 - v) * 4.4], 'dye', '#fff', { shade: .95 });
    for (const [u, v] of [[0, 0], [.5, 0], [1, 0], [0, 1], [.5, 1], [1, 1]]) {
      const x = (u - .5) * 6.2, z = (.5 - v) * 4.4, y = h(u, v);
      f.rod([x, -.2, z], [x, y + .06, z], .024, 'steel', '#a8adb0', far ? 3 : 6);
      if (!far)
        f.rod([x, y, z], [x + (u - .5) * 2.2, 0, z + (.5 - v) * 2.6], .007, 'cloth', '#d8d2c0', 3);
    }
  },
  dome(f, far) {
    const at = grow => (u, v) => {
      const a = -u * 2 * PI, e = v * PI / 2, r = cos(e) ** .8 * grow;
      return [1.25 * cos(a) * r, 1.3 * sin(e) ** .9 * grow, 1.45 * sin(a) * r];
    };
    f.sheet(far ? 6 : 14, far ? 2 : 6, at(1), 'dye', '#fff');
    if (far)
      return;
    for (const k of [0, 1])
      for (let i = 0; i < 9; i++) {
        const p = q => {
          const a = q / 9 * PI, x = cos(a) * 1.27, l = k ? PI / 4 : -PI / 4;
          return [x * cos(l), 1.31 * sin(a) ** .9, x * 1.15 * sin(l)];
        };
        f.rod(p(i), p(i + 1), .014, 'satin', '#2a2d31', 3);
      }
    // The open door and the bag in front of it.
    f.sheet(4, 4, (u, v) => {
      const w = .52 * (1 - v * v * .8), x = (u - .5) * 2 * w, y = .06 + v * .86, e = Math.asin(min(1, (y / 1.33) ** 1.11));
      return [x, y, 1.45 * Math.sqrt(max(0, 1 - (x / 1.25) ** 2)) * cos(e) ** .8 + .03];
    }, 'cloth', '#17181a', { shade: .5 });
    f.box(.95, .14, 1.75, .5, .28, .3, 'cloth', '#3f4a3a', { ry: .4 });
  },
  caravan(f, far) {
    f.slab(hull(-2.45, 2.45, .48, 2.56, .42), 0, 2.12, 'paint', '#fff');
    both(x => {
      f.box(x * 1.07, 1.02, 0, .02, .2, 4.7, 'paint2', '#fff');
      f.wheel(x * .98, .33, -.15, .33, .2, '#b9bdc0', far ? 8 : 14);
      if (far) {
        f.box(x * 1.07, 1.72, .1, .03, .55, 3.4, 'pane', '#0d1013');
        return;
      }
      f.box(x * 1.065, .62, -.15, .02, .3, .95, 'matte', '#1a1b1d');
      for (const [z, w] of [[1.55, .95], [-1.5, 1.0], ...(x < 0 ? [[.0, .8]] : [])]) {
        f.box(x * 1.065, 1.72, z, .03, .62, w + .1, 'satin', '#e8e8e4');
        f.box(x * 1.075, 1.72, z, .03, .52, w, 'pane', '#0d1013');
      }
      f.box(x * 1.0, .24, 2.2, .05, .5, .05, 'steel', '#8d9296').box(x * 1.0, .24, -2.2, .05, .5, .05, 'steel', '#8d9296');
      f.box(x * .8, .86, -2.46, .22, .12, .04, 'red', '#a01812');
    });
    f.box(0, 1.78, 2.44, 1.5, .55, .05, 'pane', '#0d1013', { rx: -.05 });
    if (far)
      return;
    f.box(1.07, 1.42, .1, .03, 1.72, .66, 'satin', '#d2d3cf').box(1.09, 1.72, .1, .03, .5, .44, 'pane', '#0d1013').box(1.12, 1.35, .36, .04, .03, .12, 'chrome', '#fff');
    f.box(1.25, .3, .1, .36, .06, .6, 'steel', '#7d8286').box(0, 1.55, -2.46, 1.2, .5, .05, 'pane', '#0d1013');
    f.box(0, 2.6, .5, .7, .12, .7, 'satin', '#d9dad6').box(-.5, 2.58, -1.2, .4, .09, .4, 'satin', '#d9dad6');
    f.rod([.5, .5, 2.3], [0, .5, 3.5], .04, 'iron', '#3a3d40').rod([-.5, .5, 2.3], [0, .5, 3.5], .04, 'iron', '#3a3d40').rod([.0, .0, 3.3], [.0, .75, 3.3], .035, 'steel', '#8d9296');
    f.box(0, .72, 2.7, .75, .4, .42, 'satin', '#e4e4df');
  },
  // The roof that a caravan or a truck lets out to its side: hangs on the right wall, x from 0 outwards.
  awning(f, far) {
    f.sheet(far ? 1 : 3, far ? 2 : 8, (u, v) => [2.6 * u, 2.38 - .38 * u - .07 * sin(PI * u) - .03 * abs(sin(PI * v * 4)), (.5 - v) * 4.2], 'dye', '#fff', { shade: .95 });
    f.sheet(1, far ? 2 : 14, (u, v) => [2.6, 2.0 - .2 * u * (.8 + .2 * abs(cos(PI * v * 7))), (v - .5) * 4.2], 'dye2', '#fff');
    both(z => f.rod([2.55, -.2, z * 2.05], [2.55, 2.0, z * 2.05], .022, 'steel', '#b2b6b9', far ? 3 : 6));
  },
  // Tools of a team.
  drawers(f, far) {
    f.box(0, .56, 0, .74, .82, .46, 'paint', '#fff');
    if (far)
      return;
    for (let k = 0; k < 5; k++)
      f.box(0, .27 + k * .155, .235, .68, .135, .02, 'paint', '#d8d8d8').box(0, .30 + k * .155, .252, .56, .02, .02, 'chrome', '#fff');
    f.box(0, .985, 0, .78, .03, .5, 'rubber', '#1b1c1e').box(-.2, 1.04, .05, .3, .07, .12, 'steel', '#9da2a6').box(.18, 1.03, -.06, .1, .05, .26, 'satin', '#c23a1c', { ry: .5 });
    both(x => both(z => f.wheel(x * .3, .07, z * .17, .07, .04, '#8d9296', 7)));
  },
  // Racing tyres on a rack, four and four.
  wheels(f, far) {
    for (let r = 0; r < 2; r++)
      for (let k = 0; k < 4; k++)
        f.wheel((k - 1.5) * .34, .36 + r * .70, 0, .33, .26, ['#d8d9d6', '#c99a2a'][r], far ? 7 : 16);
    both(z => {
      for (const y of [.06, .76])
        f.rod([-.8, y, z * .2], [.8, y, z * .2], .02, 'steel', '#9da2a6', 4);
    });
    both(x => both(z => f.rod([x * .78, 0, z * .22], [x * .78, 1.45, z * .22], .022, 'steel', '#9da2a6', 4)));
  },
  jack(f) {
    f.box(0, .12, 0, .34, .1, .72, 'paint', '#fff').box(0, .22, .24, .16, .1, .16, 'steel', '#8d9296').rod([0, .16, -.34], [0, .95, -1.0], .018, 'steel', '#9da2a6');
    both(x => f.wheel(x * .19, .06, .3, .06, .04, '#55595c', 8).wheel(x * .19, .07, -.3, .07, .04, '#55595c', 8));
  },
  can(f) {
    f.box(0, .2, 0, .17, .36, .32, 'paint', '#fff').box(0, .41, 0, .05, .05, .22, 'satin', '#17181a').rod([0, .38, .1], [0, .47, .15], .025, 'satin', '#d9b52c');
  },
  cooler(f, far) {
    f.box(0, .17, 0, .62, .32, .38, 'paint', '#fff').box(0, .355, 0, .65, .06, .41, 'satin', '#e9e9e4');
    if (!far)
      f.rod([-.31, .37, .1], [.31, .37, .1], .012, 'satin', '#e9e9e4', 4);
  },
  grill(f, far) {
    f.add(new THREE.SphereGeometry(.3, far ? 6 : 12, far ? 3 : 6, 0, PI * 2, PI / 2, PI / 2), M(0, .82, 0), 'gloss', '#17181a');
    f.add(new THREE.CylinderGeometry(.3, .3, .02, far ? 6 : 14), M(0, .84, 0), 'iron', '#3a3c3e');
    for (let k = 0; k < 3; k++)
      f.rod([.16 * cos(k * 2.1), .6, .16 * sin(k * 2.1)], [.32 * cos(k * 2.1), 0, .32 * sin(k * 2.1)], .013, 'steel', '#9da2a6', 4);
    if (!far)
      for (let k = 0; k < 5; k++)
        f.box(-.14 + k * .07, .87, .05 * (k % 2 ? 1 : -1), .045, .035, .15, 'satin', '#6a2c16');
  },
  // A folding table with two benches.
  benches(f, far) {
    f.box(0, .75, 0, 2.2, .04, .5, 'wood', '#b5742e');
    both(z => f.box(0, .46, z * .62, 2.2, .04, .25, 'wood', '#b5742e'));
    if (far)
      return;
    both(x => {
      f.rod([x * .8, 0, .2], [x * .8, .74, .2], .014, 'satin', '#2c4a3a', 4).rod([x * .8, 0, -.2], [x * .8, .74, -.2], .014, 'satin', '#2c4a3a', 4).rod([x * .8, .1, -.2], [x * .8, .1, .2], .012, 'satin', '#2c4a3a', 4);
      both(z => f.rod([x * .8, 0, z * .62 + .1], [x * .8, .45, z * .62 + .1], .013, 'satin', '#2c4a3a', 4).rod([x * .8, 0, z * .62 - .1], [x * .8, .45, z * .62 - .1], .013, 'satin', '#2c4a3a', 4));
    });
    for (const [x, z, h, c] of [[-.7, .1, .19, '#c98f1e'], [-.2, -.12, .19, '#c98f1e'], [.35, .12, .10, '#e6e2d6'], [.8, -.05, .19, '#c98f1e']])
      f.add(new THREE.CylinderGeometry(.036, .034, h, 7), M(x, .77 + h / 2, z), 'gloss', c);
  },
  bale(f, far) {
    f.box(0, .22, 0, .95, .43, .48, 'cloth', '#a98a45');
    if (far)
      return;
    both(x => f.box(x * .22, .22, 0, .02, .44, .49, 'cloth', '#6e5a2c'));
    // Straw that sticks out.
    const r = seeded(7);
    for (let k = 0; k < 16; k++)
      f.box((r() - .5) * .9, .43 * r() + .02, .24 * (r() < .5 ? 1 : -1), .012, .012, .12, 'cloth', '#c9a95c', { ry: r() * 2, rx: r() * 2 - 1 });
  },
  // Small flags on a rope ten metres long, hanging between two poles.
  bunting(f, far) {
    const y = u => 3.3 - .75 * 4 * u * (1 - u), n = far ? 10 : 22, T = ['#b8391f', '#e6e1d2', '#c9921e', '#1d2126', '#2a5a8a'];
    both(x => f.rod([x * 5, -.3, 0], [x * 5, 3.4, 0], .03, 'satin', '#d9d9d4', far ? 3 : 6));
    for (let k = 0; k < n; k++) {
      const a = k / n, b = (k + 1) / n, X = (a + b) / 2 * 10 - 5, Y = y((a + b) / 2), w = far ? .36 : .15, t = .06 * sin(k * 2.3);
      if (!far)
        f.rod([a * 10 - 5, y(a), 0], [b * 10 - 5, y(b), 0], .007, 'cloth', '#d8d2c0', 3);
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([X - w, Y, 0, X, Y - .34, t, X + w, Y, 0], 3));
      g.computeVertexNormals();
      f.add(g, M(), 'cloth', T[k % 5]);
    }
  },
  // Feet for a terrace or a stand on low ground: posts with braces under a floor at y = 0.
  props(f, far) {
    for (const x of [-1.2, 0, 1.2])
      for (const z of [-.08, -1.86]) {
        f.rod([x, -1.6, z], [x, .05, z], .03, 'steel', '#8f9599', far ? 3 : 5);
        if (!far && x < 1)
          f.rod([x, -.95, z], [x + 1.2, -.04, z], .02, 'steel', '#8f9599', 4);
      }
    f.box(0, -.03, -.97, 2.5, .08, 1.9, 'wood', '#6b5a44', { shade: .6 });
  },
  tractor(f, far) {
    const n = far ? 9 : 20;
    both(x => {
      f.wheel(x * .74, .78, -.75, .78, .42, '#d9d4c2', n).wheel(x * .68, .46, 1.3, .46, .26, '#d9d4c2', far ? 7 : 14);
      // Mudguards follow the wheel from the front to the back.
      f.sheet(1, far ? 3 : 8, (u, v) => [x * (.52 + (x > 0 ? u : 1 - u) * .48), .78 + .90 * sin(.35 + v * 2.3), -.75 + .90 * cos(.35 + v * 2.3)], 'paint', '#fff');
      if (far)
        return;
      for (let k = 0; k < 15; k++) {
        const a = k / 15 * 2 * PI;
        both(q => f.add(CUBE, M(0, .78, -.75, 0, 1, 1, 1, a).multiply(M(x * .74 + q * .1, .79, q * .05, q * x * .5, .24, .05, .06)), 'rubber', '#1b1c1e'));
      }
      f.box(x * .2, 1.12, 1.86, .13, .13, .05, 'white', '#f2efe2').rod([x * .6, 1.05, -.05], [x * .58, 2.42, .05], .03, 'paint2', '#fff').rod([x * .6, 1.5, -1.25], [x * .58, 2.42, -1.15], .03, 'paint2', '#fff');
      f.sheet(1, 1, (u, v) => [x * .6, 1.45 + .95 * v, .0 - 1.2 * u], 'glass', '#fff');
      f.box(x * .5, .62, .1, .28, .05, .4, 'iron', '#3a3c3e');
    });
    f.box(0, .72, .45, .42, .38, 2.5, 'iron', '#2a2c2e').slab([[.05, .86], [1.82, .86], [1.84, 1.28], [1.7, 1.38], [.05, 1.5]], 0, .62, 'paint', '#fff');
    f.box(0, 1.1, 1.84, .5, .36, .03, 'matte', '#141517').box(0, 2.47, -.55, 1.38, .1, 1.5, 'paint2', '#fff').box(0, 1.0, -.55, 1.0, .12, 1.0, 'iron', '#2a2c2e');
    if (far)
      return;
    for (let k = 0; k < 4; k++)
      both(x => f.box(x * .315, 1.0 + k * .08, 1.2, .01, .035, .7, 'matte', '#141517'));
    f.sheet(1, 1, (u, v) => [(u - .5) * 1.16, 1.5 + .9 * v, .04], 'glass', '#fff').sheet(1, 1, (u, v) => [(u - .5) * 1.16, 1.5 + .9 * v, -1.2], 'glass', '#fff');
    f.box(0, 1.24, -.72, .5, .12, .46, 'matte', '#1c1d1f').box(0, 1.5, -.95, .5, .5, .1, 'matte', '#1c1d1f', { rx: -.12 });
    f.add(new THREE.TorusGeometry(.19, .017, 4, 14), M(0, 1.52, -.18, 0, 1, 1, 1, -1.0), 'matte', '#141517').rod([0, 1.3, .1], [0, 1.52, -.18], .02, 'iron', '#2a2c2e');
    f.rod([.24, 1.4, .95], [.24, 2.3, .95], .036, 'iron', '#4a4440', 7).rod([.24, 2.3, .95], [.24, 2.38, .86], .036, 'iron', '#4a4440', 7);
    f.add(new THREE.CylinderGeometry(.06, .07, .13, 8), M(.45, 2.58, -.9), 'amber', '#e08a12').box(0, .55, -1.55, .3, .08, .5, 'iron', '#2a2c2e');
  },
  // A flat wagon with bales along both sides; people sit on them at the height of its floor and a bale.
  wagon(f, far) {
    f.box(0, .92, 0, 2.05, .12, 4.5, 'wood', '#7a5f3e').box(0, .78, 0, .9, .16, 4.2, 'iron', '#6b3322');
    both(x => {
      f.box(x * 1.03, 1.02, 0, .05, .14, 4.5, 'satin', '#7a2a1c');
      both(z => f.wheel(x * .86, .38, z * 1.45, .38, .22, '#8a3a26', far ? 7 : 14));
      for (let k = 0; k < 4; k++)
        f.box(x * .72, 1.2, (k - 1.5) * 1.02, .5, .43, .96, 'cloth', k % 2 ? '#a98a45' : '#b3954e').box(x * .72, 1.2, (k - 1.5) * 1.02 + .2, .51, .44, .02, 'cloth', '#6e5a2c');
    });
    f.rod([.35, .7, 2.1], [0, .55, 3.6], .04, 'iron', '#3a3c3e').rod([-.35, .7, 2.1], [0, .55, 3.6], .04, 'iron', '#3a3c3e');
  },
  // A log hut with the gable to the front, as stands on high pastures.
  hut(f, far) {
    const W = 3.1, D = 2.5, logs = far ? 0 : 8;
    f.box(0, .1, 0, 2 * W + .1, .9, 2 * D + .1, 'stone', '#8b8880');
    f.box(0, 1.6, 0, 2 * W - .1, 2.2, 2 * D - .1, 'wood', '#4a3222');
    for (let k = 0; k < logs; k++) {
      const y = .68 + k * .275;
      both(s => f.rod([-W - .32, y, s * D], [W + .32, y, s * D], .148, 'wood', k % 2 ? '#6a4a30' : '#5e412a', 7).rod([s * W, y + .13, -D - .32], [s * W, y + .13, D + .32], .148, 'wood', k % 2 ? '#64462e' : '#583c27', 7));
    }
    f.slab([[-D + .1, 2.7], [D - .1, 2.7], [D - .1, 2.75], [-D + .1, 2.75]], 0, 2 * W, 'wood', '#4a3222');
    both(s => {
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-W, 2.7, 0, W, 2.7, 0, 0, 2.7 + W * .47, 0], 3));
      g.computeVertexNormals();
      f.add(g, M(0, 0, s * (D - .05)), 'wood', '#5a3d28');
      if (!far)
        for (let k = -6; k < 7; k++)
          f.box(k * .46, 2.7 + (W - abs(k) * .46) * .235, s * (D - .02), .05, (W - abs(k) * .46) * .47, .05, 'wood', '#3f2a1b');
      // Shingles, held down by laths and stones.
      const a = Math.atan(.47), at = (d, up) => [s * d, 2.72 + (W - d) * .47 + up];
      f.box(...at(W / 2 + .35, .1), 0, (W + .95) / cos(a), .11, 2 * D + 1.9, 'wood', '#6f675b', { rz: -s * a });
      if (far)
        return;
      for (let k = 0; k < 4; k++) {
        f.box(...at(.5 + k * 1.02, .19), 0, .09, .08, 2 * D + 1.95, 'wood', '#544c42', { rz: -s * a });
        for (let q = -2; q < 3; q++)
          f.add(new THREE.IcosahedronGeometry(.17, 0), M(...at(.62 + k * 1.02, .26), q * 1.4 + (k % 2) * .5, k + q, 1.2, .62, 1), 'stone', '#8f8c85');
      }
    });
    f.box(1.35, 4.35, -1.1, .62, 1.5, .62, 'stone', '#9a968c').box(1.35, 5.14, -1.1, .8, .1, .8, 'stone', '#7d7a72');
    f.box(-1.55, 1.5, D + .12, .96, 1.95, .1, 'wood', '#33231a').sheet(1, 1, (u, v) => [-2.35 + u * 2.6, 2.62 + v * .42, D + .24], 'print', '#fff', { cell: PRINT.shop });
    if (far)
      return;
    for (const [x, z, ry] of [[.55, D + .16, 0], [1.9, D + .16, 0], [W + .16, 1.0, PI / 2], [W + .16, -1.0, PI / 2], [-W - .16, 1.0, -PI / 2], [-W - .16, -1.0, -PI / 2]]) {
      const at = M(x, 1.72, z, ry), put = (X, y, Z, w, h, d, what, tone) => f.add(CUBE, at.clone().multiply(M(X, y, Z, 0, w, h, d)), what, tone);
      put(0, 0, 0, .8, .86, .06, 'white', '#ddd6c6');
      put(-.17, 0, .02, .30, .72, .06, 'pane', '#0d1013');
      put(.17, 0, .02, .30, .72, .06, 'pane', '#0d1013');
      both(s => put(s * .58, 0, .02, .30, .9, .05, 'satin', '#3f5f3c'));
      put(0, -.55, .12, .9, .17, .2, 'wood', '#6a4a30');
      for (let k = 0; k < 6; k++)
        put(-.36 + k * .145, -.41, .12 + (k % 2) * .05, .15, .15, .15, 'leaf', k % 3 ? '#b3241c' : '#3c5a28');
    }
  },
};

const made = new Map();
// The shape of that name, near or far; made once and kept.
export function form(name, far = false) {
  const key = name + far;
  if (!made.has(key)) {
    const f = new Form();
    BUILD[name](f, far);
    made.set(key, f.done());
  }
  return made.get(key);
}
export const hasForm = name => name in BUILD;
