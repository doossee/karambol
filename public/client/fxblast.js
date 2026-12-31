import * as THREE from 'three';
import { height, newPlace, place } from '../shared/surface.js';
import { AX } from './carmodel.js';
import { charred } from './carpaint.js';
import { ruin } from './carwear.js';
import { on, TINT } from './fxarms.js';
import { BLAST, card, GLOW, GRIT, PUFF } from './fxcards.js';
import { COMET } from './fxribbons.js';
import { RING } from './fxwaves.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, any = v => (Math.random() * 2 - 1) * v;
const EMBER = [1, .42, .13], COLD = [.16, .40, 1];

const FLASH = card({ clip: GLOW, life: .09, size: [1, 1.2], alpha: 1, show: 0, fade: 0, drag: 0 });
const FIRE = card({ clip: BLAST, life: .88, size: [.70, 2.05], tint: [.15, .135, .12], alpha: .97, drag: 5.4, rise: 5, spin: .7,
  show: .01, fade: .55, hot: 1 });
const FLAME = card({ clip: BLAST, life: .46, size: [.20, .50], tint: [.16, .13, .11], alpha: .85, drag: 1.8, rise: 8, spin: .2, show: .12,
  fade: .3, hot: .92, from: .07, to: .65, long: 1.8 });
const SMOKE = card({ clip: PUFF, life: 2.5, size: [.7, 3.3], tint: [.05, .046, .043], alpha: .62, drag: 1.5, rise: 1.5, show: .14,
  fade: .22, from: .12 });
const PALE = card({ clip: PUFF, life: 1.2, size: [.22, 1.35], tint: [.42, .42, .43], alpha: .30, drag: 2, rise: 1.2, show: .1, fade: .2, from: .15 });
const SKIRT = card({ foot: true, clip: PUFF, life: 1.15, size: [.6, 2.5], alpha: .40, drag: 3.4, rise: .35, show: .03, fade: .16, from: .16 });
const DIRT = card({ clip: GRIT, life: .75, size: [.25, .95], tint: [.07, .062, .055], alpha: 1, drag: .8, rise: -9, show: .01, fade: .5,
  spin: 1, long: 1.3 });
const TRAILING = card({ clip: PUFF, life: .8, size: [.12, .72], tint: [.045, .041, .038], alpha: .34, drag: 2, rise: .8, show: .08,
  fade: .1, from: .45 });

// Everything violent: explosions, blows on cars, scraping, cars on fire and cars that are done for.
export class Blasts {
  constructor(race, fx) {
    this.race = race;
    this.fx = fx;
    this.L = newPlace();
    this.rings = [];
    this.last = { t: -9, x: 0, y: 0, z: 0 };
    this.embers = { value: 1 };
    this.dust = fx.tyres.dust;
    this.q = new THREE.Quaternion();
    this.p = new THREE.Vector3();
    this.v = new THREE.Vector3();
    this.e = new THREE.Euler();
  }
  // What effects.js compiles before the race: the burnt look of one car; its programs serve all of them.
  get burnt() {
    const [c] = this.race.cars.values();
    return this.char(c);
  }
  // The materials of a car that has burnt out.
  char(c) { return c.burnt ||= charred(c.g.userData.look, this.embers, this.fx.low); }
  // Fire at a point. power: 1 is a Cue Ball on a car. (vx, vz): the speed it takes along. node: a place of the track near by.
  blast(x, y, z, power, vx, vz, node, tint = EMBER) {
    const { cards, light, sparks, marks } = this.fx, { tr } = this.race, L = place(tr, x, z, node, this.L), size = Math.sqrt(power);
    const ground = height(tr, L.i + L.f, clamp(L.d, -tr.wall, tr.wall), true), few = this.fx.low ? .5 : 1;
    cards.add(FLASH, x, y, z, vx, 0, vz, 4.4 * size, 2.2, 1, tint);
    cards.add(FLASH, x, y, z, vx, 0, vz, 1.9 * size, 5.5, .8, [1, .84, .62]);
    light.flash(x, y + 1, z, 20 * size, tint, 5, .42);
    for (let i = 0; i < 13 * size * few; i++) {
      const a = Math.random() * 6.283, up = Math.random(), s = (2 + Math.random() * 6) * size;
      cards.add(FIRE, x + Math.cos(a) * .5, y + up * .6, z + Math.sin(a) * .5, vx + Math.cos(a) * s, up * 6.5, vz + Math.sin(a) * s,
        (.62 + Math.random() * .62) * size, 1, .7 + Math.random() * .6, FIRE.tint, ground);
    }
    for (let i = 0; i < 7 * size * few; i++)
      cards.add(SMOKE, x + any(1.2), y + .7 + Math.random(), z + any(1.2), vx * .7 + any(3.5), 2.5 + Math.random() * 3,
        vz * .7 + any(3.5), (.7 + Math.random() * .4) * size, .9, .8 + Math.random() * .5, SMOKE.tint, ground);
    for (let n = Math.round(20 * few), i = 0; i < n; i++) {
      const a = i / n * 6.283 + any(.15), s = (12 + Math.random() * 6) * size;
      cards.add(SKIRT, x + Math.cos(a), ground + .35, z + Math.sin(a), vx * .3 + Math.cos(a) * s, .6, vz * .3 + Math.sin(a) * s, size, 1,
        1, this.dust);
    }
    for (let i = 0; i < 9 * few; i++)
      cards.add(DIRT, x, ground + .3, z, vx * .4 + any(9), 4 + Math.random() * 7, vz * .4 + any(9), size, 1);
    sparks.burst(Math.round(130 * size * few), x, y, z, ground, 17 * size, vx * .6, 5, vz * .6, EMBER, .75, .008);
    marks.scorch(tr, L, 2.7 * size, .82);
    this.ring(x, y, z, 7.5 * size, 1);
  }
  ring(x, y, z, size, strength) {
    this.rings.push({ x, y, z, size, strength, t: 0 });
  }
  boom(e, node) {
    const { cards, light, sparks } = this.fx, { tr } = this.race;
    Object.assign(this.last, { t: this.race.t, x: e.x, y: e.y, z: e.z });
    if (e.w === 'sunk' || e.w === 'luza') {
      // Into the pocket: light shoots up out of the hole.
      const L = place(tr, e.x, e.z, node, this.L), y = height(tr, L.i + L.f, L.d, true);
      cards.add(FLASH, e.x, y + .5, e.z, 0, 0, 0, 3.4, 3.4, 1.8, TINT.luza);
      light.flash(e.x, y + .8, e.z, 13, TINT.luza, 6, .4);
      sparks.burst(46, e.x, y + .1, e.z, y, 6, 0, 9, 0, TINT.luza, .8, .010);
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * 6.283;
        cards.add(SKIRT, e.x + Math.cos(a) * 1.7, y + .3, e.z + Math.sin(a) * 1.7, Math.cos(a) * 6, 1.6, Math.sin(a) * 6, .7, .9, 1, this.dust);
      }
      this.ring(e.x, y + .8, e.z, 4.5, .8);
    }
    else if (e.w === 'clash')
      this.blast(e.x, e.y, e.z, .55, 0, 0, node, [1, .55, .22]);
  }
  // The blow of a weapon or of another car. Shots have told their place in boom() just before.
  hit(e, c, by) {
    const { cards, light, sparks, arms } = this.fx, { g, b } = c, G = g.position, f = c.fx, { last } = this, seen = this.race.t - last.t < .25;
    const vx = f.vx, vz = f.vz, shot = e.w === 'bitok' || e.w === 'duplet';
    // Direction from the car to where it was struck.
    let dx = -(e.px || 0), dz = -(e.pz || 0);
    if (shot && seen) {
      dx = last.x - G.x;
      dz = last.z - G.z;
    }
    else if (by && !e.px) {
      dx = by.g.position.x - G.x;
      dz = by.g.position.z - G.z;
    }
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    const x = G.x + dx * 1.3, y = G.y + .75, z = G.z + dz * 1.3, share = c.me ? .25 : .62;
    if (shot) {
      const heavy = e.w === 'bitok' && e.dmg > 20;
      this.blast(x, y, z, heavy ? 1 : .5, vx * share, vz * share, b.i, heavy ? EMBER : [1, .56, .18]);
      this.pieces(c, heavy ? 22 : 9, dx, dz, heavy ? 8 : 6, heavy ? .3 : 0);
    }
    else if (e.w === 'razboy') {
      cards.add(FLASH, x, y, z, vx, 0, vz, 2.6, 4, 1.2, TINT.razboy);
      light.flash(x, y, z, 10, TINT.razboy, 6, .3);
      sparks.burst(40, x, y, z, G.y, 11, vx * .7, 3, vz * .7, COLD, .55, .008);
      this.pieces(c, 12, dx, dz, 6, 0);
      arms.shock(c, TINT.razboy, .7);
    }
    else if (e.w === 'luza') {
      sparks.burst(50, G.x, G.y + .1, G.z, G.y, 9, vx * .5, 3, vz * .5, undefined, .6, .009);
      this.pieces(c, 14, 0, 0, 5, 0);
      arms.shock(c, TINT.luza, .8);
    }
    else if (e.w === 'karambol')
      this.pieces(c, Math.min(12, Math.round(e.dmg * .8)), dx, dz, 5, 0);
  }
  // Pieces of a car fly off: panels in its colour, dark plastic, bare metal, a few of them on fire.
  pieces(c, n, dx, dz, force, burning) {
    const { debris, sparks } = this.fx, { g, spec } = c, f = c.fx, p = this.p;
    f.paint ||= new THREE.Color(c.paint).toArray();
    for (let i = 0; i < n * (this.fx.low ? .5 : 1); i++) {
      on(g, any(spec.hw), .25 + Math.random() * .75, any(spec.hl), p);
      p.x += dx * .7;
      p.z += dz * .7;
      const u = Math.random(), col = u < .5 ? f.paint : u < .82 ? [.012, .012, .013] : [.42, .43, .45],
        large = Math.random() < .3 ? 1 : .5, s = force * (.4 + Math.random() * .8);
      const ox = p.x - g.position.x, oz = p.z - g.position.z, o = Math.hypot(ox, oz) || 1;
      debris.add(0, p.x, p.y, p.z, f.vx * .72 + (ox / o + dx) * s, 2 + Math.random() * force * .8, f.vz * .72 + (oz / o + dz) * s,
        [(.16 + Math.random() * .42) * large, large * .6, (.12 + Math.random() * .3) * large], col, c.b.i, 6,
        Math.random() < burning ? 1 + Math.random() * 1.5 : 0);
    }
    // Splinters of glass: they glitter, they do not glow.
    for (let i = 0; i < n * 2; i++) {
      on(g, any(spec.hw * .8), .85 + Math.random() * .3, any(spec.hl * .5), p);
      sparks.add(p.x, p.y, p.z, f.vx * .7 + any(5) + dx * 3, 1 + Math.random() * 4, f.vz * .7 + any(5) + dz * 3, .5 + Math.random() * .6,
        g.position.y, [.55, .66, .74], .006, .16);
    }
  }
  // Two cars touch hard.
  bump(a, b, v) {
    const { cards, light, sparks } = this.fx, P = a.g.position, Q = b.g.position, k = clamp((v - 6) / 18, .15, 1);
    const x = (P.x + Q.x) / 2, y = (P.y + Q.y) / 2 + .55, z = (P.z + Q.z) / 2, vx = (a.fx.vx + b.fx.vx) / 2, vz = (a.fx.vz + b.fx.vz) / 2;
    sparks.burst(Math.round(18 + 46 * k), x, y, z, P.y, 6 + 8 * k, vx * .85, 1.5, vz * .85, EMBER, .5, .007);
    cards.add(FLASH, x, y, z, vx, 0, vz, 1 + k, 2.5, .7, EMBER);
    light.flash(x, y, z, 6 + 4 * k, EMBER, 4 * k, .18);
    for (let i = 0; i < 3 + 4 * k; i++)
      cards.add(PALE, x + any(.5), y - .2, z + any(.5), vx * .6 + any(2), .8, vz * .6 + any(2), .9, .8, .8, PALE.tint, P.y);
  }
  // Metal on a wall. side: 1 if the wall is to the right of the track.
  scrape(c, dt, side, hard) {
    const { cards, light, sparks } = this.fx, { g, spec } = c, f = c.fx, p = this.p, along = Math.cos(c.vh - Math.atan2(f.L.tx, f.L.tz)) < 0 ? -1 : 1;
    const nx = f.L.tz * side, nz = -f.L.tx * side, speed = f.speed;
    f.scrape = (f.scrape || 0) + dt * clamp(speed * 6.5, 0, 250) * hard * (this.fx.low ? .5 : 1);
    for (; f.scrape > 1; f.scrape--) {
      on(g, -side * along * (spec.hw - .02), .28 + Math.random() * .42, (Math.random() < .7 ? 1 : -1) * spec.hl * (.7 + Math.random() * .25), p);
      const t = Math.random() * dt, s = .45 + Math.random() * .5, out = Math.random() ** 2 * 7;
      sparks.add(p.x - f.vx * t, p.y, p.z - f.vz * t, f.vx * s + nx * out + any(1.4), Math.random() * 4.2, f.vz * s + nz * out + any(1.4),
        .2 + Math.random() * .55, g.position.y, EMBER, .008, .5 + Math.random() * .5);
    }
    on(g, -side * along * spec.hw, .5, spec.hl * .7, p);
    light.lamp(p.x + nx * .3, p.y, p.z + nz * .3, 5, EMBER, clamp(speed / 30, 0, 1) * (1 + Math.random() * 1.6) * hard);
    if (Math.random() < dt * 26 * hard)
      cards.add(PALE, p.x, p.y - .1, p.z, f.vx * .5 + nx * 1.5, .5, f.vz * .5 + nz * 1.5, .8, .7, .8, PALE.tint, g.position.y);
  }
  // Smoke and flames of a beaten car.
  suffer(c, dt) {
    const { cards, light } = this.fx, { g, spec } = c, f = c.fx, q = c.hp / spec.hp, p = this.p;
    if (q > .38 || c.dead)
      return;
    const bad = clamp((.38 - q) / .28, 0, 1), own = c.me ? .5 : 1;
    f.ill = (f.ill || 0) + dt * (9 + 16 * bad) * own;
    for (; f.ill > 1; f.ill--) {
      on(g, any(.45), .82, spec.hl * .62, p);
      const t = Math.random() * dt, k = .30 - .24 * bad;
      cards.add(PALE, p.x - f.vx * t, p.y, p.z - f.vz * t, f.vx * .55 + any(.6), 1.1 + Math.random(), f.vz * .55 + any(.6), .8 + bad * .5,
        (.55 + .75 * bad) * own, 1 + bad * .5, [k, k * .97, k * .95]);
      if (bad > .55 && !c.me)
        cards.add(FLAME, p.x, p.y - .08, p.z, f.vx * .94 + any(.4), .8, f.vz * .94 + any(.4), .8, 1, .8);
    }
    if (bad > .55 && !c.me) {
      on(g, 0, 1.1, spec.hl * .62, p);
      light.lamp(p.x, p.y, p.z, 5, EMBER, 1.6 + Math.random());
    }
  }
  wreck(c) {
    const { g, b, me } = c, f = c.fx, G = g.position, { debris, light } = this.fx;
    const L = place(this.race.tr, G.x, G.z, b.i, this.L), keep = me ? .45 : .58, [side, out] = me ? [1, 0] : this.away(L, G);
    this.blast(G.x, G.y + .8, G.z, me ? 1.1 : 1.45, f.vx * keep * .5, f.vz * keep * .5, b.i);
    this.pieces(c, 34, 0, 0, 9, .35);
    const fly = me ? 2.2 : 5.4 + Math.random(), turns = me ? 0 : Math.random() < .35 ? .5 : 1;
    f.wreck = { t: 0, x: G.x, y: G.y + .6, z: G.z, vx: f.vx * keep - L.tz * out, vy: fly, vz: f.vz * keep + L.tx * out,
      q: g.quaternion.clone(), roll: side * turns * 6.283 / (2 * fly / 9.8), yaw: any(me ? 2 : 1.6), pitch: any(.5), h: c.vh, node: b.i,
      flat: false, fire: 0, lost: me ? [0, 3] : [0, 1, 3], lean: me ? [.045, .08] : [.06, .03] };
    const A = AX[c.car] || AX.bars;
    this.burn(c);
    g.userData.pad.visible = false;
    for (const j of f.wreck.lost) {
      on(g, j & 1 ? A.x : -A.x, A.r, A.ax[j >> 1], this.p);
      const s = this.p.x - G.x, z = this.p.z - G.z, k = A.r / .36;
      debris.add(1, this.p.x, this.p.y + .3, this.p.z, f.vx * .75 + s * 5, 4 + Math.random() * 5, f.vz * .75 + z * 5, [k, k, k], [1, 1, 1], b.i, 7);
    }
    light.flash(G.x, G.y + 3, G.z, 28, EMBER, 3.5, .6);
  }
  // Where a wreck at place L is thrown: to the right (1) or the left (-1), and its speed that way along the normal of the track. The player
  // who comes from behind has to get past it and to see the road; beside the player it falls away from the car.
  away(L, G) {
    const { me, tr } = this.race, P = me.g.position, ahead = (G.x - P.x) * L.tx + (G.z - P.z) * L.tz, off = (G.z - P.z) * L.tx - (G.x - P.x) * L.tz;
    const close = ahead > -7 && ahead < 45 && Math.abs(off) < 5, beside = close && ahead < 6, full = Math.sign(off) * L.d > tr.wall - 4.5;
    const side = close ? (Math.sign(off) || 1) * (full && !beside ? -1 : 1) : L.d > 0 ? 1 : -1;
    return [side, side * (!close ? 2.6 : full && beside ? .6 : 5.6)];
  }
  // The rules know nothing of a wreck, so it keeps out of the player's own car by itself: to the side, where the wall leaves room for it.
  aside(w, spec, L, lim, dt) {
    const { me } = this.race, G = me.g.position, h = me.vh ?? me.b.h, fx = Math.sin(h), fz = Math.cos(h), dx = w.x - G.x, dz = w.z - G.z;
    const off = dz * fx - dx * fz, c = Math.abs(Math.cos(w.h - h)), s = Math.abs(Math.sin(w.h - h));
    const deep = me.spec.hw + spec.hl * s + spec.hw * c - .1 - Math.abs(off), long = me.spec.hl + spec.hl * c + spec.hw * s - .2;
    if (me.dead || !me.g.visible || deep < 0 || w.y - G.y > 2.2 || Math.abs(dx * fx + dz * fz) > long)
      return;
    const side = Math.sign(off) || 1, nx = -fz * side, nz = fx * side, out = L.tx * nz - L.tz * nx;
    if (Math.abs(L.d + out * deep) > lim)
      return;
    const push = deep * Math.min(1, dt * 18), more = Math.max(0, 4 - w.vx * nx - w.vz * nz);
    w.x += nx * push;
    w.z += nz * push;
    w.vx += nx * more;
    w.vz += nz * more;
  }
  // Swaps the look of a car for that of a wreck; heal() gives back what it was.
  burn(c) {
    const { look } = c.g.userData, burnt = this.char(c);
    c.g.traverse(o => {
      const part = Object.keys(burnt).find(k => o.material === look[k]);
      if (part) {
        o.userData.was = o.material;
        o.material = burnt[part];
      }
    });
    ruin(c.g);
  }
  heal(g) {
    g.traverse(o => {
      if (o.userData.was)
        o.material = o.userData.was;
      o.userData.was = null;
    });
    ruin(g, false);
  }
  // Takes wheel j off: front right, front left, rear right, rear left. The wheels of a car are objects of their own or four copies of one
  // mesh, whose places are written anew in every frame.
  bare({ wheels, place: at }, j) {
    if (wheels)
      wheels[j].h.visible = false;
    else {
      at.array.fill(0, j * 16, j * 16 + 12);
      at.needsUpdate = true;
    }
  }
  // Moves a wreck in place of the car until the car comes back.
  tumble(c, dt) {
    const w = c.fx.wreck, { g, spec } = c, { tr } = this.race, { q, v, e, p } = this, { cards, light } = this.fx;
    w.t += dt;
    w.vy -= 9.8 * dt;
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    w.z += w.vz * dt;
    const L = place(tr, w.x, w.z, w.node, this.L), lim = tr.wall - spec.hw - .4;
    w.node = L.i;
    if (Math.abs(L.d) > lim) {
      const s = Math.sign(L.d), over = Math.abs(L.d) - lim, nx = -L.tz * s, nz = L.tx * s, out = w.vx * nx + w.vz * nz;
      w.x -= nx * over;
      w.z -= nz * over;
      if (out > 0) {
        w.vx -= 1.4 * out * nx;
        w.vz -= 1.4 * out * nz;
        this.fx.sparks.burst(30, w.x + nx * spec.hw, w.y, w.z + nz * spec.hw, w.y - .6, 8, w.vx * .8, 2, w.vz * .8);
      }
    }
    if (!c.me)
      this.aside(w, spec, L, lim, dt);
    const ground = height(tr, L.i + L.f, clamp(L.d, -tr.wall, tr.wall), true), M = this.up(w.q),
      reach = spec.hw * .86 * Math.abs(M[0]) + .56 * Math.abs(M[1]) + spec.hl * .86 * Math.abs(M[2]);
    if (w.y < ground + reach) {
      const hard = -w.vy;
      w.y = ground + reach;
      if (hard > 1.2) {
        this.fx.sparks.burst(Math.round(20 + hard * 5), w.x, ground + .1, w.z, ground, 7, w.vx * .8, 2, w.vz * .8);
        for (let i = 0; i < 6; i++)
          cards.add(SKIRT, w.x + any(1.5), ground + .3, w.z + any(1.5), w.vx * .3 + any(4), .8, w.vz * .3 + any(4), .8, .9, 1, this.dust);
      }
      w.vy = hard > 2 ? hard * .22 : 0;
      w.flat = true;
      w.roll = w.pitch = 0;
      w.yaw *= Math.exp(-2.4 * dt);
      const slow = Math.max(0, 1 - 12 * dt / (Math.hypot(w.vx, w.vz) + .01));
      w.vx *= slow;
      w.vz *= slow;
    }
    w.h += w.yaw * dt;
    if (w.flat) {
      // On its wheels it sinks to the corner where one is missing.
      const n = this.lay(L, tr, ground), [down, over] = M[1] < 0 ? [0, Math.PI] : w.lean;
      q.setFromEuler(e.set(down - n[0], w.h, over + n[1], 'YXZ'));
      w.q.slerp(q, Math.min(1, dt * 7));
    }
    else {
      q.setFromEuler(e.set(w.pitch * dt, 0, w.roll * dt, 'YXZ'));
      w.q.multiply(q);
      q.setFromAxisAngle(v.set(0, 1, 0), w.yaw * dt);
      w.q.premultiply(q);
    }
    for (const j of w.lost)
      this.bare(g.userData, j);
    g.visible = true;
    g.quaternion.copy(w.q);
    g.position.set(0, -.6, 0).applyQuaternion(w.q).add(v.set(w.x, w.y, w.z));
    this.embers.value = Math.max(.3, 1 - w.t * .35) * (.85 + .3 * Math.random()) * this.fx.light.uniforms.bright.value;
    // It burns: tongues of fire and a dark column above it.
    w.fire += dt * (this.fx.low ? 12 : w.t < .7 ? 56 : 34);
    for (; w.fire > 1; w.fire--) {
      // The flames come out of whatever side is up now and lean back from the way of the wreck.
      on(g, any(spec.hw * .7), .65 + M[1] * .45 + any(.15), any(spec.hl * .8), p);
      cards.add(FLAME, p.x, p.y, p.z, w.vx * .8 + any(.8), 1.2, w.vz * .8 + any(.8), .7 + Math.random() * .8, 1, 1.2);
      cards.along(any(.4) - w.vx * .25, 1.5, any(.4) - w.vz * .25);
      if (Math.random() < .32)
        cards.add(SMOKE, p.x, p.y + .5, p.z, w.vx * .55 + any(.8), 2.6, w.vz * .55 + any(.8), .75, .75, .9, SMOKE.tint, ground);
    }
    // It lights the road and not itself: burnt metal has to stay black. As strong by day as at night.
    light.lamp(w.x, w.y + 1, w.z, 13, EMBER, (3 + 1.4 * Math.random()) / this.fx.light.uniforms.bright.value, 2.7);
  }
  // The y of a car's own three axes: how far each of them points up.
  up(q) {
    const { x, y, z, w } = q;
    return [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)];
  }
  // Slope of the road under a wreck along its nose and across.
  lay(L, tr, y) {
    const s = L.i + L.f, a = (height(tr, s + 1.2 / tr.ds, L.d, true) - y) / 1.2, b = (height(tr, s, clamp(L.d + 1, -tr.wall, tr.wall), true) - y);
    return [a, -b];
  }
  // The car comes back: whole again, and a cloud where the wreck was.
  mend(c) {
    const { g, fx: f } = c, w = f.wreck, { cards } = this.fx;
    if (!w)
      return;
    f.wreck = null;
    this.heal(g);
    for (const u of g.userData.wheels || [])
      u.h.visible = true;
    for (let i = 0; i < 7; i++)
      cards.add(SMOKE, w.x + any(1.6), w.y + Math.random(), w.z + any(1.6), any(2.5), 1.5, any(2.5), 1.1, .45, .8, [.11, .105, .10], w.y - .6);
  }
  // Fire and smoke behind a burning piece: a tail of flame along the way it came, or a small fire where it lies.
  trail(o, dt) {
    const { cards, ribbons } = this.fx, speed = Math.hypot(o.vx, o.vy, o.vz), k = Math.min(1, o.burn * 2.5);
    if (Math.random() < dt * 48)
      cards.add(TRAILING, o.x, o.y, o.z, o.vx * .15, .4, o.vz * .15, 1, 1);
    if (speed < 5) {
      if (Math.random() < dt * 24)
        cards.add(FLAME, o.x, o.y + .05, o.z, o.vx * .8, .5, o.vz * .8, .5, k, .8);
      return;
    }
    cards.glow(o.x, o.y, o.z, .26, EMBER, 1.1 * k);
    for (let i = 0; i < 7; i++) {
      const q = i / 6, t = q * Math.min(.13, 2.4 / speed), heat = k * (1 - q * .7);
      ribbons.point(o.x - o.vx * t, o.y - o.vy * t - 4.9 * t * t, o.z - o.vz * t, .05 + .10 * Math.sin(q * 3), 3 * heat,
        1.0 * heat * heat, .20 * heat * heat, COMET, q);
    }
    ribbons.cut();
  }
  // Sparks from the floor of a car that hits the road, and dust of a landing.
  land(c, hard, ground) {
    const { cards, sparks } = this.fx, { g, spec } = c, f = c.fx, p = this.p, k = clamp((hard - 2) / 8, 0, 1);
    for (const z of [spec.hl * .7, -spec.hl * .75]) {
      on(g, 0, .12, z, p);
      if (hard > 3)
        sparks.burst(Math.round(8 + 26 * k), p.x + any(.5), ground + .06, p.z + any(.5), ground, 3 + 3 * k, f.vx * .82, 1.2, f.vz * .82, EMBER, .5);
    }
    for (let i = 0; i < 4 + 8 * k; i++) {
      on(g, any(spec.hw + .3), .15, any(spec.hl), p);
      cards.add(SKIRT, p.x, ground + .25, p.z, f.vx * .35 + any(3), .5, f.vz * .35 + any(3), .55 + .3 * k, .5 + .4 * k, .8, this.dust);
    }
  }
  update(dt) {
    for (const r of this.rings) {
      r.t += dt / .34;
      this.fx.waves.bendAt(RING, r.x, r.y, r.z, r.size, r.strength, Math.min(1, r.t));
    }
    this.rings = this.rings.filter(r => r.t < 1);
  }
  dispose() {
    for (const c of this.race.cars.values())
      for (const m of Object.values(c.burnt || {}))
        m.dispose();
  }
}
