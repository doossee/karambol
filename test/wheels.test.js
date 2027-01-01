import test from 'node:test'; import assert from 'node:assert/strict';
import { newBody, stepCar, botDrive, DT } from '../public/shared/physics.js'; import { getTrack, gridSlot } from '../public/shared/tracks.js'; import { CARS } from '../public/shared/cars.js'; import { World } from '../public/shared/world.js'; import fs from 'node:fs';

test('a car in the air does not spin its wheels without an end', () => {
  const tr = getTrack('alps');
  for (const spec of CARS) {
    const b = newBody(gridSlot(tr, 2)); let most = 0, flew = 0;
    for (let n = 0; n < 60 * 20; n++) { if (n % 300 === 299) { b.vy = 9; b.y += .5; } stepCar(b, spec, botDrive(b, spec, tr, 0, 1), DT, tr); most = Math.max(most, b.spinR); flew += b.air; }
    assert.ok(flew > 20, 'it has flown'); assert.ok(most <= 3, `${spec.id}: ${most}`);
  }
});
test('the angle of a wheel stays small enough for the graphics card', () => assert.equal(fs.readFileSync(new URL('../public/client/carmodel.js', import.meta.url), 'utf8').match(/u\.(front|rear) = \(u\.\1 \+ .*% \(2 \* Math\.PI\)/g)?.length, 2));
test('a state from a clock a little ahead is told for the time of the picture, one from behind with its age', () => {
  const w = new World({ track: 'samarkand', laps: 2, players: [{ id: 1, name: 'a', car: 'bars' }] }), [c] = w.cars; w.t = 20; c.heard = 20; Object.assign(c.b, { i: 30, x: w.tr.X[30], y: w.tr.Y[30], z: w.tr.Z[30] }); Object.assign(c, { last: 30, lap: 0, top: 0 });
  const tell = t => { w.setState(1, [w.tr.X[30], w.tr.Y[30], w.tr.Z[30], 0, 50, 0, 0, 0, 0, 0, 0, 0, 0], t); const r = w.snapshot().cars[0]; return [r[1] - w.tr.X[30], r[22]]; };
  const [x, old] = tell(20.016); assert.ok(Math.abs(x + .8) < .02, `${x}`); assert.equal(old, 0); const [y, age] = tell(19.97); assert.ok(Math.abs(y) < .02); assert.equal(age, .03);
});
test('a player with a clock ahead who crosses the line as the host leaves does not get the lap twice', () => {
  const players = [{ id: 1, name: 'a', car: 'bars' }, { id: 2, name: 'b', car: 'bars' }], w = new World({ track: 'samarkand', laps: 3, players }), [c] = w.cars, { tr } = w, N = tr.N; w.t = 20;
  for (const q of w.cars) Object.assign(q, { heard: 20, last: N - 2, lap: 0, top: 0 }); Object.assign(c.b, { i: N - 2, x: tr.X[N - 2], y: tr.Y[N - 2], z: tr.Z[N - 2] });
  w.setState(1, [tr.X[0] + tr.TX[0] * .3, tr.Y[0], tr.Z[0] + tr.TZ[0] * .3, 0, tr.TX[0] * 60, 0, tr.TZ[0] * 60, 0, 0, 0, 0, 0, 0], 20.03); assert.equal(c.lap, 1);
  const r = w.snapshot().cars[0]; assert.ok((r[1] - tr.X[0]) * tr.TX[0] + (r[3] - tr.Z[0]) * tr.TZ[0] > 0, 'the picture shows it behind the line, as its lap does'); assert.equal(r[14], 1);
});
