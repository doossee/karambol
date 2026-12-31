import * as THREE from 'three';

// Forms of the wild roads that are built here from flat pieces: a church, and the engine and the wagons of a goods train.
// They wear the pictures of life.webp, 8 x 4 cells, each named [column, row] from its upper left corner.
const CELLS = [8, 4];
const EDGE = .004;
const PLASTER = [4, 0], SHINGLES = [2, 0], RIBBED = [0, 1], RUST = [6, 1], RED = [5, 1], STEEL = [0, 3], DARK = [3, 3], GLASS = [4, 3],
  WHEEL = [5, 3], WHITE = [7, 3], GRAVEL = [6, 3];

class Pieces {
  constructor() {
    Object.assign(this, { p: [], n: [], uv: [], c: [], ix: [] });
  }
  // Corners as seen from the front: lower left, lower right, upper right, upper left. tint: one number or a colour.
  quad(corners, [col, row], tint = 1) {
    const [a, b, , d] = corners.map(v => new THREE.Vector3(...v)), base = this.p.length / 3, rgb = Array.isArray(tint) ? tint : [tint, tint, tint],
      n = b.sub(a).cross(d.sub(a)).normalize(), u0 = col / CELLS[0] + EDGE, u1 = (col + 1) / CELLS[0] - EDGE, v0 = 1 - (row + 1) / CELLS[1] + EDGE,
      v1 = 1 - row / CELLS[1] - EDGE;
    for (const v of corners) {
      this.p.push(...v);
      this.n.push(n.x, n.y, n.z);
      this.c.push(...rgb);
    }
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    this.ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // x, z: its middle, y: its foot; l, h, w: length along x, height, width along z. along: how often the long sides repeat the picture.
  box(x, y, z, l, h, w, side, { along = 1, ends = side, top = side, tint = 1 } = {}) {
    const X = l / 2, Z = w / 2, at = (a, b, c) => [x + a, y + b, z + c];
    for (let i = 0; i < along; i++) {
      const a = -X + l * i / along, b = -X + l * (i + 1) / along;
      this.quad([at(a, 0, Z), at(b, 0, Z), at(b, h, Z), at(a, h, Z)], side, tint);
      this.quad([at(b, 0, -Z), at(a, 0, -Z), at(a, h, -Z), at(b, h, -Z)], side, tint);
      this.quad([at(a, h, Z), at(b, h, Z), at(b, h, -Z), at(a, h, -Z)], top, tint);
    }
    this.quad([at(X, 0, Z), at(X, 0, -Z), at(X, h, -Z), at(X, h, Z)], ends, tint);
    this.quad([at(-X, 0, -Z), at(-X, 0, Z), at(-X, h, Z), at(-X, h, -Z)], ends, tint);
  }
  form() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.ix);
    return g;
  }
}

// Another house out of a form of life.glb. swap: for a picture 'column,row' of the sheet [column, row, red, green, blue], the picture that takes
// its place and its colour, each up to 1. long: along the ridge (z); mirror: left and right change places.
export function remade(g, swap, { long = 1, high = 1, mirror = false } = {}) {
  const { position: p, normal: q, uv, color } = g.attributes, count = p.count, side = mirror ? -1 : 1, o = new THREE.BufferGeometry(),
    P = new Float32Array(count * 3), N = new Float32Array(count * 3), U = new Float32Array(count * 2), C = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = uv.getX(i), v = uv.getY(i), col = Math.floor(u * CELLS[0]), row = CELLS[1] - 1 - Math.floor(v * CELLS[1]),
      [c, r, ...rgb] = swap[`${col},${row}`] || [col, row, 1, 1, 1];
    const n = [q.getX(i) * side, q.getY(i) / high, q.getZ(i) / long], l = Math.hypot(...n) || 1;
    P.set([p.getX(i) * side, p.getY(i) * (p.getY(i) > 0 ? high : 1), p.getZ(i) * long], i * 3);
    N.set(n.map(a => a / l), i * 3);
    U.set([u + (c - col) / CELLS[0], v - (r - row) / CELLS[1]], i * 2);
    C.set([color.getX(i) * rgb[0], color.getY(i) * rgb[1], color.getZ(i) * rgb[2]], i * 3);
  }
  const ix = Uint32Array.from(g.index.array);
  if (mirror)
    for (let i = 0; i < ix.length; i += 3)
      [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
  o.setAttribute('position', new THREE.BufferAttribute(P, 3));
  o.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  o.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  o.setAttribute('color', new THREE.BufferAttribute(C, 3));
  o.setIndex(new THREE.BufferAttribute(ix, 1));
  return o;
}

// 37 m to the cross; the tower stands at the -x end, the walls go 3 m into a slope. No colour goes over 1: merged forms keep it in bytes.
export function church() {
  const s = new Pieces(), roof = [.72, .70, .74], copper = [.95, .43, .26], gold = [1, .74, .28];
  s.box(0, -3, 0, 18, 10.4, 9, PLASTER, { along: 3 });
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const a = side * (-9.6 + i * 6.4), b = side * (-9.6 + (i + 1) * 6.4);
      s.quad([[a, 7, side * 5.3], [b, 7, side * 5.3], [b, 13.6, 0], [a, 13.6, 0]], SHINGLES, roof);
    }
    for (let i = 0; i < 4; i++) {
      const x = -5.6 + i * 4.1, z = side * 4.54;
      s.quad([[x - side * .6, 2.1, z], [x + side * .6, 2.1, z], [x + side * .6, 5.7, z], [x - side * .6, 5.7, z]], GLASS, .8);
    }
    s.quad([[side * 9, 7.3, side * 4.5], [side * 9, 7.3, -side * 4.5], [side * 9, 13.3, 0], [side * 9, 13.3, 0]], PLASTER);
  }
  s.box(-11.6, -3, 0, 6, 26, 6, PLASTER, { along: 1 });
  s.box(-11.6, 14.4, 0, 6.3, .4, 6.3, PLASTER, { tint: .8 });
  for (let i = 0; i < 4; i++) {
    const c = [1, 0, -1, 0][i], q = [0, 1, 0, -1][i], on = (a, y, far) => [-11.6 + a * c + far * q, y, far * c - a * q];
    for (const a of [-1.15, 1.15])
      s.quad([on(a - .65, 18, 3.04), on(a + .65, 18, 3.04), on(a + .65, 21.4, 3.04), on(a - .65, 21.4, 3.04)], GLASS, .5);
    s.quad([on(-1.2, 15.2, 3.04), on(1.2, 15.2, 3.04), on(1.2, 17.6, 3.04), on(-1.2, 17.6, 3.04)], WHEEL);
    s.quad([on(-3.5, 22.8, 3.5), on(3.5, 22.8, 3.5), on(1.7, 26.4, 1.7), on(-1.7, 26.4, 1.7)], DARK, copper);
    s.quad([on(-1.7, 26.4, 1.7), on(1.7, 26.4, 1.7), on(0, 37, 0), on(0, 37, 0)], DARK, copper);
  }
  s.box(-11.6, 36.4, 0, .5, .5, .5, WHITE, { tint: gold });
  s.box(-11.6, 36.9, 0, .16, 1.9, .16, WHITE, { tint: gold });
  return s.form();
}

// All vehicles look along +x and stand on rails at y = 0.
function underframe(s, l, bogie) {
  s.box(0, .95, 0, l, .45, 2.5, DARK, { tint: .8 });
  for (const x of [-bogie, bogie]) {
    s.box(x, .35, 0, 2.6, .6, 2.1, DARK, { tint: .5 });
    for (const a of [-.95, .95])
      s.box(x + a, 0, 0, .9, .9, 1.7, DARK, { ends: DARK, tint: .4 });
  }
}

export function engine() {
  const s = new Pieces();
  underframe(s, 19.4, 6.4);
  s.box(0, .45, 0, 6, .8, 2.6, DARK, { tint: .7 });
  s.box(-2.6, 1.4, 0, 13, 3, 2, RED, { along: 4, top: STEEL });
  s.box(5.4, 1.4, 0, 3, 3.3, 3, RED, { top: STEEL });
  s.box(8, 1.4, 0, 2.3, 1.7, 2.3, RED);
  for (const side of [1, -1])
    s.quad([[5.4 - side * 1.1, 3.4, side * 1.52], [5.4 + side * 1.1, 3.4, side * 1.52], [5.4 + side * 1.1, 4.3, side * 1.52],
      [5.4 - side * 1.1, 4.3, side * 1.52]], GLASS);
  s.quad([[6.92, 3.4, 1.2], [6.92, 3.4, -1.2], [6.92, 4.3, -1.2], [6.92, 4.3, 1.2]], GLASS);
  s.quad([[9.17, 2.5, .5], [9.17, 2.5, -.5], [9.17, 2.9, -.5], [9.17, 2.9, .5]], WHITE, 5);
  for (const x of [-7, -4.4])
    s.box(x, 4.4, 0, 1.8, .3, 1.6, DARK);
  return s.form();
}

// Two containers on top of each other.
export function flatWagon() {
  const s = new Pieces();
  underframe(s, 16.2, 6.2);
  s.box(0, 1.2, 0, 12.2, 2.6, 2.44, RIBBED, { along: 4, top: STEEL });
  s.box(0, 3.84, 0, 12.2, 2.6, 2.44, RIBBED, { along: 4, top: STEEL, tint: [.72, .80, .95] });
  return s.form();
}

export function boxWagon() {
  const s = new Pieces();
  underframe(s, 16.2, 6.2);
  s.box(0, 1.3, 0, 15.6, 3.1, 2.9, RUST, { along: 5, top: STEEL });
  for (const side of [1, -1])
    s.quad([[-side * 1.4, 1.35, side * 1.48], [side * 1.4, 1.35, side * 1.48], [side * 1.4, 4.2, side * 1.48], [-side * 1.4, 4.2, side * 1.48]],
      RIBBED, .8);
  return s.form();
}

// A dam of gravel under a line of points [x, y, z]; ground(x, z): metres. The rails lie at y.
export function railDam(points, ground) {
  const s = new Pieces(), rows = points.map(([x, y, z], i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]),
      ax = -(b[2] - a[2]) / l, az = (b[0] - a[0]) / l;
    return [-1, -.42, -.2, .2, .42, 1].map((k, j) => {
      const foot = j === 0 || j === 5, d = k * (foot ? 6.5 : 5), px = x + ax * d, pz = z + az * d;
      return [px, foot ? ground(px, pz) - .6 : y - .12 + (j === 2 || j === 3 ? .1 : 0), pz];
    });
  });
  for (let i = 0; i + 1 < rows.length; i++)
    for (let j = 0; j < 5; j++)
      s.quad([rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]].reverse(), GRAVEL, j === 2 ? [.30, .25, .22] : [.72, .52, .42]);
  return s.form();
}
