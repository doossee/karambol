import test from 'node:test'; import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import net from 'node:net'; import { spawn } from 'node:child_process'; import WebSocket from 'ws';
import { verify, findURL } from '../tunnel.js'; import { SITE } from '../public/shared/brand.js';
test('a file with a wrong hash is refused; the address is read from the log', () => {
  const b = Buffer.from('x'); assert.ok(verify(b, crypto.createHash('sha256').update('x').digest('hex'))); assert.ok(!verify(b, '00'));
  assert.equal(findURL('INF |  https://calm-red-ball.trycloudflare.com  |'), 'https://calm-red-ball.trycloudflare.com'); assert.equal(findURL('POST https://api.trycloudflare.com/tunnel'), null);
});
test('only the owner controls internet access, foreign pages cannot connect, the app of a phone can', async () => {
  const port = await new Promise(ok => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => ok(port)); }); });
  const p = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: port } }); await new Promise(r => p.stdout.once('data', r));
  const first = (headers, path = '/ws') => new Promise((ok, no) => { const w = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers }); w.on('message', d => { w.close(); ok(JSON.parse(d)); }); w.on('error', no); });
  try {
    assert.equal((await first({})).owner, true);
    for (const h of [{ 'cf-connecting-ip': '1.2.3.4' }, { host: 'calm-red-ball.trycloudflare.com' }]) { const m = await first(h); assert.equal(m.owner, false); assert.deepEqual(m.lan, []); }
    for (const origin of ['https://evil.example', 'http://localhost', 'http://localhost:5173', 'karambol://evil.example']) await assert.rejects(first({ origin }), origin);
    for (const origin of ['karambol://localhost', 'http://karambol.localhost', new URL(SITE).origin]) assert.equal((await first({ origin })).owner, false, 'the app of a phone and the site');
    const tunnel = { 'cf-connecting-ip': '1.2.3.4', host: 'calm-red-ball.trycloudflare.com' }; assert.equal((await first({ ...tunnel, origin: 'http://localhost:7777' })).owner, false, 'the program of a friend'); await assert.rejects(first({ ...tunnel, origin: 'https://evil.example' }));
    assert.equal((await first({}, '/ws?guest')).owner, false, 'a friend whom the page of the owner brings in');
    assert.equal((await fetch(`http://127.0.0.1:${port}/health`)).headers.get('access-control-allow-origin'), '*');
  } finally { p.kill(); }
});
