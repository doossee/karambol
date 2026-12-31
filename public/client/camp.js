import * as THREE from 'three';
import { spot } from '../shared/surface.js';
import { form, hasForm } from './campkit.js';
import { Crowd, HAS } from './crowd.js';
import { BACK, CALM, FRONT, SEATED } from './event.js';
import { FOLK, TEAMS } from './folk.js';
import { Herds, shape } from './herd.js';
import { seeded } from './kit.js';
import { BACK as MIRROR, MAIN } from './mirror.js';
import { prints } from './prints.js';
import { Room } from './room.js';
import { KIND, SEEN_THROUGH, stuff } from './stuff.js';

// The race at the two tracks without a town: stands, teams and spectators at the start, small camps at bends and good places to look from.
const { sin, cos, hypot, round, floor, PI } = Math;
const V = new THREE.Vector3(), LOCAL = new THREE.Matrix4(), C = new THREE.Color();

// The corners of a shape without the pieces that a copy does not have. Far away panes are solid and nets are left out: nothing there is seen through.
function trimmed(g, wear, far) {
  const { position, normal, color, kind, uv } = g.attributes, ix = g.index.array, to = new Int32Array(kind.count).fill(-1), from = [], solid = [], clear = [];
  for (let i = 0; i < ix.length; i += 3) {
    const part = kind.getY(ix[i]);
    if (part && !(wear >> part - 1 & 1))
      continue;
    const what = kind.getX(ix[i]), through = SEEN_THROUGH.has(what), l = through && !far ? clear : solid;
    if (far && through && what !== KIND.glass)
      continue;
    for (let j = i; j < i + 3; j++) {
      const v = ix[j];
      if (to[v] < 0)
        to[v] = from.push(v) - 1;
      l.push(to[v]);
    }
  }
  const n = from.length, p = new Float32Array(n * 3), up = new Float32Array(n * 3), t = new Uint8Array(n * 4), k = new Uint8Array(n * 4), u = new Float32Array(n * 2);
  for (let i = 0, a = 0, b = 0; i < n; i++, a += 3, b += 4) {
    const v = from[i], what = kind.getX(v), light = far && what === KIND.glass ? 80 : 255;
    p[a] = position.getX(v);
    p[a + 1] = position.getY(v);
    p[a + 2] = position.getZ(v);
    up[a] = normal.getX(v);
    up[a + 1] = normal.getY(v);
    up[a + 2] = normal.getZ(v);
    t[b] = color.getX(v) * light;
    t[b + 1] = color.getY(v) * light;
    t[b + 2] = color.getZ(v) * light;
    t[b + 3] = color.getW(v) * 255;
    k[b] = what;
    k[b + 2] = kind.getZ(v);
    if (uv) {
      u[i * 2] = uv.getX(v);
      u[i * 2 + 1] = uv.getY(v);
    }
  }
  return { n, p, up, t, k, u, solid, clear };
}
// Large shapes are taken without the finest details: nobody comes closer than the barrier.
const FINE = new Set(['pickup', 'van', 'suv', 'hatch', 'truck', 'motorbike', 'stand', 'crates', 'screen', 'crowdfence']);
const look = (name, far, low) => hasForm(name) ? form(name, far) : shape(`${name}_${far ? 2 : low || FINE.has(name) ? 1 : 0}`);

// How far people and what stands around them are drawn, m.
const REACH = 320;
// Left out far away, where they are a few points of light. The rear window shows only what stands higher than a person or carries people.
const SMALL = new Set(['hat', 'felt', 'can', 'jack', 'cooler', 'grill', 'drawers', 'motorbike']);
const isTall = q => q.name === 'pickup' || q.name === 'wagon' || look(q.name, true).userData.top > 1.9;

// All still things of one camp, joined: a mesh of what is solid and one of what is seen through. Far away and in the rear window a coarse solid mesh
// takes their place.
class Camp {
  // The mesh is turned into the wind, for flags wave across its z.
  constructor(x, y, z, wind) {
    Object.assign(this, { x, y, z, list: [], r: 0, at: new THREE.Matrix4().makeRotationY(wind).setPosition(x, y, z) });
    this.home = this.at.clone().invert();
  }
  // m: place in the world. ground: height of the ground there. o: a, b (paints), dirt, pick (print), wear (bits of pieces).
  add(name, m, ground, o) {
    this.list.push({ name, m, ground, o });
    this.r = Math.max(this.r, hypot(m.elements[12] - this.x, m.elements[14] - this.z));
  }
  join(far, low) {
    const list = far ? this.list.filter(q => !SMALL.has(q.name)).sort((p, q) => isTall(q) - isTall(p)) : this.list, tall = list.filter(isTall).length;
    const cuts = new Map(), items = list.map(q => {
      const g = look(q.name, far, low), key = g.id + ',' + (q.o.wear || 0);
      if (!cuts.has(key))
        cuts.set(key, trimmed(g, q.o.wear || 0, far));
      return [q, cuts.get(key)];
    });
    const sum = f => items.reduce((s, [, c]) => s + f(c), 0), n = sum(c => c.n);
    const P = new Float32Array(n * 3), N = new Int8Array(n * 4), T = new Uint8Array(n * 4), K = new Uint8Array(n * 4), U = new Float32Array(n * 2);
    const A = new Uint16Array(n * 4), B = new Uint16Array(n * 4), ix = [new Uint32Array(sum(c => c.solid.length)), new Uint32Array(sum(c => c.clear.length))];
    const end = [0, 0];
    let base = 0;
    for (const [{ m, ground, o: { a = '#fff', b = a, dirt = 0, pick = 0 } }, c] of items) {
      const height = Math.min(255, Math.max(0, round((ground - this.y) * 10))), e = LOCAL.multiplyMatrices(this.home, m).elements, turn = 127 / hypot(e[0], e[1], e[2]);
      const [r1, g1, b1] = C.set(a).toArray().map(v => v * 65535), [r2, g2, b2] = C.set(b).toArray().map(v => v * 65535), [d, no] = [dirt * 65535, pick * 65535];
      T.set(c.t, base * 4);
      K.set(c.k, base * 4);
      U.set(c.u, base * 2);
      for (let k = 0, i = 0, o = base * 3, q = base * 4; k < c.n; k++, i += 3, o += 3, q += 4) {
        const x = c.p[i], y = c.p[i + 1], z = c.p[i + 2], nx = c.up[i] * turn, ny = c.up[i + 1] * turn, nz = c.up[i + 2] * turn;
        P[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
        P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        N[q] = e[0] * nx + e[4] * ny + e[8] * nz;
        N[q + 1] = e[1] * nx + e[5] * ny + e[9] * nz;
        N[q + 2] = e[2] * nx + e[6] * ny + e[10] * nz;
        K[q + 3] = height;
        A[q] = r1;
        A[q + 1] = g1;
        A[q + 2] = b1;
        A[q + 3] = d;
        B[q] = r2;
        B[q + 1] = g2;
        B[q + 2] = b2;
        B[q + 3] = no;
      }
      [c.solid, c.clear].forEach((l, k) => {
        const to = ix[k];
        for (let i = 0, j = end[k]; i < l.length; i++, j++)
          to[j] = l[i] + base;
        end[k] += l.length;
      });
      base += c.n;
    }
    const all = { position: [P, 3], normal: [N, 4, true], color: [T, 4, true], kind: [K, 4], uv: [U, 2], iA: [A, 4, true], iB: [B, 4, true] };
    const shared = Object.entries(all).map(([k, a]) => [k, new THREE.BufferAttribute(...a)]);
    const make = index => {
      const q = new THREE.BufferGeometry();
      for (const [k, a] of shared)
        q.setAttribute(k, a);
      return q.setIndex(index);
    };
    const [solid, clear] = ix.map(l => make(new THREE.BufferAttribute(l, 1))), rear = make(solid.index);
    rear.setDrawRange(0, items.slice(0, tall).reduce((s, [, c]) => s + c.solid.length, 0));
    return { solid, clear, rear };
  }
  build(scene, { solid, clear }, low) {
    const hang = (g, mat, layer, shadow) => {
      const m = new THREE.Mesh(g, mat);
      m.applyMatrix4(this.at);
      m.castShadow = shadow;
      m.receiveShadow = true;
      // Panes come before smoke and sparks.
      m.renderOrder = mat.transparent ? -1 : 0;
      m.layers.set(layer);
      scene.add(m);
      return m;
    };
    const near = this.join(false, low), far = this.join(true, low);
    this.near = [[near.solid, solid], [near.clear, clear]].filter(([g]) => g.index.count).map(([g, mat]) => hang(g, mat, MAIN, true));
    this.far = hang(far.solid, solid, MAIN, false);
    this.rear = hang(far.rear, solid, MIRROR, false);
    this.step = Math.max(60, this.r + (low ? 15 : 30));
  }
  // x, z: where the camera is; without them everything is shown.
  show(x = this.x, z = this.z, all = false) {
    const d = hypot(x - this.x, z - this.z);
    for (const m of this.near)
      m.visible = all || d < this.step;
    this.far.visible = all || d >= this.step && d < this.r + REACH;
    this.rear.visible = all || d < this.r + 220;
  }
}

const HATS = { alps: ['felt', .34, ['#4a5238', '#5c5a52', '#3a3f34', '#6b4a32', '#7a2e22']], monument: ['hat', .46, ['#c9b27c', '#d8c79a', '#5a4330', '#2a211b', '#e6ddc8', '#8a6a45']] };
// Poses that hold the head still enough for a hat, with the way the head has moved from where it is on a standing figure: up and forward.
const STILL = { idle: [0, .01], pockets: [0, .01], crossed: [0, 0], hips: [-.01, 0], talk: [0, .01], sit: [-.48, -.045], table: [-.49, .08] };
const CREAM = '#e8e4d8', COATS = ['#e4e5e2', '#dbd9d1', '#a5a9ac', '#373b3f', '#1b2f4d', '#3d6a94', '#94231f', '#b3a78f', '#2a3b30', '#a4501f'];
// Teams with the paint of their boards at the track. shop, side: the print with their name on tents and trucks.
const CREWS = [{ paint: '#a8301c', second: '#1b1e22', shop: 1, side: 0 }, { paint: '#1f4f8a', second: CREAM, shop: 2, side: 1 }, { paint: '#cf9a1c', second: '#17181a', shop: 3, side: 2 }];
const shop = k => ({ pick: (k + .5) / 8 });
const side = k => ({ pick: (k + .5) / 4 / 7.31 });

// What a person hides from the sun, as boxes [half a width, bottom, top]: standing and sitting.
const UPRIGHT = [[.17, 0, .86], [.22, .86, 1.46], [.085, 1.46, 1.76]], SEATS = [[.19, 0, .5], [.22, .5, 1.0], [.085, 1.0, 1.29]];
// Shadows of people, baked with those of all still things: drawing them in every frame would cost more than the people. A flat shape that faces the sun
// stands in the middle of everybody, so the side in the sun stays lit. The mesh is on a layer that no camera sees.
function shades(scene, list, sun) {
  const p = [], ix = [], [x0, , z0] = list[0], c = sun.z / hypot(sun.x, sun.z), s = -sun.x / hypot(sun.x, sun.z);
  for (const [x, y, z, size, sits] of list)
    for (const [w, y0, y1] of sits ? SEATS : UPRIGHT) {
      const o = p.length / 3;
      for (const [a, h] of [[-w, y0], [w, y0], [w, y1], [-w, y1]])
        p.push(x - x0 + a * c * size, y + h * size, z - z0 + a * s * size);
      ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  const g = new THREE.BufferGeometry(), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: 2 }));
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  m.position.set(x0, 0, z0);
  m.castShadow = true;
  m.layers.set(31);
  scene.add(m);
}

// Returns what a town returns: bare(x, z): ground without plants, update(camera, seconds), warm(on).
export function camp({ id, scene, tr, low, land, cut, dist, taken, sunDir }) {
  const W = tr.wall, rnd = seeded(id.length * 411 + 7), room = new Room(), herds = new Herds(scene), mats = stuff(prints(id));
  const crowd = new Crowd(herds, FOLK[id], { low, reach: [10, id === 'alps' ? 20 : 24, REACH], together: true, cast: false });
  const camps = [], people = [], before = [...taken], bare = new Set(), CELL = 1.5, cell = (x, z) => (floor(x / CELL) + 4000) * 8192 + floor(z / CELL) + 4000;
  const pick = l => l[floor(rnd() * l.length)], ground = (x, z) => land.height(x, z), wild = v => (rnd() - .5) * v;
  const choose = l => {
    let q = rnd() * l.reduce((a, [, w]) => a + w, 0);
    return l.find(([, w]) => (q -= w) <= 0)[0];
  };
  const [hat, share, felts] = HATS[id];
  let here;
  // u: metres along the lap, s: side, d: metres behind the barrier. The place looks at the road; a runs along it, b away from it.
  const frame = (u, s, d, turn = 0) => {
    const p = spot(tr, u / tr.ds, s * (W + d), true), ry = Math.atan2(s * p.tz, -s * p.tx) + turn, c = cos(ry), q = sin(ry);
    return { x: p.x, z: p.z, road: p.y, ry, on: (a, b) => [p.x + a * c - b * q, p.z - a * q - b * c] };
  };
  const start = frame(0, 1, 0), openAt = u => {
    const f = frame(u, 1, -W);
    open(f.x, f.z);
  };
  // Flags are seen from the grid in their full width.
  const wind = start.ry + PI + .35;
  const open = (x, z) => {
    here = new Camp(x, ground(x, z) - 2.5, z, wind);
    camps.push(here);
  };
  const clear = (x, z, r) => dist(x, z)[0] > W + r && !before.some(q => hypot(q[0] - x, q[1] - z) < q[2] + r);
  const sweep = (x, z, r) => {
    for (let i = -r; i <= r; i += CELL)
      for (let j = -r; j <= r; j += CELL)
        bare.add(cell(x + i, z + j));
  };
  const reserve = (x, z, r) => {
    taken.push([x, z, r + 1.6]);
    sweep(x, z, r + .8);
  };
  // o.y: height of a thing that stands level or on something else; without it the thing lies on the ground as the ground slopes.
  // o.even: the steepest ground it stands on. Returns its place, or null where nothing was put.
  const put = (name, [x, z], ry, o = {}) => {
    const [x0, x1, z0, z1] = look(name, false, low).userData.foot, c = cos(ry), q = sin(ry), m = new THREE.Matrix4();
    const at = (a, b) => ground(x + a * c + b * q, z - a * q + b * c), h = [at(x0, z0), at(x1, z0), at(x0, z1), at(x1, z1)];
    const mean = (h[0] + h[1] + h[2] + h[3]) / 4;
    if (o.y === undefined) {
      const gx = (h[1] + h[3] - h[0] - h[2]) / 2 / (x1 - x0), gz = (h[2] + h[3] - h[0] - h[1]) / 2 / (z1 - z0);
      if (hypot(gx, gz) > (o.even || 9))
        return null;
      const X = new THREE.Vector3(1, gx, 0).normalize(), Y = new THREE.Vector3(-gx, 1, -gz).normalize(), Z = X.clone().cross(Y);
      m.makeRotationY(ry).multiply(new THREE.Matrix4().makeBasis(X, Y, Z)).setPosition(x, mean - gx * (x0 + x1) / 2 - gz * (z0 + z1) / 2, z);
    }
    else
      m.makeRotationY(ry).setPosition(x, o.y, z);
    if (o.s)
      m.scale(V.set(o.s, o.s, o.s));
    here.add(name, m, o.y ?? mean, { pick: rnd(), ...o });
    if (!o.high) {
      room.take(x, z, ry, [x0, x1, z0, z1]);
      reserve(x, z, hypot(x1 - x0, z1 - z0) / 2);
    }
    return m;
  };
  // Trampled ground behind the barrier, from and to in metres along the lap.
  const trample = (s, from, to, d0, d1) => {
    for (let u = from; u < to; u += 1.2)
      for (let d = d0; d < d1; d += 1.2) {
        const f = frame(u, s, d);
        bare.add(cell(f.x, f.z));
      }
  };
  const flag = (name, p) => {
    put(name, p, wind, { y: ground(...p) - .03 });
    // Trees leave the cloth room.
    taken.push([...p, name === 'feather' ? 3 : 4.2]);
  };
  // o.y: height of the floor under the feet, else the ground; o.on: may stand in a thing.
  const person = ([x, z], ry, clip, o = {}) => {
    if (!o.on && !room.free(x, z, .28))
      return false;
    const y = o.y ?? ground(x, z);
    const has = crowd.put(rnd, x, y, z, ry, clip, { accent: pick(TEAMS), kid: !o.top && !o.vest && rnd() < .06, ...o });
    const herd = Object.values(crowd.herd)[0], size = herd.place[(herd.n - 1) * 16 + 5], still = STILL[clip];
    people.push([x, y, z, size, clip === 'sit' || clip === 'table']);
    if (!o.on) {
      room.disc(x, z, .22);
      reserve(x, z, .4);
    }
    if (still && !o.has && !(has & HAS.cap) && rnd() < share) {
      const w = still[1] * size, m = new THREE.Matrix4().makeRotationY(ry).setPosition(x + sin(ry) * w, y + (1.685 + still[0]) * size, z + cos(ry) * w).scale(V.set(size, size, size));
      here.add(hat, m, y, { a: pick(felts) });
    }
    return true;
  };
  const marshal = (p, ry, clip, o) => person(p, ry, clip, { vest: 1, accent: '#e0b81c', has: ['cap'], ...o });
  const corners = (f, w, l) => [[-w, 0], [w, 0], [-w, l], [w, l], [0, l / 2]].map(([a, b]) => ground(...f.on(a, b)));

  // Three rows on a scaffold right behind the barrier, high enough to look over the boards on it.
  const terrace = (s, from, to) => {
    for (let u = from; u <= to; u += 2.52) {
      const f = frame(u, s, 1.6), h = corners(f, 1.2, 1.9), low1 = Math.min(...h), y = Math.max(...h, f.road + .3);
      if (y - low1 > 1.5 || !clear(...f.on(0, 1), .9))
        continue;
      put('riser', [f.x, f.z], f.ry, { y });
      if (y - low1 > .1)
        put('props', [f.x, f.z], f.ry, { y, high: 1 });
      for (let row = 0; row < 3; row++)
        for (let a = -1; a < 1.1; a += low ? 1 : .5)
          if (rnd() < .86 - row * .07)
            person(f.on(a + wild(.12), .34 + row * .63), f.ry + wild(.5), choose(row ? BACK : FRONT), { y: y + 1.05 + row * .3, on: 1 });
    }
  };
  const stand = (s, u, d) => {
    const f = frame(u, s, d), h = corners(f, 3, 4.5), low1 = Math.min(...h), y = Math.max(...h);
    if (y - low1 > 2.6 || !clear(...f.on(0, 2.5), 1.5))
      return;
    put('stand', [f.x, f.z], f.ry, { y, a: pick(['#7a1f1c', '#20344f', '#2a2d31']), b: pick(TEAMS) });
    if (y - low1 > .12)
      put('legs', [f.x, f.z], f.ry, { y, high: 1 });
    for (let k = 0; k < 6; k++)
      for (let i = 0; i < 12; i++)
        if (rnd() < (low ? .36 : .78)) {
          const clip = choose(SEATED);
          person(f.on(-2.75 + i * .5 + wild(.08), .82 * k + (clip === 'sit' ? .1 : -.2)), f.ry + wild(.4), clip, { y: y + .95 + .42 * k, on: 1 });
        }
    if (rnd() < .6)
      flag('flagpole', f.on(-2.9, 5.7));
  };
  const stands = (s, from, n, d) => {
    for (let k = 0; k < n; k++)
      stand(s, from + k * 6.35, d);
  };
  // A fence with a loose row of people behind it: groups of friends with gaps between them.
  const row = (s, from, to, d, dense = 1) => {
    for (let u = from; u < to; u += 2.46) {
      const f = frame(u, s, d);
      if (clear(f.x, f.z, .3) && room.open(f.x, f.z, f.ry, 2, .8))
        put('crowdfence', [f.x, f.z], f.ry);
    }
    for (let u = from; u < to; u += (1.4 + rnd() * 3.4) / dense * (low ? 1.6 : 1)) {
      const n = 1 + floor(rnd() * 5);
      for (let k = 0; k < n; k++) {
        const deep = k % 2 && n > 2, f = frame(u + (k - n / 2) * .55 + wild(.2), s, d + (deep ? 1.25 + rnd() * .4 : .56));
        if (clear(f.x, f.z, .3))
          person([f.x, f.z], f.ry + wild(.6), choose(deep ? rnd() < .6 ? BACK : CALM : FRONT));
      }
    }
  };
  // People on a slope that looks down on the road, some of them on chairs they brought.
  const bank = (s, from, to, d0, d1, n) => {
    for (let k = 0; k < n * (low ? .5 : 1); k++) {
      const f = frame(from + rnd() * (to - from), s, d0 + rnd() * (d1 - d0)), sits = rnd() < .4;
      if (clear(f.x, f.z, .6) && room.free(f.x, f.z, .55))
        sits ? sitting([f.x, f.z], f.ry + wild(.3)) : person([f.x, f.z], f.ry + wild(.6), choose(rnd() < .6 ? BACK : CALM));
    }
  };
  const sitting = (p, ry) => {
    put('seat', p, ry, { a: pick(['#8f2a22', '#2f5a86', '#2a2d31', '#2f6a55', '#b77a24', '#5a4a38']) });
    person(p, ry, 'sit', { on: 1 });
  };
  const vehicle = (name, p, ry, a = pick(COATS)) => put(name, p, ry, { a, b: name === 'truck' ? '#e6e6e2' : a, dirt: .25 + rnd() * .5, wear: name === 'van' ? 12 : rnd() < .4 ? 6 : 4, even: .32 });
  const bike = (p, ry) => put('motorbike', p, ry, { a: pick(['#8f2320', '#1a1c1f', '#2c4f73', '#c9a227', '#1a1c1f']), dirt: .3, wear: 4 });
  // A person on a thing that may lie as steep as the ground. m: what put() returned; x, y, z in the frame of the thing.
  const aboard = (m, x, y, z, ry, clip) => {
    const q = new THREE.Vector3(x, y, z).applyMatrix4(m);
    person([q.x, q.z], ry, clip, { y: q.y, on: 1 });
  };
  // Three people who look on from the back of a pickup.
  const onPickup = (f, a, b, turn) => {
    const m = vehicle('pickup', f.on(a, b), f.ry + turn);
    for (const [x, z] of [[-.42, -1.1], [.42, -1.3], [-.1, -2.0]])
      if (rnd() < .9 && m)
        aboard(m, x, .72, z, f.ry + wild(.5), choose(BACK));
  };

  // The place of a team: its car under two tents, tools and tyres around it, the truck behind.
  const bay = (s, u, d, crew) => {
    const f = frame(u, s, d), o = { a: crew.paint, b: crew.second }, top = { top: crew.paint, accent: crew.paint, has: ['cap'] };
    for (const a of [-1.55, 1.55])
      put('tent', f.on(a, 1.8), f.ry, { ...o, ...shop(crew.shop) });
    put('hatch', f.on(.1, 1.9), f.ry + PI / 2, { ...o, wear: 4, dirt: .35 });
    put('truck', f.on(.3, 6.6), f.ry - PI / 2, { a: crew.paint, b: '#e6e6e2', ...side(crew.side), wear: 4, dirt: .3 });
    put('drawers', f.on(-3.5, 1.2), f.ry + .15, o);
    put('wheels', f.on(3.9, 1.6), f.ry - .1);
    put('jack', f.on(-2.6, .2), f.ry + 1.2, o);
    put('tyres', f.on(3.5, .3), 1);
    put('tyres', f.on(-3.9, 2.4), 2);
    for (const [a, b] of [[-3.0, 3.2], [-2.75, 3.3], [3.1, 3.1]])
      put('can', f.on(a, b), rnd() * 6, { a: pick(['#a8301c', '#2a5a3a']) });
    flag('feather', f.on(-4.4, -.4));
    for (const [a, b, turn, clip] of [[-2.9, .5, 1.6, 'talk'], [-1.4, .55, PI, 'hips'], [1.2, .5, PI + .3, 'lean'], [2.9, .9, -1.2, 'phone'], [.4, -.35, .2, 'crossed'], [-3.4, 4.3, 2.8, 'talk']])
      if (rnd() < .86)
        person(f.on(a, b), f.ry + turn, clip, { ...top, on: 1 });
  };
  // Drinks and food under a tent, benches before it.
  const kitchen = (s, u, d, name) => {
    const f = frame(u, s, d);
    put('tent', f.on(0, 2.2), f.ry, { a: CREAM, b: '#7a1f1c', ...shop(name) });
    put('grill', f.on(1.9, 1.4), 0);
    put('cooler', f.on(-1.7, 1.1), f.ry + .3, { a: '#2f5a86' });
    put('crates', f.on(-2.3, 2.4), f.ry + 1.5);
    person(f.on(.3, 2.0), f.ry, 'talk', { on: 1, top: CREAM });
    person(f.on(1.9, 2.0), f.ry, 'point', { on: 1, top: CREAM });
    for (const [a, b] of [[-1.9, -1.4], [1.6, -1.7], [4.6, -.4]]) {
      const p = f.on(a, b), ry = f.ry + PI / 2 + wild(.3);
      if (!put('benches', p, ry, { even: .32 }))
        continue;
      for (const x of [-.7, 0, .7])
        for (const z of [-.62, .62])
          if (rnd() < .6)
            person([p[0] + x * cos(ry) + z * sin(ry), p[1] - x * sin(ry) + z * cos(ry)], ry + (z > 0 ? PI : 0), 'table', { on: 1 });
    }
    for (const [a, b] of [[-.8, .3], [.1, .1], [.9, .2]])
      person(f.on(a, b), f.ry + PI + wild(.4), choose(CALM));
  };

  // Camps of spectators. Their front line lies at b = 0; f: the place, s: its side.
  const shade = (f, a, b, turn, n = 4) => {
    const p = f.on(a, b), ry = f.ry + turn;
    put('tarp', p, ry, { a: pick(['#c9bb98', '#8f8a5a', '#3f5f78', '#b7a27a']) });
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * 1.05 + wild(.15), z = .7 + wild(.5);
      sitting([p[0] + x * cos(ry) + z * sin(ry), p[1] - x * sin(ry) + z * cos(ry)], ry + wild(.4));
    }
    put('cooler', f.on(a + 1.9, b + .9), ry + .4, { a: pick(['#2f5a86', '#8f2a22', '#2f6a55']) });
    put('grill', f.on(a - 3.6, b + .7), 0);
    person(f.on(a - 3.6, b + 1.3), f.ry, 'hips');
  };
  const friends = (f, from, to, n, b = .2) => {
    for (let k = 0; k < n; k++)
      person(f.on(from + rnd() * (to - from), b + wild(1.2)), f.ry + wild(.5), choose(rnd() < .65 ? BACK : CALM));
  };
  const caravan = (f, a, b, turn) => {
    const p = f.on(a, b), ry = f.ry + turn, o = { a: CREAM, b: pick(['#a8301c', '#2f5a86', '#b77a24', '#2f6a55']), dirt: .3 };
    put('caravan', p, ry, o);
    const q = [p[0] + 1.08 * cos(ry), p[1] - 1.08 * sin(ry)];
    put('awning', q, ry, { a: o.b, b: CREAM });
    for (const [x, z] of [[1.3, -.9], [1.5, .3], [1.2, 1.4]])
      if (rnd() < .8)
        sitting([q[0] + x * cos(ry) + z * sin(ry), q[1] - x * sin(ry) + z * cos(ry)], f.ry + wild(.5));
  };
  const tractor = (f, a, b, turn) => {
    const p = f.on(a, b), ry = f.ry + turn, on = (x, z) => [p[0] + x * cos(ry) + z * sin(ry), p[1] - x * sin(ry) + z * cos(ry)];
    put('tractor', p, ry, { a: '#3f6a34', b: CREAM, dirt: .55 });
    const m = put('wagon', on(0, -5.6), ry);
    for (let k = 0; k < 4; k++)
      for (const x of [-.72, .72])
        if (rnd() < .8)
          aboard(m, x, .95, (k - 1.5) * 1.02, x > 0 ? ry + PI / 2 : ry - PI / 2, 'sit');
    // The farmer beside his wheel.
    person(on(1.5, .5), ry + PI / 2 + .3, 'crossed', { top: '#33506a' });
  };
  const KINDS = {
    pickups: f => {
      onPickup(f, -5.2, 2.2, PI);
      onPickup(f, 5.6, 2.8, PI - .35);
      shade(f, .3, 4.4, 0, 5);
      friends(f, -4, 4, 9);
      flag('flagpole', f.on(-7.4, 3));
    },
    bikers: f => {
      for (let k = 0; k < 6; k++)
        bike(f.on(-6 + k * 1.25, 2.6 + wild(.2)), f.ry + .5 + wild(.12));
      friends(f, -6.5, 1.2, 8);
      put('tent', f.on(4.6, 3), f.ry, { a: '#1b1e22', b: '#a8301c', ...shop(7) });
      vehicle('van', f.on(4.8, 7), f.ry + PI / 2);
      sitting(f.on(3.9, 2.4), f.ry);
      sitting(f.on(5.2, 2.6), f.ry - .2);
      friends(f, 2.6, 6.6, 4, .1);
      flag('feather', f.on(7.2, 1));
    },
    caravans: f => {
      caravan(f, -4.6, 4.6, -PI / 2);
      vehicle('suv', f.on(-4.4, 8.2), f.ry + PI / 2 + .1);
      put('dome', f.on(3.2, 5.4), f.ry + .3, { a: pick(['#c2571f', '#4a6a3a', '#2f5a86']) });
      put('dome', f.on(6.6, 6.2), f.ry - .4, { a: pick(['#b8a02a', '#8f2a22', '#3f5f78']) });
      sitting(f.on(2.0, 1.9), f.ry + .2);
      sitting(f.on(3.1, 1.7), f.ry);
      put('cooler', f.on(4.0, 2.2), f.ry + .5, { a: '#2f5a86' });
      friends(f, -5, 6, 11);
      flag('flagpole', f.on(.4, 6));
    },
    farmer: f => {
      tractor(f, 0, 3.0, -PI / 2 + .06);
      for (let k = 0; k < 4; k++) {
        const p = f.on(-6.6 + k * 1.15, .7);
        put('bale', p, f.ry + wild(.1));
        for (const a of [-.24, .24])
          if (rnd() < .8)
            person([p[0] + a * cos(f.ry), p[1] - a * sin(f.ry)], f.ry + wild(.3), 'sit', { y: ground(...p) - .02, on: 1 });
      }
      friends(f, -6, 5, 8, 2.2);
      put('dome', f.on(-6.4, 5.8), f.ry, { a: '#c2571f' });
      flag('flagpole', f.on(-3.6, 6.4));
    },
  };
  // The most even open ground of w x l metres beside a stretch of the lap, not far from the barrier; null when there is none.
  const pitch = (from, to, s, w = 15, l = 9) => {
    let best = null, least = 6;
    for (let u = from; u <= to; u += 4)
      for (let d = 2.4; d * .16 < least && d < 18; d += 1.2) {
        const f = frame(u, s, d), h = [];
        if (cut((round(u / tr.ds) + tr.N) % tr.N, s) > .4)
          continue;
        for (let i = 0; i < 6; i++)
          for (let j = 0; j < 4; j++) {
            const p = f.on((i / 5 - .5) * w, j / 3 * l);
            h.push(clear(...p, 1) ? ground(...p) - f.road : 99);
          }
        const mean = h.reduce((a, b) => a + b) / 24, slope = i => h.reduce((a, v, k) => a + v * (i ? k % 4 - 1.5 : floor(k / 4) - 2.5), 0) / (i ? 30 : 70);
        const along = slope(0), away = slope(1), rough = Math.max(...h.map((v, k) => Math.abs(v - mean - along * (floor(k / 4) - 2.5) - away * (k % 4 - 1.5))));
        const cost = rough * 3 + Math.abs(along) * 2 + Math.abs(away - .25) * 1.5 + d * .16 + Math.max(0, -1 - mean) * 3 + Math.max(0, mean - 3) * 2;
        if (cost < least) {
          least = cost;
          best = { ...f, d };
        }
      }
    return best;
  };

  const SCENES = {
    monument: () => {
      openAt(-34);
      terrace(-1, -52, -32);
      terrace(-1, -26, -8);
      stands(1, -60, 5, 2.6);
      trample(1, -30, 12, 1, 7);
      trample(1, 14, 76, 1, 20);
      trample(-1, 46, 96, 1, 18);
      row(1, -25, 11, 4.4);
      bank(1, -24, 11, 7, 14, 46);
      const top = frame(-6, 1, 15);
      shade(top, 0, 0, 0, 5);
      onPickup(top, 7.5, 1.5, PI);
      onPickup(top, -8, 1.8, PI + .3);
      // On the edge of the red rock above the grid.
      const edge = frame(-52, -1, 9.8);
      onPickup(edge, 5, 4, PI);
      shade(edge, -1.5, 3.4, 0, 4);
      friends(edge, -9, 9, 14, .9);
      flag('flagpole', edge.on(8, 2.5));
      openAt(54);
      stands(-1, 9, 4, 5.5);
      row(1, 17, 74, 6);
      [27, 39, 51, 63].forEach((u, k) => bay(1, u, 9.4, CREWS[k % 3]));
      row(-1, 38, 92, 6);
      kitchen(-1, 55, 9.5, 5);
      for (let k = 0; k < 9; k++) {
        const f = frame(65 + k * 1.3, -1, 9.6 + wild(.3));
        bike([f.x, f.z], f.ry + .5 + wild(.1));
      }
      friends(frame(70, -1, 11.8), -6, 6, 9);
      KINDS.caravans(frame(86, -1, 9));
      KINDS.pickups(frame(84, 1, 9));
      const wall = frame(57, -1, 15);
      put('screen', [wall.x, wall.z], wall.ry - .5, { y: ground(wall.x, wall.z) - .1 });
    },
    alps: () => {
      openAt(-36);
      stands(-1, -64, 5, 2.4);
      terrace(-1, -31, -4);
      trample(1, -84, -26, 1, 18);
      trample(1, 40, 97, 1, 16);
      trample(-1, 31, 93, 1, 18);
      row(1, -72, -27, 4.8);
      [-62, -49, -36].forEach((u, k) => bay(1, u, 8.2, CREWS[k]));
      kitchen(1, -73, 9, 4);
      openAt(48);
      terrace(-1, 4, 19);
      // The hut on the rock above the start.
      const hut = frame(5, 1, 17, -.5);
      put('hut', [hut.x, hut.z], hut.ry, { y: Math.min(...corners(hut, 3, 2.5)) + .15, ...shop(5) });
      flag('flagpole', hut.on(5.2, -3.6));
      for (const [a, b] of [[-1.6, -4.4], [2.0, -4.7]]) {
        const p = hut.on(a, b);
        if (!put('benches', p, hut.ry + .1, { even: .32 }))
          continue;
        for (const x of [-.7, .1, .8])
          for (const z of [-.62, .62])
            if (rnd() < .7)
              person([p[0] + x * cos(hut.ry) + z * sin(hut.ry), p[1] - x * sin(hut.ry) + z * cos(hut.ry)], hut.ry + (z > 0 ? PI : 0), 'table', { on: 1 });
      }
      friends(frame(6, 1, 10.6), -7, 7, 10);
      row(-1, 32, 92, 4.8);
      [40, 53].forEach((u, k) => bay(-1, u, 8.2, CREWS[k + 1]));
      KINDS.caravans(frame(70, -1, 8));
      kitchen(1, 73, 8.6, 4);
      row(1, 41, 96, 4.8);
      KINDS.farmer(frame(54, 1, 8));
      KINDS.caravans(frame(90, 1, 8));
    },
  };
  // Camps at bends, as shares of the lap, always on the outer side. Where boards with arrows stand people need a terrace to see anything.
  const BENDS = {
    monument: [[.225, .252, 1, 'pickups'], [.381, .398, -1, 'caravans'], [.525, .55, -1, 'bikers'], [.658, .667, 1, 'terrace'], [.715, .745, 1, 'pickups'], [.92, .942, -1, 'bikers']],
    alps: [[.219, .229, 1, 'terrace'], [.388, .397, -1, 'terrace'], [.555, .59, 1, 'caravans'], [.603, .635, 1, 'farmer'], [.768, .785, 1, 'caravans'], [.82, .848, 1, 'farmer']],
  };
  SCENES[id]();
  const lap = tr.N * tr.ds;
  for (const [a, b, s, kind] of BENDS[id]) {
    if (kind === 'terrace') {
      openAt((a + b) / 2 * lap);
      terrace(s, a * lap, b * lap);
      for (const u of [a * lap - 2.4, b * lap + 2.4]) {
        const f = frame(u, s, 3);
        if (clear(f.x, f.z, 1))
          flag('flagpole', [f.x, f.z]);
      }
      continue;
    }
    const f = pitch(a * lap, b * lap, s);
    if (!f)
      continue;
    open(f.x, f.z);
    KINDS[kind](f);
    marshal(f.on(-8.4, -1), f.ry, 'flag');
    // Nothing that grows hides the place from the road.
    for (let a = -9; a <= 9; a += 3)
      for (let b = -1; b > -f.d; b -= 3)
        taken.push([...f.on(a, b), 2.4]);
  }
  for (const c of camps)
    c.build(scene, mats, low);
  herds.build();
  shades(scene, people, sunDir);

  return {
    spots: [],
    bare: (x, z) => bare.has(cell(x, z)),
    glowing: () => [],
    warm: on => {
      herds.warm(on);
      if (on)
        camps.forEach(c => c.show(0, 0, true));
    },
    update: (cam, dt) => {
      mats.time.value += dt;
      crowd.update(dt);
      herds.update(cam);
      for (const c of camps)
        c.show(cam.position.x, cam.position.z);
    },
  };
}
