"""The real land around the Alps, Monument Valley and Rio tracks, from open data.

    python3 art/fetch_alps.py; python3 art/fetch_places.py      once, download the sources
    blender -b --factory-startup --python art/relief.py -- alps|monument|rio

Sources: alps swisstopo (swissALTI3D, SWISSIMAGE); monument USGS (3DEP, NAIP); rio Copernicus (DEM GLO-30, Sentinel-2).
Writes to public/models: <id>.bin (GRID x GRID heights, Uint16, 0.05 m steps from -200 m), <id>-w.bin (forest, Uint8),
<id>-c.webp (colour) and <id>-n.webp (x and z of the normal, light in blue).
World: a square of SIZE metres; LOOK turns it so that the best view stands ahead of the start.
"""
import json
import math
import sys
import time
from pathlib import Path

import bpy
import numpy as np
import OpenImageIO as oiio

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'art'))
ID = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'alps'
OUT, GEO = ROOT / 'public/models', ROOT / 'art/geo'
SIZE, GRID, N = 11200., 760, 4096
CELL = SIZE / N
# own: the ground inside this ring is the game's; keep: how much of the real small shapes stay there; tree: highest woods, m
P = {
    'alps': dict(sun=.52, floor=((500, 900), 30), own=(480, 1500), base=16., tree=620, contrast=1.12),
    'monument': dict(sun=.42, floor=((300, 1500), 40), own=(560, 900), base=0., tree=0, contrast=1.10),
    'rio': dict(sun=.75, floor=None, own=(480, 1000), base=0., tree=900, contrast=1.15, photo=(.6, .75)),
}[ID]
SUN_H = P['sun']
T0 = time.time()
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
say = lambda *a: print('RELIEF', round(time.time() - T0, 1), *a, flush=True)

def sample(F, x, y):
    x, y = np.clip(x, 0, F.shape[1] - 1.01), np.clip(y, 0, F.shape[0] - 1.01)
    i, j = x.astype(np.int32), y.astype(np.int32)
    f, g = (x - i).astype(np.float32), (y - j).astype(np.float32)
    if F.ndim == 3:
        f, g = f[..., None], g[..., None]
    return (F[j, i] * (1 - f) + F[j, i + 1] * f) * (1 - g) + (F[j + 1, i] * (1 - f) + F[j + 1, i + 1] * f) * g


def blur(F, k):
    for axis in (0, 1):
        s = np.cumsum(np.pad(F, [(k + 1, k) if a == axis else (0, 0) for a in range(F.ndim)], mode='edge'), axis, dtype=np.float64)
        n = 2 * k + 1
        F = ((s[n:] - s[:-n]) if axis == 0 else (s[:, n:] - s[:, :-n])) / n
    return F.astype(np.float32)


def world(n):
    a = ((np.arange(n) + .5) / n - .5) * SIZE
    return np.meshgrid(a, a)


def turned(X, Z, turn):
    """Game metres to metres east and north; the game direction (cos t, sin t) points to the bearing t + turn."""
    s, c = math.sin(turn), math.cos(turn)
    return X * s + Z * c, X * c - Z * s


def alps(X, Z):
    centre, peak = (2621200., 1094500.), (2617060., 1091660.)
    turn = math.atan2(peak[0] - centre[0], peak[1] - centre[1]) - math.radians(-20)
    # mosaic at 2 m; row 0 is the south edge
    E0, N0, K = 2613000, 1086000, 17
    hh = np.full((K * 500, K * 500), np.nan, np.float32)
    cc = np.zeros((K * 500, K * 500, 3), np.float32)
    for f in GEO.glob('*.tif'):
        kind, tile = f.stem.split('_')
        e, n = (int(v) * 1000 for v in tile.split('-'))
        i, j = (e - E0) // 1000 * 500, (n - N0) // 1000 * 500
        if not (0 <= i < K * 500 and 0 <= j < K * 500):
            continue
        a = oiio.ImageInput.open(str(f)).read_image(oiio.FLOAT)[:500, :500][::-1]
        if kind == 'h':
            hh[j:j + 500, i:i + 500] = np.where(a[..., 0] > 100, a[..., 0], np.nan)
        else:
            cc[j:j + 500, i:i + 500] = a[..., :3]
    say('tiles', np.isnan(hh).mean().round(2))
    # beyond the data (Italy, corners): carry the nearest heights on, falling away
    small = hh[5::10, 5::10].copy()
    while np.isnan(small).any():
        s = np.pad(small, 1, mode='edge')
        around = np.stack([s[1 + a:s.shape[0] - 1 + a, 1 + b:s.shape[1] - 1 + b] for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b])
        small = np.where(np.isnan(small), np.where(np.isnan(around).all(0), np.nan, np.nansum(around, 0) / np.maximum((~np.isnan(around)).sum(0), 1) - 6), small)
    big = np.repeat(np.repeat(small, 10, 0), 10, 1)
    hole = np.isnan(hh)
    hh = np.where(hole, big, hh)
    east, north = turned(X, Z, turn)
    px, py = (centre[0] + east - E0) / 2 - .5, (centre[1] + north - N0) / 2 - .5
    return sample(hh, px, py), sample(cc, px, py), sample(hole.astype(np.float32), px, py), sample((cc.sum(-1) == 0).astype(np.float32), px, py)


read = lambda f: oiio.ImageInput.open(str(f)).read_image(oiio.FLOAT)


def monument(X, Z):
    from fetch_places import MONUMENT, SIDE, T

    def photo(i, j):
        """The service darkens a band along two sides of every picture; its own neighbours tell by how much."""
        a = read(GEO / f'monument/c_{i}_{j}.tif')[..., :3].copy()
        mask = np.zeros(a.shape[:2], bool)
        for axis in (0, 1):
            m = a.mean((1 - axis, 2))
            k = 850 + int(np.argmin(np.diff(m[850:990])))
            side = np.zeros(len(m), bool)
            side[k + 1:] = m[k + 1:k + 30].mean() < m[k - 30:k].mean() * .9
            mask |= side[:, None] if axis == 0 else side[None]
        if mask.any():
            edge = blur(mask.astype(np.float32), 24)
            a[mask] *= a[~mask & (edge > .02)].mean(0) / a[mask & (edge < .98)].mean(0)
        return a
    big = {k: np.concatenate([np.concatenate([(read(GEO / f'monument/h_{i}_{j}.tif') if k == 'h' else photo(i, j)) for i in range(T)], 1) for j in range(T)], 0) for k in 'hc'}
    # seams between flights run along rows and columns: bring every line to the smooth course of the medians
    for axis in (0, 1):
        c = np.moveaxis(big['c'], axis, 0)
        line = np.median(c[:, ::7], 1)
        k = 700
        wide = np.pad(line, ((k, k), (0, 0)), 'edge').cumsum(0)
        c *= ((wide[2 * k:] - wide[:-2 * k]) / (2 * k) / np.maximum(line, .02))[:, None]
    # flights of different years have different colours: one tone over the whole valley
    low = blur(blur(big['c'][::10, ::10], 40), 40)
    even = (low.mean((0, 1)) * np.array([1.08, .96, .88], np.float32) / np.maximum(low, .05))**.8
    big['c'] = big['c'] * np.repeat(np.repeat(even, 10, 0), 10, 1)
    east, north = turned(X, Z, math.radians(TURN['monument']))
    at = lambda F: sample(F, (east / SIDE + .5) * F.shape[1] - .5, (.5 - north / SIDE) * F.shape[0] - .5)
    zero = np.zeros_like(X, np.float32)
    say('data', big['h'].shape, big['c'].shape, 'heights', big['h'].min(), big['h'].max())
    return at(big['h'][..., 0]), at(big['c'][..., :3]), zero, zero


def rio(X, Z):
    from cog import window
    from fetch_places import RIO
    lat, lon = RIO
    east, north = turned(X, Z, math.radians(TURN['rio']))
    dem, n = read(GEO / 'rio/h.tif')[..., 0], 3600
    la, lo = lat + north / 110750, lon + east / (111320 * math.cos(math.radians(lat)))
    H = sample(dem, (lo + 44) * n - .5, (-22 - la) * n - .5)
    scene, keep = json.loads((GEO / 'rio/scene.json').read_text()), GEO / 'rio/photo.npy'
    # UTM 23 south of the centre
    a, e2, k0, p, l = 6378137., .00669438, .9996, math.radians(lat), math.radians(lon + 45)
    nu, t, c, A = a / math.sqrt(1 - e2 * math.sin(p)**2), math.tan(p)**2, e2 / (1 - e2) * math.cos(p)**2, l * math.cos(p)
    M_ = a * ((1 - e2 / 4 - 3 * e2**2 / 64) * p - (3 * e2 / 8 + 3 * e2**2 / 32) * math.sin(2 * p) + 15 * e2**2 / 256 * math.sin(4 * p))
    E = 500000 + k0 * nu * (A + (1 - t + c) * A**3 / 6)
    No = 1e7 + k0 * (M_ + nu * math.tan(p) * (A * A / 2 + (5 - t + 9 * c) * A**4 / 24))
    tf, r = scene['transform'], 850
    col, row = int((E - tf[2]) / 10) - r, int((tf[5] - No) / 10) - r
    if not keep.exists():
        np.save(keep, window(scene['url'], col, row, 2 * r, 2 * r))
    g = l * math.sin(p)  # grid north against true north
    ge, gn = east * math.cos(g) - north * math.sin(g), east * math.sin(g) + north * math.cos(g)
    C = sample(np.load(keep).astype(np.float32) / 255, (E + ge - tf[2]) / 10 - col - .5, (tf[5] - No - gn) / 10 - row - .5)
    zero = np.zeros_like(X, np.float32)
    say('data', scene['id'], 'heights', H.min(), H.max())
    return H, C, zero, zero


TURN = {'monument': 90, 'rio': 0}
X, Z = world(N)
H, C, out, nophoto = globals()[ID](X, Z)
say('sampled', 'centre height', H[N // 2, N // 2])

# The track lies on ground of its own: near it only the small shapes of the real ground remain.
R = np.hypot(X, Z)
floor = float(np.percentile(H[(R > P['floor'][0][0]) & (R < P['floor'][0][1])], P['floor'][1])) if P['floor'] else 0.
real = H - floor
near = P['base'] + np.clip((real - blur(real, 60)) * .5, -8, 10)
own = smooth(P['own'][1], P['own'][0], R + 120 * np.sin(np.arctan2(Z, X) * 3 + 1))
if ID == 'rio':  # the game's own shore near the road, open sea below the water plane
    near, real = near * 0, real - 6 * smooth(4, 1, real)
H = near * own + np.maximum(real, real * .35 - 10) * (1 - own)
say('floor', floor, 'top', H.max())

gz, gx = np.gradient(H, CELL)
ny = 1 / np.sqrt(1 + gx * gx + gz * gz)
nx, nz = -gx * ny, -gz * ny

# where the sun stood when the photo was taken: the direction that explains brightness best
lin = np.where(C <= .04045, C / 12.92, ((C + .055) / 1.055)**2.4)
lum = lin @ np.array([.21, .72, .07], np.float32)
rz, rx = np.gradient(real, CELL)
rny = 1 / np.sqrt(1 + rx * rx + rz * rz)
pick = (np.random.default_rng(1).random((N, N)) < .01) & (out < .01) & (lum < .35) & (rny < .93)
A = np.stack([-rx[pick] * rny[pick], rny[pick], -rz[pick] * rny[pick]], 1)
b = lum[pick] / lum[pick].mean()
best = max(((np.corrcoef(np.maximum(A @ np.array([math.cos(a) * math.cos(h), math.sin(h), math.sin(a) * math.cos(h)]), 0), b)[0, 1], a, h) for a in np.arange(-3.14, 3.14, .1) for h in (.6, .75, .9, 1.05)))
if 'photo' in P:
    best = (1., *P['photo'])
say('photo sun', 'corr', round(float(best[0]), 2), 'game angle', math.degrees(best[1]).__round__(), 'height', math.degrees(best[2]).__round__())
SUN = (best[1], SUN_H)
s = np.array([math.cos(best[1]) * math.cos(best[2]), math.sin(best[2]), math.sin(best[1]) * math.cos(best[2])])
shade = .32 + np.maximum(-rx * rny * s[0] + rny * s[1] - rz * rny * s[2], 0)
flat = lin * np.clip((.32 + s[1]) / blur(shade, 1), .6, 1.9)[..., None]  # most of the photo's own shading taken out
bright = smooth(.30, .55, lum)[..., None]
C = lin * (.45 + .55 * bright) + flat * (.55 - .55 * bright)
grey = C @ np.array([.21, .72, .07], np.float32)
C = np.clip(grey[..., None] + (C - grey[..., None]) * P['contrast'], 0, 1)

# no photo there: bare rock, snow higher up
void = blur((nophoto > 0).astype(np.float32), 6)[..., None]
bare = np.array([.20, .19, .18], np.float32) * (1 - (k := smooth(1000, 1350, real + 500 * (rny - .7))[..., None])) + .72 * k
C = C * (1 - void) + bare * void

# light of the game's sun
low = H[::2, ::2]
n, cell = N // 2, CELL * 2
lit = np.ones((n, n), np.float32)
yy, xx = np.mgrid[:n, :n].astype(np.float32)
t = 1.5
while t < 520:
    h = sample(low, xx + math.cos(SUN[0]) * t, yy + math.sin(SUN[0]) * t)
    lit = np.minimum(lit, np.clip(.5 - (h - low - t * cell * math.tan(SUN[1])) / (4 + t * .8), 0, 1))
    t *= 1.13
wide = np.clip(.9 + (low - blur(low, 40)) / 260 + (low - blur(low, 8)) / 60, .5, 1)
light = np.repeat(np.repeat((blur(lit, 1) * .60 + .40) * wide, 2, 0), 2, 1)
say('light')

# real woods: dark green, not on cliffs, below the tree line
green = C[..., 1] - np.maximum(C[..., 0], C[..., 2])
wood = blur(((lum < .075) & (green > (.002 if ID == 'rio' else -.004)) & (H > (4 if ID == 'rio' else -1e9)) & (rny > .62)).astype(np.float32), 5) * (real < P['tree']) * (void[..., 0] < .5)
say('wood share', float((wood > .5).mean()))


def save(name, A, q):
    h, w = A.shape[:2]
    im = bpy.data.images.new(name, w, h)
    im.colorspace_settings.name = 'Non-Color'
    a = np.ones((h, w, 4), np.float32)
    a[..., :3] = np.clip(A, 0, 1)
    im.pixels.foreach_set(a.ravel())
    s = bpy.context.scene.render.image_settings
    s.file_format, s.color_mode, s.quality = 'WEBP', 'RGB', q
    bpy.context.scene.view_settings.view_transform = 'Raw'
    im.save_render(str(OUT / name), scene=bpy.context.scene)


save(f'{ID}-c.webp', np.where(C <= .0031308, C * 12.92, 1.055 * np.maximum(C, 1e-6)**(1 / 2.4) - .055), 84)
half = lambda F: (F[::2, ::2] + F[1::2, ::2] + F[::2, 1::2] + F[1::2, 1::2]) / 4
save(f'{ID}-n.webp', np.stack([half(nx) * .5 + .5, half(nz) * .5 + .5, half(light)], -1), 90)
q = np.arange(GRID) / (GRID - 1) * (N - 1)
qx, qy = np.meshgrid(q, q)
# ridges must survive the coarse grid: take the mean pulled towards the highest point nearby
low = blur(H, 3)
grid = sample(low + np.maximum(H - low, 0) * .5, qx, qy)
np.clip((grid + 200) / .05, 0, 65535).astype('<u2').tofile(OUT / f'{ID}.bin')
(sample(wood, qx, qy) * 255).astype('u1').tofile(OUT / f'{ID}-w.bin')
say('done', 'sun', SUN)
