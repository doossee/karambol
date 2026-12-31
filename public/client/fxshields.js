import * as THREE from 'three';
import { CORNER, SEE, view } from './fxpass.js';
import { MAIN } from './mirror.js';

// A dome over the car: from above nearly a rectangle, upright at the foot, round over the roof. Unit size; the car gives it its measures.
function shell() {
  const g = new THREE.SphereGeometry(1, 72, 26, 0, Math.PI * 2, 0, Math.PI * .52), P = g.attributes.position, N = g.attributes.normal;
  const around = .62, over = .76, k = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < P.count; i++) {
    const r = Math.max(1e-4, Math.hypot(P.getX(i), P.getZ(i))), wide = r ** over;
    const x = k(P.getX(i) / r, around) * wide, y = k(P.getY(i), over), z = k(P.getZ(i) / r, around) * wide;
    P.setXYZ(i, x, y, z);
    // The normal of the surface (|x|^a + |z|^a)^(b/a) + |y|^b = 1.
    const a = 2 / around, b = 2 / over, s = Math.max(1e-6, Math.abs(x) ** a + Math.abs(z) ** a) ** (b / a - 1);
    N.setXYZ(i, s * k(x, a - 1), k(y, b - 1), s * k(z, a - 1));
  }
  return g;
}

const vertexShader = `
uniform vec3 size;
varying vec3 q, n, v;
varying float dim, roof;
${CORNER}
void main() {
  q = position * size;
  vec4 p = modelViewMatrix * vec4(q, 1.);
  v = p.xyz;
  vec3 facing = normalize(normal / size);
  roof = facing.y;
  n = normalMatrix * facing;
  gl_Position = projectionMatrix * p;
  dim = corner(gl_Position);
}`;

const fragmentShader = `
uniform float time, power, age, own;
uniform vec3 hit, size;
varying vec3 q, n, v;
varying float dim, roof;
${SEE}
void main() {
  float z = -v.z, y = q.y, rim = max(1. - abs(dot(normalize(n), normalize(v))), 0.);
  // Length along the outline, so that the marks keep one distance on the long and the short sides.
  float s = abs(q.x) * size.z > abs(q.z) * size.x ? q.z : q.x;
  // The rail of a billiard table runs around the car: two threads with diamond marks between them.
  float lines = smoothstep(.014, .002, abs(y - .42)) + smoothstep(.014, .002, abs(y - .68));
  vec2 m = vec2(abs(fract(s * 1.45 + .5) - .5) / 1.45, abs(y - .55));
  float mark = smoothstep(.062, .012, m.x * .8 + m.y), side = 1. - smoothstep(.30, .70, roof);
  vec2 g = abs(fract(vec2(s + y, s - y) * 3.2) - .5);
  float weave = smoothstep(.055, .0, min(g.x, g.y)) * side, wander = .5 + .5 * sin(s * 1.7 - time * 2.3 + y * 2.);
  // A blow spreads as rings over the whole field from the side it came from.
  float d = distance(q, hit), d1 = (d - age * 7.5) * 2.6, d2 = (d - age * 5.) * 3.4, ring = exp(-d1 * d1) + .5 * exp(-d2 * d2),
    blow = exp(-age * 3.6);
  float struck = ring * blow * (.16 + .9 * weave + .3 * rim) + exp(-d * 1.5) * exp(-age * 9.) * 1.5;
  // The driver looks through his own one all the time: over the roof it is nothing but its edge.
  float edge = pow(rim, 22.) * mix(1.1, .45, own), veil = pow(rim, 4.) * mix(.11, .025, own);
  float k = edge + veil + mix(.010, .002, own) + side * mix(1., .55, own) * (weave * (.02 + .10 * wander) * (.35 + rim * .5) + lines * .17 + mark * .26)
    + struck;
  vec3 c = mix(vec3(.02, .62, .55), vec3(.55, 1., .95), clamp(edge + mark * .4 * side + struck, 0., 1.));
  // It rises from the road when it is put up, and its foot fades where it meets the ground.
  float top = (size.y + .4) * power, up = smoothstep(top, top - .35, y), foot = clamp(behind(z) * 2.5 + .1, 0., 1.);
  gl_FragColor = vec4(c * k * up * foot * dim * clamp((z - .9) / 2., 0., 1.) * 1.5, 0.);
}`;

// The Cushion: a field like the rail of a billiard table around the car. One mesh per car, drawn only while the shield is up.
export class Shields {
  constructor(scene) {
    this.scene = scene;
    this.geometry = shell();
    this.list = [];
  }
  join(c) {
    const { spec } = c, size = new THREE.Vector3(spec.hw + .34, c.g.userData.tall + .32, spec.hl + .42);
    const u = { size: { value: size }, time: { value: Math.random() * 9 }, power: { value: 0 }, age: { value: 9 },
      hit: { value: new THREE.Vector3(0, .7, size.z) }, own: { value: c.me ? 1 : 0 } };
    const mesh = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { ...view, ...u },
      vertexShader,
      fragmentShader,
    }));
    mesh.visible = false;
    // The shape grows to the size of the car on the graphics card, so the bounds of the mesh know nothing of it.
    mesh.frustumCulled = false;
    mesh.renderOrder = 23;
    if (c.me)
      mesh.layers.set(MAIN);
    this.scene.add(mesh);
    this.list.push(mesh);
    c.shield = { mesh, u };
  }
  // A blow from the direction (dx, dz) of the world.
  struck(c, dx, dz) {
    const { u } = c.shield, s = Math.sin(c.vh), k = Math.cos(c.vh), l = Math.hypot(dx, dz) || 1, size = u.size.value;
    u.age.value = 0;
    u.hit.value.set((dx * k - dz * s) / l * size.x, .7, (dx * s + dz * k) / l * size.z);
  }
  car(c, dt) {
    const { mesh, u } = c.shield, on = c.sh > 0 && !c.dead;
    u.time.value += dt;
    u.age.value = Math.min(9, u.age.value + dt);
    // The last second flickers: the driver sees that it is about to go.
    const last = c.sh < 1 && on ? .72 + .28 * Math.sin(u.time.value * 38) : 1;
    u.power.value += ((on ? last : 0) - u.power.value) * Math.min(1, dt * (on ? 7 : 14));
    mesh.visible = u.power.value > .03 && c.g.visible;
    if (!mesh.visible)
      return;
    mesh.position.copy(c.g.position);
    mesh.quaternion.copy(c.g.quaternion);
  }
  dispose() {
    this.geometry.dispose();
    for (const m of this.list)
      m.material.dispose();
  }
}
