import * as THREE from 'three';
import { swap } from './far.js';
import { PHONE } from './phone.js';

// Everything that stands still is drawn with few calls. Copies of one thing lie in one list per kind; for every camera the groups in
// its view are gathered into a single call. Single meshes of one material are joined and cut into pieces of handy size, so a huge mesh
// is no longer drawn whole. The meshes leave the scene, but their owners may go on switching `visible`: it is obeyed.
const PIECE = 9000;
const SPAN = 60;
const TINY = 1.3;

const plainHook = THREE.Material.prototype.onBeforeCompile;
const own = m => m.onBeforeCompile !== plainHook;
const world = new THREE.Matrix4(), copy = new THREE.Matrix4(), v = new THREE.Vector3(), turn = new THREE.Matrix3();
const ONE = new THREE.Matrix4();
const numbers = new WeakMap();
const number = o => numbers.get(o) || numbers.set(o, ++number.last).get(o);
number.last = 0;

const buffers = o => [...Object.values(o.geometry?.attributes || {}), o.instanceMatrix].filter(Boolean)
  .map(a => a.isInterleavedBufferAttribute ? a.data : a);
const lively = o => buffers(o).some(a => a.usage === THREE.DynamicDrawUsage);
// Changes whenever somebody writes into a shape or its copies.
const stamp = o => buffers(o).reduce((s, a) => s + a.version, 0) + `,${o.geometry?.instanceCount},${o.count}`;

// Tells what moves from what stands: all meshes are watched while live() lets the place move for a while.
// free: objects that others move, such as the sky and the pickups. Things that stand get no new matrix any more.
export function sift(scene, live, free) {
  const all = [], was = new Map(), loose = new Set(), still = [], moving = [];
  for (const r of free)
    r.traverse(o => loose.add(o));
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    all.push(o);
    was.set(o, [o.matrixWorld.clone(), o.geometry, stamp(o)]);
  });
  live();
  scene.updateMatrixWorld(true);
  for (const o of all) {
    const [m, g, n] = was.get(o), goes = loose.has(o) || lively(o) || !m.equals(o.matrixWorld) || g !== o.geometry || n !== stamp(o);
    if (!goes)
      o.matrixAutoUpdate = false;
    if (o.isMesh)
      (goes ? moving : still).push(o);
  }
  return { still, moving };
}

const instanced = o => o.isInstancedMesh ? { instanceMatrix: o.instanceMatrix, ...o.instanceColor && { instanceColor: o.instanceColor } }
  : Object.fromEntries(Object.entries(o.geometry.attributes).filter(e => e[1].isInstancedBufferAttribute));
// World matrices of a mesh or of all its copies.
const placesOf = o => {
  if (!o.isInstancedMesh)
    return new Float32Array(o.matrixWorld.elements);
  const at = new Float32Array(o.count * 16);
  for (let i = 0; i < at.length; i += 16)
    copy.fromArray(o.instanceMatrix.array, i).premultiply(o.matrixWorld).toArray(at, i);
  return at;
};
const amount = o => o.isInstancedMesh ? o.count : o.geometry.instanceCount;

// Copies of one kind: the same shape and material in many places.
class Kind {
  constructor(list) {
    const o = this.first = list[0], n = list.length, G = o.geometry;
    this.list = list;
    this.names = Object.keys(instanced(o));
    this.total = 0;
    this.ball = new Float32Array(n * 4);
    this.switches = [];
    if (!G.boundingSphere)
      G.computeBoundingSphere();
    let most = 0;
    this.data = list.map((c, i) => {
      const parts = instanced(c), count = amount(c);
      if (c.isInstancedMesh) {
        const from = parts.instanceMatrix.array, to = new Float32Array(count * 16);
        for (let k = 0; k < count; k++) {
          copy.fromArray(from, k * 16).premultiply(c.matrixWorld).toArray(to, k * 16);
          most = Math.max(most, copy.getMaxScaleOnAxis());
        }
        parts.instanceMatrix = { array: to };
        c.boundingSphere || c.computeBoundingSphere();
      }
      const s = (c.boundingSphere || c.geometry.boundingSphere).clone().applyMatrix4(c.matrixWorld);
      this.ball.set([s.center.x, s.center.y, s.center.z, s.radius], i * 4);
      this.total += count;
      const chain = [];
      for (let p = c; p.parent; p = p.parent)
        chain.push(p);
      this.switches.push(chain);
      return { count, parts: this.names.map(k => parts[k].array) };
    });
    this.sizes = this.names.map(k => instanced(o)[k].itemSize);
    this.one = o.isInstancedMesh ? G.boundingSphere.radius * most : Infinity;
    this.on = new Int32Array(n);
  }
  // One draw call for one camera.
  mesh() {
    const o = this.first, G = o.geometry, make = i => {
      const Type = this.data[0].parts[i].constructor, size = this.sizes[i], normalized = !!instanced(o)[this.names[i]].normalized;
      return new THREE.InstancedBufferAttribute(new Type(this.total * size), size, normalized).setUsage(THREE.DynamicDrawUsage);
    };
    let m;
    if (o.isInstancedMesh) {
      m = new THREE.InstancedMesh(G, o.material, 0);
      this.names.forEach((k, i) => m[k] = make(i));
    }
    else {
      const g = new THREE.InstancedBufferGeometry();
      g.index = G.index;
      for (const k in G.attributes)
        g.setAttribute(k, this.names.includes(k) ? make(this.names.indexOf(k)) : G.attributes[k]);
      g.instanceCount = 0;
      m = new THREE.Mesh(g, o.material);
    }
    m.frustumCulled = m.matrixAutoUpdate = false;
    m.receiveShadow = o.receiveShadow;
    m.renderOrder = o.renderOrder;
    m.layers.mask = o.layers.mask;
    return { m, mark: -1, into: this.names.map(k => o.isInstancedMesh ? m[k] : m.geometry.attributes[k]) };
  }
  gather(slot, planes, eye, scale, all) {
    const { ball, on, data, switches } = this;
    let n = 0, mark = 1;
    search: for (let i = 0, j = 0; i < data.length; i++, j += 4) {
      if (!all) {
        for (const p of switches[i])
          if (!p.visible)
            continue search;
        const x = ball[j], y = ball[j + 1], z = ball[j + 2], r = ball[j + 3], far = Math.hypot(x - eye.x, y - eye.y, z - eye.z) - r;
        if (far > 0 && this.one * scale < far * TINY)
          continue;
        for (let k = 0; k < 24; k += 4)
          if (planes[k] * x + planes[k + 1] * y + planes[k + 2] * z + planes[k + 3] < -r)
            continue search;
      }
      on[n++] = i;
      mark = Math.imul(mark, 31) + i + 1 | 0;
    }
    if (mark === slot.mark)
      return;
    slot.mark = mark;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const d = data[on[i]];
      for (let k = 0; k < slot.into.length; k++)
        slot.into[k].array.set(d.parts[k], sum * this.sizes[k]);
      sum += d.count;
    }
    slot.m.visible = sum > 0;
    if (slot.m.isInstancedMesh)
      slot.m.count = sum;
    else
      slot.m.geometry.instanceCount = sum;
    slot.into.forEach((a, k) => {
      a.clearUpdateRanges();
      a.addUpdateRange(0, sum * this.sizes[k]);
      a.needsUpdate = true;
    });
  }
}

// All meshes of a kind as one shape in world coordinates.
function join(list) {
  const first = list[0].geometry, out = {}, base = [];
  let n = 0, k = 0;
  for (const o of list) {
    base.push(n);
    n += o.geometry.attributes.position.count;
    k += (o.geometry.index || o.geometry.attributes.position).count;
  }
  for (const name in first.attributes) {
    const a = first.attributes[name], to = new a.array.constructor(n * a.itemSize);
    list.forEach((o, i) => {
      const from = o.geometry.attributes[name], at = base[i] * a.itemSize;
      to.set(from.array.length === from.count * a.itemSize ? from.array : from.array.subarray(0, from.count * a.itemSize), at);
      if (o.matrixWorld.equals(ONE) || name !== 'position' && name !== 'normal')
        return;
      turn.getNormalMatrix(o.matrixWorld);
      for (let j = at, e = at + from.count * 3; j < e; j += 3) {
        v.fromArray(to, j);
        (name === 'normal' ? v.applyNormalMatrix(turn) : v.applyMatrix4(o.matrixWorld)).toArray(to, j);
      }
    });
    out[name] = { array: to, size: a.itemSize, normalized: a.normalized };
  }
  const index = new Uint32Array(k);
  k = 0;
  list.forEach((o, i) => {
    const { index: from, attributes } = o.geometry, ix = from?.array, c = (from || attributes.position).count;
    const flip = o.matrixWorld.determinant() < 0;
    for (let j = 0; j < c; j += 3) {
      const a = ix ? ix[j] : j, b = ix ? ix[j + 1] : j + 1, d = ix ? ix[j + 2] : j + 2;
      index[k++] = base[i] + a;
      index[k++] = base[i] + (flip ? d : b);
      index[k++] = base[i] + (flip ? b : d);
    }
  });
  return { out, index, n };
}

// Halves the triangles along the longer side until a piece is small or short. Gives lists of triangle numbers.
function cut(index, pos) {
  const n = index.length / 3, X = new Float32Array(n), Z = new Float32Array(n), order = new Uint32Array(n), pieces = [];
  for (let i = 0; i < n; i++) {
    const a = index[i * 3] * 3, b = index[i * 3 + 1] * 3, c = index[i * 3 + 2] * 3;
    X[i] = (pos[a] + pos[b] + pos[c]) / 3;
    Z[i] = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3;
    order[i] = i;
  }
  const halve = (lo, hi) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = lo; i < hi; i++) {
      const t = order[i];
      x0 = Math.min(x0, X[t]);
      x1 = Math.max(x1, X[t]);
      z0 = Math.min(z0, Z[t]);
      z1 = Math.max(z1, Z[t]);
    }
    const along = x1 - x0 > z1 - z0 ? X : Z, mid = along === X ? (x0 + x1) / 2 : (z0 + z1) / 2;
    if (hi - lo <= PIECE || Math.max(x1 - x0, z1 - z0) < SPAN)
      return pieces.push(order.subarray(lo, hi));
    let i = lo;
    for (let j = lo; j < hi; j++)
      if (along[order[j]] < mid) {
        const t = order[i];
        order[i++] = order[j];
        order[j] = t;
      }
    if (i === lo || i === hi)
      return pieces.push(order.subarray(lo, hi));
    halve(lo, i);
    halve(i, hi);
  };
  halve(0, n);
  return pieces;
}

function pieces(list) {
  const { out, index, n } = join(list), first = list[0], seen = new Int32Array(n).fill(-1), to = new Uint32Array(n), old = new Uint32Array(n);
  return cut(index, out.position.array).map((tris, p) => {
    let count = 0;
    const ix = new Uint32Array(tris.length * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < tris.length; i++)
      for (let k = 0; k < 3; k++) {
        const a = index[tris[i] * 3 + k];
        if (seen[a] !== p) {
          seen[a] = p;
          old[count] = a;
          to[a] = count++;
        }
        ix[i * 3 + k] = to[a];
      }
    for (const [name, { array, size, normalized }] of Object.entries(out)) {
      const a = new array.constructor(count * size);
      for (let i = 0; i < count; i++)
        for (let k = 0; k < size; k++)
          a[i * size + k] = array[old[i] * size + k];
      g.setAttribute(name, new THREE.BufferAttribute(a, size, normalized));
    }
    g.setIndex(new THREE.BufferAttribute(count < 65536 ? new Uint16Array(ix) : ix, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, first.material);
    m.matrixAutoUpdate = false;
    for (const k of ['castShadow', 'receiveShadow', 'renderOrder', 'customDepthMaterial'])
      m[k] = first[k];
    m.layers.mask = first.layers.mask;
    return m;
  });
}

const plainDraw = THREE.Object3D.prototype.onBeforeRender;
// Things with a hook, several materials, moving corners or a part of a shape stay as they are, and so does the wet road.
const packable = (o, g) => g.attributes.position && o.onBeforeRender === plainDraw && !Array.isArray(o.material) && !o.material.userData.wet
  && !Object.keys(g.morphAttributes).length && g.drawRange.count === Infinity && finite(g);
const finite = g => {
  if (!g.boundingBox)
    g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  return isFinite(min.x + max.x + min.y + max.y + min.z + max.z);
};

export class Pack {
  // still: meshes that never move, from sift().
  constructor(scene, still) {
    this.kinds = [];
    this.pieces = [];
    this.taken = [];
    this.views = new Map();
    this.scene = scene;
    this.all = false;
    this.cars = [];
    const sets = new Map(), plain = new Map(), put = (m, k, o) => m.get(k)?.push(o) || m.set(k, [o]);
    for (const o of still) {
      const g = o.geometry, A = Object.entries(g.attributes);
      const look = [o.receiveShadow, o.castShadow, o.renderOrder, o.layers.mask, o.customDepthMaterial?.id];
      if (!packable(o, g))
        continue;
      if (o.isInstancedMesh || g.isInstancedBufferGeometry) {
        const shape = o.isInstancedMesh ? g.id : A.map(([k, a]) => a.isInstancedBufferAttribute ? k : number(a));
        put(sets, [shape, o.material.id, !!o.instanceColor, look].join(), o);
      }
      else if (A.every(e => !e[1].isInterleavedBufferAttribute) && (o.matrixWorld.equals(ONE) || !own(o.material)))
        put(plain, [A.map(([k, a]) => k + a.itemSize + a.array.constructor.name + a.normalized), o.material.id, look].join(), o);
    }
    for (const l of sets.values()) {
      this.kinds.push(new Kind(l));
      this.take(l);
    }
    for (const l of plain.values()) {
      const triangles = l.reduce((s, o) => s + (o.geometry.index || o.geometry.attributes.position).count / 3, 0);
      if (l.length === 1 && triangles <= PIECE || l.some(o => !this.shown(o)))
        continue;
      this.pieces.push(...pieces(l));
      this.take(l);
      // The pieces hold copies of these shapes.
      if (PHONE)
        for (const o of l)
          o.geometry = null;
    }
    if (this.pieces.length)
      scene.add(...this.pieces);
    this.rest = still.filter(o => o.parent);
    scene.onBeforeRender = (r, s, camera) => this.look(r, camera);
  }
  // The graphics card has the joined shapes: their lists are needed no more.
  letGo() {
    for (const { geometry: g } of this.pieces)
      for (const a of [g.index, ...Object.values(g.attributes)])
        a.array = null;
  }
  shown(o) {
    for (let p = o; p; p = p.parent)
      if (!p.visible)
        return false;
    return true;
  }
  take(l) {
    for (const o of l) {
      this.taken.push(o);
      o.parent.children.splice(o.parent.children.indexOf(o), 1);
      o.parent = null;
    }
  }
  // Shape, material (o: a mesh that has them) and places (at: world matrices) of everything that stands still. Without places: the mesh
  // puts its copies in its own vertex shader.
  things() {
    const list = [];
    for (const k of this.kinds)
      if (!k.first.isInstancedMesh)
        list.push(...k.list.map(o => ({ o })));
      else {
        const at = new Float32Array(k.total * 16);
        let n = 0;
        for (const d of k.data) {
          at.set(d.parts[0], n * 16);
          n += d.count;
        }
        list.push({ o: k.first, at });
      }
    for (const o of [...this.pieces, ...this.rest])
      list.push(o.geometry.isInstancedBufferGeometry ? { o } : { o, at: placesOf(o) });
    return list;
  }
  // Called by the renderer before every picture of the scene. cars: groups, set for every frame.
  look(renderer, camera) {
    const high = renderer.getRenderTarget()?.height || renderer.domElement.height, scale = camera.projectionMatrix.elements[5] * high / 2;
    swap(this.cars, camera, scale);
    let view = this.views.get(camera);
    if (!view) {
      view = { group: new THREE.Group(), slots: this.kinds.map(k => k.mesh()), planes: new Float32Array(24), frustum: new THREE.Frustum() };
      view.group.add(...view.slots.map(s => s.m));
      view.group.matrixAutoUpdate = false;
      this.scene.add(view.group);
      this.views.set(camera, view);
    }
    for (const w of this.views.values())
      w.group.visible = w === view;
    view.frustum.setFromProjectionMatrix(world.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    view.frustum.planes.forEach((p, i) => view.planes.set([p.normal.x, p.normal.y, p.normal.z, p.constant], i * 4));
    const eye = v.setFromMatrixPosition(camera.matrixWorld);
    this.kinds.forEach((k, i) => k.gather(view.slots[i], view.planes, eye, scale, this.all));
  }
  // Puts the meshes back, so that the scene can be thrown away as a whole.
  release() {
    for (const w of this.views.values())
      for (const s of w.slots)
        s.m.dispose?.();
    this.views.clear();
    this.scene.onBeforeRender = () => {};
    for (const o of this.taken)
      this.scene.add(o);
  }
}
