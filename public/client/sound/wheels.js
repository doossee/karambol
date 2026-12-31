// Tyres, road, air and knocks of the player's car.
import { SURF, under } from '../../shared/surface.js';
import { Loop } from './desk.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const WHEELS = [[1.35, -1], [1.35, 1], [-1.35, -1], [-1.35, 1]], BASE = 2.7;

// Loops: how loud at 60 m/s, how the level grows with speed, metres per second at which it was made (0: its note hardly follows the speed).
const LOOP = {
  asphalt: { gain: .60, grow: 1.6 },
  wet: { gain: .75, grow: 1.3 },
  blocks: { gain: 1.05, grow: .9, made: 30 },
  ribs: { gain: 1.5, grow: .7, made: 30 },
  gravel: { gain: 1.05, grow: .8 },
  grass: { gain: 1.0, grow: .9 },
  sand: { gain: .9, grow: .9 },
};
// What each kind of surface is made of: [loop, share, how much larger its stones are than those of the loop].
const MADE = {
  asphalt: [['asphalt', 1]],
  concrete: [['asphalt', 1.2]],
  setts: [['asphalt', .5], ['blocks', 1, 1]],
  slabs: [['asphalt', .8], ['blocks', .5, 3.2]],
  pave: [['asphalt', .7], ['blocks', .7, 2.4]],
  kerb: [['asphalt', .5], ['ribs', .8, 1]],
  strip: [['asphalt', .6], ['ribs', 1, 1]],
  dirt: [['gravel', 1]],
  grass: [['grass', 1], ['gravel', .15]],
  sand: [['sand', 1]],
};

export class Wheels {
  constructor(desk, tr, env, to) {
    Object.assign(this, { desk, tr, env, to, wet: env.w || 0, loops: {}, clock: 0, quiet: 0, hush: 0, joint: -1 });
    const R = tr.road, kinds = new Set(['asphalt', ...Array.from(new Set(R.lay), i => SURF[i].id), SURF[R.side].id]);
    if (R.kerb || R.curb)
      kinds.add('kerb');
    if (R.strip)
      kinds.add('strip');
    const names = new Set([...kinds].flatMap(k => MADE[k].map(m => m[0])));
    if (this.wet > .05)
      names.add('wet');
    for (const n of names)
      this.loop(n);
    for (const n of ['wind', 'slide', 'scrub', 'scrape'])
      this.loop(n);
  }
  async loop(name) {
    const { desk } = this, sound = await desk.order(1, 'ground', name);
    if (this.gone)
      return;
    this.loops[name] = new Loop(desk, sound, this.to);
  }
  put(name, ...how) { this.loops[name]?.set(...how); }

  run(dt, b, spec, dead) {
    const { tr, env, wet } = this, v = dead ? 0 : Math.hypot(b.vx, b.vz), sh = Math.sin(b.h), ch = Math.cos(b.h), i = b.i, tx = tr.TX[i], tz = tr.TZ[i];
    const fs = ch * tx - sh * tz, rs = ch * tz + sh * tx, down = b.air ? 0 : 1, sum = {};
    this.clock += dt;
    // Every wheel sings of what it runs on; left and right are heard apart.
    for (const [lon, side] of WHEELS) {
      const kind = SURF[under(tr, i, b.d + lon * fs + side * spec.track / 2 * rs)].id;
      for (const [name, share, size = 1] of MADE[kind]) {
        const s = sum[name] ||= { l: 0, r: 0, size };
        s[side < 0 ? 'l' : 'r'] += share / 2;
        s.size = Math.max(s.size, size);
      }
    }
    const slip = this.slip(b, v, down, spec);
    for (const name in this.loops) {
      const o = LOOP[name], s = sum[name];
      if (!o || name === 'wet')
        continue;
      const g = s ? Math.sqrt((s.l * s.l + s.r * s.r) / 2) : 0;
      const loose = name === 'gravel' || name === 'sand' || name === 'grass' ? 1 + slip * .8 : 1;
      const rate = o.made ? v / o.made / (s?.size || 1) : .82 + .30 * v / 60, pan = s ? (s.r - s.l) / (s.l + s.r) * .55 : 0;
      this.put(name, g * down * o.gain * loose * (v / 60) ** o.grow, rate, pan);
    }
    this.put('wet', wet * down * LOOP.wet.gain * (1 + slip * .7) * (v / 60) ** LOOP.wet.grow, .80 + .30 * v / 60);
    this.put('wind', dead ? 0 : .80 * (v / 66) ** 2.1 * (b.air ? 1.25 : 1), .72 + .42 * v / 66, 0, .08);
    const wall = b.wallT > .02 && !dead ? ramp(v, 2, 32) : 0;
    this.put('scrape', wall * .95, (env.rail === 'steel' ? 1.12 : .84) + v / 260, b.wallS * .5, wall ? .015 : .05);
    this.joints(b, v, down);
  }

  // Rubber: the front wheels scrub when too much is asked of them, the rear ones cry in a slide, under power and with the handbrake.
  // physics.js rarely lets the driven wheels pass their grip, so pulling away they are heard a little before it.
  slip(b, v, down, spec) {
    const firm = (1 - clamp(b.off, 0, 1)) * down, dry = 1 - .72 * this.wet, fast = ramp(v, 4, 14), heavy = ramp(spec.mass, .7, 1.9);
    const brake = ramp(b.brk, .75, 1) * ramp(v, 6, 24) * (.45 + .30 * Math.sin(this.clock * 78));
    const away = b.thr * ramp(v, .5, 2.5) * (1 - ramp(v, 7, 18));
    const front = clamp(ramp(Math.abs(b.uf), .80, 1.02) * ramp(v, 10, 26) + brake * 1.9 + away * .45, 0, 1);
    const spin = Math.max(ramp(b.spinR, 1, 1.7) * clamp(b.thr + b.hbk, 0, 1) * (1 - .5 * ramp(v, 20, 60)), ramp(b.spinR, .60, 1.05) * away);
    const rear = clamp(Math.max(b.slide * fast, spin, b.hbk * ramp(v, 3, 10)), 0, 1);
    const live = .82 + .18 * Math.sin(this.clock * 9.7) * Math.sin(this.clock * 4.3 + 1);
    this.put('scrub', front * firm * dry * .80 * live, 1.12 - .22 * heavy + .16 * ramp(v, 10, 60), 0, .05);
    const cry = .98 - .20 * heavy + .22 * ramp(v, 8, 55) + .08 * (rear - .5) - .10 * spin;
    this.put('slide', rear ** 1.3 * firm * dry * 1.35 * live, cry, clamp(-(b.dir || 0) * b.slide * .25, -.3, .3), .05);
    return Math.max(rear, front * .5);
  }

  // Joints of a raised road: two axles, two knocks.
  joints(b, v, down) {
    const { tr, desk } = this, R = tr.road;
    if (!R.spans)
      return;
    const n = Math.floor((b.i + b.f) / tr.N * R.spans);
    if (n !== this.joint && this.joint >= 0 && down && v > 4)
      for (const wait of [0, BASE / v])
        desk.shoot(desk.has('hit', 'thump', n % 4), { bus: 'road', gain: .32 * ramp(v, 0, 40), rate: 1.15 + (n % 3) * .05, wait, rank: 0 });
    this.joint = n;
  }

  // Every step of the physics: knocks that last one step only.
  step(b) {
    const { desk, env } = this, t = desk.now;
    if (b.land > 1.1 && t > this.hush) {
      this.hush = t + .18;
      const k = ramp(b.land, 1, 9);
      desk.shoot(desk.has('hit', 'land', Math.random() * 2 | 0), { gain: .15 + .85 * k, rate: 1.08 - .16 * k, rank: 2, wet: .05 });
    }
    if (b.thump > .9 && t > this.quiet) {
      this.quiet = t + .05;
      const gain = .10 + .55 * ramp(b.thump, .8, 7), rate = .86 + Math.random() * .3, pan = Math.random() * .4 - .2;
      desk.shoot(desk.has('hit', 'thump', Math.random() * 4 | 0), { bus: 'road', gain, rate, pan, rank: 1 });
    }
    if (b.hitWall > 1.2 && t > (this.wallAt || 0)) {
      this.wallAt = t + .12;
      const k = ramp(b.hitWall, 1, 24), what = b.hitWall < 4 ? 'tap' : env.rail === 'steel' ? 'steel' : 'stone';
      desk.shoot(desk.has('hit', what, Math.random() * 3 | 0), { gain: .25 + 1.05 * k, rate: 1.10 - .22 * k, pan: b.wallS * .45, rank: 2, wet: .12 });
      return b.hitWall;
    }
    return 0;
  }
  free() {
    this.gone = true;
    Object.values(this.loops).forEach(l => l.free());
  }
}
