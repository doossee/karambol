import * as THREE from 'three';
import { BOX, M, seeded } from './kit.js';
import { model } from './models.js';
import { own } from './assets.js';

// Everything carved on the great arch in Paris. One sheet holds the reliefs: arch-n.webp their slopes, arch-c.webp their tone.
// Places in it are in pixels from the top left corner: left, top, right, bottom.
const SHEET = 1024;
const PART = {
  walkers: [2, 1, 1022, 170], feast: [2, 173, 1022, 341], festoon: [0, 345, 1024, 423], trophy: [0, 430, 400, 830], torches: [0, 836, 316, 1024],
  laurel: [410, 680, 604, 902], arms: [616, 680, 810, 902], rosette: [828, 684, 1012, 868], eggs: [410, 918, 1020, 964], words: [410, 460, 1018, 650],
};
// The sheet is grey and brighter than the pictures of the other stones, so what it draws gets a darker, warmer paint.
const STONE = '#e2d7c2', PALE = '#efe6d4', WALL = '#e6dac2', CARVED = '#cbb091';

export function carved() {
  const picture = (part, space) => {
    const t = own(new THREE.Texture(model(`arch-${part}.webp`)));
    t.colorSpace = space;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return new THREE.MeshStandardMaterial({ vertexColors: true, map: picture('c', THREE.SRGBColorSpace), normalMap: picture('n', THREE.NoColorSpace), normalScale: new THREE.Vector2(1.5, 1.5), roughness: .88 });
}

// bt: batches by material; here: the middle of the arch on the road, x across it, z along it. half: half its width, deep: its depth,
// open: half the width of the way through, bow(x): height of its vault, side: middle of a foot.
export function adorn({ bt, here, half, deep, open, bow, side }) {
  const r = seeded(1836), face = deep / 2, place = new THREE.Matrix4();
  const put = (k, g, m, c) => bt(k).add(g, place.multiplyMatrices(here, m), c);
  const box = (x, y, z, w, h, d, c = STONE, k = 'concrete') => put(k, BOX, M(x, y, z, 0, w, h, d), c);
  const both = f => [-1, 1].forEach(f);
  // A piece of the sheet on the wall at s = 1 or -1, its middle at (x, y), out metres before the wall. x runs to the right of who looks at it.
  const relief = (name, s, x, y, w, h, out, { turned = false, round = false } = {}) => {
    const g = round ? new THREE.CircleGeometry(.5, 40) : new THREE.PlaneGeometry(1, 1), u = g.attributes.uv, [x0, y0, x1, y1] = PART[name];
    for (let i = 0; i < u.count; i++)
      u.setXY(i, (x0 + (x1 - x0) * (turned ? 1 - u.getX(i) : u.getX(i))) / SHEET, 1 - (y1 - (y1 - y0) * u.getY(i)) / SHEET);
    put('carved', g, M(x * s, y, s * (face + out), s > 0 ? 0 : Math.PI, w, h, 1), CARVED);
  };
  // Mouldings all the way round, one on the other: [height, how far it stands out].
  const ledge = (y, steps, c = STONE) => {
    for (const [h, out] of steps) {
      box(0, y, 0, 2 * (half + out), h, deep + 2 * out, c);
      y += h;
    }
  };
  const frame = (s, x, y, w, h, out, t) => {
    for (const q of [-1, 1]) {
      box(x * s, y + q * (h - t) / 2 - t / 2, s * (face + out / 2), w, t, out, PALE);
      box((x + q * (w - t) / 2) * s, y - h / 2, s * (face + out / 2), t, h, out, PALE);
    }
  };

  // The great cornice: teeth, eggs and a slab that throws the shadow; the frieze stands on it.
  ledge(23.5, [[.24, .24], [.52, .34], [.42, .82], [.44, 1.35], [.14, 1.5], [.2, 1.72]]);
  const teeth = Math.round(2 * half / .74);
  for (let k = 0; k < teeth; k++)
    both(s => box(((k + .5) / teeth - .5) * 2 * (half + .3), 23.8, s * (face + .52), .38, .42, .5));
  for (let k = 0; k < 18; k++)
    both(s => box(s * (half + .52), 23.8, ((k + .5) / 18 - .5) * deep, .5, .42, .38));
  both(s => {
    const n = 8, w = 2 * (half + .8) / n;
    for (let k = 0; k < n; k++)
      relief('eggs', s, ((k + .5) / n - .5) * n * w, 24.47, w, .44, .83);
    // Two processions meet in the middle of the frieze.
    for (const q of [-1, 1])
      for (const [k, name] of ['feast', 'walkers'].entries())
        relief(name, s, q * (k + .5) * (half + .1) / 2, 26.55, (half + .1) / 2, 2.12, .12, { turned: q > 0 });
  });
  ledge(27.6, [[.16, .3], [.16, .46]]);

  // The attic: the words in the middle, coats of arms between strips of wall, torches over the feet.
  both(s => {
    box(0, 28.05, s * face, 13.4, 4.6, .3, PALE);
    relief('words', s, 0, 30.35, 12.6, 3.94, .17);
    frame(s, 0, 30.35, 13.6, 4.8, .42, .34);
    for (const q of [-1, 1]) {
      for (const [k, x] of [8.65, 11.5, 14.35].entries()) {
        box(q * x, 28.1, s * face, 2.3, 4.5, .2, PALE);
        relief(k % 2 ? 'laurel' : 'arms', s, q * x, 30.35, 2.2, 2.52, .12);
        frame(s, q * x, 30.35, 2.34, 4.6, .24, .13);
      }
      for (const x of [7.22, 10.07, 12.92, 15.78]) {
        box(q * x, 27.92, s * face, .44, 4.7, .74);
        box(q * x, 27.92, s * face, .6, .3, .92);
        box(q * x, 32.55, s * face, .62, .24, .96);
      }
      box(q * side, 28.05, s * face, 8.7, 4.7, .5, PALE);
      relief('torches', s, q * side, 30.4, 7.9, 4.6, .27);
    }
  });
  ledge(32.9, [[.2, .3], [.42, .55], [.34, 1], [.14, 1.14]]);
  ledge(36.1, [[.18, .3], [.26, .55]]);
  for (let k = -12; k < 13; k++)
    both(s => {
      const x = k * (half - 1) / 12;
      box(x, 34.35, s * face, 1.42, 1.5, .36, PALE);
      relief('rosette', s, x * s, 35.1, 1.24, 1.24, .19);
    });

  // The feet: trophies in frames, a belt with festoons, corner stones; round medals beside the bow.
  both(s => {
    for (const q of [-1, 1]) {
      box(q * side, 13, s * face, 8.7, 8.9, .5, PALE);
      relief('trophy', s, q * side, 17.45, 8.4, 8.4, .27);
      relief('festoon', s, q * side, 10.75, 10.6, .84, .07);
      const m = M(q * 14, 21.2, s * (face + .1));
      put('concrete', new THREE.TorusGeometry(1.52, .17, 10, 40), m, PALE);
      put('concrete', new THREE.TorusGeometry(1.76, .09, 8, 40), m, STONE);
      relief('laurel', s, q * 14, 21.2, 3, 3, .12, { round: true });
    }
    relief('arms', s, 0, 22.75, 1.7, 1.95, .77);
  });
  both(q => {
    for (const [y, h, out] of [[11.2, .2, .2], [11.4, .34, .42], [11.74, .16, .56], [2, .3, .42]])
      box(q * side, y, 0, half - open + 2 * out - .3, h, deep + 2 * out);
    // Long and short stones at the corners, each of its own tone.
    for (let k = 0; k < 22; k++) {
      const y = 2.35 + k * .98 + (k > 8 ? .75 : 0), l = k % 2 ? 1.15 : 1.9, tone = c => new THREE.Color(c).multiplyScalar(.86 + r() * .2);
      if (y > 22.4)
        break;
      both(s => {
        box(q * (half - l / 2 + .07), y, s * (face - .55 + .07), l, .9, 1.1, tone(WALL), 'ashlar');
        if (y < 8.6)
          box(q * (open + l / 2 - .07), y, s * (face - .55 + .07), l, .9, 1.1, tone(WALL), 'ashlar');
      });
    }
  });

  // Soot that the rain leaves under a ledge: the wall once more, a finger before itself, dark at the top.
  const soot = (x0, x1, top, reach, floor) => both(s => {
    const b = bt('ashlar'), n = Math.round((x1 - x0) / .7), first = b.p.length / 3, wall = new THREE.Color(WALL), at = new THREE.Vector3();
    const out = new THREE.Vector3(0, 0, s).transformDirection(here);
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, low = Math.min(top - .3, Math.max(top - reach * (.3 + r() * r()), floor(x)));
      const dark = .24 + r() * .24;
      for (const [y, k] of [[top, dark], [top + (low - top) * .35, dark + .26], [low, 1]]) {
        at.set(x, y, s * (face + .035)).applyMatrix4(here);
        b.p.push(at.x, at.y, at.z);
        b.n.push(out.x, out.y, out.z);
        b.u.push(x / 5, y / 5);
        b.c.push(wall.r * k, wall.g * k * .97, wall.b * k * .92);
      }
      for (let j = 0; i < n && j < 2; j++) {
        const p = first + i * 3 + j, q = p + 3;
        b.i.push(...s > 0 ? [p, p + 1, q, q, p + 1, q + 1] : [p, q, p + 1, q, q + 1, p + 1]);
      }
    }
  });
  const none = () => 0;
  soot(-half, half, 23.5, 5, x => Math.abs(x) < open ? bow(x) : 0);
  soot(-half, half, 32.9, 4.4, () => 27.9);
  both(q => soot(Math.min(q * open, q * half), Math.max(q * open, q * half), 11.2, 4.5, none));
}
