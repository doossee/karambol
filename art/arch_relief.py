"""Carvings of the great arch in Paris as one sheet of 1024 x 1024: normals and the shade in the hollows. Everything lies in the plane
z = 0 and is seen from above, 85.33 pixels to the metre. blender -b --factory-startup --python arch_relief.py -- OUT_FOLDER"""
import bpy, bmesh, math, random, sys
import numpy as np

OUT, PX, N = sys.argv[sys.argv.index('--') + 1], 1024 / 12, 1024
random.seed(12)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def unit(make, **how):
    bm = bmesh.new()
    make(bm, **how)
    out = np.array([v.co[:] for v in bm.verts]), np.array([[v.index for v in f.verts] for f in bm.faces])
    bm.free()
    return out


BALL, GLOBE = (unit(bmesh.ops.create_icosphere, subdivisions=n, radius=1) for n in (2, 5))


class Stone:
    """Round lumps that grow together: balls and strings of balls, melted by a voxel grid."""
    def __init__(self, px, py, grain=.016, flat=.62):
        self.points, self.faces, self.blocks, self.n = [], [], [], 0
        self.at, self.grain, self.flat = np.array((px / PX, 12 - py / PX, 0)), grain, flat

    def ball(self, x, y, r, z=0, sx=1, sy=1):
        points, faces = GLOBE if r > .28 else BALL
        self.points.append(points * (r * sx, r * sy, r * self.flat) + self.at + (x, y, z))
        self.faces.append(faces + self.n)
        self.n += len(points)

    def limb(self, *pts):
        """pts: (x, y, r[, z]) from joint to joint."""
        pts = [(*p, 0) if len(p) == 3 else p for p in pts]
        for p, q in zip(pts, pts[1:]):
            n = max(2, int(math.dist(p[:2], q[:2]) / (min(p[2], q[2]) * .36)))
            for i in range(n + 1):
                x, y, r, z = (a + (b - a) * i / n for a, b in zip(p, q))
                self.ball(x, y, r, z)

    def slab(self, x0, y0, x1, y1, h):
        self.blocks.append((np.array((x0, y0, -h)) + self.at, np.array((x1, y1, h)) + self.at))

    def done(self, smooth=5):
        me = bpy.data.meshes.new('stone')
        me.from_pydata(np.concatenate(self.points).tolist(), [], np.concatenate(self.faces).tolist())
        o = bpy.data.objects.new('stone', me)
        scene.collection.objects.link(o)
        r = o.modifiers.new('melt', 'REMESH')
        r.mode, r.voxel_size, r.use_smooth_shade = 'VOXEL', self.grain, True
        w = o.modifiers.new('wear', 'SMOOTH')
        w.iterations, w.factor = smooth, .5
        o.data.materials.append(STONE)
        for lo, hi in self.blocks:
            bpy.ops.mesh.primitive_cube_add(size=1, location=(lo + hi) / 2)
            q = bpy.context.object
            q.scale = hi - lo
            v = q.modifiers.new('edge', 'BEVEL')
            v.width, v.segments = .025, 3
            q.data.materials.append(STONE)
        print('stone', len(self.points), 'balls', flush=True)
        return o


def shader(name, dark):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    new = t.nodes.new
    out, glow, geo, noise, fine, bump, ao = (new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeEmission', 'ShaderNodeNewGeometry', 'ShaderNodeTexNoise', 'ShaderNodeTexNoise', 'ShaderNodeBump', 'ShaderNodeAmbientOcclusion'))
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = 7, 6
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = .35, .02
    ao.samples, ao.inputs['Distance'].default_value = 10, .24
    half = new('ShaderNodeVectorMath')
    half.operation = 'MULTIPLY_ADD'
    half.inputs[1].default_value = half.inputs[2].default_value = (.5, .5, .5)
    mul = new('ShaderNodeVectorMath')
    mul.operation = 'MULTIPLY'
    high = new('ShaderNodeMapRange')
    high.inputs['From Max'].default_value, high.inputs['To Min'].default_value, high.inputs['To Max'].default_value = .16, .70 * dark, dark
    part = new('ShaderNodeSeparateXYZ')
    t.links.new(geo.outputs['Position'], part.inputs[0])
    t.links.new(part.outputs['Z'], high.inputs['Value'])
    t.links.new(high.outputs['Result'], mul.inputs[1])
    pick = new('ShaderNodeMixRGB')
    pick.name = 'pick'
    t.links.new(geo.outputs['Position'], noise.inputs['Vector'])
    t.links.new(noise.outputs[0], bump.inputs['Height'])
    t.links.new(bump.outputs['Normal'], half.inputs[0])
    t.links.new(ao.outputs['Color'], mul.inputs[0])
    t.links.new(half.outputs[0], pick.inputs[1])
    t.links.new(mul.outputs[0], pick.inputs[2])
    t.links.new(pick.outputs[0], glow.inputs['Color'])
    t.links.new(glow.outputs[0], out.inputs['Surface'])
    return m


STONE, CUT = shader('stone', 1), shader('cut', .34)


def folds(s, x, y, w, l, n=5, wide=1.25, r=.045, sway=0):
    """Cloth that hangs from y down over l metres."""
    for i in range(n):
        k = i / (n - 1) - .5
        s.limb((x + k * w * .7, y, r * .9), (x + k * w + sway * .5, y - l * .55, r * (1 + .3 * (i % 2))), (x + k * w * wide + sway, y - l, r * (1.25 if i % 2 else .8)))


def figure(s, x, y, h, way=1, robe=.5, arm=None, other=None, lean=0, helmet=False, cloak=False):
    """Someone who walks towards way. y: ground, h: height. robe: length of the dress in parts of h. arm, other: where the hands are."""
    k = h / 1.7
    hip, chest, head = (x + lean * .4, y + .92 * k), (x + lean * .8, y + 1.32 * k), (x + lean + way * .03, y + 1.60 * k)
    step = .17 * k * way
    if robe < .52:
        s.limb((hip[0], hip[1], .095 * k), (x + step * .9, y + .50 * k, .072 * k, .04), (x + step * .8, y + .06 * k, .045 * k, .04), (x + step * 1.35, y + .035 * k, .035 * k, .04))
        s.limb((hip[0], hip[1], .095 * k), (x - step * .4, y + .50 * k, .072 * k), (x - step * 1.3, y + .08 * k, .045 * k), (x - step * .8, y + .035 * k, .035 * k))
    s.limb((hip[0], hip[1], .125 * k), (hip[0] * .5 + chest[0] * .5, y + 1.1 * k, .115 * k), (chest[0], chest[1], .145 * k, .02), (chest[0], y + 1.43 * k, .10 * k))
    folds(s, hip[0], y + 1.0 * k, .26 * k, min(robe * h, .97 * k), 5 if robe < .52 else 6, 1.5 if robe > .52 else 1.35, .042 * k, -way * .05 * k)
    s.limb((chest[0], y + 1.46 * k, .055 * k), (head[0], head[1] - .06 * k, .055 * k))
    s.ball(head[0], head[1], .095 * k, .03, 1, 1.18)
    s.ball(head[0] + way * .075 * k, head[1] - .01 * k, .032 * k, .03)
    if helmet:
        s.limb((head[0] - way * .13 * k, head[1] + .02 * k, .04 * k, .03), (head[0] - way * .05 * k, head[1] + .15 * k, .045 * k, .03), (head[0] + way * .08 * k, head[1] + .14 * k, .035 * k, .03))
    else:
        s.ball(head[0] - way * .08 * k, head[1] + .02 * k, .06 * k, .03)
    for hand, z in ((arm, .07), (other, -.02)):
        if hand:
            hx, hy = x + hand[0] * way * k, y + hand[1] * k
            sx, sy = chest[0] + way * .04 * k, y + 1.42 * k
            ex, ey = (sx + hx) / 2 + (hy - sy) * .16 * way, (sy + hy) / 2 - abs(hx - sx) * .25
            s.limb((sx, sy, .062 * k, z), (ex, ey, .05 * k, z), (hx, hy, .036 * k, z))
    if cloak:
        folds(s, chest[0] - way * .17 * k, y + 1.42 * k, .13 * k, .95 * k, 4, 1.8, .04 * k, -way * .16 * k)


def pole(s, x0, y0, x1, y1, r=.022, z=.06):
    s.limb((x0, y0, r, z), (x1, y1, r, z))


def shield(s, x, y, r, z=.06):
    for i in range(26):
        a = i / 26 * math.tau
        s.ball(x + math.cos(a) * r, y + math.sin(a) * r, r * .13, z + .05)
    s.ball(x, y, r * .95, z, 1, 1)
    s.ball(x, y, r * .26, z + r * .56)
    for i in range(8):
        a = i / 8 * math.tau
        s.limb((x + math.cos(a) * r * .3, y + math.sin(a) * r * .3, r * .06, z + r * .52), (x + math.cos(a) * r * .7, y + math.sin(a) * r * .7, r * .05, z + r * .40))


def horse(s, x, y, k, way=1, rear=0):
    w = way * k
    hind, fore = (x - .52 * w, y + (.98) * k), (x + .42 * w, y + (1.02 + rear) * k)
    s.limb((*hind, .25 * k), (x - .05 * w, y + (.98 + rear * .5) * k, .235 * k), (*fore, .24 * k, .02))
    s.limb((*fore, .20 * k), (x + .66 * w, y + (1.38 + rear) * k, .135 * k, .02), (x + .84 * w, y + (1.62 + rear) * k, .10 * k, .02))
    s.limb((x + .82 * w, y + (1.64 + rear) * k, .10 * k, .03), (x + 1.02 * w, y + (1.42 + rear) * k, .068 * k, .03), (x + 1.10 * w, y + (1.34 + rear) * k, .055 * k, .03))
    for q in (0, .05):
        s.limb((x + (.80 - q) * w, y + (1.74 + rear) * k, .035 * k), (x + (.79 - q) * w, y + (1.83 + rear) * k, .02 * k))
    for i in range(7):
        t = i / 6
        s.limb((x + (.74 - .36 * t) * w, y + (1.74 + rear - .50 * t) * k, .05 * k, .05), (x + (.62 - .36 * t) * w, y + (1.62 + rear - .52 * t) * k, .035 * k, .05))
    for (ax, ay), kx, ky, fx, fy, z in (((.44, .92 + rear), .72, .62 + rear * 1.3, .56, .32 + rear * 1.6, .06), ((.36, .90 + rear), .46, .46, .40, .04 + rear * .8, -.02), ((-.56, .86), -.42, .50, -.62, .04, .05), ((-.60, .86), -.72, .52, -.92, .06, -.03)):
        s.limb((x + ax * w, y + ay * k, .12 * k, z), (x + kx * w, y + ky * k, .062 * k, z), (x + fx * w, y + (fy + .06) * k, .042 * k, z), (x + (fx + .06) * w, y + fy * k, .045 * k, z))
    s.limb((x - .72 * w, y + 1.08 * k, .06 * k), (x - .92 * w, y + .92 * k, .07 * k), (x - .98 * w, y + .50 * k, .05 * k), (x - .92 * w, y + .36 * k, .02 * k))


def rider(s, x, y, k, way=1, rear=0):
    s.limb((x - .02 * way * k, y + (1.22 + rear * .5) * k, .10 * k, .06), (x + .16 * way * k, y + (.98 + rear * .5) * k, .075 * k, .14), (x + .06 * way * k, y + (.62 + rear * .5) * k, .045 * k, .14), (x + .16 * way * k, y + (.58 + rear * .5) * k, .035 * k, .14))
    figure(s, x - .04 * way * k, y + (.32 + rear * .5) * k, 1.5 * k, way, .34, (.42, 1.20), None, .03 * way, True, True)


def leaf(s, x, y, a, l, z=.02):
    s.limb((x, y, l * .10, z), (x + math.cos(a) * l * .45, y + math.sin(a) * l * .45, l * .20, z + l * .10), (x + math.cos(a) * l, y + math.sin(a) * l, l * .06, z))


def wreath(s, x, y, r, n=22, l=None, z=.03, gap=.18):
    l = l or r * .34
    n = max(6, int(n * .56))
    for side in (-1, 1):
        s.limb(*((x + math.cos(-math.pi / 2 + side * (gap + (math.pi - gap * 1.6) * i / 20)) * r, y + math.sin(-math.pi / 2 + side * (gap + (math.pi - gap * 1.6) * i / 20)) * r, r * .035, z) for i in range(21)))
        for i in range(n):
            a = -math.pi / 2 + side * (gap + (math.pi - gap * 1.6) * i / n)
            px, py, along = x + math.cos(a) * r, y + math.sin(a) * r, a + side * math.pi / 2
            for q, k in ((-.85, 1), (.80, 1), (0, .9)):
                leaf(s, px, py, along + q * side, l * k * 1.15, z + (.05 * r if q == 0 else 0))
    s.limb((x - r * .20, y - r * 1.02, r * .07, z + .05), (x + r * .20, y - r * 1.02, r * .07, z + .05))
    for d in (-1, 1):
        s.limb((x, y - r, r * .06, z + .05), (x + d * r * .32, y - r * 1.28, r * .055, z), (x + d * r * .26, y - r * 1.48, r * .04, z))


def garland(s, x0, x1, y, sag, thick):
    n = 34
    for i in range(n + 1):
        t = i / n
        r = thick * (.45 + .75 * math.sin(math.pi * t))
        px, py = x0 + (x1 - x0) * t, y - sag * math.sin(math.pi * t)
        for q in range(3):
            a = random.random() * math.tau
            s.ball(px + math.cos(a) * r * .5, py + math.sin(a) * r * .6, r * random.uniform(.36, .62), r * .35)
        if i % 2 == 0:
            leaf(s, px, py, -math.pi / 2 + random.uniform(-1.6, 1.6), r * 1.5, .01)


def rosette(s, x, y, r, n=8):
    for ring, (rad, l, z) in enumerate(((.42, .58, .02), (.22, .40, .08))):
        for i in range(n):
            a = (i + ring * .5) / n * math.tau
            s.limb((x + math.cos(a) * r * rad * .5, y + math.sin(a) * r * rad * .5, r * .12, z), (x + math.cos(a) * r * (rad + l * .5), y + math.sin(a) * r * (rad + l * .5), r * .17, z), (x + math.cos(a) * r * (rad + l * .95), y + math.sin(a) * r * (rad + l * .95), r * .07, z))
    s.ball(x, y, r * .19, .12)


def flag(s, x, y, w, h, a, z=.03):
    """A banner on a slanting staff, its cloth in folds."""
    c, d = math.cos(a), math.sin(a)
    s.limb((x, y, .035, z + .05), (x + c * h * 1.9, y + d * h * 1.9, .03, z + .05))
    leaf(s, x + c * h * 1.9, y + d * h * 1.9, a, .30, z + .05)
    side = 1 if c < 0 else -1
    for i in range(17):
        t = i / 16
        px, py = x + c * h * (.95 + .85 * t), y + d * h * (.95 + .85 * t)
        q = .055 * math.sin(i * 1.5)
        s.limb((px, py, .06, z), (px - side * w * .40, py - w * .16, .075, z + q), (px - side * w * (.74 + .10 * math.sin(i * .9)), py - w * .62, .07, z + q * 1.3), (px - side * w * (.80 + .08 * math.sin(i * .9)), py - w * .86, .05, z + q))


# --- two strips of a procession, 12 m each, both walk to the right
s = Stone(0, 170)
s.slab(0, 0, 12, .06, .05)
s.slab(0, 1.90, 12, 2.0, .06)
x = .35
figure(s, x, .06, 1.62, 1, .94, (.40, 1.15), (.30, .95))
figure(s, 1.02, .06, 1.66, 1, .40, (.34, 1.05), None, .02, True, True)
pole(s, 1.38, .10, 1.44, 1.86)
figure(s, 1.68, .06, 1.60, 1, .40, (.45, 1.48), (.35, 1.40), .04)
s.limb((2.10, 1.56, .022, .08), (2.46, 1.66, .03, .08), (2.56, 1.70, .06, .08))
horse(s, 3.35, .06, .93)
rider(s, 3.25, .06, .93)
pole(s, 3.40, .92, 4.20, 1.84)
figure(s, 4.86, .06, 1.64, 1, .42, (.36, 1.20), None, .02, True)
shield(s, 5.02, .98, .24, .10)
pole(s, 5.24, .10, 5.20, 1.88)
figure(s, 5.68, .06, 1.62, 1, .94, (.42, 1.52), (.32, 1.05))
wreath(s, 6.12, 1.60, .13, 9, .07)
figure(s, 6.34, .06, 1.12, 1, .50, (.30, 1.35), None)
figure(s, 6.92, .06, 1.66, 1, .40, (.30, 1.30), None, .02, False, True)
pole(s, 7.20, .08, 7.24, 1.90)
s.slab(7.08, 1.28, 7.44, 1.70, .10)
folds(s, 7.26, 1.32, .32, .22, 5, 1, .03)
horse(s, 8.55, .06, .93, 1, .10)
rider(s, 8.42, .06, .93, 1, .10)
figure(s, 9.98, .06, 1.62, 1, .94, (.40, 1.10), (.34, .90))
figure(s, 10.62, .06, 1.64, 1, .40, (.42, 1.46), (.34, 1.38), .03)
s.limb((11.02, 1.54, .022, .08), (11.36, 1.64, .03, .08), (11.46, 1.68, .06, .08))
figure(s, 11.62, .06, 1.60, 1, .42, (.10, 1.10), None, 0, True)
shield(s, 11.68, .95, .22, .10)
s.done()

s = Stone(0, 342)
s.slab(0, 0, 12, .06, .05)
s.slab(0, 1.90, 12, 2.0, .06)
for q in (-.55, 0):
    horse(s, 1.45 + q, .06 + (.05 if q else 0), .90, 1, .06 if q else 0)
# A chariot behind two horses.
shield(s, .22, .42, .34, .06)
s.limb((.0, .95, .10, .04), (.42, .92, .10, .04), (.50, 1.15, .05, .04))
figure(s, .22, .62, 1.18, 1, .60, (.55, 1.15), None, .03, True, True)
for i, (way, robe, arm, helm, cloak) in enumerate(((1, .94, (.36, 1.50), False, False), (1, .42, (.32, 1.05), True, True), (1, .94, (.40, 1.05), False, True), (1, .40, (.36, 1.30), True, False))):
    figure(s, 3.18 + i * .66, .06, 1.58 + .05 * (i % 3), way, robe, arm, (.28, .92) if i % 2 == 0 else None, .02, helm, cloak)
garland(s, 3.55, 4.60, 1.02, .26, .07)
pole(s, 4.18, .10, 4.10, 1.88)
pole(s, 5.52, .10, 5.60, 1.88)
s.limb((5.60, 1.80, .05, .08), (5.44, 1.72, .07, .08), (5.76, 1.72, .07, .08))
# An ox with a garland on its way to the feast, and the boy who leads it.
s.limb((6.10, 1.05, .28), (6.62, 1.02, .29), (7.02, 1.12, .27), (7.30, 1.24, .19), (7.50, 1.20, .13, .04), (7.62, 1.06, .09, .04))
for ax, fx in ((6.02, 5.94), (6.24, 6.30), (6.96, 6.90), (7.14, 7.26)):
    s.limb((ax, .86, .12), (ax + .02, .46, .06), (fx, .12, .05))
s.limb((7.42, 1.36, .035, .05), (7.50, 1.54, .03, .05), (7.40, 1.66, .02, .05))
s.limb((5.84, 1.16, .04), (5.74, .80, .035), (5.78, .52, .05))
garland(s, 6.62, 7.16, 1.30, .42, .06)
figure(s, 7.98, .06, 1.36, 1, .45, (-.20, .98), (.30, 1.10))
for i, (robe, arm, helm, cloak) in enumerate(((.40, (.30, 1.05), True, True), (.94, (.42, 1.46), False, False), (.42, (.34, 1.20), True, False), (.94, (.38, 1.02), False, True), (.40, (.44, 1.48), False, False), (.42, (.20, 1.05), True, True))):
    figure(s, 8.62 + i * .60, .06, 1.60 + .04 * (i % 3), 1, robe, arm, None, .02, helm, cloak)
shield(s, 8.80, .96, .23, .10)
shield(s, 10.02, .94, .23, .10)
wreath(s, 9.66, 1.58, .12, 9, .07)
pole(s, 10.24, .10, 10.36, 1.88)
s.limb((11.42, 1.54, .022, .08), (11.72, 1.64, .03, .08), (11.82, 1.68, .06, .08))
s.done()

# --- festoons between rosettes
s = Stone(0, 424)
for i in range(6):
    x0 = i * 2.0
    garland(s, x0 + .18, x0 + 1.82, .74, .46, .12)
    for q in (0, 2.0):
        if 0 <= x0 + q <= 12:
            rosette(s, x0 + q, .74, .15)
    for d in (.10, 1.90):
        s.limb((x0 + d, .66, .03), (x0 + d + (.05 if d < 1 else -.05), .34, .035), (x0 + d, .10, .025))
    rosette(s, x0 + 1.0, .66, .13)
s.done(3)

# --- trophy of arms, 4.69 x 4.69 m
s = Stone(0, 830, .024)
W = 400 / PX
for d in (-1, 1):
    flag(s, W / 2 + d * .25, 1.05, 1.0, 1.35, math.pi / 2 - d * .62)
    flag(s, W / 2 + d * .20, 1.20, .9, 1.55, math.pi / 2 - d * .27, .0)
    pole(s, W / 2 - d * 1.55, .45, W / 2 + d * 1.75, 3.25, .035, .02)
    leaf(s, W / 2 + d * 1.75, 3.25, math.pi / 2 - d * .86, .42, .04)
    shield(s, W / 2 + d * 1.18, 1.18, .60, .10)
    s.limb((W / 2 + d * 1.7, .34, .05, .1), (W / 2 + d * .9, .46, .06, .1), (W / 2 + d * .3, .32, .05, .1))
    for i in range(12):
        t = i / 11
        for q in (-.7, .7):
            leaf(s, W / 2 + d * (.35 + 1.35 * t), .40 + .28 * t * t, (0 if d > 0 else math.pi) + d * .3 + q, .30, .10)
# Breastplate with a kilt of straps, and a helmet with its crest above it.
c = W / 2
for i in range(15):
    t = i / 14
    s.ball(c, 1.75 + t * 1.15, .30 + .20 * math.sin(math.pi * (.15 + .62 * t)), .16, 1.12, .55)
for d in (-1, 1):
    s.ball(c + d * .20, 2.56, .27, .215, 1.05, .80)
    s.ball(c + d * .54, 2.82, .17, .16)
    for q in range(3):
        s.limb((c + d * (.06 + .02 * q), 2.26 - q * .16, .05, .40 - q * .02), (c + d * (.22 - .02 * q), 2.28 - q * .16, .06, .38 - q * .02))
for i in range(7):
    k = i / 6 - .5
    s.limb((c + k * .80, 1.72, .065, .20), (c + k * 1.0, 1.30, .075, .22), (c + k * 1.02, 1.18, .05, .22))
s.limb((c - .42, 1.74, .06, .28), (c + .42, 1.74, .06, .28))
s.ball(c, 3.42, .30, .20, .92, 1.12)
s.limb((c - .30, 3.30, .06, .30), (c, 3.40, .07, .40), (c + .30, 3.30, .06, .30))
s.limb((c - .24, 3.18, .09, .24), (c - .20, 3.0, .07, .22))
s.limb((c + .24, 3.18, .09, .24), (c + .20, 3.0, .07, .22))
for i in range(15):
    a = math.pi * (.06 + .88 * i / 14)
    s.limb((c + math.cos(a) * .30, 3.46 + math.sin(a) * .32, .06, .24), (c + math.cos(a) * .52, 3.46 + math.sin(a) * .62, .055, .22))
for x0, y0, x1, y1 in ((0, 0, W, .14), (0, W - .14, W, W), (0, 0, .14, W), (W - .14, 0, W, W)):
    s.slab(x0, y0, x1, y1, .16)
s.done()

# --- a wreath between crossed torches and palms, 3.70 x 2.20 m
s = Stone(0, 1024, .02)
W, H = 316 / PX, 188 / PX
wreath(s, W / 2, H / 2 + .12, .58, 20, .26, .06)
rosette(s, W / 2, H / 2 + .12, .30)
for d in (-1, 1):
    s.limb((W / 2 + d * .55, .30, .05, .02), (W / 2 + d * 1.35, 1.55, .075, .02))
    for q in (-.35, 0, .35):
        leaf(s, W / 2 + d * 1.36, 1.58, math.pi / 2 - d * .4 + q, .40, .03)
    for i in range(10):
        t = i / 9
        px, py = W / 2 + d * (.75 + .85 * t), .42 + .30 * t + .25 * t * t
        for q in (-1.0, .75):
            leaf(s, px, py, (0 if d > 0 else math.pi) + d * (.5 + q), .36 - .12 * t, .02)
for x0, y0, x1, y1 in ((0, 0, W, .10), (0, H - .10, W, H), (0, 0, .10, H), (W - .10, 0, W, H)):
    s.slab(x0, y0, x1, y1, .12)
s.done()

# --- two shields and a rosette; an ovolo of eggs and darts
s = Stone(408, 906, .018)
W, H = 198 / PX, 230 / PX
wreath(s, W / 2, H / 2 + .10, .84, 24, .28, .03)
shield(s, W / 2, H / 2 + .10, .52, .06)
s.done()
s = Stone(614, 906, .018)
cx, cy = W / 2, H / 2 + .02
rim = [(0, 1.0), (.40, .90), (.78, 1.0), (.80, .30), (.66, -.40), (.34, -.86), (0, -1.10)]
rim = [(cx + x, cy + y) for x, y in rim] + [(cx - x, cy + y) for x, y in rim[-2:0:-1]]
s.limb(*((x, y, .075, .12) for x, y in rim + rim[:1]))
for i in range(24):
    y = .88 - i / 23 * 1.78
    half = .76 if y > .3 else .76 - .72 * ((.3 - y) / 1.25) ** 1.7
    s.limb((cx - half, cy + y, .07, .03), (cx, cy + y, .09, .10), (cx + half, cy + y, .07, .03))
for i in range(5):
    a = math.pi / 2 + i / 5 * math.tau
    s.limb((cx, cy + .10, .12, .20), (cx + math.cos(a) * .46, cy + .10 + math.sin(a) * .46, .03, .16))
for d in (-1, 1):
    for i in range(9):
        t = i / 8
        leaf(s, cx + d * (.18 + .80 * math.sin(t * 1.5)), cy - 1.02 + 1.0 * t * t, math.pi / 2 - d * (1.1 - t * 1.3), .28, .02)
s.done()
s = Stone(820, 876, .018)
rosette(s, 100 / PX, 100 / PX, .98, 10)
s.done()
s = Stone(408, 966, .014)
for i in range(18):
    x0 = (i + .5) * 612 / PX / 18
    s.ball(x0, .30, .135, .02, .92, 1.75)
    for d in (-1, 1):
        s.limb((x0 + d * .15, .54, .022, .05), (x0 + d * .165, .30, .022, .05), (x0 + d * .06, .05, .022, .04))
    s.limb((x0 + .199, .52, .02, .03), (x0 + .199, .08, .028, .05))
s.done(2)

# --- the words
FONT = bpy.data.fonts.load('/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf')
for text, size, y in (('VIATORIBVS OMNIVM VIARVM', .56, 1.98), ('FELIX ITER ET LAETVS REDITVS', .50, 1.28), ('CIVITAS GRATA POSVIT', .50, .60)):
    cu = bpy.data.curves.new('word', 'FONT')
    cu.body, cu.font, cu.size, cu.align_x, cu.align_y = text, FONT, size, 'CENTER', 'CENTER'
    cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.space_character = .004, .026, 0, 1.06
    cu.offset = -.016
    cu.materials.append(CUT)
    o = bpy.data.objects.new('word', cu)
    o.location = ((408 + 306) / PX, 12 - 668 / PX + y, 0)
    scene.collection.objects.link(o)

bpy.ops.mesh.primitive_plane_add(size=14, location=(6, 6, 0))
bpy.context.object.data.materials.append(STONE)

cam = bpy.data.cameras.new('cam')
cam.type, cam.ortho_scale = 'ORTHO', 12
eye = bpy.data.objects.new('eye', cam)
eye.location = (6, 6, 8)
scene.collection.objects.link(eye)
scene.camera = eye
r = scene.render
r.engine, r.resolution_x, r.resolution_y, r.resolution_percentage = 'CYCLES', N, N, 100
scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.device = 16, False, 'CPU'
scene.view_settings.view_transform = 'Raw'
r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGB'
for name, shade in (('n', 0), ('c', 1)):
    for m in (STONE, CUT):
        m.node_tree.nodes['pick'].inputs[0].default_value = shade
    r.filepath = f'{OUT}/arch-{name}.png'
    bpy.ops.render.render(write_still=True)
sheet = bpy.data.images.load(f'{OUT}/arch-n.png')
sheet.colorspace_settings.name = 'Non-Color'
px = np.empty(N * N * 4, np.float32)
sheet.pixels.foreach_get(px)
px = px.reshape(N, N, 4)
px[N - 660:N - 450, 408:1024, :2] = 1 - px[N - 660:N - 450, 408:1024, :2]
sheet.pixels.foreach_set(px.ravel())
sheet.filepath_raw, sheet.file_format = f'{OUT}/arch-n.png', 'PNG'
sheet.save()
