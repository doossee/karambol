// The instruments of the two tracks (band.js plays them). Drums are single strokes; everything with a pitch is made on one note and played faster or slower.
import { Biquad, TAU, bell, fade, filter, haze, level, lerp, peak, ring, scale, seeded } from './dsp.js';
import { hit } from './hits.js';

// Half the rate for all that has nothing above 10 kHz.
export const LOW_RATE = 22050;
const blank = (rate, sec) => new Float32Array(Math.round(rate * sec));
const hump = (f, at, w) => Math.exp(-((Math.log2(f / at) / w) ** 2));
const BAR = 240 / 172;
export const note = m => 440 * 2 ** ((m - 69) / 12);

const done = (ch, top = .9) => {
  const k = top / Math.max(...ch.map(peak));
  return ch.map(x => fade(scale(x, k), 3, Math.round(x.length * .15)));
};
const dirt = (x, k) => {
  for (let i = 0; i < x.length; i++)
    x[i] = Math.tanh(x[i] * k);
  return x;
};

function burst(x, rate, r, t, amp, kind, f, q = .7, up = .0008) {
  const F = new Biquad(rate, kind, f, q);
  for (let i = 0; i < x.length; i++) {
    const u = i / rate;
    x[i] += F.run(r() * 2 - 1) * Math.exp(-6.9 * u / t) * (1 - Math.exp(-u / up)) * amp;
  }
}

function drum(x, rate, f0, f1, fall, t, amp) {
  let a = 0;
  for (let i = 0; i < x.length; i++) {
    const u = i / rate;
    a += TAU * (f1 + (f0 - f1) * Math.exp(-u / fall)) / rate;
    x[i] += Math.sin(a) * Math.exp(-6.9 * u / t) * amp * (1 - Math.exp(-u / .0006));
  }
}

const metal = (x, rate, r, n, lo, hi, t, amp) => {
  for (let k = 0; k < n; k++)
    ring(x, rate, 0, lo * (hi / lo) ** ((k + r()) / n), t * (.5 + r() * .8), amp * (.4 + r() * .8) / Math.sqrt(n), r() * TAU);
};

const one = (rate, sec, make, top) => {
  const x = blank(rate, sec);
  make(x);
  return done([x], top);
};
const both = (rate, sec, make, top) => done([0, 1].map(side => {
  const x = blank(rate, sec);
  make(x, side);
  return x;
}), top);

// A saw with its top taken off, as a table: 28 partials are all that a pad or a bass needs.
const SAW = (() => {
  const T = new Float32Array(2049);
  for (let h = 1; h <= 28; h++)
    for (let i = 0; i < 2049; i++)
      T[i] += Math.sin(TAU * h * i / 2048) / h * Math.exp(-((h / 22) ** 2));
  return T;
})();
const saw = p => {
  const q = p * 2048, i = q | 0;
  return SAW[i] + (SAW[i + 1] - SAW[i]) * (q - i);
};

// A chord of slow strings: three voices to a note, spread between the ears, a filter that opens and closes once.
function strings(notes, sec, r, lo, hi) {
  return both(LOW_RATE, sec, (x, side) => {
    for (const m of notes)
      for (const cents of [-9, 1, 8]) {
        const f = note(m + (cents + bell(r) * 1.5) / 100), g = .5 + (side ? 1 : -1) * cents * .035;
        let p = r();
        for (let i = 0; i < x.length; i++) {
          p += f / LOW_RATE;
          if (p >= 1)
            p -= 1;
          x[i] += saw(p) * g;
        }
      }
    const F = [new Biquad(LOW_RATE, 'low', lo, .8), new Biquad(LOW_RATE, 'low', lo, .6)];
    for (let i = 0; i < x.length; i++) {
      const u = i / x.length;
      if (i % 64 === 0)
        F.forEach(q => q.set(LOW_RATE, 'low', lo * (hi / lo) ** Math.sin(Math.PI * u), .8));
      x[i] = F[1].run(F[0].run(x[i])) * Math.min(1, u * 5, (1 - u) * 4.5);
    }
  });
}

export const TOOLS = {
  kick: { rate: 44100, make: r => one(44100, .30, x => {
    drum(x, 44100, 230, 51, .019, .30, 1.1);
    burst(x, 44100, r, .007, 2.6, 'band', 3600, .7, .0002);
    burst(x, 44100, r, .045, 1.5, 'band', 520, .9);
    dirt(x, 1.9);
  }) },
  snare: { rate: 44100, make: r => both(44100, .34, x => {
    drum(x, 44100, 290, 192, .012, .13, .55);
    drum(x, 44100, 480, 331, .008, .10, .55);
    burst(x, 44100, r, .10, 1.3, 'band', 900, .8);
    burst(x, 44100, r, .16, 1.3, 'band', 2300, .6);
    burst(x, 44100, r, .19, .55, 'band', 6000, .5);
    burst(x, 44100, r, .34, .20, 'band', 1500, .5, .02);
    dirt(x, 1.7);
  }) },
  ghost: { rate: 44100, make: r => one(44100, .14, x => {
    drum(x, 44100, 260, 196, .010, .07, .6);
    burst(x, 44100, r, .07, .9, 'band', 2600, .5);
  }) },
  hat: { rate: 44100, make: r => one(44100, .07, x => {
    metal(x, 44100, r, 14, 6300, 15500, .05, .7);
    burst(x, 44100, r, .045, .7, 'high', 8200);
    filter(x, 44100, 'high', 6500, .7);
  }) },
  open: { rate: 44100, make: r => one(44100, .34, x => {
    metal(x, 44100, r, 20, 5600, 15500, .34, .7);
    burst(x, 44100, r, .30, .6, 'high', 7600);
    filter(x, 44100, 'high', 5600, .7);
  }) },
  ride: { rate: 44100, make: r => one(44100, .9, x => {
    metal(x, 44100, r, 34, 3100, 14500, 1.0, .7);
    ring(x, 44100, 0, 5230, .35, .35);
    metal(x, 44100, r, 8, 1700, 3200, .30, .30);
    burst(x, 44100, r, .012, .9, 'band', 3200);
    filter(x, 44100, 'high', 1500, .7);
  }) },
  crash: { rate: 44100, make: r => both(44100, 2.4, x => {
    metal(x, 44100, r, 70, 420, 15000, 2.2, .7);
    burst(x, 44100, r, 1.6, .8, 'high', 3800, .7, .004);
    burst(x, 44100, r, .05, .6, 'band', 2400);
    filter(x, 44100, 'high', 700, .7);
  }) },
  shaker: { rate: 44100, make: r => one(44100, .10, x => burst(x, 44100, r, .10, 1, 'band', 7400, .9, .018)) },
  // The rim of the slow track is a ball that meets a ball.
  rim: { rate: 44100, make: () => hit('tock', 1, 44100) },
  brush: { rate: 44100, make: r => both(44100, .42, x => {
    burst(x, 44100, r, .34, .8, 'band', 3100, .6, .012);
    burst(x, 44100, r, .16, .7, 'band', 1300, .7, .004);
    drum(x, 44100, 230, 176, .012, .12, .55);
  }) },
  soft: { rate: 44100, make: r => one(44100, .42, x => {
    drum(x, 44100, 130, 46, .024, .42, 1);
    burst(x, 44100, r, .014, .35, 'band', 900, .7);
    dirt(x, 1.3);
  }) },
  // Fifty-five to seventy hertz with just enough of an octave to be heard on small speakers. The loops hold whole waves.
  sub: { rate: LOW_RATE, note: 26, loop: true, make: () => {
    const n = Math.round(LOW_RATE * 40 / note(26)), x = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = TAU * 40 * i / n;
      x[i] = Math.tanh(Math.sin(a) * 1.25 + .16 * Math.sin(2 * a + .4) + .05 * Math.sin(3 * a));
    }
    return [scale(x, .8 / peak(x))];
  } },
  // Three saws that drift against each other through a comb that never stands still.
  reese: { rate: LOW_RATE, note: 38, loop: true, make: r => {
    const n = Math.round(LOW_RATE * 200 / note(38)), x = new Float32Array(n);
    for (const [k, a] of [[199, .8], [200, 1], [201, .8], [100, .5], [401, .25]]) {
      const p0 = r();
      for (let i = 0; i < n; i++)
        x[i] += saw((k * i / n + p0) % 1) * a;
    }
    const y = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / n, d = (1.1 + .8 * Math.sin(TAU * t) + .35 * Math.sin(TAU * 3 * t)) * LOW_RATE / 1000, q = i - d + n * 2, j = Math.floor(q), f = q - j;
      y[i] = Math.tanh((x[i] - .75 * (x[j % n] * (1 - f) + x[(j + 1) % n] * f)) * 1.15);
    }
    filter(y, LOW_RATE, 'high', 62, .7, 0, true);
    return [scale(y, .5 / peak(y))];
  } },
  // The angry one: a voice that is bent by itself, with a mouth that opens four times a bar.
  growl: { rate: LOW_RATE, note: 38, loop: true, make: () => {
    const turns = Math.round(BAR * note(38)), n = Math.round(turns / note(38) * LOW_RATE), x = new Float32Array(n);
    const F = [new Biquad(LOW_RATE, 'band', 500, 3), new Biquad(LOW_RATE, 'band', 1200, 4)];
    for (let i = -8000; i < n; i++) {
      const j = (i + n) % n, u = j / n, mouth = .5 - .5 * Math.cos(TAU * 4 * u + .8 * Math.sin(TAU * 2 * u)), a = TAU * turns * u;
      const v = Math.sin(a + (1.1 + 2.6 * mouth) * Math.sin(2 * a + 1.2 * Math.sin(TAU * u)));
      if (i % 32 === 0) {
        F[0].set(LOW_RATE, 'band', 330 + 620 * mouth, 2.6);
        F[1].set(LOW_RATE, 'band', 900 + 1900 * mouth, 3.4);
      }
      const y = Math.tanh(v * .8 + F[0].run(v) * 1.5 + F[1].run(v) * 1.2);
      if (i >= 0)
        x[i] = y;
    }
    filter(x, LOW_RATE, 'high', 70, .7, 0, true);
    return [scale(x, .5 / peak(x))];
  } },
  // A string that is plucked with a finger, on a wooden body.
  wood: { rate: LOW_RATE, note: 38, make: r => one(LOW_RATE, 1.9, x => {
    const d = LOW_RATE / note(38) - .5, n = Math.floor(d), line = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++)
      line[i] = (i < n * .16 ? i / (n * .16) : (n - i) / (n * .84)) + bell(r) * .09;
    let low = 0;
    for (let i = 0; i < x.length; i++) {
      const j = i % (n + 1), v = line[j];
      low += (v - low) * .80;
      line[j] = low * .9958;
      x[i] = v - .5;
    }
    filter(x, LOW_RATE, 'high', 34, .7);
    filter(x, LOW_RATE, 'peak', 118, 1.4, 4);
    filter(x, LOW_RATE, 'peak', 720, 1, 7);
    filter(x, LOW_RATE, 'low', 3400, .7);
    burst(x, LOW_RATE, r, .025, .30, 'band', 1900, .8);
  }) },
  // Three seconds of an electric piano: a soft hammer on a tine.
  ...Object.fromEntries([45, 53, 61, 69, 77].map(m => ['tine' + m, { rate: LOW_RATE, note: m, make: () => one(LOW_RATE, 3, x => {
    const f = note(m), w = TAU * f / LOW_RATE, high = (m - 45) / 32;
    for (let i = 0; i < x.length; i++) {
      const t = i / LOW_RATE, e = Math.exp(-t / lerp(1.35, .75, high)), bite = Math.exp(-t / .28);
      const v = Math.sin(w * i + (1.25 - .45 * high) * bite * Math.sin(w * i + .3)), top = f * 14 < 9500 ? 14 : 7;
      const bar = .16 * Math.exp(-t / .16) * Math.sin(w * 7.1 * i) + .10 * Math.exp(-t / .05) * Math.sin(w * top * i);
      // The pick-up sits beside the tine and sees one half of its swing better than the other.
      const swing = v * e + bar;
      x[i] = (swing + .55 * swing * swing - .20 * swing ** 3) * (1 - Math.exp(-t / .002));
    }
    filter(x, LOW_RATE, 'high', f * .7, .7);
    dirt(x, 1.1);
  }) }])),
  // Bars of metal over a slow fan.
  vibes: { rate: LOW_RATE, note: 74, make: () => one(LOW_RATE, 2.8, x => {
    const f = note(74);
    ring(x, LOW_RATE, 0, f, 2.6, 1);
    ring(x, LOW_RATE, 0, f * 3.98, .7, .20, .5);
    ring(x, LOW_RATE, 0, f * 9.6, .10, .12);
    for (let i = 0; i < x.length; i++)
      x[i] *= .78 + .22 * Math.cos(TAU * 5.1 * i / LOW_RATE);
  }) },
  pluck: { rate: LOW_RATE, note: 62, make: () => one(LOW_RATE, .55, x => {
    const F = new Biquad(LOW_RATE, 'low', 4000, 2.2), f = note(62) / LOW_RATE;
    for (let i = 0; i < x.length; i++) {
      const t = i / LOW_RATE;
      if (i % 32 === 0)
        F.set(LOW_RATE, 'low', 260 + 4200 * Math.exp(-t / .045), 2.2);
      x[i] = F.run(saw((i * f) % 1) + .7 * saw((i * f * 1.006 + .3) % 1)) * Math.exp(-t / .13) * Math.min(1, t / .0015);
    }
  }) },
  stab: { rate: LOW_RATE, note: 62, make: r => both(LOW_RATE, .8, (x, side) => {
    for (const m of [50, 57, 60, 64, 65, 69]) {
      const f = note(m + (side ? .06 : -.06)) / LOW_RATE;
      let p = r();
      for (let i = 0; i < x.length; i++) {
        p = (p + f) % 1;
        x[i] += saw(p);
      }
    }
    const F = new Biquad(LOW_RATE, 'low', 5000, 1.4);
    for (let i = 0; i < x.length; i++) {
      const t = i / LOW_RATE;
      if (i % 32 === 0)
        F.set(LOW_RATE, 'low', 320 + 4600 * Math.exp(-t / .07), 1.4);
      x[i] = F.run(x[i]) * Math.exp(-t / .17) * Math.min(1, t / .002);
    }
    dirt(x, .35);
  }) },
  riser: { rate: LOW_RATE, make: r => both(LOW_RATE, BAR * 4, x => {
    const F = new Biquad(LOW_RATE, 'band', 300, 1.2);
    let a = 0;
    for (let i = 0; i < x.length; i++) {
      const u = i / x.length;
      if (i % 64 === 0)
        F.set(LOW_RATE, 'band', 260 * 28 ** u, 1.6);
      a = (a + note(38) * 2 ** (u * u * 2) / LOW_RATE) % 1;
      x[i] = (F.run(r() * 2 - 1) * 1.3 + saw(a) * .16 * u) * u ** 1.8 * (.75 + .25 * Math.sin(TAU * (8 + 24 * u) * u * BAR));
    }
  }) },
  drop: { rate: LOW_RATE, make: r => both(LOW_RATE, 3, x => {
    drum(x, LOW_RATE, 130, 34, .12, 2.6, 1);
    burst(x, LOW_RATE, r, 1.4, .5, 'low', 1800, .7, .003);
    burst(x, LOW_RATE, r, .05, .5, 'band', 2400);
    dirt(x, 1.4);
  }) },
  // Dust in the groove.
  dust: { rate: LOW_RATE, loop: true, make: r => {
    const n = 1 << 17, x = haze(LOW_RATE, 17, f => (hump(f, 3200, 1.4) + .8 * hump(f, 120, .8)) / Math.sqrt(f), r);
    scale(x, .05);
    for (let k = 0; k < 46; k++)
      ring(x, LOW_RATE, r() * (n / LOW_RATE - .02), 1800 + r() * 4200, .004 + r() * .006, .2 + r() ** 3 * 1.4, r() * TAU);
    return [scale(x, .06 / level(x))];
  } },
};
// Chords as notes of a keyboard; 62 is the D above middle C.
export const CHORDS = {
  Dm9: [50, 57, 60, 64, 65], Bb: [46, 57, 60, 62, 65], Gm9: [43, 58, 62, 65, 69], Eb: [51, 58, 62, 65, 67], A7: [45, 55, 61, 65, 70], F: [53, 57, 60, 64, 67], C: [48, 58, 62, 64, 67],
};
for (const [name, chord] of Object.entries(CHORDS))
  TOOLS['pad' + name] = { rate: LOW_RATE, make: r => strings(chord.map((m, i) => i ? m : m + 12), BAR * 4 + 1.1, r, 300, 2400) };

export function tool(name) {
  const T = TOOLS[name];
  return { ch: T.make(seeded([...name].reduce((s, c) => s * 33 + c.charCodeAt(0) | 0, 5))), rate: T.rate, note: T.note, loop: T.loop };
}
