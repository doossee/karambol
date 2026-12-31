import * as THREE from 'three';
import { seeded } from './kit.js';
import { MAIN } from './mirror.js';
import { patch } from './plants.js';
import { spot } from '../shared/surface.js';

// Rock beside the road: faces where the hill was cut away for it, their scree, boulders and stones.
// All of it is drawn as ground (land.js): `soil` says how much of a corner is forest floor, broken stone, bare rock and shade.
// beds: metres of a layer; dip: how much the layers climb along the road; blocks: metres between joints; rough: metres they stand out;
// soft: 1 for rounded rock without steps; lean: metres back per metre up; fan: height of the scree at the foot, m.
// nets: 1 where wire holds loose stones; fall: 1 where a stream comes over the highest face; stones: how many lie about; big: the largest, m.
const ROCK = {
  alps: { beds: 1.7, dip: .16, blocks: 3.2, rough: 1.15, soft: 0, lean: .20, fan: 2.3, nets: 1, fall: 1, stones: 2600, big: 2.6 },
  rio: { beds: 4.5, dip: .05, blocks: 9, rough: .9, soft: 1, lean: .42, fan: .8, stones: 700, big: 2.2 },
  monument: { beds: 1.15, dip: .012, blocks: 5.5, rough: .95, soft: 0, lean: .13, fan: 1.6, stones: 3000, big: 3.4 },
};
// Metres between two columns of a face, rows in its height, side of a square of the map.
const STEP = .62;
const ROWS = 27;
const CHUNK = 130;
// Nothing hangs over by more than this per row, m: undersides would look like holes.
const HANG = .22;
// Metres at either end of a face over which it runs out into the grass.
const RUN = 14;
// The pool under a stream: half its length along the road, half its width, and how far before the foot of the rock its middle lies, m.
export const POOL = [2.9, 1.6, 1.5];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => {
  v = clamp((v - a) / (b - a), 0, 1);
  return v * v * (3 - 2 * v);
};
const hash = (i, j, k = 0) => {
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177) | 0;
  n = Math.imul(n ^ n >>> 13, 1274126177);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
};
const noise = (x, y, k = 0) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u) * (1 - v) + (hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u) * v;
};
// Number of the uneven step that v falls into: every border is moved by its own amount.
const uneven = (v, k) => {
  const i = Math.floor(v);
  return v - i < hash(i, 91, k) * .62 ? i - 1 : i;
};

// How far the rock stands out towards the road, metres, at `along` metres of the wall and `up` metres of height.
function relief(q, along, up) {
  const large = (noise(along / 13, up / 9, 1) - .5) * 2.4 + (noise(along / 4.6, up / 3.4, 2) - .5) * .9;
  if (q.soft)
    return large * 1.1 + (noise(along / 1.9, up / 5, 3) - .5) * .3;
  const v = up + along * q.dip + (noise(along / 7, up / 7, 4) - .5) * q.beds * .8;
  const bed = uneven(v / q.beds, 5), wide = q.blocks * (.6 + .8 * hash(bed, 6)), block = uneven(along / wide + hash(bed, 7) * 9, bed);
  const cleft = noise(along / 5.5 + (noise(up / 6, 3, 8) - .5) * .5, 0, 9) > .80 ? .7 : 0;
  return large * .75 + ((hash(bed, block, 10) - .5) * 1.1 + (hash(bed, 11) - .5) * .8) * q.rough - cleft
    + (noise(along / 1.4, up / 1.1, 12) - .5) * .32;
}

// Share of its height that a face keeps `left` metres before its end: it goes down in uneven steps, and between the last blocks grass comes in.
// key: a number of its own for every end.
function crest(q, left, reach, along, key) {
  if (left >= reach)
    return 1;
  if (q.soft)
    return smooth(.5, reach, left + (noise(along / 3.4, key, 50) - .5) * 6);
  const wide = 1.1 + q.blocks * .3, block = uneven(left / wide, key), way = (block + .5) * wide / reach, part = uneven(left / wide * 2.3, key + 1);
  if (way < .4 && hash(part, 51, key) < .35)
    return 0;
  return clamp(way * 1.05 + (hash(block, 52, key) - .5) * .30 + (hash(part, 53, key) - .5) * .22 + (noise(along / 1.3, key, 54) - .5) * .08, .10, 1);
}

// Grows meshes in squares of the map, so that what is out of sight is skipped.
class Mason {
  constructor() {
    this.parts = new Map();
  }
  at(x, z) {
    const k = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    if (!this.parts.has(k))
      this.parts.set(k, { p: [], n: [], road: [], soil: [], ix: [] });
    return this.parts.get(k);
  }
  // Rock around a point gets darker, as with water that runs over it.
  wet(x, z, r, much) {
    for (const { p, soil } of this.parts.values())
      for (let i = 0, k = 3; i < p.length; i += 3, k += 4) {
        const near = 1 - ((p[i] - x) ** 2 + (p[i + 2] - z) ** 2) / (r * r) + (noise((p[i] + p[i + 2]) / 1.1, p[i + 1] / 5, 17) - .5) * .5;
        if (near > 0)
          soil[k] = Math.max(soil[k], much * Math.min(1, near * 2));
      }
  }
  own() {
    const part = { p: [], n: [], road: [], soil: [], ix: [] };
    this.parts.set(this.parts.size, part);
    return part;
  }
  lay(land) {
    for (const part of this.parts.values()) {
      const { p, n, road, soil, ix } = part, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('road', new THREE.Float32BufferAttribute(road, 1));
      g.setAttribute('soil', new THREE.BufferAttribute(Uint8Array.from(soil, v => clamp(v, 0, 1) * 255), 4, true));
      g.setIndex(ix);
      // No shadow from the horizon reaches the road.
      part === this.horizon ? land.hang(g) : land.add(g);
    }
  }
}

// Wire nets that hold loose stones back: coarse sheets that rest on what stands out most. Corners go in columns of `high` from below.
class Nets {
  constructor() {
    Object.assign(this, { p: [], uv: [], ix: [] });
  }
  hang(corners, uv, high) {
    const base = this.p.length / 3, n = corners.length / high;
    for (const c of corners)
      this.p.push(c.x, c.y, c.z);
    this.uv.push(...uv);
    for (let i = 0; i + 1 < n; i++)
      for (let j = 0; j + 1 < high; j++) {
        const a = base + i * high + j, b = a + high;
        this.ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  build(scene) {
    if (!this.ix.length)
      return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.ix);
    g.computeVertexNormals();
    // The picture keeps other data than cover in its alpha, so that is left as it is.
    const m = patch(new THREE.MeshLambertMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }), 'nets', {}, {
      common: ['', 'varying vec2 vNet;'],
      begin_vertex: ['', 'vNet = uv;'],
    }, {
      common: ['', 'varying vec2 vNet;'],
      // Ropes every 3 m, a plate where they cross, and wire in rhombs between them. What is thinner than a pixel gets fainter instead.
      map_fragment: `
  vec2 px = max(fwidth(vNet), 1e-4), q = abs(fract(vNet / 3. + .5) - .5) * 3., w = vec2(vNet.x + vNet.y * .6, vNet.x - vNet.y * .6) / .17,
    wp = max(fwidth(w), 1e-4);
  vec2 ropes = clamp((max(vec2(.014), px * .5) - q) / px + .5, 0., 1.) * min(vec2(1.), .028 / px);
  vec2 wires = clamp((max(vec2(.028), wp * .5) - abs(fract(w) - .5)) / wp + .5, 0., 1.) * min(vec2(1.), .056 / wp);
  float plate = clamp((.085 - max(q.x, q.y)) / max(px.x, px.y) + .5, 0., 1.);
  float cover = max(max(max(ropes.x, ropes.y), plate), mix(max(wires.x, wires.y), .11, smoothstep(.3, .8, max(wp.x, wp.y))) * .75);
  if (cover < .02) discard;
  diffuseColor = vec4(mix(vec3(.13, .13, .125), vec3(.34, .33, .31), plate), cover);`,
    });
    const o = new THREE.Mesh(g, m);
    o.receiveShadow = true;
    o.renderOrder = 3;
    o.layers.set(MAIN);
    scene.add(o);
  }
}

// One cut from node `from` to node `to` on one side of the road.
function face(mason, nets, { q, tr, land, side, from, to }) {
  const cols = Math.max(4, Math.round((to - from) * tr.ds / STEP)), n = ROWS + 1, W = tr.wall, out = [];
  const P = new Float32Array((cols + 1) * n * 3), O = new Float32Array((cols + 1) * n), F = new Float32Array((cols + 1) * n),
    D = new Float32Array((cols + 1) * n), reach = Math.min(RUN, cols * STEP * .35);
  for (let c = 0; c <= cols; c++) {
    const s = from + (to - from) * c / cols, along = s * tr.ds + side * 500, left = Math.min(c, cols - c) * STEP, end = smooth(0, 7, left),
      keeps = crest(q, left, reach, along, from * 2 + (c * 2 < cols));
    const foot = W + 3.2 + 1.1 * noise(along / 11, side, 13) + (1 - end) * 2.5, low = spot(tr, s, side * foot, true),
      y0 = land.height(low.x, low.z);
    const rear = spot(tr, s, side * (foot + 7.5), true), y1 = Math.max(y0 + .6, land.height(rear.x, rear.z) - .25), tall = (y1 - y0) * keeps;
    // A lower block meets the hill sooner.
    let back = foot + (keeps < 1 ? .6 : 7.5);
    for (let a = spot(tr, s, side * back, true); back < foot + 7.5 && land.height(a.x, a.z) < y0 + tall; a = spot(tr, s, side * back, true))
      back += .6;
    // Scree lies as steep as it can, and its foot stays clear of the rail.
    const fan = Math.min(q.fan, (foot - W - 1.7) / (1.35 - q.lean)) * smooth(.34, .66, noise(along / 8, side + 3, 14)) * end
      * Math.min(1, tall / 4);
    for (let r = 0; r < n; r++) {
      const i = c * n + r, t = r / ROWS, t1 = Math.min(1, t / .78), up = -.9 + (tall + .9) * t1, over = Math.max(0, (t - .78) / .22);
      const firm = smooth(-.6, .8, up) * (1 - over * .75), rise = Math.min(relief(q, along, y0 + up) * firm, r ? O[i - 1] + HANG : 9);
      let d = foot + q.lean * Math.max(0, up) + (q.soft ? (t1 ** 3) * 1.6 : 0) - rise;
      if (up < fan)
        d = Math.min(d, foot + q.lean * fan - (fan - up) * 1.35 + (noise(along / .9, up / .9, 15) - .5) * .35);
      d = Math.max(W + 1.5, d + (back + .6 - d) * over);
      const a = spot(tr, s, side * d, true), ground = land.height(a.x, a.z);
      let y = y0 + up + (over ? (noise(along / 3, over * 2, 16) - .3) * .5 * (1 - over) : 0);
      if (over)
        y = Math.max(y, ground + .12 * (1 - over)) - (over > .99 ? .7 : 0);
      if (!keeps)
        y -= 1.2;
      P[i * 3] = a.x;
      P[i * 3 + 1] = y;
      P[i * 3 + 2] = a.z;
      O[i] = rise;
      D[i] = d;
      F[i] = up < fan ? 1 : 0;
    }
    if (c % 6 === 0)
      out.push({ x: rear.x, z: rear.z, foot, tall, s, c });
  }
  // The rock that a stream would run over, from below: heights, and metres to the middle of the road at columns up to 3 m to both sides.
  for (const o of q.fall ? out.slice(5, -5) : [])
    o.bed = Array.from({ length: ROWS }, (_, r) => ({
      y: P[(o.c * n + r) * 3 + 1], d: Array.from({ length: 11 }, (__, a) => D[(o.c + a - 5) * n + r]),
    }));
  // Every fourth column and third row of the rock carry a net, from its upper edge down to the scree.
  const rows = [3, 6, 9, 12, 15, 18, 21, 23];
  for (let c0 = reach / STEP + hash(from, 40) * 24 | 0; q.nets && c0 + 60 < cols; c0 += 110 + hash(c0, 41) * 150 | 0) {
    const last = Math.min(cols - reach / STEP | 0, c0 + 48 + hash(c0, 42) * 50 | 0), corners = [], uv = [];
    for (let c = c0; c <= last; c += 4)
      for (const r of rows) {
        let near = 1e9;
        for (let a = -3; a <= 3; a++)
          for (let b = -2; b <= 2; b++)
            near = Math.min(near, D[(c + a) * n + r + b]);
        const s = from + (to - from) * c / cols, p = spot(tr, s, side * (near - .08), true), y = P[(c * n + r) * 3 + 1];
        corners.push({ x: p.x, y, z: p.z });
        uv.push(s * tr.ds, y);
      }
    nets.hang(corners, uv, rows.length);
    for (const o of out)
      if (o.c > c0 - 12 && o.c < last + 12)
        o.net = true;
  }
  // The mesh is cut into pieces of 60 columns, which share their borders.
  const s0 = c => (from + (to - from) * c / cols) * tr.ds;
  // Where a face turns away from the road, at its ends and over its edge, the way into the hill counts too: else the picture would be drawn out.
  const run = (c, r) => s0(c) + (c * 2 < cols ? -1 : 1) * (D[c * n + r] - W - 3.2)
    * Math.max(1 - smooth(0, 7, Math.min(c, cols - c) * STEP) ** 3, r / ROWS * 4.55 - 3.55);
  const at = (c, r) => (clamp(c, 0, cols) * n + clamp(r, 0, ROWS)) * 3, v = [0, 0, 0], w = [0, 0, 0];
  for (let c0 = 0; c0 < cols; c0 += 60) {
    const c1 = Math.min(cols, c0 + 60), g = mason.at(P[at(c0, 0)], P[at(c0, 0) + 2]), base = g.p.length / 3;
    for (let c = c0; c <= c1; c++)
      for (let r = 0; r < n; r++) {
        const i = c * n + r, a = at(c + 1, r), b = at(c - 1, r), d = at(c, r + 1), e = at(c, r - 1);
        for (let k = 0; k < 3; k++) {
          v[k] = P[a + k] - P[b + k];
          w[k] = P[d + k] - P[e + k];
        }
        const nx = (w[1] * v[2] - w[2] * v[1]) * side, ny = (w[2] * v[0] - w[0] * v[2]) * side, nz = (w[0] * v[1] - w[1] * v[0]) * side,
          l = Math.hypot(nx, ny, nz) || 1;
        const hang = Math.max(0, O[c * n + Math.min(ROWS, r + 2)] - O[i], O[c * n + Math.min(ROWS, r + 1)] - O[i]);
        const near = (O[clamp(c - 2, 0, cols) * n + r] + O[clamp(c + 2, 0, cols) * n + r]) / 2 - O[i];
        g.p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
        g.n.push(nx / l, ny / l, nz / l);
        g.road.push(side > 0 ? -1 - run(c, r) : run(c, r) - 20000);
        g.soil.push(0, F[i], 0, clamp(hang * .30 + Math.max(0, near) * .16, 0, .55));
      }
    for (let c = 0; c < c1 - c0; c++)
      for (let r = 0; r < ROWS; r++) {
        const a = base + c * n + r, b = a + n;
        side > 0 ? g.ix.push(a, a + 1, b, a + 1, b + 1, b) : g.ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  return out;
}

// A table mountain: slopes of rubble with a few hard ledges, above them a wall of columns, and a flat top. r: radius of the wall, H: height, m.
function butte(mason, land, x, z, r, H, low) {
  // Columns and beds grow with a mountain that is much larger than those beside the road: it stands far away.
  const coarse = Math.max(1, r / 70);
  const far = r < 20 || Math.hypot(x, z) > 1000, plain = low || far;
  const around = plain ? 90 : 230, rows = plain ? 30 : 76, n = rows + 1, seed = Math.round(x * 3 + z), ground = land.height(x, z);
  const P = new Float32Array((around + 1) * n * 3), O = new Float32Array((around + 1) * n), twist = hash(seed, 1) * 3.14,
    flat = .62 + .3 * hash(seed, 2);
  const wavy = (a, f, k) => noise(Math.cos(a) * f + 50, Math.sin(a) * f + 50, k + seed % 97);
  // Metres along the wall run to the far side and back, so that beds and stains meet where the ring closes. Both turning points lie at the edges
  // of the mountain as seen from the middle of the lap.
  const from = Math.atan2(z, x) + Math.PI / 2, run = c => Math.min(c, around - c) / around * 6.2832 * r;
  for (let c = 0; c <= around; c++) {
    const a = from + c / around * 6.2832, ca = Math.cos(a), sa = Math.sin(a), along = run(c) / coarse;
    // The outline: an oval with bays; lines of weakness split it into columns.
    const oval = 1 / Math.hypot(Math.cos(a - twist), Math.sin(a - twist) / flat),
      plan = oval * (.84 + .34 * wavy(a, 1.6, 1) + .12 * (wavy(a, 5, 2) - .5));
    const column = uneven(along / 7.5, 21), split = noise(along / 9, 0, 22 + seed % 13) > .70 ? 4.4 * coarse : 0, spur = wavy(a, 7, 3);
    for (let i = 0; i < n; i++) {
      const t = i / rows, high = t < .90 ? t / .90 : 1, y = high * H, wall = .34 + .07 * wavy(a, 3, 4), k = c * n + i;
      let d;
      if (high < wall) {
        // The slope climbs in steps: hard beds stand upright, soft ones between them lie back.
        const q = high / wall, s = q * 5 + noise(along / 16, 0, 32) * 1.1, bed = Math.floor(s),
          climb = q + ((bed + smooth(.45, 1, s - bed) - s) / 5) * .75 * smooth(.08, .3, q);
        d = plan * r * (1.06 + 1.12 * (1 - Math.min(1, climb)) ** 1.35) + (spur - .5) * r * .46 * (1 - q)
          + (Math.abs(noise(along / 11, q * .7, 33) - .5) - .22) * r * .22 * smooth(1, .55, q) + (noise(along / 4, y / 3, 24) - .5) * 2.8 * coarse;
      }
      else {
        const q = (high - wall) / (1 - wall), bed = uneven(y / 8.5 / coarse, 25);
        d = plan * r * (1.03 - .09 * q) + ((hash(column, 26) - .5) * 5.6 * (1 - q * .4) + (hash(bed, 27) - .5) * 1.7
          + (hash(bed, column, 28) - .5) * 1.8 + (noise(along / 3, y / 5, 29) - .5) * 1.6) * coarse - split;
        if (q > .9)
          d -= (q - .9) * 30 * hash(column, 30);
      }
      O[k] = d;
      const top = t < .90 ? 1 : 1 - (t - .90) / .10;
      P[k * 3] = x + ca * d * top;
      P[k * 3 + 1] = Math.min(ground, land.height(x + ca * d, z + sa * d)) - 4 + y
        + (top < 1 ? (1 - top) * 3 + (noise(ca * d * top / 9 + 40, sa * d * top / 9 + 40, 31) - .5) * 3 : 0) + 4 * high;
      P[k * 3 + 2] = z + sa * d * top;
    }
  }
  // Needles and all that stands on the horizon are drawn at once.
  const g = far ? mason.horizon ||= mason.own() : mason.own(), base = g.p.length / 3,
    at = (c, i) => ((c + around) % around * n + clamp(i, 0, rows)) * 3, v = new THREE.Vector3(), w = new THREE.Vector3(),
    q = new THREE.Vector3(), o = new THREE.Vector3();
  for (let c = 0; c <= around; c++)
    for (let i = 0; i < n; i++) {
      const k = (c % around) * n + i;
      v.fromArray(P, at(c + 1, i)).sub(q.fromArray(P, at(c - 1, i)));
      w.fromArray(P, at(c, i + 1)).sub(q.fromArray(P, at(c, i - 1)));
      o.crossVectors(w, v).normalize();
      if (i > rows - 3)
        o.set(0, 1, 0);
      const cave = Math.max(0, (O[at(c - 2, i) / 3] + O[at(c + 2, i) / 3]) / 2 - O[k]), hang = Math.max(0, O[at(c, i + 2) / 3] - O[k]);
      g.p.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
      g.n.push(o.x, o.y, o.z);
      g.road.push(9000 + run(c));
      g.soil.push(0, 0, 1, clamp(cave * .16 + hang * .14, 0, .6));
    }
  for (let c = 0; c < around; c++)
    for (let i = 0; i < rows; i++) {
      const a = base + c * n + i, b = a + n;
      g.ix.push(a, a + 1, b, a + 1, b + 1, b);
    }
}

// A dome of bare granite: a fine skin over the ground that rises there, whose net is too coarse for a round outline. x, z: its middle, r: radius, m.
// Returns [x, y, z, size] of the bushes that hold on to its top and its ledges.
export function raiseDome(land, x, z, r, low) {
  const around = low ? 90 : 200, rows = low ? 28 : 66, n = rows + 1, D = new Float32Array(around * n), Y = new Float32Array(around * n),
    P = new Float32Array(around * n * 3), O = new Float32Array(around * n), rnd = seeded(91), bushes = [];
  const wrap = c => (c + around) % around;
  for (let c = 0; c < around; c++) {
    const ca = Math.cos(c / around * 6.2832), sa = Math.sin(c / around * 6.2832), line = [[0, land.height(x, z), 0]];
    // The ground along a line from the middle, until it stops falling.
    for (let d = 2; d < r * 1.5; d += 2) {
      const h = land.height(x + ca * d, z + sa * d), last = line[line.length - 1];
      if (h < 26 || d > r * .6 && h > last[1] + .2)
        break;
      line.push([d, h, last[2] + Math.hypot(2, h - last[1])]);
    }
    const long = line[line.length - 1][2];
    for (let i = 0, k = 1; i < n; i++) {
      const s = long * i / rows;
      while (k < line.length - 1 && line[k][2] < s)
        k++;
      const [a, b] = [line[k - 1], line[k]], f = clamp((s - a[2]) / (b[2] - a[2]), 0, 1);
      D[c * n + i] = a[0] + (b[0] - a[0]) * f;
      Y[c * n + i] = a[1] + (b[1] - a[1]) * f;
    }
  }
  // Takes the corners of the net away.
  for (let pass = 0; pass < (low ? 2 : 5); pass++)
    for (const V of [D, Y]) {
      const old = V.slice();
      for (let c = 0; c < around; c++)
        for (let i = 1; i < rows; i++)
          V[c * n + i] = (old[wrap(c - 1) * n + i] + old[wrap(c + 1) * n + i] + old[c * n + i - 1] + old[c * n + i + 1] + old[c * n + i] * 2) / 6;
    }
  for (let c = 0; c < around; c++) {
    const a = c / around * 6.2832, along = a * r, ca = Math.cos(a), sa = Math.sin(a);
    for (let i = 0; i < n; i++) {
      const k = c * n + i, up = c * n + Math.max(0, i - 1), down = c * n + Math.min(rows, i + 1), t = i / rows, d = D[k], y = Y[k], s = t * r * 2.6,
        px = ca * d, pz = sa * d;
      // Bulges, sheets that end in steps, grooves where water runs, and small unevenness.
      const sheet = s / 58 + noise(along / 62, s / 150, 60) * .9, step = sheet - Math.floor(sheet), side = smooth(14, 50, d);
      const groove = 1 - Math.abs(noise(along / 8.5 + noise(s / 40, along / 30, 61) * 1.2, s / 160, 62) * 2 - 1);
      const rise = 3 + (noise(px / 34 + 20, pz / 34 + y / 40 + 20, 63) - .5) * 8 * side + (step - .5) * 1.7 * side * (.3 + noise(along / 24, Math.floor(sheet), 64) * 1.4)
        - smooth(.62, 1, groove) * 2.6 * side * smooth(.25, .75, noise(along / 33, s / 55, 66)) + (noise(px / 6 + 40, pz / 6 + y / 7 + 40, 65) - .5) * 1.1;
      const out = Math.max(.9, rise) - smooth(.93, 1, t) * 9, [nd, ny] = [Y[up] - Y[down], D[down] - D[up]], l = Math.hypot(nd, ny) || 1;
      P[k * 3] = x + ca * (d + nd / l * out);
      P[k * 3 + 1] = y + ny / l * out;
      P[k * 3 + 2] = z + sa * (d + nd / l * out);
      O[k] = rise;
      if (rnd() < (d < 17 ? .10 : step < .10 && t < .9 ? .05 : 0) * (low ? 2 : 1))
        bushes.push([P[k * 3], P[k * 3 + 1], P[k * 3 + 2], .26 + rnd() * .3]);
    }
  }
  const p = [], normal = [], road = [], soil = [], ix = [], v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Vector3(),
    at = (c, i) => (wrap(c) * n + clamp(i, 0, rows)) * 3;
  for (let c = 0; c <= around; c++)
    for (let i = 0; i < n; i++) {
      const k = wrap(c) * n + i, near = (O[at(c - 2, i) / 3] + O[at(c + 2, i) / 3]) / 2 - O[k], hang = O[at(c, i - 2) / 3] - O[k];
      v.fromArray(P, at(c + 1, i)).sub(q.fromArray(P, at(c - 1, i)));
      w.fromArray(P, at(c, i - 1)).sub(q.fromArray(P, at(c, i + 1)));
      w.cross(v).normalize();
      if (i < 2)
        w.set(0, 1, 0);
      p.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
      normal.push(w.x, w.y, w.z);
      road.push(9000 + c / around * 6.2832 * r);
      soil.push(0, 0, 255, clamp(near * .10 + hang * .09, 0, .5) * 255);
      if (c && i) {
        const e = c * n + i;
        ix.push(e - n - 1, e, e - n, e - n - 1, e - 1, e);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('road', new THREE.Float32BufferAttribute(road, 1));
  g.setAttribute('soil', new THREE.BufferAttribute(Uint8Array.from(soil), 4, true));
  g.setIndex(ix);
  land.hang(g);
  return bushes;
}

// Broken stones: balls cut by random planes.
function shapes(count, detail, rnd) {
  return Array.from({ length: count }, () => {
    const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position, ids = new Map(), points = [], ix = [];
    for (let i = 0; i < P.count; i++) {
      const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 1e4)).join();
      if (!ids.has(k)) {
        ids.set(k, points.length);
        points.push(new THREE.Vector3().fromBufferAttribute(P, i));
      }
      ix.push(ids.get(k));
    }
    const stretch = new THREE.Vector3(.8 + rnd() * .6, .55 + rnd() * .4, .8 + rnd() * .5),
      planes = Array.from({ length: 9 }, () => [new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), .52 + rnd() * .34]);
    for (const p of points) {
      p.multiply(stretch);
      for (const [d, far] of planes)
        p.addScaledVector(d, -Math.max(0, p.dot(d) - far * stretch.length() / 1.6));
    }
    const o = new THREE.BufferGeometry().setFromPoints(points);
    o.setIndex(ix);
    o.computeVertexNormals();
    return { p: o.attributes.position.array, n: o.attributes.normal.array, ix };
  });
}

function put(mason, { p, n, ix }, x, y, z, size, turn, road) {
  const g = mason.at(x, z), base = g.p.length / 3, c = Math.cos(turn), s = Math.sin(turn);
  for (let i = 0; i < p.length; i += 3) {
    g.p.push(x + (p[i] * c + p[i + 2] * s) * size, y + p[i + 1] * size, z + (p[i + 2] * c - p[i] * s) * size);
    g.n.push(n[i] * c + n[i + 2] * s, n[i + 1], n[i + 2] * c - n[i] * s);
    g.road.push(road);
    g.soil.push(0, 0, 1, clamp(.16 - p[i + 1] * .9, 0, .5));
  }
  for (const i of ix)
    g.ix.push(base + i);
}

// cut(k, side): metres of hill cut away at node k. Adds [x, z, radius] of everything to taken.
// Returns the faces: lists of { x, z, foot, tall, s, side, net, fall }. buttes: [x, z, radius, height] of table mountains.
export function growRocks({ id, scene, tr, land, low, cut, free, dist, taken, buttes = [], bare = () => false }) {
  const q = ROCK[id], mason = new Mason(), nets = new Nets(), faces = [], rnd = seeded(77);
  for (const side of [-1, 1]) {
    const deep = k => cut((Math.round(k) % tr.N + tr.N) % tr.N, side);
    let start = 0;
    while (start < tr.N && deep(start) > 2.4)
      start++;
    for (let k = start, from = -1; k <= start + tr.N; k++) {
      const is = k < start + tr.N && deep(k) > 2.4;
      if (is && from < 0)
        from = k;
      if (!is && from >= 0) {
        if (k - from > 6)
          faces.push(face(mason, nets, { q, tr, land, side, from: from - 1, to: k }).map(o => ({ ...o, side })));
        from = -1;
      }
    }
  }
  for (const f of faces)
    f.forEach((o, i) => {
      const a = spot(tr, o.s, o.side * (o.foot + 1.5), true);
      // Grass grows up to the last blocks.
      taken.push([a.x, a.z, Math.min(i, f.length - 1 - i) < 3 ? 1.5 : 4.4]);
    });
  // Broken stone lies where a face runs out.
  const loose = seeded(78), seam = [];
  for (const f of faces)
    for (const [o, way] of [[f[0], -1], [f[f.length - 1], 1]])
      for (let i = 0; i < 14; i++) {
        const a = spot(tr, o.s + way * (loose() * 15 - 9.5) / tr.ds, o.side * (o.foot - 1 + loose() ** 1.4 * 6), true);
        seam.push(a);
        if (i < 6)
          land.mark(a.x, a.z, 2.2 + loose() * 2, 1, .6 + loose() * .4);
      }
  let high = null;
  for (const f of q.fall ? faces : [])
    for (const o of f.slice(5, -5))
      if (!o.net && (!high || o.tall > high.tall))
        high = o;
  if (high) {
    const a = spot(tr, high.s, high.side * (high.foot + 1.5), true), ring = shapes(5, 1, loose);
    high.fall = true;
    // The water gathers behind a ring of boulders.
    for (let i = 0; i < 17; i++) {
      const t = (i + loose() * .6) / 17 * 6.28, size = .30 + loose() * .36, [along, out] = [Math.cos(t) * POOL[0], Math.sin(t) * POOL[1]],
        b = spot(tr, high.s + along / tr.ds, high.side * Math.max(tr.wall + .4 + size, high.foot - POOL[2] + out), true);
      put(mason, ring[i % 5], b.x, land.height(b.x, b.z) + size * .2, b.z, size, loose() * 6.28, tr.wall + 2);
    }
    mason.wet(a.x, a.z, 7, .74);
    land.mark(a.x, a.z, 4.5, 3, .5);
  }
  for (const [x, z, r, H] of buttes)
    butte(mason, land, x, z, r, H, low);
  nets.build(scene);
  if (low) {
    mason.lay(land);
    return faces;
  }
  const small = shapes(8, 1, rnd), large = shapes(8, 2, rnd);
  // The lowest ground under a stone: on a slope its lower side would hang in the air.
  const bed = (x, z, size) => {
    const y = land.height(x, z), r = size * .7;
    return Math.max(y - size * .5, Math.min(y, land.height(x - r, z), land.height(x + r, z), land.height(x, z - r), land.height(x, z + r)));
  };
  const stone = (x, z, size) => {
    if (bare(x, z))
      return;
    const [d] = dist(x, z);
    if (d < tr.wall + 1.1 + size)
      return;
    put(mason, (size > .55 ? large : small)[rnd() * 8 | 0], x, bed(x, z, size) - size * (.10 + rnd() * .2), z, size, rnd() * 6.28, d);
    if (size > .5)
      taken.push([x, z, size * 1.1]);
  };
  // At the foot of the faces, then in groups: one large, small ones around it.
  for (const f of faces)
    for (const o of f)
      for (let i = 0; i < 5; i++) {
        const a = spot(tr, o.s + (rnd() - .5) * 6 * STEP / tr.ds, o.side * (o.foot - 1.7 + rnd() * 1.6), true);
        stone(a.x, a.z, .10 + rnd() ** 3 * .75);
      }
  for (let left = q.stones, g = 0; left > 0 && g < 9000; g++) {
    const s = rnd() * tr.N, a = spot(tr, s, (rnd() < .5 ? -1 : 1) * (tr.wall + 2 + rnd() ** 1.8 * 90), true), size = .3 + rnd() ** 4 * q.big,
      n = 2 + rnd() * 9 | 0;
    if (!free(a.x, a.z, size, 1.6))
      continue;
    stone(a.x, a.z, size);
    for (let i = 0; i < n; i++) {
      const t = rnd() * 6.28, r = size * (1 + rnd() * 3) + .3;
      stone(a.x + Math.cos(t) * r, a.z + Math.sin(t) * r, size * (.12 + rnd() * .3) + .06);
    }
    left -= n + 1;
  }
  for (const a of seam)
    stone(a.x, a.z, .16 + loose() ** 2.4 * 1.25);
  mason.lay(land);
  return faces;
}
