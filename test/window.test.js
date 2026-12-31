import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net'; import { spawn } from 'node:child_process'; import WebSocket from 'ws';
import { browsers, flags, home, over, registered } from '../desktop/window.js'; import { dress, read } from '../desktop/windows/resources.js';

const WIN = { LOCALAPPDATA: 'C:\\Users\\Игрок\\AppData\\Local', ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)' };
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', DATA = 'C:\\Users\\Игрок\\AppData\\Local\\io.github.doossee.racer';
const found = (platform, env, files, look = () => []) => browsers({ platform, env, user: '/home/p', look, there: p => files.includes(p) });

test('the folder of the settings does not depend on the name of the game', () => {
  assert.equal(home('win32', WIN), DATA); assert.equal(home('win32', {}, 'C:\\Users\\a'), 'C:\\Users\\a\\AppData\\Local\\io.github.doossee.racer');
  assert.equal(home('linux', {}, '/home/p'), '/home/p/.local/share/io.github.doossee.racer'); assert.equal(home('linux', { XDG_DATA_HOME: '/d' }, '/home/p'), '/d/io.github.doossee.racer');
});
test('Windows: Chrome goes before Edge, but the one with the settings of the player goes first', () => {
  assert.deepEqual(found('win32', WIN, [CHROME, EDGE]).map(b => b.exe), [CHROME, EDGE]); assert.deepEqual(found('win32', WIN, []), []);
  assert.deepEqual(found('win32', WIN, [CHROME, EDGE, DATA + '\\window-edge']).map(b => b.kind), ['edge', 'chrome']);
  const [own] = found('win32', WIN, ['D:\\Chrome\\chrome.exe'], exe => exe === 'chrome.exe' ? [undefined, 'D:\\Chrome\\chrome.exe'] : []);
  assert.deepEqual(own, { kind: 'chrome', exe: 'D:\\Chrome\\chrome.exe', profile: DATA + '\\window-chrome' });
});
test('Windows: the registry tells the way to the browser', () => {
  const said = v => `\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\chrome.exe\r\n    (Default)    REG_SZ    ${v}\r\n\r\n`;
  assert.equal(registered(said(CHROME)), CHROME); assert.equal(registered(said(`"${CHROME}"`)), CHROME); assert.equal(registered(said(CHROME).replace('(Default)', '(По умолчанию)').replace('_SZ', '_EXPAND_SZ')), CHROME); assert.equal(registered(''), undefined);
});
test('Linux: the browsers on PATH; Chromium from a snap keeps its profile where it may write', () => {
  const env = { PATH: '/usr/bin::/snap/bin' };
  assert.deepEqual(found('linux', env, ['/usr/bin/google-chrome', '/usr/bin/brave-browser']).map(b => b.kind), ['chrome', 'brave']);
  assert.equal(found('linux', env, ['/usr/bin/chromium'])[0].profile, '/home/p/.local/share/io.github.doossee.racer/window-chromium');
  assert.equal(found('linux', env, ['/snap/bin/chromium'])[0].profile, '/home/p/snap/chromium/common/io.github.doossee.racer/window-chromium');
});
test('the window has the address of the game and a profile of its own', () => {
  const f = flags('http://localhost:7777', DATA, 'win32'); assert.ok(f.includes('--app=http://localhost:7777') && f.includes(`--user-data-dir=${DATA}`)); assert.equal(new Set(f).size, f.length);
});
test('the program ends with its window, waits for friends and for a page that loads again', () => {
  const is = more => over({ owner: false, guests: 0, since: 0, seen: true, gone: undefined, ...more });
  assert.equal(is({ owner: true, since: 99, gone: 99 }), false, 'another window is open'); assert.equal(is({ guests: 1, since: 99, gone: 99 }), false, 'friends play on');
  assert.equal(is({ since: 3, gone: 3 }), false); assert.equal(is({ since: 6, gone: 6 }), true, 'closed');
  assert.equal(is({ since: 20 }), false); assert.equal(is({ since: 31 }), true, 'the browser stays without a window');
  assert.equal(is({ seen: false, since: 99 }), false, 'the page has not come yet'); assert.equal(is({ seen: false, since: 20, gone: 20 }), false, 'handed over to a browser that runs'); assert.equal(is({ seen: false, since: 31, gone: 31 }), true);
});
// A browser is a script here: it notes what it was started with and ends with the code it is told. PATH holds nothing else, or a real browser of this computer would open.
const play = async (codes, more = '') => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'window-')), at = f => path.join(dir, f);
  for (const [name, [code, wait]] of Object.entries(codes)) fs.writeFileSync(at(name), `#!/bin/sh\necho ${name} "$1" >> '${at('starts')}'\n/bin/sleep ${wait}\nexit ${code}\n`, { mode: 0o755 });
  const kid = spawn(process.execPath, ['--input-type=module', '-e', `Object.defineProperty(process, 'platform', { value: 'linux' }); const { openWindow } = await import(${JSON.stringify(new URL('../desktop/window.js', import.meta.url).href)});
    const t = performance.now(), out = {}; out.opened = await openWindow('http://localhost:1/', () => { out.gone = (out.gone ?? 0) + 1; }); out.ms = performance.now() - t; ${more} console.log(JSON.stringify(out));`],
    { env: { PATH: dir, HOME: dir, NODE_OPTIONS: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
  let text = ''; for await (const d of kid.stdout) text += d;
  const starts = fs.existsSync(at('starts')) ? fs.readFileSync(at('starts'), 'utf8').trim().split('\n') : []; fs.rmSync(dir, { recursive: true, force: true });
  return { ...JSON.parse(text), starts };
};
test('the window is reported closed when its browser ends; one that fails hands over to the next', { skip: process.platform === 'win32' }, async () => {
  const long = await play({ 'google-chrome': [0, 4] }, 'for (let i = 0; i < 100 && !out.gone; i++) await new Promise(r => setTimeout(r, 100));'); assert.equal(long.opened, true); assert.equal(long.gone, 1); assert.deepEqual(long.starts, ['google-chrome --app=http://localhost:1/']);
  const taken = await play({ 'google-chrome': [0, 0] }); assert.equal(taken.opened, true); assert.ok(taken.ms < 2500); assert.equal(taken.gone, 1);
  const next = await play({ 'google-chrome': [1, 0], chromium: [0, 0] }); assert.equal(next.opened, true); assert.equal(next.gone, 1); assert.deepEqual(next.starts.map(s => s.split(' ')[0]), ['google-chrome', 'chromium']);
  const none = await play({}); assert.equal(none.opened, false); assert.equal(none.gone, undefined);
});

// The smallest file with the parts of a Windows program that matter: a head, a section with one old icon and a manifest, one more section, a signature.
const program = () => {
  const b = Buffer.alloc(0x6400), pe = 0x80, opt = pe + 24, rsrc = opt + 240; b.write('MZ'); b.writeUInt32LE(pe, 60); b.write('PE\0\0', pe, 'latin1');
  b.writeUInt16LE(2, pe + 6); b.writeUInt16LE(240, pe + 20); b.writeUInt16LE(0x20b, opt); b.writeUInt32LE(7, opt + 64); b.writeUInt32LE(0x1000, opt + 128); b.writeUInt32LE(0x5000, opt + 132); b.writeUInt32LE(0x6000, opt + 144); b.writeUInt32LE(0x400, opt + 148);
  for (const [i, [name, size, va, raw]] of [['.rsrc', 0x5000, 0x1000, 0x400], ['.reloc', 0x200, 0x6000, 0x5400]].entries()) { const s = rsrc + 40 * i; b.write(name, s); b.writeUInt32LE(size, s + 8); b.writeUInt32LE(va, s + 12); b.writeUInt32LE(size, s + 16); b.writeUInt32LE(raw, s + 20); }
  // Two types with one id and one language each.
  const put = (at, ...v) => v.forEach((n, i) => b.writeUInt32LE(n >>> 0, 0x400 + at + i * 4)), deep = 0x80000000;
  put(12, 2 << 16, 3, deep + 32, 24, deep + 80); put(32 + 12, 1 << 16, 1, deep + 56); put(56 + 12, 1 << 16, 1033, 128); put(80 + 12, 1 << 16, 1, deep + 104); put(104 + 12, 1 << 16, 1033, 144);
  put(128, 0x1000 + 160, 4); put(144, 0x1000 + 164, 10); b.write('OLD!', 0x400 + 160); b.write('<assembly>', 0x400 + 164); b.fill(1, 0x5400); return b;
};
test('the Windows program gets the icon and the version, keeps its manifest and all its other parts', () => {
  const old = program(), ico = fs.readFileSync(new URL('../desktop/icons/icon.ico', import.meta.url)); assert.deepEqual(read(old).map(r => [r.type, r.data.toString()]), [[3, 'OLD!'], [24, '<assembly>']]);
  assert.throws(() => dress(old, ico, 'Game', [2026, 12, 31, 5]), /there is room/);
  const small = Buffer.concat([ico.subarray(0, 4), Buffer.from([1, 0]), ico.subarray(6, 18), Buffer.from([22, 0, 0, 0]), ico.subarray(ico.readUInt32LE(18), ico.readUInt32LE(18) + ico.readUInt32LE(14))]);
  const exe = dress(old, small, 'Игра', [2026, 12, 31, 5]), all = read(exe), of = t => all.find(r => r.type === t)?.data;
  assert.deepEqual(all.map(r => r.type), [3, 14, 16, 24]); assert.equal(of(24).toString(), '<assembly>'); assert.ok(of(3).equals(small.subarray(22))); assert.equal(of(14).length, 20); assert.equal(of(14).readUInt16LE(18), 1);
  const v = of(16), text = v.toString('utf16le'); assert.equal(v.readUInt16LE(0), v.length); assert.equal(v.readUInt32LE(40), 0xfeef04bd); assert.deepEqual([v.readUInt32LE(48), v.readUInt32LE(52)], [2026 << 16 | 12, 31 << 16 | 5]); assert.ok(text.includes('Игра.exe') && text.includes('2026.12.31.5'));
  assert.equal(exe.length, 0x6000, 'without the signature'); assert.ok(exe.subarray(0x5400).equals(old.subarray(0x5400, 0x6000))); assert.ok(exe.subarray(0x80 + 264, 0x80 + 344).equals(old.subarray(0x80 + 264, 0x80 + 344)), 'the sections stay where they are');
});

test('the program tells its owner how many friends are in rooms, and ends when the Mac app has gone', async () => {
  const port = await new Promise(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
  const kid = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, NODE_OPTIONS: '', PORT: port, NO_OPEN: '1', RACER_APP: '1' }, stdio: ['pipe', 'pipe', 'inherit'] }), gone = new Promise(ok => kid.on('exit', ok));
  try {
    await new Promise(ok => kid.stdout.once('data', ok)); const ask = headers => fetch(`http://localhost:${port}/guests`, { headers }).then(async r => r.ok ? await r.text() : r.status);
    const enter = headers => new Promise((ok, no) => { const w = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers }); w.on('error', no); w.on('open', () => w.send(JSON.stringify({ k: 'create', name: 'a', car: 'bars' }))); w.on('message', d => JSON.parse(d).k === 'joined' && ok(w)); });
    await enter({}); assert.equal(await ask({}), '0', 'the owner alone'); await enter({ host: '192.168.1.5' }); assert.equal(await ask({}), '1'); assert.equal(await ask({ 'x-forwarded-for': '1.2.3.4' }), 403);
    kid.stdin.end(); assert.equal(await gone, 0);
  } finally { kid.kill(); }
});
