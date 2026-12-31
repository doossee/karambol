// Sounds of weapons that last: balls under way, the push of a boost, the cushion around a car, the pull of the magnet.
import { Loop } from './desk.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const VOICES = 3;

export class Arms {
  constructor(desk, ears) {
    Object.assign(this, { desk, ears, loops: {}, flights: [], links: [], since: 0 });
    for (const n of ['rush', 'shield', 'hum'])
      this.loop(n);
    this.fly();
  }
  async loop(name) {
    const { desk } = this, sound = await desk.order(2, 'loop', name);
    if (this.gone)
      return;
    this.loops[name] = new Loop(desk, sound, desk.bus.hits);
  }
  async fly() {
    const { desk } = this, sound = await desk.order(2, 'loop', 'flight');
    if (this.gone)
      return;
    this.flights = Array.from({ length: VOICES }, () => new Loop(desk, sound, desk.bus.hits, 6000));
  }
  put(name, ...how) { this.loops[name]?.set(...how); }
  // Two cars tied together for T seconds.
  link(e, T) { this.links.push({ ids: [e.id, e.to], left: T }); }

  run(dt, race) {
    const { ears } = this, me = race.me, b = me.b, v = Math.hypot(b.vx, b.vz);
    this.put('rush', (b.bst || 0) * .62, .82 + .4 * v / 70, 0, .05);
    this.put('shield', me.sh > 0 && !me.dead ? .16 : 0, me.sh > 0 && me.sh < 1.2 ? .94 + .06 * Math.sin(me.sh * 40) : 1, 0, .08);
    let hum = 0, side = 0;
    this.links = this.links.filter(l => (l.left -= dt) > 0);
    for (const l of this.links) {
      const mine = l.ids.includes(race.myId), at = l.ids.map(id => race.cars.get(id)).find(c => c && !c.me);
      const h = at ? ears.hear(at.b.x, at.b.z) : null, g = Math.min(1, l.left / .25) * (mine ? .5 : h ? .4 * h.near : 0);
      if (g > hum) {
        hum = g;
        side = h ? h.pan * .6 : 0;
      }
    }
    this.pull = hum ? Math.min(1, (this.pull || 0) + dt * .6) : 0;
    this.put('hum', hum, 1.1 + 1.0 * this.pull, side);
    this.flight(race);
  }
  // The nearest balls keep a voice each until they are gone.
  flight(race) {
    const { desk, ears, flights } = this;
    if (!flights.length)
      return;
    const moving = [...race.shots.values()].filter(s => Math.hypot(s.vx, s.vz) > 8).map(s => ({ s, h: ears.hear(s.x, s.z, s.vx, s.vz) }));
    const near = moving.filter(o => o.h.d < 90).sort((a, b) => a.h.d - b.h.d).slice(0, VOICES);
    for (const f of flights)
      if (f.shot && !near.some(o => o.s === f.shot))
        f.shot = null;
    for (const o of near) {
      const f = flights.find(k => k.shot === o.s) || flights.find(k => !k.shot);
      if (!f)
        continue;
      f.shot = o.s;
      const big = o.s.kind === 'bitok' ? 1 : .72, speed = Math.hypot(o.s.vx, o.s.vz);
      f.set(big * 1.3 / (1 + (o.h.d / 5) ** 1.35), o.h.shift * (o.s.kind === 'bitok' ? .85 : 1.2) * (.7 + speed / 200), o.h.pan, .025);
      desk.to(f.low.frequency, clamp(14000 / (1 + o.h.d / 14), 900, 14000), .04);
    }
    for (const f of flights)
      if (!f.shot)
        f.set(0);
  }
  free() {
    this.gone = true;
    [...Object.values(this.loops), ...this.flights].forEach(l => l.free());
  }
}
