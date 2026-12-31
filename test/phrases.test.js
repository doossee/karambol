import test from 'node:test'; import assert from 'node:assert/strict'; import { phrase, phrases, words } from '../public/client/phrases.js'; import { Room } from '../public/shared/room.js';
test('a ready phrase goes through a room unchanged and comes back in the words of the reader; a text of somebody\'s own is not taken for one', () => {
  const got = [], r = new Room('ABCDEF'), id = r.join(m => got.push(m), { name: 'A' }); assert.ok(phrases().length > 5);
  for (const [shown, sent] of phrases()) { assert.equal(words(shown), sent); r.handle(id, { k: 'chat', t: sent }); assert.equal(phrase(got.findLast(m => m.k === 'chat').t), shown); }
  assert.equal(phrase('Привет всем'), null); assert.equal(words('Привет всем'), 'Привет всем');
});
