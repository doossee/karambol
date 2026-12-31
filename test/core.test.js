import test from 'node:test'; import assert from 'node:assert/strict';
import { TRACKS, getTrack, gridSlot, locate } from '../public/shared/tracks.js';
import { CARS } from '../public/shared/cars.js';
import { newBody, stepCar, botDrive, DT, collide } from '../public/shared/physics.js';
for (const { id } of TRACKS) test(`track ${id}: corridor never overlaps itself`, () => {
  const t = getTrack(id); let min = 1e9, r = 1e9;
  for (let i = 0; i < t.N; i++) { r = Math.min(r, 1 / Math.abs(t.K[i] || 1e-9));
    for (let j = i + 1; j < t.N; j++) { const g = Math.min(j - i, t.N - j + i) * t.ds; if (g < 120) continue; min = Math.min(min, Math.hypot(t.X[i]-t.X[j], t.Z[i]-t.Z[j])); } }
  console.log(id, 'len', t.len | 0, 'gap', min.toFixed(0), 'minR', r.toFixed(0));
  assert.ok(min > 2 * t.wall + 14, `gap ${min}`); assert.ok(r > t.wall + 4, `radius ${r}`);
});
test('right turn input turns the car to its right', () => {
  const t = getTrack('dubai'), run = s => { const c = newBody(gridSlot(t, 0));
    for (let i = 0; i < 110; i++) stepCar(c, CARS[4], { gas: 1, brake: 0, s: i > 84 ? s : 0, hb: false }, DT, t); return c; };
  assert.ok(run(1).d > run(0).d + 0.5); assert.ok(run(-1).d < run(0).d - 0.5);
});
test('heavier car pushes the lighter one harder', () => {
  const mk = (x, v) => ({ x, y: 0, z: 0, h: Math.PI / 2, vx: v, vz: 0, w: 0, spin: 0 });
  const a = mk(0, 40), b = mk(4, 20), a2 = mk(0, 40), b2 = mk(4, 20);
  collide(b, CARS[0], { ...a }, CARS[7]); collide(b2, CARS[7], { ...a2 }, CARS[0]);
  assert.ok(b.vx - 20 > b2.vx - 20 && b2.vx > 20);
});
