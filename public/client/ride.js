import { height } from '../shared/surface.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
// How a car sits on the road for the eye. The frame G lies in the plane of the road; the body leans in it, the wheels stand on the ground.
const RIDE = new Map(), G0 = 20, WB = 2.7;
const ride = s => {
  let r = RIDE.get(s.id);
  if (!r) {
    const w2 = (2 * Math.PI * s.hz) ** 2, T2 = s.track / 2;
    RIDE.set(s.id, r = { sag: G0 / w2, om: 2 * Math.PI * s.hz * .85, a: WB * (1 - s.front), b: WB * s.front, T2, kq: s.lean / (w2 * T2 * T2 * (1 + 2 * s.arb)), kp: s.dive / (w2 * WB * WB * s.front * (1 - s.front)) });
  }
  return r;
};

// Ground under the four wheels of a car that sends only its place and heading. L is its place on the road.
export function footing(tr, L, s, h, ge) {
  const r = ride(s);
  const sh = Math.sin(h);
  const ch = Math.cos(h);
  const k = tr.ds * Math.max(.3, 1 + tr.K[L.i] * L.d);
  const fa = sh * L.tx + ch * L.tz;
  const fs = -sh * L.tz + ch * L.tx;
  const ra = -ch * L.tx + sh * L.tz;
  const rs = ch * L.tz + sh * L.tx;
  for (let j = 0; j < 4; j++) {
    const lon = j < 2 ? r.a : -r.b, lat = (j & 1 ? 1 : -1) * r.T2;
    ge[j] = height(tr, L.i + L.f + (lon * fa + lat * ra) / k, L.d + lon * fs + lat * rs);
  }
  return ge;
}

// y, p, q: height and attitude of the body; ge: ground under the wheels; air: 0..1.
export function settle(out, s, y, p, q, ge, air) {
  const r = ride(s);
  const slope = (ge[0] + ge[1] - ge[2] - ge[3]) / (2 * WB);
  const tilt = (ge[0] + ge[2] - ge[1] - ge[3]) / (4 * r.T2);
  const P = lerp(slope, p, air);
  const Q = lerp(tilt, q, air);
  out.P = P;
  out.Q = Q;
  out.bp = p - P;
  out.bq = q - Q;
  out.slope = P;
  for (let j = 0; j < 4; j++) {
    const lon = j < 2 ? r.a : -r.b, lat = (j & 1 ? 1 : -1) * r.T2, plane = y + P * lon - Q * lat;
    out.wheel[j] = clamp(Math.max(ge[j], y + p * lon - q * lat - r.sag) - plane, -.24, .22);
  }
  out.gap = y - ((ge[0] + ge[1]) * s.front + (ge[2] + ge[3]) * (1 - s.front)) / 2;
  return out;
}

// A rival sends no springs: his body leans on springs of its own, moved by what his speed does.
export function lean(m, s, ax, ay, dt) {
  const r = ride(s), n = dt > .02 ? 2 : 1, h = dt / n;
  for (let i = 0; i < n; i++) {
    m.pv += ((clamp(ax, -34, 26) * r.kp - m.p) * r.om * r.om - 1.05 * r.om * m.pv) * h;
    m.p += m.pv * h;
    m.qv += ((-clamp(ay, -36, 36) * r.kq - m.q) * r.om * r.om - 1.05 * r.om * m.qv) * h;
    m.q += m.qv * h;
  }
}

export const posture = () => ({ P: 0, Q: 0, bp: 0, bq: 0, slope: 0, gap: 0, wheel: [0, 0, 0, 0] });
