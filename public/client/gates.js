import * as THREE from 'three';
import { own } from './assets.js';
import { spot } from '../shared/surface.js';
import { ad, board, small } from './trackart.js';

// Gates over the road: the start with its lamps and clock, and a sign bridge at each third of the lap. All but the lamps and the clock joins the piles of the barrier.
// Where the bridges stand, share of the lap: on a straight, clear of the arches and bridges of the city.
const THIRDS = {
  samarkand: [.225, .705], paris: [.235, .66], dubai: [.245, .735], tokyo: [.265, .60],
  newyork: [.36, .66], alps: [.30, .67], monument: [.34, .69], rio: [.27, .70],
};
const SKIN = { alps: 'wood', monument: 'rust', samarkand: 'stone', paris: 'stone' };

// Returns show(lamps, clock) for the start and the places of all legs as [x, z, radius].
export function buildGates({ scene, tr, id, kerb, night }, pileAt) {
  const c = new THREE.Color(kerb[0]), accent = [c.r, c.g, c.b], W = tr.wall;
  const dark = { c: [.8, .8, .8], r: .5, m: .2 }, plain = { c: [1, 1, 1], r: .8 };
  const line = { c: accent, r: .4, g: night ? 1.2 : .25 }, light = { c: [1, .93, .8], r: .4, g: night ? 5 : .6 };
  const steel = small('steel'), shell = small('dark'), white = small('paint'), foot = small('stone'), body = small(SKIN[id] || 'dark');
  // x to the right as a driver sees it, z towards him.
  const frame = s => {
    const q = spot(tr, s, 0, true);
    return { o: [q.x, q.y, q.z], x: [-q.tz, 0, q.tx], y: [0, 1, 0], z: [-q.tx, 0, -q.tz] };
  };
  const turned = f => ({ o: f.o, x: f.x.map(v => -v), y: f.y, z: f.z.map(v => -v) });
  const panel = (p, f, x, y, w, h, z, uv, glow = .12) => {
    const at = [[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]];
    p.quad(f, at, [uv[0], uv[1], uv[0] + uv[2], uv[1] + uv[3]], { c: [1, 1, 1], r: .55, g: night ? .9 : glow });
  };
  // A box whose picture repeats every `step` metres along x.
  const long = (p, f, x0, x1, y, z, uv, look, step, sides) => {
    const n = Math.max(1, Math.round((x1 - x0) / step));
    for (let i = 0; i < n; i++)
      p.box(f, [x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n], y, z, uv, look, sides);
  };

  const start = () => {
    const p = pileAt(0), f = frame(0), b = turned(f), out = W + 1.7;
    for (const s of [-1, 1]) {
      const x = s * (W + 1.15), r = (a, w) => [x + a - w / 2, x + a + w / 2];
      p.box(f, r(0, 1.7), [-.5, .75], [-1.1, 1.1], foot, plain, 'flrbt', .5);
      for (let k = 0; k < 3; k++)
        p.box(f, r(0, 1.05), [.75 + k * 2, 2.72 + k * 2], [-.62, .62], body, k % 2 ? plain : dark, 'flrb');
      p.box(f, r(0, 1.13), [6.72, 6.80], [-.66, .66], white, line, 'flrb');
      // Light lines on both edges of the leg.
      for (const e of [-.46, .46])
        for (const [z0, z1] of [[.62, .66], [-.66, -.62]])
          p.box(f, r(e, .07), [.9, 6.6], [z0, z1], white, line, 'flrb');
      const [u, v, w, h] = ad(0);
      for (const g of [f, b])
        p.quad(g, [[x + .38, 1.2, .665], [x + .38, 4.24, .665], [x - .38, 4.24, .665], [x - .38, 1.2, .665]], [u, v, u + w, v + h],
          { c: [1, 1, 1], r: .6, g: night ? .8 : .1 });
    }
    long(p, f, -out, out, [6.8, 8.7], [-.62, .62], shell, dark, 2, 'fbtd');
    for (const y of [6.8, 8.62])
      long(p, f, -out - .05, out + .05, [y, y + .08], [-.67, .67], white, line, 3, 'fbtdlr');
    for (const g of [f, b]) {
      panel(p, g, 0, 6.95, 12.8, 1.6, .64, board(0));
      const w = Math.min(5.4, out - 7);
      for (const s of [-1, 1])
        panel(p, g, s * (6.6 + w / 2 + (out - 6.6 - w) / 2), 7.07, w, w / 4, .64, ad(s > 0 ? 4 : 1));
    }
    // Lamps under the beam and the clock on top of it share one small picture.
    p.box(f, [-3.35, 3.35], [5.42, 6.72], [-.16, .16], shell, dark, 'flrbd');
    for (const x of [-2.6, 2.6])
      p.box(f, [x - .06, x + .06], [6.6, 6.85], [-.06, .06], steel, dark, 'flrb');
    p.box(f, [-1.75, 1.75], [8.75, 9.85], [-.2, .2], shell, dark, 'flrbt');
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 256;
    const x = cv.getContext('2d'), t = own(new THREE.CanvasTexture(cv));
    // The clock is drawn again and again.
    t.onUpdate = null;
    t.colorSpace = THREE.SRGBColorSpace;
    const at = (w, y, h, z, v0, v1) => [f, b].map(g => ({ g, w, y, h, z, v0, v1 }));
    const g = new THREE.BufferGeometry(), P = [], U = [], I = [];
    for (const { g: r, w, y, h, z, v0, v1 } of [...at(3.3, 5.45, 1.24, .17, 0, .4), ...at(1.65, 8.8, 1, .21, .45, 1)]) {
      const n = P.length / 3;
      for (const [a, q, m, v] of [[-w, y, 0, v0], [w, y, 1, v0], [w, y + h, 1, v1], [-w, y + h, 0, v1]]) {
        P.push(r.o[0] + r.x[0] * a + r.z[0] * z, r.o[1] + q, r.o[2] + r.x[2] * a + r.z[2] * z);
        U.push(m, v);
      }
      I.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(2.2, 2.2, 2.2) })));
    let shown = '';
    // state: how many rows of red lamps burn, 6 = green, 0 = dark. now: text of the clock.
    const show = (state, now) => {
      const key = state + now;
      if (key === shown)
        return;
      shown = key;
      x.fillStyle = '#050506';
      x.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 2; j++) {
          const on = state === 6 ? '#28ff62' : i < state ? '#ff1e10' : '#1c1414', X = 51 + i * 102.5, Y = 256 - 75 + j * 50;
          x.fillStyle = on;
          x.beginPath();
          x.arc(X, Y, 20, 0, 7);
          x.fill();
          x.fillStyle = state === 6 ? '#d8ffe2' : i < state ? '#ffb7a6' : '#2b2220';
          x.beginPath();
          x.arc(X - 5, Y - 5, 6, 0, 7);
          x.fill();
        }
      x.fillStyle = '#ffb13b';
      x.font = '800 128px "Sofia Sans Extra Condensed", sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.letterSpacing = '6px';
      x.fillText(now, 259, 76);
      t.needsUpdate = true;
    };
    show(0, '0:00.0');
    return show;
  };

  const bridge = (i, n) => {
    const s = Math.round(i * tr.N), p = pileAt(s), f = frame(s), b = turned(f), out = W + 1.3;
    for (const k of [-1, 1]) {
      const x = k * (W + 1), r = (a, w) => [x + a - w / 2, x + a + w / 2];
      p.box(f, r(0, 1.1), [-.6, .55], [-.6, .6], foot, plain, 'flrbt', .5);
      for (let j = 0; j < 3; j++)
        p.box(f, r(0, .5), [.55 + j * 2, 2.55 + j * 2], [-.3, .3], body, plain, 'flrb');
      p.box(f, r(0, .56), [2.6, 2.75], [-.33, .33], white, line, 'flrb');
    }
    long(p, f, -out, out, [6.5, 7.05], [-.32, .32], shell, dark, 2, 'fbtdlr');
    const y = 6.1, h = 1.7;
    for (const g of [f, b]) {
      panel(p, g, 0, y, h * 2, h, .42, board(n + 1));
      for (const k of [-1, 1])
        panel(p, g, k * (h + .35 + h * 1.35), y + .22, h * 2.7, h * .675, .42, ad((n * 2 + (k > 0 ? 3 : 5) + tr.N) % 7 + 1));
      p.box(g, [-h - .08, h + .08], [y - .08, y + h + .08], [.33, .41], shell, dark, 'flrtd');
      for (const k of [-1, 1])
        p.box(g, [-1, 1].map(e => k * (h * 2.35 + .35) + e * (h * 1.35 + .06)), [y + .16, y + h * .675 + .28], [.33, .41], shell, dark, 'flrtd');
      // Lamps that light the boards from above.
      for (const x of [-6, -4.4, -.8, .8, 4.4, 6]) {
        const top = y + (Math.abs(x) > h ? .22 + h * .675 : h);
        p.box(g, [x - .025, x + .025], [top + .16, top + .21], [.1, 1.0], steel, dark, 'tdlr');
        p.box(g, [x - .22, x + .22], [top + .12, top + .20], [.78, 1.0], shell, dark, 'flrt');
        p.quad(g, [[x - .20, top + .12, .80], [x + .20, top + .12, .80], [x + .20, top + .12, .98], [x - .20, top + .12, .98]],
          [white[0], white[1], white[0] + white[2], white[1] + white[3]], light);
      }
    }
  };
  THIRDS[id].forEach(bridge);
  const feet = [0, ...THIRDS[id].map(i => Math.round(i * tr.N))].flatMap(s => [-1, 1].map(k => {
    const q = spot(tr, s, k * (W + 1), true);
    return [q.x, q.z, 2.5];
  }));
  return { show: start(), feet };
}
