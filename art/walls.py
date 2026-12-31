"""Surfaces of house walls: writes public/models/wall-<name>-c.webp and -n.webp, 1024 px square.

    blender -b --factory-startup --python-exit-code 1 --python art/walls.py -- [preview folder] [name ...]

-c: colour, and in alpha how far the paint of a house tints this spot (mortar and bare ground stay as they are).
-n: x and y of the normal, blue: how much sky the spot sees.
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from grain import blur, bump, cavity, cells, grid, lin, lit, mix, noise, normal, png, srgb, step, webp  # noqa: E402

OUT = Path(__file__).resolve().parents[1] / 'public/models'
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
N = 1024


def masonry(size, rows, cuts, n=N):
    """Lays courses of blocks; cuts(row) gives the upright joints, metres.

    Returns the number of the block, the distance to its upright and level joint, and the place inside it.
    """
    x, y = grid(n)
    x, y = x * size, y * size
    h = size / rows
    row = np.floor(y / h).astype(int)
    who, ex, ox = np.zeros((n, n), int), np.zeros((n, n), np.float32), np.zeros((n, n), np.float32)
    base = 0
    for k in range(rows):
        c = np.asarray(sorted(cuts(k)))
        line = (np.arange(n) + .5) / n * size
        j = np.searchsorted(c, line, 'right') - 1
        left = np.where(j < 0, c[-1] - size, c[j])
        right = np.where(j + 1 >= len(c), c[0] + size, c[(j + 1) % len(c)])
        rows_k = row[:, 0] == k
        who[rows_k] = base + j % len(c)
        ex[rows_k] = np.minimum(line - left, right - line)
        ox[rows_k] = line - left
        base += len(c)
    return who, ex, np.minimum(y - row * h, (row + 1) * h - y), ox, y - row * h, base


def split(size, lo, hi, seed):
    """Random joints of a course, blocks from lo to hi metres long."""
    r = np.random.default_rng(seed)
    n = round(size / ((lo + hi) / 2))
    w = r.uniform(lo, hi, n)
    return (np.cumsum(w) / w.sum() * size + r.random() * hi) % size


def tone(who, count, seed, spread):
    """One random value per block, deviation `spread`."""
    return np.random.default_rng(seed).normal(0, spread, count)[who]


def fissure(n, seed, width):
    """One long wandering crack, `width` pixels wide."""
    f = noise(n, seed, 1, 150, 2.0)
    slope = np.hypot(*np.gradient(f))
    return step(width, 0, np.abs(f) / (slope + 1e-5))


def ashlar():
    """Sawn limestone in courses of 37 cm with thin joints, darkened by city air."""
    size = 4.5
    who, ex, ey, ox, oy, k = masonry(size, 12, lambda r: split(size, .7, 1.35, 40 + r))
    chips = step(1.35, 2.3, noise(N, 5, 10, 160, .9))
    e = np.minimum(ex, ey) - chips * .013
    face = step(.0015, .0075, e + noise(N, 1, 60, 400, .6) * .0008)
    grain = noise(N, 2, 60, 512, .25)
    old = noise(N, 3, 3, 60, 1.2)
    # Shells have left pores along the bed of the stone, in some blocks many and in most none.
    beds = noise(N, 4, 45, 420, .5, stretch=(2.6, 1))
    holes = step(1.5, 2.7, beds + .5 * noise(N, 12, 3, 24, 1)) * np.clip(.25 + tone(who, k, 13, .55), .08, 1)
    h = face * .0045 + tone(who, k, 6, .0011) + (ox - .5) * tone(who, k, 7, .0016) + oy * tone(who, k, 8,
        .003) + grain * .00022 + old * .0005 - holes * .0022
    ao = cavity(h, size)
    v = 1 + tone(who, k, 9, .055) + grain * .018 + old * .035
    c = lin('#d8cbb4') * v[..., None]
    c *= 1 + tone(who, k, 10, .03)[..., None] * np.array([1, 0, -1.4])
    grime = np.clip(.35 * step(.3, 1.8, noise(N, 11, 2, 40, 1.4)) + .5 * holes + .75 * step(.012, 0, e), 0, 1)
    c = mix(c, lin('#7f7566'), grime[..., None] * .75)
    return size, c, np.clip(face + .3, 0, 1), h, ao


def stucco():
    """Painted render: trowel marks, sand grain, fine cracks, mended places and spots where it has come off."""
    size = 4.0
    wave = noise(N, 21, 3, 26, 1.3)
    grain = noise(N, 22, 120, 512, .1)
    lost = noise(N, 23, 3, 200, 1.75) + .11 * noise(N, 24, 40, 300, .6)
    lost = step(2.32, 2.36, lost)
    edge = np.clip(blur(lost, 2.2) * 2, 0, 1) * (1 - lost)
    mend = step(1.55, 1.62, noise(N, 25, 2, 9, 1.6) + .06 * noise(N, 26, 10, 60, 1))
    crack = fissure(N, 27, 1.1) * step(.1, 1.1, noise(N, 28, 1, 5, 1))
    under = noise(N, 29, 20, 300, .7)
    h = wave * .0011 + grain * .00026 * (1 - mend * .7) + mend * .0009 - crack * .0020 + lost * (-.0085 + under * .0012) + edge * .0012
    ao = cavity(h, size, depth=.008)
    v = 1 + noise(N, 30, 1, 12, 1.2) * .035 + grain * .02 + wave * .018 - mend * .07
    c = lin('#e6e0d4') * v[..., None]
    c = mix(c, lin('#4c463e'), (crack * .55)[..., None])
    c = mix(c, lin('#a09484') * (1 + under * .12)[..., None], lost[..., None])
    return size, c, 1 - np.clip(lost + crack * .4, 0, 1) * .92, h, ao


def brick():
    """Red machine-made brick, every sixth course laid end on."""
    size, rows, long = 2.52, 36, .21
    odd = lambda r: [(i * (long / 2) + long / 4) % size for i in range(24)] if r % 6 == 5 else [(i * long + r % 2 * long / 2) % size
        for i in range(12)]
    who, ex, ey, ox, oy, k = masonry(size, rows, odd)
    rough = noise(N, 41, 40, 400, .7)
    e = np.minimum(ex, ey) + rough * .0007
    face = step(.0038, .0062, e)
    chip = step(1.9, 2.5, noise(N, 42, 30, 200, .8)) * step(.018, .004, e)
    face = face * (1 - chip * .85)
    grain = noise(N, 43, 100, 512, .1)
    h = face * (.0042 + tone(who, k, 44, .0007)) + grain * .00022 + rough * .00025 + ox * tone(who, k, 45, .004)
    ao = cavity(h, size, radii=(.004, .012), depth=.004)
    t = tone(who, k, 46, 1)
    c = np.array([lin('#9c503b')[i] * np.exp(t * (.17, .24, .26)[i]) for i in range(3)]).transpose(1, 2, 0)
    burnt = np.random.default_rng(47).random(k)[who] < .05
    c = np.where(burnt[..., None], lin('#6b4238') * np.exp(t * .15)[..., None], c)
    c *= (1 + grain * .05 + rough * .07)[..., None]
    lime = step(.6, 2.2, noise(N, 48, 3, 90, 1.1)) * .22
    c = mix(c, lin('#cfc3b4'), (lime * face)[..., None])
    mortar = lin('#aca293') * (1 + rough * .10 + noise(N, 49, 2, 20, 1) * .10)[..., None]
    return size, mix(mortar, c, face[..., None]), face, h, ao


def tile():
    """Glazed tiles of 45 x 95 mm as on Japanese blocks of flats."""
    size, rows, long = 2.4, 48, .1
    who, ex, ey, ox, oy, k = masonry(size, rows, lambda r: [(i * long) % size + .0005 for i in range(24)])
    e = np.minimum(ex, ey)
    face = step(.0016, .0042, e)
    h = face * .0022 + (ox - .05) * tone(who, k, 61, .012) + (oy - .025) * tone(who, k, 62, .016) + noise(N, 63, 20, 200, .8) * .00006
    ao = cavity(h, size, radii=(.004,), depth=.003)
    c = lin('#ded9cf') * np.exp(tone(who, k, 64, .075))[..., None]
    c *= 1 + tone(who, k, 65, .035)[..., None] * np.array([1, .2, -1])
    grout = lin('#8d8880') * (1 + noise(N, 66, 2, 60, 1) * .12)[..., None]
    return size, mix(grout, c, face[..., None]), face, h, ao


def pebble():
    """Concrete panel faced with washed river gravel."""
    size = 2.4
    d1, d2, who = cells(N, 170, 71, .95)
    r = np.random.default_rng(72)
    big = r.uniform(.30, .56, 170 * 170)[who]
    stone = step(big, big * .82, d1)
    dome = np.sqrt(np.clip(1 - (d1 / big) ** 2, 0, 1))
    h = dome * .0042 + noise(N, 73, 4, 60, 1.1) * .0012
    ao = cavity(h, size, radii=(.006, .02), depth=.0045)
    kinds = np.array([lin(q) for q in ('#cfc7b8', '#b3a894', '#e2dccf', '#94897a', '#c6b290', '#a8a49c')])[r.integers(0, 6, 170 * 170)]
    c = kinds[who] * np.exp(r.normal(0, .12, 170 * 170))[who][..., None]
    bed = lin('#a39b8d') * (1 + noise(N, 74, 3, 80, 1) * .10)[..., None]
    c = mix(bed, c, stone[..., None]) * (1 + noise(N, 75, 1, 14, 1.2) * .06)[..., None]
    return size, c, np.full((N, N), 1.), h, ao


def adobe():
    """Mud and chopped straw smoothed by hand, worn by rain."""
    size = 3.4
    r = np.random.default_rng(81)
    straw = np.zeros((N, N), np.float32)
    for _ in range(15000):
        x, y, a, l = r.random() * N, r.random() * N, r.normal(0, .7), r.uniform(3, 11)
        t = np.arange(0, l, .5)
        straw[(y + np.sin(a) * t).astype(int) % N, (x + np.cos(a) * t).astype(int) % N] = r.uniform(.4, 1)
    straw = np.clip(blur(straw, .55) * 1.5, 0, 1)
    wave = noise(N, 82, 3, 24, 1.25)
    grain = noise(N, 83, 60, 512, .4)
    rills = noise(N, 84, 6, 200, .9, stretch=(1, 5))
    crack = np.maximum(fissure(N, 85, 1.5), fissure(N, 88, 1.2)) * step(-.3, 1, noise(N, 86, 1, 5, 1))
    h = wave * .0032 + grain * .00055 + straw * .0011 + rills * .0009 - crack * .0042
    ao = cavity(h, size, radii=(.006, .02, .06), depth=.011)
    c = lin('#cdb18a') * (1 + noise(N, 87, 1, 14, 1.2) * .07 + grain * .035 + rills * .03)[..., None]
    c = mix(c, lin('#ead6ad'), (straw * .55)[..., None])
    c = mix(c, lin('#7a6346'), (crack * .6)[..., None])
    return size, c, np.full((N, N), 1.), h, ao


def baked():
    """Thin square bricks of the old towns of Central Asia, wide pale joints."""
    size, rows, long = 2.24, 32, .28
    who, ex, ey, ox, oy, k = masonry(size, rows, lambda r: [(i * long + r % 2 * long / 2) % size for i in range(8)])
    rough = noise(N, 91, 30, 300, .8)
    e = np.minimum(ex, ey) + rough * .0013
    face = step(.0055, .0088, e)
    grain = noise(N, 92, 80, 512, .2)
    h = face * (.0050 + tone(who, k, 93, .0014)) + rough * .0006 + grain * .0003
    ao = cavity(h, size, radii=(.005, .016), depth=.006)
    t = tone(who, k, 94, 1)
    c = np.array([lin('#c6a47c')[i] * np.exp(t * (.13, .15, .18)[i]) for i in range(3)]).transpose(1, 2,
        0) * (1 + grain * .06 + rough * .08)[..., None]
    green = np.random.default_rng(95).random(k)[who] < .12
    c = np.where(green[..., None], c * np.array([.86, .95, .92]), c)
    joint = lin('#d8c7a8') * (1 + rough * .10)[..., None]
    return size, mix(joint, c, face[..., None]), np.full((N, N), 1.), h, ao


def clad():
    """Honed travertine panels, 120 x 60 cm, with open joints."""
    size = 4.8
    who, ex, ey, ox, oy, k = masonry(size, 8, lambda r: [i * 1.2 + .001 for i in range(4)])
    e = np.minimum(ex, ey)
    face = step(.0028, .0058, e)
    r = np.random.default_rng(101)
    y, x = np.mgrid[0:N, 0:N]
    place = (y + r.integers(0, N, k)[who]) % N, (x + r.integers(0, N, k)[who]) % N
    bed = noise(N, 102, 2, 420, 1.25, stretch=(2.6, .3))[place]
    hole = step(1.9, 2.8, noise(N, 103, 14, 460, .5, stretch=(1.7, .6))[place] - bed * .7)
    h = face * .009 + tone(who, k, 104, .0006) + (ox - .6) * tone(who, k, 105, .0012) + (oy - .3) * tone(who, k, 106, .0018) - hole * .0013
    ao = cavity(h, size, radii=(.006, .014), depth=.012)
    c = lin('#dfd3c0') * (1 + tone(who, k, 107, .05) + bed * .045)[..., None]
    c *= 1 + (bed * .02)[..., None] * np.array([-1, 0, 1.5])
    c = mix(c, lin('#8f8068'), (hole * .5)[..., None])
    return size, mix(np.broadcast_to(lin('#4a4540'), c.shape), c, face[..., None]), face, h, ao


def hollow():
    """Ribbed clay blocks never meant to be seen, with squeezed-out mortar."""
    size, rows, long = 2.4, 12, .3
    who, ex, ey, ox, oy, k = masonry(size, rows,
        lambda r: [(i * long + r % 2 * long / 2 + np.random.default_rng(110 + r).normal(0, .006)) % size for i in range(8)])
    rough = noise(N, 121, 14, 260, .95)
    e = np.minimum(ex, ey) + rough * .0048
    face = step(.0085, .0125, e)
    smear = step(1.15, 1.9, noise(N, 122, 6, 160, 1.0)) * step(.05, .02, np.minimum(ex, ey))
    face *= 1 - smear
    rib = .5 + .5 * np.cos(oy * np.pi * 2 / .0245)
    h = face * (.004 - step(.55, .95, rib) * .0036 + tone(who, k, 123, .0018)) + (1 - face) * (.0062 + rough * .0016)
    ao = cavity(h, size, radii=(.005, .016), depth=.007)
    t = tone(who, k, 124, 1)
    c = np.array([lin('#b87452')[i] * np.exp(t * (.12, .18, .21)[i]) for i in range(3)]).transpose(1, 2,
        0) * (1 + rough * .06 + noise(N, 125, 60, 512, .2) * .05)[..., None]
    mortar = lin('#a39b8f') * (1 + rough * .13)[..., None]
    return size, mix(mortar, c, face[..., None]), face * .25, h, ao


KINDS = dict(ashlar=ashlar, stucco=stucco, brick=brick, tile=tile, pebble=pebble, adobe=adobe, baked=baked, clad=clad, hollow=hollow)
folder = Path(ARGS[0]) if ARGS else None
for name in ARGS[1:] or KINDS:
    size, c, paint, h, ao = KINDS[name]()
    n = normal(h, size, 1.0)
    webp(OUT / f'wall-{name}-c.webp', np.dstack([srgb(c), paint]), 84)
    webp(OUT / f'wall-{name}-n.webp', bump(n, ao), 88)
    if folder:
        folder.mkdir(parents=True, exist_ok=True)
        png(folder / f'{name}.png', lit(c, n, ao))
    print('WALL', name, 'size', size, 'mean', np.round(srgb(c.mean((0, 1))), 3), 'tilt',
        round(float(np.degrees(np.arccos(n[..., 2])).mean()), 1), 'ao', round(float(ao.mean()),
        2), [round((OUT / f'wall-{name}-{q}.webp').stat().st_size / 1024) for q in 'cn'], 'KB', flush=True)
