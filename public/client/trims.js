import { seeded } from './kit.js';
import { faded, shade } from './fronts.js';
import { SPRAY, doorway } from './shopfronts.js';

// What stands out from the upper floors. A number says how often a thing is met, a pair of numbers names floors.
// sill: strip and metres it stands out. hood: floors whose windows have a moulding above, lintel: flat stones there.
// band: ornaments under the crown, of which a house has one, share: houses of the style that have it. top: kind of crown, balusters: on it.
// leaf, paint: shutters and their colours. doors: houses without shops get a door. posters, tags: on the lowest floor. tall: an upright
// sign. columns: a front of cast iron, for houses that drew one in city.js. The rest are things on walls.
const TRIM = {
  paris: {
    stone: {
      sill: ['stone', .1], hood: [0, 3], band: [['mod', .46, .42], ['frieze', .45, .42]], pipes: .7, tall: .06, doors: 1, posters: .1,
    },
    old: {
      sill: ['stone', .08], shutters: .5, leaf: ['louvres', 'shutter'], paint: ['#8fa3a0', '#d9d5c8', '#5a7a6a', '#7a8a9a', '#a8a493'],
      boxes: .1, pipes: 1, band: [['stone', .3, .42]], doors: 1, posters: .25, tags: .1,
    },
    brick: { sill: ['stone', .09], lintel: 1, pipes: 1, band: [['soldier', .4, .42]], doors: 1, posters: .2 },
  },
  newyork: {
    brick: { sill: ['stone', .09], lintel: 1, top: 'press', coolers: .12, pipes: .6, tall: .12, belt: 'soldier', posters: .3, tags: .25 },
    old2: { sill: ['stone', .1], hood: [0, 9], top: 'press', coolers: .06, pipes: .5 },
    stone: {
      sill: ['stone', .1], hood: [0, 2], top: 'stone', band: [['mod', .5, .1], ['frieze', .45, .1]], balusters: .5, coolers: .05, tall: .1,
      posters: .15,
    },
    iron: { columns: 1, top: 'press', tall: .1, posters: .2 },
    office: { ribs: 2, top: 'coping' },
  },
  tokyo: {
    block: { coolers: .3, laundry: .08, pipes: 1, cable: .6, stairs: .45, lanterns: .2, top: 'coping' },
    old: { sill: ['metal', .06], coolers: .3, pipes: 1, cable: .8, stairs: .3, lanterns: .4, top: 'coping' },
    brick: { sill: ['metal', .06], coolers: .2, pipes: 1, cable: .5, stairs: .45, lanterns: .2, top: 'coping' },
    office: { ribs: 1, top: 'coping' },
  },
  samarkand: {
    block: {
      sill: ['metal', .1], coolers: .16, dishes: .06, laundry: .05, pipes: .8, band: [['majolica', .6, .06]], share: .35, top: 'coping',
    },
    mud: { lintel: 1, wood: 1, beams: .8, screens: .18, band: [['zanjira', .5, .06]], share: .7, cable: .4, gallery: .4, top: 'coping' },
  },
  dubai: {
    mud: {
      lintel: 1, wood: 1, beams: .8, screens: .42, oriels: .28, band: [['sunpanel', .5, .06]], share: .5, cable: .4, gallery: .4, doors: 1,
      top: 'crest',
    },
    office: { ribs: 1, top: 'coping' },
    block: { coolers: .1, top: 'coping' },
  },
  rio: {
    old: {
      sill: ['stone', .08], hood: [0, 9], shutters: .75, leaf: ['louvres'], paint: ['#2f5a78', '#3a6a4c', '#d9d5c8', '#7a4a30', '#5a7a8a'],
      boxes: .08, pipes: .6, band: [['azulejo', .32, .32]], share: .5, doors: 1, posters: .2, tags: .2, cable: .5, top: 'stone',
    },
    block: { coolers: .1, laundry: .06, pipes: .4, top: 'coping' },
    favela: { coolers: .12, dishes: .14, laundry: .2, guards: .35, pipes: .8, doors: 1, posters: .15, tags: .4, cable: .8 },
    office: { ribs: 1, top: 'coping' },
  },
};
const HOOD = [[0, 0], [.05, .02], [.08, .08], [.17, .12], [.18, .17], [0, .2]];
const HOOD_HIGH = [[0, 0], [.08, .08], [.18, .17], [0, .2]];
const LEDGE = [[0, 0], [.3, .02], [.33, .12], [.4, .2], [.42, .34], [.1, .42], [0, .44]];
const BELT = [[0, 0], [.06, .03], [.08, .1], [.15, .14], [.16, .22], [0, .24]];
// Under a balcony; begins at the top, so that its sides close although it is hollow. Metres out for each metre of the slab.
const BRACKET = [[0, .44], [0, 0], [.14, .04], [.26, .22], [.68, .31], [.72, .44]];
// Floors that have sills and shutters of their own, and those among them that are seen from the side.
const FLOORS = 9;
const LOW = 3;
const STEEL = ['#5c6468', '#7a4a3a', '#8b9296', '#3f4a52'];
// Places between the clothes in the picture of art/fronts.py, m.
const GAPS = [.04, .477, .832, 1.207, 1.642, 2.297, 2.732, 3.09];
const WASHED = ['#ffffff', '#ffffff', '#d8cfc0', '#c4ccd6', '#d6b8b0'];

// Everything on one wall above the street level. near: seen from the road at a few metres; other walls get only their large lines.
export function upper(F, town, e, near) {
  const { w, k, L } = e;
  const deco = w.deco || {};
  const t = TRIM[F.city]?.[e.f.iron ? 'iron' : w.style] || {};
  const lot = seeded(Math.round(w.seed * 7919) + 5);
  const r = seeded(Math.round(w.seed * 9973) + Math.round(e.p[0] * 5 + e.p[1] * 11));
  const crown = e.f.iron ? e.f.trim : deco.crown || k.trim;
  const pick = l => l && l[Math.floor(lot() * l.length)];
  const o = {
    F, town, e, t, r, deco, crown, near, eye: F.road.Y[e.at[1]], top: w.y0 + w.h, full: !t.share || lot() < t.share,
    coat: pick(t.paint), leaf: pick(t.leaf), has: lot(), band: pick(t.band),
  };
  // Width of an open shutter beside a window, 0 on houses without them.
  o.half = o.has < (t.shutters || 0) ? Math.min(e.open[0] / 2, (e.bw - e.open[0]) / 2 - .06) : 0;
  F.on(e);
  if (w === w.house.last)
    crest(o);
  if (e.blind)
    return;
  for (const f of deco.belts || [])
    if (f < e.floors) {
      F.use('stone', crown);
      F.moulding(0, L, w.y0 + f * e.fh - .14, BELT, ...e.turn);
    }
  if (t.ribs && L > 5)
    ribs(o);
  if (deco.balcony && L > 4)
    balconies(o);
  if (!near)
    return;
  if (t.columns)
    columns(o);
  if (t.belt && e.floors > 3) {
    F.use(t.belt);
    F.band(0, L, w.y0 + e.fh - .2, .4, .05, ...e.turn);
  }
  if (e.open[0] > 0) {
    if (w.y0 - e.foot < 1.3 && !w.house.shop)
      street(o);
    windows(o);
  }
  if (t.tall && o.has > 1 - t.tall && e.floors > 3 && L > 6)
    upright(o);
  if (t.cable && o.has < t.cable && L > 4)
    cable(o);
  if (t.stairs && !deco.balcony && o.has > 1 - t.stairs && e.floors > 2 && L > 7 && r() < .5)
    stairs(o);
  else if (t.lanterns && r() < t.lanterns)
    lanterns(o);
  if (t.gallery && L > 6 && r() < t.gallery)
    gallery(o);
  if (t.pipes && L > 5 && o.has < t.pipes)
    pipe(o);
  if (t.beams && o.has < t.beams)
    for (let x = .35; x < L - .2; x += .62) {
      F.use('stone', '#6a4a30', { rough: .9 });
      F.box(x - .055, o.top - .62, 0, x + .055, o.top - .5, .3 + .12 * r(), 'lrb');
    }
}

// The upper edge of a house. Under a tiled roof the crown ends at the eaves.
function crest({ F, e, t, deco, crown, top: end, full, has, band }) {
  const { L, turn } = e;
  const top = deco.attic ? end + deco.attic - .32 : end;
  if (band && full && !e.blind) {
    const [strip, h, below] = band;
    const tiles = strip === 'azulejo' || strip === 'majolica';
    F.use(strip, ['mod', 'frieze', 'stone'].includes(strip) ? crown : '#ffffff', { rough: tiles ? .3 : .85 });
    F.band(0, L, top - below - h, h, strip === 'mod' ? .12 : .04, ...turn);
  }
  if (t.top === 'press' && !e.blind) {
    F.use('press', shade(crown, 1.05), { rough: .6 });
    F.band(0, L, top - .86, .92, .3, ...turn);
    F.use('paint', shade(crown, 1.05), { rough: .6 });
    F.moulding(0, L, top + .04, [[.3, 0], [.42, .05], [.46, .13], [.6, .2], [.62, .3], [.3, .34], [0, .34]], ...turn);
  }
  else if (t.top === 'stone' && !e.blind) {
    const c = Math.max(.4, deco.cornice || .5);
    F.use('stone', crown);
    const shape = [[0, 0], [.1, .04], [.14, .16], [c * .7, .26], [c * .75, .36], [c, .42], [c + .02, .54], [.2, .62], [0, .62]];
    F.moulding(0, L, top - .3, shape, ...turn);
    if (has < (t.balusters || 0)) {
      F.use('balusters', crown, { rough: .9, fine: true });
      F.face(0, top + .3, L, top + 1.1, .06);
    }
  }
  else if (t.top === 'crest') {
    F.use('stone', crown, { rough: .95 });
    F.moulding(0, L, top - .28, [[0, 0], [.07, .02], [.07, .16], [0, .18]], ...turn);
    const n = Math.max(1, Math.round(L / .86));
    const wall = top + (deco.parapet || 0) + .05;
    for (let i = 0; i < n; i++) {
      const x = (i + .5) * L / n;
      F.box(x - .27, wall, -.26, x + .27, wall + .34, .02, 'lrt');
      F.box(x - .13, wall + .34, -.26, x + .13, wall + .54, .02, 'lrt');
    }
  }
  else if (deco.cornice || t.top) {
    const c = Math.min(deco.cornice || .12, .4);
    F.use(t.top === 'coping' ? 'concrete' : 'stone', crown);
    F.moulding(0, L, top - .12, [[0, 0], [c, .02], [c, .24], [0, .27]], ...turn);
  }
}

// Piers between the bays of an office house.
function ribs({ F, e, t, crown, top }) {
  const n = Math.max(2, Math.round(e.bays / t.ribs));
  F.use('metal', shade(crown, .86), { rough: .5, metal: .25 });
  for (let i = 0; i <= n; i++) {
    const x = Math.min(e.L - .16, Math.max(.16, e.L * i / n));
    F.box(x - .13, e.w.y0, 0, x + .13, top + .1, .24, 'lr');
  }
}

// Half columns between the windows and a ledge over every floor.
function columns({ F, e, crown, eye }) {
  const { w, L, bays, bw, fh } = e;
  const half = Math.min(.24, (bw - e.open[0]) * .36);
  F.use('paint', shade(crown, 1.06), { rough: .5 });
  for (let f = 0; f < Math.min(e.floors, FLOORS); f++) {
    const y = w.y0 + f * fh;
    const up = y + fh - .5;
    if (up < eye)
      continue;
    F.moulding(0, L, up, LEDGE, ...e.turn);
    for (let i = 0; i <= bays; i++) {
      const x = Math.max(half, Math.min(L - half, i * bw));
      F.box(x - half, y - .02, 0, x + half, up, .07, 'lr');
      F.box(x - half * .9, y - .02, 0, x + half * .9, y + .36, .27, 'lrt');
      F.tube([x, y + .36, .13], [x, up - .3, .13], .13, 6, .105);
      F.box(x - half * .75, up - .3, 0, x + half * .75, up - .2, .27, 'lrb');
      F.box(x - half, up - .2, 0, x + half, up, .31, 'lrb');
    }
  }
}

// Slabs with a parapet or a railing, and what people keep behind it.
function balconies({ F, e, r, deco, t, crown, near }) {
  const B = deco.balcony;
  const { w, L, bays, bw, fh } = e;
  const deep = B.deep || 1;
  const long = B.kind !== 'rail';
  for (let f = B.from ?? 1; f < e.floors; f += B.every || 1) {
    const y = w.y0 + f * fh;
    const parts = [];
    if (long)
      parts.push([.3, L - .3]);
    else
      for (let i = 0; i < bays; i++)
        if (r() < (B.share ?? .5))
          parts.push([(i + .1) * bw, (i + .9) * bw]);
    for (const [a, b] of parts) {
      F.use('concrete', B.col || '#cfc9be');
      F.box(a, y - .12, 0, b, y + .06, deep, 'lrb');
      if (near && !long) {
        F.use('stone', crown);
        for (const x of [a + .14, b - .32])
          F.moulding(x, x + .18, y - .56, BRACKET.map(([z, h]) => [z * deep, h]));
      }
      const wall = B.wall || B.col || '#cfc9bd';
      if (B.kind === 'glass') {
        F.use('metal', '#8fa9ae', { rough: .12, metal: .35 });
        F.box(a + .04, y + .1, deep - .07, b - .04, y + .96, deep - .03, 'lr');
        for (const x of [a + .02, b - .06])
          F.box(x, y + .1, 0, x + .04, y + .96, deep - .07, 'lr');
        F.use('metal', '#c4c9ca', { rough: .35, metal: .8 });
        F.box(a, y + .96, deep - .09, b, y + 1.02, deep - .01, 'lrtb');
        for (const x of [a, b - .08])
          F.box(x, y + .96, 0, x + .08, y + 1.02, deep - .09, 'lrt');
      }
      else if (B.kind === 'slab') {
        const strip = F.kit.sunpanel ? w.seed % .3 < .15 ? 'sunpanel' : 'paint' : 'paint';
        F.use(strip, strip === 'paint' ? faded(wall, .6) : shade(wall, 1.1));
        F.box(a, y + .06, deep - .09, b, y + .96, deep, 'lrt');
        for (const x of [a, b - .09])
          F.box(x, y + .06, 0, x + .09, y + .96, deep - .09, 'lrt');
      }
      else {
        F.use(F.kit.scrolls ? 'scrolls' : 'bars', '#ffffff', { rough: .5, metal: .4, fine: true });
        F.rail(a, b, y + .06, .95, deep - .04);
      }
      if (!near)
        continue;
      if (long && w.h > 16)
        for (let i = 1; i < bays; i += 2 + Math.floor(r() * 2)) {
          F.use('paint', '#d8d6cf');
          F.box(i * bw - .03, y + .06, 0, i * bw + .03, y + fh * .8, deep - .1, 'lr');
        }
      for (let x = a + .5; x < b - .9; x += 1.4 + r() * 3.2) {
        const q = r();
        if (q < .3) {
          F.use('pots', '#ffffff', { fine: true });
          F.face(x, y + .06, x + 1.05, y + .06 + (B.kind === 'slab' ? 1.3 : .75), deep * .6);
        }
        else if (q < .3 + (t.laundry || 0) * 2)
          clothes(F, r, x, Math.min(b, x + 2.4), y + 1.85, deep * .8);
        else if (q < .75 && t.coolers) {
          F.use('cooler', '#ffffff', { rough: .6 });
          F.face(x, y + .06, x + .82, y + .62, .42);
        }
        else if (q < .7 && !long)
          chair(F, x, y + .06, deep * .5);
      }
    }
  }
}

function chair(F, x, y, z) {
  F.use('planks', '#ffffff', { rough: .7, fine: true });
  F.box(x, y + .4, z - .2, x + .42, y + .44, z + .2, 'lrtb');
  F.box(x, y + .44, z - .2, x + .04, y + .88, z + .2, 'lrt');
  for (const [a, b] of [[.03, -.17], [.39, -.17], [.03, .17], [.39, .17]])
    F.tube([x + a, y, z + b], [x + a, y + .4, z + b], .016, 3);
}

function windows({ F, e, t, r, deco, crown, coat, leaf, half, eye, door }) {
  const { w, bays, bw, fh, k } = e;
  const [wide, high, low] = e.open;
  const cool = deco.ac ?? t.coolers ?? 0;
  const stone = t.wood ? '#6a4a30' : crown;
  for (let f = 0; f < Math.min(e.floors, FLOORS); f++)
    for (let i = 0; i < bays; i++) {
      const x0 = i * bw + (bw - wide) / 2;
      const x1 = x0 + wide;
      const y0 = w.y0 + f * fh + low;
      const y1 = y0 + high;
      if (y1 < eye || !f && i === door)
        continue;
      if (t.sill) {
        F.use(t.sill[0], stone, { rough: t.sill[0] === 'metal' ? .5 : .9 });
        F.box(x0 - .08, y0 - .11, 0, x1 + .08, y0 - .01, t.sill[1], f < LOW ? 'lrtb' : 'b');
      }
      if (t.hood && f >= t.hood[0] && f < t.hood[1]) {
        F.use('stone', stone);
        F.moulding(x0 - .2, x1 + .2, y1 + k.band * .9, f < LOW ? HOOD : HOOD_HIGH);
      }
      else if (t.lintel) {
        F.use(t.wood ? F.kit.carved ? 'carved' : 'planks' : 'stone', t.wood ? '#ffffff' : stone);
        F.box(x0 - .16, y1, 0, x1 + .16, y1 + .24, .05, f < LOW ? 'lrb' : 'b');
      }
      if (half > .2) {
        const shut = r() < .16;
        F.use(leaf, coat, { rough: .6 });
        for (const s of [-1, 1]) {
          const a = shut ? (s < 0 ? x0 : x0 + wide / 2) : s < 0 ? x0 - half : x1;
          const b = a + (shut ? wide / 2 : half);
          F.box(a, y0, shut ? -.06 : .015, b, y1, shut ? -.02 : .05, 'lrtb');
        }
      }
      const q = r();
      if (t.boxes && q < t.boxes) {
        F.use(r() < .7 ? 'geraniums' : 'trailing', '#ffffff', { fine: true });
        const b = r() < .7;
        F.face(x0 - .05, y0 - .12, x1 + .05, y0 + (b ? .36 : .3), t.sill ? t.sill[1] + .1 : .16);
      }
      else if (q > 1 - cool)
        cooler(F, r() < .5 ? x0 + .02 : x1 - .8, y0 - .72, r);
      else if (t.dishes && q > .5 && q < .5 + t.dishes) {
        F.use('dish', '#ffffff', { rough: .5, fine: true });
        F.quad([x1 + .05, y0 + .1, .3], [x1 + .75, y0 + .1, .5], [x1 + .75, y0 + .85, .42], [x1 + .05, y0 + .85, .22]);
        F.use('metal', '#8d8f90', { rough: .5, metal: .5, fine: true });
        F.tube([x1 + .4, y0 + .3, 0], [x1 + .4, y0 + .4, .3], .02, 4);
      }
      else if (t.laundry && f && q > .3 && q < .3 + t.laundry)
        washing(F, r, x0 - .3, Math.min(x1 + .9, i * bw + bw), y0 - .1);
      if (f && t.oriels && r() < t.oriels)
        oriel(F, x0 - .25, x1 + .25, y0 - .1, y1 + .15);
      else if (t.screens && r() < t.screens) {
        F.use(F.city === 'dubai' ? 'mashrabiya' : 'panjara', '#ffffff', { rough: .8, fine: true });
        F.face(x0 - .04, y0 - .04, x1 + .04, y1 + .04, .05);
        F.use('planks', '#ffffff');
        for (const y of [y0 - .1, y1])
          F.box(x0 - .1, y, 0, x1 + .1, y + .1, .1, 'lrtb');
      }
      if (t.guards && f === 0 && r() < t.guards) {
        F.use('guard', '#ffffff', { rough: .5, metal: .3, fine: true });
        F.face(x0 - .05, y0 - .05, x1 + .05, y1 + .05, .09);
      }
    }
}

// The lowest floor of a house without shops: its door, posters, meters.
function street(o) {
  const { F, town, e, t, r } = o;
  const { w, bays, bw, open } = e;
  const wide = open[0];
  if (t.doors && !w.house.door && e.L > 4) {
    w.house.door = true;
    o.door = Math.floor(r() * bays);
    doorway(F, town, e, (o.door + .5) * bw, [wide, w.y0 + open[2] + open[1]], r);
  }
  const pier = bw - wide - 2 * o.half;
  for (let i = 1; i < bays; i++) {
    const x = i * bw;
    const y = town.pave(e, x);
    const q = r();
    if (pier < .8 || i === o.door || i === o.door + 1)
      continue;
    if (q < (t.posters || 0)) {
      F.useSign('poster', Math.floor(r() * 16), { rough: .8, fine: true });
      const n = pier > 1.35 && r() < .6 ? 2 : 1;
      const y0 = y + 1.05 + r() * .4;
      for (let k = 0; k < n; k++)
        F.face(x + (k - n / 2) * .62 + .02, y0, x + (k - n / 2) * .62 + .6, y0 + .74, .012);
    }
    else if (q < (t.posters || 0) + (t.tags || 0)) {
      const long = Math.min(pier * .95, 1.8);
      F.useSign('tag', Math.floor(r() * 8), { fine: true, letters: true, tint: SPRAY[Math.floor(r() * SPRAY.length)], rough: .7 });
      F.face(x - long / 2, y + 1.1, x + long / 2, y + 1.1 + long / 4, .012);
    }
    else if (q > .86) {
      F.use('meters', '#ffffff', { fine: true, rough: .6 });
      F.face(x - .38, y + .75, x + .38, y + 1.43, .1);
    }
    else if (q > .74) {
      F.use('vent', '#ffffff', { rough: .6 });
      F.face(x - .22, y + .32, x + .22, y + .62, .03);
    }
  }
}

// Bay of carved wood in front of a window.
function oriel(F, x0, x1, y0, y1) {
  const z = .6;
  F.use('planks', '#ffffff', { rough: .8 });
  F.box(x0, y0 - .32, 0, x1, y0, z, 'lrb');
  F.box(x0 - .06, y1, 0, x1 + .06, y1 + .13, z + .07, 'lrtb');
  for (const x of [x0, (x0 + x1) / 2 - .035, x1 - .07])
    F.box(x, y0, z - .07, x + .07, y1, z, 'lr');
  for (const x of [x0 + .1, x1 - .22])
    F.box(x, y0 - .62, 0, x + .12, y0 - .32, .34, 'lrb');
  F.use('mashrabiya', '#ffffff', { rough: .8, fine: true });
  F.face(x0, y0, x1, y1, z - .05);
  F.quad([x0 + .03, y0, 0], [x0 + .03, y0, z - .05], [x0 + .03, y1, z - .05], [x0 + .03, y1, 0]);
  F.quad([x1 - .03, y0, z - .05], [x1 - .03, y0, 0], [x1 - .03, y1, 0], [x1 - .03, y1, z - .05]);
}

// Steel stairs outside the wall: two flights for every floor, one behind the other, with a landing at both ends.
function stairs({ F, e, r, eye }) {
  const { w, L, fh, foot } = e;
  const n = Math.min(e.floors, 13);
  const wide = 3.7;
  const x0 = r() < .5 ? .3 : L - wide - .3;
  const x1 = x0 + wide;
  const [a, b] = [x0 + .8, x1 - .8];
  const [z0, z1, z2] = [.3, .95, 1.6];
  const tint = STEEL[Math.floor(r() * STEEL.length)];
  const steel = () => F.use('metal', tint, { rough: .6, metal: .35 });
  const rails = () => F.use('bars', tint, { rough: .6, metal: .35, fine: true });
  const flight = (ya, yb, za, zb) => {
    F.quad([a, ya - .24, zb], [b, yb - .24, zb], [b, yb, zb], [a, ya, zb]);
    F.quad([a, ya, zb], [b, yb, zb], [b, yb, za], [a, ya, za], false);
    F.dim = .5;
    F.quad([a, ya - .24, za], [b, yb - .24, za], [b, yb - .24, zb], [a, ya - .24, zb], false);
    F.dim = 1;
  };
  steel();
  const high = w.y0 + (n - 1) * fh + 1;
  for (const x of [x0 + .05, x1 - .05])
    for (const z of [.06, z2 - .05])
      F.tube([x, foot, z], [x, high, z], .05, 4);
  for (let f = 1; f < n; f++) {
    const y = w.y0 + f * fh;
    const half = y - fh / 2;
    if (y + 1 < eye)
      continue;
    steel();
    F.box(x0, y - .1, 0, a, y, z2, 'lrtb');
    F.box(b, half - .1, z0, x1, half, z2, 'lrtb');
    flight(y, half, z1, z2);
    flight(y - fh, half, z0, z1);
    rails();
    F.quad([a, y, z2], [b, half, z2], [b, half + 1, z2], [a, y + 1, z2]);
    F.face(x0, y, a, y + 1, z2);
    F.face(b, half, x1, half + 1, z2);
    F.quad([x0, y, 0], [x0, y, z2], [x0, y + 1, z2], [x0, y + 1, 0]);
    F.quad([x1, half, z2], [x1, half, z0], [x1, half + 1, z0], [x1, half + 1, z2]);
  }
}

// Tall sign of a hotel across the pavement, its letters one above the other.
function upright({ F, e, top, r }) {
  const h = Math.min(6.4, (e.w.h - 2) * .7);
  const x = r() < .5 ? .5 : e.L - .5;
  const y = Math.min(top - h - 1.5, e.w.y0 + 1.2);
  const [z0, z1] = [.35, .35 + h / 7.6];
  F.use('metal', '#1e2022', { rough: .45, metal: .5 });
  F.box(x - .11, y - .08, z0 - .06, x + .11, y + h + .08, z1 + .06, 'lrtb');
  for (const v of [.12, .88])
    F.tube([x, y + h * v, 0], [x, y + h * v, z0], .045, 5);
  F.useSign('board', 11, { rough: .4, glow: F.night ? .8 : .12 });
  F.quad([x + .116, y, z0], [x + .116, y + h, z0], [x + .116, y + h, z1], [x + .116, y, z1]);
  F.quad([x - .116, y + h, z0], [x - .116, y, z0], [x - .116, y, z1], [x - .116, y + h, z1]);
}

function cable({ F, e, r }) {
  const y = e.w.y0 + e.fh - .1 + r() * .3;
  const n = Math.max(2, Math.round(e.L / 3));
  F.use('metal', '#2a2c2e', { rough: .7, fine: true });
  for (let k = 0; k < n; k++)
    for (const d of [0, .07])
      F.tube([e.L * k / n, y + d, .04], [e.L * (k + 1) / n, y + d - .05 + .1 * r(), .04], .014, 3);
}

function cooler(F, x, y, r) {
  F.use('cooler', r() < .5 ? '#ffffff' : '#d9d2c0', { rough: .6 });
  F.face(x, y, x + .8, y + .54, .42);
  F.use('metal', '#d6d5ce', { rough: .6 });
  F.quad([x, y, .1], [x, y, .42], [x, y + .54, .42], [x, y + .54, .1], false);
  F.quad([x + .8, y, .42], [x + .8, y, .1], [x + .8, y + .54, .1], [x + .8, y + .54, .42], false);
  F.quad([x, y + .54, .42], [x + .8, y + .54, .42], [x + .8, y + .54, .1], [x, y + .54, .1], false);
  F.dim = .5;
  F.quad([x, y, .1], [x + .8, y, .1], [x + .8, y, .42], [x, y, .42], false);
  F.use('metal', '#55585a', { rough: .6, metal: .5, fine: true });
  for (const q of [x + .12, x + .68])
    F.tube([q, y - .02, 0], [q, y - .02, .42], .018, 4);
  F.tube([x + .7, y + .1, .1], [x + .7, y - 1.2, .03], .012, 4);
}

function washing(F, r, x0, x1, y) {
  F.use('metal', '#8d8f90', { rough: .5, metal: .5, fine: true });
  for (const x of [x0, x1])
    F.tube([x, y, 0], [x, y, .6], .012, 4);
  clothes(F, r, x0, x1, y + .02, .5);
}

// Clothes of the picture in any order on a line y metres high.
function clothes(F, r, x0, x1, y, z) {
  F.use('metal', '#8d8f90', { rough: .5, metal: .5, fine: true });
  F.tube([x0, y, z], [x1, y, z], .007, 3);
  for (let x = x0 + .15 * r(); ;) {
    const k = Math.floor(r() * (GAPS.length - 1));
    const wide = GAPS[k + 1] - GAPS[k];
    if (x + wide > x1)
      break;
    F.use('laundry', WASHED[Math.floor(r() * WASHED.length)], { fine: true, rough: .95 });
    const [u0, v0, u1, v1, long, high] = F.rect;
    const u = m => u0 + (u1 - u0) * m / long;
    F.rect = [u(GAPS[k]), v0, u(GAPS[k + 1]), v1];
    F.face(x, y - high + .03, x + wide, y + .03, z);
    x += wide + .12 * r();
  }
}

// Paper lanterns in a row on the wall of a restaurant, about as high as the road.
function lanterns({ F, e, r, eye }) {
  const f = Math.max(1, Math.ceil((eye - e.w.y0) / e.fh) + Math.floor(r() * 2));
  if (f >= e.floors)
    return;
  const y = e.w.y0 + f * e.fh + .2;
  const n = Math.max(3, Math.round(e.L / 1.4));
  F.use('metal', '#2a2c2e', { rough: .7, fine: true });
  F.tube([.2, y + .58, .5], [e.L - .2, y + .58, .5], .015, 4);
  F.use('lantern', '#ffffff', { rough: .8, glow: 1, fine: true });
  for (let i = 0; i < n; i++) {
    const x = .3 + (e.L - .6) * (i + .5) / n;
    F.face(x - .21, y, x + .21, y + .56, .5);
    F.quad([x, y, .71], [x, y, .29], [x, y + .56, .29], [x, y + .56, .71]);
  }
}

// Gallery of carved wood before two or three windows of the highest floor, with a roof of its own.
function gallery({ F, e, r, top }) {
  const n = Math.min(e.bays, 2 + Math.floor(r() * 2));
  const x0 = Math.floor(r() * (e.bays - n + 1)) * e.bw + .15;
  const x1 = x0 + n * e.bw - .3;
  const y = e.w.y0 + (e.floors - 1) * e.fh + .06;
  const z = 1.05;
  const roof = Math.min(y + 2.6, top - .5);
  if (y - e.foot < 2.5)
    return;
  F.use('planks', '#d8c8b8', { rough: .85 });
  F.box(x0, y - .16, 0, x1, y, z, 'lrtb');
  F.box(x0 - .06, roof, 0, x1 + .06, roof + .14, z + .06, 'lrb');
  F.quad([x0 - .2, roof + .13, z + .3], [x1 + .2, roof + .13, z + .3], [x1 + .2, roof + .42, 0], [x0 - .2, roof + .42, 0]);
  F.dim = .4;
  F.quad([x1 + .2, roof + .12, z + .3], [x0 - .2, roof + .12, z + .3], [x0 - .2, roof + .4, 0], [x1 + .2, roof + .4, 0]);
  F.dim = 1;
  const posts = n + 1;
  for (let i = 0; i <= posts; i++) {
    const x = x0 + .07 + (x1 - x0 - .14) * i / posts;
    F.tube([x, y, z - .07], [x, roof, z - .07], .055, 6, .04);
    F.box(x - .17, roof - .15, z - .12, x + .17, roof, z - .02, 'lrb');
    F.box(x - .06, y - .5, 0, x + .06, y - .16, .55, 'lrb');
  }
  F.use('aivan', '#ffffff', { rough: .8, fine: true });
  F.rail(x0 + .04, x1 - .04, y, .95, z - .07);
}

function pipe({ F, e, top, r }) {
  const x = r() < .5 ? .17 : e.L - .17;
  const z = .1;
  F.use('metal', F.city === 'paris' ? '#6f767a' : '#7d7f7c', { rough: .55, metal: .4, fine: true });
  F.tube([x, e.foot + .2, z], [x, top - .5, z], .052, 5);
  F.box(x - .12, top - .75, .02, x + .12, top - .5, .2, 'lrb');
  for (let y = e.foot + 1.6; y < Math.min(top - 1, e.foot + 12); y += 2.6)
    F.box(x - .075, y, 0, x + .075, y + .05, .16, 'lr');
}
