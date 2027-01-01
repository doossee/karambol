import { height, newPlace, place, prepare, SURF, under } from './surface.js';

// An arcade car on four springs. Forces are per unit of mass, m/s^2; angles in radians.
// Axes: forward (sin h, cos h), right (-cos h, sin h). r is the yaw rate to the right, so w = -r. p: nose up. q: left side up.
export const DT = 1 / 60;
const SUB = 4, G = 20, WB = 2.7; // sub-steps of a tick; weight on the ground; wheelbase, m
const RMIN = 5.2, PEAK = .115, LOCK = .50, WIDE = .72, ROLL = .35; // tightest circle, m; front slip of best grip; lock at walking pace; widest wheel angle; rolling loss
const SCRAPE = 14, BITE = 1.8, DAZE = 2.4, AHEAD = .60; // wall: drag while touching, friction of a hard hit, seconds of weak engine after it; how far ahead a bot looks, s
const RUSH = 21, FASTER = 17; // push of the boost, and how much it adds to the top speed, m/s
// What the bend gains besides plain steering on the gas. swing: how fast the way of a sliding car follows its nose, 1/s; whip: the same with the boost on;
// pull: side grip that the boost adds; coast: how hard the car slows down off the gas. The test ground gives a car its own `feel`.
export const FEEL = { swing: .48, whip: .84, pull: .06, coast: .8 };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, k) => a + (b - a) * k;
const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const len = (a, b) => Math.sqrt(a * a + b * b);
const toward = (v, t, up, down) => v + clamp(t - v, -down, up);
export function newBody(slot) {
  return { x: slot.x, y: slot.y, z: slot.z, h: slot.h, vx: 0, vy: 0, vz: 0, w: 0, i: slot.i, f: 0, d: 0, ground: slot.y, surf: 0,
    st: 0, thr: 0, brk: 0, hbk: 0, bst: 0, uf: 0, delta: 0, // steering and pedals as the car feels them; asked share of side grip; angle of the front wheels
    p: 0, pv: 0, q: 0, qv: 0, lam: [1, 1, 1, 1], cmp: [0, 0, 0, 0], ge: [0, 0, 0, 0], gw: null, // attitude; per wheel: load, spring compression, ground now and a tick ago
    gear: 1, rpm: 0, cut: 0, pull: 1, spinR: 0, // engine; how far the rear wheels are over their grip
    df: 0, dir: 0, slide: 0, over: 0, charge: 0, // slide: how deep, which way, for show, seconds over the limit, what it has earned
    ax: 0, ay: 0, air: false, airT: 0, land: 0, thump: 0, buzz: 0, off: 0, // felt acceleration; flight; speed of a landing, of a bump under one wheel; shaking and loose ground under the wheels
    hitWall: 0, wallT: 0, wallS: 0, daze: 0, loss: 0, boost: 0, halt: 0, then: 0, slow: 0, stun: 0, spin: 0 };
}

// Side force of a tyre against its slip: 1 at the peak, then a soft fall to `tail`. slipFor() is the inverse of the rising part.
const tyre = (a, peak, tail) => {
  const s = Math.abs(a) / peak, f = s < 1 ? s * (1.5 - .5 * s * s) : tail + (1 - tail) / (1 + .55 * (s - 1) * (s - 1));
  return a < 0 ? -f : f;
};

const slipFor = u => 2 * Math.sin(Math.asin(clamp(u, -1, 1)) / 3);
// Twice the load is less than twice the grip, so weight that moves to one side costs grip.
const load = l => l * (1.4 - .4 * Math.min(l, 1.7));
// The stick asks for a share of the side grip there is: half a stick is half a bend at any speed.
export const share = st => st * (.80 + .20 * st * st);
export const unshare = u => {
  let s = u;
  for (let k = 0; k < 4; k++)
    s -= (share(s) - u) / (.8 + .6 * s * s);
  return clamp(s, -1, 1);
};

export const grip = (spec, v) => spec.g0 + spec.g1 * Math.min(v, 75);
const L = newPlace(), Q = newPlace(), LAT = [-1, 1, -1, 1], mu = [1, 1, 1, 1];
// inp: { gas 0..1, brake 0..1, s -1 left..1 right, hb handbrake, quick: how fast the hands turn the wheel, 1 if left out }
export function stepCar(c, spec, inp, dt, tr) {
  if (!tr.road)
    prepare(tr);
  const a = WB * (1 - spec.front), b = WB * spec.front, T2 = spec.track / 2;
  c.boost = Math.max(0, c.boost - dt);
  c.slow = Math.max(0, c.slow - dt);
  c.stun = Math.max(0, c.stun - dt);
  c.loss = Math.max(0, c.loss - dt);
  c.wallT = Math.max(0, c.wallT - dt);
  c.cut = Math.max(0, c.cut - dt);
  c.daze = Math.max(0, c.daze - dt);
  if (c.halt > 0) {
    c.halt -= dt;
    if (c.halt <= 0) {
      c.halt = 0;
      c.boost = Math.max(c.boost, c.then || 0);
      c.then = 0;
    }
  }
  const { swing: SWING, whip: WHIP, pull: PULL, coast: COAST } = spec.feel || FEEL;
  const v0 = len(c.vx, c.vz), stunned = c.stun > 0, want = stunned ? 0 : clamp(inp.s, -1, 1);
  // 1. Every input has a ramp, so nothing in the car changes within one tick.
  const quick = spec.steer * (inp.quick || 1) * lerp(6.0, 4.6, ramp(v0, 14, 58)) * (want * c.st < 0 ? 2.2 : Math.abs(want) < Math.abs(c.st) ? 1.7 : 1) * (1 + .3 * c.df) * dt;
  c.st = toward(c.st, want, quick, quick);
  const gas = stunned ? 0 : inp.gas, brake = stunned ? 0 : inp.brake, hb = !!inp.hb && !stunned && v0 > 4;
  c.thr = toward(c.thr, gas, 9 * dt, 12 * dt);
  c.brk = toward(c.brk, brake, 9 * dt, 14 * dt);
  c.hbk = toward(c.hbk, inp.hb && !stunned ? 1 : 0, 14 * dt, 5 * dt);
  c.bst = toward(c.bst, c.boost > 0 ? 1 : 0, 9 * dt, 3.5 * dt);
  // 2. Gears: bands of speed in equal ratios; a shift takes the drive away for spec.shift seconds.
  const sh = Math.sin(c.h);
  const ch = Math.cos(c.h);
  const vf0 = sh * c.vx + ch * c.vz;
  const vl0 = -ch * c.vx + sh * c.vz;
  const ratio = Math.pow(spec.top * 1.03 / spec.v1, 1 / (spec.gears - 1));
  const x = Math.max(0, vf0) / (spec.v1 * Math.pow(ratio, c.gear - 1));
  if (!c.cut && !c.air) {
    if (x > .985 && c.gear < spec.gears && c.thr > .1) {
      c.gear++;
      c.cut = spec.shift;
    }
    else if (c.gear > 1 && x < .80 / ratio) {
      c.gear--;
      c.cut = spec.shift * .4;
    }
  }
  c.rpm = clamp(x, .12, 1.02);
  c.pull = toward(c.pull, c.cut > 0 ? .30 : 1, 8 * dt, 14 * dt);
  const engine = (.88 + .26 * Math.sin(Math.PI * clamp(x - .15, 0, 1))) * c.pull * (c.daze > 0 ? .2 : 1);
  // 3. The ground under the wheels at the end of the tick; the sub-steps go there in a straight line.
  place(tr, c.x + c.vx * dt, c.z + c.vz * dt, c.i, L);
  const kd = Math.max(.3, 1 + tr.K[L.i] * L.d);
  const s0 = L.i + L.f;
  const fa = sh * L.tx + ch * L.tz;
  const fs = -sh * L.tz + ch * L.tx;
  const ra = -ch * L.tx + sh * L.tz;
  const rs = ch * L.tz + sh * L.tx; // the car's axes along and across the road
  let off = 0, buzz = 0;
  for (let j = 0; j < 4; j++) {
    const lon = j < 2 ? a : -b, lat = LAT[j] * T2, d = L.d + lon * fs + lat * rs, S = SURF[under(tr, L.i, d)];
    c.ge[j] = height(tr, s0 + (lon * fa + lat * ra) / (tr.ds * kd), d);
    mu[j] = S.mu + (1 - S.mu) * spec.off * .85;
    off += S.loose / 4;
    buzz += S.buzz / 4;
  }
  if (!c.gw) {
    c.gw = [...c.ge];
    c.y = (c.ge[0] + c.ge[1]) * spec.front / 2 + (c.ge[2] + c.ge[3]) * (1 - spec.front) / 2;
    c.p = (c.ge[0] + c.ge[1] - c.ge[2] - c.ge[3]) / (2 * WB);
    c.q = (c.ge[0] + c.ge[2] - c.ge[1] - c.ge[3]) / (4 * T2);
  }
  const slope = (c.ge[0] + c.ge[1] - c.ge[2] - c.ge[3]) / (2 * WB);
  const tilt = (c.ge[0] + c.ge[2] - c.ge[1] - c.ge[3]) / (4 * T2);
  const rise = (c.ge[0] + c.ge[1] + c.ge[2] + c.ge[3] - c.gw[0] - c.gw[1] - c.gw[2] - c.gw[3]) / (4 * dt);
  c.off = off;
  c.buzz = c.airT < .05 ? buzz * ramp(v0, 2, 25) : 0;
  c.thump = 0;
  for (let j = 0; j < 4; j++)
    if (c.cmp[j] > 0)
      c.thump = Math.max(c.thump, Math.abs((c.ge[j] - c.gw[j]) / dt - rise));
  // 4. The slide is a state: entered on purpose (handbrake, power, brake in a bend), held with the wheel, left by easing off.
  const beta0 = v0 > 3 && vf0 > 0 ? Math.atan2(vl0, vf0) : 0;
  const rs0 = v0 > 3 ? Math.atan2(vl0 + b * c.w, Math.max(vf0, 3)) : 0;
  const side = Math.abs(beta0) > .02 ? -Math.sign(beta0) : Math.sign(c.st);
  const grounded = c.airT < .05;
  if (grounded && v0 > 10 && vf0 > 5) {
    if (hb && Math.abs(c.st) > .2) {
      c.df = Math.min(1, c.df + 7 * dt);
      if (c.df < .5 || c.st * c.dir < -.6 && Math.abs(beta0) < .12)
        c.dir = Math.sign(c.st);
    }
    else if (c.df < .05) {
      const lift = !gas && !brake && spec.tap > .3 && Math.abs(c.st) > .95;
      c.over = (lift || Math.abs(rs0) > spec.let * (1 - spec.tap * c.brk)) && c.st * side > .5 && v0 < 50 ? c.over + dt : Math.max(0, c.over - 2 * dt);
      if (c.over > .2) {
        c.dir = side;
        c.df = .5;
        c.over = 0;
      }
    }
    else {
      const keep = c.st * c.dir > .3 && beta0 * c.dir < -.06 && v0 > 11;
      c.df = keep ? Math.min(1, c.df + 6 * dt) : Math.max(0, c.df - dt / spec.exit);
    }
  }
  else
    c.df = Math.max(0, c.df - 3 * dt);
  const D = c.df, D3 = D * D * (3 - 2 * D);
  const brush = D > .3 && fs * c.wallS < -.1; // the nose points away from the wall: only the tail rubs it, the slide goes on
  // 5. Springs, tyres and one controller of the yaw.
  const h = dt / SUB;
  // Off the gas the weight goes to the front wheels: the nose tucks in and the car slows down by itself.
  const lift = (1 - c.thr) * (1 - c.brk), lock = Math.abs(c.st);
  const A0 = grip(spec, v0) * (stunned ? .5 : 1) * (1 + spec.tuck * lift * lock * ramp(v0, 10, 30) + PULL * c.bst);
  const w2 = (2 * Math.PI * spec.hz) ** 2;
  const sag = G / w2;
  const bump = spec.travel - sag;
  const crit = 2 * Math.sqrt(w2);
  const drag = (spec.power / spec.top - ROLL) / (spec.top * spec.top);
  let topV = spec.top + FASTER * c.bst, spun = 0;
  if (c.slow > 0)
    topV *= .62;
  c.land = 0;
  for (let n = 0; n < SUB; n++) {
    const q = (n + .5) / SUB, fx = Math.sin(c.h), fz = Math.cos(c.h), rx = -fz, rz = fx;
    let vf = c.vx * fx + c.vz * fz, vl = c.vx * rx + c.vz * rz, r = -c.w;
    const v = len(vf, vl), u = Math.max(Math.abs(vf), 3);
    let F = 0, P = 0, R = 0, deep = 0, any = 0;
    for (let e = 0; e < 4; e += 2) {
      const lon = e ? -b : a, sF = (e ? 1 - spec.front : spec.front) / 2, k1 = w2 * sF;
      let fl = 0, fr = 0, cl = 0, cr = 0;
      for (let j = e; j < e + 2; j++) {
        const lat = LAT[j] * T2;
        const g = c.gw[j] + (c.ge[j] - c.gw[j]) * q;
        const comp = sag + g - (c.y + c.p * lon - c.q * lat);
        const rate = (c.ge[j] - c.gw[j]) / dt - (c.vy + c.pv * lon - c.qv * lat);
        let f = 0;
        if (comp > 0) {
          any++;
          const over = Math.max(0, comp - sag);
          f = Math.max(0, k1 * (comp + .5 * over * over / bump) + clamp(crit * sF * rate * (rate > 0 ? spec.zb : spec.zr), -40 * sF, 55 * sF) + (over > .75 * bump ? k1 * 9 * (over - .75 * bump) : 0));
          if (comp > spec.travel)
            deep = Math.max(deep, comp - spec.travel);
          if (c.airT > .12)
            c.land = Math.max(c.land, rate);
        }
        c.cmp[j] = comp;
        if (j === e) {
          fl = f;
          cl = comp;
        }
        else {
          fr = f;
          cr = comp;
        }
      }
      if (cl > 0 && cr > 0) {
        const t = spec.arb * (e ? 1 - spec.roll : spec.roll) * w2 * .5 * (cl - cr);
        fl = Math.max(0, fl + t);
        fr = Math.max(0, fr - t);
      }
      c.lam[e] = fl / (G * sF);
      c.lam[e + 1] = fr / (G * sF);
      F += fl + fr;
      P += (fl + fr) * lon;
      R += (fl - fr) * T2;
    }
    const fly = any === 0;
    c.vy += (F - (fly ? c.vy < 0 ? 33 : 27 : G)) * h;
    c.pv += (P + spec.dive * c.ax) / 1.5 * h;
    c.qv += (R - spec.lean * c.ay) / .55 * h;
    if (fly) {
      c.airT += h;
      c.pv += (9 * (slope - c.p) - 3.2 * c.pv) * h;
      c.qv += (9 * (tilt - c.q) - 3.2 * c.qv) * h;
    }
    else
      c.airT = Math.max(0, c.airT - 6 * h);
    c.y += c.vy * h;
    c.p += c.pv * h;
    c.q += c.qv * h;
    if (deep > 0) {
      c.y += deep;
      if (c.vy < rise)
        c.vy = rise;
      c.pv *= .6;
      c.qv *= .6;
    }
    // Pedals first, then the side force takes what is left of the grip of each axle.
    const Cf = A0 * spec.front * (load(c.lam[0]) * mu[0] + load(c.lam[1]) * mu[1]) / 2 + 1e-3;
    const Cr = A0 * (1 - spec.front) * (load(c.lam[2]) * mu[2] + load(c.lam[3]) * mu[3]) / 2 * spec.rear + 1e-3;
    const back = vf < .5 && brake > 0 && !gas;
    const dirF = Math.sign(vf);
    let push = c.bst * (1 - c.brk) * RUSH * Math.max(0, 1 - (vf / (spec.top + 22)) ** 2), stop = 0;
    if (!back)
      push += c.thr * Math.min(spec.acc, spec.power / Math.max(vf, 1)) * engine * (1 - .30 * D3);
    if (back) {
      push = vf > -12 ? -8 * c.brk : 0;
      stop = Math.min(spec.brake * c.brk, Math.max(0, -12 - vf) / h);
    }
    else
      stop = Math.min(spec.brake * c.brk, Math.abs(vf) / h);
    let fF = push * spec.fwd - dirF * stop * spec.bias;
    let fR = push * (1 - spec.fwd) - dirF * stop * (1 - spec.bias) - dirF * c.hbk * Math.min(spec.hbf, Math.abs(vf) / h);
    if (fR < 0 && vf > 0 && !back)
      fR = Math.max(fR, -Cr * lerp(spec.ebd, 1, c.hbk));
    const lx = 1 + .12 * c.bst;
    spun = Math.max(spun, Math.abs(fR) / (Cr * lx));
    fF = clamp(fF, -Cf * lx, Cf * lx);
    fR = clamp(fR, -Cr * lx, Cr * lx);
    const eF = fF / (Cf * lx), eR = fR / (Cr * lx);
    const sideF = Cf * Math.sqrt(1 - (fF > 0 ? .45 : .62) * eF * eF);
    const sideR = Cr * Math.sqrt(1 - (fR > 0 ? spec.kp : .55) * eR * eR) * lerp(1, spec.tail, D3) * lerp(1, spec.hand, c.hbk) * (c.loss > 0 ? .65 : 1);
    const A = sideF + sideR;
    // The front wheels take the slip that gives the asked share whatever the body does: that is also the counter-steer in a slide.
    const beta = v > 2 ? Math.atan2(vl, Math.max(vf, .1)) : 0;
    const hold = spec.angle * lerp(1, .62, ramp(v, 30, 62)) * clamp(-.07 + .62 * c.st * c.dir + .35 * Math.max(c.thr, c.hbk) + .12 * c.hbk, 0, 1);
    const past = clamp((-beta * c.dir - hold) / .25, 0, 1.4);
    const tight = v * v / (RMIN * A);
    let ask = clamp(lerp(share(c.st), c.dir * (clamp(.62 + .38 * c.st * c.dir, 0, 1) - past), D3), -tight, tight);
    if (c.wallT > 0 && ask * c.wallS * fa > 0)
      ask *= .25;
    c.uf += (ask - c.uf) * Math.min(1, h * v / .8);
    const pf = Math.atan2(vl + a * r, u);
    const pr = Math.atan2(vl - b * r, u);
    const delta = c.delta = clamp(pf + slipFor(c.uf) * PEAK, -WIDE, WIDE);
    const yF = tyre(delta - pf, PEAK, .92) * sideF;
    const yR = -tyre(pr, spec.edge, .93) * sideR;
    // Only a part of the pull of side forces against the travel is kept, so bends do not eat the speed.
    let sx = -yF * Math.sin(delta), sy = yF * Math.cos(delta) + yR;
    const cb = v > 1 ? vf / v : 1, sb = v > 1 ? vl / v : 0, along = sx * cb + sy * sb;
    if (along < 0) {
      const g = along * (1 - lerp(.30, spec.scrub, D3));
      sx -= g * cb;
      sy -= g * sb;
    }
    const rest = fly ? 0 : ROLL + (vf > 1 && !back ? COAST * lift * (3.4 * c.rpm + 4 * lock * ramp(v, 14, 45)) : 0) + off * (2 + .055 * v) * (1.25 - spec.off) * 2 + (c.wallT > 0 ? SCRAPE : 0) + (c.halt > 0 ? 52 : 0);
    const fwdA = fF * Math.cos(delta) + fR + sx - drag * vf * Math.abs(vf) - dirF * Math.min(rest, Math.abs(vf) / h) - (fly ? 0 : 9.8 * slope) - (vf > topV ? (vf - topV) * 1.2 : 0);
    const sideA = sy + (fly ? 0 : 9.8 * tilt);
    c.ax += (fwdA - c.ax) * Math.min(1, h * 24);
    c.ay += (sideA - c.ay) * Math.min(1, h * 24);
    vf += fwdA * h;
    vl += sideA * h;
    // In a slide the way of the car follows its nose, and with the boost on faster: that is how one leaves a bend taken too fast. The root lets a car of small slides gain from it too.
    const swing = fly || vf < 5 ? 0 : D3 * lerp(SWING * lerp(.7, 1, c.thr), WHIP * Math.sqrt(.58 / spec.angle), c.bst) * spec.g0 / 30 * clamp(-beta * c.dir, 0, .7);
    if (swing) {
      const t = c.dir * swing * h, k = Math.cos(t), n = Math.sin(t), was = vf;
      vf = vf * k - vl * n;
      vl = vl * k + was * n;
    }
    // Yaw: the tyres turn the car, one controller with a limited torque keeps it where the driver points.
    if (fly)
      r += (c.st * .5 - r) * 1.6 * h;
    else {
      const lo = vf < 0 ? 1 - ramp(Math.abs(vl), 3, 8) : 1 - ramp(v, 4, 10), vv = Math.max(v, 6), atWall = c.wallT > 0 && !brush;
      r += (a * yF * Math.cos(delta) - b * yR) / spec.turn * h * (1 - lo);
      const wantG = c.uf * A / vv + spec.kb * (beta - b * c.uf * A / (vv * vv) + slipFor(c.uf) * spec.edge * .92);
      const wantD = c.ay / vv + c.dir * swing + 2.8 * (beta + c.dir * hold);
      let aim = lerp(wantG, wantD, D3);
      let gain = lerp(spec.calm * (1 + .5 * c.brk), 11, D3);
      let most = lerp(9 + 4 * c.brk, 17, D3) * (c.loss > 0 ? .25 : 1);
      if (atWall) {
        const e = -wrap(Math.atan2(L.tx, L.tz) + (fa < 0 ? Math.PI : 0) + c.wallS * (fa * vf < 0 ? -.035 : .035) - c.h);
        aim = clamp(9 * e, -2.6, 2.6);
        gain = 16;
        most = 40;
      }
      if (vf > .5 || atWall)
        r += clamp(gain * (aim - r), -most, most) * h * (atWall ? 1 : 1 - lo);
      // Walking pace: the wheels roll, nothing slides.
      if (lo > 0 && !atWall) {
        const lim = .5 * A0 / Math.max(v, 1), turn = clamp(vf * Math.tan(c.st * LOCK) / WB, -lim, lim), k = lo * Math.min(1, h * 14);
        r += (turn - r) * k;
        vl += (turn * b - vl) * k;
      }
    }
    r = clamp(r, -3.4, 3.4);
    c.w = -r;
    c.vx = fx * vf + rx * vl;
    c.vz = fz * vf + rz * vl;
    c.h += (c.w + c.spin) * h;
    c.x += c.vx * h;
    c.z += c.vz * h;
    // Air brake: the nose turns almost on the spot and the car leaves where it points.
    if (c.halt > 0) {
      const t = -c.st * 2.2 * h, s = Math.sin(t), k = Math.cos(t), vx = c.vx;
      c.h += t;
      c.vx = vx * k + c.vz * s;
      c.vz = c.vz * k - vx * s;
    }
  }
  // In the air nothing holds the wheels, and the share would grow without an end.
  c.spinR = Math.min(3, spun);
  c.spin *= Math.exp(-2.2 * dt);
  for (let j = 0; j < 4; j++)
    c.gw[j] = c.ge[j];
  c.slide = Math.max(D, grounded ? ramp(Math.abs(rs0), spec.edge * 1.3, spec.edge * 1.3 + .12) : 0);
  c.air = c.airT > .05;
  if (D > .5 && v0 > 14 && Math.abs(vl0) > 4)
    c.charge = Math.min(100, c.charge + Math.min(16, Math.abs(vl0)) * 2.6 * dt);
  place(tr, c.x, c.z, L.i, L);
  wall(c, spec, tr);
  if (c.hitWall)
    place(tr, c.x, c.z, L.i, L);
  c.i = L.i;
  c.f = L.f;
  c.d = L.d;
  c.ground = height(tr, L.i + L.f, L.d);
  c.surf = under(tr, L.i, L.d);
  return c;
}

// The deepest corner (or the flank, inside a tight bend) gets one impulse, so the heading never jumps. Uses the place in L.
function wall(c, spec, tr) {
  c.hitWall = 0;
  const lim = tr.wall - .12;
  if (Math.abs(L.d) < lim - 3)
    return;
  const s = Math.sign(L.d);
  const fx = Math.sin(c.h);
  const fz = Math.cos(c.h);
  const rx = -fz;
  const rz = fx;
  const w = (rx * -L.tz * s + rz * L.tx * s < 0 ? -1 : 1) * spec.hw;
  let deep = 0, l = 0, nx = 0, nz = 0;
  for (const k of [0, spec.hl, -spec.hl]) {
    place(tr, c.x + fx * k + rx * w, c.z + fz * k + rz * w, L.i, Q);
    const o = Q.d * s - lim;
    if (o > deep + (deep ? .012 : 0)) {
      deep = o;
      l = k;
      nx = -Q.tz * s;
      nz = Q.tx * s;
    }
  }
  if (!deep)
    return;
  c.x -= nx * deep;
  c.z -= nz * deep;
  c.wallS = s;
  const nf = nx * fx + nz * fz;
  const nr = nx * rx + nz * rz;
  const r = -c.w;
  const px = c.vx + l * r * rx - w * r * fx;
  const pz = c.vz + l * r * rz - w * r * fz;
  const vn = px * nx + pz * nz;
  if (vn <= 0) {
    c.wallT = Math.max(c.wallT, .05);
    return;
  }
  const I = spec.turn * (2.5 + 7 * Math.abs(nf));
  const arm = l * nr - w * nf;
  const j = vn * 1.04 / (1 + arm * arm / I);
  const tx = -nz;
  const tz = nx;
  const vt = c.vx * tx + c.vz * tz;
  const jt = Math.min(lerp(.15, BITE, ramp(vn, 4, 15)) * j, Math.abs(vt) * .45) * Math.sign(vt);
  c.vx -= nx * j + tx * jt;
  c.vz -= nz * j + tz * jt;
  const left = c.vx * nx + c.vz * nz;
  if (left > 0) {
    c.vx -= nx * left;
    c.vz -= nz * left;
  }
  c.w = -(r + clamp(-j * arm / I, -1.5, 1.5));
  c.hitWall = vn;
  c.wallT = .30;
  c.daze = Math.max(c.daze, DAZE * ramp(vn, 8, 26));
  if (nf > 0 || vn > 6)
    c.df *= .3;
  if (Math.abs(c.spin) > .1)
    c.spin *= .6;
}

// Two turned boxes, one impulse where they touch. Pushes `a` out of `b` and returns the closing speed; the other side resolves its own half.
export function collide(a, sa, b, sb, apply = true) {
  const dx = b.x - a.x, dz = b.z - a.z;
  if (Math.abs(a.y - b.y) > 1.6 || dx * dx + dz * dz > 34)
    return 0;
  const A = [Math.sin(a.h), Math.cos(a.h)], B = [Math.sin(b.h), Math.cos(b.h)], Ar = [-A[1], A[0]], Br = [-B[1], B[0]];
  let best = 9, nx = 0, nz = 0;
  for (const [x, z] of [A, Ar, B, Br]) {
    const dist = dx * x + dz * z;
    const o = sa.hl * Math.abs(A[0] * x + A[1] * z) + sa.hw * Math.abs(Ar[0] * x + Ar[1] * z) + sb.hl * Math.abs(B[0] * x + B[1] * z) + sb.hw * Math.abs(Br[0] * x + Br[1] * z) - Math.abs(dist);
    if (o <= 0)
      return 0;
    if (o < best) {
      best = o;
      const s = dist < 0 ? -1 : 1;
      nx = x * s;
      nz = z * s;
    }
  }
  if (!apply)
    return Math.max(0, (a.vx - b.vx) * nx + (a.vz - b.vz) * nz);
  let cx = 0, cz = 0, n = 0;
  const corners = (p, F, R, s, q, QF, QR, t) => {
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const x = p.x + F[0] * s.hl * i + R[0] * s.hw * j, z = p.z + F[1] * s.hl * i + R[1] * s.hw * j, u = x - q.x, w = z - q.z;
        if (Math.abs(u * QF[0] + w * QF[1]) < t.hl + .03 && Math.abs(u * QR[0] + w * QR[1]) < t.hw + .03) {
          cx += x;
          cz += z;
          n++;
        }
      }
  };
  corners(a, A, Ar, sa, b, B, Br, sb);
  corners(b, B, Br, sb, a, A, Ar, sa);
  if (n) {
    cx /= n;
    cz /= n;
  }
  else {
    cx = (a.x + b.x) / 2;
    cz = (a.z + b.z) / 2;
  }
  const ma = sa.mass;
  const mb = sb.mass;
  const ax = cx - a.x;
  const az = cz - a.z;
  const bx = cx - b.x;
  const bz = cz - b.z;
  const at = (c, x, z) => [c.vx + c.w * z, c.vz - c.w * x];
  const pa = at(a, ax, az);
  const pb = at(b, bx, bz);
  const vn = (pa[0] - pb[0]) * nx + (pa[1] - pb[1]) * nz;
  const out = Math.min(best > .35 ? best * .25 : .03, Math.max(0, best - .01)) * mb / (ma + mb);
  a.x -= nx * out;
  a.z -= nz * out;
  if (vn <= 0)
    return 0;
  const Ia = sa.turn * 2.2;
  const Ib = sb.turn * 2.2;
  const ta = az * nx - ax * nz;
  const tb = bz * nx - bx * nz;
  const e = lerp(.30, .12, ramp(vn, 2, 14));
  const j = (1 + e) * vn / (1 / ma + 1 / mb + ta * ta / (ma * Ia) + tb * tb / (mb * Ib));
  const tx = -nz;
  const tz = nx;
  const vt = (pa[0] - pb[0]) * tx + (pa[1] - pb[1]) * tz;
  const jt = clamp(vt * ma * mb / (ma + mb) * .5, -.18 * j, .18 * j);
  a.vx -= (nx * j + tx * jt) / ma;
  a.vz -= (nz * j + tz * jt) / ma;
  // A push into the rear quarter takes the tail away: the victim slides, then catches himself.
  const tail = ax * A[0] + az * A[1] < -.5 * sa.hl && Math.abs(nx * Ar[0] + nz * Ar[1]) > .6 && vn > 4 && len(a.vx, a.vz) > 14;
  const most = tail ? 2.6 : 1.3;
  a.w += clamp(-ta * j / (ma * Ia) * (tail ? 2.2 : 1), -most, most);
  if (tail) {
    a.loss = .6;
    a.df = 1;
    a.dir = Math.sign(-a.w) || 1;
  }
  return vn;
}

// Both halves of a contact at once, on the page of the player who drives `a`. Returns [closing speed, the push that `b` got], or null.
export function meet(a, sa, b, sb) {
  const was = { ...a }, { vx, vz, w } = b, v = collide(a, sa, b, sb);
  if (!v)
    return null;
  b.loss = 0;
  collide(b, sb, was, sa);
  return [v, b.vx - vx, b.vz - vz, b.w - w, b.loss > 0 ? b.dir : 0];
}
// The same push for the car that the server drives.
export function shove(c, x, z, w, dir) {
  c.vx += x;
  c.vz += z;
  c.w += clamp(w, -2.6, 2.6);
  if (dir)
    Object.assign(c, { loss: .6, df: 1, dir: Math.sign(dir) });
}

// The same blow throws a light car further than a heavy one.
export function applyHit(c, e, mass = 1) {
  const m = 1 / mass ** .45, keep = 1 - (1 - (e.keep ?? 1)) * m;
  c.vx = c.vx * keep + (e.px || 0) * m;
  c.vz = c.vz * keep + (e.pz || 0) * m;
  if (e.up) {
    c.vy = e.up * m;
    c.y += .2;
    c.pv += e.up * .10 * m;
    c.qv += (e.spin || 0) * .9 * m;
  }
  if (e.spin)
    c.spin = e.spin * m;
  if (e.stun)
    c.stun = Math.max(c.stun, e.stun);
  if (e.slow)
    c.slow = Math.max(c.slow, e.slow);
  if (e.boost)
    c.boost = Math.max(c.boost, e.boost);
  if (e.halt) {
    c.halt = Math.max(c.halt, e.halt);
    c.boost = 0;
    c.then = e.then || 0;
  }
}

export function botDrive(c, spec, tr, lane, skill = 1) {
  const v = len(c.vx, c.vz);
  const far = 7 + v * AHEAD;
  const t = (c.i + Math.round(far / tr.ds)) % tr.N;
  const dx = tr.X[t] - tr.TZ[t] * lane - c.x;
  const dz = tr.Z[t] + tr.TX[t] * lane - c.z;
  const da = wrap(Math.atan2(dx, dz) - c.h);
  const slip = v > 6 ? wrap(Math.atan2(c.vx, c.vz) - c.h) : 0;
  // The fastest speed for every bend ahead uses the grip there, not here: g1 makes the grip grow with speed.
  let vmax = 200;
  const m = .86 * skill * skill, p = spec.g1 * m;
  for (let j = 1; j < 50; j++) {
    const k = Math.max(Math.abs(tr.K[(c.i + j) % tr.N]), 1e-4), vc = (p + Math.sqrt(p * p + 4 * k * spec.g0 * m)) / (2 * k);
    vmax = Math.min(vmax, Math.sqrt(vc * vc + 2 * spec.brake * .70 * Math.max(0, j * tr.ds - 5)));
  }
  const bend = 2 * Math.sin(da - slip * .6) / len(dx, dz);
  const s = v > 9 ? unshare(clamp(-bend * v * v / grip(spec, v) * 1.05, -1, 1)) : clamp(-Math.atan(bend * WB) / LOCK, -1, 1);
  const over = v - vmax;
  return { gas: over < 0 ? 1 : 0, brake: over > 1 ? clamp(over / 5, .25, 1) : 0, s, hb: false };
}
// Where a foot would come off the gas by itself: the wheel is hard over and the bend is too tight for this speed. For whoever has no such pedal.
export const eases = (c, spec, tr, s) => Math.abs(s) > .8 && c.df < .3 && !(c.boost > 0) && !botDrive(c, spec, tr, 0).gas;
