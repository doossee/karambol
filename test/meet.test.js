import test from 'node:test'; import assert from 'node:assert/strict'; import { setTimeout as wait } from 'node:timers/promises';
import { meet, newKey, note } from '../public/client/meet.js'; import { places } from './places.mjs';
const word = s => new TextEncoder().encode(s.padEnd(12)), until = async (f, ms = 4000) => { for (const end = Date.now() + ms; !f(); await wait(10)) assert.ok(Date.now() < end, 'waited in vain for ' + f); };
const guest = (place, list) => { const got = [], m = meet(place, b => got.push(new TextDecoder().decode(b).trim()), list); return { got, m }; };

test('a word comes to everybody else once, over whichever services live', async () => {
  const p = await places(), list = [...p.list, 'nostr ws://127.0.0.1:9/dead', 'pigeon ws://127.0.0.1:9'], a = guest('here', list), b = guest('here', list), c = guest('here', list), d = guest('there', list);
  await until(() => [a, b, c, d].every(q => q.m.links.filter(l => l[1] === 'open').length === 2)); a.m.say(word('hello')); await until(() => b.got.length && c.got.length); await wait(100);
  assert.deepEqual([a.got, b.got, c.got, d.got], [[], ['hello'], ['hello'], []]); assert.ok(a.m.open);
  a.m.close(); a.m.say(word('late')); await wait(100); assert.equal(b.got.length, 1); assert.equal(a.m.open, false); [b, c, d].forEach(q => q.m.close()); p.close();
});
test('a word said before the services answer or while they are away is not lost', async () => {
  const p = await places(), b = guest('here', p.list); await until(() => b.m.open); const a = guest('here', p.list); a.m.say(word('early')); await until(() => b.got.length === 1);
  p.drop(2); await until(() => !a.m.open); a.m.say(word('meanwhile')); await until(() => b.got.includes('meanwhile'), 6000); await wait(50); assert.equal(b.got.length, 2); a.m.close(); b.m.close(); p.close();
});
test('after a change of the network dead lines are dialled again, living ones stay', async () => {
  const p = await places(), up = q => until(() => q.m.links.length === 2 && q.m.links.every(l => l[1] === 'open')), a = guest('here', p.list); await up(a); const b = guest('here', p.list); await up(b); a.m.wake(); a.m.wake(); await wait(2200); assert.equal(p.count, 4);
  p.deaf(2); a.m.say(word('found')); await wait(100); assert.equal(b.got.length, 0); a.m.wake(); await until(() => b.got.length); assert.deepEqual(b.got, ['found']); await up(a); assert.equal(p.count, 6); a.m.close(); b.m.close(); p.close();
});
test('strange words are left alone', async () => {
  const p = await places(), a = guest('here', p.list.slice(1)); await until(() => a.m.open); const x = p.seen.find(m => m[1] === 'm')[2]['#x'][0], key = newKey();
  const s = new WebSocket(`ws://127.0.0.1:${p.port}`); await new Promise(r => s.onopen = r); for (const t of ['', 'x', '0123456789abcdef****', null, 7, btoa('hi'.padEnd(12)), btoa('hi'.padEnd(12) + 'again')]) s.send(JSON.stringify(['EVENT', await note(key, [['x', x]], t)]));
  await until(() => a.got.length); await wait(50); assert.deepEqual(a.got, ['hi']); s.close(); a.m.close(); p.close();
});
test('a long word goes to a full room without a frame that a tracker refuses', async () => {
  const p = await places(), all = Array.from({ length: 12 }, () => guest('here', p.list.slice(0, 1))); await until(() => all.every(q => q.m.open)); all[0].m.say(word('x'.repeat(4000)));
  await wait(150); assert.ok(p.seen.every(m => JSON.stringify(m).length < 16000)); assert.ok(all.slice(1).filter(q => q.got.length).length >= 2); all.forEach(q => q.m.close()); p.close();
});
test('what a relay has kept from earlier is not taken for news, and a word with a short life is not told to a service that comes late', async () => {
  const p = await places(true), nostr = p.list.slice(1), a = guest('here', nostr); await until(() => a.m.open); a.m.say(word('an old room')); await wait(100); const b = guest('here', nostr); await until(() => b.m.open); await wait(100); assert.deepEqual(b.got, []); a.m.say(word('a new room')); await until(() => b.got.length); assert.deepEqual(b.got, ['a new room']);
  p.drop(1); await until(() => !b.m.open); a.m.close(); p.drop(); b.m.say(word('short'), 200); b.m.say(word('long')); const n = p.seen.length; await until(() => b.m.open, 6000); await wait(100); assert.equal(p.seen.slice(n).filter(m => m[0] === 'EVENT').length, 1); b.m.close(); p.close();
});
