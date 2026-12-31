// The thread of sounds.js. A sound travels as a JSON head { rate, n, k, ... } in LEN bytes and 16-bit numbers, one channel after another; k: what 1 stands for.
import { parentPort } from 'node:worker_threads'; import { LEN, make } from './public/client/sound/forge.js';

parentPort.on('message', ({ key, rate, order }) => {
  let body = null;
  try {
    const { ch, ...more } = make(rate, order), n = ch[0].length; let top = 1e-9;
    for (const c of ch) for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(c[i]));
    body = new ArrayBuffer(LEN + ch.length * n * 2);
    new Uint8Array(body).set(new TextEncoder().encode(JSON.stringify({ ...more, n, k: top / 32767 }).padEnd(LEN)));
    ch.forEach((c, j) => { const out = new Int16Array(body, LEN + j * n * 2, n); for (let i = 0; i < n; i++) out[i] = Math.round(c[i] / top * 32767); });
  } catch (e) { console.error('sound', key, e.message); }
  parentPort.postMessage({ key, body }, body ? [body] : []);
});
