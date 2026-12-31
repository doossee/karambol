import test from 'node:test'; import assert from 'node:assert/strict';
import { CARS } from '../public/shared/cars.js'; import { TRACKS } from '../public/shared/tracks.js';
import { make } from '../public/client/sound/forge.js'; import { MOTORS } from '../public/client/sound/engines.js'; import { farLoops, ownLoops } from '../public/client/sound/motor.js';
import { HITS, LOOPS } from '../public/client/sound/hits.js'; import { GROUND } from '../public/client/sound/ground.js'; import { HOMES } from '../public/client/sound/places.js'; import { WALLS } from '../public/client/sound/walls.js';
import * as audio from '../public/client/audio.js'; import { LEN } from '../public/client/sound/forge.js'; import { sound } from '../sounds.js';
const RATE = 48000, bake = (...order) => ({ name: order.join(':'), ...make(RATE, order) });
const sane = s => { for (const x of s.ch) { let top = 0; for (const v of x) { assert.ok(Number.isFinite(v), `${s.name} holds a number that is none`); top = Math.max(top, Math.abs(v)); } assert.ok(top > .01 && top < 12, `${s.name} peaks at ${top}`); } };
// The step from the last sample to the first must not stand out among the steps inside the loop.
const closed = s => { for (const x of s.ch) { const n = x.length, steps = Float64Array.from(x, (v, i) => Math.abs(x[(i + 1) % n] - v)), seam = steps[n - 1]; steps.sort(); assert.ok(seam <= steps[Math.floor(n * .9995)] * 1.2, `${s.name} clicks where it starts again`); } };
test('every car has an engine whose loops hold whole turns and close without a click', () => {
  for (const { id } of CARS) { assert.ok(MOTORS[id], id); for (const o of [ownLoops(id)[0], ownLoops(id)[3], farLoops(id)[2]]) { const s = bake(...o); sane(s); closed(s); const turns = s.rpm / 60 * s.ch[0].length / RATE; assert.ok(Math.abs(turns / 2 - Math.round(turns / 2)) < 1e-6, `${s.name}: ${turns} turns`); } }
});
test('tyres, surfaces and lasting weapons close without a click', () => { for (const n of Object.keys(GROUND)) { const s = bake('ground', n); sane(s); closed(s); } for (const n of Object.keys(LOOPS)) { const s = bake('loop', n); sane(s); closed(s); } });
test('every blow, weapon and signal can be made', () => { for (const [n, { n: many }] of Object.entries(HITS)) for (let k = 0; k < many; k++) sane(bake('hit', n, k)); });
test('every track has its place, its echo and walls of equal length', () => {
  for (const { id } of TRACKS) { const h = HOMES[id], w = WALLS[id]; assert.ok(h, id); sane(bake('echo', h.echo)); h.calls.forEach((c, k) => sane(bake('call', c, k))); if (w) { assert.equal(w.l.length, w.r.length); for (const [a, b] of w.up || []) assert.ok(a <= b && b < w.l.length); } }
  const s = bake('bed', 'rio'); sane(s); closed(s);
});
test('the server makes the same sounds for a browser that is too slow, and nothing else', async () => {
  for (const o of [['hit', 'boom', 1], ownLoops('bars')[1], ['bed', 'rio'], ['tool', 'padDm9']]) {
    const b = await sound(o.join(':'), RATE), { n, k, ...more } = JSON.parse(b.subarray(0, LEN)), { ch, ...own } = bake(...o); delete own.name;
    assert.deepEqual(more, JSON.parse(JSON.stringify(own))); assert.equal(b.length, LEN + ch.length * n * 2);
    ch.forEach((c, j) => { for (let i = 0; i < n; i += 97) assert.ok(Math.abs(b.readInt16LE(LEN + (j * n + i) * 2) * k - c[i]) <= k, `${o.join(':')} ${i}`); });
  }
  for (const name of ['hit:boom:99', 'turn:bars:0:1:100000:0', 'x']) assert.equal(sound(name, RATE), null, name);
  assert.equal(sound('hit:boom:1', 8000), null);
});
test('without Web Audio the game stays silent and nothing breaks', async () => {
  audio.setMusic(1); audio.unlock(); audio.setVolume(0); audio.setVolume(1); audio.startEngine({}); audio.drive(.016, {}, {}); audio.step({}); audio.link({ id: 1, to: 2, T: 1 });
  audio.sfx('boom', 1, { x: 0, z: 0 }); audio.sfx('nothing'); audio.crash(12); await audio.show('bars'); audio.stopEngine();
});
