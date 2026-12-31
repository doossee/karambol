import test from 'node:test'; import assert from 'node:assert/strict';
import { Room } from '../public/shared/room.js'; import { World } from '../public/shared/world.js'; import { DT } from '../public/shared/physics.js'; import { page, put } from './page.js';
const speed = b => Math.hypot(b.vx, b.vz), roll = w => { w.bot = (c, dt) => { c.b.x += c.b.vx * dt; c.b.z += c.b.vz * dt; }; w.balls.forEach(b => b.t = 1e9); w.t = 1; };
const pair = (a, b, bots) => { const w = new World({ track: 'dubai', laps: 7, rng: () => .5, players: [{ id: 1, name: 'a', car: a, bot: bots }, { id: 2, name: 'b', car: b, bot: true }] }); roll(w); return w; };

test('a person and a bot part after a crash as two bots do, whoever drives into the other', () => {
  for (const [a, b] of [['bars', 'bars'], ['strizh', 'kaban'], ['kaban', 'strizh']]) for (const [va, vb] of [[50, 30], [60, 30], [30, 50]]) {
    const crash = bots => {
      const w = pair(a, b, bots), far = va > vb ? 4 : -4; put(w, 1, 60, 0, va); put(w, 2, 60 + far, 0, vb); const me = bots ? null : page(w, 1), got = [];
      for (let i = 0; i < 90; i++) { if (me) { me.b.x += me.b.vx * DT; me.b.z += me.b.vz * DT; me.step(); } w.tick(); got.push(...w.drain()); }
      const hurt = id => got.filter(e => e.k === 'hit' && e.id === id).reduce((s, e) => s + e.dmg, 0); return [speed((me || w.car(1)).b), speed(w.car(2).b), hurt(1), hurt(2)];
    };
    const rules = crash(true), mine = crash(false); rules.forEach((v, k) => assert.ok(Math.abs(v - mine[k]) < 4, `${a} ${va} and ${b} ${vb}: ${mine.map(Math.round)} instead of ${rules.map(Math.round)}`)); assert.ok(mine[2] + mine[3] > 0);
  }
});
test('a contact between two people is counted once and hurts both', () => {
  const w = new World({ track: 'dubai', players: [{ id: 1, name: 'a', car: 'bars' }, { id: 2, name: 'b', car: 'bars' }] }); roll(w); put(w, 1, 60, 0, 50); put(w, 2, 62, 0, 30);
  w.ram(1, [2, 20, 5, 0, 0, 0]); w.ram(2, [1, 20, -5, 0, 0, 0]); const e = w.drain(); assert.equal(e.filter(x => x.k === 'bump').length, 1); assert.deepEqual(e.filter(x => x.k === 'hit').map(x => x.id).sort(), [1, 2]);
});
test('contacts told before the start or in heaps throw no bot about, and a place behind the walls is refused', () => {
  const w = pair('bars', 'bars', false), ram = [2, 80, 0, 80, 0, 0]; put(w, 1, 60, 0, 30); put(w, 2, 62, 0, 30); w.t = -2; w.ram(1, ram); assert.equal(speed(w.car(2).b).toFixed(1), '30.0'); assert.equal(w.car(2).hp, w.car(2).spec.hp);
  w.t = 1; for (let i = 0; i < 40; i++) w.ram(1, ram); assert.ok(speed(w.car(2).b) < 111, `${speed(w.car(2).b)}`);
  const { b } = w.car(1), tr = w.tr, say = d => w.setState(1, [tr.X[61] - tr.TZ[61] * d, tr.Y[61], tr.Z[61] + tr.TX[61] * d, b.h, 0, 0, 0, 0, 0, 0, 0, 0, 0], 1); say(tr.wall + 6); assert.equal(b.i, 60); say(2); assert.equal(b.i, 61);
});
test('one page that never loads does not turn the others into ghosts', () => {
  const r = new Room('T'), a = r.join(() => {}, {}); r.join(() => {}, {}); r.change({ bots: 0 }); r.handle(a, { k: 'start' }); r.handle(a, { k: 'loaded' }); const w = r.world, me = page(w, a);
  for (let i = 0; i < 53 / DT; i++) { r.update(DT); if (w.t > 0) me.step({ gas: 1, brake: 0, s: 0, hb: false }); } assert.ok(w.t > 3); assert.equal(w.car(a).safe, 0); assert.ok(speed(w.car(a).b) > 5);
});
test('odd words from a page change nothing and throw nothing', () => {
  const r = new Room('T'), id = r.join(() => {}, { name: {}, car: [], paint: 5 }); r.change({ bots: 3 }); r.handle(id, { k: 'start' }); r.handle(id, { k: 'loaded' }); for (let i = 0; i < 300; i++) r.update(DT);
  const c = r.world.car(id), bot = r.world.cars.find(x => x.bot), odd = { valueOf: 1, toString: 1 }, n = JSON.stringify([c.b, c.hp, c.items]);
  for (const ram of [odd, [odd], [[1]], [[bot.id, 'x', 0, 0, 0, 0]], [[bot.id, NaN, 0, 0, 0, 0]], [[id, 20, 9, 9, 0, 0]], [[77, 20, 9, 9, 0, 0]]]) r.handle(id, { k: 'st', s: null, ram });
  for (const m of [{ k: 'ping', p: odd, t: odd }, { k: 'use', i: odd }, { k: 'drop', i: odd }, { k: 'chat', t: odd }, { k: 'me', name: odd, car: odd }, { k: 'set', set: odd }, { k: odd }, {}]) r.handle(id, m);
  assert.equal(JSON.stringify([c.b, c.hp, c.items]), n); assert.equal(r.members.get(id).ping, 0);
});
test('a state that no car can reach is refused, unearned Nerve is not given', () => {
  const w = pair('bars', 'bars', false), me = w.car(1), b = me.b, s = (o = {}) => Object.assign([b.x, b.y, b.z, b.h, 0, 0, 0, 0, 0, 0, 0, 0, 0], o), x = b.x; w.t = 2; me.path = 0;
  for (const o of [{ 0: x + 500 }, { 1: b.y + 60 }, { 3: 1e6 }, { 4: 150 }, { 5: 200 }, { 7: 90 }]) { w.setState(1, s(o)); assert.equal(b.x, x); assert.equal(b.w, 0); }
  w.setState(1, s({ 8: 100 })); w.t += DT; w.setState(1, s({ 8: 100, 9: 9, 10: 99, 11: -7 })); assert.ok(b.charge < 99); assert.ok(b.slide <= 1 && b.boost <= 10 && b.st >= -1);
});
test('driving over the line and back again is not a lap', () => {
  const w = pair('bars', 'bars', false), c = w.car(1), N = w.tr.N, over = to => { c.last = to ? N - 3 : 3; w.crossed(c, c.last, to ? 3 : N - 3, N); };
  over(1); assert.equal(c.lap, 0); w.t = 50; over(1); assert.equal(c.lap, 1); const best = c.best; for (let i = 0; i < 6; i++) { w.t += 2; over(0); over(1); } assert.equal(c.lap, 1); assert.equal(c.best, best); assert.equal(w.drain().filter(e => e.k === 'lap').length, 1);
  w.t = 100; over(1); assert.equal(c.lap, 2); assert.equal(w.drain().filter(e => e.k === 'lap').length, 1);
});
test('when all the people are in, the rivals still on the way get a time and keep their places', () => {
  const w = new World({ track: 'dubai', laps: 1, players: [{ id: 1, name: 'a', car: 'bars' }, ...[2, 3, 4].map(id => ({ id, name: 'b', car: 'bars', bot: true }))] }); w.t = 60; w.cars[0].done = 50; w.cars.slice(1).forEach((c, k) => { c.lap = 0; c.b.i = Math.floor(w.tr.N * (.9 - k * .1)); });
  w.finish(); const q = w.results(); assert.deepEqual(q.map(x => x.id), [1, 2, 3, 4]); assert.ok(q.every((x, k) => !k || x.time > q[k - 1].time && x.time > 50));
});
test('the lights wait for a slow page, but not for ever', () => {
  const r = new Room('T'), got = [], a = r.join(m => got.push(m), {}), b = r.join(() => {}, {}); r.handle(a, { k: 'start' }); r.handle(a, { k: 'loaded' }); const run = s => { for (let i = 0; i < s / DT; i++) r.update(DT); };
  run(6); assert.equal(r.world.t, -4); assert.equal(got.at(-1).late, 1); r.handle(b, { k: 'loaded' }); run(5); assert.ok(r.world.t > .9); assert.ok(!got.at(-1).late);
  const q = new Room('U'); q.join(() => {}, {}); q.start(); for (let i = 0; i < 51 / DT; i++) q.update(DT); assert.ok(q.world.t > 1, `${q.world.t}`);
});
test('a page that falls silent leaves a standing ghost, and its first word brings the car back', () => {
  const r = new Room('T'), a = r.join(() => {}, {}); r.start(); r.handle(a, { k: 'loaded' }); const w = r.world, c = w.car(a), run = (s, f) => { for (let i = 0; i < s / DT; i++) { r.update(DT); f?.(); } }; run(4.1);
  const b = c.b, say = () => r.handle(a, { k: 'st', t: w.t, s: [b.x, b.y, b.z, b.h, w.tr.TX[b.i] * 30, 0, w.tr.TZ[b.i] * 30, 0, 0, 0] }); run(1, say); assert.ok(!(c.safe > 0)); assert.ok(speed(b) > 29); run(2); assert.equal(speed(b), 0); assert.ok(c.safe > 0); run(1, say); assert.ok(!(c.safe > 0)); assert.ok(speed(b) > 29);
});
test('news comes thirty times a second on any screen', () => {
  for (const n of [0, 1]) for (const [fps, least] of [[60, 28], [30, 28], [15, 14]]) { const r = new Room('T'); let k = 0; const a = r.join(m => k += m.k === 'snap', {}); r.start(); r.handle(a, { k: 'loaded' }); r.world.balls.forEach(b => b.t = 1e9); r.n = r.sent + n; for (let i = 0; i < 3 * fps; i++) r.update(1 / fps); assert.ok(k >= least * 3, `${fps} pictures, start ${n}: ${k / 3} a second`); }
});
test('a race that nobody drives in any more frees the room; the next track is known early', () => {
  const r = new Room('T'), a = r.join(() => {}, {}); r.change({ track: 'random' }); const next = r.next; r.start(); assert.equal(r.world.tr.id ?? next, next); const b = r.join(() => {}, {}); assert.equal(r.state, 'race'); r.leave(a); assert.equal(r.state, 'lobby'); r.handle(b, { k: 'start' }); assert.equal(r.state, 'race'); r.leave(b); assert.equal(r.state, 'lobby');
});
test('a page whose news comes in bursts still gets the balls it drove over', () => {
  for (const wait of [1, 12, 18]) { const w = new World({ track: 'dubai', players: [{ id: 1, name: 'a', car: 'bars' }] }); w.t = 1; let got = 0; w.tr.balls.slice(0, 12).forEach(p => {
    const b = put(w, 1, p.s, p.d, 60), c = w.car(1), x = p.x - b.x, z = p.z - b.z, me = page(w, 1); c.items = []; w.balls.forEach(q => q.t = 0); me.b.x += x - me.b.vx * .3; me.b.z += z - me.b.vz * .3; Object.assign(c.b, { x: me.b.x, z: me.b.z }); c.px = c.pz = NaN;
    for (let i = 1; i <= 36; i++) { me.b.x += me.b.vx * DT; me.b.z += me.b.vz * DT; if (i % wait === 0) me.step(); w.tick(); } got += c.items.length > 0; }); assert.equal(got, 12, `news every ${wait} steps: ${got} of 12`); }
});
test('Nerve that was earned makes the throw strong, once', () => {
  const w = pair('bars', 'bars', false), me = w.car(1), b = me.b; w.t = 1; me.path = -1e6; for (let i = 0, c = 0; i < 180; i++) { c = Math.min(100, c + 40 * DT); w.t += DT; w.setState(1, [b.x, b.y, b.z, b.h, 0, 0, 0, 0, c, 0, 0, 0, 0], w.t); }
  me.items = [0, 0]; w.use(1); w.setState(1, [b.x, b.y, b.z, b.h, 0, 0, 0, 0, 100, 0, 0, 0, 0], w.t); w.use(1); assert.deepEqual(w.drain().filter(e => e.k === 'use').map(e => e.power), [true, false]);
});
test('a taken ball comes back sooner in a large field, and the results name the track', () => {
  const field = n => new World({ track: 'rio', players: Array.from({ length: n }, (_, i) => ({ id: i + 1, name: 'a', car: 'bars', bot: true })) }).refill; assert.equal(field(8), 5); assert.ok(field(12) < 2.5);
  const r = new Room('T'), got = [], a = r.join(m => got.push(m), {}); r.change({ track: 'rio' }); r.handle(a, { k: 'start' }); r.handle(a, { k: 'loaded' }); r.world.over = true; r.update(DT); assert.equal(got.find(m => m.k === 'end').track, 'rio');
});
