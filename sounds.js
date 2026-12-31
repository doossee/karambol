// Sounds made on this computer for a browser that is too slow to make them itself, see sound/forge.js.
// A thread of its own does it, because the main one runs the races; it ends when nobody has asked for a minute.
import { Worker } from 'node:worker_threads';
import { MOTORS } from './public/client/sound/engines.js'; import { GROUND } from './public/client/sound/ground.js'; import { HITS, LOOPS } from './public/client/sound/hits.js';
import { TOOLS } from './public/client/sound/instruments.js'; import { farLoops, ownLoops } from './public/client/sound/motor.js'; import { HOMES } from './public/client/sound/places.js';

const REST = 60000, RATES = [44100, 48000], each = (n, f) => Array.from({ length: n }, (_, k) => f(k));
const orders = [
  ...Object.entries(HITS).flatMap(([name, { n }]) => each(n, k => ['hit', name, k])), ...Object.keys(TOOLS).map(n => ['tool', n]),
  ...Object.keys(GROUND).map(n => ['ground', n]), ...Object.keys(LOOPS).map(n => ['loop', n]), ['echo', 'hall'], ...each(2, k => ['crowd', k]),
  ...Object.keys(MOTORS).flatMap(id => [...ownLoops(id), ...farLoops(id), ...each(4, k => ['backfire', id, k])]),
  ...Object.entries(HOMES).flatMap(([track, h]) => [['bed', track], ['echo', h.echo], ...h.calls.map((c, k) => ['call', c, k])]),
];
const known = new Map(orders.map(o => [o.join(':'), o])), made = new Map(), asked = new Map();
let smith = null, rest = 0;
function stop() {
  smith?.terminate(); smith = null;
  for (const done of asked.values()) done(null);
  asked.clear();
}
function hire() {
  // The built program holds the thread under its bare name.
  smith = new Worker(globalThis.KARAMBOL_ASSETS ? './smith.js' : new URL('./smith.js', import.meta.url));
  // It keeps the program alive only while a sound is awaited.
  smith.on('message', ({ key, body }) => { asked.get(key)?.(body && Buffer.from(body)); asked.delete(key); if (!asked.size) smith?.unref(); });
  smith.on('error', e => { console.error('sounds', e.message); stop(); });
}
// The bytes of one sound. Nothing if the game has no such sound or the thread does not run here: then the browser makes it itself.
export function sound(name, rate) {
  if (!known.has(name) || !RATES.includes(rate)) return null;
  const key = `${name}@${rate}`;
  if (!made.has(key)) made.set(key, new Promise(done => {
    if (!smith) hire();
    asked.set(key, done); smith.ref(); smith.postMessage({ key, rate, order: known.get(name) });
  }).then(b => { if (!b) made.delete(key); return b; }));
  clearTimeout(rest); rest = setTimeout(stop, REST); rest.unref();
  return made.get(key);
}
