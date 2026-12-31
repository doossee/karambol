import * as THREE from 'three';
import { model } from './models.js';
import { BACK, MAIN } from './mirror.js';

// What lies this close is drawn wherever the camera looks: its shadow may fall into the picture.
const CLOSE = 16;
// The camera sees no more than this to the side per metre ahead, seen from a point EDGE metres behind it.
const SIDE = 1.6, EDGE = 10;

// Many copies of a few shapes. Only those within reach and in view are sent to the graphics card, each in the level of detail that its
// distance asks for; those behind the camera go to the rear window alone, in the coarsest level. The lists are made again when the
// camera has moved a few metres or turned a little.
export class Herd {
  // levels: [geometry, reach in m, casts a shadow, material] from near to far. extra: names of the data every copy carries, four numbers
  // each. rear: seen in the rear window.
  constructor(levels, mat, { extra = [], depth = null, rear = true } = {}) {
    Object.assign(this, { levels, mat, extra, depth, rear, n: 0, place: [], data: extra.map(() => []) });
  }
  add(matrix, ...data) {
    matrix.toArray(this.place, this.n * 16);
    data.forEach((d, k) => this.data[k].push(d[0], d[1], d[2], d[3] ?? 0));
    return this.n++;
  }
  build(scene) {
    const n = this.n, last = this.levels.at(-1);
    this.place = new Float32Array(this.place);
    this.data = this.data.map(d => new Float32Array(d));
    this.lods = (this.rear ? [...this.levels, last] : this.levels).map(([g, reach, cast, mat], k) => {
      const q = new THREE.BufferGeometry(), behind = k === this.levels.length;
      for (const [k, a] of Object.entries(g.attributes))
        q.setAttribute(k, a);
      q.setIndex(g.index);
      q.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const more = this.extra.map(k => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
        q.setAttribute(k, a);
        return a;
      });
      const m = new THREE.InstancedMesh(q, mat || this.mat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = !!cast && !behind;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.layers.set(behind ? BACK : MAIN);
      // Cars with panes come before smoke and sparks.
      m.renderOrder = m.material.transparent ? -1 : 0;
      if (this.depth)
        m.customDepthMaterial = this.depth;
      q.addEventListener('dispose', () => m.dispose());
      scene.add(m);
      return { m, more, r2: reach * reach, at: m.instanceMatrix.array, to: more.map(a => a.array), c: 0 };
    });
    // How far the camera may go before the nearest level would look wrong.
    this.step = Math.max(2, this.levels[0][1] * .08) ** 2;
    this.forget();
    return this;
  }
  forget() { this.x = this.z = 1e9; }
  // (fx, fz): where the camera looks; both zero when it may look anywhere.
  update(x, z, fx, fz) {
    if ((x - this.x) ** 2 + (z - this.z) ** 2 < this.step && fx * this.fx + fz * this.fz > .992)
      return false;
    Object.assign(this, { x, z, fx, fz });
    const { place, data, lods } = this, last = this.levels.length - 1, far = lods[last].r2, all = !fx && !fz;
    for (const l of lods)
      l.c = 0;
    for (let i = 0, p = 0; i < this.n; i++, p += 16) {
      const dx = place[p + 12] - x, dz = place[p + 14] - z, d = dx * dx + dz * dz;
      if (d > far)
        continue;
      let k = 0;
      const ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      if (all || d < CLOSE * CLOSE || side < (ahead + EDGE) * SIDE)
        while (d > lods[k].r2)
          k++;
      else if (this.rear && ahead < 0 && side < CLOSE - ahead)
        k = last + 1;
      else
        continue;
      const l = lods[k], o = l.c * 16, e = l.c * 4, s = i * 4;
      for (let j = 0; j < 16; j++)
        l.at[o + j] = place[p + j];
      for (let j = 0; j < data.length; j++) {
        const a = l.to[j], b = data[j];
        a[e] = b[s];
        a[e + 1] = b[s + 1];
        a[e + 2] = b[s + 2];
        a[e + 3] = b[s + 3];
      }
      l.c++;
    }
    for (const l of lods) {
      l.m.count = l.c;
      l.m.visible = l.c > 0;
      for (const [a, w] of [[l.m.instanceMatrix, 16], ...l.more.map(a => [a, 4])]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, Math.max(1, l.c) * w);
        a.needsUpdate = true;
      }
    }
    return true;
  }
}

// All herds of a track. A few of them are looked through in a frame, so no frame gets all the work.
export class Herds {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.next = 0;
    this.look = new THREE.Vector3();
  }
  add(h) {
    this.list.push(h);
    return h;
  }
  build() {
    this.list = this.list.filter(h => h.n);
    for (const h of this.list)
      h.build(this.scene);
  }
  // While the race loads: one copy of every shape is drawn, so nothing has to be sent to the graphics card later.
  warm(on) {
    for (const h of this.list) {
      h.forget();
      for (const l of h.lods) {
        l.m.count = on ? 1 : 0;
        l.m.visible = on;
      }
    }
  }
  // cam: a camera, or anything with a position; then everything around it is drawn.
  update({ position: { x, z }, quaternion }, most = 8) {
    const f = this.look.set(0, 0, quaternion ? -1 : 0), n = this.list.length;
    if (quaternion)
      f.applyQuaternion(quaternion);
    const flat = Math.hypot(f.x, f.z), k = flat > .5 ? 1 / flat : 0, fx = f.x * k, fz = f.z * k;
    // After a cut or a glance back everything is looked through at once.
    const fresh = !(fx * this.fx + fz * this.fz > .8) || this.list.some(h => h.x === 1e9);
    this.fx = fx;
    this.fz = fz;
    for (let k = 0, done = 0; k < n && (fresh || done < most); k++) {
      this.next = (this.next + 1) % n;
      if (this.list[this.next].update(x, z, fx, fz))
        done++;
    }
  }
}

// Shapes of street.glb: positions are stored as a share of a size, colours as square roots (see art/street_kit.py).
const shapes = new Map();
export function shape(name) {
  if (shapes.has(name))
    return shapes.get(name);
  const src = model('street.glb')?.[name]?.[0]?.[0];
  if (!src)
    return null;
  const g = new THREE.BufferGeometry(), a = src.attributes, n = a.position.count, s = src.userData.s, p = new Float32Array(n * 3);
  // foot: the box on the ground that the shape needs below the height of a person's head, [x0, x1, z0, z1].
  const foot = [9, -9, 9, -9];
  let top = 0;
  for (let i = 0; i < n; i++) {
    const x = p[i * 3] = a.position.getX(i) * s, y = p[i * 3 + 1] = a.position.getY(i) * s, z = p[i * 3 + 2] = a.position.getZ(i) * s;
    top = Math.max(top, y);
    if (y < 1.9) {
      foot[0] = Math.min(foot[0], x);
      foot[1] = Math.max(foot[1], x);
      foot[2] = Math.min(foot[2], z);
      foot[3] = Math.max(foot[3], z);
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', a.normal);
  g.setAttribute('color', a.color);
  g.setAttribute('kind', a._k);
  if (a.uv)
    g.setAttribute('uv', a.uv);
  g.setIndex(src.index);
  g.userData = { ...src.userData, top, foot, shared: true };
  shapes.set(name, g);
  return g;
}
