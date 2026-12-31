import * as THREE from 'three';

// A car far away is one mesh: the simple version of its body and four plain wheels, with its materials turned into colours of the
// corners. The same shape throws the shadow of a car at any distance.
const LEAST = 30;
const SIDES = 14;

const shapes = new Map(), cars = new WeakMap(), white = new THREE.Color('#fff');

// Corners of one part: position, normal, colour, and (metalness, roughness, own light, share of the tail light).
class Corners {
  constructor() { Object.assign(this, { position: [], normal: [], color: [], finish: [], index: [] }); }
  add(p, n, c, f) {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.color.push(c.r, c.g, c.b);
    this.finish.push(...f);
    return this.position.length / 3 - 1;
  }
  part(g, m, at, tail) {
    const { position: P, normal: N, color } = g.attributes, A = m.vertexColors && color, base = this.position.length / 3;
    const turn = new THREE.Matrix3().getNormalMatrix(at), p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
    const glows = m.emissiveIntensity > 0 && m.emissive, tint = glows ? m.emissive : m.color || white;
    const own = glows ? Math.max(tint.r, tint.g, tint.b) * (m === tail ? 1 : m.emissiveIntensity) : 0;
    const finish = [m.metalness || 0, m.clearcoat ? .16 : m.roughness ?? .6, m === tail ? 0 : own, m === tail ? own : 0];
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i).applyMatrix4(at);
      n.fromBufferAttribute(N, i).applyNormalMatrix(turn);
      c.copy(tint);
      if (A && !own)
        c.multiplyScalar(.35 + .65 * A.getX(i));
      this.add(p, n, c, finish);
    }
    const k = g.index ? g.index.count : P.count;
    for (let i = 0; i < k; i++)
      this.index.push(base + (g.index ? g.index.getX(i) : i));
  }
  // A tyre with a flat rim, standing at (x, y, z) with its axle along x.
  wheel(x, y, z, r, half, rim) {
    const p = new THREE.Vector3(), n = new THREE.Vector3(), tyre = new THREE.Color('#0b0b0c'), rings = [];
    for (const s of [-1, 1]) {
      const list = [[r, tyre, 0], [r * .70, tyre, s], [r * .68, rim, s], [0, rim, s]].map(([q, c, side]) => {
        const l = [];
        for (let i = 0; i < SIDES; i++) {
          const a = i / SIDES * Math.PI * 2;
          p.set(x + s * half * (q ? 1 : .7), y + Math.sin(a) * q, z + Math.cos(a) * q);
          n.set(side, side ? 0 : Math.sin(a), side ? 0 : Math.cos(a));
          l.push(this.add(p, n, c, [c === rim ? .3 : 0, c === rim ? .55 : .9, 0, 0]));
        }
        return l;
      });
      rings.push(list);
    }
    const band = (a, b) => {
      for (let i = 0; i < SIDES; i++) {
        const j = (i + 1) % SIDES;
        this.index.push(a[i], b[i], b[j], a[i], b[j], a[j]);
      }
    };
    band(rings[0][0], rings[1][0]);
    for (const l of rings) {
      band(l[0], l[1]);
      band(l[2], l[3]);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['finish', 4]])
      g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(this[k]), n));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    g.userData.shared = true;
    return g;
  }
}

function build(car) {
  const u = car.userData, out = new Corners(), box = new THREE.Box3(), size = new THREE.Vector3();
  let key = '';
  const list = [];
  const walk = (o, m) => {
    if (o === u.pad)
      return;
    if (u.wheels.some(w => w.h === o)) {
      box.makeEmpty();
      // Spokes, tyre and the dark between them melt into one tone.
      const rim = new THREE.Color(0, 0, 0);
      let n = 0;
      o.traverse(w => {
        if (!w.isMesh)
          return;
        w.geometry.computeBoundingBox();
        box.union(w.geometry.boundingBox);
        const k = w.geometry.attributes.position.count;
        rim.add(new THREE.Color().copy(w.material.color).multiplyScalar(k));
        n += k;
      });
      rim.multiplyScalar(.5 / n);
      box.getSize(size);
      list.push(() => out.wheel(o.position.x, o.position.y, o.position.z, size.y / 2, size.x / 2, rim));
      key += `|${o.position.x.toFixed(2)},${o.position.z.toFixed(2)},${rim.getHexString()}`;
      return;
    }
    if (o.isMesh && o.castShadow) {
      list.push(() => out.part(o.geometry, o.material, m, u.tail));
      key += `|${o.geometry.uuid}${o.material.color?.getHexString()}`;
    }
    for (const c of o.isLOD ? [o.levels.at(-1).object] : o.children)
      walk(c, m.clone().multiply(new THREE.Matrix4().compose(c.position, new THREE.Quaternion(), c.scale)));
  };
  walk(car, new THREE.Matrix4());
  if (!shapes.has(key)) {
    list.forEach(f => f());
    shapes.set(key, out.geometry());
  }
  return shapes.get(key);
}

const material = tail => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.tail = tail;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 finish;varying vec4 vFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFinish;uniform float tail;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.x;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * (vFinish.z + vFinish.w * tail);');
  };
  m.customProgramCacheKey = () => 'far-car';
  return m;
};

const entry = car => {
  let c = cars.get(car);
  if (!c) {
    const u = car.userData, shape = build(car), tail = { value: 1 }, mesh = new THREE.Mesh(shape, material(tail));
    const parts = [u.body, ...u.wheels.map(w => w.h)];
    mesh.visible = false;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    car.add(mesh);
    mesh.updateMatrixWorld(true);
    c = { shape, tail, mesh, parts, u };
    cars.set(car, c);
  }
  return c;
};

// Only models whose wheels are single meshes have a simple version; the others look after themselves.
const known = car => !!car.userData.wheels;
export const shapeOf = car => known(car) ? entry(car).shape : null;

// Before a picture is drawn: every car shows its full model or, when a metre of it is smaller than LEAST pixels, the simple one.
// scale: pixels of one metre at a distance of one metre.
export function swap(list, camera, scale) {
  const e = camera.matrixWorld.elements;
  for (const car of list.filter(known)) {
    const c = entry(car), p = car.matrixWorld.elements, far = Math.hypot(p[12] - e[12], p[13] - e[13], p[14] - e[14]) * LEAST > scale;
    c.mesh.visible = far;
    c.tail.value = c.u.tail?.emissiveIntensity ?? 1;
    for (const o of c.parts)
      o.visible = !far;
  }
}
