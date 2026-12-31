// Where the player hears from, and what the place does to the sound: echoes of houses that pass by, bridges, birds, people.
import { Loop } from './desk.js';
import { HOMES } from './places.js';
import { WALLS } from './walls.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const AIR = 343;

export class Ears {
  constructor() {
    Object.assign(this, { x: 0, z: 0, rx: 1, rz: 0, vx: 0, vz: 0 });
  }
  // The ears sit at the camera and move with the car.
  move(cam, b) {
    const e = cam.matrixWorld.elements, k = Math.hypot(e[0], e[2]) || 1;
    Object.assign(this, { x: cam.position.x, z: cam.position.z, rx: e[0] / k, rz: e[2] / k, vx: b.vx, vz: b.vz });
  }
  // d: metres. near: 1 beside the ears, falls with distance. pan -1 left .. 1 right. back: 1 right behind. shift: how much higher the note arrives (Doppler).
  hear(x, z, vx = 0, vz = 0) {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), nx = dx / (d || 1), nz = dz / (d || 1), side = nx * this.rx + nz * this.rz;
    const shift = clamp((AIR + this.vx * nx + this.vz * nz) / (AIR + vx * nx + vz * nz), .5, 2);
    return { d, near: 1 / (1 + (d / 13) ** 1.4), pan: side * .85 * d / (d + 3), back: Math.max(0, nx * -this.rz + nz * this.rx), shift };
  }
}

const far = c => {
  const n = parseInt(c, 36);
  return n > 34 ? 0 : n;
};

export class Around {
  constructor(desk, track, tr, env) {
    Object.assign(this, { desk, tr, env, home: HOMES[track], walls: WALLS[track], wait: 2, heat: 0 });
    this.build();
    this.load(track);
    this.spots = this.places();
  }
  build() {
    const { desk } = this, { ac } = desk, send = desk.gain(.30);
    desk.bus.motor.connect(send);
    desk.bus.road.connect(send);
    const dull = desk.filter('lowpass', 2800, .5), thin = desk.filter('highpass', 220, .5, dull);
    send.connect(thin);
    // A front on each side answers once, a little later than the car speaks.
    this.sides = [-1, 1].map(s => {
      const pan = desk.pan(s * .9, desk.world), gain = desk.gain(0, pan), late = ac.createDelay(.4);
      late.delayTime.value = .06;
      dull.connect(late).connect(gain);
      return { s, late, gain, pan };
    });
    this.dry = desk.gain(.10, desk.wet);
    dull.connect(this.dry);
    // Under a bridge the sound runs to and fro between two walls.
    this.under = desk.gain(0);
    dull.connect(this.under);
    const roof = desk.gain(1.1, desk.world), pair = [.013, .019].map((t, i) => {
      const late = ac.createDelay(.1), gain = desk.gain(.62), pan = desk.pan(i ? .6 : -.6, roof);
      late.delayTime.value = t;
      late.connect(pan);
      late.connect(gain);
      return { late, gain };
    });
    this.under.connect(pair[0].late);
    this.under.connect(pair[1].late);
    pair[0].gain.connect(pair[1].late);
    pair[1].gain.connect(pair[0].late);
    this.parts = [send, dull, thin, this.dry, this.under, roof, ...this.sides.flatMap(s => [s.late, s.gain, s.pan]), ...pair.flatMap(p => [p.late, p.gain])];
  }
  async load(track) {
    const { desk, home } = this;
    Promise.resolve(desk.order(1, 'echo', home.echo)).then(s => this.room(s));
    home.calls.forEach((c, k) => desk.order(6, 'call', c, k));
    const bed = await desk.order(3, 'bed', track);
    if (this.gone)
      return;
    this.bed = new Loop(desk, bed, desk.bus.place);
    const folk = await Promise.all([0, 1].map(loud => desk.order(3, 'crowd', loud)));
    if (!this.gone)
      [this.talk, this.cheer] = folk.map(s => new Loop(desk, s, desk.bus.place));
  }
  room(sound) {
    if (!this.gone)
      this.desk.echo.buffer = sound.buffer;
  }
  // Where people stand: at the start and on the outer side of the sharpest bends.
  places() {
    const { tr, env } = this, { N, K, ds } = tr, spots = [{ i: 0, side: 0, k: 1 }];
    if (!env.rail || env.night) {
      const by = Array.from(K, (k, i) => [Math.abs(k), i]).sort((a, b) => b[0] - a[0]);
      for (const [k, i] of by)
        if (k > 1 / 70 && spots.length < 5 && spots.every(s => Math.abs((i - s.i + N * 1.5) % N - N / 2) * ds > 170))
          spots.push({ i, side: K[i] > 0 ? 1 : -1, k: .7 });
    }
    return spots;
  }

  run(dt, race) {
    const { desk, tr } = this, b = race.me.b, s = b.i + (b.f || 0), v = Math.hypot(b.vx, b.vz);
    const along = Math.sign(Math.sin(b.h) * tr.TX[b.i] + Math.cos(b.h) * tr.TZ[b.i]) || 1;
    this.echoes(b, s, along);
    this.people(dt, race, s, v, along);
    this.bed?.set(.55 * (1 - .55 * ramp(v, 8, 45)), 1, 0, .3);
    this.wait -= dt;
    if (this.wait < 0) {
      const { calls, gap } = this.home, k = Math.random() * calls.length | 0, quiet = 1 - .5 * ramp(v, 10, 50);
      this.wait = gap * (.4 + Math.random() * 1.3);
      desk.shoot(desk.has('call', calls[k], k), {
        bus: 'place', rank: 0, wet: .5,
        gain: (.14 + Math.random() * .26) * quiet, rate: .9 + Math.random() * .22, pan: Math.random() * 1.8 - .9, low: 3000 + Math.random() * 9000,
      });
    }
  }
  echoes(b, s, along) {
    const { desk, walls, tr } = this;
    if (!walls)
      return;
    const n = walls.l.length, at = Math.floor(s / tr.N * n) % n, k = walls.soft || 1;
    for (const side of this.sides) {
      const left = side.s * along < 0, dist = far((left ? walls.l : walls.r)[at]), gap = dist ? Math.max(1.5, dist + (left ? b.d : -b.d)) : 0;
      desk.to(side.gain.gain, gap ? k * 3 / (1 + gap / 7) : 0, .022);
      if (gap)
        desk.to(side.late.delayTime, Math.min(.38, 2 * gap / AIR + .004), .5);
    }
    desk.to(this.under.gain, walls.up?.some(([a, b]) => at >= a && at <= b) ? 1.8 : 0, .035);
  }
  people(dt, race, s, v, along) {
    if (!this.cheer)
      return;
    const { tr } = this, half = tr.N / 2;
    let near = 0, side = 0;
    for (const p of this.spots) {
      const gap = ((p.i - s + tr.N * 1.5) % tr.N - half) * tr.ds, g = p.k * Math.exp(-((gap / 48) ** 2));
      if (g > near) {
        near = g;
        side = p.side * along * .6;
      }
    }
    // They wait, they shout when the lamps change, and again for everyone who passes.
    const hot = race.t < -1.2 ? .22 : race.t < 6 || race.me.done ? 1 : .55 + .45 * ramp(v, 15, 50);
    this.heat += (hot - this.heat) * Math.min(1, dt * 3);
    this.cheer.set(near * this.heat * .62, 1, side, .12);
    this.talk.set(near * (1 - this.heat) * .5 + .03, 1, 0, .2);
  }
  free() {
    this.gone = true;
    [this.bed, this.talk, this.cheer].forEach(l => l?.free());
    this.desk.bus.motor.disconnect(this.parts[0]);
    this.desk.bus.road.disconnect(this.parts[0]);
    this.parts.forEach(p => p.disconnect());
  }
}
