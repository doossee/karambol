// Tools to make sound in plain arrays. They run in a worker: nothing here may touch the page or three.js.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, k) => a + (b - a) * k;
export const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);

// The same number gives the same row of values 0..1 on every machine.
export const seeded = n => () => {
  n = n + 0x6d2b79f5 | 0;
  let t = Math.imul(n ^ n >>> 15, 1 | n);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
export const bell = r => (r() + r() + r() + r() - 2) * 1.73;

export function white(n, r) {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++)
    x[i] = r() * 2 - 1;
  return x;
}

const SHAPES = {
  low: (c, s, a) => [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + a, -2 * c, 1 - a],
  high: (c, s, a) => [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + a, -2 * c, 1 - a],
  band: (c, s, a) => [a, 0, -a, 1 + a, -2 * c, 1 - a],
  peak: (c, s, a, A) => [1 + a * A, -2 * c, 1 - a * A, 1 + a / A, -2 * c, 1 - a / A],
  bass: (c, s, a, A) => {
    const q = 2 * Math.sqrt(A) * a;
    return [A * (A + 1 - (A - 1) * c + q), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - q), A + 1 + (A - 1) * c + q, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - q];
  },
  air: (c, s, a, A) => {
    const q = 2 * Math.sqrt(A) * a;
    return [A * (A + 1 + (A - 1) * c + q), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - q), A + 1 - (A - 1) * c + q, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - q];
  },
};

// A second-order filter, the same formulas as BiquadFilterNode. gain in dB for peak, bass and air.
export class Biquad {
  constructor(rate, kind, f, q = .707, gain = 0) {
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
    this.set(rate, kind, f, q, gain);
  }
  set(rate, kind, f, q = .707, gain = 0) {
    const w = TAU * Math.min(f, rate * .49) / rate, s = Math.sin(w);
    const [b0, b1, b2, a0, a1, a2] = SHAPES[kind](Math.cos(w), s, s / (2 * q), 10 ** (gain / 40));
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = a1 / a0;
    this.a2 = a2 / a0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

// Filters a whole array in place. round: the array is a loop, so its end is run first and leaves no seam.
export function filter(x, rate, kind, f, q, gain, round = false) {
  const F = new Biquad(rate, kind, f, q, gain), n = x.length;
  if (round)
    for (let i = Math.max(0, n - Math.round(rate * .4)); i < n; i++)
      F.run(x[i]);
  for (let i = 0; i < n; i++)
    x[i] = F.run(x[i]);
  return x;
}

export function level(x) {
  let s = 0;
  for (let i = 0; i < x.length; i++)
    s += x[i] * x[i];
  return Math.sqrt(s / x.length);
}

export function peak(x) {
  let p = 0;
  for (let i = 0; i < x.length; i++)
    p = Math.max(p, Math.abs(x[i]));
  return p;
}

export function scale(x, k) {
  for (let i = 0; i < x.length; i++)
    x[i] *= k;
  return x;
}

export function add(to, from, at = 0, k = 1) {
  const s = Math.max(0, Math.round(at)), n = Math.min(from.length, to.length - s);
  for (let i = 0; i < n; i++)
    to[s + i] += from[i] * k;
  return to;
}

// Quiet ends, in samples, so that no sound starts or stops with a click.
export function fade(x, up, down) {
  const n = x.length;
  for (let i = 0; i < up && i < n; i++)
    x[i] *= i / up;
  for (let i = 0; i < down && i < n; i++)
    x[n - 1 - i] *= i / down;
  return x;
}

// One dying partial: f in Hz, t = seconds until it is 60 dB down. bend: how much higher it starts, as a share.
export function ring(to, rate, at, f, t, amp, phase = 0, bend = 0) {
  const s = Math.round(at * rate), n = Math.min(to.length - s, Math.round(t * rate * 1.1));
  if (f > rate * .47)
    return;
  const k = Math.exp(-6.908 / (t * rate)), w = TAU * f / rate;
  if (!bend) {
    // A turning pointer costs two multiplications a sample instead of a sine.
    let c = Math.cos(phase) * amp, d = Math.sin(phase) * amp;
    const cw = Math.cos(w) * k, sw = Math.sin(w) * k;
    for (let i = 0; i < n; i++) {
      to[s + i] += d;
      const e = c * cw - d * sw;
      d = d * cw + c * sw;
      c = e;
    }
    return;
  }
  let a = phase, g = amp;
  const fall = Math.exp(-12 / (t * rate));
  for (let i = 0; i < n; i++) {
    to[s + i] += Math.sin(a) * g;
    a += w * (1 + bend);
    bend *= fall;
    g *= k;
  }
}

// In-place transform of length 2^k.
function fft(re, im, back = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1)
      j ^= b;
    j ^= b;
    if (i < j) {
      const a = re[i];
      re[i] = re[j];
      re[j] = a;
      const c = im[i];
      im[i] = im[j];
      im[j] = c;
    }
  }
  for (let m = 2; m <= n; m <<= 1) {
    const h = m >> 1, w = (back ? TAU : -TAU) / m, C = new Float64Array(h), S = new Float64Array(h);
    for (let k = 0; k < h; k++) {
      C[k] = Math.cos(w * k);
      S[k] = Math.sin(w * k);
    }
    for (let i = 0; i < n; i += m)
      for (let k = 0; k < h; k++) {
        const a = i + k, b = a + h, x = re[b] * C[k] - im[b] * S[k], y = re[b] * S[k] + im[b] * C[k];
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
  }
}

// Endless noise with a given spectrum: shape(f) is the amplitude at f Hz. It has no seam, because it is made of whole waves.
export function haze(rate, bits, shape, r) {
  const n = 1 << bits, re = new Float64Array(n), im = new Float64Array(n);
  for (let k = 1; k < n / 2; k++) {
    const a = shape(k * rate / n) * Math.sqrt(-Math.log(1 - r() * .999)), p = r() * TAU;
    re[k] = re[n - k] = a * Math.cos(p);
    im[k] = a * Math.sin(p);
    im[n - k] = -im[k];
  }
  fft(re, im, true);
  const x = Float32Array.from(re);
  return scale(x, 1 / (level(x) || 1));
}

// A random line of n values around 0 that swings about `per` times over the whole length and ends where it began.
export function drift(n, per, r) {
  const x = new Float32Array(n), k = Math.max(4, Math.round(per * 2)), P = Array.from({ length: k }, () => bell(r)), at = i => P[(i + k) % k];
  for (let i = 0; i < n; i++) {
    const u = i / n * k, j = Math.floor(u), f = u - j, a = at(j - 1), b = at(j), c = at(j + 1), d = at(j + 2);
    x[i] = b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  }
  return x;
}
