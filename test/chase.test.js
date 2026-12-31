import test from 'node:test'; import assert from 'node:assert/strict';
import { World } from '../public/shared/world.js'; import { CARS, ITEMS } from '../public/shared/cars.js'; import { TRACKS } from '../public/shared/tracks.js'; import { DT, applyHit, botDrive, newBody, stepCar } from '../public/shared/physics.js'; import { spot } from '../public/shared/surface.js'; import { fresh } from '../public/shared/weapons.js';
const item = id => ITEMS.findIndex(i => i.id === id);
const world = (track, cars) => { const w = new World({ track, laps: 7, rng: () => .4, players: cars.map((car, k) => ({ id: k + 1, name: 'p' + k, car })) }); w.t = 1; w.balls.forEach(b => b.t = 1e9); return w; };
const put = (w, c, i, d, v, turn = 0) => { i = (i + w.tr.N) % w.tr.N; const p = spot(w.tr, i, d), b = newBody({ ...p, i, h: p.h + turn }); b.vx = w.tr.TX[i] * v; b.vz = w.tr.TZ[i] * v; Object.assign(c, { b, last: i, path: -1e9 }); };
const step = (w, c, inp) => { stepCar(c.b, c.spec, inp, DT, w.tr); c.last = c.b.i; };
// Two people drive at racing speed, the one behind has thrown a Cue Ball. inp(t): what the one ahead does instead of driving on; act: [t, item] thrown back. Returns [time of the hit, damage].
const hunted = ({ track, at, car, lane }, { inp, act } = {}) => {
  const w = world(track, ['bars', car]), [a, b] = w.cars, line = c => botDrive(c.b, c.spec, w.tr, lane, .95); put(w, a, at - Math.round(60 / w.tr.ds), lane, 45); put(w, b, at, lane, 45); for (let i = 0; i < 90; i++) for (const c of [a, b]) step(w, c, line(c));
  a.items = [item('bitok')]; w.use(1); a.hp = b.hp = 999; let done = !act;
  for (let t = 0; t < 4; t += DT) { step(w, a, line(a)); step(w, b, inp?.(t) || line(b)); if (!done && t >= act[0]) { done = true; b.items = [fresh(item(act[1]))]; w.use(2, 0, true); } w.tick(); const e = w.drain().find(e => e.k === 'hit' && e.id === 2); if (e) return [t, e.dmg]; if (!w.shots.length) break; } return null;
};
const places = TRACKS.flatMap(({ id }, n) => [.15, .4, .65, .9].map((u, k) => ({ track: id, at: Math.floor(u * world(id, ['bars']).tr.N), car: CARS[(n + k * 3) % 8].id, lane: (k % 3 - 1) * 3 }))), struck = places.map(p => [p, hunted(p)]).filter(x => x[1]);
test('a Cue Ball strikes a car that just drives on, in bends as well', () => assert.ok(struck.length >= places.length * .85, `${struck.length} of ${places.length}`));
for (const lead of [.8, 1]) test(`handbrake and wheel ${lead} s before the hit save from a Cue Ball`, () => {
  let n = 0, hit = 0; for (const [p, [t]] of struck) for (const s of [1, -1]) if (t > lead) { n++; hit += !!hunted(p, { inp: q => q >= t - lead && q < t - lead + .6 && { gas: 1, brake: 0, s, hb: true } }); } assert.ok(hit <= n * .3, `struck in ${hit} of ${n}`);
});
for (const id of ['bitok', 'duplet']) test(`the own ${id} thrown back half a second before the hit saves from a Cue Ball, in bends as well`, () => {
  let n = 0, full = 0; for (const [p, [t]] of struck) if (t > .55) { n++; full += hunted(p, { act: [t - .5, id] })?.[1] >= 30; } assert.ok(full <= n * .1, `full hits ${full} of ${n}`);
});
test('a ball of a person with a slow line leaves from where their car is now', () => {
  for (const id of ['bitok', 'duplet', 'luza']) for (const gap of [6, 9, 14]) { // the rules know the place of .15 s ago, 7.5 m behind the true one
    const w = world('dubai', ['bars', 'bars']), [a, b] = w.cars, k = w.tr.ds; put(w, a, 110, 0, 50); put(w, b, 110, 0, 50); a.heard = w.t; a.at = w.t - .15; const f = 7.5 - gap; b.b.x += w.tr.TX[110] * f; b.b.z += w.tr.TZ[110] * f; b.b.i = 110 + Math.round(f / k);
    a.items = [item(id)]; w.use(1, 0, true); let hit = false; for (let i = 0; i < 90 && !hit; i++) { for (const c of w.cars) { c.b.x += c.b.vx * DT; c.b.z += c.b.vz * DT; } a.at = w.t - .15; w.tick(); hit = w.drain().some(e => e.k === 'hit' && e.id === 2); } assert.ok(hit, `${id} at ${gap} m`);
  }
});
test('nobody falls into the own Pocket: thrown ahead and driven after, or laid down at the barrier', () => {
  for (const v of [30, 45, 60]) { const w = world('dubai', ['bars']), [a] = w.cars; put(w, a, 100, 0, v); a.items = [item('luza')]; w.use(1); for (let i = 0; i < 150; i++) { a.b.x += a.b.vx * DT; a.b.z += a.b.vz * DT; w.tick(); } assert.equal(a.hp, a.spec.hp, `at ${v} m/s`); }
  for (let k = 0; k < 36; k++) { const w = world('dubai', ['bars']), [a] = w.cars; put(w, a, 100, (k % 2 ? 1 : -1) * (w.tr.wall - 1.6), 0, k / 36 * Math.PI * 2); a.items = [item('luza')]; w.use(1, 0, true); for (let i = 0; i < 180; i++) w.tick(); assert.equal(a.hp, a.spec.hp, 'pose ' + k); }
});
