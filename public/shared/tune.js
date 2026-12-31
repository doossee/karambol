// The test ground: dials that change how a car drives, and what they do to it in numbers. A dial is a share of the usual value, in percent.
import { newBody, stepCar, DT, FEEL } from './physics.js';

const own = (...keys) => (o, k) => keys.forEach(q => { o[q] *= k; });
const feel = key => (o, k) => { o.feel[key] *= k; };
// group, [id, text, lowest, highest, what it changes]
export const DIALS = [
  ['Поворот', [['grip', 'На газу', 60, 140, own('g0', 'g1')], ['tuck', 'Без газа: добавка', 0, 300, own('tuck')], ['coast', 'Без газа: торможение', 0, 200, feel('coast')], ['steer', 'Скорость руля', 50, 200, own('steer')]]],
  ['Дрифт и Rush', [['swing', 'Поворот в дрифте', 0, 300, feel('swing')], ['angle', 'Угол дрифта', 50, 150, own('angle')], ['whip', 'Rush в дрифте', 0, 300, feel('whip')], ['pull', 'Rush без дрифта', 0, 300, feel('pull')]]],
  ['Мотор и тормоза', [['power', 'Разгон', 60, 160, own('acc', 'power')], ['top', 'Предельная скорость', 70, 130, own('top')], ['brake', 'Тормоза', 50, 160, own('brake')]]],
];
const ALL = DIALS.flatMap(g => g[1]);

// Only whole numbers within the bounds of a dial, and only what differs from the usual.
export const cleanDials = saved => Object.fromEntries(ALL.flatMap(([id, , low, high]) => {
  const v = Math.round(saved?.[id]);
  return Number.isFinite(v) && v !== 100 ? [[id, Math.max(low, Math.min(high, v))]] : [];
}));
export function tuned(spec, dials) {
  const o = { ...spec, feel: { ...FEEL } };
  for (const [id, , , , change] of ALL)
    if (dials[id] != null)
      change(o, dials[id] / 100);
  return o;
}

const N = 1000, still = () => new Float64Array(N);
const field = { N, ds: 3, half: 1e5, wall: 1e6, X: still(), Y: still(), Z: still().map((_, i) => i * 3), TX: still(), TZ: still().fill(1), K: still() };
// The same bend taken in four ways, with the wheel hard over: seconds, pedals at the time t.
export const WAYS = [
  ['gas', 'на газу', () => ({ gas: 1 })],
  ['lift', 'без газа', () => ({})],
  ['slide', 'дрифт', t => ({ gas: 1, hb: t < .3 })],
  ['rush', 'дрифт + Rush', (t, c) => {
    if (Math.abs(t - .5) < DT / 2)
      c.boost = 2.4;
    return { gas: 1, hb: t < .3 };
  }],
];
// By how many degrees the way of the car has turned after 1.5 s on a flat field; v in m/s.
export function turned(spec, v, way) {
  const c = newBody({ x: 0, y: 0, z: 300, h: 0, i: 100 }), pedals = WAYS.find(w => w[0] === way)[2];
  c.vz = v;
  let sum = 0, last = 0;
  for (let t = 0; t < 1.5; t += DT) {
    stepCar(c, spec, { gas: 0, brake: 0, s: 1, hb: false, ...pedals(t, c) }, DT, field);
    const a = Math.atan2(c.vx, c.vz);
    sum += Math.atan2(Math.sin(a - last), Math.cos(a - last));
    last = a;
  }
  return Math.abs(sum) * 180 / Math.PI;
}
