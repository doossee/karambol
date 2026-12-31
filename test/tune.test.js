import test from 'node:test'; import assert from 'node:assert/strict';
import { CARS } from '../public/shared/cars.js'; import { FEEL } from '../public/shared/physics.js'; import { Room } from '../public/shared/room.js';
import { cleanDials, DIALS, tuned, turned, WAYS } from '../public/shared/tune.js';
const ids = DIALS.flatMap(g => g[1]).map(d => d[0]), bars = CARS.find(c => c.id === 'bars');
test('without dials the car drives as usual, and trying never changes the usual one', () => {
  const was = structuredClone(bars), f = { ...FEEL }; for (const [w] of WAYS) assert.equal(turned(tuned(bars, {}), 42, w), turned(bars, 42, w)); tuned(bars, Object.fromEntries(ids.map(i => [i, 60]))); assert.deepEqual(bars, was); assert.deepEqual(FEEL, f);
});
test('each dial of the bend moves its own way of taking it', () => {
  const by = (dial, w) => turned(tuned(bars, { [dial]: 140 }), 42, w) - turned(tuned(bars, { [dial]: 60 }), 42, w);
  for (const [dial, w] of [['grip', 'gas'], ['tuck', 'lift'], ['swing', 'slide'], ['whip', 'rush'], ['steer', 'gas']]) assert.ok(by(dial, w) > .5, `${dial}: ${by(dial, w)}`);
  for (const dial of ['tuck', 'coast', 'swing', 'whip', 'pull']) assert.ok(Math.abs(by(dial, 'gas')) < .5, `${dial} touches driving on the gas: ${by(dial, 'gas')}`);
});
test('odd saved dials do no harm, and no car breaks at the ends of a dial', () => {
  assert.deepEqual(cleanDials(null), {}); assert.deepEqual(cleanDials({ grip: 'x', tuck: 1e9, top: 100, other: 5 }), { tuck: 300 });
  for (const c of CARS) for (const [, list] of DIALS) for (const [id, , low, high] of list) for (const v of [low, high]) for (const [w] of WAYS) { const a = turned(tuned(c, { [id]: v }), 55, w); assert.ok(a > 5 && a < 400, `${c.name} ${id} ${v} ${w}: ${a}`); }
});
test('the test ground has no end, and no message from a room can ask for it', () => {
  const r = new Room('SOLO'), id = r.join(() => { }, {}); r.handle(id, { k: 'set', set: { mode: 'test' } }); assert.equal(r.set.mode, 'race');
  Object.assign(r.set, { mode: 'test', bots: 0, laps: 1 }); r.start(); r.handle(id, { k: 'loaded' }); const w = r.world, c = w.car(id); for (let l = 0; l < 4; l++) { w.crossed(c, w.tr.N - 1, 1, w.tr.N); w.tick(1 / 60); } assert.equal(c.done, 0); assert.ok(c.best >= 0); for (let i = 0; i < 60 * 300; i++) w.tick(1 / 60); assert.equal(w.over, false);
});
