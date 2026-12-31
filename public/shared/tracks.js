import { height, prepare } from './surface.js';

// Control points are [x, z, height] in metres. All layouts are original, inspired by the places.
export const TRACKS = [
  { id: 'samarkand', name: 'Samarkand', place: 'Registan, Uzbekistan', note: 'Быстрые дуги вокруг площади', half: 11, shoulder: 4,
    pts: [[-200, -160, 0], [0, -175, 1], [190, -160, 3], [262, -60, 5], [185, 25, 4], [205, 120, 2], [120, 205, 0], [-20, 175, 0], [-62, 75, 0], [-150, 60, 0], [-215, 150, 1], [-315, 130, 3], [-335, 0, 4], [-290, -110, 2]], bumps: [] },
  { id: 'paris', name: 'Paris', place: 'Seine embankment, France', note: 'Плавная змейка и площадь у башни', half: 10.5, shoulder: 3.5,
    pts: [[-300, -60, 0], [-150, -90, 0], [0, -60, 0], [150, -100, 0], [300, -80, 1], [350, 30, 3], [260, 115, 5], [135, 85, 4], [45, 140, 2], [90, 235, 0], [0, 305, 0], [-110, 260, 0], [-125, 145, 1], [-230, 115, 2], [-345, 60, 1]], bumps: [] },
  { id: 'dubai', name: 'Dubai', place: 'Highway and dunes, UAE', note: 'Самая быстрая: длинные прямые и трамплины', half: 13, shoulder: 5,
    pts: [[-420, -80, 1], [-200, -125, 1], [50, -110, 2], [300, -140, 2], [445, -65, 3], [425, 75, 5], [285, 130, 9], [190, 60, 11], [60, 55, 7], [-20, 145, 10], [-160, 190, 13], [-265, 115, 8], [-400, 95, 4], [-490, 10, 2]], bumps: [[0.52, 2.2], [0.70, 2.05]] },
  { id: 'tokyo', name: 'Tokyo', place: 'Night expressway, Japan', note: 'Технично и тесно: рай для дрифта', half: 9.5, shoulder: 2.5,
    pts: [[-180, -200, 6], [0, -220, 7], [140, -165, 9], [125, -45, 11], [230, 20, 10], [265, 145, 8], [145, 220, 6], [35, 145, 5], [-60, 180, 5], [-125, 285, 6], [-255, 260, 8], [-275, 130, 9], [-170, 60, 8], [-160, -50, 6], [-265, -110, 5]], bumps: [] },
  { id: 'newyork', name: 'New York', place: 'Manhattan blocks, USA', note: 'Прямые углы и длинные авеню', half: 11, shoulder: 3,
    pts: [[-215, -200, 0], [-60, -200, 0], [100, -200, 0], [142, -160, 0], [150, -60, 0], [192, -15, 0], [280, -10, 0], [322, 32, 0], [320, 150, 0], [278, 200, 0], [100, 200, 0], [52, 155, 0], [45, 70, 0], [5, 32, 0], [-85, 30, 0], [-128, 72, 0], [-130, 140, 0], [-172, 182, 0], [-240, 178, 0], [-282, 136, 0], [-282, -40, 0], [-272, -160, 0]], bumps: [] },
  { id: 'alps', name: 'Alps', place: 'Matterhorn pass, Switzerland', note: 'Серпантин вверх и бешеный спуск', half: 9.5, shoulder: 3,
    pts: [[-300, 200, 0], [-120, 235, 6], [60, 212, 14], [205, 150, 22], [180, 65, 30], [60, 55, 37], [-45, 95, 43], [-140, 60, 49], [-110, -30, 55], [20, -42, 61], [150, -25, 66], [255, -90, 67], [205, -195, 60], [60, -180, 48], [-70, -150, 37], [-185, -205, 27], [-315, -180, 16], [-365, -40, 6], [-375, 110, 0]], bumps: [] },
  { id: 'monument', name: 'Monument Valley', place: 'Desert, USA', note: 'Простор, скорость и прыжки', half: 13, shoulder: 6,
    pts: [[-400, 0, 0], [-300, -145, 4], [-120, -180, 10], [60, -120, 4], [220, -185, 12], [400, -150, 6], [465, 10, 0], [360, 130, 8], [205, 95, 14], [80, 15, 6], [-40, 65, 2], [-65, 190, 10], [-220, 240, 14], [-380, 160, 4]], bumps: [[0.20, 2.2], [0.44, 2.3], [0.86, 2.05]] },
  { id: 'rio', name: 'Rio de Janeiro', place: 'From beach to hills, Brazil', note: 'Набережная, подъём и крутой спуск', half: 10.5, shoulder: 3.5,
    pts: [[-340, 120, 2], [-180, 160, 2], [0, 150, 2], [180, 172, 2], [330, 115, 5], [355, -20, 13], [245, -75, 22], [130, -20, 29], [15, -60, 33], [45, -175, 27], [-70, -235, 19], [-195, -185, 12], [-160, -60, 9], [-265, -5, 6], [-400, 20, 2]], bumps: [] },
];
// A jump: metres up to its crest and down again. The long back side lets a flying car land softly.
const RISE = 14, FALL = 34;
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const cache = {};
export function getTrack(id) {
  const def = TRACKS.find(t => t.id === id) || TRACKS[0];
  return cache[def.id] ||= prepare(build(def));
}

function build(def) {
  const P = def.pts, n = P.length, raw = [];
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 60; k++) {
      const q = j => P[(i + j + n) % n], t = k / 60;
      raw.push([0, 1, 2].map(m => cr(q(-1)[m], q(0)[m], q(1)[m], q(2)[m], t)));
    }
  const cum = [0];
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i], b = raw[(i + 1) % raw.length];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const len = cum[raw.length], N = Math.round(len / 3), ds = len / N;
  const X = new Float64Array(N), Z = new Float64Array(N), Y = new Float64Array(N);
  for (let i = 0, j = 0; i < N; i++) {
    while (cum[j + 1] < i * ds)
      j++;
    const t = (i * ds - cum[j]) / (cum[j + 1] - cum[j]), a = raw[j], b = raw[(j + 1) % raw.length];
    X[i] = a[0] + (b[0] - a[0]) * t;
    Z[i] = a[1] + (b[1] - a[1]) * t;
    Y[i] = a[2] + (b[2] - a[2]) * t;
    for (const [at, h] of def.bumps) {
      let d = i / N - at;
      d -= Math.round(d);
      d *= len;
      Y[i] += h * Math.exp(-((d / (d < 0 ? RISE : FALL)) ** 2));
    }
  }
  const TX = new Float64Array(N), TZ = new Float64Array(N), K = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i + N - 1) % N, b = (i + 1) % N, dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz);
    TX[i] = dx / l;
    TZ[i] = dz / l;
  }
  for (let i = 0; i < N; i++) {
    const a = (i + N - 3) % N, b = (i + 3) % N;
    K[i] = Math.atan2(TX[b] * TZ[a] - TZ[b] * TX[a], TX[a] * TX[b] + TZ[a] * TZ[b]) / (6 * ds);
  }
  const stations = [], count = Math.round(len / 170);
  for (let i = 0; i < count; i++)
    stations.push(Math.floor((i + 0.6) / count * N));
  const balls = [];
  for (const s of stations)
    for (const m of [-0.66, -0.22, 0.22, 0.66]) {
      const d = m * def.half;
      balls.push({ s, d, x: X[s] - TZ[s] * d, z: Z[s] + TX[s] * d, y: Y[s] + 1.3 });
    }
  return { ...def, len, N, ds, X, Z, Y, TX, TZ, K, wall: def.half + def.shoulder, balls };
}

// Right-hand side of travel is (-TZ, TX). Positive d is to the right of the centre line.
export function locate(tr, x, z, hint, win = 14) {
  const { N, X, Z } = tr;
  let best = 1e18, bi = 0;
  const lo = hint == null ? 0 : hint - win, hi = hint == null ? N - 1 : hint + win;
  for (let j = lo; j <= hi; j++) {
    const i = ((j % N) + N) % N, q = (X[i] - x) ** 2 + (Z[i] - z) ** 2;
    if (q < best) {
      best = q;
      bi = i;
    }
  }
  let along = (x - X[bi]) * tr.TX[bi] + (z - Z[bi]) * tr.TZ[bi];
  if (along < 0) {
    bi = (bi + N - 1) % N;
    along = (x - X[bi]) * tr.TX[bi] + (z - Z[bi]) * tr.TZ[bi];
  }
  const f = Math.min(1, Math.max(0, along / tr.ds)), b = (bi + 1) % N;
  const cx = X[bi] + (X[b] - X[bi]) * f, cz = Z[bi] + (Z[b] - Z[bi]) * f;
  let tx = tr.TX[bi] + (tr.TX[b] - tr.TX[bi]) * f, tz = tr.TZ[bi] + (tr.TZ[b] - tr.TZ[bi]) * f;
  const l = Math.hypot(tx, tz);
  tx /= l;
  tz /= l;
  return { i: bi, f, tx, tz, d: (x - cx) * -tz + (z - cz) * tx, y: height(tr, bi + f, (x - cx) * -tz + (z - cz) * tx) };
}

export function gridSlot(tr, k) {
  const s = (tr.N - 5 - Math.floor(k / 2) * 3 - (k % 2) * 1 + tr.N) % tr.N, d = (k % 2 ? 1 : -1) * tr.half * 0.4;
  return { x: tr.X[s] - tr.TZ[s] * d, z: tr.Z[s] + tr.TX[s] * d, y: height(tr, s, d), h: Math.atan2(tr.TX[s], tr.TZ[s]), i: s };
}
