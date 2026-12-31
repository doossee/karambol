"""Ground materials: turf, forest floor, scree, sand, clay and rock, each a square that repeats.

What lies on the ground is scattered as real blades, needles, leaves and stones and photographed from above three times: colour, normal, height.
Every wild track gets a sheet of 2 x 2 materials: ground-<track>-c.webp (colour) and ground-<track>-n.webp (normal x, normal y, height).
"""
import math

import bpy
import numpy as np

from nature_kit import (TAU, Soup, blur, cells, fbm, hexa, linear, load_picture, mix, noise, normal_from, painted, save_picture, smooth, srgb,
                        strip_leaf, studio, unit)
from nature_leaves import HEART, NEEDLE, SMALL, bow, pick, tone

N = 1024
R = np.random.default_rng(7)
U = R.uniform
SHEETS = {
    'alps': ['turf', 'floor', 'scree', 'limestone'],
    'rio': ['lawn', 'litter', 'beach', 'granite'],
    'monument': ['redsand', 'clay', 'desert', 'sandstone'],
}
GRID = np.mgrid[0:N, 0:N].astype(float)
X, Y = (GRID[1] + .5) / N, (GRID[0] + .5) / N


def wrap(cx, cy=None):
    return (cx, cy or cx)


def fb(n, octaves=4, seed=0, ny=None):
    return fbm(X * n, Y * (ny or n), octaves=octaves, seed=seed, wrap=wrap(n, ny))


# --- stage: the soup is repeated around the square, so the picture has no seam
def shoot(tmp, soup, top):
    """colour (with soft shade), normal and height 0..1 of everything between z = 0 and z = top; one unit is the side of the square."""
    mat = painted('g', .95)
    o = soup.object('g', mat)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            if dx or dy:
                c = bpy.data.objects.new('g', o.data)
                c.location = (dx, dy, 0)
                bpy.context.scene.collection.objects.link(c)
    studio(N, N, 36, 1.0, 1.1, (-.5, .35, 0), 1.6)
    sc, layer = bpy.context.scene, bpy.context.view_layer
    sc.render.film_transparent = False
    out = []
    for what in ('colour', 'normal', 'height'):
        if what != 'colour':
            m = bpy.data.materials.new(what)
            m.use_nodes = True
            t = m.node_tree
            t.nodes.clear()
            g, e, end, k = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeVectorMath')
            k.operation = 'MULTIPLY_ADD'
            k.inputs[1].default_value = (.5, .5, .5) if what == 'normal' else (0, 0, 1 / top)
            k.inputs[2].default_value = (.5, .5, .5) if what == 'normal' else (0, 0, 0)
            t.links.new(g.outputs['Normal' if what == 'normal' else 'Position'], k.inputs[0])
            t.links.new(k.outputs[0], e.inputs[0])
            t.links.new(e.outputs[0], end.inputs[0])
            layer.material_override = m
            sc.cycles.samples = 8
            sc.view_settings.view_transform = 'Raw'
        sc.render.image_settings.color_depth = '16'
        sc.render.filepath = str(tmp / (what + '.png'))
        bpy.ops.render.render(write_still=True)
        out.append(load_picture(tmp / (what + '.png'))[..., :3])
    layer.material_override = None
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    return linear(out[0]), unit(out[1] * 2 - 1), out[2][..., 2]


def ball():
    """Icosahedron split twice: 162 points."""
    t = (1 + 5**.5) / 2
    P = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1),
        (-t, 0, 1)]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4),
        (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    P = [unit(np.array(p)) for p in P]
    for _ in range(2):
        mid, G = {}, []

        def half(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                P.append(unit(P[a] + P[b]))
                mid[k] = len(P) - 1
            return mid[k]
        for a, b, c in F:
            x, y, z = half(a, b), half(b, c), half(c, a)
            G += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        F = G
    return np.array(P), np.array(F)


BALL = ball()


def stones(s, n, small, big, colours, power=3., sink=.35, cuts=11, flat=.72, base=None, cover=None):
    """Broken stones: balls cut by random planes, most of them small."""
    V, F = BALL
    shapes = []
    for k in range(24):
        q = V * unit(U(.75, 1.25, 3)) * 1.7
        for _ in range(cuts):
            d = unit(R.normal(size=3))
            over = np.maximum(0, q @ d - U(.42, .80))
            q = q - over[:, None] * d
        shapes.append(q * [1, 1, flat])
    size = small + (big - small) * U(0, 1, n)**power
    at = U(0, 1, (n, 2))
    if cover is not None:
        i, j = (at[:, 1] * N).astype(int) % N, (at[:, 0] * N).astype(int) % N
        keep = U(0, 1, n) < cover[N - 1 - i, j]
        size, at, n = size[keep], at[keep], int(keep.sum())
    order = np.argsort(size)
    c = pick(colours, n, .22, .06)
    for k in range(24):
        m = order[k::24]
        a, b = U(0, TAU, len(m)), U(-.5, .5, len(m))
        q = shapes[k]
        P = q[None] * [1, 1, 1]
        ca, sa = np.cos(a)[:, None], np.sin(a)[:, None]
        x, y, z = P[..., 0] * ca - P[..., 1] * sa, P[..., 0] * sa + P[..., 1] * ca, P[..., 2] + P[..., 0] * b[:, None] * .4
        z0 = base[(N - 1 - (at[m, 1] * N).astype(int)) % N, (at[m, 0] * N).astype(int) % N] if base is not None else 0 * a
        W = np.stack([x * size[m, None] + at[m, 0:1], y * size[m, None] + at[m, 1:2],
            z * size[m, None] + (z0 + size[m] * (1 - sink) * .5)[:, None]], -1)
        s.add(W.reshape(-1, 3), (F[None] + np.arange(len(m))[:, None, None] * len(V)).reshape(-1, 3),
            np.repeat(c[m], len(V), 0) * np.tile(1 + (noise(V[:, 0] * 3 + k, V[:, 1] * 3, V[:, 2] * 3)[:, None] - .5) * .35, (len(m), 1)))


def plate(s, H, C, n=512):
    """The soil itself: a height picture and a colour picture as a mesh."""
    k = N // n
    h, c = H[::k, ::k], C[::k, ::k]
    h, c = np.pad(h, ((0, 1), (0, 1)), 'wrap'), np.pad(c, ((0, 1), (0, 1), (0, 0)), 'wrap')
    j, i = np.mgrid[0:n + 1, 0:n + 1]
    P = np.stack([i / n, 1 - j / n, h], -1).reshape(-1, 3)
    a = (j[:-1, :-1] * (n + 1) + i[:-1, :-1]).ravel()
    s.add(P, np.concatenate([np.stack([a, a + n + 1, a + n + 2], 1), np.stack([a, a + n + 2, a + 1], 1)]), c.reshape(-1, 3))


def lying(s, shape, n, size, colours, z=(0, .02), tilt=.35, width=1., cover=None, v=.25, power=1.):
    """Leaves, needles and twigs that have fallen."""
    at = np.concatenate([U(0, 1, (n, 2)), U(*z, (n, 1))], 1)
    if cover is not None:
        at = at[U(0, 1, n) < cover[(N - 1 - (at[:, 1] * N).astype(int)) % N, (at[:, 0] * N).astype(int) % N]]
        n = len(at)
    a = U(0, TAU, n)
    d = np.stack([np.cos(a), np.sin(a), U(-tilt, tilt, n)], 1)
    up = np.stack([U(-tilt, tilt, n), U(-tilt, tilt, n), np.ones(n)], 1)
    s.leaves(shape, at, d, up, size[0] + (size[1] - size[0]) * U(0, 1, n)**power, pick(colours, n, v), width)


BLADE = strip_leaf(lambda t: .040 * (1 - t**2) + .006, 3, .4, .55, 1.6)


# --- the materials; the side of the square in metres stands behind each name
def turf(tmp, fresh_=((.085, .150, .036), (.105, .172, .042), (.135, .185, .052), (.170, .185, .070)), dry=.16, n=42000):
    """3 m. Short alpine grass with clover, dead blades between."""
    s = Soup()
    patch = fb(4, 4, 3)
    soil = fb(24, 3, 9)
    plate(s, patch * .012, mix(hexa('#3a2f22'), hexa('#5a4a35'), soil[..., None]))
    lying(s, BLADE, int(n * .45), (.03, .07), ((.30, .25, .125), (.24, .20, .10), (.36, .30, .16)), (.002, .012), .25)
    c = np.clip(.25 + patch * 1.4, 0, 1)
    lying(s, BLADE, n, (.03, .075), fresh_, (.008, .028), .8, 1.2, c, .3)
    lying(s, BLADE, int(n * dry), (.03, .06), ((.34, .30, .15), (.27, .235, .12)), (.018, .034), .5, 1.)
    clover = smooth(.50, .62, fb(5, 3, 21))
    m = 5200
    at = U(0, 1, (m, 2))
    at = at[U(0, 1, m) < clover[(N - 1 - (at[:, 1] * N).astype(int)) % N, (at[:, 0] * N).astype(int) % N]]
    for k in range(3):
        a = np.repeat(U(0, TAU, len(at)), 1) + k * TAU / 3
        s.leaves(HEART, np.concatenate([at, U(.030, .040, (len(at), 1))], 1), np.stack([np.cos(a), np.sin(a), 0 * a - .1], 1), [0, 0, 1.],
            .010, tone([.070, .150, .045], len(at), .2))
    return shoot(tmp, s, .05)


def lawn(tmp):
    """3 m. Lush tropical ground cover."""
    return turf(tmp, ((.060, .135, .026), (.080, .160, .032), (.045, .110, .024), (.110, .175, .045)), .06, 46000)


def floor(tmp):
    """3 m. Needles, twigs, cones and moss under spruces."""
    s = Soup()
    lump = fb(5, 4, 31)
    plate(s, lump * .02, mix(hexa('#2c2118'), hexa('#4b3828'), fb(30, 3, 32)[..., None]))
    moss = smooth(.53, .66, fb(4, 4, 33))
    lying(s, NEEDLE, 52000, (.012, .022), ((.26, .145, .070), (.20, .110, .055), (.32, .200, .100), (.15, .085, .045)), (.006, .026), .3, 1.3)
    lying(s, NEEDLE, 60000, (.006, .013), ((.075, .130, .024), (.100, .160, .030), (.130, .180, .042)), (.020, .036), 1.2, 1.7, moss, .3)
    for _ in range(170):
        a = U(0, TAU)
        p = np.array([U(0, 1), U(0, 1), U(.024, .034)])
        s.tube(bow(p, [math.cos(a), math.sin(a), U(-.05, .05)], U(.03, .20), (U(-.2, .2), U(-.2, .2), 0)), U(.0012, .0035), .0008,
            np.array([.20, .165, .130]) * U(.6, 1.3), 5)
    lying(s, SMALL, 170, (.010, .020), ((.30, .17, .06), (.36, .24, .09), (.20, .11, .05)), (.028, .036), .3, 1.1)
    for _ in range(26):
        p, a = np.array([U(0, 1), U(0, 1), .034]), U(0, TAU)
        d = np.array([math.cos(a), math.sin(a), 0])
        for k in range(9):
            t = k / 8
            b = np.arange(7) / 7 * TAU + k
            o = np.stack([-d[1] * np.cos(b), d[0] * np.cos(b), np.sin(b)], 1)
            s.leaves(SMALL, p + d * (t - .5) * .036 + o * .003, o + d * .7, d, .011 * math.sin(math.pi * (.18 + .7 * t)),
                tone([.23, .125, .060], 7), 1.6)
    return shoot(tmp, s, .06)


def scree(tmp):
    """4 m. Broken limestone."""
    s = Soup()
    H = fb(5, 4, 41) * .03
    plate(s, H, mix(hexa('#6f675a'), hexa('#8f8778'), fb(40, 3, 42)[..., None]))
    grey = [hexa(c) for c in ('#a9a397', '#928c82', '#bdb6a7', '#7d7a74', '#a3947f')]
    stones(s, 15000, .0035, .011, grey, 1.2, base=H)
    stones(s, 2600, .010, .034, grey, 2.4, base=H)
    stones(s, 130, .030, .068, grey, 1.8, base=H)
    lying(s, BLADE, 1500, (.03, .06), ((.13, .17, .06), (.26, .22, .11)), (.02, .05), .8, 1.2, smooth(.55, .7, fb(4, 3, 45)))
    return shoot(tmp, s, .11)


def litter(tmp):
    """3 m. Big fallen leaves on red earth."""
    s = Soup()
    H = fb(5, 4, 51) * .025
    plate(s, H, mix(hexa('#4a2a1b'), hexa('#7a4a30'), fb(22, 4, 52)[..., None]))
    brown = ((.30, .170, .075), (.22, .115, .050), (.38, .245, .110), (.16, .085, .045), (.33, .265, .130))
    lying(s, SMALL, 5200, (.030, .062), brown, (.010, .040), .35, 1.5)
    lying(s, HEART, 900, (.045, .085), brown, (.028, .046), .30)
    lying(s, SMALL, 260, (.035, .065), ((.085, .150, .035), (.16, .19, .05)), (.042, .050), .25, 1.5)
    lying(s, BLADE, 5000, (.03, .07), ((.070, .140, .030), (.095, .165, .036)), (.02, .05), .9, 1.3, smooth(.52, .66, fb(4, 4, 53)))
    for _ in range(80):
        a = U(0, TAU)
        s.tube(bow([U(0, 1), U(0, 1), U(.030, .046)], [math.cos(a), math.sin(a), 0], U(.05, .25), (U(-.2, .2), 0, 0)), U(.0015, .0040), .001,
            np.array([.21, .155, .110]) * U(.6, 1.2), 5)
    return shoot(tmp, s, .07)


def beach(tmp):
    """4 m. Trodden sand with shells."""
    dents = np.zeros((N, N))
    for i in range(170):
        cx, cy, a = U(0, 1), U(0, 1), U(0, math.pi)
        dx, dy = (X - cx + .5) % 1 - .5, (Y - cy + .5) % 1 - .5
        u, v = dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a)
        q = np.sqrt((u / .036)**2 + (v / .016)**2)
        dents = np.where(q < 1.6, dents * smooth(.6, 1.6, q) - .010 * (1 - q**2) * np.exp(-q**2 * .6), dents)
    H = .035 + fb(6, 5, 61) * .020 + dents + fb(80, 2, 62) * .0022
    s = Soup()
    plate(s, H, mix(hexa('#c9b189'), hexa('#e2cfa9'), (fb(9, 4, 63) * .6 + fb(200, 1, 64) * .4)[..., None]), 1024)
    stones(s, 420, .0012, .0042, [hexa(c) for c in ('#efe6d2', '#b9a07c', '#8d7a62')], 2, base=H)
    return shoot(tmp, s, .07)


def redsand(tmp):
    """5 m. Wind ripples in red sand, a few pebbles in the hollows."""
    a = Y * 26 + (fb(3, 3, 71) - .5) * 6 + (fb(9, 2, 72) - .5) * 1.1
    w = a % 1
    rip = np.where(w < .72, smooth(0, .72, w), smooth(1, .72, w))
    calm = smooth(.42, .62, fb(3, 4, 73))
    H = .02 + fb(4, 4, 74) * .022 + rip * .0062 * (1 - calm * .85) + fb(110, 2, 75) * .0012
    C = mix(hexa('#a5532f'), hexa('#cf8154'), (fb(5, 4, 76) * .55 + rip * .28 * (1 - calm) + fb(220, 1, 77) * .25)[..., None])
    s = Soup()
    plate(s, H, C, 1024)
    stones(s, 5200, .0010, .0052, [hexa(c) for c in ('#8f4a30', '#b98264', '#5e3a2e', '#c9a183')], 3.2, base=H, cover=calm)
    return shoot(tmp, s, .06)


def clay(tmp):
    """4 m. Dried mud: plates with raised edges and dust in the cracks."""
    wx, wy = X * 9 + (fb(8, 3, 81) - .5) * 1.6, Y * 9 + (fb(8, 3, 82) - .5) * 1.6
    f1, f2, who = cells(wx, wy, 83, wrap(9))
    g1, g2, _ = cells(X * 27 + (fb(20, 2, 84) - .5) * 1.2, Y * 27 + (fb(20, 2, 85) - .5) * 1.2, 86, wrap(27))
    e, e2 = f2 - f1, g2 - g1
    crack = smooth(.015, .085, e)
    fine = smooth(.02, .09, e2) * .5 + .5
    curl = np.exp(-(e / .22)**2) * .006
    H = .012 + crack * (.018 + who * .006 + curl) + (fine - 1) * .006 * smooth(.35, .6, who) + fb(60, 3, 87) * .0022
    C = mix(hexa('#a86a48'), hexa('#cb9470'), (who * .5 + fb(6, 4, 88) * .5)[..., None]) * (.86 + .22 * fb(90, 2, 89))[..., None]
    C = mix(hexa('#5c3524'), C, (crack * (.6 + .4 * fine))[..., None])
    s = Soup()
    plate(s, H, C, 1024)
    stones(s, 1500, .0010, .0060, [hexa(c) for c in ('#8f4a30', '#b98264', '#5e3a2e')], 3.6, base=H)
    return shoot(tmp, s, .05)


def desert(tmp):
    """4 m. Desert pavement: varnished pebbles pressed into red earth."""
    s = Soup()
    H = .008 + fb(5, 4, 91) * .022
    plate(s, H, mix(hexa('#97502f'), hexa('#bf7a52'), (fb(8, 4, 92) * .6 + fb(150, 2, 93) * .4)[..., None]), 1024)
    dark = [hexa(c) for c in ('#7a4532', '#94603f', '#5b3a31', '#b08160', '#6d5a50', '#c39a78')]
    more = .25 + .75 * smooth(.38, .62, fb(4, 4, 94))
    stones(s, 15000, .0016, .0075, dark, 1.8, .55, base=H, cover=more)
    stones(s, 1300, .007, .022, dark, 2.6, .5, base=H, cover=more)
    stones(s, 26, .024, .046, dark, 1.6, .5, base=H)
    lying(s, BLADE, 900, (.03, .06), ((.42, .33, .18), (.33, .25, .13)), (.02, .04), .8, 1.1, smooth(.6, .7, fb(5, 3, 95)))
    return shoot(tmp, s, .08)


def sky_seen(H, metres):
    """Share of the sky that a point of a rock wall sees over the relief around it; what hangs above counts most."""
    seen, total = 0, 0
    for dx, dy, w in ((0, 1, 3.), (.7, .7, 2.), (-.7, .7, 2.), (1, 0, 1.), (-1, 0, 1.), (0, -1, .5)):
        top = np.zeros(H.shape)
        for k in (1, 2, 3, 5, 8, 12, 18, 27, 40):
            q = k * N / 1024
            i, j = int(round(dx * q)), int(round(dy * q))
            if i or j:
                top = np.maximum(top, (np.roll(H, (j, -i), (0, 1)) - H) / (math.hypot(i, j) * metres / N))
        seen, total = seen + w * (1 - top / np.sqrt(1 + top * top)), total + w
    return seen / total


def faced(H, C, metres):
    """A rock wall: colour with the shade of its own relief and paler worn edges; heights are metres."""
    h = (H - H.min()) / (H.max() - H.min())
    worn = np.clip((H - blur(H, max(2, N // 170), True)) / (metres * .003), -1, 1)
    shade = (.30 + .75 * sky_seen(H, metres)) * (1 + worn * .14)
    return C * shade[..., None], normal_from(H, metres), h


def chips(nx, ny, seed, lean=.9, hollow=.35, step=.35, warp=.10):
    """Broken faces that meet in sharp straight edges: the lowest of many tilted, slightly hollow planes.

    Returns heights in cells and a random number per face.
    """
    x = X * nx + (fb(nx * 3, 2, seed + 1, ny * 3) - .5) * warp * 2
    y = Y * ny + (fb(nx * 3, 2, seed + 2, ny * 3) - .5) * warp * 2
    i, j = np.floor(x), np.floor(y)
    H, who = np.full(X.shape, 99.), np.zeros(X.shape)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            a, b = i + di, j + dj
            r = [noise(np.mod(a, nx), np.mod(b, ny), k, seed) for k in range(5)]
            dx, dy = x - (a + .5 + (r[0] - .5) * .9), y - (b + .5 + (r[1] - .5) * .9)
            v = (r[4] - .5) * step + dx * (r[2] - .5) * lean + dy * (r[3] - .5) * lean + hollow * (dx * dx + dy * dy)
            who = np.where(v < H, r[4] * .6 + r[2] * .4, who)
            H = np.minimum(H, v)
    return H, who


def bands(edges, bend=0.):
    """Beds of uneven thickness, `edges` between 0 and 1 from the top down. Returns the number of the bed, the place in it 0..1 and its thickness."""
    y = np.mod(Y + bend, 1)
    e = np.concatenate([[edges[-1] - 1], edges, [edges[0] + 1]])
    k = np.searchsorted(e, y, 'right') - 1
    n = len(edges)
    return np.mod(k - 1, n), (y - e[k]) / (e[k + 1] - e[k]), e[k + 1] - e[k]


def limestone(tmp):
    """6 m. Pale rock broken along beds and joints, lichen and dark water streaks."""
    q = np.random.default_rng(5)
    bed, f, thick = bands(np.cumsum(q.dirichlet(np.full(8, 2.2))) - .01, (fb(2, 4, 101) - .5) * .14)
    out = q.uniform(0, 1, 8)[bed]
    step = smooth(.0, .012, f * thick) * smooth(0, .012, (1 - f) * thick)
    H1, w1 = chips(4, 5, 103, 1.5, .3, .6)
    H2, w2 = chips(11, 13, 113, 1.5, .4)
    H3, w3 = chips(29, 34, 123, 1.4, .4)
    H4, w4 = chips(71, 80, 133, 1.2, .4)
    H = H1 * .46 + H2 * .20 + H3 * .072 + H4 * .024 + out * .16 * step + fb(8, 5, 104) * .08
    c = w1 * .20 + w2 * .24 + w3 * .18 + w4 * .10 + fb(7, 5, 106) * .28
    C = mix(hexa('#8f8c84'), hexa('#d8d3c6'), np.clip(c, 0, 1)[..., None])
    C = mix(C, hexa('#c4a27b'), smooth(.55, .74, fb(4, 5, 107) * .6 + w2 * .4)[..., None] * .55)
    streak = smooth(.50, .72, fb(24, 4, 108, 3) * .8 + fb(60, 2, 109, 5) * .2) * smooth(.40, .62, fb(3, 3, 110))
    C = mix(C, hexa('#5b5954'), streak[..., None] * .60)
    C = mix(C, hexa('#8b906b'), (smooth(.58, .72, fb(16, 5, 111)) * smooth(.42, .6, fb(4, 3, 112)))[..., None] * .55)
    return faced(H, C, 6)


def granite(tmp):
    """9 m. Smooth dome rock with long dark streaks of algae and shallow scales."""
    q = np.random.default_rng(8)
    _, f, _ = bands(np.cumsum(q.dirichlet(np.full(4, 3.))) - .01, (fb(3, 5, 121) - .5) * .30)
    part = smooth(.42, .56, fb(4, 3, 120))
    lip = smooth(0, .09, f) * part + 1 - part
    H1, w1 = chips(5, 4, 141, .35, .15, .2)
    H = lip * .13 + H1 * .22 + fb(6, 5, 122) * .20 + fb(60, 3, 123) * .016
    C = mix(hexa('#7d756c'), hexa('#aca398'), np.clip(fb(5, 5, 124) * .55 + fb(140, 2, 125) * .35 + w1 * .2, 0, 1)[..., None])
    black = smooth(.47, .70, fb(17, 4, 126, 2) * .72 + fb(44, 3, 127, 3) * .28)
    C = mix(C, hexa('#3c3a37'), black[..., None] * .82)
    C = mix(C, hexa('#b79e86'), (smooth(.58, .70, fb(9, 3, 128, 2)) * (1 - black))[..., None] * .5)
    C = mix(C, hexa('#6f7f4a'), (smooth(.52, .66, fb(14, 4, 129)) * smooth(.12, .02, f) * part)[..., None] * .9)
    return faced(H, C, 9)


def sandstone(tmp):
    """8 m. Beds of all thicknesses, hard ones standing out, soft ones worn back, broken by joints, with dark varnish."""
    q = np.random.default_rng(12)
    n = 17
    bed, f, thick = bands(np.cumsum(q.dirichlet(np.full(n, 1.1))) - .004, (fb(2, 4, 131) - .5) * .06 + (fb(14, 3, 130) - .5) * .012)
    hard, tint = q.uniform(0, 1, n)[bed], q.uniform(0, 1, n)[bed]
    lines = noise(np.floor((Y + (fb(5, 3, 139) - .5) * .05) * 150), 0 * X, seed=132, wrap=wrap(150, 150))
    round_ = smooth(0, .018, f * thick) * smooth(0, .018, (1 - f) * thick)
    H1, w1 = chips(4, 4, 134, 1.2, .3, .6)
    H2, w2 = chips(10, 14, 144, 1.1, .35, .4)
    H3, _ = chips(33, 60, 154, 1., .3)
    H = hard * .26 * (.4 + .6 * round_) + H1 * .46 + H2 * .17 + H3 * .050 + lines * .022 * (1.2 - hard) + fb(90, 3, 136) * .010
    C = mix(hexa('#a34a2a'), hexa('#de9468'), np.clip(tint * .34 + w1 * .16 + w2 * .14 + lines * .12 + fb(6, 5, 138) * .26, 0, 1)[..., None])
    C = mix(C, hexa('#e8bf98'), smooth(.80, .95, tint)[..., None] * .35)
    dark = smooth(.50, .74, fb(20, 4, 140, 2) * .75 + fb(5, 3, 141) * .3)
    C = mix(C, hexa('#4b2a20'), dark[..., None] * .55)
    return faced(H, C, 8)


def make(tmp, out, only=()):
    """only: names of tracks or materials to make again; the rest is taken from the sheets as they are."""
    for track, names in SHEETS.items():
        todo = [n for n in names if not only or track in only or n in only]
        if not todo:
            continue
        files = [out / f'ground-{track}-{k}.webp' for k in 'cn']
        old = [load_picture(f)[..., :3].astype(float) if f.exists() else np.zeros((2 * N, 2 * N, 3)) for f in files]
        C, D = old
        for i, name in enumerate(names):
            if name not in todo:
                continue
            c, n, h = globals()[name](tmp)
            y, x = i // 2 * N, i % 2 * N
            C[y:y + N, x:x + N] = srgb(c)
            # heights fill the whole range, so that two materials can meet along their stones
            lo, hi = np.quantile(h, .01), np.quantile(h, .99)
            D[y:y + N, x:x + N] = np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip((h - lo) / (hi - lo), 0, 1)], -1)
            print('NATURE   ', track, name, 'mean', np.round(c.mean((0, 1)), 3), 'hex',
                '#' + ''.join('%02x' % int(v * 255) for v in srgb(c.mean((0, 1)))), flush=True)
        save_picture(files[0], C, 80)
        save_picture(files[1], D, 80)
