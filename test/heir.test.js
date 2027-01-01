import test from 'node:test'; import assert from 'node:assert/strict'; import { setTimeout as wait } from 'node:timers/promises';
import { made } from './rtc.mjs'; globalThis.document ??= { hidden: false, addEventListener() { }, removeEventListener() { } }; const { heir } = await import('../public/client/heir.js');
const room = (me, next, ids) => [{ k: 'joined', id: me }, { k: 'room', heir: next, members: ids.map(id => ({ id })) }], will = { k: 'will', state: 'race' };
// A page in a room: what it has done, and the lines that it holds to the others.
async function page(t, me, next, ids) {
  const did = [], h = heir({ send: m => did.push(['send', m]), take: x => did.push(['take', x]), follow(l, hook) { did.push(['follow', l]); hook({ message: m => did.push(['hears', m]), state() { }, close() { } }); }, fail: () => did.push(['fail']) }); t.after(() => h.close());
  room(me, next, ids).forEach(m => h.hear(m)); if (me === next) h.hear(will); const lines = [];
  if (me === next) for (const id of ids.filter(i => i !== me && i !== 1)) { h.hear({ k: 'sig', from: id, s: { a: 'a' + id, n: 1, d: { type: 'offer', sdp: 'v=0' } } }); const c = made.at(-1); await wait(20); c.open(); const say = d => c.lanes[0].onmessage({ data: d }); lines.push({ c, say, call: () => { const go = setInterval(() => say('{"k":"call"}'), 300); say('{"k":"call"}'); t.after(() => clearInterval(go)); } }); }
  else { lines.push(made.at(-1)); await wait(20); lines[0].open(); } return { h, did, lines, has: k => did.find(d => d[0] === k) };
}
test('the heir goes on when the room has said so, at once; and when all the others miss it too', async t => {
  const a = await page(t, 2, 2, [1, 2, 3]); a.h.hear({ ...will, now: true }); await wait(150); assert.equal(a.has('take')[1].sure, true); assert.equal(a.has('take')[1].lines.length, 1);
  const b = await page(t, 2, 2, [1, 2, 3, 4]); b.h.ended(true); b.lines[0].call(); await wait(400); assert.ok(!b.has('take')); b.lines[1].call(); await wait(300); assert.ok(b.has('take'));
});
test('a heir that has lost only its own line takes nothing', async t => {
  const a = await page(t, 2, 2, [1, 2, 3]); a.h.ended(true); a.lines[0].say('{"k":"lives"}'); await wait(200); assert.ok(a.has('fail') && !a.has('take'));
});
test('one who sleeps or says nonsense does not hold up the others', async t => {
  const a = await page(t, 2, 2, [1, 2, 3, 4, 5]); a.h.ended(false); a.lines[0].call(); a.lines[1].call(); a.lines[2].say('{"k":"lives"}'); await wait(1000); assert.ok(!a.has('take')); await wait(6500); assert.ok(a.has('take') && !a.has('fail'));
});
test('a player follows the heir only when the room is missed', async t => {
  const a = await page(t, 3, 2, [1, 2, 3]), lane = a.lines[0].lanes[0], say = m => lane.onmessage({ data: JSON.stringify(m) }); assert.ok(a.h.ready); say({ k: 'room', n: 1 }); await wait(50); assert.ok(!a.has('follow')); a.h.hear({ k: 'moved' }); await wait(200); assert.ok(a.has('follow')); assert.deepEqual(a.has('hears')[1], { k: 'room', n: 1 });
  const b = await page(t, 3, 2, [1, 2, 3]); b.lines[0].lanes[0].onmessage({ data: '{"k":"room"}' }); await wait(3300); assert.ok(!b.has('follow')); assert.ok(!b.h.ready);
});
