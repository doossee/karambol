"""Ornament and small parts of house fronts: writes public/models/fronts-west and fronts-east, -c.webp, -n.webp and .json.

    blender -b --factory-startup --python-exit-code 1 --python art/fronts.py -- [preview folder] [west|east]

A sheet is 2048 px square. Strips run across its whole width, LONG metres, and repeat; cells are single things.
-c: sRGB colour and cut-out; pale parts are painted by the vertex colours of client/fronts.js. -n: normal x, y up, open sky.
json: for every part [left, bottom, right, top] in texture units and its size in metres.
Things are built in front of a wall at z = 0: `out` is how far they stand out from it.
"""
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from forms import SC, at, ball, box, clear, cyl, finish, lathe, mats, shape, shoot, world  # noqa: E402
from grain import lin, mix, noise, png, srgb, step, webp  # noqa: E402

OUT = Path(__file__).resolve().parents[1] / 'public/models'
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SIZE, SCALE, GAP, ROOM = 2048, 160, 4, 128
LONG = SIZE / SCALE
rnd = np.random.default_rng(1)
STONE, WHITE, IRON = '#d9cfbd', '#e4e2dc', '#24272a'
# Width and visible height of a roof tile, m.
TILE = .27, .235


def bar(c, x0, y0, x1, y1, out, back=0., tilt=0, **k):
    box(c, x0, y0, -out, x1, y1, -back, tilt=tilt, **k)


def rail(c, y, r, out, **k):
    cyl(c, -.5, y, -out, r, LONG + 1, axis='x', n=10, **k)


def post(c, x, y0, y1, r, out, n=8, **k):
    cyl(c, x, y0, -out, r, y1 - y0, n=n, **k)


def ring(c, x, y, r, t, out, flat_=1., n=20, **k):
    """Ring that faces the street."""
    def make(bm, matrix):
        rows = []
        for i in range(n):
            a = i * 6.2832 / n
            m = matrix @ Matrix.Translation((math.cos(a) * r, math.sin(a) * r * flat_, 0))
            rows.append([bm.verts.new(m @ Vector((math.cos(a) * math.cos(b) * t, math.sin(a) * math.cos(b) * t, math.sin(b) * t)))
                for b in [j * 1.0472 for j in range(6)]])
        for p, q in zip(rows, rows[1:] + rows[:1]):
            for j in range(6):
                bm.faces.new((p[j], p[(j + 1) % 6], q[(j + 1) % 6], q[j])).smooth = True
    shape(c, make, Matrix.Translation((x, y, -out)), **k)


def path(c, pts, t, out, **k):
    """Round bar along points [x, y]."""
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        l, a = math.hypot(x1 - x0, y1 - y0), math.atan2(y1 - y0, x1 - x0)
        turn = Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'Y')
        m = Matrix.Translation((x0, y0, -out)) @ turn @ Matrix.Translation((0, 0, l / 2))
        shape(c, lambda bm, matrix: bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=t, radius2=t, depth=l + t * .6,
            matrix=matrix), m, **k)


def spiral(c, x, y, r, turns, start, t, out, side=1, **k):
    n = int(14 * turns)
    path(c, [(x + side * math.cos(start + i / n * turns * 6.2832) * r * (1 - .8 * i / n),
        y + math.sin(start + i / n * turns * 6.2832) * r * (1 - .8 * i / n)) for i in range(n + 1)], t, out, **k)


def prism(c, pts, x0, x1, **k):
    """Profile [y, out] pulled along x."""
    def make(bm, matrix):
        a, b = ([bm.verts.new(matrix @ Vector((x, y, -o))) for y, o in pts] for x in (x0, x1))
        n = len(pts)
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bm.faces.new(a)
        bm.faces.new(b[::-1])
    shape(c, make, Matrix.Identity(4), **k)


def every(step_):
    n = round(LONG / step_)
    return [(i + .5) * LONG / n for i in range(n)]


def backing(c, h, out=.0, **k):
    bar(c, -.5, -.2, LONG + .5, h + .2, out, -.05, **k)


def pick(l):
    return l[int(rnd.integers(0, len(l)))]


# --- strips -----------------------------------------------------------------------------------------------------------
def stone(h):
    backing(STONE, h)


def mod(h):
    """Brackets with coffers between them over a row of teeth: goes under the edge of a cornice."""
    backing(STONE, h)
    bar(STONE, -.5, h - .05, LONG + .5, h + .1, .30)
    bar(STONE, -.5, .13, LONG + .5, .17, .05)
    for x in every(.4):
        bar(STONE, x - .075, .24, x + .075, h - .05, .16)
        prism(STONE, [(h - .05, .28), (h - .12, .28), (h - .17, .22), (.27, .16), (.24, .1), (.24, 0), (h - .05, 0)], x - .06, x + .06)
        cyl(STONE, x - .062, h - .15, -.21, .045, .124, axis='x', n=16)
        ball(STONE, x + .2, h - .13, -.02, .055, 1, 1, .7)
        ring(STONE, x + .2, h - .13, .085, .012, .01)
    for x in every(.1):
        bar(STONE, x - .031, .03, x + .031, .125, .055)


def frieze(h):
    """Garlands between discs."""
    backing(STONE, h)
    bar(STONE, -.5, h - .035, LONG + .5, h + .1, .035)
    bar(STONE, -.5, -.1, LONG + .5, .035, .035)
    for x in every(1.6):
        ring(STONE, x, h * .58, .1, .022, .03)
        ball(STONE, x, h * .58, -.02, .055, n=3)
        for k in range(8):
            a = k * .7854
            ball(STONE, x + math.cos(a) * .062, h * .58 + math.sin(a) * .062, -.02, .026)
        for k in range(23):
            t = (k + 1) / 24
            sag = .20 * 4 * t * (1 - t)
            ball(STONE, x + .11 + t * 1.38, h * .62 - sag, -.03, .024 + .022 * math.sin(t * 3.14) + rnd.uniform(-.004, .006), 1, 1, .9)
            ball(STONE, x + .11 + t * 1.38, h * .62 - sag + .03, -.02, .022 + .012 * math.sin(t * 3.14))
        for s in (-1, 1):
            path(STONE, [(x + s * .1, h * .55), (x + s * .13, h * .36), (x + s * .10, h * .2), (x + s * .135, .07)], .014, .015)


def press(h):
    """Pressed metal: tall scroll brackets, panels, small brackets under the edge."""
    backing(WHITE, h)
    bar(WHITE, -.5, h - .07, LONG + .5, h + .1, .42)
    bar(WHITE, -.5, h - .30, LONG + .5, h - .26, .08)
    bar(WHITE, -.5, .06, LONG + .5, .12, .07)
    bar(WHITE, -.5, .0, LONG + .5, .03, .04)
    for i, x in enumerate(every(.4)):
        bar(WHITE, x - .05, h - .2, x + .05, h - .07, .30)
        bar(WHITE, x - .035, h - .25, x + .035, h - .2, .18)
    for x in every(1.6):
        prism(WHITE, [(h - .07, .40), (h - .22, .40), (h - .36, .30), (h - .52, .17), (.16, .12), (.02, .16), (-.03, .1), (-.03, 0),
            (h - .07, 0)], x - .085, x + .085)
        cyl(WHITE, x - .1, h - .22, -.33, .07, .2, axis='x', n=18)
        cyl(WHITE, x - .095, .06, -.12, .05, .19, axis='x', n=16)
        X = x + .8
        for a, b, c, d in ((-.60, .20, .60, .22), (-.60, .56, .60, .58), (-.60, .2, -.58, .58), (.58, .2, .60, .58)):
            bar(WHITE, X + a, b, X + c, d, .035)
        for s in (-1, 1):
            spiral(WHITE, X + s * .2, .39, .11, 1.4, 0, .012, .012, s)
            path(WHITE, [(X + s * .2, .28), (X + s * .36, .33), (X + s * .5, .27)], .012, .01)
        ball(WHITE, X, .39, -.0, .06, 1, 1, .6)
    for x in every(.1):
        bar(WHITE, x - .028, h - .36, x + .028, h - .30, .05)


BRICK = ['#a35a44', '#95503c', '#ad6750', '#8a4736', '#a0604c', '#b4745c', '#7c4234']


def soldier(h):
    """Bricks on end between flat courses, and a course set at an angle."""
    backing('#b9ad9c', h)
    c = lambda: pick(BRICK)
    for x in every(.2):
        bar(c(), x - .096, .005, x + .096, .065, .03)
        bar(c(), x - .096 + .1, h - .07, x + .096 + .1, h - .01, .045)
    for x in every(.08):
        bar(c(), x - .034, .075, x + .034, .24, .045)
    for x in every(.16):
        with at(x, 0, 0, 45):
            box(c(), -.052, .25, -.052, .052, .32, .052)


def zanjira(h):
    """Plaited pattern of cut bricks with glazed ones between."""
    backing('#a8926c', h)
    buff = ['#d3b98c', '#c8ab7c', '#dcc498', '#bfa274', '#d0b288']
    blue = ['#1f8a94', '#1c6f9c', '#2a9c9a', '#1a5f8c']
    for x in every(.2):
        bar(pick(buff), x - .097, .005, x + .097, .055, .03)
        bar(pick(buff), x - .097, h - .055, x + .097, h - .005, .03)
    m, u = h / 2, .08
    for i, x in enumerate(every(.64)):
        for s in (-1, 1):
            for k in range(4):
                bar(pick(buff), x - .32 + k * u + .004, m + s * (k * u * .5) - .026, x - .32 + (k + 1) * u - .004,
                    m + s * (k * u * .5) + .026, .034)
                bar(pick(buff), x + .32 - (k + 1) * u + .004, m + s * (k * u * .5) - .026, x + .32 - k * u - .004,
                    m + s * (k * u * .5) + .026, .034)
        for a, b in ((0, 0), (0, .058), (0, -.058), (.058, 0), (-.058, 0)):
            bar(pick(blue), x + a - .026, m + b - .026, x + a + .026, m + b + .026, .028, rough=.2)
        for s in (-1, 1):
            bar(pick(blue), x + .32 - .026, m + s * .11 - .026, x + .32 + .026, m + s * .11 + .026, .028, rough=.2)


def painted(h):
    """Flat ground for a pattern that is painted into the picture afterwards."""
    backing(WHITE, h)


def concrete(h):
    backing('#b4aea4', h)
    for y in (.0, .135, .27, .4):
        bar('#b4aea4', -.5, y - .003, LONG + .5, y + .003, .003)


def paint(h):
    backing(WHITE, h)


def panel(h):
    """Joinery: raised fields in frames."""
    backing(WHITE, h)
    for x in every(.8):
        a, b, c, d = x - .33, .075, x + .33, h - .075
        prismoid = [(0, .012), (.03, .02), (.045, .0)]
        for (e, o), (f, q) in zip(prismoid, prismoid[1:]):
            for x0, y0, x1, y1 in ((a - f, b - f, c + f, b - e), (a - f, d + e, c + f, d + f), (a - f, b - e, a - e, d + e),
                    (c + e, b - e, c + f, d + e)):
                bar(WHITE, x0, y0, x1, y1, max(o, q))
        bar(WHITE, a + .05, b + .05, c - .05, d - .05, .012)
        bar(WHITE, a + .075, b + .075, c - .075, d - .075, .018)


def scrolls(h):
    """Balcony railing of wrought iron: a row of rings, bars, a heart of scrolls."""
    k = dict(rough=.5, metal=.4)
    rail(IRON, h - .02, .02, .0, **k)
    rail(IRON, h - .17, .009, .0, **k)
    rail(IRON, .045, .012, .0, **k)
    for x in every(.16):
        ring(IRON, x, h - .098, .066, .008, 0, **k)
    for x in every(.8):
        for s in (-1, 1):
            spiral(IRON, x + s * .098, h * .55, .092, 1.25, -1.57, .0085, 0, s, **k)
            spiral(IRON, x + s * .080, .19, .072, 1.25, 1.57, .0085, 0, s, **k)
            path(IRON, [(x + s * .098, h * .55 - .092), (x + s * .03, h * .36), (x + s * .080, .262)], .0085, 0, **k)
        post(IRON, x, .045, h - .17, .009, 0, **k)
        ball(IRON, x, h * .36, 0, .026, **k)
        for q in (-.4, -.295, -.205, .205, .295, .4):
            post(IRON, x + q, .045, h - .17, .0085, 0, **k)
            ball(IRON, x + q, h * .42, 0, .016, **k)


def bars(h):
    k = dict(rough=.5, metal=.4)
    rail(IRON, h - .02, .02, .0, **k)
    rail(IRON, h - .14, .009, .0, **k)
    rail(IRON, .06, .012, .0, **k)
    for x in every(.1):
        post(IRON, x, .06, h - .02, .008, 0, **k)
    for x in every(1.6):
        post(IRON, x, -.1, h, .018, 0, **k)


def balusters(h):
    bar(STONE, -.5, h - .11, LONG + .5, h + .1, .13, -.13)
    bar(STONE, -.5, h - .15, LONG + .5, h - .11, .10, -.10)
    bar(STONE, -.5, -.1, LONG + .5, .09, .11, -.11)
    top = h - .15
    for x in every(.2):
        with at(x):
            lathe(STONE, [(.09, .055, .055), (.12, .055, .055), (.13, .035, .035), (.16, .045, .045), (.26, .068, .068), (.34, .06, .06),
                (.46, .032, .032), (top - .07, .03, .03), (top - .05, .045, .045), (top - .03, .05, .05), (top, .055, .055)], n=16)


def cloth(h):
    backing(WHITE, h)


def valance(h):
    """Scalloped hem of an awning."""
    for x in every(.2):
        def make(bm, matrix, x=x):
            pts = [(x - .1, h + .1), (x - .1, .1)] + [(x - .1 * math.cos(a), .1 - .09 * math.sin(a))
                for a in np.linspace(0, math.pi, 12)] + [(x + .1, .1), (x + .1, h + .1)]
            vs = [bm.verts.new(matrix @ Vector((p, y, -.01 - .008 * math.sin((p - x) * 15.7)))) for p, y in pts]
            bm.faces.new(vs[::-1])
        shape(WHITE, make, Matrix.Identity(4))


def slats(h):
    """Roller shutter."""
    backing(WHITE, h)
    n = 6
    for i in range(-1, n + 1):
        y = (i + .5) * h / n
        def make(bm, matrix, y=y):
            rows = [[bm.verts.new(matrix @ Vector((x, y + math.cos(a) * h / n * .47, -.004 - math.sin(a) * .016)))
                for a in np.linspace(0, math.pi, 9)] for x in (-.5, LONG + .5)]
            for j in range(8):
                bm.faces.new((rows[0][j], rows[1][j], rows[1][j + 1], rows[0][j + 1])).smooth = True
        shape(WHITE, make, Matrix.Identity(4))


def corrugated(h):
    def make(bm, matrix):
        n = round(LONG / .076) * 8
        rows = [[bm.verts.new(matrix @ Vector((-.4 + i * LONG / n, y,
            -.012 - .011 * math.sin((-.4 + i * LONG / n) * 6.2832 * round(LONG / .076) / LONG)))) for i in range(n + round(.8 / LONG * n))]
            for y in (-.1, h + .1)]
        for j in range(len(rows[0]) - 1):
            bm.faces.new((rows[0][j], rows[0][j + 1], rows[1][j + 1], rows[1][j])).smooth = True
    shape('#a9aaa8', make, Matrix.Identity(4))


def kawara(h):
    """Glazed pantiles, every row over the head of the one below."""
    n, rows = round(LONG / TILE[0]), round(h / TILE[1])
    long, high = LONG / n, h / rows
    turn = (0, .12, .24, .36, .48, .6, .7, .75, .8, .85, .9, .95)
    bend = [-.010 * math.sin(math.pi * q / .7) if q < .7 else .027 * math.sin(math.pi * (q - .7) / .3) for q in turn]
    for j in range(-1, rows + 1):
        def make(bm, matrix, j=j):
            low, top = ([bm.verts.new(matrix @ Vector(((i + q) * long, y, -.015 - lift - b))) for i in range(-1, n + 1)
                for q, b in zip(turn, bend)] for y, lift in ((j * high, .030), ((j + 1) * high + .02, .003)))
            for i in range(len(low) - 1):
                bm.faces.new((low[i], low[i + 1], top[i + 1], top[i])).smooth = True
        shape('#dde0e2', make, Matrix.Identity(4), rough=.4)


def planks(h):
    backing('#4a3626', h)
    for y in (0, .1, .2):
        bar('#8a6848', -.5, y + .004, LONG + .5, y + .096, .012, kind=None)


def star(c, x, y, r, t, out, n=8, turn=0., **k):
    p = [(x + math.cos(turn + i * math.pi / n) * r * (1 if i % 2 == 0 else .74),
        y + math.sin(turn + i * math.pi / n) * r * (1 if i % 2 == 0 else .74)) for i in range(2 * n + 1)]
    path(c, p, t, out, **k)


def panjara(h, c='#cfc3a6', t=.016):
    """Lattice of eight-pointed stars and crosses."""
    u = .32
    rail(c, h - .025, .03, 0)
    rail(c, .025, .03, 0)
    for i in range(-1, round(LONG / u) + 1):
        for j in range(4):
            x, y = (i + .5) * u, .02 + (j + .5) * (h - .04) / 3
            if y > h:
                continue
            star(c, x, y, u * .37, t, 0, 8, math.pi / 8 * 0)
            for a in range(4):
                b = a * math.pi / 2
                path(c, [(x + math.cos(b) * u * .37, y + math.sin(b) * u * .37),
                    (x + math.cos(b) * u * .52, y + math.sin(b) * (h - .04) / 3 * .52)], t, 0)
                b += math.pi / 4
                path(c, [(x + math.cos(b) * u * .36, y + math.sin(b) * u * .36), (x + math.cos(b) * u * .72, y + math.sin(b) * u * .74)],
                    t * .9, 0)


def mashrabiya(h):
    """Turned wood: beads on a close grid."""
    c, u = '#6a4a30', .064
    for x in every(1.6):
        bar(c, x - .8, 0, x - .75, h, .03, -.03)
    for y in (0, h * .5, h - .05):
        bar(c, -.5, y, LONG + .5, y + .05, .03, -.03)
    n = round(LONG / u)
    for i in range(n):
        post(c, (i + .5) * LONG / n, .0, h, .0065, 0, 6)
    for j in range(round(h / u)):
        y = (j + .5) * h / round(h / u)
        rail(c, y, .0065, 0)
        for i in range(n):
            ball(c, (i + .5) * LONG / n, y, 0, .021, n=1)


def aivan(h):
    """Carved wooden balustrade."""
    c = '#7a5434'
    bar(c, -.5, h - .06, LONG + .5, h + .1, .05, -.05)
    bar(c, -.5, h - .24, LONG + .5, h - .20, .025, -.025)
    bar(c, -.5, .03, LONG + .5, .09, .04, -.04)
    for x in every(.2):
        with at(x):
            lathe(c, [(.09, .035, .035), (.2, .022, .022), (.3, .036, .036), (.4, .04, .04), (.52, .02, .02), (h - .3, .024, .024),
                (h - .24, .035, .035)], n=12)
    for x in every(.4):
        star(c, x, h - .13, .06, .010, 0, 4)
        for s in (-1, 1):
            path(c, [(x + s * .06, h - .13), (x + s * .2, h - .13)], .010, 0)
    for x in every(1.6):
        bar(c, x - .045, 0, x + .045, h, .045, -.045)


def carved(h):
    """Beam with a row of small carved arches."""
    c = '#7a5638'
    backing(c, h)
    bar(c, -.5, h - .05, LONG + .5, h + .1, .06)
    bar(c, -.5, -.1, LONG + .5, .04, .03)
    for x in every(.16):
        prism(c, [(h - .05, .05), (h - .12, .045), (.1, .012), (.1, 0), (h - .05, 0)], x - .028, x + .028)
        ball(c, x + .08, h * .42, 0, .03, 1, 1.3, .6)
        ring(c, x + .08, h * .45, .05, .007, .004, 1.25)


def sunpanel(h):
    """Cast concrete parapet with a sun motif."""
    c = '#cfc8ba'
    backing(c, h)
    bar(c, -.5, h - .06, LONG + .5, h + .1, .05)
    bar(c, -.5, -.1, LONG + .5, .06, .05)
    for x in every(1.6):
        bar(c, x - .8, 0, x - .75, h, .04)
        ring(c, x, h * .5, .15, .028, .01)
        ball(c, x, h * .5, 0, .07, 1, 1, .6)
        for k in range(16):
            a = k * .3927
            r = .34 if k % 2 == 0 else .28
            path(c, [(x + math.cos(a) * .19, h * .5 + math.sin(a) * .19), (x + math.cos(a) * r, h * .5 + math.sin(a) * r)], .016, .008)
        for s in (-1, 1):
            star(c, x + s * .57, h * .5, .14, .016, .008, 4)
            ball(c, x + s * .57, h * .5, 0, .045, 1, 1, .6)


# --- cells ------------------------------------------------------------------------------------------------------------
def leaf(c, x0, x1, y0, y1, fields, out=.05, glass=None, **k):
    """Door leaf with raised or glazed fields [bottom, top, glazed] as shares of its height."""
    bar(c, x0, y0, x1, y1, out, **k)
    w, h = x1 - x0, y1 - y0
    m = min(.11, w * .18)
    for a, b, g in fields:
        p, q = y0 + h * a, y0 + h * b
        for s, o in ((0, .02), (.018, .012)):
            for X0, Y0, X1, Y1 in ((x0 + m - .03 + s, p - .03 + s, x1 - m + .03 - s, p + s), (x0 + m - .03 + s, q - s, x1 - m + .03 - s,
                    q + .03 - s), (x0 + m - .03 + s, p + s, x0 + m + s, q - s), (x1 - m - s, p + s, x1 - m + .03 - s, q - s)):
                bar(c, X0, Y0, X1, Y1, out + o, **k)
        if g:
            bar(glass or '#1d2326', x0 + m, p, x1 - m, q, out + .002, rough=.1)
        else:
            bar(c, x0 + m + .04, p + .04, x1 - m - .04, q - .04, out + .014, **k)


def brass(x, y, out=.07, long=.0):
    c = '#c8a45a'
    ball(c, x, y, -out - .02, .032, n=3, metal=1, rough=.25)
    if long:
        post(c, x, y - long / 2, y + long / 2, .013, out + .035, metal=1, rough=.25)


def door_paris(w, h):
    """Two panelled leaves under a glazed light with an iron grille."""
    c = WHITE
    bar(c, 0, 0, w, h, .02)
    for a, b, x1, y1 in ((0, 0, .06, h), (w - .06, 0, w, h), (0, h - .06, w, h), (0, h * .8, w, h * .8 + .07)):
        bar(c, a, b, x1, y1, .09)
    for s in (0, 1):
        x0 = .06 + s * (w - .12) / 2
        leaf(c, x0 + .004, x0 + (w - .12) / 2 - .004, .02, h * .8, [(.05, .22, 0), (.29, .48, 0), (.55, .95, 0)])
    bar('#171c1f', .06, h * .8 + .07, w - .06, h - .06, .03, rough=.1)
    for i in range(9):
        x = .1 + i * (w - .2) / 8
        post(IRON, x, h * .8 + .07, h - .06, .008, .05)
    ring(IRON, w / 2, h * .9 + .005, .09, .01, .05)
    bar('#c8a45a', 0.1, .03, w - .1, .17, .07, metal=1, rough=.3)
    for s in (-1, 1):
        brass(w / 2 + s * .07, h * .40)


def door_glazed(w, h):
    """One leaf with a tall pane behind a grille."""
    c = WHITE
    for a, b, x1, y1 in ((0, 0, .07, h), (w - .07, 0, w, h), (0, h - .07, w, h), (0, h * .82, w, h * .82 + .06)):
        bar(c, a, b, x1, y1, .09)
    leaf(c, .075, w - .075, .02, h * .82, [(.05, .28, 0), (.36, .95, 1)])
    bar('#171c1f', .07, h * .82 + .06, w - .07, h - .07, .03, rough=.1)
    for x in (.32, .5, .68):
        post(IRON, w * x, h * .82 * .37, h * .82 * .94, .009, .07)
    for y in (.5, .68, .84):
        ring(IRON, w / 2, h * .82 * y, .1, .009, .07)
    brass(w - .16, h * .38, long=.22)


def door_brownstone(w, h):
    """Dark double doors with oval lights and a transom."""
    c = WHITE
    for a, b, x1, y1 in ((0, 0, .09, h), (w - .09, 0, w, h), (0, h - .08, w, h), (0, h * .82, w, h * .82 + .08)):
        bar(c, a, b, x1, y1, .10)
    m = (w - .18) / 2
    for s in (0, 1):
        x0 = .09 + s * m
        leaf(c, x0 + .004, x0 + m - .004, .02, h * .82, [(.05, .30, 0)])
        X, Y = x0 + m / 2, h * .82 * .66
        def make(bm, matrix, X=X, Y=Y, m=m):
            vs = [bm.verts.new(matrix @ Vector((X + math.cos(t) * m * .28, Y + math.sin(t) * h * .19, -.055)))
                for t in np.linspace(0, 6.2832, 28, endpoint=False)]
            bm.faces.new(vs)
        shape('#1d2326', make, Matrix.Identity(4), rough=.1)
        path(c, [(X + math.cos(t) * m * .30, Y + math.sin(t) * h * .2) for t in np.linspace(0, 6.2832, 29)], .018, .055)
    bar('#1d2326', .09, h * .82 + .08, w - .09, h - .08, .03, rough=.1)
    for s in (-1, 1):
        brass(w / 2 + s * .06, h * .40, long=.16)


def door_steel(w, h):
    """Flat metal door with a louvre, a closer and a push plate."""
    c = WHITE
    for a, b, x1, y1 in ((0, 0, .05, h), (w - .05, 0, w, h), (0, h - .05, w, h)):
        bar(c, a, b, x1, y1, .06)
    bar(c, .05, 0, w - .05, h - .05, .03)
    for i in range(9):
        prism(c, [(.22 + i * .045, .035), (.25 + i * .045, .055), (.255 + i * .045, .035)], .2, w - .2)
    bar('#9a9c9c', .1, .95, .24, 1.2, .036, metal=1, rough=.3)
    path('#9a9c9c', [(.13, 1.07), (.27, 1.07)], .012, .08, metal=1, rough=.3)
    bar('#6e7072', w * .3, h - .22, w * .75, h - .15, .09)
    for y in (.3, h * .5, h - .4):
        bar('#7c7e80', w - .065, y, w - .045, y + .12, .07)


def door_modern(w, h):
    """Aluminium door of glass with a push bar."""
    c = WHITE
    for a, b, x1, y1 in ((0, 0, .05, h), (w - .05, 0, w, h), (0, h - .05, w, h), (.05, 0, w - .05, .22),
            (.05, h * .84, w - .05, h * .84 + .06), (.05, 0, .11, h * .84), (w - .11, 0, w - .05, h * .84)):
        bar(c, a, b, x1, y1, .05)
    bar('#20282b', .11, .22, w - .11, h * .84, .02, rough=.08)
    bar('#20282b', .05, h * .84 + .06, w - .05, h - .05, .02, rough=.08)
    cyl('#c9ccce', .11, 1.05, -.1, .018, w - .22, axis='x', metal=1, rough=.2)
    bar('#e8e6de', .2, 1.5, .42, 1.8, .022)


def door_carved(w, h):
    """Two leaves of walnut covered with carved fields."""
    c = '#6b4527'
    for a, b, x1, y1 in ((0, 0, .1, h), (w - .1, 0, w, h), (0, h - .1, w, h)):
        bar(c, a, b, x1, y1, .08)
        bar(c, a + .03, b, x1 - .03, y1 - .03 if y1 == h and a == 0 and x1 == w else y1, .095)
    m = (w - .2) / 2
    for s in (0, 1):
        x0 = .1 + s * m
        bar(c, x0 + .004, .02, x0 + m - .004, h - .1, .04)
        for k, (a, b) in enumerate(((.05, .19), (.23, .60), (.64, .94))):
            y0, y1, X = .02 + (h - .12) * a, .02 + (h - .12) * b, x0 + m / 2
            for x2, y2, x3, y3 in ((x0 + .07, y0, x0 + m - .07, y0 + .02), (x0 + .07, y1 - .02, x0 + m - .07, y1),
                    (x0 + .07, y0, x0 + .09, y1), (x0 + m - .09, y0, x0 + m - .07, y1)):
                bar(c, x2, y2, x3, y3, .062)
            r = min(m * .32, (y1 - y0) * .42)
            for j in range(max(1, int((y1 - y0) / (2.1 * r)))):
                Y = y0 + (j + .5) * (y1 - y0) / max(1, int((y1 - y0) / (2.1 * r)))
                star(c, X, Y, r, .011, .045)
                ring(c, X, Y, r * .52, .011, .045)
                ball(c, X, Y, -.04, r * .24, 1, 1, .5)
                for q in range(8):
                    a2 = q * .7854 + .3927
                    ball(c, X + math.cos(a2) * r * .74, Y + math.sin(a2) * r * .74, -.04, .016)
    for s in (-1, 1):
        ring('#3a3630', w / 2 + s * .1, h * .46, .055, .010, .07, metal=1, rough=.4)
        ball('#3a3630', w / 2 + s * .1, h * .49, -.06, .035, 1, 1, .5, metal=1, rough=.4)


def door_studded(w, h):
    """Planks with iron studs and a rounded cover strip."""
    c = '#7a5232'
    for a, b, x1, y1 in ((0, 0, .11, h), (w - .11, 0, w, h), (0, h - .13, w, h)):
        bar(c, a, b, x1, y1, .08)
    n = 8
    for i in range(n):
        x = .11 + i * (w - .22) / n
        bar(pick(['#7a5232', '#72492b', '#835a38']), x + .003, 0, x + (w - .22) / n - .003, h - .13, .035)
    for y in (.25, .75, 1.25, 1.75):
        bar(c, .11, y, w - .11, y + .11, .052)
        for i in range(10):
            ball('#2e2a26', .17 + i * (w - .34) / 9, y + .055, -.052, .022, 1, 1, .7, metal=1, rough=.4)
    cyl('#5e3d22', w / 2, 0, -.04, .045, h - .13, n=16)
    for y in (.5, 1.0, 1.5):
        ball('#5e3d22', w / 2, y, -.04, .065, 1, .6, 1)


def louvres(w, h):
    """Folding shutter."""
    c = WHITE
    for a, b, x1, y1 in ((0, 0, .06, h), (w - .06, 0, w, h), (0, 0, w, .09), (0, h - .07, w, h), (0, h * .46, w, h * .46 + .06)):
        bar(c, a, b, x1, y1, .035)
    n = 24
    for i in range(n):
        y = .09 + i * (h - .16) / n
        prism(c, [(y, .03), (y + .012, .032), (y + (h - .16) / n + .004, .006), (y + (h - .16) / n, .002)], .06, w - .06)
    for y in (.25, h - .3):
        bar('#3a3c3d', w - .16, y, w, y + .025, .045)


def shutter(w, h):
    """Shutter of boards on two battens."""
    c = WHITE
    for i in range(4):
        bar(c, i * w / 4 + .003, 0, (i + 1) * w / 4 - .003, h, .022)
    for y in (.18, h - .28):
        bar(c, .02, y, w - .02, y + .10, .045)
    path(c, [(.06, .3), (w - .06, h - .3)], .03, .02)
    for y in (.23, h - .23):
        bar('#3a3c3d', w * .4, y - .012, w, y + .012, .05)


def cooler(w, h):
    """Outdoor unit of an air conditioner."""
    c = '#d7d6cf'
    bar(c, 0, 0, w, h, .05)
    bar(c, .015, .015, w - .015, h - .015, .065)
    X, Y, r = w * .38, h * .5, h * .40
    def make(bm, matrix):
        vs = [bm.verts.new(matrix @ Vector((X + math.cos(t) * r, Y + math.sin(t) * r, -.0655)))
            for t in np.linspace(0, 6.2832, 32, endpoint=False)]
        bm.faces.new(vs)
    shape('#1f2224', make, Matrix.Identity(4))
    for q in range(5):
        a = q * 1.2566
        path('#3b3f42', [(X + math.cos(a) * .04, Y + math.sin(a) * .04), (X + math.cos(a + .5) * r * .55, Y + math.sin(a + .5) * r * .55),
            (X + math.cos(a + .75) * r * .92, Y + math.sin(a + .75) * r * .92)], .035, .05)
    for k in range(1, 6):
        ring('#e2e1da', X, Y, r * k / 5.2, .0045, .085)
    for q in range(4):
        a = q * .7854
        path('#e2e1da', [(X - math.cos(a) * r, Y - math.sin(a) * r), (X + math.cos(a) * r, Y + math.sin(a) * r)], .005, .085)
    ball('#c9c8c0', X, Y, -.085, .045, 1, 1, .4)
    for i in range(9):
        bar('#8b8c88', w * .76, h * .2 + i * h * .065, w * .94, h * .2 + i * h * .065 + .012, .07)


def vent(w, h):
    c = '#c2c0b8'
    for a, b, x1, y1 in ((0, 0, .03, h), (w - .03, 0, w, h), (0, 0, w, .03), (0, h - .03, w, h)):
        bar(c, a, b, x1, y1, .04)
    bar('#17191a', .03, .03, w - .03, h - .03, .002)
    n = 7
    for i in range(n):
        y = .03 + i * (h - .06) / n
        prism(c, [(y, .034), (y + .008, .036), (y + (h - .06) / n * .8, .006), (y + (h - .06) / n * .72, .003)], .03, w - .03)


def meters(w, h):
    """Two gas meters and their pipes."""
    c = '#a9aaa4'
    for x in (w * .28, w * .72):
        bar(c, x - .12, h * .38, x + .12, h * .80, .16)
        cyl(c, x, h * .59, -.24, .085, .09, axis='z', n=20)
        cyl('#e9e7de', x, h * .59, -.246, .06, .02, axis='z', n=20)
        bar('#2a2c2d', x - .035, h * .60, x + .035, h * .635, .25)
        post('#8c8f8c', x - .07, h * .8, h, .018, .08)
        post('#8c8f8c', x + .07, h * .8, h * .92, .018, .08)
    path('#8c8f8c', [(w * .28 + .07, h * .92), (w, h * .92)], .018, .08)
    path('#8c8f8c', [(0, h * .2), (w, h * .2)], .024, .06)
    post('#8c8f8c', w * .5, 0, h, .022, .05)


def dish(w, h):
    """Satellite dish on an arm."""
    X, Y, r = w * .52, h * .54, w * .44
    def make(bm, matrix):
        rows = [[bm.verts.new(matrix @ Vector((X + math.cos(t) * r * q, Y + math.sin(t) * r * q * 1.04, -.24 - .10 * q * q)))
            for t in np.linspace(0, 6.2832, 28, endpoint=False)] for q in (.04, .3, .55, .8, 1)]
        for p, q in zip(rows, rows[1:]):
            for j in range(28):
                bm.faces.new((p[j], p[(j + 1) % 28], q[(j + 1) % 28], q[j])).smooth = True
        bm.faces.new(rows[0])
    shape('#d8d7d1', make, Matrix.Identity(4))
    path('#8d8f90', [(X - r * .1, Y - r * .95), (X + r * .05, Y)], .012, .40)
    bar('#c9c8c1', X - .02, Y - .05, X + .1, Y + .05, .5, .4)
    path('#8d8f90', [(X, Y), (X - .02, 0)], .02, .12)


GREENS = ['#4d6b38', '#5d7f43', '#3f5a30', '#6d8f4c', '#4a7040']


def foliage(x, y, r, n, sy=1., flowers=None, size=.045):
    for _ in range(n):
        a, q = rnd.uniform(0, 6.2832), r * math.sqrt(rnd.uniform(0, 1))
        X, Y = x + math.cos(a) * q, y + math.sin(a) * q * sy
        def make(bm, matrix, X=X, Y=Y):
            t, l, w = rnd.uniform(-1.2, 1.2), size * rnd.uniform(.8, 1.7), size * rnd.uniform(.3, .5)
            z = -rnd.uniform(.02, r)
            d = Vector((math.sin(t), math.cos(t), rnd.uniform(-.5, .5)))
            s = Vector((math.cos(t), -math.sin(t), rnd.uniform(-.6, .6)))
            o = Vector((X, Y, z))
            bm.faces.new([bm.verts.new(matrix @ p) for p in (o - d * l, o + s * w, o + d * l, o - s * w)])
        shape(pick(GREENS), make, Matrix.Identity(4), rough=.8)
    for _ in range(int(n * .10) if flowers else 0):
        a, q = rnd.uniform(0, 6.2832), r * math.sqrt(rnd.uniform(0, 1))
        ball(pick(flowers), x + math.cos(a) * q, y + math.sin(a) * q * sy, -r * 1.02, size * rnd.uniform(.35, .6), n=1)


RED = ['#c8323c', '#d8485a', '#b8283a', '#e06a7a']


def geraniums(w, h):
    """Window box in bloom."""
    prism('#8a4a36', [(0, .05), (0, .17), (.17, .20), (.17, .02)], .02, w - .02)
    for i in range(9):
        foliage(.08 + i * (w - .16) / 8, h * .55 + rnd.uniform(-.03, .03), .12, 55, 1., RED)
        foliage(.08 + i * (w - .16) / 8, h * .26, .08, 14, 1.2, RED)


def trailing(w, h):
    """Greenery hanging over an edge."""
    for i in range(11):
        x = .06 + i * (w - .12) / 10
        l = rnd.uniform(.35, .9) * h
        for k in range(int(l / .05)):
            foliage(x + math.sin(k * .7 + i) * .03, h - .05 - k * .05, .05 * (1 - k * .05 / l * .5), 9, 1.)


def pots(w, h):
    """Plants in pots on a balcony."""
    for i, (x, r, k) in enumerate(((.14, .09, .30), (.42, .12, .42), (.70, .08, .24), (.93, .10, .36))):
        x = x * w
        cyl(pick(['#a8623f', '#8f9494', '#c4b49c', '#4d5558']), x, 0, -.13, r * .75, r * 1.5, r, n=18)
        foliage(x, r * 1.5 + k * h * .9, r * 1.7, 110, k * h / (r * 1.1), RED if i == 0 else None)


# Outlines of clothes that hang from y = 0 and how long they are.
CLOTHES = {
    'shirt': [(.08, 0), (.32, 0), (.40, -.16), (.34, -.20), (.31, -.14), (.32, -.60), (.08, -.60), (.09, -.14), (.06, -.20), (0, -.16)],
    'trousers': [(.02, 0), (.30, 0), (.32, -.78), (.18, -.78), (.16, -.26), (.14, -.78), (0, -.78)],
    'towel': [(0, 0), (.34, 0), (.34, -.62), (0, -.62)],
    'sheet': [(0, 0), (.62, 0), (.62, -.79), (0, -.79)],
}


def laundry(w, h):
    """Clothes on a line, washed out and in folds."""
    path('#8d8f90', [(0, h - .03), (w, h - .035)], .006, .05)
    x = .06
    for i, (k, c) in enumerate((('shirt', '#e3e1da'), ('trousers', '#4c5a70'), ('towel', '#b9a68a'), ('shirt', '#8c4a42'),
        ('sheet', '#dcdcd8'),
                                ('shirt', '#8fa0ad'), ('trousers', '#3c3f42'))):
        out = CLOTHES[k]
        l = max(p for p, _ in out)

        def make(bm, matrix, out=out, x=x, i=i):
            piece = bmesh.new()
            piece.faces.new([piece.verts.new((p, y, 0)) for p, y in out])
            for q in range(1, int(max(p for p, _ in out) / .018)):
                bmesh.ops.bisect_plane(piece, geom=piece.verts[:] + piece.edges[:] + piece.faces[:], plane_co=(q * .018, 0, 0),
                    plane_no=(1, 0, 0))
            for q in (-.12, -.24, -.4):
                bmesh.ops.bisect_plane(piece, geom=piece.verts[:] + piece.edges[:] + piece.faces[:], plane_co=(0, q, 0), plane_no=(0, 1, 0))
            piece.verts.index_update()
            fold = [(.35 + min(-v.co.y / .4, 1)) * (.006 * math.sin(v.co.x * 37 + i * 2.1) + .003 * math.sin(v.co.x * 83 + v.co.y * 6 + i))
                for v in piece.verts]
            vs = [bm.verts.new(matrix @ Vector((x + v.co.x, h - .03 + v.co.y, -.06 - z))) for v, z in zip(piece.verts, fold)]
            for f in piece.faces:
                bm.faces.new([vs[v.index] for v in f.verts]).smooth = True
            piece.free()
        shape(c, make, Matrix.Identity(4), rough=.95)
        inner = .10 if k == 'shirt' else .05
        for p in (inner, l - inner):
            bar('#c9a56a', x + p - .008, h - .07, x + p + .008, h, .085, .05)
        x += l + .035


def guard(w, h):
    """Window grille with bellied bars."""
    k = dict(rough=.5, metal=.4)
    for y in (.03, h * .33, h * .66, h - .03):
        path(IRON, [(0, y), (w, y)], .010, .02, **k)
    n = 8
    for i in range(n + 1):
        path(IRON, [(.02 + i * (w - .04) / n, 0), (.02 + i * (w - .04) / n, h)], .008, .02, **k)
    for i in range(n):
        ring(IRON, .02 + (i + .5) * (w - .04) / n, h * .495, w / n * .42, .007, .02, **k)


def cartouche(w, h):
    """Shield with scrolls: over a door or a window."""
    X, Y = w / 2, h * .52
    lathe_ = [(0, .16), (.35, .15), (.7, .1), (1, .03)]
    ball(STONE, X, Y, 0, w * .24, 1, 1.25, .5, n=3)
    ring(STONE, X, Y, w * .26, .022, .03, 1.25)
    for s in (-1, 1):
        spiral(STONE, X + s * w * .33, Y + h * .17, w * .12, 1.5, -1.57, .018, .02, s)
        spiral(STONE, X + s * w * .30, Y - h * .22, w * .10, 1.5, 1.57, .018, .02, s)
        path(STONE, [(X + s * w * .33, Y + h * .17 - w * .12), (X + s * w * .38, Y - h * .05), (X + s * w * .30, Y - h * .22 + w * .1)],
            .018, .02)
    for i in range(5):
        a = 1.5708 + (i - 2) * .32
        ball(STONE, X + math.cos(a) * w * .30, Y + math.sin(a) * h * .38, -.02, .035, .7, 1.3, .7)


def lantern(w, h):
    """Paper lantern."""
    with at(w / 2, 0, 0):
        rings = ((.09, .22), (.16, .38), (.3, .46), (.55, .47), (.74, .42), (.86, .28), (.88, .22))
        lathe('#d8452c', [(y * h, r * w, r * w) for y, r in rings], n=28)
    for i in range(1, 11):
        y = .1 + i * .072
        cyl('#b03420', w / 2, y * h, 0, w * .475 * math.sqrt(1 - ((y - .48) / .47) ** 2 * .72), .006, n=28)
    cyl('#1c1c1c', w / 2, .04 * h, 0, w * .24, .06 * h, n=24)
    cyl('#1c1c1c', w / 2, .87 * h, 0, w * .24, .06 * h, n=24)
    bar('#1c1c1c', w * .485, .93 * h, w * .515, h, .01)


# --- painted patterns -------------------------------------------------------------------------------------------------
def coords(w, h):
    x = (np.arange(w) + .5) / SCALE
    y = (h - np.arange(h) - .5) / SCALE
    return np.meshgrid(x, y)


def soft(d, w=.7 / SCALE):
    return np.clip(.5 - d / (2 * w), 0, 1)[..., None]


def azulejo(c, n, w, h):
    """Blue and white tiles, two make a flower."""
    x, y = coords(w, h)
    s = .16
    u, v = x % s - s / 2, y % s - s / 2
    a = np.arctan2(v, u)
    r = np.hypot(u, v)
    ground = np.broadcast_to(lin('#e9ecec'), c.shape).copy()
    blue, deep, gold = lin('#2f5fa8'), lin('#1c3a78'), lin('#d3a03a')
    ground = mix(ground, blue, soft(r - s * (.27 + .11 * np.cos(4 * a))))
    ground = mix(ground, lin('#e9ecec'), soft(r - s * (.17 + .06 * np.cos(4 * a))))
    ground = mix(ground, gold, soft(r - s * .085))
    q = np.hypot(np.abs(u) - s / 2, np.abs(v) - s / 2)
    ground = mix(ground, deep, soft(np.abs(q - s * .26) - s * .035))
    ground = mix(ground, blue, soft(q - s * .15))
    edge = s / 2 - np.maximum(np.abs(u), np.abs(v))
    ground = mix(ground, lin('#b9b2a2'), soft(edge - .0035))
    n[..., 0] += np.where(edge < .009, np.sign(u) * (np.abs(u) > np.abs(v)) * .35, 0)
    n[..., 1] += np.where(edge < .009, np.sign(v) * (np.abs(v) >= np.abs(u)) * .35, 0)
    for k, yy in enumerate((0, h / SCALE)):
        ground = mix(ground, deep, soft(np.abs(y - yy) - .02))
    return ground


def majolica(c, n, w, h):
    """Glazed band of stars and leaves in blue, turquoise and white."""
    x, y = coords(w, h)
    H = h / SCALE
    s = .4
    u, v = (x + s / 2) % s - s / 2, y - H / 2
    r, a = np.hypot(u, v), np.arctan2(v, u)
    out = np.broadcast_to(lin('#173a86'), c.shape).copy()
    wave = .055 * np.sin(x * 2 * np.pi / s * 1) * 1.0
    for sign in (-1, 1):
        d = np.abs(v - sign * (.10 + .05 * np.cos(x * 2 * np.pi / s))) - .008
        out = mix(out, lin('#2fb0b4'), soft(d))
    for q, col, rad, amp in ((8, '#eef0ea', .118, .022), (8, '#1f9aa8', .098, .02), (8, '#173a86', .066, .012), (8, '#e3b23c', .040, .008)):
        out = mix(out, lin(col), soft(r - rad - amp * np.cos(q * a)))
    u2 = x % s - s / 2
    r2, a2 = np.hypot(u2, v), np.arctan2(v, u2)
    for q, col, rad, amp in ((4, '#eef0ea', .062, .03), (4, '#1f9aa8', .044, .024), (4, '#e3b23c', .018, .0)):
        out = mix(out, lin(col), soft(r2 - rad - amp * np.cos(q * a2)))
    edge = H / 2 - np.abs(v)
    out = mix(out, lin('#eef0ea'), soft(np.abs(edge - .062) - .006))
    out = mix(out, lin('#1f9aa8'), soft(edge - .05))
    saw = np.abs((x % .08) - .04)
    out = mix(out, lin('#eef0ea'), soft(edge - .012 - saw * .7) * soft(-(edge - .004)))
    j = .2
    m = np.minimum(np.abs((x + j / 2) % j - j / 2), np.abs((v + j / 2) % j - j / 2))
    out = mix(out, lin('#6f6a58'), soft(m - .0022) * .75)
    return out


def glazed(c, n, w, h):
    """Small upright tiles."""
    x, y = coords(w, h)
    s, t = .0625, .1
    i, j = np.floor(x / s), np.floor(y / t)
    u, v = x - (i + .5) * s, y - (j + .5) * t
    e = np.minimum(s / 2 - np.abs(u), t / 2 - np.abs(v))
    f = np.modf(np.sin(i * 12.9898 + j * 78.233) * 43758.5453)[0]
    out = np.broadcast_to(lin('#e4e2dc'), c.shape) * (1 + f[..., None] * .10)
    n[..., 0] += np.where(e < .007, np.sign(u) * (s / 2 - np.abs(u) < .007) * .4, 0) + f * .02
    n[..., 1] += np.where(e < .007, np.sign(v) * (t / 2 - np.abs(v) < .007) * .4, 0)
    return mix(out, lin('#8b867c'), soft(e - .003))


def fired(c, n, w, h):
    """No two roof tiles came out of the kiln alike."""
    x, y = coords(w, h)
    i = np.floor(x / LONG * round(LONG / TILE[0]))
    j = np.floor(y / (h / SCALE) * round(h / SCALE / TILE[1]))
    return c * (1 + .22 * np.modf(np.sin(i * 12.9898 + j * 78.233) * 43758.5453)[0])[..., None]


# --- weather ----------------------------------------------------------------------------------------------------------
FIELDS = [noise(SIZE, 1, 60, 900, .7), noise(SIZE, 2, 4, 60, 1.2), noise(SIZE, 3, 60, 700, .6, (1, .05))]


def aged(c, ao, n, seed, dirt=.5, streak=.35, chips=0., rust=0.):
    h, w = ao.shape
    grain, blot, run = (np.roll(f, seed * 211, 0)[:h, :w] for f in FIELDS)
    k = 1 + .05 * grain + .07 * blot
    c = c * k[..., None]
    c = c * mix(np.array([.42, .38, .33]), 1, np.clip(1 - dirt * (1 - ao) * 1.6, 0, 1)[..., None])
    c = c * (1 - streak * .45 * step(.3, 2.2, run))[..., None]
    if chips:
        c = mix(c, lin('#6d6a62'), (step(2.0, 2.3, grain + blot * .8) * chips)[..., None])
    if rust:
        c = mix(c, lin('#7a4126') * (.8 + .2 * grain[..., None]), (step(.7, 1.9, blot + run * .6) * rust)[..., None])
    return c


# name: builder, height, weather, painter
STRIPS = {
    'stone': (stone, .40, dict(dirt=.6, streak=.4)),
    'mod': (mod, .50, dict(dirt=.7, streak=.3)),
    'frieze': (frieze, .45, dict(dirt=.7, streak=.3)),
    'press': (press, .95, dict(dirt=.7, streak=.4, chips=.7, rust=.25)),
    'soldier': (soldier, .40, dict(dirt=.5, streak=.3)),
    'zanjira': (zanjira, .50, dict(dirt=.5, streak=.2)),
    'azulejo': (painted, .32, dict(dirt=.4, streak=.15), azulejo),
    'majolica': (painted, .60, dict(dirt=.4, streak=.15), majolica),
    'glazed': (painted, .30, dict(dirt=.4, streak=.35), glazed),
    'concrete': (concrete, .40, dict(dirt=.6, streak=.7)),
    'paint': (paint, .30, dict(dirt=.5, streak=.25, chips=.5)),
    'metal': (paint, .20, dict(dirt=.5, streak=.35)),
    'panel': (panel, .50, dict(dirt=.6, streak=.25, chips=.5)),
    'scrolls': (scrolls, 1.0, dict(dirt=.3, streak=0., rust=.12)),
    'bars': (bars, 1.0, dict(dirt=.3, streak=0., rust=.2)),
    'balusters': (balusters, .80, dict(dirt=.7, streak=.35)),
    'cloth': (cloth, .50, dict(dirt=.4, streak=.3)),
    'valance': (valance, .25, dict(dirt=.4, streak=.3)),
    'slats': (slats, .48, dict(dirt=.6, streak=.6, rust=.1)),
    'corrugated': (corrugated, .50, dict(dirt=.5, streak=.5, rust=.55)),
    'planks': (planks, .30, dict(dirt=.5, streak=.4)),
    'kawara': (kawara, .94, dict(dirt=.6, streak=.3), fired),
    'panjara': (panjara, 1.0, dict(dirt=.4, streak=.3)),
    'mashrabiya': (mashrabiya, 1.0, dict(dirt=.4, streak=.2)),
    'aivan': (aivan, 1.0, dict(dirt=.5, streak=.3)),
    'carved': (carved, .30, dict(dirt=.7, streak=.3)),
    'sunpanel': (sunpanel, .90, dict(dirt=.6, streak=.7)),
}
# name: builder, width, height, px per metre, weather
CELLS = {
    'door-paris': (door_paris, 1.50, 2.90, 128, dict(dirt=.7, streak=.2, chips=.25)),
    'door-glazed': (door_glazed, 1.15, 2.70, 128, dict(dirt=.7, streak=.2, chips=.25)),
    'door-stoop': (door_brownstone, 1.50, 2.70, 128, dict(dirt=.7, streak=.2, chips=.25)),
    'door-steel': (door_steel, 1.05, 2.20, 128, dict(dirt=.7, streak=.6, rust=.15)),
    'door-modern': (door_modern, 1.05, 2.60, 128, dict(dirt=.5, streak=.2)),
    'door-carved': (door_carved, 1.60, 2.60, 128, dict(dirt=.8, streak=.3)),
    'door-studded': (door_studded, 1.50, 2.30, 128, dict(dirt=.8, streak=.4)),
    'louvres': (louvres, .55, 1.70, 160, dict(dirt=.7, streak=.3, chips=.4)),
    'shutter': (shutter, .55, 1.50, 160, dict(dirt=.7, streak=.4, chips=.6)),
    'cooler': (cooler, .82, .56, 200, dict(dirt=.6, streak=.5, rust=.1)),
    'vent': (vent, .50, .34, 200, dict(dirt=.7, streak=.4, rust=.15)),
    'meters': (meters, .80, .72, 160, dict(dirt=.7, streak=.4, rust=.15)),
    'dish': (dish, .76, .76, 200, dict(dirt=.4, streak=.4, rust=.2)),
    'geraniums': (geraniums, 1.15, .46, 200, dict(dirt=.7, streak=0.)),
    'trailing': (trailing, 1.10, .60, 200, dict(dirt=.7, streak=0.)),
    'pots': (pots, 1.20, .70, 200, dict(dirt=.7, streak=0.)),
    'laundry': (laundry, 3.10, .86, 160, dict(dirt=.3, streak=0.)),
    'guard': (guard, 1.10, 1.10, 160, dict(dirt=.3, streak=0., rust=.25)),
    'cartouche': (cartouche, .80, .70, 200, dict(dirt=.8, streak=.3)),
    'lantern': (lantern, .42, .56, 200, dict(dirt=.2, streak=0.)),
}
# px per metre of the strips, strips, cells
SHEETS = {
    'west': (160, ['stone', 'mod', 'frieze', 'press', 'soldier', 'azulejo', 'concrete', 'paint', 'metal', 'panel', 'scrolls', 'bars',
        'balusters', 'cloth', 'valance', 'slats', 'corrugated', 'planks'],
             ['door-paris', 'door-glazed', 'door-stoop', 'door-steel', 'door-modern', 'louvres', 'shutter', 'cooler', 'vent', 'meters',
                 'dish', 'geraniums', 'trailing', 'pots', 'laundry', 'guard', 'cartouche']),
    'east': (128, ['stone', 'zanjira', 'majolica', 'glazed', 'concrete', 'paint', 'metal', 'panel', 'bars', 'panjara', 'mashrabiya',
        'aivan', 'carved', 'sunpanel', 'cloth', 'slats', 'corrugated', 'planks', 'kawara'],
             ['door-carved', 'door-studded', 'door-glazed', 'door-steel', 'door-modern', 'cooler', 'vent', 'meters', 'dish', 'pots',
                 'laundry', 'guard', 'lantern', 'trailing']),
}


def views():
    """Materials that show one property of a surface instead of its light."""
    white = bpy.data.materials.new('white')
    white.use_nodes = True
    white.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.7, .7, .7, 1)
    white.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
    seen = []
    for output, k, d in (('Normal', (.5, .5, .5), (.5, .5, .5)), ('Position', (0, -1, 0), (.5, .5, .5))):
        m = bpy.data.materials.new(output)
        m.use_nodes = True
        t = m.node_tree
        g = t.nodes.new('ShaderNodeNewGeometry')
        a = t.nodes.new('ShaderNodeVectorMath')
        a.operation = 'MULTIPLY_ADD'
        a.inputs[1].default_value = k
        a.inputs[2].default_value = d
        e = t.nodes.new('ShaderNodeEmission')
        t.links.new(g.outputs[output], a.inputs[0])
        t.links.new(a.outputs[0], e.inputs[0])
        t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0])
        seen.append(m)
    return white, *seen


def plain(on):
    """Shows the bare colour of every material, or puts its light back."""
    for m in mats.values():
        t = m.node_tree
        b, o = t.nodes['Principled BSDF'], t.nodes['Material Output']
        e = t.nodes.get('bare') or t.nodes.new('ShaderNodeEmission')
        e.name = 'bare'
        s = b.inputs['Base Color']
        if s.links:
            t.links.new(s.links[0].from_socket, e.inputs[0])
        else:
            e.inputs[0].default_value = s.default_value
        t.links.new((e if on else b).outputs[0], o.inputs[0])


WHITE_VIEW, NORMAL_VIEW, DEPTH_VIEW = views()


def take(names, wide):
    """Colour, normal, open sky and cut-out of parts that stand beside and above each other with room between them."""
    global rnd
    place, x, y, high = {}, 0, ROOM, 0
    for k in names:
        build, w, h, size = (STRIPS[k][0], LONG, STRIPS[k][1], 1) if k in STRIPS else (*CELLS[k][:3], CELLS[k][3] / SCALE)
        W, H = round(w * size * SCALE), round(h * size * SCALE)
        if x + W > wide:
            x, y, high = 0, y + high + ROOM, 0
        place[k] = (x, y, W, H)
        rnd = np.random.default_rng(sum(map(ord, k)))
        with at(x / SCALE, y / SCALE, 0, 0, size):
            build(h) if k in STRIPS else build(w, h)
        x, high = x + W + ROOM, max(high, H)
    y += high + ROOM
    finish()
    c = bpy.data.cameras.new('c')
    o = bpy.data.objects.new('c', c)
    SC.collection.objects.link(o)
    o.rotation_euler = (math.radians(90), 0, 0)
    o.location = (wide / SCALE / 2, -4, y / SCALE / 2)
    c.type, c.ortho_scale, c.clip_start = 'ORTHO', max(wide, y) / SCALE, .1
    SC.camera = o
    bg = world.node_tree.nodes['Background'].inputs
    layer = SC.view_layers[0]
    bg[0].default_value, bg[1].default_value = (1, 1, 1, 1), 0
    plain(True)
    a = shoot(wide, y, True, 16, False)
    layer.material_override = NORMAL_VIEW
    n = shoot(wide, y, True, 16, False)
    layer.material_override = DEPTH_VIEW
    d = shoot(wide, y, True, 16, False)
    layer.material_override = WHITE_VIEW
    bg[1].default_value = 1
    s = shoot(wide, y, True, 64)
    layer.material_override = None
    clear()
    al = np.clip(a[..., 3], 0, 1)
    k = np.maximum(al, .02)[..., None]
    v = n[..., :3] / k * 2 - 1
    # A straight view does not see the sides of what stands out: every step of depth gets a slope instead.
    d = np.where(al > .5, d[..., 1] / k[..., 0], .45)
    slope = [np.clip((np.roll(d, -1, i) - np.roll(d, 1, i)) * SCALE * .22, -.8, .8) for i in (1, 0)]
    v = np.dstack([v[..., 0] - slope[0], v[..., 2] + slope[1], np.maximum(-v[..., 1], .05)])
    v = np.where(al[..., None] > .1, v / np.linalg.norm(v, axis=-1, keepdims=True), [0, 0, 1])
    pics = np.clip(a[..., :3] / k, 0, 1), v, np.clip(s[..., 0] / k[..., 0] / .72, 0, 1), al
    return {name: [q[y - Y - H:y - Y, X:X + W] for q in pics] for name, (X, Y, W, H) in place.items()}


def spread(c, al, rounds=24):
    """Carries colours outwards into what is cut away, so that small mip levels keep them."""
    c, w = c * (al[..., None] > .5), (al > .5).astype(np.float32)
    for _ in range(rounds):
        s = sum(np.roll(np.roll(c, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1))
        k = sum(np.roll(np.roll(w, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1))
        fill = (w == 0) & (k > 0)
        c = np.where(fill[..., None], s / np.maximum(k, 1)[..., None], c)
        w = np.where(fill, 1, w)
    return np.where(w[..., None] > 0, c, c.sum((0, 1)) / max(w.sum(), 1))


def finished(name, pic, seed):
    c, n, ao, al = pic
    spec = STRIPS.get(name) or CELLS[name]
    if len(spec) == 4 and name in STRIPS:
        n = n.copy()
        c = spec[3](c, n, c.shape[1], c.shape[0])
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
    c = aged(c, ao, n, seed, **spec[2 if name in STRIPS else 4])
    if al.min() < .5:
        c = spread(c, al)
    return c * (.45 + .55 * ao[..., None]), n, ao, al


def sheet(name):
    global SCALE, LONG
    SCALE, strips, cells = SHEETS[name]
    LONG = SIZE / SCALE
    pics = {**take(strips, SIZE), **take(cells, 2560)}
    col = np.zeros((SIZE, SIZE, 4), np.float32)
    nor = np.zeros((SIZE, SIZE, 3), np.float32)
    nor[...] = (.5, .5, 1)
    where = {}
    y = 0

    def lay(k, x, y, pic, wide):
        c, n, ao, al = pic
        h, w = al.shape
        pad = lambda a: np.pad(a, [(GAP, GAP), (0, 0) if wide else (GAP, GAP)] + [(0, 0)] * (a.ndim - 2), 'edge')
        col[y:y + h + 2 * GAP, x:x + w + (0 if wide else 2 * GAP)] = np.dstack([srgb(pad(c)), pad(al)])
        nor[y:y + h + 2 * GAP, x:x + w + (0 if wide else 2 * GAP)] = np.dstack([pad(n)[..., :2] * .5 + .5, pad(ao)])
        x0 = x if wide else x + GAP
        size = (LONG, STRIPS[k][1]) if wide else CELLS[k][1:3]
        where[k] = [round(v, 5) for v in (x0 / SIZE, 1 - (y + GAP + h) / SIZE, (x0 + w) / SIZE, 1 - (y + GAP) / SIZE)] + list(size)

    for i, k in enumerate(strips):
        h = round(STRIPS[k][1] * SCALE)
        lay(k, 0, y, finished(k, pics[k], 50 + i), True)
        y += h + 2 * GAP
    # Every cell goes where it ends up highest on the sheet, tall ones first.
    floor = np.full(SIZE, y)
    for i, k in enumerate(sorted(cells, key=lambda q: -CELLS[q][2] * CELLS[q][3])):
        w, h = (round(CELLS[k][j] * CELLS[k][3]) + 2 * GAP for j in (1, 2))
        x = min(range(0, SIZE - w + 1, 4), key=lambda q: floor[q:q + w].max())
        top = int(floor[x:x + w].max())
        assert top + h <= SIZE, f'{name}: no room for {k}: {top + h}'
        floor[x:x + w] = top + h
        lay(k, x, top, finished(k, pics[k], 90 + i), False)
    print('SHEET', name, 'strips to', y, 'cells to', int(floor.max()), flush=True)
    return col, nor, where


folder = Path(ARGS[0]) if ARGS else None
for name in ARGS[1:] or SHEETS:
    col, nor, where = sheet(name)
    if folder:
        png(folder / f'fronts-{name}-c.png', mix(np.array([.25, .3, .36]), col[..., :3], col[..., 3:]))
        png(folder / f'fronts-{name}-n.png', nor)
    webp(OUT / f'fronts-{name}-c.webp', col, 84)
    webp(OUT / f'fronts-{name}-n.webp', nor, 80)
    (OUT / f'fronts-{name}.json').write_text(json.dumps(where, separators=(',', ':')))
