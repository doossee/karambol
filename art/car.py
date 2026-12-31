"""Builds a car in Blender and writes public/models/<id>.glb.

    blender -b --factory-startup --python-exit-code 1 --python art/car.py -- bars [draft]

One smooth skin is the source of every panel, lamp and lens, so all parts follow the same curvature.
draft skips the occlusion and the coarser levels: enough to judge a shape.
Nodes of the file: body0..body4 and wheel0..wheel3 (levels of detail), cast (shadow), far (the cars parked in the streets).
"""
import json
import math
import struct
import sys
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

sys.path.insert(0, str(Path(__file__).parent))
import car_kit as kit  # noqa: E402
from car_kit import B, MAT, ORDER, ROOT, bake_mods, copy, edit, join, obj, offset, ring, round_poly, spline  # noqa: E402
from car_parts import AXIS, Parts  # noqa: E402
from car_shapes import CARS, DETAIL, SKIN  # noqa: E402
from car_wheels import wheel, whirl  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['bars']
ID, DRAFT = ARGS[0], 'draft' in ARGS
T0 = time.time()
LEVEL = 2
C = {**SKIN, **CARS[ID]}
L = {k: (lambda z, v=v: spline(v, z)) for k, v in C.items() if isinstance(v, list) and k not in ('zs', 'sides')}
H = -C['centre'][0][0]
# Triangles of the coarser levels; the finest keeps what it has.
BODY, WHEEL, CAST = (None, 34000, 14000, 5000, 1100), (None, 5000, 1500, 250), 3600
CLEAR = ('glass', 'backlight', 'lens')
# Positions are stored as shares of this many metres: public/client/carmodel.js undoes it.
UNIT = 4.
# The streets know only these materials.
PLAIN = dict(backlight='glass', accent='paint', rubber='trim', carbon='trim', chrome='metal', burnt='metal', stop='lens', rev='lens', turn='lens', reflex='lens', helmet='dark', under='dark', strap='dark')
say = lambda *a: print(f'{time.time() - T0:6.1f}', *a, flush=True)


def skin():
    """A subdivided box cage laid over the design lines."""
    zs = [-H] + C['zs'] + [H]
    E0, crease = H - .47, C['crease']
    end = lambda z: max(0, (abs(z) - E0) / (H - E0))
    endbow = lambda z: (H - E0) * end(z)**2 * C['endbow'][0 if z > 0 else 1]
    # how the nose and the tail lean, by height from the top edge (0) to the floor (1)
    FACE = {1: C['face'][0], -1: C['face'][1]}
    lean = lambda z, f: end(z)**2 * spline(FACE[1 if z > 0 else -1], f)
    top_n = 6

    def section(z):
        w, yc, ys, y0 = L['width'](z), L['centre'](z), L['shoulder'](z), L['floor'](z)
        rx, bx, bow, sg = L['rail'](z), L['belt'](z), L['bow'](z), 1 if z > 0 else -1
        zb = lambda x: z - bow * (x / .8)**2 if abs(z) < H - .37 else z - endbow(z) * sg * (x / w)**2
        yb, yr = min(ys + L['beltrise'](z), yc - .004), yc - L['raildrop'](z)
        cab = math.exp(-((z - C['cab'][0]) / C['cab'][1])**4)
        top = [(0, yc), (rx * .55, yc - L['raildrop'](z) * .20), (rx, yr), ((rx + bx) / 2 + .022 * cab, (yr + yb) / 2 + .012 * cab), (bx, yb), (w * C['edge'], ys)]
        top = [(x, y, zb(x) if i < 5 else z - endbow(z) * sg) for i, (x, y) in enumerate(top)]
        top = [(x, y, q + sg * lean(z, 0)) for x, y, q in top]
        ze = z - endbow(z) * sg
        h = ys - y0
        door = math.exp(-((z - C['door'][0]) / C['door'][1])**4)
        side = [(w * (k - q * door), y0 + h * f, ze + sg * lean(z, 1 - f)) for k, f, q in C['sides']]
        bot = [(w * k, y0, zb(w * k) + sg * lean(z, 1)) for k in (0, .25, .45, .65, .82)]
        return top, side, bot[::-1]
    verts, idx, faces = [], {}, []

    def vid(p):
        k = tuple(round(c, 5) for c in p)
        if k not in idx:
            idx[k] = len(verts)
            verts.append(p)
        return idx[k]
    rows = []
    for z in zs:
        t, s, b = section(z)
        half = t + s + b
        full = half + [(-x, y, q) for x, y, q in half[-2:0:-1]]
        rows.append([vid(p) for p in full])
    n = len(rows[0])
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            faces.append((a[i], a[j], b[j], b[i]))
    # nose and tail: a grid between the top edge and the floor, bowed outwards
    for k, z in ((0, -1), (-1, 1)):
        t, s, b = section(zs[k])
        cols_top = t
        cols_bot = b[::-1] + [s[-1]]
        grid = []
        ns = len(s)
        for r in range(ns + 1):
            row = []
            for c in range(top_n):
                pt, pb = np.array(cols_top[c]), np.array(cols_bot[c])
                if r == 0:
                    p = cols_top[c]
                elif r == ns:
                    p = cols_bot[c]
                elif c == top_n - 1:
                    p = s[r - 1]
                else:
                    f = (cols_top[-1][1] - s[r - 1][1]) / (cols_top[-1][1] - s[-1][1])
                    q = pt * (1 - f) + pb * f
                    side = np.array(s[r - 1])
                    q[0] = cols_top[c][0] / cols_top[-1][0] * side[0] * (1 - .0 * f)
                    q[2] = side[2] + (cols_top[c][2] - cols_top[-1][2])
                    q[2] += z * (.03 if z > 0 else .012) * math.sin(f * math.pi)**.7 * (1 - (q[0] / side[0])**4)
                    p = tuple(q)
                row.append(p)
            grid.append(row)
        for r in range(ns):
            for c in range(top_n - 1):
                quad = [grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]]
                faces.append(tuple(vid(p) for p in quad))
                faces.append(tuple(vid((-p[0] if p[0] else 0., p[1], p[2])) for p in quad[::-1]))
    o = obj('skin', verts, faces, 'paint')
    # creases: beltline, windscreen base, sill, waist line
    bm = bmesh.new()
    bm.from_mesh(o.data)
    cr = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
    bm.verts.ensure_lookup_table()
    for e in bm.edges:
        a, b = e.verts[0].index, e.verts[1].index
        for ri, row in enumerate(rows):
            if a in row and ri + 1 < len(rows):
                i = row.index(a)
                j = min(i, n - i)
                if rows[ri + 1][i] == b or (ri and rows[ri - 1][i] == b):
                    z = zs[ri]
                    for ring, (v, *spans) in crease.items():
                        if j == ring and any(a0 < z < a1 for a0, a1 in spans or [(-9, 9)]):
                            e[cr] = v
        if all(abs(-v.co.y - (-H)) < .16 for v in e.verts) and all(v.co.z > C['lip'] for v in e.verts) and abs(e.verts[0].co.y - e.verts[1].co.y) < .05:
            e[cr] = .7
    bm.to_mesh(o.data)
    bm.free()
    m = o.modifiers.new('s', 'SUBSURF')
    m.levels = m.render_levels = LEVEL
    return bake_mods(o)


def glasshouse():
    """Outlines of the side glass, the windscreen and the rear glass, read off the design lines."""
    g = C['glass']
    if 'side' in g:
        return [round_poly(p, .03, 6) for p in g['side']], round_poly(g['screen'], .04, 6), round_poly(g['rear'], .04, 6)
    bx = lambda z: L['belt'](z)
    yb = lambda z: min(L['shoulder'](z) + L['beltrise'](z), L['centre'](z) - .004)
    yr = lambda z: L['centre'](z) - L['raildrop'](z)

    def at(z, t):
        """A point between the belt (0) and the roof edge (1) as seen from the side."""
        x = bx(z) + (L['rail'](z) - bx(z)) * t
        return (z - L['bow'](z) * (x / .8)**2, yb(z) + (yr(z) - yb(z)) * t)
    sides = []
    for z0, z1, z2, z3 in g['windows']:  # rear bottom, rear top, front top, front bottom
        low = [at(z, .16) for z in np.linspace(z0, z3, 7)]
        top = [at(z, g.get('top', .84)) for z in np.linspace(z2, z1, 6)]
        sides.append(round_poly([(*low[0], g.get('corner', .03))] + low[1:-1] + [(*low[-1], .02)] + [(*top[0], .04)] + top[1:-1] + [(*top[-1], g.get('corner', .03))], .05, 4))

    def pane(za, zb, k):
        """Between two stations seen from above; k is the share of the roof width used."""
        q = lambda z, u: (u * L['rail'](z) * k, z - L['bow'](z) * (u * L['rail'](z) * k / .8)**2)
        us = (-1, -.6, 0, .6, 1)
        return [(*q(za, u), .04 if abs(u) == 1 else .5) for u in us] + [q(z, 1) for z in np.linspace(za, zb, 5)[1:-1]] + [(*q(zb, u), .04 if abs(u) == 1 else .5) for u in us[::-1]] + [q(z, -1) for z in np.linspace(zb, za, 5)[1:-1]]
    return sides, round_poly(pane(*g['screen_z'], .955), .04, 5), round_poly(g['back'] if 'back' in g else pane(*g['rear_z'], .93), .04, 5)


def panes(p):
    """Every window: a groove for the seal, a black band along the edge of the big ones, then the glass."""
    sides, screen, rear = glasshouse()
    back = 'rear' if 'back' in C['glass'] else 'top'
    p.windows = [(q, w) for q in sides for w in ('left', 'right')] + [(screen, 'top'), (rear, back)]
    p.back = (rear, back)
    for q, w in p.windows:
        span = (C['glass']['y'], 2.3) if w == 'top' else p.span(w)
        p.groove(ring(q, AXIS[w], *span, .012, 'rubber'), .012)
        band = {'top': .034, 'rear': .030}.get(w, .012)
        inner = offset(q, -band)
        p.groove(ring(inner, AXIS[w], *span, .0016, 'trim'), .001)
        p.regions += [(inner, w, 'backlight' if q is rear else 'glass'), (q, w, 'trim')]


def build():
    base = skin()
    say('skin', len(base.data.polygons))
    p = Parts(C, L, H, base)
    p.wells()
    p.arches()
    panes(p)
    say('wells and windows')
    DETAIL[ID](p)
    p.mirrors(C.get('caps', 'accent'))
    for o in p.done:
        x, y, z = np.abs([v.co for v in o.data.vertices]).max(axis=0) if o.data.vertices else (0, 0, 0)
        if x > 1.35 or y > H + .4 or z > 2.75:
            print('STRAY PART', o.name, ORDER[o.data.polygons[0].material_index], [round(float(v), 2) for v in (x, z, y)])
    say('parts', len(p.done))
    colour(p)
    return p


def colour(p):
    """Gives the split regions of the skin their material."""
    faces = p.body.data.polygons
    index = np.empty(len(faces), np.int32)
    faces.foreach_get('material_index', index)
    paint = ORDER.index('paint')
    with edit(p.body) as bm:
        bm.faces.ensure_lookup_table()
        for i in np.flatnonzero(index == paint):
            f = bm.faces[i]
            for poly, where, mat in p.regions:
                if p.facing(f, [(poly, where)], C['glass']['y'] if mat in CLEAR else 0.):
                    f.material_index = ORDER.index(mat)
                    break
            else:
                if f.calc_center_median().z < C['under'] and f.normal.z < -.5:
                    f.material_index = ORDER.index('under')


# --- normals and occlusion
def shade(o, base=None, calm=None, reach=.0015):
    """Smooth panels and what lies along them take their normals from the uncut skin, so cuts never dent a reflection.

    reach: how far from the skin a point may lie. calm: the even light of the skin, see skin_light(); panels take that too."""
    with edit(o) as bm:
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
        bmesh.ops.triangulate(bm, faces=bm.faces)
    me = o.data
    if me.has_custom_normals:
        me.attributes.remove(me.attributes['custom_normal'])
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(38))
    if base is None:
        return
    src = base.data
    bvh = kit.tree(base)
    vn = [Vector(v.vector) for v in src.vertex_normals]
    out = [Vector(c.vector) for c in me.corner_normals]
    light = np.zeros(len(me.loops), np.float32)
    pos, smooth = {}, {ORDER.index(k) for k in ('paint', 'glass', 'backlight', 'trim', 'accent')}
    for f in me.polygons:
        if calm is not None and f.material_index not in smooth:
            continue
        for li in f.loop_indices:
            vi = me.loops[li].vertex_index
            if vi not in pos:
                q = me.vertices[vi].co
                hit = bvh.find_nearest(q)
                pos[vi] = None
                if hit[3] is not None and hit[3] < reach:
                    ring = src.polygons[hit[2]].vertices
                    share = poly_3d_calc([src.vertices[k].co for k in ring], hit[0])
                    normal = sum((vn[k] * w for k, w in zip(ring, share)), Vector())
                    pos[vi] = normal.normalized(), 0 if calm is None else sum(calm[k] * w for k, w in zip(ring, share))
            if pos[vi] and pos[vi][0].dot(f.normal) > .8:
                out[li], light[li] = pos[vi][0], 1 + pos[vi][1]
    me.normals_split_custom_set(out)
    if calm is None:
        return
    # 1 is added, so a corner without this light has 0
    known = me.attributes.get('calm') or me.attributes.new('calm', 'FLOAT', 'CORNER')
    known.data.foreach_set('value', light)


def skin_light(p):
    """Open sky over every point of the uncut skin with all parts in place: an even grid, so the light of the wide panels has no stains."""
    o = copy(p.base, 'sky')
    p.base.hide_render = p.body.hide_render = True
    corner = bake(o, 'wide', .9, 64) * .5 + bake(o, 'wide', .27, 48) * .5
    me = o.data
    vi = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', vi)
    n = len(me.vertices)
    light = np.bincount(vi, corner, n) / np.maximum(1, np.bincount(vi, minlength=n))
    covered = np.zeros(n, bool)
    trees = [kit.tree(q) for q in p.done if q.get('last', 2) > 0]
    for v in me.vertices:
        if light[v.index] < .8:
            covered[v.index] = any(t.ray_cast(v.co + v.normal * .0005, v.normal, .035)[0] for t in trees)
    e = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get('vertices', e)
    e = e.reshape(-1, 2)
    for step in range(9):
        w = np.where(covered, 0., 1.)
        total = np.bincount(e[:, 0], w[e[:, 1]], n) + np.bincount(e[:, 1], w[e[:, 0]], n)
        mean = np.bincount(e[:, 0], (w * light)[e[:, 1]], n) + np.bincount(e[:, 1], (w * light)[e[:, 0]], n)
        some = total > 0
        mean[some] /= total[some]
        light = np.where(covered & some, mean, np.where(some & (step > 6), light * .5 + mean * .5, light))
        covered &= ~some
    bpy.data.objects.remove(o)
    p.body.hide_render = False
    return light


def tables(o):
    """Tags of the parts as face data, so they survive the join."""
    me = o.data
    a = me.attributes.new('last', 'INT', 'FACE')
    a.data.foreach_set('value', [o.get('last', 2)] * len(me.polygons))


def bake(o, name, dist, samples):
    """Share of open sky over every corner, seen up to this distance."""
    sc, me = bpy.context.scene, o.data
    if not sc.world:
        sc.world = bpy.data.worlds.new('w')
    sc.render.engine = 'CYCLES'
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = 'CPU', samples, False
    sc.world.light_settings.distance = dist
    if name not in me.color_attributes:
        me.color_attributes.new(name, 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = me.color_attributes[name]
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    v = np.empty(len(me.loops) * 4, np.float32)
    me.color_attributes[name].data.foreach_get('color', v)
    return v[::4].copy()


def spots(o):
    """Number of the place of every corner: corners of one vertex with one normal share it."""
    me = o.data
    n = len(me.loops)
    vi, nr = np.empty(n, np.int32), np.empty(n * 3, np.float32)
    me.loops.foreach_get('vertex_index', vi)
    me.corner_normals.foreach_get('vector', nr)
    key = np.concatenate([vi[:, None], np.round(nr.reshape(-1, 3) * 12).astype(np.int32)], axis=1)
    return np.unique(key, axis=0, return_inverse=True)[1].ravel()


def even(v, spot):
    """Samples are few and noisy: corners of one place take their mean, then a share of their neighbours."""
    n = spot.max() + 1
    count = np.bincount(spot, minlength=n)
    for step in range(2):
        v = (np.bincount(spot, v, n) / count)[spot]
        t = v.reshape(-1, 3)
        if step == 0:
            v = (t * .6 + t.mean(axis=1, keepdims=True) * .4).ravel()
    return v


def settle(o):
    """Puts the even light of the skin where shade() found it."""
    me = o.data
    if 'calm' not in me.attributes:
        return
    calm = np.empty(len(me.loops), np.float32)
    me.attributes['calm'].data.foreach_get('value', calm)
    for name, light in (('wide', calm - 1), ('fine', np.ones_like(calm))):
        v = np.empty(len(calm) * 4, np.float32)
        me.color_attributes[name].data.foreach_get('color', v)
        me.color_attributes[name].data.foreach_set('color', np.where(np.repeat(calm, 4) > 0, np.repeat(light, 4), v))


def uncover(o, light):
    """A point of a panel that lies under a lip takes the light of its open neighbours: else its shade smears over the whole triangle."""
    me = o.data
    n = len(me.loops)
    vi, nr = np.empty(n, np.int32), np.empty(n * 3, np.float32)
    me.loops.foreach_get('vertex_index', vi)
    me.corner_normals.foreach_get('vector', nr)
    bvh, tri = kit.tree(o), vi.reshape(-1, 3)
    nr = nr.reshape(-1, 3)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    # only corners of wide triangles smear
    p = co[tri]
    size = np.linalg.norm(p - np.roll(p, 1, axis=1), axis=2).max(axis=1)
    wide = np.repeat(size > .02, 3)
    hidden = np.zeros(n, bool)
    for i in np.flatnonzero(wide & (light < .75)):
        q = Vector(nr[i])
        hidden[i] = bvh.ray_cast(Vector(co[vi[i]]) + q * .0025, q, .04)[0] is not None
    for _ in range(3):
        t, h = light.reshape(-1, 3), hidden.reshape(-1, 3)
        some = h.any(axis=1) & ~h.all(axis=1)
        mean = np.where(h, 0, t).sum(axis=1) / np.maximum(1, (~h).sum(axis=1))
        fixed = h & some[:, None]
        t[fixed] = np.repeat(mean[:, None], 3, axis=1)[fixed]
        h[fixed] = False
    return light


def lights(o, wide, fine, ground):
    """Two shades per corner: one of the shape at large, one of its joints, where dirt gathers."""
    spot = spots(o)
    a = (bake(o, 'wide', wide, 24) + bake(o, 'wide', wide * .3, 16)) / 2
    if ground:
        co = np.empty(len(o.data.vertices) * 3, np.float32)
        o.data.vertices.foreach_get('co', co)
        vi, nr = np.empty(len(o.data.loops), np.int32), np.empty(len(o.data.loops) * 3, np.float32)
        o.data.loops.foreach_get('vertex_index', vi)
        o.data.corner_normals.foreach_get('vector', nr)
        # how much of its sky a face loses to the road, less the higher it is
        a *= 1 - .55 * np.clip(.5 - nr[2::3] * .5, 0, 1) * np.exp(-np.maximum(co[2::3][vi], 0) / .8)
    b = bake(o, 'fine', fine, 16)
    for name, v in (('wide', a), ('fine', b)):
        o.data.color_attributes[name].data.foreach_set('color', np.repeat(even(uncover(o, even(v, spot)), spot), 4).astype(np.float32))
    settle(o)


# --- levels of detail
def level(o, k, limit, name, base=None, calm=None):
    """The mesh with only the parts that matter at this distance, thinned out to the limit."""
    n = copy(o, name)
    with edit(n) as bm:
        last = bm.faces.layers.int['last']
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[last] < min(k, 3)], context='FACES')
    was = len(n.data.polygons)
    if was > limit:
        m = n.modifiers.new('d', 'DECIMATE')
        m.ratio = limit / was
        bake_mods(n)
    shade(n, base, calm, .006 + .006 * k)
    if base:
        settle(n)
    print(f'       {name}: {len(n.data.polygons)} of {was}')
    return n


# --- the file
def fold(n):
    """Normals as two numbers: a ball folded onto a square. public/client/carmodel.js unfolds them."""
    n = n / np.maximum(np.abs(n).sum(axis=1, keepdims=True), 1e-9)
    a, b, sign = n[:, 0], n[:, 1], lambda v: np.where(v < 0, -1, 1)
    low = n[:, 2] < 0
    return np.round(np.stack([np.where(low, (1 - np.abs(b)) * sign(a), a), np.where(low, (1 - np.abs(a)) * sign(b), b)], axis=1) * 32767).astype(np.int16)


class File:
    def __init__(self):
        self.bin, self.views, self.acc, self.meshes, self.nodes, self.mats = bytearray(), [], [], [], [], []

    def view(self, a, target):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.views.append(dict(buffer=0, byteOffset=len(self.bin), byteLength=a.nbytes, target=target, **({'byteStride': a.strides[0]} if target == 34962 else {})))
        self.bin += a.tobytes()
        return len(self.views) - 1

    def accessor(self, a, kind, code, target=34962, norm=False, **o):
        self.acc.append(dict(bufferView=self.view(a, target), componentType=code, count=len(a), type=kind, **({'normalized': True} if norm else {}), **o))
        return len(self.acc) - 1

    def material(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def primitive(self, name, pos, nrm, col, whole=False):
        """pos, nrm, col per corner of the triangles. whole: true metres in floats."""
        if whole:
            p, code, norm = pos.astype(np.float32), 5126, False
        else:
            p = np.zeros((len(pos), 4), np.int16)
            p[:, :3] = np.round(pos / UNIT * 32767)
            code, norm = 5122, True
        if whole:
            q = np.zeros((len(pos), 4), np.int16)
            q[:, :3] = np.round(np.clip(nrm, -1, 1) * 32767)
        else:
            q = fold(nrm)
        key = np.concatenate([p.view(np.uint8).reshape(len(p), -1), (q // 64).view(np.uint8).reshape(len(p), -1), col], axis=1)
        key = np.ascontiguousarray(key).view(np.dtype((np.void, key.shape[1]))).ravel()
        _, first, index = np.unique(key, return_index=True, return_inverse=True)
        # vertices in the order of first use keep the caches of the graphics chip warm
        order = np.argsort(first)
        rank = np.empty_like(order)
        rank[order] = np.arange(len(order))
        first, index = first[order], rank[index.ravel()]
        tri = index.reshape(-1, 3)
        tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 2] != tri[:, 0])]
        lo, hi = p[first].min(axis=0)[:3], p[first].max(axis=0)[:3]
        cast = float if whole else int
        at = dict(POSITION=self.accessor(p[first], 'VEC3', code, norm=norm, min=[cast(v) for v in lo], max=[cast(v) for v in hi]),
                  **{'NORMAL' if whole else '_FOLD': self.accessor(q[first], 'VEC3' if whole else 'VEC2', 5122, norm=True)}, COLOR_0=self.accessor(col[first], 'VEC4', 5121, norm=True))
        small = len(first) < 65536
        i = self.accessor(tri.ravel().astype(np.uint16 if small else np.uint32), 'SCALAR', 5123 if small else 5125, 34963)
        return dict(attributes=at, indices=i, material=self.material(name))

    def node(self, name, prims, scale=UNIT):
        self.meshes.append(dict(name=name, primitives=prims))
        self.nodes.append(dict(name=name, mesh=len(self.meshes) - 1, **({'scale': [scale] * 3} if scale != 1 else {})))

    def save(self, path):
        head = dict(asset=dict(version='2.0', generator='art/car.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(self.nodes))))],
                    nodes=self.nodes, meshes=self.meshes, materials=[dict(name=m) for m in self.mats], accessors=self.acc, bufferViews=self.views, buffers=[dict(byteLength=len(self.bin))])
        j = json.dumps(head, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        self.bin += b'\0' * (-len(self.bin) % 4)
        if path.is_symlink():
            path.unlink()
        path.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(self.bin)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))
        say('saved', path.name, path.stat().st_size // 1024, 'KB')


def corners(o):
    """Position, normal, colour, material and window share of every corner in game axes."""
    me = o.data
    n, m = len(me.loops), len(me.polygons)
    vi, mat, panel = np.empty(n, np.int32), np.empty(m, np.int32), np.zeros(m, np.int32)
    co, nr = np.empty(len(me.vertices) * 3, np.float32), np.empty(n * 3, np.float32)
    me.vertices.foreach_get('co', co)
    me.loops.foreach_get('vertex_index', vi)
    me.corner_normals.foreach_get('vector', nr)
    me.polygons.foreach_get('material_index', mat)
    if 'panel' in me.attributes:
        me.attributes['panel'].data.foreach_get('value', panel)
    game = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], axis=1)
    col = np.full((n, 4), 255, np.uint8)
    for k, name in enumerate(('wide', 'fine')):
        if name in me.color_attributes:
            v = np.empty(n * 4, np.float32)
            me.color_attributes[name].data.foreach_get('color', v)
            col[:, k] = np.clip(v[::4], 0, 1) * 255
    col[:, 2], col[:, 3] = np.repeat(panel, 3), np.repeat(mat, 3)
    return game(co.reshape(-1, 3))[vi], game(nr.reshape(-1, 3)), col, np.repeat(mat, 3)


def put(f, o, name, split=False):
    """split: glass goes into a second mesh, which is drawn with what stands behind it. Pieces of one name are small enough for 16-bit indices."""
    pos, nrm, col, mat = corners(o)
    clear = np.isin(mat, [ORDER.index(k) for k in CLEAR]) & split
    prims = []
    for k, m in (('solid', ~clear), ('clear', clear)):
        faces = np.flatnonzero(m).reshape(-1, 3)
        for piece in np.array_split(faces, math.ceil(len(faces) / 60000)) if len(faces) else ():
            i = piece.ravel()
            prims.append(f.primitive(k, pos[i], nrm[i], col[i]))
    f.node(name, prims)


def put_far(f, o):
    """One mesh per material with the shade as a grey vertex colour."""
    pos, nrm, col, mat = corners(o)
    names = np.array([PLAIN.get(k, k) for k in ORDER])[mat]
    grey = np.repeat(col[:, :1], 4, axis=1)
    grey[:, 3] = 255
    f.node('far', [f.primitive(k, pos[names == k], nrm[names == k], grey[names == k], True) for k in sorted(set(names))], 1)


def thin(o, share):
    """Drops points that the shape does not need: the normals come from the skin or are smooth, so nobody sees it."""
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = share
    bake_mods(o)


kit.reset()
car = build()
thin(car.body, .70)
for o in car.done:
    if o.name.startswith('shell') and len(o.data.polygons) > 500:
        thin(o, .60)
    shade(o, car.base if 'reach' in o else None, None, o.get('reach'))
for o in car.hulls.values():
    bpy.data.objects.remove(o)
calm = np.ones(len(car.base.data.vertices)) if DRAFT else skin_light(car)
shade(car.body, car.base, calm)
turning, fixed = wheel(C)
for o in turning + fixed:
    shade(o)
for o in [car.body, *car.done, *turning, *fixed]:
    tables(o)
for o in fixed:
    o.data.attributes.new('panel', 'INT', 'FACE').data.foreach_set('value', [8] * len(o.data.polygons))
if 'parts' in ARGS:
    heavy = sorted(((len(o.data.polygons), o.name, ORDER[o.data.polygons[0].material_index]) for o in [car.body, *car.done, *turning, *fixed] if len(o.data.polygons)), reverse=True)
    print(*(f'{n} {k} {m}' for n, k, m in heavy[:60]), sep='  ')
    sys.exit()
body, whole = join([car.body, *car.done]), join(turning + fixed)
count = np.bincount([p.material_index for p in body.data.polygons], minlength=len(ORDER))
say('shaded', len(body.data.polygons), len(whole.data.polygons), {k: int(v) for k, v in zip(ORDER, count) if v})
print('marks', json.dumps([(k, [round(v, 3) for v in p]) for k, p in car.marks]))
f = File()
if DRAFT:
    put(f, body, 'body0', True)
    put(f, whole, 'wheel0')
else:
    lights(body, .9, .05, 1)
    lights(whole, .22, .02, 0)
    whole = join([whole, whirl(C)])
    say('occlusion')
    for k, n in enumerate(BODY):
        q = level(body, k, n, f'body{k}', car.base, calm) if n else body
        put(f, q, f'body{k}', k < 2)
        if k == 2 and ID in ('strizh', 'bars', 'molot', 'kaban'):
            put_far(f, level(q, 2, 9000, 'far', car.base, calm))
    put(f, level(body, 3, CAST, 'cast'), 'cast')
    for k, n in enumerate(WHEEL):
        put(f, level(whole, k, n, f'wheel{k}') if n else whole, f'wheel{k}')
f.save(ROOT / f'public/models/{ID}.glb')
