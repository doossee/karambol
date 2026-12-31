import test from 'node:test'; import assert from 'node:assert/strict';
import { CARS } from '../public/shared/cars.js'; import { TRACKS } from '../public/shared/tracks.js'; import { applyHit, newBody } from '../public/shared/physics.js';
import { run, measure } from './feel.js'; import { human } from './human.js'; import { turned } from '../public/shared/tune.js';
const M = Object.fromEntries(CARS.map(c => [c.id, measure(c)])), id = n => CARS.find(c => c.id === n);
for (const c of CARS) test(`${c.name} turns in at once, slides on the handbrake and comes back`, () => {
  const m = M[c.id]; assert.ok(m['t90@72'] < 1.5, `quarter turn ${m['t90@72']}`); assert.ok(m['gripSlip°'] < 22, `slip on full lock ${m['gripSlip°']}`);
  assert.ok(m['drift°'] > 18 && m['drift°'] < 65, `drift ${m['drift°']}`); assert.ok(m['kept %'] > 68, `speed kept ${m['kept %']}`); assert.ok(m['straight s'] < .6, `recovery ${m['straight s']}`);
});
test('steering right always bends the path right, at any speed and with any pedal', () => {
  for (const c of CARS) for (const v of [4, 15, 30, 50, 62]) for (const p of [{ gas: 1 }, {}, { brake: .5 }]) { const l = run(c, v, .6, () => ({ ...p, s: 1 })); assert.ok(l.at(-1).x < 0, `${c.name} ${v} ${JSON.stringify(p)} ${l.at(-1).x}`); }
});
test('cars differ where a driver feels it', () => {
  const spread = k => { const a = CARS.map(c => M[c.id][k]); return Math.max(...a) / Math.min(...a); };
  assert.ok(spread('0-100') > 1.35); assert.ok(spread('stop m') > 1.2); assert.ok(spread('R@150') > 1.15); assert.ok(spread('drift°') > 1.8); assert.ok(spread('top km/h') > 1.12);
});
test('the same blow moves a light car much more than a heavy one', () => {
  const push = c => { const b = newBody({ x: 0, y: 0, z: 0, h: 0, i: 0 }); applyHit(b, { px: 20 }, c.mass); return b.vx; };
  assert.ok(push(id('strizh')) > push(id('kaban')) * 1.4);
});
test('a person on a keyboard keeps every car on every track', () => {
  for (const c of CARS) { let hits = 0; for (const t of TRACKS) { const r = human(c, t.id, 2); assert.ok(r.time, `${c.name} ${t.id} not finished`); assert.equal(r.spun, 0, `${c.name} ${t.id} spun`); hits += r.hits; } assert.ok(hits / TRACKS.length < 4.5, `${c.name} hits ${hits}`); }
});
test('the bars on the car cards agree with what the cars do', () => {
  const real = [c => c.top, c => -M[c.id]['0-100'], c => 1 / M[c.id]['R@150'], c => M[c.id]['drift°'], c => c.mass, c => c.hp], close = [.02, .06, .03, .12, .1, .05];
  real.forEach((f, k) => { for (const a of CARS) for (const b of CARS) if (a.bars[k] > b.bars[k]) assert.ok(f(a) > f(b) - Math.abs(f(b)) * close[k], `bar ${k}: ${a.name} ${f(a)} against ${b.name} ${f(b)}`); });
});
test('the wall is no brake: who never lets go of the gas is slower', () => {
  for (const n of ['strizh', 'gyurza', 'bars', 'molot']) { const lap = brakes => TRACKS.reduce((s, t) => s + human(id(n), t.id, 2, 1, brakes).time, 0) / TRACKS.length, a = Math.min(lap(true), lap('lift')), b = lap(false); assert.ok(b > a + 1.5, `${n}: ${a.toFixed(1)} s off the gas in bends, ${b.toFixed(1)} always on it`); }
});
// Degrees by which the way of the car has turned after T seconds, and its speed then.
const way = (c, v, T, f) => { const l = run(c, v, T, f); let a = 0; for (let i = 1; i < l.length; i++) { const d = Math.atan2(l[i].x - l[i - 1].x, l[i].z - l[i - 1].z), e = i > 1 ? Math.atan2(l[i - 1].x - l[i - 2].x, l[i - 1].z - l[i - 2].z) : 0; a += Math.atan2(Math.sin(d - e), Math.cos(d - e)); } return { turned: Math.abs(a) * 57.3, speed: l.at(-1).sp }; };
test('at 200 km/h the wheel answers at once, and more so off the gas', () => {
  for (const c of CARS) { const on = way(c, 55, 1, () => ({ gas: 1, s: 1 })), off = way(c, 55, 1, () => ({ s: 1 })), soon = way(c, 55, .3, () => ({ gas: 1, s: 1 }));
    assert.ok(soon.turned > 4, `${c.name}: ${soon.turned} in .3 s`); assert.ok(on.turned > 26, `${c.name}: ${on.turned}`); assert.ok(off.turned > on.turned * 1.04 && off.turned < on.turned * 1.3, `${c.name}: ${off.turned} off the gas, ${on.turned} on it`); assert.ok(off.speed > 36, `${c.name}: ${off.speed} m/s left`); }
});
test('the car of the first choice turns as its owner set it on the test ground', () => {
  for (const [w, goal] of [['gas', 60], ['lift', 75], ['slide', 75], ['rush', 80]]) assert.ok(Math.abs(turned(id('bars'), 150 / 3.6, w) - goal) < 1, `${w}: ${turned(id('bars'), 150 / 3.6, w)} for ${goal}`);
});
test('the player may choose quicker or calmer hands', () => {
  for (const c of CARS) { const [soft, mid, sharp] = [.7, 1, 1.45].map(quick => way(c, 55, .3, () => ({ gas: 1, s: 1, quick })).turned); assert.ok(soft < mid * .9 && sharp > mid * 1.1, `${c.name}: ${soft} ${mid} ${sharp}`); }
});
test('the better the grip, the better the car turns at speed', () => {
  for (const f of [() => ({ gas: 1, s: 1 }), () => ({ s: 1 })]) { const turned = CARS.map(c => way(c, 55, 1, f).turned); CARS.forEach((a, i) => CARS.forEach((b, j) => { if (a.bars[2] > b.bars[2] + 1) assert.ok(turned[i] > turned[j], `${a.name} ${turned[i]} against ${b.name} ${turned[j]}`); })); assert.ok(Math.max(...turned) > Math.min(...turned) * 1.25); }
});
test('a slide turns more than grip, and the boost throws a sliding car where its nose points', () => {
  for (const c of CARS) for (const v of [33, 45, 55]) {
    const grip = way(c, v, 1.5, () => ({ gas: 1, s: 1 })), slide = way(c, v, 1.5, t => ({ gas: 1, s: 1, hb: t < .3 })), out = way(c, v, 1.5, (t, b) => { if (Math.abs(t - .5) < .008) b.boost = 2.4; return { gas: 1, s: 1, hb: t < .3 }; });
    assert.ok(slide.turned > grip.turned * 1.08 && slide.turned < grip.turned * 1.4, `${c.name} at ${v}: ${slide.turned} in a slide, ${grip.turned} without`); assert.ok(out.turned > grip.turned * 1.15 && out.turned > slide.turned * .97 && out.turned < grip.turned * 1.6, `${c.name} at ${v}: ${out.turned} with the boost, ${slide.turned} sliding, ${grip.turned} gripping`); assert.ok(out.speed > v * .98, `${c.name} at ${v}: ${out.speed} left`); }
});
test('a phone, whose gas is always down, gets round when the gas eases off by itself', () => {
  for (const n of ['strizh', 'bars', 'kaban']) { let own = 0, always = 0; for (const t of TRACKS) { own += human(id(n), t.id, 1, 1, 'phone').hits; always += human(id(n), t.id, 1, 1, false).hits; } assert.ok(own < always * .4, `${n}: ${own} hits against ${always}`); }
});
