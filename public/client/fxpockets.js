import * as THREE from 'three';
import { height, newPlace, place } from '../shared/surface.js';
import { CORNER, SEE, view } from './fxpass.js';

const MANY = 36;
const TALL = 2.3;

// Pockets lying on the road: a brass ring around a deep well, and a curtain of light over it, because a flat hole is seen too late at speed.
export class Pockets {
  constructor(race, light) {
    this.tr = race.tr;
    this.list = [];
    this.L = newPlace();
    this.uniforms = { time: { value: 0 } };
    const shared = { ...view, ...light, ...this.uniforms };
    this.hole = this.many(new THREE.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2), {
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: shared,
      vertexShader: `
uniform vec2 fogAt;
varying vec3 p, eye;
varying float fog;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.), v = viewMatrix * w;
  p = position;
  // Transposed instead of inverted: the instance only turns and scales evenly, and the length does not matter.
  eye = (w.xyz - cameraPosition) * mat3(m);
  fog = smoothstep(fogAt.x, fogAt.y, -v.z);
  v.xyz *= .985;
  gl_Position = projectionMatrix * v;
}`,
      fragmentShader: `
uniform vec3 sunCol, upCol, sideCol, hazeCol;
uniform float time;
varying vec3 p, eye;
varying float fog;
const float R = 1.92;
void main() {
  float r = length(p.xz), e = fwidth(r) * 1.2;
  if (r > 2.68)
    discard;
  vec3 d = normalize(eye), c;
  float a = 1.;
  if (r < R) {
    // Follows the look down into the well until it meets the wall or the bottom.
    vec2 q = p.xz, g = d.xz;
    float A = max(dot(g, g), 1e-5), B = dot(q, g), t = (-B + sqrt(max(B * B - A * (r * r - R * R), 0.))) / A, deep = -d.y * t;
    vec2 at = q + g * t;
    float u = atan(at.y, at.x) * 9., net = 0.;
    vec2 k = abs(fract(vec2(u + deep * 5., u - deep * 5.) * .5) - .5);
    net = smoothstep(.10, .03, min(k.x, k.y));
    float glow = exp(-deep * 1.9);
    c = vec3(1., .07, .42) * (glow * glow * 3.2 + net * glow * 1.6) + sideCol * .05 * glow;
    if (deep > 1.5)
      c = vec3(.004, .002, .004);
    c += vec3(1., .10, .50) * 6. * smoothstep(R - .10 - e, R - .04, r);
  }
  else {
    // The brass ring: a rounded profile that catches sun and sky, with a mark at every eighth.
    float w = (r - R) / .42, slope = (w - .45) * 1.7;
    vec3 n = normalize(vec3(p.x / r * slope, 1., p.z / r * slope)), f = reflect(d, n);
    float up = clamp(f.y, 0., 1.), mark = smoothstep(.955, .985, cos(atan(p.z, p.x) * 8.)) * smoothstep(.2, .3, w) * (1. - smoothstep(.62, .72, w));
    c = mix(vec3(.80, .50, .17), vec3(1., .85, .55), up * up) * (mix(sideCol, upCol, up) * 1.1 + sunCol * (.25 * n.y + pow(up, 24.) * 2.));
    c = mix(c, vec3(1., .10, .50) * 5., mark);
    a = 1. - smoothstep(R + .42 - e, R + .42 + e, r);
    // Its shadow on the road.
    c *= a;
    a = max(a, (1. - smoothstep(2.34, 2.68, r)) * .5);
  }
  gl_FragColor = vec4(mix(c, hazeCol * a, fog), a);
}`,
    });
    this.curtain = this.many(new THREE.CylinderGeometry(2.05, 1.98, TALL, 48, 1, true).translate(0, TALL / 2, 0), {
      side: THREE.DoubleSide,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: shared,
      vertexShader: `
uniform vec2 fogAt;
varying vec3 at;
varying vec2 u;
varying float k;
${CORNER}
void main() {
  vec4 v = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * v;
  vec3 n = normalize(mat3(viewMatrix) * mat3(instanceMatrix) * vec3(normal.x, 0., normal.z));
  // How deep the look goes through the column: nothing at its outline, so that it reads as light and not as a tin.
  float deep = abs(dot(n, normalize(vec3(v.x, 0., v.z))));
  at = vec3(deep, position.y / ${TALL.toFixed(1)}, -v.z);
  u = uv;
  // Far away it burns brighter: at two hundred an hour eighty metres are a second and a half.
  k = (1. - smoothstep(fogAt.x, fogAt.y, -v.z)) * corner(gl_Position) * mix(.55, 2.1, smoothstep(12., 80., -v.z));
}`,
      fragmentShader: `
uniform float time;
varying vec3 at;
varying vec2 u;
varying float k;
${SEE}
void main() {
  float y = at.y, fade = (1. - y) * (1. - y), turn = u.x * 6.2832, rise = fract(y * 1.3 - time * .8),
    ring = smoothstep(.70, .97, rise) * (1. - smoothstep(.97, 1., rise));
  float rays = .5 + .5 * sin(turn * 7. + time * .7) * sin(turn * 11. - time * .5), foot = exp(-y * 11.);
  // Squared twice: the film shows weak light well, and a column that ends in a line is a tin again.
  float deep = at.x * at.x, v = deep * deep * (fade * (.24 + .60 * rays) + ring * fade * .5 + foot * .8);
  gl_FragColor = vec4(vec3(1., .09, .46) * v * 1.7 * k * clamp(behind(at.z) * 4. + .5, 0., 1.), 0.);
}`,
    });
    this.hole.renderOrder = 2;
    this.curtain.renderOrder = 22;
    this.m = new THREE.Matrix4();
    this.x = new THREE.Vector3();
    this.y = new THREE.Vector3();
    this.z = new THREE.Vector3();
  }
  many(geometry, o) {
    const m = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, ...o }), MANY);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.count = 0;
    m.visible = false;
    return m;
  }
  // Lays a pocket at a point of the road; returns its record for remove().
  lay(x, z, node) {
    const { tr, L } = this, at = place(tr, x, z, node, L), s = L.i + L.f, h = (a, b) => height(tr, s + a / tr.ds, L.d + b, true);
    const y = height(tr, s, L.d, true), along = (h(1.6, 0) - h(-1.6, 0)) / 3.2, across = (h(0, 1.6) - h(0, -1.6)) / 3.2;
    // The road here: along the track and to its right, both on the surface.
    const p = { x, y: Math.max(y, (h(1.6, 0) + h(-1.6, 0)) / 2) + .03, z, t: 0, away: 0, tx: at.tx, tz: at.tz, along, across };
    this.list.push(p);
    return p;
  }
  remove(p) {
    p.away ||= .001;
  }
  update(dt) {
    this.uniforms.time.value = (this.uniforms.time.value + dt) % 1000;
    const { list, m, x, y, z } = this;
    let n = 0;
    for (const p of list) {
      p.t += dt;
      if (p.away)
        p.away += dt;
      if (n >= MANY || p.away > .22)
        continue;
      const q = Math.min(1, p.t / .32), size = Math.max(.001, (1 - (1 - q) ** 3 * (1 - 1.7 * q)) * (1 - p.away / .22));
      z.set(p.tx, p.along, p.tz).normalize();
      x.set(p.tz, -p.across, -p.tx).normalize();
      y.crossVectors(z, x).normalize();
      x.crossVectors(y, z);
      m.makeBasis(x.multiplyScalar(size), y.multiplyScalar(size), z.multiplyScalar(size)).setPosition(p.x, p.y, p.z);
      this.hole.setMatrixAt(n, m);
      this.curtain.setMatrixAt(n++, m);
    }
    this.list = list.filter(p => p.away <= .22);
    for (const o of [this.hole, this.curtain]) {
      o.count = n;
      o.visible = n > 0;
      o.instanceMatrix.needsUpdate = true;
    }
  }
  dispose() {
    for (const o of [this.hole, this.curtain]) {
      o.geometry.dispose();
      o.material.dispose();
      o.dispose();
    }
  }
}
