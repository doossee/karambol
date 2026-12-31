"""Tools shared by the nature scripts: noise, triangle soups, light in the crown, pictures and the GLB writer.

Axes everywhere: x right, y up, z towards the viewer, metres; only bpy objects are turned into Blender axes.
"""
import json
import math
import struct
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / 'public/models'
TAU = 2 * math.pi


def fresh(path):
    """The models folder may hold links into another copy of the project: never write through them."""
    path = Path(path)
    if path.is_symlink():
        path.unlink()
    return path


# --- numbers
def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def smooth(a, b, v):
    t = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def turn(v, axis, a):
    """Rodrigues: turns the vectors v around one axis by the angles a."""
    v, axis = np.asarray(v, float), unit(axis)
    c, s = np.cos(a), np.sin(a)
    if np.ndim(a):
        c, s = c[..., None], s[..., None]
    return v * c + np.cross(axis, v) * s + axis * (np.sum(v * axis, -1, keepdims=True)) * (1 - c)


def _hash(i, j, k, seed):
    n = (i.astype(np.int64) * 374761393 + j.astype(np.int64) * 668265263 + k.astype(np.int64) * 1274126177 + seed * 974711) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 15)) * 2246822519) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff) / 0xffffff


def noise(x, y, z=0., seed=0, wrap=None):
    """Value noise 0..1. wrap: period of x and y in cells, for pictures that tile."""
    x, y, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float), np.asarray(z, float))
    i, j, k = np.floor(x), np.floor(y), np.floor(z)
    f, g, h = x - i, y - j, z - k
    f, g, h = (t * t * t * (t * (t * 6 - 15) + 10) for t in (f, g, h))
    w = (lambda v, n: np.mod(v, n)) if wrap else (lambda v, n: v)
    wx, wy = wrap if wrap else (1, 1)
    flat = not np.any(h)
    out = 0
    for dk in ((0,) if flat else (0, 1)):
        for dj in (0, 1):
            for di in (0, 1):
                q = _hash(w(i + di, wx), w(j + dj, wy), k + dk, seed)
                out = out + q * (f if di else 1 - f) * (g if dj else 1 - g) * (1 if flat else (h if dk else 1 - h))
    return out


def fbm(x, y, z=0., octaves=4, seed=0, wrap=None, gain=.5):
    s, a, n = 0, 1, 0
    for o in range(octaves):
        s = s + a * noise(np.asarray(x) * 2**o, np.asarray(y) * 2**o, np.asarray(z) * 2**o, seed + o * 17,
            tuple(v * 2**o for v in wrap) if wrap else None)
        n += a
        a *= gain
    return s / n


def cells(x, y, seed=0, wrap=None, jitter=.9):
    """Voronoi: distances to the nearest and the second nearest point and a random number of the nearest cell."""
    x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
    i, j = np.floor(x), np.floor(y)
    f1, f2, who = np.full(x.shape, 9.), np.full(x.shape, 9.), np.zeros(x.shape)
    z = np.zeros_like(i)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            a, b = i + di, j + dj
            wa, wb = (np.mod(a, wrap[0]), np.mod(b, wrap[1])) if wrap else (a, b)
            px = a + .5 + (_hash(wa, wb, z, seed) - .5) * jitter
            py = b + .5 + (_hash(wa, wb, z + 1, seed) - .5) * jitter
            d = np.hypot(px - x, py - y)
            near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d))
            who = np.where(near, _hash(wa, wb, z + 2, seed), who)
            f1 = np.where(near, d, f1)
    return f1, f2, who


def blur(F, k, tile=False):
    """Two box blurs of radius k along both axes."""
    F = np.asarray(F, np.float64)
    for _ in range(2):
        for ax in (0, 1):
            pad = [(k + 1, k) if a == ax else (0, 0) for a in range(F.ndim)]
            s = np.cumsum(np.pad(F, pad, mode='wrap' if tile else 'edge'), ax)
            n = 2 * k + 1
            F = ((s[n:] - s[:-n]) if ax == 0 else (s[:, n:] - s[:, :-n])) / n
    return F


# --- triangles with one colour per corner, for the pictures of leaves
class Soup:
    def __init__(self):
        self.P, self.F, self.C, self.n = [], [], [], 0

    def add(self, P, F, C):
        P = np.asarray(P, np.float32).reshape(-1, 3)
        self.P.append(P)
        self.F.append(np.asarray(F, np.int32).reshape(-1, 3) + self.n)
        self.C.append(np.broadcast_to(np.asarray(C, np.float32), P.shape).copy())
        self.n += len(P)

    def tube(self, path, r0, r1, c, n=5):
        path = np.asarray(path, float)
        m = len(path)
        r = np.linspace(r0, r1, m)
        d = unit(np.gradient(path, axis=0))
        t = unit(np.cross(d, np.where(np.abs(d[:, 2:3]) < .9, [[0, 0, 1.]], [[1., 0, 0]])))
        b = np.cross(d, t)
        a = np.arange(n) / n * TAU
        P = path[:, None] + (t[:, None] * np.cos(a)[None, :, None] + b[:, None] * np.sin(a)[None, :, None]) * r[:, None, None]
        F = []
        for i in range(m - 1):
            for k in range(n):
                q = (i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k)
                F += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
        self.add(P, F, c)

    def leaves(self, shape, at, along, up, size, colour, width=1.):
        """Copies of one leaf shape (points x across, y along, z out and the fold of the halves). at, along, up: n x 3; size: n; colour: n x 3."""
        V, F, shade = shape
        at = np.atleast_2d(np.asarray(at, float))
        n = len(at)
        if not n:
            return
        along = unit(np.broadcast_to(along, (n, 3)))
        side = np.cross(along, np.broadcast_to(up, (n, 3)))
        weak = np.linalg.norm(side, axis=1) < 1e-3
        side[weak] = np.cross(along[weak], [1, .3, .2])
        side = unit(side)
        nor = np.cross(side, along)
        size = np.broadcast_to(size, n)[:, None, None]
        lift = V[None, :, 2:3] + V[None, :, 3:4] * np.abs(V[None, :, :1]) * width
        P = at[:, None] + (side[:, None] * V[None, :, :1] * width + along[:, None] * V[None, :, 1:2] + nor[:, None] * lift) * size
        C = np.broadcast_to(colour, (n, 3))[:, None] * shade[None]
        self.add(P, (np.asarray(F)[None] + np.arange(n)[:, None, None] * len(V)).reshape(-1, 3), C.reshape(-1, 3))

    def object(self, name, mat, at=(0, 0), scale=1.):
        P, F, C = np.concatenate(self.P), np.concatenate(self.F), np.concatenate(self.C)
        me = bpy.data.meshes.new(name)
        me.vertices.add(len(P))
        me.vertices.foreach_set('co', (P * scale + [at[0], at[1], 0]).astype(np.float32).ravel())
        me.loops.add(F.size)
        me.loops.foreach_set('vertex_index', F.ravel())
        me.polygons.add(len(F))
        me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32))
        me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT').data.foreach_set('color',
            np.concatenate([np.clip(C, 0, 1), np.ones((len(C), 1), np.float32)], 1).ravel())
        me.update(calc_edges=True)
        me.materials.append(mat)
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        return o


def strip_leaf(width, n=4, fold=.25, curl=.2, tip=1.2):
    """A long leaf: width(t) is its half width along the length 0..1; fold lifts the edges, curl bends the tip back."""
    t = np.linspace(0, 1, n + 1)
    w = np.array([width(v) for v in t])
    z = -curl * t**tip
    V = np.concatenate([np.stack([x, t, z, 0 * t + fold], 1) for x in (-w, 0 * w, w)])
    F, m = [], n + 1
    for i in range(n):
        for a in (0, m):
            F += [(a + i, a + m + i, a + m + i + 1), (a + i, a + m + i + 1, a + i + 1)]
    shade = np.concatenate([.92 + .08 * t, 1.12 - .05 * t, .84 + .08 * t])[:, None] * np.ones(3)
    return V, np.array(F), shade


def round_leaf(radius, n=26, fold=.22, curl=.15, heart=.32):
    """A leaf with an outline in polar form: radius(angle), 90 degrees is the tip; the stalk joins at the origin."""
    a = np.arange(n) / n * TAU
    r = np.array([radius(v) for v in a])
    x, y = np.cos(a) * r, np.sin(a) * r
    y0 = y.min()
    top = y.max() - y0
    x, y = x / top, (y - y0) / top
    V = np.concatenate([[[0, heart, 0, fold]], np.stack([x, y, 0 * x, 0 * x + fold], 1)])
    V[:, 2] = -curl * V[:, 1]**2
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    shade = np.concatenate([[1.16], .90 + .10 * np.sign(np.cos(a)) * .6 + .04 * np.cos(a * 5)])[:, None] * np.ones(3)
    return V, np.array(F), shade


# --- models of the game: position, normal, uv, colour (four bytes with a meaning given by the maker)
class Mesh:
    def __init__(self):
        self.P, self.N, self.U, self.C, self.F, self.n = [], [], [], [], [], 0

    def add(self, P, N, U, C, F):
        P = np.asarray(P, float).reshape(-1, 3)
        n = len(P)
        self.P.append(P)
        self.N.append(unit(np.broadcast_to(N, (n, 3))))
        self.U.append(np.broadcast_to(np.asarray(U, float), (n, 2)))
        self.C.append(np.broadcast_to(np.asarray(C, float), (n, 4)))
        self.F.append(np.asarray(F, np.int64).reshape(-1, 3) + self.n)
        self.n += n
        return self

    def join(self, o, move=(0, 0, 0), yaw=0., scale=1.):
        P, N, U, C, F = o.arrays()
        c, s = math.cos(yaw), math.sin(yaw)
        R = np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
        return self.add(P @ R * scale + np.asarray(move), N @ R, U, C, F)

    def arrays(self):
        return [np.concatenate(v) for v in (self.P, self.N, self.U, self.C, self.F)]

    @property
    def tris(self):
        return sum(len(f) for f in self.F)


def normals_of(P, F):
    """Smooth normals of a triangle mesh."""
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    n = np.cross(b - a, c - a)
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, F[:, k], n)
    return unit(N)


def grid_faces(rows, cols, close=False):
    """Two triangles per square of a rows x cols grid of points; close joins the last column to the first."""
    i, j = np.meshgrid(np.arange(rows - 1), np.arange(cols if close else cols - 1), indexing='ij')
    a, b = i * cols + j, i * cols + (j + 1) % cols
    c, d = a + cols, b + cols
    return np.concatenate([np.stack([a, b, d], -1).reshape(-1, 3), np.stack([a, d, c], -1).reshape(-1, 3)])


def sphere_dirs(n, up=0.):
    """Even directions over the sphere; up > 0 leaves out what points further down than -1 + up."""
    i = np.arange(n) + .5
    y = 1 - i / n * (2 - up)
    r = np.sqrt(np.maximum(0, 1 - y * y))
    a = i * 2.399963
    return np.stack([np.cos(a) * r, y, np.sin(a) * r], 1)


def light_in(P, F, at, dirs, reach, through=.5, push=.02):
    """Share of light that arrives at the points along every direction through a crown; each leaf card lets `through` pass."""
    tree = BVHTree.FromPolygons([tuple(p) for p in P.tolist()], [tuple(f) for f in F.tolist()])
    out = np.ones((len(at), len(dirs)))
    D = [Vector(d) for d in dirs.tolist()]
    for i, p in enumerate(at.tolist()):
        o = Vector(p)
        for k, d in enumerate(D):
            q, left, t = o + d * push, reach, 1.
            while t > .08:
                h = tree.ray_cast(q, d, left)
                if h[0] is None:
                    break
                t *= through
                left -= h[3] + push
                q = h[0] + d * push
                if left <= 0:
                    break
            out[i, k] = t
    return out


def write_glb(path, parts):
    """parts: {name: (Mesh, material name)}. Compact vertices: float positions, byte normals, 16-bit uv, byte colours."""
    blob, views, access, meshes, nodes, mats = bytearray(), [], [], [], [], []

    def put(a, target, stride=None):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, 'target': target,
            **({'byteStride': stride} if stride else {})})
        blob.extend(a.tobytes())
        return len(views) - 1

    for name, (m, mat) in parts.items():
        P, N, U, C, F = m.arrays()
        n = len(P)
        assert n < 65536, name
        assert U.min() > -1e-6 and U.max() < 1 + 1e-6, (name, U.min(), U.max())
        if mat not in mats:
            mats.append(mat)
        P = P.astype('<f4')
        n4 = np.zeros((n, 4), np.int8)
        n4[:, :3] = np.round(np.clip(N, -1, 1) * 127)
        rows = [
            ('POSITION', P, 5126, 'VEC3', False, 12, {'min': P.min(0).tolist(), 'max': P.max(0).tolist()}),
            ('NORMAL', n4, 5120, 'VEC3', True, 4, {}),
            ('TEXCOORD_0', np.round(np.clip(U, 0, 1) * 65535).astype('<u2'), 5123, 'VEC2', True, 4, {}),
            ('COLOR_0', np.round(np.clip(C, 0, 1) * 255).astype(np.uint8), 5121, 'VEC4', True, 4, {}),
        ]
        at = {}
        for key, a, kind, shape, norm, stride, more in rows:
            access.append({'bufferView': put(a, 34962, stride), 'componentType': kind, 'count': n, 'type': shape,
                **({'normalized': True} if norm else {}), **more})
            at[key] = len(access) - 1
        access.append({'bufferView': put(F.astype('<u2').ravel(), 34963), 'componentType': 5123, 'count': F.size, 'type': 'SCALAR'})
        meshes.append({'name': name, 'primitives': [{'attributes': at, 'indices': len(access) - 1, 'material': mats.index(mat)}]})
        nodes.append({'name': name, 'mesh': len(meshes) - 1})
    while len(blob) % 4:
        blob.append(0)
    doc = {'asset': {'version': '2.0', 'generator': 'karambol art/nature.py'}, 'extensionsUsed': ['KHR_mesh_quantization'],
        'extensionsRequired': ['KHR_mesh_quantization'],
           'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': [{'name': m} for m in mats], 'accessors': access,
           'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    fresh(path).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j
        + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))


# --- pictures
def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6)**(1 / 2.4) - .055)


def linear(a):
    a = np.asarray(a, float)
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055)**2.4)


def hexa(s):
    """'#rrggbb' as linear light."""
    return linear(np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)]) / 255)


def save_picture(path, A, quality=86):
    """A: h x w x 3 or 4, row 0 on top, values as stored in the file. The ending of the path gives the format."""
    h, w = A.shape[:2]
    alpha = A.shape[2] == 4
    im = bpy.data.images.new('out', w, h, alpha=alpha)
    im.alpha_mode = 'STRAIGHT'
    im.colorspace_settings.name = 'Non-Color'
    a = np.ones((h, w, 4), np.float32)
    a[..., :A.shape[2]] = np.clip(A, 0, 1)
    im.pixels.foreach_set(a[::-1].ravel())
    sc = bpy.context.scene
    sc.view_settings.view_transform = 'Raw'
    s = sc.render.image_settings
    s.file_format = {'.webp': 'WEBP', '.jpg': 'JPEG', '.png': 'PNG'}[Path(path).suffix]
    s.color_mode = 'RGBA' if alpha else 'RGB'
    if s.file_format != 'PNG':
        s.quality = quality
    im.save_render(str(fresh(path)), scene=sc)
    bpy.data.images.remove(im)


def load_picture(path):
    im = bpy.data.images.load(str(path))
    im.colorspace_settings.name = 'Non-Color'
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1].copy()


def bleed(A):
    """Fills empty pixels with the nearest leaf colour, so distant mips stay clean."""
    rgb, al = A[..., :3], A[..., 3:]
    levels = [(rgb * al, al.copy())]
    while min(levels[-1][0].shape[:2]) > 3:
        c, q = levels[-1]
        h, w = c.shape[0] // 2 * 2, c.shape[1] // 2 * 2
        f = lambda x: x[0:h:2, 0:w:2] + x[1:h:2, 0:w:2] + x[0:h:2, 1:w:2] + x[1:h:2, 1:w:2]
        levels.append((f(c), f(q)))
    fill = levels[-1][0] / np.maximum(levels[-1][1], 1e-5)
    for c, q in levels[-2::-1]:
        up = np.repeat(np.repeat(fill, 2, 0), 2, 1)
        up = np.pad(up, ((0, max(0, c.shape[0] - up.shape[0])), (0, max(0, c.shape[1] - up.shape[1])), (0, 0)), 'edge')[:c.shape[0],
            :c.shape[1]]
        k = np.clip(q * 4, 0, 1)
        fill = up * (1 - k) + c / np.maximum(q, 1e-5) * k
    return np.concatenate([np.clip(fill, 0, 1), al], -1)


def normal_from(H, metres, tile=True):
    """Normals (x right, y up in the picture, z out) of a height picture; heights and `metres` (width of the picture) in metres."""
    step = metres / H.shape[1]
    r = (lambda a, k, ax: np.roll(a, k, ax)) if tile else (lambda a, k,
        ax: np.take(a, np.clip(np.arange(a.shape[ax]) - k, 0, a.shape[ax] - 1), ax))
    dx = (r(H, -1, 1) - r(H, 1, 1)) / (2 * step)
    dy = (r(H, 1, 0) - r(H, -1, 0)) / (2 * step)
    return unit(np.stack([-dx, -dy, np.ones_like(H)], -1))


# --- Cycles
def painted(name, rough=.8):
    """A plain material that takes its colour from the corners."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = .15
    n = m.node_tree.nodes.new('ShaderNodeVertexColor')
    n.layer_name = 'c'
    m.node_tree.links.new(n.outputs[0], b.inputs['Base Color'])
    return m


def studio(w, h, samples, world=1., sun=0., sun_turn=(-.6, .25, 0), angle=.5):
    """An empty stage lit from everywhere, seen straight along -z by an orthographic camera; one unit is h pixels."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'METAL'
    p.get_devices()
    for d in p.devices:
        d.use = True
    sc.cycles.device = 'GPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 3
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    c = bpy.data.cameras.new('c')
    c.type = 'ORTHO'
    c.ortho_scale = max(w, h) / h
    c.clip_end = 60
    o = bpy.data.objects.new('c', c)
    o.location = (w / h / 2, .5, 20)
    sc.collection.objects.link(o)
    sc.camera = o
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = world
    if sun:
        l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
        l.data.energy, l.data.angle = sun, angle
        l.rotation_euler = sun_turn
        sc.collection.objects.link(l)
