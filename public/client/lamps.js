import * as THREE from 'three';

// Finds what gives light at dusk and night: lamps, signs and screens, by their glowing materials. Every source is a list of numbers:
// place, colour times strength (light sent straight ahead, for a surface of one square metre at one metre), height above the ground.
const CELL = 3;
const LEAST = .16;
const SMALL = 2.2;

const lum = (r, g, b) => r * .2126 + g * .7152 + b * .0722;
const linear = v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
const pictures = new WeakMap();
// Colours of a picture as a small table; sampled at (u, v) with v up.
function pixels(image) {
  if (!pictures.has(image)) {
    const n = 256, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    c.width = c.height = n;
    x.drawImage(image, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data;
    pictures.set(image, (u, v, out) => {
      const i = Math.min(n - 1, (u - Math.floor(u)) * n | 0), j = Math.min(n - 1, (1 - v + Math.floor(v)) * n | 0), k = (j * n + i) * 4;
      out[0] = linear(d[k] / 255);
      out[1] = linear(d[k + 1] / 255);
      out[2] = linear(d[k + 2] / 255);
      return out;
    });
  }
  return pictures.get(image);
}

// White without a picture is no lamp: such a material draws its lit windows in its own shader.
function glowOf(m) {
  const top = c => Math.max(c.r, c.g, c.b);
  if (m.isMeshBasicMaterial) {
    const lit = !m.transparent && m.blending === THREE.NormalBlending && (m.map || top(m.color) > .5);
    return lit ? { color: m.color, power: 1, map: m.map, sign: +m.defines?.SIGN || 0 } : null;
  }
  const lit = m.emissive && m.emissiveIntensity * top(m.emissive) > .6 && (m.emissiveMap || m.emissive.getHex() !== 0xffffff);
  return lit ? { color: m.emissive, power: m.emissiveIntensity, map: m.emissiveMap } : null;
}

// Lights the signs and lamps of a place, once for every material. signs: light of a sign against white paper.
export function kindle(things, { signs = 0 }) {
  for (const m of new Set(things.map(t => t.o.material).flat())) {
    const glow = glowOf(m);
    if (!glow || m.userData.lit)
      continue;
    // Read before the picture goes to the graphics card: see spare() in assets.js.
    if (glow.map?.image)
      pixels(glow.map.image);
    m.userData.lit = true;
    if (m.isMeshBasicMaterial && m.map && signs) {
      const read = pixels(m.map.image), c = [0, 0, 0];
      let mean = 0;
      for (let i = 0; i < 400; i++)
        mean += lum(...read((i % 20 + .5) / 20, (Math.floor(i / 20) + .5) / 20, c)) / 400;
      m.defines = { ...m.defines, SIGN: (signs * Math.min(1, .28 / Math.max(mean, .02))).toFixed(3) };
      m.needsUpdate = true;
    }
    else if (m.emissive && !m.emissiveMap)
      m.emissiveIntensity *= 3;
  }
}

// Triangles of one shape gathered into a few points: x, y, z, r, g, b, area.
function gather(g, glow) {
  const { position: P, uv: U, color: A } = g.attributes, ix = g.index, n = (ix || P).count, cells = new Map();
  const read = glow.map?.image && pixels(glow.map.image);
  const p = [0, 1, 2].map(() => new THREE.Vector3()), e = new THREE.Vector3(), f = new THREE.Vector3(), c = [1, 1, 1], t = glow.map;
  for (let i = 0; i < n; i += 3) {
    const v = [0, 1, 2].map(k => ix ? ix.getX(i + k) : i + k);
    v.forEach((q, k) => p[k].fromBufferAttribute(P, q));
    const area = e.subVectors(p[1], p[0]).cross(f.subVectors(p[2], p[0])).length() / 2, mid = p[0].add(p[1]).add(p[2]).divideScalar(3);
    if (!(area > 1e-5))
      continue;
    c[0] = c[1] = c[2] = 1;
    if (read) {
      const u = (U.getX(v[0]) + U.getX(v[1]) + U.getX(v[2])) / 3, w = (U.getY(v[0]) + U.getY(v[1]) + U.getY(v[2])) / 3;
      read(u * t.repeat.x + t.offset.x, w * t.repeat.y + t.offset.y, c);
    }
    const lit = k => glow.sign ? Math.pow(c[k] * tone[k], 1.6) * glow.sign : c[k] * tone[k];
    const tone = [glow.color.r * (A ? A.getX(v[0]) : 1), glow.color.g * (A ? A.getY(v[0]) : 1), glow.color.b * (A ? A.getZ(v[0]) : 1)];
    const k = `${Math.round(mid.x / CELL)},${Math.round(mid.y / CELL)},${Math.round(mid.z / CELL)}`, w = area * glow.power;
    const s = cells.get(k) || cells.set(k, [0, 0, 0, 0, 0, 0, 0]).get(k);
    s[0] += mid.x * area;
    s[1] += mid.y * area;
    s[2] += mid.z * area;
    s[3] += lit(0) * w;
    s[4] += lit(1) * w;
    s[5] += lit(2) * w;
    s[6] += area;
  }
  return [...cells.values()].map(s => [s[0] / s[6], s[1] / s[6], s[2] / s[6], s[3], s[4], s[5], s[6]]);
}

// things: [{ o: mesh, at: world matrices }]; ground(x, z): height of the street; lamps, thrown: see looks.js.
export function lampsOf(things, ground, { lamps, thrown = 1 }) {
  const out = [], m = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const { o, at } of things) {
    const glow = at && !Array.isArray(o.material) && glowOf(o.material);
    if (!glow || !o.geometry.attributes.position)
      continue;
    const points = gather(o.geometry, glow);
    for (let i = 0; i < at.length; i += 16) {
      m.fromArray(at, i);
      const s = m.getMaxScaleOnAxis() ** 2;
      for (const [x, y, z, r, g, b, area] of points) {
        v.set(x, y, z).applyMatrix4(m);
        const h = v.y - ground(v.x, v.z), l = lum(r, g, b) * s;
        if (area * s < LEAST || l < .02 || h < 1.2)
          continue;
        // A lantern is small but far brighter than the screen can show, so its strength comes from the light it should throw.
        const lantern = area * s < SMALL && h > 2.6 && h < 14 && !glow.map, grey = lum(r, g, b);
        const k = (lantern ? Math.max(1, lamps * h * h / l) : thrown) * s;
        // Its glass is amber, the light on the street is paler.
        const c = lantern ? [r, g, b].map(q => q * .45 + grey * .55) : [r, g, b];
        out.push(v.x, v.y, v.z, c[0] * k, c[1] * k, c[2] * k, h);
      }
    }
  }
  return new Float32Array(out);
}
