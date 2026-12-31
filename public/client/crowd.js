import * as THREE from 'three';
import { own } from './assets.js';
import { Herd, shape } from './herd.js';

// People. All figures share one skeleton; their poses are worked out here once and kept in a picture that the vertex shader reads,
// so a thousand of them move without any work for the processor.
// Joints of the figure as modelled, metres; must be those of art/street_people.py. Left is +x, forward is +z.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const J = { pelvis: V(0, .97, 0), chest: V(0, 1.07, 0), head: V(0, 1.47, -.015), arm: V(.178, 1.42, -.015), fore: V(.369, 1.208, -.025), hand: V(.5225, 1.011, .026), thigh: V(.092, .925, 0), shin: V(.10, .505, .012), foot: V(.105, .085, -.02) };
const GRIP = J.hand.clone().add(J.hand.clone().sub(J.fore).normalize().multiplyScalar(.10)).multiply(V(-1, 1, 1));
// Where the palm of the hanging left hand looks.
const PALM = J.hand.clone().sub(J.fore).cross(V(0, 0, 1)).normalize();
const BONES = 14, FRAMES = 16;
const side = (v, s) => V(v.x * s, v.y, v.z);
const Q = (p = 0, y = 0, r = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(p, y, r, 'YXZ'));
// Two bones from a to b with the joint on the side of pole.
const bend = (a, b, l1, l2, pole) => {
  const d = b.clone().sub(a), l = Math.min(d.length(), (l1 + l2) * .999);
  d.normalize();
  const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  return [a.clone().addScaledVector(d, x).addScaledVector(n, h), a.clone().addScaledVector(d, l)];
};

const TAU = Math.PI * 2, { sin, cos, max, abs, PI } = Math;
// A pose: where the hips are, how the trunk and the head turn (pitch, yaw, roll), where hands and ankles go and which way elbows point.
// Hands are given from the chest: x outwards, y as a height on the standing figure, z forward. [left, right]. palms: where the palms look.
const DOWN = [.245, .90, .03], OUT = [.5, 0, -1], AHEAD = [0, 0, 1], INWARD = [-1, 0, 0], FLOOR = [0, -1, 0];
const stand = (t, o = {}) => ({ hip: [.018 * sin(t), -.012, 0], pelvis: [0, 0, .03 * sin(t)], chest: [.03 + .012 * cos(t * 2), 0, -.03 * sin(t)], head: [.05, .35 * sin(t + 1), 0], hands: [DOWN, DOWN], elbows: [OUT, OUT], feet: [[.13, .085, .02], [.12, .085, -.05]], turn: [.12, .22], grip: [0, 0, 0], ...o });
// Half a step in metres, and what one turn of the pose brings a walker forward.
const REACH = .345, STRIDE = REACH / .3;
const step = (t, k) => {
  // One foot: on the ground it goes back evenly, in the air it swings forward.
  const p = ((t / TAU + k) % 1 + 1) % 1;
  if (p < .6)
    return [REACH * (1 - p / .3), .085 + max(0, p - .45) * .5, max(0, (p - .42) * 3)];
  const q = (p - .6) / .4;
  return [-REACH + 2 * REACH * q * q * (3 - 2 * q), .085 + .075 * sin(q * PI) + .075 * (1 - q) ** 2, .5 * (1 - q) - .35 * q];
};
export const CLIPS = {
  idle: t => stand(t),
  pockets: t => stand(t, { hands: [[.185, .955, .085], [.185, .955, .085]], elbows: [[1, 0, -.7], [1, 0, -.7]] }),
  crossed: t => stand(t, { hands: [[-.13, 1.225, .215], [-.12, 1.175, .235]], elbows: [[.9, -.7, .5], [.9, -.7, .5]], chest: [.0, .06 * sin(t), 0] }),
  hips: t => stand(t, { hands: [DOWN, [.178, 1.03, .05]], elbows: [OUT, [1, 0, -.25]], hip: [.035, -.015, 0], pelvis: [0, 0, .07], chest: [.02, 0, -.07] }),
  phone: t => stand(t, { hands: [DOWN, [.02, 1.255, .30]], elbows: [OUT, [.5, -1, -.2]], head: [.42, -.12, 0], grip: [-.55, .1, 0] }),
  film: t => stand(t, { hands: [[-.035, 1.565, .40], [.035, 1.60, .40]], elbows: [[.6, -1, .1], [.6, -1, .1]], head: [-.02, 0, 0], chest: [-.03, .55 * sin(t), 0], grip: [0, 0, PI / 2] }),
  over: t => stand(t, { hands: [DOWN, [.10, 1.99, .20]], elbows: [OUT, [1, .2, .1]], chest: [-.05, .45 * sin(t), .04], head: [-.10, .1, 0], grip: [.15, 0, PI / 2] }),
  wave: t => stand(t, { hands: [DOWN, [.30 + .15 * sin(t * 2), 1.96, .10]], elbows: [OUT, [1, 0, 0]], chest: [0, .15 * sin(t), .06], head: [-.03, .2 * sin(t), 0], palms: [null, AHEAD] }),
  cheer: t => {
    const up = max(0, sin(t * 2));
    return stand(t, { hip: [0, -.05 + .17 * up, 0], feet: [[.15, .085 + .14 * up, .0], [.15, .085 + .14 * up, -.03]], hands: [[.27 + .05 * cos(t * 2), 1.93 + .07 * up, .08], [.30 - .05 * cos(t * 2), 1.90 + .1 * up, .10]], elbows: [[1, -.2, .2], [1, -.2, .2]], chest: [-.06, .1 * sin(t), 0], head: [-.12, 0, 0], palms: [AHEAD, AHEAD] });
  },
  clap: t => {
    const g = .035 + .11 * (.5 + .5 * cos(t * 4));
    return stand(t, { hands: [[g, 1.36, .33], [g, 1.34, .33]], elbows: [[1, -.6, -.1], [1, -.6, -.1]], head: [0, .15 * sin(t), 0], palms: [INWARD, INWARD] });
  },
  fist: t => {
    const k = .5 + .5 * sin(t * 3);
    return stand(t, { hip: [0, -.03 + .03 * k, 0], hands: [[.20, 1.12, .20], [.235, 1.52 + .42 * k, .20 - .06 * k]], elbows: [[1, -.4, -.6], [.8, -.4, .5]], chest: [-.02, -.12, .03 * k], head: [-.06, .1, 0] });
  },
  point: t => stand(t, { hands: [DOWN, [.20, 1.47 + .03 * sin(t * 2), .54]], elbows: [OUT, [.6, -.8, 0]], chest: [0, -.25, 0], head: [0, .25, 0], palms: [null, FLOOR] }),
  lean: t => stand(t, { hip: [0, -.03, -.24], pelvis: [.22, 0, 0], chest: [.40, .1 * sin(t), 0], head: [-.42, .5 * sin(t), 0], hands: [[.13, 1.12, .53], [.10, 1.12, .56]], elbows: [[1, -.6, 0], [1, -.6, 0]], feet: [[.12, .085, -.28], [.12, .085, -.42]], palms: [FLOOR, FLOOR] }),
  talk: t => stand(t, { hands: [[.20 + .05 * sin(t * 2), 1.22 + .07 * sin(t * 3), .30], [.17, 1.14 + .03 * cos(t * 2), .24]], elbows: [[.8, -1, -.4], [.8, -1, -.4]], head: [.02, .25 + .1 * sin(t * 2), .05 * sin(t)] }),
  call: t => stand(t, { hands: [[.185, .955, .085], [.092, 1.565, .035]], elbows: [[1, 0, -.7], [1, -.5, .4]], head: [.06, .3 * sin(t), -.10], grip: [0, -PI / 2, .25] }),
  flag: t => stand(t, { hands: [[.12, 1.14, .30], [.16 + .10 * sin(t * 2), 1.56, .28]], elbows: [[1, -.5, 0], [1, -.4, .1]], chest: [-.02, .08 * sin(t * 2), 0], head: [-.05, .1, 0], grip: [.2, 0, .45 * sin(t * 2 + .6)] }),
  swing: t => stand(t, { hip: [.03 * sin(t * 2), -.02, 0], hands: [[.27, 1.62, .15], [.27 + .20 * sin(t * 2), 1.88, .16]], elbows: [[1, 0, .1], [1, 0, .1]], chest: [-.05, 0, .06 * sin(t * 2)], head: [-.08, 0, 0], grip: [.1, 0, .85 * sin(t * 2 + .5)] }),
  banner: t => stand(t, { hands: [[.31, 1.86 + .02 * sin(t), .13], [.31, 1.86 + .02 * sin(t), .13]], elbows: [[1, 0, 0], [1, 0, 0]], head: [-.05, .3 * sin(t), 0] }),
  sit: t => ({ ...stand(t), hip: [0, -.475, 0], pelvis: [-.10, 0, 0], chest: [.05, .08 * sin(t), 0], hands: [[.13, .985, .36], [.13, .985, .36]], elbows: [[1, -.6, -.4], [1, -.6, -.4]], feet: [[.12, .085, .43], [.11, .085, .37]], palms: [FLOOR, FLOOR] }),
  table: t => ({ ...stand(t), hip: [0, -.475, 0], pelvis: [.03, 0, 0], chest: [.16, .12 * sin(t), 0], head: [.02, .4 * sin(t + 1), 0], hands: [[.16, 1.17, .42], [.05, 1.24 + .12 * max(0, sin(t)), .36 - .08 * max(0, sin(t))]], elbows: [[1, -.6, -.2], [1, -.6, -.2]], feet: [[.13, .085, .40], [.13, .085, .24]] }),
  walk: t => {
    // The hips are highest over the foot that carries, three tenths of a turn after it came down.
    const l = step(t, 0), r = step(t, .5), s = cos(t);
    return { hip: [.016 * sin(t), -.030 + .020 * cos(t * 2 - .6 * TAU), 0], pelvis: [.03, -.10 * s, .03 * sin(t)], chest: [.05, .13 * s, 0], head: [.02, 0, 0], hands: [[.235, .945 + .05 * abs(s), .02 - .22 * s], [.235, .945 + .05 * abs(s), .02 + .22 * s]], elbows: [[.35, 0, -1], [.35, 0, -1]], feet: [[.085, l[1], l[0]], [.085, r[1], r[0]]], tip: [l[2], r[2]], turn: [.05, .05], grip: [0, 0, 0] };
  },
};
// Turns of a pose per second; people at rest move slowly.
const PACE = { cheer: .6, clap: .55, wave: .5, fist: .42, flag: .4, swing: .42, talk: .24, walk: 1.05 };
export const CLIP = Object.fromEntries(Object.keys(CLIPS).map((k, i) => [k, i]));

function matrices(pose, out, o) {
  const m4 = (at, q, rest) => new THREE.Matrix4().compose(at, q, V(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-rest.x, -rest.y, -rest.z));
  const M = [], hip = J.pelvis.clone().add(V(...pose.hip)), qp = Q(...pose.pelvis);
  M[0] = m4(hip, qp, J.pelvis);
  const waist = J.chest.clone().applyMatrix4(M[0]), qc = qp.clone().multiply(Q(...pose.chest));
  M[1] = m4(waist, qc, J.chest);
  // The head stays level: it takes only half of the lean of the chest.
  M[2] = m4(J.head.clone().applyMatrix4(M[1]), qp.clone().multiply(Q(pose.chest[0] * .35 + pose.head[0], pose.chest[1] * .8 + pose.head[1], pose.chest[2] * .4 + pose.head[2])), J.head);
  const swing = (rest, now, q) => {
    const a = rest.clone().applyQuaternion(q).normalize();
    return new THREE.Quaternion().setFromUnitVectors(a, now.clone().normalize()).multiply(q);
  };
  [1, -1].forEach((s, k) => {
    const a = side(J.arm, s), e = side(J.fore, s), h = side(J.hand, s), A = a.clone().applyMatrix4(M[1]);
    const t = V(...pose.hands[k]), T = V(t.x * s, t.y, t.z).applyMatrix4(M[1]), p = V(pose.elbows[k][0] * s, pose.elbows[k][1], pose.elbows[k][2]).applyQuaternion(qc);
    const [E, H] = bend(A, T, e.distanceTo(a), h.distanceTo(e), p);
    const q1 = swing(e.clone().sub(a), E.clone().sub(A), qc), q2 = swing(h.clone().sub(e), H.clone().sub(E), q1);
    if (pose.palms?.[k]) {
      const palm = V(...pose.palms[k]).multiply(V(s, 1, 1)).applyQuaternion(qc), along = H.clone().sub(E).normalize(), now = PALM.clone().multiply(V(s, 1, 1)).applyQuaternion(q2);
      const flat = v => v.addScaledVector(along, -v.dot(along)).normalize();
      flat(palm);
      flat(now);
      q2.premultiply(new THREE.Quaternion().setFromAxisAngle(along, Math.atan2(now.clone().cross(palm).dot(along), now.dot(palm))));
    }
    M[3 + k * 2] = m4(A, q1, a);
    M[4 + k * 2] = m4(E, q2, e);
    if (s < 0)
      M[13] = m4(GRIP.clone().applyMatrix4(M[6]), qc.clone().multiply(Q(...pose.grip)), GRIP);
    const th = side(J.thigh, s), sh = side(J.shin, s), f = side(J.foot, s), B = th.clone().applyMatrix4(M[0]);
    const F = V(pose.feet[k][0] * s, pose.feet[k][1], pose.feet[k][2]);
    const [K, G] = bend(B, F, sh.distanceTo(th), f.distanceTo(sh), V(.10 * s, 0, 1));
    const q3 = swing(sh.clone().sub(th), K.clone().sub(B), qp), q4 = swing(f.clone().sub(sh), G.clone().sub(K), q3);
    M[7 + k * 3] = m4(B, q3, th);
    M[8 + k * 3] = m4(K, q4, sh);
    M[9 + k * 3] = m4(G, Q(pose.tip?.[k] || 0, pose.turn[k] * s, 0), f);
  });
  M.forEach((m, b) => {
    const e = m.elements;
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++)
        out[o + (b * 3 + r) * 4 + c] = e[c * 4 + r];
  });
}

const poses = () => {
  const names = Object.keys(CLIPS), w = BONES * 3, h = names.length * FRAMES, d = new Float32Array(w * h * 4);
  names.forEach((n, k) => {
    for (let f = 0; f < FRAMES; f++)
      matrices(CLIPS[n](f / FRAMES * TAU), d, (k * FRAMES + f) * w * 4);
  });
  const half = new Uint16Array(d.length);
  for (let i = 0; i < d.length; i++)
    half[i] = THREE.DataUtils.toHalfFloat(d[i]);
  const t = new THREE.DataTexture(half, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.needsUpdate = true;
  return own(t);
};

// Where a figure takes its colours from. Everything above 7 is a thing that only some of them have.
export const HAS = { cap: 1, phone: 2, pack: 4, bag: 8, glasses: 16, scarf: 32, pole: 64, flag: 128, camera: 256, beard: 512 };
const SKINS = ['#d6a588', '#c79273', '#ae7a58', '#875a3f', '#5d3b29', '#3c251a'];
const ACCENTS = ['#b3372a', '#e8e4d8', '#23262b', '#d8a21c'], INNERS = ['#cfccc2', '#1c1d20', '#8d9297', '#a9b3ba'];
const SHOES = ['#cbc7bc', '#1b1a1a', '#3a2c22', '#1b1a1a'];
const HAIRS = ['#17120f', '#2a1c14', '#3d291b', '#5c4029', '#8a6b45', '#77736e', '#4d2517'];
// Figures in trousers: marshals wear a vest over them.
const TROUSERS = ['hoodie', 'jacket', 'tee', 'woman'];

// The vertex shader: two bones, two frames of the pose picture and the colour of the garment.
const HEAD = `uniform sampler2D uPose;uniform float uTime;attribute vec4 kind,iMove,iWear,iMore;
mat4 row(int x,int y){return mat4(texelFetch(uPose,ivec2(x,y),0),texelFetch(uPose,ivec2(x+1,y),0),texelFetch(uPose,ivec2(x+2,y),0),vec4(0.,0.,0.,1.));}
mat4 boneOf(float b,float f){int x=int(b+.5)*3,y=int(iMove.x+.5)*${FRAMES};float g=floor(f);return row(x,y+int(mod(g,${FRAMES}.)))*(1.-f+g)+row(x,y+int(mod(g+1.,${FRAMES}.)))*(f-g);}
bool worn(float r){float who=floor(r/32.);r-=who*32.;return (who<.5||mod(floor(iMove.w/exp2(9.+who)),2.)>.5)&&(r<7.5||mod(floor(iMove.w/exp2(r<16.5?r-8.:9.)),2.)>.5);}`;
const BODY = `float reg=mod(kind.w,32.),fr=fract(uTime*iMove.z+iMove.y)*${FRAMES}.;bool on=worn(kind.w);mat4 bm=mat4(1.);
if(on){bm=boneOf(kind.x,fr);if(kind.z<254.5)bm=bm*(kind.z/255.)+boneOf(kind.y,fr)*(1.-kind.z/255.);}
vec3 rest=position;if(reg>14.5&&reg<15.5){float q=clamp((${GRIP.x.toFixed(3)}-rest.x)/.62,0.,1.);rest.z+=sin(uTime*9.+iMove.y*40.-q*6.)*.11*q;rest.y+=sin(uTime*7.+iMove.y*40.-q*4.)*.05*q;}
if(!on)rest=vec3(0.,1.,0.);`;

// Several figures in one shape. The region of every corner says which figure it belongs to, and a copy shows the one it has the bit of.
const FIGURE = 1024;
function joined(list) {
  const g = new THREE.BufferGeometry(), n = list.map(q => q.attributes.position.count), all = n.reduce((a, b) => a + b, 0);
  const p = new Float32Array(all * 3), up = new Float32Array(all * 3), c = new Uint8Array(all * 4), k = new Uint8Array(all * 4), ix = [];
  let o = 0;
  list.forEach((q, who) => {
    const { position, normal, color, kind } = q.attributes;
    for (let i = 0, a = o * 3, b = o * 4; i < n[who]; i++, a += 3, b += 4) {
      p[a] = position.getX(i);
      p[a + 1] = position.getY(i);
      p[a + 2] = position.getZ(i);
      up[a] = normal.getX(i);
      up[a + 1] = normal.getY(i);
      up[a + 2] = normal.getZ(i);
      c[b] = Math.round(color.getX(i) * 255);
      c[b + 1] = Math.round(color.getY(i) * 255);
      c[b + 2] = Math.round(color.getZ(i) * 255);
      c[b + 3] = Math.round(color.getW(i) * 255);
      k[b] = kind.getX(i);
      k[b + 1] = kind.getY(i);
      k[b + 2] = kind.getZ(i);
      k[b + 3] = kind.getW(i) + 32 * (who + 1);
    }
    for (const v of q.index.array)
      ix.push(v + o);
    o += n[who];
  });
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 4, true));
  g.setAttribute('kind', new THREE.BufferAttribute(k, 4));
  g.setIndex(ix);
  return g;
}

// The coarse figure with one corner where several meet: from afar nobody sees its edges, and the bones, the dearest part of a corner, are read once.
function welded(g) {
  const { position, normal, color, kind } = g.attributes, at = new Map(), first = [], to = [], sum = [];
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map(v => Math.round(v * 500)).concat(kind.getX(i), kind.getY(i), kind.getZ(i), kind.getW(i)).join();
    if (!at.has(key)) {
      at.set(key, first.push(i) - 1);
      sum.push([0, 0, 0]);
    }
    const k = to[i] = at.get(key);
    [normal.getX(i), normal.getY(i), normal.getZ(i)].forEach((v, j) => sum[k][j] += v);
  }
  const q = new THREE.BufferGeometry(), read = a => first.flatMap(i => [a.getX(i), a.getY(i), a.getZ(i), a.getW(i)]);
  q.setAttribute('position', new THREE.Float32BufferAttribute(first.flatMap(i => [position.getX(i), position.getY(i), position.getZ(i)]), 3));
  q.setAttribute('normal', new THREE.Float32BufferAttribute(sum.flatMap(v => v.map(c => c / (Math.hypot(...v) || 1))), 3));
  q.setAttribute('color', new THREE.Float32BufferAttribute(read(color), 4));
  q.setAttribute('kind', new THREE.BufferAttribute(new Uint8Array(read(kind)), 4));
  q.setIndex(Array.from(g.index.array, v => to[v]));
  return q;
}

// Walkers go PATH metres to and fro along their own z, as fast as their feet carry them.
const PATH = 14;
const GOING = `float way=1.;if(int(iMove.x+.5)==${Object.keys(CLIPS).indexOf('walk')}){float q=mod(uTime*iMove.z*${STRIDE}+iMove.y*${2 * PATH}.,${2 * PATH}.);way=q<${PATH}.?1.:-1.;}`;
const MOVED = `vec3 transformed=(vec4(rest,1.)*bm).xyz;if(int(iMove.x+.5)==${Object.keys(CLIPS).indexOf('walk')}){
float q=mod(uTime*iMove.z*${STRIDE}+iMove.y*${2 * PATH}.,${2 * PATH}.);transformed.xz*=way;transformed.z+=abs(q-${PATH}.)*-1.+${PATH / 2}.;}`;

export class Crowd {
  // dress: figures of this city with their share and the colours of their clothes. lit: 0 by day .. 1 at night, when cameras flash.
  // together: all figures in one herd, which saves draw calls where few people stand; far away they all are the first figure. cast: throws shadows.
  constructor(herds, dress, { low = false, lit = 0, reach = [15, 46, 300], together = false, cast = true } = {}) {
    this.time = { value: 0 };
    const u = { uPose: { value: poses() }, uTime: this.time }, flash = { value: lit * 45 };
    const mat = new THREE.MeshStandardMaterial({ roughness: .88, envMapIntensity: 1, side: 2 });
    mat.customProgramCacheKey = () => 'crowd';
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u, { uTone: { value: this.tones }, uFlash: flash });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        ${HEAD}uniform vec3 uTone[96];uniform float uFlash;varying vec3 vRest,vTone;varying float vShade;flat varying vec4 vWear;flat varying float vFlash;`)
        .replace('#include <beginnormal_vertex>', BODY + GOING + 'vec3 objectNormal=(vec4(normal,0.)*bm).xyz;objectNormal.xz*=way;')
        .replace('#include <begin_vertex>', `vTone=color.rgb*color.rgb;vShade=color.a;
        float ti=reg<.5?iWear.x:reg<1.5||reg>16.5?iWear.y:reg<2.5?iWear.z:reg<3.5?iMore.z:reg<4.5?iMore.w:reg<5.5?iMore.y:iMore.x;
        if(reg<5.5||reg>6.5&&reg<8.5||reg>9.5&&reg<11.5||reg>12.5&&reg<13.5||reg>14.5&&reg<15.5||reg>16.5)vTone*=uTone[int(ti+.5)];
        // One flash in half a minute from everybody who films.
        vFlash=(reg>8.5&&reg<9.5||reg>15.5&&reg<16.5)?uFlash*step(fract(uTime*.034+iMove.y*17.),.003):0.;
        ${MOVED}vRest=position;vWear=vec4(reg>14.5&&reg<15.5?floor(fract(iMove.y*7.31)*5.):iWear.w,reg,iMore.x,iMore.y);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRest,vTone;varying float vShade;flat varying vec4 vWear;flat varying float vFlash;uniform vec3 uTone[96];
        float ell(vec2 p,vec2 c,vec2 r){vec2 q=(p-c)/r;return 1.-smoothstep(.75,1.25,dot(q,q));}`)
        .replace('#include <color_fragment>', `vec3 c=vTone;vec3 r=vRest;float reg=vWear.y,pat=vWear.x,px=fwidth(r.y)+fwidth(r.x);vec3 two=uTone[int(vWear.z+.5)]*.8;
        if(reg>1.5&&reg<2.5&&px<.05){
          float s=sin(r.x*61.+sin(r.y*23.)*2.)*sin(r.y*37.+r.z*29.);c*=1.+.10*s;
          if(pat>.5&&pat<1.5)c=mix(c,two,smoothstep(.55-px*14.,.55+px*14.,abs(fract(r.y*14.)-.5)*2.)*.8);
          else if(pat>1.5&&pat<2.5){float a=step(.6,fract(r.x*21.)),b=step(.6,fract(r.y*21.));c=mix(c,two*.6,(a+b)*.32);}
          else if(pat>2.5&&pat<3.5)c=mix(c,two,step(1.27,r.y)*step(r.y,1.37)*step(abs(r.x),.075)*step(0.,r.z));
          else if(pat>3.5&&pat<4.5)c=mix(c,two,step(1.335,r.y+abs(r.x)*.28));
          // Flowers, then the vest of a marshal, silk with a zigzag weave and a striped coat.
          else if(pat>4.5&&pat<5.5){vec2 q=(r.xy+r.z*.4)*vec2(17.,14.);q.y+=.5*floor(q.x);vec2 g=fract(q)-.5;float h=fract(sin(dot(floor(q),vec2(127.1,311.7)))*43758.5),pe=.27+.11*cos(atan(g.y,g.x)*5.+h*6.),d=length(g+.1*vec2(sin(h*40.),cos(h*31.)));
            c=mix(c,two,(1.-smoothstep(pe-.05-px*9.,pe+.05+px*9.,d))*step(.25,h)*.85);c=mix(c,vec3(.55,.42,.12),(1.-smoothstep(.05,.10+px*9.,d))*step(.25,h));}
          else if(pat>5.5&&pat<6.5){float b=max(step(abs(r.y-1.09),.028),step(abs(r.y-1.22),.028));c=mix(vec3(.95,.27,.02),vec3(.78,.80,.80),b);}
          else if(pat>6.5&&pat<7.5){float w=fract((r.x+r.z*.6)*7.+abs(fract(r.y*3.6)-.5)*1.3+.05*sin(r.y*210.)),e=.03+px*7.;
            c=mix(c,two,smoothstep(.22-e,.22+e,w)-smoothstep(.52-e,.52+e,w));c=mix(c,vec3(.50,.45,.34),smoothstep(.62-e,.62+e,w)-smoothstep(.74-e,.74+e,w));}
          else if(pat>7.5)c=mix(c,two,smoothstep(.56-px*12.,.56+px*12.,abs(fract((r.x+r.z*.6)*15.)-.5)*2.)*.75);
        }
        if(reg>14.5&&reg<15.5){vec2 q=vec2((${GRIP.x.toFixed(3)}-r.x)/.62,(r.y-${(GRIP.y + .6).toFixed(3)})/.42);vec3 o=uTone[int(vWear.w+.5)];
          if(pat<.5)c=mix(vec3(.012),vec3(.72),step(.5,fract((floor(q.x*6.)+floor(q.y*4.))*.5)));else if(pat<1.5)c=mix(c,o,step(.5,q.y));else if(pat<2.5)c=mix(c,o,step(abs(q.x*.42-q.y*.42+.08),.07));}
        if(reg>2.5&&reg<3.5)c*=1.+.16*smoothstep(.12,.0,abs(r.y-.72))*step(0.,r.z)+.05*sin(r.y*70.);
        if(reg<.5&&r.y>1.55&&r.z>.05&&px<.02){vec2 f=vec2(abs(r.x),r.y);
          c=mix(c,vec3(.80,.77,.74),ell(f,vec2(.0315,1.6555),vec2(.0135,.0060))*.8);c=mix(c,vec3(.03,.02,.016),ell(f,vec2(.0315,1.6560),vec2(.0062,.0066)));
          c=mix(c,vec3(.05,.03,.02),ell(f,vec2(.034,1.6775),vec2(.019,.0042))*.8);c=mix(c,vec3(.42,.13,.10),ell(f,vec2(0.,1.5965),vec2(.023,.0052))*.65);
          c*=1.-.22*ell(f,vec2(.031,1.660),vec2(.026,.018));}
        diffuseColor.rgb=c;`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(.92,.96,1.)*vFlash;')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vShade;reflectedLight.indirectSpecular*=vShade*vShade;reflectedLight.directDiffuse*=.45+.55*vShade;');
    };
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: 2 });
    depth.customProgramCacheKey = () => 'crowd-shadow';
    depth.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <begin_vertex>', BODY + GOING + MOVED);
    };
    mat.vertexColors = true;
    this.tones = Array.from({ length: 96 }, () => new THREE.Color('#888'));
    this.used = 0;
    this.index = new Map();
    this.dress = dress.map(d => ({ ...d, sum: 0 }));
    let sum = 0;
    for (const d of this.dress)
      d.sum = sum += d.share ?? 1;
    this.sum = sum;
    this.herd = {};
    this.figure = {};
    const extra = ['iMove', 'iWear', 'iMore'];
    const make = g => herds.add(new Herd(low ? [[g[1], 24, 0], [g[2], 200, 0]] : g.map((g, k) => [g, reach[k], cast && k < 2]), mat, { extra, depth }));
    if (together) {
      const names = [...new Set(this.dress.map(d => d.who))], herd = make([0, 1].map(k => joined(names.map(w => shape(`${w}_${k}`)))).concat(welded(shape(names[0] + '_2'))));
      names.forEach((w, k) => {
        this.herd[w] = herd;
        this.figure[w] = FIGURE << k;
      });
      return;
    }
    for (const d of this.dress) {
      const g = [0, 1, 2].map(k => shape(`${d.who}_${k}`));
      if (g[0])
        this.herd[d.who] ||= make(g);
    }
  }
  tone(c) {
    if (!this.index.has(c)) {
      const k = this.used < 96 ? this.used++ : 95;
      this.tones[k].set(c);
      this.index.set(c, k);
    }
    return this.index.get(c);
  }
  // One person. clip: name of CLIPS; o.who: which figure; o.has: things carried; o.speed: turns of the pose per second; o.vest: a marshal;
  // o.accent: colour of flag and cap; o.top: that of the shirt; o.kid; o.grade: how much the ground climbs along the way of a walker.
  // Returns what the person wears and carries, as bits of HAS.
  put(rnd, x, y, z, ry, clip = 'idle', o = {}) {
    const pick = l => l[Math.floor(rnd() * l.length)], r = rnd() * this.sum;
    const fits = o.vest ? q => TROUSERS.includes(q.who) : o.who ? q => q.who === o.who : q => r <= q.sum;
    const d = this.dress.find(fits) || this.dress[0], h = this.herd[d.who];
    if (!h)
      return;
    let has = this.figure[d.who] || 0;
    const chance = { cap: .16, glasses: .22, pack: .16, bag: .5, scarf: .3, beard: .3, ...d.odds };
    for (const [k, p] of Object.entries(chance))
      if (rnd() < p)
        has |= HAS[k];
    if (clip === 'phone' || clip === 'call' || (clip === 'film' || clip === 'over') && rnd() < .8)
      has |= HAS.phone;
    else if (clip === 'film')
      has |= HAS.camera;
    if (clip === 'flag' || clip === 'swing')
      has |= HAS.pole | HAS.flag;
    for (const k of o.has || [])
      has |= HAS[k];
    const skin = SKINS[Math.floor(rnd() ** (d.dark ?? 1.4) * (d.skins ?? 6))], hair = pick(rnd() < .12 ? HAIRS : d.hair || HAIRS);
    const s = (d.size ?? 1) * (.93 + rnd() * .13) * (o.kid ? .70 : 1), pat = o.vest ? 6 : rnd() < (d.plain ?? .8) ? 0 : pick(d.patterns || [1, 2, 3, 4]);
    const t = c => this.tone(c), deep = s * (.95 + rnd() * .12), wide = s * (.95 + rnd() * .12);
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).scale(V(wide, s, deep));
    m.elements[9] = (o.grade || 0) * deep;
    const move = [CLIP[clip], rnd(), (o.speed ?? PACE[clip] ?? .16) * (.8 + rnd() * .4), has], wear = [t(skin), t(hair), t(o.top || pick(d.top)), o.top ? 0 : pat];
    h.add(m, move, wear, [t(o.accent || pick(d.accent || ACCENTS)), t(pick(d.inner || INNERS)), t(pick(d.legs)), t(pick(d.shoes || SHOES))]);
    return has;
  }
  update(dt) { this.time.value = (this.time.value + dt) % 3600; }
}
