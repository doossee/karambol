import * as THREE from 'three';
import { canvasTex, seeded } from './kit.js';

// Piers of the railway in Tokyo: concrete cast in lifts of 1.8 m between boards of steel, with thirty years of rain on it. The picture
// holds two faces of the shaft side by side, below them the front of the crosshead.
const WIDE = 1024, TALL = 2048, FACE = 512, PX = 170, SHAFT = 1776, HEAD = TALL - SHAFT;
const LOW = 14.4 - SHAFT / PX, TOP = 14.4;
const row = y => (TOP - y) * PX;

const BILLS = [['LIVE', 'house B2', '#c3322b', '#f2e6cf'], ['SUMO', 'autumn', '#e8dcc0', '#1d1d20'], ['HANABI', 'river, 8 pm', '#1b2c5c', '#ffcf5a'], ['ROOM', 'to let', '#d8d5cb', '#1b4f9c'],
  ['JAZZ', 'late night', '#d9a62c', '#241a12'], ['CIRCUS', 'last week', '#e6e0d2', '#b5231c']];

function paint(x, bump) {
  const r = seeded(77), both = f => [x, bump].forEach(f), between = (a, b) => a + r() * (b - a);
  x.fillStyle = '#8b8880';
  bump.fillStyle = '#808080';
  both(c => c.fillRect(0, 0, WIDE, TALL));
  const spotted = (n, small, large, dark, light) => {
    for (let k = 0; k < n; k++) {
      const X = r() * WIDE, Y = r() * TALL, R = between(small, large), g = x.createRadialGradient(X, Y, 0, X, Y, R), c = r() < .55 ? dark : light;
      g.addColorStop(0, c);
      g.addColorStop(1, c.replace(/[\d.]+\)$/, '0)'));
      x.fillStyle = g;
      x.fillRect(X - R, Y - R, R * 2, R * 2);
    }
  };
  // Every lift has its own mix, so its own tone.
  for (let k = 0, y = 0; y < SHAFT; k++, y += 306)
    for (const X of [0, FACE]) {
      x.fillStyle = ['rgba(60,54,46,.16)', 'rgba(236,232,220,.10)', 'rgba(70,72,74,.10)', 'rgba(226,214,190,.12)'][(k + (X ? 1 : 0)) % 4];
      x.fillRect(X, y, FACE, 306);
    }
  spotted(150, 40, 190, 'rgba(44,40,34,.13)', 'rgba(235,230,216,.10)');
  spotted(420, 6, 26, 'rgba(40,37,32,.12)', 'rgba(240,236,224,.12)');
  for (let k = 0; k < 1500; k++) {
    const q = between(.8, 2.6), X = r() * WIDE, Y = r() * TALL;
    x.fillStyle = 'rgba(34,31,27,.42)';
    bump.fillStyle = '#4a4a4a';
    both(c => c.fillRect(X, Y, q, q));
  }
  const joint = (X, Y, w, h) => {
    x.fillStyle = 'rgba(28,25,21,.62)';
    x.fillRect(X, Y, w, h);
    x.fillStyle = 'rgba(238,234,222,.24)';
    x.fillRect(X + (w < h ? w : 0), Y + (w < h ? 0 : h), w < h ? 2 : w, w < h ? h : 2);
    bump.fillStyle = '#1c1c1c';
    bump.fillRect(X, Y, w, h);
  };
  const run = (X, Y, w, l, c) => {
    const g = x.createLinearGradient(0, Y, 0, Y + l);
    g.addColorStop(0, `rgba(${c})`);
    g.addColorStop(.25, `rgba(${c})`);
    g.addColorStop(1, c.replace(/[\d.]+$/, '0)').replace(/^/, 'rgba('));
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(X, Y);
    x.quadraticCurveTo(X - w * .2, Y + l * .5, X + w * .3, Y + l);
    x.lineTo(X + w * .6, Y + l);
    x.quadraticCurveTo(X + w * 1.2, Y + l * .4, X + w, Y);
    x.fill();
  };
  for (const X of [0, FACE])
    for (let y = 306; y < SHAFT + 100; y += 306) {
      const from = y - 306;
      if (y < SHAFT)
        joint(X, y, FACE, 4);
      for (let k = 1; k < 3; k++)
        joint(X + k * FACE / 3, from, 3, 306);
      for (let k = 0; k < 12; k++) {
        const hx = X + FACE / 3 * (k % 3 + (k % 6 < 3 ? .24 : .76)), hy = from + (k < 6 ? 74 : 232);
        x.fillStyle = 'rgba(226,221,208,.30)';
        x.fill(new Path2D(`M${hx - 9} ${hy}a9 9 0 1 0 18 0a9 9 0 1 0 -18 0`));
        x.fillStyle = '#25221e';
        bump.fillStyle = '#000';
        both(c => c.fill(new Path2D(`M${hx - 5.5} ${hy - 1}a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0`)));
        if (r() < .4)
          run(hx - 5, hy + 5, 10, between(40, 150), r() < .4 ? '122,62,28,.42' : '40,36,31,.36');
      }
      // Lime that the rain washes out of the joints.
      for (let k = 0; k < 3; k++)
        run(X + r() * FACE, y + 4, between(10, 44), between(50, 210), `226,222,208,${between(.14, .34).toFixed(2)}`);
    }
  // Water that comes down from the deck.
  for (let k = 0; k < 74; k++)
    run(k % 2 * FACE + Math.pow(r(), k % 3 ? 1 : 3) * FACE, -8, between(8, 58), between(160, 1150) * (k % 5 ? .7 : 1.3), `33,30,25,${between(.16, .40).toFixed(2)}`);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  // Posters: old ones torn, new ones on top of them.
  const bill = (X, y, w, h, k, tilt) => {
    const [a, b, back, ink] = BILLS[k % BILLS.length];
    x.save();
    x.translate(X, row(y));
    x.rotate(tilt);
    x.fillStyle = back;
    x.fillRect(-w / 2, -h / 2, w, h);
    x.fillStyle = ink;
    x.font = `800 ${w * .4}px "Sofia Sans Extra Condensed", sans-serif`;
    x.fillText(a, 0, -h * .33, w * .86);
    // Below the name: rays of a rising sun, a crowd of heads, or a large disc with a bar across it.
    x.beginPath();
    if (k % 3 === 0)
      for (let q = 0; q < 9; q++) {
        x.moveTo(0, h * .16);
        x.arc(0, h * .16, w * .42, Math.PI * (1 + q / 9), Math.PI * (1 + (q + .5) / 9));
      }
    else if (k % 3 === 1)
      for (let q = 0; q < 11; q++) {
        x.moveTo((q % 6 - 2.5) * w * .15, h * (q < 6 ? .08 : -.02));
        x.arc((q % 6 - (q < 6 ? 2.5 : 2)) * w * .15, h * (q < 6 ? .08 : -.04), w * .075, 0, 7);
      }
    else
      x.arc(0, -h * .01, w * .24, 0, 7);
    x.fill();
    if (k % 3 === 2) {
      x.fillStyle = back;
      x.fillRect(-w * .3, -h * .03, w * .6, h * .05);
      x.fillStyle = ink;
    }
    x.font = `600 ${w * .15}px "Sofia Sans", sans-serif`;
    x.fillText(b, 0, h * .27, w * .84);
    x.fillText('tel 5512 08', 0, h * .4, w * .7);
    x.fillStyle = 'rgba(120,112,98,.34)';
    x.fillRect(-w / 2, -h / 2, w, h);
    // A corner is gone.
    x.fillStyle = '#7f7b72';
    x.beginPath();
    x.moveTo(w / 2 + 1, h / 2 + 1);
    x.lineTo(w * between(.1, .34), h / 2 + 1);
    x.lineTo(w * .4, h * .36);
    x.lineTo(w / 2 + 1, h * between(.1, .3));
    x.fill();
    x.restore();
    bump.fillStyle = '#9c9c9c';
    bump.fillRect(X - w / 2, row(y) - h / 2, w, h);
  };
  [[70, 7.9, 0], [168, 8.02, 2], [262, 7.86, 1], [372, 8.05, 4], [452, 7.9, 3], [118, 8.95, 5], [410, 9.1, 0]].forEach(([X, y, k]) => bill(FACE + X, y, 84, 122, k, between(-.03, .03)));
  bill(70, 7.8, 84, 122, 2, .02);
  bill(440, 7.86, 84, 122, 5, -.02);
  // Height of the way through, and the number of the pier.
  const plate = (X, y, w, h, back, edge) => {
    x.fillStyle = 'rgba(20,18,15,.45)';
    x.fillRect(X - w / 2 + 4, row(y) - h / 2 + 7, w, h);
    x.fillStyle = edge;
    x.fillRect(X - w / 2, row(y) - h / 2, w, h);
    x.fillStyle = back;
    x.fillRect(X - w / 2 + 7, row(y) - h / 2 + 7, w - 14, h - 14);
    bump.fillStyle = '#c8c8c8';
    bump.fillRect(X - w / 2, row(y) - h / 2, w, h);
  };
  plate(FACE / 2, 9.75, 330, 172, '#e3ad1e', '#15161a');
  x.fillStyle = '#15161a';
  x.font = '800 112px "Sofia Sans Extra Condensed", sans-serif';
  x.fillText('8.4 m', FACE / 2, row(9.75) + 8);
  for (const s of [-1, 1])
    x.fill(new Path2D(`M${FACE / 2 + s * 148} ${row(9.75) - 34}l${-s * 34} 34l${s * 34} 34Z`));
  plate(FACE / 2, 11.35, 150, 84, '#d9d8d0', '#2c4f86');
  x.fillStyle = '#1b2f55';
  x.font = '800 60px "Sofia Sans Extra Condensed", sans-serif';
  x.fillText('P 13', FACE / 2, row(11.35) + 4);
  // Worn stripes at the height of the cars, soot of the road over everything.
  x.save();
  x.beginPath();
  x.rect(0, row(7.25), WIDE, 1.45 * PX);
  x.clip();
  x.globalAlpha = .82;
  for (let k = -3; k < 20; k++) {
    x.fillStyle = k % 2 ? '#c8961b' : '#1d1c1b';
    x.beginPath();
    x.moveTo(k * 64, row(5.8));
    x.lineTo(k * 64 + 64, row(5.8));
    x.lineTo(k * 64 + 64 + 247, row(7.25));
    x.lineTo(k * 64 + 247, row(7.25));
    x.fill();
  }
  x.restore();
  for (let k = 0; k < 60; k++)
    run(r() * WIDE, row(between(6.6, 9.8)), between(6, 26), between(60, 260), `40,36,31,${between(.10, .26).toFixed(2)}`);
  const soot = x.createLinearGradient(0, row(9.4), 0, SHAFT);
  soot.addColorStop(0, 'rgba(24,21,18,0)');
  soot.addColorStop(1, 'rgba(24,21,18,.62)');
  x.fillStyle = soot;
  x.fillRect(0, row(9.4), WIDE, SHAFT - row(9.4));
  // The crosshead: dark under the joint of the deck.
  joint(WIDE / 2 - 2, SHAFT, 4, HEAD);
  for (let k = 0; k < 40; k++)
    run(r() * WIDE, SHAFT, between(10, 60), between(60, HEAD), `30,27,23,${between(.2, .5).toFixed(2)}`);
  for (let k = 0; k < 14; k++)
    run(r() * WIDE, SHAFT, between(8, 30), between(80, HEAD), '216,212,198,.24');
}

export function pierMat() {
  const relief = document.createElement('canvas').getContext('2d');
  relief.canvas.width = WIDE;
  relief.canvas.height = TALL;
  const map = canvasTex(WIDE, TALL, x => paint(x, relief), false);
  const bumpMap = canvasTex(WIDE / 2, TALL / 2, x => x.drawImage(relief.canvas, 0, 0, WIDE / 2, TALL / 2), false);
  bumpMap.colorSpace = THREE.NoColorSpace;
  return new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap, bumpScale: 1.6, roughness: .9 });
}

// Four corners from the lower left one round to the upper left one, part: the same corners in the picture, in pixels from the top.
function quad(b, corners, part, tone) {
  const k = b.p.length / 3, [p, q, , s] = corners.map(c => new THREE.Vector3(...c)), n = q.sub(p).cross(s.sub(p)).normalize();
  corners.forEach((c, i) => {
    b.p.push(...c);
    b.n.push(n.x, n.y, n.z);
    b.c.push(tone, tone, tone);
    b.u.push(part[i][0] / WIDE, 1 - part[i][1] / TALL);
  });
  b.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
}

// A pier whose middle is at (x, z): a shaft with bevelled edges under a crosshead that grows wider. turned: bills in front, sign at the side.
export function pier(b, x, z, turned) {
  const w = 1.5, d = 1.2, c = .15;
  const ring = [[-w + c, d], [w - c, d], [w, d - c], [w, -d + c], [w - c, -d], [-w + c, -d], [-w, -d + c], [-w, d - c]];
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % 8], bevel = i % 2 === 1, side = i % 4 === 2;
    const half = bevel ? 9 : ((side ? d : w) - c) * PX, mid = (side !== !!turned ? FACE : 0) + (bevel ? 14 : FACE / 2);
    for (const [y0, y1, r0, r1] of [[-.6, LOW, SHAFT - 1, SHAFT - 700], [LOW, TOP, SHAFT - 1, 1]])
      quad(b, [[x + ax, y0, z + az], [x + bx, y0, z + bz], [x + bx, y1, z + bz], [x + ax, y1, z + az]], [[mid - half, r0], [mid + half, r0], [mid + half, r1], [mid - half, r1]], bevel ? 1.12 : 1);
  });
  // Half length, height and half depth of the crosshead at the places where it bends.
  const D = 1.3, out = [[-3.8, .72], [-1.75, 0], [1.75, 0], [3.8, .72]], at = (lx, h) => [(lx + 3.8) / 7.6 * WIDE, TALL - 1 - h / 1.6 * (HEAD - 2)];
  for (let i = 0; i < 3; i++) {
    const [[x0, h0], [x1, h1]] = [out[i], out[i + 1]];
    for (const s of [-1, 1])
      quad(b, [[x + s * x0, TOP + h0, z + s * D], [x + s * x1, TOP + h1, z + s * D], [x + s * x1, TOP + 1.6, z + s * D], [x + s * x0, TOP + 1.6, z + s * D]], [at(x0, h0), at(x1, h1), at(x1, 1.6), at(x0, 1.6)], 1);
    quad(b, [[x + x0, TOP + h0, z - D], [x + x1, TOP + h1, z - D], [x + x1, TOP + h1, z + D], [x + x0, TOP + h0, z + D]], [at(x0, .1), at(x1, .1), at(x1, .9), at(x0, .9)], .5);
  }
  for (const s of [-1, 1])
    quad(b, [[x + s * 3.8, TOP + .72, z + s * D], [x + s * 3.8, TOP + .72, z - s * D], [x + s * 3.8, TOP + 1.6, z - s * D], [x + s * 3.8, TOP + 1.6, z + s * D]], [at(-1.3, .72), at(1.3, .72), at(1.3, 1.6), at(-1.3, 1.6)], .9);
}
