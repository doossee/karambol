import { seeded } from './kit.js';
import { model } from './models.js';
import { Forest, wind } from './plants.js';
import { Verge, GROWTH } from './verge.js';
import { growRocks, raiseDome } from './rocks.js';
import { growLife } from './life.js';

// Relief, rock, life, forest and undergrowth of the wild tracks, and the trees of the towns.
// near, wide: trees by the road, and trees so far away that they are always pictures. thick: size of the clearings (higher is sparser).
// trees, leafy: kinds with their running share; leafy ones stand low and near the road. autumn: a kind that stands in groups among them.
// far: metres at which the light on the trees comes from the picture of the relief. sea: z where the beach begins.
// closed: 1 where one forest covers all hills: land.js draws it, and trees stand along its outlines. dome: x, z and radius of the great bare rock,
// the first of DOMES in scene.js.
// under: small plants [kind, how many, metres from the rail: nearest and farthest, where, smallest and largest size]; ledge: what grows on top of
// cut rock [kind, sizes]. where: 0 anywhere, 1 meadow, 2 edge of the forest, 3 inside it, 4 in groups.
const LAND = {
  alps: {
    far: [180, 420], near: 9500, wide: 34000, thick: 1,
    trees: [['spruce0', .36], ['spruce1', .72], ['spruce2', .90], ['larch0', 1]], autumn: 'larch0+gold',
    leafy: [['birch0', .44], ['larch0', .72], ['lime0', 1]],
    under: [
      ['hazel', 420, 2.6, 28, 2, .55, 1.1], ['hazel1', 300, 2.6, 28, 2, .55, 1.1], ['rose', 240, 2.2, 24, 2, .7, 1.2],
      ['juniper', 150, 2.6, 34, 2, .5, 1], ['spruce2', 620, 2.4, 36, 2, .10, .34],
      ['dwarf', 700, 2, 20, 3, .8, 1.5], ['stump', 90, 2.6, 22, 3, .8, 1.3], ['log', 70, 4, 24, 3, .8, 1.2],
      ['snag', 40, 5, 40, 3, .8, 1.1], ['snag1', 30, 5, 40, 3, .8, 1.1],
    ],
    ledge: [['spruce2', .14, .42], ['hazel', .5, .9], ['dwarf', .9, 1.5], ['rose', .7, 1.1], ['juniper', .6, 1], ['dwarf', .9, 1.5]],
  },
  rio: {
    far: [260, 620], near: 3000, wide: 30000, thick: 1.12, trees: [['almond', .45], ['lime0', .85], ['coconut1', 1]], sea: 208, closed: 1, dome: [838, 322, 98],
    under: [['hazel', 460, 2.2, 26, 0, .5, 1], ['hazel1', 380, 2.2, 26, 0, .5, 1], ['dwarf', 420, 1.8, 18, 0, .9, 1.6],
      ['rose', 130, 2.2, 20, 0, .7, 1.1], ['agave', 90, 2, 24, 4, .7, 1.3], ['stump', 30, 3, 20, 3, .8, 1.2], ['log', 30, 4, 20, 3, .8, 1.2]],
    ledge: [['hazel', .5, .9], ['dwarf', .9, 1.6], ['agave', .7, 1.2], ['hazel1', .5, .9]],
  },
  monument: {
    far: [150, 460], near: 0, wide: 0, thick: 9,
    under: [
      ['saguaro0', 120, 3.4, 90, 0, .7, 1.2], ['saguaro1', 90, 3.4, 90, 0, .7, 1.2], ['juniper', 340, 2.6, 100, 2, .6, 1.5],
      ['agave', 360, 2, 44, 4, .7, 1.4], ['sage', 1300, 1.8, 60, 0, .7, 1.4],
      ['tumble', 150, 1.8, 40, 0, .7, 1.2], ['snag1', 44, 5, 80, 0, .7, 1.1], ['cotton', 30, 9, 60, 2, .8, 1.2],
    ],
    ledge: [['juniper', .5, 1.1], ['sage', .8, 1.3], ['agave', .7, 1.2]],
  },
};
const SIZE = 11200;
const GRID = 760;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => {
  v = clamp((v - a) / (b - a), 0, 1);
  return v * v * (3 - 2 * v);
};
const hash = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const noise = (x, z) => {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};
// Where the forest is thick, 0..1.
const thickness = (x, z) => noise(x * .012 + 5, z * .012) * .65 + noise(x * .04, z * .04 + 3) * .35;

let H = null, F = null, held = null;
const hold = id => {
  if (held !== id) {
    held = id;
    H = new Uint16Array(model(id + '.bin'));
    F = new Uint8Array(model(id + '-w.bin'));
  }
};

// Share of real forest at a point, 0..1, read from the aerial photo.
const woods = (x, z) => {
  const i = Math.round((x / SIZE + .5) * (GRID - 1)), j = Math.round((z / SIZE + .5) * (GRID - 1));
  return i < 0 || j < 0 || i >= GRID || j >= GRID ? 0 : F[j * GRID + i] / 255;
};

export function relief(id, x, z) {
  hold(id);
  const u = clamp((x / SIZE + .5) * (GRID - 1), 0, GRID - 1.01), v = clamp((z / SIZE + .5) * (GRID - 1), 0, GRID - 1.01);
  const i = u | 0, j = v | 0, f = u - i, g = v - j, q = j * GRID + i;
  return ((H[q] * (1 - f) + H[q + 1] * f) * (1 - g) + (H[q + GRID] * (1 - f) + H[q + GRID + 1] * f) * g) * .05 - 200;
}

// Trees of a town by the number its street plan uses: 3 and 4 leafy, 5 in autumn colours.
const TOWN = {
  samarkand: ['chinar', 'poplar0', 'maple0'],
  paris: ['plane0', 'lime0', 'maple0'],
  dubai: ['almond', 'date', 'almond'],
  tokyo: ['lime0', 'pine0', 'maple0'],
  newyork: ['plane1', 'lime0', 'maple0'],
  rio: ['almond', 'lime0', 'almond'],
};

// Where a tree that would touch a post is tried again: metres along the road, metres away from it, share of its size.
const ASIDE = [1, .85, .7].flatMap(size => [0, 1.6, 3.2].flatMap(out => [0, 2, -2, 4, -4, 6, -6, 8, -8].map(along => [along, out, size])));
// Returns (name, x, y, z, size): whether the crown of such a tree would reach one of the points.
function crownsAt(forest, points) {
  const SQUARE = 4, RINGS = 16, squares = new Map(), crowns = new Map();
  for (const p of points) {
    const k = `${Math.floor(p[0] / SQUARE)},${Math.floor(p[2] / SQUARE)}`;
    squares.get(k)?.push(p) || squares.set(k, [p]);
  }
  // Widest reach from the stem at RINGS heights.
  const crown = name => {
    const { near, height, radius, small } = forest.kind(name), P = near.attributes.position, reach = Array(RINGS).fill(0);
    for (let i = 0; i < P.count; i++) {
      const k = Math.max(0, Math.min(RINGS - 1, Math.floor(P.getY(i) / height * RINGS)));
      reach[k] = Math.max(reach[k], Math.hypot(P.getX(i), P.getZ(i)));
    }
    return { height, radius, small, reach };
  };
  return (name, x, y, z, size) => {
    if (!crowns.has(name))
      crowns.set(name, crown(name));
    const { height, radius, small, reach } = crowns.get(name), far = radius * size + .3;
    if (small)
      return false;
    for (let i = Math.floor((x - far) / SQUARE); i <= (x + far) / SQUARE; i++)
      for (let j = Math.floor((z - far) / SQUARE); j <= (z + far) / SQUARE; j++)
        for (const p of squares.get(`${i},${j}`) || []) {
          const k = Math.floor((p[1] - y) / (height * size) * RINGS);
          if (k < RINGS && Math.hypot(p[0] - x, p[2] - z) < reach[Math.max(0, k)] * size + .3)
            return true;
        }
    return false;
  };
}

// Places everything and returns update(camera, dt), which swaps near trees for pictures.
// spots: [x, y, z, size, kind] of trees placed by the caller, as in town streets; kind: 3..5 or the name of a tree.
// posts: points [x, y, z] that no crown may reach; plot(x, z): whether a tree may move there.
// Wild tracks also give land (land.js), cut(node, side): metres of hill cut away beside the road, and buttes: [x, z, radius, height].
export function growWild({ id, scene, renderer, tr, low, height, land, cut, buttes, dist, free, sunDir, taken, spots = [],
  bare = () => false, posts = [], plot = () => false }) {
  const L = land && LAND[id], rnd = seeded(4242);
  const light = L && land.relief;
  const forest = new Forest({ scene, renderer, sunDir, low, shade: L && { light, size: SIZE, from: L.far[0], to: L.far[1] } });
  const swallows = crownsAt(forest, posts);
  const tree = (name, x, y, z, s) => {
    const chance = rnd(), tint = rnd();
    if (!swallows(name, x, y, z, s))
      return forest.add(name, x, y, z, s, chance, tint);
    const [d, k] = dist(x, z), side = (z - tr.Z[k]) * tr.TX[k] > (x - tr.X[k]) * tr.TZ[k] ? 1 : -1;
    const alone = (X, Z) => !forest.trees.some(t => Math.hypot(t[0] - X, t[2] - Z) < 5);
    for (const [along, out, share] of d < tr.wall + 12 ? ASIDE : []) {
      const n = (k + Math.round(along / tr.ds) + tr.N) % tr.N, S = s * share, Y = y + tr.Y[n] - tr.Y[k], here = !along && !out;
      const [X, Z] = here ? [x, z] : beside(tr, n, side * (d + out));
      if ((here || plot(X, Z)) && dist(X, Z)[0] > d - .1 && alone(X, Z) && !swallows(name, X, Y, Z, S))
        return forest.add(name, X, Y, Z, S, chance, tint);
    }
  };
  // Far from the road the drawn ground differs from the exact one by metres.
  for (const [x, y, z, s, k] of spots)
    tree(typeof k === 'string' ? k : TOWN[id][k - 3], x, L && dist(x, z)[0] > 120 ? Math.min(y, height(x, z) - .4) : y, z, s);
  const parts = [forest];
  let live = null;
  if (L) {
    // [x, z, radius] of places without trees.
    const glades = [];
    const dry = (x, z) => !L.sea || z < L.sea - 52;
    const faces = growRocks({ id, scene, tr, land, low, cut, free, dist, taken, buttes, bare });
    live = growLife({ id, scene, tr, low, height, land, cut, free, taken, faces, sea: L.sea, atlas: forest.atlas, glades,
      open: (x, z) => thickness(x, z) < .40 * L.thick - .01 });
    grove({ L, tr, low, height, dist, free, bare, dry, rnd, tree, glades });
    if (L.closed)
      outlines(id, low, height, (name, x, ...rest) => onDome(L, x, rest[1]) || tree(name, x, ...rest));
    const count = forest.trees.length;
    undergrowth({ L, tr, low, height, dist, free, bare, dry, rnd, tree, faces });
    if (L.dome)
      for (const [x, y, z, s] of raiseDome(land, ...L.dome, low))
        tree(rnd() < .6 ? 'almond' : 'lime0', x, y - 3 * s, z, s);
    forest.grow();
    // Where crowns close over the ground.
    const crowns = new Set(), key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
    for (const [x, , z, s, , , , k] of forest.trees.slice(0, count)) {
      const r = forest.kinds[k].radius * s;
      for (let a = 0; a < 5; a++)
        crowns.add(key(x + (a ? Math.cos(a * 1.571) * r * .7 : 0), z + (a ? Math.sin(a * 1.571) * r * .7 : 0)));
      if (Math.abs(x) < 900 && Math.abs(z) < 900)
        land.mark(x, z, r * .9, 0);
    }
    land.build();
    if (GROWTH[id])
      parts.push(new Verge({ id, scene, atlas: forest.atlas, tr, low, height, bare, blocked: taken, noise,
        shade: (x, z) => crowns.has(key(x, z)) ? 1 : 0, skip: (x, z) => L.sea && z > L.sea - 48 }));
  }
  else
    forest.grow();
  return Object.assign((cam, dt) => {
    wind.value += dt;
    live?.(dt);
    for (const p of parts)
      p.update(cam);
  }, { warm: on => parts.forEach(p => p.warm(on)) });
}

// A kind drawn from a list of [name, running share].
const draw = (list, q) => list.find(k => q <= k[1])[0];
const pick = (L, list, x, z, rnd, share = .8) => {
  const group = L.autumn ? noise(x * .017 + 21, z * .017) * .7 + noise(x * .06, z * .06 + 31) * .3 : 0;
  return rnd() < smooth(.60, .74, group) * share ? L.autumn : draw(list, rnd());
};
const beside = (tr, k, d) => [tr.X[k] - tr.TZ[k] * d, tr.Z[k] + tr.TX[k] * d];
const steepness = (height, x, y, z, r) => Math.hypot(height(x + r, z) - y, height(x, z + r) - y) / r;

const onDome = (L, x, z) => L.dome && Math.hypot(x - L.dome[0], z - L.dome[1]) < L.dome[2] * 1.05;

// Trees: thick in patches, with clearings.
function grove({ L, tr, low, height, dist, free, bare, dry, rnd, tree, glades }) {
  const W = tr.wall, want = Math.round(L.near * (low ? .36 : 1));
  for (let g = 0, n = 0; g < 60000 && n < want; g++) {
    const [x, z] = rnd() < .52 ? beside(tr, rnd() * tr.N | 0, (rnd() < .5 ? -1 : 1) * (W + 3.6 + rnd() ** 1.5 * 95))
      : [(rnd() - .5) * 1500 - 60, (rnd() - .5) * 1300];
    const [d] = dist(x, z);
    if (d < W + 3.4 || thickness(x, z) < (d < W + 14 ? .47 : .40) * L.thick || !dry(x, z) || bare(x, z) || d < W + 60 && !free(x, z, .5, 2.2)
      || glades.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r))
      continue;
    const y = height(x, z);
    if (steepness(height, x, y, z, 3) > 1.05)
      continue;
    const leafy = noise(x * .02 + 40, z * .02) > (d < W + 22 ? .56 : .70);
    tree(pick(L, leafy && L.leafy || L.trees, x, z, rnd), x, y - .15, z, .62 + rnd() * .55);
    n++;
  }
  // Hundreds of metres away only pictures are ever needed.
  for (let g = 0, n = 0; g < 160000 && n < L.wide * (low ? .3 : 1); g++) {
    const a = rnd() * 6.2832, r = 560 + rnd() ** 1.1 * 3000, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 640 && Math.abs(z) < 560)
      continue;
    const patches = smooth(1900, 1100, r) * (noise(x * .006 + 5, z * .006) * .6 + noise(x * .02, z * .02) * .4 > .42 ? .8 : 0);
    // Stands of trees with gaps between them, also where the photo shows one even wood. The other shore is seen over open water: there
    // trees hide how coarse the photo is.
    const share = Math.max(woods(x, z), patches) * smooth(.30, .56, noise(x * .015, z * .015 + 9) * .65 + noise(x * .05 + 2, z * .05) * .35);
    if (rnd() > Math.max(share, L.sea && z > L.sea + 100 ? .85 : 0))
      continue;
    // On steep ground trees hold in groups, and they get rare towards the tree line.
    const y = height(x, z), slope = steepness(height, x, y, z, 8);
    if (y > 420 + 220 * rnd() || L.sea && y < 6 || slope > 1.3 || slope > .7 && noise(x * .011 + 60, z * .011) < .57)
      continue;
    // The far side of a hill is never seen from the road.
    if (L.closed && height(x * (1 + 16 / r), z * (1 + 16 / r)) < y - 6 || onDome(L, x, z))
      continue;
    tree(pick(L, L.trees, x, z, rnd, .45), x, y - .4, z, .55 + rnd() * .75);
    n++;
  }
}

// Trees where the hills end against the sky or against a hill behind them, as seen from the middle of the track: a smooth edge would give away
// that the forest on the slopes is painted.
function outlines(id, low, height, tree) {
  const rnd = seeded(58), step = low ? .008 : .0035, eye = 25;
  for (let a = 0; a < 6.2832; a += step) {
    const c = Math.cos(a), s = Math.sin(a);
    let top = 0, crest = 0;
    for (let r = 640; r < 3600; r += 20) {
      const rise = (relief(id, c * r, s * r) - eye) / r;
      if (rise > top) {
        top = rise;
        crest = r;
      }
      else if (crest) {
        const far = crest + (rnd() - .6) * 40, x = c * far, z = s * far;
        if (rnd() < .86)
          tree(rnd() < .6 ? 'almond' : 'lime0', x, height(x, z) - 1.2, z, .7 + rnd() * .6);
        crest = 0;
      }
    }
  }
}

function undergrowth({ L, tr, low, height, dist, free, bare, dry, rnd, tree, faces }) {
  const W = tr.wall, size = (a, b) => a + rnd() ** 1.6 * (b - a);
  const grow = (name, x, z, s) => {
    const y = height(x, z);
    if (steepness(height, x, y, z, 2) < 1.2)
      tree(name, x, y - .05, z, s);
  };
  for (const [name, count, near, far, where, small, large] of L.under)
    for (let g = 0, left = count * (low ? .3 : 1); left > 0 && g < count * 14; g++) {
      const [x, z] = beside(tr, rnd() * tr.N | 0, (rnd() < .5 ? -1 : 1) * (W + near + rnd() ** 1.7 * (far - near))),
        t = thickness(x, z) / L.thick;
      if (where === 1 && t > .40 || where === 2 && Math.abs(t * (L.thick > 5 ? 9 : 1) - .45) > .06 || where === 3 && t < .46)
        continue;
      if (!dry(x, z) || bare(x, z) || !free(x, z, .4, near - .4))
        continue;
      grow(name, x, z, size(small, large));
      left--;
      for (let i = where === 4 ? 2 + rnd() * 5 | 0 : 0; i > 0; i--) {
        const a = rnd() * 6.28, r = 1 + rnd() * 3, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r;
        if (dist(u, v)[0] < W + near)
          continue;
        grow(name, u, v, size(small, large));
        left--;
      }
    }
  for (const f of faces)
    for (const o of f)
      for (let i = 0; i < 2; i++) {
        const [name, small, large] = L.ledge[rnd() * L.ledge.length | 0], x = o.x + (rnd() - .5) * 4, z = o.z + (rnd() - .5) * 4;
        // In groups and of all sizes: evenly spaced they would look like beads along the rim.
        const group = noise(x * .06 + 3, z * .06 + 8);
        if (rnd() < smooth(.36, .66, group) && dist(x, z)[0] > o.foot + 5)
          tree(name, x, height(x, z) - .08, z, size(small * .7, large) * (.6 + .7 * group));
      }
  // Where a face runs out, bushes stand between its last blocks and on the bank beside them.
  for (const f of faces)
    for (const [o, way] of [[f[0], -1], [f[f.length - 1], 1]])
      for (let i = 0; i < 10; i++) {
        const [name, small, large] = L.ledge[rnd() * L.ledge.length | 0], k = Math.round(o.s + way * (rnd() * 18 - 9) / tr.ds),
          [x, z] = beside(tr, (k + tr.N) % tr.N, o.side * (o.foot + .5 + rnd() * 8));
        if (!bare(x, z))
          tree(name, x, height(x, z) - .08, z, size(small * .6, large * .9));
      }
}
