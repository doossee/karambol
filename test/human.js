// A person on a keyboard: keys are either down or up, and the eyes are 0.13 s late. Counts wall hits and lost control.
// brakes: true: they brake; 'lift': they only let go of the gas; false: neither, the walls slow the car; 'phone': the gas is always down and eases off by itself.
import { CARS } from '../public/shared/cars.js'; import { TRACKS, getTrack, gridSlot } from '../public/shared/tracks.js'; import { newBody, stepCar, botDrive, eases, DT } from '../public/shared/physics.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function human(spec, id, laps = 1, skill = .93, brakes = true) {
  const tr = getTrack(id), c = newBody(gridSlot(tr, 0)), late = []; let lap = -1, from = 0, t = 0, hits = 0, spun = 0, slide = 0, flips = 0, key = 0, best = 0, last = c.i, hold = 0;
  while (t < 90 * (laps + 1) && lap < laps) {
    late.push(botDrive(c, spec, tr, 0, skill)); const w = late.length > 8 ? late.shift() : { gas: 1, brake: 0, s: 0 };
    hold -= DT; const k = w.s > (key > 0 ? .12 : .34) ? 1 : w.s < -(key < 0 ? .12 : .34) ? -1 : 0; if (k !== key && hold <= 0) { key = k; hold = .06; flips++; }
    stepCar(c, spec, { gas: brakes === 'phone' ? eases(c, spec, tr, key) ? 0 : 1 : w.gas > .3 || !brakes ? 1 : 0, brake: brakes === true && w.brake > .3 ? 1 : 0, s: key, hb: false }, DT, tr); t += DT;
    if (c.hitWall > 6) hits++; if (c.slide > .5) slide += DT; if (Math.hypot(c.vx, c.vz) > 8 && Math.abs(wrap(Math.atan2(c.vx, c.vz) - c.h)) > 1.3) spun++;
    if (last > tr.N * .75 && c.i < tr.N * .25) { lap++; if (lap > 0) best = t - from; from = t; } last = c.i;
  }
  return { time: best, hits, spun, slide: slide / t, flips: flips / t };
}
if (process.argv[1]?.endsWith('human.js')) console.table(CARS.map(s => { const r = TRACKS.map(t => human(s, t.id, 2)), m = k => r.reduce((a, q) => a + q[k], 0) / r.length; return { car: s.name, lap: +m('time').toFixed(1), hitsPerRun: +m('hits').toFixed(1), spun: r.reduce((a, q) => a + q.spun, 0), 'slide %': Math.round(m('slide') * 100), 'keys/s': +m('flips').toFixed(1), unfinished: r.filter(q => !q.time).length, worst: TRACKS[r.reduce((a, q, i) => q.hits > r[a].hits ? i : a, 0)].id }; }));
