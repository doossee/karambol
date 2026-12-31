import * as THREE from 'three';
import { LAMPS, SUNNY } from './fxlight.js';
import { CORNER, SEE, view } from './fxpass.js';

// Clips of the flip-book (art/smoke.py): the first tile and how many follow. GLOW has no tile: it is a soft round light.
const GRID = 8;
export const PUFF = [0, 28], BLAST = [32, 20], GRIT = [60, 4], GLOW = [-1, 1];
const FLOATS = 16;
const SLOTS = 256;

const vertexShader = `
attribute vec4 spot, look, paint, axis;
uniform vec3 sunDir, sunCol, upCol, sideCol, downCol, hazeCol;
uniform vec2 fogAt, near;
uniform float mist, open, bright;
uniform vec4 lampAt[${LAMPS}];
uniform vec3 lampCol[${LAMPS}];
varying vec4 tiles, mood, far;
varying vec3 right, left, top, bottom, rear, front;
varying float cut, above;
${CORNER}
${SUNNY}
vec3 ambient(vec3 d) {
  return d.y > 0. ? mix(sideCol, upCol, d.y) : mix(sideCol, downCol, -d.y);
}
vec2 tile(float n, vec2 p) {
  return (vec2(mod(n, ${GRID}.), ${GRID - 1}. - floor(n / ${GRID}.)) + p) / ${GRID}.;
}
void main() {
  mat3 V = mat3(viewMatrix);
  vec3 c = (viewMatrix * vec4(spot.xyz, 1.)).xyz;
  vec2 ax = vec2(cos(look.z), sin(look.z)), ay = vec2(-ax.y, ax.x);
  float size = spot.w, stretch = 1.;
  // A long card lies along its axis as the eye sees it.
  if (axis.w > 1.) {
    vec3 a = V * axis.xyz;
    vec2 p = a.xy - c.xy * a.z / min(c.z, -.1);
    float l = length(p);
    ay = l > .001 ? p / l : vec2(0., 1.);
    ax = vec2(ay.y, -ay.x);
    stretch = mix(1., axis.w, min(1., l));
  }
  vec2 off = (ax * position.x + ay * position.y * stretch) * size;
  vec3 v = c + vec3(off, 0.);
  float z = -v.z;
  gl_Position = projectionMatrix * vec4(v, 1.);
  // Height over the road in half sizes. A long card has no foot: its axis is a direction.
  above = axis.w > 1. ? 9. : (spot.y + (vec3(off, 0.) * V).y - axis.x) / size;
  // Large cards go sooner: nobody is to drive blind through a cloud.
  float strength = look.y * clamp((z - near.x - size * .8) / (near.y - near.x + size * 1.6), 0., 1.);
  // Smoke and dust stay thin before the car, over the piece of road where its driver looks.
  if (look.w <= 0. && look.x >= 0.)
    strength *= mix(open, 1., max(smoothstep(1., 6., abs(c.x) - size * .4), 1. - smoothstep(8., 15., z)));
  if (strength < .01)
    gl_Position = vec4(2., 2., 2., 1.);
  float fog = max(smoothstep(fogAt.x, fogAt.y, z), 1. - exp(-z * .0012 * mist)), dim = corner(gl_Position);
  cut = paint.w;
  mood = vec4(0., strength, z, look.w);
  far = vec4(hazeCol * fog * dim, clamp(size * .55, .10, look.x < 0. ? 3. : .9));
  if (look.x < 0.) {
    tiles = vec4(-1., 0., position.xy);
    right = paint.rgb * bright * (1. - fog) * dim;
    left = top = bottom = rear = front = vec3(0.);
    return;
  }
  float n = floor(look.x);
  vec2 p = position.xy * .5 + .5;
  tiles = vec4(tile(n, p), tile(n + 1., p));
  mood.x = look.x - n;
  // The flip-book holds how much a dense cloud hides. A thinner one keeps its core but loses its edges: so strength counts as thickness.
  mood.y = -log(1. - .985 * min(strength, 1.)) / 4.2;
  // Light from the sun and from all around, split over the six sides of the card. The sun is squared so that the parts add up to one.
  vec3 sun = V * sunDir, l = vec3(dot(sun.xy, ax), dot(sun.xy, ay), sun.z), plus = max(l, 0.), minus = max(-l, 0.);
  plus *= plus;
  minus *= minus;
  vec3 w = spot.xyz + vec3(off * .6, 0.) * V;
  w.y = max(w.y, spot.y);
  // Smoke throws most light onwards: against the sun it shines.
  float glare = 1. + 2.6 * pow(max(dot(normalize(c), sun), 0.), 5.);
  vec3 s = sunCol * sunny(w), extra = street(w) * .5;
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 d = lampAt[i].xyz - spot.xyz;
    float q = dot(d, d) / (lampAt[i].w * lampAt[i].w);
    if (q < 1.)
      extra += lampCol[i] * (1. - q) * (1. - q) / (1. + 9. * q);
  }
  vec3 wx = vec3(ax, 0.) * V, wy = vec3(ay, 0.) * V, wz = vec3(0., 0., 1.) * V, k = paint.rgb * (1. - fog) * dim;
  right = k * (s * plus.x + ambient(wx) * .24 + extra * .17);
  left = k * (s * minus.x + ambient(-wx) * .24 + extra * .17);
  top = k * (s * plus.y + ambient(wy) * .24 + extra * .17);
  bottom = k * (s * minus.y + ambient(-wy) * .24 + extra * .17);
  front = k * (s * plus.z + ambient(wz) * .24 + extra * .2);
  rear = k * (s * minus.z * glare + ambient(-wz) * .24 + extra * .2);
}`;

const fragmentShader = `
uniform sampler2D tA, tB;
varying vec4 tiles, mood, far;
varying vec3 right, left, top, bottom, rear, front;
varying float cut, above;
uniform float bright;
${SEE}
void main() {
  // Depth alone cuts a hard line where the eye looks flat over the road, so what is born on it also fades to its foot.
  float free = behind(mood.z) / far.w, room = clamp(soft > .5 ? min(free, above * 2.6) : above * 1.4, 0., 1.);
  if (tiles.x < 0.) {
    float r = min(1., dot(tiles.zw, tiles.zw)), g = 1. - r;
    gl_FragColor = vec4(right * mood.y * clamp(soft > .5 ? free + .5 : above * 1.4, 0., 1.) * g * g / (1. + r * 14.), 0.);
    return;
  }
  // a: lit from the right, from above, from the left. b: from below, how much it hides, from behind (in fire: how hot it is).
  vec3 a = mix(texture2D(tA, tiles.xy).rgb, texture2D(tA, tiles.zw).rgb, mood.x);
  vec3 b = mix(texture2D(tB, tiles.xy).rgb, texture2D(tB, tiles.zw).rgb, mood.x);
  bool fire = mood.w > 0.;
  // The clouds of the flip-book are flat at the walls of the box they were drawn in, so each thins out before it gets there.
  float out1 = length(fract(tiles.xy * ${GRID}.) * 2. - 1.);
  room *= fire ? smoothstep(1.1, .85, out1) : 1.15 * smoothstep(1., .5, out1);
  float al = 1. - pow(1. - .985 * clamp((b.g - cut) / (1. - cut), 0., 1.), mood.y * room), all4 = (a.r + a.g + a.b + b.r) * .25;
  vec3 c = right * a.r + top * a.g + left * a.b + bottom * b.r + rear * (fire ? all4 : b.b) + front * (.34 + .72 * all4) + far.rgb;
  if (fire) {
    // From a dark red over orange to nearly white: on the film red burns out first, so the other two colours have to tell how hot it is.
    // At night the eye is wide open: the same fire would burn out to a pale cream, so it is weaker there, its cooler parts less so.
    float h = b.b * mood.w, h3 = h * h * h;
    c += vec3(1., .12 + .68 * h3 * h3, .012 + .39 * h3 * h3 * h3) * pow(h, 1.7 + bright) * 10. * bright * bright;
  }
  gl_FragColor = vec4(c * al, al);
}`;

// Card kinds are plain constants. size: half the width at birth and at the end, m. drag: how fast it takes the speed of the wind, 1/s.
// rise: m/s^2. show, fade: shares of its life in which it appears and from which it goes. hot: how strongly its fire glows.
// foot: born on the road, so it fades towards that height; add() takes the height of the road for the others.
const DEFAULTS = { clip: PUFF, life: 1, size: [.5, 1.5], tint: [.8, .8, .8], alpha: .4, drag: 2, rise: 0, spin: .5, show: .07, fade: .35,
  hot: 0, long: 1, cut: 0, from: 0, to: 1, foot: false };
export const card = o => ({ ...DEFAULTS, ...o });
// Round lights of one frame have places of their own behind the ring, or a few flames would push all smoke out of it within a second.
const ONCE = card({ clip: GLOW, alpha: 1, show: 0, fade: 1 });
const GLOWS = 160;
// So many screens full of smoke are enough for any picture.
const FULL = 32;

// Puts the cards that were drawn small over the picture. Of the four small pixels around a place those count most that lie as far
// away as the place itself, or smoke would leak over the outlines of the cars before it.
const veilShader = `
uniform sampler2D tSmoke;
uniform vec2 small, whole;
${SEE}
void main() {
  vec2 at = gl_FragCoord.xy * texel * small - .5, b = floor(at), f = at - b;
  float here = depthHere(), all4 = 0.;
  vec4 sum = vec4(0.);
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1), p = clamp(b + o + .5, vec2(.5), small - .5), g = mix(1. - f, f, o);
    float off = (depthAt(p / small) - here) / here, w = (g.x * g.y + .001) / (.004 + off * off);
    sum += texture2D(tSmoke, p / whole) * w;
    all4 += w;
  }
  gl_FragColor = sum / all4;
}`;

// An octagon around the unit circle: nothing in the flip-book reaches into the corners of its tile.
const T8 = Math.SQRT2 - 1;
const CORNERS = [[1, T8], [T8, 1], [-T8, 1], [-1, T8], [-1, -T8], [-T8, -1], [T8, -1], [1, -T8]];
const FACES = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7];

const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 't', 'life', 'small', 'big', 'turn', 'spin', 'r', 'g', 'b', 'alpha', 'ax', 'ay', 'az',
  'long', 'tile'];

// All smoke, dust, spray, fire and glow of a race in one draw call: cards in a ring, moved here and sorted from far to near for every camera.
export class Cards {
  constructor(n, light, textures) {
    const all = n + GLOWS;
    this.n = n;
    this.next = 0;
    this.last = 0;
    this.top = 0;
    this.glows = 0;
    this.kind = new Array(all).fill(null);
    for (const f of FIELDS)
      this[f] = new Float32Array(all);
    this.wind = { x: 0, z: 0 };
    // Goes below 1 when the ring fills up or the picture is full of smoke: whoever makes long streams of cards then makes fewer.
    this.room = 1;
    this.slot = new Uint8Array(all);
    this.count = new Uint32Array(SLOTS + 1);
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(all * FLOATS), FLOATS).setUsage(THREE.DynamicDrawUsage);
    const g = this.geometry = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CORNERS.flatMap(c => [...c, 0])), 3));
    g.setIndex(FACES);
    ['spot', 'look', 'paint', 'axis'].forEach((a, i) => g.setAttribute(a, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4)));
    g.instanceCount = 0;
    this.near = { value: new THREE.Vector2() };
    this.open = { value: 1 };
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { ...view, ...light, near: this.near, open: this.open, tA: { value: textures[0] }, tB: { value: textures[1] } },
      vertexShader,
      fragmentShader,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    // How many times the cards would fill the picture of the last fill(), and what part of it they touch: left, bottom, right, top, -1..1.
    this.cover = 0;
    this.box = new THREE.Vector4();
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { ...view, tSmoke: { value: null }, small: { value: new THREE.Vector2() }, whole: { value: new THREE.Vector2() },
        box: { value: this.box } },
      vertexShader: 'uniform vec4 box;void main(){gl_Position=vec4(mix(box.xy,box.zw,position.xy+.5),0.,1.);}',
      fragmentShader: veilShader,
    }));
    this.veil.visible = false;
    for (const m of [this.mesh, this.veil]) {
      m.frustumCulled = false;
      m.renderOrder = 20;
    }
  }
  // Drawn on nothing the cards must also write down how much they hide; in the picture itself alpha belongs to the wetness of the road.
  alone(on) {
    this.material.blendSrcAlpha = on ? THREE.OneFactor : THREE.ZeroFactor;
    this.material.blendDstAlpha = on ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor;
  }
  // small: the target whose viewport holds a small picture of the cards that is to stand in for them, or null.
  split(small) {
    const u = this.veil.material.uniforms;
    this.veil.visible = !!small;
    this.mesh.visible = !small && this.geometry.instanceCount > 0;
    u.tSmoke.value = small?.texture || null;
    if (small) {
      u.small.value.set(small.viewport.z, small.viewport.w);
      u.whole.value.set(small.width, small.height);
    }
  }
  // foot: height of the road below, if the card is to melt into it. Round lights hang about a metre over it.
  add(kind, x, y, z, vx, vy, vz, size = 1, alpha = 1, life = 1, tint = kind.tint, foot = kind.foot ? y - .2 : kind.clip === GLOW ? y - 1 : -1e4) {
    const i = this.next;
    this.next = (i + 1) % this.n;
    this.top = Math.max(this.top, i + 1);
    this.put(i, kind, x, y, z, vx, vy, vz, size, alpha, life, tint, foot);
  }
  put(i, kind, x, y, z, vx, vy, vz, size, alpha, life, tint, foot) {
    this.kind[i] = kind;
    this.x[i] = x;
    this.y[i] = y;
    this.z[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.t[i] = 0;
    this.life[i] = kind.life * life * (.8 + Math.random() * .4);
    const s = size * (.82 + Math.random() * .36);
    this.small[i] = kind.size[0] * s;
    this.big[i] = kind.size[1] * s;
    this.turn[i] = Math.random() * 6.283;
    this.spin[i] = (Math.random() * 2 - 1) * kind.spin;
    this.r[i] = tint[0];
    this.g[i] = tint[1];
    this.b[i] = tint[2];
    this.alpha[i] = kind.alpha * alpha;
    this.long[i] = kind.long;
    this.tile[i] = kind.clip === GRIT ? Math.floor(Math.random() * GRIT[1]) : 0;
    this.ax[i] = foot;
    this.last = i;
    if (kind.long > 1)
      this.along(vx, vy, vz);
  }
  // Lays the long card that was added last along this direction; without it such a card lies along its way.
  along(x, y, z) {
    const i = this.last, l = Math.hypot(x, y, z) || 1;
    this.ax[i] = x / l;
    this.ay[i] = y / l;
    this.az[i] = z / l;
  }
  // A round light for this frame only; call it after update(). size: radius, m.
  glow(x, y, z, size, tint, power) {
    if (this.glows === GLOWS)
      return;
    const i = this.n + this.glows++;
    this.put(i, ONCE, x, y, z, 0, 0, 0, 1, power, 1, tint, y - 1);
    this.small[i] = this.big[i] = size;
  }
  update(dt) {
    const { kind, x, y, z, vx, vy, vz, t, life, turn, spin, wind } = this;
    let top = 0, alive = 0;
    this.glows = 0;
    for (let i = 0; i < this.top; i++) {
      const k = kind[i];
      if (!k)
        continue;
      alive++;
      t[i] += dt;
      if (t[i] >= life[i]) {
        kind[i] = null;
        continue;
      }
      top = i + 1;
      const d = Math.exp(-k.drag * dt);
      vx[i] = wind.x + (vx[i] - wind.x) * d;
      vz[i] = wind.z + (vz[i] - wind.z) * d;
      vy[i] = vy[i] * d + k.rise * dt;
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
      z[i] += vz[i] * dt;
      turn[i] += spin[i] * dt;
    }
    this.top = top;
    this.room = Math.min(1, Math.max(.1, (1 - alive / this.n) * 2.5), Math.max(.3, FULL / Math.max(FULL, this.cover)));
  }
  // Puts the living cards into the buffer, far ones first, as this camera sees them.
  fill(cam) {
    const e = cam.matrixWorldInverse.elements, P = cam.projectionMatrix.elements, { kind, slot, count, x, y, z, box } = this, out = this.data.array;
    count.fill(0);
    box.set(1, 1, -1, -1);
    this.cover = 0;
    let alive = 0;
    const end = this.n + this.glows, next = i => i + 1 === this.top ? this.n : i + 1, first = this.top ? 0 : this.n;
    for (let i = first; i < end; i = next(i)) {
      if (!kind[i])
        continue;
      const far = -(e[2] * x[i] + e[6] * y[i] + e[10] * z[i] + e[14]);
      if (far < .2 || far > 420) {
        slot[i] = 0;
        continue;
      }
      slot[i] = Math.max(1, SLOTS - 1 - Math.floor(Math.log2(1 + far) * 29));
      count[slot[i] + 1]++;
      alive++;
    }
    for (let s = 1; s <= SLOTS; s++)
      count[s] += count[s - 1];
    for (let i = first; i < end; i = next(i)) {
      const k = kind[i];
      if (!k || !slot[i])
        continue;
      const o = count[slot[i]]++ * FLOATS, q = this.t[i] / this.life[i];
      const show = q < k.show ? q / k.show : 1, fade = q > k.fade ? (1 - q) / (1 - k.fade) : 1;
      out[o] = x[i];
      out[o + 1] = y[i];
      out[o + 2] = z[i];
      const size = out[o + 3] = this.small[i] + (this.big[i] - this.small[i]) * (1 - Math.exp(-3 * q)) * 1.052, long = this.long[i];
      this.measure(e, P, i, size, long);
      out[o + 4] = this.place(k, i, q);
      out[o + 5] = this.alpha[i] * show * fade;
      out[o + 6] = this.turn[i];
      out[o + 7] = k.hot;
      out[o + 8] = this.r[i];
      out[o + 9] = this.g[i];
      out[o + 10] = this.b[i];
      out[o + 11] = k.cut * q;
      out[o + 12] = this.ax[i];
      out[o + 13] = this.ay[i];
      out[o + 14] = this.az[i];
      out[o + 15] = long;
    }
    box.set(Math.max(-1, box.x), Math.max(-1, box.y), Math.min(1, box.z), Math.min(1, box.w));
    this.geometry.instanceCount = alive;
    this.mesh.visible = alive > 0;
    this.data.clearUpdateRanges();
    this.data.addUpdateRange(0, alive * FLOATS);
    this.data.needsUpdate = true;
  }
  // Adds card i to cover and box, if it is in the picture at all.
  measure(e, P, i, size, long) {
    const { x, y, z, box } = this, far = Math.max(.3, -(e[2] * x[i] + e[6] * y[i] + e[10] * z[i] + e[14])), w = size * long * P[0] / far,
      h = size * long * P[5] / far;
    const u = (e[0] * x[i] + e[4] * y[i] + e[8] * z[i] + e[12]) * P[0] / far, v = (e[1] * x[i] + e[5] * y[i] + e[9] * z[i] + e[13]) * P[5] / far;
    if (Math.abs(u) - w > 1 || Math.abs(v) - h > 1)
      return;
    this.cover += Math.min(1, w) * Math.min(1, h) / long;
    box.x = Math.min(box.x, u - w);
    box.y = Math.min(box.y, v - h);
    box.z = Math.max(box.z, u + w);
    box.w = Math.max(box.w, v + h);
  }
  // Tile of card i at the share q of its life. from, to: the part of the clip that this kind plays.
  place(k, i, q) {
    const [first, many] = k.clip;
    if (k.clip === GLOW)
      return -1;
    if (k.clip === GRIT)
      return first + this.tile[i];
    return first + Math.min(many - 1.01, (k.from + (k.to - k.from) * q) * (many - 1));
  }
  dispose() {
    for (const m of [this.mesh, this.veil]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
