"""What people and animals left beside the wild roads: chalets, barns, fences, cows, hay, a cable car, poles, a filling station, sails.

make() writes models/life.webp, a picture of 8 x 4 cells of building stuff, and models/life.glb, whose models are made of it.
Corner colours are a tint times the daylight that reaches the corner.
"""
import math

import numpy as np

from nature_kit import (TAU, Mesh, cells, fbm, grid_faces, hexa, light_in, mix, noise, normals_of, save_picture, smooth, sphere_dirs, srgb,
    unit,
                        write_glb)

COLS, ROWS, PX, FINE = 8, 4, 256, 512
NAMES = [
    'logs', 'boards', 'shingles', 'stone', 'plaster', 'window', 'door', 'rail',
    'tin', 'cream', 'shop', 'pump', 'home', 'red', 'tank', 'pole',
    'brown', 'pied', 'end', 'hay', 'cabin', 'hull', 'sail', 'wing',
    'steel', 'crate', 'net', 'drill', 'glass', 'tyre', 'grey', 'white',
]
# Metres that a cell covers, across and up. A model repeats the cell as often as it needs.
SPAN = {'window': (2., 1.6), 'door': (1.3, 2.2), 'rail': (3.2, 1.1), 'shop': (5., 2.7), 'pump': (.8, 1.7), 'home': (4.2, 2.3),
    'red': (3.2, .8), 'cabin': (2.3, 2.2), 'hull': (8., 1.2), 'sail': (4., 10.), 'wing': (1., 1.), 'end': (1.3, 1.3), 'pole': (.5, 4.),
        'brown': (2.6, 1.7), 'pied': (2.6, 1.7), 'tyre': (.8, .8)}
G = np.mgrid[0:FINE, 0:FINE].astype(float)
X, Y = (G[1] + .5) / FINE, (G[0] + .5) / FINE


def C(h):
    return hexa(h)


def paint(colour, v=None, amount=.25):
    return np.ones((FINE, FINE, 1)) * colour * (1 if v is None else (1 + (v[..., None] - .5) * 2 * amount))


def inside(x0, y0, x1, y1, soft=.004):
    """1 inside the rectangle; y counts from the top."""
    return (smooth(x0 - soft, x0 + soft, X) * (1 - smooth(x1 - soft, x1 + soft, X)) * smooth(y0 - soft, y0 + soft, Y)
        * (1 - smooth(y1 - soft, y1 + soft, Y)))[..., None]


def over(A, colour, mask):
    return mix(A, colour, mask)


def planks(n, a, b, seed, upright=False, gap=.05, grain=26):
    u, v = (X, Y) if upright else (Y, X)
    row = np.floor(u * n)
    f = u * n % 1
    tone = noise(row, 0 * row, seed=seed) * .6 + fbm(u * n * 1.7, v * 1.5 + row * 7, octaves=3, seed=seed + 1) * .4
    fibre = fbm(u * n * grain * .35, v * 3 + row * 3.7, octaves=4, seed=seed + 2)
    A = mix(C(a), C(b), np.clip(tone * .75 + fibre * .5 - .12, 0, 1)[..., None])
    edge = smooth(0, gap, f) * smooth(1, 1 - gap, f)
    joint = np.where(np.abs((v + noise(row, 3 + 0 * row, seed=seed)) % 1 - .5) < .002, .35, 1.)
    return A * (.28 + .72 * edge * (.86 + .14 * np.sin(np.pi * f)))[..., None] * joint[..., None]


def rust_on(A, much, seed):
    r = smooth(1 - much, 1.02 - much * .4, fbm(X * 5, Y * 3, octaves=5, seed=seed) * .7 + fbm(X * 40, Y * 5, octaves=3, seed=seed + 1) * .45)
    return mix(A, mix(C('#5a2f1a'), C('#9a5a2c'), fbm(X * 24, Y * 24, octaves=3, seed=seed + 2)[..., None]), r[..., None] * .9)


def logs():
    return planks(11, '#3c2416', '#7a5030', 3, gap=.10)


def boards():
    return planks(17, '#5a4a3b', '#a08a70', 7, upright=True)


def shingles():
    n = 13
    row = np.floor(Y * n)
    f = Y * n % 1
    w = 21
    x = X * w + noise(row, 0 * row, seed=9) * 5
    col = np.floor(x)
    g = x % 1
    tone = noise(col, row, seed=10)
    A = mix(C('#4b443c'), C('#93897a'), (tone * .7 + fbm(X * 90, Y * 8, octaves=3, seed=11) * .3)[..., None])
    A = A * (.45 + .55 * smooth(0, .10, g) * smooth(1, .92, g) * (.55 + .45 * smooth(.0, .35, f)) * (.80 + .3 * smooth(1.02, .9, f)))[...,
        None]
    return mix(A, C('#56622f'), (smooth(.56, .72, fbm(X * 6, Y * 6, octaves=5, seed=12)) * .55)[..., None])


def stone():
    f1, f2, who = cells(X * 7 + fbm(X * 9, Y * 9, seed=13) * .5, Y * 11, 14)
    e = f2 - f1
    A = mix(C('#7d766b'), C('#c0b6a5'), (who * .7 + fbm(X * 30, Y * 30, seed=15) * .4)[..., None])
    return mix(C('#a59c8c'), A, smooth(.05, .14, e)[..., None]) * (.62 + .38 * smooth(.0, .3, e))[..., None]


def plaster():
    s = fbm(X * 5, Y * 4, octaves=5, seed=16)
    A = mix(C('#cfc4ae'), C('#ece4d3'), s[..., None])
    return A * (1 - .30 * smooth(.70, 1., Y + (s - .5) * .3))[..., None]


def pane(A, x0, y0, x1, y1, glow=.35, seed=0, frame='#efe9dc'):
    """A window: frame, dark glass that mirrors the sky in its upper part, a warm lamp behind."""
    A = over(A, C(frame), inside(x0 - .018, y0 - .022, x1 + .018, y1 + .022))
    t = np.clip((Y - y0) / (y1 - y0), 0, 1)[..., None]
    glass = mix(C('#8fa3b2') * .55, C('#141619'), smooth(.0, .8, t + (fbm(X * 6, Y * 3, seed=20 + seed)[..., None] - .5) * .8))
    lamp = np.exp(-(((X - (x0 + x1) / 2) / .10)**2 + ((Y - y0 * .4 - y1 * .6) / .14)**2))[..., None]
    glass = glass + C('#ffb45a') * lamp * glow
    return over(A, glass, inside(x0, y0, x1, y1))


def window():
    A = logs()
    A = pane(A, .33, .16, .67, .74, .5)
    for x in (.495,):
        A = over(A, C('#efe9dc'), inside(x, .16, x + .012, .74))
    A = over(A, C('#efe9dc'), inside(.33, .42, .67, .445))
    slat = .72 + .28 * smooth(.2, .5, Y * 30 % 1)
    for x in (.10, .69):
        A = over(A, C('#7c2f22') * slat[..., None], inside(x, .13, x + .21, .77))
        A = over(A, C('#5e2118'), inside(x, .43, x + .21, .46))
    A = over(A, C('#5a3a22'), inside(.27, .80, .73, .90))
    leaf = fbm(X * 34, Y * 34, octaves=2, seed=22)
    bush = np.exp(-((Y - .79) / .055)**2) * inside(.26, .6, .74, .92)[..., 0]
    A = over(A, mix(C('#2f5a20'), C('#4d7a2a'), leaf[..., None]), smooth(.42, .55, bush * (.6 + leaf))[..., None])
    return over(A, C('#d23a3f'), (smooth(.60, .66, noise(X * 60, Y * 48, seed=23)) * smooth(.35, .6, bush))[..., None])


def door():
    A = planks(7, '#4a2d1a', '#80522f', 25, upright=True)
    A = over(A, C('#2e1c10'), 1 - inside(.05, .04, .95, 1.1))
    A = pane(A, .34, .14, .66, .36, .6, 1, '#3a2415')
    return over(A, C('#c9b06a'), inside(.82, .52, .87, .58))


def rail():
    A = paint(C('#20150d'))
    p = planks(15, '#5d3a22', '#8c5c36', 27, upright=True, gap=.13)
    f = X * 15 % 1
    hole = np.hypot((f - .5) * .9, (Y - .5) * 3.4) < .33
    A = np.where(hole[..., None], A, p)
    A = over(A, C('#6b4427'), inside(0, 0, 1, .10) + inside(0, .88, 1, 1))
    leaf = fbm(X * 50, Y * 17, octaves=2, seed=28)
    bush = np.exp(-((Y - .10) / .13)**2) * (.65 + leaf * .8) * smooth(.42, .5, noise(X * 3, 0 * X, seed=29) * .5 + .4)
    A = over(A, mix(C('#2c541d'), C('#5b8a31'), leaf[..., None]), smooth(.55, .7, bush)[..., None])
    return over(A, mix(C('#c92f3a'), C('#f2d6dc'), (noise(X * 9, 0 * X, seed=30) > .6)[..., None]),
        (smooth(.58, .64, noise(X * 88, Y * 30, seed=31)) * smooth(.55, .7, bush))[..., None])


def tin():
    w = .5 + .5 * np.cos(X * 26 * TAU)
    A = mix(C('#6d6a66'), C('#a8a49c'), w[..., None])
    A = A * (1 - .4 * (np.abs(Y * 3 % 1 - .02) < .012))[..., None]
    return rust_on(A, .52, 33)


def cream():
    A = paint(C('#dcd3bc'), fbm(X * 4, Y * 4, seed=36), .10)
    A = A * (1 - .30 * smooth(.012, .0, np.abs(X * 2.6 % 1 - .5)))[..., None]
    A = over(A, C('#7f9a94') * 1.0, inside(-1, .60, 2, .74))
    A = over(A, C('#b9b9b4'), inside(-1, .585, 2, .60) + inside(-1, .74, 2, .755))
    return rust_on(A, .30, 37)


def shop():
    A = paint(C('#c9bda3'), fbm(X * 4, Y * 6, seed=40), .12)
    A = over(A, C('#8f3324'), inside(-1, -1, 2, .13))
    A = over(A, C('#d8cdb2'), inside(-1, .13, 2, .15))
    A = over(A, C('#6f6a60'), inside(-1, .86, 2, 2))
    for x, w in ((.04, .26), (.33, .26)):
        A = pane(A, x, .28, x + w, .80, .8, int(x * 50), '#4b4a46')
        for k in range(5):
            A = over(A, C(('#a4482f', '#d8c06a', '#3f6e74', '#c9c2b0', '#7a8a4a')[k]) * .5,
                inside(x + .02 + k * .045, .62 + .03 * (k % 2), x + .055 + k * .045, .78))
    A = pane(A, .66, .24, .80, .84, .5, 7, '#7a2c1f')
    A = over(A, C('#b9b6ae'), inside(.84, .46, .97, .86))
    A = over(A, C('#40606a'), inside(.855, .52, .955, .66))
    return rust_on(A, .16, 41)


def pump():
    A = paint(C('#a83a2a'), fbm(X * 3, Y * 5, seed=43), .16)
    A = over(A, C('#d9d2c0'), inside(.12, .08, .88, .42))
    A = over(A, C('#17191b'), inside(.20, .13, .80, .24) + inside(.20, .28, .80, .37))
    for k in range(6):
        A = over(A, C('#e8e0c8'), inside(.24 + k * .09, .155, .29 + k * .09, .215))
    A = over(A, C('#2b2b2b'), inside(.80, .46, .93, .60) + inside(.84, .55, .88, .97))
    A = over(A, C('#d9d2c0'), inside(.12, .52, .72, .60))
    return rust_on(A, .28, 44)


def home():
    A = cream()
    for x in (.07, .62):
        A = pane(A, x, .20, x + .27, .50, .35, int(x * 30), '#a9a9a3')
        A = over(A, C('#b98d62') * .8, inside(x + .01, .21, x + .06, .49) + inside(x + .21, .21, x + .26, .49))
    A = over(A, C('#c3bba6'), inside(.40, .12, .56, .97))
    A = over(A, C('#77736a'), inside(.395, .11, .40, .97) + inside(.56, .11, .565, .97))
    A = pane(A, .435, .19, .525, .40, .2, 9, '#a9a9a3')
    return rust_on(A, .22, 47)


def red():
    A = paint(C('#a33524'), fbm(X * 6, Y * 2, seed=50), .2)
    A = over(A, C('#e3d9c2'), inside(-1, .30, 2, .42))
    return rust_on(A, .30, 51)


def tank():
    A = paint(C('#8f8a80'), fbm(X * 5, Y * 5, seed=53), .16)
    seam = np.minimum(np.abs(X * 3 % 1 - .5), np.abs(Y * 3 % 1 - .5) * 1.)
    A = A * (.72 + .28 * smooth(.0, .02, seam))[..., None]
    rivet = np.hypot((X * 48 % 1 - .5), (np.abs(Y * 3 % 1 - .5) * 16 - .7)) < .3
    return rust_on(A * np.where(rivet, .7, 1)[..., None], .50, 54)


def pole():
    A = mix(C('#4a3b2d'), C('#94806a'), fbm(X * 22, Y * 3, octaves=4, seed=56)[..., None])
    return A * (1 - .5 * smooth(.62, .7, fbm(X * 9, Y * .9, octaves=3, seed=57)))[..., None]


def brown():
    A = mix(C('#5e3c22'), C('#a0764c'), (fbm(X * 3, Y * 3, octaves=4, seed=60) * .55 + (1 - Y) * .35
        + fbm(X * 60, Y * 20, octaves=2, seed=61) * .15)[..., None])
    A = mix(A, C('#cdb08a'), smooth(.80, 1., Y)[..., None] * .7)
    return mix(A, C('#2c1c12'), smooth(.90, .99, X)[..., None])


def pied():
    p = smooth(.47, .52, fbm(X * 3.2 + 3, Y * 2.6, octaves=4, seed=63))
    A = mix(C('#e6dfd0'), C('#7d3f20'), p[..., None])
    return A * (.85 + .25 * fbm(X * 50, Y * 24, octaves=2, seed=64))[..., None]


def end():
    r = np.hypot(X - .5, Y - .5) * 2
    a = np.arctan2(Y - .5, X - .5) / TAU
    ring = (r * 9 + a + fbm(X * 9, Y * 9, seed=66) * .8) % 1
    A = mix(C('#6f5626'), C('#d6b96c'), (ring * .5 + fbm(X * 70, Y * 70, octaves=2, seed=67) * .6)[..., None])
    return A * (.75 + .25 * smooth(1.02, .9, r))[..., None]


def hay():
    A = mix(C('#80652f'), C('#dcc077'), fbm(X * 70, Y * 16, octaves=3, seed=69)[..., None])
    return A * (.80 + .20 * smooth(.0, .16, np.abs(X * 7 % 1 - .5)))[..., None]


def cabin():
    A = paint(C('#b3261e'), fbm(X * 3, Y * 3, seed=71), .08)
    A = over(A, C('#e9e6df'), inside(-1, .60, 2, .64))
    for x in (.05, .37, .69):
        A = pane(A, x, .12, x + .26, .54, .1, int(x * 40), '#2a2c2f')
    return A


def hull():
    A = paint(C('#e9e7e0'), fbm(X * 4, Y * 4, seed=73), .05)
    A = over(A, C('#23507c'), inside(-1, .12, 2, .26))
    return over(A, C('#7c2a22'), inside(-1, .82, 2, 2))


def sail():
    A = paint(C('#f3efe4'), fbm(X * 3, Y * 5, seed=75), .06)
    A = A * (1 - .10 * (np.abs(Y * 9 % 1 - .5) < .02))[..., None]
    return over(A, C('#d8452e'), inside(-1, .74, 2, .90))


def wing():
    k = np.floor(X * 4)
    A = np.select([(k == i)[..., None] for i in range(4)], [paint(C(c)) for c in ('#e0482c', '#f2c037', '#2f7fb5', '#f0ece2')])
    return A * (.80 + .20 * np.sin(np.pi * (X * 4 % 1)))[..., None]


def steel():
    return paint(C('#8b9094'), fbm(X * 4, Y * 24, octaves=4, seed=77), .14)


def crate():
    return planks(6, '#7a6042', '#b4946a', 79)


def net():
    return paint(C('#7f8284'), fbm(X * 8, Y * 8, seed=81), .2)


def drill():
    return paint(C('#4a4844'), fbm(X * 8, Y * 8, seed=83), .2)


def glass():
    return paint(C('#26323a'), fbm(X * 2, Y * 4, seed=85), .4)


def tyre():
    r = np.hypot(X - .5, Y - .5) * 2
    A = paint(C('#1b1b1c'), fbm(X * 20, Y * 20, seed=87), .3)
    A = over(A, C('#6f6b63'), smooth(.52, .50, r)[..., None])
    return over(A, C('#2a2927'), smooth(.20, .18, r)[..., None])


def grey():
    return paint(C('#9a958a'), fbm(X * 6, Y * 6, octaves=5, seed=89), .22)


def white():
    return paint(C('#e6e2d8'), fbm(X * 6, Y * 6, octaves=4, seed=91), .08)


# --- solid things
def spot(name, u, v):
    """uv of a place in a cell: u, v in 0..1, v up; a rim stays free so that small sizes of the picture do not mix."""
    k = NAMES.index(name)
    return (k % COLS + .02 + .96 * u) / COLS, (ROWS - 1 - k // COLS + .02 + .96 * v) / ROWS


class Thing(Mesh):
    def panel(self, a, b, c, d, cell, tint=(1, 1, 1), stretch=False, both=False):
        """A flat piece: a, b along its foot, c, d above, counter-clockwise from outside. stretch: one cell over all of it."""
        a, b, c, d = (np.asarray(p, float) for p in (a, b, c, d))
        w, h = max(np.linalg.norm(b - a), np.linalg.norm(c - d)), max(np.linalg.norm(d - a), np.linalg.norm(c - b))
        sw, sh = (w, h) if stretch else SPAN.get(cell, (3.2, 3.2))
        x = np.unique(np.concatenate([np.arange(0, w, sw), np.linspace(0, w, max(2, int(w / 1.6) + 1)), [w]]).round(4))
        y = np.unique(np.concatenate([np.arange(0, h, sh), np.linspace(0, h, max(2, int(h / 1.6) + 1)), [h]]).round(4))
        n = np.cross(b - a, d - a)
        at = lambda u, v: (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
        P, U, F = [], [], []
        for y0, y1 in zip(y, y[1:]):
            for x0, x1 in zip(x, x[1:]):
                k = len(P)
                P += [at(x0 / w, y0 / h), at(x1 / w, y0 / h), at(x1 / w, y1 / h), at(x0 / w, y1 / h)]
                i, j = math.floor(x0 / sw + 1e-6), math.floor(y0 / sh + 1e-6)
                U += [spot(cell, min(1, p / sw - i), min(1, q / sh - j)) for p, q in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
                F += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
        self.add(P, n, U, (*tint, 1), F)
        if both:
            self.panel(b, a, d, c, cell, tint, stretch)
        return self

    def box(self, at, size, cell, tint=(1, 1, 1), top=None, yaw=0., foot=False):
        """at: middle of the foot."""
        w, h, l = np.asarray(size, float) / [2, 1, 2]
        c, s = math.cos(yaw), math.sin(yaw)
        p = lambda x, y, z: np.array([at[0] + x * c + z * s, at[1] + y, at[2] + z * c - x * s])
        for a, b in (((-w, l), (w, l)), ((w, l), (w, -l)), ((w, -l), (-w, -l)), ((-w, -l), (-w, l))):
            self.panel(p(a[0], 0, a[1]), p(b[0], 0, b[1]), p(b[0], h, b[1]), p(a[0], h, a[1]), cell, tint)
        self.panel(p(-w, h, l), p(w, h, l), p(w, h, -l), p(-w, h, -l), top or cell, tint)
        if foot:
            self.panel(p(-w, 0, -l), p(w, 0, -l), p(w, 0, l), p(-w, 0, l), cell, np.asarray(tint) * .6)
        return self

    def rod(self, a, b, r0, r1=None, cell='pole', n=7, tint=(1, 1, 1), cap=False):
        a, b = np.asarray(a, float), np.asarray(b, float)
        r1 = r0 if r1 is None else r1
        d = unit(b - a)
        t = unit(np.cross(d, [0, 0, 1] if abs(d[2]) < .9 else [1, 0, 0]))
        q = np.cross(d, t)
        k = np.arange(n + 1)
        o = t * np.cos(k / n * TAU)[:, None] + q * np.sin(k / n * TAU)[:, None]
        long = np.linalg.norm(b - a)
        rows = max(1, math.ceil(long / SPAN.get(cell, (3.2, 3.2))[1]))
        P, U = [], []
        for i in range(rows + 1):
            f = i / rows
            P.append(a + (b - a) * f + o * (r0 + (r1 - r0) * f))
            U.append([spot(cell, u / n, (i % 2) * min(1, long / rows / SPAN.get(cell, (3.2, 3.2))[1])) for u in k])
        F = grid_faces(rows + 1, n + 1)
        P = np.concatenate(P)
        N = np.tile(o, (rows + 1, 1))
        # Outward faces whatever the direction of the rod.
        f0 = P[F[0]]
        if np.dot(np.cross(f0[1] - f0[0], f0[2] - f0[0]), N[F[0][0]]) < 0:
            F = F[:, ::-1]
        self.add(P, N, np.concatenate(U), (*tint, 1), F)
        if cap:
            m = [spot(cell, .5 + .45 * math.cos(v / n * TAU), .5 + .45 * math.sin(v / n * TAU)) for v in range(n)]
            f = np.array([(0, i + 1, i + 2) for i in range(n - 2)])
            for c, r, s in ((b, r1, 1), (a, r0, -1)):
                p = c + o[:n] * r
                g = f if np.dot(np.cross(p[1] - p[0], p[2] - p[0]), d * s) > 0 else f[:, ::-1]
                self.add(p, d * s, m, (*tint, 1), np.where(g > 0, g, 0))
        return self

    def loft(self, rings, cell, uv, tint=(1, 1, 1), n=12):
        """A smooth skin over ovals: (centre, right, up, half width, half height). uv(P): places in the cell, 0..1."""
        k = np.arange(n) / n * TAU
        P = np.concatenate([np.asarray(c, float) + np.outer(np.cos(k) * w, r) + np.outer(np.sin(k) * h, u) for c, r, u, w, h in rings])
        F = grid_faces(len(rings), n, True)
        ends = []
        for i, c in ((0, rings[0][0]), (len(rings) - 1, rings[-1][0])):
            P = np.concatenate([P, [c]])
            ends.append((i, len(P) - 1))
        for i, m in ends:
            r = np.arange(n) + i * n
            F = np.concatenate([F, np.stack([r, np.roll(r, -1), np.full(n, m)], 1)[:, (0, 1, 2) if i else (1, 0, 2)]])
        mid = np.mean([r[0] for r in rings], 0)
        N = normals_of(P, F)
        if np.sum(N * (P - mid)) < 0:
            F, N = F[:, ::-1], -N
        q = np.clip(uv(P), 0, 1)
        self.add(P, N, [spot(cell, *v) for v in q], (*tint, 1), F)
        return self

    def lit(self, reach=6., dirs=44, floor=.30, ground=True):
        """Puts the daylight that arrives at each corner into its colour."""
        P, N, U, K, F = self.arrays()
        D = sphere_dirs(dirs, .25)
        B, G_ = P, F
        if ground:
            r = np.abs(P).max() * 4
            B = np.concatenate([P, [[-r, -.02, -r], [r, -.02, -r], [r, -.02, r], [-r, -.02, r]]])
            G_ = np.concatenate([F, [[len(P), len(P) + 2, len(P) + 1], [len(P), len(P) + 3, len(P) + 2]]])
        L = light_in(B, G_, P + N * .03, D, reach, .0, .01)
        w = np.maximum(0, N @ D.T) + .02
        day = (L * w).sum(1) / w.sum(1)
        K = np.array(K)
        K[:, :3] *= (floor + (1 - floor) * np.clip(day * 1.15, 0, 1))[:, None]
        self.C = [K]
        self.P, self.N, self.U, self.F = [P], [N], [U], [F]
        return self


def gable(t, w, l, y, rise, eave, front, cell='shingles', wall='logs', thick=.16):
    """A roof along z over a house w wide and l long, with the triangles of the end walls."""
    W, L = w / 2 + eave, l / 2 + front
    k = rise / (w / 2)
    low = y - eave * k
    top = y + rise
    for s in (-1, 1):
        a, b = (s * W, low, s * L), (s * W, low, -s * L)
        t.panel(a, b, (0, top, -s * L), (0, top, s * L), cell)
        t.panel((s * W, low - thick, -s * L), (s * W, low - thick, s * L), (0, top - thick, s * L), (0, top - thick, -s * L), 'boards',
            (.62, .55, .5))
        t.panel((s * W, low - thick, s * L), (s * W, low - thick, -s * L), b, a, 'boards', (.6, .5, .42))
        for z in (-L, L):
            e = 1 if z > 0 else -1
            p, q = np.array([s * W, low, z]), np.array([0, top, z])
            lo = np.array([0, -.30, 0])
            v = (p + lo, q + lo, q, p) if s * e < 0 else (q + lo, p + lo, p, q)
            t.panel(*v, 'boards', (.55, .44, .35), both=True)
    for z in (-l / 2, l / 2):
        e = 1 if z > 0 else -1
        t.panel((-w / 2 * e, y, z), (w / 2 * e, y, z), (0, y + rise, z), (0, y + rise, z), wall)


def on_wall(t, x, y, z, w, h, cell, face=1, side=0, tint=(1, 1, 1)):
    """A window or door that lies on a wall: face +-1 looks along z; side +-1 looks along x."""
    if side:
        s = side
        t.panel((x, y, z + w / 2 * s), (x, y, z - w / 2 * s), (x, y + h, z - w / 2 * s), (x, y + h, z + w / 2 * s), cell, tint, True)
    else:
        f = face
        t.panel((x - w / 2 * f, y, z), (x + w / 2 * f, y, z), (x + w / 2 * f, y + h, z), (x - w / 2 * f, y + h, z), cell, tint, True)


def chalet():
    t = Thing()
    w, l = 9.6, 8.6
    t.box((0, -3., 0), (w, 4.0, l), 'stone')
    t.box((0, 1., 0), (w - .1, 2.5, l - .1), 'plaster')
    t.box((0, 3.5, 0), (w + .3, 2.5, l + .3), 'logs')
    gable(t, w + .3, l + .3, 6., 2.5, 1.25, 1.75, wall='logs')
    for f in (-1, 1):
        z = f * (l / 2 + .20)
        for x in (-3.1, 0, 3.1):
            on_wall(t, x, 4.05, z, 2., 1.6, 'window', f)
        on_wall(t, 0, 6.15, z, 1.7, 1.35, 'window', f)
        z = f * (l / 2 + .0)
        on_wall(t, -3.0, 1.7, z, 1.9, 1.5, 'window', f)
        on_wall(t, 3.0, 1.7, z, 1.9, 1.5, 'window', f)
        on_wall(t, 0, 1., z, 1.35, 2.2, 'door', f)
        # The balcony runs along the front under the eaves.
        d = 1.25
        t.box((0, 3.36, f * (l / 2 + .15 + d / 2)), (w + .3, .14, d), 'boards', (.7, .6, .5), foot=True)
        y, z = 3.5, f * (l / 2 + .15 + d)
        a, b = (-(w + .3) / 2 * f, y, z), ((w + .3) / 2 * f, y, z)
        t.panel(a, b, (b[0], y + 1.05, z), (a[0], y + 1.05, z), 'rail', both=True)
        for x in (-4.7, -1.6, 1.6, 4.7):
            t.box((x, 3.5, z - f * .06), (.12, 3.0, .12), 'logs', (.8, .7, .6))
            t.rod((x, 2.5, f * (l / 2 + .1)), (x, 3.4, z - f * .15), .07, cell='logs', n=4)
    for s in (-1, 1):
        for z in (-2.3, 2.3):
            on_wall(t, s * (w / 2 + .17), 4.05, z, 2., 1.6, 'window', side=s)
            on_wall(t, s * (w / 2 - .03), 1.7, z, 1.8, 1.45, 'window', side=s)
    t.box((2.2, 7., -1.6), (.9, 2.3, .9), 'stone')
    t.box((2.2, 9.3, -1.6), (1.1, .16, 1.1), 'grey')
    # Firewood under the eaves.
    t.box((w / 2 + .35, .9, -.2), (.6, 1.5, 1.7), 'end', (.75, .6, .45))
    return t.lit(9)


def barn():
    t = Thing()
    w, l = 6.4, 7.4
    t.box((0, -2.4, 0), (w - .3, 3.1, l - .3), 'stone')
    t.box((0, .7, 0), (w, 3.4, l), 'boards', (.86, .74, .62))
    gable(t, w, l, 4.1, 2.0, .9, 1.1, wall='boards')
    for f in (-1, 1):
        on_wall(t, 0, .75, f * (l / 2 + .04), 2.7, 2.5, 'boards', f, tint=(.52, .40, .31))
        on_wall(t, 0, 3.9, f * (l / 2 + .04), 1.1, 1.0, 'glass', f, tint=(.35, .3, .25))
        for s in (-1, 1):
            a = np.array([s * 1.35, .8, f * (l / 2 + .07)])
            t.rod(a, a + [-s * 2.6, 2.3, 0], .05, cell='logs', n=4)
    return t.lit(8)


def fence():
    """One field of a pasture fence, 2.7 m along x."""
    t = Thing()
    t.rod((0, -.4, 0), (.02, 1.18, .03), .075, .06, n=6, cap=True)
    for y, k in ((.42, .03), (.74, -.02), (1.03, .02)):
        t.rod((-.06, y, .09 + k), (2.78, y + k * 1.4, .09 - k), .05, .042, n=5)
    return t


def stake():
    """Shows the ploughs where the road runs under the snow."""
    t = Thing()
    t.rod((0, -.4, 0), (0, 1.62, 0), .036, .034, n=5)
    t.rod((0, 1.62, 0), (0, 2.02, 0), .037, .037, cell='red', n=5)
    t.rod((0, 2.02, 0), (0, 2.22, 0), .037, .037, cell='cream', n=5)
    t.rod((0, 2.22, 0), (0, 2.60, 0), .037, .036, cell='red', n=5, cap=True)
    return t


def bale():
    t = Thing()
    n, r = 18, .68
    k = np.arange(n + 1) / n * TAU
    o = np.stack([0 * k, np.sin(k), np.cos(k)], 1)
    for i in range(n):
        a, b = o[i] * r, o[i + 1] * r
        P = [a + [-.6, 0, 0], b + [-.6, 0, 0], b + [.6, 0, 0], a + [.6, 0, 0]]
        t.add(np.array(P) + [0, r - .05, 0], [o[i], o[i + 1], o[i + 1], o[i]],
            [spot('hay', 0, i % 6 / 6), spot('hay', 0, i % 6 / 6 + 1 / 6), spot('hay', 1, i % 6 / 6 + 1 / 6), spot('hay', 1, i % 6 / 6)],
            (1, 1, 1, 1), [(0, 2, 1), (0, 3, 2)])
    for s in (-1, 1):
        P = np.concatenate([[[s * .56, 0, 0]], o[:n] * r + [s * .6, 0, 0]]) + [0, r - .05, 0]
        U = [spot('end', .5, .5)] + [spot('end', .5 + .49 * math.cos(v), .5 + .49 * math.sin(v)) for v in k[:n]]
        F = np.array([(0, 1 + i, 1 + (i + 1) % n) for i in range(n)])
        t.add(P, (s, 0, 0), U, (1, 1, 1, 1), F if s < 0 else F[:, ::-1])
    P, _, _, K, _ = t.arrays()
    K = np.array(K)
    K[:, :3] *= np.clip(.45 + P[:, 1:2] * .6, 0, 1)
    t.C = [K]
    return t


def cow(pose, hide):
    """pose: 'stand', 'graze' or 'lie'. The nose points along +x."""
    t = Thing()
    drop = .62 if pose == 'lie' else 0
    R, Q = np.array([0, 0, 1.]), np.array([0, 1., 0])
    skin = lambda P: np.stack([(P[:, 0] + 1.05) / 2.6, (P[:, 1] + drop) / 1.7], 1)
    # Rump, belly, withers.
    body = [(-.86, 1.10, .10, .16), (-.80, 1.10, .22, .26), (-.58, 1.09, .285, .33), (-.25, 1.04, .32, .36), (.10, 1.02, .325, .375),
        (.42, 1.05, .29, .36), (.66, 1.12, .23, .31), (.80, 1.14, .16, .22)]
    t.loft([((x, y - drop, 0), R, Q, w, h) for x, y, w, h in body], hide, skin, n=14)
    down = pose == 'graze'
    a, b = np.array([.68, 1.18 - drop, 0]), np.array([1.26, .60, .05]) if down else np.array([1.16, 1.44 - drop, .10])
    neck = []
    for f, w, h in ((0, .17, .27), (.35, .135, .215), (.7, .11, .165), (1, .10, .14)):
        c = a + (b - a) * f + Q * (.05 * math.sin(math.pi * f))
        d = unit(b - a)
        neck.append((c, R, unit(np.cross(R, d)) * (1 if d[0] > 0 else -1), w, h))
    t.loft(neck, hide, skin, n=10)
    f = unit(np.array([.55, -.84, .02])) if down else unit(np.array([.86, -.42, .14]))
    u = unit(np.cross(np.cross(f, Q), f))
    s = np.cross(f, u)
    head = lambda P: np.stack([.70 + .28 * np.clip((P - b) @ f / .46, 0, 1), .45 + (P - b) @ u], 1)
    t.loft([(b - f * .10, s, u, .085, .10), (b, s, u, .115, .135), (b + f * .14, s, u, .105, .12), (b + f * .30, s, u, .075, .085),
        (b + f * .42, s, u, .072, .075), (b + f * .47, s, u, .045, .05)], hide, head if hide == 'brown' else skin, n=10)
    for k in (-1, 1):
        e = b + u * .07 + s * k * .10 - f * .02
        t.loft([(e, f, u, .015, .02), (e + s * k * .10, f, u, .05, .03), (e + s * k * .19 - u * .02, f, u, .012, .012)], hide, skin,
            (.8, .7, .6), n=6)
        h = b + u * .12 + s * k * .06
        t.rod(h, h + s * k * .10 + u * .05, .022, .016, 'white', 5)
        t.rod(h + s * k * .10 + u * .05, h + s * k * .13 + u * .15, .016, .004, 'white', 5)
    if pose != 'lie':
        for x, lean in ((.52, .02), (-.62, -.07)):
            for z in (-.17, .17):
                j = (.06 if z > 0 else -.05)
                top, knee, hoof = np.array([x, .86, z]), np.array([x + lean * .6 + j * .6, .46, z * 1.02]), np.array([x + j, .06, z])
                t.loft([(top + Q * .12, R, np.array([1., 0, 0]), .07, .15), (top, R, np.array([1., 0, 0]), .065, .115),
                    (knee + Q * .1, R, np.array([1., 0, 0]), .045, .06), (knee, R, np.array([1., 0, 0]), .048, .058),
                    (hoof + Q * .10, R, np.array([1., 0, 0]), .034, .040), (hoof + Q * .03, R, np.array([1., 0, 0]), .05, .056),
                    (hoof - Q * .06, R, np.array([1., 0, 0]), .052, .062)], hide, skin, (.86, .82, .78), n=7)
        t.loft([((-.36, .74, 0), R, np.array([1., 0, 0]), .10, .13), ((-.38, .64, 0), R, np.array([1., 0, 0]), .10, .13),
            ((-.38, .57, 0), R, np.array([1., 0, 0]), .05, .06)], 'white', lambda P: P[:, :2] * 0 + .5, (.95, .72, .66), n=8)
    else:
        for x, z in ((.55, .30), (-.55, .34)):
            t.loft([((x - .25, .16, z), R, Q, .05, .09), ((x, .17, z * 1.15), R, Q, .09, .13), ((x + .30, .09, z * 1.1), R, Q, .05, .06)],
                hide, skin, (.85, .8, .75), n=7)
    tail = [(-.87, 1.26), (-.97, 1.12), (-.96, .80), (-.95, .52)] if pose != 'lie' else [(-.87, .64), (-.98, .45), (-1.0, .16), (-1.02, .05)]
    for (x0, y0), (x1, y1) in zip(tail, tail[1:]):
        t.rod((x0, y0, 0), (x1, y1, .02), .022, .018, hide, 5, (.8, .75, .7))
    x, y = tail[-1]
    t.rod((x, y + .02, .02), (x, max(.02, y - .16), .02), .035, .012, hide, 5, (.45, .4, .36))
    # The bell.
    n = b - unit(b - a) * .22 - Q * .17
    t.rod(n, n - Q * .11, .035, .055, 'steel', 7, (1., .78, .42), cap=True)
    return t.lit(2.5, 36, .34)


def cabin_car():
    """A cabin of the cable car; the rope runs through the origin along x."""
    t = Thing()
    for a, b in (((-1.05, .85), (1.05, .85)), ((1.05, -.85), (-1.05, -.85))):
        t.panel((a[0], -4.7, a[1]), (b[0], -4.7, b[1]), (b[0] * 1.06, -2.6, b[1] * 1.04), (a[0] * 1.06, -2.6, a[1] * 1.04), 'cabin',
            stretch=True)
    for s in (-1, 1):
        t.panel((s * 1.05, -4.7, s * .85), (s * 1.05, -4.7, -s * .85), (s * 1.113, -2.6, -s * .884), (s * 1.113, -2.6, s * .884), 'cabin',
            stretch=True)
    t.box((0, -2.62, 0), (2.1, .16, 1.66), 'white')
    t.box((0, -4.86, 0), (1.9, .18, 1.5), 'steel', (.5, .5, .5), foot=True)
    t.rod((0, -2.5, 0), (0, -.9, .28), .06, cell='steel')
    t.rod((0, -.9, .28), (0, 0, .05), .06, cell='steel')
    t.box((0, -.10, .06), (.9, .22, .16), 'steel', (.5, .5, .5), foot=True)
    return t


def pylon():
    """Carries the rope 16 m above its foot; the arm lies along z."""
    t = Thing()
    t.box((0, -1.5, 0), (2.2, 2.0, 2.2), 'grey')
    t.rod((0, .4, 0), (0, 16.4, 0), .48, .30, 'steel', 12)
    t.rod((0, 15.8, -2.5), (0, 15.8, 2.5), .16, .16, 'steel', 8)
    for z in (-2.3, 2.3):
        t.box((0, 15.86, z), (2.6, .16, .24), 'steel', (.6, .6, .62))
        for x in (-1.1, -.55, 0, .55, 1.1):
            t.rod((x, 15.98, z - .08), (x, 15.98, z + .08), .17, .17, 'tyre', 9, cap=True)
    for k in range(26):
        t.rod((.50, 1 + k * .55, -.18), (.50, 1 + k * .55, .18), .02, .02, 'steel', 4)
    return t


def wood_pole(box):
    """A power pole, 9 m; the wires hang at z = -1, 0 (on top) and 1."""
    t = Thing()
    t.rod((0, -.8, 0), (.05, 9.1, 0), .16, .105, n=8, cap=True)
    t.box((.12, 8.35, 0), (.11, .13, 2.5), 'pole', foot=True)
    for z in (-.65, .65):
        t.rod((.10, 7.7, 0), (.12, 8.38, z), .025, cell='steel', n=4)
    for y, z in ((8.48, -1.), (9.1, 0), (8.48, 1.)):
        t.rod((.06, y, z), (.06, y + .20, z), .05, .035, 'white', 6, (.62, .74, .72), cap=True)
    if box:
        t.rod((-.42, 6.5, 0), (-.42, 7.45, 0), .27, .27, 'steel', 11, (.8, .82, .84), cap=True)
        t.rod((-.42, 7.45, .12), (0, 8.4, .8), .012, cell='tyre', n=3)
    return t


def wire_post():
    t = Thing()
    t.rod((0, -.4, 0), (.03, 1.22, .02), .055, .045, n=5, tint=(.9, .82, .76), cap=True)
    return t


def water_tower():
    t = Thing()
    for a in range(4):
        c, s = math.cos(a * TAU / 4 + TAU / 8), math.sin(a * TAU / 4 + TAU / 8)
        c1, s1 = math.cos((a + 1) * TAU / 4 + TAU / 8), math.sin((a + 1) * TAU / 4 + TAU / 8)
        f = lambda y, c, s: np.array([c * (3.0 - y * .085), y, s * (3.0 - y * .085)])
        t.rod(f(-1, c, s), f(9.6, c, s), .13, .11, 'steel', 6, (.7, .55, .45))
        for y0, y1 in ((.3, 4.6), (4.6, 9.4)):
            t.rod(f(y0, c, s), f(y1, c1, s1), .035, cell='steel', n=4, tint=(.7, .55, .45))
            t.rod(f(y1, c, s), f(y0, c1, s1), .035, cell='steel', n=4, tint=(.7, .55, .45))
            t.rod(f(y1, c, s), f(y1, c1, s1), .06, cell='steel', n=5, tint=(.7, .55, .45))
    n = 26
    k = np.arange(n + 1) / n * TAU
    o = np.stack([np.cos(k), 0 * k, np.sin(k)], 1)
    for i in range(n):
        for y0, r0, y1, r1, cell in ((9.6, 2.9, 11.4, 2.9, 'tank'), (11.4, 2.9, 13.2, 2.9, 'tank'), (13.2, 3.1, 14.5, .1, 'tin'),
                (9.6, .1, 9.55, 2.9, 'boards')):
            a, b = o[i], o[i + 1]
            P = [a * r0 + [0, y0, 0], b * r0 + [0, y0, 0], b * r1 + [0, y1, 0], a * r1 + [0, y1, 0]]
            m = unit(np.cross(np.subtract(P[3], P[0]), np.subtract(P[1], P[0]))) if r0 > .2 else np.array([0, -1., 0])
            u0, u1 = i % 5 / 5, i % 5 / 5 + .2
            t.add(P, m if r0 != r1 else [a, b, b, a], [spot(cell, u0, 0), spot(cell, u1, 0), spot(cell, u1, 1), spot(cell, u0, 1)],
                (1, 1, 1, 1), [(0, 2, 1), (0, 3, 2)])
    t.rod((0, 9.6, 0), (0, -.5, 0), .16, .16, 'steel', 7, (.7, .55, .45))
    for k in range(24):
        t.rod((2.98, .6 + k * .5, -.2), (2.98, .6 + k * .5, .2), .02, .02, 'steel', 3)
    return t.lit(6, 36, .4)


def wind_pump():
    """Tower and, apart, the wheel, which turns around x at the origin."""
    t, w = Thing(), Thing()
    for a in range(4):
        q = lambda y, k: np.array([math.cos(k * TAU / 4 + TAU / 8) * (1.5 - y * .135), y, math.sin(k * TAU / 4 + TAU / 8) * (1.5 - y * .135)])
        t.rod(q(-.6, a), q(10., a), .05, .035, 'steel', 5, (.85, .72, .62))
        for y in (1.2, 3.4, 5.4, 7.2, 8.7):
            t.rod(q(y, a), q(y, a + 1), .025, cell='steel', n=4, tint=(.85, .72, .62))
            t.rod(q(y, a), q(min(9.6, y + 1.9), a + 1), .016, cell='steel', n=3, tint=(.85, .72, .62))
    t.rod((-.5, 10.1, 0), (.55, 10.1, 0), .10, cell='steel', n=7, tint=(.7, .55, .45), cap=True)
    t.panel((-2.6, 9.7, 0), (-1.2, 9.95, 0), (-1.2, 10.25, 0), (-2.6, 10.7, 0), 'tin', both=True)
    t.rod((-1.3, 10.1, 0), (-.4, 10.1, 0), .03, cell='steel', n=4)
    for i in range(18):
        a = i / 18 * TAU
        d, s = np.array([0, math.cos(a), math.sin(a)]), np.array([0, -math.sin(a), math.cos(a)])
        p = lambda r, k, x: d * r + s * k + np.array([x, 0, 0])
        w.panel(p(.62, -.09, -.05), p(.62, .09, .05), p(1.62, .22, .13), p(1.62, -.22, -.13), 'tin', (1.1, 1.08, 1.05), stretch=True,
            both=True)
        if i % 3 == 0:
            w.rod((0, 0, 0), d * 1.55, .014, cell='steel', n=3)
    w.rod((-.12, 0, 0), (.12, 0, 0), .12, cell='steel', n=8, cap=True)
    return t, w


def station():
    """A filling station that has seen better days. Its front looks along +z; the sign boards are planes made by the game."""
    t = Thing()
    t.box((0, -.6, 3.5), (22, .75, 19), 'grey', (.85, .72, .62))
    t.box((0, .15, -2.6), (13, 3.7, 6.2), 'plaster', (.86, .74, .62), top='tin')
    t.box((0, 3.85, -2.6), (13.4, .5, 6.6), 'red', top='tin')
    for x in (-3.9, 1.1):
        on_wall(t, x, .2, .53, 5., 2.9, 'shop', 1)
    on_wall(t, 5.1, .2, .53, 2.6, 2.9, 'tin', 1)
    for x in (-6.52, 6.52):
        for z in (-4.2, -1.2):
            on_wall(t, x, 1.4, z, 1.5, 1.2, 'window', side=1 if x > 0 else -1, tint=(.75, .72, .7))
    # The canopy over the pumps.
    t.box((-1., 4.5, 7.2), (11.5, .62, 6.6), 'red', foot=True)
    for x in (-5., 3.):
        t.rod((x, .1, 7.2), (x, 4.6, 7.2), .15, .15, 'steel', 9, (.95, .85, .75))
        t.box((x, .1, 7.2), (.9, .22, 3.2), 'grey')
    for x in (-5., 3.):
        for z in (6.3, 8.1):
            t.box((x, .3, z), (.75, 1.6, .55), 'red', (.9, .85, .8))
            on_wall(t, x + .39, .34, z, .52, 1.52, 'pump', side=1)
            on_wall(t, x - .39, .34, z, .52, 1.52, 'pump', side=-1)
    # Leftovers beside the house.
    for x, z, n in ((7.6, .2, 4), (8.4, .5, 3), (7.9, 1.1, 2)):
        for k in range(n):
            t.rod((x + .04 * (k % 2), .15 + k * .24, z), (x, .38 + k * .24, z), .37, .37, 'tyre', 11, cap=True)
    t.box((-7.6, .15, -1.), (1.5, 1.5, .9), 'cream')
    t.box((8.3, .15, -4.), (2.4, 1.1, 1.6), 'crate')
    t.rod((9.2, -.4, 10.6), (9.2, 7.6, 10.6), .13, .13, 'steel', 8, (.8, .62, .5))
    t.rod((11.0, -.4, 10.6), (11.0, 7.6, 10.6), .13, .13, 'steel', 8, (.8, .62, .5))
    return t.lit(9, 40, .36)


def trailer():
    t = Thing()
    w, h, l, y = 8.4, 2.35, 2.5, .62
    for f in (-1, 1):
        a, b = -w / 2 * f, w / 2 * f
        t.panel((a, y, f * l / 2), (b, y, f * l / 2), (b, y + h, f * l / 2), (a, y + h, f * l / 2), 'home')
        t.panel((b, y, f * l / 2), (b, y, -f * l / 2), (b, y + h, -f * l / 2), (b, y + h, f * l / 2), 'cream')
    t.panel((-w / 2, y + h, l / 2), (w / 2, y + h, l / 2), (w / 2, y + h + .16, 0), (-w / 2, y + h + .16, 0), 'white', (.9, .86, .8))
    t.panel((w / 2, y + h, -l / 2), (-w / 2, y + h, -l / 2), (-w / 2, y + h + .16, 0), (w / 2, y + h + .16, 0), 'white', (.9, .86, .8))
    t.panel((w / 2, y, l / 2), (-w / 2, y, l / 2), (-w / 2, y, -l / 2), (w / 2, y, -l / 2), 'steel', (.3, .3, .3))
    for x in (-1.1, .1):
        for z in (-l / 2 + .05, l / 2 - .05):
            t.rod((x, .36, z - .12), (x, .36, z + .12), .36, .36, 'tyre', 12, cap=True)
    for x in (-3.4, 3.2):
        t.box((x, 0, 0), (.5, y, 1.4), 'grey')
    # Awning, steps, gas bottles.
    t.panel((-3.6, 2.35, l / 2 + 2.3), (.2, 2.35, l / 2 + 2.3), (.2, 2.9, l / 2), (-3.6, 2.9, l / 2), 'red', both=True)
    for x in (-3.5, .1):
        t.rod((x, 0, l / 2 + 2.2), (x, 2.4, l / 2 + 2.2), .03, cell='steel', n=5)
    t.box((-.05, 0, l / 2 + .4), (.9, .3, .7), 'crate')
    t.box((2.2, 0, l / 2 + 1.), (1.4, .75, .8), 'crate')
    for z in (-.25, .25):
        t.rod((w / 2 + .35, .5, z), (w / 2 + .35, 1.4, z), .19, .16, 'white', 9, cap=True)
    return t.lit(5, 36, .36)


def board():
    """An old advertising board without its picture: 9 x 3.6 m, 2.4 m above the ground, looks along +z."""
    t = Thing()
    for x in (-3.6, -1.2, 1.2, 3.6):
        t.rod((x, -.6, -.12), (x, 6., -.12), .13, .12, n=6)
        t.rod((x, -.4, -2.2), (x, 4., -.2), .08, n=5)
    t.panel((4.5, 2.4, -.02), (-4.5, 2.4, -.02), (-4.5, 6., -.02), (4.5, 6., -.02), 'boards')
    t.box((0, 2.2, .12), (9.2, .10, .5), 'boards', foot=True)
    return t


def sailboat():
    t = Thing()
    R, Q = np.array([0, 0, 1.]), np.array([0, 1., 0])
    t.loft([((-4.0, .45, 0), R, Q, .95, .55), ((-2.5, .40, 0), R, Q, 1.25, .62), ((0, .38, 0), R, Q, 1.38, .66),
        ((2.4, .46, 0), R, Q, .92, .62), ((4.2, .62, 0), R, Q, .06, .44)], 'hull',
        lambda P: np.stack([(P[:, 0] + 4) / 8.3, np.clip(P[:, 1] / 1.1, 0, 1)], 1), n=12)
    t.box((-.6, .95, 0), (2.8, .45, 1.3), 'white')
    t.rod((.5, .8, 0), (.5, 12., 0), .07, .04, 'white', 6)
    t.rod((.5, 1.9, 0), (-3.7, 1.8, .35), .05, .04, 'white', 5)
    def cloth(a, b, c, belly):
        a, b, c = (np.asarray(p, float) for p in (a, b, c))
        P, U, n = [], [], 6
        for i in range(n + 1):
            for j in range(4):
                v, u = i / n, j / 3
                p = (a * (1 - u) + b * u) * (1 - v) + c * v
                P.append(p + np.array([0, 0, belly * math.sin(math.pi * u) * (1 - v) * math.sin(math.pi * min(1, v + .25))]))
                U.append(spot('sail', u, v))
        F = grid_faces(n + 1, 4)
        N = normals_of(np.array(P), F)
        t.add(P, N, U, (1, 1, 1, 1), F)
        t.add(P, -N, U, (.86, .88, .92, 1), F[:, ::-1])
    cloth((.42, 2.0, 0), (-3.6, 1.95, .35), (.44, 11.7, 0), .75)
    cloth((4.1, 1.1, 0), (.2, 1.5, .55), (.55, 10.4, 0), .6)
    return t


def glider():
    """A paraglider; the pilot hangs 7 m below the wing. It flies along +x."""
    t = Thing()
    n = 14
    top, tail = [], []
    for i in range(n + 1):
        a = (i / n - .5) * 1.5
        c = np.array([0, 7 * math.cos(a), 7 * math.sin(a)])
        w = 1.25 * math.sqrt(max(.05, 1 - (i / n * 2 - 1)**2 * .9))
        top.append(c + [w, .10, 0])
        tail.append(c + [-w, -.12, 0])
    for i in range(n):
        v = i % 4 / 4
        U = [spot('wing', v, 0), spot('wing', v + .25, 0), spot('wing', v + .25, 1), spot('wing', v, 1)]
        q = np.array([top[i], top[i + 1], tail[i + 1], tail[i]])
        m = unit(np.cross(q[1] - q[0], q[3] - q[0]))
        m = m if m[1] > 0 else -m
        F = np.array([(0, 1, 2), (0, 2, 3)])
        if np.dot(np.cross(q[1] - q[0], q[2] - q[0]), m) < 0:
            F = F[:, ::-1]
        t.add(q + m * .16, m, U, (1, 1, 1, 1), F)
        t.add(q, -m, U, (.62, .62, .66, 1), F[:, ::-1])
    for i in (1, 4, 7, 10, 13):
        t.rod(top[i], (0, .5, .12 if i > 7 else -.12), .012, cell='tyre', n=3)
    t.rod((0, .55, 0), (.05, -.35, 0), .17, .15, 'red', 7, (.5, .55, .8), cap=True)
    t.rod((.05, -.25, .08), (.65, -.35, .10), .08, .06, 'tyre', 5, cap=True)
    t.rod((.05, -.25, -.08), (.65, -.35, -.10), .08, .06, 'tyre', 5, cap=True)
    t.rod((0, .55, 0), (0, .85, 0), .13, .10, 'white', 7, cap=True)
    return t


def models():
    tower, wheel = wind_pump()
    return {
        'chalet': chalet(), 'barn': barn(), 'fence': fence(), 'bale': bale(), 'cow0': cow('graze', 'brown'), 'cow1': cow('stand',
            'pied'), 'cow2': cow('lie', 'brown'), 'cow3': cow('graze', 'pied'),
        'cabin': cabin_car(), 'pylon': pylon(), 'pole': wood_pole(False), 'pole-box': wood_pole(True), 'post': wire_post(), 'stake': stake(), 'tower': water_tower(), 'pump': tower, 'wheel': wheel,
        'station': station(), 'trailer': trailer(), 'board': board(), 'boat': sailboat(), 'glider': glider(),
    }


def picture(path):
    A = np.zeros((ROWS * PX, COLS * PX, 3))
    for i, name in enumerate(NAMES):
        a = globals()[name]()
        a = np.asarray(a, float) * np.ones((FINE, FINE, 3))
        a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
        y, x = i // COLS * PX, i % COLS * PX
        A[y:y + PX, x:x + PX] = a
    save_picture(path, srgb(A), 84)


def make(out, say):
    picture(out / 'life.webp')
    say('life.webp', (out / 'life.webp').stat().st_size >> 10, 'KB')
    parts = {k: (m, 'life') for k, m in models().items()}
    for k, (m, _) in parts.items():
        P = m.arrays()[0]
        say(k, m.tris, 'tris', 'size', np.round(P.max(0) - P.min(0), 1))
    write_glb(out / 'life.glb', parts)
    say('life.glb', (out / 'life.glb').stat().st_size >> 10, 'KB')
