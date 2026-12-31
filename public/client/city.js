import * as THREE from 'three';
import { getTrack } from '../shared/tracks.js';
import { seeded } from './kit.js';
import { model } from './models.js';
import { tex } from './assets.js';
import { surfaces } from './facade.js';
import { skin } from './skins.js';
import { Fronts } from './fronts.js';
import { PHONE } from './phone.js';
import { ground } from './shopfronts.js';
import { upper } from './trims.js';
import { roofs } from './roofs.js';
import { height } from '../shared/surface.js';

// Houses: plain walls whose windows, rooms and shops are cut out by the shader, so depth costs no triangles.
// open: window share of a bay (w, h) and its centre height. deep: recess, m. bay, floor: metres. tint: colours of the walls.
export const STYLE = {
  mud: { open: [.30, .46, .54], deep: .28, bay: 3.4, floor: 3.3, tint: ['#f1e3cd', '#dfcdb2', '#fbf4e6', '#cdb596', '#e8dccb', '#d8c0a4'] },
  stone: { open: [.42, .68, .50], deep: .30, bay: 2.9, floor: 3.35, tint: ['#fff8ea', '#f3e9d6', '#ece2d0', '#fffdf4', '#e6dfd2'] },
  old: {
    open: [.34, .50, .52], deep: .22, bay: 2.7, floor: 3.05, tint: ['#f4ead8', '#ecdcc0', '#e8d3c0', '#f7f3ea', '#dfd6c8', '#e6c9ae'],
  },
  old2: { open: [.40, .64, .52], deep: .24, bay: 2.8, floor: 3.5, tint: ['#8a5a44'] },
  brick: { open: [.44, .58, .52], deep: .24, bay: 3.0, floor: 3.4, tint: ['#ffffff', '#d9c0ae', '#b3a59c', '#efe0c8', '#c98f78'] },
  office: { open: [.90, .56, .54], deep: .14, bay: 3.2, floor: 3.7, tint: ['#c3c6cc', '#a4a8b0', '#d8d3c8', '#8e969f', '#b9aea2'] },
  glass: { open: [.97, .90, .50], deep: .015, bay: 1.7, floor: 3.9, tint: ['#a9c0cb', '#c9d6da', '#87a3b4', '#bdb6a6', '#9fb2b0'] },
  favela: {
    open: [.36, .42, .54], deep: .20, bay: 3.2, floor: 3.0,
    tint: ['#c98a6c', '#d9bd7a', '#8fb0b4', '#e9e2d4', '#c08a8a', '#a3b592', '#ffffff', '#f0ddc0'],
  },
  block: { open: [.72, .48, .56], deep: .55, bay: 3.6, floor: 3.1, tint: ['#efeae0', '#ddd6c9', '#cfc4b4', '#e8dcc6', '#bfc4c6'] },
};

// Walls no farther than this from the middle of the road get real shop fronts, sills and balconies, m; up to SIGHT only a crown.
const NEAR = 46;
const SIGHT = 120;
const ZINC = ['#7b8289', '#7b8289', '#6c737b', '#565c65'];
const KERB = .16;
// Side of the squares into which the walls of a town are cut for drawing, m.
const CHUNK = 700;
const KIND = { wall: 0, shop: 1, zinc: 2, plain: 3, pane: 4 };
// Attributes of the wall shader, see facade.js: numbers per vertex, and those that are kept as four bytes.
const FLOATS = { position: 3, normal: 3, uv: 2, cell: 4, open: 4, span: 4, sash: 4, view: 2 };
const BYTES = ['color', 'trim', 'wood'];

export const inside = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])
      c = !c;
  return c;
};

// Squares of the map with whatever reaches into them.
class Squares {
  constructor(size) {
    this.size = size;
    this.map = new Map();
  }
  put(item, x0, z0, x1, z1) {
    const s = this.size;
    for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++)
      for (let j = Math.floor(z0 / s); j <= Math.floor(z1 / s); j++) {
        const k = i * 65536 + j;
        const l = this.map.get(k);
        if (l)
          l.push(item);
        else
          this.map.set(k, [item]);
      }
  }
  at(x, z) {
    return this.map.get(Math.floor(x / this.size) * 65536 + Math.floor(z / this.size)) || [];
  }
}

const colour = new THREE.Color();
const HSL = {};
const cast = new THREE.Color();
const bytes = (c, tone) => {
  colour.set(c);
  if (tone) {
    colour.getHSL(HSL);
    colour.setHSL(HSL.h, HSL.s * tone[0], Math.min(1, HSL.l * tone[1]));
    if (tone[2])
      colour.multiply(cast.set(tone[2]));
  }
  colour.convertLinearToSRGB();
  return [colour.r * 255, colour.g * 255, colour.b * 255];
};

// Collects the walls of a whole town. What they look like is decided in build(), when every neighbour is known.
export class Town {
  static low = false;
  constructor(night) {
    this.night = night;
    this.list = [];
    this.lids = [];
    this.hips = [];
    this.panes = [];
  }
  // poly runs so that its area is positive in (x, z); y0 ground, h height. o.kind: 1 shop floor, 2 zinc roof with dormers,
  // 3 no windows (with o.top a zinc roof). o.top: outline of the upper edge. o.bay: metres, o.foot: height of the street.
  // o.deco: what stands out from the wall, see shell() in houses.js. o.upper: stands on another part of the same house.
  walls(style, poly, y0, h, col, seed, o = {}) {
    // The slope of a roof begins behind the crown of the house, or the sky would show between them.
    const down = o.top ? .4 : 0;
    this.list.push({ style, poly, y0: y0 - down, h: h + down, col, seed, ...o });
  }
  // o: style of the house, its height h, seed and colour of the walls, by which roofs.js puts things on the roof; own: the house brings
  // some of them itself. A lid that follows walls of the same outline belongs to them.
  roof(poly, y, col, o) {
    const w = this.list.at(-1);
    if (!o && w?.poly === poly && !w.kind)
      o = { style: w.style, h: w.h, seed: w.seed, wall: w.col, own: w.y0 > 5 };
    this.lids.push({ poly, y, col, ...o });
  }

  build(scene) {
    this.surface = surfaces(this.id, this.night, Town.low);
    this.bins = new Map();
    this.road = this.id && getTrack(this.id);
    if (this.road) {
      this.nodes = new Squares(40);
      for (let i = 0; i < this.road.N; i++)
        this.nodes.put(i, this.road.X[i], this.road.Z[i], this.road.X[i], this.road.Z[i]);
      this.fronts = new Fronts(this.id, this.night, this.road);
      roofs(this.fronts, this, Town.low);
    }
    this.houses();
    this.volumes();
    for (const w of this.list)
      this.wall(w);
    const out = [...this.meshes(), ...this.tops(), ...this.fronts?.meshes() || []];
    if (PHONE)
      this.bins.clear();
    for (const m of out)
      scene.add(m);
    return out;
  }
  // Walls that follow each other with one seed belong to one house: they share its street level and its lots.
  houses() {
    let last = null;
    for (const w of this.list) {
      if (!last || last.seed !== w.seed)
        last = { seed: w.seed, foot: 1e9, top: -1e9, lot: seeded(Math.round(w.seed * 99991) + 7) };
      w.house = last;
      last.top = Math.max(last.top, w.y0 + w.h);
      last.shop ||= w.kind === KIND.shop;
      if (!w.kind)
        last.last = w;
      if (w.kind !== KIND.plain || w.top)
        last.foot = Math.min(last.foot, w.foot ?? w.y0);
    }
  }
  volumes() {
    this.solid = new Squares(24);
    for (const w of this.list) {
      if (w.kind === KIND.plain && !w.top)
        continue;
      const X = w.poly.map(p => p[0]);
      const Z = w.poly.map(p => p[1]);
      this.solid.put(w, Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z));
    }
  }
  // Height of the highest roof over a point of the map.
  roofAt(x, z) {
    let top = -1e9;
    for (const w of this.solid.at(x, z))
      if (w.y0 + w.h > top && inside(w.poly, x, z))
        top = w.y0 + w.h;
    return top;
  }
  // Height up to which houses fill a point of the map from y upwards; what begins more than a hillside's 3 m above that does not count.
  filled(x, z, y) {
    const near = this.solid.at(x, z);
    for (let i = 0; i < near.length; i++) {
      const w = near[i];
      if (w.y0 < y + 3 && w.y0 + w.h > y && inside(w.poly, x, z)) {
        y = w.y0 + w.h;
        i = -1;
      }
    }
    return y;
  }
  // Nearest place of the road: [metres, node], or null when it is far away.
  nearest(x, z, r = 2) {
    let b = 1e9;
    let k = -1;
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++)
        for (const n of this.nodes?.at(x + i * 40, z + j * 40) || []) {
          const d = (this.road.X[n] - x) ** 2 + (this.road.Z[n] - z) ** 2;
          if (d < b) {
            b = d;
            k = n;
          }
        }
    return k < 0 ? null : [Math.sqrt(b), k];
  }
  // Houses across the street: how far and how high, as a wall sees them.
  opposite(x, z, nx, nz, foot) {
    let far = 0;
    let high = 0;
    for (const a of [-.6, 0, .6]) {
      const dx = nx - nz * a;
      const dz = nz + nx * a;
      for (let s = 6; s <= 54; s += 4) {
        const top = this.roofAt(x + dx * s, z + dz * s) - foot;
        if (top > 2) {
          high += top / 3;
          far += s;
          break;
        }
        if (s >= 54)
          far += 54;
      }
    }
    return [far / 3, high];
  }
  // Height of the pavement x metres along a wall and z metres in front of it.
  pave(e, x, z = 0) {
    const { road: t, id } = this;
    const [X, Z] = [e.p[0] + e.tx * x + e.nx * z, e.p[1] + e.tz * x + e.nz * z];
    const k = e.at[1];
    const [a, b] = [X - t.X[k], Z - t.Z[k]];
    const y = height(t, k + (a * t.TX[k] + b * t.TZ[k]) / t.ds, b * t.TX[k] - a * t.TZ[k], true) + KERB;
    return id !== 'tokyo' && Math.abs(y - e.foot) < 1.5 ? y : e.foot + .1;
  }
  // Houses on a slope may stand on a high foundation: no street passes their lowest floor.
  hangs(e) {
    return this.id !== 'tokyo' && e.foot - this.road.Y[e.at[1]] > 1.5 + e.at[0] * .08;
  }
  // Which walls are seen from the road: those up to `reach` that do not turn their back on it and rise above it to the height `top`.
  seen(p, q, top, reach = NEAR) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const x = (p[0] + q[0]) / 2;
    const z = (p[1] + q[1]) / 2;
    const at = this.nearest(x, z);
    if (!at || at[0] > reach || this.road.Y[at[1]] > top)
      return false;
    return ((q[0] - p[0]) * (this.road.Z[at[1]] - z) - (q[1] - p[1]) * (this.road.X[at[1]] - x)) / L > -.35 * at[0];
  }
  // How a moulding goes on round the ends of a wall: metres it gets longer for each metre it stands out, null where it stops.
  turns({ w, tx, tz, nx, nz }, i) {
    const P = w.poly;
    const n = P.length;
    const end = (q, p, s) => {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < .05 || !this.seen(p, q, w.y0 + w.h))
        return null;
      const [mx, mz] = [-(q[1] - p[1]) / L, (q[0] - p[0]) / L];
      const c = mx * nx + mz * nz;
      return c < -.5 ? null : s * (mx * tx + mz * tz) / (1 + c);
    };
    return [end(P[(i + 1) % n], P[(i + 2) % n], -1), end(P[(i + n - 1) % n], P[i], 1)];
  }
  // What a house has drawn by lot from the forms of its city; all its walls share it.
  form(w) {
    const k = skin(this.id, w.style);
    w.house.form ||= this.draw(w.house, k);
    return { s: STYLE[w.style], k, f: w.house.form };
  }
  draw({ lot, top, foot }, k) {
    const pick = l => Array.isArray(l) ? l[Math.floor(lot() * l.length)] : l;
    const f = {
      look: pick(k.look), sash: pick(k.sash), wood: pick(k.wood), trim: k.trim, wide: .92 + .16 * lot(), high: .95 + .1 * lot(),
      board: pick(k.shop), joinery: pick(k.shop), zinc: pick(ZINC), panel: k.panel && lot() < .6 ? pick(k.panel) : null,
      buff: k.buff && lot() < .4 ? pick(k.buff) : null,
    };
    if (k.iron && top - foot < 36 && lot() < k.iron.share) {
      f.buff = f.trim = pick(k.iron.paint);
      Object.assign(f, { iron: true, look: k.iron.look, wide: k.iron.wide });
    }
    return f;
  }
  // Colour of a wall, and in alpha how much of its picture's own colour stays.
  tint({ w, k, f }) {
    return f.buff ? [...bytes(f.buff), 30] : [...bytes(w.col, k.tone), 255];
  }
  wall(w) {
    const { s, k, f } = this.form(w);
    const n = w.poly.length;
    const kind = w.kind || 0;
    const floors = kind ? 1 : Math.max(1, Math.round(w.h / s.floor));
    const fh = w.h / floors;
    const rim = w.top || w.poly;
    const zinc = kind === KIND.zinc || kind === KIND.plain && !!w.top;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const p = w.poly[j];
      const q = w.poly[i];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < .05)
        continue;
      const tx = (q[0] - p[0]) / L;
      const tz = (q[1] - p[1]) / L;
      const nx = -tz;
      const nz = tx;
      const mx = (p[0] + q[0]) / 2;
      const mz = (p[1] + q[1]) / 2;
      const e = { w, s, k, f, p, q, L, tx, tz, nx, nz, mx, mz, y0: w.y0, floors, fh, foot: w.house.foot, kind: zinc ? KIND.zinc : kind };
      if (!zinc && kind !== KIND.plain) {
        const beside = t => this.filled(p[0] + tx * L * t + nx * .6, p[1] + tz * L * t + nz * .6, w.y0);
        const low = Math.min(beside(.15), beside(.5), beside(.85));
        if (low > w.y0 + w.h - .4)
          continue;
        // A party wall has no windows where it shows above the neighbour; towers and their upper parts have them.
        e.blind = low > w.y0 + w.h * .45 && !w.upper && w.h < 40;
        if (e.blind)
          e.y0 = low - .5;
      }
      const bays = Math.max(1, Math.round(L / (w.bay || s.bay)));
      e.bays = bays;
      e.bw = L / bays;
      e.at = this.nearest(mx, mz);
      e.view = e.at && e.at[0] < 90 && !zinc ? this.opposite(mx, mz, nx, nz, e.foot) : [24, 9];
      const seen = this.fronts && this.seen(p, q, w.y0 + w.h);
      if (seen)
        e.turn = this.turns(e, i);
      if (seen && kind === KIND.shop) {
        if (this.hangs(e))
          e.kind = KIND.wall;
        else if (!Town.low) {
          ground(this.fronts, this, e);
          continue;
        }
      }
      e.open = this.cut(e);
      this.face(e, rim[j], rim[i]);
      if (kind || !this.fronts)
        continue;
      const front = w.deco?.front.includes(p) && w.deco.front.includes(q);
      if (front)
        e.at ||= this.nearest(mx, mz, 6);
      if (seen)
        upper(this.fronts, this, e, !Town.low);
      else if (e.at && (front || w === w.house.last && this.seen(p, q, w.y0 + w.h, SIGHT))) {
        e.turn = [null, null];
        upper(this.fronts, this, e, false);
      }
    }
  }
  // Opening in every bay and floor of a wall: width, height, height of its sill and depth, m.
  cut({ w, s, f, bw, fh, kind, blind }) {
    if (kind === KIND.shop)
      return [bw - .7, w.h - 1.5, .5, .3];
    if (kind === KIND.zinc && w.kind === KIND.zinc)
      return [bw * .38, w.h * .52, w.h * .16, .25];
    if (kind || blind || bw < 1.2)
      return [0, 0, 0, 0];
    const wide = Math.min(s.open[0] * f.wide, .94) * bw;
    const high = Math.min(s.open[1] * f.high, .92) * fh;
    return [wide, high, s.open[2] * fh - high / 2, s.deep];
  }
  // One flat piece of wall with its windows. a, b: ends of its upper edge.
  face(e, a, b) {
    const { w, k, f, p, q, bays, bw, open } = e;
    const floors = e.blind ? 1 : e.floors;
    const y1 = w.y0 + w.h;
    const fh = e.blind ? y1 - e.y0 : e.fh;
    const shop = e.kind === KIND.shop;
    const sash = shop ? [Math.max(1, Math.round(bw / 1.8)), 1, .03, 0] : f.sash;
    const kind = e.kind === KIND.plain || e.blind ? KIND.plain : e.kind;
    const u = Math.round(Math.abs(p[0] * 7 + p[1] * 13)) % 29;
    const P = [[p[0], e.y0, p[1]], [q[0], e.y0, q[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]];
    this.quad(e.blind ? k.gable : f.look, P, [e.nx, w.lean || 0, e.nz], [u, 0, u + bays, floors], {
      cell: [bw, fh, w.seed, kind], open, span: [u, bays, floors, e.foot], sash, view: e.view,
      tint: e.kind === KIND.zinc ? [...bytes(f.zinc, k.tone), 255] : this.tint(e),
      trim: f.panel && !shop ? [...bytes(f.panel), 255] : [...bytes(shop ? f.board : f.trim), k.band * 510],
      wood: [...bytes(shop ? f.joinery : f.wood), k.work ? 255 : 0],
    });
  }
  // Piece of bare wall between two places of an edge, in the same stone or paint as the rest of the house.
  patch(e, x0, x1, y0, y1) {
    const { w, f } = e;
    this.upright(e, f.look, x0, x1, y0, y1, 0, {
      cell: [1, 1, w.seed, KIND.plain], open: [0, 0, 0, 0], span: [0, 1, 99, e.foot], sash: f.sash,
      tint: this.tint(e), trim: [0, 0, 0, 0], wood: [0, 0, 0, 0],
    });
  }
  // Glass of a shop, z metres in front of the wall. o: type of the shop, light, height of what stands under the pane, width of a sheet.
  pane(e, x0, x1, y0, y1, z, o) {
    if (o.light > .5)
      this.panes.push({ e, x0, x1, y0, y1, light: o.light, cool: o.type % 5 === 2 });
    this.upright(e, e.f.look, x0, x1, y0, y1, z, {
      cell: [x1 - x0, y1 - y0, e.w.seed, KIND.pane], open: [o.type, o.light, o.sill, 0], span: [0, 1, 1, e.foot], sash: [o.pane, 1, 0, 0],
      tint: [255, 255, 255, 255], trim: [0, 0, 0, 0], wood: [0, 0, 0, 0],
    });
  }
  upright(e, look, x0, x1, y0, y1, z, o) {
    const at = (x, y) => [e.p[0] + e.tx * x + e.nx * z, y, e.p[1] + e.tz * x + e.nz * z];
    const pane = o.cell[3] === KIND.pane;
    const uv = pane ? [0, 0, x1 - x0, y1 - y0] : [x0, y0 - e.foot, x1, y1 - e.foot];
    this.quad(look, [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)], [e.nx, 0, e.nz], uv, { ...o, view: e.view });
  }
  // Lit shop windows for lamps.js, in the same form as things in light.js. power: their light against white paper, 0 for none.
  glowing(power = 0) {
    if (!power || !this.panes.length)
      return [];
    const g = new THREE.BufferGeometry(), place = [], colour = [], index = [];
    this.panes.forEach(({ e, x0, x1, y0, y1, light, cool }, k) => {
      for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
        place.push(e.p[0] + e.tx * x, y, e.p[1] + e.tz * x);
        colour.push(...(cool ? [.62, .82, 1] : [1, .72, .42]).map(c => c * light));
      }
      index.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
    g.setIndex(index);
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(power, power, power) });
    return [{ o: new THREE.Mesh(g, m), at: new THREE.Matrix4().elements }];
  }
  // Four corners from the lower left as seen from the street; uv: left, bottom, right, top.
  quad(look, P, normal, uv, o) {
    const id = `${look}|${Math.floor(P[0][0] / CHUNK)}|${Math.floor(P[0][2] / CHUNK)}`;
    let b = this.bins.get(id);
    if (!b) {
      b = { look, index: [] };
      for (const name of [...Object.keys(FLOATS), ...BYTES])
        b[name] = [];
      this.bins.set(id, b);
    }
    const k = b.position.length / 3;
    for (let i = 0; i < 4; i++) {
      b.position.push(...P[i]);
      b.normal.push(...normal);
      b.uv.push(uv[i === 1 || i === 2 ? 2 : 0], uv[i > 1 ? 3 : 1]);
      b.color.push(...o.tint);
      b.trim.push(...o.trim);
      b.wood.push(...o.wood);
      b.cell.push(...o.cell);
      b.open.push(...o.open);
      b.span.push(...o.span);
      b.sash.push(...o.sash);
      b.view.push(...o.view);
    }
    b.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  meshes() {
    const out = [];
    for (const b of this.bins.values()) {
      const g = new THREE.BufferGeometry();
      for (const name in FLOATS)
        g.setAttribute(name, new THREE.Float32BufferAttribute(b[name], FLOATS[name]));
      for (const name of BYTES)
        g.setAttribute(name, new THREE.Uint8BufferAttribute(b[name], 4, true));
      g.setIndex(b.index);
      const m = new THREE.Mesh(g, this.surface(b.look));
      m.castShadow = m.receiveShadow = true;
      out.push(m);
    }
    return out;
  }
  tops() {
    const bins = new Map();
    const pictures = { map: tex('concrete', 'c'), normalMap: tex('concrete', 'n') };
    const mat = new THREE.MeshStandardMaterial({ ...pictures, roughness: .95, vertexColors: true, side: 2 });
    // Two sizes of one picture over each other, so that its spots do not line up on wide roofs.
    mat.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
        float stain = texture2D(map, vMapUv * .43).g * texture2D(map, vMapUv.yx * .11 + .4).g;
        diffuseColor.rgb *= .35 + 2.8 * stain;`);
    };
    mat.customProgramCacheKey = () => 'lid';
    for (const { poly, y, col } of this.lids) {
      const id = `${Math.floor(poly[0][0] / CHUNK)}|${Math.floor(poly[0][1] / CHUNK)}`;
      const b = bins.get(id) || bins.set(id, { p: [], n: [], u: [], c: [], i: [] }).get(id);
      const k = b.p.length / 3;
      const c = new THREE.Color(col);
      for (const p of poly) {
        b.p.push(p[0], y, p[1]);
        b.n.push(0, 1, 0);
        b.u.push(p[0] / 4, p[1] / 4);
        b.c.push(c.r, c.g, c.b);
      }
      for (const t of THREE.ShapeUtils.triangulateShape(poly.map(p => new THREE.Vector2(p[0], p[1])), []))
        b.i.push(k + t[0], k + t[2], k + t[1]);
    }
    return [...bins.values()].map(b => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      return m;
    });
  }
}

// Moves an outline inwards by d; gives null when it folds over itself.
export function inset(p, d) {
  const n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n];
    const b = p[i];
    const c = p[(i + 1) % n];
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (l1 < d || l2 < d)
      return null;
    const n1 = [-(b[1] - a[1]) / l1, (b[0] - a[0]) / l1];
    const n2 = [-(c[1] - b[1]) / l2, (c[0] - b[0]) / l2];
    const k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    if (k < .25)
      return null;
    out.push([b[0] + (n1[0] + n2[0]) * d / k, b[1] + (n1[1] + n2[1]) * d / k]);
  }
  const crossed = out.some((a, i) => {
    const b = out[(i + 1) % n];
    const c = p[(i + 1) % n];
    return (b[0] - a[0]) * (c[0] - p[i][0]) + (b[1] - a[1]) * (c[1] - p[i][1]) <= 0;
  });
  return crossed ? null : out;
}

// The real quarters around the track. pick(height, seed, area) names a style.
export function realTown(town, id, ground, pick, o = {}) {
  const D = new Int16Array(model(`city-${id}.bin`));
  const parts = [];
  town.id = id;
  for (let i = 0; i < D.length;) {
    const c = D[i];
    const part = { base: D[i + 1] / 10, h: D[i + 2] / 10, seed: D[i + 3] / 1000, p: [], x: 0, z: 0, area: 0 };
    for (let k = 0; k < c; k++)
      part.p.push([D[i + 4 + k * 2] / 10, D[i + 5 + k * 2] / 10]);
    i += 4 + c * 2;
    part.p.forEach((q, j) => {
      const r = part.p[(j + 1) % c];
      part.x += q[0] / c;
      part.z += q[1] / c;
      part.area += (q[0] * r[1] - r[0] * q[1]) / 2;
    });
    if (!o.skip?.(part.x, part.z, part.h, part.p))
      parts.push(part);
  }
  for (const part of parts) {
    const { base, h, seed, p, x, z } = part;
    const street = ground(x, z);
    const y = street - 1;
    const st = pick(h, seed, part.area);
    const tints = skin(id, st).tint || STYLE[st].tint;
    const col = tints[Math.floor(seed * 997) % tints.length];
    if (base > 1) {
      // Some upper parts stand on nothing in the map data: they go down to the roof below them.
      let floor = 0;
      for (const q of parts)
        if (q !== part && q.h <= base + 1.5 && q.h > floor && inside(q.p, x, z))
          floor = q.h;
      const from = floor > base - 1.5 ? base : floor;
      town.walls(st, p, y + from, h - from + 1, col, seed, { foot: street, upper: 1 });
      town.roof(p, y + h + 1, '#8f8d88', { style: st, h, seed, wall: col });
      continue;
    }
    const top = o.mansard && h > 12 && (inset(p, 1.7) || inset(p, .9));
    const H = top ? h - 4.2 : h;
    town.walls(st, p, y, H + 1, col, seed, { foot: street });
    if (top) {
      town.walls(st, p, y + H + 1, 4.2, '#5d646b', seed, { kind: 2, top, lean: .35, bay: 2.6, foot: street });
      town.roof(top, y + h + 1, '#6d747b', { style: st, h, seed, wall: col });
    }
    else
      town.roof(p, y + H + .4, o.roof?.(seed) || '#9a9790', { style: st, h, seed, wall: col });
  }
  return parts.length;
}
