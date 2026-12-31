import * as THREE from 'three';
import { model } from './models.js';
import { own } from './assets.js';
import { bounce } from './skins.js';

// Surfaces of houses. Windows, rooms, shops and the marks of weather are worked out for every pixel of a plain wall,
// what stands out from the wall and can be seen from the road comes from fronts.js.
// pic: picture of the wall and metres per tile. relief: strength of its bumps. age: how dirty rain and soot make it.
// band: 1 a frame of `trim` around each opening, 2 lintel and sill. quoins: share of houses with corner stones.
// joint: panels per bay and floor. chroma: strength of the colours of the picture. paint: how much of the tint gets into chipped spots.
// bone: concrete posts and slabs left bare, as in houses that were never plastered.
export const LOOKS = {
  ashlar: { pic: 'ashlar', size: 4.5, relief: 1, age: .75, band: 1, quoins: .5 },
  stucco: { pic: 'stucco', size: 4, relief: .8, age: .8, band: 1, quoins: .45, paint: .8 },
  brick: { pic: 'brick', size: 2.52, relief: 1, age: .7, band: 2, chroma: .72, quoins: .14 },
  tile: { pic: 'tile', size: 2.4, relief: .8, age: .7, band: 0 },
  pebble: { pic: 'pebble', size: 2.4, relief: .9, age: 1, band: 0, joint: [1, 1] },
  adobe: { pic: 'adobe', size: 3.4, relief: .85, age: .8, band: 0 },
  baked: { pic: 'baked', size: 2.24, relief: 1.1, age: .8, band: 0 },
  clad: { pic: 'clad', size: 4.8, relief: 1, age: .5, band: 0, joint: [2, 2] },
  hollow: { pic: 'hollow', size: 2.4, relief: 1.2, age: 1, band: 0, bone: 1 },
};

// Signs and lamps throw patches of colour on the fronts of a city at night; p: place in the world. What the street gives to the walls
// does not reach the upper floors, dusk is the share that is left at the height y.
export const NEON = `
float hash1(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + vec2(1., 1.)), f.x), f.y);
}
#ifdef NIGHT
float dusk(float y) {
  return .3 + .7 * exp(-max(y - 12., 0.) * .035);
}
vec3 neon(vec3 p) {
  vec2 q = p.xz * .07 + p.y * vec2(.06, -.05);
  float a = noise(q * .8 + 17.), b = noise(q * 1.3);
  vec3 warm = mix(vec3(1., .16, .34), vec3(1., .52, .16), smoothstep(.2, .45, a));
  vec3 cold = mix(vec3(.18, .55, 1.), vec3(.52, .2, 1.), smoothstep(.7, .9, a));
  vec3 c = mix(warm, cold, smoothstep(.45, .6, a));
  return c * smoothstep(.35, .85, b) * (.1 + exp(-max(p.y - 12., 0.) * .06));
}
#endif`;

const VERTEX = `
attribute vec4 cell, open, span, sash, trim, wood;
attribute vec2 view;
varying vec4 vCell, vOpen, vSpan, vSash, vTrim, vWood, vAt;`;
const PASS = `
vCell = cell;
vOpen = open;
vSpan = span;
vSash = sash;
vTrim = trim;
vWood = wood;
vAt = vec4(uv, view);`;

// Attributes of a wall. cell: bay m, floor m, seed, kind. open: opening m wide, m high, sill m above the floor, m deep.
// span: first bay, bays, floors, height of the street. sash: panes across, panes up, half a bar m, height of a small top pane.
// trim: stone around openings and the width of that band, or with 1 in alpha the colour of panels between the windows.
// wood: frames and what the rooms are used for. vAt: bays along, floors up, metres to the houses across the street and their height.
const COMMON = `
uniform sampler2D tRooms, tGoods;
uniform vec4 uTime;
uniform vec3 uBounce, uFoot;
varying vec4 vCell, vOpen, vSpan, vSash, vTrim, vWood, vAt;
vec3 wP, V, N0, T0, B0, rd, sunT, sunC, gN, gC, gE, gIn, gF, gO, gOE, gSpot;
vec2 slip, fw;
float gR, gA, gSun, gB, gG;
vec4 hash4(vec2 p) {
  vec4 q = fract(p.xyxy * vec4(.1031, .1030, .0973, .1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
// Share of a pixel w wide that lies between a and b; pulse is the same for a pattern that repeats at every whole x.
float cover(float x, float a, float b, float w) {
  return clamp((min(x + w * .5, b) - max(x - w * .5, a)) / w, 0., 1.);
}
float pulse(float x, float a, float b, float w) {
  if (b <= a)
    return 0.;
  vec2 e = vec2(x - w * .5, x + w * .5);
  vec2 f = floor(e) * (b - a) + clamp(fract(e) - a, 0., b - a);
  return (f.y - f.x) / w;
}
void setup() {
  vec3 toP = -(vec4(vViewPosition, 0.) * viewMatrix).xyz;
  wP = cameraPosition + toP;
  V = normalize(toP);
  N0 = normalize((vec4(vNormal, 0.) * viewMatrix).xyz);
  T0 = normalize(vec3(N0.z, 0., -N0.x));
  B0 = cross(N0, T0);
  rd = vec3(dot(V, T0), dot(V, B0), max(-dot(V, N0), .04));
  slip = rd.xy / rd.z;
  vec3 L = vec3(0., 1., 0.);
  sunC = vec3(0.);
  #if NUM_DIR_LIGHTS > 0
    L = (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz;
    sunC = directionalLights[0].color;
  #elif NUM_SUN_LIGHTS > 0
    L = (vec4(sunLights[0].direction, 0.) * viewMatrix).xyz;
    sunC = sunLights[0].color;
  #endif
  sunT = vec3(dot(L, T0), dot(L, B0), dot(L, N0));
  gE = gIn = gO = gOE = gSpot = vec3(0.);
  gF = vec3(.04);
  gR = .9;
  gA = gSun = 1.;
  gB = gG = 0.;
}
// Sunlight that reaches a point z metres behind an opening.
float sunAt(vec2 p, float z, vec2 lo, vec2 hi) {
  vec2 o = p + sunT.xy / max(sunT.z, .05) * z;
  vec2 e = min(o - lo, hi - o) / max(fw, vec2(.012)) + .5;
  return clamp(min(e.x, e.y), 0., 1.) * step(0., sunT.z);
}
// Share of the sky left to a wall by the houses across the street; gG: how much light the sunny street throws back at it.
float canyon(float up) {
  float h = max(vAt.w - up, 0.);
  float a = (1. - .6 * h / sqrt(h * h + vAt.z * vAt.z)) * (.74 + .26 * smoothstep(0., 1.4, up));
  gG = (1. - a) * .8 + .3 * exp(-max(up, 0.) * .1);
  return a;
}
// What a pane mirrors: below the roofs across the street their fronts, above them the sky of the environment map.
void across(vec3 n) {
  vec3 R = reflect(V, n);
  float s = vAt.z / max(dot(R, N0), .04);
  vec3 P = wP + R * s;
  float along = dot(P, T0), h = P.y - vSpan.w, house = floor(along / 15.), w = max(fwidth(along), .05) / 3.1;
  float roof = vAt.w * (.7 + .5 * hash1(vec2(house, 7.)));
  gB = vAt.w > 0. ? 1. - smoothstep(-.5, .5, (h - roof) / max(fwidth(h), .15)) : 0.;
  float win = w > 1. ? .24 : pulse(along / 3.1, .3, .7, w) * pulse(h / 3.4, .26, .8, max(fwidth(h), .05) / 3.4);
  gO = mix(vec3(.52, .48, .42) * (.55 + .7 * hash1(vec2(house, 3.))), vec3(.05), win);
  gO = mix(gO, vec3(.13), step(h, 0.));
  gOE = uTime.x * win * step(.8, hash1(floor(vec2(along / 3.1, h / 3.4)) + 5.)) * vec3(.24, .17, .10);
}
// A room seen through the pane; p: place in the window wall of the room, 0..1, size: m, i: picture.
vec3 room(vec2 p, vec2 size, float i, out float far) {
  vec3 v = vec3(rd.xy / size, rd.z / 4.5);
  v += sign(v) * 1e-5;
  vec3 a = vec3(p, 0.), t = (step(0., v) - a) / v;
  vec3 h = a + v * max(min(min(t.x, t.y), t.z), 0.);
  far = h.z;
  vec2 u = .5 + (h.xy - .5) / (1. + h.z), px = fw / size * vec2(512., 384.);
  float lod = clamp(log2(max(px.x * .6, px.y)), 0., 5.);
  u = clamp(u, exp2(lod) / vec2(512., 384.) * .75, 1. - exp2(lod) / vec2(512., 384.) * .75);
  return textureLod(tRooms, vec2((mod(i, 4.) + u.x) / 4., 1. - (floor(i / 4.) + 1. - u.y) / 6.), lod).rgb;
}
// Colour and strength of the light on one floor of an office.
vec3 officeLamp(float storey, float seed) {
  float a = hash1(vec2(storey, seed * 41.)), b = hash1(vec2(seed * 17., storey + 3.));
  return mix(vec3(1., .80, .56), mix(vec3(1., .94, .84), vec3(.78, .91, 1.), step(.6, a)), step(.3, a)) * (.35 + .75 * b * b);
}
vec3 lampColour(float h) {
  if (h < .68)
    return h < .42 ? vec3(1., .66, .36) : vec3(1., .77, .52);
  return h < .84 ? vec3(1., .9, .76) : h < .94 ? vec3(.82, .92, 1.) : vec3(.42, .58, 1.);
}`;

// After the sun, before the light of the sky: rooms get only the second one, and houses across the street hide a part of it.
const SKYLIGHT = `
  material.diffuseColor += gIn;
  material.diffuseContribution += gIn;
  #include <lights_fragment_maps>
  irradiance = irradiance * gA + dot(irradiance, vec3(.2126, .7152, .0722)) * uBounce * gG;
  #ifdef NIGHT
    irradiance = irradiance * dusk(wP.y) + neon(wP) * gA;
  #else
    float lampY = max(wP.y - vSpan.w - 3., 0.), lampX = .5 + .5 * cos(dot(wP, T0) * .27);
    irradiance += (gSpot + uFoot * exp(-lampY * .17) * (.25 + .75 * lampX * lampX)) * gA;
  #endif
  radiance = mix(radiance, gO * irradiance * .36 + gOE, gB);`;

function patch(o, uniforms, body, defines = '') {
  Object.assign(o.uniforms, uniforms);
  o.vertexShader = o.vertexShader.replace('#include <common>', `#include <common>${VERTEX}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>${PASS}`);
  const lights = THREE.ShaderChunk.lights_fragment_begin
    .replace(/get(Directional|Sun)LightInfo\([^;]*;/g, '$&\ndirectLight.color *= gSun;');
  o.fragmentShader = o.fragmentShader.replace('void main() {', `${defines}${NEON}${COMMON}${body}\nvoid main() {`)
    .replace('#include <map_fragment>', 'facade();\ndiffuseColor.rgb = max(gC, vec3(0.));')
    .replace('#include <color_fragment>', '')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
    .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = gE;')
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  material.specularColor = material.specularColorBlended = gF;`)
    .replace('#include <lights_fragment_begin>', lights)
    .replace('#include <lights_fragment_maps>', SKYLIGHT)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectSpecular *= mix(1., gA, .6);`);
}

const MASONRY = `
uniform sampler2D tWall, tBump;
uniform vec4 uWall, uForm, uJoint;
// Curtains and the room behind a pane: dif gets the sun through the glass, amb only the light of the sky.
void behind(vec2 g, vec2 lo, vec2 size, vec2 sz, vec2 id, vec4 r, vec4 k, float det, out vec3 dif, out vec3 amb, out vec3 emi) {
  bool work = vWood.a > .5;
  float seed = vCell.z;
  float lit = work ? (hash1(vec2(id.y, seed * 89.)) < uTime.z ? .86 : .07) : uTime.y;
  bool on = r.w < lit;
  vec3 lamp = work ? officeLamp(id.y, seed) : lampColour(k.w);
  float level = uTime.w * (work ? .5 : .3 + k.z * k.z);
  dif = vec3(0.);
  amb = vec3(.045, .05, .055);
  emi = on ? lamp * level * .22 : vec3(0.);
#ifndef LOW
  if (det > 0.) {
    float home = r.z < .34 ? 16. : r.z < .6 ? 17. : r.z < .87 ? 18. : r.z < .94 ? 23. : 21.;
    float i = work ? (r.z < .62 ? 19. : r.z < .84 ? 20. : 10.) : home, far;
    vec3 c = room(clamp(g / sz, 0., 1.), sz, i, far);
    amb = mix(amb, c * .55 * exp(-far * 1.1), det);
    emi = mix(emi, on ? c * lamp * level * 1.15 : vec3(0.), det);
  }
#endif
  vec2 gc = g + slip * .1, w = (gc - lo) / size;
  float fold = .84 + .16 * sin(gc.x * 41. + 3. * sin(gc.x * 9. + k.y * 20.)) * det, veil = 0.;
  vec3 cloth = vec3(.72, .70, .64);
  if (work) {
    if (k.x < .42) {
      veil = .9 * smoothstep(-.01, .01, w.y - 1. + .9 * k.y);
      cloth = vec3(.56, .57, .56) * (1. - .3 * det * smoothstep(.3, .7, abs(fract(gc.y / .05) - .5)) * step(fw.y, .025));
    }
  }
  else if (k.x < .30) {
    veil = .66;
    cloth *= fold;
  }
  else if (k.x < .58) {
    veil = .94 * step(min(w.x, 1. - w.x), .10 + .24 * k.y);
    cloth = mix(mix(vec3(.60, .55, .46), vec3(.42, .20, .15), step(.62, k.z)), vec3(.25, .30, .34), step(.84, k.z)) * fold;
  }
  else if (k.x < .76) {
    veil = .96 * smoothstep(-.01, .01, w.y - .95 + .8 * k.y);
    cloth = mix(vec3(.66, .62, .52), vec3(.50, .50, .48), k.z);
  }
  dif = cloth * veil * .55;
  amb = amb * (1. - veil) + cloth * veil * .12;
  emi = emi * (1. - veil) + (on ? cloth * lamp * level * .26 * veil : vec3(0.));
}
// Windows of a sunny front across the street throw patches of light on a wall that lies in the shade.
// up: metres above the street, below: metres to the upper edge of the wall.
vec3 patches(float up, float below) {
  float s = -sunT.z, k = vAt.z / max(s, .08);
  vec2 p = vec2(dot(wP, T0), up) + sunT.xy * k, unit = vec2(3.1, 3.4);
  float seen = smoothstep(.08, .3, s) * smoothstep(0., 3., 2. * sunT.y * k - below) * (1. - smoothstep(vAt.w - 2., vAt.w, p.y))
    * smoothstep(3., 5., p.y) * (1. - smoothstep(.5, 1.6, max(fw.x, fw.y)));
  if (seen < .01)
    return vec3(0.);
  vec2 cell = floor(p / unit), q = p - (cell + .5) * unit;
  vec4 r = hash4(cell + 31.);
  q += (r.xy - .5) * 1.1 + .16 * sin(q.yx * 2.4 + r.zw * 6.3);
  vec2 e = smoothstep(vec2(0.), vec2(.34), vec2(.72, 1.) - abs(q));
  return sunC * (s * seen * e.x * e.y * step(.35, r.z) * (.1 + .22 * r.w));
}
// A shop window: goods stand right behind the glass, the shop goes on behind them.
void display(vec2 p, vec2 size, float i, float sill, float day, float det, out vec3 amb, out vec3 emi) {
  float far;
  vec3 c = room(clamp(p, 0., 1.), size, i, far);
  amb = c * .3 * exp(-far * .9);
  emi = c * mix(.62, 1.7, uTime.x) * day;
#ifndef LOW
  vec2 g = (p * size + slip * .4 - vec2(0., sill)) / vec2(size.x, 2.15);
  if (g.x > .004 && g.x < .996 && g.y > .01 && g.y < .99) {
    vec2 px = fw / vec2(size.x, 2.15) * vec2(512., 256.);
    vec2 at = vec2((mod(i, 4.) + g.x) / 4., 1. - (floor(i / 4.) + 1. - g.y) / 4.);
    vec4 a = textureLod(tGoods, at, clamp(log2(max(px.x * .6, px.y)), 0., 4.));
    amb = mix(amb, a.rgb * .5, a.a);
    emi = mix(emi, a.rgb * mix(.16, .75, uTime.x) * day, a.a);
  }
#endif
}
// The whole face is the glass of one shop: vCell its width and height, vAt metres from its left end and above its floor.
void shopPane() {
  vec2 p = vAt.xy, sz = vCell.xy;
  fw = max(fwidth(p), vec2(1e-4));
  float seed = vCell.z, unit = floor(p.x / max(vSash.x, .5));
  vec4 r = hash4(vec2(unit, floor(seed * 997. + .5)));
  vec3 amb, emi;
  display(p / sz, sz, vOpen.x, vOpen.z, vOpen.y, 1., amb, emi);
  gC = vec3(0.);
  gIn = amb;
  gE = emi;
  gF = vec3(.085);
  gR = .035;
  gN = normalize(N0 + T0 * (r.x - .5) * .014 + B0 * (r.y - .5) * .014);
  across(gN);
  gA = canyon(wP.y - vSpan.w);
}
void facade() {
  setup();
  if (vCell.w > 3.5) {
    shopPane();
    return;
  }
  vec2 sz = vCell.xy, mt = vAt.xy * sz, id = floor(vAt.xy), q = mt - id * sz;
  fw = max(fwidth(mt), vec2(1e-4));
  float seed = vCell.z, up = wP.y - vSpan.w, below = vSpan.z * sz.y - mt.y;
  bool shop = vCell.w > .5 && vCell.w < 1.5, zinc = vCell.w > 1.5 && vCell.w < 2.5;
  vec2 key = id + floor(seed * 997. + .5) * vec2(3., 7.), px = fw / sz;
  vec4 r = hash4(key), k = hash4(key + 411.);
  float det = 1. - smoothstep(.07, .22, max(fw.x * .5, fw.y)), thin = noise(vec2(mt.x * 2.1, mt.y * .16) + seed * 57.);
  vec3 tint = pow(vColor.rgb, vec3(2.2)), trim = pow(vTrim.rgb, vec3(2.2)), wall;
  gA = canyon(up);
  if (zinc) {
    float seam = abs(fract(mt.x / .5) - .5) * .5, s = 1. - smoothstep(.012, .03 + fw.x, .25 - seam);
    wall = tint * (.72 + .5 * thin) * (1. + s * .5 * (1. - smoothstep(.05, .2, fw.x)));
    gN = N0;
    gR = .42;
    gF = vec3(.16);
  }
  else {
    vec2 wu = mt / uWall.x + vec2(seed * 7.3, floor(seed * 31.) / 8.);
    vec4 wc = texture2D(tWall, wu);
    vec3 wn = texture2D(tBump, wu).xyz;
    float wide = noise(mt * .17 + seed * 31.);
    // Plaster comes off only here and there, or the same holes would meet the eye every few metres.
    float sound = uForm.y > 0. ? smoothstep(.34, .5, wide) * (1. - wc.a) : 0.;
    wc = mix(wc, vec4(.76, .71, .63, 1.), sound);
    wn.xy = mix(wn.xy, vec2(.502), sound);
    vec3 grey = vec3(dot(wc.rgb, vec3(.2126, .7152, .0722)));
    wall = mix(grey * (2. - vColor.a), wc.rgb, uWall.w * vColor.a) * mix(vec3(1.), tint, max(wc.a, uForm.y)) * (.84 + .32 * wide);
    gN = normalize(N0 + (T0 * (wn.x - .502) + B0 * (wn.y - .502)) * 2. * uWall.y);
    gA *= .55 + .45 * wn.z;
    gR = .88;
    // Rain leaves streaks under the crown of the house, the street splashes its foot.
    float run = smoothstep(.38, .92, thin) * (.16 + .55 * exp(-max(below, 0.) * .5)) + .22 * exp(-max(below, 0.) * 1.6);
    wall *= mix(vec3(1.), vec3(.52, .50, .47), clamp(run, 0., 1.) * uWall.z);
    wall *= mix(vec3(1.), vec3(.50, .47, .43), (1. - smoothstep(.1, .95, up - .5 * thin)) * .75 * uWall.z);
  }
  vec2 lo = vec2((sz.x - vOpen.x) * .5, vOpen.z), hi = lo + vOpen.xy;
  float deep = vOpen.w, mask = 0., px0 = 0.;
  if (vOpen.x > 0. && !(zinc && mod(id.x, 2.) > .5))
    mask = pulse(vAt.x, lo.x / sz.x, hi.x / sz.x, px.x) * pulse(vAt.y, lo.y / sz.y, hi.y / sz.y, px.y);
  float worn = .80 + .3 * thin;
  if (uForm.w > .5 && !shop) {
    // Concrete posts and slabs with brick between them.
    float bone = max(1. - pulse(vAt.x, .11 / sz.x, 1. - .11 / sz.x, px.x), 1. - pulse(vAt.y, 0., 1. - .22 / sz.y, px.y));
    wall = mix(wall, vec3(.36, .34, .31) * worn, bone);
  }
  if (uJoint.x > 0. && !shop) {
    vec2 j = vec2(vAt.x * uJoint.x, vAt.y * uJoint.y), jp = px * uJoint.xy, e = uJoint.z * uJoint.xy / sz;
    float gap = 1. - pulse(j.x, e.x, 1. - e.x, jp.x) * pulse(j.y, e.y, 1. - e.y, jp.y);
    wall *= 1. - uJoint.w * gap;
    wall *= .94 + .12 * hash1(floor(j) + seed * 77.);
  }
  if (vOpen.x > 0. && !shop) {
    float wd = vTrim.a > .9 ? 0. : vTrim.a * .5, band = 0.;
    if (vTrim.a > .9) {
      // Coloured panels: columns with the windows in them, or belts along every floor.
      float s = fract(seed * 7.);
      float column = pulse(vAt.x, (lo.x - .06) / sz.x, (hi.x + .06) / sz.x, px.x);
      float belt = pulse(vAt.y, (lo.y - .08) / sz.y, (hi.y + .08) / sz.y, px.y);
      wall = mix(wall, trim * worn * (.9 + .2 * hash1(id + seed)), s < .4 ? column : s < .7 ? column * (1. - belt) : belt);
    }
    if (zinc && mod(id.x, 2.) > .5)
      wd = 0.;
    if (uForm.x > 1.5 && !zinc) {
      px0 = pulse(vAt.x, (lo.x - .1) / sz.x, (hi.x + .1) / sz.x, px.x);
      band = px0 * (pulse(vAt.y, hi.y / sz.y, (hi.y + .24) / sz.y, px.y) + pulse(vAt.y, (lo.y - .13) / sz.y, lo.y / sz.y, px.y));
    }
    else if (uForm.x > .5 && wd > 0.) {
      px0 = pulse(vAt.x, (lo.x - wd) / sz.x, (hi.x + wd) / sz.x, px.x);
      band = max(px0 * pulse(vAt.y, (lo.y - .14) / sz.y, (hi.y + wd) / sz.y, px.y) - mask, 0.);
    }
    if (band > 0.)
      wall = mix(wall, trim * worn, band);
    // Streaks that rain washes down from both ends of a sill.
    vec2 sx = abs(q.x - vec2(lo.x, hi.x));
    float drop = lo.y - .13 - q.y;
    if (drop > 0. && wd >= 0. && mask < .5)
      wall *= 1. - uWall.z * .55 * exp(-drop * 1.5) * smoothstep(.22, .02, min(sx.x, sx.y))
        * smoothstep(.2, .8, noise(vec2(mt.x * 14., seed * 9.)));
  }
  bool dressed = vTrim.a > .01 && vTrim.a < .9;
  if (dressed && vCell.w < .5 && vSpan.z < 8.5 && vSpan.y * sz.x > 7. && fract(seed * 17.) < uForm.z) {
    // Long and short stones by turns at both ends of the front.
    float along = (vAt.x - vSpan.x) * sz.x, end = min(along, vSpan.y * sz.x - along), row = mt.y / .42;
    float stone = clamp((.34 + .2 * step(.5, fract(row * .5)) - end) / max(fw.x, .004) + .5, 0., 1.);
    wall = mix(wall, trim * worn * (.55 + .45 * pulse(row, .05, .95, fw.y / .42)), stone);
  }
  if (shop) {
    vec3 board = trim * worn;
    float over = cover(q.y, hi.y + .08, sz.y - .3, fw.y), foot = cover(q.y, 0., lo.y, fw.y);
    wall = mix(wall, board, over);
    wall = mix(wall, pow(vWood.rgb, vec3(2.2)) * .8, foot);
  }
  gC = wall;
#if !defined(LOW) && !defined(NIGHT)
  if (sunT.z < -.08 && !zinc)
    gSpot = patches(up, below);
#endif
  if (mask < .003)
    return;
  // The opening: its sides and lintel first, then the frame, the glass and the room.
  vec2 s = slip * deep, pl = max(lo, lo - s), ph = min(hi, hi - s);
  float pane = pulse(vAt.x, pl.x / sz.x, ph.x / sz.x, px.x) * pulse(vAt.y, pl.y / sz.y, ph.y / sz.y, px.y);
  float edge = max(mask - pane, 0.);
  vec2 t = (mix(lo, hi, step(0., rd.xy)) - q) / (slip + sign(slip) * 1e-4 + 1e-6);
  bool side = t.x < t.y;
  float z = clamp(min(t.x, t.y), 0., deep);
  vec3 rn = side ? -T0 * sign(rd.x) : -B0 * sign(rd.y);
  vec3 rc = (uForm.x > .5 && dressed ? trim * worn : wall) * (side ? .92 : rd.y > 0. ? .7 : 1.);
  float rs = sunAt(q + slip * z, z, lo, hi);
  float ra = (side ? .72 : rd.y > 0. ? .5 : 1.) * (1. - .45 * z / max(deep, .01));
  vec3 pc = vec3(0.), pn = N0, pe = vec3(0.), pi = vec3(0.);
  float pr = .04, ps = 0., pg = 1.;
  if (pane > .002) {
    vec2 g = clamp(q + s, lo, hi), p = g - lo, size = vOpen.xy, n = vSash.xy, u = p / size;
    float hb = vSash.z, bd = hb * 1.4 + .022;
    vec2 e = hb * n / size, w = fw * n / size;
    float fr = 1. - pulse(u.x * n.x, e.x, 1. - e.x, w.x) * pulse(u.y * n.y, e.y, 1. - e.y, w.y);
    fr = max(fr, 1. - cover(p.x, bd, size.x - bd, fw.x) * cover(p.y, bd, size.y - bd, fw.y));
    if (vSash.w > 0.)
      fr = max(fr, cover(p.y, size.y * vSash.w - hb, size.y * vSash.w + hb, fw.y) * step(1. - 1. / n.x, u.x));
    vec2 c = abs(fract(u * n + .5) - .5) * size / n;
    float near = min(min(c.x, c.y) - hb, min(min(p.x, size.x - p.x), min(p.y, size.y - p.y)) - bd);
    float shade = mix(1., .45 + .55 * smoothstep(0., .07, near), det);
    vec3 dif, amb, emi;
    if (shop)
      display(vec2(q.x + s.x, g.y) / sz, sz, floor(r.z * 15.), lo.y, 1., det, amb, emi);
    else
      behind(g, lo, size, sz, id, r, k, det, dif, amb, emi);
    if (shop)
      dif = vec3(0.);
    vec3 frame = pow(vWood.rgb, vec3(2.2)) * (.82 + .3 * thin);
    vec4 leaf = hash4(key * 3. + floor(u * n));
    vec2 lean = (leaf.xy - .5) * (.012 + .034 * det);
    // Bars are rounded: one long edge catches the light, the other loses it.
    vec2 bevel = sign(fract(u * n + .5) - .5) * smoothstep(hb * .3, hb, c) * step(c, vec2(hb)) * step(fw.x + fw.y, .05);
    ps = sunAt(g, deep, lo, hi);
    pc = mix(dif * shade, frame, fr);
    pi = amb * shade * (1. - fr);
    pe = emi * (1. - fr) * mix(1., shade, .5);
    pg = 1. - fr;
    pn = normalize(N0 + T0 * (lean.x * pg + bevel.x * .8 * fr) + B0 * (lean.y * pg + bevel.y * .8 * fr));
    pr = mix(.55, mix(.16, .04, det), pg);
  }
  float bare = 1. - mask;
  gC = wall * bare + rc * edge + pc * pane;
  gIn = pi * pane;
  gE = pe * pane;
  gF = mix(gF, vec3(.04), edge);
  gF = mix(gF, vec3(mix(.04, .095, pg)), pane);
  gN = normalize(gN * bare + rn * edge + pn * pane);
  gSun = bare + rs * edge + ps * pane;
  gR = gR * bare + .85 * edge + pr * pane;
  gA *= bare + ra * edge + .88 * pane;
  if (pane * pg > .02) {
    across(pn);
    gB *= clamp(pane * pg * 1.4, 0., 1.);
  }
}`;

const TOWER = `
// Walls of glass: storeys of clear panes over painted ones, each hung at its own slight angle.
void facade() {
  setup();
  vec2 sz = vCell.xy, mt = vAt.xy * sz, id = floor(vAt.xy), q = mt - id * sz;
  fw = max(fwidth(mt), vec2(1e-4));
  float seed = vCell.z, up = wP.y - vSpan.w, floors = vSpan.z, below = floors * sz.y - mt.y;
  vec2 key = id + floor(seed * 997. + .5) * vec2(3., 7.), px = fw / sz;
  vec4 r = hash4(key), k = hash4(key + 411.);
  vec3 tint = pow(vColor.rgb, vec3(2.2)), metal = pow(vTrim.rgb, vec3(2.2));
  float det = 1. - smoothstep(.07, .22, max(fw.x * .5, fw.y)), hb = vSash.z, sp = vOpen.z;
  // Machine floors: dark louvres every so many storeys.
  float every = 13. + floor(seed * 7.), mech = step(12., floors) * step(every - 1.5, mod(id.y + 2., every)) * step(1.5, id.y);
  float clear = pulse(vAt.y, sp / sz.y, 1., px.y) * (1. - mech);
  float bars = 1. - pulse(vAt.x, hb / sz.x, 1. - hb / sz.x, px.x) * pulse(vAt.y, .04 / sz.y, 1. - .04 / sz.y, px.y);
  bars = max(bars, pulse(vAt.y, (sp - .035) / sz.y, (sp + .035) / sz.y, px.y));
  float rib = hb * 2.4 / (sz.x * vSash.x);
  float fin = step(3.5, vSash.x) * (1. - pulse(vAt.x / vSash.x, rib, 1. - rib, px.x / vSash.x));
  bars = max(bars, fin);
  float along = (vAt.x - vSpan.x) * sz.x;
  bars = max(bars, 1. - cover(along, .4, vSpan.y * sz.x - .4, fw.x));
  vec2 u = q / sz;
  vec2 lean = (r.xy - .5) * vec2(.030, .020) + (u - .5) * (k.xy - .35) * .02;
  float calm = 1. - smoothstep(.3, 1.6, max(fw.x, fw.y));
  gN = normalize(N0 + T0 * lean.x * calm + B0 * lean.y * calm);
  bool dark = hash1(vec2(id.y, seed * 89.)) > uTime.z;
  bool on = r.w < (dark ? .06 : .88) && uTime.x > .5;
  vec3 lamp = officeLamp(id.y, seed);
  vec3 amb = vec3(.04, .045, .05), emi = on ? lamp * uTime.w * .10 * (.6 + .8 * k.z) : vec3(0.);
#ifndef LOW
  if (det > 0. && clear > 0.) {
    float far, wide = 3.;
    vec2 cellAt = vec2(mod(id.x, wide) + u.x, u.y) / vec2(wide, 1.);
    vec3 c = room(cellAt, vec2(sz.x * wide, sz.y), hash1(vec2(floor(id.x / wide), id.y) + seed) < .72 ? 19. : 20., far);
    amb = mix(amb, c * .5 * exp(-far), det);
    emi = mix(emi, on ? c * lamp * uTime.w * .6 * (.6 + .8 * k.z) : vec3(0.), det);
  }
#endif
  // Blinds stand at different heights.
  float blind = step(.72, k.w) * smoothstep(-.01, .01, u.y - 1. + .7 * k.x);
  amb = mix(amb, vec3(.34, .35, .35), blind * .8);
  emi *= 1. - .6 * blind;
  vec3 panel = tint * .12;
  gC = mix(panel, vec3(0.), clear);
  gIn = amb * tint * clear;
  gE = emi * clear;
  gF = mix(tint * .20, tint * .34, clear) + .03;
  gR = mix(.16, .045, calm);
  gC = mix(gC, metal, bars);
  gIn *= 1. - bars;
  gE *= 1. - bars;
  gF = mix(gF, vec3(.12), bars);
  gR = mix(gR, .42, bars);
  gN = normalize(mix(gN, N0, bars));
  float lou = .6 + .4 * pulse(mt.y / .25, 0., .5, fw.y / .25);
  gC = mix(gC, metal * .28 * lou, mech);
  gF = mix(gF, vec3(.05), mech);
  gR = mix(gR, .6, mech);
  gA = canyon(up) * (.86 + .14 * noise(mt * vec2(.05, .02) + seed * 9.));
  gC *= .9 + .2 * noise(vec2(mt.x * .3, mt.y * .03) + seed * 5.);
  // At night light runs round the crown of the high ones.
  float crown = uTime.x * step(16., floors) * step(.45, fract(seed * 13.7)) * cover(below, .3, 1.5, fw.y);
  float hue = fract(seed * 29.);
  gE += crown * (hue < .25 ? vec3(1., .55, .18) : hue < .6 ? vec3(.25, .7, 1.) : vec3(1., .95, .85));
  across(gN);
  gB *= 1. - bars;
}`;

const picture = (name, colour) => {
  const t = own(new THREE.Texture(model(name)));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = colour === null ? 1 : 8;
  t.needsUpdate = true;
  return t;
};

// Towns where the lamps are on although the sky is still bright: night, share of lit homes, of lit office floors, strength of lamps.
const DUSK = { paris: [.3, .34, .5, 1.5], newyork: [.42, .26, .55, 1.7] };
// What street lamps throw on the foot of the walls there.
const FOOTLIGHT = { paris: [1.15, .60, .24] };

// Materials of one town; they share the pictures of rooms and goods.
export function surfaces(city, night, low) {
  const shared = {
    tRooms: { value: picture('rooms.webp', true) },
    tGoods: { value: picture('goods.webp', true) },
    uBounce: { value: new THREE.Vector3(...bounce(city)) },
    uFoot: { value: new THREE.Vector3(...FOOTLIGHT[city] || [0, 0, 0]) },
    // night, share of lit homes, share of lit office floors, strength of lamps
    uTime: { value: night ? new THREE.Vector4(1, .46, .45, 3.4) : new THREE.Vector4(...DUSK[city] || [0, .10, .5, .75]) },
  };
  const made = new Map();
  const make = (key, uniforms, body) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0 });
    m.onBeforeCompile = o => patch(o, { ...shared, ...uniforms }, body, `${low ? '\n#define LOW' : ''}${night ? '\n#define NIGHT' : ''}`);
    m.customProgramCacheKey = () => `${body === TOWER ? 'tower' : 'masonry'}${low}${night}`;
    made.set(key, m);
    return m;
  };
  return name => {
    if (made.has(name))
      return made.get(name);
    if (name === 'tower')
      return make(name, {}, TOWER);
    const l = LOOKS[name];
    return make(name, {
      tWall: { value: picture(`wall-${l.pic}-c.webp`, true) },
      tBump: { value: picture(`wall-${l.pic}-n.webp`, false) },
      uWall: { value: new THREE.Vector4(l.size, l.relief, l.age, l.chroma ?? 1) },
      uForm: { value: new THREE.Vector4(l.band || 0, l.paint || 0, l.quoins || 0, l.bone || 0) },
      uJoint: { value: new THREE.Vector4(...(l.joint || [0, 0]), l.gap || .012, l.dark || .5) },
    }, MASONRY);
  };
}
