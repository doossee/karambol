import * as THREE from 'three';
import { Batch, BOX, CYL, M, canvasTex } from './kit.js';
import { shell, roofKinds, rod, near } from './houses.js';
import { streets, smooth, KERB } from './streets.js';
import { lift } from '../shared/surface.js';
import { own, tex, pbr } from './assets.js';
import { model } from './models.js';
import { patch } from './plants.js';

// Rio: a beach promenade with a wave mosaic, hotels with balconies, a jungle climb, houses stacked on the hillside
// and an old painted quarter under a white aqueduct with a yellow tram.
const AQ = -80;
export const plan = tr => {
  const n = (x, z) => near(tr, x, z);
  const P = { beach: [n(-392, 72), n(262, 154)], hotels: [n(-402, 30), n(312, 129)], hill: [n(346, 82), n(244, -75)], favela: [n(226, -73), n(-62, -231)], old: [n(-84, -233), n(-262, -4)] };
  const len = tr.N * tr.ds, wrap = u => ((u % len) + len) % len, within = (u, [a, b]) => wrap(u - a) < wrap(b - a);
  P.flat = (u, s) => s > 0 && within(u, P.beach) ? 8 : within(u, P.hill) ? 4 : within(u, P.hotels) ? 24 : 16;
  P.level = (x, z, h, d, k) => {
    if (d > tr.wall + 44)
      return h;
    const o = (x - tr.X[k]) * -tr.TZ[k] + (z - tr.Z[k]) * tr.TX[k];
    const f = tr.wall + P.flat(k * tr.ds, o > 0 ? 1 : -1);
    const y = tr.Y[k] + lift(tr, k, o) - .34;
    return y + (h - y) * smooth(f, f + 15, d);
  };
  return P;
};

export const build = ctx => {
  const { tr } = ctx, P = plan(tr), palms = [];
  return streets(ctx, {
    seed: 1565, open: ['beach', 'hill'], front: { beach: 11, hotels: 11, hill: 3.4, favela: 5, old: 5.6 }, setts: ['old'], paint: ['#f1f1ee', '#d9d9d5', '#e8b01c', '#e8b01c', '#1d3f6e', '#a8231b', '#23262a', '#2c6a4a'], cars: ['strizh', 'bars', 'strizh', 'kaban', 'molot'],
    kind: E => {
      E.P = P;
      E.palms = palms;
      const { within } = E;
      return (u, s) => s > 0 && within(u, P.beach) ? 'beach' : within(u, P.hotels) ? 'hotels' : within(u, P.hill) ? 'hill' : within(u, P.favela) ? 'favela' : within(u, P.old) ? 'old' : 'hotels';
    },
    gap: k => k === 'hotels' ? 88 : 56, lane: k => k === 'hotels' ? 12 : 6.5,
    empty: () => (x, z) => Math.abs(z - AQ) < 8 && x > -330 && x < -20 || Math.hypot(x - 70, z + 84) < 9, bare: (x, z) => z > 176 && x > -520 && x < 420, wet: (x, z) => z > 186,
    run: k => k === 'hotels' ? { want: 22, deep: 17, cant: 0, terrace: 1 } : k === 'favela' ? { want: 8, deep: 9, cant: 0, terrace: 0, small: 1 } : { want: 9.5, deep: 12, cant: 0, small: 1 },
    strip: k => k === 'hotels' || k === 'beach' ? 'cars' : null, tiles: 'roof', mats, props: P2 => {
      kinds(P2);
      roofKinds(P2);
    }, house, furnish, marks, sights,
    town: { pick: h => h > 15 ? 'block' : 'favela', skip: (x, z) => z > 120 },
  });
};

const PASTEL = ['#eebc3e', '#dd7f44', '#5fb0ba', '#dc6069', '#7fb266', '#efe0bc', '#cc5a36', '#4f87bd', '#e88f9b', '#f5e9cf'];
const BRIGHT = ['#eba31c', '#e58a5a', '#1f8fae', '#dd6f78', '#f0dba4', '#dccdb0', '#4f9f42', '#f0dba4', '#7a55aa', '#ee6f2a', '#cd8460', '#bd6a48', '#cf7f58'];
const mats = () => {
  const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const wave = canvasTex(1024, 1024, x => {
    x.fillStyle = '#d9d4c8';
    x.fillRect(0, 0, 1024, 1024);
    x.fillStyle = '#26262a';
    for (let k = -1; k < 5; k++) {
      x.beginPath();
      for (let y = 0; y <= 1024; y += 8) {
        const q = k * 256 + Math.sin(y / 1024 * 6.2832) * 92;
        x[y ? 'lineTo' : 'moveTo'](q, y);
      }
      for (let y = 1024; y >= 0; y -= 8)
        x.lineTo(k * 256 + 128 + Math.sin(y / 1024 * 6.2832) * 92, y);
      x.fill();
    }
    for (let i = 0; i < 9000; i++) {
      x.fillStyle = i % 2 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.14)';
      x.fillRect((i * 97) % 1024, (i * 61 + (i >> 5) * 17) % 1024, 9, 9);
    }
  });
  // Wall paintings: big flat shapes, birds, leaves and suns.
  const mural = canvasTex(1024, 1024, x => {
    for (let k = 0; k < 4; k++) {
      const X = k % 2 * 512;
      const Y = (k >> 1) * 512;
      const C = [['#1f6a8c', '#f2b632', '#e2502c', '#f3ead6'], ['#e8862a', '#1d3f6e', '#2c8a5a', '#f3ead6'], ['#2c8a5a', '#f07aa0', '#f2d23a', '#17324a'], ['#7a2f6a', '#38b0b8', '#f2b632', '#f3ead6']][k];
      x.save();
      x.beginPath();
      x.rect(X, Y, 512, 512);
      x.clip();
      x.translate(X, Y);
      x.fillStyle = C[0];
      x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 9; i++) {
        x.fillStyle = C[1 + i % 3];
        x.beginPath();
        const a = i * .7 + k;
        x.moveTo(256, 520);
        x.quadraticCurveTo(256 + Math.cos(a) * 300, 300, 256 + Math.cos(a) * 280, 80 + Math.sin(a) * 120);
        x.quadraticCurveTo(256 + Math.cos(a) * 130, 300, 256, 520);
        x.fill();
      }
      x.fillStyle = C[1];
      x.beginPath();
      x.arc(330, 150, 88, 0, 7);
      x.fill();
      x.fillStyle = C[2];
      x.beginPath();
      x.ellipse(200, 250, 110, 62, -.5, 0, 7);
      x.fill();
      x.beginPath();
      x.moveTo(290, 190);
      x.lineTo(390, 175);
      x.lineTo(296, 232);
      x.fill();
      x.fillStyle = C[3];
      x.beginPath();
      x.arc(256, 212, 15, 0, 7);
      x.fill();
      x.restore();
    }
  }, false);
  return { mWave: new THREE.MeshStandardMaterial({ map: wave, roughness: .75, side: 2 }), mural: std({ map: mural, roughness: .85 }), foam: new THREE.MeshStandardMaterial({ color: '#f4f8f8', transparent: true, opacity: .55, roughness: .9, depthWrite: false, alphaMap: canvasTex(512, 64, x => {
        x.fillStyle = '#000';
        x.fillRect(0, 0, 512, 64);
        for (let i = 0; i < 900; i++) {
          const X = (i * 73) % 512, q = 26 + Math.sin(X / 512 * 25.13) * 9;
          x.fillStyle = `rgba(255,255,255,${.2 + (i % 5) * .12})`;
          x.beginPath();
          x.arc(X, q + ((i * 31) % 26), 1 + i % 4, 0, 7);
          x.fill();
        }
      }) }) };
};

// White plaster of the aqueduct: rain has run down from its ledges, the top is black with mould, and here and there the stone looks out.
// x0: its left end, bay: metres from pillar to pillar, top, mid, spring: heights of the crown, of the ledge between the rows and of the points
// where the upper arches begin, r: their radius, foot: height of the road below.
function limewash({ x0, bay, top, mid, spring, r, foot }) {
  const f = v => v.toFixed(2);
  const lime = own(Object.assign(new THREE.Texture(model('wall-stucco-c.webp')), {
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.SRGBColorSpace, anisotropy: 8, needsUpdate: true,
  }));
  return patch(new THREE.MeshStandardMaterial({ ...pbr('plaster'), map: tex('blocks', 'c'), vertexColors: true }), 'limewash', { lime: { value: lime } }, {
    common: ['', 'varying vec3 vAt, vFace;'],
    project_vertex: ['', 'vAt = transformed;\nvFace = objectNormal;'],
  }, {
    common: ['', `
varying vec3 vAt, vFace;
uniform sampler2D lime;
float spot(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(spot(i), spot(i + vec2(1, 0)), f.x), mix(spot(i + vec2(0, 1)), spot(i + vec2(1, 1)), f.x), f.y);
}
float bare(vec2 q) { return grain(q * .31 + 40.) * .60 + grain(q * 1.5 + 9.) * .26 + grain(q * 5.7) * .14; }`],
    map_fragment: `
  bool front = abs(vFace.z) > .6;
  vec2 q = front ? vAt.xy : abs(vFace.y) > .8 ? vAt.xz : vAt.zy;
  float ledge = vAt.y > ${f(top + .45)} ? ${f(top + 1.3)} : vAt.y > ${f(mid)} ? ${f(top - .5)} : ${f(mid - .75)}, below = ledge - vAt.y;
  // Place in the bay, and metres to the edge of the opening in the upper row.
  float aside = (fract((vAt.x - ${f(x0)}) / ${f(bay)}) - .5) * ${f(bay)}, high = vAt.y - ${f(spring)},
    rim = vAt.y < ${f(mid)} ? 9. : high > 0. ? length(vec2(aside, high)) - ${f(r)} : abs(aside) - ${f(r)};
  float cloud = grain(q * .19 + 3.), blot = grain(q * .8 + 11.), fine = grain(vec2(q.x * 6.3, q.y * .5)), wide = grain(vec2(q.x * 1.45, 2.));
  vec3 wash = texture2D(lime, q / 4.6).rgb * mix(vec3(1.22, 1.20, 1.15), vec3(.98, .94, .84), smoothstep(.35, .85, cloud * .7 + blot * .3));
  // Every mark of the rain has a length of its own.
  float reach = 6.5 * wide * wide + 2.4 * fine * fine, run = smoothstep(reach, reach * .15, below) * step(0., below) * (.30 + .70 * fine) * (front ? 1. : vFace.y < -.3 ? 0. : .5);
  wash *= mix(vec3(1.), vec3(.36, .37, .33), run * .85);
  float mould = smoothstep(${f(top + .2)}, ${f(top + 1.4)}, vAt.y + blot - .5) * .7 + smoothstep(${f(foot + 2.6)}, ${f(foot)}, vAt.y + blot) * .5;
  wash *= mix(vec3(1.), vec3(.34, .35, .30), mould);
  // Where plaster is gone its edge casts a shadow on the stone.
  float worn = .025 * smoothstep(.5, .0, abs(rim)) + .03 * mould - .02 * smoothstep(.62, .45, cloud), gone = smoothstep(.672, .685, bare(q) + worn),
    lip = gone * (1. - smoothstep(.672, .685, bare(q + vec2(-.03, .07)) + worn));
  wash = mix(wash, texture2D(map, q / 3.1).rgb * vec3(.92, .86, .78), gone) * (1. - .55 * lip);
  // Joints of the stones around an arch, the shade beside them and under the ledges, and the damp inside.
  float turn = atan(high, aside) * 7.64, joint = high > 0. && abs(rim - .25) < .30 ? smoothstep(.10, .03, abs(fract(turn) - .5)) : 0.;
  wash *= (1. - .45 * joint) * (1. - (front ? .30 * smoothstep(.95, .55, rim) * step(.5, rim) : 0.)) * (1. - .38 * smoothstep(1., 0., below) * step(0., below));
  if (!front && abs(vFace.y) < .8 || vFace.y < -.5) wash *= vec3(.80, .78, .73);
  diffuseColor.rgb = wash;`,
    // The street gives light to what lies in the shade, as it does to the houses.
    lights_fragment_maps: ['', 'irradiance += dot(irradiance, vec3(.2126, .7152, .0722)) * vec3(.75, .62, .48);'],
  });
}

const box = (b, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) => b.add(BOX, M(x, y, z, ry, w, h, d, rx, rz), c);
const cyl = (b, c, x, y, z, r, h, rx = 0, rz = 0) => b.add(CYL, M(x, y, z, 0, r, h, r, rx, rz), c);
const ball = new THREE.SphereGeometry(1, 14, 10);
function kinds(P) {
  for (const [i, [a, c]] of [['#e2402c', '#f4efe2'], ['#e8b01c', '#1d6a9c'], ['#2c9a6a', '#f4efe2'], ['#1d6a9c', '#f4efe2']].entries())
    P.def('shade' + i, 230, b => {
      for (let k = 0; k < 8; k++)
        b('cloth').add(new THREE.ConeGeometry(1.45, .5, 1, 1, true, k * .7854, .7854), M(0, 2.15, 0, 0, 1, 1, 1, .1), k % 2 ? a : c);
      cyl(b('plain'), '#eee', 0, 0, 0, .025, 2.4, .1);
      for (const x of [-.75, .75]) {
        box(b('cloth'), a, x, .24, .5, .6, .05, 1.2);
        box(b('cloth'), a, x, .28, -.25, .6, .05, .7, 0, .9);
        for (const z of [-.1, 1])
          box(b('wood'), '#a87f58', x, 0, z, .6, .24, .05);
      }
    });
  P.def('beachbar', 300, b => {
    box(b('wood'), '#a87f58', 0, 0, 0, 4.6, 1.05, 3);
    box(b('wood'), '#7a5636', 0, 1.05, 0, 5, .08, 3.5);
    for (const x of [-2.2, 2.2])
      for (const z of [-1.4, 1.4])
        cyl(b('wood'), '#6a4a30', x, 0, z, .08, 3);
    b('cloth').add(new THREE.ConeGeometry(4.1, 1.7, 4, 1).rotateY(Math.PI / 4).translate(0, .85, 0), M(0, 2.8, 0, 0, 1, 1, .8), '#b99a5e');
    for (let k = 0; k < 12; k++)
      b('plain').add(ball, M(-1.7 + (k % 6) * .3, 1.26 + (k > 5 ? .22 : 0), 1.2, 0, .14), '#5a8a3a');
    for (let k = -1; k < 3; k++) {
      cyl(b('metalwall'), '#aaa', k * 1.1, 0, 2.4, .04, .75);
      cyl(b('cloth'), '#e2402c', k * 1.1, .75, 2.4, .2, .07);
    }
    box(b('plain'), '#e8b01c', 0, 2.5, 1.55, 3.6, .5, .06);
  });
  P.def('net', 240, b => {
    for (const x of [-4.5, 4.5])
      cyl(b('plain'), '#e8e4da', x, 0, 0, .05, 2.6);
    for (let k = 0; k < 6; k++)
      box(b('cloth'), '#f4f4f0', 0, 1.55 + k * .18, 0, 9, .015, .015);
    for (let k = 0; k < 46; k++)
      box(b('cloth'), '#f4f4f0', -4.5 + k * .2, 1.55, 0, .012, .92, .012);
    for (const y of [1.5, 2.45])
      box(b('cloth'), '#1d6a9c', 0, y, 0, 9, .06, .03);
    b('plain').add(ball, M(1.4, 3.3, .6, 0, .12), '#f2d23a');
  });
  P.def('goal', 260, b => {
    for (const x of [-2.4, 2.4]) {
      cyl(b('plain'), '#f4f4f0', x, 0, 0, .06, 2.1);
      rod(b('plain'), '#f4f4f0', [x, 2.1, 0], [x, 0, -1.2], .04);
    }
    b('plain').add(CYL, M(2.4, 2.1, 0, 0, .06, 4.8, .06, 0, Math.PI / 2), '#f4f4f0');
    for (let k = 0; k < 20; k++)
      rod(b('cloth'), '#dcdcd6', [-2.4 + k * .25, 2.1, 0], [-2.4 + k * .25, 0, -1.2], .01);
  });
  P.def('watch', 340, b => {
    const w = b('plain'), c = '#e8e4da';
    for (const x of [-.8, .8])
      for (const z of [-.8, .8])
        rod(w, c, [x * 1.3, 0, z * 1.3], [x, 2.6, z], .07);
    box(w, '#e2402c', 0, 2.6, 0, 2.3, .14, 2.3);
    box(w, '#f4efe2', 0, 2.74, -.4, 1.9, 1.9, 1.3);
    box(b('pane'), '#20292e', 0, 3.4, .27, 1.5, .8, .04);
    box(w, '#e2402c', 0, 4.64, -.2, 2.5, .14, 2.3);
    for (let k = 0; k < 7; k++)
      box(w, c, 0, .35 * k + .2, 1.9 - k * .14, .7, .05, .12);
    cyl(w, c, 1, 4.7, -.8, .03, 2);
    box(b('cloth'), '#e8b01c', 1.45, 6.1, -.8, .9, .5, .02);
  });
  P.def('boards', 150, b => {
    for (let k = 0; k < 5; k++)
      b('plain').add(ball, M(-1 + k * .5, 1.05, 0, 0, .25, 1.1, .04, -.12), ['#f4efe2', '#e2402c', '#38b0b8', '#f2d23a', '#2c9a6a'][k]);
    box(b('wood'), '#8a6340', 0, .8, -.12, 2.8, .08, .08);
    for (const x of [-1.3, 1.3])
      cyl(b('wood'), '#8a6340', x, 0, -.2, .05, 1);
  });
  P.def('barrel', 260, b => {
    cyl(b('plain'), '#2a6fb0', 0, .3, 0, .75, 1.15);
    cyl(b('plain'), '#235e96', 0, 1.45, 0, .8, .14);
    for (const x of [-.6, .6])
      box(b('brick'), '#c98f78', x, 0, 0, .25, .3, 1.3);
  });
  P.def('line', 170, b => {
    for (const x of [-2, 2])
      cyl(b('iron'), '#777', x, 0, 0, .03, 1.9);
    box(b('iron'), '#ddd', 0, 1.8, 0, 4, .01, .01);
    for (let k = 0; k < 7; k++)
      box(b('cloth'), ['#f4f0e6', '#e2402c', '#38b0b8', '#f2d23a', '#f4f0e6', '#8a5aa0', '#2c9a6a'][k], -1.7 + k * .56, 1.8 - (k % 2 ? .9 : .65), 0, .44, k % 2 ? .9 : .65, .015);
  });
  P.def('stairs', 220, b => {
    for (let k = 0; k < 14; k++)
      box(b('concrete'), k % 2 ? '#c8573a' : '#e8b85a', 0, 0, -k * .34, 1.7, .2 + k * .22, .35);
    for (const x of [-.9, .9])
      box(b('concrete'), '#b8b0a2', x, 0, -2.2, .16, .5, 4.8, 0, 0);
  });
}

const house = E => {
  const { rnd, pick, props, block, bt } = E;
  const art = (x, y, z, ry, w, h) => {
    const k = Math.floor(rnd() * 4), g = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), u = g.attributes.uv;
    for (let i = 0; i < 4; i++)
      u.setXY(i, (k % 2 + u.getX(i)) / 2, 1 - ((k >> 1) + 1 - u.getY(i)) / 2);
    bt('mural').add(g, M(x, y, z, ry, w, h, 1), '#fff');
  };
  const slum = E.slum = (front, back, y, o = {}) => {
    const fl = 1 + Math.floor(rnd() * 3);
    const H = shell(E, front, back, y, { st: 'favela', col: pick(BRIGHT), shop: o.shop ? 3.4 : 0, shopBay: 3.4, floors: fl, cornice: 0, crown: '#b5aea2', clutter: 1, things: ['sat', 'barrel', 'barrel'], ac: .16, awnings: ['#1d6a9c', '#e8b01c', '#c83a2a'], awn: .7, parapet: .7, roofCol: '#a8a29a', base: 8, balcony: rnd() < .3 ? { kind: 'slab', deep: .9, from: 1, wall: pick(BRIGHT) } : null });
    const e = H.edges[0];
    if (!e)
      return H;
    // A half-finished floor on the roof, washing and water barrels.
    if (rnd() < .45 && e.l > 5) {
      const w = e.l * .55, c = H.at(e, .3, -3, 0);
      block('brick', c[0], H.top, c[2], e.ry, w, 2.7, 4.6, '#d99a80', 2.6);
      block('metalwall', c[0], H.top + 2.7, c[2], e.ry, w + .7, .1, 5.4, pick(['#8a8f90', '#a8584a', '#6f8f9a']));
    }
    if (rnd() < .5 && e.l > 5) {
      const c = H.at(e, .68, -1.4, 0);
      props.put('line', c[0], H.top, c[2], e.ry, .85);
    }
    if (rnd() < .16 && H.top - y > 5) {
      const c = H.at(e, .5, .06, 0);
      art(c[0], y + (o.shop ? 3.8 : .4), c[2], e.ry, e.l * .92, Math.min(7, H.top - y - (o.shop ? 4 : .6)));
    }
    return H;
  };
  return function (front, back, y, kind, o) {
    if (kind === 'favela') {
      slum(front, back, y, { shop: !o.side && rnd() < .35 });
      return;
    }
    if (kind === 'old') {
      const H = shell(E, front, back, y, { st: 'old', col: pick(PASTEL), shop: rnd() < .55 ? 3.8 : 0, shopBay: 3.4, floors: 2 + (rnd() < .3 ? 1 : 0), cornice: .5, belts: [1], crown: '#f4eee0', roof: 'tile', roofCol: pick(['#a8482c', '#b4552f', '#96402a', '#bd6238']), pitch: 2.1, balcony: { kind: 'rail', from: 1, share: .6, deep: .7 }, awnings: ['#1d6a4c', '#a8302a', '#e8b01c'], awn: .4, base: 6 });
      const e = H.edges[0];
      if (e)
        for (const t of [.01, .99]) {
          const c = H.at(e, t, .06, 0);
          block('concrete', c[0], y, c[2], e.ry, .4, H.top - y, .3, '#f4eee0');
        }
      if (e && rnd() < .12 && !o.side) {
        const c = H.at(e, .5, .1, 0);
        art(c[0], y + .3, c[2], e.ry, e.l * .9, H.top - y - 1);
      }
      return;
    }
    const fl = o.side ? 5 + Math.floor(rnd() * 5) : 8 + Math.floor(rnd() * 9);
    const r = rnd();
    const H = shell(E, front, back, y, { st: r < .8 ? 'block' : 'office', col: pick(['#f8f2e4', '#f3d9ac', '#a6d2cf', '#eeb594', '#f4e3a4', '#f8f2e4', '#e59a86', '#bcd3e2']), shop: 4.4, shopBay: 4.4, floors: fl, cornice: .3, crown: '#f1ece0', clutter: 4, things: ['roofunit', 'stairhead', 'vent', 'barrel'], ac: r < .8 ? 0 : .1, balcony: r < .8 ? { kind: pick(['glass', 'slab', 'rail', 'glass']), from: 1, deep: 1.5, share: pick([1, 1, .6]), wall: pick(['#f8f2e4', '#2f8fa8', '#e8b33a', '#d9603e', '#f8f2e4']) } : null, awnings: ['#1d6a4c', '#e8b01c', '#1d6a9c', '#c83a2a'], awn: .6, parapet: 1, base: 5 });
    const e = H.edges[0];
    if (e && !o.side && rnd() < .5) {
      const t = rnd() < .5 ? .05 : .95, c = H.at(e, t, .3, 0);
      block('concrete', c[0], H.y0, c[2], e.ry, 1.6, H.top - H.y0 + 2.4, 1, pick(['#1d6a9c', '#c83a2a', '#e8b01c', '#2c8a5a']));
    }
  };
};

const furnish = (E, { u, n, s, k, F, P1, near, sharp }) => {
  const { props, pos, facing, rnd, spots, parked, person, standing, sitting, walking, movers, pick, W, palms } = E;
  const y0 = p => p.y + KERB;
  const p = P1(1.6), a = facing(p, s);
  if (k === 'hill') {
    if (n % 14 === 3) {
      const e = P1(2.4);
      props.put('mast', e.x, y0(e), e.z, facing(e, s), .9);
    }
    return;
  }
  if (near)
    return;
  if (k === 'beach' || k === 'hotels') {
    const q = P1(4), y = y0(q), f = facing(q, s);
    if (n % 6 === 0)
      palms.push([p.x, p.y, p.z, .8 + rnd() * .25]);
    else if (k === 'hotels' && n % 6 === 3 && rnd() < .5)
      spots.push([p.x, p.y, p.z, .8 + rnd() * .15, 'almond']);
    if (n % 16 === 5)
      props.put('mast', q.x, y, q.z, f);
    if (n % 6 === 2 && !sharp && rnd() < .55)
      parked(p.x, p.y + .05, p.z, p.a + (s < 0 ? Math.PI : 0));
    if (n % 10 === 7)
      props.put('bench', q.x, y, q.z, f + (k === 'beach' ? 0 : Math.PI));
    if (n % 34 === 13) {
      const e = P1(k === 'beach' ? 9 : 8);
      if (k === 'beach')
        props.put('beachbar', e.x, y0(e), e.z, f + Math.PI);
      else if (props.life.room.free(e.x, e.z, 2.6))
        props.put('kiosk', e.x, y0(e), e.z, f);
    }
    if (n % 22 === 9)
      props.put('bin', q.x, y, q.z, f);
    if (k === 'beach' && n % 3 === 0) {
      const e = P1(10.6);
      if (n % 24)
        props.put('bollard', e.x, y0(e), e.z, 0);
    }
    if (rnd() < (k === 'beach' ? .75 : .3)) {
      const d = 4.6 + rnd() * 5.6, e = pos(u, s * (W + d));
      if (rnd() < .4)
        movers.push({ n: pick(walking), u, d: s * (W + d), v: (rnd() < .5 ? -1 : 1) * (1 + rnd() * .9) });
      else
        person(standing, e.x, y0(e), e.z, rnd() * 6.3);
    }
    return;
  }
  if (n % 12 === 9) {
    const e = P1(1);
    if (k === 'old') {
      spots.push([e.x, e.y, e.z, .7 + rnd() * .2, 'almond']);
      props.put('grate', e.x, e.y + .16, e.z, e.a);
    }
  }
  if (rnd() < .06) {
    const e = P1(F - .7);
    props.put('planter', e.x, y0(e), e.z, a, .8);
  }
  if (rnd() < .24) {
    const e = P1(1 + rnd() * (F - 1.8));
    if (rnd() < .4)
      movers.push({ n: pick(walking), u, d: s * (W + 2.6), v: 1 });
    else
      person(rnd() < .2 ? sitting : standing, e.x, y0(e), e.z, rnd() * 6.3);
  }
};

// The mosaic of the promenade.
const marks = ({ P, L, W, wrap, band, mats: { mPave }, M2 }) => {
  const len = wrap(P.beach[1] - P.beach[0]);
  for (let u = 0; u < len; u += 6)
    band(M2.mWave, wrap(P.beach[0] + u), wrap(P.beach[0] + Math.min(len, u + 6)), 1, [[W + 3.25, KERB + .014], [W + 11, KERB + .014]], 5.4);
};

function sights(E) {
  const { scene, tr, height, dist, rnd, W, L, pos, props, bt, block, person, standing, sitting, wrap, P, M2, palms, scatter, blocked, facing, slum, spots, low } = E;
  const moving = [];
  // Beach: rows of shades, games, posts of the lifeguards and foam at the water's edge.
  {
    const len = wrap(P.beach[1] - P.beach[0]);
    for (let u = 8, n = 0; u < len - 8; u += 3.4, n++) {
      const p0 = pos(P.beach[0] + u, W + 11), q = pos(P.beach[0] + u, W + 14);
      if (n % 3 === 0)
        block('blocks', p0.x, p0.y - 2, p0.z, p0.a, .6, 2.3, 10.4, '#d8cdb8', 3);
      if (p0.tx < .5)
        continue;
      const shore = 203, room = shore - q.z;
      if (room < 5)
        continue;
      for (let z = q.z + rnd() * 2; z < shore - 3; z += 4.4)
        if (rnd() < .42) {
          const x = q.x + (rnd() - .5) * 2, y = height(x, z);
          if (y < -.9)
            break;
          props.put('shade' + Math.floor(rnd() * 4), x, y - .05, z, (rnd() - .5) * .6);
          if (rnd() < .7)
            person(sitting, x + .75, y - .1, z + .2, (rnd() - .5) * .5);
        }
        else if (rnd() < .35) {
          const x = q.x + rnd() * 2, y = height(x, z);
          if (y > -.9)
            person(standing, x, y - .04, z, rnd() * 6.3);
        }
      if (n % 26 === 12)
        props.put('watch', q.x + 1.6, height(q.x, shore - 9), shore - 9, 0);
      if (n % 26 === 20)
        props.put('boards', q.x, height(q.x, q.z + 2), q.z + 2, 0);
      if (n % 26 === 4 && room > 12)
        props.put(n % 52 === 4 ? 'net' : 'goal', q.x, height(q.x, q.z + 9), q.z + 9, n % 52 === 4 ? 0 : Math.PI / 2);
      if (n % 5 === 0)
        palms.push([q.x + rnd(), height(q.x, q.z + 1) - .2, q.z + 1 + rnd() * 3, .75 + rnd() * .35]);
    }
    const g = new THREE.PlaneGeometry(700, 9, 1, 1).rotateX(-Math.PI / 2), u = g.attributes.uv;
    for (let i = 0; i < 4; i++)
      u.setX(i, u.getX(i) * 14);
    const rows = [0, 1, 2].map(k => {
      const m = new THREE.Mesh(g, M2.foam.clone());
      m.frustumCulled = false;
      scene.add(m);
      return [m, k / 3];
    });
    moving.push(t => {
      for (const [m, o] of rows) {
        const q = (t * .11 + o) % 1;
        m.position.set(-60 + o * 40, -1.13, 217 - q * 11);
        m.material.opacity = .4 * Math.sin(q * Math.PI);
      }
    });
  }
  // The bay: boats with bright sails, a line of buoys and a parasail behind a motorboat. Strings of pennants hang along the promenade.
  {
    const dyes = ['#e2402c', '#f2c22e', '#1d7fc0', '#2c9a6a', '#f4efe2', '#ee7a2a'], boats = [new Batch(), new Batch()];
    const strip = (sail, x, z, a, y0, w0, y1, w1, col) => {
      const g = new THREE.BufferGeometry(), c = Math.cos(a), q = -Math.sin(a), at = [[0, y0], [w0, y0], [w1, y1], [0, y1]];
      g.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(([o, y]) => [x + o * c, y, z + o * q]), 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(at.flatMap(() => [-q, .25, c]), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      sail.add(g, M(), col);
    };
    for (let k = 0; k < 17; k++) {
      const x = -430 + k * 56 + rnd() * 34, z = 236 + rnd() ** 1.6 * 130, a = (rnd() - .5) * 1.1, s = .85 + rnd() * .5, i = Math.floor(rnd() * 6), boat = boats[k % 2];
      boat.add(ball, M(x + Math.cos(a) * .7 * s, -1.05, z - Math.sin(a) * .7 * s, a, 3 * s, .55 * s, .85 * s), '#f4efe2');
      cyl(boat, '#e8e4da', x, -1, z, .05, 9 * s);
      for (let j = 0; j < 4; j++)
        strip(boat, x, z, a, .1 + j * 1.9 * s, (3.6 - j * .82) * s, .1 + (j + 1) * 1.9 * s, (2.78 - j * .82) * s, dyes[(i + (j % 2) * 4) % 6]);
      strip(boat, x, z, a + Math.PI, 0, 2.1 * s, 6.4 * s, 0, dyes[(i + 4) % 6]);
    }
    boats.forEach((b, k) => {
      const g = b.mesh(M2.cloth, false);
      scene.add(g);
      moving.push(t => g.position.set(Math.sin(t * .03 + k * 2) * 26, Math.sin(t * (.8 + k * .13)) * .10, Math.cos(t * .021 + k) * 4));
    });
    for (let x = -420; x < 420; x += 5)
      bt('plain').add(ball, M(x, -1.1, 226 + Math.sin(x * .05) * 2, 0, .32), x % 10 ? '#f4efe2' : '#ee5a1a');
    const kite = new Batch(), gore = new THREE.SphereGeometry(1, 3, 6, 0, Math.PI / 6, 0, 1.25);
    for (let k = 0; k < 12; k++)
      kite.add(gore, M(-46, 36, 0, k * Math.PI / 6, 5.6, 4.4, 5.6), dyes[k % 5]);
    kite.add(ball, M(0, .2, 0, 0, 3.6, .8, 1.2), '#f4efe2');
    kite.add(BOX, M(-.6, .9, 0, 0, 1.6, .7, 1.4), '#1d6a9c');
    kite.add(ball, M(-46, 30.4, 0, 0, .3, .8, .3), '#e2402c');
    for (const o of [-1, 1])
      rod(kite, '#e8e4da', [-46, 31, 0], [-46, 37, o * 4.8], .035);
    rod(kite, '#e8e4da', [-2, 1.2, 0], [-46, 31, 0], .03);
    const G = kite.mesh(M2.cloth);
    scene.add(G);
    moving.push(t => {
      const a = t * .045;
      G.position.set(-20 + Math.cos(a) * 380, -1.1 + Math.sin(t * 1.7) * .15, 282 + Math.sin(a) * 34);
      G.rotation.y = Math.atan2(-Math.cos(a) * 34, -Math.sin(a) * 380);
    });
    const { wires, room } = props.life, len = wrap(P.beach[1] - P.beach[0]);
    let last = null;
    for (let u = 20; u < len - 10; u += 19) {
      const p = pos(P.beach[0] + u, W + 3.05), y = p.y + KERB;
      if (!room.free(p.x, p.z, .35)) {
        last = null;
        continue;
      }
      cyl(bt('plain'), '#f4efe2', p.x, y, p.z, .055, 5.6);
      bt('plain').add(ball, M(p.x, y + 5.65, p.z, 0, .12), '#f2c22e');
      const tip = [p.x, y + 5.5, p.z];
      if (last)
        wires.add(last, tip, { sag: .8, r: .008, n: 9, rnd, hang: { kind: 'pennant', step: .62, cols: dyes } });
      last = tip;
    }
  }
  // Jungle at the feet of the granite domes.
  for (let k = 0; k < (low ? 120 : 520); k++) {
    const x = 560 + rnd() * 440, z = 250 + rnd() * 250, y = height(x, z);
    if (y > 4 && y < 88 && Math.abs(height(x + 6, z) - y) + Math.abs(height(x, z + 6) - y) < 9)
      spots.push([x, y - .5, z, 1.1 + rnd() * .7, rnd() < .6 ? 'almond' : 'lime0']);
  }
  // More houses climb the slopes behind the first row.
  {
    const len = wrap(P.favela[1] - P.favela[0]);
    for (const s of [-1, 1])
      for (let row = 0; row < (low ? 1 : 4); row++)
        for (let u = 6 + row * 4; u < len - 6;) {
          const w = 7 + rnd() * 4;
          const d0 = W + 19 + row * 10.5 + rnd() * 2;
          const dp = 7.5;
          const A = (o, d) => {
            const p = pos(P.favela[0] + u + o, s * d);
            return [p.x, p.z];
          };
          const f = [A(-w / 2, d0), A(w / 2, d0)];
          const b = [A(w / 2, d0 + dp), A(-w / 2, d0 + dp)];
          const c = A(0, d0 + dp / 2);
          u += w + 1 + rnd() * 1.5;
          if (Math.hypot(f[0][0] - f[1][0], f[0][1] - f[1][1]) < 4.5 || Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1]) < 4.5 || Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1]) > 15 || blocked([...f, ...b, c], W + 15) || E.lanes.some(j => {
            const ax = c[0] - j.p.x, az = c[1] - j.p.z, s0 = ax * j.dx + az * j.dz;
            return s0 > 0 && s0 < j.end + 5 && Math.abs(ax * j.p.tx + az * j.p.tz) < j.hw + w / 2 + 1;
          }))
            continue;
          const y = Math.max(height(...f[0]), height(...f[1]), height(...c)) + .2;
          slum(f, b, y);
          if (rnd() < .3) {
            const e = A(w / 2 + .9, d0 - .5);
            props.put('stairs', e[0], height(...e) - .2, e[1], facing(pos(P.favela[0] + u, 0), s), 1);
          }
        }
  }
  // The white aqueduct over the road and its tram.
  {
    const x0 = -318;
    const x1 = -34;
    const n = 24;
    const b = (x1 - x0) / n;
    const road = Math.max(...Array.from({ length: tr.N }, (_, i) => Math.abs(tr.Z[i] - AQ) < 12 && tr.X[i] > x0 && tr.X[i] < x1 ? tr.Y[i] : 0));
    const top = road + 21;
    const mid = road + 10.6;
    const c = '#f3f1ec', edge = '#fff';
    M2.lime = limewash({ x0, bay: b, top, mid, spring: mid + (top - mid) * .42, r: b * .32, foot: road });
    const arch = (w, h, a, sp) => {
      const S = new THREE.Shape();
      S.moveTo(-w / 2, 0);
      S.lineTo(-w / 2, h);
      S.lineTo(w / 2, h);
      S.lineTo(w / 2, 0);
      S.lineTo(a, 0);
      S.lineTo(a, sp);
      S.absarc(0, sp, a, 0, Math.PI, false);
      S.lineTo(-a, 0);
      const g = new THREE.ExtrudeGeometry(S, { depth: 4.4, bevelEnabled: false, curveSegments: 12 }), u = g.attributes.uv;
      for (let i = 0; i < u.count; i++)
        u.setXY(i, u.getX(i) / 4, u.getY(i) / 4);
      return g;
    };
    const cross = i => [0, .25, .5, .75, 1].some(t => dist(x0 + (i + t) * b, AQ)[0] < W + 2.5);
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + .5) * b, y = height(x, AQ) - 3;
      bt('lime').add(arch(b, top - mid, b * .32, (top - mid) * .42), M(x, mid, AQ - 2.2), c);
      if (!cross(i))
        bt('lime').add(arch(b, mid - y, b * .34, (mid - y) - b * .34 - 1.6), M(x, y, AQ - 2.2), c);
      block('lime', x, mid - .3, AQ, 0, b, .5, 5, edge);
      block('lime', x, mid - .75, AQ, 0, b, .45, 4.7, edge);
      block('lime', x, top, AQ, 0, b, .5, 5.2, edge);
      block('lime', x, top - .5, AQ, 0, b, .5, 4.8, edge);
      const r = b * .32, spring = mid + (top - mid) * .42, ring = new THREE.TorusGeometry(r + .25, .28, 4, 16, Math.PI);
      for (const s of [-1, 1]) {
        bt('lime').add(ring, M(x, spring, AQ + s * 2.24), edge);
        for (const o of [-1, 1])
          block('lime', x + o * (r + .3), spring - .25, AQ + s * 2.24, 0, 1.1, .4, .5, edge);
        block('lime', x + b / 2, mid + .2, AQ + s * 2.3, 0, 1.3, top - mid - .7, .45, c);
      }
      for (const s of [-1, 1])
        block('lime', x, top + .5, AQ + s * 2.4, 0, b, .8, .25, c);
    }
    const run = [];
    for (let i = 0; i < n; i++)
      if (cross(i))
        run.push(i);
    if (run.length) {
      const a = x0 + run[0] * b, z = x0 + (run.at(-1) + 1) * b, w = z - a;
      block('lime', a + w / 2, mid - 1.5, AQ, 0, w + 1, 1.5, 4.6, c);
      for (const x of [a, z])
        block('lime', x, height(x, AQ) - 3, AQ, 0, 2.6, mid - height(x, AQ) + 2, 5, c);
    }
    const tram = new Batch();
    tram.add(BOX, M(0, .5, 0, 0, 9, .9, 2.3), '#e8b01c');
    tram.add(BOX, M(0, 3, 0, 0, 9.6, .22, 2.7), '#f1ead6');
    tram.add(BOX, M(0, 1.4, 0, 0, 9, .1, 2.34), '#1d4a7a');
    for (let k = 0; k < 7; k++)
      for (const s of [-1, 1])
        tram.add(BOX, M(-4.3 + k * 1.43, 1.4, s * 1.08, 0, .12, 1.65, .12), '#1d4a7a');
    for (let k = 0; k < 6; k++)
      tram.add(BOX, M(-3.6 + k * 1.43, 1.3, 0, 0, .12, .8, 2.1), '#8a5c36');
    tram.add(BOX, M(0, .1, 0, 0, 6, .4, 1.6), '#1a1a1b');
    tram.add(ball, M(4.55, 1, 0, 0, .16), '#fff0c0');
    const G = tram.mesh(M2.plain);
    scene.add(G);
    moving.push(t => { G.position.set((x0 + x1) / 2 + Math.sin(t * .055) * (x1 - x0) * .46, top + .55, AQ); });
  }
  // A cable car from the hotels to the top of the hill. The mast on the ridge keeps rope and cabins clear of the slope, the roofs and the road.
  {
    const stop = (x, z, h, turn) => ({ x, z, y: height(x, z) + h, h, turn, side: [Math.cos(turn), -Math.sin(turn)] });
    const A = stop(95, 110, 13, -.038);
    const B = stop(98, 32, 24, .099);
    const C = stop(70, -84, 17, .237);
    const mast = .396;
    const sag = 2.5;
    const end = (q, o) => [q.x + o * q.side[0], q.y, q.z + o * q.side[1]];
    // Place and turn of a cabin on the rope o metres beside the middle.
    const at = (t, o) => {
      const [from, to, k] = t < mast ? [A, B, t / mast] : [B, C, (t - mast) / (1 - mast)];
      const p = end(from, o);
      const q = end(to, o);
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k - 4 * sag * k * (1 - k), p[2] + (q[2] - p[2]) * k, Math.atan2(p[0] - q[0], p[2] - q[2])];
    };
    for (const o of [-2.4, 2.4])
      for (const [from, to] of [[A, B], [B, C]])
        props.life.wires.add(end(from, o), end(to, o), { sag, r: .035, n: 14, col: '#1c1e20' });
    // A station: a deck under a roof on columns, open to the rope. back: which end has the wall.
    for (const [q, back] of [[A, 1], [C, -1]]) {
      const put = (k, i, y, j, w, h, d, c) => block(k, q.x + i * q.side[0] - j * q.side[1], q.y + y, q.z + i * q.side[1] + j * q.side[0], q.turn, w, h, d, c);
      put('concrete', 0, -q.h - 3, 0, 9, q.h - 2.9, 9, '#f1ede2');
      put('concrete', 0, -6.2, 0, 10, .4, 10, '#cfcabd');
      put('concrete', 0, 2.2, 0, 12, .5, 12, '#f1ede2');
      put('pane', 0, -5.8, back * 4.2, 8, 8, .3, '#26333a');
      for (const i of [-1, 1]) {
        put('concrete', i * 4.6, -5.8, 0, .2, 1.1, 8.4, '#f1ede2');
        put('iron', i * 2.4, -.1, 0, .3, 2.3, .3, '#2a2e30');
        for (const j of [-1, 1])
          put('concrete', i * 4.4, -5.8, j * 4.4, .6, 8, .6, '#f1ede2');
      }
    }
    block('concrete', B.x, B.y - B.h - 2, B.z, B.turn, 1.9, 2.8, 1.9, '#cfcabd');
    block('metalwall', B.x, B.y - B.h, B.z, B.turn, 1, B.h - .6, 1, '#c9ced0');
    block('metalwall', B.x, B.y - .75, B.z, B.turn, 5.6, .45, .6, '#c9ced0');
    for (const o of [-2.4, 2.4]) {
      const [x, y, z] = end(B, o);
      block('iron', x, y - .4, z, B.turn, .3, .36, 2.6, '#2a2e30');
    }
    // Neither houses nor palms grow through the stations and the mast.
    for (const [q, r] of [[A, 6], [B, 1.2], [C, 6]]) {
      E.parcels.push({ poly: [[-r, -r], [r, -r], [r, r], [-r, r]].map(([i, j]) => [q.x + i, q.z + j]) });
      E.taken.push([q.x, q.z, r + 1]);
    }
    const cabin = new Batch();
    cabin.add(BOX, M(0, -5.2, 0, 0, 2.7, 1.25, 4.6), '#d8402c');
    cabin.add(BOX, M(0, -4.35, 0, 0, 2.76, .16, 4.66), '#f1ede2');
    cabin.add(BOX, M(0, -3.95, 0, 0, 2.6, 1.3, 4.5), '#1a2226');
    for (const x of [-1.3, 1.3])
      for (const z of [-2.24, -.75, .75, 2.24])
        cabin.add(BOX, M(x, -3.95, z, 0, .12, 1.3, .12), '#d8402c');
    cabin.add(BOX, M(0, -2.65, 0, 0, 2.8, .22, 4.7), '#f1ede2');
    // The arm goes round the outer side of the wheels on the mast.
    for (const [p, q] of [[[0, -2.5, 0], [-.7, -1.8, 0]], [[-.7, -1.8, 0], [-.7, .2, 0]], [[-.7, .2, 0], [0, .1, 0]]])
      rod(cabin, '#555', p, q, .07);
    const two = new THREE.InstancedMesh(cabin.mesh(M2.plain).geometry, M2.plain, 2);
    two.frustumCulled = false;
    scene.add(two);
    moving.push(t => {
      const q = .5 + .5 * Math.sin(t * .09);
      const [x, y, z, a] = at(q, 2.4);
      two.setMatrixAt(0, M(...at(1 - q, -2.4)));
      two.setMatrixAt(1, M(x, y, z, a + Math.PI));
      two.instanceMatrix.needsUpdate = true;
    });
  }
  // Palms scattered through the hills.
  for (let k = 0; k < 900 && palms.length < 420; k++) {
    const p = pos(rnd() * L, (rnd() < .5 ? -1 : 1) * (W + 6 + rnd() ** 1.4 * 90));
    if (p.z > 178 || blocked([[p.x, p.z], [p.x + 2, p.z], [p.x, p.z + 2], [p.x - 2, p.z], [p.x, p.z - 2]], W + 5))
      continue;
    palms.push([p.x, height(p.x, p.z) - .3, p.z, .8 + rnd() * .5]);
  }
  scatter('palm', palms);
  return t => { for (const f of moving)
    f(t); };
}
