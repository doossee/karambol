import * as THREE from 'three';
import { FullScreenQuad } from '../vendor/jsm/postprocessing/Pass.js';
import { shapeOf } from './far.js';
import { kindle, lampsOf } from './lamps.js';

// Sunlight, shade and air for every material of the game.
// Shadows of still things are drawn once while a track loads. The sun never moves, so a point is known by the place where its sun ray
// meets a flat plane ("plane coordinates", metres) and by its height; the map keeps the highest caster of every ray. Tiles along the
// road are fine, tiles over the whole place coarse. Cars and other moving things have a small map of their own, drawn in every frame.
// A second picture from above knows how high everything around a point stands; it dims sky light and sky reflections in streets.
const TILE = 512, BORDER = 6, COLUMNS = 16;
const FINE = 32, COARSE = 128;
const NEAR_ROAD = 21;
const CAR_MAP = 2048, CAR_SPAN = 72;
const OPEN_MAP = 512, LAMP_MAP = 1024;
const SUN_SPREAD = .0047 * 1.7;

const N = 16;
const shared = new Float32Array(N * 4);
const set = (i, ...v) => shared.set(v, i * 4);
// Without a place there is no sun map and plain fog.
const neutral = () => {
  shared.fill(0);
  set(9, 0, 0, 0, 1);
  set(10, 0, 0, 1, 1);
};
neutral();

// The textures live as long as the page: materials of cars outlast a race and must not hold pictures of a place that is gone.
const lasting = t => Object.assign(t, { clone: () => t });
const COMPARED = { compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
const depth = () => lasting(Object.assign(new THREE.DepthTexture(4, 4, THREE.UnsignedShortType), COMPARED));
const target = (o, depthTexture = null) => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: !!depthTexture, depthTexture, ...o });
const SMALL = { format: THREE.RedFormat, type: THREE.UnsignedByteType };
const HALF = { type: THREE.HalfFloatType };
const still = target(SMALL, depth());
const moving = target(SMALL, depth());
const range = target(HALF);
const open = target(HALF);
for (const t of [range, open]) {
  lasting(t.texture);
  t.texture.isRenderTargetTexture = false;
}

const NAMES = `
#ifndef LIGHT_SHARED
#define LIGHT_SHARED
uniform vec4 uLight[${N}];
#define LIT_PLACE (uLight[0].x > .5)
#define SUN_SLOPE uLight[1].xy
#define SUN_BASE uLight[1].z
#define SUN_DIR uLight[2].xyz
#define SUN_SOFT uLight[2].w
vec3 turnToWorld(vec3 view) { return (vec4(view, 0.) * viewMatrix).xyz; }
vec3 placeOf(vec3 view) { return turnToWorld(view) + cameraPosition; }
#endif
`;

export const LAMPLIGHT = `
uniform highp sampler2D tOpen;
// Light of lamps and signs that falls on a place. The map lies above the one of the heights in the same picture.
vec3 lampsAt(vec3 w, vec3 n) {
  vec2 at = clamp((w.xz + n.xz * 3. - uLight[8].xy) * uLight[8].zw, .001, .999) * vec2(1., 1. - uLight[12].y);
  vec4 l = textureLod(tOpen, vec2(at.x, at.y + uLight[12].y), 0.);
  float top = l.a / max(dot(l.rgb, vec3(.2126, .7152, .0722)), 1e-4);
  return l.rgb * smoothstep(top + 5., top - 2.5, w.y - SUN_BASE) * (.62 + .38 * n.y);
}`;
const SUNLIGHT = `
uniform highp sampler2DShadow tStill, tMoving;
uniform highp sampler2D tRange;
const vec2 RING[12] = vec2[12](vec2(-.33, -.94), vec2(.80, -.55), vec2(.96, .22), vec2(.42, .88), vec2(-.55, .80), vec2(-.98, -.02),
  vec2(-.55, -.38), vec2(.12, -.58), vec2(.55, -.06), vec2(.26, .42), vec2(-.32, .36), vec2(.02, -.06));
vec2 planeOf(vec3 w) { return vec2(w.x, -w.z) - (w.y - SUN_BASE) * SUN_SLOPE; }
// Share of the sun that passes the still things. h: height; soft: half width of the half-shade, metres.
float stillAt(vec2 p, float h, float slot, float size, float soft) {
  vec2 f = fract(p / size), cell = vec2(mod(slot, ${COLUMNS}.), floor(slot / ${COLUMNS}.));
  float texel = size / ${TILE - 2 * BORDER}.;
  vec2 grid = uLight[5].xy;
  vec2 at = (cell + (f * ${TILE - 2 * BORDER}. + ${BORDER}.) / ${TILE}.) * grid;
  float d = (uLight[4].x - h) * uLight[4].y;
  float reach = clamp(soft / texel, .85, ${BORDER - 1}.) / ${TILE}.;
  vec2 across = normalize(SUN_SLOPE + 1e-5), a = across * grid * reach;
  vec2 b = vec2(-across.y, across.x) * grid * min(reach, ${BORDER - 1}. / ${TILE}.);
  float sum = 0.;
  if (uLight[7].z > .5) return (texture(tStill, vec3(at + a * .4, d)) + texture(tStill, vec3(at - a * .4, d))) * .5;
  for (int i = 0; i < 12; i++)
    sum += texture(tStill, vec3(at + RING[i].x * a + RING[i].y * b, d));
  return sum / 12.;
}
float sunlight(vec3 w, vec3 n) {
  if (!LIT_PLACE) return 1.;
  float up = 1. - n.y * n.y, sun = 1.;
  vec3 q = w + n * .05 * up;
  vec2 p = planeOf(q), g = (p - uLight[3].xy) * uLight[3].zw;
  if (g.x > 0. && g.y > 0. && g.x < 1. && g.y < 1.) {
    vec4 c = texture2D(tRange, vec2(g.x, g.y * uLight[4].w));
    float h = q.y - SUN_BASE;
    if (c.y > h + .04) {
      if (c.x > h + .5) return 0.;
      float tall = c.w > .01 ? max(c.z / c.w - h, .1) : 1., soft = tall * SUN_SOFT;
      vec2 t = p / ${FINE}.;
      float slot = soft < .36 ? texelFetch(tRange, ivec2(ivec2(floor(t)) - ivec2(uLight[5].zw)) + ivec2(0, int(uLight[4].z)), 0).x : 0.;
      if (slot > .5) sun = stillAt(p, h - .012, slot, ${FINE}., soft);
      else {
        p = planeOf(w + n * .22 * up);
        vec2 o = floor(p / ${COARSE}.) - floor(uLight[5].zw * ${(FINE / COARSE).toFixed(3)});
        sun = stillAt(p, h - .03, o.x + o.y * uLight[6].w, ${COARSE}., soft);
      }
    }
  }
  vec2 k = (p - uLight[6].xy) * ${(1 / CAR_SPAN).toFixed(6)};
  float edge = max(abs(k.x), abs(k.y));
  if (sun > 0. && edge < .49) {
    float d = (uLight[7].x - w.y) * uLight[7].y - .0018, s = 0.;
    k += .5;
    for (int i = 0; i < 5; i++)
      s += texture(tMoving, vec3(k + RING[i] * ${(1.7 / CAR_MAP).toFixed(7)}, d));
    if (s > 0. && s < 5.) {
      for (int i = 5; i < 12; i++)
        s += texture(tMoving, vec3(k + RING[i] * ${(1.7 / CAR_MAP).toFixed(7)}, d));
      s /= 12.;
    }
    else s /= 5.;
    sun *= mix(s, 1., smoothstep(.41, .49, edge));
  }
  return sun;
}
${LAMPLIGHT}
// Heights of the surroundings at four distances (3, 8, 20, 45 m) above a point. Steep surroundings leave little sky.
vec2 onOpen(vec2 p) { return clamp((p - uLight[8].xy) * uLight[8].zw, .002, .998) * uLight[12].zy; }
float skyAbove(vec3 w, vec3 n) {
  vec4 h = max(vec4(0.), textureLod(tOpen, onOpen(w.xz + n.xz * 2.2), 0.) - (w.y + .6 - SUN_BASE)) * vec4(.20, .105, .046, .021);
  float s = max(max(h.x, h.y), max(h.z, h.w)) * .7 + dot(h, vec4(.12));
  return 1. / (1. + s * s * 1.35);
}
// Walls that stand in the way of a mirrored ray hide the sky behind them.
float skyAlong(vec3 w, vec3 r) {
  vec4 a = textureLod(tOpen, onOpen(w.xz + r.xz * 9.), 0.), b = textureLod(tOpen, onOpen(w.xz + r.xz * 26.), 0.);
  float y = w.y - SUN_BASE;
  return smoothstep(1.4, -.8, (a.x * .6 + a.y * .4 - y - r.y * 9.) * .22) * smoothstep(1.4, -.8, (b.y - y - r.y * 26.) * .10);
}
`;

// Air: thicker near the ground and with distance, and it glows where one looks toward the sun.
const AIR = `
vec3 throughAir(vec3 c, vec3 view, vec3 air) {
  float len = length(view), thick = smoothstep(fogNear, fogFar, len);
  vec3 dir = turnToWorld(view) / max(len, 1e-3);
  float low = uLight[10].x;
  if (low > 0.) {
    float y = (cameraPosition.y - uLight[10].y) * uLight[10].z, dy = dir.y * len * uLight[10].z;
    float mean = abs(dy) < .01 ? 1. : (1. - exp(-dy)) / dy;
    thick = 1. - (1. - thick) * exp(-low * len * min(exp(-y) * mean, 6.));
  }
  float to = max(dot(dir, SUN_DIR), 0.), glow = pow(to, uLight[9].w) * mix(1., smoothstep(30., 220., len), uLight[12].w);
  return mix(c, air + uLight[9].rgb * glow, min(thick, uLight[10].w));
}
`;

const { ShaderChunk: C, ShaderLib } = THREE;
const patch = (name, ...pairs) => {
  for (const [a, b] of pairs) {
    if (!C[name].includes(a))
      throw new Error(`light.js: ${name} has changed`);
    C[name] = C[name].replace(a, () => b);
  }
};
C.lights_pars_begin = NAMES + SUNLIGHT + C.lights_pars_begin;
patch('lights_fragment_begin',
  ['IncidentLight directLight;', `IncidentLight directLight;
  #ifdef LIT_AT
    vec3 litPlace = LIT_AT;
  #else
    vec3 litPlace = placeOf(geometryPosition);
  #endif
  vec3 litNormal = turnToWorld(nonPerturbedNormal);
  float sunShare = 1.;`],
  ['getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
    #if UNROLLED_LOOP_INDEX == 0
      sunShare = receiveShadow && dot(geometryNormal, directLight.direction) > 0. ? sunlight(litPlace, litNormal) : 1.;
      directLight.color *= sunShare;
    #endif`]);
C.lights_fragment_end = `
if (LIT_PLACE) {
  float skyShare = skyAbove(litPlace, litNormal);
  #if defined( RE_IndirectDiffuse )
    vec3 skyTint = mix(uLight[11].rgb, vec3(1.), skyShare);
    irradiance *= skyTint;
    if (uLight[12].x > 0.)
      irradiance += lampsAt(litPlace, litNormal);
  #endif
  #if defined( RE_IndirectSpecular )
    vec3 mirrored = turnToWorld(reflect(-geometryViewDir, geometryNormal));
    float skySeen = mix(uLight[11].w, 1., skyAlong(litPlace, mirrored) * sqrt(skyShare));
    radiance *= skySeen;
    #ifdef USE_CLEARCOAT
      clearcoatRadiance *= skySeen;
    #endif
    // Where houses hide the sky, polished things mirror the lit street instead.
    if (uLight[12].x > 0.) {
      vec3 street = lampsAt(litPlace + mirrored * 9., vec3(0., 1., 0.));
      street *= street / (street + .5) * (1. - skySeen) * smoothstep(-.35, .15, mirrored.y) * .16;
      radiance += street;
      #ifdef USE_CLEARCOAT
        clearcoatRadiance += street;
      #endif
    }
  #endif
}
` + C.lights_fragment_end;
C.fog_pars_vertex = '#ifdef USE_FOG\n  varying vec3 vFogView;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n  vFogView = mvPosition.xyz;\n#endif';
// vFogDepth: the name that shaders of others know from three.js.
C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogNear, fogFar;
  varying vec3 vFogView;
  #define vFogDepth length(vFogView)
  ${NAMES}
  ${AIR}
#endif`;
C.fog_fragment = '#ifdef USE_FOG\n  gl_FragColor.rgb = throughAir(gl_FragColor.rgb, vFogView, fogColor);\n#endif';
// Signs hold paint colours; SIGN makes their lamps out of them: deeper colour and more light than paper has. See kindle() in lamps.js.
const PAINT = 'vec3 outgoingLight = reflectedLight.indirectDiffuse;';
if (!ShaderLib.basic.fragmentShader.includes(PAINT))
  throw new Error('light.js: the basic material has changed');
ShaderLib.basic.fragmentShader = ShaderLib.basic.fragmentShader.replace(PAINT, `${PAINT}
  #ifdef SIGN
    // At the rim of a sign thinner than a pixel the colour runs on past its end and below zero.
    outgoingLight = pow(max(outgoingLight, vec3(0.)), vec3(1.6)) * SIGN;
  #endif`);
const maps = {
  tStill: { value: still.depthTexture }, tMoving: { value: moving.depthTexture },
  tRange: { value: range.texture }, tOpen: { value: open.texture },
};
for (const s of Object.values(ShaderLib)) {
  if (s.uniforms.fogColor || s.uniforms.directionalLights)
    s.uniforms.uLight = { value: shared };
  if (s.uniforms.directionalLights)
    Object.assign(s.uniforms, maps);
}

// Materials of others that bring their own shader and take part in the fog.
THREE.UniformsLib.fog.uLight = { value: shared };

// For passes over the finished picture that ask where the sun shines in the air; sunInAir() reads the coarse tiles once.
export const SUN = { uLight: { value: shared }, tStill: maps.tStill, tOpen: maps.tOpen };
export const SUN_IN_AIR = `
${NAMES}
uniform highp sampler2DShadow tStill;
float sunInAir(vec3 w) {
  float h = w.y - uLight[1].z;
  vec2 p = vec2(w.x, -w.z) - h * uLight[1].xy, g = (p - uLight[3].xy) * uLight[3].zw;
  if (g.x < 0. || g.y < 0. || g.x > 1. || g.y > 1.) return 1.;
  vec2 o = floor(p / ${COARSE}.) - floor(uLight[5].zw * ${(FINE / COARSE).toFixed(3)});
  float slot = o.x + o.y * uLight[6].w;
  vec2 cell = vec2(mod(slot, ${COLUMNS}.), floor(slot / ${COLUMNS}.));
  vec2 at = (cell + (fract(p / ${COARSE}.) * ${TILE - 2 * BORDER}. + ${BORDER}.) / ${TILE}.) * uLight[5].xy;
  return texture(tStill, vec3(at, (uLight[4].x - h) * uLight[4].y));
}`;

const flipped = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const place = { above: { value: 0 }, view: { value: new THREE.Vector4() }, grid: { value: new THREE.Vector2() } };
// The last row of every instance matrix carries the tile: its corner in plane coordinates, slot and size.
const PUT = `
vec3 world = mat3(instanceMatrix) * transformed + instanceMatrix[3].xyz;
vec4 mvPosition = vec4(world, 1.);
vec4 tile = vec4(instanceMatrix[0].w, instanceMatrix[1].w, instanceMatrix[2].w, instanceMatrix[3].w);
vec2 plane = vec2(world.x, -world.z) - (world.y - uLight[1].z) * uLight[1].xy;
float margin = tile.w * ${(BORDER / (TILE - 2 * BORDER)).toFixed(6)};
vTile = (plane - tile.xy + margin) / (tile.w + 2. * margin);
vec2 spot = (vec2(mod(tile.z, ${COLUMNS}.), floor(tile.z / ${COLUMNS}.)) + vTile) * grid;
if (above > .5) {
  spot = (world.xz - view.xy) * view.zw;
  vTile = spot;
}
vLeaf = plane;
gl_Position = vec4(spot * 2. - 1., clamp((uLight[4].x - world.y + uLight[1].z) * uLight[4].y, 0., .9999) * 2. - 1., 1.);`;

function bakeMaterial(src, side, leafy) {
  const custom = src.isMeshDepthMaterial && src, holes = src.alphaTest > 0 ? { map: src.map, alphaMap: src.alphaMap } : {};
  const m = new THREE.MeshDepthMaterial({ ...holes, alphaTest: src.alphaTest, side: flipped[side] });
  m.onBeforeCompile = (s, r) => {
    if (custom)
      custom.onBeforeCompile(s, r);
    Object.assign(s.uniforms, place, { uLight: { value: shared } });
    const names = '#include <common>\nuniform float above;varying vec2 vTile, vLeaf;';
    s.vertexShader = s.vertexShader.replace('#include <common>', `${names}uniform vec4 uLight[${N}], view;uniform vec2 grid;`)
      .replace('#include <project_vertex>', PUT);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', names).replace('void main() {', `void main() {
    if (vTile.x < 0. || vTile.y < 0. || vTile.x > 1. || vTile.y > 1.) discard;
    ${leafy ? `vec2 leafAt = vLeaf * 3.1, leafCell = floor(leafAt), leafOff = fract(leafAt) - .5;
    float leafGap = fract(sin(dot(leafCell, vec2(12.9898, 78.233))) * 43758.5453);
    if (above > .5 ? leafGap < .5 : length(leafOff) < (leafGap - .52) * .9) discard;` : ''}`);
  };
  m.customProgramCacheKey = () => 'bake' + leafy + (custom ? custom.customProgramCacheKey() : '');
  return m;
}

const READ = `
varying vec2 v;
uniform highp sampler2D tRaw, tSlots;
uniform vec4 uLight[${N}];
uniform float columns;
float raw(float slot, vec2 f) {
  vec2 cell = vec2(mod(slot, ${COLUMNS}.), floor(slot / ${COLUMNS}.));
  return texelFetch(tRaw, ivec2(cell * ${TILE}. + ${BORDER}. + f * ${TILE - 2 * BORDER}.), 0).x;
}`;
// One square metre of the plane: lowest and highest caster, and the sum of heights with its share for a mean.
const GATHER = `${READ}
void main() {
  vec2 cell = floor(gl_FragCoord.xy), p = uLight[3].xy + cell;
  float slot = texelFetch(tSlots, ivec2(cell / ${FINE}.), 0).x, low = 1e4, high = 0., sum = 0., n = 0.;
  bool fine = slot > .5;
  float size = fine ? ${FINE}. : ${COARSE}.;
  int steps = fine ? 16 : 5;
  if (!fine) slot = floor(cell.x / ${COARSE}.) + floor(cell.y / ${COARSE}.) * columns;
  vec2 start = mod(cell, size);
  for (int y = 0; y < steps; y++)
    for (int x = 0; x < steps; x++) {
      float d = raw(slot, (start + (vec2(x, y) + .5) / float(steps)) / size), h = d > .9998 ? 0. : uLight[4].x - d / uLight[4].y;
      low = min(low, h);
      high = max(high, h);
      if (h > 0.) {
        sum += h;
        n++;
      }
    }
  gl_FragColor = vec4(low, high, sum / float(steps * steps), n / float(steps * steps));
}`;
const SPREAD = `
varying vec2 v;
uniform highp sampler2D tMap, tSlots;
uniform float rows;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  if (gl_FragCoord.y > rows) {
    gl_FragColor = vec4(texelFetch(tSlots, c - ivec2(0, int(rows)), 0).x, 0., 0., 0.);
    return;
  }
  vec4 o = vec4(1e4, 0., 0., 0.);
  for (int y = -2; y <= 2; y++)
    for (int x = -2; x <= 2; x++) {
      vec4 s = texelFetch(tMap, clamp(c + ivec2(x, y), ivec2(0), ivec2(textureSize(tMap, 0)) - 1), 0);
      float w = float((3 - abs(x)) * (3 - abs(y)));
      o = vec4(min(o.x, s.x), max(o.y, s.y), o.z + s.z * w, o.w + s.w * w);
    }
  gl_FragColor = o;
}`;
// Mean height of what stands on four rings around a place.
const RINGS = `
varying vec2 v;
uniform highp sampler2D tRaw;
uniform vec4 uLight[${N}];
uniform vec2 metres;
float height(vec2 u) {
  float d = texture2D(tRaw, u).x;
  return d > .9998 ? 0. : uLight[4].x - d / uLight[4].y;
}
void main() {
  vec4 sum = vec4(0.);
  for (int i = 0; i < 24; i++) {
    float a = float(i) * .2618;
    vec2 d = vec2(cos(a), sin(a)) / metres;
    for (int k = 0; k < 3; k++) {
      float f = .72 + float(k) * .28;
      sum += vec4(height(v + d * 3. * f), height(v + d * 8. * f), height(v + d * 20. * f), height(v + d * 45. * f));
    }
  }
  gl_FragColor = sum / 72.;
}`;

// A pool of light on the ground around every lamp; alpha collects the height of the lamps, weighted by their light.
const POOL_VERTEX = `
uniform vec4 uLight[${N}];
attribute vec3 at, glow;
attribute float high;
varying vec2 vOff;
varying vec3 vGlow;
varying vec2 vHigh;
void main() {
  float reach = clamp(sqrt(max(glow.r, max(glow.g, glow.b)) / .008), 7., 48.);
  vOff = position.xy * reach;
  vGlow = glow;
  vHigh = vec2(max(high, 1.5), at.y - uLight[1].z);
  gl_Position = vec4((at.xz + vOff - uLight[8].xy) * uLight[8].zw * 2. - 1., 0., 1.);
}`;
const POOL = `
varying vec2 vOff;
varying vec3 vGlow;
varying vec2 vHigh;
void main() {
  float r = dot(vOff, vOff) + vHigh.x * vHigh.x, reach = clamp(sqrt(max(vGlow.r, max(vGlow.g, vGlow.b)) / .008), 7., 48.);
  vec3 e = vGlow * vHigh.x / (r * sqrt(r)) * smoothstep(1., .5, length(vOff) / reach);
  gl_FragColor = vec4(e, dot(e, vec3(.2126, .7152, .0722)) * vHigh.y);
}`;

const quad = new FullScreenQuad();
const u = v => ({ value: v });
const PLAIN = {
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  depthTest: false, depthWrite: false, blending: THREE.NoBlending,
};
const screenPass = (fragmentShader, uniforms) =>
  new THREE.ShaderMaterial({ ...PLAIN, fragmentShader, uniforms: { uLight: u(shared), ...uniforms } });
const gather = screenPass(GATHER, { tRaw: u(still.depthTexture), tSlots: u(null), columns: u(1) });
const spread = screenPass(SPREAD, { tMap: u(null), tSlots: u(null), rows: u(0) });
const rings = screenPass(RINGS, { tRaw: u(null), metres: u(new THREE.Vector2()) });

function run(renderer, material, to) {
  quad.material = material;
  renderer.setRenderTarget(to);
  quad.render(renderer);
}

// A depth map needs no colour; without it the graphics card neither keeps nor writes one.
function dropColour(renderer, t) {
  renderer.initRenderTarget(t);
  const gl = renderer.getContext(), p = renderer.properties;
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, p.get(t).__webglFramebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
  gl.deleteTexture(p.get(t.texture).__webglTexture);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null);
}

// Depth values of a shadow map as plain numbers, for the passes that read them.
function plainly(renderer, texture, read) {
  const gl = renderer.getContext(), t = renderer.properties.get(texture).__webglTexture, to = (mode, filter) => {
    renderer.state.activeTexture(gl.TEXTURE0);
    renderer.state.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, mode);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  };
  to(gl.NONE, gl.NEAREST);
  read();
  to(gl.COMPARE_REF_TO_TEXTURE, gl.LINEAR);
}

// To be called once before the first picture, so that the shared textures exist even where no sun shines.
export function prepare(renderer) {
  for (const t of [still, moving, range, open])
    renderer.initRenderTarget(t);
}

// One material for single things and one for many copies: a change between the two costs more time than the drawing.
const oneDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), manyDepth = oneDepth.clone();
const depthOf = o => o.customDepthMaterial || (o.isInstancedMesh ? manyDepth : oneDepth);
// The same thing in another scene with another material, on whatever layer it lies.
const LAYER = new THREE.Layers();
const PROXY = { children: [], layers: LAYER, customDepthMaterial: undefined, frustumCulled: false };
const double = (o, material) => Object.assign(Object.create(o), PROXY, { material });
// Things that put their copies in their own shader are drawn as they are, once per view: [x, y, size in the target, rows of the projection].
function drawViews(renderer, list, target, views) {
  const stage = new THREE.Scene(), eye = new THREE.Camera(), auto = renderer.autoClear;
  stage.matrixWorldAutoUpdate = false;
  stage.children = list.map(o => double(o, o.customDepthMaterial));
  renderer.autoClear = false;
  for (const [x, y, size, rows] of views) {
    eye.projectionMatrix.set(...rows, 0, 0, 0, 1);
    target.viewport.set(x, y, size, size);
    renderer.setRenderTarget(target);
    renderer.render(stage, eye);
  }
  target.viewport.set(0, 0, target.width, target.height);
  renderer.autoClear = auto;
}
const corner = new THREE.Vector3(), each = new THREE.Matrix4();
// Calls f(elements of the world matrix, x0, x1, y0, y1) with the borders in plane coordinates for every copy of a shape.
function copies(geometry, at, slope, base, f) {
  if (!geometry.boundingBox)
    geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  for (let i = 0; i < at.length; i += 16) {
    each.fromArray(at, i);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let k = 0; k < 8; k++) {
      corner.set(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z).applyMatrix4(each);
      const h = corner.y - base, x = corner.x - h * slope[0], y = -corner.z - h * slope[1];
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    f(each, x0, x1, y0, y1);
  }
}

export class Light {
  // look: see looks.js; haze: from sky.js; sunDir points to the sun.
  // movers: meshes that are not in the baked picture, but may throw a shadow.
  constructor({ scene, tr, sunDir, look, haze, low, movers }) {
    Object.assign(this, { scene, tr, sunDir, look, haze, low, movers: movers.filter(o => o.castShadow) });
    // Strength of the light shafts in the air; fast graphics have none.
    this.shafts = low ? 0 : look.shafts;
    this.stage = new THREE.Scene();
    this.stage.matrixWorldAutoUpdate = false;
    this.eye = new THREE.Camera();
    this.eye.matrixWorldAutoUpdate = false;
    this.bodies = new Map();
  }
  // things: [{ o: mesh, at: world matrices of its copies }], everything that stands still.
  bake(renderer, things) {
    const { tr, sunDir: D, low } = this;
    this.renderer = renderer;
    if (this.look.lamps)
      kindle(things, this.look);
    const slope = [D.x / D.y, -D.z / D.y], base = Math.min(...tr.Y) - 4, top = Math.max(...tr.Y) - base + 110;
    const x = [], y = [], fine = new Map();
    for (let i = 0; i < tr.N; i++) {
      x.push(tr.X[i] - (tr.Y[i] - base) * slope[0]);
      y.push(-tr.Z[i] - (tr.Y[i] - base) * slope[1]);
    }
    // Walls 40 m high beside the road still lie inside; their plane coordinates run away from the sun.
    const far = 140, lean = s => [Math.max(0, 40 * s), Math.max(0, -40 * s)];
    const [ax, bx] = lean(slope[0]), [ay, by] = lean(slope[1]), down = v => Math.floor(v / COARSE);
    const X0 = down(Math.min(...x) - far - ax), Y0 = down(Math.min(...y) - far - ay);
    const nx = down(Math.max(...x) + far + bx) - X0 + 1, ny = down(Math.max(...y) + far + by) - Y0 + 1;
    const ratio = COARSE / FINE, fx = X0 * ratio, fy = Y0 * ratio;
    let slots = nx * ny;
    if (!low)
      for (let i = 0; i < tr.N; i++)
        for (let a = -1; a <= 1; a += .25)
          for (let b = -1; b <= 1; b += .25)
            if (a * a + b * b <= 1) {
              const k = `${Math.floor((x[i] + a * NEAR_ROAD) / FINE)},${Math.floor((y[i] + b * NEAR_ROAD) / FINE)}`;
              if (!fine.has(k))
                fine.set(k, slots++);
            }
    const rows = Math.ceil(slots / COLUMNS), W = nx * COARSE, H = ny * COARSE, table = new Float32Array(nx * ratio * ny * ratio);
    for (const [k, s] of fine) {
      const [i, j] = k.split(',').map(Number);
      table[(j - fy) * nx * ratio + i - fx] = s;
    }
    const ox = Math.min(...tr.X) - 120, oz = Math.min(...tr.Z) - 120;
    const size = Math.max(...tr.X) + 120 - ox, deep = Math.max(...tr.Z) + 120 - oz;
    set(0, 1, 0, 0, 0);
    set(1, ...slope, base, 0);
    set(2, D.x, D.y, D.z, SUN_SPREAD / D.y);
    set(3, X0 * COARSE, Y0 * COARSE, 1 / W, 1 / H);
    set(4, top, 1 / top, H, H / (H + ny * ratio));
    set(5, 1 / COLUMNS, 1 / rows, fx, fy);
    set(6, 1e6, 1e6, 0, nx);
    set(7, 0, 0, low ? 1 : 0, 0);
    set(8, ox, oz, 1 / size, 1 / deep);
    this.setLook();

    const stage = new THREE.Scene(), eye = new THREE.Camera(), kinds = new Map(), made = [], casters = things.filter(t => t.o.castShadow);
    const alone = ({ o, at }) => !at || o.customDepthMaterial && !o.customDepthMaterial.isMeshDepthMaterial;
    const own = casters.filter(t => alone(t) && t.o.customDepthMaterial).map(t => t.o);
    for (const { o, at: places } of casters.filter(t => !alone(t))) {
      const src = [o.customDepthMaterial || o.material].flat()[0], leafy = !!o.customDepthMaterial, first = [], more = [];
      let mirrored = false;
      copies(o.geometry, places, slope, base, (m, x0, x1, y0, y1) => {
        mirrored ||= m.determinant() < 0;
        const at = (tx, ty, slot, s) => {
          const e = m.elements;
          return [e[0], e[1], e[2], tx, e[4], e[5], e[6], ty, e[8], e[9], e[10], slot, e[12], e[13], e[14], s];
        };
        const list = [];
        for (let i = Math.max(X0, down(x0)); i <= Math.min(X0 + nx - 1, down(x1)); i++)
          for (let j = Math.max(Y0, down(y0)); j <= Math.min(Y0 + ny - 1, down(y1)); j++)
            list.push(at(i * COARSE, j * COARSE, i - X0 + (j - Y0) * nx, COARSE));
        for (let i = Math.floor((x0 - 1) / FINE); fine.size && i <= Math.floor((x1 + 1) / FINE); i++)
          for (let j = Math.floor((y0 - 1) / FINE); j <= Math.floor((y1 + 1) / FINE); j++) {
            const s = fine.get(`${i},${j}`);
            if (s)
              list.push(at(i * FINE, j * FINE, s, FINE));
          }
        if (list.length) {
          first.push(list[0]);
          for (let i = 1; i < list.length; i++)
            more.push(list[i]);
        }
      });
      if (!first.length)
        continue;
      const side = mirrored ? THREE.DoubleSide : [o.material].flat()[0].side;
      const key = [src.alphaTest > 0 && src.map?.uuid + src.alphaMap?.uuid + src.alphaTest, side, leafy].join();
      if (!kinds.has(key))
        kinds.set(key, bakeMaterial(src, side, leafy));
      const p = new THREE.InstancedMesh(o.geometry, kinds.get(key), 0);
      p.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array([...first, ...more].flat()), 16);
      p.count = first.length + more.length;
      p.frustumCulled = false;
      made.push([p, first.length]);
      stage.add(p);
    }
    renderer.setRenderTarget(null);
    still.setSize(COLUMNS * TILE, rows * TILE);
    dropColour(renderer, still);
    place.grid.value.set(1 / COLUMNS, 1 / rows);
    place.above.value = 0;
    renderer.setRenderTarget(still);
    renderer.render(stage, eye);
    const fall = [0, -2 / top, 0, 2 * (top + base) / top - 1];
    if (own.length) {
      const [kx, ky] = slope, view = (x, y, slot, s) => {
        const edge = s * BORDER / (TILE - 2 * BORDER), k = 2 / (s + 2 * edge);
        const flat = [k, -kx * k, 0, (base * kx - x + edge) * k - 1, 0, -ky * k, -k, (base * ky - y + edge) * k - 1];
        return [slot % COLUMNS * TILE, Math.floor(slot / COLUMNS) * TILE, TILE, [...flat, ...fall]];
      };
      const coarse = Array.from({ length: nx * ny }, (_, i) => view((X0 + i % nx) * COARSE, (Y0 + Math.floor(i / nx)) * COARSE, i, COARSE));
      drawViews(renderer, own, still, [...coarse, ...[...fine].map(([k, slot]) => view(...k.split(',').map(v => v * FINE), slot, FINE))]);
    }
    const lamps = this.look.lamps && lampsOf(things, (x, z) => this.street(x, z), this.look);
    this.fromAbove(renderer, stage, eye, made, own, [ox, oz, size, deep, fall], lamps);
    // What only throws a shadow has done its work.
    for (const o of own)
      if (!o.material.colorWrite && !o.material.depthWrite)
        o.visible = false;

    const slotMap = new THREE.DataTexture(table, nx * ratio, ny * ratio, THREE.RedFormat, THREE.FloatType);
    slotMap.needsUpdate = true;
    const plain = { ...HALF, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    const raw = new THREE.WebGLRenderTarget(W, H, plain);
    range.setSize(W, H + ny * ratio);
    gather.uniforms.columns.value = nx;
    gather.uniforms.tSlots.value = spread.uniforms.tSlots.value = slotMap;
    spread.uniforms.tMap.value = raw.texture;
    spread.uniforms.rows.value = H;
    plainly(renderer, still.depthTexture, () => run(renderer, gather, raw));
    run(renderer, spread, range);
    renderer.setRenderTarget(null);
    raw.dispose();
    slotMap.dispose();
    for (const [p] of made)
      p.dispose();
    for (const m of kinds.values())
      m.dispose();
    if (!low) {
      moving.setSize(CAR_MAP, CAR_MAP);
      dropColour(renderer, moving);
    }
    this.base = base;
    this.slope = slope;
    this.scene.matrixWorldAutoUpdate = false;
  }
  fromAbove(renderer, stage, eye, made, own, [ox, oz, size, deep, down], lamps) {
    const depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedShortType);
    const top = new THREE.WebGLRenderTarget(OPEN_MAP * 2, OPEN_MAP * 2, { ...SMALL, depthTexture });
    place.above.value = 1;
    place.view.value.set(ox, oz, 1 / size, 1 / deep);
    for (const [p, n] of made)
      p.count = n;
    renderer.setRenderTarget(top);
    renderer.render(stage, eye);
    if (own.length) {
      const flat = [2 / size, 0, 0, -2 * ox / size - 1, 0, 0, 2 / deep, -2 * oz / deep - 1];
      drawViews(renderer, own, top, [[0, 0, top.width, [...flat, ...down]]]);
    }
    if (lamps) {
      open.setSize(LAMP_MAP, OPEN_MAP + LAMP_MAP);
      open.viewport.set(0, 0, OPEN_MAP, OPEN_MAP);
      set(12, 1, OPEN_MAP / (OPEN_MAP + LAMP_MAP), OPEN_MAP / (OPEN_MAP + LAMP_MAP), this.shafts);
    }
    else {
      open.setSize(OPEN_MAP, OPEN_MAP);
      set(12, 0, 1, 1, this.shafts);
    }
    rings.uniforms.tRaw.value = top.depthTexture;
    rings.uniforms.metres.value.set(size, deep);
    run(renderer, rings, open);
    if (lamps?.length) {
      open.viewport.set(0, OPEN_MAP, LAMP_MAP, LAMP_MAP);
      this.pools(renderer, lamps);
    }
    open.viewport.set(0, 0, open.width, open.height);
    renderer.setRenderTarget(null);
    top.dispose();
  }
  // Height of the road next to a place.
  street(x, z) {
    const { X, Y, Z, N } = this.tr;
    let best = 1e9, k = 0;
    for (let i = 0; i < N; i += 4) {
      const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2;
      if (d < best) {
        best = d;
        k = i;
      }
    }
    return Y[k];
  }
  pools(renderer, lamps) {
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(lamps, 7), q = new THREE.PlaneGeometry(2, 2);
    g.index = q.index;
    g.attributes = q.attributes;
    g.setAttribute('at', new THREE.InterleavedBufferAttribute(b, 3, 0));
    g.setAttribute('glow', new THREE.InterleavedBufferAttribute(b, 3, 3));
    g.setAttribute('high', new THREE.InterleavedBufferAttribute(b, 1, 6));
    g.instanceCount = lamps.length / 7;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uLight: u(shared) }, vertexShader: POOL_VERTEX, fragmentShader: POOL,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      transparent: true, depthTest: false, depthWrite: false,
    }));
    m.frustumCulled = false;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(open);
    renderer.render(m, new THREE.Camera());
    renderer.autoClear = auto;
    g.dispose();
    m.material.dispose();
  }
  setLook() {
    const { bounce, mist: { thick, ground, tall } } = this.look, { glow, narrow } = this.haze;
    set(9, ...glow, narrow);
    set(10, thick, ground, 1 / tall, 1);
    set(11, ...bounce, .22);
  }
  // What a car throws its shadow with: one simple shape, or the meshes that its model keeps for this and that no picture shows.
  bodiesOf(car) {
    const shape = shapeOf(car), list = [];
    if (shape)
      return [Object.assign(new THREE.Mesh(shape, oneDepth), { matrixWorld: car.matrixWorld })];
    car.traverse(o => {
      if (!o.isMesh || !o.castShadow)
        return;
      list.push(double(o, depthOf(o)));
      if (!o.material.colorWrite && !o.material.depthWrite)
        o.layers.disableAll();
    });
    return list;
  }
  // Before every picture: places of all things, then the shadows of those that move. cars: groups.
  frame(renderer, camera, cars) {
    this.scene.updateMatrixWorld();
    if (this.low)
      return;
    const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, list = [];
    const x = e[12] - e[8] / l * 26, z = e[14] - e[10] / l * 26, y = e[13] - 1.5;
    for (const g of cars) {
      if (!this.bodies.has(g))
        this.bodies.set(g, this.bodiesOf(g));
      const p = g.matrixWorld.elements;
      if (g.visible && Math.hypot(p[12] - x, p[14] - z) < CAR_SPAN * .8)
        list.push(...this.bodies.get(g));
    }
    for (const o of this.movers) {
      const p = o.matrixWorld.elements, many = o.isInstancedMesh || o.geometry.isInstancedBufferGeometry;
      if (!many && Math.hypot(p[12] - x, p[14] - z) > CAR_SPAN)
        continue;
      let shown = o;
      while (shown && shown.visible)
        shown = shown.parent;
      if (!shown)
        list.push(this.bodies.get(o) || this.bodies.set(o, double(o, depthOf(o))).get(o));
    }
    this.stage.children = list;
    const { base, slope: [kx, ky] } = this, texel = CAR_SPAN / CAR_MAP, H = CAR_SPAN / 2, up = 14, range = 26;
    const cx = Math.round((x - (y - base) * kx) / texel) * texel, cy = Math.round((-z - (y - base) * ky) / texel) * texel;
    const flat = [1 / H, -kx / H, 0, (base * kx - cx) / H, 0, -ky / H, -1 / H, (base * ky - cy) / H];
    this.eye.projectionMatrix.set(...flat, 0, -2 / range, 0, 2 * (y + up) / range - 1, 0, 0, 0, 1);
    this.eye.projectionMatrixInverse.copy(this.eye.projectionMatrix).invert();
    shared[24] = cx;
    shared[25] = cy;
    set(7, y + up, 1 / range, 0, 0);
    renderer.setRenderTarget(moving);
    renderer.render(this.stage, this.eye);
    renderer.setRenderTarget(null);
  }
  // Gives the memory back; the garage knows no sun.
  dispose() {
    neutral();
    for (const t of [still, moving, range, open])
      t.setSize(4, 4);
    prepare(this.renderer);
  }
}
