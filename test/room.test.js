import test from 'node:test'; import assert from 'node:assert/strict';
import { Room, MAX } from '../public/shared/room.js'; import { World } from '../public/shared/world.js'; import { ITEMS } from '../public/shared/cars.js'; import { TRACKS } from '../public/shared/tracks.js';
const box = () => { const got = []; return [got, m => got.push(m)]; }, last = (g, k) => g.filter(m => m.k === k).at(-1), item = id => ITEMS.findIndex(i => i.id === id);
test('host moves on when the host leaves; the thirteenth player is refused', () => {
  const r = new Room('T'), ids = Array.from({ length: MAX }, () => r.join(() => {}, { name: 'x' }));
  assert.equal(r.join(() => {}, {}), null); r.leave(ids[0]); assert.equal(r.host, ids[1]);
  assert.equal(new Set([...r.members.values()].map(m => m.paint)).size, MAX - 1);
});
test('only the host changes settings and starts; bad values are ignored', () => {
  const r = new Room('T'), a = r.join(() => {}, {}), b = r.join(() => {}, {});
  r.handle(b, { k: 'set', set: { laps: 7 } }); r.handle(b, { k: 'start' }); assert.equal(r.set.laps, 3); assert.equal(r.state, 'lobby');
  r.handle(a, { k: 'set', set: { laps: 999, track: '../x', bots: 99 } }); assert.equal(r.set.laps, 3); assert.equal(r.set.track, 'samarkand'); assert.equal(r.set.bots, MAX - 1);
});
test('a player who drops out mid-race is replaced by a bot and the race ends', () => {
  const r = new Room('T'), [ga, sa] = box(), a = r.join(sa, { name: 'A' }), b = r.join(() => {}, { name: 'B' });
  r.change({ laps: 1, bots: 2 }); r.handle(a, { k: 'start' }); for (let i = 0; i < 400; i++) r.update(1 / 60); r.leave(b);
  for (let i = 0; i < 60 * 200 && r.state === 'race'; i++) { if (i === 300) r.world.car(a).bot = true; r.update(1 / 60); }
  assert.equal(r.state, 'results'); assert.equal(last(ga, 'end').results.length, 4);
});
const duel = () => { const w = new World({ track: 'dubai', rng: () => .5, players: [{ id: 1, name: 'a', car: 'bars' }, { id: 2, name: 'b', car: 'bars' }] }); w.t = 1; w.balls.forEach(b => b.t = 99); const [a, b] = w.cars, t = w.tr; for (const [c, i] of [[a, 100], [b, 112]]) Object.assign(c.b, { i, x: t.X[i], y: t.Y[i], z: t.Z[i], h: Math.atan2(t.TX[i], t.TZ[i]), ground: t.Y[i] }); return [w, a, b]; };
for (const id of ['bitok', 'duplet', 'razboy', 'magnit']) test(`${id} reaches the car ahead`, () => { const [w, a, b] = duel(); if (id === 'razboy') Object.assign(b.b, { x: a.b.x + 6, z: a.b.z }); a.items = [item(id)]; w.use(1); for (let i = 0; i < 90; i++) w.tick(); assert.ok(b.hp < 100); assert.equal(a.hp, 100); });
test('a shield blocks, repair heals, a pocket hits whoever drives over it', () => {
  let [w, a, b] = duel(); b.items = [item('bort')]; w.use(2); a.items = [item('bitok')]; w.use(1); for (let i = 0; i < 60; i++) w.tick(); assert.equal(b.hp, 100);
  b.hp = 20; b.items = [item('pit')]; w.use(2); assert.ok(b.hp > 60);
  [w, a, b] = duel(); b.items = [item('luza')]; w.use(2); for (let i = 0; i < 40; i++) w.tick(); const s = w.shots[0]; assert.equal(s.kind, 'luza'); Object.assign(a.b, { x: s.x, z: s.z, y: s.y, i: s.i }); w.tick(); assert.ok(a.hp < 100);
});
test('malformed or teleporting state is ignored', () => { const [w, a] = duel(), x = a.b.x; for (const s of [null, [1], Array(11).fill('q'), [NaN, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [x + 500, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]]) w.setState(1, s); assert.equal(a.b.x, x); });
for (const { id } of TRACKS) test(`bots finish a race on ${id}`, () => { const w = new World({ track: id, laps: 1, players: Array.from({ length: 6 }, (_, i) => ({ id: i + 1, name: 'b', car: ['bars', 'kaban', 'strizh'][i % 3], bot: true })) }); while (!w.over && w.t < 150) { w.tick(); w.drain(); } assert.ok(w.over); assert.ok(w.cars.every(c => c.done)); });
test('who waits during a race may change the car, who drives may not', () => {
  const r = new Room('T'), a = r.join(() => {}, { name: 'A', car: 'bars' }); r.change({ bots: 1 }); r.handle(a, { k: 'start' });
  const [gb, sb] = box(), b = r.join(sb, { name: 'B', car: 'bars' });
  r.handle(b, { k: 'me', car: 'kaban', name: 'Guest', ready: true }); r.handle(a, { k: 'me', car: 'molot' });
  const m = last(gb, 'room').members; assert.deepEqual(m.map(x => [x.name, x.car, x.ready]), [['A', 'bars', false], ['Guest', 'kaban', false]]);
});
test('the chat keeps its signs, the first ping is shown at once', () => {
  const [g, s] = box(), r = new Room('T'), a = r.join(s, { name: 'A' });
  r.handle(a, { k: 'chat', t: ' I <3 this -> track\u0007 ' }); assert.equal(last(g, 'chat').t, 'I <3 this -> track');
  const n = g.filter(m => m.k === 'room').length; r.handle(a, { k: 'ping', t: 1, p: 24 }); r.handle(a, { k: 'ping', t: 2, p: 25 });
  assert.equal(g.filter(m => m.k === 'room').length, n + 1); assert.equal(last(g, 'room').members[0].ping, 24);
});
test('names that cannot be seen or read become plain ones', () => {
  const r = new Room('T'), name = n => r.members.get(r.join(() => {}, { name: n })).name;
  assert.equal(name('\u200b\u200b'), 'Racer'); assert.equal(name('\u202eabc'), 'abc'); assert.equal(name('<b>Ann</b>'), 'bAnn/b'); assert.equal(name('a' + '\u0301'.repeat(15)), 'a\u0301\u0301'); assert.equal(name('123456789012345\u{1F600}\u{1F600}'), '123456789012345\u{1F600}');
});
test('the others are told who has left a race', () => {
  const r = new Room('T'), [g, s] = box(), a = r.join(s, { name: 'A' }), b = r.join(() => {}, { name: 'B' }); r.change({ bots: 1 }); r.handle(a, { k: 'start' }); for (const id of [a, b]) r.handle(id, { k: 'loaded' }); r.update(.02); r.leave(b); r.update(.02);
  assert.ok(g.some(m => m.k === 'ev' && m.ev.some(e => e.k === 'left' && e.id === b)));
});
