// The mixing desk: one audio context, a bus for every family of sounds, the limiter, and the sounds that were ordered.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// Level of each bus. The engine leads, tyres and air sit right under it, music stays behind them.
const BUSES = { motor: .18, others: .11, road: .40, hits: 1, place: .34, ui: .5, music: 1 };
const MOST = 26;

// An endless sound with a level, a rate and a place between the ears. While it is silent it is cut off, so it costs nothing.
export class Loop {
  constructor(desk, sound, to, low = 0) {
    this.desk = desk;
    this.pan = desk.pan(0, to);
    this.gain = desk.gain(0, this.pan);
    this.head = low ? this.low = desk.filter('lowpass', low, .5, this.gain) : this.gain;
    this.src = desk.ac.createBufferSource();
    this.src.buffer = sound.buffer;
    this.src.loop = true;
    this.src.start();
    this.on = false;
    this.last = 0;
  }
  set(gain, rate = 1, pan = 0, tau = .04) {
    const { desk, src } = this, t = desk.now;
    if (gain > .002) {
      this.last = t;
      if (!this.on) {
        this.on = true;
        src.connect(this.head);
      }
      desk.to(src.playbackRate, clamp(rate, .1, 4), .04);
      desk.to(this.pan.pan, clamp(pan, -1, 1), .05);
    }
    else if (this.on && t - this.last > tau * 8) {
      this.on = false;
      src.disconnect();
    }
    if (this.on)
      desk.to(this.gain.gain, gain > .002 ? gain : 0, tau);
  }
  free() {
    this.src.stop();
    this.src.disconnect();
    this.pan.disconnect();
  }
}

export class Desk {
  constructor() {
    let ac = new AudioContext();
    if (ac.sampleRate > 50000) {
      ac.close();
      ac = new AudioContext({ sampleRate: 48000 });
    }
    this.ac = ac;
    this.rate = ac.sampleRate;
    this.bus = {};
    this.sounds = new Map();
    this.queue = [];
    this.busy = new Map();
    this.count = 0;
    this.voices = [];
    this.out = ac.createGain();
    // The last word: blows are pressed, driving is not, and what still comes near full scale is bent, not cut.
    const calm = this.gain(.56), limit = ac.createDynamicsCompressor(), brim = ac.createWaveShaper(), trim = this.gain(.82);
    limit.threshold.value = -8;
    limit.knee.value = 6;
    limit.ratio.value = 12;
    limit.attack.value = .003;
    limit.release.value = .18;
    brim.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = (i / 1024 - 1), a = Math.abs(x);
      return Math.sign(x) * (a < .7 ? a : .7 + .22 * Math.tanh((a - .7) / .22));
    });
    // The compressor of the browser lifts everything by what it may press; trim takes that back.
    this.out.connect(calm).connect(limit).connect(trim).connect(brim).connect(ac.destination);
    // All that belongs to the race runs through `world`: it falls silent by itself when no frame comes (see breathe), and a blow can muffle it.
    this.life = this.gain(0, this.out);
    this.world = this.filter('lowpass', 20000, .5, this.life);
    // What a blow pushes aside for a moment, see duck().
    this.under = this.gain(1, this.world);
    // Blows need their middle to be heard over an engine at full power.
    const edge = this.filter('highshelf', 620, .7, this.world), way = { hits: edge, ui: this.out, music: this.score = this.gain(1, this.out) };
    edge.gain.value = 5;
    for (const name in BUSES)
      this.bus[name] = this.gain(BUSES[name], way[name] || this.under);
    this.echo = ac.createConvolver();
    this.echo.normalize = false;
    this.wet = this.gain(1, this.echo);
    this.echo.connect(this.world);
    this.hire();
  }
  get now() { return this.ac.currentTime; }

  gain(v, to) {
    const g = this.ac.createGain();
    g.gain.value = v;
    if (to)
      g.connect(to);
    return g;
  }
  // Filters and panners take a new value 344 times a second: every sample would cost three times as much and sound the same.
  filter(type, f, q, to) {
    const b = this.ac.createBiquadFilter();
    b.type = type;
    b.frequency.automationRate = 'k-rate';
    b.frequency.value = f;
    b.Q.value = q;
    if (to)
      b.connect(to);
    return b;
  }
  pan(v, to) {
    const p = this.ac.createStereoPanner();
    p.pan.automationRate = 'k-rate';
    p.pan.value = v;
    if (to)
      p.connect(to);
    return p;
  }

  // Moves a parameter without a step. Changes too small to hear are left out: they cost more than they bring. A number that is none must not stop the game.
  to(p, v, tau = .03) {
    const was = p.goal;
    if (!Number.isFinite(v) || was !== undefined && Math.abs(v - was) <= Math.abs(was) * .004 + 1e-5)
      return;
    p.goal = v;
    p.setTargetAtTime(v, this.now, tau);
  }

  // A blow: engines, road and music step back by `depth` 0..1 and return, so it is felt without being louder.
  duck(depth) {
    const t = this.now;
    for (const [g, k, hold, back] of [[this.under.gain, .65, .10, .16], [this.bus.music.gain, 1, .30, .45]]) {
      g.cancelScheduledValues(t);
      g.setTargetAtTime(1 - depth * k, t, .008);
      g.setTargetAtTime(1, t + hold, back);
    }
  }

  // Called once a frame of a race. Without it the race fades out within half a second: a pause and a hidden tab need no other care.
  breathe() {
    const g = this.life.gain, t = this.now;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(1, t, .04);
    g.setTargetAtTime(0, t + .35, .10);
  }

  // Workers that calculate the sounds; at most two orders each, so an urgent one does not wait behind a long queue.
  hire() {
    this.workers = [];
    const n = (navigator.hardwareConcurrency || 2) > 4 ? 2 : 1;
    try {
      for (let i = 0; i < n; i++) {
        const w = new Worker(new URL('./forge.js', import.meta.url), { type: 'module' });
        w.jobs = 0;
        w.onmessage = ({ data }) => this.finish(w, data.n, data.sound);
        w.onerror = () => this.fire();
        this.workers.push(w);
      }
    }
    catch {
      this.workers = [];
    }
  }
  // Workers do not run here: the page does the work itself, one sound at a time.
  fire() {
    this.workers.forEach(w => w.terminate());
    this.workers = [];
    this.queue.push(...this.busy.values());
    this.busy.clear();
    this.feed();
  }
  // Returns the sound { buffer, rpm, note } at once if it is ready, else a promise of it. rank: smaller comes first.
  order(rank, ...order) {
    const key = order.join(':'), was = this.sounds.get(key);
    if (was) {
      const job = this.queue.find(j => j.key === key);
      if (job)
        job.rank = Math.min(job.rank, rank);
      return was;
    }
    const p = new Promise(done => this.queue.push({ n: ++this.count, key, order, rank, done }));
    this.sounds.set(key, p);
    this.feed();
    return p;
  }
  // The sound if it is there, else nothing.
  has(...order) {
    const s = this.sounds.get(order.join(':'));
    return s?.buffer ? s : null;
  }
  feed() {
    this.queue.sort((a, b) => a.rank - b.rank || a.n - b.n);
    if (this.workers.length) {
      for (const w of this.workers)
        while (w.jobs < 2 && this.queue.length) {
          const job = this.queue.shift();
          w.jobs++;
          this.busy.set(job.n, job);
          w.postMessage({ n: job.n, rate: this.rate, order: job.order });
        }
      return;
    }
    if (this.slow || !this.queue.length)
      return;
    this.slow = setTimeout(async () => {
      const { make } = await import('./forge.js'), job = this.queue.shift();
      this.slow = 0;
      if (job)
        this.deliver(job, make(this.rate, job.order));
      this.feed();
    }, 30);
  }
  finish(w, n, sound) {
    const job = this.busy.get(n);
    this.busy.delete(n);
    w.jobs--;
    if (job)
      this.deliver(job, sound);
    this.feed();
  }
  deliver(job, { ch, rate, ...more }) {
    const buffer = this.ac.createBuffer(ch.length, ch[0].length, rate);
    ch.forEach((x, i) => buffer.copyToChannel(x, i));
    const sound = { buffer, ...more };
    this.sounds.set(job.key, sound);
    job.done(sound);
  }

  // A sound that happens once. o: bus, gain, rate, pan, wait in s, low: Hz of a lowpass, rank: 0 may be dropped .. 3 must be heard, wet: share for the echo.
  shoot(sound, { bus = 'hits', gain = 1, rate = 1, pan = 0, wait = 0, low = 0, rank = 1, wet = 0 } = {}) {
    if (!sound?.buffer || gain < .002)
      return null;
    const t = this.now + wait, V = this.voices;
    if (V.length >= MOST) {
      let weak = 0;
      for (let i = 1; i < V.length; i++)
        if (V[i].rank * 4 + V[i].loud < V[weak].rank * 4 + V[weak].loud)
          weak = i;
      if (V[weak].rank > rank)
        return null;
      this.hush(V[weak]);
      V.splice(weak, 1);
    }
    const s = this.ac.createBufferSource(), g = this.gain(gain), p = this.pan(clamp(pan, -1, 1), this.bus[bus]);
    s.buffer = sound.buffer;
    s.playbackRate.value = rate;
    let head = s;
    if (low && low < 16000) {
      const f = this.filter('lowpass', low, .5);
      s.connect(f);
      head = f;
    }
    head.connect(g).connect(p);
    const nodes = [head, g, p];
    if (wet > 0) {
      const w = this.gain(wet * BUSES[bus], this.wet);
      g.connect(w);
      nodes.push(w);
    }
    s.start(t);
    const v = { s, g, rank, loud: gain, nodes };
    s.onended = () => {
      const i = V.indexOf(v);
      if (i >= 0)
        V.splice(i, 1);
      v.nodes.forEach(n => n.disconnect());
    };
    V.push(v);
    return v;
  }
  hush(v, tau = .012) {
    const t = this.now;
    v.g.gain.setTargetAtTime(0, t, tau);
    v.s.stop(t + tau * 7);
  }
}
