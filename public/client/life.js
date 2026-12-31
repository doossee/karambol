import * as THREE from 'three';
import { canvasTex, seeded } from './kit.js';
import { MAIN } from './mirror.js';
import { model } from './models.js';
import { own } from './assets.js';
import { ballOf, patch, wind } from './plants.js';
import { church, engine, flatWagon, boxWagon, railDam, remade } from './forms.js';
import { POOL } from './rocks.js';
import { spot } from '../shared/surface.js';

// What people and animals left beside the wild roads: farms, herds, fences, a cable car, a waterfall, poles, a filling station, sails, birds.
// The models come from art/nature_life.py. Still things are merged into one mesh per square of the map.
const SQUARE = 170;
const TAU = Math.PI * 2;
const mod = (v, n) => (v % n + n) % n;

const lifeMap = () => own(Object.assign(new THREE.Texture(model('life.webp')),
  { colorSpace: THREE.SRGBColorSpace, anisotropy: 8, needsUpdate: true }));
const shape = name => model('life.glb')[name][0][0];

// Makes of the houses, so that no two neighbours are twins: for a picture of the form (forms.js) another one and its colour, then proportions.
// Pictures: 0,0 logs, 1,0 boards, 2,0 shingles, 4,0 plaster, 5,0 a window with shutters, 7,0 a balcony.
const MAKES = {
  chalet: [
    [{}, {}],
    [{ '0,0': [4, 0, .92, .88, .80], '2,0': [2, 0, .60, .58, .60], '5,0': [5, 0, .62, 1, 1] }, { mirror: true, long: 1.14 }],
    [{ '0,0': [1, 0, 1, .95, .88], '2,0': [2, 0, .86, .92, .76] }, { long: 1.28, high: .92 }],
    [{ '0,0': [1, 3, .84, .68, .50], '2,0': [2, 0, 1, .66, .50], '7,0': [7, 0, 1, .86, .70] }, { mirror: true, high: 1.06 }],
    [{ '0,0': [0, 0, .62, .56, .54], '4,0': [3, 0, 1, .97, .92], '2,0': [2, 0, .72, .70, .72] }, { long: .84 }],
  ],
  barn: [[{}, {}], [{ '1,0': [0, 0, .95, .82, .72], '2,0': [0, 1, .86, .82, .80] }, { mirror: true, long: 1.3 }]],
};

class Still {
  constructor() {
    this.squares = new Map();
  }
  // name: of a form of life.glb, or a form. turn: around the vertical, so that the front (+z) looks along (sin, cos).
  // rise: metres up per metre of the model's x.
  put(name, x, y, z, turn = 0, { size = 1, rise = 0, tint = 1 } = {}) {
    const k = `${Math.floor(x / SQUARE)},${Math.floor(z / SQUARE)}`;
    if (!this.squares.has(k))
      this.squares.set(k, []);
    this.squares.get(k).push({ g: name.isBufferGeometry ? name : shape(name), x, y, z, turn, size, rise, tint });
  }
  build(scene, material) {
    for (const list of this.squares.values()) {
      const n = list.reduce((s, o) => s + o.g.attributes.position.count, 0), m = list.reduce((s, o) => s + o.g.index.count, 0);
      // Clamped: past 255 a byte starts again at 0, and a light roof with a tint over 1 would be black.
      const P = new Float32Array(n * 3), N = new Int8Array(n * 4), U = new Uint16Array(n * 2), C = new Uint8ClampedArray(n * 4),
        I = new Uint32Array(m);
      let v = 0, i = 0;
      for (const { g, x, y, z, turn, size, rise, tint } of list) {
        const { position: p, normal: q, uv, color } = g.attributes, c = Math.cos(turn) * size, s = Math.sin(turn) * size;
        for (let j = 0; j < g.index.count; j++)
          I[i++] = v + g.index.getX(j);
        for (let j = 0; j < p.count; j++, v++) {
          const px = p.getX(j), pz = p.getZ(j), nx = q.getX(j) / size, nz = q.getZ(j) / size;
          P.set([x + px * c + pz * s, y + p.getY(j) * size + px * rise * size, z + pz * c - px * s], v * 3);
          N.set([(nx * c + nz * s) * 127, q.getY(j) * 127, (nz * c - nx * s) * 127, 0], v * 4);
          U.set([uv.getX(j) * 65535, uv.getY(j) * 65535], v * 2);
          C.set([color.getX(j) * 255 * tint, color.getY(j) * 255 * tint, color.getZ(j) * 255 * tint, 255], v * 4);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
      g.setAttribute('uv', new THREE.BufferAttribute(U, 2, true));
      g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(C.buffer), 4, true));
      g.setIndex(new THREE.BufferAttribute(I, 1));
      const o = new THREE.Mesh(g, material);
      o.castShadow = o.receiveShadow = true;
      scene.add(o);
    }
  }
}

// Wires are bands that turn to the camera. They never get thinner than a pixel; the width they lack is taken from their opacity.
class Wires {
  constructor() {
    Object.assign(this, { p: [], d: [], e: [], i: [] });
  }
  // sag: metres the middle hangs through. radius in metres.
  add(a, b, { sag = 0, radius = .012, parts = 8 } = {}) {
    for (let k = 0; k <= parts; k++) {
      const t = k / parts, n = this.p.length / 3;
      const slope = b[1] - a[1] - 4 * sag * (1 - 2 * t);
      for (const side of [-1, 1]) {
        this.p.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t);
        this.d.push(b[0] - a[0], slope, b[2] - a[2]);
        this.e.push(side, radius);
      }
      if (k)
        this.i.push(n - 2, n, n - 1, n - 1, n, n + 1);
    }
  }
  build(scene) {
    if (!this.i.length)
      return;
    const g = new THREE.BufferGeometry(), pixel = { value: .001 }, size = new THREE.Vector2();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('course', new THREE.Float32BufferAttribute(this.d, 3));
    g.setAttribute('edge', new THREE.Float32BufferAttribute(this.e, 2));
    g.setIndex(this.i);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
      blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), pixel },
      vertexShader: `
attribute vec3 course;
attribute vec2 edge;
uniform float pixel;
varying float vShare;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
  float wide = max(edge.y, -mvPosition.z * pixel * .6);
  vShare = edge.y / wide;
  mvPosition.xyz += normalize(cross((modelViewMatrix * vec4(course, 0.)).xyz, mvPosition.xyz)) * edge.x * wide;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
      fragmentShader: `
varying float vShare;
#include <fog_pars_fragment>
void main() {
  gl_FragColor = vec4(.035, .034, .032, vShare);
  #include <fog_fragment>
}`,
    });
    const o = new THREE.Mesh(g, m);
    o.onBeforeRender = (r, s, cam) => {
      const t = r.getRenderTarget(), h = t ? t.height : r.getDrawingBufferSize(size).y;
      pixel.value = 2 / (cam.projectionMatrix.elements[5] * h);
    };
    o.frustumCulled = false;
    o.layers.set(MAIN);
    o.renderOrder = 3;
    scene.add(o);
  }
}

// Birds that circle over a place: [x, y, z, radius]; wing: half their span, m.
function birds(scene, flocks, { wing, colour, each, rnd }) {
  const g = new THREE.InstancedBufferGeometry(), at = [], how = [];
  // Body, then two wings of two parts each; x goes out along the wing.
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, .52, .07, 0, .1, 0, 0, -.62, -.07, 0, .1,
    .05, 0, .22, .5, 0, .16, .5, 0, -.13, .05, 0, -.17, 1, 0, -.06,
    -.05, 0, .22, -.5, 0, .16, -.5, 0, -.13, -.05, 0, -.17, -1, 0, -.06], 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 5, 8, 6, 9, 11, 10, 9, 12, 11, 10, 11, 13]);
  for (const [x, y, z, r] of flocks)
    for (let k = 0; k < each; k++) {
      at.push(x + (rnd() - .5) * r * .5, y + (rnd() - .5) * r * .35, z + (rnd() - .5) * r * .5, r * (.6 + rnd() * .7));
      how.push(rnd() * TAU, .8 + rnd() * .5, rnd(), rnd() < .8 ? 1 : -1);
    }
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
  g.setAttribute('how', new THREE.InstancedBufferAttribute(new Float32Array(how), 4));
  g.instanceCount = at.length / 4;
  g.boundingSphere = ballOf(at, 60);
  const m = patch(new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide }), 'birds' + wing.toFixed(1), { wind }, {
    common: ['', `
attribute vec4 at, how;
uniform float wind;`],
    beginnormal_vertex: 'vec3 objectNormal = vec3(0., 1., 0.);',
    begin_vertex: `
  float a = how.x + how.w * wind * how.y * ${(7 / wing).toFixed(2)} / at.w, beats = smoothstep(.1, .5, sin(wind * .7 + how.z * 9.));
  vec3 p = position * ${wing.toFixed(2)};
  p.y += (abs(position.x) * (.22 + sin(wind * ${(9 / Math.sqrt(wing)).toFixed(1)} + how.z * 40.) * .75 * beats) - .08) * ${wing.toFixed(2)};
  p.y += p.x * -.35 * how.w;
  float c = cos(a), s = sin(a);
  vec3 ahead = vec3(-s, 0., c) * how.w, out_ = vec3(c, 0., s);
  vec3 transformed = at.xyz + out_ * at.w + vec3(0., sin(wind * .5 + how.z * 20.) * at.w * .08, 0.) + ahead * p.z + out_ * p.x * how.w
    + vec3(0., p.y, 0.);`,
  }, {});
  const o = new THREE.Mesh(g, m);
  o.layers.set(MAIN);
  scene.add(o);
}

// Paper kites on a long line: [x, y, z] of the hand and [x, y, z] of the kite.
function kites(scene, list, wires, rnd) {
  const g = new THREE.InstancedBufferGeometry(), at = [], how = [];
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, .75, 0, .55, .15, 0, 0, -.65, 0, -.55, .15, 0,
    ...Array.from({ length: 9 }, (_, i) => [-.05, -.65 - i * .42, 0, .05, -.65 - i * .42, 0]).flat()], 3));
  g.setIndex([0, 2, 1, 0, 3, 2, ...Array.from({ length: 8 },
    (_, i) => [4 + i * 2, 6 + i * 2, 5 + i * 2, 5 + i * 2, 6 + i * 2, 7 + i * 2]).flat()]);
  const colours = ['#d8322a', '#f1c232', '#2c7fc0', '#2b9e5a', '#f3efe6'].map(c => new THREE.Color(c));
  for (const [hand, kite] of list) {
    wires.add(hand, kite, { sag: 2, radius: .004, parts: 6 });
    const c = colours[rnd() * colours.length | 0];
    at.push(...kite, rnd() * TAU);
    how.push(c.r, c.g, c.b);
  }
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
  g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(how), 3));
  g.instanceCount = list.length;
  g.boundingSphere = ballOf(at, 8);
  const m = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'kites', { wind }, {
    common: ['', `
attribute vec4 at;
attribute vec3 tint;
uniform float wind;
varying vec3 vTint;`],
    beginnormal_vertex: 'vec3 objectNormal = vec3(0., .5, .87);',
    begin_vertex: `
  float tail = max(0., -position.y - .65), a = sin(wind * 1.1 + at.w) * .5, side = cos(at.w), face = sin(at.w);
  vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * vec2(position.x + sin(wind * 5. + tail * 3. + at.w) * tail * .16, position.y);
  vec3 transformed = at.xyz + vec3(p.x * side, p.y, p.x * face) * 1.5 + vec3(sin(wind * .6 + at.w), sin(wind * .9 + at.w) * .6, 0.) * 1.5;
  vTint = mix(tint, vec3(.95), step(1.1, float(gl_VertexID)) * step(float(gl_VertexID), 2.1) * .7);`,
  }, {
    common: ['', 'varying vec3 vTint;'],
    map_fragment: 'diffuseColor.rgb = vTint;',
  });
  const o = new THREE.Mesh(g, m);
  o.layers.set(MAIN);
  scene.add(o);
}

// Water that falls over a face of rock into a pool. bed: rows of the rock from below, as growRocks gives them; place(aside, d): the ground there;
// foot, rail: metres from the middle of the road to the foot of the rock and to the rail; wide: metres.
// `water` tells the shader x, y in metres (cards: -1..1 and 0..1), then 1 at the edge of the dense middle, and the kind: 0 falling, 1 spray, 2 pool,
// with .9 more where falling water breaks on a ledge.
function waterfall(scene, bed, place, foot, rail, wide) {
  const cols = 16, p = [], u = [], ix = [], middle = foot - POOL[2], level = place(0, middle).y + .34;
  const corner = (aside, d, y, water) => {
    const q = place(aside, d);
    p.push(q.x, y, q.z);
    u.push(...water);
  };
  corner(0, middle, level, [0, 0, 0, 2]);
  for (let i = 0; i <= 28; i++) {
    const t = i / 28 * 6.2832, x = Math.cos(t) * POOL[0], z = Math.sin(t) * POOL[1];
    corner(x, Math.max(rail + .5, middle + z), level, [x, z, 0, 2]);
    if (i)
      ix.push(0, i, i + 1);
  }
  // Down along the rock. Below a ledge the water falls free of it.
  const rows = bed.filter(q => q.y > level - .5).reverse(), high = rows[0].y - level, last = Array(cols + 1).fill(1e9), sheet = p.length / 3;
  let fallen = 0;
  rows.forEach((q, j) => {
    const t = j / (rows.length - 1), w = wide * (.30 + .26 * t), up = rows[Math.max(0, j - 1)], step = Math.hypot(up.y - q.y, up.d[5] - q.d[5]);
    fallen += step;
    for (let i = 0; i <= cols; i++) {
      const a = i / cols * 2 - 1, aside = a * w * 1.6 + Math.sin(t * 7) * .25 * t, c = THREE.MathUtils.clamp(5 + aside / .62, 0, 9.99), k = c | 0;
      last[i] = Math.min(q.d[k] + (q.d[k + 1] - q.d[k]) * (c - k) - .10 - .22 * (1 - a * a), last[i] + .05);
      corner(aside, last[i], q.y + .10, [aside, fallen, Math.abs(a) * 1.6, j && step ? .9 * THREE.MathUtils.clamp(1 - (up.y - q.y) / step, 0, 1) : 0]);
      if (i && j) {
        const n = sheet + j * (cols + 1) + i;
        ix.push(n - cols - 2, n - 1, n - cols - 1, n - cols - 1, n - 1, n);
      }
    }
  });
  // Spray: cards one before the other, up to the rail and over it. A stone wall is half a metre thick, and a card must not cut through it.
  const reach = middle + .4 - rail;
  for (const [out, size, tall] of [[0, 1.2, 4.6], [.3, 1.7, 3], [.62, 1.4, 3.8], [.95, 2, 2.3]]) {
    const k = p.length / 3;
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]])
      corner(a * wide * size * .8, Math.max(rail + .6, rail + reach * (1 - out) + .1 - b * .35), level - .25 + b * tall, [a, b, out * 9, 1]);
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('water', new THREE.Float32BufferAttribute(u, 4));
  g.setIndex(ix);
  g.computeVertexNormals();
  const m = patch(new THREE.MeshLambertMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  }), 'fall', { wind, high: { value: high } }, {
    common: ['', 'attribute vec4 water;\nvarying vec4 vWater;'],
    begin_vertex: ['', 'vWater = water;'],
  }, {
    common: ['', `
varying vec4 vWater;
uniform float wind, high;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}`],
    map_fragment: `
  float kind = floor(vWater.w + .01);
  vec2 q = vWater.xy;
  if (kind == 1.) {
    float puff = soft(vec2(q.x * 2.4 + vWater.z, q.y * 1.8 - wind * .6)) * .58 + soft(vec2(q.x * 5.5 - vWater.z, q.y * 4.2 - wind * 1.2)) * .42,
      side = 1. - q.x * q.x;
    diffuseColor = vec4(vec3(.88, .91, .93), smoothstep(.14, .74, puff) * side * side * smoothstep(1., 0., q.y) * .85);
  }
  else if (kind == 2.) {
    float away = length(q * vec2(.75, 1.)), rings = soft(vec2(atan(q.y, q.x) * 1.7, away * 3.4 - wind * 1.4)),
      churn = soft(q * 3.3 + vec2(wind * .8, -wind * .6)) * .6 + soft(q * 9.1 - wind * .9) * .4;
    diffuseColor = vec4(mix(vec3(.045, .075, .075), vec3(.86, .90, .92), smoothstep(.46, .70, churn * .5 + rings * .5 + .46 - away * .36)), .97);
  }
  else {
    // The pattern hangs on how long the water has been falling. A speed that grows with the way down, times wind, would squeeze it more
    // with every second, until only noise is left.
    float t = q.y / high, rush = high * 1.667 * log(1. + .6 * t) - wind * 5., foam = vWater.w / .9, edge = vWater.z;
    float broad = soft(vec2(q.x * 1.9, rush * .17)), thin = soft(vec2(q.x * 7.5 + 7., rush * .55)), clump = soft(vec2(q.x * 3.7 + 3., rush * 1.1)),
      drops = mix(soft(vec2(q.x * 22., rush * 1.9)), .5, smoothstep(.4, 1.1, fwidth(q.x) * 22.));
    // A dense middle with torn edges, and single strands beside it with the rock between them.
    float torn = edge + (broad - .5) * .55 + (thin - .5) * .75, dense = 1. - smoothstep(.72, .92, torn),
      strands = smoothstep(.50, .64, thin * .7 + broad * .3 - max(0., edge - .8) * .12) * smoothstep(1.6, 1.3, edge);
    float light = thin * .46 + drops * .28 + clump * .26 + foam * .25 + .08 * t;
    diffuseColor = vec4(mix(vec3(.17, .24, .27), vec3(.78, .82, .84), smoothstep(.30, .70, light)),
      max(dense * mix(.62, .98, smoothstep(.25, .5, light)), strands * .8));
  }`,
  });
  const o = new THREE.Mesh(g, m);
  o.receiveShadow = true;
  o.renderOrder = 4;
  scene.add(o);
}

// Old posters and the sign of the filling station, all names invented.
function posters() {
  const W = 1024, H = 1540, t = canvasTex(W, H, x => {
    const words = (text, cx, cy, size, colour, font = 'Sofia Sans Extra Condensed', weight = 800) => {
      x.fillStyle = colour;
      x.font = `${weight} ${size}px "${font}", sans-serif`;
      x.fillText(text, cx, cy);
    };
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#d9c7a0';
    x.fillRect(0, 0, W, 410);
    x.fillStyle = '#b4482c';
    x.fillRect(0, 262, W, 148);
    words('HOLLOW MESA', 512, 92, 150, '#7c2a1a');
    words('MOTOR LODGE', 512, 208, 96, '#2e5a5e');
    words('ICE COLD POOL  ·  12 MILES', 512, 338, 84, '#f0e2c0');
    x.fillStyle = '#2f5f66';
    x.fillRect(0, 410, W, 410);
    x.fillStyle = '#e2a83a';
    x.beginPath();
    x.arc(196, 640, 146, Math.PI, 0);
    x.fill();
    x.fillStyle = '#7a3420';
    x.beginPath();
    [[0, 820], [0, 700], [92, 690], [120, 610], [262, 606], [290, 686], [420, 700], [420, 820]].forEach(q => x.lineTo(...q));
    x.fill();
    words('LAST PUMP', 700, 536, 168, '#f1e4c6');
    words('90 MILES', 700, 700, 184, '#e2a83a');
    x.fillStyle = '#ece0c4';
    x.fillRect(0, 820, W, 410);
    x.strokeStyle = '#8f3a24';
    x.lineWidth = 12;
    x.strokeRect(26, 846, W - 52, 358);
    words('COPPER KETTLE', 512, 944, 158, '#8f3a24');
    words('PIE  ·  COFFEE  ·  EGGS ALL DAY', 512, 1078, 82, '#3a2d22');
    words('NEXT RIGHT', 512, 1156, 56, '#3a2d22');
    x.fillStyle = '#a5301f';
    x.fillRect(0, 1230, 1024, 90);
    words('SORREL  FUEL   ·   SORREL  FUEL', 512, 1278, 84, '#f3e6c9');
    x.fillStyle = '#efe4cb';
    x.fillRect(0, 1320, 300, 220);
    x.fillStyle = '#a5301f';
    x.fillRect(0, 1320, 300, 110);
    words('SORREL', 150, 1380, 92, '#f3e6c9');
    words('LAST PUMP', 150, 1466, 54, '#3a2d22');
    words('OPEN', 150, 1513, 42, '#a5301f');
    // Sun and sand took part of the paint.
    const r = seeded(5);
    for (let i = 0; i < 2600; i++) {
      const s = r() ** 3 * 26 + 1;
      x.fillStyle = r() < .6 ? `rgba(150,124,96,${.10 + r() * .35})` : `rgba(70,50,36,${.05 + r() * .22})`;
      x.fillRect(r() * W, r() * H, s * (.3 + r()), s * (1 + r() * 2.5));
    }
    for (let i = 0; i < 90; i++) {
      x.fillStyle = `rgba(92,58,36,${.05 + r() * .15})`;
      x.fillRect(r() * W, r() * H, 2 + r() * 5, 60 + r() * 200);
    }
  }, false);
  // Pictures: [left, top, width, height] in pixels.
  const cell = (x, y, w, h) => [x / W, 1 - (y + h) / H, w / W, h / H];
  return { map: own(t), boards: [0, 1, 2].map(k => cell(4, k * 410 + 4, W - 8, 402)), canopy: cell(4, 1234, W - 8, 82),
    sign: cell(3, 1323, 294, 214) };
}

function poster(list, scene, map) {
  const p = [], n = [], u = [], ix = [];
  for (const { x, y, z, turn, w, h, cell, both } of list)
    for (const s of both ? [1, -1] : [1]) {
      const c = Math.cos(turn), q = Math.sin(turn), k = p.length / 3;
      for (const [a, b] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) {
        p.push(x + (a * w * c + .05 * q) * s, y + b * h, z + (-a * w * q + .05 * c) * s);
        n.push(q * s, 0, c * s);
        u.push(cell[0] + (a + .5) * cell[2], cell[1] + b * cell[3]);
      }
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  const o = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map }));
  o.receiveShadow = true;
  scene.add(o);
}

// Copies of one shape that move: place(k, time, matrix) sets each of them in every frame.
function moving(scene, form, count, material, place, shadow = false, tints = null) {
  const copy = form.clone();
  // The copy goes with the race, the shape it is taken from stays.
  copy.userData = {};
  const o = new THREE.InstancedMesh(copy, material, count), m = new THREE.Matrix4();
  tints?.forEach((c, k) => o.setColorAt(k, c));
  o.castShadow = shadow;
  o.frustumCulled = false;
  o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  o.layers.set(MAIN);
  scene.add(o);
  return time => {
    for (let k = 0; k < count; k++) {
      place(k, time, m);
      o.setMatrixAt(k, m);
    }
    o.instanceMatrix.needsUpdate = true;
  };
}

// Builds the life of a track and returns update(dt). faces: walls of rock from growRocks. open(x, z): true on meadows without trees.
// cut(k, side): metres of hill cut away at a node. Everything that stands somewhere is added to taken. atlas: pictures of leaves.
export function growLife({ id, scene, tr, low, height, land, cut, free, taken, faces, open, sea, atlas, glades }) {
  const rnd = seeded(913), W = tr.wall, still = new Still(), wires = new Wires(), moves = [], built = {};
  const material = new THREE.MeshLambertMaterial({ map: lifeMap(), vertexColors: true });
  const at = (k, d) => {
    const i = mod(Math.round(k), tr.N), p = spot(tr, mod(k, tr.N), d, true);
    return { x: p.x, z: p.z, y: height(p.x, p.z), along: Math.atan2(tr.TX[i], tr.TZ[i]) };
  };
  const steep = (x, z, r = 4) => Math.hypot(height(x + r, z) - height(x - r, z), height(x, z + r) - height(x, z - r)) / (2 * r);
  const nodes = metres => metres / tr.ds;
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(),
    ONE = new THREE.Vector3(1, 1, 1);
  const pose = (m, x, y, z, turn, tilt = 0, roll = 0) => m.compose(P.set(x, y, z), Q.setFromEuler(E.set(tilt, turn, roll)), ONE);
  if (id === 'alps') {
    // Stretches of meadow beside the road, long enough for a fence.
    const runs = [];
    for (const side of [-1, 1])
      for (let k = 0, from = -1; k <= tr.N; k++) {
        const a = at(k, side * (W + 9)), b = at(k, side * (W + 20));
        const is = k < tr.N && cut(k, side) < 1 && open(a.x, a.z) && open(b.x, b.z) && steep(a.x, a.z) < .55 && free(a.x, a.z, 1, 1);
        if (is && from < 0)
          from = k;
        if (!is && from >= 0) {
          if (k - from > 9)
            runs.push({ side, from, to: k });
          from = -1;
        }
      }
    runs.sort((a, b) => (b.to - b.from) - (a.to - a.from));
    let farms = 0;
    runs.forEach((r, n) => {
      const pick = (d0, d1) => at(r.from + 2 + rnd() * (r.to - r.from - 4), r.side * (W + d0 + rnd() * (d1 - d0)));
      // Farms first: they need the most room.
      for (const name of n % 3 === 0 ? ['chalet', 'barn'] : ['barn'])
        for (let g = 0, left = farms < 20 ? 1 : 0; g < 14 && left; g++) {
          const q = pick(14, 34);
          if (steep(q.x, q.z, 6) > .42 || !free(q.x, q.z, 8, 4))
            continue;
          still.put(house(name, q.x, q.z), q.x, q.y + .1, q.z, q.along - r.side * (Math.PI / 2 - (rnd() - .5) * .9), { tint: .9 + rnd() * .2 });
          taken.push([q.x, q.z, 8]);
          land.mark(q.x, q.z, 12, 1, .8);
          farms++;
          left = 0;
        }
      const cows = n % 2 === 0, herd = low ? 3 : 4 + rnd() * 5 | 0;
      for (let g = 0, left = herd; g < 60 && left; g++) {
        const q = pick(6, 30), size = cows ? 1.5 : 1.1;
        if (steep(q.x, q.z, 2) > (cows ? .5 : .3) || !free(q.x, q.z, size, 3))
          continue;
        still.put(cows ? 'cow' + (rnd() * 4 | 0) : 'bale', q.x, q.y, q.z, rnd() * TAU,
          { size: cows ? .92 + rnd() * .16 : 1, tint: .85 + rnd() * .3 });
        taken.push([q.x, q.z, size * .6]);
        left--;
      }
      const n0 = r.from + 1, fields = Math.floor((r.to - r.from - 2) * tr.ds / 2.7);
      for (let i = 0; i < fields; i++) {
        const a = at(n0 + nodes(i * 2.7), r.side * (W + 3.7)), b = at(n0 + nodes(i * 2.7 + 2.7), r.side * (W + 3.7)),
          l = Math.hypot(b.x - a.x, b.z - a.z);
        still.put('fence', a.x, a.y, a.z, Math.atan2(a.z - b.z, b.x - a.x), { size: l / 2.7, rise: (b.y - a.y) / l, tint: .85 + rnd() * .3 });
      }
    });
    for (let k = 0; k < tr.N; k += nodes(36))
      for (const side of [-1, 1]) {
        const q = at(k, side * (W + .85));
        still.put('stake', q.x, q.y, q.z, rnd() * TAU, { size: .95 + rnd() * .1 });
      }
    cableCar();
    village(-436, -112, [[-17, -158], [-136, 66], [-300, -186]]);
    fall();
    gliders([.12, .47, .80].map((f, i) => {
      const { x, z } = at(f * tr.N, i % 2 ? 150 : -150), r = 60 + i * 20,
        top = Math.max(...Array.from({ length: 12 }, (_, a) => height(x + Math.cos(a * TAU / 12) * r, z + Math.sin(a * TAU / 12) * r)));
      return [x, top + 60, z, r];
    }));
    birds(scene, faces.filter((_, i) => i % 3 === 0).map(f => [f[0].x, height(f[0].x, f[0].z) + 26, f[0].z, 30]),
      { wing: .42, colour: '#17181a', each: low ? 4 : 9, rnd });
  }
  if (id === 'monument')
    desert();
  if (id === 'rio')
    bay();
  still.build(scene, material);
  wires.build(scene);
  let time = 0;
  return dt => {
    time += dt;
    for (const f of moves)
      f(time);
  };

  // rounds: [x, y, z, radius] of the circles they fly.
  function gliders(rounds) {
    moves.push(moving(scene, shape('glider'), rounds.length, material, (k, t, m) => {
      const [x, y, z, r] = rounds[k], a = t * 9 / r + k * 2;
      pose(m, x + Math.cos(a) * r, y + Math.sin(t * .1 + k) * 12, z + Math.sin(a) * r, -a - Math.PI / 2)
        .multiply(M4.makeRotationX(.28));
    }));
  }

  // Of all makes of a house the one whose nearest twin stands farthest away.
  function house(name, x, z) {
    const list = built[name] ||= MAKES[name].map(how => ({ form: remade(shape(name), ...how), at: [] })),
      far = list.map(({ at: twins }) => Math.min(...twins.map(([a, b]) => Math.hypot(a - x, b - z)))), one = list[far.indexOf(Math.max(...far))];
    one.at.push([x, z]);
    return one.form;
  }

  // A church among houses, x, z: its middle. Where it is seen from, [x, z], no trees grow on the way to it.
  function village(x, z, seen) {
    const houses = [[x, z]], face = Math.atan2(seen[1][0] - x, seen[1][1] - z);
    still.put(church(), x, height(x, z), z, face - .5);
    taken.push([x, z, 14]);
    glades.push([x, z, 78]);
    for (const [a, b] of seen)
      for (let f = 0; f < 1; f += .05)
        glades.push([a + (x - a) * f, b + (z - b) * f, 13 + f * 14]);
    for (let g = 0; g < 400 && houses.length < (low ? 8 : 17); g++) {
      const a = rnd() * TAU, r = 25 + rnd() * 50, hx = x + Math.cos(a) * r, hz = z + Math.sin(a) * r;
      if (houses.some(([u, v]) => Math.hypot(u - hx, v - hz) < 16.5) || steep(hx, hz, 6) > .4 || !free(hx, hz, 8, 6))
        continue;
      houses.push([hx, hz]);
      still.put(house(houses.length % 5 ? 'chalet' : 'barn', hx, hz), hx, height(hx, hz) + .1, hz, face + (rnd() < .3 ? Math.PI / 2 : 0) + (rnd() - .5) * .6,
        { size: .85 + rnd() * .2, tint: .72 + rnd() * .28 });
      taken.push([hx, hz, 8]);
    }
  }

  // The line crosses the road and climbs on; its ends lie out of sight behind the forest.
  function cableCar() {
    const SPAN = 84, HIGH = 15.8;
    let best = null;
    for (let k = 0; k < tr.N; k += 4) {
      const a = at(k, 0), dx = -tr.TZ[k] * .94 + tr.TX[k] * .34, dz = tr.TX[k] * .94 + tr.TZ[k] * .34,
        feet = [-3, -2, -1, 0, 1, 2, 3].map(i => [a.x + dx * SPAN * (i + .5), a.z + dz * SPAN * (i + .5)]);
      if (!feet.every(([x, z]) => free(x, z, 2, 4)))
        continue;
      const ys = feet.map(([x, z]) => height(x, z)), climb = Math.abs(ys[6] - ys[0]),
        bend = Math.max(...ys.slice(1, -1).map((y, i) => (ys[i] + ys[i + 2]) / 2 - y)), score = climb - bend * 2.5;
      if (!best || score > best.score)
        best = { score, feet, ys, dx, dz };
    }
    if (!best)
      return;
    const { feet, ys, dx, dz } = best, turn = Math.atan2(-dz, dx), tops = feet.map(([x, z], i) => [x, ys[i] + HIGH, z]), SAG = 2.1;
    feet.forEach(([x, z], i) => {
      still.put('pylon', x, ys[i], z, turn);
      taken.push([x, z, 2]);
    });
    for (const s of [-2.3, 2.3])
      for (let i = 0; i + 1 < tops.length; i++) {
        const [a, b] = [tops[i], tops[i + 1]].map(q => [q[0] - dz * s, q[1] + .3, q[2] + dx * s]);
        wires.add(a, b, { sag: SAG, radius: .024, parts: 12 });
      }
    const whole = (tops.length - 1) * SPAN, count = low ? 6 : 14;
    moves.push(moving(scene, shape('cabin'), count, material, (k, t, m) => {
      const s = k % 2 ? 2.3 : -2.3, way = mod((k >> 1) * whole * 2 / count + t * 5, whole), l = k % 2 ? way : whole - way,
        i = Math.min(tops.length - 2, l / SPAN | 0), f = l / SPAN - i, a = tops[i], b = tops[i + 1];
      pose(m, a[0] + (b[0] - a[0]) * f - dz * s, a[1] + (b[1] - a[1]) * f + .3 - 4 * SAG * f * (1 - f), a[2] + (b[2] - a[2]) * f + dx * s,
        turn, Math.sin(t * .9 + k) * .025);
    }));
  }

  function fall() {
    const high = faces.flat().find(o => o.fall);
    if (!high)
      return;
    waterfall(scene, high.bed, (aside, d) => at(high.s + aside / tr.ds, high.side * d), high.foot, W, 3.4);
  }

  function desert() {
    const signs = posters(), sheets = [], clear = (k, side, d, r) => {
      const q = at(k, side * d);
      return cut(mod(Math.round(k), tr.N), side) < .5 && free(q.x, q.z, r, 1) && q;
    };
    // The filling station takes the flattest place with room beside a straight.
    let home = null;
    for (let k = 0; k < tr.N; k += 3)
      for (const side of [-1, 1]) {
        const q = clear(k, side, W + 17, 15);
        if (!q || Math.abs(tr.K[k]) > .004)
          continue;
        const worst = steep(q.x, q.z, 11) + Math.abs(q.y - at(k, side * W).y) * .03;
        if (!home || worst < home.worst)
          home = { ...q, k, side, worst };
      }
    if (home) {
      const { x, z, k, side, along } = home, turn = along - side * Math.PI / 2,
        y = Math.max(...[-10, 0, 10].flatMap(a => [-5, 4, 12].map(b => height(x + a * Math.cos(turn) + b * Math.sin(turn),
        z - a * Math.sin(turn) + b * Math.cos(turn))))) - .05;
      const on = (a, b) => [x + a * Math.cos(turn) + b * Math.sin(turn), z - a * Math.sin(turn) + b * Math.cos(turn)];
      still.put('station', x, y, z, turn);
      land.mark(...on(0, 5), 24, 1);
      taken.push([x, z, 13], [...on(7, 5), 9], [...on(-7, 5), 9]);
      for (const s of [1, -1]) {
        const [px, pz] = on(-1, 7.2 + s * 3.32);
        sheets.push({ x: px, z: pz, y: y + 4.56, turn: s > 0 ? turn : turn + Math.PI, w: 9, h: .5, cell: signs.canopy });
      }
      const [px, pz] = on(10.1, 10.6);
      sheets.push({ x: px, z: pz, y: y + 5.3, turn: turn + Math.PI / 2, w: 2.6, h: 1.9, cell: signs.sign, both: true });
      for (const [name, a, r] of [['tower', 26, 5], ['trailer', -27, 5.5], ['trailer', -40, 5.5], ['pump', 44, 3]]) {
        const q = clear(k + nodes(a), side, W + 19 + rnd() * 4, r);
        if (!q)
          continue;
        still.put(name, q.x, q.y + (name === 'trailer' ? .1 : 0), q.z, q.along - side * Math.PI / 2 + (rnd() - .5) * .7);
        land.mark(q.x, q.z, r * 2.2, 1, .8);
        taken.push([q.x, q.z, r]);
        if (name === 'pump')
          moves.push(moving(scene, shape('wheel'), 1, material,
            (_, t, m) => pose(m, q.x, q.y + 10.1, q.z, 0).multiply(M4.makeRotationX(t * 1.3))));
      }
    }
    for (let n = 0, k = 40; n < 5 && k < tr.N; k += 7) {
      const side = n % 2 ? 1 : -1, q = clear(k, side, W + 9.5, 4.6);
      if (!q || Math.abs(tr.K[k]) > .006)
        continue;
      // Turned towards those who come.
      const turn = q.along + Math.PI + side * .45;
      still.put('board', q.x, q.y, q.z, turn);
      sheets.push({ x: q.x, y: q.y + 2.45, z: q.z, turn, w: 8.9, h: 3.5, cell: signs.boards[n % 3] });
      taken.push([q.x, q.z, 4]);
      n++;
      k += tr.N / 6;
    }
    poster(sheets, scene, signs.map);
    // Power line on one side, ranch fence on the other.
    let last = null;
    const steps = Math.round(tr.len / 54);
    for (let i = 0; i <= steps; i++) {
      const k = i / steps * tr.N, q = clear(k, 1, W + 12.5, .8) || clear(k, 1, W + 17, .8);
      if (!q) {
        last = null;
        continue;
      }
      still.put(i % 5 === 2 ? 'pole-box' : 'pole', q.x, q.y, q.z, q.along + Math.PI / 2);
      taken.push([q.x, q.z, .5]);
      const heads = [[8.68, -1], [9.3, 0], [8.68, 1]].map(([y, z]) => [q.x - Math.cos(q.along) * z, q.y + y, q.z + Math.sin(q.along) * z]);
      if (last)
        heads.forEach((h, j) => wires.add(last[j], h, { sag: 1.1, radius: .011, parts: 12 }));
      last = heads;
    }
    last = null;
    for (let i = 0, n = Math.round(tr.len / 4.2); i <= n; i++) {
      const k = i / n * tr.N, q = Math.sin(i * .021) > -.75 && clear(k, -1, W + 6.5, .3);
      if (q) {
        still.put('post', q.x, q.y, q.z, rnd() * TAU, { size: .9 + rnd() * .2, tint: .8 + rnd() * .4 });
        if (last)
          for (const h of [.42, .76, 1.10])
            wires.add([last.x, last.y + h, last.z], [q.x, q.y + h, q.z], { sag: .015, radius: .003, parts: 1 });
      }
      last = q;
    }
    train();
    birds(scene, [[-60, 74, 40, 46], [170, 84, -130, 40]], { wing: 1.0, colour: '#1c1613', each: 4, rnd });
    weeds();
  }

  // A goods train crosses the plain behind the eastern bends; its line curves round the table mountains and ends in the haze.
  function train() {
    const PACE = 8, LONG = 17.4, SPEED = 17, points = [], drawn = low ? 24 : 46;
    for (let z = -1150; z < 1150;) {
      const lean = .00182 * (z + 80), x = 610 + .00091 * (z + 80) ** 2, ys = [-60, -30, 0, 30, 60].map(d => height(x + lean * d, z + d));
      points.push([x, ys.reduce((a, b) => a + b) / 5 + 1.7, z]);
      if (Math.abs(x) < 900 && Math.abs(z) < 900)
        taken.push([x, z, 5]);
      z += PACE / Math.hypot(1, lean);
    }
    const dam = new THREE.Mesh(railDam(points, height), material);
    dam.receiveShadow = true;
    scene.add(dam);
    const whole = (points.length - 1) * PACE, on = way => {
      const l = Math.min(way, whole - .01) / PACE, i = l | 0, f = l - i;
      return points[i].map((v, c) => v + (points[i + 1][c] - v) * f);
    };
    const place = slots => (k, t, m) => {
      const way = mod(1150 + t * SPEED - slots[k] * LONG, whole - 12), a = on(way), b = on(way + 12);
      pose(m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(a[2] - b[2], b[0] - a[0]));
    };
    // Wagons of one kind and one colour come in groups.
    const paint = ['#c9674f', '#7f9db5', '#d8b25e', '#dcd8cc', '#8aa07c', '#a9543f'].map(c => new THREE.Color(c)), kinds = { flat: [], box: [] };
    for (let slot = 2, colour = 0; slot < drawn; colour++)
      for (let left = 2 + rnd() * 5 | 0, kind = rnd() < .6 ? 'flat' : 'box'; left > 0 && slot < drawn; left--, slot++)
        kinds[kind].push([slot, paint[(colour + (rnd() < .25 ? 2 : 0)) % paint.length]]);
    moves.push(moving(scene, engine(), 2, material, place([0, 1])));
    for (const [form, list] of [[flatWagon(), kinds.flat], [boxWagon(), kinds.box]])
      if (list.length)
        moves.push(moving(scene, form, list.length, material, place(list.map(v => v[0])), false, list.map(v => v[1])));
  }

  // Dry bushes that the wind rolls over the road, each along a line of its own.
  function weeds() {
    const HALF = 36, form = model('nature.glb').tumble[0][0], lines = [];
    form.computeBoundingBox();
    const middle = form.boundingBox.max.y / 2;
    for (let g = 0; g < 300 && lines.length < (low ? 3 : 9); g++) {
      const s = (lines.length + rnd()) / 9 * tr.N, slant = (rnd() - .5) * 1.4, i = mod(Math.round(s), tr.N);
      if (cut(i, -1) > .3 || cut(i, 1) > .3)
        continue;
      const points = [];
      for (let d = -HALF; d <= HALF; d += 2) {
        const p = spot(tr, mod(s + d * slant / tr.ds, tr.N), d, true);
        points.push([p.x, Math.abs(d) < W + 1 ? p.y : height(p.x, p.z), p.z]);
      }
      lines.push({ points, size: .8 + rnd() * .5, speed: 4 + rnd() * 3, from: rnd() * 200 });
    }
    const dry = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: .4, side: THREE.DoubleSide });
    dry.color.setScalar(1.3);
    moves.push(moving(scene, form, lines.length, dry, (k, t, m) => {
      const { points, size, speed, from } = lines[k], l = mod(t * speed + from, HALF * 2 + 60), way = Math.min(l, HALF * 2 - .01),
        i = way / 2 | 0, f = way / 2 - i, a = points[i], b = points[i + 1];
      // It hops, highest over the rails; between two journeys it waits under the ground.
      const rail = Math.exp(-((Math.abs(l - HALF) - W) ** 2) / 5),
        hop = l > way ? -9 : (middle + Math.abs(Math.sin(l * .5 + k)) * .4) * size + 1.1 * rail;
      pose(m, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + hop, a[2] + (b[2] - a[2]) * f,
        Math.atan2(b[0] - a[0], b[2] - a[2]), l / (middle * size));
      m.multiply(M4.makeScale(size, size, size).setPosition(0, -middle * size, 0));
    }, true));
  }

  function bay() {
    // A boat that would run aground within five minutes gets another berth.
    const dice = seeded(31), berth = r => [(r() - .5) * 1300, sea + 130 + r() ** 1.4 * 620, r() * TAU];
    const afloat = ([x, z, a]) => [0, 60, 120, 180, 240].every(l => height(x + Math.cos(a) * l, z - Math.sin(a) * l) < -3);
    const boats = Array.from({ length: low ? 6 : 16 }, () => {
      let b = berth(rnd);
      for (let k = 0; k < 60 && !afloat(b); k++)
        b = berth(dice);
      return b;
    });
    moves.push(moving(scene, shape('boat'), boats.length, material, (k, t, m) => {
      const [x, z, a] = boats[k];
      pose(m, x + Math.cos(a) * t * .8, -1.35, z - Math.sin(a) * t * .8, a, Math.sin(t * .6 + k) * .03 + .10, Math.sin(t * .8 + k * 2) * .02);
    }));
    gliders([[-120, 128, 150, 90], [180, 150, 90, 110], [20, 170, 240, 140], [-260, 140, 60, 80]]);
    const flying = [];
    for (let g = 0; g < 200 && flying.length < 11; g++) {
      const a = at(rnd() * tr.N, (rnd() < .5 ? -1 : 1) * (W + 12 + rnd() * 50));
      if (a.z > sea - 60)
        continue;
      flying.push([[a.x, a.y + 5, a.z], [a.x + 18 + rnd() * 14, a.y + 26 + rnd() * 22, a.z - 10 + rnd() * 20]]);
    }
    kites(scene, flying, wires, rnd);
    birds(scene, [[-160, 24, sea - 10, 40], [40, 20, sea - 6, 34], [230, 26, sea, 44], [0, 60, 60, 60]],
      { wing: .62, colour: '#e9e9e6', each: low ? 3 : 7, rnd });
  }
}
