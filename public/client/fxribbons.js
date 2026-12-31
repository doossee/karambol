import * as THREE from 'three';
import { CORNER, NOISE, SEE, view } from './fxpass.js';

const FLOATS = 12;
// How a band looks: a soft trail, a flame that licks along its length, a hard electric thread, the tail of a thrown ball.
export const TRAIL = 0, FLAME = 1, ARC = 2, COMET = 3;

// Bands of light that turn to the eye: trails of thrown balls, flames of the exhausts, arcs of the magnet.
// They are given anew every frame: begin(), then point() for each point of a band and cut() after its last one, then end().
// Each piece between two neighbouring points is one copy of a quad. An index buffer that changes every frame would be the obvious way,
// but the graphics driver of the Mac reads such a buffer back before it draws, and waits some milliseconds for that.
export class Ribbons {
  constructor(points, light) {
    this.n = points;
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(points * FLOATS), FLOATS).setUsage(THREE.DynamicDrawUsage);
    const g = this.geometry = new THREE.InstancedBufferGeometry();
    // x: side of the band, y: 0 at the point a and 1 at the next one, b.
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    ['aSpot', 'aWay', 'aCol', 'bSpot', 'bWay', 'bCol'].forEach((a, i) =>
      g.setAttribute(a, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4)));
    g.instanceCount = 0;
    this.uniforms = { time: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { ...view, ...light, ...this.uniforms },
      vertexShader: `
attribute vec4 aSpot, aWay, aCol, bSpot, bWay, bCol;
uniform vec2 fogAt;
uniform float bright;
varying vec4 c;
varying vec3 at;
${CORNER}
void main() {
  bool next = position.y > .5;
  vec4 spot = next ? bSpot : aSpot, way = next ? bWay : aWay, col = next ? bCol : aCol;
  vec3 p = (viewMatrix * vec4(spot.xyz, 1.)).xyz, t = mat3(viewMatrix) * way.xyz, n = cross(t, p);
  float l = length(n);
  at = vec3(position.x, way.w, -p.z);
  gl_Position = projectionMatrix * vec4(p + (l > 1e-4 ? n / l : vec3(0.)) * position.x * abs(spot.w), 1.);
  // A burning tail needs more room before the eye than a thin trail, or it is a beam across the picture.
  float near = col.w > 2.5 ? clamp((-p.z - 2.) / 5., 0., 1.) : clamp((-p.z - .6) / 1.4, 0., 1.);
  c = vec4(col.rgb * bright * (1. - smoothstep(fogAt.x, fogAt.y, -p.z)) * corner(gl_Position) * near, col.w);
  // The first point of a band has a negative width: no piece leads there.
  if (bSpot.w < 0.)
    gl_Position = vec4(2., 2., 2., 1.);
}`,
      fragmentShader: `
uniform float time;
varying vec4 c;
varying vec3 at;
${SEE}
${NOISE}
void main() {
  float x = at.x * at.x, k;
  vec3 q = c.rgb;
  if (c.w < .5)
    k = (1. - x) * (1. - x) * .30 + exp(-x * 26.);
  else if (c.w < 1.5) {
    // at.y runs from the nozzle (0) to the tip (1): the tongue narrows, tears and cools.
    float n = noise(vec2(at.x * 1.7, at.y * 3.2 - time * 15.)) * .6 + noise(vec2(at.x * 3.9, at.y * 7.5 - time * 26.)) * .4;
    float w = abs(at.x) / max(1. - at.y * .8, .05), body = smoothstep(1., .15, w + n * at.y * 1.1 - .1), core = smoothstep(.75, 0., w + at.y * 1.7);
    k = 1.;
    // Blue and thin at the nozzle, a white heart, an orange tongue that thins out.
    q = q * body * pow(max(1. - at.y, 0.), 1.5) * (.55 + .8 * n) + vec3(.9, .95, 1.) * core * 1.6
      + vec3(.16, .34, 1.) * smoothstep(.30, .02, at.y) * smoothstep(1., .3, w) * 1.5;
  }
  else if (c.w < 2.5)
    k = exp(-x * 60.) * 1.6 + exp(-x * 7.) * .22;
  else {
    // at.y: 0 at the ball, 1 at the end. A bright thread in a veil that stands still in the air and tears into strands as it grows old.
    float old = at.y, n = noise(vec2(at.x * 2.1, old * 12. - time * 52.)) * .55 + noise(vec2(at.x * 4.7, old * 30. - time * 130.)) * .45;
    k = smoothstep(old * 1.1 - .22, old * 1.1 + .34, n) * (1. - x) * (1. - x) * (1. - old) * .75 + exp(-x * 34.) * pow(max(1. - old, 0.), 2.5) * 1.3;
    k *= smoothstep(0., .07, old);
    // Thin places are cooler: the other colours leave before the strongest one does.
    q *= pow(vec3(min(1., k + .15)), 1.6 * (1. - q / max(max(q.r, q.g), max(q.b, 1e-4))));
  }
  gl_FragColor = vec4(q * k * clamp(behind(at.z) * 3. + .6, 0., 1.), 0.);
}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 25;
    this.begin();
  }
  begin() {
    this.count = this.first = 0;
  }
  // wide: half the width, m. along: 0 at the start of the band, 1 at its end; only flames and comets use it.
  point(x, y, z, wide, r, g, b, style = TRAIL, along = 0) {
    if (this.count >= this.n)
      return;
    const a = this.data.array, o = this.count++ * FLOATS;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = z;
    a[o + 3] = wide;
    a[o + 7] = along;
    a[o + 8] = r;
    a[o + 9] = g;
    a[o + 10] = b;
    a[o + 11] = style;
  }
  cut() {
    const a = this.data.array, { first, count } = this;
    if (count - first < 2) {
      this.count = first;
      return;
    }
    for (let i = first; i < count; i++) {
      const p = Math.max(first, i - 1) * FLOATS, q = Math.min(count - 1, i + 1) * FLOATS, o = i * FLOATS;
      for (let k = 0; k < 3; k++)
        a[o + 4 + k] = a[q + k] - a[p + k];
    }
    a[first * FLOATS + 3] = -Math.max(1e-6, a[first * FLOATS + 3]);
    this.first = count;
  }
  end(dt) {
    this.uniforms.time.value = (this.uniforms.time.value + dt) % 50;
    const { data, first } = this;
    this.mesh.visible = first > 1;
    this.geometry.instanceCount = Math.max(0, first - 1);
    data.clearUpdateRanges();
    data.addUpdateRange(0, first * FLOATS);
    data.needsUpdate = first > 1;
  }
  dispose() {
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}
