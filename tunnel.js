// Makes this computer reachable from the internet through a free Cloudflare quick tunnel:
// no account, no router setup. The helper program is fetched once and checked by hash.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'; import https from 'node:https';
import { spawn, execFileSync } from 'node:child_process';

const VERSION = '2026.12.2';
const FILES = {
  'darwin-arm64': ['cloudflared-darwin-arm64.tgz', '9a01239dc2fbdb1af4b7ea7230db612069ae2e6a2ca4466ee70e18b04b7156e3'],
  'darwin-x64': ['cloudflared-darwin-amd64.tgz', 'f64432dc7b116f78f70853900cc2bb2fd8bc2d9b38acd704b23dcdce2cacfa97'],
  'linux-x64': ['cloudflared-linux-amd64', '758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2'],
  'linux-arm64': ['cloudflared-linux-arm64', '4dcab96c353485a9b7f3919c2762f2875560553469460c821a696b6f16e2d947'],
  'win32-x64': ['cloudflared-windows-amd64.exe', '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'],
};
const dir = path.join(os.homedir(), '.karambol');
export const verify = (buf, hash) => crypto.createHash('sha256').update(buf).digest('hex') === hash;
export const findURL = s => s.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)?.[0] ?? null;

// Looks the name up over HTTPS and connects by address. The system resolver must not be asked before
// the name exists: home routers remember "no such name" and the link would stay dead for minutes.
async function reachable(host) {
  try {
    const r = await fetch(`https://1.1.1.1/dns-query?name=${host}&type=A`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) });
    const ip = (await r.json()).Answer?.find(a => a.type === 1)?.data; if (!ip) return false;
    return await new Promise(ok => { const q = https.get({ host: ip, servername: host, path: '/health', headers: { host }, timeout: 5000 }, a => { a.resume(); ok(a.statusCode === 200); }); q.on('error', () => ok(false)); q.on('timeout', () => { q.destroy(); ok(false); }); });
  } catch { return false; }
}

async function download(url, step) {
  const r = await fetch(url, { signal: AbortSignal.timeout(300000) }); if (!r.ok) throw new Error(r.status);
  const total = +r.headers.get('content-length') || 0, parts = []; let got = 0, shown = -1;
  for await (const c of r.body) { parts.push(c); got += c.length; const p = total ? Math.floor(got / total * 10) * 10 : 0; if (p !== shown) step(`Скачиваем помощник для интернета, только в первый раз: ${shown = p}%`); }
  return Buffer.concat(parts);
}

async function helper(step) {
  const f = FILES[`${process.platform}-${process.arch}`]; if (!f) throw new Error('Для этой системы интернет-ссылка пока не поддерживается.');
  const bin = path.join(dir, `cloudflared-${VERSION}${process.platform === 'win32' ? '.exe' : ''}`); if (fs.existsSync(bin)) return bin;
  fs.mkdirSync(dir, { recursive: true });
  const buf = await download(`https://github.com/cloudflare/cloudflared/releases/download/${VERSION}/${f[0]}`, step).catch(() => { throw new Error('Не удалось скачать помощник для интернета.'); });
  if (!verify(buf, f[1])) throw new Error('Скачанный файл повреждён, попробуйте ещё раз.');
  const tmp = fs.mkdtempSync(path.join(dir, 'new-'));
  try {
    const raw = path.join(tmp, f[0]); fs.writeFileSync(raw, buf);
    if (f[0].endsWith('.tgz')) execFileSync('tar', ['-xzf', raw, '-C', tmp, 'cloudflared']);
    const ready = f[0].endsWith('.tgz') ? path.join(tmp, 'cloudflared') : raw; fs.chmodSync(ready, 0o755); fs.renameSync(ready, bin);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return bin;
}

export class Tunnel {
  constructor(port, changed) { this.port = port; this.changed = changed; this.state = 'off'; this.url = null; this.text = ''; this.child = null; this.run = 0; process.on('exit', () => this.child?.kill()); }
  set(state, text = '', url = null) { Object.assign(this, { state, text, url }); this.changed(); }
  info() { return { state: this.state, text: this.text, url: this.url }; }
  async open() {
    if (this.state === 'busy' || this.state === 'on') return;
    const run = ++this.run, live = () => run === this.run; this.set('busy', 'Готовим интернет-ссылку…');
    try {
      const bin = await helper(t => live() && this.set('busy', t)); if (!live()) return;
      this.set('busy', 'Подключаемся к интернету…');
      const conf = path.join(dir, 'empty.yml'); fs.writeFileSync(conf, '');
      const child = this.child = spawn(bin, ['tunnel', '--config', conf, '--no-autoupdate', '--url', `http://127.0.0.1:${this.port}`], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      const url = await new Promise((ok, no) => {
        let log = '', u = null; const t = setTimeout(() => no(new Error('Интернет-ссылка не создалась за минуту. Проверьте интернет и попробуйте ещё раз.')), 60000);
        child.stderr.on('data', d => { if (!log && u) return; log = (log + d).slice(-20000); u ||= findURL(log); if (u && /Registered tunnel connection/.test(log)) { clearTimeout(t); log = ''; ok(u); } });
        child.on('error', () => { clearTimeout(t); no(new Error('Помощник для интернета не запустился.')); });
        child.on('exit', () => { clearTimeout(t); no(new Error('Не удалось подключиться к интернету. Попробуйте ещё раз.')); if (this.child === child) { this.child = null; if (this.state === 'on') this.set('off', 'Интернет-ссылка закрылась. Откройте её снова, ссылка будет новой.'); } });
      });
      this.set('busy', 'Ссылка создаётся, это займёт около 20 секунд…');
      // The name appears about 18 s after the tunnel; every resolver asked before that keeps a stale "no".
      await new Promise(r => setTimeout(r, 20000));
      // The helper may have died meanwhile: then there is no link.
      const alive = () => { if (live() && !this.child) throw new Error('Не удалось подключиться к интернету. Попробуйте ещё раз.'); return live(); };
      const until = Date.now() + 40000;
      while (Date.now() < until) {
        if (!alive()) return;
        if (await reachable(new URL(url).hostname)) { if (alive()) this.set('on', '', url); return; }
        await new Promise(r => setTimeout(r, 4000));
      }
      if (!alive()) return;
      this.set('on', 'Ссылка создана, но с этого компьютера пока не проверилась. Пусть друг попробует открыть её.', url);
    } catch (e) { if (live()) { this.child?.kill(); this.child = null; this.set('off', /[а-я]/i.test(e.message) ? e.message : 'Не удалось подключиться к интернету. Попробуйте ещё раз.'); } }
  }
  close() { this.run++; const c = this.child; this.child = null; c?.kill(); this.set('off'); }
}
