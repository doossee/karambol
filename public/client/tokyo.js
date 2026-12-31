import * as THREE from 'three';
import { Batch, BOX, CYL, M, canvasTex, seeded } from './kit.js';
import { lathe } from './props.js';
import { shape } from './herd.js';
import { seenThrough } from './stuff.js';
import { shell, roofKinds, screen, near, boards, boardTex } from './houses.js';
import { HUE, hangers, signMats } from './nightsigns.js';
import { pier, pierMat } from './pier.js';
import { streets, smooth, KERB } from './streets.js';
import { spot } from '../shared/surface.js';

// Tokyo at night: the race runs on a raised expressway, the streets lie below. Slim houses covered with signs, a great crossing,
// a garden with a pagoda under the tower, a canal and a railway above everything.
const CANAL = [-352, -308], RAIL = -95, PARK = [-12, -10, 118, 92], CROSS = [172, 112, 52];
export const plan = tr => {
  const n = (x, z) => near(tr, x, z);
  return { park: [n(140, -120), n(150, -20)], park2: [n(-164, 40), n(-166, -62)], cross: [n(238, 40), n(120, 212)], bright: [n(128, -176), n(150, 222)], alley: [n(20, 146), n(-140, 290)], canal: [n(-262, 252), n(-276, 128)], dip: (x) => 7 * smooth(CANAL[0] - 4, CANAL[0] - 1, x) * (1 - smooth(CANAL[1] + .5, CANAL[1] + 4, x)) };
};

export const build = ctx => {
  const { tr } = ctx, P = plan(tr);
  return streets(ctx, {
    seed: 1964, flat: 1, zebra: 0, smooth: 1, walkers: 60, open: ['park', 'cross', 'canal'], front: { bright: 6.5, office: 6.5, alley: 5, park: 6, cross: 6, canal: 9 }, setts: ['alley'],
    kind: ({ within }) => (u, s) => s > 0 && (within(u, P.park) || within(u, P.park2)) ? 'park' : s > 0 && within(u, P.cross) ? 'cross' : s < 0 && within(u, P.canal) ? 'canal' : within(u, P.alley) ? 'alley' : within(u, P.bright) ? 'bright' : 'office',
    gap: k => k === 'alley' ? 46 : 58, lane: k => k === 'alley' ? 7 : 11,
    extra: (E, add) => {
      E.P = P;
      // The piers of the railway: nobody parks in them.
      for (let z = -640; z < 640; z += 20)
        E.props.life.room.disc(RAIL, z, 1.9);
      for (let i = 0; i < tr.N; i++)
        if ((tr.X[i] - RAIL) * (tr.X[(i + 1) % tr.N] - RAIL) <= 0)
          for (const s of [-1, 1])
            add(i * tr.ds, s, 18);
    },
    empty: () => (x, z) => ((x - PARK[0]) / PARK[2]) ** 2 + ((z - PARK[1]) / PARK[3]) ** 2 < 1 || Math.hypot(x - CROSS[0], z - CROSS[1]) < CROSS[2] || Math.abs(x - RAIL) < 8,
    wet: x => x > CANAL[0] - 12 && x < CANAL[1] + 5,
    run: k => k === 'alley' ? { want: 7.5, deep: 9, cant: 0, terrace: 0, small: 1 } : { want: k === 'bright' ? 11 : 14, deep: 14, cant: 0, terrace: 0 },
    strip: k => k === 'alley' ? null : 'cars', mats, props: P => {
      kinds(P);
      roofKinds(P);
    }, house, furnish, sights,
    town: { pick: (h, q) => h > 90 ? q < .5 ? 'glass' : 'office' : q < .5 ? 'office' : 'block', skip: (x, z) => Math.abs(x - RAIL) < 22 || x > CANAL[0] - 20 && x < CANAL[1] + 14 },
  });
};

const mats = E => {
  const v = { vertexColors: true }, basic = o => new THREE.MeshBasicMaterial({ ...v, ...o });
  const pool = canvasTex(128, 128, x => {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#fff');
    g.addColorStop(.4, '#666');
    g.addColorStop(1, '#000');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  }, false);
  // Clear plastic: dust at the foot, a few slanting streaks of light.
  const pane = canvasTex(128, 128, x => {
    x.fillStyle = '#1c1c1c';
    x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#303030';
    for (const [a, w] of [[-30, 26], [22, 9], [58, 34]]) {
      x.beginPath();
      x.moveTo(a, 128);
      x.lineTo(a + w, 128);
      x.lineTo(a + w + 46, 0);
      x.lineTo(a + 46, 0);
      x.fill();
    }
    const g = x.createLinearGradient(0, 128, 0, 96);
    g.addColorStop(0, 'rgba(150,150,150,.75)');
    g.addColorStop(1, 'rgba(150,150,150,0)');
    x.fillStyle = g;
    x.fillRect(0, 96, 128, 32);
  }, false);
  const board = boardTex('#0b6a43', [['ORBIT', 'SOUTH LOOP', '1'], ['TOWER', 'GARDEN EXIT', '2'], ['HARBOUR', 'CANAL LINE', '3'], ['CROSSING', 'EXIT 400 m', '4']]);
  return { ...signMats(), pier: pierMat(), pool: basic({ map: pool, blending: THREE.AdditiveBlending, transparent: true, opacity: .34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), light: basic({ color: new THREE.Color(2.6, 2.6, 2.6) }), board: basic({ map: board, color: new THREE.Color(.62, .62, .62) }), paperlamp: basic({ color: new THREE.Color(1.5, 1.5, 1.5) }), under: new THREE.MeshStandardMaterial({ ...v, roughness: .5, metalness: .2 }), shield: new THREE.MeshStandardMaterial({ color: '#7fa3a8', alphaMap: pane, transparent: true, roughness: .08, side: 2 }) };
};

const box = (b, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) => b.add(BOX, M(x, y, z, ry, w, h, d, rx, rz), c);
const cyl = (b, c, x, y, z, r, h, rx = 0, rz = 0) => b.add(CYL, M(x, y, z, 0, r, h, r, rx, rz), c);
const ball = new THREE.SphereGeometry(1, 14, 10);
function kinds(P) {
  P.def('vending', 200, b => {
    for (const [i, c] of ['#c9261c', '#e8e8e4', '#1c4f9c'].entries()) {
      const x = (i - 1) * 1.12;
      box(b('plain'), c, x, 0, 0, 1.05, 1.95, .75);
      box(b('light'), '#dff0ff', x, .85, .38, .88, .95, .02);
      for (let k = 0; k < 15; k++)
        box(b('paperlamp'), ['#c83a2a', '#3a9a5a', '#e0b030', '#3a6ac0', '#e8e8e8'][(k * 3 + i) % 5], x - .34 + (k % 5) * .17, .92 + (k / 5 | 0) * .3, .4, .1, .2, .02);
      box(b('plain'), '#17181a', x, .25, .38, .7, .25, .02);
    }
  });
  // On the roofs of small houses: a tank of plastic panels on its frame, and washing between two posts.
  P.def('watertank', 300, b => {
    const p = b('plain'), i = b('iron');
    for (const x of [-.9, .9])
      for (const z of [-.7, .7])
        box(i, '#3c4144', x, 0, z, .1, 1.2, .1);
    box(i, '#3c4144', 0, 1.1, 0, 2.2, .12, 1.8);
    box(p, '#d3cdb6', 0, 1.22, 0, 2, 1.8, 1.6);
    for (const x of [-.5, 0, .5])
      box(p, '#a8a28c', x, 1.22, 0, .04, 1.82, 1.64);
    box(p, '#a8a28c', 0, 2.1, 0, 2.04, .05, 1.64);
    cyl(i, '#7b8184', 1.08, 0, .4, .05, 2.6);
  });
  P.def('washing', 160, b => {
    for (const x of [-1.3, 1.3])
      cyl(b('iron'), '#9aa0a3', x, 0, 0, .035, 1.9);
    b('iron').add(CYL, M(-1.3, 1.85, 0, 0, .02, 2.6, .02, 0, -Math.PI / 2), '#c9cdcf');
    for (const [k, c] of ['#e9e6dc', '#4a6a8c', '#d9d4c6', '#a33a30', '#e2e4e6', '#2f3338'].entries())
      box(b('cloth'), c, -1.05 + k * .42, 1.85 - .55 - k % 3 * .16, .02 * (k % 2), .34, .55 + k % 3 * .16, .02, 0, .06);
  });
  P.def('konbini', 260, b => {
    box(b('light'), '#eaf6ff', 0, 3.0, .12, 7.6, .7, .22);
    box(b('paperlamp'), '#1c8f5a', 0, 3.15, .24, 7.6, .16, .02);
    box(b('paperlamp'), '#e0622a', 0, 3.38, .24, 7.6, .12, .02);
  });
  P.def('lantern', 170, b => {
    b('paperlamp').add(lathe([[.1, 0], [.24, .06], [.3, .3], [.24, .54], [.1, .6]], 14), M(), '#e23a20');
    for (const y of [-.03, .6])
      cyl(b('plain'), '#111', 0, y, 0, .12, .05);
  });
  P.def('stonelamp', 170, b => {
    const c = b('concrete'), k = '#8d8b84';
    c.add(lathe([[.4, 0], [.4, .2], [.16, .3], [.14, 1.1], [.36, 1.25], [.36, 1.32]], 6), M(), k);
    box(b('paperlamp'), '#ffb45e', 0, 1.34, 0, .34, .34, .34);
    c.add(lathe([[.7, 0], [.55, .1], [.14, .36], [.1, .5], [0, .62]], 6), M(0, 1.7, 0), k);
  });
  P.def('torii', 420, b => {
    const p = b('plain'), c = '#b8321c';
    for (const s of [-1, 1]) {
      p.add(new THREE.CylinderGeometry(.34, .42, 7, 16).translate(0, 3.5, 0), M(s * 2.9, 0, 0, 0, 1, 1, 1, 0, s * .03), c);
      cyl(p, '#141414', s * 2.98, 0, 0, .48, .7);
    }
    box(p, c, 0, 5.3, 0, 7.4, .45, .34);
    box(p, c, 0, 6.7, 0, 8.6, .5, .55);
    for (const s of [-1, 1])
      box(p, '#141414', s * 2.5, 7.32, 0, 5.1, .28, .8, 0, 0, s * .05);
    box(p, c, 0, 5.7, 0, .4, 1, .2);
  });
}

const house = E => {
  const { rnd, pick, props, block } = E, hang = E.hang = hangers(E);
  const advert = (x, y, z, ry, w, h) => screen(E, 'ads', x, y, z, ry, w, h, hang.advert(x, z, rnd()));
  return function (front, back, y, kind, o) {
    if (kind === 'alley') {
      // The driver looks at these houses from the height of their upper floors: low ones show him a roof of dark tiles, the others
      // what people keep up there.
      const tile = rnd() < .28, st = tile ? 'block' : pick(['block', 'block', 'office', 'brick']);
      const H = shell(E, front, back, y, { st, shop: 3.6, shopBay: 3.6, floors: tile ? 2 : 3 + Math.floor(rnd() * 4), balcony: st === 'block' && !tile ? { kind: rnd() < .5 ? 'rail' : 'slab', deep: .9 } : null, roof: tile ? 'tile' : 'flat', roofCol: tile ? pick(['#3a434b', '#46505a', '#2f3a44']) : '#6c6c6a', pitch: 2, cornice: 0, crown: '#77736c', clutter: tile ? 0 : 5, things: ['watertank', 'washing', 'vent', 'sat', 'roofunit', 'washing'], ac: .35, awnings: ['#8c1f1a', '#1c3d5c', '#2a2a2c', '#d8a21c'], awn: .8, parapet: .6 });
      H.deep = st === 'block' && !tile ? .9 : 0;
      H.side = o.side;
      for (const e of H.edges) {
        sign(H, e, 2.2, Math.min(H.top - 1, 16), .9);
        if (!tile && e.l > 5 && rnd() < .4) {
          const [x, , z] = H.at(e, .3 + rnd() * .4, -.6, 0);
          advert(x, H.top + 1.5, z, e.ry, 4.4, 2.5);
          for (const q of [-1.8, 1.8])
            block('iron', x + e.tx * q, H.top, z + e.tz * q, e.ry, .12, 1.6, .12, '#26292b');
        }
        const dice = seeded(Math.round(H.seed * 9973) + Math.round(e.l * 7));
        if (e.l > 5 && dice() < .6)
          hang.round(H, e, .2 + dice() * .6, H.y0 + (1 + Math.floor(dice() * 2)) * H.s.floor - .3, dice());
        if (rnd() < .7)
          for (let k = 0; k < 5; k++) {
            const [x, , z] = H.at(e, (k + .7) / 5.4, .9, 0);
            props.put('lantern', x, y + 2.35, z, 0, .8 + rnd() * .3);
          }
      }
      return;
    }
    const hot = kind === 'bright';
    const r = rnd();
    const st = r < .42 ? 'office' : r < .7 ? 'block' : r < .85 ? 'glass' : 'brick';
    const fl = o.side ? 4 + Math.floor(rnd() * 6) : hot ? 7 + Math.floor(rnd() * 9) : 6 + Math.floor(rnd() * 14);
    const H = shell(E, front, back, y, { st, shop: 4.2, floors: fl, crown: pick(['#8a8d92', '#6f7277', '#a5a29b']), cornice: st === 'block' ? 0 : .25, balcony: st === 'block' ? { kind: rnd() < .5 ? 'glass' : 'slab', deep: 1 } : null, clutter: 4, things: ['roofunit', 'roofunit', 'vent', 'stairhead', 'roofunit'], ac: st === 'brick' ? .3 : st === 'office' ? .06 : 0, awnings: ['#8c1f1a', '#1c3d5c', '#2a2a2c'], awn: .35, parapet: 1.1, roofCol: '#6c6c6a' });
    if (fl > 9 && rnd() < .5 || rnd() < .15)
      props.put('antenna', H.ctr[0], H.top, H.ctr[1], 0);
    H.deep = st === 'block' ? 1 : 0;
    H.side = o.side;
    for (const e of H.edges) {
      const face = H.at(e, .5, H.deep + .3, 0), column = [];
      const upright = [sign(H, e, 1.5 + rnd(), Math.min(H.top - 6, 34), hot ? 1 : .75)];
      if (hot && rnd() < .8)
        upright.push(sign(H, e, 1.6, Math.min(H.top - 6, 26), 1, true));
      // A column of shop boards by the staircase, one for each floor, where no upright sign stands in it. Balconies carry them on their parapets.
      if (e.l > 7 && rnd() < (hot ? .8 : .45)) {
        const side = rnd() < .5 ? .18 : .82, w = Math.min(3.6, e.l * .34);
        const t = [side, 1 - side, .5, .33].find(q => !upright.some(v => v && Math.abs(v - q) * e.l < w / 2 + .3)) || side;
        for (let f = 0; f < Math.min(fl, 8); f++)
          column.push([t, f, w, rnd(), rnd()]);
      }
      let low = 1e9, high = 0;
      if (rnd() < .3 && e.l > 8) {
        const [x, , z] = H.at(e, .5, .05, 0);
        props.put('konbini', x, y, z, e.ry);
      }
      if (!o.side && e.l > 9 && H.top > 12 && H.top < 46 && rnd() < (hot ? .7 : .35)) {
        const [x, , z] = H.at(e, .5, -.7, 0);
        advert(x, H.top + 1.4, z, e.ry, e.l * .86, 5 + rnd() * 2);
        for (const q of [.2, .8]) {
          const [a, , b] = H.at(e, q, -.9, 0);
          block('iron', a, H.top, b, e.ry, .2, 2, .2, '#222');
        }
      }
      if (hot && !o.side && e.l > 9 && rnd() < .45) {
        const h = 7 + rnd() * 5;
        if (H.y0 + 6 + h < H.top) {
          low = H.y0 + 5 + rnd() * 2;
          high = low + h;
          advert(face[0], low, face[2], e.ry, e.l * .8, h);
        }
      }
      tenants(H, e, column, y => y < high && y + 2 > low);
    }
  };
  // What the tenants of the upper floors hang out: boxes on the wall, a stack of boards in a frame or a round plate. Some have nothing.
  function tenants(H, e, column, taken) {
    let from = 0;
    if (column.length > 3 && !H.deep && column[0][3] < .55 && !taken(H.y0) && !taken(H.y0 + 6)) {
      const [t, , , luck, more] = column[0];
      from = Math.ceil((hang.stack(H, e, t, H.y0 + .4 + more * 1.5, 3 + Math.floor(more * 5), luck) + 1.6) / H.s.floor);
    }
    for (const [t, f, room, luck, more] of column) {
      const y = H.y0 + f * H.s.floor, flat = !!H.deep && f > 0;
      if (f < from || taken(y) || more < .45)
        continue;
      if (!flat && more > .9)
        hang.round(H, e, t, y + 1.4, luck);
      else
        hang.box(H, e, t, flat ? y : y + .3, room, luck, flat);
    }
  }
  // An upright sign that stands out from the wall or from the balconies, readable from both directions. Returns its place along the wall.
  function sign(H, e, w, top, p, second) {
    if (rnd() > p || e.l < 4)
      return;
    const n = Math.min(12, Math.max(4, (top - 5) * (.45 + rnd() * .4)));
    const t = second ? .94 : rnd() < .5 ? .08 : .5 + rnd() * .3;
    const up = Math.max(4.6, H.y0 + rnd() * Math.max(0, H.top - H.y0 - n - 1));
    if (up + n > H.top + 3)
      return;
    // In front of balconies a sign is smaller, for there it stands nearer to the lamps of the street.
    const luck = rnd(), hue = pick(HUE), l = H.deep ? Math.min(n, 9) : n, W2 = l / 8 * 1.15 + .4;
    const out = H.deep ? H.deep + .1 + W2 / 2 : .5 + W2 / 2 + (w - 1.5) * .3;
    hang.upright(e, H.at(e, t, out, 0), up, l, W2, out, H.top, luck, hue, H.side);
    return t;
  }
};

const furnish = (E, { u, n, s, k, F, P1, near }) => {
  const { props, pos, facing, rnd, parked, person, standing, walking, movers, pick, bt } = E, y0 = p => p.y + KERB, W = E.W;
  if (n % 11 === 0) {
    const p = P1(3.4);
    if (!near)
      props.put('mast', p.x, y0(p), p.z, facing(p, s), .8);
    bt('pool').add(new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2), M(p.x, p.y + .24, p.z), '#ffd3a0');
  }
  if (near)
    return;
  const p = P1(1.6), q = P1(F - 1.2), qa = facing(q, s);
  if (k !== 'alley' && n % 4 === 1 && rnd() < .6)
    parked(p.x, p.y + .05, p.z, p.a + (s < 0 ? Math.PI : 0));
  if (k !== 'park' && k !== 'canal' && rnd() < .07) {
    props.put('vending', q.x, y0(q), q.z, qa);
    bt('pool').add(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), M(p.x, p.y + .25, p.z), '#a8d8ff');
  }
  if (rnd() < .05)
    props.put('bike', q.x, y0(q), q.z, q.a + 1.3, 1, '#333');
  if (n % 34 === 9)
    props.put('cone', p.x, y0(p), p.z, p.a + Math.PI / 2);
  if (n % 14 === 6 && k === 'alley') {
    const e = P1(.8);
    props.put('pole', e.x, y0(e), e.z, e.a);
    E.hang.pole(e.x, y0(e), e.z, e.a, n * .371 % 1);
    const f = pos(u + 28, s * (W + .8));
    for (const [h, x] of [[9.6, -.9], [9.6, .3], [10.5, -.3], [10.5, .9], [8.2, 0], [7.9, .1]]) {
      const c = Math.cos(e.a) * x, q = Math.sin(e.a) * x;
      props.life.wires.add([e.x + c, h, e.z - q], [f.x + c, h, f.z - q], { sag: .7, r: .014 });
    }
  }
  if (rnd() < (k === 'bright' ? .5 : .24)) {
    const d = 1 + rnd() * (F - 1.8), e = pos(u, s * (W + d));
    if (rnd() < .4)
      movers.push({ n: pick(walking), u, d: s * (W + d), v: (rnd() < .5 ? -1 : 1) * 1.2 });
    else
      person(standing, e.x, y0(e), e.z, rnd() * 6.3);
  }
};

function sights(E) {
  const { scene, tr, dist, rnd, pick, W, L, pos, props, bt, block, slab, spots, person, standing, sheet, mats, M2, taken } = E;
  const moving = [];
  // The street under the expressway.
  {
    const g = [];
    for (let i = 0; i <= tr.N; i += 2) {
      const j = i % tr.N;
      g.push([W + .1, -W - .1].map(d => [tr.X[j] - tr.TZ[j] * d, .03, tr.Z[j] + tr.TX[j] * d, d, i * tr.ds]));
    }
    sheet(mats.mAsph, g, 4);
  }
  // Expressway: light lines on both walls, clear screens, green boards over the road. The top of the wall is .86 m above the edge of the deck.
  const onWall = (i, s, d) => ({ ...pos(i * tr.ds, s * (W + d)), y: spot(tr, i, s * tr.wall, true).y });
  for (const s of [-1, 1])
    for (let i = 0; i < tr.N; i++) {
      const p = onWall(i + .5, s, .29), k = tr.K[i] * s;
      if (i % 2 === 0)
        bt('light').add(BOX, M(p.x, p.y + .85, p.z, p.a, .05, .05, .9), i % 8 ? '#ff8a30' : '#e8f4ff');
      // Screens stand beside straights and outside of bends (k > 0), but leave the arrows of a sharp bend and the stands at the start alone.
      const arrows = Array.from({ length: 17 }, (_, a) => tr.K[(i + a - 15 + tr.N) % tr.N] * s).some(v => v > 1 / 70);
      const long = k > -1 / 300 && Math.floor(i / 26) % 4 === (s > 0 ? 1 : 3) && Math.min(i * tr.ds, L - i * tr.ds) > 60;
      if (arrows || !long && k < 1 / 120)
        continue;
      // The upper pane leans over the road.
      const q = onWall(i, s, .29), lean = -.45 * s, l = tr.ds * .97, steel = '#8b959a';
      bt('shield').add(BOX, M(p.x, p.y + .86, p.z, p.a, .03, 1.5, l), '#fff');
      bt('shield').add(BOX, M(p.x, p.y + 2.38, p.z, p.a, .03, .95, l, 0, lean), '#fff');
      bt('metalwall').add(BOX, M(q.x, q.y + .84, q.z, q.a, .09, 1.55, .07), steel);
      bt('metalwall').add(BOX, M(q.x, q.y + 2.36, q.z, q.a, .09, 1.02, .07, 0, lean), steel);
      const top = onWall(i + .5, s, -.14);
      block('metalwall', top.x, top.y + 3.22, top.z, top.a, .07, .07, tr.ds * 1.02, steel);
    }
  // The fifth one keeps clear of the girders of the railway.
  boards(E, Array.from({ length: 7 }, (_, n) => 120 + n * (L - 160) / 7 - (n === 4 ? 36 : 0)), -1.4);
  // The great crossing: paint in every direction, crowds, screens on the houses around it.
  {
    const [cx, cz, R] = CROSS, bar = (x, z, a, w, l) => block('zebra', x, .1, z, a, w, .02, l, '#d9d7cf');
    slab(mats.mAsph, cx - R, cz - R, cx + R, cz + R, (x, z) => Math.hypot(x - cx, z - cz) < R && dist(x, z)[0] > W + 6, 4, 5, .08);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + .3, c = Math.cos(a), s = Math.sin(a);
      for (let q = -9; q < 10; q++)
        bar(cx + c * 20 - s * q * 1.1, cz + s * 20 + c * q * 1.1, -a, 5, .55);
    }
    for (const a of [.3 + .785, .3 - .785])
      for (let q = -20; q < 21; q++)
        bar(cx + Math.cos(a) * q * 1.1, cz + Math.sin(a) * q * 1.1, -a + Math.PI / 2, 6, .55);
    for (let k = 0; k < 190; k++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * (R - 6), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (dist(x, z)[0] > W + 4)
        person(rnd() < .5 ? standing : Object.keys(props.kinds).filter(n => n.startsWith('stand')), x, .1, z, rnd() * 6);
    }
    bt('pool').add(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), M(cx, .26, cz), '#9aa8c8');
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * 6.283, r = R + 9, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (dist(x, z)[0] < W + 17)
        continue;
      const w = 26;
      const ry = Math.atan2(cx - x, cz - z);
      const f = [Math.sin(ry), Math.cos(ry)];
      const t = [f[1], -f[0]];
      const p = (o, d) => [x + t[0] * o + f[0] * d, z + t[1] * o + f[1] * d];
      const front = [p(-w / 2, 7), p(w / 2, 7)];
      const back = [p(w / 2 - 1.5, -8), p(-w / 2 + 1.5, -8)];
      const H = shell(E, front, back, .2, { st: pick(['glass', 'office']), shop: 6, shopBay: 5, floors: 8 + Math.floor(rnd() * 6), crown: '#777a80', cornice: .2, clutter: 4, parapet: 1 });
      screen(E, 'ads', x + f[0] * 7.3, 12 + rnd() * 4, z + f[1] * 7.3, ry, w * .84, 12, E.hang.advert(x, z, k / 11));
      screen(E, 'ads', x + f[0] * 5, H.top + 1.6, z + f[1] * 5, ry, w * .8, 7, E.hang.advert(x, z, (k * .37 + .5) % 1));
    }
  }
  // A garden under the tower: pond, stone lamps, cherry trees in bloom, a pagoda and red gates.
  {
    const [cx, cz, A, C] = PARK;
    const ok = (x, z) => ((x - cx) / A) ** 2 + ((z - cz) / C) ** 2 < .97 && dist(x, z)[0] > W + 7 && Math.abs(x - RAIL) > 7;
    const pond = (x, z) => ((x - 62) / 24) ** 2 + ((z + 38) / 15) ** 2 + Math.sin(x * .2) * .12;
    const way = (x, z) => Math.min(Math.abs(Math.hypot((x - cx) / A, (z - cz) / C) - .62) * 95, Math.abs(z + 10 - Math.sin(x * .06) * 6) + (x < 20 ? 0 : 40));
    slab(mats.mLawn, cx - A, cz - C, cx + A, cz + C, (x, z) => ok(x, z), 4, 6, .06);
    slab(mats.mSand, cx - A, cz - C, cx + A, cz + C, (x, z) => ok(x, z) && way(x, z) < 3 && pond(x, z) > 1.1, 4, 2.6, .12);
    bt('lake').add(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), M(62, .16, -38, 0, 23, 1, 14.5), '#fff');
    for (let k = 0; k < 46; k++) {
      const a = k / 46 * 6.283, q = .6 + rnd() * .9;
      bt('stone').add(new THREE.IcosahedronGeometry(1, 1), M(62 + Math.cos(a) * 23.4, .1, -38 + Math.sin(a) * 14.9, rnd() * 6, q * 1.3, q * .7, q), '#77756f');
    }
    {
      const S = new THREE.Shape();
      S.moveTo(-13, 0);
      S.quadraticCurveTo(0, 5.4, 13, 0);
      S.lineTo(13, .5);
      S.quadraticCurveTo(0, 6.1, -13, .5);
      bt('plain').add(new THREE.ExtrudeGeometry(S, { depth: 3, bevelEnabled: false, curveSegments: 18 }), M(62, .1, -39.5, .9), '#a8301c');
    }
    pagoda(E, -60, 26);
    for (let k = 0; k < 7; k++)
      props.put('torii', 30 + k * 6, .1, 34 + k * 1.4, Math.PI / 2 - .23, .62 + (k === 0 ? .4 : 0));
    const blossom = [];
    for (let k = 0; k < 420; k++) {
      const x = cx + (rnd() - .5) * 2 * A, z = cz + (rnd() - .5) * 2 * C;
      if (!ok(x, z) || way(x, z) < 5 || pond(x, z) < 1.4 || Math.hypot(x - cx, z - cz) < 40 || taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + 2))
        continue;
      if (rnd() < .28)
        blossom.push([x, z]);
      else if (rnd() < .3)
        spots.push([x, 0, z, .7 + rnd() * .3, pick([3, 4])]);
      else if (rnd() < .25)
        person(standing, x, .08, z, rnd() * 6);
      else if (rnd() < .32) {
        props.put('stonelamp', x, .06, z, rnd() * 6);
        bt('pool').add(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), M(x, .2, z), '#ffb870');
      }
    }
    cherries(E, blossom);
  }
  // Canal with lantern boats.
  {
    const m = (CANAL[0] + CANAL[1]) / 2;
    for (const x of CANAL) {
      block('blocks', x, -7, 0, Math.PI / 2, 2400, 7.3, .9, '#77756f', 4);
      for (let z = -420; z < 420; z += 2.4)
        props.put('guard', x + (x === m ? 0 : x < m ? -.3 : .3), .3, z, Math.PI / 2);
    }
    for (let z = -400; z < 420; z += 13)
      for (const s of [-1, 1]) {
        const x = s < 0 ? CANAL[0] - 3 : CANAL[1] + 3;
        spots.push([x, 0, z, .7, 4]);
        if (Math.floor(z / 13) % 2) {
          props.put('lamp', x, .1, z + 6, 0, .9);
          bt('pool').add(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), M(x, .22, z + 6), '#ffc88a');
        }
      }
    for (const z of [-250, 20, 330]) {
      const S = new THREE.Shape();
      S.moveTo(-24, -.6);
      S.quadraticCurveTo(0, 3.4, 24, -.6);
      S.lineTo(24, .3);
      S.quadraticCurveTo(0, 4.4, -24, .3);
      bt('plain').add(new THREE.ExtrudeGeometry(S, { depth: 9, bevelEnabled: false, curveSegments: 16 }), M(m, 0, z), '#a03020');
      for (let k = -5; k < 6; k++)
        props.put('lantern', m + k * 4, 2.6 - k * k * .075, z + 9.2, 0, 1.2);
    }
    for (let k = 0; k < 4; k++) {
      const G = new THREE.Group(), B = {}, b = q => B[q] ||= new Batch();
      b('wood').add(BOX, M(0, 0, 0, 0, 3.6, .9, 15), '#5a3a26');
      b('light').add(BOX, M(0, .9, 0, 0, 2.9, 1, 11), '#8a5a28');
      for (let q = -5; q < 6; q++)
        b('wood').add(BOX, M(0, .9, q * 1.1, 0, 3, 1, .12), '#3a2418');
      b('plain').add(BOX, M(0, 1.9, 0, 0, 3.6, .2, 12), '#2a2f33');
      for (let q = -5; q < 6; q++)
        for (const s of [-1, 1])
          b('paperlamp').add(ball, M(s * 1.75, 1.65, q * 1.1, 0, .16, .2, .16), '#e2401c');
      for (const [q, o] of Object.entries(B))
        G.add(o.mesh(M2[q]));
      scene.add(G);
      const v = k % 2 ? 2.2 : -2.6;
      moving.push(t => {
        G.position.set(m + (k % 2 ? 8 : -8), -2.5, ((k * 230 + t * v + 500) % 1000 + 1000) % 1000 - 500);
      });
    }
  }
  // The railway above the city.
  {
    const x = RAIL, z0 = -640, z1 = 640, yD = 18, g = '#8f9296';
    for (let z = z0; z < z1; z += 20) {
      block('concrete', x, yD - 2, z + 10, 0, 8.6, 2, 20.1, g);
      for (const s of [-1, 1]) {
        block('concrete', x + s * 4.3, yD, z + 10, 0, .25, 1.1, 20.1, '#a3a5a8');
        block('iron', x + s * 4.2, yD, z, 0, .2, 6, .2, '#6b7073');
      }
      block('iron', x, yD + 5.7, z, 0, 8.6, .15, .15, '#6b7073');
      if (dist(x, z)[0] > W + 3) {
        pier(bt('pier'), x, z, z / 20 % 2);
        // The rain of the deck runs down a pipe; the beams lie on blocks of rubber and steel.
        bt('metalwall').add(CYL, M(x + 1.66, 0, z + .5, 0, .09, yD - 2.5, .09), '#7f8583');
        for (let y = 6; y < yD - 4; y += 1.8)
          block('iron', x + 1.6, y, z + .5, 0, .3, .07, .26, '#4b5052');
        for (const o of [-3.55, -1.25, 1.25, 3.55])
          block('iron', x + o, yD - 3.02, z, 0, .5, .14, 1.1, '#3c4143');
      }
      if (dist(x, z + 10)[0] > 75)
        continue;
      // Near the expressway one looks up at it: steel beams, pipes and tubes of light, a warning stripe over the lanes.
      for (const o of [-3.7, -1.25, 1.25, 3.7]) {
        block('under', x + o, yD - 2.9, z + 10, 0, .16, .9, 20.1, '#4d6b62');
        block('under', x + o, yD - 2.98, z + 10, 0, .56, .1, 20.1, '#5d7d73');
      }
      for (let k = 0; k < 5; k++)
        block('under', x, yD - 2.75, z + k * 4 + 2, 0, 7.4, .6, .14, '#435e56');
      for (const o of [-.55, .5])
        bt('metalwall').add(CYL, M(x + o, yD - 2.5, z, 0, .13, 20.1, .13, Math.PI / 2), '#8d9698');
      bt('light').add(BOX, M(x + (z / 20 % 2 ? 2.5 : -2.5), yD - 2.86, z + 10, 0, .14, .07, 1.7), '#ffe2b0');
      for (let k = 0; k < 20; k++)
        if (dist(x, z + k)[0] < W + 4)
          for (const s of [-1, 1])
            block('plain', x + s * 3.99, yD - 2.98, z + k + .5, 0, .04, .5, 1, k % 2 ? '#e0a81c' : '#17181a');
    }
    for (const s of [-1.9, 1.9]) {
      block('iron', x + s, yD + 5.4, 0, 0, .04, .04, z1 - z0, '#111');
      for (const r of [-.72, .72])
        block('metalwall', x + s + r, yD, 0, 0, .08, .18, z1 - z0, '#8a8580');
    }
    const train = (n, l, col, nose) => {
      const G = new THREE.Group(), B = {}, b = q => B[q] ||= new Batch();
      for (let k = 0; k < n; k++) {
        const z = (k - (n - 1) / 2) * l;
        b('metalwall').add(BOX, M(0, .5, z, 0, 2.8, 2.9, l - .5), '#d5d9db');
        b('light').add(BOX, M(0, 1.7, z, 0, 2.84, .75, l - 1.6), '#a8945e');
        for (let q = -4; q < 5; q++)
          b('metalwall').add(BOX, M(0, 1.65, z + q * l / 10, 0, 2.86, .85, .5), '#d5d9db');
        b('plain').add(BOX, M(0, 1.25, z, 0, 2.85, .22, l - .5), col);
        b('plain').add(BOX, M(0, 3.4, z, 0, 2.4, .25, l - .7), '#8f9598');
      }
      for (const s of [-1, 1]) {
        b('light').add(BOX, M(0, 1, s * (n * l / 2 - .2), 0, 1.9, .2, .1), s > 0 ? '#fff4d8' : '#c01808');
        b('pane').add(BOX, M(0, 1.8, s * (n * l / 2 - .22), 0, 2.4, 1.1, .1), '#10151a');
      }
      for (const [q, o] of Object.entries(B))
        G.add(o.mesh(M2[q]));
      scene.add(G);
      return G;
    };
    const a = train(7, 18, '#2f9a4a'), c = train(7, 18, '#e2701c');
    moving.push(t => {
      a.position.set(x + 1.9, yD + .1, (t * 21 + 300) % 1800 - 900);
      c.position.set(x - 1.9, yD + .1, 900 - (t * 24 + 900) % 1900);
      for (const g of [a, c])
        g.visible = Math.abs(g.position.z) < 575;
    });
  }
  traffic(E, moving);
  {
    let shown = 0;
    moving.push(t => {
      const c = Math.floor(t / 4);
      if (c !== shown) {
        shown = c;
        M2.ads.map.offset.set((c % 4) / 4, (c >> 2) % 4 / 4);
      }
    });
  }
  return t => { for (const f of moving)
    f(t); };
}

// Ordinary cars that drive up and down the side streets with their light on the ground before them.
function traffic({ scene, lanes, props, M2 }, moving) {
  const SORTS = [['sedan', '#1f5a3c', 13], ['hatch', '#dbd9d1', 12], ['van', '#e4e5e2', 12], ['sedan', '#15181b', 12], ['hatch', '#274a75', 12]];
  const routes = lanes.filter(j => !j.wide && j.end - j.F > 56).slice(0, 14).map((lane, i) => ({ lane, sort: SORTS[i % SORTS.length], v: 6 + i % 4, from: i * 13 }));
  const many = (g, m, n) => {
    const o = new THREE.InstancedMesh(g, m, n);
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    o.frustumCulled = false;
    scene.add(o);
    return o;
  };
  const meshes = [];
  for (const name of new Set(routes.map(r => r.sort[0]))) {
    const own = routes.filter(r => r.sort[0] === name), src = shape(`${name}_1`), g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(src.attributes))
      g.setAttribute(k, a);
    g.setIndex(src.index);
    // The same three lists as in stock.js: paint and dirt, second paint and print, pieces worn.
    const paint = last => own.flatMap(r => [...new THREE.Color(r.sort[1]).toArray(), last]);
    for (const [k, v] of [['iA', paint(.1)], ['iB', paint(.5)], ['iF', own.flatMap(r => [r.sort[2], 0, 0, 0])]])
      g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), 4));
    const { solid, clear } = props.life.stock.stuff, m = many(g, seenThrough(src) ? clear : solid, own.length);
    own.forEach((r, k) => Object.assign(r, { m, k, foot: src.userData.foot }));
    meshes.push(m);
  }
  const lights = new Batch(), glow = new Batch();
  for (const s of [-1, 1]) {
    lights.add(BOX, M(s * .6, .58, 1, 0, .34, .15, .03), '#fff6e0');
    lights.add(BOX, M(s * .6, .72, -1, 0, .32, .13, .03), '#d01408');
  }
  glow.add(new THREE.PlaneGeometry(6, 13).rotateX(-Math.PI / 2), M(0, .06, 7), '#ffe9c4');
  const lamps = many(lights.mesh(null).geometry, M2.light, routes.length), beams = many(glow.mesh(null).geometry, M2.pool, routes.length);
  const body = new THREE.Matrix4(), long = new THREE.Matrix4();
  moving.push(t => {
    routes.forEach(({ lane: j, v, from, m, k, foot }, i) => {
      // Behind the cars that wait at the mouth of the street and in the middle, between the rows of parked ones.
      const F = j.F + 16, len = j.end - F, q = (t * v + from) % (2 * len), out = q < len, s0 = F + (out ? q : 2 * len - q), [x, z] = j.q(s0);
      body.makeRotationY(Math.atan2(j.dx, j.dz) + (out ? 0 : Math.PI)).setPosition(x, j.y(s0) + .04, z);
      m.setMatrixAt(k, body);
      beams.setMatrixAt(i, body);
      lamps.setMatrixAt(i, body.multiply(long.makeTranslation(0, 0, (foot[2] + foot[3]) / 2)).multiply(long.makeScale(1, 1, (foot[3] - foot[2]) / 2 + .02)));
    });
    for (const o of [...meshes, lamps, beams])
      o.instanceMatrix.needsUpdate = true;
  });
}

function pagoda({ bt, block, taken }, x, z) {
  block('blocks', x, 0, z, 0, 15, 1.3, 15, '#8b8880', 3);
  let y = 1.3;
  for (let k = 0; k < 5; k++) {
    const w = 9 - k * 1.1, r = w * .98, h = 3.1 - k * .15;
    block('plain', x, y, z, 0, w, h, w, '#a8321e');
    for (const s of [-1, 1])
      for (let q = -1; q < 2; q++) {
        bt('paperlamp').add(BOX, M(x + q * w * .28, y + .5, z + s * (w / 2 + .01), 0, w * .17, h * .55, .06), '#d8913c');
        bt('paperlamp').add(BOX, M(x + s * (w / 2 + .01), y + .5, z + q * w * .28, 0, .06, h * .55, w * .17), '#d8913c');
      }
    block('plain', x, y, z, 0, w + 1.4, .16, w + 1.4, '#5a1a10');
    y += h;
    const g = lathe([[r * 1.18, 0], [r * 1.02, .22], [r * .72, .8], [r * .52, 1.5]], 4).rotateY(Math.PI / 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const R = Math.hypot(p.getX(i), p.getZ(i)), a = Math.abs(Math.abs(p.getX(i)) - Math.abs(p.getZ(i)));
      if (R > r * 1.1 && a < .2)
        p.setY(i, p.getY(i) + .4);
    }
    g.computeVertexNormals();
    bt('paint').add(g, M(x, y - .1, z), '#262d33');
    y += 1.1;
  }
  bt('metal').add(lathe([[.5, 0], [.3, .5], [.12, .8], [.1, 6], [0, 6.4]], 10), M(x, y + .2, z), '#b58a3a');
  for (let k = 0; k < 7; k++)
    bt('metal').add(new THREE.TorusGeometry(.5 - k * .04, .06, 6, 18).rotateX(Math.PI / 2), M(x, y + 1.6 + k * .5, z), '#b58a3a');
  taken.push([x, z, 12]);
}

// Cherry trees in bloom: a short dark trunk under clouds of small petals.
function cherries({ scene, rnd, low, M2 }, at) {
  if (!at.length)
    return;
  const petal = canvasTex(256, 256, x => {
    x.clearRect(0, 0, 256, 256);
    const r = seeded(4);
    for (let k = 0; k < 420; k++) {
      const a = r() * 6.3, d = Math.sqrt(r()) * 112;
      x.fillStyle = ['#f7c9d8', '#efa9c2', '#fbe3ea', '#e58fb0'][r() * 4 | 0];
      x.beginPath();
      x.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 8, 5, r() * 6, 0, 7);
      x.fill();
    }
  });
  const T = new Batch();
  const L = new Batch();
  const r = seeded(9);
  const q = new THREE.PlaneGeometry(1, 1);
  T.add(new THREE.CylinderGeometry(.16, .26, 2.2, 8).translate(0, 1.1, 0), M(), '#3a2a26');
  for (let k = 0; k < 6; k++)
    T.add(new THREE.CylinderGeometry(.05, .12, 2.6, 6).translate(0, 1.3, 0), M(0, 2, 0, k * 1.05, 1, 1, 1, .85), '#3a2a26');
  for (let k = 0; k < (low ? 50 : 120); k++) {
    const a = r() * 6.283;
    const R = Math.sqrt(r()) * 3.2;
    const x = Math.cos(a) * R;
    const z = Math.sin(a) * R;
    const y = 4.2 + (1 - (R / 3.2) ** 2) * 1.5 * r() + r() * .6;
    L.add(q, M(x, y, z, r() * 6, 1.8, 1.8, 1.8, r() * 6, r() * 6), '#fff');
  }
  const n = L.n;
  for (let i = 0; i < n.length; i += 3) {
    const v = new THREE.Vector3(L.p[i], L.p[i + 1] - 3, L.p[i + 2]).normalize();
    n[i] = v.x;
    n[i + 1] = v.y;
    n[i + 2] = v.z;
  }
  const mat = new THREE.MeshStandardMaterial({ map: petal, alphaTest: .4, side: 2, roughness: .9, emissive: '#6a3a50', emissiveMap: petal, emissiveIntensity: .75 });
  for (const [b, m] of [[T, M2.plain], [L, mat]]) {
    const o = new THREE.InstancedMesh(b.mesh(null).geometry, m, at.length);
    at.forEach(([x, z], i) => o.setMatrixAt(i, M(x, 0, z, rnd() * 6, .8 + rnd() * .4)));
    o.castShadow = true;
    o.computeBoundingSphere();
    scene.add(o);
  }
}
