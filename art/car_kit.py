"""Blender helpers for the car scripts: solids drawn from outlines, booleans, letters.

Game axes: x left, y up, z forward, metres. B() turns them into Blender axes.
"""
import math
import traceback
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
# The names and their order are a contract with public/client/carpaint.js, which gives them their look.
# Here: colour, metalness and roughness for the preview pictures of Blender.
MATS = {
    'paint': ((.30, .012, .010), .5, .32), 'accent': ((.75, .75, .72), .3, .35), 'dark': ((.006, .006, .007), 0, .7),
    'trim': ((.012, .012, .013), 0, .28), 'rubber': ((.010, .010, .010), 0, .85), 'carbon': ((.016, .017, .019), 0, .38),
    'metal': ((.55, .56, .58), 1, .26), 'chrome': ((.70, .72, .74), 1, .12), 'burnt': ((.42, .36, .33), 1, .24),
    'lamp': ((.9, .95, 1), 0, .2), 'tail': ((1, .02, .01), 0, .3), 'stop': ((.16, .004, .004), 0, .25), 'rev': ((.8, .82, .85), 0, .2),
    'turn': ((.70, .24, .02), 0, .2), 'reflex': ((.30, .01, .008), 0, .15), 'plate': ((.75, .75, .72), 0, .4),
    'cabin': ((.02, .021, .024), 0, .85), 'cage': ((.42, .43, .45), .2, .4), 'belt': ((.55, .05, .02), 0, .8), 'suit': ((.05, .06, .08), 0, .8),
    'helmet': ((.75, .75, .72), 0, .2), 'screen': ((.1, .5, .6), 0, .4), 'under': ((.03, .03, .032), .2, .8), 'strap': ((.60, .10, .01), 0, .6),
    'glass': ((.006, .008, .010), 0, .04), 'backlight': ((.006, .008, .010), 0, .04), 'lens': ((.10, .004, .004), 0, .08),
    'tyre': ((.012, .012, .012), 0, .85), 'rim': ((.10, .105, .11), .9, .30), 'lip': ((.60, .61, .63), 1, .2), 'disc': ((.45, .45, .46), 1, .32),
    'cal': ((.55, .10, .01), 0, .35), 'whirl': ((.05, .052, .055), .5, .45),
    'gone': ((1, 0, 1), 0, 1),  # marks faces to delete, never exported
}
ORDER = list(MATS)
MAT = {}
# Panels that hang loose after hard blows, see public/client/carwear.js.
PANEL = dict(tail=1, nose=2, deck=3, plate=4, left=5, right=6, bonnet=7)
B = lambda p: (p[0], -p[2], p[1])


def reset():
    """An empty file with the materials of MATS."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for k, (c, me, ro) in MATS.items():
        m = MAT[k] = bpy.data.materials.new(k)
        if m.node_tree is None:
            m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*c, 1)
        b.inputs['Metallic'].default_value, b.inputs['Roughness'].default_value = me, ro
        if k in ('paint', 'accent', 'trim', 'carbon'):
            b.inputs['Coat Weight'].default_value = 1
            b.inputs['Coat Roughness'].default_value = .03


def spline(pts, x):
    """Monotone cubic through (x, y) points."""
    p = np.array(sorted(pts), float)
    X, Y = p[:, 0], p[:, 1]
    h = np.diff(X)
    d = np.diff(Y) / h
    m = np.zeros(len(X))
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X) - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    x = min(max(x, X[0]), X[-1])
    i = min(max(np.searchsorted(X, x) - 1, 0), len(h) - 1)
    t = (x - X[i]) / h[i]
    return float((2*t**3 - 3*t**2 + 1)*Y[i] + (t**3 - 2*t**2 + t)*h[i]*m[i] + (-2*t**3 + 3*t**2)*Y[i+1] + (t**3 - t**2)*h[i]*m[i+1])


# --- meshes
def obj(name, verts, faces, mat='dark', recalc=True):
    """recalc False keeps the winding as given: for open sheets, whose outside cannot be guessed."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([B(v) for v in verts], [], faces)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    for k in ORDER:
        me.materials.append(MAT[k])
    paint_as(o, mat)
    if recalc:
        with edit(o) as bm:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return o


def tag(o, last=None, panel=None):
    """last: the coarsest level of detail that still has the part. panel: a name of PANEL."""
    if last is not None:
        o['last'] = last
    if panel:
        a = o.data.attributes.get('panel') or o.data.attributes.new('panel', 'INT', 'FACE')
        a.data.foreach_set('value', [PANEL[panel]] * len(o.data.polygons))
    return o


class edit:
    """with edit(o) as bm: changes the mesh of o."""
    def __init__(self, o):
        self.me = o.data

    def __enter__(self):
        self.bm = bmesh.new()
        self.bm.from_mesh(self.me)
        return self.bm

    def __exit__(self, *_):
        self.bm.to_mesh(self.me)
        self.bm.free()


def paint_as(o, mat):
    o.data.polygons.foreach_set('material_index', [ORDER.index(mat)] * len(o.data.polygons))
    return o


def bake_mods(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    old = o.data
    o.modifiers.clear()
    o.data = me
    bpy.data.meshes.remove(old)
    return o


def copy(o, name=None):
    n = o.copy()
    n.data = o.data.copy()
    n.name = name or o.name
    bpy.context.scene.collection.objects.link(n)
    return n


def join(objs):
    objs = [o for o in objs if o]
    if len(objs) == 1:
        return objs[0]
    with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
        bpy.ops.object.join()
    return objs[0]


def boolean(o, other, op='DIFFERENCE', keep=False):
    """All parts share one slot order, so faces keep their material by index."""
    src, was = o.data.copy(), len(o.data.polygons)
    for solver in ('MANIFOLD', 'EXACT', 'FLOAT'):
        m = o.modifiers.new('b', 'BOOLEAN')
        m.operation, m.object, m.solver = op, other, solver
        if solver == 'EXACT':
            m.material_mode = 'INDEX'
        bake_mods(o)
        n = len(o.data.polygons)
        if n > (was * .5 if op == 'DIFFERENCE' and was > 20000 else 0):
            break
        if op == 'INTERSECT' and solver != 'MANIFOLD':
            print('EMPTY PART', o.name, next(f.lineno for f in traceback.extract_stack()[::-1] if 'shapes' in f.filename))  # the outline misses the skin
            break
        print('RETRY', solver, op, was, n)
        o.data = src.copy()
    if not keep:
        bpy.data.objects.remove(other)
    return o


def bevel(o, w=.004, seg=2, ang=35):
    m = o.modifiers.new('bev', 'BEVEL')
    m.width, m.segments, m.limit_method, m.angle_limit = w, seg, 'ANGLE', math.radians(ang)
    return bake_mods(o)


def tree(o):
    return BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])


def shift(o, f):
    """Moves every vertex: f(x, y, z) in game axes gives the new place."""
    for v in o.data.vertices:
        x, y, z = v.co
        v.co = B(f(x, z, -y))
    return o


# --- outlines in two dimensions
def round_poly(pts, r=.02, n=4):
    """Rounds the corners of a closed outline; a point may carry its own radius."""
    out, N = [], len(pts)
    for i in range(N):
        a, b, c = (np.array(pts[(i + k) % N][:2], float) for k in (-1, 0, 1))
        rr = pts[i][2] if len(pts[i]) > 2 else r
        u, v = a - b, c - b
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        q = min(rr, lu * .48, lv * .48)
        p0, p1 = b + u / lu * q, b + v / lv * q
        for k in range(n + 1):
            t = k / n
            out.append(tuple((1 - t)**2 * p0 + 2 * t * (1 - t) * b + t * t * p1))
    keep = [out[0]]
    for p in out[1:]:
        if math.dist(p, keep[-1]) > 1e-4:
            keep.append(p)
    return keep


def offset(pts, d):
    """The outline moved outwards by d."""
    P = np.array([p[:2] for p in pts])
    area = sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))
    s = 1 if area > 0 else -1
    out = []
    for i in range(len(P)):
        a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]
        n1, n2 = np.array([b[1] - a[1], a[0] - b[0]]), np.array([c[1] - b[1], b[0] - c[0]])
        n = n1 / np.linalg.norm(n1) + n2 / np.linalg.norm(n2)
        n /= max(np.linalg.norm(n), 1e-6)
        out.append(tuple(b + n * d * s))
    return out


def curve2(pts, n=8):
    """Smooth open path through points of any dimension."""
    P = [np.array(p, float) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for k in range(n):
            t = k / n
            out.append(tuple(.5 * (2*b + (c - a)*t + (2*a - 5*b + 4*c - d)*t*t + (3*b - a - 3*c + d)*t**3)))
    return out + [tuple(P[-2])]


def circle(cx, cy, rx, ry=None, n=36, a0=0):
    return [(cx + rx * math.cos(a0 + 2 * math.pi * i / n), cy + (ry or rx) * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def squircle(rx, ry, power=2., n=48):
    """An ellipse that turns into a rounded box as the power grows."""
    q = lambda v: math.copysign(abs(v)**(2 / power), v)
    return [(rx * q(math.cos(2 * math.pi * i / n)), ry * q(math.sin(2 * math.pi * i / n))) for i in range(n)]


mirror = lambda poly: [(-p[0], *p[1:]) for p in poly][::-1]


def within(poly, x, y):
    c, j = False, len(poly) - 1
    for i in range(len(poly)):
        a, b = poly[i], poly[j]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
            c = not c
        j = i
    return c


# --- solids. A drawing plane: side (z, y), end (x, y) for front and rear, top (x, z).
def lift(axis, a, b, t):
    return {'side': (t, b, a), 'end': (a, b, t), 'top': (a, t, b)}[axis]


def prism(poly, axis, t0, t1, mat='dark'):
    n = len(poly)
    v = [lift(axis, *p[:2], t) for t in (t0, t1) for p in poly]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return obj('prism', v, f, mat)


def ring(poly, axis, t0, t1, w, mat='dark'):
    a, b, n = offset(poly, w / 2), offset(poly, -w / 2), len(poly)
    v = [lift(axis, *p, t) for t in (t0, t1) for q in (a, b) for p in q]
    f = []
    for i in range(n):
        j = (i + 1) % n
        f += [(i, j, n + j, n + i), (2*n + i, 3*n + i, 3*n + j, 2*n + j), (i, 2*n + i, 2*n + j, j), (n + i, n + j, 3*n + j, 3*n + i)]
    return obj('ring', v, f, mat)


def strip(path, axis, t0, t1, w, mat='dark'):
    """An open groove along a polyline."""
    P = np.array(path, float)
    nrm = []
    for i in range(len(P)):
        d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
        nrm.append(np.array([d[1], -d[0]]) / np.linalg.norm(d))
    poly = [tuple(p + n * w / 2) for p, n in zip(P, nrm)] + [tuple(p - n * w / 2) for p, n in zip(P[::-1], nrm[::-1])]
    return prism(poly, axis, t0, t1, mat)


def sweep(rows, mat, name='sweep', loop=False, caps=True):
    """A closed profile carried along a path: rows of points of equal length."""
    m, n = len(rows[0]), len(rows)
    f = [(i * m + j, i * m + (j + 1) % m, ((i + 1) % n) * m + (j + 1) % m, ((i + 1) % n) * m + j) for i in range(n if loop else n - 1) for j in range(m)]
    if caps and not loop:
        f += [tuple(range(m)), tuple(range((n - 1) * m, n * m))]
    return obj(name, [p for r in rows for p in r], f, mat)


def sheet(rows, thick, mat, name='sheet'):
    """A curved plate: a grid of points and the same grid moved by thick along its normals."""
    P = np.array(rows, float)
    du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0)
    N = np.cross(du, dv)
    N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
    n, m = P.shape[:2]
    v = [tuple(p) for p in P.reshape(-1, 3)] + [tuple(p) for p in (P + N * thick).reshape(-1, 3)]
    k = n * m
    f = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n - 1) for j in range(m - 1)]
    f += [tuple(k + q for q in p[::-1]) for p in f]
    rim = [j for j in range(m)] + [i * m + m - 1 for i in range(1, n)] + [(n - 1) * m + j for j in range(m - 2, -1, -1)] + [i * m for i in range(n - 2, 0, -1)]
    f += [(a, b, k + b, k + a) for a, b in zip(rim, rim[1:] + rim[:1])]
    return obj(name, v, f, mat)


def lathe(profile, x, y, z, axis='x', n=64, mat='metal', closed=True):
    """profile: (along the axis, radius) points."""
    v, f = [], []
    for i in range(n):
        a = i / n * 2 * math.pi
        for q, r in profile:
            c, s = math.cos(a) * r, math.sin(a) * r
            v.append({'x': (x + q, y + c, z + s), 'y': (x + c, y + q, z + s), 'z': (x + c, y + s, z + q)}[axis])
    m = len(profile)
    for i in range(n):
        for k in range(m if closed else m - 1):
            j = (k + 1) % m
            f.append((i * m + k, i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + k))
    return obj('lathe', v, f, mat)


def disc(x, y, z, axis, r, h, n=24, mat='metal', edge=.18):
    """A flat round button that rises by h along its axis (h may be negative)."""
    e = edge * abs(h)
    s = math.copysign(e, h)
    return lathe([(0, 1e-4), (0, r), (h - s, r), (h, r - e), (h, 1e-4)], x, y, z, axis, n, mat)


def box(x, y, z, w, h, d, mat, bev=.004, rx=0, rz=0, ry=0):
    v = []
    for a in (-.5, .5):
        for b in (-.5, .5):
            for c in (-.5, .5):
                px, py, pz = a * w, b * h, c * d
                py, pz = py * math.cos(rx) - pz * math.sin(rx), py * math.sin(rx) + pz * math.cos(rx)
                px, py = px * math.cos(rz) - py * math.sin(rz), px * math.sin(rz) + py * math.cos(rz)
                px, pz = px * math.cos(ry) + pz * math.sin(ry), -px * math.sin(ry) + pz * math.cos(ry)
                v.append((x + px, y + py, z + pz))
    o = obj('box', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat)
    return bevel(o, bev, 2) if bev else o


def tube(path, r, mat='metal', n=10, smooth=0, flat=1., wide=(1, 0, 0)):
    """A round bar along points; flat squeezes it into a band that is broad in the direction wide."""
    P = [Vector(q) for q in (path if not smooth else [tuple(v) for v in curve2(path, smooth)])]
    rows, m = [], len(P)
    side = None
    for i, q in enumerate(P):
        d = (P[min(i + 1, m - 1)] - P[max(i - 1, 0)]).normalized()
        if flat < 1:
            side = Vector(wide)
        side = d.orthogonal() if side is None else side - d * side.dot(d)
        side.normalize()
        up = d.cross(side)
        rows.append([tuple(q + (side * math.cos(a) + up * math.sin(a) * flat) * r) for a in np.arange(n) / n * 2 * math.pi])
    return sweep(rows, mat, 'tube')


def loop_tube(path, r, mat, n=8):
    """A closed bar, such as the rim of a steering wheel."""
    P = [Vector(p) for p in path]
    m, rows = len(P), []
    c = sum(P, Vector()) / m
    for i, q in enumerate(P):
        d = (P[(i + 1) % m] - P[i - 1]).normalized()
        out = (q - c)
        out = (out - d * out.dot(d)).normalized()
        up = d.cross(out)
        rows.append([tuple(q + (out * math.cos(a) + up * math.sin(a)) * r) for a in np.arange(n) / n * 2 * math.pi])
    return sweep(rows, mat, 'loop', loop=True)


def ball(x, y, z, rx, ry, rz, mat, n=24, m=16, shape=None):
    """An ellipsoid; shape(x, y, z) in -1..1 may bend it."""
    v = []
    for i in range(m + 1):
        for j in range(n):
            a, b = math.pi * i / m, 2 * math.pi * j / n
            p = (math.sin(a) * math.cos(b), math.cos(a), math.sin(a) * math.sin(b))
            p = shape(*p) if shape else p
            v.append((x + rx * p[0], y + ry * p[1], z + rz * p[2]))
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m) for j in range(n)]
    o = obj('ball', v, f, mat)
    with edit(o) as bm:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return o


def shield(x, y, z, r, low, high, turn, mat, shape=None, back=0., n=20, m=10):
    """A piece of an ellipsoid with radii r between two heights (-1..1) and up to this angle to both sides of the front."""
    v = []
    for i in range(m + 1):
        h = low + (high - low) * i / m
        for j in range(n + 1):
            u = j / n * 2 - 1
            # the ends draw together, as the corners of a visor do
            k = h * (1 - .28 * abs(u)**4) + .10 * abs(u)**4 * (low + high)
            a, q = back + u * turn, math.sqrt(max(0, 1 - k * k))
            p = (math.sin(a) * q, k, math.cos(a) * q)
            p = shape(*p) if shape else p
            v.append((x + r[0] * p[0], y + r[1] * p[1], z + r[2] * p[2]))
    f = [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(m) for j in range(n)]
    return obj('shield', v, f, mat, recalc=False)


def aerofoil(y, z, span, chord, thick, angle, mat='carbon', droop=0., sweep_=0., n=24, x=0., taper=.18, lip=0.):
    """A wing blade: lifted by `angle`, its ends lower by `droop` and further back by `sweep_`; lip: height of the edge strip."""
    c = np.linspace(0, 1, 11)
    top = [(t, thick * 2.6 * (math.sqrt(t) * .6 - .25 * t - .35 * t**3)) for t in c]
    if lip:
        top[-1:] = [(.985, top[-2][1] * .3), (.985, lip), (1, lip)]
    low = [(t, -thick * .7 * math.sin(math.pi * t**.7)) for t in c[-2:0:-1]]
    prof = top + [(1, -.001)] * bool(lip) + low
    rows = []
    ca, sa = math.cos(angle), math.sin(angle)
    for i in range(n + 1):
        u = i / n * 2 - 1
        k = 1 - taper * abs(u)**4
        rows.append([(x + u * span / 2, y - (.5 - t) * chord * k * sa + h * k * ca - droop * abs(u)**3, z + (.5 - t) * chord * k * ca + h * k * sa - sweep_ * u * u) for t, h in prof])
    return sweep(rows, mat, 'wing')


# --- letters: every glyph is a set of strokes in a box one unit high; a third number rounds a corner
GLYPH = {
    'A': (.90, [[(0, 0), (.34, 1), (.56, 1), (.90, 0)], [(.12, .34), (.78, .34)]]),
    'B': (.80, [[(0, 0), (0, 1), (.72, 1, .22), (.72, .53, .22), (0, .53)], [(0, .53), (.80, .53, .24), (.80, 0, .24), (0, 0)]]),
    'C': (.78, [[(.78, 1), (0, 1, .30), (0, 0, .30), (.78, 0)]]),
    'D': (.82, [[(0, 0), (0, 1), (.82, 1, .36), (.82, 0, .36), 'close']]),
    'E': (.72, [[(.72, 1), (0, 1), (0, 0), (.72, 0)], [(0, .5), (.62, .5)]]),
    'F': (.70, [[(.70, 1), (0, 1), (0, 0)], [(0, .48), (.60, .48)]]),
    'G': (.80, [[(.80, 1), (0, 1, .30), (0, 0, .30), (.80, 0), (.80, .47), (.44, .47)]]),
    'H': (.80, [[(0, 0), (0, 1)], [(.80, 0), (.80, 1)], [(0, .5), (.80, .5)]]),
    'I': (.0, [[(0, 0), (0, 1)]]),
    'J': (.66, [[(.66, 1), (.66, 0, .30), (0, 0, .30), (0, .28)]]),
    'K': (.80, [[(0, 0), (0, 1)], [(.78, 1), (.05, .42)], [(.30, .60), (.80, 0)]]),
    'L': (.66, [[(0, 1), (0, 0), (.66, 0)]]),
    'M': (1.0, [[(0, 0), (0, 1), (.50, .30), (1, 1), (1, 0)]]),
    'N': (.80, [[(0, 0), (0, 1), (.80, 0), (.80, 1)]]),
    'O': (.84, [[(0, 0, .30), (0, 1, .30), (.84, 1, .30), (.84, 0, .30), 'close']]),
    'P': (.78, [[(0, 0), (0, 1), (.78, 1, .26), (.78, .42, .26), (0, .42)]]),
    'R': (.80, [[(0, 0), (0, 1), (.78, 1, .26), (.78, .44, .26), (0, .44)], [(.38, .44), (.80, 0)]]),
    'S': (.78, [[(.76, 1), (0, 1, .24), (0, .52, .24), (.78, .52, .24), (.78, 0, .24), (0, 0)]]),
    'T': (.80, [[(0, 1), (.80, 1)], [(.40, 1), (.40, 0)]]),
    'U': (.80, [[(0, 1), (0, 0, .30), (.80, 0, .30), (.80, 1)]]),
    'V': (.84, [[(0, 1), (.42, 0), (.84, 1)]]),
    'W': (1.2, [[(0, 1), (.30, 0), (.60, .78), (.90, 0), (1.2, 1)]]),
    'X': (.80, [[(0, 0), (.80, 1)], [(0, 1), (.80, 0)]]),
    'Y': (.80, [[(0, 1), (.40, .48), (.80, 1)], [(.40, .48), (.40, 0)]]),
    'Z': (.76, [[(0, 1), (.76, 1), (0, 0), (.76, 0)]]),
    '0': (.74, [[(0, 0, .30), (0, 1, .30), (.74, 1, .30), (.74, 0, .30), 'close']]),
    '1': (.34, [[(0, .78), (.32, 1), (.32, 0)]]),
    '2': (.72, [[(0, 1), (.72, 1, .24), (.72, .53, .24), (0, .50, .10), (0, 0), (.72, 0)]]),
    '3': (.72, [[(0, 1), (.72, 1, .22), (.72, 0, .22), (0, 0)], [(.14, .52), (.70, .52)]]),
    '4': (.78, [[(.56, 0), (.56, 1), (0, .28), (.78, .28)]]),
    '5': (.72, [[(.70, 1), (0, 1), (0, .57), (.72, .57, .24), (.72, 0, .24), (0, 0)]]),
    '6': (.74, [[(.68, 1), (0, 1, .28), (0, 0, .28), (.74, 0, .28), (.74, .56, .28), (0, .56)]]),
    '7': (.74, [[(0, 1), (.74, 1), (.26, 0)]]),
    '8': (.74, [[(0, 0, .24), (0, 1, .24), (.74, 1, .24), (.74, 0, .24), 'close'], [(0, .52), (.74, .52)]]),
    '9': (.74, [[(.06, 0), (.74, 0, .28), (.74, 1, .28), (0, 1, .28), (0, .44, .28), (.74, .44)]]),
    '-': (.42, [[(0, .48), (.42, .48)]]), '/': (.36, [[(0, 0), (.36, 1)]]), ' ': (.30, []),
}


def bend(path, close, n=5):
    """Rounds the marked corners of a stroke."""
    out, N = [], len(path)
    for i, p in enumerate(path):
        if len(p) < 3 or not close and i in (0, N - 1):
            out.append(tuple(p[:2]))
            continue
        a, b, c = (np.array(path[(i + k) % N][:2], float) for k in (-1, 0, 1))
        u, v = a - b, c - b
        q = min(p[2], np.linalg.norm(u) * .499, np.linalg.norm(v) * .499)
        p0, p1 = b + u / np.linalg.norm(u) * q, b + v / np.linalg.norm(v) * q
        out += [tuple((1 - t)**2 * p0 + 2 * t * (1 - t) * b + t * t * p1) for t in np.linspace(0, 1, n + 1)]
    return [p for i, p in enumerate(out) if not i or math.dist(p, out[i - 1]) > 1e-4]


def ribbon(path, w, close):
    """Both edges of a stroke of width w with mitred corners."""
    P, N = [np.array(p, float) for p in path], len(path)
    left, right = [], []
    for i in range(N):
        a, c = (P[i - 1] if close or i else None), (P[(i + 1) % N] if close or i < N - 1 else None)
        d0, d1 = ((P[i] - a) if a is not None else None), ((c - P[i]) if c is not None else None)
        d0, d1 = d0 if d0 is not None else d1, d1 if d1 is not None else d0
        d0, d1 = d0 / np.linalg.norm(d0), d1 / np.linalg.norm(d1)
        n = np.array([-d0[1] - d1[1], d0[0] + d1[0]])
        n /= max(np.linalg.norm(n), 1e-6)
        k = w / 2 / max(.42, n @ np.array([-d0[1], d0[0]]))
        left.append(tuple(P[i] + n * k))
        right.append(tuple(P[i] - n * k))
    return left, right


def letters(word, place, h, depth, mat, wide=1., weight=.17, track=.26, slant=0.):
    """Raised letters. place(u, v, t) puts a point of the flat word (u to the right as read, v up, both from its centre, t out of the panel) in the car."""
    v, f, x = [], [], 0.
    strokes = []

    def cut(path, close):
        """Long strokes in short steps, so they follow a bent panel."""
        out = []
        for a, b in zip(path, path[1:] + path[:1] if close else path[1:]):
            n = max(1, math.ceil(math.dist(a, b) / .17))
            out += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
        return out if close else out + [path[-1]]
    for ch in word:
        w, paths = GLYPH[ch]
        for p in paths:
            close = p[-1] == 'close'
            q = [(a * wide, *r) for a, *r in (p[:-1] if close else p)]
            strokes.append(([(x + a + slant * b, b) for a, b in cut(bend(q, close), close)], close))
        x += w * wide + track + weight
    total = x - track - weight
    for path, close in strokes:
        left, right = ribbon(path, weight, close)
        n, k = len(left), len(v)
        for t in (depth, 0):
            for side in (left, right):
                v += [place((a - total / 2) * h, (b - .5) * h, t) for a, b in side]
        for i in range(n if close else n - 1):
            j = (i + 1) % n
            f += [(k + i, k + n + i, k + n + j, k + j), (k + i, k + j, k + 2 * n + j, k + 2 * n + i), (k + n + i, k + 3 * n + i, k + 3 * n + j, k + n + j)]
        if not close:
            f += [(k, k + 2 * n, k + 3 * n, k + n), (k + n - 1, k + 2 * n - 1, k + 4 * n - 1, k + 3 * n - 1)]
    o = obj('letters', v, f, mat, recalc=False)
    o['letters'] = 1
    return o
