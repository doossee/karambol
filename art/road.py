"""Pictures for the road shader (public/client/roadmat.js), all drawn from numbers.

    blender -b --factory-startup --python art/road.py -- [agg] [decals] [noise]

Writes to public/assets, all three wrap or end in neutral grey, so no seams appear in their mips:
road-agg.jpg     1024, stones and binder of asphalt, AGG metres wide. R: sqrt(brightness / mean) / 2, GB: normal along u and v.
road-decals.jpg  2048, 4 x 4 marks of CELL metres. R: brightness / 2 (.5 changes nothing), GB: normal.
road-noise.jpg   512, R: large soft spots, G: finer ones, B: streaks along u; mean .5.
"""
import math
import sys
import time
from pathlib import Path

import numpy as np
import OpenImageIO as oiio

OUT = Path(__file__).resolve().parents[1] / 'public/assets'
WHAT = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
AGG, CELL = 2.6, 3.0
T0 = time.time()
say = lambda *a: print('ROAD', round(time.time() - T0, 1), *a, flush=True)


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def save(name, rgb, quality):
    h, w = rgb.shape[:2]
    a = (np.clip(rgb, 0, 1) * 255 + .5).astype(np.uint8)
    path = OUT / name
    if path.is_symlink():
        path.unlink()
    f = oiio.ImageOutput.create(str(path))
    spec = oiio.ImageSpec(w, h, 3, 'uint8')
    spec.attribute('Compression', f'jpeg:{quality}')
    spec.attribute('jpeg:subsampling', '4:4:4')
    f.open(str(path), spec)
    f.write_image(a)
    f.close()
    say(name, path.stat().st_size // 1024, 'KB')


# Rows of a picture run down and v runs up, so the slope along v changes its sign.
def normals(H, per_px, wrap=True):
    if wrap:
        gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * per_px)
        gy = (np.roll(H, 1, 0) - np.roll(H, -1, 0)) / (2 * per_px)
    else:
        gy, gx = np.gradient(H, per_px)
        gy = -gy
    l = np.sqrt(gx * gx + gy * gy + 1)
    return -gx / l * .5 + .5, -gy / l * .5 + .5


def half(A):
    return (A[::2, ::2] + A[1::2, ::2] + A[::2, 1::2] + A[1::2, 1::2]) / 4


def blur(A, s):
    n = A.shape[0]
    f = np.fft.fftfreq(n)
    k = np.exp(-2 * (math.pi * s) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2))
    return np.fft.ifft2(np.fft.fft2(A) * k).real.astype(np.float32)


# Noise that wraps: random phases, waves from `lo` to `hi` per side, falling with their number to the power `fall`.
def waves(rng, n, lo, hi, fall, stretch=1.):
    f = np.fft.fftfreq(n) * n
    r = np.hypot(f[None, :] * stretch, f[:, None])
    a = np.where((r >= lo) & (r <= hi), np.maximum(r, 1) ** -fall, 0)
    A = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * a).real
    return ((A - A.mean()) / A.std()).astype(np.float32)


# Broken stones: every square of a jittered grid holds one with five flat sides. Gives how far inside it a pixel lies (1 at the edge) and its number.
def stones(rng, n, cells, small, large, jitter=.85):
    g = n / cells
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) + .5
    cx, cy = (x // g).astype(np.int32), (y // g).astype(np.int32)
    q = rng.random((8, cells, cells)).astype(np.float32)
    best, num = np.full((n, n), 9, np.float32), np.zeros((n, n), np.int32)
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            i, j = (cx + ox) % cells, (cy + oy) % cells
            dx = x - (cx + ox + .5 + (q[0, j, i] - .5) * jitter) * g
            dy = y - (cy + oy + .5 + (q[1, j, i] - .5) * jitter) * g
            r = (small + (large - small) * q[2, j, i] ** 1.6) * g
            d = np.zeros_like(best)
            for k in range(5):
                a = q[3, j, i] * 6.283 + k * 1.2566 + (q[4 + k % 4, j, i] - .5) * .7
                d = np.maximum(d, (dx * np.cos(a) + dy * np.sin(a)) / (r * (.78 + .5 * q[4 + (k + 1) % 4, j, i])))
            near = d < best
            best = np.where(near, d, best)
            num = np.where(near, j * cells + i, num)
    return best, num


def aggregate():
    n = 2048
    rng = np.random.default_rng(41)
    mm = AGG * 1000 / n
    H = np.zeros((n, n), np.float32)
    L = np.full((n, n), .062, np.float32) * np.exp(waves(rng, n, 200, 900, .2) * .22)
    for cells, small, large, cover, top, hue in ((430, .22, .60, .62, .6, .30), (215, .30, .62, .74, 1.5, .36), (118, .34, .56, .30, 2.1, .30)):
        d, k = stones(rng, n, cells, small, large)
        q = rng.random((4, cells * cells)).astype(np.float32)
        lum = .150 * np.exp((q[0] + q[1] + q[2] - 1.5) * 2 * hue)
        lum = np.where(q[3] > .955, .36, np.where(q[3] < .10, .075, lum))
        on = (rng.random(cells * cells) < cover)[k]
        body = (1 - smooth(.70, 1.02, d)) * on
        H = np.maximum(H, body * top * (.75 + .5 * q[1][k]))
        film = smooth(.95, .72, d + waves(rng, n, 90, 500, .5) * .10) * on
        L = L * (1 - film) + film * lum[k]
        say('stones', cells)
    L *= np.exp(waves(rng, n, 300, 1000, 0) * .10)
    H = blur(H + waves(rng, n, 120, 900, .4) * .10, .9)
    # Hollows see less sky.
    L *= .72 + .28 * smooth(-.6, .4, H - blur(H, 7))
    nx, ny = normals(H, mm)
    L = half(L)
    save('road-agg.jpg', np.stack([np.sqrt(L / L.mean()) / 2, half(nx), half(ny)], -1), 90)


def noise():
    n = 512
    rng = np.random.default_rng(7)
    put = lambda A: np.clip(.5 + A * .17, 0, 1)
    save('road-noise.jpg', np.stack([put(waves(rng, n, 3, 60, 1.9)), put(waves(rng, n, 10, 200, 1.35)), put(waves(rng, n, 5, 180, 1.2, 7.))], -1), 92)


class Mark:
    """One cell of the decal sheet: V multiplies the road's brightness, H is relief in mm. u runs along the road, v across it, metres."""

    def __init__(self, seed):
        self.n = n = 1024
        self.m = CELL / n
        self.rng = np.random.default_rng(seed)
        self.v, self.u = (np.mgrid[0:n, 0:n].astype(np.float32) + .5) * self.m
        self.v = CELL - self.v
        self.V, self.H = np.ones((n, n), np.float32), np.zeros((n, n), np.float32)

    def wob(self, lo, hi, fall=1.2):
        return waves(self.rng, self.n, lo, hi, fall)

    def mul(self, mask, v):
        self.V *= 1 + mask * (v - 1)

    # A ragged line between two points: every half of it is pushed aside a little. `soft` rounds its corners.
    def ragged(self, a, b, push=.13, deep=7, soft=0):
        p = [np.array(a, float), np.array(b, float)]
        for k in range(deep):
            q = [p[0]]
            for s, e in zip(p, p[1:]):
                d = e - s
                q += [(s + e) / 2 + np.array([-d[1], d[0]]) * self.rng.normal(0, push * (.6 if k < 2 else 1)), e]
            p = q
        p = np.array(p)
        for _ in range(soft):
            p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
        return p

    # Distance to a line of points, metres, right up to `reach`.
    def line(self, p, reach=.12):
        D = np.full_like(self.V, 9)
        L = np.zeros_like(D)
        total = 0
        for s, e in zip(p, p[1:]):
            lo, hi = np.minimum(s, e) - reach, np.maximum(s, e) + reach
            i0, i1 = [int(np.clip(k / self.m, 0, self.n)) for k in (lo[0], hi[0])]
            j0, j1 = [int(np.clip((CELL - k) / self.m, 0, self.n)) for k in (hi[1], lo[1])]
            d = e - s
            l = math.hypot(*d) or 1e-6
            total += l
            if i0 >= i1 or j0 >= j1:
                continue
            w = (slice(j0, j1), slice(i0, i1))
            x, y = self.u[w] - s[0], self.v[w] - s[1]
            t = np.clip((x * d[0] + y * d[1]) / l / l, 0, 1)
            r = np.hypot(x - d[0] * t, y - d[1] * t)
            near = r < D[w]
            D[w] = np.where(near, r, D[w])
            L[w] = np.where(near, total - l + t * l, L[w])
        return D, L, total

    def crack(self, a, b, wide=.0065, push=.13, dark=.20, thin=.25):
        p = self.ragged(a, b, push)
        D, L, total = self.line(p)
        w = wide * (thin + (1 - thin) * np.maximum(0, np.sin(np.clip(L / total, 0, 1) * math.pi)) ** .6) * (1 + .35 * self.wob(20, 200, .6))
        k = smooth(w + .0035, w - .0035, D)
        self.mul(smooth(.055, .0, D) * .5, .84)
        self.mul(k, dark)
        self.H -= 5 * smooth(w + .008, 0, D)
        return p

    def tar(self, p, wide=.024):
        D, L, total = self.line(p, .2)
        w = wide * (1 + .28 * self.wob(4, 40, .8)) * smooth(0, .10, np.minimum(L, total - L))
        k = smooth(w + .005, w - .005, D)
        self.mul(k, .30)
        self.H += 2.2 * smooth(w + .012, w - .014, D)
        return k

    # Cells of dried mud: cracks between nearest and second nearest point.
    def crazed(self, mask, size, wide=.006, dark=.22):
        g = max(3, round(CELL / size))
        c = CELL / g
        i, j = (self.u // c).astype(np.int32), (self.v // c).astype(np.int32)
        q = self.rng.random((3, g, g)).astype(np.float32)
        wu, wv = self.u + self.wob(6, 60, 1.3) * .012, self.v + self.wob(6, 60, 1.3) * .012
        a, b, k = np.full_like(self.V, 9), np.full_like(self.V, 9), np.zeros(self.V.shape, np.int32)
        for oj in (-1, 0, 1):
            for oi in (-1, 0, 1):
                ii, jj = i + oi, j + oj
                r = np.hypot(wu - (ii + .04 + .92 * q[0, jj % g, ii % g]) * c, wv - (jj + .04 + .92 * q[1, jj % g, ii % g]) * c)
                b = np.where(r < a, a, np.minimum(b, r))
                k = np.where(r < a, (jj % g) * g + ii % g, k)
                a = np.minimum(a, r)
        e = (b - a) / 2
        w = wide * mask * (1 + .5 * self.wob(5, 40, 1))
        self.mul(mask, 1 + (q[2].ravel()[k] - .5) * .30)
        self.mul(smooth(w + .004, w - .004, e) * smooth(.05, .3, mask), dark)
        self.mul(smooth(.03, 0, e) * mask * .6, .72)
        self.H += mask * ((q[2].ravel()[k] - .5) * 3 - 4 * smooth(w + .012, 0, e))
        return e, k, q[2].ravel()[k]

    def box(self, u, v, w, h, r=.02, wave=0.):
        x, y = np.abs(self.u - u + self.wob(3, 40, 1.2) * wave) - w / 2 + r, np.abs(self.v - v + self.wob(3, 40, 1.2) * wave) - h / 2 + r
        return np.hypot(np.maximum(x, 0), np.maximum(y, 0)) + np.minimum(np.maximum(x, y), 0) - r

    def done(self):
        nx, ny = normals(blur(self.H, .8), self.m * 1000, False)
        edge = smooth(0, .05, np.minimum.reduce([self.u, self.v, CELL - self.u, CELL - self.v]))
        V = np.clip(1 + (self.V - 1) * edge, 0, 2) / 2
        return np.stack([half(V), half(.5 + (nx - .5) * edge), half(.5 + (ny - .5) * edge)], -1)


def crack_along():
    m = Mark(1)
    p = m.crack((.12, 1.15), (2.88, 1.75), .0075)
    for k, (du, dv) in ((30, (.55, .75)), (62, (.70, -.80)), (92, (.35, .6))):
        m.crack(p[k], p[k] + np.array([du, dv]), .0045, thin=.6)
    m.crack((1.0, 2.6), (2.2, 2.25), .0045)
    return m.done()


def crack_across():
    m = Mark(2)
    p = m.crack((1.35, .10), (1.75, 2.9), .008)
    for k, (du, dv) in ((36, (-.75, .35)), (70, (.85, .30)), (100, (-.5, .3))):
        m.crack(p[k], p[k] + np.array([du, dv]), .0045, thin=.6)
    return m.done()


def tar_along():
    m = Mark(3)
    p = m.ragged((.10, 1.3), (2.9, 1.7), .15, 7, 14)
    m.tar(p)
    m.tar(m.ragged(p[56], p[56] + np.array([.75, .85]), .15, 6, 8), .020)
    m.tar(m.ragged((.7, .35), (1.6, .62), .15, 6, 8), .018)
    return m.done()


def tar_net():
    m = Mark(4)
    p = m.ragged((1.45, .10), (1.6, 2.9), .15, 7, 14)
    m.tar(p, .026)
    m.tar(m.ragged(p[32], (.2, 1.25), .15, 6, 8), .022)
    m.tar(m.ragged(p[80], (2.8, 1.6), .15, 6, 8), .022)
    m.tar(m.ragged(p[100], (.45, 2.6), .15, 6, 8), .018)
    m.crack((2.1, .3), (2.7, 1.1), .004)
    return m.done()


def crazed_spot():
    m = Mark(5)
    r = np.hypot(m.u - 1.5, m.v - 1.5) + m.wob(2, 14, 1.4) * .10
    _, _, q = m.crazed(smooth(1.28, .55, r), .15, .0065)
    hole = smooth(.93, .95, q) * smooth(.9, .5, r)
    m.mul(hole, .60)
    m.H -= 9 * hole
    return m.done()


def crazed_track():
    m = Mark(6)
    r = np.abs(m.v - 1.5 + m.wob(2, 6, 1.3) * .06) / .62
    m.crazed(smooth(1.15, .45, r) * smooth(0, .5, m.u) * smooth(3, 2.4, m.u), .115, .0055)
    return m.done()


def patch(seed, w, h, tone, seam, old):
    m = Mark(seed)
    d = m.box(1.5, 1.5, w, h, .03, .004)
    k = smooth(.004, -.004, d)
    m.mul(k, tone)
    m.mul(k, 1 + .10 * m.wob(3, 30, 1.3))
    if seam:
        t = smooth(.024, .015, np.abs(d) + m.wob(6, 60, 1) * .004)
        m.mul(t, .34 / tone)
        m.H += t * 2 + k * 1.5
    else:
        m.mul(smooth(.011, .004, np.abs(d)), .30)
        m.H += k * 3
    if old:
        m.crack((1.5 - w * .42, 1.2), (1.5 + w * .42, 1.75), .005)
        m.crack((1.45, 1.5 - h * .42), (1.6, 1.5 + h * .3), .005)
        m.mul(smooth(.16, 0, np.abs(d)) * (d > 0), .86)
    return m.done()


def pothole():
    m = Mark(10)
    r = np.hypot((m.u - 1.5) * .8, m.v - 1.5) + m.wob(2, 9, 1.4) * .07
    k = smooth(.66, .645, r)
    m.mul(k, .56)
    m.mul(k, 1 + .12 * m.wob(8, 90, .9))
    m.mul(smooth(.05, .0, np.abs(r - .655)), .66)
    m.mul(smooth(.95, .66, r) * (1 - k), .84)
    m.H += 7 * smooth(.66, .35, r)
    r2 = np.hypot(m.u - 2.45, (m.v - .8) * .9) + m.wob(3, 12, 1.3) * .03
    m.mul(smooth(.23, .215, r2), .5)
    m.H += 5 * smooth(.23, .1, r2)
    return m.done()


def manhole():
    m = Mark(11)
    x, y = m.u - 1.5, m.v - 1.5
    r, a = np.hypot(x, y), np.arctan2(y, x)
    d = m.box(1.5, 1.5, 1.16, 1.16, .02, .003)
    collar = smooth(.004, -.004, d)
    m.mul(collar, .80)
    m.mul(smooth(.018, .008, np.abs(d)), .36)
    iron = smooth(.402, .398, r)
    # Studs in rings, polished on top where wheels touch them.
    ring = np.floor(r / .052)
    num = np.maximum(1, np.round(ring * 6.28))
    stud = smooth(.021, .014, np.hypot((r / .052 % 1 - .5) * .052, ((a / 6.2832 * num) % 1 - .5) * r * 6.2832 / num)) * (r < .268) * (r > .052)
    stud = np.maximum(stud, smooth(.008, .004, np.abs(r - .295)))
    gap = smooth(.012, .006, np.abs(r - .312))
    m.V = m.V * (1 - iron) + iron * (.62 + .50 * stud + .10 * m.wob(4, 60, 1.1))
    m.mul(gap, .16)
    m.mul(smooth(.016, .004, np.abs(r - .405)), .30)
    for q in (0, math.pi):
        m.mul(smooth(.026, .018, np.hypot(x - .24 * math.cos(q + .5), y - .24 * math.sin(q + .5))), .15)
    m.H += iron * (stud * 4 - gap * 7) + collar * 2
    m.mul(smooth(.9, .5, r + m.wob(2, 9, 1.4) * .05) * (1 - iron), .88)
    return m.done()


def gully():
    m = Mark(12)
    d = m.box(1.5, 1.5, .56, .52, .01)
    frame = smooth(.004, -.004, d)
    x, y = m.u - 1.5, m.v - 1.5
    hole = smooth(.004, -.004, m.box(1.5, 1.5, .47, .43, .02)) * smooth(.010, .014, np.abs((x / .062) % 1 - .5) * .062) * smooth(.012, .016, np.abs(y))
    m.V = m.V * (1 - frame) + frame * (.66 + .08 * m.wob(4, 60, 1.1))
    m.mul(hole, .07)
    m.H += frame * 2 - hole * 9
    m.mul(smooth(.03, .0, np.abs(d)) * (1 - frame), .4)
    m.mul(smooth(.75, .1, d + m.wob(2, 10, 1.4) * .08) * (1 - frame), .74)
    return m.done()


def valves():
    m = Mark(13)
    d = m.box(1.2, 1.45, .95, .8, .02, .004)
    m.mul(smooth(.004, -.004, d), .74)
    m.mul(smooth(.014, .006, np.abs(d)), .34)
    r = np.hypot(m.u - 1.05, m.v - 1.45)
    for k, rim, body in ((smooth(.094, .090, r), np.abs(r - .075), .74), (smooth(.004, -.004, m.box(1.42, 1.5, .26, .16, .01)), np.abs(m.box(1.42, 1.5, .22, .12, .01)), .70)):
        m.V = m.V * (1 - k) + k * body
        m.mul(smooth(.007, .003, rim) * k, .2)
        m.H += k * 2.5 - smooth(.007, .003, rim) * k * 4
    m.crack((1.7, 1.5), (2.8, 1.9), .005)
    return m.done()


def oil():
    m = Mark(14)
    big = np.hypot((m.u - 1.4) * .8, m.v - 1.5) + m.wob(2, 14, 1.3) * .09
    m.mul(smooth(.62, .18, big), .62)
    m.mul(smooth(.30, .16, big), .66)
    for _ in range(34):
        u, v = 1.5 + m.rng.normal(0, .55), 1.5 + m.rng.normal(0, .28)
        s = .012 + m.rng.random() ** 3 * .07
        m.mul(smooth(s, s * .5, np.hypot(m.u - u, m.v - v)), .60)
    return m.done()


def ravelled():
    m = Mark(15)
    r = np.hypot((m.u - 1.5) * .72, m.v - 1.5) + m.wob(2, 14, 1.4) * .12
    k = smooth(.95, .45, r) * smooth(-.35, .25, m.wob(8, 120, .9))
    m.mul(k, .74)
    m.mul(k, 1 + .22 * m.wob(60, 300, .2))
    m.H += -5 * k + k * 1.6 * m.wob(40, 260, .3)
    m.mul(smooth(1.15, .8, r) * (1 - k) * .7, 1.12)
    return m.done()


# Spray marks of the pipe layers.
def sprayed():
    m = Mark(16)
    soft = 1 + .10 * m.wob(6, 60, .8)
    paint = np.zeros_like(m.V)
    arrow = [((.4, 1.5), (2.5, 1.55)), ((2.5, 1.55), (2.2, 1.75)), ((2.5, 1.55), (2.22, 1.33)), ((.75, 1.95), (1.05, 2.35)), ((1.05, 1.95), (.75, 2.35)), ((1.5, .75), (1.5, 1.1)), ((1.9, .75), (1.9, 1.1)), ((1.5, .92), (1.9, .92))]
    for a, b in arrow:
        D, _, _ = m.line(m.ragged(a, b, .02, 4), .1)
        paint = np.maximum(paint, smooth(.030, .016, D * soft))
    m.mul(paint * np.clip(.75 + .25 * m.wob(20, 300, .4), 0, 1), 2.6)
    return m.done()


def skids():
    m = Mark(17)
    k = np.zeros_like(m.V)
    for v0 in (.85, 2.15):
        v = v0 + .16 * np.sin(m.u * 1.1 + v0)
        k = np.maximum(k, smooth(.115, .085, np.abs(m.v - v)) * (.72 + .28 * np.cos((m.v - v) * 95)))
    k *= smooth(.05, .7, m.u) * smooth(2.95, 2.0, m.u) * np.clip(.85 + .2 * m.wob(30, 260, .4), 0, 1)
    m.mul(k, .52)
    return m.done()


def decals():
    cells = [crack_along, crack_across, tar_along, tar_net, crazed_spot, crazed_track, lambda: patch(7, 2.55, 1.7, .66, True, False), lambda: patch(8, 1.7, 2.3, 1.20, False, True), pothole, manhole, gully, valves, oil, ravelled, sprayed, skids]
    n = 512
    A = np.zeros((4 * n, 4 * n, 3), np.float32)
    for k, f in enumerate(cells):
        i, j = k % 4, 3 - k // 4
        A[j * n:(j + 1) * n, i * n:(i + 1) * n] = f()
        say('decal', k)
    save('road-decals.jpg', A, 92)


for name, f in (('agg', aggregate), ('decals', decals), ('noise', noise)):
    if not WHAT or name in WHAT:
        f()
