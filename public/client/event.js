import { TEAMS } from './folk.js';

// The race as a feast of the city: people behind the barrier, dense at the start, outside of bends and at the mouths of side streets,
// stands on free ground, flags, held banners, marshals, towers, tents and a screen.
const STEP = 2;
export const FRONT = [['lean', 30], ['film', 16], ['clap', 12], ['cheer', 10], ['wave', 9], ['point', 6], ['idle', 6], ['over', 6], ['fist', 5]];
export const BACK = [['over', 18], ['cheer', 18], ['clap', 15], ['wave', 11], ['fist', 9], ['idle', 8], ['film', 7], ['flag', 6], ['crossed', 4], ['swing', 2]];
export const CALM = [['idle', 16], ['phone', 14], ['talk', 14], ['pockets', 12], ['film', 12], ['crossed', 9], ['hips', 8], ['lean', 8], ['point', 4], ['call', 3]];
export const SEATED = [['sit', 46], ['clap', 14], ['cheer', 12], ['wave', 9], ['over', 7], ['flag', 6], ['fist', 6]];
// How ready a city is to stand at the road, and how many stands it puts up at the start on each side and in bends.
const KEEN = { samarkand: [.75, 5, 2], paris: [.85, 6, 2], dubai: [.55, 7, 4], tokyo: [0, 7, 6], newyork: [.85, 6, 2], rio: [1, 6, 3] };
// Where a footbridge crosses the road, as a share of the lap, on a long straight away from the gates, and its paint.
const BRIDGE = { samarkand: [.12, '#4f7a80'], paris: [.14, '#2f4a3e'], dubai: [.15, '#b9b2a2'], newyork: [.2, '#59656b'], rio: [.14, '#d0c9b6'] };
// As modelled: the height of its floor and the length of a bay.
const HIGH = 7.2, BAY = 2.5;

// Metres from a trunk to a flag whose cloth stays out of the crown, for a tree of size 1, and half the width of the cloth. Tall poles end where a crown is wide.
const AIR = { feather: [4.4, 1], flagpole: [5.6, 1.2] };
// trees: [x, y, z, size].
function airy(trees, name, x, z) {
  const [crown, cloth] = AIR[name];
  return trees.every(([a, , b, size]) => Math.hypot(a - x, b - z) > crown * size + cloth);
}

export function event(E, id, life, { deck = false } = {}) {
  const { tr, L, W, pos, facing, wrap, kindAt, frontOf, open, jointAt, lanes, height, step, KERB } = E;
  const { rnd, crowd, stock, room, low } = life, pick = l => life.pick(l);
  const [keen, atStart, atBends] = KEEN[id], n = Math.ceil(L / STEP);
  const heat = [new Float32Array(n), new Float32Array(n)], covered = [new Uint8Array(n), new Uint8Array(n)];
  const at = u => Math.floor(wrap(u) / STEP) % n, side = s => s > 0 ? 1 : 0, choose = l => {
    let q = rnd() * l.reduce((a, [, w]) => a + w, 0);
    return l.find(([, w]) => (q -= w) <= 0)[0];
  };
  const accent = () => ({ accent: pick(TEAMS), kid: rnd() < .05 });
  const raise = (s, a, b, v, edge = 8) => {
    for (let u = a - edge; u <= b + edge; u += STEP) {
      const k = at(u), q = u < a ? 1 - (a - u) / edge : u > b ? 1 - (u - b) / edge : 1;
      heat[side(s)][k] = Math.max(heat[side(s)][k], v * q);
    }
  };
  // Poles are chosen before the trees are planted and put up after it, where the trees leave them air.
  const poles = [], pole = (x, y, z, ry) => {
    room.disc(x, z, .2);
    poles.push([x, y, z, ry, { pick: rnd() }]);
  };
  const depth = (u, s) => open(kindAt(u, s)) ? Math.max(9, frontOf(kindAt(u, s))) : frontOf(kindAt(u, s));
  const bends = [];
  for (const s of [-1, 1]) {
    raise(s, -66, 48, 1);
    for (let u = 60 + rnd() * 30; u < L - 70; u += 14 + rnd() * 34)
      raise(s, u, u + 2 + rnd() * 9, .25 + rnd() * .3, 4);
  }
  for (const j of lanes)
    raise(j.s, j.u - j.w / 2 - 3, j.u + j.w / 2 + 3, .85, 5);
  // K above zero bends to the left, so its outside is the right.
  for (let i = 0; i < tr.N; i++) {
    const k = tr.K[i], u = i * tr.ds;
    if (Math.abs(k) < 1 / 95)
      continue;
    raise(Math.sign(k), u - 4, u + 4, 1, 14);
    raise(-Math.sign(k), u - 2, u + 2, .3, 6);
    if (!bends.length || u - bends.at(-1).b > 24)
      bends.push({ a: u, b: u, s: Math.sign(k) });
    else
      bends.at(-1).b = u;
  }

  // Outside of tight bends the road has boards with arrows, two metres high at W + 1.3 (the rule is that of lapline.js). Who wants to see
  // something there stands on a terrace behind them.
  const boards = [new Uint8Array(n), new Uint8Array(n)];
  const tight = i => {
    const k = tr.K[(i + tr.N) % tr.N];
    return Math.abs(k) > 1 / 70 ? Math.sign(k) : 0;
  };
  for (let i = 0; i < tr.N; i++) {
    let sum = 0;
    for (let a = -8; a <= 8; a++)
      sum += tight(i + a - 7) * (9 - Math.abs(a)) / 81;
    if (Math.abs(sum) > .3)
      for (let u = i * tr.ds; u < (i + 1) * tr.ds + STEP; u += STEP)
        boards[side(sum)][at(u)] = 1;
  }
  const terraces = () => {
    for (const s of [-1, 1])
      for (let u = 1.25; u < L - 1.25; u += 2.52) {
        const k = side(s), here = [-1.2, 0, 1.2].every(v => boards[k][at(u + v)]);
        if (!here)
          continue;
        covered[k][at(u)] = covered[k][at(u + 1.2)] = 1;
        const p = pos(u, s * (W + 1.6)), q = pos(u, s * (W + 2.56)), y = p.y + KERB, ry = facing(p, s), c = Math.cos(ry), z0 = Math.sin(ry);
        if (depth(u, s) < 3.7 || !room.open(q.x, q.z, ry, 2.3, 1.9) || !stock.put('riser', p.x, y, p.z, ry))
          continue;
        for (let row = 0; row < 3; row++)
          for (let x = -1; x < 1.1; x += low ? 1 : .5) {
            const z = -.34 - row * .63, a = x + (rnd() - .5) * .1;
            if (rnd() < .92 - row * .06)
              crowd.put(rnd, p.x + a * c + z * z0, y + 1.05 + row * .3, p.z - a * z0 + z * c, ry + (rnd() - .5) * .5, choose(row ? BACK : FRONT), accent());
          }
      }
  };

  // One stand of six metres with the people on it. The deck of a bridge has them on legs beside the road.
  const stand = (u, s) => {
    const D = deck ? .9 : 2.5, p = pos(u, s * (W + D)), y = deck ? tr.Y[Math.floor(wrap(u) / tr.ds) % tr.N] - (boards[side(s)][at(u)] ? .2 : .9) : p.y + KERB;
    const ry = facing(p, s), c = Math.cos(ry), q = Math.sin(ry);
    const world = (x, z) => [p.x + x * c + z * q, p.z - x * q + z * c];
    const [mx, mz] = world(0, -2.9);
    if (!deck && !room.open(mx, mz, ry, 5.4, 5.4))
      return false;
    if (!stock.put('stand', p.x, y, p.z, ry, { a: pick(['#7a1f1c', '#20344f', '#2a2d31', '#3a4a3f']), b: pick(TEAMS) }))
      return false;
    if (deck)
      for (let h = y; h > -1; h -= 3)
        stock.put('legs', p.x, h, p.z, ry, {});
    for (let k = 0; k < 6; k++)
      for (let i = 0; i < 12; i++) {
        if (rnd() > (low ? .4 : .84))
          continue;
        const clip = choose(SEATED), [x, z] = world(-2.75 + i * .5 + (rnd() - .5) * .08, -.82 * k - (clip === 'sit' ? .1 : -.2));
        crowd.put(rnd, x, y + .95 + .42 * k, z, ry + (rnd() - .5) * .4, clip, { accent: pick(TEAMS), kid: rnd() < .06 });
      }
    const [fx, fz] = world(-2.9, -5.6);
    if (!deck && rnd() < .5)
      pole(fx, p.y + .1, fz, rnd() * 6);
    for (let v = u - 3; v <= u + 3; v += STEP)
      covered[side(s)][at(v)] = 1;
    return true;
  };
  // A footbridge full of people who look down on the race, hung with banners. Its stairs come down along the kerbs towards the traffic.
  const bridge = ([share, paint]) => {
    const free = u => [-1, 1].every(s => [-16, -11, -5, 0, 3].every(a => depth(u + a, s) > 3.4 && !jointAt(u + a, s, 2)));
    let u = share * L;
    for (let k = 0; k < 60 && !free(u); k++)
      u += (k % 2 ? -4 : 4) * (k + 1);
    if (!free(u))
      return;
    const ry = pos(u, 0).a + Math.PI, y = Math.max(...[-W, -W / 2, 0, W / 2, W].map(d => pos(u, d).y)) + HIGH;
    const n = Math.ceil((2 * W + 5.8) / BAY), end = (n - 1) / 2;
    for (let k = 0; k < n; k++) {
      const q = pos(u, (k - end) * BAY), last = k === 0 ? 4 : k === n - 1 ? 2 : 0;
      stock.put('deck', q.x, y, q.z, ry, { a: paint, high: 1, wear: last ? 8 | last : 1 });
      if (!last && k % 3 === 1)
        for (const [z, turn] of [[1.76, 0], [-1.76, Math.PI]]) {
          const r = pos(u - z, (k - end) * BAY);
          stock.put('drape', r.x, y + .13, r.z, ry + turn, { high: 1 });
        }
    }
    for (const s of [-1, 1]) {
      const foot = pos(u - 14, s * end * BAY), top = pos(u, s * end * BAY), leg = pos(u, s * (W + .78));
      const on = (name, q, ground, o) => stock.put(name, q.x, ground, q.z, ry, { a: paint, sy: (y - ground) / HIGH, s: 1, ...o });
      on('flight', top, foot.y + .1);
      on('pier', leg, leg.y + .05);
      for (let v = u - 16; v < u + 3; v += STEP)
        covered[side(s)][at(v)] = 1;
    }
    for (const [z, turn, dense] of [[1.2, 0, .95], [.6, 0, .8], [-.55, Math.PI, .35], [-1.2, Math.PI, .7]])
      for (let d = -end * BAY - 1; d < end * BAY + 1; d += low ? 1.2 : .56) {
        const q = pos(u - z, d + (rnd() - .5) * .12);
        if (rnd() < dense && !(z > 1 && Math.abs(d) > end * BAY - 1.4))
          crowd.put(rnd, q.x, y, q.z, ry + turn + (rnd() - .5) * .5, choose(Math.abs(z) > 1 ? FRONT : BACK), accent());
      }
  };
  const row = (a, b, s, most) => {
    let k = 0;
    for (let u = a; u < b && k < most; u += 6.35)
      if ((deck || depth(u, s) > 8.4 && !jointAt(u, s, 4)) && stand(u, s))
        k++;
  };
  const stands = () => {
    if (BRIDGE[id])
      bridge(BRIDGE[id]);
    for (const s of [-1, 1])
      row(-52, 40, s, low ? 3 : atStart);
    for (const b of bends)
      if (b.b - b.a > 26 && b.a > 90 && b.b < L - 90)
        row((b.a + b.b) / 2 - atBends * 3.2, L, b.s, low ? 1 : atBends);
    if (deck)
      return;
    terraces();
    // The square of the organisers, on the first free ground beside the start.
    const put = (name, u, s, d, ry = 0, o = {}) => {
      const p = pos(u, s * (W + d)), foot = name === 'tent' ? 3 : 1.2;
      if (depth(u, s) > d + foot / 2 && !jointAt(u, s, 2) && room.open(p.x, p.z, facing(p, s), foot, foot))
        name === 'flagpole' ? pole(p.x, p.y + KERB, p.z, facing(p, s) + ry) : stock.put(name, p.x, p.y + KERB, p.z, facing(p, s) + ry, { a: '#1b1e22', b: pick(TEAMS), ...o });
    };
    for (const s of [-1, 1]) {
      for (const u of [-70, -58, 46, 52, 58])
        put('tent', u, s, 5.2, 0, { a: pick(['#1b1e22', '#7a1f1c', '#d9d4c6']) });
      for (const u of [-63, 49, 75])
        put('speaker', u, s, 3.6, s * .5);
      for (const u of [-74, 64])
        put('tower', u, s, 6.2);
      for (let u = -78; u < 80; u += 13)
        put('flagpole', u, s, 7.4);
    }
    for (const [u, s] of [[62, 1], [62, -1], [-84, 1], [-84, -1]]) {
      const p = pos(u, s * (W + 9.5));
      if (open(kindAt(u, s)) && room.open(p.x, p.z, facing(p, s), 6, 6)) {
        stock.put('screen', p.x, Math.min(p.y + .1, height(p.x, p.z) + .1), p.z, p.a + Math.PI - s * .5, {});
        break;
      }
    }
  };

  const people = () => {
    if (deck)
      return;
    const gap = low ? 1.5 : .62;
    let marshal = 20;
    for (const s of [-1, 1])
      for (let u = 0; u < L; u += gap) {
        const h = heat[side(s)][at(u)] * (keen + (Math.abs(wrap(u + L / 2) - L / 2) < 70 ? 1 - keen : 0));
        if (h < .06 || boards[side(s)][at(u)])
          continue;
        const lane = jointAt(u, s, -1), deep = covered[side(s)][at(u)] ? 2 : lane ? 7 : Math.min(h > .6 ? 4 : 2, Math.floor((depth(u, s) - .7) / .64));
        marshal -= gap;
        for (let k = 0; k < deep; k++) {
          if (rnd() > h * (1.08 - k * (lane ? .1 : .17)))
            continue;
          const d = .9 + k * .64 + (rnd() - .5) * .16, p = pos(u + (rnd() - .5) * .3, s * (W + d));
          if (!room.free(p.x, p.z, .26))
            continue;
          const ry = facing(p, s) + (rnd() - .5) * (h > .6 ? .5 : 1.4), y = p.y + step(u, s, d);
          if (marshal < 0 && k === 0) {
            crowd.put(rnd, p.x, y, p.z, ry, h > .8 ? 'flag' : 'hips', { vest: 1, accent: '#e0b81c', has: ['cap'] });
            marshal = 38 + rnd() * 30;
          }
          else
            crowd.put(rnd, p.x, y, p.z, ry, choose(h < .5 ? CALM : k ? BACK : FRONT), accent());
        }
      }
  };
  const colours = trees => {
    if (deck)
      return;
    for (const s of [-1, 1])
      for (let u = 3; u < L; u += 7 + rnd() * 6) {
        if (heat[side(s)][at(u)] * keen < .45 || covered[side(s)][at(u)])
          continue;
        const held = rnd() < .42, d = held ? 1.55 : 3.4, p = pos(u, s * (W + d)), y = p.y + step(u, s, d);
        const ry = facing(p, s), c = Math.cos(ry), q = Math.sin(ry);
        if (held && [-1.6, 0, 1.6].every(x => room.free(p.x + x * c, p.z - x * q, .3))) {
          stock.put('cloth', p.x, y, p.z, ry, {});
          for (const x of [-1.61, 1.61])
            crowd.put(rnd, p.x + x * c - .13 * q, y, p.z - x * q - .13 * c, ry, 'banner', accent());
        }
        else if (depth(u, s) > 4) {
          const q = [0, 2, -2, 4, -4].map(v => pos(u + v, s * (W + d))).find(q => room.free(q.x, q.z, .4) && airy(trees, 'feather', q.x, q.z));
          if (q)
            stock.put('feather', q.x, q.y + step(u, s, d), q.z, ry + Math.PI / 2 * s, {});
        }
      }
  };
  return {
    // How dense the crowd stands here, 0..1.
    heat: (u, s) => heat[side(s)][at(u)] * keen,
    // Is this place taken by a stand?
    covered: (u, s) => !!covered[side(s)][at(u)],
    before: stands,
    after: () => {
      // Palms of the seaside cities have a list of their own.
      const trees = [...E.spots, ...E.palms || []];
      for (const [x, y, z, ry, o] of poles)
        if (airy(trees, 'flagpole', x, z))
          stock.put('flagpole', x, y, z, ry, o);
      colours(trees);
      people();
    },
  };
}
