// Draws the clouds of all places into pictures: node art/clouds.mjs [place ...] (needs playwright-core, path in PW, and Chrome).
// Each picture holds three grey ones, bottom to top: light of the sun in the cloud (power 1/2.4, 1 = eight times a white sheet), light of
// the sky, and how much the cloud hides. Each is the upper half of the sky: u = azimuth with the sun in the middle, v = root of the
// elevation / 90 degrees. Grey, because colour pictures lose the sharpness of two of their three channels.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PW);

// sun: elevation, degrees. cover, fine, tall: amount, raggedness and height of the low clouds; flat: 1 = layers, 0 = towers; size: metres of one
// cloud; low: height of their floor; thick: how much a metre of them hides; thin, streak, soft: amount, stretch and softness of the high veils; seed.
const PLACES = {
  samarkand: { sun: 11, cover: .30, fine: .60, tall: 620, flat: .8, size: 4200, low: 2700, thick: .030, thin: .75, streak: 5, seed: 3 },
  paris: { sun: 3, cover: .50, fine: .52, tall: 1300, flat: .6, size: 5600, low: 1300, thick: .030, thin: .55, streak: 3, seed: 11 },
  dubai: { sun: 31, cover: .02, fine: .6, tall: 400, flat: 1, size: 4000, low: 3400, thick: .02, thin: .70, streak: 7, seed: 5 },
  tokyo: { sun: 35, cover: .44, fine: .5, tall: 900, flat: .8, size: 4600, low: 900, thick: .030, thin: .2, streak: 3, seed: 23 },
  newyork: { sun: 14, cover: .38, fine: .55, tall: 1100, flat: .5, size: 4600, low: 1500, thick: .036, thin: .6, streak: 4, seed: 31 },
  alps: { sun: 30, cover: .40, fine: .52, tall: 2100, flat: .25, size: 5200, low: 1900, thick: .040, thin: .35, streak: 3, seed: 8 },
  monument: { sun: 13, cover: .32, fine: .56, tall: 2200, flat: .3, size: 6400, low: 2300, thick: .036, thin: .7, streak: 2.6, soft: 1, seed: 17 },
  rio: { sun: 48, cover: .36, fine: .54, tall: 2600, flat: .1, size: 4600, low: 1000, thick: .046, thin: .4, streak: 3, seed: 41 },
};
const NOISE = `#version 300 es
precision highp float;
out vec4 o;
uniform float z, N;
vec3 h3(vec3 p, float m) {
  uvec3 q = uvec3(ivec3(mod(p, m)));
  q = q * 1664525u + 1013904223u;
  q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y;
  q ^= q >> 16u;
  q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y;
  return vec3(q & 0xffffu) / 65535.;
}
float worley(vec3 p, float m) {
  p *= m;
  vec3 i = floor(p), f = fract(p);
  float d = 1.;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int k = -1; k < 2; k++) {
    vec3 c = vec3(x, y, k), r = c + h3(i + c + m, m) - f;
    d = min(d, dot(r, r));
  }
  return 1. - sqrt(d);
}
float perlin(vec3 p, float m) {
  p *= m;
  vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  float v[8];
  for (int k = 0; k < 8; k++) {
    vec3 c = vec3(k & 1, (k >> 1) & 1, k >> 2);
    v[k] = dot(h3(i + c, m) * 2. - 1., f - c);
  }
  return mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z);
}
void main() {
  vec3 p = vec3(gl_FragCoord.xy, z + .5) / N;
  float n = 0., a = 1.;
  for (float m = 4.; m < 40.; m *= 2.) { n += perlin(p, m) * a; a *= .55; }
  n = clamp(n * .75 + .5, 0., 1.);
  float w4 = worley(p, 4.), w8 = worley(p, 8.), w16 = worley(p, 16.), w32 = worley(p, 32.), w = w4 * .625 + w8 * .25 + w16 * .125;
  o = vec4(n, w, w8 * .625 + w16 * .25 + w32 * .125, w16 * .6 + w32 * .4);
}`;

const CLOUDS = `#version 300 es
precision highp float;
precision highp sampler3D;
out vec4 o;
uniform sampler3D noise;
uniform vec2 size;
uniform float sun, cover, fine, tall, flatness, wide, low, thin, streak, soft, seed, turn, thick;
const float R = 6360000., PI = 3.14159265;
float remap(float v, float a, float b) { return clamp((v - a) / (b - a), 0., 1.); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
vec4 at(vec3 p, float s) { return texture(noise, p / s + seed * vec3(.173, .0, .319)); }
// p: metres from the eye; y already follows the round earth.
float density(vec3 p, bool full) {
  float h = (p.y - low) / tall;
  if (h < 0. || h > 1.) return 0.;
  float w = textureLod(noise, vec3(p.xz / (wide * 9.), seed * .37), 0.).x * .62 + textureLod(noise, vec3(p.zx / (wide * 4.1), seed * .71), 0.).y * .38;
  // The sky opens around the sun: its light on the ground must have a way through.
  float gap = smoothstep(.930, .996, dot(normalize(p), vec3(cos(sun), sin(sun), 0.)));
  float c = clamp(cover * 1.25 + (w - .5) * 1.5 - gap * .45, 0., 1.);
  float profile = mix(smoothstep(0., .10, h) * smoothstep(1., .22 + .5 * c, h) , smoothstep(0., .18, h) * smoothstep(1., .55, h), flatness);
  vec4 n = at(p * vec3(1., 1. + flatness, 1.), wide * 1.0);
  float base = remap(n.x, -(1. - n.y) * .85, 1.) * .72 + n.y * .30;
  float d = remap(base * profile, 1. - c * .82, 1.) * (.4 + .6 * c);
  if (d <= 0. || !full) return d;
  vec3 q = p + (at(p, wide * .31).xyz - .5) * 260.;
  vec4 e = at(q, wide * .17);
  float bite = mix(e.z, 1. - e.z, clamp(h * 5., 0., 1.)) * .65 + (1. - at(q, wide * .047).z) * .35;
  bite = bite * .8 + (1. - at(q, wide * .0142).w) * .34;
  return remap(d, bite * fine * (1. - d * .5), 1.);
}
float hg(float c, float g) { return (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5); }
vec3 shell(vec3 dir, float t) { vec3 p = dir * t; p.y += (p.x * p.x + p.z * p.z) / (2. * R); return p; }
float reach(float el, float h) { float s = sin(el); return sqrt(R * R * s * s + 2. * R * h + h * h) - R * s; }
// Mean .5; waves shorter than a pixel are left out. foot: length of a pixel in units of p.
float fbm(vec2 p, float foot) {
  float s = 0., a = .5, wave = .25;
  for (int i = 0; i < 7; i++) {
    s += a * (textureLod(noise, vec3(p, seed * .11 + float(i) * .137), 0.).x - .5) * smoothstep(foot * 1.5, foot * 5., wave);
    p = mat2(.8, -.6, .6, .8) * p * 2.03 + 7.1;
    wave /= 2.03;
    a *= .58;
  }
  return .5 + s * 1.5;
}
void main() {
  vec2 v = gl_FragCoord.xy / size;
  float el = v.y * v.y * PI * .5 + 1e-4, az = (v.x - .5) * 2. * PI;
  vec3 dir = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el)), L = vec3(cos(sun), sin(sun), 0.);
  float mu = dot(dir, L), t0 = reach(el, low), t1 = min(reach(el, low + tall), t0 + 26000.);
  vec3 sum = vec3(0.);
  float T = 1.;
  // High veils of ice, combed by the wind.
  if (thin > 0.) {
    float far = reach(el, 8200.), foot = far * (PI * v.y / size.y) / max(sin(el), .02) / 30000.;
    vec3 p = shell(dir, far);
    float turn = .5 + seed;
    vec2 wind = vec2(cos(turn), sin(turn)), q = p.xz / 30000.;
    q += (vec2(fbm(q * .6, foot), fbm(q * .6 + 3., foot)) - .5) * .5;
    float a = 0.;
    for (int k = -6; k <= 6; k++)
      a += fbm((q + wind * float(k) * .012 * streak) * vec2(1.6), foot * 1.6) * (1. - abs(float(k)) / 7.) / 7.;
    float patches = smoothstep(.42, .72, fbm(q * .42 + 9., foot)), c = pow(smoothstep(.44 - .07 * soft, .74 + .16 * soft, a), 1.4 - .2 * soft) * patches * thin;
    c *= .75 + .5 * (fbm(q * 5., foot * 5.) - .5);
    c = clamp(mix(c, .22 * thin, smoothstep(.16, .02, el)), 0., 1.);
    T = 1. - c;
    sum = vec3(c * (hg(mu, .72) * .30 + .50), c * .85, 0.);
  }
  vec3 back = sum;
  float hidden = 1. - T;
  sum = vec3(0.);
  T = 1.;
  const int STEPS = 110;
  float step_ = (t1 - t0) / float(STEPS), t = t0 + step_ * fract(hash(gl_FragCoord.xy) + turn);
  for (int i = 0; i < STEPS && T > .008; i++, t += step_) {
    vec3 p = shell(dir, t);
    float d = density(p, true);
    if (d <= 0.) continue;
    float sigma = d * thick, tau = 0., up = 0., s = tall * .045;
    vec3 q = p;
    for (int k = 0; k < 7; k++) {
      q += L * s;
      tau += density(q, k < 4) * s * thick;
      s *= 1.55;
    }
    q = p;
    s = tall * .10;
    for (int k = 0; k < 4; k++) {
      q.y += s;
      up += density(q, false) * s * thick;
      s *= 1.4;
    }
    // Light that bounced several times inside the cloud: weaker, but it goes deeper and in all directions.
    float light = 0., a = 1., b = 1., g = 1.;
    for (int k = 0; k < 4; k++) {
      light += a * exp(-tau * b) * (hg(mu, .78 * g) * .5 + hg(mu, -.22 * g) * .5);
      a *= .52;
      b *= .38;
      g *= .55;
    }
    float h = clamp((p.y - low) / tall, 0., 1.), sky = (.30 + .70 * h) * (.25 + .75 * exp(-up * .55)), lost = exp(-sigma * step_);
    sum += vec3(light * .62, sky, 0.) * (1. - lost) * T;
    T *= lost;
  }
  // Far clouds melt into the haze.
  float far = exp(-max(0., t0 - 9000.) / 52000.);
  sum *= far;
  T = 1. - (1. - T) * far;
  sum += back * T;
  float a = 1. - T * (1. - hidden);
  o = vec4(sum.x, sum.y, a, 1.);
}`;

// The mean of several passes with other starting points: no grain, so the file stays small.
const CODE = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D t;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  int h = textureSize(t, 0).y, k = p.y / h;
  vec4 s = texelFetch(t, ivec2(p.x, p.y - k * h), 0) / 6.;
  o = vec4(vec3(clamp(k == 0 ? pow(s.x / 8., 1. / 2.4) : k == 1 ? s.y : s.z, 0., 1.)), 1.);
}`;

const draw = ({ NOISE, CLOUDS, CODE, o, W, H }) => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H * 3;
  const gl = c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false }), N = 128;
  const make = fs => {
    const p = gl.createProgram();
    for (const [k, s] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(p,0.,1.);}'], [gl.FRAGMENT_SHADER, fs]]) {
      const x = gl.createShader(k);
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(x));
      gl.attachShader(p, x);
    }
    gl.linkProgram(p);
    gl.useProgram(p);
    return p;
  };
  gl.getExtension('EXT_color_buffer_float');
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, t);
  gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, N, N, N);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
    gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
  const f = gl.createFramebuffer(), n = make(NOISE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.viewport(0, 0, N, N);
  gl.uniform1f(gl.getUniformLocation(n, 'N'), N);
  for (let z = 0; z < N; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, z);
    gl.uniform1f(gl.getUniformLocation(n, 'z'), z);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const all = gl.createTexture(), into = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, all);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, W, H);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, into);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, all, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.viewport(0, 0, W, H);
  const p = make(CLOUDS), set = (k, ...v) => gl[`uniform${v.length}f`](gl.getUniformLocation(p, k), ...v);
  set('size', W, H);
  set('sun', o.sun * Math.PI / 180);
  for (const [k, v] of Object.entries({ cover: o.cover, fine: o.fine, tall: o.tall, flatness: o.flat, wide: o.size, low: o.low, thick: o.thick, thin: o.thin, streak: o.streak, soft: o.soft || 0, seed: o.seed }))
    set(k, v);
  gl.enable(gl.SCISSOR_TEST);
  const px = new Float32Array(4);
  // Small steps: the system takes the graphics card away from a page that keeps it for too long.
  for (let y = 0; y < H; y += 64)
    for (let x = 0; x < W; x += 256) {
      gl.scissor(x, y, 256, 64);
      for (let k = 0; k < 6; k++) {
        set('turn', k / 6);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.FLOAT, px);
    }
  if (gl.getError())
    throw new Error('the graphics card refused a step');
  gl.disable(gl.SCISSOR_TEST);
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, W, H * 3);
  make(CODE);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return new Promise(ok => c.toBlob(b => {
    const r = new FileReader();
    r.onload = () => ok(r.result.split(',')[1]);
    r.readAsDataURL(b);
  }, 'image/webp', .9));
};

const part = +process.env.PART || 1, names = process.argv.slice(2), out = process.env.OUT || new URL('../public/assets/', import.meta.url).pathname;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
for (const k of names.length ? names : Object.keys(PLACES)) {
  const t = Date.now(), p = await b.newPage(), data = await p.evaluate(draw, { NOISE, CLOUDS, CODE, o: { ...PLACES[k], ...JSON.parse(process.env.SET || '{}') }, W: 4096 / part, H: 1024 / part });
  fs.writeFileSync(`${out}clouds-${k}.webp`, Buffer.from(data, 'base64'));
  await p.close();
  console.log(k, (data.length * .75 / 1024).toFixed(0), 'KB', Date.now() - t, 'ms');
}
await b.close();
process.exit(0);
