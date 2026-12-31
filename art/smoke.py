# The flip-book of smoke and fire: two gas simulations, lit from six sides, packed into two pictures.
#   Blender -b -P art/smoke.py -- sim puff|blast OUT   simulates one clip into OUT/<clip>/NNN.npz
#   Blender -b -P art/smoke.py -- pack OUT PICTURES    lights and packs both clips into PICTURES/fx-a.png and fx-b.png
#   ffmpeg -i PICTURES/fx-a.png -pix_fmt yuvj444p -q:v 3 public/assets/fx-a.jpg     and the same for fx-b
import math
import os
import random
import sys
import time

import numpy as np

TILE = 256
GRID = 8
# Clip: first tile, number of tiles, simulated frames spread over them (the start is dense in time, the end is not).
CLIPS = {'puff': (0, 32, 4, 56, 1.25), 'blast': (32, 28, 2, 32, 1.3)}


def gas(name, out):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    last = CLIPS[name][3]
    scene.frame_start, scene.frame_end = 1, last
    scene.render.fps = 30
    fire = name == 'blast'
    bpy.ops.mesh.primitive_cube_add(size=1)
    box = bpy.context.object
    box.scale = (4, 4, 4)
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.modifier_add(type='FLUID')
    box.modifiers[-1].fluid_type = 'DOMAIN'
    d = box.modifiers[-1].domain_settings
    d.domain_type = 'GAS'
    d.resolution_max = 84
    d.cache_directory = os.path.join(out, 'cache-' + name)
    d.cache_type = 'REPLAY'
    d.cache_frame_start, d.cache_frame_end = 1, last
    d.use_adaptive_domain = False
    d.use_noise = True
    d.noise_scale = 2
    d.noise_strength = 1.6 if fire else 1.2
    d.noise_pos_scale = 2.2
    d.timesteps_max, d.timesteps_min = 4, 1
    d.vorticity = .42 if fire else .26
    d.alpha = 0
    d.beta = .35 if fire else .16
    d.gravity = (0, 0, -9.81)
    d.use_dissolve_smoke = True
    d.dissolve_speed = 90 if fire else 80
    if fire:
        d.burning_rate = .8
        d.flame_smoke = 4
        d.flame_vorticity = .7
        d.flame_max_temp = 2.6
        d.flame_ignition = 1.4
    rnd = random.Random(12 if fire else 4)
    count = 13
    for i in range(count):
        # Directions spread evenly over a sphere, so that the cloud keeps no long arms.
        z = 1 - 2 * (i + .5) / count
        a = i * 2.39996 + rnd.uniform(-.3, .3)
        r = math.sqrt(1 - z * z)
        n = (r * math.cos(a), r * math.sin(a), z)
        far = rnd.uniform(.12, .30)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=rnd.uniform(.10, .18) if fire else rnd.uniform(.11, .20), location=(n[0] * far, n[1] * far, n[2] * far - (.35 if fire else .1)))
        o = bpy.context.object
        bpy.ops.object.modifier_add(type='FLUID')
        o.modifiers[-1].fluid_type = 'FLOW'
        f = o.modifiers[-1].flow_settings
        f.flow_type = 'BOTH' if fire else 'SMOKE'
        f.flow_behavior = 'INFLOW'
        f.density = 1
        f.temperature = 2 if fire else 1
        f.fuel_amount = 1.6
        f.use_initial_velocity = True
        speed = rnd.uniform(1.8, 3.8) if fire else rnd.uniform(.7, 1.5)
        f.velocity_coord = (n[0] * speed, n[1] * speed, n[2] * speed + (.3 if fire else .1))
        f.velocity_normal = .6 if fire else .3
        f.velocity_random = .7 if fire else .4
        f.use_inflow = True
        f.keyframe_insert('use_inflow', frame=1)
        f.use_inflow = False
        f.keyframe_insert('use_inflow', frame=rnd.randint(4, 6) if fire else rnd.randint(4, 7))
    bpy.ops.object.effector_add(type='TURBULENCE', location=(0, 0, 0))
    t = bpy.context.object.field
    t.strength = 3.5 if fire else 1.6
    t.size = .7
    t.noise = 1
    t.seed = 7
    folder = os.path.join(out, name)
    os.makedirs(folder, exist_ok=True)
    t0 = time.time()
    for f in range(1, last + 1):
        scene.frame_set(f)
        s = box.evaluated_get(bpy.context.evaluated_depsgraph_get()).modifiers[-1].domain_settings
        rho = np.empty(len(s.density_grid), np.float32)
        s.density_grid.foreach_get(rho)
        n = round(len(rho) ** (1 / 3))
        np.savez(os.path.join(folder, f'{f:03d}.npz'), rho=rho.reshape(n, n, n).astype(np.float16))
        if f % 6 == 0 or f < 5:
            print(f'{name} {f}/{last}  grid {n}  mass {rho.sum():.0f}  max {rho.max():.2f}  {time.time() - t0:.0f} s', flush=True)


def zoom(v, box, n):
    # Trilinear sample of a cube v at n^3 points inside box = (centre z, y, x, half size), all in cells.
    out = v
    for axis in range(3):
        size = v.shape[axis]
        x = np.clip(box[axis] + (np.arange(n) + .5) / n * 2 * box[3] - box[3] - .5, 0, size - 1.001)
        i = x.astype(int)
        f = (x - i).astype(np.float32).reshape([-1 if k == axis else 1 for k in range(3)])
        out = np.take(out, i, axis) * (1 - f) + np.take(out, i + 1, axis) * f
    return out


def light(rho, step, axis, back):
    # Light left after passing through the smoke along one axis. The two weaker, further-reaching terms stand for
    # light that is scattered many times: they keep thick smoke from going black.
    r = np.flip(rho, axis) if back else rho
    depth = (np.cumsum(r, axis) - r * .5) * step
    depth = np.flip(depth, axis) if back else depth
    return .58 * np.exp(-depth) + .27 * np.exp(-depth * .36) + .15 * np.exp(-depth * .11)


def frame(folder, k, box, look, q):
    raw = np.load(os.path.join(folder, f'{k:03d}.npz'))['rho'].astype(np.float32)
    n, grid = 176, raw.shape[0]
    # The walls of the simulated box would show as flat cuts: the smoke thins out before it reaches them.
    x = np.arange(grid)
    wall = np.clip(np.minimum(x, grid - 1 - x) / 26, 0, 1).astype(np.float32)
    wall = wall * wall * (3 - 2 * wall)
    rho = zoom(raw * wall[:, None, None] * wall[:, None] * wall, box, n)
    # Metres per cell of the 4 m box, times how much one unit of smoke hides.
    step = 2 * box[3] / n * 4 / grid * look['thick']
    # Arrays are z (up), y (away from the eye), x (right).
    view = np.exp(-(np.cumsum(rho, 1) - rho * .5) * step)
    weight = view * (1 - np.exp(-rho * step))
    alpha = weight.sum(1)
    safe = np.maximum(alpha, 1e-4)
    pic = {}
    for key, axis, back in (('right', 2, True), ('left', 2, False), ('top', 0, True), ('bottom', 0, False), ('behind', 1, True)):
        pic[key] = (light(rho, step, axis, back) * weight).sum(1) / safe
    pic['alpha'] = alpha
    if 'cool' in look:
        # A fireball burns inside: soot covers its bulges first, and the folds between them, where no light gets in, glow longest.
        deep = 1 - sum(pic[key] for key in ('right', 'left', 'top', 'bottom')) / 4
        lo, hi = np.percentile(deep[alpha > .6], (8, 96))
        crust = -1.1 + 2.3 * min(1, q / look['cool']) ** .8
        pic['heat'] = np.clip((np.clip((deep - lo) / (hi - lo), 0, 1.2) - crust) / 1.15, 0, 1) * np.clip(alpha * 1.3, 0, 1)
    return {q: np.flipud(p) for q, p in pic.items()}


def bounds(folder, k):
    rho = np.load(os.path.join(folder, f'{k:03d}.npz'))['rho'].astype(np.float32)
    m = rho.sum()
    at, far = [], []
    for axis in range(3):
        p = rho.sum(tuple(a for a in range(3) if a != axis))
        x = np.arange(len(p)) + .5
        c = (p * x).sum() / m
        at.append(c)
        far.append(math.sqrt((p * (x - c) ** 2).sum() / m))
    return at + [max(far)]


def grow(a, n):
    # Picture a, any size, to n x n, bilinear.
    h, w = a.shape
    y = np.clip((np.arange(n) + .5) / n * h - .5, 0, h - 1.001)
    x = np.clip((np.arange(n) + .5) / n * w - .5, 0, w - 1.001)
    i, j = y.astype(int), x.astype(int)
    f, g = (y - i)[:, None], (x - j)[None, :]
    return (a[i][:, j] * (1 - g) + a[i][:, j + 1] * g) * (1 - f) + (a[i + 1][:, j] * (1 - g) + a[i + 1][:, j + 1] * g) * f


def save(path, rgb):
    import bpy
    h, w, _ = rgb.shape
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'Non-Color'
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(np.flipud(rgb), 0, 1)
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()


def spatter(seed):
    # Drops, grit and splinters thrown up and outwards from the middle of the lower edge: each a small lit pebble.
    n = 512
    rnd = np.random.default_rng(seed)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    keys = ('right', 'left', 'top', 'bottom', 'behind')
    pic = {q: np.full((n, n), .5, np.float32) for q in keys}
    alpha = np.zeros((n, n), np.float32)
    for k in range(420):
        far = rnd.random() ** .75
        turn = rnd.normal(0, .62)
        cx, cy = n / 2 + math.sin(turn) * far * n * .47, n * .93 - math.cos(turn) * far * n * .84
        size = max(1.3, min(7.5, rnd.gamma(1.3, 1.5)) * (1.25 - far * .7))
        long = size * rnd.uniform(1.2, 3.2)
        if not (long < cx < n - long and long < cy < n - long):
            continue
        a, b = int(cy - long - 2), int(cx - long - 2)
        w = int(2 * long + 5)
        s = (slice(max(0, a), a + w), slice(max(0, b), b + w))
        dx, dy = x[s] - cx, y[s] - cy
        u = (dx * math.sin(turn) - dy * math.cos(turn)) / long
        v = (dx * math.cos(turn) + dy * math.sin(turn)) / size
        r = np.sqrt(u * u + v * v)
        a1 = np.clip((1 - r) * size * .9, 0, 1) * rnd.uniform(.55, 1)
        nx, ny = np.clip(dx / long, -1, 1), np.clip(-dy / long, -1, 1)
        nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))
        for q, l in (('right', nx), ('left', -nx), ('top', ny), ('bottom', -ny), ('behind', .9 - nz)):
            t = np.clip(.42 + .58 * l, .05, 1)
            pic[q][s] = pic[q][s] * (1 - a1) + t * a1
        alpha[s] = np.maximum(alpha[s], a1)
    return {**pic, 'alpha': alpha}


def picked(name):
    _, count, first, last, bend = CLIPS[name]
    return [round(first + (last - first) * (k / (count - 1)) ** bend) for k in range(count)]


def pack(out, pictures):
    n = TILE * GRID
    a, b = np.zeros((n, n, 3), np.float32), np.zeros((n, n, 3), np.float32)
    y, x = np.mgrid[0:TILE, 0:TILE] / (TILE - 1) * 2 - 1
    # Nothing may touch the edge of a tile: neighbours would show through in the small mip levels.
    edge = np.clip((1 - np.sqrt(x * x + y * y)) / .12, 0, 1)
    edge = edge * edge * (3 - 2 * edge)
    rim = np.clip((1 - np.maximum(abs(x), abs(y))) / .05, 0, 1)

    def put(tile, pic, mask):
        pic = {q: grow(p, TILE) for q, p in pic.items()}
        al = pic['alpha'] * mask
        r, c = tile // GRID * TILE, tile % GRID * TILE
        s = (slice(r, r + TILE), slice(c, c + TILE))

        def solid(v):
            # Light where there is no smoke: the mean of the tile, so that thin edges blend with something sensible.
            m = (v * al).sum() / max(1e-3, al.sum())
            return (v * al + m * .03) / (al + .03)

        # Green keeps the most detail in a JPEG, so it holds what the eye needs most.
        a[s] = np.stack([solid(pic['right']), solid(pic['top']), solid(pic['left'])], 2)
        last = pic['heat'] if 'heat' in pic else solid(pic['behind'])
        b[s] = np.stack([solid(pic['bottom']), al, last], 2)

    for name, look in LOOK.items():
        start, count = CLIPS[name][:2]
        folder = os.path.join(out, name)
        frames = picked(name)
        box = np.array([bounds(folder, k) for k in frames])
        # A steady crop: the box of a frame is the mean of its neighbours'.
        pad = np.pad(box, ((3, 3), (0, 0)), 'edge')
        box = np.stack([pad[k:k + 7].mean(0) for k in range(len(frames))])
        for k, f in enumerate(frames):
            c = list(box[k])
            c[3] *= look['wide']
            put(start + k, frame(folder, f, c, look, k / (count - 1)), edge)
        print(name, frames, [round(v) for v in box[:, 3] * look['wide']], flush=True)
    for k in range(4):
        put(60 + k, spatter(k + 5), rim)
    for name, pic in (('a', a), ('b', b)):
        save(os.path.join(pictures, f'fx-{name}.png'), pic)


# thick: how much a unit of smoke hides. wide: half the crop in standard deviations of the cloud. cool: share of the clip after which nothing glows.
LOOK = {'puff': {'thick': 9, 'wide': 2.75}, 'blast': {'thick': 7, 'wide': 2.95, 'cool': .62}}

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    if a[0] == 'sim':
        gas(a[1], a[2])
    else:
        pack(a[1], a[2])
