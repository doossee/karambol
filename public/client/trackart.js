import * as THREE from 'three';
import { BRAND, BRAND_SIZE } from '../shared/brand.js';
import { own, photo } from './assets.js';
import { seeded } from './kit.js';

// One picture per track for everything a race puts beside and over the road: faces of the barriers, fences, small materials, banners, boards.
// Faces are 8 m long and 1 m high, wrap along the road and hold the relief too: dark is deep.
export const W = 2048, H = 1536, PX = 256;
const ROW = { face0: [0, 256], face1: [256, 256], face2: [512, 256], mesh: [768, 128] };
const CELLS = 896, SMALL = ['steel', 'rust', 'wood', 'rubber', 'plastic', 'paint', 'stone', 'dark'];
const BRANDS = 1152, BOARDS = 1408;

// Places in the picture as [u0, v0, width, height]; v grows upwards.
const area = (x, y, w, h, e = 0) => [(x + e) / W, 1 - (y + h - e) / H, (w - 2 * e) / W, (h - 2 * e) / H];
export const face = n => area(0, ROW['face' + n][0], W, 256, 0).map((v, i) => i === 1 ? v + 2 / H : i === 3 ? v - 4 / H : v);
export const MESH = area(0, 768, W, 128);
export const small = name => area(SMALL.indexOf(name) * 256, CELLS, 256, 256, 4);
export const ad = n => area(n % 4 * 512, BRANDS + (n >> 2) * 128, 512, 128, 2);
export const board = n => n ? area(1024 + (n - 1) * 256, BOARDS, 256, 128, 2) : area(0, BOARDS, 1024, 128, 2);

const FONT = '"Sofia Sans Extra Condensed", sans-serif';

class Painter {
  constructor(low) {
    this.k = low ? .5 : 1;
    this.cv = document.createElement('canvas');
    this.cv.width = W * this.k;
    this.cv.height = H * this.k;
    this.x = this.cv.getContext('2d');
    this.x.scale(this.k, this.k);
    this.rnd = seeded(77);
    const n = document.createElement('canvas');
    n.width = n.height = 256;
    const y = n.getContext('2d', { willReadFrequently: true });
    y.drawImage(photo('road', 'noise'), 0, 0, 256, 256);
    this.noise = y.getImageData(0, 0, 256, 256).data;
    this.veils = new Map();
  }
  // A cloudy stain that repeats every 256 px: channel 0 large, 1 small spots, 2 streaks along x.
  veil(channel, lo, hi, color) {
    const key = [channel, lo, hi, color].join();
    if (this.veils.has(key))
      return this.veils.get(key);
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d'), { r, g, b } = new THREE.Color(color).convertLinearToSRGB(), d = x.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) {
      const t = Math.max(0, Math.min(1, (this.noise[i + channel] / 255 - lo) / (hi - lo)));
      d.data[i] = r * 255;
      d.data[i + 1] = g * 255;
      d.data[i + 2] = b * 255;
      d.data[i + 3] = t * t * (3 - 2 * t) * 255;
    }
    x.putImageData(d, 0, 0);
    this.veils.set(key, c);
    return c;
  }
  in(x0, y0, w, h, f) {
    const { x } = this;
    x.save();
    x.beginPath();
    x.rect(x0, y0, w, h);
    x.clip();
    x.translate(x0, y0);
    f(x, w, h);
    x.restore();
  }
  stain(x, w, h, channel, lo, hi, color, alpha, sx = 1, sy = sx) {
    x.save();
    x.globalAlpha = alpha;
    x.scale(sx, sy);
    x.fillStyle = x.createPattern(this.veil(channel, lo, hi, color), 'repeat');
    x.fillRect(0, 0, w / sx, h / sy);
    x.restore();
  }
  // Streaks that run down: the noise turned by a quarter.
  run(x, w, h, lo, hi, color, alpha, sx = 1, sy = 1) {
    x.save();
    x.globalAlpha = alpha;
    x.transform(0, sy, sx, 0, 0, 0);
    x.fillStyle = x.createPattern(this.veil(2, lo, hi, color), 'repeat');
    x.fillRect(0, 0, h / sy, w / sx);
    x.restore();
  }
  grain(x, w, h, alpha, size = 512) {
    x.save();
    x.globalAlpha = alpha;
    x.globalCompositeOperation = 'luminosity';
    const g = photo('road', 'agg');
    for (let i = 0; i < w; i += size)
      for (let j = 0; j < h; j += size)
        x.drawImage(g, i, j, size, size);
    x.restore();
  }
  // Paint with small chips in it, more of them low down where stones hit and cars scrape.
  worn(x, w, h, lo, hi, draw, alpha = 1) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const y = c.getContext('2d');
    draw(y, w, h);
    y.globalCompositeOperation = 'destination-out';
    this.stain(y, w, h, 1, lo + .10, hi + .06, '#000', 1, 1.1);
    for (let k = 0; k < 4; k++) {
      y.save();
      y.beginPath();
      y.rect(0, h * (.52 + k * .12), w, h * .12);
      y.clip();
      this.stain(y, w, h, 0, lo + .06 - .03 * k, hi + .04, '#000', .4 + .2 * k, 1.1);
      y.restore();
    }
    x.save();
    x.globalAlpha = alpha;
    x.drawImage(c, 0, 0);
    x.restore();
  }
  // Rubber left by cars that leaned on the wall, and dirt thrown up from the road.
  battered(x, w, h, n = 22, dirt = .6) {
    const { rnd } = this;
    for (let i = 0; i < n; i++) {
      const l = 90 + rnd() * 460, X = rnd() * w, Y = h - 26 - rnd() * 125, t = 2 + rnd() * 9, g = x.createLinearGradient(X, 0, X + l, 0), a = .15 + rnd() * .5;
      g.addColorStop(0, 'rgba(14,13,13,0)');
      g.addColorStop(.3 + rnd() * .4, `rgba(14,13,13,${a})`);
      g.addColorStop(1, 'rgba(14,13,13,0)');
      x.fillStyle = g;
      for (const o of [0, -w])
        x.fillRect(X + o, Y, l, t);
    }
    const g = x.createLinearGradient(0, h, 0, h - 120);
    g.addColorStop(0, `rgba(44,36,28,${dirt})`);
    g.addColorStop(.4, `rgba(44,36,28,${dirt * .4})`);
    g.addColorStop(1, 'rgba(44,36,28,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  }
  text(x, t, cx, cy, size, color, { font = FONT, weight = 800, gap = 0, slant = 0, wide = 1 } = {}) {
    x.save();
    x.translate(cx, cy);
    x.transform(wide, 0, -slant, 1, 0, 0);
    x.fillStyle = color;
    x.font = `${weight} ${size}px ${font}`;
    x.letterSpacing = gap + 'px';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(t, gap / 2, size * .04);
    x.restore();
  }
}

const poly = (x, p) => {
  x.beginPath();
  p.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a, b));
  x.fill();
};
const ring = (x, cx, cy, r, w, color, a = 0, b = 7) => {
  x.strokeStyle = color;
  x.lineWidth = w;
  x.beginPath();
  x.arc(cx, cy, r, a, b);
  x.stroke();
};

function concrete(p, x, w, h, tone, dark = '#4a443c') {
  x.fillStyle = tone;
  x.fillRect(0, 0, w, h);
  p.grain(x, w, h, .16);
  p.stain(x, w, h, 0, .42, .85, dark, .40, 2);
  p.stain(x, w, h, 1, .55, .9, '#f2eee4', .22, 1);
  p.run(x, w, h, .52, .95, dark, .45, 1, 2);
  for (let i = 0; i < 260; i++) {
    x.fillStyle = `rgba(30,27,24,${.2 + p.rnd() * .4})`;
    x.fillRect(p.rnd() * w, p.rnd() * h, 1.5 + p.rnd() * 2.5, 1.5 + p.rnd() * 2);
  }
}
// Upright joints between elements, with chipped edges.
function joints(p, x, w, h, step, width = 6) {
  for (let X = 0; X <= w; X += step) {
    x.fillStyle = '#14120f';
    x.fillRect(X - width / 2, 0, width, h);
    for (let i = 0; i < 5; i++) {
      const Y = p.rnd() * h, s = 3 + p.rnd() * 9;
      x.fillStyle = '#5c564c';
      x.fillRect(X + (p.rnd() < .5 ? -s : 0) , Y, s, 4 + p.rnd() * 16);
    }
    x.fillStyle = '#ffffff26';
    x.fillRect(X + width / 2, 0, 2.5, h);
  }
}

function coursed(p, x, w, h, { tones, rows, length, joint = 4, deep = '#3a3026', uneven = .5 }) {
  x.fillStyle = deep;
  x.fillRect(0, 0, w, h);
  let y = 0;
  rows.forEach((r, k) => {
    const n = Math.round(w / (length * (.85 + .3 * ((k * 7) % 3) / 2))), cuts = Array.from({ length: n }, (_, i) => (i + (p.rnd() - .5) * uneven + (k % 2) * .5) * w / n);
    for (let i = 0; i < n; i++) {
      const a = cuts[i], b = i + 1 < n ? cuts[i + 1] : cuts[0] + w, tone = tones[Math.floor(p.rnd() * tones.length)];
      for (const o of [0, -w]) {
        x.fillStyle = tone;
        x.beginPath();
        x.roundRect(a + o + joint / 2, y + joint / 2, b - a - joint, r - joint, 5);
        x.fill();
        x.fillStyle = '#ffffff2e';
        x.fillRect(a + o + joint / 2 + 4, y + joint / 2, b - a - joint - 8, 3);
        x.fillStyle = '#00000038';
        x.fillRect(a + o + joint / 2 + 4, y + r - joint / 2 - 4, b - a - joint - 8, 4);
      }
    }
    y += r;
  });
}

const FACES = {
  newyork: [(p, x, w, h) => {
    concrete(p, x, w, h, '#9b968b');
    p.worn(x, w, h, .58, .74, y => {
      for (let i = 0; i < 17; i++) {
        y.fillStyle = i % 2 ? '#e8e4d8' : '#d2611f';
        poly(y, [[1090 + i * 56, 24], [1146 + i * 56, 24], [1100 + i * 56, 126], [1044 + i * 56, 126]]);
      }
      y.clearRect(0, 0, 1042, h);
      p.text(y, 'KBL 114', 150, 60, 44, '#2a2926', { gap: 4 });
    }, .92);
    for (const X of [256, 768, 1280, 1792]) {
      x.fillStyle = '#12100e';
      x.fillRect(X - 40, h - 26, 80, 26);
    }
    p.battered(x, w, h, 30);
    joints(p, x, w, h, 1024, 4);
  }, (p, x, w, h) => {
    concrete(p, x, w, h, '#a39d91');
    p.worn(x, w, h, .60, .76, y => {
      y.fillStyle = '#e3dfd3';
      y.fillRect(0, 0, 1024, 150);
      y.fillStyle = '#1f3f63';
      y.fillRect(0, 58, 1024, 40);
      y.fillStyle = '#d8a51f';
      y.fillRect(1024, 0, 1024, 44);
    });
    for (const X of [256, 768, 1280, 1792]) {
      x.fillStyle = '#12100e';
      x.fillRect(X - 40, h - 26, 80, 26);
    }
    p.battered(x, w, h, 30);
    joints(p, x, w, h, 1024, 4);
  }],
  paris: [(p, x, w, h) => {
    coursed(p, x, w, h, { tones: ['#a9a6a3', '#9d9a98', '#b3b0ab', '#a49d97'], rows: [256], length: 410, joint: 6, deep: '#33302c', uneven: .12 });
    p.grain(x, w, h, .34, 256);
    p.stain(x, w, h, 1, .55, .9, '#5a4d44', .35, 1);
    p.run(x, w, h, .5, .95, '#3a352f', .28, 1, 1.4);
    p.battered(x, w, h, 22, .5);
  }, (p, x, w, h) => {
    coursed(p, x, w, h, { tones: ['#b0aca6', '#a39f9b', '#bab5ad'], rows: [128, 128], length: 300, joint: 5, deep: '#33302c', uneven: .3 });
    p.grain(x, w, h, .34, 256);
    p.run(x, w, h, .5, .95, '#3a352f', .28, 1, 1.4);
    p.battered(x, w, h, 22, .5);
  }],
  samarkand: [(p, x, w, h) => {
    coursed(p, x, w, h, { tones: ['#d8c19a', '#cdb48b', '#dfcaa6', '#c6ab82'], rows: [44, 88, 62, 62], length: 170, joint: 4, deep: '#7d6646', uneven: .4 });
    p.grain(x, w, h, .20, 512);
    // A band of glazed stars.
    x.fillStyle = '#0c4f63';
    x.fillRect(0, 42, w, 92);
    for (let i = 0; i < 32; i++) {
      const X = i * 64 + 32;
      x.save();
      x.translate(X, 88);
      for (const [r, c, t] of [[34, '#1a93a0', 0], [34, '#1a93a0', 1], [23, '#e6dcc2', 0], [23, '#e6dcc2', 1], [13, '#173a78', 0], [13, '#173a78', 1]]) {
        x.save();
        x.rotate(t * Math.PI / 4);
        x.fillStyle = c;
        x.fillRect(-r * .72, -r * .72, r * 1.44, r * 1.44);
        x.restore();
      }
      x.fillStyle = '#d9a63a';
      poly(x, [[32, -8], [40, 0], [32, 8], [24, 0]]);
      x.restore();
      x.fillStyle = '#00222c70';
      x.fillRect(i * 64, 42, 1.5, 92);
    }
    x.fillStyle = '#e8d8b2';
    x.fillRect(0, 38, w, 5);
    x.fillRect(0, 133, w, 5);
    p.stain(x, w, h, 1, .62, .9, '#c9b189', .8, 1);
    p.run(x, w, h, .55, .95, '#7a6242', .4, 1, 1.5);
    p.battered(x, w, h, 14, .35);
  }, (p, x, w, h) => {
    coursed(p, x, w, h, { tones: ['#c9a06c', '#b98c5b', '#d3ae7c', '#be9565'], rows: Array(12).fill(256 / 12), length: 64, joint: 4, deep: '#8d7350', uneven: .1 });
    p.grain(x, w, h, .20, 512);
    x.fillStyle = '#125e73';
    for (let i = 0; i < 64; i++)
      poly(x, [[i * 32, 96], [i * 32 + 16, 74], [i * 32 + 32, 96], [i * 32 + 16, 118]]);
    p.stain(x, w, h, 0, .5, .9, '#d8c29a', .5, 2);
    p.battered(x, w, h, 14, .35);
  }],
  dubai: [(p, x, w, h) => {
    concrete(p, x, w, h, '#d9d4c8', '#a08a68');
    x.fillStyle = '#c4a77c';
    x.fillRect(0, 150, w, 106);
    p.stain(x, w, h, 1, .5, .9, '#d8bf95', .5, 2);
    x.fillStyle = '#8c6f48';
    x.fillRect(0, 148, w, 4);
    p.run(x, w, h, .55, .95, '#a98d62', .55, 1, 1.5);
    p.battered(x, w, h, 22, .25);
    joints(p, x, w, h, 1024, 5);
  }, (p, x, w, h) => {
    concrete(p, x, w, h, '#d9d4c8', '#a08a68');
    p.worn(x, w, h, .62, .78, y => {
      for (let i = 0; i < 17; i++) {
        y.fillStyle = i % 2 ? '#16171a' : '#e2b31c';
        poly(y, [[i * 128 - 40, 0], [i * 128 + 88, 0], [i * 128 + 40, 96], [i * 128 - 88, 96]]);
      }
    });
    x.fillStyle = '#c4a77c';
    x.fillRect(0, 170, w, 86);
    p.run(x, w, h, .55, .95, '#a98d62', .45, 1, 1.5);
    p.battered(x, w, h, 30, .25);
    joints(p, x, w, h, 1024, 5);
  }],
  tokyo: [(p, x, w, h) => {
    concrete(p, x, w, h, '#86888b', '#26282c');
    p.run(x, w, h, .5, .9, '#1c1e22', .6, 1, 2);
    p.battered(x, w, h, 26, .6);
    joints(p, x, w, h, 512, 5);
  }, (p, x, w, h) => {
    x.fillStyle = '#a6abad';
    x.fillRect(0, 0, w, h);
    p.stain(x, w, h, 0, .45, .95, '#787f82', .4, 3);
    p.run(x, w, h, .68, .98, '#6b4630', .5, .5, 1);
    for (let X = 0; X < w; X += 512) {
      x.fillStyle = '#2c2f31';
      x.fillRect(X, 0, 3, h);
      for (const [a, b] of [[14, 60], [14, 190], [-14, 60], [-14, 190]]) {
        x.beginPath();
        x.arc(X + a, b, 6, 0, 7);
        x.arc(X + a + w, b, 6, 0, 7);
        x.fill();
      }
    }
    p.battered(x, w, h, 40, 0);
  }],
  alps: [(p, x, w, h) => {
    x.fillStyle = '#b4babd';
    x.fillRect(0, 0, w, h);
    p.stain(x, w, h, 1, .4, .9, '#7f888d', .5, 1);
    p.stain(x, w, h, 0, .5, .95, '#e6ebee', .4, 2);
    p.run(x, w, h, .66, .95, '#6b4a30', .6, .5, 1);
    for (let X = 0; X < w; X += 512) {
      x.fillStyle = '#33383b';
      x.fillRect(X, 0, 3, h);
      for (const [a, b] of [[16, 60], [16, 190], [-16, 60], [-16, 190], [256, 126]]) {
        x.beginPath();
        x.arc(X + a, b, 7, 0, 7);
        x.fill();
      }
    }
    p.battered(x, w, h, 34, 0);
  }, (p, x, w, h) => {
    coursed(p, x, w, h, { tones: ['#8f9090', '#a3a19b', '#7f8385', '#b0aca2', '#989389'], rows: [62, 54, 70, 70], length: 120, joint: 8, deep: '#2c2b28', uneven: .8 });
    p.grain(x, w, h, .4, 256);
    p.stain(x, w, h, 0, .5, .8, '#5d6b3a', .5, 1);
    p.stain(x, w, h, 1, .6, .85, '#c9c8b8', .4, 1);
    p.battered(x, w, h, 10, .5);
  }],
  monument: [(p, x, w, h) => {
    x.fillStyle = '#8a5133';
    x.fillRect(0, 0, w, h);
    p.stain(x, w, h, 1, .35, .8, '#4b2a1c', .7, 1);
    p.stain(x, w, h, 0, .45, .9, '#b06a3c', .6, 2);
    p.run(x, w, h, .5, .95, '#2e1b14', .6, .5, 1);
    for (let X = 0; X < w; X += 512) {
      x.fillStyle = '#1d120d';
      x.fillRect(X, 0, 4, h);
      for (const [a, b] of [[16, 60], [16, 190], [-16, 60], [-16, 190], [256, 126]]) {
        x.beginPath();
        x.arc(X + a, b, 7, 0, 7);
        x.fill();
      }
    }
    p.battered(x, w, h, 26, 0);
  }, (p, x, w, h) => {
    timber(p, x, w, h);
  }],
  rio: [(p, x, w, h) => {
    x.fillStyle = '#e4dfd2';
    x.fillRect(0, 0, w, h);
    // Small stones: a black crest that swells and thins, a green one behind it, a line above and below.
    const ribbon = (color, turn, thick, swell) => {
      x.fillStyle = color;
      x.beginPath();
      const at = (X, s) => 104 + 42 * Math.sin(X / 256 * Math.PI - turn) + s * (thick + swell * Math.cos(X / 256 * Math.PI - turn));
      for (let X = 0; X <= w; X += 8)
        x.lineTo(X, at(X, -1));
      for (let X = w; X >= 0; X -= 8)
        x.lineTo(X, at(X, 1));
      x.fill();
    };
    ribbon('#2f6f56', 1.2, 9, 4);
    ribbon('#22262c', 0, 17, 13);
    for (const y of [22, 180]) {
      x.fillStyle = '#2a2e35';
      x.fillRect(0, y, w, 9);
    }
    const C = 10;
    for (let j = 0; j < h / C; j++)
      for (let i = 0; i < w / C; i++) {
        const X = (i + (j % 2) * .5 + (p.rnd() - .5) * .3) * C, t = p.rnd();
        x.fillStyle = t < .5 ? `rgba(20,16,12,${(.5 - t) * .5})` : `rgba(255,250,238,${(t - .5) * .4})`;
        x.fillRect(X, j * C, C, C);
        x.fillStyle = 'rgba(70,62,52,.55)';
        x.fillRect(X, j * C, 1.6, C);
        x.fillRect(X, j * C, C, 1.4);
      }
    p.run(x, w, h, .55, .95, '#5e5444', .5, 1, 1.5);
    p.stain(x, w, h, 0, .6, .9, '#6f6552', .35, 2);
    p.battered(x, w, h, 24, .45);
  }, (p, x, w, h) => {
    concrete(p, x, w, h, '#d6cfc0');
    // A painted wall: broad ribbons that cross each other, faded by the sun.
    p.worn(x, w, h, .58, .76, y => {
      y.fillStyle = '#1f5b58';
      y.fillRect(0, 0, w, h);
      for (const [color, mid, sway, wide, turn, phase] of [['#d9cfb6', 150, 62, 74, 1, 0], ['#c2852b', 96, 48, 40, 2, 1.7], ['#9f4329', 196, 40, 46, 1, 2.6], ['#20405f', 60, 34, 34, 2, 4.1]]) {
        y.fillStyle = color;
        y.beginPath();
        const edge = (X, s) => mid + sway * Math.sin(X / 512 * Math.PI * turn + phase) + s * wide * (.62 + .38 * Math.sin(X / 1024 * Math.PI * turn + phase * 2));
        for (let X = 0; X <= w; X += 16)
          y.lineTo(X, edge(X, -1));
        for (let X = w; X >= 0; X -= 16)
          y.lineTo(X, edge(X, 1));
        y.fill();
      }
    });
    p.battered(x, w, h, 24, .45);
  }],
};

function timber(p, x, w, h) {
  x.fillStyle = '#8b7157';
  x.fillRect(0, 0, w, h);
  p.stain(x, w, h, 2, .35, .75, '#4c3a2a', .8, 1, .5);
  p.stain(x, w, h, 2, .6, .9, '#c9b08d', .6, 2, .5);
  for (let i = 0; i < 40 * w / 2048; i++) {
    x.fillStyle = `rgba(24,16,11,${.3 + p.rnd() * .5})`;
    x.fillRect(p.rnd() * w, p.rnd() * h, 60 + p.rnd() * 260, 1.5 + p.rnd() * 2.5);
  }
}

const CELL = {
  steel: (p, x, w, h) => {
    x.fillStyle = '#a9afb2';
    x.fillRect(0, 0, w, h);
    p.stain(x, w, h, 1, .4, .9, '#7d868b', .5, 1);
    p.run(x, w, h, .6, .95, '#5b4636', .4, .5, 1);
  },
  rust: (p, x, w, h) => {
    x.fillStyle = '#6e4431';
    x.fillRect(0, 0, w, h);
    p.stain(x, w, h, 1, .4, .8, '#3a2419', .7, 1);
    p.stain(x, w, h, 0, .5, .9, '#a3643a', .6, 1);
  },
  wood: (p, x, w, h) => {
    x.translate(0, h);
    x.rotate(-Math.PI / 2);
    timber(p, x, h, w);
  },
  rubber: (p, x, w, h) => {
    x.fillStyle = '#4a4a4b';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#1d1d1e';
    for (let i = 0; i < 8; i++)
      x.fillRect(0, i * 32, w, 7);
    for (let i = 0; i < 16; i++)
      x.fillRect(i * 16, 96, 4, 64);
    p.stain(x, w, h, 0, .5, .9, '#8a7f70', .5, 1);
  },
  plastic: (p, x, w, h) => {
    x.fillStyle = '#e9e7e2';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#8d8a86';
    for (const y of [70, 150])
      x.fillRect(0, y, w, 7);
    for (const y of [64, 144]) {
      x.fillStyle = '#fff';
      x.fillRect(0, y, w, 5);
    }
    p.stain(x, w, h, 1, .55, .9, '#8d8478', .4, 1);
    p.battered(x, w, h, 4, .4);
  },
  paint: (p, x, w, h) => {
    x.fillStyle = '#ecebe6';
    x.fillRect(0, 0, w, h);
    p.stain(x, w, h, 0, .55, .95, '#a8a297', .35, 1);
  },
  stone: (p, x, w, h, id) => {
    x.fillStyle = { samarkand: '#d3bb92', paris: '#aaa6a0', rio: '#d8d1c2', alps: '#a19e97' }[id] || '#a6a298';
    x.fillRect(0, 0, w, h);
    p.grain(x, w, h, .22, 256);
    p.stain(x, w, h, 0, .5, .9, '#5a4d3d', .3, 1);
  },
  dark: (p, x, w, h) => {
    x.fillStyle = '#26282b';
    x.fillRect(0, 0, w, h);
    p.stain(x, w, h, 0, .5, .9, '#4a4c4e', .5, 1);
  },
};

const MARKS = [
  (p, x, w, h) => {
    x.fillStyle = '#101113';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#ff5a1f';
    poly(x, [[0, h], [0, h - 16], [w, h - 16], [w, h]]);
    poly(x, [[24, 28], [62, 28], [40, 92], [2, 92]]);
    p.text(x, BRAND, w / 2 + 24, 58, 104 * BRAND_SIZE, '#f4f2ec', { gap: 9 });
  },
  (p, x, w, h) => {
    x.fillStyle = '#d8431c';
    x.fillRect(0, 0, w, h);
    ring(x, 92, 64, 32, 11, '#fff');
    x.fillStyle = '#fff';
    x.beginPath();
    x.arc(122, 40, 13, 0, 7);
    x.fill();
    p.text(x, 'ORBIT', 312, 64, 116, '#fff', { gap: 14 });
  },
  (p, x, w, h) => {
    x.fillStyle = '#13207c';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#4fd0ff';
    poly(x, [[70, 18], [82, 52], [118, 64], [82, 76], [70, 110], [58, 76], [22, 64], [58, 52]]);
    p.text(x, 'NOVA', 232, 64, 108, '#fff', { gap: 6, slant: .18 });
    p.text(x, 'MOBILE', 428, 74, 44, '#8fe0ff', { gap: 3 });
  },
  (p, x, w, h) => {
    x.fillStyle = '#5c0f2a';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = '#d9a86a';
    x.lineWidth = 4;
    x.strokeRect(14, 14, w - 28, h - 28);
    p.text(x, 'VELVET', w / 2, 66, 92, '#f0d2a0', { weight: 400, gap: 30, wide: 1.05 });
  },
  (p, x, w, h) => {
    x.fillStyle = '#f0b41b';
    x.fillRect(0, 0, w, h);
    ring(x, 84, 68, 36, 10, '#141414');
    x.fillStyle = '#141414';
    x.fillRect(79, 14, 10, 14);
    poly(x, [[81, 70], [104, 44], [88, 74]]);
    p.text(x, 'TEMPO', 306, 64, 120, '#141414', { weight: 900, gap: 4, slant: .16 });
  },
  (p, x, w, h) => {
    x.fillStyle = '#ecebe5';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#0c4b86';
    poly(x, [[24, 86], [118, 22], [84, 74], [112, 82], [60, 106], [70, 82]]);
    p.text(x, 'HALCYON', 318, 64, 98, '#0c2f55', { gap: 9 });
  },
  (p, x, w, h) => {
    x.fillStyle = '#0d4f4c';
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      x.fillStyle = i % 2 ? '#e9e2cf' : '#d2573a';
      x.fillRect(18 + i * 13, 18, 6, 92);
    }
    p.text(x, 'MERIDIAN', 312, 64, 92, '#efe9d8', { gap: 8 });
  },
  (p, x, w, h) => {
    x.fillStyle = '#17181c';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#e8e4da';
    x.beginPath();
    x.arc(96, 64, 40, 0, 7);
    x.fill();
    x.fillStyle = '#17181c';
    x.beginPath();
    x.arc(114, 54, 36, 0, 7);
    x.fill();
    p.text(x, 'LUNE', 316, 66, 100, '#e8e4da', { weight: 300, gap: 34 });
  },
];

// What lies at the two sign bridges of a lap (see gates.js).
const NAMES = {
  samarkand: ['REGISTAN', 'MAHALLA'], paris: ['SEINE', 'LE PARC'], dubai: ['TOWERS', 'DUNES'], tokyo: ['SHUTO', 'YOKOCHO'],
  newyork: ['MIDTOWN', 'PARKSIDE'], alps: ['PASSO', 'VALLE'], monument: ['MESA', 'CANYON'], rio: ['ORLA', 'CENTRO'],
};

export function paintTrackside(id, low) {
  const p = new Painter(low);
  FACES[id].forEach((f, n) => p.in(0, ROW['face' + n][0], W, 256, (x, w, h) => f(p, x, w, h)));
  // The dark boards with white arrows outside a sharp bend: chevrons run on from board to board.
  p.in(0, 512, W, 256, (x, w, h) => {
    x.fillStyle = '#0d0f11';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#f1f0ea';
    for (let i = -1; i < 9; i++) {
      const X = i * 256 + 40;
      poly(x, [[X, 26], [X + 92, 26], [X + 182, 128], [X + 92, 230], [X, 230], [X + 90, 128]]);
    }
    p.stain(x, w, h, 0, .5, .95, '#6b675f', .22, 2);
    x.fillStyle = '#f1f0ea';
    x.fillRect(0, 0, w, 7);
    x.fillRect(0, h - 7, w, 7);
    for (let X = 0; X < w; X += 512) {
      x.fillStyle = '#5b5f63';
      x.fillRect(X, 0, 5, h);
    }
  });
  p.in(0, 768, W, 128, (x, w, h) => {
    // Paris has upright bars, the others wire.
    x.strokeStyle = x.fillStyle = id === 'paris' ? '#c3c7c9' : '#8f9698';
    if (id === 'paris')
      for (let i = 0; i < w / 16; i++)
        x.fillRect(i * 16 + 6, 0, 3, h);
    else {
      x.lineWidth = 1.7;
      for (let i = -8; i < w / 16 + 8; i++)
        for (const s of [-1, 1]) {
          x.beginPath();
          x.moveTo(i * 16, 0);
          x.lineTo(i * 16 + s * h, h);
          x.stroke();
        }
    }
  });
  SMALL.forEach((n, i) => p.in(i * 256, CELLS, 256, 256, (x, w, h) => CELL[n](p, x, w, h, id)));
  MARKS.forEach((f, n) => p.in(n % 4 * 512, BRANDS + (n >> 2) * 128, 512, 128, (x, w, h) => {
    f(p, x, w, h);
    // Cloth: soft folds, eyelets, dirt from the road.
    for (let i = 0; i < 7; i++) {
      const X = p.rnd() * w, g = x.createLinearGradient(X, 0, X + 60, 0);
      g.addColorStop(0, '#0000');
      g.addColorStop(.5, i % 2 ? '#00000026' : '#ffffff1c');
      g.addColorStop(1, '#0000');
      x.fillStyle = g;
      x.fillRect(X, 0, 60, h);
    }
    x.fillStyle = '#8d9194';
    for (let i = 0; i <= 4; i++)
      for (const y of [7, h - 7]) {
        x.beginPath();
        x.arc(8 + i * (w - 16) / 4, y, 3.4, 0, 7);
        x.fill();
      }
    p.stain(x, w, h, 0, .55, .95, '#5e564a', .35, 1);
    const g = x.createLinearGradient(0, h, 0, h * .5);
    g.addColorStop(0, '#2c241c80');
    g.addColorStop(1, '#2c241c00');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  }));
  p.in(0, BOARDS, 1024, 128, (x, w, h) => {
    x.fillStyle = '#0c0d0f';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#ff5a1f';
    x.fillRect(0, h - 11, w, 11);
    poly(x, [[34, 24], [92, 24], [62, 96], [4, 96]]);
    poly(x, [[w - 92, 24], [w - 34, 24], [w - 64, 96], [w - 122, 96]]);
    p.text(x, BRAND, w / 2, 60, 112 * BRAND_SIZE, '#f4f2ec', { gap: 26, wide: 1.25 });
  });
  const small3 = [['SECTOR 1', NAMES[id][0]], ['SECTOR 2', NAMES[id][1]], ['SECTOR 3', BRAND], ['FINISH', 'LAP']];
  small3.forEach(([a, b], i) => p.in(1024 + i * 256, BOARDS, 256, 128, (x, w, h) => {
    x.fillStyle = i === 3 ? '#0c0d0f' : '#12161b';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#ff5a1f';
    x.fillRect(0, 0, 8, h);
    p.text(x, a, w / 2 + 4, 46, 66, '#f4f2ec', { gap: 3 });
    p.text(x, b, w / 2 + 4, 98, 40, '#a8b0b8', { gap: 5 });
  }));
  const t = own(new THREE.CanvasTexture(p.cv));
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
