import * as THREE from 'three';
import { Batch, BOX, CYL, M, seeded } from './kit.js';
import { STYLE, inset } from './city.js';
import { lathe } from './props.js';
import { model } from './models.js';
import { own } from './assets.js';
import { adorn, carved } from './carving.js';
import { streets, statue, clamp, smooth, KERB } from './streets.js';
import { lift } from '../shared/surface.js';

// Paris: a river bank, a garden before the tower, a square, boulevards, a park and an old quarter.
const WATER = -2.6, FAR = -222, GAP = 14;
// Where things are, by the nearest point of the road; shared by the ground and the streets.
export function plan(tr) {
  const near = (x, z) => {
    let b = 1e9, k = 0;
    for (let i = 0; i < tr.N; i++) {
      const d = (tr.X[i] - x) ** 2 + (tr.Z[i] - z) ** 2;
      if (d < b) {
        b = d;
        k = i;
      }
    }
    return k * tr.ds;
  };
  const P = { quay: [near(-318, -40), near(322, -66)], garden: [near(-118, -86), near(66, -76)], plaza: [near(268, -92), near(318, 86)], park: [near(48, 158), near(-116, 176)], metro: 205, arch: near(-292, 92) };
  // The river bank follows the road, then runs straight.
  const line = [];
  const end = P.quay[1] + (P.quay[1] < P.quay[0] ? tr.len : 0);
  for (let u = P.quay[0]; u <= end; u += 4) {
    const i = Math.floor(u / tr.ds) % tr.N, x = tr.X[i] + tr.TZ[i] * (tr.wall + GAP), z = tr.Z[i] - tr.TX[i] * (tr.wall + GAP);
    if (tr.TX[i] > .5 && (!line.length || x > line.at(-1)[0] + 1))
      line.push([x, z]);
  }
  line.unshift([-2600, line[0][1]]);
  line.push([2600, line.at(-1)[1]]);
  P.line = line;
  P.bank = x => {
    let k = 1;
    while (k < line.length - 1 && line[k][0] < x)
      k++;
    const [a, b] = [line[k - 1], line[k]];
    return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
  };
  P.dip = (x, z) => 8 * smooth(P.bank(x) + 4.5, P.bank(x) + 1, z) * (1 - smooth(FAR + 1, FAR - 4, z));
  return P;
}

export const build = ctx => {
  const { tr } = ctx, P = plan(tr);
  return streets(ctx, {
    seed: 1889, open: ['quay', 'garden', 'square', 'park'], front: { grand: 10.5, old: 5.6, plaza: 13, quay: 14 }, setts: ['old'],
    kind: ({ within }) => (u, s) => {
      if (s < 0)
        return within(u, P.quay) ? 'quay' : within(u, P.plaza, 10) ? 'plaza' : within(u, [P.park[1] + 40, P.quay[0]], 0) ? 'old' : 'grand';
      return within(u, P.garden) ? 'garden' : within(u, P.plaza) ? 'square' : within(u, P.park) ? 'park' : within(u, [P.park[1], P.garden[0]]) ? 'old' : 'grand';
    },
    gap: k => k === 'old' ? 62 : 84, lane: k => k === 'old' ? 9 : 14, joint: ({ wrap, L }) => (u) => Math.abs(wrap(u - P.arch + L / 2) - L / 2) >= 34,
    // The elevated line crosses the road twice; its street stays free on both sides.
    extra: (E, add) => {
      E.cross = [];
      for (let i = 0; i < tr.N; i++) {
        const a = tr.X[i] - P.metro, b = tr.X[(i + 1) % tr.N] - P.metro;
        if (a * b <= 0 && Math.abs(tr.Z[i]) < 260)
          E.cross.push(i * tr.ds);
      }
      for (const u of E.cross)
        for (const s of [-1, 1])
          add(u, s, 20);
    },
    // Places without houses: the garden, the park, the square and the ground under the elevated line.
    empty: E => {
      const { dist, within, inside, W } = E;
      const loop = (x, z) => {
        const [d, k] = dist(x, z);
        if (d < W + 8.5 || z < 118 || !within(k * tr.ds, P.park, 30))
          return false;
        return (x - tr.X[k]) * -tr.TZ[k] + (z - tr.Z[k]) * tr.TX[k] > 0;
      };
      E.P = P;
      E.loop = loop;
      return (x, z) => x > -128 && x < 74 && z > -90 && z < 100 || loop(x, z) || Math.hypot(x - 268, z - 4) < 66 && inside(x, z) || Math.abs(x - P.metro) < 9.5 && z < 255;
    },
    wet: (x, z) => z < P.bank(x) + 12 && z > FAR - 4,
    run: k => k === 'old' ? { want: 11, deep: 11, small: 1 } : { want: 17, deep: 14, tower: .75 },
    strip: k => k === 'old' ? null : k === 'quay' || k === 'grand' ? 'cars' : 'walk',
    house, furnish, marks, sights, mats,
    town: { mansard: 1, pick: h => h > 34 ? 'office' : 'stone', skip: (x, z, h, p) => Math.abs(x - P.metro) < 24 && Math.abs(z) < 260 || p.some(([a, b]) => b > FAR - 6 && b < P.bank(a) + 14) },
  });
};

// Smooth ashlar for the great arch, the pictures that house fronts wear too.
const mats = () => {
  const picture = (part, space) => {
    const t = own(new THREE.Texture(model(`wall-ashlar-${part}.webp`)));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = space;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return {
    ashlar: new THREE.MeshStandardMaterial({
      vertexColors: true, map: picture('c', THREE.SRGBColorSpace), normalMap: picture('n', THREE.NoColorSpace), normalScale: new THREE.Vector2(1.7, 1.7), roughness: .86,
    }),
    carved: carved(),
  };
};

const house = ({ pick, rnd, area, parcels, town, block, bt, rails, props }) => {
  const S = STYLE, STONEC = '#d3cab8';
  // front: points of the street side in order; back: two far corners. y: pavement height.
  return function house(front, back, y, kind, o = {}) {
    let poly = [...front, ...back];
    const mid = [(front[0][0] + front.at(-1)[0]) / 2, (front[0][1] + front.at(-1)[1]) / 2];
    const bm = [(back[0][0] + back[1][0]) / 2, (back[0][1] + back[1][1]) / 2];
    if (area(poly) < 0)
      poly.reverse();
    parcels.push({ poly });
    const old = kind === 'old';
    const st = old ? pick(['old', 'old', 'old', 'stone', 'brick']) : rnd() < .93 ? 'stone' : 'office';
    const s = S[st];
    const col = pick(s.tint);
    const seed = Math.floor(rnd() * 997) / 997;
    const shop = o.shop ?? (rnd() < (old ? .75 : .85)) ? 4.3 : 0;
    const fl = o.floors || (old ? 3 + Math.floor(rnd() * 3) : 5 + (rnd() < .3 ? 1 : 0));
    const lift = shop ? shop + .4 : 0;
    const y0 = y + lift - (shop ? 0 : .3);
    const hh = fl * s.floor;
    const top = y0 + hh;
    const base = y - 2;
    if (shop)
      town.walls(st, poly, y - .1, lift + .1, col, seed, { kind: 1, bay: 4.2 });
    else
      town.walls('stone', poly, base, 2 - .3, '#b9b0a0', seed, { kind: 3 });
    town.walls(st, poly, y0, hh, col, seed);
    // Everything that stands out from the front is real geometry.
    const crown = st === 'brick' ? '#b9ab98' : st === 'office' ? '#a9a8a4' : '#ddd5c6';
    const edges = front.slice(1).map((b, i) => {
      const a = front[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      let nx = dz / l, nz = -dx / l;
      if (nx * (bm[0] - a[0]) + nz * (bm[1] - a[1]) > 0) {
        nx = -nx;
        nz = -nz;
      }
      return { a, b, l, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, nx, nz, ry: Math.atan2(nx, nz), tx: dx / l, tz: dz / l };
    }).filter(e => e.l > 1);
    const bar = (e, out, up, h, th, c, k = 'concrete', len = e.l + out) => block(k, e.x + e.nx * (out - th / 2), up, e.z + e.nz * (out - th / 2), e.ry, len, h, th, c);
    for (const e of edges) {
      if (shop)
        bar(e, .32, y0 - .28, .30, .6, crown);
      bar(e, .55, top - .1, .42, .95, crown);
      bar(e, .34, top - .42, .32, .6, crown);
      if (!old)
        bar(e, .16, y0 + s.floor - .1, .16, .3, crown);
      const bays = Math.max(1, Math.round(e.l / s.bay));
      const bw = e.l / bays;
      const bx = k => [e.a[0] + e.tx * (k + .5) * bw, e.a[1] + e.tz * (k + .5) * bw];
      if (st === 'stone') {
        for (const f of [1, fl - 1]) {
          const up = y0 + f * s.floor;
          bar(e, .85, up + .02, .15, 1, '#d6cdbb');
          rails.push([e.x + e.nx * .8, up + .17, e.z + e.nz * .8, e.ry, e.l, 1]);
          for (let k = 0; k < bays; k += 1) {
            const [x, z] = bx(k);
            block('concrete', x + e.nx * .3 + e.tx * .9, up - .5, z + e.nz * .3 + e.tz * .9, e.ry, .2, .5, .7, crown);
          }
        }
        for (let f = 0; f < fl; f++)
          if (f !== 1 && f !== fl - 1)
            for (let k = 0; k < bays; k++) {
              const [x, z] = bx(k);
              rails.push([x + e.nx * .12, y0 + f * s.floor + s.floor * .16, z + e.nz * .12, e.ry, bw * .46, .85]);
            }
      }
      if (st === 'old')
        for (let f = 0; f < fl; f++)
          for (let k = 0; k < bays; k++) {
            const [x, z] = bx(k);
            if (f && rnd() < .5)
              rails.push([x + e.nx * .1, y0 + f * s.floor + s.floor * .22, z + e.nz * .1, e.ry, bw * .42, .7]);
            if (rnd() < .14)
              block('plain', x + e.nx * .22, y0 + f * s.floor + s.floor * .2, z + e.nz * .22, e.ry, bw * .36, .26, .22, pick(['#a83b34', '#c9742f', '#5d7a3c', '#b85a7a']));
          }
      if (shop) {
        const n = Math.max(1, Math.round(e.l / 4.2));
        const c = pick(['#7c2a22', '#1f4636', '#28405a', '#b08a3c', '#d9cfba', '#3a3d40']);
        const gate = e.l > 9 && rnd() < .5 ? Math.floor(rnd() * n) : -1;
        for (let k = 0; k < n; k++) {
          const w = e.l / n, x = e.a[0] + e.tx * (k + .5) * w, z = e.a[1] + e.tz * (k + .5) * w;
          if (k === gate)
            props.put('door', x + e.nx * .02, y, z + e.nz * .02, e.ry, 1, pick(['#1d3b30', '#24384f', '#3c2a1e', '#5a1f1c']));
          else if (rnd() < .5) {
            bt('cloth').add(BOX, new THREE.Matrix4().makeRotationY(e.ry).setPosition(x + e.nx * .72, y + 3.35, z + e.nz * .72).multiply(new THREE.Matrix4().makeRotationX(.42)).scale(new THREE.Vector3(w * .84, .04, 1.55)), c);
            bt('cloth').add(BOX, M(x + e.nx * 1.43, y + 2.86, z + e.nz * 1.43, e.ry, w * .84, .28, .03), c);
          }
        }
      }
    }
    // Zinc mansard with dormers and chimneys, or a plain roof.
    const slope = st !== 'office' && inset(poly, old ? 1.4 : 1.9);
    if (slope && slope.length === poly.length) {
      const mh = old ? 3 : 4.4;
      town.walls(st, poly, top + .32, mh, '#fff', seed, { kind: 3, top: slope, lean: .35, bay: 1.2 });
      town.roof(slope, top + .32 + mh, '#737b82');
      for (const e of edges) {
        const n = Math.floor(e.l / (old ? 4.2 : s.bay * 1));
        for (let k = 0; k < n; k++) {
          const t = (k + .5) / n;
          props.put('dormer', e.a[0] + (e.b[0] - e.a[0]) * t - e.nx * .75, top + .5, e.a[1] + (e.b[1] - e.a[1]) * t - e.nz * .75, e.ry, old ? .8 : 1);
        }
      }
      const T = top + .3 + mh;
      for (const c of [front[0], front.at(-1)])
        for (const t of [.35, .7]) {
          const x = c[0] + (bm[0] - mid[0]) * t + (mid[0] - c[0]) * .1, z = c[1] + (bm[1] - mid[1]) * t + (mid[1] - c[1]) * .1;
          props.put('stack', x, T - 1.6, z, edges[0]?.ry + Math.PI / 2 || 0, 1, null, .9 + rnd() * .4);
        }
    }
    else {
      town.roof(poly, top + .3, '#8f8c86');
      for (let k = 0; k < 2; k++)
        block('metalwall', bm[0] * .5 + mid[0] * .5 + (rnd() - .5) * 5, top, bm[1] * .5 + mid[1] * .5 + (rnd() - .5) * 5, edges[0]?.ry || 0, 2 + rnd() * 2, 1.4, 2, '#9a9c9c');
    }
    // Corner tower with a zinc dome.
    if (o.tower) {
      const [x, z] = o.tower;
      const r = 3.1;
      const c = Array.from({ length: 10 }, (_, i) => [x + Math.cos(i / 10 * 6.2832) * r, z + Math.sin(i / 10 * 6.2832) * r]);
      if (area(c) < 0)
        c.reverse();
      town.walls(st, c, y0, hh + 2.6, col, seed, { bay: 1.95 });
      const Y = top + 2.6, b = bt('plain');
      b.add(lathe([[3.2, -.5], [3.6, -.1], [3.6, .15], [3.25, .3]], 24), M(x, Y, z), crown);
      bt('zinc').add(lathe([[3.2, .3], [3.25, 1.4], [2.9, 3], [2.1, 4.4], [1.1, 5.3], [.7, 5.6], [.7, 6.6], [.9, 6.7], [.5, 7.4], [.08, 8], [.05, 10], [0, 10]], 24), M(x, Y, z), '#7d868d');
      for (let k = 0; k < 10; k++) {
        const a = (k + .5) / 10 * 6.2832;
        block('plain', x + Math.cos(a) * 3.15, Y + .5, z + Math.sin(a) * 3.15, Math.PI / 2 - a, .9, 1.6, .3, STONEC);
      }
    }
  };
};

const furnish = (E, { u, n, s, k, F, P1, near, sharp }) => {
  const { P, wrap, L, W, bend, pos, facing, props, rnd, spots, parked, person, standing, walking, movers, pick, open } = E;
  const jointAt = E.jointAt;
  if (Math.abs(wrap(u - P.arch + L / 2) - L / 2) < 12)
    return;
  if (near || sharp && bend(u) * s < 0) {
    if (n % 2 === 0 || sharp) {
      const p = P1(.42);
      if (n % 1 === 0)
        props.put('guard', p.x, p.y + KERB, p.z, facing(p, s), .86);
    }
  }
  else if (n % 2 === 0) {
    const p = P1(.2);
    props.put('bollard', p.x, p.y + KERB, p.z);
  }
  if (near)
    return;
  const beat = n % 9;
  if (k !== 'old') {
    if (beat === 0) {
      const p = P1(1.65);
      if (k !== 'square') {
        spots.push([p.x, p.y, p.z, .68 + rnd() * .16, 3 + (rnd() < .5 ? 0 : 1)]);
        props.put('grate', p.x, p.y + .06, p.z, p.a);
      }
    }
    if (beat === 4 && n % 18 === 4) {
      const p = P1(3.5);
      props.put('mast', p.x, p.y + KERB, p.z, facing(p, s));
    }
    if (beat === 4 && n % 18 !== 4) {
      const p = P1(3.6);
      props.put('lamp', p.x, p.y + KERB, p.z, facing(p, s));
    }
    if ((beat === 3 || beat === 6) && !jointAt(u, s, 7) && rnd() < .62 && !sharp) {
      const p = P1(1.6);
      parked(p.x, p.y + .05, p.z, p.a + (s < 0 ? Math.PI : 0));
    }
  }
  else if (n % 14 === 5) {
    const p = P1(.9);
    props.put('lamp', p.x, p.y + KERB, p.z, facing(p, s), .9);
  }
  const r = rnd(), d = k === 'old' ? 1.1 : 4;
  if (beat === 8 && k !== 'old') {
    const p = P1(d), a = facing(p, s), y = p.y + KERB;
    if (r < .16)
      props.put('morris', p.x, y, p.z, rnd() * 6);
    else if (r < .26) {
      const q = P1(5.2);
      props.put('kiosk', q.x, y, q.z, a);
      person(standing, ...(q2 => [q2.x, y, q2.z])(P1(3.4)), a + Math.PI);
    }
    else if (r < .34 && k === 'grand')
      props.put('shelter', p.x, y, p.z, a);
    else if (r < .5)
      props.put('bench', p.x, y, p.z, a);
    else if (r < .6)
      props.put('fount', p.x, y, p.z);
    else if (r < .82) {
      for (let b = 0; b < 4; b++) {
        const q = pos(u + b * .8 - 1.2, s * (W + 3.9));
        props.put('rack', q.x, y, q.z, q.a + Math.PI / 2);
        if (rnd() < .7)
          props.put('bike', q.x, y, q.z, q.a + Math.PI / 2 + .1, 1, pick(['#2f6b4a', '#2f6b4a', '#222', '#8a2a22', '#c9c4b8']));
      }
    }
    else
      props.put('bin', p.x, y, p.z, a);
  }
  if (rnd() < (open(k) ? .10 : k === 'old' ? .20 : .24)) {
    const q = pos(u + rnd() * 2, s * (W + (k === 'old' ? 1.3 + rnd() * 2.2 : 4.6 + rnd() * Math.max(.5, F - 7.6))));
    rnd() < .55 && walking.length ? movers.push({ n: pick(walking), u: u, d: s * Math.abs((q.x - pos(u, 0).x) * -pos(u, 0).tz + (q.z - pos(u, 0).z) * pos(u, 0).tx), v: (rnd() < .5 ? -1 : 1) * (1 + rnd() * .5) }) : person(standing, q.x, q.y + KERB, q.z, rnd() * 6.3);
  }
};

const marks = ({ P, L, W, tr, kindAt, within, flat, pos, bt, wrap, mats: { mCycle, mSett } }) => {
  // Cycle lanes with symbols, arrows and old repairs in the asphalt break up the wide road.
  for (const s of [-1, 1])
    for (let u = 0; u < L; u += 6) {
      if (kindAt(u + 3, s) === 'old' || within(u + 3, P.plaza, 8))
        continue;
      const o = [tr.half - 2.5, tr.half - .35].map(d => d * s);
      flat(mCycle, u, Math.min(L, u + 6), Math.min(...o), Math.max(...o), .008);
      if (u % 48 === 0) {
        const p = pos(u, s * (tr.half - 1.42));
        bt('mark').add(new THREE.PlaneGeometry(1.25, 2.1).rotateX(-Math.PI / 2), M(p.x, p.y + .075, p.z, p.a + Math.PI));
      }
    }
  for (const s of [-1, 1])
    for (let u = 0; u < L; u += 6)
      flat(mSett, u, Math.min(L, u + 6), s > 0 ? tr.half + .35 : -W, s > 0 ? W : -tr.half - .35, .012);
  {
    const [a, b] = P.plaza, len = wrap(b - a);
    flat(mSett, a - 6, a + len + 6, -tr.half + .25, tr.half - .25, .015);
  }
};

// Places with a face of their own: river, bridges, garden, square, park, elevated line, arch.
function sights(E) {
  const { P, scene, tr, height, dist, rnd, pick, W, L, pos, facing, props, bt, block, slab, spots, person, standing, sitting, within, wrap, mats, M2 } = E;
  const moving = [];
  const bank = P.bank;
  // --- quays
  {
    const wall = (l, y0, y1, k = 1) => {
      for (let i = 1; i < l.length; i++) {
        const [a, b] = [l[i - 1], l[i]], dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz);
        block('blocks', (a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2, Math.atan2(-dz, dx), n + .3, y1 - y0, .8 * k, '#cbbfa8', 4);
      }
    };
    const g = (x, z) => {
      const k = dist(x, z)[1];
      return tr.Y[k] + lift(tr, k, (x - tr.X[k]) * -tr.TZ[k] + (z - tr.Z[k]) * tr.TX[k]);
    };
    for (let i = 1; i < P.line.length; i++) {
      const l = [P.line[i - 1], P.line[i]];
      const y = Math.abs(l[0][0]) > 900 || Math.abs(l[1][0]) > 900 ? .3 : (g(...l[0]) + g(...l[1])) / 2 + KERB;
      wall(l, -7, y + .15);
      wall(l, y + .15, y + .98, .6);
      const m = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]);
      block('concrete', (l[0][0] + l[1][0]) / 2, y + .98, (l[0][1] + l[1][1]) / 2, Math.atan2(l[0][1] - l[1][1], l[1][0] - l[0][0]), m + .3, .14, .72, '#ddd3c0');
    }
    wall([[-2600, FAR], [2600, FAR]], -7, .9, 1.4);
    const len = wrap(P.quay[1] - P.quay[0]);
    for (let u = P.quay[0] + 14; u < P.quay[0] + len - 14; u += 2.6) {
      const r = Math.floor((u - P.quay[0]) / 40) % 3, p = pos(u, -(W + 12.9));
      if (r < 2 && Math.floor(u / 2.6) % 9) {
        props.put('stall', p.x, p.y + KERB, p.z, facing(p, -1));
        if (rnd() < .3) {
          const q = pos(u, -(W + 11.4));
          person(standing, q.x, q.y + KERB, q.z, facing(q, -1) + Math.PI);
        }
      }
    }
    for (let u = P.quay[0] + 10; u < P.quay[0] + len - 8; u += 11) {
      const p = pos(u + 4, -(W + 9.4));
      spots.push([p.x, p.y, p.z, .74 + rnd() * .14, 4]);
      props.put('grate', p.x, p.y + KERB, p.z, p.a);
      if (rnd() < .5) {
        const q = pos(u + 9, -(W + 9.6));
        props.put('bench', q.x, q.y + KERB, q.z, facing(q, -1));
        if (rnd() < .5)
          person(sitting, q.x + .3, q.y + KERB - .02, q.z, facing(q, -1));
      }
    }
    for (let x = -900; x < 900; x += 13)
      spots.push([x + rnd() * 4, .2, FAR - 9 - rnd() * 4, .8 + rnd() * .25, 3 + (rnd() < .5 ? 1 : 0)]);
  }
  // --- stone bridges with real arches
  const bridge = (x, w, iron) => {
    const z0 = bank(x) + 1;
    const z1 = FAR - 1;
    const len = z0 - z1;
    const n = iron ? 3 : 5;
    const S = new THREE.Shape();
    const top = 1.6;
    const y0 = -6.5;
    const span = len / n;
    S.moveTo(0, .3);
    S.quadraticCurveTo(len / 2, top * 2, len, .3);
    S.lineTo(len, y0);
    S.lineTo(0, y0);
    for (let k = 0; k < n; k++) {
      const h = new THREE.Path(), a = k * span + 1.7, b = (k + 1) * span - 1.7, rise = -.1 + Math.sin((k + .5) / n * Math.PI) * .7;
      h.moveTo(a, y0 + .1);
      h.lineTo(a, -3.2);
      h.quadraticCurveTo((a + b) / 2, rise * 2 + 2, b, -3.2);
      h.lineTo(b, y0 + .1);
      h.closePath();
      S.holes.push(h);
    }
    const g = new THREE.ExtrudeGeometry(S, { depth: w, bevelEnabled: false, curveSegments: 12 }), u = g.attributes.uv;
    for (let i = 0; i < u.count; i++)
      u.setXY(i, u.getX(i) / 4, u.getY(i) / 4);
    bt(iron ? 'iron' : 'blocks').add(g, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x - w / 2, 0, z0), iron ? '#55705f' : '#cdc1aa');
    const deck = t => .3 * (1 - t) ** 2 + 2 * t * (1 - t) * top * 2 + .3 * t * t;
    for (let k = 0; k < 14; k++) {
      const t = (k + .5) / 14, z = z0 - len * t, y = deck(t), tilt = Math.atan2(deck((k + 1) / 14) - deck(k / 14), len / 14);
      for (const s of [-1, 1])
        bt(iron ? 'iron' : 'concrete').add(BOX, M(x + s * w / 2, y - .1, z, 0, .4, 1.05, len / 14 + .1, tilt, 0), iron ? '#55705f' : '#ddd3bf');
      bt('concrete').add(BOX, M(x, y - .02, z, 0, w - .4, .06, len / 14 + .1, tilt, 0), '#77757180'.slice(0, 7));
      if (k % 3 === 1)
        for (const s of [-1, 1])
          props.put('lamp', x + s * (w / 2), y + .9, z, Math.PI / 2, .8);
      if (k % 2)
        person(standing, x + (rnd() - .5) * w * .8, y + .05, z + rnd() * 3, rnd() * 6);
    }
    for (const s of [-1, 1])
      for (const z of [z0 + .5, z1 - .5]) {
        block('blocks', x + s * (w / 2 + .3), .1, z, 0, 1.7, 5.2, 1.7, '#d6cab2', 3);
        block('concrete', x + s * (w / 2 + .3), 5.3, z, 0, 2.1, .35, 2.1, '#ddd3bf');
        bt('zinc').add(lathe([[.7, 0], [.8, .5], [.4, .9], [.55, 1.5], [.35, 2.1], [.42, 2.5], [.1, 3], [0, 3.1]], 12), M(x + s * (w / 2 + .3), 5.65, z), '#b58a3a');
      }
  };
  bridge(-205, 15);
  bridge(98, 13, true);
  bridge(-470, 14);
  bridge(470, 14);
  // --- boats
  const boat = (long, x, z, v, tour) => {
    const g = new THREE.Group(), B = {}, b = k => B[k] ||= new Batch(), H = new THREE.Shape();
    H.moveTo(-long / 2, -2.4);
    H.lineTo(long / 2 - 6, -2.4);
    H.quadraticCurveTo(long / 2 - 1, -1.6, long / 2, 0);
    H.quadraticCurveTo(long / 2 - 1, 1.6, long / 2 - 6, 2.4);
    H.lineTo(-long / 2, 2.4);
    b('plain').add(new THREE.ExtrudeGeometry(H, { depth: 1.5, bevelEnabled: false }).rotateX(-Math.PI / 2), M(0, -.4, 0), tour ? '#e9e6de' : pick(['#1f2b36', '#3a1e1a', '#20382c']));
    if (tour) {
      b('glass').add(BOX, M(-2, 1.1, 0, 0, long * .7, 1.7, 4.1), '#bcd4d6');
      b('plain').add(BOX, M(-2, 2.75, 0, 0, long * .72, .14, 4.4), '#e9e6de');
      for (let k = -6; k < 7; k++)
        b('iron').add(BOX, M(-2 + k * long * .056, 1.1, 0, 0, .08, 1.7, 4.2), '#c9ccc9');
    }
    else {
      b('plain').add(BOX, M(-long * .3, 1.1, 0, 0, long * .22, 2, 3.4), '#e4dcc8');
      b('plain').add(BOX, M(long * .06, 1.1, 0, 0, long * .4, .7, 3.6), '#7a5a3a');
      for (let k = 0; k < 6; k++)
        b('plain').add(new THREE.SphereGeometry(.5, 10, 8), M(long * (-.1 + k * .06), 1.9, (k % 2 - .5) * 2), ['#3c6a35', '#5a8040'][k % 2]);
    }
    for (const [k, q] of Object.entries(B))
      g.add(q.mesh(M2[k]));
    g.position.set(x, WATER, z);
    scene.add(g);
    if (v)
      moving.push(t => {
        g.position.x = ((x + t * v + 900) % 1800 + 1800) % 1800 - 900;
        g.rotation.y = v < 0 ? Math.PI : 0;
      });
  };
  boat(38, -300, -182, 4.2, true);
  boat(34, 260, -196, -3.4, true);
  for (const x of [-150, -40, 10, 160, 250])
    boat(26 + rnd() * 8, x, bank(x) - 4.2, 0, false);
  // --- garden before the tower and the park in the southern loop
  const T = [-35, 42], inGarden = (x, z) => x > -122 && x < 70 && z > -80 && z < 22 && dist(x, z)[0] > W + 8.5, loop = E.loop;
  const lawns = (x0, x1, z0, z1, ok, cx) => {
    slab(mats.mSand, x0, z0, x1, z1, ok, 5, 4, .05);
    slab(mats.mLawn, x0, z0, x1, z1, (x, z) => ok(x, z) && Math.abs(x - cx) > 7 && (Math.abs(x - cx) % 26) > 3.9 && ((z - z0) % 32) > 3.9 && Math.hypot(x - cx, z - (z0 + z1) / 2) > 15, 3, 4, .11);
  };
  lawns(-122, 70, -80, 24, inGarden, T[0]);
  slab(mats.mPave, -84, 0, 14, 92, (x, z) => dist(x, z)[0] > W + 8.5, 5, 7, .05);
  lawns(-120, 96, 118, 300, loop, -8);
  const put = (n, x, z, a = 0, s = 1, c) => props.put(n, x, height(x, z) + .05, z, a, s, c);
  const alley = (ok, cx, x0, x1, z0, z1) => {
    for (let z = z0; z < z1; z += 9)
      for (const o of [-1, 1])
        for (const r of [10.5, 17]) {
          const x = cx + o * r;
          if (ok(x, z) && ok(x + o * 2, z)) {
            if (r < 12 && z % 2 < 1)
              put('topiary', x - o * 1.8, z);
            spots.push([x, height(x, z), z, .72 + rnd() * .15, 3]);
            if (r < 12 && rnd() < .5) {
              put('bench', x - o * 2.4, z + 4.5, -o * Math.PI / 2);
              if (rnd() < .6)
                person(sitting, x - o * 2.4, height(x, z) + .03, z + 4.3, -o * Math.PI / 2);
            }
          }
        }
    for (let k = 0; k < 90; k++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (!ok(x, z) || Math.abs(x - cx) < 22 || E.taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + 1))
        continue;
      if (k < 42)
        spots.push([x, height(x, z), z, .7 + rnd() * .35, pick([3, 4, 4, 5])]);
      else
        person(rnd() < .8 ? standing : standing, x, height(x, z) + .08, z, rnd() * 6);
    }
  };
  alley(inGarden, T[0], -122, 70, -78, 20);
  alley(loop, -8, -118, 94, 122, 296);
  const basin = (x, z, r, jet) => {
    const y = height(x, z), b = bt('concrete');
    b.add(lathe([[r - .5, .55], [r - .5, .62], [r, .62], [r + .1, .5], [r + .05, 0]], 40), M(x, y, z), '#d8cdb8');
    bt('water').add(new THREE.CylinderGeometry(r - .4, r - .4, .05, 36), M(x, y + .42, z), '#8fb3b8');
    if (jet) {
      bt('blocks').add(lathe([[1.5, 0], [1.2, .5], [.5, .9], [.4, 2], [2, 2.5], [2.1, 2.7], [.4, 2.75], [.3, 3.8], [1, 4.1], [1.05, 4.25], [0, 4.3]], 24), M(x, y, z), '#c9bda6');
      for (let k = 0; k < 14; k++) {
        const a = k / 14 * 6.283;
        for (let q = 0; q < 5; q++) {
          const t0 = q / 5;
          const t1 = (q + 1) / 5;
          const R = t => r * .82 - t * r * .55;
          const Y = t => .5 + Math.sin(t * 2.4) * 2.6;
          const dy = Y(t1) - Y(t0);
          const dr = R(t1) - R(t0);
          const l = Math.hypot(dy, dr);
          bt('water').add(CYL, M(x + Math.cos(a) * R(t0), y + Y(t0), z + Math.sin(a) * R(t0), -a + Math.PI / 2, .05, l, .05, Math.atan2(dr, dy)), '#e6f0f0');
        }
      }
    }
    E.taken.push([x, z, r + 1]);
  };
  basin(T[0], -28, 8, 1);
  basin(-8, 210, 11, 1);
  {
    const x = 22, z = -30, y = height(x, z);
    carousel(E, moving, x, y, z);
  }
  {
    const x = -46, z = 176, y = height(x, z), c = '#e8e2d2';
    bt('blocks').add(lathe([[5, 0], [5, .9], [0, .9]], 8), M(x, y, z), '#cfc4ae');
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * 6.283;
      bt('iron').add(lathe([[.14, 0], [.09, .3], [.07, 3.4], [.16, 3.6]], 8), M(x + Math.cos(a) * 4.5, y + .9, z + Math.sin(a) * 4.5), c);
    }
    bt('zinc').add(lathe([[5.5, 0], [5.4, .3], [2.6, 1.9], [.5, 2.5], [.3, 3.4], [0, 3.8]], 8), M(x, y + 4.4, z), '#6f8a80');
    for (let k = 0; k < 5; k++)
      person(standing, x + Math.cos(k * 1.2) * 2.4, y + .9, z + Math.sin(k * 1.2) * 2.4, 1.57 - k * 1.2);
  }
  // Low fence with a hedge along the garden and the park.
  for (const [a, b] of [P.garden, P.park]) {
    const len = wrap(b - a);
    for (let u = a + 3; u < a + len - 2; u += 3.8) {
      const p = pos(u, W + 9.2);
      if ((u - a) % 60 < 8)
        continue;
      props.put('hedge', p.x, p.y + .1, p.z, p.a + Math.PI / 2);
    }
  }
  // --- the square: paved ring, column, fountains, flags
  {
    const x = 268, z = 4, y = height(x, z);
    slab(mats.mSett, x - 62, z - 74, x + 70, z + 84, (a, b) => {
      const q = dist(a, b);
      return q[0] > W + 8 && Math.hypot(a - x, b - z) < 80 && within(q[1] * tr.ds, P.plaza, 6);
    }, 2.4, 4, .09);
    E.taken.push([x, z, 12]);
    block('blocks', x, y, z, 0, 13, 1, 13, '#cfc3ac');
    block('blocks', x, y + 1, z, 0, 10, 1, 10, '#d5c9b2');
    block('blocks', x, y + 2, z, 0, 6.4, 6, 6.4, '#d9cdb6', 3);
    block('concrete', x, y + 8, z, 0, 7.4, .6, 7.4, '#e1d7c3');
    bt('zinc').add(lathe([[2.7, 0], [2.7, .6], [2.2, 1], [2.05, 24], [2.5, 24.6], [2.9, 25.4], [2.9, 26], [0, 26]], 28), M(x, y + 8.6, z), '#5d8a78');
    for (let k = 0; k < 22; k++)
      bt('zinc').add(new THREE.TorusGeometry(2.17, .07, 6, 26).rotateX(Math.PI / 2 + .12), M(x, y + 10.4 + k, z), '#4f7a69');
    statue(bt('zinc'), x, y + 34.6, z, 1.7, '#c09a45');
    for (const q of [-1, 1])
      basin(x + q * 4, z + q * 31, 7, 1);
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * 6.283, px = x + Math.cos(a) * 21, pz = z + Math.sin(a) * 21;
      if (dist(px, pz)[0] > W + 9)
        put('lamp', px, pz, a);
    }
    const folk = [];
    for (let k = 0; k < 46; k++) {
      const a = rnd() * 6.283, r = 9 + rnd() * 40, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (dist(px, pz)[0] > W + 5 && !E.taken.slice(-3).some(t => Math.hypot(t[0] - px, t[1] - pz) < t[2])) {
        folk.push([px, pz, .3]);
        person(standing, px, height(px, pz) + .1, pz, rnd() * 6);
      }
    }
    put('metro', x - 26, z - 22, .8);
    put('morris', x - 20, z + 16);
    put('morris', x + 12, z - 24);
    put('kiosk', x - 24, z + 4, 1.2);
    // A hedge round the column and rings of trees with benches and café tables: from the road it is a place, not a bare field.
    // Its random numbers are its own, so nothing else in the town moves. The tables stand 30 m or more from the road, where their simplest
    // shapes do: every other shape would be one more draw.
    const own = seeded(31), { life } = props, was = life.rnd, busy = [[x - 26, z - 22, 5], [x - 24, z + 4, 3.5], [x - 20, z + 16, 2], [x + 12, z - 24, 2], ...E.taken.slice(-3), ...folk];
    life.rnd = life.stock.rnd = own;
    const lane = (a, b, r) => E.lanes.some(j => {
      for (let s0 = 0; s0 < j.end; s0 += 3) {
        const [X, Z] = j.q(s0);
        if (Math.hypot(X - a, Z - b) < j.hw + r)
          return true;
      }
      return false;
    });
    const free = (a, b, r) => dist(a, b)[0] > W + 10 + r && a > x - 58 && !lane(a, b, r) && !busy.some(t => Math.hypot(t[0] - a, t[1] - b) < t[2] + r);
    const ring = (n, r, clear, f) => {
      for (let k = 0; k < n; k++) {
        const a = k / n * 6.2832, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (free(px, pz, clear))
          f(px, pz, a, k);
      }
    };
    ring(44, 27, 1.2, (px, pz, a) => put('hedge', px, pz, -a - Math.PI / 2));
    for (const r of [38, 48, 60])
      ring(r / 2 - 1, r, 2, (px, pz, a, k) => {
        spots.push([px, height(px, pz) + .09, pz, .56 + own() * .14, 3]);
        put('grate', px, pz);
        const f = Math.atan2(-Math.cos(a), -Math.sin(a)), bx = px + Math.sin(f) * 3, bz = pz + Math.cos(f) * 3;
        if (!free(bx, bz, 1.6))
          return;
        if (k % 2) {
          put('bench', bx, bz, f);
          person(sitting, bx, height(bx, bz) + .08, bz, f);
        }
        else if (r < 40) {
          put('parasol', bx, bz, own() * 6, 1, k % 4 ? '#7c241b' : '#264a38');
          for (const q of [0, 2.1, 4.2]) {
            const tx = bx + Math.cos(q) * 1.7, tz = bz + Math.sin(q) * 1.7;
            put('table', tx, tz);
            for (const e of [-1, 1]) {
              const h = q + e * 1.2, X = tx + Math.sin(h) * .62, Z = tz + Math.cos(h) * .62;
              put('chair', X, Z, h + Math.PI, 1, '#7c241b');
              if (own() < .7)
                person(sitting, X, height(X, Z) + .1, Z, h + Math.PI);
            }
          }
        }
      });
    for (let k = 0; k < 70; k++) {
      const a = own() * 6.283, r = 50 + own() * 18, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (free(px, pz, .5))
        person(standing, px, height(px, pz) + .1, pz, own() * 6);
    }
    life.rnd = life.stock.rnd = was;
  }
  // --- elevated line over the river and the roofs of two streets
  {
    const x = P.metro, zs = [FAR - 40, 250], yD = 13, g = '#5f7d78';
    for (let z = zs[0]; z < zs[1]; z += 14) {
      const q = dist(x, z)[0];
      for (const s of [-1, 1]) {
        block('iron', x + s * 3.6, yD - 1.5, z + 7, 0, .35, 1.5, 14, g);
        for (let k = 0; k < 7; k++)
          block('iron', x + s * 3.8, yD - 1.4, z + k * 2 + 1, 0, .1, 1.3, .12, '#4f6a65');
        block('iron', x + s * 4.1, yD + 1.0, z + 7, 0, .06, .08, 14, g);
        for (let k = 0; k < 9; k++)
          block('iron', x + s * 4.1, yD, z + k * 1.55, 0, .05, 1, .05, g);
      }
      block('plain', x, yD - .25, z + 7, 0, 8.4, .25, 14, '#59554f');
      for (const s of [-1.1, 1.1])
        for (const r of [-.72, .72])
          block('metalwall', x + s * 1.75 + r, yD, z + 7, 0, .08, .14, 14, '#8a8580');
      if (q > W + 1.6 && !(z < bank(x) + 1 && z > FAR && Math.floor(z / 14) % 2))
        for (const s of [-1, 1]) {
          const y = z < bank(x) + 1 && z > FAR ? -6 : height(x, z);
          bt('iron').add(lathe([[.75, 0], [.75, .9], [.42, 1.2], [.34, 6], [.55, 6.5], [.8, 7]], 14), M(x + s * 3.3, y, z, 0, 1, (yD - 1.5 - y) / 7, 1), g);
        }
      if (q > W + 1.6)
        block('iron', x, yD - 1.6, z, 0, 8.6, .5, .5, g);
    }
    const cars = Array.from({ length: 4 }, () => {
      const G = new THREE.Group(), B = {}, b = k => B[k] ||= new Batch();
      b('plain').add(BOX, M(0, .7, 0, 0, 2.5, .95, 14.6), '#e7e5dc');
      b('plain').add(BOX, M(0, 1.6, 0, 0, 2.52, .16, 14.6), '#2d7a63');
      b('pane').add(BOX, M(0, 1.76, 0, 0, 2.46, .95, 14.4), '#1d2326');
      for (let k = -4; k < 5; k++)
        b('plain').add(BOX, M(0, 1.76, k * 1.7, 0, 2.52, .95, .35), '#e7e5dc');
      b('plain').add(BOX, M(0, 2.7, 0, 0, 2.5, .5, 14.6), '#cfcfc8');
      b('iron').add(BOX, M(0, .1, 0, 0, 2.1, .6, 12), '#1a1a1b');
      for (const [k, q] of Object.entries(B))
        G.add(q.mesh(M2[k]));
      scene.add(G);
      return G;
    });
    moving.push(t => cars.forEach((c, k) => {
      const z = zs[0] + ((t * 11 + 200) % 760) - k * 15.1;
      c.position.set(x + 1.9, yD + .1, z);
      c.visible = z > zs[0] + 6 && z < zs[1] - 6;
    }));
  }
  // --- the great arch over the road
  {
    const p = pos(P.arch, 0), S = new THREE.Shape(), a = W + 1.2, o = a + 11, H = 34;
    S.moveTo(-o, -1);
    S.lineTo(-o, H);
    S.lineTo(o, H);
    S.lineTo(o, -1);
    S.lineTo(a, -1);
    S.lineTo(a, 9);
    S.absellipse(0, 9, a, 13.5, 0, Math.PI, false);
    S.lineTo(-a, -1);
    for (const s of [-1, 1]) {
      const h = new THREE.Path(), c = s * (a + 5.6);
      h.moveTo(c - 2, 0);
      h.lineTo(c - 2, 7);
      h.absellipse(c, 7, 2, 2.4, Math.PI, 0, true);
      h.lineTo(c + 2, 0);
      h.closePath();
      S.holes.push(h);
    }
    const D = 13, g = new THREE.ExtrudeGeometry(S, { depth: D, bevelEnabled: false, curveSegments: 28 }), u = g.attributes.uv;
    for (let i = 0; i < u.count; i++)
      u.setXY(i, u.getX(i) / 5, u.getY(i) / 5);
    const q = p.a;
    const at = (lx, ly, lz) => [p.x + Math.cos(q) * lx + Math.sin(q) * lz, p.y + ly, p.z - Math.sin(q) * lx + Math.cos(q) * lz];
    const [x0, y0, z0] = at(0, 0, -D / 2);
    bt('ashlar').add(g, M(x0, y0, z0, q), '#e6dac2');
    const b2 = (lx, ly, w, h, d, c = '#e2d7c2', k = 'concrete') => {
      const [x, y, z] = at(lx, ly, 0);
      block(k, x, y, z, q, w, h, d, c);
    };
    b2(0, 34, 2 * o, 2.2, D, '#e0d4bc', 'ashlar');
    for (const s of [-1, 1])
      b2(s * (a + 5.6), 0, 12.4, 2, D + 1.2, '#d6cab2', 'ashlar');
    // Boxes laid along the vault. t: angle on the bow, out: metres from its face into the stone, h is counted inwards.
    const here = M(p.x, p.y, p.z, q);
    const onBow = (t, out, lz, w, h, d, c = '#e2d7c2') => {
      const nx = Math.cos(t) / a, ny = Math.sin(t) / 13.5, l = Math.hypot(nx, ny);
      const m = M(a * Math.cos(t) + nx / l * out, 9 + 13.5 * Math.sin(t) + ny / l * out, lz, 0, w, h, d, 0, Math.atan2(-ny, -nx) - Math.PI / 2);
      bt('concrete').add(BOX, here.clone().multiply(m), c);
    };
    const step = Math.PI / 26;
    for (let k = 0; k < 26; k++) {
      const t = (k + .5) * step, w = step * 14.8;
      for (const lz of [-.44, -.22, 0, .22, .44])
        onBow(t, .05, lz * D, w, .4, .8);
      for (const f of [-1, 1]) {
        onBow(t, 1.5, f * (D / 2 + .14), w, 1.45, .3);
        onBow(t, 1.75, f * (D / 2 + .24), w * 1.12, .3, .5);
      }
      if (k % 2)
        onBow(t + step / 2, .05, 0, .6, .36, D * .94);
      else
        for (const lz of [-.33, -.11, .11, .33])
          onBow(t + step / 2, .02, lz * D, .9, .22, .9, '#c9b48a');
    }
    for (const f of [-1, 1]) {
      onBow(Math.PI / 2, 2.6, f * (D / 2 + .3), 1.9, 3.3, .9, '#efe6d4');
    }
    adorn({ bt, here, half: o, deep: D, open: a, bow: x => 9 + 13.5 * Math.sqrt(1 - (x / a) ** 2), side: a + 5.6 });
    E.taken.push([...[p.x, p.z], 1]);
  }
  // Strings of little flags over the old quarter.
  for (let u = P.park[1] + 60; u < P.park[1] + 60 + 330; u += 31) {
    if (Math.abs(E.bend(u)) > .02 || Math.abs(wrap(u - P.arch + L / 2) - L / 2) < 26 || E.lanes.some(j => Math.abs(j.u - u) < 9))
      continue;
    const a = pos(u, -(W + 5.2)), b = pos(u + 3, W + 5.2), n = 40;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const y = a.y + 9.4 - Math.sin(t * Math.PI) * 1.7;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const ry = Math.atan2(-(b.z - a.z), b.x - a.x);
      bt('cloth').add(new THREE.ConeGeometry(.3, .55, 3, 1, true).rotateX(Math.PI), M(x, y - .3, z, ry, 1, 1, .08), ['#23418a', '#e9e6de', '#b3272d'][k % 3]);
      bt('iron').add(BOX, M(x, y, z, ry, 1, .03, .03), '#333');
    }
  }
  return t => { for (const f of moving)
    f(t); };
}

function carousel({ M2, scene, taken }, moving, x, y, z) {
  const G = new THREE.Group(), B = {}, b = k => B[k] ||= new Batch();
  b('plain').add(lathe([[5.4, 0], [5.4, .4], [0, .4]], 28), M(), '#8a3a2e');
  b('cloth').add(new THREE.ConeGeometry(6.1, 2.2, 20, 1, true).translate(0, 1.1, 0), M(0, 4.4, 0), '#c23b32');
  for (let k = 0; k < 20; k += 2)
    b('cloth').add(new THREE.ConeGeometry(6.14, 2.22, 20, 1, true, k / 20 * 6.2832, 6.2832 / 20).translate(0, 1.1, 0), M(0, 4.4, 0), '#efe6d2');
  b('plain').add(new THREE.CylinderGeometry(6.1, 6.1, .7, 20, 1, true), M(0, 4.2, 0), '#d8b45a');
  b('plain').add(new THREE.CylinderGeometry(1, 1, 4.2, 12), M(0, 2.4, 0), '#e8d9b0');
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * 6.283;
    const r = k % 2 ? 4.6 : 3.2;
    const X = Math.cos(a) * r;
    const Z = Math.sin(a) * r;
    const h = 1.2 + (k % 3) * .25;
    const c = ['#f1ece0', '#6b4630', '#2b2b2e'][k % 3];
    b('iron').add(CYL, M(X, .4, Z, 0, .03, 4, .03), '#d8b45a');
    b('plain').add(new THREE.SphereGeometry(1, 12, 8), M(X, h, Z, -a, .22, .26, .6), c);
    b('plain').add(new THREE.SphereGeometry(1, 10, 8), M(X - Math.sin(a) * .62, h + .42, Z + Math.cos(a) * .62, -a, .12, .16, .3, .5), c);
    b('plain').add(CYL, M(X - Math.sin(a) * .42, h + .05, Z + Math.cos(a) * .42, -a, .11, .5, .11, .5), c);
    for (const q of [-1, 1])
      for (const e of [-1, 1])
        b('plain').add(CYL, M(X - Math.sin(a) * .4 * e + Math.cos(a) * .1 * q, h - .72, Z + Math.cos(a) * .4 * e + Math.sin(a) * .1 * q, 0, .045, .65, .045), c);
  }
  for (const [k, q] of Object.entries(B))
    G.add(q.mesh(M2[k]));
  G.position.set(x, y, z);
  scene.add(G);
  taken.push([x, z, 7]);
  moving.push(t => { G.rotation.y = -t * .5; });
}
