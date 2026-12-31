import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import net from 'node:net'; import WebSocket from 'ws';
const root = fileURLToPath(new URL('..', import.meta.url)), free = () => new Promise(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const start = async () => {
  const port = await free(), kid = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, NODE_OPTIONS: '', PORT: port, NO_OPEN: '1' }, stdio: 'ignore' }), at = `http://localhost:${port}/`;
  const gone = new Promise(ok => kid.on('exit', ok)); for (let i = 0; i < 80 && !await fetch(at + 'health').then(r => r.ok, () => false); i++) await new Promise(r => setTimeout(r, 50));
  return { at, kid, gone, leave: headers => fetch(at + 'leave', { method: 'POST', headers }).then(r => r.status) };
};
test('a copy with nobody in its rooms leaves when a later one asks, and never at the word of a web page', async () => {
  const s = await start(); try {
    assert.equal(await s.leave({ origin: 'https://example.com' }), 403); assert.equal(await s.leave({ origin: s.at.slice(0, -1) }), 403); assert.equal(await s.leave({ 'x-forwarded-for': '10.0.0.1' }), 403); assert.equal((await fetch(s.at + 'leave')).status, 404);
    const w = new WebSocket(s.at.replace('http', 'ws') + 'ws'), hears = k => new Promise(ok => w.on('message', d => { const m = JSON.parse(d); if (m.k === k) ok(m); })), joined = hears('joined'); await new Promise(ok => w.on('open', ok));
    w.send(JSON.stringify({ k: 'create', name: 'a', car: 'bars' })); await joined; assert.equal(await s.leave(), 409); const left = hears('rooms'); w.send(JSON.stringify({ k: 'leave' })); await left;
    assert.equal(await s.leave(), 200); assert.equal(await s.gone, 0);
  } finally { s.kid.kill(); }
});
