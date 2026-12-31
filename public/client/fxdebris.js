import * as THREE from 'three';
import { height, newPlace, place } from '../shared/surface.js';
import { NOISE, view } from './fxpass.js';
import { seeded } from './kit.js';

const PLATES = 180, WHEELS = 16;
const UP = new THREE.Vector3(0, 1, 0);

// A torn piece of bodywork: a bent sheet with a ragged outline.
function sheet() {
  const r = seeded(41), g = new THREE.PlaneGeometry(1, 1, 5, 4).rotateX(-Math.PI / 2), P = g.attributes.position, c = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), torn = Math.max(Math.abs(x), Math.abs(z)) > .49, wild = torn ? .22 : .08;
    P.setXYZ(i, x + (r() - .5) * wild, .34 * (x * x - .1) + .20 * z * Math.abs(z) + (r() - .5) * .07, z + (r() - .5) * wild);
    c.fill(torn ? .12 + r() * .3 : 1, i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

// A loose wheel, its axle along x. Tyre, rim and five spokes are told apart by the vertex colours.
function wheel() {
  const line = [[.02, -.08], [.20, -.10], [.235, -.125], [.30, -.135], [.345, -.115], [.36, -.06], [.36, .06], [.345, .115], [.30, .135],
    [.235, .125], [.222, .10], [.195, .07], [.14, .055], [.08, .06], [.05, .075], [.02, .075]];
  const g = new THREE.LatheGeometry(line.map(p => new THREE.Vector2(...p)), 40), P = g.attributes.position, c = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), r = Math.hypot(x, z), open = r > .07 && r < .21 && P.getY(i) > 0 && Math.cos(Math.atan2(z, x) * 5) < .2;
    c.fill(r > .23 || open ? .014 : .30, i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g.rotateZ(Math.PI / 2);
}

// Pieces that fly off cars. They fall, bounce, come to rest flat on the road and go after some seconds. Burning ones trail fire through `trail`.
export class Debris {
  constructor(race, low, trail) {
    this.race = race;
    this.tr = race.tr;
    this.trail = trail;
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .35, roughness: .38, side: THREE.DoubleSide });
    // Paint is on the outer side only, and soot has eaten into it, on every piece in another place.
    metal.onBeforeCompile = s => {
      s.uniforms.tNoise = view.tNoise;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz * 3.2 + float(gl_InstanceID) * 7.31;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vAt;${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
float soot = smoothstep(.34, .56, noise(vAt) * .65 + noise(vAt * 4.7) * .35), scratch = smoothstep(.80, .86, noise(vAt * vec2(2., 26.)));
diffuseColor.rgb = mix(vec3(.012), diffuseColor.rgb, soot) + scratch * soot * .10;
if (!gl_FrontFacing)
  diffuseColor.rgb = vec3(.022) + diffuseColor.rgb * .06;`);
    };
    this.pool = [this.kind(sheet(), metal, low ? 60 : PLATES),
      this.kind(wheel(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .3, roughness: .6 }), low ? 8 : WHEELS)];
    this.meshes = this.pool.map(p => p.mesh);
    this.q = new THREE.Quaternion();
    this.v = new THREE.Vector3();
    this.k = new THREE.Vector3();
    this.m = new THREE.Matrix4();
    this.L = newPlace();
  }
  kind(geometry, material, n) {
    const mesh = new THREE.InstancedMesh(geometry, material, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.count = 0;
    const list = Array.from({ length: n }, () => ({ t: 0, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0,
      q: new THREE.Quaternion(), size: new THREE.Vector3(), r: 0, node: 0, ground: 0, look: 0, rest: false, burn: 0 }));
    return { mesh, list, next: 0 };
  }
  // roll: 1 for a wheel. size: x, y, z scale. col: linear colour. burn: seconds on fire.
  add(roll, x, y, z, vx, vy, vz, size, col, node, life = 6, burn = 0) {
    const p = this.pool[roll], i = p.next, o = p.list[i];
    p.next = (i + 1) % p.list.length;
    const w = roll ? 9 : 16;
    Object.assign(o, { t: 0, life: life * (.75 + Math.random() * .5), x, y, z, vx, vy, vz, wx: (Math.random() - .5) * w,
      wy: (Math.random() - .5) * w, wz: (Math.random() - .5) * w, node, ground: y - 1, look: 0, rest: false, burn });
    o.q.set(Math.random() - .5, Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize();
    o.size.set(...size);
    o.r = roll ? .34 : Math.max(.02, size[1] * .12);
    p.mesh.instanceColor.setXYZ(i, ...col);
    p.mesh.instanceColor.needsUpdate = true;
    p.mesh.count = Math.max(p.mesh.count, i + 1);
    p.mesh.visible = true;
  }
  update(dt) {
    const eye = this.race.cam.position;
    for (const [roll, { mesh, list }] of this.pool.entries()) {
      if (!mesh.visible)
        continue;
      let top = 0;
      for (let i = 0; i < mesh.count; i++) {
        const o = list[i];
        if (o.life > 0) {
          this.move(o, dt, roll);
          top = i + 1;
        }
        const left = Math.min(1, o.life * 2);
        this.v.set(o.x, o.y - (1 - left) * .1, o.z);
        // Close to the eye it shrinks away, or it would fill the picture for a moment.
        const near = o.life > 0 ? Math.min(1, Math.max(0, this.v.distanceTo(eye) / 2 - .6)) : 0;
        this.m.compose(this.v, o.q, this.k.copy(o.size).multiplyScalar(near));
        this.m.toArray(mesh.instanceMatrix.array, i * 16);
      }
      mesh.count = top;
      mesh.visible = top > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  move(o, dt, roll) {
    o.life -= dt;
    o.t += dt;
    if (o.burn > 0) {
      o.burn -= dt;
      this.trail(o, dt);
    }
    if (o.rest)
      return;
    o.vy -= 9.8 * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.z += o.vz * dt;
    if (--o.look < 0) {
      place(this.tr, o.x, o.z, o.node, this.L);
      const { L, tr } = this, over = Math.abs(L.d) - tr.wall + .3;
      o.node = L.i;
      if (over > 0 && over < 3 && o.y - o.ground < 1) {
        // Thrown back by the wall.
        const nx = -L.tz * Math.sign(L.d), nz = L.tx * Math.sign(L.d), out = o.vx * nx + o.vz * nz;
        if (out > 0) {
          o.vx -= 1.4 * out * nx;
          o.vz -= 1.4 * out * nz;
        }
      }
      o.ground = height(tr, L.i + L.f, Math.max(-tr.wall, Math.min(tr.wall, L.d)), true);
      o.look = o.y - o.ground > 2 ? 4 : 1;
    }
    const low = o.ground + o.r;
    if (o.y < low) {
      o.y = low;
      if (o.vy < -1.4) {
        o.vy *= roll ? -.52 : -.34;
        o.vx *= .78;
        o.vz *= .78;
        o.wx = (Math.random() - .5) * 14;
        o.wz = (Math.random() - .5) * 14;
        o.wy *= .5;
      }
      else {
        o.vy = 0;
        const slow = Math.exp(-(roll ? .8 : 3.6) * dt), speed = Math.hypot(o.vx, o.vz);
        o.vx *= slow;
        o.vz *= slow;
        o.wx = o.wy = o.wz = 0;
        if (roll && speed > 1.2) {
          // A wheel rolls upright along its way: the axle turns to lie across it.
          const spin = o.t * speed / o.r;
          this.q.setFromAxisAngle(UP, Math.atan2(o.vx, o.vz));
          this.q.multiply(ROLL.setFromAxisAngle(X, spin));
          o.q.slerp(this.q, Math.min(1, dt * 9));
        }
        else {
          this.lie(o, dt, roll);
          if (speed < .3 && o.t > 1.5)
            o.rest = true;
        }
      }
    }
    if (o.wx || o.wy || o.wz) {
      const { x, y, z, w } = o.q, h = dt * .5;
      o.q.set(x + h * (o.wx * w + o.wy * z - o.wz * y), y + h * (o.wy * w + o.wz * x - o.wx * z),
        z + h * (o.wz * w + o.wx * y - o.wy * x), w - h * (o.wx * x + o.wy * y + o.wz * z)).normalize();
    }
  }
  // Turns a piece down on its flat side: the axis that is thinnest goes upright.
  lie(o, dt, roll) {
    const axis = (roll ? X : UP), up = this.v.copy(axis).applyQuaternion(o.q);
    if (up.y < 0)
      up.negate();
    this.q.setFromUnitVectors(up, UP);
    this.q.multiply(o.q);
    o.q.slerp(this.q, Math.min(1, dt * 10));
    if (roll)
      o.r += (.13 - o.r) * Math.min(1, dt * 8);
  }
  dispose() {
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.material.dispose();
      m.dispose();
    }
  }
}
const X = new THREE.Vector3(1, 0, 0), ROLL = new THREE.Quaternion();
