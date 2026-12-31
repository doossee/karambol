import * as THREE from 'three';
import { Batch, BOX, CYL, M, canvasTex, seeded } from './kit.js';
import { POSES, COATS, camelShape, camelMaterial } from './camel.js';
import { STYLE } from './city.js';
import { lathe } from './props.js';
import { shell, roofKinds, adsTex, screen, rod, near, boards, boardTex } from './houses.js';
import { streets, smooth, KERB } from './streets.js';

// Dubai: a highway between towers with a railway beside it, a lake with fountains under the tallest tower, a marina,
// a desert camp among the dunes and an old quarter with wind towers.
const QUAY = 487, SEA = .6, LAKE = 1.5;
export const plan = tr => {
  const n = (x, z) => near(tr, x, z);
  const lake = (x, z) => smooth(-175, -140, x) * (1 - smooth(120, 155, x)) * smooth(-95, -80, z) * (1 - smooth(22, 60, z));
  return { towers: [n(-470, -36), n(405, -104)], lake: [n(-140, -120), n(122, -118)], marina: [n(420, -92), n(398, 96)], old: [n(-322, 104), n(-482, 0)], lakeAt: lake,
    level: (x, z, h) => {
      h += (LAKE - h) * lake(x, z);
      const q = smooth(QUAY - 1, QUAY + 2, x) * (1 - smooth(330, 350, Math.abs(z - 10)));
      return h + (-4 - h) * q;
    } };
};

export const build = ctx => {
  const { tr } = ctx, P = plan(tr), palms = [];
  return streets(ctx, {
    seed: 1971, open: ['lake', 'marina', 'dunes'], front: { towers: 34, inner: 15, old: 5.6, lake: 10, marina: 13, dunes: 4 }, setts: ['old'], paint: ['#f1f1ee', '#f1f1ee', '#111214', '#c9ccce', '#d8a21c', '#7a1016', '#123a5c'], cars: ['strizh', 'bars', 'molot', 'strizh', 'bars'],
    kind: E => {
      E.P = P;
      E.palms = palms;
      const { within } = E;
      return (u, s) => within(u, P.old) ? 'old' : s > 0 && within(u, P.lake) ? 'lake' : s < 0 && within(u, P.marina) ? 'marina' : within(u, P.towers) ? s < 0 ? 'towers' : 'inner' : 'dunes';
    },
    gap: k => k === 'old' ? 46 : 120, lane: k => k === 'old' ? 7 : 16,
    empty: () => (x, z) => P.lakeAt(x, z) > .3 || x > 466 && Math.abs(z) < 340, wet: x => x > QUAY - 2,
    run: k => k === 'old' ? { want: 12, deep: 11, cant: 0, terrace: 0, small: 1 } : { want: 44, deep: 32, cant: 0, terrace: 0 },
    strip: k => k === 'old' || k === 'dunes' ? null : k === 'inner' || k === 'marina' ? 'cars' : 'walk', mats, props: P2 => {
      kinds(P2);
      roofKinds(P2);
    }, house, furnish, sights,
    town: { pick: (h, q) => h > 60 ? q < .7 ? 'glass' : 'office' : h > 14 ? 'block' : 'mud', skip: (x, z, h) => x > 440 && Math.abs(z) < 380 || z > -52 && z < 1000 && Math.abs(x) < 900 && !(x < -420 && z < 330 && h < 14) },
  });
};

// Falling water: streaks that thin out towards the top and towards the outline.
const spray = () => {
  const streaks = canvasTex(128, 128, x => {
    x.fillStyle = '#000';
    x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 420; i++) {
      const y = (i * 53) % 128;
      x.fillStyle = `rgba(255,255,255,${.10 + .35 * y / 128})`;
      x.fillRect((i * 37) % 128, y, 1 + i % 2, 10 + (i * 7) % 26);
    }
  });
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#f4fbfd', transparent: true, alphaMap: streaks, roughness: .5, depthWrite: false });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `diffuseColor.a *= pow(abs(dot(normal, normalize(vViewPosition))), 1.5);
#include <opaque_fragment>`);
  };
  return m;
};

const mats = () => {
  const v = { vertexColors: true };
  const std = o => new THREE.MeshStandardMaterial({ ...v, ...o });
  const ads = adsTex();
  const stripe = canvasTex(256, 64, x => {
    x.fillStyle = '#efe6d2';
    x.fillRect(0, 0, 256, 64);
    x.fillStyle = '#8c2a1c';
    x.fillRect(0, 0, 60, 64);
    x.fillStyle = '#1c1a18';
    x.fillRect(66, 0, 10, 64);
    x.fillRect(236, 0, 10, 64);
  });
  return { ads: new THREE.MeshBasicMaterial({ ...v, map: ads }), board: std({ map: boardTex('#0f4c8a', [['MARINA', 'SHORE ROAD', '1'], ['TOWER', 'LAKE EXIT', '2'], ['OLD TOWN', 'WEST LOOP', '3'], ['DUNES', 'EXIT 600 m', '4']]), roughness: .45 }), stripe: std({ map: stripe, roughness: .95, side: 2 }), gold: std({ color: '#c89a4a', metalness: .85, roughness: .32, side: 2 }), white: std({ roughness: .25 }), jet: spray(), camelpaint: camelMaterial() };
};

const box = (b, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) => b.add(BOX, M(x, y, z, ry, w, h, d, rx, rz), c);
const cyl = (b, c, x, y, z, r, h, rx = 0, rz = 0) => b.add(CYL, M(x, y, z, 0, r, h, r, rx, rz), c);
const ball = new THREE.SphereGeometry(1, 16, 12);
function kinds(P) {
  for (const pose of POSES)
    P.ready(pose, 420, [[camelShape(pose), 'camelpaint']]);
  P.def('tent', 460, b => {
    const n = 6;
    for (let k = 0; k < n; k++) {
      const x = -5 + k * 2, g = new THREE.BufferGeometry(), h = y => 3.4 - Math.abs(y) * .52 - (k % 2 ? 0 : 0), p = [], u = [], ix = [];
      for (let i = 0; i <= 8; i++) {
        const z = -4 + i, y = h(z) + Math.cos(z * 1.57) * .06;
        p.push(x, y, z, x + 2, y, z);
        u.push(k * .5, i / 2, k * .5 + .5, i / 2);
        if (i) {
          const a = i * 2;
          ix.push(a - 2, a - 1, a, a - 1, a + 1, a);
        }
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      g.setIndex(ix);
      g.computeVertexNormals();
      b('stripe').add(g.toNonIndexed(), M(), '#fff');
    }
    for (const x of [-5, -1.7, 1.7, 5])
      for (const z of [-4, 0, 4])
        cyl(b('wood'), '#6a4a2c', x, 0, z, .06, z ? 1.35 : 3.4);
    for (const x of [-5, 5])
      box(b('cloth'), '#d9c9a4', x, 0, -2, .04, 2, 4);
    box(b('cloth'), '#d9c9a4', 0, 0, -4, 10, 1.4, .04);
    box(b('cloth'), '#8c2a1c', 0, .04, 0, 9.4, .05, 7);
    for (let k = 0; k < 8; k++)
      box(b('cloth'), k % 2 ? '#c8862a' : '#7a1f1a', -4 + k * 1.15, .08, k % 2 ? -3.2 : -3, 1, .3, .8);
    box(b('wood'), '#7a5636', 0, .08, -1.2, 2.4, .35, 1);
  });
  P.def('fire', 200, b => {
    for (let k = 0; k < 9; k++)
      b('stone').add(ball, M(Math.cos(k * .7) * .7, .08, Math.sin(k * .7) * .7, k, .2, .15, .18), '#8a8378');
    for (let k = 0; k < 5; k++)
      rod(b('wood'), '#3a2a1e', [Math.cos(k * 1.26) * .5, .1, Math.sin(k * 1.26) * .5], [0, .6, 0], .06);
    b('glow').add(new THREE.ConeGeometry(.22, .7, 8).translate(0, .35, 0), M(0, .15, 0), '#ff8a30');
  });
  P.def('yacht', 900, b => {
    const l = 26, H = new THREE.Shape();
    H.moveTo(-l / 2, -3);
    H.lineTo(l * .12, -3.1);
    H.quadraticCurveTo(l * .4, -2.4, l / 2, 0);
    H.quadraticCurveTo(l * .4, 2.4, l * .12, 3.1);
    H.lineTo(-l / 2, 3);
    const g = new THREE.ExtrudeGeometry(H, { depth: 2.4, bevelEnabled: false }).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) < 1) {
        p.setX(i, p.getX(i) * .88 - .6);
        p.setZ(i, p.getZ(i) * .72);
      }
    g.computeVertexNormals();
    const w = b('white'), c = '#f4f4f1', q = b('pane');
    w.add(g, M(0, -.4, 0), c);
    box(b('wood'), '#a87a4c', -l * .36, 2.02, 0, l * .26, .05, 5.4);
    for (const [x, y, L, W2] of [[-1.5, 2, 15, 4.8], [-2.6, 4.2, 11, 4.2], [-4, 6.3, 6, 3.4]]) {
      const s = new THREE.Shape();
      s.moveTo(-L / 2, 0);
      s.lineTo(L / 2, 0);
      s.lineTo(L / 2 - 2.6, 2);
      s.lineTo(-L / 2 + .5, 2);
      w.add(new THREE.ExtrudeGeometry(s, { depth: W2, bevelEnabled: false }), M(x, y, -W2 / 2), c);
      q.add(BOX, M(x - .5, y + .65, 0, 0, L - 4, .8, W2 + .05), '#12181d');
      box(w, c, x - .8, y + 2, 0, L - .6, .14, W2 + .7);
    }
    cyl(w, c, -4, 8.4, 0, .08, 3);
    box(w, c, -4, 9.6, 0, .3, .12, 2.4);
    for (const s of [-1, 1])
      q.add(BOX, M(2, 1.05, s * 2.72, 0, 11, .34, .1), '#12181d');
  });
  P.def('sail', 700, b => {
    const w = b('white');
    w.add(ball, M(0, .3, 0, 0, 5.4, .9, 1.4), '#f4f4f1');
    box(b('wood'), '#a87a4c', -.6, 1, 0, 6, .08, 1.7);
    box(w, '#f4f4f1', .8, 1, 0, 2.6, .5, 1.4);
    cyl(b('metal'), '#cfd3d5', 1, .9, 0, .07, 13);
    rod(b('metal'), '#cfd3d5', [1, 2.2, 0], [-4.4, 2.1, 0], .06);
    b('cloth').add(new THREE.CylinderGeometry(.16, .16, 5, 8), M(-1.7, 2.35, 0, 0, 1, 1, 1, 0, Math.PI / 2), '#1f4a78');
    for (const x of [5.2, -5.2])
      rod(b('iron'), '#999', [x, .8, 0], [1, 13.8, 0], .015);
  });
  P.def('sunshade', 260, b => {
    for (let k = 0; k < 8; k++)
      b('cloth').add(new THREE.ConeGeometry(2.3, .8, 1, 1, true, k * .7854, .7854), M(0, 3, 0), k % 2 ? '#efe6d2' : '#d9b878');
    cyl(b('white'), '#eee', 0, 0, 0, .06, 3.2);
  });
  P.def('windtower', 520, b => {
    const c = '#dcc295', p = b('concrete');
    box(p, c, 0, 0, 0, 3.4, 5, 3.4);
    for (const x of [-1.45, -.5, .5, 1.45])
      for (const z of [-1.6, 1.6]) {
        box(p, c, x, 5, z, .3, 2.8, .2);
        box(p, c, z, 5, x, .2, 2.8, .3);
      }
    box(b('plain'), '#4a3a28', 0, 5, 0, .2, 2.8, 3);
    box(b('plain'), '#4a3a28', 0, 5, 0, 3, 2.8, .2);
    box(p, '#e8d2a8', 0, 7.8, 0, 3.8, .5, 3.8);
    for (const y of [2.2, 4.4])
      for (let k = -1; k < 2; k++) {
        rod(b('wood'), '#5a4028', [k * 1.1, y, -2.1], [k * 1.1, y, 2.1], .06);
        rod(b('wood'), '#5a4028', [-2.1, y + .2, k * 1.1], [2.1, y + .2, k * 1.1], .06);
      }
  });
}

const TINT = ['#9dc0d2', '#c3d3d8', '#7fa3ba', '#c9b995', '#94aeb0', '#b4c4d6', '#8fb8b4'];
const house = E => {
  const { rnd, pick, props, block, town, palms, bt } = E;
  let ad = 0;
  return function (front, back, y, kind, o) {
    if (kind === 'old') {
      const H = shell(E, front, back, y, { st: 'mud', col: pick(['#e6cfa4', '#dcc08e', '#efdcb8']), shop: rnd() < .4 ? 3.6 : 0, floors: 1 + (rnd() < .55 ? 1 : 0), cornice: .2, crown: '#e8d2a8', clutter: 1, things: ['ac', 'vent'], awnings: ['#8c2a1c', '#c8862a', '#efe6d2'], awn: .8, parapet: .9, roofCol: '#d9c49a', base: 4, baseCol: '#c9ac7e' });
      const e = H.edges[0];
      if (rnd() < .6)
        props.put('windtower', H.ctr[0], H.top - 1.4, H.ctr[1], e?.ry || 0, .8 + rnd() * .3);
      if (rnd() < .4)
        palms.push([H.bm[0], y, H.bm[1], .8]);
      return;
    }
    // A tower on a podium with shops.
    const big = !o.side;
    const w = Math.hypot(front[0][0] - front.at(-1)[0], front[0][1] - front.at(-1)[1]);
    const H = shell(E, front, back, y, { st: big ? 'office' : pick(['block', 'office']), col: pick(['#e6ddcb', '#cfd3d4', '#d9c9a8']), shop: 6, shopBay: 6, floors: big ? 2 : 6 + Math.floor(rnd() * 8), cornice: .8, crown: '#e4dccb', clutter: big ? 0 : 3, parapet: 1, base: 5, roofCol: '#a39c8e', balcony: !big && rnd() < .6 ? { kind: 'glass', deep: 1.2 } : null });
    if (!big || w < 24)
      return;
    const e = H.edges[Math.floor(H.edges.length / 2)];
    if (!e)
      return;
    for (let k = 0; k < 4; k++) {
      const [x, , z] = H.at(e, .12 + k * .25, -3, 0);
      palms.push([x, H.top - .1, z, .5]);
    }
    {
      const [x, , z] = H.at(e, .5, 2, 0);
      block('metalwall', x, y + 5.4, z, e.ry, 12, .35, 4.4, '#c9b27a');
    }
    const [cx, cz] = H.ctr;
    const R = Math.min(w * .36, o.D * .4, 15);
    const r = rnd();
    const form = r < .2 ? 'twist' : r < .38 ? 'round' : r < .56 ? 'sail' : r < .72 ? 'step' : r < .88 ? 'wedge' : 'pair';
    const st = form === 'round' && rnd() < .5 ? 'block' : rnd() < .72 ? 'glass' : 'office';
    const S = STYLE[st];
    const col = st === 'glass' ? pick(TINT) : pick(S.tint);
    const seed = Math.floor(rnd() * 997) / 997;
    const floors = 26 + Math.floor(rnd() ** 1.4 * 46);
    const c0 = Math.cos(e.ry);
    const s0 = Math.sin(e.ry);
    const P = l => l.map(([a, b]) => [cx + a * c0 + b * s0, cz - a * s0 + b * c0]);
    const ring = (n, a, b, t = 0, q = 0) => P(Array.from({ length: n }, (_, i) => {
      const A = i / n * 6.2832 + .0001;
      let X = Math.cos(A), Z = Math.sin(A);
      if (q) {
        const m = Math.max(Math.abs(X), Math.abs(Z)) ** q;
        X /= m;
        Z /= m;
      }
      X *= a;
      Z *= b;
      return [X * Math.cos(t) - Z * Math.sin(t), X * Math.sin(t) + Z * Math.cos(t)];
    }).reverse());
    const fix = p => (E.area(p) < 0 ? p.reverse() : p);
    const stack = (n, poly, ledge) => {
      let up = H.top;
      for (let k = 0; k < n; k++) {
        const a = Math.floor(floors * k / n);
        const b = Math.floor(floors * (k + 1) / n);
        const p = fix(poly(k / Math.max(1, n - 1)));
        const h = (b - a) * S.floor;
        if (h <= 0)
          continue;
        town.walls(st, p, up, h, col, seed);
        up += h;
        if (ledge || k === n - 1)
          town.roof(p, up + .02, ledge ? '#d8d6cf' : '#8b8984');
      }
      return up;
    };
    let top;
    if (form === 'twist')
      top = stack(Math.round(floors / 2), t => ring(16, R * .95, R * .8, t * 1.5, .8), 1);
    else if (form === 'round')
      top = stack(6, t => ring(22, R * (1 - .1 * t), R * (1 - .1 * t)), 1);
    else if (form === 'sail')
      top = stack(Math.round(floors / 2), t => {
        const k = Math.cos(t * 1.25) ** .7;
        return P([[-R * 1.15, -R * .55], [-R * 1.15 + 2.3 * R * k, -R * .55], [-R * 1.15 + 2.3 * R * k, R * .55], [-R * 1.15, R * .55]]);
      }, 1);
    else if (form === 'step')
      top = stack(5, t => ring(12, R * (1.05 - .55 * t), R * (.95 - .5 * t), 0, .9), 1);
    else if (form === 'wedge') {
      top = stack(3, t => ring(8, R, R * .72, 0, 1), 0);
      for (let k = 0; k < 5; k++) {
        const p = P([[-R + k * R * .4, -R * .7], [-R + (k + 1) * R * .4, -R * .7], [-R + (k + 1) * R * .4, R * .7], [-R + k * R * .4, R * .7]]);
        town.walls(st, fix(p), top, 3 + k * 3.4, col, seed);
        town.roof(p, top + 3 + k * 3.4, '#8b8984');
      }
    }
    else {
      for (const q of [-1, 1]) {
        const p = fix(P([[q * R * .75 - R * .42, -R * .6], [q * R * .75 + R * .42, -R * .6], [q * R * .75 + R * .42, R * .6], [q * R * .75 - R * .42, R * .6]]));
        const h = floors * S.floor * (q > 0 ? 1 : .86);
        town.walls(st, p, H.top, h, col, seed);
        town.roof(p, H.top + h, '#8b8984');
      }
      top = H.top + floors * S.floor;
      for (const q of [.4, .62])
        block('metalwall', cx, H.top + floors * S.floor * q, cz, e.ry, R * 1.1, 4, R * .8, '#aeb6ba');
    }
    if (form === 'round' || form === 'step') {
      bt('metalwall').add(lathe([[1, 0], [.9, 2], [.5, 7], [.12, 12], [.05, 26], [0, 27]], 16), M(cx, top, cz, 0, R * .22, 1, R * .22), '#c4c9cb');
      bt('beacon').add(ball, M(cx, top + 27, cz, 0, .4), '#ff3a22');
    }
    else if (form === 'twist')
      for (let k = 0; k < 8; k++) {
        const a = k * .785 + 1.5;
        rod(bt('metalwall'), '#c4c9cb', [cx + Math.cos(a) * R * .7, top, cz + Math.sin(a) * R * .7], [cx + Math.cos(a + .5) * R * .4, top + 9, cz + Math.sin(a + .5) * R * .4], .22);
      }
    if (rnd() < .4) {
      const [x, , z] = H.at(e, .5, .5, 0);
      // Neighbours never show the same advertisement.
      ad = (ad + 1 + Math.floor(rnd() * 3)) % 8;
      screen(E, 'ads', x, y + 6.8, z, e.ry, Math.min(16, e.l * .5), 6, ad);
    }
  };
};

const furnish = (E, { u, n, s, k, F, P1, near, sharp }) => {
  const { props, facing, rnd, parked, person, standing, walking, movers, pick, W, palms } = E, y0 = p => p.y + KERB;
  if (near)
    return;
  const p = P1(1.6), a = facing(p, s), q = P1(4.2), f = facing(q, s);
  if (k === 'dunes') {
    if (n % 26 === 4 && rnd() < .8) {
      const e = P1(6 + rnd() * 9);
      palms.push([e.x, E.height(e.x, e.z) - .2, e.z, .8 + rnd() * .5]);
    }
    return;
  }
  if (k === 'old') {
    if (n % 12 === 4) {
      const e = P1(1.2);
      palms.push([e.x, e.y, e.z, .6]);
    }
    if (n % 14 === 9)
      props.put('lamp', q.x, y0(q), q.z, f, .9);
    if (rnd() < .22) {
      const e = P1(1 + rnd() * 3.4);
      rnd() < .5 ? movers.push({ n: pick(walking), u, d: s * (W + 3), v: 1 }) : person(standing, e.x, y0(e), e.z, rnd() * 6);
    }
    return;
  }
  if (n % 9 === 0)
    palms.push([p.x, p.y, p.z, .85 + rnd() * .2]);
  if (n % 18 === 5)
    props.put('mast', q.x, y0(q), q.z, f, 1.1);
  if (n % 9 === 5)
    props.put('hedge', p.x, y0(p), p.z, a);
  if (k === 'towers') {
    if (n % 9 === 3) {
      const e = P1(26);
      palms.push([e.x, e.y, e.z, 1]);
    }
    if (n % 3 === 0 && rnd() < .7) {
      const e = P1(12);
      parked(e.x, y0(e), e.z, facing(e, s) + (rnd() < .5 ? 0 : Math.PI));
    }
    if (n % 9 === 6) {
      const e = P1(29);
      props.put('planter', e.x, y0(e), e.z, f, 1.4);
    }
  }
  else if (n % 5 === 2 && !sharp && rnd() < .5 && (k === 'inner' || k === 'marina'))
    parked(p.x, p.y + .05, p.z, p.a + (s < 0 ? Math.PI : 0));
  if (n % 9 === 7 && k !== 'towers')
    props.put('bench', q.x, y0(q), q.z, f + Math.PI);
  if (rnd() < (k === 'marina' || k === 'lake' ? .55 : .2)) {
    const e = P1(4.6 + rnd() * (Math.min(F, 14) - 5));
    if (rnd() < .4)
      movers.push({ n: pick(walking), u, d: s * (W + 4 + rnd() * 4), v: 1.1 });
    else
      person(standing, e.x, y0(e), e.z, rnd() * 6.3);
  }
};

// The tallest tower: three wings round a core. Block after block one of them steps back, so that the terraces wind up to the spire.
function tallest({ town, bt, block, area }, x, y, z) {
  const TIER = 11.7, TIERS = 27, glass = '#86aabf', seed = .377, turned = p => (area(p) < 0 ? p.reverse() : p);
  const disc = (r, n) => turned(Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.2832) * r, z + Math.sin(i / n * 6.2832) * r]));
  const part = (poly, from, h, tint = glass) => {
    town.walls('glass', poly, y + from, h, tint, seed);
    town.roof(poly, y + from + h + .02, '#d3d6d4', {});
    const band = new THREE.Shape(poly.map(([a, b]) => new THREE.Vector2(x + (a - x) * 1.012, z + (b - z) * 1.012)));
    bt('metalwall').add(new THREE.ExtrudeGeometry(band, { depth: 1.5, bevelEnabled: false }).rotateX(Math.PI / 2), M(0, y + from + h + .5, 0), '#e4e7e6');
  };
  for (let k = 0; k < 3; k++) {
    const c = Math.cos(.5 + k * 2.0944), s = Math.sin(.5 + k * 2.0944), at = (l, w) => [x + c * l - s * w, z + s * l + c * w];
    for (let m = 0, from = 0; m < 9; m++) {
      const to = m * 3 + k + 1, l = 33 - m * 3, w = 7.4 - m * .32;
      const nose = Array.from({ length: 7 }, (_, i) => at(l - w + Math.sin(i / 6 * Math.PI) * w, -Math.cos(i / 6 * Math.PI) * w));
      part(turned([at(0, -w), ...nose, at(0, w)]), from * TIER, (to - from) * TIER);
      for (const [a, b, r] of [[l + .2, 0, .42], [l * .8, w, .3], [l * .8, -w, .3], [l * .52, w, .3], [l * .52, -w, .3]]) {
        const [nx, nz] = at(a, b);
        rod(bt('metalwall'), '#e4e7e6', [nx, y + from * TIER, nz], [nx, y + to * TIER + 2.4, nz], r);
      }
      from = to;
    }
  }
  part(disc(10.5, 12), 0, TIERS * TIER + 12);
  part(disc(7.4, 12), TIERS * TIER + 12, 16);
  part(disc(4.6, 12), TIERS * TIER + 28, 14);
  bt('metalwall').add(lathe([[4.6, 0], [2.6, 5], [2.1, 16], [1.2, 17], [1, 38], [.45, 39], [.3, 66], [0, 67]], 14), M(x, y + TIERS * TIER + 42, z), '#dfe3e3');
  bt('beacon').add(ball, M(x, y + TIERS * TIER + 109, z, 0, .7), '#ff3a22');
  // The hall between the wings and the steps to the lake.
  town.walls('glass', disc(23, 24), y + .8, 9, '#b9d0d6', .61);
  bt('metalwall').add(CYL, M(x, y + 9.8, z, 0, 26, .55, 26), '#d9c79c');
  for (const a of [0, Math.PI / 4]) {
    block('blocks', x, y - 1.4, z, a, 64, 1.8, 64, '#ddd0b6', 3);
    block('blocks', x, y - 1, z, a + .39, 54, 1.8, 54, '#e6dac2', 3);
  }
}

// A big wheel on a pier at the end of the marina.
function wheel({ scene, M2, bt, block }, x, z, turn) {
  const R = 50, hub = R + 8, n = 32, steel = '#eceeed', frame = new Batch();
  for (const o of [-1.7, 1.7])
    frame.add(new THREE.TorusGeometry(R, .46, 6, 80), M(0, 0, o), steel);
  frame.add(new THREE.TorusGeometry(R - 3.6, .3, 6, 80), M(), steel);
  frame.add(CYL, M(0, 0, -5, 0, 2.4, 10, 2.4, Math.PI / 2), '#c3c9cb');
  for (let k = 0; k < n; k++) {
    const c = Math.cos(k / n * 6.2832), s = Math.sin(k / n * 6.2832), at = (r, o) => [c * r, s * r, o];
    rod(frame, steel, at(R, -1.7), at(R, 1.7), .2);
    for (const o of [-1.7, 1.7])
      rod(frame, steel, at(R, o), at(R - 3.6, 0), .16);
    rod(frame, '#b9c1c4', at(R - 3.6, 0), [0, 0, k % 2 ? 4 : -4], .1);
    frame.add(ball, M(...at(R + 2.7, 0), 0, 1.8, 1.8, 2.7), '#2a4654');
    frame.add(ball, M(...at(R + 2.7, 0), 0, 1.86, .5, 2.6), k % 4 ? steel : '#c8862a');
  }
  const G = frame.mesh(M2.white);
  G.position.set(x, SEA + hub, z);
  scene.add(G);
  const c = Math.cos(turn), s = Math.sin(turn), at = (X, Y, Z) => [x + X * c + Z * s, SEA + Y, z - X * s + Z * c];
  for (const o of [-1, 1])
    for (const a of [-1, 1])
      rod(bt('metalwall'), '#dfe3e3', at(a * 24, 0, o * 11), at(0, hub, o * 4.6), 1.05);
  block('blocks', x, SEA - 5, z, turn, 76, 6.6, 44, '#d8c8a4', 4);
  block('concrete', x, SEA + 1.6, z, turn, 34, 4.4, 15, '#efe6d2', 4);
  block('metalwall', x, SEA + 6, z, turn, 38, .4, 19, '#c9b27a');
  return t => G.rotation.set(0, turn, t * .035);
}

// A power line across the dunes: masts [x, z] and the wires between them.
function powerLine({ bt, height, props }, masts) {
  const steel = '#8b9296', LEVELS = [0, 7, 13, 18, 22, 25.5, 29, 32.5, 36, 39.5, 43], half = h => (h < 25.5 ? 3.7 - h * .105 : 1.02 - (h - 25.5) * .05);
  let last = null;
  masts.forEach(([x, z], k) => {
    const [a, b] = [masts[Math.max(0, k - 1)], masts[Math.min(masts.length - 1, k + 1)]], along = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const c = Math.cos(along), s = Math.sin(along), y = height(x, z) - .6, at = (X, Y, Z) => [x + X * c + Z * s, y + Y, z - X * s + Z * c];
    const bar = (p, q, r) => rod(bt('metalwall'), steel, at(...p), at(...q), r);
    for (let i = 1; i < LEVELS.length; i++) {
      const [l, h] = [LEVELS[i - 1], LEVELS[i]], [r, q] = [half(l), half(h)];
      for (const [X, Z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        bar([X * r, l, Z * r], [X * q, h, Z * q], .14);
        bar([X * r, l, Z * r], [-Z * q, h, X * q], .07);
      }
    }
    const tips = [];
    for (const [h, l] of [[25.5, 6.6], [32.5, 8.2], [39.5, 5.8]])
      for (const o of [-1, 1]) {
        for (const w of [-.8, .8])
          bar([o * half(h), h, w * half(h)], [o * l, h + .4, 0], .09);
        bar([o * half(h + 3), h + 2.6, 0], [o * l, h + .4, 0], .07);
        bar([o * l, h - 1.7, 0], [o * l, h + .4, 0], .11);
        tips.push(at(o * l, h - 1.7, 0));
      }
    tips.push(at(0, 43, 0));
    if (last)
      tips.forEach((t, i) => props.life.wires.add(last[i], t, { sag: i < 6 ? 5.5 : 3.5, r: .028, n: 12, col: '#2c2f31' }));
    last = tips;
  });
}

// A hot-air balloon with its basket at 0. r: radius of the envelope; dyes: colours of its gores.
function balloon(r, dyes) {
  const all = new Batch();
  const line = [[.2, 3], [.42, 3 + r * .28], [.70, 3 + r * .66], [.90, 3 + r * 1.02], [1, 3 + r * 1.42], [.96, 3 + r * 1.8], [.78, 3 + r * 2.12], [.45, 3 + r * 2.33], [0, 3 + r * 2.4]];
  const gore = new THREE.LatheGeometry(line.map(([a, h]) => new THREE.Vector2(a * r, h)), 2, 0, Math.PI / 8);
  for (let k = 0; k < 16; k++)
    all.add(gore, M(0, 0, 0, k * Math.PI / 8), dyes[k % dyes.length]);
  all.add(BOX, M(0, 0, 0, .4, 1.6, 1.15, 1.6), '#8a5f38');
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]])
    rod(all, '#2a2a2a', [a * .7, 1.1, b * .7], [a * r * .13, 3.1, b * r * .13], .03);
  return all;
}

// Radius of the crown of a palm of size 1, m. A flag needs 2.4 m more, the length of its cloth.
const PALM = 3.4;
// People who drove across the sand to watch: off-road cars behind them, carpets, shades and long flags at u on side s.
function outing({ pos, facing, height, W, props, person, standing, sitting, block, palms }, u, s) {
  const { traffic, stock, crowd, room, rnd } = props.life;
  const at = (a, d) => {
    const p = pos(u + a, s * (W + d));
    return { x: p.x, y: height(p.x, p.z), z: p.z, f: facing(p, s) };
  };
  for (let k = 0; k < 4; k++) {
    const p = at(-12 + k * 6.4 + rnd() * 1.4, 15.5 + rnd() * 1.6), q = { x: p.x + Math.sin(p.f) * 2, z: p.z + Math.cos(p.f) * 2 };
    const back = height(p.x * 2 - q.x, p.z * 2 - q.z), ry = p.f + (rnd() - .5) * .5, name = k === 1 ? 'pickup' : 'suv';
    if (!room.open(p.x, p.z, ry, 2.6, 5.4))
      continue;
    traffic.park(p.x, p.y + .03, p.z, ry, { name, grade: (height(q.x, q.z) - back) / 4, a: ['#e8e6df', '#d9d2c0', '#1b1d20', '#b98a3a', '#7a1f1a', '#e8e6df'][Math.floor(rnd() * 6)] });
    if (name === 'pickup')
      for (const o of [-.4, .5])
        person(standing, p.x - Math.sin(ry) * 1.5 + Math.cos(ry) * o, p.y + .98, p.z - Math.cos(ry) * 1.5 - Math.sin(ry) * o, p.f);
  }
  for (const a of [-7 + rnd() * 2, 5 + rnd() * 2]) {
    const p = at(a, 10);
    if (!room.free(p.x, p.z, 1.6))
      continue;
    props.put('sunshade', p.x, p.y - .1, p.z, rnd() * 6, 1.1);
    block('cloth', p.x, p.y + .03, p.z, p.f, 4.4, .04, 3, rnd() < .5 ? '#8c2a1c' : '#2f5a6a');
    for (let k = 0; k < 4; k++) {
      const q = at(a - 1.6 + k * 1.05, 9.4 + rnd() * 1.2);
      person(sitting, q.x, q.y - .02, q.z, q.f + (rnd() - .5));
    }
  }
  for (let a = -13; a < 14; a += .9) {
    const q = at(a + rnd() * .5, 1 + rnd() ** 1.6 * 6.5);
    if (rnd() < .66 && room.free(q.x, q.z, .3))
      crowd.put(rnd, q.x, q.y, q.z, q.f + (rnd() - .5) * .6, ['cheer', 'wave', 'film', 'clap', 'over', 'point', 'idle', 'fist'][Math.floor(rnd() * 8)], { accent: ['#c8862a', '#1f5a6a', '#8c2a1c', '#e8e6df'][Math.floor(rnd() * 4)] });
  }
  for (const a of [-14.5, -4.8, 4.8, 14.5]) {
    const airy = p => room.free(p.x, p.z, .5) && palms.every(([x, , z, size]) => Math.hypot(x - p.x, z - p.z) > PALM * size + 2.4);
    const p = [0, 2.5, -2.5, 5].map(b => at(a + b, 8.2)).find(airy);
    if (p)
      stock.put(Math.abs(a) > 10 ? 'flagpole' : 'feather', p.x, p.y - .05, p.z, p.f + Math.PI / 2 * s, {});
  }
}

function sights(E) {
  const { scene, height, dist, rnd, pick, W, L, pos, props, bt, block, slab, person, standing, sitting, inside, mats, wrap, P, M2, palms, scatter, taken, low } = E;
  const moving = [];
  const jets = [];
  boards(E, [70, 250, 430, 700, 860, L * .52, L * .8]);
  // The lake under the tower: quay, water, dancing fountains, a footbridge and palms.
  {
    const y = LAKE + .28, [cx, cz] = [-8, -22];
    tallest(E, cx, y, cz);
    const ok = (x, z) => P.lakeAt(x, z) > .55 && dist(x, z)[0] > W + 9;
    slab(mats.mPave, -180, -100, 160, 60, ok, 2.6, 4, .12);
    const wet = (x, z) => ok(x, z) && P.lakeAt(x, z) > .97 && dist(x, z)[0] > W + 15 && Math.hypot(x - cx, z - cz) > 33 && z < 4;
    const step = 2.5;
    for (let x = -160; x < 150; x += step)
      for (let z = -100; z < 40; z += step) {
        if (!wet(x, z))
          continue;
        bt('lake').add(new THREE.PlaneGeometry(step, step).rotateX(-Math.PI / 2), M(x, y, z), '#8fdfe6');
        for (const [a, b] of [[step, 0], [-step, 0], [0, step], [0, -step]])
          if (!wet(x + a, z + b))
            block('blocks', x + a / 2, y - .5, z + b / 2, 0, a ? .6 : step + .6, .95, b ? .6 : step + .6, '#e2d3b4', 3);
      }
    for (let k = 0; k < 64; k++) {
      const a = Math.PI + .15 + k / 63 * (Math.PI - .3), x = cx + Math.cos(a) * 49, z = cz + Math.sin(a) * 41;
      if (wet(x, z))
        jets.push([x, y, z, 11, .42, k * .32]);
    }
    for (let q = 0; q < 2; q++)
      for (let k = 0; k < 18; k++) {
        const a = k * .349, x = cx + (q ? 88 : -96) + Math.cos(a) * 9, z = -48 + Math.sin(a) * 9;
        if (wet(x, z))
          jets.push([x, y, z, 6, .3, k * .7]);
        if (k === 0 && wet(cx + (q ? 88 : -96), -48))
          jets.push([cx + (q ? 88 : -96), y, -48, 24, .8, 0]);
      }
    for (let x = -150; x < 140; x += 13)
      for (const z of [-79, 14]) {
        if (ok(x, z) && !wet(x, z) && Math.hypot(x - cx, z - cz) > 34)
          palms.push([x, y - .3, z, .9 + rnd() * .3]);
      }
    for (let k = 0; k < 70; k++) {
      const x = -150 + rnd() * 290, z = -84 + rnd() * 100;
      if (ok(x, z) && !wet(x, z) && Math.hypot(x - cx, z - cz) > 46)
        person(standing, x, y - .1, z, rnd() * 6);
    }
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * 6.2832;
      props.put('bollard', cx + Math.cos(a) * 25.4, y + .8, cz + Math.sin(a) * 25.4);
    }
  }
  // The railway on single columns beside the highway, with two golden stations.
  {
    const a0 = P.towers[0] + 30;
    const len = wrap(P.towers[1] - P.towers[0]) - 60;
    const d = -(W + 19.5);
    const H = 9.5;
    const at = u => {
      const p = pos(a0 + u, d);
      return p;
    };
    for (let u = 0; u < len; u += 4) {
      const p = at(u + 2), a = p.a;
      block('concrete', p.x, p.y + H - 1.5, p.z, a, 8.4, 1.5, 4.15, '#d8d3c6');
      for (const s of [-1, 1])
        block('concrete', p.x + Math.cos(a) * s * 4.1, p.y + H, p.z - Math.sin(a) * s * 4.1, a, .25, .9, 4.15, '#e2ddd0');
      for (const s of [-2.6, -1.2, 1.2, 2.6])
        block('metalwall', p.x + Math.cos(a) * s, p.y + H, p.z - Math.sin(a) * s, a, .1, .14, 4.1, '#8a8580');
      if (u % 28 === 0) {
        const g = lathe([[1.1, 0], [1.1, 5.2], [1.5, 6.4], [3.6, 8]], 18);
        bt('concrete').add(g, M(p.x, p.y, p.z, a), '#cfcabd');
      }
    }
    for (const t of [.2, .74]) {
      const u0 = len * t;
      const p = at(u0);
      const m = (X, Y, Z, r = 0, ...q) => {
        const c = Math.cos(p.a), s = Math.sin(p.a);
        return M(p.x + X * c + Z * s, p.y + Y, p.z - X * s + Z * c, p.a + r, ...q);
      };
      for (let k = 0; k < 9; k++) {
        const z = -26 + k * 6.5;
        const r = 8.6 * (1 - .32 * ((k - 4) / 4.4) ** 2);
        const g = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, 1.25);
        bt('gold').add(g, m(0, H - 1, z, 0, r, r * 1.02, 4.4), k % 2 ? '#fff' : '#e8d8b8');
      }
      bt('glass').add(BOX, m(0, H, 0, 0, 14, 4.2, 50), '#a8c4c8');
      block('concrete', p.x, p.y + H - 2, p.z, p.a, 15, 2, 54, '#d8d3c6');
      for (const s of [-1, 1])
        bt('concrete').add(BOX, m(s * 5.4, 0, 18, 0, 3.4, H - 1, 7), '#cfcabd');
      bt('gold').add(BOX, m(7.4, 5, 0, 0, .2, 1.6, 12), '#fff');
    }
    // The line ends in a hall on both sides, so that neither the bridge nor a train stops in the air. way: where the gate looks along the road.
    for (const [u, way] of [[-7, 1], [len + 7, -1]]) {
      const p = at(u);
      const c = Math.cos(p.a);
      const s = Math.sin(p.a);
      const put = (k, y, j, w, h, l, col) => block(k, p.x + j * s, p.y + y, p.z + j * c, p.a, w, h, l, col);
      for (const j of [way * -5.5, way * 1.5])
        bt('concrete').add(lathe([[1.1, 0], [1.1, 5.2], [1.5, 6.4], [3.6, H - 2]], 18), M(p.x + j * s, p.y, p.z + j * c, p.a), '#cfcabd');
      put('concrete', H - 2, 0, 11, 2, 18, '#d8d3c6');
      put('pane', H, 0, 10, 4.2, 17.4, '#26333a');
      put('plain', H, way * 8.7, 7.4, 3.8, .2, '#0c0e10');
      for (const j of [-5.8, 0, 5.8])
        bt('gold').add(new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, 1.25), M(p.x + j * s, p.y + H - 1, p.z + j * c, p.a, 7.4, 7.5, 4.2), j ? '#fff' : '#e8d8b8');
    }
    const coach = new Batch(), panes = new Batch();
    coach.add(BOX, M(0, .4, 0, 0, 2.6, 2.7, 15.4), '#eceff0');
    panes.add(BOX, M(0, 1.4, 0, 0, 2.64, 1.1, 14.6), '#151b20');
    coach.add(BOX, M(0, .75, 0, 0, 2.65, .3, 15.4), '#2a7ab0');
    coach.add(BOX, M(0, 3.05, 0, 0, 2.2, .3, 14.6), '#cfd3d5');
    panes.add(BOX, M(0, 1.1, 7.7, 0, 2.2, 1.5, .1), '#151b20');
    const train = [[coach, M2.white], [panes, M2.pane]].map(([b, m]) => {
      const o = new THREE.InstancedMesh(b.mesh(m).geometry, m, 10);
      o.receiveShadow = true;
      o.frustumCulled = false;
      scene.add(o);
      return o;
    });
    moving.push(t => {
      for (let k = 0; k < 10; k++) {
        const two = k > 4, q = ((t * 22 + (two ? 500 : 0)) % (len + 160)) - (k % 5) * 16 - 8, u = two ? len - q : q;
        const p = pos(a0 + u, d + (two ? 1.9 : -1.9)), at = M(p.x, p.y + H + .1, p.z, p.a + (two ? Math.PI : 0), u > -8 && u < len + 8 ? 1 : 0);
        for (const o of train)
          o.setMatrixAt(k, at);
      }
      for (const o of train)
        o.instanceMatrix.needsUpdate = true;
    });
  }
  // Marina: quay, jetties, yachts, parasols, a far row of towers across the water.
  {
    // Beyond this z a dune climbs from the road to the water: no paving, railing or benches up there.
    const end = 60;
    slab(mats.mPave, 440, -170, QUAY + .5, end, (x, z) => dist(x, z)[0] > W + 12 && !inside(x, z), 2.6, 3, .13);
    block('blocks', QUAY + .4, SEA - 5, 10, 0, 1.2, 7.2, 660, '#d8c8a4', 4);
    for (let z = -150; z < end; z += 2.4)
      props.put('guard', QUAY - .2, height(QUAY - 2, z) + .1, z, Math.PI / 2);
    for (const z0 of [-118, -52, 14, 80, 140]) {
      block('wood', QUAY + 46, SEA + .5, z0, 0, 92, .35, 3.4, '#a87f58', 3);
      for (let k = 0; k < 11; k++) {
        const x = QUAY + 10 + k * 8;
        for (const s of [-1, 1]) {
          if (rnd() < .12)
            continue;
          const big = k > 6;
          props.put(rnd() < .35 ? 'sail' : 'yacht', x, SEA - .1, z0 + s * (big ? 15 : 10), s * Math.PI / 2, big ? .85 + rnd() * .2 : .42 + rnd() * .14);
        }
        bt('wood').add(CYL, M(x + 4, SEA - 3, z0 + 1.6, 0, .16, 4.6, .16), '#6a4a30');
      }
      for (let k = 0; k < 3; k++)
        person(standing, QUAY + 5 + rnd() * 40, SEA + .85, z0 + rnd() - .5, rnd() * 6);
    }
    for (let z = -120; z < end; z += 9) {
      const x = 480;
      if (dist(x, z)[0] > W + 12) {
        props.put(z % 2 ? 'sunshade' : 'bench', x, height(x, z) + .12, z, Math.PI / 2);
        if (z % 27 < 9)
          palms.push([x + 4, height(x + 3, z), z + 4, .9]);
      }
    }
    for (let k = 0; k < 13; k++) {
      const x = 1090 + (k % 3) * 55;
      const z = -330 + k * 56;
      const w = 24 + rnd() * 14;
      const h = 90 + rnd() * 190;
      const st = rnd() < .7 ? 'glass' : 'block';
      const p = [[x - w / 2, z - w / 2], [x - w / 2, z + w / 2], [x + w / 2, z + w / 2], [x + w / 2, z - w / 2]];
      if (E.area(p) < 0)
        p.reverse();
      E.town.walls(st, p, 0, h, pick(TINT), rnd());
      E.town.roof(p, h, '#8b8984');
    }
    moving.push(wheel(E, 552, 232, -.75));
    const G = new THREE.Group(), B = {}, b = q => B[q] ||= new Batch();
    b('white').add(ball, M(0, .3, 0, 0, 3.4, .8, 1.1), '#f4f4f1');
    b('pane').add(BOX, M(.4, .9, 0, 0, 1.4, .6, 1.3), '#12181d');
    b('jet').add(new THREE.PlaneGeometry(26, 5).rotateX(-Math.PI / 2), M(-15, .12, 0), '#fff');
    for (const [q, o] of Object.entries(B))
      G.add(o.mesh(M2[q]));
    scene.add(G);
    moving.push(t => {
      const a = t * .09;
      G.position.set(760 + Math.cos(a) * 130, SEA, 10 + Math.sin(a) * 190);
      G.rotation.y = -Math.atan2(Math.cos(a) * 190, -Math.sin(a) * 130);
    });
  }
  // Camps between the dunes, camel caravans and cars on the sand.
  {
    const spot = (x, z, r) => dist(x, z)[0] > W + r && !(x > 455) && !taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + r) && P.lakeAt(x, z) < .05;
    for (const [x0, z0, R] of [[320, 40, 24], [-110, 80, 22], [170, 160, 22], [-250, 210, 22]]) {
      if (!spot(x0, z0, 14))
        continue;
      for (let k = 0; k < 7; k++) {
        const a = k / 7 * 5.4 + .5, x = x0 + Math.cos(a) * R, z = z0 + Math.sin(a) * R;
        if (spot(x, z, 8))
          props.put('tent', x, height(x, z) + .1, z, -a - Math.PI / 2);
      }
      props.put('fire', x0, height(x0, z0), z0, 0, 1.6);
      for (let k = 0; k < 12; k++) {
        const a = rnd() * 6.28, r = 4 + rnd() * 9, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
        person(rnd() < .4 ? sitting : standing, x, height(x, z), z, -a - Math.PI / 2);
      }
      for (let k = 0; k < 9; k++) {
        const a = rnd() * 6.28, r = R + 7 + rnd() * 8, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
        if (spot(x, z, 4))
          palms.push([x, height(x, z) - .2, z, .8 + rnd() * .5]);
      }
      for (let k = 0; k < 4; k++) {
        const x = x0 + R * .4 + k * 3.4, z = z0 - R * .3;
        props.put('car-bars', x, height(x, z) + .1, z, .3, 1, pick(['#f1f1ee', '#c9a24a', '#23262a']));
      }
    }
    const dice = seeded(88);
    // lying, grazing: shares of the animals of a group. The lower end of a slope tells the height, so that no foot hangs in the air.
    const camel = (x, z, turn, lying, grazing) => {
      const q = dice(), size = .88 + dice() * .3, a = Math.sin(turn) * .7 * size, b = Math.cos(turn) * .7 * size, coat = COATS[Math.floor(dice() * COATS.length)];
      if (!spot(x, z, 3) || !props.life.room.free(x, z, 1.5))
        return false;
      props.put(POSES[q < lying ? 2 : q < lying + grazing ? 1 : 0], x, Math.min(height(x + a, z + b), height(x - a, z - b)), z, turn, size, coat);
      return true;
    };
    // Stands beside the shoulder of the animal.
    const keeper = (x, z, turn) => {
      const X = x + Math.cos(turn) * 1.7 + Math.sin(turn) * .8, Z = z - Math.sin(turn) * 1.7 + Math.cos(turn) * .8;
      person(standing, X, height(X, Z), Z, turn + .4);
    };
    for (const [x0, z0, dx, dz, n] of [[372, 40, -4.2, 1.2, 9], [105, 92, 4, 2.2, 8], [-60, 208, -4.4, .8, 9], [-330, 60, 4, -1.4, 7], [235, 25, 4, .6, 6]])
      for (let k = 0; k < n; k++) {
        const x = x0 + dx * k + (dice() - .5) * 5, z = z0 + dz * k + (dice() - .5) * 11;
        const turn = Math.atan2(dx, dz) + (dice() - .5) * 3;
        if (camel(x, z, turn, .3, .45) && k % 3 === 0)
          keeper(x, z, turn);
      }
    powerLine(E, Array.from({ length: 9 }, (_, k) => [432 - k * 106, 196 + k * 7.5]));
    for (const [x, y, z, r, dyes] of [
      [-196, 74, 322, 9.5, ['#b3321f', '#e9dfc8', '#e0962a', '#e9dfc8']], [-20, 92, 380, 10, ['#1f5f78', '#e9dfc8', '#1f5f78', '#d9a63a']],
      [-372, 58, 250, 9, ['#e0962a', '#7a1f3a', '#e9dfc8']], [236, 66, 330, 9.5, ['#e9dfc8', '#2f7a5a', '#e9dfc8', '#b3321f']],
      [60, 44, 268, 8.5, ['#7a1f3a', '#e9dfc8', '#c85a2a']],
    ]) {
      const g = balloon(r, dyes).mesh(M2.cloth, false), o = x * .013;
      scene.add(g);
      moving.push(t => {
        g.position.set(x + Math.sin(t * .031 + o) * 12, y + Math.sin(t * .067 + o * 2) * 5, z + Math.sin(t * .023 + o * 3) * 9);
        g.rotation.y = t * .02 + o;
      });
    }
    // Outings and caravans take turns along the road through the dunes.
    {
      const list = [];
      for (let u = 0; u < L; u += 5)
        for (const s of [-1, 1])
          if ([0, 30, 60].every(o => E.kindAt(u + o, s) === 'dunes'))
            list.push([u, s]);
      for (let c = 0; c < (low ? 5 : 12); c++)
        outing(E, ...list[Math.floor((c + .2) / (low ? 5 : 12) * list.length)]);
      for (let c = 0; c < 6; c++) {
        const [u0, s] = list[Math.floor((c + .5) / 6 * list.length)];
        // Every other caravan has stopped to rest.
        const rests = c % 2;
        for (let k = 0; k < 7; k++) {
          const p = pos(u0 + k * 6.4 + (dice() - .5) * (rests ? 6 : 2.6), s * (W + (rests ? 9 + dice() * 17 : 15 + Math.sin(k * .7 + c) * 1.8)));
          const turn = rests ? dice() * 6.28 : p.a + (c % 4 ? Math.PI : 0) + (dice() - .5) * .4;
          if (camel(p.x, p.z, turn, rests ? .5 : 0, rests ? .25 : .14) && k % 3 === 1)
            keeper(p.x, p.z, turn);
        }
      }
    }
    // Oases at the foot of the dunes and lone palms.
    for (let k = 0; k < 420; k++) {
      const x = -520 + rnd() * 980, z = -30 + rnd() * 330, g = Math.sin(x * .021 + 1) + Math.sin(z * .034 + x * .01);
      if (g > .9 && spot(x, z, 7) && rnd() < .55) {
        const size = .7 + rnd() * .6;
        if (props.life.room.free(x, z, PALM * size + 2.4))
          palms.push([x, height(x, z) - .25, z, size]);
      }
    }
  }
  scatter('palm', palms);
  {
    const g = new THREE.CylinderGeometry(.22, 1, 1, 8, 1, true).translate(0, .5, 0);
    const m = new THREE.InstancedMesh(g, M2.jet, jets.length);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    m.frustumCulled = false;
    scene.add(m);
    // One set of objects for all jets: this runs in every frame.
    const jet = new THREE.Matrix4(), foot = new THREE.Vector3(), size = new THREE.Vector3(), lean = new THREE.Quaternion(), turn = new THREE.Euler();
    moving.push(t => {
      jets.forEach(([x, y, z, h, r, o], i) => {
        lean.setFromEuler(turn.set(0, o, Math.sin(t * .8 + o) * .16, 'YXZ'));
        size.set(r, h * (.35 + .65 * Math.max(0, .5 + .5 * Math.sin(t * 1.1 + o))), r);
        m.setMatrixAt(i, jet.compose(foot.set(x + Math.sin(t * .9 + o) * h * .05, y, z), lean, size));
      });
      m.instanceMatrix.needsUpdate = true;
    });
  }
  return t => { for (const f of moving)
    f(t); };
}
