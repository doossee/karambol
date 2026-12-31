// What a place sounds like: its echo, the bed of quiet noise under everything, single calls that come at random, and the people beside the road.
import { Biquad, TAU, add, bell, clamp, drift, fade, filter, haze, level, lerp, peak, ring, scale, seeded, white } from './dsp.js';

const hump = (f, at, w) => Math.exp(-((Math.log2(f / at) / w) ** 2));
const pair = make => [make(0), make(1)];

// Echoes. taps: [seconds, level] of walls that answer one by one; long: seconds until the rest is 60 dB down, deep and high; dark: Hz above which nothing comes back.
const ECHOES = {
  street: { sec: .85, taps: [[.031, .50], [.052, .42], [.078, .34], [.115, .26], [.17, .18], [.25, .12]], long: [1.5, .75], late: .030, dark: 4200 },
  night: { sec: .75, taps: [[.022, .55], [.041, .45], [.070, .33], [.13, .20], [.21, .13]], long: [1.35, .60], late: .020, dark: 3600 },
  avenue: { sec: .7, taps: [[.048, .42], [.095, .26], [.16, .15], [.30, .08]], long: [1.1, .55], late: .045, dark: 3400 },
  valley: { sec: 1.7, taps: [[.19, .26], [.34, .22], [.52, .18], [.83, .13], [1.2, .09]], long: [3.4, 1.3], late: .16, dark: 1900 },
  desert: { sec: 1.2, taps: [[.42, .16], [.66, .11], [.97, .08]], long: [2.6, .9], late: .36, dark: 1500 },
  hall: { sec: 2.2, taps: [[.013, .35], [.023, .30], [.037, .26], [.055, .20]], long: [2.5, 1.2], late: .012, dark: 5200 },
};

// Engines and crashes keep about their level when they are sent through an echo.
export function echo(name, rate) {
  const E = ECHOES[name], r = seeded(name.length * 131 + name.charCodeAt(0)), n = Math.round(E.sec * rate);
  return pair(side => {
    const x = new Float32Array(n), s = Math.round(E.late * rate);
    const low = filter(white(n, r), rate, 'low', 700, .6), high = filter(white(n, r), rate, 'high', 700, .6);
    for (let i = s; i < n; i++) {
      const t = (i - s) / rate, up = Math.min(1, t / .02);
      x[i] = up * (low[i] * 1.6 * Math.exp(-6.9 * t / E.long[0]) + high[i] * .55 * Math.exp(-6.9 * t / E.long[1]));
    }
    scale(x, .6 / (level(x) * Math.sqrt(n)));
    for (const [at, a] of E.taps) {
      // A front of a house is rough: its echo is a small cloud, not a copy.
      for (let k = 0; k < 14; k++)
        x[Math.min(n - 1, Math.round((at * (1 + (side ? .07 : -.05)) + r() ** 2 * .012) * rate))] += a * (r() - .35) * .5;
    }
    filter(x, rate, 'low', E.dark, .6);
    filter(x, rate, 'high', 90, .6);
    fade(x, 0, Math.round(n * .25));
    return scale(x, .4 / (level(x) * Math.sqrt(n)));
  });
}

// The beds are made at half the rate: nothing in them needs more, and they are long.
export const BED_RATE = 22050;
const BITS = 18, LONG = 1 << BITS;
const noise = (r, shape) => haze(BED_RATE, BITS, f => shape(f) / Math.sqrt(f), r);
// Slow swelling: k is its depth, per how many times it comes in the loop.
function swell(x, r, per, k) {
  const g = drift(x.length, per, r);
  for (let i = 0; i < x.length; i++)
    x[i] *= Math.max(.05, 1 + g[i] * k);
  return x;
}

const city = (r, a) => {
  const far = f => .55 * hump(f, 85, .9) + .50 * hump(f, 260, 1) + .22 * hump(f, 900, 1.1) + .04 * hump(f, 3000, 1);
  return pair(() => scale(swell(noise(r, far), r, 7, .28), a));
};
const leaves = (r, a, f0 = 1500) => pair(() => scale(swell(noise(r, f => hump(f, f0, 1.4) + .5 * hump(f, 4600, 1)), r, 9, .45), a));
const gale = (r, a) => pair(() => scale(swell(noise(r, f => hump(f, 240, 1) + .4 * hump(f, 620, .7)), r, 6, .5), a));

function mix(...layers) {
  const out = layers[0];
  for (const l of layers.slice(1))
    l.forEach((x, k) => add(out[k], x));
  return out;
}

// Insects: each has a tone of its own and beats it in short rows.
function insects(r, n, lo, hi, a, row, rest) {
  const out = pair(() => new Float32Array(LONG));
  for (let k = 0; k < n; k++) {
    const f = lerp(lo, hi, r()), pan = r(), beat = 52 + r() * 30, gain = a * (.3 + r() * .7), w = TAU * f / BED_RATE;
    let t = r() * rest;
    while (t < LONG / BED_RATE - row - .1) {
      const len = row * (.7 + r() * .6), s = Math.round(t * BED_RATE), m = Math.round(len * BED_RATE);
      for (let i = 0; i < m; i++) {
        const e = Math.max(0, Math.sin(TAU * beat * i / BED_RATE)) ** 1.5 * Math.min(1, i / 200, (m - i) / 200) * gain, v = Math.sin(w * i) * e;
        out[0][s + i] += v * (1 - pan);
        out[1][s + i] += v * pan;
      }
      t += len + rest * (.5 + r());
    }
  }
  return out;
}

// Waves that run up a beach: a rise, a break, a long hiss that goes back.
function surf(r, a) {
  const out = pair(() => new Float32Array(LONG)), body = pair(() => noise(r, f => hump(f, 420, 1.3) + .5 * hump(f, 2600, 1.2)));
  for (let k = 0; k < 4; k++) {
    const at = (k + r() * .3) / 4 * LONG, lead = r() * .5, big = .6 + r() * .5;
    for (let i = 0; i < LONG * .42; i++) {
      const u = i / BED_RATE, e = big * (u < 1.5 ? (u / 1.5) ** 2 : Math.exp(-(u - 1.5) / 1.1)), j = Math.round(at + i) % LONG;
      out[0][j] += body[0][j] * e;
      out[1][(j + Math.round(lead * BED_RATE)) % LONG] += body[1][j] * e;
    }
  }
  return out.map(x => scale(x, a / level(x)));
}

// A tube that is about to fail: twice the mains, and it stumbles.
function neon(r, a) {
  const x = new Float32Array(LONG), g = drift(LONG, 40, r);
  for (let h = 1; h < 40; h++) {
    const f = Math.round(100 * h * LONG / BED_RATE), k = (hump(100 * h, 1700, 1.3) + .3) / h ** .4, p = r() * TAU;
    for (let i = 0; i < LONG; i++)
      x[i] += Math.sin(TAU * f * i / LONG + p) * k;
  }
  for (let i = 0; i < LONG; i++)
    x[i] *= clamp(1 + g[i] * .8, .15, 1.4);
  scale(x, a / level(x));
  return [x, scale(x.slice(), .35)];
}

// Machines that cool a tower: blades that beat against each other, and the air they move.
function fans(r, a) {
  const out = pair(() => swell(noise(r, f => hump(f, 520, .9) + .3 * hump(f, 1900, .9)), r, 5, .2)), hum = new Float32Array(LONG);
  for (const f of [97.6, 98.3, 146.9, 147.8, 196, 294.2, 392.7])
    for (let i = 0, w = Math.round(f * LONG / BED_RATE) / LONG * TAU, p = r() * TAU, k = 110 / f; i < LONG; i++)
      hum[i] += Math.sin(w * i + p) * k * .5;
  return out.map(x => scale(add(x, hum), a));
}

const rain = (r, a) => pair(() => {
  const x = scale(noise(r, f => hump(f, 5200, 1) + .25 * hump(f, 1400, 1)), a);
  for (let k = 0; k < 900; k++)
    ring(x, BED_RATE, r() * (LONG / BED_RATE - .05), 1500 + r() * 3800, .010 + r() * .02, a * (.4 + r() ** 4 * 5), r() * TAU);
  return x;
});

// A grate in the street: it blows, stops, and blows again.
const steam = (r, a) => pair(() => scale(swell(noise(r, f => hump(f, 3800, .8) + .3 * hump(f, 1500, .7)), r, 3, .7), a));

const BEDS = {
  samarkand: r => mix(city(r, .35), leaves(r, .22, 1900), people(r, .34)),
  paris: r => mix(city(r, .6), leaves(r, .26), people(r, .22)),
  dubai: r => mix(city(r, .5), fans(r, .30), gale(r, .30)),
  tokyo: r => mix(city(r, .45), rain(r, .28), neon(r, .24)),
  newyork: r => mix(city(r, 1), steam(r, .34), fans(r, .16)),
  alps: r => mix(leaves(r, .34, 1100), gale(r, .30), pair(() => scale(swell(noise(r, f => hump(f, 2300, .9) + .6 * hump(f, 900, .5)), r, 260, .4), .07))),
  monument: r => mix(gale(r, .50), insects(r, 9, 4100, 5200, .42, .16, .5)),
  rio: r => mix(surf(r, .9), city(r, .16), insects(r, 5, 4600, 6200, .13, 1.6, 1.4)),
};
// Talk of many people, too far to make out a word.
function people(r, a) {
  const out = pair(() => new Float32Array(LONG));
  for (let v = 0; v < 12; v++)
    voice(out, BED_RATE, r, { f0: 95 + r() * 130, sec: LONG / BED_RATE, from: 0, rise: .12, beat: 3.4 + r() * 1.6, amp: 1, pan: r() });
  return out.map(x => scale(x, a / level(x)));
}

// All places are equally quiet to the ear, which hardly notices the deep part.
export function bed(name) {
  const out = BEDS[name](seeded(name.length * 77 + name.charCodeAt(1)));
  const heard = Math.max(...out.map(x => level(filter(x.slice(), BED_RATE, 'high', 450, .5, 0, true))));
  return out.map(x => scale(x, .055 / heard));
}

// One throat: pulses of the vocal cords through three resonances that wander between vowels.
const VOWELS = [[730, 1150, 2500], [560, 1750, 2500], [420, 900, 2400], [320, 2200, 3000], [650, 1000, 2600]];
function voice(out, rate, r, { f0, sec, from, rise, beat, amp, pan, open = 0 }) {
  const n = Math.min(out[0].length - Math.round(from * rate), Math.round(sec * rate)), s = Math.round(from * rate), F = [0, 1, 2].map(() => new Biquad(rate, 'band', 800, 7));
  const g = drift(n, sec * 1.3, r), say = drift(n, sec * beat, r), size = .92 + r() * .2;
  let a = 0, V = VOWELS[r() * 5 | 0], W = V, k = 1;
  for (let i = 0; i < n; i++) {
    if (i % 64 === 0) {
      k += 64 / rate * beat;
      if (k > 1) {
        k = 0;
        V = W;
        W = open && r() < open ? VOWELS[0] : VOWELS[r() * 5 | 0];
      }
      for (let j = 0; j < 3; j++)
        F[j].set(rate, 'band', lerp(V[j], W[j], Math.min(1, k * 3)) * size, 6 + j * 3);
    }
    const f = f0 * 2 ** (g[i] * rise);
    a += f / rate;
    const pulse = a >= 1 ? 1 : 0;
    if (pulse)
      a -= 1;
    const x = pulse * 9 + (r() - .5) * .22, e = amp * (open ? Math.min(1, i / (rate * .12), (n - i) / (rate * .4)) : clamp(.35 + say[i], 0, 1.3));
    const y = (F[0].run(x) + F[1].run(x) * .7 + F[2].run(x) * .4) * e;
    out[0][s + i] += y * Math.cos(pan * Math.PI / 2);
    out[1][s + i] += y * Math.sin(pan * Math.PI / 2);
  }
}

// People behind the barrier. loud: they shout, clap and whistle; otherwise they talk and wait.
export function crowd(loud) {
  const r = seeded(loud ? 811 : 809), rate = BED_RATE, n = 1 << 17, sec = n / rate;
  const wide = pair(() => new Float32Array(n + rate)), out = pair(() => new Float32Array(n));
  for (let v = 0; v < (loud ? 74 : 22); v++) {
    if (loud) {
      const long = .5 + r() * 1.6;
      voice(wide, rate, r, { f0: 190 + r() ** 1.5 * 330, sec: long, from: r() * (sec - .1), rise: .22, beat: 2, amp: .3 + r() ** 2, pan: r(), open: .7 });
    }
    else
      voice(wide, rate, r, { f0: 100 + r() * 140, sec, from: 0, rise: .14, beat: 3.6 + r() * 1.6, amp: .4 + r() * .6, pan: r() });
  }
  if (loud) {
    for (let k = 0; k < 7; k++) {
      const at = r() * (sec - 1), f = 1900 + r() * 1300, m = Math.round((.25 + r() * .5) * rate), p = r(), up = r() < .5 ? .25 : -.2;
      let a = 0;
      for (let i = 0; i < m; i++) {
        a += TAU * f * (1 + up * Math.sin(Math.PI * i / m)) / rate;
        const v = Math.sin(a) * Math.sin(Math.PI * i / m) * .16;
        wide[0][Math.round(at * rate) + i] += v * p;
        wide[1][Math.round(at * rate) + i] += v * (1 - p);
      }
    }
    for (let k = 0; k < 1500; k++) {
      const at = r() * sec, side = r() < .5 ? 0 : 1;
      ring(wide[side], rate, at, 900 + r() * 1500, .012 + r() * .012, .10 * r(), r() * TAU);
    }
  }
  wide.forEach((x, k) => {
    // The tail runs on at the start, so the loop closes.
    for (let i = 0; i < x.length; i++)
      out[k][i % n] += x[i];
    const roar = haze(rate, 17, f => (hump(f, 620, 1) + .6 * hump(f, 1500, .8)) / Math.sqrt(f), r);
    swell(roar, r, 14, .25);
    add(out[k], roar, 0, level(out[k]) * (loud ? .75 : .35));
    filter(out[k], rate, 'high', 170, .7, 0, true);
    scale(out[k], .16 / level(out[k]));
  });
  return out;
}

// A whistle that follows points [seconds, Hz, level].
function sing(x, rate, P, amp, rough = 0, r = null) {
  let a = 0;
  for (let k = 0; k < P.length - 1; k++) {
    const [t0, f0, g0] = P[k], [t1, f1, g1] = P[k + 1], s = Math.round(t0 * rate), m = Math.round(t1 * rate) - s;
    for (let i = 0; i < m && s + i < x.length; i++) {
      const u = i / m;
      a += TAU * f0 * (f1 / f0) ** u / rate * (rough ? 1 + (r() - .5) * rough : 1);
      x[s + i] += (Math.sin(a) + .18 * Math.sin(2 * a)) * lerp(g0, g1, u) * amp;
    }
  }
}

const CALLS = {
  // Small birds of a city: a handful of dry chirps.
  sparrow: (x, rate, r) => {
    let t = .02;
    for (let k = 0; k < 3 + r() * 4; k++) {
      const f = 3400 + r() * 1300;
      sing(x, rate, [[t, f, 0], [t + .012, f * 1.35, 1], [t + .045, f * .82, .7], [t + .06, f * .8, 0]], .5 + r() * .5);
      t += .11 + r() * .16;
    }
  },
  swift: (x, rate, r) => {
    const f = 5200 + r() * 900;
    for (let k = 0; k < 17; k++)
      sing(x, rate, [[.03 + k * .033, f * (1 - k * .008), 0], [.04 + k * .033, f * (1.05 - k * .008), Math.sin(Math.PI * k / 17)], [.062 + k * .033, f * (.96 - k * .008), 0]], .8);
  },
  dove: (x, rate, r) => {
    const f = 470 + r() * 60;
    for (const [at, len, k] of [[.05, .22, .7], [.36, .42, 1], [.86, .26, .6]])
      sing(x, rate, [[at, f * .92, 0], [at + len * .3, f * 1.06, k], [at + len * .7, f, k], [at + len, f * .9, 0]], .9);
  },
  finch: (x, rate, r) => {
    let t = .03;
    for (let k = 0; k < 9 + r() * 6; k++) {
      const f = 2500 + r() * 2600, len = .035 + r() * .09;
      sing(x, rate, [[t, f, 0], [t + len * .3, f * (.8 + r() * .5), 1], [t + len, f * (.7 + r() * .6), 0]], .4 + r() * .6);
      t += len + .02 + r() * .05;
    }
  },
  parrot: (x, rate, r) => {
    for (let k = 0, t = .02; k < 3 + r() * 3; k++) {
      const f = 1500 + r() * 700;
      sing(x, rate, [[t, f, 0], [t + .03, f * 1.5, 1], [t + .14, f * 1.05, .8], [t + .18, f, 0]], .8, 1.1, r);
      t += .24 + r() * .12;
    }
  },
  hawk: (x, rate, r) => {
    const f = 2700 + r() * 250;
    sing(x, rate, [[.03, f * .8, 0], [.13, f * 1.12, 1], [.55, f * .95, .8], [1.25, f * .62, 0]], .8, .35, r);
  },
  // Cows on the slope wear bells of beaten iron.
  bell: (x, rate, r) => {
    const f = 560 + r() * 420;
    for (let k = 0, t = .01; k < 5; k++) {
      for (const [q, a] of [[1, 1], [1.41, .6], [2.03, .55], [2.74, .4], [3.6, .3], [5.1, .2]])
        ring(x, rate, t, f * q * (1 + bell(r) * .002), .42 / q ** .5, a * (.4 + r() * .6), r() * 6);
      t += .16 + r() * .34;
    }
  },
  drip: (x, rate, r) => {
    for (let k = 0, t = .01; k < 1 + r() * 3; k++) {
      const f = 900 + r() * 1300;
      sing(x, rate, [[t, f, .9], [t + .014, f * 1.25, .6], [t + .06, f * 1.7, 0]], .8);
      t += .09 + r() * .3;
    }
  },
  // Two streets away somebody loses patience.
  honk: (x, rate, r) => {
    const f = 350 + r() * 90;
    for (let k = 0, t = .02; k < 1 + r() * 2.4; k++) {
      const len = .16 + r() * .35;
      for (const [q, a] of [[1, 1], [1.26, .9], [2, .6], [2.52, .5], [3, .45], [3.78, .3], [5, .2]])
        sing(x, rate, [[t, f * q, 0], [t + .02, f * q, a], [t + len, f * q, a], [t + len + .05, f * q * .995, 0]], .4);
      t += len + .14 + r() * .1;
    }
    filter(x, rate, 'low', 1100, .7);
  },
  train: (x, rate, r) => {
    for (let k = 0; k < 9; k++)
      for (const at of [0, .10])
        for (const [f, t, a] of [[72, .2, 1], [138, .14, .7], [310, .06, .35], [620, .03, .15]])
          ring(x, rate, .1 + k * .42 + at, f * (1 + bell(r) * .03), t, a * Math.sin(Math.PI * (k + .7) / 9.5) * (at ? .8 : 1), r() * 6);
  },
};
// Which calls belong where, and how many seconds lie between two of them.
export const HOMES = {
  samarkand: { echo: 'street', calls: ['sparrow', 'dove', 'swift'], gap: 2.6 },
  paris: { echo: 'street', calls: ['sparrow', 'dove', 'sparrow'], gap: 3 },
  dubai: { echo: 'avenue', calls: ['dove'], gap: 9 },
  tokyo: { echo: 'night', calls: ['drip', 'drip', 'train'], gap: 1.8 },
  newyork: { echo: 'street', calls: ['honk', 'train', 'sparrow'], gap: 5 },
  alps: { echo: 'valley', calls: ['finch', 'bell', 'finch', 'bell'], gap: 2.4 },
  monument: { echo: 'desert', calls: ['hawk'], gap: 11 },
  rio: { echo: 'avenue', calls: ['parrot', 'finch', 'parrot'], gap: 4 },
};
const LAST = { hawk: 1.4, bell: 2.3, train: 4.2, honk: 1.3, dove: 1.2, parrot: 1.6, finch: 2 };
export function call(name, k) {
  const r = seeded(name.length * 53 + name.charCodeAt(0) * 7 + k * 101), x = new Float32Array(Math.round((LAST[name] || 1) * BED_RATE));
  CALLS[name](x, BED_RATE, r);
  return [fade(scale(x, .7 / peak(x)), 8, 400)];
}
