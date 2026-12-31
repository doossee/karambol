import * as THREE from 'three';
import { model } from './models.js';
import { own } from './assets.js';
import { PHONE } from './phone.js';
import { patch } from './plants.js';
import { seeded } from './kit.js';

// The ground of the wild tracks. Near the road four materials from art/nature_ground.py, of which every pixel mixes the two strongest;
// far away the picture computed together with the relief, with the grain of the same rock on its slopes.
// tone: mean colour of the four materials, linear. scale: side of their squares, m. bold: how strongly the grain of the rock marks far slopes.
// streaks: how dark the traces of rain on bare rock are.
// photo: factors on the aerial photo, which was taken at a cloudless noon; snow keeps its colour. least: its darkest colour.
// mend: GLSL that corrects its colour `space` where the photo and the relief do not agree.
// shares: GLSL that fills w, the weights of the four; it may use n (normal), a and b (soft noise, large and small), road (metres to its middle),
// soil (x: floor of a forest, y: broken stone, z: bare rock, w: shade), p (place).
// crag: GLSL that gives far slopes the form that neither the relief nor the photo holds. It changes farC_ (colour) and far (normal, not yet
// of length 1) and may use up (true slope of the relief), aside (unit vector along the slope), wall, wx, wy (metres along the slope and up,
// and their change to the next pixels), raw (the photo as it is), big and small (grain of the rock), own (1 on buttes and domes) and in Rio
// crowns (the picture of crownMap).
const f = v => v.toFixed(2);
const LAND = {
  alps: {
    tone: [[.082, .124, .034], [.066, .050, .032], [.235, .226, .200], [.262, .256, .234]], scale: [3, 3, 4.6, 7],
    far: [170, 430], macro: .55, rock: [.95, .95, .97], bold: .35, photo: [.58, .64, .53], least: [.040, .046, .036], mend: '',
    // Ribs and gullies run down the steep slopes. Grey rock stands where they are steepest, grass keeps to the rest, snow lies on top.
    crag: `
    vec2 per = 1. / vec2(240., 800.);
    vec4 rib = textureGrad(clouds, wall * per, wx * per, wy * per), next_ = textureGrad(clouds, wall * per + vec2(.022, 0.), wx * per, wy * per);
    float slope = 1. - up.y, bare = smoothstep(.45, .74, raw.b / max(raw.g, .01)), ribbed = smoothstep(.06, .24, slope),
      crag = smoothstep(.20, .34, slope + (rib.y - .5) * .30 + (bare - .5) * .10);
    vec4 fine = textureGrad(clouds, wall.yx / vec2(210., 61.) + .3, wx.yx / vec2(210., 61.), wy.yx / vec2(210., 61.));
    vec3 stone = mix(vec3(.112, .113, .120), vec3(.212, .204, .188), rib.z) * (.50 + 1. * fine.w) * mix(vec3(1.), big, .5);
    farC_ = mix(mix(farC_, raw * vec3(.50, .50, .53) * (.62 + .76 * fine.y), bare), stone, crag * .85);
    farC_ *= mix(1., .50 + .95 * rib.x, ribbed) * mix(.35, 1., shade.z);
    float cold = smoothstep(690., 930., p.y + (rib.x - .5) * 300. + (rib.w - .5) * 220.) * smoothstep(.46, .66, up.y + (rib.y - .5) * .3);
    farC_ = mix(farC_, vec3(.66, .71, .78) * mix(.45, 1., shade.z), cold);
    far = up - aside * ((next_.x - rib.x) * 3.4 + (fine.w - .5) * .9) * ribbed * (1. - .6 * cold);`,
    shares: (tr) => `
  w.w = max(smoothstep(.74, .60, n.y + (b.x - .5) * .34), soil.z);
  w.z = max(smoothstep(.86, .74, n.y + (a.y - .5) * .5 + (b.y - .5) * .3), soil.y * smoothstep(.30, .52, soil.y + b.z - .2));
  w.z = max(w.z, smoothstep(${f(tr.half + 1.15)}, ${f(tr.half + .5)}, road + (b.y - .5) * 1.1));
  w.z = max(w.z, .85 * smoothstep(.022, .010, abs(a.z - .5)) * smoothstep(${f(tr.wall + 5)}, ${f(tr.wall + 9)}, road));
  w.y = max(smoothstep(.35, .62, soil.x + (b.w - .5) * .5), smoothstep(.62, .72, a.w * .6 + b.w * .4) * .8);`,
  },
  rio: {
    tone: [[.066, .112, .026], [.120, .066, .038], [.600, .500, .350], [.265, .235, .200]], scale: [3, 3, 4, 10],
    far: [240, 600], macro: .5, rock: [.95, .90, .84], bold: .30, streaks: .55, photo: [1, 1, 1], least: [.030, .050, .020],
    mend: 'space = mix(space, vec3(.050, .085, .030), smoothstep(2.5, 6., p.y) * max(smoothstep(.28, .48, dot(space, vec3(.33))), step(space.r, space.b)));',
    // A closed forest as the road sees it: crowns stand upright, whatever way the ground falls, so nothing is drawn out along a slope. The side
    // they are seen from lies between the middle of the track and the way the slope looks, in 40 steps. Only where hardly a tree can hold on
    // the rock looks out.
    crag: `
    // The domes over the bay are not in the picture of the relief.
    if (n.y < up.y - .12) {
      far += n - up;
      up = n;
    }
    vec4 lie = textureGrad(clouds, p.xz / 830., dx.xz / 830., dy.xz / 830.);
    vec2 seen = up.xz / max(length(up.xz), .02) * .5 - p.xz / max(length(p.xz), 1.);
    float turn = floor(atan(seen.y, seen.x) * 6.366 + (lie.w - .5)) / 6.366, patch_ = floor(lie.y * 5. + lie.z * 3.);
    mat3 onto = up.y > .965 ? mat3(1., 0., 0., 0., 0., 1., 0., 1., 0.) : mat3(sin(turn), 0., -cos(turn), 0., 1., 0., cos(turn), 0., sin(turn));
    vec4 leaf = textureGrad(crowns, (p * onto).xy / 104. + fract(patch_ * vec2(.618, .381)), (dx * onto).xy / 104., (dy * onto).xy / 104.);
    leaf.xy = leaf.xy * 2. - 1.;
    float bald = smoothstep(.65, .59, up.y + (lie.z - .5) * .12), wood = (1. - own) * (1. - bald) * smoothstep(5., 14., p.y),
      wash = texture2D(clouds, vec2(wall.x / 170., p.y / 1100.)).y;
    vec3 leaves = mix(vec3(.028, .058, .018), vec3(.068, .110, .028), leaf.w) * (.66 + .68 * lie.w);
    leaves = mix(leaves, vec3(.130, .150, .100), smoothstep(.95, .99, leaf.w));
    farC_ = mix(farC_, vec3(.235, .215, .190) * big * (1. - .6 * smoothstep(.46, .66, wash)) * mix(.24, 1., shade.z), bald * (1. - own));
    farC_ = mix(farC_, leaves * mix(.16, 1.3, leaf.z) * mix(.30, 1., shade.z), wood);
    far = mix(far, up * .25 + onto * vec3(leaf.xy, sqrt(max(0., 1. - dot(leaf.xy, leaf.xy)))), wood);
    if (own > .5) {
      // Granite of a dome: water has drawn dark bands down from the wood on its top, sheets that came off have left pale scars with a
      // shadow under their upper edge, and moss and grass hold on where it is not steep.
      vec2 at = vec2(wall.x, p.y);
      float bands = texture2D(clouds, at / vec2(118., 2100.)).x * .46 + texture2D(clouds, at / vec2(37., 1100.) + .37).y * .34
        + texture2D(clouds, at / vec2(12., 520.) + .71).z * .20, high = p.y / 240.;
      float dark = smoothstep(.465, .545, bands + (high - .5) * .10) * smoothstep(.99, .86, n.y);
      float scar = texture2D(clouds, at / vec2(260., 210.) + .13).w, lip = texture2D(clouds, (at + vec2(0., 3.2)) / vec2(260., 210.) + .13).w,
        pale = smoothstep(.565, .580, scar), crack = texture2D(clouds, at / vec2(190., 330.) + .59).z, thin = max(fwidth(crack) * 1.2, .0035);
      vec3 stone = mix(vec3(.330, .292, .245), vec3(.235, .212, .185), smoothstep(.3, .7, lie.x * .5 + lie.y * .5));
      stone = mix(stone, vec3(.430, .385, .325), pale * .62) * mix(1., .30, dark * (1. - .35 * pale));
      stone *= 1. - .5 * clamp(pale - smoothstep(.565, .580, lip), 0., 1.) - .45 * smoothstep(thin, 0., abs(crack - .5));
      float moss = smoothstep(.50, .72, n.y + (bands - .5) * 1.1 + (scar - .5) * .4);
      farC_ = mix(stone * (.55 + .45 * big), vec3(.050, .080, .024) * (.6 + .8 * small), moss) * (1. - vSoil.w);
    }`,
    shares: (tr, sea) => `
  w.w = max(smoothstep(.76, .62, n.y + (b.x - .5) * .3), soil.z);
  w.y = max(smoothstep(.30, .60, soil.x + (b.w - .5) * .6), smoothstep(.56, .68, a.w * .6 + b.w * .4));
  w.y = max(w.y, smoothstep(.90, .78, n.y + (b.y - .5) * .3) * .9);
  w.z = 2. * smoothstep(${f(sea - 44)}, ${f(sea - 32)}, p.z + (b.y - .5) * 6.) * smoothstep(5., 3., p.y + b.x * 1.5);`,
  },
  monument: {
    tone: [[.420, .178, .092], [.440, .225, .130], [.330, .165, .100], [.400, .165, .088]], scale: [5, 4, 4, 9],
    far: [150, 460], macro: .45, rock: [1.05, .80, .68], bold: 1, photo: [1, 1, 1], least: [.10, .040, .024], mend: '',
    // Cliffs stand in columns with cracks between them, and dark varnish runs down their faces; below lie gullied slopes of rubble.
    crag: `
    vec2 per = 1. / vec2(96., 1500.);
    vec4 col = textureGrad(clouds, wall * per, wx * per, wy * per), next_ = textureGrad(clouds, wall * per + vec2(.012, 0.), wx * per, wy * per);
    vec2 none;
    float cliff = smoothstep(.72, .40, up.y), slant = smoothstep(.985, .90, up.y) * (1. - cliff),
      crack = smoothstep(.040, .008, abs(col.y - .5)) * smoothstep(.35, .55, col.x);
    vec3 beds = mix(vec3(1.), big, .42) * (.70 + .30 * small), face_ = ${`vec3(.400, .165, .088)`} * beds * vec3(1.04, .90, .82)
      * mix(vec3(1.), vec3(.46, .40, .40), smoothstep(.52, .86, col.z) * .85) * (.66 + .62 * col.x) * (1. - .62 * crack),
      rubble = mix(farC_, material(2, p.xz, dx.xz, dy.xz, .16, none).rgb * vec3(1.18, 1.0, .92), .55) * (.62 + .72 * col.x);
    farC_ = mix(mix(farC_, rubble, slant), face_ * (1. - vSoil.w) * mix(mix(.30, 1., shade.z), 1., own), cliff);
    far += aside * (col.x - next_.x) * 5.2 * max(cliff, slant * .8);`,
    shares: (tr) => `
  w.w = max(smoothstep(.80, .66, n.y + (b.x - .5) * .3), soil.z);
  w.z = max(smoothstep(.50, .60, a.y * .6 + b.y * .4), max(smoothstep(.93, .84, n.y + (b.x - .5) * .16), soil.y));
  w.y = smoothstep(.60, .68, a.w * .75 + b.w * .25) * smoothstep(.94, .985, n.y) * 1.1;`,
  },
};
const SIDE = 1024;

// The picture of the rock repeats every few metres, so whatever is dark in it would stand in rows along a wall. Streaks that run down get the
// light of their bed (`down`), grooves along the beds most of the light of the rock above and below them. left, top: its place on the sheet.
function even(C, left, top, down) {
  const cell = 8, n = SIDE / cell, light = new Float32Array(n * n), gain = new Float32Array(n * n), at = (i, j) => ((j + n) % n) * n + (i + n) % n;
  for (let j = 0; j < SIDE; j += 2)
    for (let i = 0; i < SIDE; i += 2)
      light[at(i / cell | 0, j / cell | 0)] += C[((top + j) * SIDE * 2 + left + i) * 4 + 1] / 16;
  const bed = Float32Array.from({ length: n }, (_, j) => light.subarray(j * n, j * n + n).reduce((a, b) => a + b) / n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let mine = 0, all = 0;
      for (let k = -6; k <= 6; k++) {
        mine += down ? light[at(i, j + k)] / bed[(j + k + n) % n] : light[at(i, j + k)];
        all++;
      }
      const share = down ? mine / all : Math.min(1, light[at(i, j)] / (mine / all));
      gain[at(i, j)] = Math.min(1.7, share ** (down ? -1 : -.7));
    }
  for (let j = 0; j < SIDE; j++) {
    const v = j / cell - .5, b = Math.floor(v), g = v - b;
    for (let i = 0; i < SIDE; i++) {
      const u = i / cell - .5, a = Math.floor(u), f = u - a, q = ((top + j) * SIDE * 2 + left + i) * 4,
        by = (gain[at(a, b)] * (1 - f) + gain[at(a + 1, b)] * f) * (1 - g) + (gain[at(a, b + 1)] * (1 - f) + gain[at(a + 1, b + 1)] * f) * g;
      for (let k = q; k < q + 3; k++)
        C[k] *= by;
    }
  }
}

// The sheets hold 2 x 2 squares; the card gets four layers, colour with height and normal, and tells the mean colour of each.
function layers(id) {
  const read = n => {
    const c = document.createElement('canvas');
    c.width = c.height = SIDE * 2;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(model(n), 0, 0);
    return x.getImageData(0, 0, SIDE * 2, SIDE * 2).data;
  };
  const C = read(`ground-${id}-c.webp`), D = read(`ground-${id}-n.webp`), n = SIDE * SIDE * 4;
  if (id !== 'rio')
    even(C, SIDE, SIDE, id === 'monument');
  const colour = new Uint32Array(n), form = new Uint32Array(n), mean = [], inC = new Uint32Array(C.buffer), inD = new Uint32Array(D.buffer);
  for (let l = 0; l < 4; l++) {
    const x0 = l % 2 * SIDE, y0 = (l >> 1) * SIDE, sum = [0, 0, 0];
    for (let y = 0; y < SIDE; y++) {
      const from = (y0 + y) * SIDE * 2 + x0, to = (l * SIDE + y) * SIDE;
      for (let x = 0; x < SIDE; x++)
        colour[to + x] = inC[from + x] & 0xffffff | (inD[from + x] & 0xff0000) << 8;
      form.set(inD.subarray(from, from + SIDE), to);
      if (y % 8 === 0)
        for (let x = 0; x < SIDE; x += 8)
          for (let k = 0; k < 3; k++)
            sum[k] += (C[(from + x) * 4 + k] / 255) ** 2.2;
    }
    mean.push(sum.map(v => v / (SIDE / 8) ** 2));
  }
  const make = (data, space) => own(Object.assign(new THREE.DataArrayTexture(new Uint8Array(data.buffer), SIDE, SIDE, 4), {
    colorSpace: space, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true,
    onUpdate: PHONE ? t => t.image.data = null : null,
  }));
  return { colour: make(colour, THREE.SRGBColorSpace), form: make(form, THREE.NoColorSpace), mean };
}

// Four soft noises that repeat after 256 pixels, each spread over the whole range.
let clouds = null;
function noiseMap() {
  if (!clouds) {
    const n = 256, d = new Uint8Array(n * n * 4), hash = (x, y, s) => {
      const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
      return v - Math.floor(v);
    };
    for (let c = 0; c < 4; c++) {
      const f = new Float32Array(n * n);
      let lo = 9, hi = -9;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          let v = 0;
          for (let o = 0, k = 4, a = .5; o < 6; o++, k *= 2, a *= .55) {
            const X = x * k / n, Y = y * k / n, i = Math.floor(X), j = Math.floor(Y), p = X - i, q = Y - j, u = p * p * (3 - 2 * p),
              w = q * q * (3 - 2 * q), s = c * 9 + o, i1 = (i + 1) % k, j1 = (j + 1) % k;
            v += a * ((hash(i, j, s) * (1 - u) + hash(i1, j, s) * u) * (1 - w) + (hash(i, j1, s) * (1 - u) + hash(i1, j1, s) * u) * w);
          }
          f[y * n + x] = v;
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
      for (let i = 0; i < n * n; i++)
        d[i * 4 + c] = 255 * (f[i] - lo) / (hi - lo);
    }
    clouds = d;
  }
  return own(Object.assign(new THREE.DataTexture(clouds, 256, 256), {
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true, needsUpdate: true,
  }));
}

// Crowns of a closed forest as seen from the side, 104 m wide and high: every tree hides the foot of the one behind and above it.
// xy: which way the leaves face, z: light that reaches them, w: a number for each crown.
function crownMap() {
  const n = 256, rnd = seeded(31), front = new Float32Array(n * n).fill(1e9), d = new Uint8Array(n * n * 4),
    clump = Float32Array.from({ length: 4096 }, rnd);
  const leaves = (i, j) => {
    const u = i / 4, v = j / 4, a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b, at = (p, q) => clump[(q & 63) * 64 + (p & 63)];
    return (at(a, b) * (1 - f) + at(a + 1, b) * f) * (1 - g) + (at(a, b + 1) * (1 - f) + at(a + 1, b + 1) * f) * g;
  };
  // Between the crowns it is dark.
  new Uint32Array(d.buffer).fill(0x8080);
  for (let k = 0; k < 760; k++) {
    const x = rnd() * n, y = rnd() * n, r = 7 + rnd() ** 2 * 9, turn = rnd() * 6.28, mine = rnd(), near = rnd() * 7;
    for (let j = Math.floor(y - r * 1.2); j < y + r * 1.2; j++)
      for (let i = Math.floor(x - r * 1.2); i < x + r * 1.2; i++) {
        const a = Math.atan2(j - y, i - x), wide = r * (1 + .11 * Math.sin(a * 3 + turn) + .08 * Math.sin(a * 7 + turn * 3)), p = (i - x) / wide,
          q = (j - y) / wide * 1.15, o = (j + n) % n * n + (i + n) % n, depth = y - j + (j + n) % n + near;
        if (p * p + q * q >= 1 || depth >= front[o])
          continue;
        front[o] = depth;
        const lump = leaves(i, j), nx = p * .85 + (lump - leaves(i + 1.5, j)) * 1.1, ny = q * .85 + (lump - leaves(i, j + 1.5)) * 1.1,
          l = Math.hypot(nx, ny, .5);
        d.set([(nx / l * .5 + .5) * 255, (ny / l * .5 + .5) * 255, 255 * Math.min(1, Math.max(0, .52 + q * .46 + (lump - .5) * .5)), mine * 255], o * 4);
      }
  }
  return own(Object.assign(new THREE.DataTexture(d, n, n), {
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true, anisotropy: 8, needsUpdate: true,
  }));
}

const picture = (n, space) => own(Object.assign(new THREE.Texture(model(n)), { colorSpace: space, anisotropy: 8, needsUpdate: true }));

function groundMaterial(tr, id, size, sea, low, relief) {
  const L = LAND[id], T = layers(id), v3 = a => `vec3(${a.map(v => v.toFixed(3)).join(', ')})`;
  const U = {
    colours: { value: T.colour }, forms: { value: T.form }, clouds: { value: noiseMap() },
    farC: { value: picture(id + '-c.webp', THREE.SRGBColorSpace) }, farN: { value: relief },
    ...(id === 'rio' ? { crowns: { value: crownMap() } } : {}),
    gain: { value: L.tone.map((t, i) => new THREE.Vector4(...t.map((v, k) => v / T.mean[i][k]), 1 / L.scale[i])) },
  };
  const rough = `(${v3(L.tone[3])})`;
  return patch(new THREE.MeshLambertMaterial(), 'ground' + id + low, U, {
    common: ['', `
attribute float road;
attribute vec4 soil;
varying vec4 vPlace, vSoil;
varying vec3 vN;`],
    project_vertex: ['', `
  vPlace = vec4(transformed, road);
  vN = objectNormal;
  vSoil = soil;`],
  }, {
    common: ['', `
varying vec4 vPlace, vSoil;
varying vec3 vN;
uniform mediump sampler2DArray colours, forms;
uniform sampler2D clouds, farC, farN, crowns;
uniform vec4 gain[4];
vec3 worldN;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
// One material at a point: colour and height; its normal goes into bend. m: place on the picture, m0..m1: change to the next pixels.
vec4 material(int i, vec2 m, vec2 mx, vec2 my, float zoom, out vec2 bend) {
  float s = gain[i].w * zoom;
  vec3 at = vec3(m * s, float(i));
  vec4 c = textureGrad(colours, at, mx * s, my * s);
  bend = textureGrad(forms, at, mx * s, my * s).xy * 2. - 1.;
  return vec4(c.rgb * gain[i].rgb, c.a);
}
// Farther off the same pictures are laid larger, so that they neither blur nor show their edges. level: 0, 1 or 2; next: share of the next one.
vec4 graded(int i, vec2 m, vec2 mx, vec2 my, float level, float next, out vec2 bend) {
  float zoom = pow(.26, level);
  if (next <= 0.) return material(i, m, mx, my, zoom, bend);
  if (next >= 1.) return material(i, m, mx, my, zoom * .26, bend);
  vec2 other;
  vec4 a = material(i, m, mx, my, zoom, bend), b = material(i, m, mx, my, zoom * .26, other);
  bend = mix(bend, other, next);
  return mix(a, b, next);
}`],
    map_fragment: `
  vec3 p = vPlace.xyz, n = normalize(vN);
  bool face = vPlace.w < 0.;
  float road = face ? ${f(tr.wall + 4)} : vPlace.w, grain = ${low ? 'texture2D(clouds, (p.xz + p.y) / 11.).w' : 'ign(gl_FragCoord.xy)'},
    farther = smoothstep(${L.far[0].toFixed(1)}, ${L.far[1].toFixed(1)}, road), away = length(vViewPosition);
  vec2 over = p.xz / ${size.toFixed(1)} + .5;
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec2 along = vec2(dFdx(vPlace.w), dFdy(vPlace.w));
  vec3 facet = normalize(cross(dx, dy));
  n = normalize(mix(n, facet, max(face ? .62 : 0., vSoil.z * .5)));
  vec3 space = texture2D(farC, over).rgb, shade = texture2D(farN, over).xyz;
  // Steep faces take their picture from the side; where two sides are equal the pixels take turns, or without smoothing over time, where that would
  // show as a pattern of dots, patches of ground. The true plane decides: seen from any other side a picture would be drawn out.
  bool side = abs(facet.y) + (grain - .5) * .16 < .72, front = abs(facet.z) + (grain - .5) * .3 > abs(facet.x);
  vec2 wall = face ? vec2(-vPlace.w, p.y) : front ? p.xy : p.zy, wx = face ? vec2(-along.x, dx.y) : front ? dx.xy : dx.zy,
    wy = face ? vec2(-along.y, dy.y) : front ? dy.xy : dy.zy;
  vec3 closeC = space, farC_ = space;
  worldN = n;
  if (farther < .999) {
    vec4 a = textureGrad(clouds, p.xz / 173., dx.xz / 173., dy.xz / 173.), b = textureGrad(clouds, p.xz / 19.3, dx.xz / 19.3, dy.xz / 19.3),
      soil = vSoil, w = vec4(0.);
${L.shares(tr, sea)}
    w = clamp(w, 0., 2.);
    // Nothing lies on steep rock, except for the scree at its foot.
    w.yz *= 1. - smoothstep(.45, .85, w.w) * (1. - soil.y);
    w.x = max(0., 1. - max(w.y, max(w.z, w.w)));
    int i = 0, j = 0;
    float first = w.x, second = 0.;
    for (int k = 1; k < 4; k++)
      if (w[k] > first) {
        second = first;
        j = i;
        first = w[k];
        i = k;
      }
      else if (w[k] > second) {
        second = w[k];
        j = k;
      }
    float level = clamp(log2(max(away, 1.) / 26.) * .5, 0., 1.999), next = smoothstep(.30, .70, fract(level));
    level = floor(level);
    vec2 bend, other, m = side ? wall : p.xz, mx = side ? wx : dx.xz, my = side ? wy : dy.xz;
    // Blocks of a wall take their picture from different places of the rock, so that no crack or bed comes back at every turn of it.
    vec2 jump = vec2(0.);
    float nth_ = 0., seam = 1.;
    if (${id === 'alps'} && face && side) {
      float w = vPlace.w / 6.3 + (b.y - .5) * 1.1 + floor(p.y / 7.7 + (b.x - .5) * .6) * .43;
      nth_ = floor(w);
      jump = vec2(fract(nth_ * .618), fract(nth_ * .381)) * ${L.scale[3].toFixed(1)};
      seam = smoothstep(0., .012, min(fract(w), 1. - fract(w)));
    }
    vec4 c = graded(i, i == 3 ? m + jump : m, mx, my, level, next, bend);
    if (i == 3)
      c.rgb *= .62 + .38 * mix(seam, 1., smoothstep(20., 70., away));
    if (second > .04) {
      vec4 q = graded(j, j == 3 ? m + jump : m, mx, my, level, next, other);
      float k = smoothstep(-.10, .10, second + q.a * .45 - first - c.a * .45);
      c = mix(c, q, k);
      bend = mix(bend, other, k);
    }
    // Halves of the holes that were drilled to blast the rock away, in groups.
    if (i == 3 && side && face) {
      float at = vPlace.w / .9, nth = floor(at), aside = (at - nth - .5) * .9, pixel = max(length(along), 1e-4), r = max(.05, pixel);
      float hole = smoothstep(r, r * .3, abs(aside)) * min(1., .05 / pixel) * smoothstep(.52, .58, a.z)
        * step(.34, fract(p.y / 6.5 + nth * .618)) * step(fract(nth * .377), .8);
      c.rgb *= 1. - .45 * hole;
      bend.x -= hole * aside / r * 1.6;
    }
    float soft = 1. / (1. + away * .012);
    vec3 lean = !side ? vec3(bend.x, 0., -bend.y) : face ? vec3(-n.z * bend.x, bend.y, n.x * bend.x) : front ? vec3(bend, 0.)
      : vec3(0., bend.y, bend.x);
    worldN = normalize(n + lean * soft);
    vec3 there = clamp(space / ${v3(L.tone[0])} * .9, .45, 1.9);
    closeC = c.rgb * (.74 + .52 * a.x) * mix(vec3(1.), i == 0 ? there : vec3(clamp(dot(there, vec3(.33)), .7, 1.2)), ${L.macro.toFixed(2)})
      * (.84 + .28 * c.a) * (1. - soil.w);
  }
  if (farther > .001) {
    // Where the photo ends it is one grey: grass and rock instead.
    space = mix(space, mix(vec3(.17, .21, .09), vec3(.30, .29, .27), smoothstep(.90, .72, n.y)),
      smoothstep(.030, .012, distance(space, vec3(.198, .191, .178))));
    ${L.mend}
    vec3 raw = space;
    space = max(space, ${v3(L.least)}) * mix(${v3(L.photo)}, vec3(1.), smoothstep(.48, .80, dot(space, vec3(.33))));
    // Buttes carry the metres along their wall, counted from 9000.
    if (vPlace.w > 8900. && vSoil.z > .5) {
      wall = vec2(vPlace.w, p.y);
      wx = vec2(along.x, dx.y);
      wy = vec2(along.y, dy.y);
    }
    float steep = smoothstep(.94, .70, n.y);
    vec2 s1 = steep > .25 ? wall : p.xz, sx = steep > .25 ? wx : dx.xz, sy = steep > .25 ? wy : dy.xz, bend, other;
    vec3 big = mix(vec3(1.), material(3, s1, sx, sy, .10, bend).rgb / ${rough}, ${f(L.bold)}),
      small = mix(vec3(1.), material(3, s1.yx + 31., sx.yx, sy.yx, .37, other).rgb / ${rough}, ${f(L.bold)});
    float own = step(.5, vSoil.z);
    farC_ = mix(space * mix(.24, 1., shade.z), ${v3(L.tone[3])}, own)
      * mix(vec3(1.), big * (.55 + .45 * small) * ${v3(L.rock)}, .35 + .60 * steep) * (1. - vSoil.w);${L.streaks ? `
    // Rain has run down the bare rock in dark bands.
    float run = texture2D(clouds, vec2(s1.x / 210., p.y / 1500.)).y * .7 + texture2D(clouds, vec2(s1.x / 57., p.y / 700.)).x * .3;
    farC_ *= 1. - own * steep * ${f(L.streaks)} * smoothstep(.46, .62, run);` : ''}
    vec2 q = shade.xy * 2. - 1.;
    vec3 up = mix(vec3(q.x, sqrt(max(.02, 1. - dot(q, q))), q.y), n, own),
      aside = own > .5 ? vec3(-n.z, 0., n.x) / max(length(n.xz), .05) : front ? vec3(1., 0., 0.) : vec3(0., 0., 1.);
    vec3 far = up
      + ${f(L.bold)} * (front ? vec3(bend + other * .5, 0.) : vec3(0., bend.y + other.y * .5, bend.x + other.x * .5)) * steep * .9;
    ${L.crag}
    worldN = normalize(mix(worldN, normalize(far), farther));
  }
  diffuseColor.rgb = mix(closeC, farC_, farther);`,
    normal_fragment_begin: 'vec3 normal = normalize((viewMatrix * vec4(worldN, 0.)).xyz), nonPerturbedNormal = normal;',
  });
}

// The ground of a wild track: a square net with small meshes in the middle and large ones far out.
// mark() and height() work at once; build() after the last mark() puts the ground into the scene.
export class Land {
  constructor({ scene, tr, id, size, low, height, dist, sea }) {
    const R = low ? 240 : 560, late = low ? 5 : 0, n = R + 1, count = n * n;
    const P = new Float32Array(count * 3), road = new Float32Array(count), line = Float32Array.from({ length: n }, (_, i) => {
      const a = i / R * 2 - 1;
      return (a * .17 + a ** 3 * .83) * size / 2;
    });
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k++) {
        const q = dist(line[i], line[j]);
        // Slopes begin farther from the road where the meshes are large, or they would lie over the barrier.
        P.set([line[i], height(line[i], line[j], [Math.max(0, q[0] - late), q[1]]), line[j]], k * 3);
        road[k] = q[0];
      }
    Object.assign(this, { scene, R, line, P, road, soil: new Uint8Array(count * 4), bare: tr.wall - .4, parts: low ? 5 : 10 });
    this.relief = picture(id + '-n.webp', THREE.NoColorSpace);
    this.material = groundMaterial(tr, id, size, sea, low, this.relief);
  }
  // Every part has its own corners and is skipped when out of sight. What lies under the road is left out.
  build() {
    const { R, line, P, road, soil, bare, parts } = this, n = R + 1, edge = k => Math.floor(k * R / parts);
    const from = new Uint32Array((Math.ceil(R / parts) + 1) ** 2), part = new Int32Array(n * n).fill(-1), place = new Uint32Array(n * n);
    // Slope along one axis; step: 1 along x, n along z.
    const slope = (k, i, step) => {
      const a = Math.max(0, i - 1), b = Math.min(R, i + 1);
      return (P[(k + (a - i) * step) * 3 + 1] - P[(k + (b - i) * step) * 3 + 1]) / (line[b] - line[a]);
    };
    for (let b = 0, q = 0; b < parts; b++)
      for (let a = 0; a < parts; a++, q++) {
        const ix = [];
        let count = 0;
        const corner = k => {
          if (part[k] !== q) {
            part[k] = q;
            place[k] = count;
            from[count++] = k;
          }
          return place[k];
        };
        const triangle = (k, l, m) => {
          if (road[k] >= bare || road[l] >= bare || road[m] >= bare)
            ix.push(corner(k), corner(l), corner(m));
        };
        for (let j = edge(b); j < edge(b + 1); j++)
          for (let k = j * n + edge(a), end = j * n + edge(a + 1); k < end; k++) {
            triangle(k, k + n, k + 1);
            triangle(k + n, k + n + 1, k + 1);
          }
        if (!count)
          continue;
        const at = new Float32Array(count * 3), up = new Float32Array(count * 3), far = new Float32Array(count),
          kind = new Uint8Array(count * 4), g = new THREE.BufferGeometry();
        for (let c = 0; c < count; c++) {
          const k = from[c], i = k % n, x = slope(k, i, 1), z = slope(k, (k - i) / n, n), l = Math.hypot(x, 1, z);
          at.set(P.subarray(k * 3, k * 3 + 3), c * 3);
          up.set([x / l, 1 / l, z / l], c * 3);
          far[c] = road[k];
          kind.set(soil.subarray(k * 4, k * 4 + 4), c * 4);
        }
        g.setAttribute('position', new THREE.BufferAttribute(at, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
        g.setAttribute('road', new THREE.BufferAttribute(far, 1));
        g.setAttribute('soil', new THREE.BufferAttribute(kind, 4, true));
        g.setIndex(ix);
        this.hang(g);
      }
  }
  hang(geometry) {
    const m = new THREE.Mesh(geometry, this.material);
    m.receiveShadow = true;
    // After everything that stands on it.
    m.renderOrder = 1;
    this.scene.add(m);
    return m;
  }
  // Rock that stands on the ground, with the same corners: position, normal, soil and road: metres to its middle, or for a face beside it
  // minus the metres along the face, counted to the right as seen from the back of the rock.
  add(geometry) {
    this.hang(geometry).castShadow = true;
  }
  // Place in the net, 0..R, of a distance from the middle.
  column(v) {
    const { R, line } = this, t = Math.min(.9999, Math.abs(v) / line[R]);
    let a = Math.min(1, t / .17);
    for (let k = 0, step = 1; k < 12 && step > 1e-9; k++) {
      step = (a * .17 + a * a * a * .83 - t) / (.17 + 2.49 * a * a);
      a -= step;
    }
    return (Math.sign(v) * a + 1) / 2 * R;
  }
  // Height of the ground as drawn.
  height(x, z) {
    const { R, P } = this, u = this.column(x), v = this.column(z), i = Math.min(R - 1, u | 0), j = Math.min(R - 1, v | 0), f = u - i,
      q = v - j;
    const y = k => P[k * 3 + 1], a = j * (R + 1) + i, A = y(a), B = y(a + 1), C = y(a + R + 1), D = y(a + R + 2);
    return f + q < 1 ? A + (B - A) * f + (C - A) * q : D + (C - D) * (1 - f) + (B - D) * (1 - q);
  }
  // Ground of another kind around a point. what: 0 floor of a forest, 1 broken stone, 2 bare rock, 3 shade; much: 0..1.
  mark(x, z, radius, what, much = 1) {
    const { R, line, soil } = this, i1 = Math.ceil(this.column(x + radius)), j1 = Math.ceil(this.column(z + radius));
    for (let j = Math.floor(this.column(z - radius)); j <= j1; j++)
      for (let i = Math.floor(this.column(x - radius)); i <= i1; i++) {
        const far = Math.hypot(line[i] - x, line[j] - z) / radius, k = (j * (R + 1) + i) * 4 + what;
        if (far < 1.4)
          soil[k] = Math.max(soil[k], 255 * much * Math.min(1, (1.4 - far) / .6));
      }
  }
}
