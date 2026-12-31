import * as THREE from 'three';
import { livery, STRIP } from './livery.js';
import { seeded } from './kit.js';
import { AROUND } from './reflect.js';
import { dissolve } from './fxpass.js';

// Kinds of parts in the order of MATS in art/car_kit.py: colour, roughness, metalness, clear coat and its roughness.
const KINDS = {
  paint: ['#888888', .36, .55, 1, .03],
  accent: ['#e6e4dc', .4, 0, 1, .05],
  dark: ['#101012', .8, 0, 0, .1],
  trim: ['#1c1c1e', .46, 0, .5, .2],
  rubber: ['#1c1c1d', .86, 0, 0, .1],
  carbon: ['#18191c', .4, 0, 1, .05],
  metal: ['#a3a7ac', .32, 1, 0, .1],
  chrome: ['#ccd1d7', .1, 1, 0, .1],
  burnt: ['#8f837d', .26, 1, 0, .1],
  lamp: ['#dfe6ee', .1, 0, 1, .03],
  tail: ['#3a0504', .25, 0, 0, .1],
  stop: ['#2c0403', .2, 0, 1, .05],
  rev: ['#868c93', .16, .3, 1, .04],
  turn: ['#7c3407', .2, 0, 1, .04],
  reflex: ['#8a0d08', .14, 0, 1, .03],
  plate: ['#d9d9d2', .5, 0, 0, .1],
  cabin: ['#17181b', .85, 0, 0, .1],
  cage: ['#8d9094', .45, 0, .5, .2],
  belt: ['#a81410', .8, 0, 0, .1],
  suit: ['#23262c', .85, 0, 0, .1],
  helmet: ['#d9d9d5', .25, 0, 1, .04],
  screen: ['#0a1c20', .3, 0, 0, .1],
  under: ['#1f1f21', .85, .2, 0, .1],
  strap: ['#b3200c', .75, 0, 0, .1],
  glass: ['#030405', .03, 0, 1, .02],
  backlight: ['#030405', .03, 0, 1, .02],
  lens: ['#0a0c0e', .04, 0, 1, .02],
  tyre: ['#29292a', .88, 0, 0, .1],
  rim: ['#33363a', .32, .85, 0, .1],
  lip: ['#b9bdc2', .16, 1, 0, .1],
  disc: ['#7d7f82', .36, 1, 0, .1],
  cal: ['#c43a0a', .34, 0, 1, .05],
  whirl: ['#33363a', .42, .7, 0, .1],
};
const NAMES = Object.keys(KINDS);
export const kind = k => NAMES.indexOf(k);
const N = NAMES.length;
// Kinds that open together with a door or a bonnet: the grooves around them stay with the body.
export const FLAPS = ['paint', 'accent', 'trim'].map(kind);
export const DENTS = 8;
// 1 to 7 as PANEL in art/car_kit.py, then the left and the right door.
export const PANELS = 10;

const COMMON = `${NAMES.map((k, i) => `#define P_${k.toUpperCase()} ${i}`).join('\n')}
flat varying ivec2 vKind;
flat varying vec3 vTint;
flat varying vec4 vSurface;
flat varying vec3 vGlow;
varying vec4 vShade;
varying vec3 vP;
varying vec3 vO;`;

const VERTEX = `${COMMON}
attribute vec4 kit;
#ifdef CLEAR
attribute float rim;
varying float vRim;
#endif
uniform vec3 tint[${N}];
uniform vec4 surface[${N}];
uniform vec3 glow[${N}];
uniform vec4 card;
#ifdef WHEEL
uniform vec3 axle;
mat2 spun(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, s, -s, c);
}
#else
uniform mat4 joint[${PANELS}];
uniform vec4 dent[${DENTS}];
#endif
#ifdef BURNT
varying vec3 vWas;
varying float vRidge;
varying float vTorn;
flat varying int vPanel;
vec3 hash3(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
// How sheet metal gives way: dimples with straight ridges between them. x: up to 1 at the bottom of a dimple, y: distance to the ridge.
vec2 dimple(vec3 p) {
  vec3 i = floor(p);
  float a = 4.;
  float b = 4.;
  for (int k = 0; k < 27; k++) {
    vec3 cell = i + vec3(k % 3, k / 3 % 3, k / 9) - 1.;
    vec3 way = cell + hash3(cell) - p;
    float d = dot(way, way);
    b = min(b, max(a, d));
    a = min(a, d);
  }
  return vec2(1. - min(a, 1.), sqrt(b) - sqrt(a));
}
#endif`;

// kit: shade at large, shade of the joints, panel (8: does not turn with the wheel), kind.
// instanceColor carries the state of a wheel: its angle, the angle of the caliper, the heat of the disc and eight steps of its blur.
const VERTEX_NORMAL = `
vKind = ivec2(int(kit.a * 255. + .5), int(kit.b * 255. + .5));
vTint = tint[vKind.x];
vSurface = surface[vKind.x];
vGlow = glow[vKind.x];
vShade = vec4(kit.rg, 0., 0.);
vP = position;
vO = normal;
#ifdef CLEAR
vRim = rim;
#endif
vec3 place = position;
#ifdef WHEEL
mat2 roll = spun(vKind.y == 8 ? instanceColor.y : instanceColor.x);
objectNormal.yz = roll * objectNormal.yz;
place.yz = roll * place.yz;
vec3 spot = (instanceMatrix * vec4(place, 1.)).xyz;
vShade.x *= mix(1., .32, smoothstep(axle.y * .8, axle.y * 1.75, spot.y)) * mix(.4, 1., smoothstep(-.10, .06, abs(spot.x) - axle.x));
vShade.z = fract(instanceColor.z);
vShade.w = floor(instanceColor.z) / 8.;
#ifdef BURNT
// The rubber has gone up in smoke, and nothing turns any more.
vShade.w = 0.;
if (vKind.x == P_TYRE)
  place.yz *= .94;
#endif
if (vKind.x == P_WHIRL) {
  // The caliper stands still behind the arms: its colour, and the place as it sees it.
  vGlow = tint[P_CAL];
  vO = vec3(place.x, place.yz * cos(instanceColor.y));
  if (vShade.w == 0.)
    place = vec3(0.);
}
#else
if (vKind.y > 0) {
  objectNormal = mat3(joint[vKind.y]) * objectNormal;
  place = (joint[vKind.y] * vec4(place, 1.)).xyz;
}
vec3 push = vec3(0.);
for (int i = 0; i < ${DENTS}; i++) {
  // The plate is stiff: client/carwear.js moves it as a whole.
  if (dent[i].w > 0. && vKind.y != 4) {
    const float K = 1. / (.42 * .42);
    vec3 d = place - dent[i].xyz;
    float g = 1. - dot(d, d) * K;
    if (g > 0.) {
      vec3 dir = normalize(vec3(0., .55, clamp(dent[i].z, -1.3, 1.3)) - dent[i].xyz);
      vec3 slope = -4. * dent[i].w * g * K * d;
      objectNormal = normalize(objectNormal - slope * dot(dir, objectNormal) / (1. + dot(slope, dir)));
      push += dir * g * g * dent[i].w;
      vShade.w += g * g * min(1., dent[i].w * 12.);
    }
  }
}
place += push;
// The model carries the letters of the first car, see card in SURFACE.
if (card.z > 0. && vKind.y == 4 && vKind.x == P_DARK)
  place = vec3(0.);
#ifdef BURNT
vWas = -(modelViewMatrix * vec4(place, 1.)).xyz;
vPanel = vKind.y;
vTorn = float(vKind.y);
vec3 inward = normalize(vec3(0., .4, clamp(place.z, -1.4, 1.4)) - place);
vec2 large = dimple(vP * 3.1);
vRidge = large.y;
place += inward * float(vKind.y != 4) * ((.030 + .095 * dimple(vP * .9 + 7.).x) * large.x + .022 * dimple(vP * 8.3).x);
if (vKind.x >= P_BELT && vKind.x <= P_HELMET)
  place = vec3(0.);
#endif
#endif`;

const FRAGMENT = `${COMMON}
uniform sampler2D grain;
uniform vec4 dirt;
#ifdef CLEAR
varying float vRim;
#endif
uniform float worn;
uniform vec4 broken;
uniform float aura;
#ifdef BURNT
varying vec3 vWas;
varying float vRidge;
varying float vTorn;
flat varying int vPanel;
uniform vec4 fire;
uniform vec3 axle;
uniform float embers;
#endif
#ifdef WHEEL
#ifndef BURNT
uniform vec3 axle;
#endif
#else
uniform sampler2D livery;
uniform vec3 film[3];
uniform float sideLow;
uniform float cracked;
uniform vec4 blow[4];
uniform vec4 card;
#endif
float hash(vec2 p) {
  p = fract(p * vec2(.1031, .1137));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
vec4 speck(vec2 at, float scale, float px) {
  return textureLod(grain, at * scale, log2(max(px * scale * 256., 1.)));
}
// Uneven pieces of a surface. x: distance to the edge of the piece, yz: its number.
vec3 pieces(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 own = i;
  float a = 8.;
  float b = 8.;
  for (int y = -1; y < 2; y++)
    for (int x = -1; x < 2; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(hash(i + g), hash(i + g + 17.3));
      float d = length(g + o - f);
      if (d < a) {
        b = a;
        a = d;
        own = i + g;
      } else if (d < b)
        b = d;
    }
  return vec3(b - a, own);
}`;

const SURFACE = `
int part = vKind.x;
float ao = vShade.x;
vec3 gx = dFdx(vP);
vec3 gy = dFdy(vP);
float px = max(length(gx), length(gy));
vec3 side = abs(vO);
vec4 PR = vSurface;
vec3 shine = vGlow;
float grime = 0.;
float flakes = 0.;
float bare = 0.;
diffuseColor.rgb = vTint;
float facing = saturate(dot(normalize(vNormal), normalize(vViewPosition)));
#ifdef WHEEL
float radius = length(vP.yz);
float angle = atan(vP.y, vP.z);
vec2 flatAt = vec2(angle * .35, radius);
#else
vec2 flatAt = side.y > .6 ? vP.xz : side.x > .6 ? vP.zy : vP.xy;
#endif
vec4 blot = speck(flatAt, .45, px);
#ifdef WHEEL
if (part == P_WHIRL) {
  // Arms that turn too fast for the eye: their mean colour over the dark of the wheel and the disc behind.
#ifdef DETAIL
  if (vShade.w < hash(gl_FragCoord.xy + 7.))
#else
  // Nothing smooths a pattern of single dots in this picture.
  if (vShade.w < .5)
#endif
    discard;
  float disc = smoothstep(.10, .12, radius) * smoothstep(axle.y * .60, axle.y * .57, radius);
  float gap = 1. - vShade.y;
  float round = abs(atan(vO.y, -vO.z) - .30);
  float held = smoothstep(.52, .46, round) * smoothstep(.37, .40, radius / axle.y) * smoothstep(.64, .61, radius / axle.y);
  diffuseColor.rgb = diffuseColor.rgb * vShade.y * .8 + mix(vec3(.045, .045, .047) * disc, vGlow * .8, held) * gap;
  PR.x = .62;
  PR.y *= vShade.y;
  shine = vec3(1.7, .30 * vShade.z + .02, .03 * vShade.z) * vShade.z * vShade.z * disc * gap;
}
if (part == P_PLATE)
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.024), vShade.w);
if (part == P_TYRE) {
  float crown = dot(vP.yz / radius, vO.yz);
  if (crown > .7) {
    float u = angle * radius / .046 + abs(vP.x) / .05;
    float block = smoothstep(.03, .09, abs(fract(u) - .5));
    block = mix(1., block, smoothstep(.012, .005, px) * step(.045, abs(vP.x)));
    ao *= mix(.3, 1., block);
    PR.x = .74;
  } else {
    diffuseColor.rgb *= 1. + .22 * sin(angle * 260.) * smoothstep(.004, .001, px);
  }
}
if (part == P_DISC) {
  float ring = (radius - .095) / .021;
  vec2 cell = vec2((fract(angle * 2.546 + floor(ring) * .37) - .5) * radius * .3927, (fract(ring) - .5) * .021);
  float hole = smoothstep(.0052, .0040, length(cell)) * smoothstep(.006, .003, px) * step(.095, radius);
  diffuseColor.rgb *= 1. - .93 * hole;
  PR.x = mix(PR.x * (.8 + .5 * hash(vec2(floor(radius * 900.), 3.))), .9, hole);
  float heat = vShade.z * smoothstep(.09, .13, radius) * (.75 + .5 * blot.r);
  shine += vec3(1.7, .30 * heat + .02, .03 * heat) * heat * heat * (1. - .6 * hole);
}
#ifdef DETAIL
float dust = part == P_DISC ? 0. : .30 + .5 * blot.r + .35 * (1. - vShade.y);
grime = saturate(dirt.a * smoothstep(.30, .85, dust));
if (part == P_RIM || part == P_LIP)
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.035, .03, .027), .45 * smoothstep(.45, .9, blot.r + .5 * (1. - vShade.y)));
#endif
#else
if (part == P_PAINT) {
  const float M = 393.846 / 2048.;
  vec2 uv;
  vec2 dx;
  vec2 dy;
  if (side.y > .58) {
    uv = vec2(vP.z + 2.6, 832. / 393.846 + 1.0156 - vP.x);
    dx = vec2(gx.z, -gx.x);
    dy = vec2(gy.z, -gy.x);
  } else if (side.x > .55) {
    float s = sign(vP.x);
    uv = vec2(2.6 - s * vP.z, (s > 0. ? 416. : 832.) / 393.846 - (vP.y - sideLow));
    dx = vec2(-s * gx.z, -gx.y);
    dy = vec2(-s * gy.z, -gy.y);
  } else {
    float s = sign(vP.z);
    uv = vec2(1.3 + s * vP.x + (s > 0. ? 2.6 : 0.), 2048. / 393.846 - (vP.y - sideLow));
    dx = vec2(s * gx.x, -gx.y);
    dy = vec2(s * gy.x, -gy.y);
  }
  vec2 mask = textureGrad(livery, uv * M, dx * M, dy * M).rg;
  mask = saturate((mask - .5) * clamp(.0034 / px, 1., 5.) + .5);
  float vinyl = max(mask.r, mask.g);
  // Flakes under the clear coat look darker and deeper towards the edges of the car.
  vec3 coat = diffuseColor.rgb * mix(1.12, .42, pow(1. - facing, 1.6));
  diffuseColor.rgb = mix(coat, mix(mix(coat, film[0], mask.r), mix(film[1], film[2], mask.r), mask.g), vinyl);
  PR.y *= 1. - vinyl;
  PR.x = mix(PR.x, .44, vinyl);
  PR.z = mix(PR.z, .4, vinyl);
  PR.w = mix(PR.w, .12, vinyl);
  flakes = 1. - vinyl;
}
if (part == P_PLATE && card.z > 0.) {
  // A second car of the same model: the letters come from its sheet, where they lie on their side between the rear and the front.
  const float M = ${STRIP} / 5.2;
  vec2 at = vec2(.5 + (vP.y - card.y) * M, 1840. / 2048. + (card.x - vP.x) * M);
  float ink = textureGrad(livery, at, vec2(gx.y, -gx.x) * M, vec2(gy.y, -gy.x) * M).r;
  diffuseColor.rgb *= 1. - .92 * saturate((ink - .5) * clamp(.0016 / px, 1., 4.) + .5);
}
#ifdef DETAIL
if (part == P_CARBON) {
  vec2 q = flatAt / .006;
  float weave = mod(floor(q.x) + floor(q.y), 4.) < 2. ? .5 : 1.9;
  diffuseColor.rgb *= mix(1., weave, smoothstep(.006, .0015, px));
}
if (part == P_BURNT) {
  // Heat colours at the end of a pipe: straw, violet, blue.
  float t = saturate((-vP.z - 1.9) * 2.2 + .25 * blot.r);
  vec3 heated = mix(vec3(1.05, .78, .52), vec3(.55, .55, .85), smoothstep(.45, .9, t));
  diffuseColor.rgb *= mix(vec3(.75, .70, .68), heated, smoothstep(.1, .5, t));
}
if (part == P_SCREEN) {
  // Lines of figures close by, one dim colour where they are finer than a pixel.
  vec2 q = floor(vP.xy * 160.);
  float lit = step(.62, hash(q)) * step(.35, fract(vP.y * 40.));
  shine += vec3(.03, .26, .30) * mix(.18, lit, smoothstep(.0040, .0015, px));
}
{
  vec4 fine = speck(flatAt.yx, 1.7, px);
  float low = smoothstep(.95, .12, vP.y);
  float tail = smoothstep(-1.55, -2.2, vP.z) * smoothstep(1.15, .3, vP.y);
  float joint = 1. - vShade.y;
  float cover = low * .62 + tail * .42 + joint * .35 + (blot.r - .5) * .7 + (fine.b - .5) * .30 * step(side.y, .6);
  grime = saturate(dirt.a * 1.35 * smoothstep(1.02 - dirt.a * .75, 1.45 - dirt.a * .75, cover + dirt.a * .45));
  // Drops flung up by the wheels lie in clouds above the film of dust.
  float drops = smoothstep(.71, .76, fine.g + (blot.g - .5) * .45 + low * .06 + dirt.a * .10) * smoothstep(.02, .30, cover);
  grime = max(grime, drops * min(1., dirt.a * 2.) * .8 * smoothstep(.012, .004, px));
}
if (part == P_PAINT || part == P_ACCENT || part == P_CARBON || part == P_TRIM) {
  vec4 marks = speck(vP.x > 0. ? flatAt : flatAt.yx + .37, 1.05, px);
  float hit = vShade.w;
  float edge = worn * (.35 * smoothstep(.7, .2, vP.y) + .25 * smoothstep(1.5, 2.2, abs(vP.z)));
  float scuff = smoothstep(.55, .75, marks.a * (.25 + hit * .95 + edge) + hit * .30 * blot.r);
  bare = saturate(scuff + smoothstep(.80, .95, hit * (.5 + .7 * marks.g)));
  vec3 under = mix(vec3(.30, .30, .31), vec3(.12, .12, .125), blot.g);
  diffuseColor.rgb = mix(diffuseColor.rgb, under, bare * .85);
  PR = mix(PR, vec4(.55, .35, 0., .2), bare);
  flakes *= 1. - bare;
}
#endif
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, dirt.rgb * (.55 + .8 * blot.g), grime * .94);
PR = vec4(mix(PR.x, .94, grime), PR.y * (1. - grime), PR.z * (1. - grime), PR.w);
#ifndef WHEEL
if (part >= P_LAMP && part <= P_TURN) {
  float gone = vP.z < 0. ? (vP.x > 0. ? broken.x : broken.y) : (vP.x > 0. ? broken.z : broken.w);
  shine *= (1. - gone) * (1. - .55 * grime);
  diffuseColor.rgb *= 1. - .7 * gone;
}
if (part >= P_CABIN && part <= P_SCREEN)
  ao = min(1., ao * 1.5 + .06);
#endif`;

// A car after the fire, laid over SURFACE. It climbs: near the sills the paint is left under a film of soot, above a ragged line it has gone
// to a black crust, and on top, where it burnt longest, to bare steel that is grey with ash and brown with fresh rust.
const SCORCH = `
#ifdef WHEEL
{
  float ash = smoothstep(.42, .62, blot.r * .6 + speck(flatAt.yx, 2.3, px).r * .4);
  diffuseColor.rgb = part == P_TYRE || part == P_PLATE ? mix(vec3(.012), vec3(.070, .066, .062), ash)
    : mix(diffuseColor.rgb * .22, vec3(.085, .045, .025), ash * .7);
  PR = vec4(.88, part == P_TYRE || part == P_PLATE ? 0. : .35, 0., .2);
  shine = vec3(0.);
}
#else
{
  // Inside a hollow body: black, and no walls where one looks into the cabin.
  bool within = !gl_FrontFacing;
  if (within && part >= P_CABIN)
    discard;
  // A triangle between a flap and the body would stretch like cloth when the flap opens.
  if (fwidth(vTorn) > 1e-4)
    discard;
  vec4 small = speck(mat2(.79, .61, -.61, .79) * flatAt + .31, 1.3, px);
  float streak = speck(flatAt, .8, px).b - .5;
  float up = (vP.y - fire.w) / (fire.z - fire.w);
  // The tyres burn too: a plume stands over every arch.
  float arch = min(distance(vP.yz, vec2(axle.y, fire.x)), distance(vP.yz, vec2(axle.y, fire.y)));
  float plume = smoothstep(axle.y * 2.1, axle.y * 1.15, arch) * smoothstep(axle.y * .8, axle.y * 1.5, vP.y);
  float burn = (up - .28) * 2.4 + plume * .7 + (blot.r - .5) * 1.1 + streak * .22 + (small.r - .5) * .6 + (small.g - .5) * .25;
  if (within)
    burn = 1.;
  float crust = smoothstep(0., .05, burn);
  float seam = smoothstep(.25, .85, vShade.y);
  float steel = smoothstep(.75, 1.75, burn + .65 * vO.y + (small.r - .5) * .5) * mix(.2, 1., seam);
  // Where the sheet is folded sharply, nothing sticks to it.
  float crease = smoothstep(.10, .02, vRidge + (small.g - .5) * .12) * step(.5, blot.g + small.r * .3);
  vec3 soot = vec3(.021, .0195, .0185) * (.55 + .9 * small.g);
  vec3 rust = mix(vec3(.205, .125, .078), vec3(.130, .062, .034), small.r);
  vec3 bared = mix(vec3(.235, .228, .218), rust, smoothstep(.28, .72, blot.r * .7 + small.r * .3)) * (.75 + .5 * small.g);
  if (part == P_PAINT || part == P_ACCENT) {
    vec3 left = diffuseColor.rgb * mix(.85, .30, smoothstep(-.7, 0., burn + streak * .6));
    diffuseColor.rgb = mix(left, mix(rust * .45, soot, smoothstep(.03, .16, burn)), crust);
    diffuseColor.rgb = mix(diffuseColor.rgb, bared, max(steel, crease * .8 * crust));
    PR = mix(vec4(.50, .1, .25, .3), vec4(.80, 0., 0., .2), crust);
    PR = mix(PR, vec4(.52, .55, 0., .2), max(steel, crease));
  } else if (part == P_METAL || part == P_CHROME || part == P_BURNT || part == P_CAGE) {
    diffuseColor.rgb = mix(bared * .7, soot, smoothstep(.35, .75, blot.g));
    PR = vec4(.62, .5, 0., .2);
  } else if (part == P_PLATE) {
    diffuseColor.rgb = mix(diffuseColor.rgb * .55, rust * .5, smoothstep(.42, .58, blot.r * .5 + small.r * .5));
    PR = vec4(.8, 0., 0., .2);
  } else {
    diffuseColor.rgb = mix(diffuseColor.rgb * .25, soot, .75) + .035 * smoothstep(.60, .75, small.r);
    PR = vec4(.85, 0., 0., .2);
  }
  // The edge of the paint still smoulders.
  shine = vec3(1., .20, .025) * embers * smoothstep(.035, .0, abs(burn - .03)) * smoothstep(.54, .70, small.r) * step(float(part), 1.5);
  if (within)
    diffuseColor.rgb = vPanel < 7 ? soot * .4 : mix(soot, bared, .35 * steel);
  flakes = bare = grime = 0.;
}
#endif`;

const NORMAL = `#include <clearcoat_normal_fragment_maps>
#if defined(BURNT) && !defined(WHEEL)
{
  // What the crumpling has turned since the sheet was whole.
  vec3 bent = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))) - normalize(cross(dFdx(vWas), dFdy(vWas)));
  normal = normalize(normal + bent);
  clearcoatNormal = normalize(clearcoatNormal + bent);
}
#endif
#if defined(DETAIL) && !defined(WHEEL)
if (part == P_PAINT || part == P_ACCENT) {
  // Clear coat is never quite flat, and crushed metal ripples.
  vec3 wave = vec3(speck(flatAt, 9., px).rg - .5, speck(flatAt.yx, 9., px).r - .5);
  clearcoatNormal = normalize(clearcoatNormal + wave * .010 * smoothstep(.006, .001, px));
#ifdef BURNT
  float folds = .5;
#else
  float folds = vShade.w;
#endif
  if (folds > .01) {
    // Large folds with small ones inside.
    vec2 big = pieces(flatAt * 7. + blot.rg * 1.5).yz;
    vec2 small = pieces(flatAt * 19. + blot.gr * 2.).yz;
    vec3 fold = vec3(hash(big + 3.7), hash(big + 9.1), hash(big + 5.3)) - .5;
    fold += (vec3(hash(small + 2.7), hash(small + 8.1), hash(small + 6.3)) - .5) * .45;
    normal = normalize(normal + fold * folds * .75);
    clearcoatNormal = normalize(clearcoatNormal + fold * folds * .75);
  }
  if (flakes > 0.) {
    float cell = max(.0009, px * 1.6);
    vec2 c = floor(flatAt / cell);
    vec3 tilt = vec3(hash(c), hash(c + 3.1), hash(c + 7.7)) - .5;
    normal = normalize(normal + tilt * .08 * flakes * smoothstep(.006, .001, px));
  }
}
#endif`;

const LIGHT = `
reflectedLight.indirectDiffuse *= ao;
reflectedLight.indirectSpecular *= ao * ao;
reflectedLight.directDiffuse *= .4 + .6 * ao;
reflectedLight.directSpecular *= ao;
clearcoatSpecularIndirect *= ao * ao;`;

// The fine relief of a grille turns some of its wires towards a sun that stands behind the panel; the body is in between.
// Read when a material is built: light.js has changed the chunk by then.
const sun = () => THREE.ShaderChunk.lights_fragment_begin.replace(/getDirectionalLightInfo\([^;]*;/,
  '$&\ndirectLight.color *= smoothstep(-.10, .04, dot(nonPerturbedNormal, directLight.direction));');

// Lamps and signs overhead run over the clear coat as the car passes below them: the map of their light on the ground tells where they hang.
const OVERHEAD = `
#include <lights_fragment_end>
if (LIT_PLACE && uLight[12].x > 0.) {
  vec3 up = turnToWorld(reflect(-geometryViewDir, geometryClearcoatNormal));
  vec2 below = litPlace.xz + up.xz * 7. / max(up.y, .06);
  vec3 lamp = lampsAt(vec3(below.x, litPlace.y, below.y), vec3(0., 1., 0.));
  float most = max(max(lamp.r, lamp.g), max(lamp.b, 1e-3)), spot = min(42. * pow(most / (most + 1.), 8.), 3.);
  clearcoatSpecularIndirect += lamp / most * spot * smoothstep(.04, .22, up.y) *
    EnvironmentBRDF(geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness);
}`;

// The street mirrors in the clear coat, softer in the paint under it.
const STREET = `
{
  vec3 at = cameraPosition - inverseTransformDirection(vViewPosition, viewMatrix) * length(vViewPosition);
  vec3 coat = inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix);
  vec3 base = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  vec4 drawn = around(at, coat, material.clearcoatRoughness);
  clearcoatRadiance = clearcoatRadiance * (1. - drawn.a) + drawn.rgb;
  drawn = around(at, base, material.roughness);
  radiance = radiance * (1. - drawn.a) + drawn.rgb;
}
#include <lights_fragment_end>`;

// Glass adds its whole reflection and hides the world by its tint. Alpha of the target is left alone: the wetness of the road lives there.
const GLASS = `
float rim = pow(1. - saturate(dot(normal, geometryViewDir)), 5.);
float veil = part == P_LENS ? (vP.z < 0. ? .30 : .05) : part == P_BACKLIGHT ? .30 : .42;
if (part == P_BACKLIGHT) {
  float line = abs(fract((side.y > .6 ? vP.z : vP.y) / .045) - .5) * .045;
  veil = max(veil, .75 * smoothstep(.0020 + px, .0008, line) * smoothstep(.012, .004, px));
}
float lost = part == P_LENS ? (vP.z < 0. ? (vP.x > 0. ? broken.x : broken.y) : (vP.x > 0. ? broken.z : broken.w)) : cracked;
if (lost > 0. && part == P_LENS) {
  // One blow: a dark hole with straight edges, and from its corners cracks that run out through what is left of the cover.
  const float MANY = 9.;
  const float WIDE = 6.28319 / MANY;
  int lamp = (vP.z < 0. ? 0 : 2) + (vP.x > 0. ? 0 : 1);
  vec3 way = vP - blow[lamp].xyz;
  float far = length(way);
  float seed = floor(blow[lamp].x * 911.) + float(lamp) * 17.;
  float turn = (atan(way.y - max(sign(vP.z), 0.) * way.z * .6, way.x) / 6.28319 + .5) * MANY;
  float n = min(floor(turn), MANY - 1.);
  float m = mod(n + 1., MANY);
  float t = (turn - n) * WIDE;
  vec2 corner = .030 + .058 * vec2(hash(vec2(n, seed)), hash(vec2(m, seed)));
  float chord = corner.x * corner.y * sin(WIDE) / (corner.x * sin(t) + corner.y * sin(WIDE - t));
  vec2 reach = corner + .05 + .30 * pow(vec2(hash(vec2(n, seed + 5.)), hash(vec2(m, seed + 5.))), vec2(2.));
  vec2 off = far * sin(vec2(t, WIDE - t)) + .0016 * sin(far * 130. + vec2(n, m) * 5.);
  vec2 cracks = smoothstep(vec2(.0011 + px * .7), vec2(0.), abs(off)) * smoothstep(reach, reach * .4, vec2(far)) * step(corner, vec2(far));
  float web = smoothstep(.0010 + px * .7, 0., abs(far - chord * 1.5 - .012)) * step(.68, hash(vec2(n, seed + 9.)));
  float own = smoothstep(blow[lamp].w - .03, blow[lamp].w + .01, abs(vP.x));
  float hole = own * step(far, chord);
  float glint = mix(.12, 1., smoothstep(.45, .95, hash(vec2(n, seed + 3.))));
  float lip = own * glint * smoothstep(.0026 + px * .8, .0004, abs(far - chord - .001));
  float split = own * max(max(cracks.x, cracks.y), web * .7) * clamp(.0035 / px, 0., 1.) * (1. - hole);
  outgoingLight = outgoingLight * (1. - hole) + (vec3(.17, .18, .185) * lip + vec3(.055, .060, .062) * split) * (.35 + ao);
  veil = mix(veil, .72, hole);
  veil = max(veil, max(lip * .7, split * .55));
  rim *= 1. - hole;
  grime *= 1. - hole;
} else if (lost > 0.) {
  // Long cracks run through the pane, around the blows it is crushed white.
  vec2 at = part == P_BACKLIGHT ? vP.xy * vec2(1., 1.4) : side.x > .6 ? vP.zy : vP.xy;
  vec3 pane = pieces(at * 3.6 + 2.3);
  float crushed = step(hash(pane.yz + 4.1), .34 * lost) * smoothstep(.02, .20, pane.x);
  float split = smoothstep(.010 + px * 5., .003, pane.x) * step(hash(pane.yz), lost) * .8;
  split = max(split, crushed * smoothstep(.10 + px * 60., .03, pieces(at * 55.).x));
  outgoingLight += vec3(.15, .16, .165) * split * (.3 + ao);
  veil = mix(veil, .85, split * .7);
}
gl_FragColor = vec4(outgoingLight, mix(mix(veil, 1., rim * .8), .85, grime * .75));`;

// After a fire only teeth of the panes are left in their frames, black with smoke. rim: metres to the frame.
const TEETH = `
vec2 along = part == P_BACKLIGHT || part == P_LENS ? vP.xy : flatAt;
float tooth = (along.x + along.y * .7) * (part == P_LENS ? 17. : 7.);
float reach = pow(hash(vec2(floor(tooth), 5.)), 2.) * (part == P_LENS ? .045 : .19) * (1. - abs(fract(tooth) * 2. - 1.));
if (vRim > reach)
  discard;
gl_FragColor = vec4(outgoingLight * .6 + .05 * smoothstep(.75, 1., vRim / reach), .7);`;

// Tiling noise: blotches, grain, streaks that run down, scratches.
let noise;
function grain() {
  if (noise)
    return noise;
  const n = 256;
  const rnd = seeded(77);
  const d = new Uint8Array(n * n * 4);
  const layer = (fx, fy) => {
    const g = Float32Array.from({ length: fx * fy }, rnd);
    const ease = t => t * t * (3 - 2 * t);
    return (x, y) => {
      const u = x / n * fx;
      const v = y / n * fy;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const a = ease(u - i);
      const b = ease(v - j);
      const q = (p, r) => g[(r % fy) * fx + p % fx];
      return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
    };
  };
  const soft = [layer(5, 5), layer(11, 11), layer(26, 26), layer(61, 61)];
  const small = [layer(64, 64), layer(128, 128)];
  const runs = [layer(40, 4), layer(90, 7)];
  const cut = new Float32Array(n * n);
  for (let k = 0; k < 150; k++) {
    const a = rnd() * 7;
    const long = 8 + rnd() ** 3 * 90;
    const x = rnd() * n;
    const y = rnd() * n;
    const deep = .35 + .65 * rnd();
    for (let t = 0; t < long; t += .5) {
      const i = Math.floor(x + Math.cos(a) * t + n) % n;
      const j = Math.floor(y + Math.sin(a) * t * .6 + n) % n;
      cut[j * n + i] = Math.max(cut[j * n + i], deep * Math.min(1, (long - t) / 8));
    }
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const blot = soft[0](i, j) * .45 + soft[1](i, j) * .28 + soft[2](i, j) * .17 + soft[3](i, j) * .10;
      const v = [(blot - .5) * 1.7 + .5, small[0](i, j) * .55 + small[1](i, j) * .45, runs[0](i, j) * .6 + runs[1](i, j) * .4, cut[j * n + i]];
      v.forEach((q, k) => d[(j * n + i) * 4 + k] = Math.min(1, Math.max(0, q)) * 255);
    }
  noise = new THREE.DataTexture(d, n, n);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  noise.userData.shared = true;
  return noise;
}

const flatSurface = NAMES.map(k => new THREE.Vector4(...KINDS[k].slice(1)));

function material(u, name, defines, options) {
  const m = new THREE.MeshPhysicalMaterial({ clearcoat: 1, ...options });
  Object.assign(m.defines, defines);
  m.onBeforeCompile = s => {
    if (defines.BURNT)
      dissolve(s);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERTEX)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + VERTEX_NORMAL)
      .replace('#include <begin_vertex>', 'vec3 transformed = place;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAGMENT)
      .replace('#include <color_fragment>', defines.BURNT ? SURFACE + SCORCH : SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = PR.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = PR.y;')
      .replace('#include <clearcoat_normal_fragment_maps>', NORMAL)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += shine + aura * vec3(.62, .76, .88) * pow(1. - facing, 2.6);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
material.clearcoat = PR.z;
material.clearcoatRoughness = max(PR.w, .0525);`)
      .replace('#include <lights_fragment_begin>', sun)
      .replace('#include <aomap_fragment>', LIGHT)
      .replace('#include <lights_fragment_end>', OVERHEAD);
    if (defines.STREET)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\n' + AROUND)
        .replace('#include <lights_fragment_end>', STREET);
    if (defines.CLEAR)
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', defines.BURNT ? TEETH : GLASS);
  };
  m.customProgramCacheKey = () => 'car ' + name;
  return m;
}

// The materials of one car and the values that change them. low: without dirt, scratches and flakes. street: uniforms of client/reflect.js.
export function look(id, paint, low, street, copy) {
  const style = livery(id, paint, low, copy);
  const colour = k => new THREE.Color(k === 'paint' ? paint : style.colours[k === 'whirl' ? 'rim' : k] || KINDS[k][0]);
  const u = {
    tint: { value: NAMES.map(colour) },
    surface: { value: flatSurface },
    glow: { value: NAMES.map(() => new THREE.Vector3()) },
    dent: { value: Array.from({ length: DENTS }, () => new THREE.Vector4(0, 0, 0, 0)) },
    joint: { value: Array.from({ length: PANELS }, () => new THREE.Matrix4()) },
    axle: { value: new THREE.Vector3() },
    fire: { value: new THREE.Vector4() },
    grain: { value: grain() },
    dirt: { value: new THREE.Vector4(.1, .085, .065, 0) },
    worn: { value: 0 },
    broken: { value: new THREE.Vector4(0, 0, 0, 0) },
    cracked: { value: 0 },
    blow: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
    card: { value: new THREE.Vector4() },
    livery: { value: style.map },
    film: { value: style.film.map(c => new THREE.Color(c)) },
    sideLow: { value: style.low },
    aura: { value: 0 },
    ...street,
  };
  const detail = { ...low ? {} : { DETAIL: 1 }, ...street ? { STREET: 1 } : {} };
  const tag = (low ? ' low' : '') + (street ? ' street' : '');
  return {
    u,
    glow: (k, r, g, b) => u.glow.value[kind(k)].set(r, g, b),
    solid: material(u, 'solid' + tag, detail),
    wheel: material(u, 'wheel' + tag, { ...detail, WHEEL: 1 }),
    clear: material(u, 'clear' + tag, { ...detail, CLEAR: 1 }, {
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  };
}

// The materials of the same car burnt out: they share all its values, so its dents, its loose parts and what is left of its paint stay.
// embers: how strongly it still glows.
export function charred({ u }, embers, low) {
  const burnt = { ...u, embers };
  const detail = { BURNT: 1, ...low ? {} : { DETAIL: 1 } };
  const tag = 'burnt' + (low ? ' low' : '');
  return {
    solid: material(burnt, 'solid ' + tag, detail, { side: THREE.DoubleSide }),
    wheel: material(burnt, 'wheel ' + tag, { ...detail, WHEEL: 1 }),
    clear: material(burnt, 'clear ' + tag, { ...detail, CLEAR: 1 }),
  };
}
