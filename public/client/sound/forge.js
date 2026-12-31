// Makes every sound of the game on order. Runs as a worker, so a race loads and runs while it calculates; without workers desk.js calls make() itself.
import { MOTORS, backfire, turn } from './engines.js';
import { ground } from './ground.js';
import { hit, loop } from './hits.js';
import { BED_RATE, bed, call, crowd, echo } from './places.js';
import { tool } from './instruments.js';
import { VERSION } from '../../shared/version.js';

const seedOf = id => [...id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 3);
const ORDERS = {
  // share: speed of the engine as a part of its red line, 0 for idle. load: 1 full throttle, 0 closed.
  turn: (rate, id, share, load, seconds, mono) => {
    const m = MOTORS[id], o = turn(m, rate, share ? share * m.red : m.idle, share ? load : .2, seconds, seedOf(id));
    return { ch: mono ? [o.out[0].map((v, i) => (v + o.out[1][i]) * .6)] : o.out, rpm: o.rpm };
  },
  backfire: (rate, id, k) => ({ ch: backfire(MOTORS[id], rate, 1 + k % 3, seedOf(id) + k) }),
  ground: (rate, name) => ({ ch: ground(name, rate) }),
  hit: (rate, name, k) => ({ ch: hit(name, k, rate) }),
  loop: (rate, name) => ({ ch: loop(name, rate) }),
  echo: (rate, name) => ({ ch: echo(name, rate) }),
  bed: (rate, track) => ({ ch: bed(track), rate: BED_RATE }),
  crowd: (rate, loud) => ({ ch: crowd(loud), rate: BED_RATE }),
  call: (rate, name, k) => ({ ch: call(name, k), rate: BED_RATE }),
  tool: (rate, name) => tool(name),
};
// { ch: arrays of the channels, rate, ... what else the player of this sound has to know }
export const make = (rate, [kind, ...args]) => ({ rate, ...ORDERS[kind](rate, ...args) });

// Bytes of the head of a sound that the server made, see smith.js.
export const LEN = 256;
async function made(rate, order) {
  const r = await fetch(new URL(`../../sound/${order.join(':')}?rate=${rate}&v=${VERSION}`, import.meta.url));
  if (!r.ok)
    throw new Error('sound ' + r.status);
  const b = await r.arrayBuffer(), { n, k, ...more } = JSON.parse(new TextDecoder().decode(b.slice(0, LEN)));
  return { ...more, ch: Array.from({ length: (b.byteLength - LEN) / n / 2 }, (_, j) => {
    const from = new Int16Array(b, LEN + j * n * 2, n), to = new Float32Array(n);
    for (let i = 0; i < n; i++)
      to[i] = from[i] * k;
    return to;
  }) };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  // Safari does not compile the scripts of a plain http page and would need minutes for all sounds: there the computer that runs the game makes them.
  const slow = !self.isSecureContext && /AppleWebKit(?!.*Chrom)/.test(navigator.userAgent);
  self.onmessage = async ({ data: { n, rate, order } }) => {
    const sound = slow && await made(rate, order).catch(() => null) || make(rate, order);
    self.postMessage({ n, sound }, sound.ch.map(x => x.buffer));
  };
}
