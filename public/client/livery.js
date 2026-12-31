import * as THREE from 'three';
import { BRAND, BRAND_SIZE } from '../shared/brand.js';
import { spare } from './assets.js';

// Racing colours. One small picture per model tells where foil lies on the paint, so every paint keeps the same design:
// red is the first foil, green the second, yellow the third, black bare paint. client/carpaint.js reads it by position.
const A = '#f00';
const B = '#0f0';
const C = '#ff0';
const NONE = '#000';
const SIZE = 2048;
const PX = 393.846; // pixels of the full-size sheet per metre
const ROW = 416 / PX;
const NUM = '"Sofia Sans Extra Condensed",sans-serif';
const WIDE = '"Sofia Sans",sans-serif';
export const STRIP = 1.7; // metres of the sheet for one metre of a number plate

// Start numbers, and what stands around the number on the plate. The models carry the same letters.
const TEAMS = {
  bars: [27, 'KR # B'],
  strizh: [114, 'WS # K'],
  kometa: [900, 'PX # A'],
  gyurza: [61, 'SC # R'],
  mayatnik: [360, 'PD # S'],
  kochevnik: [775, 'DR # T'],
  molot: [440, 'SL # V'],
  kaban: [500, 'BW # X'],
};

// The number of the second (copy = 1), third and so on car of a model: as many digits as the first, and no two alike.
function renumbered(id, copy) {
  const [n] = TEAMS[id];
  return n < 100 ? 10 + (n - 10 + 37 * copy) % 90 : 100 + (n - 100 + 137 * copy) % 900;
}

// Draws in metres of the car. map(a, b) gives metres on the sheet, turn is the angle of upright letters.
class Pen {
  constructor(ctx, map, turn = 0, reword = text => text) {
    Object.assign(this, { ctx, map, turn, reword });
  }

  poly(colour, points) {
    const x = this.ctx;
    x.fillStyle = colour;
    x.beginPath();
    for (const p of points)
      x.lineTo(...this.map(...p));
    x.closePath();
    x.fill();
  }

  // A stripe along a path; wide: its width or [width at the start, width at the end].
  line(colour, points, wide, round = false) {
    const x = this.ctx;
    x.strokeStyle = colour;
    x.lineWidth = wide;
    x.lineJoin = round ? 'round' : 'miter';
    x.lineCap = 'butt';
    x.beginPath();
    for (const p of points)
      x.lineTo(...this.map(...p));
    x.stroke();
  }

  disc(colour, a, b, r) {
    const x = this.ctx;
    x.fillStyle = colour;
    x.beginPath();
    x.arc(...this.map(a, b), r, 0, 7);
    x.fill();
  }

  // Letters of height h centred on a point. slant: lean to the right, wide: stretch.
  word(colour, words, a, b, h, { font = NUM, weight = 800, slant = 0, wide = 1, align = 'center', angle = 0, outline = 0 } = {}) {
    const x = this.ctx;
    const text = this.reword(words);
    x.save();
    x.translate(...this.map(a, b));
    x.rotate(this.turn + angle);
    x.transform(wide * h / 70, 0, -slant * h / 70, h / 70, 0, 0);
    x.font = `${weight} 100px ${font}`;
    x.textAlign = align;
    x.textBaseline = 'alphabetic';
    if (outline) {
      x.strokeStyle = colour;
      x.lineWidth = outline * 100;
      x.lineJoin = 'round';
      x.strokeText(text, 0, 35);
    } else {
      x.fillStyle = colour;
      x.fillText(text, 0, 35);
    }
    x.restore();
  }
}

// flank(p, nose): (z, y); nose is 1 where the front of the car lies to the right of the reader.
// top(p): (x, z), letters are read from behind, on the bonnet from the front. rear(p) and front(p): (x, y).
const DESIGNS = {
  bars: {
    low: .15,
    film: light => light ? ['#17191c', '#8f1712', '#c8c5bb'] : ['#e4e1d8', '#0e0f11', '#d9541a'],
    colours: { rim: '#3a3d42', cal: '#c43a0a', belt: '#a81410', helmet: '#d9d9d5' },
    flank(p) {
      p.poly(B, [[1.02, .1], [1.02, .30], [.2, .375], [-1.0, .52], [-2.5, .665], [-2.5, .1]]);
      p.line(A, [[1.02, .325], [.2, .40], [-1.0, .545], [-2.5, .69]], .040);
      p.line(C, [[1.02, .368], [.2, .443], [-1.0, .588], [-2.5, .733]], .014);
      p.word(A, '27', -.03, .685, .27, { slant: .16, weight: 900, wide: 1.1 });
      p.word(A, 'VELTRA', -1.36, .835, .062, { font: WIDE, weight: 900, slant: .2 });
      p.word(A, 'ORBENT', .06, .275, .060, { font: WIDE, weight: 800, slant: .2 });
      p.word(A, 'NIVEK BRAKES', 1.42, .855, .034, { font: WIDE, weight: 800 });
    },
    top(p) {
      p.poly(B, [[.30, 2.5], [-.30, 2.5], [-.40, .6], [-.36, -2.5], [.36, -2.5], [.40, .6]]);
      for (const s of [-1, 1]) {
        p.line(A, [[s * .325, 2.5], [s * .425, .6], [s * .385, -2.5]], .034);
        p.line(C, [[s * .360, 2.5], [s * .460, .6], [s * .420, -2.5]], .012);
      }
      p.word(A, '27', 0, -.40, .46, { slant: .1, weight: 900, wide: 1.15 });
      p.word(A, 'VELTRA', 0, 1.42, .105, { font: WIDE, weight: 900, slant: .2, angle: Math.PI });
      p.word(A, BRAND, 0, -2.02, .060 * BRAND_SIZE, { font: WIDE, weight: 900, wide: 1.1 });
    },
    rear(p) {
      p.poly(B, [[-1.2, .0], [1.2, .0], [1.2, .418], [-1.2, .418]]);
      p.word(A, '27', -.48, .590, .062, { weight: 900, slant: .16 });
      p.word(A, 'RUDEK OIL', .48, .590, .032, { font: WIDE, weight: 800, slant: .2 });
    },
    front(p) {
      p.poly(B, [[-.30, .56], [.30, .56], [.30, 1.2], [-.30, 1.2]]);
      for (const s of [-1, 1])
        p.line(A, [[s * .325, .56], [s * .325, 1.2]], .034);
      p.word(A, '27', -.63, .725, .055, { weight: 900, slant: .16 });
    },
  },
  strizh: {
    low: .15,
    film: light => light ? ['#1a2a4a', '#0f1012', '#c23a12'] : ['#e8e5dc', '#0f1012', '#d8a21a'],
    colours: { rim: '#c3c7cb', cal: '#1c1d20', cage: '#b9bbbd', belt: '#1d4f8a', helmet: '#c8401c', strap: '#b3200c' },
    flank(p) {
      p.poly(B, [[1.0, .1], [1.0, .30], [-1.0, .30], [-1.0, .1]]);
      p.line(C, [[1.0, .315], [-1.0, .315]], .018);
      p.poly(A, [[.40, .40], [.40, .80], [-.22, .80], [-.22, .40]]);
      p.word(NONE, '114', .09, .585, .265, { weight: 900, wide: 1.12 });
      p.word(NONE, BRAND + ' RALLY', .09, .768, .030 * BRAND_SIZE, { font: WIDE, weight: 900 });
      // squares that shrink towards the door
      for (let i = 0; i < 17; i++)
        for (let j = 0; j < 10; j++) {
          const s = .078 * Math.min(1, .25 + i / 9);
          const z = -.42 - i * .080;
          const y = .39 + j * .080;
          if ((i + j) % 2)
            p.poly(A, [[z - s / 2, y - s / 2], [z + s / 2, y - s / 2], [z + s / 2, y + s / 2], [z - s / 2, y + s / 2]]);
        }
      p.word(A, 'VELTRA', .60, .36, .05, { font: WIDE, weight: 900, slant: .2 });
    },
    top(p) {
      p.poly(A, [[-.33, 1.62], [.33, 1.62], [.37, 1.18], [-.37, 1.18]]);
      p.word(NONE, '114', 0, 1.40, .29, { weight: 900, wide: 1.15, angle: Math.PI });
      for (let i = 0; i < 12; i++)
        for (let j = -9; j < 10; j++) {
          const s = .078 * Math.max(0, 1 - i / 13);
          const z = -1.62 + i * .080;
          const x = j * .080;
          if ((i + j + 20) % 2)
            p.poly(A, [[x - s / 2, z - s / 2], [x + s / 2, z - s / 2], [x + s / 2, z + s / 2], [x - s / 2, z + s / 2]]);
        }
    },
    rear(p) {
      p.word(A, '114', .37, .545, .075, { weight: 900, wide: 1.1 });
      p.word(A, 'RUDEK OIL', -.37, .555, .036, { font: WIDE, weight: 900, slant: .2 });
      p.poly(B, [[-1.2, 0], [1.2, 0], [1.2, .30], [-1.2, .30]]);
      p.line(C, [[-1.2, .315], [1.2, .315]], .018);
    },
    front(p) {
      p.word(A, 'NIVEK', 0, .515, .050, { font: WIDE, weight: 900, wide: 1.3 });
    },
  },
  kometa: {
    low: .1,
    film: light => light ? ['#141518', '#24262a', '#b8431a'] : ['#d6d3ca', '#0b0c0e', '#c98a2a'],
    colours: { rim: '#26282c', cal: '#c98a2a', cage: '#33363b', belt: '#c98a2a', helmet: '#17181b', accent: '#141518', strap: '#c98a2a' },
    flank(p, nose) {
      p.poly(B, [[1.1, 0], [1.1, .255], [.4, .30], [-.5, .34], [-1.0, .30], [-1.0, 0]]);
      p.line(C, [[1.02, .275], [.4, .322], [-.55, .362]], .010);
      p.word(A, '900', .10, .475, .125, { weight: 300, wide: 1.7, slant: .2 });
      p.word(A, 'PARALLAX', .18, .245, .046, { font: WIDE, weight: 300, wide: 1.6 });
      p.line(A, [[.62, .60], [-.42, .665]], .006);
    },
    top(p) {
      for (const s of [-1, 1]) {
        p.line(A, [[s * .20, 2.5], [s * .26, .9], [s * .225, -2.06]], .011);
        p.line(C, [[s * .235, 2.5], [s * .295, .9], [s * .260, -2.06]], .026);
        p.line(A, [[s * .270, 2.5], [s * .330, .9], [s * .295, -2.06]], .011);
      }
      p.word(A, '900', 0, .0, .20, { weight: 200, wide: 1.9 });
    },
    rear(p) {
      p.word(A, '900', -.56, .447, .040, { weight: 300, wide: 1.4 });
    },
    front(p) {
      p.word(A, '900', .0, .425, .05, { weight: 300, wide: 1.6 });
    },
  },
  gyurza: {
    low: .1,
    film: light => light ? ['#15171a', '#1b3a66', '#c23a12'] : ['#e2dfd5', '#101114', '#c7a020'],
    colours: { rim: '#7d6238', cal: '#c7a020', cage: '#c7a020', belt: '#22252a', helmet: '#c7a020', strap: '#c7a020' },
    flank(p) {
      p.poly(B, [[-.42, 0], [-1.05, 1.2], [-2.6, 1.2], [-2.6, 0]]);
      p.line(A, [[-.40, 0], [-1.03, 1.2]], .034);
      p.line(C, [[-.335, 0], [-.965, 1.2]], .016);
      p.poly(B, [[1.1, 0], [1.1, .22], [-.5, .24], [-.5, 0]]);
      p.disc(A, .07, .53, .185);
      p.word(B, '61', .07, .53, .235, { weight: 900, wide: 1.05 });
      p.word(A, 'ORBENT', -1.79, .735, .052, { font: WIDE, weight: 900, slant: .2 });
      p.word(A, 'RUDEK', 1.36, .815, .036, { font: WIDE, weight: 900 });
    },
    top(p) {
      p.poly(B, [[-1.2, 1.55], [1.2, .15], [1.2, -2.5], [-1.2, -2.5]]);
      p.line(A, [[-1.2, 1.58], [1.2, .18]], .034);
      p.line(C, [[-1.2, 1.65], [1.2, .25]], .016);
      p.disc(A, 0, -.36, .245);
      p.word(B, '61', 0, -.36, .31, { weight: 900, wide: 1.1 });
      p.word(A, 'NIVEK', 0, -1.98, .075, { font: WIDE, weight: 900, wide: 1.45 });
    },
    rear(p) {
      p.poly(B, [[-1.3, 0], [1.3, 0], [1.3, 1.2], [-1.3, 1.2]]);
      p.word(A, '61', -.53, .550, .072, { weight: 900 });
      p.word(A, 'VELTRA', .475, .550, .034, { font: WIDE, weight: 900, slant: .2 });
      p.line(C, [[-1.3, .455], [1.3, .455]], .012);
    },
    front(p) {
      p.word(A, '61', .42, .52, .06, { weight: 900 });
    },
  },
  mayatnik: {
    low: .1,
    film: light => light ? ['#1c1e22', '#6d1420', '#1e6b52'] : ['#e9e5da', '#111215', '#27a07c'],
    colours: { rim: '#d9d6cc', lip: '#c9cdd1', cal: '#1e6b52', cage: '#27a07c', belt: '#1e6b52', helmet: '#e4e2da', suit: '#30343b', strap: '#27a07c' },
    flank(p) {
      p.poly(B, [[.62, .12], [.22, .12], [-.20, .92], [.20, .92]]);
      p.poly(C, [[.16, .12], [.08, .12], [-.34, .92], [-.26, .92]]);
      p.word(A, '360', -.02, .60, .28, { weight: 900, slant: .22, wide: 1.1 });
      p.word(A, 'PENDULUM', -.12, .275, .085, { font: WIDE, weight: 900, slant: .25, wide: 1.1 });
      p.poly(B, [[-1.80, .1], [-1.80, .60], [-2.6, .60], [-2.6, .1]]);
      p.word(A, 'VELTRA', -1.99, .50, .042, { font: WIDE, weight: 900, slant: .2 });
    },
    top(p) {
      p.poly(B, [[.14, 2.5], [.50, 2.5], [.50, -2.5], [.14, -2.5]]);
      p.poly(C, [[.535, 2.5], [.585, 2.5], [.585, -2.5], [.535, -2.5]]);
      p.word(A, '360', .32, 1.62, .17, { weight: 900, slant: .2, angle: Math.PI });
      p.word(A, '360', -.18, -.38, .30, { weight: 900, slant: .2, wide: 1.1 });
    },
    rear(p) {
      p.word(A, 'SIDEWAYS CLUB', .50, .525, .028, { font: WIDE, weight: 800 });
      p.word(A, '360', -.50, .525, .070, { weight: 900, slant: .2 });
      p.poly(B, [[-1.3, 0], [1.3, 0], [1.3, .30], [-1.3, .30]]);
    },
    front(p) {
      p.poly(B, [[.14, .7], [.50, .7], [.50, 1.2], [.14, 1.2]]);
      p.poly(C, [[.535, .7], [.585, .7], [.585, 1.2], [.535, 1.2]]);
      p.word(A, '360', -.42, .545, .05, { weight: 900, slant: .2 });
    },
  },
  kochevnik: {
    low: .34,
    film: light => light ? ['#2a2620', '#6b5a3c', '#a8380f'] : ['#ddd6c4', '#1d1b17', '#d0621a'],
    colours: { rim: '#b3aa94', accent: '#ddd6c4', cal: '#a8380f', cage: '#d0621a', belt: '#d0621a', helmet: '#d0621a', suit: '#4a4434', strap: '#d0621a' },
    flank(p) {
      p.poly(B, [[1.0, .3], [1.0, .64], [.30, .70], [-.9, .72], [-.9, .3]]);
      p.line(C, [[1.0, .665], [.30, .725], [-.9, .745]], .022);
      p.poly(A, [[.30, .70], [.30, 1.02], [-.36, 1.02], [-.36, .70]]);
      p.word(B, '775', -.03, .85, .235, { weight: 900, wide: 1.15 });
      p.word(A, 'RUDEK OIL', -1.30, 1.005, .040, { font: WIDE, weight: 900 });
    },
    top(p) {
      p.poly(A, [[-.28, 1.18], [.02, 1.18], [.02, .92], [-.28, .92]]);
      p.word(B, '775', -.13, 1.05, .15, { weight: 900, wide: 1.05, angle: Math.PI });
      p.poly(B, [[-.42, .1], [.42, .1], [.42, -.9], [-.42, -.9]]);
      p.word(A, '775', 0, -.40, .36, { weight: 900, wide: 1.2 });
    },
    rear(p) {
      p.word(A, 'NO ROAD', .48, .745, .044, { font: WIDE, weight: 900 });
      p.word(A, '775', -.60, .745, .070, { weight: 900 });
    },
    front(p) {
      p.word(A, 'ORBENT', 0, .915, .045, { font: WIDE, weight: 900, wide: 1.2 });
    },
  },
  molot: {
    low: .15,
    film: light => light ? ['#141517', '#141517', '#a01c12'] : ['#dedad0', '#0f1012', '#c4451a'],
    colours: { rim: '#a9adb2', lip: '#c9cdd1', cal: '#a01c12', cage: '#26282b', belt: '#22252a', helmet: '#141517', suit: '#3a2a20', strap: '#a01c12' },
    flank(p) {
      // a stripe under the windows that widens into the rear wing
      p.poly(A, [[2.2, .835], [2.2, .858], [.6, .872], [-.8, .885], [-1.75, .955], [-2.6, .985], [-2.6, .80], [-1.92, .795], [-1.3, .84], [.6, .845]]);
      p.word(NONE, '440', -2.12, .875, .080, { weight: 900, wide: 1.2, slant: .12 });
      p.word(A, 'SLEDGE', 1.62, .345, .06, { font: WIDE, weight: 900, wide: 1.2, slant: .15 });
      p.word(A, '440', -.36, .60, .24, { weight: 900, wide: 1.25, slant: .12 });
      p.poly(B, [[1.1, .1], [1.1, .275], [-1.0, .275], [-1.0, .1]]);
    },
    top(p) {
      for (const s of [-1, 1]) {
        p.poly(A, [[s * .085, 2.6], [s * .305, 2.6], [s * .305, -2.6], [s * .085, -2.6]]);
        p.line(C, [[s * .335, 2.6], [s * .335, -2.6]], .016);
      }
    },
    rear(p) {
      for (const s of [-1, 1]) {
        p.poly(A, [[s * .085, .90], [s * .305, .90], [s * .305, 1.2], [s * .085, 1.2]]);
        p.line(C, [[s * .335, .90], [s * .335, 1.2]], .016);
      }
      p.word(A, '440', .60, .520, .066, { weight: 900, wide: 1.2 });
      p.word(A, 'RUDEK OIL', -.60, .520, .034, { font: WIDE, weight: 900 });
    },
    front(p) {
      for (const s of [-1, 1]) {
        p.poly(A, [[s * .085, .80], [s * .305, .80], [s * .305, 1.2], [s * .085, 1.2]]);
        p.line(C, [[s * .335, .80], [s * .335, 1.2]], .016);
      }
      p.word(A, '440', .74, .50, .055, { weight: 900, wide: 1.2 });
    },
  },
  kaban: {
    low: .34,
    film: light => light ? ['#1f2123', '#17181a', '#c99a1c'] : ['#cfcabb', '#131416', '#c98f12'],
    colours: { rim: '#4a4d50', accent: '#2a2c2e', cal: '#2a2c2e', cage: '#4a4d50', belt: '#5a5f45', helmet: '#4b4f3e', suit: '#3f4334', strap: '#c98f12' },
    flank(p) {
      p.word(A, 'BW-500', .28, .815, .165, { weight: 800, wide: 1.05 });
      p.word(A, 'UNIT 5', -.68, .845, .070, { weight: 800, wide: 1.1 });
      p.word(A, 'MAX LOAD 900 KG', -.68, .760, .028, { font: WIDE, weight: 800 });
      p.poly(A, [[1.62, 1.09], [1.50, 1.09], [1.50, 1.075], [1.62, 1.075]]);
      p.word(A, 'LIFT HERE', .42, .635, .028, { font: WIDE, weight: 800 });
      p.poly(B, [[-1.98, .62], [-1.98, 1.4], [-2.6, 1.4], [-2.6, .62]]);
      for (let k = 0; k < 7; k++)
        p.poly(C, [[-1.98, .60 + k * .14], [-1.98, .67 + k * .14], [-2.5, 1.19 + k * .14], [-2.5, 1.12 + k * .14]]);
    },
    top(p) {
      p.word(A, '500', 0, 1.36, .30, { weight: 800, wide: 1.2, angle: Math.PI });
    },
    rear(p) {
      p.word(A, 'BW-500', -.545, 1.085, .070, { weight: 800, wide: 1.05 });
      p.word(A, 'KEEP BACK 30 M', -.545, 1.015, .026, { font: WIDE, weight: 800 });
    },
    front(p) {
      p.word(A, '500', -.70, 1.055, .055, { weight: 800, wide: 1.1 });
    },
  },
};

const sheets = new Map();
const known = () => document.fonts.check(`800 20px ${NUM}`) && document.fonts.check(`800 20px ${WIDE}`);

function sheet(id, size, copy) {
  const key = `${id} ${size} ${copy}`;
  if (sheets.has(key))
    return sheets.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const D = DESIGNS[id];
  const k = size / SIZE * PX;
  const [own, plate] = TEAMS[id];
  const number = renumbered(id, copy);
  const reword = text => copy ? text.replace(own, number).replace('UNIT 5', `UNIT ${5 + copy}`) : text;
  const draw = () => {
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = NONE;
    x.fillRect(0, 0, size, size);
    const area = (left, top, wide, high, map, turn, f, ...a) => {
      x.save();
      x.setTransform(k, 0, 0, k, 0, 0);
      x.beginPath();
      x.rect(left, top, wide, high);
      x.clip();
      f(new Pen(x, map, turn, reword), ...a);
      x.restore();
    };
    for (const [row, s] of [[0, 1], [1, -1]])
      area(0, row * ROW, 5.2, ROW, (z, y) => [2.6 - s * z, (row + 1) * ROW - (y - D.low)], 0, D.flank, -s);
    area(0, 2 * ROW, 5.2, 800 / PX, (a, z) => [z + 2.6, 2 * ROW + 1.0156 - a], Math.PI / 2, D.top);
    const end = SIZE / PX;
    area(0, end - ROW, 2.6, ROW, (a, y) => [1.3 - a, end - (y - D.low)], 0, D.rear);
    area(2.6, end - ROW, 2.6, ROW, (a, y) => [3.9 + a, end - (y - D.low)], 0, D.front);
    // No part of a car reaches so far out that it would read this strip.
    if (copy)
      area(2.4, end - ROW, .4, ROW, (a, b) => [2.6 + b, end - ROW / 2 + a], Math.PI / 2, p => {
        p.poly(NONE, [[-1, -1], [1, -1], [1, 1], [-1, 1]]);
        p.word(A, plate.replace('#', String(number).padStart(3, '0')), 0, 0, .088 * STRIP, { weight: 700, wide: 1.1 });
      });
  };
  draw();
  const map = new THREE.CanvasTexture(c);
  Object.assign(map, { format: THREE.RGFormat, anisotropy: 8, flipY: false });
  map.userData.shared = true;
  sheets.set(key, map);
  if (known())
    spare(map);
  else
    Promise.all([document.fonts.load(`800 20px ${NUM}`), document.fonts.load(`800 20px ${WIDE}`)]).then(() => {
      draw();
      spare(map).needsUpdate = true;
    });
  return map;
}

// map: where the foils lie, film: their colours on this paint, colours: rims, seat belts and other parts of the team,
// low: height of the lower edge of the sheet. copy: how many cars of this model stand before it in the race.
export function livery(id, paint, low, copy = 0) {
  const D = DESIGNS[id];
  const light = new THREE.Color(paint).getHSL({}).l > .38;
  return { map: sheet(id, low ? 1024 : 1536, copy), film: D.film(light), colours: { accent: D.film(light)[1], ...D.colours }, low: D.low };
}
