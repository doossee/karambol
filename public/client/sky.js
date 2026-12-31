import * as THREE from 'three';

// Sky, sunlight, reflections and haze come from one model of the air, so they always agree. While a track loads, the light that reaches
// the eye is summed up along rays for a small table (azimuth from the sun, elevation); clouds lie on top as pictures of art/clouds.mjs,
// which hold only how much sunlight and sky light they return and how much they hide.
const GROUND = 6360, TOP = 6460;
const RAYLEIGH = [5.802e-3, 13.558e-3, 33.1e-3];
const OZONE = [.650e-3, 1.881e-3, .085e-3];
const MIE = 3.996e-3, MIE_LOST = 4.44e-3;
const W = 48, H = 56, LOW = 4;
const CLOUD_HEIGHT = 2.5;
const rad = Math.PI / 180;
const lum = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
const mix = (a, b, t) => a + (b - a) * t;

// The air as a table over height: per level what it scatters like a gas, like dust, and what it takes away, for three colours.
// Everything here runs a hundred thousand times while a track loads, so it works on flat arrays and makes no objects.
const LEVELS = 256, HEIGHTS = 24, ANGLES = 240;
class Air {
  constructor({ haze, dust }) {
    const t = this.levels = new Float64Array(LEVELS * 9);
    for (let i = 0; i < LEVELS; i++) {
      const h = (i / (LEVELS - 1)) ** 2 * (TOP - GROUND);
      const r = Math.exp(-h / 8), m = Math.exp(-h / 1.2) * haze, o = Math.max(0, 1 - Math.abs(h - 25) / 15);
      for (let c = 0; c < 3; c++) {
        t[i * 9 + c] = RAYLEIGH[c] * r;
        t[i * 9 + 3 + c] = MIE * m * dust[c];
        t[i * 9 + 6 + c] = RAYLEIGH[c] * r + MIE_LOST * m * mix(1.35, 1, dust[c]) + OZONE[c] * o;
      }
    }
    this.sun = new Float64Array(HEIGHTS * ANGLES * 3).fill(-1);
    this.out = new Float64Array(3);
  }
  level(h) { return Math.min(LEVELS - 1, Math.round(Math.sqrt(Math.max(0, h) / (TOP - GROUND)) * (LEVELS - 1))) * 9; }
  // Share of light left on the way from height h to space; mu: sine of the elevation there. Nothing gets through the ground.
  through(h, mu) {
    const r = GROUND + h, b = r * mu, q = r * r * (mu * mu - 1), N = 24, s = [0, 0, 0];
    if (mu < 0 && q + GROUND * GROUND > 0)
      return s;
    const end = -b + Math.sqrt(q + TOP * TOP);
    for (let i = 0; i < N; i++) {
      const dt = (2 * i + 1) / (N * N) * end, t = (i * i + i + .5) / (N * N) * end;
      const k = this.level(Math.sqrt(r * r + t * t + 2 * b * t) - GROUND);
      for (let c = 0; c < 3; c++)
        s[c] += this.levels[k + 6 + c] * dt;
    }
    return s.map(v => Math.exp(-v));
  }
  // Index into this.sun: the same for places the rays pass, each worked out once.
  sunAt(h, mu) {
    const i = Math.min(HEIGHTS - 1, Math.round(Math.cbrt(Math.max(0, h) / 100) * (HEIGHTS - 1)));
    const j = Math.min(ANGLES - 1, Math.round((mu + 1) / 2 * (ANGLES - 1))), k = (i * ANGLES + j) * 3;
    if (this.sun[k] < 0)
      this.sun.set(this.through((i / (HEIGHTS - 1)) ** 3 * 100, j / (ANGLES - 1) * 2 - 1), k);
    return k;
  }
  // Sums up light along a ray from height h0 into this.out. phaseR, phaseM: share of sunlight turned into the ray; more: light that was
  // scattered before, or null while that is being worked out: then the shares passed on (this.again) are summed too.
  ray(h0, x, y, z, sx, sy, N, phaseR, phaseM, more) {
    const r = GROUND + h0, q = r * r * (y * y - 1), hit = q + GROUND * GROUND;
    const end = y < 0 && hit > 0 ? -r * y - Math.sqrt(hit) : -r * y + Math.sqrt(q + TOP * TOP);
    const out = this.out.fill(0), T = this.levels, steps = more ? more.length / 3 - 1 : 0;
    let l0 = 1, l1 = 1, l2 = 1;
    this.again = this.again ? this.again.fill(0) : new Float64Array(3);
    for (let i = 0; i < N; i++) {
      const dt = (2 * i + 1) / (N * N) * end, t = (i * i + i + .5) / (N * N) * end;
      const X = x * t, Y = r + y * t, Z = z * t, l = Math.sqrt(X * X + Y * Y + Z * Z), h = l - GROUND;
      const k = this.level(h), s = this.sunAt(h, (X * sx + Y * sy) / l);
      const m = Math.min(steps, Math.round(Math.sqrt(Math.max(0, h) / 60) * steps)) * 3;
      const a0 = Math.exp(-T[k + 6] * dt / 2), a1 = Math.exp(-T[k + 7] * dt / 2), a2 = Math.exp(-T[k + 8] * dt / 2);
      l0 *= a0;
      l1 *= a1;
      l2 *= a2;
      for (let c = 0; c < 3; c++) {
        const left = (c ? c === 1 ? l1 : l2 : l0) * dt, R = T[k + c], M = T[k + 3 + c];
        out[c] += left * (this.sun[s + c] * (R * phaseR + M * phaseM) + (more ? more[m + c] * (R + M) : 0));
        this.again[c] += left * (R + M);
      }
      l0 *= a0;
      l1 *= a1;
      l2 *= a2;
    }
    return out;
  }
  // Light that was scattered more than once, taken as equal from all sides, for some heights (after Hillaire 2020).
  bounced(sx, sy) {
    const HN = 24, N = 40, list = new Float64Array(HN * 3), flat = 1 / (4 * Math.PI);
    for (let i = 0; i < HN; i++) {
      const light = [0, 0, 0], again = [0, 0, 0];
      for (let n = 0; n < N; n++) {
        const y = 1 - (n + .5) / N * 2, a = n * 2.399963, s = Math.sqrt(1 - y * y), h = (i / (HN - 1)) ** 2 * 60 + .05;
        const o = this.ray(h, Math.cos(a) * s, y, Math.sin(a) * s, sx, sy, 12, flat, flat, null);
        for (let c = 0; c < 3; c++) {
          light[c] += o[c] / N;
          again[c] += this.again[c] / N;
        }
      }
      for (let c = 0; c < 3; c++)
        list[i * 3 + c] = light[c] / (1 - Math.min(.95, again[c]));
    }
    return list;
  }
}

// Radiance of the sky for a sunlight of 1 above the air: sky(azimuth from the sun, elevation), radians.
function daySky(look, el) {
  const air = new Air(look), sx = Math.cos(el), sy = Math.sin(el), more = air.bounced(sx, sy), g = .78;
  return {
    sun: air.through(.05, sy), high: air.through(CLOUD_HEIGHT, sy),
    sky(az, e) {
      const x = Math.cos(az) * Math.cos(e), y = Math.sin(e), mu = x * sx + y * sy;
      const phaseR = 3 / (16 * Math.PI) * (1 + mu * mu);
      const phaseM = 3 / (8 * Math.PI) * (1 - g * g) * (1 + mu * mu) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5));
      return [...air.ray(.05, x, y, Math.sin(az) * Math.cos(e), sx, sy, 26, phaseR, phaseM, more)];
    },
  };
}

const VERTEX = `
varying vec3 d;
void main() {
  d = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  gl_Position.z = gl_Position.w * .999999;
}`;
const FRAGMENT = `
varying vec3 d;
uniform sampler2D tSky, tClouds;
uniform vec3 sunDir, sunOnClouds, skyOnClouds, disc, floor_;
// The packed picture has square steps where it is dark and even; there a softer copy takes its place.
float cloud(vec2 p, float k) {
  vec2 at = vec2(p.x, (clamp(p.y, .006, .994) + k) / 3.);
  float fine = textureLod(tClouds, at, 0.).r, soft = textureLod(tClouds, at, 3.6).r;
  return mix(soft, fine, smoothstep(.015, .06, abs(fine - soft)));
}
void main() {
  vec3 q = normalize(d);
  vec2 flat_ = normalize(q.xz + 1e-6), s = normalize(sunDir.xz);
  float el = asin(clamp(q.y, -1., 1.)), side = atan(flat_.y * s.x - flat_.x * s.y, dot(flat_, s));
  vec3 c = texture2D(tSky, vec2(sqrt(abs(side) / PI), sqrt(clamp((degrees(el) + ${LOW}.) / ${90 + LOW}., 0., 1.)))).rgb;
  vec2 p = vec2(side / (2. * PI) + .5, sqrt(max(el, 0.) / (.5 * PI)));
  vec3 k = vec3(cloud(p, 0.), cloud(p, 1.), cloud(p, 2.)) * smoothstep(0., .02, el);
  float open = 1. - k.b, to = dot(q, sunDir);
  c = c * open + pow(k.r, 2.4) * 8. * sunOnClouds + k.g * skyOnClouds;
  // The disc burns out, and the air around it glows more than the table can hold.
  float away = degrees(acos(clamp(to, -1., 1.))), clear = open * open;
  float round_ = exp(-away * 1.1) * .030 + exp(-away * .30) * .0075 + exp(-away * .085) * .0014;
  c += disc * (smoothstep(.62, .30, away) * clear * open + round_ * (.35 + .65 * clear));
  gl_FragColor = vec4(mix(c, floor_, floor_.r > 0. ? smoothstep(0., -.02, q.y) : 0.), 1.);
}`;

// clouds: picture of the clouds. Returns what the scene needs; env() draws the picture that lights and mirrors everything.
// sheets: radiance of white sheets that face up, sideways and down, for effects that have no shading of their own.
export function makeSky(look, clouds) {
  const [side, height] = look.sun.map(v => v * rad), el = height;
  const dir = new THREE.Vector3(Math.cos(side) * Math.cos(el), Math.sin(el), Math.sin(side) * Math.cos(el));
  const data = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat, horizon = [], n = look.night;
  const sum = [0, 0, 0], round = [0, 0, 0];
  let day, power;
  if (n)
    day = { sun: [1, 1, 1], high: [1, 1, 1], sky: (az, e) => {
      const to = Math.acos(Math.min(1, Math.cos(az) * Math.cos(e) * Math.cos(el) + Math.sin(e) * Math.sin(el)));
      const town = Math.exp(-Math.max(0, e) * n.fall) * (1 + .35 * Math.sin(az * 2 + .6)), moon = n.moon * .012 * Math.exp(-to * 9);
      return n.top.map((v, c) => v + n.glow[c] * town + moon);
    } };
  else
    day = daySky(look, el);
  const strong = c => {
    const l = lum(c), top = Math.max(...c);
    return c.map(v => mix(v, top, look.white) * l / lum(c.map(q => mix(q, top, look.white))));
  };
  const tint = look.tint || [1, 1, 1], sun = strong(day.sun).map((v, c) => v * tint[c]);
  power = look.power / lum(sun);
  const gain = n ? 1 : power * look.sky;
  // White dust takes the blue out of the sky and brightens it, most of all low over the ground.
  const { pale = 0, dust } = look, calm = (c, e) => {
    const l = lum(c) * (1 + pale * (.3 + 1.3 * Math.exp(-Math.max(0, e) * 4)));
    return c.map((v, q) => mix(v, l * mix(1, dust[q], .5), pale) * gain);
  };
  for (let j = 0; j < H; j++) {
    const e = ((j + .5) / H) ** 2 * (90 + LOW) * rad - LOW * rad;
    for (let i = 0; i < W; i++) {
      const az = ((i + .5) / W) ** 2 * Math.PI, c = calm(day.sky(az, Math.max(e, .1 * rad)), e), k = (j * W + i) * 4;
      data.set([...c.map(v => half(Math.min(v, 900))), half(1)], k);
      if (e > 0) {
        const area = Math.cos(e) * 2 * ((j + .5) / H) / H * (90 + LOW) * rad * 2 * (2 * ((i + .5) / W) / W) * Math.PI;
        for (let q = 0; q < 3; q++) {
          sum[q] += Math.min(c[q], 40) * Math.sin(e) * area;
          round[q] += Math.min(c[q], 40) * Math.cos(e) * area;
        }
      }
      if (e > .4 * rad && e < 3.2 * rad)
        (horizon[i] ||= [az, [0, 0, 0], 0]) && horizon[i][1].forEach((v, q) => horizon[i][1][q] = v + c[q]) || horizon[i][2]++;
    }
  }
  const table = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  table.minFilter = table.magFilter = THREE.LinearFilter;
  table.needsUpdate = true;
  const picture = new THREE.Texture(clouds);
  picture.format = THREE.RedFormat;
  picture.wrapS = THREE.RepeatWrapping;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.needsUpdate = true;
  const light = sun.map(v => v * power), above = strong(day.high).map((v, c) => v * tint[c] * power);
  const under = sum.map((v, c) => v / Math.PI + (n ? n.glow[c] * .8 : (light[c] * Math.sin(el) + v) / Math.PI * (look.below ?? .12)));
  const ground = sum.map((v, c) => (v + light[c] * Math.sin(el) * .5) / Math.PI * .17);
  // Half of what a wall sees is sky, the other half ground; the weights of the upper half add up to pi * pi / 2.
  const aside = round.map((v, c) => v / (Math.PI * Math.PI) + ground[c] / 2);
  const vec = c => new THREE.Vector3(...c);
  const uniforms = {
    tSky: { value: table }, tClouds: { value: picture }, sunDir: { value: dir },
    sunOnClouds: { value: vec(above.map(v => v / Math.PI)) }, skyOnClouds: { value: vec(under) },
    disc: { value: vec(light.map(v => v * (n ? 60 : 90))) }, floor_: { value: new THREE.Vector3() },
  };
  const fragmentShader = '#include <common>\n' + FRAGMENT;
  const plain = { side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: VERTEX, fragmentShader };
  const material = u => new THREE.ShaderMaterial({ ...plain, uniforms: u });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), material(uniforms));
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return {
    mesh, dir, sun: new THREE.Color(...light.map(v => v / look.power)), haze: hazeOf(horizon),
    sheets: [sum.map(v => v / Math.PI), aside, ground].map(c => new THREE.Color(...c)),
    env(renderer) {
      const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene();
      const m = material({ ...uniforms, disc: { value: new THREE.Vector3() }, floor_: { value: vec(ground) } });
      s.add(new THREE.Mesh(mesh.geometry, m));
      const rt = pm.fromScene(s, 0, 1, 200);
      pm.dispose();
      m.dispose();
      return rt;
    },
    dispose() {
      table.dispose();
      picture.dispose();
    },
  };
}

// Colour of the far air as base + glow * cos(angle to the sun) ^ narrow, fitted to the sky just above the horizon.
function hazeOf(horizon) {
  const list = horizon.map(([az, c, n]) => [Math.max(0, Math.cos(az)), c.map(v => v / n), Math.max(.002, az)]);
  let best = null;
  for (const narrow of [1, 1.5, 2, 3, 4, 6, 8, 12]) {
    const fit = [0, 1, 2].map(q => {
      let a = 0, b = 0, c = 0, d = 0, e = 0;
      for (const [k, col, w0] of list) {
        const w = Math.sqrt(w0), x = Math.pow(k, narrow), y = Math.min(col[q], 6);
        a += w;
        b += w * x;
        c += w * x * x;
        d += w * y;
        e += w * x * y;
      }
      const s = Math.max(0, (e * a - b * d) / (c * a - b * b));
      return [(d - s * b) / a, s];
    });
    const miss = list.reduce((s, [k, col]) => s + Math.abs(Math.min(col[1], 6) - fit[1][0] - fit[1][1] * Math.pow(k, narrow)), 0);
    if (!best || miss < best.miss)
      best = { miss, narrow, base: fit.map(f => f[0]), glow: fit.map(f => f[1]) };
  }
  return best;
}
