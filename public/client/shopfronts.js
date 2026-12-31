import { seeded } from './kit.js';
import { faded, shade } from './fronts.js';
import { trade } from './signs.js';

// The street level of a house: shops, the door of the house and the pieces of wall between them.
// riser: what stands under the glass and its height. post: strip and width of the piers at both ends, out: how far they stand out.
// joinery: colour of frames, or null for the colour of the shop. pane: width of one sheet of glass. head: height of the glass.
// band: height of the board, sign: how it is made. blade, awning, lamps, shut: shares of shops that have a hanging plate, an awning,
// lamps over the board, a closed shutter. sheets: share of awnings that are corrugated iron instead of cloth.
// tags: share of shutters with a word sprayed on. doors: doors of houses and their colours.
// trim: stone around the door. canopy: share of tall houses with a cloth vault from the door to the kerb, vault: its colours.
const STREET = {
  paris: {
    riser: ['panel', .55], post: ['panel', .26], out: .10, joinery: null, pane: 1.25, head: 3.45, band: .62, sign: 'paint', blade: .5,
    awning: 0, lamps: .35, shut: .06, tags: .5,
    doors: ['door-paris', 'door-paris', 'door-glazed'], paint: ['#22463a', '#2a3f5c', '#5a231f', '#4a3a2c', '#30343a', '#6b7a78'],
    trim: '#e2d8c4',
  },
  newyork: {
    riser: ['panel', .5], post: ['panel', .32], out: .14, joinery: null, pane: 1.7, head: 3.3, band: .72, sign: 'box', blade: .55,
    awning: .5, lamps: .4, shut: .06, tags: .75,
    doors: ['door-stoop', 'door-stoop', 'door-steel'], paint: ['#2a2422', '#3a1c18', '#1f3a34', '#4a3626', '#20262e'], trim: '#a8917a',
    canopy: .3, vault: ['#1c4032', '#5c1a1e', '#1b2a4c', '#26282b', '#6a3a1c'],
  },
  tokyo: {
    riser: ['metal', .12], post: ['metal', .14], out: .06, joinery: '#8d9498', pane: 1.5, head: 2.75, band: .8, sign: 'lit', blade: .8,
    awning: .2, lamps: 0, shut: .08, tags: .35,
    doors: ['door-steel', 'door-modern', 'door-glazed'], paint: ['#8a9196', '#4a5358', '#5a4636', '#6f7f86'], trim: '#9a9c9c',
  },
  samarkand: {
    riser: ['glazed', .5], post: ['stone', .28], out: .07, joinery: '#dcd8cc', pane: 1.5, head: 2.75, band: .68, sign: 'box', blade: .3,
    awning: .5, sheets: .4, lamps: .15, shut: .06,
    doors: ['door-steel', 'door-glazed', 'door-carved'], paint: ['#8a7a68', '#5a6a6c', '#d8d2c2', '#6a4c36'], trim: '#dccba8',
  },
  dubai: {
    riser: ['stone', .16], post: ['stone', .42], out: .12, joinery: '#4a3e30', pane: 1.9, head: 3.4, band: .74, sign: 'lit', blade: .3,
    awning: .25, lamps: .1, shut: .05,
    doors: ['door-modern', 'door-glazed', 'door-studded'], paint: ['#8a7a60', '#5a4a38', '#a39a8a'], trim: '#e0cfa8',
  },
  rio: {
    riser: ['azulejo', .62], post: ['paint', .24], out: .06, joinery: null, pane: 1.5, head: 2.75, band: .62, sign: 'paint', blade: .35,
    awning: .5, sheets: .2, lamps: .15, shut: .09, tags: .75,
    doors: ['door-glazed', 'door-steel', 'door-paris'], paint: ['#2f5a78', '#6a4a30', '#3a6a4c', '#d8d2c2', '#8a3a30'], trim: '#ece4d2',
  },
};
const CREAM = '#efe6d2';
const MAILBOX = ['#7c8583', '#2f4a44', '#8a3428', '#c4c2b8'];
// Houses of clay have doors of old wood.
const OLD = ['door-carved', 'door-studded'];
export const SPRAY = ['#1a1b1e', '#1f4f8c', '#a82a26', '#e6e3da', '#2c6a4a', '#7a3a86'];
const IRON = ['#ffffff', '#c8b8a4', '#a8b8b0', '#d8c0a8'];
const DEEP = .3;
const LEDGE = [[0, 0], [.07, .03], [.09, .1], [.2, .15], [.26, .17], [.27, .27], [.2, .3], [0, .31]];
const CAP = [[.08, 0], [.13, .03], [.15, .08], [.24, .12], [.25, .18], [0, .21]];

const pale = c => {
  const v = parseInt(c.slice(1), 16);
  return (v >> 16) + (v >> 8 & 255) + (v & 255) > 520;
};

// Everything between the pavement and the first floor of one wall; town gives pieces of wall, panes and the height of the pavement.
export function ground(F, town, e) {
  const s = STREET[F.city];
  const { w, L } = e;
  const r = seeded(Math.round(w.seed * 9973) + Math.round(e.p[0] * 3 + e.p[1] * 7));
  const o = { F, town, e, s, r, floor: w.y0 + .1, foot: w.y0 - .6, top: w.y0 + w.h, crown: w.crown || s.trim };
  F.on(e);
  if (L < 1.8) {
    town.patch(e, 0, L, o.foot, o.top);
    return;
  }
  const edge = L > 6 ? .32 : .12;
  const door = !w.house.door && L > 7.2;
  const wide = door ? 2.2 : 0;
  const n = Math.max(1, Math.round((L - 2 * edge - wide) / (4.1 + r() * 1.5)));
  const size = (L - 2 * edge - wide) / n;
  const place = door ? Math.floor(r() * (n + 1)) : -1;
  wall(o, 0, edge);
  wall(o, L - edge, L);
  let x = edge;
  for (let k = 0; k < n + (door ? 1 : 0); k++) {
    if (k === place) {
      w.house.door = true;
      entrance(o, x, x + wide);
      x += wide;
      continue;
    }
    shop(o, x, x + size, F.trade());
    x += size;
  }
  F.use('stone', o.crown);
  F.moulding(0, L, o.top - .3, LEDGE, ...e.turn);
}

// Plain wall down to the pavement with a plinth that keeps the splashes off it.
function wall({ F, town, e, s, foot, top, floor }, x0, x1) {
  town.patch(e, x0, x1, foot, top);
  F.use('stone', shade(s.trim, .8), { rough: .95 });
  F.box(x0, foot, 0, x1, floor + .5, .045, 'lrt');
}

function shop(o, x0, x1, i) {
  const { F, town, e, s, r, top } = o;
  const [, , back, ink] = trade(F.city, i);
  const w = x1 - x0;
  const pave = Math.min(town.pave(e, x0), town.pave(e, x1));
  const floor = Math.max(o.floor, town.pave(e, x0) - .02, town.pave(e, x1) - .02);
  const band = Math.min(s.band, (top - floor) * .2);
  const head = Math.min(floor + s.head, top - .5 - band);
  const paint = pale(back) ? ink : back;
  const wood = s.joinery || faded(paint, .3);
  const post = Math.min(s.post[1], w * .1);
  const shut = i === 15 ? r() < .5 : r() < s.shut;
  const [a, b] = [x0 + post, x1 - post];
  F.use(s.post[0], s.joinery ? s.trim : wood, { rough: .55 });
  for (const [p, q, side] of [[x0, a, 'r'], [b, x1, 'l']]) {
    F.box(p, pave - .15, -DEEP, q, head, s.out, 'lr');
    F.box(p - (side === 'r' ? .02 : 0), pave - .15, 0, q + (side === 'l' ? .02 : 0), floor + .32, s.out + .035, 'lrt');
  }
  F.use('paint', wood, { rough: .6, dim: .45 });
  F.quad([a, head, -DEEP], [b, head, -DEEP], [b, head, .02], [a, head, .02], false);
  town.pane(e, a, b, floor, head, -DEEP, { type: i, light: shut ? .15 : .75 + .5 * r(), sill: s.riser[1], pane: s.pane });
  if (shut)
    shutter(o, a, b, floor, head, r() < .3 ? .45 : 0);
  glazing(o, a, b, floor, pave, head, wood, i, ink, shut);
  board(o, x0, x1, head, band, wood, i);
  town.patch(e, x0, x1, head + band, top);
  if (!shut && r() < s.awning)
    if (r() < (s.sheets || 0))
      sheet(o, x0 + .05, x1 - .05, head + .02);
    else
      awning(o, x0 + .1, x1 - .1, head + .04, faded(paint, .2), r() < .55 ? CREAM : null);
  if (r() < s.blade)
    blade(o, r() < .5 ? x0 + .1 : x1 - .1, head + band * .5 - .45, i);
}

// Frames, the door of the shop, what stands under the glass and the letters on it.
function glazing({ F, s, r }, a, b, floor, pave, head, wood, i, ink, shut) {
  const w = b - a;
  const leaf = Math.min(1.05, w * .4);
  const where = w > 5 && r() < .4 ? .5 : r() < .5 ? 0 : 1;
  const d0 = a + (w - leaf) * where;
  const d1 = d0 + leaf;
  const [strip, high] = s.riser;
  const sill = floor + high;
  const frame = { rough: .45, metal: s.joinery ? .35 : 0 };
  const bar = s.joinery || wood;
  const cross = head - floor > 2.85 ? floor + 2.3 : 0;
  const z = -DEEP;
  let widest = [0, 0];
  for (const [p, q] of [[a, d0], [d1, b]]) {
    if (q - p < .2)
      continue;
    if (q - p > widest[1] - widest[0])
      widest = [p, q];
    F.use(strip, strip === 'panel' ? wood : '#ffffff', { rough: strip === 'azulejo' || strip === 'glazed' ? .3 : .7 });
    F.box(p, pave - .15, z, q, sill, z + .16, 't');
    F.use('paint', bar, frame);
    F.box(p, sill, z, q, sill + .05, z + .21, 'tb');
    const n = Math.max(1, Math.round((q - p) / s.pane));
    for (let k = 1; k < n; k++)
      F.box(p + (q - p) * k / n - .028, sill, z, p + (q - p) * k / n + .028, head, z + .07, 'lr');
    if (cross)
      F.box(p, cross - .03, z, q, cross + .03, z + .06, 'tb');
  }
  F.use('paint', bar, frame);
  F.box(a, head - .08, z, b, head, z + .09, 'b');
  for (const x of [d0, d1])
    if (x > a + .1 && x < b - .1)
      F.box(x - .04, floor, z, x + .04, head, z + .1, 'lr');
  const top = cross || head - .08;
  F.box(d0, floor + .02, z, d0 + .1, top, z + .05, 'r');
  F.box(d1 - .1, floor + .02, z, d1, top, z + .05, 'l');
  F.box(d0 + .1, floor + .02, z, d1 - .1, floor + .24, z + .045, 't');
  F.box(d0 + .1, top - .1, z, d1 - .1, top, z + .045, 'b');
  F.use('stone', '#b9b2a6', { rough: .9 });
  F.box(d0 - .06, pave - .15, z, d1 + .06, floor + .01, floor - pave > .1 ? .26 : -.02, 'lrt');
  if (shut)
    return;
  const grip = where ? d0 + .17 : d1 - .17;
  F.use('metal', '#cfc6b2', { rough: .3, metal: 1, fine: true });
  F.tube([grip, floor + .82, z + .11], [grip, floor + 1.42, z + .11], .016);
  for (const y of [.86, 1.38])
    F.tube([grip, floor + y, z + .04], [grip, floor + y, z + .11], .012, 4);
  F.useSign('notice', Math.floor(r() * 16), { fine: true });
  F.face(d0 + leaf * .5 - .1, floor + 1.5, d0 + leaf * .5 + .1, floor + 1.7, z + .012);
  if (r() < .6)
    F.face(widest[0] + .12, sill + .15, widest[0] + .34, sill + .37, z + .012);
  const wide = Math.min((widest[1] - widest[0]) * .8, 2.1);
  if (wide > .8) {
    const m = (widest[0] + widest[1]) / 2;
    F.useSign('glass', i, { fine: true, letters: true, tint: pale(ink) ? ink : '#f2ead8', glow: .12 });
    F.face(m - wide / 2, floor + 1.42, m + wide / 2, floor + 1.42 + wide / 4.1, z + .012);
  }
}

// open: share of the opening that the shutter leaves free.
function shutter({ F, s, r }, a, b, floor, head, open) {
  const y = floor + (head - floor) * open;
  F.use('slats', '#b9bcb8', { rough: .55, metal: .3 });
  F.rows(a, y, b, head, -.12);
  F.use('metal', '#8b8f8e', { rough: .5, metal: .4 });
  F.box(a, y - .06, -.15, b, y + .02, -.1, 'tb');
  if (s.tags && r() < s.tags) {
    const w = Math.min(3.2, (b - a) * (.5 + .4 * r()));
    const x = a + .1 + r() * (b - a - w - .2);
    const y0 = y + .25 + r() * .5;
    F.useSign('tag', Math.floor(r() * 8), { fine: true, letters: true, tint: SPRAY[Math.floor(r() * SPRAY.length)], rough: .6 });
    F.quad([x, y0, -.114], [x + w, y0 + .06, -.114], [x + w, y0 + w / 4 + .06, -.114], [x, y0 + w / 4, -.114]);
  }
}

function board({ F, s, r }, x0, x1, y, h, wood, i) {
  const lit = s.sign === 'lit';
  const night = F.night;
  F.use(s.joinery ? 'metal' : 'paint', s.joinery ? shade(s.trim, .75) : wood, { rough: .55 });
  F.box(x0 - .02, y - .05, 0, x1 + .02, y + h, s.out + .02, 'lrtb');
  F.use('paint', s.joinery ? shade(s.trim, .9) : wood, { rough: .6 });
  F.moulding(x0 - .04, x1 + .04, y + h, CAP);
  // A picture of a board is eleven times as long as it is high.
  const wide = Math.min(x1 - x0 - .24, (h - .08) * 13);
  const high = Math.min(h - .1, wide / 7.5);
  const m = (x0 + x1) / 2;
  const c = y + h / 2 - .01;
  const z = s.out + (s.sign === 'paint' ? .026 : .15);
  if (s.sign !== 'paint') {
    F.use('metal', '#33363a', { rough: .5, metal: .4 });
    F.box(m - wide / 2 - .03, c - high / 2 - .03, s.out, m + wide / 2 + .03, c + high / 2 + .03, z - .004, 'lrtb');
  }
  F.useSign('board', i, { rough: lit ? .25 : .5, glow: lit ? night ? .75 : .3 : night ? .28 : 0 });
  F.face(m - wide / 2, c - high / 2, m + wide / 2, c + high / 2, z);
  if (r() < s.lamps)
    for (let x = m - wide / 2 + .4; x < m + wide / 2; x += 1.05) {
      F.use('metal', '#26282a', { rough: .5, metal: .5, fine: true });
      F.tube([x, y + h + .1, .1], [x, y + h + .34, .3], .014, 4);
      F.tube([x, y + h + .34, .3], [x, y + h + .24, .5], .014, 4);
      F.tube([x, y + h + .3, .47], [x, y + h + .16, .52], .03, 6, .1);
      F.use('paint', '#fff0d0', { glow: night ? 1 : .2, fine: true });
      F.quad([x - .07, y + h + .165, .45], [x + .07, y + h + .165, .45], [x + .07, y + h + .165, .59], [x - .07, y + h + .165, .59]);
    }
}

// Cloth on a folding frame; second: colour of every other stripe.
function awning({ F, r }, x0, x1, y, first, second) {
  const deep = 1.05 + r() * .35;
  const drop = deep * .45;
  const n = Math.max(2, Math.round((x1 - x0) / .32));
  const z = .16;
  for (let k = 0; k < n; k++) {
    const a = x0 + (x1 - x0) * k / n;
    const b = x0 + (x1 - x0) * (k + 1) / n;
    F.use('cloth', k % 2 && second ? second : first, { rough: .95 });
    F.quad([a, y - drop, z + deep], [b, y - drop, z + deep], [b, y, z], [a, y, z]);
    F.face(a, y - drop - .2, b, y - drop, z + deep + .004);
    F.dim = .5;
    F.quad([b, y - drop - .01, z + deep], [a, y - drop - .01, z + deep], [a, y - .01, z], [b, y - .01, z]);
    F.quad([b, y - drop - .2, z + deep], [a, y - drop - .2, z + deep], [a, y - drop, z + deep], [b, y - drop, z + deep]);
  }
  F.use('metal', '#c4c6c4', { rough: .4, metal: .7, fine: true });
  for (const x of [x0 + .08, x1 - .08]) {
    const m = [x + (x < (x0 + x1) / 2 ? .3 : -.3), y - drop * .62, z + deep * .5];
    F.tube([x, y - .16, z - .06], m, .018, 4);
    F.tube(m, [x, y - drop - .03, z + deep - .03], .018, 4);
  }
  F.tube([x0, y - drop - .01, z + deep], [x1, y - drop - .01, z + deep], .022, 5);
}

// Corrugated iron on two struts.
function sheet({ F, r }, x0, x1, y) {
  const deep = 1.3 + r() * .5;
  const low = y - deep * .2;
  const z = .1;
  F.use('corrugated', IRON[Math.floor(r() * IRON.length)], { rough: .6, metal: .3 });
  F.quad([x0, low, z + deep], [x1, low, z + deep], [x1, y, z], [x0, y, z]);
  F.dim = .45;
  F.quad([x1, low - .02, z + deep], [x0, low - .02, z + deep], [x0, y - .02, z], [x1, y - .02, z]);
  F.dim = 1;
  F.use('metal', '#6e6a62', { rough: .7, metal: .3 });
  F.box(x0, low - .08, z + deep - .12, x1, low - .02, z + deep - .06, 'lrtb');
  for (const x of [x0 + .1, x1 - .1])
    F.tube([x, y - .8, 0], [x, low - .05, z + deep - .09], .025, 4);
}

// Plate that hangs across the pavement, so that it faces who comes along the street.
function blade({ F, s }, x, y, i) {
  const lit = s.sign === 'lit';
  const w = .62;
  const h = .78;
  const [z0, z1] = [.24, .24 + w];
  F.use('metal', '#1e2022', { rough: .45, metal: .5 });
  F.box(x - .045, y - .03, z0 - .03, x + .045, y + h + .03, z1 + .03, 'lrtb');
  F.tube([x, y + h - .02, 0], [x, y + h - .02, z0], .022, 5);
  F.tube([x, y + .08, 0], [x, y + .08, z0], .016, 5);
  F.useSign('plate', i, { rough: .4, glow: F.night ? lit ? .8 : .35 : lit ? .25 : 0 });
  F.quad([x + .048, y, z1], [x + .048, y, z0], [x + .048, y + h, z0], [x + .048, y + h, z1]);
  F.quad([x - .048, y, z0], [x - .048, y, z1], [x - .048, y + h, z1], [x - .048, y + h, z0]);
}

const leafOf = (s, style, r) => {
  const doors = style === 'mud' ? OLD : s.doors;
  return doors[Math.floor(r() * doors.length)];
};

// Door of a house with shops: it stands back in an opening between pieces of wall.
function entrance(o, x0, x1) {
  const { F, town, e, s, r, top, foot } = o;
  const name = leafOf(s, e.w.style, r);
  const [w, h] = F.kit[name].slice(4);
  const m = (x0 + x1) / 2;
  const [a, b] = [m - w / 2, m + w / 2];
  const pave = Math.min(town.pave(e, a), town.pave(e, b));
  const floor = Math.max(o.floor, pave + .02);
  const up = floor + h;
  const z = -.26;
  town.patch(e, x0, a, foot, top);
  town.patch(e, b, x1, foot, top);
  town.patch(e, a, b, up, top);
  F.use('stone', s.trim, { rough: .9, dim: .75 });
  F.quad([a, floor, 0], [a, floor, z], [a, up, z], [a, up, 0], false);
  F.quad([b, floor, z], [b, floor, 0], [b, up, 0], [b, up, z], false);
  F.dim = .4;
  F.quad([a, up, z], [b, up, z], [b, up, 0], [a, up, 0], false);
  portal(o, { name, a, b, floor, up, pave, z, jamb: .18, head: .24, ends: [x0, x1] });
  if (e.w.house.top - e.foot > 18 && r() < (s.canopy || 0))
    canopy(o, m, up + .45);
}

// Cloth vault on four poles, y metres high at its edges.
const VAULT = [[-1.2, 0], [-.85, .36], [0, .54], [.85, .36], [1.2, 0]];
function canopy({ F, town, e, s, r }, m, y) {
  const long = 4.6;
  const tint = s.vault[Math.floor(r() * s.vault.length)];
  const half = VAULT[4][0];
  F.use('cloth', tint, { rough: .95 });
  for (let i = 1; i < VAULT.length; i++) {
    const [[a, ya], [b, yb]] = [VAULT[i - 1], VAULT[i]].map(([x, h]) => [m + x, y + h]);
    F.dim = 1;
    F.quad([a, ya, long], [b, yb, long], [b, yb, 0], [a, ya, 0]);
    F.dim = .45;
    F.quad([b, yb - .01, long], [a, ya - .01, long], [a, ya - .01, 0], [b, yb - .01, 0]);
  }
  F.dim = 1;
  F.quad([m - half, y, long], [m + half, y, long], [m + .85, y + .36, long], [m - .85, y + .36, long]);
  F.quad([m - .85, y + .36, long], [m + .85, y + .36, long], [m, y + .54, long], [m, y + .54, long]);
  F.use('valance', tint, { rough: .95, fine: true });
  F.quad([m - half, y - .3, 0], [m - half, y - .3, long], [m - half, y, long], [m - half, y, 0]);
  F.quad([m + half, y - .3, long], [m + half, y - .3, 0], [m + half, y, 0], [m + half, y, long]);
  F.face(m - half, y - .3, m + half, y, long);
  F.useSign('number', Math.floor(r() * 16), { rough: .8 });
  F.face(m - .19, y + .03, m + .19, y + .41, long + .012);
  F.use('metal', '#c2a45a', { rough: .3, metal: .9 });
  for (const x of [m - half + .04, m + half - .04])
    for (const z of [long * .45, long - .06])
      F.tube([x, town.pave(e, x, z) - .1, z], [x, y + .02, z], .03, 5);
}

// Door of a house without shops, in front of the window of one bay. open: [width, upper edge] of that window.
export function doorway(F, town, e, m, open, r) {
  const s = STREET[F.city];
  const name = leafOf(s, e.w.style, r);
  const [w, h] = F.kit[name].slice(4);
  const pave = town.pave(e, m);
  const floor = pave + .14;
  const up = floor + h;
  const jamb = Math.max(.18, (open[0] - w) / 2 + .06);
  const head = Math.max(.22, open[1] - up + .06);
  portal({ F, s, r }, { name, a: m - w / 2, b: m + w / 2, floor, up, pave, z: .02, jamb, head, ends: [0, e.L] });
}

// Leaf of a door with its stone, step and lamp. ends: the wall that is free for what hangs beside it.
function portal({ F, s, r }, { name, a, b, floor, up, pave, z, jamb, head, ends }) {
  const m = (a + b) / 2;
  const out = z > 0 ? .14 : .07;
  F.use(name, OLD.includes(name) ? '#ffffff' : s.paint[Math.floor(r() * s.paint.length)], { rough: .45 });
  F.face(a, floor, b, up, z);
  F.use('stone', s.trim, { rough: .9 });
  F.box(a - jamb, pave - .15, 0, a, up, out, 'lr');
  F.box(b, pave - .15, 0, b + jamb, up, out, 'lr');
  F.box(a - jamb - .04, up, 0, b + jamb + .04, up + head, out + .02, 'lrb');
  F.moulding(a - jamb - .06, b + jamb + .06, up + head, CAP.map(([d, h]) => [d ? d + out - .07 : 0, h]));
  F.box(a - .1, pave - .15, Math.min(z, 0), b + .1, floor, floor - pave > .06 ? .34 : 0, 'lrt');
  if (F.kit.cartouche && name === 'door-paris' && head > .8) {
    F.use('cartouche', s.trim, { rough: .9, fine: true });
    F.face(m - .38, up + head - .66, m + .38, up + head - .04, out + .05);
  }
  F.use('metal', '#23262a', { rough: .5, metal: .4 });
  F.box(m - .1, up + .02, out + .02, m + .1, up + .1, out + .13, 'lrt');
  F.use('paint', '#ffe2b0', { glow: F.night ? 1 : .15 });
  F.box(m - .08, up - .14, out + .02, m + .08, up + .02, out + .11, 'lrb');
  plates(F, r, { a: a - jamb, b: b + jamb, m, up, floor, out, ends });
}

// Number, bell and letter box: beside the frame of the door (a, b), or on it where the wall ends too soon.
function plates(F, r, { a, b, m, up, floor, out, ends }) {
  const right = b + .5 < ends[1];
  const left = a - .5 > ends[0];
  const side = right ? b + .2 : a - .2;
  const free = right || left;
  F.useSign('number', Math.floor(r() * 16), { rough: .3 });
  if (free)
    F.face(side - .12, floor + 1.95, side + .12, floor + 2.19, .02);
  else
    F.face(m + .3, up + .02, m + .5, up + .22, out + .025);
  F.use('metal', '#9ea2a2', { rough: .35, metal: .8, fine: true });
  if (free)
    F.box(side - .06, floor + 1.25, 0, side + .06, floor + 1.55, .03, 'lrtb');
  else
    F.box(b - .13, floor + 1.25, out, b - .04, floor + 1.52, out + .02, 'lrtb');
  if (left && right) {
    const x = a - .28;
    F.use('metal', MAILBOX[Math.floor(r() * MAILBOX.length)], { rough: .5, metal: .4, fine: true });
    F.box(x - .18, floor + .98, 0, x + .18, floor + 1.38, .12, 'lrtb');
    F.use('paint', '#121416', { fine: true });
    F.face(x - .13, floor + 1.27, x + .13, floor + 1.3, .124);
  }
}
