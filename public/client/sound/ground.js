// What the wheels and the air make: endless loops of tyres, surfaces, wind and scraping. A loop is made for one speed; audio.js turns it faster or slower.
import { TAU, add, bell, drift, filter, haze, level, ring, scale, seeded } from './dsp.js';

// Amplitude of a hump around f, `w` octaves wide on each side.
const hump = (f, at, w) => Math.exp(-((Math.log2(f / at) / w) ** 2));
const two = (rate, bits, shape, r) => [haze(rate, bits, shape, r), haze(rate, bits, shape, r)];
const loud = (ch, k = .2) => {
  const m = k / Math.sqrt(ch.reduce((s, c) => s + level(c) ** 2, 0) / ch.length);
  ch.forEach(c => scale(c, m));
  return ch;
};

// A row of dying knocks laid around a loop, so that the last ones ring on at its start.
function knocks(n, list, make) {
  const x = new Float32Array(n);
  for (const [at, k, kind] of list) {
    const g = make(kind), s = (Math.round(at) + n) % n;
    for (let i = 0; i < g.length; i++)
      x[(s + i) % n] += g[i] * k;
  }
  return x;
}

// Something that sticks and slips on the road: a spring, a mass and a friction that falls with speed. It starts to sing by itself, and the grain of
// the road keeps its note from standing still. bent: how far the wave is from a pure tone.
function squeal(rate, n, note, r, { wander, grain, rough, bent = .5 }) {
  const x = new Float32Array(n), warm = Math.round(rate * .5), h = 1 / rate;
  const slow = drift(n, Math.round(n / rate * 3.2), r), fast = drift(n, Math.round(n / rate * 26), r);
  const dust = haze(rate, Math.log2(n), f => hump(f, 1900, 1.5), r);
  let at = 0, v = 0;
  for (let t = -warm; t < n; t++) {
    const i = (t + n) % n, w = TAU * note * (1 + wander * slow[i] + wander * .25 * fast[i]), slip = 1 - v;
    const press = 1 + grain * dust[i] + rough * fast[i], hold = (.55 + .75 * Math.exp(-Math.abs(slip) / .35)) * Math.tanh(slip * 9);
    v += (press * hold * .9 - at - .035 * v) * w * h;
    at += v * h * w;
    if (t >= 0)
      x[i] = v;
  }
  scale(x, 1 / level(x));
  for (let i = 0; i < n; i++)
    x[i] += bent * (x[i] * x[i] - 1) * .7 + bent * .35 * x[i] ** 3;
  return filter(x, rate, 'high', note * .7, .7, 0, true);
}

export const GROUND = {
  // Tyres on asphalt: a broad roar with its middle near 900 Hz and the rumble of the body under it.
  asphalt: (rate, r) => {
    const ch = two(rate, 17, f => (hump(f, 880, 1.15) + .55 * hump(f, 190, .9) + .5 * hump(f, 70, .6) + .10 * hump(f, 3800, 1.1)) / Math.sqrt(f), r);
    ch.forEach(c => {
      const g = drift(c.length, 40, r);
      for (let i = 0; i < c.length; i++)
        c[i] *= 1 + g[i] * .16;
    });
    return loud(ch);
  },
  // Water thrown up by the wheels.
  wet: (rate, r) => {
    const ch = two(rate, 17, f => (hump(f, 5200, 1.05) + .5 * hump(f, 1900, .8)) / Math.sqrt(f), r);
    ch.forEach(c => {
      const g = drift(c.length, 60, r), q = drift(c.length, 500, r);
      for (let i = 0; i < c.length; i++)
        c[i] *= Math.max(.1, 1 + g[i] * .22 + q[i] * .20);
    });
    return loud(ch);
  },
  // Stones or slabs passing under the wheels at 30 m/s, one every 12 cm: played at the speed of the car.
  blocks: (rate, r) => {
    const n = 1 << 16, step = rate * .12 / 30;
    const make = () => {
      const list = [];
      for (let at = 0; at < n - step * .5; at += step * (1 + bell(r) * .07))
        list.push([at, .5 + r() * .9, r() * 4 | 0]);
      const G = Array.from({ length: 4 }, () => {
        const g = new Float32Array(Math.round(rate * .045));
        for (const [f, t, a] of [[95, .06, 1], [170, .05, .8], [310, .04, .8], [560, .025, .55], [930, .015, .4], [1700, .008, .22]])
          ring(g, rate, 0, f * (1 + bell(r) * .09), t, a, r() * .6);
        return g;
      });
      return knocks(n, list, k => G[k]);
    };
    return loud([make(), make()]);
  },
  // Painted kerbs and milled strips: even ribs, one every 32 cm at 30 m/s. Its hum follows the speed.
  ribs: (rate, r) => {
    const per = Math.round(rate * .32 / 30), n = per * 128, hit = new Float32Array(Math.round(rate * .03));
    for (const [f, t, a] of [[88, .05, 1], [142, .045, .9], [265, .03, .7], [480, .02, .6], [820, .012, .45], [1500, .007, .3], [2600, .004, .15]])
      ring(hit, rate, 0, f, t, a, .3);
    const make = () => knocks(n, Array.from({ length: 128 }, (_, i) => [i * per + bell(r) * per * .02, 1 + bell(r) * .12]), () => hit);
    return loud([make(), make()]);
  },
  // Gravel: stones that hit the floor of the car over the crunch of loose ground.
  gravel: (rate, r) => {
    const n = 1 << 17, make = () => {
      const x = haze(rate, 17, f => (hump(f, 420, 1.2) + .8 * hump(f, 1700, .9) + .35 * hump(f, 4600, .8)) / Math.sqrt(f), r);
      const g = drift(n, 420, r), s = drift(n, 60, r);
      for (let i = 0; i < n; i++)
        x[i] *= Math.max(.05, .7 + g[i] * .45 + s[i] * .25) * .20;
      const G = Array.from({ length: 14 }, () => {
        const h = new Float32Array(Math.round(rate * .05)), f = 260 * 2 ** (r() * 3.6);
        for (let k = 0; k < 4; k++)
          ring(h, rate, 0, f * (1 + k * (.5 + r() * .5)), .012 + r() * .03, .8 / (k + 1), r() * 6);
        return h;
      });
      const list = Array.from({ length: Math.round(n / rate * 210) }, () => [r() * n, .12 + r() ** 5 * 1.7, r() * 14 | 0]);
      return add(x, knocks(n, list, k => G[k]), 0, .55);
    };
    return loud([make(), make()]);
  },
  // Turf: dull thuds and the swish of blades.
  grass: (rate, r) => {
    const n = 1 << 17, make = () => {
      const x = haze(rate, 17, f => (hump(f, 130, 1.0) + .30 * hump(f, 2600, 1.0) + .25 * hump(f, 600, 1)) / Math.sqrt(f), r);
      const g = drift(n, 90, r), q = drift(n, 700, r);
      for (let i = 0; i < n; i++)
        x[i] *= Math.max(.1, 1 + g[i] * .35 + q[i] * .3);
      return x;
    };
    return loud([make(), make()]);
  },
  sand: (rate, r) => {
    const n = 1 << 17, make = () => {
      const x = haze(rate, 17, f => (.8 * hump(f, 90, .9) + hump(f, 3200, 1.3) + .4 * hump(f, 700, 1)) / Math.sqrt(f), r), g = drift(n, 120, r);
      for (let i = 0; i < n; i++)
        x[i] *= Math.max(.1, 1 + g[i] * .3);
      return x;
    };
    return loud([make(), make()]);
  },
  // Air around the car.
  wind: (rate, r) => {
    const n = 1 << 17, make = () => {
      const x = haze(rate, 17, f => (hump(f, 170, 1.3) + .55 * hump(f, 620, 1.1) + .14 * hump(f, 2600, 1.2)) / Math.sqrt(f), r);
      const g = drift(n, 14, r), q = drift(n, 80, r);
      for (let i = 0; i < n; i++)
        x[i] *= Math.max(.2, 1 + g[i] * .24 + q[i] * .10);
      return x;
    };
    return loud([make(), make()]);
  },
  // The edge of grip: rubber that scrubs over the road, with a thin voice in it.
  scrub: (rate, r) => {
    const n = 1 << 17, x = haze(rate, 17, f => (hump(f, 640, .75) + .5 * hump(f, 1500, .7) + .12 * hump(f, 4200, .8)) / Math.sqrt(f), r);
    const g = drift(n, 110, r), s = squeal(rate, n, 1080, r, { wander: .045, grain: .8, rough: .5 });
    scale(s, .55 / level(s));
    for (let i = 0; i < n; i++)
      x[i] = x[i] * Math.max(.1, 1 + g[i] * .4) + s[i] * Math.max(0, .5 + g[(i * 3) % n] * .9);
    return loud([x]);
  },
  // Tyres that slide: three voices, because no two tyres carry the same load.
  slide: (rate, r) => {
    const n = 1 << 17, out = [new Float32Array(n), new Float32Array(n)];
    for (const [note, a, pan] of [[655, 1, .32], [768, .85, .70], [905, .5, .5]]) {
      const s = squeal(rate, n, note, r, { wander: .06, grain: .5, rough: .4, bent: .9 }), g = drift(n, 24, r);
      const k = a / level(s);
      for (let i = 0; i < n; i++) {
        const v = s[i] * k * Math.max(.05, 1 + g[i] * .5);
        out[0][i] += v * Math.cos(pan * Math.PI / 2);
        out[1][i] += v * Math.sin(pan * Math.PI / 2);
      }
    }
    for (const o of out) {
      const x = haze(rate, 17, f => (hump(f, 700, 1.0) + .7 * hump(f, 1800, 1.0) + .2 * hump(f, 5000, .8)) / Math.sqrt(f), r), g = drift(n, 150, r);
      for (let i = 0; i < n; i++)
        o[i] += x[i] * .30 * Math.max(.1, 1 + g[i] * .45);
      filter(o, rate, 'high', 260, .7, 0, true);
      filter(o, rate, 'air', 5200, .7, -7, true);
    }
    return loud(out);
  },
  // Metal dragged along stone.
  scrape: (rate, r) => {
    const n = 1 << 17, out = [0, 1].map(() => {
      const x = haze(rate, 17, f => (hump(f, 2300, 1.2) + .55 * hump(f, 640, .8) + .5 * hump(f, 110, .7)) / Math.sqrt(f), r);
      const g = drift(n, 260, r), s = drift(n, 30, r);
      for (let i = 0; i < n; i++)
        x[i] *= Math.max(.04, .9 + g[i] * .55 + s[i] * .35);
      for (const f of [1130, 1720, 2540, 3380, 4710]) {
        const y = squeal(rate, n, f, r, { wander: .012, grain: 1.3, rough: .9, bent: .2 }), e = drift(n, 34, r), k = .30 / level(y);
        for (let i = 0; i < n; i++)
          x[i] += y[i] * k * Math.max(0, e[i] - .35);
      }
      return x;
    });
    return loud(out);
  },
};

export const ground = (name, rate) => GROUND[name](rate, seeded([...name].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7)));
