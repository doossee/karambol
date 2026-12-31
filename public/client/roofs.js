import { seeded } from './kit.js';
import { STYLE, inside } from './city.js';
import { roofTiles } from './skins.js';

// What stands on flat roofs and breaks the line of the houses against the sky. A number is the share of roofs that have the thing.
// room: machine room over the stairs. tank: barrel on legs. cistern: small tanks of dwellings. units: coolers. stacks: chimneys on
// so many sides. rods: bare steel of a floor that was never built. sign: lit board on a frame, bill: poster of an advertisement.
const ROOFS = {
  paris: {
    stone: { stacks: 3, aerial: .3 },
    office: { room: .9, units: .7 },
  },
  newyork: {
    brick: { room: .75, tank: .5, units: .4, aerial: .3 },
    stone: { room: .9, tank: .4, units: .5 },
    office: { room: 1, units: .8, tank: .1, mast: .2 },
    glass: { room: .8, spire: .35 },
  },
  tokyo: {
    block: { room: .8, cistern: .4, units: .5, aerial: .5, sign: .22, bill: .08 },
    office: { room: .9, units: .8, sign: .2, bill: .12, mast: .25 },
    glass: { room: .8, spire: .2 },
  },
  samarkand: {
    mud: { cistern: .16, aerial: .5, pipe: .6 },
    block: { room: .6, aerial: .8, pipe: .5 },
  },
  dubai: {
    mud: { cistern: .4, aerial: .3 },
    block: { room: .9, units: .8, cistern: .3 },
    office: { room: 1, units: .5, mast: .2 },
    glass: { room: .7, spire: .5 },
  },
  rio: {
    favela: { cistern: .8, rods: .4, aerial: .5 },
    block: { room: .9, cistern: .25, aerial: .5, sign: .04 },
  },
};
const CRANES = { paris: 2, newyork: 3, tokyo: 3, samarkand: 1, dubai: 5, rio: 2 };
const STEEL = '#8d9294';
// Metres from the road up to which roofs have aerials and pots of a round shape, tanks and coolers, chimneys and rooms.
const NEAR = 160;
const MID = 380;
const FAR = 620;

// Metres from a place to the outline, negative outside of it.
export function clearance(P, x, z) {
  let within = false;
  let best = 1e9;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [x0, z0] = P[j];
    const [x1, z1] = P[i];
    if (z0 > z !== z1 > z && x < (x0 - x1) * (z - z1) / (z0 - z1) + x1)
      within = !within;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - x0 - dx * t, z - z0 - dz * t));
  }
  return within ? best : -best;
}

// Roof as a plan of its own: middle c, x along its longest side.
class Plan {
  constructor(poly) {
    let long = 0;
    this.c = [0, 0];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      this.c[0] += p[0] / poly.length;
      this.c[1] += p[1] / poly.length;
      if (l > long) {
        long = l;
        this.tx = (q[0] - p[0]) / l;
        this.tz = (q[1] - p[1]) / l;
      }
    });
    this.P = poly.map(([x, z]) => {
      const a = x - this.c[0];
      const b = z - this.c[1];
      return [a * this.tx + b * this.tz, b * this.tx - a * this.tz];
    });
    this.taken = [];
  }
  world(x, z) {
    return [this.c[0] + this.tx * x - this.tz * z, this.c[1] + this.tz * x + this.tx * z];
  }
  // The roomiest of a few places by lot: [x, z, free metres around it], or null where the thing would hang over the edge.
  place(r, need, tries = 6, most = need) {
    const X = this.P.map(p => p[0]);
    const Z = this.P.map(p => p[1]);
    const [x0, x1, z0, z1] = [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)];
    let best = null;
    for (let i = 0; i < tries && !(best?.[2] >= most); i++) {
      const x = x0 + (x1 - x0) * r();
      const z = z0 + (z1 - z0) * r();
      const free = Math.min(clearance(this.P, x, z), ...this.taken.map(t => Math.hypot(t[0] - x, t[1] - z) - t[2]));
      if (free > need && free > (best?.[2] || 0))
        best = [x, z, free];
    }
    if (best)
      this.taken.push([best[0], best[1], Math.min(best[2], most)]);
    return best;
  }
}

// Fills the roofs that town.roof() was told the style of. Large rooms become walls of the town, the rest goes into F.
export function roofs(F, town, low) {
  const things = ROOFS[F.city];
  if (!things)
    return;
  for (const roof of town.hips)
    hip(F, roof, low);
  const nodes = [];
  for (let i = 0; i < F.road.N; i += 8)
    nodes.push([F.road.X[i], F.road.Z[i]]);
  const sites = [];
  for (const l of [...town.lids]) {
    const t = things[l.style];
    if (!t)
      continue;
    const plan = new Plan(l.poly);
    if (l.own && town.list.some(w => Math.abs(w.y0 - l.y) < 1.5 && !w.kind && w.poly !== l.poly && inside(w.poly, ...plan.c)))
      continue;
    const d = Math.sqrt(nodes.reduce((b, [x, z]) => Math.min(b, (x - plan.c[0]) ** 2 + (z - plan.c[1]) ** 2), 1e12));
    if (d > FAR && l.h < 55 || d > 1800)
      continue;
    const o = { F, town, l, t, plan, d, r: seeded(Math.round(l.seed * 99991) + Math.round(plan.c[0] * 3 + plan.c[1])), y: l.y };
    if (l.h > 16 && l.h < 110 && d > 90 && d < 460 && !l.own)
      sites.push(o);
    if (!low || l.h > 55)
      roof(o, low);
  }
  const used = [];
  for (const o of sites.sort((a, b) => a.l.seed - b.l.seed)) {
    if (used.length === CRANES[F.city])
      break;
    if (used.some(c => Math.hypot(c[0] - o.plan.c[0], c[1] - o.plan.c[1]) < 260))
      continue;
    used.push(o.plan.c);
    crane(o);
  }
}

function roof(o, low) {
  const { F, l, t, plan, d, r } = o;
  const tall = l.h > 55;
  const at = p => F.stand(...plan.world(p[0], p[1]), plan.tx, plan.tz);
  if (t.spire && l.h > 90 && r() < t.spire) {
    const p = plan.place(r, 1, 8, 6);
    if (p) {
      at(p);
      spire(o, l.h * (.07 + .1 * r()));
    }
  }
  if (tall && (F.night || d < NEAR))
    for (const p of plan.P.filter((q, i) => i % Math.ceil(plan.P.length / 4) === 0)) {
      at([p[0] * .97, p[1] * .97]);
      lamp(F, 0, o.y + .7, 0);
    }
  if (t.room && !l.own && r() < t.room)
    room(o, tall);
  if (low)
    return;
  if (t.stacks && !l.own)
    stacks(o);
  for (const [name, need, build] of [['tank', 2.2, tank], ['mast', 1.5, mast]])
    if (t[name] && !l.own && r() < t[name]) {
      const p = plan.place(r, need);
      if (p) {
        at(p);
        build(o);
      }
    }
  if ((t.sign || t.bill) && l.h > 9 && l.h < 60 && d < 330)
    advert(o);
  if (d > MID)
    return;
  if (t.units && !l.own && r() < t.units)
    for (let k = 1 + Math.floor(r() * 3); k; k--) {
      const p = plan.place(r, 1.5);
      if (p) {
        at(p);
        unit(o);
      }
    }
  if (t.cistern && r() < t.cistern)
    for (let k = 1 + Math.floor(r() * 2.5); k; k--) {
      const p = plan.place(r, .7);
      if (p) {
        at(p);
        cistern(o);
      }
    }
  if (d > NEAR)
    return;
  if (t.aerial && r() < t.aerial) {
    const p = plan.place(r, .4);
    if (p) {
      at(p);
      aerial(o);
    }
  }
  if (t.pipe && r() < t.pipe) {
    const p = plan.place(r, .5);
    if (p) {
      at(p);
      F.use('metal', '#9a9c9a', { rough: .5, metal: .5 });
      F.tube([0, o.y - .1, 0], [0, o.y + 1.5, 0], .07, 6);
      F.tube([0, o.y + 1.62, 0], [0, o.y + 1.5, 0], .02, 6, .16);
      F.tube([0, o.y + 1.62, 0], [0, o.y + 1.72, 0], .16, 6, .02);
    }
  }
  if (t.rods && r() < t.rods)
    rods(o);
}

// Hipped roof: slopes and boards under the eaves where the house was built without them, ridge tiles and gutters.
function hip(F, { poly, rim, top, y0, y1, col }, low) {
  const tiles = roofTiles(F.city);
  const [x, z] = poly[0];
  F.stand(x, z, 1, 0);
  const at = (p, y) => [p[0] - x, y, p[1] - z];
  poly.forEach((p, i) => {
    const j = (i + 1) % poly.length;
    if (tiles) {
      F.use(tiles, col, { rough: .38 });
      F.slope(at(rim[j], y0), at(rim[i], y0), at(top[i], y1), at(top[j], y1));
      F.use('planks', '#c8b8a4', { rough: .9, dim: .5 });
      F.quad(at(poly[j], y0 - .02), at(p, y0 - .02), at(rim[i], y0 - .02), at(rim[j], y0 - .02));
    }
    if (low)
      return;
    F.use('paint', col, { rough: .7 });
    F.tube(at(rim[i], y0 + .05), at(top[i], y1 + .05), .11, 6);
    F.tube(at(top[i], y1 + .05), at(top[j], y1 + .05), .13, 6);
    F.use('metal', '#7a7e7e', { rough: .5, metal: .5 });
    F.tube(at(rim[i], y0 - .02), at(rim[j], y0 - .02), .065, 5);
  });
}

function lamp(F, x, y, z) {
  F.use('paint', '#ff2412', { glow: 1, rough: .4 });
  F.box(x - .28, y, z - .28, x + .28, y + .5, z + .28, 'lrtk');
}

// Rooms on top: of a tower they are one or two storeys with windows and a smaller block for machines, else a hut over the stairs.
function room({ town, l, plan, r, y }, tall) {
  const p = plan.place(r, 1.9, 10, tall ? 14 : 5);
  if (!p)
    return;
  const wide = .78 + .1 * r();
  const block = (k, y0, h, kind) => {
    const a = p[2] * wide * k;
    const b = p[2] * Math.sqrt(1 - wide * wide) * k;
    const rect = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, z]) => plan.world(p[0] + x, p[1] + z));
    town.walls(l.style, rect, y0, h, l.wall, l.seed, { kind, foot: y - 3 });
    town.roof(rect, y0 + h - (kind ? 0 : .3), '#8a8883');
  };
  if (!tall) {
    block(1, y - .3, 2.9 + r() * .8, 3);
    return;
  }
  const h = STYLE[l.style].floor * (1 + Math.floor(r() * 2.4));
  block(1, y - .3, h, 0);
  block(.62, y + h - .6, 2.4 + r() * 2.5, 3);
}

// Chimneys stand on the party walls: a long low block and a row of clay pots.
function stacks({ F, l, t, plan, d, r, y }) {
  const P = l.poly;
  const start = Math.floor(r() * P.length);
  let left = t.stacks;
  for (let k = 0; k < P.length && left; k++) {
    const p = P[(start + k * 2) % P.length];
    const q = P[(start + k * 2 + 1) % P.length];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 4)
      continue;
    left--;
    const [tx, tz] = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    const m = .35 + .3 * r();
    const w = Math.min(1.1 + r() * 1.1, L * .3);
    const h = y + 1.3 + r() * 1.1;
    F.stand(p[0] + (q[0] - p[0]) * m - tz * .55, p[1] + (q[1] - p[1]) * m + tx * .55, tx, tz);
    F.use('stone', ['#c9b79c', '#b8a48c', '#a8745a', '#d6c8b0'][Math.floor(r() * 4)], { rough: .95 });
    F.box(-w, y - 2.4, -.32, w, h, .32, 'lrtk');
    F.box(-w - .07, h, -.39, w + .07, h + .12, .39, 'lrtbk');
    F.use('paint', '#a85c3c', { rough: .9 });
    const n = Math.max(2, Math.round(w * 2 / (d < NEAR ? .42 : .8)));
    for (let i = 0; i < n; i++) {
      const x = -w + (i + .5) * w * 2 / n;
      const up = .42 + .3 * r();
      F.tube([x, h + .1, 0], [x, h + .1 + up, 0], .15, d < NEAR ? 6 : 3, .1);
    }
  }
}

function tank({ F, d, r, y }) {
  const R = 1.45 + .45 * r();
  const H = 2.7 + r() * .9;
  const leg = 2 + r() * 2.2;
  const n = d < NEAR ? 14 : 7;
  const s = R * .72;
  const base = y + leg;
  F.use('metal', '#3d3a37', { rough: .7, metal: .4 });
  const legs = [[-s, -s], [s, -s], [s, s], [-s, s]];
  legs.forEach(([x, z], i) => {
    const [u, v] = legs[(i + 1) % 4];
    F.tube([x, y - .2, z], [x, base, z], .1, 4);
    if (d < NEAR * 2)
      F.tube([x, y + .1, z], [u, base - .1, v], .035, 3);
  });
  F.box(-R, base, -R, R, base + .16, R, 'lrtbk');
  F.use('planks', '#c7b8a6', { rough: .95 });
  F.tube([0, base + .16, 0], [0, base + .16 + H, 0], R, n);
  F.use('metal', '#4a4642', { rough: .7, metal: .3 });
  F.tube([0, base + .1 + H, 0], [0, base + .16 + H + R * .62, 0], R * 1.1, n, .06);
  if (d < NEAR)
    for (const k of [.12, .36, .62, .88])
      F.tube([0, base + .16 + H * k, 0], [0, base + .2 + H * k, 0], R + .025, n);
}

function mast({ F, l, r, y }) {
  const h = 7 + r() * 9;
  F.use('metal', '#b8bcbd', { rough: .5, metal: .5 });
  F.tube([0, y, 0], [0, y + h, 0], .16, 5, .05);
  for (let k = 0; k < 4; k++) {
    const v = y + h * (.45 + k * .14);
    F.tube([-.7 + k * .1, v, 0], [.7 - k * .1, v, 0], .04, 3);
    F.box(-.8 + k * .1, v - .5, -.1, -.6 + k * .1, v + .5, .1, 'lrtbk');
  }
  if (l.h > 40)
    lamp(F, 0, y + h, 0);
}

function spire({ F, y }, h) {
  F.use('metal', '#c4ccd0', { rough: .3, metal: .7 });
  F.tube([0, y, 0], [0, y + h * .45, 0], h * .035, 8, h * .02);
  F.tube([0, y + h * .45, 0], [0, y + h, 0], h * .014, 6, .06);
  lamp(F, 0, y + h * .46, 0);
}

function unit({ F, d, r, y }) {
  const w = 1 + r() * .7;
  F.use('metal', ['#c9cbc9', '#a9adae', '#d6d4cc'][Math.floor(r() * 3)], { rough: .6, metal: .25 });
  F.box(-w, y + .25, -.6, w, y + 1.45, .6, 'lrtk');
  if (d > NEAR)
    return;
  F.use('slats', '#7f8486', { rough: .6, metal: .3 });
  for (const v of [.42, .9])
    F.face(-w + .12, y + v, w - .12, y + v + .44, .612);
  F.use('metal', '#4d5254', { rough: .6, metal: .4 });
  for (const x of [-w * .5, w * .5])
    F.tube([x, y + 1.45, 0], [x, y + 1.62, 0], .42, 8);
}

function cistern({ F, d, r, y }) {
  const blue = F.city === 'rio' && r() < .7;
  const R = .5 + r() * .25;
  const h = .8 + r() * .4;
  const n = d < NEAR ? 9 : 5;
  F.use('paint', blue ? '#2f6ea6' : F.city === 'rio' ? '#b9b4aa' : '#e2e0d8', { rough: .55 });
  const y0 = y + (r() < .5 ? .6 : .05);
  F.tube([0, y0, 0], [0, y0 + h, 0], R * .9, n, R);
  F.tube([0, y0 + h, 0], [0, y0 + h + .14, 0], R * 1.06, n, .05);
  if (y0 > y + .3) {
    F.use('concrete', '#b5aea2');
    F.box(-R, y, -R * .8, R, y0, R * .8, 'lrtk');
  }
}

function aerial({ F, r, y }) {
  const h = 2.2 + r() * 2;
  F.use('metal', STEEL, { rough: .5, metal: .5 });
  F.tube([0, y, 0], [0, y + h, 0], .025, 4);
  const w = .5 + r() * .3;
  for (const [v, k] of [[h, 1], [h - .5, .8]]) {
    F.tube([-w * k, y + v, 0], [w * k, y + v, 0], .016, 3);
    for (let i = 0; i < 5; i++) {
      const x = -w * k + i * w * k / 2;
      F.tube([x, y + v, -.32 + i * .03], [x, y + v, .32 - i * .03], .01, 3);
    }
  }
}

function rods({ F, plan, r, y }) {
  for (const [x, z] of plan.P) {
    if (r() < .3)
      continue;
    const [X, Z] = plan.world(x * .96, z * .96);
    F.stand(X, Z, plan.tx, plan.tz);
    F.use('concrete', '#a49c90');
    F.box(-.14, y - .1, -.14, .14, y + .7 + .5 * r(), .14, 'lrtk');
    F.use('metal', '#6a4030', { rough: .9 });
    for (const [a, b] of [[-.09, -.09], [.09, -.09], [.09, .09], [-.09, .09]])
      F.tube([a, y + .5, b], [a + (r() - .5) * .1, y + 1.5 + r() * .5, b + (r() - .5) * .1], .012, 3);
  }
}

// Boards face the road: they stand on the side of the roof that looks at it.
function advert({ F, l, t, d, r, y }) {
  const q = r();
  if (q > (t.sign || 0) + (t.bill || 0))
    return;
  const P = l.poly;
  let side = null;
  P.forEach((b, i) => {
    const a = P[(i + 1) % P.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [tx, tz] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const to = F.toRoad(mx, mz);
    const facing = (to[0] - mx) * -tz + (to[1] - mz) * tx;
    if (L > 7 && facing > d * .5 && L > (side?.L || 0))
      side = { L, tx, tz, mx, mz };
  });
  if (!side)
    return;
  F.stand(side.mx + side.tz * .7, side.mz - side.tx * .7, side.tx, side.tz);
  const long = q < (t.sign || 0);
  const w = long ? Math.min(12, side.L * .85) : Math.min(6, side.L * .7);
  const h = long ? w / 7.6 : w * 1.24;
  const up = y + 1.1;
  F.use('metal', '#2b2e31', { rough: .6, metal: .4 });
  F.box(-w / 2 - .12, up - .12, -.22, w / 2 + .12, up + h + .12, -.02, 'lrtbk');
  const n = Math.max(2, Math.round(w / 2.2));
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + w * i / n;
    F.tube([x, y - .3, -.12], [x, up, -.12], .05, 4);
    F.tube([x, y - .3, -1.5], [x, up + h * .7, -.2], .04, 3);
  }
  F.useSign(long ? 'board' : 'poster', Math.floor(r() * (long ? 15 : 16)), { rough: .4, glow: F.night ? .8 : .1 });
  F.face(-w / 2, up, w / 2, up + h, 0);
}

// Lattice of four bars and crossing struts between two points; w: half its width.
function lattice(F, a, b, w, step) {
  const upright = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]);
  const at = (t, i) => {
    const s = [[-w, -w], [w, -w], [w, w], [-w, w]][i % 4];
    const p = [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t);
    return upright ? [p[0] + s[0], p[1], p[2] + s[1]] : [p[0], p[1] + s[0], p[2] + s[1]];
  };
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const n = Math.max(1, Math.round(L / step));
  for (let i = 0; i < 4; i++) {
    F.tube(at(0, i), at(1, i), .11, 4);
    for (let k = 0; k < n; k++)
      F.tube(at(k / n, k % 2 ? i : i + 1), at((k + 1) / n, k % 2 ? i + 1 : i), .055, 3);
  }
}

function crane({ F, plan, r, y }) {
  const turn = r() * 6.28;
  F.stand(...plan.c, Math.cos(turn), Math.sin(turn));
  const H = y + 24 + r() * 14;
  const jib = 34 + r() * 14;
  F.use('metal', ['#c9971f', '#b8402a', '#c8c6be'][Math.floor(r() * 3)], { rough: .6, metal: .2 });
  lattice(F, [0, y - 1, 0], [0, H, 0], .8, 2.2);
  lattice(F, [-13, H + 1, 0], [jib, H + 1, 0], .55, 2);
  lattice(F, [0, H + 1.5, 0], [0, H + 8, 0], .35, 2);
  for (const x of [-12, jib * .45, jib * .85])
    F.tube([0, H + 8, 0], [x, H + 1.6, 0], .06, 3);
  F.box(.9, H - 1.8, -.8, 2.7, H + .2, .8, 'lrtbk');
  F.use('concrete', '#9a958c');
  F.box(-13, H - 1.4, -.9, -10, H + 1, .9, 'lrtbk');
  F.use('metal', '#2b2e31', { rough: .6 });
  const hook = jib * (.4 + .4 * r());
  F.tube([hook, H + .4, 0], [hook, H - 9, 0], .05, 3);
  F.box(hook - .3, H - 9.9, -.2, hook + .3, H - 9, .2, 'lrtbk');
  lamp(F, 0, H + 8, 0);
  lamp(F, jib, H + 1.7, 0);
}
