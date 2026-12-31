import * as THREE from 'three';
import { height as roadY } from '../shared/surface.js';
import { seeded } from './kit.js';
import { MAIN } from './mirror.js';
import { DAYLIGHT, LEAF_ALPHA, LEAF_LIGHT, LEAFY_EDGE, NOISE, Sight, patch, wind } from './plants.js';

// Grass, ferns and flowers beside the road. They live in square patches around the camera: one patch of clumps is drawn many times,
// every time with the ground heights and road distances of its four corners.
// Pictures of the leaf atlas: column, row from below, and width and height in metres.
const PICTURES = {
  meadow: [0, 1, .85, .52], tall: [1, 1, .85, .86], straw: [2, 1, .80, .66], fern: [3, 1, 1.15, .74],
  daisy: [4, 1, .70, .56], lupin: [5, 1, .72, .92], sage: [6, 1, .80, .55],
};
// What grows on a kind of ground: [picture, running share] of four, how thick, and the tint.
export const GROWTH = {
  alps: [
    { mix: [['meadow', .74], ['tall', .86], ['daisy', .95], ['lupin', 1]], thick: 1, tint: [.86, 1.02, .70] },
    { mix: [['meadow', .56], ['fern', .72], ['lupin', .80], ['tall', 1]], thick: 1, tint: [.76, 1, .70] },
    { mix: [['fern', .46], ['meadow', .92], ['daisy', .95], ['tall', 1]], thick: .55, tint: [.68, .88, .62] },
    { mix: [['meadow', .46], ['tall', .80], ['straw', .94], ['daisy', 1]], thick: .95, tint: [1.0, 1.02, .76] },
  ],
  rio: [
    { mix: [['meadow', .66], ['fern', .80], ['tall', .97], ['daisy', 1]], thick: 1, tint: [.88, 1.06, .74] },
    { mix: [['fern', .56], ['meadow', .90], ['tall', .97], ['lupin', 1]], thick: 1, tint: [.76, 1, .70] },
    { mix: [['fern', .70], ['meadow', .94], ['tall', .98], ['daisy', 1]], thick: .8, tint: [.70, .92, .64] },
    { mix: [['tall', .55], ['meadow', .92], ['straw', .98], ['daisy', 1]], thick: .9, tint: [.98, 1.02, .76] },
  ],
  monument: [
    { mix: [['straw', .76], ['sage', .90], ['tall', .98], ['daisy', 1]], thick: .30, tint: [1.05, .95, .82] },
    { mix: [['straw', .52], ['sage', .92], ['tall', .98], ['daisy', 1]], thick: .42, tint: [1.0, .96, .84] },
    { mix: [['straw', .60], ['sage', .94], ['tall', .97], ['daisy', 1]], thick: .20, tint: [1.05, .94, .80] },
    { mix: [['straw', .90], ['sage', .97], ['tall', .99], ['daisy', 1]], thick: .12, tint: [1.1, .95, .80] },
  ],
};
const KINDS = 4;
const SPLIT = 4;

// The road seen from any place near it: metres to its middle, position along it, and side.
function roadField(tr, reach, cell) {
  const lo = [Math.min(...tr.X) - reach, Math.min(...tr.Z) - reach], w = Math.ceil((Math.max(...tr.X) + reach - lo[0]) / cell) + 1,
    h = Math.ceil((Math.max(...tr.Z) + reach - lo[1]) / cell) + 1;
  lo[0] = Math.floor(lo[0] / cell) * cell;
  lo[1] = Math.floor(lo[1] / cell) * cell;
  const D = new Float32Array(w * h).fill(1e9), K = new Int32Array(w * h).fill(-1), n = Math.ceil(reach / cell);
  for (let k = 0; k < tr.N; k++) {
    const x = tr.X[k], z = tr.Z[k], a = Math.round((x - lo[0]) / cell), b = Math.round((z - lo[1]) / cell);
    for (let j = Math.max(0, b - n); j <= Math.min(h - 1, b + n); j++)
      for (let i = Math.max(0, a - n); i <= Math.min(w - 1, a + n); i++) {
        const d = (lo[0] + i * cell - x) ** 2 + (lo[1] + j * cell - z) ** 2, q = j * w + i;
        if (d < D[q]) {
          D[q] = d;
          K[q] = k;
        }
      }
  }
  // Exact values for one corner of the grid; null where the road is out of reach.
  const at = (i, j) => {
    const q = j * w + i, k = i < 0 || j < 0 || i >= w || j >= h ? -1 : K[q];
    if (k < 0)
      return null;
    const x = lo[0] + i * cell, z = lo[1] + j * cell, dx = x - tr.X[k], dz = z - tr.Z[k];
    return { x, z, s: k + (dx * tr.TX[k] + dz * tr.TZ[k]) / tr.ds, d: -dx * tr.TZ[k] + dz * tr.TX[k], away: Math.sqrt(D[q]) };
  };
  return { at, lo, w, h, cell };
}

function patchOf(count, cards, seed) {
  const rnd = seeded(seed), g = new THREE.InstancedBufferGeometry(), p = [], root = [], ix = [], side = Math.ceil(Math.sqrt(count));
  for (let i = 0; i < count; i++) {
    const x = (i % side + .15 + rnd() * .7) / side, z = ((i / side | 0) + .15 + rnd() * .7) / Math.ceil(count / side), a = rnd(), b = rnd();
    for (let c = 0; c < cards; c++) {
      const o = p.length / 3;
      for (const [u, v] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) {
        p.push(u, v, c);
        root.push(x, z, a, b);
      }
      ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  g.setAttribute('root', new THREE.Float32BufferAttribute(root, 4));
  g.setIndex(ix);
  return g;
}

// reach: metres at which the last clump is gone. from: metres from the middle of the road where grass begins; up to the rail it is kept short.
// dry: plants of the desert stand in groups with bare ground between them, and little sun comes through them.
function grassMaterial(atlas, growth, cell, reach, tr, from, scale, thin, low, dry) {
  const m = new THREE.MeshLambertMaterial({ map: atlas, side: THREE.DoubleSide, ...LEAFY_EDGE(low) });
  const flat = f => growth.flatMap(f), glow = dry ? .4 : 1;
  const U = {
    wind,
    shares: { value: flat(k => new THREE.Vector4(...k.mix.map(q => q[1]))) },
    cells: { value: flat(k => k.mix.map(q => new THREE.Vector4(...PICTURES[q[0]]))) },
    tints: { value: growth.map(k => new THREE.Vector4(...k.tint, k.thick)) },
  };
  return patch(m, `grass${cell}${reach}${low}${dry}`, U, {
    common: ['', `
attribute vec4 root, place, ground, edge;
uniform vec4 shares[${KINDS}], cells[${KINDS * 4}], tints[${KINDS}];
uniform float wind;
varying vec3 vTint;
varying float vHigh;`],
    beginnormal_vertex: `
  vec2 r = root.xy;
  vec4 corner = vec4((1. - r.x) * (1. - r.y), r.x * (1. - r.y), (1. - r.x) * r.y, r.x * r.y);
  vec3 objectNormal = normalize(vec3(ground.x + ground.z - ground.y - ground.w, ${(cell * 2).toFixed(1)},
    ground.x + ground.y - ground.z - ground.w));`,
    begin_vertex: `
  vec3 at = vec3(place.x + r.x * ${cell.toFixed(1)}, dot(ground, corner), place.y + r.y * ${cell.toFixed(1)});
  float d = dot(edge, corner), h1 = fract(root.z + place.w), h2 = fract(root.w + place.w * 7.31), h3 = fract(h1 * 13.7 + h2 * 3.1);
  int code = int(place.z + .5), kind = code & 3, square = int(r.y * ${SPLIT}.) * ${SPLIT} + int(r.x * ${SPLIT}.);
  vec4 share = shares[kind], tint = tints[kind];
  int which = h1 < share.x ? 0 : h1 < share.y ? 1 : h1 < share.z ? 2 : 3;
  float verge = smoothstep(${from.toFixed(2)}, ${(from + .55).toFixed(2)}, d),
    wild = smoothstep(${(tr.wall + .25).toFixed(2)}, ${(tr.wall + 1.3).toFixed(2)}, d);
  if (wild < .5 && which > 1 && h3 < .8) which = 0;
  vec4 pic = cells[kind * 4 + which];
  float away = distance(at.xz, cameraPosition.xz);
  float size = ${scale.toFixed(2)};
  // Short turf by the road stands in tufts of its own, with bare places between them.
  float tuft = .5 + .5 * sin(at.x * 1.1 + 1.7 * sin(at.z * .83)) * sin(at.z * 1.3 + 1.9 * sin(at.x * .71));
  if (tuft < h2 * .75 && wild < .5) size = 0.;
  size *= (.68 + .64 * h3) * verge * mix(.30 + .34 * tuft, 1., wild)
    * (1. - smoothstep(.70, 1., away / ${reach.toFixed(1)} + (h2 - .5) * .3));
  float thick = tint.w * mix(1., ${thin.toFixed(2)}, smoothstep(${(tr.wall + 2).toFixed(1)}, ${(tr.wall + 24).toFixed(1)}, d));
  ${dry ? `thick *= .22 + 1.9 * smoothstep(.35, .9, .5 + .5 * sin(at.x * .23 + 2.1 * sin(at.z * .11)) * sin(at.z * .19 + 1.8 * sin(at.x * .13)));
  size *= .75 + .6 * h1;` : ''}
  if (h2 > thick || ((code >> (2 + square)) & 1) == 1) size = 0.;
  float a = h3 * 6.283 + position.z * 1.7;
  vec2 dir = vec2(cos(a), sin(a));
  float lean = (h1 - .5) * .5 * position.y;
  vHigh = position.y;
  vTint = tint.rgb * mix(vec3(.80, .90, .80), vec3(1.18, 1.08, .95), h2);
  vec2 blow = vec2(sin(wind * 1.7 + at.x * .31 + at.z * .13), cos(wind * 1.3 + at.z * .27)) * .06
    + vec2(sin(wind * 4.1 + at.x * 2.1 + h1 * 9.)) * .025;
  vec3 transformed = at + vec3(dir.x * position.x * pic.z, position.y * pic.w * (.75 + h2 * .5) - .05, dir.y * position.x * pic.z) * size;
  transformed.xz += (vec2(-dir.y, dir.x) * lean + blow * position.y) * pic.w * size;
  if (size < .06) transformed = vec3(0., -1e4, 0.);
  vMapUv = vec2((pic.x + .5 + (h2 < .5 ? position.x : -position.x) * .97) / 8., (pic.y + .012 + position.y * .976) / 4.);`,
    uv_vertex: '',
  }, {
    common: ['', `
varying vec3 vTint;
varying float vHigh;
${NOISE}${LEAF_ALPHA}`],
    lights_lambert_pars_fragment: ['', LEAF_LIGHT],
    map_fragment: `
  vec4 leaf = texture2D(map, vMapUv);
  diffuseColor = vec4(leaf.rgb * vTint * 1.35, leafAlpha(leaf.a, vMapUv, vec2(textureSize(map, 0)), .40));
  if (diffuseColor.a < .02) discard;
  glow = ${glow.toFixed(2)};
  sunlit = .30 + .70 * smoothstep(0., .55, vHigh);
  daylight = .30 + .70 * smoothstep(0., .6, vHigh);`,
    alphatest_fragment: '',
    normal_fragment_begin: 'vec3 normal = normalize(vNormal);\n  vec3 nonPerturbedNormal = normal;',
    aomap_fragment: DAYLIGHT,
  });
}

class Layer {
  constructor(scene, field, geometry, material, cells, reach) {
    Object.assign(this, { cells, reach, field, cell: field.cell });
    const room = Math.min(cells.size, Math.ceil(Math.PI * (reach / field.cell + 1.5) ** 2));
    this.buffers = ['place', 'ground', 'edge'].map(n => {
      const b = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
      b.usage = THREE.DynamicDrawUsage;
      geometry.setAttribute(n, b);
      return b;
    });
    geometry.instanceCount = 0;
    this.room = room;
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    this.mesh.layers.set(MAIN);
    scene.add(this.mesh);
  }
  fill(x, z, sight) {
    const { field, reach, cells, buffers } = this, c = field.cell, near = [];
    const a = Math.floor((x - reach - field.lo[0]) / c), b = Math.ceil((x + reach - field.lo[0]) / c),
      e = Math.floor((z - reach - field.lo[1]) / c), f = Math.ceil((z + reach - field.lo[1]) / c);
    for (let j = Math.max(0, e); j <= Math.min(field.h - 1, f); j++)
      for (let i = Math.max(0, a); i <= Math.min(field.w - 1, b); i++) {
        const q = cells.get(j * field.w + i);
        if (!q || !sight.has(q[0] + c / 2, q[1] + c / 2, c))
          continue;
        const away = Math.hypot(q[0] + c / 2 - x, q[1] + c / 2 - z);
        if (away < reach + c * .7)
          near.push([away, q]);
      }
    near.sort((p, q) => p[0] - q[0]);
    const n = Math.min(near.length, this.room);
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 12; k++)
        buffers[k >> 2].array[i * 4 + (k & 3)] = near[i][1][k];
    for (const t of buffers) {
      t.clearUpdateRanges();
      t.addUpdateRange(0, n * 4);
      t.needsUpdate = true;
    }
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  }
}

// height: the drawn ground; bare(x, z): paved places; blocked: [x, z, radius] of things that stand there; shade(x, z): 0..1 under trees.
export class Verge {
  constructor({ id, scene, atlas, tr, low, height, bare, blocked, shade, noise, skip = () => false }) {
    const growth = GROWTH[id], from = id === 'alps' ? tr.half + .55 : tr.wall + .35;
    this.sight = new Sight();
    this.layers = [];
    const layers = low ? [[9, 12, 2, 60, 1.25, .5]] : [[3, 30, 2, 36, 1, .55], [9, 22, 2, 115, 1.45, .8]];
    for (const [cell, count, cards, reach, scale, thin] of layers) {
      const field = roadField(tr, low ? 40 : cell < 5 ? 44 : 96, cell), cells = new Map(), corners = new Map();
      const corner = (i, j) => {
        const k = j * field.w + i;
        let c = corners.get(k);
        if (c === undefined) {
          c = field.at(i, j);
          if (c)
            c.y = Math.abs(c.d) < tr.wall + .2 && c.away < tr.wall + 1 ? roadY(tr, c.s, c.d, true) : height(c.x, c.z);
          corners.set(k, c);
        }
        return c;
      };
      const taken = this.stop(blocked, field);
      for (let j = 0; j < field.h - 1; j++)
        for (let i = 0; i < field.w - 1; i++) {
          const q = [corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1)];
          if (q.some(c => !c) || q.every(c => c.away < from))
            continue;
          const x = q[0].x, z = q[0].z, ys = q.map(c => c.y);
          // The square is drawn flat between its corners: where the ground bends under it, its plants would hang in the air.
          const rise = Math.max(...ys) - Math.min(...ys), flat = (ys[0] + ys[1] + ys[2] + ys[3]) / 4;
          if (skip(x + cell / 2, z + cell / 2) || rise > cell * .9 || rise > cell * .35 && Math.abs(height(x + cell / 2, z + cell / 2) - flat) > .3)
            continue;
          let mask = taken.get(j * field.w + i) || 0;
          for (let b = 0; b < 4; b++)
            if (bare(x + cell * (b % 2 ? .75 : .25), z + cell * (b > 1 ? .75 : .25)))
              mask |= [0x0033, 0x00cc, 0x3300, 0xcc00][b];
          if (mask === 0xffff)
            continue;
          const wet = noise(x * .021 + 7, z * .021) * .6 + noise(x * .06, z * .06 + 5) * .4;
          const kind = shade(x + cell / 2, z + cell / 2) > .5 ? 2 : wet > .56 ? 1 : wet < .40 ? 3 : 0;
          cells.set(j * field.w + i, [x, z, kind + 4 * mask, noise(x * 1.7 + 3, z * 1.3), ...ys, ...q.map(c => c.away)]);
        }
      const m = grassMaterial(atlas, growth, cell, reach, tr, from, scale, thin, low, id === 'monument');
      this.layers.push(new Layer(scene, field, patchOf(count, cards, cell * 77), m, cells, reach));
    }
  }
  // Sixteen squares of every patch, one bit each: 1 where something stands.
  stop(blocked, field) {
    const out = new Map(), s = field.cell / SPLIT;
    for (const [x, z, r] of blocked) {
      const a = Math.floor((x - r - field.lo[0]) / s), b = Math.floor((x + r - field.lo[0]) / s), c = Math.floor((z - r - field.lo[1]) / s),
        d = Math.floor((z + r - field.lo[1]) / s);
      for (let j = Math.max(0, c); j <= Math.min(field.h * SPLIT - 1, d); j++)
        for (let i = Math.max(0, a); i <= Math.min(field.w * SPLIT - 1, b); i++)
          if ((field.lo[0] + (i + .5) * s - x) ** 2 + (field.lo[1] + (j + .5) * s - z) ** 2 < (r + s * .3) ** 2) {
            const k = (j >> 2) * field.w + (i >> 2);
            out.set(k, (out.get(k) || 0) | 1 << (j & 3) * SPLIT + (i & 3));
          }
    }
    return out;
  }
  update(cam) {
    if (!this.sight.moved(cam, 2))
      return;
    for (const l of this.layers)
      l.fill(cam.position.x, cam.position.z, this.sight);
  }
  warm(on) {
    this.sight.at = null;
    for (const l of this.layers) {
      l.mesh.geometry.instanceCount = on ? 1 : 0;
      l.mesh.visible = on;
    }
  }
}
