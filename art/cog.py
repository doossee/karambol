"""Reads a window of a remote cloud-optimised GeoTIFF (8 bit RGB, deflate) with range requests."""
import struct
import subprocess
import zlib
from concurrent.futures import ThreadPoolExecutor

import numpy as np


def part(url, a, n):
    return subprocess.run(['curl', '-sSf', '--retry', '3', '-m', '60', '-A', 'game-build/1.0', '-r', f'{a}-{a + n - 1}', url], check=True, capture_output=True).stdout


def window(url, col, row, w, h):
    head = part(url, 0, 1 << 20)
    end = {b'II': '<', b'MM': '>'}[head[:2]]
    big = struct.unpack(end + 'H', head[2:4])[0] == 43
    at = struct.unpack(end + 'Q', head[8:16])[0] if big else struct.unpack(end + 'I', head[4:8])[0]
    n = struct.unpack(end + ('Q' if big else 'H'), head[at:at + (8 if big else 2)])[0]
    size, tag = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8, 16: 8}, {}
    for i in range(n):
        e = at + (8 if big else 2) + i * (20 if big else 12)
        t, ty = struct.unpack(end + 'HH', head[e:e + 4])
        c = struct.unpack(end + ('Q' if big else 'I'), head[e + 4:e + (12 if big else 8)])[0]
        v, room = e + (12 if big else 8), 8 if big else 4
        if c * size.get(ty, 1) > room:
            v = struct.unpack(end + ('Q' if big else 'I'), head[v:v + room])[0]
        f = {3: 'H', 4: 'I', 16: 'Q'}.get(ty)
        if f:
            raw = head[v:v + c * size[ty]] if v + c * size[ty] <= len(head) else part(url, v, c * size[ty])
            tag[t] = struct.unpack(end + str(c) + f, raw)
    W, tw, th, comp, pred, spp = tag[256][0], tag[322][0], tag[323][0], tag[259][0], tag.get(317, (1,))[0], tag[277][0]
    assert comp in (8, 32946), comp
    across, out = -(-W // tw), np.zeros((h, w, 3), np.uint8)
    jobs = [(i, j) for j in range(row // th, (row + h - 1) // th + 1) for i in range(col // tw, (col + w - 1) // tw + 1)]

    def one(ij):
        k = ij[1] * across + ij[0]
        a = np.frombuffer(zlib.decompress(part(url, tag[324][k], tag[325][k])), np.uint8).reshape(th, tw, spp)
        return np.cumsum(a, 1, dtype=np.uint8) if pred == 2 else a
    with ThreadPoolExecutor(8) as pool:
        for (i, j), a in zip(jobs, pool.map(one, jobs)):
            x, y = i * tw - col, j * th - row
            x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + tw, w), min(y + th, h)
            out[y0:y1, x0:x1] = a[y0 - y:y1 - y, x0 - x:x1 - x, :3]
    return out
