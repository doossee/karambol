import * as THREE from 'three';
import { seeded } from './kit.js';
import { own } from './assets.js';
import { spot } from '../shared/surface.js';
import { buildBarriers } from './barrier.js';
import { buildGates } from './gates.js';
import { driven } from './lapline.js';
import { CARS, COLS, LOOK, SLOT, roadMaterial, words } from './roadmat.js';

// The drawn road, one skin from barrier to barrier. Every height comes from shared/surface.js, the same function the wheels stand on,
// so a car never floats or sinks. `up` moves a column a little to shape a gutter or a worn edge.
const CHUNK = 220, STEP = .5; // metres of road per mesh; nodes per row
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// Columns across the road as [metres right of the centre line, up]. A new list starts where the shape has a sharp edge.
function profile(tr) {
  const h = tr.half, w = tr.wall, both = l => [...l.map(([d, u]) => [-d, u]).reverse(), ...l];
  const flat = l => l.map(d => [d, 0]), whole = l => both(l).toSpliced(l.length, 0, [0, 0]);
  if (!tr.road.kerb) {
    const land = tr.road.spans ? [] : [[w + .9, -.1], [w + 1.8, -.8]]; // under the barrier and down into the ground
    return [whole([...flat([2.2, 4.4, 6.6, h - 1.9, h - 1, h - .72, h - .45, h, h + .25, h + .5, (h + w + .6) / 2, w]), ...land])];
  }
  const road = whole([...flat([2.4, 4.8, 7.2, h - 2, h - 1, h - .36]), [h - .18, -.014], [h - .005, -.008]]);
  const side = [[[h - .005, -.008], [h + .02, -.02]], [[h + .02, -.02], [h + .045, 0]], [[h + .045, 0], [h + .30, 0], [h + 1.4, 0], [w - .8, 0], [w, 0]]];
  return [...side.map(l => l.map(([d, u]) => [-d, u]).reverse()), road, ...side];
}

// Length of a line beside the centre line, metres at every node, stretched so that whole stones close the lap.
function along(tr, d) {
  const { N, ds, X, Z, TX, TZ } = tr, out = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    out[i + 1] = out[i] + Math.hypot(X[j] - TZ[j] * d - X[i] + TZ[i] * d, Z[j] + TX[j] * d - Z[i] - TX[i] * d) || ds;
  }
  const k = Math.round(out[N] / 6) * 6 / out[N];
  return out.map(v => v * k);
}

function skin(tr, look, race) {
  const { N, ds, road: R } = tr, strips = profile(tr), cols = strips.flat(), n = cols.length, rows = Math.round(N / STEP);
  const count = (rows + 1) * n;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  const trk = new Float32Array(count * 4), lap = new Float32Array(count * 4), dir = new Float32Array(count * 4);
  const edge = { [-1]: along(tr, -tr.half), 1: along(tr, tr.half) };
  const lerp = (a, s) => {
    const i = Math.floor(s), f = s - i;
    return a[i % N] + (a[(i + 1) % N] - a[i % N]) * f;
  };
  for (let r = 0, k = 0; r <= rows; r++) {
    const s = r * STEP, i = Math.floor(s), f = s - i;
    const line = lerp(race.line, s), brake = lerp(race.brake, s), bend = lerp(race.inside, s), out = lerp(race.outside, s), bus = lerp(race.bus, s);
    const arc = sd => edge[sd][i] + ((edge[sd][i + 1] ?? edge[sd][N]) - edge[sd][i]) * f;
    const arcs = { [-1]: arc(-1), 1: arc(1) };
    const drift = { [-1]: lerp(race.drift[0], s), 1: lerp(race.drift[1], s) };
    for (const [d, up] of cols) {
      const q = spot(tr, s % N, d, true), sd = d < 0 ? -1 : 1;
      const paint = R.curb ? lerp(sd > 0 ? R.KR : R.KL, s) : Math.max(0, -sd * bend, sd * out);
      pos.set([q.x, q.y + up, q.z], k * 3);
      trk.set([s * ds, d, arcs[sd], line], k * 4);
      lap.set([brake, paint, bend, drift[sd]], k * 4);
      dir.set([q.tx, q.tz, bus, Math.max(0, sd * out)], k * 4);
      k++;
    }
  }
  // Normals from the neighbours in the same strip; the lap closes without a seam.
  const at = (r, c, o) => pos[(((r + rows) % rows) * n + c) * 3 + o];
  let c0 = 0;
  for (const strip of strips) {
    for (let c = c0; c < c0 + strip.length; c++)
      for (let r = 0; r <= rows; r++) {
        const a = Math.max(c0, c - 1), b = Math.min(c0 + strip.length - 1, c + 1);
        const rx = at(r, b, 0) - at(r, a, 0), ry = at(r, b, 1) - at(r, a, 1), rz = at(r, b, 2) - at(r, a, 2);
        const fx = at(r + 1, c, 0) - at(r - 1, c, 0), fy = at(r + 1, c, 1) - at(r - 1, c, 1), fz = at(r + 1, c, 2) - at(r - 1, c, 2);
        const x = ry * fz - rz * fy, y = rz * fx - rx * fz, z = rx * fy - ry * fx, l = Math.hypot(x, y, z);
        nor.set([x / l, y / l, z / l], (r * n + c) * 3);
      }
    c0 += strip.length;
  }
  const attributes = { position: [pos, 3], normal: [nor, 3], trk: [trk, 4], lap: [lap, 4], dir: [dir, 4] };
  for (const [name, [a, size]] of Object.entries(attributes))
    attributes[name] = new THREE.BufferAttribute(a, size);
  const parts = Math.max(1, Math.round(tr.len / CHUNK));
  return Array.from({ length: parts }, (_, p) => {
    const r0 = Math.round(rows * p / parts), r1 = Math.round(rows * (p + 1) / parts), ix = [], box = new THREE.Box3(), v = new THREE.Vector3();
    for (let r = r0; r < r1; r++) {
      let c = r * n;
      for (const strip of strips) {
        for (let j = 0; j < strip.length - 1; j++, c++)
          ix.push(c, c + 1, c + n, c + 1, c + n + 1, c + n);
        c++;
      }
    }
    for (let k = r0 * n; k < (r1 + 1) * n; k++)
      box.expandByPoint(v.fromArray(pos, k * 3));
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(attributes))
      g.setAttribute(name, a);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1));
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  });
}

// Marks of the decal sheet (art/road.py), with their share among the scattered ones per city.
const [CRACK, CROSS, TAR, NET, CRAZED, TRACK, PATCH, OLD, HOLE, MANHOLE, GULLY, VALVE, OIL, BARE, SPRAY] = Array.from({ length: 15 }, (_, i) => i);
const LITTER = {
  samarkand: [.62, { [CRACK]: 3, [CROSS]: 3, [CRAZED]: 3, [TRACK]: 3, [PATCH]: 3, [OLD]: 3, [HOLE]: 3, [OIL]: 2, [BARE]: 3, [TAR]: 1 }],
  paris: [.34, { [CRACK]: 1, [PATCH]: 4, [OLD]: 2, [OIL]: 2, [SPRAY]: 1.5, [TAR]: 2, [VALVE]: 2 }],
  dubai: [.16, { [OIL]: 3, [PATCH]: 2, [CRACK]: 1, [VALVE]: 1, [SPRAY]: .6 }],
  tokyo: [.24, { [PATCH]: 4, [TAR]: 2, [OIL]: 2, [CRACK]: 1, [SPRAY]: .8 }],
  newyork: [.70, { [CRACK]: 2, [CROSS]: 2, [TAR]: 4, [NET]: 4, [CRAZED]: 2, [TRACK]: 2, [PATCH]: 4, [OLD]: 2, [HOLE]: 3, [OIL]: 2, [SPRAY]: 1.4, [BARE]: 1 }],
  alps: [.34, { [CRACK]: 3, [CROSS]: 3, [TAR]: 3, [NET]: 2, [HOLE]: 2, [BARE]: 3, [PATCH]: 1 }],
  monument: [.44, { [CRACK]: 4, [CROSS]: 4, [TAR]: 5, [NET]: 5, [CRAZED]: 1, [BARE]: 2, [PATCH]: 1 }],
  rio: [.62, { [CRACK]: 2, [CROSS]: 2, [CRAZED]: 3, [TRACK]: 2, [PATCH]: 4, [OLD]: 3, [HOLE]: 4, [OIL]: 2, [BARE]: 2, [SPRAY]: .8, [TAR]: 1 }],
};
const PIPES = { samarkand: 60, paris: 34, dubai: 70, tokyo: 46, newyork: 30, rio: 40 }; // metres between manholes

// Pictures painted on the lanes, 16 per track, and what they say. SHAPE names are in roadmat.js, everything else is a word.
const WORDS = {
  samarkand: { slow: 'SEKIN', bus: 'AVTOBUS', speed: '70' }, paris: { slow: 'LENT', bus: 'BUS', speed: '50' }, dubai: { slow: 'SLOW DOWN', bus: 'KEEP CLEAR', speed: '120' },
  tokyo: { slow: 'SLOW', bus: 'MAGARU', speed: '60' }, newyork: { slow: 'SLOW', bus: 'BUS ONLY', speed: '25' }, alps: { slow: 'LANGSAM', bus: 'PASS', speed: '80' },
  monument: { slow: 'SLOW', bus: 'DIP', speed: '65' }, rio: { slow: 'DEVAGAR', bus: 'ONIBUS', speed: '60' },
};
const SHEET = ['up', 'upright', 'right', 'left', 'chevron', 'diamond', 'slow', 'bus', 'speed'];

// One texel per SLOT metres and lane: scattered marks in the first COLS rows (what, place, turn), painted words in the next ones (what, slots since its start, yellow).
function scatter(tr, id, look, race) {
  const n = Math.ceil(tr.len / SLOT), a = new Uint8Array(n * COLS * 2 * 4), rnd = seeded(tr.N), { K, N, ds } = tr;
  const [chance, mix] = LITTER[id], kinds = Object.entries(mix), sum = kinds.reduce((s, [, w]) => s + w, 0);
  const column = (side, lane) => side > 0 ? 4 + lane : 3 - lane;
  const mark = (slot, side, lane, kind, s, d, turn) => a.set([kind + 1, clamp(s / 3, 0, 1) * 255, clamp((d + 3) * 32, 0, 255), turn], (column(side, lane) * n + slot) * 4);
  const outer = Math.min(3, Math.floor((tr.half - look.mid) / look.lane));
  for (let slot = 0; slot < n - 1; slot++)
    for (const side of [-1, 1])
      for (let lane = 0; lane < look.lanes; lane++) {
        if (rnd() > chance)
          continue;
        let r = rnd() * sum, k = 0;
        while ((r -= kinds[k][1]) > 0 && k < kinds.length - 1)
          k++;
        mark(slot, side, lane, +kinds[k][0], rnd() * 3, (look.lane - 3) * rnd(), Math.floor(rnd() * 4));
      }
  if (PIPES[id])
    for (let s = 20; s < tr.len - 20; s += PIPES[id] * (.6 + rnd() * .8)) {
      const lane = Math.floor(rnd() * look.lanes), side = rnd() < .5 ? -1 : 1;
      mark(Math.floor(s / SLOT), side, lane, rnd() < .72 ? MANHOLE : VALVE, rnd() * 3, (look.lane - 3) * .5 + (rnd() - .5) * .5, Math.floor(rnd() * 4));
    }
  if (tr.road.kerb)
    for (const side of [-1, 1])
      for (let s = 12; s < tr.len - 12; s += 24 + rnd() * 10)
        mark(Math.floor(s / SLOT), side, outer, GULLY, rnd() * 3, tr.half - .29 - look.mid - outer * look.lane - 1.5, 0);
  // Words: arrows and a warning before every tight bend, the speed limit and the bus lane on the straights.
  const put = (s, side, lane, what, gold = 0) => {
    const first = Math.floor(s / SLOT) % n;
    if (lane < look.lanes && first + 1 < n)
      for (const j of [0, 1])
        a.set([SHEET.indexOf(what) + 1, j, gold, 0], ((COLS + column(side, lane)) * n + first + j) * 4);
  };
  const before = (i, m) => (i * ds - m + tr.len) % tr.len;
  for (let i = 1; i < N; i++) {
    if (!(Math.abs(race.inside[i]) > .5 && Math.abs(race.inside[i - 1]) <= .5))
      continue;
    let sharp = 0;
    for (let j = i; j < i + 20; j++)
      sharp = Math.max(sharp, Math.abs(K[j % N]));
    const turn = race.inside[i] > 0 ? 'left' : 'right';
    if (before(i, 110) < 130 || before(i, 0) < 40)
      continue;
    if (sharp > 1 / 60)
      for (const [side, lane] of [[-1, 1], [1, 1]])
        put(before(i, 44), side, lane, turn);
    if (sharp > 1 / 42)
      for (const [side, lane] of [[-1, 0], [1, 0]])
        put(before(i, 72), side, lane, 'slow', look.gold);
    if (look.stud && sharp > 1 / 50)
      for (const [side, lane] of [[-1, 2], [1, 2], [-1, 1], [1, 1]])
        put(before(i, 22), side, lane, 'chevron');
  }
  let last = 60;
  for (let i = 0; i < N; i++) {
    const s = i * ds;
    if (s - last < 128 || s > tr.len - 130 || Math.abs(race.inside[i]) > .02 || Math.abs(race.inside[(i + 14) % N]) > .02 || race.brake[i] > .1 || race.brake[(i + 6) % N] > .1)
      continue;
    last = s;
    const what = Math.floor(rnd() * 3);
    if (race.bus[i] > .5 || what === 0)
      put(s, 1, look.lanes - 1, 'bus');
    if (what === 1)
      for (const side of [-1, 1])
        put(s + 24, side, 0, 'speed');
    if (what === 2)
      for (const side of [-1, 1])
        for (let lane = 0; lane < look.lanes; lane++)
          put(s + 24, side, lane, lane === look.lanes - 1 ? 'upright' : 'up');
  }
  const t = own(new THREE.DataTexture(a, n, COLS * 2));
  t.needsUpdate = true;
  return t;
}

// Long straights carry a coloured lane; sand drifts in from the sides where nothing holds it.
function extras(tr, id, look, race) {
  const { N, ds, K } = tr, bus = new Float32Array(N), rnd = seeded(N + 5);
  if (look.bus)
    for (let i = 0; i < N; i++)
      bus[i] = Array.from({ length: 13 }, (_, j) => Math.abs(K[(i + (j - 6) * 3 + N) % N])).every(k => k < 1 / 260) && i * ds > 60 && i * ds < tr.len - 110 ? 1 : 0;
  const drift = [0, 1].map(() => {
    const m = Math.round(tr.len / 46), at = Array.from({ length: m }, rnd);
    return Float32Array.from({ length: N }, (_, i) => {
      const u = i / N * m, j = Math.floor(u), f = u - j, v = at[j % m] + (at[(j + 1) % m] - at[j % m]) * f * f * (3 - 2 * f);
      return { dubai: .55, monument: .85, samarkand: .42 }[id] * v || 0;
    });
  });
  return { ...race, bus, drift };
}

export function buildRoad({ scene, tr, id, low, night, envMapIntensity }) {
  const look = LOOK[id], race = extras(tr, id, look, driven(tr)), say = WORDS[id];
  const mat = roadMaterial(tr, id, { low, night, envMapIntensity, put: scatter(tr, id, look, race), words: words(SHEET.map(w => say[w] || w)) });
  for (const g of skin(tr, look, race)) {
    const o = new THREE.Mesh(g, mat);
    o.receiveShadow = true;
    scene.add(o);
  }
  let gates;
  const extra = pileAt => gates = buildGates({ scene, tr, id, kerb: look.kerb, night }, pileAt);
  buildBarriers({ scene, tr, id, low, night, race, kerb: look.kerb, extra });
  const u = mat.userData.uniforms;
  return {
    feet: gates.feet,
    // Once a frame: time of the race in seconds, below zero before the start, and its cars, so that the road can draw their shadows and lights.
    follow(t, cars) {
      const s = Math.floor(Math.max(0, t) * 10) / 10, red = clamp(Math.floor((t + 3.5) * 1.7), 0, 5);
      gates.show(t < 0 ? red : t < 4 ? 6 : 0, `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`);
      let n = 0;
      if (!low)
        for (const c of cars) {
          if (!c.g.visible || n === CARS)
            continue;
          const { x, z } = c.g.position, b = c.b, brake = c.me ? b.brk > .05 || b.hbk > .3 : c.brk > .05;
          u.uCarA.value[n].set(x, z, Math.sin(c.vh), Math.cos(c.vh));
          u.uCarB.value[n].set(c.spec.hl, c.spec.hw, c.pose.gap, (brake ? 1 : 0) + (b.boost > 0 ? 2 : 0));
          n++;
        }
      u.uCars.value = n;
    },
  };
}
