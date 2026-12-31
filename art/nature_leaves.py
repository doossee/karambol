"""The leaf atlas: every twig, grass, frond and bark of the game, modelled leaf by leaf and photographed once.

The picture is 4096 x 2048: 8 x 4 squares of 512 px. The last row holds four half fronds (1024 x 256 each) and eight barks (256 x 512 each).
"""
import math

import bpy
import numpy as np

from nature_kit import (TAU, Soup, bleed, blur, cells, fbm, hexa, linear, load_picture, mix, noise, painted, round_leaf, save_picture, smooth,
    srgb,
                        strip_leaf, studio, turn, unit)

UNIT, COLS, ROWS = 512, 8, 4
W, H = UNIT * COLS, UNIT * ROWS
NAMES = ['spray', 'curtain', 'larch', 'pine', 'cypress', 'plane', 'lime', 'poplar',
         'birch', 'maple', 'almond', 'twigs', 'hazel', 'rose', 'dwarf', 'odds',
         'meadow', 'tall', 'straw', 'fern', 'daisy', 'lupin', 'sage', 'tumble']
FRONDS = ['coconut', 'royal', 'date', 'dead']
BARKS = ['scaly', 'plates', 'patches', 'white', 'furrowed', 'rings', 'smooth', 'stumps']
ODDS = ['cactus', 'agave', 'log', 'cut']
PAD = 6


def cell(name):
    """The place of a picture in the atlas as (u0, v0, u1, v1), v up, a few pixels inside its border."""
    if name in NAMES:
        i = NAMES.index(name)
        x, y, w, h = i % COLS * UNIT, i // COLS * UNIT, UNIT, UNIT
    elif name in FRONDS:
        i = FRONDS.index(name)
        x, y, w, h = i // 2 * 1024, 3 * UNIT + i % 2 * 256, 1024, 256
    elif name in BARKS:
        x, y, w, h = 2048 + BARKS.index(name) * 256, 3 * UNIT, 256, 512
    else:
        i, k = ODDS.index(name), NAMES.index('odds')
        x, y, w, h = k % COLS * UNIT + i % 2 * 256, k // COLS * UNIT + i // 2 * 256, 256, 256
    return (x + PAD) / W, 1 - (y + h - PAD) / H, (x + w - PAD) / W, 1 - (y + PAD) / H


R = np.random.default_rng(41)
U = R.uniform
BARK = np.array([.11, .085, .064])
NEEDLE = (np.array([[-.05, 0, 0, 0], [.05, 0, 0, 0], [.022, 1, 0, 0], [-.022, 1, 0, 0]]), np.array([(0, 1, 2), (0, 2, 3)]),
    np.array([[.8] * 3, [.8] * 3, [1.15] * 3, [1.15] * 3]))


def tone(c, n, v=.22, warm=.12):
    """n colours around c: brighter and darker, some a little warmer."""
    k = 1 + U(-v, v, (n, 1))
    return np.asarray(c, float) * k * np.stack([1 + U(-warm, warm, n), np.ones(n), 1 - U(-warm, warm, n)], 1)


def pick(colours, n, v=.22, warm=.1):
    c = np.asarray(colours, float)
    return tone(1, n, v, warm) * c[R.integers(0, len(c), n)]


def along(path, step):
    """Points and directions every `step` along a polyline."""
    path = np.asarray(path, float)
    d = np.linalg.norm(np.diff(path, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(d)])
    n = max(1, int(s[-1] / step))
    t = (np.arange(n) + .5) / n * s[-1]
    P = np.stack([np.interp(t, s, path[:, k]) for k in range(3)], 1)
    D = unit(np.stack([np.interp(t, (s[1:] + s[:-1]) / 2, np.diff(path[:, k]) / np.maximum(d, 1e-9)) for k in range(3)], 1))
    return P, D, t / s[-1]


def bow(a, d, L, bend=(0, 0, 0), n=6):
    """A bent twig from a along d; bend is added with the square of the way."""
    t = np.linspace(0, 1, n)[:, None]
    return np.asarray(a, float) + unit(d) * L * t + np.asarray(bend, float) * L * t * t


def needles(s, path, L, c, fresh=None, step=.0045, per=4, lean=.75, wide=1.):
    """Needles all around a twig; the last fifth of it is this year's growth."""
    P, D, t = along(path, step)
    P, D, t = (np.repeat(v, per, 0) for v in (P, D, t))
    n = len(P)
    e = unit(np.cross(D, [.2, .1, 1.]))
    f = np.cross(D, e)
    a = U(0, TAU, n)[:, None]
    d = D * lean + e * np.cos(a) + f * np.sin(a)
    col = tone(c, n, .3, .15)
    if fresh is not None:
        col = np.where((t > .8)[:, None], tone(fresh, n, .25, .1), col)
    s.leaves(NEEDLE, P, d, [0, 0, 1.], L * U(.7, 1.2, n), col, wide)


# --- shapes of leaves
def lobes(n, deep, sharp, teeth=0.):
    """Outline of a hand-shaped leaf with n fingers."""
    at = {5: [90, 33, 147, -22, 202], 3: [90, 30, 150]}[n]
    size = [1., .93, .93, .62, .62]

    def r(a):
        v = deep * .62
        for q, k in zip(at, size):
            d = abs((math.degrees(a) - q + 180) % 360 - 180)
            v = max(v, k * (deep + (1 - deep) * max(0, 1 - d / 34)**sharp) if d < 34 else v)
        if math.sin(a) < -.75:
            v *= .55
        return v * (1 + teeth * math.sin(a * 23))
    return r


def heart(a):
    y = math.sin(a)
    return (.62 + .20 * max(0, y)**6 * 1.7 + .10 * abs(math.cos(a))) * (1 - .38 * max(0, -y)**14) * (1 + .02 * math.sin(a * 31))


def delta(a):
    y = math.sin(a)
    return (.50 + .52 * max(0, y)**5 + .13 * abs(math.cos(a))) * (1 - .10 * max(0, -y)) * (1 + .03 * math.sin(a * 29))


PLANE = round_leaf(lobes(5, .56, .9, .035), 44, .20, .22)
MAPLE = round_leaf(lobes(5, .42, .8, .06), 46, .22, .28)
HEART = round_leaf(heart, 26, .22, .20)
DELTA = round_leaf(delta, 20, .25, .15)
OVAL = strip_leaf(lambda t: .30 * math.sin(math.pi * min(1, .06 + t * .94))**.8, 4, .28, .20)
SPOON = strip_leaf(lambda t: .27 * math.sin(math.pi * min(1, .03 + .97 * t**1.5))**.75 + .01, 5, .25, .30)
SMALL = strip_leaf(lambda t: .32 * math.sin(math.pi * min(1, .06 + t * .94))**.85, 3, .3, .15)


def hang(s, shape, tips, size, colours, face=.55, down=.35, v=.24):
    """Leaves at tips (points and outward directions), mostly facing the camera, a little limp."""
    P, D = tips
    n = len(P)
    d = unit(D + np.stack([U(-.75, .75, n), U(-.75, .75, n) - down, U(-.4, .4, n)], 1))
    up = np.stack([U(-1, 1, n) * (1 - face), U(-1, 1, n) * (1 - face) + .25, np.ones(n)], 1)
    s.leaves(shape, P, d, up, size * U(.72, 1.15, n), pick(colours, n, v))


def foliage(shape, colours, leaf, count, spread=.46, stems=1, droop=0., tall=.97, bark=BARK, wide=0., face=.55, twigs_=9):
    """A leafy spray that fills the square: twigs reach for an oval outline, leaves stand along them."""
    s = Soup()
    P, D = [], []

    def half(y):
        y = np.clip(y / tall, 0, 1)
        return spread * np.sin(math.pi * np.clip(.16 + .74 * y, 0, 1))**.62

    def add(path, r, start):
        inside = (np.abs(path[:, 0] - .5) < half(path[:, 1]) * .96) & (path[:, 1] < tall * .97)
        path = path[:max(2, len(path) if inside.all() else int(np.argmin(inside)))]
        s.tube(path, r, r * .5, bark * U(.85, 1.15), 4)
        q, e, t = along(path, .010)
        keep = (t > start) & (q[:, 1] > leaf * .62) & (np.abs(q[:, 0] - .5) < half(q[:, 1])) & (q[:, 1] < tall)
        P.append(q[keep])
        D.append(e[keep])

    def fork(path, r, k):
        n = 5 if k == 2 else 3
        reach = np.linalg.norm(path[-1] - path[0])
        for i in range(n):
            j = min(4, int((i + U(.2, .9)) / n * 5))
            a = (1 if i % 2 else -1) * U(.50, 1.0)
            d = turn(unit(path[j + 1] - path[j]), [0, 0, 1], a) + [0, -droop * .5, U(-.4, .4)]
            tw = bow(path[j], d, reach * U(.30, .50), (0, -droop, 0))
            tw = tw[np.abs(tw[:, 0] - .5) < half(tw[:, 1]) + .02]
            if len(tw) > 2:
                add(tw, r, .08)
                if k > 1 and len(tw) == 6:
                    fork(tw, r * .6, k - 1)
    for i in range(stems):
        off = i - (stems - 1) / 2
        x0 = .5 + off * wide
        lean = off * .30 / max(1, stems - 1) * 2 + U(-.05, .05)
        stem = bow([x0, .004, U(-.03, .03)], [math.sin(lean), math.cos(lean), 0], tall * (.90 - .10 * abs(off)), (U(-.08, .08), 0, 0), 9)
        add(stem, .009, .15)
        n = twigs_ if stems == 1 else max(4, twigs_ // 2)
        for k in range(n):
            t = (k + U(.15, .85)) / n * .93 + .03
            p = stem[0] + (stem[-1] - stem[0]) * t
            side = 1 if (k + i) % 2 else -1
            a = side * U(.55, 1.05) * (1.15 - .6 * t)
            d = np.array([math.sin(a), math.cos(a) - droop * .4, U(-.25, .25)])
            L = min(1.2 * half(p[1] + .12) / max(.35, abs(d[0])), (tall - p[1]) / max(.25, d[1])) * U(.72, 1.0)
            tw = bow(p, d, L, (0, .12 - droop, 0))
            add(tw, .0055, .12)
            fork(tw, .0035, 2)
    P, D = np.concatenate(P), np.concatenate(D)
    side = np.where(R.random(len(P)) < .5, 1., -1.)[:, None] * np.stack([D[:, 1], -D[:, 0], U(-.6, .6, len(P))], 1)
    # many tries, thinned out where the square is crowded
    grid, keep = {}, []
    for k in R.permutation(len(P)):
        g = (int(P[k, 0] / (leaf * .50)), int(P[k, 1] / (leaf * .50)))
        if grid.get(g, 0) < 2 and len(keep) < count:
            grid[g] = grid.get(g, 0) + 1
            keep.append(k)
    keep = np.array(keep)
    P, D = P[keep] + side[keep] * leaf * .12, unit(D[keep] * .6 + side[keep])
    P[:, 2] += U(-.05, .07, len(P))
    hang(s, shape, (P, D), leaf, colours, face, .20 + droop)
    return fit(s)


def fit(s, x=.495, y=.985):
    """Pulls the drawing inside its square, so nothing is cut at the border."""
    P = np.concatenate(s.P)
    kx = min(1, x / np.abs(P[:, 0] - .5).max())
    ky = min(1, y / P[:, 1].max())
    for p in s.P:
        p[:, 0] = .5 + (p[:, 0] - .5) * kx
        p[:, 1] = np.maximum(p[:, 1] * ky, .002)
    return s


# --- conifers
SPRUCE, SPRUCE_NEW = [.040, .082, .034], [.082, .140, .046]


def spray():
    """A spruce branch from above."""
    s = Soup()
    axis = bow([.5, .005, 0], [.02, 1, 0], .965, (.03, 0, 0), 9)
    s.tube(axis, .011, .003, BARK)
    needles(s, axis[3:], .022, SPRUCE, SPRUCE_NEW)
    for i in range(38):
        t = (i + U(.2, .8)) / 38
        if U() < .08:
            continue
        side = 1 if i % 2 else -1
        L = (.52 * (1 - t)**.75 + .05) * U(.72, 1.08) * min(1, .42 + t * 3.4)
        a = U(.70, .95) * side
        p = axis[int(t * 8)] + (axis[min(8, int(t * 8) + 1)] - axis[int(t * 8)]) * (t * 8 % 1)
        path = bow(p, [math.sin(a), math.cos(a), U(-.08, .08)], L, (0, .16, U(-.10, .02)))
        s.tube(path, .0045, .0015, BARK, 4)
        needles(s, path, .022, SPRUCE, SPRUCE_NEW, wide=1.5)
        n = int(L / .028)
        for k in range(n):
            u = (k + .6) / n
            q = path[0] + (path[-1] - path[0]) * u + np.array([0, .16, 0]) * L * (u * u - u)
            l = (.115 * (1 - u) + .025) * U(.6, 1.15) * min(1, L * 4)
            b = a + (1 if k % 2 else -1) * U(.55, .85)
            needles(s, bow(q, [math.sin(b), math.cos(b), U(-.3, .2)], l, (0, .1, 0), 4), .020, SPRUCE, SPRUCE_NEW, .0048, wide=1.5)
    return fit(s)


def curtain():
    """The same branch from the side: it runs up the left edge, its twigs hang down to the right."""
    s = Soup()
    axis = bow([.045, .005, 0], [.03, 1, 0], .97, (.02, 0, 0), 9)
    s.tube(axis, .012, .003, BARK)
    for i in range(46):
        t = (i + U(.1, .9)) / 46
        L = (.30 + .60 * R.random()**1.3) * (math.sin(math.pi * min(1, .10 + t * .86))**.7) * .95
        p = np.array([.045 + .03 * t, .005 + .965 * t, U(-.03, .03)])
        path = bow(p, [1, U(.02, .30), U(-.12, .12)], L, (0, U(-.05, .10), 0))
        s.tube(path, .0035, .0013, BARK, 4)
        needles(s, path, .022, SPRUCE, SPRUCE_NEW, wide=1.5)
        n = int(L / .042)
        for k in range(n):
            u = (k + .5) / n
            q = path[0] + (path[-1] - path[0]) * u
            b = (1 if k % 2 else -1) * U(.35, .75)
            needles(s, bow(q, [math.cos(b), math.sin(b), U(-.3, .3)], (.09 * (1 - u) + .025) * U(.6, 1.2), (.1, 0, 0), 4), .020, SPRUCE,
                SPRUCE_NEW, .0048, wide=1.5)
    P = np.concatenate(s.P)
    k = min(1, .985 / P[:, 0].max())
    for p in s.P:
        p[:, 0] = np.maximum(p[:, 0] * k, .004)
        p[:, 1] = np.clip(p[:, 1], .004, .992)
    return s


def larch():
    s = Soup()
    axis = bow([.5, .005, 0], [0, 1, 0], .97, (.05, 0, 0), 9)
    s.tube(axis, .009, .002, BARK)
    twigs = [axis[1:]]
    for i in range(30):
        t = (i + U(.2, .8)) / 30
        side = 1 if i % 2 else -1
        L = (.46 * (1 - t)**.6 + .06) * U(.55, 1.1) * min(1, .5 + t * 3)
        p = axis[0] + (axis[-1] - axis[0]) * t
        a = U(.7, 1.15) * side
        path = bow(p, [math.sin(a), math.cos(a), U(-.2, .2)], L, (0, U(-.35, .05), 0))
        s.tube(path, .0032, .0010, BARK * 1.2, 4)
        twigs.append(path)
        for k in range(int(L / .09)):
            q = path[1 + k % 4]
            b = a + (1 if k % 2 else -1) * U(.4, .9)
            tw = bow(q, [math.sin(b), math.cos(b), U(-.3, .3)], L * U(.2, .42), (0, -.25, 0))
            s.tube(tw, .0020, .0008, BARK * 1.2, 3)
            twigs.append(tw)
    for path in twigs:
        P, D, t = along(path, .017)
        n = 15
        P, D = np.repeat(P, n, 0), np.repeat(D, n, 0)
        d = unit(R.normal(size=(len(P), 3))) + D * .35
        s.leaves(NEEDLE, P, d, [0, 0, 1.], .026 * U(.7, 1.2, len(P)),
            pick([[.115, .175, .050], [.150, .200, .058], [.095, .150, .046]], len(P)), .85)
    return fit(s)


def pine(colours=((.055, .105, .045), (.070, .125, .050), (.090, .135, .052)), L=.085, tufts=62, low=.0):
    """Long needles in brushes at the ends of the twigs."""
    s = Soup()
    ends = []
    for i in range(tufts):
        a = U(-1, 1)
        y = U(.20 + low, .92)
        half = .40 * math.sin(math.pi * min(.96, .16 + .72 * y))**.6
        p = np.array([.5 + a * half, y, U(-.10, .10)])
        root = np.array([.5 + a * .04, max(.01, y - U(.25, .55)), 0])
        path = np.stack([root + (p - root) * t + np.array([0, -.06 * math.sin(math.pi * t), 0]) for t in np.linspace(0, 1, 6)])
        s.tube(path, .0065, .0030, BARK * 1.1, 4)
        ends.append((p, unit(p - root + [0, .10, .05])))
    for p, d in ends:
        n = 130
        e = unit(R.normal(size=(n, 3)) * [1, 1, .8]) + d * U(.6, 1.5, (n, 1))
        s.leaves(NEEDLE, p - d * U(0, .055, (n, 1)), e, [0, 0, 1.], L * U(.7, 1.1, n), tone(colours[R.integers(0, len(colours))], n, .25),
            .42)
    return fit(s)


def cypress():
    s = Soup()
    for i in range(150):
        x, y = U(-.42, .42), U(-.02, .80)
        half = .43 * math.sin(math.pi * min(.97, .22 + .66 * y))**.55
        if abs(x) > half:
            continue
        a = x * .55 + U(-.18, .18)
        L = U(.14, .26)
        path = bow([.5 + x, max(.004, y), U(-.10, .10)], [math.sin(a), math.cos(a), U(-.1, .25)], L, (-x * .3, 0, 0))
        c = [[.042, .080, .036], [.052, .096, .040], [.068, .116, .044]][R.integers(0, 3)]
        needles(s, path, .016, c, np.array(c) * 1.35, .0035, 5, 1.5, 2.2)
        for k in range(9):
            q = path[0] + (path[-1] - path[0]) * (k + .5) / 9
            b = a + (1 if k % 2 else -1) * U(.30, .55)
            needles(s, bow(q, [math.sin(b), math.cos(b), U(-.2, .3)], L * U(.22, .45), (-x * .2, .1, 0), 4), .014, c, np.array(c) * 1.4, .004,
                5, 1.5, 2.2)
    return fit(s)


# --- broad leaves
GREENS = {
    'plane': [[.100, .160, .040], [.082, .138, .036], [.125, .178, .046], [.150, .170, .050]],
    'lime': [[.070, .132, .036], [.056, .112, .032], [.092, .152, .042]],
    'poplar': [[.078, .138, .044], [.100, .160, .054], [.066, .120, .040]],
    'birch': [[.105, .170, .044], [.130, .190, .050], [.088, .150, .042]],
    'maple': [[.40, .185, .026], [.45, .240, .032], [.37, .140, .022], [.46, .290, .040], [.33, .200, .034]],
    'almond': [[.070, .140, .034], [.090, .165, .040], [.055, .115, .030]],
}


def almond():
    """Big leaves in flat rosettes, one floor above another; a few turn red before they fall."""
    s = Soup()
    root = np.array([.5, .005, 0])
    for i in range(19):
        x, y = U(-.36, .36), U(.14, .86)
        if abs(x) > .40 * math.sin(math.pi * (.14 + .74 * y)):
            continue
        q = np.array([.5 + x, y, U(-.12, .12)])
        s.tube(np.stack([root + (q - root) * t + np.array([x * .3, -.10, 0]) * t * (1 - t) for t in np.linspace(0, 1, 6)]), .007, .003, BARK,
            4)
        n = 12
        b = np.arange(n) / n * TAU + U(0, 1)
        d = np.stack([np.cos(b), np.sin(b) * .62 + U(-.05, .25, n), np.sin(b) * .55], 1)
        c = pick(GREENS['almond'], n, .22)
        old = R.random(n) < .05
        c[old] = tone([.26, .060, .020], old.sum(), .2)
        s.leaves(SPOON, np.repeat(q[None], n, 0) + d * .010, d, [0, .55, 1.], U(.13, .19, n), c, 1.15)
    return fit(s)


def twigs():
    """Bare twigs: seen through the crown and on the dead lower part of a spruce."""
    s = Soup()

    def grow(p, d, L, r, k):
        path = bow(p, d, L, (U(-.2, .2), U(-.12, .12), 0), 7)
        s.tube(path, r, r * .45, BARK * U(.9, 1.5), 4)
        if k:
            for i in range(5):
                u = (i + U(.3, .9)) / 5
                a = (1 if i % 2 else -1) * U(.45, .95)
                grow(path[min(5, int(u * 6))], turn(unit(path[-1] - path[0]), [0, 0, 1], a) + [0, 0, U(-.3, .3)], L * U(.35, .6), r * .55,
                    k - 1)
    grow(np.array([.5, .005, 0]), np.array([0, 1, 0]), .93, .010, 3)
    return fit(s)


def rose():
    """A low evergreen shrub in bloom."""
    s = foliage(SMALL, [[.055, .098, .036], [.070, .118, .040], [.045, .082, .032]], .062, 760, .48, 5, 0, .90, wide=.11)
    for i in range(34):
        x, y = U(.10, .90), U(.38, .90)
        if abs(x - .5) > .45 * math.sin(math.pi * (.10 + .80 * y)):
            continue
        n = 26
        b = U(0, TAU, n)
        P = np.stack([x + np.cos(b) * U(0, .026, n), y + np.sin(b) * U(0, .022, n), .09 + U(0, .02, n)], 1)
        s.leaves(SMALL, P, np.stack([np.cos(b), np.sin(b), U(.2, .8, n)], 1), [0, 0, 1.], U(.016, .026, n), tone([.50, .060, .150], n, .28),
            1.2)
    return fit(s)


def meadow():
    """Fresh grass of several widths, some of it already dry."""
    s = Soup()
    blades(s, 430, .20, (.30, .92), [[.080, .150, .034], [.105, .170, .042], [.130, .185, .050], [.24, .21, .095]], .0052)
    n = 40
    heads(s, [.5 + v for v in R.normal(0, .15, n)], U(.72, .97, n), [.30, .26, .13])
    return fit(s)


def blades(s, n, wide, tall, colours, w, lean=.9, wild=.34):
    x = np.clip(R.normal(0, wide, n), -.44, .44)
    h = U(*tall, n) * (1 - np.abs(x) * .9)
    a = x * lean + U(-wild, wild, n)
    P = np.stack([.5 + x, np.zeros(n), U(-.10, .10, n)], 1)
    D = np.stack([np.sin(a), np.cos(a), U(-.18, .18, n)], 1)
    c = pick(colours, n, .28)
    for k in range(4):
        q = np.arange(n) % 4 == k
        shape = strip_leaf(lambda t: .5 * (1 - t**2.2) + .05, 6, .3, [-.30, .12, .34, .60][k], 2.)
        V, F, shade = shape
        shade = shade * mix(.62, 1.22, V[:, 1:2])
        s.leaves((V * [w * 2 / .6, 1, 1, 1], F, shade), P[q], D[q], [0, 0, 1.], h[q], c[q])


def heads(s, X, Y, c):
    """Stalks with a loose head of seeds."""
    for x, y in zip(X, Y):
        a = (x - .5) * .8 + U(-.15, .15)
        path = bow([x - math.sin(a) * y * .35, 0, U(-.05, .08)], [math.sin(a), math.cos(a), 0], y, (U(-.12, .12), 0, 0), 7)
        s.tube(path, .0022, .0012, np.array([.20, .19, .085]), 3)
        P, D, _ = along(path[4:], .0045)
        n = len(P)
        s.leaves(SMALL, P, D + np.stack([U(-.6, .6, n), U(-.1, .4, n), U(-.5, .5, n)], 1), [0, 0, 1.], U(.020, .032, n), tone(c, n, .25), .55)


def tall():
    s = Soup()
    blades(s, 270, .19, (.35, .92), [[.150, .175, .055], [.23, .205, .090], [.30, .245, .120], [.100, .140, .042]], .0042, .8, .26)
    n = 62
    heads(s, .5 + np.clip(R.normal(0, .18, n), -.40, .40), U(.62, .98, n), [.36, .285, .150])
    return fit(s)


def straw():
    """Dry bunch grass of the desert."""
    s = Soup()
    blades(s, 420, .13, (.32, .95), [[.40, .315, .165], [.50, .405, .225], [.33, .255, .130], [.24, .215, .100]], .0036, 1.7, .42)
    n = 26
    heads(s, .5 + np.clip(R.normal(0, .15, n), -.36, .36), U(.70, .97, n), [.46, .36, .20])
    return fit(s)


def fern():
    s = Soup()
    for i in range(11):
        a = (i / 10 - .5) * 2.5 + U(-.12, .12)
        L = U(.70, .95) * (1 - abs(a) * .20)
        t = np.linspace(0, 1, 30)
        b = a * (1 + .60 * t)
        z = i % 3 * .03 + U(0, .02)
        path = np.stack([.5 + np.sin(b) * L * t * .92, np.cos(b * .92) * L * t * (1 - .16 * abs(a) * t), z + .07 * np.sin(t * 3)], 1)
        s.tube(path, .0042, .0010, np.array([.13, .15, .05]), 4)
        c = pick([[.078, .150, .036], [.095, .172, .042], [.064, .128, .034]], 1, .15)[0]
        for k in range(3, 30):
            d = unit(path[min(29, k + 1)] - path[k - 1])
            nrm = np.array([-d[1], d[0], 0])
            u = k / 29
            wide = .155 * math.sin(math.pi * min(1, .20 + u * .78))**.9 * (1 - u * .2)
            for side in (-1, 1):
                e = unit(nrm * side + d * .45)
                m = max(4, int(wide / .0085))
                v = (np.arange(m) + .5) / m
                P = path[k] + e * (wide * v)[:, None]
                q = np.stack([-e[1], e[0], 0 * e[0]])
                for f in (-1, 1):
                    s.leaves(SMALL, P, q * f + e * .55, [0, 0, 1.], .024 * (1 - v * .72), c * U(.8, 1.2, (m, 1)) * mix(1, 1.25, u), .75)
    return fit(s)


def bloom(s, P, r, petals, c, core, width=1.):
    """Open flowers turned to the viewer."""
    for q in P:
        k = U(.8, 1.15)
        b = np.arange(petals) / petals * TAU + U(0, 1)
        t = np.array([U(-.35, .35), U(-.1, .5), 1.])
        d = np.stack([np.cos(b), np.sin(b), -(np.cos(b) * t[0] + np.sin(b) * t[1])], 1)
        s.leaves(SMALL, q + d * r * .15, d, t, r * k, tone(c, petals, .10, .04), width)
        s.leaves(SMALL, q + d * 0 + [0, 0, .006], d, t, r * .42 * k, tone(core, petals, .12), 1.4)


def daisy():
    s = Soup()
    blades(s, 260, .21, (.26, .70), [[.090, .160, .038], [.115, .178, .046], [.075, .138, .036]], .0050)
    for c, core, petals, r, n, w in [((.72, .70, .64), (.62, .40, .03), 13, .036, 15, .7),
            ((.66, .47, .02), (.52, .30, .02), 6, .026, 14, 1.4), ((.62, .13, .10), (.10, .05, .03), 5, .034, 4, 1.7)]:
        P = stalks(s, n, .40, (.42, .93))
        bloom(s, P, r, petals, c, core, w)
    return fit(s)


def stalks(s, n, wide, tall):
    x = U(-wide, wide, n)
    h = U(*tall, n) * (1 - np.abs(x) * .5)
    out = []
    for i in range(n):
        path = bow([.5 + x[i] * .7, 0, U(-.03, .06)], [x[i] * .55 + U(-.12, .12), 1, 0], h[i], (U(-.1, .1), 0, 0))
        s.tube(path, .0028, .0017, np.array([.10, .150, .045]), 4)
        q, d, _ = along(path, .11)
        s.leaves(OVAL, q, d + np.stack([U(-1, 1, len(q)), U(0, .5, len(q)), U(0, .5, len(q))], 1), [0, 0, 1.], .075,
            tone([.085, .150, .040], len(q)), .45)
        out.append(path[-1])
    return np.array(out)


def lupin():
    """Tall spikes and bells in blue and violet."""
    s = Soup()
    blades(s, 210, .20, (.24, .62), [[.082, .150, .040], [.105, .168, .046], [.070, .128, .036]], .0052)
    colours = [(.16, .11, .50), (.30, .10, .46), (.52, .15, .34), (.20, .26, .62)]
    for q in stalks(s, 17, .38, (.55, .95)):
        c = colours[R.integers(0, 4)]
        n = 70
        t = U(0, 1, n)**.8
        b = U(0, TAU, n)
        r = .030 * (1 - t * .78)
        P = np.stack([q[0] + np.cos(b) * r, q[1] - .26 * (1 - t) + .02, q[2] + .02 + np.sin(b) * r], 1)
        s.leaves(SMALL, P, np.stack([np.cos(b), .35 + 0 * b, np.sin(b) + .3], 1), [0, 0, 1.], .021 * (1.1 - t * .5),
            tone(c, n, .25) * mix(1, 1.4, t[:, None]), 1.5)
    return fit(s)


def sage():
    """Grey-green desert brush on woody stems."""
    s = Soup()
    P, D = [], []
    for i in range(46):
        a = U(-1.25, 1.25)
        L = U(.42, .92) * (1 - abs(a) * .26)
        path = bow([.5 + a * .05, 0, U(-.05, .05)], [math.sin(a), math.cos(a) * .9 + .1, U(-.25, .25)], L, (0, .10, 0), 8)
        s.tube(path, .0062, .0014, np.array([.21, .17, .125]), 4)
        for k in range(8):
            q = path[2 + k % 6]
            b = a + U(-.8, .8)
            tw = bow(q, [math.sin(b), math.cos(b), U(-.4, .4)], L * U(.10, .26), (0, .2, 0), 5)
            s.tube(tw, .0022, .0010, np.array([.25, .21, .155]), 3)
            p, d, _ = along(tw, .0085)
            P.append(p)
            D.append(d)
        p, d, t = along(path, .010)
        P.append(p[t > .45])
        D.append(d[t > .45])
    P, D = np.repeat(np.concatenate(P), 2, 0), np.repeat(np.concatenate(D), 2, 0)
    n = len(P)
    s.leaves(SMALL, P, D + R.normal(size=(n, 3)) * .65, [0, .2, 1.], U(.022, .036, n),
        pick([[.215, .245, .155], [.27, .29, .19], [.17, .20, .12]], n, .25), .55)
    return fit(s)


def tumble():
    """A dead bush rolled into a ball by the wind."""
    s = Soup()
    for i in range(150):
        a = U(0, TAU)
        r = U(.18, .46)
        t = np.linspace(0, U(1.2, 2.6), 9)
        e, f = unit(R.normal(size=3)), unit(R.normal(size=3))
        path = np.array([.5, .49, 0]) + r * (np.cos(a + t)[:, None] * e + np.sin(a + t)[:, None] * f) * U(.85, 1.05)
        c = np.array([.42, .32, .20]) * U(.6, 1.2)
        s.tube(path, .0040, .0014, c, 3)
        for k in range(5):
            q = path[1 + k]
            s.tube(bow(q, unit(q - [.5, .49, 0]) + R.normal(size=3) * .7, U(.04, .11), (0, 0, 0), 4), .0020, .0008, c * U(.9, 1.3), 3)
    return fit(s)


PICTURES = {
    'spray': spray, 'curtain': curtain, 'larch': larch, 'pine': pine, 'cypress': cypress,
    'plane': lambda: foliage(PLANE, GREENS['plane'], .118, 260),
    'lime': lambda: foliage(HEART, GREENS['lime'], .076, 560),
    'poplar': lambda: foliage(DELTA, GREENS['poplar'], .062, 700, .44),
    'birch': lambda: foliage(DELTA, GREENS['birch'], .046, 950, .47, 1, .28, bark=BARK * 1.3, twigs_=11),
    'maple': lambda: foliage(MAPLE, GREENS['maple'], .104, 300),
    'almond': almond, 'twigs': twigs,
    'hazel': lambda: foliage(OVAL, [[.080, .140, .038], [.100, .162, .044], [.064, .115, .034]], .078, 620, .48, 5, 0, .94, wide=.11),
    'rose': rose, 'dwarf': lambda: pine(((.042, .086, .036), (.055, .102, .040), (.075, .125, .046)), .056, 105, -.16),
    'meadow': meadow, 'tall': tall, 'straw': straw, 'fern': fern, 'daisy': daisy, 'lupin': lupin, 'sage': sage, 'tumble': tumble,
}


# --- half fronds: the rib runs along the lower edge from left to right, two units long and half a unit high
def frond(kind):
    s = Soup()
    n, L, w, a0, a1, colours, rib = {
        'coconut': (68, .60, .0112, 1.22, .55, [[.090, .160, .036], [.112, .180, .044], [.150, .190, .055]], (.24, .24, .09)),
        'royal': (100, .55, .0084, 1.30, .60, [[.068, .135, .036], [.085, .155, .040], [.100, .170, .046]], (.17, .20, .08)),
        'date': (78, .56, .0070, .95, .42, [[.110, .150, .078], [.135, .172, .090], [.090, .128, .066]], (.26, .24, .13)),
        'dead': (80, .50, .0120, 1.5, .70, [[.27, .175, .090], [.34, .230, .125], [.20, .130, .070]], (.24, .17, .10)),
    }[kind]
    first = {'coconut': .10, 'royal': .07, 'date': .16, 'dead': .12}[kind]
    path = np.array([[.004, .022, 0], [.7, .020, 0], [1.4, .016, 0], [1.985, .012, 0]])
    s.tube(path, .021, .003, np.array(rib), 6)
    t = first + (1 - first) * (np.arange(n) + U(.2, .8, n)) / n
    if kind == 'dead':
        t = t[R.random(n) < .72]
    n = len(t)
    long = L * np.sin(math.pi * np.clip(.18 + .80 * t, 0, 1))**.75 * U(.82, 1.06, n) + .03
    a = a0 + (a1 - a0) * t + U(-.15, .15, n) * (1.5 if kind == 'dead' else 1)
    if kind == 'royal':
        a += np.where(np.arange(n) % 3 == 0, -.22, .10)
    P = np.stack([t * 1.97, np.full(n, .018), U(-.02, .02, n)], 1)
    D = np.stack([np.cos(a), np.sin(a), U(-.30, .10, n)], 1)
    c = pick(colours, n, .2) * mix(1.05, .95, t[:, None])
    shape = strip_leaf(lambda v: .5 * min(1, .35 + v * 5) * (1 - v**2.4) + .04, 7, .35, -.22 if kind != 'dead' else .25, 2.)
    V, F, shade = shape
    # the sideways curl makes the leaflets sweep towards the tip of the frond
    V = V.copy()
    V[:, 0] = V[:, 0] * w * 2 / L
    sweep = -.16 if kind != 'date' else -.05
    V[:, 0] -= sweep * V[:, 1]**2
    s.leaves((V, F, shade * mix(1.08, .86, V[:, 1:2])), P, D, [0, 0, 1.], long, c)
    if kind == 'date':
        m = 16
        q = np.stack([np.linspace(.08, .32, m), np.full(m, .02), 0 * np.arange(m)], 1)
        s.leaves(NEEDLE, q, [.6, 1, .1], [0, 0, 1.], .07, tone([.34, .30, .17], m), 1.4)
    A = np.concatenate(s.P)
    k = min(1, .492 / A[:, 1].max())
    for p in s.P:
        p[:, 1] = np.maximum(p[:, 1] * k, .003)
        p[:, 0] = np.clip(p[:, 0], .003, 1.994)
    return s


# --- bark: rows of 512 x 256, row 0 on top, linear light
def bark(kind):
    h, w = 512, 256
    y, x = np.mgrid[0:h, 0:w]
    x, y = x / w, 1 - y / h
    grain = fbm(x * 40, y * 40, octaves=3, seed=5)
    big = fbm(x * 3, y * 3, octaves=4, seed=9)

    def look(height, k=3, deep=1.):
        """What lies lower is darker."""
        return np.clip(1 + (height - blur(height, k)) * 2.2 * deep + (height - blur(height, k * 5)) * 1.2 * deep, .25, 1.5)[..., None]

    if kind == 'scaly':
        wx, wy = x * 13 + fbm(x * 7, y * 7, seed=2) * 2.2, y * 15 + fbm(x * 7, y * 7, seed=3) * 2.2
        f1, f2, who = cells(wx, wy, 4)
        g1, g2, other = cells(wx * 2.1 + 5, wy * 2.1, 6)
        high = smooth(.0, .34, f2 - f1) * (.45 + .55 * who) * .8 + smooth(0, .4, g2 - g1) * .22 + grain * .30
        c = mix(hexa('#5b4e44'), hexa('#8a796a'), (who * .45 + other * .2 + big * .45)[..., None])
        c = mix(c, hexa('#7b8174'), smooth(.60, .82, big)[..., None] * .45)
        return c * look(high, 3, .75)
    if kind == 'plates':
        wx, wy = x * 4.6 + fbm(x * 6, y * 5, seed=12) * 1.5, y * 2.9 + fbm(x * 6, y * 6, seed=13) * 1.7
        f1, f2, who = cells(wx, wy, 14)
        e = smooth(.02, .36, f2 - f1 + (grain - .5) * .16)
        flakes = fbm(x * 15, y * 22, octaves=3, seed=15)
        c = mix(hexa('#7a5945'), hexa('#ab8a70'), (who * .4 + flakes * .7)[..., None])
        return mix(hexa('#40322a'), c, e[..., None]) * look(e * .6 + flakes * .5, 3, .8)
    if kind == 'patches':
        a = fbm(x * 5 + 3, y * 8, octaves=3, seed=21)
        b = fbm(x * 7, y * 11 + 7, octaves=3, seed=22)
        d = fbm(x * 10, y * 14, octaves=3, seed=23)
        c = np.broadcast_to(hexa('#8a866b'), (h, w, 3))
        for v, lim, q in ((a, .54, '#a59c7b'), (b, .57, '#6f6c57'), (d, .60, '#cdc6a6'), (1 - a, .60, '#b6ae8e')):
            k = smooth(lim, lim + .012, v)[..., None]
            rim = np.exp(-((v - lim) / .012)**2)[..., None]
            c = mix(c, hexa(q), k) * (1 - .30 * rim)
        return c * (.86 + .28 * grain[..., None])
    if kind == 'white':
        streak = noise(x * 5, y * 90, seed=31)
        lent = smooth(.74, .86, noise(x * 9 + 3, y * 70, seed=32)) * smooth(.45, .6, noise(x * 4, y * 12, seed=33))
        scar = smooth(.60, .72, fbm(x * 3.5, y * 7, octaves=4, seed=34)) * smooth(.35, .6, noise(x * 2, y * 5, seed=36))
        c = mix(hexa('#c9c4b8'), hexa('#efece4'), streak[..., None])
        c = mix(c, hexa('#c9a88e'), smooth(.6, .8, noise(x * 3, y * 20, seed=35))[..., None] * .35)
        return mix(mix(c, hexa('#5b5148'), lent[..., None] * .8), hexa('#2a2623'), scar[..., None] * .92) * (.90 + .2 * grain[..., None])
    if kind == 'furrowed':
        # Long narrow plates that meet and part again, with fibres on them.
        wx, wy = x * 9.5 + (fbm(x * 5, y * 5, seed=41) - .5) * 2.6, y * 4.2 + (fbm(x * 8, y * 6, seed=42) - .5) * 1.8
        f1, f2, who = cells(wx, wy, 43)
        fibre = fbm(x * 46, y * 9, octaves=4, seed=44)
        e = smooth(.0, .46, f2 - f1 + (fibre - .5) * .22)
        c = mix(hexa('#6b6156'), hexa('#a0968a'), np.clip(who * .5 + fibre * .75 - .12, 0, 1)[..., None])
        c = mix(c, hexa('#7d8468'), smooth(.58, .80, big)[..., None] * .35)
        return mix(hexa('#3b332b'), c, (.12 + .88 * e)[..., None]) * look(e * .7 + fibre * .4, 3, .8)
    if kind == 'rings':
        v = y * 9 + (noise(x * 4, y * 9, seed=51) - .5) * .30
        saw = v % 1
        split = smooth(.80, .95, noise(x * 26, y * 6, seed=52)) * .5
        c = mix(hexa('#6f614f'), hexa('#a39480'), smooth(0, .35, saw)[..., None])
        return c * (.80 + .35 * grain[..., None]) * (1 - split[..., None]) * (1 - .45 * np.exp(-(saw / .07)**2))[..., None] * mix(.85, 1.1,
            big[..., None])
    if kind == 'smooth':
        v = (y * 7 + (noise(x * 3, y * 4, seed=61) - .5) * .12) % 1
        c = mix(hexa('#a8a394'), hexa('#c6c1b3'), big[..., None])
        c = mix(c, hexa('#7f7d6c'), smooth(.60, .85, fbm(x * 6, y * 3, seed=62))[..., None] * .55)
        return c * (1 - .20 * np.exp(-((v - .5) / .035)**2))[..., None] * (.92 + .16 * grain[..., None])
    # old leaf bases of a date palm: rhombs in slanting rows, each a sawn-off stalk with a pale cut on top
    u, v = x * 4 + y * 9, x * 4 - y * 9
    fu, fv = u % 1, 1 - v % 1
    who = noise(np.floor(u) * 1.37 + 9, np.floor(v) * 1.77, seed=71)
    up, across = (fu + fv) / 2, np.abs(fu - fv)
    fibre = noise(x * 50, y * 16, seed=72)
    cut = smooth(.70, .76, up) * smooth(.40, .30, across)
    c = mix(hexa('#5f4e3a'), hexa('#97805f'), (who * .5 + fibre * .5)[..., None]) * (.45 + .75 * smooth(.10, .70, up))[..., None]
    c = mix(c, hexa('#b9a37c'), cut[..., None] * .8)
    gap = smooth(.0, .16, np.minimum(np.minimum(fu, fv), np.minimum(1 - fu, 1 - fv)) + (grain - .5) * .05)
    return c * (.28 + .72 * gap)[..., None]


def odd(kind):
    n = 256
    y, x = np.mgrid[0:n, 0:n]
    x, y = x / n, 1 - y / n
    grain = fbm(x * 30, y * 30, octaves=3, seed=81)
    if kind == 'cactus':
        c = mix(hexa('#56693f'), hexa('#7f9160'), (np.abs(x - .5) * -2 + 1)[..., None]) * (.88 + .25 * grain[..., None])
        v = y * 9 % 1
        dot = np.exp(-(((x - .5) / .055)**2 + ((v - .5) / .20)**2))
        ray = np.zeros((n, n))
        for a in np.arange(7) / 7 * math.pi:
            ax, ay = (x - .5) * 28 / 9, (v - .5) * 1.
            ray = np.maximum(ray, np.exp(-((ax * math.sin(a) - ay * math.cos(a)) / .035)**2) * (np.hypot(ax, ay) < .55))
        return mix(mix(c, hexa('#d8cfae'), ray[..., None] * .55), hexa('#4a4030'), dot[..., None] * .8)
    if kind == 'agave':
        c = mix(hexa('#42594d'), hexa('#748b78'), smooth(.0, .8, y + grain * .2)[..., None])
        c = mix(c, hexa('#9c9668'), smooth(.36, .44, np.abs(x - .5))[..., None])
        return mix(c, hexa('#4a3626'), smooth(.93, .97, y)[..., None]) * (.88 + .24 * noise(x * 40, y * 4, seed=82)[..., None])
    if kind == 'log':
        g = fbm(x * 26, y * 2.2, octaves=4, seed=83)
        c = mix(hexa('#77695a'), hexa('#b3a694'), g[..., None])
        return c * (1 - .6 * smooth(.70, .80, noise(x * 22, y * 1.6, seed=84))[..., None])
    r = np.hypot(x - .5, y - .5) * 2 * (1 + .06 * noise(x * 4, y * 4, seed=85))
    ring = .5 + .5 * np.sin(r * 62 + fbm(x * 5, y * 5, seed=86) * 5)
    c = mix(hexa('#a7845a'), hexa('#d3b48a'), ring[..., None])
    c = mix(c, hexa('#5d4630'), smooth(.88, .96, r)[..., None])
    crack = np.exp(-(((x - .5) * .8 - (y - .5) * .35) / .012)**2) * (r < .8)
    return c * (1 - .6 * crack[..., None])


def make(tmp, out):
    mat = painted('leaf')
    objs = []
    for i, n in enumerate(NAMES):
        if n in PICTURES:
            objs.append(PICTURES[n]().object(n, mat, ((i % COLS) / ROWS, (ROWS - 1 - i // COLS) / ROWS), 1 / ROWS))
    for i, n in enumerate(FRONDS):
        objs.append(frond(n).object(n, mat, (i // 2 * 2 / ROWS, (.5 if i % 2 == 0 else 0) / ROWS), 1 / ROWS))
    studio(W, H, 32, 1.30, 2.4, (-.62, .28, 0), .6)
    sc = bpy.context.scene
    sc.render.filepath = str(tmp / 'leaves-raw.png')
    bpy.ops.render.render(write_still=True)
    A = load_picture(tmp / 'leaves-raw.png')
    A = bleed(np.concatenate([linear(A[..., :3]), A[..., 3:]], -1))

    def put(name, c):
        u0, _, _, v1 = cell(name)
        x, y = round(u0 * W) - PAD, round((1 - v1) * H) - PAD
        h, w = c.shape[:2]
        A[y:y + h, x:x + w, :3] = np.clip(c, 0, 1)
        A[y:y + h, x:x + w, 3] = 1
    for n in BARKS:
        put(n, bark(n))
    for n in ODDS:
        put(n, odd(n))
    A[..., :3] = srgb(A[..., :3])
    save_picture(out, A, 88)
    for o in objs:
        bpy.data.objects.remove(o)
    return A
