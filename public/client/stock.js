import * as THREE from 'three';
import { Herd, shape } from './herd.js';
import { DATA, seenThrough, shining } from './stuff.js';

// Everything that stands in the streets, by name: models of street.glb, drawn as herds.
// How far the three levels of detail reach, metres; whether it casts a shadow; small things are left out of the rear window.
const SIZE = {
  tiny: [[8, 26, 90], 1, 1], small: [[10, 34, 130], 1, 1], middle: [[16, 52, 230], 1, 0], tall: [[22, 85, 420], 1, 0], flat: [[12, 40, 110], 0, 1], car: [[17, 62, 420], 1, 0],
  // The coarsest shape of a truck has no words on its box: only a blank white wall.
  lorry: [[17, 140, 420], 1, 0],
};
const NAMES = {
  tiny: 'chair table bollard binring hydrant meter tub cone heater rack bags crates tyres',
  small: 'menu planter bench bench2 cabinet newsbox mailbox awningbar books barrier crowdfence guard hedge heap pallet dumpster speaker drape parasol',
  middle: 'kiosk morris mupi shelter stop phone fount metro stall cart fence skip cabin tent topiary signal sign plate mirrorpost cloth feather wallflag',
  tall: 'lamp mast twin mastarm mastarm2 direct pole trampole flagpole screen flood tower stand scaffold legs riser deck pier flight',
  flat: 'grate',
  lorry: 'truck',
  car: 'hatch sedan estate suv van pickup bus scooter motorbike bicycle hirebike veiled',
};
// Besides everything tall: what no tree may hide.
const POSTS = /^(signal|sign|plate|mirrorpost)$/;
const KIND = new Map(Object.entries(NAMES).flatMap(([k, l]) => l.split(' ').map(n => [n, SIZE[k]])));
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), R = new THREE.Euler(0, 0, 0, 'YXZ'), C = new THREE.Color();
const place = (x, y, z, ry, grade, sx, sy, sz) => {
  Q.setFromEuler(R.set(-Math.atan(grade), ry, 0));
  return new THREE.Matrix4().compose(V.set(x, y, z), Q, S.set(sx, sy, sz));
};

// Points on the edges of a shape, less than a metre apart.
function pointsOf(g) {
  const P = g.attributes.position, I = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), found = new Map();
  for (let i = 0; i < I.length; i++) {
    a.fromBufferAttribute(P, I[i]);
    b.fromBufferAttribute(P, I[i % 3 === 2 ? i - 2 : i + 1]);
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / .7));
    for (let k = 0; k < n; k++) {
      const p = a.clone().lerp(b, k / n);
      found.set(p.toArray().map(v => Math.floor(v / .7)).join(), p);
    }
  }
  return [...found.values()];
}

// The dark place under a thing that stands on the ground: multiplies what lies there and leaves its alpha, which holds the wetness of the road.
function shadeMaterial() {
  const m = new THREE.MeshBasicMaterial({
    color: '#000', transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAt=uv*2.-1.;mvPosition.xyz*=.994;gl_Position=projectionMatrix*mvPosition;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;')
      .replace('#include <color_fragment>', 'vec2 q=max(abs(vAt)-vec2(.45,.72),0.)/vec2(.55,.28);diffuseColor.a=.78*pow(clamp(1.-length(q),0.,1.),1.4);');
  };
  return m;
}

export class Stock {
  // seen(x, y, z, top): false for a thing that nobody can see from the road. room: keeps the ground that every thing takes.
  constructor(herds, stuff, { low, rnd, room, seen = () => true }) {
    Object.assign(this, { herds, stuff, low, rnd, room, seen, herd: {} });
    this.shades = herds.add(new Herd([[new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 150, 0]], shadeMaterial(), { rear: false }));
  }
  has(name) { return KIND.has(name) && !!shape(name + '_0'); }
  // o.a, o.b: paint of the thing; o.dirt 0..1; o.pick 0..1: which print it shows, by default any; o.wear: bits of the pieces it has;
  // o.door: angle of the open door; o.s, o.sy: size; o.grade: how much the ground climbs towards the front; o.high: hangs over
  // the road or on something else, so it takes no ground.
  put(name, x, y, z, ry = 0, o = {}) {
    const [reach, cast, small] = KIND.get(name), near = shape(name + '_0'), s = o.s ?? 1, sy = o.sy ?? s;
    if (!o.high && !this.seen(x, y, z, near.userData.top * sy))
      return false;
    const h = this.herd[name] ||= this.make(name, reach, cast, small);
    const m = place(x, y, z, ry, o.grade || 0, s, sy, s), hinge = near.userData.hinge || [0, 0];
    const a = C.set(o.a || '#fff').toArray(), b = C.set(o.b || o.a || '#fff').toArray();
    if (!o.high)
      this.room?.take(x, z, ry, near.userData.foot.map(v => v * s));
    h.add(m, [...a, o.dirt || 0], [...b, o.pick ?? this.rnd()], [o.wear || 0, o.door || 0, ...hinge]);
    return true;
  }
  shade(x, y, z, ry, w, l, grade = 0) {
    if (this.seen(x, y, z, .2))
      this.shades.add(place(x, y + .015, z, ry, grade, w, 1, l));
  }
  // Points [x, y, z] on all posts, lamps, lights, signs and stands: the crowns of trees keep off them.
  posts() {
    const all = [], m = new THREE.Matrix4();
    for (const [name, h] of Object.entries(this.herd))
      if (KIND.get(name) === SIZE.tall || POSTS.test(name)) {
        const own = pointsOf(shape(name + '_1'));
        for (let i = 0; i < h.n; i++) {
          m.fromArray(h.place, i * 16);
          all.push(...own.map(p => V.copy(p).applyMatrix4(m).toArray()));
        }
      }
    return all;
  }
  // Everything here that shines after dark, for whoever works out the light of the street: shapes with the matrices of all their copies.
  glowing() {
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const all = Object.entries(this.herd).map(([name, h]) => [shining(shape(name + '_1')), h.place]);
    return all.filter(([g]) => g).map(([g, at]) => ({ o: new THREE.Mesh(g, mat), at }));
  }
  make(name, reach, cast, small) {
    const { solid, clear, depth } = this.stuff, k = this.low ? .6 : 1, first = this.low ? 1 : 0;
    const levels = [0, 1, 2].slice(first).map(i => {
      const g = shape(`${name}_${i}`);
      return [g, reach[i] * k, cast && i < 2, seenThrough(g) ? clear : solid];
    });
    return this.herds.add(new Herd(levels, solid, { extra: DATA, depth, rear: !small }));
  }
}
