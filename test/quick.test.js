import test from 'node:test'; import assert from 'node:assert/strict'; import { setTimeout as wait } from 'node:timers/promises'; import './rtc.mjs';
globalThis.document = { hidden: false, addEventListener() { }, removeEventListener() { } }; globalThis.fetch = async () => ({ ok: false });
const { fair, matcher } = await import('../public/client/quick.js'), { Room, MAX } = await import('../public/shared/room.js');
const box = () => { const got = []; return [got, m => got.push(m)]; }, last = (g, k) => g.filter(m => m.k === k).at(-1), pass = (r, s) => { for (let i = 0; i < s * 10; i++) r.update(.1); };
const until = async (f, ms = 20000) => { for (const end = Date.now() + ms; !f(); await wait(20)) assert.ok(Date.now() < end, 'waited in vain for ' + f); };
// A meeting place without a network, and a player there: rooms has all rooms by code, dead ones let nobody in.
const square = () => { const all = new Set(); return Object.assign((name, hear) => { const me = { hear, open: true, say: m => all.forEach(o => o !== me && setTimeout(() => o.hear(m), 5)), close: () => all.delete(me) }; all.add(me); return me; }, { all, tell: m => all.forEach(o => o.hear(m)) }); };
const player = (place, rooms, code, dead = new Set()) => { const p = { at: null, went: [], waits: [] }; const leave = () => { if (p.at === code) rooms.delete(code); else if (p.at) rooms.get(p.at)?.n && rooms.get(p.at).n--; p.at = null; };
  p.m = matcher({ go(c) { leave(); p.went.push(c); if (dead.has(c)) return setTimeout(() => p.m.missed(), 50); setTimeout(() => { if (!rooms.has(c)) return p.m.missed(); rooms.get(c).n++; p.at = c; p.m.inside(); }, 50); }, host(w) { p.waits.push(w); rooms.set(p.at = code, { code, n: 1, left: 30 }); }, room: () => p.at === code ? rooms.get(code) : null }, 20, place); return p; };

test('players who press the button at one time end in one room', async () => {
  const place = square(), rooms = new Map(), all = ['CCCCCC', 'AAAAAA', 'BBBBBB', 'DDDDDD'].map(c => player(place, rooms, c)); await until(() => rooms.size === 1 && [...rooms.values()][0].n === 4); assert.equal(new Set(all.map(p => p.at)).size, 1); all.forEach(p => p.m.close());
});
test('nobody there: a room of one\'s own after a few seconds; a room heard of is taken at once, the fuller one first', async () => {
  const place = square(), rooms = new Map(), a = player(place, rooms, 'AAAAAA'), t = Date.now(); await until(() => a.at); assert.ok(Date.now() - t < 6500); assert.ok(a.waits[0] > 13 && a.waits[0] < 18); a.m.close();
  const place2 = square(), b = player(place2, new Map([['EEEEEE', { n: 1 }], ['FFFFFF', { n: 3 }]]), 'AAAAAA'); place2.tell({ k: 'room', code: 'EEEEEE', n: 1, left: 15 }); place2.tell({ k: 'room', code: 'FFFFFF', n: 3, left: 15 }); await until(() => b.at, 1000); assert.equal(b.at, 'FFFFFF'); b.m.close();
});
test('rooms that are full, start now, make no sense or do not let in hold nobody up for long', async () => {
  const place = square(), dead = new Set(['QQQQQQ', 'RRRRRR', 'SSSSSS', 'TTTTTT']), p = player(place, new Map(), 'ZZZZZZ', dead);
  for (const m of [{ code: 'BBBBBB', n: MAX, left: 9 }, { code: 'CCCCCC', n: 2, left: 2 }, { code: 'x', n: 2, left: 9 }, { code: 'DDDDDD', n: '2', left: 9 }, { code: 'DDDDDD', n: 2 }, { code: 'DDDDDD', n: 2, left: null }]) place.tell({ k: 'room', ...m });
  await wait(600); assert.deepEqual(p.went, []); for (const code of dead) place.tell({ k: 'room', code, n: 11, left: 30 }); await until(() => p.at, 8000); assert.equal(p.went.length, 3); await wait(600); assert.ok(p.went.length <= 5); p.m.close();
});
test('a quick room fills up with bots, starts by itself and goes on to the next race', () => {
  const r = new Room('T', { quick: true, wait: 10 }), [g, s] = box(), a = r.join(s, { name: 'A' }); assert.equal(last(g, 'room').left, 10); assert.equal(r.set.bots, 7); pass(r, 8); const b = r.join(() => {}, { name: 'B' }); assert.ok(Math.abs(last(g, 'room').left - 8) < .01); assert.equal(r.set.bots, 6);
  for (const m of [{ k: 'start' }, { k: 'set', set: { laps: 7, track: 'rio', bots: 0 } }]) r.handle(a, m); assert.equal(r.state, 'lobby'); assert.equal(r.set.laps, 2); pass(r, 8.2); assert.equal(r.state, 'race'); assert.equal(last(g, 'start').cfg.players.length, 8);
  for (const id of [a, b]) r.handle(id, { k: 'lobby' }); assert.equal(r.state, 'race'); r.world.over = true; r.handle(a, { k: 'loaded' }); r.handle(b, { k: 'loaded' }); r.update(.02); assert.equal(r.state, 'results'); r.handle(a, { k: 'lobby' }); assert.equal(r.state, 'results'); pass(r, 12.2); assert.equal(r.state, 'lobby'); assert.ok(last(g, 'room').left <= 10); pass(r, 10.2); assert.equal(r.state, 'race');
});
test('alone in a quick room one may start at once; comers and goers do not put the start off for ever; other rooms keep waiting', () => {
  const r = new Room('T', { quick: true }), a = r.join(() => {}, {}); r.handle(a, { k: 'start' }); assert.equal(r.state, 'race');
  const q = new Room('T', { quick: true }); q.join(() => {}, {}); let t = 0; for (; q.state === 'lobby' && t < 200; t += 2) { const b = q.join(() => {}, {}); pass(q, 2); q.leave(b); } assert.ok(t < 75, t);
  const o = new Room('T'), [g, s] = box(); o.join(s, {}); pass(o, 100); assert.equal(o.state, 'lobby'); assert.ok(!('left' in last(g, 'room')));
});
test('what a room of strangers says is checked and tidied', () => {
  const r = new Room('T', { quick: true }), [g, s] = box(); r.join(s, { name: 'Ann' }); r.join(() => {}, { name: 'Bob' }); const m = last(g, 'room'); for (const k of ['members', 'next', 'left', 'state', 'host']) assert.deepEqual(fair(m)[k], m[k]); assert.deepEqual(fair(m, { hide: true, me: 2 }).members.map(x => x.name), ['Racer 1', 'Bob']);
  assert.equal(fair({ ...m, next: 'x' }), null); assert.equal(fair({ ...m, set: {} }), null); assert.equal(fair({ ...m, members: [{ id: 1, car: 'x' }] }), null); assert.equal(fair({ ...m, members: null }), null); assert.equal(fair({ ...m, members: [null] }), null); assert.equal(fair({ ...m, members: [{ ...m.members[0], name: '<b>' + 'x'.repeat(99), paint: 'url(//x)' }] }).members[0].name.length, 16); assert.match(fair({ ...m, members: [{ ...m.members[0], paint: 'url(//x)' }] }).members[0].paint, /^#/);
  pass(r, 21); const c = last(g, 'start'), f = fair(c, { hide: true }); assert.deepEqual(fair(c).cfg.players, c.cfg.players); assert.ok(f.cfg.players.every(p => p.id < 0 ? !/Racer/.test(p.name) : p.name === `Racer ${p.id}`)); assert.equal(fair({ ...c, cfg: null }), null); assert.equal(fair({ k: 'end', track: 'rio', results: 5 }), null); assert.ok(fair({ k: 'pong', t: 1 }));
});
test('after the closed doors of made up rooms two lonely hosts still meet', async () => {
  const place = square(), rooms = new Map(), fake = ['QQQQQQ', 'RRRRRR', 'SSSSSS'], a = player(place, rooms, 'AAAAAA', new Set(fake)), b = player(place, rooms, 'BBBBBB', new Set(fake)); for (const code of fake) place.tell({ k: 'room', code, n: 11, left: 30 }); await until(() => rooms.size === 1 && [...rooms.values()][0].n === 2); assert.equal(a.at, b.at); a.m.close(); b.m.close();
});
test('a room that was asked for and has not come is asked for again; whoever does not want to wait has one at once', async () => {
  let n = 0; const m = matcher({ go() { }, host: () => n++, room: () => null }, 20, square()); m.alone(); assert.equal(n, 1); await wait(8600); assert.equal(n, 2); m.close();
});
test('a whole race of an honest room passes the check unchanged, and text in the place of numbers does not', () => {
  const r = new Room('T', { quick: true }), [g, s] = box(), a = r.join(s, { name: 'A', car: 'bars' }); r.handle(a, { k: 'start' }); r.handle(a, { k: 'loaded' }); r.world.car(a).bot = true; for (let i = 0; i < 60 * 400 && r.state === 'race'; i++) r.update(1 / 60); assert.equal(r.state, 'results');
  const kinds = new Set(); for (const m of g.map(m => JSON.parse(JSON.stringify(m)))) { const f = fair(m); assert.ok(f, JSON.stringify(m).slice(0, 300)); if (m.k === 'snap' || m.k === 'ev') assert.deepEqual(f, m); if (m.k === 'end') assert.deepEqual(f.results, m.results); m.ev?.forEach(e => kinds.add(e.k)); } assert.ok(kinds.has('hit') && kinds.has('done') && kinds.has('lap') && kinds.has('wreck'), [...kinds].join());
  const end = last(g, 'end'), snap = last(g, 'snap'), start = last(g, 'start'), T = 'buy at x.com'; assert.equal(fair({ ...end, results: [{ ...end.results[0], pos: T, score: T, wrecks: T }] }).results[0].pos, 0); assert.equal(fair({ ...start, cfg: { ...start.cfg, laps: T } }), null); assert.equal(fair({ ...start, cfg: { ...start.cfg, mode: 'test' } }), null);
  for (const ev of [[{ k: 'done', id: 1, pos: T }], [{ k: 'done', id: 1, pos: 'idiot' }], [null], 5]) assert.equal(fair({ k: 'ev', ev }), null); const { pos, ...rest } = snap; for (const bad of [rest, { ...snap, cars: [[1, 2]] }, { ...snap, cars: [snap.cars[0].with(5, null)] }, { ...snap, late: T }, { ...snap, shots: [[1, 'no such one']] }]) assert.equal(fair(bad), null);
  const room = last(g, 'room'); assert.equal(fair({ ...room, left: 1e9 }).left, 60); assert.equal(fair({ ...room, members: [{ ...room.members[0], ping: T }] }).members[0].ping, 0);
});
