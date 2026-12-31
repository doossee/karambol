import test from 'node:test'; import assert from 'node:assert/strict';
import { World } from '../public/shared/world.js'; import { CARS } from '../public/shared/cars.js'; import { pack, unpack } from '../public/shared/wire.js';
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
const race = (track, mode) => new World({ track, laps: 3, mode, time: 60, level: 'hard', players: CARS.concat(CARS.slice(0, 4)).map((c, i) => ({ id: i < 3 ? i + 1 : -i, name: 'x', car: c.id, bot: true })) });
test('a packed picture of a race says the same as the text, in one packet and in less than half of the bytes', () => {
  for (const [track, mode] of [['tokyo', 'race'], ['alps', 'hunt'], ['dubai', 'race']]) {
    const w = race(track, mode); let text = 0, bytes = 0, n = 0, whole = 0;
    while (w.t < 45 && !w.over) { w.tick(); if (n++ % 2) continue; const m = w.snapshot(), p = pack(m); whole++; if (!p) continue; same(unpack(p), m); text += JSON.stringify(m).length; bytes += p.length; assert.ok(p.length <= 1150); }
    assert.ok(text && bytes < text * .5, `${track}: ${Math.round(bytes / whole)} bytes against ${Math.round(text / whole)}`);
  }
});
test('waiting for players is told, a slice of a larger buffer is read, and odd values go as text', () => {
  const m = { ...race('rio', 'race').snapshot(), late: 3 }, p = pack(m), big = new Uint8Array(p.length + 9); big.set(p, 5);
  same(unpack(big.subarray(5, 5 + p.length)), m); same(unpack(p.buffer), m);
  const o = structuredClone(m); o.cars[0][1] = 1e9; assert.equal(pack(o), null); o.cars[0][1] = NaN; assert.equal(pack(o), null); assert.ok(pack(m));
  assert.equal(unpack(new Uint8Array([9, 1, 2])), null); assert.throws(() => unpack(p.subarray(0, 40)));
});
