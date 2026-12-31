import * as THREE from 'three';
import { height, newPlace, place } from '../shared/surface.js';
import { CORNER, NOISE, SEE, view } from './fxpass.js';

// Of the many sides that make it round only every sixth has its height measured. The last two rows are its light on the road outside.
const SIDES = 192, STEP = 6, ROWS = 6, WAVES = 4, LENSES = 24, RAYS = 18;
const ACROSS = [0, .5, .72, 1, 2, 3], GLOW = .8;
const TIME = .66;
export const RING = 0, HEAT = 1;

// The Break: a ring of light that runs out over the road like the first shot of a game, with sharp streaks flying ahead of it.
// Also everything that bends the picture: the air above that ring, shock rings and hot air behind an engine. Those need a copy of the
// finished frame, made only while one of them is alive.
export class Waves {
  constructor(race, light, low) {
    this.tr = race.tr;
    this.low = low;
    this.list = [];
    // Places in the buffers whose old wave is hidden already.
    this.gone = [];
    this.L = newPlace();
    this.lenses = 0;
    const many = WAVES * (SIDES + 1) * ROWS, ix = [];
    this.data = new THREE.BufferAttribute(new Float32Array(many * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.look = new THREE.BufferAttribute(new Float32Array(many * 4), 4).setUsage(THREE.DynamicDrawUsage);
    for (let w = 0; w < WAVES; w++)
      for (let i = 0; i < SIDES; i++)
        for (const j of [0, 1, 2, 4]) {
          const a = (w * (SIDES + 1) + i) * ROWS + j, b = a + ROWS;
          ix.push(a, b, a + 1, a + 1, b, b + 1);
        }
    const g = this.geometry = new THREE.BufferGeometry();
    g.setAttribute('position', this.data);
    g.setAttribute('look', this.look);
    g.setIndex(ix);
    const o = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
    const vertexShader = `
attribute vec4 look;
varying vec4 at;
varying float z, dim;
${CORNER}
void main() {
  vec4 p = viewMatrix * vec4(position, 1.);
  z = -p.z;
  at = look;
  p.xyz *= .99;
  gl_Position = projectionMatrix * p;
  dim = corner(gl_Position);
}`;
    // look: around the ring in metres, across from the inner edge (0) over the foot (.5) to the crest (1), strength, seconds.
    // Across is 2 to 3 for the light on the road before it.
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...o, blendDst: THREE.OneFactor, uniforms: { ...view, ...light },
      vertexShader, fragmentShader: `
varying vec4 at;
varying float z, dim;
${SEE}
${NOISE}
void main() {
  float v = clamp(at.y, 0., 1.), k, line;
  if (at.y > 1.5) {
    float q = at.y - 2., n = noise(vec2(at.x * 1.3, q * 1.5 - at.w * 6.));
    k = pow(max(1. - q, 0.), 2.) * (.16 + .40 * n);
    line = exp(-q * 9.) * (1. - q) * .75;
  }
  else if (v < .5) {
    float q = v * 2., n = noise(vec2(at.x * 1.1, q * 3. + at.w * 9.)), streak = smoothstep(.45, .95, noise(vec2(at.x * 2.6, at.w * 3.)));
    k = q * q * q * q * (.05 + .55 * n * streak);
    line = exp((q - 1.) * 34.);
  }
  else {
    float q = (v - .5) * 2., n = noise(vec2(at.x * .9, q * 2.4 - at.w * 7.)) * .6 + noise(vec2(at.x * 3.1, q * 5. - at.w * 13.)) * .4;
    k = pow(max(1. - q, 0.), 2.2) * (.05 + .85 * smoothstep(.38, .9, n));
    line = exp(-q * 16.);
  }
  vec3 c = vec3(.05, .30, 1.) * k * 1.5 + vec3(.22, .56, 1.) * line * 2.6;
  gl_FragColor = vec4(c * at.z * dim * clamp(behind(z) * 3. + .7, 0., 1.) * clamp((z - 1.2) / 5., 0., 1.), 0.);
}` }));
    this.bend = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...o, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...view }, vertexShader, fragmentShader: `
uniform sampler2D tPicture;
varying vec4 at;
varying float z, dim;
${SEE}
void main() {
  if (at.y > 1.5)
    discard;
  float s = sin(at.y * 3.1416);
  vec2 u = gl_FragCoord.xy * texel, off = vec2(dFdx(at.y), dFdy(at.y));
  off = normalize(off + 1e-6) * s * .020 * at.z * clamp(12. / z, .2, 1.) * clamp((z - 2.) / 6., 0., 1.) * clamp(behind(z) * 2. + .5, 0., 1.);
  gl_FragColor = vec4(texture2D(tPicture, u + off).rgb * (1. + .06 * s), smoothstep(.0002, .0012, length(off)));
}` }));
    this.mesh.renderOrder = 21;
    for (const m of [this.mesh, this.bend]) {
      m.frustumCulled = false;
      m.visible = false;
    }
    this.lens();
  }
  lens() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    this.spot = new THREE.InstancedBufferAttribute(new Float32Array(LENSES * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(LENSES * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('spot', this.spot);
    g.setAttribute('kind', this.kind);
    g.instanceCount = 0;
    this.time = { value: 0 };
    // kind: RING or HEAT, strength, age 0..1.
    this.glass = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      uniforms: { ...view, time: this.time }, vertexShader: `
attribute vec4 spot, kind;
varying vec2 p;
varying vec4 k;
varying float z;
void main() {
  vec4 v = viewMatrix * vec4(spot.xyz, 1.);
  v.xy += position.xy * spot.w;
  p = position.xy;
  k = kind;
  z = -v.z;
  gl_Position = projectionMatrix * v;
}`, fragmentShader: `
uniform sampler2D tPicture;
uniform float time;
varying vec2 p;
varying vec4 k;
varying float z;
${SEE}
${NOISE}
void main() {
  float r = length(p);
  vec2 u = gl_FragCoord.xy * texel, off;
  if (k.x < .5) {
    float w = (r - k.z * .82) * 9., s = exp(-w * w) * (1. - k.z) * smoothstep(.12, .40, k.z);
    off = -p / max(r, .01) * s * .034 * k.y;
  }
  else {
    // Short waves: long ones would make the lines of the road look painted crooked.
    vec2 q = p * 9. + vec2(0., -time * 13.);
    off = (vec2(noise(q), noise(q + 31.)) - .5) * .008 * k.y * smoothstep(1., .25, r);
  }
  // Where the light is bent at all, the bent picture takes the place of the straight one: half and half would show everything twice.
  off *= clamp(behind(z) * 2., 0., 1.) * clamp((z - .8) / 2., 0., 1.);
  gl_FragColor = vec4(texture2D(tPicture, u + off).rgb, smoothstep(.0002, .0012, length(off)));
}` }));
    this.glass.frustumCulled = false;
    this.glass.visible = false;
  }
  // Starts a Break at a car. It goes along with the car's speed (vx, vz), or a fast one would outrun it. R: how far it reaches, m.
  start(x, y, z, R, node, vx, vz) {
    if (this.list.length >= WAVES)
      this.list.shift();
    this.list.push({ x, y, z, vx, vz, R, node, t: 0, turn: Math.random() * 6.283, around: new Float32Array(SIDES + 1).fill(y) });
  }
  // A lens for this frame only.
  bendAt(kind, x, y, z, size, strength, age = 0) {
    if (this.low || this.lenses >= LENSES)
      return;
    this.spot.setXYZW(this.lenses, x, y, z, size);
    this.kind.setXYZW(this.lenses++, kind, strength, age, 0);
  }
  bending() { return this.bend.visible || this.glass.visible; }
  // onFront(x, y, z, dx, dz, share): called along the front of every wave, so that dust can rise there.
  update(dt, ribbons, onFront) {
    this.time.value = (this.time.value + dt) % 100;
    const { tr, L, data, look } = this;
    this.list = this.list.filter(w => (w.t += dt) < TIME);
    for (let k = 0; k < WAVES; k++) {
      const w = this.list[k], base = k * (SIDES + 1) * ROWS;
      if (!w) {
        for (let i = this.gone[k] ? Infinity : 0; i < (SIDES + 1) * ROWS; i++)
          data.setXYZ(base + i, 0, -1e4, 0);
        this.gone[k] = true;
        continue;
      }
      this.gone[k] = false;
      const slow = Math.exp(-1.1 * dt);
      w.vx *= slow;
      w.vz *= slow;
      w.x += w.vx * dt;
      w.z += w.vz * dt;
      w.node = place(tr, w.x, w.z, w.node, L).i;
      w.y = height(tr, L.i + L.f, Math.max(-tr.wall, Math.min(tr.wall, L.d)), true);
      const q = w.t / TIME, far = 1.6 + (w.R - 1.6) * (1 - (1 - q) ** 1.8), strength = (1 - q) ** .8 * Math.min(1, q * 12),
        deep = Math.min(far - .5, 4.5), tall = 1.5 - q * .5;
      for (let i = 0; i <= SIDES; i++) {
        const a = i / SIDES * 6.2832, s = Math.sin(a), c = Math.cos(a), x = w.x + s * far, z = w.z + c * far;
        if (i % STEP === 0) {
          place(tr, x, z, w.node, L);
          const off = Math.abs(L.i - w.node), near = off * tr.ds < 60 || tr.N - off < 40;
          w.around[i] = near ? height(tr, L.i + L.f, Math.max(-tr.wall, Math.min(tr.wall, L.d)), true) : w.y;
        }
      }
      for (let i = 0; i < SIDES; i++) {
        const u = i % STEP / STEP, a = i - i % STEP;
        w.around[i] = w.around[a] + (w.around[a + STEP] - w.around[a]) * u;
      }
      for (let i = 0; i <= SIDES; i++) {
        const a = i / SIDES * 6.2832, s = Math.sin(a), c = Math.cos(a), y = w.around[i] + .06, o = base + i * ROWS, near = far - deep,
          along = a * w.R;
        const yn = y + (w.y + .06 - y) * deep / far;
        data.setXYZ(o, w.x + s * near, yn, w.z + c * near);
        data.setXYZ(o + 1, w.x + s * far, y, w.z + c * far);
        data.setXYZ(o + 2, w.x + s * (far + .35), y + tall * .45, w.z + c * (far + .35));
        data.setXYZ(o + 3, w.x + s * (far + .10), y + tall, w.z + c * (far + .10));
        data.setXYZ(o + 4, w.x + s * far, y, w.z + c * far);
        data.setXYZ(o + 5, w.x + s * (far + GLOW), y + (y - yn) / deep * GLOW, w.z + c * (far + GLOW));
        for (let j = 0; j < ROWS; j++)
          look.setXYZW(o + j, along, ACROSS[j], strength, w.t);
        if (i < SIDES && i % STEP === 0)
          onFront(w.x + s * far, y, w.z + c * far, s, c, q);
      }
      this.rays(w, far, q, strength, ribbons);
    }
    const on = this.list.length > 0;
    this.mesh.visible = on;
    this.bend.visible = on && !this.low;
    data.needsUpdate = look.needsUpdate = on;
    this.glass.visible = this.lenses > 0;
    this.glass.geometry.instanceCount = this.lenses;
    this.spot.needsUpdate = this.kind.needsUpdate = this.lenses > 0;
    this.lenses = 0;
  }
  // Streaks low over the road that run ahead of the ring, each a little out of step.
  rays(w, far, q, strength, ribbons) {
    for (let i = 0; i < RAYS; i++) {
      const own = .80 + .42 * ((i * 7) % RAYS) / RAYS, a = w.turn + (i + Math.sin(i * 5.3) * .4) / RAYS * 6.2832, s = Math.sin(a),
        c = Math.cos(a), tip = far * own, long = (.7 + 2.2 * (1 - q)) * own * Math.min(1, q * 7);
      const y = w.around[(Math.round(a / 6.2832 * SIDES) % SIDES + SIDES) % SIDES] + .16 + .5 * ((i * 5) % 7) / 7, k = strength * 3.2;
      for (const [j, share] of [0, .12, .4, .7, 1].entries()) {
        const r = Math.max(.6, tip - long * share), f = j && (1 - share) ** 1.5;
        ribbons.point(w.x + s * r, y, w.z + c * r, .030 * (1 - share * .6), .30 * k * f, .62 * k * f, k * f);
      }
      ribbons.cut();
    }
  }
  dispose() {
    this.geometry.dispose();
    this.glass.geometry.dispose();
    for (const m of [this.mesh, this.bend, this.glass])
      m.material.dispose();
  }
}
