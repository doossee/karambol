import test from 'node:test'; import assert from 'node:assert/strict'; import { PROTOCOL, VERSION } from '../public/shared/version.js';
// The inside of the app of a phone: every address in `opens` has the game, with the version and the protocol that stand there.
const NOW = `${VERSION} ${PROTOCOL}`; let opens = {}, near = []; const asked = [];
Object.assign(globalThis, {
  matchMedia: () => ({ matches: true, addEventListener() { } }), location: new URL('karambol://localhost/index.html'), localStorage: { getItem: () => null, setItem() { } }, document: { documentElement: {}, querySelector: () => null },
  webkit: { messageHandlers: { karambolHand: { postMessage: m => queueMicrotask(() => karambolHear(JSON.parse(m).k, near)) } } },
  fetch: async (u, { signal }) => { const at = u.replace(/health$/, ''), v = opens[at]; asked.push(at); if (v === 'mute') return new Promise((_, no) => { signal.onabort = () => no(new Error('too long')); }); if (!v) throw new Error('nobody'); return { text: async () => 'karambol ' + v }; },
});
const { APP, find, reach, settle } = await import('../public/client/where.js');
test('an address without a port means the door of the game, then that of the web', async () => {
  assert.ok(APP);
  for (const [text, at, code] of [['192.168.1.5', 'http://192.168.1.5:7777/', ''], ['192.168.1.5:7778', 'http://192.168.1.5:7778/', ''], ['http://play.example/#ABCD', 'http://play.example/', 'ABCD'], ['play.example:80', 'http://play.example/', ''], ['https://x-y.trycloudflare.com/#QWER', 'https://x-y.trycloudflare.com/', 'QWER'], ['x-y.trycloudflare.com/#QWER', 'https://x-y.trycloudflare.com/', 'QWER']]) {
    opens = { [at]: NOW }; assert.deepEqual(await reach(text), { at, v: VERSION, fits: true, code }, text);
  }
  opens = {}; for (const text of ['192.168.1.9', 'what is this', 'http://']) assert.equal(await reach(text), null, text);
});
test('of all computers one that this game can play with is taken, the last one first', async () => {
  const [a, b, c] = near = ['http://192.168.1.2:7777/', 'http://192.168.1.3:7777/', 'http://192.168.1.4:7777/'];
  opens = { [a]: '1', [b]: NOW, [c]: NOW }; assert.equal((await find()).at, b);
  opens = { [a]: '1', [b]: '1 ' + (PROTOCOL + 1), [c]: '1 ' + PROTOCOL }; assert.deepEqual(await find(), { at: c, v: '1', fits: true }, 'another version that speaks the same');
  opens = { [a]: '1' }; assert.deepEqual(await find(), { at: a, v: '1', fits: false }); opens = {}; assert.equal(await find(), null);
  settle(c); opens = { [b]: NOW, [c]: NOW }; asked.length = 0; assert.equal((await find()).at, c); assert.deepEqual(asked, [c]);
  opens = { [b]: NOW, [c]: '1' }; assert.equal((await find()).at, b);
});
test('doors that open and stay silent do not hold up the search', async () => {
  near = [1, 2, 3, 4].map(n => `http://10.0.0.${n}:7777/`); opens = { [near[0]]: 'mute', [near[1]]: 'mute', [near[3]]: NOW }; assert.equal((await find()).at, near[3]);
  near = ['http://192.168.1.2:7777/', 'http://192.168.1.3:7777/', 'http://192.168.1.4:7777/'];
});
test('a loyal player asks no other computer', async () => {
  settle(near[2]); opens = { [near[1]]: NOW }; assert.equal(await find(true), null);
  opens[near[2]] = '1'; assert.deepEqual(await find(true), { at: near[2], v: '1', fits: false });
});
