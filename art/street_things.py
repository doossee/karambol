"""Furniture, signs, works, stalls and race-day things of the streets for art/street.py. The front of everything looks along +z.

Pieces with a part number are shown only where the game asks for them (bit part - 1 of the flags), so one model gives many variants.
"""
import math

import numpy as np

import street_kit as kit
from street_kit import look

TAU = math.tau
IRON, GREEN, STEEL, CHROME = look('iron', '#1b1e20'), look('iron', '#14301f'), look('steel', '#8f959a'), look('chrome', '#c9cdd0')
BLACK, DARK, GREY = look('satin', '#141617'), look('matte', '#0c0d0e'), look('satin', '#7d8387')
PLANK, STONE, CONCRETE = look('wood', '#a98a62'), look('stone', '#c9c0ae'), look('stone', '#a9a8a2')
LAMP, GLASS, WHITE = look('lamp', '#f4e6c8'), look('glass', '#dfe9ea'), look('satin', '#e4e4df')
A = look('tint')
box, cyl, tube, lathe, ball, prism, label = kit.box, kit.cyl, kit.tube, kit.lathe, kit.ball, kit.prism, kit.label


def pic(cell, part=0, kind='print', col='#ffffff'):
    return look(kind, col, part, cell)


def around(f, n, r=0):
    """n turned copies of what f(k) makes, on a circle."""
    out = []
    for k in range(n):
        for o in f(k):
            out.append(kit.move(kit.move(o, 0, 0, r), ry=k * TAU / n))
    return out


def sides(*objs):
    """Objects and their mirror images left and right."""
    out = []
    for o in objs:
        out += [o, kit.move(kit.put(o.data.copy()), s=(-1, 1, 1))]
    return out


def frame(w, h, m, at=(0, 0, 0), t=.04, d=.04):
    """A standing rectangle of bars."""
    x, y, z = at
    return [box(t, h, d, m, (x + s * (w - t) / 2, y, z), .004) for s in (-1, 1)] + [box(w, t, d, m, (x, y + k, z), .004) for k in (0, h - t)]


# --- light
def lantern(at, h=.46, r=.21):
    x, y, z = at
    out = [lathe([(.06, 0), (r * .66, .05), (r * .70, .09), (r * .60, .10)], IRON, 6, at), lathe([(r * .62, 0), (r * .98, h)], LAMP, 6, (x, y + .09, z)), lathe([(r * 1.18, 0), (r * 1.12, .05), (r * .72, .16), (r * .34, .24), (r * .28, .32), (.03, .36), (.045, .42), (1e-4, .47)], IRON, 6, (x, y + h + .08, z))]
    for k in range(6):
        a = (k + 0) * TAU / 6
        out.append(tube([(x + math.cos(a) * r * .64, y + .09, z + math.sin(a) * r * .64), (x + math.cos(a) * r * 1.0, y + .09 + h, z + math.sin(a) * r * 1.0)], .012, IRON, 4))
    return out


def lamp():
    out = [box(.62, .10, .62, STONE, (0, 0, 0), .01), lathe([(.27, 0), (.27, .10), (.20, .16), (.17, .50), (.21, .58), (.21, .64), (.13, .72), (.10, 1.05), (.12, 1.10), (.075, 1.18), (.062, 3.30), (.09, 3.36), (.055, 3.46), (.045, 3.95), (.08, 4.0), (1e-4, 4.14)], IRON, 14, (0, .10, 0))]
    out += around(lambda k: [tube([(0, .72, .20), (0, 1.1, .10)], .02, IRON, 5)], 4)
    for s in (-1, 1):
        out.append(tube(kit.curve([(0, 3.28, 0), (s * .28, 3.16, 0), (s * .56, 3.28, 0), (s * .74, 3.52, 0), (s * .84, 3.62, 0)], 4), .026, IRON, 7))
        out.append(tube(kit.curve([(s * .10, 3.60, 0), (s * .34, 3.58, 0), (s * .40, 3.40, 0), (s * .26, 3.34, 0), (s * .24, 3.44, 0)], 4), .014, IRON, 5))
        out += lantern((s * .84, 3.60, 0))
    return out


def mast():
    c = look('steel', '#6f767b')
    out = [box(.52, .06, .52, CONCRETE, (0, 0, 0), .01), lathe([(.125, 0), (.125, 1.25), (.105, 1.32), (.055, 8.6)], c, 12, (0, .04, 0)), box(.13, .52, .02, look('steel', '#5b6165'), (0, .50, .118), .006), lathe([(.17, 0), (.17, .03), (.13, .05)], c, 12, (0, .04, 0))]
    out.append(tube(kit.curve([(0, 8.45, 0), (0, 8.95, .12), (0, 9.2, .55), (0, 9.28, 1.25)], 5), [.055, .054, .052, .05, .05, .048, .046, .045, .044, .043, .042, .041, .04, .04, .04, .04], c, 8))
    out.append(prism(kit.rounded([(-.155, .9), (.155, .9), (.19, 1.5), (.13, 1.98), (-.13, 1.98), (-.19, 1.5)], .06, 3), look('satin', '#3c4245'), 9.25, 9.34, 'xz', .015))
    out += [box(.27, .02, .62, LAMP, (0, 9.235, 1.56), 0), cyl(.035, .06, BLACK, (0, 9.34, 1.1), 8)]
    out += [box(.045, .09, .012, look('print', '#ffffff', 0, 'tag'), (0, 1.75, .108), 0), lathe([(.118, 0), (.118, .05)], STEEL, 12, (0, 3.2, 0))]
    return out


def twin():
    """A double lamp on a tall slender post, for sea fronts and boulevards."""
    c = look('iron', '#d8d9d4')
    out = [lathe([(.26, 0), (.26, .5), (.20, .58), (.10, .75), (.055, 6.4), (1e-4, 6.6)], c, 12), lathe([(.13, 0), (.10, .06)], c, 12, (0, 5.2, 0))]
    for s in (-1, 1):
        out += [tube(kit.curve([(0, 5.7, 0), (s * .4, 5.95, 0), (s * .8, 5.9, 0)], 5), .024, c, 6), ball(.20, LAMP, (s * .82, 5.72, 0), 14, 9), lathe([(.21, 0), (.12, .07), (1e-4, .09)], c, 12, (s * .82, 5.83, 0))]
    return out


# --- signals and signs
def visor(x, y, z, r=.118, l=.20):
    g = []
    for t in (0, 1):
        g.append([(x + math.cos(a) * r, y + math.sin(a) * r - t * .02, z + t * l * (.45 + .55 * max(0, math.sin(a)))) for a in np.linspace(-.35, math.pi + .35, 11)])
    return kit.sheet(g, look('satin', '#0e0f10'))


def head(x, y, z, col='#17191a', board=False, three=('sigR', 'sigA', 'sigG'), r=.105, back=0):
    """A signal head; (x, y, z) is the middle of its lower edge."""
    n = len(three)
    h = .30 * n + .02
    m = look('satin', col)
    out = [box(.31, h, .17, m, (x, y, z), .03, 2)]
    if board:
        out += [box(.62, h + .30, .012, look('matte', '#0c0d0d'), (x, y - .15, z - .04), 0)] + frame(.64, h + .32, look('satin', '#e8e8e2'), (x, y - .16, z - .035), .028, .012)
    for k, q in enumerate(three):
        cy = y + h - .16 - .30 * k
        out += [lathe([(r * 1.12, 0), (r * 1.10, .02), (r * .98, .022)], look('satin', '#0e0f10'), 16, (x, cy, z + .085), 'z'), lathe([(r, 0), (r * .7, .022), (1e-4, .032)], look(q, {'sigR': '#7a100b', 'sigA': '#7a4a08', 'sigG': '#0a5c38'}[q]), 16, (x, cy, z + .088), 'z'), visor(x, cy, z + .085)]
    return out


def walker(x, y, z, ry=0):
    out = [box(.30, .60, .14, look('satin', '#17191a'), (0, 0, 0), .025, 2)]
    for k, q in enumerate(('sigR', 'sigG')):
        out += [box(.21, .21, .012, look(q, {'sigR': '#6a100b', 'sigG': '#0a4c30'}[q], 0, 'walk'), (0, .335 - .275 * k, .072), .004), box(.25, .02, .14, look('satin', '#0e0f10'), (0, .555 - .275 * k, .13), 0)]
    return [kit.move(o, x, y, z, ry=ry) for o in out]


def signal():
    p = look('iron', '#3a4043')
    out = [lathe([(.16, 0), (.16, .03), (.09, .06), (.085, .9), (.060, .98), (.055, 3.42), (.03, 3.46), (1e-4, 3.47)], p, 12)]
    out += head(0, 2.42, .17, board=True) + [box(.05, .04, .12, p, (0, y, .07), 0) for y in (2.52, 3.22)]
    out += walker(.0, 1.95 - .30, .16, 0) + walker(-.16, 2.20, -.02, -math.pi / 2)
    out += [box(.10, .17, .07, look('satin', '#c9a21a'), (0, 1.05, .09), .012), cyl(.022, .02, CHROME, (0, 1.12, .125), 10, 'z')]
    return out


def mastarm(s=-1):
    """A tall mast with an arm over the road that carries three heads."""
    p = look('iron', '#4a5154')
    out = [box(.62, .10, .62, CONCRETE, (0, 0, 0), .01), lathe([(.20, 0), (.20, .6), (.15, .72), (.10, 7.6), (1e-4, 7.7)], p, 8, (0, .08, 0))]
    out.append(tube(kit.curve([(0, 5.55, 0), (s * 1.2, 5.92, 0), (s * 4.0, 6.18, 0), (s * 7.4, 6.24, 0)], 4), list(np.linspace(.085, .045, 13)), p, 8))
    out.append(tube([(0, 7.1, 0), (s * 2.2, 6.10, 0)], .018, p, 5))
    for x in (2.9, 5.0, 7.1):
        out += head(s * x, 5.02, .06, '#c8961a') + [tube([(s * x, 6.2, 0), (s * x, 5.9, .06)], .025, p, 5)]
    out += [tube(kit.curve([(0, 7.6, 0), (s * .5, 8.35, 0), (s * 1.8, 8.6, 0)], 4), .04, p, 7), box(.62, .11, .26, look('satin', '#8b9195'), (s * 2.05, 8.55, 0), .03, 2), box(.46, .02, .18, LAMP, (s * 2.05, 8.535, 0), 0)]
    out += [box(1.5, .36, .03, look('satin', '#0f5a35'), (s * 1.55, 5.45, .06), .01), label(1.46, .33, pic('street'), (s * 1.55, 5.465, .077)), label(1.46, .33, pic('street'), (s * 1.55, 5.465, .043), ry=math.pi)]
    out += walker(0, 2.45, .20) + [box(.26, .42, .2, GREY, (0, 1.35, -.2), .02), box(.10, .17, .07, look('satin', '#c9a21a'), (0, 1.05, .17), .012)]
    return out


def sign():
    """A post with one of six plates: 1 speed, 2 no entry, 3 warning, 4 stop, 5 parking, 6 a second small plate below."""
    out = [cyl(.030, 3.05, STEEL, (0, 0, 0), 9), lathe([(.07, 0), (.05, .05), (.03, .08)], STEEL, 9)]
    back = lambda poly, part: prism(poly, look('steel', '#8b9094', part), .034, .042, 'xy')
    disc = kit.circle(.325, 0, 2.62, 22)
    for part, cell in ((1, 'speed'), (2, 'noentry')):
        out += [back(disc, part), label(.65, .65, pic(cell, part), (0, 2.295, .044))]
    tri = kit.rounded([(-.45, 2.28), (.45, 2.28), (0, 3.05)], .06, 3)
    out += [back(tri, 3), label(.90, .78, pic('warn', 3), (0, 2.27, .044))]
    octo = [(math.cos((k + .5) * TAU / 8) * .37, 2.64 + math.sin((k + .5) * TAU / 8) * .37) for k in range(8)]
    out += [back(octo, 4), label(.74, .74, pic('stopsign', 4), (0, 2.27, .044))]
    out += [back(kit.rect(.60, .60, 0, 2.32, .05), 5), label(.60, .60, pic('parking', 5), (0, 2.32, .044)), back(kit.rect(.60, .24, 0, 2.03, .03), 6), label(.58, .22, pic('tag', 6), (0, 2.04, .044))]
    return out


def plate():
    """Name plates of the street on a post: 1 one flat plate, 2 two crossed blades on top."""
    p = look('iron', '#2a3130')
    out = [cyl(.036, 3.0, p, (0, 0, 0), 9), lathe([(.09, 0), (.08, .16), (.045, .22)], p, 9), lathe([(.045, 0), (.05, .04), (1e-4, .09)], p, 9, (0, 3.0, 0))]
    out += [box(.94, .50, .025, look('satin', '#dcdcd6', 1), (0, 2.42, .05), .008), label(.90, .46, pic('street', 1), (0, 2.44, .064)), label(.90, .46, pic('street', 1), (0, 2.44, .036), ry=math.pi)]
    for k, ry in enumerate((0, math.pi / 2)):
        out += [box(.92, .24, .016, look('satin', '#e6e6e0', 2), (0, 2.66 + k * .27, 0), .004, ry=ry)]
        out += [kit.move(label(.90, .22, pic('street', 2), (0, 2.67 + k * .27, .010)), ry=ry + q) for q in (0, math.pi)]
    return out


def direct():
    """A wide board with places and arrows on two posts."""
    out = [cyl(.055, 4.1, STEEL, (s * 1.15, 0, 0), 9) for s in (-1, 1)] + [box(3.3, 1.55, .04, look('steel', '#8b9094'), (0, 2.45, .075), .02), label(3.26, 1.50, pic('direct'), (0, 2.475, .0965))]
    out += [box(3.0, .06, .05, STEEL, (0, y, .04), 0) for y in (2.75, 3.65)]
    return out


def cabinet():
    c = look('tint')
    out = [box(.86, .10, .38, CONCRETE, (0, 0, 0), .01), box(.80, 1.16, .34, c, (0, .10, 0), .02, 2), box(.86, .05, .40, c, (0, 1.25, 0), .012)]
    out += [box(.008, 1.04, .01, DARK, (0, .16, .170), 0), box(.03, .13, .025, STEEL, (.06, .66, .175), .005)]
    out += [box(.24, .012, .01, DARK, (s * .2, 1.02 + k * .035, .170), 0) for s in (-1, 1) for k in range(4)]
    out += [label(.30, .22, pic('sticker', 1), (-.20, .62, .174), rz=.06), label(.16, .12, pic('sticker', 2), (.22, .45, .174), rz=-.1), label(.12, .12, pic('tag'), (.24, .86, .174)), label(.34, .25, pic('sticker', 2), (.405, .5, 0), ry=math.pi / 2)]
    return out


# --- seats, bins, posts, greenery
def bench():
    """A double bench of cast iron and green boards."""
    g = look('satin', '#27432f')
    out = []
    for x in (-.86, .86):
        out += [tube(kit.curve([(x, 0, .40), (x, .22, .30), (x, .42, .34), (x, .43, .02), (x, .86, 0)], 4), .024, IRON, 6), tube(kit.curve([(x, 0, -.40), (x, .22, -.30), (x, .42, -.34), (x, .43, -.02)], 4), .024, IRON, 6), box(.05, .02, .86, IRON, (x, 0, 0), .004), tube(kit.curve([(x, .62, .03), (x, .66, .22), (x, .56, .34), (x, .43, .36)], 4), .018, IRON, 5)]
    for s in (-1, 1):
        out += [box(2.2, .032, .085, g, (0, .44, s * z), .008) for z in (.10, .20, .30, .39)]
    return out + [box(2.2, .085, .030, g, (0, y, 0), .008) for y in (.56, .67, .78)] + [box(2.24, .035, .07, g, (0, .885, 0), .01)]


def bench2():
    """A plain modern bench: concrete feet and wooden slats."""
    out = [box(.16, .40, .52, CONCRETE, (x, 0, 0), .02) for x in (-.95, .95)] + [box(2.4, .045, .072, PLANK, (0, .40, z), .008) for z in np.linspace(-.22, .22, 6)]
    out += [box(.05, .42, .05, STEEL, (x, .42, -.25), .006, rx=-.18) for x in (-.8, .8)]
    return out + [box(2.4, .075, .035, PLANK, (0, y, z), .008, rx=-.18) for y, z in ((.56, -.285), (.67, -.305), (.78, -.325))]


def binring():
    """Litter bins: 1 a bag in a ring, 2 a wire basket, 3 a steel box with a lid, 4 an orange tub on a post."""
    g, w = look('iron', '#33413a', 1), look('mesh', '#2c3a33', 2)
    bag = look('gloss', '#7f9c72', 1)
    out = [cyl(.035, 1.15, g, (0, 0, 0), 8), kit.move(kit.move(tube([(math.cos(a) * .24, 0, math.sin(a) * .24) for a in np.arange(14) / 14 * TAU], .016, g, 5, True), 0, 1.0, .27)), lathe([(.25, .72), (.235, .60), (.25, .35), (.21, .10), (1e-4, .02)], bag, 14, (0, .28, .27)), lathe([(.26, 0), (.20, .05), (1e-4, .07)], g, 12, (0, 1.12, .27))]
    rows = [[(math.cos(a) * r, h, math.sin(a) * r) for a in np.arange(17) / 16 * TAU] for r, h in ((.235, .06), (.30, .92))]
    o = kit.sheet(rows, w)
    texture(o, rows, 12, 6)
    out += [o, tube([(math.cos(a) * .30, .92, math.sin(a) * .30) for a in np.arange(16) / 16 * TAU], .018, look('iron', '#2c3a33', 2), 5, True), tube([(math.cos(a) * .235, .06, math.sin(a) * .235) for a in np.arange(16) / 16 * TAU], .016, look('iron', '#2c3a33', 2), 5, True), lathe([(.265, .80), (.22, .10), (1e-4, .08)], look('gloss', '#202224', 2), 14), ball(.24, look('gloss', '#1a1c1e', 2), (0, .80, 0), 12, 7, (1, .55, 1))]
    s = look('satin', '#5c6468', 3)
    out += [box(.52, .92, .46, s, (0, .06, 0), .03, 2), box(.56, .10, .50, look('satin', '#33393c', 3), (0, .98, 0), .03, 2), box(.38, .14, .02, look('matte', '#08090a', 3), (0, .80, .225), .004), label(.28, .20, pic('sticker', 3), (0, .42, .234))]
    t = look('gloss', '#d8661c', 4)
    return out + [cyl(.032, 1.35, look('steel', '#7d8387', 4), (0, 0, 0), 8), lathe([(.15, 0), (.19, .04), (.21, .50), (.20, .58), (.12, .66), (1e-4, .68)], t, 14, (0, .55, .22)), box(.26, .10, .02, look('matte', '#08090a', 4), (0, 1.0, .41), .004)]


def texture(o, rows, u=1, v=1):
    """Gives a sheet texture places that run u and v times across it."""
    me = o.data
    uv = me.uv_layers.new(name='uv')
    P = np.array(rows).reshape(-1, 3)
    r, c = len(rows), len(rows[0])
    for p in me.polygons:
        mid = p.index
        i, j = mid // (c - 1), mid % (c - 1)
        for l in p.loop_indices:
            q = me.vertices[me.loops[l].vertex_index].co
            q = np.array((q.x, q.z, -q.y))
            best = min(((i + a, j + b) for a in (0, 1) for b in (0, 1)), key=lambda k: ((P[k[0] * c + k[1]] - q) ** 2).sum())
            uv.data[l].uv = (best[1] / (c - 1) * u / 16, best[0] / (r - 1) * v / 16)
    return o


def bollard():
    return [lathe([(.085, 0), (.085, .08), (.065, .11), (.060, .70), (.078, .73), (.078, .78), (.055, .81), (.07, .90), (.045, .98), (1e-4, 1.0)], IRON, 12), lathe([(.0625, .60), (.0625, .66)], look('satin', '#d8d8d2'), 12)]


FOLIAGE = []


def foliage(spots, n, col='#35562c', size=.085, square=2, seed=1):
    """Single leaves on the outside of bushes. spots: (middle, radii) of every bush, n leaves on each. square: 2 is round, more is a clipped block."""
    rnd = np.random.default_rng(seed)
    out = []
    for tone in (.70, .92, 1.12, 1.36):
        at, up = [], []
        for c, r in spots:
            for _ in range(n // 4):
                d = rnd.normal(size=3)
                d /= (np.abs(d) ** square).sum() ** (1 / square)
                o = np.sign(d) * np.abs(d) ** (square - 1) / np.array(r)
                o /= np.linalg.norm(o)
                p = np.array(c) + d * np.array(r) * (.90 + .16 * rnd.random())
                t = np.cross(o, rnd.normal(size=3))
                u = t / np.linalg.norm(t) + o * (.1 + .5 * rnd.random())
                u /= np.linalg.norm(u)
                w = np.cross(u, o)
                w /= np.linalg.norm(w)
                k = size * (.7 + .6 * rnd.random())
                at.append([p - u * k * .5, p - w * k * .34 + o * k * .08, p + u * k * .6, p + w * k * .34 + o * k * .08])
                up.append(o * .75 + np.cross(w, u) * -.35)
        FOLIAGE.append((np.array(at), np.array(up), look('leaf', kit_tone(col, tone))))
        out.append(twigs(len(FOLIAGE) - 1))
    return out


def twigs(i, step=1, k=1):
    """The leaves of FOLIAGE[i] as one object: every step-th of them, k times as large."""
    at, up, m = FOLIAGE[i]
    at, up = at[::step], up[::step]
    mid = at.mean(1, keepdims=True)
    o = kit.quads((at - mid) * k + mid, up, m)
    o['leaves'] = i
    return o


def kit_tone(h, k):
    return '#' + ''.join(f'{min(255, max(0, int(int(h[i:i + 2], 16) * k))):02x}' for i in (1, 3, 5))


def flowers(at, r, n, cols, seed=3):
    rnd = np.random.default_rng(seed)
    out = []
    for i in range(n):
        a, q = rnd.random() * TAU, math.sqrt(rnd.random())
        p = (at[0] + math.cos(a) * q * r[0], at[1] + rnd.random() * r[1], at[2] + math.sin(a) * q * r[2])
        out.append(ball(.035 + rnd.random() * .02, look('leaf', cols[i % len(cols)]), p, 5, 3, (1, .6, 1)))
    return out


def bush(at, r, m='#2f4d27', n=11, k=8):
    """The dark inside of a bush, a little uneven."""
    o = ball(1, look('leaf', kit_tone(m, 1.1)), at, n, k, [v * .84 for v in r])
    o['sharp'] = 180
    rnd = np.random.default_rng(int(abs(at[0]) * 100) + 5)
    for v in o.data.vertices:
        v.co += (v.co - kit.B(at)) * float(rnd.normal() * .05)
    return o


def planter():
    c = look('tint', '#ffffff')
    out = [prism([(-.62, 0), (.62, 0), (.68, .52), (-.68, .52)], c, -.24, .24, 'xy', .02, 2), box(1.42, .06, .56, c, (0, .50, 0), .015), box(1.28, .02, .42, look('matte', '#2b2119'), (0, .545, 0), 0)]
    spots = [((x, .70, z), (.25, .21, .21)) for x, z in ((-.45, .02), (-.12, -.03), (.20, .04), (.48, -.01))]
    return out + [bush(*q, '#35562c', 9, 7) for q in spots] + foliage(spots, 200) + flowers((0, .84, 0), (.60, .10, .20), 16, ['#b8283a', '#d8d2c4', '#c9543a'])


def tub():
    """A round pot with a small clipped tree."""
    out = [lathe([(.26, 0), (.30, .04), (.36, .50), (.40, .52), (.40, .58), (.34, .58), (.33, .52), (1e-4, .52)], look('tint'), 16)]
    spot = ((0, 1.62, 0), (.42, .40, .42))
    return out + [tube([(0, .5, 0), (.02, .95, .01), (0, 1.35, 0)], .035, look('wood', '#5b4632'), 6), bush(*spot, '#2c4a25')] + foliage([spot], 520, '#2f4f28', .08)


def grate():
    """An iron grille around a tree, with a cage for the trunk."""
    out = [box(1.5, .012, 1.5, look('iron', '#2a2723'), (0, 0, 0), .004)]
    out += [lathe([(r, .013), (r + .028, .013)], DARK, 20) for r in (.32, .42, .52, .62)] + [box(.02, .002, .42, DARK, (0, .012, 0), 0) for _ in (0,)]
    out += around(lambda k: [tube([(0, 0, .27), (0, 1.55, .27), (0, 1.75, .36)], .010, IRON, 4)], 8)
    return out + [tube([(math.cos(a) * .27, y, math.sin(a) * .27) for a in np.arange(14) / 14 * TAU], .012, IRON, 4, True) for y in (.42, 1.0, 1.52)]


# --- the café
def chair():
    w, c = look('wood', '#a97b4a'), look('tint')
    out = [tube([(x, 0, .21), (x * .92, .44, .19)], .013, w, 6) for x in (-.21, .21)] + [tube(kit.curve([(x, 0, -.25), (x * .94, .45, -.20), (x * .92, .88, -.27)], 4), .013, w, 6) for x in (-.21, .21)]
    out += [tube([(-.19, .87, -.27), (-.10, .915, -.285), (.10, .915, -.285), (.19, .87, -.27)], .013, w, 6), box(.42, .025, .42, c, (0, .44, 0), .010), prism(kit.rounded([(-.17, .56), (.17, .56), (.17, .84), (-.17, .84)], .04, 2), c, -.262, -.250, 'xy')]
    return out + [tube([(-.20, .18, .20), (.20, .18, .20)], .008, w, 4), tube([(-.20, .18, -.23), (.20, .18, -.23)], .008, w, 4)]


def table():
    out = [lathe([(.21, 0), (.20, .02), (.05, .05), (.028, .10), (.028, .70), (.09, .72)], IRON, 14), lathe([(1e-4, .715), (.335, .715), (.345, .725), (.345, .738), (.335, .745), (1e-4, .745)], look('stone', '#d8d3c8'), 18), lathe([(.347, .722), (.349, .738)], CHROME, 18)]
    cup = look('gloss', '#f1ede4')
    for x, z in ((.13, .08), (-.12, -.10)):
        out += [lathe([(.065, 0), (.07, .010), (.03, .008)], cup, 12, (x, .746, z)), lathe([(.022, 0), (.036, .05), (.030, .046), (1e-4, .044)], cup, 10, (x, .754, z))]
    return out + [lathe([(.032, 0), (.034, .15), (.013, .20), (.013, .26)], look('glass', '#40624a'), 9, (-.02, .746, .17)), lathe([(.027, 0), (.033, .10)], GLASS, 9, (.02, .746, -.16)), box(.16, .012, .11, look('satin', '#5a2420'), (.16, .746, -.12), .003, ry=.4)]


def parasol():
    c = look('cloth', '#ffffff')
    out = [box(.55, .07, .55, CONCRETE, (0, 0, 0), .015), cyl(.024, 2.72, look('satin', '#d9d4c8'), (0, 0, 0), 8), ball(.035, look('satin', '#d9d4c8'), (0, 2.76, 0), 8, 6)]
    n, r = 8, 1.45
    m = look('dye2')
    rows = [[(0, 2.70, 0)] * (n * 2 + 1)]
    for t, y in ((.45, 2.52), (.98, 2.22)):
        rows.append([(math.cos(k / (n * 2) * TAU) * r * t * (1 if k % 2 == 0 else .965), y - (.03 if k % 2 else 0), math.sin(k / (n * 2) * TAU) * r * t * (1 if k % 2 == 0 else .965)) for k in range(n * 2 + 1)])
    rows.append([(x * 1.012, y - .13, z * 1.012) for x, y, z in rows[-1]])
    out.append(kit.sheet(rows, look('dye')))
    out += around(lambda k: [tube([(0, 1.95, .03), (0, 2.42, .80)], .008, look('satin', '#d9d4c8'), 4), tube([(0, 2.66, .02), (0, 2.21, 1.40)], .008, look('satin', '#d9d4c8'), 4)], n)
    return out


def heater():
    return [lathe([(.23, 0), (.23, .65), (.10, .72), (.03, .78), (.03, 1.82), (.11, 1.86), (.11, 2.08), (.03, 2.10)], STEEL, 14), lathe([(.095, 1.88), (.095, 2.06)], look('light', '#ff7a2c'), 12), lathe([(.42, 2.12), (.40, 2.15), (.12, 2.24), (1e-4, 2.25)], look('steel', '#b9bec2'), 18)]


def menu():
    w = look('wood', '#4a3222')
    out = []
    for s in (1, -1):
        g = frame(.64, 1.08, w, (0, 0, 0), .045, .025) + [box(.56, .98, .010, look('matte', '#1c211e'), (0, .05, 0), 0), label(.54, .96, pic('menu'), (0, .06, .0065))]
        out += [kit.move(kit.move(o, 0, 0, 0, rx=-.20), 0, 0, s * .22, ry=0 if s > 0 else math.pi) for o in g]
    return out


def awningbar():
    """A small bar counter with stools."""
    out = [box(1.7, 1.02, .55, look('tint'), (0, 0, 0), .02), box(1.84, .05, .68, look('wood', '#6d4a2c'), (0, 1.02, 0), .012)]
    for x in (-.55, 0, .55):
        out += [lathe([(.17, 0), (.16, .02), (.025, .04), (.025, .72), (.15, .74), (.17, .78), (1e-4, .79)], BLACK, 12, (x, 0, .62))]
    return out


# --- booths, stops, boxes
def kiosk():
    """A news stand with a domed roof, open at the front."""
    g, z = look('satin', '#1d3b2b'), look('steel', '#5e7568')
    out = [box(3.3, .12, 2.1, look('stone', '#8f8b84'), (0, 0, 0), .01), box(3.2, 2.5, .08, g, (0, .12, -.98), .01), box(2.2, .85, .07, g, (0, .12, .55), .01), box(2.4, .05, .46, look('wood', '#6d4a2c'), (0, .97, .66), .008)]
    out += sides(box(.08, 2.5, 1.55, g, (1.58, .12, -.22), .01), box(.13, 2.55, .13, g, (1.56, .12, 1.0), .02), box(.50, 2.42, .10, g, (1.36, .12, .60), .01))
    out += [box(3.62, .30, 2.5, g, (0, 2.60, 0), .03, 2), box(3.7, .05, 2.58, g, (0, 2.88, 0), .015), label(2.4, .25, pic('shop'), (0, 2.625, 1.253))]
    rows = [[(x * a, y, zz * a) for x, zz in [(math.copysign(abs(math.cos(t)) ** .6, math.cos(t)) * 1.76, math.copysign(abs(math.sin(t)) ** .6, math.sin(t)) * 1.18) for t in np.arange(25) / 24 * TAU]] for a, y in ((1, 2.93), (.90, 3.10), (.62, 3.33), (.30, 3.44), (.10, 3.50))]
    out += [kit.sheet(rows, z), lathe([(.20, 0), (.16, .10), (.09, .16), (.07, .34), (.11, .38), (1e-4, .52)], g, 12, (0, 3.46, 0))]
    out += [label(.62, 1.35, pic('poster', kind='light'), (s * 1.625, .72, -.22), ry=s * math.pi / 2) for s in (-1, 1)]
    cols = ['#a83a2c', '#d8c9a2', '#35506e', '#e6e1d4', '#54683f', '#c98a2c', '#23262a']
    rnd = np.random.default_rng(4)
    for r, (y, zz, t) in enumerate(((.99, .84, -.35), (1.0, .60, -.25), (1.30, .50, -.2), (1.62, .46, -.15), (1.94, .42, -.1))):
        n = 11
        for k in range(n):
            if r > 1 and 3 < k < 7:
                continue
            out.append(box(.17, .245, .012, look('satin', cols[int(rnd.integers(7))]), (-.98 + k * .196, y, zz), 0, rx=t))
    for s in (-1, 1):
        out += [box(.40, .30, .014, look('satin', cols[(k + (s > 0) * 2) % 7]), (s * 1.36, .45 + k * .36, .66), 0, rx=-.08) for k in range(5)]
    out += [box(2.1, .02, .9, look('light', '#ffe6b8'), (0, 2.58, .1), 0), box(3.5, .03, .9, look('cloth', '#23402f'), (0, 2.42, 1.62), 0, rx=.26)]
    return out


def morris():
    g = look('satin', '#17352a')
    out = [lathe([(.86, 0), (.86, .10), (.80, .14), (.78, .44), (.84, .50), (.80, .56), (.72, .58)], g, 24)]
    rows = [[(math.cos(a) * .71, y, -math.sin(a) * .71) for a in np.arange(25) / 24 * TAU] for y in (.58, 2.98)]
    for q in range(3):
        part = [r[q * 8:q * 8 + 9] for r in rows]
        o = kit.sheet(part, pic('poster', kind='light'))
        texture(o, part, 16, 16)
        out.append(o)
    out += around(lambda k: [box(.05, 2.42, .03, g, (0, .57, .715), .008)], 3)
    out += [lathe([(.74, 2.96), (.88, 3.02), (1.0, 3.12), (1.0, 3.26), (.90, 3.32), (.84, 3.50), (.60, 3.78), (.30, 3.94), (.16, 4.02), (.12, 4.20), (.17, 4.26), (.08, 4.40), (1e-4, 4.62)], g, 24)]
    return out + around(lambda k: [box(.06, .16, .05, g, (0, 3.05, .955), .01)], 12)


def mupi():
    """A lit advertising case with a clock."""
    c = look('satin', '#3d4447')
    out = [box(.42, .60, .16, c, (0, 0, 0), .02), box(1.36, 1.98, .20, c, (0, .58, 0), .035, 2)]
    return out + [box(1.22, 1.80, .205, look('gloss', '#0e1011'), (0, .67, 0), .01)] + [label(1.18, 1.76, pic('poster', kind='light'), (0, .69, s * .1045), ry=0 if s > 0 else math.pi) for s in (1, -1)]


def shelter():
    c, w = look('satin', '#33393c'), look('wood', '#8a6a48')
    out = [box(.09, 2.45, .09, c, (x, 0, -.58), .012) for x in (-1.95, 0, 1.95)] + [box(.09, 2.40, .09, c, (-1.95, 0, .55), .012)]
    out += [box(4.35, .10, 1.62, c, (0, 2.42, -.02), .03, 2), box(4.2, .02, 1.46, look('light', '#eef2f2'), (0, 2.405, -.02), 0), box(4.28, .22, .03, c, (0, 2.36, .80), .008), label(1.9, .17, pic('line'), (-.9, 2.385, .817))]
    out += [box(1.80, 1.85, .012, GLASS, (x, .38, -.58), 0) for x in (-.97, .97)] + [box(.012, 1.85, .98, GLASS, (-1.95, .38, -.02), 0)] + [box(1.8, .05, .05, c, (x, y, -.58), .006) for x in (-.97, .97) for y in (.34, 2.22)]
    out += [box(1.80, .10, .014, look('satin', '#dfe4e4'), (x, 1.32, -.57), 0) for x in (-.97, .97)]
    out += [box(.18, 2.0, 1.32, c, (2.0, .28, 0), .03, 2)] + [label(1.16, 1.74, pic('poster', kind='light'), (2.0 + s * .0935, .42, 0), ry=s * math.pi / 2) for s in (-1, 1)] + [box(.14, .3, .8, c, (2.0, 0, 0), .01)]
    out += [box(2.6, .045, .34, w, (-.35, .46, -.32), .01), box(2.6, .30, .03, w, (-.35, .62, -.50), .01)] + [box(.06, .46, .28, c, (x, 0, -.32), .008) for x in (-1.45, .75)]
    return out + [box(.50, .70, .03, c, (1.35, 1.30, -.54), .008), label(.44, .62, pic('map'), (1.35, 1.34, -.523))]


def stop():
    """A bus stop post with flag, timetable and a small lit sign."""
    out = [cyl(.045, 3.0, look('satin', '#33393c'), (0, 0, 0), 10), lathe([(.18, 0), (.18, .03), (.06, .05)], IRON, 12), box(.50, .50, .05, look('satin', '#1f4e8c'), (.28, 2.42, 0), .03, 2)]
    out += [label(.46, .46, pic('stop'), (.28, 2.44, s * .027), ry=0 if s > 0 else math.pi) for s in (1, -1)]
    return out + [box(.40, .60, .06, look('satin', '#33393c'), (0, 1.15, .06), .015), label(.35, .54, pic('map'), (0, 1.18, .0925))]


def phone():
    """A telephone box of glass and steel."""
    c = look('tint')
    out = [box(.96, .10, .96, look('stone', '#8f8b84'), (0, 0, 0), .01), box(.98, .32, .98, c, (0, 2.20, 0), .03, 2), box(1.02, .05, 1.02, c, (0, 2.50, 0), .015), label(.80, .20, pic('line', kind='light'), (0, 2.26, .492))]
    out += [box(.07, 2.12, .07, c, (x, .10, z), .01) for x in (-.44, .44) for z in (-.44, .44)]
    for ry in (0, math.pi / 2, math.pi):
        g = [box(.82, 1.70, .01, GLASS, (0, .48, .45), 0), box(.82, .05, .03, c, (0, .44, .45), .004), box(.82, .34, .02, c, (0, .10, .45), .004)] + [box(.82, .025, .03, c, (0, y, .45), 0) for y in (.86, 1.28, 1.70)]
        out += [kit.move(o, ry=ry + math.pi / 2) for o in g]
    return out + [box(.40, .75, .22, look('steel', '#6c7276'), (0, .95, -.32), .03, 2), box(.07, .24, .06, BLACK, (-.12, 1.35, -.19), .02), box(.50, .03, .28, STEEL, (0, .92, -.28), .008), label(.2, .16, pic('sticker'), (.09, 1.42, -.205))]


def hydrant():
    m = look('tint')
    out = [lathe([(.17, 0), (.17, .05), (.12, .07), (.115, .46), (.15, .48), (.15, .53), (.125, .56), (.11, .66), (.06, .74), (.035, .76), (.035, .80), (1e-4, .81)], m, 14)]
    out += [lathe([(.075, 0), (.075, .08), (.055, .10), (.03, .11), (.03, .14), (1e-4, .14)], m, 10, (s * .09, .40, 0), 'x', ry=0 if s > 0 else math.pi) for s in (-1, 1)]
    return out + [lathe([(.09, .09), (.09, .17), (.07, .19), (.03, .20), (.03, .23), (1e-4, .23)], m, 12, (0, .34, 0), 'z')] + around(lambda k: [cyl(.016, .03, STEEL, (0, .05, .145), 6)], 6)


def newsbox():
    m = look('tint')
    out = [box(.48, .10, .42, IRON, (0, 0, 0), .01), box(.09, .40, .09, IRON, (0, .08, 0), .01), prism([(-.20, .46), (.20, .46), (.20, 1.02), (.06, 1.20), (-.20, 1.20)], m, -.24, .24, 'zy', .02, 2)]
    return out + [box(.40, .34, .01, look('gloss', '#101315'), (0, .74, .2035), .004), label(.34, .28, pic('press'), (0, .77, .210)), label(.36, .11, pic('press'), (0, .52, .204)), box(.08, .16, .05, STEEL, (.12, 1.08, .165), .01, rx=-.65)]


def mailbox():
    m = look('tint')
    out = [box(.06, .16, .06, m, (x, 0, z), .008) for x in (-.24, .24) for z in (-.24, .24)] + [prism([(-.29, .14), (.29, .14), (.29, .92), *[(math.cos(a) * .29, .92 + math.sin(a) * .29) for a in np.linspace(.2, math.pi - .2, 9)], (-.29, .92)], m, -.28, .28, 'zy', .012)]
    return out + [box(.44, .20, .03, m, (0, .94, .275), .01, rx=-.2), box(.36, .03, .03, STEEL, (0, .98, .295), .006), box(.30, .24, .006, look('satin', '#e6e6e0'), (0, .5, .292), 0)]


def meter():
    """Payment for parking: 1 a single meter, 2 a machine for the whole street."""
    m, d = look('satin', '#6b7276', 1), look('satin', '#2b3a4a', 2)
    out = [cyl(.030, 1.08, m, (0, 0, 0), 9), lathe([(.07, 0), (.04, .05)], m, 9), box(.17, .24, .13, m, (0, 1.07, 0), .04, 2), prism([(math.cos(a) * .085, 1.30 + math.sin(a) * .085) for a in np.linspace(0, math.pi, 9)], m, -.055, .055, 'xy', .01), label(.11, .08, pic('meter', 1), (0, 1.27, .0685)), box(.02, .05, .01, look('matte', '#0c0d0e', 1), (0, 1.16, .066), 0)]
    out += [box(.34, 1.62, .27, d, (0, 0, 0), .025, 2), label(.24, .16, pic('meter', 2), (0, 1.24, .137)), box(.24, .10, .02, look('matte', '#101214', 2), (0, .78, .135), .004), box(.30, .30, .02, look('satin', '#d8dadb', 2), (0, .92, .134), .006), label(.28, .28, pic('parking', 2), (0, .40, .137)), prism([(-.20, 1.62), (.17, 1.62), (.12, 1.78), (-.20, 1.70)], look('gloss', '#1a2430', 2), -.18, .18, 'zy', .01)]
    return out


def rack():
    return [tube(kit.curve([(0, 0, z - .30), (0, .62, z - .30), (0, .82, z - .14), (0, .82, z + .14), (0, .62, z + .30), (0, 0, z + .30)], 4), .026, STEEL, 7) for z in (-.9, 0, .9)]


def fount():
    g = look('satin', '#17362a')
    out = [lathe([(.50, 0), (.50, .10), (.44, .16), (.44, .30), (.34, .36), (.30, .90), (.40, .98), (.42, 1.06), (.30, 1.10), (.12, 1.12)], g, 8)]
    out += around(lambda k: [lathe([(.05, 0), (.10, .08), (.085, .30), (.07, .55), (.09, .70), (.055, .82), (.075, .90), (.075, 1.0), (.04, 1.06)], g, 8, (.27, 1.10, 0))], 4)
    return out + [lathe([(.46, 2.12), (.48, 2.20), (.40, 2.26), (.38, 2.38), (.30, 2.52), (.12, 2.70), (.06, 2.80), (.08, 2.86), (1e-4, 3.0)], g, 14), lathe([(.02, 1.12), (.012, 2.10)], look('glass', '#cfe4ee'), 6)]


def metro():
    """Stairs down to the underground: railings, two lamp posts and a sign."""
    g = look('iron', '#2c5a3d')
    out = [box(3.1, .10, 5.2, look('stone', '#a8a296'), (0, 0, 0), .01), box(2.7, .02, 4.7, DARK, (0, .10, 0), 0)] + [box(2.7, .06, .30, look('stone', '#8f8a80'), (0, .11, 2.15 - k * .36), 0) for k in range(4)]
    rail = []
    for x in (-1.5, 1.5):
        rail += [((x, z), (x, z + 1.0)) for z in (-2.5, -1.5, -.5, .5, 1.5)]
    rail += [((x, -2.5), (x + 1.0, -2.5)) for x in (-1.5, -.5, .5)]
    for (x0, z0), (x1, z1) in rail:
        n = 5
        out += [tube([(x0, .12, z0), (x1, .12, z1)], .016, g, 5), tube([(x0, 1.08, z0), (x1, 1.08, z1)], .028, g, 6), tube([(x0, .12, z0), (x0, 1.16, z0)], .032, g, 6)]
        out += [tube([(x0 + (x1 - x0) * t, .12, z0 + (z1 - z0) * t), (x0 + (x1 - x0) * t, 1.08, z0 + (z1 - z0) * t)], .010, g, 4) for t in np.linspace(0, 1, n + 1)[1:-1]]
    for s in (-1, 1):
        out += [tube(kit.curve([(s * 1.55, .1, 2.5), (s * 1.62, 1.2, 2.5), (s * 1.50, 2.4, 2.5), (s * 1.62, 3.3, 2.5), (s * 1.40, 3.75, 2.5), (s * 1.16, 3.66, 2.5)], 5), [.075, .07, .065, .06, .058, .056, .054, .052, .05, .05, .048, .046, .045, .044, .042, .04, .038, .036, .034, .032, .03, .03, .028, .028, .026, .026], g, 8)]
        out += [ball(1, look('light', '#ff8a3a'), (s * 1.10, 3.52, 2.5), 12, 8, (.13, .20, .13)), lathe([(.13, 0), (.09, .08), (1e-4, .10)], g, 10, (s * 1.10, 3.60, 2.5))]
    return out + [box(2.75, .62, .07, look('satin', '#1d4a33'), (0, 2.62, 2.5), .02), label(2.65, .54, pic('shop'), (0, 2.66, 2.537))]


# --- trade
def goods(x0, x1, y, z0, z1, kind, seed=1):
    """A crate or tray filled with round fruit; from afar a coloured sheet stands for them."""
    cols = {'orange': ['#d8781c', '#c9661a'], 'apple': ['#a8261e', '#8f3a22', '#b84a2c'], 'green': ['#6d8c2e', '#7f9c3a'], 'lemon': ['#d8b62a', '#e0c23c'], 'plum': ['#4a2238', '#5c2a48'], 'bread': ['#b8803e', '#a86f32'], 'leaf': ['#3f6a2a', '#4f7c34']}[kind]
    rnd = np.random.default_rng(seed)
    w, d = x1 - x0, z1 - z0
    x, z = (x0 + x1) / 2, (z0 + z1) / 2
    gaps, far = (box(w - .05, .02, d - .05, look('leaf', kit_tone(cols[0], k)), (x, y + h, z), 0) for k, h in ((.5, .115), (.85, .150)))
    gaps['till'], far['from'] = 0, 1
    out = [box(w - .02, .13, d - .02, look('wood', '#a9885a'), (x, y, z), .006), gaps, far]
    nx, nz = max(2, int(w / .105)), max(2, int(d / .105))
    for i in range(nx):
        for j in range(nz):
            out.append(lathe([(.056, 0), (.044, .036), (1e-4, .054)], look('leaf' if kind == 'leaf' else 'satin', cols[int(rnd.integers(len(cols)))]), 5, (x0 + w * (i + .5) / nx + rnd.normal() * .008, y + .13 + rnd.random() * .02, z0 + d * (j + .5) / nz + rnd.normal() * .008), ry=rnd.random() * 6))
            out[-1]['till'] = 0
    return out


def stall():
    """A market stall under a striped cloth: 1 fruit, 2 cloth and scarves, 3 pots and lamps."""
    w = look('wood', '#8a6640')
    out = [cyl(.035, h, w, (x, 0, z), 7) for x in (-1.25, 1.25) for z, h in ((-.75, 2.62), (.85, 2.30))] + [tube([(x, 2.60, -.78), (x, 2.27, .95)], .025, w, 6) for x in (-1.25, 1.25)] + [tube([(-1.3, y, z), (1.3, y, z)], .025, w, 6) for y, z in ((2.60, -.75), (2.29, .85), (.72, .72))]
    n = 14
    for k in range(n):  # the cloth sags a little between the poles
        x0, x1 = -1.42 + 2.84 * k / n, -1.42 + 2.84 * (k + 1) / n
        sag = lambda x: -.05 * math.cos(x / 1.42 * math.pi / 2)
        rows = [[(x, y + sag(x) * q, z) for x in (x0, x1)] for y, z, q in ((2.66, -.90, 0), (2.50, .02, 1), (2.32, 1.02, .3), (2.14, 1.06, .3))]
        out.append(kit.sheet(rows, A if k % 2 else look('cloth', '#e9e3d4')))
    out += [box(2.5, .04, 1.0, w, (0, .74, .15), .008), box(2.5, .60, .03, look('cloth', '#d8cdb4'), (0, .15, .66), 0)]
    fruit = ('orange', 'apple', 'green', 'lemon', 'plum')
    f = []
    for k, q in enumerate(fruit):
        x = -1.22 + k * .49
        f += goods(x, x + .47, .82, .18, .64, q, k) + goods(x, x + .47, .98, -.32, .14, fruit[(k + 2) % 5], k + 9)
    out += part(f, 1)
    cols = ['#8f2f28', '#2f5a7a', '#c99a3a', '#3f5a40', '#d8d0bc', '#6a3558', '#b8592e']
    c = [box(.30, .045, .40, look('cloth', cols[(k + r * 3) % 7]), (-1.05 + (k % 7) * .35, .78 + r * .05, .34 - (k // 7) * .46), .012) for r in range(4) for k in range(14)]
    c += [box(.24, .80 + (k % 3) * .12, .02, look('cloth', cols[k % 7]), (-1.1 + k * .275, 1.32, .80), .004) for k in (0, 1, 2, 6, 7, 8)]
    out += part(c, 2)
    pots = ['#2f5f8f', '#b8743a', '#8f9a5a', '#d8cfb8', '#7a3a26']
    p = [lathe([(.05, 0), (.11 + (k % 3) * .02, .07), (.09, .16), (.05, .20), (.07, .25), (.05, .25), (.03, .18)], look('gloss', pots[k % 5]), 10, (-1.08 + (k % 8) * .31, .78, .42 - (k // 8) * .36)) for k in range(16)]
    p += [lathe([(.02, .26), (.10, .20), (.13, .08), (.05, 0)], look('light', ['#d8641e', '#c9a23a', '#3a7a8f'][k % 3]), 8, (-1.0 + k * .5, 1.75 + (k % 2) * .1, .55)) for k in range(5)]
    return out + part(p, 3)


def part(objs, n):
    """Gives all faces of the objects a part number."""
    for o in objs:
        for s in o.material_slots:
            q = s.material.name.split('|')
            q[2], q[3] = str(n), q[3].split('.')[0]
            s.material = kit.material('|'.join(q))
    return objs


def books():
    """The green box of a bookseller on the wall of the quay, its lid open."""
    g, w = look('satin', '#1b3d2b'), look('wood', '#6d5236')
    out = [box(2.0, .04, .72, g, (0, .93, 0), .008), box(2.0, .36, .03, g, (0, .95, .345), .008), box(2.0, .42, .03, g, (0, .95, -.345), .008)] + [box(.03, .40, .70, g, (x, .95, 0), .008) for x in (-.985, 0, .985)]
    out += [box(2.04, .035, .74, g, (0, 1.40, -.36), .010, rx=-1.15), box(.03, .62, .03, IRON, (-.96, 1.34, -.28), 0, rx=-.2), box(.03, .62, .03, IRON, (.96, 1.34, -.28), 0, rx=-.2)]
    out += [box(.08, .93, .50, look('satin', '#2a2520'), (x, 0, 0), .01) for x in (-.8, .8)]
    rnd = np.random.default_rng(12)
    cols = ['#a83a2c', '#d8c9a2', '#35506e', '#e6e1d4', '#54683f', '#8a5a34', '#23262a', '#c9b48a']
    for r in range(3):
        x = -.94
        while x < .92:
            t, h = .022 + rnd.random() * .03, .20 + rnd.random() * .09
            out.append(box(t, h, .16, look('satin', cols[int(rnd.integers(8))]), (x + t / 2, .97 + r * .05, .20 - r * .21), 0, rx=-.12))
            x += t + .003 + (.06 if rnd.random() < .06 else 0)
    out += [label(.26, .36, pic('poster'), (x, 1.56, -.46), rx=.42) for x in (-.75, -.42, .1, .44, .78)]
    return out + [box(.30, .42, .03, w, (1.16, .8, .3), .006, rx=-.15), label(.26, .36, pic('press'), (1.16, .83, .317), rx=-.15)]


def cart():
    """A food cart with a parasol."""
    m = look('tint')
    out = [box(1.9, .72, .85, look('steel', '#b4b9bc'), (0, .32, 0), .02, 2), box(1.92, .30, .87, m, (0, .50, 0), .01), box(2.0, .04, .95, STEEL, (0, 1.04, 0), .01), box(1.0, .30, .55, GLASS, (-.38, 1.08, -.08), .01), label(1.3, .24, pic('shop'), (0, .53, .4375))]
    for s in (-1, 1):
        out += [kit.move(o, .62, .30, s * .46) for o in (lathe([(.30, -.03), (.32, 0), (.30, .03)], look('rubber', '#141415'), 16, axis='z'), lathe([(.29, .02), (.10, .015), (1e-4, .03)], STEEL, 12, axis='z'))]
    out += [cyl(.022, 1.5, STEEL, (.55, 1.05, 0), 7)] + [kit.move(o, .1, .28, 0) for o in parasol()[3:4]]
    return out + [cyl(.05, .20, look('satin', c), (-.6 + k * .11, 1.38, -.05), 8) for k, c in enumerate(('#b8281e', '#d8a21c', '#e6e2d4', '#7a4a22'))] + [box(.35, .22, .35, look('satin', '#b8281e'), (.75, 1.08, -.1), .02)]


# --- works and rubbish
def cone():
    o = look('satin', '#d8481a')
    return [box(.38, .035, .38, look('rubber', '#1c1c1d'), (0, 0, 0), .012), lathe([(.145, .03), (.095, .27)], o, 14), lathe([(.095, .27), (.070, .39)], WHITE, 14), lathe([(.070, .39), (.052, .48)], o, 14), lathe([(.052, .48), (.040, .56)], WHITE, 14), lathe([(.040, .56), (.026, .72), (.018, .73), (1e-4, .73)], o, 14)]


def barrier():
    """A striped works board with a lamp."""
    out = [box(.30, .10, .62, look('rubber', '#2a2b2c'), (x, 0, 0), .02) for x in (-.85, .85)] + [box(.05, 1.10, .05, look('satin', '#e0e0da'), (x, .06, 0), .008) for x in (-.85, .85)]
    for y in (.86, .48):
        out.append(box(2.05, .26, .035, WHITE, (0, y, .03), .006))
        out += [prism([(x, y), (x + .17, y), (x + .33, y + .26), (x + .16, y + .26)], look('satin', '#c8321c'), .0482, .0486, 'xy') for x in np.arange(-1.02, .75, .34)]
        out += [kit.move(prism([(x, y), (x + .17, y), (x + .33, y + .26), (x + .16, y + .26)], look('satin', '#c8321c'), .0, .0004, 'xy'), 0, 0, .0118) for x in np.arange(-1.02, .75, .34)]
    return out + [box(.16, .09, .07, look('satin', '#2a2b2c'), (.85, 1.16, 0), .01), lathe([(.085, -.03), (.09, 0), (.085, .03)], look('satin', '#d8a21c'), 14, (.85, 1.34, 0), 'z')] + [lathe([(.08, 0), (.05, .02), (1e-4, .028)], look('neon', '#ff9a1c'), 14, (.85, 1.34, s * .03), 'z', ry=0 if s > 0 else math.pi) for s in (1, -1)]


def fence():
    """A panel of site fence on concrete feet; 1 with a cloth and lettering."""
    out = [tube([(-1.72, .12, 0), (-1.72, 2.05, 0), (1.72, 2.05, 0), (1.72, .12, 0)], .022, STEEL, 6), tube([(-1.72, .16, 0), (1.72, .16, 0)], .018, STEEL, 5), tube([(-1.72, 1.1, 0), (1.72, 1.1, 0)], .014, STEEL, 5), box(.24, .14, .68, CONCRETE, (-1.72, 0, 0), .02)]
    rows = [[(-1.70, .18, 0), (1.70, .18, 0)], [(-1.70, 2.03, 0), (1.70, 2.03, 0)]]
    o = kit.sheet(rows, look('mesh', '#8b9296'))
    texture(o, rows, 16, 9)
    c = kit.sheet([[(x, y, .03) for x in np.linspace(-1.7, 1.7, 5)] for y in (.25, 1.98)], pic('banner', 1))
    texture(c, [[(x, y, .03) for x in np.linspace(-1.7, 1.7, 5)] for y in (.25, 1.98)], 16, 16)
    return out + [o, c]


def scaffold():
    """One bay of scaffolding, 2.5 m wide and 2 m high; bays stand side by side and on top of each other. 1 with netting."""
    out = []
    for z in (-.45, .45):
        out += [tube([(x, 0, z), (x, 2.0, z)], .024, STEEL, 6) for x in (-1.25, 1.25)] + [tube([(-1.25, y, z), (1.25, y, z)], .021, STEEL, 5) for y in (1.0, 1.95)]
    out += [tube([(x, 1.95, -.45), (x, 1.95, .45)], .021, STEEL, 5) for x in (-1.25, 1.25)] + [tube([(-1.25, .05, .47), (1.25, 1.9, .47)], .019, STEEL, 5), tube([(-1.25, .5, .45), (1.25, .5, .45)], .019, STEEL, 5)]
    out += [box(2.46, .045, .235, PLANK, (0, 1.955, -.36 + k * .24), .004) for k in range(4)] + [box(2.46, .15, .025, PLANK, (0, 2.0, .47), 0)]
    rows = [[(x, y, .52 + .03 * math.sin(x * 5 + y * 3)) for x in np.linspace(-1.25, 1.25, 6)] for y in (0, 1, 2)]
    return out + [kit.sheet(rows, look('veil', '#2f6b52', 1))]


def skip():
    """An open steel container full of rubble."""
    m = look('tint')
    prof = [(-1.72, 1.30), (-1.05, .16), (1.05, .16), (1.72, 1.30)]
    out = [prism(prof, m, -.86, .86, 'zy', .02), box(1.80, .10, 3.52, m, (0, 1.26, 0), .02), box(1.60, .02, 3.3, look('matte', '#3a3632'), (0, 1.345, 0), 0)]
    out += [box(.08, 1.1, .10, m, (s * .88, .18, z), .01) for s in (-1, 1) for z in (-.9, 0, .9)] + [cyl(.05, .16, STEEL, (s * .86 - .08, .95, z), 8, 'x') for s in (-1, 1) for z in (-1.2, 1.2)]
    rnd = np.random.default_rng(8)
    for k in range(26):
        s = .10 + rnd.random() * .22
        out.append(box(s * 1.5, s * .7, s, look(*[('stone', '#a89f90'), ('stone', '#8f5a42'), ('wood', '#9a7a52'), ('matte', '#c9c4b8')][k % 4]), ((rnd.random() - .5) * 1.3, 1.28 + rnd.random() * .12, (rnd.random() - .5) * 2.8), .01, rx=rnd.random(), ry=rnd.random() * 6, rz=rnd.random()))
    return out + [box(.14, .04, 2.6, look('wood', '#a98a62'), (.2, 1.5, .1), 0, rx=.12, ry=.5)]


def pallet():
    """A pallet: 1 bricks, 2 sacks, 3 paving slabs under film."""
    w = look('wood', '#a5875f')
    out = [box(1.2, .022, .095, w, (0, .122, z), 0) for z in np.linspace(-.35, .35, 6)] + [box(.10, .10, .8, w, (x, .02, 0), 0) for x in (-.55, 0, .55)]
    b = [box(1.12, .245, .76, look('stone', kit_tone('#a5553a', .85 + .1 * (k % 3))), (0, .145 + k * .25, 0), .004) for k in range(4)]
    b += [box(1.125, .006, .765, look('matte', '#4a2c22'), (0, .145 + k * .083, 0), 0) for k in range(1, 12)] + [box(.005, .99, .766, look('matte', '#4a2c22'), (-.56 + k * .14, .145, 0), 0) for k in range(1, 8)]
    s = [box(.58, .15, .38, look('cloth', kit_tone('#c9c2b0', .85 + .05 * ((k * 7) % 5))), ((-.29 if k % 2 else .29), .145 + (k // 4) * .145, (-.19 if k % 4 < 2 else .19)), .045, 2, ry=.03 * (k % 3 - 1)) for k in range(16)]
    f = [box(1.1, .82, .74, look('gloss', '#b9bfc2'), (0, .145, 0), .02), box(1.12, .06, .76, look('satin', '#2f5a7a'), (0, .5, 0), 0)]
    return out + part(b, 1) + part(s, 2) + part(f, 3)


def heap():
    rnd = np.random.default_rng(2)
    rows = []
    for q in np.linspace(0, 1, 6):
        rows.append([(math.cos(a) * q * 1.5 * (1 + .12 * math.sin(a * 3 + 1)), max(0, .82 * (1 - q ** 1.35) + rnd.normal() * .02 * (q < 1)), math.sin(a) * q * 1.3 * (1 + .1 * math.sin(a * 2))) for a in np.arange(17) / 16 * TAU])
        rows[-1][-1] = rows[-1][0]
    return [kit.sheet(rows, look('stone', '#b89f74')), tube([(.4, .2, .5), (.9, 1.35, .75)], .018, PLANK, 6), box(.24, .30, .02, STEEL, (.36, .05, .48), .004, rx=.35)]


def cabin():
    """A site office of steel panels."""
    m = look('tint')
    out = [box(6.0, 2.55, 2.4, m, (0, .22, 0), .03), box(6.1, .10, 2.5, look('satin', '#d8dadb'), (0, 2.75, 0), .02), box(6.04, .14, 2.44, look('satin', '#33393c'), (0, .14, 0), .01)] + [box(.3, .16, .3, CONCRETE, (x, 0, z), .01) for x in (-2.7, 0, 2.7) for z in (-1, 1)]
    out += [box(.05, 2.5, .04, m, (x, .24, 1.215), 0) for x in np.linspace(-2.9, 2.9, 24)]
    for x in (-1.9, -.1):
        out += [box(1.25, 1.0, .06, look('satin', '#e6e6e0'), (x, 1.2, 1.225), .01), box(1.1, .86, .07, look('pane', '#141a1d'), (x, 1.27, 1.228), 0)]
    return out + [box(.95, 2.05, .06, look('satin', '#e6e6e0'), (1.9, .30, 1.225), .01), box(.10, .03, .06, STEEL, (1.55, 1.3, 1.27), .005), box(1.1, .24, .6, STEEL, (1.9, 0, 1.6), .01), label(1.6, .5, pic('shop'), (-1.0, 2.24, 1.245))]


def dumpster():
    """A wheeled container for waste, its lids closed or half open."""
    m = look('tint')
    out = [prism([(-.52, .18), (.42, .18), (.60, .95), (.60, 1.08), (-.52, 1.22)], m, -.95, .95, 'zy', .015), box(2.02, .06, .07, m, (0, 1.02, .60), .01)]
    out += [box(.05, .78, .06, m, (x, .22, .50 + .02), .008, rx=.22) for x in (-.6, 0, .6)] + sides(box(.10, .12, .62, m, (1.0, .62, 0), .02), cyl(.075, .06, look('rubber', '#1a1a1b'), (.72, .09, .3), 10, 'x'), cyl(.075, .06, look('rubber', '#1a1a1b'), (.72, .09, -.36), 10, 'x'))
    out += [box(.94, .035, 1.18, look('satin', '#1c1e20'), (-.485, 1.10, .04), .01, rx=.125), box(.94, .035, 1.16, look('satin', '#1c1e20'), (.485, 1.24, -.42), .01, rx=-.55)]
    return out + [ball(.26, look('gloss', '#17191b'), (.4, 1.12, .1), 10, 6, (1.2, .7, 1)), ball(.22, look('gloss', '#e0e0da'), (.72, 1.14, .24), 9, 6, (1, .7, 1)), label(.5, .3, pic('sticker'), (-.4, .55, .533), rx=-.22)]


def bags():
    rnd = np.random.default_rng(6)
    out = []
    for k, (x, y, z) in enumerate(((-.55, 0, 0), (0, 0, .12), (.55, 0, -.05), (-.28, 0, .45), (.30, 0, .5), (-.25, .34, .1), (.28, .36, .15), (.85, 0, .3))):
        r = .28 + rnd.random() * .08
        c = look('gloss', '#15171a' if k % 5 else '#8f9a94')
        o = ball(1, c, (0, 0, 0), 11, 8, (r * 1.1, r * .92, r))
        for v in o.data.vertices:
            a = math.atan2(v.co.y, v.co.x)
            v.co *= 1 + .05 * math.sin(a * 5 + k) + float(rnd.normal()) * .025
        out += [kit.move(o, x, y + r * .80, z, ry=k), lathe([(.05, 0), (.03, .05), (.07, .12)], c, 6, (x, y + r * 1.66, z), rz=.3 * (k % 3 - 1))]
    return out + [box(.55, .42, .40, look('matte', '#a98760'), (-1.05, 0, .1), .01, ry=.3), box(.46, .30, .5, look('matte', '#b59469'), (-1.02, .42, .12), .01, ry=-.2)]


def crates():
    """A pile of crates and cartons."""
    out = []
    cols = ['#b8481e', '#2f5a8f', '#3f7a4a', '#c99a2a']
    for k, (x, y, z, r) in enumerate(((-.45, 0, 0, .05), (-.43, .30, .02, -.06), (-.46, .60, 0, .1), (.15, 0, .05, -.1), (.17, .30, .03, .05), (.70, 0, -.02, .3))):
        c = look('satin', cols[(k * 3) % 4])
        o = [box(.56, .035, .38, c, (0, 0, 0), .004)] + [box(.56, .055, .02, c, (0, h, s * .18), .003) for h in (.05, .13, .21) for s in (-1, 1)] + [box(.02, .24, .38, c, (s * .27, .02, 0), .003) for s in (-1, 1)]
        out += [kit.move(q, x, y, z, ry=r) for q in o]
    return out + [box(.48, .38, .42, look('matte', '#a98760'), (.72, .30, .0), .008, ry=-.15), box(.40, .30, .36, look('matte', '#bb9a70'), (1.22, 0, .1), .008, ry=.4)]


# --- poles
def pole():
    """A post for wires, 11 m: 1 a transformer, 2 a lamp on an arm, 3 a third row of insulators."""
    c = look('stone', '#8e8b84')
    out = [lathe([(.17, 0), (.105, 11.0), (1e-4, 11.02)], c, 10)]
    for y, w in ((10.55, 1.1), (9.75, 1.1)):
        out += [box(2 * w, .09, .09, look('iron', '#5b6063'), (0, y, .13), .008), tube([(-.6, y, .13), (0, y - .55, .12), (.6, y, .13)], .018, look('iron', '#5b6063'), 5)]
        out += [lathe([(.022, 0), (.055, .03), (.03, .06), (.055, .09), (.03, .12), (.04, .16), (1e-4, .18)], look('gloss', '#7a4a34'), 9, (x, y + .09, .13)) for x in (-1.0, -.55, .55, 1.0)]
    t = [lathe([(.05, 0), (.25, .03), (.25, .82), (.23, .88), (.06, .92), (1e-4, .93)], look('steel', '#8b9194'), 14, (.42, 7.9, .05)), box(.10, .06, .5, look('iron', '#5b6063'), (.18, 8.1, .05), 0), box(.10, .06, .5, look('iron', '#5b6063'), (.18, 8.6, .05), 0)]
    t += [lathe([(.03, 0), (.05, .05), (.03, .10), (.045, .15), (1e-4, .22)], look('gloss', '#7a4a34'), 8, (.42 + math.cos(a) * .13, 8.80, .05 + math.sin(a) * .13)) for a in (0, 2.1, 4.2)] + [box(.02, .4, .03, look('steel', '#6d7276'), (.42 + math.cos(a) * .255, 8.1, .05 + math.sin(a) * .255), 0, ry=-a) for a in np.arange(8) / 8 * TAU]
    t += [tube(kit.curve([(.42, 9.0, .18), (.7, 9.4, .2), (.55, 9.82, .13)], 4), .012, BLACK, 4), tube(kit.curve([(.30, 9.0, 0), (.1, 9.5, .2), (-.55, 9.82, .13)], 4), .012, BLACK, 4)]
    out += part(t, 1)
    l = [tube(kit.curve([(0, 7.0, .1), (0, 7.5, .5), (0, 7.62, 1.5)], 4), .03, look('steel', '#7d8387'), 6), box(.24, .10, .60, look('satin', '#8b9195'), (0, 7.58, 1.7), .03, 2), box(.18, .02, .44, LAMP, (0, 7.565, 1.72), 0)]
    out += part(l, 2)
    out += part([box(1.4, .08, .08, look('iron', '#5b6063'), (0, 7.2, -.13), .006)] + [lathe([(.02, 0), (.04, .03), (.025, .06), (.035, .10), (1e-4, .12)], look('gloss', '#d8d4c8'), 8, (x, 7.28, -.13)) for x in (-.6, -.25, .25, .6)], 3)
    return out + [box(.30, .42, .20, look('satin', '#9aa0a2'), (0, 3.1, .22), .015), box(.22, .30, .16, look('satin', '#7d8387'), (0, 2.4, .20), .012), tube([(.10, 3.0, .15), (.11, 7.4, .12)], .022, BLACK, 5), tube([(-.08, .1, .15), (-.09, 9.6, .12)], .014, BLACK, 4), label(.24, .34, pic('sticker'), (0, 1.55, .163))] + [tube([(s * .10, 1.9 + k * .45, 0), (s * .27, 1.9 + k * .45, 0)], .010, STEEL, 4) for k in range(12) for s in ((1,) if k % 2 else (-1,))]


def mirrorpost():
    out = [cyl(.038, 2.7, look('satin', '#c8641c'), (0, 0, 0), 9)]
    r = .42
    out += [lathe([(1e-4, .05), (r * .5, .038), (r * .85, .008), (r, -.02)], look('chrome', '#b9c4cc'), 22, (0, 2.55, .10), 'z'), lathe([(r, -.025), (r + .045, -.01), (r + .045, .03), (r - .005, .0)], look('satin', '#d8641c'), 22, (0, 2.55, .10), 'z'), lathe([(1e-4, -.05), (r * .8, -.04), (r + .04, -.02)], look('satin', '#d8641c'), 18, (0, 2.55, .10), 'z')]
    return out


# --- a footbridge over the road
HIGH = 7.2


def mesh(rows):
    o = kit.sheet(rows, look('mesh', '#8b9296'))
    texture(o, rows, 16, 9)
    return o


def deck():
    """A bay of a footbridge, 2.5 m along x and 3.4 m wide, its floor at height 0: 1 the railing in front, 2 and 3 close its ends, 4 leaves a gap for stairs."""
    rail = look('steel', '#a5abaf')
    out = [box(2.5, .10, 3.3, CONCRETE, (0, -.10, 0), 0)] + [box(.12, .24, 3.3, A, (x, -.34, 0), .01) for x in (-.62, .62)]
    out += [box(.12, .08, 1.3, IRON, (0, -.18, 0), .01), box(.09, .012, 1.2, look('light', '#f2f4ff'), (0, -.193, 0), 0)]

    def side(z, no=0):
        o = [box(.055, 1.10, .09, A, (x, .06, z), .006) for x in (-.625, .625)] + [tube([(-1.25, 1.17, z), (1.25, 1.17, z)], .034, rail, 7), tube([(-1.25, .14, z), (1.25, .14, z)], .016, A, 5), mesh([[(-1.25, .15, z), (1.25, .15, z)], [(-1.25, 1.14, z), (1.25, 1.14, z)]])]
        return part(o, no) if no else o
    for z in (-1.70, 1.70):
        k = math.copysign(1, z)
        out += [box(2.5, .62, .03, A, (0, -.56, z), 0), box(2.5, .045, .20, A, (0, -.60, z - k * .06), 0), box(2.5, .05, .16, A, (0, .03, z), 0)] + [box(.03, .56, .12, A, (x, -.55, z + k * .06), 0) for x in (-.625, .625)]
    out += side(-1.70) + side(1.70, 1)
    for x in (-1.0, 1.0):
        out += part([tube([(x - .25, 1.17, 1.7), (x + .25, 1.17, 1.7)], .034, rail, 7), box(.055, 1.10, .09, A, (x * .78, .06, 1.7), .006), mesh([[(x - .25, .15, 1.7), (x + .25, .15, 1.7)], [(x - .25, 1.14, 1.7), (x + .25, 1.14, 1.7)]])], 4)
    for n, x in ((2, 1.22), (3, -1.22)):
        out += part([kit.move(o, x, 0, 0) for o in (tube([(0, 1.17, -1.7), (0, 1.17, 1.7)], .034, rail, 7), box(.09, 1.10, .055, A, (0, .06, 0), .006), mesh([[(0, .15, -1.68), (0, .15, 1.68)], [(0, 1.14, -1.68), (0, 1.14, 1.68)]]))] + [box(.03, .62, 3.4, A, (x, -.56, 0), 0)], n)
    return out


def pier():
    """What carries a footbridge: two columns with a head, its top under the girders."""
    top = HIGH - .60
    out = [box(.34, .30, 3.5, A, (0, top - .30, 0), .02)]
    for z in (-1.05, 1.05):
        out += [box(.32, top - .30, .30, A, (0, 0, z), .02), box(.62, .04, .60, IRON, (0, 0, z), .006), box(.40, .55, .38, CONCRETE, (0, 0, z), .03)] + [cyl(.022, .05, STEEL, (x, .04, z + q), 6) for x in (-.24, .24) for q in (-.22, .22)]
        out += [prism([(z, top - 1.1), (z, top - .30), (z - math.copysign(.62, z), top - .30)], A, -.03, .03, 'zy')]
        out += [box(.335, .16, .315, look('satin', '#d8a21c' if k % 2 else '#1a1b1c'), (0, 1.0 + k * .16, z), .002) for k in range(5)]
    return out + [box(.10, .16, 1.9, A, (0, 2.9, 0), .01)]


def flight():
    """Stairs to a footbridge, 1.5 m wide: they begin at its floor at z = 1.7 and go down along +z to the ground, 13 m away."""
    n, go, land = 42, .285, 1.3
    rise, half, rail = HIGH / n, n // 2, look('steel', '#a5abaf')
    out = []
    for k in range(n):
        z = 1.70 + k * go + (land if k >= half else 0)
        out.append(box(1.44, .045, go + .02, IRON, (0, HIGH - (k + 1) * rise, z + go / 2), .004))
        out.append(box(1.42, .035, .03, look('satin', '#c9a23a' if k in (0, half) else '#5b6165'), (0, HIGH - (k + 1) * rise + .012, z + go), 0))
    mid = (HIGH - half * rise, 1.70 + half * go)
    out.append(box(1.44, .06, land, CONCRETE, (0, mid[0] - .06, mid[1] + land / 2), .005))
    line = [(1.70, HIGH), (mid[1], mid[0]), (mid[1] + land, mid[0]), (mid[1] + land + half * go, 0)]
    for x in (-.75, .75):
        for (z0, y0), (z1, y1) in zip(line, line[1:]):
            out.append(prism([(z0, y0 + .10), (z1, y1 + .10), (z1, max(0, y1 - .30)), (z0, y0 - .30)], A, x - .02, x + .02, 'zy'))
            m = max(1, round((z1 - z0) / 1.3))
            for k in range(m + (z1 == line[-1][0])):
                t = k / m
                z, y = z0 + (z1 - z0) * t, y0 + (y1 - y0) * t
                out.append(box(.05, 1.12, .05, A, (x, y + .02, z), .006))
            out.append(tube([(x, y0 + 1.14, z0), (x, y1 + 1.14, z1)], .030, rail, 7))
            out.append(mesh([[(x, y0 + .12, z0), (x, y1 + .12, z1)], [(x, y0 + 1.10, z0), (x, y1 + 1.10, z1)]]))
        for z, y in ((mid[1] + .2, mid[0]), (mid[1] + land + half * go * .5, mid[0] * .5)):
            out += [box(.14, y - .28, .14, A, (x, 0, z), .01), box(.34, .03, .34, IRON, (x, 0, z), .004)]
    return out


# --- race day
def stand():
    """A bay of a grandstand, 6 m wide: six rows of seats on steel, open below, with a cloth in front."""
    s, d = look('steel', '#9aa0a4'), look('satin', '#33393c')
    out = [box(6.0, .05, .26, look('steel', '#7d8386'), (0, .95, .53), 0)]
    rows, y0, dy, dz = 6, .95, .42, .82
    for k in range(rows):
        y, z = y0 + k * dy, -k * dz
        out += [box(6.0, .05, dz, look('steel', '#7d8386'), (0, y, z), 0), box(6.0, dy - .05, .02, d, (0, y - dy + .05, z + dz / 2), 0)]
        seats = [box(.44, .04, .38, A, (-2.75 + i * .5, y + .40, z - .10), 0) for i in range(12)] + [box(.44, .30, .035, A, (-2.75 + i * .5, y + .44, z - .30), 0) for i in range(12)]
        strips = [box(5.94, .04, .38, A, (0, y + .40, z - .10), 0), box(5.94, .30, .035, A, (0, y + .44, z - .30), 0)]
        for o in seats:
            o['till'] = 1
        for o in strips:
            o['from'] = 2
        out += seats + strips + [box(6.0, .05, .05, s, (0, y + .36, z - .12), 0)]
    top, back = y0 + (rows - 1) * dy, -(rows - 1) * dz - dz / 2
    for x in (-3, -1, 1, 3):
        out += [tube([(x, y0 - .10, .62), (x, top - .02, back)], .045, s, 6), tube([(x, 0, back), (x, top + 1.1, back)], .040, s, 6), tube([(x, 0, .64), (x, y0 + 1.05, .64)], .035, s, 6), tube([(x, 0, -1.6), (x, y0 + 2 * dy, -1.6)], .035, s, 6), tube([(x, .1, .64), (x, y0 + 2 * dy, -1.6)], .022, s, 5), tube([(x, .1, -1.6), (x, top, back)], .022, s, 5)]
    out += [tube([(-3, y, .66), (3, y, .66)], .024, s, 6) for y in (y0 + .55, y0 + 1.05)] + [tube([(-3, top + h, back), (3, top + h, back)], .024, s, 6) for h in (.55, 1.1)]
    c = [[(x, y, .70) for x in np.linspace(-3, 3, 7)] for y in (.04, y0 + 1.0)]
    o = kit.sheet(c, pic('banner'))
    texture(o, c, 16, 16)
    return out + [o]


def riser():
    """A terrace to stand on behind the boards of a bend, 2.5 m wide and 1.9 m deep, its front at z = 0; the steps are 1.05, 1.35 and 1.65 m high."""
    s, out = look('steel', '#9aa0a4'), []
    for k in range(3):
        y, z = 1.05 + .30 * k, -.01 - .63 * (k + .5)
        out += [box(2.5, .045, .62, PLANK, (0, y - .045, z), .004), box(2.5, .25, .02, look('matte', '#26231f'), (0, y - .295, z + .30), 0)]
    for x in (-1.21, 1.21):
        out += [tube([(x, 0, 0), (x, 2.02, 0)], .028, s, 6), tube([(x, 0, -1.92), (x, 2.75, -1.92)], .028, s, 6), tube([(x, .95, 0), (x, 1.58, -1.92)], .022, s, 5), tube([(x, .12, 0), (x, 1.45, -1.92)], .018, s, 5)]
    out += [tube([(-1.25, y, 0), (1.25, y, 0)], .024, s, 6) for y in (1.52, 2.02)] + [tube([(-1.25, y, -1.92), (1.25, y, -1.92)], .022, s, 5) for y in (.4, 2.2, 2.75)]
    c = [[(x, y, .035) for x in np.linspace(-1.24, 1.24, 6)] for y in (.05, 1.02)]
    o = kit.sheet(c, pic('banner'))
    texture(o, c, 16, 16)
    return out + [o]


def feather():
    """A tall narrow flag on a bent rod."""
    path = kit.curve([(0, 0, 0), (0, 2.2, 0), (.05, 3.5, 0), (.42, 4.3, 0), (.95, 4.25, 0)], 5)
    out = [box(.55, .05, .55, BLACK, (0, 0, 0), .01), tube(path, .016, look('satin', '#d8d8d2'), 5)]
    ys = np.linspace(.95, 4.22, 9)
    rows = []
    for y in ys:
        x0 = float(np.interp(y, [p[1] for p in path[:16]], [p[0] for p in path[:16]]))
        w = .84 * min(1, .35 + (y - .95) * .9) if y < 3.6 else .92 - max(0, y - 3.75) * .55 - x0
        rows.append([(x0 + w * t, y, 0) for t in np.linspace(0, 1, 5)])
    o = kit.sheet(rows, pic('pennant', kind='flag'))
    texture(o, rows, 16, 16)
    return out + [o]


def flagpole():
    out = [lathe([(.14, 0), (.14, .3), (.06, .4), (.035, 8.8)], look('satin', '#d8d8d2'), 10), ball(.075, look('chrome', '#c9a94a'), (0, 8.85, 0), 10, 7), tube([(.05, .9, 0), (.045, 8.6, 0)], .006, BLACK, 3)]
    rows = [[(.05 + 2.4 * t, 7.05 + 1.55 * v, 0) for t in np.linspace(0, 1, 11)] for v in np.linspace(0, 1, 5)]
    o = kit.sheet(rows, pic('ensign', kind='flag'))
    texture(o, rows, 16, 16)
    return out + [o]


def wallflag():
    """A flag on a pole that leans out of a wall along +x."""
    k = (math.sin(.9), math.cos(.9))
    out = [tube([(0, 0, 0), (3.2 * k[0], 3.2 * k[1], 0)], .032, look('satin', '#d8d8d2'), 7), ball(.06, look('chrome', '#c9a94a'), (3.24 * k[0], 3.24 * k[1], 0), 8, 6), box(.10, .34, .22, IRON, (0, -.12, 0), .01)]
    rows = [[((3.1 - 1.7 * t) * k[0], (3.1 - 1.7 * t) * k[1] - 1.15 * (1 - v), 0) for t in np.linspace(0, 1, 8)] for v in np.linspace(0, 1, 4)]
    o = kit.sheet(rows, pic('ensign', kind='flag'))
    texture(o, rows, 16, 16)
    return out + [o]


def tent():
    """A folding pavilion, 3 by 3 m, with a peaked roof."""
    w = look('satin', '#c9cdd0')
    out = [cyl(.03, 2.2, w, (x, 0, z), 7) for x in (-1.45, 1.45) for z in (-1.45, 1.45)]
    n = 6
    for k in range(4):
        rows = []
        for t in np.linspace(0, 1, n):
            y = 2.32 + 1.05 * t ** 1.7
            e = 1.52 * (1 - t) + .02
            rows.append([(e * u, y - .05 * (1 - u * u) * math.sin(t * math.pi), e) for u in np.linspace(-1, 1, 5)])
        out.append(kit.move(kit.sheet(rows, A), ry=k * TAU / 4))
        for half in (-1, 0):
            v = [[(1.53 * u, y, 1.535) for u in np.linspace(half, half + 1, 3)] for y in (2.04, 2.33)]
            o = kit.sheet(v, pic('shop'))
            texture(o, v, 16, 16)
            out.append(kit.move(o, ry=k * TAU / 4))
    out += [box(2.6, .05, .75, look('satin', '#d8d8d2'), (0, .92, .9), .01), box(2.62, .86, .02, look('cloth', '#23262a'), (0, .07, 1.27), 0), box(3.0, 2.0, .02, look('cloth', '#d8d6ce'), (0, .1, -1.46), 0)]
    return out + [box(.4, .34, .34, look('satin', c), (x, .97, .85), .02) for x, c in ((-.9, '#b8281e'), (-.2, '#e6e2d4'), (.6, '#2f5a8f'))]


def speaker():
    p = look('satin', '#26282b')
    out = [cyl(.03, 4.2, p, (0, 0, 0), 8)] + around(lambda k: [tube([(0, .9, 0), (0, 0, .55)], .016, p, 5)], 3)
    for s in (-1, 1):
        o = [box(.42, .66, .36, BLACK, (0, 0, 0), .03, 2), box(.36, .58, .01, look('matte', '#1c1d1f'), (0, .04, .182), 0), lathe([(.13, 0), (.10, -.03), (1e-4, -.04)], look('matte', '#2b2d30'), 14, (0, .22, .19), 'z')]
        out += [kit.move(q, s * .24, 3.7, 0, ry=s * .5) for q in o]
    return out


def tower():
    """A scaffold tower with a platform, a camera on a stand and a cloth around it."""
    out = []
    for x in (-1, 1):
        for z in (-1, 1):
            out.append(tube([(x * 1.0, 0, z * .9), (x * 1.0, 4.6, z * .9)], .028, STEEL, 6))
    for y in (.3, 1.6, 2.9, 3.45, 4.0, 4.55):
        out += [tube([(-1, y, z), (1, y, z)], .020, STEEL, 5) for z in (-.9, .9)] + [tube([(x, y, -.9), (x, y, .9)], .020, STEEL, 5) for x in (-1, 1)]
    out += [tube([(-1, .3, .92), (1, 1.6, .92)], .018, STEEL, 5), tube([(1, 1.6, .92), (-1, 2.9, .92)], .018, STEEL, 5), tube([(1.02, .3, -.9), (1.02, 1.6, .9)], .018, STEEL, 5), tube([(-1.02, .3, .9), (-1.02, 1.6, -.9)], .018, STEEL, 5), box(2.0, .05, 1.8, PLANK, (0, 2.95, 0), 0)]
    v = [[(1.02 * u, y, .94) for u in np.linspace(-1, 1, 3)] for y in (3.0, 3.98)]
    o = kit.sheet(v, pic('banner'))
    texture(o, v, 16, 16)
    out.append(o)
    out += around(lambda k: [tube([(0, 4.25, .5), (0, 3.0, .85)], .018, BLACK, 5)], 1) + [tube([(0, 4.3, .45), (x, 3.0, z)], .018, BLACK, 5) for x, z in ((-.35, .1), (.35, .1))]
    return out + [box(.20, .24, .52, BLACK, (0, 4.32, .45), .03, 2), lathe([(.07, 0), (.09, .22), (.07, .24)], BLACK, 12, (0, 4.45, .70), 'z'), box(.12, .10, .18, BLACK, (.02, 4.56, .3), .02)]


def crowdfence():
    """A steel crowd barrier, 2.3 m."""
    c = look('steel', '#a5abaf')
    out = [tube(kit.curve([(-1.12, .16, 0), (-1.14, .9, 0), (-1.0, 1.08, 0), (1.0, 1.08, 0), (1.14, .9, 0), (1.12, .16, 0)], 4), .020, c, 6), tube([(-1.13, .20, 0), (1.13, .20, 0)], .016, c, 5)]
    return out + [tube([(x, .20, 0), (x, 1.08, 0)], .009, c, 4) for x in np.linspace(-.98, .98, 14)] + [tube([(x, .02, -.32), (x, .18, 0), (x, .02, .32)], .018, c, 5) for x in (-.85, .85)]


def guard():
    """A fixed railing at the kerb, 2.4 m."""
    c = look('iron', '#23282a')
    out = [tube([(x, 0, 0), (x, 1.02, 0)], .026, c, 7) for x in (-1.16, 1.16)] + [tube([(-1.16, y, 0), (1.16, y, 0)], r, c, 6) for y, r in ((1.0, .024), (.84, .014), (.16, .014))] + [ball(.036, c, (x, 1.05, 0), 8, 6) for x in (-1.16, 1.16)]
    return out + [tube([(x, .16, 0), (x, .84, 0)], .009, c, 4) for x in np.linspace(-1.0, 1.0, 13)] + [tube([(x + math.cos(a) * .055, .92 + math.sin(a) * .055, 0) for a in np.arange(8) / 8 * TAU], .008, c, 4, True) for x in np.linspace(-1.0, 1.0, 9)]


def tyres():
    """A stack of old tyres."""
    out = []
    for k in range(4):
        out.append(lathe([(.19, -.08), (.27, -.095), (.31, -.06), (.31, .06), (.27, .095), (.19, .08)], look('rubber', '#17181a' if k != 2 else '#b9b9b2'), 18, (.02 * (k % 2), .10 + k * .195, .015 * (k % 3))))
    return out


def cloth():
    """A banner held up by two people, 2.6 by .8 m; its lower edge is at the height of their chests."""
    rows = [[(1.3 * u, y, .03 * math.sin(u * 5)) for u in np.linspace(-1, 1, 11)] for y in np.linspace(1.10, 1.92, 4)]
    o = kit.sheet(rows, pic('banner', kind='flag'))
    texture(o, rows, 16, 16)
    return [o] + [tube([(x, .95, .02), (x, 1.98, .02)], .014, look('wood', '#b89a6c'), 5) for x in (-1.3, 1.3)]


def drape():
    """A banner tied to a barrier or a railing, 2.3 by .85 m."""
    rows = [[(1.15 * u, y, .035 + .018 * math.sin(u * 9 + y * 4)) for u in np.linspace(-1, 1, 9)] for y in np.linspace(.13, .98, 3)]
    o = kit.sheet(rows, pic('banner'))
    texture(o, rows, 16, 16)
    return [o]


def hedge():
    """A clipped hedge, 4 m."""
    body = box(3.90, .91, .66, look('leaf', '#304e27'), (0, 0, 0), .12, 3)
    body['sharp'] = 180
    return [body] + foliage([((0, .47, 0), (1.99, .48, .355))], 2200, '#34542b', .10, 7)


def topiary():
    """A clipped cone in a wooden tub."""
    c = look('tint', '#ffffff')
    out = [box(.80, .55, .80, c, (0, .05, 0), .02)] + [box(.09, .66, .09, c, (x, 0, z), .01) for x in (-.38, .38) for z in (-.38, .38)] + [ball(.055, c, (x, .70, z), 8, 6) for x in (-.38, .38) for z in (-.38, .38)]
    cone = lathe([(.10, .58), (.46, .66), (.50, 1.0), (.39, 1.5), (.26, 2.0), (.12, 2.5), (1e-4, 2.86)], look('leaf', '#2d4a25'), 14)
    cone['sharp'] = 180
    return out + [cone] + foliage([((0, .98, 0), (.55, .34, .55)), ((0, 1.35, 0), (.46, .42, .46)), ((0, 1.8, 0), (.34, .42, .34)), ((0, 2.3, 0), (.20, .40, .20)), ((0, 2.62, 0), (.10, .30, .10))], 240, '#2f4f28', .095)


def trampole():
    """A post with an arm that carries the wire of a tram, 3.4 m out along +z."""
    p = look('iron', '#39423f')
    out = [lathe([(.24, 0), (.24, .06), (.13, .12), (.125, 1.1), (.10, 1.2), (.075, 7.6), (1e-4, 7.75)], p, 12), tube([(0, 6.45, 0), (0, 6.55, 3.6)], .032, p, 7), tube([(0, 7.45, 0), (0, 6.56, 2.5)], .014, p, 5)]
    out += [tube([(0, 6.55, 3.3), (0, 6.05, 3.4)], .016, p, 5), box(.05, .07, .36, look('gloss', '#7a4a34'), (0, 6.50, 1.0), .01)]
    return out + [box(.30, .44, .02, look('satin', '#d8a21c'), (0, 1.9, .118), .008), label(.26, .30, pic('warn'), (0, 1.97, .130))]


def screen():
    """A picture wall on a truss, 6.4 m wide."""
    s, out = look('steel', '#8f959a'), []
    for x in (-3.45, 3.45):
        for a, b in ((-.16, -.16), (.16, -.16), (-.16, .16), (.16, .16)):
            out.append(tube([(x + a, 0, b), (x + a, 7.2, b)], .025, s, 5))
        for k in range(12):
            y, q = .3 + k * .58, .16 if k % 2 else -.16
            out += [tube([(x - q, y, z), (x + q, y + .58, z)], .012, s, 4) for z in (-.16, .16)]
        out += [box(1.1, .18, 1.6, CONCRETE, (x, 0, -.2), .02), tube([(x, 4.6, -.16), (x, .18, -1.9)], .025, s, 5), box(.8, .5, .8, CONCRETE, (x, 0, -1.9), .02)]
    for y in (6.75, 7.1):
        out += [tube([(-3.6, y, z), (3.6, y, z)], .022, s, 5) for z in (-.16, .16)]
    out += [box(6.4, 3.65, .22, BLACK, (0, 2.9, .05), .02), label(6.2, 3.46, pic('screen', kind='neon'), (0, 2.995, .162))]
    return out + [box(.30, .34, .34, BLACK, (x, 6.45, .30), .02) for x in (-2.4, 0, 2.4)]


def flood():
    """A mast with six floodlights, 10 m; it stands on a trailer."""
    s, out = look('steel', '#8f959a'), []
    out += [box(1.3, .62, 2.1, look('satin', '#c98a1c'), (0, .42, 0), .03, 2), box(1.34, .10, 2.3, IRON, (0, .32, 0), .01)] + [cyl(.30, .18, look('rubber', '#151516'), (x, .30, 0), 14, 'x') for x in (-.82, .64)]
    out += [tube([(x, .34, z), (x * 2.2, .04, z * 1.5)], .03, s, 5) for x in (-.6, .6) for z in (-.9, .9)]
    out += [box(.16, 4.2, .16, s, (0, .9, 0), .01), box(.11, 3.0, .11, s, (0, 5.0, 0), .01), box(.07, 2.2, .07, s, (0, 7.9, 0), .01), box(2.3, .07, .07, s, (0, 9.5, 0), .01), box(2.3, .07, .07, s, (0, 8.9, 0), .01)]
    for y in (9.38, 8.78):
        for x in (-.85, 0, .85):
            out += [kit.move(o, x, y, .12, rx=.45) for o in (box(.62, .42, .16, BLACK, (0, 0, 0), .02), box(.54, .34, .012, look('light', '#f2f4ff'), (0, .04, .083), 0))]
    return out


def legs():
    """What carries a stand above lower ground: a bay of steel, 6 by 4.4 m and 3 m high, its top at height 0."""
    s, out = look('steel', '#80868a'), []
    for z in (-4.0, -1.8, .36):
        out += [tube([(x, -3, z), (x, 0, z)], .045, s, 6) for x in (-3, -1, 1, 3)] + [tube([(-3, y, z), (3, y, z)], .03, s, 5) for y in (-.1, -1.6)]
        out += [tube([(-3, -3, z), (-1, -.1, z)], .022, s, 4), tube([(3, -3, z), (1, -.1, z)], .022, s, 4)]
    return out + [tube([(x, y, -4.0), (x, y, .36)], .03, s, 5) for x in (-3, 3) for y in (-.1, -1.6)] + [tube([(x, -3, -4.0), (x, -.1, .36)], .022, s, 4) for x in (-3, 3)]


# Every figure by its name in the game.
FIGURES = {f.__name__: f for f in (
    lamp, mast, twin, signal, mastarm, sign, plate, direct, cabinet, bench, bench2, binring, bollard, planter, tub, grate, chair, table, parasol, heater, menu,
    awningbar, kiosk, morris, mupi, shelter, stop, phone, hydrant, newsbox, mailbox, meter, rack, fount, metro, stall, cart, cone, barrier, fence, scaffold, skip,
    pallet, heap, cabin, dumpster, bags, crates, pole, mirrorpost, stand, feather, flagpole, wallflag, tent, speaker, tower, crowdfence, guard, tyres,
    cloth, drape, books, hedge, topiary, trampole, screen, flood, legs, riser, deck, pier, flight)}
FIGURES['mastarm2'] = lambda: mastarm(1)


def lighter(objs, lod):
    """The same thing with small pieces left out and round ones made coarser."""
    small, ratio = {1: (.085, .42), 2: (.24, .16)}[lod]
    out = []
    for o in kit.clone(objs):
        if 'leaves' in o:
            if lod == 1:
                out.append(twigs(o['leaves'], 2, 1.3) if len(o.data.polygons) < 400 else twigs(o['leaves'], 3, 1.45))
            continue
        d = sorted(o.dimensions)
        flat = any('print' in s.material.name or 'flag' in s.material.name or 'light|' in s.material.name for s in o.material_slots)
        if d[2] < small * (1.6 if d[1] < .02 else 1) and not flat or lod == 2 and d[1] < .03 and d[2] < 1.2:
            continue
        n = len(o.data.polygons)
        if n > 14 and not flat:
            kit.thin(o, max(ratio, 8 / n))
        elif n > 6 and lod == 2 and not flat:
            kit.modifier(o, 'DECIMATE', decimate_type='DISSOLVE', angle_limit=.5)
        out.append(o)
    return out


def build(name):
    """The three levels of a thing; a piece may be made for some of them only (from, till)."""
    kit.reset()
    objs = FIGURES[name]()
    out, base = {}, None
    for lod in range(3):
        l = [o for o in objs if o.get('from', 0) <= lod <= o.get('till', 2)]
        l = lighter(l, lod) if lod else l
        m = kit.Mesh(l, 34, True)
        base = m.p if base is None else base
        # The middle level borrows the shade of the full thing, unless some pieces stand for others there.
        m.shade(24 if lod == 0 else 14, .6, True, None if lod == 2 or any(o.get('from', 9) <= lod for o in objs) else base)
        m.ao = .15 + .85 * m.ao
        r, ix, s = kit.arrays(m)
        out[f'{name}_{lod}'] = (r, ix, {'s': s})
        if lod == 0:
            first = m.tris
    print(name, 'tris', first, *(len(out[f'{name}_{k}'][1]) // 3 for k in (1, 2)))
    return out, None


def show(name, path):
    kit.reset()
    objs = FIGURES[name]()
    m = kit.Mesh(objs)
    lo, hi = m.p.min(0), m.p.max(0)
    c, r = (lo + hi) / 2, float(np.linalg.norm(hi - lo)) / 2
    e = np.array([.55, .30, 1.0])
    e = c + e / np.linalg.norm(e) * r * 3.5
    kit.preview(objs, path, tuple(e), tuple(c), 60, (560, 560), (.8, .25, .9))
