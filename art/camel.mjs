// Makes the camels of Dubai, public/models/camel.glb: node art/camel.mjs, then art/pack.mjs. Each animal is one closed skin around some
// fifty round cones that melt into each other, made light afterwards; ears, tail, cloth, saddle and halter are laid on it.
// Places are [to its left, up, ahead] in metres, its feet stand at height 0.
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { seeded } from '../public/client/kit.js';

// Corners of the skin are this far apart at first, metres; so many triangles are left of it.
const FINE = .032, SKIN = 3000;

const mix = (a, b, t) => a + (b - a) * t;
const clamp = v => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// a, b: ends, ra, rb: radii there, melt: metres over which it flows into the others, slim: how much narrower than high it is.
const cone = (a, ra, b, rb, melt = .07, slim = 1) => {
  const dx = (b[0] - a[0]) * slim, dy = b[1] - a[1], dz = b[2] - a[2], l2 = Math.max(1e-6, dx * dx + dy * dy + dz * dz), rr = ra - rb;
  const mid = a.map((v, i) => (v + b[i]) / 2);
  return { x: a[0], y: a[1], z: a[2], dx, dy, dz, l2, rr, a2: l2 - rr * rr, ra, rb, melt, slim, mid, reach: Math.sqrt(l2) / 2 + Math.max(ra, rb) };
};

// Distance to the nearest cone: to its axis less the radius there.
const toCone = (c, x, y, z) => {
  const px = (x - c.x) * c.slim, py = y - c.y, pz = z - c.z, u = px * c.dx + py * c.dy + pz * c.dz, w = u - c.l2;
  const x2 = (px * c.l2 - c.dx * u) ** 2 + (py * c.l2 - c.dy * u) ** 2 + (pz * c.l2 - c.dz * u) ** 2;
  const y2 = u * u * c.l2, z2 = w * w * c.l2, k = Math.sign(c.rr) * c.rr * c.rr * x2;
  if (Math.sign(w) * c.a2 * z2 > k)
    return Math.sqrt(x2 + z2) / c.l2 - c.rb;
  if (Math.sign(u) * c.a2 * y2 < k)
    return Math.sqrt(x2 + y2) / c.l2 - c.ra;
  return (Math.sqrt(x2 * c.a2 / c.l2) + u * c.rr) / c.l2 - c.ra;
};
const fieldOf = cones => (x, y, z) => {
  let d = 9;
  for (const c of cones) {
    const [mx, my, mz] = c.mid, far = c.reach + d + c.melt, ox = (x - mx) * c.slim, oy = y - my, oz = z - mz;
    if (far > 0 && ox * ox + oy * oy + oz * oz > far * far)
      continue;
    const e = toCone(c, x, y, z), h = c.melt - Math.abs(d - e);
    d = Math.min(d, e) - (h > 0 ? h * h / (4 * c.melt) : 0);
  }
  return d;
};
// Slope of a field and its value, from four points around a place.
const H = .004;
const slope = (f, x, y, z) => {
  const a = f(x + H, y - H, z - H), b = f(x - H, y - H, z + H), c = f(x - H, y + H, z - H), d = f(x + H, y + H, z + H);
  return [(a - b - c + d) / (4 * H), (c + d - a - b) / (4 * H), (b + d - a - c) / (4 * H), (a + b + c + d) / 4];
};

// The surface where f is zero: a point in every cube of `size` metres that it crosses, pulled onto the surface.
const BLOCK = 6;
function skin(f, lo, hi, size) {
  const [nx, ny, nz] = lo.map((v, i) => Math.ceil((hi[i] - v) / size) + 1), step = [1, nx, nx * ny], v = new Float32Array(nx * ny * nz);
  const at = (i, a) => lo[a] + i * size;
  for (let k0 = 0; k0 < nz; k0 += BLOCK)
    for (let j0 = 0; j0 < ny; j0 += BLOCK)
      for (let i0 = 0; i0 < nx; i0 += BLOCK) {
        const r = BLOCK / 2, d = f(at(i0 + r, 0), at(j0 + r, 1), at(k0 + r, 2)), alone = Math.abs(d) > r * size * 2.5;
        for (let k = k0; k < Math.min(nz, k0 + BLOCK); k++)
          for (let j = j0; j < Math.min(ny, j0 + BLOCK); j++)
            for (let i = i0; i < Math.min(nx, i0 + BLOCK); i++)
              v[i + j * step[1] + k * step[2]] = alone ? d : f(at(i, 0), at(j, 1), at(k, 2));
      }
  const cell = new Int32Array(v.length).fill(-1), points = [], faces = [];
  const corner = Array.from({ length: 8 }, (_, c) => [c & 1, c >> 1 & 1, c >> 2]), offset = corner.map(([a, b, c]) => a + b * step[1] + c * step[2]);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = i + j * step[1] + k * step[2], first = v[o] < 0;
        if (offset.every(q => v[o + q] < 0 === first))
          continue;
        const sum = [0, 0, 0];
        let n = 0;
        for (let c = 0; c < 8; c++)
          for (const bit of [1, 2, 4]) {
            const e = c | bit, a = v[o + offset[c]], b = v[o + offset[e]];
            if (e === c || a < 0 === b < 0)
              continue;
            for (let q = 0; q < 3; q++)
              sum[q] += mix(corner[c][q], corner[e][q], a / (a - b));
            n++;
          }
        cell[o] = points.length;
        points.push([at(i + sum[0] / n, 0), at(j + sum[1] / n, 1), at(k + sum[2] / n, 2)]);
      }
  for (let o = 0; o < v.length; o++)
    for (let a = 0; a < 3; a++) {
      const next = o + step[a], [b, c] = [step[(a + 1) % 3], step[(a + 2) % 3]];
      if (next >= v.length || v[o] < 0 === v[next] < 0)
        continue;
      const q = [cell[o], cell[o - b], cell[o - b - c], cell[o - c]];
      if (q.some(i => !(i >= 0)))
        continue;
      if (v[o] >= 0)
        q.reverse();
      faces.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  const normals = points.map(p => {
    const [gx, gy, gz, d] = slope(f, ...p), l = d / Math.max(.2, gx * gx + gy * gy + gz * gz);
    p[0] -= gx * l;
    p[1] -= gy * l;
    p[2] -= gz * l;
    const [mx, my, mz] = slope(f, ...p), m = Math.hypot(mx, my, mz) || 1;
    return [mx / m, my / m, mz / m];
  });
  return { points, normals, faces };
}

// What a point is made of is told by the first texture place: -1 hair, dyed for every animal, -2 leather, wood and rope, 0..1 the cloth.
const HAIR = -1, TACK = -2;
class Shape {
  constructor() {
    Object.assign(this, { p: [], n: [], u: [], c: [], i: [] });
  }
  point(p, n, uv, color, light = 1) {
    this.p.push(...p);
    this.n.push(...n);
    this.u.push(...uv);
    this.c.push(color.r * light, color.g * light, color.b * light);
    return this.p.length / 3 - 1;
  }
  // A round rod through some points, r: its radius at each of them, flat: how thin it is towards `up`.
  tube(points, r, color, what = TACK, { sides = 6, closed = false, up = [0, 1, 0], flat = 1 } = {}) {
    const n = points.length, col = new THREE.Color(color), P = points.map(p => new THREE.Vector3(...p)), U = new THREE.Vector3(...up), first = this.p.length / 3;
    const d = new THREE.Vector3(), s = new THREE.Vector3(), w = new THREE.Vector3(), m = new THREE.Vector3();
    P.forEach((p, k) => {
      const a = P[closed ? (k + n - 1) % n : Math.max(0, k - 1)], b = P[closed ? (k + 1) % n : Math.min(n - 1, k + 1)], q = Array.isArray(r) ? r[k] : r;
      d.subVectors(b, a).normalize();
      s.crossVectors(d, U).normalize();
      w.crossVectors(s, d);
      for (let j = 0; j < sides; j++) {
        const t = j / sides * Math.PI * 2, x = Math.cos(t), y = Math.sin(t);
        m.copy(s).multiplyScalar(x).addScaledVector(w, y / flat).normalize();
        this.point([p.x + (s.x * x + w.x * y * flat) * q, p.y + (s.y * x + w.y * y * flat) * q, p.z + (s.z * x + w.z * y * flat) * q], m.toArray(), [what, 0], col);
      }
    });
    for (let k = 0; k < (closed ? n : n - 1); k++)
      for (let j = 0; j < sides; j++) {
        const [a, b, c, e] = [k * sides + j, k * sides + (j + 1) % sides, (k + 1) % n * sides + j, (k + 1) % n * sides + (j + 1) % sides].map(i => i + first);
        this.i.push(a, b, c, b, e, c);
      }
  }
}

// How an animal holds itself. lift: height of its trunk, neck: [up, ahead, radius] from the chest to the back of the head, look: how far
// the head hangs, rad; fore, hind: joints of the left and the right leg from the trunk down to the foot, [out, up, ahead].
const STAND = {
  lift: 0, look: -.24, turn: .10,
  neck: [[1.42, .76, .215], [1.35, 1.00, .165], [1.47, 1.25, .132], [1.75, 1.42, .112], [2.02, 1.47, .098], [2.19, 1.50, .092]],
  fore: [[[.19, 1.10, .46], [.17, .64, .55], [.16, .16, .54], [.16, .045, .60]], [[.19, 1.10, .38], [.17, .64, .42], [.16, .16, .37], [.16, .045, .43]]],
  hind: [[[.20, 1.07, -.52], [.15, .68, -.84], [.14, .16, -.76], [.14, .045, -.70]], [[.20, 1.07, -.44], [.15, .68, -.68], [.14, .16, -.56], [.14, .045, -.50]]],
};
const GRAZE = {
  lift: -.03, look: -1.02, turn: -.12,
  neck: [[1.36, .78, .215], [1.13, 1.02, .165], [.90, 1.21, .132], [.69, 1.39, .112], [.52, 1.55, .098], [.44, 1.66, .092]],
  fore: [[[.20, 1.08, .48], [.19, .63, .62], [.20, .16, .66], [.20, .045, .72]], [[.20, 1.08, .36], [.18, .63, .36], [.17, .16, .28], [.17, .045, .34]]],
  hind: [[[.20, 1.05, -.48], [.15, .67, -.76], [.15, .16, -.66], [.15, .045, -.60]], [[.20, 1.05, -.52], [.15, .67, -.88], [.14, .16, -.84], [.14, .045, -.78]]],
};
const REST = {
  lift: -.93, look: -.10, turn: .45,
  neck: [[.52, .76, .215], [.50, 1.00, .165], [.66, 1.24, .132], [.95, 1.39, .112], [1.21, 1.44, .098], [1.38, 1.47, .092]],
  fore: [[[.27, .33, .40], [.25, .10, .78], [.27, .07, .40], [.27, .05, .30]], [[.27, .33, .40], [.25, .10, .74], [.27, .07, .36], [.27, .05, .26]]],
  hind: [[[.33, .36, -.30], [.30, .11, -.84], [.33, .07, -.44], [.33, .05, -.32]], [[.33, .36, -.32], [.30, .11, -.86], [.33, .07, -.46], [.33, .05, -.34]]],
};

function animal({ lift, look, turn, neck, fore, hind }, dice) {
  const lying = lift < -.5, up = y => y + lift, cones = [
    cone([0, up(1.44), .50], .355, [0, up(1.40), 0], .405, .10, 1.34),
    cone([0, up(1.40), 0], .405, [0, up(1.50), -.52], .285, .10, 1.32),
    cone([0, up(1.50), -.52], .285, [0, up(1.44), -.74], .235, .10, 1.12),
    cone([0, up(1.74), .02], .30, [0, up(2.08), -.07], .115, .14, 1.38),
    cone([0, up(1.70), .46], .14, [0, up(1.74), .22], .16, .10, 1.2),
    cone([0, up(1.08), .44], .10, [0, up(1.05), .36], .10, .10),
  ];
  const spine = neck.map(([y, z], k) => [turn * .5 * Math.max(0, k - 2) ** 1.5 * .09, y, z]);
  for (let k = 1; k < neck.length; k++)
    cones.push(cone(spine[k - 1], neck[k - 1][2], spine[k], neck[k][2], .08, 1.16));
  // The head has a frame of its own: metres ahead of the back of the skull, above it and to the left.
  const from = spine.at(-1), [c, s, a, b] = [Math.cos(look), Math.sin(look), Math.cos(turn), Math.sin(turn)];
  const head = (l, h, x = 0) => [from[0] + (l * c - h * s) * b + x * a, from[1] + l * s + h * c, from[2] + (l * c - h * s) * a - x * b];
  cones.push(cone(head(.03, .02), .100, head(.17, .035), .098, .05), cone(head(.17, .03), .094, head(.36, .005), .066, .05), cone(head(.36, .005), .064, head(.475, -.015), .058, .04));
  cones.push(cone(head(.04, -.05), .070, head(.36, -.055), .042, .05), cone(head(.40, -.075), .036, head(.45, -.080), .034, .02));
  for (const x of [-1, 1])
    cones.push(cone(head(.13, .085, x * .066), .032, head(.22, .070, x * .062), .026, .03));
  [fore, hind].forEach((pair, back) => pair.forEach((leg, k) => {
    const out = k ? -1 : 1, [top, knee, ankle, foot] = leg.map(([x, y, z]) => [x * out, y, z]);
    const root = back ? [.10 * out, up(1.47), -.68] : [.12 * out, up(1.56), .50];
    cones.push(cone(root, back ? .215 : .18, top, back ? .135 : .112, .09, 1.1), cone(top, back ? .132 : .108, knee, back ? .056 : .060, .07));
    cones.push(cone(knee, back ? .066 : .078, [knee[0], knee[1] - .05, knee[2]], back ? .060 : .070, .05), cone(knee, .056, ankle, .044, .05));
    if (back)
      cones.push(cone([knee[0], knee[1] + (lying ? 0 : .07), knee[2] - .05], .036, knee, .05, .05));
    cones.push(cone(ankle, .056, foot, .062, .04), cone([foot[0] - .045, foot[1] + .012, foot[2] - .04], .052, [foot[0] - .05, foot[1] + .006, foot[2] + .07], .048, .03),
      cone([foot[0] + .045, foot[1] + .012, foot[2] - .04], .052, [foot[0] + .05, foot[1] + .006, foot[2] + .07], .048, .03));
  }));
  const f = fieldOf(cones), size = FINE, all = cones.flatMap(q => [[q.x, q.y, q.z, q.ra], [q.x + q.dx / q.slim, q.y + q.dy, q.z + q.dz, q.rb]]);
  const lo = [0, 1, 2].map(i => Math.min(...all.map(q => q[i] - q[3])) - size * 1.6), hi = [0, 1, 2].map(i => Math.max(...all.map(q => q[i] + q[3])) + size * 1.6);
  const { points, normals, faces } = skin(f, lo, hi, size), shape = new Shape(), hair = new THREE.Color();
  points.forEach((p, i) => {
    const n = normals[i], [x, y, z] = p, open = q => clamp(f(x + n[0] * q, y + n[1] * q, z + n[2] * q) / q);
    const shade = mix(.42, 1, open(.07) * .45 + open(.26) * .55) * mix(.72, 1, smooth(-.1, .5, y + n[1] * .3));
    // Long dark hair on the hump, the shoulders and the throat; pale belly and legs, bare hard skin on the joints and the feet.
    const mane = Math.max(smooth(1.78, 2.08, y - lift) * smooth(.5, .1, Math.abs(z)), smooth(.09, .02, nearest(spine, p, n)) * smooth(.2, -.5, n[1]));
    const joint = [...fore, ...hind].reduce((q, leg, k) => Math.max(q, smooth(.13, .05, Math.hypot(x - leg[1][0] * (k % 2 ? -1 : 1), y - leg[1][1], z - leg[1][2]))), 0);
    const pale = Math.max(smooth(-.2, -.8, n[1]) * smooth(.8, 1.1, y - lift), lying ? 0 : smooth(1.0, .5, y) * .6);
    const sole = smooth(.09, .03, y);
    const tone = shade * (.93 + .14 * dice()) * mix(1, 1.18, pale) * mix(1, .58, mane) * mix(1, .70, joint) * mix(1, .55, sole);
    hair.setRGB(tone, tone * mix(1, .93, mane), tone * mix(1, .84, mane));
    shape.point(p, n, [HAIR, 0], hair);
  });
  shape.i.push(...faces);
  return { f, head, spine, up, lying, shape };
}

// How far under the surface the throat side of the neck lies: small only on a narrow band along it.
const nearest = (spine, [x, y, z], n) => {
  let best = 9;
  for (let k = 1; k < spine.length - 1; k++) {
    const [a, b] = [spine[k], spine[k + 1]], d = b.map((v, i) => v - a[i]), t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2));
    const o = [x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t], l = Math.hypot(...d);
    const front = (o[2] * d[1] - o[1] * d[2]) / l;
    if (Math.hypot(...o) < .2 && front > 0)
      best = Math.min(best, Math.abs(x - a[0] - d[0] * t) * (1.2 - Math.abs(n[0])));
  }
  return best;
};

// Ears, eyes, nostrils, mouth, tail.
function finish({ shape, head, up, lying }) {
  for (const x of [-1, 1]) {
    shape.tube([head(.015, .085, x * .070), head(-.02, .135, x * .108), head(-.045, .185, x * .122), head(-.055, .215, x * .120)], [.026, .036, .026, .006], '#c4b49c', HAIR, { flat: .5, up: [0, 0, 1] });
    shape.tube([head(.165, .052, x * .074), head(.185, .050, x * .092), head(.205, .046, x * .074)], [.012, .027, .012], '#14100c', TACK);
    shape.tube([head(.485, .022, x * .020), head(.500, .010, x * .034), head(.490, -.004, x * .040)], [.005, .011, .004], '#2a1c14', TACK, { sides: 4 });
    shape.tube([head(.300, -.050, x * .056), head(.390, -.048, x * .056), head(.470, -.062, x * .036), head(.505, -.055, x * .004)], [.004, .007, .008, .008], '#38281e', TACK, { sides: 4 });
  }
  const tail = lying ? [[.02, .62, -.93], [.12, .40, -1.08], [.20, .14, -1.10], [.27, .05, -1.02], [.34, .04, -.94]] : [[0, 1.60, -.92], [.01, 1.46, -1.03], [.03, 1.18, -1.07], [.03, .98, -1.05], [.02, .74, -1.02]];
  shape.tube(tail.map(([x, y, z]) => [x, lying ? y : up(y), z]), [.05, .036, .022, .044, .008], '#a08a70', HAIR, { up: [1, 0, 0] });
}

// Metres from `c` along `way` to the surface, `lift` above it, coming from outside.
const touch = (f, c, way, lift, far = .75) => {
  let t = far;
  for (let k = 0; k < 40 && t > 0; k++) {
    const d = f(c[0] + way[0] * t, c[1] + way[1] * t, c[2] + way[2] * t) - lift;
    t -= d * .7;
    if (d < .002)
      break;
  }
  return Math.max(0, t);
};

// A cloth over the hump that hangs straight down from the widest place, with a fringe at both ends, and a saddle on it.
const LONG = 1.24, ROWS = 11, DROPS = 11;
function saddle({ f, shape, up, lying }) {
  const white = new THREE.Color('#fff'), z0 = -.56, z1 = .42, low = lying ? .24 : up(1.16), first = shape.p.length / 3, grid = [];
  for (let r = 0; r <= ROWS; r++) {
    const z = mix(z0, z1, r / ROWS), row = [];
    for (const side of [-1, 1]) {
      const path = [], c = [0, up(1.55), z];
      for (let k = 0; k <= 9; k++) {
        const a = k / 9 * 1.35, way = [Math.sin(a) * side, Math.cos(a), 0], t = touch(f, c, way, .028);
        path.push([way[0] * t, c[1] + way[1] * t]);
      }
      let wide = Math.max(...path.map(q => Math.abs(q[0])));
      const y0 = path.at(-1)[1], end = low + .02 * Math.sin(z * 7 + side);
      for (let k = 1; k <= 6; k++) {
        const y = mix(y0, end, k / 6);
        wide = Math.max(wide, touch(f, [0, y, z], [side, 0, 0], .028));
        path.push([side * (wide + .016 * Math.sin(z * 23 + side * 2) * k / 6), y]);
      }
      // Even steps along the cloth, counted from its lower edge.
      const at = [0];
      for (let k = 1; k < path.length; k++)
        at.push(at[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
      const line = [];
      for (let k = 0; k <= DROPS; k++) {
        const want = at.at(-1) * k / DROPS, i = Math.max(1, at.findIndex(v => v >= want - 1e-6)), t = (want - at[i - 1]) / (at[i] - at[i - 1] || 1);
        line.push([mix(path[i - 1][0], path[i][0], t), mix(path[i - 1][1], path[i][1], t), z, clamp(1 - (at.at(-1) - want) / LONG)]);
      }
      row.push(...(side < 0 ? line.reverse() : line.slice(1)));
    }
    grid.push(row);
  }
  const n = grid[0].length, at = (r, k) => grid[Math.max(0, Math.min(ROWS, r))][Math.max(0, Math.min(n - 1, k))];
  grid.forEach((row, r) => row.forEach(([x, y, z, v], k) => {
    const [a, b, c, d] = [at(r - 1, k), at(r + 1, k), at(r, k - 1), at(r, k + 1)], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
    const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...m) || 1;
    shape.point([x, y, z], m.map(q => q / l), [r / ROWS, v], white, mix(.75, 1, smooth(low - .1, low + .5, y)));
    if (r && k) {
      const o = first + r * n + k;
      shape.i.push(o - n - 1, o - n, o - 1, o - n, o, o - 1);
    }
  }));
  // The saddle: a stuffed roll round the hump, two carved posts, the girth under the belly.
  const roll = Array.from({ length: 18 }, (_, k) => {
    const a = k / 18 * Math.PI * 2, way = [Math.sin(a), 0, Math.cos(a)], c = [0, up(1.89 - .05 * Math.cos(a)), -.05], t = touch(f, c, way, .062);
    return [c[0] + way[0] * t, c[1], c[2] + way[2] * t];
  });
  shape.tube(roll, .056, '#5a1d18', TACK, { closed: true });
  for (const z of [roll[0][2] + .02, roll[9][2] - .02]) {
    const y = up(z > 0 ? 1.80 : 1.78), lean = z > 0 ? .07 : -.07;
    shape.tube([[0, y, z], [0, y + .13, z + lean * .4], [0, y + .24, z + lean], [0, y + .27, z + lean], [0, y + .32, z + lean], [0, y + .34, z + lean]], [.045, .026, .022, .040, .034, .004], '#6a452a', TACK, { up: [1, 0, 0] });
  }
  if (!lying) {
    const girth = Array.from({ length: 20 }, (_, k) => {
      const a = k / 20 * Math.PI * 2, way = [Math.sin(a), Math.cos(a), 0], c = [0, up(1.42), .30], t = touch(f, c, way, .010);
      return [way[0] * t, c[1] + way[1] * t, c[2]];
    });
    shape.tube(girth, .022, '#3a2a20', TACK, { closed: true, sides: 4 });
  }
  return [0, up(2.02), roll[0][2] + .08];
}

// Bands round the nose and behind the ears, straps between them, tassels, and a rope that hangs from the chin to the saddle.
function halter({ f, shape, head }, post) {
  const red = '#8a2018', band = (l0, l1, h) => Array.from({ length: 10 }, (_, k) => {
    const a = k / 10 * Math.PI * 2, c = head(mix(l0, l1, .5 - .5 * Math.cos(a)), h), e = head(mix(l0, l1, .5 - .5 * Math.cos(a)) + 0, h + Math.cos(a), Math.sin(a));
    const way = e.map((v, i) => v - c[i]), t = touch(f, c, way, .006, .3);
    return c.map((v, i) => v + way[i] * t);
  });
  const nose = band(.33, .33, -.02), brow = band(-.005, .02, 0);
  for (const ring of [nose, brow])
    shape.tube(ring, .0125, red, TACK, { closed: true, sides: 5 });
  for (const [k, q] of [[3, 3], [7, 7]]) {
    const line = [0, .33, .67, 1].map(t => nose[k].map((v, i) => mix(v, brow[q][i], t)));
    for (const p of line.slice(1, 3)) {
      const [gx, gy, gz, d] = slope(f, ...p);
      [gx, gy, gz].forEach((g, i) => p[i] -= g * (d - .008));
    }
    shape.tube(line, .011, red, TACK, { sides: 5 });
    shape.tube([brow[q], brow[q].map((v, i) => i === 1 ? v - .05 : v), brow[q].map((v, i) => i === 1 ? v - .15 : v)], [.010, .024, .020], k === 3 ? '#d9a63a' : '#c8862a', TACK, { up: [0, 0, 1], sides: 5 });
  }
  const chin = nose[5], n = 9;
  shape.tube(Array.from({ length: n }, (_, k) => {
    const t = k / (n - 1), sag = Math.sin(t * Math.PI) ** .9, q = chin.map((v, i) => mix(v, post[i], t));
    q[1] -= sag * .34;
    q[0] -= sag * .10;
    const d = f(...q);
    if (d < .03) {
      const [gx, gy, gz] = slope(f, ...q);
      q[0] -= gx * (d - .03) * 1.1;
      q[1] -= gy * (d - .03) * 1.1;
      q[2] -= gz * (d - .03) * 1.1;
    }
    return q;
  }), .010, '#b9a888', TACK, { sides: 4 });
}

// The skin with few triangles: most where it bends and where its colour changes.
function lighten({ p, n, c, i }, most) {
  const count = p.length / 3, looks = new Float32Array(count * 6);
  for (let k = 0; k < count; k++)
    looks.set([n[k * 3], n[k * 3 + 1], n[k * 3 + 2], c[k * 3], c[k * 3 + 1], c[k * 3 + 2]], k * 6);
  return Array.from(MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(i), new Float32Array(p), 3, looks, 6, [.25, .25, .25, .5, .5, .5], null, most * 3, 1)[0]);
}

// Positions are stored as a share of `s` metres, colours as square roots; alpha tells what it is: 0 hair, .5 leather, wood and rope, 1 the cloth.
function parts(shape) {
  const used = [...new Set(shape.i)], at = new Map(used.map((v, k) => [v, k])), n = used.length, s = 2.5;
  const position = new Int16Array(n * 4), normal = new Int8Array(n * 4), color = new Uint8Array(n * 4), uv = new Uint16Array(n * 2);
  used.forEach((v, k) => {
    for (let a = 0; a < 3; a++) {
      position[k * 4 + a] = Math.round(shape.p[v * 3 + a] / s * 32767);
      normal[k * 4 + a] = Math.round(shape.n[v * 3 + a] * 127);
      color[k * 4 + a] = Math.round(Math.sqrt(clamp(shape.c[v * 3 + a])) * 255);
    }
    const [x, y] = [shape.u[v * 2], shape.u[v * 2 + 1]];
    color[k * 4 + 3] = x === HAIR ? 0 : x === TACK ? 128 : 255;
    uv.set(x < 0 ? [0, 0] : [Math.round(clamp(x) * 65535), Math.round(clamp(y) * 65535)], k * 2);
  });
  return { s, position, normal, color, uv, index: Uint16Array.from(shape.i, v => at.get(v)) };
}

function write(file, models) {
  const json = { asset: { version: '2.0' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] }, bin = [];
  let at = 0;
  const put = (data, type, componentType, count, stride, more = {}) => {
    const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength), pad = Buffer.alloc((4 - b.length % 4) % 4);
    json.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: b.length, ...stride && { byteStride: stride } });
    bin.push(b, pad);
    at += b.length + pad.length;
    return json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType, count, type, ...more }) - 1;
  };
  for (const [name, { s, position, normal, color, uv, index }] of Object.entries(models)) {
    const n = position.length / 4, axis = a => Array.from({ length: n }, (_, k) => position[k * 4 + a]), normalized = true;
    const min = [0, 1, 2].map(a => Math.min(...axis(a))), max = [0, 1, 2].map(a => Math.max(...axis(a)));
    const attributes = { POSITION: put(position, 'VEC3', 5122, n, 8, { normalized, min, max }), NORMAL: put(normal, 'VEC3', 5120, n, 4, { normalized }),
      COLOR_0: put(color, 'VEC4', 5121, n, 4, { normalized }), TEXCOORD_0: put(uv, 'VEC2', 5123, n, 4, { normalized }) };
    json.meshes.push({ primitives: [{ attributes, indices: put(index, 'SCALAR', 5123, index.length), extras: { s } }] });
    json.scenes[0].nodes.push(json.nodes.push({ name, mesh: json.meshes.length - 1 }) - 1);
    console.log(name, index.length / 3, 'triangles,', n, 'corners');
  }
  json.buffers.push({ byteLength: at });
  const text = Buffer.from(JSON.stringify(json)), body = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, ' ')]), top = Buffer.alloc(20), mid = Buffer.alloc(8);
  top.write('glTF');
  top.writeUInt32LE(2, 4);
  top.writeUInt32LE(28 + body.length + at, 8);
  top.writeUInt32LE(body.length, 12);
  top.write('JSON', 16);
  mid.writeUInt32LE(at, 0);
  mid.write('BIN\0', 4);
  fs.writeFileSync(file, Buffer.concat([top, body, mid, ...bin]));
}

await MeshoptSimplifier.ready;
write(new URL('../public/models/camel.glb', import.meta.url), Object.fromEntries(Object.entries({ 'camel-stand': STAND, 'camel-graze': GRAZE, 'camel-rest': REST }).map(([name, pose], k) => {
  const a = animal(pose, seeded(41 + k));
  a.shape.i = lighten(a.shape, SKIN);
  finish(a);
  halter(a, saddle(a));
  return [name, parts(a.shape)];
})));
