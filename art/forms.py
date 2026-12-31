"""Small modelling kit for the scripts that take pictures of things: shapes are collected per material and rendered by Cycles.

x runs right, y up, z away from the camera; units are metres.
"""
import math
from contextlib import contextmanager
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

from grain import lin

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module='cycles')
SC = bpy.context.scene
flat = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # to Blender axes
stack = [Matrix.Identity(4)]
parts = {}
mats = {}
world = SC.world = bpy.data.worlds.new('w')
world.use_nodes = True


@contextmanager
def at(x=0, y=0, z=0, turn=0, size=1):
    """Moves what is built inside; turn in degrees around the upright axis."""
    stack.append(stack[-1] @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Y') @ Matrix.Scale(size, 4))
    yield
    stack.pop()


def colour(c):
    return [float(v) for v in lin(c)] + [1] if isinstance(c, str) else [*c, 1]


def material(c, rough=.55, metal=0., glow=0., kind=None):
    key = (c, rough, metal, glow, kind)
    if key in mats:
        return key
    m = mats[key] = bpy.data.materials.new(str(len(mats)))
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = colour(c)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if glow:
        b.inputs['Emission Color'].default_value = colour(c)
        b.inputs['Emission Strength'].default_value = glow
    if kind:
        co = t.nodes.new('ShaderNodeTexCoord')
        mp = t.nodes.new('ShaderNodeMapping')
        t.links.new(co.outputs['Object'], mp.inputs[0])
        dark = [v * .62 for v in colour(c)[:3]] + [1]
        if kind == 'wood':
            mp.inputs['Scale'].default_value = (9, 1.2, 9)
            n = t.nodes.new('ShaderNodeTexNoise')
            n.inputs['Scale'].default_value = 2.2
            n.inputs['Detail'].default_value = 6
        elif kind == 'check':
            n = t.nodes.new('ShaderNodeTexChecker')
            n.inputs['Scale'].default_value = 2.5
        else:
            n = t.nodes.new('ShaderNodeTexBrick')
            n.offset = 0 if kind == 'tile' else .5
            n.inputs['Scale'].default_value = 1
            n.inputs['Brick Width'].default_value = .15 if kind == 'tile' else 1.6
            n.inputs['Row Height'].default_value = .15 if kind == 'tile' else .14
            n.inputs['Mortar Size'].default_value = .004
            n.inputs['Color1'].default_value = colour(c)
            n.inputs['Color2'].default_value = [v * .86 for v in colour(c)[:3]] + [1]
            n.inputs['Mortar'].default_value = [v * .45 for v in colour(c)[:3]] + [1]
            if kind == 'tile':
                mp.inputs['Rotation'].default_value = (math.radians(90), 0, 0)
        t.links.new(mp.outputs[0], n.inputs['Vector'])
        if kind in ('wood', 'check'):
            r = t.nodes.new('ShaderNodeValToRGB')
            r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = (.36, .66) if kind == 'wood' else (.49, .51)
            r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = dark, colour(c)
            t.links.new(n.outputs[0], r.inputs[0])
            t.links.new(r.outputs[0], b.inputs['Base Color'])
        else:
            t.links.new(n.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Specular IOR Level'].default_value = .35
    return key


def mesh(key):
    return parts.setdefault(key, bmesh.new())


def shape(c, make, m, **k):
    key = c if isinstance(c, tuple) else material(c, **k)
    bm = mesh(key)
    make(bm, matrix=flat @ stack[-1] @ m)


def box(c, x0, y0, z0, x1, y1, z1, tilt=0, **k):
    size = Matrix.Diagonal((max(abs(x1 - x0), 1e-3), max(abs(y1 - y0), 1e-3), max(abs(z1 - z0), 1e-3), 1))
    m = Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ Matrix.Rotation(tilt, 4, 'Z') @ size
    shape(c, lambda bm, matrix: bmesh.ops.create_cube(bm, size=1, matrix=matrix), m, **k)


def cyl(c, x, y, z, r, h, r2=None, axis='y', n=14, **k):
    turn = {'y': Matrix.Rotation(-math.pi / 2, 4, 'X'), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'z': Matrix.Identity(4)}[axis]
    m = Matrix.Translation((x, y, z)) @ turn @ Matrix.Translation((0, 0, h / 2))
    shape(c, lambda bm, matrix: bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h,
        matrix=matrix), m, **k)


def ball(c, x, y, z, r, sx=1, sy=1, sz=1, n=2, **k):
    m = Matrix.Translation((x, y, z)) @ Matrix.Diagonal((sx, sy, sz, 1))
    shape(c, lambda bm, matrix: bmesh.ops.create_icosphere(bm, subdivisions=n, radius=r, matrix=matrix), m, **k)


def lathe(c, rings, lean=(0, 0, 0), n=30, folds=0., **k):
    """Smooth body of oval rings (height, half width, half depth) from the bottom up; folds grow towards the lowest ring."""
    def make(bm, matrix):
        rows = []
        for y, rx, rz in rings:
            w = folds * (1 - (y - rings[0][0]) / (rings[-1][0] - rings[0][0])) ** 1.5
            at_ = [1 + w * (math.sin(j * 6.283 / n * 7) * .6 + math.sin(j * 6.283 / n * 4 + 1) * .4) for j in range(n)]
            rows.append([bm.verts.new(matrix @ Vector((math.cos(j * 6.283 / n) * rx * at_[j], y, math.sin(j * 6.283 / n) * rz * at_[j])))
                for j in range(n)])
        for p, q in zip(rows, rows[1:]):
            for j in range(n):
                bm.faces.new((p[j], p[(j + 1) % n], q[(j + 1) % n], q[j])).smooth = True
        bm.faces.new(rows[-1])
    x, y, tilt = lean
    shape(c, make, Matrix.Translation((x, y, 0)) @ Matrix.Rotation(tilt, 4, 'Z'), **k)


def finish():
    for key, bm in parts.items():
        me = bpy.data.meshes.new('m')
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mats[key])
        SC.collection.objects.link(bpy.data.objects.new('m', me))
    parts.clear()


def clear():
    for o in list(bpy.data.objects):
        d = o.data
        bpy.data.objects.remove(o)
        if d and not d.users:
            {'MESH': bpy.data.meshes, 'LIGHT': bpy.data.lights, 'CAMERA': bpy.data.cameras}[d.id_type].remove(d) if hasattr(d,
                'id_type') else None


def shoot(w, h, clear_film, samples=96, smooth=True):
    """Picture of the scene as linear RGBA, row 0 at the top."""
    SC.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'METAL'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'METAL'
    SC.cycles.device = 'GPU'
    SC.cycles.samples = samples
    SC.cycles.use_denoising = smooth
    SC.cycles.max_bounces = 5
    SC.cycles.sample_clamp_indirect = 4
    SC.render.film_transparent = clear_film
    SC.render.resolution_x, SC.render.resolution_y, SC.render.resolution_percentage = w, h, 100
    SC.view_settings.view_transform = 'Standard'
    s = SC.render.image_settings
    s.file_format, s.color_mode, s.color_depth = 'OPEN_EXR', 'RGBA', '32'
    f = Path(bpy.app.tempdir) / 'shot.exr'
    SC.render.filepath = str(f)
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(str(f))
    im.colorspace_settings.name = 'Non-Color'
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1]
