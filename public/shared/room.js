import { World } from './world.js';
import { TRACKS } from './tracks.js';
import { CARS, PAINTS } from './cars.js';
import { DT } from './physics.js';

export const MAX = 12;
// The lights wait so long, s, for those who still load the track: a phone that sees it for the first time needs about half a minute.
const PATIENCE = 45;
// A quick match: cars on the track, bots take the free places; s: how long it waits for players, at least after one has come, at most when they
// come and go; how long the results stand; the wait after them for those who already are several.
const CARS_QUICK = 8, WAIT = 20, GREET = 8, LONGEST = 60, REST = 12, NEXT = 10;
export const BOTS = ['Duke', 'Thunder', 'Spark', 'Typhoon', 'Dash', 'Fox', 'Fakir', 'Bison', 'Bolt', 'Casper', 'Bolide', 'Sheriff'];
// Signs that cannot be seen or turn the text round, and heaps of accents, do not belong in names and words.
const plain = (s, n) => typeof s === 'string' ? [...s.replace(/\p{C}/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim()].slice(0, n).join('') : '';
const clean = (s, n, d) => plain(typeof s === 'string' ? s.replace(/[<>]/g, '') : '', n).trim() || d;
export const tidy = name => clean(name, 16, 'Racer');
const kind = v => Number.isInteger(v) && v >= 0 && v < 8 ? v : null;
const pick = a => a[Math.floor(Math.random() * a.length)];
const mixed = a => [...a].sort(() => Math.random() - .5);
// One lobby and its races. Runs in the server for online play and in the page for solo play.
export class Room {
  // quick: a room for strangers, which starts its races by itself, the first one in `wait` seconds.
  constructor(code, { open = false, quick = false, wait = WAIT } = {}) {
    this.code = code;
    this.members = new Map();
    this.host = null;
    this.state = 'lobby';
    this.world = null;
    this.acc = 0;
    this.n = this.sent = 0;
    this.nextId = 1;
    this.dice = pick(TRACKS).id;
    this.empty = 0;
    this.set = { track: 'samarkand', laps: 3, mode: 'race', bots: 5, level: 'normal', open, time: 180 };
    if (quick)
      Object.assign(this.set, { quick, track: 'random', laps: 2, bots: CARS_QUICK, open: false });
    this.left = Number.isFinite(wait) ? Math.max(5, Math.min(WAIT, wait)) : WAIT;
    this.waited = 0;
  }
  // The track of the next race, known early so that everybody loads it while waiting.
  get next() { return this.set.track === 'random' ? this.dice : this.set.track; }
  join(send, { name, car, paint } = {}) {
    if (this.members.size >= MAX)
      return null;
    const id = this.nextId++;
    const m = { id, send, name: tidy(name), car: 'bars', paint: PAINTS[0], ready: false, wins: 0, ping: 0, racing: false };
    this.members.set(id, m);
    this.host ??= id;
    this.look(m, car, paint);
    this.fill();
    if (this.state === 'lobby' && this.members.size > 1 && this.waited < LONGEST)
      this.left = Math.max(this.left, GREET);
    send({ k: 'joined', id, code: this.code });
    this.info();
    return id;
  }
  look(m, car, paint) {
    if (CARS.some(c => c.id === car))
      m.car = car;
    const used = new Set([...this.members.values()].filter(x => x !== m).map(x => x.paint));
    if (PAINTS.includes(paint))
      m.paint = paint;
    if (used.has(m.paint))
      m.paint = PAINTS.find(p => !used.has(p)) || m.paint;
  }
  leave(id) {
    if (!this.members.delete(id))
      return;
    if (this.host === id)
      this.host = this.members.keys().next().value ?? null;
    this.fill();
    const c = this.world?.car(id);
    if (c && this.state === 'race') {
      c.bot = true;
      if (!c.done) {
        c.name += ' (bot)';
        this.world.emit({ k: 'left', id });
      }
    }
    // A race that nobody drives in any more would keep the room busy for minutes.
    if (this.state !== 'lobby' && ![...this.members.values()].some(m => m.racing))
      return this.toLobby();
    this.info();
  }
  fill() {
    if (this.set.quick)
      this.set.bots = Math.max(0, CARS_QUICK - this.members.size);
  }
  cast(m) { for (const x of this.members.values())
    x.send(m); }
  info() {
    this.cast({ k: 'room', code: this.code, host: this.host, state: this.state, set: this.set, next: this.next, ...this.set.quick && { left: Math.max(0, this.left) },
      members: [...this.members.values()].map(({ id, name, car, paint, ready, wins, ping }) => ({ id, name, car, paint, ready, wins, ping })) });
  }
  handle(id, m) {
    const me = this.members.get(id);
    if (!me || !m)
      return;
    // Among strangers nobody decides for the others.
    if (this.set.quick && (m.k === 'set' || (m.k === 'start' || m.k === 'lobby') && (this.members.size > 1 || this.state === 'race')))
      return;
    switch (m.k) {
      case 'st':
        // A state of the last race may come after the start of the next one: this player has not loaded it yet.
        if (me.racing && me.loaded && this.world) {
          // Over the internet an older state may come after a newer one.
          if (!(Number.isFinite(m.n) && m.n <= me.told))
            this.world.setState(id, m.s, m.t);
          me.told = Number.isFinite(m.n) ? Math.max(me.told, m.n) : me.told;
          if (Array.isArray(m.ram))
            for (const q of m.ram.slice(0, 8))
              this.world.ram(id, q);
        }
        break;
      case 'loaded':
        me.loaded = true;
        break;
      case 'use':
        if (me.racing)
          this.world?.use(id, m.i === 1 || m.i === 2 ? m.i : 0, !!m.b, kind(m.v));
        break;
      case 'drop':
        if (me.racing)
          this.world?.drop(id, m.i === 1 || m.i === 2 ? m.i : 0, kind(m.v));
        break;
      case 'reset':
        if (me.racing)
          this.world?.reset(id);
        break;
      case 'ping': {
        me.ping = Number.isFinite(m.p) ? Math.max(0, Math.min(999, m.p)) : 0;
        me.send({ k: 'pong', t: Number.isFinite(m.t) ? m.t : 0 });
        if (me.ping && !me.timed) {
          me.timed = true;
          this.info();
        }
        break;
      }
      case 'me':
        if (!me.racing) {
          me.name = clean(m.name, 16, me.name);
          this.look(me, m.car, m.paint);
          if (this.state === 'lobby' && typeof m.ready === 'boolean')
            me.ready = m.ready;
          this.info();
        }
        break;
      case 'chat': {
        const t = plain(m.t, 140);
        if (t)
          this.cast({ k: 'chat', id, name: me.name, t });
        break;
      }
      case 'set':
        if (id === this.host && this.state === 'lobby') {
          this.change(m.set || {});
          this.info();
        }
        break;
      case 'start':
        if (id === this.host && this.state === 'lobby')
          this.start();
        break;
      case 'lobby':
        if (id === this.host && this.state !== 'lobby')
          this.toLobby();
        break;
    }
  }
  change(s) {
    const o = this.set;
    if (s.track === 'random' || TRACKS.some(t => t.id === s.track))
      o.track = s.track;
    if ([1, 2, 3, 5, 7].includes(s.laps))
      o.laps = s.laps;
    if (['race', 'hunt'].includes(s.mode))
      o.mode = s.mode;
    if (Number.isInteger(s.bots))
      o.bots = Math.max(0, Math.min(MAX - 1, s.bots));
    if (['easy', 'normal', 'hard'].includes(s.level))
      o.level = s.level;
    if (typeof s.open === 'boolean')
      o.open = s.open;
  }
  start() {
    const people = [...this.members.values()], track = this.next;
    const bots = Math.min(this.set.bots, MAX - people.length);
    const names = mixed(BOTS), all = CARS.map(c => c.id);
    // Every model drives once before any of them comes twice.
    const deck = [...mixed(all.filter(c => !people.some(p => p.car === c))), ...mixed(all)];
    const used = new Set(people.map(p => p.paint));
    const free = PAINTS.filter(p => !used.has(p));
    const list = [...Array.from({ length: bots }, (_, i) => ({ id: -1 - i, name: names[i], car: deck[i], paint: free[i % free.length] || pick(PAINTS), bot: true })),
      ...people.sort((a, b) => a.wins - b.wins).reverse().map(({ id, name, car, paint }) => ({ id, name, car, paint, bot: false }))];
    this.world = new World({ track, laps: this.set.laps, mode: this.set.mode, time: this.set.time, level: this.set.level, players: list });
    for (const p of people) {
      p.racing = true;
      p.ready = p.loaded = false;
      p.told = 0;
    }
    this.state = 'race';
    this.acc = this.beat = 0;
    this.hold = PATIENCE;
    this.dice = pick(TRACKS).id;
    this.cast({ k: 'start', cfg: { track, laps: this.set.laps, mode: this.set.mode, time: this.set.time, players: list }, balls: this.world.balls.map(b => b.k) });
    this.info();
  }
  toLobby() {
    this.state = 'lobby';
    this.left = this.members.size > 1 ? NEXT : WAIT;
    this.waited = 0;
    this.world = null;
    for (const p of this.members.values())
      p.racing = false;
    this.info();
  }
  update(dt) {
    if (this.state !== 'race') {
      this.waited += dt;
      if (this.set.quick && (this.left -= dt) <= 0)
        this.state === 'lobby' ? this.start() : this.toLobby();
      return;
    }
    const late = [...this.members.values()].filter(m => m.racing && !m.loaded).length;
    if (late && this.hold > 0 && (this.hold -= dt) > 0) {
      if ((this.beat -= dt) < 0) {
        this.beat = .1;
        this.cast({ ...this.world.snapshot(), late });
      }
      return;
    }
    if (this.hold) {
      this.hold = 0;
      for (const m of this.members.values())
        if (m.racing)
          this.world.car(m.id).heard = DT;
    }
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.world.tick(DT);
      this.n++;
      if (this.world.over)
        break;
    }
    const ev = this.world.drain();
    if (ev.length)
      this.cast({ k: 'ev', ev });
    if (this.n - this.sent > 1 || ev.length) {
      this.sent = this.n;
      this.cast(this.world.snapshot());
    }
    if (this.world.over) {
      const results = this.world.results(), w = this.members.get(results[0]?.id);
      if (w)
        w.wins++;
      this.state = 'results';
      this.left = REST;
      this.cast({ k: 'end', results, mode: this.set.mode, track: this.world.tr.id });
      this.info();
    }
  }
}
