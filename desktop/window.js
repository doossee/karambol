// The window of the game on Windows and Linux: Chrome or a relative of it that is there already, in app mode with a profile of its own.
import { spawn, execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { NAME } from '../public/shared/brand.js';

const ID = 'io.github.doossee.racer';
// The folder keeps the id when the game gets another name: the settings of the player lie in it.
export const home = (platform = process.platform, env = process.env, user = os.homedir()) => platform === 'win32'
  ? path.win32.join(env.LOCALAPPDATA || path.win32.join(user, 'AppData', 'Local'), ID) : path.posix.join(env.XDG_DATA_HOME || path.posix.join(user, '.local/share'), ID);

const WINDOWS = { chrome: ['chrome.exe', 'Google\\Chrome'], edge: ['msedge.exe', 'Microsoft\\Edge'] };
const LINUX = { chrome: ['google-chrome-stable', 'google-chrome'], chromium: ['chromium', 'chromium-browser'], edge: ['microsoft-edge-stable', 'microsoft-edge'], brave: ['brave-browser', 'brave-browser-stable', 'brave'] };
// What `reg query` prints: the way to the program, with or without quotes.
export const registered = text => /REG_(?:EXPAND_)?SZ\s+"?([^"\r\n]+?)"?\s*$/m.exec(text)?.[1];
const ask = exe => ['HKCU', 'HKLM'].map(root => {
  try { return registered(execFileSync('reg', ['query', `${root}\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${exe}`, '/ve'], { encoding: 'utf8', windowsHide: true, timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] })); } catch { }
});
// The browsers of this computer as { kind, exe, profile }. The one that already has a profile of the game goes first: its settings lie there.
export function browsers({ platform = process.platform, env = process.env, user = os.homedir(), there = fs.existsSync, look = ask } = {}) {
  const win = platform === 'win32', dir = home(platform, env, user), list = Object.entries(win ? WINDOWS : LINUX).map(([kind, names]) => {
    const places = win ? [...look(names[0]), ...[env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).map(d => path.win32.join(d, names[1], 'Application', names[0]))]
      : names.flatMap(n => (env.PATH || '').split(':').filter(Boolean).map(d => path.posix.join(d, n)));
    // Chromium from a snap may write only here.
    const own = kind === 'chromium' && !win && there('/snap/bin/chromium') ? path.posix.join(user, 'snap/chromium/common', ID) : dir;
    return { kind, exe: places.find(p => p && there(p)), profile: (win ? path.win32 : path.posix).join(own, `window-${kind}`) };
  });
  return list.filter(b => b.exe).sort((a, b) => there(b.profile) - there(a.profile));
}
export const flags = (url, profile, platform = process.platform) => [`--app=${url}`, `--user-data-dir=${profile}`, '--start-maximized', '--no-first-run', '--no-default-browser-check',
  '--disable-search-engine-choice-screen', '--hide-crash-restore-bubble', '--autoplay-policy=no-user-gesture-required', '--disable-features=Translate,msForceBrowserSignIn',
  '--disable-sync', '--disable-extensions', '--disable-background-mode', ...(platform === 'linux' ? [`--class=${ID}`] : [])];

// Opens the window; gone() is called when its browser has ended. False: no browser here can do it, the caller opens the usual one.
export async function openWindow(url, gone) {
  for (const { kind, exe, profile } of browsers()) {
    const opened = await new Promise(done => {
      try {
        fs.mkdirSync(profile, { recursive: true });
        // Detached: a second start of the game only opens the window and ends, and Windows would close the window with it.
        const c = spawn(exe, flags(url, profile), { stdio: 'ignore', detached: true });
        let open = false; const yes = () => { open = true; done(true); }, sure = setTimeout(yes, 3000);
        c.on('error', e => { console.error(kind, e.message); clearTimeout(sure); done(false); });
        // Code 0 at once: a browser that already runs with this profile has taken the window over.
        c.on('exit', code => { clearTimeout(sure); if (code === 0) yes(); open ? gone() : done(false); });
      } catch (e) { console.error(kind, e.message); done(false); }
    });
    if (opened) return true;
  }
  return false;
}

// The game could not start, and there is no console to say so. Returns a page for the usual browser when no window can be opened.
export async function sorry() {
  const page = `<!doctype html><html><head><meta charset="utf-8"><title>${NAME}</title></head><body style="margin:0;height:100vh;display:grid;place-content:center;gap:2em;text-align:center;background:#0b0c0f;color:#fff;font:20px system-ui">
<div><h2>Игра не запустилась</h2>Закройте её и откройте ещё раз.<br>Если не поможет, перезагрузите компьютер.</div><div><h2>The game did not start</h2>Close it and open it again.<br>If that does not help, restart the computer.</div></body></html>`;
  if (await openWindow('data:text/html;charset=utf-8,' + encodeURIComponent(page), () => {})) return;
  const file = path.join(home(), 'sorry.html');
  try { fs.mkdirSync(home(), { recursive: true }); fs.writeFileSync(file, page); return file; } catch { }
}

// Whether the program has done its work. owner: a page of this computer is connected; guests: how many friends are in its rooms; since: seconds
// without an owner's page; seen: there has been one; gone: seconds since the browser ended, undefined while it runs.
export function over({ owner, guests, since, seen, gone }) {
  if (owner || guests) return false;
  // A page that loads again is away for a moment. Edge may live on without a window, and the usual browser is not ours to watch.
  if (seen) return since > (gone === undefined ? 30 : 5);
  // Not yet connected: a browser that has handed the window over ends before the page is there.
  return gone > 30;
}
// Calls end() once the program is not needed any more. Returns what openWindow calls when the browser has ended.
export function lives(look, end) {
  let last = performance.now(), seen = false, left;
  const secs = t => t === undefined ? undefined : (performance.now() - t) / 1000;
  const clock = setInterval(() => {
    const { owner, guests } = look(); if (owner) { last = performance.now(); seen = true; }
    if (over({ owner, guests, since: secs(last), seen, gone: secs(left) })) { clearInterval(clock); end(); }
  }, 1000);
  return () => left = performance.now();
}

// Without a console Windows throws away what a program prints: it goes into a file instead.
export function log(file = path.join(home(), 'game.log')) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.statSync(file, { throwIfNoEntry: false })?.size > 1e6) fs.rmSync(file);
  } catch { }
  const write = (...a) => { try { fs.appendFileSync(file, `${new Date().toISOString()} ${a.map(v => v instanceof Error ? v.stack : String(v).trim()).join(' ')}\n`); } catch { } };
  console.log = console.error = write;
  process.on('uncaughtException', e => { write(e); process.exit(1); });
}
