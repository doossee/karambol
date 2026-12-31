import * as THREE from 'three';
import { BRAND } from '../shared/brand.js';
import { BOX, CYL, M, canvasTex, seeded } from './kit.js';
import { STYLE, Town, inset } from './city.js';
import { clamp } from './streets.js';
import { clearance } from './roofs.js';
import { roofTiles } from './skins.js';

// How much wider than the house a hipped roof is.
const EAVES = 1.11;

// Houses for any city: walls from the shader, and everything that stands out from them as real geometry.
// Street sides of a house: middle, length, outward normal, heading.
export const edgesOf = (front, bm) => front.slice(1).map((b, i) => {
  const a = front[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  let nx = dz / l, nz = -dx / l;
  if (nx * (bm[0] - a[0]) + nz * (bm[1] - a[1]) > 0) {
    nx = -nx;
    nz = -nz;
  }
  return { a, b, l, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, nx, nz, ry: Math.atan2(nx, nz), tx: dx / l, tz: dz / l };
}).filter(e => e.l > 1);
// o: st style, col wall colour, shop height of the shop floor or 0, floors, crown colour of ledges, cornice depth in m,
// belts: floors with a ledge, balcony: { kind 'rail' | 'slab' | 'glass', from, every, share, deep, col, wall: colour of the parapet },
// steps: [[share of the height, inset]] for towers that narrow, roof: 'flat' | 'tile' | 'none', roofCol, clutter: number of things
// on the roof, things: their names, ac: share of windows with a conditioner, base: depth of the foundation.
export function shell(E, front, back, y, o) {
  const { rnd, pick, area, parcels, town, block, props } = E;
  const poly = [...front, ...back];
  const mid = [(front[0][0] + front.at(-1)[0]) / 2, (front[0][1] + front.at(-1)[1]) / 2];
  const bm = [(back[0][0] + back[1][0]) / 2, (back[0][1] + back[1][1]) / 2];
  const ctr = [(mid[0] + bm[0]) / 2, (mid[1] + bm[1]) / 2];
  if (area(poly) < 0)
    poly.reverse();
  parcels.push({ poly });
  const st = o.st;
  const s = STYLE[st];
  const col = o.col || pick(s.tint);
  const seed = Math.floor(rnd() * 997) / 997;
  const shop = o.shop || 0;
  const lift = shop ? shop + .3 : 0;
  const y0 = y + lift;
  const fl = o.floors;
  const edges = edgesOf(front, bm);
  const crown = o.crown || '#b3aca0';
  // Ledges, balconies and the rest are built with the town, when it is known which walls are seen from the road.
  const parapet = o.parapet === 0 ? 0 : o.parapet || .8;
  const cornice = o.cornice ?? .5;
  // Wall between the highest windows and the eaves, where the crown of a tiled house has its place.
  const attic = o.roof === 'tile' ? cornice + .08 : 0;
  const deco = { front, crown, cornice, belts: o.belts, balcony: o.balcony, ac: o.ac, parapet, attic };
  if (shop)
    town.walls(st, poly, y - .1, lift + .1, col, seed, { kind: 1, bay: o.shopBay || 4.3, crown });
  town.walls(st, poly, y - (o.base || 2), (o.base || 2) + (shop ? -.1 : .02), o.baseCol || '#9b958a', seed, { kind: 3 });
  const bar = (e, out, up, h, th, cc, k = 'concrete', len = e.l + out) =>
    block(k, e.x + e.nx * (out - th / 2), up, e.z + e.nz * (out - th / 2), e.ry, len, h, th, cc);
  const at = (e, t, out, up) => [e.a[0] + (e.b[0] - e.a[0]) * t + e.nx * out, up, e.a[1] + (e.b[1] - e.a[1]) * t + e.nz * out];
  // Stages: a tower gets narrower at given floors.
  let p = poly, from = 0, top = y0;
  const stages = [...(o.steps || []), [1, 0]];
  for (const [t, d] of stages) {
    const to = t === 1 ? fl : clamp(Math.round(fl * t), from + 1, fl - 1);
    if (to <= from)
      continue;
    const h = (to - from) * s.floor;
    town.walls(st, p, top, h, col, seed, { deco: o.steps ? { front, crown, cornice: .3 } : deco });
    top += h;
    from = to;
    if (d) {
      const q = inset(p, d);
      town.roof(p, top + .02, '#8b8984');
      if (q && q.length === p.length) {
        p = q;
        continue;
      }
      stages.length = 0;
      break;
    }
  }
  if (o.balcony && o.balcony.kind !== 'rail' && E.standing.length && !Town.low)
    neighbours(E, o.balcony, { edges, at, y0, fl, seed, floor: s.floor });
  if (o.roof === 'tile') {
    town.walls(st, p, top, attic, col, seed, { kind: 3 });
    top += attic;
    const deep = Math.min(o.D || 9, 9) * .32;
    let d = deep;
    let q = inset(p, d);
    while (!q && d > .8) {
      d *= .7;
      q = inset(p, d);
    }
    const h = (o.pitch || 2.6) * d / deep;
    const tiles = o.roofCol || '#a4553a';
    if (q) {
      const rim = p.map(([x, z]) => [ctr[0] + (x - ctr[0]) * EAVES, ctr[1] + (z - ctr[1]) * EAVES]);
      town.hips.push({ poly: p, rim, top: q, y0: top + .1, y1: top + h, col: tiles });
      town.roof(q, top + h, tiles);
      if (roofTiles(E.tr.id))
        town.roof(p, top + .06, tiles, {});
      else
        for (let i = 0; i < p.length; i++) {
          const j = (i + 1) % p.length;
          const l = Math.hypot(rim[j][0] - rim[i][0], rim[j][1] - rim[i][1]);
          E.sheet(E.tileMat(tiles), [
            [[rim[i][0], top + .1, rim[i][1], 0, 0], [rim[j][0], top + .1, rim[j][1], l, 0]],
            [[q[i][0], top + h, q[i][1], 0, 3.4], [q[j][0], top + h, q[j][1], l, 3.4]],
          ], 2.4);
        }
    }
    else
      town.roof(p, top + .1, tiles);
  }
  else if (o.roof !== 'none') {
    town.roof(p, top + .02, o.roofCol || '#8f8c86', { style: st, h: top - y, seed, wall: col, own: 1 });
    if (parapet) {
      town.walls(st, p, top, parapet, col, seed, { kind: 3 });
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 1)
          continue;
        const x = (a[0] + b[0]) / 2 - (b[1] - a[1]) / l * .13;
        const z = (a[1] + b[1]) / 2 + (b[0] - a[0]) / l * .13;
        const ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
        block('concrete', x, top, z, ry, l - .04, parapet, .24, '#a8a196');
        block('concrete', x, top + parapet - .01, z, ry, l + .16, .07, .44, crown);
      }
    }
  }
  const X = Math.hypot(mid[0] - front[0][0], mid[1] - front[0][1]);
  const e = edges[0] || { tx: 1, tz: 0, ry: 0 };
  const r = Math.min(X * .7, 9) * (o.steps ? .4 : 1);
  for (let k = 0; k < (o.clutter || 0); k++) {
    const q = pick(o.things || ['roofunit', 'roofunit', 'vent', 'stairhead']);
    const size = .85 + rnd() * .3;
    // Houses round a bend are no rectangles: a place beside the roof is drawn again.
    for (let t = 0; t < 5; t++) {
      const a = (rnd() - .5) * 1.1;
      const b = (rnd() - .5) * .4;
      const x = ctr[0] + e.tx * a * r + (bm[0] - mid[0]) * b;
      const z = ctr[1] + e.tz * a * r + (bm[1] - mid[1]) * b;
      if (clearance(p, x, z) < (ROOM[q] || 1.6))
        continue;
      props.put(q, x, top, z, e.ry, size);
      break;
    }
  }
  return { poly, p, edges, y0, top, mid, bm, ctr, st, col, seed, bar, at, s, fl };
}

// People on the balconies, the same as in the street. They have dice of their own, so that the plan of the city does not depend on them.
function neighbours({ props, standing }, balcony, { edges, at, y0, fl, seed, floor }) {
  const r = seeded(Math.round(seed * 99991) + 3);
  for (const e of edges)
    for (let f = balcony.from ?? 1; f < Math.min(fl, 9); f += balcony.every || 1) {
      if (e.l < 5 || r() > .3)
        continue;
      const [x, y, z] = at(e, .1 + .8 * r(), (balcony.deep || 1) * .5, y0 + f * floor + .06);
      props.put(standing[Math.floor(r() * standing.length)], x, y, z, e.ry + r() - .5, 1);
    }
}

// Free metres that a thing needs around it on a roof.
const ROOM = { stairhead: 2.8, roofunit: 2.1, vent: 1.3, antenna: 1.2, ac: .6, sat: .7, barrel: .8 };

const box = (b, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) => b.add(BOX, M(x, y, z, ry, w, h, d, rx, rz), c);
const cyl = (b, c, x, y, z, r, h, rx = 0, rz = 0) => b.add(CYL, M(x, y, z, 0, r, h, r, rx, rz), c);
// Things for roofs and walls that suit every modern city.
export function roofKinds(P) {
  P.def('roofunit', 420, b => {
    const m = b('metalwall');
    box(m, '#9fa3a4', 0, .3, 0, 3.2, 1.6, 2.2);
    for (const x of [-.8, .8]) {
      cyl(m, '#6c7072', x, 1.9, 0, .55, .25);
      cyl(b('plain'), '#1c1d1f', x, 2.16, 0, .46, .02);
    }
    for (const x of [-1.4, 1.4])
      for (const z of [-.9, .9])
        box(m, '#555', x, 0, z, .12, .3, .12);
    for (let k = 0; k < 6; k++)
      box(b('plain'), '#6e7274', -1.3 + k * .52, .5, 1.11, .4, 1.1, .03);
  });
  P.def('vent', 420, b => {
    const m = b('metalwall');
    for (const [x, z, h] of [[-.6, .1, 1], [-.1, .5, .7]]) {
      cyl(m, '#94999a', x, 0, z, .12, h);
      m.add(new THREE.CylinderGeometry(.02, .25, .16, 12), M(x, h + .15, z), '#868c8e');
    }
    box(m, '#a2a7a8', .7, .3, 0, .55, .5, 2.4);
    for (const z of [-.8, .8])
      box(m, '#6c7173', .7, 0, z, .4, .3, .1);
    box(m, '#a2a7a8', .7, 0, 1.45, .55, .8, .5);
  });
  P.def('stairhead', 520, b => {
    box(b('concrete'), '#a9a296', 0, 0, 0, 3.4, 2.8, 4.2);
    box(b('plain'), '#3a3f42', 0, 0, 2.12, 1, 2.1, .06);
    box(b('concrete'), '#8f897e', 0, 2.8, 0, 3.8, .18, 4.6);
  });
  P.def('antenna', 600, b => {
    const i = b('iron');
    for (const [x, z] of [[-.4, -.35], [.4, -.35], [0, .45]])
      i.add(CYL, M(x, 0, z, 0, .05, 9, .05, -z * .045, x * .045), '#c23a2a');
    for (let k = 1; k < 9; k++)
      i.add(new THREE.TorusGeometry(.42 * (1 - k * .1), .025, 4, 3).rotateX(Math.PI / 2), M(0, k, 0, .5), k % 2 ? '#d8d6d0' : '#c23a2a');
    b('beacon').add(new THREE.SphereGeometry(.16, 8, 6), M(0, 9.1, 0), '#ff3a22');
  });
  P.def('ac', 120, b => {
    box(b('plain'), '#c9cac6', 0, 0, 0, .78, .5, .36);
    cyl(b('plain'), '#55595b', .12, .25, .17, .19, .02, Math.PI / 2);
  });
  P.def('sat', 160, b => {
    b('plain').add(new THREE.SphereGeometry(.45, 14, 6, 0, 6.3, 0, .9), M(0, .7, 0, 0, 1, .6, 1, 2.1), '#d5d6d3');
    cyl(b('iron'), '#777', 0, 0, 0, .03, .7);
  });
}

// A sheet of invented advertisements, 4 by 2; every screen shows one cell and all of them change together.
export const ADS = [
  ['ORBIT', 'SODA'], ['NOVA', 'MOBILE'], ['VELVET', 'the musical'], ['HALCYON', 'AIRLINES'],
  [BRAND, 'CUP 26'], ['TEMPO', 'WATCHES'], ['LUNE', 'PARFUM'], ['ATLAS', 'BANK'],
];
export const adsTex = () => canvasTex(2048, 1024, x => {
  const C = [
    ['#e8261c', '#fff4e0'], ['#0a2a8c', '#7fe3ff'], ['#4a0a3a', '#ffb0d8'], ['#e9f4f8', '#0c4a78'],
    ['#101114', '#ff5a1f'], ['#0c3a30', '#f0d890'], ['#f3c9d4', '#7a1a3a'], ['#f2b21c', '#1a1a1a'],
  ];
  ADS.forEach(([a, b], i) => {
    const X = (i % 4) * 512, Y = (i >> 2) * 512, [bg, fg] = C[i];
    x.save();
    x.beginPath();
    x.rect(X, Y, 512, 512);
    x.clip();
    const g = x.createLinearGradient(X, Y, X + 512, Y + 512);
    g.addColorStop(0, bg);
    g.addColorStop(1, new THREE.Color(bg).offsetHSL(.05, 0, .1).getStyle());
    x.fillStyle = g;
    x.fillRect(X, Y, 512, 512);
    x.fillStyle = x.strokeStyle = fg;
    x.globalAlpha = .9;
    if (i === 0) {
      x.beginPath();
      x.arc(X + 256, Y + 190, 110, 0, 7);
      x.fill();
      x.fillStyle = bg;
      x.beginPath();
      x.ellipse(X + 256, Y + 190, 180, 34, -.4, 0, 7);
      x.lineWidth = 20;
      x.stroke();
      x.fill();
    }
    if (i === 1) {
      x.lineWidth = 14;
      x.strokeRect(X + 180, Y + 50, 150, 260);
      for (let k = 0; k < 6; k++)
        x.fillRect(X + 205 + k % 3 * 38, Y + 90 + (k / 3 | 0) * 50, 26, 34);
    }
    if (i === 2)
      for (let k = 0; k < 12; k++) {
        x.globalAlpha = .25 + k * .05;
        x.beginPath();
        x.moveTo(X + 256, Y + 330);
        x.lineTo(X + k * 46, Y);
        x.lineTo(X + k * 46 + 26, Y);
        x.fill();
      }
    if (i === 3) {
      x.beginPath();
      x.moveTo(X + 60, Y + 270);
      x.lineTo(X + 440, Y + 90);
      x.lineTo(X + 330, Y + 280);
      x.lineTo(X + 270, Y + 225);
      x.fill();
    }
    if (i === 4) {
      x.lineWidth = 26;
      for (let k = 0; k < 3; k++) {
        x.beginPath();
        x.moveTo(X + 110 + k * 90, Y + 90);
        x.lineTo(X + 200 + k * 90, Y + 190);
        x.lineTo(X + 110 + k * 90, Y + 290);
        x.stroke();
      }
    }
    if (i === 5) {
      x.lineWidth = 16;
      x.beginPath();
      x.arc(X + 256, Y + 185, 120, 0, 7);
      x.moveTo(X + 256, Y + 185);
      x.lineTo(X + 256, Y + 95);
      x.moveTo(X + 256, Y + 185);
      x.lineTo(X + 325, Y + 215);
      x.stroke();
    }
    if (i === 6) {
      x.beginPath();
      x.arc(X + 256, Y + 180, 115, 0, 7);
      x.fill();
      x.fillStyle = bg;
      x.beginPath();
      x.arc(X + 300, Y + 150, 100, 0, 7);
      x.fill();
    }
    if (i === 7)
      for (let k = 0; k < 5; k++)
        x.fillRect(X + 90 + k * 70, Y + 300 - k * 48, 48, 30 + k * 48);
    x.globalAlpha = 1;
    x.fillStyle = fg;
    x.textAlign = 'center';
    x.font = `800 ${a.length > 6 ? 118 : 150}px "Sofia Sans Extra Condensed", sans-serif`;
    x.fillText(a, X + 256, Y + 420, 480);
    x.font = '600 44px "Sofia Sans", sans-serif';
    x.fillText(b, X + 256, Y + 480);
    x.restore();
  });
});

// Advertisement on a wall or a frame; x, y, z is the middle of its lower edge.
export function screen(E, k, x, y, z, ry, w, h, cell = Math.floor(E.rnd() * 8)) {
  const g = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), u = g.attributes.uv, a = w / h;
  for (let i = 0; i < 4; i++) {
    let U = u.getX(i), V = u.getY(i);
    if (a > 1.5)
      V = .06 + V * .5;
    if (a < .6)
      U = .5 + (U - .5) * .8;
    u.setXY(i, (cell % 4 + U) / 4, 1 - ((cell >> 2) + 1 - V) / 2);
  }
  E.bt(k).add(g, M(x + Math.sin(ry) * .13, y, z + Math.cos(ry) * .13, ry, w, h, 1), '#fff');
  E.block('plain', x, y - .15, z, ry, w + .3, h + .3, .22, '#17181a');
}

// Straight bridge truss, cable or pipe between two points.
export function rod(b, c, p, q, r) {
  const a = new THREE.Vector3(...p), d = new THREE.Vector3(...q).sub(a), l = d.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  b.add(CYL, new THREE.Matrix4().compose(a, turn, new THREE.Vector3(r, l, r)), c);
}

// Nearest place on the track to a point, in metres along the road.
export const near = (tr, x, z) => {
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

// Signs above the road; the material 'board' holds four rows, one for a sign.
export const boardTex = (bg, rows) => canvasTex(1024, 1024, x => rows.forEach(([a, b, c], i) => {
  const Y = i * 256;
  x.fillStyle = bg;
  x.fillRect(0, Y, 1024, 256);
  x.strokeStyle = '#eef3ee';
  x.lineWidth = 8;
  x.strokeRect(12, Y + 12, 1000, 232);
  x.fillStyle = '#eef3ee';
  x.textBaseline = 'middle';
  x.font = '700 112px "Sofia Sans", sans-serif';
  x.fillText(a, 210, Y + 92);
  x.font = '500 62px "Sofia Sans", sans-serif';
  x.fillText(b, 212, Y + 190);
  x.fillRect(48, Y + 60, 120, 132);
  x.fillStyle = bg;
  x.font = '800 110px "Sofia Sans", sans-serif';
  x.fillText(c, 80, Y + 132);
  x.strokeStyle = '#eef3ee';
  x.lineWidth = 22;
  x.beginPath();
  x.moveTo(900, Y + 210);
  x.lineTo(900, Y + 60);
  x.moveTo(850, Y + 112);
  x.lineTo(900, Y + 56);
  x.lineTo(950, Y + 112);
  x.stroke();
}), false);
export function boards(E, us, foot = 0) {
  const { pos, bt, block, W, bend } = E;
  us.forEach((u, n) => {
    if (Math.abs(bend(u)) > .02)
      return;
    const p = pos(u, 0);
    const c = Math.cos(p.a);
    const s = Math.sin(p.a);
    const at = (d, y, o = 0) => [p.x - c * d + s * o, p.y + y, p.z + s * d + c * o];
    for (const q of [-1, 1])
      block('metalwall', ...at(q * (W + .9), foot), p.a, .5, 9.6 - foot, .5, '#7d8488');
    for (const y of [8.2, 9.6])
      block('metalwall', ...at(0, y), p.a, 2 * W + 2, .25, .3, '#7d8488');
    for (let k = -W; k < W; k += 1.6)
      rod(bt('iron'), '#7d8488', at(k, 8.3), at(k + 1.6, 9.7), .05);
    for (const [i, d] of [-6, 6].entries()) {
      const [x, y, z] = at(d, 7.1, -.35);
      const g = new THREE.PlaneGeometry(8.4, 2.1).translate(0, 1.05, 0);
      const v = g.attributes.uv;
      const k = (n * 2 + i) % 4;
      for (let q = 0; q < 4; q++)
        v.setY(q, 1 - (k + 1 - v.getY(q)) / 4);
      bt('board').add(g, M(x, y, z, p.a + Math.PI), '#fff');
      block('plain', ...at(d, 7.05, -.2), p.a, 8.6, 2.2, .2, '#22282a');
      // The mirror and the look-back key show this side: bare metal on ribs.
      block('metalwall', ...at(d, 7.1, -.08), p.a, 8.5, 2.1, .06, '#aeb5b8');
      for (const q of [-3, -1, 1, 3])
        block('metalwall', ...at(d + q, 7, -.03), p.a, .14, 2.3, .1, '#7d8488');
    }
  });
}
