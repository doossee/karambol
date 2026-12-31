import test from 'node:test'; import assert from 'node:assert/strict';
import { TRACKS, getTrack } from '../public/shared/tracks.js'; import { CARS } from '../public/shared/cars.js';
import { height, newPlace, place, ROADS, spot, SURF, under } from '../public/shared/surface.js';
import { applyHit, botDrive, DT, newBody, share, stepCar, unshare } from '../public/shared/physics.js';
import { run } from './feel.js';
const start = (tr, i, d) => newBody({ ...spot(tr, i, d), i });
for (const { id } of TRACKS) test(`${id}: the road has no steps between points 10 cm apart`, () => {
  const tr = getTrack(id), o = newPlace(), kerb = ROADS[id].kerb ? .9 : 0;
  for (const lane of [-tr.wall + .3, -tr.half + 1, 0, tr.half - 1, tr.wall - .3]) {
    let last = null; for (let s = 0; s < tr.N; s += .1 / tr.ds) {
      const p = spot(tr, s, lane); place(tr, p.x, p.z, Math.floor(s) % tr.N, o); assert.ok(Math.abs(o.d - lane) < .02, `d ${o.d} for ${lane} at ${s}`);
      const y = height(tr, o.i + o.f, o.d); if (last != null) assert.ok(Math.abs(y - last) < .045, `step ${y - last} at ${s}, lane ${lane}`); last = y;
    }
  }
  for (let s = 0; s < tr.N; s += 7.3) for (let d = -tr.wall; d < tr.wall; d += .1) assert.ok(Math.abs(height(tr, s, d + .1) - height(tr, s, d)) < .03 + kerb * .05, `cross step at ${s}, ${d.toFixed(1)}`);
});
test('the outer side of a bend stands higher than the inner one', () => {
  for (const { id } of TRACKS) { const tr = getTrack(id); let i = 0; for (let j = 0; j < tr.N; j++) if (Math.abs(tr.K[j]) > Math.abs(tr.K[i])) i = j; const out = Math.sign(tr.K[i]), e = tr.half - 1.5; assert.ok(height(tr, i, out * e) > height(tr, i, -out * e) + .05, id); }
});
test('every kind of ground lies where it is said to', () => {
  for (const { id } of TRACKS) { const tr = getTrack(id); assert.equal(SURF[under(tr, 5, 0)].mu > .9, true); assert.equal(SURF[under(tr, 5, tr.half + 1.5)].id, ROADS[id].side); }
});
test('no car hops off a flat road, near its edges too', () => {
  for (const { id, bumps } of TRACKS) if (!bumps.length) { const tr = getTrack(id); for (const s of [CARS[1], CARS[5]]) for (const lane of [-tr.half + 2, tr.half - 2]) { const c = start(tr, 5, lane); let air = 0; for (let t = 0; t < 60 * 50; t++) { stepCar(c, s, botDrive(c, s, tr, lane), DT, tr); if (c.air) air++; } assert.equal(air, 0, `${id} ${s.name} ${lane}`); } }
});
test('jumps fly far and land softly', () => {
  for (const { id, bumps } of TRACKS) for (const [at] of bumps) { const tr = getTrack(id), i = Math.floor(at * tr.N) - 20, c = start(tr, i, 0), s = CARS[4]; c.gear = 5; c.vx = Math.sin(c.h) * 55.6; c.vz = Math.cos(c.h) * 55.6; let air = 0, land = 0; for (let t = 0; t < 150; t++) { stepCar(c, s, botDrive(c, s, tr, 0), DT, tr); if (c.air) air += DT; land = Math.max(land, c.land); } assert.ok(air > .4 && air < .9, `${id} air ${air}`); assert.ok(land < 9, `${id} landing ${land}`); }
});
test('half a stick is about half a bend, at any speed', () => {
  for (const s of CARS) for (const v of [28, 42, 55]) { const g = st => { const l = run(s, v, 1.2, (t, c) => ({ gas: Math.hypot(c.vx, c.vz) < v ? 1 : 0, s: st })).slice(-20); return l.reduce((a, q) => a + Math.abs(q.w) * q.sp, 0); }, k = g(.5) / g(1); assert.ok(k > .35 && k < .62, `${s.name} ${v}: ${k}`); }
  for (let u = -1; u <= 1; u += .1) assert.ok(Math.abs(share(unshare(u)) - u) < .01);
});
test('a wall turns the car along itself without a jolt of the heading', () => {
  const tr = getTrack('dubai'); for (const s of CARS) for (const deg of [10, 30, 60]) { const c = start(tr, 40, tr.half - 1), a = c.h - deg / 57.3; c.h = a; c.vx = Math.sin(a) * 42; c.vz = Math.cos(a) * 42; let hit = 0; for (let t = 0; t < 90; t++) { const h = c.h; stepCar(c, s, { gas: 1, brake: 0, s: 0 }, DT, tr); hit = Math.max(hit, c.hitWall); assert.ok(Math.abs(c.h - h) < .08, `${s.name} ${deg}: ${(c.h - h) * 57.3} deg in one step`); assert.ok(Math.abs(c.d) < tr.wall, 'inside the walls'); } assert.ok(hit > 3, 'the wall was reached'); }
});
test('the same inputs give the same race, bit for bit', () => {
  const go = () => { const tr = getTrack('monument'), c = start(tr, 5, 2); for (let t = 0; t < 1800; t++) { if (t % 400 === 200) applyHit(c, { up: 5, spin: 1.2, keep: .6 }, 1); stepCar(c, CARS[3], { gas: 1, brake: t % 97 < 9 ? 1 : 0, s: Math.sin(t * .03), hb: t % 211 < 20 }, DT, tr); } return [c.x, c.y, c.z, c.h, c.vx]; };
  assert.deepEqual(go(), go());
});
