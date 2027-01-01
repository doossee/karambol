// Sound of the game. Every sound is calculated here from scratch (sound/*.js): there are no recordings. This file is the only one the rest of the game knows.
// Nothing is heard before the first key or click, because browsers forbid it; without Web Audio the game stays silent and runs as usual.
import { SHELL } from './phone.js';
import { Desk } from './sound/desk.js';
import { Around, Ears } from './sound/around.js';
import { Arms } from './sound/arms.js';
import { Band } from './sound/band.js';
import { Guess, Motor, Other, farLoops, ownLoops } from './sound/motor.js';
import { Wheels } from './sound/wheels.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const RIVALS = 3, AIR = 343;
let desk = null, band = null, stage = null, loud = 1, music = 0, shown = null, resting = 0;

// What sfx() can play. of: name in sound/hits.js, n: how many versions. gain. reach: metres at which it has lost half. rank: with too many voices
// the smallest gives way first. wet: share for the echo. dip: how far engines, road and music step back.
const ui = (of, gain, n = 1) => ({ of, gain, n, bus: 'ui', rank: 3, reach: 20 });
const KINDS = {
  pick: ui('pick', .50, 2), next: ui('next', 1, 2), drop: { ...ui('drop', .46, 2), reach: 8 }, mark: ui('mark', .95, 2),
  beep: ui('beep', .85), go: ui('go', .95), lap: ui('lap', .74), last: ui('last', .42), warn: ui('warn', .36),
  bitok: { of: 'bitok', n: 2, gain: .92, reach: 16, rank: 2, wet: .16, dip: .3 },
  duplet: { of: 'duplet', n: 3, gain: 1.0, reach: 14, rank: 2, wet: .16, dip: .3 },
  razboy: { of: 'razboy', n: 1, gain: .85, reach: 32, rank: 3, wet: .22, dip: .6 },
  magnit: { of: 'magnit', n: 1, gain: .72, reach: 14, rank: 2, wet: .10, dip: .2 },
  luza: { of: 'luza', n: 1, gain: .95, reach: 12, rank: 2, wet: .10 },
  ryvok: { of: 'ryvok', n: 1, gain: .74, reach: 14, rank: 2, wet: .12, dip: .2 },
  bort: { of: 'bort', n: 1, gain: .70, reach: 12, rank: 2, wet: .08, dip: .2 },
  pit: { of: 'pit', n: 1, gain: 1.2, reach: 10, rank: 2, wet: .08, dip: .2 },
  boom: { of: 'boom', n: 3, gain: .95, reach: 30, rank: 3, wet: .30, dip: .6 },
  crack: { of: 'crack', n: 3, gain: .85, reach: 22, rank: 2, wet: .25, dip: .4 },
  sunk: { of: 'sunk', n: 1, gain: .60, reach: 14, rank: 1, wet: .12 },
  tock: { of: 'tock', n: 4, gain: .62, reach: 15, rank: 1, wet: .30 },
  block: { of: 'block', n: 2, gain: .72, reach: 14, rank: 2, wet: .16, dip: .3 },
  tap: { of: 'tap', n: 3, gain: .85, reach: 9, rank: 1, wet: .08 },
  bump: { of: 'bump', n: 3, gain: .82, reach: 14, rank: 2, wet: .15 },
  smash: { of: 'smash', n: 3, gain: 1, reach: 22, rank: 3, wet: .24, dip: .5 },
  wreck: { of: 'wreck', n: 2, gain: 1.1, reach: 44, rank: 3, wet: .34, dip: .75 },
};

// The race that is heard now.
class Stage {
  constructor(race) {
    const { tr, world: { env }, me, cfg } = race;
    Object.assign(this, { race, guesses: new Map(), others: [], heavy: 0 });
    this.ears = new Ears();
    this.wheels = new Wheels(desk, tr, env, desk.bus.road);
    this.arms = new Arms(desk, this.ears);
    this.around = new Around(desk, cfg.track, tr, env);
    this.city = !env.wild;
    this.engine(me.spec.id);
    for (const c of race.cars.values())
      if (!c.me) {
        this.guesses.set(c, new Guess(c.spec));
        farLoops(c.spec.id).forEach(o => desk.order(2, ...o));
      }
  }
  async engine(id) {
    const loops = await Promise.all(ownLoops(id).map(o => desk.order(0, ...o)));
    if (this.gone)
      return;
    this.motor = new Motor(desk, id, loops, desk.bus.motor);
    for (let k = 0; k < 4; k++)
      desk.order(2, 'backfire', id, k);
  }

  run(dt, inp) {
    const { race, ears, motor } = this, { me } = race, b = me.b, wait = race.t < 0, dead = me.dead > 0;
    ears.move(race.cam, b);
    motor?.run(dt, b, inp.gas, wait, { dead, bright: race.look ? .45 : 1 });
    this.wheels.run(dt, b, me.spec, dead || wait);
    this.arms.run(dt, race);
    this.around.run(dt, race);
    this.rivals(dt, wait);
    // After the own wreck the world comes back slowly, as if through cotton wool.
    this.dull = Math.max(0, (this.dull || 0) - dt);
    desk.to(desk.world.frequency, this.dull ? 700 + 19000 * (1 - ramp(this.dull, 0, .9)) ** 3 : 20000, .06);
  }

  // The nearest cars get an engine each. One that has it keeps it until another is clearly nearer, or voices would flicker.
  rivals(dt, wait) {
    const { race, ears, others } = this, { tr } = race, mine = race.me.b.i, list = [];
    for (const [c, g] of this.guesses) {
      g.run(dt, c, wait);
      const b = c.b, h = ears.hear(b.x + c.ex, b.z + c.ez, b.vx, b.vz), has = others.find(o => o.c === c);
      if (!c.dead && h.d < 130)
        list.push({ c, g, h, order: h.d * (has ? .72 : 1), has });
    }
    list.sort((a, b) => a.order - b.order);
    list.length = Math.min(list.length, RIVALS);
    for (const o of others.filter(o => !list.some(l => l.has === o))) {
      o.voice.free();
      others.splice(others.indexOf(o), 1);
    }
    for (const l of list) {
      if (!l.has) {
        const loops = farLoops(l.c.spec.id).map(o => desk.has(...o));
        if (loops.some(s => !s))
          continue;
        l.has = { c: l.c, voice: new Other(desk, l.c.spec.id, loops, desk.has('ground', 'asphalt'), desk.has('ground', 'slide'), desk.bus.others) };
        others.push(l.has);
      }
      const { h, g, c } = l, gap = Math.abs((c.b.i - mine + tr.N * 1.5) % tr.N - tr.N / 2) * tr.ds;
      // Around a corner the way along the road is much longer than the straight line: houses stand between.
      const hid = h.d > 15 ? ramp(gap / h.d, 1.25, 2) * (this.city ? 1 : .35) : 0, v = Math.hypot(c.b.vx, c.b.vz);
      l.has.voice.set({
        x: g.x, load: clamp(g.load, 0, 1), shift: h.shift, speed: v, slide: c.b.slide || 0, pan: h.pan,
        gain: 1.05 / (1 + (h.d / 8) ** 1.3) * (1 - .55 * hid) * (c.safe > 0 ? .5 : 1),
        low: Math.max(420, 15000 / (1 + h.d / 22) * (1 - .55 * h.back) * (1 - .8 * hid)),
      });
    }
  }
  free() {
    this.gone = true;
    this.motor?.free();
    this.others.forEach(o => o.voice.free());
    this.wheels.free();
    this.arms.free();
    this.around.free();
  }
}

// Silence costs nothing: a muted game and a hidden page stop the whole context.
function rest() {
  if (!desk)
    return;
  const quiet = !loud || document.hidden;
  desk.to(desk.out.gain, quiet ? 0 : loud * loud, .03);
  clearTimeout(resting);
  if (quiet)
    resting = setTimeout(() => desk.ac.suspend(), 250);
  else
    desk.ac.resume();
}
const tune = () => band?.play(music ? stage ? 'race' : 'menu' : null, stage ? -stage.race.t : 0);

// Called on every key and click: only then may a page make sound.
export function unlock() {
  if (desk) {
    if (desk.ac.state !== 'running')
      rest();
    return;
  }
  // The app of an iPhone is a game that was opened to be heard: its sound does not obey the silent switch, only the settings of the game.
  if (SHELL && navigator.audioSession)
    navigator.audioSession.type = 'playback';
  try {
    desk = new Desk();
  }
  catch {
    return;
  }
  band = new Band(desk);
  for (const { of, n, bus } of Object.values(KINDS))
    for (let k = 0; k < n; k++)
      desk.order(bus === 'ui' ? 1 : 3, 'hit', of, k);
  for (const [of, n] of [['shift', 2], ['dog', 2], ['land', 2], ['thump', 4], ['sigh', 2], ['flutter', 2], ['stone', 3], ['steel', 3]])
    for (let k = 0; k < n; k++)
      desk.order(5, 'hit', of, k);
  document.addEventListener('visibilitychange', rest);
  rest();
  setMusic(music);
}
// Both 0 to 1, as the player hears it: the ear takes a quarter of the power for half as loud.
export function setVolume(v) {
  loud = v;
  rest();
}
export function setMusic(v) {
  music = v;
  desk?.to(desk.score.gain, v * v, .03);
  tune();
}

// race: what drive() reads. Called when the race starts and again on every key, because sound may be locked until then.
export function startEngine(race) {
  if (!desk || stage?.race === race)
    return;
  stopEngine();
  stage = new Stage(race);
  tune();
}
export function stopEngine() {
  if (!stage)
    return;
  stage.free();
  stage = null;
  tune();
}
// Once a frame. race.me.b is the player's body from physics.js, race.cars are all cars, race.shots the balls under way, race.cam the ears, inp the pedals.
export function drive(dt, race, inp) {
  if (stage?.race !== race || desk.ac.state !== 'running')
    return;
  desk.breathe();
  stage.run(dt, inp);
}
// Once a step of the physics: knocks of the road, landings and walls, which last a single step.
export const step = b => {
  const v = stage && desk.ac.state === 'running' ? stage.wheels.step(b) : 0;
  if (v > 5)
    desk.duck(.7 * ramp(v, 2, 18));
};
// Two cars are tied together by the magnet.
export const link = e => stage?.arms.link(e, e.T);

// A sound that happens once. v: how strong it is, 0..1. at: { x, z } where it happens; without it the sound is the player's own.
export function sfx(kind, v = 1, at = null) {
  const K = KINDS[kind];
  if (!K || !desk || desk.ac.state !== 'running' || v < .03)
    return;
  const sound = desk.has('hit', K.of, Math.random() * K.n | 0), t = desk.now;
  if (!sound || t < (K.next || 0))
    return;
  K.next = t + .045;
  let gain = K.gain * v, pan = 0, low = 0, wait = 0, wet = (K.wet || 0) * .6, rate = 1 + (K.bus ? 0 : Math.random() * .10 - .05);
  if (kind === 'warn')
    rate = .84 + .8 * v;
  if (at && stage) {
    const h = stage.ears.hear(at.x, at.z);
    pan = h.pan;
    if (kind === 'warn')
      gain = K.gain * (.45 + .55 * v);
    else {
      gain /= 1 + (h.d / K.reach) ** 1.6;
      low = h.d > 9 ? Math.max(600, 17000 / (1 + h.d / 30)) : 0;
      wait = Math.min(.4, h.d / AIR);
      wet = (K.wet || 0) * (.6 + ramp(h.d, 5, 90));
    }
  }
  desk.shoot(sound, { bus: K.bus || 'hits', gain, rate, pan, low, wait, wet, rank: K.rank });
  if (K.dip && gain > .25)
    desk.duck(K.dip * Math.min(1, gain));
  if (kind === 'wreck' && !at && stage)
    stage.dull = 1.6;
  if (kind === 'last')
    band.final();
}
// How hard two bodies meet decides how it sounds. v: closing speed, m/s.
export function crash(v, at) {
  sfx(v < 7 ? 'tap' : v < 15 ? 'bump' : 'smash', clamp(.35 + v / 26, .4, 1), at);
}

// A car is chosen in the garage: its engine answers with one rev.
export async function show(id) {
  shown = id;
  if (!desk || stage)
    return;
  const loops = await Promise.all(ownLoops(id).map(o => desk.order(0, ...o)));
  if (stage || shown !== id || desk.ac.state !== 'running')
    return;
  const m = new Motor(desk, id, loops, desk.bus.ui), still = { h: 0, vx: 0, vz: 0, boost: 0, cut: 0 };
  let t = 0;
  const clock = setInterval(() => {
    t += .02;
    const over = t > 2.3 || shown !== id || stage;
    m.run(.02, still, t > .35 && t < .62 ? .8 : t > .95 && t < 1.12 ? .55 : 0, true, { near: .5 * ramp(t, 0, .2) * ramp(2.3 - t, 0, .9) });
    if (over) {
      clearInterval(clock);
      m.free();
    }
  }, 20);
}
