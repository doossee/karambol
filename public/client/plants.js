import * as THREE from 'three';
import { model } from './models.js';
import { own } from './assets.js';
import { MAIN } from './mirror.js';

// Trees from art/nature.py in three forms: the full model, a light one, and a picture that always faces the camera.
// The pictures are taken here, once per race, from the full models; so are the outlines that throw the shadows.
// Corner colours of a model: daylight, sway, metres of crown above / 16, radius of the crown at this height / 16 (0 for wood,
// whose third number is the sunlight that comes through the crown).
const TAU = Math.PI * 2;
const VIEWS = 8;
const EDGES = 5;
// Plants below LOW metres get small pictures and give way to them sooner.
const LOW = 3.6;
const CELL = 32;
// Metres: the full model gives way to the light one, the light one to the picture; each change takes BLEND metres.
const NEAR = 27;
const MIDDLE = 74;
const BLEND = 6;
const STEP = 3;
const MARGIN = STEP + 2;
const TURN = .07;

export const wind = { value: 0 };

// The part of the ground the camera looks at: a wedge a little wider than the picture, so that it holds until the camera has moved or turned.
export class Sight {
  constructor() {
    this.to = new THREE.Vector3();
    this.at = null;
  }
  // True when lists of things in sight have to be filled again: step metres or TURN radians since the last time.
  // A camera that is nothing but a position sees all around.
  moved(cam, step) {
    const { x, z } = cam.position, d = cam.getWorldDirection?.(this.to), a = d ? Math.atan2(d.x, d.z) : 0, at = this.at;
    if (at && Math.hypot(at.x - x, at.z - z) < step && Math.cos(a - at.a) > Math.cos(TURN))
      return false;
    const up = Math.tan((cam.fov || 0) * Math.PI / 360) / (cam.zoom || 1), ahead = d ? Math.hypot(d.x, d.z) - up * Math.abs(d.y) : 0;
    const half = Math.atan(up * cam.aspect / Math.max(ahead, .01)) + TURN * 2;
    this.at = { x, z, a, sin: Math.sin(half), cos: Math.cos(half), all: ahead < .35 };
    return true;
  }
  // Whether any of a circle of r metres is in sight.
  has(x, z, r) {
    const q = this.at, dx = x - q.x, dz = z - q.z, s = Math.sin(q.a), c = Math.cos(q.a);
    return q.all || Math.abs(dx * c - dz * s) * q.cos - (dx * s + dz * c) * q.sin < r;
  }
}

export const NOISE = `
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}`;

// Small pictures of leaves lose their thin parts, so what is left gets denser with every step down in size. The edge stays one pixel wide.
// Fronds, the left half of the lowest row of the atlas, are combs: once their leaflets are thinner than a pixel, they let a part of the light by.
export const LEAF_ALPHA = `
float leafAlpha(float a, vec2 at, vec2 size, float cut) {
  vec2 dx = dFdx(at) * size, dy = dFdy(at) * size;
  float down = max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy))));
  float comb = step(at.y, .25) * step(at.x, .5) * min(down, 1.);
  a *= 1. + down * .20;
  return mix(clamp((a - cut) / max(fwidth(a), 1e-3) + .5, 0., 1.), min(a * 1.1, 1.), comb);
}`;

// Edges of leaves cover only some samples of a pixel. The alpha of the picture tells how dry the ground is, so their cover must not stay in it.
export const LEAFY_EDGE = low => low ? {} : {
  alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

// Cover from which a pixel of a leaf is drawn. Fast graphics has one sample a pixel: anything less would be drawn in full, as a dark dot.
const least = low => low ? '.5' : '.02';

// Share of a pixel that a form of a tree covers while it appears or goes. The samples of a pixel give four steps, the grain hides them;
// without samples the grain would stay as a pattern of dots, so there a form comes at once.
export const PARTLY = low => `
float partly(float part) {
  return ${low ? 'step(.5, part)' : 'part >= 1. ? 1. : clamp(part + (ign(gl_FragCoord.xy) - .5) * .25, 0., 1.)'};
}`;

// Light on leaves: soft from the front, green through them against the sun. sunlit: share of sun that reaches the point. leafy: 0 for wood.
// glow: how much sun comes through, 1 for broad leaves.
export const LEAF_LIGHT = `
float sunlit = 1., daylight = 1., leafy = 1., glow = 1.;
void lightOnLeaves(const in IncidentLight light, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 coat,
  const in LambertMaterial m, inout ReflectedLight r) {
  float face = dot(n, light.direction), soft = .35 * leafy;
  float front = max((face + soft) / (1. + soft), 0.);
  float through = leafy * glow * (max(.18 - face * .42, 0.) + pow(max(-dot(v, light.direction), 0.), 5.) * 1.3);
  // Leaves shine, the dark between them does not: an even shine would lie on a clump like milk.
  float gloss = pow(max(dot(n, normalize(light.direction + v)), 0.), 14.) * min(.035, dot(m.diffuseColor, vec3(.05, .10, .02))) * leafy * front;
  r.directDiffuse += light.color * sunlit * (RECIPROCAL_PI * m.diffuseColor * (front + through * vec3(1.15, 1.30, .42)) + gloss);
}
#undef RE_Direct
#define RE_Direct lightOnLeaves`;

export const DAYLIGHT = 'reflectedLight.indirectDiffuse *= daylight;';

// Changes chunks of a built-in material. parts: { chunk name: text, or [text before, text after] }
export function patch(material, key, uniforms, vertex, fragment) {
  const put = (source, parts) => {
    for (const [name, text] of Object.entries(parts)) {
      const chunk = `#include <${name}>`;
      if (!source.includes(chunk))
        throw new Error('no chunk ' + name);
      source = source.replace(chunk, () => Array.isArray(text) ? `${text[0]}\n${chunk}\n${text[1]}` : text);
    }
    return source;
  };
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = put(s.vertexShader, vertex);
    s.fragmentShader = put(s.fragmentShader, fragment);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

// A tree stands at spot.xyz, spot.w times the size of its model. look: turn, tint 0..1, height of the shadow outline's middle, kind.
const PLACE = `
attribute vec4 spot, look;
uniform vec3 sunAt;
uniform float wind;`;

// Kinds with broad leaves: their cards turn to the eye. Fans of needles and fronds are meant to be seen from the edge too.
const BROAD = /^(plane|chinar|lime|birch|maple|almond|poplar|cotton)/;
const NEEDLES = /^(spruce|larch|pine|cypress|juniper)/;
// How far a card turns to the eye, 0..1. Leaves seen askew would run together into streaks; cards that all face the eye would hide each
// other whole and show as discs, those that stand askew cut through each other.
const FACE = .5;
// Share of the sun that is lost on every metre through a crown of needles and of broad leaves. A card of broad leaves hides the ones behind
// it with a sharp edge: where light falls off quickly with the depth, every such edge shows and the crown becomes a heap of discs.
const DENSE = [.27, .13];
// So their daylight falls off less than the model says, and in the depth buffer they stand this much closer to their stem.
const CALM = 'mix(.70, color.r, .45)';
const SQUEEZE = '.75';
// Boughs instead: patches of light and shade about two metres wide, -1..1, that run on from card to card. at: the place in the model.
// art/nature_trees.py leaves gaps between the leaves where they are dark.
const BOUGHS = `
float boughs(vec3 at) {
  return sin(at.x * 1.7 + at.y * .9) * sin(at.y * 1.6 + at.z * 1.1) * sin(at.z * 1.6 - at.x * .7);
}`;
// heart: the middle of a card and the distance of its corners, plate: the way it faces, eye: the direction to the camera, all in the
// model. shown: 0 for a card that stood on its edge, because there it changes the side that it turns to the eye.
const TURN_CARD = `
attribute vec4 heart;
attribute vec3 plate;
vec3 turnCard(vec3 p, vec3 eye, out float shown, out vec4 around) {
  float side = dot(plate, eye);
  vec3 from = side < 0. ? -plate : plate, to = normalize(mix(from, eye, ${FACE.toFixed(2)})), k = cross(from, to), o = p - heart.xyz;
  float c = dot(from, to);
  shown = smoothstep(.08, .30, abs(side));
  around = vec4(o / heart.w, fract(dot(heart.xyz, vec3(7.1, 3.7, 5.3))) * 40.);
  return heart.xyz + (o * c + cross(k, o) + k * dot(k, o) / (1. + c)) * 1.25;
}
// Every card is a little lighter or darker, yellower or bluer than its neighbours; with more of it a crown falls apart into round tufts.
vec3 ownShade(vec3 at) {
  vec2 r = fract(sin(vec2(dot(at, vec3(12.9, 78.2, 37.7)), dot(at, vec3(39.3, 11.1, 83.1)))) * 43758.5);
  return (.92 + .16 * r.x) * mix(vec3(.96, 1., 1.04), vec3(1.07, 1.01, .90), r.y);
}`;

// All clumps of leaves in the picture are round; towards their edge they lose leaves, first single ones and then most, so that no card
// shows an outline. around: the place on the card, 1 long at its corners, and a number of its own, which also says to which side it is
// narrow. flakes: noise as fine as the leaves.
const RAGGED = `
float ragged(vec4 around, vec2 at, float flakes) {
  float aside = dot(around.xyz, sin(around.w * vec3(1.7, 2.9, 4.3)));
  return smoothstep(-.05, .05, .14 + .74 * noise2(at * vec2(28., 14.) + around.w) + .56 * flakes
    - 1.7 * dot(around.xyz, around.xyz) - 1.3 * aside * aside);
}`;

// Finds the heart and the plate of every card: triangles that hang together are one card.
function findCards(g) {
  if (g.attributes.heart)
    return;
  const P = g.attributes.position, I = g.index.array, n = P.count, first = Int32Array.from({ length: n }, (_, i) => i);
  const find = i => {
    while (first[i] !== i)
      i = first[i] = first[first[i]];
    return i;
  };
  for (let t = 0; t < I.length; t += 3) {
    first[find(I[t + 1])] = find(I[t]);
    first[find(I[t + 2])] = find(I[t]);
  }
  const heart = new Float32Array(n * 4), plate = new Float32Array(n * 3), corners = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const at = find(i);
    corners[at]++;
    heart[at * 4] += P.getX(i);
    heart[at * 4 + 1] += P.getY(i);
    heart[at * 4 + 2] += P.getZ(i);
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < I.length; t += 3) {
    const at = find(I[t]) * 3;
    a.fromBufferAttribute(P, I[t]);
    b.fromBufferAttribute(P, I[t + 1]).sub(a);
    b.cross(c.fromBufferAttribute(P, I[t + 2]).sub(a));
    plate[at] += b.x;
    plate[at + 1] += b.y;
    plate[at + 2] += b.z;
  }
  for (let i = 0; i < n; i++)
    if (find(i) === i) {
      a.fromArray(plate, i * 3).normalize().toArray(plate, i * 3);
      for (let k = 0; k < 3; k++)
        heart[i * 4 + k] /= corners[i];
    }
  for (let i = 0; i < n; i++) {
    const at = find(i) * 4;
    heart[at + 3] = Math.max(heart[at + 3], 1e-3, a.fromBufferAttribute(P, i).distanceTo(b.fromArray(heart, at)));
  }
  for (let i = 0; i < n; i++) {
    const at = find(i);
    heart.copyWithin(i * 4, at * 4, at * 4 + 4);
    plate.copyWithin(i * 3, at * 3, at * 3 + 3);
  }
  g.setAttribute('heart', new THREE.BufferAttribute(heart, 4));
  g.setAttribute('plate', new THREE.BufferAttribute(plate, 3));
}

// Factors on red, green and blue of the leaves, and the share of sun that comes through them. Needles let almost none through: against the
// sun a wood of them stands dark. Plants of the desert are pale with wax and dust. The first match counts.
const COATS = [
  [/^larch.*gold/, [1.80, 1.04, .44, .70]], [/^larch/, [.96, .94, .80, .50]], [/^spruce/, [.78, .86, .90, .20]],
  [/^cotton/, [2.0, 1.62, 1.75, .50]], [/^juniper/, [1.95, 1.60, 1.85, .30]], [/^(sage|agave|saguaro|tumble)/, [1.25, 1.06, 1.20, .35]],
];
const coat = name => new THREE.Vector4(...(COATS.find(([k]) => k.test(name))?.[1] || [1, 1, 1, 1]));

// range: for every kind the metres where it appears (from, to; -1: it was always there) and where it goes.
function leafMaterial(atlas, sunAt, low, range, kinds) {
  const m = new THREE.MeshLambertMaterial({ map: atlas, side: THREE.DoubleSide, vertexColors: true, ...LEAFY_EDGE(low) });
  // The point at which the sunlight on a pixel is looked up.
  m.defines = { LIT_AT: 'vLit' };
  return patch(m, `tree${range.length}${low}`, { sunAt: { value: sunAt }, wind, ranges: { value: range },
    broad: { value: kinds.map(k => +BROAD.test(k.name)) }, coats: { value: kinds.map(k => coat(k.name)) } }, {
    common: ['', `${PLACE}
uniform vec4 ranges[${range.length}], coats[${range.length}];
uniform float broad[${range.length}];
varying vec3 vTint, vLit;
varying vec4 vAt;
varying float vPart, vSun, vShown, vGlow, vDay;
varying vec4 vAround;
${TURN_CARD}`],
    beginnormal_vertex: `
  float turnC = cos(look.x), turnS = sin(look.x);
  mat3 turn = mat3(turnC, 0., -turnS, 0., 1., 0., turnS, 0., turnC);
  vec3 objectNormal = turn * normal;`,
    begin_vertex: `
  float away = distance(spot.xz, cameraPosition.xz);
  vec4 range = ranges[int(look.w + .5)];
  // One form appears in the first half of a change, the other goes in the second: in between both are there and nothing shines through.
  vPart = min(clamp(2. - 2. * (away - range.z) / (range.w - range.z), 0., 1.),
    range.x < 0. ? 1. : clamp(2. * (away - range.x) / (range.y - range.x), 0., 1.));
  vec3 mine = position;
  float wide = broad[int(look.w + .5)] * step(.004, color.a);
  vShown = 1.;
  vAround = vec4(0.);
  if (wide > .5)
    mine = turnCard(position, normalize((cameraPosition - spot.xyz) * turn / spot.w - heart.xyz), vShown, vAround);
  vAt = vec4(mine, wide);
  vec3 toSun = sunAt * turn;
  float flat_ = max(length(toSun.xz), .05), radius = color.a * 16.;
  vec2 course = toSun.xz / flat_;
  float ahead = dot(mine.xz, course), aside = max(dot(mine.xz, mine.xz) - ahead * ahead, 0.);
  float leaves = min((sqrt(max(radius * radius - aside, 0.)) - ahead) / flat_, color.b * 16. / max(toSun.y, .1));
  vSun = color.a < .004 ? color.b : exp(-max(leaves, 0.) * mix(${DENSE[0]}, ${DENSE[1].toFixed(2)}, wide));
  vDay = mix(color.r, ${CALM}, wide);
  vGlow = coats[int(look.w + .5)].w;
  vTint = mix(vec3(.80, .92, .84), vec3(1.16, 1.07, .82), look.y) * coats[int(look.w + .5)].rgb
    * (1. + .16 * sin(mine.x * .9 + look.x * 7.) * sin(mine.y * .8 + look.y * 9.) * sin(mine.z * .9));
  if (color.a < .004) vTint = vec3(.85 + look.y * .3);
  else vTint *= ownShade(heart.xyz + look.x);
  if (color.a > .004) {
    // Cards grow and shrink one after the other: a crown that is half there would stand as a grey ghost before a bright sky.
    mine = mix(heart.xyz, mine, clamp(vPart * 1.6 - fract(sin(dot(heart.xyz, vec3(12.9, 78.2, 37.7))) * 43758.5) * .6, 0., 1.));
    vPart = step(1e-4, vPart);
  }
  vec3 at = turn * mine * spot.w;
  float slow = wind * .9 + spot.x * .043 + spot.z * .061, quick = wind * 3.1 + dot(at, vec3(1.3, 1.9, 1.1)) + spot.x;
  float high = at.y * at.y * .00016;
  at.xz += (vec2(.8, .5) + vec2(sin(slow), cos(slow * .83)) * .8) * high;
  at += vec3(sin(quick), sin(quick * .77 + 1.) * .8, cos(quick * .9)) * color.g * .11;
  vec3 transformed = spot.xyz + at;
  if (vPart <= 0.) transformed = vec3(0., -1e4, 0.);`,
    // The camera's contact shade (cine.js) darkens every step in depth, and cards of leaves are full of steps: each would get a dark rim.
    // So for the depth buffer a broad crown is squeezed towards its stem; what covers what inside it stays the same.
    project_vertex: ['', low ? '' : `
  float stem = (modelViewMatrix * vec4(spot.x, transformed.y, spot.z, 1.)).z;
  float squeezed = mix(mvPosition.z, stem, broad[int(look.w + .5)] * ${SQUEEZE} * smoothstep(9., 20., -stem));
  if (squeezed < -1.) gl_Position.z = -(projectionMatrix[2][2] * squeezed + projectionMatrix[3][2]) / squeezed * gl_Position.w;`],
    // The outline that throws the shadow stands in the middle of the crown; without the step towards the sun half of the tree would lie in it.
    worldpos_vertex: ['', `
  vLit = transformed + sunAt * max(0., dot(spot.xyz + vec3(0., look.z, 0.) - transformed, sunAt) + .4);
  #if defined(USE_SHADOWMAP)
  worldPosition.xyz = vLit;
  #endif`],
  }, {
    common: ['', `
varying vec3 vTint, vLit;
varying vec4 vAt;
varying float vPart, vSun, vShown, vGlow, vDay;
varying vec4 vAround;
${NOISE}${LEAF_ALPHA}${PARTLY(low)}${RAGGED}${BOUGHS}`],
    lights_lambert_pars_fragment: ['', LEAF_LIGHT],
    map_fragment: `
  vec4 leaf = texture2D(map, vMapUv);
  leafy = step(.004, vColor.a);
  glow = vGlow;
  // Where a clump of leaves turns away from the eye some of them are missing, and the sky looks through.
  float rim = leafy * smoothstep(.62, .06, abs(dot(normalize(vNormal), normalize(vViewPosition))));
  float flakes = noise2(vMapUv * vec2(88., 44.) + vTint.xy * 9.);
  leaf.a *= vShown * ragged(vAround, vMapUv, flakes) * smoothstep(-.18, .06, flakes - rim * .62);
  float leafCover = mix(1., leafAlpha(leaf.a, vMapUv, vec2(textureSize(map, 0)), .46), leafy);
  diffuseColor = vec4(leaf.rgb * vTint * 1.42, leafCover * partly(vPart));
  if (diffuseColor.a < ${least(low)}) discard;
  // Every leaf has its own share of light, as long as it is larger than a pixel.
  float own = 1. + (flakes - .5) * .9 * vAt.w * clamp(1.7 - 1.4 * length(fwidth(vMapUv * vec2(88., 44.))), 0., 1.);
  float bough = boughs(vAt.xyz);
  sunlit = mix(clamp(vSun + bough * vSun * (1. - vSun) * 1.6, 0., 1.), vSun * (1. + .95 * bough), vAt.w) * own;
  daylight = (.27 + .78 * vDay * (1. + .70 * bough * vAt.w)) * (.5 + .5 * own);`,
    color_fragment: '',
    alphatest_fragment: '',
    normal_fragment_begin: 'vec3 normal = normalize(vNormal);\n  vec3 nonPerturbedNormal = normal;',
    aomap_fragment: DAYLIGHT,
  });
}

// Takes the pictures. sheets: colour (its root) with cover, and the normal seen from the camera with daylight.
const CAMERA_VERTEX = `
attribute vec4 color;
uniform vec2 row;
uniform vec3 frame, rightward, upward;
uniform float sunward, broad;
varying vec2 vUv;
varying vec3 vN;
varying vec4 vC, vAround, vAt;
varying float vShown;
${TURN_CARD}
void main() {
  float a = float(gl_InstanceID) / ${VIEWS}. * ${TAU};
  float c = cos(a), s = sin(a);
  vec3 r = sunward > .5 ? rightward : vec3(c, 0., -s), u = sunward > .5 ? upward : vec3(0., 1., 0.);
  vec3 p = position, n = normal, to = cross(r, u);
  mat2 turn = mat2(c, -s, s, c);
  vShown = 1.;
  vAround = vec4(0.);
  vC = color;
  vAt = vec4(0.);
  if (color.a > .004 && broad > .5) {
    p = turnCard(p, sunward > .5 ? vec3(to.xz * turn, to.y).xzy : to, vShown, vAround);
    vC.r = ${CALM};
    vAt = vec4(p, 1.);
  }
  if (sunward > .5) {
    p.y -= frame.y * .5;
    p.xz = turn * p.xz;
  }
  vec2 at = vec2(dot(p, r) / frame.x * .5 + .5, sunward > .5 ? dot(p, u) / frame.z * .5 + .5 : p.y / frame.y);
  vUv = uv;
  vN = vec3(dot(n, r), dot(n, u), dot(n, to));
  at = clamp(at, .004, .996);
  vec2 q = vec2((float(gl_InstanceID) + at.x) / ${VIEWS}., row.x + at.y * row.y);
  gl_Position = vec4(q * 2. - 1., -dot(p, to) / (length(frame) * 1.1), 1.);
}`;
const CAMERA_FRAGMENT = `
precision highp float;
layout(location = 0) out vec4 colour;
layout(location = 1) out vec4 form;
uniform sampler2D map;
varying vec2 vUv;
varying vec3 vN;
varying vec4 vC, vAround, vAt;
varying float vShown;
${NOISE}${RAGGED}${BOUGHS}
void main() {
  vec4 t = texture(map, vUv);
  float flakes = noise2(vUv * vec2(88., 44.) + vAround.w);
  vec2 dx = dFdx(vUv) * vec2(textureSize(map, 0)), dy = dFdy(vUv) * vec2(textureSize(map, 0));
  float cover = t.a * (1. + max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy)))) * .20) * vShown
    * mix(1., ragged(vAround, vUv, flakes) * smoothstep(-.18, .06, flakes - smoothstep(.62, .06, abs(normalize(vN).z)) * .62), vAt.w);
  if (vC.a > .004 && cover < .46) discard;
  // Wood stands in the shade of its crown.
  bool wood = vC.a < .004;
  colour = vec4(sqrt(t.rgb * (wood ? .6 : 1.)), 1.);
  form = vec4(normalize(vN) * .5 + .5, wood ? vC.r * (.15 + .85 * vC.b) : vC.r * (1. + .95 * boughs(vAt.xyz) * vAt.w));
}`;

function photograph(renderer, atlas, kinds, sunAt, low) {
  // Rows of the sheets: one per kind, [from below, height] as shares of the sheet.
  const w = low ? 128 : 256, tall = low ? 192 : 384, sizes = kinds.map(k => k.small ? tall / 3 : tall),
    whole = sizes.reduce((a, b) => a + b, 0);
  const rows = sizes.map((h, i) => new THREE.Vector2(sizes.slice(0, i).reduce((a, b) => a + b, 0) / whole, h / whole));
  const o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 };
  const pictures = own(new THREE.WebGLRenderTarget(w * VIEWS, whole, { ...o, count: 2 }));
  const outlines = low ? null : own(new THREE.WebGLRenderTarget(128 * VIEWS, whole * 2 / 3, { ...o, count: 2 }));
  const across = new THREE.Vector3(sunAt.z, 0, -sunAt.x).normalize(), up = new THREE.Vector3().crossVectors(sunAt, across);
  const scene = new THREE.Scene(), stage = new THREE.Camera();
  kinds.forEach((k, row) => {
    // It has nothing of its own and stays with the model: made anew for every race, the renderer would keep all of them.
    const from = k.near, g = from.userData.views ||= Object.assign(new THREE.InstancedBufferGeometry(),
      { index: from.index, attributes: { ...from.attributes }, instanceCount: VIEWS });
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: CAMERA_VERTEX, fragmentShader: CAMERA_FRAGMENT,
      side: THREE.DoubleSide, uniforms: {
      map: { value: atlas }, row: { value: rows[row] }, frame: { value: new THREE.Vector3(k.radius, k.height, k.reach) },
      rightward: { value: across }, upward: { value: up }, sunward: { value: 0 }, broad: { value: BROAD.test(k.name) ? 1 : 0 },
    } });
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    scene.add(o);
  });
  const was = [renderer.getRenderTarget(), renderer.getClearColor(new THREE.Color()), renderer.getClearAlpha()];
  renderer.setClearColor(0x000000, 0);
  for (const [target, sunward] of [[pictures, 0], [outlines, 1]]) {
    if (!target)
      continue;
    for (const o of scene.children)
      o.material.uniforms.sunward.value = sunward;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, stage);
  }
  renderer.setRenderTarget(was[0]);
  renderer.setClearColor(was[1], was[2]);
  for (const o of scene.children)
    o.material.dispose();
  return { pictures, outlines, rows, across, up };
}

// All pictures of all kinds are one material: a card with the outline of its kind, two neighbouring views that melt into each other.
function pictureMaterial(shot, kinds, sunAt, low, relief) {
  const n = kinds.length;
  const m = new THREE.MeshLambertMaterial(LEAFY_EDGE(low));
  m.defines = { LIT_AT: 'vLit' };
  const U = {
    sunAt: { value: sunAt }, wind, start: { value: kinds.map(k => k.half) }, leaves: { value: kinds.map(k => k.leafy) },
    // Broad leaves or not; share of the sun: the contact shade of the camera (cine.js) takes much of it from needles, but not from a picture.
    shares: { value: kinds.map(k => new THREE.Vector2(+BROAD.test(k.name), NEEDLES.test(k.name) && !low ? .55 : 1)) },
    rows: { value: shot.rows }, colours: { value: shot.pictures.textures[0] }, forms: { value: shot.pictures.textures[1] },
    frame: { value: kinds.map(k => new THREE.Vector3(k.radius, k.height, k.dense)) }, coats: { value: kinds.map(k => coat(k.name)) }, edge: { value: kinds.flatMap(k => k.edge) },
    ...(relief ? { light: { value: relief.light } } : {}),
  };
  return patch(m, `picture${n}${low}${!!relief}`, U, {
    common: ['', `${PLACE}
uniform float start[${n}], leaves[${n}];
uniform vec2 rows[${n}], shares[${n}];
uniform vec3 frame[${n}];
uniform vec4 coats[${n}];
uniform float edge[${n * EDGES}];
${relief ? 'uniform sampler2D light;' : ''}
flat varying vec3 vRight, vAhead, vUp, vTint;
flat varying vec4 vDense;
flat varying vec3 vCourse;
flat varying vec2 vShare;
varying vec4 vViews;
varying vec3 vLit, vPlace;
varying float vPart;`],
    beginnormal_vertex: `
  vec2 to = cameraPosition.xz - spot.xz;
  float away = length(to);
  to /= max(away, 1e-3);
  vec3 objectNormal = vec3(to.x, 0., to.y);`,
    begin_vertex: `
  int kind = int(look.w + .5), level = int(position.y + .5);
  vec3 box = frame[kind], right = vec3(to.y, 0., -to.x);
  float wide = edge[kind * ${EDGES} + level], high = position.y / ${EDGES - 1}.;
  float view = mod((atan(to.x, to.y) - look.x) / ${TAU} * ${VIEWS}. + ${VIEWS * 4}., ${VIEWS}.), whole = floor(view);
  vec2 at = vec2(position.x * wide / box.x * .5 + .5, rows[kind].x + rows[kind].y * (high * .992 + .004));
  vViews = vec4((whole + at.x) / ${VIEWS}., at.y, (mod(whole + 1., ${VIEWS}.) + at.x) / ${VIEWS}., smoothstep(.32, .68, view - whole));
  // The rear window, many times wider than high, shows no models: there the pictures begin at once.
  bool rear = projectionMatrix[1][1] > projectionMatrix[0][0] * 4.;
  vPart = rear ? 1. : clamp((away - start[kind]) / ${(BLEND / 2).toFixed(1)}, 0., 1.);
  vRight = (viewMatrix * vec4(right, 0.)).xyz;
  vAhead = (viewMatrix * vec4(to.x, 0., to.y, 0.)).xyz;
  vUp = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
  vShare = shares[kind];
  vDense = vec4(box.z * mix(box.x * spot.w, 1., vShare.x), 1., leaves[kind], coats[kind].w);
  float flat_ = max(length(sunAt.xz), .05);
  vCourse = vec3(dot(sunAt.xz, right.xz), dot(sunAt.xz, to), 1.) / flat_;
  vPlace = vec3(position.x * wide, wide, (1. - high) * box.y) * spot.w;
  vTint = mix(vec3(.85 + look.y * .3), mix(vec3(.80, .92, .84), vec3(1.16, 1.07, .82), look.y) * coats[kind].rgb, vDense.z);
  ${relief ? `vDense.y = mix(1., min(texture2D(light, spot.xz / ${relief.size.toFixed(1)} + .5).z * 1.25, 1.2),
    smoothstep(${relief.from.toFixed(1)}, ${relief.to.toFixed(1)}, away));` : ''}
  vec3 transformed = spot.xyz + (right * position.x * wide + vec3(0., high * box.y, 0.)) * spot.w;
  vLit = transformed + sunAt * max(0., dot(spot.xyz + vec3(0., look.z, 0.) - transformed, sunAt) + .4);
  if (vPart <= 0.) transformed = vec3(0., -1e4, 0.);`,
  }, {
    common: ['', `
flat varying vec3 vRight, vAhead, vUp, vTint;
flat varying vec4 vDense;
flat varying vec3 vCourse;
flat varying vec2 vShare;
varying vec4 vViews;
varying vec3 vLit, vPlace;
varying float vPart;
uniform sampler2D colours, forms;
uniform vec3 sunAt;
vec4 form;
${NOISE}${PARTLY(low)}`],
    lights_lambert_pars_fragment: ['', LEAF_LIGHT],
    map_fragment: `
  vec2 dx = dFdx(vViews.xy), dy = dFdy(vViews.xy), at = vViews.w > .5 ? vViews.zy : vViews.xy;
  float other = min(vViews.w, 1. - vViews.w);
  vec4 tree = textureGrad(colours, at, dx, dy);
  form = textureGrad(forms, at, dx, dy);
  if (other > 0.) {
    at = vViews.w > .5 ? vViews.xy : vViews.zy;
    tree = mix(tree, textureGrad(colours, at, dx, dy), other);
    form = mix(form, textureGrad(forms, at, dx, dy), other);
  }
  vec2 sx = dx * vec2(textureSize(colours, 0)), sy = dy * vec2(textureSize(colours, 0));
  float cover = tree.a * (1. + max(0., .5 * log2(max(dot(sx, sx), dot(sy, sy)))) * .16);
  cover = clamp((cover - .44) / max(fwidth(cover), .02) + .5, 0., 1.) * partly(vPart);
  if (cover < ${least(low)}) discard;
  form /= max(tree.a, .02);
  tree.rgb /= max(tree.a, .02);
  diffuseColor = vec4(tree.rgb * tree.rgb * vTint * 1.42, cover);
  daylight = .27 + .78 * min(form.a, 1.);
  leafy = vDense.z;
  glow = vDense.w;`,
    alphatest_fragment: '',
    normal_fragment_begin: `
  vec3 turned = form.xyz * 2. - 1.;
  vec3 normal = normalize(vRight * turned.x + vUp * turned.y + vAhead * turned.z + vec3(0., 1e-3, 0.)), nonPerturbedNormal = normal;
  float shady = max(0., .12 - dot(normal, (viewMatrix * vec4(sunAt, 0.)).xyz));
  // Broad leaves: the way of the sun through them as in leafMaterial. The crown counts as round, and one sees a little way into it.
  float x = clamp(vPlace.x / vPlace.y, -1., 1.), z = .8 * sqrt(1. - x * x), ahead = x * vCourse.x + z * vCourse.y;
  float through = min((sqrt(max(1. - x * x - z * z + ahead * ahead, 0.)) - ahead) * vPlace.y * vCourse.z, vPlace.z / max(sunAt.y, .1));
  // Of these the picture holds the boughs too.
  sunlit = mix(exp(-shady * vDense.x) * (.45 + .55 * min(form.a * 1.3, 1.)) * vShare.y,
    exp(-max(through, 0.) * vDense.x) * form.a * ${low ? '1.45' : '1.2'}, vShare.x) * vDense.y;
  daylight *= .4 + .6 * vDense.y;`,
    aomap_fragment: DAYLIGHT,
  });
}

// In the picture of the sun every tree is one card across its rays.
function shadowMaterial(shot, kinds) {
  const n = kinds.length;
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { cover: { value: shot.outlines.texture }, rows: { value: shot.rows },
      frame: { value: kinds.map(k => new THREE.Vector2(k.radius, k.reach)) }, across: { value: shot.across }, up: { value: shot.up } },
    vertexShader: `
attribute vec4 spot, look;
uniform vec2 frame[${n}], rows[${n}];
uniform vec3 across, up;
varying vec2 vUv;
void main() {
  int kind = int(look.w + .5);
  vec2 box = frame[kind] * spot.w;
  vec3 p = spot.xyz + vec3(0., look.z, 0.) + across * position.x * box.x + up * position.y * box.y;
  float view = mod(floor(look.x / ${TAU} * ${VIEWS}. + .5), ${VIEWS}.);
  vUv = vec2((view + position.x * .492 + .5) / ${VIEWS}., rows[kind].x + rows[kind].y * (position.y * .496 + .5));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: `
varying vec2 vUv;
uniform sampler2D cover;
void main() {
  if (texture2D(cover, vUv).a < .42) discard;
  gl_FragColor = vec4(1.);
}`,
  });
}
// Drawn for the sun only: in the picture itself it folds to nothing.
const NOWHERE = () => new THREE.ShaderMaterial({
  vertexShader: 'void main() { gl_Position = vec4(2., 2., 2., 1.); }', fragmentShader: 'void main() { discard; }',
  colorWrite: false, depthWrite: false, side: THREE.DoubleSide,
});

const instanced = (from, spots, looks, count) => {
  const g = new THREE.InstancedBufferGeometry();
  g.index = from.index;
  Object.assign(g.attributes, from.attributes);
  g.setAttribute('spot', spots);
  g.setAttribute('look', looks);
  g.instanceCount = count;
  return g;
};

// Ball around copies that the shader puts in their places: at holds four numbers for each, x, y, z first; margin: the reach of one, m.
export function ballOf(at, margin) {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = 0; i < at.length; i += 4)
    box.expandByPoint(v.fromArray(at, i));
  return box.expandByScalar(margin).getBoundingSphere(new THREE.Sphere());
}

// Measures of a kind, read from its model. What follows a + in the name only changes its coat.
function measure(name, dense) {
  const parts = model('nature.glb'), shape = name.split('+')[0], near = parts[shape][0][0], light = parts[shape + '-far'][0][0];
  const P = near.attributes.position, n = P.count;
  let radius = 0, height = 0, leaves = 0;
  for (let i = 0; i < n; i++) {
    leaves += near.attributes.color.getW(i) > .004;
    radius = Math.max(radius, Math.hypot(P.getX(i), P.getZ(i)));
    height = Math.max(height, P.getY(i));
  }
  radius *= 1.02;
  height *= 1.01;
  [near, light].forEach(findCards);
  const edge = Array(EDGES).fill(0);
  for (let i = 0; i < n; i++) {
    const q = P.getY(i) / height * (EDGES - 1), r = Math.min(radius, Math.hypot(P.getX(i), P.getZ(i)) * 1.03 + .05);
    for (let k = Math.max(0, Math.floor(q)); k <= Math.min(EDGES - 1, Math.floor(q) + 1); k++)
      edge[k] = Math.max(edge[k], r);
  }
  return { name, near, light, radius, height, edge, dense, small: height < LOW, leafy: leaves > n * .3 ? 1 : 0 };
}

// add() every tree, then grow() once. shade: { light, size, from, to } takes the light on far hills from the picture of the relief.
export class Forest {
  constructor({ scene, renderer, sunDir, low, shade }) {
    Object.assign(this, { scene, renderer, sunDir, low, shade });
    this.trees = [];
    this.kinds = [];
    this.sight = new Sight();
    const sheet = { colorSpace: THREE.SRGBColorSpace, anisotropy: 4, needsUpdate: true };
    this.atlas = own(Object.assign(new THREE.Texture(model('leaves.webp')), sheet));
  }
  // The turn goes in eighths, counted from the sun, so that the shadow is the shadow of this very tree.
  add(name, x, y, z, size, chance, tint) {
    const kind = this.kind(name), turn = Math.floor(chance * VIEWS) / VIEWS * TAU;
    this.trees.push([x, y, z, size, turn, tint, kind.height * size / 2, this.kinds.indexOf(kind)]);
  }
  kind(name) {
    const kinds = this.kinds;
    return kinds.find(k => k.name === name) || kinds[kinds.push(measure(name, DENSE[+BROAD.test(name)])) - 1];
  }
  grow() {
    const { scene, renderer, sunDir, low, kinds, trees } = this;
    if (!trees.length)
      return;
    const t = sunDir;
    for (const k of kinds) {
      k.reach = k.height / 2 * Math.hypot(t.x, t.z) + k.radius * t.y;
      k.full = low ? 0 : k.small ? NEAR * .6 : NEAR;
      k.half = low ? 42 : k.small ? MIDDLE * .6 : MIDDLE;
    }
    const shot = this.shot = photograph(renderer, this.atlas, kinds, sunDir, low);
    this.lists = [];
    // Trees by cell: around the camera the lists of models are filled from here.
    this.cells = new Map();
    trees.forEach((q, i) => {
      const k = `${Math.floor(q[0] / CELL)},${Math.floor(q[2] / CELL)}`;
      this.cells.get(k)?.push(i) || this.cells.set(k, [i]);
    });
    const nearM = low ? null : leafMaterial(this.atlas, sunDir, low, kinds.map(k => new THREE.Vector4(-1, 0, k.full, k.full + BLEND)), kinds);
    const range = kinds.map(k => new THREE.Vector4(low ? -1 : k.full, k.full + BLEND, k.half, k.half + BLEND));
    const lightM = leafMaterial(this.atlas, sunDir, low, range, kinds);
    kinds.forEach((k, i) => {
      const mine = trees.filter(q => q[7] === i).length;
      for (const [geometry, material, from, to, most] of [[k.near, nearM, 0, k.full + BLEND, 90],
          [k.light, lightM, k.full, k.half + BLEND, 420]]) {
        if (!material)
          continue;
        const room = Math.min(mine, most), spots = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4),
          looks = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
        spots.usage = looks.usage = THREE.DynamicDrawUsage;
        const mesh = new THREE.Mesh(instanced(geometry, spots, looks, 0), material);
        mesh.frustumCulled = mesh.visible = false;
        mesh.receiveShadow = !low;
        mesh.renderOrder = 1;
        mesh.layers.set(MAIN);
        scene.add(mesh);
        this.lists.push({ kind: i, from, to, room, spots, looks, mesh, found: [] });
      }
    });
    this.hang(pictureMaterial(shot, kinds, sunDir, low, this.shade));
    if (!low)
      this.shadows(shot);
  }
  // Pictures of all trees, in big cells that are skipped when they are out of sight.
  hang(material) {
    const card = new THREE.BufferGeometry(), p = [], ix = [];
    for (let k = 0; k < EDGES; k++) {
      p.push(-1, k, 0, 1, k, 0);
      if (k)
        ix.push(2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k - 2, 2 * k + 1, 2 * k);
    }
    card.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    card.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 2 ? 1 : 0), 3));
    card.setIndex(ix);
    const cells = new Map();
    for (const q of this.trees) {
      const s = Math.max(Math.abs(q[0]), Math.abs(q[2])) > 760 ? 760 : 190, k = `${s}:${Math.floor(q[0] / s)},${Math.floor(q[2] / s)}`;
      cells.get(k)?.push(q) || cells.set(k, [q]);
    }
    for (const list of cells.values()) {
      const g = instanced(card, ...this.pack(list), list.length), box = new THREE.Box3(), v = new THREE.Vector3();
      for (const q of list) {
        const r = this.kinds[q[7]].radius * q[3], h = this.kinds[q[7]].height * q[3];
        box.expandByPoint(v.set(q[0] - r, q[1], q[2] - r)).expandByPoint(v.set(q[0] + r, q[1] + h, q[2] + r));
      }
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const o = new THREE.Mesh(g, material);
      o.renderOrder = 2;
      o.receiveShadow = !this.low;
      this.scene.add(o);
    }
  }
  pack(list) {
    const spots = new Float32Array(list.length * 4), looks = new Float32Array(list.length * 4);
    list.forEach((q, i) => {
      spots.set(q.slice(0, 4), i * 4);
      looks.set(q.slice(4, 8), i * 4);
    });
    return [new THREE.InstancedBufferAttribute(spots, 4), new THREE.InstancedBufferAttribute(looks, 4)];
  }
  shadows(shot) {
    const near = this.trees.filter(q => Math.max(Math.abs(q[0]), Math.abs(q[2])) < 900);
    if (!near.length)
      return;
    const [spots, looks] = this.pack(near), g = instanced(new THREE.PlaneGeometry(2, 2), spots, looks, near.length);
    g.boundingSphere = ballOf(spots.array, Math.max(...this.kinds.map(k => k.height)) * 1.5);
    const o = new THREE.Mesh(g, NOWHERE());
    o.customDepthMaterial = shadowMaterial(shot, this.kinds);
    o.castShadow = true;
    this.scene.add(o);
  }
  update(cam) {
    if (!this.lists)
      return;
    const { sight, kinds, trees } = this, { x, z } = cam.position;
    if (!sight.moved(cam, STEP))
      return;
    for (const l of this.lists)
      l.found.length = 0;
    const R = MIDDLE + BLEND + MARGIN, a = Math.floor((x - R) / CELL), b = Math.floor((x + R) / CELL), c = Math.floor((z - R) / CELL),
      d = Math.floor((z + R) / CELL);
    for (let i = a; i <= b; i++)
      for (let j = c; j <= d; j++)
        for (const k of this.cells.get(`${i},${j}`) || []) {
          const q = trees[k], away = Math.hypot(q[0] - x, q[2] - z);
          if (!sight.has(q[0], q[2], kinds[q[7]].radius * q[3] + MARGIN))
            continue;
          for (const l of this.lists)
            if (l.kind === q[7] && away > l.from - MARGIN && away < l.to + MARGIN)
              l.found.push([away, q]);
        }
    for (const l of this.lists) {
      // The nearest first: what they hide is then not drawn.
      l.found.sort((p, q) => p[0] - q[0]);
      const n = Math.min(l.found.length, l.room);
      for (let i = 0; i < n; i++) {
        const q = l.found[i][1];
        for (let k = 0; k < 4; k++) {
          l.spots.array[i * 4 + k] = q[k];
          l.looks.array[i * 4 + k] = q[k + 4];
        }
      }
      for (const t of [l.spots, l.looks]) {
        t.clearUpdateRanges();
        t.addUpdateRange(0, n * 4);
        t.needsUpdate = true;
      }
      l.mesh.geometry.instanceCount = n;
      l.mesh.visible = n > 0;
    }
  }
  // While the race loads every model is drawn once, so that its first real appearance costs nothing.
  warm(on) {
    this.sight.at = null;
    for (const l of this.lists || []) {
      l.mesh.geometry.instanceCount = on ? 1 : 0;
      l.mesh.visible = on;
    }
  }
}
