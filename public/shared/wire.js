// How messages travel: as JSON, and the picture of a race as few bytes. It goes to every player 30 times a second, and one that fits into a single
// packet (about 1150 bytes) is not held up by the loss of another. Values keep the steps in which the world tells them: unpack(pack(m)) is m.
import { ITEMS } from './cars.js';

const IDS = ITEMS.map(x => x.id), SNAP = 1, MOST = 1150;
// How a number is kept: bytes, signed, steps in one. An odd value makes the whole picture go as text.
const ID = [2, 1, 1], M = [3, 1, 100], RAD = [3, 1, 1000], V = [2, 1, 100], S = [2, 0, 100], MS = [2, 0, 1000], N = [1, 0, 1], LAP = [1, 1, 1], ONE = [1, 1, 100], PART = [1, 0, 100], PTS = [3, 1, 1], NO = [3, 0, 1];
// A car in a snapshot: id x y z h vx vy vz w hp | shield dead safe slide lap boost, items, charge done score st brk old. Those of `rare` are mostly 0.
const often = [[1, M], [2, M], [3, M], [4, RAD], [5, V], [6, V], [7, V], [8, V], [9, N], [14, LAP], [20, ONE], [21, PART]], rare = [[10, S], [11, S], [12, S], [13, PART], [15, S], [17, N], [19, PTS], [22, MS]];

const room = new DataView(new ArrayBuffer(8192));
let at = 0, odd = false;
const put = (v, [n, signed, k]) => {
  const q = Math.round(v * k), top = 2 ** (8 * n - signed);
  if (!(q < top && q >= (signed ? -top : 0)) || at > 8000)
    return odd = true;
  for (let i = 0, u = q < 0 ? q + 2 ** (8 * n) : q; i < n; i++, u = Math.floor(u / 256))
    room.setUint8(at++, u % 256);
};
let from, to = 0;
const get = ([n, signed, k]) => {
  let u = 0;
  for (let i = 0; i < n; i++)
    u += from.getUint8(to++) * 256 ** i;
  return (signed && u >= 2 ** (8 * n - 1) ? u - 2 ** (8 * n) : u) / k;
};

// The bytes of a snapshot, or null when it does not fit: then it goes as text.
export function pack(m) {
  at = 0;
  odd = false;
  put(SNAP, N);
  put(m.t, [4, 1, 1000]);
  put(m.late || 0, N);
  put(m.cars.length, N);
  put(m.shots.length, N);
  for (const c of m.cars) {
    put(c[0], ID);
    for (const [i, how] of often)
      put(c[i], how);
    put(rare.reduce((a, [i], j) => a + (c[i] ? 2 ** j : 0), 0), N);
    for (const [i, how] of rare)
      if (c[i])
        put(c[i], how);
    put(c[16].length + (c[18] ? 128 : 0), N);
    for (const v of c[16])
      put(v, N);
  }
  for (const id of m.pos)
    put(m.cars.findIndex(c => c[0] === id), N);
  for (const [n, kind, x, y, z, vx, vz, target, by] of m.shots) {
    put(n, NO);
    put(IDS.indexOf(kind), N);
    for (const v of [x, y, z])
      put(v, M);
    put(vx, V);
    put(vz, V);
    put(target, ID);
    put(by, ID);
  }
  return odd || at > MOST ? null : new Uint8Array(room.buffer.slice(0, at));
}
export function unpack(bytes) {
  from = new DataView(bytes.buffer ?? bytes, bytes.byteOffset ?? 0, bytes.byteLength);
  to = 0;
  if (get(N) !== SNAP)
    return null;
  const m = { k: 'snap', t: get([4, 1, 1000]) }, late = get(N), cars = get(N), shots = get(N);
  m.cars = Array.from({ length: cars }, () => {
    const c = Array(23).fill(0);
    c[0] = get(ID);
    for (const [i, how] of often)
      c[i] = get(how);
    const some = get(N);
    rare.forEach(([i, how], j) => {
      if (some >> j & 1)
        c[i] = get(how);
    });
    const n = get(N);
    c[18] = n >> 7;
    c[16] = Array.from({ length: n & 127 }, () => get(N));
    return c;
  });
  m.pos = Array.from({ length: cars }, () => m.cars[get(N)][0]);
  m.shots = Array.from({ length: shots }, () => [get(NO), IDS[get(N)], get(M), get(M), get(M), get(V), get(V), get(ID), get(ID)]);
  if (late)
    m.late = late;
  return m;
}

// A message for many players is made ready once.
const ready = new WeakMap();
export const frame = m => {
  if (!ready.has(m))
    ready.set(m, m.k === 'snap' && pack(m) || JSON.stringify(m));
  return ready.get(m);
};
export const read = f => typeof f === 'string' ? JSON.parse(f) : unpack(f);
