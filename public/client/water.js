import * as THREE from 'three';
import { own } from './assets.js';
import { patch, wind } from './plants.js';

// One water for the sea, rivers, canals and pools. waves: how rough it is; shallow, deep: its colours over one metre of water and over ten.
const KIND = {
  sea: { waves: 1, shallow: '#3aa39c', deep: '#0b4a63' },
  gulf: { waves: .42, shallow: '#4cc0b6', deep: '#11718c' },
  river: { waves: .45, shallow: '#5b6446', deep: '#34412f' },
  harbour: { waves: .75, shallow: '#3f5a5c', deep: '#1d3a45' },
  canal: { waves: .26, shallow: '#1c3038', deep: '#0c1a22' },
  pool: { waves: .16, shallow: '#58b9bd', deep: '#2a8f9e' },
};
const CLOSE = 60;
const SIZE = 256;
let slopes = null;

// Slopes and height of a patch of waves that repeats: many sines of whole periods, most of them running one way.
function wavesMap() {
  if (!slopes) {
    const table = Float32Array.from({ length: SIZE }, (_, i) => Math.sin(i / SIZE * 2 * Math.PI)), d = new Uint8Array(SIZE * SIZE * 4),
      all = [];
    for (let i = 0; i < 44; i++) {
      const long = 2 + 26 * (i / 44) ** 1.5, a = .6 + Math.sin(i * 12.9898) * 1.25, x = Math.round(Math.cos(a) * long),
        y = Math.round(Math.sin(a) * long), l = Math.hypot(x, y) || 1;
      all.push([x, y, Math.round(i * 97.3) & 255, l ** -1.15, x / l, y / l, l]);
    }
    for (let y = 0, k = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++, k += 4) {
        let u = 0, v = 0, h = 0;
        for (const [kx, ky, shift, high, dx, dy, l] of all) {
          const at = kx * x + ky * y + shift, c = table[at + SIZE / 4 & SIZE - 1] * high * l * .11;
          h += table[at & SIZE - 1] * high;
          u += c * dx;
          v += c * dy;
        }
        d[k] = 128 + 100 * u;
        d[k + 1] = 128 + 100 * v;
        d[k + 2] = 128 + 46 * h;
        d[k + 3] = 255;
      }
    slopes = d;
  }
  return own(Object.assign(new THREE.DataTexture(slopes, SIZE, SIZE), {
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true, anisotropy: 8, needsUpdate: true,
  }));
}

// The water of a mesh that lies flat. bed: its corners know the depth in metres (attribute `bed`); without it the water is deep everywhere.
export function waterMaterial(kind, { low = false, bed = false } = {}) {
  const k = KIND[kind], m = new THREE.MeshLambertMaterial();
  m.userData.wet = !low;
  const U = { waves: { value: wavesMap() }, wind, shallow: { value: new THREE.Color(k.shallow) }, deep: { value: new THREE.Color(k.deep) } };
  return patch(m, `water${kind}${low}${bed}`, U, {
    common: ['', `
${bed ? 'attribute float bed;' : ''}
varying vec3 vPlace;`],
    project_vertex: ['', `
  vPlace = vec3((modelMatrix * vec4(transformed, 1.)).xz, ${bed ? 'bed' : '9.'});`],
  }, {
    common: ['', `
varying vec3 vPlace;
uniform sampler2D waves;
uniform float wind;
uniform vec3 shallow, deep;
vec3 waveN;
float rough, foam;`],
    lights_lambert_pars_fragment: ['', `
void lightOnWater(const in IncidentLight light, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 coat,
  const in LambertMaterial m, inout ReflectedLight r) {
  vec3 h = normalize(light.direction + v);
  float a = rough * rough, a2 = a * a, q = max(dot(n, h), 0.), d = q * q * (a2 - 1.) + 1.;
  float gloss = min(a2 / (d * d) * RECIPROCAL_PI, 60.) * (.02 + .98 * pow(clamp(1. - dot(v, h), 0., 1.), 5.)) * .8;
  r.directDiffuse += light.color * max(dot(n, light.direction), 0.) * (RECIPROCAL_PI * m.diffuseColor + gloss * (1. - foam));
}
#undef RE_Direct
#define RE_Direct lightOnWater`],
    map_fragment: `
  vec2 p = vPlace.xy;
  float t = wind, L = length(vViewPosition), swell = texture2D(waves, p / 310. + t * .0012).z;
  vec3 w1 = texture2D(waves, p / 41. + t * vec2(.010, .006)).xyz, w2 = texture2D(waves, vec2(p.y, -p.x) / 13.7 - t * vec2(.021, .013)).xyz,
    w3 = texture2D(waves, p.yx / 4.1 + t * vec2(.043, -.034)).xyz;
  vec2 lean = (w1.xy + w2.yx * vec2(1., -1.) + w3.yx) * 2. - vec2(3., 1.);
  float high = ${k.waves.toFixed(2)} * (.45 + 1.1 * swell);
  waveN = normalize(vec3(-lean.x * high * .55, 1. + L / 260., -lean.y * high * .55));
  rough = mix(.10, .42, smoothstep(20., 600., L));
  float metres = max(vPlace.z, 0.), dark = 1. - exp(-metres / 2.6);
  diffuseColor.rgb = mix(shallow, deep, dark) * (.80 + .45 * (w1.z + w2.z - 1.) * high + .25 * swell);
  foam = 0.;
  ${bed ? `float crest = w2.z * .5 + w3.z * .5, reach = metres * 6.5;
  float line = fract(reach / 17. + t * .055 + (w1.z - .5) * .22),
    roll = smoothstep(.0, .10, line) * smoothstep(.42, .12, line) * smoothstep(34., 6., reach);
  foam = max(smoothstep(.62, .40, crest) * roll, smoothstep(2.6, .0, reach + (w1.z - .5) * 7. + sin(t * .5) * .8))
    * smoothstep(-.1, .05, vPlace.z);
  foam = clamp(foam + smoothstep(.66, .78, crest) * smoothstep(12., 5., reach) * .6, 0., 1.);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .90, .90), foam);` : ''}`,
    normal_fragment_begin: 'vec3 normal = normalize((viewMatrix * vec4(waveN, 0.)).xyz), nonPerturbedNormal = normal;',
    // Far waves show their near sides: without the lift the water would mirror only the bright haze.
    opaque_fragment: [`
  vec3 eye = normalize(vViewPosition), above = (viewMatrix * vec4(0., 1., 0., 0.)).xyz, bounce = reflect(-eye, normal);
  bounce = normalize(bounce + above * max(0., .14 + .55 * rough - dot(bounce, above)));
  float shine = min(.02 + .98 * pow(clamp(1. - dot(eye, normal), 0., 1.), 5.), .46) * (1. - foam);
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
  outgoingLight = outgoingLight * (1. - shine) + getIBLRadiance(eye, normalize(eye + bounce), rough) * shine;
  #endif`, ''],
    fog_fragment: ['', `
  #ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(900., 3600., L) * .92);
  #endif`],
    dithering_fragment: ['', low ? '' : 'gl_FragColor.a = 1. - .88 * (1. - foam);'],
  });
}

// A sheet of water w x d metres around (x, z). height(x, z): the ground below; given only where it slopes into the water from the side of -z.
export function buildWater({ scene, kind, x, y, z, w, d, low, height }) {
  const cols = height ? (low ? 40 : 160) : 1, rows = height ? (low ? 24 : 64) : 1,
    g = new THREE.PlaneGeometry(w, d, cols, rows).rotateX(-Math.PI / 2);
  if (height) {
    const P = g.attributes.position, bed = new Float32Array(P.count);
    for (let j = 0, i = 0; j <= rows; j++)
      for (let k = 0; k <= cols; k++, i++) {
        // Small meshes at the beach, large ones out at sea.
        const q = j / rows, pz = -d / 2 + (q < .5 ? q * 2 * CLOSE : CLOSE + (d - CLOSE) * (q * 2 - 1) ** 3), px = P.getX(i);
        P.setZ(i, pz);
        bed[i] = q < .5 ? y - height(x + px, z + pz) : 14;
      }
    g.setAttribute('bed', new THREE.BufferAttribute(bed, 1));
    g.computeBoundingSphere();
  }
  const m = new THREE.Mesh(g, waterMaterial(kind, { low, bed: !!height }));
  m.position.set(x, y, z);
  m.receiveShadow = true;
  m.renderOrder = 1;
  scene.add(m);
  return m;
}
