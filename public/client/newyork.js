import * as THREE from 'three';
import { Batch, BOX, CYL, M, canvasTex } from './kit.js';
import { shell, roofKinds, adsTex, screen, rod, near } from './houses.js';
import { streets, smooth, KERB } from './streets.js';

// New York: brick avenues, a street of stoops, a square of screens, a great park and a river with a hanging bridge.
const BANK = -311, FAR = -940, BRIDGE = -30, EL = 250;
export const plan = tr => {
  const n = (x, z) => near(tr, x, z);
  return { river: [n(-268, 162), n(-262, -178)], park: [n(-134, -200), n(150, -62)], parkSouth: [n(28, 38), n(-112, 40)], square: [n(158, -44), n(246, -12)], brown: [n(278, 200), n(45, 90)], brown2: [n(-112, 44), n(-160, 180)],
    dip: (x, z) => 9 * smooth(BANK + 4, BANK + .5, x) * (1 - smooth(FAR + 1, FAR - 4, x)) };
};

export const build = ctx => {
  const { tr } = ctx, P = plan(tr);
  return streets(ctx, {
    seed: 1931, open: ['river', 'park'], front: { ave: 8.5, brown: 9.5, square: 11, river: 14, park: 8 }, setts: [],
    kind: ({ within }) => (u, s) => within(u, P.river) && s < 0 ? 'river' : s > 0 && (within(u, P.park) || within(u, P.parkSouth)) ? 'park' : within(u, P.square) ? 'square' : within(u, P.brown) || within(u, P.brown2) ? 'brown' : 'ave',
    gap: k => k === 'square' ? 70 : 78, lane: () => 15,
    extra: (E, add) => {
      E.P = P;
      for (let i = 0; i < tr.N; i++)
        if ((tr.X[i] - EL) * (tr.X[(i + 1) % tr.N] - EL) <= 0)
          for (const s of [-1, 1])
            add(i * tr.ds, s, 20);
    },
    empty: E => (x, z) => x > -132 && x < 150 && z < 24 && z > -190 && E.inside(x, z) || Math.abs(x - EL) < 9 || Math.abs(z - BRIDGE) < 11 && x < -180,
    wet: x => x < BANK + 3 && x > FAR - 4,
    run: k => k === 'brown' ? { want: 8.5, deep: 14, cant: 0, terrace: 0 } : k === 'square' ? { want: 22, deep: 18, cant: 0, terrace: 0 } : { want: 21, deep: 18, cant: 0, terrace: 0 },
    strip: () => 'cars', shopLight: 2.5, mats, props: P => {
      kinds(P);
      roofKinds(P);
    }, house, furnish, marks, sights,
    town: { pick: (h, q) => h > 120 ? q < .5 ? 'glass' : q < .75 ? 'stone' : 'office' : q < .62 ? 'brick' : q < .85 ? 'stone' : 'office', skip: (x, z) => x < BANK + 30 || Math.abs(x - EL) < 26 || Math.hypot(x - 186, z - 92) < 60 },
  });
};

const mats = ({ L }) => {
  const v = { vertexColors: true };
  const std = o => new THREE.MeshStandardMaterial({ ...v, ...o });
  const word = (t, bg, fg, w, h, font) => canvasTex(w, h, x => {
    x.fillStyle = bg;
    x.fillRect(0, 0, w, h);
    x.fillStyle = fg;
    x.font = font;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(t, w / 2, h * .55);
  }, false);
  const ads = adsTex();
  const piers = canvasTex(512, 384, x => {
    x.fillStyle = '#e4dcc6';
    x.fillRect(0, 0, 512, 384);
    x.fillStyle = '#23403a';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '800 104px "Sofia Sans Extra Condensed"';
    ['PIER 7', 'PIER 9', 'PIER 12'].forEach((t, k) => x.fillText(t, 256, 70 + k * 128));
  }, false);
  return { ads: new THREE.MeshBasicMaterial({ ...v, map: ads, color: new THREE.Color(1.5, 1.5, 1.5) }), paper: std({ map: ads.clone(), roughness: .6 }), piers: std({ map: piers, roughness: .6 }), metro: std({ map: word('SUBWAY', '#101214', '#f3f3ee', 512, 118, '700 84px "Sofia Sans"'), roughness: .4 }), steam: new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, x => {
        const g = x.createRadialGradient(64, 64, 2, 64, 64, 62);
        g.addColorStop(0, 'rgba(255,255,255,.7)');
        g.addColorStop(.5, 'rgba(255,255,255,.25)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g;
        x.fillRect(0, 0, 128, 128);
      }, false), transparent: true, depthWrite: false, opacity: .5, color: '#e9e4dc' }) };
};

const box = (b, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) => b.add(BOX, M(x, y, z, ry, w, h, d, rx, rz), c);
const cyl = (b, c, x, y, z, r, h, rx = 0, rz = 0) => b.add(CYL, M(x, y, z, 0, r, h, r, rx, rz), c);
const ball = new THREE.SphereGeometry(1, 14, 10);
function kinds(P) {
  P.def('newsstand', 240, b => {
    const p = b('metalwall'), c = '#2a4f43';
    box(p, c, 0, 0, 0, 3.8, .7, 1.9);
    box(p, c, 0, 0, -.9, 3.8, 2.7, .1);
    for (const x of [-1.85, 1.85])
      box(p, c, x, 0, 0, .1, 2.7, 1.9);
    box(p, '#1f3b32', 0, 2.6, .2, 4.2, .25, 2.6);
    for (let k = 0; k < 9; k++)
      box(b('cloth'), k % 2 ? '#e9e4d6' : '#8c2a20', -1.87 + k * .4675, 2.42, 1.75, .4675, .03, 1.1, 0, .38);
    box(b('glow'), '#fff0d0', 0, 2.52, .5, 3.4, .06, .12);
    // The covers of the papers on the three shelves are cut out of the posters of the town.
    for (let k = 0; k < 33; k++) {
      const row = k / 11 | 0, cell = k * 5 + row, g = new THREE.PlaneGeometry(.28, .4), u = g.attributes.uv;
      for (let i = 0; i < 4; i++)
        u.setXY(i, (cell % 4 + .1 + u.getX(i) * .8) / 4, 1 - ((cell >> 2) % 2 + .95 - u.getY(i) * .9) / 2);
      b('paper').add(g, M(-1.62 + k % 11 * .324, .95 + row * .5, .72 - row * .5, 0, 1, 1, 1, -.3), '#fff');
    }
    for (let row = 0; row < 3; row++)
      box(p, c, 0, .68 + row * .5, .74 - row * .5, 3.7, .06, .24);
    box(b('ads'), '#fff', 1.92, .5, 0, .04, 1.8, 1.4);
  });
  P.def('subway', 260, b => {
    const i = b('iron'), g = '#1f4a34';
    for (const x of [-1.5, 1.5]) {
      box(i, g, x, .95, 0, .08, .08, 5);
      box(i, g, x, .1, 0, .08, .08, 5);
      for (let k = 0; k < 21; k++)
        box(i, g, x, 0, -2.5 + k * .25, .04, 1, .04);
      box(i, g, x, 0, 2.5, .22, 1.3, .22);
      cyl(i, g, x, 1.3, 2.5, .05, 1.1);
      b('glow').add(ball, M(x, 2.6, 2.5, 0, .24), '#d8ffd8');
    }
    box(i, g, 0, 0, -2.5, 3, 1, .08);
    b('metro').add(BOX, M(0, 2.0, 2.5, 0, 2.6, .55, .08), '#fff');
    box(b('plain'), '#0a0a0b', 0, .02, 0, 2.9, .02, 4.9);
    for (let k = 0; k < 5; k++)
      box(b('concrete'), '#8f8a80', 0, .03, 2.3 - k * .4, 2.8, .04, .3);
  });
  P.def('steamer', 260, b => {
    for (let k = 0; k < 6; k++)
      cyl(b('plain'), k % 2 ? '#e8e4da' : '#e2571c', 0, k * .42, 0, .3, .42);
  });
  P.def('shed', 240, b => {
    const w = b('wood'), i = b('iron');
    for (let k = 0; k < 4; k++)
      for (const z of [-1.5, 1.7]) {
        cyl(i, '#7a7f82', -4.2 + k * 2.8, 0, z, .05, 3.1);
        if (k < 3)
          rod(i, '#7a7f82', [-4.2 + k * 2.8, .3, z], [-1.4 + k * 2.8, 2.9, z], .025);
      }
    box(w, '#8a6a48', 0, 3.1, .1, 9, .12, 3.8);
    box(b('plain'), '#1f4a3a', 0, 3.2, 2, 9, 1.1, .06);
    box(b('plain'), '#1f4a3a', 4.5, 3.2, .1, .06, 1.1, 3.8);
    box(b('plain'), '#1f4a3a', -4.5, 3.2, .1, .06, 1.1, 3.8);
  });
  P.def('tank', 620, b => {
    const w = b('wood'), i = b('iron');
    for (const x of [-1.4, 1.4])
      for (const z of [-1.4, 1.4])
        cyl(i, '#1f1f21', x, 0, z, .1, 3.8);
    for (const y of [1.2, 2.6])
      for (const s of [-1, 1]) {
        box(i, '#1f1f21', 0, y, s * 1.4, 2.8, .1, .08);
        box(i, '#1f1f21', s * 1.4, y, 0, .08, .1, 2.8);
      }
    w.add(new THREE.CylinderGeometry(2, 2.1, 4.2, 22), M(0, 5.9, 0), '#8a6549');
    for (let k = 0; k < 6; k++)
      i.add(new THREE.TorusGeometry(2.09, .03, 4, 26).rotateX(Math.PI / 2), M(0, 4.1 + k * .7, 0), '#26211d');
    w.add(new THREE.ConeGeometry(2.35, 1.5, 22), M(0, 8.75, 0), '#5a4334');
  });
  P.def('stoop', 260, b => {
    const c = b('concrete'), k0 = '#8a5f4a', i = b('iron');
    for (let k = 0; k < 7; k++)
      box(c, k0, 0, 0, .3 + (6 - k) * .32, 1.5, .2 + k * .2, .33);
    box(c, k0, 0, 0, .1, 1.5, 1.6, .5);
    for (const x of [-.85, .85]) {
      box(c, k0, x, 0, 1.25, .2, .5, 2.6);
      i.add(CYL, M(x, 2.5, .1, 0, .025, 2.7, .025, 2.12), '#111');
      for (let k = 0; k < 6; k++)
        cyl(i, '#111', x, .3 + (5 - k) * .24, 2.3 - (5 - k) * .4, .015, .95);
      box(i, '#111', x, 0, 2.55, .1, 1.35, .1);
      b('plain').add(ball, M(x, 1.42, 2.55, 0, .09), '#111');
    }
    box(b('paint'), '#fff', 0, 1.6, -.02, 1.1, 2.3, .1);
    box(b('pane'), '#1c2226', 0, 2.6, .05, .7, 1.1, .02);
    box(c, '#a77a60', 0, 3.9, .1, 1.9, .3, .5);
    for (const x of [-.8, .8])
      box(c, '#a77a60', x, 1.6, .06, .25, 2.4, .3);
  });
  P.def('roofad', 640, b => {
    const i = b('iron');
    for (let k = -3; k < 4; k++) {
      box(i, '#2b2d2f', k * 1.6, 0, 0, .12, 3, .12);
      rod(i, '#2b2d2f', [k * 1.6, 0, -2.2], [k * 1.6, 5, 0], .05);
    }
    b('adframe').add(BOX, M(0, 2.6, .1, 0, 11, 5, .16), '#1a1b1d');
  });
}

const BRICK = ['#ffffff', '#e8cbb8', '#c9a898', '#f3e2cc', '#cf9680', '#b98d7c'];
const BROWN = ['#9a6b52', '#8a5a44', '#a87c62', '#b58f78', '#7c5242'];
const house = E => {
  const { rnd, pick, props, bt, rails, block } = E;
  return function (front, back, y, kind, o) {
    if (kind === 'brown') {
      const st = rnd() < .75 ? 'old2' : 'brick';
      const col = st === 'brick' ? pick(BRICK) : pick(BROWN);
      const H = shell(E, front, back, y, { st, col, floors: 4 + (rnd() < .3 ? 1 : 0), shop: o.corner && rnd() < .8 ? 4.2 : 0, crown: st === 'brick' ? '#5c4a3e' : '#6f4a39', cornice: .75, belts: [1], clutter: 1, things: ['vent', 'stairhead', 'vent'], awnings: ['#1c3d2f', '#5e1a16', '#23344a'], parapet: .5, roofCol: '#6f6b66' });
      const e = H.edges[0];
      if (e && !o.corner && !o.side) {
        const [x, , z] = H.at(e, .24, 0, 0);
        props.put('stoop', x, y, z, e.ry, 1, pick(['#1d2b3a', '#3a1613', '#12261d', '#1a1a1c']));
        for (const q of [.55, .8]) {
          const [a, , b] = H.at(e, q, .7, 0);
          rails.push([a, y, b, e.ry, e.l * .24, .95]);
        }
        if (rnd() < .5) {
          const [a, , b] = H.at(e, .7, .4, 0);
          props.put('planter', a, y, b, e.ry, .8);
        }
      }
      return;
    }
    const sq = kind === 'square';
    const r = rnd();
    const tall = !o.side && rnd() < (sq ? .55 : .3);
    const st = sq ? pick(['office', 'glass', 'stone', 'brick']) : r < .55 ? 'brick' : r < .82 ? 'stone' : 'office';
    const fl = sq ? 9 + Math.floor(rnd() * 14) : tall ? 14 + Math.floor(rnd() * 12) : 5 + Math.floor(rnd() * 8);
    const H = shell(E, front, back, y, { st, col: st === 'brick' ? pick(BRICK) : undefined, shop: sq ? 6 : 4.6, shopBay: sq ? 5 : 4.5, floors: fl, steps: tall && o.w > 14 ? [[.5, 2], [.78, 2]] : null, crown: st === 'brick' ? pick(['#b7a994', '#6a5648', '#8d8172']) : st === 'stone' ? '#d3cbbb' : '#8c9093', cornice: st === 'brick' ? .8 : .4, belts: [1, fl - 1], clutter: 3, ac: st === 'brick' ? .12 : 0, awnings: ['#1c3d2f', '#5e1a16', '#23344a', '#6b5426', '#2a2a2c'], awn: .55, parapet: 1.1, roofCol: '#7a7772' });
    if (!tall && st !== 'glass' && rnd() < .5)
      props.put('tank', H.ctr[0], H.top, H.ctr[1], rnd() * 6);
    if (rnd() < .2)
      props.put('antenna', H.ctr[0], H.top, H.ctr[1], 0);
    for (const e of H.edges) {
      if (e.l < 9)
        continue;
      // Fire stairs zigzag down the brick fronts.
      if (st === 'brick' && !tall && rnd() < .75) {
        const t = .25 + rnd() * .5, w = 5.4;
        for (let f = 1; f < Math.min(fl, 9); f++) {
          const up = H.y0 + f * H.s.floor + .15, [x, , z] = H.at(e, t, .72, 0);
          block('iron', x, up, z, e.ry, w, .07, 1.3, '#17181a');
          const [a, , b] = H.at(e, t, 1.36, 0);
          rails.push([a, up + .06, b, e.ry, w, .95]);
          if (f < Math.min(fl, 9) - 1) {
            const q = f % 2 ? 1 : -1, m = H.at(e, t, .85, 0);
            bt('iron').add(BOX, M(m[0], up + H.s.floor * .5, m[2], e.ry, Math.hypot(3.2, H.s.floor), .07, .5, 0, q * Math.atan2(H.s.floor, 3.2)), '#1b1c1e');
          }
        }
      }
      else if (rnd() < .3 && !sq)
        for (const t of [.3, .7]) {
          const [x, , z] = H.at(e, t, .1, 0);
          props.put('flag', x, H.y0 + 1.5, z, e.ry, 1, null);
        }
      if (sq) {
        const w = e.l * .86, [x, , z] = H.at(e, .5, .4, 0), h1 = 4 + rnd() * 3;
        screen(E, 'ads', x, H.y0 + .3, z, e.ry, w, h1);
        const n = rnd() < .5 ? 1 : 2;
        let up = H.y0 + h1 + 1;
        for (let k = 0; k < 3 && up < H.top - 8; k++) {
          const hh = 6 + rnd() * 9, ww = n === 1 ? Math.min(w, hh * 1.6) : w / 2 - .5;
          for (let q = 0; q < n; q++) {
            const [a, , b] = H.at(e, n === 1 ? .5 : .27 + q * .46, .4, 0);
            if (rnd() < .85)
              screen(E, 'ads', a, up, b, e.ry, ww, Math.min(hh, H.top - up - 2));
          }
          up += hh + 1;
        }
      }
      else if (!tall && !o.side && rnd() < .22) {
        const [x, , z] = H.at(e, .5, -1.5, 0);
        if (e.l > 12) {
          props.put('roofad', x, H.top + .4, z, e.ry);
          screen(E, 'paper', x + e.nx * .3, H.top + 3.2, z + e.nz * .3, e.ry, 10.6, 4.7);
        }
      }
    }
  };
};

const furnish = (E, { u, n, s, k, F, P1, near, sharp, K }) => {
  const { props, pos, facing, rnd, spots, parked, person, standing, walking, movers, pick, W } = E, y0 = p => p.y + KERB;
  if (near || sharp && K < 0) {
    const p = P1(.42);
    props.put('guard', p.x, y0(p), p.z, facing(p, s), .86);
  }
  if (near)
    return;
  const beat = n % 10, p = P1(1.6);
  if (beat === 0) {
    spots.push([p.x, p.y, p.z, .62 + rnd() * .2, pick([3, 4, 4, 5])]);
    props.put('grate', p.x, p.y + .06, p.z, p.a);
  }
  if (beat === 5 && n % 20 === 5) {
    const q = P1(3.5);
    props.put('mast', q.x, y0(q), q.z, facing(q, s));
  }
  if ((beat === 3 || beat === 6 || beat === 8) && !sharp && rnd() < .7 && !E.jointAt(u, s, 7))
    parked(p.x, p.y + .05, p.z, p.a + (s < 0 ? Math.PI : 0));
  if (beat === 7 || beat === 2) {
    const q = P1(3.7), r = rnd(), y = y0(q), f = facing(q, s);
    if (r < .16)
      props.put('hydrant', q.x, y, q.z, f);
    else if (r < .28)
      props.put('mailbox', q.x, y, q.z, f);
    else if (r < .4)
      props.put('newsbox', q.x, y, q.z, f);
    else if (r < .5)
      props.put('cart', q.x, y, q.z, f);
    else if (r < .56 && F > 8)
      props.put('newsstand', q.x, y, q.z, f);
    else if (r < .66 && k !== 'park')
      props.put('bags', q.x, y, q.z, f);
    else if (r < .74)
      props.put('bin', q.x, y, q.z, f);
    else if (r < .8)
      props.put('shelter', q.x, y, q.z, f);
    else if (r < .9)
      props.put('bench', q.x, y, q.z, f);
  }
  if (n % 60 === 24 && k === 'ave') {
    const q = P1(F - 2.2);
    props.put('shed', q.x, y0(q), q.z, facing(q, s));
  }
  if (n % 110 === 37 && k !== 'brown') {
    const q = P1(F - 3.2);
    props.put('subway', q.x, y0(q), q.z, q.a);
  }
  if (rnd() < (k === 'square' ? .75 : k === 'park' || k === 'river' ? .16 : .32)) {
    const d = 4.4 + rnd() * Math.max(.5, F - 6), q = pos(u + rnd() * 2, s * (W + d));
    if (rnd() < .5)
      movers.push({ n: pick(walking), u, d: s * (W + d), v: (rnd() < .5 ? -1 : 1) * (1 + rnd() * .5) });
    else
      person(standing, q.x, y0(q), q.z, rnd() * 6.3);
  }
};

// Steam comes from the manholes.
const marks = E => {
  const { L, pos, rnd, tr, props } = E;
  E.steam = [];
  for (let u = 90; u < L; u += 170) {
    const p = pos(u + rnd() * 60, (rnd() < .5 ? -1 : 1) * (tr.half + 1.6));
    props.put('steamer', p.x, p.y, p.z);
    E.steam.push([p.x, p.y + 2.5, p.z]);
  }
};

function sights(E) {
  const { scene, tr, height, dist, rnd, pick, W, pos, props, bt, block, slab, spots, person, standing, sitting, mats, inside, M2 } = E;
  const moving = [];
  // The park: lawns with paths, rocks, a lake with a small bridge, and a terrace.
  {
    const ok = (x, z) => x > -130 && x < 140 && z < 22 && inside(x, z) && dist(x, z)[0] > W + 7.5;
    const C = [-20, -95];
    const lake = (x, z) => ((x - C[0]) / 52) ** 2 + ((z - C[1]) / 27) ** 2 + Math.sin(x * .11) * .12 + Math.sin(z * .17 + 1) * .12;
    slab(mats.mLawn, -130, -186, 140, 24, ok, 4, 5, .07);
    const path = (x, z) => {
      const a = Math.abs(z + 95 + Math.sin(x * .035) * 46 - 8);
      const b = Math.abs(x - 62 + Math.sin(z * .04) * 14);
      const c = Math.abs(x + 88 - Math.sin(z * .05) * 10);
      return Math.min(a + (lake(x, z) < 1.5 ? 9 : 0), b, c);
    };
    slab(mats.mSand, -130, -186, 140, 24, (x, z) => ok(x, z) && path(x, z) < 3.4 && lake(x, z) > 1.15, 4, 2.5, .12);
    const S = new THREE.Shape();
    for (let k = 0; k <= 60; k++) {
      const a = k / 60 * 6.2832;
      let r = 1;
      for (let q = 0; q < 12; q++) {
        const v = lake(C[0] + Math.cos(a) * 52 * r, C[1] + Math.sin(a) * 27 * r);
        r *= 1 / Math.sqrt(Math.max(.2, v));
      }
      S[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 52 * r, -Math.sin(a) * 27 * r);
    }
    const y = height(...C) + .16;
    bt('lake').add(new THREE.ShapeGeometry(S).rotateX(-Math.PI / 2), M(C[0], y, C[1]), '#fff');
    for (let k = 0; k < 70; k++) {
      const a = k / 70 * 6.2832;
      let r = 1;
      for (let q = 0; q < 12; q++)
        r /= Math.sqrt(Math.max(.2, lake(C[0] + Math.cos(a) * 52 * r, C[1] + Math.sin(a) * 27 * r)));
      const x = C[0] + Math.cos(a) * 52.5 * r, z = C[1] + Math.sin(a) * 27.6 * r, q = .5 + rnd() ** 3 * 1.6;
      bt('stone').add(new THREE.IcosahedronGeometry(1, 1), M(x, y - .1, z, rnd() * 6, q * 1.3, q * .7, q), pick(['#8b8881', '#77746e', '#9a958c']));
    }
    // A stone bridge with one low arch over the lake.
    {
      const s = new THREE.Shape();
      s.moveTo(-17, -1);
      s.lineTo(-17, .4);
      s.quadraticCurveTo(0, 6.4, 17, .4);
      s.lineTo(17, -1);
      s.lineTo(9, -1);
      s.quadraticCurveTo(0, 4.6, -9, -1);
      const g = new THREE.ExtrudeGeometry(s, { depth: 6, bevelEnabled: false, curveSegments: 14 }), q = g.attributes.uv;
      for (let i = 0; i < q.count; i++)
        q.setXY(i, q.getX(i) / 4, q.getY(i) / 4);
      bt('blocks').add(g, M(C[0] + 27, y, C[1] + 13, .9), '#cbbfa6');
    }
    for (let k = 0; k < 900 && k < 900; k++) {
      const x = -128 + rnd() * 262, z = -184 + rnd() * 204, d = path(x, z);
      if (!ok(x, z) || lake(x, z) < 1.35 || d < 4.6)
        continue;
      const dense = Math.sin(x * .05 + 2) + Math.sin(z * .06) > -.1;
      if (rnd() < (dense ? .42 : .08))
        spots.push([x, height(x, z), z, .75 + rnd() * .45, pick([3, 4, 4, 5, 5])]);
      else if (rnd() < .05)
        person(standing, x, height(x, z) + .08, z, rnd() * 6);
    }
    for (let x = -124; x < 130; x += 11) {
      const z = -95 - Math.sin(x * .035) * 46 + 8;
      if (ok(x, z + 4) && lake(x, z) > 1.7) {
        props.put('lamp', x, height(x, z) + .1, z + 3.8, 0, .8);
        if (rnd() < .7) {
          props.put('bench', x + 4, height(x, z) + .1, z + 3.9, Math.PI);
          if (rnd() < .6)
            person(sitting, x + 4, height(x, z) + .08, z + 3.9, Math.PI);
        }
      }
    }
    for (let k = 0; k < 9; k++) {
      const x = -110 + rnd() * 230, z = -170 + rnd() * 180, r = 2 + rnd() * 3.4;
      if (!ok(x, z) || lake(x, z) < 1.7 || path(x, z) < 6)
        continue;
      bt('stone').add(new THREE.IcosahedronGeometry(1, 2), M(x, height(x, z), z, rnd() * 6, r * 1.6, r * .6, r), '#7b7973');
    }
    for (const [a, b] of [E.P.park, E.P.parkSouth])
      for (let u = a + 3; u < a + E.wrap(b - a) - 3; u += 3) {
        const p = pos(u, W + 8.1);
        if ((u - a) % 74 < 7)
          continue;
        block('blocks', p.x, p.y - .3, p.z, p.a + Math.PI / 2, 3.1, 1.3, .5, '#a39c90', 3);
        block('concrete', p.x, p.y + 1, p.z, p.a + Math.PI / 2, 3.15, .14, .66, '#b8b2a6');
      }
  }
  // The river: quay wall, piers with sheds and boats, and the bridge whose approach passes over the avenue.
  {
    slab(mats.mPave, BANK, -420, BANK + 40, 420, (x, z) => dist(x, z)[0] > W + 13 && dist(x, z)[0] < 90 && x < tr.X[dist(x, z)[1]], 2.6, 5, .12);
    block('blocks', BANK - .5, -8, 0, Math.PI / 2, 3000, 8.2, 1.4, '#a9a294', 4);
    block('blocks', FAR, -8, 0, Math.PI / 2, 3000, 8.6, 1.4, '#a9a294', 4);
    for (let z = -400; z < 400; z += 2.4)
      props.put('guard', BANK + .4, .1, z, Math.PI / 2, 1);
    for (const [k, [z, l]] of [[-150, 74], [64, 92], [150, 60]].entries()) {
      block('wood', BANK - l / 2, -.6, z, 0, l, .7, 17, '#9a7a58', 3);
      for (let k = 4; k < l; k += 8)
        for (const q of [-8, 8])
          bt('wood').add(CYL, M(BANK - k, -8, z + q, 0, .3, 8.6, .3), '#4a3626');
      pier(E, z, l - 4, k);
      for (let k = 0; k < 6; k++)
        person(standing, BANK - 3 - rnd() * l * .15, .1, z + (rnd() - .5) * 12, rnd() * 6);
    }
    const c = '#9c8f7e';
    const x0 = -214;
    const xT = [-420, -760];
    const top = 74;
    const deck = x => 9 + 15 * smooth(-214, -430, x) * (1 - .35 * smooth(-760, -1000, x));
    const w = 15;
    for (const X of xT) {
      const S = new THREE.Shape();
      S.moveTo(-11, -9);
      S.lineTo(-11, top);
      S.lineTo(11, top);
      S.lineTo(11, -9);
      for (const s of [-1, 1]) {
        const h = new THREE.Path(), m = s * 4.9;
        h.moveTo(m - 3, 22);
        h.lineTo(m - 3, 46);
        h.quadraticCurveTo(m - 2.6, 54, m, 57);
        h.quadraticCurveTo(m + 2.6, 54, m + 3, 46);
        h.lineTo(m + 3, 22);
        S.holes.push(h);
      }
      const g = new THREE.ExtrudeGeometry(S, { depth: 9, bevelEnabled: false, curveSegments: 8 }), u = g.attributes.uv;
      for (let i = 0; i < u.count; i++)
        u.setXY(i, u.getX(i) / 5, u.getY(i) / 5);
      bt('blocks').add(g, M(X - 4.5, 0, BRIDGE, Math.PI / 2), c);
      block('blocks', X, top, BRIDGE, 0, 11, 2.4, 24, c);
      block('blocks', X, 18, BRIDGE, 0, 10.4, 1.4, 23, c);
      block('blocks', X, -9, BRIDGE, 0, 15, 14, 28, c);
    }
    const cable = x => {
      if (x > xT[0]) {
        const t = (x - xT[0]) / (x0 - 10 - xT[0]);
        return top + (deck(x0) + 1 - top) * t - 10 * Math.sin(t * Math.PI);
      }
      if (x < xT[1]) {
        const t = (xT[1] - x) / 240;
        return top + (deck(x) - top) * t - 8 * Math.sin(t * Math.PI);
      }
      const t = (x - xT[1]) / (xT[0] - xT[1]) * 2 - 1;
      return deck(x) + 3 + (top - deck(xT[0]) - 3) * t * t;
    };
    for (let x = x0; x > -1000; x -= 8) {
      const a = deck(x), b = deck(x - 8), m = (a + b) / 2;
      const tilt = Math.atan2(a - b, 8);
      const beam = (k, y, z, h, d, col) => bt(k).add(BOX, M(x - 4, y, z, 0, 8 / Math.cos(tilt) + .06, h, d, 0, tilt), col);
      beam('metalwall', m - .5, BRIDGE, .5, w, '#6d6257');
      // Steel shows its members only near the road; far away the same truss would flicker.
      const close = x > -400, steel = '#8c7156';
      for (const s of [-1, 1]) {
        const z = BRIDGE + s * w / 2;
        if (!close) {
          beam('iron', m - .6, z, 2.8, .15, steel);
          beam('iron', m + 2.2, z, .3, .3, steel);
        }
        else {
          beam('iron', m - 1.5, z, .7, .5, steel);
          beam('iron', m + 2.7, z, .5, .5, steel);
          beam('plain', m + .1, z - s * .5, .22, .1, '#b8ae9c');
          for (const q of [0, 4]) {
            const y = a + (b - a) * q / 8;
            block('iron', x - q, y - 1.2, z, 0, .42, 4, .4, steel);
            for (const d of [-1, 1])
              bt('iron').add(BOX, M(x - q - 2 + 2 * d, y + (b - a) / 4 - 1.1, z, 0, .2, 5.8, .16, 0, d * .76), steel);
          }
        }
      }
      if (close) {
        for (const q of [1, 3, 5, 7]) {
          const y = a + (b - a) * q / 8;
          block('iron', x - q, y - 1.5, BRIDGE, 0, .3, 1, w, '#75604c');
          block('iron', x - q, y - 1.56, BRIDGE, 0, .7, .1, w, steel);
        }
        for (const o of [-4.5, 0, 4.5])
          beam('iron', m - 1, BRIDGE + o, .5, .3, '#75604c');
      }
      for (const s of [-1, 1]) {
        rod(bt('iron'), '#7b7064', [x, cable(x), BRIDGE + s * w / 2], [x - 8, cable(x - 8), BRIDGE + s * w / 2], .24);
        if (cable(x) - a > 2)
          rod(bt('iron'), '#857a6d', [x, a, BRIDGE + s * w / 2], [x, cable(x), BRIDGE + s * w / 2], .06);
      }
      if (x < BANK && x % 24 === x0 % 24)
        props.put('mast', x, m, BRIDGE - 7, 0, .7);
    }
    // Stone piers of the approach, clear of the road.
    for (let x = x0 + 4; x > BANK; x -= 7)
      if (dist(x, BRIDGE)[0] > W + 2.5)
        block('blocks', x, -1, BRIDGE, 0, 4, deck(x) - .2, w - 1, '#b3a692', 4);
    block('blocks', x0 + 8, -1, BRIDGE, 0, 14, deck(x0) + 2, w + 3, '#b3a692', 4);
    const boat = (x, z, v, l, col) => {
      const G = new THREE.Group(), B = {}, b = k => B[k] ||= new Batch(), H = new THREE.Shape();
      H.moveTo(-l / 2, -4);
      H.lineTo(l / 2 - 9, -4);
      H.quadraticCurveTo(l / 2 - 1, -2.6, l / 2, 0);
      H.quadraticCurveTo(l / 2 - 1, 2.6, l / 2 - 9, 4);
      H.lineTo(-l / 2, 4);
      b('plain').add(new THREE.ExtrudeGeometry(H, { depth: 3, bevelEnabled: false }).rotateX(-Math.PI / 2), M(0, -1, 0), col);
      for (let k = 0; k < 2; k++) {
        b('plain').add(BOX, M(-2, 2 + k * 2.7, 0, 0, l * .7 - k * 6, 2.5, 7 - k * 1.4), '#ece8dc');
        b('pane').add(BOX, M(-2, 2.9 + k * 2.7, 0, 0, l * .68 - k * 6, 1, 7.1 - k * 1.4), '#20292e');
      }
      b('plain').add(BOX, M(l * .18, 7.4, 0, 0, 5, 2.2, 4), '#ece8dc');
      b('plain').add(CYL, M(-l * .15, 7.4, 0, 0, 1, 3.4, 1), col);
      for (const [k, q] of Object.entries(B))
        G.add(q.mesh(M2[k]));
      scene.add(G);
      moving.push(t => {
        const q = ((z + v * t + 700) % 1400 + 1400) % 1400 - 700;
        G.position.set(x, -3, q);
        G.rotation.y = v > 0 ? -Math.PI / 2 : Math.PI / 2;
      });
    };
    boat(-520, 100, 6, 46, '#d8641c');
    boat(-640, -300, -5, 40, '#1f3a4c');
    boat(-380, 240, -2.4, 22, '#8c2320');
  }
  // The elevated line on riveted steel legs.
  {
    const x = EL, z0 = -640, z1 = 640, yD = 8.6, g = '#3e5a4c';
    for (let z = z0; z < z1; z += 14) {
      const q = dist(x, z)[0];
      for (const s of [-1, 1]) {
        block('iron', x + s * 3.4, yD - 1.4, z + 7, 0, .4, 1.4, 14, g);
        block('iron', x + s * 4.3, yD + .95, z + 7, 0, .06, .08, 14, g);
        for (let k = 0; k < 7; k++) {
          block('iron', x + s * 3.65, yD - 1.35, z + k * 2 + 1, 0, .12, 1.25, .1, '#31483d');
          block('iron', x + s * 4.3, yD, z + k * 2 + 1, 0, .06, 1, .06, g);
        }
      }
      for (let k = 0; k < 20; k++)
        block('wood', x, yD, z + k * .7 + .3, 0, 8.4, .16, .28, '#5c4636');
      for (const s of [-1.1, 1.1])
        for (const r of [-.72, .72])
          block('metalwall', x + s * 1.75 + r, yD + .16, z + 7, 0, .08, .14, 14, '#8a8580');
      if (q > W + 1.6) {
        for (const s of [-1, 1]) {
          block('iron', x + s * 3.6, height(x, z), z, 0, .5, yD - 1.4, .5, g);
          block('iron', x + s * 3.6, height(x, z), z, 0, .95, .5, .95, g);
          rod(bt('iron'), g, [x + s * 3.6, yD - 3.2, z], [x + s * 1.6, yD - 1.4, z], .1);
        }
        block('iron', x, yD - 1.6, z, 0, 8, .6, .4, g);
      }
    }
    const cars = Array.from({ length: 6 }, () => {
      const G = new THREE.Group(), B = {}, b = k => B[k] ||= new Batch();
      b('metalwall').add(BOX, M(0, .7, 0, 0, 2.6, 2.6, 15), '#b9bdbe');
      b('pane').add(BOX, M(0, 1.8, 0, 0, 2.64, .8, 14.2), '#1d2326');
      for (let k = -3; k < 4; k++)
        b('metalwall').add(BOX, M(0, 1.7, k * 2.1, 0, 2.66, 1, .5), '#b9bdbe');
      for (const y of [.9, 1.1, 1.3])
        b('metalwall').add(BOX, M(0, y, 0, 0, 2.66, .05, 15), '#8f9495');
      b('plain').add(BOX, M(0, 3.3, 0, 0, 2.3, .25, 14.8), '#77797a');
      b('iron').add(BOX, M(0, .2, 0, 0, 2.1, .5, 12), '#1a1a1b');
      for (const [k, q] of Object.entries(B))
        G.add(q.mesh(M2[k]));
      scene.add(G);
      return G;
    });
    moving.push(t => cars.forEach((c, k) => {
      const z = z0 + ((t * 14 + 420) % 1500) - k * 15.4;
      c.position.set(x + 1.9, yD + .1, z);
      c.visible = z > z0 + 6 && z < z1 - 6;
    }));
  }
  farShore(E);
  // Steam and changing screens.
  {
    const time = plumes(scene, E.steam, M2.steam.map);
    let shown = 0;
    moving.push(t => {
      time.value = t;
      const c = Math.floor(t / 5);
      if (c !== shown) {
        shown = c;
        M2.ads.map.offset.set((c % 4) / 4, (c % 8 > 3 ? .5 : 0));
      }
    });
  }
  return t => { for (const f of moving)
    f(t); };
}

// Steam over the vents: puffs that rise, grow and lean with the wind; all of them are one draw. The tops of the plumes reach the sun.
function plumes(scene, vents, map) {
  const PUFFS = 11, n = vents.length * PUFFS, g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('vent', new THREE.InstancedBufferAttribute(new Float32Array(vents.flatMap(v => Array.from({ length: PUFFS }, (_, k) => [...v, k / PUFFS]).flat())), 4));
  g.instanceCount = n;
  const time = { value: 0 }, fog = scene.fog;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { map: { value: map }, time, far: { value: fog.far * .5 } },
    vertexShader: `
attribute vec4 vent;
uniform float time, far;
varying vec2 at;
varying vec4 tone;
void main() {
  float a = fract(time * .13 + vent.w), id = floor(time * .13 + vent.w) + vent.w * 9. + vent.x, turn = id * 7. + a * 1.5;
  vec3 p = vent.xyz + vec3(3.4 * a * a, 10.5 * pow(a, .8), 1.8 * a * a) + a * vec3(sin(id * 3.), 0., cos(id * 5.));
  vec4 mv = viewMatrix * vec4(p, 1.);
  float size = .45 + 3.6 * a;
  mv.xy += mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * position.xy * size;
  at = position.xy * .5 + .5;
  // Close to the eye a puff would cover the picture.
  float near = smoothstep(2., 9., -mv.z) * (1. - smoothstep(far * .5, far, -mv.z));
  tone = vec4(mix(vec3(.40, .43, .48), vec3(1.25, 1.08, .86), smoothstep(.2, .9, a)), 1.15 * smoothstep(0., .08, a) * (1. - a) * near);
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
uniform sampler2D map;
varying vec2 at;
varying vec4 tone;
void main() {
  gl_FragColor = vec4(tone.rgb, tone.a * texture2D(map, at).a);
}`,
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  // pack.js leaves alone what has a hook; it would take these for still copies of one thing.
  o.onBeforeRender = () => {};
  scene.add(o);
  return time;
}

// A pier house: a portal with three gates towards the quay, behind it the long shed with sliding doors and a row of skylights.
function pier(E, z, l, k) {
  const { block, bt, rnd } = E, WALL = ['#7f9488', '#a2907a', '#6f8390'][k], TRIM = '#dcd4c0', x0 = BANK - 2.5, x1 = BANK - l, w = 14, h = 6.2;
  const face = new THREE.Shape([[-8, 0], [8, 0], [8, 8.4], [4.6, 8.4], [3.6, 10.4], [-3.6, 10.4], [-4.6, 8.4], [-8, 8.4]].map(p => new THREE.Vector2(...p)));
  for (const [c, half, up] of [[-5.3, 1.7, 4.4], [0, 2.5, 5.6], [5.3, 1.7, 4.4]]) {
    const gate = new THREE.Path();
    gate.moveTo(c - half, .02);
    gate.lineTo(c + half, .02);
    gate.lineTo(c + half, up - half * .5);
    gate.quadraticCurveTo(c + half, up, c, up);
    gate.quadraticCurveTo(c - half, up, c - half, up - half * .5);
    gate.lineTo(c - half, .02);
    face.holes.push(gate);
    block('dark2', x0 - 2.6, .1, z - c, Math.PI / 2, half * 2, up, .1, '#2b2a28');
    bt('glow').add(BOX, M(x0 - 2.4, up - 1.2, z - c, 0, .1, .16, half * 1.2), '#ffd9a0');
  }
  const front = new THREE.ExtrudeGeometry(face, { depth: .8, bevelEnabled: false, curveSegments: 8 }), uv = front.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4);
  bt('concrete').add(front, M(x0 - .8, .1, z, Math.PI / 2), WALL);
  for (const [y, a, b] of [[8.4, 16.6, .5], [6.7, 16.3, .26], [10.4, 7.8, .4]])
    block('concrete', x0 - .35, y, z, Math.PI / 2, a, b, 1.3, TRIM);
  for (const c of [-7.6, -3.05, 3.05, 7.6])
    block('concrete', x0 + .05, .1, z - c, Math.PI / 2, .7, 6.7, .3, TRIM);
  const name = new THREE.PlaneGeometry(6.4, 1.6), q = name.attributes.uv;
  for (let i = 0; i < 4; i++)
    q.setY(i, (2 - k + q.getY(i)) / 3);
  bt('piers').add(name, M(x0 + .12, 9.3, z, Math.PI / 2), '#fff');
  const mid = (x0 - 3 + x1) / 2, long = x0 - 3 - x1;
  block('metalwall', mid, .1, z, 0, long, h, w, WALL);
  for (const s of [-1, 1]) {
    const pitch = .24, wide = w / 2 / Math.cos(pitch) + .5;
    bt('metalwall').add(BOX, M(mid, h + .75, z + s * w * .25, 0, long + .8, .14, wide, s * pitch), '#8d9391');
    for (let x = x1 + 4; x < x0 - 6; x += 8.5) {
      block(rnd() < .3 ? 'dark2' : 'metalwall', x, .1, z + s * w / 2, 0, 4, 4.2, .12, rnd() < .5 ? '#5e4336' : '#38484a');
      block('plain', x, 4.3, z + s * w / 2, 0, 4.4, .2, .3, TRIM);
      block('pane', x + 4.2, 4.6, z + s * w / 2, 0, 2.6, 1, .1, '#39474c');
      block('iron', x + 2.3, .1, z + s * (w / 2 + .06), 0, .24, h - .1, .16, TRIM);
    }
  }
  block('pane', mid, h + 1.5, z, 0, long * .86, 1, 2.6, '#4a5a60');
  block('metalwall', mid, h + 2.5, z, 0, long * .88, .16, 3.2, '#8d9391');
}

// Across the river: stores along the water, two groups of towers behind them, cranes and chimneys. From the avenue it is 700 m and more away.
function farShore(E) {
  const { town, rnd, pick, block, bt } = E, group = (z, at, wide) => Math.exp(-(((z - at) / wide) ** 2));
  for (const [from, deep, low, high] of [[14, 30, 9, 11], [54, 26, 14, 26], [92, 30, 22, 40]])
    for (let z = -1390; z < 760;) {
      const l = 16 + rnd() * 30, m = z + l / 2, towers = Math.max(group(m, -560, 130), .7 * group(m, -1010, 110), .55 * group(m, 120, 120));
      const tall = from > 50 && rnd() < towers, h = tall ? 60 + rnd() * 110 * towers : low + rnd() ** 2 * high, side = tall ? Math.min(l, 27) : l;
      const x = FAR - from - rnd() * 7, poly = [[x - deep, z], [x, z], [x, z + side], [x - deep, z + side]];
      const st = tall ? pick(['glass', 'office', 'stone', 'glass']) : pick(['brick', 'brick', 'stone', 'office']);
      town.walls(st, poly, -1, h + 1, st === 'brick' ? pick(BRICK) : '#cfc8bb', rnd(), { foot: 0 });
      // Without a style nothing is put on the roof: nobody could see it from here.
      town.roof(poly, h, '#8f8d88', {});
      if (tall && rnd() < .5)
        block('metalwall', x - deep / 2, h, z + side / 2, 0, .7, 14 + rnd() * 16, .7, '#8b8f92');
      z += l + 2 + rnd() * 7;
    }
  // Cranes of the harbour: a portal on four legs, the boom over the water, some of them raised.
  for (const [z, up, c] of [[-250, 1, '#3d6076'], [-300, .1, '#3d6076'], [-352, .1, '#a34a2c'], [-770, 1, '#a34a2c'], [-822, .1, '#3d6076']]) {
    const x = FAR - 6, bar = (a, y, w, h, d, col = c) => block('iron', a, y, z, 0, w, h, d, col);
    for (const a of [-7, 7])
      for (const b of [-7, 7])
        block('iron', x + a, 0, z + b, 0, 1.3, 34, 1.3, c);
    bar(x, 17, 15, 1.6, 15);
    bar(x, 33, 18, 2.4, 16);
    bar(x - 20, 35, 30, 2, 3);
    bar(x - 8, 35, 9, 5, 6, '#d8d4c8');
    bar(x - 3, 35, 1.6, 20, 1.6);
    bt('iron').add(BOX, M(x + 4 + 19 * Math.cos(up), 36 + 19 * Math.sin(up), z, 0, 38, 1.9, 2.6, 0, up), c);
    bt('iron').add(BOX, M(x + 6, 45, z, 0, 24, .5, .5, 0, (up - 1) * .55), c);
  }
  for (const [z, h] of [[-905, 92], [-925, 78], [330, 70]])
    for (let y = 0; y < h; y += 8)
      bt('plain').add(CYL, M(FAR - 70, y, z, 0, 3.6 - y * .014, 8, 3.6 - y * .014), y > h - 34 && Math.floor((h - y) / 8) % 2 ? '#a8362a' : '#cbc3b4');
}
