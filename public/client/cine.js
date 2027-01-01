import * as THREE from 'three';
import { FullScreenQuad } from '../vendor/jsm/postprocessing/Pass.js';
import { developer, DEVELOP } from './film.js';
import { SUN, SUN_IN_AIR } from './light.js';

// The picture from the scene to the canvas. The scene is drawn into packed 11-bit floats (no alpha, no negative values) with four
// samples; half-size helpers follow (distance, contact shade, wet reflections, movement); one pass joins them at the sharpness of
// the scene; the last pass enlarges to the canvas, sharpens, adds glow and develops the film. Fast graphics: the scene and the last pass.
const PACKED = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false };
const CARS = 16;
const GLOW = 6;

const VERTEX = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
// Distance from the depth buffer, and the point of a pixel in camera space. ray: half size of the picture at one metre.
const SPACE = `
varying vec2 v;
uniform vec2 ray, near;
float distanceOf(float d) { return near.x / (d * 2. - 1. + near.y); }
vec3 at(vec2 u, float z) { return vec3((u * 2. - 1.) * ray * z, -z); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hash(float n) { return fract(sin(n) * 43758.5453); }`;

const FLAT = `${SPACE}
uniform sampler2D tDepth;
void main() {
  gl_FragColor = vec4(min(distanceOf(texelFetch(tDepth, ivec2(gl_FragCoord.xy) * 2, 0).x), 9000.), 0., 0., 1.);
}`;

// Shade where surfaces meet: in three directions and both ways the steepest neighbour counts. Green carries the distance.
const SHADE = `${SPACE}
uniform sampler2D tFlat;
uniform vec2 px;
float zAt(ivec2 c) { return texelFetch(tFlat, c, 0).x; }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float z = zAt(c);
  gl_FragColor = vec4(1., z, 0., 1.);
  if (z > 140.) return;
  vec3 p = at(v, z);
  float l = zAt(c - ivec2(1, 0)), r = zAt(c + ivec2(1, 0)), b = zAt(c - ivec2(0, 1)), t = zAt(c + ivec2(0, 1));
  vec3 dx = abs(l - z) < abs(r - z) ? p - at(v - vec2(px.x, 0.), l) : at(v + vec2(px.x, 0.), r) - p;
  vec3 dy = abs(b - z) < abs(t - z) ? p - at(v - vec2(0., px.y), b) : at(v + vec2(0., px.y), t) - p;
  vec3 n = normalize(cross(dx, dy));
  float reach = clamp(z * .055, .55, 2.6), size = min(reach / (2. * z * ray.y), .25);
  float turn = ign(gl_FragCoord.xy), start = ign(gl_FragCoord.yx + 23.), sum = 0.;
  for (int i = 0; i < 3; i++) {
    float a = (float(i) + turn) * 1.04720;
    vec2 dir = vec2(cos(a) * px.x / px.y, sin(a)) * size;
    for (int s = 0; s < 2; s++) {
      float top = 0.;
      for (int k = 0; k < 3; k++) {
        float f = (float(k) + .35 + start * .65) / 3.;
        vec2 u = v + dir * f * f;
        vec3 q = at(u, texture2D(tFlat, u).x) - p;
        float len = max(length(q), 1e-3);
        top = max(top, (dot(q, n) / len - .07) * smoothstep(reach * 1.5, reach * .35, len));
      }
      sum += top;
      dir = -dir;
    }
  }
  float open = clamp(1. - sum / 6. * 1.45, 0., 1.);
  gl_FragColor.x = mix(open * open, 1., smoothstep(90., 140., z));
}`;

const SOFT = `
varying vec2 v;
uniform sampler2D tShade;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec2 here = texelFetch(tShade, c, 0).xy;
  float sum = 0., all = 0.;
  for (int y = -2; y < 2; y++)
    for (int x = -2; x < 2; x++) {
      vec2 s = texelFetch(tShade, c + ivec2(x, y), 0).xy;
      float w = max(0., 1. - abs(s.y - here.y) / (.04 * here.y + .06)) + 1e-4;
      sum += s.x * w;
      all += w;
    }
  gl_FragColor = vec4(sum / all, here.y, 0., 1.);
}`;

// Wet ground mirrors what is on the screen. tWet: normal.xy in camera space, distance, wetness. Alpha packs trust (0 = nothing found)
// and the way to the mirrored thing. Every 4 x 4 pixels start their steps at sixteen different places; EVEN puts them together again.
const MIRROR = `${SPACE}
uniform sampler2D tFlat, tWet, tScene;
float order(ivec2 p) {
  ivec2 q = p & 3;
  int k = q.x ^ q.y;
  return (float(((k & 1) << 3) | ((q.y & 1) << 2) | (k & 2) | (q.y >> 1)) + .5) / 16.;
}
void main() {
  gl_FragColor = vec4(0.);
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 g = texelFetch(tWet, c, 0);
  if (g.w < .03) return;
  float z = texelFetch(tFlat, c, 0).x;
  if (abs(g.z - z) > .12 + z * .03 || z > 260.) return;
  vec3 n = vec3(g.xy, sqrt(max(0., 1. - dot(g.xy, g.xy)))), p = at(v, z), r = reflect(normalize(p), n);
  // The steps are even on the screen and not in the world: a far board is as many pixels high in the water as above it.
  vec3 e = p + r * (r.z > 0. ? min(260., (z - .3) / r.z) : 260.);
  vec2 way = e.xy / (-e.z * ray) * .5 + .5 - v, rim = mix(-v, 1. - v, step(0., way)) / (abs(way) + 1e-6) * sign(way);
  float cut = min(1., min(rim.x, rim.y)), s = 0., o = 0., last = z, far = z;
  vec2 u = v, turn = 1. / vec2(z, -e.z);
  bool found = false;
  for (int i = 0; i < 32; i++) {
    float k = (float(i) + .3 + order(c)) / 32.;
    o = s;
    s = cut * k * mix(k, 1., .45);
    u = v + way * s;
    far = 1. / mix(turn.x, turn.y, s);
    float gap = far - texture2D(tFlat, u).x;
    // Struck from the front within this step. What lies deeper has only passed behind something, and the way goes on to what stands farther.
    if (gap > .02 + far * .002 && gap < .05 + min(abs(far - last), 25.) * 1.1) {
      found = true;
      break;
    }
    last = far;
  }
  if (!found) return;
  for (int i = 0; i < 5; i++) {
    float m = (o + s) * .5;
    if (1. / mix(turn.x, turn.y, m) > texture2D(tFlat, v + way * m).x) s = m;
    else o = m;
  }
  u = v + way * s;
  vec3 q = vec3((u * 2. - 1.) * ray, -1.) / mix(turn.x, turn.y, s);
  vec2 edge = smoothstep(vec2(0.), vec2(.05), u) * smoothstep(vec2(1.), vec2(.93), u);
  gl_FragColor = vec4(min(texture2D(tScene, u).rgb, 12.), edge.x * edge.y * .95 + floor(min(length(q - p) / 24., 1.) * 31.));
}`;

const EVEN = `
varying vec2 v;
uniform sampler2D tMirror, tWet;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  gl_FragColor = vec4(0.);
  if (texelFetch(tWet, c, 0).w < .03) return;
  vec4 sum = vec4(0.);
  float far = 0.;
  for (int y = -2; y < 2; y++)
    for (int x = -2; x < 2; x++) {
      vec4 s = texelFetch(tMirror, c + ivec2(x, y), 0);
      float trust = fract(s.a);
      sum += vec4(s.rgb * trust, trust);
      far += floor(s.a) * trust;
    }
  float all = max(sum.a, 1e-4);
  gl_FragColor = vec4(sum.rgb / all, sum.a / 16. + floor(far / all + .5));
}`;

// Rough water drags a reflection upright, the more the farther the mirrored thing stands from the ground. How much the water mirrors
// is worked out here for every pixel, so that a missed step leaves neither a hole nor a pattern.
const DRAG = `${SPACE}
uniform sampler2D tMirror, tWet;
uniform float tall;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 g = texelFetch(tWet, c, 0), sum = vec4(0.);
  gl_FragColor = vec4(0.);
  if (g.w < .03) return;
  vec3 n = vec3(g.xy, sqrt(max(0., 1. - dot(g.xy, g.xy))));
  float glance = clamp(1. - dot(-normalize(at(v, 1.)), n), 0., 1.), f = min((.04 + .96 * pow(glance, 4.4)) * g.w * 1.1, .92), all = 0.;
  if (f < .012) return;
  for (int i = -8; i < 8; i++) {
    int row = abs(i) < 3 ? i : i + (i > 0 ? i - 2 : i + 3);
    vec4 s = texelFetch(tMirror, c + ivec2(0, row), 0);
    float far = floor(s.a) / 31., trust = fract(s.a) / .95, wide = 2. + far * tall;
    float w = max(0., 1. - abs(float(row)) / wide) / wide;
    sum += vec4(s.rgb * trust, trust) * w;
    all += w;
  }
  float share = smoothstep(.04, .55, sum.a / max(all, 1e-4)) * f;
  gl_FragColor = vec4(sum.rgb / max(sum.a, 1e-4) * share, share);
}`;

// How far a pixel moved since the last frame, in shares of the picture. Cars overwrite the still world inside their boxes.
const STILL = `${SPACE}
uniform sampler2D tFlat;
uniform mat4 back;
void main() {
  vec4 q = back * vec4(at(v, texelFetch(tFlat, ivec2(gl_FragCoord.xy), 0).x), 1.);
  gl_FragColor = vec4(v - (q.xy / q.w * .5 + .5), 0., 1.);
}`;
const BOX_VERTEX = `
uniform mat4 place[${CARS}];
flat varying int car;
void main() {
  car = gl_InstanceID;
  gl_Position = place[gl_InstanceID] * vec4(position, 1.);
}`;
const BOX = `${SPACE.replace('varying vec2 v;', '')}
uniform sampler2D tFlat;
uniform vec2 px;
uniform mat4 back[${CARS}], local[${CARS}];
flat varying int car;
void main() {
  vec2 v = gl_FragCoord.xy * px;
  vec4 p = vec4(at(v, texelFetch(tFlat, ivec2(gl_FragCoord.xy), 0).x), 1.);
  vec3 q = (local[car] * p).xyz;
  if (abs(q.x) > 1.2 || q.y < .05 || q.y > 2.4 || abs(q.z) > 2.75) discard;
  vec4 o = back[car] * p;
  gl_FragColor = vec4(v - (o.xy / o.w * .5 + .5), 0., 1.);
}`;

// The quickest movement in and around every tile of the picture; a tile is as wide as a blur can reach to one side.
const BLUR = .075;
const FAST = `
uniform sampler2D tMove;
uniform float tile;
void main() {
  ivec2 top = textureSize(tMove, 0) - 1;
  vec2 most = vec2(0.), from = (floor(gl_FragCoord.xy) - 1.) * tile;
  for (int y = 0; y < 30; y++)
    for (int x = 0; x < 30; x++) {
      vec2 m = texelFetch(tMove, clamp(ivec2(from + (vec2(x, y) + .5) * tile * .1), ivec2(0), top), 0).xy;
      if (dot(m, m) > dot(most, most)) most = m;
    }
  gl_FragColor = vec4(most, 0., 1.);
}`;

// Light shafts: how much sunlit air lies before every point of the picture. The air is the low haze of light.js, thickest at the ground.
const REACH = 170;
const SHAFTS = `${SPACE}
${SUN_IN_AIR}
uniform sampler2D tFlat;
uniform mat4 toWorld;
uniform vec3 sunC;
void main() {
  vec3 view = at(v, 1.);
  float ahead = length(view), len = min(texelFetch(tFlat, ivec2(gl_FragCoord.xy) * 2, 0).x * ahead, ${REACH}.);
  vec3 o = toWorld[3].xyz, d = mat3(toWorld) * view / ahead;
  float mu = dot(d, uLight[2].xyz), sum = 0., left = 1., was = 0., start = ign(gl_FragCoord.xy);
  for (int i = 0; i < 18; i++) {
    float f = (float(i) + start) / 18., t = f * f * len, dt = t - was;
    was = t;
    vec3 w = o + d * (t - dt * .5);
    float thick = uLight[10].x * min(exp((uLight[10].y - w.y) * uLight[10].z), 3.) * dt;
    left *= exp(-thick);
    sum += thick * left * sunInAir(w);
  }
  gl_FragColor = vec4(sunC * sum * (.045 + .66 / pow(1.42 - 1.3 * mu, 1.5) * .11), 1.);
}`;
// Strong lights draw a level streak, as through a wide film lens.
const STREAK = `
varying vec2 v;
uniform sampler2D tMap;
uniform float px, from;
void main() {
  vec3 sum = vec3(0.);
  float all = 0.;
  for (int i = -7; i <= 7; i++) {
    float w = exp(-abs(float(i)) * .34);
    vec3 c = texture2D(tMap, v + vec2(float(i) * px, 0.)).rgb;
    sum += c * smoothstep(from, from * 2.5 + .01, max(c.r, max(c.g, c.b))) * w;
    all += w;
  }
  gl_FragColor = vec4(sum / all, 1.);
}`;
const CALM = `
varying vec2 v;
uniform sampler2D tMap;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), top = textureSize(tMap, 0) - 1;
  vec3 s = vec3(0.);
  for (int y = -2; y < 2; y++)
    for (int x = -2; x < 2; x++)
      s += texelFetch(tMap, clamp(c + ivec2(x, y), ivec2(0), top), 0).rgb;
  gl_FragColor = vec4(s / 16., 1.);
}`;

// Thirteen reads in five overlapping boxes: small bright points neither flicker nor turn into squares.
const DOWN = `
varying vec2 v;
uniform sampler2D tMap;
uniform vec2 px;
uniform float first, knee;
float weight(vec3 c) { return mix(1., 1. / (1. + max(c.r, max(c.g, c.b))), first); }
vec3 near_(float x, float y) { return texture2D(tMap, v + px * vec2(x, y)).rgb; }
void main() {
  vec3 a = near_(-2., 2.), b = near_(0., 2.), c = near_(2., 2.), d = near_(-2., 0.), e = near_(0., 0.), f = near_(2., 0.);
  vec3 g = near_(-2., -2.), h = near_(0., -2.), i = near_(2., -2.);
  vec3 j = near_(-1., 1.), k = near_(1., 1.), l = near_(-1., -1.), m = near_(1., -1.);
  vec3 s[5] = vec3[5]((j + k + l + m) * .25, (a + b + d + e) * .25, (b + c + e + f) * .25, (d + e + g + h) * .25, (e + f + h + i) * .25);
  vec3 sum = vec3(0.);
  float all = 0.;
  for (int n = 0; n < 5; n++) {
    float w = (n == 0 ? .5 : .125) * weight(s[n]);
    sum += s[n] * w;
    all += w;
  }
  // One pixel without a value must not turn into a white blob.
  sum = min(max(sum / all, vec3(0.)), vec3(60.));
  float top = max(sum.r, max(sum.g, sum.b));
  gl_FragColor = vec4(sum * (knee > 0. ? max(0., top - knee) / max(top, 1e-4) : 1.), 1.);
}`;
const UP = `
varying vec2 v;
uniform sampler2D tMap, tBase;
uniform vec2 px;
uniform float share;
vec3 near_(float x, float y) { return texture2D(tMap, v + px * vec2(x, y)).rgb; }
void main() {
  vec3 s = near_(0., 0.) * 4. + (near_(1., 0.) + near_(-1., 0.) + near_(0., 1.) + near_(0., -1.)) * 2.;
  s += near_(1., 1.) + near_(-1., -1.) + near_(1., -1.) + near_(-1., 1.);
  gl_FragColor = vec4(mix(texture2D(tBase, v).rgb, s / 16., share), 1.);
}`;

// The eye: one number that follows the brightness of the picture, quickly into light and slowly into the dark.
const SMALL = `
varying vec2 v;
uniform sampler2D tMap;
uniform vec2 px;
void main() {
  vec3 s = vec3(0.);
  for (int y = 0; y < 4; y++)
    for (int x = 0; x < 4; x++)
      s += min(texture2D(tMap, v + (vec2(x, y) - 1.5) * px * 2.).rgb, 8.);
  gl_FragColor = vec4(s / 16., 1.);
}`;
const EYE = `
varying vec2 v;
uniform sampler2D tMap, tLast, tHalf;
uniform float dt, grey, now, wide;
uniform vec3 sunAt;
void main() {
  float sum = 0., all = 0.;
  for (int y = 0; y < 8; y++)
    for (int x = 0; x < 12; x++) {
      vec2 u = (vec2(x, y) + .5) / vec2(12., 8.);
      float w = 1.2 - length((u - vec2(.5, .42)) * vec2(1.1, 1.4));
      sum += log2(clamp(dot(texture2D(tMap, u).rgb, vec3(.2126, .7152, .0722)), .004, 3.)) * w;
      all += w;
    }
  // Green: how much of the sun's disc is free of clouds and houses.
  float want = clamp((log2(grey) - sum / all) * .45, -.75, .85), seen = 0.;
  for (int i = 0; i < 16 && sunAt.z > 0.; i++) {
    float a = float(i) * 2.4, r = sqrt((float(i) + .5) / 16.) * .0075;
    vec3 c = textureLod(tHalf, sunAt.xy + vec2(cos(a) / wide, sin(a)) * r, 0.).rgb;
    seen += step(24., max(c.r, max(c.g, c.b))) * sunAt.z / 16.;
  }
  vec2 was = texelFetch(tLast, ivec2(0), 0).xy, speed = vec2(want < was.x ? 3. : .9, 16.);
  gl_FragColor = vec4(now > .5 ? vec2(want, seen) : mix(was, vec2(want, seen), 1. - exp(-dt * speed)), 0., 1.);
}`;

// Long smears are worked out on the half-size picture: the own way of a pixel, and over it whatever stands nearer and moves faster, a post or
// a lamp beside the road, for that spreads over its surroundings. Alpha: how much of the picture this replaces, already multiplied in.
const SMEAR = `${SPACE}
uniform sampler2D tHalf, tShade, tMove, tFast;
uniform float blur, time, tile;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec2 size = vec2(textureSize(tShade, 0)), move = texelFetch(tMove, c, 0).xy * blur, quick = texelFetch(tFast, ivec2(vec2(c) / tile), 0).xy * blur;
  float z = texelFetch(tShade, c, 0).y, j = (ign(gl_FragCoord.xy + time) - .5) * .7;
  float len = length(move * size), reach = length(quick * size), most = ${BLUR} * size.x, share = smoothstep(5., 12., len);
  vec4 own = vec4(0.), over = vec4(0.);
  if (share > 0.) {
    move *= min(1., most / len);
    float n = floor(clamp(min(len, most) * .5, 6., 20.)), sum = .01;
    own.rgb = texelFetch(tHalf, c, 0).rgb * sum;
    for (float i = 0.; i < n; i++) {
      vec2 u = clamp(v + move * ((i + .5 + j) / n - .5), .001, .999);
      if (texelFetch(tShade, ivec2(u * size), 0).y < z * .93 - .4) continue;
      own.rgb += texture2D(tHalf, u).rgb;
      sum++;
    }
    own = vec4(own.rgb / sum, 1.) * share;
  }
  if (reach > 2. && reach > len * 1.3) {
    quick *= min(1., most / reach);
    reach = min(reach, most);
    for (float i = 0.; i < 10.; i++) {
      float s = (i + .5 + j) * .1 - .5;
      vec2 u = clamp(v + quick * s, .001, .999);
      ivec2 q = ivec2(u * size);
      if (texelFetch(tShade, q, 0).y < z * .8 - .4 && length(texelFetch(tMove, q, 0).xy * blur * size) > abs(s) * reach * 2.)
        over += vec4(texture2D(tHalf, u).rgb, 1.) * .1;
    }
  }
  gl_FragColor = own * (1. - over.a) + over;
}`;

const JOIN = `${SPACE}
uniform sampler2D tScene, tDepth, tShade, tMirror, tMove, tSmear, tShafts;
uniform vec2 px;
uniform float blur, wet, time, air;
uniform vec3 shade;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), h = p >> 1;
  float z = distanceOf(texelFetch(tDepth, p, 0).x);
  // The four half-size neighbours count by likeness of distance; the likest one stands for things that must not mix.
  ivec2 best = h;
  float open = 0., all = 0., like = 0.;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2(i & 1, i >> 1), c = h + o * ((p & 1) * 2 - 1);
    vec2 s = texelFetch(tShade, c, 0).xy, part = .75 - .5 * vec2(o);
    float w = max(1e-3, 1. - abs(s.y - z) / (.05 * z + .08)) * part.x * part.y;
    open += s.x * w;
    all += w;
    if (w > like) {
      like = w;
      best = c;
    }
  }
  open /= all;
  bool plain = all > .9;
  vec4 smear = plain ? texture2D(tSmear, v) : texelFetch(tSmear, best, 0), water = vec4(0.);
  vec2 move = texelFetch(tMove, best, 0).xy * blur, half_ = vec2(textureSize(tShade, 0));
  float len = length(move / px), n = floor(clamp(len * .4, 3., 8.)), sum = .01, j = (ign(gl_FragCoord.xy + time) - .5) * .7;
  vec3 c = texture2D(tScene, v).rgb;
  if (len > 1.2 && smear.a < .99) {
    c *= sum;
    for (float i = 0.; i < n; i++) {
      vec2 u = clamp(v + move * ((i + .5 + j) / n - .5), .001, .999);
      if (texelFetch(tShade, ivec2(u * half_), 0).y < z * .93 - .4) continue;
      c += texture2D(tScene, u).rgb;
      sum++;
    }
    c /= sum;
  }
  c = max(c * (1. - smear.a) + smear.rgb, vec3(0.));
  if (wet > .5) {
    water = plain ? texture2D(tMirror, v) : texelFetch(tMirror, best, 0);
    // Patches of water race past with the road and are smeared like it; what they mirror stands far off and stays as it is.
    if (len > 5.) {
      vec4 way = water;
      move *= min(1., ${BLUR} / px.x / len);
      for (float i = 0.; i < 5.; i++)
        way += texture2D(tMirror, clamp(v + move * ((i + .5 + j) * .2 - .5), .001, .999));
      way /= 6.;
      water = vec4(mix(way.rgb / max(way.a, 1e-4), water.rgb / max(water.a, 1e-4), smoothstep(0., .06, water.a)), 1.) * way.a;
    }
  }
  // Direct sun does not care about corners, so bright spots keep most of their light.
  float lit = smoothstep(.5, 2.2, dot(c, vec3(.2126, .7152, .0722)));
  c *= mix(shade, vec3(1.), mix(open, 1., lit * .6));
  c = c * (1. - water.a) + water.rgb;
  if (air > .5) c += texture2D(tShafts, v).rgb;
  gl_FragColor = vec4(c, 1.);
}`;

const LAST_VERTEX = `
varying vec2 v;
flat varying float light, glare;
uniform sampler2D tEye;
void main() {
  v = uv;
  vec2 eye = texelFetch(tEye, ivec2(0), 0).xy;
  light = exp2(eye.x);
  glare = eye.y;
  gl_Position = vec4(position.xy, 0., 1.);
}`;
const LAST = `
varying vec2 v;
flat varying float light, glare;
uniform sampler2D tMap, tGlow, tStreak, tDirt;
uniform vec3 sunAt, sunC;
uniform vec2 size;
uniform float sharp, glow, streak, hit, time, vignette, grain;
uniform vec3 hitC;
${DEVELOP}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hash(float n) { return fract(sin(n) * 43758.5453); }
vec3 squeeze(vec3 c) { return c / (1. + max(c.r, max(c.g, c.b))); }
vec3 squeezed(float x, float y) { return squeeze(texture2D(tMap, vec2(x, y)).rgb); }
vec3 release(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), .012); }
// Five reads of a cubic filter enlarge the picture; the same five tell how much contrast there is left to sharpen.
vec3 enlarge(vec2 u) {
  vec2 p = u * size, c = floor(p - .5) + .5, f = p - c, f2 = f * f, f3 = f2 * f;
  vec2 w0 = .5 * (2. * f2 - f - f3), w1 = 1. - 2.5 * f2 + 1.5 * f3, w2 = .5 * f + 2. * f2 - 1.5 * f3, w3 = .5 * (f3 - f2);
  vec2 w = w1 + w2, m = (c + w2 / w) / size, a = (c - 1.) / size, b = (c + 2.) / size;
  vec3 o = squeezed(m.x, m.y), n = squeezed(m.x, b.y), s = squeezed(m.x, a.y), e = squeezed(b.x, m.y), l = squeezed(a.x, m.y);
  vec4 k = vec4(w.x * w3.y, w.x * w0.y, w3.x * w.y, w0.x * w.y);
  float mid = w.x * w.y, all = mid + k.x + k.y + k.z + k.w;
  vec3 r = (o * mid + n * k.x + s * k.y + e * k.z + l * k.w) / all;
  vec3 low = min(o, min(min(n, s), min(e, l))), high = max(o, max(max(n, s), max(e, l)));
  vec3 room = sqrt(clamp(min(low, 1. - high) / max(high, 1e-3), 0., 1.));
  r += (r - (n + s + e + l) * .25) * room * sharp;
  return release(clamp(r, low, high));
}
void main() {
  vec2 u = v;
  // Struck: for a moment the picture tears into bands, like a bad signal.
  float beat = floor(time * 26.);
  if (hit > .01) {
    float b = floor(u.y * (9. + 22. * hash(beat))), q = step(1. - hit * .62, hash(b * 1.7 + beat * 3.1));
    u.x += (hash(b + beat * 7.3) - .5) * .16 * hit * q;
    u.y += (hash(beat) - .5) * .012 * hit;
    u = clamp(u, .001, .999);
  }
  vec3 c = enlarge(u);
  if (hit > .01) {
    float o = hit * (.006 + .016 * hash(beat + 2.));
    c.r = mix(c.r, min(texture2D(tMap, u + vec2(o, 0.)).r, 8.), .85);
    c.b = mix(c.b, min(texture2D(tMap, u - vec2(o, 0.)).b, 8.), .85);
  }
  float dirt = texture2D(tDirt, v).r;
  if (glow > 0.) c += texture2D(tGlow, u).rgb * glow * (1. + dirt * 2.2) + texture2D(tStreak, u).rgb * streak;
  // The sun in the glass of the lens: a soft burst, thin rays and a level line; dust lights up around it.
  if (glare > .002) {
    vec2 d = (u - sunAt.xy) * vec2(size.x / size.y, 1.);
    float r = length(d), a = atan(d.y, d.x), rays = pow(abs(cos(a * 3. + .35)), 70.) + .5 * pow(abs(cos(a * 7. + 1.1)), 40.);
    float burst = exp(-r * 26.) * .5 + exp(-r * 7.) * .055 + rays * exp(-r * 11.) * .11;
    c += sunC * glare * (burst + exp(-abs(d.y) * 210. - abs(d.x) * 2.6) * .07 + dirt * .09 * exp(-r * 2.6));
  }
  vec2 e = v - .5;
  c *= light * (1. - dot(e, e) * vignette);
  if (hit > .01) {
    float g = dot(c, vec3(.2126, .7152, .0722)), f = smoothstep(.6, .95, hit) * step(.75, hash(floor(u.y * 24.) * 2.3 + beat * 1.3));
    c = mix(c, vec3(max(0., .7 - g)) * mix(vec3(1.), hitC, .6), f * .45);
    c = mix(c, g * (hitC * 1.5 + .1), hit * .30);
  }
  vec3 s = develop(c);
  float n = ign(gl_FragCoord.xy + fract(time) * 61.) - .5;
  s += n * (grain * (1. - s) + 1.) / 255.;
  gl_FragColor = vec4(s, 1.);
}`;

// The same drawing of a wet mesh once more, but it writes where its water is instead of its colour.
function wetOf(m) {
  // clone() writes userData out as text, and the pictures of a road in it take half a second.
  const { userData } = m;
  m.userData = {};
  const w = m.clone();
  m.userData = userData;
  w.onBeforeCompile = (s, r) => {
    m.onBeforeCompile(s, r);
    const water = 'gl_FragColor = vec4(normalize(normal).xy, vViewPosition.z, 1. - gl_FragColor.a);\n}';
    s.fragmentShader = s.fragmentShader.replace(/\}\s*$/, water);
  };
  w.customProgramCacheKey = () => m.customProgramCacheKey() + 'wet';
  w.transparent = false;
  w.blending = THREE.NoBlending;
  return w;
}

// Dust and old drops on the glass: they show only where strong light falls on it.
function dirt() {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = 640;
  c.height = 360;
  x.fillRect(0, 0, 640, 360);
  x.globalCompositeOperation = 'lighter';
  let k = 7;
  const r = () => (k = k * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const big = i < 46, px = r() * 640, py = r() * 360, R = big ? 9 + r() * r() * 46 : 1 + r() * 4;
    const a = (big ? .05 : .16) * (.3 + r()), g = x.createRadialGradient(px, py, 0, px, py, R);
    g.addColorStop(0, `rgba(255,255,255,${a * .55})`);
    g.addColorStop(big ? .86 : .4, `rgba(255,255,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(px - R, py - R, R * 2, R * 2);
  }
  return Object.assign(new THREE.CanvasTexture(c), { generateMipmaps: false, minFilter: THREE.LinearFilter });
}

// Plates, slots and marks of the game hang in the world on this layer. They are drawn after the blur, so they stay sharp and clear;
// what stands before them is asked from the distances of the scene. Fast graphics draw them with everything else.
export const SIGN = 3;
function signOf(m, uniforms) {
  const w = m.clone();
  if (m.uniforms)
    w.uniforms = m.uniforms;
  w.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    if (w.depthTest)
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'void main(){').replace('void main(){', `uniform sampler2D tFlat;
uniform vec2 near, px;
void main(){
  if (near.x / (gl_FragCoord.z * 2. - 1. + near.y) > texture2D(tFlat, gl_FragCoord.xy * px).x + .4) discard;`);
  };
  w.customProgramCacheKey = () => 'sign' + w.depthTest;
  return w;
}

const u = v => ({ value: v }), pair = () => u(new THREE.Vector2());
const matrices = () => u(Array.from({ length: CARS }, () => new THREE.Matrix4()));

// What the rear window shares with the main picture: the film and the eye.
export const SEEN = { tFilm: u(null), tEye: u(null) };

export class Cine {
  constructor(renderer) {
    this.r = renderer;
    this.quad = new FullScreenQuad();
    // Where the sun stands in the picture; z: 0 = outside of it.
    this.sunAt = u(new THREE.Vector3());
    this.common = { ray: pair(), near: pair(), tDepth: u(null), tFlat: u(null) };
    const flat = { depthTest: false, depthWrite: false, blending: THREE.NoBlending };
    const pass = (fragmentShader, uniforms = {}, vertexShader = VERTEX) =>
      new THREE.ShaderMaterial({ ...flat, fragmentShader, vertexShader, uniforms: { ...this.common, ...uniforms } });
    this.m = {
      flat: pass(FLAT),
      shade: pass(SHADE, { px: pair() }),
      soft: pass(SOFT, { tShade: u(null) }),
      mirror: pass(MIRROR, { tWet: u(null), tScene: u(null) }),
      even: pass(EVEN, { tMirror: u(null), tWet: u(null) }),
      drag: pass(DRAG, { tMirror: u(null), tWet: u(null), tall: u(9) }),
      still: pass(STILL, { back: u(new THREE.Matrix4()) }),
      box: pass(BOX, { px: pair(), place: matrices(), back: matrices(), local: matrices() }, BOX_VERTEX),
      fast: pass(FAST, { tMove: u(null), tile: u(1) }),
      down: pass(DOWN, { tMap: u(null), px: pair(), first: u(0), knee: u(0) }),
      up: pass(UP, { tMap: u(null), tBase: u(null), px: pair(), share: u(.6) }),
      small: pass(SMALL, { tMap: u(null), px: pair() }),
      eye: pass(EYE, {
        tMap: u(null), tLast: u(null), tHalf: u(null), sunAt: this.sunAt, wide: u(1), dt: u(0), grey: u(.18), now: u(1),
      }),
      join: pass(JOIN, {
        tScene: u(null), tShade: u(null), tMirror: u(null), tMove: u(null), tSmear: u(null), tShafts: u(null),
        px: pair(), blur: u(0), wet: u(0), time: u(0), air: u(0), shade: u(new THREE.Vector3(.10, .10, .13)),
      }),
      smear: pass(SMEAR, { tHalf: u(null), tShade: u(null), tMove: u(null), tFast: u(null), tile: u(1), blur: u(0), time: u(0) }),
      shafts: pass(SHAFTS, { ...SUN, toWorld: u(new THREE.Matrix4()), sunC: u(new THREE.Color()) }),
      calm: pass(CALM, { tMap: u(null) }),
      streak: pass(STREAK, { tMap: u(null), px: u(0), from: u(0) }),
      last: pass(LAST, {
        ...SEEN, tMap: u(null), tGlow: u(null), tStreak: u(null), tDirt: u(dirt()), sunAt: this.sunAt, sunC: u(new THREE.Color()),
        size: pair(), sharp: u(.6), glow: u(0), streak: u(0), vignette: u(.62), grain: u(7),
        hit: u(0), hitC: u(new THREE.Color()), time: u(0),
      }, LAST_VERTEX),
    };
    const half = { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    const smooth = { ...half, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const T = (o = {}) => new THREE.WebGLRenderTarget(4, 4, o);
    this.t = {
      scene: T({ ...PACKED, depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }),
      full: T(PACKED),
      flat: T({ ...half, type: THREE.FloatType, format: THREE.RedFormat }),
      shade: T({ ...half, format: THREE.RGFormat }),
      soft: T({ ...half, format: THREE.RGFormat }),
      wet: T({ ...half, depthBuffer: true }),
      mirror: T(half),
      even: T(half),
      drag: T(smooth),
      move: T({ ...half, format: THREE.RGFormat }),
      fast: T({ ...half, format: THREE.RGFormat }),
      smear: T(smooth),
      shafts: T(PACKED),
      calm: T(PACKED),
      streak: T(PACKED),
      long: T(PACKED),
      small: T(PACKED),
      eye: T(half),
      last: T(half),
      down: Array.from({ length: GLOW }, () => T(PACKED)),
      up: Array.from({ length: GLOW - 2 }, () => T(PACKED)),
    };
    const { index, attributes } = new THREE.BoxGeometry(2.4, 2.5, 5.5).translate(0, 1.12, 0);
    this.boxes = new THREE.Mesh(Object.assign(new THREE.InstancedBufferGeometry(), { index, attributes, instanceCount: 0 }), this.m.box);
    this.m.box.side = THREE.BackSide;
    this.boxes.frustumCulled = false;
    this.wetScene = new THREE.Scene();
    this.signScene = new THREE.Scene();
    this.wetScene.matrixWorldAutoUpdate = this.signScene.matrixWorldAutoUpdate = false;
    this.was = new WeakMap();
    this.last = new THREE.Matrix4();
    this.now = new THREE.Matrix4();
    // A pass that draws smoke, fire and the like on the joined picture, before glow and film; null = none, fast graphics never ask it.
    // It has setSize(w, h), camera and render(renderer, scene: target with its depth, picture: target to draw on).
    this.extra = null;
    // Set for every picture by main.js: share of the frame time the shutter is open, cars (groups), strike effect.
    SEEN.tEye.value = this.t.eye.texture;
    this.amount = 0;
    this.cars = [];
    // The car the camera follows stays sharp: its own shaking would only blur the lettering in the middle of the picture.
    this.own = null;
    this.dt = 1 / 60;
    this.hit = 0;
    this.tint = new THREE.Color();
    this.shafts = new THREE.Color();
    this.setSun();
    this.setFilm({});
  }
  // film: numbers of film.js, plus the ones of the last pass.
  setFilm({ glow = .10, knee = 1.4, streak = .05, vignette = .62, grain = 7, grey = .16, ...film }) {
    SEEN.tFilm.value?.dispose();
    SEEN.tFilm.value = developer(film);
    this.glow = glow;
    this.knee = knee;
    this.m.last.uniforms.streak.value = streak;
    this.m.last.uniforms.vignette.value = vignette;
    this.m.last.uniforms.grain.value = grain;
    this.m.eye.uniforms.grey.value = grey;
    this.cut();
  }
  // dir: to the sun, none = no glare; color: colour times strength; shafts: strength of the light shafts in the air.
  setSun(dir = null, color = new THREE.Color(0), shafts = 0) {
    this.sunDir = dir;
    this.shafts.copy(color).multiplyScalar(shafts);
    this.m.last.uniforms.sunC.value.copy(color);
  }
  // w, h: the picture in points; sharp: pixels of the scene per point; the canvas has its own size.
  setSize(w, h, sharp, low) {
    const W = Math.round(w * sharp), H = Math.round(h * sharp), a = Math.ceil(W / 2), b = Math.ceil(H / 2), { t, m } = this;
    this.low = low;
    if (t.scene.samples !== (low ? 2 : 4)) {
      t.scene.samples = low ? 2 : 4;
      t.scene.dispose();
    }
    t.scene.setSize(W, H);
    m.last.uniforms.size.value.set(W, H);
    m.last.uniforms.sharp.value = low ? 0 : .6;
    const k = low ? 0 : 1, s = (o, x, y) => o.setSize(Math.max(1, x * k), Math.max(1, y * k));
    s(t.full, W, H);
    this.extra?.setSize(W, H);
    for (const n of ['flat', 'shade', 'soft', 'wet', 'mirror', 'even', 'drag', 'move', 'smear'])
      s(t[n], a, b);
    t.down.forEach((o, i) => s(o, Math.ceil(a / 2 ** i), Math.ceil(b / 2 ** i)));
    t.up.forEach((o, i) => s(o, Math.ceil(a / 2 ** (i + 1)), Math.ceil(b / 2 ** (i + 1))));
    for (const n of ['shafts', 'calm'])
      s(t[n], Math.ceil(a / 2), Math.ceil(b / 2));
    for (const n of ['streak', 'long'])
      s(t[n], Math.ceil(a / 4), Math.ceil(b / 4));
    t.small.setSize(Math.ceil(a / 8), Math.ceil(b / 8));
    const tile = Math.max(8, Math.ceil(a * BLUR / 2));
    s(t.fast, Math.ceil(a / tile), Math.ceil(b / tile));
    m.fast.uniforms.tile.value = m.smear.uniforms.tile.value = tile;
    m.join.uniforms.px.value.set(1 / W, 1 / H);
    for (const n of ['shade', 'box'])
      m[n].uniforms.px.value.set(1 / a, 1 / b);
    m.drag.uniforms.tall.value = b * .034;
  }
  // After a jump of the camera: no smear from the old place, and the eye is at once used to the new light.
  cut() { this.fresh = 3; }
  // The wet meshes of a scene are those whose material says userData.wet; their alpha is 1 - wetness.
  soak(scene) {
    this.dry();
    this.of = scene;
    const { tFlat, near } = this.common, { px } = this.m.join.uniforms, layers = new THREE.Layers();
    scene?.traverse(o => {
      if (o.isMesh && o.material.userData?.wet)
        this.wetScene.children.push(Object.assign(Object.create(o), { material: wetOf(o.material) }));
      if (o.layers.mask === 1 << SIGN)
        this.signScene.children.push(Object.assign(Object.create(o), { material: signOf(o.material, { tFlat, near, px }), layers, of: o }));
    });
  }
  // Draws everything once into the real buffers, hidden things too, so that nothing is built or sent to the graphics card in a race.
  // step(v): how much of it is done, 0..1. A program is linked beside the page, but finished at its first drawing: things are drawn as soon
  // as their programs are linked, a few at a time, so that both go on at once and the page never stands still for long.
  async warm(scene, camera, step = () => { }) {
    const { r, t } = this, held = [], left = new Map();
    scene.onBeforeRender(r, scene, camera);
    scene.traverse(o => {
      held.push([o, o.visible, o.frustumCulled, o.autoUpdate]);
      o.visible = true;
      o.frustumCulled = false;
      if (o.isLOD)
        o.autoUpdate = false;
      if (o.material)
        left.get(o.material)?.push([o, o.layers.mask]) || left.set(o.material, [[o, o.layers.mask]]);
    });
    camera.layers[this.low ? 'enable' : 'disable'](SIGN);
    r.setRenderTarget(t.scene);
    r.compile(scene, camera);
    const all = [...left.values()].flat(), many = left.size;
    const linked = m => [m].flat().every(q => [...r.properties.get(q).programs?.values() || []].every(p => p.isReady()));
    let few = 2;
    // A second race finds all of them ready.
    if ([...left.keys()].every(linked))
      left.clear();
    for (const [o] of all)
      o.layers.mask = 0;
    while (left.size) {
      const from = performance.now(), now = [...left.keys()].filter(linked).slice(0, document.hidden ? many : few), shown = now.flatMap(m => left.get(m));
      for (const [o, mask] of shown)
        o.layers.mask = mask;
      if (now.length) {
        r.setRenderTarget(t.scene);
        r.render(scene, camera);
      }
      for (const [o] of shown)
        o.layers.mask = 0;
      now.forEach(m => left.delete(m));
      step(1 - left.size / many);
      await new Promise(done => setTimeout(done, now.length ? 0 : 10));
      // Programs that the computer remembers from an earlier start come at once: no need to go slowly.
      if (now.length)
        few = performance.now() - from < 50 ? few * 2 : 2;
    }
    for (const [o, mask] of all)
      o.layers.mask = mask;
    this.render(scene, camera);
    for (const [o, visible, culled, auto] of held) {
      o.visible = visible;
      o.frustumCulled = culled;
      if (o.isLOD)
        o.autoUpdate = auto;
    }
    this.cut();
  }
  dry() {
    for (const s of [this.wetScene, this.signScene]) {
      for (const o of s.children)
        o.material.dispose();
      s.children = [];
    }
    this.of = null;
  }
  pass(name, target, set = {}) {
    const m = this.m[name];
    for (const k in set)
      m.uniforms[k].value = set[k];
    this.quad.material = m;
    this.r.setRenderTarget(target);
    this.quad.render(this.r);
    return target?.texture;
  }
  render(scene, camera) {
    const { r, t } = this, tone = r.toneMapping;
    if (this.of !== scene)
      this.soak(scene);
    this.lookAtSun(camera);
    r.toneMapping = THREE.NoToneMapping;
    camera.layers[this.low ? 'enable' : 'disable'](SIGN);
    r.setRenderTarget(t.scene);
    r.render(scene, camera);
    const P = camera.projectionMatrix.elements, c = this.common;
    c.ray.value.set(1 / P[0], 1 / P[5]);
    c.near.value.set(P[14], P[10]);
    c.tDepth.value = t.scene.depthTexture;
    const time = performance.now() / 1000 % 100;
    if (this.low)
      this.finish(t.scene.texture, null, time);
    else {
      this.helpers(camera);
      const moved = {
        tShade: t.soft.texture, tMove: t.move.texture, time: time * 60 % 64, blur: this.amount * Math.min(2, 1 / 60 / Math.max(.004, this.dt)),
      };
      this.pass('join', t.full, {
        ...moved, tSmear: this.pass('smear', t.smear, { ...moved, tHalf: t.down[0].texture, tFast: t.fast.texture }),
        tScene: t.scene.texture, tMirror: t.drag.texture, tShafts: t.calm.texture,
        wet: this.wetScene.children.length ? 1 : 0, air: this.sunny ? 1 : 0,
      });
      if (this.extra) {
        this.extra.camera = camera;
        this.extra.render(r, t.scene, t.full);
        this.pass('down', t.down[0], { tMap: t.full.texture, first: 1, knee: 0, px: this.texel(t.full) });
      }
      this.signs(camera);
      this.finish(t.full.texture, this.bloom(), time);
    }
    r.toneMapping = tone;
    if (this.fresh)
      this.fresh--;
  }
  helpers(camera) {
    const { t } = this;
    this.common.tFlat.value = this.pass('flat', t.flat);
    this.pass('soft', t.soft, { tShade: this.pass('shade', t.shade) });
    this.pass('down', t.down[0], { tMap: t.scene.texture, first: 1, knee: 0, px: this.texel(t.scene) });
    if (this.wetScene.children.length) {
      this.r.setRenderTarget(t.wet);
      this.r.render(this.wetScene, camera);
      const tWet = t.wet.texture;
      this.pass('mirror', t.mirror, { tWet, tScene: t.down[0].texture });
      this.pass('even', t.even, { tWet, tMirror: t.mirror.texture });
      this.pass('drag', t.drag, { tWet, tMirror: t.even.texture });
    }
    this.sunny = Math.max(this.shafts.r, this.shafts.g, this.shafts.b) > 0;
    if (this.sunny)
      this.pass('calm', t.calm, { tMap: this.pass('shafts', t.shafts, { toWorld: camera.matrixWorld, sunC: this.shafts }) });
    this.movement(camera);
    this.pass('fast', t.fast, { tMove: t.move.texture });
  }
  signs(camera) {
    for (const o of this.signScene.children) {
      const m = o.of.material;
      o.material.opacity = m.opacity;
      if (m.isSpriteMaterial) {
        o.material.color.copy(m.color);
        o.material.rotation = m.rotation;
      }
      let p = o.of;
      while (p && p.visible)
        p = p.parent;
      o.visible = !p;
    }
    this.r.autoClear = false;
    this.r.setRenderTarget(this.t.full);
    this.r.render(this.signScene, camera);
    this.r.autoClear = true;
  }
  texel(t) { return (this.px ||= new THREE.Vector2()).set(1 / t.width, 1 / t.height); }
  movement(camera) {
    const { r, t, m, last } = this, now = this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const { place, back, local } = m.box.uniforms;
    if (this.fresh)
      last.copy(now);
    m.still.uniforms.back.value.multiplyMatrices(last, camera.matrixWorld);
    this.pass('still', t.move);
    let n = 0;
    for (const g of this.cars) {
      if (!this.was.has(g))
        this.was.set(g, g.matrixWorld.clone());
      const w = g.matrixWorld, o = this.was.get(g), a = w.elements, b = o.elements;
      const jump = Math.abs(a[12] - b[12]) + Math.abs(a[14] - b[14]) > 8;
      if (g.visible && n < CARS) {
        const to = local.value[n].copy(w).invert().multiply(camera.matrixWorld);
        place.value[n].multiplyMatrices(now, w);
        back.value[n++].multiplyMatrices(g === this.own ? now : last, g === this.own || jump || this.fresh ? w : o).multiply(to);
      }
      o.copy(w);
    }
    last.copy(now);
    if (!n)
      return;
    this.boxes.geometry.instanceCount = n;
    r.autoClear = false;
    r.render(this.boxes, camera);
    r.autoClear = true;
  }
  bloom() {
    const { t } = this;
    for (let i = 1; i < GLOW; i++)
      this.pass('down', t.down[i], { tMap: t.down[i - 1].texture, first: 0, knee: i === 1 ? this.knee : 0, px: this.texel(t.down[i - 1]) });
    let from = t.down[GLOW - 1];
    for (let i = GLOW - 3; i >= 0; i--) {
      this.pass('up', t.up[i], { tMap: from.texture, tBase: t.down[i + 1].texture, px: this.texel(from) });
      from = t.up[i];
    }
    const px = 1 / t.streak.width;
    const short = this.pass('streak', t.streak, { tMap: t.down[2].texture, px: px * 1.5, from: .2 });
    this.pass('streak', t.long, { tMap: short, px: px * 7, from: 0 });
    return from.texture;
  }
  lookAtSun(camera) {
    const at = this.sunAt.value.set(0, 0, 0);
    if (!this.sunDir)
      return;
    at.copy(this.sunDir).transformDirection(camera.matrixWorldInverse);
    if (at.z > -.1)
      return at.set(0, 0, 0);
    at.applyMatrix4(camera.projectionMatrix);
    const edge = Math.max(Math.abs(at.x), Math.abs(at.y));
    at.set(at.x * .5 + .5, at.y * .5 + .5, Math.min(1, Math.max(0, (1.12 - edge) * 6)));
  }
  finish(picture, glow, time) {
    const { t } = this, half = this.low ? t.scene : t.down[0];
    this.pass('small', t.small, { tMap: half.texture, px: this.texel(half) });
    [t.eye, t.last] = [t.last, t.eye];
    SEEN.tEye.value = this.pass('eye', t.eye, {
      tMap: t.small.texture, tLast: t.last.texture, tHalf: half.texture,
      wide: t.scene.width / t.scene.height, dt: this.dt, now: this.fresh ? 1 : 0,
    });
    this.m.last.uniforms.hitC.value.copy(this.tint);
    this.pass('last', null, { tMap: picture, tGlow: glow, glow: glow ? this.glow : 0, tStreak: t.long.texture, hit: this.hit, time });
  }
}
