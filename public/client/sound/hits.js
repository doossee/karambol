// Everything that happens once: billiard balls, crashes, blasts, parts of the car, and the loops of the weapons.
// Family sound of the game: two hard balls touch for a fifth of a millisecond, and a wooden table answers.
import { Biquad, TAU, add, bell, clamp, drift, fade, haze, level, lerp, peak, ring, scale, seeded } from './dsp.js';

const blank = (rate, sec) => new Float32Array(Math.round(rate * sec));
const hump = (f, at, w) => Math.exp(-((Math.log2(f / at) / w) ** 2));

// A line through points [time, value]; between them it runs straight, or evenly in octaves when `log`.
function line(P, t, log) {
  let i = 0;
  while (i < P.length - 2 && t > P[i + 1][0])
    i++;
  const [a, x] = P[i], [b, y] = P[i + 1], k = clamp((t - a) / (b - a || 1), 0, 1);
  return log ? x * (y / x) ** k : x + (y - x) * k;
}

// Noise through a filter that moves. env: level over time, f: Hz over time.
function gust(to, rate, r, at, env, f, amp = 1, q = .8, kind = 'band') {
  const F = new Biquad(rate, kind, f[0][1], q), s = Math.round(at * rate), n = Math.min(to.length - s, Math.round(env[env.length - 1][0] * rate));
  for (let i = 0; i < n; i++) {
    if (i % 32 === 0)
      F.set(rate, kind, line(f, i / rate, true), q);
    to[s + i] += F.run(r() * 2 - 1) * line(env, i / rate) * amp;
  }
}

// A heavy body that gives way: its note falls from f0 to f1 while it dies in t seconds.
function thud(to, rate, at, f0, f1, t, amp, soft = .002) {
  const s = Math.round(at * rate), n = Math.min(to.length - s, Math.round(t * rate));
  let a = 0;
  for (let i = 0; i < n; i++) {
    const u = i / rate;
    a += TAU * (f1 + (f0 - f1) * Math.exp(-u / (t * .16))) / rate;
    to[s + i] += Math.sin(a) * Math.exp(-6.2 * u / t) * (1 - Math.exp(-u / soft)) * amp;
  }
}

// Two balls meet. size 1 is a ball on a table, 3 is one that wrecks a car.
function click(to, rate, at, amp, size = 1) {
  const s = Math.round(at * rate), b = 345 / (.0286 * size), touch = .00021 * size, n = Math.min(to.length - s, Math.round(rate * .012 * size));
  for (const [late, side] of [[0, 1], [.00016 * size, -.75]]) {
    let u = 0, v = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate - late, push = t > 0 && t < touch ? Math.sin(Math.PI * t / touch) ** 1.5 : 0;
      // The air around a ball that is struck: a wave as wide as the ball, which dies at once.
      const e = push - 2 * v - 2 * u;
      v += e * b / rate;
      u += v * b / rate;
      to[s + i] += (e + v) * side * amp;
    }
  }
}

// The click with the table under it and the room around it.
function ball(to, rate, r, at, amp, size = 1, wood = .5) {
  click(to, rate, at, amp, size);
  for (let k = 0; k < 7; k++)
    click(to, rate, at + .004 + r() * .038, amp * .16 * (1 - k / 9) * (r() < .5 ? -1 : 1), size * 1.5);
  ring(to, rate, at, 236 / size ** .5 * (1 + bell(r) * .04), .055, amp * wood * .30);
  ring(to, rate, at, 412 / size ** .5 * (1 + bell(r) * .04), .035, amp * wood * .24, 1);
  thud(to, rate, at, 150 / size ** .5, 88 / size ** .5, .09 * size ** .5, amp * wood * .30);
}

// Sheet metal: many partials with no order between them.
function panel(to, rate, r, at, n, lo, hi, t, amp, tilt = .5) {
  for (let k = 0; k < n; k++) {
    const f = lo * (hi / lo) ** r();
    ring(to, rate, at + r() * .004, f, t * (lo / f) ** .45 * (.4 + r()), amp * (lo / f) ** tilt * (.25 + r()) / Math.sqrt(n), r() * TAU);
  }
}

// Metal and plastic that fold: a crowd of small cracks that gets thinner.
function crumple(to, rate, r, at, sec, n, amp, lo = 380, hi = 5200) {
  for (let k = 0; k < n; k++) {
    const t = -Math.log(1 - r() * .985) * sec / 4.2, f = lo * (hi / lo) ** r(), a = amp * r() ** 1.8 * Math.exp(-1.6 * t / sec);
    for (let p = 0; p < 3; p++)
      ring(to, rate, at + t, f * (1 + p * (.4 + r())), .008 + r() ** 2 * .05, a / (p + 1), r() * TAU);
  }
}

function glass(to, rate, r, at, sec, n, amp) {
  for (let k = 0; k < n; k++) {
    const first = k < n * .4, t = first ? r() ** 2 * .06 : .12 + r() * sec, f = 2300 * 2 ** (r() * 2.1);
    const a = amp * r() ** 2 * (first ? 1 : .55 * Math.exp(-1.8 * t / sec));
    for (let p = 0; p < 3; p++)
      ring(to, rate, at + t, f * (1 + p * (.3 + r() * .5)), .025 + r() * .11, a / (p + 1.4), r() * TAU);
  }
}

// Parts that jump over the road: every piece keeps its voice, hits softer and sooner each time.
function pieces(to, rate, r, at, sec, n, amp) {
  for (let k = 0; k < n; k++) {
    const heavy = r(), f = lerp(2600, 420, heavy) * (.7 + r() * .6), modes = Array.from({ length: 5 }, (_, i) => f * (1 + i * (.45 + r() * .5)));
    let t = r() * sec * .45, gap = .09 + r() * .17, v = .35 + r() * .65;
    while (t < sec && v > .05) {
      modes.forEach((q, i) => ring(to, rate, at + t, q, lerp(.03, .10, heavy) * (.6 + r() * .6), amp * v * (.4 + r() * .6) / (i + 1.5), r() * TAU));
      t += gap * (.8 + r() * .4);
      gap *= .60 + r() * .2;
      v *= .55 + r() * .2;
    }
  }
}

// Fuel that goes up: a wall of pressure, a body of hot noise that sinks, a long roll after it.
function blast(to, rate, r, at, size, amp) {
  const s = Math.round(at * rate), n = Math.min(to.length - s, Math.round(rate * .08 * size)), T = .0042 * size;
  for (let i = 0; i < n; i++) {
    const t = i / rate / T;
    to[s + i] += amp * 1.5 * (1 - t) * Math.exp(-t) * Math.min(1, i / 4);
  }
  const fall = [[0, 1], [.02, .85], [.10 * size, .42], [.45 * size, .13], [1.3 * size, 0]];
  gust(to, rate, r, at, fall, [[0, 7000], [.06, 3200], [.35 * size, 620], [1.3 * size, 130]], amp * 1.9, .6, 'low');
  thud(to, rate, at + .002, 92 / size ** .4, 31, 1.05 * size, amp * .85);
  gust(to, rate, r, at + .05, [[0, 0], [.12, .8], [.5 * size, .5], [2.2 * size, 0]], [[0, 190], [2.2 * size, 60]], amp * 1.3, .7, 'low');
}

const drive = (x, k) => {
  for (let i = 0; i < x.length; i++)
    x[i] = Math.tanh(x[i] * k);
  return x;
};
// Quiet ends and a known peak.
const done = (ch, top = .9) => {
  const k = top / Math.max(...ch.map(peak));
  return ch.map(x => fade(scale(x, k), 4, Math.round(x.length * .12)));
};
const pair = (rate, sec, make) => [0, 1].map(() => {
  const x = blank(rate, sec);
  make(x);
  return x;
});

// How a car takes a blow. hard: 0 a touch, 1 a blow that folds it.
function crash(rate, r, hard) {
  const sec = lerp(.35, 1.9, hard), low = lerp(118, 70, hard), at = .001;
  const x = pair(rate, sec, y => {
    panel(y, rate, r, at, 26 + hard * 40 | 0, lerp(190, 105, hard), lerp(1500, 3600, hard), lerp(.06, .26, hard), .75 + hard * .45, .4);
    crumple(y, rate, r, at, lerp(.06, .60, hard), 24 + hard * 230 | 0, .16 + hard * .20, lerp(260, 380, hard), lerp(2600, 5600, hard));
    if (hard > .5) {
      glass(y, rate, r, at + .02, .75, 34, .13);
      pieces(y, rate, r, at + .12, 1.35, 7, .11);
    }
  });
  const body = blank(rate, sec);
  thud(body, rate, at, low * 1.7, low * .62, lerp(.10, .30, hard), .45 + hard * .40);
  gust(body, rate, r, at, [[0, 1], [.012 + hard * .02, .5], [.06 + hard * .10, 0]], [[0, lerp(1600, 4200, hard)], [.16, 300]], .5 + hard * .9, .6, 'low');
  return done(x.map(y => drive(add(y, body), 1.1 + hard * 1.1)));
}

export const HITS = {
  // The weapons leave the car.
  bitok: { n: 2, make: (rate, r) => done(pair(rate, .62, x => {
    ball(x, rate, r, .001, 1.9, 2.6, .9);
    thud(x, rate, .002, 170, 62, .20, .75);
    gust(x, rate, r, .004, [[0, 0], [.012, 1], [.05, .5], [.14, 0]], [[0, 2600], [.14, 900]], 1.6, .8);
    gust(x, rate, r, .008, [[0, 0], [.03, 1], [.12, .55], [.58, 0]], [[0, 1900], [.10, 1300], [.58, 260]], 1.3, 1.1);
    drive(x, 1.3);
  })) },
  duplet: { n: 3, make: (rate, r) => done(pair(rate, .40, x => {
    ball(x, rate, r, .001, 1.8, 1.7, .8);
    thud(x, rate, .002, 210, 90, .11, .55);
    gust(x, rate, r, .003, [[0, 0], [.010, 1], [.04, .4], [.10, 0]], [[0, 3400], [.10, 1200]], 1.5, .8);
    gust(x, rate, r, .004, [[0, 0], [.018, 1], [.07, .5], [.36, 0]], [[0, 2600], [.36, 520]], 1.0, 1.2);
    drive(x, 1.3);
  })) },
  razboy: { n: 1, make: (rate, r) => done(pair(rate, 2.4, x => {
    ball(x, rate, r, .001, 1.6, 2.4, 1);
    for (let k = 0; k < 18; k++)
      ball(x, rate, r, .018 + r() ** 1.7 * .22, .85 * (1 - k / 26), 1.2 + r() * .9, .4);
    thud(x, rate, .02, 128, 29, 1.7, 1.35, .006);
    gust(x, rate, r, .012, [[0, 0], [.02, 1], [.10, .75], [.45, .28], [1.7, 0]], [[0, 6000], [.12, 2100], [.7, 380], [1.7, 90]], 2.2, .7, 'low');
    drive(x, 1.15);
  })) },
  magnit: { n: 1, make: (rate, r) => done(pair(rate, .75, x => {
    panel(x, rate, r, .001, 12, 420, 2600, .05, .9);
    const F = new Biquad(rate, 'band', 900, 1.6);
    let a = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / rate, f = 52 + 150 * Math.min(1, t / .5) ** 1.5, e = Math.min(1, t / .05) * Math.exp(-Math.max(0, t - .35) / .13);
      a = (a + f / rate) % 1;
      if (i % 32 === 0)
        F.set(rate, 'band', 500 + 1900 * Math.min(1, t / .5), 1.6);
      const spark = r() < .012 * e ? (r() * 2 - 1) * 5 : 0;
      x[i] += (Math.tanh((a < .5 ? a : a - 1) * 5) * .22 + F.run((a < .08 ? 1 : 0) + spark) * 1.5) * e;
    }
  })) },
  luza: { n: 1, make: (rate, r) => done(pair(rate, .7, x => {
    gust(x, rate, r, 0, [[0, 0], [.05, .5], [.12, 0]], [[0, 700], [.12, 2400]], .9, 1);
    thud(x, rate, .11, 140, 58, .22, .8);
    panel(x, rate, r, .11, 26, 420, 3600, .20, 1.7, .25);
    ball(x, rate, r, .115, 1.2, 2, .7);
    panel(x, rate, r, .23, 12, 360, 2400, .10, .35);
    panel(x, rate, r, .30, 8, 380, 2400, .07, .2);
  })) },
  ryvok: { n: 1, make: (rate, r) => done(pair(rate, 1.3, x => {
    ball(x, rate, r, .001, .7, 1.8, .6);
    gust(x, rate, r, .004, [[0, 0], [.03, 1], [.25, .8], [1.25, 0]], [[0, 500], [.12, 2300], [.5, 3000], [1.25, 700]], 1.2, .7);
    gust(x, rate, r, .004, [[0, 0], [.04, 1], [.4, .5], [1.25, 0]], [[0, 160], [1.25, 70]], 1.6, .8, 'low');
    thud(x, rate, .004, 74, 34, .8, 1.0, .012);
  })) },
  bort: { n: 1, make: (rate, r) => done(pair(rate, .9, x => {
    thud(x, rate, .001, 210, 96, .26, .7, .004);
    ring(x, rate, .01, 192, .55, .26);
    ring(x, rate, .01, 288.5, .5, .22, 1);
    for (const f of [1152, 1734, 2310, 3470])
      ring(x, rate, .02, f * (1 + bell(r) * .003), .55, .13, r() * 6);
    gust(x, rate, r, 0, [[0, 0], [.07, 1], [.22, .3], [.8, 0]], [[0, 300], [.10, 2100], [.8, 600]], 1.2, 1);
  })) },
  // Tools of a pit crew: a wheel gun in two bursts, the jack comes down.
  pit: { n: 1, make: (rate, r) => done(pair(rate, 1.25, x => {
    for (const [from, beats] of [[.02, 9], [.42, 7]]) {
      for (let k = 0; k < beats; k++) {
        const at = from + k * .031 * (1 + bell(r) * .03);
        panel(x, rate, r, at, 9, 640, 5200, .028, 1.3, .2);
        thud(x, rate, at, 240, 130, .03, .35);
      }
      gust(x, rate, r, from, [[0, 0], [.02, 1], [beats * .031, .8], [beats * .031 + .06, 0]], [[0, 2600], [.3, 4200]], .28, 1.4);
    }
    thud(x, rate, .86, 120, 52, .20, .8);
    panel(x, rate, r, .86, 20, 330, 2900, .16, 1.2, .3);
    gust(x, rate, r, .70, [[0, 0], [.03, 1], [.16, 0]], [[0, 5200], [.16, 3000]], .35, .8);
  })) },
  // The weapons arrive.
  boom: { n: 3, make: (rate, r) => {
    const all = blank(rate, 1.7);
    ball(all, rate, r, .001, 2.2, 3, 1);
    blast(all, rate, r, .002, .62, .8);
    return done(pair(rate, 1.7, x => {
      panel(x, rate, r, .004, 40, 130, 3000, .22, .8);
      crumple(x, rate, r, .004, .35, 90, .22);
      pieces(x, rate, r, .14, 1.3, 5, .10);
      drive(add(x, all), 1.3);
    }));
  } },
  crack: { n: 3, make: (rate, r) => done(pair(rate, .8, x => {
    ball(x, rate, r, .001, 2.4, 2, .9);
    thud(x, rate, .001, 190, 70, .16, 1.0);
    panel(x, rate, r, .003, 26, 210, 3400, .13, .8);
    crumple(x, rate, r, .003, .16, 45, .20);
    drive(x, 1.1);
  })) },
  tock: { n: 4, make: (rate, r) => done([(x => {
    ball(x, rate, r, .001, 1.6, 1.6, 1);
    thud(x, rate, .001, 150, 84, .10, .7);
    return x;
  })(blank(rate, .22))]) },
  sunk: { n: 1, make: (rate, r) => done(pair(rate, .8, x => {
    thud(x, rate, .001, 170, 60, .24, 1.1);
    for (const [at, a] of [[.03, .8], [.16, .5], [.25, .35], [.31, .22]])
      ball(x, rate, r, at, a, 1.9, 1.2);
    gust(x, rate, r, .02, [[0, 0], [.05, .7], [.6, 0]], [[0, 420], [.6, 170]], .8, .9);
  })) },
  block: { n: 2, make: (rate, r) => done(pair(rate, .6, x => {
    ball(x, rate, r, .001, 1.2, 2.2, .8);
    thud(x, rate, .001, 260, 104, .24, 1.3, .001);
    for (const f of [768, 1152, 1734, 2310])
      ring(x, rate, .002, f * (1 + bell(r) * .004), .30, .10, r() * 6);
    gust(x, rate, r, .004, [[0, 1], [.05, .3], [.25, 0]], [[0, 2400], [.25, 500]], .4, .9);
  })) },
  tap: { n: 3, make: (rate, r) => crash(rate, r, .08) },
  bump: { n: 3, make: (rate, r) => crash(rate, r, .42) },
  smash: { n: 3, make: (rate, r) => crash(rate, r, 1) },
  // A barrier: concrete answers with a dead blow and dust, a steel rail sings along its posts.
  stone: { n: 3, make: (rate, r) => done(pair(rate, 1.1, x => {
    thud(x, rate, .001, 150, 50, .22, .85);
    gust(x, rate, r, .001, [[0, 1], [.03, .5], [.28, 0]], [[0, 3800], [.28, 420]], 1.2, .6, 'low');
    panel(x, rate, r, .002, 30, 160, 2600, .12, .95, .4);
    crumple(x, rate, r, .002, .34, 110, .26, 420, 4600);
    pieces(x, rate, r, .10, .9, 6, .07);
    drive(x, 1.3);
  })) },
  steel: { n: 3, make: (rate, r) => done(pair(rate, 1.5, x => {
    thud(x, rate, .001, 160, 62, .16, .75);
    for (const f of [137, 226, 341, 489, 662, 871, 1130, 1486, 1922, 2510])
      ring(x, rate, .001 + r() * .003, f * (1 + bell(r) * .02), .95 * (137 / f) ** .4 * (.6 + r() * .6), .26 * (137 / f) ** .06, r() * 6);
    crumple(x, rate, r, .002, .26, 90, .26, 500, 5600);
    for (const at of [.075, .16, .27])
      panel(x, rate, r, at * (1 + bell(r) * .1), 9, 240, 2300, .12, .30 * (1 - at * 2));
    drive(x, 1.1);
  })) },
  wreck: { n: 2, make: (rate, r) => {
    const all = blank(rate, 3.6);
    blast(all, rate, r, .001, 1.15, 1.25);
    blast(all, rate, r, .21 + r() * .05, .7, .45);
    return done(pair(rate, 3.6, x => {
      panel(x, rate, r, .002, 60, 95, 3400, .35, .7);
      crumple(x, rate, r, .002, .8, 220, .34);
      glass(x, rate, r, .03, 1.1, 46, .12);
      pieces(x, rate, r, .28, 3.0, 15, .16);
      drive(add(x, all), 1.5);
    }));
  } },
  // Hands and eyes of the driver: dry, short, from the same table.
  pick: { n: 2, make: (rate, r) => done([(x => {
    ball(x, rate, r, .001, 1, 1.25, .9);
    ball(x, rate, r, .062, .55, 1.05, .6);
    ball(x, rate, r, .098, .25, 1, .4);
    return x;
  })(blank(rate, .26))]) },
  next: { n: 2, make: (rate, r) => done([(x => {
    gust(x, rate, r, 0, [[0, 0], [.02, 1], [.05, 0]], [[0, 700], [.05, 1300]], .30, 1.2);
    ball(x, rate, r, .034, 1, .95, .5);
    return x;
  })(blank(rate, .14))]) },
  drop: { n: 2, make: (rate, r) => done([(x => {
    for (const [at, a] of [[.001, 1], [.185, .55], [.305, .32], [.385, .19], [.440, .11]])
      ball(x, rate, r, at, a, 1.35, .35);
    return x;
  })(blank(rate, .56))]) },
  mark: { n: 2, make: (rate, r) => done([(x => {
    ball(x, rate, r, .001, 1, 1.15, .4);
    ball(x, rate, r, .052, 1.1, 1.9, 1);
    thud(x, rate, .052, 130, 60, .16, .45);
    return x;
  })(blank(rate, .32))]) },
  // The lamps of the start: a relay and a drum far below; the last one opens the race.
  beep: { n: 1, make: (rate, r) => done(pair(rate, .9, x => {
    panel(x, rate, r, .001, 8, 900, 4200, .022, 1.5, .2);
    thud(x, rate, .002, 118, 73.4, .62, .8, .003);
    ring(x, rate, .002, 146.8, .5, .30);
    ring(x, rate, .002, 293.7, .34, .30, .4);
    ring(x, rate, .002, 587.3, .26, .30, .4);
    ring(x, rate, .002, 1174.7, .16, .16, 1);
    gust(x, rate, r, .002, [[0, 1], [.03, .3], [.18, 0]], [[0, 1800], [.18, 300]], .6, .7, 'low');
  })) },
  go: { n: 1, make: (rate, r) => done(pair(rate, 2.2, x => {
    panel(x, rate, r, .001, 10, 900, 4600, .03, 1.8, .2);
    thud(x, rate, .002, 190, 36.7, 1.5, 1, .003);
    for (const [f, a] of [[146.8, .26], [220, .22], [293.7, .24], [440, .24], [587.3, .26], [880, .16], [1174.7, .12]])
      ring(x, rate, .002, f * (1 + bell(r) * .0015), 1.6, a, r() * 6);
    gust(x, rate, r, .002, [[0, 1], [.05, .5], [.5, .16], [1.9, 0]], [[0, 5200], [.3, 1500], [1.9, 300]], .8, .7);
  })) },
  lap: { n: 1, make: (rate, r) => done(pair(rate, 1.3, x => {
    gust(x, rate, r, 0, [[0, 0], [.09, 1], [.14, .25], [.7, 0]], [[0, 600], [.09, 2600], [.7, 500]], .7, .9);
    thud(x, rate, .09, 130, 55, .5, 1.1, .003);
    ring(x, rate, .09, 146.8, .8, .22);
    ring(x, rate, .09, 220, .7, .14, 1);
  })) },
  // The bell of the last lap.
  last: { n: 1, make: (rate, r) => done(pair(rate, 2.2, x => {
    for (const at of [0, .30, .62]) {
      for (const [k, t, a] of [[.5, 1.5, .35], [1, 1.2, .6], [1.19, 1.0, .35], [1.5, .8, .25], [2, .75, .5], [2.52, .5, .25], [3.01, .4, .22], [4.17, .25, .14]])
        ring(x, rate, at + .001, 622 * k * (1 + bell(r) * .001), t, a * (at ? .7 : 1), r() * 6);
      panel(x, rate, r, at + .001, 8, 2200, 7000, .012, .35);
    }
  })) },
  // Something comes from behind: one dry pulse, played faster and higher as it gets closer.
  warn: { n: 1, make: rate => {
    const x = blank(rate, .085), F = new Biquad(rate, 'low', 2400, .9);
    let a = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / rate, f = 440 * (1 + .10 * Math.exp(-t / .01));
      a = (a + f / rate) % 1;
      x[i] = F.run((a - .5) * 1.4 + Math.sin(TAU * a * 2) * .3) * Math.min(1, t / .003) * Math.exp(-Math.max(0, t - .035) / .012);
    }
    return done([x], .8);
  } },
  // The car itself.
  shift: { n: 2, make: (rate, r) => done([(x => {
    thud(x, rate, .001, 105, 58, .10, .7, .003);
    panel(x, rate, r, .001, 14, 280, 2300, .040, 3.2, .3);
    return drive(x, 1.6);
  })(blank(rate, .18))]) },
  dog: { n: 2, make: (rate, r) => done([(x => {
    panel(x, rate, r, .001, 16, 520, 4200, .040, 3.4, .2);
    panel(x, rate, r, .016, 10, 420, 3000, .030, 2, .2);
    thud(x, rate, .001, 140, 72, .08, .6, .002);
    return drive(x, 1.8);
  })(blank(rate, .18))]) },
  land: { n: 2, make: (rate, r) => done(pair(rate, .75, x => {
    thud(x, rate, .001, 96, 41, .30, 1.1, .004);
    thud(x, rate, .012, 210, 120, .08, .6);
    panel(x, rate, r, .006, 26, 170, 2100, .10, 1, .4);
    crumple(x, rate, r, .02, .25, 34, .18, 300, 3400);
    gust(x, rate, r, .004, [[0, 1], [.05, .4], [.3, 0]], [[0, 900], [.3, 160]], .6, .7, 'low');
    drive(x, 1.2);
  })) },
  thump: { n: 4, make: (rate, r) => done([(x => {
    thud(x, rate, .001, 128, 66, .10, 1.3, .0025);
    ring(x, rate, .001, 236 * (1 + bell(r) * .08), .045, .42, r() * 6);
    ring(x, rate, .001, 415 * (1 + bell(r) * .08), .025, .32, r() * 6);
    panel(x, rate, r, .003, 8, 480, 2300, .022, .40);
    return x;
  })(blank(rate, .16))]) },
  // Air that leaves a turbo when the throttle shuts: a sigh, or the wheel chops it.
  sigh: { n: 2, make: (rate, r) => done(pair(rate, .55, x => {
    gust(x, rate, r, .001, [[0, 0], [.012, 1], [.10, .6], [.5, 0]], [[0, 5200], [.10, 3400], [.5, 1500]], 1, .8);
    gust(x, rate, r, .001, [[0, 0], [.02, 1], [.3, 0]], [[0, 900], [.3, 500]], .5, 1.2);
  })) },
  flutter: { n: 2, make: (rate, r) => done(pair(rate, .72, x => {
    let at = .004, gap = .045, a = 1;
    while (at < .6 && a > .06) {
      gust(x, rate, r, at, [[0, 0], [.004, 1], [.016, .35], [gap * .95, 0]], [[0, 1700], [gap, 900]], a, 1.6);
      gust(x, rate, r, at, [[0, 0], [.003, 1], [.02, 0]], [[0, 4200], [.02, 2600]], a * .5, 1);
      thud(x, rate, at, 260, 190, .03, a * .22);
      at += gap;
      gap *= 1.055;
      a *= .84;
    }
    drive(x, 3);
  })) },
};

// Loops of things that last. They hold whole waves, so their ends meet.
export const LOOPS = {
  // The coil of the magnet: mains hum and sparks.
  hum: (rate, r) => {
    const n = Math.round(rate), x = new Float32Array(n), y = new Float32Array(n);
    for (let h = 1; h < 26; h++) {
      const a = (h % 2 ? 1 : .55) / h ** .8, p = r() * TAU;
      for (let i = 0; i < n; i++) {
        const v = Math.sin(TAU * 50 * h * i / n + p) * a;
        x[i] += v;
        y[i] += v * (h % 3 ? 1 : -1);
      }
    }
    const hiss = haze(rate, 15, f => hump(f, 3600, .9), r);
    for (let k = 0; k < 100; k++) {
      const at = k / 100 * n, a = .4 + r() ** 3 * 3;
      for (let i = 0; i < rate * .004; i++) {
        const j = Math.round(at + i) % n, v = hiss[(j * 1 + k * 311) % hiss.length] * a * Math.exp(-i / (rate * .0012));
        x[j] += v;
        y[j] += v * .7;
      }
    }
    return [x, y].map(o => scale(o, .2 / level(o)));
  },
  // The cushion around the car: a low chord that breathes.
  shield: (rate, r) => {
    const n = Math.round(rate * 2), ch = [0, 1].map(() => {
      const x = new Float32Array(n);
      for (const [f, a] of [[96, 1], [96.5, .8], [144, .7], [144.5, .5], [288, .25], [1152, .05], [1153.5, .05], [1734, .03]]) {
        const p = r() * TAU;
        for (let i = 0; i < n; i++)
          x[i] += Math.sin(TAU * f * i / rate + p) * a;
      }
      return x;
    });
    return ch.map(o => scale(o, .2 / level(o)));
  },
  // Air pressed out behind the car.
  rush: (rate, r) => [0, 1].map(() => {
    const x = haze(rate, 17, f => (hump(f, 95, .8) + .8 * hump(f, 420, 1) + .75 * hump(f, 1900, 1.1) + .3 * hump(f, 6200, .8)) / Math.sqrt(f), r);
    const g = drift(x.length, 60, r);
    for (let i = 0; i < x.length; i++)
      x[i] *= Math.max(.1, 1 + g[i] * .25);
    return scale(x, .2 / level(x));
  }),
  // A ball under way: air torn at its sides, and it turns.
  flight: (rate, r) => {
    const n = 1 << 16, beats = Math.round(n / rate * 17);
    const x = haze(rate, 16, f => (hump(f, 640, .8) + .5 * hump(f, 2100, .9) + .5 * hump(f, 150, .7)) / Math.sqrt(f), r);
    for (let i = 0; i < n; i++)
      x[i] *= .62 + .38 * Math.sin(TAU * beats * i / n) + .18 * Math.sin(TAU * beats * 2 * i / n + 1);
    return [scale(x, .2 / level(x))];
  },
  // The wheel of a turbo at full speed: a thin whistle in a stream of air.
  spool: (rate, r) => {
    const x = haze(rate, 16, f => (hump(f, 4300, .022) * 11 + hump(f, 8600, .03) * 3 + hump(f, 5200, .9) * .42) / Math.sqrt(f), r);
    return [scale(x, .2 / level(x))];
  },
  // Straight teeth of a gearbox.
  teeth: (rate, r) => {
    const n = Math.round(rate), x = new Float32Array(n);
    for (let h = 1; h < 7; h++)
      for (const s of [-2, -1, 0, 1, 2]) {
        const a = [.25, .5, 1, .5, .25][s + 2] / h ** 1.1, p = r() * TAU;
        for (let i = 0; i < n; i++)
          x[i] += Math.sin(TAU * (900 * h + s * 50) * i / n + p) * a;
      }
    return [scale(x, .2 / level(x))];
  },
};

const seedOf = (name, k) => [...name].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 11 + k * 977);
export const hit = (name, k, rate) => HITS[name].make(rate, seeded(seedOf(name, k)), k);
export const loop = (name, rate) => LOOPS[name](rate, seeded(seedOf(name, 5)));
