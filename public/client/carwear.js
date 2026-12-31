import * as THREE from 'three';
import { carById } from '../shared/cars.js';
import { covers, dent, panels } from './carmodel.js';
import { seeded } from './kit.js';

// What a race does to a car, for the eye only: dirt, scratches, dents, dead lamps, parts that hang loose and fall off.
// Panels in the order of PANEL in art/car_kit.py.
const TAIL = 1;
const NOSE = 2;
const DECK = 3;
const PLATE = 4;
const LEFT = 5;
const RIGHT = 6;
const BONNET = 7;
const DOOR = 8;
const LOOSE = [TAIL, NOSE, DECK, PLATE, LEFT, RIGHT];
// What the wheels of a track throw up, by the ground beside its road.
const DUST = { sand: '#9a8159', redsoil: '#8a4626', grass: '#43372a', paving: '#383430' };
const GONE = 1.4; // seconds a lost part is seen
const CLEAR = .06; // m that a hanging plate stands off, or it would cut through the bumper below

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const state = G => G.userData.wear ||= {
  hp: 1,
  dirt: .14,
  lamps: [0, 0, 0, 0],
  slack: new Float32Array(8),
  lost: new Float32Array(8),
  rnd: seeded(G.id * 7919 + 13),
  t: 0,
  ruin: 0, // seconds since it was wrecked
  left: G.id % 2 === 0, // which door flies open then
};

// The colour of the dirt for a track. env: a row of the table of tracks in client/scene.js.
export function soil(G, env) {
  const { value } = G.userData.look.u.dirt;
  const c = new THREE.Color(DUST[env.ground] || DUST.paving).multiplyScalar(env.w > .5 ? .5 : 1);
  value.set(c.r, c.g, c.b, value.w);
}

// A blow that comes from this direction in the world. power: 0..1.
export function strike(G, dx, dz, power) {
  const w = state(G);
  const { hl, hw } = carById(G.userData.id);
  const s = Math.sin(G.rotation.y);
  const c = Math.cos(G.rotation.y);
  const x = dx * c - dz * s;
  const z = dx * s + dz * c;
  const k = 1 / Math.max(Math.abs(x) / hw, Math.abs(z) / hl, 1e-3);
  const px = clamp(x * k * .94 + (w.rnd() - .5) * .7, -hw * .94, hw * .94);
  const pz = clamp(z * k * .96 + (w.rnd() - .5) * .5, -hl * .96, hl * .96);
  dent(G, px, .50 + .35 * w.rnd(), pz, .03 + .10 * power);
  const end = Math.abs(pz) > hl * .7;
  if (end) {
    const lamp = (pz < 0 ? 0 : 2) + (px > 0 ? 0 : 1);
    if (w.lamps[lamp] < .5)
      chip(G, w, lamp, px);
    w.lamps[lamp] += power * (.35 + .65 * Math.abs(px) / hw);
  }
  const near = end ? pz < 0 ? [TAIL, PLATE, DECK] : [NOSE] : [px > 0 ? LEFT : RIGHT];
  for (const p of near)
    w.slack[p] += power * (.35 + .6 * w.rnd());
}

// The cover of a lamp is hit near the blow, or as near as a few tries bring it.
function chip(G, w, lamp, x) {
  const places = covers(G.userData.id)[lamp];
  const tries = [0, 1, 2].map(() => places[Math.floor(w.rnd() * places.length)]);
  if (places.length)
    G.userData.look.u.blow.value[lamp].set(...tries.reduce((a, b) => Math.abs(a[0] - x) < Math.abs(b[0] - x) ? a : b));
}

function mend(w, G, share) {
  for (const d of G.userData.look.u.dent.value)
    d.w = d.w * (1 - share) > .02 ? d.w * (1 - share) : 0;
  w.lamps = w.lamps.map(v => v * (1 - share));
  for (const p of LOOSE) {
    w.slack[p] *= 1 - share;
    if (share > .5)
      w.lost[p] = 0;
  }
  w.dirt *= 1 - .5 * share;
}

// A wreck: every lamp is dead, the bonnet and a door are flung open, whatever was fixed with screws hangs down. false: whole again.
export function ruin(G, on = true) {
  const w = state(G);
  w.ruin = on ? 1e-3 : 0;
  w.lamps = w.lamps.map(() => on ? 1 : 0);
  if (!on)
    for (const p of [BONNET, DOOR, DOOR + 1])
      G.userData.look.u.joint.value[p].identity();
}

// How far the dents push a point along the car: what VERTEX_NORMAL in client/carpaint.js does to the metal behind the plate.
function pushed(dents, x, y, z) {
  let sum = 0;
  for (const { x: a, y: b, z: c, w } of dents) {
    const g = 1 - ((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) / .1764;
    const inwards = clamp(c, -1.3, 1.3) - c;
    if (w > 0 && g > 0)
      sum += w * g * g * inwards / Math.hypot(a, .55 - b, inwards);
  }
  return sum;
}

// The plate is stiff. It leans on the dented metal and never sinks into it, or its letters would.
function lean(dents, { min, max }, joint) {
  if (!dents.some(d => d.w > 0))
    return;
  const [left, middle, right] = [max.x, (min.x + max.x) / 2, min.x].map(x =>
    Math.min(pushed(dents, x, min.y, min.z), pushed(dents, x, (min.y + max.y) / 2, min.z), pushed(dents, x, max.y, min.z)));
  const deep = Math.min(middle, (left + right) / 2);
  pivot.set((min.x + max.x) / 2, min.y, min.z);
  about(tilt.makeRotationY(Math.atan((right - left) / (max.x - min.x))));
  tilt.elements[14] += deep;
  joint.premultiply(tilt);
}

// What hangs on one corner then, its turn about the length of the car and about its height, rad.
const TORN = [[TAIL, .13, .20], [NOSE, .10, -.16], [DECK, .16, .10], [PLATE, .9, .1], [LEFT, .5, .9], [RIGHT, .5, -.9]];

// How far a flap has swung t seconds after the blow: it flies open, bounces back a little and stays.
const swung = t => 1 - Math.exp(-7 * t) * Math.cos(11 * t);

function flingOpen(w, boxes, joint) {
  const { min, max } = boxes[BONNET];
  const open = swung(w.ruin);
  const drop = Math.min(1, w.ruin * 3);
  for (const [p, roll, yaw] of TORN) {
    const box = boxes[p];
    const s = (p & 1 ? 1 : -1) * (w.left ? 1 : -1);
    if (!box)
      continue;
    pivot.set(s > 0 ? box.max.x : box.min.x, box.max.y, (box.min.z + box.max.z) / 2);
    about(joint[p].makeRotationZ(s * roll * drop).multiply(turn.makeRotationY(-s * yaw * drop)));
    if (p === PLATE)
      joint[p].elements[14] -= CLEAR * drop;
  }
  pivot.set(0, max.y - .02, min.z);
  about(joint[BONNET].makeRotationX(-.78 * open).multiply(turn.makeRotationZ(.10 * open)));
  const p = DOOR + (w.left ? 0 : 1);
  const door = boxes[p];
  const s = w.left ? 1 : -1;
  pivot.set(s > 0 ? door.max.x : door.min.x, door.min.y, door.max.z);
  about(joint[p].makeRotationY(-s * .95 * open).multiply(turn.makeRotationX(.07 * open)));
}

const turn = new THREE.Matrix4();
const tilt = new THREE.Matrix4();
const pivot = new THREE.Vector3();

// Turns a rotation about the origin into one about the pivot.
function about(joint) {
  joint.multiply(turn.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
  joint.elements[12] += pivot.x;
  joint.elements[13] += pivot.y;
  joint.elements[14] += pivot.z;
}

// The place of a loose part: it hangs on one corner and shakes; once lost it stays behind on the road.
function hang(w, p, box, joint, v) {
  const slack = Math.min(1, w.slack[p]);
  const side = p & 1 ? 1 : -1;
  const shake = Math.sin(w.t * (17 + p * 3)) * Math.min(1, v / 40) * slack;
  const mirror = p === LEFT || p === RIGHT;
  if (mirror) {
    const s = p === LEFT ? 1 : -1;
    pivot.set(s > 0 ? box.min.x : box.max.x, box.min.y, (box.min.z + box.max.z) / 2);
    joint.makeRotationY(s * (1.05 * slack + shake * .06)).multiply(turn.makeRotationZ(-s * .35 * slack));
  } else {
    // The far end may not reach the road.
    const room = clamp((box.min.y - .05) / (box.max.x - box.min.x), 0, .1);
    const most = p === PLATE ? .42 : p === DECK ? .06 : room;
    pivot.set(side > 0 ? box.max.x : box.min.x, box.max.y, (box.min.z + box.max.z) / 2);
    joint.makeRotationZ(side * (most * slack + shake * most * .25));
    if (p === PLATE)
      joint.multiply(turn.makeRotationX(.14 * slack));
  }
  const t = w.lost[p];
  if (t > 0) {
    joint.multiply(turn.makeRotationX(-t * 9)).multiply(turn.makeRotationY(t * 5 * side));
    turn.makeTranslation(-pivot.x, -pivot.y, -pivot.z);
    joint.multiply(turn);
    joint.elements[12] += pivot.x + side * t * 1.2;
    joint.elements[13] += Math.max(.12, pivot.y + 1.6 * t - 4.9 * t * t);
    joint.elements[14] += pivot.z - Math.max(4, v) * t * .8;
    if (t >= GONE)
      joint.makeScale(0, 0, 0);
    return;
  }
  about(joint);
  if (p === PLATE)
    joint.elements[14] -= CLEAR * smooth(.05, .5, slack);
}

// Runs once per frame for every car. hp: health 0..1. loose: soft ground under the wheels, 0..1. wet: water on the road, 0..1. v: speed.
export function wear(G, dt, { hp, loose, wet, v }) {
  const w = state(G);
  const { u } = G.userData.look;
  w.t += dt;
  if (hp > w.hp + .02)
    mend(w, G, Math.min(1, (hp - w.hp) / (1.001 - w.hp)));
  w.hp = hp;
  const hurt = 1 - hp;
  const drive = Math.min(1, Math.abs(v) / 25);
  w.dirt = Math.min(.8, w.dirt + dt * drive * (.0012 + .05 * loose + .004 * wet));
  u.dirt.value.w = w.dirt;
  u.worn.value = .12 + .85 * hurt;
  u.cracked.value = smooth(.55, .85, hurt);
  // A car close to its end loses lamps and parts by itself.
  const weak = smooth(.68, .95, hurt);
  const dead = w.lamps.map((l, i) => {
    const q = l + (i === (G.id & 1) ? weak : weak * .6);
    // Almost nothing: the light still flickers, but its cover is broken.
    return q > .75 ? 1 : q > .5 ? Math.sin(w.t * 47 + i) * Math.sin(w.t * 13) > .1 ? 1 : .01 : 0;
  });
  u.broken.value.fromArray(dead);
  const boxes = panels(G.userData.id);
  if (w.ruin) {
    w.ruin += dt;
    flingOpen(w, boxes, u.joint.value);
    return;
  }
  for (const p of LOOSE) {
    const box = boxes[p];
    if (!box)
      continue;
    if (w.slack[p] > .02 || w.lost[p]) {
      if (w.lost[p] || w.slack[p] > (p === DECK ? 1.7 : 1.25) && hurt > .35)
        w.lost[p] = Math.min(GONE, w.lost[p] + dt);
      hang(w, p, box, u.joint.value[p], Math.abs(v));
    } else
      u.joint.value[p].identity();
    if (p === PLATE && !w.lost[p])
      lean(u.dent.value, box, u.joint.value[p]);
  }
}
