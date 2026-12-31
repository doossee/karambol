// What racing leaves on a road, worked out from the shape of the track. One number per node, sides as in tracks.js: right is positive, K > 0 bends to the left.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const SIDE = 30, SLOW = 24, PULL = 480, TOP = 62; // grip, brakes, engine power and top speed of a middling car

// line: metres right of the centre where the tyres run; brake: 0..1, how hard they work there; inside, outside: how much of a tight bend is here (+ to the left, - to the right).
export function driven(tr) {
  const { N, ds, X, Z, TX, TZ, K, half } = tr;
  const lim = half - 2.1;
  const line = new Float32Array(N);
  const at = i => ((i % N) + N) % N;
  const px = i => X[i] - TZ[i] * line[i];
  const pz = i => Z[i] + TX[i] * line[i];
  // Least bending: every point moves to the smooth curve through its four neighbours, far ones first.
  for (const m of [16, 11, 7, 4, 2, 1])
    for (let k = 0; k < 90; k++)
      for (let i = 0; i < N; i++) {
        const a = at(i - 2 * m), b = at(i - m), c = at(i + m), d = at(i + 2 * m);
        const x = (4 * (px(b) + px(c)) - px(a) - px(d)) / 6 - X[i], z = (4 * (pz(b) + pz(c)) - pz(a) - pz(d)) / 6 - Z[i];
        line[i] = clamp(line[i] + (z * TX[i] - x * TZ[i] - line[i]) * .7, -lim, lim);
      }
  const v2 = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = at(i - 3), b = at(i + 3), ux = px(i) - px(a), uz = pz(i) - pz(a), wx = px(b) - px(i), wz = pz(b) - pz(i);
    const turn = Math.abs(Math.atan2(ux * wz - uz * wx, ux * wx + uz * wz)) / (3 * ds);
    v2[i] = Math.min(TOP * TOP, SIDE / Math.max(turn, 1e-4));
  }
  for (let k = 0; k < 2 * N; k++)
    v2[(k + 1) % N] = Math.min(v2[(k + 1) % N], v2[k % N] + 2 * ds * PULL / Math.sqrt(v2[k % N]));
  for (let k = 2 * N; k > 0; k--)
    v2[(k - 1) % N] = Math.min(v2[(k - 1) % N], v2[k % N] + 2 * ds * SLOW);
  const mean = (f, r) => Float32Array.from({ length: N }, (_, i) => {
    let s = 0;
    for (let j = -r; j <= r; j++)
      s += f(at(i + j));
    return s / (2 * r + 1);
  });
  const soft = (f, r) => {
    const a = mean(f, r), b = mean(i => a[i], r);
    return b;
  };
  const brake = soft(i => (v2[i] - v2[at(i + 1)]) / (2 * ds) > SLOW * .35 ? 1 : 0, 2);
  const tight = (i, r) => Math.abs(K[i]) > 1 / r ? Math.sign(K[i]) : 0;
  return { line, brake, inside: soft(i => tight(i, 90), 3), outside: soft(i => tight(at(i - 7), 70), 4) };
}
