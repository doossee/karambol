import test from 'node:test'; import assert from 'node:assert/strict'; import { setTimeout as wait } from 'node:timers/promises';
import { made } from './rtc.mjs'; import { places } from './places.mjs'; import { meet } from '../public/client/meet.js'; import { secret } from '../public/client/seal.js'; import { PROTOCOL, VERSION } from '../public/shared/version.js';
globalThis.document = { hidden: false, addEventListener() { }, removeEventListener() { } }; globalThis.fetch = async () => ({ ok: false }); const { door } = await import('../public/client/friends.js'), { web } = await import('../public/client/web.js');
const until = async (f, ms = 4000) => { for (const end = Date.now() + ms; !f(); await wait(10)) assert.ok(Date.now() < end, 'waited in vain for ' + f); };
// The door of a room and somebody who speaks at its meeting place: say() returns what the door has answered to it.
async function room(t) {
  const p = await places(), s = await secret('ABCDEF'), heard = [], lines = []; web.meet = p.list; const d = door('ABCDEF', on => { const l = { ...on, got: [], send: t => l.got.push(t), close: () => l.gone = true }; lines.push(l); return l; }, () => { }), m = meet(s.place, b => s.open(b).then(x => heard.push(x)), p.list); await until(() => d.open && m.links.every(l => l[1] === 'open'));
  t.after(() => { d.close(); m.close(); p.close(); }); return { d, lines, async say(o) { const n = heard.length; m.say(await s.seal({ me: 'me', p: PROTOCOL, ...o })); await wait(300); return heard.slice(n); } };
}
const offer = n => ({ n, d: { type: 'offer', sdp: 'v=0' } }), pcs = async f => { const n = made.length, r = await f(); return [made.length - n, r]; };

test('a friend is answered, a line that has ended here is not repaired: its owner comes in anew', async t => {
  const r = await room(t); assert.deepEqual(await pcs(() => r.say({ id: 'old', s: offer(2) })), [0, []]);
  const [n, a] = await pcs(() => r.say({ id: 'a', s: offer(1) })); assert.equal(n, 1); assert.equal(a[0].to, 'a'); assert.equal(a[0].s.d.type, 'answer'); made.at(-1).open(); assert.equal(r.d.friends, 1); assert.equal(r.lines.length, 1);
  assert.deepEqual((await r.say({ id: 'b', p: PROTOCOL + 1, s: offer(1) })), [{ to: 'b', no: VERSION }]);
});
test('after the player has left the room the friends inside keep their lines, nobody else comes', async t => {
  const r = await room(t); await r.say({ id: 'a', s: offer(1) }); made.at(-1).open(); r.d.leave(); const [n, a] = await pcs(() => r.say({ id: 'a', s: offer(2) })); assert.equal(n, 0); assert.equal(a[0].s.n, 2);
  assert.deepEqual(await pcs(() => r.say({ id: 'b', s: offer(1) })), [0, []]);
});
test('a friend sees and enters no other room of the program', async t => {
  const r = await room(t); await r.say({ id: 'a', s: offer(1) }); const c = made.at(-1), sent = []; c.open(); for (const l of c.lanes) l.send = d => sent.push(d); const hear = m => c.lanes[0].onmessage({ data: typeof m === 'string' ? m : JSON.stringify(m) });
  for (const m of [{ k: 'list' }, { k: 'create' }, { k: 'join', code: 'QQQQQQ' }, { k: 'join' }, 'x', 'null']) hear(m); assert.deepEqual(r.lines[0].got, []); hear({ k: 'join', code: 'abcdef', name: 'B' }); hear({ k: 'ping', t: 1 }); assert.equal(r.lines[0].got.length, 2);
  r.lines[0].message('{"k":"rooms","rooms":[{"code":"QQQQQQ"}]}'); r.lines[0].message('{"k":"net","v":"1"}'); r.lines[0].message('{"k":"room"}'); assert.deepEqual(sent.filter(d => d.length > 1), ['{"k":"room"}']);
});
