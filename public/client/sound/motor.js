// Engines that run: the player's own with everything that hangs on it, and simpler ones for the cars around.
// The loops of one engine hold whole turns and start together, so they stay in step and can be blended like one sound.
import { CARS } from '../../shared/cars.js';
import { Loop } from './desk.js';
import { MOTORS } from './engines.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);

// Loops of the player's engine: share of the red line, throttle, seconds. Rivals make do with fewer and in mono.
const OWN = [[0, .2, 2.4], [.32, 1, 1.3], [.48, 1, 1.2], [.66, 1, 1.1], [.88, 1, 1.1], [.36, 0, 1.3], [.60, 0, 1.2], [.86, 0, 1.1]];
const FAR = [[0, .2, 1.6], [.46, 1, .9], [.86, 1, .8], [.55, 0, .9]];
export const ownLoops = id => OWN.map(([s, l, t]) => ['turn', id, s, l, t, 0]);
export const farLoops = id => FAR.map(([s, l, t]) => ['turn', id, s, l, t, 1]);

// body: resonances of the car around the engine [Hz, Q, dB]. bright: Hz the tail lets through at idle and at full power. grit: how hard it drives the air.
// loud: level against the others. whistle: turbo [level, its rate at full speed, seconds to spool]. dump: what the turbo does when the throttle shuts.
// teeth: straight gears. bang: pops after lifting, 0..1. snap: sound of a gear going in. dart: how fast the needle moves without load.
const VOICE = {
  strizh: { body: [[190, 1.2, 2], [1050, 1.2, 4], [2900, 1.4, 3]], bright: [2600, 9500], grit: 1.2, loud: 1.02, bang: .25, snap: 'shift', dart: 1.25 },
  kometa: { body: [[240, 1, 1], [1500, .9, 4], [3600, 1.2, 5]], bright: [2800, 14000], grit: 1.5, loud: .95, bang: .35, snap: 'dog', dart: 1.6, teeth: .12 },
  gyurza: { body: [[165, 1.1, 3], [620, 1.3, 4], [1900, 1.2, 2]], bright: [2200, 9000], grit: 1.4, loud: 1.05, whistle: [.30, 1.15, .30], dump: 'sigh', bang: .35, snap: 'shift', dart: 1.3 },
  mayatnik: { body: [[130, 1.1, 3], [480, 1.1, 3], [1650, 1, 4]], bright: [2400, 10500], grit: 1.6, loud: .93, whistle: [.62, 1.0, .55], dump: 'flutter', bang: .5, snap: 'shift', dart: 1.1 },
  bars: { body: [[110, 1.1, 3], [360, 1.1, 2], [1250, 1.1, 3]], bright: [2000, 8500], grit: 1.3, loud: 1.05, bang: .3, snap: 'shift', dart: 1 },
  kochevnik: { body: [[150, 1, 2], [540, 1.2, 4], [2100, 1.1, 5]], bright: [2600, 11000], grit: 1.8, loud: .89, whistle: [.5, 1.05, .42], dump: 'sigh', bang: 1, snap: 'dog', dart: 1.2, teeth: .34 },
  molot: { body: [[82, 1.2, 4], [250, 1.1, 3], [900, 1, 3]], bright: [1700, 7800], grit: 1.8, loud: .98, bang: .5, snap: 'shift', dart: .8 },
  kaban: { body: [[68, 1.2, 4], [210, 1.1, 3], [700, 1.1, 2]], bright: [1500, 5200], grit: 1.5, loud: 1.06, whistle: [.42, .72, .85], dump: 'sigh', bang: .05, snap: 'shift', dart: .6 },
};

const SOFT = {};
// A gentle bend for loud waves; k: how gentle it is not.
const bend = k => SOFT[k] ||= Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * k * 2) / Math.tanh(k * 2));

// The set of loops of one engine, blended by speed and throttle.
class Loops {
  constructor(desk, sounds, plan, red, to) {
    this.desk = desk;
    this.red = red;
    this.turns = desk.ac.createConstantSource();
    this.turns.offset.value = 0;
    this.parts = sounds.map((s, i) => {
      const src = desk.ac.createBufferSource(), gain = desk.gain(0, to), rate = desk.gain(1 / s.rpm);
      src.buffer = s.buffer;
      src.loop = true;
      src.playbackRate.value = 0;
      this.turns.connect(rate).connect(src.playbackRate);
      src.connect(gain);
      return { src, gain, rate, at: s.rpm, on: plan[i][1], g: 0 };
    });
    this.pull = this.parts.filter(p => p.on > 0);
    this.roll = [this.parts[0], ...this.parts.filter(p => p.on === 0)];
    const t = desk.now + .02;
    this.turns.start(t);
    this.parts.forEach(p => p.src.start(t));
  }
  blend(list, rpm, level) {
    let i = 0;
    while (i < list.length - 2 && rpm > list[i + 1].at)
      i++;
    const k = clamp((rpm - list[i].at) / (list[i + 1].at - list[i].at), 0, 1) * Math.PI / 2;
    list[i].g += level * Math.cos(k);
    list[i + 1].g += level * Math.sin(k);
  }
  // x: speed as a share of the red line; load 0..1.
  set(x, load, tau) {
    const rpm = x * this.red, { desk } = this;
    for (const p of this.parts)
      p.g = 0;
    this.blend(this.pull, rpm, Math.sqrt(load));
    this.blend(this.roll, rpm, Math.sqrt(1 - load));
    for (const p of this.parts)
      desk.to(p.gain.gain, p.g < .004 ? 0 : p.g, tau);
    desk.to(this.turns.offset, rpm, tau);
  }
  free() {
    this.turns.stop();
    this.turns.disconnect();
    for (const p of this.parts) {
      p.src.stop();
      p.src.disconnect();
      p.gain.disconnect();
      p.rate.disconnect();
    }
  }
}

// Speeds of the gears, as in physics.js.
const ratioOf = spec => (spec.top * 1.03 / spec.v1) ** (1 / (spec.gears - 1));
function needle(spec, ratio, gear, v) {
  const x = v / (spec.v1 * ratio ** (gear - 1));
  // The last gear is long: at top speed the engine sings below its limit, so a boost has somewhere to go.
  const from = .985 / ratio;
  return gear === spec.gears && x > from ? from + (x - from) * .74 : x;
}

export class Motor {
  constructor(desk, id, sounds, to) {
    const V = this.v = VOICE[id], M = MOTORS[id];
    Object.assign(this, { desk, id, idle: M.idle / M.red, lump: M.lump, rev: M.idle / M.red, load: 0, spool: 0, gear: 1 });
    Object.assign(this, { was: 0, late: 0, held: 0, pops: 0, popAt: 0, clock: 0 });
    this.spec = CARS.find(c => c.id === id);
    this.ratio = ratioOf(this.spec);
    this.out = desk.gain(0, to);
    this.tail = desk.filter('lowpass', 3000, .5, this.out);
    let head = this.tail;
    for (const [f, q, db] of V.body) {
      const b = desk.filter('peaking', f, q, head);
      b.gain.value = db;
      head = b;
    }
    const soft = desk.ac.createWaveShaper();
    soft.curve = bend(V.grit);
    soft.connect(head);
    this.mix = desk.gain(.23, soft);
    this.loops = new Loops(desk, sounds, OWN, M.red, this.mix);
    this.sides = {};
    if (V.whistle)
      this.side('spool');
    this.side('teeth');
  }
  async side(name) {
    const sound = await this.desk.order(2, 'loop', name);
    if (this.gone)
      return;
    this.sides[name] = new Loop(this.desk, sound, this.out);
  }

  // One frame. b: body of physics.js, gas: pedal 0..1, wait: the lamps are still red. Returns nothing; reads: rev, load, spool.
  run(dt, b, gas, wait, { near = 1, dead = false, bright = 1 } = {}) {
    const { v: V, spec, desk } = this, vf = Math.sin(b.h) * b.vx + Math.cos(b.h) * b.vz, boost = b.boost > 0;
    this.clock += dt;
    let x, load, tau = .018, cut = false;
    if (wait) {
      // Nothing holds the engine: it jumps up, hits its limiter and falls back.
      cut = this.rev > .93 && this.clock % .095 < .042;
      load = cut ? 0 : ramp(gas, .02, .3);
      const goal = gas > .02 ? lerp(this.idle, 1.02, gas ** .7) : this.idle;
      const quick = goal > this.rev ? 5.2 * V.dart : 2.6 * V.dart ** .5;
      x = this.rev + (goal - this.rev) * Math.min(1, dt * quick) - (cut ? dt * 2.6 : 0);
      tau = .012;
    }
    else {
      const g = b.gear, speed = Math.abs(vf);
      if (g !== this.gear)
        this.change(g, b);
      const hold = vf < -.5 ? speed / (spec.v1 * .9) : needle(spec, this.ratio, g, speed);
      // Pulling away the clutch slips, and wheels that spin or hang in the air run ahead of the car.
      const slip = g === 1 ? lerp(this.idle, .62, gas) : 0;
      const loose = b.air ? .14 * gas : clamp((b.spinR - 1) * .5, 0, .22) * gas * (1 - ramp(speed, 30, 60));
      const goal = Math.max(this.idle, hold * (boost ? 1.04 : 1) + loose, slip);
      const free = b.air || loose > .02;
      this.late = Math.max(0, this.late - dt);
      x = this.rev + clamp(goal - this.rev, -dt * (this.late ? 2.4 : speed < 3 ? 1.2 : 6), dt * (free ? 2.6 : 5));
      cut = b.cut > 0;
      load = cut ? 0 : b.thr;
      if (this.held > 0) {
        this.held -= dt;
        load = Math.max(load, .7);
        x += .05;
      }
      if (b.daze > 0 || b.stun > 0)
        load *= this.clock * 11 % 1 < .5 ? .1 : .7;
      if (x > 1.0 && free && this.clock % .095 < .042) {
        load = 0;
        cut = true;
      }
      if (boost && !cut)
        load = 1;
    }
    if (dead)
      load = 0;
    // An uneven idle: the needle hunts, more with a wild camshaft.
    const still = 1 - ramp(x, this.idle * 1.05, this.idle * 1.9);
    x *= 1 + still * this.lump * (.05 * Math.sin(this.clock * 6.9) + .035 * Math.sin(this.clock * 11.3 + 1));
    this.rev = clamp(x, this.idle * .7, 1.10);
    this.load += clamp(load - this.load, -dt * (cut ? 60 : 18), dt * 26);
    this.loops.set(this.rev, clamp(this.load, 0, 1), cut ? .007 : tau);
    this.blow(dt, b, gas, wait);
    const r = this.rev, l = this.load;
    const level = dead ? 0 : (.20 + .80 * r ** .9) * lerp(.46 + .50 * still, 1, l) * V.loud * near * (cut ? .5 : 1);
    desk.to(this.out.gain, level, cut ? .008 : .018);
    desk.to(this.tail.frequency, Math.min(19000, lerp(V.bright[0], V.bright[1], clamp(.12 + r * .35 + l * .55, 0, 1)) * bright), .03);
    this.was = gas;
  }

  // Air and fuel: the turbo, what it lets go, bangs in the pipe.
  blow(dt, b, gas, wait) {
    const { v: V, desk, sides } = this, r = this.rev, l = this.load, push = l * r ** 1.1;
    if (V.whistle) {
      const [k, rate, slow] = V.whistle, was = this.spool;
      this.spool += (push - was) * Math.min(1, dt / (push > was ? slow : slow * .7));
      sides.spool?.set(k * 1.5 * this.spool ** 2, rate * (.34 + .66 * this.spool ** .7));
      const shut = this.was > .5 && gas < .3 || b.cut > 0 && !this.shut && this.gear > 1;
      if (shut && was > .42 && this.clock > (this.nextDump || 0)) {
        const gain = (V.dump === 'flutter' ? 3.4 : 2.2) * was * (b.cut > 0 ? .55 : 1);
        desk.shoot(desk.has('hit', V.dump, Math.random() * 2 | 0), { bus: 'motor', gain, rate: .92 + Math.random() * .16, wet: .25 });
        this.nextDump = this.clock + .5;
      }
      this.shut = b.cut > 0;
    }
    const v = Math.hypot(b.vx, b.vz);
    sides.teeth?.set(wait ? 0 : (V.teeth || .025) * 2.4 * ramp(v, 3, 30) * lerp(.55, 1, l), .25 + v / 34 * (V.teeth ? 1 : .8));
    // Lifting at high speed leaves fuel in the pipes.
    if (this.was > .6 && gas < .25 && r > .5)
      this.pops = V.bang * (.35 + Math.random() * .9) * r;
    if (this.pops > 0) {
      this.pops -= dt * (V.bang > .9 ? .55 : 1.1);
      this.popAt -= dt;
      if (gas > .4)
        this.pops = 0;
      else if (this.popAt <= 0) {
        this.pop(.30 + Math.random() * .5);
        this.popAt = (V.bang > .9 ? .07 : .11) + Math.random() * .16;
      }
    }
  }
  pop(k) {
    const { desk } = this, rate = .9 + Math.random() * .25, pan = Math.random() * .3 - .15, gain = k * (2.7 + 1.8 * this.v.bang);
    desk.shoot(desk.has('backfire', this.id, Math.random() * 4 | 0), { bus: 'motor', gain, rate, pan, wet: .35, rank: 2 });
  }
  change(g, b) {
    const up = g > this.gear, { desk, v: V } = this;
    this.gear = g;
    this.late = up ? b.cut + .05 : 0;
    if (!up)
      this.held = .09;
    const rate = .92 + Math.random() * .16;
    desk.shoot(desk.has('hit', V.snap, Math.random() * 2 | 0), { bus: 'motor', gain: up ? 1.8 : 1.1, rate, wait: up ? b.cut * .7 : 0 });
    if (up && this.load > .7 && Math.random() < V.bang)
      this.pop(.35 + V.bang * .3);
  }
  free() {
    this.gone = true;
    this.desk.to(this.out.gain, 0, .05);
    setTimeout(() => {
      this.loops.free();
      Object.values(this.sides).forEach(l => l.free());
      this.out.disconnect();
    }, 400);
  }
}

// Guesses what the driver of a rival does from how his car moves: only place and speed come over the net.
export class Guess {
  constructor(spec) {
    this.spec = spec;
    this.ratio = ratioOf(spec);
    this.gear = 1;
    this.cut = 0;
    this.x = this.idle = MOTORS[spec.id].idle / MOTORS[spec.id].red;
    this.load = 0;
    this.blip = Math.random() * 1.5;
  }
  run(dt, c, wait) {
    const { spec, ratio } = this, b = c.b, v = Math.abs(Math.sin(b.h) * b.vx + Math.cos(b.h) * b.vz);
    let goal, load;
    this.cut = Math.max(0, this.cut - dt);
    if (wait) {
      this.blip -= dt;
      if (this.blip < -.22)
        this.blip = .35 + Math.random() * 1.3;
      load = this.blip < 0 ? 1 : 0;
      goal = load ? .85 : this.idle;
      this.x += (goal - this.x) * Math.min(1, dt * (load ? 6 : 2.8));
    }
    else {
      const x = v / (spec.v1 * ratio ** (this.gear - 1));
      if (x > .985 && this.gear < spec.gears) {
        this.gear++;
        this.cut = this.gear > 2 ? spec.shift : 0;
      }
      else if (this.gear > 1 && x < .8 / ratio)
        this.gear--;
      load = this.cut > 0 || c.brk > .05 ? 0 : c.ax > -1.5 || v > spec.top * .9 ? 1 : .1;
      goal = Math.max(this.idle, needle(spec, ratio, this.gear, v), this.gear === 1 ? .45 * load * (1 - ramp(v, 2, 8)) : 0);
      this.x += clamp(goal - this.x, -dt * 5, dt * 5);
    }
    this.load += clamp(load - this.load, -dt * 14, dt * 10);
  }
}

// One rival that is near enough to be heard.
export class Other {
  constructor(desk, id, sounds, air, slide, to) {
    this.desk = desk;
    this.pan = desk.pan(0, to);
    this.out = desk.gain(0, this.pan);
    this.low = desk.filter('lowpass', 8000, .4, this.out);
    const soft = desk.ac.createWaveShaper();
    soft.curve = bend(1.3);
    soft.connect(this.low);
    this.mix = desk.gain(.26, soft);
    this.loops = new Loops(desk, sounds, FAR, MOTORS[id].red, this.mix);
    this.air = air && new Loop(desk, air, this.out);
    this.cry = slide && new Loop(desk, slide, this.out);
    this.wet = desk.gain(0, desk.wet);
    this.low.connect(this.wet);
  }
  // how: x, load, shift (Doppler), gain, low, pan, speed, slide.
  set(o) {
    const { desk } = this;
    this.loops.set(o.x * o.shift, o.load, .025);
    desk.to(this.mix.gain, .26 * (.34 + .66 * o.x) * lerp(.55, 1, o.load), .03);
    desk.to(this.out.gain, o.gain, .05);
    desk.to(this.wet.gain, .045 * Math.sqrt(o.gain), .1);
    desk.to(this.low.frequency, o.low, .06);
    desk.to(this.pan.pan, o.pan, .04);
    this.air?.set(.8 * ramp(o.speed, 8, 65) ** 1.4, o.shift * (.6 + o.speed / 110));
    this.cry?.set(.55 * o.slide * ramp(o.speed, 5, 20), o.shift * (.85 + o.speed / 220));
  }
  free() {
    this.desk.to(this.out.gain, 0, .05);
    this.desk.to(this.wet.gain, 0, .05);
    setTimeout(() => {
      this.loops.free();
      this.air?.free();
      this.cry?.free();
      this.pan.disconnect();
      this.wet.disconnect();
    }, 350);
  }
}
