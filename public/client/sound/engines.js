// The eight engines. Nothing here is a recording: gas leaves the cylinders in firing order, runs through pipes of real length, and what comes
// out of the tail is the sound. The result is a set of short endless loops at a few speeds; audio.js plays and blends them.
import { Biquad, bell, clamp, filter, lerp, level, peak, ring, scale, seeded, white } from './dsp.js';

const even = (n, banks = 1) => Array.from({ length: n }, (_, i) => [i * 720 / n, i % banks]);
// A V8 with a crossed crank fires left, right, right, left, right, left, left, right: that unevenness is its burble.
const CROSS = [0, 1, 1, 0, 1, 0, 0, 1].map((b, i) => [i * 90, b]);

// fire: [crank angle, bank] per cylinder. idle, red: rpm. litres. head: length of the pipes from the valves, m, and how unequal they are.
// mid: from there to the silencer, m. x: how much the two banks share. wool: Hz where the silencer starts to eat; box: its length, m, and its width against the pipe.
// tail: m. open: Hz below which the end of the pipe gets weak. boost: turbo, 0..1. steep: how far the waves break, samples. air: hiss of the gas.
// odd: differences between cylinders. rough: between turns at full load; lump: at idle. burble: share of late bangs with a closed throttle.
// breath: intake, [level, length of its pipe in m]. knock: how loud the block itself is; a diesel clatters.
export const MOTORS = {
  strizh: { fire: even(4), idle: 1050, red: 8800, litres: 1.6, head: [.46, .03], mid: 1.7, wool: 4200, box: [.42, 2.6], tail: .38, open: 330, steep: 20, air: .12, odd: .06, rough: .03, lump: .10, burble: .02, breath: [.40, .24] },
  kometa: { fire: even(10, 2), idle: 1150, red: 9200, litres: 5.2, head: [.42, .012], mid: .9, x: .12, wool: 9000, box: [.30, 1.7], tail: .30, open: 420, steep: 14, air: .05, odd: .07, rough: .012, lump: .08, burble: .02, breath: [.50, .16] },
  gyurza: { fire: even(6, 2), idle: 950, red: 7800, litres: 3.6, head: [.38, .02], mid: .8, x: .10, wool: 3400, box: [.36, 2.6], tail: .34, open: 300, boost: .55, steep: 22, air: .18, odd: .08, rough: .035, lump: .12, burble: .03, breath: [.22, .30] },
  mayatnik: { fire: even(6), idle: 900, red: 8000, litres: 3.0, head: [.55, .04], mid: 2.4, wool: 5200, box: [.50, 2.0], tail: .55, open: 260, boost: .75, steep: 26, air: .15, odd: .06, rough: .03, lump: .14, burble: .05, breath: [.25, .34] },
  bars: { fire: CROSS, idle: 800, red: 7000, litres: 5.0, head: [.62, .05], mid: 1.5, x: .36, wool: 4200, box: [.44, 2.3], tail: .45, open: 230, steep: 24, air: .15, odd: .05, rough: .03, lump: .14, burble: .03, breath: [.28, .38] },
  kochevnik: { fire: even(5), idle: 1100, red: 7600, litres: 2.3, head: [.50, .13], mid: 1.9, wool: 6000, box: [.34, 1.8], tail: .42, open: 300, boost: .45, steep: 30, air: .20, odd: .11, rough: .05, lump: .20, burble: .09, breath: [.25, .28] },
  molot: { fire: CROSS, idle: 720, red: 6200, litres: 7.2, head: [.58, .16], mid: 2.2, x: .04, wool: 5000, box: [.52, 1.8], tail: .60, open: 170, steep: 32, air: .14, odd: .09, rough: .05, lump: .42, burble: .06, breath: [.30, .45] },
  kaban: { fire: CROSS, idle: 650, red: 4700, litres: 8.0, head: [.48, .06], mid: 2.0, x: .45, wool: 2200, box: [.60, 2.8], tail: .50, open: 130, boost: .85, steep: 16, air: .24, odd: .06, rough: .035, lump: .10, burble: .02, breath: [.20, .5], knock: 1 },
};

const OPENS = 128, CLOSES = 378, G = 1.32, STEP = 4;
// Gas that leaves one cylinder at every quarter degree of the crank, 1 at its strongest, and how far the valve is open. A closed throttle leaves
// less than the pressure outside, so gas is sucked back first: the hollow sound of a car that rolls in gear.
function exhale(m, rpm, load) {
  const n = (CLOSES - OPENS) * STEP, gas = new Float32Array(n), lift = new Float32Array(n);
  const room = m.litres / m.fire.length / 1000, rest = room / 9.5, sec = 1 / (rpm * 6 * STEP);
  const start = load < .05 ? .5 : lerp(1.25, 4.6 + (m.boost || 0) * 2.6, load), heat = lerp(760, 1500, load);
  const c0 = Math.sqrt(G * 287 * heat), area = 2.1 * room, volume = a => rest + room / 2 * (1 - Math.cos(a * Math.PI / 180));
  const v0 = volume(OPENS), psi = r => r < .543 ? .584 : Math.sqrt(Math.max(0, 2 / (G - 1) * (r ** (2 / G) - r ** ((G + 1) / G)) / G));
  let left = 1;
  for (let i = 0; i < n; i++) {
    const a = OPENS + i / STEP, v = volume(a), rho = left * v0 / v, p = start * rho ** G;
    lift[i] = Math.sin(Math.PI * (i + .5) / n) ** 2;
    const s = area * Math.min(1, lift[i] * 1.5) * sec / v0;
    const out = p > 1 ? rho * c0 * rho ** ((G - 1) / 2) * psi(1 / p) * s : -Math.min(.02, (1 / start) ** (1 / G) * 380 * psi(p) * s);
    left = Math.max(.01, left - out);
    gas[i] = out / sec * start;
  }
  let top = 0;
  for (const v of gas)
    top = Math.max(top, Math.abs(v));
  return { gas: scale(gas, 1 / top), lift };
}

// Pressure of fuel that burns in the pipe, t seconds after it caught.
const bang = t => (1 - Math.exp(-t / .00012)) * Math.exp(-t / .0011);

// One loop of the engine at a fixed speed. load: 1 full throttle, 0 closed, between them a car that idles. Channels: left and right behind the car.
// The random differences between turns repeat with the loop, and the pipes run in before it starts, so the end fits the beginning.
export function turn(m, rate, rpm, load, seconds, seed = 1) {
  const r = seeded(seed), turns = Math.max(4, Math.round(seconds * rpm / 120)), len = Math.round(turns * 120 / rpm * rate);
  const per = len / turns / 720, speed = turns * 120 * rate / len, { gas, lift } = exhale(m, speed, load), idle = load > 0 && load < .5;
  const hiss = filter(white(len, r), rate, 'high', 900, .6, 0, true), weak = m.fire.map(() => 1 + bell(r) * m.odd);
  const src = m.fire.map(() => new Float32Array(len)), shut = m.fire.map(() => new Float32Array(len).fill(.93)), n = Math.floor((CLOSES - OPENS) * per);
  for (let c = 0; c < turns; c++)
    m.fire.forEach(([angle], k) => {
      const late = !load && r() < m.burble ? 1.5 + r() * 2.5 : 0;
      const a = weak[k] * (1 + bell(r) * (idle ? m.lump : load ? m.rough : .06)), at = Math.round((c * 720 + angle + OPENS + bell(r) * (idle ? 3 : .5)) * per);
      for (let i = 0; i < n; i++) {
        const j = (at + i + len) % len, q = i / per * STEP, g = q | 0, e = q - g, u = (gas[g] + ((gas[g + 1] || 0) - gas[g]) * e) * a;
        src[k][j] = u + hiss[j] * m.air * Math.abs(u) ** 1.4;
        if (late && i > n * .3)
          src[k][j] += late * bang((i - n * .3) / rate) * (1 + hiss[j] * .6);
        shut[k][j] = .93 - 1.05 * lift[g];
      }
    });
  const banks = pipes(m, rate, len, load, src, shut, r).map(o => crack(scale(o, 1 / level(o)), m.steep * (load ? idle ? .3 : 1 : .4)));
  const front = block(m, rate, len, turns, load, r);
  if (load)
    inhale(m, rate, len, turns, hiss, load).forEach((v, i) => front[i] += v);
  return { len, rpm: speed, turns, out: ears(rate, banks, front) };
}

// The two banks of cylinders on their way out: pipes with waves running both ways, a joint, a silencer, an open end.
function pipes(m, rate, len, load, src, shut, r) {
  const N = src.length, banks = 1 + Math.max(...m.fire.map(f => f[1])), hot = load ? 1 : .86;
  const meters = (l, c) => Math.max(2, Math.round(l / (c * hot) * rate));
  const D = m.fire.map(() => meters(m.head[0] + (r() - .5) * 2 * m.head[1], 640)), F = D.map(d => new Float32Array(d)), B = D.map(d => new Float32Array(d));
  const arrive = new Float32Array(N), lossF = new Float32Array(N), lossB = new Float32Array(N);
  const count = Array.from({ length: banks }, (_, b) => m.fire.filter(f => f[1] === b).length);
  const M = 1024, mask = M - 1, dm = meters(m.mid, 540), dc = meters(m.box[0], 480), dt = meters(m.tail, 460), R = (1 - m.box[1]) / (1 + m.box[1]), x = m.x || 0;
  const lines = () => Array.from({ length: banks }, () => new Float32Array(M)), zeros = () => new Float32Array(banks), pole = f => 1 - Math.exp(-2 * Math.PI * f / rate);
  const mf = lines(), mb = lines(), cf = lines(), cb = lines(), tf = lines(), tb = lines(), w1 = zeros(), w2 = zeros(), end = zeros(), low = zeros(), arr = zeros();
  const wool = pole(m.wool), damp = 1 - (m.boost || 0) * .45, hp = pole(m.open), lip = pole(2600), warm = Math.round(rate * .3);
  const out = Array.from({ length: banks }, () => new Float32Array(len));
  for (let t = -warm; t < len; t++) {
    const i = (t + len) % len, w = t & mask;
    for (let b = 0; b < banks; b++) {
      let sum = 0;
      for (let k = 0; k < N; k++)
        if (m.fire[k][1] === b) {
          const q = (t + warm) % D[k];
          arrive[k] = lossF[k] += (F[k][q] - lossF[k]) * .85;
          sum += arrive[k];
        }
      const back = mb[b][(w - dm) & mask], area = 1.9, joint = 2 * (sum + area * back) / (count[b] + area);
      for (let k = 0; k < N; k++)
        if (m.fire[k][1] === b) {
          const q = (t + warm) % D[k], v = lossB[k] += (B[k][q] - lossB[k]) * .85;
          B[k][q] = (joint - arrive[k]) * .985;
          F[k][q] = src[k][i] + v * shut[k][i];
        }
      mf[b][w] = (joint - back) * damp;
      arr[b] = mf[b][(w - dm) & mask];
    }
    for (let b = 0; b < banks; b++) {
      const into = banks > 1 ? arr[b] * (1 - x) + arr[1 - b] * x : arr[b];
      w1[b] += (cb[b][(w - dc) & mask] - w1[b]) * wool;
      w2[b] += (cf[b][(w - dc) & mask] - w2[b]) * wool;
      const back = tb[b][(w - dt) & mask], last = tf[b][(w - dt) & mask];
      mb[b][w] = (R * into + (1 - R) * w1[b]) * .96;
      cf[b][w] = (1 + R) * into - R * w1[b];
      cb[b][w] = -R * w2[b] + (1 + R) * back;
      tf[b][w] = (1 - R) * w2[b] + R * back;
      end[b] += (last - end[b]) * lip;
      tb[b][w] = -.88 * end[b];
      const u = last + .88 * end[b];
      low[b] += (u - low[b]) * hp;
      if (t >= 0)
        out[b][i] = u - low[b];
    }
  }
  return out;
}

// High pressure travels faster than low pressure: on its way through the pipe a strong wave leans forward and breaks, which is the rasp of a loud
// engine. far: how much earlier a peak arrives, in samples; done in short steps, because one long step would fold the wave.
function crack(x, far) {
  const n = x.length, steps = Math.max(1, Math.ceil(far / 1.6)), s = far / steps;
  let a = x, b = new Float32Array(n);
  for (let k = 0; k < steps; k++) {
    for (let i = 0; i < n; i++) {
      const p = i + clamp(a[i], -4, 4) * s, q = Math.floor(p), j = q < 0 ? q + n : q >= n ? q - n : q, h = j + 1 === n ? 0 : j + 1;
      b[i] = a[j] + (a[h] - a[j]) * (p - q);
    }
    const first = b[0];
    let was = b[n - 1];
    for (let i = 0; i < n; i++) {
      const v = b[i];
      b[i] = v * .9 + (was + (i + 1 < n ? b[i + 1] : first)) * .05;
      was = v;
    }
    [a, b] = [b, a];
  }
  return a;
}

// Air rushing in: each cylinder pulls at an open pipe that has a note of its own.
function inhale(m, rate, len, turns, hiss, load) {
  const per = len / turns / 720, x = new Float32Array(len), n = Math.floor(235 * per);
  for (let c = 0; c < turns; c++)
    for (const [angle] of m.fire) {
      const at = Math.round((c * 720 + angle + 352) * per);
      for (let i = 0; i < n; i++)
        x[(at + i) % len] -= Math.sin(Math.PI * i / n) ** 1.6;
    }
  for (let i = 0; i < len; i++)
    x[i] *= 1 + hiss[i] * .06;
  const d = Math.round(2 * m.breath[1] / 345 * rate), line = new Float32Array(d), y = new Float32Array(len);
  let low = 0;
  for (let t = -Math.round(rate * .2); t < len; t++) {
    const i = (t + len) % len, q = ((t % d) + d) % d, v = line[q];
    low += (v - low) * .5;
    line[q] = x[i] - low * .82;
    if (t >= 0)
      y[i] = v;
  }
  filter(y, rate, 'high', 180, .7, 0, true);
  filter(y, rate, 'low', 3000, .7, 0, true);
  return scale(y, m.breath[0] * load / level(y));
}

// The engine itself: burning knocks on the walls of the cylinders, valves close.
function block(m, rate, len, turns, load, r) {
  const x = new Float32Array(len), per = len / turns / 720, n = Math.round(rate * .03), k = m.knock || .10;
  const burn = Array.from({ length: 5 }, () => {
    const g = new Float32Array(n);
    for (const [f, t, a] of [[410, .022, .8], [860, .018, 1], [1430, .014, .9], [2250, .010, .7], [3300, .007, .5], [4700, .004, .3]])
      ring(g, rate, 0, f * (1 + bell(r) * .05), t, a * (.6 + r() * .8), r() * 6);
    return g;
  });
  const lay = (g, at, a) => {
    for (let i = 0; i < n; i++)
      x[(at + i + len) % len] += g[i] * a;
  };
  for (let c = 0; c < turns; c++)
    for (const [angle] of m.fire) {
      lay(burn[r() * 5 | 0], Math.round((c * 720 + angle + 6 + bell(r)) * per), (load ? 1 : .35) * (1 + bell(r) * .3));
      lay(burn[r() * 5 | 0], Math.round((c * 720 + angle + CLOSES) * per), .3 * (1 + bell(r) * .3));
    }
  return scale(x, k * lerp(1, .55, load) / level(x));
}

// What reaches the two ears behind the car. Two tails stand apart, one tail stands in the middle; no two banks are equally loud.
function ears(rate, banks, front) {
  const n = banks[0].length, out = [new Float32Array(n), new Float32Array(n)], late = Math.round(.0011 * rate), two = banks.length > 1;
  const p = banks[0], q = two ? banks[1] : p, a = two ? 1.12 : 1, b = two ? .80 : 1, far = two ? .5 : .8;
  for (let i = 0; i < n; i++) {
    const j = (i - late + n) % n;
    out[0][i] = p[i] * a + q[j] * b * far + front[i];
    out[1][i] = q[i] * b + p[j] * a * far + front[(i - 9 + n) % n];
  }
  // One loudspeaker hears only what both ears share: the difference between them stays the smaller part.
  const mid = out[0].map((v, i) => (v + out[1][i]) / 2), side = out[0].map((v, i) => (v - out[1][i]) / 2);
  scale(side, Math.min(1, .55 * level(mid) / (level(side) || 1)));
  const k = 1 / Math.hypot(level(mid), level(side));
  return [mid.map((v, i) => (v + side[i]) * k), mid.map((v, i) => (v - side[i]) * k)];
}

// Fuel that burns in the pipes of this car after the throttle closes: `bangs` of them, a few hundredths of a second apart.
export function backfire(m, rate, bangs, seed) {
  const r = seeded(seed), len = Math.round(rate * .42), hiss = filter(white(len, r), rate, 'high', 700, .6, 0);
  const src = m.fire.map(() => new Float32Array(len)), shut = m.fire.map(() => new Float32Array(len).fill(.93));
  let at = .006;
  for (let b = 0; b < bangs; b++) {
    const k = r() * m.fire.length | 0, a = b ? .4 + r() * .6 : 1;
    for (let i = Math.round(at * rate); i < len; i++) {
      const v = bang(i / rate - at);
      src[k][i] += a * v * (1 + hiss[i] * .8);
    }
    at += .016 + r() * .05;
  }
  const out = pipes(m, rate, len, 0, src, shut, r).map(o => crack(scale(o, 2.6 / peak(o)), m.steep * 1.3));
  const two = out.length > 1, F = new Biquad(rate, 'low', 7000, .6);
  const x = out[0];
  for (let i = 0; i < len; i++)
    x[i] = Math.tanh(F.run(x[i] + (two ? out[1][i] : 0)) * 1.2) * Math.min(1, (len - i) / (rate * .06));
  return [scale(x, 1 / peak(x))];
}
