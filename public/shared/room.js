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
// s: how often the heir hears how the race stands; how long the players of a room that has moved to another computer may take to come after it.
const WILL = 1, MUSTER = 6;
// Words for the lines between players that one of them may send in SPAN ms, and their signs; the highest number of a player that a will may name.
const SIGNALS = 40, SIGNS = 120000, SPAN = 10000, TOP = 30000;
export const BOTS = ['Duke', 'Thunder', 'Spark', 'Typhoon', 'Dash', 'Fox', 'Fakir', 'Bison', 'Bolt', 'Casper', 'Bolide', 'Sheriff'];
// Signs that cannot be seen or turn the text round, and heaps of accents, do not belong in names and words.
const GONE = ' (bot)';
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
    // The member whose page keeps the room, or has made it on the computer that does; how often the room has moved; who goes on with it when that
    // computer is gone; how long it still waits for those who were in it.
    this.keep = 1;
    this.turn = 0;
    this.heir = null;
    this.muster = 0;
    this.cfg = null;
  }
  // The track of the next race, known early so that everybody loads it while waiting.
  get next() { return this.set.track === 'random' ? this.dice : this.set.track; }
  // owner: the page is on the computer that keeps the room, and goes together with it. can: whether the page could keep the room, 2 on a computer, 1
  // on a phone.
  join(send, { name, car, paint, can } = {}, owner = false) {
    if (this.members.size >= MAX)
      return null;
    const id = this.nextId++;
    const m = { id, send, name: tidy(name), car: 'bars', paint: PAINTS[0], ready: false, wins: 0, ping: 0, racing: false, owner, can: can === 1 || can === 2 ? can : 0 };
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
    if (!this.members.delete(id) || this.moved)
      return;
    if (this.host === id)
      this.host = this.members.keys().next().value ?? null;
    this.fill();
    const c = this.world?.car(id);
    if (c && this.state === 'race') {
      c.bot = true;
      if (!c.done) {
        c.name += GONE;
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
  // During a race the heir stays the same one while it is here: the others hold a line to it. A computer comes before a phone, then whoever came first.
  choose() {
    const fit = m => m && !m.owner && !m.away && m.can;
    if (this.state === 'lobby' || !fit(this.members.get(this.heir)))
      this.heir = [...this.members.values()].filter(fit).sort((a, b) => b.can - a.can || a.id - b.id)[0]?.id ?? null;
  }
  // now: this computer leaves, and the heir goes on at once.
  will(now) {
    this.since = 0;
    const { code, set, state, turn, nextId, dice, waited, hold = 0, cfg, world } = this;
    this.members.get(this.heir)?.send({ k: 'will', now, code, set, state, turn, nextId, dice, waited, hold, left: this.left, cfg: world && cfg, world: world?.will() ?? null,
      members: [...this.members.values()].map(({ id, name, car, paint, ready, wins, racing, loaded, owner, can }) => ({ id, name, car, paint, ready, wins, racing, loaded: !!loaded, owner, can })) });
  }
  // The player whose page keeps the room leaves it: it goes on at the heir's. Strangers who still wait for a race look for another room instead.
  hand(id) {
    if (!this.members.get(id)?.owner || this.moved)
      return;
    this.leave(id);
    if (this.heir === null || this.set.quick && this.state === 'lobby')
      return;
    const ev = this.world?.drain();
    if (ev?.length)
      this.cast({ k: 'ev', ev });
    this.will(true);
    this.moved = true;
    for (const m of this.members.values())
      if (m.id !== this.heir)
        m.send({ k: 'moved' });
  }
  // The room of another computer goes on here, kept by the page of the member `me`. will: what that room said last, see will(); snap and gap: see
  // World.revive(). Nothing in it is believed.
  static revive(will, me, snap, gap) {
    const r = new Room(will.code, { quick: will.set?.quick === true }), some = will.members.slice(0, MAX).filter(m => Number.isInteger(m?.id) && m.id > 0 && m.id < TOP), { set } = will;
    r.change(set);
    if (r.set.quick)
      Object.assign(r.set, { track: 'random', mode: 'race', open: false });
    for (const q of some) {
      const m = { id: q.id, send() { }, name: tidy(q.name), car: 'bars', paint: PAINTS[0], ready: q.ready === true, wins: Number.isInteger(q.wins) ? q.wins : 0, ping: 0, racing: q.racing === true, loaded: q.loaded === true, told: 0, owner: false, can: q.can === 1 || q.can === 2 ? q.can : 0, away: true };
      r.members.set(m.id, m);
      r.look(m, q.car, q.paint);
    }
    if (!r.members.has(me))
      throw new Error('not in this room');
    r.nextId = Math.max(Number.isInteger(will.nextId) && will.nextId < TOP ? will.nextId : 1, ...r.members.keys(), ...[will.cfg?.players ?? []].flat().map(p => Number.isInteger(p?.id) && p.id < TOP ? p.id : 0)) + 1;
    r.turn = (Number.isInteger(will.turn) ? will.turn : 0) + 1;
    r.keep = r.host = me;
    r.state = ['race', 'results'].includes(will.state) ? will.state : 'lobby';
    r.muster = MUSTER;
    if (TRACKS.some(t => t.id === will.dice))
      r.dice = will.dice;
    r.left = Number.isFinite(will.left) ? Math.max(0, Math.min(LONGEST, will.left - gap)) : WAIT;
    if (r.state === 'race') {
      const { cfg } = will, players = cfg.players.slice(0, MAX).filter(p => Number.isInteger(p?.id) && Math.abs(p.id) < TOP && CARS.some(c => c.id === p.car)), rows = new Map(will.world.cars.map(q => [q[0], q]));
      if (!TRACKS.some(t => t.id === cfg.track) || ![1, 2, 3, 5, 7].includes(cfg.laps) || !['race', 'hunt'].includes(cfg.mode) || new Set(players.map(p => p.id)).size < players.length || !players.length)
        throw new Error('no such race');
      r.cfg = { track: cfg.track, laps: cfg.laps, mode: cfg.mode, time: r.set.time, players: players.map(p => {
        const bot = p.id < 0 || rows.get(p.id)?.[1] === 1;
        return { id: p.id, name: tidy(p.name), car: p.car, paint: PAINTS.includes(p.paint) ? p.paint : PAINTS[0], bot };
      }) };
      // At the lights everybody waits for those who still load the track.
      const waits = [...r.members.values()].some(m => m.racing && !m.loaded) && Number.isFinite(will.hold) && will.hold > 0;
      r.world = World.revive({ ...r.cfg, level: r.set.level, players: r.cfg.players.map(p => p.id > 0 && p.bot ? { ...p, name: p.name + GONE } : p) }, will.world, snap, waits ? 0 : gap);
      r.hold = waits ? Math.min(PATIENCE, will.hold) : 0;
      r.beat = 0;
      for (const m of r.members.values())
        m.racing &&= !!r.world.car(m.id) && !r.world.car(m.id).bot;
    }
    else
      for (const m of r.members.values())
        m.racing = r.state === 'results' && m.racing;
    // Who sat at the computer that is gone does not come.
    for (const q of some)
      if (q.owner === true && q.id !== me)
        r.leave(q.id);
    return r;
  }
  may(me, s) {
    const now = performance.now(), q = me.said ??= { at: now, n: 0, signs: 0 };
    if (now - q.at > SPAN)
      Object.assign(q, { at: now, n: 0, signs: 0 });
    q.signs += JSON.stringify(s).length;
    return ++q.n <= SIGNALS && q.signs <= SIGNS;
  }
  // A player of the room that has moved comes after it, over the line `send`.
  seat(id, send, owner) {
    const m = this.members.get(id);
    if (!m?.away)
      return false;
    Object.assign(m, { send, owner, away: false });
    this.info();
    if (this.state === 'race')
      send({ k: 'ev', ev: [...this.world.lying(), ...this.world.car(id)?.born ? [this.world.car(id).born] : []] });
    // The race has ended in the meantime.
    else if (this.ending && m.racing)
      send(this.ending);
    return true;
  }
  cast(m) { for (const x of this.members.values())
    x.send(m); }
  info() {
    this.choose();
    this.cast({ k: 'room', code: this.code, host: this.host, keep: this.keep, heir: this.heir, state: this.state, set: this.set, next: this.next, ...this.set.quick && { left: Math.max(0, this.left) },
      members: [...this.members.values()].map(({ id, name, car, paint, ready, wins, ping }) => ({ id, name, car, paint, ready, wins, ping })) });
    this.will();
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
      // The players and the heir make ready a line of their own for the time when this computer is gone.
      case 'sig':
        if (id !== m.to && (id === this.heir || m.to === this.heir) && m.s && typeof m.s === 'object' && this.may(me, m.s))
          this.members.get(m.to)?.send({ k: 'sig', from: id, s: m.s });
        break;
      case 'hand':
        this.hand(id);
        break;
      case 'loaded':
        me.loaded = true;
        this.will();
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
    this.cfg = { track, laps: this.set.laps, mode: this.set.mode, time: this.set.time, players: list };
    this.world = new World({ ...this.cfg, level: this.set.level });
    for (const p of people) {
      p.racing = true;
      p.ready = p.loaded = false;
      p.told = 0;
    }
    this.state = 'race';
    this.acc = this.beat = 0;
    this.hold = PATIENCE;
    this.dice = pick(TRACKS).id;
    this.cast({ k: 'start', cfg: this.cfg, balls: this.world.balls.map(b => b.k) });
    this.info();
  }
  toLobby() {
    this.ending = null;
    this.state = 'lobby';
    this.left = this.members.size > 1 ? NEXT : WAIT;
    this.waited = 0;
    this.world = null;
    for (const p of this.members.values())
      p.racing = false;
    this.info();
  }
  update(dt) {
    if (this.moved)
      return;
    if (this.muster > 0 && (this.muster -= dt) <= 0)
      for (const m of [...this.members.values()])
        if (m.away)
          this.leave(m.id);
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
    if ((this.since += dt) > WILL || ev.some(e => e.k === 'lap' || e.k === 'done'))
      this.will();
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
      this.ending = { k: 'end', results, mode: this.set.mode, track: this.world.tr.id };
      this.cast(this.ending);
      this.info();
    }
  }
}
