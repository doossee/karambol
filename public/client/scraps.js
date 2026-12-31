// Drawn pictures of what the wind carries over the road: leaves with veins, petals, a page of a newspaper, a flyer, a crumpled bag.
import * as THREE from 'three';

const SIZE = 128, COLS = 4, ROWS = 2;
// Cells of the picture, by name.
export const SCRAP = { plane: 0, linden: 1, willow: 2, petal: 3, page: 4, flyer: 5, bag: 6, bract: 7 };

const outline = (x, points) => {
  x.beginPath();
  points.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b));
  x.closePath();
};
const line = (x, w, ...points) => {
  x.lineWidth = w;
  x.beginPath();
  points.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b));
  x.stroke();
};
// Every leaf stands upright in a cell from -1 to 1, the stem below. Its colour comes from the piece, so here it is only light and dark.
const leaf = (x, points, veins, stem = .95) => {
  x.strokeStyle = '#8d8d8d';
  line(x, .05, [0, stem - .4], [.03, stem - .1], [.0, stem]);
  outline(x, points);
  const g = x.createLinearGradient(-.8, 0, .8, 0);
  for (const [at, c] of [[0, '#d2d2d2'], [.49, '#ffffff'], [.51, '#b4b4b4'], [1, '#e6e6e6']])
    g.addColorStop(at, c);
  x.fillStyle = g;
  x.fill();
  x.save();
  x.clip();
  for (let i = 0; i < 26; i++) {
    x.fillStyle = `rgba(40,30,20,${.06 + .12 * Math.abs(Math.sin(i * 7.7))})`;
    x.beginPath();
    x.arc(Math.sin(i * 3.1) * .8, Math.cos(i * 5.3) * .9, .03 + .08 * Math.abs(Math.sin(i * 2.3)), 0, 7);
    x.fill();
  }
  x.strokeStyle = '#6f6f6f';
  for (const [w, ...v] of veins)
    line(x, w, ...v);
  x.restore();
};
const DRAW = {
  plane(x) {
    const half = [[0, -.95], [.10, -.72], [.24, -.66], [.21, -.46], [.29, -.28], [.46, -.40], [.62, -.40], [.90, -.50], [.84, -.26], [.70, -.14],
      [.66, .02], [.50, .12], [.64, .20], [.78, .38], [.52, .42], [.30, .50], [.06, .44]];
    leaf(x, [...half, ...half.slice(1).reverse().map(([a, b]) => [-a * .96, b + .02])],
      [[0, -.88], [.80, -.44], [-.78, -.42], [.68, .34], [-.66, .36]].map(tip => [.03, [0, .44], tip]));
  },
  linden(x) {
    const points = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 30, s = t <= 1 ? 1 : -1, k = t <= 1 ? t : 2 - t, w = .62 * Math.sin(Math.PI * k ** .72) * (1 - .3 * k) + (i % 2 ? .035 : 0);
      points.push([s * w, .62 - 1.55 * k]);
    }
    leaf(x, points, [[.035, [0, .7], [0, -.9]], ...[-.35, -.1, .15, .4].flatMap(y => [-1, 1].map(s => [.02, [0, y], [s * .55, y - .32]]))]);
  },
  willow(x) {
    const points = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 20, s = t <= 1 ? 1 : -1, k = t <= 1 ? t : 2 - t;
      points.push([s * .20 * Math.sin(Math.PI * k) + .16 * Math.sin(k * 2.4), .75 - 1.68 * k]);
    }
    leaf(x, points, [[.03, [0, .75], [.13, .1], [.12, -.85]]]);
  },
  petal(x) {
    x.beginPath();
    x.moveTo(0, .85);
    x.bezierCurveTo(-.95, .35, -.85, -.85, -.18, -.86);
    x.quadraticCurveTo(-.04, -.74, 0, -.62);
    x.quadraticCurveTo(.05, -.76, .2, -.86);
    x.bezierCurveTo(.88, -.8, .92, .38, 0, .85);
    const g = x.createRadialGradient(0, .7, .05, 0, .1, 1.1);
    g.addColorStop(0, '#a8a8a8');
    g.addColorStop(.5, '#ffffff');
    g.addColorStop(1, '#d8d8d8');
    x.fillStyle = g;
    x.fill();
  },
  bract(x) {
    x.beginPath();
    x.moveTo(0, .8);
    x.bezierCurveTo(-1.1, .3, -.55, -.6, 0, -.95);
    x.bezierCurveTo(.6, -.55, 1.05, .35, 0, .8);
    x.fillStyle = '#f2f2f2';
    x.fill();
    x.strokeStyle = '#a5a5a5';
    for (const s of [-1, 0, 1])
      line(x, .025, [0, .75], [s * .34, .05], [s * .12, -.8]);
  },
  page(x) {
    outline(x, [[-.70, -.93], [.66, -.95], [.72, -.2], [.69, .55], [.44, .95], [-.2, .9], [-.72, .94], [-.68, 0]]);
    x.fillStyle = '#f0ece2';
    x.fill();
    x.save();
    x.clip();
    x.fillStyle = '#2b2b2b';
    x.fillRect(-.58, -.84, 1.12, .13);
    x.fillStyle = '#6e6e6c';
    x.fillRect(-.58, -.62, .62, .42);
    x.fillStyle = '#9a9890';
    for (const [l, t] of [[.12, -.62], [-.58, -.1], [-.2, -.1], [.18, -.1]])
      for (let y = t; y < (t < -.5 ? -.2 : .85); y += .075)
        x.fillRect(l, y, .32 - .1 * Math.abs(Math.sin(y * 31)), .028);
    folds(x);
    x.restore();
  },
  flyer(x) {
    outline(x, [[-.66, -.92], [.68, -.9], [.66, .93], [-.3, .9], [-.68, .72]]);
    x.fillStyle = '#e8571c';
    x.fill();
    x.save();
    x.clip();
    x.fillStyle = '#f4f1ea';
    x.fillRect(-1, .15, 2, 1);
    x.strokeStyle = '#f4f1ea';
    x.lineWidth = .11;
    x.beginPath();
    x.arc(0, -.45, .24, 0, 7);
    x.stroke();
    x.fillStyle = '#26282b';
    for (const [y, w] of [[.28, .9], [.44, .6], [.58, .75], [.72, .5]])
      x.fillRect(-w / 2, y, w, .06);
    folds(x);
    x.restore();
  },
  bag(x) {
    const points = Array.from({ length: 13 }, (_, i) => {
      const a = i / 13 * Math.PI * 2, r = .72 + .2 * Math.sin(i * 4.1);
      return [Math.cos(a) * r * .9, Math.sin(a) * r];
    });
    outline(x, points);
    x.fillStyle = '#cbb48f';
    x.fill();
    x.save();
    x.clip();
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4, b = a + .5 + .5 * Math.sin(i * 3), c = [Math.sin(i * 1.7) * .3, Math.cos(i * 2.9) * .3];
      outline(x, [c, [Math.cos(a) * 1.1, Math.sin(a) * 1.1], [Math.cos(b) * 1.1, Math.sin(b) * 1.1]]);
      x.fillStyle = i % 2 ? 'rgba(255,250,235,.22)' : 'rgba(60,45,25,.24)';
      x.fill();
    }
    x.restore();
  },
};
function folds(x) {
  for (const [a, b, c, d, dark] of [[-1, -.05, 1, .06, 1], [.04, -1, -.05, 1, 1], [-1, .4, .6, 1, 0], [.2, -1, 1, -.1, 0]]) {
    x.strokeStyle = dark ? 'rgba(40,35,25,.38)' : 'rgba(40,35,25,.2)';
    line(x, .05, [a, b], [c, d]);
    x.strokeStyle = 'rgba(255,255,255,.35)';
    line(x, .025, [a + .03, b + .04], [c + .03, d + .04]);
  }
}

let made;
export function scraps() {
  if (made)
    return made;
  const c = document.createElement('canvas');
  c.width = SIZE * COLS;
  c.height = SIZE * ROWS;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.lineCap = x.lineJoin = 'round';
  for (const [name, i] of Object.entries(SCRAP)) {
    x.save();
    x.translate((i % COLS + .5) * SIZE, (Math.floor(i / COLS) + .5) * SIZE);
    x.scale(SIZE * .47, SIZE * .47);
    DRAW[name](x);
    x.restore();
  }
  const { data } = x.getImageData(0, 0, c.width, c.height);
  // Clear pixels count as light ones in the smaller pictures, or every edge would grow a black line.
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] < 8)
      data[i] = data[i + 1] = data[i + 2] = 190;
  made = new THREE.DataTexture(data, c.width, c.height);
  Object.assign(made, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter, anisotropy: 4, needsUpdate: true });
  return made;
}
