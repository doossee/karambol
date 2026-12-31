// How each car behaves, in numbers a driver would recognise. Runs on an endless flat field.
import { CARS } from '../public/shared/cars.js'; import { newBody, stepCar, DT } from '../public/shared/physics.js';
const n = 4000, flat = { N: n, ds: 3, half: 1e5, wall: 1e6, X: new Float64Array(n), Y: new Float64Array(n), Z: Float64Array.from({ length: n }, (_, i) => i * 3), TX: new Float64Array(n), TZ: new Float64Array(n).fill(1), K: new Float64Array(n) };
export const run = (spec, v, T, f) => { const c = newBody({ x: 0, y: 0, z: 100, h: 0, i: 33 }); c.vz = v; const log = []; for (let t = 0; t < T; t += DT) { stepCar(c, spec, { gas: 0, brake: 0, s: 0, hb: false, ...f(t, c) }, DT, flat); const sp = Math.hypot(c.vx, c.vz), slip = sp > 2 ? Math.atan2(Math.sin(Math.atan2(c.vx, c.vz) - c.h), Math.cos(Math.atan2(c.vx, c.vz) - c.h)) : 0; log.push({ t, sp, slip, h: c.h, w: c.w, x: c.x, z: c.z, slide: c.slide }); } return log; };
export function measure(s) {
  const go = run(s, 0, 25, () => ({ gas: 1 })), at = v => go.find(q => q.sp >= v)?.t ?? NaN, br = run(s, 55, 6, () => ({ brake: 1 })), stop = br.find(q => q.sp < .5);
  const turn = v => { const l = run(s, v, 4, (t, c) => ({ gas: Math.hypot(c.vx, c.vz) < v ? 1 : 0, s: 1 })), e = l.slice(-60); return { r: e.reduce((a, q) => a + q.sp / Math.abs(q.w), 0) / 60, slip: Math.max(...l.map(q => Math.abs(q.slip))), t90: l.find(q => Math.abs(q.h) > Math.PI / 2)?.t ?? 9, sp: e.at(-1).sp }; };
  // Handbrake flick, then hold steering and throttle; at 2.2 s everything is released to see how the car straightens.
  const d = run(s, 42, 5, t => t < .38 ? { gas: 0, s: 1, hb: true } : t < 2.2 ? { gas: 1, s: .75 } : { gas: 1 }), mid = d.filter(q => q.t > .5 && q.t < 2.2), back = d.find(q => q.t > 2.2 && Math.abs(q.slip) < .05);
  const g = turn(42), k = turn(20);
  return { car: s.name, '0-100': +at(27.8).toFixed(1), '0-200': +at(55.6).toFixed(1), 'top km/h': Math.round(go.at(-1).sp * 3.6), 'stop m': Math.round(stop.z - 100), 'R@150': Math.round(g.r), 'R@72': +k.r.toFixed(1), 't90@72': +k.t90.toFixed(2), 'gripSlip°': +(g.slip * 57.3).toFixed(0), 'drift°': Math.round(Math.max(...mid.map(q => Math.abs(q.slip))) * 57.3), 'drift s': +(mid.filter(q => Math.abs(q.slip) > .2).length * DT).toFixed(1), 'turned°': Math.round(Math.abs(d.find(q => q.t > 2.2).h) * 57.3), 'kept %': Math.round(d.find(q => q.t > 2.2).sp / 42 * 100), 'straight s': back ? +(back.t - 2.2).toFixed(2) : NaN };
}
if (process.argv[1]?.endsWith('feel.js')) console.table(CARS.map(measure));
