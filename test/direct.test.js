import test, { mock } from 'node:test'; import assert from 'node:assert/strict';
import { made } from './rtc.mjs'; import { direct } from '../public/client/direct.js';
// A browser without a network: the time is the test's own, and whether a way is found is up to it.
let now = 0; Object.defineProperty(globalThis, 'performance', { value: { now: () => now } }); mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
const run = async ms => { for (const end = now + ms; now < end;) { now += 100; mock.timers.tick(100); for (let i = 0; i < 8; i++) await null; } };
// The guest's side; the other one answers every offer.
const guest = () => { const log = [], g = { log, offers: 0 }; g.line = direct(true, { signal(s) { if (!s.d) return; g.offers++; queueMicrotask(() => g.line.receive({ n: s.n, d: { type: 'answer', sdp: 'v=0' } })); }, open: () => log.push('open'), state: s => log.push(s), close: why => log.push(`${why} ${now}`), message() { } }); return g; };

test('a browser that sees at once that there is no way does not try for ever', async () => {
  now = 0; const g = guest(), pc = made.at(-1); pc.answered = () => setTimeout(() => pc.fail(), 8000); await run(40000); assert.equal(g.log.length, 1); const [why, at] = g.log[0].split(' '); assert.equal(why, 'silent'); assert.ok(at > 14000 && at < 18000, at);
});
test('a silent line is repaired, for a while', async () => {
  const g = guest(), pc = made.at(-1); await run(500); pc.open(); await run(5500); assert.deepEqual(g.log, ['open', 'quiet']); assert.equal(g.offers, 2); pc.lanes[1].onmessage({ data: '\u0002' }); assert.equal(g.log.at(-1), 'open');
  const at = now; await run(20000); assert.match(g.log.at(-1), /^mute /); assert.ok(g.log.at(-1).slice(5) - at < 16000);
});
test('a page that has slept waits for the other side, but not after a sleep in which that one has given up', async () => {
  for (const [ms, is] of [[9000, /^quiet$/], [16000, /^mute /]]) { const g = guest(); await run(500); made.at(-1).open(); await run(500); now += ms; await run(1000); assert.match(g.log.at(-1), is); g.line.close(); }
});
