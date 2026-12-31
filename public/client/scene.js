import * as THREE from 'three';
import { getTrack } from '../shared/tracks.js';
import { lift, newPlace, place, smooth as ease } from '../shared/surface.js';
import { buildRoad } from './road.js';
import { Batch, BOX, CYL, CONE, M, seeded, canvasTex } from './kit.js';
import { freeTextures, own, pbr, photo } from './assets.js';
import { relief, growWild } from './wild.js';
import { Land } from './land.js';
import { buildWater } from './water.js';
import { Light } from './light.js';
import { LOOKS } from './looks.js';
import { Pack, sift } from './pack.js';
import { makeSky } from './sky.js';
import { camp } from './camp.js';
import { Town } from './city.js';
import * as paris from './paris.js';
import * as newyork from './newyork.js';
import * as tokyo from './tokyo.js';
import * as samarkand from './samarkand.js';
import * as dubai from './dubai.js';
import * as rio from './rio.js';

const CITY = { paris, newyork, tokyo, samarkand, dubai, rio };
// size: side of the ground square, m. w: road wetness. The light of the places is in looks.js.
const E = {
  samarkand: { sun: '#ffd9a6', si: 4.2, env: 1.0, el: .42, fog: 1500, ground: 'sand', gs: 5, gt: '#d8c3a0', walk: 1, own: 1 },
  paris: { sun: '#ffc592', si: 3.8, env: 1.4, el: .34, fog: 1100, ground: 'paving', gs: 5, gt: '#d2cdc2', walk: 1, own: 1, river: [7000, 150, 0, -152, -2.6, 'river'] },
  dubai: { sun: '#fff0d6', si: 4.6, env: 1.0, el: .7, fog: 2300, ground: 'sand', gs: 7, gt: '#e8c79a', rail: 'wall', hills: 14, walk: 1, own: 1, river: [560, 700, 770, 10, .6, 'gulf'] },
  tokyo: { sun: '#8ea6ff', si: .8, env: .42, el: .6, fog: 1000, ground: 'paving', gs: 6, gt: '#777b86', rail: 'wall', night: 1, w: .75, elevated: 1, own: 1, river: [60, 2600, -330, 0, -2.6, 'canal'] },
  newyork: { sun: '#ffcf9c', si: 4.0, env: 1.25, el: .62, fog: 1300, ground: 'paving', gs: 6, gt: '#bdbbb6', walk: 1, w: .35, own: 1, river: [700, 5200, -625, 0, -3, 'harbour'] },
  alps: { sun: '#ffe2bd', si: 6.6, env: 1.45, el: .52, turn: -2.168, size: 11200, fog: 15000, ground: 'grass', gs: 6, gt: '#a4b884', rail: 'steel', hills: 70, wild: 1, w: .8, mist: 1, far: 1 },
  monument: { sun: '#ffd0a0', si: 5.2, env: 1.15, el: .42, size: 11200, fog: 14000, far: 1, wild: 1, ground: 'redsoil', gs: 6, gt: '#d6a486', rail: 'steel', hills: 10 },
  rio: { sun: '#fff1d6', si: 5.0, env: 1.1, el: .75, size: 11200, fog: 13000, far: 1, wild: 1, w: .15, ground: 'grass', gs: 6, gt: '#9db57c', hills: 36, sea: 212, own: 1 },
};

// Granite domes across the bay of Rio: x, z, radius, height, share of the radius that is bare rock. Jungle covers the rest.
const DOMES = [[838, 322, 98, 238, .82], [768, 356, 72, 118, .55], [922, 350, 92, 92, .3], [640, 408, 96, 58, .1], [1080, 490, 140, 150, .6]];

const std = o => new THREE.MeshStandardMaterial(o);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => {
  v = clamp((v - a) / (b - a), 0, 1);
  return v * v * (3 - 2 * v);
};

const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const vn = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};

const fbm = (x, y, o = 5) => {
  let s = 0, a = .5;
  for (let i = 0; i < o; i++) {
    s += a * vn(x, y);
    x = x * 2.03 + 17;
    y = y * 2.03 + 9;
    a *= .5;
  }
  return s;
};

function normalFrom(cv, k = 2) {
  const w = cv.width, h = cv.height, s = cv.getContext('2d').getImageData(0, 0, w, h).data, c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d'), d = x.createImageData(w, h), g = (i, j) => s[(((j + h) % h) * w + (i + w) % w) * 4] / 255;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = (g(i - 1, j) - g(i + 1, j)) * k, b = (g(i, j + 1) - g(i, j - 1)) * k, l = Math.hypot(a, b, 1), o = (j * w + i) * 4;
      d.data[o] = (a / l * .5 + .5) * 255;
      d.data[o + 1] = (b / l * .5 + .5) * 255;
      d.data[o + 2] = (1 / l * .5 + .5) * 255;
      d.data[o + 3] = 255;
    }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return own(t);
}

// Facades: 8 bays by 8 floors, colour + height + roughness + lit windows drawn together over a photo of the wall.
function facade(kind, night) {
  const N = 8;
  const W = 1024;
  const C = W / N;
  const r = seeded(kind.length * 7 + 3);
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = c.height = W;
    return [c, c.getContext('2d', { willReadFrequently: true })];
  };
  const [cc, x] = mk();
  const [hc, h] = mk();
  const [rc, q] = mk();
  const [ec, e] = mk();
  const wall = { mud: 'plaster', favela: 'plaster', stone: 'blocks', brick: 'brick', office: 'plaster' }[kind];
  const P = wall && photo(wall);
  h.fillStyle = '#999';
  h.fillRect(0, 0, W, W);
  q.fillStyle = 'rgb(255,220,0)';
  q.fillRect(0, 0, W, W);
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, W);
  if (P) {
    const n = kind === 'brick' ? 4 : 2;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        x.drawImage(P, i * W / n, j * W / n, W / n, W / n);
  }
  if (kind === 'glass') {
    x.fillStyle = '#8c959b';
    x.fillRect(0, 0, W, W);
  }
  if (kind === 'stone') {
    x.fillStyle = '#d9ccb4c0';
    x.fillRect(0, 0, W, W);
  }
  if (kind === 'mud') {
    x.fillStyle = '#c4a27a70';
    x.fillRect(0, 0, W, W);
  }
  if (kind === 'office') {
    x.fillStyle = '#8a8d94b0';
    x.fillRect(0, 0, W, W);
  }
  if (kind === 'favela') {
    x.fillStyle = '#ece6dbb0';
    x.fillRect(0, 0, W, W);
  }
  for (let k = 0; k < 160; k++) {
    const X = r() * W, w = 2 + r() * 16, g = x.createLinearGradient(0, 0, 0, W);
    g.addColorStop(0, `rgba(30,24,18,${r() * .16})`);
    g.addColorStop(1, 'rgba(30,24,18,0)');
    x.fillStyle = g;
    x.fillRect(X, r() * W * .7, w, W * (.1 + r() * .3));
  }
  const [fw, fh] = { mud: [.30, .42], stone: [.40, .64], glass: [.95, .86], office: [.84, .50], brick: [.42, .56], favela: [.40, .42] }[kind];
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      if (kind === 'mud' && r() < .28 || kind === 'favela' && r() < .22)
        continue;
      const w = C * fw;
      const hh = C * fh;
      const X = i * C + (C - w) / 2;
      const Y = j * C + (C - hh) * .46;
      const lit = r() < (night ? .34 : kind === 'glass' ? 0 : .03);
      const warm = ['#ffd79a', '#ffe9c8', '#dfe9ff', '#ffc27a'][r() * 4 | 0];
      if (kind !== 'glass' && kind !== 'office') {
        x.fillStyle = kind === 'stone' ? '#e6dcc8' : kind === 'brick' ? '#b9ad9a' : '#a58a68';
        x.fillRect(X - 6, Y - 8, w + 12, hh + 14);
        h.fillStyle = '#c4c4c4';
        h.fillRect(X - 6, Y - 8, w + 12, hh + 14);
        h.fillStyle = '#e8e8e8';
        h.fillRect(X - 9, Y + hh, w + 18, 7);
      }
      const g = x.createLinearGradient(0, Y, 0, Y + hh), v = kind === 'glass' ? 105 + r() * 45 : 14 + r() * 26;
      g.addColorStop(0, `rgb(${v * .8},${v},${v * 1.2})`);
      g.addColorStop(1, `rgb(${v * 1.4},${v * 1.45},${v * 1.5})`);
      x.fillStyle = g;
      x.fillRect(X, Y, w, hh);
      if (!lit && r() < .55 && kind !== 'glass') {
        x.fillStyle = `rgba(215,205,185,${.25 + r() * .4})`;
        const s = r() * .5;
        x.fillRect(X, Y, w * (.12 + s * .4), hh);
        x.fillRect(X + w * (.88 - s * .4), Y, w * (.12 + s * .4), hh);
      }
      h.fillStyle = kind === 'glass' ? '#8d8d8d' : '#3c3c3c';
      h.fillRect(X, Y, w, hh);
      q.fillStyle = 'rgb(255,18,' + (kind === 'glass' ? 235 : 60) + ')';
      q.fillRect(X, Y, w, hh);
      if (lit) {
        const L = e.createLinearGradient(0, Y, 0, Y + hh);
        L.addColorStop(0, warm);
        L.addColorStop(1, '#3a2a18');
        e.fillStyle = L;
        e.fillRect(X, Y, w, hh);
        e.fillStyle = '#0009';
        if (r() < .6)
          e.fillRect(X + w * r() * .6, Y + hh * .5, w * .25, hh * .5);
      }
      x.fillStyle = h.fillStyle = kind === 'stone' ? '#ddd6c8' : '#26282b';
      const bars = { stone: 2, brick: 2, office: 3, glass: 2, mud: 2, favela: 2 }[kind];
      for (let b = 1; b < bars; b++) {
        x.fillRect(X + w * b / bars - 1.5, Y, 3, hh);
        e.fillStyle = '#000';
        e.fillRect(X + w * b / bars - 1.5, Y, 3, hh);
      }
      if (kind === 'brick' || kind === 'stone') {
        x.fillRect(X, Y + hh * .42, w, 3);
        e.fillRect(X, Y + hh * .42, w, 3);
      }
      if (kind === 'stone' && j % 2 === 0) {
        x.fillStyle = '#17181a';
        for (let b = 0; b < 13; b++)
          x.fillRect(X - 10 + b * (w + 20) / 12, Y + hh * .68, 2, hh * .32);
        x.fillRect(X - 11, Y + hh * .67, w + 22, 3);
      }
      if ((kind === 'favela' || kind === 'brick') && r() < .14) {
        x.fillStyle = '#b9bbb8';
        x.fillRect(X + 4, Y + hh + 9, w * .55, 15);
        x.fillStyle = '#555';
        x.fillRect(X + 8, Y + hh + 12, w * .3, 9);
        h.fillStyle = '#fff';
        h.fillRect(X + 4, Y + hh + 9, w * .55, 15);
      }
      if (r() < .5 && P) {
        const d = x.createLinearGradient(0, Y + hh, 0, Y + hh + C * .3);
        d.addColorStop(0, '#1a140e30');
        d.addColorStop(1, '#1a140e00');
        x.fillStyle = d;
        x.fillRect(X, Y + hh + 6, w, C * .3);
      }
    }
  if (kind === 'stone' || kind === 'brick')
    for (let j = 0; j < N; j += 2) {
      x.fillStyle = '#0000001c';
      x.fillRect(0, j * C + C - 5, W, 5);
      h.fillStyle = '#d2d2d2';
      h.fillRect(0, j * C + C - 9, W, 6);
    }
  const t = (c, s) => {
    const o = new THREE.CanvasTexture(c);
    o.wrapS = o.wrapT = THREE.RepeatWrapping;
    o.anisotropy = 8;
    if (s)
      o.colorSpace = THREE.SRGBColorSpace;
    return own(o);
  };
  const R = t(rc);
  return std({ map: t(cc, 1), normalMap: normalFrom(hc, 3.2), roughnessMap: R, metalnessMap: R, roughness: 1, metalness: 1, emissive: '#fff', emissiveMap: t(ec, 1), emissiveIntensity: night ? 1.05 : .5, vertexColors: true, envMapIntensity: night ? 1.6 : 1 });
}

export function buildScene(id, quality, S, renderer) {
  const tr = getTrack(id);
  const e = E[id];
  const scene = new THREE.Scene();
  const low = quality === 'low';
  Town.low = low;
  const look = LOOKS[id], heaven = makeSky(look, S.clouds), sunDir = heaven.dir, sky = heaven.mesh, envRT = heaven.env(renderer);
  scene.environment = envRT.texture;
  scene.fog = new THREE.Fog(new THREE.Color(...heaven.haze.base), look.far * .35, look.far);
  const sun = new THREE.DirectionalLight(heaven.sun, look.power);
  scene.add(sky, sun, sun.target);
  const CELL = 40, near = new Map(), number = (i, j) => (i + 512) * 1024 + j + 512, edge = [1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < tr.N; i += 2) {
    const x = Math.floor(tr.X[i] / CELL), z = Math.floor(tr.Z[i] / CELL), k = number(x, z);
    near.get(k)?.push(i) || near.set(k, [i]);
    edge.splice(0, 4, Math.min(edge[0], x), Math.max(edge[1], x), Math.min(edge[2], z), Math.max(edge[3], z));
  }
  const dist = (x, z) => {
    let b = 1e18, k = 0;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    // Beyond these cells all five rings are empty.
    const rings = cx < edge[0] - 4 || cx > edge[1] + 4 || cz < edge[2] - 4 || cz > edge[3] + 4 ? 0 : 5;
    for (let R = 0; R < rings; R++) {
      for (let i = cx - R; i <= cx + R; i++)
        for (let j = cz - R; j <= cz + R; j++)
          if (Math.max(Math.abs(i - cx), Math.abs(j - cz)) === R)
            for (const q of near.get(number(i, j)) || []) {
              const d = (tr.X[q] - x) ** 2 + (tr.Z[q] - z) ** 2;
              if (d < b) {
                b = d;
                k = q;
              }
            }
      if (b < (R * CELL) ** 2)
        return [Math.sqrt(b), k];
    }
    for (let i = 0; i < tr.N; i += 6) {
      const d = (tr.X[i] - x) ** 2 + (tr.Z[i] - z) ** 2;
      if (d < b) {
        b = d;
        k = i;
      }
    }
    return [Math.sqrt(b), k];
  };
  // Wild tracks: here and there the hillside is cut away beside the road. k may lie between two nodes.
  const hewn = (k, side) => {
    const n = vn(k * tr.ds * .011 + (side > 0 ? 40 : 0), side > 0 ? 10 : 3);
    return id === 'monument' ? smooth(.62, .80, n) * 8
      : smooth(.50, .74, n) * 13 * (e.sea ? 1 - smooth(40, 90, tr.Z[Math.round(k + tr.N) % tr.N]) : 1);
  };
  // The noise does not repeat after a lap: the last nodes turn into what would come before node 0, or the rock at the start line would end as if sliced.
  const cut = (k, side) => {
    const end = smooth(tr.N - 14, tr.N, k);
    return end ? hewn(k, side) * (1 - end) + hewn(k - tr.N, side) * end : hewn(k, side);
  };
  const here = newPlace();
  const bank = (x, z, d, k) => {
    place(tr, x, z, k, here);
    return cut(here.i + here.f, here.d) * smooth(tr.wall + 4, tr.wall + 10, d) * Math.exp(-Math.max(0, d - tr.wall - 16) / 70);
  };
  const plan = CITY[id]?.plan?.(tr);
  const dome = (x, z) => DOMES.reduce((top, [cx, cz, r, h]) => {
    const dx = x - cx, dz = (z - cz) * 1.2;
    if (Math.hypot(dx, dz) > r * 2.8)
      return top;
    const a = Math.atan2(dz, dx), wide = 1 + .13 * Math.sin(a * 2 + cx) + .06 * Math.sin(a * 5 + cz);
    const q = Math.hypot(dx, dz) / (r * wide) * (.90 + .22 * fbm(x * .014, z * .014, 4));
    return Math.max(top, q < 1 ? 34 + (h - 34) * Math.pow(1 - q ** 2.2, .66) : 34 * smooth(2.1, 1, q));
  }, 0);
  const base = (x, z, y, d) => {
    let h = y * Math.exp(-d / (e.hills ? 200 : 90));
    if (id === 'alps') {
      h += (fbm(x * .006, z * .006) - .25) * e.hills * smooth(16, 260, d) * 1.5;
      h += relief(id, x, z) - 16;
    }
    if (id === 'rio')
      h += Math.max(0, fbm(x * .006 + 4, z * .006) - .25) * e.hills * 2.0 * smooth(30, 220, d) * smooth(1000, 520, Math.hypot(x, z));
    if (id === 'dubai') {
      // Dunes rise slowly with the wind and drop steeply behind a sharp crest; the far ones close the horizon.
      const a = (x * .017 + fbm(x * .01, z * .01) * 3.4 + z * .006) / Math.PI, t = a - Math.floor(a);
      h += (Math.pow(t < .7 ? t / .7 : (1 - t) / .3, 1.35) * 12 + fbm(x * .012, z * .012) * 9) * smooth(-60, 40, z) * (1 + 1.4 * smooth(150, 700, d));
    }
    if (id === 'monument')
      h += fbm(x * .008, z * .008) * e.hills + relief(id, x, z);
    if (e.sea)
      h = h * (1 - smooth(e.sea - 45, e.sea, z)) - 7 * smooth(e.sea - 28, e.sea + 20, z) + relief(id, x, z) + dome(x, z);
    return h;
  };
  // Far from the road the ground follows a blend of all road heights, so it has no steps where the nearest road changes.
  const blend = (x, z) => {
    let a = 0, w = 0;
    for (let i = 0; i < tr.N; i += 7) {
      const q = 1 / ((tr.X[i] - x) ** 2 + (tr.Z[i] - z) ** 2 + 40) ** 2;
      a += tr.Y[i] * q;
      w += q;
    }
    return a / w;
  };
  const height = (x, z, q = dist(x, z)) => {
    const h = ground(x, z, q);
    return plan?.level ? plan.level(x, z, h, q[0], q[1]) : h;
  };
  const ground = (x, z, q) => {
    if (e.elevated)
      return -plan.dip(x, z);
    const [d, k] = q;
    const far = smooth(tr.wall + 2, tr.wall + 16, d);
    const y1 = tr.Y[k] + lift(tr, k, (x - tr.X[k]) * -tr.TZ[k] + (z - tr.Z[k]) * tr.TX[k]) * (1 - ease(40, 120, d));
    const y = far ? y1 * (1 - far) + blend(x, z) * far : y1;
    const o = e.walk ? .32 : .55;
    return y - o + (base(x, z, y, d) - y + o) * smooth(tr.wall + (e.walk ? 12 : 4), tr.wall + (e.hills ? 60 : 26), d) + (e.wild ? bank(x, z, d, k) : 0) - (plan?.dip ? plan.dip(x, z) : 0);
  };
  const land = e.wild ? new Land({ scene, tr, id, size: e.size, low, height, dist, sea: e.sea }) : null;
  if (e.sea)
    for (const [x, z, r, , bare] of DOMES)
      land.mark(x, z, r * bare, 2);
  // Ground of a town: paving or sand, with a large-scale tint to hide tiling.
  if (!land) {
    const R = low ? 150 : 300;
    const size = 5200;
    const g = new THREE.PlaneGeometry(size, size, R, R).rotateX(-Math.PI / 2);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const w = v => {
        const t = v / (size / 2), a = Math.abs(t);
        // Dubai needs its small meshes out where the dunes are, the others in the middle.
        return Math.sign(t) * (id === 'dubai' ? a * .3 + a ** 5 * .7 : a * .17 + a ** 3 * .83) * size / 2;
      };
      const x = w(P.getX(i));
      const z = w(P.getZ(i));
      P.setXYZ(i, x, height(x, z), z);
    }
    g.computeVertexNormals();
    const G = pbr(e.ground);
    const m = std({ color: e.gt, roughness: 1, map: G.map, normalMap: G.normalMap, normalScale: new THREE.Vector2(1.2, 1.2) });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = position.xz / ${e.gs.toFixed(1)};\nvNormalMapUv = vMapUv;`).replace('#include <project_vertex>', '#include <project_vertex>\nwP = transformed;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;').replace('#include <map_fragment>', `
  vec3 large = texture2D(map, wP.xz * .0021).rgb;
  diffuseColor.rgb *= mix(texture2D(map, vMapUv).rgb, texture2D(map, vMapUv * .23 + .4).rgb, .42) * (.62 + dot(large, vec3(.9)));`);
      // The wind lays dunes in ripples; they fade out before they would flicker.
      if (id === 'dubai')
        s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  float across = dot(wP.xz, vec2(.83, .56)) * 8.5 + texture2D(map, wP.xz * .011).g * 26. + texture2D(map, wP.xz * .047).g * 9.;
  float seen = 1. - smoothstep(.3, 1.2, fwidth(across)), ripple = sin(across) + .35 * sin(across * 2. + 1.);
  diffuseColor.rgb *= 1. + .09 * ripple * seen;
  normal = normalize(normal + (viewMatrix * vec4(.83, 0., .56, 0.)).xyz * cos(across) * .30 * seen);`);
    };
    m.customProgramCacheKey = () => 'town' + id;
    const t = new THREE.Mesh(g, m);
    t.receiveShadow = true;
    scene.add(t);
  }
  let water = null;
  if (e.sea)
    water = buildWater({ scene, kind: 'sea', x: 0, y: -1.2, z: e.sea + 1970, w: 7000, d: 4000, low, height: (x, z) => land.height(x, z) });
  if (e.river) {
    const [w, d, x, z, y, kind] = e.river;
    water = buildWater({ scene, kind, x, y, z, w, d, low });
  }
  // Road ribbons; u runs across in 0..1, v along in metres / per
  const ribbon = (rows, mat, per, cast) => {
    const p = [], u = [], ix = [], reps = Math.round(tr.len / per), n = rows.length;
    for (let i = 0; i <= tr.N; i++) {
      const j = i % tr.N;
      for (const [d, dy, uu] of rows) {
        p.push(tr.X[j] - tr.TZ[j] * d, tr.Y[j] + lift(tr, j, d) + dy, tr.Z[j] + tr.TX[j] * d);
        u.push(uu, i / tr.N * reps);
      }
    }
    for (let i = 0; i < tr.N; i++)
      for (let k = 0; k < n - 1; k++) {
        const a = i * n + k, b = a + 1, c = a + n, d = c + 1;
        ix.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.castShadow = !!cast;
    scene.add(m);
    return m;
  };
  const W = tr.wall;
  const road = buildRoad({ scene, tr, id, low, night: e.night, envMapIntensity: e.night ? 3.2 : 1 });
  if (e.elevated)
    ribbon([[W + .58, -1.7, 0], [-W - .58, -1.7, 6]], std({ ...pbr('concrete'), side: 2 }), 4);
  const B = {};
  const bt = k => B[k] ||= new Batch();
  const at = (i, d) => {
    i = ((i % tr.N) + tr.N) % tr.N;
    return [tr.X[i] - tr.TZ[i] * d, tr.Y[i] + lift(tr, i, d), tr.Z[i] + tr.TX[i] * d, Math.atan2(tr.TX[i], tr.TZ[i])];
  };
  // Circles where something stands: [x, z, radius]. Everybody adds to the list; it is sorted into squares of the map when somebody asks.
  const taken = e.own ? [] : [...road.feet], squares = new Map(), SQUARE = 16;
  let sorted = 0;
  const around = (x, z, r, fn) => {
    for (let i = Math.floor((x - r) / SQUARE); i <= Math.floor((x + r) / SQUARE); i++)
      for (let j = Math.floor((z - r) / SQUARE); j <= Math.floor((z + r) / SQUARE); j++)
        if (fn(i * 4096 + j))
          return true;
    return false;
  };
  const stands = (x, z, r) => {
    for (; sorted < taken.length; sorted++) {
      const q = taken[sorted];
      around(...q, k => {
        squares.get(k)?.push(q) || squares.set(k, [q]);
      });
    }
    return around(x, z, r, k => squares.get(k)?.some(q => (q[0] - x) ** 2 + (q[1] - z) ** 2 < (q[2] + r) ** 2));
  };
  const free = (x, z, r, g = 3) => dist(x, z)[0] > W + r + g && !stands(x, z, r);
  const sites = [];
  const wallBox = (k, x, y, z, a, w, hh, d, col, u) => {
    const g = BOX.clone(), uv = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const side = Math.abs(n.getX(i)) > .5 ? d : w;
      uv.setXY(i, uv.getX(i) * side / u, Math.abs(n.getY(i)) > .5 ? 0 : uv.getY(i) * hh / u);
    }
    bt(k).add(g, M(x, y, z, a, w, hh, d), col);
  };
  const landmark = (x, z, r, fn) => {
    sites.push({ x, z, r, clear: dist(x, z)[0] - W });
    taken.push([x, z, r]);
    fn(x, height(x, z), z);
  };
  // A storey of an iron tower, q wide: a truss under the deck, a railing, posts, a roof and lamps behind them.
  const gallery = (x, y, z, q, col) => {
    for (const [up, w, h] of [[2.5, q, .45], [7.2, q * .97, .4], [7.6, q * .72, 1.3]])
      bt('iron').add(BOX, M(x, y + up, z, 0, w, h, w), col);
    bt('glow').add(BOX, M(x, y + 2.95, z, 0, q * .66, 4.2, q * .66), '#4a2f14');
    const posts = Math.round(q / 2.7);
    for (let s = 0; s < 4; s++) {
      const side = M(x, y, z, s * Math.PI / 2);
      const put = (k, g, m, c = col, uv) => bt(k).add(g, side.clone().multiply(m), c, uv);
      put('lattice', new THREE.PlaneGeometry(q, 3.4), M(0, .8, q * .49), col, [Math.round(q / 3.4), 1]);
      put('lattice', new THREE.PlaneGeometry(q, 1.3), M(0, 3.55, q / 2), col, [Math.round(q / 1.3), 1]);
      put('iron', BOX, M(0, 4.15, q / 2, 0, q, .14, .16));
      put('iron', BOX, M(0, -.95, q * .49, 0, q, .3, .4));
      put('glow', BOX, M(0, 2.35, q / 2 + .1, 0, q, .16, .12), '#8a5a26');
      for (let k = 0; k <= posts; k++) {
        const X = (k / posts - .5) * q * .97;
        put('iron', BOX, M(X, 2.9, q * .485, 0, .22, 4.3, .22));
        put('iron', BOX, M(X, .95, 0, 0, .3, 1.5, q * .97));
      }
      for (let k = 1; k < 6; k++)
        put('iron', BOX, M((k / 6 - .5) * q * .66, 2.95, q * .332, 0, .5, 4.2, .1));
    }
  };
  const tower = (x, y, z, H, R, c1, c2, stops) => {
    const prof = t => R * (.05 + .95 * Math.pow(1 - t, 2.5)), n = 26;
    for (let i = 0; i < n; i++) {
      const a = i / n;
      const b = (i + 1) / n;
      const r0 = prof(a);
      const r1 = prof(b);
      const y0 = y + a * H;
      const hh = H / n;
      const col = c2 && (i >> 2) % 2 ? c2 : c1;
      const leg = a < .36;
      const f = leg ? .27 : 1;
      const parts = leg ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : [[0, 0]];
      for (const [sx, sz2] of parts) {
        const w0 = r0 * f;
        const w1 = r1 * f;
        const g = new THREE.CylinderGeometry(w1 * Math.SQRT2, w0 * Math.SQRT2, hh, 4, 1, true).rotateY(Math.PI / 4);
        const p = g.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const o = p.getY(k) > 0 ? r1 - w1 : r0 - w0;
          p.setX(k, p.getX(k) + sx * o);
          p.setZ(k, p.getZ(k) + sz2 * o);
        }
        bt('lattice').add(g, M(x, y0 + hh / 2, z), col, [4 * Math.max(1, Math.round(w0 * 2 / hh)), 1]);
        for (const cx of [-1, 1])
          for (const cz of [-1, 1]) {
            const p0 = new THREE.Vector3(sx * (r0 - w0) + cx * w0, 0, sz2 * (r0 - w0) + cz * w0);
            const p1 = new THREE.Vector3(sx * (r1 - w1) + cx * w1, hh, sz2 * (r1 - w1) + cz * w1);
            const d = p1.clone().sub(p0);
            const th = Math.max(.12, w0 * .05);
            bt('iron').add(BOX, new THREE.Matrix4().compose(p0.add(new THREE.Vector3(x, y0, z)), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(th, d.length(), th)), col);
          }
      }
    }
    for (const t of stops) {
      const q = prof(t) * 2.35;
      if (!c2 && q > 8) {
        gallery(x, y + t * H, z, q, c1);
        continue;
      }
      bt('iron').add(BOX, M(x, y + t * H, z, 0, q, H * .014, q), c1);
      bt('iron').add(BOX, M(x, y + t * H + H * .014, z, 0, q * .8, H * .018, q * .8), c1);
    }
    bt('iron').add(CYL, M(x, y + H, z, 0, .35, H * .09, .35), c1);
  };
  if (id === 'samarkand')
    landmark(75, -45, 74, () => { });
  if (id === 'paris') {
    landmark(-35, 42, 40, (x, y, z) => {
      tower(x, y, z, 185, 31, '#6d5540', null, [.2, .42, .93]);
      // Arches between the feet: two bows with a web of struts.
      for (const s of [0, 1])
        for (const q of [-1, 1]) {
          const m = M(x + (s ? q * 25 : 0), y + 10, z + (s ? 0 : q * 25), s * Math.PI / 2);
          for (const [r, thick] of [[17.7, .42], [14.9, .32]])
            bt('iron').add(new THREE.TorusGeometry(r, thick, 6, 40, Math.PI), m, '#6d5540');
          for (let k = 1; k < 44; k++) {
            const a = k / 44 * Math.PI;
            bt('iron').add(BOX, m.clone().multiply(M(Math.cos(a) * 14.9, Math.sin(a) * 14.9, 0, 0, .2, 2.9, .34, 0, a - Math.PI / 2 + (k % 2 ? .35 : -.35))), '#6d5540');
          }
        }
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          wallBox('blocks', x + a * 27, y - 1, z + b * 27, 0, 17, 4, 17, '#cfc3ab', 5);
    });
  }
  if (id === 'dubai')
    landmark(-8, -22, 42, () => { });
  if (id === 'tokyo') {
    landmark(-12, -10, 34, (x, y, z) => {
      tower(x, y, z, 150, 25, '#c8401f', '#d9d6cf', [.42, .74]);
      for (const t of [.42, .74])
        bt('facade').add(BOX, M(x, y + t * 150 + 2, z, 0, 25 * (.05 + .95 * (1 - t) ** 2.5) * 2.2, 5, 25 * (.05 + .95 * (1 - t) ** 2.5) * 2.2), '#fff', [1, .15]);
    });
    const m = new THREE.Mesh(new THREE.ConeGeometry(1500, 720, 60, 1, true), new THREE.MeshBasicMaterial({ color: '#0d1222', fog: false }));
    m.position.set(-1500, 250, 4300);
    scene.add(m);
  }
  if (id === 'newyork')
    landmark(186, 92, 38, (x, y, z) => {
      let yy = y;
      for (const [w, hh] of [[64, 36], [50, 48], [38, 92], [27, 40], [17, 18]]) {
        wallBox('facade2', x, yy, z, 0, w, hh, w, '#e8dfd0', 28);
        wallBox('concrete', x, yy + hh, z, 0, w + .8, 1.2, w + .8, '#bdb3a2', 4);
        yy += hh;
      }
      bt('metal').add(CYL, M(x, yy, z, 0, 5, 13, 5));
      bt('metal').add(CONE, M(x, yy + 13, z, 0, 1.5, 48, 1.5));
    });
  const buttes = id === 'monument' ? [
    [-190, 20, 34, 100], [250, -40, 40, 118], [-560, -260, 60, 180], [560, 260, 66, 190], [40, -330, 48, 140], [-170, 480, 62, 175],
    // Needles beside the large ones, and tables on the horizon where the real valley is empty.
    [-262, -330, 9, 74], [-284, -318, 6, 52], [668, 60, 10, 84], [1820, -612, 230, 185], [2460, 120, 120, 235], [2330, 420, 34, 190],
    [1800, 900, 330, 165], [2170, -1840, 300, 230], [1180, 1380, 150, 180]] : [];
  for (const [x, z, r] of buttes)
    landmark(x, z, r * 2.1, () => { });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const streets = [];
  // Palms of the city files; all trees are drawn in wild.js.
  const scatter = (_, spots) => streets.push(...spots.map(([x, y, z, s], i) => [x, y, z, s, id === 'dubai' ? 'date' : i % 5 < 2 ? 'royal' : i % 5 < 4 ? 'coconut' : 'coconut1']));
  // Trackside furniture
  if (e.night)
    for (let i = 0; i < tr.N; i += Math.round(36 / tr.ds))
      for (const s of [-1, 1]) {
        const [x, y, z, a] = at(i + (s > 0 ? 6 : 0), s * (W + 1.3));
        const ix = Math.cos(a) * s, iz = -Math.sin(a) * s;
        // Where the railway of Tokyo crosses, its girders leave no room for a lamp.
        if (y > 4.5 && Math.abs(x + ix * 2.7 + 95) < 5.5)
          continue;
        bt('iron').add(new THREE.CylinderGeometry(.06, .11, 9, 10).translate(0, 4.5, 0), M(x, y, z), '#2b2e31');
        bt('iron').add(new THREE.CylinderGeometry(.05, .05, 2.6, 8).translate(0, 1.3, 0), new THREE.Matrix4().compose(V(x, y + 8.9, z), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(ix, .16, iz).normalize()), V(1, 1, 1)), '#2b2e31');
        bt('iron').add(BOX, M(x + ix * 2.7, y + 9.28, z + iz * 2.7, a, .95, .14, .34), '#2b2e31');
        bt('glow').add(BOX, M(x + ix * 2.7, y + 9.24, z + iz * 2.7, a, .8, .04, .26), '#ffdcae');
      }
  if (e.elevated)
    for (let i = 0; i < tr.N; i += 10) {
      const [x, y, z, a] = at(i, 0);
      wallBox('concrete', x, 0, z, a, 4.4, y - 3, 2.4, '#8f9094', 4);
      wallBox('concrete', x, y - 3, z, a, W * 1.7, 1.4, 2.6, '#8f9094', 4);
    }
  const vc = { vertexColors: true };
  const latt = canvasTex(256, 256, x => {
    x.clearRect(0, 0, 256, 256);
    x.strokeStyle = '#fff';
    x.lineWidth = 15;
    x.strokeRect(0, 0, 256, 256);
    x.lineWidth = 10;
    for (const [a, b] of [[0, 0], [128, 0], [0, 128], [128, 128]]) {
      x.strokeRect(a, b, 128, 128);
      x.beginPath();
      x.moveTo(a, b);
      x.lineTo(a + 128, b + 128);
      x.moveTo(a + 128, b);
      x.lineTo(a, b + 128);
      x.stroke();
    }
  });
  // Upright neon signs: invented Latin names, one letter under another.
  const signs = () => canvasTex(1536, 1024, x => {
    x.fillStyle = '#050506';
    x.fillRect(0, 0, 1536, 1024);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    ['ORBIT', 'NOVA 24', 'RAMEN', 'VELVET', 'HOTEL', 'ARCADE'].forEach((n, k) => {
      x.strokeStyle = x.fillStyle = '#fff';
      x.lineWidth = 9;
      x.strokeRect(k * 256 + 16, 14, 224, 996);
      const h = 930 / n.length;
      x.font = `800 ${Math.min(196, h * 1.12)}px "Sofia Sans Extra Condensed", sans-serif`;
      [...n].forEach((c, i) => x.fillText(c, k * 256 + 128, 48 + h * (i + .54)));
    });
  }, false);
  const tiles = () => {
    const h2 = canvasTex(512, 512, x => {
      const n = 16, s = 32, C = ['#0f5f78', '#173a6b', '#c9b88e', '#1d8b91', '#d9cba6'];
      x.fillStyle = '#b99f72';
      x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const a = Math.min(i % 8, 8 - i % 8), b = Math.min(j % 8, 8 - j % 8), k = (a * a + b * 3 + a * b) % 7;
          x.fillStyle = C[k % 5];
          if (k > 4)
            continue;
          x.save();
          x.translate(i * s + 16, j * s + 16);
          x.rotate((a + b) % 2 ? Math.PI / 4 : 0);
          x.fillRect(-10.5, -10.5, 21, 21);
          x.fillStyle = '#ffffff20';
          x.fillRect(-10.5, -10.5, 21, 5);
          x.restore();
        }
    });
    return std({ map: h2, roughness: .32, ...vc, side: 2 });
  };
  const mats = { plain: () => std(vc), iron: () => std({ ...vc, metalness: .55, roughness: .55 }), metal: () => std({ color: '#c6ccd0', metalness: 1, roughness: .28 }), dark: () => std({ ...vc, roughness: .8 }), blue: () => std({ ...vc, roughness: .5 }), lattice: () => std({ ...vc, map: latt, alphaTest: .35, side: 2, metalness: .4, roughness: .6, emissive: e.night ? '#ff5a24' : id === 'paris' ? '#6a3c12' : '#000', emissiveMap: latt, emissiveIntensity: e.night ? .6 : .35 }), facade: () => facade('glass', e.night), facade2: () => facade('stone', e.night), blind: () => new THREE.MeshPhysicalMaterial({ ...vc, roughness: .08, transparent: true, opacity: .45, side: 2 }), grate: () => std({ ...vc, metalness: .6, roughness: .6 }), cloth: () => std({ ...vc, roughness: .95, side: 2 }), blocks: () => std({ ...pbr('blocks'), ...vc }), blocks2: () => std({ ...pbr('plaster'), ...vc }), concrete: () => std({ ...pbr('plaster'), ...vc }), plaster: () => std({ ...pbr('plaster'), ...vc }), brick: () => std({ ...pbr(photo('brick') ? 'brick' : 'concrete'), ...vc }), roof: () => std({ ...pbr('roof'), ...vc }), metalwall: () => std({ ...vc, metalness: .7, roughness: .5 }), wood: () => std({ ...pbr('bark', .5), ...vc }), tile: tiles, dome: () => std({ ...vc, roughness: .22, metalness: .1 }), glow: () => new THREE.MeshBasicMaterial({ ...vc, color: new THREE.Color(7, 7, 7) }), lit: () => new THREE.MeshBasicMaterial({ ...vc, color: new THREE.Color(.8, .8, .8) }), sign: () => {
      const t = signs();
      return new THREE.MeshBasicMaterial({ ...vc, map: t, color: new THREE.Color(2.6, 2.6, 2.6) });
    } };
  for (const [k, b] of Object.entries(B))
    if (b.p.length) {
      const m = mats[k](), o = b.mesh(m, !['glow', 'sign', 'lit'].includes(k));
      scene.add(o);
    }
  const city = e.own ? CITY[id].build({ scatter, scene, tr, low, height, dist, taken, water, night: e.night, feet: road.feet }) : land ? camp({ id, scene, tr, low, land, cut, dist, taken, sunDir }) : null;
  if (city)
    streets.push(...city.spots);
  // The legs of the gantry and of the signs over the road, with the air around them.
  const legs = road.feet.flatMap(([x, z]) => [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]].flatMap(([a, b]) =>
    Array.from({ length: 13 }, (_, k) => [x + a, tr.Y[dist(x, z)[1]] + k * .8, z + b])));
  const grow = e.wild || streets.length ? growWild({ id, posts: [...legs, ...(city?.posts?.() || [])], plot: city?.plot, spots: streets, scene, renderer, tr, low, height: land ? (x, z) => land.height(x, z) : height, land, cut, buttes, dist, free, sunDir, taken, bare: e.wild ? city?.bare : undefined }) : null;
  const update = city ? Object.assign((cam, dt) => {
    grow?.(cam, dt);
    city.update(cam, dt);
  }, { warm: on => {
      if (on) {
        grow?.warm(true);
        city.warm(true);
      }
      else {
        city.warm(false);
        grow?.warm(false);
      }
    } }) : grow;
  const eye = new THREE.PerspectiveCamera(60, 2, .3, 900);
  const { still, moving } = sift(scene, () => {
    for (let i = 0; i < 24; i++) {
      const k = Math.floor(i / 24 * tr.N);
      eye.position.set(tr.X[k], tr.Y[k] + 2, tr.Z[k]);
      eye.lookAt(tr.X[k] + tr.TX[k], tr.Y[k] + 2, tr.Z[k] + tr.TZ[k]);
      eye.updateMatrixWorld();
      update?.(eye, .9);
    }
  }, [sky, sun, sun.target]);
  const pack = new Pack(scene, still), light = new Light({ scene, tr, sunDir, look, haze: heaven.haze, low, movers: moving });
  light.bake(renderer, [...pack.things(), ...city?.glowing() || []]);
  // Once for every picture, before the mirror and the main view. cars: groups.
  const frame = (camera, cars) => {
    pack.cars = cars;
    light.frame(renderer, camera, cars);
  };
  return { update, frame, scene, tr, sun, sunDir, sky, env: e, sites, height, water, look, heaven, envRT, light, pack, road };
}

export function disposeScene(w) {
  w.light.dispose();
  w.pack.release();
  w.envRT.dispose();
  w.heaven.dispose();
  freeTextures();
  w.scene.traverse(o => {
    if (o.geometry && !o.geometry.userData.shared)
      o.geometry.dispose();
    for (const m of [o.material].flat())
      if (m && !m.userData.shared) {
        for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap'])
          m[k]?.dispose();
        m.dispose();
      }
    o.customDepthMaterial?.dispose();
    o.shadow?.map?.dispose();
  });
}
