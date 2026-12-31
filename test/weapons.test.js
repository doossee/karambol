import test from 'node:test'; import assert from 'node:assert/strict';
import { World } from '../public/shared/world.js'; import { Room } from '../public/shared/room.js'; import { ITEMS } from '../public/shared/cars.js'; import { TRACKS } from '../public/shared/tracks.js'; import { botChoice, fresh, kindOf, leftOf } from '../public/shared/weapons.js';
const item = id => ITEMS.findIndex(i => i.id === id);
// Three cars in one line on a straight: a is 36 m behind b, c is 36 m ahead of b. All stand still or drive on at `v`.
const trio = (v = 0, track = 'dubai', at = 100, gap = 12) => {
  const w = new World({ track, rng: () => .5, players: [1, 2, 3].map(id => ({ id, name: 'p' + id, car: 'bars' })) }); w.t = 1; w.balls.forEach(b => b.t = 99); const t = w.tr;
  w.cars.forEach((c, k) => { const i = at + (k - 1) * gap; Object.assign(c.b, { i, x: t.X[i], y: t.Y[i], z: t.Z[i], h: Math.atan2(t.TX[i], t.TZ[i]), ground: t.Y[i], vx: t.TX[i] * v, vz: t.TZ[i] * v }); }); return [w, ...w.cars];
};
const go = (w, n) => { const ev = []; for (let i = 0; i < n; i++) { w.tick(); ev.push(...w.drain()); } return ev; };
for (const id of ['bitok', 'duplet', 'magnit']) {
  test(`${id} thrown forward strikes only the car ahead`, () => { const [w, a, b, c] = trio(); b.items = [item(id)]; w.use(2, 0, false); go(w, 120); assert.ok(c.hp < 100); assert.equal(a.hp, 100); assert.equal(b.hp, 100); });
  test(`${id} thrown back strikes only the car behind`, () => { const [w, a, b, c] = trio(); b.items = [item(id)]; w.use(2, 0, true); go(w, 150); assert.ok(a.hp < 100); assert.equal(c.hp, 100); assert.equal(b.hp, 100); });
}
for (const { id } of TRACKS) test(`a Cue Ball thrown forward finds a car that does nothing on ${id}`, () => {
  let hit = 0; const N = new World({ track: id, players: [{ id: 1, name: 'x', car: 'bars' }] }).tr.N; for (let k = 0; k < 10; k++) { const [w, , b, c] = trio(0, id, Math.floor((k + .5) / 10 * N), 25); b.items = [item('bitok')]; w.use(2, 0, false); go(w, 300); if (c.hp < 100) hit++; } assert.ok(hit >= 8, `${hit} of 10`);
});
test('a Cue Ball thrown back flies straight and does not turn after a car', () => { const [w, a, b] = trio(); b.items = [item('bitok')]; w.use(2, 0, true); const s = w.shots[0], h = Math.atan2(s.vx, s.vz); a.b.x += w.tr.TZ[a.b.i] * 9; a.b.z -= w.tr.TX[a.b.i] * 9; go(w, 40); assert.ok(Math.abs(Math.atan2(s.vx, s.vz) - h) < 1e-6); assert.equal(a.hp, 100); });
test('a Double holds two throws and each can go its own way', () => {
  const [w, a, b, c] = trio(); b.items = [fresh(item('duplet'))]; assert.equal(leftOf(b.items[0]), 2); w.use(2, 0, false); assert.equal(b.items.length, 1); assert.equal(leftOf(b.items[0]), 1); assert.equal(kindOf(b.items[0]), item('duplet')); w.use(2, 0, true); assert.equal(b.items.length, 0); go(w, 120); assert.ok(a.hp < 100 && c.hp < 100);
});
test('a Pocket goes behind on Down and flies ahead on Up', () => {
  for (const back of [true, false]) { const [w, a, b, c] = trio(); a.gone = c.gone = true; b.items = [item('luza')]; w.use(2, 0, back); for (let i = 0; i < 70; i++) w.tick(); const s = w.shots[0]; assert.equal(s.kind, 'luza'); assert.equal(s.vx, 0); const g = w.gapTo(b, s.i); assert.ok(back ? g < 0 && g > -12 : g > 25 && g < 60, `${back} ${g}`); assert.equal(b.hp, 100); }
});
test('a Pocket thrown ahead strikes a car on its way', () => { const [w, , b, c] = trio(); b.items = [item('luza')]; w.use(2, 0, false); go(w, 70); assert.ok(c.hp < 100); });
test('Rush pushes ahead on Up and brakes first on Down', () => { for (const back of [false, true]) { const [w, , b] = trio(40); b.items = [item('ryvok')]; w.use(2, 0, back); const e = w.drain().find(x => x.k === 'fx'); assert.ok(back ? e.halt > 0 && e.then > 1 && !e.boost : e.boost > 0 && !e.halt); } });
for (const [id, dmg] of [['bitok', 0], ['duplet', 15]]) test(`${id} thrown back at a chasing Cue Ball leaves ${dmg} points of damage`, () => {
  let good = 0; for (let k = 0; k < 10; k++) { const [w, a, b] = trio(0, 'dubai', 60 + k * 3, 16); a.items = [item('bitok')]; w.use(1); for (let i = 0; i < 6; i++) w.tick(); b.items = [item(id)]; w.use(2, 0, true); go(w, 90); if (b.hp >= 100 - dmg) good++; } assert.ok(good >= 8, `${good} of 10`);
});
test('Rush thrown back brakes hard, turns the car and then pushes it', () => {
  const [w, , b] = trio(45); b.bot = true; b.items = [item('ryvok')]; const v = () => Math.hypot(b.b.vx, b.b.vz); w.use(2, 0, true); assert.equal(b.b.boost, 0); const v0 = v(); go(w, 14); const v1 = v(); assert.ok(v1 < v0 - 8, `${v0} -> ${v1}`); go(w, 60); assert.ok(b.b.boost > 0 && v() > v1 + 8);
});
test('a second Cushion never makes the first one shorter', () => { const [w, , b] = trio(); b.b.charge = 100; b.items = [item('bort'), item('bort')]; w.use(2); const long = b.shield; w.use(2); assert.ok(long > 10); assert.equal(b.shield, long); });
test('a Cushion takes hits and gets thinner with every one', () => { const [w, , b, c] = trio(); c.shield = 9; b.items = [item('bitok')]; w.use(2); go(w, 60); assert.equal(c.hp, 100); assert.ok(c.shield > 3 && c.shield < 5.2, String(c.shield)); });
test('a ball that rolls over a rival pocket falls in', () => { const [w, a, b] = trio(); b.items = [item('luza')]; w.use(2, 0, true); a.items = [item('bitok')]; w.use(1); const ev = go(w, 60); assert.ok(ev.some(e => e.k === 'boom' && e.w === 'sunk')); assert.equal(b.hp, 100); });
test('a fast ball does not jump over a car', () => { for (let k = 0; k < 20; k++) { const [w, , b, c] = trio(); b.b.x -= w.tr.TX[b.b.i] * k * .13; b.b.z -= w.tr.TZ[b.b.i] * k * .13; b.items = [item('duplet')]; w.use(2); go(w, 60); assert.ok(c.hp < 100, 'offset ' + k); } });
test('throwing away frees the slot and changes nothing else', () => {
  const [w, , b] = trio(); b.items = [0, 5, 7]; b.hp = 50; w.drop(2, 1); assert.deepEqual(b.items, [0, 7]); assert.equal(b.hp, 50); assert.equal(w.shots.length, 0); assert.deepEqual(w.drain().filter(e => e.k === 'drop'), [{ k: 'drop', id: 2, w: 'ryvok', i: 1 }]); w.drop(2, 2); w.drop(9, 0); assert.equal(b.items.length, 2);
});
test('the room passes direction and throwing away, and survives nonsense', () => {
  const r = new Room('T'), id = r.join(() => { }, {}); r.change({ bots: 2 }); r.handle(id, { k: 'start' }); r.world.t = 1; const c = r.world.car(id); c.items = [item('luza'), item('bort')]; r.handle(id, { k: 'use', i: 0, b: 1 }); assert.equal(r.world.shots[0].dir, -1); r.handle(id, { k: 'drop', i: 0 }); assert.equal(c.items.length, 0);
  c.items = [1]; for (const m of [{ k: 'drop' }, { k: 'drop', i: -5 }, { k: 'drop', i: 'x' }, { k: 'use', i: 99, b: {} }]) r.handle(id, m); assert.ok(c.items.length <= 1);
});
test('bots throw back at a chaser and forward at a rival', () => {
  const [w, , , c] = trio(); c.bot = true; c.items = [item('bitok')]; assert.deepEqual(botChoice(w, c), [0, true]); const [w2, a] = trio(); a.items = [item('pit'), item('bitok')]; assert.deepEqual(botChoice(w2, a), [1, false]);
});
test('the kind of the ball decides when its place has changed on the way', () => {
  const [w, , b] = trio(); b.items = [0, 5, 7]; w.drop(2, 1, 7); assert.deepEqual(b.items, [0, 5]); w.drop(2, 0, 7); assert.deepEqual(b.items, [0, 5]); w.use(2, 2, false, 5); assert.deepEqual(b.items, [0]); w.use(2, 0, false, 5); assert.deepEqual(b.items, [0]); w.use(2, 0, false, 0); assert.equal(b.items.length, 0);
});
