import * as THREE from 'three';
import { height, newPlace, place, spot } from '../shared/surface.js';
import { SUNNY } from './fxlight.js';
import { CORNER, NOISE, SEE, view } from './fxpass.js';
import { HEAT } from './fxwaves.js';
import { MAIN } from './mirror.js';
import { SCRAP, scraps } from './scraps.js';

const any = v => (Math.random() * 2 - 1) * v, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// What lies on the roads of each city: [share, half its size in m, how much it curls like a leaf (1) and not like paper (0), fall m/s,
// linear colours, its pictures in scraps.js].
const LEAF = [[.36, .17, .05], [.30, .11, .035], [.22, .075, .03], [.42, .25, .07]], PAPER = [[.70, .68, .64], [.55, .54, .51]];
const TREES = ['plane', 'plane', 'linden'], SHEETS = ['page', 'flyer', 'bag'];
const LITTER = {
  samarkand: { many: 200, kinds: [[.90, .075, 1, 1.0, LEAF, ['plane', 'linden', 'willow']], [.10, .13, 0, 1.2, PAPER, SHEETS]] },
  paris: { many: 280, kinds: [[.93, .080, 1, .9, LEAF, TREES], [.07, .14, 0, 1.2, PAPER, SHEETS]] },
  dubai: { many: 60, kinds: [[.4, .12, 0, 1.2, PAPER, SHEETS], [.6, .09, 1, 1.4, [[.30, .22, .12]], ['willow']]] },
  tokyo: { many: 300, kinds: [[.95, .034, .9, .7, [[.72, .36, .43], [.78, .50, .55], [.66, .30, .40]], ['petal']], [.05, .13, 0, 1.2, PAPER, SHEETS]] },
  newyork: { many: 260, kinds: [[.86, .078, 1, .9, LEAF, TREES], [.14, .13, 0, 1.1, PAPER, SHEETS]] },
  alps: { many: 220, kinds: [[1, .062, .8, 1.3, [[.17, .13, .05], [.22, .12, .045], [.10, .12, .04]], ['linden', 'willow', 'plane']]] },
  monument: { many: 90, kinds: [[1, .085, .7, 1.4, [[.32, .23, .12], [.24, .17, .09]], ['willow', 'linden']]] },
  rio: { many: 240, kinds: [[.64, .080, 1, 1.0, [[.10, .16, .04], [.30, .24, .05], [.16, .19, .05]], ['linden', 'willow']],
    [.28, .038, .9, .8, [[.55, .04, .20]], ['bract']], [.08, .13, 0, 1.2, PAPER, SHEETS]] },
};
// Sand that the wind carries over the road: how much of it, and its linear colour.
const SAND = { dubai: [.40, [.72, .55, .36]], monument: [.8, [.60, .29, .16]], samarkand: [.38, [.62, .50, .36]] };
// Hot asphalt: the air over it trembles far ahead.
const HOT = { dubai: 1, monument: 1, samarkand: .6 };
const BEHIND = 26, AHEAD = 104;
const ROWS = 44, STEP = 4, COLS = 5;

// The air of the race: dust that flies past the eye, leaves and paper that cars whirl up, sand drifting over the road.
export class Air {
  constructor(race, { scene, light, waves }, low) {
    this.race = race;
    this.waves = waves;
    this.hot = HOT[race.tr.id] || 0;
    this.tr = race.tr;
    this.low = low;
    this.parts = [];
    this.L = newPlace();
    this.air = { time: { value: 0 }, ride: { value: new THREE.Vector3() }, rush: { value: 0 } };
    // A speck looks up the shadows before it is placed: the graphics chip of a phone finishes all earlier work first, a third of the picture's time.
    if (!low)
      this.specks(scene, light.uniforms);
    this.litter(race.scene, LITTER[race.tr.id]);
    if (SAND[race.tr.id])
      this.sand(scene, light.uniforms, ...SAND[race.tr.id]);
  }
  keep(mesh) {
    mesh.frustumCulled = false;
    this.parts.push(mesh);
    return mesh;
  }
  // Specks of dust in a box around the eye. Each is drawn as the streak it leaves on the film; the fast ones stay at the sides.
  specks(scene, light) {
    const n = 260, g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(n * 4).map(() => Math.random());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.instanceCount = n;
    const mesh = this.keep(new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { ...view, ...light, ...this.air },
      vertexShader: `
attribute vec4 seed;
uniform vec3 sunDir, sunCol, sideCol, ride;
uniform vec2 texel;
uniform float time, rush;
varying vec3 c;
varying vec2 at;
varying float z;
${CORNER}
${SUNNY}
const vec3 BOX = vec3(36., 7., 46.);
void main() {
  vec3 p = seed.xyz * BOX + vec3(1.1, -.25, .7) * time * (.5 + seed.w) + .5 * sin(time * vec3(.9, 1.3, .7) + seed.wxy * 40.),
    fwd = -vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
  vec3 mid = cameraPosition + vec3(fwd.x * 17., 1.6, fwd.z * 17.), d = mod(p - mid, BOX) - BOX * .5, w = mid + d;
  float v = length(ride), fast = step(.62, seed.w), side = abs(dot(w - cameraPosition, normalize(vec3(-fwd.z, 0., fwd.x))));
  float open = mix(.008, .017, fast);
  vec3 a = (viewMatrix * vec4(w, 1.)).xyz, b = (viewMatrix * vec4(w + ride * open, 1.)).xyz;
  gl_Position = vec4(2., 2., 2., 1.);
  c = vec3(0.);
  at = position.xy;
  z = -a.z;
  if (a.z > -1.6 || b.z > -.8)
    return;
  vec4 A = projectionMatrix * vec4(a, 1.), B = projectionMatrix * vec4(b, 1.);
  vec2 dir = (A.xy / A.w - B.xy / B.w) / texel * .5;
  float l = length(dir), real = .010 * projectionMatrix[1][1] / texel.y * .5 / z, wide = max(real, .8);
  dir = l > .01 ? dir / l : vec2(0., 1.);
  vec4 q = position.y > 0. ? A : B;
  q.xy += (vec2(-dir.y, dir.x) * position.x + dir * position.y) * wide * 2. * texel * q.w;
  gl_Position = q;
  float glare = .10 * fast + 1.5 * pow(max(dot(normalize(w - cameraPosition), sunDir), 0.), 7.),
    edge = clamp(min(min(23. - abs(d.z), 18. - abs(d.x)) / 4., 1.), 0., 1.);
  // Nothing flies over the middle of the road: there the driver looks.
  float still = (1. - fast) * smoothstep(2., 14., v) * .55,
    quick = fast * (smoothstep(26., 70., v) * .4 + rush) * smoothstep(2.6, 5.5, side) * smoothstep(1.5, -.4, w.y - cameraPosition.y);
  // In the shade it stays dark: so the dust shows where the sun falls between the houses and the trees.
  c = (sunCol * sunny(w) * glare * (still + quick) + sideCol * .35 * quick) * edge * min(1., real / wide * 2.2) * corner(q) * .6;
}`,
      fragmentShader: `
varying vec3 c;
varying vec2 at;
varying float z;
${SEE}
void main() {
  gl_FragColor = vec4(c * (1. - at.x * at.x) * (1. - at.y * at.y) * clamp(behind(z) * 2., 0., 1.), 0.);
}`,
    })));
    mesh.renderOrder = 31;
    mesh.layers.set(MAIN);
    scene.add(mesh);
  }
  litter(scene, { many, kinds }) {
    const n = Math.round(many * (this.low ? .4 : 1)), g = new THREE.PlaneGeometry(2, 2, 2, 4).rotateX(-Math.PI / 2), form = new Float32Array(n * 3);
    const m = new THREE.MeshStandardMaterial({ map: scraps(), alphaTest: .5, alphaToCoverage: !this.low, roughness: .75, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      // form: the curl, then the cell of the picture.
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 form;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vec2(uv.x, 1. - uv.y) + form.yz) * vec2(.25, .5);')
        .replace('#include <begin_vertex>', `
float along = position.z;
vec3 transformed = vec3(position.x, .32 * along * along - .22 * abs(position.x) * form.x + .12 * position.x * along, along);`);
    };
    m.customProgramCacheKey = () => 'litter';
    const mesh = this.leaves = this.keep(new THREE.InstancedMesh(g, m, n));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    mesh.receiveShadow = true;
    // Right behind the glass of the rear window every scrap would be a large pale spot.
    mesh.layers.set(MAIN);
    this.pieces = Array.from({ length: n }, (_, i) => {
      let u = i / n, k = 0;
      while (k < kinds.length - 1 && u > kinds[k][0])
        u -= kinds[k++][0];
      const [, size, leaf, fall, cols, looks] = kinds[k], some = list => list[Math.floor(Math.random() * list.length)];
      const col = some(cols), cell = SCRAP[some(looks)], shade = .7 + Math.random() * .6;
      form.set([leaf, cell % 4, Math.floor(cell / 4)], i * 3);
      mesh.instanceColor.setXYZ(i, col[0] * shade, col[1] * shade, col[2] * shade);
      return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: Math.random() * 6.283, b: 0, c: 0, wa: 0, wb: 0, wc: 0,
        size: size * (.75 + Math.random() * .5), fall, node: 0, ground: 0, far: 1e9, show: 0, rest: true, seed: Math.random() };
    });
    g.setAttribute('form', new THREE.InstancedBufferAttribute(form, 3));
    this.drift = { s: 0, d: 0, left: 0 };
    this.leaders = [];
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.v = new THREE.Vector3();
    this.k = new THREE.Vector3();
    scene.add(mesh);
  }
  // Puts a piece somewhere on the way ahead: mostly in drifts along the kerb, some on the road, a few still falling from the trees.
  // Every third goes under the nose of a car ahead, so that whoever follows it drives through what it whirls up.
  lay(p, from, to) {
    const { tr, drift: D, L, leaders } = this;
    if (leaders.length && Math.random() < .35) {
      const c = leaders[Math.floor(Math.random() * leaders.length)], G = c.g.position, s = Math.sin(c.vh), k = Math.cos(c.vh);
      const on = Math.random() * 2, off = any(2);
      p.x = G.x + s * on - k * off;
      p.z = G.z + k * on + s * off;
      p.y = p.ground = G.y;
      p.node = c.b.i;
      p.vx = p.vy = p.vz = 0;
      p.rest = true;
      p.show = 1;
      return;
    }
    if (--D.left < 0) {
      D.left = 4 + Math.random() * 16;
      D.s = from + Math.random() * (to - from);
      D.d = Math.random() < .58 ? Math.sign(any(1)) * (tr.half + any(.8)) : any(tr.half * .9);
    }
    const s = ((this.at + (D.s + any(4)) / tr.ds) % tr.N + tr.N) % tr.N, d = clamp(D.d + any(1.3), -tr.wall + .2, tr.wall - .2), q = spot(tr, s, d);
    p.node = Math.floor(s);
    p.x = q.x;
    p.z = q.z;
    p.ground = height(tr, s, d, true);
    const falls = Math.random() < .16;
    p.y = p.ground + (falls ? 1.5 + Math.random() * 6 : .02);
    p.rest = !falls;
    p.vx = p.vy = p.vz = 0;
    p.b = p.c = 0;
    p.wa = any(3);
    p.wb = any(5);
    p.wc = any(5);
    p.show = 0;
    L.i = p.node;
  }
  blow(dt) {
    const { race, leaves, pieces, tr } = this, eye = race.cam.position, near = [];
    this.at = place(tr, eye.x, eye.z, race.me.b.i, this.L).i;
    const tx = this.L.tx, tz = this.L.tz;
    this.leaders.length = 0;
    for (const c of race.cars.values()) {
      const x = c.g.position.x - eye.x, z = c.g.position.z - eye.z, ahead = x * tx + z * tz;
      if (c.fx.speed < 7 || c.dead || Math.hypot(x, z) > 130)
        continue;
      near.push(c);
      if (c.fx.speed > 16 && !c.me && ahead > 6 && ahead < 50)
        this.leaders.push(c);
    }
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i], ahead = (p.x - eye.x) * tx + (p.z - eye.z) * tz, off = Math.hypot(p.x - eye.x, p.z - eye.z);
      if (p.far > 1e8)
        this.lay(p, -20, AHEAD);
      else if (ahead < -BEHIND || off > AHEAD + 45)
        this.lay(p, AHEAD * .72, AHEAD);
      p.far = off;
      p.show = Math.min(1, p.show + dt * 1.6);
      this.whirl(p, near, dt);
      this.e.set(p.b, p.a, p.c, 'YXZ');
      // A leaf right before the eye would be a pale blade across the picture.
      const s = p.size * p.show * clamp(Math.hypot(off, p.y - eye.y) / 3.2 - .8, 0, 1);
      this.m.compose(this.v.set(p.x, p.y, p.z), this.q.setFromEuler(this.e), this.k.set(s, s, s));
      this.m.toArray(leaves.instanceMatrix.array, i * 16);
    }
    leaves.instanceMatrix.needsUpdate = true;
  }
  // The air around a car takes a piece along and throws it up behind; then it flutters down again.
  whirl(p, near, dt) {
    for (const c of near) {
      const G = c.g.position, dx = p.x - G.x, dz = p.z - G.z;
      if (dx * dx + dz * dz > 110)
        continue;
      const s = Math.sin(c.vh), k = Math.cos(c.vh), a = dx * s + dz * k, b = dz * s - dx * k, y = p.y - G.y;
      if (a > 2.6 || a < -9.5 || Math.abs(b) > 2.6 || y > 2.8)
        continue;
      const pull = (1 - Math.abs(b) / 2.6) * (a > 0 ? 1 : 1 + a / 9.5), q = Math.min(1, pull * dt * 7), f = c.fx, { speed } = f;
      p.rest = false;
      p.vx += (f.vx * .7 - p.vx) * q - k * Math.sign(b) * pull * speed * .5 * dt;
      p.vz += (f.vz * .7 - p.vz) * q + s * Math.sign(b) * pull * speed * .5 * dt;
      p.vy += pull * speed * (.55 + p.seed * .9) * dt * (y < 1.7 ? 1 : .1);
      p.wa = any(9);
      p.wb = any(12);
      p.wc = any(12);
    }
    if (p.rest)
      return;
    const t = this.air.time.value * 3 + p.seed * 60, d = Math.exp(-1.7 * dt);
    p.vx = .7 + Math.sin(t) * .7 + (p.vx - .7) * d;
    p.vz = .4 + Math.cos(t * 1.3) * .7 + (p.vz - .4) * d;
    p.vy = -p.fall * (.7 + .5 * Math.sin(t * 1.7)) + (p.vy + p.fall) * Math.exp(-2.2 * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.a += p.wa * dt;
    p.b += p.wb * dt;
    p.c += p.wc * dt;
    const { tr, L } = this;
    if (p.y < p.ground + 1.2) {
      place(tr, p.x, p.z, p.node, L);
      p.node = L.i;
      p.ground = height(tr, L.i + L.f, clamp(L.d, -tr.wall, tr.wall), true);
    }
    if (p.y < p.ground + .02) {
      p.y = p.ground + .02;
      p.b = p.c = 0;
      p.vy = 0;
      p.rest = Math.hypot(p.vx, p.vz) < 1.6;
      p.vx *= 1 - Math.min(1, dt * 5);
      p.vz *= 1 - Math.min(1, dt * 5);
    }
  }
  // Low streams of sand over the road, drawn on a strip that follows the eye. Each row of the strip stands at a fixed place of the track.
  sand(scene, light, much, col) {
    const { low } = this, rows = low ? 26 : ROWS, g = new THREE.BufferGeometry(), n = rows * COLS, ix = [];
    this.rows = rows;
    this.row = new Array(rows).fill(-1e9);
    this.strip = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.lie = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.strip);
    g.setAttribute('lie', this.lie);
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < COLS - 1; j++) {
        const a = i * COLS + j, b = (i + 1) % rows * COLS + j;
        ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
    g.setIndex(ix);
    const mesh = this.keep(new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { ...view, ...light, time: this.air.time, much: { value: much }, col: { value: new THREE.Vector3(...col) } },
      vertexShader: `
attribute vec3 lie;
uniform vec2 fogAt;
varying vec3 w, l;
varying float z, dim, fog;
${CORNER}
void main() {
  w = position;
  l = lie;
  vec4 v = viewMatrix * vec4(position, 1.);
  z = -v.z;
  fog = smoothstep(fogAt.x, fogAt.y, z);
  v.xyz *= .99;
  gl_Position = projectionMatrix * v;
  dim = corner(gl_Position);
}`,
      fragmentShader: `
uniform vec3 sunCol, upCol, hazeCol, col, sunDir;
uniform float time, much;
varying vec3 w, l;
varying float z, dim, fog;
${SEE}
${NOISE}
${SUNNY}
void main() {
  // The wind blows across and a little along; streams are long that way and thin the other.
  vec2 wind = normalize(vec2(.86, .51)), p = vec2(dot(w.xz, wind), dot(w.xz, vec2(-wind.y, wind.x)));
  float bend = noise(p * .05 + time * .12) * 5.;
  p.y += bend;
  float gust = .18 + .82 * smoothstep(.34, .72, noise(vec2(p.x * .028 - time * .33, p.y * .05)));
  float s = noise(vec2(p.x * .16 - time * 1.9, p.y * 1.3)) * .55
    + noise(vec2(p.x * .45 - time * 5.2, p.y * 3.4)) * .30
    + noise(vec2(p.x * 1.3 - time * 13., p.y * 8.)) * .15;
  float a = smoothstep(.40, .80, s) * gust * much * .72;
  // Seen flat the grains stand closer behind each other; the ends of the strip and the place right under the eye stay free.
  a *= l.z * smoothstep(4., 14., z) * clamp(behind(z) * 4. + .8, 0., 1.);
  vec3 c = col * (sunCol * sunny(w) * (.35 + .65 * max(sunDir.y, 0.)) + upCol * 1.5 + street(w));
  gl_FragColor = vec4(mix(c, hazeCol, fog) * dim * a, a);
}`,
    })));
    this.drifts = mesh;
    mesh.renderOrder = 2;
    mesh.layers.set(MAIN);
    scene.add(mesh);
  }
  stream() {
    const { tr, rows, row, strip, lie } = this, per = STEP / tr.ds, all = Math.floor(tr.N / per), first = Math.floor(this.at / per) - 4;
    for (let n = 0; n < rows; n++) {
      const r = first + n, i = (r % rows + rows) % rows, ends = Math.min(1, n / 4, (rows - 2 - n) / 6);
      if (row[i] !== r) {
        row[i] = r;
        const s = ((r % all + all) % all) * per;
        for (let j = 0; j < COLS; j++) {
          const d = (j / (COLS - 1) * 2 - 1) * (tr.wall - .1), q = spot(tr, s, d, true);
          strip.setXYZ(i * COLS + j, q.x, q.y + .05, q.z);
        }
        strip.needsUpdate = true;
      }
      for (let j = 0; j < COLS; j++)
        lie.setXYZ(i * COLS + j, 0, 0, Math.max(0, ends) * (j === 0 || j === COLS - 1 ? .5 : 1));
    }
    lie.needsUpdate = true;
  }
  update(dt, ride) {
    const { air, race } = this;
    air.time.value = (air.time.value + dt) % 600;
    air.ride.value.copy(ride);
    air.rush.value += ((race.me.b.boost > 0 && !race.me.dead ? 1 : 0) - air.rush.value) * Math.min(1, dt * 5);
    this.blow(dt);
    if (this.drifts)
      this.stream();
    if (this.hot)
      for (const [far, size] of [[95, 6], [140, 9], [205, 13]]) {
        const q = spot(race.tr, this.at + far / race.tr.ds, 0);
        this.waves.bendAt(HEAT, q.x, q.y + size * .1, q.z, size, .30 * this.hot);
      }
  }
  dispose() {
    for (const m of this.parts) {
      m.geometry.dispose();
      m.material.dispose();
      m.dispose?.();
    }
  }
}
