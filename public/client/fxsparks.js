import * as THREE from 'three';
import { CORNER, SEE, view } from './fxpass.js';

const FLOATS = 16;
export const HOT = [1, .42, .12];

const vertexShader = `
attribute vec4 born, fly, look, tint;
uniform float time, bright;
uniform vec3 ride;
uniform vec2 half2;
varying vec3 c;
varying vec3 at;
${CORNER}
// Where a spark is t seconds after its birth: it falls, bounces once off the road and then slides on. look.x: height of the road.
vec3 way(float t) {
  float h = max(born.y - look.x, 0.), t1 = (fly.y + sqrt(fly.y * fly.y + 19.6 * h)) / 9.8, s = min(t, t1);
  float side = (1. - exp(-.9 * s)) / .9, y = h + fly.y * s - 4.9 * s * s;
  if (t > t1) {
    float up = (9.8 * t1 - fly.y) * .36, u = t - t1, w = min(u, up / 4.9);
    side += (1. - exp(-2.2 * u)) / 2.2 * exp(-.9 * t1) * .62;
    y = up * w - 4.9 * w * w;
  }
  return vec3(born.x + fly.x * side, look.x + y + .015, born.z + fly.z * side);
}
void main() {
  float t = time - born.w, q = t / fly.w;
  gl_Position = vec4(2., 2., 2., 1.);
  c = at = vec3(0.);
  if (q < 0. || q > 1.)
    return;
  // The streak a camera would catch: where the spark was a moment ago as seen from the moving eye.
  bool glass = look.z < .3;
  float open = min(t + .004, glass ? .0015 : .017);
  vec3 a = (viewMatrix * vec4(way(t), 1.)).xyz, b = (viewMatrix * vec4(way(max(0., t - open)) + ride * open, 1.)).xyz;
  if (a.z > -.5)
    return;
  if (b.z > -.45)
    b = a + (b - a) * (a.z + .45) / (a.z - b.z);
  vec4 A = projectionMatrix * vec4(a, 1.), B = projectionMatrix * vec4(b, 1.);
  vec2 d = (A.xy / A.w - B.xy / B.w) * half2;
  float l = length(d);
  d = l > .01 ? d / l : vec2(0., 1.);
  // Never thinner than a pixel, what is missing in width is taken off the brightness; and never a beam right before the eye.
  float real = look.y * projectionMatrix[1][1] * half2.y / -a.z, wide = clamp(real, 1., half2.y * .004);
  vec4 p = position.y > 0. ? A : B;
  p.xy += (vec2(-d.y, d.x) * position.x * (position.y > 0. ? 1. : max(.3, .6 / wide)) + d * (position.y > 0. ? 1. : -1.)) * wide / half2 * p.w;
  gl_Position = p;
  float h = look.z * (1. - q) * (.75 + .25 * sin(born.w * 977. + t * 60.));
  vec3 core = tint.b > tint.r ? vec3(.35, .62, 1.) : vec3(1., .8, .55);
  c = (tint.rgb * (1.2 + 9. * h) + core * 20. * h * h * h) * clamp(.35 + .65 * real / wide, 0., 1.) * min(1., h * 6.) * corner(p) * bright;
  // Splinters of glass do not glow: they flash up when they happen to turn the right way.
  if (glass)
    c = tint.rgb * 1.5 * pow(max(.5 + .5 * sin(born.w * 977. + born.x * 31. + t * 47.), 0.), 9.) * min(1., (1. - q) * 4.)
      * clamp(real / wide, .1, 1.) * clamp((-a.z - 2.5) / 4., 0., 1.) * corner(p);
  at = vec3(position.x, position.y, -a.z);
}`;

const fragmentShader = `
varying vec3 c;
varying vec3 at;
${SEE}
void main() {
  if (behind(at.z) < -.12)
    discard;
  float w = max(0., 1. - at.x * at.x);
  gl_FragColor = vec4(c * w * w * smoothstep(-1.05, .8, at.y) * smoothstep(1.02, .72, at.y), 0.);
}`;

// Sparks: written once at birth, their whole path is worked out in the vertex shader.
export class Sparks {
  constructor(n, light) {
    this.n = n;
    this.next = 0;
    this.fresh = 0;
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(n * FLOATS), FLOATS).setUsage(THREE.DynamicDrawUsage);
    const g = this.geometry = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    ['born', 'fly', 'look', 'tint'].forEach((a, i) => g.setAttribute(a, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4)));
    this.data.array.fill(-1e3);
    g.instanceCount = n;
    this.uniforms = { time: { value: 0 }, ride: { value: new THREE.Vector3() }, half2: { value: new THREE.Vector2(700, 400) } };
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
      vertexShader,
      fragmentShader,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 30;
    this.last = -1e3;
  }
  // ground: height of the road below. wide: m. heat: 1 is white hot, below .3 it is a splinter of glass.
  add(x, y, z, vx, vy, vz, life, ground, tint = HOT, wide = .007, heat = 1) {
    const a = this.data.array, now = this.uniforms.time.value;
    let o = this.next * FLOATS;
    this.next = (this.next + 1) % this.n;
    this.fresh = Math.min(this.n, this.fresh + 1);
    this.last = Math.max(this.last, now + life);
    a[o++] = x;
    a[o++] = y;
    a[o++] = z;
    a[o++] = now;
    a[o++] = vx;
    a[o++] = vy;
    a[o++] = vz;
    a[o++] = life;
    a[o++] = ground;
    a[o++] = wide;
    a[o++] = heat;
    a[o++] = 0;
    a[o++] = tint[0];
    a[o++] = tint[1];
    a[o++] = tint[2];
  }
  // A shower in all directions around the velocity (vx, vy, vz).
  burst(count, x, y, z, ground, speed, vx = 0, vy = 0, vz = 0, tint = HOT, life = .55, wide = .007) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, up = Math.random(), s = speed * (.25 + Math.random() ** 2 * .9), r = Math.sqrt(1 - up * up * .8);
      this.add(x, y, z, vx + Math.cos(a) * s * r, vy + up * s * .7, vz + Math.sin(a) * s * r, life * (.4 + Math.random()), ground, tint,
        wide * (.6 + Math.random()), .32 + Math.random() ** 1.6 * .68);
    }
  }
  update(dt) {
    this.uniforms.time.value += dt;
    this.mesh.visible = this.uniforms.time.value < this.last;
    if (!this.fresh)
      return;
    const { data, n, next, fresh } = this, from = next - fresh;
    data.clearUpdateRanges();
    if (from < 0)
      data.addUpdateRange((from + n) * FLOATS, -from * FLOATS);
    data.addUpdateRange(Math.max(0, from) * FLOATS, (next - Math.max(0, from)) * FLOATS);
    data.needsUpdate = true;
    this.fresh = 0;
  }
  dispose() {
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}
