import { getTrack, gridSlot, locate } from './tracks.js';
import { carById, ITEMS } from './cars.js';
import { newBody, stepCar, collide, applyHit, botDrive, shove, DT } from './physics.js';
import { spot } from './surface.js';
import { botChoice, fire, fresh, kindOf, moveShots } from './weapons.js';

const LEVEL = { easy: { v: 0.87, fire: 0.35 }, normal: { v: 0.90, fire: 0.75 }, hard: { v: 0.94, fire: 1.3 } };
// The race goes on for SEEN seconds after the last player has finished. FASTEST: m/s, more than any car can do.
const SEEN = 3, FASTEST = 110;
// When it ends for those who are far behind: so long after the first car, which needed `first` seconds.
export const closing = first => first + Math.max(40, first * .3);
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const far = (v, m) => Math.abs(v) > m;
// The return to the track is for a car that stands or faces the wrong way: anywhere else it would be a free boost and a dodge.
export const lost = (b, tr) => Math.hypot(b.vx, b.vz) < 8 || Math.sin(b.h) * tr.TX[b.i] + Math.cos(b.h) * tr.TZ[b.i] < 0;
// Authoritative race: bots, balls, damage, laps. Human cars are driven by their own client
// through setState(); everything that happens to them is sent back as events.
export class World {
  constructor({ track, laps = 3, mode = 'race', time = 180, level = 'normal', players, rng = Math.random }) {
    Object.assign(this, { laps, mode, time, rng, level: LEVEL[level] || LEVEL.normal });
    this.tr = getTrack(track);
    this.t = -4;
    this.events = [];
    this.shots = [];
    this.nextShot = 1;
    this.over = false;
    this.firstDone = this.lastDone = Infinity;
    this.cars = players.map((p, k) => {
      const spec = carById(p.car);
      return { id: p.id, name: p.name, bot: !!p.bot, spec, b: newBody(gridSlot(this.tr, k)), slot: k, hp: spec.hp, items: [], shield: 0, dead: 0, safe: 0,
        lap: -1, done: 0, best: 0, lapAt: 0, score: 0, wrecks: 0, lane: 0, think: rng() * 2, bump: 0, gone: false, last: -1, top: -1, path: 0, heard: 0, at: 0,
        skill: 0.97 + rng() * 0.05 };
    });
    this.balls = this.tr.balls.map(() => ({ k: this.roll(), t: 0 }));
    this.refill = 5 * Math.min(1, 8 / players.length) ** 2; // a taken ball is back after so long, s: sooner in a large field
  }
  roll() {
    const bag = [0, 0, 1, 1, 2, 3, 4, 4, 5, 5, 6, 7];
    return bag[Math.floor(this.rng() * bag.length)];
  }
  car(id) { return this.cars.find(c => c.id === id); }
  emit(e) { this.events.push(e); }
  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }
  prog(c) { return c.lap * this.tr.N + c.b.i + (c.b.f || 0); }
  ranking() {
    return [...this.cars].sort((a, b) => this.mode === 'hunt' ? b.score - a.score || a.slot - b.slot
      : a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : this.prog(b) - this.prog(a));
  }
  // The state of a person's car from their page; t is the time when it was true.
  setState(id, s, t) {
    const c = this.car(id);
    if (!c || c.bot || c.dead || this.t < 0 || !Array.isArray(s) || s.length < 10 || !s.every(Number.isFinite))
      return;
    const b = c.b, step = Math.hypot(s[0] - b.x, s[2] - b.z);
    // What no car can do comes from a broken page.
    if (far(s[1] - this.tr.Y[b.i], 40) || far(s[3], 1e4) || Math.hypot(s[4], s[6]) > FASTEST || far(s[5], 80) || far(s[7], 20) || c.path + step > 90 * this.t + 60)
      return;
    // A page that has not yet seen its respawn keeps sending the old place.
    if (c.safe > 0 && step > 25)
      return;
    const L = locate(this.tr, s[0], s[2], b.i, 30);
    if (far(L.d, this.tr.wall + 3))
      return;
    c.path += step;
    [b.x, b.y, b.z, b.h, b.vx, b.vy, b.vz, b.w] = s;
    b.charge = clamp(s[8], 0, Math.min(100, b.charge + 45 * (this.t - c.heard) + 2));
    b.slide = clamp(s[9], -1, 1);
    b.boost = clamp(s[10] || 0, 0, 10);
    b.st = clamp(s[11] || 0, -1, 1);
    b.brk = clamp(s[12] || 0, 0, 1);
    c.heard = this.t;
    c.at = clamp(Number.isFinite(t) ? t : this.t, this.t - .3, this.t);
    b.y = clamp(b.y, L.y - 2, L.y + 8);
    this.moveTo(c, L);
  }
  moveTo(c, L) {
    const from = c.last < 0 ? c.b.i : c.last, N = this.tr.N;
    c.b.i = L.i;
    c.b.f = L.f;
    c.b.d = L.d;
    c.b.ground = L.y;
    this.crossed(c, from, L.i, N);
  }
  crossed(c, from, to, N) {
    c.last = to;
    if (from > N * 0.75 && to < N * 0.25) {
      c.lap++;
      // Rolling back over the line and forward again is not a lap.
      const first = c.lap > c.top;
      c.top = Math.max(c.top, c.lap);
      if (first && c.lap > 0 && !c.done) {
        const lt = this.t - c.lapAt;
        if (!c.best || lt < c.best)
          c.best = lt;
        this.emit({ k: 'lap', id: c.id, lap: c.lap, time: r2(lt) });
      }
      if (first)
        c.lapAt = this.t;
      if (this.mode === 'race' && c.lap >= this.laps && !c.done) {
        c.done = this.t + 1e-6 * this.cars.filter(x => x.done).length; // two in one step keep their order
        this.firstDone = Math.min(this.firstDone, this.t);
        this.emit({ k: 'done', id: c.id, time: r2(this.t), pos: this.cars.filter(x => x.done).length });
      }
    }
    else if (from < N * 0.25 && to > N * 0.75)
      c.lap--;
  }
  hit(c, by, dmg, fx, w) {
    if (c.dead || c.safe > 0 || c.done)
      return false;
    if (c.shield > 0) {
      c.shield = Math.max(0, c.shield - ({ bitok: 4, luza: 4, razboy: 3, duplet: 1.5, magnit: 99 }[w] || 0));
      this.emit({ k: 'block', id: c.id, by: by?.id, w });
      return false;
    }
    c.hp -= dmg;
    const e = { k: 'hit', id: c.id, by: by?.id ?? null, w, dmg: Math.round(dmg), ...fx };
    this.emit(e);
    if (c.bot)
      applyHit(c.b, e, c.spec.mass);
    if (by && by !== c)
      by.score += Math.round(dmg);
    if (c.hp <= 0)
      this.wreck(c, by, w);
    return true;
  }
  wreck(c, by, w) {
    c.dead = 2.2;
    c.hp = 0;
    c.items = [];
    c.b.vx = c.b.vz = 0;
    c.b.charge = 0;
    if (by && by !== c) {
      by.wrecks++;
      by.score += 50;
    }
    this.emit({ k: 'wreck', id: c.id, by: by?.id ?? null, w });
  }
  respawn(c) {
    const t = this.tr, i = c.b.i, lane = ((c.slot % 4) - 1.5) * t.half * 0.35;
    const p = { ...spot(t, i, lane), i };
    const v = 22;
    c.b = newBody(p);
    c.b.vx = t.TX[i] * v;
    c.b.vz = t.TZ[i] * v;
    c.hp = c.spec.hp;
    c.safe = 2.5;
    c.dead = 0;
    this.emit({ k: 'spawn', id: c.id, p: [p.x, p.y, p.z, p.h, c.b.vx, c.b.vz, i].map(r2) });
  }
  reset(id) {
    const c = this.car(id), since = this.t - (c?.back ?? -99);
    if (c && !c.dead && this.t > 3 && !c.done && !(c.safe > 0) && since > 4 && lost(c.b, this.tr)) {
      const hp = c.hp;
      this.respawn(c);
      c.hp = hp;
      c.back = this.t;
      // Returns in quick succession would otherwise be a shield.
      if (since < 12)
        c.safe = .8;
    }
  }
  // The place of the ball that the player means. Their page may not know yet that the balls have moved up.
  slot(c, i, kind) {
    const is = v => v != null && (kind == null || kindOf(v) === kind);
    return is(c.items[i]) ? i : kind == null ? -1 : c.items.findIndex(is);
  }
  use(id, i = 0, back = false, kind = null) {
    const c = this.car(id);
    if (!c || c.dead || c.done || this.t < 0 || this.over)
      return;
    const slot = this.slot(c, i, kind);
    if (slot < 0)
      return;
    const v = c.items[slot], k = kindOf(v), power = c.b.charge >= 99;
    if (v >= 8)
      c.items[slot] = v - 8;
    else
      c.items.splice(slot, 1);
    if (power)
      c.b.charge = 0;
    this.emit({ k: 'use', id, w: ITEMS[k].id, power, ...(back ? { back: 1 } : {}), ...(v < 8 ? { i: slot } : {}) });
    fire(this, c, k, back, power);
  }
  // Throwing a ball away frees the slot for a better one.
  drop(id, i = 0, kind = null) {
    const c = this.car(id), slot = c && !c.dead && !c.done ? this.slot(c, i, kind) : -1;
    if (slot < 0)
      return;
    const [v] = c.items.splice(slot, 1);
    this.emit({ k: 'drop', id, w: ITEMS[kindOf(v)].id, i: slot });
  }
  self(c, fx) {
    const e = { k: 'fx', id: c.id, ...fx };
    this.emit(e);
    if (c.bot)
      applyHit(c.b, e, c.spec.mass);
  }
  gapTo(a, i) {
    const N = this.tr.N;
    let g = (i - a.b.i + N) % N;
    if (g > N / 2)
      g -= N;
    return g * this.tr.ds;
  }
  gap(a, b) { return this.gapTo(a, b.b.i); }
  bot(c, dt) {
    const { tr } = this, b = c.b;
    c.think -= dt;
    if (c.think <= 0) {
      c.think = 0.45 + this.rng() * 0.5;
      const near = tr.balls.map((q, j) => [((q.s - b.i + tr.N) % tr.N) * tr.ds, j]).filter(([g, j]) => g > 12 && g < 75 && !this.balls[j].t);
      if (near.length && c.items.length < 2) {
        near.sort((p, q) => Math.abs(tr.balls[p[1]].d - b.d) - Math.abs(tr.balls[q[1]].d - b.d));
        c.lane = tr.balls[near[0][1]].d;
      }
      else
        c.lane = (this.rng() - 0.5) * tr.half * 1.1;
      const trap = this.shots.find(s => s.kind === 'luza' && ((s.i - b.i + tr.N) % tr.N) * tr.ds < 60);
      if (trap) {
        const d = locate(tr, trap.x, trap.z, trap.i).d;
        if (Math.abs(d - c.lane) < 3.2)
          c.lane = d > 0 ? d - 5 : d + 5;
      }
      if (c.items.length && this.rng() < this.level.fire * 0.6)
        this.botUse(c);
    }
    // Humans within reach: ease off when far ahead, push when far behind.
    const hs = this.cars.filter(o => !o.bot && !o.done);
    let rub = 1;
    if (hs.length && this.mode === 'race') {
      const lead = (this.prog(c) - Math.max(...hs.map(h => this.prog(h)))) * tr.ds;
      rub = 1 - Math.max(-0.05, Math.min(0.07, lead / 3000));
    }
    const f = this.level.v * c.skill * rub;
    // Blocked by a car that does not move: back off for a second, then pass on the other side.
    c.jam = Math.hypot(b.vx, b.vz) < 1.5 && this.t > 1 && !(c.rev > 0) ? (c.jam || 0) + dt : 0;
    if (c.jam > .8) {
      const m = tr.half - 2;
      c.jam = 0;
      c.rev = 1.1;
      c.think = 2.5;
      c.lane = Math.max(-m, Math.min(m, b.d > 0 ? b.d - 5 : b.d + 5));
    }
    c.rev = Math.max(0, (c.rev || 0) - dt);
    const inp = c.rev > 0 ? { gas: 0, brake: 1, s: 0, hb: false } : botDrive(b, c.spec, tr, c.lane, f);
    stepCar(b, { ...c.spec, top: c.spec.top * f }, inp, dt, tr);
    this.crossed(c, c.last < 0 ? tr.N - 1 : c.last, b.i, tr.N);
  }
  botUse(c) {
    const q = botChoice(this, c);
    if (q)
      this.use(c.id, ...q);
    else if (c.items.length > 2 && this.rng() < .12)
      this.use(c.id, 0);
  }
  crash(a, b, v) {
    if (!(v > 9) || a.bump || b.bump)
      return;
    a.bump = b.bump = 0.7;
    const d = Math.min(24, (v - 7) * 0.9);
    this.emit({ k: 'bump', a: a.id, b: b.id, v: r2(v) });
    this.hit(a, b, d * b.spec.mass / a.spec.mass * 0.6, {}, 'karambol');
    this.hit(b, a, d * a.spec.mass / b.spec.mass * 0.6, {}, 'karambol');
  }
  // A contact with a person's car is settled on that person's page, which shows both cars where they are now. The page tells
  // how hard they met and what push the rival got: a bot takes it here, another person has felt it on their own page.
  ram(id, q) {
    const a = this.car(id), b = Array.isArray(q) && q.length === 6 && q.every(Number.isFinite) && this.car(q[0]);
    if (this.t < 0 || this.over || !a || !b || a === b || a.bot || [a, b].some(c => c.dead || c.safe > 0) || Math.hypot(a.b.x - b.b.x, a.b.z - b.b.z) > 12)
      return;
    const v = clamp(q[1], 0, 80), k = Math.min(1, v / (Math.hypot(q[2], q[3]) || 1));
    if (b.bot) {
      shove(b.b, q[2] * k, q[3] * k, q[4], q[5]);
      const over = Math.hypot(b.b.vx, b.b.vz) / FASTEST;
      if (over > 1) {
        b.b.vx /= over;
        b.b.vz /= over;
      }
    }
    this.crash(a, b, v);
  }
  tick(dt = DT) {
    const before = this.t;
    this.t += dt;
    if (before < 0) {
      if (this.t >= 0)
        this.emit({ k: 'go' });
      else
        return;
    }
    const { tr } = this;
    for (const c of this.cars) {
      c.shield = Math.max(0, c.shield - dt);
      c.safe = Math.max(0, c.safe - dt);
      c.bump = Math.max(0, c.bump - dt);
      // No word from a page for a second (a hidden tab, a lost connection): the car stands, and others drive through it.
      if (c.heard && !c.bot && !c.done && this.t - c.heard > 1) {
        c.b.vx = c.b.vz = c.b.w = 0;
        c.safe = Math.max(c.safe, .3);
      }
      if (c.dead) {
        c.dead -= dt;
        if (c.dead <= 0)
          this.respawn(c);
        continue;
      }
      if (c.bot)
        this.bot(c, dt);
    }
    const live = this.cars.filter(c => !c.dead && !c.gone);
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j];
        if (a.safe > 0 || b.safe > 0 || !a.bot || !b.bot)
          continue;
        const pre = { ...a.b }, v = collide(a.b, a.spec, b.b, b.spec);
        collide(b.b, b.spec, pre, a.spec);
        this.crash(a, b, v);
      }
    // The way since the last step. News from a page may come in bursts: what the car drove over in between counts too.
    for (const c of live) {
      const x = c.px - c.b.x, z = c.pz - c.b.z, l = Math.hypot(x, z);
      c.way = l < 60 && l > Math.hypot(c.b.vx, c.b.vz) * .04 ? [x, z] : [-c.b.vx * .04, -c.b.vz * .04];
      [c.px, c.pz] = [c.b.x, c.b.z];
    }
    this.balls.forEach((q, j) => {
      if (q.t > 0) {
        q.t -= dt;
        if (q.t <= 0) {
          q.t = 0;
          q.k = this.roll();
          this.emit({ k: 'ball', j, i: q.k });
        }
        return;
      }
      const p = tr.balls[j];
      for (const c of live)
        if (c.items.length < 3 && !c.done) {
          const dx = p.x - c.b.x, dz = p.z - c.b.z, [sx, sz] = c.way, l2 = sx * sx + sz * sz;
          const u = l2 ? Math.max(0, Math.min(1, (dx * sx + dz * sz) / l2)) : 0;
          if ((dx - sx * u) ** 2 + (dz - sz * u) ** 2 < 7.3 && Math.abs(p.y - c.b.y) < 4) {
            c.items.push(fresh(q.k));
            q.t = this.refill;
            this.emit({ k: 'ball', j, i: -1, id: c.id, got: q.k });
            break;
          }
        }
    });
    moveShots(this, dt, live);
    if (this.mode === 'hunt') {
      if (this.t >= this.time)
        this.finish();
    }
    else {
      const humans = this.cars.filter(c => !c.bot), wait = humans.length ? humans : this.cars;
      if (wait.every(c => c.done))
        this.lastDone = Math.min(this.lastDone, this.t);
      if (this.t > this.lastDone + SEEN || this.t > closing(this.firstDone))
        this.finish();
    }
  }
  finish() {
    if (this.over)
      return;
    this.over = true;
    // All the people are in: a rival still on the way gets the time they would need, not «did not finish».
    const people = this.cars.filter(c => !c.bot), whole = this.laps * this.tr.N;
    if (this.mode === 'race' && people.every(c => c.done))
      for (const c of this.cars)
        if (!c.done && this.prog(c) > 0)
          c.done = this.t * whole / this.prog(c);
    this.emit({ k: 'over' });
  }
  results() {
    return this.ranking().map((c, i) => ({ pos: i + 1, id: c.id, name: c.name, bot: c.bot, car: c.spec.id, time: r2(c.done), best: r2(c.best), score: c.score, wrecks: c.wrecks }));
  }
  // Car rows: id x y z h vx vy vz w hp shield dead safe slide lap boost items charge done score steering brake age.
  // Shot rows: number kind x y z vx vz target owner.
  snapshot() {
    const pos = this.ranking().map(c => c.id);
    return { k: 'snap', t: Math.round(this.t * 1000) / 1000, pos,
      cars: this.cars.map(c => [c.id, r2(c.b.x), r2(c.b.y), r2(c.b.z), Math.round(c.b.h * 1000) / 1000, r2(c.b.vx), r2(c.b.vy), r2(c.b.vz), r2(c.b.w + c.b.spin), Math.round(c.hp), r2(c.shield), r2(c.dead), r2(c.safe), r2(c.b.slide), c.lap, r2(c.b.boost), c.items, Math.round(c.b.charge), c.done ? 1 : 0, c.score, r2(c.b.st), r2(Math.max(c.b.brk, c.b.hbk || 0)), c.bot ? 0 : r3(Math.max(0, this.t - c.at))]),
      shots: this.shots.map(s => [s.n, s.kind, r2(s.x), r2(s.y), r2(s.z), r2(s.vx), r2(s.vz), s.target ?? 0, s.by]) };
  }
}
