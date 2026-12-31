"""People of the streets for art/street.py.

A figure is a set of garments. Each is a distance field made of soft shapes, turned into a skin and thinned out.
All figures share one skeleton (JOINTS), so the game moves them with one set of poses (client/crowd.js holds the same joints).
What a vertex carries: two bones, the share of the first and the region: which colour it takes, or which thing in hand it belongs to.
"""
import math

import bpy
import numpy as np
import openvdb as vdb
from mathutils import Vector

import street_kit as kit

# Left is +x. Arms hang away from the body, half way between down and level, so that both ends of their travel stay smooth.
JOINTS = {
    'pelvis': (0, .97, 0), 'chest': (0, 1.07, 0), 'head': (0, 1.47, -.015),
    'arm': (.178, 1.42, -.015), 'fore': (.369, 1.208, -.025), 'hand': (.5225, 1.011, .026),
    'thigh': (.092, .925, 0), 'shin': (.10, .505, .012), 'foot': (.105, .085, -.02),
}
# Numbers of the bones, the same as in client/crowd.js: 0 pelvis, 1 chest, 2 head, 3 armL, 4 foreL, 5 armR, 6 foreR, 7 thighL, 8 shinL, 9 footL,
# 10 thighR, 11 shinR, 12 footR, 13 grip.
REGIONS = ['skin', 'hair', 'top', 'legs', 'shoes', 'inner', 'fixed', 'accent', 'cap', 'phone', 'pack', 'bag', 'glasses', 'scarf', 'pole', 'flag', 'camera', 'beard']
TONES = {'skin': '#c99a7c', 'hair': '#2c1e16', 'top': '#34506e', 'legs': '#3a4352', 'shoes': '#e4e0d6', 'inner': '#e8e6df', 'accent': '#b3372a', 'beard': '#2c1e16'}
HAND = np.array(JOINTS['hand'])
FORE = (HAND - np.array(JOINTS['fore'])) / np.linalg.norm(HAND - np.array(JOINTS['fore']))
# Where the right hand holds things. They have a bone of their own, turned by the pose and not by the arm.
GRIP = (HAND + FORE * .10) * np.array((-1, 1, 1))


# --- soft shapes; P is (x, y, z), three arrays
def cone(P, a, ra, b, rb, flat=(1, 1, 1)):
    f = np.array(flat, float)
    a, b = np.array(a, float) / f, np.array(b, float) / f
    x, y, z = (P[i] / f[i] - a[i] for i in range(3))
    d = b - a
    t = np.clip((x * d[0] + y * d[1] + z * d[2]) / max(float(d @ d), 1e-9), 0, 1)
    return (np.sqrt((x - t * d[0]) ** 2 + (y - t * d[1]) ** 2 + (z - t * d[2]) ** 2) - (ra + (rb - ra) * t)) * f.min()


def egg(P, c, r):
    x, y, z = (P[i] - c[i] for i in range(3))
    k0 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2)
    k1 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def brick(P, c, h, r=.005):
    q = [np.abs(P[i] - c[i]) - h[i] + r for i in range(3)]
    return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r


def body(P, rows, out=0, e=2.35):
    """An upright trunk; rows: height, half width, half depth, how far forward."""
    r = np.array(rows, float)
    a, b, c = (np.interp(P[1], r[:, 0], r[:, i]) for i in (1, 2, 3))
    a, b = a + out, b + out
    q = (np.abs(P[0] / a) ** e + np.abs((P[2] - c) / b) ** e) ** (1 / e)
    side = (q - 1) * np.minimum(a, b)
    return smax(side, np.maximum(r[0, 0] - out - P[1], P[1] - r[-1, 0] - out), .02)


def smin(a, b, k=.03):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k=.01):
    return -smin(-a, -b, k)


def both(P, f):
    """A shape and its mirror image."""
    return np.minimum(f(P), f((-P[0], P[1], P[2])))


def skin(f, lo, hi, region, tris, col='#ffffff', step=.0085):
    """The surface of a field as an object of about the wanted number of triangles."""
    n = [int((hi[i] - lo[i]) / step) + 2 for i in range(3)]
    P = np.meshgrid(*[lo[i] + np.arange(n[i]) * step for i in range(3)], indexing='ij')
    d = f(P).astype(np.float32)
    for ax in range(3):  # closed at the border of its box
        for end in (0, -1):
            d[(slice(None),) * ax + (end,)] = step
    g = vdb.FloatGrid(1.0)
    g.copyFromArray(d)
    v, _, q = g.convertToPolygons(0.0, 0.0)
    v = v * step + np.array(lo)
    me = bpy.data.meshes.new(region)
    me.from_pydata([kit.B(p) for p in v], [], [tuple(int(i) for i in r) for r in q])
    me.materials.append(kit.material(kit.look('matte', col, REGIONS.index(region))))
    o = kit.put(me, region)
    bm = kit.bmesh.new()
    bm.from_mesh(me)
    kit.bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    kit.modifier(o, 'SMOOTH', factor=.5, iterations=3)
    kit.thin(o, min(1, tris / (2 * max(1, len(o.data.polygons)))))
    o['region'], o['tris'] = region, tris
    return o


def tag(o, region, tris=None):
    """Marks a hand-made object as part of a figure."""
    o['region'], o['tris'] = region, tris or len(o.data.polygons) * 2
    return o


# --- the body
MAN = [(.86, .150, .104, -.008), (.95, .160, .112, -.010), (1.04, .150, .106, -.002), (1.12, .146, .106, .004), (1.22, .160, .113, .006), (1.32, .176, .117, .002), (1.39, .170, .104, -.012), (1.44, .120, .078, -.020), (1.47, .070, .062, -.022)]
WOMAN = [(.84, .160, .108, -.012), (.93, .170, .116, -.014), (1.03, .140, .098, -.002), (1.10, .122, .088, .003), (1.19, .134, .100, .010), (1.27, .148, .120, .020), (1.34, .146, .098, .000), (1.40, .134, .080, -.014), (1.44, .095, .066, -.020), (1.47, .058, .054, -.022)]


def wide(rows, k, belly=0):
    return [(y, a * k, b * k + belly * math.exp(-((y - 1.08) / .13) ** 2), c + belly * .7 * math.exp(-((y - 1.08) / .13) ** 2)) for y, a, b, c in rows]


def face(P, w=1.0):
    f = lambda q: None
    d = egg(P, (0, 1.685, -.008), (.077 * w, .098, .097))
    d = smin(d, egg(P, (0, 1.625, .026), (.060 * w, .080, .066)), .03)
    d = smin(d, egg(P, (0, 1.583, .042), (.046 * w, .036, .046)), .025)
    d = smin(d, egg(P, (0, 1.566, .064), (.021, .017, .021)), .02)
    d = smin(d, both(P, lambda q: egg(q, (.042, 1.632, .052), (.025, .024, .026))), .02)
    d = smin(d, cone(P, (-.036, 1.674, .077), .013, (.036, 1.674, .077), .013), .014)
    d = smax(d, -both(P, lambda q: egg(q, (.031, 1.654, .100), (.018, .011, .013))), .012)
    d = smin(d, cone(P, (0, 1.664, .092), .008, (0, 1.628, .111), .0135), .010)
    d = smin(d, cone(P, (-.019, 1.596, .085), .0075, (.019, 1.596, .085), .0075), .008)
    d = smin(d, both(P, lambda q: egg(q, (.080 * w, 1.645, -.006), (.010, .031, .020))), .006)
    return smin(d, cone(P, (0, 1.43, -.028), .056 * w, (0, 1.60, -.008), .053 * w), .025)


def head(w=1.0, tris=430):
    return skin(lambda P: face(P, w), (-.11, 1.40, -.13), (.11, 1.80, .145), 'skin', tris, step=.006)


HAIRLINE = ((-.12, 1.575), (-.06, 1.60), (-.02, 1.655), (.01, 1.672), (.045, 1.692), (.062, 1.728), (.10, 1.742))


def scalp(P, out=.0, line=HAIRLINE, up=0):
    z, y = zip(*line)
    d = egg(P, (0, 1.700 + up * .4, -.018), (.083 + out, .098 + out + up * .6, .101 + out))
    return smax(d, np.interp(P[2], z, y) - P[1], .010)


def hair(style, tris=200):
    if style == 'short':
        f = lambda P: smin(scalp(P), smax(egg(P, (.008, 1.757, .030), (.058, .036, .062)), 1.735 - P[1], .01), .02)
    elif style == 'crop':
        f = lambda P: scalp(P, -.004)
    elif style == 'long':
        def f(P):
            d = scalp(P, .010, ((-.12, 1.45), (-.02, 1.45), (.0, 1.60), (.03, 1.690), (.066, 1.738), (.10, 1.745)))
            d = smin(d, cone(P, (0, 1.66, -.062), .092, (.01, 1.36, -.100), .070, (1, 1, .52)), .03)
            return smin(d, both(P, lambda q: cone(q, (.074, 1.68, .015), .020, (.086, 1.42, .034), .026)), .02)
    elif style == 'bob':
        f = lambda P: smax(egg(P, (0, 1.672, -.020), (.100, .122, .108)), -egg(P, (0, 1.612, .100), (.064, .112, .085)), .012)
    elif style == 'tail':
        f = lambda P: smin(scalp(P, .002), cone(P, (0, 1.715, -.108), .030, (.012, 1.44, -.150), .020), .012)
    elif style == 'bun':
        f = lambda P: smin(scalp(P, .002), egg(P, (0, 1.742, -.108), (.044, .042, .042)), .010)
    elif style == 'curls':
        f = lambda P: smax(egg(P, (0, 1.705, -.018), (.122, .128, .128)) + .008 * np.sin(P[0] * 95) * np.sin(P[1] * 95) * np.sin(P[2] * 95), -egg(P, (0, 1.625, .108), (.072, .105, .085)), .012)
    return skin(f, (-.15, 1.30, -.20), (.15, 1.86, .13), 'hair', tris, step=.0065)


def beard(tris=70):
    f = lambda P: smax(smax(face(P) - .0055, P[1] - np.interp(P[2], (0, .05, .09, .12), (1.645, 1.612, 1.601, 1.601)), .006), .002 - P[2], .006)
    return skin(lambda P: smax(f(P), -cone(P, (-.016, 1.596, .097), .008, (.016, 1.596, .097), .008), .003), (-.10, 1.52, -.02), (.10, 1.68, .13), 'beard', tris, step=.005)


def hands(tris=150):
    """Open hands, flat towards the body, with the thumb apart."""
    side = np.cross(FORE, (0, 0, 1))
    side /= np.linalg.norm(side)

    def f(P):
        at = lambda a, c=0: tuple(HAND + FORE * a + np.array((0, 0, 1)) * c)
        t = np.abs((P[0] - HAND[0]) * side[0] + (P[1] - HAND[1]) * side[1] + (P[2] - HAND[2]) * side[2])
        palm = np.maximum(cone(P, at(-.02), .026, at(.080), .042), t - .017)
        fingers = np.maximum(smin(cone(P, at(.075, .016), .024, at(.165, .021), .015), cone(P, at(.075, -.014), .024, at(.150, -.021), .014), .012), t - .010)
        return smin(smin(palm, fingers, .012), cone(P, at(.020, .026), .014, at(.085, .064), .010), .012)
    return skin(lambda P: both(P, f), (-.72, .78, -.08), (.72, 1.08, .16), 'skin', tris, step=.006)


def arms(P, r0, r1, r2, end=1.0, out=0):
    """Both arms from shoulder to wrist; end: share of the sleeve that is there (.5 the elbow)."""
    a, e, h = (np.array(JOINTS[k]) for k in ('arm', 'fore', 'hand'))

    def f(q):
        d = cone(q, a, r0 + out, e, r1 + out)
        if end > .55:
            d = smin(d, cone(q, e, r1 + out, h, r2 + out), .02)
        cut = a + (e - a) * end * 2 if end <= .5 else e + (h - e) * (end * 2 - 1)
        n = (e - a) if end <= .5 else (h - e)
        n = n / np.linalg.norm(n)
        return smax(d, sum((q[i] - cut[i]) * n[i] for i in range(3)), .006)
    return both(P, f)


def forearms(end, tris=150):
    """Bare arms below a sleeve that ends at the given share."""
    a, e, h = (np.array(JOINTS[k]) for k in ('arm', 'fore', 'hand'))

    def f(q):
        d = smin(cone(q, a, .050, e, .040), cone(q, e, .040, h, .027), .02)
        cut = a + (e - a) * (end * 2 - .16) if end <= .5 else e + (h - e) * (end * 2 - 1.16)
        return smax(d, sum((cut[i] - q[i]) * (e - a)[i] for i in range(3)) / np.linalg.norm(e - a), .004)
    return skin(lambda P: both(P, f), (-.60, .98, -.10), (.60, 1.47, .08), 'skin', tris, step=.0085)


def upper(rows, r=(.066, .054, .043), sleeve=1.0, hem=.88, out=.012, collar=.0, opening=None, hood=False, region='top', tris=520, tail=None, neck=.066):
    """Anything worn on the upper body. opening: half width of the open front at the hem and at the chest."""
    def f(P):
        d = body(P, rows, out)
        d = smin(d, both(P, lambda q: cone(q, (.0, 1.425, -.024), .055 + out, (.150, 1.412, -.018), .052 + out)), .035)
        if tail:
            d = smin(d, body(P, tail, out), .03)
        d = smin(d, arms(P, r[0], r[1], r[2], sleeve, out * .3), .032)
        if collar:
            ring = smax(egg(P, (0, 1.478, -.022), (.088, .040 + collar, .084)), -egg(P, (0, 1.50, -.014), (.067, .16, .066)), .006)
            d = smin(d, ring, .012)
        if hood:
            d = smin(d, smax(egg(P, (0, 1.475, -.085), (.120, .060, .075)), -egg(P, (0, 1.53, -.05), (.075, .065, .06)), .01), .02)
        d = smax(d, -cone(P, (0, 1.44, -.02), neck, (0, 1.62, .01), neck + .01), .006)
        if opening:
            w = np.interp(P[1], (hem, 1.18, 1.44), (opening[0], opening[1], .058))
            d = smax(d, -np.maximum(np.abs(P[0]) - w, .02 - P[2]), .006)
        return smax(d, hem - P[1], .008)
    return skin(f, (-.62, hem - .03, -.24), (.62, 1.56, .21), region, tris)


def shirt(rows, hem=.98, tris=60):
    """What shows in the open front of a jacket."""
    f = lambda P: np.maximum(np.maximum(smax(body(P, rows, .004), -cone(P, (0, 1.45, -.01), .060, (0, 1.62, .02), .075), .006), .015 - P[2]), hem - P[1])
    return skin(f, (-.13, hem - .02, 0), (.13, 1.50, .17), 'inner', tris)


def trousers(rows, r=(.088, .064, .054), end=.045, out=.004, top=1.0, tris=380, region='legs'):
    h, k, a = (JOINTS[j] for j in ('thigh', 'shin', 'foot'))
    low = [q for q in rows if q[0] <= 1.05]

    def f(P):
        leg = lambda q: smin(smin(cone(q, (h[0], h[1] - .01, h[2] - .004), r[0], k, r[1]), cone(q, k, r[1], (a[0], .03, a[2]), r[2]), .03), egg(q, (.070, .915, -.052), (.082, .088, .072)), .03)
        d = np.minimum(leg(P), leg((-P[0], P[1], P[2])))
        d = smin(d, body(P, low, out), .03)
        return smax(smax(d, end - P[1], .006), P[1] - top, .006)
    return skin(f, (-.24, end - .02, -.20), (.24, top + .03, .17), region, tris)


def bare(tris=170, r=(.074, .052, .036)):
    return trousers(MAN, r, .06, -.012, .80, tris, 'skin')


def skirt(rows, hem, w, d, waist=1.06, tris=240, region='legs', folds=.010):
    q = [(hem, w, d, .0), ((hem + .93) / 2, w * .5 + .088, d * .5 + .062, -.004), (.93, .176, .122, -.012), (waist, .142, .102, -.002)]

    def f(P):
        s = body(P, q, .006, 2.1)
        t = np.clip((.95 - P[1]) / (.95 - hem), 0, 1)
        s = s + folds * t * np.sin(np.arctan2(P[2], P[0]) * 11)
        return smax(s, hem - P[1], .006)
    return skin(f, (-w - .05, hem - .02, -d - .08), (w + .05, waist + .04, d + .08), region, tris)


def shoes(kind='trainer', tris=110):
    def f(q):
        heel, toe = (.103, .046, -.052), (.117, .034, .150)
        d = cone(q, heel, .043, toe, .036, (1, 1, 1))
        d = smin(d, cone(q, (.104, .06, -.03), .046, (.104, .125 if kind == 'boot' else .085, -.026), .047), .02)
        return smax(d, .004 - q[1], .004)
    return skin(lambda P: both(P, f), (-.19, -.01, -.12), (.19, .19, .21), 'shoes', tris, step=.007)


# --- things that only some of them carry; the game shows them by region
def cap(tris=90):
    def f(P):
        d = smax(egg(P, (0, 1.712, -.010), (.097, .112, .114)), 1.700 - P[1], .006)
        return smin(d, np.maximum(egg(P, (0, 1.700, .090), (.074, .30, .098)), np.abs(P[1] - 1.708 + (P[2] - .08) * .20) - .006), .006)
    return skin(f, (-.12, 1.66, -.15), (.12, 1.85, .21), 'cap', tris, step=.0065)


def phone():
    """A telephone held upright, its screen towards the face."""
    m = lambda c: kit.look('matte', c, REGIONS.index('phone'))
    return [tag(q, 'phone') for q in (kit.box(.076, .152, .010, m('#101113'), tuple(GRIP + (0, -.03, .012)), .004), kit.box(.066, .136, .002, m('#9fc4e6'), tuple(GRIP + (0, -.022, .006)), 0))]


def camera():
    m = lambda c: kit.look('matte', c, REGIONS.index('camera'))
    x, y, z = GRIP
    return [tag(q, 'camera') for q in (kit.box(.135, .09, .06, m('#17181a'), (x + .05, y - .03, z + .02), .010), kit.cyl(.034, .13, m('#202226'), (x + .05, y + .015, z + .05), 10, 'z', bev=.004))]


def backpack(tris=90):
    f = lambda P: smin(brick(P, (0, 1.235, -.195), (.135, .20, .075), .06), brick(P, (0, 1.15, -.275), (.10, .09, .035), .03), .02)
    o = [skin(f, (-.18, 1.0, -.34), (.18, 1.48, -.09), 'pack', tris)]
    for s in (-1, 1):
        o.append(tag(kit.tube(kit.curve([(s * .10, 1.40, -.14), (s * .115, 1.475, -.03), (s * .118, 1.40, .108), (s * .125, 1.22, .118), (s * .150, 1.10, .02), (s * .12, 1.06, -.12)], 3), .017, kit.look('matte', '#ffffff', REGIONS.index('pack')), 4), 'pack'))
    return o


def handbag():
    m = kit.look('matte', '#ffffff', REGIONS.index('bag'))
    return [tag(kit.box(.09, .20, .27, m, (.245, .82, -.02), .02), 'bag'), tag(kit.tube(kit.curve([(.23, 1.0, .09), (.18, 1.22, .13), (.02, 1.45, .06), (-.03, 1.47, -.05), (.06, 1.36, -.145), (.20, 1.1, -.11), (.235, 1.0, -.10)], 3), .010, m, 4), 'bag')]


def glasses():
    m = kit.look('matte', '#0b0c0e', REGIONS.index('glasses'))
    o = [kit.ball(1, m, (s * .033, 1.655, .101), 8, 5, (.027, .020, .010)) for s in (-1, 1)]
    return [tag(q, 'glasses') for q in o + [kit.tube([(s * .056, 1.660, .092), (s * .082, 1.658, .0)], .003, m, 4) for s in (-1, 1)]]


def scarf(tris=100, ahead=0):
    def f(P):
        d = smax(egg(P, (0, 1.478, -.012), (.115, .052, .108)), -cone(P, (0, 1.40, -.02), .060, (0, 1.62, 0), .060), .008)
        return smin(d, cone(P, (.035, 1.46, .095 + ahead * .4), .040, (.055, 1.17, .135 + ahead), .046, (1, 1, .42)), .015)
    return skin(f, (-.14, 1.08, -.15), (.14, 1.56, .22), 'scarf', tris)


def flag():
    """A flag on a stick in the right hand. The cloth hangs from the stick at x <= 0; the game makes it wave by the distance from it."""
    a = GRIP
    pole = kit.tube([(a[0], a[1] - .22, a[2]), (a[0], a[1] + 1.05, a[2])], .009, kit.look('matte', '#c9c4b8', REGIONS.index('pole')), 5)
    grid = [[(a[0] - .62 * i / 6, a[1] + .60 + .42 * j / 2, a[2]) for i in range(7)] for j in range(3)]
    return [tag(pole, 'pole'), tag(kit.sheet(grid, kit.look('matte', '#ffffff', REGIONS.index('flag'))), 'flag')]


def headscarf(tris=260):
    def f(P):
        d = smin(egg(P, (0, 1.690, -.014), (.092, .108, .112)), cone(P, (0, 1.58, -.012), .082, (0, 1.44, -.006), .125, (1, 1, .82)), .05)
        d = smin(d, cone(P, (0, 1.44, .05), .080, (.02, 1.30, .100), .055, (1.3, 1, .5)), .04)
        return smax(d, -egg(P, (0, 1.632, .100), (.052, .080, .060)), .008)
    return skin(f, (-.18, 1.22, -.18), (.18, 1.83, .18), 'accent', tris, step=.0075)


def headcloth(tris=240):
    """A folded cloth held by a black cord."""
    def f(P):
        d = egg(P, (0, 1.695, -.014), (.092, .104, .112))
        d = smin(d, cone(P, (0, 1.66, -.055), .105, (0, 1.36, -.115), .135, (1, 1, .52)), .04)
        d = smin(d, both(P, lambda q: cone(q, (.082, 1.68, .0), .030, (.125, 1.36, .045), .040, (1, 1, .8))), .025)
        return smax(d, -egg(P, (0, 1.61, .092), (.066, .115, .075)), .008)
    cord = [kit.tube([(math.cos(a) * .096, 1.742 + s * .022 + math.sin(a) * .012, -.012 + math.sin(a) * .112) for a in np.arange(12) / 12 * math.tau], .011, kit.look('matte', '#0c0c0d', REGIONS.index('fixed')), 5, True) for s in (0, 1)]
    return [skin(f, (-.20, 1.20, -.22), (.20, 1.83, .15), 'accent', tris, step=.0075)] + [tag(c, 'fixed') for c in cord]


def skullcap():
    o = kit.lathe([(.086, 0), (.084, .045), (.060, .064), (1e-4, .070)], kit.look('matte', '#15171c', REGIONS.index('fixed')), 12, (0, 1.722, -.016))
    t = kit.lathe([(.0875, .010), (.0875, .030)], kit.look('matte', '#d9d4c6', REGIONS.index('fixed')), 12, (0, 1.722, -.016))
    return [tag(o, 'fixed'), tag(t, 'fixed')]


# --- who they are
def jacket():
    r = wide(MAN, 1.03)
    return [head(), hair('short'), upper(r, (.070, .058, .047), 1.0, .885, .016, .030, (.045, .035)), shirt(MAN), trousers(MAN), hands(), shoes(), cap(), *phone(), *camera(), backpack()[0], *glasses(), scarf(), *flag()]


def tee():
    return [head(), hair('crop'), upper(MAN, (.072, .066, .05), .30, .90, .010), forearms(.30), trousers(MAN), hands(), shoes(), cap(), *phone(), *backpack(), *glasses(), *flag(), beard()]


def hoodie():
    r = wide(MAN, 1.09, .030)
    return [head(1.06), hair('short'), upper(r, (.076, .066, .050), 1.0, .87, .016, .012, None, True), trousers(wide(MAN, 1.05), (.098, .076, .060)), hands(), shoes(), beard(), cap(), *phone(), *glasses(), *flag()]


def shorts():
    r = wide(MAN, 1.02, .012)
    return [head(), hair('short'), upper(r, (.074, .070, .05), .34, .86, .014, .018, (.028, .020)), shirt(MAN), forearms(.34), bare(), trousers(MAN, (.100, .092, .08), .56, .006, 1.0, 220), hands(), shoes(), cap(), *phone(), *camera(), *glasses(), *flag(), beard()]


def coat():
    r = wide(MAN, 1.04)
    tail = [(.50, .205, .150, .0), (.72, .185, .138, -.004), (.92, .172, .124, -.008), (1.05, .158, .114, 0)]
    return [head(), hair('short'), upper(r, (.074, .062, .050), 1.0, .54, .018, .034, (.050, .030), tail=tail, tris=560), shirt(MAN, .90), trousers(MAN, (.084, .060, .052)), hands(), shoes('boot'), scarf(), *phone(), *glasses(), *flag(), cap()]


def woman():
    return [head(.93, 400), hair('long', 230), upper(WOMAN, (.056, .046, .038), 1.0, .95, .009), trousers(WOMAN, (.088, .056, .042), .06), hands(), shoes(), *handbag(), *phone(), *glasses(), *flag(), cap()]


def dress():
    return [head(.93, 400), hair('bob', 210), upper(WOMAN, (.055, .050, .04), .22, 1.02, .007, tris=360), forearms(.22), bare(r=(.070, .048, .033)), skirt(WOMAN, .54, .235, .185, region='top'), hands(), shoes(), *handbag(), *phone(), *glasses(), *flag()]


def longcoat():
    tail = [(.56, .215, .165, .0), (.78, .190, .145, -.004), (.95, .165, .122, -.008), (1.06, .132, .100, 0)]
    return [head(.93, 400), hair('bun', 210), upper(WOMAN, (.062, .052, .043), 1.0, .59, .013, .030, tail=tail, tris=540), trousers(WOMAN, (.080, .052, .038), .06), hands(), shoes('boot'), scarf(ahead=.022), *handbag(), *phone(), *flag()]


def summer():
    return [head(.93, 400), hair('tail', 210), upper(WOMAN, (.050, .044, .04), .10, .985, .014, tris=340), forearms(.10), bare(r=(.074, .050, .034)), trousers(WOMAN, (.094, .084, .07), .70, .002, 1.02, 170), hands(), shoes(), *phone(), *glasses(), *backpack(), *flag(), cap()]


def robe():
    tail = [(.07, .205, .160, .010), (.40, .190, .146, .004), (.75, .178, .134, -.002), (.95, .168, .122, -.006), (1.08, .154, .112, 0)]
    return [head(), beard(), *headcloth(), upper(MAN, (.072, .064, .056), 1.0, .075, .012, .012, tail=tail, tris=560), hands(), shoes(), *phone(), *glasses(), *flag()]


def gown():
    tail = [(.10, .235, .185, .008), (.45, .205, .158, .002), (.80, .180, .134, -.006), (.98, .160, .118, -.006), (1.08, .128, .096, 0)]
    return [head(.93, 380), headscarf(), upper(WOMAN, (.064, .060, .056), 1.0, .105, .010, tail=tail, tris=540), hands(), shoes(), *handbag(), *phone(), *flag()]


def elder():
    r = wide(MAN, 1.04, .035)
    return [head(1.03), hair('crop'), *skullcap(), beard(), upper(r, (.070, .060, .050), 1.0, .80, .016, .014, (.030, .022)), shirt(wide(MAN, 1, .03), .93), trousers(MAN, (.090, .068, .060)), hands(), shoes(), *phone(), *flag()]


FIGURES = {f.__name__: f for f in (jacket, tee, hoodie, shorts, coat, woman, dress, longcoat, summer, robe, gown, elder)}


# --- bones
def volumes(P):
    """Distance of points to the bulk of every bone."""
    J = {k: np.array(v) for k, v in JOINTS.items()}
    m = lambda v: v * np.array((-1, 1, 1))
    out = [cone(P, (0, .90, 0), .13, (0, 1.0, 0), .125, (1.1, 1, .8)), cone(P, (0, 1.10, 0), .125, (0, 1.36, 0), .135, (1.15, 1, .8)), cone(P, (0, 1.50, -.01), .055, (0, 1.70, 0), .095)]
    tip = J['hand'] + FORE * .16
    for s in (1, -1):
        q = (lambda v: v) if s > 0 else m
        out += [cone(P, q(J['arm']), .055, q(J['fore']), .048), cone(P, q(J['fore']), .046, q(tip), .03)]
    for s in (1, -1):
        q = (lambda v: v) if s > 0 else m
        toe = J['foot'] + np.array((.01, -.05, .17))
        out += [cone(P, q(J['thigh'] + np.array((0, -.05, 0))), .085, q(J['shin']), .06), cone(P, q(J['shin']), .058, q(J['foot'] + np.array((0, .03, 0))), .045), cone(P, q(J['foot'] + np.array((0, -.03, -.03))), .045, q(toe), .035)]
    return np.stack([*out, np.full(len(P[0]), 9.0)], 1)


ONLY = {'hair': [2], 'cap': [2], 'glasses': [2], 'beard': [2], 'fixed': [2], 'accent': [2, 1], 'scarf': [1], 'pack': [1], 'phone': [13], 'camera': [13], 'pole': [13], 'flag': [13], 'inner': [1, 0], 'bag': [0], 'shoes': [9, 12, 8, 11]}


def rig(m, name):
    """Bones, share and region of every corner."""
    P = m.p.T
    D = volumes(P)
    n = len(m.p)
    K = np.zeros((n, 4), np.uint8)
    reg = m.k[:, 1]
    loose = name in ('dress', 'robe', 'gown', 'coat', 'longcoat')
    for r in np.unique(reg):
        i = np.where(reg == r)[0]
        d = D[i].copy()
        allow = ONLY.get(REGIONS[r])
        if allow:
            d[:, [b for b in range(14) if b not in allow]] = 9.5
        y, x = m.p[i, 1], m.p[i, 0]
        # Hands and sleeves may come close to the hips but never hang on them.
        far = np.abs(x) > .23
        d[np.ix_(far, [0, 1, 2])] += .5
        d[np.ix_(~far & (np.abs(x) < .12), [3, 4, 5, 6])] = 9
        d[x < 0] += np.array([0, 0, 0, 9, 9, 0, 0, 9, 9, 9, 0, 0, 0, 0]) * (np.abs(x[x < 0]) > .004)[:, None]
        d[x > 0] += np.array([0, 0, 0, 0, 0, 9, 9, 0, 0, 0, 9, 9, 9, 0]) * (np.abs(x[x > 0]) > .004)[:, None]
        o = np.argsort(d, 1)[:, :2]
        a, b = np.take_along_axis(d, o[:, :1], 1)[:, 0], np.take_along_axis(d, o[:, 1:], 1)[:, 0]
        w = 1 / (1 + np.exp(-(b - a) / .016))
        K[i, 0], K[i, 1], K[i, 2] = o[:, 0], o[:, 1], np.round(w * 255)
        if loose and REGIONS[r] == 'top':
            # The skirt of a long garment follows both legs and stays in one piece in the middle.
            q = np.where((y < .93) & (np.abs(x) < .32) & (np.abs(m.p[i, 2]) < .32))[0]
            t = np.clip((.95 - y[q]) / .40, 0, 1) * .72 * np.clip(.25 + np.abs(x[q]) / .12, 0, 1)
            K[i[q], 0], K[i[q], 1], K[i[q], 2] = 0, np.where(x[q] > 0, 7, 10), np.round((1 - t) * 255)
    K[:, 3] = reg
    return K


SHARE = {1: {'skin': .20, 'hair': .17, 'top': .26, 'legs': .24, 'shoes': .24, 'inner': .3, 'accent': .24, 'beard': .3, 'cap': .4, 'scarf': .4, 'pack': .5}}


def far(objs, tris=96):
    """The whole figure in very few faces, for crowds a street away."""
    keep = []
    want = {'skin': 26, 'hair': 14, 'top': 34, 'legs': 24, 'shoes': 6, 'accent': 18, 'beard': 0, 'inner': 6}
    for o in kit.clone([o for o in objs if want.get(o['region'], 0)]):
        n = want[o['region']]
        if o['region'] == 'skin':
            mid = sum(v.co.z for v in o.data.vertices) / len(o.data.vertices)
            n = 24 if mid > 1.5 else 12
        kit.thin(o, n / max(1, len(o.data.polygons)))
        keep.append(o)
    return keep


def build(name):
    """Three levels: (records, index, extras) for the packer."""
    kit.reset()
    objs = FIGURES[name]()
    out = {}
    base = None
    for lod in range(3):
        l = objs if lod == 0 else kit.clone(objs) if lod == 1 else far(objs)
        if lod == 1:
            for o in l:
                k = SHARE[1].get(o['region'])
                if k:
                    kit.thin(o, k)
                elif len(o.data.polygons) > 12:
                    kit.thin(o, .5)
        m = kit.Mesh(l, 180 if lod < 2 else 60)
        if base is None:
            worn = m.k[:, 1] < REGIONS.index('cap')
            base = m.p[worn]
        m.shade(32 if lod == 0 else 20, .45, False, base)
        m.ao = np.where(np.isin(m.k[:, 1], [REGIONS.index(r) for r in ('legs', 'skin', 'shoes')]) & (m.p[:, 1] < .5), .72 + .28 * m.ao, .30 + .70 * m.ao)
        out[f'{name}_{lod}'] = (*kit.arrays(m, rig(m, name))[:2], {'s': float(np.abs(m.p).max())})
        print(name, lod, 'tris', m.tris)
    return out, objs


def show(name, path):
    """A portrait for the author: the bare rest pose."""
    kit.reset()
    objs = [o for o in FIGURES[name]() if o['region'] not in ('pole', 'flag', 'camera')]
    for m in bpy.data.materials:
        if '|' in m.name:
            part = int(m.name.split('|')[2].split('.')[0])
            tone = TONES.get(REGIONS[part])
            if tone:
                next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (*kit.rgb(tone), 1)
    kit.preview(objs, path, (1.5, 1.5, 3.4), (0, .93, 0), 62, (620, 900))
