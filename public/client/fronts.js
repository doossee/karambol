import * as THREE from 'three';
import { model } from './models.js';
import { own } from './assets.js';
import { MAIN } from './mirror.js';
import { NEON } from './facade.js';
import { SIGN, signs } from './signs.js';
import { bounce, sheetOf } from './skins.js';

// What stands out from the houses beside the road is built here out of a few shapes. All of it shares one picture of parts
// (art/fronts.py) and one of signs, and is cut into pieces along the road: `big` things cast shadows and are seen from afar,
// `fine` ones may have holes and are drawn only near the camera. What stands on roofs is cut into squares and always drawn.
const PIECE = 120;
const SQUARE = 800;
const REACH = { big: 340, fine: 125 };

// Strips without a drawing keep their scale, the others are stretched to the height they are given.
const PLAIN = new Set(['stone', 'paint', 'metal', 'concrete', 'cloth']);
const FIELDS = { position: [Float32Array, 3], normal: [Int8Array, 4], uv: [Float32Array, 2], color: [Uint8Array, 4], fit: [Uint8Array, 4] };
const KIT = 0;
const PICTURE = 128;
const LETTERS = 255;

// Vertices of one piece, four for each flat shape.
class Bag {
  constructor() {
    this.n = 0;
    this.far = 0;
    this.grow(4096);
  }
  grow(size) {
    this.size = size;
    for (const name in FIELDS) {
      const [Type, k] = FIELDS[name];
      const a = new Type(size * k);
      if (this[name])
        a.set(this[name]);
      this[name] = a;
    }
  }
  geometry(index) {
    const g = new THREE.BufferGeometry();
    for (const name in FIELDS) {
      const k = FIELDS[name][1];
      g.setAttribute(name, new THREE.BufferAttribute(this[name].slice(0, this.n * k), k, name !== 'position' && name !== 'uv'));
    }
    g.setIndex(index);
    g.setDrawRange(0, this.n * 1.5);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.sqrt(this.far));
    return g;
  }
}

// Hides its mesh from cameras that are farther away than `reach`. While the scene is warmed up everything is drawn once.
class Near extends THREE.LOD {
  constructor(mesh, reach) {
    super();
    this.mesh = mesh;
    this.reach = reach;
    this.position.copy(mesh.position);
    mesh.position.set(0, 0, 0);
    this.layers.mask = mesh.layers.mask;
    this.add(mesh);
  }
  update(camera) {
    const m = camera.matrixWorld.elements;
    if (this.mesh.frustumCulled)
      this.mesh.visible = Math.hypot(m[12] - this.position.x, m[14] - this.position.z) < this.reach;
  }
}

const rgb = new Map();
const bytesOf = c => {
  if (typeof c !== 'string')
    return c;
  if (!rgb.has(c)) {
    const v = parseInt(c.length === 4 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1), 16);
    rgb.set(c, [v >> 16, v >> 8 & 255, v & 255]);
  }
  return rgb.get(c);
};
const byte = v => Math.max(0, Math.min(255, Math.round(v * 255)));
// Colours for Fronts.use(): k times as bright, or with the share k of their strength lost to the sun.
export const shade = (c, k) => bytesOf(c).map(v => Math.min(255, v * k));
export const faded = (c, k) => {
  const v = bytesOf(c);
  const grey = v[0] * .3 + v[1] * .6 + v[2] * .1;
  return v.map(q => q + (grey - q) * k);
};

export class Fronts {
  constructor(city, night, road) {
    this.city = city;
    this.night = night;
    this.road = road;
    this.kit = model(`${sheetOf(city)}.json`);
    this.long = this.kit.paint[4];
    this.pieces = new Map();
    this.squares = new Map();
    this.shops = 0;
  }
  // The next shop along the street; neighbours never have the same trade, and few of them stand empty.
  trade() {
    const i = this.shops++ * 5 % 16;
    return i === 15 && this.shops % 3 ? this.shops * 7 % 15 : i;
  }
  // What follows is fixed to this wall: x runs from its left end as seen from the street, y is a height in the world,
  // z comes towards the street.
  on(e) {
    this.e = e;
    const id = Math.floor(e.at[1] * this.road.ds / PIECE);
    let p = this.pieces.get(id);
    if (!p) {
      const n = Math.min(this.road.N - 1, Math.round((id + .5) * PIECE / this.road.ds));
      this.pieces.set(id, p = { x: this.road.X[n], y: this.road.Y[n], z: this.road.Z[n], big: new Bag(), fine: new Bag() });
    }
    this.piece = p;
    this.slide = Math.abs(e.p[0] * 3.7 + e.p[1] * 5.3) % this.long;
  }
  // The same for a place on a roof: x and z run from it, x along (tx, tz).
  stand(x, z, tx, tz) {
    this.e = { p: [x, z], tx, tz, nx: -tz, nz: tx, view: [1, 0], foot: -1e4 };
    const [i, j] = [Math.floor(x / SQUARE), Math.floor(z / SQUARE)];
    const id = i * 1000 + j;
    let p = this.squares.get(id);
    if (!p) {
      const bag = new Bag();
      this.squares.set(id, p = { x: (i + .5) * SQUARE, y: 0, z: (j + .5) * SQUARE, big: bag, fine: bag });
    }
    this.piece = p;
    this.slide = Math.abs(x * 3.7 + z * 5.3) % this.long;
  }
  // Nearest point of the middle of the road.
  toRoad(x, z) {
    const { X, Z, N } = this.road;
    let best = 1e12;
    let k = 0;
    for (let i = 0; i < N; i += 2) {
      const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2;
      if (d < best) {
        best = d;
        k = i;
      }
    }
    return [X[k], Z[k]];
  }
  // Chooses what the next shapes are made of. tint: '#rrggbb' or sRGB bytes, dim: share of the sky light that reaches them.
  use(name, tint = '#ffffff', { rough = .85, metal = 0, glow = 0, fine = false, dim = 1 } = {}) {
    this.rect = this.kit[name];
    this.strip = this.rect[2] - this.rect[0] === 1;
    this.plain = PLAIN.has(name);
    this.set(tint, rough, metal, glow, fine, dim, KIT);
  }
  // A sign from signs.js, or with letters: true only its letters, cut out.
  useSign(kind, i, { tint = '#ffffff', rough = .5, glow = 0, fine = false, letters = false, dim = 1 } = {}) {
    this.rect = SIGN[kind](i);
    this.strip = this.plain = false;
    this.set(tint, rough, 0, glow, fine, dim, letters ? LETTERS : PICTURE);
  }
  set(tint, rough, metal, glow, fine, dim, kind) {
    this.tint = bytesOf(tint);
    this.fit = [byte(rough), byte(metal), byte(glow), kind];
    this.bag = this.piece[fine ? 'fine' : 'big'];
    this.dim = dim;
  }
  sky(y) {
    const { view, foot } = this.e;
    const up = y - foot;
    const h = Math.max(view[1] - up, 0);
    const t = Math.max(0, Math.min(1, up / 1.4));
    return (1 - .6 * h / Math.hypot(h, view[0])) * (.74 + .26 * t * t * (3 - 2 * t)) * this.dim;
  }
  put(x, y, z, nx, ny, nz, u, v) {
    const { e, bag: b, piece: o, tint: c, fit: f } = this;
    if (b.n === b.size)
      b.grow(b.size * 2);
    const i = b.n++;
    const X = e.p[0] + e.tx * x + e.nx * z - o.x;
    const Y = y - o.y;
    const Z = e.p[1] + e.tz * x + e.nz * z - o.z;
    b.far = Math.max(b.far, X * X + Y * Y + Z * Z);
    b.position[i * 3] = X;
    b.position[i * 3 + 1] = Y;
    b.position[i * 3 + 2] = Z;
    b.normal[i * 4] = (e.tx * nx + e.nx * nz) * 127;
    b.normal[i * 4 + 1] = ny * 127;
    b.normal[i * 4 + 2] = (e.tz * nx + e.nz * nz) * 127;
    b.uv[i * 2] = u;
    b.uv[i * 2 + 1] = v;
    b.color[i * 4] = c[0];
    b.color[i * 4 + 1] = c[1];
    b.color[i * 4 + 2] = c[2];
    b.color[i * 4 + 3] = this.sky(y) * 255;
    b.fit[i * 4] = f[0];
    b.fit[i * 4 + 1] = f[1];
    b.fit[i * 4 + 2] = f[2];
    b.fit[i * 4 + 3] = f[3];
  }
  // Part of the strip, from the bottom to the top, that covers `size` metres across it.
  across(size, full) {
    const r = this.rect;
    if (full && !this.plain)
      return [r[1], r[3]];
    const m = (r[1] + r[3]) / 2;
    const h = (r[3] - r[1]) / 2 * Math.min(1, size / r[5]);
    return [m - h, m + h];
  }
  // Four corners [x, y, z] seen anticlockwise, the first two on the lower edge. The strip runs along that edge.
  quad(a, b, c, d, full = true) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = d[0] - a[0];
    const vy = d[1] - a[1];
    const vz = d[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    let u0 = this.rect[0];
    let u1 = this.rect[2];
    let [v0, v1] = [this.rect[1], this.rect[3]];
    if (this.strip) {
      u0 = this.slide / this.long;
      u1 = u0 + Math.hypot(ux, uy, uz) / this.long;
      [v0, v1] = this.across(Math.hypot(vx, vy, vz), full);
    }
    this.put(...a, nx, ny, nz, u0, v0);
    this.put(...b, nx, ny, nz, u1, v0);
    this.put(...c, nx, ny, nz, u1, v1);
    this.put(...d, nx, ny, nz, u0, v1);
  }
  face(x0, y0, x1, y1, z) {
    this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
  }
  // A flat upright shape whose strip runs up instead of along the street.
  pole(x0, y0, x1, y1, z) {
    this.quad([x1, y0, z], [x1, y1, z], [x0, y1, z], [x0, y0, z]);
  }
  // sides: which faces to draw besides the front: l, r, t, b, k for the back.
  box(x0, y0, z0, x1, y1, z1, sides = 'lrtb') {
    if (this.strip && y1 - y0 > x1 - x0)
      this.pole(x0, y0, x1, y1, z1);
    else
      this.face(x0, y0, x1, y1, z1);
    if (sides.includes('l'))
      this.quad([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], false);
    if (sides.includes('r'))
      this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], false);
    if (sides.includes('t'))
      this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], false);
    if (sides.includes('k'))
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    if (sides.includes('b')) {
      const dim = this.dim;
      this.dim *= .55;
      this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], false);
      this.dim = dim;
    }
  }
  // Rows of a strip above each other until the height is filled.
  rows(x0, y0, x1, y1, z) {
    const h = this.rect[5];
    const n = Math.max(1, Math.round((y1 - y0) / h));
    for (let k = 0; k < n; k++)
      this.face(x0, y0 + (y1 - y0) * k / n, x1, y0 + (y1 - y0) * (k + 1) / n, z);
  }
  // Slope of a tiled roof; the first two corners are its eaves, the rows of tiles run along them.
  slope(...corners) {
    const [a, b, c, d] = corners.map(p => new THREE.Vector3(...p));
    const t = b.clone().sub(a).normalize();
    const n = t.clone().cross(d.clone().sub(a));
    const rows = Math.max(1, Math.round(n.length() / this.rect[5]));
    n.normalize();
    const p = new THREE.Vector3();
    for (let k = 0; k < rows; k++)
      for (const [low, top, row, v] of [[a, d, k, 1], [b, c, k, 1], [b, c, k + 1, 3], [a, d, k + 1, 3]]) {
        p.lerpVectors(low, top, row / rows);
        const along = (p.x - a.x) * t.x + (p.y - a.y) * t.y + (p.z - a.z) * t.z;
        this.put(p.x, p.y, p.z, n.x, n.y, n.z, (this.slide + along) / this.long, this.rect[v]);
      }
  }
  // Moulding along the wall. pts: [z, y] from its lower edge at the wall up to its upper edge. m0, m1: metres it gets longer at an
  // end for each metre of z, to meet the moulding round the corner; null closes the end.
  moulding(x0, x1, y, pts, m0 = null, m1 = null) {
    const a = m0 || 0;
    const b = m1 || 0;
    const dim = this.dim;
    for (let i = 1; i < pts.length; i++) {
      const [z0, h0] = pts[i - 1];
      const [z1, h1] = pts[i];
      this.dim = dim * (z1 - z0 > Math.abs(h1 - h0) * 1.5 ? .5 : 1);
      this.quad([x0 - a * z0, y + h0, z0], [x1 + b * z0, y + h0, z0], [x1 + b * z1, y + h1, z1], [x0 - a * z1, y + h1, z1], false);
    }
    this.dim = dim;
    for (let i = 2; i < pts.length; i++) {
      const [p, q, r] = [pts[0], pts[i - 1], pts[i]];
      if (m0 === null)
        this.quad([x0, y + p[1], p[0]], [x0, y + q[1], q[0]], [x0, y + r[1], r[0]], [x0, y + r[1], r[0]], false);
      if (m1 === null)
        this.quad([x1, y + r[1], r[0]], [x1, y + q[1], q[0]], [x1, y + p[1], p[0]], [x1, y + p[1], p[0]], false);
    }
  }
  // Belt of ornament that stands out z metres and goes on round the corners like a moulding.
  band(x0, x1, y, h, z, m0 = null, m1 = null) {
    const [a, b] = [x0 - (m0 || 0) * z, x1 + (m1 || 0) * z];
    this.quad([a, y, z], [b, y, z], [b, y + h, z], [a, y + h, z]);
    if (m0 === null)
      this.quad([x0, y, z], [x0, y + h, z], [x0, y + h, 0], [x0, y, 0], false);
    if (m1 === null)
      this.quad([x1, y, 0], [x1, y + h, 0], [x1, y + h, z], [x1, y, z], false);
    const dim = this.dim;
    this.dim *= .5;
    this.quad([x0, y, 0], [x1, y, 0], [b, y, z], [a, y, z], false);
    this.dim = dim;
  }
  // Railing of a balcony: its front and both sides.
  rail(x0, x1, y, h, z) {
    this.face(x0, y, x1, y + h, z);
    this.quad([x0, y, 0], [x0, y, z], [x0, y + h, z], [x0, y + h, 0]);
    this.quad([x1, y, z], [x1, y, 0], [x1, y + h, 0], [x1, y + h, z]);
  }
  // Round bar between two points, r and r2 thick at its ends; n: sides.
  tube(a, b, r, n = 5, r2 = r) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d) || 1;
    const t = d.map(v => v / l);
    const h = Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0];
    let s = [t[1] * h[2] - t[2] * h[1], t[2] * h[0] - t[0] * h[2], t[0] * h[1] - t[1] * h[0]];
    const sl = Math.hypot(...s);
    s = s.map(v => v / sl);
    const w = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    const [v0, v1] = this.across(Math.max(.06, 6.2832 * r / n), false);
    const u0 = this.slide / this.long;
    const at = (p, k, u, v, r) => {
      const c = Math.cos(k / n * 6.2832);
      const q = Math.sin(k / n * 6.2832);
      const m = [s[0] * c + w[0] * q, s[1] * c + w[1] * q, s[2] * c + w[2] * q];
      this.put(p[0] + m[0] * r, p[1] + m[1] * r, p[2] + m[2] * r, m[0], m[1], m[2], u, v);
    };
    for (let k = 0; k < n; k++) {
      at(a, k, u0, v0, r);
      at(a, k + 1, u0, v1, r);
      at(b, k + 1, u0 + l / this.long, v1, r2);
      at(b, k, u0 + l / this.long, v0, r2);
    }
  }

  meshes() {
    const most = Math.max(...[...this.pieces.values(), ...this.squares.values()].flatMap(p => [p.big.n, p.fine.n]), 4);
    const list = new Uint32Array(most * 1.5);
    for (let i = 0, k = 0; k < most; k += 4)
      for (const j of [0, 1, 2, 0, 2, 3])
        list[i++] = k + j;
    const index = new THREE.BufferAttribute(list, 1);
    const mats = this.materials();
    const out = [];
    for (const p of this.pieces.values())
      for (const kind of ['big', 'fine']) {
        if (!p[kind].n)
          continue;
        const m = new THREE.Mesh(p[kind].geometry(index), mats[kind]);
        m.position.set(p.x, p.y, p.z);
        m.receiveShadow = true;
        m.castShadow = kind === 'big';
        if (kind === 'fine')
          m.layers.set(MAIN);
        out.push(new Near(m, REACH[kind]));
      }
    for (const p of this.squares.values()) {
      const m = new THREE.Mesh(p.big.geometry(index), mats.big);
      m.position.set(p.x, p.y, p.z);
      m.receiveShadow = true;
      m.layers.set(MAIN);
      out.push(m);
    }
    this.pieces.clear();
    this.squares.clear();
    return out;
  }
  materials() {
    const pic = (name, space) => {
      const t = own(new THREE.Texture(model(name)));
      t.wrapS = THREE.RepeatWrapping;
      t.colorSpace = space;
      t.anisotropy = 8;
      t.needsUpdate = true;
      return t;
    };
    const name = sheetOf(this.city);
    const map = pic(`${name}-c.webp`, THREE.SRGBColorSpace);
    const normalMap = pic(`${name}-n.webp`, THREE.NoColorSpace);
    const tSign = { value: own(signs(this.city, this.night)) };
    const uGlow = { value: this.night ? 2.4 : .35 };
    const uBounce = { value: new THREE.Vector3(...bounce(this.city)) };
    const make = o => {
      const m = new THREE.MeshStandardMaterial({ map, normalMap, vertexColors: true, ...o });
      m.onBeforeCompile = s => patch(s, { tSign, uGlow, uBounce }, this.night);
      m.customProgramCacheKey = () => `fronts${this.night}`;
      return m;
    };
    return { big: make({}), fine: make({ side: THREE.DoubleSide, alphaTest: .5, alphaToCoverage: true }) };
  }
}

// fit: roughness, metal, own light and where the picture comes from. color: tint and the open share of the sky.
function patch(s, uniforms, night) {
  Object.assign(s.uniforms, uniforms);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fit;\nvarying vec4 vFit;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFit = fit;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vFit;
uniform sampler2D tSign;
uniform float uGlow;
uniform vec3 uBounce;${night ? `\n#define NIGHT${NEON}` : ''}`)
    .replace('#include <map_fragment>', `
  vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv);
  vec4 part = vec4(1.);
  vec3 bend = vec3(.5, .5, 1.);
  if (vFit.w < .25) {
    part = textureGrad(map, vMapUv, ux, uy);
    bend = textureGrad(normalMap, vNormalMapUv, ux, uy).xyz;
    // Small copies of a picture lose their thin bars; the farther away, the more of them counts as solid.
    vec2 px = max(abs(ux), abs(uy)) * vec2(2048.);
    part.a *= 1. + .3 * max(0., log2(max(px.x, px.y)));
  }
  else {
    part = vec4(textureGrad(tSign, vMapUv, ux, uy).rgb, 1.);
    if (vFit.w > .75)
      part = vec4(vec3(1.), part.r);
  }
  #ifdef ALPHA_TO_COVERAGE
    part.a *= 1. - smoothstep(92., 122., length(vViewPosition));
  #endif
  diffuseColor = vec4(part.rgb * pow(vColor.rgb, vec3(2.2)), part.a);`)
    .replace('#include <color_fragment>', '')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFit.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFit.y;')
    .replace('#include <normal_fragment_maps>', `
  vec3 mapN = vec3(bend.xy * 2. - 1., 0.);
  mapN.z = sqrt(max(1. - dot(mapN.xy, mapN.xy), .04));
  normal = normalize(tbn * mapN);`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vFit.z * uGlow;')
    .replace('#include <lights_fragment_maps>', `
  #include <lights_fragment_maps>
  irradiance = (irradiance * vColor.a + dot(irradiance, vec3(.2126, .7152, .0722)) * uBounce * (1. - .8 * vColor.a)) * bend.z;
  #ifdef NIGHT
    vec3 place = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;
    irradiance = irradiance * dusk(place.y) + neon(place) * vColor.a;
  #endif`)
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectSpecular *= vColor.a;');
}
