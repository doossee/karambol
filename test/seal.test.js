import test from 'node:test'; import assert from 'node:assert/strict'; import { secret } from '../public/client/seal.js';
test('whoever knows the code of a room reads its words, nobody else does', async () => {
  const [a, b, c] = await Promise.all(['ABCDEF', 'ABCDEF', 'ABCDEG'].map(secret)), m = { id: '1', s: { n: 1, d: 'Привет' } }, x = await a.seal(m), y = await a.seal(m);
  assert.equal(a.place, b.place); assert.notEqual(a.place, c.place); assert.match(a.place, /^[0-9a-f]{32}$/); assert.ok(!a.place.includes('ABCDEF'));
  assert.deepEqual(await b.open(x), m); assert.notDeepEqual(x, y); assert.equal(await c.open(x), null); x[20] ^= 1; assert.equal(await b.open(x), null); assert.equal(await b.open(new Uint8Array(3)), null);
});
