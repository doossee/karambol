"""Noise, relief and picture files for the scripts that draw textures. Every field wraps around, so tiles join without a seam.

A field is a float array [row, column], row 0 at the top of the picture. Heights are metres.
"""
import struct
import zlib
from pathlib import Path

import numpy as np


def grid(n, m=None):
    """Column and row of every pixel centre, 0..1."""
    m = m or n
    y, x = np.mgrid[0:m, 0:n]
    return (x + .5) / n, (y + .5) / m


def noise(n, seed, lo=1, hi=None, beta=1.0, stretch=(1, 1), m=None):
    """Spectral noise from lo to hi waves per tile; the louder low waves are, the larger beta. Mean 0, deviation 1."""
    m = m or n
    hi = hi or n / 2
    r = np.random.default_rng(seed)
    fx = np.fft.rfftfreq(n, 1 / n) * stretch[0]
    fy = np.fft.fftfreq(m, 1 / m)[:, None] * stretch[1]
    f = np.hypot(fx, fy)
    f[0, 0] = 1
    amp = np.where((f >= lo) & (f <= hi), f ** (-beta), 0)
    amp[0, 0] = 0
    a = np.fft.irfft2(amp * np.exp(2j * np.pi * r.random(f.shape)), s=(m, n))
    return ((a - a.mean()) / (a.std() + 1e-12)).astype(np.float32)


def blur(a, r):
    """Gaussian blur, r in pixels."""
    m, n = a.shape
    fx = np.fft.rfftfreq(n)
    fy = np.fft.fftfreq(m)[:, None]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (fx ** 2 + fy ** 2)), s=(m, n)).astype(np.float32)


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def cells(n, c, seed, jitter=1.0, m=None, cy=None):
    """Distance to the nearest and to the second nearest of c x cy points in cell widths, and the number of the nearest."""
    m = m or n
    cy = cy or c
    r = np.random.default_rng(seed)
    px = (np.arange(c)[None, :] + .5 + (r.random((cy, c)) - .5) * jitter)
    py = (np.arange(cy)[:, None] + .5 + (r.random((cy, c)) - .5) * jitter)
    x, y = grid(n, m)
    x, y = x * c, y * cy
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    d1 = np.full((m, n), 9., np.float32)
    d2 = d1.copy()
    who = np.zeros((m, n), int)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            a, b = (ix + i) % c, (iy + j) % cy
            dx = px[b, a] - a + ix + i - x
            dy = py[b, a] - b + iy + j - y
            d = np.hypot(dx, dy)
            near = d < d1
            d2 = np.where(near, d1, np.minimum(d2, d))
            who = np.where(near, b * c + a, who)
            d1 = np.where(near, d, d1)
    return d1, d2, who


def normal(h, size, strength=1.0):
    """Tangent normal of heights over a tile of `size` metres: x right, y up the wall."""
    m, n = h.shape
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * n / (2 * size)
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * m / (2 * size)
    v = np.stack([-dx * strength, -dy * strength, np.ones_like(h)], -1)
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def cavity(h, size, radii=(.004, .012, .04), depth=.006):
    """Share of the open sky over each point, 0..1, from how deep it lies below its neighbourhood."""
    n = h.shape[1]
    a = np.ones_like(h)
    for r in radii:
        a *= 1 - .45 * np.clip((blur(h, max(.6, r / size * n)) - h) / depth, 0, 1)
    return a


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c < .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)


def lin(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def png(path, a):
    """Writes values 0..1 as they are, 3 or 4 channels."""
    a = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    h, w, c = a.shape
    raw = b''.join(b'\0' + a[y].tobytes() for y in range(h))
    chunk = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
    Path(path).write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6 if c == 4 else 2, 0, 0,
        0)) + chunk(b'IDAT', zlib.compress(raw, 1)) + chunk(b'IEND', b''))


def webp(path, a, quality=82):
    """Same as webp, by Blender; needs bpy."""
    import bpy
    h, w, c = a.shape
    im = bpy.data.images.new('out', w, h, alpha=c == 4)
    im.colorspace_settings.name = 'Non-Color'
    im.alpha_mode = 'CHANNEL_PACKED'
    px = np.ones((h, w, 4), np.float32)
    px[..., :c] = np.clip(a, 0, 1)
    im.pixels.foreach_set(px[::-1].ravel())
    s = bpy.context.scene
    s.view_settings.view_transform = 'Raw'
    s.render.image_settings.file_format = 'WEBP'
    s.render.image_settings.color_mode = 'RGBA' if c == 4 else 'RGB'
    s.render.image_settings.quality = quality
    im.save_render(str(path), scene=s)
    bpy.data.images.remove(im)


def bump(n, ao):
    """The second picture of a surface: the normal in red and green, open sky in blue."""
    return np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, ao])


def lit(c, n, ao, sun=(-.5, .55, .67)):
    """A look at a surface under a low sun, for checking."""
    s = np.array(sun) / np.linalg.norm(sun)
    d = np.clip((n * s).sum(-1), 0, 1)[..., None]
    return srgb(c[..., :3] * (d * 1.25 * np.array([1, .93, .82]) + .38 * ao[..., None] * np.array([.8, .9, 1.1])))
