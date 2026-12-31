import * as THREE from 'three';
import { BOX, CYL, M, canvasTex } from './kit.js';
import { lathe } from './props.js';
import { shell, roofKinds, near } from './houses.js';
import { streets, KERB } from './streets.js';
import { LOOKS } from './looks.js';

// Samarkand: a garden before three tiled madrasas, a boulevard of patterned panel houses, a great mosque, a domed bazaar,
// clay lanes with carved doors, a row of blue mausoleums and a teahouse by a pond.
const REG = [75, -45], MOSQUE = [318, -58], HALL = [204, 229], POND = [-272, -8];
// What a straight or a bend leads the eye to: a mausoleum at the end of the boulevard, and what rises over the clay lanes.
const TOMB = [334, -166];
const HIGH = [[128, 62, 213, -6], [-75, 173, 30, 197], [-222, 197, -180, 100]]; // place and the point of the road it faces
// Between the boulevard and the square nothing tall may stand, or nobody sees the madrasas.
const openView = (x, z) => z < -78 && x > -110 && x < 168;
export const plan = tr => {
  const n = (x, z) => near(tr, x, z);
  return { garden: [n(-100, -171), n(204, 42)], mosque: [n(203, -154), n(226, -2)], bazaar: [n(190, 146), n(96, 208)], trade: [n(202, 48), n(40, 199)], blvd: [n(-285, -116), n(240, -118)], tombs: [n(-329, 95), n(-297, -100)], tea: [n(-333, 70), n(-290, -108)], gate: [n(30, 197), n(-60, 95)] };
};

export const build = ctx => {
  const { tr } = ctx, P = plan(tr);
  return streets(ctx, {
    seed: 1420, open: ['garden', 'mosque', 'bazaar', 'tombs', 'tea'], front: { blvd: 12, trade: 8, mahalla: 5.6, garden: 9, mosque: 10, bazaar: 9, tombs: 10, tea: 10 }, setts: ['mahalla', 'trade'], paint: ['#f1f1ee', '#f1f1ee', '#e9e9e6', '#f1f1ee', '#c9ccce', '#23262a', '#8d1f1c'], cars: ['strizh', 'bars', 'strizh', 'kaban'],
    kind: ({ within }) => (u, s) => s > 0 ? within(u, P.garden) ? 'garden' : within(u, P.tea) ? 'tea' : within(u, P.trade) ? 'trade' : 'mahalla' : within(u, P.mosque) ? 'mosque' : within(u, P.bazaar) ? 'bazaar' : within(u, P.tombs) ? 'tombs' : within(u, P.blvd) ? 'blvd' : within(u, P.trade) ? 'trade' : 'mahalla',
    gap: k => k === 'mahalla' ? 46 : 74, lane: k => k === 'mahalla' ? 7 : k === 'trade' ? 8 : 13,
    empty: E => {
      E.P = P;
      return (x, z) => inGate(E, x, z) ||
        HIGH.some(q => Math.hypot(x - q[0], z - q[1]) < 25) || x > 214 && x < 384 && z > -216 && z < -100 ||
        x > -80 && x < 190 && z > -160 && z < 34 && E.inside(x, z) || Math.hypot(x - 340, z - MOSQUE[1]) < 66 || Math.hypot(x - HALL[0], z - HALL[1]) < 46 || x > -322 && x < -210 && z > -78 && z < 62 || x < -345 && x > -400 && z > -110 && z < 105;
    },
    run: k => k === 'mahalla' ? { want: 12, deep: 11, cant: 0, terrace: 0, small: 1 } : k === 'trade' ? { want: 10, deep: 12, cant: 0, small: 1 } : { want: 34, deep: 13, cant: 0, terrace: 0 },
    strip: k => k === 'mahalla' ? null : k === 'trade' || k === 'bazaar' ? 'walk' : 'cars', yards: 420, mats, props: P => {
      kinds(P);
      roofKinds(P);
    }, house, furnish, sights,
    town: { pick: h => h > 13 ? 'block' : 'mud', skip: (x, z) => Math.hypot(x - REG[0], z - REG[1]) < 90 },
  });
};

// One tiled gate stands over the road, at the straightest place of the clay quarter. Its place is known once the side streets are.
function gate(E) {
  const { P, W, L, wrap, bend, pos, lanes } = E, joint = v => lanes.some(j => Math.abs(wrap(j.u - v + L / 2) - L / 2) < j.w / 2 + 14);
  if (!E.gate && lanes) {
    let best = P.gate[0], q = 9;
    for (let u = 0; u < wrap(P.gate[1] - P.gate[0]); u += 4) {
      const v = P.gate[0] + u, k = Math.max(...[-16, 0, 16].map(o => Math.abs(bend(v + o)))) + (joint(wrap(v)) ? 1 : 0);
      if (k < q) {
        q = k;
        best = v;
      }
    }
    E.gate = pos(best, 0);
    // Trees keep off its towers.
    for (const s of [-1, 1])
      for (const [d, o] of [[1.5, -3], [1.5, 3], [5, -4], [5, 0], [5, 4], [8, -2], [8, 2]]) {
        const { x, y, z } = pos(best + o, s * (W + d));
        for (let h = 0; h < 24; h += .8)
          E.posts.push([x, y + h, z]);
      }
  }
  return E.gate;
}
// Houses leave room for it.
const inGate = (E, x, z) => {
  const p = gate(E), dx = p && x - p.x, dz = p && z - p.z;
  return !!p && Math.abs(dx * p.tx + dz * p.tz) < 9 && Math.hypot(dx, dz) < E.W + 24;
};

const mats = () => {
  const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  // Eight-pointed stars and crosses, the pattern of the glazed walls.
  const star = (x, X, Y, r, c, q = .77) => {
    x.fillStyle = c;
    x.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8, R = k % 2 ? r * q : r;
      x[k ? 'lineTo' : 'moveTo'](X + Math.cos(a) * R, Y + Math.sin(a) * R);
    }
    x.closePath();
    x.fill();
  };
  const maj = canvasTex(1024, 1024, x => {
    x.fillStyle = '#d8c290';
    x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i <= 4; i++)
      for (let j = 0; j <= 4; j++) {
        const X = i * 256, Y = j * 256;
        for (const [a, b] of [[128, 128]]) {
          x.fillStyle = '#1f8f9a';
          x.save();
          x.translate(X + a, Y + b);
          for (let k = 0; k < 4; k++) {
            x.rotate(Math.PI / 2);
            x.beginPath();
            x.moveTo(-26, 0);
            x.lineTo(-26, 74);
            x.lineTo(0, 104);
            x.lineTo(26, 74);
            x.lineTo(26, 0);
            x.fill();
          }
          x.restore();
          star(x, X + a, Y + b, 34, '#f1ead6');
          star(x, X + a, Y + b, 20, '#b98a2c');
        }
        star(x, X, Y, 122, '#f1ead6');
        star(x, X, Y, 112, '#1b3f86');
        star(x, X, Y, 78, '#1f9aa6');
        star(x, X, Y, 60, '#16306e');
        star(x, X, Y, 36, '#f1ead6');
        star(x, X, Y, 20, '#c2952f');
        for (const [a, b] of [[128, 0], [0, 128]]) {
          star(x, X + a, Y + b, 30, '#1b3f86');
          star(x, X + a, Y + b, 14, '#f1ead6');
        }
      }
    x.globalAlpha = .1;
    x.strokeStyle = '#2a1c10';
    x.lineWidth = 2;
    for (let k = 0; k <= 32; k++) {
      x.beginPath();
      x.moveTo(k * 32, 0);
      x.lineTo(k * 32, 1024);
      x.moveTo(0, k * 32);
      x.lineTo(1024, k * 32);
      x.stroke();
    }
  });
  // Bricks with glazed diamonds, for minarets and drums.
  const banna = canvasTex(512, 512, x => {
    for (let j = 0; j < 32; j++)
      for (let i = 0; i < 16; i++) {
        const a = Math.abs((i + (j >> 1)) % 16 - 8);
        const b = Math.abs((i - (j >> 1) + 32) % 16 - 8);
        const l = a === 0 || b === 0;
        const m = a === 8 || b === 8;
        x.fillStyle = l ? '#1d93a0' : m ? '#1f4590' : ['#d2b07a', '#c8a56e', '#dcbd88', '#cdaa72'][(i * 7 + j * 5) % 4];
        x.fillRect(i * 32 + 1, j * 16 + 1, 30, 14);
      }
    x.globalCompositeOperation = 'destination-over';
    x.fillStyle = '#a88a5a';
    x.fillRect(0, 0, 512, 512);
  });
  // A frieze of knots.
  const band = canvasTex(1024, 128, x => {
    x.fillStyle = '#17346f';
    x.fillRect(0, 0, 1024, 128);
    x.fillStyle = '#c2952f';
    x.fillRect(0, 0, 1024, 7);
    x.fillRect(0, 121, 1024, 7);
    x.strokeStyle = '#f3ecd9';
    x.lineWidth = 9;
    for (let k = 0; k < 8; k++) {
      const X = k * 128;
      x.beginPath();
      x.moveTo(X, 100);
      x.lineTo(X + 34, 100);
      x.lineTo(X + 34, 30);
      x.lineTo(X + 94, 30);
      x.lineTo(X + 94, 78);
      x.lineTo(X + 62, 78);
      x.lineTo(X + 62, 54);
      x.moveTo(X + 94, 100);
      x.lineTo(X + 128, 100);
      x.moveTo(X + 114, 30);
      x.lineTo(X + 114, 82);
      x.stroke();
    }
  });
  // One rib of a dome: courses of small tiles, a chain of dark diamonds and a deep groove on both sides.
  const glaze = canvasTex(256, 256, x => {
    x.fillStyle = '#8fa6ac';
    x.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 16; j++)
      for (let i = 0; i < 16; i++) {
        const a = Math.abs(i - 7.5) + Math.abs(j - 7.5);
        const course = ['#ffffff', '#dcecee', '#eef8f8', '#c6dde2', '#f8ffff'][(i * 5 + j * 3 + (i * j) % 4) % 5];
        x.fillStyle = a < 2 ? '#fff6d8' : a < 4.6 ? '#5a62c8' : course;
        x.fillRect(i * 16 + .6, j * 16 + .6, 14.8, 14.8);
      }
    const g = x.createLinearGradient(0, 0, 256, 0);
    for (const [t, dark] of [[0, 'd8'], [.1, '80'], [.3, '10'], [.5, '00']])
      for (const at of [t, 1 - t])
        g.addColorStop(at, '#06141c' + dark);
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
  });
  // Old planed wood. The colour comes from the vertices.
  const grain = canvasTex(256, 256, x => {
    x.fillStyle = '#e0d8ce';
    x.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 90; k++) {
      x.fillStyle = k % 3 ? '#6a584430' : '#ffffff38';
      x.fillRect(k * 89 % 256, 0, 1 + k % 3, 256);
    }
  });
  const lattice = canvasTex(256, 256, x => {
    x.clearRect(0, 0, 256, 256);
    x.strokeStyle = '#fff';
    x.lineWidth = 15;
    x.strokeRect(0, 0, 256, 256);
    x.lineWidth = 11;
    for (const [a, b] of [[0, 0], [128, 0], [0, 128], [128, 128]]) {
      x.save();
      x.translate(a + 64, b + 64);
      x.strokeRect(-30, -30, 60, 60);
      x.rotate(Math.PI / 4);
      x.strokeRect(-30, -30, 60, 60);
      x.restore();
      x.beginPath();
      for (const [p, q] of [[64, 0], [64, 128], [0, 64], [128, 64]]) {
        x.moveTo(a + p, b + q);
        x.lineTo(a + p + (64 - p) * .34, b + q + (64 - q) * .34);
      }
      x.stroke();
    }
  });
  const rugs = canvasTex(1024, 512, x => {
    [['#7a1712', '#e2b45a', '#1d2f57'], ['#1b2c55', '#d9c49a', '#a8281c'], ['#e9dfca', '#a5241c', '#2b5a4a'], ['#5a1230', '#e8a040', '#efe3c8']].forEach(([a, b, c], k) => {
      const X = k * 256;
      x.fillStyle = a;
      x.fillRect(X, 0, 256, 512);
      x.strokeStyle = b;
      x.lineWidth = 10;
      x.strokeRect(X + 14, 14, 228, 484);
      x.strokeStyle = c;
      x.lineWidth = 16;
      x.strokeRect(X + 32, 32, 192, 448);
      for (let j = 0; j < 3; j++) {
        star(x, X + 128, 110 + j * 146, 62, b);
        star(x, X + 128, 110 + j * 146, 44, c);
        star(x, X + 128, 110 + j * 146, 22, b);
        for (const q of [-66, 66])
          star(x, X + 128 + q, 183 + j * 146 - 73, 13, b);
      }
    });
  }, false);
  const door = canvasTex(256, 512, x => {
    x.fillStyle = '#6a4224';
    x.fillRect(0, 0, 256, 512);
    for (const X of [8, 132])
      for (let j = 0; j < 4; j++) {
        x.fillStyle = '#4a2b16';
        x.fillRect(X, 10 + j * 125, 116, 116);
        x.fillStyle = '#7d5230';
        x.fillRect(X + 7, 17 + j * 125, 102, 102);
        star(x, X + 58, 68 + j * 125, 46, '#4a2b16');
        star(x, X + 58, 68 + j * 125, 36, '#8a5c38');
        star(x, X + 58, 68 + j * 125, 16, '#3f2512');
      }
    x.fillStyle = '#c29a48';
    for (const X of [112, 144]) {
      x.beginPath();
      x.arc(X, 266, 9, 0, 7);
      x.fill();
    }
  }, false);
  return {
    wood: std({ map: grain, roughness: .8 }),
    maj: std({ map: maj, color: '#dedad2', roughness: .5, side: 2 }),
    banna: std({ map: banna, roughness: .62 }),
    band: std({ map: band, color: '#dedad2', roughness: .5 }),
    dome: std({ map: glaze, roughness: .36 }),
    lattice: std({ map: lattice, alphaTest: .4, side: 2, roughness: .8 }), rug: std({ map: rugs, roughness: 1, side: 2 }), carved: std({ map: door, roughness: .75 }), jet: new THREE.MeshStandardMaterial({ vertexColors: true, color: '#eaf6fa', transparent: true, opacity: .5, roughness: .2, depthWrite: false }) };
};

const box = (b, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) => b.add(BOX, M(x, y, z, ry, w, h, d, rx, rz), c);
const cyl = (b, c, x, y, z, r, h, rx = 0, rz = 0) => b.add(CYL, M(x, y, z, 0, r, h, r, rx, rz), c);
const ball = new THREE.SphereGeometry(1, 14, 10);
const bud = new THREE.IcosahedronGeometry(1, 0);
const rug = (b, k, m, w, l, up) => {
  const g = new THREE.PlaneGeometry(w, l), u = g.attributes.uv;
  if (!up)
    g.rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++)
    u.setX(i, (k % 4 + u.getX(i)) / 4);
  b.add(g, m, '#fff');
};

const cloth = (b, c, w, d, y) => {
  for (let k = 0; k < 6; k++)
    b('cloth').add(BOX, M(-w / 2 + (k + .5) * w / 6, y, 0, 0, w / 6, .05, d, .14), k % 2 ? '#f1e8d4' : c);
  for (const x of [-w / 2 + .1, w / 2 - .1])
    for (const z of [-d / 2 + .2, d / 2 - .2])
      cyl(b('wood'), '#7a5636', x, 0, z, .05, y + (z > 0 ? -.2 : .2));
};

function kinds(P) {
  P.def('melons', 200, b => {
    cloth(b, '#2c7a4c', 3.4, 2.4, 2.5);
    box(b('wood'), '#8a6340', 0, 0, .1, 3, .5, 1.5);
    for (let k = 0; k < 34; k++) {
      const r = k % 3;
      b('plain').add(ball, M(-1.25 + (k % 9) * .31, .66 + (k / 9 | 0) * .19, .6 - (k / 9 | 0) * .33 + (k % 2) * .08, k, r ? .21 : .19, .17, .17), r === 0 ? '#2f5a2a' : r === 1 ? '#dba93a' : '#c9c06a');
    }
  });
  P.def('bread', 200, b => {
    cloth(b, '#b0381f', 3.2, 2.2, 2.45);
    box(b('wood'), '#8a6340', 0, 0, .1, 2.9, .95, 1.3);
    box(b('cloth'), '#f0ead8', 0, .95, .1, 2.95, .03, 1.35);
    for (let k = 0; k < 24; k++) {
      const m = M(-1.2 + (k % 8) * .34, 1.02 + (k / 8 | 0) * .06, .5 - (k / 8 | 0) * .38, 0, .17, .07, .17, .25);
      b('plain').add(ball, m, '#c07a30');
      b('plain').add(CYL, M(-1.2 + (k % 8) * .34, 1.05 + (k / 8 | 0) * .06, .52 - (k / 8 | 0) * .38, 0, .08, .04, .08, .25), '#e8b868');
    }
  });
  P.def('spice', 200, b => {
    cloth(b, '#c8862a', 3.2, 2.2, 2.45);
    ['#c4541a', '#d9a51e', '#7a2a1a', '#5a6a2a', '#e8d2a0', '#8a4a22', '#b8231a', '#3f2a1a'].forEach((c, k) => {
      const x = -1.2 + (k % 4) * .8, z = .55 - (k / 4 | 0) * .85, y = (k / 4 | 0) * .35;
      cyl(b('cloth'), '#d8cbb0', x, y, z, .34, .5);
      b('plain').add(new THREE.ConeGeometry(.32, .34, 16).translate(0, .17, 0), M(x, y + .5, z), c);
    });
  });
  P.def('rugs', 220, b => {
    for (const x of [-2.2, 0, 2.2])
      cyl(b('wood'), '#6a4828', x, 0, 0, .06, 2.7);
    box(b('wood'), '#6a4828', 0, 2.6, 0, 4.6, .1, .1);
    for (let k = 0; k < 3; k++)
      rug(b('rug'), k, M(-1.5 + k * 1.5, 1.4, .08), 1.35, 2.3, 1);
    for (let k = 0; k < 5; k++)
      b('rug').add(new THREE.CylinderGeometry(.13, .13, 1.6, 10), M(-1.6 + k * .32, .8, .6, 0, 1, 1, 1, .2), '#d8a8a0');
    rug(b('rug'), 3, M(.9, .06, 1.1), 1.6, 1.4);
  });
  P.def('tapchan', 200, b => {
    const w = b('wood'), c = '#7a4e2c';
    for (const x of [-1.2, 1.2])
      for (const z of [-1, 1]) {
        cyl(w, c, x, 0, z, .07, 1.05);
        w.add(ball, M(x, 1.1, z, 0, .1), c);
      }
    box(w, c, 0, .45, 0, 2.6, .1, 2.2);
    for (const [x, z, a, l] of [[0, -1, 0, 2.4], [-1.2, 0, 1.571, 2], [1.2, 0, 1.571, 2]]) {
      box(w, c, x, .92, z, l, .07, .06, a);
      for (let k = -5; k < 6; k++)
        cyl(w, c, a ? x : k * l / 11, .5, a ? k * l / 11 : z, .02, .45);
    }
    rug(b('rug'), 0, M(0, .57, 0, Math.PI / 2), 2, 2.4);
    for (const x of [-.9, .9])
      box(b('cloth'), '#a8302a', x, .56, 0, .5, .14, 1.8);
    box(w, '#8a5c38', 0, .56, 0, .8, .28, 1.1);
    b('plain').add(lathe([[.05, 0], [.12, .04], [.13, .13], [.05, .2], [0, .23]], 10), M(0, .85, .1), '#1f4590');
    for (let k = 0; k < 4; k++)
      b('plain').add(lathe([[.03, 0], [.06, .05], [.055, .06]], 8), M(k % 2 ? .2 : -.2, .85, -.3 + k * .2), '#f1ead6');
  });
  P.def('flowers', 170, b => {
    box(b('blocks'), '#cbb892', 0, 0, 0, 4.6, .28, 1.8);
    for (let k = 0; k < 60; k++) {
      const x = -2.1 + (k % 15) * .3, z = -.7 + (k / 15 | 0) * .46, h = .16 + ((k * 7) % 5) * .035;
      b('plain').add(bud, M(x, .3 + h * .4, z, k, .2, h, .22), '#3f6a2a');
      b('plain').add(bud, M(x + .05, .32 + h * 1.3, z, 0, .08), ['#d8261c', '#e8522a', '#f2d23a', '#e87aa8'][(k / 15 | 0) % 4]);
    }
  });
  P.def('ayvan', 420, b => {
    const w = b('wood'), c = '#b3804f';
    box(w, c, 0, 0, .7, 5, .16, 1.6);
    box(w, '#8a5c38', 0, 2.95, .8, 5.4, .22, 2);
    box(b('concrete'), '#dcc399', 0, 3.17, .75, 5.6, .24, 2.15);
    // Beams out of the wall and struts carry it.
    for (const x of [-2.2, -.75, .75, 2.2]) {
      box(w, '#8a5c38', x, -.2, .8, .16, .2, 1.7);
      box(w, '#8a5c38', x, -1.45, .06, .14, 1.86, .14, 0, .82);
    }
    for (let k = 0; k < 9; k++)
      box(w, c, -2.4 + k * .6, 2.8, .9, .12, .16, 2.1);
    for (const x of [-2.3, 0, 2.3])
      w.add(lathe([[.13, 0], [.14, .3], [.07, .36], [.11, .8], [.09, 2.1], [.12, 2.2], [.24, 2.6], [.28, 2.78]], 10), M(x, .16, 1.4), c);
    for (const x of [-1.15, 1.15])
      b('lattice').add(new THREE.PlaneGeometry(2.2, .8), M(x, .58, 1.42), c);
  });
  P.def('gatewood', 300, b => {
    b('concrete').add(BOX, M(0, 0, 0, 0, 2.7, 3.1, .3), '#e8dcc6');
    b('carved').add(new THREE.PlaneGeometry(1.9, 2.5).translate(0, 1.25, 0), M(0, .05, .17), '#fff');
    box(b('wood'), '#5a3820', 0, 2.55, .15, 2.3, .16, .2);
    for (const x of [-1.05, 1.05])
      box(b('wood'), '#5a3820', x, 0, .15, .16, 2.6, .18);
    box(b('wood'), '#6a4426', 0, 3.1, .3, 3, .14, 1.1);
    box(b('concrete'), '#cbb892', -1.6, 0, .4, .7, .4, .5);
    box(b('concrete'), '#cbb892', 1.6, 0, .4, .7, .4, .5);
  });
}

// Pointed arch cut out of a wall: outer w by h, opening of half-width a up to the spring line s and the top t.
const archShape = (w, h, a, s, t, y0 = 0) => {
  const S = new THREE.Shape();
  S.moveTo(-w / 2, 0);
  S.lineTo(-w / 2, h);
  S.lineTo(w / 2, h);
  S.lineTo(w / 2, 0);
  S.lineTo(a, 0);
  if (y0) {
    S.lineTo(a, y0);
    S.lineTo(-a, y0);
    S.lineTo(-a, 0);
    const H = new THREE.Path();
    H.moveTo(-a, y0);
    H.lineTo(-a, s);
    H.quadraticCurveTo(-a * .88, s + (t - s) * .72, 0, t);
    H.quadraticCurveTo(a * .88, s + (t - s) * .72, a, s);
    H.lineTo(a, y0);
    S.holes.push(H);
    return S;
  }
  S.lineTo(a, s);
  S.quadraticCurveTo(a * .88, s + (t - s) * .72, 0, t);
  S.quadraticCurveTo(-a * .88, s + (t - s) * .72, -a, s);
  S.lineTo(-a, 0);
  return S;
};

// The wall over such an arch, up to the height y and b to both sides of the middle.
const overArch = (a, s, t, b, y) => {
  const S = new THREE.Shape();
  S.moveTo(-b, s);
  S.lineTo(-b, y);
  S.lineTo(b, y);
  S.lineTo(b, s);
  S.lineTo(a, s);
  S.quadraticCurveTo(a * .88, s + (t - s) * .72, 0, t);
  S.quadraticCurveTo(-a * .88, s + (t - s) * .72, -a, s);
  S.closePath();
  return S;
};

const cut = (S, d, per) => {
  const g = new THREE.ExtrudeGeometry(S, { depth: d, bevelEnabled: false, curveSegments: 10 }), u = g.attributes.uv;
  for (let i = 0; i < u.count; i++)
    u.setXY(i, u.getX(i) / per, u.getY(i) / per);
  return g;
};

const SAND = '#dfc594', WARM = '#e9d6ae';
const dim = (col, k) => `#${new THREE.Color(col).multiplyScalar(k).getHexString()}`;
// Building tools set at x, y, z and turned by a; the front looks along local +z.
export const mason = E => (x, y, z, a, k = 1) => {
  const { bt, block } = E;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const at = (X, Y, Z) => [x + (X * c + Z * s) * k, y + Y * k, z + (-X * s + Z * c) * k];
  const m = (X, Y, Z, r = 0) => M(...at(X, Y, Z), a + r, k);
  // A front turned away from the sun gets light back from the bright paving before it, the bottom of its niches hardly any: seen against
  // the sun this difference is all that tells their depth.
  const sun = LOOKS.samarkand.sun[0] * Math.PI / 180, away = s * Math.cos(sun) + c * Math.sin(sun) < .1, back = away ? 1.6 : 1, deep = away ? .22 : .6;
  const lit = col => new THREE.Color(col).multiplyScalar(back);
  const T = {
    at, m, box: (mt, X, Y, Z, w, h, d, col, u) => block(mt, ...at(X, Y, Z), a, w * k, h * k, d * k, col, u),
    cut: (mt, S, X, Y, Z, d, col, per = 5) => bt(mt).add(cut(S, d, per), m(X, Y, Z), col),
    // A wall w by h around an opening of archShape(…, a, s, t), whose sides get darker towards the back.
    niche: (mt, w, h, a, s, t, X, Y, Z, d, col, per) => {
      const g = cut(archShape(w, h, a, s, t), d, per), p = g.attributes.position, n = g.attributes.normal, to = bt(mt), from = to.c.length;
      to.add(g, m(X, Y, Z), lit(col));
      for (let i = 0; i < p.count; i++)
        if (p.getZ(i) < .01 && Math.abs(n.getZ(i)) < .5 && Math.abs(p.getX(i)) < a + .01 && p.getY(i) < t + .01)
          for (let j = 0; j < 3; j++)
            to.c[from + i * 3 + j] *= deep / back;
    },
    dome: (X, Y, Z, r, col = '#1c93a2', drum = r * .75, ribs = 24) => {
      const d = new THREE.CylinderGeometry(r * .94, r * .94, drum, 40, 1, true).translate(0, drum / 2, 0), u = d.attributes.uv;
      for (let i = 0; i < u.count; i++)
        u.setXY(i, u.getX(i) * Math.round(r * 1.5), u.getY(i) * drum / 4);
      bt('banna').add(d, m(X, Y, Z), '#fff');
      const f = new THREE.CylinderGeometry(r * .98, r * .96, r * .24, 40, 1, true), v = f.attributes.uv;
      for (let i = 0; i < v.count; i++)
        v.setX(i, v.getX(i) * Math.max(1, Math.round(r * .7)));
      bt('band').add(f, m(X, Y + drum - r * .12, Z), '#fff');
      const line = [[.93, 0], [1, .08], [1.05, .22], [1.06, .42], [1.02, .64], [.92, .86], [.77, 1.06], [.58, 1.24], [.36, 1.39], [.16, 1.5], [.05, 1.56], [0, 1.6]];
      const g = new THREE.LatheGeometry(line.map(p => new THREE.Vector2(p[0] * r, p[1] * r)), ribs * 4);
      const p = g.attributes.position;
      const w = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const A = Math.atan2(p.getX(i), p.getZ(i)), q = 1 + .07 * (Math.abs(Math.cos(A * ribs / 2)) - .5);
        p.setX(i, p.getX(i) * q);
        p.setZ(i, p.getZ(i) * q);
        w.setXY(i, w.getX(i) * ribs + .5, w.getY(i) * Math.round(ribs * .3));
      }
      g.computeVertexNormals();
      bt('dome').add(g, m(X, Y + drum, Z), col);
      bt('metal').add(lathe([[.05, 0], [.05, .5], [.2, .7], [.05, .9], [.13, 1.1], [.04, 1.25], [.03, 1.8], [0, 1.85]], 10), M(...at(X, Y + drum + r * 1.57, Z), 0, Math.max(.5, r * .16) * k), '#d9b04a');
    },
    minaret: (X, Z, r, h, lamp) => {
      const g = new THREE.CylinderGeometry(r * .74, r, h, 24, 1, true).translate(0, h / 2, 0), u = g.attributes.uv;
      for (let i = 0; i < u.count; i++)
        u.setXY(i, u.getX(i) * Math.max(2, Math.round(r * 1.6)), u.getY(i) * h / 4);
      bt('banna').add(g, m(X, 0, Z), '#fff');
      for (const q of [.3, .62, .92]) {
        const b = new THREE.CylinderGeometry(r * (1.03 - .26 * q), r * (1.03 - .26 * q), 1.3, 24, 1, true), v = b.attributes.uv;
        for (let i = 0; i < v.count; i++)
          v.setX(i, v.getX(i) * 2);
        bt('band').add(b, m(X, h * q, Z), '#fff');
      }
      bt('concrete').add(lathe([[.74, 0], [.8, .1], [.8, .2], [.95, .35], [.95, .45], [1.12, .6], [1.12, .75], [.3, .8]].map(([p, q]) => [p * r, q * 2.2]), 24), m(X, h, Z), WARM);
      if (lamp)
        T.dome(X, h + 1.6, Z, r * .72, '#1c93a2', r * 1.6, 12);
    },
    // A strip of writing; it runs along the longer side.
    frieze: (X, Y, Z, w, h) => {
      const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), u = g.attributes.uv, tall = h > w;
      for (let i = 0; i < 4; i++) {
        const p = u.getX(i), q = u.getY(i);
        u.setXY(i, tall ? q * h / w / 8 : p * w / h / 8, tall ? 1 - p : q);
      }
      bt('band').add(g, m(X, Y, Z), lit('#fff'));
    },
    // A glazed cord round an opening of archShape.
    cord: (a, s, t, Z, r) => {
      const c = new THREE.Path();
      c.moveTo(-a, 1);
      c.lineTo(-a, s);
      c.quadraticCurveTo(-a * .88, s + (t - s) * .72, 0, t);
      c.quadraticCurveTo(a * .88, s + (t - s) * .72, a, s);
      c.lineTo(a, 1);
      const line = new THREE.CatmullRomCurve3(c.getPoints(8).map(p => new THREE.Vector3(p.x, p.y, 0)), false, 'centripetal');
      bt('plain').add(new THREE.TubeGeometry(line, 36, r, 6), m(0, 0, Z), lit('#2a9aa8'));
    },
    // The tall front with its deep niche: glazed brick, stars over the arch, a frame of writing and a carved door.
    portal: (w, h, d, tile = '#fff') => {
      const o = w * .33, s2 = h * .4, t = h * .8, side = w / 2 - o;
      T.niche('banna', w, h, o, s2, t, 0, 0, -d, d, tile, 4);
      T.cut('maj', overArch(o, s2, t, o + side * .1, h * .865), 0, 0, 0, .14, lit(tile), 4.2);
      T.cord(o, s2, t, .14, w * .011);
      for (const q of [-1, 1]) {
        T.frieze(q * (o + side * .36), .8, .06, side * .4, h * .86);
        T.box('maj', q * (o + side * .76), .8, 0, side * .28, h * .86, .1, lit(tile), 2.6);
        bt('banna').add(new THREE.CylinderGeometry(w * .03, w * .03, h, 14).translate(0, h / 2, 0), m(q * w / 2, 0, -.2), lit('#fff'));
      }
      T.frieze(0, h * .88, .16, w * .95, h * .085);
      T.box('banna', 0, 0, -d * .82, o * 2, t, .4, dim('#fff', deep), 4);
      T.box('banna', 0, 0, -d * .82 - .22, o * 2, t, .04, '#fff', 4);
      T.box('concrete', 0, h, -d / 2, w + .5, .5, d + .5, WARM);
      // Rows of small hanging vaults close the niche at the top; the upper ones come further to the front.
      const cell = new THREE.ConeGeometry(.5, 1, 6, 1, true).rotateX(Math.PI).translate(0, .5, 0), rows = 7, top = t - s2;
      for (let r = 0; r < rows; r++) {
        const f = r / rows, half = o * (1 - f * f * .92), many = Math.max(1, Math.round(half * 2 / (o * .2)));
        for (let q = 0; q < many; q++)
          bt('concrete').add(cell, m(((q + .5) / many * 2 - 1) * half, s2 + top * f * .9, -d * (.74 - f * .3)).scale(new THREE.Vector3(half * 2.5 / many, top * .19, d * .16)),
            dim(r % 2 ? '#f1e6cc' : '#5fb0bd', deep * (1.1 + f)));
      }
      T.cut('concrete', archShape(o * 1.25, s2 * .95, o * .4, s2 * .5, s2 * .82), 0, 0, -d * .8, .5, dim(WARM, deep * 1.5));
      bt('carved').add(new THREE.PlaneGeometry(o * .8, s2 * .72).translate(0, s2 * .36, 0), m(0, .05, -d * .78 + .02), dim('#fff', deep * 1.5));
      T.box('blocks', 0, -.3, .5, w * .8, .55, 3, SAND);
    },
    // A wall of niches, n bays by f floors.
    arcade: (X, n, f, b, fh, Z = 0) => {
      for (let i = 0; i < n; i++)
        for (let j = 0; j < f; j++) {
          const px = X + (i - (n - 1) / 2) * b;
          T.niche('concrete', b, fh, b * .33, fh * .52, fh * .82, px, j * fh, Z - 1.1, 1.1, SAND, 4);
          T.box('concrete', px, j * fh, Z - 1.3, b, fh, .2, dim('#b99a68', deep * 1.3));
          const g = new THREE.PlaneGeometry(b * .9, fh * .13), u = g.attributes.uv;
          for (let q = 0; q < 4; q++)
            u.setX(q, u.getX(q) * 1.4);
          bt('band').add(g, m(px, (j + .915) * fh, Z + .02), lit('#fff'));
          bt(j ? 'lattice' : 'carved').add(new THREE.PlaneGeometry(b * .34, fh * .46).translate(0, fh * .23, 0), m(px, j * fh + .05, Z - 1.06), j ? '#6a4a2c' : dim('#fff', deep * 1.5));
          if (j)
            bt('lattice').add(new THREE.PlaneGeometry(b * .66, 1), m(px, j * fh + .5, Z - .1), '#8a6a44');
        }
      T.box('concrete', X, f * fh, Z - .6, n * b + .3, .5, 1.5, WARM);
      T.box('maj', X, f * fh + .5, Z - .3, n * b, .7, .3, '#fff', 3);
    }
  };
  return T;
};

// Clay and whitewash of the lanes, some of it blue or rose.
const CLAY = ['#f1e3cd', '#dcc091', '#fbf4e6', '#c99f6c', '#e8dccb', '#e2c3a4', '#d3ddd8', '#d9a983'];
const house = E => {
  const { rnd, pick, props, block, spots, bt } = E, stone = mason(E);
  return function (front, back, y, kind, o) {
    if (kind === 'blvd' && !o.side) {
      const fl = rnd() < .7 ? 4 : 5;
      const shop = rnd() < .5 ? 4 : 0;
      const H = shell(E, front, back, y, { st: 'block', col: pick(['#f1ead9', '#e8dcc4', '#dfe6e4', '#efe2cc']), shop, floors: fl, cornice: .3, crown: '#e8e0d0', clutter: 3, things: ['vent', 'stairhead', 'sat'], ac: .2, awnings: ['#1d6a78', '#9c3324', '#c9a24a'], parapet: .9 });
      const e = H.edges[0];
      const tint = pick(['#f4efe2', '#1f8f9a', '#d8b878']);
      if (!e)
        return;
      const n = Math.max(2, Math.round(e.l / 9));
      // Sun screens of cast stone and a tiled strip, as on the southern panel houses.
      for (let k = 0; k < n; k++) {
        const t = (k + .5) / n;
        const w = 3.4;
        const hh = H.top - H.y0 - .6;
        const [x, , z] = H.at(e, t, .5, 0);
        const g = new THREE.PlaneGeometry(w, hh).translate(0, hh / 2, 0);
        const u = g.attributes.uv;
        for (let i = 0; i < 4; i++)
          u.setXY(i, u.getX(i) * 2, u.getY(i) * Math.round(hh / w * 2));
        bt('lattice').add(g, M(x, H.y0 + .3, z, e.ry), tint);
        for (const q of [-1, 1])
          block('concrete', x + e.tx * q * w / 2, H.y0 + .3, z + e.tz * q * w / 2, e.ry, .18, hh, .6, '#f1ead9');
      }
      for (const t of [.012, .988]) {
        const [x, , z] = H.at(e, t, .12, 0), hh = H.top - H.y0;
        block('maj', x, H.y0, z, e.ry, 1.4, hh, .3, '#fff', 3.4);
      }
      return;
    }
    const two = rnd() < (kind === 'trade' ? .6 : .45);
    const sh = kind === 'trade' || o.corner && rnd() < .6;
    const H = shell(E, front, back, y, { st: kind === 'blvd' ? 'block' : 'mud', col: pick(CLAY), shop: sh ? 3.7 : 0, shopBay: 3.6, floors: kind === 'blvd' ? 3 : (two ? 2 : 1), cornice: .35, crown: '#e2cfa8', clutter: 2, things: ['sat', 'vent', 'ac'], awnings: ['#1d6a78', '#9c3324', '#c9a24a', '#2c7a4c'], awn: .85, parapet: .5, roofCol: '#c9b48c' });
    const e = H.edges[0];
    if (!e || e.l < 5)
      return;
    if (!sh) {
      const [x, , z] = H.at(e, rnd() < .5 ? .3 : .7, .15, 0);
      props.put('gatewood', x, y, z, e.ry);
      if (rnd() < .5) {
        const [a, , b] = H.at(e, .5, .3, 0);
        block('blocks', a, y, b, e.ry, e.l * .24, .45, .5, SAND);
      }
    }
    if ((two || sh) && e.l > 7 && rnd() < .6) {
      const [x, , z] = H.at(e, .5, 0, 0);
      props.put('ayvan', x, H.top - H.s.floor + .1, z, e.ry, Math.min(1.2, e.l / 7));
    }
    if (kind === 'trade' && rnd() < .3)
      stone(H.ctr[0], H.top, H.ctr[1], e.ry).dome(0, 0, 0, Math.min(3.4, (o.w || 12) * .28), rnd() < .5 ? '#1c93a2' : '#c9a878', 1.2, 16);
    else if (!sh && rnd() < .5)
      spots.push([H.bm[0] - e.nx * 3, y, H.bm[1] - e.nz * 3, .55 + rnd() * .3, pick([3, 4])]);
  };
};

const furnish = (E, { u, n, s, k, F, P1, near, sharp, K }) => {
  const { props, pos, facing, rnd, spots, parked, person, standing, sitting, walking, movers, pick, W } = E, y0 = p => p.y + KERB;
  if (near || sharp && K < 0) {
    const p = P1(.42);
    props.put('guard', p.x, y0(p), p.z, facing(p, s), .86);
  }
  if (near)
    return;
  const p = P1(1.6);
  const wide = k === 'blvd' || k === 'garden' || k === 'mosque' || k === 'tombs' || k === 'tea';
  const q = P1(3.8);
  const y = y0(q);
  const f = facing(q, s);
  if (wide && n % 7 === 0)
    if (k === 'mosque' || k === 'garden' && openView(p.x, p.z))
      props.put('flowers', q.x, y, q.z, f);
    else
      spots.push([p.x, p.y, p.z, .75 + rnd() * .25, pick([3, 4, 5])]);
  if (n % 14 === 5)
    props.put('lamp', q.x, y, q.z, f, 1.1);
  if ((wide && n % 7 === 3 || k === 'mahalla' && n % 13 === 6) && !sharp && rnd() < .5)
    k === 'mahalla' ? 0 : parked(p.x, p.y + .05, p.z, p.a + (s < 0 ? Math.PI : 0));
  if (k === 'mahalla' && n % 9 === 2 && rnd() < .7) {
    const t = P1(1.2);
    spots.push([t.x, t.y, t.z, .4 + rnd() * .2, pick([3, 4])]);
    props.put('grate', t.x, t.y + .16, t.z, t.a);
  }
  if (k === 'blvd' && n % 9 === 1)
    props.put('flowers', q.x, y, q.z, f);
  if (wide && n % 9 === 5) {
    props.put('bench', q.x, y, q.z, f + Math.PI);
    if (rnd() < .5)
      person(sitting, q.x, y, q.z, f + Math.PI);
  }
  if (k === 'trade' && n % 3 === 1 && rnd() < .72)
    props.put(pick(['melons', 'bread', 'spice', 'rugs', 'melons', 'bread']), q.x, y, q.z, f);
  if (k === 'mahalla' && n % 17 === 8) {
    const t = P1(3.6);
    props.put('tapchan', t.x, y0(t), t.z, f, .8);
  }
  if (rnd() < (k === 'trade' || k === 'bazaar' ? .85 : k === 'mahalla' ? .16 : .24)) {
    const d = k === 'mahalla' ? 1 + rnd() * 3 : 4.6 + rnd() * Math.max(.4, F - 6), e = pos(u + rnd() * 2, s * (W + d));
    if (rnd() < .4)
      movers.push({ n: pick(walking), u, d: s * (W + d), v: (rnd() < .5 ? -1 : 1) * (.9 + rnd() * .5) });
    else
      person(standing, e.x, y0(e), e.z, rnd() * 6.3);
  }
};

function sights(E) {
  const { scene, height, dist, rnd, pick, W, pos, props, bt, block, slab, spots, person, standing, sitting, inside, mats, wrap, P, M2 } = E;
  const stone = mason(E);
  const moving = [];
  const jets = [];
  const jet = (x, y, z, h, r) => jets.push([x, y, z, h, r, rnd() * 6]);
  const basin = (x, z, w, d, a = 0) => {
    const y = height(x, z) + .1;
    for (const [ox, oz, W2, D2] of [[0, d / 2, w + .8, .5], [0, -d / 2, w + .8, .5], [w / 2, 0, .5, d], [-w / 2, 0, .5, d]])
      block('blocks', x + ox * Math.cos(a) + oz * Math.sin(a), y - .4, z - ox * Math.sin(a) + oz * Math.cos(a), a, W2, .95, D2, '#d9c9a8', 3);
    bt('lake').add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), M(x, y + .3, z, a), '#cfe6ea');
    return y + .3;
  };
  const crowd = (x, z, r, n, t = standing) => {
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.283, q = Math.sqrt(rnd()) * r, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q;
      if (dist(X, Z)[0] > W + 4)
        person(t, X, height(X, Z) + .3, Z, rnd() * 6.283);
    }
  };
  // Three madrasas around a square, and the garden that leads to them.
  {
    const [cx, cz] = REG, y = height(cx, cz) + .35;
    block('blocks', cx, y - 3, cz, 0, 132, 3, 132, '#d9c8a2', 5);
    for (let k = 0; k < 4; k++)
      block('blocks', cx, y - .75 + k * .2 - .5, cz - 66 - 1.6 + k * .4, 0, 80, .7, .5, '#e2d3b0', 4);
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 1; j++)
        block('maj', cx + i * 14, y, cz - 8 + j * 14, 0, 5, .03, 5, '#d8c8a8', 5);
    const madrasa = (x, z, a, w, h, domes, tint) => {
      const T = stone(x, y, z, a);
      T.portal(w, h, 9, tint);
      const n = 4, b = 5;
      for (const q of [-1, 1]) {
        T.arcade(q * (w / 2 + n * b / 2), n, 2, b, 6.6, -2.4);
        T.minaret(q * (w / 2 + n * b + 2.4), -4, 2.3, h * .96);
        T.box('concrete', q * (w / 2 + n * b / 2), 0, -13, n * b, 13.4, 19, '#cdb07c', 4);
        if (domes)
          T.dome(q * (w / 2 + 8), 13.2, -12, 6, '#1c93a2', 5.4, 28);
      }
      T.box('concrete', 0, 0, -16, w, 15, 14, '#cdb07c', 4);
      // The road goes round the square, so the back and the ends are seen as often as the front.
      for (const q of [-1, 1])
        stone(...T.at(q * (w / 2 + n * b), 0, -13), a + q * Math.PI / 2).arcade(0, 4, 2, 4.7, 6.6, .9);
      T.box('blocks', 0, -1.4, -12.4, w + 2 * n * b + 5, 1.52, 27, '#d9c8a2', 5);
      const back = stone(...T.at(0, 0, -23), a + Math.PI);
      back.arcade(0, 12, 2, (w + 2 * n * b) / 12, 6.6, 1.4);
      const rear = stone(...T.at(0, 0, -9), a + Math.PI);
      rear.frieze(0, h * .88, .06, w * .95, h * .085);
      for (const q of [-1, 1])
        rear.frieze(q * w * .44, 15, .06, w * .07, h * .86 - 14.2);
      if (!domes)
        T.dome(-w / 2 - 9, 13.2, -14, 8.6, '#1a8a9c', 6.4, 32);
    };
    madrasa(cx, cz + 46, Math.PI, 24, 32, 0, '#fff');
    madrasa(cx - 46, cz, Math.PI / 2, 23, 34, 0, '#f0e8d8');
    madrasa(cx + 46, cz, -Math.PI / 2, 23, 34, 1, '#fff4dc');
    crowd(cx, cz - 14, 34, 70);
    const ok = (x, z) => x > -78 && x < 188 && z > -158 && z < 30 && inside(x, z) && dist(x, z)[0] > W + 8 && !(Math.abs(x - cx) < 68 && z > cz - 69 && z < cz + 68);
    const way = (x, z) => Math.min(Math.abs(z + 128 + Math.sin(x * .05) * 5), Math.abs(x - cx) < 13 ? 0 : Math.abs(Math.abs(x - cx) - 75));
    slab(mats.mLawn, -78, -160, 190, 30, ok, 4, 4, .07);
    slab(mats.mPave, -78, -160, 190, 30, (x, z) => ok(x, z) && way(x, z) < 3, 2.6, 2.6, .12);
    {
      const yy = basin(cx, -137, 7, 30);
      for (let k = 0; k < 9; k++)
        for (const s of [-1, 1])
          jet(cx + s * 1.7, yy, -150 + k * 3.3, 2.4 + Math.sin(k * .8) * .8, .2);
      jet(cx, yy, -137, 6.5, .4);
    }
    for (const s of [-1, 1])
      for (let k = 0; k < 6; k++)
        props.put('flowers', cx + s * 6.4, height(cx, -140) + .1, -150 + k * 5.4, Math.PI / 2);
    for (let k = 0; k < 300; k++) {
      const x = -76 + rnd() * 262, z = -156 + rnd() * 184;
      if (!ok(x, z) || way(x, z) < 4.5 || Math.abs(x - cx) < 22)
        continue;
      const r = rnd();
      if (r < .4 && !openView(x, z))
        spots.push([x, height(x, z), z, .8 + rnd() * .35, pick([3, 4, 5])]);
      else if (r < .55)
        props.put('flowers', x, height(x, z) + .06, z, rnd() * 3);
      else if (r < .62)
        person(standing, x, height(x, z) + .08, z, rnd() * 6);
    }
    for (let x = -70; x < 180; x += 12) {
      const z = -128 - Math.sin(x * .05) * 5 + 3.6;
      if (ok(x, z) && Math.abs(x - cx) > 12) {
        props.put('lamp', x, height(x, z) + .1, z, 0, .9);
        props.put('bench', x + 4, height(x, z) + .1, z, Math.PI);
        if (rnd() < .6)
          person(sitting, x + 4, height(x, z) + .08, z, Math.PI);
      }
    }
  }
  // The great mosque east of the road.
  {
    const [x, z] = MOSQUE, y = height(x, z) + .3, T = stone(x, y, z, -Math.PI / 2);
    slab(mats.mPave, x - 46, z - 58, x + 4, z + 58, (X, Z) => dist(X, Z)[0] > W + 9.4, 2.6, 4, .14);
    T.portal(30, 38, 11);
    for (const q of [-1, 1]) {
      T.arcade(q * 28, 5, 1, 5.2, 9, -3);
      T.minaret(q * 19.5, -5, 3, 46, 1);
      T.minaret(q * 44, -4, 1.9, 24, 1);
      T.box('concrete', q * 41, 0, -36, 3, 9, 64, '#cdb07c', 4);
      T.dome(q * 26, 8, -46, 8, '#1c93a2', 8, 28);
      T.box('concrete', q * 26, 0, -46, 20, 9, 20, '#cdb07c', 4);
    }
    T.box('concrete', 0, 0, -50, 30, 22, 28, '#d6bb88', 4);
    T.dome(0, 21, -50, 14, '#178fa0', 13, 40);
    for (const q of [-1, 1]) {
      const [a, , b] = T.at(q * 21, 0, 22), yy = basin(a, b, 9, 9);
      jet(a, yy, b, 5, .35);
      for (let k = 0; k < 8; k++)
        jet(a + Math.cos(k * .785) * 3, yy, b + Math.sin(k * .785) * 3, 1.8, .16);
      for (let k = 0; k < 4; k++) {
        const [c, , d] = T.at(q * (34 + (k % 2) * 8), 0, 12 + (k >> 1) * 12);
        spots.push([c, height(c, d), d, .8, 4]);
      }
    }
    const [a, , b] = T.at(0, 0, 14);
    crowd(a, b, 16, 26);
  }
  // A mausoleum on the axis of the boulevard: a ribbed dome on a high drum between two minarets, an avenue of poplars before it.
  {
    const [x, z] = TOMB, T = stone(x, height(x, z) + .5, z, -Math.PI / 2);
    const ok = (X, Z) => dist(X, Z)[0] > W + 9.4 && !inside(X, Z);
    slab(mats.mLawn, 206, -214, 382, -104, ok, 4, 5, .07);
    slab(mats.mPave, 206, -214, 382, -104, (X, Z) => ok(X, Z) && (Math.abs(Z - z) < 8 || Math.abs(X - x) < 28 && Math.abs(Z - z) < 34), 2.6, 4, .12);
    T.box('blocks', 0, -1.2, -12, 66, 1.2, 46, '#d9c8a2', 5);
    T.portal(21, 27, 7);
    T.box('banna', 0, 0, -21, 27, 18, 27, '#f4ecdc', 4);
    T.box('concrete', 0, 18, -21, 28, .6, 28, WARM);
    T.dome(0, 18.4, -21, 11, '#2aa3b8', 13, 36);
    for (const q of [-1, 1]) {
      T.arcade(q * 18, 3, 2, 5, 6.4, -3);
      T.box('concrete', q * 18, 0, -14, 15, 13, 18, '#cdb07c', 4);
      T.dome(q * 19, 13, -14, 4.6, '#1c93a2', 4, 20);
      T.minaret(q * 29, -4, 2.3, 38, 1);
      for (let k = 0; k < 5; k++) {
        const [a, , b] = T.at(q * 13, 0, 26 + k * 13);
        if (dist(a, b)[0] > W + 12)
          spots.push([a, height(a, b), b, .5, 4]);
        const [c, , d] = T.at(q * 9.5, 0, 20 + k * 13);
        if (dist(c, d)[0] > W + 12)
          props.put('flowers', c, height(c, d) + .1, d, 0);
      }
    }
    const [a, , b] = T.at(0, 0, 16);
    crowd(a, b, 18, 24);
  }
  // Mosques of the lanes: their domes and minarets rise over the houses where the road turns.
  HIGH.forEach(([x, z, X, Z], k) => {
    const T = stone(x, height(x, z) + .2, z, Math.atan2(X - x, Z - z));
    T.box('blocks', 0, -1, -4, 34, 1.1, 32, SAND, 4);
    T.box('banna', 0, 0, -11, 19, 9, 17, ['#fff', '#f1e6d0', '#e9f2f0'][k], 4);
    T.box('concrete', 0, 9, -11, 19.6, .5, 17.6, WARM);
    T.portal(11, 14, 3.4);
    T.dome(0, 9.4, -11, 7, ['#1c93a2', '#2aa3b8', '#1f7fa8'][k], 6, 24);
    for (const q of [-1, 1])
      T.arcade(q * 9.6, 2, 1, 4, 6.6, -2.4);
    if (k)
      T.minaret(-16, -4, 2, 25, 1);
    else
      T.minaret(-19, -4, 3.8, 40, 1);
  });
  // The covered bazaar: one great dome in a ring of small ones, open arches all round, stalls before it.
  {
    const [x, z] = HALL, y = height(x, z) + .2, n = 14, R = 27;
    bt('blocks').add(new THREE.CylinderGeometry(R + 6, R + 7, 1.4, 48), M(x, y - .55, z), '#d9c8a2');
    for (let k = 0; k < n; k++) {
      const a = k / n * 6.2832, T = stone(x + Math.sin(a) * R, y, z + Math.cos(a) * R, a), b = 2 * R * Math.tan(Math.PI / n) + .3;
      T.cut('concrete', archShape(b, 9.5, b * .34, 4.4, 7.6), 0, 0, -1.4, 1.4, SAND, 4);
      T.box('maj', 0, 8.3, .05, b, 1.1, .12, '#fff', 3);
      if (k % 2)
        stone(x + Math.sin(a) * (R - 6), y + 9.4, z + Math.cos(a) * (R - 6), a).dome(0, 0, 0, 4.2, '#1c93a2', 1.6, 18);
      props.put(pick(['melons', 'spice', 'bread']), x + Math.sin(a) * (R - 5), y + .15, z + Math.cos(a) * (R - 5), a);
    }
    bt('concrete').add(new THREE.CylinderGeometry(15, R - .6, 3.4, 42, 1), M(x, y + 11, z), '#d8c090');
    stone(x, y + 12, z, 0).dome(0, 0, 0, 14, '#1a8fa0', 5, 36);
    slab(mats.mPave, 130, 150, 270, 280, (X, Z) => dist(X, Z)[0] > W + 8.6 && dist(X, Z)[0] < 75 && !inside(X, Z) && Math.hypot(X - x, Z - z) < 74, 2.6, 4, .13);
    for (let u = P.bazaar[0] + 6; u < P.bazaar[0] + wrap(P.bazaar[1] - P.bazaar[0]) - 4; u += 5)
      for (const d of [12, 21])
        if (rnd() < .82) {
          const p = pos(u, -(W + d));
          if (Math.hypot(p.x - x, p.z - z) < R + 4)
            continue;
          props.put(pick(['melons', 'melons', 'bread', 'spice', 'rugs']), p.x, height(p.x, p.z) + .14, p.z, E.facing(p, -1) + (d > 15 ? Math.PI : 0));
        }
    crowd(x - 26, z - 26, 26, 70);
  }
  // Mausoleums side by side, each with its own tiles.
  {
    const len = wrap(P.tombs[1] - P.tombs[0]);
    for (let u = 13, k = 0; u < len - 8; u += 21, k++) {
      const p = pos(P.tombs[0] + u, -(W + 24));
      const w = 10 + (k * 7 % 4);
      const h = 13 + (k * 5 % 5);
      const T = stone(p.x, height(p.x, p.z) + .25, p.z, E.facing(p, -1));
      T.portal(w, h, 5, ['#fff', '#cfe6f2', '#f6e8d0', '#d8f0ee'][k % 4]);
      T.box('banna', 0, 0, -11, w * .96, h * .72, 11, '#f0e4c8', 5);
      T.dome(0, h * .72, -11, w * .38, ['#1c93a2', '#1f63a8', '#1a8f96'][k % 3], w * .3, 20);
      const q = pos(P.tombs[0] + u + 10.5, -(W + 20));
      spots.push([q.x, height(q.x, q.z), q.z, .7 + rnd() * .3, pick([3, 5])]);
      for (let i = 0; i < 2; i++) {
        const [a, , b] = T.at((rnd() - .5) * 8, 0, 4 + rnd() * 5);
        person(standing, a, height(a, b) + .2, b, rnd() * 6);
      }
    }
    slab(mats.mPave, -405, -110, -335, 105, (x, z) => {
      const d = dist(x, z)[0];
      return d > W + 9.4 && d < W + 27;
    }, 2.6, 4, .12);
  }
  // The teahouse and its pond under old trees.
  {
    const [x, z] = POND;
    const y = height(x, z);
    const ok = (X, Z) => X > -318 && X < -212 && Z > -76 && Z < 60 && inside(X, Z) && dist(X, Z)[0] > W + 9;
    slab(mats.mLawn, -320, -78, -210, 62, ok, 4, 4, .07);
    slab(mats.mPave, -320, -78, -210, 62, (X, Z) => ok(X, Z) && (Math.abs(X - x) < 24 && Math.abs(Z - z) < 19 || Math.abs(Z - z) < 4), 2.6, 3, .13);
    const yy = basin(x, z, 30, 22);
    for (let k = 0; k < 12; k++)
      jet(x + Math.cos(k * .524) * 5, yy, z + Math.sin(k * .524) * 5, 2.2, .18);
    jet(x, yy, z, 4.6, .32);
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * 6.2832, X = x + Math.cos(a) * 20.5, Z = z + Math.sin(a) * 16;
      if (k % 7 !== 0) {
        props.put('tapchan', X, y + .14, Z, -a + Math.PI / 2, 1.05);
        for (const o of [-.9, .9])
          if (rnd() < .6)
            person(sitting, X + Math.sin(-a) * o, y + .3, Z + Math.cos(-a) * o, rnd() * 6);
      }
      spots.push([x + Math.cos(a + .2) * 26, y, z + Math.sin(a + .2) * 21, .9 + rnd() * .35, pick([4, 5])]);
    }
    const T = stone(-232, y + .1, z, -Math.PI / 2);
    T.box('blocks', 0, 0, -4, 40, .9, 20, '#d9c8a2', 4);
    T.box('concrete', 0, .9, -9, 36, 6, 9, '#efe2c8', 4);
    for (let k = -4; k < 5; k++) {
      bt('wood').add(lathe([[.26, 0], [.28, .5], [.14, .6], [.22, 1.4], [.17, 4.4], [.24, 4.6], [.5, 5.4], [.6, 5.8]], 12), T.m(k * 4.2, .9, 3), '#7a4e2c');
      if (k < 4) {
        T.cut('maj', archShape(3, 5, 1, 2.4, 3.7, .02), (k + .5) * 4.2, .9, -4.5, .15, '#fff', 3);
        bt('carved').add(new THREE.PlaneGeometry(1.9, 3.2).translate(0, 1.6, 0), T.m((k + .5) * 4.2, .9, -4.44), '#fff');
        bt('lattice').add(new THREE.PlaneGeometry(4, 1), T.m((k + .5) * 4.2, 1.4, 3), '#7a4e2c');
      }
    }
    T.box('wood', 0, 6.7, -3, 42, .5, 17, '#6a4426');
    T.box('maj', 0, 7.2, 5.4, 41, .8, .3, '#fff', 3);
    T.box('wood', 0, 7.2, -4, 30, 3, 8, '#7a4e2c');
    T.dome(0, 10, -5, 4.4, '#1c93a2', 2, 20);
  }
  for (let k = 0; k < 130; k++) {
    const x = -318 + rnd() * 106, z = -76 + rnd() * 134;
    if (inside(x, z) && dist(x, z)[0] > W + 11 && (Math.abs(x + 262) > 46 || Math.abs(z + 8) > 26) && !spots.some(t => Math.hypot(t[0] - x, t[2] - z) < 7))
      spots.push([x, height(x, z), z, .7 + rnd() * .45, pick([3, 4, 5])]);
  }
  {
    const p = gate(E), T = stone(p.x, p.y, p.z, p.a + Math.PI), o = W + .5;
    T.cut('banna', archShape(2 * o + 9, 23, o, 8, 17.5), 0, 0, -3, 6, '#fff', 4);
    for (const s of [-1, 1])
      T.minaret(s * (o + 5.4), 0, 1.9, 25, 1);
    for (const turn of [0, Math.PI]) {
      const F = stone(p.x, p.y, p.z, p.a + turn);
      F.cut('maj', overArch(o, 8, 17.5, o + .3, 19.8), 0, 0, 3, .16, '#fff', 4.2);
      F.cord(o, 8, 17.5, 3.16, .26);
      F.frieze(0, 20.2, 3.1, 2 * o + 8.6, 2.2);
      for (const s of [-1, 1]) {
        F.frieze(s * (o + 1.3), .6, 3.06, 1.5, 19.2);
        F.box('maj', s * (o + 3.1), .6, 3, 1.3, 19.2, .12, '#fff', 2.6);
      }
    }
    for (let k = -7; k < 8; k++)
      T.box('concrete', k * 2.6, 23, 0, 1.4, 1.2, 5.6, WARM);
  }
  // Little flags across the clay lanes.
  for (const j of E.lanes)
    if (E.kindAt(j.u, j.s) !== 'blvd')
      for (let s0 = j.F + 5; s0 < Math.min(j.end, j.F + 60); s0 += 14) {
        const [x, z] = j.q(s0), y = j.y(s0) + 5, n = 14;
        for (let k = 0; k < n; k++) {
          const t = (k + .5) / n * 2 - 1, X = x + j.p.tx * j.hw * t, Z = z + j.p.tz * j.hw * t, Y = y - (1 - t * t) * .7;
          bt('cloth').add(BOX, M(X, Y - .3, Z, j.p.a, .02, .32, .24), ['#1c93a2', '#c23a2a', '#e8b23a', '#f1ead6'][k % 4]);
        }
      }
  {
    const g = new THREE.CylinderGeometry(.28, 1, 1, 8, 1, true).translate(0, .5, 0);
    const m = new THREE.InstancedMesh(g, M2.jet, jets.length);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    m.frustumCulled = false;
    scene.add(m);
    moving.push(t => {
      jets.forEach(([x, y, z, h, r, o], i) => m.setMatrixAt(i, M(x, y, z, o, r, h * (.82 + .18 * Math.sin(t * 2.1 + o)), r)));
      m.instanceMatrix.needsUpdate = true;
    });
  }
  return t => { for (const f of moving)
    f(t); };
}
