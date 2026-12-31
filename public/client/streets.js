import * as THREE from 'three';
import { Batch, BOX, CYL, M, seeded, canvasTex } from './kit.js';
import { height as roadY, lift } from '../shared/surface.js';
import { pbr } from './assets.js';
import { Town, realTown } from './city.js';
import { Props, streetKinds, lathe } from './props.js';
import { paving } from './paving.js';
import { Life } from './streetlife.js';
import { event } from './event.js';
import { dress } from './dress.js';

// What every city shares: pavements, side streets, rows of houses, street furniture, people and the real quarters behind.
// Lengths along the track are in metres (u), d is the distance from the centre line, right side positive.
// Cross-section of a street: kerb at the wall, a strip for parked cars and trees, the pavement, then the houses.
// A city (C) says what stands where; every function it gives receives E, the tools made here:
//   kind(E)(u, side): name of the zone; open: zones without houses; front: distance from the wall to the houses, per zone;
//   empty(E)(x, z): places kept free; gap, lane: spacing and width of side streets; joint(E)(u, side): may one start here;
//   extra(E, add): side streets at fixed places; run(kind, E): size of the houses; house(E): builds one of them;
//   strip(kind): 'cars', 'walk' or null for the strip at the kerb; furnish, marks: called with E; sights(E): returns update(time, dt);
//   town: how the real quarters look; flat: the road is a bridge and the streets lie at height 0 below it.
//   shopLight: how much light lit shop windows throw on the street, against white paper; none without it.
export const KERB = .16;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const smooth = (a, b, v) => {
  v = clamp((v - a) / (b - a), 0, 1);
  return v * v * (3 - 2 * v);
};

export const std = o => new THREE.MeshStandardMaterial(o);
export function streets({ scene, tr, low, height, dist, taken, water, night, scatter, feet = [] }, C) {
  const rnd = seeded(C.seed);
  const W = tr.wall;
  const L = tr.len;
  const town = new Town(!!night);
  const B = {};
  const bt = k => B[k] ||= new Batch();
  const spots = [];
  const rails = [];
  const parcels = [];
  const movers = [];
  const pick = l => l[Math.floor(rnd() * l.length)];
  const wrap = u => ((u % L) + L) % L;
  const within = (u, [a, b], m = 0) => {
    const q = wrap(u - a + m);
    return q <= wrap(b - a) + 2 * m;
  };
  // Point beside the road: x, z, height of the road, heading of the road.
  const pos = (u, d) => {
    const f = wrap(u) / tr.ds, i = Math.floor(f) % tr.N, j = (i + 1) % tr.N, t = f - Math.floor(f), l = v => v[i] + (v[j] - v[i]) * t;
    let tx = l(tr.TX), tz = l(tr.TZ);
    const n = Math.hypot(tx, tz);
    tx /= n;
    tz /= n;
    return { x: l(tr.X) - tz * d, z: l(tr.Z) + tx * d, y: C.flat && Math.abs(d) > W + .6 ? 0 : l(tr.Y) + lift(tr, f, d), a: Math.atan2(tx, tz), tx, tz };
  };
  // Curvature, above zero where the road turns right (tr.K counts the other way), so bend(u) * s > 0 on the inner side of a bend.
  const facing = (p, s) => Math.atan2(s * p.tz, -s * p.tx), bend = u => -tr.K[Math.floor(wrap(u) / tr.ds) % tr.N];
  const E = { scatter, scene, tr, low, height, dist, taken, water, night, rnd, pick, W, L, town, spots, posts: [], rails, parcels, movers, bt, wrap, within, pos, facing, bend, KERB };
  const kindAt = E.kindAt = C.kind(E);
  const open = E.open = k => C.open.includes(k);
  const FRONT = C.front;
  const frontOf = E.frontOf = k => FRONT[k] || 10;
  // The strip at the kerb where cars stand lies lower than the pavement.
  const step = E.step = (u, s, d) => d > .33 && d < 2.91 && C.strip(kindAt(u, s)) ? .05 : KERB;
  // Eyes on the road are two metres up, the barrier hides what is low behind it. Tall things and those on open ground remain.
  const seen = (x, y, z, top) => {
    const [d, k] = dist(x, z), o = d - W;
    return o > .5 && y + top > tr.Y[k] + 1 - .36 * o;
  };
  const life = new Life(scene, tr.id, { seed: C.seed + 1, low, night, seen });
  // Legs of the gates over the road: nobody stands in them.
  for (const [x, z, r] of feet)
    life.room.disc(x, z, r);
  // --- surfaces
  const { mPave, mSett, mAsph, mStone, mPaint, mCycle, mPatch } = paving(tr.id);
  const mSand = std({ ...pbr('plaster'), color: '#cbb48c' });
  const mLawn = std({ ...pbr('grass'), color: '#93ab66' });
  const strips = new Map();
  const sheet = (mat, grid, per) => {
    const q = strips.get(mat) || strips.set(mat, { p: [], u: [], i: [] }).get(mat), n = grid[0].length, k0 = q.p.length / 3;
    // Surfaces that are worked out in the shader count in metres.
    if (mat.userData.metric)
      per = 1;
    for (const row of grid)
      for (const [x, y, z, a, b] of row) {
        q.p.push(x, y, z);
        q.u.push(a / per, b / per);
      }
    for (let r = 0; r < grid.length - 1; r++)
      for (let c = 0; c < n - 1; c++) {
        const a = k0 + r * n + c;
        q.i.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
  };
  // A long strip beside the road: prof lists [d, y above the road] outwards.
  const band = (mat, u0, u1, s, prof, per = 3, step = 3) => {
    const len = wrap(u1 - u0) || L, n = Math.max(1, Math.round(len / step)), g = [];
    for (let r = 0; r <= n; r++) {
      const u = u0 + len * r / n;
      let acc = 0;
      g.push(prof.map(([d, y], c) => {
        if (c)
          acc += Math.hypot(d - prof[c - 1][0], y - prof[c - 1][1]);
        const p = pos(u, s * d);
        return [p.x, p.y + y, p.z, acc, u];
      }));
      if (s > 0)
        g.at(-1).reverse();
    }
    sheet(mat, g, per);
  };
  const flat = (mat, u0, u1, d0, d1, y) => {
    const n = Math.max(1, Math.round((u1 - u0) / 3)), g = [];
    const m = Math.max(1, Math.ceil(Math.abs(d1 - d0) / 1.1)), D = Array.from({ length: m + 1 }, (_, i) => d0 + (d1 - d0) * i / m);
    for (let r = 0; r <= n; r++)
      g.push(D.map(d => {
        const v = u0 + (u1 - u0) * r / n, p = pos(v, d);
        return [p.x, roadY(tr, wrap(v) / tr.ds, d, true) + y, p.z, d, u0 + (u1 - u0) * r / n];
      }).reverse());
    sheet(mat, g, 3);
  };
  const slab = (mat, x0, z0, x1, z1, f, per = 4, cell = 6, lift = .06) => {
    const nx = Math.max(1, Math.round((x1 - x0) / cell));
    const nz = Math.max(1, Math.round((z1 - z0) / cell));
    const P2 = (x, z) => [x, height(x, z) + lift, z, x, z];
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const X = x0 + (x1 - x0) * i / nx;
        const Z = z0 + (z1 - z0) * j / nz;
        const X2 = x0 + (x1 - x0) * (i + 1) / nx;
        const Z2 = z0 + (z1 - z0) * (j + 1) / nz;
        if (![[X, Z], [X2, Z], [X, Z2], [X2, Z2]].every(q => f(...q)))
          continue;
        sheet(mat, [[P2(X, Z), P2(X2, Z)], [P2(X, Z2), P2(X2, Z2)]], per);
      }
  };
  const block = (k, x, y, z, a, w, h, d, col, u = 4) => {
    const g = BOX.clone(), uv = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const side = Math.abs(n.getX(i)) > .5 ? d : w;
      uv.setXY(i, uv.getX(i) * side / u, uv.getY(i) * (Math.abs(n.getY(i)) > .5 ? d : h) / u);
    }
    bt(k).add(g, M(x, y, z, a, w, h, d), col);
  };
  // --- props
  const M2 = Object.assign(materials(night, tr.id), C.mats?.(E)), props = new Props(scene, M2, low, life, tr.id);
  streetKinds(props);
  C.props?.(props, E);
  const { crowd, stock, traffic } = life;
  // What people do in a street; the lists are for person(), and props.put() takes the names too.
  const standing = ['idle', 'idle', 'phone', 'talk', 'talk', 'pockets', 'crossed', 'hips', 'film', 'point', 'call'], sitting = ['sit'], walking = ['walk'];
  const person = (l, x, y, z, a) => life.person(life.pick(l.length ? l : standing), x, y, z, a);
  // How much the road climbs for somebody who looks along a.
  const climb = (x, z, a) => {
    const k = dist(x, z)[1], n = (k + 1) % tr.N;
    return (tr.Y[n] - tr.Y[k]) / tr.ds * (Math.sin(a) * tr.TX[k] + Math.cos(a) * tr.TZ[k]);
  };
  let feast = null;
  const parked = (x, y, z, a) => {
    const [d, k] = dist(x, z), s = (x - tr.X[k]) * -tr.TZ[k] + (z - tr.Z[k]) * tr.TX[k] > 0 ? 1 : -1;
    if (d > W + 3 || feast.heat(k * tr.ds, s) < .5)
      traffic.park(x, y, z, a, { grade: climb(x, z, a) });
  };
  const terrace = (u, s, F, awn) => {
    const { rnd } = life, col = life.pick(['#7c241b', '#b08a3c', '#264a38', '#b8a88a', '#2f4660']), n = 5 + Math.floor(rnd() * 4), put = (name, x, y, z, ry, o) => stock.put(name, x, y + KERB, z, ry, o);
    for (let k = 0; k < n; k++)
      for (const row of F > 8 ? [1.3, 3.1] : [1.2]) {
        const p = pos(u + (k - n / 2) * 1.75, s * (W + F - row)), a = p.a;
        put('table', p.x, p.y, p.z, rnd() * 6, {});
        for (const q of [-1, 1]) {
          const x = p.x + Math.sin(a) * q * .62, z = p.z + Math.cos(a) * q * .62, f = Math.atan2(-Math.sin(a) * q, -Math.cos(a) * q) + (rnd() - .5) * .3;
          put('chair', x, p.y, z, f, { a: col });
          if (rnd() < .55 && seen(x, p.y, z, 1.4))
            crowd.put(rnd, x, p.y + KERB, z, f, rnd() < .7 ? 'table' : 'sit');
        }
      }
    for (const q of [-(n / 2 + .6), n / 2 - .1]) {
      const p = pos(u + q * 1.75, s * (W + F - 2.2));
      put('planter', p.x, p.y, p.z, p.a, { a: '#24352c' });
    }
    if (F < 7)
      return;
    const m = pos(u + n * .9 + .8, s * (W + F - 3.4)), h = pos(u - .85, s * (W + F - 2.2));
    put('menu', m.x, m.y, m.z, m.a + Math.PI, {});
    put('heater', h.x, h.y, h.z, 0, {});
    if (awn)
      for (const k of [-.3, .3]) {
        const p = pos(u + k * n * 1.75, s * (W + F - 3.1));
        put('parasol', p.x, p.y, p.z, rnd() * 6, { a: col, b: '#e2dccb' });
      }
  };
  Object.assign(E, { sheet, band, flat: flat, slab, block, props, M2, person, standing, walking, sitting, parked, terrace, mats: { mPave, mSett, mAsph, mStone, mSand, mLawn, mCycle, mPatch, mPaint } });
  // --- side streets: a gap in the row of houses with a crossing in front of it
  const joints = [];
  const joint = (u, s, w = 14) => joints.push({ u: wrap(u), s, w });
  for (const s of [-1, 1]) {
    let last = -99;
    for (let u = 20; u < L - 20; u += 3) {
      const k = kindAt(u, s);
      if (open(k)) {
        if (last > 0 && u - last > 40)
          last = u - 40;
        continue;
      }
      const gap = C.gap(k);
      if (u - last < gap || Math.abs(bend(u)) > .012 || open(kindAt(u + 26, s)) || open(kindAt(u - 26, s)) || C.joint && !C.joint(E)(u, s))
        continue;
      joint(u, s, C.lane(k));
      last = u;
    }
  }
  C.extra?.(E, (u, s, w) => {
    for (let k = joints.length - 1; k >= 0; k--)
      if (joints[k].s === s && Math.abs(joints[k].u - u) < 48)
        joints.splice(k, 1);
    joints.push({ u: wrap(u), s, w, wide: true });
  });
  E.inside = (x, z) => {
    const k = dist(x, z)[1];
    return (x - tr.X[k]) * -tr.TZ[k] + (z - tr.Z[k]) * tr.TX[k] > 0;
  };
  const empty = E.empty = C.empty?.(E) || (() => false), wet = C.wet || (() => false);
  const lanes = [];
  for (const j of joints) {
    const p = { ...pos(j.u, 0), y: pos(j.u, j.s * (W + 1)).y };
    const k = kindAt(j.u, j.s);
    const F = W + frontOf(k);
    const dx = -p.tz * j.s;
    const dz = p.tx * j.s;
    const metro = j.wide;
    if (open(k)) {
      j.none = true;
      continue;
    }
    const q = s0 => [p.x + dx * s0, p.z + dz * s0];
    let end = F;
    for (let s0 = F; s0 < F + 120; s0 += 4) {
      const [x, z] = q(s0);
      if (dist(x, z)[0] < Math.min(s0 - 1, W + 30) && s0 > F + 8 || wet(x, z) || !metro && empty(x, z))
        break;
      end = s0;
    }
    j.end = end;
    j.p = p;
    j.dx = dx;
    j.dz = dz;
    j.F = F;
    lanes.push(j);
    const hw = j.w / 2;
    const y = s0 => {
      const [x, z] = q(s0), t = smooth(F, F + 26, s0);
      return (p.y + KERB) * (1 - t) + (height(x, z) + .22) * t;
    };
    const g = [];
    const gl = [];
    const gr = [];
    for (let s0 = W + 2.8; s0 <= end; s0 += 4) {
      const [x, z] = q(s0), P3 = (o, h) => [x + p.tx * o, y(s0) + h, z + p.tz * o, o, s0], road = hw - 2.2;
      const row = l => j.s > 0 ? l : l.reverse();
      g.push(row([P3(-road, .02), P3(road, .02)]));
      if (s0 > F - 1) {
        gl.push(row([P3(-hw - .5, .14), P3(-road, .14), P3(-road, .0)]));
        gr.push(row([P3(road, .0), P3(road, .14), P3(hw + .5, .14)]));
      }
    }
    sheet(C.setts?.includes(k) ? mSett : mAsph, g, 3);
    if (gl.length > 1) {
      sheet(mPave, gl, 3);
      sheet(mPave, gr, 3);
    }
    j.y = y;
    j.q = q;
    j.hw = hw;
  }
  // --- houses
  const tiles = {};
  E.tileMat = c => tiles[c] ||= std({ ...pbr(C.tiles || 'plaster'), color: c, side: 2 });
  const blocked = (pts, own) => pts.some(([x, z]) => dist(x, z)[0] < own || empty(x, z) || wet(x, z) || taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2]) || parcels.some(o => inPoly(o.poly, x, z)));
  const area = p => p.reduce((s, a, i) => {
    const b = p[(i + 1) % p.length];
    return s + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;
  const inPoly = (p, x, z) => {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])
        c = !c;
    return c;
  };
  Object.assign(E, { lanes, blocked, area, inPoly, setts: C.setts });
  const house = C.house(E);
  for (const s of [-1, 1]) {
    // Runs of houses between open places and side streets.
    const cuts = lanes.filter(j => j.s === s).map(j => [j.u - j.w / 2, j.u + j.w / 2, j]), marks = [];
    for (let u = 0; u < L; u += 2)
      marks.push(!open(kindAt(u, s)) && !cuts.some(([a, b]) => u > a - 1 && u < b + 1 || u + L < b || u - L > a));
    const zero = marks.findIndex((m, i) => !m && marks[(i + 1) % marks.length]);
    if (zero < 0)
      continue;
    for (let i = 1; i <= marks.length; i++) {
      const k0 = (zero + i) % marks.length;
      if (!marks[k0])
        continue;
      let n = 0;
      while (marks[(k0 + n) % marks.length] && n < marks.length)
        n++;
      let u = k0 * 2, end = u + n * 2 - 2;
      i += n;
      const cut0 = cuts.find(c => Math.abs(wrap(c[1] - u + 5) - 5) < 5), cut1 = cuts.find(c => Math.abs(wrap(c[0] - end + 5) - 5) < 5);
      if (cut0)
        u += wrap(cut0[1] - u + 9) - 9;
      if (cut1)
        end += wrap(cut1[0] - end + 9) - 9;
      if (end - u < 9)
        continue;
      const kind = kindAt((u + end) / 2, s), R = C.run(kind, E), F = W + frontOf(kind), total = end - u, want = R.want, sizes = [];
      let sum = 0;
      const factor = v => Math.max(.35, 1 - bend(v) * s * F); // the front is longer than the road outside a bend
      for (let v = u; v < end;) {
        const w = (want * (.75 + rnd() * .6)) / factor(v);
        sizes.push(w);
        sum += w;
        v += w;
      }
      const scale = total / sum;
      let v = u;
      sizes.forEach((w0, k) => {
        const w = w0 * scale, a = v, b = v + w;
        v = b;
        const steps = Math.abs(bend((a + b) / 2)) * w * w > 2.4 ? 3 : Math.abs(bend((a + b) / 2)) * w * w > .8 ? 2 : 1;
        const inner = bend((a + b) / 2) * s;
        let D = R.deep + rnd() * 3;
        if (inner > 1e-4)
          D = Math.min(D, 1 / inner - F - 5);
        if (D < 6)
          return;
        const front = Array.from({ length: steps + 1 }, (_, i) => {
          const p = pos(a + w * i / steps, s * F);
          return [p.x, p.z];
        });
        const y = Math.min(pos(a, s * F).y, pos(b, s * F).y) + KERB;
        const first = k === 0 && cut0;
        const lastOne = k === sizes.length - 1 && cut1;
        const tower = R.tower && (first || lastOne) && rnd() < R.tower;
        let back;
        for (; D >= 6; D -= 2) {
          const p = pos(b, s * (F + D)), q = pos(a, s * (F + D));
          back = [[p.x, p.z], [q.x, q.z]];
          const c = [[(p.x + q.x) / 2, (p.z + q.z) / 2], [(p.x + front[0][0]) / 2, (p.z + front[0][1]) / 2]];
          if (!blocked([...back.map(e => [e[0] * .96 + c[1][0] * .04, e[1] * .96 + c[1][1] * .04]), ...c], F - 1))
            break;
          back = null;
        }
        if (!back)
          return;
        // A canted corner at every crossing.
        const cant = (l, i, j, m) => {
          const A = l[i], q = Math.hypot(l[j][0] - A[0], l[j][1] - A[1]);
          return [A[0] + (l[j][0] - A[0]) * m / q, A[1] + (l[j][1] - A[1]) * m / q];
        };
        let corner = null;
        const len = Math.hypot(front[0][0] - front.at(-1)[0], front[0][1] - front.at(-1)[1]);
        if (first && len > 8 && R.cant !== 0) {
          corner = front[0];
          const p1 = cant([front[0], back[1]], 0, 1, 3), p2 = cant(front, 0, 1, 3);
          front.splice(0, 1, p1, p2);
        }
        if (lastOne && len > 8 && R.cant !== 0) {
          corner = front.at(-1);
          const p1 = cant([front.at(-1), back[0]], 0, 1, 3), p2 = cant([front.at(-1), front.at(-2)], 0, 1, 3);
          front.splice(-1, 1, p2, p1);
        }
        const T = tower && corner && [(corner[0] * .55 + (front[first ? 0 : front.length - 1][0] + front[first ? 1 : front.length - 2][0]) / 2 * .45), (corner[1] * .55 + (front[first ? 0 : front.length - 1][1] + front[first ? 1 : front.length - 2][1]) / 2 * .45)];
        house(front, back, y, kind, { u: (a + b) / 2, s, w, D, tower: T, corner: !!(first || lastOne), shop: first || lastOne ? true : undefined });
        if ((first || lastOne || rnd() < .18) && w > 9 && R.terrace !== 0)
          terrace((a + b) / 2 + (first ? 2 : lastOne ? -2 : 0), s, F - W, rnd() < .5);
      });
    }
  }
  // Both sides of every side street.
  for (const j of lanes) {
    const kind = kindAt(j.u, j.s);
    const R = C.run(kind, E);
    const old = !!R.small;
    const first = j.F + (old ? 13 : 17) + (R.deep > 18 ? R.deep - 14 : 0);
    for (const e of [-1, 1])
      for (let a = first; a < j.end - 8;) {
        const w = (old ? 10 : 15) + rnd() * 6;
        const b = Math.min(a + w, j.end);
        const D = 10 + rnd() * 3;
        const pt = (s0, o) => {
          const [x, z] = j.q(s0);
          return [x + j.p.tx * o * e, z + j.p.tz * o * e];
        };
        const front = [pt(a, j.hw + .4), pt(b, j.hw + .4)];
        let back = null;
        for (let d = D; d >= 7; d -= 1.5) {
          const q = [pt(b, j.hw + d), pt(a, j.hw + d)];
          if (!blocked([...q, pt((a + b) / 2, j.hw + d / 2), pt((a + b) / 2, j.hw + d)], W + 6)) {
            back = q;
            break;
          }
        }
        if (back) {
          house(front, back, j.y((a + b) / 2) + .12, kind, { side: true, w, shop: rnd() < .5 });
        }
        a = b;
      }
    // A house closes the view at the end when nothing else does.
    if (!j.wide) {
      const [x, z] = j.q(j.end + 1), [x2, z2] = j.q(j.end + 13), t = [j.p.tx, j.p.tz], m = j.hw + 9;
      const f = [[x - t[0] * m, z - t[1] * m], [x + t[0] * m, z + t[1] * m]];
      const bk = [[x2 + t[0] * m, z2 + t[1] * m], [x2 - t[0] * m, z2 - t[1] * m]];
      if (!blocked([...bk, ...f, [(x + x2) / 2, (z + z2) / 2]], W + 6))
        house(f, bk, height(x, z) + .3, kindAt(j.u, j.s), { side: true, end: true, floors: 5, w: 2 * m });
    }
  }
  // --- pavement, kerb, parked cars, trees and furniture along the road
  for (const s of [-1, 1])
    for (let u = 0; u < L; u += 6) {
      const u1 = Math.min(L, u + 6), k = kindAt(u + 3, s), F = open(k) ? FRONT[k] || 9 : frontOf(k) + .6, setback = C.strip(k);
      const to = u1 === L ? 0 : u1, edge = pos(u + 3, s * (W + F));
      // Ground that lies so far below the road that nobody sees it.
      if (C.flat && !seen(edge.x, 0, edge.z, .2))
        continue;
      band(mStone, u, to, s, [[W - .02, -.05], [W, KERB], [W + .32, KERB]].concat(setback ? [[W + .34, .05]] : []));
      if (setback) {
        band(setback === 'cars' ? mSett : mPave, u, to, s, [[W + .34, .05], [W + 2.9, .05]]);
        band(mStone, u, to, s, [[W + 2.9, .05], [W + 2.92, KERB], [W + 3.2, KERB]]);
      }
      band(mPave, u, to, s, [[W + (setback ? 3.2 : .32), KERB], [W + F, KERB]]);
    }
  const jointAt = (u, s, m) => lanes.some(j => j.s === s && Math.abs(wrap(j.u - u + L / 2) - L / 2) < j.w / 2 + m);
  E.jointAt = jointAt;
  feast = event(E, tr.id, life, { deck: !!C.flat });
  const order = dress(E, C, tr.id, life, feast);
  feast.before();
  order.before();
  // Things that stand along the kerb, one call every two metres. sharp: a bend, near: a side street is here.
  for (const s of [-1, 1])
    for (let u = 4, n = 0; u < L - 4; u += 2, n++) {
      const k = kindAt(u, s);
      if (!feast.covered(u, s) && !order.taken(u, s))
        C.furnish(E, { u, n, s, k, F: open(k) ? 9 : frontOf(k), P1: d => pos(u, s * (W + d)), near: jointAt(u, s, 3.5), sharp: Math.abs(bend(u)) > 1 / 75, K: bend(u) * s });
    }
  for (const [x, , z] of spots)
    life.room.disc(x, z, .4);
  // Crossings, stop lines and lights where a side street meets the road.
  const crossings = [];
  if (C.zebra !== 0)
    for (const j of lanes) {
      if (crossings.some(u => Math.abs(wrap(u - j.u + L / 2) - L / 2) < 22) || Math.abs(bend(j.u)) > .012)
        continue;
      crossings.push(j.u);
      const c = j.u + j.w / 2 + 2.6, half = tr.half;
      for (let d = -half + .6; d < half - .4; d += 1.05)
        flat(mPaint, c, c + 3.4, d, d + .52, .012);
      flat(mPaint, c - 2.2, c - 1.75, -half + .4, half - .4, .012);
      order.lights(c, j);
      for (const s of [-1, 1])
        for (let n = 0; n < 3; n++) {
          const e = pos(c + rnd() * 3, s * (W + 1 + rnd() * 1.6));
          if (life.room.free(e.x, e.z, .3))
            person(standing, e.x, e.y + step(c, s, 1), e.z, facing(e, s) + (rnd() - .5));
        }
    }
  C.marks?.(E);
  const move = C.sights(E) || (() => { });
  // --- the real quarters behind the first houses
  const inLane = (x, z) => lanes.some(j => {
    const ax = x - j.p.x, az = z - j.p.z, s0 = ax * j.dx + az * j.dz, o = Math.abs(ax * j.p.tx + az * j.p.tz);
    return s0 > 0 && s0 < j.end + 26 && o < j.hw + 22;
  });
  // Trees in the yards behind the first houses; the real quarters leave room for them.
  const yard = [];
  for (let k = 0; k < (C.yards || 0) * 6 && yard.length < (low ? .4 : 1) * C.yards; k++) {
    const p = pos(rnd() * L, (rnd() < .5 ? -1 : 1) * (W + 16 + rnd() ** 1.5 * 110));
    if (blocked([[p.x, p.z], [p.x + 2.5, p.z], [p.x - 2.5, p.z], [p.x, p.z + 2.5], [p.x, p.z - 2.5]], W + 14) || lanes.some(j => {
      const ax = p.x - j.p.x, az = p.z - j.p.z, s0 = ax * j.dx + az * j.dz;
      return s0 > 0 && s0 < j.end + 6 && Math.abs(ax * j.p.tx + az * j.p.tz) < j.hw + 2;
    }))
      continue;
    yard.push([p.x, p.z]);
    spots.push([p.x, height(p.x, p.z), p.z, .6 + rnd() * .5, pick([3, 4, 5])]);
  }
  const T = C.town;
  if (T)
    realTown(town, tr.id, height, T.pick, { ...T, skip: (x, z, h, p) => low && Math.hypot(x, z) > 900 || T.skip?.(x, z, h, p) || inLane(x, z) || empty(x, z) || yard.some(t => Math.abs(t[0] - x) < 40 && Math.abs(t[1] - z) < 40 && inPoly(p, t[0], t[1])) || p.some(([a, b]) => wet(a, b) || parcels.some(o => Math.abs(o.poly[0][0] - a) < 60 && Math.abs(o.poly[0][1] - b) < 60 && inPoly(o.poly, a, b))) });
  town.build(scene);
  for (const [mat, q] of strips) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2));
    g.setIndex(q.i);
    g.computeVertexNormals();
    const n = g.attributes.normal;
    if (mat !== mStone)
      for (let i = 0; i < n.count; i++)
        if (n.getY(i) < 0)
          n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    mat.side = 2;
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    scene.add(m);
  }
  {
    const g = new THREE.BufferGeometry(), p = [], n = [], u = [], ix = [];
    for (const [x, y, z, ry, w, h] of rails) {
      const k = p.length / 3, dx = Math.cos(ry) * w / 2, dz = -Math.sin(ry) * w / 2;
      p.push(x - dx, y, z - dz, x + dx, y, z + dz, x + dx, y + h, z + dz, x - dx, y + h, z - dz);
      for (let j = 0; j < 4; j++)
        n.push(Math.sin(ry), 0, Math.cos(ry));
      const r = Math.max(1, Math.round(w / 1.1));
      u.push(0, 0, r, 0, r, 1, 0, 1);
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.setIndex(ix);
    const m = new THREE.Mesh(g, M2.balcony);
    m.castShadow = true;
    scene.add(m);
  }
  for (const [k, b] of Object.entries(B))
    if (b.p.length)
      scene.add(b.mesh(M2[k] || M2.plain));
  for (const m of movers) {
    const p = pos(m.u, m.d), a = p.a + (m.v < 0 ? Math.PI : 0);
    if (seen(p.x, p.y, p.z, 1.7))
      crowd.put(life.rnd, p.x, p.y + KERB, p.z, a, 'walk', { speed: Math.abs(m.v), grade: climb(p.x, p.z, a) });
  }
  order.after();
  feast.after();
  props.build();
  life.build();
  let time = 0;
  const held = [];
  // Draws everything once while the race is loading, so nothing is sent to the graphics card in the middle of it.
  const warm = on => {
    life.warm(on);
    if (on)
      scene.traverse(o => {
        if (o.isMesh && (o.frustumCulled || !o.visible)) {
          held.push([o, o.frustumCulled, o.visible]);
          o.frustumCulled = false;
          o.visible = true;
        }
      });
    else
      for (const [o, f, v] of held.splice(0)) {
        o.frustumCulled = f;
        o.visible = v;
      }
  };
  // Ground that belongs to the city; wild plants and rocks keep off it.
  const bare = (x, z) => {
    const [d, k] = dist(x, z), s = (x - tr.X[k]) * -tr.TZ[k] + (z - tr.Z[k]) * tr.TX[k] > 0 ? 1 : -1;
    return d < W + frontOf(kindAt(k * tr.ds, s)) + .8 || empty(x, z) || !!C.bare?.(x, z) || parcels.some(o => Math.abs(o.poly[0][0] - x) < 60 && Math.abs(o.poly[0][1] - z) < 60 && inPoly(o.poly, x, z)) || lanes.some(j => {
      const ax = x - j.p.x, az = z - j.p.z, s0 = ax * j.dx + az * j.dz;
      return s0 > 0 && s0 < j.end + 1 && Math.abs(ax * j.p.tx + az * j.p.tz) < j.hw + .6;
    });
  };
  // Whether a tree that has to give way to a post may stand here.
  const plot = (x, z) => {
    const u = dist(x, z)[1] * tr.ds, s = E.inside(x, z) ? 1 : -1;
    return !feast.covered(u, s) && !order.taken(u, s) && !jointAt(u, s, 1) && life.room.free(x, z, .6);
  };
  const posts = () => [...E.posts, ...life.stock.posts()];
  return { spots, plot, posts, warm, bare, glowing: () => [...life.stock.glowing(), ...town.glowing(C.shopLight)], update: (cam, dt) => {
      time += dt;
      props.update(cam.position);
      life.update(cam, dt);
      move(time, dt);
    } };
}

function materials(night, id) {
  const v = { vertexColors: true }, vi = o => std({ vertexColors: true, ...o });
  const rail = canvasTex(128, 128, x => {
    x.clearRect(0, 0, 128, 128);
    x.strokeStyle = '#fff';
    x.lineWidth = 8;
    x.strokeRect(-9, 6, 146, 117);
    x.lineWidth = 5;
    for (const o of [16, 48, 80, 112]) {
      x.beginPath();
      x.moveTo(o, 0);
      x.lineTo(o, 128);
      x.stroke();
    }
    for (const o of [32, 96])
      for (const y of [36, 64, 92]) {
        x.beginPath();
        x.arc(o, y, 12, 0, 7);
        x.stroke();
      }
  });
  const fence = canvasTex(256, 128, x => {
    x.clearRect(0, 0, 256, 128);
    x.strokeStyle = '#fff';
    x.lineWidth = 8;
    x.strokeRect(5, 5, 246, 100);
    x.lineWidth = 5;
    for (let i = 1; i < 15; i++) {
      x.beginPath();
      x.moveTo(i * 17, 5);
      x.lineTo(i * 17, 105);
      x.stroke();
    }
  });
  const bikeSign = canvasTex(128, 216, x => {
    x.clearRect(0, 0, 128, 216);
    x.strokeStyle = x.fillStyle = 'rgba(232,230,222,.86)';
    x.lineWidth = 8;
    for (const o of [30, 98]) {
      x.beginPath();
      x.arc(o, 160, 25, 0, 7);
      x.stroke();
    }
    x.beginPath();
    x.moveTo(30, 160);
    x.lineTo(50, 112);
    x.lineTo(88, 112);
    x.lineTo(62, 160);
    x.lineTo(30, 160);
    x.moveTo(62, 160);
    x.lineTo(46, 100);
    x.moveTo(98, 160);
    x.lineTo(82, 92);
    x.lineTo(98, 90);
    x.stroke();
    x.beginPath();
    x.moveTo(64, 6);
    x.lineTo(104, 50);
    x.lineTo(76, 44);
    x.lineTo(76, 76);
    x.lineTo(52, 76);
    x.lineTo(52, 44);
    x.lineTo(24, 50);
    x.fill();
  });
  const word = (t, bg, fg, w, h, font) => canvasTex(w, h, x => {
    x.fillStyle = bg;
    x.fillRect(0, 0, w, h);
    x.strokeStyle = fg;
    x.lineWidth = h * .03;
    x.strokeRect(h * .06, h * .06, w - h * .12, h - h * .12);
    x.fillStyle = fg;
    x.font = font;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(t, w / 2, h * .55);
  }, false);
  const p = o => new THREE.MeshPhysicalMaterial(o);
  const car = { paint: p({ metalness: .45, roughness: .36, clearcoat: 1, clearcoatRoughness: .05 }), glass: p({ color: '#07090b', roughness: .05, clearcoat: 1 }), dark: std({ color: '#070708', roughness: .75 }), trim: std({ color: '#0d0d0e', roughness: .4 }), metal: std({ color: '#b5b9bd', metalness: 1, roughness: .25 }), lamp: std({ color: '#cfd6dc', roughness: .1 }), tail: std({ color: '#5a0806', roughness: .25 }), lens: std({ color: '#1a1c1e', roughness: .1 }), plate: std({ color: '#d9d9d2', roughness: .5 }), tyre: std({ color: '#0e0e0f', roughness: .85 }), rim: std({ color: '#8d9195', metalness: .8, roughness: .35 }), disc: std({ color: '#777', metalness: 1, roughness: .4 }), cal: std({ color: '#222' }) };
  const lake = o => std({ color: '#33453f', roughness: .08, metalness: .1, envMapIntensity: 1.1, ...o });
  return { lake: lake(), stone: vi({ ...pbr('concrete'), roughness: 1 }), dark2: vi({ roughness: .35 }), metal: vi({ metalness: .9, roughness: .3 }), zebra: vi({ roughness: .7 }), adframe: vi({ metalness: .4, roughness: .5 }), beacon: vi({ emissive: '#ff2a14', emissiveIntensity: 3 }), brick: vi({ ...pbr('brick') }), wood: vi({ ...pbr('bark', .5) }), plain: vi({ roughness: .78 }), iron: vi({ metalness: .35, roughness: .55 }), paint: vi({ roughness: .55, side: 2 }), glow: vi({ emissive: id === 'paris' ? '#ff9a48' : '#ffb45e', emissiveIntensity: night ? 1.5 : id === 'paris' ? 1 : .08, roughness: .4 }), glass: p({ ...v, roughness: .06, transparent: true, opacity: .32, side: 2 }), pane: vi({ roughness: .08, metalness: .3 }), cloth: vi({ roughness: .95, side: 2 }), zinc: vi({ metalness: .5, roughness: .42 }), metalwall: vi({ metalness: .6, roughness: .5 }), concrete: vi({ ...pbr('plaster') }), blocks: vi({ ...pbr('blocks') }), metro: vi({ map: word('SUBWAY', '#14171a', '#f1f0ea', 512, 118, '800 96px "Sofia Sans Extra Condensed"'), roughness: .5 }), water: std({ color: '#a8c4c8', roughness: .1, metalness: .2, transparent: true, opacity: .7 }),
    mark: std({ map: bikeSign, transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), railing: std({ map: fence, color: '#9aa0a5', alphaTest: .4, side: 2, metalness: .7, roughness: .4 }), balcony: std({ map: rail, color: '#141517', alphaTest: .4, side: 2, metalness: .5, roughness: .5, alphaToCoverage: true }), ...Object.fromEntries(Object.entries(car).map(([k, m]) => ['c-' + k, m])) };
}

export function statue(b, x, y, z, s, c) {
  b.add(lathe([[.42, 0], [.46, .1], [.36, .5], [.28, 1.05], [.33, 1.35], [.28, 1.6], [.12, 1.7], [.1, 1.76]], 12), M(x, y, z, 0, s), c);
  b.add(new THREE.SphereGeometry(.16, 12, 10), M(x, y + 1.9 * s, z, 0, s), c);
  for (const q of [-1, 1])
    b.add(CYL, M(x + q * .28 * s, y + 1.45 * s, z, 0, .075 * s, .75 * s, .075 * s, 0, q > 0 ? -.6 : 2.6), c);
}
