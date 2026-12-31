"""Ordinary vehicles of the streets for art/street.py: own designs, no makes.

A body is a wall that runs around the car in level lines, closed by a lid (bonnet, deck); the cabin is a second wall with a roof.
The edges of windows, lamps and wheel arches are edges of the net itself, so every level of detail is drawn from the same lines
and stays clean. Only the half with x >= 0 is worked out, the other one is its mirror image. Left of the car is +x.
"""
import math

import bmesh
import bpy
import numpy as np

import street_kit as kit
from street_kit import look

# Pieces the game shows or moves on their own (client/traffic.js): bit part - 1 of the flags of a copy.
SIGN, RACK, DOOR, SHUT, OPEN = 1, 2, 3, 4, 5
PAINT, PAINT2, BLACK, SEAL, GLASS, PANE = look('paint'), look('paint2'), look('satin', '#16181a'), look('satin', '#0c0d0e'), look('glass', '#0d1412'), look('pane', '#0b0f11')
GAP, HOLE, CHROME, STEEL = look('matte', '#050506'), look('matte', '#08090a'), look('chrome', '#c9cdd0'), look('steel', '#8b9094')
TRIM, SEAT, CLOTH = look('matte', '#1a1b1d'), look('matte', '#2a2b2e'), look('matte', '#3d3a36')


class Plan:
    """The outline seen from above, from the middle of the front along the left side to the middle of the rear."""

    def __init__(self, pts):
        self.P = np.array(kit.curve(pts, 24))
        d = np.gradient(self.P, axis=0)
        d /= np.linalg.norm(d, axis=1)[:, None]
        self.N = np.stack([-d[:, 1], d[:, 0]], 1)
        self.N[0], self.N[-1] = (0, 1), (0, -1)
        self.i = np.arange(len(self.P), dtype=float)
        self.wide = int(self.P[:, 0].argmax())

    def z(self, z):
        return float(np.interp(-z, -self.P[:, 1], self.i))

    def x(self, x, rear=False):
        w = self.wide
        return float(np.interp(-x, -self.P[w:, 0], self.i[w:])) if rear else float(np.interp(x, self.P[:w, 0], self.i[:w]))

    def at(self, i):
        f = lambda a: np.array([np.interp(i, self.i, a[:, 0]), np.interp(i, self.i, a[:, 1])])
        return f(self.P), f(self.N)


def spl(pts):
    p = sorted(pts)
    return lambda v: kit.spline(p, v)


# How far the wall stands back from its widest place, by the share of its height.
FRONT = [(0, .10), (.12, .035), (.25, .010), (.45, 0), (.60, .012), (.68, .042), (.90, .095), (1, .135)]
SIDE = [(0, .045), (.10, .018), (.25, .006), (.45, 0), (.66, .004), (.72, .015), (.88, .030), (1, .050)]
REAR = [(0, .08), (.12, .02), (.30, 0), (.44, .008), (.52, .034), (.80, .046), (1, .070)]


def surface(rows, paint, mirror=True, flip=False, merge=1e-4):
    """A skin through rows of points; paint(row, column) names the look of a face, None leaves a hole."""
    r, c = len(rows), len(rows[0])
    v = [tuple(p) for row in rows for p in row]
    f, slots, names = [], [], []
    for i in range(r - 1):
        for j in range(c - 1):
            m = paint(i, j)
            if m is None:
                continue
            q = (i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j)
            f.append(q[::-1] if flip else q)
            if m not in names:
                names.append(m)
            slots.append(names.index(m))
    if mirror:
        n = len(v)
        v += [(-p[0], p[1], p[2]) for p in v]
        f += [tuple(n + k for k in q[::-1]) for q in f]
        slots += slots
    me = bpy.data.meshes.new('skin')
    me.from_pydata([kit.B(p) for p in v], [], f)
    for m in names:
        me.materials.append(kit.material(m))
    me.polygons.foreach_set('material_index', slots)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge)
    bmesh.ops.dissolve_degenerate(bm, dist=merge, edges=bm.edges)
    loose = [q for q in bm.verts if not q.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.to_mesh(me)
    bm.free()
    return kit.put(me, 'skin')


def ribbon(path, normals, w, m, mirror=True, lift=.0025):
    """A thin dark line on a skin: a gap between two panels."""
    P, N = np.array(path, float), np.array(normals, float)
    d = np.gradient(P, axis=0)
    s = np.cross(d, N)
    s /= np.maximum(np.linalg.norm(s, axis=1), 1e-6)[:, None]
    a, b = P + N * lift - s * w / 2, P + N * lift + s * w / 2
    return surface([a, b], lambda i, j: m, mirror)


def both(o):
    """An object and its mirror image."""
    q = kit.put(o.data.copy())
    return [o, kit.move(q, s=(-1, 1, 1))]


class Body:
    """All lines of one car; see CARS for what they mean."""

    def __init__(self, D, lod=0):
        self.D, self.lod = D, lod
        self.plan = Plan(D['plan'])
        self.shoulder, self.mid = spl(D['shoulder']), spl(D['mid'])
        self.zf, self.zr = D['plan'][0][1], D['plan'][-1][1]
        self.r = D.get('round', .04)
        self.f, self.s, self.b = spl(D.get('front', FRONT)), spl(D.get('side', SIDE)), spl(D.get('rear', REAR))
        self.corner = [self.plan.x(D['corner'][0]), self.plan.x(D['corner'][1], True)]
        self.R = D['tyre'] + D.get('gap', .048)

    def weight(self, n):
        a = max(0, n[1]) ** 1.6
        b = max(0, -n[1]) ** 1.6
        return a, b, 1 - max(a, b)

    def top(self, i):
        """Height of the edge between the wall and the lid."""
        (x, z), n = self.plan.at(i)
        if self.corner[0] <= i <= self.corner[1]:
            return self.shoulder(z)
        end = self.corner[0] if i < self.corner[0] else self.corner[1]
        (xc, zc), _ = self.plan.at(end)
        a = min(1, abs(x) / xc)
        return self.shoulder(zc) + (self.mid(self.zf if i < end else self.zr) - self.shoulder(zc)) * (1 - a ** 2.4)

    def level(self, i, k):
        """Height of level line k (a float walks between two of them)."""
        _, n = self.plan.at(i)
        w = self.weight(n)
        L = self.D['levels']
        t = self.top(i) - self.r
        g = lambda l: float(np.interp(k, range(len(l) + 1), [*l, t]))
        a, b, c = g(L[0]), g(L[2]), g(L[1])
        q = w[0] + w[1] + w[2]
        return min((a * w[0] + b * w[1] + c * w[2]) / q, t)

    def wall(self, i, y):
        """The point of the wall at a height, and which way it faces."""
        def p(i, y):
            q, n = self.plan.at(i)
            w = self.weight(n)
            lo, hi = self.level(i, 0), self.top(i)
            h = (y - lo) / max(hi - lo, .01)
            o = (self.f(h) * w[0] + self.b(h) * w[1] + self.s(h) * w[2]) / (w[0] + w[1] + w[2])
            for za in self.D['axles']:  # the wheel arches stand out a little
                e = math.hypot(q[1] - za, y - self.D['tyre']) - self.R
                if 0 <= e < .09 and abs(n[0]) > .7:
                    o -= .011 * (1 - e / .09) ** 2
            return np.array([q[0] - n[0] * o, y, q[1] - n[1] * o])
        a = p(i, y)
        du, dv = p(i + .4, y) - p(i - .4, y), p(i, y + .01) - p(i, y - .01)
        n = np.cross(dv, du)
        n = n / max(np.linalg.norm(n), 1e-9)
        return a, n if n[0] >= 0 or abs(n[2]) > .5 else -n

    def arch(self, z):
        """Lower end of the wall above a wheel, or None."""
        for za in self.D['axles']:
            d = abs(z - za)
            if d <= self.R + 1e-6:
                return self.D['tyre'] + math.sqrt(max(0, self.R ** 2 - d * d))
        return None

    def stations(self):
        D, l = self.D, self.lod
        step = {0: 10, 1: 6, 2: 2}[l]
        front = [self.plan.x(x) for x in D['front_x'][l]] + [self.corner[0]]
        rear = [self.corner[1]] + [self.plan.x(x, True) for x in D['rear_x'][l][::-1]]
        side = []
        for za in D['axles']:
            side += [za + self.R + .004, za - self.R - .004] + [za + self.R * math.cos(a / step * math.pi) for a in range(step + 1)]
        side += D['side_z'][l]
        z0, z1 = (self.plan.at(c)[0][1] for c in self.corner)
        side = sorted({round(z, 4) for z in side if z1 + .02 < z < z0 - .02}, reverse=True)
        side = [self.plan.z(z) for z in side]
        self.nf = len(front) - 1
        assert len(rear) == len(front), (len(front), len(rear))
        self.st = front + side + rear
        return self.st

    def build(self, paint, lid):
        """The wall and the lid. paint(level, station index, (x, y, z)) and lid(x, z) name the looks."""
        st = self.stations()
        n = len(self.D['levels'][0])
        ks = {0: [0, 1, 2, 3, 3.5, 4, 4.5, 5, 5.5, n], 1: list(range(n + 1)), 2: [0, 3, 4, 5, n]}[self.lod]
        rows = []
        for k in ks:
            row = []
            for i in st:
                y = self.level(i, k)
                z = self.plan.at(i)[0][1]
                a = self.arch(z) if self.plan.at(i)[1][0] > .7 else None
                row.append(self.wall(i, max(y, a) if a else y)[0])
            rows.append(row)
        # A rounded edge towards the lid.
        turn = {0: (35, 68, 90), 1: (55, 90), 2: (90,)}[self.lod]
        for a in turn:
            row = []
            for i in st:
                t = self.top(i)
                p, m = self.wall(i, t - self.r)
                _, q = self.plan.at(i)
                e = self.r * (1 - math.cos(math.radians(a)))
                row.append(np.array([p[0] - q[0] * e, t - self.r + self.r * math.sin(math.radians(a)), p[2] - q[1] * e]))
            rows.append(row)
        self.rim = rows[-1]
        kk = ks + [n + .5] * len(turn)
        P = lambda i, j: paint(kk[i] if i < len(ks) - 1 else n, j, (np.array(rows[i][j]) + rows[i + 1][j + 1]) / 2)
        out = [surface(rows, P, flip=True)]
        # The lid is stretched between the front edge, the side and the rear edge.
        f, s, b = self.rim[:self.nf + 1], self.rim[self.nf:len(st) - self.nf], self.rim[len(st) - self.nf - 1:][::-1]
        grid = []
        for q in s:
            g = (q[2] - s[0][2]) / (s[-1][2] - s[0][2])
            row = []
            for i in range(self.nf + 1):
                a = f[i][0] / f[-1][0] * (1 - g) + b[i][0] / b[-1][0] * g
                zc = f[0][2] + (b[0][2] - f[0][2]) * g
                lf, lb = f[0][2] + (f[-1][2] - f[0][2]) * a, b[0][2] + (b[-1][2] - b[0][2]) * a
                z = zc + (q[2] - zc) * a + (f[i][2] - lf) * (1 - g) + (b[i][2] - lb) * g
                row.append(np.array([q[0] * a, self.lid(a * q[0], z, q[0], q[1]) if a < .999 else q[1], z]))
            grid.append(row)
        grid[0], grid[-1] = f, b
        self.grid = grid
        out.append(surface(grid, lambda i, j: lid(*((np.array(grid[i][j]) + grid[i + 1][j + 1]) / 2)[[0, 2]]), flip=True))
        return out

    def lid(self, x, z, xs=None, ys=None):
        """Height of the bonnet or deck."""
        i = self.plan.z(z)
        if xs is None:
            i = min(max(i, self.corner[0]), self.corner[1])
            xs, ys = self.wall(i, self.top(i) - self.r)[0][0] - self.r, self.top(i)
        a = min(1, abs(x) / xs)
        return ys + (self.mid(z) - ys) * (1 - a ** 2.4)

    def line(self, zy, w=.009, m=GAP, n=10):
        """A gap on the side through points (z, y)."""
        path = kit.curve(zy, n) if len(zy) > 2 else [(zy[0][0] + (zy[1][0] - zy[0][0]) * t, zy[0][1] + (zy[1][1] - zy[0][1]) * t) for t in np.linspace(0, 1, n)]
        q = [self.wall(self.plan.z(z), y) for z, y in path]
        return ribbon([p for p, _ in q], [n for _, n in q], w, m)

    def on(self, z, y):
        return self.wall(self.plan.z(z), y)

    def edge(self, xz, w=.008, m=GAP, n=8):
        """A gap on the bonnet or deck through points (x, z)."""
        path = kit.curve(xz, n)
        P = [(x, self.lid(x, z), z) for x, z in path]
        N = []
        for x, _, z in P:
            e = .02
            v = np.array([-(self.lid(x + e, z) - self.lid(x - e, z)) / (2 * e), 1, -(self.lid(x, z + e) - self.lid(x, z - e)) / (2 * e)])
            N.append(v / np.linalg.norm(v))
        return ribbon(P, N, w, m)

    def arches(self):
        out = []
        n = {0: 12, 1: 6, 2: 2}[self.lod]
        for za in self.D['axles']:
            pts = [(za + self.R * math.cos(a), self.D['tyre'] + self.R * math.sin(a)) for a in np.linspace(0, math.pi, n + 1)]
            e = [self.on(z, max(y, self.level(self.plan.z(z), 0)))[0] for z, y in [(pts[0][0], .2), *pts, (pts[-1][0], .2)]]
            rows = [e, [p - (.035, 0, 0) for p in e], [np.array([.50, p[1], p[2]]) for p in e]]
            if self.lod == 2:
                del rows[1]
            out.append(surface(rows, lambda i, j: HOLE if i or self.lod == 2 else self.D.get('lip', BLACK)))
        return out


# Places across the front and rear windows; the last strip is the pillar, the one before it a black border.
WIDE = {0: [0, .3, .56, .78, .93, .965], 1: [0, .5, .955], 2: [0]}


class Cabin:
    """Windows and roof above a body. Stations are pairs of points: at the foot and at the roof."""

    def __init__(self, body, D):
        self.b, self.D = body, D
        self.roof = spl(D['roof'])
        self.lod = body.lod
        nf = WIDE[self.lod]
        ws, bk = D['screen'], D['back']
        st = []
        for f in nf + [1]:
            st.append((('F', f), (f * ws['x'][0], ws['z'][0] - ws['bow'][0] * f ** 2.2), (f * ws['x'][1], ws['z'][1] - ws['bow'][1] * f ** 2.2)))
        for name, zb, zt in self.sides():
            st.append(((name, 0), (self.foot(zb), zb), (self.rail(zt), zt)))
        for f in [1] + nf[::-1]:
            st.append((('B', f), (f * bk['x'][0], bk['z'][0] + bk['bow'][0] * f ** 2.2), (f * bk['x'][1], bk['z'][1] + bk['bow'][1] * f ** 2.2)))
        self.st = st

    def sides(self):
        """Lines of the side windows, each split in the middle for its curve."""
        out = []
        w = self.D['windows']
        for k, (a, b) in enumerate(w):
            out.append((f'w{k}', *a))
            if self.lod == 0:
                out += [(f'w{k}', a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in (.33, .67)]
            out.append((f'p{k}', *b))
        if self.lod == 2:
            out = [out[0], out[-1]]
        return out

    def foot(self, z):
        i = self.b.plan.z(z)
        return self.b.wall(i, self.b.top(i) - self.b.r)[0][0] - self.b.r - self.D.get('ledge', .012)

    def rail(self, z):
        return float(np.interp(-z, *zip(*[(-a, b) for a, b in self.D['rail']])))

    def point(self, s, v):
        _, a, b = s
        ya = self.b.lid(a[0], a[1]) - .012
        yb = self.roof(b[1]) - self.D.get('drop', .055) * min(1, abs(b[0]) / max(self.rail(b[1]), .1)) ** 3 - .02
        w = self.D.get('bulge', .035) * 4 * v * (1 - v)
        front = s[0][0] == 'F' and s[0][1] < 1
        back = s[0][0] == 'B' and s[0][1] < 1
        k = .55 if front or back else 1
        return np.array([a[0] + (b[0] - a[0]) * v + (0 if front or back else w), ya + (yb - ya) * v + (w * k * .5 if front or back else 0), a[1] + (b[1] - a[1]) * v + (w * k if front else -w * k if back else 0)])

    def build(self, skin=PAINT, roof=PAINT, clear=True, pillar=None, rows=None):
        D, l = self.D, self.lod
        lo, hi = D.get('glass', (.075, .90))
        e = .018 / max(.2, self.roof(0) - self.b.shoulder(0))
        vs = {0: [0, lo, *np.linspace(lo + e, hi - e, 5), hi, 1], 1: [0, lo, (lo + hi) / 2, hi, 1], 2: [0, lo, hi, 1]}[l]
        P = [[self.point(s, v) for s in self.st] for v in vs]
        glass = GLASS if clear else PANE
        dark = pillar or BLACK
        names = [s[0] for s in self.st]
        solid = D.get('solid', ())

        def paint(i, j):
            a, b = names[j], names[j + 1]
            band = lo - 1e-6 <= vs[i] and vs[i + 1] <= hi + 1e-6
            rim = l == 0 and band and (vs[i + 1] <= lo + e + 1e-6 or vs[i] >= hi - e - 1e-6)
            if a[0] == 'F' and b[0] == 'F':
                if b[1] == 1:
                    return skin
                return skin if vs[i] >= hi - 1e-6 else BLACK if not band or rim or l == 0 and b[1] > .96 else glass
            if a[0] == 'B' and b[0] == 'B':
                if a[1] == 1 or 'B' in solid:
                    return skin
                return skin if not band else BLACK if rim or l == 0 and a[1] > .96 else glass
            if a[0][0] == 'w' and b[0] in (a[0], 'p' + a[0][1:]):
                if a[0] in solid:
                    return skin
                return skin if not band else SEAL if rim else glass
            if l == 2 and band:
                return glass
            if a[0][0] == 'p' and b[0][0] == 'w' and band and not {a[0], b[0]} & {'w' + q[1:] for q in solid}:
                return dark
            return skin
        out = [surface(P, paint, flip=True)]
        # The roof: a rounded edge, then a slightly domed lid.
        top = P[-1]
        ring = [top]
        for q, up in {0: ((.018, .012), (.05, .020)), 1: ((.045, .020),), 2: ()}[l]:
            row = []
            for p, s in zip(top, self.st):
                c = np.array([0, 0, np.clip(p[2], self.D['back']['z'][1] + .25, self.D['screen']['z'][1] - .25)])
                d = c - p
                d[1] = 0
                d /= max(np.linalg.norm(d), 1e-6)
                row.append(p + d * q + (0, up, 0))
            ring.append(row)
        if len(ring) > 1:
            out.append(surface(ring, lambda i, j: roof, flip=True))
        r = ring[-1]
        n = len(WIDE[l])
        f, s, b = r[:n + 1], r[n:len(r) - n], r[len(r) - n - 1:][::-1]
        grid = []
        for q in s:
            g = (q[2] - s[0][2]) / (s[-1][2] - s[0][2])
            row = []
            for i in range(n + 1):
                a = f[i][0] / f[-1][0] * (1 - g) + b[i][0] / b[-1][0] * g
                zc = f[0][2] + (b[0][2] - f[0][2]) * g
                z = zc + (q[2] - zc) * a
                row.append(np.array([q[0] * a, q[1] + (self.roof(z) - q[1]) * (1 - a ** 2.2), z]))
            grid.append(row)
        for i in range(n + 1):
            grid[0][i], grid[-1][i] = f[i], b[i]
        out.append(surface(grid, lambda i, j: roof, flip=True))
        if clear and l == 0:  # the lining, seen through the windows
            out.append(surface([[p - (0, .035, 0) for p in row] for row in grid], lambda i, j: look('matte', '#8f8b84')))
        return out


# --- parts
def wheel(r, w, style=0, lod=0):
    """A wheel around the x axis; its outer side looks along +x."""
    rubber, dark = look('rubber', '#121213'), look('matte', '#0c0c0d')
    n = {0: 20, 1: 10, 2: 8}[lod]
    rim = r * {0: .66, 1: .70, 2: .72, 3: .62}[style]
    h = w / 2
    if lod == 2:
        return [kit.lathe([(1e-4, h * .7), (rim, h * .8)], STEEL, n, axis='x'), kit.lathe([(rim, h * .8), (r, h * .8), (r, -h)], rubber, n, axis='x')]
    side = [(r - .03, -h), (r, -h * .7), (r, h * .55), (r - .010, h * .85), (r - .04, h), (rim + .01, h * .96), (rim, h * .82)] if lod == 0 else [(r - .01, -h), (r, h * .6), (r - .03, h), (rim, h * .8)]
    out = [kit.lathe(side, rubber, n, axis='x')]
    metal = {0: look('steel', '#8d9296'), 1: look('steel', '#6d7276'), 2: look('gloss', '#1c1e20'), 3: look('satin', '#b9bcbd')}[style]
    out.append(kit.lathe([(rim, h * .80), (rim - .012, h * .74), (rim - .02, h * .06)], metal, n, axis='x'))
    out.append(kit.lathe([(rim - .02, h * .08), (1e-4, h * .08)], dark, max(8, n // 2), axis='x'))
    if lod:
        out.append(kit.lathe([(rim * .93, h * .60), (rim * .3, h * .66), (1e-4, h * .66)], metal, n, axis='x') if style in (1, 3) else kit.lathe([(rim * .3, h * .2), (rim * .24, h * .66), (1e-4, h * .66)], metal, 8, axis='x'))
        if style in (0, 2):
            for k in range(5):
                out.append(kit.box(.02, rim * .86, rim * .26, metal, (h * .55, rim * .1, 0), 0))
                kit.move(out[-1], rx=k * math.tau / 5)
        return out
    out.append(kit.lathe([(rim * .28, h * .1), (rim * .26, h * .62), (rim * .16, h * .72), (1e-4, h * .74)], metal, 10, axis='x'))
    out.append(kit.lathe([(rim * .62, h * .12), (rim * .58, h * .3), (1e-4, h * .3)], look('steel', '#4b4e50'), 12, axis='x'))
    if style in (0, 2):  # spokes
        k = 5 if style == 0 else 7
        for q in range(k):
            t = rim * (.17 if style == 0 else .11)
            for e in ((-1, 1) if style == 0 else (0,)):
                a = e * t * .75
                s = kit.prism([(a - t * .42, rim * .16), (a + t * .42, rim * .16), (a * 1.9 + t * .34, rim * .97), (a * 1.9 - t * .34, rim * .97)], metal, h * .42, h * .70, 'zy')
                out.append(kit.move(s, rx=q * math.tau / k))
    elif style == 1:  # a cover with slots
        out.append(kit.lathe([(rim * .97, h * .66), (rim * .62, h * .78), (rim * .26, h * .72)], metal, n, axis='x'))
        for q in range(10):
            s = kit.box(.012, rim * .16, rim * .13, dark, (h * .725, rim * .70, 0), 0)
            out.append(kit.move(s, rx=q * math.tau / 10))
    else:  # a plain steel disc
        out.append(kit.lathe([(rim * .97, h * .42), (rim * .66, h * .22), (rim * .5, h * .52), (rim * .30, h * .55)], metal, n, axis='x'))
        for q in range(8):
            out.append(kit.move(kit.cyl(rim * .075, .012, dark, (h * .30, rim * .72, 0), 7, 'x'), rx=q * math.tau / 8))
    return out


def wheels(D, lod, steer=0):
    out = []
    for za in D['axles']:
        for s in (1, -1):
            for o in wheel(D['tyre'], D['tw'], D.get('rim', 0), lod):
                if s < 0:
                    kit.move(o, ry=math.pi)
                if steer and za > 0:
                    kit.move(o, ry=steer)
                out.append(kit.move(o, s * D['track'], D['tyre'], za))
    if D.get('spare'):
        for o in wheel(D['tyre'], D['tw'], D.get('rim', 0), max(lod, 1)):
            out.append(kit.move(kit.move(o, ry=math.pi / 2), 0, *D['spare']))
    return out


def chair(x, z, m, y=.34, back=.62, lean=.32, head=True):
    o = [kit.box(.50, .17, .50, m, (x, y, z), .05), kit.box(.48, back, .13, m, (0, 0, 0), .05)]
    kit.move(kit.move(o[1], rx=-lean), x, y + .10, z - .22)
    if head:
        h = kit.box(.25, .17, .09, m, (0, back + .04, 0), .035)
        o += [kit.move(kit.move(h, rx=-lean), x, y + .10, z - .22)]
    return o


def inside(D, colour=SEAT, rows=(.12, -.80)):
    """What is seen through the glass: dashboard, wheel, seats and dark sides."""
    c = D['cabin']
    zf, zr = c['screen']['z'][0] - .06, c['back']['z'][0] + .12
    w = D['plan'][len(D['plan']) // 2][0] - .13
    y = D['levels'][1][0] + .10
    out = [kit.box(2 * w, .02, zf - zr, TRIM, (0, y, (zf + zr) / 2), 0)]
    top = min(D['belt'], .99 * D['belt'])
    for s in (-1, 1):
        out.append(kit.box(.03, top - y, zf - zr - .1, TRIM, (s * w, y, (zf + zr) / 2), 0))
    d = c.get('dash', c['screen']['z'][0] - .42)
    a = min(w, c['screen']['x'][0] - .05)
    out.append(kit.prism([(d + .30, y), (d - .06, y + .1), (d - .10, top - .10), (d - .02, top - .015), (d + .30, top - .03)], TRIM, -a, a, 'zy', .03, 2))
    s = c.get('drive', .36)
    out += [kit.move(kit.tube([(math.cos(a) * .185, math.sin(a) * .185, 0) for a in np.arange(14) / 14 * math.tau], .014, SEAL, 6, True), s, top - .04, d - .19, rx=-.42), kit.tube([(s, top - .04, d - .18), (s, top - .16, d)], .03, SEAL, 6)]
    for k, z in enumerate(rows):
        if k and c.get('bench', True):
            out += [kit.box(1.24, .17, .50, colour, (0, y + .02, z), .05), kit.move(kit.box(1.24, .56, .14, colour, (0, 0, 0), .05), 0, y + .13, z - .22, rx=-.34)]
            out += [kit.move(kit.move(kit.box(.24, .13, .08, colour, (x, .60, 0), .03), rx=-.34), 0, y + .13, z - .22) for x in (-.40, .40)]
        else:
            for x in (-s, s):
                out += chair(x, z, colour, y + .02)
    return out


def lamp_unit(b, k0, k1, i0, i1, deep=.0):
    """Lights inside a head lamp: two round lenses in chrome rings."""
    out = []
    for i, r in ((i0, .052), (i1, .040)):
        y = (b.level(i, k0) + b.level(i, k1)) / 2
        p, n = b.wall(i, y)
        ry, rx = math.atan2(n[0], n[2]), -math.asin(np.clip(n[1], -.6, .6))
        for prof, m, k in (([(r, -.01), (r * 1.18, .010), (r * 1.02, .014), (r * .92, .004)], CHROME, 14), ([(r * .94, .002), (r * .7, .011), (1e-4, .015)], look('lamp', '#e9eef2'), 14)):
            o = kit.lathe(prof, m, k, axis='z')
            out += both(kit.move(kit.move(o, rx=rx * .7), *p, ry=ry))
    return out


def mirror(c, z, lod=0, m=PAINT, big=0):
    """Wing mirrors at the foot of the front side window."""
    if lod == 2:
        return []
    x, y = c.foot(z) - .01, c.b.shoulder(z) + .055
    h, w = (.135, .185) if not big else (.27, .17)
    place = lambda o: both(kit.move(o, x + .105 + w / 2 - .09, y, z - .03, ry=-.16))
    out = place(kit.box(w, h, .085, m, (0, 0, 0), .03, 2 if lod == 0 else 1))
    if lod == 0:
        out += place(kit.box(w - .03, h - .03, .006, look('chrome', '#8c98a4'), (0, .015, -.045), .002)) + both(kit.box(.11, .03, .05, BLACK, (x + .03, y - .012, z - .015), .008))
    return out


def handles(b, spots, m=PAINT):
    out = []
    for z, y in spots:
        p, n = b.on(z, y)
        out += both(kit.box(.022, .024, .17, m, (p[0] + .012, y - .012, z), .008)) + both(kit.box(.004, .05, .12, HOLE, (p[0] + .001, y - .028, z + .01), 0))
    return out


def plates(b, front, rear, w=.52, h=.113):
    """Number plates in frames. front, rear: height of the lower edge and how far the plate stands off."""
    out = []
    for i, (y, off), ry in ((0, front, 0), (len(b.plan.P) - 1, rear, math.pi)):
        p, n = b.wall(i, y + h / 2)
        tilt = -math.asin(np.clip(n[1], -.5, .5))
        z = p[2] + (off if ry == 0 else -off)
        k = 1 if ry == 0 else -1
        out += [kit.move(kit.box(w + .025, h + .02, .012, BLACK, (0, -.01, 0), .003), 0, y, z, rx=tilt * k, ry=ry), kit.move(kit.label(w, h, look('print', '#ffffff', 0, 'plate'), (0, 0, .0135)), 0, y, z, rx=tilt * k, ry=ry)]
    return out


def under(D, lod=0):
    """The dark bottom of a car."""
    P = [(p[0] * .93, p[1] * .985) for p in D['plan']]
    P = P if lod == 0 else [P[0], P[3], P[len(P) // 2], P[-4], P[-1]]
    ring = P + [(-x, z) for x, z in P[::-1][1:-1]]
    y = D['levels'][1][0] + .015
    return kit.prism([(x, z) for x, z in ring], HOLE, y, y + .01, 'xz')


# --- the cars. Points are (z, height); plan (x, z) from the front to the rear, all for the left half, metres.
# levels: heights of the level lines at the front, on the side and at the rear; corner: x at which front and rear become side.
def hatch():
    return dict(tyre=.305, tw=.19, track=.752, axles=(1.25, -1.27), belt=.965, rim=1,
                plan=[(0, 1.99), (.30, 1.975), (.58, 1.90), (.755, 1.74), (.828, 1.50), (.856, 1.15), (.862, .3), (.862, -.9), (.852, -1.35), (.822, -1.68), (.73, -1.88), (.52, -1.962), (.26, -1.986), (0, -1.99)],
                corner=(.70, .70),
                shoulder=[(1.95, .69), (1.74, .725), (1.5, .79), (1.2, .855), (.85, .905), (.3, .94), (-.4, .965), (-1.1, .99), (-1.6, 1.0), (-1.95, .99)],
                mid=[(1.99, .755), (1.85, .815), (1.55, .895), (1.2, .955), (.95, .985), (-.2, 1.0), (-1.75, 1.02), (-1.99, 1.0)],
                levels=([.17, .235, .37, .475, .555, .672], [.20, .27, .38, .50, .62, .74], [.21, .29, .37, .51, .64, .90]),
                front_x=([0, .14, .30, .43, .57], [0, .30, .50], [0]), rear_x=([0, .16, .33, .47, .60], [0, .33, .56], [0]),
                side_z=([1.70, 1.64, .72, .55, .3, .05, -.2, -.45, -.7, -1.70, -1.78, -1.84], [1.66, .45, -.1, -.6, -1.76], [-.1]),
                cabin=dict(screen=dict(x=(.715, .560), z=(1.10, .30), bow=(.30, .12)), back=dict(x=(.70, .575), z=(-1.80, -1.47), bow=(.12, .10)),
                           windows=[((.70, .10), (-.16, -.20)), ((-.25, -.28), (-1.10, -1.06))], rail=[(.25, .565), (-.1, .60), (-.8, .605), (-1.4, .580)],
                           roof=[(.30, 1.395), (.05, 1.442), (-.45, 1.462), (-1.0, 1.440), (-1.47, 1.385)]))


def sedan():
    return dict(tyre=.325, tw=.21, track=.785, axles=(1.40, -1.40), belt=.955, rim=0,
                plan=[(0, 2.34), (.34, 2.32), (.64, 2.235), (.81, 2.06), (.878, 1.80), (.902, 1.4), (.910, .4), (.910, -1.0), (.900, -1.6), (.868, -2.0), (.775, -2.23), (.55, -2.318), (.28, -2.337), (0, -2.34)],
                corner=(.76, .76),
                shoulder=[(2.3, .67), (2.05, .705), (1.8, .765), (1.4, .835), (.9, .890), (.2, .925), (-.8, .960), (-1.5, .985), (-2.1, .985), (-2.3, .975)],
                mid=[(2.34, .725), (2.15, .795), (1.7, .880), (1.25, .945), (1.0, .970), (-.5, 1.0), (-1.7, 1.045), (-2.1, 1.048), (-2.34, 1.020)],
                levels=([.16, .22, .35, .455, .53, .645], [.19, .26, .38, .50, .62, .735], [.21, .29, .38, .52, .67, .86]),
                front_x=([0, .15, .32, .47, .62], [0, .34, .55], [0]), rear_x=([0, .16, .34, .47, .63], [0, .34, .58], [0]),
                side_z=([2.02, 1.94, 1.86, .85, .6, .3, .05, -.2, -.5, -.8, -1.9, -2.04, -2.12, -2.18], [1.92, .5, -.1, -.6, -2.08], [-.1]),
                cabin=dict(screen=dict(x=(.755, .575), z=(1.19, .31), bow=(.32, .12)), back=dict(x=(.735, .570), z=(-1.86, -1.09), bow=(.16, .10)),
                           windows=[((.78, .11), (-.16, -.20)), ((-.25, -.28), (-1.24, -.96))], rail=[(.25, .585), (-.1, .615), (-.7, .610), (-1.0, .585)],
                           roof=[(.31, 1.375), (.05, 1.420), (-.35, 1.438), (-.75, 1.418), (-1.09, 1.365)]))


def estate():
    d = sedan()
    d.update(axles=(1.40, -1.40), rim=2,
             shoulder=[(2.3, .67), (2.05, .705), (1.8, .765), (1.4, .835), (.9, .890), (.2, .925), (-.8, .955), (-1.5, .975), (-2.1, .98), (-2.3, .975)],
             mid=[(2.34, .725), (2.15, .795), (1.7, .880), (1.25, .945), (1.0, .970), (-.5, .98), (-1.7, .985), (-2.1, .99), (-2.34, .985)],
             levels=([.16, .22, .35, .455, .53, .645], [.19, .26, .38, .50, .62, .735], [.21, .29, .38, .52, .60, .90]),
             rear_x=([0, .16, .34, .56, .69], [0, .34, .66], [0]))
    d['cabin'] = dict(screen=dict(x=(.755, .575), z=(1.19, .31), bow=(.32, .12)), back=dict(x=(.770, .610), z=(-2.22, -1.90), bow=(.10, .08)),
                      windows=[((.78, .11), (-.16, -.20)), ((-.25, -.28), (-1.10, -1.08)), ((-1.20, -1.18), (-1.96, -1.72))], rail=[(.25, .585), (-.1, .620), (-1.2, .630), (-1.8, .610)],
                      roof=[(.31, 1.385), (.05, 1.432), (-.45, 1.455), (-1.2, 1.450), (-1.90, 1.400)])
    return d


def suv():
    return dict(tyre=.365, tw=.235, track=.80, axles=(1.33, -1.33), belt=1.09, rim=0, gap=.062, lip=look('matte', '#1d1e20'),
                plan=[(0, 2.22), (.34, 2.205), (.66, 2.13), (.83, 1.96), (.905, 1.70), (.928, 1.3), (.932, .4), (.932, -.9), (.922, -1.45), (.892, -1.88), (.80, -2.12), (.56, -2.20), (.28, -2.218), (0, -2.22)],
                corner=(.79, .79), round=.05,
                shoulder=[(2.18, .87), (1.95, .915), (1.7, .965), (1.3, 1.015), (.8, 1.045), (.1, 1.065), (-.8, 1.085), (-1.5, 1.10), (-2.0, 1.10), (-2.18, 1.09)],
                mid=[(2.22, .935), (2.05, .995), (1.6, 1.055), (1.15, 1.095), (.95, 1.105), (-.5, 1.11), (-1.8, 1.12), (-2.22, 1.10)],
                levels=([.26, .34, .49, .61, .70, .835], [.31, .40, .52, .65, .78, .90], [.30, .40, .50, .64, .76, 1.01]),
                front_x=([0, .16, .34, .48, .64], [0, .34, .56], [0]), rear_x=([0, .16, .34, .53, .68], [0, .34, .64], [0]),
                side_z=([1.92, 1.85, .8, .55, .3, .05, -.2, -.5, -.75, -1.88, -1.97, -2.04], [1.86, .5, -.1, -.6, -1.96], [-.1]),
                cabin=dict(screen=dict(x=(.775, .620), z=(1.10, .44), bow=(.26, .10)), back=dict(x=(.780, .655), z=(-2.06, -1.74), bow=(.10, .08)),
                           windows=[((.76, .27), (-.14, -.16)), ((-.23, -.25), (-1.08, -1.05)), ((-1.17, -1.14), (-1.80, -1.58))], rail=[(.4, .635), (0, .675), (-1.0, .685), (-1.7, .66)],
                           roof=[(.44, 1.590), (.15, 1.640), (-.4, 1.668), (-1.1, 1.660), (-1.74, 1.605)]))


def van():
    return dict(tyre=.345, tw=.225, track=.86, axles=(1.78, -1.62), belt=1.18, rim=3, gap=.06, lip=look('matte', '#1b1c1e'),
                plan=[(0, 2.72), (.36, 2.70), (.70, 2.61), (.885, 2.42), (.965, 2.12), (.992, 1.7), (.998, .6), (.998, -1.4), (.996, -2.2), (.985, -2.56), (.93, -2.68), (.70, -2.712), (.35, -2.72), (0, -2.72)],
                corner=(.84, .90), round=.05,
                side=[(0, .035), (.10, .010), (.25, .002), (.45, 0), (.70, .002), (.76, .012), (1, .016)], rear=[(0, .05), (.12, .01), (.30, 0), (.36, .02), (1, .024)],
                shoulder=[(2.65, .86), (2.42, .93), (2.12, 1.03), (1.8, 1.10), (1.4, 1.14), (.6, 1.16), (-1.0, 1.17), (-2.68, 1.17)],
                mid=[(2.72, .94), (2.55, 1.02), (2.3, 1.12), (2.05, 1.19), (1.5, 1.20), (-2.72, 1.18)],
                levels=([.24, .31, .46, .60, .70, .865], [.29, .38, .52, .66, .80, .95], [.30, .42, .48, .56, .70, 1.05]),
                front_x=([0, .17, .36, .50, .68], [0, .36, .60], [0]), rear_x=([0, .25, .50, .76, .85], [0, .5, .80], [0]),
                side_z=([2.36, 2.24, 1.25, 1.0, .7, .4, 0, -.4, -.8, -1.1, -2.2, -2.5, -2.60, -2.65], [2.3, .8, .1, -.7, -2.6], [0]),
                cabin=dict(screen=dict(x=(.865, .745), z=(2.12, 1.40), bow=(.34, .14)), back=dict(x=(.955, .85), z=(-2.69, -2.60), bow=(.0, .0)), glass=(.10, .70), bulge=.03, ledge=-.02, drop=.07,
                           windows=[((1.62, 1.16), (.72, .74)), ((.60, .62), (-.95, -.93)), ((-1.05, -1.03), (-2.50, -2.42))], solid=('w1', 'w2'), rail=[(1.3, .765), (.8, .835), (0, .865), (-2.6, .860)],
                           roof=[(1.40, 2.26), (1.05, 2.40), (.5, 2.475), (-1.0, 2.485), (-2.60, 2.46)], dash=1.64, drive=.44, bench=False))


def pickup():
    return dict(tyre=.385, tw=.25, track=.80, axles=(1.62, -1.58), belt=1.08, rim=2, gap=.07, lip=look('matte', '#17181a'),
                plan=[(0, 2.62), (.38, 2.61), (.70, 2.55), (.86, 2.38), (.925, 2.10), (.940, 1.6), (.940, .6), (.935, -1.0), (.935, -1.8), (.930, -2.35), (.90, -2.56), (.72, -2.61), (.36, -2.62), (0, -2.62)],
                corner=(.82, .86), round=.035,
                rear=[(0, .07), (.12, .02), (.30, 0), (.40, .03), (1, .035)],
                shoulder=[(2.58, .93), (2.38, .965), (2.10, 1.0), (1.6, 1.03), (1.0, 1.05), (0, 1.07), (-1.0, 1.08), (-2.6, 1.08)],
                mid=[(2.62, .99), (2.45, 1.04), (2.0, 1.09), (1.5, 1.115), (1.2, 1.12), (-2.62, 1.09)],
                levels=([.31, .40, .54, .66, .75, .885], [.38, .46, .57, .69, .81, .93], [.36, .46, .56, .68, .78, .98]),
                front_x=([0, .18, .38, .52, .70], [0, .38, .62], [0]), rear_x=([0, .25, .50, .74, .82], [0, .5, .78], [0]),
                side_z=([2.32, 2.22, 1.1, .8, .5, .2, -.1, -.38, -.7, -1.0, -2.14, -2.42, -2.52], [2.26, .6, 0, -.7, -2.46], [0]),
                cabin=dict(screen=dict(x=(.765, .610), z=(1.36, .70), bow=(.24, .10)), back=dict(x=(.775, .64), z=(-.72, -.52), bow=(.03, .03)),
                           windows=[((1.04, .54), (.16, .12)), ((.08, .04), (-.58, -.52))], rail=[(.6, .625), (.2, .665), (-.5, .655)],
                           roof=[(.70, 1.70), (.45, 1.745), (.1, 1.765), (-.3, 1.755), (-.52, 1.735)], dash=.92, bench=True))


def faces(b, D, grille=.36, lamps=(.36, 1.0), tails=(.47, 1.0), low=True, sill=BLACK, black=True, tail_k=(4, 5), bumper=1):
    """How the wall of an ordinary car is painted: bumpers, grille, head and tail lamps, sills."""
    zf, zr = b.zf, b.zr
    head, tail = look('gloss', '#23272a'), look('red', '#7c0f0b')

    def paint(k, j, p):
        x, y, z = p
        i = b.st[j]
        _, n = b.plan.at((b.st[j] + b.st[min(j + 1, len(b.st) - 1)]) / 2)
        if n[1] > .25:
            if 4 <= k < 5 and x > lamps[0]:
                return head
            if 4 <= k < 5 and x < grille:
                return HOLE
            if low and 1 <= k < 2 and x < D['corner'][0] * .92:
                return HOLE
            return BLACK if k < bumper and black else PAINT
        if n[1] < -.25:
            if tail_k[0] <= k < tail_k[1] and x > tails[0]:
                return tail
            return BLACK if k < 1.5 and black else PAINT
        if 4 <= k < 5 and z > zf - lamps[1] * .52:
            return head
        if tail_k[0] <= k < tail_k[1] and z < zr + tails[1] * .30:
            return tail
        return sill if k < (bumper if z > zf - .5 else 1) and black else PAINT
    return paint


def dress(b, D, c, o):
    """Everything small on the outside of a passenger car; o: what differs between them."""
    out = []
    W = D['cabin']['windows']
    zs = [w[0][0] for w in W] + [W[-1][1][0]]
    y0 = b.level(b.plan.z(0), 1) + .02
    sh = lambda z: b.shoulder(z) - b.r - .002
    # Door gaps: they follow the pillars and round off around the wheels.
    hinge = zs[0] + .14
    mid = (W[0][1][0] + W[1][0][0]) / 2
    end = D.get('door_end', W[1][1][0] + .02)
    out.append(b.line([(hinge, sh(hinge)), (hinge + .015, .70), (hinge - .02, .42), (hinge - .05, y0)]))
    out.append(b.line([(mid, sh(mid)), (mid, .6), (mid, y0)]))
    if o.get('doors', 4) == 4:
        a = D['axles'][1] + b.R + .05
        out.append(b.line([(end, sh(end)), (end + .03, .82), (max(a, end + .05), .66), (max(a + .10, end + .06), .42), (max(a + .13, end + .08), y0)]))
        out.append(b.line([(hinge - .05, y0), ((hinge + mid) / 2, y0 - .004), (max(a + .13, end + .08), y0)], n=8))
    else:
        out.append(b.line([(hinge - .05, y0), ((hinge + mid) / 2, y0 - .004), (mid, y0)], n=8))
    # Bonnet and boot.
    z1, z0 = D['cabin']['screen']['z'][0] - .06, b.zf - .16
    xs = lambda z: b.wall(b.plan.z(z), .7)[0][0]
    out.append(b.edge([(xs(z1) - .13, z1 - .12), (xs(1.5) - .12, (z0 + z1) / 2), (D['corner'][0] - .10, z0 - .12), (D['corner'][0] - .22, z0 + .02), (.2, z0 + .10), (0, z0 + .115)]))
    if o.get('boot'):
        zb = D['cabin']['back']['z'][0] - .03
        out.append(b.edge([(xs(-1.6) - .13, zb + .02), (xs(-1.9) - .16, (zb + b.zr) / 2 - .02), (xs(-1.9) - .19, b.zr + .13)]))
    out += handles(b, [(mid + .17, sh(mid) - .085)] + ([(end + .17, sh(end) - .085)] if o.get('doors', 4) == 4 else []), o.get('handle', PAINT))
    out += mirror(c, zs[0] - .07, 0, o.get('mirror', PAINT))
    # Bars in the grille and the emblem.
    f = lambda x, k: b.wall(b.plan.x(x), b.level(b.plan.x(x), k))
    for k in o.get('bars', (4.25, 4.5, 4.75)):
        pts = [f(x, k)[0] + f(x, k)[1] * .004 for x in np.linspace(-o['grille'], o['grille'], 9)] if False else [np.array([x, *f(abs(x), k)[0][1:]]) + (0, 0, .004) for x in np.linspace(-o['grille'] + .012, o['grille'] - .012, 9)]
        out.append(kit.tube(pts, .007, o.get('bar', CHROME), 5))
    for k in (1.33, 1.66):
        pts = [np.array([x, *f(abs(x), k)[0][1:]]) + (0, 0, .003) for x in np.linspace(-D['corner'][0] * .88, D['corner'][0] * .88, 9)]
        out.append(kit.tube(pts, .007, BLACK, 5))
    p, n = f(0, o.get('badge', 4.5))
    out.append(kit.move(kit.lathe([(.048, 0), (.046, .010), (.030, .013), (1e-4, .008)], CHROME, 16, axis='z'), 0, p[1], p[2] + .008))
    r = len(b.plan.P) - 1
    p, n = b.wall(r, b.level(r, o.get('badge2', 5.3)))
    out.append(kit.move(kit.lathe([(.042, 0), (.040, .010), (1e-4, .008)], CHROME, 14, axis='z'), 0, p[1], p[2] - .002, ry=math.pi))
    out += lamp_unit(b, 4, 5, b.plan.x(o.get('eyes', (.50, .66))[0]), b.plan.x(o.get('eyes', (.50, .66))[1]))
    # White and amber parts of the tail lamps.
    i = b.plan.x(o['tail'] + .05, True)
    for k, m in ((4.28, look('white', '#dfe3e4')), (4.72, look('amber', '#c06a12'))):
        p, n = b.wall(i, b.level(i, k))
        out += both(kit.move(kit.box(.07, .035, .008, m, (0, -.017, 0), .003), *(p + n * .001), ry=math.atan2(n[0], n[2])))
    out += plates(b, *o['plates'])
    # Wipers lie at the foot of the windscreen.
    for x0, x1 in ((.52, -.02), (-.08, -.56)):
        s = [st for st in c.st if st[0][0] == 'F']
        q = lambda x, v: c.point((('F', abs(x) / D['cabin']['screen']['x'][0]), (x, D['cabin']['screen']['z'][0] - D['cabin']['screen']['bow'][0] * (abs(x) / D['cabin']['screen']['x'][0]) ** 2.2), (x * .78, D['cabin']['screen']['z'][1])), v)
        out.append(kit.tube([q(x0, .05) + (0, .012, .02), q((x0 + x1) / 2, .085) + (0, .014, .016), q(x1, .10) + (0, .012, .014)], .008, SEAL, 4))
    out.append(kit.cyl(.028, .12, look('chrome', '#8f8f8f'), (-.46, D['levels'][2][0] + .02, b.zr + .02), 10, 'z'))
    return out


def racks(c, D, load=True):
    """A roof rack with a box or luggage."""
    m, k = look('satin', '#1b1c1e', RACK), look('satin', '#33373b', RACK)
    out = []
    zs = (.02, -.72)
    for z in zs:
        x = c.rail(z) - .03
        y = c.roof(z) + .045
        out.append(kit.box(2 * x + .04, .03, .045, m, (0, y, z), .008))
        out += [kit.box(.05, .10, .06, m, (s * x, y - .085, z), .01) for s in (-1, 1)]
    y = max(c.roof(z) for z in zs) + .075
    if load:
        q = kit.box(.70, .30, 1.62, k, (0, y - .012, -.42), .10, 2)
        out += [q, kit.box(.708, .010, 1.628, look('satin', '#101112', RACK), (0, y + .11, -.42), .004)]
    return out


def taxi(c, m='#f2efe6'):
    z = -.12
    y = c.roof(z)
    return [kit.box(.50, .035, .16, look('satin', '#17181a', SIGN), (0, y - .005, z), .01), kit.box(.46, .15, .13, look('light', m, SIGN, 'taxi'), (0, y + .03, z), .02), kit.label(.40, .11, look('light', '#ffffff', SIGN, 'taxi'), (0, y + .05, z + .0665)), kit.label(.40, .11, look('light', '#ffffff', SIGN, 'taxi'), (0, y + .05, z - .0665), ry=math.pi)]


def hinged(objs, D, b, inner=True):
    """Cuts the front door on the left out of the skin so that the game can open it. Returns all objects and the hinge."""
    W = D['cabin']['windows']
    z1, z0 = W[0][0][0] + .14, (W[0][1][0] + W[1][0][0]) / 2
    y0 = b.level(b.plan.z(0), 1)
    out = []
    for o in objs:
        me = o.data
        n = len(me.polygons)
        c = np.empty(n * 3)
        me.polygons.foreach_get('center', c)
        c = c.reshape(-1, 3)
        x, y, z = c[:, 0], c[:, 2], -c[:, 1]
        slot = [m.name for m in me.materials]
        s = (x > .52) & (y > y0) & (z > z0) & (z < z1 - np.clip((y - D['belt']) / .45, 0, 1) * (z1 - .16)) & (y < D['belt'] + .37)
        if not s.any():
            out.append(o)
            continue
        for i in np.where(s)[0]:
            p = me.polygons[i]
            name = slot[p.material_index].rsplit('.', 1)[0] if slot[p.material_index][-4:-3] == '.' else slot[p.material_index]
            k, col, _, cell = name.split('|')
            new = look(k, col, DOOR, cell)
            if new not in slot:
                me.materials.append(kit.material(new))
                slot.append(new)
            p.material_index = slot.index(new)
        out.append(o)
    if inner:
        w = b.wall(b.plan.z(.3), .6)[0][0]
        out.append(kit.box(.05, D['belt'] - y0 - .04, z1 - z0 - .10, look('matte', '#232427', DOOR), (w - .075, y0 + .03, (z0 + z1) / 2), .02))
        out.append(kit.box(.05, .05, .5, look('matte', '#3a3b3e', DOOR), (w - .11, D['belt'] - .27, (z0 + z1) / 2 - .05), .015))
    p = b.wall(b.plan.z(z1), .6)[0]
    return out, [float(p[0] - .04), float(z1)]


PASSENGER = {
    'hatch': (hatch, dict(grille=.40, lamps=(.43, 1.0), tail=.47, tails=(.47, 1.0), plates=((.395, .012), (.68, .014)), badge2=5.55, eyes=(.55, .68), bars=(4.5,), bar=look('satin', '#0f1011'), handle=PAINT, sign=False)),
    'sedan': (sedan, dict(grille=.46, lamps=(.47, 1.0), tail=.47, tails=(.34, 1.35), plates=((.365, .012), (.72, .014)), boot=True, badge2=5.5, eyes=(.60, .735))),
    'estate': (estate, dict(grille=.46, lamps=(.47, 1.0), tail=.56, tails=(.56, 1.1), plates=((.365, .012), (.66, .014)), badge2=5.6, eyes=(.60, .735), bars=(4.33, 4.66), bar=look('satin', '#101112'))),
    'suv': (suv, dict(grille=.47, lamps=(.48, 1.0), tail=.53, tails=(.53, 1.1), plates=((.52, .012), (.80, .014)), badge2=5.5, eyes=(.61, .755), bars=(4.2, 4.5, 4.8), handle=BLACK)),
}


def passenger(name, lod):
    f, o = PASSENGER[name]
    D = f()
    b = Body(D, lod)
    paint = faces(b, D, o['grille'], o['lamps'], o['tails'], low=lod < 2)
    c = Cabin(b, D['cabin'])
    zc0, zc1 = D['cabin']['screen']['z'][0] - .20, D['cabin']['back']['z'][0] + .12

    def lid(x, z):
        return None if lod == 0 and zc1 < z < zc0 and abs(x) < c.foot(z) - .10 else PAINT
    skin = b.build(paint, lid) + c.build(roof=PAINT2, clear=lod == 0)
    out, extra = skin, {}
    if lod == 0:
        out = skin + dress(b, D, c, o)
        if name in ('hatch', 'sedan'):
            out, extra['hinge'] = hinged(out, D, b)
        out += inside(D, SEAT if name != 'sedan' else CLOTH)
        if name in ('estate', 'suv'):
            for s in (-1, 1):
                pts = [(s * (c.rail(z) - .045), c.roof(z) - .012 + h, z) for z, h in ((.10, 0), (.02, .035), (-.5, .04), (-1.2, .04), (-1.55, .035), (-1.66, 0))]
                out.append(kit.tube(kit.curve(pts, 3), .014, look('satin', '#1b1c1e') if name == 'suv' else STEEL, 6))
    elif lod == 1:
        out = out + mirror(c, D['cabin']['windows'][0][0][0] - .07, 1) + plates(b, *o['plates'])[1::2]
    out += b.arches() + wheels(D, lod) + [under(D, lod)]
    if lod < 2:
        out += racks(c, D) if name != 'suv' else racks(c, D, False)
        out += taxi(c)
    return out, extra


def wipers(c, D, pairs=((.52, -.02), (-.08, -.56)), v=(.05, .085, .10)):
    ws, out = D['cabin']['screen'], []

    def q(x, v):
        f = abs(x) / ws['x'][0]
        return c.point((('F', f), (x, ws['z'][0] - ws['bow'][0] * f ** 2.2), (x * ws['x'][1] / ws['x'][0], ws['z'][1] - ws['bow'][1] * f ** 2.2)), v)
    for x0, x1 in pairs:
        out.append(kit.tube([q(x0, v[0]) + (0, .012, .02), q((x0 + x1) / 2, v[1]) + (0, .014, .016), q(x1, v[2]) + (0, .012, .014)], .008, SEAL, 4))
    return out


def strip(c, z0, z1, v0, v1, m=GAP, w=.012, n=8):
    """A line on the side of a cabin from foot station z0 to z1, v0 to v1 of its height."""
    P = []
    for t in np.linspace(0, 1, n):
        z, v = z0 + (z1 - z0) * t, v0 + (v1 - v0) * t
        P.append(c.point((('w', 0), (c.foot(z), z), (c.rail(z), z)), v))
    return ribbon(P, [(1, .08, 0)] * n, w, m, lift=.004)


def delivery(lod):
    """A panel van with a sliding door and two rear doors, which may stand open."""
    D = van()
    b = Body(D, lod)
    c = Cabin(b, D['cabin'])
    paint = faces(b, D, .50, (.52, 1.15), (.86, .3), tail_k=(3, 5), bumper=3 if lod < 2 else 1, low=lod < 2)
    skin = b.build(paint, lambda x, z: None if lod == 0 and -2.5 < z < 1.9 and abs(x) < c.foot(z) - .12 else PAINT)
    skin += c.build(clear=lod == 0, pillar=PAINT)
    out = skin + b.arches() + wheels(D, lod) + [under(D, lod)] + mirror(c, 1.44, lod, BLACK, 1)
    # Bulkhead behind the driver: the load is not seen from the front.
    if lod < 2:
        out.append(kit.box(1.62, 1.75, .03, look('matte', '#4a4b4d'), (0, .55, .56), 0))
        zd = -2.735
        for s in (-1, 1):
            leaf = [kit.box(.80, 1.72, .045, PAINT, (s * .40, 0, 0), .012), kit.box(.56, .52, .05, PANE, (s * .42, .92, 0), .02)]
            for o in leaf:
                kit.move(o, -s * .82, 0, 0)
                kit.move(o, ry=-s * 1.72)
                o.data.materials[0] = kit.material(o.data.materials[0].name.replace('|0|', f'|{OPEN}|'))
                out.append(kit.move(o, s * .88, .62, zd + .02))
        out.append(kit.box(1.62, 1.70, .02, look('matte', '#0c0d0e', OPEN), (0, .63, zd), 0))
        for x, y, w, h, m in ((-.5, .64, .55, .46, '#9a7a52'), (.1, .64, .6, .62, '#a98a60'), (.52, .64, .34, .4, '#8b6c47'), (-.42, 1.1, .42, .34, '#b09468')):
            out.append(kit.box(w, h, .06, look('matte', m, OPEN), (x, y, zd - .02), .01))
    if lod == 0:
        out += wipers(c, D, ((.66, -.02), (-.02, -.70)))
        y0 = b.level(b.plan.z(0), 1) + .02
        sh = lambda z: b.shoulder(z) - b.r
        for z in (1.66, .66, -.84):
            out += [b.line([(z, y0), (z, .7), (z, sh(z))]), strip(c, z, z - .02 if z < 1 else z - .4, .0, .78)]
        out.append(b.line([(1.62, y0), (.66, y0)]))
        out.append(b.line([(.66, y0), (-.84, y0)]))
        out.append(b.line([(-.90, 1.02), (-2.40, 1.02)], .035, BLACK))
        out += [b.line([(z0, .60), (z1, .60)], .07, BLACK) for z0, z1 in ((1.30, -1.12),)]
        out += handles(b, [(.84, .98), (.50, .98)], BLACK)
        out += lamp_unit(b, 4, 5, b.plan.x(.60), b.plan.x(.76)) + plates(b, (.49, .014), (.59, .016))
        f = lambda x, k: b.wall(b.plan.x(x), b.level(b.plan.x(x), k))
        for k in (4.3, 4.7):
            out.append(kit.tube([np.array([x, *f(abs(x), k)[0][1:]]) + (0, 0, .004) for x in np.linspace(-.48, .48, 7)], .010, look('satin', '#3b3e41'), 5))
        p = f(0, 5.4)[0]
        out.append(kit.move(kit.lathe([(.060, 0), (.058, .010), (1e-4, .010)], CHROME, 16, axis='z'), 0, p[1], p[2]))
        # The rear doors: a gap between them, hinges and a handle.
        out.append(kit.box(.012, 1.72, .01, look('matte', '#050506', SHUT), (0, .62, -2.735), 0))
        out += both(kit.box(.03, .10, .03, BLACK, (.93, .8, -2.70), .005)) + both(kit.box(.03, .10, .03, BLACK, (.90, 1.9, -2.655), .005))
        out.append(kit.box(.05, .17, .03, look('satin', '#16181a', SHUT), (.06, .98, -2.735), .008))
        y = D['levels'][1][0] + .1
        out += [kit.prism([(1.98, y), (1.56, y + .1), (1.50, 1.05), (1.60, 1.17), (1.98, 1.15)], TRIM, -.78, .78, 'zy', .03, 2)]
        for x in (-.44, .44):
            out += chair(x, .84, SEAT, .60, .66, .2)
        out.append(kit.move(kit.tube([(math.cos(a) * .20, math.sin(a) * .20, 0) for a in np.arange(14) / 14 * math.tau], .014, SEAL, 6, True), .44, 1.17, 1.36, rx=-.75))
    # Lettering of the firm on the side.
    if lod < 2:
        out += lettering(c, -.05, -2.25, .16, .66, lod)
    return out, {}


def lettering(c, z0, z1, v0, v1, lod):
    """A picture laid on the smooth side of a cabin; the rear side is not mirrored."""
    out = []
    n, k = (8, 4) if lod == 0 else (3, 2)
    for s in (1, -1):
        rows = []
        for j in range(k + 1):
            v = v0 + (v1 - v0) * j / k
            row = []
            for i in range(n + 1):
                z = (z1 + (z0 - z1) * i / n) if s < 0 else (z0 + (z1 - z0) * i / n)
                p = c.point((('w', 0), (c.foot(z), z), (c.rail(z), z)), v)
                row.append((s * (p[0] + .006), p[1], p[2]))
            rows.append(row)
        o = surface(rows, lambda i, j: look('print', '#ffffff', 0, 'side'), False)
        picture(o, lambda p, s=s: ((p[2] - (z1 if s < 0 else z0)) / ((z0 - z1) if s < 0 else (z1 - z0)), None), rows)
        out.append(o)
    return out


def picture(o, f, rows):
    """Texture places by the row and column that a corner came from."""
    me = o.data
    uv = me.uv_layers.new(name='uv')
    P = np.array(rows).reshape(-1, 3)
    r, c = len(rows), len(rows[0])
    for l in me.loops:
        v = me.vertices[l.vertex_index].co
        k = int(np.argmin(((P - (v.x, v.z, -v.y)) ** 2).sum(1)))
        uv.data[l.index].uv = ((k % c) / (c - 1), (k // c) / (r - 1))


def truck_cab():
    return dict(tyre=.40, tw=.24, track=.86, axles=(2.62, -9), belt=1.22, rim=3, gap=.07, lip=look('matte', '#1b1c1e'),
                plan=[(0, 3.42), (.40, 3.41), (.72, 3.36), (.92, 3.22), (.995, 3.0), (1.01, 2.7), (1.01, 2.2), (1.0, 1.84), (.96, 1.74), (.80, 1.72), (.4, 1.72), (0, 1.72)],
                corner=(.88, .94), round=.04, rear=[(0, 0), (1, 0)], front=[(0, .05), (.15, .01), (.35, 0), (.6, .01), (1, .05)],
                shoulder=[(3.4, 1.20), (3.0, 1.215), (1.7, 1.22)], mid=[(3.42, 1.22), (1.72, 1.22)],
                levels=([.36, .46, .60, .70, .78, .94], [.46, .56, .68, .80, .92, 1.04], [.46, .56, .68, .80, .92, 1.04]),
                front_x=([0, .18, .38, .56, .74], [0, .4, .70], [0]), rear_x=([0, .3, .6, .8, .9], [0, .5, .9], [0]),
                side_z=([3.12, 1.9], [3.1, 1.9], []),
                cabin=dict(screen=dict(x=(.905, .855), z=(3.30, 2.98), bow=(.18, .10)), back=dict(x=(.95, .88), z=(1.75, 1.80), bow=(.0, .0)), glass=(.05, .80), bulge=.02, ledge=.0, drop=.05,
                           windows=[((3.02, 2.80), (2.06, 2.06)), ((1.96, 1.96), (1.80, 1.84))], solid=('w1', 'B'), rail=[(3.0, .865), (2.4, .885), (1.8, .885)],
                           roof=[(2.98, 2.10), (2.7, 2.18), (2.2, 2.20), (1.80, 2.17)]))


def lorry(lod):
    """A small delivery truck with a box body."""
    D = truck_cab()
    b = Body(D, lod)
    c = Cabin(b, D['cabin'])
    paint = faces(b, D, .50, (.60, .8), (9, 0), tail_k=(9, 9), bumper=3 if lod < 2 else 1, low=lod < 2)
    skin = b.build(paint, lambda x, z: None if lod == 0 and 1.9 < z < 3.1 and abs(x) < .84 else PAINT)
    skin += c.build(clear=lod == 0, pillar=PAINT)
    D2 = dict(D, axles=(2.62, -1.28))
    out = skin + b.arches() + mirror(c, 2.98, lod, BLACK, 1)
    for za in D2['axles']:
        for s in (1, -1):
            for o in wheel(.40, .24 if za > 0 else .46, 3, lod):
                out.append(kit.move(kit.move(o, ry=math.pi) if s < 0 else o, s * (.86 if za > 0 else .80), .40, za))
    white, rail = PAINT2, look('satin', '#9aa0a4')
    z0, z1, y0, y1, w = 1.50, -2.98, .98, 3.18, 1.11
    zm, zl = (z0 + z1) / 2, z0 - z1
    out += [kit.box(2 * w, y1 - y0, zl, white, (0, y0, zm), .035 if lod < 2 else 0, 2 if lod == 0 else 1), kit.box(.9, .22, 4.9, HOLE, (0, .62, -.6), 0)]
    if lod < 2:
        out += [kit.box(2 * w + .02, .07, zl + .02, rail, (0, y, zm), .01) for y in (y0 - .02, y1 - .06)]
        out += [kit.box(.07, y1 - y0, .07, rail, (s * (w - .025), y0, z), .015) for s in (-1, 1) for z in (z0 - .025, z1 + .025)]
        out += [kit.box(2 * w - .12, .16, .06, BLACK, (0, .50, z1 + .06), .01), kit.box(.06, .3, .06, BLACK, (.6, .6, z1 + .1), 0), kit.box(.06, .3, .06, BLACK, (-.6, .6, z1 + .1), 0)]
        for s in (1, -1):
            out.append(kit.label(3.5, 1.5, look('print', '#ffffff', 0, 'side'), (s * (w + .004), y0 + .36, zm), ry=s * math.pi / 2))
            out.append(kit.box(.20, .10, .02, look('red', '#7c0f0b'), (s * .85, .53, z1 + .02), .004))
        out.append(kit.box(1.4, .45, .04, look('matte', '#26282a'), (-.72, .5, .55), .02, ry=math.pi / 2) if lod == 0 else kit.box(.04, .4, 1.4, look('matte', '#26282a'), (-.95, .5, .55), 0))
    if lod == 0:
        # A roller door with its slats, side guards, a refrigerating unit above the cab.
        out += [kit.box(2 * w - .22, .012, .012, look('matte', '#6f7376'), (0, y0 + .12 + k * .19, z1 - .004), 0) for k in range(11)]
        out += [kit.box(.10, .10, .05, STEEL, (0, y0 + .10, z1 - .02), .01), kit.box(1.5, .42, .50, look('satin', '#d6d8d8'), (0, 2.62, z0 + .24), .05), kit.box(1.2, .24, .01, HOLE, (0, 2.70, z0 + .495), 0)]
        out += [kit.box(.03, .10, 1.9, rail, (s * 1.0, y, .32), .008) for s in (-1, 1) for y in (.52, .74)]
        out += wipers(c, D, ((.70, .04), (-.10, -.76)), (.03, .05, .06)) + lamp_unit(b, 4, 5, b.plan.x(.70), b.plan.x(.84)) + plates(b, (.47, .014), (.60, 9))[:2]
        out += [b.line([(2.10, .60), (2.10, .9), (2.10, 1.17)]), b.line([(3.06, 1.05), (3.06, 1.17)])] + handles(b, [(2.28, 1.10)], BLACK)
        for k in (4.3, 4.7):
            f = lambda x: b.wall(b.plan.x(abs(x)), b.level(b.plan.x(abs(x)), k))[0]
            out.append(kit.tube([np.array([x, *f(x)[1:]]) + (0, 0, .004) for x in np.linspace(-.48, .48, 5)], .010, look('satin', '#3b3e41'), 5))
        out += [kit.prism([(3.1, .7), (2.74, .8), (2.70, 1.1), (2.8, 1.24), (3.1, 1.24)], TRIM, -.84, .84, 'zy', .03, 2)] + chair(.44, 2.12, SEAT, .62, .64, .12) + chair(-.44, 2.12, SEAT, .62, .64, .12)
        out.append(kit.move(kit.tube([(math.cos(a) * .21, math.sin(a) * .21, 0) for a in np.arange(14) / 14 * math.tau], .014, SEAL, 6, True), .44, 1.26, 2.58, rx=-.95))
        out.append(kit.box(1.8, .02, 1.4, TRIM, (0, .60, 2.4), 0))
    return out, {}


def truckster(lod):
    """A pick-up; its bed is open and may carry a load."""
    D = pickup()
    b = Body(D, lod)
    c = Cabin(b, D['cabin'])
    paint = faces(b, D, .52, (.54, 1.0), (.80, .5), tail_k=(3, 5), low=lod < 2, bumper=2 if lod < 2 else 1)
    z0, z1, w = -.80, -2.52, .78
    skin = b.build(paint, lambda x, z: None if (lod == 0 and -.7 < z < 1.2 and abs(x) < c.foot(z) - .12) or z1 < z < z0 and abs(x) < w else PAINT)
    out = skin + c.build(clear=lod == 0) + b.arches() + wheels(D, lod, .0) + [under(D, lod)] + mirror(c, .92, lod, BLACK)
    bed = look('matte', '#1a1b1d')
    out += [kit.box(2 * w + .04, .02, z0 - z1, bed, (0, .66, (z0 + z1) / 2), 0), kit.box(2 * w + .04, .43, .02, bed, (0, .66, z0), 0), kit.box(2 * w + .04, .42, .02, bed, (0, .66, z1), 0)]
    out += both(kit.box(.02, .42, z0 - z1, bed, (w + .01, .66, (z0 + z1) / 2), 0)) + both(kit.box(.10, .03, z0 - z1 + .1, BLACK, (.86, 1.075, (z0 + z1) / 2), .01))
    if lod < 2:
        # Load: sacks, a tool box and a wheel.
        load = [kit.box(.46, .26, .72, look('cloth', '#b7a27c', RACK), (-.38, .68 + k * .22, -1.30 + (k % 2) * .06), .09, 2, ry=.06 * k) for k in range(3)]
        load += [kit.box(1.44, .34, .42, look('steel', '#8d9296', RACK), (0, .82, -1.02 + .02), .02), kit.box(.5, .5, .6, look('wood', '#9a7a52', RACK), (.36, .68, -2.0), .01)]
        out += load + plates(b, (.55, .014), (.60, .016))[(0 if lod == 0 else 1)::(1 if lod == 0 else 2)]
    if lod == 0:
        out += wipers(c, D) + lamp_unit(b, 4, 5, b.plan.x(.62), b.plan.x(.78)) + handles(b, [(.26, .97), (-.44, .97)], BLACK)
        y0 = b.level(b.plan.z(0), 1) + .02
        sh = lambda z: b.shoulder(z) - b.r
        out += [b.line([(z, y0), (z, .7), (z, sh(z))]) for z in (1.10, .12, -.62, -.74)] + [b.line([(1.10, y0), (-.62, y0)]), b.edge([(.62, 1.18), (.66, 1.8), (.62, 2.3), (.42, 2.44), (0, 2.46)])]
        f = lambda x, k: b.wall(b.plan.x(abs(x)), b.level(b.plan.x(abs(x)), k))[0]
        out += [kit.tube([np.array([x, *f(x, k)[1:]]) + (0, 0, .006) for x in np.linspace(-.50, .50, 7)], .016, CHROME, 5) for k in (4.15, 4.5, 4.85)]
        out += [kit.tube([(s * .70, 1.09, -.86), (s * .66, 1.70, -.80), (0, 1.755, -.80)], .035, BLACK, 8) for s in (-1, 1)]
        out += inside(D, SEAT, (.42, -.30)) + [kit.box(1.7, .16, .14, BLACK, (0, .50, -2.66), .04), kit.box(.9, .12, .02, PAINT, (0, .90, -2.615), .01)]
    return out, {}


def bus(lod):
    """A city bus: windows all round, three doors on its right side, a lit sign for the line."""
    L2, W2, r = 5.98, 1.275, .34
    out = []
    # Stations run once around, from the middle of the front over the left side.
    side = [(5.20, 'w'), (3.86, 'w'), (2.42, 'w'), (.98, 'w'), (-.46, 'w'), (-1.90, 'w'), (-3.34, 'w'), (-4.78, 'w')]
    st = []

    def add(x, z, name):
        st.append((x, z, name))
    n = {0: 5, 1: 2, 2: 1}[lod]
    for x in ({0: (0, .45, .85), 1: (0,), 2: ()}[lod]):
        add(x, L2 - .03 * x, 'front')
    for a in np.linspace(0, math.pi / 2, n + 1):
        add(W2 - r + r * math.sin(a), L2 - .05 - r + r * math.cos(a), 'front' if a < 1.2 else 'post')
    bays = [5.25, 5.17, 3.90, 3.82, 2.46, 2.38, 1.02, .94, -.42, -.50, -1.86, -1.94, -3.30, -3.38, -4.74, -4.82] if lod < 2 else [5.25, 5.17, -4.82]
    for k, z in enumerate(bays):
        add(W2, z, 'bay' if k % 2 else 'post')
    for a in np.linspace(math.pi / 2, 0, n + 1):
        add(W2 - r * .6 + r * .6 * math.sin(a), -L2 + r * .6 - r * .6 * math.cos(a), 'rear')
    for x in ({0: (.85, .45, 0), 1: (0,), 2: ()}[lod]):
        add(x, -L2, 'rear')
    lv = [.30, .52, .92, 1.02, 2.28, 2.36, 2.72, 2.86] if lod < 2 else [.30, .92, 1.02, 2.30, 2.86]
    lean = lambda y, z: .02 * max(0, 1 - (y - .3) / .5) ** 2 + .11 * max(0, (y - 1.0) / 1.9) ** 2
    doors = ((3.82, 2.46), (-.50, -1.86), (-3.38, -4.74))

    def half(s):
        rows = [[np.array([s * x * (1 - lean(y, z) / W2), y, z * (1 - (lean(y, z) if z > 0 else lean(y, z) * .4) / L2)]) for x, z, _ in st] for y in lv]

        def paint(i, j):
            a, b2 = st[j], st[j + 1]
            y = (lv[i] + lv[i + 1]) / 2
            z = (a[1] + b2[1]) / 2
            gl = GLASS if lod == 0 else PANE
            low = lv[i + 1] <= .53
            if a[2] == 'front':
                if 2.36 <= y < 2.73 and lod < 2:
                    return look('pane', '#07090a')
                return gl if .92 < y < 2.36 else BLACK if low else PAINT if y < .92 else PAINT
            if a[2] == 'rear':
                return (PANE if 1.1 < y < 2.2 and lod < 2 and abs(a[0]) < 1.1 else PAINT)
            if a[2] == 'bay':
                if s < 0 and any(d1 - .02 <= z <= d0 + .02 for d0, d1 in doors) and .32 < y < 2.3 and lod < 2:
                    return gl
                if 1.02 <= y < 2.30:
                    return gl
                return BLACK if .92 < y < 1.02 or 2.28 < y < 2.36 else look('satin', '#26282a') if low else PAINT2 if y < .92 else PAINT
            return SEAL if .92 < y < 2.36 else PAINT if y > .92 else PAINT2 if not low else BLACK
        return surface(rows, paint, False, s > 0), rows
    for s in (1, -1):
        o, rows = half(s)
        out.append(o)
        top = rows[-1]
        cap = [top, [p * (.965, 1, .992) + (0, .055, 0) for p in top], [p * (.5, 1, .985) + (0, .085, 0) for p in top], [p * (0, 1, .985) + (0, .09, 0) for p in top]]
        out.append(surface(cap, lambda i, j: PAINT, False, s > 0))
    R = {0: 20, 1: 12, 2: 8}[lod]
    for za in (3.18, -2.62):
        for s in (1, -1):
            out.append(kit.lathe([(.59, 0), (.47, 0)], HOLE, R, (s * (W2 + .004), .50, za), 'x'))
            for o in wheel(.49, .28, 3, lod):
                out.append(kit.move(kit.move(o, ry=math.pi) if s < 0 else o, s * (W2 - .08), .49, za))
    out.append(kit.box(2.4, .02, 11.6, HOLE, (0, .32, 0), 0))
    if lod < 2:
        out.append(kit.label(1.72, .30, look('neon', '#ffb03a', 0, 'line'), (0, 2.42, L2 - .035)))
        out += [kit.label(1.0, .24, look('neon', '#ffb03a', 0, 'line'), (-W2 + .075, 2.42, 4.55), ry=-math.pi / 2), kit.label(2.4, 1.0, look('print', '#ffffff', 0, 'poster'), (W2 - .012, .0, 0), ry=math.pi / 2)][:1]
        for x in (-.82, .82):
            out += [kit.lathe([(.12, 0), (.12, .03), (.10, .035)], CHROME, 14, (x, .72, L2 - .035), 'z'), kit.lathe([(.10, .0), (.06, .035), (1e-4, .04)], look('lamp', '#e9eef2'), 14, (x, .72, L2 - .033), 'z')]
        out += [kit.box(.10, .32, .03, look('red', '#7c0f0b'), (s * 1.12, 1.0, -L2 + .035), .01) for s in (-1, 1)]
        out += both(kit.box(.20, .34, .10, BLACK, (W2 + .10, 1.72, L2 + .05), .04)) + both(kit.tube([(W2 - .12, 2.52, L2 - .22), (W2 + .12, 2.40, L2 + .02), (W2 + .12, 2.04, L2 + .05)], .018, BLACK, 5))
        out.append(kit.box(1.9, .26, 3.2, look('satin', '#d8dadb'), (0, 2.92, -1.2), .08))
    if lod == 0:
        seat = look('matte', '#3b4660')
        for k in range(9):
            z = 2.9 - k * .86
            for s in (-1, 1):
                if s < 0 and any(d1 - .5 < z < d0 + .3 for d0, d1 in doors):
                    continue
                out += [kit.box(.84, .10, .42, seat, (s * .74, .86, z), .02), kit.box(.84, .66, .07, seat, (s * .74, .92, z - .22), .02)]
        out += [kit.box(2.3, .02, 11.4, look('matte', '#4a4c4e'), (0, .52, 0), 0), kit.box(2.2, .02, 11.2, look('matte', '#c9c8c2'), (0, 2.68, 0), 0)]
        out += [kit.tube([(x, .5, z), (x, 2.68, z)], .02, look('gloss', '#d2a21e'), 6) for x, z in ((-.5, 3.7), (-.5, 2.5), (-.5, -.6), (-.5, -1.8), (-.5, -3.5), (-.5, -4.6), (.36, 1.2), (.36, -2.4))]
        out += chair(.72, 4.75, look('matte', '#26282b'), .95, .7, .1) + [kit.box(1.05, .5, .5, TRIM, (.62, .72, 5.42), .08)]
        out += [kit.box(.012, 1.94, .03, SEAL, (-W2 - .001, .34, (a + c) / 2), 0) for a, c in doors]
        out += plates_flat(.50, L2 - .02) + [kit.move(q, ry=math.pi) for q in plates_flat(.62, L2 + .004)]
        out += [kit.box(1.5, .5, .012, look('matte', '#131415'), (0, .62, -L2 - .005), .004)]
        out += [kit.tube([(s * .1, 1.03, L2 + .005), (s * .62, 1.30, L2 - .01), (s * .98, 1.52, L2 - .06)], .010, SEAL, 4) for s in (-1, 1)]
    return out, {}


def plates_flat(y, z, w=.52, h=.113):
    return [kit.box(w + .025, h + .02, .012, BLACK, (0, y - .01, z), .003), kit.label(w, h, look('print', '#ffffff', 0, 'plate'), (0, y, z + .0075))]


def spokes(r, m, n=12, at=(0, 0, 0), t=.0035):
    """A light wheel in the plane x = 0."""
    return [kit.tube([(at[0], at[1] + math.sin(a) * r * .97, at[2] + math.cos(a) * r * .97), (at[0], at[1] - math.sin(a) * r * .97, at[2] - math.cos(a) * r * .97)], t, m, 3) for a in np.arange(n // 2) / (n // 2) * math.pi]


def ring(r, t, m, at, n=20, k=6, wide=1.0):
    P = [(at[0], at[1] + math.sin(a) * r, at[2] + math.cos(a) * r) for a in np.arange(n) / n * math.tau]
    o = kit.tube(P, t, m, k, True)
    return kit.move(kit.move(kit.move(o, -at[0], 0, 0), s=(wide, 1, 1)), at[0], 0, 0) if wide != 1 else o


def scooter(lod):
    q = lod > 0
    n = 8 if q else 16
    rub, seat = look('rubber', '#121213'), look('satin', '#17181a')
    out = []
    for z in (.62, -.62):
        out += [ring(.20, .055, rub, (0, .255, z), n, 5 if q else 8), kit.cyl(.155, .05, look('satin', '#a5a9ab'), (-.025, .255, z), n, 'x')]
    side = [(-.80, .50), (-.86, .66), (-.80, .74), (-.42, .77), (-.10, .72), (-.06, .60), (-.16, .42), (-.22, .30), (-.42, .26), (-.62, .36)]
    out.append(kit.prism(kit.rounded(side, .06, 2 if q else 4), PAINT, -.15, .15, 'zy', .05, 1 if q else 3))
    out.append(kit.prism(kit.rounded([(-.84, .74), (-.78, .82), (-.40, .83), (-.14, .80), (-.10, .73), (-.42, .765)], .03, 2), seat, -.135, .135, 'zy', .035, 1 if q else 2))
    out += [kit.box(.34, .07, .52, PAINT, (0, .25, .06), .02), kit.box(.30, .012, .46, seat, (0, .32, .06), 0)]
    leg = kit.box(.42, .66, .05, PAINT, (0, 0, 0), .02 if q else .024, 1 if q else 2)
    out.append(kit.move(kit.move(leg, rx=-.20), 0, .30, .40))
    out.append(kit.prism(kit.rounded([(.42, .44), (.60, .40), (.74, .38), (.84, .34), (.80, .46), (.64, .53), (.50, .56)], .04, 2), PAINT, -.075, .075, 'zy', .025, 1 if q else 2))
    out += [kit.tube([(0, .50, .50), (0, .98, .33)], .035, seat, 6), kit.tube([(s * .07, .26, .62) for s in (1,)] + [(.07, .55, .52)], .018, STEEL, 5), kit.box(.22, .15, .14, PAINT, (0, .92, .34), .05, 1 if q else 2)]
    out += [kit.tube([(-.34, 1.03, .24), (-.1, 1.0, .33), (.1, 1.0, .33), (.34, 1.03, .24)], .016, seat, 5), kit.lathe([(.065, 0), (.05, .03), (1e-4, .04)], look('lamp', '#e9eef2'), 8 if q else 14, (0, .995, .41), 'z')]
    out += [kit.box(.10, .05, .03, look('red', '#7c0f0b'), (0, .62, -.85), .008), kit.box(.17, .12, .01, look('print', '#ffffff', 0, 'plate'), (0, .40, -.86), 0)]
    if not q:
        for s in (-1, 1):
            out += [kit.tube([(s * .25, 1.02, .28), (s * .31, 1.20, .26)], .006, seat, 4), kit.ball(1, seat, (s * .33, 1.22, .26), 10, 6, (.055, .038, .014))]
        out += [kit.cyl(.045, .36, look('steel', '#5e6264'), (.17, .30, -.78), 10, 'z', bev=.01), kit.box(.12, .16, .40, look('satin', '#2a2c2e'), (.12, .22, -.62), .04, 2), kit.box(.36, .28, .32, look('satin', '#1d1f22', RACK), (0, .84, -.80), .05, 2), kit.tube([(-.06, .30, -.1), (-.14, .02, -.16)], .012, STEEL, 5)]
    return out, {}


def motorbike(lod):
    q = lod > 0
    n = 9 if q else 20
    rub, dark = look('rubber', '#121213'), look('satin', '#1b1c1e')
    out = []
    for z, w in ((.74, .058), (-.70, .075)):
        out += [ring(.265, w, rub, (0, .32, z), n, 5 if q else 8), ring(.215, .022, look('satin', '#2b2d30'), (0, .32, z), n, 4), kit.cyl(.045, .12, STEEL, (-.06, .32, z), 8, 'x')]
        out += [kit.cyl(.135, .006, look('steel', '#9aa0a4'), (.055, .32, z), 8 if q else 16, 'x')]
        if not q:
            for k in range(5):
                out.append(kit.move(kit.box(.025, .20, .030, look('satin', '#2b2d30'), (0, .02, 0), .005), 0, .32, z, rx=k * math.tau / 5))
    out.append(kit.prism(kit.rounded([(-.02, .80), (.10, .98), (.30, 1.0), (.44, .90), (.42, .78), (.16, .74)], .06, 2 if q else 4), PAINT, -.15, .15, 'zy', .06, 1 if q else 3))
    out.append(kit.prism(kit.rounded([(-.02, .80), (-.30, .79), (-.72, .90), (-.80, .96), (-.62, .93), (-.36, .87), (-.04, .87)], .03, 2), look('matte', '#141416'), -.12, .12, 'zy', .035, 1 if q else 2))
    out.append(kit.prism(kit.rounded([(-.40, .78), (-.80, .93), (-.92, .95), (-.80, .84), (-.52, .68)], .03, 2), PAINT, -.09, .09, 'zy', .03))
    out += [kit.box(.30, .36, .42, look('steel', '#6a6f72'), (0, .32, .10), .05, 1 if q else 2), kit.box(.22, .24, .20, look('satin', '#2b2d30'), (0, .58, .22), .03, 1, rx=.3), kit.tube([(0, .86, .46), (0, .42, .34), (0, .30, .02), (0, .34, -.28)], .032, dark, 6)]
    out += [kit.tube([(s * .085, .32, .74), (s * .085, .98, .47)], .024, STEEL if not q else dark, 6) for s in (-1, 1)] + [kit.tube([(s * .07, .36, -.10), (s * .08, .32, -.70)], .022, dark, 5) for s in (-1, 1)]
    out += [kit.tube([(-.38, 1.06, .32), (-.14, 1.02, .44), (.14, 1.02, .44), (.38, 1.06, .32)], .015, dark, 5), kit.ball(.09, dark, (0, .94, .56), 8 if q else 14, 5 if q else 8, (1, 1, .9)), kit.lathe([(.075, 0), (.05, .02), (1e-4, .025)], look('lamp', '#e9eef2'), 8 if q else 14, (0, .94, .625), 'z')]
    out += [kit.tube(kit.curve([(.12, .60, .30), (.16, .30, .30), (.16, .24, 0), (.17, .30, -.4)], 2 if q else 4), .024, CHROME, 6), kit.tube([(.17, .30, -.36), (.18, .40, -.84)], [.036, .048], look('steel', '#7d8285'), 6 if q else 10)]
    out += [kit.box(.09, .04, .03, look('red', '#7c0f0b'), (0, .90, -.92), .008), kit.box(.17, .12, .01, look('print', '#ffffff', 0, 'plate'), (0, .66, -.98), 0), kit.tube([(0, .92, -.82), (0, .70, -.965)], .022, dark, 5), kit.box(.12, .02, .26, dark, (0, .60, .74), .008)]
    if not q:
        for s in (-1, 1):
            out += [kit.tube([(s * .26, 1.05, .38), (s * .32, 1.22, .36)], .006, dark, 4), kit.ball(1, dark, (s * .34, 1.24, .36), 10, 6, (.055, .038, .014))]
        out += [kit.box(.30 - k * .012, .012, .24, look('steel', '#8d9296'), (0, .52 + k * .035, .20), 0, rx=.3) for k in range(6)]
    return out, {}


def bicycle(lod, basket=False):
    q = lod > 0
    n = 12 if q else 26
    dark, m = look('satin', '#1b1c1e'), look('paint')
    out = []
    for z in (.52, -.52):
        out += [ring(.325, .016 if q else .017, look('rubber', '#141415'), (0, .345, z), n, 4 if q else 6)]
        if not q:
            out += [ring(.303, .008, look('steel', '#b4b8ba'), (0, .345, z), n, 4)] + spokes(.30, look('steel', '#b4b8ba'), 14, (0, .345, z), .0022)
        out.append(kit.cyl(.022, .08, STEEL, (-.04, .345, z), 6, 'x'))
    t = lambda a, b2, r=.016, k=m: kit.tube([a, b2], r, k, 5 if q else 7)
    bb, seat, head, fork = (0, .29, -.06), (0, .84, -.24), (0, .86, .33), (0, .345, .52)
    rear = (0, .345, -.52)
    if basket:  # a hire bike: one low thick tube, mudguards, a basket
        out += [t(bb, head, .028), t(bb, seat, .022)]
    else:
        out += [t(bb, head, .019), t(bb, seat, .017), t((0, .76, -.21), (0, .82, .32), .016)]
    out += [t((s * .05, *rear[1:]), bb, .010) for s in (-1, 1)] + [t((s * .05, *rear[1:]), (0, .74, -.21), .009) for s in (-1, 1)] + [t((s * .05, *fork[1:]), (0, .74, .37), .012) for s in (-1, 1)]
    out += [t((0, .74, .37), (0, .98, .29), .015, dark), t(seat, (0, .94, -.28), .012, STEEL), kit.prism(kit.rounded([(-.42, .95), (-.40, .99), (-.16, .97), (-.14, .95)], .015, 2), dark, -.07, .07, 'zy', .02)]
    out += [kit.tube([(-.30, 1.0, .18), (-.22, 1.0, .29), (.22, 1.0, .29), (.30, 1.0, .18)], .012, dark, 5), kit.cyl(.09, .012, dark, (.035, .29, -.06), 8 if q else 16, 'x')]
    if not q:
        out += [t((.06, .29, -.06), (.06, .14, .02), .010, STEEL), t((-.06, .29, -.06), (-.06, .44, -.14), .010, STEEL), kit.box(.09, .02, .07, dark, (.11, .125, .02), .004), kit.box(.09, .02, .07, dark, (-.11, .43, -.14), .004), t((.04, .335, -.52), (.04, .375, -.06), .005, dark)]
    if basket:
        out += [kit.box(.34, .22, .24, look('iron', '#8b9094'), (0, .84, .50), .02), kit.box(.30, .01, .20, HOLE, (0, 1.062, .50), 0), kit.box(.10, .30, .03, look('paint2'), (0, .38, -.66), .008)]
    return out, {}


def veiled(lod):
    """A car under a cloth."""
    D = sedan()
    b = Body(D, 1)
    c = Cabin(b, D['cabin'])
    src = b.build(lambda k, j, p: PAINT, lambda x, z: PAINT) + c.build(clear=False)
    m = kit.Mesh(src, 60)
    bvh = kit.BVHTree.FromPolygons([kit.Vector(v) for v in m.p], [(i, i + 1, i + 2) for i in range(0, len(m.p), 3)])
    for o in src:
        bpy.data.objects.remove(o)
    X = np.array([0, .16, .34, .50, .62, .72, .80, .86, .91, .955, .995, 1.03])
    X = np.concatenate([-X[::-1][:-1], X])
    Z = np.linspace(-2.46, 2.46, 58)
    H = np.array([[(lambda h: h[0].y if h[0] is not None else .10)(bvh.ray_cast(kit.Vector((x, 4, z)), kit.Vector((0, -1, 0)))) for x in X] for z in Z])
    G = H.copy()
    for _ in range(26):  # cloth spans hollows and rounds off edges
        a = np.pad(G, 1, mode='edge')
        s = (a[:-2, 1:-1] + a[2:, 1:-1] + a[1:-1, :-2] + a[1:-1, 2:]) / 4
        G = np.maximum(H + .012, s * .996)
    edge = np.abs(X)[None, :] > .9
    fold = np.sin(Z[:, None] * 9 + np.sin(Z[:, None] * 2.3) * 2) * .018 + np.sin(X[None, :] * 7 + Z[:, None] * 5) * .008
    G = np.where(G < .9, G, G + fold * .5)
    G[:, 0] = G[:, -1] = .06
    G[0, :] = G[-1, :] = .06
    rows = [[(x + (fold[i, j] * 1.6 * np.sign(x) if edge[0, j] else 0), G[i, j], z) for j, x in enumerate(X)] for i, z in enumerate(Z)]
    o = surface(rows, lambda i, j: look('cloth', '#9b9d99'), False, True)
    kit.thin(o, {0: .8, 1: .32, 2: .09}[lod])
    out = [o]
    for za in (1.40, -1.40):
        for s in (-1, 1):
            out.append(kit.cyl(.30, .16, look('rubber', '#101011'), (s * .80 - .08, .30, za), 8, 'x'))
    return out, {}


FIGURES = {n: (lambda lod, n=n: passenger(n, lod)) for n in PASSENGER}
FIGURES |= {'van': delivery, 'truck': lorry, 'pickup': truckster, 'bus': bus, 'scooter': scooter, 'motorbike': motorbike, 'bicycle': bicycle, 'hirebike': lambda lod: bicycle(lod, True), 'veiled': veiled}

def build(name):
    out = {}
    for lod in range(3):
        kit.reset()
        objs, extra = FIGURES[name](lod)
        m = kit.Mesh(objs, 32)
        m.shade(28 if lod == 0 else 16, .7, True)
        # Where the light cannot reach at all the picture would be a hole; daylight always finds a way.
        m.ao = .12 + .88 * m.ao
        r, ix, s = kit.arrays(m)
        out[f'{name}_{lod}'] = (r, ix, {'s': s, **extra})
        print(name, lod, 'tris', m.tris, 'verts', len(r))
    return out, None


def show(name, path):
    k = {'bus': 2.1, 'truck': 1.5, 'van': 1.25, 'scooter': .5, 'motorbike': .52, 'bicycle': .5, 'hirebike': .5, 'pickup': 1.1}.get(name, 1)
    for tail, eye, sun in (('', (3.6, 1.5, 4.9), (.8, .25, .9)), ('-b', (-4.4, 1.9, -4.4), (.8, .25, -2.2))):
        kit.reset()
        objs, _ = FIGURES[name](0)
        kit.preview(objs, path.replace('.png', tail + '.png'), tuple(v * k for v in eye), (0, .62 * k, 0), 46, (1300, 760), sun)
