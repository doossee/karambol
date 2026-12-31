"""Shapes, shade, levels of detail and the file format shared by the street models (art/street.py).

Axes as in the game: x right, y up, z forward, metres. The look of a face is a material slot whose name holds
kind, colour, part and picture; it survives bevels, cuts and thinning and becomes vertex data in pack().
"""
import json
import math
import struct
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

# The order is a contract with KINDS in client/stuff.js.
KINDS = ['matte', 'satin', 'gloss', 'paint', 'tint', 'steel', 'chrome', 'iron', 'rubber', 'glass', 'paint2', 'wood', 'stone', 'cloth', 'leaf',
         'lamp', 'neon', 'red', 'amber', 'sigR', 'sigA', 'sigG', 'print', 'light', 'white', 'pane', 'mesh', 'veil', 'flag', 'dye', 'dye2']
# Pictures of client/prints.js; 'walk' marks the lamps of walkers, which change against those of the road.
CELLS = ['none', 'plate', 'poster', 'street', 'menu', 'press', 'line', 'taxi', 'stop', 'stopsign', 'noentry', 'parking', 'walk', 'speed', 'warn',
         'sticker', 'meter', 'map', 'shop', 'side', 'banner', 'pennant', 'ensign', 'direct', 'tag', 'screen']
PREVIEW = {'paint': '#8a2f22', 'paint2': '#d8d4c8', 'tint': '#3f6a58', 'dye': '#8a2f22', 'dye2': '#d8d4c8'}


def B(p):
    return Vector((p[0], -p[2], p[1]))


def look(kind, col='#ffffff', part=0, cell='none'):
    """Name of a surface. part: number that the game uses to move or hide this piece."""
    assert kind in KINDS and cell in CELLS, (kind, cell)
    return f'{kind}|{col}|{part}|{cell}'


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    kind, col = name.split('|')[:2]
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    c = rgb(PREVIEW.get(kind, col))
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = {'paint': .25, 'gloss': .2, 'chrome': .1, 'steel': .35, 'glass': .05, 'pane': .05, 'satin': .45, 'iron': .5, 'red': .15, 'amber': .15, 'lamp': .1}.get(kind, .85)
    b.inputs['Metallic'].default_value = 1 if kind in ('chrome', 'steel') else 0
    if kind == 'glass':
        b.inputs['Alpha'].default_value = .5
    return m


def rgb(h):
    """Hex colour to linear light."""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4 for v in c]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def put(me, name='o'):
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def solid(verts, faces, m, name='o'):
    """An object from points in game axes; its faces are turned outwards."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([B(v) for v in verts], [], faces)
    me.materials.append(material(m))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return put(me, name)


def apply(o):
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    old = o.data
    o.modifiers.clear()
    o.data = me
    bpy.data.meshes.remove(old)
    return o


def modifier(o, kind, **k):
    m = o.modifiers.new('m', kind)
    for a, v in k.items():
        setattr(m, a, v)
    return apply(o)


def bevel(o, w=.008, seg=1, ang=40):
    return modifier(o, 'BEVEL', width=w, segments=seg, limit_method='ANGLE', angle_limit=math.radians(ang), harden_normals=False)


def move(o, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    """Turns about x, then z, then y (all in game axes), and shifts."""
    turn = Matrix.Rotation(-ry, 3, 'Z').inverted() if ry else Matrix.Identity(3)
    r = turn @ Matrix.Rotation(-rz, 3, 'Y') @ Matrix.Rotation(rx, 3, 'X')
    m = Matrix.Translation(B((x, y, z))) @ r.to_4x4() @ Matrix.Diagonal((*([s] * 3 if np.isscalar(s) else (s[0], s[2], s[1])), 1))
    o.data.transform(m)
    if not np.isscalar(s) and s[0] * s[1] * s[2] < 0:
        o.data.flip_normals()
    return o


def box(w, h, d, m, at=(0, 0, 0), bev=.008, seg=1, **turn):
    """A block standing on its base point."""
    v = [(x * w / 2, y * h, z * d / 2) for x in (-1, 1) for y in (0, 1) for z in (-1, 1)]
    o = solid(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m)
    if bev:
        bevel(o, min(bev, w * .3, h * .3, d * .3), seg)
    return move(o, *at, **turn)


def lathe(profile, m, n=16, at=(0, 0, 0), axis='y', close=False, **turn):
    """Profile of (radius, height) turned about an axis."""
    v, f, k = [], [], len(profile)
    for i in range(n):
        a = i / n * math.tau
        for r, h in profile:
            p = (math.cos(a) * r, h, math.sin(a) * r)
            v.append(p if axis == 'y' else (h, p[0], p[2]) if axis == 'x' else (p[0], p[2], h))
    for i in range(n):
        j = (i + 1) % n
        f += [(i * k + q, i * k + q + 1, j * k + q + 1, j * k + q) for q in range(k - 1)]
        if close:
            f.append((i * k + k - 1, i * k, j * k, j * k + k - 1))
    o = solid(v, f, m)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return move(o, *at, **turn)


def cyl(r, h, m, at=(0, 0, 0), n=12, axis='y', r2=None, bev=0, **turn):
    r2 = r if r2 is None else r2
    b = min(bev, h * .4, r * .4)
    p = [(1e-6, 0), (r - b, 0), (r, b), (r2, h - b), (r2 - b, h), (1e-6, h)] if b else [(1e-6, 0), (r, 0), (r2, h), (1e-6, h)]
    return lathe(p, m, n, at, axis, **turn)


def ball(r, m, at=(0, 0, 0), n=12, k=8, s=(1, 1, 1), **turn):
    o = lathe([(max(1e-6, math.sin(i / k * math.pi) * r), -math.cos(i / k * math.pi) * r) for i in range(k + 1)], m, n)
    return move(o, *at, s=s, **turn)


def tube(path, r, m, n=8, closed=False, flat=1.0):
    """A round bar along points; r may be a list, flat squeezes it."""
    P = [Vector(p) for p in path]
    R = [r] * len(P) if np.isscalar(r) else r
    v, f, k = [], [], len(P)
    side = None
    for i, q in enumerate(P):
        d = (P[(i + 1) % k] - P[i - 1]) if closed else P[min(i + 1, k - 1)] - P[max(i - 1, 0)]
        d.normalize()
        side = d.orthogonal() if side is None else side - d * side.dot(d)
        side.normalize()
        up = d.cross(side)
        v += [q + (side * math.cos(a) + up * math.sin(a) * flat) * R[i] for a in np.arange(n) / n * math.tau]
    for i in range(k if closed else k - 1):
        j = (i + 1) % k
        f += [(i * n + q, i * n + (q + 1) % n, j * n + (q + 1) % n, j * n + q) for q in range(n)]
    if not closed:
        f += [tuple(range(n)), tuple(range((k - 1) * n, k * n))]
    return solid(v, f, m)


def prism(poly, m, t0, t1, plane='xy', bev=0, seg=1, **turn):
    """A flat outline given thickness. plane: 'xy' seen from the front, 'zy' from the side, 'xz' from above."""
    put3 = {'xy': lambda a, b, t: (a, b, t), 'zy': lambda a, b, t: (t, b, a), 'xz': lambda a, b, t: (a, t, b)}[plane]
    n = len(poly)
    v = [put3(*p[:2], t) for t in (t0, t1) for p in poly]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    o = solid(v, f, m)
    if bev:
        bevel(o, bev, seg)
    return move(o, **turn) if turn else o


def sheet(grid, m, thick=0):
    """A surface through rows of points, two-sided in the game; thick gives it a back."""
    r, c = len(grid), len(grid[0])
    v = [p for row in grid for p in row]
    f = [(i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j) for i in range(r - 1) for j in range(c - 1)]
    o = solid(v, f, m)
    return modifier(o, 'SOLIDIFY', thickness=thick, offset=0) if thick else o


def quads(at, up, m):
    """Loose squares (n x 4 points), each lit as if it looked along its up."""
    me = bpy.data.meshes.new('quads')
    me.from_pydata([B(p) for p in at.reshape(-1, 3)], [], [tuple(range(a, a + 4)) for a in range(0, len(at) * 4, 4)])
    me.materials.append(material(m))
    front = np.einsum('ij,ij->i', np.cross(at[:, 1] - at[:, 0], at[:, 2] - at[:, 0]), up)
    for p in me.polygons:
        if front[p.index] < 0:
            p.flip()
    me.normals_split_custom_set([B(up[p.index]).normalized() for p in me.polygons for _ in range(4)])
    return put(me)


def label(w, h, m, at=(0, 0, 0), **turn):
    """A picture facing +z, standing on the middle of its lower edge; its corners get texture places from pack()."""
    me = bpy.data.meshes.new('label')
    me.from_pydata([B(p) for p in ((-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, h, 0), (-w / 2, h, 0))], [], [(0, 1, 2, 3)])
    me.materials.append(material(m))
    uv = me.uv_layers.new(name='uv')
    uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
    return move(put(me), *at, **turn)


def rounded(pts, r=.02, n=3):
    """Rounds the corners of a closed outline; a point may carry its own radius."""
    out, N = [], len(pts)
    for i in range(N):
        a, b, c = (np.array(pts[(i + k) % N][:2], float) for k in (-1, 0, 1))
        rr = pts[i][2] if len(pts[i]) > 2 else r
        u, v = a - b, c - b
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        q = min(rr, lu * .48, lv * .48)
        if q < 1e-4:
            out.append(tuple(b))
            continue
        p0, p1 = b + u / lu * q, b + v / lv * q
        out += [tuple((1 - t) ** 2 * p0 + 2 * t * (1 - t) * b + t * t * p1) for t in np.arange(n + 1) / n]
    keep = [out[0]]
    for p in out[1:]:
        if math.dist(p, keep[-1]) > 1e-4:
            keep.append(p)
    return keep


def rect(w, h, x=0, y=0, r=0, n=3):
    p = [(x - w / 2, y), (x + w / 2, y), (x + w / 2, y + h), (x - w / 2, y + h)]
    return rounded(p, r, n) if r else p


def circle(r, x=0, y=0, n=20, ry=None):
    return [(x + math.cos(a) * r, y + math.sin(a) * (ry or r)) for a in np.arange(n) / n * math.tau]


def curve(pts, n=6):
    """Smooth path through points of any dimension."""
    P = [np.array(p, float) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        out += [tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)) for t in np.arange(n) / n]
    return out + [tuple(P[-2])]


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
    i = min(max(int(np.searchsorted(X, x)) - 1, 0), len(h) - 1)
    t = (x - X[i]) / h[i]
    return float((2*t**3 - 3*t**2 + 1)*Y[i] + (t**3 - 2*t**2 + t)*h[i]*m[i] + (-2*t**3 + 3*t**2)*Y[i+1] + (t**3 - t**2)*h[i]*m[i+1])


def repeat(o, places):
    """Copies of an object at (x, y, z[, ry]) offsets; the first place is taken by the object itself."""
    out = []
    for p in places:
        q = put(o.data.copy())
        out.append(move(q, *p[:3], ry=p[3] if len(p) > 3 else 0))
    bpy.data.objects.remove(o)
    return out


# --- from objects to vertex data
class Mesh:
    """Triangles with everything the game reads: p, n (float), c (linear rgb), k (kind, part, cell), uv, ao."""

    def __init__(self, objs, sharp=38, level=False):
        """level: large faces keep their own direction beside small round edges."""
        P, N, C, K, U = [], [], [], [], []
        for o in objs:
            me = o.data
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
            me.set_sharp_from_angle(angle=math.radians(o.get('sharp', sharp)))
            if level and 'leaves' not in o:
                me = modifier(o, 'WEIGHTED_NORMAL', mode='FACE_AREA', keep_sharp=True).data
            me.calc_loop_triangles()
            t = np.empty(len(me.loop_triangles) * 3, np.int32)
            me.loop_triangles.foreach_get('loops', t)
            slot = np.empty(len(me.loop_triangles), np.int32)
            me.loop_triangles.foreach_get('material_index', slot)
            co = np.empty(len(me.vertices) * 3, np.float32)
            me.vertices.foreach_get('co', co)
            vi = np.empty(len(me.loops), np.int32)
            me.loops.foreach_get('vertex_index', vi)
            nr = np.empty(len(me.loops) * 3, np.float32)
            me.corner_normals.foreach_get('vector', nr)
            co, nr = co.reshape(-1, 3)[vi[t]], nr.reshape(-1, 3)[t]
            G = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
            P.append(G(co))
            N.append(G(nr))
            names = [m.name.rsplit('.', 1)[0] if m.name[-4:-3] == '.' else m.name for m in me.materials] or [look('matte')]
            rows = [n.split('|') for n in names]
            col = np.array([rgb(r[1]) for r in rows], np.float32)
            key = np.array([[KINDS.index(r[0]), int(r[2]), CELLS.index(r[3])] for r in rows], np.int32)
            s = np.repeat(np.minimum(slot, len(rows) - 1), 3)
            C.append(col[s])
            K.append(key[s])
            uv = np.zeros((len(t), 2), np.float32)
            if me.uv_layers:
                a = np.empty(len(me.loops) * 2, np.float32)
                me.uv_layers[0].data.foreach_get('uv', a)
                uv = a.reshape(-1, 2)[t]
            U.append(uv)
        self.p, self.n, self.c, self.k, self.uv = (np.concatenate(a) for a in (P, N, C, K, U))
        self.ao = np.ones(len(self.p), np.float32)

    @property
    def tris(self):
        return len(self.p) // 3

    def shade(self, rays=40, dist=.8, ground=True, base=None):
        """Occlusion of the open sky at every corner. base: triangles that cast it, by default its own."""
        src = self.p if base is None else base
        # A little offset keeps thin sheets from shading themselves.
        bvh = BVHTree.FromPolygons([Vector(v) for v in src], [(i, i + 1, i + 2) for i in range(0, len(src), 3)])
        dirs = []
        for i in range(rays):
            u, a = (i + .5) / rays, i * 2.39996
            dirs.append((math.sqrt(u) * math.cos(a), math.sqrt(u) * math.sin(a), math.sqrt(1 - u)))
        cache = {}
        for i in range(len(self.p)):
            key = (*np.round(self.p[i], 3), *np.round(self.n[i], 1))
            if key not in cache:
                n = Vector(self.n[i]).normalized()
                p = Vector(self.p[i]) + n * .006
                t = n.orthogonal().normalized()
                b = n.cross(t)
                hit = 0
                for x, y, z in dirs:
                    d = t * x + b * y + n * z
                    h = bvh.ray_cast(p, d, dist)
                    if h[0] is not None:
                        hit += 1 - (h[3] / dist) ** 1.5
                    elif ground and d.y < -.05 and p.y / -d.y < 1.2:
                        hit += .5
                cache[key] = 1 - hit / rays
            self.ao[i] = cache[key]
        return self


def thin(o, ratio):
    """Fewer triangles for the same shape."""
    if ratio < .999 and len(o.data.polygons) > 8:
        modifier(o, 'DECIMATE', ratio=ratio, use_collapse_triangulate=True)
    return o


def clone(objs):
    out = []
    for o in objs:
        out.append(put(o.data.copy()))
        for k in o.keys():
            out[-1][k] = o[k]
    return out


# --- the file: a plain glTF binary with short vertex data (KHR_mesh_quantization)
def arrays(m, bones=None):
    """Welds equal corners. Returns the accessor arrays of one mesh and the size its positions are a share of."""
    s = float(np.abs(m.p).max()) or 1.0
    n = len(m.p)
    rec = np.zeros(n, [('p', '<i2', 4), ('n', 'i1', 4), ('c', 'u1', 4), ('k', 'u1', 4), ('u', '<u2', 2)])
    rec['p'][:, :3] = np.round(m.p / s * 32767)
    nn = m.n / np.maximum(np.linalg.norm(m.n, axis=1, keepdims=True), 1e-6)
    rec['n'][:, :3] = np.round(nn * 127)
    # Square roots keep the dark tones apart; the shader squares them again.
    rec['c'][:, :3] = np.round(np.sqrt(np.clip(m.c, 0, 1)) * 255)
    rec['c'][:, 3] = np.round(np.clip(m.ao, 0, 1) * 255)
    rec['k'][:, :3] = m.k
    if bones is not None:
        rec['k'] = bones
    rec['u'] = np.round(np.clip(m.uv, 0, 1) * 65535)
    u, ix = np.unique(rec, return_inverse=True)
    ix = ix.reshape(-1, 3)
    ix = ix[(ix[:, 0] != ix[:, 1]) & (ix[:, 1] != ix[:, 2]) & (ix[:, 0] != ix[:, 2])]
    # Vertices in the order of their first use are kinder to the vertex cache.
    order, first = np.unique(ix.ravel(), return_index=True)
    order = order[np.argsort(first)]
    back = np.empty(len(u), np.int64)
    back[order] = np.arange(len(order))
    return u[order], back[ix].ravel(), s


def read(path):
    """The meshes of a file written by write(): name -> (records, index, extras)."""
    raw = Path(path).read_bytes()
    if raw[:4] != b'glTF':
        return {}
    n = struct.unpack('<I', raw[12:16])[0]
    doc, data = json.loads(raw[20:20 + n]), raw[28 + n:]
    if doc.get('asset', {}).get('generator') != 'karambol street':
        return {}
    out = {}
    for node in doc['nodes']:
        pr = doc['meshes'][node['mesh']]['primitives'][0]

        def acc(i):
            a = doc['accessors'][i]
            v = doc['bufferViews'][a['bufferView']]
            return a, v, data[v['byteOffset']:v['byteOffset'] + v['byteLength']]
        cnt = acc(pr['attributes']['POSITION'])[0]['count']
        rec = np.zeros(cnt, [('p', '<i2', 4), ('n', 'i1', 4), ('c', 'u1', 4), ('k', 'u1', 4), ('u', '<u2', 2)])
        for f, a, t, c in (('p', 'POSITION', '<i2', 4), ('n', 'NORMAL', 'i1', 4), ('c', 'COLOR_0', 'u1', 4), ('k', '_K', 'u1', 4), ('u', 'TEXCOORD_0', '<u2', 2)):
            if a in pr['attributes']:
                rec[f] = np.frombuffer(acc(pr['attributes'][a])[2], t).reshape(cnt, c)
        a, _, b = acc(pr['indices'])
        out[node['name']] = (rec, np.frombuffer(b, '<u2' if a['componentType'] == 5123 else '<u4').astype(np.int64), pr['extras'])
    return out


def write(path, meshes):
    """meshes: name -> (records, index, extras). extras needs s, the size of the positions."""
    doc = {'asset': {'version': '2.0', 'generator': 'karambol street'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
           'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'materials': [{'name': 'street'}]}
    data = bytearray()

    def view(b, stride=None, target=34962):
        while len(data) % 4:
            data.append(0)
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(b), 'target': target, **({'byteStride': stride} if stride else {})})
        data.extend(b)
        return len(doc['bufferViews']) - 1

    def acc(b, n, comp, kind, norm=False, stride=None, target=34962, **k):
        doc['accessors'].append({'bufferView': view(b, stride, target), 'componentType': comp, 'count': n, 'type': kind, **({'normalized': True} if norm else {}), **k})
        return len(doc['accessors']) - 1
    for name, (r, ix, ex) in meshes.items():
        n = len(r)
        p = r['p'][:, :3] / 32767
        at = {'POSITION': acc(r['p'].tobytes(), n, 5122, 'VEC3', True, 8, min=[float(v) for v in p.min(0)], max=[float(v) for v in p.max(0)]),
              'NORMAL': acc(r['n'].tobytes(), n, 5120, 'VEC3', True, 4), 'COLOR_0': acc(r['c'].tobytes(), n, 5121, 'VEC4', True, 4), '_K': acc(r['k'].tobytes(), n, 5121, 'VEC4', False, 4)}
        if r['u'].any():
            at['TEXCOORD_0'] = acc(r['u'].tobytes(), n, 5123, 'VEC2', True, 4)
        short = n < 65536
        i = acc(ix.astype('<u2' if short else '<u4').tobytes(), len(ix), 5123 if short else 5125, 'SCALAR', target=34963)
        doc['meshes'].append({'name': name, 'primitives': [{'attributes': at, 'indices': i, 'material': 0, 'extras': ex}]})
        s = ex['s']
        doc['nodes'].append({'name': name, 'mesh': len(doc['meshes']) - 1, 'scale': [s, s, s]})
        doc['scenes'][0]['nodes'].append(len(doc['nodes']) - 1)
    while len(data) % 4:
        data.append(0)
    doc['buffers'] = [{'byteLength': len(data)}]
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    out = b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(data)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(data)) + b'BIN\0' + bytes(data)
    Path(path).write_bytes(out)
    return len(out)


# --- a picture for the eye of the author
def preview(objs, path, eye, at, lens=50, size=(1400, 800), sun=(.75, .15, .7), light=3.2):
    sc = bpy.context.scene
    for o in list(sc.objects):
        o.hide_render = o not in objs
    for o in objs:
        for p in o.data.polygons:
            p.use_smooth = True
        o.data.set_sharp_from_angle(angle=math.radians(38))
    g = box(80, .02, 80, look('matte', '#77787a'), (0, -.02, 0), 0)
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .66, .82, 1)
    s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
    s.data.energy = light
    s.data.angle = .02
    s.rotation_euler = Euler(sun)
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    e, a = B(eye), B(at)
    c.location = e
    c.rotation_euler = (a - e).to_track_quat('-Z', 'Y').to_euler()
    c.data.lens = lens
    for o in (s, c):
        sc.collection.objects.link(o)
    sc.camera = c
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 24
    sc.view_settings.view_transform = 'AgX'
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for o in (g, s, c):
        bpy.data.objects.remove(o)
