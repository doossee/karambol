import test from 'node:test'; import assert from 'node:assert/strict';
import { CARS } from '../public/shared/cars.js'; import { getTrack } from '../public/shared/tracks.js'; import { closing, World } from '../public/shared/world.js';
import { applyHit, newBody, stepCar, DT } from '../public/shared/physics.js'; import { spot } from '../public/shared/surface.js'; import { page } from './page.js';
const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const race = (track, human, seed = 1, laps = 2) => new World({ track, laps, rng: dice(seed), players: [...CARS.slice(0, 7).map((c, k) => ({ id: k + 1, name: c.name, bot: true, car: c.id })), { id: 99, name: 'P', car: human }] });
const kmh = b => Math.hypot(b.vx, b.vz) * 3.6, on = (tr, i, d, v, turn = 0) => { const p = spot(tr, i, d), c = newBody({ ...p, i, h: p.h + turn }); c.vx = Math.sin(p.h) * v; c.vz = Math.cos(p.h) * v; return c; };

test('the return to the track helps a lost car and nobody else', () => {
  const w = race('dubai', 'bars'), me = w.car(99), ask = () => { me.safe = 0; const v = kmh(me.b); w.reset(99); return kmh(me.b) !== v; };
  w.t = .5; assert.ok(!ask(), 'at the start it would be a free launch');
  w.t = 9; me.b.vx = w.tr.TX[me.b.i] * 40; me.b.vz = w.tr.TZ[me.b.i] * 40; assert.ok(!ask(), 'at speed it would be a dodge');
  me.b.h += Math.PI; assert.ok(ask(), 'facing the wrong way'); assert.ok(me.safe > 2); me.b.vx = me.b.vz = 0; assert.ok(!ask(), 'twice within four seconds');
  w.t = 15; assert.ok(ask(), 'standing'); assert.ok(me.safe < 1, 'quick returns would be a shield');
});
test('the race waits longer for the slow when it is long, and two who cross the line together keep their order', () => {
  assert.equal(closing(100), 140); assert.equal(closing(340), 442);
  const w = new World({ track: 'dubai', laps: 1, players: [{ id: 1, name: 'a', car: 'bars' }, { id: 2, name: 'b', car: 'bars' }] }); w.t = 50; for (const c of [w.car(2), w.car(1)]) { c.lap = c.top = 0; w.crossed(c, w.tr.N - 1, 0, w.tr.N); }
  assert.deepEqual(w.ranking().map(c => c.id), [2, 1]); assert.deepEqual(w.drain().filter(e => e.k === 'done').map(e => [e.id, e.pos]), [[2, 1], [1, 2]]);
});
test('a bot that leans on the wall does not reverse for ever', () => {
  const w = new World({ track: 'dubai', rng: () => .5, players: [{ id: 1, name: 'b', car: 'bars', bot: true }] }), c = w.car(1); w.t = 5; let held = 0, most = 0;
  for (let i = 0; i < 600; i++) { c.b.vx = c.b.vz = 0; w.bot(c, DT); held = c.rev > 0 ? held + DT : 0; most = Math.max(most, held); } assert.ok(most > .5 && most < 1.5, `${most}`);
});
test('a car that is struck in a slide spins on instead of stopping dead', () => {
  const tr = getTrack('dubai'), blow = { keep: .45, up: 8, spin: 2.6, stun: .5 }; let n = 0, all = 0, turned = 0;
  for (const c of CARS) for (let k = 0; k < 32; k++) {
    const s = k & 1 ? 1 : -1, b = on(tr, 40, 0, 40 + (k >> 1) % 4 * 5), side = k & 2 ? 1 : -1, T = .28 + (k >> 3) * .06; for (let t = 0; t < T; t += DT) stepCar(b, c, { gas: 1, brake: 0, s, hb: true }, DT, tr);
    applyHit(b, { ...blow, spin: blow.spin * side }, c.mass); let was = kmh(b), worst = 0, slip = 0; all++;
    for (let i = 0; i < 90; i++) { stepCar(b, c, { gas: 1, brake: 0, s, hb: i < 20 }, DT, tr); if (b.wallT > 0) break; const v = kmh(b); if (was > 40) worst = Math.max(worst, (was - v) / 3.6 / DT / 9.8); was = v; if (v > 20) slip = Math.max(slip, Math.abs(Math.atan2(Math.sin(Math.atan2(b.vx, b.vz) - b.h), Math.cos(Math.atan2(b.vx, b.vz) - b.h)))); }
    if (slip > 1.6) turned++; if (worst > 6) n++;
  }
  assert.ok(turned > 10, `only ${turned} of ${all} turned round, the test shows nothing`); assert.equal(n, 0, `${n} of ${all} lost speed as if they had met a wall`);
});
test('bots drive round a car that does not move', () => {
  for (const [track, seed] of [['paris', 3], ['tokyo', 4], ['monument', 5]]) {
    const w = race(track, 'kaban', seed, 1), still = new Map(), me = page(w, 99); let worst = 0; for (let i = 0; i < 80 / DT; i++) {
      me.b.vx = me.b.vz = me.b.w = 0; me.step(); w.tick(); w.drain();
      for (const c of w.cars) if (c.bot && !c.dead && !c.done && w.t > 1) { const s = kmh(c.b) < 6 ? (still.get(c.id) || 0) + DT : 0; still.set(c.id, s); worst = Math.max(worst, s); }
    }
    assert.ok(worst < 6, `${track}: a bot stood for ${worst.toFixed(1)} s`);
  }
});
test('the brake wins over the boost', () => {
  const tr = getTrack('dubai');
  for (const c of CARS) { const stop = boost => { const b = on(tr, 40, 0, 200 / 3.6); b.boost = boost; for (let i = 0; i < 1.5 / DT; i++) stepCar(b, c, { gas: 0, brake: 1, s: 0, hb: false }, DT, tr); return kmh(b); }; assert.ok(stop(2.4) < stop(0) + 12, `${c.name}: ${stop(2.4) | 0} against ${stop(0) | 0} km/h`); }
});
test('the handbrake stops the car and holds it on a slope', () => {
  const tr = getTrack('alps'); let i = 0; for (let k = 1; k < tr.N; k++) if (Math.abs(tr.Y[(k + 4) % tr.N] - tr.Y[k]) > Math.abs(tr.Y[(i + 4) % tr.N] - tr.Y[i])) i = k;
  for (const c of CARS) { const b = on(tr, i, 0, 15); for (let k = 0; k < 4 / DT; k++) stepCar(b, c, { gas: 0, brake: 0, s: 0, hb: true }, DT, tr); const { x, z } = b; for (let k = 0; k < 6 / DT; k++) stepCar(b, c, { gas: 0, brake: 0, s: 0, hb: true }, DT, tr); assert.ok(Math.hypot(b.x - x, b.z - z) < .5, `${c.name} rolled ${Math.hypot(b.x - x, b.z - z).toFixed(1)} m`); }
});
test('a wall sends the car on its way, also when it faces the wrong way', () => {
  const tr = getTrack('dubai');
  for (const c of CARS) for (const back of [0, Math.PI]) { const b = on(tr, 60, tr.wall - 1.35, 0, back + (back ? .06 : -.06)); let t = 0; for (let i = 0; i < 3 / DT; i++) { stepCar(b, c, { gas: 1, brake: 0, s: 0, hb: false }, DT, tr); if (b.wallT > .25) t += DT; } assert.ok(t < 1.2, `${c.name} ${back ? 'wrong way' : 'forward'}: ${t.toFixed(1)} s on the wall`); }
});
