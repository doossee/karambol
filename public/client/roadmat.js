import * as THREE from 'three';
import { own, tex } from './assets.js';
import { S } from '../shared/surface.js';

// The skin of the road from barrier to barrier. Everything is drawn in metres from the place on the lap, so lines and joints stay sharp near by
// and melt into their mean far away. Attributes made in road.js: trk = metres along, metres right of the centre line, metres along this edge,
// place of the racing line; lap = braking, painted kerb, bend (+ to the left), drifted sand; dir = heading, coloured lane, hatched run-off.
export const CARS = 12;
// Scattered marks: one place per SLOT metres of every lane, lanes counted from the left barrier. A word is WORD metres long and may reach into the next place.
export const SLOT = 6, COLS = 8, WORD = 7.2;
const AGG = 2.6;

// tone: mean colour of the asphalt, linear. fine: how much smaller its stones are. lane, lanes, mid: width of a lane, lanes per side, half width of a painted middle.
// dash: length and period. gold: the middle line is yellow. patch: difference between paved strips. wear: of the paint.
// crack: metres between cracks across the road, sealed: share of them closed with tar. kerb: two colours of painted stones, one of bare ones.
// dust: colour and amount at the edges, and how far it comes into the lanes. wet: puddles, the higher the rarer, film: damp everywhere. bus: colour of a painted lane, slip: of the bands before a bend.
// stud: colour of the cat's eyes. lamps: strength of the headlights. leaves: two colours of fallen ones and how many lie at the edges.
export const LOOK = {
  samarkand: { tone: [.198, .181, .154], fine: 1, lane: 3.4, lanes: 3, mid: 0, dash: [3, 9], patch: .34, wear: .62, crack: 19, sealed: .35,
    kerb: ['#0f7f8c', '#e9e2d0', '#b9ac94'], dust: ['#b59b74', .70], side: 'brick', leaves: ['#a8742c', '#5f431f', .30] },
  paris: { tone: [.185, .180, .176], fine: 1.5, wet: 1.55, film: .16, lane: 3.3, lanes: 3, mid: 0, dash: [3, 8], patch: .20, wear: .42, crack: 31, sealed: .5,
    kerb: ['#2c4f8f', '#e6e4de', '#8b8a88'], dust: ['#6e6252', .30], side: 'setts', lamps: .3, leaves: ['#9a7b32', '#5b5426', .45] },
  dubai: { tone: [.105, .098, .088], fine: 1.15, lane: 3.7, lanes: 3, mid: 1.1, dash: [3, 12], gold: 1, patch: .14, wear: .30, crack: 90, sealed: 1,
    kerb: ['#e0b21c', '#151515', '#a89f90'], dust: ['#c9a676', .95, -.12], side: 'shoulder', stud: '#ffd27a' },
  tokyo: { tone: [.052, .053, .057], fine: 1.35, lane: 2.97, lanes: 3, mid: 0, dash: [5, 10], patch: .18, wear: .32, crack: 60, sealed: 1,
    kerb: ['#b3231c', '#d8d8d4', '#77797c'], dust: ['#3d3a36', .20], side: 'shoulder', wet: .95, film: .24, slip: [.150, .026, .018], lamps: 1.5, stud: '#dfe9ff' },
  newyork: { tone: [.118, .113, .106], fine: 1, lane: 3.4, lanes: 3, mid: 0, dash: [3, 12], gold: 1, patch: .42, wear: .66, crack: 13, sealed: .7,
    kerb: ['#d6a21e', '#8a867d', '#8a867d'], dust: ['#5a5044', .35], side: 'flags', wet: 1.75, film: .06, bus: [.200, .050, .034],
    leaves: ['#c98a24', '#8a4318', .60] },
  alps: { tone: [.088, .090, .094], fine: 1, lane: 3.5, lanes: 2, mid: 0, dash: [3, 6], patch: .26, wear: .50, crack: 23, sealed: .6,
    kerb: ['#b8241d', '#e4e2dc', '#8c8c8a'], dust: ['#5d5647', .45], side: 'verge', wet: 1.35, film: .20, stud: '#ffffff', leaves: ['#b8691f', '#7c5a22', .40] },
  monument: { tone: [.150, .136, .121], fine: .9, lane: 3.7, lanes: 3, mid: 1.2, dash: [3, 12], gold: 1, patch: .24, wear: .60, crack: 11, sealed: .8,
    kerb: ['#c8571c', '#e2ddd0', '#9a9284'], dust: ['#a5562f', .80], side: 'desert' },
  rio: { tone: [.122, .117, .108], fine: 1, lane: 3.3, lanes: 3, mid: 0, dash: [3, 9], gold: 1, patch: .40, wear: .56, crack: 16, sealed: .45,
    kerb: ['#1c7a43', '#e8c21d', '#a19a8c'], dust: ['#9c8763', .40], side: 'mosaic', wet: 1.5, film: .08, leaves: ['#7d7a2e', '#4a5a22', .22] },
};

const num = v => Number.isInteger(v) ? v + '.' : String(+v.toFixed(5));
const vec = c => {
  const k = Array.isArray(c) ? new THREE.Color(...c) : new THREE.Color(c);
  return `vec3(${num(k.r)},${num(k.g)},${num(k.b)})`;
};

const TOOLS = `
varying vec4 vTrk;
varying vec4 vLap;
varying vec4 vDir;
varying vec3 vW;
uniform sampler2D uAgg, uNoise, uDec, uPut, uWord;
uniform vec4 uCarA[${CARS}];
uniform vec4 uCarB[${CARS}];
uniform int uCars;
vec3 rCol, rBump, rLamp;
float rRough, rWet, rOcc, rBody;
float h2(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p)));
  uint n = q.x * 1597334677u ^ q.y * 3812015801u;
  n = (n ^ (n >> 16u)) * 2654435769u;
  n ^= n >> 13u;
  return float(n >> 8u) / 16777216.;
}
float wave1(float x, float k) {
  float i = floor(x), f = x - i;
  return mix(h2(vec2(i, k)), h2(vec2(i + 1., k)), f * f * (3. - 2. * f));
}
// Share of a pixel f metres wide that a stripe of width w around 0 covers, and the same for a row of stripes: on metres of every metres.
float bar(float x, float w, float f) {
  return clamp((x + w * .5) / f + .5, 0., 1.) - clamp((x - w * .5) / f + .5, 0., 1.);
}
float row(float x, float on, float every, float f) {
  vec2 e = vec2(x - f * .5, x + f * .5) / every;
  vec2 i = floor(e) * on + min((e - floor(e)) * every, vec2(on));
  return clamp((i.y - i.x) / f, 0., 1.);
}
// Asphalt without a visible repeat: two copies of one tile, each is shifted only while the other covers it.
vec3 stones(vec2 p, float k) {
  float i = floor(k), o = mod(i, 2.), a = 2. * floor((i + 1.) * .5), b = 2. * floor(i * .5) + 1.;
  float f = smoothstep(.2, .8, k - i);
  vec3 A = texture(uAgg, p + vec2(h2(vec2(a, 7.)), h2(vec2(a, 8.)))).rgb;
  vec3 B = texture(uAgg, p + vec2(h2(vec2(b, 7.)), h2(vec2(b, 8.)))).rgb;
  return mix(A, B, smoothstep(.3, .7, mix(f, 1. - f, o) + (B.r - A.r) * .6));
}
// Stones laid in rows. q: metres along a row and across the rows, c: size of a stone, j: joint, shift: of the rows, u: how uneven the widths are,
// worn: width of the round edge, f: size of a pixel. Gives 0 joint..1 stone, a number of the stone, the slope of its edge.
vec4 bond(vec2 q, vec2 c, float j, float shift, float u, float worn, vec2 f) {
  float r = floor(q.y / c.y), v = q.y - r * c.y, x = q.x / c.x + shift * h2(vec2(r, 5.)), k = floor(x);
  float lo = k + (h2(vec2(k, r)) - .5) * u, hi = k + 1. + (h2(vec2(k + 1., r)) - .5) * u;
  if (x < lo) {
    k -= 1.;
    hi = lo;
    lo = k + (h2(vec2(k, r)) - .5) * u;
  } else if (x > hi) {
    k += 1.;
    lo = hi;
    hi = k + 1. + (h2(vec2(k + 1., r)) - .5) * u;
  }
  vec2 e = vec2(min(x - lo, hi - x) * c.x, min(v, c.y - v));
  vec2 g = vec2(x - lo < hi - x ? -1. : 1., v < c.y - v ? -1. : 1.);
  vec2 z = 1. - smoothstep(vec2(.18), vec2(.55), f / c);
  z.x *= z.y;
  vec2 F = max(f, vec2(.004));
  vec2 m = mix(1. - j / c, 1. - clamp((e + j * .5) / F + .5, 0., 1.) + clamp((e - j * .5) / F + .5, 0., 1.), z);
  return vec4(m.x * m.y, mix(.5, h2(vec2(k, r + 31.)), z.x), g * (1. - smoothstep(vec2(0.), vec2(worn), e - j * .5)) * z);
}
// Metres inside the cast iron of a mark: the lid of a manhole, a gully, two small covers. The rest of these marks is asphalt.
float iron(int kind, vec2 q) {
  vec2 c = abs(q - .5);
  if (kind == 9)
    return .41 - 3. * length(c);
  if (kind == 10)
    return min(.29 - 3. * c.x, .27 - 3. * c.y);
  return max(.096 - 3. * length(q - vec2(.350, .484)), min(.126 - 3. * abs(q.x - .474), .078 - 3. * abs(q.y - .501)));
}
// Everything known about one point while its layers are laid.
struct Skin {
  vec3 col;
  vec2 slope;   // of the relief: along the lap, outwards
  float rough;
  float grain;  // share of the relief of the stones
  float dry;    // 0 where no water stands
};
`;

// Pavings. p: metres along the lap and across it, f: size of a pixel in both, L: brightness of the stone picture around 1, N0, N1: large and small noise.
const PAVE = {
  setts: `
    vec4 b = bond(p.yx, vec2(.17, .115), .012, 1., .5, .04, f.yx);
    vec3 c = mix(vec3(.135, .138, .148), vec3(.225, .205, .185), b.y * b.y) * (.70 + .60 * fract(b.y * 7.3));
    k.col = mix(vec3(.040, .036, .030), c * mix(1., L, .45), b.x);
    k.slope = b.wz * .8 + (vec2(fract(b.y * 13.1), fract(b.y * 29.7)) - .5) * .18 * b.x;
    k.rough = mix(.95, .46 + .16 * fract(b.y * 5.1), b.x);
    k.grain = .30;`,
  slabs: `
    vec4 b = bond(p.yx, vec2(1.15, .72), .012, 1., .55, .03, f.yx);
    vec3 c = mix(vec3(.255, .205, .145), vec3(.335, .285, .212), b.y) * (.82 + .34 * fract(b.y * 7.3));
    k.col = mix(vec3(.070, .056, .040), c * mix(1., L, .45), b.x);
    k.col *= 1. - .30 * smoothstep(.56, .70, N1.g) * smoothstep(.45, .6, N1.r);
    k.slope = b.wz * .5 + (vec2(fract(b.y * 13.1), fract(b.y * 29.7)) - .5) * .05 * b.x;
    k.rough = mix(.95, .60 + .12 * fract(b.y * 5.1), b.x);
    k.grain = .25;
    // Dark stone along both edges, between the lanes and right across; under the edge runs a channel with iron gratings.
    float inside = HALF - abs(p.y), u = mod(p.x, 21.) - 10.5, across = bar(u, 1.2, f.x), v = abs(p.y) - MID;
    float inlay = bar(v - clamp(floor(v / LANE + .5), 0., LANES - 1.) * LANE, .30, f.y), edge = bar(inside - 1.08, 1., f.y), dark = max(max(edge, inlay), across);
    if (dark > .004) {
      vec4 z = across > .5 ? bond(vec2(p.y, u + .6), vec2(.95, .6), .012, 0., .5, .03, f.yx) : bond(vec2(p.x, inside - .58), vec2(.95, .5), .012, 0., .5, .03, f);
      float strip = step(.5, inlay) * (1. - step(.5, max(edge, across)));
      z.x = mix(z.x, .97, strip);
      k.slope = mix(k.slope, (across > .5 ? z.wz : vec2(z.z, -z.w)) * .4 * (1. - strip), dark);
      vec3 basalt = mix(vec3(.050, .046, .043), vec3(.098, .090, .080), z.y) * mix(1., L, .4) * (.80 + .4 * N1.r);
      k.col = mix(k.col, mix(vec3(.030, .026, .021), basalt, z.x), dark);
      k.rough = mix(k.rough, .52, dark * z.x);
    }
    float drain = bar(inside - .32, .36, f.y), slots = row(p.x, .034, .072, f.x) * bar(inside - .32, .27, f.y);
    vec3 iron = vec3(.105, .088, .074) * (.65 + .7 * N1.g) * (1. - .85 * slots) * (1. - .8 * row(p.x, .014, 1., f.x));
    k.col = mix(k.col, iron, drain);
    k.rough = mix(k.rough, .50, drain);
    k.slope *= 1. - drain;`,
  concrete: `
    vec2 cell = floor(vec2(p.x / 5., p.y / LANE + .5));
    float joint = max(row(p.x, .02, 5., f.x), bar(p.y - (cell.y - .5) * LANE, .016, f.y) + bar(p.y - (cell.y + .5) * LANE, .016, f.y));
    k.col = vec3(.255, .246, .228) * (.78 + .34 * h2(cell + 200.)) * mix(1., L, .28) * (.74 + .52 * N1.r);
    k.col *= 1. - .28 * row(p.y, .012, .05, f.y) * (1. - smoothstep(.004, .02, f.y));
    k.col *= 1. - .8 * min(joint, 1.);
    k.rough = .82;
    k.grain = .30;`,
  flags: `
    vec4 b = bond(p, vec2(1.5), .014, 0., 0., .012, f);
    float gum = step(.965, h2(P * 9.)) * smoothstep(.055, .03, length(fract(P * 9.) - .5) / 9. * 1.6) * (1. - smoothstep(.01, .04, f.y));
    vec3 c = vec3(.262, .250, .228) * (.72 + .46 * b.y) * (.76 + .46 * N1.r);
    k.col = mix(vec3(.048, .045, .040), c * mix(1., L, .30), b.x) * (1. - .6 * gum);
    k.slope = b.zw * .4;
    k.rough = .86;
    k.grain = .30;`,
  brick: `
    vec4 b = bond(p, vec2(.28), .012, 1., 0., .016, f);
    vec3 c = mix(vec3(.290, .190, .108), vec3(.390, .290, .180), b.y) * (.76 + .44 * fract(b.y * 7.3));
    k.col = mix(vec3(.150, .120, .084), c * mix(1., L, .35) * (.80 + .38 * N1.r), b.x);
    k.slope = b.zw * .45 + (vec2(fract(b.y * 13.1), fract(b.y * 29.7)) - .5) * .08 * b.x;
    k.rough = .88;
    k.grain = .30;
    float band = abs(p.y - .62);
    if (band < .22) { // a line of glazed tiles
      vec4 z = bond(vec2(p.x, p.y - .42), vec2(.2), .008, 0., 0., .012, f);
      vec3 blue = mix(vec3(.010, .150, .185), vec3(.012, .070, .190), step(.5, fract(floor(p.x / .2) * .5 + floor((p.y - .42) / .2) * .5)));
      float in0 = clamp((.2 - band) / f.y + .5, 0., 1.);
      k.col = mix(k.col, mix(vec3(.05), blue * (.65 + .7 * z.y), z.x), in0);
      k.rough = mix(k.rough, .32, in0 * z.x);
    }`,
  mosaic: `
    vec4 b = bond(p, vec2(.062, .058), .009, 1., .5, .012, f);
    float u = p.y / 1.06 + .30 * sin(p.x * 2.0944) + .10 * sin(p.x * 4.1888);
    float w = clamp((abs(fract(u * .5) * 2. - 1.) - .5) / max(f.y * 1.6 + f.x * .3, .012) + .5, 0., 1.);
    vec3 c = mix(vec3(.026, .028, .032), vec3(.430, .412, .375), w) * (.74 + .52 * b.y);
    k.col = mix(vec3(.066, .060, .052), c * mix(1., L, .25) * (.78 + .44 * N1.r), b.x);
    k.slope = b.zw * .35 + (vec2(fract(b.y * 13.1), fract(b.y * 29.7)) - .5) * .10 * b.x;
    k.rough = .66;
    k.grain = .25;`,
};

const pavings = names => names.map(n => `
void ${n}(inout Skin k, vec2 p, vec2 f, vec2 P, float L, vec3 N0, vec3 N1) {${PAVE[n]}
}`).join('\n');

// Asphalt that ends without a kerb: a broken edge, gravel, then the land.
const loose = (land, pebble) => `
  if (e > -.5) {
    float rim = .40 + (N1.g - .5) * .9 + (N1.r - .5) * .3;
    float off = smoothstep(-.03, .03, e - rim), wild = smoothstep(-.3, .4, e - 1.6 + (N1.r - .5) * 1.7 + (N0.g - .5) * .8);
    vec3 big = textureGrad(uAgg, P / (AGG * 2.7) + .4, Px / (AGG * 2.7), Py / (AGG * 2.7)).rgb;
    k.col *= 1. - .45 * smoothstep(.18, 0., abs(e - rim + .02));
    k.col = mix(k.col, mix(${vec(pebble)} * (.05 + 3.8 * big.r * big.r), ${land}, wild), off);
    k.slope = mix(k.slope, vec2(0.), off);
    bumps += (big.gb * 2. - 1.) * 1.4 * off * (1. - .5 * wild);
    k.grain = mix(k.grain, .3, off);
    k.rough = mix(k.rough, .96, off);
    k.dry = 1. - off;
    paint *= 1. - off;
    yel *= 1. - off;
  }`;

const kerbed = k => `
  if (e > -.36) {
    vec2 p = vec2(vTrk.z, e);
    float n = floor(p.x), joint = row(p.x, .008, 1., f.x) * min(1., .03 / f.x + .35);
    paint *= step(e, -.36);
    yel *= step(e, -.36);
    if (e < 0.) { // the gutter: a flat channel of cast stones, always dirtier than the road
      vec3 c = vec3(.185, .176, .160) * (.80 + .34 * h2(vec2(n, 3.))) * mix(1., L, .4) * (.62 + .6 * N1.r);
      c *= (1. - .65 * joint) * (1. - .60 * smoothstep(-.14, -.01, e));
      k.col = mix(k.col, c, smoothstep(-.352, -.342, e)) * (1. - .7 * bar(e + .35, .014, f.y));
      k.rough = .84;
      k.grain = .5;
      k.slope *= .3;
    } else if (e < .30) { // kerb stones: joints, worn paint in bends, black smears of tyres on the face
      float top = smoothstep(.018, .034, e), painted = smoothstep(.25, .6, vLap.y);
      vec3 c = ${vec(k.kerb[2])} * (.76 + .38 * h2(vec2(n, 8. + sd))) * mix(1., L, .45) * (.72 + .5 * N1.r);
      vec3 y = mix(${vec(k.kerb[1])}, ${vec(k.kerb[0])}, mod(n, 2.)) * (.70 + .18 * L);
      float worn = smoothstep(.34, .70, N1.g * .70 + N1.b * .30 + .20 * top * smoothstep(.14, .02, e));
      c = mix(c, y, painted * (1. - .8 * worn)) * (1. - .72 * joint);
      c = mix(c, vec3(.022), (1. - top) * smoothstep(.40, .66, N1.b * .7 + N1.g * .35) * .6);
      k = Skin(c, vec2(0.), mix(.80, .60, painted), .45, 0.);
      rOcc *= mix(.60, 1., top);
    } else {
      p.y -= .30;
      ${k.side}(k, p, f, P, L, N0, N1);
      k.col *= (1. - .55 * bar(p.y, .02, f.y)) * (1. - .34 * smoothstep(.42, .72, N1.g * .6 + N0.r * .5));
      k.dry = .5;
    }
  }`;

// Low painted kerbs of a bend where the road has no kerb stones.
const racing = k => `
  if (vLap.y > .02 && e > -1. && e < .5) {
    float on = smoothstep(.25, .45, vLap.y) * bar(e + .27, 1.30, f.y), i = floor(vTrk.z / 1.2), u = fract(vTrk.z / 1.2);
    float worn = smoothstep(.36, .74, N1.g * .62 + N1.b * .40 + .12 * smoothstep(-.4, -.9, e));
    vec3 c = mix(${vec(k.kerb[1])}, ${vec(k.kerb[0])}, mod(i, 2.)) * (.62 + .22 * L);
    c = mix(c, vec3(.045), worn * .70) * (1. - .6 * row(vTrk.z, .03, 1.2, f.x));
    k.col = mix(k.col, c, on);
    k.slope.x += (1. - smoothstep(.04, .22, u)) * -.35 * on * (1. - smoothstep(.1, .4, f.x));
    k.rough = mix(k.rough, .60, on);
    k.grain = mix(k.grain, .5, on);
    k.dry *= 1. - .85 * on;
    paint *= 1. - on;
    yel *= 1. - on;
  }`;

const hard = (k, night) => `
  if (a > WALL)
    k = Skin(${vec(k.dust[0])} * (.6 + .5 * N1.g), vec2(0.), .95, 1., 0.);
  else if (e > -.02) {
    float ribs = row(vTrk.z, .15, .32, f.x) * bar(e - .325, .42, f.y), wall = WALL - a;
    k.col *= ${night ? '.84' : '.90'} * (.84 + .32 * N1.r);
    k.col *= 1. - .60 * ribs;
    k.slope.x += (fract(vTrk.z / .32) < .23 ? .7 : -.7) * ribs * (1. - smoothstep(.05, .16, f.x));
    // Painted run-off outside a bend.
    float hatch = smoothstep(.35, .6, vDir.w) * bar(e - (WALL - HALF) * .5 - .15, WALL - HALF - 1.9, f.y);
    ${k.gold ? 'yel' : 'paint'} = max(${k.gold ? 'yel' : 'paint'}, hatch * row(vTrk.z + e * 1.1, .55, 1.9, f.x + f.y));
    if (wall < .64) { // a concrete channel along the barrier
      vec3 c = vec3(.205, .196, .180)${night ? ' * .50' : ''} * (.76 + .36 * h2(vec2(floor(vTrk.z / 2.), 2.))) * mix(1., L, .35) * (.64 + .6 * N1.r);
      c *= (1. - .7 * row(vTrk.z, .012, 2., f.x)) * (1. - .85 * bar(wall - .30, .05, f.y) * (1. - .25 * row(vTrk.z, .02, .5, f.x)));
      float in0 = clamp((.62 - wall) / f.y + .5, 0., 1.);
      k.col = mix(k.col, c, in0) * (1. - .6 * bar(wall - .62, .014, f.y));
      k.grain = mix(k.grain, .4, in0);
      paint *= 1. - in0;
      yel *= 1. - in0;
    }
  }`;

const land = (size, tint) => `textureGrad(uSide, P / ${num(size)}, Px / ${num(size)}, Py / ${num(size)}).rgb * vec3(${tint})`;
const edge = k => ({
  setts: kerbed, brick: kerbed, flags: kerbed, mosaic: kerbed, shoulder: (q, n) => hard(q, n) + racing(q),
  verge: q => loose(land(2.4, '.44, .52, .26') + ' * (.55 + .9 * N1.g)', [.225, .215, .200]) + racing(q),
  desert: q => loose(land(3.1, '1.75, 1.62, 1.55') + ' * (.65 + .7 * N1.g)', [.270, .150, .095]) + racing(q),
}[k.side]);

// Stretches with another surface, joined from the numbers per node, metres along the lap.
const stretches = tr => {
  const out = [], lay = tr.road.lay;
  for (let i = 0; i < tr.N; i++)
    if (lay[i]) {
      const from = i;
      while (i + 1 < tr.N && lay[i + 1] === lay[from])
        i++;
      out.push([from * tr.ds, (i + 1) * tr.ds, lay[from]]);
    }
  return out;
};

const NAME = { [S.setts]: 'setts', [S.slabs]: 'slabs', [S.concrete]: 'concrete' };
const skin = (k, tr, o) => {
  const { low, night } = o;
  const runs = stretches(tr);
  const laid = runs.map(([a, b, n]) => `
  if (s >= ${num(a)} && s < ${num(b)} && e < ${tr.road.kerb ? '-.36' : '.1'}) {
    ${NAME[n]}(k, T, f, P, L, N0, N1);
    float rim = min(s - ${num(a)}, ${num(b)} - s);
    if (rim < .32) { // a border of long flat stones where the surface changes
      vec4 z = bond(vec2(d, rim), vec2(.9, .3), .012, 0., .4, .02, f.yx);
      k.col = mix(vec3(.05), vec3(.25, .24, .225) * (.75 + .5 * z.y) * mix(1., L, .4), z.x);
    }
    // Seen from afar the single stones are gone, what is left are worn tracks, stains and sunken places.
    k.col *= (${n === S.concrete ? '.73 + .22 * N1.r + .25 * N0.g' : '.48 + .46 * N1.r + .50 * N0.g'} + .10 * h2(floor(T * vec2(.37, .71)) + 9.)) * (1. - .20 * wheels)${n === S.concrete && night ? ' * .44' : ''};
    k.rough = mix(.88, k.rough - .06 * wheels, 1. - smoothstep(.012, .07, f.x));${n === S.concrete ? '' : `
    bare = 0.;`}${n === S.slabs ? `
    pale = 1.;` : ''}
    solid = 0.;
  }`).join('');
  return `${pavings([...new Set([k.side, ...runs.map(r => NAME[r[2]])])].filter(n => PAVE[n]))}
void road() {
  float s = vTrk.x, d = vTrk.y, a = abs(d), e = a - HALF, sd = d < 0. ? -1. : 1.;
  // Slopes are taken here once: inside a branch they are not defined.
  vec2 P = vW.xz, T = vec2(s, d), Tx = dFdx(T), Ty = dFdy(T), Px = dFdx(P), Py = dFdy(P);
  vec2 f = max(vec2(length(vec2(Tx.x, Ty.x)), length(vec2(Tx.y, Ty.y))), vec2(1e-4));
  float dist = length(vW - cameraPosition);
  vec3 N0 = texture(uNoise, P / 67.).rgb, N1 = texture(uNoise, P / 5.3 + .37).rgb;
  vec3 g = ${low ? `texture(uAgg, P * ${num(k.fine)} / AGG).rgb` : `stones(P * ${num(k.fine)} / AGG, N0.r * 9.)`};${low ? '' : `
  if (dist < 16.) {
    vec3 n = textureGrad(uAgg, P * 2.7 / AGG + .2, Px * 2.7 / AGG, Py * 2.7 / AGG).rgb;
    float q = smoothstep(16., 5., dist);
    g.r *= mix(1., .62 + .76 * n.r, q);
    g.gb += (n.gb - .5) * .7 * q;
  }`}
  float L = mix(1., 4. * g.r * g.r, .82), bare = 1., solid = 1., pale = 0., paint = 0., yel = 0.;
  vec2 bumps = vec2(0.);
  Skin k;
  k.slope = vec2(0.);
  k.grain = 1.;
  k.dry = 1.;
  rOcc = 1.;
  // Asphalt: strips laid at different times, polished where wheels run, oil between them.
  float x = a - MID, ln = clamp(floor(x / LANE), 0., 3.), lx = x - (ln + .5) * LANE, inlane = step(ln, LANES - 1.) * step(0., x);
  float along = (s + 26. * sin(s * .0213) + 13. * sin(s * .057)) / 71., sec = floor(along), cut = along - sec;
  float wheels = smoothstep(.40, .10, abs(abs(lx) - .82)) * inlane, sheen = wheels * (.5 + N0.b);
  float tone = 1. + PATCH * (h2(vec2(sec + 3., 2.)) - .5) + PATCH * .8 * (h2(vec2(sec + 3., ln * sd + 20.)) - .5);
  tone += (N0.g - .5) * .42 + (N1.r - .5) * .34;
  tone *= (1. - .10 * sheen) * (1. - .16 * smoothstep(.42, .05, abs(lx)) * inlane * (.4 + N1.b));
  k.col = ${vec(k.tone)} * tone * L;
  k.rough = .90 - .10 * sheen;
  // Joints between the strips and cracks across them, some closed with tar.
  float jd = ${k.mid ? '' : 'x < .5 * LANE ? d + .03 * sin(s * .7) + .02 * sin(s * 2.3) : '}x - floor(x / LANE + .5) * LANE - .21 + .03 * sin(s * .7) + .02 * sin(s * 2.3);
  float seam = bar(min(cut, 1. - cut) * 71., .02, f.x) * step(.45, h2(vec2(sec + step(.5, cut), 5.)));
  float open = step(.35, wave1(s / 19., ln * sd + 40.)), shut = step(.62, wave1(s / 31., ln * sd + 50.));
  float tar = bar(jd + (N1.r - .5) * .03, .055, f.y) * open * shut;
  seam = max(seam, bar(jd, .012, f.y) * open * (1. - shut));${low ? '' : `
  float ci = floor(s / CRACK);
  if (h2(vec2(ci, 60.)) < .8) {
    float at = (ci + .25 + .5 * h2(vec2(ci, 61.))) * CRACK + (wave1(d * .55 + 40., ci + 62.) - .5) * 2.6;
    at += (wave1(d * 2.6 + 90., ci + 63.) - .5) * .42 + (N1.g - .5) * .16;
    float from = (h2(vec2(ci, 64.)) - .75) * 2. * HALF, to = from + HALF * (.7 + 1.6 * h2(vec2(ci, 65.)));
    float in0 = smoothstep(from, from + .4, d) * smoothstep(to, to - .4, d);
    if (h2(vec2(ci, 66.)) < SEALED)
      tar = max(tar, bar(s - at, .055 * (.7 + .6 * N1.r), f.x) * in0);
    else
      seam = max(seam, bar(s - at, .010, f.x) * in0);
  }`}
  k.col = mix(k.col * (1. - .72 * seam), vec3(.018, .018, .019), tar * .86);
  k.rough = mix(k.rough, .76, tar);
  k.grain = 1. - .4 * tar;
${laid}${k.slip ? `
  float grip = smoothstep(.25, .5, vLap.x) * row(s, .45, 1.35, f.x) * step(0., x) * step(ln, LANES - 1.);
  grip *= smoothstep(0., .02 + f.y, .5 * LANE - .22 - abs(lx));
  k.col = mix(k.col, ${vec(k.slip)} * L * (.7 + .6 * N1.r), grip * (1. - .55 * wheels * N1.g));` : ''}${tr.road.spans ? `
  // Steel teeth between two spans of the raised road.
  float gap = s - floor(s / SPAN + .5) * SPAN, comb = bar(gap, .34, f.x) * step(e, WALL - HALF);
  float teeth = row(d + (gap < 0. ? .06 : 0.), .055, .12, f.y);
  k.col = mix(k.col, mix(vec3(.012), vec3(.16, .155, .15) * (.6 + .7 * N1.g), mix(teeth, 1., step(.085, abs(gap)))), comb);
  k.rough = mix(k.rough, .42, comb);
  k.grain *= 1. - .8 * comb;` : ''}${low ? '' : `
  // Scattered marks.
  if (dist < 140.) {
    vec4 m = texelFetch(uPut, ivec2(int(s / SLOT), sd > 0. ? 4 + int(ln) : 3 - int(ln)), 0) * 255.;
    vec2 q = vec2(mod(s, SLOT) - m.g / 255. * 3., x - ln * LANE - m.b / 32. + 3.) / 3.;
    if (m.r > .5 && all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.)))) {
      int kind = int(m.r + .5) - 1;
      vec2 turn = vec2(mod(m.a, 2.) > .5 ? -1. : 1., mod(floor(m.a / 2.), 2.) > .5 ? -1. : 1.);
      q = (q - .5) * turn + .5;
      vec3 z = textureGrad(uDec, (vec2(kind & 3, kind >> 2) + q) * .25, Tx / 12., Ty / 12.).rgb;
      // Without the small spot beside the broken asphalt: like a leaf it made a well-known logo of the patch.
      if (kind == 8 && q.x > .71 && q.y < .37)
        z = vec3(.5);
      bool lid = kind > 8 && kind < 12;
      if (solid > .5 || lid || kind == 15) {
        float v = z.r * 2., fe = lid ? clamp(iron(kind, q) / f.y + .5, 0., 1.) : 0.;
        if (kind == 14)
          k.col = mix(k.col, vec3(.55, .17, .04) * (.6 + .4 * L), clamp((v - 1.) * 1.1, 0., .75));
        else
          k.col = mix(k.col * (kind == 8 ? v * v : v), vec3(.11, .105, .10) * v * v, fe);
        k.slope += (z.gb * 2. - 1.) * turn;
        // Tar shines a little in the snakes and in the seams of the patches, oil less.
        float slick = kind == 2 || kind == 3 || kind == 6 || kind == 7 ? smoothstep(.62, .36, v) : kind == 12 ? .4 * smoothstep(.95, .3, v) : 0.;
        k.rough = mix(mix(k.rough, .76, slick), .46, fe);
        k.grain *= 1. - .85 * fe;
      }
    }
  }`}
  // Rubber: the dark line where the tyres run, and streaks where they brake.
  float rl = d - vTrk.w, rr = (abs(rl) - .8) / .55, rub = exp(-rr * rr) * .55 + exp(-rl * rl / 5.) * .30;
  // On pale stone every pass is seen.
  rub *= (.35 + .65 * max(vLap.x, smoothstep(.2, .8, abs(vLap.z)))) * (.7 + .6 * N1.b) * (1. + 1.4 * pale);${low ? '' : `
  for (int i = 0; i < 3; i++) {
    float n = float(i), q = s / 27. + n * .37, j = floor(q), u = (q - j) * 27.;
    if (h2(vec2(j, 70. + n)) < max(vLap.x, .80 * pale)) {
      float o = vTrk.w + (h2(vec2(j, 73. + n)) - .5) * 6. + (u - 13.) * (h2(vec2(j, 76. + n)) - .5) * .05, l = 6. + 17. * h2(vec2(j, 79. + n));
      rub = max(rub, bar(abs(d - o) - .76, .19, f.y) * smoothstep(2., 4.5, u) * smoothstep(4. + l, 2.5 + l, u) * (.55 + .4 * N1.b + .35 * pale));
    }
  }`}
  k.col *= 1. - .66 * clamp(rub, 0., .9);
  k.rough = mix(k.rough, .66, clamp(rub, 0., 1.) * .6);
  // Lines. Lane borders are counted from the middle outwards.
  float n = floor(x / LANE + .5), dl = x - n * LANE;
  ${k.mid ? `if (a < MID + .2)
    yel = max(bar(a - MID, .16, f.y), row(s + a * 1.4, .34, 6., f.x + f.y * 1.4) * step(a, MID - .22));` : `if (a < .4)
    ${k.gold ? 'yel' : 'paint'} = bar(a - .17, .13, f.y);`}
  if (n > .5)
    paint = max(paint, n < LANES - .5 ? bar(dl, .14, f.y) * row(s + n * 2.3, ${num(k.dash[0])}, ${num(k.dash[1])}, f.x)
      : n < LANES + .5 ? bar(dl, .18, f.y) : 0.);${k.bus ? `
  float bus = smoothstep(.4, .6, vDir.z) * step(1.5, ln) * step(ln, LANES - 1.) * step(0., d);
  paint = max(paint, bus * bar(x - (LANES - 1.) * LANE, .22, f.y));` : ''}
  // Words and arrows.
  if (ln < LANES) {
    vec4 m = texelFetch(uPut, ivec2(int(s / SLOT), COLS + (sd > 0. ? 4 + int(ln) : 3 - int(ln))), 0) * 255.;
    vec2 size = vec2(LANE, WORD), q = vec2(sd > 0. ? x - ln * LANE : (ln + 1.) * LANE - x, s - (floor(s / SLOT) - m.g) * SLOT) / size;
    if (m.r > .5 && q.y < 1.) {
      vec2 at = vec2(mod(m.r - 1., 4.), 3. - floor((m.r - 1.) / 4.));
      float w = textureGrad(uWord, (at + clamp(q, .004, .996)) * .25, Tx.yx / size * .25, Ty.yx / size * .25).r;
      w = clamp((w - .5) / clamp(max(f.y, f.x * .4) * 2.2, .10, 1.) + .5, 0., 1.);
      if (m.b > .5)
        yel = max(yel, w);
      else
        paint = max(paint, w);
    }
  }
  // Start: a chequered line and a box for every car.
  float go = s > LAP * .5 ? s - LAP : s;
  if (go < 3. && go > -90. && e < -.4) {
    float on = bar(go, 2., f.x), side = d > 0. ? 6. : 5., r = clamp(floor((-go / DS - side) / 3. + .5), 0., 5.);
    vec2 u = vec2(go + (side + 3. * r) * DS - 2.75, a - HALF * .4);
    paint = max(paint, on * (.5 - .5 * (2. * row(go, .5, 1., f.x) - 1.) * (2. * row(d + .25, .5, 1., f.y) - 1.)));
    paint = max(paint, max(bar(u.x, .16, f.x) * step(abs(u.y), 1.32), bar(u.x + .62, 1.24, f.x) * bar(abs(u.y) - 1.25, .14, f.y)));
    yel *= 1. - on;
  }
  // Paint goes first where wheels run, then from the tops of the stones.
  float worn = WEAR * (.33 + .30 * N1.r + .30 * N0.g + .24 * wheels + .25 * rub + .3 * (h2(vec2(sec, 11.)) - .5)) + (N1.g - .5) * .42 + (L - 1.) * .22;
  float keep = smoothstep(.70, .42, worn) * (1. - .8 * tar) * bare;
  paint *= keep;
  yel *= keep;${k.bus ? `
  k.col = mix(k.col, ${vec(k.bus)} * L * (.7 + .5 * N1.r), bus * smoothstep(.66, .36, worn) * .92);` : ''}
${edge(k)(k, night)}
  k.col = mix(k.col, vec3(.560, .550, .520) * (.74 + .22 * L) * (.80 + .3 * N1.r), paint);
  k.col = mix(k.col, vec3(.520, .300, .035) * (.74 + .22 * L) * (.80 + .3 * N1.r), yel);
  k.rough = mix(k.rough, .58, max(paint, yel));${k.stud ? `
  // Cat's eyes between the dashes throw the headlights back.
  float eye = step(.5, n) * step(n, LANES + .5) * bar(dl - (n > LANES - .5 ? .24 : 0.), .10, f.y);
  eye *= bar(mod(s + n * 2.3 + ${num((k.dash[1] - k.dash[0]) / 2)}, ${num(k.dash[1])}) - ${num(k.dash[1] / 2)}, .10, f.x * .5);
  k.col = mix(k.col, vec3(.5), eye);
  rLamp = ${vec(k.stud)} * eye * ${o.night ? '5. * smoothstep(90., 10., dist)' : '.35'};` : `
  rLamp = vec3(0.);`}
${k.leaves && !low ? `
  // Fallen leaves drift into the gutter and to the foot of the barrier; far away only their colour is left.
  float heap = max(smoothstep(-1.8, -.2, e) * (e < 0. ? 1. : .35), .7 * smoothstep(1.2, .1, WALL - a)) * step(a, WALL)${tr.road.kerb ? ' * step(.03, abs(e - .02))' : ''};
  heap *= LEAVES * smoothstep(.40, .66, N0.g * .50 + N1.r * .55);
  if (heap > .004) {
    vec2 at = P / .13, c = floor(at);
    float r = h2(c + 400.), far = smoothstep(.012, .045, max(f.y, f.x * .5));
    vec2 o = fract(at) - .5 - (vec2(h2(c + 500.), h2(c + 600.)) - .5) * .4;
    o = vec2(o.x * cos(r * 44.) + o.y * sin(r * 44.), o.y * cos(r * 44.) - o.x * sin(r * 44.));
    float leaf = step(h2(c + 700.), heap) * smoothstep(0., .02 + f.y * 5., .17 * (1. - o.x * o.x / .12) - abs(o.y));
    vec3 tint = mix(${vec(k.leaves[0])}, ${vec(k.leaves[1])}, fract(r * 7.)) * (.6 + .7 * fract(r * 13.));
    k.col = mix(k.col, mix(tint, ${vec(k.leaves[0])} * .6, far), mix(leaf, heap * .35, far));
    k.rough = mix(k.rough, .75, leaf * (1. - far));
  }` : ''}
  // Dust gathers where no wheel runs; sand comes in tongues.
  float calm = smoothstep(-2.6, .4, e) * (1. - .7 * wheels);
  float dust = DUST * smoothstep(.34, .95, calm * .62 + (N0.r - .5) * .9 + (N1.g - .5) * .55 + ${num(k.dust[2] ?? .12)});
  dust = max(dust * .8, smoothstep(0., .42, vLap.w * 1.2 + (N0.b - .5) * 1.6 + (N1.r - .5) * .5 - 1.95 + 1.45 * smoothstep(-4.5, WALL - HALF, e)));
  k.col = mix(k.col, ${vec(k.dust[0])} * (.72 + .16 * L + .2 * N1.r), dust * .88);
  k.rough = mix(k.rough, .95, dust);
  k.grain *= 1. - .45 * dust;
  // The foot of the barrier: less sky, more dirt.
  float foot = WALL - a;
  rOcc *= mix(.50, 1., smoothstep(0., .8, foot));
  k.col *= mix(.62, 1., smoothstep(.02, .45, foot + (N1.r - .5) * .3));
  rWet = 0.;${k.wet ? `
  // Water stands in the gutter and in the wheel tracks first, in long pools; around them the road is dark and damp.
  float level = (texture(uNoise, vec2(s * ${num(Math.round(tr.len / 83) / tr.len)}, d / 27. + .2)).r - .5) * 6. + (N1.r - .5) * 1.3 + (N0.g - .5) * .8;
  level += .55 * wheels + 1.5 * smoothstep(-1.6, -.1, e) * step(e, 0.) - ${num(k.wet)};
  // A pool has no rim: the stones at its edge still stand out of the water.
  float water = smoothstep(-.08, .42 + f.x * .5, level - (g.r - .5) * .9 * (1. - smoothstep(.004, .03, f.y))) * k.dry, damp = smoothstep(-1.7, 0., level);
  k.col *= mix(1., .42, damp * smoothstep(.4, .8, k.rough));
  k.rough = mix(mix(k.rough, k.rough * .60, damp), .05, water);
  k.grain *= 1. - .96 * water;
  k.slope *= 1. - .96 * water;
  rWet = max(water, ${num(k.film || 0)} * (.3 + .7 * damp) * k.dry);` : ''}
  vec2 t = vDir.xy, slope = k.slope * vec2(1., sd);
  bumps += (g.gb * 2. - 1.) * k.grain;
  rBump = vec3(t.x * slope.x - t.y * slope.y + bumps.x, 0., t.y * slope.x + t.x * slope.y + bumps.y);
  rCol = k.col;
  rRough = k.rough;
}`;
};

const TRAFFIC = `
// What the cars do to the road: they hide the sky, press dark tyre patches, shine ahead and glow red behind.
void traffic() {
  rBody = 0.;
  for (int i = 0; i < uCars; i++) {
    vec2 r = vW.xz - uCarA[i].xy;
    if (dot(r, r) > 3000.)
      continue;
    vec4 b = uCarB[i];
    vec2 q = vec2(dot(r, vec2(-uCarA[i].w, uCarA[i].z)), dot(r, uCarA[i].zw)), c = abs(q) - b.yx + .12;
    float gap = max(b.z, 0.), sd = length(max(c, 0.)) + min(max(c.x, c.y), 0.);
    float body = smoothstep(.55 + gap, -.35, sd) * .86 / (1. + 8. * gap * gap);
    vec2 t = abs(abs(q) - vec2(b.y - .14, b.x - .86));
    body = max(body, smoothstep(.24, .05, length(t * vec2(1.35, .75))) * .95 * step(gap, .08));
    rBody = max(rBody, body);
    LIGHTS
  }
}`;
const LIGHTS = `
    float ahead = q.y - b.x, back = -ahead - 2. * b.x, stop = mod(b.w, 2.), rush = step(1.5, b.w);
    if (ahead > 0.) {
      float w = .75 + ahead * .27;
      vec2 u = vec2(abs(q.x) - .62, ahead);
      rLamp += vec3(1., .92, .78) * exp(-u.x * u.x / (w * w)) * smoothstep(0., 3., ahead) * exp(-ahead / 19.) * HEAD;
    }
    if (back > -.6) {
      float far = max(back, 0.), past = smoothstep(-.6, .7, back);
      rLamp += vec3(1., .035, .012) * (TAIL + STOP * stop) * past * exp(-(far * .85 + q.x * q.x * .30));
      rLamp += vec3(1., .42, .13) * RUSH * rush * past * exp(-(abs(back - .7) * 1.1 + q.x * q.x * .55));
    }`;

// o: low quality, night, envMapIntensity, put and words: pictures made in road.js.
export function roadMaterial(tr, id, o) {
  const k = LOOK[id], low = o.low;
  const u = {
    uAgg: { value: flat(tex('road', 'agg'), 8) },
    uNoise: { value: flat(tex('road', 'noise'), 1) },
    uDec: { value: flat(tex('road', 'decals'), 8) },
    uPut: { value: o.put },
    uWord: { value: o.words },
    uSide: { value: k.side === 'verge' ? tex('grass', 'c') : k.side === 'desert' ? tex('redsoil', 'c') : null },
    uCarA: { value: Array.from({ length: CARS }, () => new THREE.Vector4()) },
    uCarB: { value: Array.from({ length: CARS }, () => new THREE.Vector4()) },
    uCars: { value: 0 },
  };
  const consts = {
    HALF: tr.half, WALL: tr.wall, LAP: tr.len, DS: tr.ds, SPAN: tr.road.spans ? tr.len / tr.road.spans : 0, AGG, SLOT, WORD,
    LANE: k.lane, LANES: k.lanes, MID: k.mid, PATCH: k.patch, WEAR: k.wear, CRACK: k.crack, SEALED: k.sealed, DUST: k.dust[1], LEAVES: k.leaves?.[2] || 0,
  };
  const defines = Object.entries(consts).map(([n, v]) => `#define ${n} ${num(v)}`).join('\n');
  const head = `${defines}\n#define COLS ${COLS}\n${u.uSide.value ? 'uniform sampler2D uSide;\n' : ''}`;
  // Lights of the cars, strong on a dark street only.
  const beams = { HEAD: k.lamps || 0, TAIL: (k.lamps || 0) * .12, STOP: o.night ? .85 : .22, RUSH: o.night ? 1.5 : .7 };
  const traffic = TRAFFIC.replace('LIGHTS', LIGHTS.replace(/HEAD|TAIL|STOP|RUSH/g, n => num(beams[n])));
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: o.envMapIntensity });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    const put = (at, code, instead) => s.fragmentShader = s.fragmentShader.replace(`#include <${at}>`, instead ? code : `#include <${at}>\n${code}`);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 trk;
attribute vec4 lap;
attribute vec4 dir;
varying vec4 vTrk;
varying vec4 vLap;
varying vec4 vDir;
varying vec3 vW;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vTrk = trk;
vLap = lap;
vDir = dir;
vW = position;`);
    put('common', head + TOOLS + skin(k, tr, o) + (low ? '' : traffic));
    put('map_fragment', `road();
diffuseColor.rgb = rCol;${low ? '' : '\ntraffic();'}`, true);
    put('roughnessmap_fragment', 'roughnessFactor = rRough;');
    put('normal_fragment_maps', `normal = normalize(normal + (viewMatrix * vec4(rBump, 0.)).xyz);
vec3 nx = dFdx(normal), ny = dFdy(normal);
roughnessFactor = sqrt(min(1., roughnessFactor * roughnessFactor + min(.5 * (dot(nx, nx) + dot(ny, ny)), .18)));`);
    put('aomap_fragment', `reflectedLight.indirectDiffuse *= rOcc${low ? '' : ' * (1. - rBody)'};
reflectedLight.indirectSpecular *= rOcc${low ? '' : ' * (1. - rBody)'}${o.night ? low ? ' * .14' : ' * .30' : ''};${low ? '' : `
reflectedLight.directDiffuse *= 1. - .5 * rBody;
reflectedLight.directSpecular *= 1. - .5 * rBody;`}
reflectedLight.directDiffuse += rCol * rLamp;`);
    if (!low)
      put('dithering_fragment', 'gl_FragColor.a = 1. - rWet * .95;');
  };
  m.customProgramCacheKey = () => `road ${id} ${low ? 1 : 0}`;
  m.userData.uniforms = u;
  m.userData.wet = !o.low && !!k.wet;
  return m;
}

const flat = (t, sharp) => {
  t.anisotropy = sharp;
  t.colorSpace = THREE.NoColorSpace;
  return t;
};

// Words and arrows of one track, white on black; soft edges, so that the shader can cut them sharp at any distance.
export function words(list) {
  const n = 256, c = document.createElement('canvas');
  c.width = c.height = 4 * n;
  const x = c.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, 4 * n, 4 * n);
  x.fillStyle = x.strokeStyle = '#fff';
  x.shadowColor = '#fff';
  x.shadowBlur = 5;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const px = n / 3.4, py = n / WORD; // pixels per metre across and along
  const poly = p => {
    x.beginPath();
    p.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a * px, -b * py));
    x.fill();
  };
  const SHAPE = {
    up: () => poly([[-.08, .9], [-.08, 4.2], [-.38, 4.2], [0, 6.2], [.38, 4.2], [.08, 4.2], [.08, .9]]),
    upright: () => {
      SHAPE.up();
      poly([[.08, 1.9], [.08, 2.5], [.72, 3.5], [.72, 4.1], [1.12, 3.35], [.72, 2.5], [.72, 3.0]]);
    },
    right: () => poly([[-.38, .9], [-.38, 3.6], [-.1, 4.5], [.42, 4.5], [.42, 5.3], [1.05, 4.15], [.42, 3.0], [.42, 3.9], [.05, 3.9], [-.22, 3.3], [-.22, .9]]),
    left: () => poly([[.38, .9], [.38, 3.6], [.1, 4.5], [-.42, 4.5], [-.42, 5.3], [-1.05, 4.15], [-.42, 3.0], [-.42, 3.9], [-.05, 3.9], [.22, 3.3], [.22, .9]]),
    chevron: () => {
      for (const b of [.6, 2.9, 5.2])
        poly([[-1.35, b], [0, b + 1.1], [1.35, b], [1.35, b + .75], [0, b + 1.85], [-1.35, b + .75]]);
    },
    diamond: () => {
      x.lineWidth = 11;
      x.beginPath();
      [[0, .8], [.7, 3.6], [0, 6.4], [-.7, 3.6]].forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a * px, -b * py));
      x.closePath();
      x.stroke();
    },
  };
  list.forEach((t, i) => {
    x.save();
    x.beginPath();
    x.rect(i % 4 * n, Math.floor(i / 4) * n, n, n);
    x.clip();
    x.translate((i % 4 + .5) * n, (Math.floor(i / 4) + 1) * n);
    if (SHAPE[t])
      SHAPE[t]();
    else {
      const rows = t.split(' '), tall = Math.min(3.6, 6.4 / rows.length - .5);
      x.font = '800 200px "Sofia Sans Extra Condensed", sans-serif';
      rows.forEach((w, r) => {
        const m = x.measureText(w).width, wide = Math.min(2.75, .82 * w.length);
        x.save();
        // The first word is the first one a driver reaches.
        x.translate(0, -(.5 + tall / 2 + r * (tall + .5)) * py);
        x.scale(wide * px / m, tall * py / 138);
        x.fillText(w, 0, 6);
        x.restore();
      });
    }
    x.restore();
  });
  const t = own(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}
