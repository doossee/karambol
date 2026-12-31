import * as THREE from 'three';
import { ITEMS } from '../shared/cars.js';
import { AX } from './carmodel.js';
import { card, GLOW, PUFF } from './fxcards.js';
import { ARC, COMET, FLAME, TRAIL } from './fxribbons.js';
import { HEAT, RING } from './fxwaves.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// The colour of each item as light.
export const TINT = Object.fromEntries(ITEMS.map(i => [i.id, new THREE.Color(i.color).toArray()]));
// Ends of the exhausts in the car's own axes: to the side, up, back (art/car_shapes.py).
const PIPES = { strizh: [.10, .345, -1.94], kometa: [.33, .255, -2.32], gyurza: [.115, .365, -2.18], mayatnik: [.40, .31, -2.18],
  bars: [.515, .325, -2.20], kochevnik: [.33, .57, -2.12], molot: [.60, .275, -2.39], kaban: [.40, .42, -2.28] };
const pipes = id => {
  const own = AX[id]?.nozzle;
  if (own)
    return own;
  const [x, y, z] = PIPES[id] || PIPES.bars;
  return [[x, y, z], [-x, y, z]];
};
const POINTS = 26, LINES = 6;
const FLASH = card({ clip: GLOW, life: .16, size: [1, 1.7], alpha: 1, show: 0, fade: 0, drag: 0 });
const VAPOUR = card({ clip: PUFF, life: .42, size: [.25, 1.15], tint: [.8, .82, .85], alpha: .24, drag: 3, show: .05, fade: .1, from: .45 });
const MOTE = card({ clip: GLOW, life: .5, size: [.10, .03], alpha: 1, show: .1, fade: .4, drag: 1.5 });
const EMBER = [1, .42, .13], WHITE = [1, .93, .84], RED = [1, .035, .015];

const P = new THREE.Vector3(), Q = new THREE.Vector3();
// A point of a car in the world. Its +x is the left side, +z the nose.
export const on = (g, x, y, z, out) => out.set(x, y, z).applyQuaternion(g.quaternion).add(g.position);

// Between number i of a trail and the same number of its next point.
const between = (a, i, u, step = 4) => a[i] + (a[i + step] - a[i]) * u;
// Where the age T lies on a trail of so many points, newest first, each `step` numbers long with its time as the last one.
const ageAt = (a, step, many, now, T) => {
  const old = n => now - a[(n + 1) * step - 1];
  let n = 0;
  while (n < many - 2 && old(n + 1) < T)
    n++;
  return n + clamp((T - old(n)) / Math.max(old(n + 1) - old(n), 1e-6), 0, 1);
};

// Glowing marks on the thrown balls: six dots on the Cue Ball, as referees use it to see its spin, a wide band on the Double.
const DOTS = 'smoothstep(.945, .965, max(max(abs(o.x), abs(o.y)), abs(o.z)))',
  BAND = 'smoothstep(.46, .42, abs(o.x)) * (1. - .85 * smoothstep(.05, .03, abs(abs(o.x) - .30)))';
function polished(color, glow, mark) {
  const m = new THREE.MeshPhysicalMaterial({ color, emissive: glow, roughness: .12, clearcoat: 1, clearcoatRoughness: .02 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOut = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOut;')
      .replace('#include <emissivemap_fragment>', `{
  vec3 o = normalize(vOut);
  float mark = ${mark}, rim = pow(clamp(1. - dot(normal, normalize(vViewPosition)), 0., 1.), 2.5);
  diffuseColor.rgb *= 1. - .9 * mark;
  totalEmissiveRadiance *= mark * 3.4 + rim * 1.6 + .02;
}`);
  };
  m.customProgramCacheKey = () => 'ball' + mark;
  return m;
}

// How the weapons look in the air and on the cars. What they do is decided in shared/weapons.js.
export class Arms {
  constructor(race, fx) {
    this.race = race;
    this.fx = fx;
    this.ball = new THREE.SphereGeometry(.42, 32, 22);
    this.skin = { bitok: polished('#e9dfc8', '#ff2410', DOTS), duplet: polished('#e9dfc8', '#ffa414', BAND) };
    this.shocks = [];
    this.links = [];
    this.pits = [];
    this.time = 0;
    this.night = !!race.world.env.night;
  }
  join(c) {
    c.arms = { rush: 0, was: false, ring: 0, push: false, pop: 0, tails: new Float32Array(12 * 7), many: 0 };
  }
  // A thrown ball or pocket appears; the race keeps what is returned as s.o.
  shot(kind) {
    const o = { kind, t: 0, y: null, many: 0, trail: new Float32Array(POINTS * 4), mesh: null, pocket: null, node: undefined, sparks: 0 };
    if (kind !== 'luza') {
      o.mesh = new THREE.Mesh(this.ball, this.skin[kind]);
      o.mesh.castShadow = true;
      this.race.scene.add(o.mesh);
      this.race.world.light.movers.push(o.mesh);
    }
    return o;
  }
  gone(s) {
    const { o } = s, { cards, sparks, pockets } = this.fx;
    if (o.mesh) {
      const { bodies, movers } = this.race.world.light;
      this.race.scene.remove(o.mesh);
      movers.splice(movers.indexOf(o.mesh), 1);
      bodies.delete(o.mesh);
    }
    if (o.pocket)
      pockets.remove(o.pocket);
    else if (o.y != null) {
      cards.add(FLASH, s.x, o.y, s.z, 0, 0, 0, 1.1, 2.2, 1, TINT[s.kind]);
      sparks.burst(8, s.x, o.y, s.z, o.y - .9, 7, s.vx * .2, 1, s.vz * .2, EMBER, .35);
    }
  }
  // The moment of a throw or of switching something on.
  use(e, c) {
    const { cards, light, sparks } = this.fx, g = c.g, tint = TINT[e.w], dir = e.back ? -1 : 1;
    if (e.w === 'pit')
      this.pits.push({ c, t: 0 });
    if (e.w === 'bitok' || e.w === 'duplet' || e.w === 'luza') {
      on(g, 0, .8, dir * (c.spec.hl + .5), P);
      const s = Math.sin(c.vh) * dir, k = Math.cos(c.vh) * dir;
      cards.add(FLASH, P.x, P.y, P.z, c.b.vx, 0, c.b.vz, 1.5, 5, .8, tint);
      light.flash(P.x, P.y, P.z, 9, tint, 5, .16);
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * 6.283, r = 2.6;
        cards.add(VAPOUR, P.x, P.y, P.z, c.b.vx * .8 + k * Math.cos(a) * r + s * 5, Math.sin(a) * r,
          c.b.vz * .8 - s * Math.cos(a) * r + k * 5, .8, .8, 1, VAPOUR.tint, g.position.y);
      }
      sparks.burst(10, P.x, P.y, P.z, g.position.y, 5, c.b.vx + s * 12, 1, c.b.vz + k * 12, EMBER, .3);
    }
  }
  // The Rush sets in.
  rush(c) {
    const { cards, light } = this.fx, g = c.g, s = Math.sin(c.vh), k = Math.cos(c.vh);
    on(g, 0, .75, -c.spec.hl - .6, P);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * 6.283, r = 7.5;
      cards.add(VAPOUR, P.x + k * Math.cos(a) * .7, P.y + Math.sin(a) * .5, P.z - s * Math.cos(a) * .7,
        c.b.vx * .72 + k * Math.cos(a) * r, Math.sin(a) * r * .75 + .6, c.b.vz * .72 - s * Math.cos(a) * r, 1.1, 1, 1, VAPOUR.tint, g.position.y);
    }
    cards.add(FLASH, P.x, P.y, P.z, c.b.vx, 0, c.b.vz, 1.6, 5, 1, EMBER);
    light.flash(P.x, P.y, P.z, 12, EMBER, 7, .25);
    c.arms.ring = .001;
  }
  link(e) {
    this.links = this.links.filter(l => l.a !== e.id);
    this.links.push({ a: e.id, b: e.to, t: 0, T: e.T });
  }
  update(dt) {
    this.time += dt;
    for (const s of this.race.shots.values())
      this.fly(s, dt);
    for (const c of this.race.cars.values())
      this.engine(c, dt);
    this.links = this.links.filter(l => this.pull(l, dt));
    this.pits = this.pits.filter(p => this.mend(p, dt));
    this.shocks = this.shocks.filter(s => {
      s.t += dt;
      if (s.t < s.T && !s.c.dead)
        this.crackle(s.c, s.tint, 1 - s.t / s.T, 4);
      return s.t < s.T;
    });
  }
  fly(s, dt) {
    const { o } = s, { cards, light, ribbons, sparks } = this.fx;
    o.t += dt;
    o.y = o.y == null || s.new ? s.y : o.y + (s.y - o.y) * Math.min(1, dt * 18);
    s.new = false;
    const speed = Math.hypot(s.vx, s.vz);
    if (s.kind === 'luza' && speed < .1) {
      if (!o.pocket)
        this.landed(s, o);
      return;
    }
    const cue = s.kind === 'bitok', pocket = s.kind === 'luza', tint = TINT[s.kind], y = o.y, life = cue ? .24 : pocket ? .26 : .18;
    if (o.mesh) {
      o.mesh.position.set(s.x, y, s.z);
      o.mesh.rotation.set(o.t * 13, Math.atan2(s.vx, s.vz), 0, 'YXZ');
    }
    // The trail: newest point first, each with its time.
    const a = o.trail;
    a.copyWithin(4, 0, (POINTS - 1) * 4);
    a[0] = s.x;
    a[1] = y;
    a[2] = s.z;
    a[3] = this.time;
    o.many = Math.min(POINTS, o.many + 1);
    // It always runs out to nothing, on its own oldest point if the trail is still too short.
    const T = Math.max(1e-3, Math.min(life, this.time - a[o.many * 4 - 1])), end = o.many > 1 ? ageAt(a, 4, o.many, this.time, T) : -1;
    const line = (style, wide, r, g, b, turn = 0) => {
      // A line that winds around the way of the ball needs more points than the way itself.
      const nx = s.vz / speed, nz = -s.vx / speed, fine = turn ? 4 : 1;
      for (let i = 0; i <= Math.ceil(end * fine); i++) {
        const at = Math.min(i / fine, end), first = Math.min(Math.floor(at), o.many - 2), n = first * 4, u = at - first,
          q = Math.min(1, (this.time - between(a, n + 3, u)) / T);
        const k = style === COMET ? 1 : (1 - q) ** 1.6, h = turn ? .34 * Math.min(1, q * 6) : 0, w = turn + q * 15 - this.time * 26;
        ribbons.point(between(a, n, u) + nx * Math.cos(w) * h, between(a, n + 1, u) + Math.sin(w) * h,
          between(a, n + 2, u) + nz * Math.cos(w) * h, wide * (style === COMET ? 1 : 1 - q * .7), r * k, g * k, b * k, style, q);
      }
      ribbons.cut();
    };
    const [r, g, b] = tint, eye = this.race.cam.position, far = Math.hypot(s.x - eye.x, s.z - eye.z);
    line(COMET, cue ? .50 : .34, r * 3.6 + .3, g * 3.6 + .08, b * 3.6 + .04);
    if (cue)
      for (const turn of [.01, 3.15])
        line(TRAIL, .06, r * 5, g * 5 + .4, b * 5 + .2, turn);
    // The halo keeps a least size on the screen, so that a ball is seen from far and in the rear window. Close by the ball itself is enough.
    const size = (pocket ? 1.5 : 1.15) + clamp(far - 25, 0, 110) * .016, pulse = cue ? 1 + .25 * Math.sin(this.time * 34) : 1,
      off = clamp((far - 4) / 14, .15, 1);
    cards.glow(s.x, y, s.z, size, tint, (cue ? 3.0 : 2.4) * pulse * off);
    cards.glow(s.x, y, s.z, size * .42, WHITE, 1.5 * off * off);
    light.lamp(s.x, y, s.z, cue ? 9 : 7, tint, cue ? 3.4 : 2.6);
    if (pocket) {
      for (let i = 0; i <= 20; i++) {
        const w = i / 20 * 6.283 + this.time * 9;
        ribbons.point(s.x + Math.cos(w) * 1.05, y + Math.sin(w * 2 + this.time * 5) * .12, s.z + Math.sin(w) * 1.05, .12, r * 6, g * 6, b * 6, TRAIL);
      }
      ribbons.cut();
    }
    o.sparks += dt * (cue ? 70 : 34);
    for (; o.sparks > 1; o.sparks--)
      sparks.add(s.x, y - .3, s.z, s.vx * .35 + (Math.random() - .5) * 7, 1 + Math.random() * 3.5, s.vz * .35 + (Math.random() - .5) * 7,
        .2 + Math.random() * .3, y - .9, cue ? RED : EMBER, .008, .8);
  }
  landed(s, o) {
    const { cards, light, pockets, sparks } = this.fx;
    o.pocket = pockets.lay(s.x, s.z, o.node);
    const { y } = o.pocket;
    light.flash(s.x, y + .6, s.z, 9, TINT.luza, 4, .3);
    cards.add(FLASH, s.x, y + .4, s.z, 0, 0, 0, 2, 2.4, 1.4, TINT.luza);
    sparks.burst(16, s.x, y + .15, s.z, y, 7, 0, 2, 0, TINT.luza, .45);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * 6.283;
      cards.add(VAPOUR, s.x + Math.cos(a) * 1.8, y + .2, s.z + Math.sin(a) * 1.8, Math.cos(a) * 5, .8, Math.sin(a) * 5, 1.1, .8, 1, VAPOUR.tint, y);
    }
  }
  // Exhaust flames, tail lights drawn out by speed, the air behind a Rush.
  engine(c, dt) {
    const { b, g, arms: m } = c, { light, waves } = this.fx, { speed } = c.fx, back = pipes(c.car)[0][2];
    const going = b.boost > 0 && g.visible && !c.dead;
    m.rush += ((going ? Math.min(1, .35 + b.boost) : 0) - m.rush) * Math.min(1, dt * (going ? 16 : 8));
    if (going && !m.was)
      this.rush(c);
    m.was = going;
    if (m.ring) {
      m.ring += dt * 2.4;
      on(g, 0, .9, c.spec.hl + 1, P);
      waves.bendAt(RING, P.x, P.y, P.z, 5, .5, m.ring);
      if (m.ring > 1)
        m.ring = 0;
    }
    // Not on the player's own car: right before the eye the streaks would lie across the road like beams.
    if (!c.me)
      this.tails(c, m, m.rush > .05 ? m.rush : this.night && speed > 22 ? .5 : 0);
    if (!g.visible || c.dead)
      return;
    if (m.rush < .04) {
      this.pops(c, m, dt);
      return;
    }
    const k = m.rush;
    this.flames(c, k, (.85 + .5 * k) * (.9 + .2 * Math.sin(this.time * 61)));
    on(g, 0, .5, back - .8, P);
    light.lamp(P.x, P.y, P.z, 7.5, EMBER, 3.2 * k * (.85 + .3 * Math.random()));
    on(g, 0, .7, back - 1.7, P);
    waves.bendAt(HEAT, P.x, P.y, P.z, 1.5, .9 * k);
  }
  // Tongues of fire out of all pipes for this frame. k: strength, long: m.
  flames(c, k, long) {
    const { cards, ribbons } = this.fx, { g } = c;
    for (const [x, y, z] of pipes(c.car)) {
      for (let i = 0; i < 8; i++) {
        const q = i / 7;
        on(g, x, y + .03 * q, z - q * long, P);
        ribbons.point(P.x, P.y, P.z, (.09 + .10 * Math.sin(Math.min(1, q * 1.5) * 2.4)) * (.6 + .4 * k), EMBER[0] * 5 * k,
          EMBER[1] * 4 * k, EMBER[2] * 4 * k, FLAME, q);
      }
      ribbons.cut();
      on(g, x, y, z - .10, P);
      cards.glow(P.x, P.y, P.z, .40 + .08 * Math.random(), EMBER, 2.2 * k);
      cards.glow(P.x, P.y, P.z, .13, [.55, .72, 1], 5 * k);
    }
  }
  // Fuel goes off in the exhaust when a gear is changed or the foot comes off the pedal at speed.
  pops(c, m, dt) {
    const { b } = c, push = c.me ? b.thr > .5 && b.cut <= 0 : !(c.brk > .3), { light } = this.fx;
    if (m.push && !push && c.fx.speed > 16 && this.near(c, 90))
      m.pop = c.me && b.cut > 0 ? .07 : .1 + Math.random() * .34;
    m.push = push;
    if (!(m.pop > 0))
      return;
    m.pop -= dt;
    // On for two frames in five or so: a crackle, not a burner.
    if (Math.sin(this.time * 71 + c.b.i) < .25)
      return;
    this.flames(c, .62, .24 + .2 * Math.random());
    on(c.g, 0, .4, -c.spec.hl - .4, P);
    light.lamp(P.x, P.y, P.z, 4, EMBER, 1.2);
  }
  near(c, far) {
    const G = c.g.position, p = this.race.cam.position;
    return Math.abs(G.x - p.x) < far && Math.abs(G.z - p.z) < far;
  }
  tails(c, m, power) {
    const { ribbons } = this.fx, { g, spec } = c, a = m.tails, N = a.length / 7;
    if (power < .02 || !g.visible) {
      m.many = 0;
      return;
    }
    a.copyWithin(7, 0, (N - 1) * 7);
    const A = AX[c.car] || AX.bars,
      [x, y, z] = A.tail || [A.x * .86, c.car === 'kochevnik' || c.car === 'kaban' ? .95 : .76, .10 - spec.hl];
    on(g, x, y, z, P);
    on(g, -x, y, z, Q);
    a.set([P.x, P.y, P.z, Q.x, Q.y, Q.z, this.time]);
    m.many = Math.min(N, m.many + 1);
    if (m.many < 2)
      return;
    const T = Math.max(1e-3, Math.min(.05 + .07 * m.rush, this.time - a[m.many * 7 - 1])), end = ageAt(a, 7, m.many, this.time, T);
    for (let side = 0; side < 6; side += 3) {
      for (let i = 0; i <= Math.ceil(end); i++) {
        const at = Math.min(i, end), first = Math.min(Math.floor(at), m.many - 2), o = first * 7, u = at - first,
          q = Math.min(1, (this.time - between(a, o + 6, u, 7)) / T), k = (1 - q) * (1 - q) * power * .42 * Math.min(1, q * 5),
          [x, y, z] = [0, 1, 2].map(j => between(a, o + side + j, u, 7));
        ribbons.point(x, y, z, .11 * (1 - q * .3), RED[0] * k, RED[1] * k, RED[2] * k, TRAIL);
      }
      ribbons.cut();
    }
  }
  // One electric thread between two points; it jumps to a new shape some thirty times a second.
  arc(ax, ay, az, bx, by, bz, wild, seed, wide, r, g, b, count = 14) {
    const { ribbons } = this.fx, beat = Math.floor(this.time * 30), rnd = n => {
      const v = Math.sin((seed + beat * 7.3 + n) * 127.1) * 43758.5453;
      return (v - Math.floor(v)) * 2 - 1;
    };
    const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz || 1;
    for (let i = 0; i < count; i++) {
      const q = i / (count - 1), free = Math.sin(q * 3.1416) * wild;
      const x = rnd(i * 3) * free, y = rnd(i * 3 + 1) * free * .8, z = rnd(i * 3 + 2) * free;
      // It leaves the straight line only sideways: where a thread turns back on itself the band tears.
      const s = q - (x * dx + y * dy + z * dz) / l2;
      ribbons.point(ax + dx * s + x, ay + dy * s + y, az + dz * s + z, wide, r, g, b, ARC);
    }
    ribbons.cut();
  }
  // A car crackles all over: short arcs jump along its body and light it up.
  crackle(c, tint, k, many) {
    const { cards, light } = this.fx, w = c.spec.hw + .06, h = c.spec.hl, [r, g, b] = tint;
    for (let i = 0; i < many; i++) {
      const n = Math.floor(this.time * 18) + i * 17, q = j => {
        const s = Math.sin((n + j) * 91.7) * 43758.5453;
        return s - Math.floor(s);
      };
      on(c.g, (q(0) < .5 ? -1 : 1) * w, .3 + q(1) * .8, (q(2) * 2 - 1) * h, E1);
      on(c.g, (q(3) * 2 - 1) * w, .5 + q(4) * .9, (q(5) * 2 - 1) * h, E2);
      this.arc(E1.x, E1.y, E1.z, E2.x, E2.y, E2.z, .22, i * 13 + 5, .10, r * 7 * k, g * 7 * k + .3, b * 7 * k, 8);
    }
    on(c.g, 0, .9, 0, E1);
    cards.glow(E1.x, E1.y, E1.z, 1.9, tint, .9 * k);
    light.lamp(E1.x, E1.y + .3, E1.z, 7, tint, 2.8 * k * (.75 + .5 * Math.random()));
  }
  shock(c, tint, T) {
    this.shocks = this.shocks.filter(s => s.c !== c);
    this.shocks.push({ c, tint, T, t: 0 });
  }
  pull(l, dt) {
    const a = this.race.cars.get(l.a), b = this.race.cars.get(l.b), { cards, light } = this.fx;
    l.t += dt;
    if (!a || !b || l.t > l.T || a.dead || b.dead)
      return false;
    on(b.g, 0, .72, 0, Q);
    // Whichever end of the puller faces the other car.
    const back = (Q.x - a.g.position.x) * Math.sin(a.vh) + (Q.z - a.g.position.z) * Math.cos(a.vh) < 0;
    on(a.g, 0, .72, back ? -a.spec.hl : a.spec.hl, P);
    const [r, g, v] = TINT.magnit, k = Math.min(1, l.t * 9) * Math.min(1, (l.T - l.t) * 4), long = P.distanceTo(Q),
      far = Q.distanceTo(this.race.cam.position);
    this.field(P, Q, long, k);
    for (let i = 0; i < 2; i++)
      this.arc(P.x, P.y, P.z, Q.x, Q.y, Q.z, .2 + Math.min(.5, long * .012), i * 31, .13, r * 5.5 * k, g * 5.5 * k + .3, v * 5.5 * k, 18);
    this.crackle(b, TINT.magnit, k, far > 16 ? 2 : 5);
    cards.glow(P.x, P.y, P.z, .7, TINT.magnit, 2 * k);
    light.lamp(P.x, P.y, P.z, 6, TINT.magnit, 2 * k * (.75 + .5 * Math.random()));
    if (Math.random() < dt * 45) {
      const t = .55, u = E1.set(Math.random() - .5, Math.random() * .8, Math.random() - .5).multiplyScalar(2);
      cards.add(MOTE, Q.x + u.x, Q.y + u.y, Q.z + u.z, (P.x - Q.x) / t + a.b.vx, (P.y - Q.y) / t, (P.z - Q.z) / t + a.b.vz, 1.4, 6, 1, TINT.magnit);
    }
    return true;
  }
  // The lines of a magnet's field from A to B: bows to both sides, with light that runs along them toward A.
  field(A, B, long, k) {
    const { ribbons } = this.fx, [r, g, v] = TINT.magnit, dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1, eye = this.race.cam.position;
    for (let i = 0; i < LINES; i++) {
      const n = (i >> 1) + 1, wide = (i & 1 ? 1 : -1) * n * Math.min(.95, long * .06);
      for (let j = 0; j <= 20; j++) {
        const q = j / 20, bow = Math.sin(q * 3.1416) ** .75, sway = wide * bow + .05 * Math.sin(q * 11 + this.time * 17 + i),
          run = (q * long * .09 + this.time * 4.4 + i * .37) % 1;
        const x = A.x + dx * q + dz / l * sway, y = A.y + (B.y - A.y) * q + (.42 - .20 * n) * bow, z = A.z + dz * q - dx / l * sway,
          s = k * (.5 + 4.6 * run ** 5) * (1.1 - n * .2);
        ribbons.point(x, y, z, .05 + .0024 * Math.hypot(x - eye.x, z - eye.z), r * s, g * s + .05 * s, v * s, TRAIL);
      }
      ribbons.cut();
    }
  }
  // Pit Stop: a sheet of light climbs through the car, twice; on the fast graphics rings do it.
  mend(p, dt) {
    const { c } = p, { cards, light, ribbons, scans } = this.fx, [r, g, b] = TINT.pit;
    p.t += dt;
    if (p.t > 1.1 || c.dead)
      return false;
    for (const late of [0, .46]) {
      const q = (p.t - late) / .62;
      if (q <= 0 || q >= 1)
        continue;
      if (scans) {
        scans.show(c, .04 + q * 1.4, Math.min(1, q * 9, (1 - q) * 4));
        continue;
      }
      const k = Math.sin(q * 3.1416), w = c.spec.hw + .22 - q * .12, h = c.spec.hl + .25 - q * .35, round = v => Math.sign(v) * Math.abs(v) ** .45;
      for (let i = 0; i <= 32; i++) {
        const a = i / 32 * 6.2832;
        on(c.g, round(Math.cos(a)) * w, .08 + q * 1.5, round(Math.sin(a)) * h, P);
        ribbons.point(P.x, P.y, P.z, .055, r * 3.4 * k, g * 3.4 * k, b * 3.4 * k, TRAIL);
      }
      ribbons.cut();
    }
    const q = p.t / 1.1;
    on(c.g, 0, .7, 0, P);
    light.lamp(P.x, P.y, P.z, 6, TINT.pit, 1.3 * Math.sin(q * 3.1416));
    if (Math.random() < dt * 60) {
      on(c.g, (Math.random() * 2 - 1) * (c.spec.hw + .2), .2 + Math.random(), (Math.random() * 2 - 1) * c.spec.hl, P);
      cards.add(MOTE, P.x, P.y, P.z, c.b.vx, 1.8, c.b.vz, .5, 9, 1, TINT.pit);
    }
    return true;
  }
  dispose() {
    this.ball.dispose();
    for (const m of Object.values(this.skin))
      m.dispose();
  }
}
const E1 = new THREE.Vector3(), E2 = new THREE.Vector3();
