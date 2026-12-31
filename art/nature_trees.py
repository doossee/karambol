"""Trees, palms and undergrowth as light meshes that use the leaf atlas.

Every tree comes in two forms: `name` for the first 25 metres and `name-far` for the middle distance;
the game photographs `name` for everything beyond.
Colour of a corner: r = daylight that reaches it, g = how far the wind moves it, b = metres of crown above it / 16,
a = radius of the crown at its height / 16.
A corner with a = 0 is wood; its b is the share of sunlight that comes through the crown.
"""
import math

import numpy as np

from nature_kit import TAU, Mesh, light_in, mix, smooth, sphere_dirs, turn, unit
from nature_leaves import cell

REACH = 16.
UP = np.array([0, 1., 0])


def zigzag(q):
    """0 1 0 1 ... at the whole numbers."""
    return np.abs((q + 1) % 2 - 1)


def even_out(P, v, r):
    """Values of the points, averaged with those of the neighbours within about r metres."""
    out = np.empty(len(P))
    for i in range(0, len(P), 512):
        w = np.exp(-((P[i:i + 512, None] - P[None])**2).sum(-1) / (r * r))
        out[i:i + 512] = w @ v / w.sum(1)
    return out


class Tree:
    """Collects cards and tubes, then works out light and crown depth for all corners together."""

    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.leaf = {'P': [], 'N': [], 'U': [], 'G': [], 'F': [], 'n': 0}
        self.wood = {'P': [], 'N': [], 'U': [], 'G': [], 'F': [], 'n': 0}

    def U(self, a, b, n=None):
        return self.rng.uniform(a, b, n)

    def _put(self, d, P, N, UV, G, F):
        d['P'].append(P)
        d['N'].append(N)
        d['U'].append(UV)
        d['G'].append(np.broadcast_to(np.asarray(G, float), len(P)))
        d['F'].append(np.asarray(F) + d['n'])
        d['n'] += len(P)

    def card(self, root, up, side, L, w, pic, bend=0., fold=0., segs=1, wind=.8, flip=None, u=(0, 1), v=(0, 1), taper=1.):
        """A leafy card from root along up. bend: how far the tip leans out of its plane; fold: angle between the halves (0: one flat piece)."""
        root, up = np.asarray(root, float), unit(up)
        side = unit(np.asarray(side, float) - up * np.dot(side, up))
        out = np.cross(side, up)
        u0, v0, u1, v1 = cell(pic)
        u0, u1 = u0 + (u1 - u0) * u[0], u0 + (u1 - u0) * u[1]
        v0, v1 = v0 + (v1 - v0) * v[0], v0 + (v1 - v0) * v[1]
        if flip if flip is not None else self.rng.random() < .5:
            u0, u1 = u1, u0
        xs = (-1, 0, 1) if fold else (-1, 1)
        P, N, UV, G = [], [], [], []
        for i in range(segs + 1):
            t = i / segs
            k = 1 + (taper - 1) * t
            for x in xs:
                P.append(root + up * L * t * math.cos(bend * t * .7) + out * (L * bend * t * t * .7) + side * x * w / 2 * k * math.cos(fold)
                    - out * abs(x) * w / 2 * k * math.sin(fold))
                N.append(out + side * x * math.sin(fold))
                UV.append((u0 + (u1 - u0) * (x + 1) / 2, v0 + (v1 - v0) * t))
                G.append(wind * (.35 + .65 * t))
        c, F = len(xs), []
        for i in range(segs):
            for j in range(c - 1):
                a = i * c + j
                F += [(a, a + 1, a + c + 1), (a, a + c + 1, a + c)]
        self._put(self.leaf, np.array(P), unit(N), np.array(UV), np.array(G), F)

    def tube(self, path, radius, pic, sides=6, wind=0., per=1.2, flat=1., skew=0.):
        """Bark around a path; the picture runs up and down again, so it needs no seam.

        skew: the folds of the picture wind around the trunk and one side of them lies higher, or patches of bark would look like faces.
        """
        path = np.asarray(path, float)
        m = len(path)
        r = np.broadcast_to(np.asarray(radius, float), m)
        d = unit(np.gradient(path, axis=0))
        t = np.zeros_like(d)
        t[0] = unit(np.cross(d[0], [.31, .11, 1.]))
        for i in range(1, m):
            t[i] = unit(t[i - 1] - d[i] * np.dot(t[i - 1], d[i]))
        b = np.cross(d, t)
        sides += sides % 2
        a = np.arange(sides) / sides * TAU
        q = t[:, None] * np.cos(a)[None, :, None] + b[:, None] * np.sin(a)[None, :, None]
        P = path[:, None] + q * r[:, None, None] * [1, 1, flat]
        u0, v0, u1, v1 = cell(pic)
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]) / per
        # a ring on every turning point keeps the picture straight; between them the error is not visible
        uu = zigzag(np.arange(sides) / sides * 2 * max(1, round(sides / 8)) + skew * s[:, None])
        vv = zigzag(s[:, None] + skew * .15 * np.sin(a))
        UV = np.stack(np.broadcast_arrays(u0 + (u1 - u0) * uu, v0 + (v1 - v0) * vv), -1)
        F = []
        for i in range(m - 1):
            for j in range(sides):
                x, y = i * sides + j, i * sides + (j + 1) % sides
                F += [(x, y, y + sides), (x, y + sides, x + sides)]
        G = np.repeat(np.broadcast_to(np.asarray(wind, float), m), sides)
        self._put(self.wood, P.reshape(-1, 3), q.reshape(-1, 3), UV.reshape(-1, 2), G, F)

    def mesh(self, soft=.72, lobes=None, floor=.0, crown=None, thin=.55, rays=40, slim=False, blend=0., whole=False, lump=.38):
        """soft: how much the corners look away from the crown's middle instead of along their card. lobes: centres of the clumps.

        slim: a crown much higher than wide looks away from its axis. blend: metres over which neighbours share their daylight.
        lump: how much of the way a point looks comes from its clump instead of the whole crown.
        whole: every card has one light, that of its middle. The game turns such cards to the eye: a light that changes between their
        corners would then lie on every card another way round, and the crown would look like a heap of balls.
        """
        out = Mesh()
        L, W = ({k: (np.concatenate(v) if isinstance(v, list) and v else v) for k, v in d.items()} for d in (self.leaf, self.wood))
        dirs = sphere_dirs(rays)
        sky = .45 + .55 * np.clip(dirs[:, 1] + .2, 0, 1)
        sky = sky / sky.sum()
        slant = np.stack([np.array([math.cos(a) * .77, .64, math.sin(a) * .77]) for a in np.arange(8) / 8 * TAU])
        P = L['P'] if L['n'] else np.zeros((1, 3))
        F = L['F'] if L['n'] else np.zeros((1, 3), int)
        top = P[:, 1].max()
        size = max(1., np.ptp(P[:, 0]), np.ptp(P[:, 1]))
        if L['n']:
            G = np.repeat(np.arange(len(self.leaf['P'])), [len(p) for p in self.leaf['P']])
            of_card = lambda v: np.stack([np.bincount(G, v[:, k]) for k in range(v.shape[1])], 1)[G] / np.bincount(G)[G, None]
            corners = P
            if whole:
                P = of_card(P)
            c = P.mean(0) if crown is None else np.asarray(crown, float)
            rho = np.hypot(P[:, 0] - c[0], P[:, 2] - c[2])
            # radius of the crown at a height, and its top above a point, both read from the leaves themselves
            ys = np.linspace(P[:, 1].min(), top, 15)
            span = (ys[1] - ys[0]) * 1.3 + .05
            rad = np.array([np.quantile(rho[np.abs(P[:, 1] - y) < span], .93) if (np.abs(P[:, 1] - y) < span).any() else .1 for y in ys])
            rs = np.linspace(0, rho.max(), 9)
            wide = (rs[1] - rs[0]) * 1.2 + .05
            roof = np.array([np.quantile(P[np.abs(rho - r) < wide, 1], .95) if (np.abs(rho - r) < wide).any() else top for r in rs])
            R = np.interp(P[:, 1], ys, rad)
            above = np.maximum(0, np.interp(rho, rs, roof) - P[:, 1])
            round_ = P - (c - [0, size * .16, 0])
            if slim:
                round_ = (P - c) * [1, 0, 1] + UP * rho.max() * .3
            if lobes is not None and len(lobes):
                flat = [1, .3, 1] if slim else [1, 1, 1]
                near = np.argmin((((P[:, None] - np.asarray(lobes)[None]) * flat) ** 2).sum(-1), 1)
                round_ = unit(round_) * (1 - lump) + unit((P - np.asarray(lobes)[near]) * flat + [0, .25, 0]) * lump
            N = unit(L['N'] * np.sign((L['N'] * round_).sum(-1, keepdims=True) + 1e-6) * (1 - soft) + unit(round_) * soft + UP * .10)
            P = corners
            seen = (light_in(P, F, P + N * .10, dirs, size, thin) * sky).sum(1)
            if whole:
                N, seen = unit(of_card(N)), of_card(seen[:, None])[:, 0]
            if blend:
                seen = even_out(P, seen, blend)
            C = np.stack([floor + (1 - floor) * np.clip(seen * 1.12, 0, 1), np.clip(L['G'], 0, 1), np.clip(above / REACH, 0, 1),
                np.clip(R / REACH, 2 / 255, 1)], 1)
            out.add(P, N, L['U'], C, F)
        if W['n']:
            q = W['P'] + W['N'] * .06
            if L['n']:
                seen = (light_in(P, F, q, dirs, size, thin) * sky).sum(1)
                sun = light_in(P, F, q, slant, size, thin).mean(1)
            else:
                seen = sun = np.ones(len(q))
            foot = mix(.55, 1, smooth(-.1, .8, W['P'][:, 1]))
            C = np.stack([np.clip(seen * foot, 0, 1), np.clip(W['G'], 0, 1), sun, 0 * sun], 1)
            out.add(W['P'], W['N'], W['U'], C, W['F'])
        return out


def trunk(t, H, r0, r1, pic, lean=(0, 0), sides=9, rings=8, wobble=.012, flare=.55, per=1.2, sink=.35):
    """A trunk with roots spreading into the ground; returns its middle line."""
    y = np.concatenate([[-sink, .05, .30], np.linspace(.9, H, rings)])
    k = np.clip(y / H, 0, 1)
    P = np.stack([lean[0] * k**1.6 * H + wobble * H * np.sin(k * 5 + t.U(0, 6)) * k, y,
        lean[1] * k**1.6 * H + wobble * H * np.sin(k * 4 + t.U(0, 6)) * k], 1)
    r = (r0 + (r1 - r0) * k**.8) * (1 + flare * np.exp(-np.maximum(y, 0) / (r0 * 1.6)))
    t.tube(P, r, pic, sides, 0, per)
    return P


# --- leafy trees: branches grow towards points strewn over the crown
def colonise(t, points, start, step, near, kill, tropism=(0, .06, 0), turns=140):
    """Space colonisation. start: list of (position, parent). Returns positions and parents of all nodes."""
    P = [np.asarray(p, float) for p, _ in start]
    par = [q for _, q in start]
    A = np.asarray(points, float)
    alive = np.ones(len(A), bool)
    for _ in range(turns):
        N = np.array(P)
        a = A[alive]
        if not len(a):
            break
        d = np.linalg.norm(a[:, None] - N[None], axis=-1)
        k = d.argmin(1)
        m = d.min(1)
        pull = m < near
        if not pull.any():
            break
        grown = False
        for n in np.unique(k[pull]):
            v = unit(a[(k == n) & pull] - N[n]).sum(0)
            v = unit(unit(v) + np.asarray(tropism) + t.rng.normal(size=3) * .10)
            q = N[n] + v * step
            if np.min(np.linalg.norm(N - q, axis=1)) > step * .45:
                P.append(q)
                par.append(int(n))
                grown = True
        idx = np.flatnonzero(alive)
        d = np.linalg.norm(A[idx][:, None] - np.array(P)[None], axis=-1).min(1)
        alive[idx[d < kill]] = False
        if not grown:
            break
    return np.array(P), np.array(par)


def thickness(P, par, tip=.012, power=2.35):
    r = np.zeros(len(P))
    kids = [[] for _ in P]
    for i, q in enumerate(par):
        if q >= 0:
            kids[q].append(i)
    for i in range(len(P) - 1, -1, -1):
        r[i] = tip if not kids[i] else sum(r[k]**power for k in kids[i])**(1 / power)
    return r, kids


def chains(r, kids, root=0):
    """Cuts the branch net into long runs: every fork goes on along its thickest arm."""
    out, todo = [], [(root, None)]
    while todo:
        i, frm = todo.pop()
        run = [frm, i] if frm is not None else [i]
        while kids[i]:
            order = sorted(kids[i], key=lambda k: -r[k])
            todo += [(k, i) for k in order[1:]]
            i = order[0]
            run.append(i)
        out.append(run)
    return out


def even(rng, P, n):
    """n of the points, spread as evenly as they can be."""
    if len(P) <= n:
        return np.arange(len(P))
    keep = [int(rng.integers(len(P)))]
    d = np.linalg.norm(P - P[keep[0]], axis=1)
    while len(keep) < n:
        k = int(d.argmax())
        keep.append(k)
        d = np.minimum(d, np.linalg.norm(P - P[k], axis=1))
    return np.array(keep)


def boughs(P):
    """Where a crown is thick and light (up to 1) or open and dark (down to -1): the function of the same name in public/client/plants.js."""
    x, y, z = P.T
    return np.sin(x * 1.7 + y * .9) * np.sin(y * 1.6 + z * 1.1) * np.sin(z * 1.6 - x * .7)


def strewn(rng, L, twigs, D, floor, reach, n=9000):
    """Places for leaves all over the crown that the ellipsoids L make, and the way they grow: on from the nearest twig.

    Few lie deep inside, where nobody sees them, and there are gaps between the boughs.
    """
    area = (L[:, 3] * L[:, 4])**.8 * L[:, 5]**.4
    pick = rng.choice(len(L), n, p=area / area.sum())
    S = L[pick, :3] + unit(rng.normal(size=(n, 3))) * rng.uniform(.10, 1.12, (n, 1))**(1 / 2.4) * L[pick, 3:]
    deep = np.max([1 - np.linalg.norm((S - l[:3]) / l[3:], axis=1) for l in L], 0)
    keep = (S[:, 1] > floor) & (rng.random(n) < np.clip(1.1 - 1.9 * deep, .10, 1)) & (boughs(S) > -.13)
    S = S[keep]
    near = np.concatenate([((S[i:i + 512, None] - twigs[None])**2).sum(-1).argmin(1) for i in range(0, len(S), 512)])
    gap = S - twigs[near]
    ok = np.linalg.norm(gap, axis=1) < reach
    return S[ok], unit(gap[ok] + D[near][ok] * .4)


def leafy(seed, H, clear, lobes, pic, bark, card, cards, far, r0, limbs=None, droop=.15, lean=(0, 0), bow=0., soft=1., per=1.2, sparse=520, step=.42,
        thick=.075, wind=.28, low=.0, twig_bark=None, skew=0.):
    """lobes: ellipsoids (x, y, z, rx, ry, rz) that make the crown. card: size of a leaf card, m.

    cards, far: how many cards near and in the middle distance. bow: how far the trunk is bent to one side, share of its height.
    """
    base = Tree(seed)
    rng = base.rng
    L = np.asarray(lobes, float)
    vol = L[:, 3] * L[:, 4] * L[:, 5]
    pick = rng.choice(len(L), sparse, p=vol / vol.sum())
    d = unit(rng.normal(size=(sparse, 3))) * rng.random((sparse, 1))**(1 / 2.6)
    A = L[pick, :3] + d * L[pick, 3:]
    A = A[A[:, 1] > clear * .92]
    line = [np.array([lean[0] * (y / H)**1.6 * H + bow * H * math.sin(y / clear * 4.2), y, lean[1] * (y / H)**1.6 * H])
        for y in np.arange(0, clear + step, step)]
    start = [(p, i - 1) for i, p in enumerate(line)]
    for a in limbs or []:
        # first limbs that leave the trunk at the same height, as on a pollarded street tree
        d0 = unit([math.cos(a), 1.15 + rng.uniform(-.2, .3), math.sin(a)])
        q = len(line) - 1
        for k in range(3):
            p = start[q][0] + d0 * step
            start.append((p, q))
            q = len(start) - 1
    P, par = colonise(base, A, start, step, max(3.2, H * .4), step * 1.7)
    r, kids = thickness(P, par)
    r *= r0 / r[0]
    r = np.maximum(r, .014)
    r[:len(line)] *= 1 + .50 * np.exp(-P[:len(line), 1] / (r0 * 2))
    P[0, 1] = -.35
    # leaf places: every thin twig, looking the way it grows
    twig = np.flatnonzero((r < thick) & (P[:, 1] > clear * .95 + low))
    D = unit(P[twig] - P[par[twig]])
    middle = (L[:, :3] * vol[:, None]).sum(0) / vol.sum()
    S, D = strewn(rng, L, P[twig], D, clear * .95 + low, step * 2.4)
    # evenly spread in every beginning of the list: the middle form takes the first of the same places
    order = even(rng, S, cards)
    S, D = S[order], D[order]

    def build(sides, thin, count, size, segs, fold, keep_every):
        t = Tree(seed + 1)
        for run in chains(r, kids):
            if len(run) < 3 or r[run[1]] < thin:
                continue
            cut = [k for k in run if r[k] >= thin * .55]
            idx = cut[::keep_every] + ([cut[-1]] if cut[-1] not in cut[::keep_every] else [])
            if len(idx) < 2:
                continue
            R_ = r[idx].copy()
            if run[0] != 0:
                R_[0] = min(R_[0], r[run[1]] * 1.25)
            t.tube(P[idx], R_, twig_bark if twig_bark and R_[0] < r0 * .45 else bark, max(3, min(sides, int(3 + R_[0] * sides * 4))),
                0 if run[0] == 0 else .10, per, skew=skew)
        for p, d in zip(S[:count], D[:count]):
            away = unit(p - middle)
            # leaves turn their faces out of the crown: one looks at them, not along them; at the top they stand every way
            face = unit(away * [1, .5, 1] + UP * .25 + t.rng.normal(size=3) * (.5 + .5 * max(0, away[1])))
            up = d * .75 + away * .4 + t.rng.normal(size=3) * .38 - UP * droop
            up = unit(up - face * (up @ face))
            side = np.cross(up, face)
            s = size * t.U(.80, 1.18)
            # the bigger cards of the middle form end where the near ones do, or the crown would swell when the forms change
            t.card(p + up * s * (.66 * card / size - 1), up, side, s, s * .98, pic, bend=t.U(-.1, .5), fold=fold and t.U(.18, .42), segs=segs, wind=wind)
        return t
    cl = L[:, :3]
    # needles are not turned to the eye by the game
    turns = pic not in ('pine', 'cypress')
    return (build(10, max(.022, r0 * .075), cards, card, 1, 0, 2).mesh(soft, cl, crown=middle, thin=.62, blend=.7, whole=turns, lump=.18 if turns else .38),
        build(6, max(.055, r0 * .22), far, card * math.sqrt(cards / far) * .86, 1, 0, 4).mesh(soft, cl, crown=middle, thin=.52, blend=.7, whole=turns, lump=.18 if turns else .38))


def dome(seed, H, clear, R, n, flat=.75, jitter=.25):
    """Clumps for a round crown: one in the middle, the others around it."""
    rng = np.random.default_rng(seed + 900)
    top, base = H, clear
    c = (top + base) / 2
    h = (top - base) / 2
    out = [(0, c + h * .28, 0, R * .55, h * .66, R * .55), (R * .10, c - h * .34, -R * .08, R * .60, h * .52, R * .60)]
    for i in range(n):
        a = i * 2.399 + rng.uniform(-.3, .3)
        y = rng.uniform(-.62, .72)
        q = R * math.sqrt(max(.1, 1 - (y * .9)**2)) * rng.uniform(.52, .66)
        s = R * rng.uniform(.38, .38 + jitter)
        out.append((math.cos(a) * q, c + y * h * .82, math.sin(a) * q, s, s * flat, s))
    return out


def egg(seed, H, clear, R, n):
    """Clumps for a crown that is widest at a third of its height and ends in a soft point."""
    rng = np.random.default_rng(seed + 900)
    h = H - clear
    out = [(0, clear + h * k, 0, R * r, h * u, R * r) for k, r, u in ((.22, .60, .20), (.45, .62, .20), (.66, .52, .20), (.82, .38, .16))]
    for i in range(n):
        k = .14 + .70 * (i + rng.uniform(.1, .9)) / n
        wide = R * math.sin(math.pi * min(1, .22 + .78 * k**.8))**.75
        a, s = i * 2.399 + rng.uniform(-.3, .3), wide * rng.uniform(.36, .50)
        out.append((math.cos(a) * (wide - s), clear + h * k + rng.uniform(-.3, .3), math.sin(a) * (wide - s), s, s * 1.05, s))
    return out


# --- conifers: whorls of branches, each a fan above and a curtain of twigs below
def spruce(seed, H, R, bare, pics=('spray', 'curtain'), whorls=1., droop=.30, gaps=.10, r0=None, dead=9, crown_=.80, curtain=.62,
        bark='scaly', rise=.95, thin=.5, per=1.1, roll=.42, body=.62):
    r0 = r0 or .0125 * H + .05

    def build(near):
        t = Tree(seed)
        lean = t.U(-.012, .012, 2) * H
        at = lambda y: np.array([lean[0] * (y / H)**2, y, lean[1] * (y / H)**2])
        ys = np.concatenate([[-.35, .05, .32], np.linspace(1.0, H * .985, 9 if near else 4)])
        r = (r0 * (1 - np.clip(ys / H, 0, 1))**.85 + .014) * (1 + .55 * np.exp(-np.maximum(ys, 0) / (r0 * 1.5)))
        t.tube([at(y) for y in ys], r, bark, 9 if near else 5, np.clip(ys / H, 0, 1) * .12, per)
        y, az = bare, t.U(0, 6)
        # dead twigs on the shaded lower trunk
        for k in range(dead if near else 0):
            a, q = t.U(0, TAU), t.U(bare * .30, bare * 1.6)
            o = np.array([math.cos(a), t.U(-.35, .1), math.sin(a)])
            L = R * t.U(.25, .5)
            t.card(at(q), o, UP + o * .3, L, L * .8, 'twigs', wind=.2)
        while y < H * .965:
            f = (y - bare) / (H - bare)
            reach = R * ((1 - f)**crown_ * .96 + .035) * min(1, .55 + f * 4.5)
            n = max(3, int(round((6.4 - f * 2.4) * (1 if near else .80))))
            for k in range(n):
                skip = t.rng.random() < gaps * (1.5 - f)
                a = az + (k + t.U(-.24, .24)) / n * TAU
                yb = y + t.U(-.022, .022) * H * (1 - f * .6)
                L = reach * t.U(.72, 1.13)
                pitch = rise * (f - .36) - .05 + t.U(-.10, .10)
                w = L * t.U(.60, .78) + .22
                if skip:
                    continue
                o = np.array([math.cos(a), 0, math.sin(a)])
                s = np.array([-math.sin(a), 0, math.cos(a)])
                up = o * math.cos(pitch) + UP * math.sin(pitch)
                root = at(yb) - up * L * .02
                bend = -(droop * (1 - f * .7) + t.U(-.05, .08))
                segs = (3 if L > 1.6 else 2) if near else 1
                # the fan: a shallow roof, higher along the branch than at its sides, each turned a little so that it also shows from the side
                t.card(root, up, turn(s, up, t.U(-roll, roll)), L, w, pics[0], bend=bend, fold=t.U(.28, .46), segs=segs, wind=.45 + .3 * f)
                if curtain and L > (.75 if near else 1.3):
                    h = L * t.U(.26, .40) * (1.15 - .5 * f) * curtain / .62
                    low = np.cross(up, s)
                    low = -UP + up * np.dot(UP, up) if abs(low[1]) < .2 else -UP
                    hang(t, root, up, unit(low), L, h, pics[1], bend, segs, .55)
            # short twigs close to the trunk fill the inside of the crown
            for k in range(2 if near else 1):
                a = az + 1.1 + k * 1.57
                q = reach * body * t.U(.8, 1.1)
                t.card(at(y) + UP * q * .30, -UP, np.array([math.cos(a), 0, math.sin(a)]), q * 1.05, q * 1.7, pics[0], bend=t.U(-.1, .1),
                    wind=.25)
            az += 2.4 + t.U(-.2, .2)
            y += (H * .0235 * (1.18 - f * .62) + .05) / whorls * (1 if near else 1.30)
        tip = at(H * .93)
        for a in (0, 1.57):
            s = np.array([math.cos(a), 0, math.sin(a)])
            t.card(tip, UP, s, H * .085, H * .040 + .10, pics[0], wind=.7)
        return t
    c = np.array([0, H * .42, 0])
    return build(True).mesh(.50, crown=c, thin=thin), build(False).mesh(.62, crown=c, thin=thin * .85)


def hang(t, root, up, down, L, h, pic, bend, segs, wind):
    """The curtain under a branch: the branch is its upper edge and follows the same bend."""
    side = unit(np.cross(up, down))
    out = np.cross(side, up)
    u0, v0, u1, v1 = cell(pic)
    P, UV, N, G = [], [], [], []
    for i in range(segs + 1):
        q = i / segs
        e = root + up * L * q * math.cos(bend * q * .7) + (out if out[1] > 0 else -out) * (L * bend * q * q * .7)
        for k in (0, 1):
            P.append(e + down * h * k + side * h * .06 * k * (1 if t.rng.random() < .5 else -1))
            UV.append((u0 + (u1 - u0) * (.16 + .80 * k), v0 + (v1 - v0) * q))
            N.append(side)
            G.append(wind * (.3 + .4 * q + .3 * k))
    F = []
    for i in range(segs):
        a = 2 * i
        F += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
    t._put(t.leaf, np.array(P), unit(N), np.array(UV), np.array(G), F)


def flame(seed, H, R, pic, clear, bark, n, far, w, h, top=.55, soft=.90, tufts=46, turns=True):
    """A slim tree whose branches all grow upwards: cypress, poplar. tufts: bunches of branches that stand out of its outline."""
    rng = np.random.default_rng(seed + 900)
    bunches = []
    for i in range(tufts):
        f = (i + rng.uniform(.1, .9)) / tufts
        a = i * 2.399 + rng.uniform(-.3, .3)
        r = R * math.sin(math.pi * min(.97, .17 + .80 * f))**top * rng.uniform(.46, .78)
        bunches.append((math.cos(a) * r, clear + (H - clear) * f**.92, math.sin(a) * r))

    def build(near):
        t = Tree(seed)
        trunk(t, H * .93, .018 * H + .03, .02, bark, sides=8 if near else 5, rings=7 if near else 4, wobble=.006)
        m = n if near else far
        k = math.sqrt(n / m) if near else math.sqrt(n / m) * .92
        for i in range(m):
            x, y, z = bunches[i % tufts]
            f = (y - clear) / (H - clear)
            a = math.atan2(z, x)
            o = np.array([math.cos(a), 0, math.sin(a)])
            s = np.array([-math.sin(a), 0, math.cos(a)])
            up = unit(UP + o * t.U(.02, .30) * (1.1 - f) + s * t.U(-.12, .12))
            p = np.array([x, y, z]) + o * R * t.U(-.42, .22) + s * R * t.U(-.26, .26) + UP * (H / tufts * 2.2 * t.U(-1, 1) + h * (.58 - k))
            t.card(p, up, s + o * t.U(-.5, .5), h * k * t.U(.8, 1.15), w * k * t.U(.85, 1.15), pic, bend=t.U(-.05, .25),
                wind=.25 + .6 * f, taper=.9)
        return t
    c = np.array([0, H * .5, 0])
    return (build(True).mesh(soft, bunches, crown=c, thin=.60, floor=.04, slim=True, blend=.45, whole=turns),
        build(False).mesh(soft, bunches, crown=c, thin=.52, floor=.04, slim=True, blend=.45, whole=turns))


# --- palms after the recipe: one swept trunk, fronds as two folded halves with five bends
def frond(t, root, d, L, w, pic, sag, segs, wind=1., droop=.6, roll=0.):
    """d: direction at the stalk. sag: how far the frond bends down over its length, radians. droop: angle of the halves to the rib."""
    d = unit(d)
    flat = unit(np.cross(UP, d)) if abs(d[1]) < .995 else np.array([1., 0, 0])
    flat = turn(flat, d, roll)
    u0, v0, u1, v1 = cell(pic)
    q, rib, dirs = root.copy(), [], []
    for i in range(segs + 1):
        rib.append(q.copy())
        dirs.append(d)
        d = turn(d, flat, sag / segs * (.45 + 1.1 * i / segs))
        q = q + d * L / segs
    for side in (-1, 1):
        P, N, UV, G, F = [], [], [], [], []
        for i in range(segs + 1):
            k = i / segs
            up = unit(np.cross(dirs[i], flat))
            up = up if up[1] > 0 or abs(dirs[i][1]) > .8 else -up
            o = flat * side * math.cos(droop) - up * math.sin(droop)
            P += [rib[i], rib[i] + o * w]
            n = unit(up * math.cos(droop) + flat * side * math.sin(droop))
            N += [n, n]
            UV += [(u0 + (u1 - u0) * k, v0), (u0 + (u1 - u0) * k, v1)]
            G += [wind * (.12 + .75 * k * k), wind * (.18 + .82 * k * k)]
        for i in range(segs):
            a = 2 * i
            F += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
        t._put(t.leaf, np.array(P), unit(N), np.array(UV), np.array(G), F)


def palm(seed, H, lean, r0, r1, bark, pic, rows, L, w, sag, neck=0., skirt=0, per=1., bulge=0., sides=9, rings=15, droop=.6, crown_r=.30):
    """rows: (count, pitch from, pitch to) in degrees, youngest first."""
    def build(near):
        t = Tree(seed)
        m = rings if near else 6
        k = np.linspace(0, 1, m)
        # rings lie closer at the foot, where the trunk curves and widens
        k = np.concatenate([[-.03, .004, .02], np.linspace(.05, 1, m)])
        y = k * H
        c = np.clip(k, 0, 1)
        P = np.stack([lean * (c**2 * .55 + c * .45) * 1.0 + .012 * H * np.sin(c * 4 + seed) * c, y, .010 * H * np.sin(c * 3 + seed * 2) * c],
            1)
        r = r1 + (r0 - r1) * np.exp(-6 * c) + bulge * np.exp(-((c - .45) / .22)**2)
        t.tube(P, r, bark, sides if near else 5, c**2 * .10, per)
        head = P[-1].copy()
        d = unit(P[-1] - P[-2])
        if neck:
            q = np.stack([head + d * neck * v for v in (0, .15, .55, 1.0)])
            t.tube(q, [r1 * 1.15, r1 * 1.28, r1 * .92, r1 * .55], 'agave', sides if near else 5, .10, neck * 1.4)
            head = q[-1]
        segs = 5 if near else 3
        i = 0
        for n, a, b in rows:
            n = n if near else max(3, round(n * .62))
            for j in range(n):
                i += 1
                az = i * 2.39996 + t.U(-.22, .22)
                pitch = math.radians(mix(a, b, (j + t.U(0, 1)) / n))
                o = np.array([math.cos(az) * math.cos(pitch), math.sin(pitch), math.sin(az) * math.cos(pitch)])
                o = unit(o + d * .12)
                s = t.U(.86, 1.08) * (.80 if a > 55 else 1)
                frond(t, head + o * crown_r * .35 - UP * (.10 if a > 0 else .22), o, L * s, w * (1 if near else 1.25), pic,
                    sag * t.U(.75, 1.25) * (1 - .35 * max(0, math.sin(pitch))), segs, 1, droop + t.U(-.12, .12), t.U(-.35, .35))
        for j in range(skirt if near else round(skirt * .6)):
            az = t.U(0, TAU)
            pitch = t.U(-1.35, -.95)
            o = np.array([math.cos(az) * math.cos(pitch), math.sin(pitch), math.sin(az) * math.cos(pitch)])
            frond(t, head - UP * .35 + o * .1, o, L * t.U(.55, .75), w * .7, 'dead', .35, 3 if near else 2, .5, .9, t.U(-.6, .6))
        return t, P[-1]
    a, head = build(True)
    b, _ = build(False)
    return a.mesh(.30, crown=head, thin=.62, floor=.10), b.mesh(.40, crown=head, thin=.55, floor=.10)


def trees():
    """name: (near mesh, middle mesh)."""
    out = {}
    out['spruce0'] = spruce(11, 24., 3.9, 3.0, whorls=1.0, droop=.34, gaps=.10, dead=12)
    out['spruce1'] = spruce(12, 16.5, 3.2, .9, whorls=1.05, droop=.26, gaps=.06, dead=5)
    out['spruce2'] = spruce(13, 7.2, 1.75, .18, whorls=1.25, droop=.16, gaps=.03, dead=0, rise=1.1, crown_=.92, curtain=.45)
    out['larch0'] = spruce(21, 20., 3.7, 3.2, ('larch', 'larch'), whorls=1.05, droop=.26, gaps=.12, dead=8, crown_=.72, curtain=.42, rise=.85,
        thin=.72, roll=.8, body=.5)
    out['plane0'] = leafy(31, 14., 4.2, dome(31, 14., 4.0, 5.0, 11, .80), 'plane', 'patches', 1.06, 1000, 480, .27, limbs=(.3, 1.9, 3.4, 5.0),
        per=1.6, skew=.6)
    out['plane1'] = leafy(32, 12.6, 3.7, dome(32, 12.6, 3.5, 4.5, 10, .84), 'plane', 'patches', 1.02, 920, 440, .24, limbs=(.9, 2.6, 4.7),
        per=1.6, skew=.6)
    out['chinar'] = leafy(33, 15.5, 3.2, dome(33, 15.5, 3.4, 7.2, 15, .66), 'plane', 'patches', 1.24, 1240, 580, .46,
        limbs=(.2, 1.6, 2.9, 4.0, 5.3), per=1.9, sparse=700, step=.52, skew=.6)
    out['lime0'] = leafy(34, 12.4, 2.7, egg(34, 12.4, 2.2, 3.5, 13), 'lime', 'furrowed', .98, 900, 430, .22, per=1.2)
    out['birch0'] = leafy(35, 13., 3.6, egg(35, 13.2, 2.9, 2.6, 13), 'birch', 'white', .96, 760, 370, .13, droop=.75, per=1.4,
        wind=.45, twig_bark='furrowed')
    out['maple0'] = leafy(36, 10.4, 2.4, dome(36, 10.4, 2.2, 4.1, 11, .82), 'maple', 'furrowed', .94, 940, 450, .20, per=1.2)
    out['almond'] = leafy(37, 9.2, 2.9, tiers(37, 9.2, 3.0, 5.4), 'almond', 'furrowed', 1.20, 700, 340, .22, droop=.0, per=1.3,
        limbs=(.4, 2.2, 4.1))
    out['pine0'] = leafy(38, 13.2, 8.0, umbrella(38, 13.2, 6.0), 'pine', 'plates', 1.70, 300, 92, .28, droop=-.75, per=1.5,
        lean=(-.02, .03), bow=.022, limbs=(.1, 1.4, 2.5, 3.9, 5.2), soft=.62, thick=.09)
    out['poplar0'] = flame(41, 19., 1.95, 'poplar', 1.7, 'furrowed', 640, 310, .98, 1.40)
    out['cypress0'] = flame(42, 12.5, 1.05, 'cypress', .25, 'scaly', 400, 200, .72, 1.20, .50, tufts=34, turns=False)
    out['royal'] = palm(51, 14.5, .35, .30, .19, 'smooth', 'royal', ((4, 78, 60), (8, 55, 12), (6, 10, -22)), 3.7, .72, 1.05, neck=1.7,
        per=1.6, bulge=.055, droop=.38)
    out['coconut'] = palm(52, 10.5, 2.4, .27, .13, 'rings', 'coconut', ((6, 74, 42), (13, 38, -4), (8, -10, -42)), 3.7, .84, 1.15, skirt=3,
        per=1.0, droop=.62)
    out['coconut1'] = palm(53, 8.4, 1.1, .25, .135, 'rings', 'coconut', ((6, 74, 42), (12, 38, 0), (8, -6, -40)), 3.6, .84, 1.10, skirt=5,
        per=1.0, droop=.58)
    out['date'] = palm(54, 8.2, .25, .30, .215, 'stumps', 'date', ((12, 76, 40), (17, 38, 4), (11, 0, -34)), 3.5, .62, .80, skirt=9, per=.95,
        droop=.50, sides=10, crown_r=.5)
    return out


def tiers(seed, H, clear, R):
    """The beach almond: flat floors of leaves on long level branches."""
    rng = np.random.default_rng(seed)
    out = []
    for f, (y, r) in enumerate([(clear + .7, R * .95), (clear + 2.3, R * .84), (clear + 3.9, R * .60), (H - .7, R * .30)]):
        n = max(1, round(7 * r / R))
        for i in range(n):
            a = i / n * TAU + f * .6 + rng.uniform(-.2, .2)
            q = r * .60 if n > 1 else 0
            out.append((math.cos(a) * q, y + rng.uniform(-.15, .15), math.sin(a) * q, r * .42, .55, r * .42))
    return out


def umbrella(seed, H, R):
    """A stone pine: cushions side by side under one flat roof."""
    rng = np.random.default_rng(seed)
    out = [(0, H - 1.1, 0, R * .42, 1.15, R * .42)]
    for i in range(12):
        a = i * 2.399 + rng.uniform(-.2, .2)
        q = R * math.sqrt((i + .8) / 12.5) * .80
        out.append((math.cos(a) * q, H - 1.25 - 1.35 * (q / R)**2 + rng.uniform(-.2, .2), math.sin(a) * q, R * .27, .85, R * .27))
    return out


# --- bushes and what lies or stands alone
def bush(seed, H, R, pic, cards, far, size, stems=5, bark='scaly', tilt=.55, soft=.72, low=.04, wind=.4, flat=1.):
    """Leaf cards around a half ball, on a few stems."""
    def build(near):
        t = Tree(seed)
        n = cards if near else far
        k = 1 if near else math.sqrt(cards / far) * .92
        for i in range(stems if near else 0):
            a = i / stems * TAU + t.U(-.4, .4)
            q = np.array([math.cos(a), 0, math.sin(a)]) * R * t.U(.35, .60)
            t.tube([[q[0] * .12, -.1, q[2] * .12], [q[0] * .45, H * .30, q[2] * .45], [q[0], H * .68, q[2]]],
                [.022 * H + .008, .016 * H + .006, .005], bark, 4, [0, .1, .2], .8)
        for i in range(n):
            f = (i + .5) / n
            y = 1 - f * (1 - low)
            r = math.sqrt(max(0, 1 - y * y))
            a = i * 2.39996 + t.U(-.4, .4)
            o = np.array([math.cos(a) * r * R, y * H, math.sin(a) * r * R])
            c = o * [t.U(.30, .72), t.U(.42, .78), t.U(.30, .72)]
            up = unit(unit(o / [R, H, R]) * tilt + UP * (1 - tilt) + t.rng.normal(size=3) * .22)
            side = unit(np.cross(up, o + t.rng.normal(size=3) * .6 * R))
            s = size * k * t.U(.78, 1.2)
            c[1] = max(c[1], s * .36)
            t.card(c - up * s * .42, up, side, s, s * flat, pic, bend=t.U(-.05, .4), fold=near and t.U(.15, .4), wind=wind)
        return t
    c = np.array([0, H * .30, 0])
    return build(True).mesh(soft, crown=c, thin=.5, floor=.05), build(False).mesh(soft, crown=c, thin=.45, floor=.05)


def solid(tree):
    """A thing without leaves: near and middle form are both given."""
    near, far = tree(True), tree(False)
    return near.mesh(), far.mesh()


def ribbed(t, path, r, ribs, deep=.20, end=True):
    """A cactus column: ribs with a line of thorns on every ridge."""
    path = np.asarray(path, float)
    m = len(path)
    d = unit(np.gradient(path, axis=0))
    e = np.zeros_like(d)
    e[0] = unit(np.cross(d[0], [.3, .1, 1.]))
    for i in range(1, m):
        e[i] = unit(e[i - 1] - d[i] * np.dot(e[i - 1], d[i]))
    b = np.cross(d, e)
    n = ribs * 2
    a = np.arange(n) / n * TAU
    k = np.where(np.arange(n) % 2 == 0, 1., 1 - deep)
    q = e[:, None] * np.cos(a)[None, :, None] + b[:, None] * np.sin(a)[None, :, None]
    R_ = np.broadcast_to(np.asarray(r, float), m)
    P = path[:, None] + q * (R_[:, None] * k)[..., None]
    N = q
    u0, v0, u1, v1 = cell('cactus')
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]) / .9
    zig = np.abs((s + 1) % 2 - 1)
    UV = np.stack(np.broadcast_arrays(np.where(np.arange(n) % 2 == 0, (u0 + u1) / 2, u0)[None], v0 + (v1 - v0) * zig[:, None]), -1)
    F = []
    for i in range(m - 1):
        for j in range(n):
            x, y = i * n + j, i * n + (j + 1) % n
            F += [(x, y, y + n), (x, y + n, x + n)]
    if end:
        top = (m - 1) * n
        F += [(top, top + j, top + j + 1) for j in range(1, n - 1)]
    t._put(t.wood, P.reshape(-1, 3), N.reshape(-1, 3), UV.reshape(-1, 2), 0, F)


def dome_of(under, r):
    """Width of a rounded end of radius r at a depth under its top, 0..1."""
    return np.sqrt(np.clip(1 - (1 - np.clip(under / r, .02, 1))**2, 0, 1))


def saguaro(seed, H, arms):
    def build(near):
        t = Tree(seed)
        ribs, m = (11, 9) if near else (6, 4)
        y = np.concatenate([[-.2], np.linspace(.15, H - .30, m), H - np.array([.13, .05, 0] if near else [.10, 0])])
        r = .26 * np.interp(y / H, [0, .1, .55, 1], [.86, .92, 1.05, .92]) * dome_of(H - y, .27)
        ribbed(t, np.stack([.02 * np.sin(y), y, .02 * np.cos(y * .8)], 1), r, ribs)
        for a, h, out, up in arms:
            o = np.array([math.cos(a), 0, math.sin(a)])
            c = np.linspace(0, math.pi / 2, 5 if near else 3)
            P = [o * .15 + UP * h] + [o * (.2 + out * math.sin(x)) + UP * (h + out * .55 * (1 - math.cos(x))) for x in c[1:]]
            e = P[-1]
            tip = np.array([up * .6, .20, .09, .03, 0] if near else [up * .6, .16, 0])
            P += [e + UP * (up - k) for k in tip]
            ribbed(t, P, np.concatenate([np.full(len(P) - len(tip), .165), .18 * dome_of(tip, .18)]), 8 if near else 5)
        return t
    return solid(build)


def agave(seed, R, n):
    def build(near):
        t = Tree(seed)
        for i in range(n if near else n // 2):
            a = i * 2.39996
            f = i / (n if near else n // 2)
            pitch = mix(1.35, .18, f**.8)
            o = np.array([math.cos(a) * math.cos(pitch), math.sin(pitch), math.sin(a) * math.cos(pitch)])
            s = np.array([-math.sin(a), 0, math.cos(a)])
            L, w = R * t.U(.85, 1.1) * mix(.75, 1, f), R * .20 * (1 if near else 1.4)
            u0, v0, u1, v1 = cell('agave')
            segs, P, N, UV, F = 4 if near else 2, [], [], [], []
            d, q = o.copy(), o * .05
            for j in range(segs + 1):
                k = j / segs
                nrm = unit(np.cross(s, d))
                nrm = nrm if nrm[1] > 0 or pitch > 1.2 else -nrm
                wide = w * (.75 + 1.1 * k - 1.80 * k**3.2) * .5
                for x in (-1, 0, 1):
                    P.append(q + s * x * wide + nrm * abs(x) * wide * .45)
                    N.append(unit(nrm - s * x * .5))
                    UV.append((mix(u0, u1, .5 + x * .5), mix(v0, v1, k)))
                d = turn(d, s, -.10 if pitch > .7 else .12)
                q = q + d * L / segs
            for j in range(segs):
                for x in (0, 1):
                    b = j * 3 + x
                    F += [(b, b + 1, b + 4), (b, b + 4, b + 3)]
            t._put(t.leaf, np.array(P), np.array(N), np.array(UV), .02, F)
        return t
    c = np.array([0, 0, 0])
    return build(True).mesh(.25, crown=c, thin=.02, floor=.08), build(False).mesh(.25, crown=c, thin=.02, floor=.08)


def disc(t, at, d, r, pic, sides=10):
    """A sawn face."""
    d = unit(d)
    e = unit(np.cross(d, [.2, .9, .3]))
    f = np.cross(d, e)
    a = np.arange(sides) / sides * TAU
    u0, v0, u1, v1 = cell(pic)
    c, s = np.cos(a), np.sin(a)
    P = np.concatenate([[at], np.asarray(at) + (e * c[:, None] + f * s[:, None]) * r])
    UV = np.concatenate([[[(u0 + u1) / 2, (v0 + v1) / 2]], np.stack([mix(u0, u1, .5 + c * .48), mix(v0, v1, .5 + s * .48)], 1)])
    t._put(t.wood, P, np.broadcast_to(d, P.shape), UV, 0, [(0, 1 + j, 1 + (j + 1) % sides) for j in range(sides)])


def stump(seed, r, h):
    def build(near):
        t = Tree(seed)
        n = 10 if near else 6
        t.tube([[0, -.15, 0], [0, .06, 0], [.01, h * .45, 0], [.02, h, 0]], [r * 1.9, r * 1.45, r * 1.06, r], 'scaly', n, 0, .8)
        for i in range(5 if near else 0):
            a = i / 5 * TAU + t.U(-.3, .3)
            o = np.array([math.cos(a), 0, math.sin(a)])
            t.tube([o * r * .7 + UP * h * .30, o * r * 1.7 + UP * .08, o * r * t.U(2.4, 3.3) - UP * .10], [r * .34, r * .24, r * .08],
                'scaly', 4, 0, .8)
        disc(t, [.02, h, 0], [.06, 1, .03], r * .99, 'cut', n)
        return t
    return solid(build)


def log(seed, L, r):
    def build(near):
        t = Tree(seed)
        n = 9 if near else 5
        z = np.linspace(-L / 2, L / 2, 6 if near else 3)
        P = np.stack([.05 * L * np.sin(z / L * 2.2), r * .72 + 0 * z, z], 1)
        R_ = np.linspace(r, r * .62, len(z))
        t.tube(P, R_, 'log', n, 0, 1.6)
        disc(t, P[0], P[0] - P[1], R_[0] * .98, 'cut', n)
        disc(t, P[-1], P[-1] - P[-2], R_[-1] * .98, 'cut', n)
        for i in range(6 if near else 2):
            k = t.U(.15, .95)
            c = P[0] + (P[-1] - P[0]) * k
            a = t.U(-.4, 3.5)
            o = np.array([math.cos(a), math.sin(a), t.U(-.2, .7)])
            t.tube([c, c + o * t.U(.35, .9)], [r * .22, r * .06], 'log', 4, 0, 1.2)
        return t
    return solid(build)


def snag(seed, H, r, pic='log'):
    """A dead tree that still stands."""
    def build(near):
        t = Tree(seed)
        y = np.linspace(0, H, 7 if near else 4)
        x = .035 * H * np.sin(y / H * 5)
        P = np.stack([x, np.concatenate([[-.3], y[1:]]), .02 * H * np.sin(y / H * 4 + 1)], 1)
        t.tube(P, r * (1 - y / H)**.7 + .025, pic, 8 if near else 5, y / H * .1, 1.8)
        for i in range(15 if near else 5):
            k = t.U(.28, .96)
            c = np.array([np.interp(k * H, y, P[:, j]) for j in range(3)])
            a = i * 2.4 + t.U(-.4, .4)
            L = H * t.U(.10, .26) * (1.15 - k)
            o = np.array([math.cos(a), t.U(-.1, .55), math.sin(a)])
            e = c + unit(o) * L
            q = r * (1 - k)**.7 * .42 + .012
            t.tube([c, (c + e) / 2 + UP * L * .08, e + UP * L * t.U(-.05, .22)], [q, q * .7, q * .25], pic, 4 if near else 3, .1, 1.2)
            if near:
                b = a + t.U(-1, 1)
                m = (c + e) / 2
                t.tube([m, m + unit([math.cos(b), t.U(0, .8), math.sin(b)]) * L * .5], [q * .5, q * .15], pic, 3, .15, 1.2)
        return t
    return solid(build)


def undergrowth():
    out = {}
    out['hazel'] = bush(61, 2.3, 1.55, 'hazel', 34, 12, 1.25)
    out['hazel1'] = bush(62, 1.3, 1.2, 'hazel', 22, 8, .95, stems=0, low=.10)
    out['rose'] = bush(63, .85, 1.05, 'rose', 20, 8, .72, stems=0, low=.10)
    out['dwarf'] = bush(64, 1.7, 1.9, 'dwarf', 30, 11, 1.15, stems=4, tilt=.40)
    out['sage'] = bush(65, .95, .85, 'sage', 14, 6, .95, stems=0, tilt=.42, low=.12)
    out['tumble'] = bush(66, .95, .48, 'tumble', 7, 3, .98, stems=0, tilt=.30, low=-.05)
    out['juniper'] = leafy(67, 4.3, .8, dome(67, 4.4, .7, 1.8, 9, .9), 'cypress', 'log', .95, 150, 50, .19, droop=-.35, per=.9,
        limbs=(.5, 2.4, 4.4), step=.24, sparse=300, thick=.05, wind=.2)
    out['cotton'] = leafy(68, 12.5, 2.6, dome(68, 12.5, 2.4, 5.2, 12, .85), 'poplar', 'furrowed', 1.16, 800, 380, .32,
        limbs=(.6, 2.2, 3.8, 5.4), per=1.5)
    out['saguaro0'] = saguaro(71, 6.4, ((.4, 2.2, .62, 1.9), (3.3, 2.9, .55, 1.3)))
    out['saguaro1'] = saguaro(72, 4.6, ((2.0, 1.9, .55, 1.1),))
    out['agave'] = agave(73, .95, 34)
    out['stump'] = stump(74, .27, .42)
    out['log'] = log(75, 4.6, .24)
    out['snag'] = snag(76, 9.5, .22)
    out['snag1'] = snag(77, 4.0, .20)
    return out
