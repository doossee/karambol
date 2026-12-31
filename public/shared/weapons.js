import { locate } from './tracks.js';
import { ITEMS } from './cars.js';

// What every ball does, thrown forward or back. An item in the player's hand is one number: kind + 8 x (throws left - 1).
export const I = Object.fromEntries(ITEMS.map((x, i) => [x.id, i]));
export const kindOf = v => v & 7, leftOf = v => (v >> 3) + 1, fresh = k => k + 8 * ((ITEMS[k].shots || 1) - 1);
export const DMG = { bitok: 30, duplet: 15, razboy: 20, luza: 25 };
const r2 = v => Math.round(v * 100) / 100, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// Speed over the ground. A ball thrown back is slower, because the car behind is already driving into it.
const V = { bitok: [84, -46], duplet: [98, -52] };
// Strength when two things meet: the weaker one vanishes, the stronger one loses that much. Two Doubles stop a Cue Ball or close a Pocket.
// BLIND: so near, m, a Cue Ball flies straight on; with REACH it decides when a car can still slide out of its way: .7 to 1.1 s before the hit.
const FORCE = { bitok: 2, duplet: 1, luza: 2 }, BLIND = 20;
// How near the middle of a car a ball has to come to strike it, m.
const REACH = { bitok: 2.1, duplet: 2.5, luza: 2.9 };
// Who a Cue Ball goes for: the car closest to where the nose points, not simply the nearest one. The HUD marks the same car.
export const aim = (w, c) => inReach(w, c, 1, 130).map(o => [Math.abs(wrap(Math.atan2(o.b.x - c.b.x, o.b.z - c.b.z) - c.b.h)) + w.gap(c, o) / 400, o]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
// Cars in reach, nearest first: dir 1 looks ahead along the track, -1 behind.
export const inReach = (w, c, dir, max) => w.cars.filter(o => o !== c && !o.dead && !o.done && !o.gone && !(o.safe > 0)).map(o => [w.gap(c, o) * dir, o]).filter(x => x[0] > 0 && x[0] < max).sort((p, q) => p[0] - q[0]).map(x => x[1]);
// News of a person's car is some time old; a ball leaves from where the car is now.
function now(w, c) {
  const { b } = c, late = c.heard && !c.bot ? Math.max(0, Math.min(.3, w.t - c.at)) : 0;
  if (!late)
    return b;
  const k = Math.cos(b.w * late / 2), n = Math.sin(b.w * late / 2), { tr } = w;
  const x = b.x + (b.vx * k + b.vz * n) * late, z = b.z + (b.vz * k - b.vx * n) * late;
  const L = locate(tr, x, z, b.i, 20), over = Math.max(0, Math.abs(L.d) - tr.wall + 1.4) * Math.sign(L.d);
  return { ...b, x: x + L.tz * over, z: z - L.tx * over, y: b.y + L.y - (b.ground ?? b.y), i: L.i, d: L.d - over, h: b.h + b.w * late };
}
export function fire(w, c, k, back, power) {
  const b = now(w, c), item = ITEMS[k].id, dir = back ? -1 : 1, fx = Math.sin(b.h), fz = Math.cos(b.h), own = Math.hypot(b.vx, b.vz);
  const shot = (kind, ang, o = {}) => {
    const a = b.h + ang;
    const sx = Math.sin(a) * dir;
    const sz = Math.cos(a) * dir;
    const v = Math.abs(V[kind][back ? 1 : 0]) + (back || kind === 'bitok' ? 0 : Math.max(0, own - 50) * .5);
    w.shots.push({ n: w.nextShot++, kind, by: c.id, dir, x: b.x + sx * 3.4, z: b.z + sz * 3.4, y: b.y + .9, vx: sx * v, vz: sz * v, v, i: b.i, life: 5, bounce: kind === 'bitok' ? 0 : 4, arm: .15, f: FORCE[kind], ...o });
  };
  if (item === 'bitok') {
    const list = back ? [] : aim(w, c), n = power ? 3 : 1;
    for (let j = 0; j < n; j++)
      shot('bitok', n > 1 ? (j - 1) * .12 : 0, { target: list[Math.min(j, list.length - 1)]?.id ?? null, life: back ? 2.2 : 4.5 });
  }
  else if (item === 'duplet') {
    const n = power ? 3 : 1;
    for (let j = 0; j < n; j++)
      shot('duplet', (j - (n - 1) / 2) * .06, { life: back ? 2.2 : 2.6 });
  }
  else if (item === 'razboy') {
    const R = power ? 24 : 16;
    w.emit({ k: 'wave', id: c.id, x: r2(b.x), y: r2(b.y), z: r2(b.z), R });
    for (const o of w.cars)
      if (o !== c) {
        const dx = o.b.x - b.x, dz = o.b.z - b.z, l = Math.hypot(dx, dz) || 1;
        if (l > R || Math.abs(o.b.y - b.y) > 8)
          continue;
        const p = (1 - l / R) * 14 + 12, vx = Math.sin(o.b.h), vz = Math.cos(o.b.h), along = Math.max(0, (dx * vx + dz * vz) / l) * .85;
        w.hit(o, c, DMG.razboy, { px: (dx / l - vx * along) * p, pz: (dz / l - vz * along) * p, up: 5, spin: (o.b.d > b.d ? 1 : -1) * 1.6, keep: .82 }, item);
      }
    w.shots = w.shots.filter(s => s.by === c.id || Math.hypot(s.x - b.x, s.z - b.z) > R);
  }
  else if (item === 'magnit') {
    // Ahead: pulls you to a rival and holds them. Behind: an anchor on whoever is chasing you.
    const o = inReach(w, c, dir, back ? 80 : 120)[0], T = power ? 2.6 : 1.6;
    w.self(c, { boost: back || !o ? .9 : T });
    if (o) {
      w.emit({ k: 'link', id: c.id, to: o.id, T });
      w.hit(o, c, 8, { slow: T, keep: back ? .8 : .9 }, item);
    }
  }
  else if (item === 'luza') {
    const n = power ? 3 : 1;
    for (let j = 0; j < n; j++) {
      const lat = (j - (n - 1) / 2) * 5;
      const p = { n: w.nextShot++, kind: 'luza', by: c.id, dir, vx: 0, vz: 0, i: b.i, life: 60, arm: .6, f: FORCE.luza, x: b.x - fz * lat - fx * 5, z: b.z + fx * lat - fz * 5, y: b.y };
      // Thrown ahead it flies in an arc and strikes whoever it meets; behind it is simply laid on the road. A slow owner needs longer to get past.
      if (!back) {
        const v = own + 46;
        Object.assign(p, { x: b.x + fx * 4 - fz * lat * .4, z: b.z + fz * 4 + fx * lat * .4, vx: fx * v - fz * lat * 1.5, vz: fz * v + fx * lat * 1.5, fly: .85, T: .85, arm: Math.max(2.2, .85 + 45 / Math.max(own, 8)) });
      }
      w.shots.push(p);
      if (back)
        lay(w, p);
    }
    while (w.shots.filter(s => s.kind === 'luza').length > 30)
      w.shots.splice(w.shots.findIndex(s => s.kind === 'luza'), 1);
  }
  else if (item === 'ryvok')
    w.self(c, back ? { halt: .25, then: power ? 4 : 2.8 } : { boost: power ? 3.8 : 2.4 });
  else if (item === 'bort')
    c.shield = Math.max(c.shield, power ? 14 : 9);
  else if (item === 'pit')
    c.hp = Math.min(c.spec.hp, c.hp + (power ? c.spec.hp : 80));
}

// Puts a pocket on the road surface, inside the walls.
function lay(w, s) {
  const tr = w.tr, L = locate(tr, s.x, s.z, s.i, 20), lim = tr.wall - 2, over = Math.max(0, Math.abs(L.d) - lim) * Math.sign(L.d);
  s.x += L.tz * over;
  s.z -= L.tx * over;
  s.y = L.y;
  s.i = L.i;
  s.vx = s.vz = 0;
  s.fly = 0;
}

export function moveShots(w, dt, live) {
  const { tr } = w, N = tr.N;
  for (const s of w.shots) {
    s.life -= dt;
    // The own pocket is no danger until its owner has left it.
    const own = s.kind === 'luza' && s.fly <= 0 && s.arm > 0 && w.car(s.by)?.b;
    if (!own || Math.hypot(own.x - s.x, own.z - s.z) > 4.5)
      s.arm -= dt;
    if (s.kind === 'luza') {
      if (s.fly > 0) {
        s.fly -= dt;
        s.x += s.vx * dt;
        s.z += s.vz * dt;
        const L = locate(tr, s.x, s.z, s.i), q = 1 - s.fly / s.T;
        s.i = L.i;
        s.y = L.y + .4 + 7 * q * (1 - q);
        if (s.fly <= 0 || Math.abs(L.d) > tr.wall - 1.5)
          lay(w, s);
      }
    }
    else {
      if (s.kind === 'bitok') {
        const o = s.target && w.car(s.target), g = o && !o.dead ? ((o.b.i - s.i) * s.dir + 2 * N) % N * tr.ds : 999;
        let tx, tz;
        if (s.target == null && s.dir < 0)
          tx = null;
        else if (o && !o.dead && (g < 32 || g > tr.len - 30)) {
          const q = Math.min(.6, Math.hypot(o.b.x - s.x, o.b.z - s.z) / Math.max(12, s.v - Math.hypot(o.b.vx, o.b.vz)));
          const r = (o.b.w + (o.b.spin || 0)) * q * .5;
          const k = Math.cos(r);
          const n = Math.sin(r);
          tx = o.b.x + (o.b.vx * k + o.b.vz * n) * q;
          tz = o.b.z + (o.b.vz * k - o.b.vx * n) * q;
        }
        else {
          const q = (s.i + 7 * s.dir + N) % N;
          tx = tr.X[q];
          tz = tr.Z[q];
        }
        if (tx != null && !(o && !o.dead && Math.hypot(o.b.x - s.x, o.b.z - s.z) < BLIND)) {
          const a = Math.atan2(s.vx, s.vz);
          const da = wrap(Math.atan2(tx - s.x, tz - s.z) - a);
          const na = a + Math.max(-5.2 * dt, Math.min(5.2 * dt, da));
          s.vx = Math.sin(na) * s.v;
          s.vz = Math.cos(na) * s.v;
        }
      }
      if (s.dir < 0 && s.bounce >= (s.kind === 'bitok' ? 0 : 4)) {
        const e = w.shots.find(x => x.kind === 'bitok' && x.target === s.by && x.life > 0 && Math.hypot(x.x - s.x, x.z - s.z) < 60);
        const W = 14;
        if (e) {
          const a = Math.atan2(s.vx, s.vz), da = wrap(Math.atan2(e.x - s.x, e.z - s.z) - a), v = Math.hypot(s.vx, s.vz);
          if (Math.abs(da) < 1.2) {
            const na = a + Math.max(-W * dt, Math.min(W * dt, da));
            s.vx = Math.sin(na) * v;
            s.vz = Math.cos(na) * v;
          }
        }
      }
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      const L = locate(tr, s.x, s.z, s.i);
      s.i = L.i;
      s.y = L.y + .9;
      if (Math.abs(L.d) > tr.wall - .6) {
        const side = Math.sign(L.d), nx = -L.tz * side, nz = L.tx * side, vn = s.vx * nx + s.vz * nz;
        if (vn > 0) {
          s.vx -= 2 * vn * nx;
          s.vz -= 2 * vn * nz;
          if (--s.bounce < 0)
            s.life = 0;
          w.emit({ k: 'tock', x: r2(s.x), y: r2(s.y), z: r2(s.z) });
        }
      }
    }
    for (const c of live) {
      if (s.life <= 0 || c.dead || c.done || (c.id === s.by && (s.kind !== 'luza' || s.arm > 0) && !(s.kind === 'duplet' && s.bounce < 4 && s.arm < 0)))
        continue;
      const r = s.fly > 0 ? 2.5 : REACH[s.kind];
      // The closest point of this step: at closing speeds above 100 m/s a ball would otherwise jump over a car.
      const rx = s.x - c.b.x;
      const rz = s.z - c.b.z;
      const ux = (s.vx - c.b.vx) * dt;
      const uz = (s.vz - c.b.vz) * dt;
      const l2 = ux * ux + uz * uz;
      const q = l2 ? Math.max(0, Math.min(1, (rx * ux + rz * uz) / l2)) : 0;
      if ((rx - ux * q) ** 2 + (rz - uz * q) ** 2 > r * r || Math.abs(c.b.y - s.y) > 2.6)
        continue;
      s.life = 0;
      const by = w.car(s.by), side = w.rng() < .5 ? -1 : 1;
      w.emit({ k: 'boom', w: s.kind, x: r2(s.x), y: r2(s.y), z: r2(s.z) });
      if (s.kind === 'bitok' && s.f < 2)
        w.hit(c, by, 15, { keep: .78, up: 3, spin: side * 1.2 }, 'bitok');
      else if (s.kind === 'bitok')
        w.hit(c, by, DMG.bitok, { keep: .45, up: 8, spin: side * 2.6, stun: .5 }, 'bitok');
      else if (s.kind === 'duplet')
        w.hit(c, by, DMG.duplet, { keep: .78, px: s.vx * .05, pz: s.vz * .05, up: 2.5, spin: side * 1.1 }, 'duplet');
      else
        w.hit(c, by, DMG.luza, { keep: .35, slow: 1.1, spin: side * 2.2 }, 'luza');
    }
  }
  // Balls of different players that meet destroy each other, so a shot can be shot down; one that runs over a pocket falls in.
  for (const a of w.shots)
    for (const b of w.shots) {
      if (a.n >= b.n || a.by === b.by || a.life <= 0 || b.life <= 0 || a.kind === 'luza' && b.kind === 'luza')
        continue;
      const hole = a.kind === 'luza' || b.kind === 'luza', r = hole ? 3.4 : 3.2;
      const rx = a.x - b.x;
      const rz = a.z - b.z;
      const ux = (a.vx - b.vx) * dt;
      const uz = (a.vz - b.vz) * dt;
      const l2 = ux * ux + uz * uz;
      const q = l2 ? Math.max(0, Math.min(1, (rx * ux + rz * uz) / l2)) : 0;
      if ((rx - ux * q) ** 2 + (rz - uz * q) ** 2 > r * r)
        continue;
      const m = Math.min(a.f, b.f);
      a.f -= m;
      b.f -= m;
      if (a.f <= 0)
        a.life = 0;
      if (b.f <= 0)
        b.life = 0;
      w.emit({ k: 'boom', w: hole ? 'sunk' : 'clash', x: r2(a.x), y: r2(a.y), z: r2(a.z), by: [a.by, b.by] });
    }
  w.shots = w.shots.filter(s => s.life > 0);
}

// Which ball a bot throws now and where: [slot, back], or null to wait.
export function botChoice(w, c) {
  const { tr } = w;
  const others = w.cars.filter(o => o !== c && !o.dead && !o.done && !(o.safe > 0));
  const gaps = others.map(o => w.gap(c, o));
  const some = (a, b) => gaps.some(g => g > a && g < b);
  const close = others.some(o => Math.hypot(o.b.x - c.b.x, o.b.z - c.b.z) < 17);
  const chased = w.shots.some(s => s.target === c.id && w.gapTo(c, s.i) * s.dir < 0);
  const straight = Math.abs(tr.K[(c.b.i + 12) % tr.N]) < .012;
  const line = (a, b, dir) => others.some(o => {
    const g = w.gap(c, o) * dir;
    return g > a && g < b && Math.abs(wrap(Math.atan2(o.b.x - c.b.x, o.b.z - c.b.z) - c.b.h - (dir < 0 ? Math.PI : 0))) < .07;
  });
  const hurt = c.hp < c.spec.hp * .6;
  const want = {
    bitok: some(6, 120) ? 0 : some(-70, -8) ? 1 : -1, duplet: line(4, 55, 1) ? 0 : chased || line(6, 40, -1) ? 1 : -1, razboy: close ? 0 : -1, magnit: some(6, 115) ? 0 : some(-60, -6) ? 1 : -1,
    luza: chased || some(-40, -4) ? 1 : line(20, 60, 1) ? 0 : -1, ryvok: straight ? 0 : -1, bort: chased || close ? 0 : -1, pit: hurt ? 0 : -1
  };
  const j = c.items.findIndex(v => want[ITEMS[kindOf(v)].id] >= 0);
  return j < 0 ? null : [j, want[ITEMS[kindOf(c.items[j])].id] === 1];
}
