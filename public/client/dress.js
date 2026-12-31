// What a city has along its streets besides the things its own file asks for: signs, boxes, poles with wires, bus stops, a building site,
// rows of parked cars, blocked side streets, strings of bulbs.
// Every entry: thing, metres between two of them, distance behind the wall, where its front looks (road, back or traffic), more options.
const SIGN = { limit: 1, noentry: 2, warn: 4, stop: 8, parking: 16, tag: 32 };
const sign = (...l) => ({ wears: l.map(k => SIGN[k] | (k === 'parking' || k === 'limit' ? SIGN.tag : 0)) });
const ALONG = {
  samarkand: [['sign', 62, .8, 'traffic', sign('limit', 'warn', 'parking', 'warn')], ['cabinet', 95, 3.5, 'back', { a: '#a7aaa4', wear: 3 }], ['direct', 420, 1.75, 'traffic', { sides: [1], a: '#1f4f86' }], ['menu', 48, -1.1, 'road', { zones: ['trade', 'mahalla'] }], ['crates', 60, -.8, 'road', { zones: ['trade', 'bazaar', 'mahalla'] }], ['stall', 26, -2.2, 'road', { zones: ['bazaar', 'trade'], wears: [7, 3, 6, 5], r: 1.6, cloth: 1 }], ['planter', 40, 3.6, 'road', { zones: ['blvd', 'tea'] }], ['mirrorpost', 120, .9, 'traffic', { zones: ['mahalla'] }], ['bench', 44, 3.7, 'road', { zones: ['blvd', 'garden', 'tea'] }]],
  paris: [['sign', 44, .8, 'traffic', sign('parking', 'limit', 'warn', 'parking', 'noentry')], ['meter', 70, 3.5, 'road', { wear: 2, a: '#1c2a3f' }], ['cabinet', 80, 3.6, 'back', { a: '#4a5a4c', wear: 3 }], ['mupi', 105, 3.8, 'traffic', { a: '#2a2f33' }], ['direct', 400, 1.75, 'traffic', { sides: [1], a: '#1f3f86' }], ['phone', 330, 4, 'road', { a: '#3a4246' }], ['menu', 40, -1, 'road', { zones: ['old', 'grand'] }], ['crates', 90, -.7, 'road', { zones: ['old'] }], ['scooter', 36, 2.6, 'side', { zones: ['old', 'grand'], bike: 1 }]],
  dubai: [['sign', 90, 1, 'traffic', sign('limit', 'warn', 'noentry')], ['direct', 260, 1.75, 'traffic', { sides: [1], a: '#1f5a86' }], ['cabinet', 110, 3.8, 'back', { a: '#c9b896' }], ['mupi', 90, 3.8, 'traffic', { a: '#23272b', zones: ['towers', 'inner', 'marina', 'lake'] }], ['planter', 30, 3.6, 'road', { zones: ['towers', 'marina', 'inner'], a: '#b9ab90' }], ['menu', 46, -1, 'road', { zones: ['old', 'marina', 'inner'] }], ['stall', 34, -2, 'road', { zones: ['old'], wears: [3, 7, 5], r: 1.6, cloth: 1 }], ['topiary', 52, 4.2, 'road', { zones: ['towers', 'inner'], a: '#b9ab90' }]],
  tokyo: [],
  newyork: [['sign', 40, .8, 'traffic', sign('parking', 'noentry', 'limit', 'parking', 'warn')], ['meter', 26, .9, 'road', { wear: 1, a: '#50565c' }], ['phone', 210, 3.6, 'road', { a: '#3a3f44' }], ['cabinet', 120, 3.6, 'back', { a: '#5a6a5c', wear: 3 }], ['direct', 380, 1.75, 'traffic', { sides: [1], a: '#1d5c3a' }], ['bags', 46, 3.7, 'road', {}], ['dumpster', 190, 1.7, 'road', { r: 1.4, a: '#2f4a3a' }], ['menu', 60, -1, 'road', { zones: ['ave', 'square'] }], ['bicycle', 44, 3.6, 'side', { bike: 1 }], ['crates', 90, -.9, 'road', { zones: ['ave', 'brown'] }]],
  rio: [['sign', 52, .8, 'traffic', sign('limit', 'parking', 'warn', 'noentry')], ['phone', 160, 3.6, 'road', { a: '#1f5a8a', zones: ['hotels', 'beach', 'old'] }], ['mupi', 110, 3.8, 'traffic', { a: '#2a2f33', zones: ['hotels', 'beach'] }], ['direct', 420, 1.75, 'traffic', { sides: [1], a: '#1f5f3c' }], ['mirrorpost', 70, .9, 'traffic', { zones: ['hill', 'favela'] }], ['bags', 60, -.8, 'road', { zones: ['favela', 'old'] }], ['crates', 56, -.8, 'road', { zones: ['favela', 'old'] }], ['cart', 80, 5, 'road', { zones: ['beach'], r: 1.4, a: '#c9572c', b: '#e9e4d6' }], ['parasol', 24, 7, 'road', { zones: ['beach'], r: 1.4, colours: ['#b8391f', '#d9b52c', '#e6e0d0', '#1f5a6a'] }], ['scooter', 40, -.9, 'side', { zones: ['favela', 'old'], bike: 1 }], ['hirebike', 70, 3.8, 'side', { zones: ['beach', 'hotels'], bike: 1 }]],
};
// Wires over the streets. poles: zones with wooden poles; trolley: zones with wires for trolleybuses; bulbs: zones with strings of bulbs.
const WIRES = {
  samarkand: { poles: ['mahalla', 'trade'], trolley: ['blvd', 'mosque', 'garden'], bulbs: ['bazaar', 'tea'] }, paris: { bulbs: ['plaza'] }, dubai: { bulbs: ['old', 'marina'] }, tokyo: {},
  newyork: { poles: ['brown'], bulbs: ['square'] }, rio: { poles: ['favela'], trolley: ['old'], bulbs: ['favela'], washing: 1 },
};
// Lights at crossings: on a mast with an arm over the road or on a post at the kerb. blades: name plates as two crossed blades.
const LIGHTS = { newyork: { arm: 1, blades: 1 }, dubai: { arm: 1 }, samarkand: { arm: 1 }, rio: { arm: 1 }, paris: {}, tokyo: {} };
// Where wires leave a wooden pole: to the side and up, metres. The last two are the thick ones.
const TIPS = [[-1.02, 9.95], [-.4, 9.95], [.4, 9.95], [1.02, 9.95], [-.75, 10.75], [.75, 10.75], [.12, 7.9], [.14, 7.4]];
const WASHING = ['#d9d4c6', '#6d7f8f', '#a8322a', '#c9b27a', '#e9e7e0', '#2f3f55'];
// Bus stops per lap.
const BUSES = { samarkand: 3, paris: 3, dubai: 2, tokyo: 0, newyork: 3, rio: 3 };

export function dress(E, C, id, life, crowd) {
  const { L, W, pos, facing, wrap, kindAt, frontOf, open, jointAt, lanes, step, bend } = E;
  const { rnd, stock, room, wires, traffic } = life, pick = l => life.pick(l);
  const depth = (u, s) => open(kindAt(u, s)) ? 9 : frontOf(kindAt(u, s)), kept = [];
  const taken = (u, s) => kept.some(k => k.s === s && wrap(u - k.a) < k.b - k.a);
  const grade = (u, s = 1) => (pos(u + 2, s * W).y - pos(u - 2, s * W).y) / 4;
  const turn = (p, s, way) => way === 'traffic' ? p.a + Math.PI : facing(p, s) + (way === 'back' ? Math.PI : way === 'side' ? (rnd() - .5) * .3 : 0);
  // A free stretch of m metres with houses or a kerb for cars; ok says more.
  const stretch = (m, ok) => {
    for (let k = 0; k < 160; k++) {
      const u = 90 + rnd() * (L - 180 - m), s = rnd() < .5 ? -1 : 1;
      const quiet = v => !jointAt(v, s, 5) && !taken(v, s) && crowd.heat(v, s) < .4 && !crowd.covered(v, s) && Math.abs(bend(v)) < .006;
      if ([0, .25, .5, .75, 1].map(f => u + m * f).every(v => quiet(v) && ok(v, s)))
        return [u, s];
    }
    return null;
  };

  const busStops = () => {
    for (let k = 0; k < BUSES[id]; k++) {
      const f = stretch(19, (u, s) => C.strip(kindAt(u, s)) === 'cars' && depth(u, s) > 6);
      if (!f)
        continue;
      const [u, s] = f, on = d => pos(u + 9, s * (W + d)), p = on(1.62), q = on(5.1), dir = s > 0 ? 0 : Math.PI;
      kept.push({ a: u - 1, b: u + 20, s });
      if (rnd() < .75)
        traffic.park(p.x, p.y + .05, p.z, p.a + dir, { name: 'bus', grade: grade(u + 9) * (s > 0 ? 1 : -1) });
      stock.put('shelter', q.x, q.y + .16, q.z, facing(q, s), { a: '#3d4447' });
      const t = pos(u + 14.4, s * (W + 3.5));
      stock.put('stop', t.x, t.y + .16, t.z, t.a + Math.PI, {});
      for (let i = 0; i < 5; i++) {
        const e = pos(u + 5 + rnd() * 8, s * (W + 3.6 + rnd()));
        if (room.free(e.x, e.z, .3))
          life.crowd.put(rnd, e.x, e.y + .16, e.z, facing(e, s) + (rnd() - .5) * 2, pick(['idle', 'phone', 'pockets', 'talk', 'crossed']));
      }
    }
  };

  // A house under repair: scaffold with netting, a fence round it, a skip, pallets, a cabin and men in vests.
  const site = () => {
    const f = stretch(26, (u, s) => !open(kindAt(u, s)) && frontOf(kindAt(u, s)) > 5 && frontOf(kindAt(u, s)) < 16);
    if (!f)
      return;
    const [u, s] = f, F = frontOf(kindAt(u, s)), put = (name, a, d, ry = 0, o = {}, up = 0) => {
      const p = pos(u + a, s * (W + d));
      stock.put(name, p.x, p.y + .16 + up, p.z, facing(p, s) + ry, o);
      return p;
    };
    kept.push({ a: u - 1, b: u + 27, s });
    for (let a = 1.5; a < 25; a += 2.5)
      for (let h = 0; h < 5; h++)
        if (h < 3 || a > 6)
          put('scaffold', a, F - .75, 0, { wear: h && a < 18 ? 1 : 0, a: '#4f6a58' }, h * 2);
    for (let a = 1.6; a < 26; a += 3.5)
      put('fence', a, 3.4, 0, { wear: a > 5 && a < 20 ? 1 : 0, a: '#24507a', b: '#e6e2d6' });
    put('skip', 7, 1.7, 0, { a: pick(['#a8641c', '#2f5a48', '#3a4a5a']) });
    put('cabin', 20, Math.min(F - 2.6, 5.6), 0, { a: '#3a5a78' });
    put('pallet', 12.4, 4.6, .2, { wear: 1 });
    put('pallet', 14.2, 4.5, -.1, { wear: 2 });
    put('heap', 16, 4.7, 0, {});
    for (const a of [-1.6, 0, 11, 12.6, 14.2, 15.8, 26.6])
      put('cone', a, .85 + (a > 0 && a < 20 ? .4 : 0), 0, {});
    for (const a of [13.4, 23])
      put('barrier', a, 1.7, 0, {});
    put('sign', -7, .8, facingTraffic(u - 7, s), { wear: SIGN.warn, pick: .3 });
    for (const [a, d, c] of [[10, 4.2, 'idle'], [11, 4.6, 'talk'], [17.4, 2.2, 'hips'], [4, 2.6, 'phone']]) {
      const p = pos(u + a, s * (W + d));
      life.crowd.put(rnd, p.x, p.y + .16, p.z, rnd() * 6, c, { vest: 1, accent: '#d9a51c', has: ['cap'] });
    }
  };
  const facingTraffic = (u, s) => {
    const p = pos(u, s * W);
    return p.a + Math.PI - facing(p, s);
  };

  const along = () => {
    for (const [name, every, d0, way, o] of ALONG[id])
      for (const s of o.sides || [-1, 1])
        for (let u = 12 + rnd() * every; u < L - 12; u += every * (.6 + rnd() * .8)) {
          const k = kindAt(u, s), d = d0 < 0 ? depth(u, s) + d0 : d0;
          if (o.zones && !o.zones.includes(k) || d > depth(u, s) - .4 || jointAt(u, s, 1.5) || taken(u, s) || crowd.covered(u, s) || crowd.heat(u, s) > .7 && d > 1)
            continue;
          const p = pos(u, s * (W + d)), ry = turn(p, s, way), y = p.y + step(u, s, d);
          if (!room.free(p.x, p.z, o.r || .55))
            continue;
          if (o.bike) {
            for (let n = 0, m = 1 + Math.floor(rnd() * 4); n < m; n++) {
              const q = pos(u + n * .8, s * (W + d));
              traffic.two(name === 'scooter' && rnd() < .35 ? 'motorbike' : name, q.x, y, q.z, turn(q, s, way));
            }
            continue;
          }
          const paint = o.cloth ? pick(['#7a2a22', '#24507a', '#c9b48a', '#3a5a45', '#b77a24']) : o.colours ? pick(o.colours) : o.a;
          stock.put(name, p.x, y, p.z, ry, { a: paint, b: o.b || (o.cloth ? '#e2dac6' : paint), wear: o.wears ? pick(o.wears) : o.wear });
        }
  };

  // Cars stand in rows at the kerb wherever nothing else does.
  const rows = () => {
    for (const s of [-1, 1])
      for (let u = 14; u < L - 14;) {
        const k = kindAt(u, s);
        if (C.strip(k) !== 'cars' || jointAt(u, s, 5) || taken(u, s) || crowd.covered(u, s) || crowd.heat(u, s) > .5 || rnd() < .12) {
          u += 5.6;
          continue;
        }
        const p = pos(u, s * (W + 1.62)), ry = p.a + (s < 0 ? Math.PI : 0) + (rnd() - .5) * .05;
        if (!room.open(p.x, p.z, ry, 1.9, 5)) {
          u += 1.4;
          continue;
        }
        traffic.park(p.x, p.y + .05, p.z, ry, { grade: grade(u, s) * (s < 0 ? -1 : 1) });
        u += 5.7 + rnd() * .5;
      }
  };

  // Side streets are closed for the race: fences, people behind them, cars that wait or stand along the houses.
  const mouths = () => {
    for (const j of lanes) {
      const put = (s0, o) => {
        const [x, z] = j.q(s0);
        return [x + j.p.tx * o, j.y(s0) + .02, z + j.p.tz * o];
      }, away = Math.atan2(j.dx, j.dz), slope = s0 => (j.y(s0 + 2) - j.y(s0 - 2)) / 4;
      for (let o = -j.hw + 1.3; o < j.hw - 1; o += 2.34) {
        const [x, y, z] = put(W + 5.4, o);
        stock.put('crowdfence', x, y, z, away + Math.PI, {});
      }
      const road = j.hw - 2.2;
      if (road > 3)
        for (const [s0, o] of [[W + 11, road / 2], [W + 17, road / 2], [W + 12.5, -road / 2]])
          if (rnd() < .6 && s0 < j.end - 4) {
            const [x, y, z] = put(s0, o);
            if (room.open(x, z, away, 2, 5))
              traffic.park(x, y, z, away + Math.PI, { grade: -slope(s0) });
          }
      for (const e of [-1, 1])
        for (let s0 = j.F + 6; s0 < Math.min(j.end - 4, j.F + 80); s0 += 5.8) {
          const [x, y, z] = put(s0, e * (road > 3 ? road - 1 : j.hw - 1.1));
          if (rnd() < (road > 3 ? .72 : .3) && room.open(x, z, away, 1.9, 5))
            traffic.park(x, y, z, away + (e > 0 ? 0 : Math.PI), { grade: slope(s0) * (e > 0 ? 1 : -1) });
        }
      if (WIRES[id].washing || kindAt(j.u, j.s) === 'mahalla')
        for (let s0 = j.F + 4; s0 < j.end - 6; s0 += 7 + rnd() * 6) {
          const [ax, ay, az] = put(s0, -j.hw - .3), [bx, , bz] = put(s0 + rnd() * 2 - 1, j.hw + .3), h = 4.6 + rnd() * 2.2;
          wires.add([ax, ay + h, az], [bx, ay + h + rnd() - .5, bz], { sag: .28, r: .006, n: 4, hang: { kind: 'cloth', step: .62, cols: WASHING }, rnd });
        }
    }
  };

  const overhead = () => {
    const { poles = [], trolley = [], bulbs = [] } = WIRES[id], has = (l, u, s) => l.includes(kindAt(u, s));
    if (poles.length)
      for (const s of [-1, 1]) {
        let last = null;
        for (let u = 16; u < L - 10; u += 31) {
          if (!has(poles, u, s) || jointAt(u, s, 1)) {
            last = null;
            continue;
          }
          const p = pos(u, s * (W + .95)), y = p.y + .1, sin = Math.sin(p.a), cos = Math.cos(p.a), k = id === 'newyork' ? 1 : .86;
          stock.put('pole', p.x, y, p.z, p.a, { s: k, wear: (rnd() < .35 ? 1 : 0) | 2 | (rnd() < .5 ? 4 : 0) });
          const tips = TIPS.map(([a, h]) => [p.x + cos * a * k, y + h * k, p.z - sin * a * k]);
          if (last)
            tips.forEach((t, i) => wires.add(last[i], t, { sag: i > 5 ? .7 : .45, r: i > 5 ? .022 : .011 }));
          // Lines to the houses.
          for (let n = 0; n < 2; n++) {
            const q = pos(u + (rnd() - .5) * 16, s * (W + frontOf(kindAt(u, s))));
            wires.add(tips[6], [q.x, q.y + 5.2 + rnd() * 1.6, q.z], { sag: .3, r: .009, n: 5 });
          }
          last = tips;
        }
      }
    if (trolley.length) {
      let last = null;
      for (let u = 10; u < L - 6; u += 27) {
        if (!has(trolley, u, 1) && !has(trolley, u, -1)) {
          last = null;
          continue;
        }
        const ends = [-1, 1].map(s => {
          const p = pos(u, s * (W + 1));
          if (!jointAt(u, s, 1))
            stock.put('trampole', p.x, p.y + .1, p.z, facing(p, s), {});
          return [p.x, p.y + 6.9, p.z];
        });
        wires.add(ends[0], ends[1], { sag: .3, r: .008 });
        const now = [-4.3, -3.7, 3.7, 4.3].map(d => {
          const p = pos(u, d);
          return [p.x, p.y + 6.05, p.z];
        });
        if (last)
          now.forEach((t, i) => wires.add(last[i], t, { sag: .05, r: .011, n: 5 }));
        last = now;
      }
    }
    if (bulbs.length)
      for (let u = 6; u < L - 6; u += 15) {
        if (!has(bulbs, u, 1) && !has(bulbs, u, -1))
          continue;
        const end = (v, s) => {
          const f = open(kindAt(v, s)) ? 3 : frontOf(kindAt(v, s)), p = pos(v, s * (W + f));
          if (open(kindAt(v, s)) && !jointAt(v, s, 1))
            stock.put('trampole', p.x, p.y + .1, p.z, facing(p, s) + Math.PI, {});
          return [p.x, p.y + 7.2, p.z];
        };
        wires.add(end(u, -1), end(u + 7, 1), { sag: 1.1, r: .008, n: 12, rnd, hang: { kind: 'bulb', step: .8, cols: ['#ffd49a', '#ffd49a', '#ffe0b4'] } });
      }
  };

  // Lights and name plates at a crossing at u, where the side street j begins.
  const lights = (u, j) => {
    const { arm, blades } = LIGHTS[id], pickOne = rnd();
    for (const s of [-1, 1]) {
      const p = pos(u - .8, s * (W + .95)), q = pos(u + 4.6, s * (W + 1));
      stock.put(!arm ? 'signal' : s > 0 ? 'mastarm' : 'mastarm2', p.x, p.y + .16, p.z, p.a + Math.PI, { pick: pickOne });
      if (s === j.s)
        stock.put('plate', q.x, q.y + .16, q.z, blades ? q.a + Math.PI : facing(q, s), { wear: blades ? 2 : 1 });
    }
  };

  return {
    lights,
    // Is this place kept free for a stop or a building site?
    taken,
    before: () => {
      busStops();
      site();
    },
    after: () => {
      along();
      mouths();
      overhead();
      rows();
    },
  };
}
