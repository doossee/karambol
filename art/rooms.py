"""What is seen through the windows of the houses: writes public/models/rooms.webp and goods.webp.

    blender -b --factory-startup --python-exit-code 1 --python art/rooms.py -- [preview folder] [room ...]

rooms: 4 x 6 cells of 512 x 384. A picture is taken D metres before a room of W x H x D metres so that its open front
fills the frame and the back wall the middle half; the wall shader (client/facade.js) finds a point of the room by that rule.
goods: 4 x 4 cells of 512 x 256 with alpha, what stands right behind the glass of the first sixteen rooms.
In a room x runs right from its middle, y up, z away from the window.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
from forms import SC, at, ball, box, clear, colour, cyl, finish, flat, lathe, material, shoot, stack, world  # noqa: E402
from grain import png, srgb, webp  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
W, H, D = 4.3, 3.225, 4.5
GW, GH = 4.3, 2.15
rnd = np.random.default_rng(1)


def pick(l):
    return l[int(rnd.integers(0, len(l)))]


u = rnd.uniform
PEOPLE = {}


def person(name, x, z, turn=0, y=0, s=1.):
    if not PEOPLE:
        have = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(ROOT / 'public/models/street.glb'))
        skin = bpy.data.materials.new('skin')
        skin.use_nodes = True
        a = skin.node_tree.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Color'
        b = skin.node_tree.nodes['Principled BSDF']
        b.inputs['Roughness'].default_value = .8
        skin.node_tree.links.new(a.outputs[0], b.inputs['Base Color'])
        for o in set(bpy.data.objects) - have:
            if o.type == 'MESH':
                PEOPLE[o.name] = o.data
                o.data.materials.clear()
                o.data.materials.append(skin)
                o.data.use_fake_user = True
            bpy.data.objects.remove(o)
    o = bpy.data.objects.new('person', PEOPLE[name])
    # The figures face +y of the room file's forward axis; turn 0 looks at the window.
    o.matrix_world = flat @ stack[-1] @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(180 + turn), 4, 'Y') @ Matrix.Scale(s,
        4) @ flat.inverted()
    SC.collection.objects.link(o)


def lamp(x, y, z, w, d, watt, c='#ffe9cf', down=True):
    """Area light looking down, or at the back wall."""
    l = bpy.data.lights.new('l', 'AREA')
    l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', w, d, watt, colour(c)[:3]
    o = bpy.data.objects.new('l', l)
    turn = Matrix.Rotation(math.radians(90), 4, 'X') if down else Matrix.Rotation(math.radians(180), 4, 'Y')
    o.matrix_world = flat @ stack[-1] @ Matrix.Translation((x, y, z)) @ turn
    SC.collection.objects.link(o)


def spot(x, y, z, watt, c='#ffd9a8', r=.05):
    l = bpy.data.lights.new('p', 'POINT')
    l.energy, l.color, l.shadow_soft_size = watt, colour(c)[:3], r
    o = bpy.data.objects.new('p', l)
    o.matrix_world = flat @ stack[-1] @ Matrix.Translation((x, y, z))
    SC.collection.objects.link(o)


# --- pieces of furniture
def room(wall, back=None, floor='#8a7460', ceiling='#e9e4da', wood=True, kind=None):
    back = back or wall
    box(material(floor, .35, kind=kind or ('plank' if wood else None)), -W / 2, -.02, -.5, W / 2, 0, D)
    box(ceiling, -W / 2, H, 0, W / 2, H + .02, D)
    box(wall, -W / 2 - .02, 0, 0, -W / 2, H, D)
    box(wall, W / 2, 0, 0, W / 2 + .02, H, D)
    box(back, -W / 2, 0, D, W / 2, H, D + .02)
    box('#d8d2c6', -W / 2, 0, D - .02, W / 2, .1, D)


def panels(rows=2, cols=2, c='#f2f6ff', watt=42, glow=5):
    for i in range(cols):
        for j in range(rows):
            x, z = (i + .5) / cols * W - W / 2, .6 + (j + .5) / rows * (D - .8)
            box(c, x - .32, H - .03, z - .32, x + .32, H - .02, z + .32, glow=glow)
            lamp(x, H - .06, z, .6, .6, watt / 4, c)


def tracks(n=4, z=2.0, watt=26, c='#ffe3bd'):
    box('#1d1d1f', -W / 2 + .2, H - .12, z - .02, W / 2 - .2, H - .08, z + .02)
    for k in range(n):
        x = (k + .5) / n * (W - .6) - W / 2 + .3
        cyl('#1d1d1f', x, H - .34, z, .05, .22)
        ball(c, x, H - .35, z, .045, glow=22)
        spot(x, H - .45, z, watt, c)


def pendant(x, z, y=2.25, r=.16, shade='#22252a', c='#ffd49a', watt=26):
    cyl('#1a1a1a', x, y + .18, z, .008, H - y - .18)
    cyl(shade, x, y, z, r, .2, r * .3, n=20, rough=.4)
    ball(c, x, y - .01, z, r * .5, glow=26)
    spot(x, y - .12, z, watt, c, .06)


SOFT = ['#8f4a3c', '#c9a15a', '#39556b', '#d9d2c4', '#5b6b4c', '#2e3138', '#b5714a', '#7f8c93', '#e8e2d5', '#6b2f36', '#a9b7ae', '#4a3b32']
PACK = ['#c23b2c', '#e8e4da', '#2c5f9a', '#e0b13a', '#3f8a4f', '#f1efe8', '#d77a2f', '#6d3b7a', '#f4f1ea', '#94301f', '#87b7c9', '#22395c']
PILL = ['#f4f5f3', '#eef2f0', '#cfe3d8', '#9ccab0', '#e9edf2', '#b9d2e6', '#f0ece0', '#d9534a', '#f7f7f4', '#7fb8d6']


def packs(l, d, h, cols=PACK, lo=.06, hi=.2, fill=.92):
    x = 0
    while x < l - lo:
        w = min(u(lo, hi), l - x)
        if rnd.random() < fill:
            c, k, q = pick(cols), u(.5, .92) * h, int(rnd.integers(1, 3))
            for i in range(q):
                box(c, x + w * i / q + .003, 0, u(.02, .06), x + w * (i + 1) / q - .003, k, d - .03)
            box('#f2efe6', x + .012, k * .3, .018, x + w - .012, k * .62, .02) if rnd.random() < .4 else None
        x += w


def bottles(l, d, h, cols=('#2b4a2c', '#5a2c14', '#c9b98a', '#1c2a1f', '#8a1f1a', '#d9d5c8', '#7a4a1c')):
    x = .05
    while x < l - .04:
        r, k, c = u(.030, .042), u(.62, .9) * h, pick(cols)
        for z in (.08, .2):
            if z < d:
                cyl(c, x, 0, z, r, k * .66, n=9, rough=.12)
                cyl(c, x, k * .66, z, r * .95, k * .12, r * .4, n=9, rough=.12)
                cyl(c, x, k * .78, z, r * .4, k * .22, n=7, rough=.2)
        box(pick(('#efe9d8', '#d8c9a0', '#26221f')), x - r * .9, k * .2, .08 - r * 1.03, x + r * .9, k * .48, .08 - r * .9)
        x += r * 2 + u(.01, .05)


def books(l, d, h):
    x = 0
    while x < l - .03:
        if rnd.random() < .05:
            x += u(.05, .2)
            continue
        c = pick(SOFT + ['#dcd6c8', '#1f3e36', '#92322a', '#c8bfa8'])
        for _ in range(int(rnd.integers(1, 7))):
            w, k = u(.018, .046), u(.62, .93) * h
            if x + w > l:
                break
            box(c if rnd.random() < .5 else pick(SOFT), x, 0, .02 + u(0, .03), x + w - .002, k, d * .9)
            x += w


def folded(l, d, h):
    x = .02
    while x < l - .3:
        n, c = int(rnd.integers(2, max(3, int(h / .05)))), pick(SOFT)
        for k in range(n):
            if k * .045 + .045 > h * .92:
                break
            box(c if rnd.random() < .6 else pick(SOFT), x + u(0, .015), k * .045, .02, x + .28 - u(0, .015), k * .045 + .04, d - .02)
        x += .34


def loaves(l, d, h):
    x = .1
    while x < l - .08:
        c = pick(('#a8672c', '#c08038', '#8a4f20', '#cf9a52'))
        if rnd.random() < .35:
            for k in range(4):
                cyl(c, x + k * .035 - .05, .02, .12, .028, min(h * .95, .55), n=7, rough=.8)
        else:
            for z in (.1, .24):
                for y in range(int(rnd.integers(1, 3))):
                    ball(c, x, .055 + y * .09, z, .1, 1.05, .6, .7, rough=.8)
        x += u(.19, .25)


def cans(l, d, h, cols=PACK):
    x = .05
    while x < l - .04:
        c = pick(cols)
        for _ in range(int(rnd.integers(2, 6))):
            if x > l - .04:
                break
            for y in range(max(1, int(h * .85 / .12))):
                cyl(c, x, y * .12, .07, .038, .11, n=9, rough=.3)
            x += .085


def jars(l, d, h):
    x = .07
    while x < l - .06:
        c = pick(('#e8e2d5', '#b9c9c4', '#7f4a30', '#2f3b40', '#d8b98a'))
        cyl(c, x, 0, .12, .055, h * u(.4, .7), n=12, rough=.25)
        x += u(.13, .2)


def shelf(l, y0, y1, n, goods, d=.34, c='#7a5a3e', back=None, sides=True, glow=0, **k):
    """A rack from the current place to the right, l metres long, goods on n boards."""
    h = (y1 - y0) / n
    if back:
        box(back, 0, y0, d - .015, l, y1, d, glow=glow)
    for i in range(n + 1):
        box(c, 0, y0 + i * h - .025, 0, l, y0 + i * h, d, **k)
        if i < n:
            with at(0, y0 + i * h, 0):
                goods(l, d, h - .04)
    if sides:
        for x in (0, l):
            box(c, x - .015, y0 - .025, 0, x + .015, y1, d, **k)


def left(z0):
    """Frame of a rack on the left wall that starts z0 metres from the window; the same for the right wall."""
    return at(-W / 2 + .34, 0, z0, -90)


def right(z1):
    return at(W / 2 - .34, 0, z1, 90)


def counter(x0, x1, z, c='#6a4a32', top='#d9cdb8', h=1.0, d=.6, ribs=True, **k):
    box(c, x0, 0, z, x1, h, z + d, **k)
    box(top, x0 - .04, h, z - .05, x1 + .04, h + .05, z + d + .04, rough=.25)
    if ribs:
        n = max(2, round((x1 - x0) / .45))
        for i in range(n):
            a, b = x0 + (x1 - x0) * i / n + .04, x0 + (x1 - x0) * (i + 1) / n - .04
            box(tuple(material(c, .5)), a, .14, z - .018, b, h - .1, z)


def chair(x, z, turn=0, c='#5a3d28', seat=.46, **k):
    with at(x, 0, z, turn):
        for i in (-.19, .19):
            for j in (-.19, .19):
                box(c, i - .015, 0, j - .015, i + .015, seat if j < 0 else .9, j + .015, **k)
        box(c, -.21, seat, -.21, .21, seat + .04, .21, **k)
        box(c, -.2, .68, .18, .2, .9, .205, **k)


def table(x, z, r=.36, c='#7b5b40', cloth=None, h=.74, square=False):
    if cloth:
        cyl(cloth, x, h - .32, z, r * 1.08, .33, r, n=24, rough=.9)
        cyl(cloth, x, .06, z, r * .96, h - .36, r * 1.06, n=16, rough=.9)
    elif square:
        box(c, x - r, h, z - r, x + r, h + .035, z + r)
        box('#25221f', x - .03, 0, z - .03, x + .03, h, z + .03)
    else:
        cyl(c, x, h, z, r, .035, n=24)
        cyl('#25221f', x, 0, z, .03, h, n=8)
        cyl('#25221f', x, 0, z, .2, .02, n=16)


def sofa(x, z, turn=0, w=1.7, c='#6c7a72'):
    with at(x, 0, z, turn):
        box(c, -w / 2, .1, -.42, w / 2, .42, .42, rough=.9)
        box(c, -w / 2, .4, .2, w / 2, .82, .44, rough=.9)
        for s in (-1, 1):
            box(c, s * w / 2 - .09, .1, -.44, s * w / 2 + .09, .6, .44, rough=.9)
        for s in (-.25, .25):
            box('#c9b48c', s * w - .2, .44, .02, s * w + .2, .76, .16, tilt=.05, rough=.9)


def frame(x, y, w, h, art, edge='#2a2622', z=D, turn=0):
    box(edge, x - w / 2 - .03, y - h / 2 - .03, z - .04, x + w / 2 + .03, y + h / 2 + .03, z - .01)
    box(art[0], x - w / 2, y - h / 2, z - .05, x + w / 2, y + h / 2, z - .04)
    for k, c in enumerate(art[1:]):
        box(c, x - w / 2 + w * .12, y - h / 2 + h * (.12 + k * .26), z - .056, x + w / 2 - w * u(.12, .5), y - h / 2 + h * (.30 + k * .26),
            z - .05)


def plant(x, z, h=1.2, y=0, c='#3f6a3a', pot='#b9a48c', dense=26):
    cyl(pot, x, y, z, .11 + h * .05, .22 + h * .08, .13 + h * .07, n=14)
    for _ in range(dense):
        a, r, k = u(0, 6.28), u(.02, .22) * h, u(.35, 1)
        ball(c if rnd.random() < .7 else '#5d8a4a', x + math.cos(a) * r, y + .2 + h * k, z + math.sin(a) * r, .085 * h, u(.5, 1.6),
            u(.25, .6), u(.5, 1.6), n=1, rough=.7)


def clothes(l, y=1.62, lo=.75, hi=1.2):
    """Garments on a rail along x."""
    cyl('#b9b4aa', 0, y, 0, .014, l, axis='x', n=8, metal=1, rough=.25)
    x = .05
    while x < l - .04:
        c = pick(SOFT)
        for _ in range(int(rnd.integers(2, 7))):
            if x > l - .04:
                break
            k = u(lo, hi)
            box(c, x, y - .06 - k, -.21, x + .03, y - .08, .21, rough=.95)
            box(c, x, y - .12, -.13, x + .03, y - .03, .13, rough=.95)
            x += .05


def mannequin(x, z, dress, turn=0, skirt=None, y=0):
    """A tailor's form on an iron foot, in a jacket and skirt, or in one long coat without `skirt`."""
    k = dict(rough=.95)
    with at(x, y, z, turn):
        cyl('#26262a', 0, 0, 0, .15, .02, n=24, metal=1, rough=.4)
        cyl('#26262a', 0, 0, 0, .014, .9, n=10, metal=1, rough=.4)
        hem = .42 if not skirt else .84
        lathe(dress, [(hem, .235 if not skirt else .185, .19 if not skirt else .13), (.86 if not skirt else .9, .175, .125),
            (1.07, .135, .1), (1.2, .155, .12), (1.3, .175, .125), (1.39, .19, .105), (1.44, .15, .085), (1.47, .07, .065)],
            folds=.07 if not skirt else .015, **k)
        if skirt:
            lathe(skirt, [(.36, .25, .2), (.6, .2, .16), (.84, .165, .12), (.9, .15, .11)], folds=.13, **k)
        for s in (-1, 1):
            lathe(dress, [(-.56, .036, .04), (-.3, .044, .05), (-.05, .056, .062), (.02, .05, .055), (.05, .02, .03)],
                (s * .185, 1.375, s * .11), n=14, **k)
        lathe('#e6dcc8', [(1.45, .062, .06), (1.5, .052, .052), (1.56, .05, .05), (1.575, .03, .03)], **k)
        lathe(pick(SOFT), [(1.405, .115, .1), (1.44, .1, .092), (1.475, .078, .074), (1.485, .06, .058)], folds=.12, **k)


def bush(x, y, z, r, flowers=None, green='#3f6a3a', n=22):
    for _ in range(n):
        a, b, q = u(0, 6.28), u(0, 1.5), r * u(.4, 1)
        X, Y, Z = x + math.cos(a) * math.cos(b) * q, y + math.sin(b) * q, z + math.sin(a) * math.cos(b) * q
        ball(green if rnd.random() < .6 else '#6a934f', X, Y, Z, r * .28, 1, u(.4, .8), 1, n=1, rough=.8)
        if flowers:
            ball(pick(flowers), X * 1.0, Y + r * .22, Z - r * .15, r * .17, n=1, rough=.8)


ROSE = ['#d8465a', '#f2c1c9', '#f4efe2', '#e8a13a', '#b03a78', '#f6e27a', '#8a5bb0']


# --- shops
def bakery():
    room('#e3d3b6', '#c9a77a', '#b99c78', kind='check')
    with at(-1.95, 0, D - .4):
        shelf(3.9, .95, 2.45, 4, loaves, c='#7d5230', back='#a97a4c')
    box('#26231f', -1.8, 2.55, D - .06, 1.8, 3.05, D - .03)
    for i in range(3):
        for j in range(4):
            box('#e9e2cf', -1.65 + i * 1.2, 2.93 - j * .1, D - .07, -1.65 + i * 1.2 + u(.4, .9), 2.95 - j * .1, D - .06)
    counter(-1.75, 1.0, 2.45, '#8a5c38', '#efe4cc')
    for y in (1.08, 1.32):
        with at(-1.7, y, 2.5):
            loaves(2.6, .4, .2)
    box('#fff0cf', -1.72, 1.56, 2.5, .98, 1.575, 2.95, glow=2.5)
    person('stand3', -.4, 3.4, 10)
    person('stand1', 1.35, 1.75, 150)
    for x in (-1.2, -.2, .8):
        pendant(x, 2.3, 2.35, .17, '#b98a4e')
    lamp(0, H - .05, 3.6, 3, .4, 30)


def cafe():
    room('#41584c', '#dcd6c8', '#6e4e36')
    box(material('#e8e4da', .2, kind='tile'), -W / 2, .9, D - .02, W / 2, 2.4, D - .005)
    for y in (1.45, 1.95):
        with at(-1.7, 0, D - .32):
            shelf(3.3, y, y + .45, 1, pick([bottles, jars]), d=.28, c='#6b4a30', sides=False)
    counter(-1.8, 1.0, 3.0, '#33443b', '#3a2a20', 1.08)
    box('#c9ccce', -.9, 1.13, 3.1, -.1, 1.6, 3.5, metal=1, rough=.25)
    for k in range(3):
        cyl('#1c1c1c', -.75 + k * .25, 1.2, 3.05, .03, .16)
    with at(-1.7, 1.13, 3.05):
        jars(.7, .3, .3)
    for x in (.25, .55, .85):
        ball('#a8672c', x, 1.17, 3.2, .06)
    person('stand5', .4, 3.75, 0)
    for x, z in ((-1.3, 1.3), (1.2, 1.5)):
        table(x, z)
        cyl('#efeae0', x + .1, .775, z, .04, .05)
        chair(x - .55, z, -90)
        chair(x + .55, z, 90)
        person('sit1' if x < 0 else 'sit4', x + (.55 if x > 0 else -.55), z, 90 if x > 0 else -90)
    for x in (-1.4, -.4, .6, 1.5):
        pendant(x, 2.7, 2.2, .14, '#1d211f')
    frame(1.65, 1.9, .5, .7, ('#26231f', '#e9e2cf', '#d8a860'))


def fashion():
    room('#eee9e0', '#e4dccd', '#b89c7c')
    with left(.9):
        with at(.05, 0, .1):
            clothes(3.0)
    with right(3.9):
        with at(.05, 0, .1):
            clothes(3.0, lo=.6, hi=.95)
    with at(-1.35, 0, D - .4):
        shelf(2.7, .3, 2.3, 5, folded, c='#e9e0d0', back='#f4efe4')
    box('#c9b394', -.65, 0, 2.0, .65, .8, 2.8)
    with at(-.6, .8, 2.05):
        folded(1.25, .32, .3)
    with at(-.6, .8, 2.4):
        folded(1.25, .32, .24)
    mannequin(-1.05, 3.3, '#8f4a3c', 20, '#2e3138')
    person('stand4', 1.0, 2.9, 40)
    tracks(5, 1.9, 30)
    tracks(5, 3.4, 30)


def library():
    room('#7d5e42', '#6e5038', '#84613f')
    with at(-1.8, 0, D - .32):
        shelf(3.6, .1, 3.0, 8, books, d=.3, c='#5f4128', back='#3a281a')
    with left(.8):
        shelf(3.3, .1, 3.0, 8, books, d=.3, c='#5f4128', back='#3a281a')
    with right(4.1):
        shelf(3.3, .1, 3.0, 8, books, d=.3, c='#5f4128', back='#3a281a')
    box('#7a5534', -.7, 0, 1.8, .7, .78, 2.8)
    for i in range(5):
        for j in range(3):
            n = int(rnd.integers(2, 9))
            for k in range(n):
                box(pick(SOFT), -.66 + i * .27, .78 + k * .03, 1.85 + j * .3, -.66 + i * .27 + .2, .806 + k * .03, 2.1 + j * .3)
    person('stand0', 1.05, 3.4, 160)
    for x in (-.9, .9):
        pendant(x, 2.3, 2.4, .2, '#2e4038')
    lamp(0, H - .05, 3.3, 3, 1, 45, '#ffdfb4')


def pharmacy():
    room('#f2f4f1', '#e6efe9', '#cfd3d0', '#f6f8f6', kind='tile')
    with at(-1.95, 0, D - .32):
        shelf(3.9, .9, 2.5, 5, lambda l, d, h: packs(l, d, h, PILL, .04, .13), d=.28, c='#f4f6f4', back='#d7e6dd')
    with left(.8):
        shelf(3.2, .3, 2.4, 6, lambda l, d, h: packs(l, d, h, PILL, .04, .13), d=.28, c='#f4f6f4', back='#d7e6dd')
    with right(4.0):
        shelf(3.2, .3, 2.4, 6, lambda l, d, h: packs(l, d, h, PILL, .04, .13), d=.28, c='#f4f6f4', back='#d7e6dd')
    counter(-1.2, 1.2, 2.9, '#e9efeb', '#9fc4ae', 1.0, ribs=False)
    box('#2fae66', -.09, 2.58, D - .06, .09, 3.12, D - .03, glow=4)
    box('#2fae66', -.27, 2.76, D - .06, .27, 2.94, D - .03, glow=4)
    person('stand7', -.3, 3.6, 0)
    person('stand2', .7, 1.9, 170)
    panels(2, 3, '#f3f8ff', 60)


def phones():
    room('#e9eaeb', '#d9dcdf', '#bfb6a8', '#f4f5f6')
    box('#5f9fd8', -1.5, 1.1, D - .05, 1.5, 2.6, D - .02, glow=1.6)
    box('#cfe6f6', -1.2, 1.3, D - .06, .1, 1.5, D - .05, glow=2)
    ball('#f2f7fb', .7, 1.85, D - .04, .45, 1, 1, .05, glow=2)
    for x in (-1.1, 1.1):
        box('#c8a982', x - .5, .86, 1.3, x + .5, .92, 3.3)
        for s in (-.44, .44):
            for z in (1.4, 3.2):
                box('#e9e5de', x + s - .03, 0, z - .03, x + s + .03, .86, z + .03)
        for k in range(6):
            z = 1.5 + k * .33
            box('#17181b', x - .33, .92, z, x - .22, .98, z + .02, rough=.15)
            box('#9fd0f0', x - .32, .925, z - .004, x - .23, .975, z, glow=1.2)
            box('#17181b', x + .1, .92, z, x + .4, 1.12, z + .02, rough=.15)
            box('#e6f1fa', x + .11, .93, z - .004, x + .39, 1.11, z, glow=1.4)
    with left(1.0):
        shelf(3.0, 1.0, 2.2, 3, lambda l, d, h: packs(l, d, h, ['#f4f4f2', '#1b1c1f', '#d9dcdf', '#4a7fb0'], .1, .22, .7), d=.2,
            c='#f4f4f2')
    person('stand1', .1, 3.5, 20)
    person('stand6', 0, 1.9, 120)
    panels(3, 3, '#ffffff', 75)


def barber():
    room('#d9d3c7', '#39443f', '#a8a196', kind='check')
    for k in range(3):
        z = 1.2 + k * 1.1
        box('#f7ecd2', -W / 2 + .01, 1.0, z - .36, -W / 2 + .03, 2.2, z + .36, glow=.8)
        box('#aebabd', -W / 2 + .03, 1.05, z - .31, -W / 2 + .04, 2.15, z + .31, rough=.04, metal=1)
        box('#3c2a1e', -W / 2, .78, z - .45, -W / 2 + .35, .83, z + .45)
        with at(-W / 2 + .1, .83, z - .3, -90):
            pass
        for q in range(4):
            cyl(pick(('#c9a15a', '#efeae0', '#2f4a44')), -W / 2 + .12, .83, z - .3 + q * .16, .025, .16, n=8)
        cyl('#b9bcbe', -1.25, 0, z, .25, .04, n=20, metal=1, rough=.25)
        cyl('#b9bcbe', -1.25, 0, z, .05, .45, n=10, metal=1, rough=.25)
        box('#6b2620', -1.5, .45, z - .25, -1.0, .6, z + .25, rough=.3)
        box('#6b2620', -1.08, .6, z - .24, -.95, 1.15, z + .24, rough=.3)
    person('sit2', -1.3, 2.3, 90)
    person('stand5', -.62, 2.3, 90)
    sofa(1.55, 2.3, 90, 1.8, '#3a3a3c')
    frame(.5, 1.9, .8, 1.0, ('#e8e0d0', '#8f3a2c', '#26231f'))
    frame(-.8, 1.9, .8, 1.0, ('#26231f', '#d8c9a0', '#8f3a2c'))
    tracks(4, 2.0, 34, '#fff0da')
    tracks(3, 3.6, 26, '#fff0da')


def grocer():
    room('#e8ebe6', '#dfe5e0', '#c2c3bd', '#f1f3f0', kind='tile')
    with left(.7):
        shelf(3.6, .15, 2.3, 6, lambda l, d, h: pick([packs, cans])(l, d, h), c='#dfe2e0', back='#c8cdca')
    with right(4.3):
        shelf(3.6, .15, 2.3, 6, lambda l, d, h: pick([packs, cans])(l, d, h), c='#dfe2e0', back='#c8cdca')
    with at(-1.7, 0, D - .5):
        shelf(3.4, .3, 2.3, 5, lambda l, d, h: bottles(l, d, h, ('#c23b2c', '#e0b13a', '#3f8a4f', '#e8e4da', '#2c5f9a', '#7a4a1c')), d=.4,
            c='#eef3f4', back='#dff0f6', glow=1.6)
        for k in range(5):
            box('#2a2e30', k * .85 - .02, .2, -.03, k * .85 + .02, 2.4, 0)
    box('#2c6a4a', -1.75, 2.4, D - .55, 1.75, 2.75, D - .05)
    with at(-.4, 0, 1.7, 0):
        for s in (0, 1):
            with at(.8 if s else 0, 0, .8 if s else 0, 180 if s else 0):
                shelf(.8, .1, 1.35, 4, packs, d=.38, c='#dfe2e0')
    person('stand2', 1.05, 2.9, 70)
    person('stand0', -1.1, 3.3, 120)
    panels(3, 2, '#f2fbff', 95, 7)


def bar():
    room('#3b2a24', '#2a1d18', '#4b3426', '#2b2320')
    with at(-1.7, 0, D - .3):
        shelf(3.4, 1.15, 2.7, 4, bottles, d=.26, c='#3c2718', back='#f0a850', glow=1.5)
    counter(-1.9, 1.3, 2.9, '#4a2e1e', '#8a5a34', 1.1)
    for k in range(5):
        x = -1.6 + k * .68
        cyl('#1b1a19', x, 0, 2.45, .16, .02, n=16)
        cyl('#1b1a19', x, 0, 2.45, .02, .72, n=8)
        cyl('#7a2f26', x, .72, 2.45, .17, .07, n=16)
    person('stand5', -.3, 3.7, 0)
    person('sit4', -1.6, 2.42, 180, .26)
    person('sit0', .44, 2.42, 180, .26)
    for x in (-1.5, -.5, .5):
        pendant(x, 3.0, 2.15, .12, '#7a5a2c', '#ffc27a', 14)
    table(1.4, 1.3, .32)
    chair(1.4, .8, 0)
    person('sit3', 1.4, 1.85, 0)
    frame(1.65, 2.0, .6, .8, ('#8a3a2c', '#f0d8a0'))
    lamp(0, H - .05, 1.6, 3, 2, 12, '#ffbe7a')


def florist():
    room('#dfe3d6', '#b9c4ac', '#8d8f86', kind='tile')
    with at(-1.9, 0, D - .5):
        shelf(3.8, .2, 2.2, 3, lambda l, d,
            h: [bush(x, .16, .2, .2, ROSE if rnd.random() < .7 else None, n=16) or cyl(pick(('#b9a48c', '#7f8c8a', '#d9d2c4')), x, 0, .2,
            .1, .16, .12) for x in np.arange(.2, l - .1, .42)], d=.4, c='#7a6248')
    for s in (-1, 1):
        for k in range(5):
            z, y = 1.0 + k * .68, (k % 2) * .3
            box('#8a6d4e', s * 1.75 - .3, 0, z - .3, s * 1.75 + .3, .12 + y, z + .3)
            cyl(pick(('#8f9a9a', '#5b6b6b', '#c9c2b2')), s * 1.7, .12 + y, z, .13, .3, .17)
            bush(s * 1.7, .5 + y, z, .3, ROSE, n=26)
    plant(-.9, 3.4, 2.0)
    plant(1.0, 3.6, 1.6, dense=36)
    counter(-.5, .8, 2.9, '#e2ddd0', '#7a6248', .95)
    bush(.4, 1.1, 3.0, .24, ROSE)
    person('stand3', -.1, 3.6, 0)
    for x in (-1.1, 0, 1.1):
        pendant(x, 2.0, 2.45, .15, '#e6e2d6')
    lamp(0, H - .05, 2.4, 3, 3, 90, '#fff2dc')


def agency():
    room('#dcdad3', '#7f95a3', '#6f7478', wood=False)
    for x, z in ((-1.1, 2.0), (1.0, 2.9)):
        box('#d9cbb2', x - .75, .7, z - .35, x + .75, .75, z + .35)
        box('#eae7df', x - .75, 0, z - .33, x - .70, .7, z + .33)
        box('#eae7df', x + .70, 0, z - .33, x + .75, .7, z + .33)
        box('#1c1e21', x - .1, .95, z + .02, x + .42, 1.28, z + .05)
        box('#1c1e21', x + .14, .75, z + .03, x + .18, .97, z + .06)
        for q in range(3):
            box('#f6f4ee', x - .6 + q * .16, .755, z - .2, x - .48 + q * .16, .77 + q * .01, z + .02)
        chair(x - .2, z - .75, 180, '#2f3b46')
        person('sit' + str(int(x > 0) * 3), x + .1, z + .7, 0)
    for k, x in enumerate((-1.4, -.2, 1.0)):
        frame(x, 1.95, .9, 1.15, (pick(('#2f7fb0', '#e0a040', '#cf5f45')), '#f4efe2', '#24506b'))
    with left(2.6):
        shelf(1.7, .1, 2.0, 5, books, d=.28, c='#e6e2d8')
    plant(1.75, 1.3, 1.3)
    panels(2, 2, '#fbfaf4', 70)


def lobby():
    room('#cbb694', '#6b4a34', '#c9bfae', '#efe6d6', kind='check')
    counter(-1.6, .8, 3.2, '#4a3224', '#e9e2d4', 1.1)
    box('#ffd79a', -1.55, .1, 3.17, .75, .14, 3.2, glow=6)
    with at(-1.3, 0, D - .2):
        shelf(1.9, 1.4, 2.6, 5, lambda l, d, h: [box('#c9a24a' if rnd.random() < .6 else '#efe6cf', x, .02, .05, x + .05, .13, .08)
            for x in np.arange(.05, l - .05, .16)], d=.16, c='#8a6440', back='#4a3224')
    person('stand4', -.7, 3.85, 0)
    person('stand6', .3, 2.4, 170)
    for s in (-1, 1):
        sofa(s * 1.45, 1.7, -s * 90, 1.0, '#7a3b32')
    table(0, 1.35, .34, '#8a6440')
    bush(0, .95, 1.35, .22, ROSE, n=20)
    for s in (-1, 1):
        cyl('#c9a24a', s * 1.9, 0, 3.6, .03, 1.5, metal=1, rough=.3)
        cyl('#ffe6bd', s * 1.9, 1.45, 3.6, .2, .3, .13, n=20, glow=3.2)
        spot(s * 1.8, 1.6, 3.4, 24, '#ffd49a')
    cyl('#c9a24a', 0, H - .5, 2.2, .02, .5, metal=1, rough=.3)
    for k in range(10):
        a = k * .628
        ball('#ffe2b0', math.cos(a) * .42, H - .55, 2.2 + math.sin(a) * .42, .055, glow=14)
    spot(0, H - .7, 2.2, 85, '#ffdcae', .3)


def tailor():
    room('#cfc0a4', '#a98a64', '#7d5c3e')

    def rolls(l, d, h):
        x = .06
        while x < l - .05:
            c = pick(SOFT + ['#3a5a80', '#7b2d3b', '#c8a24c'])
            for y in range(max(1, int(h / .13))):
                cyl(c, x, .06 + y * .125, 0, .058, d, axis='z', n=10, rough=.95)
            x += .125
    with at(-1.9, 0, D - .42):
        shelf(3.8, .1, 2.8, 6, rolls, d=.38, c='#6e4c2e', back='#4a331f')
    with left(1.2):
        shelf(2.6, .8, 2.6, 4, folded, c='#6e4c2e', back='#4a331f')
    box('#8a6440', -.9, .82, 2.3, 1.1, .88, 3.1)
    for x in (-.8, 1.0):
        for z in (2.4, 3.0):
            box('#5a3d28', x - .035, 0, z - .035, x + .035, .82, z + .035)
    box('#17181a', .3, .88, 2.6, .75, .98, 2.75, rough=.2)
    box('#17181a', .3, .98, 2.6, .4, 1.15, 2.75, rough=.2)
    box('#17181a', .3, 1.1, 2.6, .72, 1.2, 2.75, rough=.2)
    box('#b8c4cf', -.75, .88, 2.45, .1, .9, 2.95)
    mannequin(1.5, 2.0, '#dcd2be', -20, '#5b4a3a')
    mannequin(1.65, 3.2, '#39556b', -30, '#2e3138')
    person('stand1', -.35, 3.4, 0)
    for x in (-.7, .5):
        pendant(x, 2.6, 2.1, .2, '#2f4a3c')
    lamp(0, H - .05, 2.2, 3, 2.5, 50, '#ffe2bb')


def restaurant():
    room('#8a3f34', '#d8c3a0', '#5e4230', '#e6d9c2')
    box('#4a2a20', -W / 2, 0, 1.0, -W / 2 + .5, .48, D, rough=.6)
    box('#5c342a', -W / 2, .48, 1.0, -W / 2 + .15, 1.1, D, rough=.6)
    with at(-.4, 0, D - .3):
        shelf(2.2, .9, 2.5, 5, lambda l, d, h: [cyl('#1f2f22', x, .07, 0, .045, .24, axis='z', n=8, rough=.15)
            for x in np.arange(.08, l, .13)], d=.26, c='#6b4a30', back='#3a281a')
    for x, z in ((-1.45, 1.5), (-1.45, 2.9), (.9, 1.6), (1.1, 3.1)):
        table(x, z, .42, cloth='#f1ece0')
        for q in range(2):
            cyl('#dfe8ea', x - .15 + q * .3, .745, z - .1, .03, .15, .035, n=10, rough=.05)
        cyl('#ffd08a', x, .745, z + .08, .025, .06, glow=12)
        chair(x + .68, z, 90)
        if x > 0:
            chair(x - .68, z, -90)
    person('sit4', -.8, 1.5, 90)
    person('sit2', 1.55, 1.6, 90)
    person('sit5', .25, 1.6, -90)
    person('stand0', .2, 3.7, 30)
    for z in (1.4, 2.6, 3.8):
        for s in (-1, 1):
            cyl('#ffe0ae', s * (W / 2 - .1), 1.75, z, .07, .2, .1, n=14, glow=7)
            spot(s * (W / 2 - .3), 1.9, z, 13, '#ffcb8a')
    pendant(.9, 1.6, 2.1, .2, '#c9a24a')
    pendant(-1.2, 2.2, 2.2, .2, '#c9a24a')


def laundry():
    room(material('#cfe0e3', .3, kind='tile'), material('#dbe7e8', .3, kind='tile'), '#aeb4b2', '#f3f6f6', kind='tile')
    for s, z0, n in ((-1, 1.0, 5), (1, 1.0, 5)):
        for k in range(n):
            z = z0 + k * .66
            for y in (0, .98):
                x = s * (W / 2 - .35)
                box('#eceeed', x - .33, y + .02, z - .31, x + .33, y + .96, z + .31, rough=.3)
                cyl('#aeb4b6', x - s * .33 - (.03 if s > 0 else 0), y + .48, z, .22, .03, axis='x', n=22, metal=1, rough=.25)
                cyl('#1b2226', x - s * .35 - (.03 if s > 0 else 0), y + .48, z, .17, .03, axis='x', n=22, rough=.06)
                box('#2c6f9a', x - s * .335, y + .82, z - .25, x - s * .34, y + .92, z + .1)
    for k in range(5):
        x = -1.35 + k * .67
        box('#e4e7e6', x - .32, .02, D - .65, x + .32, 1.0, D - .05, rough=.3)
        cyl('#1b2226', x, .5, D - .68, .19, .03, axis='z', n=22, rough=.06)
        box('#e4e7e6', x - .32, 1.02, D - .65, x + .32, 1.96, D - .05, rough=.3)
        cyl('#1b2226', x, 1.48, D - .68, .19, .03, axis='z', n=22, rough=.06)
    box('#c23b2c', -1.7, 2.3, D - .05, 1.7, 2.7, D - .03)
    box('#b98d58', -.35, .42, 1.5, .35, .47, 3.2)
    for z in (1.6, 3.1):
        box('#55595b', -.3, 0, z - .03, .3, .42, z + .03)
    person('sit3', 0, 2.4, 0)
    person('stand7', .75, 3.0, 200)
    panels(3, 2, '#effaff', 95, 7)


def empty():
    room('#d9d2c3', '#cfc5b2', '#9a9184', '#e3ddd0', wood=False)
    for _ in range(9):
        x, y = u(-1.9, 1.6), u(.4, 2.6)
        box(pick(('#bdb09a', '#e4ddcf', '#a89a84')), x, y, D - .005, x + u(.2, .9), y + u(.15, .7), D)
    for s in (-.22, .22):
        box('#b98d58', .9 + s - .02, 0, 3.2, .9 + s + .02, 2.5, 3.24, tilt=-s * .16)
    for k in range(8):
        box('#a67c4a', .72, .25 + k * .28, 3.2, 1.08, .28 + k * .28, 3.24)
    for x, z in ((-1.3, 2.4), (-1.0, 2.7), (-1.5, 2.9)):
        cyl(pick(('#e8e4da', '#8f9a9a')), x, 0, z, .14, .3, .15)
    box('#efece4', -1.0, 0, 3.2, .4, .75, 4.1, rough=.95)
    box('#c9a982', 1.5, 0, 1.8, 2.0, .45, 2.3)
    box('#b8966c', 1.45, .45, 1.85, 1.95, .8, 2.25)
    cyl('#1a1a1a', 0, 2.35, 2.4, .006, H - 2.35)
    ball('#ffe2b0', 0, 2.3, 2.4, .06, glow=40)
    spot(0, 2.2, 2.4, 60, '#ffdba6')


# --- rooms upstairs
def living():
    room('#d8c8ac', '#c9b592', '#8a6748')
    box('#a4584a', -1.2, .005, 1.4, 1.2, .012, 3.4, rough=.95)
    sofa(-.3, 3.6, 0, 2.0, '#7d8a80')
    table(0, 2.3, .4, h=.4)
    with right(4.0):
        shelf(1.5, .05, 2.3, 6, books, d=.28, c='#6a4a30')
    frame(-.8, 2.0, .7, .9, ('#e8dcc4', '#8f4a3c', '#39556b'))
    frame(.25, 2.0, .6, .8, ('#39556b', '#e8dcc4'))
    cyl('#2a2622', -1.7, 0, 3.7, .02, 1.55)
    cyl('#ffe3b4', -1.7, 1.5, 3.7, .22, .3, .15, n=20, glow=4)
    spot(-1.6, 1.65, 3.5, 40, '#ffca8c', .15)
    plant(1.6, 1.4, 1.2)
    lamp(0, H - .05, 2.4, 1, 1, 26, '#ffd7a4')
    person('sit1', .2, 3.5, 0)


def bedroom():
    room('#b7bfc0', '#a9977f', '#8d6e52')
    box('#5a4230', -1.0, 0, 2.6, 1.0, .35, D)
    box('#e9e4da', -.98, .35, 2.6, .98, .58, D, rough=.95)
    box('#6f8296', -1.02, .4, 2.55, 1.02, .62, 3.7, rough=.95)
    for x in (-.5, .5):
        ball('#f4f0e8', x, .7, 4.1, .3, 1, .4, .6, rough=.95)
    box('#5a4230', -1.1, .3, D - .1, 1.1, 1.25, D - .02)
    for s in (-1, 1):
        box('#6a4c34', s * 1.45 - .22, 0, 3.9, s * 1.45 + .22, .5, 4.35)
        cyl('#ffe0ae', s * 1.45, .75, 4.15, .14, .2, .1, n=18, glow=6)
        spot(s * 1.35, .95, 3.95, 24, '#ffc98c')
    frame(0, 2.0, 1.2, .7, ('#dfe3e0', '#7f95a3', '#c9a982'))
    with left(1.0):
        box('#7a5c40', 0, 0, -.25, 1.6, 2.3, .34)
        for k in range(3):
            box('#8a6b4c', .03 + k * .53, .05, -.27, .5 + k * .53, 2.25, -.25)


def kitchen():
    room('#e2dccb', '#cfc6b2', '#a89c88', kind='check')
    box('#dfe3dc', -1.9, 0, D - .6, 1.2, .88, D, rough=.4)
    box('#5a5650', -1.93, .88, D - .63, 1.23, .92, D, rough=.3)
    box(material('#bfd0cc', .2, kind='tile'), -1.9, .92, D - .02, 1.2, 1.5, D - .005)
    for k in range(4):
        box('#c8cfc4', -1.88 + k * .78, 1.5, D - .36, -1.88 + k * .78 + .74, 2.35, D)
        box('#c8cfc4', -1.88 + k * .78, .08, D - .62, -1.88 + k * .78 + .74, .82, D - .6)
        box('#6a6a66', -1.55 + k * .78, .74, D - .64, -1.35 + k * .78, .76, D - .62)
    box('#eef0ef', 1.35, 0, D - .65, 2.0, 1.95, D, rough=.3)
    with at(-1.7, .92, D - .4):
        jars(1.0, .2, .3)
    table(0, 2.2, .5)
    for a in (-90, 90):
        chair(math.copysign(.75, a), 2.2, a)
    person('stand3', -.6, 3.3, 200)
    pendant(0, 2.2, 1.95, .24, '#c9582f')
    lamp(0, H - .05, 3.2, 1.6, .6, 36, '#ffeccb')


def desks():
    room('#dfe1e0', '#cfd3d4', '#5f666b', '#eef0f0', wood=False)
    for j, z in enumerate((1.4, 2.5, 3.6)):
        for x in (-1.25, .0, 1.25):
            box('#e6e2da', x - .58, .7, z - .32, x + .58, .74, z + .32)
            box('#9aa0a3', x - .58, .74, z + .3, x + .58, 1.12, z + .33)
            box('#16181a', x - .27, .85, z + .1, x + .27, 1.2, z + .13)
            box('#a8cbe6', x - .25, .87, z + .095, x + .25, 1.18, z + .1, glow=.9 if rnd.random() < .6 else .01)
            box('#2a2f33', x - .22, .45, z - .72, x + .22, .5, z - .3)
            box('#2a2f33', x - .22, .5, z - .74, x + .22, 1.0, z - .69)
    person('sit3', 0, 1.75, 180)
    person('stand4', -.62, 2.9, 60)
    with left(3.0):
        shelf(1.4, .1, 1.9, 5, books, d=.3, c='#c9cccd')
    panels(3, 3, '#f4f8ff', 110, 8)


def meeting():
    room('#cdc9bf', '#8d6a4a', '#4a4f55', '#e9e9e6', wood=False)
    box('#6b4a32', -.7, .7, 1.4, .7, .75, 3.8, rough=.25)
    box('#2a2622', -.4, 0, 1.7, .4, .7, 3.5)
    for z in (1.6, 2.3, 3.0, 3.6):
        for s in (-1, 1):
            chair(s * .98, z, s * 90, '#22262a')
    box('#101214', -.9, 1.3, D - .06, .9, 2.35, D - .02)
    box('#7fa8c8', -.86, 1.34, D - .07, .86, 2.31, D - .06, glow=.9)
    person('sit0', .98, 2.3, 90)
    person('sit5', -.98, 3.0, -90)
    for z in (1.7, 3.1):
        box('#fff4e0', -.6, H - .5, z - .05, .6, H - .46, z + .05, glow=9)
        lamp(0, H - .55, z, 1.2, .1, 34, '#fff0d8')
    plant(-1.7, 3.9, 1.3)


def stairs():
    room('#d3d2c8', '#c5c4b8', '#8c8c86', '#dddcd4', kind='tile')
    for k in range(9):
        box('#a5a49c', -1.9 + k * .30, 0, 2.6, -1.6 + k * .30, .17 * (k + 1), 3.6)
    for k in range(10):
        cyl('#3a4a44', -1.75 + k * .30, .17 * (k + .6), 2.6, .012, .9, n=6)
    box('#5a3d28', .85, 1.53, 2.2, 2.15, 1.6, 4.3)
    box('#6d7f78', -W / 2, .0, D - .012, W / 2, 1.3, D - .006)
    box('#3c3f3d', 1.1, 1.6, D - .06, 1.85, 3.1, D - .02)
    box('#eef4ff', -.25, H - .08, 2.2, .25, H - .03, 3.4, glow=10)
    lamp(0, H - .12, 2.8, .5, 1.2, 60, '#f0f6ff')


def suite():
    room('#c8b9a4', '#5e4a3c', '#7b6552')
    box('#4a382c', -1.3, 0, D - .12, 1.3, 1.5, D - .02)
    box('#efeae0', -1.0, .1, 2.7, 1.0, .62, D - .1, rough=.95)
    box('#8a5a44', -1.02, .3, 2.7, 1.02, .64, 3.2, rough=.95)
    for x in (-.5, .5):
        ball('#f7f4ee', x, .78, 4.0, .3, 1, .5, .5, rough=.95)
    for s in (-1, 1):
        box('#3a2c22', s * 1.55 - .25, 0, 3.9, s * 1.55 + .25, .45, 4.4)
        cyl('#ffe6bd', s * 1.55, .8, 4.15, .16, .24, .16, n=20, glow=5)
        spot(s * 1.45, 1.0, 3.9, 30, '#ffce94')
    frame(0, 2.15, 1.5, .8, ('#2f3b46', '#c9a15a', '#8f4a3c'))
    sofa(1.55, 1.8, 90, 1.0, '#a08a6c')
    lamp(0, H - .05, 1.6, .8, .8, 20, '#ffdcae')


def television():
    room('#5f6670', '#525862', '#4a3d34', '#8a8f96')
    sofa(.1, 1.7, 180, 1.9, '#3a4048')
    box('#2a2622', -.9, 0, D - .45, .9, .5, D - .05)
    box('#0c0d0f', -.65, .6, D - .12, .65, 1.38, D - .06)
    box('#7fb0ff', -.62, .63, D - .13, .62, 1.35, D - .12, glow=9)
    box('#e8f2ff', -.4, .8, D - .14, .1, 1.2, D - .13, glow=12)
    spot(0, 1.0, D - .5, 34, '#8fbaff', .3)
    person('sit2', -.3, 1.6, 180)
    frame(1.4, 1.8, .6, .8, ('#8a8f96', '#525862'))


# --- behind the glass; here y starts at the sill of the shop window and z is a depth of .5 m
def tag(x, y, z=.0):
    box('#f7f4ea', x - .05, y, z - .01, x + .05, y + .06, z)


def g_bakery():
    for y, d in ((0, .0), (.42, .16), (.84, .3)):
        box('#9a6a40', -1.95, y - .03, d, 1.95, y, .5)
        with at(-1.9, y, d + .02):
            loaves(3.8, .3, .3)
        for k in range(6):
            tag(-1.6 + k * .62, y - .02, d)


def g_cafe():
    box('#6b4a30', -2.0, .42, .1, 2.0, .47, .45)
    for k, x in enumerate((-1.4, -.5, .55, 1.5)):
        cyl('#efeae0', x + .22, .47, .2, .04, .07)
        if k != 1:
            person('sit' + str(k + 1), x, .75, 0, -.42)


def g_fashion():
    box('#cdbb9c', -2.0, 0, .05, 2.0, .06, .5)
    for k, x in enumerate((-1.45, -.45, .6, 1.5)):
        mannequin(x, .28, SOFT[(k * 5 + 1) % len(SOFT)], (-15, 10, -8, 20)[k], SOFT[(k * 3 + 5) % len(SOFT)] if k != 2 else None, y=.06)
    for x in (-.95, .1, 1.05):
        box(pick(SOFT), x - .13, .06, .15, x + .13, .3, .3, rough=.4)
        cyl('#2a2622', x - .06, .3, .22, .008, .12)


def g_books():
    for y, d in ((0, 0), (.5, .22)):
        box('#5f4128', -1.95, y - .03, d, 1.95, y, .5)
        x = -1.85
        while x < 1.75:
            w, h, c = u(.17, .26), u(.26, .38), pick(SOFT + PACK)
            if rnd.random() < .3:
                for k in range(int(rnd.integers(3, 8))):
                    box(pick(SOFT), x, y + k * .032, d + .02, x + .24, y + .028 + k * .032, d + .2)
                w = .24
            else:
                box(c, x, y, d + .06, x + w, y + h, d + .09)
                box('#f2ecdc', x + w * .16, y + h * .62, d + .055, x + w * .84, y + h * .78, d + .06)
                box(pick(PACK), x + w * .24, y + h * .16, d + .055, x + w * .76, y + h * .5, d + .06)
            x += w + u(.03, .1)


def g_pharmacy():
    for k, x in enumerate((-1.5, .1, 1.55)):
        box('#f2f6f3', x - .42, .0, .3, x + .42, 1.5, .32)
        box(('#8fc7a6', '#7fb8d6', '#e6b6a6')[k], x - .38, .55, .29, x + .38, 1.42, .3)
        ball('#f6f8f6', x + .05, 1.0, .29, .22, 1, 1, .05)
        box('#3a7a5a', x - .3, .3, .29, x + .3, .36, .3)
        box('#9aa8a0', x - .3, .2, .29, x + .1, .24, .3)
    for x in (-.8, .85):
        cyl('#3f8a6a', x, 0, .2, .11, .42, n=16, rough=.1)
        cyl('#3f8a6a', x, .42, .2, .11, .1, .04, n=16, rough=.1)
        ball('#3f8a6a', x, .6, .2, .06)
    with at(-.45, 0, .1):
        packs(.9 - .6, .15, .3, PILL)


def g_phones():
    for k, x in enumerate((-1.35, .0, 1.35)):
        box('#101215', x - .55, .35, .3, x + .55, 1.95, .33)
        box(('#2a6fb8', '#e8eef4', '#c9582f')[k], x - .5, .4, .29, x + .5, 1.9, .3, glow=.35)
        box(('#dfeefa', '#1b1c1f', '#ffe9d6')[k], x - .17, .65, .28, x + .17, 1.4, .29, glow=.3)
        box('#16181b', x - .14, .72, .275, x + .14, 1.33, .28)
        box('#f4f4f2', x - .36, 1.58, .28, x + .36, 1.68, .29)
    for k in range(7):
        box('#e9ebec', -1.9 + k * .6, 0, .05, -1.6 + k * .6, .16, .25)
        box('#17181b', -1.8 + k * .6, .16, .12, -1.7 + k * .6, .33, .14)


def g_barber():
    for x in (-1.6, 1.6):
        cyl('#f4f1ea', x, .2, .2, .08, 1.0, n=18, rough=.15)
        for k in range(8):
            box('#b8332a' if k % 2 else '#2c4a8a', x - .083, .24 + k * .12, .115, x + .083, .29 + k * .12, .13, tilt=.5)
        cyl('#c9ccce', x, 1.2, .2, .1, .08, metal=1, rough=.2)
        cyl('#c9ccce', x, .12, .2, .1, .08, metal=1, rough=.2)
    for k in range(9):
        cyl(pick(('#26231f', '#c9a15a', '#efeae0', '#7f3a2c')), -.9 + k * .22, 0, .2, .045, u(.2, .32), n=12, rough=.2)
    plant(.95, .25, .9, dense=20)
    box('#26231f', -.65, .55, .35, .45, 1.55, .37)
    ball('#e9dfc8', -.1, 1.1, .35, .3, 1, 1.15, .04)
    box('#e9dfc8', -.45, .64, .345, .25, .7, .35)


def g_grocer():
    fruit = ['#d9782a', '#b8332a', '#d8b43a', '#6f9a3a', '#8a2f4a', '#e0c04a', '#4f7a34', '#c9582f']
    for k in range(7):
        x = -1.75 + k * .58
        box('#a87c4a', x - .27, 0, .02, x + .27, .22, .44)
        c = fruit[k]
        for i in range(6):
            for j in range(4):
                ball(c, x - .22 + i * .088, .23 + j * .045 + u(0, .02), .07 + j * .09, .048, n=1, rough=.4)
        tag(x, .14, .01)
    with at(-1.9, .8, .3):
        cans(3.8, .2, .5)
    box('#c8cdca', -1.95, .76, .28, 1.95, .8, .5)


def g_bar():
    box('#3c2718', -1.95, .0, .1, 1.95, .05, .5)
    with at(-1.9, .05, .2):
        bottles(3.8, .1, .42)
    for x in (-1.2, .2, 1.4):
        ball('#ffb765', x, .75, .25, .09, 1, 1.3, 1, glow=3)
    box('#6a1f1c', -2.1, .0, .46, 2.1, 1.0, .48, rough=.95)


def g_flowers():
    for k in range(9):
        x, d = -1.85 + k * .46, .15 + (k % 2) * .2
        h = .28 + (k % 3) * .16
        cyl(pick(('#8f9a9a', '#5b6b6b', '#c9c2b2', '#7a6248')), x, 0, d, .12, h, .15, n=16)
        bush(x, h + .1, d, .3, ROSE, n=30)
    plant(-1.0, .4, 1.6, dense=30)
    plant(1.15, .4, 1.5, dense=30)


def g_agency():
    for k, x in enumerate((-1.45, -.35, .8, 1.7)):
        w = .42 if k < 3 else .28
        box('#f4f1e8', x - w, .55, .3, x + w, 1.75, .32)
        c = ('#3f8fc0', '#e0a040', '#4f9a6a', '#cf5f45')[k]
        box(c, x - w + .05, .95, .29, x + w - .05, 1.7, .3)
        ball('#f6e9c0', x + w * .3, 1.45, .29, .1, 1, 1, .05)
        box('#24506b', x - w + .05, .95, .285, x + w - .05, 1.15, .29)
        box('#2a2622', x - w + .08, .74, .29, x + w * .4, .82, .3)
        box('#8a8a86', x - w + .08, .64, .29, x + w * .7, .67, .3)
    plant(.25, .2, .7, dense=20)


def g_lobby():
    for s in (-1, 1):
        for k in range(9):
            cyl('#a8876a', s * (2.05 - k * .07), 0, .3 + (k % 2) * .03, .045, 2.15, n=8, rough=.95)
    plant(-.95, .3, 1.3, dense=30, pot='#d9d2c4')
    plant(1.0, .3, 1.3, dense=30, pot='#d9d2c4')
    sofa(0, .6, 180, 1.0, '#8a6a4a')


def g_tailor():
    for k, x in enumerate((-1.5, .1, 1.5)):
        mannequin(x, .25, ('#2e3138', '#b9a98c', '#5b3a34')[k], (10, 0, -12)[k], ('#2e3138', None, '#3a2a28')[k])
    for x in (-.75, .85):
        for k in range(5):
            cyl(pick(SOFT), x - .25 + (k % 3) * .13 + (k // 3) * .06, .07 + (k // 3) * .11, .1, .06, .35, axis='z', n=12, rough=.95)


def g_restaurant():
    cyl('#c9a24a', -2.1, 1.0, .08, .014, 4.2, axis='x', n=8, metal=1, rough=.25)
    for k in range(64):
        x = -2.08 + k * .066
        cyl('#efe8d8', x, .0, .1 + (k % 2) * .02, .036, 1.0, n=7, rough=.95)


def g_laundry():
    box('#2c6f9a', -2.1, .0, .1, 2.1, .16, .12)
    for k in range(5):
        ball('#cfe6f0', -1.5 + k * .75, .55 + (k % 2) * .4, .1, .13 + (k % 3) * .05, 1, 1, .05)
    for x in (-1.2, 1.1):
        box('#d9d2c4', x - .22, .16, .2, x + .22, .5, .45)
        ball('#e8e4da', x, .55, .32, .2, 1, .6, .8, rough=.95)


def g_empty():
    for k in range(6):
        x = -2.1 + k * .72
        box(pick(('#d8d0bd', '#cbc3b2', '#c8b99a', '#e0d9c8')), x, u(-.0, .1), .1, x + u(.62, .8), u(1.7, 2.15), .102, tilt=u(-.03, .03),
            rough=.95)
    box('#b8332a', -.55, .95, .08, .55, 1.4, .09)
    box('#f4efe2', -.45, 1.17, .07, .45, 1.29, .08)
    box('#f4efe2', -.3, 1.03, .07, .3, 1.09, .08)


ROOMS = [bakery, cafe, fashion, library, pharmacy, phones, barber, grocer, bar, florist, agency, lobby, tailor, restaurant, laundry, empty,
    living, bedroom, kitchen, desks, meeting, stairs, suite, television]
GOODS = [g_bakery, g_cafe, g_fashion, g_books, g_pharmacy, g_phones, g_barber, g_grocer, g_bar, g_flowers, g_agency, g_lobby, g_tailor,
    g_restaurant, g_laundry, g_empty]
# Mean brightness of the picture, linear.
LIGHT = dict(bar=.085, television=.06, lobby=.15, restaurant=.14, bedroom=.13, suite=.13, living=.15, library=.15)


def camera(ortho):
    c = bpy.data.cameras.new('c')
    o = bpy.data.objects.new('c', c)
    SC.collection.objects.link(o)
    o.rotation_euler = (math.radians(90), 0, 0)
    if ortho:
        c.type, c.ortho_scale = 'ORTHO', GW
        o.location = (0, -4, GH / 2)
    else:
        c.angle = 2 * math.atan(W / 2 / D)
        o.location = (0, -D, H / 2)
    c.clip_start = .1
    SC.camera = o


folder = Path(ARGS[0]) if ARGS else None
only = ARGS[1:]
CW, CH = 512, 384
sheet = np.zeros((CH * 6, CW * 4, 3), np.float32)
for i, f in enumerate(ROOMS):
    if only and f.__name__ not in only:
        continue
    rnd = np.random.default_rng(200 + i)
    u = rnd.uniform
    world.node_tree.nodes['Background'].inputs[0].default_value = (.75, .85, 1, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .18
    f()
    lamp(0, 1.6, -.3, 4, 2.6, 26, '#dfe8f4', down=False)
    finish()
    camera(False)
    a = shoot(CW, CH, False)[..., :3]
    clear()
    m = float((a @ np.array([.2126, .7152, .0722])).mean())
    a = a * LIGHT.get(f.__name__, .2) / m
    # Bright lamps roll off instead of clipping, so their colour stays.
    a = np.where(a > .7, .7 + .3 * (1 - np.exp(-(a - .7) / .6)), a)
    sheet[i // 4 * CH:(i // 4 + 1) * CH, i % 4 * CW:(i % 4 + 1) * CW] = a
    print('ROOM', f.__name__, round(m, 3), flush=True)
goods = np.zeros((256 * 4, 512 * 4, 4), np.float32)
for i, f in enumerate(GOODS):
    if only and f.__name__ not in only:
        continue
    rnd = np.random.default_rng(300 + i)
    u = rnd.uniform
    world.node_tree.nodes['Background'].inputs[1].default_value = .55
    f()
    lamp(0, 2.4, -.6, 4, .6, 60, '#fff3e0')
    lamp(0, 1.4, -2.5, 4, 3, 90, '#f4f6ff', down=False)
    finish()
    camera(True)
    a = shoot(512, 256, True)
    clear()
    al = a[..., 3:]
    c = a[..., :3] / np.maximum(al, .05)
    goods[i // 4 * 256:(i // 4 + 1) * 256, i % 4 * 512:(i % 4 + 1) * 512] = np.concatenate([np.clip(c, 0, 1), al], -1)
    print('GOODS', f.__name__, round(float(al.mean()), 2), flush=True)
if not only:
    webp(ROOT / 'public/models/rooms.webp', srgb(sheet), 82)
    webp(ROOT / 'public/models/goods.webp', np.dstack([srgb(goods[..., :3]), goods[..., 3]]), 82)
if folder:
    png(folder / 'rooms.png', srgb(sheet))
    k = goods[..., 3:]
    png(folder / 'goods.png', srgb(goods[..., :3] * k + .12 * (1 - k)))
