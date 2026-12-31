import * as THREE from 'three';
import { seeded } from './kit.js';
import { tex } from './assets.js';
import { spot } from '../shared/surface.js';
import { Pile } from './pile.js';
import { MESH, ad, face, paintTrackside, small } from './trackart.js';

// What stops a car. Its face stands at tr.wall, where the physics stops the body. Frames here: x is the reading direction seen from the road,
// y up, z towards the road with 0 at the wall; profiles are lists of [z, y].
const PART = 250; // metres of road per mesh
const BASE = 1, ALT = 2, TYRES = 3, TANKS = 4;
const grey = v => [v, v, v];
const tone = (hex, k = 1) => {
  const c = new THREE.Color(hex);
  return [c.r * k, c.g * k, c.b * k];
};
const L = {
  stone: { c: grey(1), r: .88 }, steel: { c: grey(1), r: .42, m: .75 }, rust: { c: grey(1), r: .82, m: .2 }, wood: { c: grey(1), r: .92 },
  wire: { c: grey(1), r: .5, m: .5 }, cloth: { c: grey(1), r: .62 }, board: { c: grey(1), r: .45, g: .05 }, rubber: { c: grey(.62), r: .93 },
  dark: { c: grey(1), r: .6 }, glass: { c: grey(1), r: .3 },
};

// face: parts of the profile [z0, y0, z1, y1, v0, v1], v in metres of the picture, which is a metre high. sheet: where a banner hangs on it.
const lay = points => {
  let v = 0;
  return points.slice(1).map((q, i) => {
    const p = points[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), from = v;
    v = Math.min(1, v + (p[1] < 0 ? Math.max(0, l + p[1]) : l));
    return [...p, ...q, from, v];
  });
};
const JERSEY = lay([[0, -.14], [0, .08], [-.17, .32], [-.22, .84], [-.25, .88], [-.42, .88]]);
const SMOOTH = lay([[0, -.14], [0, .10], [-.13, .32], [-.19, .92], [-.22, .95], [-.40, .95]]);
const BEAM = [[-.10, .44], [-.02, .49], [-.02, .55], [-.085, .60], [-.085, .64], [-.02, .69], [-.02, .75], [-.10, .80]]
  .flatMap((p, i, a) => i < 7 ? [[...p, ...a[i + 1], i / 7, (i + 1) / 7]] : []);
const SHEET = { newyork: [-.155, .34, -.208, .82], dubai: [-.125, .36, -.178, .88], paris: [-.17, .46, -.17, 1.02], rio: [.012, .18, .012, .68] };

// The wall line of one side: places per node, metres walked along it.
function line(tr, side) {
  const { N } = tr, p = new Float64Array(N * 3 + 3), into = new Float64Array(N * 2 + 2), arc = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const q = spot(tr, i % N, side * tr.wall, true);
    p.set([q.x, q.y, q.z], i * 3);
    into.set([side * q.tz, -side * q.tx], i * 2);
    if (i)
      arc[i] = arc[i - 1] + Math.hypot(q.x - p[i * 3 - 3], q.z - p[i * 3 - 1]);
  }
  const k = Math.round(arc[N] / 16) * 16 / arc[N];
  for (let i = 0; i <= N; i++)
    arc[i] *= k;
  const at = m => {
    let a = 0, b = N;
    while (b - a > 1) {
      const c = a + b >> 1;
      if (arc[c] > m)
        b = c;
      else
        a = c;
    }
    const f = Math.min(1, Math.max(0, (m - arc[a]) / (arc[b] - arc[a])));
    return [0, 1, 2].map(j => p[a * 3 + j] + (p[b * 3 + j] - p[a * 3 + j]) * f);
  };
  // Frame of a straight piece between two places on this line.
  const frame = (m0, m1) => {
    const a = at(m0), b = at(m1), s = side > 0 ? -1 : 1, x = [0, 1, 2].map(j => (b[j] - a[j]) * s), l = Math.hypot(...x);
    x.forEach((v, j) => x[j] = v / l);
    const h = Math.hypot(x[0], x[2]), y = [-x[0] * x[1] / h, h, -x[2] * x[1] / h];
    return { o: a.map((v, j) => (v + b[j]) / 2), x, y, z: [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l };
  };
  return { side, p, into, arc, frame };
}

function build({ tr, id, low, race, tools }) {
  const { N, ds } = tr, parts = Math.max(1, Math.round(tr.len / PART));
  const [piles, nets] = [0, 1].map(() => Array.from({ length: parts }, () => new Pile()));
  const rnd = seeded(N * 3 + 1);
  const pileAt = (i, list = piles) => list[Math.min(parts - 1, Math.floor(i / N * parts))];
  const FACE = [face(0), face(1), face(2)];
  const cell = Object.fromEntries(['steel', 'rust', 'wood', 'rubber', 'plastic', 'paint', 'stone', 'dark'].map(n => [n, small(n)]));
  const lines = [line(tr, -1), line(tr, 1)];
  // Pulls a profile along nodes a..b. row: where the picture lies, per: metres of road for its whole width, 0 = the row repeats every node.
  // forward: arrows point where the road goes.
  const sweep = (l, a, b, profile, row, per, look, { forward = false, lift = 0, shade } = {}) => {
    const list = row === MESH ? nets : piles;
    const { side, p, into, arc } = l, dir = side > 0 && !forward ? -1 : 1;
    for (let i = a; i < b; i++) {
      const pile = pileAt(i, list), i0 = side > 0 ? i + 1 : i, i1 = side > 0 ? i : i + 1;
      const u0 = per ? dir * arc[i0] / per : row[0], u1 = per ? dir * arc[i1] / per : row[0] + row[2];
      for (const [z0, y0, z1, y1, v0, v1] of profile) {
        const dy = y1 - y0, dz = z1 - z0, h = Math.hypot(dy, dz), at = pile.n;
        for (const [j, z, y, u, v] of [[i0, z0, y0, u0, v0], [i1, z0, y0, u1, v0], [i1, z1, y1, u1, v1], [i0, z1, y1, u0, v1]]) {
          const ix = into[j * 2], iz = into[j * 2 + 1], dark = shade ? shade(y) : dy > .01 ? .52 + .48 * Math.min(1, Math.max(0, y) / .4) : 1;
          pile.vertex(p[j * 3] + ix * z, p[j * 3 + 1] + y + lift, p[j * 3 + 2] + iz * z, ix * dy / h, -dz / h, iz * dy / h, u, row[1] + row[3] * v, look, dark);
        }
        pile.ix.push(at, at + 1, at + 2, at, at + 2, at + 3);
      }
    }
  };
  const ends = (l, a, b, profile, cap, look) => {
    const pts = [...profile.map(q => [q[0], q[1]]), profile.at(-1).slice(2, 4), [profile.at(-1)[2], profile[0][1]]];
    for (const [i, j, x] of [[a, a + 1, -1], [b, b - 1, 1]]) {
      const f = l.frame(l.arc[Math.min(i, j)], l.arc[Math.max(i, j)]), s = (l.side > 0 ? -1 : 1) * x;
      pileAt(Math.min(i, N - 1)).cap(f, s * f.l / 2, pts, cap, look, s);
    }
  };
  // Pieces of about `step` metres between nodes a and b: f(pile, frame, half length, number, arc of the middle).
  const pieces = (l, a, b, step, f, gap = 0) => {
    const m0 = l.arc[a], m1 = l.arc[b], n = Math.max(1, Math.round((m1 - m0) / step)), s = (m1 - m0) / n;
    for (let k = 0; k < n; k++) {
      const m = m0 + (k + .5) * s, fr = l.frame(m - s / 2, m + s / 2);
      f(pileAt(a + (k + .5) / n * (b - a)), fr, fr.l / 2 - gap / 2, k, m);
    }
  };
  const marks = (l, a, b, step, f) => pieces(l, a, b, step, f);
  const post = (pile, f, x, w, y0, y1, z0, z1, c, look) => pile.box(f, [x - w / 2, x + w / 2], [y0, y1], [z0, z1], c, look, 'flrt', .6);
  const beam = (l, a, b, row, look, every, wood, down) => {
    sweep(l, a, b, BEAM, row, 8, look, { shade: () => 1 });
    marks(l, a, b, every, (pile, f, h, k) => {
      if (wood)
        post(pile, f, 0, .17, down, .90, -.30, -.12, cell.wood, L.wood);
      else
        post(pile, f, 0, .09, down, .82, -.24, -.10, cell.steel, L.steel);
      if (k % 4 === 0)
        pile.box(f, [-.05, .05], [.80, .90], [-.13, -.10], cell.paint, { c: tone(wood ? '#ffb020' : '#ffffff'), r: .3, g: tools.night ? 1.6 : .5 }, 'flr');
    });
  };
  const jersey = (l, a, b, profile, step, look, pick) => pieces(l, a, b, step, (pile, f, h, k) => {
    const [row, half] = pick(k), t = .86 + rnd() * .24, tint = { ...look, c: look.c.map(v => v * t) };
    const turn = (rnd() - .5) * .016, z = (rnd() - .5) * .03, c = Math.cos(turn), s = Math.sin(turn);
    const g = { ...f, o: f.o.map((v, j) => v + f.z[j] * (z - .015)), x: f.x.map((v, j) => v * c + f.z[j] * s), z: f.z.map((v, j) => v * c - f.x[j] * s) };
    for (const [z0, y0, z1, y1, v0, v1] of profile)
      pile.quad(g, [[-h, y0, z0], [h, y0, z0], [h, y1, z1], [-h, y1, z1]], [half * .5, row[1] + row[3] * v0, half * .5 + .5, row[1] + row[3] * v1], tint,
        [y0, y0, y1, y1].map(y => y1 > y0 ? .52 + .48 * Math.min(1, Math.max(0, y) / .4) : 1));
    const pts = [...profile.map(q => [q[0], q[1]]), profile.at(-1).slice(2, 4), [profile.at(-1)[2], profile[0][1]]];
    pile.cap(g, h, pts, cell.stone, tint, 1);
    pile.cap(g, -h, pts, cell.stone, tint, -1);
    if (!low && step > 3) {
      pile.box(f, [h - .15, h + .16], [.47, .60], [-.22, -.165], cell.rust, L.rust, 'flrt');
      if (k % 2)
        pile.box(f, [-.05, .05], [.88, .96], [-.33, -.28], cell.paint, { c: tone('#ffb020'), r: .3, g: .5 }, 'flrt');
    }
  }, .035);
  const fence = (l, a, b, y0, rows, z, every = 6) => {
    if (low)
      return;
    sweep(l, a, b, Array.from({ length: rows }, (_, r) => [z, y0 + r, z, y0 + r + 1, 0, 1]), MESH, 16, L.wire, { shade: () => 1 });
    for (const y of [y0 + rows - .02, y0 + .02])
      sweep(l, a, b, [[z + .03, y - .025, z + .03, y + .025, .2, .3], [z + .03, y + .025, z - .03, y + .025, .3, .4]], cell.steel, 0, L.steel, { shade: () => 1 });
    marks(l, a, b, every, (pile, f) => post(pile, f, 0, .06, y0 - .3, y0 + rows, z - .06, z, cell.steel, L.steel));
  };

  const STYLE = {
    newyork: {
      [BASE]: (l, a, b) => jersey(l, a, b, JERSEY, 4, L.stone, () => [FACE[rnd() < .58 ? 0 : 1], rnd() < .62 ? 0 : 1]),
    },
    paris: {
      [BASE]: (l, a, b) => {
        const low0 = lay([[0, -.14], [0, .36], [-.04, .40], [-.40, .40]]);
        sweep(l, a, b, low0, FACE[0], 8, L.stone);
        ends(l, a, b, low0, cell.stone, L.stone);
        sweep(l, a, b, [[-.2, .42, -.2, 1.06, .1, .74]], MESH, 16, { ...L.wire, c: grey(1.1) }, { shade: () => 1 });
        for (const y of [1.06, .50])
          sweep(l, a, b, [[-.175, y - .025, -.175, y + .025, .2, .3], [-.175, y + .025, -.225, y + .025, .3, .4]], cell.steel, 0, L.steel, { shade: () => 1 });
        marks(l, a, b, 2, (pile, f) => post(pile, f, 0, .055, .38, 1.09, -.23, -.17, cell.steel, L.steel));
      },
      [ALT]: (l, a, b) => pieces(l, a, b, 1.7, (pile, f, h) => {
        const t = { ...L.stone, c: grey(.86 + rnd() * .24) }, u = rnd(), row = FACE[1], w = .58, e = .04;
        const q = (p, v0, v1, u1 = w * 2 / 8) => pile.quad(f, p, [u, row[1] + row[3] * v0, u + u1, row[1] + row[3] * v1], t, [.55, .55, 1, 1]);
        q([[-w, -.12, 0], [w, -.12, 0], [w, .74, 0], [-w, .74, 0]], 0, .84);
        q([[-w, .74, 0], [w, .74, 0], [w - e, .78, -e], [-w + e, .78, -e]], .84, .9);
        pile.quad(f, [[-w + e, .78, -e], [w - e, .78, -e], [w - e, .78, -.5], [-w + e, .78, -.5]], [u, row[1] + row[3] * .5, u + .14, row[1] + row[3] * .95], t);
        for (const s of [-1, 1])
          q([[s * w, -.12, s < 0 ? -.5 : 0], [s * w, -.12, s < 0 ? 0 : -.5], [s * w, .74, s < 0 ? 0 : -.5], [s * w, .74, s < 0 ? -.5 : 0]], 0, .84, .06);
        pile.box(f, [w - .02, 2 * h - w + .02], [.42, .49], [-.28, -.21], cell.steel, L.steel, 'ftd');
      }),
    },
    samarkand: {
      [BASE]: (l, a, b) => parapet(l, a, b, FACE[0]), [ALT]: (l, a, b) => parapet(l, a, b, FACE[1]),
    },
    dubai: {
      [BASE]: (l, a, b) => {
        sweep(l, a, b, SMOOTH, FACE[0], 8, L.stone);
        ends(l, a, b, SMOOTH, cell.stone, { ...L.stone, c: grey(1.5) });
      },
      [ALT]: (l, a, b) => {
        sweep(l, a, b, SMOOTH, FACE[1], 8, L.stone);
        ends(l, a, b, SMOOTH, cell.stone, { ...L.stone, c: grey(1.5) });
      },
    },
    tokyo: {
      [BASE]: (l, a, b) => {
        sweep(l, a, b, lay([[0, -.12], [0, .10], [-.16, .24], [-.20, .83], [-.22, .86], [-.38, .86], [-.45, .26]]), FACE[0], 8, L.stone);
        sweep(l, a, b, [[-.45, .26, -.58, .08, .2, .4], [-.58, .08, -.58, -1.7, 1, 0]], FACE[0], 8, L.stone, { shade: () => .7 });
        sweep(l, a, b, BEAM.map(([z0, y0, z1, y1, v0, v1]) => [z0, y0 - .02, z1, y1 - .02, v0, v1]), FACE[1], 8, { ...L.steel, m: .35 }, { shade: () => 1 });
        marks(l, a, b, 2, (pile, f, h, k) => {
          pile.box(f, [-.06, .06], [.52, .68], [-.20, -.08], cell.steel, L.steel, 'lrt');
          const c = k % 4 ? '#ff7a1c' : '#eaf4ff';
          if (k % 2 === 0)
            pile.box(f, [-.055, .055], [.78, .87], [-.11, -.08], cell.paint, { c: tone(c), r: .3, g: 2.2 }, 'flr');
        });
      },
    },
    alps: {
      [BASE]: (l, a, b) => {
        beam(l, a, b, FACE[0], L.steel, 2.5, false, -1.1);
        marks(l, a, b, 25, (pile, f) => {
          for (let k = 0; k < 6; k++)
            pile.box(f, [-.035, .035], [k * .42 - .4, k * .42 + .02], [-.42, -.35], cell.paint, { c: tone(k % 2 ? '#1a1a1a' : '#f0681c'), r: .6 }, 'flrb');
        });
      },
      [ALT]: (l, a, b) => {
        const wall = lay([[0, -.5], [0, .66], [-.5, .66]]);
        sweep(l, a, b, wall, FACE[1], 8, L.stone);
        ends(l, a, b, wall, cell.stone, L.stone);
        pieces(l, a, b, 1.1, (pile, f, h) => {
          const t = { ...L.stone, c: grey(.75 + rnd() * .35) }, up = .77 + rnd() * .03, z = .02 + rnd() * .03, w = h - .006 - rnd() * .008;
          pile.box(f, [-w, w], [.63, up], [-.54, z], cell.stone, t, 'flrt', .75);
        });
      },
    },
    monument: {
      [BASE]: (l, a, b) => beam(l, a, b, FACE[0], { ...L.rust, m: .35, r: .7 }, 2.5, true, -.8),
      [ALT]: (l, a, b) => {
        marks(l, a, b, 2.5, (pile, f, h, k) => {
          const lean = (rnd() - .5) * .05, g = { ...f, y: f.y.map((v, j) => v + f.x[j] * lean) };
          post(pile, g, 0, .19, -.8, .96 + rnd() * .06, -.22, -.03, cell.wood, { ...L.wood, c: grey(.8 + rnd() * .35) });
          if (k % 3 === 0)
            pile.box(g, [-.04, .04], [.80, .90], [-.03, -.01], cell.paint, { c: tone('#ffb020'), r: .3, g: .5 }, 'f');
        });
        for (const y of [.36, .60, .84])
          sweep(l, a, b, [[-.03, y - .018, .005, y, .2, .3], [.005, y, -.03, y + .018, .3, .4]], cell.steel, 0, { ...L.steel, c: grey(.7) }, { shade: () => 1 });
      },
    },
    rio: {
      [BASE]: (l, a, b) => sill(l, a, b, FACE[0]), [ALT]: (l, a, b) => sill(l, a, b, FACE[1]),
    },
  };
  const parapet = (l, a, b, row) => {
    const p = lay([[0, -.14], [0, .10], [-.04, .12], [-.04, .72]]);
    const top = [[-.04, .72, .02, .72, .2, .24], [.02, .72, .02, .81, .3, .42], [.02, .81, -.02, .85, .42, .48], [-.02, .85, -.42, .85, .5, .9]];
    sweep(l, a, b, p, row, 8, L.stone);
    sweep(l, a, b, top, cell.stone, 0, { ...L.stone, c: grey(1.08) }, { shade: y => y < .73 ? .55 : 1 });
    ends(l, a, b, [[0, -.14, 0, .85, 0, 1], [0, .85, -.42, .85, 0, 1]], cell.stone, L.stone);
    marks(l, a, b, 6, (pile, f) => {
      const t = { ...L.stone, c: grey(.95 + rnd() * .15) };
      pile.box(f, [-.23, .23], [-.14, .96], [-.44, .035], cell.stone, t, 'flrt', .55);
      pile.box(f, [-.28, .28], [.96, 1.05], [-.49, .07], cell.stone, t, 'flrtd', .7);
      const [, v, , h] = FACE[0];
      pile.quad(f, [[-.13, .42, .04], [.13, .42, .04], [.13, .68, .04], [-.13, .68, .04]], [0, v + h * .485, .0312, v + h * .83], L.glass);
    });
  };
  const sill = (l, a, b, row) => {
    sweep(l, a, b, lay([[0, -.14], [0, .74]]), row, 8, { ...L.stone, r: .7 });
    sweep(l, a, b, [[0, .74, .03, .74, .2, .22], [.03, .74, .03, .82, .3, .4], [.03, .82, -.36, .82, .4, .8]], cell.stone, 0, { ...L.stone, c: grey(1.15) }, { shade: y => y < .75 ? .6 : 1 });
    ends(l, a, b, [[0, -.14, 0, .82, 0, 1], [0, .82, -.36, .82, 0, 1]], cell.stone, L.stone);
  };

  // Four tyres on top of each other, only the half that can be seen; the last one is painted.
  const RING = [[.24, 0], [.305, .04], [.325, .112], [.305, .185], [.24, .225]], paint = tools.kerb;
  const stack = (pile, f, x, z, high, seg, top, d) => {
    for (let k = 0; k < high; k++) {
      const painted = k === high - 1, c = painted ? { c: top, r: .8 } : { c: L.rubber.c.map(v => v * (.8 + d[k] * .5)), r: .93 };
      const ox = x + (d[k] - .5) * .04, oz = z + (d[(k + 1) % 4] - .5) * .04, [u, v, w, h] = painted ? cell.plastic : cell.rubber;
      for (let s = 0; s < seg; s++) {
        const a0 = Math.PI * s / seg, a1 = Math.PI * (s + 1) / seg;
        for (let j = 0; j < 4; j++) {
          const [r0, y0] = RING[j], [r1, y1] = RING[j + 1], P = (r, a, y) => [ox - Math.cos(a) * r, k * .226 + y, oz + Math.sin(a) * r], up = (j - 1.5) * .55, n = a => [-Math.cos(a), up, Math.sin(a)];
          const dim = j === 0 ? .5 : j === 3 ? .85 : 1;
          pile.quad(f, [P(r0, a0, y0), P(r0, a1, y0), P(r1, a1, y1), P(r1, a0, y1)], [u + w * s / seg, v + h * j / 4, u + w * (s + 1) / seg, v + h * (j + 1) / 4], c, [dim * .7, dim * .7, dim, dim], [n(a0), n(a1), n(a1), n(a0)]);
        }
      }
    }
    const y = high * .226 - .002, [u, v, w, h] = cell.paint, n = seg + 2;
    for (let s = 0; s < n; s++) {
      const a0 = 2 * Math.PI * s / n, a1 = 2 * Math.PI * (s + 1) / n, P = (r, a, dy = 0) => [x - Math.cos(a) * r, y + dy, z + Math.sin(a) * r];
      pile.quad(f, [P(.24, a0), P(.24, a1), P(.15, a1), P(.15, a0)], [u, v, u + w * .2, v + h * .1], { c: top, r: .85 });
      pile.quad(f, [P(.15, a0), P(.15, a1), P(.15, a1, -.2), P(.15, a0, -.2)], [u, v, u + w * .2, v + h * .1], { c: grey(.12), r: .95 });
    }
  };
  const tyres = (l, a, b) => {
    pieces(l, a, b, .66, (pile, f, h, k) => {
      const d = [rnd(), rnd(), rnd(), rnd()], c = tone(paint[Math.floor(k / 4) % 2], .8);
      stack(pile, f, 0, -.33, 4, low ? 4 : 7, c, d);
      stack(pile, f, h, -.88, 4, low ? 2 : 4, c, d);
    });
    // Two straps hold them together.
    for (const y of [.33, .56])
      sweep(l, a, b, [[.012, y - .03, .012, y + .03, .3, .6]], cell.dark, 0, { ...L.cloth, c: grey(1.6) }, { shade: () => 1 });
  };
  const tanks = (l, a, b) => pieces(l, a, b, 1.55, (pile, f, h, k) => {
    const look = { c: k % 2 ? tone('#c4240f', 1.15) : tone('#f4f2ec'), r: .42 }, [u, v, w, vh] = cell.plastic, x = h - .02;
    const turn = (rnd() - .5) * .05, g = { ...f, x: f.x.map((q, j) => q + f.z[j] * turn) };
    const P = [[0, -.02], [0, .30], [-.10, .38], [-.12, .80], [-.17, .86], [-.36, .86]];
    for (let j = 0; j < 5; j++)
      pile.quad(g, [[-x, P[j][1], P[j][0]], [x, P[j][1], P[j][0]], [x, P[j + 1][1], P[j + 1][0]], [-x, P[j + 1][1], P[j + 1][0]]],
        [u, v + vh * j / 5, u + w, v + vh * (j + 1) / 5], look, j ? [1, 1, 1, 1] : [.6, .6, 1, 1]);
    const pts = [...P, [-.5, .80], [-.52, -.02]];
    pile.cap(g, x, pts, cell.plastic, look, 1);
    pile.cap(g, -x, pts, cell.plastic, look, -1);
    pile.box(g, [-.09, .09], [.86, .91], [-.33, -.19], cell.dark, L.dark, 'flrt');
  });
  const chevrons = (l, a, b, z, y) => {
    sweep(l, a, b, [[z, y, z, y + 1, 0, 1]], FACE[2], 8, { ...L.board, g: tools.night ? .55 : .05 }, { forward: true, shade: () => 1 });
    sweep(l, a, b, [[z - .05, y + 1, z - .05, y, 0, 1], [z, y + 1, z - .05, y + 1, 0, .1]], cell.dark, 0, L.dark, { shade: () => 1 });
    marks(l, a, b, 3, (pile, f) => post(pile, f, 0, .08, -.8, y + .98, z - .16, z - .06, cell.steel, L.steel));
  };

  // Which piece stands where: outside a sharp bend tyres or tanks with boards behind them, elsewhere the wall of the place in two kinds.
  const seaward = id === 'tokyo';
  const plan = l => {
    const kind = new Uint8Array(N), out = new Uint8Array(N), cellAt = Array.from({ length: Math.ceil(tr.len / 110) + 1 }, rnd);
    for (let i = 0; i < N; i++) {
      const w = race.outside[i] * l.side;
      out[i] = w > .3 ? 1 : 0;
      const other = id === 'rio' ? i * ds > 729 && i * ds < 1868 : id === 'dubai' ? Math.abs(race.inside[i]) > .3 : cellAt[Math.floor(i * ds / 110)] < .36;
      kind[i] = STYLE[id][ALT] && other ? ALT : BASE;
    }
    const stretches = f => {
      const list = [];
      for (let i = 0; i < N; i++) {
        const from = i;
        while (i + 1 < N && f(i + 1) === f(from))
          i++;
        list.push([from, i + 1, f(from)]);
      }
      return list;
    };
    const bends = stretches(i => out[i]).filter(q => q[2] && q[1] - q[0] > 5);
    if (!seaward)
      for (const [a, b] of bends) {
        let sharp = 0;
        for (let i = a; i < b; i++)
          sharp = Math.max(sharp, Math.abs(tr.K[i]));
        kind.fill(sharp > 1 / 46 ? TYRES : TANKS, a, b);
      }
    return { bends, all: stretches(i => kind[i]), kind };
  };
  for (const l of lines) {
    const { bends, all, kind } = plan(l);
    for (const [a, b, k] of all)
      (k === TYRES ? tyres : k === TANKS ? tanks : STYLE[id][k])(l, a, b);
    for (const [a, b] of bends)
      chevrons(l, a, b, seaward ? -.14 : -1.32, seaward ? .84 : 1.0);
    banners(l, kind);
    if (id === 'newyork' || id === 'dubai' || id === 'rio') {
      const n = Math.round(100 / ds);
      fence(l, N - n, N, id === 'rio' ? .8 : .86, 2, -.31);
      fence(l, 0, Math.round(n * .5), id === 'rio' ? .8 : .86, 2, -.31);
    }
  }
  // Cloth with the names of the sponsors: rows of one name on the straights, the name of the game at the start.
  function banners(l, kind) {
    const S = SHEET[id], free = !S && (id === 'alps' || id === 'monument'), wide = free ? 2.6 : 2, high = free ? .65 : .5;
    if (!S && !free)
      return;
    let brand = 0;
    for (let i = 0; i < N; i += 2) {
      const start = i * ds > tr.len - 100 || i * ds < 36, n = start ? 4 : 3 + Math.floor(rnd() * 4), len = Math.ceil(n * wide / ds);
      if (i + len >= N || !start && (rnd() > .10 || Math.abs(race.inside[i]) > .2 || Math.abs(race.inside[i + len]) > .2)
        || kind.subarray(i, i + len + 1).some(k => k !== BASE))
        continue;
      brand = start ? 0 : 1 + (brand + Math.floor(rnd() * 5)) % 7;
      const [u, v, w, h] = ad(brand), m = l.arc[i];
      for (let k = 0; k < n; k++) {
        const f = l.frame(m + k * wide, m + (k + 1) * wide), x = wide / 2 - .02, pile = pileAt(i);
        if (free) {
          pile.quad(f, [[-x, .88, -.38], [x, .88, -.38], [x, .88 + high, -.40], [-x, .88 + high, -.40]], [u, v, u + w, v + h], L.cloth);
          const [p, q, pw, qh] = cell.dark;
          pile.quad(f, [[x, .88, -.42], [-x, .88, -.42], [-x, .88 + high, -.42], [x, .88 + high, -.42]], [p, q, p + pw, q + qh], L.dark);
          post(pile, f, -x, .06, -.6, .88 + high, -.47, -.42, cell.steel, L.steel);
        }
        else {
          const [z0, y0, z1, y1] = S;
          pile.quad(f, [[-x, y0, z0], [x, y0, z0], [x, y1, z1], [-x, y1, z1]], [u, v, u + w, v + h], L.cloth);
        }
      }
      i += len + 2;
    }
  }
  return { piles, nets, cell };
}

// One material for everything beside the road; the picture gives colour and relief, the attribute `look` roughness, metal and glow.
function material(map) {
  const m = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.4, vertexColors: true, metalness: 1, roughness: 1, alphaToCoverage: true });
  // Wetness lives in the alpha of the picture: what stands before the road must leave it alone.
  Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.shadowSide = THREE.DoubleSide;
  const grit = { value: tex('road', 'agg') };
  m.onBeforeCompile = s => {
    s.uniforms.uGrit = grit;
    const vary = '#include <common>\nvarying vec3 vLook;\n';
    s.vertexShader = s.vertexShader.replace('#include <common>', vary + 'attribute vec3 look;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = look;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `${vary}uniform sampler2D uGrit;\n`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float grit = texture2D(uGrit, vMapUv * vec2(6., 4.5)).r;
diffuseColor.rgb *= mix(1., .55 + 1.8 * grit * grit, .55 * smoothstep(.5, .9, vLook.x));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLook.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vLook.z;');
  };
  m.customProgramCacheKey = () => 'trackside';
  return m;
}

// Wire is thinner than a pixel from a few metres on: laid over the picture it becomes an even veil there, cut out it would be single dots.
function veil(mat) {
  const m = mat.clone();
  Object.assign(m, { onBeforeCompile: mat.onBeforeCompile, customProgramCacheKey: mat.customProgramCacheKey,
    alphaToCoverage: false, transparent: true, depthWrite: false, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  return m;
}

export function buildBarriers({ scene, tr, id, low, night, race, kerb, extra }) {
  const { piles, nets } = build({ tr, id, low, race, tools: { night, kerb } }), mat = material(paintTrackside(id, low));
  extra?.(i => piles[Math.min(piles.length - 1, Math.floor(i / tr.N * piles.length))]);
  for (const p of piles) {
    const o = p.mesh(mat);
    o.castShadow = o.receiveShadow = true;
    scene.add(o);
  }
  const wire = veil(mat);
  for (const p of nets.filter(p => p.n)) {
    const o = p.mesh(wire);
    o.receiveShadow = true;
    scene.add(o);
  }
  return mat;
}
