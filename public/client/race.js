import * as THREE from 'three';
import { gridSlot, locate } from '../shared/tracks.js';
import { ITEMS, carById } from '../shared/cars.js';
import { newBody, stepCar, meet, applyHit, botDrive, DT } from '../shared/physics.js';
import { buildScene, disposeScene } from './scene.js';
import { makeCar, poseCar } from './carmodel.js';
import { soil, strike, wear } from './carwear.js';
import { Chase } from './camera.js';
import { Surround } from './reflect.js';
import { footing, lean, posture, settle } from './ride.js';
import { newPlace, place, SURF, under } from '../shared/surface.js';
import { closing, lost } from '../shared/world.js';
import { kindOf } from '../shared/weapons.js';
import { Effects } from './effects.js';
import { Hud, fmt } from './hud.js';
import { MAIN } from './mirror.js';
import { say } from './lang.js';
import * as audio from './audio.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export { fmt };
// Seconds before the start when the camera is back in its place.
const START_SEEN = -.9;
// ms: without news for so long the rivals are driven here, straight on they would go through the walls.
const ALONE = 600;
export class Race {
  constructor(cfg, balls, myId, send, quality, sky, renderer, keys) {
    Object.assign(this, { cfg, myId, send, keys, ballK: balls.slice(), blow: 0, still: 0 });
    const W = this.world = buildScene(cfg.track, quality, sky, renderer);
    this.scene = W.scene;
    this.tr = W.tr;
    this.t = -4;
    this.acc = 0;
    this.sendAcc = 0;
    this.cars = new Map();
    this.shots = new Map();
    this.fx = new Effects(this, quality === 'low');
    this.pos = [];
    this.sel = 0;
    this.asked = [];
    this.count = 9;
    this.wrong = 0;
    this.over = false;
    this.ends = Infinity;
    this.ping = 0;
    this.rams = [];
    this.renderer = renderer;
    this.surround = quality === 'low' ? null : new Surround(W);
    cfg.players.forEach((p, k) => {
      const s = gridSlot(this.tr, k), b = newBody(s), me = p.id === myId, g = makeCar(p.car, p.paint, { low: quality === 'low', fine: me || quality !== 'low', street: me ? this.surround?.u : null,
        copy: cfg.players.slice(0, k).filter(q => q.car === p.car).length });
      soil(g, W.env);
      g.position.set(s.x, s.y, s.z);
      g.rotation.y = s.h;
      this.scene.add(g);
      if (me) // the mirror looks out of its cabin
        g.traverse(o => o.isMesh && o.layers.mask === 1 && o.layers.set(MAIN));
      if (quality !== 'low') // the road itself draws the contact of the cars
        g.userData.pad.removeFromParent();
      const c = { ...p, me, grid: k + 1, spec: carById(p.car), b, g, hp: carById(p.car).hp, items: [], dead: 0, safe: 0, lap: -1, score: 0, done: false, ex: 0, ey: 0, ez: 0, eh: 0, prev: { ...b, ge: [...b.ge] }, pose: posture(), L: newPlace(), ge: [0, 0, 0, 0], m: { p: 0, pv: 0, q: 0, qv: 0 }, v0: 0, ax: 0, st: 0, brk: 0, kicks: [] };
      this.cars.set(p.id, c);
      this.fx.join(c);
    });
    this.me = this.cars.get(myId);
    this.cam = new THREE.PerspectiveCamera(64, 1, .4, 9000);
    this.chase = new Chase(this.cam, this.me.b.h, this.me.b.y);
    this.setBalls();
    if (W.env.night) {
      const l = new THREE.SpotLight('#ffeccb', 190, 90, .46, 1, 1.35);
      l.position.set(0, 1, 1.6);
      l.target.position.set(0, -.5, 20);
      this.me.g.add(l, l.target);
    }
    this.tape = [];
    this.screen = new Hud(this, renderer, keys);
    audio.startEngine(this);
  }
  setBalls() { this.fx.picks.set(this.ballK); }
  dispose() {
    audio.stopEngine();
    this.screen.dispose();
    this.fx.dispose();
    this.surround?.dispose();
    disposeScene(this.world);
  }
  near(x, z) { return clamp(1 - Math.hypot(x - this.me.b.x, z - this.me.b.z) / 150, 0, 1); }
  onSnap(m, ping) {
    this.heard = performance.now();
    const drift = m.t + ping / 2000 - this.t;
    // Messages come unevenly: the clock follows their mean, or all the others would tremble with it.
    this.t += Math.abs(drift) > .25 ? drift : drift * clamp(Math.abs(drift) * 2, .03, .1);
    this.ping = ping;
    this.pos = m.pos;
    if (m.late)
      this.big(say('Ждём игроков: {0}', m.late), 400);
    for (const r of m.cars) {
      const c = this.cars.get(r[0]);
      if (!c)
        continue;
      const [, x, y, z, h, vx, vy, vz, w, hp, sh, dead, safe, slide, lap, boost, items, charge, done, score, st, brk, old = 0] = r;
      Object.assign(c, { hp, sh, safe, lap, items: c.me ? this.hand(items) : items, done: !!done, score });
      const P = locate(this.tr, x, z, c.b.i, 30);
      c.run = lap * this.tr.N + P.i + P.f;
      if (c.me && this.sel >= c.items.length)
        this.sel = 0;
      if (c.me) {
        c.chargeSrv = charge;
        continue;
      }
      c.dead = dead;
      c.st = st || 0;
      c.brk = brk || 0;
      const b = c.b;
      const ox = b.x + c.ex;
      const oy = b.y + c.ey;
      const oz = b.z + c.ez;
      const oh = b.h + c.eh;
      Object.assign(b, { x, y, z, h, vx, vy, vz, w, slide, boost });
      c.kicks = c.kicks.filter(k => k.until > m.t - old);
      for (const k of c.kicks) {
        b.vx += k.x;
        b.vz += k.z;
        b.w += k.w;
      }
      // A message may also be a little ahead of this clock.
      this.predict(c, clamp(this.t - m.t + old, -.1, .25));
      c.age = 0;
      c.ex = ox - b.x;
      c.ey = oy - b.y;
      c.ez = oz - b.z;
      c.eh = wrap(oh - b.h);
      if (Math.hypot(c.ex, c.ez) > 14)
        c.ex = c.ey = c.ez = c.eh = 0;
    }
    // Balls are shown where they are now, not where they were when the message left.
    const seen = new Set(), lead = Math.min(.15, ping / 2000), own = this.me.b;
    for (const [n, kind, x, y, z, vx, vz, target, by] of m.shots) {
      seen.add(n);
      let s = this.shots.get(n);
      const nx = x + vx * lead, nz = z + vz * lead, v = Math.hypot(vx, vz);
      if (!s) {
        s = { kind, new: true, ox: 0, oz: 0, o: this.fx.shot(kind) };
        this.shots.set(n, s);
        // The own ball leaves the own car, then joins its true way.
        if (by === this.myId && v) {
          s.ox = own.x + vx / v * 3.4 - nx;
          s.oz = own.z + vz / v * 3.4 - nz;
        }
      }
      Object.assign(s, { x: nx + s.ox, y, z: nz + s.oz, vx, vz, target });
    }
    for (const [n, s] of this.shots)
      if (!seen.has(n)) {
        this.fx.gone(s);
        this.shots.delete(n);
      }
  }
  predict(c, dt) {
    const b = c.b, d = b.w * dt;
    b.h += d;
    const s = Math.sin(d), k = Math.cos(d), vx = b.vx;
    b.vx = vx * k + b.vz * s;
    b.vz = b.vz * k - vx * s;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    const L = locate(this.tr, b.x, b.z, c.age === undefined ? undefined : b.i, 30);
    b.i = L.i;
    b.d = L.d;
    b.f = L.f;
    b.y = Math.max(L.y, b.y + b.vy * dt);
    c.age = 0;
  }
  onEvents(list) {
    const name = id => this.cars.get(id)?.name ?? '', me = this.me;
    for (const e of list) {
      const c = this.cars.get(e.id), v = c ? this.near(c.b.x, c.b.z) : e.x != null ? this.near(e.x, e.z) : 1, mine = e.id === this.myId;
      if (e.k === 'go') {
        this.t = 0;
        this.big(say('Поехали!'), 800);
        audio.sfx('go');
      }
      if (e.k === 'ball') {
        this.ballK[e.j] = e.i;
        this.setBalls();
        if (e.i < 0 && e.id === this.myId) {
          audio.sfx('pick');
          this.screen.got(e.got);
        }
      }
      // The balls after the one that is gone move up by one place: the player keeps the same one in the hand.
      if ((e.k === 'use' || e.k === 'drop') && mine && !this.asked.shift() && e.i < this.sel)
        this.sel--;
      if (e.k === 'use') {
        audio.sfx(e.w, 1, mine ? null : c?.b);
        if (mine && e.power)
          this.screen.talk(say('Кураж!'), '#ff5a1f', 1100, 'head');
      }
      if (e.k === 'drop') {
        audio.sfx('drop', mine ? 1 : .6, mine ? null : c?.b);
      }
      if (e.k === 'fx' && mine) {
        applyHit(me.b, e, me.spec.mass);
        this.shake(.4, 220);
      }
      if (e.k === 'hit') {
        this.dent(c, e);
        if (mine) {
          applyHit(me.b, e, me.spec.mass);
          this.chase.hit(.3 + e.dmg / 30);
          this.shake(.35 + e.dmg / 40, 260);
          this.screen.hit(e.w, clamp(e.dmg / 26, .25, 1));
          if (e.by != null && e.by !== this.myId && e.w !== 'karambol')
            this.screen.talk(say('В вас попадает {0}: {1}', name(e.by), ITEMS.find(i => i.id === e.w)?.name ?? ''), '#ff3a2c');
        }
        else if (e.by === this.myId && e.w !== 'karambol') {
          this.screen.talk(say('Попадание: {0}', name(e.id)), ITEMS.find(i => i.id === e.w)?.color);
          audio.sfx('mark');
        }
      }
      if (e.k === 'block') {
        audio.sfx('block', 1, mine ? null : c?.b);
      }
      if (e.k === 'bump') {
        audio.crash(e.v, e.a === this.myId || e.b === this.myId ? null : this.cars.get(e.a).b);
      }
      if (e.k === 'boom') {
        const soft = e.w === 'sunk';
        audio.sfx(soft ? 'sunk' : e.w === 'bitok' ? 'boom' : 'crack', 1, e);
        if (e.by?.includes(this.myId))
          this.screen.talk(soft ? say('Шар упал в лузу') : say('Шар сбит'), '#22d3c5');
      }
      if (e.k === 'tock')
        audio.sfx('tock', 1, e);
      if (e.k === 'link')
        audio.link(e);
      if (e.k === 'wave' && !mine)
        this.chase.hit(v * .5);
      if (e.k === 'wreck') {
        audio.sfx('wreck', 1, mine ? null : c?.b);
        if (mine) {
          me.dead = 2.2;
          me.b.vx = me.b.vz = 0;
          this.big(say('Разбит'), 1500);
          this.chase.hit(1.5);
          this.shake(1, 550);
        }
        if (e.by && e.by !== e.id)
          this.screen.wreck(name(e.by), ITEMS.findIndex(i => i.id === e.w), name(e.id));
        else
          this.feed(say('{0}: авария', name(e.id)));
      }
      if (e.k === 'spawn' && mine) {
        const [x, y, z, h, vx, vz, i] = e.p;
        me.b = newBody({ x, y, z, h, i });
        me.b.vx = vx;
        me.b.vz = vz;
        me.prev = { ...me.b, ge: [...me.b.ge] };
        me.dead = 0;
        this.chase.reset(h, y);
      }
      if (e.k === 'lap' && mine) {
        audio.sfx(this.cfg.mode === 'race' && e.lap === this.cfg.laps - 1 ? 'last' : 'lap');
        if (this.cfg.mode === 'race' && e.lap < this.cfg.laps)
          this.screen.talk(e.lap === this.cfg.laps - 1 ? `${say('Последний круг')} · ${fmt(e.time)}` : fmt(e.time), '#fff', 2200, 'head');
      }
      if (e.k === 'left') {
        this.feed(say('{0} больше не в гонке, дальше едет бот', name(e.id)));
        c.name += ' (bot)';
        c.bot = true;
      }
      if (e.k === 'done') {
        this.feed(say('{0}: финиш, место {1}', name(e.id), e.pos));
        if (e.pos === 1) {
          this.ends = closing(e.time);
          if (!mine && !me.done)
            this.screen.talk(say('До конца гонки {0} с', Math.round(this.ends - e.time)), '#fff', 3200);
        }
        if (mine) {
          me.done = true;
          this.finish = e.time;
          this.big(e.pos === 1 ? say('Победа!') : say('{0}-е место', e.pos), 4000, say('{0} · старт с {1}-го места', fmt(e.time), me.grid));
          audio.sfx('go');
        }
      }
      if (e.k === 'over')
        this.over = true;
      this.fx.on(e, c, mine);
    }
  }
  // Metres from the camera to the sides of a car, 0 when it sits in its cabin or right over it.
  gap({ g, vh, spec }) {
    const p = this.cam.position, { x, y, z } = g.position, dx = p.x - x, dz = p.z - z, s = Math.sin(vh), k = Math.cos(vh);
    return p.y - y > 3.2 ? 9 : Math.hypot(Math.max(0, Math.abs(dx * s + dz * k) - spec.hl - .35), Math.max(0, Math.abs(dx * k - dz * s) - spec.hw - .2));
  }
  // Draws the main picture. A rival beside the camera lets the road through there, one around the camera goes altogether; the mirror shows both whole.
  clear(dt, draw) {
    const rivals = [...this.cars.values()].filter(c => !c.me && c.g.visible);
    for (const { g, gap } of rivals.map(c => ({ g: c.g, gap: this.gap(c) }))) {
      const u = g.userData, want = gap ? clamp(.35 + .4 * gap, .5, 1) : 0;
      u.shown = clamp(want, (u.shown ?? 1) - dt * 5, (u.shown ?? 1) + dt * 5);
      u.seen = u.shown;
      g.visible = u.seen > .12;
    }
    draw();
    for (const { g } of rivals) {
      g.userData.seen = 1;
      g.visible = true;
    }
  }
  // A blow comes against its push, or from the car that gave it.
  dent(c, e) {
    const by = this.cars.get(e.by)?.b || c.b;
    const pushed = Math.hypot(e.px || 0, e.pz || 0) > .5;
    strike(c.g, pushed ? -e.px : by.x - c.b.x, pushed ? -e.pz : by.z - c.b.z, clamp(e.dmg / 30, .15, 1));
  }
  big(t, ms, more) { this.screen.big(t, ms, more); }
  // The settings of the player that work during a race.
  suit({ sway, cross }) {
    this.chase.sway = sway === 'off' ? 0 : 1;
    this.screen.suit(sway !== 'off', cross);
  }
  feed(t) { this.screen.feed(t); }
  // What is left in the hand after the presses that the rules have not answered yet.
  hand(items) {
    const list = [...items], now = performance.now();
    this.asked = this.asked.filter(q => q.until > now);
    for (const { use, i } of this.asked)
      if (use && list[i] >= 8)
        list[i] -= 8;
      else if (i < list.length)
        list.splice(i, 1);
    return list;
  }
  // The ball leaves the hand at the press. Its kind goes along, so that a late message never throws another one. j: its place after the chosen one.
  ask(use, j, more) {
    const { items } = this.me, i = (this.sel + j) % items.length, left = use && items[i] >= 8 ? [items[i] - 8] : [];
    this.send({ k: use ? 'use' : 'drop', i, v: kindOf(items[i]), ...more });
    this.asked.push({ use, i, until: performance.now() + 1000 + 2 * (this.ping || 0) });
    this.me.items = [...items.slice(0, i), ...left, ...items.slice(i + 1)];
    if (i < this.sel && !left.length)
      this.sel--;
    if (this.sel >= this.me.items.length)
      this.sel = 0;
  }
  use(back, j = 0) {
    const me = this.me;
    if (j >= me.items.length || me.dead || me.done || this.t < 0)
      return;
    this.usedAt = performance.now();
    this.screen.balls.fly(j);
    this.ask(true, j, { b: back });
    if (me.b.charge >= 99)
      me.b.charge = 0;
    this.screen.used(back ? 'back' : 'fire');
  }
  swap() {
    if (this.me.items.length < 2)
      return;
    this.sel = (this.sel + 1) % this.me.items.length;
    this.screen.balls.next();
    audio.sfx('next');
    this.screen.used('next');
  }
  // Right next to the keys that throw, so a press straight after a throw does not count.
  drop(j = 0) {
    if (j >= this.me.items.length || this.me.dead || performance.now() - (this.usedAt || 0) < 250)
      return;
    this.screen.balls.fly(j);
    this.ask(false, j);
    this.screen.used('drop');
  }
  reset() {
    if (lost(this.me.b, this.tr))
      this.send({ k: 'reset' });
    else
      this.feed(say('Вернуться можно, когда машина стоит или развёрнута'));
  }
  update(dt, inp, solo) {
    dt = Math.min(dt, .1);
    this.t += dt;
    const me = this.me, { tr } = this;
    if (this.t < 0) {
      const n = Math.ceil(-this.t);
      if (n < this.count && n <= 3) {
        this.count = n;
        this.big(String(n), 700);
        audio.sfx('beep');
      }
    }
    if (this.ends - this.t < 10 && !this.me.done) {
      this.ends = Infinity;
      this.screen.talk(say('До конца гонки {0} с', 10), '#ff3a2c', 2200, 'head');
    }
    for (const c of this.cars.values())
      if (!c.me && !c.dead && this.t > 0) {
        // After the end no more news comes, and for a moment none while the race passes to another player: the rivals drive on by themselves.
        if (this.over || performance.now() - this.heard > ALONE)
          for (let left = dt; left > 1e-4; left -= DT)
            stepCar(c.b, c.spec, botDrive(c.b, c.spec, tr, clamp(c.b.d, -tr.half, tr.half), .8), Math.min(left, DT), tr);
        else
          this.predict(c, dt);
        const k = Math.exp(-9 * dt);
        c.ex *= k;
        c.ey *= k;
        c.ez *= k;
        c.eh *= k;
      }
    const drive = me.done ? botDrive(me.b, me.spec, tr, 0, .85) : inp;
    this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      const o = me.prev, b0 = me.b;
      o.x = b0.x;
      o.y = b0.y;
      o.z = b0.z;
      o.h = b0.h;
      o.p = b0.p;
      o.q = b0.q;
      for (let j = 0; j < 4; j++)
        o.ge[j] = b0.ge[j];
      if (this.t > 0 && !me.dead) {
        stepCar(me.b, me.spec, drive, DT, tr);
        if (!(me.safe > 0))
          this.contacts(solo);
        this.land = Math.max(this.land || 0, me.b.land);
        if (me.b.land > 2)
          this.shake(me.b.land / 14, 120);
        this.thump = Math.max(this.thump || 0, me.b.thump);
        if (me.b.hitWall > 5) {
          this.chase.hit(me.b.hitWall * .02);
          const side = Math.sign(me.b.d);
          strike(me.g, -tr.TZ[me.b.i] * side, tr.TX[me.b.i] * side, clamp(me.b.hitWall / 40, .1, .8));
          this.shake(me.b.hitWall / 24, 100 + me.b.hitWall * 6);
        }
        this.fx.step(me.b);
        audio.step(me.b);
        this.record(drive);
      }
      this.sendAcc += DT;
      if (this.sendAcc >= (solo ? DT : 1 / 30) - 1e-6) {
        this.sendAcc = 0;
        if (!me.dead && this.t > 0) {
          const b = me.b, r = v => Math.round(v * 1000) / 1000;
          this.send({ k: 'st', n: ++this.told, t: r(this.t - this.acc), s: [b.x, b.y, b.z, b.h, b.vx, b.vy, b.vz, b.w + b.spin, b.charge, b.slide, b.boost, b.st, Math.max(b.brk, b.hbk)].map(r), ...(this.rams.length ? { ram: this.rams.map(q => q.map(r)) } : {}) });
        }
        this.rams = [];
      }
    }
    const q = this.acc / DT;
    for (const c of this.cars.values()) {
      const b = c.b, g = c.g, v = Math.sin(b.h) * b.vx + Math.cos(b.h) * b.vz;
      g.visible = !c.dead;
      g.userData.look.u.aura.value = c.safe > 0 ? Math.min(1, c.safe * 2) * (.6 + .4 * Math.sin(this.t * 12)) : 0;
      if (c.me && b.gw) {
        const p = c.prev, L = (k, z) => k + (z - k) * q;
        for (let j = 0; j < 4; j++)
          c.ge[j] = L(p.ge[j], b.ge[j]);
        g.position.set(L(p.x, b.x), L(p.y, b.y), L(p.z, b.z));
        c.vh = p.h + wrap(b.h - p.h) * q;
        settle(c.pose, c.spec, g.position.y, L(p.p, b.p), L(p.q, b.q), c.ge, clamp(b.airT * 8, 0, 1));
        poseCar(g, dt, { v, delta: b.delta, brake: b.brk > .05 && v > -.5 || b.hbk > .3, lock: b.hbk > .5, spin: Math.max(0, b.spinR - .65) * .6, buzz: b.buzz, pose: c.pose, night: this.world.env.night });
        c.loose = b.off;
      }
      else {
        c.vh = b.h + c.eh;
        const x = b.x + c.ex, z = b.z + c.ez, L = place(tr, x, z, c.L.i || b.i, c.L), T = c.spec;
        footing(tr, L, T, c.vh, c.ge);
        const ground = ((c.ge[0] + c.ge[1]) * T.front + (c.ge[2] + c.ge[3]) * (1 - T.front)) / 2;
        const up = b.y + c.ey - ground;
        const air = clamp((up - .3) / .3, 0, 1);
        if (dt > 0)
          c.ax += ((v - c.v0) / dt - c.ax) * Math.min(1, dt * 6);
        c.v0 = v;
        if (g.visible)
          lean(c.m, T, c.ax, -b.w * v, dt);
        const slope = (c.ge[0] + c.ge[1] - c.ge[2] - c.ge[3]) / 5.4, tilt = (c.ge[0] + c.ge[2] - c.ge[1] - c.ge[3]) / (2 * T.track);
        g.position.set(x, ground + Math.max(0, up - .12) * (up > .12 ? 1 : 0), z);
        c.fp = air ? c.fp ?? slope : slope;
        c.fq = air ? c.fq ?? tilt : tilt;
        settle(c.pose, T, g.position.y, c.fp + c.m.p, c.fq + c.m.q, c.ge, air);
        const vl = -Math.cos(b.h) * b.vx + Math.sin(b.h) * b.vz;
        poseCar(g, dt, { v, delta: v > 3 ? clamp(Math.atan2(vl - b.w * 1.35, v) + c.st * .10, -.7, .7) : c.st * .5, brake: c.brk > .05, lock: false, pose: c.pose, night: this.world.env.night });
        c.loose = SURF[under(tr, L.i, L.d)].loose;
      }
      g.rotation.set(-c.pose.P, c.vh, c.pose.Q, 'YXZ');
      wear(g, dt, { hp: Math.max(0, c.hp / c.spec.hp), loose: c.loose, wet: this.world.env.w || 0, v });
      this.fx.car(c, dt);
    }
    this.world.road.follow(this.t, this.cars.values());
    const fade = Math.exp(-7 * dt);
    for (const s of this.shots.values()) {
      s.x += s.vx * dt + s.ox * (fade - 1);
      s.z += s.vz * dt + s.oz * (fade - 1);
      s.ox *= fade;
      s.oz *= fade;
    }
    this.fx.update(dt);
    this.hum();
    this.camera(dt, inp);
    if (me.g.visible)
      this.surround?.update(this.renderer, me.g.position);
    this.world.update?.(this.cam, dt);
    this.look = !!inp.look;
    this.screen.update(dt);
    audio.drive(dt, this, drive);
  }
  // What the pad in the hands feels: a blow, k from 0 to 1, for ms; between the blows the hum of kerbs, cobbles and sand.
  shake(k, ms) {
    const now = performance.now();
    if (now < this.still && k < this.blow)
      return;
    this.blow = k;
    this.still = now + ms;
    this.keys?.rumble(k, k * .6, ms);
  }
  hum() {
    const { b, dead, done } = this.me;
    if (b.buzz < .12 || dead || done || performance.now() < this.still)
      return;
    this.blow = 0;
    this.still = performance.now() + 100;
    this.keys?.rumble(0, .5 * Math.min(1, b.buzz) ** 1.5, 130);
  }
  // The own car and every rival that it touches. The server hears of the contact; until the news of that rival includes it,
  // their speed is corrected here, or they would stand in the way like a wall.
  contacts(solo) {
    const { me } = this;
    for (const c of this.cars.values()) {
      if (c.me || c.dead || c.safe > 0)
        continue;
      const q = meet(me.b, me.spec, c.b, c.spec);
      if (!q)
        continue;
      this.rams.push([c.id, ...q]);
      if (q[0] > 1.5)
        this.shake(q[0] / 18, 110);
      // The server tells only of blows; a light touch is heard here.
      if (q[0] > 1.5 && q[0] <= 9 && this.t > (this.touched || 0)) {
        this.touched = this.t + .25;
        audio.crash(q[0]);
      }
      if (!solo)
        c.kicks.push({ x: q[1], z: q[2], w: q[3], until: this.t + (c.bot ? this.ping / 2000 + 1 / 30 : .05) });
    }
  }
  // The last ten seconds of the player's own driving, one row per physics step; B saves them for later study.
  record(inp) {
    const b = this.me.b, r = v => Math.round(v * 1e4) / 1e4;
    if (this.tape.length >= 600)
      this.tape.shift();
    let near = 99;
    for (const c of this.cars.values())
      if (!c.me && !c.dead)
        near = Math.min(near, Math.hypot(c.b.x - b.x, c.b.z - b.z));
    this.tape.push([this.t, inp.gas, inp.brake, inp.s, inp.hb ? 1 : 0, b.x, b.y, b.z, b.h, b.vx, b.vy, b.vz, b.w, b.spin, b.st, b.slide, b.d, b.i, b.hitWall, b.boost, b.stun, b.air ? 1 : 0, near].map(r));
  }
  async mark() {
    if (this.tape.length < 30)
      return;
    const m = { v: 1, at: new Date().toISOString(), track: this.cfg.track, car: this.me.spec.id, dt: DT, cols: 't gas brake steer hand x y z h vx vy vz w spin st slide d i wall boost stun air near'.split(' '), rows: this.tape.slice() };
    if (this.dials)
      m.dials = this.dials;
    const body = JSON.stringify(m);
    const ok = await fetch('/moment', { method: 'POST', body }).then(r => r.ok, () => false);
    if (!ok) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
      a.download = `karambol-${m.track}-${m.car}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    this.feed(ok ? say('Момент записан') : say('Момент скачан файлом'));
    audio.sfx('pick');
  }
  // Before the start the camera swings around the car from the front, on the side where nobody stands; after the finish it slowly circles.
  staging() {
    const { me, t } = this;
    if (me.done) {
      this.endAt ??= t;
      const k = clamp((t - this.endAt) / 2.5, 0, 1);
      return [(t - this.endAt) * .38 * k, k * k * (3 - 2 * k) * .75];
    }
    if (t > START_SEEN)
      return [0, 0];
    const k = clamp((START_SEEN - t) / 2.9, 0, 1), e = k * k * (3 - 2 * k);
    this.side ??= Math.sign(locate(this.tr, me.b.x, me.b.z, me.b.i, 4).d) || 1;
    return [this.side * 2.5 * e, e];
  }
  // Which share of the way from the car to the camera lies on this side of the barrier, not less than .7.
  room(x, z) {
    const { b } = this.me, lim = this.tr.wall - .45, own = Math.min(Math.abs(b.d), lim - .3), o = place(this.tr, x, z, b.i, this.eye ||= newPlace()).d * Math.sign(b.d);
    return o > lim ? Math.max(.7, (lim - own) / (o - own)) : 1;
  }
  camera(dt, inp) {
    const me = this.me, b = me.b, g = me.g.position, C = this.view ||= {};
    Object.assign(C, { x: g.x, y: g.y, z: g.z, tall: me.g.userData.tall, h: me.vh, vx: me.dead ? 0 : b.vx, vz: me.dead ? 0 : b.vz, ax: b.ax, ay: b.ay, slope: me.pose.P, air: b.air, land: this.land || 0, buzz: b.buzz + Math.min(1, (this.thump || 0) * .12), boost: b.boost > 0, room: (x, z) => this.room(x, z) });
    this.land = this.thump = 0;
    const [orbit, show] = this.staging();
    this.staged = show > .02;
    this.chase.update(dt, C, inp.look, orbit, show);
    const s = this.world.sun, d = this.world.sunDir;
    s.target.position.set(g.x, g.y, g.z);
    s.position.set(g.x + d.x * 240, g.y + d.y * 240, g.z + d.z * 240);
    this.world.sky.position.copy(this.cam.position);
  }
}
