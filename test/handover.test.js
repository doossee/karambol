import test from 'node:test'; import assert from 'node:assert/strict';
import { Hub } from '../public/shared/hub.js'; import { Room } from '../public/shared/room.js'; import { World } from '../public/shared/world.js'; import { frame, read } from '../public/shared/wire.js'; import { TRACKS } from '../public/shared/tracks.js';
const page = (hub, owner) => { const got = [], line = hub.enter(m => got.push(read(frame(m))), owner); return { got, line, last: k => got.findLast(m => m.k === k), all: k => got.filter(m => m.k === k), say: m => line.hear(JSON.stringify(m)) }; };
// A room at a page with its player and two friends, in a race since `secs`.
function race(secs = 20, { quick, laps = 2 } = {}) {
  const hub = new Hub(true), a = page(hub, true), b = page(hub), c = page(hub); a.say({ k: 'create', name: 'Ann', can: 2, quick }); const { code } = a.last('joined');
  b.say({ k: 'join', code, name: 'Bob', car: 'kaban', can: 1 }); c.say({ k: 'join', code, name: 'Cem', car: 'strizh', can: 2 }); a.say({ k: 'set', set: { laps, bots: 4, track: 'dubai' } }); if (!quick) a.say({ k: 'start' });
  for (const p of [a, b, c]) p.say({ k: 'loaded' }); for (let i = 0; i < secs * 60; i++) hub.update(1 / 60); return { hub, a, b, c, code, room: hub.rooms.get(code) };
}
const moved = (r, gap = 0, me = 3, more = {}) => { const hub = new Hub(true), h = page(hub, true); h.say({ k: 'revive', will: { ...r.c.last('will'), ...more }, snap: r.c.last('snap'), gap, me }); return { hub, h, room: hub.rooms.get(r.code) }; };
const run = (hub, s) => { for (let i = 0; i < s * 60; i++) hub.update(1 / 60); };

test('a computer is the heir before a phone, the one that keeps the room never is, and the heir stays', () => {
  const r = race(1); assert.equal(r.a.last('room').heir, 3); assert.equal(r.a.last('room').keep, 1); assert.ok(r.c.last('will')); assert.equal(r.b.all('will').filter(m => m.state === 'race').length, 0); assert.equal(r.a.last('will'), undefined);
  const d = page(r.hub); d.say({ k: 'join', code: r.code, name: 'Dan', can: 2 }); assert.equal(d.last('room').heir, 3); r.c.line.leave(); assert.equal(d.last('room').heir, 4); assert.ok(d.last('will'));
  const h = new Hub(true), x = page(h, true), y = page(h); x.say({ k: 'create' }); y.say({ k: 'join', code: x.last('joined').code }); assert.equal(x.last('room').heir, null);
});
test('the race goes on where it was: places, balls in the hand, laps, damage and the settings', () => {
  const r = race(25); const w = r.room.world, bot = w.cars.find(c => c.bot); w.car(2).items = [3, 9]; w.car(2).hp = 41; bot.slow = 1; w.car(2).wrecks = 2; r.hub.update(1 / 30); r.hub.update(1 / 30); r.a.say({ k: 'hand' });
  assert.ok(r.b.last('moved')); assert.equal(r.c.last('moved'), undefined); const { room, h, hub } = moved(r), v = room.world; assert.equal(room.keep, 3); assert.equal(room.host, 3); assert.equal(room.turn, 1); assert.ok(Math.abs(v.t - w.t) < .05, `${v.t} ${w.t}`);
  for (const c of w.cars) { const q = v.car(c.id); assert.ok(Math.hypot(q.b.x - c.b.x, q.b.z - c.b.z) < .1); assert.deepEqual([q.items, q.lap, q.slot, q.wrecks, q.hp], [c.items, c.lap, c.slot, c.wrecks, Math.round(c.hp)]); }
  assert.deepEqual(v.balls.map(b => b.k), w.balls.map(b => b.k)); assert.equal(v.car(1).bot, true); assert.equal(v.car(1).name, 'Ann (bot)'); assert.equal(v.car(2).bot, false); assert.equal(h.last('room').set.laps, 2); assert.equal(h.last('room').members.length, 2); run(hub, 1); assert.ok(h.last('snap').t > w.t + .9);
});
test('the others take their seats and go on as the same players; who does not come is a bot', () => {
  const r = race(10), { hub, room } = moved(r), b = page(hub); b.say({ k: 'seat', code: r.code, id: 2 }); assert.equal(b.last('room').members.length, 2); assert.equal(b.last('joined'), undefined); assert.equal(b.last('room').heir, 2); assert.ok(b.last('ev').ev.every(e => e.k === 'ball'));
  const c = room.world.car(2), t = room.world.tr, i = (c.b.i + 2) % t.N; b.say({ k: 'st', n: 9999, t: room.world.t, s: [t.X[i], t.Y[i], t.Z[i], c.b.h, 5, 0, 5, 0, 0, 0, 0, 0, 0] }); assert.equal(c.b.i, i); const thief = page(hub); thief.say({ k: 'seat', code: r.code, id: 2 }); assert.equal(thief.got.length, 0);
  const s = race(10), q = moved(s); run(q.hub, 7); assert.equal(q.h.last('room').members.length, 1); assert.equal(q.room.world.car(2).name, 'Bob (bot)'); assert.ok(q.h.all('ev').some(m => m.ev.some(e => e.k === 'left' && e.id === 2)));
});
test('a pause is made up for: the clock and the bots go on, nothing happens to the people', () => {
  const r = race(20), w = r.room.world, { room } = moved(r, 4), v = room.world, bot = w.cars.find(c => c.bot); assert.ok(Math.abs(v.t - w.t - 4) < .1); assert.ok(v.prog(v.car(bot.id)) > w.prog(bot) + 20); assert.equal(v.car(2).hp, Math.round(w.car(2).hp)); assert.equal(v.car(2).dead, w.car(2).dead);
});
test('a car that crossed the line during the pause has its lap, one that is far away all at once has not', () => {
  const put = (gap, on) => { const r = race(8), w = r.room.world, N = w.tr.N, c = w.car(2), at = i => { const j = (i + N) % N; return [w.tr.X[j], w.tr.Y[j], w.tr.Z[j], Math.atan2(w.tr.TX[j], w.tr.TZ[j]), 40 * w.tr.TX[j], 0, 40 * w.tr.TZ[j], 0, 0, 0, 0, 0, 0]; }; Object.assign(c, { lap: 0, top: 0, last: N - 10, path: 0 }); const s = at(N - 10); Object.assign(c.b, { x: s[0], y: s[1], z: s[2], i: N - 10 }); c.heard = w.t; r.hub.update(1 / 30); r.hub.update(1 / 30); r.a.say({ k: 'hand' });
    const { room, hub } = moved(r, gap), b = page(hub); b.say({ k: 'seat', code: r.code, id: 2 }); room.world.car(2).path = 0; b.say({ k: 'st', n: 1, t: room.world.t, s: at(on) }); return room.world.car(2).lap; };
  assert.equal(put(3, 12), 1); assert.equal(put(3, 400), 0);
});
test('a room in the lobby and one with its results pass on as well, strangers who wait do not', () => {
  const hub = new Hub(true), a = page(hub, true), c = page(hub); a.say({ k: 'create', can: 2 }); const { code } = a.last('joined'); c.say({ k: 'join', code, can: 2, name: 'Cem' }); a.say({ k: 'hand' }); const m = moved({ c, code }, 0, 2); assert.equal(m.room.state, 'lobby'); m.h.say({ k: 'start' }); assert.equal(m.room.state, 'race');
  const q = new Hub(true), x = page(q, true), y = page(q); x.say({ k: 'create', can: 2, quick: true }); y.say({ k: 'join', code: x.last('joined').code, can: 2 }); x.say({ k: 'hand' }); assert.ok(!y.last('will').now); assert.equal(y.last('moved'), undefined);
  const r = race(5); r.room.world.finish(); r.hub.update(1 / 60); assert.equal(r.c.last('will').state, 'results'); const e = moved(r); assert.equal(e.room.state, 'results'); e.h.say({ k: 'lobby' }); assert.equal(e.room.state, 'lobby');
});
test('the race passes on again and again, and is finished', () => {
  const r = race(6, { laps: 1 }); r.a.say({ k: 'hand' }); const one = moved(r), b = page(one.hub); b.say({ k: 'seat', code: r.code, id: 2 }); run(one.hub, 2); one.h.say({ k: 'hand' }); assert.equal(b.last('will').now, true);
  const two = moved({ c: b, code: r.code }, 0, 2); assert.equal(two.room.turn, 2); assert.equal(two.room.members.size, 1); two.room.world.car(2).bot = true; for (let i = 0; i < 200 && two.room.state === 'race'; i++) run(two.hub, 1); assert.equal(two.room.state, 'results'); assert.equal(two.h.last('end').results.length, 7);
});
test('at the lights the new computer waits for those who still load the track', () => {
  const hub = new Hub(true), a = page(hub, true), b = page(hub), c = page(hub); a.say({ k: 'create', can: 2 }); const { code } = a.last('joined'); b.say({ k: 'join', code }); c.say({ k: 'join', code, can: 2 }); a.say({ k: 'start' }); a.say({ k: 'loaded' }); c.say({ k: 'loaded' }); run(hub, 2); a.say({ k: 'hand' });
  const m = moved({ c, code }, 3), q = page(m.hub); q.say({ k: 'seat', code, id: 2 }); run(m.hub, 1); assert.equal(m.room.world.t, -4); q.say({ k: 'loaded' }); run(m.hub, 1); assert.ok(m.room.world.t > -3.1);
});
test('a will that makes no sense is refused or made sound, and never breaks the page', () => {
  const r = race(8), good = r.c.last('will'), odd = [null, -1, 1e99, 'x', {}, [], [[]], [null], true, { length: 9 }]; let made = 0;
  const deep = (o, path, v) => { const c = structuredClone(o); let q = c; for (const k of path.slice(0, -1)) q = q[k]; q[path.at(-1)] = v; return c; };
  const paths = [...Object.keys(good).map(k => [k]), ...Object.keys(good.cfg).map(k => ['cfg', k]), ...Object.keys(good.set).map(k => ['set', k]), ...Object.keys(good.world).map(k => ['world', k]), ['world', 'cars', 1], ['world', 'balls', 1], ['world', 'snap', 'cars'], ['world', 'snap', 't'], ['world', 'snap', 'shots'], ['members', 1], ['members', 1, 'id'], ['members', 1, 'name'], ['cfg', 'players', 1], ['cfg', 'players', 1, 'id'], ...Array.from({ length: 23 }, (_, i) => ['world', 'snap', 'cars', 1, i]), ...Array.from({ length: 15 }, (_, i) => ['world', 'cars', 1, i])];
  const warn = console.warn; console.warn = () => { }; try {
    for (const p of paths) for (const v of odd) { const hub = new Hub(true), h = page(hub, true); h.say({ k: 'revive', will: { ...deep(good, p, v), code: r.code }, gap: 1, me: 3 }); const room = hub.rooms.get(r.code); if (!room) { assert.ok(h.last('err'), p.join()); continue; } made++; run(hub, .2); assert.ok(h.last('room'), p + ' ' + JSON.stringify(v)); if (room.world) for (const c of room.world.cars) assert.ok([c.b.x, c.b.y, c.b.z, c.b.vx, c.hp, room.world.t].every(Number.isFinite), p + ' ' + JSON.stringify(v)); }
  } finally { console.warn = warn; } assert.ok(made > 100, made);
});
test('a friend can neither take over a room of the program nor a seat in it, and signals go to and from the heir only', () => {
  const hub = new Hub(), a = page(hub, true), b = page(hub), c = page(hub); a.say({ k: 'create', can: 2 }); const { code } = a.last('joined'); b.say({ k: 'join', code, can: 2 }); c.say({ k: 'join', code, can: 2 }); b.say({ k: 'hand' }); b.say({ k: 'revive', will: {}, me: 2 }); b.say({ k: 'seat', code, id: 1 }); assert.equal(hub.rooms.get(code).members.size, 3);
  c.say({ k: 'sig', to: 2, s: { n: 1 } }); assert.deepEqual(b.last('sig'), { k: 'sig', from: 3, s: { n: 1 } }); c.say({ k: 'sig', to: 1, s: { n: 1 } }); assert.equal(a.last('sig'), undefined);
});
test('who has loaded the track is known to the heir at once', () => {
  const hub = new Hub(true), a = page(hub, true), b = page(hub), c = page(hub); a.say({ k: 'create', can: 2 }); const { code } = a.last('joined'); b.say({ k: 'join', code }); c.say({ k: 'join', code, can: 2 }); a.say({ k: 'start' }); for (const p of [a, b, c]) p.say({ k: 'loaded' });
  const m = moved({ c, code }, 2); run(m.hub, .5); assert.ok(m.room.world.t > -4, 'nobody waits for those who are ready');
});
test('a silence at the line gives no laps, and the time of a finish in the pause is that of the line', () => {
  const [w, c] = duo(), { N } = w.tr, go = i => { const j = (i + N) % N; w.setState(1, [w.tr.X[j], w.tr.Y[j], w.tr.Z[j], Math.atan2(w.tr.TX[j], w.tr.TZ[j]), 0, 0, 0, 0, 0, 0, 0, 0, 0], w.t); };
  for (let k = 0; k < 4; k++) { for (const i of [N - 3, 2]) { for (let n = 0; n < 75; n++) w.tick(); go(i); } } assert.ok(c.lap <= 1, c.lap); assert.equal(c.done, 0);
  const [v, d] = duo(); Object.assign(d, { lap: 1, top: 1 }); const at = (i, q) => { const j = (i + N) % N; q.setState(1, [q.tr.X[j], q.tr.Y[j], q.tr.Z[j], 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], q.t); }; d.last = N - 20; d.b.i = N - 20; d.b.x = v.tr.X[N - 20]; d.b.z = v.tr.Z[N - 20]; d.b.y = v.tr.Y[N - 20]; d.heard = v.t; const from = v.t; for (let n = 0; n < 240; n++) v.tick(); at(20, v); assert.ok(Math.abs(d.done - from - 2) < .2, `${d.done} ${from}`);
});
const duo = () => { const w = new World({ track: 'samarkand', laps: 2, players: [{ id: 1, name: 'a', car: 'bars' }, { id: 2, name: 'b', car: 'bars' }] }); w.t = 20; const [c] = w.cars; Object.assign(c.b, { i: 3, x: w.tr.X[3], y: w.tr.Y[3], z: w.tr.Z[3] }); Object.assign(c, { last: 3, lap: 0, top: 0, heard: 20 }); w.cars[1].heard = 20; return [w, c]; };
test('a name keeps one «(bot)» however often the race passes on, and made up numbers of players go no further', () => {
  const r = race(4); r.a.say({ k: 'hand' }); const one = moved(r), b = page(one.hub); b.say({ k: 'seat', code: r.code, id: 2 }); run(one.hub, 1.2); one.h.say({ k: 'hand' }); const two = moved({ c: b, code: r.code }, 0, 2); assert.equal(two.room.world.car(1).name, 'Ann (bot)');
  const m = moved(race(2), 0, 3, { nextId: 2 ** 53 }), x = page(m.hub), y = page(m.hub); for (const p of [x, y]) p.say({ k: 'join', code: [...m.hub.rooms.keys()][0] }); assert.notEqual(x.last('joined').id, y.last('joined').id);
});
test('who was wrecked in the pause returns, and whoever comes late sees the results', () => {
  const r = race(10); r.room.world.car(2).hp = 0; r.room.world.wreck(r.room.world.car(2), null, 'luza'); r.hub.update(1 / 30); r.hub.update(1 / 30); r.room.will(); const { hub } = moved(r, 4); run(hub, .2); const b = page(hub); b.say({ k: 'seat', code: r.code, id: 2 }); assert.ok(b.last('ev').ev.some(e => e.k === 'spawn' && e.id === 2));
  const s = race(5), { hub: h, room } = moved(s); room.world.finish(); run(h, .1); const c = page(h); c.say({ k: 'seat', code: s.code, id: 2 }); assert.equal(c.last('end').results.length, 7);
});
test('a room that has moved says nothing more', () => { const r = race(3); r.a.say({ k: 'hand' }); const n = r.b.got.length; r.c.line.leave(); run(r.hub, 1); assert.equal(r.b.got.length, n); });
test('the words between two players are limited', () => {
  const r = race(1), n = r.c.all('sig').length; for (let i = 0; i < 150; i++) r.b.say({ k: 'sig', to: 3, s: { a: 'x', d: 'y'.repeat(100) } }); assert.ok(r.c.all('sig').length - n <= 40);
});
