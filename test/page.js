// A player's page without pictures: drives the own car, settles its contacts and tells the rules, as client/race.js does.
import { meet, newBody, stepCar, DT } from '../public/shared/physics.js';
import { spot } from '../public/shared/surface.js';
export const page = (w, id) => {
  const c = w.car(id), b = { ...c.b }, r = v => Math.round(v * 1000) / 1000;
  return { b, step(inp) {
    if (inp) stepCar(b, c.spec, inp, DT, w.tr);
    const ram = w.cars.filter(o => o !== c && !o.dead && !(o.safe > 0) && !(c.safe > 0)).map(o => [o.id, meet(b, c.spec, { ...o.b }, o.spec)]).filter(q => q[1]).map(([i, q]) => [i, ...q.map(r)]);
    w.setState(id, [b.x, b.y, b.z, b.h, b.vx, b.vy, b.vz, b.w + b.spin, b.charge, b.slide, b.boost, b.st, Math.max(b.brk, b.hbk)].map(r), w.t);
    for (const q of ram) w.ram(id, q);
  } };
};
// Puts a car on the road: node of the track, metres from its middle, speed along it.
export const put = (w, id, i, d, v) => { const p = spot(w.tr, i, d), b = newBody({ ...p, i }); b.vx = w.tr.TX[i] * v; b.vz = w.tr.TZ[i] * v; Object.assign(w.car(id), { b, safe: 0, last: i, path: -1e6 }); return b; };
