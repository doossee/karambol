import * as THREE from 'three';
import { ITEMS } from '../shared/cars.js';
import { height, newPlace, place } from '../shared/surface.js';
import { own } from './assets.js';
import { card, GLOW } from './fxcards.js';
import { CORNER, SEE, view } from './fxpass.js';
import { glyph } from './kit.js';

const MANY = 28;
const REACH = 330;
const R = .74;
const FLASH = card({ clip: GLOW, life: .2, size: [1, 1.8], alpha: 1, show: 0, fade: 0, drag: 0 });
const MOTE = card({ clip: GLOW, life: .5, size: [.15, .03], alpha: 1, show: 0, fade: .3, drag: 2.6 });

// All eight signs, white on nothing, four in a row.
function signs() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d');
  for (let k = 0; k < 8; k++) {
    x.save();
    x.translate((k % 4) * 256 + 28, (k >> 2) * 256 + 28);
    x.scale(2, 2);
    glyph(x, k, '#fff');
    x.restore();
  }
  const t = own(new THREE.CanvasTexture(c));
  t.anisotropy = 4;
  return t;
}

// The balls to pick up: polished black balls that carry their sign towards whoever looks at them, with a ring of light on the road
// and a thin beam, so that they are seen from far. Only the nearest ones are drawn, all in two draw calls.
export class Picks {
  constructor(race, fx) {
    const { tr } = race, L = newPlace(), up = new THREE.Vector3(), side = new THREE.Vector3(), nose = new THREE.Vector3();
    this.race = race;
    this.fx = fx;
    this.time = { value: 0 };
    this.list = tr.balls.map((b, j) => {
      place(tr, b.x, b.z, b.s, L);
      const s = L.i + L.f, h = (a, c) => height(tr, s + a / tr.ds, L.d + c, true), y = h(0, 0);
      nose.set(L.tx, (h(1.2, 0) - h(-1.2, 0)) / 2.4, L.tz).normalize();
      side.set(L.tz, -(h(0, 1.2) - h(0, -1.2)) / 2.4, -L.tx).normalize();
      up.crossVectors(nose, side).normalize();
      side.crossVectors(up, nose);
      return { x: b.x, y: b.y, z: b.z, kind: -1, size: 0, t: j * 1.7, far: 0,
        floor: new THREE.Matrix4().makeBasis(side, up, nose).setPosition(b.x, y + .05, b.z), tint: new THREE.Color() };
    });
    const pick = () => new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.pick = pick();
    this.tint = pick();
    this.ball = this.solid();
    this.shine = this.light(fx.light.uniforms);
    for (const m of [this.ball, this.shine]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
    }
    race.scene.add(this.ball);
    fx.scene.add(this.shine);
    this.m = new THREE.Matrix4();
    this.shown = [];
  }
  solid() {
    const g = new THREE.SphereGeometry(R, 36, 24),
      m = new THREE.MeshPhysicalMaterial({ color: '#07080a', roughness: .16, clearcoat: 1, clearcoatRoughness: .02 });
    g.setAttribute('pick', this.pick);
    g.setAttribute('tint', this.tint);
    // pick: kind, seconds, strength.
    m.onBeforeCompile = s => {
      s.uniforms.signs = { value: signs() };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 pick, tint;
varying vec4 vPick;
varying vec3 vTint, vOut, vEye;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vPick = pick;
vTint = tint.rgb;
vOut = normal;
vEye = normalize(cameraPosition - (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D signs;
varying vec4 vPick;
varying vec3 vTint, vOut, vEye;`).replace('#include <emissivemap_fragment>', `
{
  vec3 n = normalize(vOut), e = normalize(vEye);
  // It sways a little while it looks at the eye.
  float w = sin(vPick.y * 1.3) * .22;
  e = normalize(vec3(e.x * cos(w) + e.z * sin(w), e.y + .04 * sin(vPick.y * 1.9), e.z * cos(w) - e.x * sin(w)));
  vec3 r = normalize(cross(vec3(0., 1., 0.), e)), u = cross(e, r);
  vec2 q = vec2(dot(n, r), dot(n, u));
  float f = dot(n, e), d = length(q), aa = fwidth(d) + .004, rim = 1. - max(dot(normal, normalize(vViewPosition)), 0.);
  vec2 g = q / 1.24 + .5, tile = vec2(.25, .5);
  float sign = 0.;
  // The slopes are taken before the branch, or a thin line shows where it ends.
  vec2 gx = dFdx(g) * tile, gy = dFdy(g) * tile;
  if (f > 0. && all(greaterThan(g, vec2(0.))) && all(lessThan(g, vec2(1.))))
    sign = textureGrad(signs, (vec2(mod(vPick.x, 4.), 1. - floor(vPick.x / 4.)) + clamp(g, .01, .99)) * tile, gx, gy).a;
  float ring = smoothstep(.028 + aa, .028, abs(d - .74)) * step(0., f);
  // Two thin bands wander over the back of the ball.
  vec3 a1 = normalize(vec3(sin(vPick.y * 1.1), .55, cos(vPick.y * 1.1))), a2 = normalize(vec3(cos(vPick.y * .8), -.7, sin(vPick.y * .8)));
  float band = (smoothstep(.05, .015, abs(dot(n, a1))) + smoothstep(.05, .015, abs(dot(n, a2)))) * smoothstep(.72, .86, max(d, step(f, 0.)));
  totalEmissiveRadiance += vec3(1.) * sign * 2.6 + vTint * (ring * 3.4 + band * 2.2 + pow(max(rim, 0.), 2.6) * 1.7 + .035);
}`);
    };
    m.customProgramCacheKey = () => 'pick';
    const mesh = new THREE.InstancedMesh(g, m, MANY);
    mesh.castShadow = true;
    return mesh;
  }
  // The ring on the road and the beam: a flat quad and an upright one that turns to the eye.
  light(light) {
    const g = new THREE.BufferGeometry();
    const corners = [-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1, -1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners), 3));
    g.setAttribute('part', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 1, 1, 1, 1]), 1));
    g.setAttribute('pick', this.pick);
    g.setAttribute('tint', this.tint);
    g.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
    const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { ...view, fogAt: light.fogAt },
      vertexShader: `
attribute float part;
attribute vec4 pick, tint;
uniform vec2 fogAt;
varying vec4 at;
varying vec3 c;
varying float z;
${CORNER}
void main() {
  vec4 o = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.), v;
  if (part < .5) {
    v = viewMatrix * modelMatrix * instanceMatrix * vec4(position * 2.1, 1.);
    v.xyz *= .988;
    at = vec4(position.xz, 0., pick.y);
  }
  else {
    vec3 e = cameraPosition - o.xyz, r = normalize(vec3(e.z, 0., -e.x));
    v = viewMatrix * vec4(o.xyz + r * position.x * .55 + vec3(0., position.y * 6.5, 0.), 1.);
    at = vec4(position.xy, 1., pick.y);
  }
  z = -v.z;
  gl_Position = projectionMatrix * v;
  // Far away the ring lies too flat to be seen: there the beam takes over.
  c = tint.rgb * pick.z * corner(gl_Position) * (1. - smoothstep(fogAt.x, fogAt.y, z)) * (part < .5 ? 1. : .25 + 1.1 * smoothstep(25., 130., z));
}`,
      fragmentShader: `
varying vec4 at;
varying vec3 c;
varying float z;
${SEE}
void main() {
  float k;
  if (at.z < .5) {
    float r = length(at.xy), e = fwidth(r) + .008, beat = fract(at.w * .55), a = atan(at.y, at.x);
    float gaps = smoothstep(.0, .06, abs(fract(a / 6.2832 * 3. + at.w * .11) - .5) - .03);
    k = smoothstep(.022 + e, .022, abs(r - .60)) * gaps * 1.9
      + smoothstep(.05, 0., abs(r - .3 - beat * .65)) * (1. - beat) * .5
      + pow(max(0., 1. - r), 1.6) * .75;
    // Cars and hills in front of it hide the ring.
    k *= clamp(behind(z) * 2. + 1., 0., 1.);
  }
  else {
    float x = at.x * at.x, y = at.y;
    k = ((1. - x) * (1. - x) * .16 + exp(-x * 40.) * .5) * (1. - y) * (1. - y) * clamp(behind(z) * 2. + .5, 0., 1.);
  }
  gl_FragColor = vec4(c * k, 0.);
}`,
    }), MANY);
    mesh.renderOrder = 3;
    return mesh;
  }
  // kinds: what lies at each place of the track, -1 for nothing.
  set(kinds) {
    this.list.forEach((o, j) => {
      if (kinds[j] >= 0 && kinds[j] !== o.kind) {
        o.tint.set(ITEMS[kinds[j]].color);
        if (o.kind < 0)
          o.size = 0;
      }
      o.kind = kinds[j];
    });
  }
  // Taken by a car: light bursts out of the ball and flies along with it.
  taken(j, kind, c) {
    const { cards, light, sparks } = this.fx, o = this.list[j], tint = o.tint.set(ITEMS[kind].color).toArray();
    const vx = c?.fx.vx || 0, vz = c?.fx.vz || 0;
    o.kind = -1;
    cards.add(FLASH, o.x, o.y, o.z, vx * .7, 0, vz * .7, 1.7, 4, 1, tint);
    light.flash(o.x, o.y, o.z, 9, tint, 5, .3);
    sparks.burst(34, o.x, o.y, o.z, o.y - 1.25, 9, vx * .75, 2.5, vz * .75, tint, .6, .011);
    if (!c)
      return;
    // A ring of lights across the way of the car closes around it.
    const G = c.g.position, t = .38, rx = -Math.cos(c.vh), rz = Math.sin(c.vh);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * 6.283, w = Math.cos(a) * 1.6, x = o.x + rx * w, y = o.y + Math.sin(a) * 1.1, z = o.z + rz * w;
      cards.add(MOTE, x, y, z, vx + (G.x - x) / t * 1.4, (G.y + .7 - y) / t, vz + (G.z - z) / t * 1.4, 1, 5, 1, tint);
    }
  }
  update(dt) {
    const { list, shown, m, pick, tint, ball, shine } = this, eye = this.race.cam.position;
    shown.length = 0;
    for (const o of list) {
      o.t += dt;
      if (o.kind < 0)
        continue;
      o.size = Math.min(1, o.size + dt * 3.2);
      o.far = Math.hypot(o.x - eye.x, o.z - eye.z);
      if (o.far < REACH)
        shown.push(o);
    }
    shown.sort((a, b) => a.far - b.far);
    const n = Math.min(MANY, shown.length);
    for (let i = 0; i < n; i++) {
      const o = shown[i], q = o.size, pop = q * (1 + Math.sin(q * 3.1416) * .35), seen = Math.min(1, (REACH - o.far) / 60);
      m.makeScale(pop, pop, pop).setPosition(o.x, o.y + Math.sin(o.t * 2.1) * .09, o.z);
      ball.setMatrixAt(i, m);
      shine.setMatrixAt(i, o.floor);
      pick.setXYZW(i, o.kind, o.t, q * seen, 0);
      tint.setXYZW(i, o.tint.r, o.tint.g, o.tint.b, 1);
    }
    for (const o of [ball, shine]) {
      o.count = n;
      o.visible = n > 0;
      o.instanceMatrix.needsUpdate = true;
    }
    pick.needsUpdate = tint.needsUpdate = true;
  }
  dispose() {
    for (const o of [this.ball, this.shine]) {
      o.geometry.dispose();
      o.material.dispose();
      o.dispose();
    }
  }
}
