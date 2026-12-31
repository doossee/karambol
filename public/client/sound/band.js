// The music, written for this game: a slow one for the menu and a fast one for the race. Both are in D minor, share their chords and one melody,
// and the fast one runs at twice the speed of the slow one. Nothing is a finished recording: every stroke is set as it comes, so no two minutes are alike.
import { CHORDS } from './instruments.js';

const STEP = 60 / 172 / 4;
const pick = a => a[Math.random() * a.length | 0], chance = k => Math.random() < k;
const up = n => 2 ** (n / 12);
// Bass notes stay between the C below and the B above the deep D.
const fold = n => ((n + 2) % 12 + 12) % 12 - 2;
const ROOT = { Dm9: 0, Bb: 8, Gm9: 5, Eb: 1, A7: 7, F: 3, C: 10 };

// One bar is 16 steps; a digit is how hard the stroke is.
const KICK = ['9.........8.....', '9.....5...8.....', '9.5.......8..4..', '9.........8...6.'];
const SNARE = ['....9.......9...', '....9..3.2..9..2', '....9..2..3.9.3.', '....9.2.3...9..4'];
const FILLS = [['9.....7.........', '....9..59.5.9.8.'], ['9..7............', '....9...7.7.8989'], ['9.........9.....', '....9..7..97.795']];
const HATS = ['6.4.6.4.6.4.6.4.', '6243624362436243', '..6..26...6..26.'];
const RIM = ['...3.....2....3.', '..2....3...2....', '......3....2..3.'];
// Bass lines over two bars: [step, length, half tones above the root].
const LINES = {
  roll: [[[0, 3, 0], [3, 1, 0], [6, 2, 0], [10, 3, 0], [14, 2, 3], [16, 3, 0], [19, 1, 0], [22, 4, 10], [26, 2, 8], [28, 4, 7]], [[0, 5, 0], [6, 2, 0], [10, 4, 3], [16, 5, 0], [22, 2, 1], [26, 6, 0]]],
  long: [[[0, 12, 0], [12, 4, 1], [16, 12, 0], [28, 4, 10]], [[0, 14, 0], [16, 8, 3], [24, 8, 1]]],
  bite: [[[0, 2, 0], [2, 1, 0], [4, 2, 0], [7, 1, 0], [8, 1, 10], [10, 2, 0], [13, 1, 1], [14, 2, 0], [16, 2, 0], [18, 1, 0], [20, 2, 3], [23, 1, 3], [24, 2, 1], [27, 1, 0], [28, 4, 7]], [[0, 3, 0], [4, 1, 0], [6, 3, 0], [10, 1, 7], [12, 3, 0], [16, 3, 0], [20, 1, 0], [22, 3, 1], [26, 1, 0], [28, 4, 0]]],
};
// How the race track is built. chords: one for four bars. voice: what the bass is. arp, rim: how often they play.
const PARTS = {
  run: { bars: 16, chords: ['Dm9', 'Bb', 'Dm9', 'A7'], line: 'roll', voice: 'reese', arp: .35, rim: .5, pad: .5 },
  dark: { bars: 16, chords: ['Dm9', 'Eb', 'Dm9', 'Gm9'], line: 'long', voice: 'reese', arp: .15, rim: .8, pad: .8, stab: 1 },
  fight: { bars: 16, chords: ['Dm9', 'Dm9', 'Eb', 'Dm9'], line: 'bite', voice: 'growl', arp: 0, rim: .3, pad: .3, ride: 1, stab: .6 },
  lift: { bars: 16, chords: ['Bb', 'C', 'Dm9', 'F'], line: 'roll', voice: 'reese', arp: 1, rim: .4, pad: 1, ride: .5, song: 1 },
  breath: { bars: 8, chords: ['Gm9', 'A7'], arp: 1, rim: 1, pad: 1.3, calm: true, song: 1 },
};
const ORDER = ['run', 'dark', 'breath', 'lift', 'fight', 'run', 'breath', 'fight', 'lift', 'dark', 'breath'];
// The melody: [step in eighths over four bars, note, length].
const SONG = [[[0, 69], [3, 72], [6, 74], [12, 77], [15, 76], [18, 72], [22, 74]], [[0, 74], [4, 72], [6, 69], [14, 70], [16, 69], [20, 65], [24, 67], [28, 69]], [[2, 77], [5, 76], [8, 72], [16, 74], [21, 72], [24, 69]]];
// The slow track: voicings for the electric piano, two bars to a chord, and the string that walks under them.
const KEYS = { Dm9: [53, 57, 60, 64], Bb: [53, 57, 58, 62], Gm9: [53, 57, 58, 62], A7: [55, 61, 65, 70], F: [52, 57, 60, 67], Eb: [55, 58, 62, 65] };
const WALK = { Dm9: 38, Bb: 34, Gm9: 31, A7: 33, F: 41, Eb: 39 };
const TURNS = [['Dm9', 'Bb', 'Gm9', 'A7'], ['Dm9', 'F', 'Eb', 'A7'], ['Gm9', 'Dm9', 'Eb', 'A7']];

// The race track stays behind the engines.
const LEVEL = { race: .17, menu: .72 };
const NEED = {
  race: ['kick', 'snare', 'ghost', 'hat', 'open', 'ride', 'crash', 'shaker', 'rim', 'sub', 'reese', 'growl', 'pluck', 'stab', 'vibes', 'riser', 'drop', ...Object.keys(CHORDS).map(c => 'pad' + c)],
  menu: ['soft', 'brush', 'hat', 'shaker', 'rim', 'wood', 'tine45', 'tine53', 'tine61', 'tine69', 'tine77', 'vibes', 'pluck', 'dust', 'padDm9', 'padBb', 'padGm9', 'padA7', 'padF', 'padEb'],
};

export class Band {
  constructor(desk) {
    this.desk = desk;
    this.kind = null;
    this.live = new Set();
    const { ac } = desk;
    this.top = desk.gain(0, desk.bus.music);
    // Strips: the drums share one soft limiter; bass and chords dip under every kick.
    const glue = ac.createWaveShaper();
    glue.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.6) / Math.tanh(1.6));
    glue.connect(desk.gain(.9, this.top));
    this.drums = desk.gain(.85, glue);
    this.dip = desk.gain(1, this.top);
    this.bass = desk.filter('lowpass', 1400, 1, desk.gain(1.25, this.dip));
    this.deep = desk.filter('highpass', 34, .7, desk.gain(.55, this.dip));
    this.keys = desk.gain(1.25, this.dip);
    // Repeats after three sixteenths, from one ear to the other.
    this.back = desk.gain(1);
    const thin = desk.filter('highpass', 320, .5), dull = desk.filter('lowpass', 3000, .5, thin);
    const L = ac.createDelay(1), R = ac.createDelay(1), again = desk.gain(.46, L);
    this.back.connect(dull);
    thin.connect(L);
    L.connect(R);
    R.connect(again);
    L.connect(desk.pan(-.7, this.top));
    R.connect(desk.pan(.7, this.top));
    this.late = [L, R];
  }
  // kind: 'menu', 'race' or null for silence. to: seconds until the lamps change, for the first bar of the race.
  async play(kind, to = 0) {
    if (kind === this.kind)
      return;
    this.stop();
    this.kind = kind;
    if (!kind)
      return;
    const { desk } = this, asked = desk.now;
    await Promise.all(NEED[kind].map(n => desk.order(4, 'tool', n)));
    if (this.kind !== kind)
      return;
    if (kind === 'menu')
      this.hall ||= await this.room();
    if (this.kind !== kind)
      return;
    this.step = kind === 'race' ? STEP : STEP * 2;
    this.swing = kind === 'race' ? .07 : .17;
    this.late.forEach(d => d.delayTime.value = this.step * 3);
    const wait = to - (desk.now - asked);
    this.at = desk.now + (wait > .4 ? wait : .12);
    if (kind === 'race')
      this.lead(wait);
    this.n = this.bar = this.form = 0;
    this.part = null;
    this.last = false;
    desk.to(this.top.gain, LEVEL[kind], kind === 'menu' ? .8 : .05);
    this.clock = setInterval(() => this.tick(), 90);
    this.tick();
  }
  async room() {
    const { desk } = this, { buffer } = await desk.order(4, 'echo', 'hall'), c = desk.ac.createConvolver();
    c.normalize = false;
    c.buffer = buffer;
    c.connect(desk.gain(2.2, this.top));
    return c;
  }
  stop() {
    clearInterval(this.clock);
    this.clock = 0;
    this.kind = null;
    const { desk } = this, t = desk.now;
    desk.to(this.top.gain, 0, .12);
    for (const s of this.live)
      s.stop(t + .8);
    this.live.clear();
  }

  // One stroke or note. long: hold a loop for so many seconds; from: seconds left out at its start.
  note(name, t, gain, { rate = 1, pan = 0, to = this.drums, repeat = 0, hall = 0, long = 0, from = 0, slow = .006 } = {}) {
    const { desk } = this, sound = desk.has('tool', name);
    if (!sound || gain < .004)
      return;
    const s = desk.ac.createBufferSource(), g = desk.gain(long ? 0 : gain, pan ? desk.pan(pan, to) : to);
    s.buffer = sound.buffer;
    s.playbackRate.value = rate;
    s.connect(g);
    if (repeat)
      g.connect(desk.gain(repeat, this.back));
    if (hall && this.hall)
      g.connect(desk.gain(hall, this.hall));
    s.loop = long > 0;
    s.start(t, long ? Math.random() * sound.buffer.duration : from);
    if (long) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + slow);
      g.gain.setTargetAtTime(0, t + long, .018);
      s.stop(t + long + .16);
    }
    this.live.add(s);
    s.onended = () => {
      this.live.delete(s);
      g.disconnect();
    };
  }
  row(name, text, i, t, gain, o) {
    const v = text[i];
    if (v !== '.' && v !== undefined)
      this.note(name, t, gain * (v / 9) ** 1.4 * (.93 + Math.random() * .14), o);
  }
  kick(t, gain, deep = .42) {
    this.note(this.kind === 'race' ? 'kick' : 'soft', t, gain);
    this.dip.gain.setTargetAtTime(1 - deep, t, .004);
    this.dip.gain.setTargetAtTime(1, t + .045, .055);
  }

  tick() {
    const { desk } = this;
    // The page slept: go on from here instead of catching up.
    if (this.at < desk.now - .05) {
      const lost = Math.ceil((desk.now - this.at) / this.step / 16) * 16;
      this.at += lost * this.step;
      this.n = 0;
      this.bar += lost / 16;
    }
    while (this.at < desk.now + .42) {
      this[this.kind](this.n, this.at + (this.n % 2 ? this.step * this.swing : 0));
      this.at += this.step;
      if (++this.n === 16) {
        this.n = 0;
        this.bar++;
      }
    }
  }

  // Before the start: a heart that beats faster to the ear, air that rises, and then the first bar falls on the green light.
  lead(wait) {
    if (wait < 1)
      return;
    const riser = this.desk.has('tool', 'riser').buffer.duration, t = this.at;
    this.note('riser', t - Math.min(wait - .1, riser), .34, { to: this.keys, from: Math.max(0, riser - wait + .1) });
    for (let k = 1; k * STEP * 4 < wait - .1; k++)
      this.note('kick', t - k * STEP * 4, .50 * Math.max(.25, 1 - k * .09), { rate: .8 });
    for (let k = 1; k <= 8; k++)
      if (k * STEP < wait - .1)
        this.note(k < 5 ? 'snare' : 'ghost', t - k * STEP, .42 * (1 - k * .09));
    this.note('padDm9', t - Math.min(wait - .1, 4), .30, { to: this.keys });
  }

  race(n, t) {
    if (n === 0 && (!this.part || this.bar >= this.until))
      this.next(t);
    const P = this.part, bar = this.bar - (this.until - P.bars), chord = P.chords[(bar >> 2) % P.chords.length], root = ROOT[chord];
    const last = bar === P.bars - 1, fill = last || bar % 8 === 7 && this.busy;
    if (n === 0) {
      this.set = {
        kick: pick(KICK), snare: pick(SNARE), rim: pick(RIM), fill: pick(FILLS), hat: P.ride ? HATS[1] : pick(HATS), arp: chance(P.arp),
        line: bar % 4 === 0 ? pick(LINES[P.line] || [[]]) : this.set?.line, tune: this.set?.tune,
      };
      if (bar % 4 === 0) {
        this.note('pad' + chord, t, .27 * P.pad, { to: this.keys });
        this.set.tune = P.song && chance(.7) ? pick(SONG) : null;
      }
    }
    this.beat(P, n, t, fill, bar);
    this.low(P, bar, n, t, root);
    this.high(P, chord, bar, n, t);
  }
  next(t) {
    const was = this.part, name = this.last ? was === PARTS.fight ? 'lift' : 'fight' : ORDER[this.form++ % ORDER.length];
    this.part = PARTS[name];
    this.until = this.bar + this.part.bars;
    this.busy = chance(.6);
    if (!this.part.calm) {
      this.note('crash', t, .34, { pan: .25 });
      this.note('drop', t, was ? .55 : .75, { to: this.deep });
    }
    else
      this.note('drop', t, .5, { to: this.deep });
    // The filter over the bass opens and closes slowly, another way every time.
    const f = this.bass.frequency, len = this.part.bars * 16 * STEP, [a, b] = pick([[520, 1900], [1500, 700], [760, 2600]]);
    f.cancelScheduledValues(t);
    f.setValueAtTime(a, t);
    f.exponentialRampToValueAtTime(b, t + len * .75);
    f.exponentialRampToValueAtTime(a, t + len);
    if (this.part.bars >= 8)
      this.note('riser', t + len - 64 * STEP, this.part.calm ? .36 : .16, { to: this.keys });
  }
  beat(P, n, t, fill, bar) {
    const S = this.set, kick = fill ? S.fill[0] : S.kick, snare = fill ? S.fill[1] : S.snare, k = kick[n], s = snare[n];
    if (P.calm) {
      if (bar >= 6 || bar % 2 === 0 && n === 0)
        this.row('kick', bar >= 6 ? '7...7...7...7...' : '7...............', n, t, .5);
      if (bar >= 6)
        this.row('ghost', bar === 7 ? '3434454556566789' : '3...3...3...3...', n, t, .6);
      this.row('hat', '3.2.3.2.3.2.3.2.', n, t, .26, { pan: .3 });
    }
    else {
      if (k !== '.')
        this.kick(t, .92 * (k / 9));
      if (s !== '.')
        this.note(s > 4 ? 'snare' : 'ghost', t + (s > 4 ? 0 : Math.random() * .006), (s > 4 ? 1.0 : .75) * (s / 9), { rate: s > 4 ? 1 : .95 + Math.random() * .1 });
      this.row('hat', S.hat, n, t, .62, { pan: .22 });
      if (P.ride && (bar >= 4 || P.ride === 1))
        this.row('ride', P.ride === 1 ? '7.4.6.4.7.4.6.4.' : '7...5...7...5...', n, t, .55, { pan: -.28 });
      if (n === 14 && bar % 2)
        this.note('open', t, .36, { pan: .22 });
      this.row('shaker', '.3.4.3.4.3.4.3.4', n, t, .50, { pan: -.35 });
    }
    if (chance(P.rim))
      this.row('rim', S.rim, n, t, .75, { pan: n % 3 ? .55 : -.55, repeat: .35, rate: .9 + (n % 5) * .05 });
  }
  low(P, bar, n, t, root) {
    if (!P.voice || !this.set.line)
      return;
    const at = (bar % 2) * 16 + n;
    for (const [s, len, half] of this.set.line)
      if (s === at) {
        const m = fold(root + half), long = len * STEP * .94;
        this.note('sub', t, .50, { rate: up(m), to: this.deep, long });
        this.note(P.voice, t, P.voice === 'growl' ? .50 : .60, { rate: up(m), to: this.bass, long, slow: .004 });
      }
  }
  high(P, chord, bar, n, t) {
    const { set } = this, notes = CHORDS[chord];
    if (set.arp && (P.calm || n % 2 === 0)) {
      const m = notes[[0, 2, 3, 1, 4, 3, 2, 1][(n + bar * 3) % 8] % notes.length] + (n % 3 === 2 ? 24 : 12), v = '9365837593648573'[n] / 9;
      this.note('pluck', t, .24 * v, { rate: up(m - 62), to: this.keys, repeat: .40, pan: n % 4 < 2 ? -.3 : .3 });
    }
    if (P.stab && (chord === 'Dm9' || chord === 'Gm9') && (n === 6 && bar % 2 === 0 || n === 3 && bar % 4 === 3) && chance(P.stab))
      this.note('stab', t, .30, { rate: up(chord === 'Gm9' ? 5 : 0), to: this.keys, repeat: .45 });
    if (set.tune && n % 2 === 0)
      for (const [s, m] of set.tune)
        if (s === (bar % 4) * 8 + n / 2)
          this.note('vibes', t, .30, { rate: up(m - 74), to: this.keys, repeat: .5 });
  }

  menu(n, t) {
    const bar = this.bar, turn = bar >> 3, inside = bar % 8;
    if (inside === 0 && n === 0) {
      // Which players sit in: the slow track starts almost empty and thins out again now and then.
      const alone = turn % 5 === 4;
      this.now = {
        chords: TURNS[turn % 2 ? 1 : turn % 6 === 4 ? 2 : 0], drums: turn > 0 && !alone, string: turn > 0,
        song: turn > 1 && turn % 3 !== 1 ? pick(SONG) : null, pad: turn > 0 ? .20 : .28, arp: turn > 2 && chance(.35),
      };
      if (turn % 4 === 0)
        this.note('dust', t, .40, { to: this.top, long: this.step * 16 * 32 });
    }
    const N = this.now, chord = N.chords[inside >> 1], half = inside % 2;
    if (n === 0 && !half)
      this.note('pad' + chord, t, N.pad, { to: this.keys });
    this.piano(chord, half, n, t);
    if (N.drums) {
      const k = (half ? '8......4..7.....' : '8.....3...6.....')[n];
      if (k !== '.')
        this.kick(t, .72 * (k / 9), .22);
      this.row('brush', inside === 7 ? '....8..2.3..7.5.' : '....8.......8..2', n, t, .85, { hall: .30 });
      this.row('hat', '4.3.4.3.4.3.4.32', n, t, .55, { pan: .3 });
      this.row('shaker', '..5...5...5...5.', n, t, .45, { pan: -.35 });
    }
    if (bar > 1)
      this.row('rim', ['...4......3.....', '......3......4..'][half], n, t, chance(.7) ? .55 : 0,
        { pan: Math.random() * 1.2 - .6, repeat: .3, hall: .7, rate: .92 + Math.random() * .12 });
    if (N.string)
      this.string(N.chords, inside, n, t);
    if (N.song && n % 2 === 0)
      for (const [s, m] of N.song)
        if (s === inside * 8 + n / 2 || s === (inside - 4) * 8 + n / 2 && chance(.6))
          this.note('vibes', t, .26, { rate: up(m - 74), to: this.keys, repeat: .30, hall: .55, pan: .15 });
    if (N.arp && n % 2 === 0) {
      const c = CHORDS[chord];
      this.note('pluck', t, .10, { rate: up(c[(n / 2 * 3) % c.length] + 12 - 62), to: this.keys, repeat: .4, hall: .4, pan: -.4 });
    }
  }
  piano(chord, half, n, t) {
    const v = ['8.....4.........', '...5......3.....'][half][n];
    if (v === '.')
      return;
    KEYS[chord].forEach((m, i) => {
      const base = [45, 53, 61, 69, 77].reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a);
      const hand = t + i * .011 + Math.random() * .008, touch = .19 * (v / 9) * (.85 + Math.random() * .3);
      this.note('tine' + base, hand, touch, { rate: up(m - base), to: this.keys, hall: .35, pan: (i - 1.5) * .22 });
    });
  }
  string(chords, inside, n, t) {
    const now = WALK[chords[inside >> 1]], then = WALK[chords[((inside >> 1) + 1) % 4]], half = inside % 2;
    const play = (m, k) => this.note('wood', t, .62 * k, { rate: up(m - 38), to: this.deep });
    if (n === 0)
      play(now, 1);
    if (n === 7 && !half)
      play(now + 7, .55);
    if (n === 10)
      play(half ? now + 3 : now, .7);
    if (n === 14 && half)
      play(then + (then > now ? -1 : 1), .75);
  }
  // The last lap: the loudest part starts with the next bar, and nothing calm comes any more.
  final() {
    this.last = true;
    this.until = this.bar + 1;
  }
}
