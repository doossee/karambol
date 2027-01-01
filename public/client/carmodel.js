import * as THREE from 'three';
import { model } from './models.js';
import { DENTS, FLAPS, kind, look } from './carpaint.js';
import { carGlow } from './carglow.js';

// Bodies and wheels are modelled in Blender (art/car.py, art/car_shapes.py). ax: axles, r: wheel radius, x: wheel centre, tw: tyre width,
// rise: how far a wheel rises in its arch, pad: size of the dark patch on the road, tail and head: centre of the lamps on the left side,
// nozzle: ends of the exhaust pipes, which breathe backwards. Shut lines as art/car_shapes.py cuts them, see flaps():
// hood is its foot, its tip and its half widths there, or all its points; door is its front, rear, top and foot.
export const AX = {
  strizh: {
    ax: [1.24, -1.22], r: .33, x: .768, tw: .25,
    pad: [2.45, 4.6], tail: [.72, .75, -1.83], head: [.64, .625, 1.80],
    nozzle: [[.075, .3, -1.93], [-.075, .3, -1.93]],
    hood: [.97, 1.84, .70, .56], door: [.72, -.52, .925, .25],
  },
  kometa: {
    ax: [1.42, -1.36], r: .35, x: .838, tw: .30, rise: .045,
    pad: [2.7, 5.2], tail: [.66, .74, -2.10], head: [.62, .51, 1.98],
    nozzle: [[.125, .258, -2.245], [-.125, .258, -2.245]],
    hood: [1.18, 2.02, .60, .46], door: [.66, -.60, .775, .205],
  },
  gyurza: {
    ax: [1.36, -1.30], r: .34, x: .808, tw: .29,
    pad: [2.65, 5.1], tail: [.62, .735, -2.10], head: [.66, .61, 1.98],
    nozzle: [[.1, .36, -2.205], [-.1, .36, -2.205]],
    hood: [.92, 1.98, .66, .52], door: [.64, -.66, .845, .215],
  },
  mayatnik: {
    ax: [1.36, -1.26], r: .34, x: .85, tw: .28,
    pad: [2.7, 5.1], tail: [.62, .77, -2.14], head: [.66, .635, 2.06],
    nozzle: [[.435, .235, -2.26], [-.435, .235, -2.26]],
    hood: [.84, 2.06, .71, .64], door: [.62, -.60, .905, .225],
  },
  bars: {
    ax: [1.42, -1.36], r: .36, x: .8425, tw: .285,
    pad: [2.7, 5.3], tail: [.64, .77, -2.22], head: [.62, .62, 2.12],
    nozzle: [[.465, .345, -2.245], [.583, .345, -2.245], [-.465, .345, -2.245], [-.583, .345, -2.245]],
    hood: [[.735, .72], [.755, 1.1], [.72, 1.6], [.60, 1.96], [.32, 2.10], [0, 2.13]], door: [.655, -.735, .910, .235],
  },
  kochevnik: {
    ax: [1.40, -1.30], r: .45, x: .83, tw: .31,
    pad: [2.6, 4.9], tail: [.64, .905, -2.05], head: [.595, .778, 2.02],
    nozzle: [[.335, .565, -2.165], [-.335, .565, -2.165]],
    hood: [.82, 1.88, .60, .52], door: [.60, -.62, 1.065, .47],
  },
  molot: {
    ax: [1.52, -1.38], r: .37, x: .833, tw: .30,
    pad: [2.7, 5.5], tail: [.62, .78, -2.34], head: [.70, .74, 2.30],
    nozzle: [[.55, .275, -2.375], [.69, .275, -2.375], [-.55, .275, -2.375], [-.69, .275, -2.375]],
    hood: [.45, 2.20, .75, .72], door: [.27, -.98, .945, .25],
  },
  kaban: {
    ax: [1.46, -1.42], r: .46, x: .91, tw: .31,
    pad: [2.85, 5.5], tail: [.865, .98, -2.36], head: [.71, .88, 2.33],
    nozzle: [[.62, .4, -2.36], [-.62, .4, -2.36]],
    hood: [.97, 2.24, .80, .76], door: [.82, -.25, 1.175, .46],
  },
};

const UNIT = 4; // art/car.py stores positions as shares of this many metres
// Distance in metres from which each level of detail is good enough.
const BODY = [0, 8, 18, 45, 120];
const WHEEL = [0, 9, 20, 45];
const FULL = 4.5; // full travel of a gauge that fades in, 1/s
// art/car_parts.py cuts the bodies for wheels that steer up to this angle (rad), rise and hang this far (m).
const LOCK = .60;
const RISE = .070;
const HANG = .20;
// Panels, see PANEL in art/car_kit.py and PANELS in client/carpaint.js.
const PLATE = 4;
const BONNET = 7;
const DOOR = 8;
const BLUR = [6, 16]; // speeds, m/s, between which the arms of a wheel melt into a ring

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const shapes = new Map();
const once = (key, make) => shapes.get(key) || shapes.set(key, make()).get(key);

// Normals lie in the file folded onto a square, two numbers each.
function unfold(fold, i, to, o) {
  let x = fold.getX(i);
  let y = fold.getY(i);
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) {
    const was = x;
    x = (1 - Math.abs(y)) * (x < 0 ? -1 : 1);
    y = (1 - Math.abs(was)) * (y < 0 ? -1 : 1);
  }
  const k = 32767 / Math.hypot(x, y, z);
  to[o] = x * k;
  to[o + 1] = y * k;
  to[o + 2] = z * k;
}

// A piece of a body with only the triangles of the wanted panels and only the points these need.
function cut({ index: { array: all }, attributes: { position, _fold, color } }, wanted) {
  const index = [];
  const points = [];
  const place = new Int32Array(position.count).fill(-1);
  for (let i = 0; i < all.length; i++) {
    const v = all[i];
    if (!wanted(color.array[v * 4 + 2]))
      continue;
    if (place[v] < 0)
      place[v] = points.push(v) - 1;
    index.push(place[v]);
  }
  const pick = (from, n) => {
    const to = new Float32Array(points.length * n);
    for (let i = 0; i < to.length; i++)
      to[i] = from.getComponent(points[Math.floor(i / n)], i % n);
    return new THREE.BufferAttribute(to, n);
  };
  const kit = new Uint8Array(points.length * 4);
  for (let i = 0; i < kit.length; i++)
    kit[i] = color.array[points[i >> 2] * 4 + i % 4];
  return { index: { array: index, count: index.length }, attributes: { position: pick(position, 3), _fold: pick(_fold, 2), color: { array: kit } } };
}

// The points of a shut line through these places.
const curve = points => new THREE.SplineCurve(points.map(p => new THREE.Vector2(...p))).getPoints((points.length - 1) * 8);

const inside = (line, x, y) => {
  let odd = false;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const { x: ax, y: ay } = line[i];
    const { x: bx, y: by } = line[j];
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax)
      odd = !odd;
  }
  return odd;
};

// Gives the skin of the bonnet and of the two front doors the numbers of panels of their own, so that a wreck can open them.
function flaps(id, at, normal, kit) {
  const { hood: lid, door: [front, rear, top, low] } = AX[id];
  const [foot, tip, w0, w1] = lid;
  const z = t => foot + (tip - foot) * t;
  const y = t => low + (top - low) * t;
  const edge = id === 'bars' ? lid
    : [[w0, z(0)], [w0 * 1.02, z(.27)], [(w0 + w1) * .52, z(.62)], [w1, z(.88)], [w1 * .52, z(.98)], [0, z(1)]];
  const hood = curve([...edge, ...edge.slice(0, -1).reverse().map(([x, b]) => [-x, b])]);
  const door = [
    ...curve([[front - .095, top], [front - .025, y(.84)], [front, y(.545)], [front - .025, y(.187)], [front - .055, low]]),
    ...curve([[rear + .115, low], [rear + .035, y(.246)], [rear, y(.545)], [rear + .035, y(.843)], [rear + .135, top + .01]]),
  ];
  const nose = Math.max(...hood.map(p => p.y));
  for (let i = 0; i < kit.length / 4; i++) {
    if (kit[i * 4 + 2] || !FLAPS.includes(kit[i * 4 + 3]) || at[i * 3 + 2] < rear || at[i * 3 + 2] > nose)
      continue;
    const [px, py, pz] = [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
    if (pz > hood[0].y && normal[i * 4 + 1] > 8000 && py > low + .2 && inside(hood, px, pz))
      kit[i * 4 + 2] = BONNET;
    else if (pz < front && Math.abs(px) > .6 && py > low && py < top + .01 && inside(door, pz, py))
      kit[i * 4 + 2] = px > 0 ? DOOR : DOOR + 1;
  }
}

// How far each point of the panes lies from the edge of its pane, m.
function rims(at, index) {
  const key = i => `${Math.round(at[i * 3] * 2e3)},${Math.round(at[i * 3 + 1] * 2e3)},${Math.round(at[i * 3 + 2] * 2e3)}`;
  const names = Array.from({ length: at.length / 3 }, (_, i) => key(i));
  const open = new Map();
  for (let i = 0; i < index.length; i++) {
    const a = index[i];
    const b = index[i % 3 === 2 ? i - 2 : i + 1];
    const edge = names[a] < names[b] ? `${names[a]} ${names[b]}` : `${names[b]} ${names[a]}`;
    if (names[a] !== names[b])
      open.set(edge, open.has(edge) ? -1 : a);
  }
  const edge = new Float32Array([...open.values()].filter(a => a >= 0).flatMap(a => [at[a * 3], at[a * 3 + 1], at[a * 3 + 2]]));
  const out = new Float32Array(names.length);
  for (let i = 0; i < out.length; i++) {
    let least = 1;
    for (let k = 0; k < edge.length; k += 3) {
      const x = at[i * 3] - edge[k];
      const y = at[i * 3 + 1] - edge[k + 1];
      const z = at[i * 3 + 2] - edge[k + 2];
      const far = x * x + y * y + z * z;
      if (far < least)
        least = far;
    }
    out[i] = Math.sqrt(least);
  }
  return out;
}

const piecesOf = (id, node, part) => (model(id + '.glb')[node] || []).filter(([, name]) => name === part).map(([g]) => g);

// Thinning tears the letters of the number plate and then drops them: the next two bodies take the whole plate of the first one.
const plateOf = id => once(id + ' plate', () => piecesOf(id, 'body0', 'solid').map(g => cut(g, k => k === PLATE)));
const withPlate = (id, node) => [...piecesOf(id, node, 'solid').map(g => cut(g, k => k !== PLATE)), ...plateOf(id)];

// One mesh of a model, joined from its pieces: positions in metres, the four bytes of each corner as `kit`, see client/carpaint.js.
const shape = (id, node, part = 'solid') => once(`${id} ${node} ${part}`, () => {
  const pieces = part === 'solid' && (node === 'body1' || node === 'body2') ? withPlate(id, node) : piecesOf(id, node, part);
  if (!pieces.length)
    return null;
  const sum = f => pieces.reduce((s, g) => s + f(g), 0);
  const n = sum(g => g.attributes.position.count);
  const at = new Float32Array(n * 3);
  const normal = new Int16Array(n * 4);
  const kit = new Uint8Array(n * 4);
  const index = new (n < 65536 ? Uint16Array : Uint32Array)(sum(g => g.index.count));
  let v = 0;
  let k = 0;
  for (const { index: from, attributes: { position, _fold, color } } of pieces) {
    for (let i = 0; i < from.count; i++)
      index[k++] = from.array[i] + v;
    kit.set(color.array, v * 4);
    for (let i = 0; i < position.count; i++, v++) {
      at[v * 3] = position.getX(i) * UNIT;
      at[v * 3 + 1] = position.getY(i) * UNIT;
      at[v * 3 + 2] = position.getZ(i) * UNIT;
      unfold(_fold, i, normal, v * 4);
    }
  }
  if (part === 'solid' && node.startsWith('body'))
    flaps(id, at, normal, kit);
  const g = new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  g.setAttribute('kit', new THREE.BufferAttribute(kit, 4, true));
  g.computeBoundingSphere();
  if (part === 'clear')
    g.setAttribute('rim', new THREE.BufferAttribute(rims(at, index), 1));
  g.userData.shared = true;
  return g;
});

// Boxes around the parts that can come loose, by the number of the panel.
export const panels = id => once(id + ' panels', () => {
  const { position, kit } = shape(id, 'body1').attributes;
  const boxes = [];
  const at = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const k = kit.array[i * 4 + 2];
    if (k)
      (boxes[k] ||= new THREE.Box3()).expandByPoint(at.fromBufferAttribute(position, i));
  }
  return boxes;
});

// Where a blow can hit the cover of a lamp, by lamp: rear left, rear right, front left, front right. Each place as x, y, z and the distance
// from the middle of the car at which this lamp begins: some covers run on over the whole tail.
export const covers = id => once(id + ' covers', () => {
  const each = ({ position: p, kit }, name, f) => {
    for (let i = 0; i < p.count; i++)
      if (kit.array[i * 4 + 3] === kind(name))
        f(p.getX(i), p.getY(i), p.getZ(i), i);
  };
  const glass = shape(id, 'body1', 'clear').attributes;
  const from = [9, 9];
  each(shape(id, 'body1').attributes, 'tail', x => from[0] = Math.min(from[0], Math.abs(x)));
  each(glass, 'lens', (x, y, z) => from[1] = z > 0 ? Math.min(from[1], Math.abs(x)) : from[1]);
  const places = [[], [], [], []];
  each(glass, 'lens', (x, y, z, i) => {
    const end = z > 0 ? 1 : 0;
    if (Math.abs(x) > from[end] + .02)
      places[end * 2 + (x > 0 ? 0 : 1)].push([x, y, z, from[end], glass.rim.getX(i)]);
  });
  return places.map(list => {
    const deep = Math.max(...list.map(p => p[4])) * .55;
    return list.filter(p => p[4] >= deep).map(p => p.slice(0, 4));
  });
});

// Height of the car with all that stands on its roof, m.
const tall = id => once(id + ' tall', () => {
  const { position } = shape(id, 'body1').attributes;
  let top = 0;
  for (let i = 0; i < position.count; i++)
    top = Math.max(top, position.getY(i));
  return top;
});

const drum = id => once(id + ' drum', () => {
  const { r, tw } = AX[id];
  const g = new THREE.CylinderGeometry(r, r, tw, 18).rotateZ(Math.PI / 2);
  g.userData.shared = true;
  return g;
});

// Casts a shadow and leaves no trace in the picture.
const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
hidden.userData.shared = true;

// Dark patch where the car hides the road from the sky. Only colour is multiplied: alpha holds road wetness.
let under;
function contact(G, w, l) {
  under ||= new THREE.MeshBasicMaterial({
    fog: false,
    toneMapped: false,
    depthWrite: false,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    map: (() => {
      const n = 64, d = new Uint8Array(n * n * 4);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const e = (t, k) => {
            const a = Math.min(1, Math.max(0, (1 - Math.abs(t / (n - 1) * 2 - 1)) / k));
            return a * a * (3 - 2 * a);
          };
          const v = 255 * (1 - .86 * e(i, .42) * e(j, .22));
          d.set([v, v, v, 255], (j * n + i) * 4);
        }
      const t = new THREE.DataTexture(d, n, n);
      t.magFilter = t.minFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      return t;
    })() });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), under);
  m.position.y = .035;
  m.renderOrder = 1;
  G.add(m);
  return m;
}

// Only a share of the samples of every pixel is drawn, always the same ones, so the road shows through the whole car at once and not its inside.
function seeThrough(G) {
  const before = r => {
    const { seen } = G.userData;
    if (seen === 1)
      return;
    const gl = r.getContext();
    gl.enable(gl.SAMPLE_COVERAGE);
    gl.sampleCoverage(seen, false);
  };
  const after = r => {
    const gl = r.getContext();
    if (G.userData.seen !== 1)
      gl.disable(gl.SAMPLE_COVERAGE);
  };
  G.traverse(o => o.isMesh && Object.assign(o, { onBeforeRender: before, onAfterRender: after }));
}

// low: no dirt, scratches or flakes. fine: the best shapes when near. street: uniforms of client/reflect.js, for one car only.
// copy: how many cars of the same model stand before it in the race; it gets another start number and another plate then.
export function makeCar(id, paint, { low = false, fine = !low, street, copy = 0 } = {}) {
  if (!AX[id])
    id = 'bars';
  const A = AX[id];
  const L = look(id, paint, low, street, copy);
  const G = new THREE.Group();
  const body = new THREE.Group();
  const lod = new THREE.LOD();
  G.add(body);
  body.add(lod);
  L.u.axle.value.set(A.x, A.r, 0);
  L.u.fire.value.set(...A.ax, tall(id), L.u.sideLow.value);
  const { min, max } = panels(id)[PLATE];
  L.u.card.value.set((min.x + max.x) / 2, (min.y + max.y) / 2, copy, 0);
  covers(id).forEach((places, i) => places.length && L.u.blow.value[i].set(...places[(G.id * 5 + i * 3) % places.length]));

  const skip = fine ? 0 : 1;
  for (let k = skip; k < BODY.length; k++) {
    const level = new THREE.Group();
    const solid = new THREE.Mesh(shape(id, 'body' + k), L.solid);
    solid.receiveShadow = true;
    level.add(solid);
    const glass = shape(id, 'body' + k, 'clear');
    if (glass) {
      const clear = new THREE.Mesh(glass, L.clear);
      clear.receiveShadow = true;
      clear.renderOrder = 2;
      level.add(clear);
    }
    lod.addLevel(level, BODY[k - skip], .1);
  }
  const cast = new THREE.Mesh(shape(id, 'cast'), hidden);
  cast.castShadow = true;
  body.add(cast);

  const place = new THREE.InstancedBufferAttribute(new Float32Array(64), 16);
  const turn = new THREE.InstancedBufferAttribute(new Float32Array(12), 3);
  const around = new THREE.Sphere(new THREE.Vector3(0, A.r, 0), 3);
  const four = (g, m) => {
    const w = new THREE.InstancedMesh(g, m, 0);
    Object.assign(w, { count: 4, instanceMatrix: place, boundingSphere: around });
    return w;
  };
  const wheels = new THREE.LOD();
  for (let k = skip; k < WHEEL.length; k++) {
    const w = four(shape(id, 'wheel' + k), L.wheel);
    w.instanceColor = turn;
    w.receiveShadow = true;
    wheels.addLevel(w, WHEEL[k - skip], .1);
  }
  const drums = four(drum(id), hidden);
  drums.castShadow = true;
  G.add(wheels, drums);

  const glow = carGlow(id, A);
  G.add(glow);
  G.userData = {
    id,
    tall: tall(id),
    body,
    place,
    turn,
    look: L,
    power: glow.userData.power,
    pad: contact(G, ...A.pad),
    front: 0,
    rear: 0,
    heat: [0, 0],
    stop: 0,
    back: 0,
    t: Math.random() * 9,
    next: 0,
    seen: 1,
  };
  seeThrough(G);
  return G;
}

const matrix = new THREE.Matrix4();
const euler = new THREE.Euler(0, 0, 0, 'YZX');

function poseWheels(G, delta, { bp, bq, wheel }, speeds) {
  const { id, body, place, turn, front, rear, heat } = G.userData;
  const { ax, r, x, rise: most = RISE } = AX[id];
  const steer = clamp(delta, -LOCK, LOCK);
  const lift = [0, 0];
  let k = 0;
  for (const [i, z] of ax.entries())
    for (const s of [-1, 1]) {
      const up = wheel[k ^ 1];
      const rise = up - bp * z - bq * s * x;
      const travel = rise > 0 ? most * (1 - Math.exp(-rise / most)) : Math.max(-HANG, rise);
      // A tyre never cuts its wing: half of what the springs cannot take lifts the body, the other half sinks into the road.
      const rest = rise - travel;
      lift[i] = Math.max(lift[i], rest * .5);
      // A rising wheel leans in, so it slips behind the wing.
      euler.set(0, (i ? 0 : -steer) + (s < 0 ? Math.PI : 0), Math.max(0, travel) * .62 + .012);
      matrix.makeRotationFromEuler(euler).setPosition(s * (x - .10 * Math.max(0, travel)), r + up - rest * (rest > 0 ? .5 : 1), z);
      matrix.toArray(place.array, k * 16);
      const blur = clamp((Math.abs(speeds[i]) - BLUR[0]) / (BLUR[1] - BLUR[0]), 0, 1);
      turn.setXYZ(k, s * (i ? rear : front), s < 0 ? Math.PI : 0, heat[i] + Math.round(blur * 8));
      k++;
    }
  place.needsUpdate = turn.needsUpdate = true;
  const base = ax[0] - ax[1];
  body.rotation.set(-bp - (lift[0] - lift[1]) / base, 0, bq);
  body.position.y = (lift[1] * ax[0] - lift[0] * ax[1]) / base;
}

function light(u, night) {
  const { look: { u: { broken: { value: gone } }, glow }, power, stop, back } = u;
  glow('tail', .55 + .40 * stop, 0, 0);
  glow('stop', .035 + 2.1 * stop, .13 * stop, .08 * stop);
  glow('reflex', .03, 0, 0);
  glow('rev', 1.5 * back, 1.55 * back, 1.6 * back);
  glow('lamp', 3.1, 3.3, 3.6);
  const tail = (night ? .16 : .035) + .42 * stop;
  const head = night ? .6 : .14;
  for (const [i, whole] of [1 - gone.x, 1 - gone.y].entries()) {
    power[i].set(tail * whole, 0, .004 * whole);
    power[4 + i].setScalar(.5 * back * whole);
  }
  for (const [i, whole] of [1 - gone.z, 1 - gone.w].entries())
    power[2 + i].set(head * whole, head * 1.05 * whole, head * 1.15 * whole);
  power[6].set((.03 + .21 * stop) * (1 - (gone.x + gone.y) / 2), 0, 0);
  power[7].setScalar(night ? .35 * (1 - (gone.z + gone.w) / 2) : 0);
}

// v: speed forward. delta: angle of the front wheels. lock: rear wheels held by the handbrake.
// spin: how much faster than the road they turn. pose: from ride.js. night: the headlamps light the road.
export function poseCar(G, dt, { v, delta, brake, lock, spin = 0, buzz = 0, pose, night = false }) {
  const u = G.userData;
  const { r } = AX[u.id];
  // At walking speed smoking tyres already turn at some fifteen metres a second.
  const speeds = [v, lock ? 0 : v * (1 + spin) + spin * 22];
  u.t += dt;
  // The graphics card cannot turn a wheel by a huge angle: it would vanish.
  u.front = (u.front + speeds[0] / r * dt) % (2 * Math.PI);
  u.rear = (u.rear + speeds[1] / r * dt) % (2 * Math.PI);
  const reach = (from, to) => from + clamp(to - from, -dt * FULL * 4, dt * FULL * 2);
  u.stop = reach(u.stop, brake ? 1 : 0);
  u.back = reach(u.back, v < -.6 ? 1 : 0);
  // Discs glow after hard braking and cool faster in the wind.
  const work = brake && v > 0 ? 1.6 * (v / 55)**2 : 0;
  u.heat.forEach((h, i) => u.heat[i] = clamp(h + dt * (work * (i ? .6 : 1) - h * (.22 + .012 * Math.abs(v))), 0, .75));
  poseWheels(G, delta, pose, speeds);
  u.body.position.y += Math.sin(u.t * 83) * (.0012 + buzz * .006);
  u.pad.position.y = .035 - pose.gap;
  u.pad.visible = pose.gap < .3;
  light(u, night);
}

const local = new THREE.Vector3();

// Pushes the body in at a point of the car; a second blow at the same place goes deeper.
export function dent(G, x, y, z, depth) {
  const u = G.userData;
  const { value: list } = u.look.u.dent;
  local.set(x, y, z);
  const near = list.find(d => d.w && local.distanceTo(d) < .28);
  if (near) {
    near.w = Math.min(.16, near.w + depth * .5);
    return;
  }
  const at = list[u.next++ % DENTS];
  at.set(x, y, z, Math.min(.13, depth));
}
