import { newPlace, place, smooth, under } from '../shared/surface.js';
import { AX } from './carmodel.js';
import { card, GRIT, PUFF } from './fxcards.js';
import { RUBBER, RUT } from './fxmarks.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// Dust of each track, linear colour: loess, stone dust, sand, city dirt, wet earth, red rock.
const DUST = { samarkand: [.60, .49, .35], paris: [.52, .49, .44], dubai: [.70, .56, .39], tokyo: [.34, .35, .38],
  newyork: [.44, .43, .41], alps: [.36, .32, .26], monument: [.56, .27, .15], rio: [.55, .47, .38] };
const GRASS = [.16, .20, .07], EARTH = [.20, .15, .10];

const SMOKE = card({ foot: true, clip: PUFF, life: 1.45, size: [.30, 2.0], tint: [.80, .80, .82], alpha: .40, drag: 2.4, rise: .5,
  show: .06, fade: .22, from: .06 });
const TORN = card({ foot: true, clip: PUFF, life: .55, size: [.17, 1.05], tint: [.82, .82, .84], alpha: .52, drag: 3.2, rise: 1.1,
  show: .05, fade: .30, from: .02, to: .8 });
const POWDER = card({ foot: true, clip: PUFF, life: 1.3, size: [.32, 2.2], alpha: .28, drag: 2.0, rise: .25, show: .05, fade: .18, from: .12 });
const TORN_DUST = card({ foot: true, clip: PUFF, life: .5, size: [.20, 1.0], alpha: .40, drag: 3.0, rise: .8, show: .05, fade: .25,
  from: .05, to: .9 });
const CLODS = card({ clip: GRIT, life: .55, size: [.30, .85], alpha: 1, drag: .8, rise: -8, show: .02, fade: .5, spin: 1, long: 1.25 });
const MIST = card({ foot: true, clip: PUFF, life: .6, size: [.26, 1.25], tint: [.66, .70, .75], alpha: .13, drag: 2.2, rise: -.4,
  show: .08, fade: .12, from: .5, long: 1.7 });
const DROPS = card({ clip: GRIT, life: .40, size: [.16, .52], tint: [.42, .46, .50], alpha: .34, drag: 1.2, rise: -7, show: .03,
  fade: .25, spin: .6, long: 2.1 });
// All that far cars leave: single puffs would stand out there like balls.
const HAZE = card({ foot: true, clip: PUFF, life: 1.3, size: [.45, 1.9], alpha: .26, drag: 2.2, rise: .3, show: .10, fade: .20, from: .5 });
const HAZY = 55;
const LOOSE = 7;
const TAIL = [1, .045, .02];

// What the wheels of every car do to the road and the road to the air: smoke, dust by the kind of ground, spray and marks.
export class Tyres {
  constructor(race, { cards, light, marks, low }) {
    this.race = race;
    this.cards = cards;
    this.light = light;
    this.marks = marks;
    this.low = low;
    this.night = !!race.world.env.night;
    this.dust = DUST[race.tr.id] || DUST.paris;
    this.wet = race.world.env.w || 0;
  }
  join(c) {
    c.fx = { L: newPlace(), wheels: Array.from({ length: 4 }, () => ({ on: false, slip: 0 })), smoke: 0, dust: 0, spray: 0, speed: 0 };
  }
  car(c, dt) {
    const { race } = this, { b, g, spec } = c, f = c.fx, tr = race.tr, G = g.position;
    const s = Math.sin(c.vh), k = Math.cos(c.vh), rx = -k, rz = s;
    const v = b.vx * s + b.vz * k, side = b.vx * rx + b.vz * rz, speed = Math.hypot(b.vx, b.vz);
    const eye = race.cam.position, far = Math.hypot(G.x - eye.x, G.z - eye.z);
    f.speed = speed;
    f.v = v;
    if (far > 260)
      return;
    place(tr, G.x, G.z, f.L.i || b.i, f.L);
    const { L } = f, A = AX[c.car] || AX.bars;
    const air = c.me ? b.air : G.y - (c.ge[0] + c.ge[1] + c.ge[2] + c.ge[3]) / 4 > .16;
    // The server tells little about a rival; a hard launch and a locked brake show in its speed.
    const spin = c.me ? clamp((b.spinR - 1) * 1.6, 0, 1) * (speed < 24 ? 1 : .5) : speed < 15 && speed > .4 ? smooth(6, 11, c.ax) : 0;
    const lock = c.me ? (b.hbk > .5 ? 1 : 0) * smooth(2, 9, speed) : 0;
    const drift = Math.max(b.slide, smooth(2.4, 6.5, Math.abs(side))) * smooth(5, 12, speed);
    const brake = (c.me ? b.brk : c.brk) > .8 ? smooth(15, 34, speed) * .5 : 0;
    const rear = Math.max(drift, spin, lock, brake * .5), front = Math.max(drift * .45, brake);
    const lean = clamp(side / 7, -1, 1), half = (A.tw || .24) * .47;
    // Tail lights shine through the spray behind a car.
    if (this.wet > .2 && far < 75 && !(c.me && !brake))
      this.light.lamp(G.x - s * (spec.hl + .8), G.y + .8, G.z - k * (spec.hl + .8), 4.2, TAIL, (this.night ? .8 : .2) + brake * 4);
    // Trail of the frame that just passed: cards start spread along it, or fast cars would leave separate puffs.
    for (let j = 0; j < 4; j++) {
      const w = f.wheels[j], back = j > 1, right = j & 1, off = right ? A.x : -A.x, along = A.ax[back ? 1 : 0];
      const x = G.x + s * along + rx * off, z = G.z + k * along + rz * off, y = c.ge[j];
      const d = L.d + (x - G.x) * -L.tz + (z - G.z) * L.tx, kind = under(tr, L.i, d), soft = kind >= LOOSE;
      const load = .62 + .38 * (right ? lean : -lean), slip = air ? 0 : (back ? rear : front) * load;
      w.slip += (slip - w.slip) * Math.min(1, dt * 14);
      const deep = soft ? smooth(1.5, 9, speed) * (.45 + .55 * w.slip) : w.slip > .14 ? w.slip : 0;
      this.marks.wheel(w, x, y + .012, z, rx, rz, half * (soft ? 1.35 : 1), air ? 0 : deep, soft ? RUT : RUBBER);
      if (air || far > 170)
        continue;
      if (soft)
        this.plough(c, f, dt, kind, x, y, z, s, k, speed, w.slip, back, far);
      else {
        if (w.slip > .12)
          this.smoke(c, f, dt, x, y, z, rx, rz, right ? 1 : -1, w.slip, far);
        if (back && this.wet > .2 && speed > 9)
          this.spray(c, f, dt, x, y, z, s, k, speed, far);
        else if (back && kind > 1 && speed > 12)
          this.plough(c, f, dt, kind, x, y, z, s, k, speed * .55, w.slip, back, far);
      }
    }
  }
  // How many cards of a stream are due; the rest is carried over. Fewer when there is much smoke already.
  due(f, key, rate, dt) {
    f[key] += rate * this.cards.room * dt;
    const n = Math.min(4, Math.floor(f[key]));
    f[key] = Math.min(1, f[key] - n);
    return n;
  }
  // Fewer and larger cards for cars far away and on the fast graphics.
  thin(far) { return (this.low ? .45 : 1) * clamp(55 / Math.max(1, far), .25, 1); }
  smoke(c, f, dt, x, y, z, rx, rz, out, slip, far) {
    const { b } = c, thin = this.thin(far), wide = 1 / Math.sqrt(Math.max(.25, thin)), dense = (.35 + .65 * slip) * (1 - this.wet * .6);
    for (let n = this.due(f, 'smoke', 40 * slip * thin, dt); n > 0; n--) {
      // Half of it is torn along by the wheel and shows where it comes from; the other half stays behind as the cloud.
      const torn = far < HAZY && Math.random() < .5, along = torn ? .84 : .32, t = Math.random() * dt,
        push = out * (.5 + Math.random() * (torn ? .9 : 1.6));
      this.cards.add(torn ? TORN : far < HAZY ? SMOKE : HAZE, x - b.vx * t, y + .16, z - b.vz * t, b.vx * along + rx * push,
        .35 + Math.random() * .7, b.vz * along + rz * push, (.75 + slip * .5) * wide, dense, .7 + slip * .5, SMOKE.tint);
    }
  }
  plough(c, f, dt, kind, x, y, z, s, k, speed, slip, back, far) {
    const { b } = c, thin = this.thin(far), wide = 1 / Math.sqrt(Math.max(.25, thin)), hard = kind < LOOSE, grass = kind === 8;
    const amount = smooth(3, 26, speed) * (hard ? .14 : grass ? .4 : 1) + slip * (hard ? .2 : .6);
    const tint = grass ? EARTH : this.dust;
    for (let n = this.due(f, 'dust', 21 * amount * thin * (back ? 1 : .35), dt); n > 0; n--) {
      const t = Math.random() * dt, a = (Math.random() - .5) * 2.4, torn = far < HAZY && Math.random() < .5, along = torn ? .72 : .24;
      this.cards.add(torn ? TORN_DUST : far < HAZY ? POWDER : HAZE, x - b.vx * t, y + .18, z - b.vz * t, b.vx * along - k * a,
        .5 + Math.random() * .9, b.vz * along + s * a, (.7 + amount * .5) * wide, (hard ? .30 : .5 + .5 * amount) * (c.me ? .85 : 1),
        .7 + amount * .5, tint);
      if (!hard && far < 60 && Math.random() < .55) {
        const up = 1.6 + Math.random() * 2.6;
        this.cards.add(CLODS, x - b.vx * t, y + .15, z - b.vz * t, b.vx * .55 - s * 3 - k * a * .5, up, b.vz * .55 - k * 3 + s * a * .5,
          .6 + Math.random() * .7, .9, 1, grass ? GRASS : tint);
      }
    }
  }
  spray(c, f, dt, x, y, z, s, k, speed, far) {
    const { b } = c, thin = this.thin(far), wide = 1 / Math.sqrt(Math.max(.25, thin)), much = this.wet * smooth(8, 42, speed);
    // The player's own spray hangs right before the eye, where a few cards already fill the picture.
    for (let n = this.due(f, 'spray', (c.me ? 20 : 34) * much * thin, dt); n > 0; n--) {
      const t = Math.random() * dt, a = (Math.random() - .5) * 1.8, up = .8 + Math.random() * 1.9 * much;
      this.cards.add(MIST, x - b.vx * t, y + .14, z - b.vz * t, b.vx * .62 - k * a, up, b.vz * .62 + s * a, (.7 + much * .6) * wide,
        (.45 + .55 * much) * (c.me ? .7 : 1), far < HAZY ? 1 : 1.5);
      if (far < HAZY && Math.random() < .5)
        this.cards.add(DROPS, x - b.vx * t, y + .12, z - b.vz * t, b.vx * .72 - k * a * .6, up + .8, b.vz * .72 + s * a * .6,
          .7 + much * .5, .4 + .5 * much, 1);
    }
  }
}
