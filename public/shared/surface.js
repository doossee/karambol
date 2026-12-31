// One road for the wheels, the bots, the shots and the picture: what stands on it and what is drawn use the same height.
// A place is s, nodes along the track (whole part: the node, rest: share of the way to the next one), and d, metres to the right of the centre line.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const smooth = (a, b, v) => {
  v = clamp((v - a) / (b - a), 0, 1);
  return v * v * (3 - 2 * v);
};

const hash = n => {
  n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d);
  n = Math.imul(n ^ n >>> 12, 0x297a2d39);
  return ((n ^ n >>> 15) >>> 0) / 4294967296;
};

// mu: share of the best grip. loose: how much it holds a road car back. amp: height of its waves, m. buzz: how hard it shakes the wheel, the picture and the sound, 0..1.
export const SURF = [
  { id: 'asphalt', mu: 1, loose: 0, amp: .007, buzz: 0 },
  { id: 'concrete', mu: .99, loose: 0, amp: .007, buzz: .10 },
  { id: 'setts', mu: .95, loose: 0, amp: .010, buzz: .42 },
  { id: 'slabs', mu: .97, loose: 0, amp: .007, buzz: .20 },
  { id: 'pave', mu: .94, loose: .05, amp: .010, buzz: .30 },
  { id: 'kerb', mu: .95, loose: 0, amp: 0, buzz: 1 },
  { id: 'strip', mu: .97, loose: 0, amp: 0, buzz: .85 },
  { id: 'dirt', mu: .74, loose: .70, amp: .028, buzz: .55 },
  { id: 'grass', mu: .62, loose: 1, amp: .030, buzz: .45 },
  { id: 'sand', mu: .60, loose: 1.1, amp: .030, buzz: .35 },
];
export const S = Object.fromEntries(SURF.map((s, i) => [s.id, i]));
// bank: steepest cross slope of a bend. kerb: height of the kerbstone, m. curb: low painted kerbs inside the bends, m. side: what lies between the road and the barrier.
// span: distance between the joints of a raised road, m. lay: stretches with another surface, metres along the lap.
export const ROADS = {
  samarkand: { bank: .02, kerb: .12, side: 'pave', lay: [[954, 1101, 'slabs']] },
  paris: { bank: .02, kerb: .12, side: 'pave', lay: [[585, 810, 'setts'], [1698, 1818, 'setts']] },
  dubai: { bank: .055, curb: .045, side: 'asphalt', strip: 1, lay: [[1812, 1935, 'slabs']] },
  tokyo: { bank: .05, side: 'asphalt', strip: 1, span: 30, lay: [[210, 390, 'concrete'], [1170, 1320, 'concrete']] },
  newyork: { bank: .015, kerb: .13, side: 'pave', lay: [[1701, 1950, 'concrete']] },
  alps: { bank: .05, curb: .045, side: 'grass', lay: [[1410, 1500, 'setts']] },
  monument: { bank: .05, side: 'dirt' },
  rio: { bank: .03, kerb: .12, side: 'pave', lay: [[1560, 1722, 'setts']] },
};

const CROWN = .13, FALL = .03, WAVE = 7, LANE = 2.6, ROWS = 32, RISE = .04;
// Fills track.road once: slopes, banks, inner kerbs and waves per node.
export function prepare(tr) {
  if (tr.road)
    return tr;
  const { N, ds, Y, K } = tr;
  const o = ROADS[tr.id];
  const R = tr.road = { S: new Float64Array(N), B: new Float64Array(N), C: new Float64Array(N), KL: new Float32Array(N), KR: new Float32Array(N), lay: new Uint8Array(N), plain: !o, kerb: o?.kerb || 0, curb: o?.curb || 0, strip: o?.strip || 0, side: S[o?.side || 'asphalt'], spans: o?.span ? Math.round(N * ds / o.span) : 0 };
  if (!o)
    return tr;
  for (let i = 0; i < N; i++)
    R.S[i] = (Y[(i + 1) % N] - Y[(i + N - 1) % N]) / (2 * ds);
  // A bank or a kerb grows before its bend: three passes of a sliding mean over about 30 m.
  const mean = (a, r) => {
    const q = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let v = 0;
      for (let j = -r; j <= r; j++)
        v += a[(i + j + N) % N];
      q[i] = v / (2 * r + 1);
    }
    return q;
  };
  let B = Float64Array.from(K, k => clamp(k * 2.4, -o.bank, o.bank));
  for (let p = 0; p < 3; p++)
    B = mean(B, 5);
  R.B.set(B);
  for (let i = 0; i < N; i++)
    R.C[i] = CROWN * (1 - .7 * Math.min(1, Math.abs(B[i]) / .05));
  // K above zero is a bend to the left, so its inner side is the left one.
  const k3 = mean(K, 3), at = f => mean(mean(Float64Array.from(k3, k => f(k) ? 1 : 0), 3), 2);
  if (o.curb) {
    R.KL.set(at(k => k > 1 / 90));
    R.KR.set(at(k => k < -1 / 90));
  }
  for (const [from, to, kind] of o.lay || [])
    for (let i = Math.floor(from / ds); i < to / ds; i++)
      R.lay[((i % N) + N) % N] = S[kind];
  R.rows = Math.max(8, Math.round(N * ds / WAVE));
  R.W = new Float32Array(R.rows * ROWS);
  for (let i = 0; i < R.W.length; i++)
    R.W[i] = hash(i + 7919) * 2 - 1;
  for (const b of tr.balls || [])
    b.y = height(tr, b.s, b.d) + 1.2;
  return tr;
}

// Height of the road. `drawn` gives the kerbs their real sharp edge; a wheel rolls over them on a ramp, because its radius rounds the corner.
export function height(tr, s, d, drawn) {
  const R = (tr.road ? tr : prepare(tr)).road, { N, ds, Y, half, wall } = tr;
  let i = Math.floor(s);
  const f = s - i;
  i %= N;
  if (i < 0)
    i += N;
  const b = i + 1 === N ? 0 : i + 1, f2 = f * f, f3 = f2 * f;
  let y = (2 * f3 - 3 * f2 + 1) * Y[i] + (f3 - 2 * f2 + f) * ds * R.S[i] + (3 * f2 - 2 * f3) * Y[b] + (f3 - f2) * ds * R.S[b];
  if (R.plain)
    return y;
  const a = Math.abs(d), e = a - half;
  y += (R.B[i] + (R.B[b] - R.B[i]) * f) * clamp(d, -wall, wall);
  if (e < 0)
    y += (R.C[i] + (R.C[b] - R.C[i]) * f) * (1 - d * d / (half * half));
  if (R.kerb) {
    if (e > -.3)
      y += R.kerb * (drawn ? smooth(-.005, .02, e) : smooth(-.26, .06, e)) + RISE * clamp(e / (wall - half), 0, 1);
  }
  else if (e > 0)
    y -= FALL * Math.min(e, wall - half);
  if (R.curb && e > -1 && e < .5) {
    const k = d > 0 ? R.KR : R.KL, q = k[i] + (k[b] - k[i]) * f;
    if (q > 0)
      y += R.curb * q * smooth(-1, -.45, e) * (1 - smooth(0, .5, e));
  }
  if (R.spans)
    y += .022 * (Math.abs(Math.sin(Math.PI * (i + f) / N * R.spans)) - .6);
  const in0 = SURF[R.lay[i]].amp, amp = e > 0 ? in0 + (SURF[R.side].amp - in0) * smooth(0, .9, e) : in0;
  if (amp && a < wall + 1) {
    const u = (i + f) / N * R.rows;
    const i0 = Math.floor(u);
    const fu = u - i0;
    const v = (d + 64) / LANE;
    const j0 = Math.floor(v);
    const fv = v - j0;
    const su = fu * fu * (3 - 2 * fu);
    const sv = fv * fv * (3 - 2 * fv);
    const r0 = i0 % R.rows * ROWS;
    const r1 = (i0 + 1) % R.rows * ROWS;
    const c0 = j0 & ROWS - 1;
    const c1 = j0 + 1 & ROWS - 1;
    const W = R.W;
    const p = W[r0 + c0];
    const q = W[r0 + c1];
    y += amp * ((p + (W[r1 + c0] - p) * su) * (1 - sv) + (q + (W[r1 + c1] - q) * su) * sv);
  }
  return y;
}

// What lies there: an index into SURF.
export function under(tr, i, d) {
  const R = tr.road;
  if (R.plain)
    return 0;
  const e = Math.abs(d) - tr.half;
  if (R.curb && e > -.8 && e < .3 && (d > 0 ? R.KR : R.KL)[i] > .4)
    return S.kerb;
  if (e <= -.12)
    return R.lay[i];
  if (R.kerb)
    return e < .22 ? S.kerb : R.side;
  return R.strip && e > .1 && e < .55 ? S.strip : e < .1 ? R.lay[i] : R.side;
}

// How much higher than the centre line everything beside the road stands: the bank goes on to the barrier and stays there.
export const lift = (tr, s, d) => {
  const R = (tr.road ? tr : prepare(tr)).road, { N, wall } = tr;
  let i = Math.floor(s);
  const f = s - i;
  i = ((i % N) + N) % N;
  const b = (i + 1) % N;
  return (R.B[i] + (R.B[b] - R.B[i]) * f) * clamp(d, -wall, wall);
};

// Finds the place of a point. Sectors lie between the planes across the road at two nodes, so s, d and the height never jump; `hint` is the last known node.
export function place(tr, x, z, hint, o) {
  const { N, X, Z, TX, TZ } = tr;
  let i = hint >= 0 && hint < N ? hint : 0, b = 0, g0 = 0, g1 = 0, n = 0;
  for (; n < 80; n++) {
    g0 = (x - X[i]) * TX[i] + (z - Z[i]) * TZ[i];
    if (g0 < 0) {
      i = i ? i - 1 : N - 1;
      continue;
    }
    b = i + 1 === N ? 0 : i + 1;
    g1 = (x - X[b]) * TX[b] + (z - Z[b]) * TZ[b];
    if (g1 >= 0) {
      i = b;
      continue;
    }
    break;
  }
  if (n > 78) {
    let q = 1e18;
    for (let j = 0; j < N; j++) {
      const l = (X[j] - x) ** 2 + (Z[j] - z) ** 2;
      if (l < q) {
        q = l;
        i = j;
      }
    }
    if ((x - X[i]) * TX[i] + (z - Z[i]) * TZ[i] < 0)
      i = (i + N - 1) % N;
    b = (i + 1) % N;
    g0 = Math.max(0, (x - X[i]) * TX[i] + (z - Z[i]) * TZ[i]);
    g1 = Math.min(-1e-6, (x - X[b]) * TX[b] + (z - Z[b]) * TZ[b]);
  }
  const f = g0 / (g0 - g1), cx = X[i] + (X[b] - X[i]) * f, cz = Z[i] + (Z[b] - Z[i]) * f;
  let tx = TX[i] + (TX[b] - TX[i]) * f, tz = TZ[i] + (TZ[b] - TZ[i]) * f;
  const l = Math.sqrt(tx * tx + tz * tz);
  tx /= l;
  tz /= l;
  o.i = i;
  o.f = f;
  o.tx = tx;
  o.tz = tz;
  o.d = (x - cx) * -tz + (z - cz) * tx;
  return o;
}

export const newPlace = () => ({ i: 0, f: 0, d: 0, tx: 0, tz: 1 });
// The other way round: the point of the world at a place, with the heading of the road there.
export function spot(tr, s, d, drawn) {
  const { N, X, Z, TX, TZ } = tr;
  let i = Math.floor(s);
  const f = s - i;
  i = ((i % N) + N) % N;
  const b = (i + 1) % N;
  let tx = TX[i] + (TX[b] - TX[i]) * f, tz = TZ[i] + (TZ[b] - TZ[i]) * f;
  const l = Math.sqrt(tx * tx + tz * tz);
  tx /= l;
  tz /= l;
  return { x: X[i] + (X[b] - X[i]) * f - tz * d, y: height(tr, s, d, drawn), z: Z[i] + (Z[b] - Z[i]) * f + tx * d, h: Math.atan2(tx, tz), tx, tz };
}
