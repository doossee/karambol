import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws'; import { pipeline } from 'node:stream';
import zlib from 'node:zlib';
import { Hub } from './public/shared/hub.js'; import { frame } from './public/shared/wire.js'; import { SITE } from './public/shared/brand.js'; import { PROTOCOL, VERSION } from './public/shared/version.js'; import { sound } from './sounds.js'; import { Tunnel } from './tunnel.js'; import { addresses } from './lan.js'; import { lives, log, openWindow, sorry } from './desktop/window.js';

const MAX_GUESTS = 200, HELLO = `karambol ${VERSION} ${PROTOCOL}`;
let port = +(process.env.PORT || 7777);
// A copy tells its name only when it is sure to stay, see the end of this file.
let stays; const sure = new Promise(r => stays = r);
const embedded = globalThis.KARAMBOL_ASSETS, root = embedded ? '' : path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
if (embedded && process.platform === 'win32') log();
// The app for the Mac holds the other end: it closes when the app has gone, however that happened.
if (process.env.RACER_APP) process.stdin.on('end', () => process.exit(0)).on('error', () => process.exit(0)).resume();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.json': 'application/json', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8' };
async function asset(p) {
  if (embedded) return embedded[p] ? Buffer.from(await embedded[p]()) : null;
  const f = path.normalize(path.join(root, p)); if (!f.startsWith(root + path.sep)) return null;
  return fs.promises.readFile(f).catch(() => null);
}
// Packed away from the main thread, which also runs the races; the program keeps the result, its files never change.
const packed = new Map(), gzip = b => new Promise((ok, no) => zlib.gzip(b, { level: 5 }, (e, r) => e ? no(e) : ok(r)));
const zip = (p, b) => { if (!embedded) return gzip(b); if (!packed.has(p)) packed.set(p, gzip(b)); return packed.get(p); };
// The app for Android is handed out to a phone while its file lies beside the program, see phone/android/build.sh.
const beside = path.dirname(process.execPath), APK = path.join(!embedded ? path.join(root, '../dist') : /\.app\/Contents\/MacOS$/.test(beside) ? path.join(beside, '../../..') : beside, 'Karambol-Android.apk');
async function handOut(q, r) {
  const { size } = await fs.promises.stat(APK).catch(() => ({})); if (!size) return r.writeHead(404).end('Not found');
  r.writeHead(200, { 'content-type': 'application/vnd.android.package-archive', 'content-length': size, 'content-disposition': 'attachment; filename="Karambol-Android.apk"', 'cache-control': 'no-store' });
  q.method === 'HEAD' ? r.end() : pipeline(fs.createReadStream(APK), r, () => {});
}
const server = http.createServer(async (q, r) => {
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
  if (p === '/moment' && q.method === 'POST') return keepMoment(q, r);
  // The app of a phone finds the computer by this answer.
  if (p === '/health') { sure.then(() => r.writeHead(200, { 'access-control-allow-origin': '*' }).end(HELLO)); return; }
  if (p.startsWith('/sound/')) {
    const b = await sound(p.slice(7), +new URL(q.url, 'http://x').searchParams.get('rate'));
    return b ? r.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'max-age=86400' }).end(b) : r.writeHead(404).end();
  }
  if (p === '/leave' && q.method === 'POST') return leave(q, r);
  // Whoever closes the window is asked first while friends are here, see desktop/mac/main.swift.
  if (p === '/guests') return isOwner(q) ? r.end(String(guests())) : r.writeHead(403).end();
  // Without the ending of the file: Cloudflare would fetch the whole of it to answer a question about its size.
  if (p === '/app') return handOut(q, r);
  if (p === '/') p = '/index.html';
  const body = await asset(p);
  if (!body) { r.writeHead(404).end('Not found'); return; }
  const pack = (/\.(js|css|html)$/.test(p) || /\.(glb|bin|hdr)$/.test(p) && !isOwner(q)) && /gzip/.test(q.headers['accept-encoding'] || '');
  r.writeHead(200, { ...(pack ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : {}), 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': p.startsWith('/vendor') || p.startsWith('/fonts') || p.startsWith('/assets') || p.startsWith('/models') ? 'max-age=86400' : 'no-cache', 'x-content-type-options': 'nosniff' }).end(pack ? await zip(p, body) : body);
});

// A copy that was started later asks for this port, see below. Only a program on this computer may: a page of a browser always tells its origin.
function leave(q, r) {
  if (!isOwner(q) || q.headers.origin) return r.writeHead(403).end();
  if (tunnel.state !== 'off' || hub.busy) return r.writeHead(409).end();
  console.log('\n  Запущена другая копия игры, эта закрывается.\n'); r.on('finish', () => process.exit(0)); r.end();
}
// The game in the app of a phone and on the site; that in the program of a friend comes in through the tunnel. None of them is the owner.
const APPS = ['karambol://localhost', 'http://karambol.localhost', new URL(SITE).origin];
const friendly = ({ headers: h }) => APPS.includes(h.origin) || !!h['cf-connecting-ip'] && /^http:\/\/localhost(:\d+)?$/.test(h.origin);
// Only pages of the game may open a socket, so another site cannot drive the owner's game.
const sameSite = ({ req }) => { try { return !req.headers.origin || new URL(req.headers.origin).host === req.headers.host; } catch { return false; } };
// A bad moment of driving marked with the B key: only the owner's own browser may write files here.
const MOMENTS = process.env.MOMENTS || path.join(os.homedir(), 'Karambol', 'moments');
async function keepMoment(q, r) {
  if (!isOwner(q) || !sameSite({ req: q })) return r.writeHead(403).end();
  const parts = []; let size = 0;
  try {
    for await (const c of q) { if ((size += c.length) > 600000) return r.writeHead(413).end(); parts.push(c); }
    const m = JSON.parse(Buffer.concat(parts)), word = v => String(v).replace(/[^a-z]/gi, '').slice(0, 20) || 'x';
    await fs.promises.mkdir(MOMENTS, { recursive: true });
    const f = path.join(MOMENTS, `${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}-${word(m.track)}-${word(m.car)}.json`);
    await fs.promises.writeFile(f, JSON.stringify(m)); r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ file: f }));
  } catch { r.writeHead(400).end(); }
}
const hub = new Hub(), wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16384, verifyClient: i => sameSite(i) || friendly(i.req) });
wss.on('error', () => {}); // the server's own handler below deals with it
// Tunnel guests also arrive from 127.0.0.1: the owner is told apart by the address they opened.
const isOwner = req => /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress || '') && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '') && !req.headers['cf-connecting-ip'] && !req.headers['x-forwarded-for'];
const net = owner => ({ k: 'net', v: VERSION, p: PROTOCOL, owner, lan: owner ? known : [], ...(owner ? tunnel.info() : { state: 'off', text: '', url: null }) });
const guests = () => [...wss.clients].filter(w => !w.owner && w.line?.playing).length;
const tell = () => { for (const w of wss.clients) if (w.owner) w.send(JSON.stringify(net(true))); };
const tunnel = new Tunnel(port, () => { tell(); if (tunnel.url) console.log(`  Друзьям в интернете: ${tunnel.url}`); });
// A laptop goes from one Wi-Fi to another while the game runs: the address in the menu and in the invitations goes along.
let known = [], told = '';
const watch = async () => {
  // A system that is busy may refuse the list for a moment: the next look asks again.
  const found = await addresses().catch(() => null); if (!found) return;
  const now = found.map(a => `http://${a}:${port}`);
  if (now.join() !== known.join()) { known = now; tell(); }
  // Wi-Fi that was away for a while brings the same address back: the window does not repeat it.
  const text = now.map(u => `  Друзьям в сети:      ${u}`).join('\n') || told || '  Друзьям в сети:      сначала подключите компьютер к сети';
  if (text !== told) console.log(told = text);
};
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(0));
wss.on('connection', (ws, req) => {
  ws.alive = true;
  // The owner's page also brings friends in who have come to it over the internet, see public/client/friends.js: they have a guest's line.
  ws.owner = isOwner(req) && sameSite({ req }) && !/[?&]guest\b/.test(req.url);
  ws.on('error', () => {}); // without a listener an odd frame of a refused guest would end the program
  if (!ws.owner && wss.clients.size > MAX_GUESTS) return ws.close(1013);
  const send = m => {
    if (ws.readyState !== 1) return;
    if (ws.bufferedAmount > 1e6) return ws.terminate(); // a page that asks and never reads would fill the memory
    if (m.k !== 'snap' || ws.bufferedAmount < 60000) ws.send(frame(m));
  };
  const line = ws.line = hub.enter(send, ws.owner, ws.owner ? { internet: m => m.on ? tunnel.open() : tunnel.close() } : {});
  send(net(ws.owner)); send(hub.list());
  ws.on('pong', () => ws.alive = true);
  // Whatever a guest sends, it must not stop the program with everybody's races.
  ws.on('message', d => {
    try { line.hear(d); } catch (e) { if (!(e instanceof SyntaxError) && !ws.odd) { ws.odd = true; console.error('message', e); } }
  });
  ws.on('close', line.leave);
});
let last = performance.now();
setInterval(() => { const now = performance.now(), dt = (now - last) / 1000; last = now; hub.update(dt); }, 1000 / 60);
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 10000);

const show = (u = `http://localhost:${port}`) => {
  if (!(embedded && !process.env.NO_OPEN || process.env.OPEN)) return;
  const [c, a] = process.platform === 'darwin' ? ['open', [u]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : ['xdg-open', [u]];
  spawn(c, a, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref();
};
// The program for Windows and Linux has a window of its own and ends with it; without a browser for that the page opens in the usual one.
const open = async stay => {
  if (!embedded || process.env.NO_OPEN || process.platform === 'darwin') return show();
  const owner = () => [...wss.clients].some(w => w.owner), gone = stay ? lives(() => ({ owner: owner(), guests: guests() }), () => process.exit(0)) : () => {};
  if (await openWindow(`http://localhost:${port}`, gone)) return;
  // A page that has not come by then will not come: without this the program would run unseen for ever.
  show(); setTimeout(() => owner() || gone(), 90000);
};
const fail = async text => {
  console.error(text);
  if (embedded && !process.env.NO_OPEN && process.platform !== 'darwin') { const page = await sorry(); if (page) show(page); await new Promise(r => setTimeout(r, 500)); }
  process.exit(1);
};
const LAST = 7787;
const ask = (word, how, at = port, ms = 1500) => fetch(`http://127.0.0.1:${at}/${word}`, { signal: AbortSignal.timeout(ms), ...how });
const name = (at, ms) => ask('health', {}, at, ms).then(r => r.text()).catch(() => '');
const leaves = at => ask('leave', { method: 'POST' }, at).then(r => r.status, () => 0);
// Below 0 the copy that answered so is older than this one.
const age = who => who.split(' ')[1].localeCompare(VERSION, 'en', { numeric: true });
// This copy has its port. Others at later ports were started while something held it: idle they leave. A newer one, or one of this version with
// players, is shown instead of this one.
const better = async () => {
  if (process.env.PORT) return;
  const later = Array.from({ length: LAST - port }, (_, i) => port + 1 + i);
  const found = await Promise.all(later.map(async at => { const who = await name(at, 500); return /^karambol /.test(who) && (age(who) > 0 || await leaves(at) === 409 && who === HELLO) && at; }));
  return found.find(Boolean);
};
// The game that already runs opens, this start ends.
const join = at => { server.close(); port = at; console.log(`\n  KARAMBOL уже запущена: http://localhost:${port}\n`); open(false).then(() => setTimeout(() => process.exit(0), 500)); };
let tries = 0, yes = false;
// An older copy leaves if nobody is in its rooms. When it stays, or another program holds the port, the next one is taken.
server.on('error', async e => {
  const busy = e.code === 'EADDRINUSE', who = busy ? await name(port) : '', ours = /^karambol /.test(who), older = ours && age(who) < 0;
  if (ours && !older) return join(port);
  if (busy && !process.env.PORT && (older || !who)) {
    const said = older ? await leaves(port) : 0;
    yes ||= said === 200;
    // One that has said yes needs a moment to end. No answer: it has just left, maybe at the word of a copy that started together with this one.
    if ((said === 200 || !said) && tries++ < (yes ? 10 : 1)) { setTimeout(() => server.listen(port, '0.0.0.0'), 300); return; }
    if (older && said === 409) console.log(`\n  На порту ${port} работает старая версия игры: в ней сейчас играют или открыта ссылка для друзей.`);
    else if (older) console.log(`\n  На порту ${port} работает старая версия игры. Закройте её окно и запустите игру ещё раз: иначе друзья и телефоны могут попасть в старую.`);
  }
  if (process.env.PORT || !port) return fail(busy ? `Порт ${port} занят другой программой.` : e.message);
  // Windows keeps whole rows of ports for itself and refuses them. When none of ours is left the system gives any free one.
  port = port < LAST ? port + 1 : 0; tries = 0; yes = false; server.listen(port, '0.0.0.0');
});
server.on('listening', async () => {
  port = server.address().port;
  const at = await better();
  if (at) return join(at);
  stays();
  tunnel.port = port;
  console.log(`\n  KARAMBOL запущена\n\n  На этом компьютере:  http://localhost:${port}`);
  await watch(); setInterval(watch, 3000);
  console.log('\n  Не закрывайте это окно, пока играете.\n');
  open(true);
});
server.listen(port, '0.0.0.0');
