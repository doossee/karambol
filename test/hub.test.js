import test from 'node:test'; import assert from 'node:assert/strict';
import { Hub, isCode } from '../public/shared/hub.js'; import { frame, read } from '../public/shared/wire.js';
// A page: what it hears, and say() with the message as it goes over a line.
const page = (hub, owner) => { const got = [], line = hub.enter(m => got.push(read(frame(m))), owner); return { got, last: k => got.findLast(m => m.k === k), say: m => line.hear(JSON.stringify(m)), line }; };
const clock = async f => { const real = performance.now, t = { now: 1000 }; performance.now = () => t.now; try { await f(t); } finally { performance.now = real; } };
test('a room is entered by its code, races on in bytes, and passes to the next player', () => {
  const hub = new Hub(), a = page(hub, true), b = page(hub); a.say({ k: 'create', name: 'A', car: 'bars' }); const { code } = a.last('joined'); assert.ok(isCode(code), code); assert.ok(hub.busy);
  b.say({ k: 'join', code: code.toLowerCase(), name: 'B' }); assert.equal(b.last('room').members.length, 2); a.say({ k: 'start' }); for (const p of [a, b]) p.say({ k: 'loaded' });
  for (let i = 0; i < 60; i++) hub.update(1 / 60); assert.equal(b.last('snap').cars.length, 7); assert.deepEqual(a.last('snap'), b.last('snap')); a.line.leave(); hub.update(1 / 60); assert.equal(b.last('room').host, b.last('joined').id); assert.equal(b.last('ev').ev[0].k, 'left');
});
test('a wrong code tells the page which room it has not found', () => { const p = page(new Hub()); p.say({ k: 'join', code: 'qwerty' }); assert.deepEqual(p.last('err').lost, 'QWERTY'); assert.ok(!isCode('ABCD') && !isCode('ABCDEI') && !isCode(5) && isCode('ABCDEF')); });
test('a guest makes three rooms at most, floods are not heard, and only the owner has more to ask', () => clock(t => {
  const hub = new Hub(), g = page(hub), rooms = () => hub.rooms.size; for (let i = 0; i < 9; i++) g.say({ k: 'create' }); assert.equal(rooms(), 3); t.now += 1100; for (let i = 0; i < 30; i++) g.say({ k: 'me', name: 'n' + i });
  assert.equal(g.last('room').members[0].name, 'n9'); t.now += 1100; for (let i = 0; i < 500; i++) g.say({ k: 'ping', t: i }); assert.equal(g.last('pong').t, 199); t.now += 1100; let asked = 0; const o = hub.enter(() => {}, true, { internet: m => asked += m.on }); o.hear('{"k":"internet","on":1}'); g.say({ k: 'internet', on: 1 }); assert.equal(asked, 1); assert.throws(() => o.hear('{'), SyntaxError); o.hear('null'); o.hear('5');
}));
test('an empty room ends soon, one that has lost its player waits ten minutes', () => {
  const hub = new Hub(), a = page(hub), b = page(hub); a.say({ k: 'create' }); b.say({ k: 'create' }); a.say({ k: 'leave' }); b.line.leave(); hub.update(21); assert.equal(hub.rooms.size, 1); assert.ok(!hub.busy); const [code] = hub.rooms.keys(); assert.equal(code, b.last('joined').code);
  const c = page(hub); c.say({ k: 'join', code }); assert.equal(c.last('room').members.length, 1); hub.update(1); c.line.leave(); hub.update(599); assert.equal(hub.rooms.size, 1); hub.update(2); assert.equal(hub.rooms.size, 0);
});
test('a state that comes late over the internet does not throw the car back', () => {
  const hub = new Hub(), a = page(hub, true); a.say({ k: 'create' }); a.say({ k: 'set', set: { bots: 0 } }); a.say({ k: 'start' }); a.say({ k: 'loaded' }); for (let i = 0; i < 330; i++) hub.update(1 / 60);
  const [{ world: w }] = hub.rooms.values(), { b } = w.cars[0], at = n => { const s = Array(13).fill(0), i = b.i + 1; s[0] = w.tr.X[i]; s[1] = w.tr.Y[i]; s[2] = w.tr.Z[i]; s[3] = b.h; return a.say({ k: 'st', n, t: w.t, s }); };
  const i = b.i; at(5); assert.equal(b.i, i + 1); at(4); at(5); assert.equal(b.i, i + 1); at(6); assert.equal(b.i, i + 2); at(undefined); assert.equal(b.i, i + 3); at(3); assert.equal(b.i, i + 3);
});
