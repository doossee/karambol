import * as THREE from 'three';
import { height } from '../shared/surface.js';
import { NOISE, view } from './fxpass.js';

const FLOATS = 8;
const PIECE = .42;
// What a mark is made of: rubber on a hard road, a rut in loose ground, soot of an explosion.
export const RUBBER = 0, RUT = 1, SOOT = 2;

// Tyre marks and scorched patches of the whole race: a ring of quads that lie on the road. They only multiply the colour below them,
// because the alpha of the picture holds how wet the road is.
export class Marks {
  constructor(n, light, wet) {
    this.n = n;
    this.next = 0;
    this.fresh = 0;
    this.total = 0;
    this.data = new THREE.InterleavedBuffer(new Float32Array(n * 4 * FLOATS), FLOATS).setUsage(THREE.DynamicDrawUsage);
    const g = this.geometry = new THREE.BufferGeometry(), ix = new Uint32Array(n * 6);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(this.data, 3, 0));
    g.setAttribute('look', new THREE.InterleavedBufferAttribute(this.data, 4, 3));
    g.setAttribute('kind', new THREE.InterleavedBufferAttribute(this.data, 1, 7));
    for (let i = 0; i < n; i++)
      ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    this.uniforms = { total: { value: 0 }, many: { value: n } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { ...light, ...this.uniforms, tNoise: view.tNoise, wet: { value: wet } },
      vertexShader: `
attribute vec4 look;
attribute float kind;
uniform float total, many;
uniform vec2 fogAt;
varying vec3 at;
varying vec2 w;
varying float strength;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.);
  // Pulled towards the eye: an offset in depth alone would sink into the road far away.
  p.xyz *= .9925;
  gl_Position = projectionMatrix * p;
  at = vec3(look.xy, kind);
  w = position.xz;
  // The oldest tenth of the ring fades before it is written over.
  strength = look.z * clamp((many - (total - look.w)) / (many * .1), 0., 1.) * (1. - smoothstep(fogAt.x, fogAt.y, -p.z));
}`,
      fragmentShader: `
uniform float wet;
varying vec3 at;
varying vec2 w;
varying float strength;
${NOISE}
void main() {
  float x = abs(at.x), grain = noise(w * 23.), k = 0.;
  vec3 c = vec3(1.);
  if (at.z < .5) {
    // Rubber: heavier at the shoulders of the tyre, with fine lines from the tread and gaps where the asphalt lies low.
    float edge = 1. - smoothstep(.78, 1., x), body = .62 + .38 * smoothstep(.35, .8, x);
    float lines = .78 + .22 * smoothstep(-.2, .5, sin(at.x * 21.) + noise(vec2(at.x * 9., at.y * 1.3)) - .5);
    k = strength * edge * body * lines * (.62 + .5 * smoothstep(.15, .75, grain + strength * .35)) * (1. - wet * .65);
    c = mix(vec3(1.), vec3(.16, .155, .15), clamp(k, 0., .9));
  }
  else if (at.z < 1.5) {
    // A rut: pressed and darker in the middle, a lighter crumbled rim along both sides.
    float bed = 1. - smoothstep(.5, .74, x + (grain - .5) * .25), rim = smoothstep(.55, .75, x) * (1. - smoothstep(.82, 1., x + (grain - .5) * .2));
    float lugs = .85 + .15 * sin(at.y * 24.) * bed;
    c = vec3(1.) - strength * bed * lugs * vec3(.40, .42, .44) + strength * rim * .22;
  }
  else {
    float r = length(at.xy), a = atan(at.y, at.x), rays = noise(vec2(a * 5., r * 2.)) * .5 + noise(vec2(a * 14., r * 3.)) * .3;
    k = strength * (1. - smoothstep(.25, 1., r + rays * .55 - .2)) * (.72 + .28 * grain);
    c = mix(vec3(1.), vec3(.10, .095, .09), clamp(k, 0., .93));
  }
  gl_FragColor = vec4(c, 1.);
}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }
  corner(o, x, y, z, u, v, strength, kind) {
    const a = this.data.array;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = z;
    a[o + 3] = u;
    a[o + 4] = v;
    a[o + 5] = strength;
    a[o + 6] = this.total;
    a[o + 7] = kind;
  }
  quad() {
    const o = this.next * 4 * FLOATS;
    this.next = (this.next + 1) % this.n;
    this.fresh = Math.min(this.n, this.fresh + 1);
    this.total++;
    return o;
  }
  // One wheel at one moment. w: its own record { on } kept by the caller. (rx, rz): unit vector across the tyre. strength 0 ends the mark.
  wheel(w, x, y, z, rx, rz, half, strength, kind) {
    if (strength < .02) {
      w.on = false;
      return;
    }
    const lx = x - rx * half, lz = z - rz * half, qx = x + rx * half, qz = z + rz * half;
    if (w.on) {
      const step = Math.hypot(x - w.x, z - w.z);
      if (step < PIECE)
        return;
      if (step < 6 && w.kind === kind) {
        const o = this.quad(), along = w.along + step;
        this.corner(o, w.lx, w.y, w.lz, -1, w.along, w.strength, kind);
        this.corner(o + FLOATS, w.qx, w.y, w.qz, 1, w.along, w.strength, kind);
        this.corner(o + 2 * FLOATS, lx, y, lz, -1, along, strength, kind);
        this.corner(o + 3 * FLOATS, qx, y, qz, 1, along, strength, kind);
        w.along = along;
      }
    }
    else {
      w.on = true;
      w.along = Math.random() * 40;
      // A mark begins softly.
      strength *= .15;
    }
    w.x = x;
    w.y = y;
    w.z = z;
    w.lx = lx;
    w.lz = lz;
    w.qx = qx;
    w.qz = qz;
    w.strength = strength;
    w.kind = kind;
  }
  // Soot on the road around a place of the track. L: from place(). size: radius, m.
  scorch(tr, L, size, strength) {
    const N = 6, X = [], turn = Math.random() * 6.283, c = Math.cos(turn), s = Math.sin(turn);
    const row = L.i + L.f;
    for (let j = 0; j <= N; j++)
      for (let k = 0; k <= N; k++) {
        const u = k / N * 2 - 1, v = j / N * 2 - 1, along = v * size, d = L.d + u * size, sn = row + along / tr.ds;
        const i = (Math.floor(sn) % tr.N + tr.N) % tr.N, f = sn - Math.floor(sn), b = (i + 1) % tr.N;
        const tx = tr.TX[i] + (tr.TX[b] - tr.TX[i]) * f, tz = tr.TZ[i] + (tr.TZ[b] - tr.TZ[i]) * f;
        X.push([tr.X[i] + (tr.X[b] - tr.X[i]) * f - tz * d, height(tr, sn, d, true), tr.Z[i] + (tr.Z[b] - tr.Z[i]) * f + tx * d,
          u * c - v * s, u * s + v * c, Math.abs(d) > tr.wall ? 0 : strength]);
      }
    for (let j = 0; j < N; j++)
      for (let k = 0; k < N; k++) {
        const o = this.quad();
        [X[j * (N + 1) + k], X[j * (N + 1) + k + 1], X[(j + 1) * (N + 1) + k],
          X[(j + 1) * (N + 1) + k + 1]].forEach((p, i) => this.corner(o + i * FLOATS, ...p, SOOT));
      }
  }
  update() {
    if (!this.fresh)
      return;
    const { data, n, next, fresh } = this, from = next - fresh, size = 4 * FLOATS;
    this.mesh.visible = true;
    this.uniforms.total.value = this.total;
    this.geometry.setDrawRange(0, Math.min(this.total, n) * 6);
    data.clearUpdateRanges();
    if (from < 0)
      data.addUpdateRange((from + n) * size, -from * size);
    data.addUpdateRange(Math.max(0, from) * size, (next - Math.max(0, from)) * size);
    data.needsUpdate = true;
    this.fresh = 0;
  }
  dispose() {
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}
