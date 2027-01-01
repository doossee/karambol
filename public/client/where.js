// Where the program with the rooms is. A page in a browser belongs to the computer that sent it, the page of the site to none. The app of a phone has
// the game inside and looks for a computer with the game in the same Wi-Fi.
import { PROTOCOL, VERSION } from '../shared/version.js';
import { store } from './dom.js';
import { ask, PHONE, SHELL } from './phone.js';

export const APP = SHELL;
// No program has sent this page.
export const ALONE = APP || document.documentElement.dataset.alone != null;
// Safari compiles the scripts only of a page with a safe address: from a computer of the network the game takes it twice the work.
export const SLOW = PHONE && !APP && globalThis.isSecureContext === false && 'GestureEvent' in globalThis;
const PORT = 7777;
let base = APP ? store.get('base', '') : location.href.split('#')[0];
export const site = () => new URL(base).origin;
// The app stays with this computer from now on.
export const settle = at => at === base || store.set('base', base = at);

// The game that answers at this address, { at, v, fits }, or nothing. Up to 2026-12-31.5 the program told only its version.
const hello = (at, ms) => fetch(at + 'health', { signal: AbortSignal.timeout(ms), cache: 'no-store' }).then(r => r.text()).then(t => /^karambol (\S+) ?(\d*)/.exec(t))
  .then(a => a && { at, v: a[1], fits: +a[2] === PROTOCOL }).catch(() => null);
// The program with the rooms, or null while there is none. The one of last time is asked first; loyal: no other one is. Among the rest one that
// this game can play with goes before the others. The app itself knocks at all doors of the network: a page would block its own connections with that.
export async function find(loyal) {
  if (!APP)
    return { at: base, v: VERSION, fits: true };
  const was = base && await hello(base, 2500);
  if (was?.fits || loyal)
    return was || null;
  // All at once: behind some VPNs every door seems to open and nobody answers. A browser holds 256 lines, no more are asked.
  const near = (await ask('near')).slice(0, 250).map(at => hello(at, 2500));
  return Promise.any(near.map(q => q.then(a => a?.fits ? a : Promise.reject()))).catch(async () => was || (await Promise.all(near)).find(q => q) || null);
}
// An address as it is typed or pasted from an invitation: 192.168.1.5, 192.168.1.5:7778, https://….trycloudflare.com/#ABCD. Without a port the
// door may be the one of the game or a usual one of the web. Returns the game that answers there with the code of the room, or null.
export async function reach(text) {
  const full = /^https?:/i.test(text);
  let u;
  try {
    u = new URL(full ? text : 'http://' + text);
  }
  catch {
    return null;
  }
  const doors = [u.origin + '/'];
  if (u.protocol === 'http:' && !u.port) {
    if (!full && /\.[a-z]+$/.test(u.hostname))
      doors.unshift(`https://${u.hostname}/`);
    doors.unshift(`http://${u.hostname}:${PORT}/`);
  }
  for (const at of doors) {
    const q = await hello(at, 5000);
    if (q)
      return { ...q, code: u.hash.slice(1) };
  }
  return null;
}
