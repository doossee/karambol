"""Parts of a car that are cut from its skin or stand on it.

The designs in car_shapes.py call the methods of Parts. `where` is left, right, side (both), front, rear or top.
A front, rear or top outline that stays at x >= 0 is repeated on the other side of the car.
"""
import itertools
import math

import bmesh
import numpy as np
from mathutils import Vector

from car_kit import (B, ORDER, aerofoil, ball, bevel, boolean, box, circle, copy, curve2, disc, edit, join, lathe, letters, loop_tube, mirror, obj,
                     offset, paint_as, prism, rect, ring, round_poly, sheet, shield, shift, squircle, strip, sweep, tag, tree, tube, within)
from car_wheels import spare_wheel

AXIS = {'left': 'side', 'right': 'side', 'front': 'end', 'rear': 'end', 'top': 'top'}
SPAN = {'left': (.45, 1.4), 'right': (-1.4, -.45), 'front': (1.55, 2.9), 'rear': (-2.9, -1.55), 'top': (.55, 2.3)}
# How far the front wheels steer (rad) and how far a wheel rises and hangs (m): poseWheels() in public/client/carmodel.js keeps to it.
LOCK, RISE, HANG = .60, .070, .20


class Parts:
    def __init__(self, design, lines, half, base):
        self.C, self.L, self.H, self.base = design, lines, half, base
        self.R = design['r'] + design['gap']
        self.body = tag(copy(base, 'body'), 3)
        self.done, self.regions, self.windows, self.marks = [], [], [], []
        self.hulls, self.trees = {}, {}
        self.free = self.tyres()

    # --- where the skin is
    def tree(self, o=None):
        o = o or self.base
        if o not in self.trees:
            self.trees[o] = tree(o)
        return self.trees[o]

    def above(self, x, z):
        """Height of the skin at x, z."""
        hit = self.tree().ray_cast(Vector(B((x, 2.8, z))), Vector((0, 0, -1)))[0]
        return hit.z if hit else self.L['centre'](z)

    def end_z(self, x, y, sign=-1):
        """z of the tail at x, y; with sign 1 of the nose."""
        hit = self.tree().ray_cast(Vector(B((x, y, sign * 4))), Vector(B((0, 0, -sign))))[0]
        return -hit.y if hit else sign * self.H

    def side_x(self, z, y, s=1):
        hit = self.tree().ray_cast(Vector(B((s * 3, y, z))), Vector((-s, 0, 0)))[0]
        return abs(hit.x) if hit else None

    def shell(self, d):
        """The skin moved along its normals by d."""
        o = copy(self.base, 'shell')
        n = np.empty(len(o.data.vertices) * 3, np.float32)
        p = np.empty_like(n)
        o.data.vertices.foreach_get('co', p)
        o.data.vertex_normals.foreach_get('vector', n)
        o.data.vertices.foreach_set('co', p + n * d)
        o.data.update()
        return o

    def hull(self, d, mat):
        """The same as a cutter that is kept for later cuts."""
        if d not in self.hulls:
            self.hulls[d] = self.shell(d)
        return paint_as(self.hulls[d], mat)

    # --- cutters
    def span(self, where):
        return (self.C['cut_y'], 2.3) if where == 'top' else (-2.9, self.C.get('gate_z', -1.55)) if where == 'rear' else SPAN[where]

    def pr(self, poly, where, mat='dark', r=.012):
        return prism(round_poly(poly, r), AXIS[where], *self.span(where), mat)

    def places(self, poly, where):
        if where == 'side':
            return [(poly, 'left'), (poly, 'right')]
        if where in ('left', 'right') or min(p[0] for p in poly) < 0:
            return [(poly, where)]
        return [(poly, where), (mirror(poly), where)]

    def groove(self, cutter, depth=.016):
        """Cuts a line that ends this far under the skin."""
        boolean(self.body, boolean(cutter, self.hull(-depth, 'dark'), keep=True))

    def tyres(self):
        """The space that the tyres need when they steer, rise and hang."""
        C, solids = self.C, []
        half, R = C['tw'] / 2 + .006, C['r'] + .008
        for z, lock in zip(C['ax'], (LOCK, 0)):
            for s in (-1, 1):
                points = []
                for a in np.linspace(-lock, lock, 9 if lock else 1):
                    for y in (C['r'] - HANG, C['r'] + RISE):
                        for (q, h), x in itertools.product(circle(0, y, R, n=40), (-half, half)):
                            points.append((s * C['wx'] + x * math.cos(a) + q * math.sin(a), h, z - x * math.sin(a) + q * math.cos(a)))
                o = obj('tyres', points, [], 'dark', recalc=False)
                with edit(o) as bm:
                    bmesh.ops.convex_hull(bm, input=bm.verts)
                    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
                    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
                solids.append(o)
        return join(solids)

    def finish(self, a, d, last, panel, bev=0):
        """Keeps a part of the bumpers out of the way of the tyres and opens its side against the car, where nobody can see it.

        d: how far its outer side lies from the skin, whose normals it takes over in car.py."""
        z = [-v.co.y for v in a.data.vertices]
        for k, axle in enumerate(self.C['ax']):
            if z and min(z) < axle + self.R + .04 and max(z) > axle - self.R - .04 and (min(z) < axle - self.R or max(z) > axle + self.R):
                boolean(a, self.free, keep=True)
                boolean(a, self.arch[k], keep=True)
        gone = ORDER.index('gone')
        with edit(a) as bm:
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == gone], context='FACES')
        a = tag(bevel(a, bev) if bev else a, last, panel)
        a['reach'] = abs(d) + .003
        self.done.append(a)

    # --- operations on the skin
    def line(self, path, where, w=.0055):
        for m in ((1, -1) if where not in ('side', 'left', 'right') and min(p[0] for p in path) >= 0 else (1,)):
            for q in ('left', 'right') if where == 'side' else (where,):
                self.groove(strip([(p[0] * m, p[1]) for p in path], AXIS[q], *self.span(q), w))

    def loop(self, path, where, w=.0055):
        for q in ('left', 'right') if where == 'side' else (where,):
            self.groove(ring(path, AXIS[q], *self.span(q), w))

    def zone(self, path, where, mat):
        """An area of the skin with its own material, flush with the panel."""
        for p, w in self.places(round_poly(path, .02), where):
            self.groove(ring(p, AXIS[w], *self.span(w), .002, mat), .0012)
            self.regions.insert(0, (p, w, mat))

    def recess(self, poly, where, depth, mat='dark', r=.012, floor=None):
        for p, w in self.places(poly, where):
            c = self.pr(p, w, mat, r)
            boolean(self.body, boolean(c, self.hull(-depth, floor or mat), keep=True))

    def notch(self, poly, z0, z1, mat='dark'):
        """Opens a lower corner of the bumper, so the tyre shows from behind."""
        for p in (poly, mirror(poly)):
            boolean(self.body, prism(round_poly(p, .02), 'end', z0, z1, mat))

    def wells(self):
        """Openings for the wheels and a wider hollow behind the panels, where a rising wheel has room."""
        C, R = self.C, self.R
        half, yc = C['tw'] / 2, C['r'] + C['archy']
        steer = copy(self.free, 'steer')
        boolean(self.body, boolean(steer, self.hull(-.026, 'dark'), 'INTERSECT', keep=True))
        boolean(self.body, boolean(copy(self.free, 'floor'), prism(rect(-3, -1, 3, yc), 'side', -1.4, 1.4), 'INTERSECT'))
        self.arch = []
        for z in C['ax']:
            full = circle(z, yc, R, n=80)
            low = [p for p in circle(z, yc, R, n=80, a0=math.pi / 2) if p[1] < yc + .10]
            wide = circle(z, yc, R + C.get('well', .10), n=48)
            for s in (-1, 1):
                x = lambda a, b: (min(s * a, s * b), max(s * a, s * b))
                boolean(self.body, prism(full, 'side', *x(C['wx'] - .02, 1.3)))
                boolean(self.body, prism(low, 'side', *x(C['wx'] - half - .07, 1.3)))
                c = prism(wide, 'side', *x(C['wx'] - half - .10, 1.3))
                boolean(self.body, boolean(c, self.hull(-.026, 'dark'), 'INTERSECT', keep=True))
            self.arch.append(join([prism(full, 'side', *q) for q in ((C['wx'] - half - .07, 1.4), (-1.4, half + .07 - C['wx']))]))

    def arches(self):
        """The edge of every opening: rolled steel or a wide flare, a profile carried along the arch on the skin."""
        C = self.C
        a0, yc, n = C.get('flare_from', -.25), C['r'] + C['archy'], 72
        w, d, mat = C['flare'] or (.020, .007, 'paint')
        prof = [(-.002, -.030), (-.002, d * .75), (w * .10, d), (w * .45, d * .84), (w * .80, d * .32), (w, .0004), (w * 1.02, -.010)]
        for z in C['ax']:
            for s in (-1, 1):
                rows, last = [], {}
                for i in range(n + 1):
                    a = a0 + (math.pi - 2 * a0) * i / n
                    fade = min(1, min(i, n - i) / (n * .07) + .12)
                    row = []
                    for k, (q, o) in enumerate(prof):
                        zz, yy = z + math.cos(a) * (self.R + q), yc + math.sin(a) * (self.R + q)
                        x = self.side_x(zz, yy, s)
                        # Over the top of a low wing the skin runs away inwards: the edge must not follow it.
                        last[k] = max(x or 0, C['wx'] + C['tw'] / 2 - .035) if x and x > C['wx'] else last.get(k, C['wx'] + C['tw'] / 2 - .02)
                        row.append((s * (last[k] + (o * fade if o > 0 else o)), yy, zz))
                    rows.append(row)
                self.done.append(tag(sweep(rows, mat, 'lip'), 3))
                if C['flare']:
                    self.done += [tag(b, 0) for b in self.rivets(z, yc, s, w, d)]

    def rivets(self, z, yc, s, w, d):
        """Screws that hold a wide flare."""
        out = []
        for a in np.linspace(.30, math.pi - .30, 9):
            q = self.R + w * .72
            zz, yy = z + math.cos(a) * q, yc + math.sin(a) * q
            x = self.side_x(zz, yy, s)
            if x and x > self.C['wx']:
                out.append(disc(s * (x + d * .40), yy, zz, 'x', .0065, s * .006, 10, 'metal'))
        return out

    # --- pieces between two offsets of the skin
    def piece(self, poly, where, d0, d1, mat, r=.012, bev=0, last=2, panel=None):
        """A solid between the offsets d0 and d1; the side towards the car is left open."""
        for p, w in self.places(poly, where):
            a = paint_as(self.shell(d1), mat)
            boolean(a, self.pr(p, w, mat, r), 'INTERSECT')
            boolean(a, self.hull(d0, 'gone'), keep=True)
            self.finish(a, d1, last, panel, bev)

    def grid(self, polys, where, d0, d1, mat, r=0, both=True, bev=0, last=1, panel=None):
        """Many small pieces cut in one step; with both they are repeated on the other side."""
        polys = polys + [mirror(p) for p in polys] if both and where != 'side' else polys
        for w in ('left', 'right') if where == 'side' else (where,):
            a = paint_as(self.shell(d1), mat)
            boolean(a, join([self.pr(p, w, mat, r) for p in polys]), 'INTERSECT')
            boolean(a, self.hull(d0, 'gone'), keep=True)
            self.finish(a, d1, last, panel, bev)

    def cover(self, poly, where, d, mat='lens', r=.012, last=1, panel=None):
        """A single sheet, such as the glass of a lamp."""
        for p, w in self.places(poly, where):
            a = paint_as(self.shell(d), mat)
            boolean(a, self.pr(p, w, 'gone', r), 'INTERSECT')
            boolean(a, self.hull(d - .004, 'gone'), keep=True)
            self.finish(a, d, last, panel)

    def halo(self, poly, where, d0, d1, w, mat, r=0, bev=0, last=2, panel=None):
        """A closed frame along an outline."""
        for p, q in self.places(poly, where):
            a = paint_as(self.shell(d1), mat)
            boolean(a, ring(round_poly(p, r) if r else p, AXIS[q], *self.span(q), w, mat), 'INTERSECT')
            boolean(a, self.hull(d0, 'gone'), keep=True)
            self.finish(a, d1, last, panel, bev)

    def honeycomb(self, poly, where, pitch, bar, depth, mat='trim', deep=.014, last=1, panel=None):
        """A grille of six-sided cells that follows the tail or the nose at this depth."""
        sign = 1 if where == 'front' else -1
        v, f, hh = [], [], pitch * math.sqrt(3) / 2
        for P, _ in self.places(poly, where):
            x0, x1 = min(p[0] for p in P), max(p[0] for p in P)
            y0, y1 = min(p[1] for p in P), max(p[1] for p in P)
            for j in range(int((y1 - y0) / hh) + 2):
                for i in range(int((x1 - x0) / pitch) + 2):
                    cx, cy = x0 + (i + .5 * (j % 2)) * pitch, y0 + j * hh
                    if not within(P, cx, cy):
                        continue
                    k, z = len(v), self.end_z(cx, cy, sign)
                    gx, gy = (self.end_z(cx + .01, cy, sign) - z) / .01, (self.end_z(cx, cy + .01, sign) - z) / .01
                    for rad, dd in ((pitch / math.sqrt(3), depth), ((pitch - bar) / math.sqrt(3), depth), ((pitch - bar) / math.sqrt(3), depth + deep)):
                        for a in range(6):
                            dx, dy = math.cos(math.pi / 6 + a * math.pi / 3) * rad, math.sin(math.pi / 6 + a * math.pi / 3) * rad
                            v.append((cx + dx, cy + dy, z + gx * dx + gy * dy - sign * dd))
                    for b in (0, 1):
                        for a in range(6):
                            q = (k + b * 6 + a, k + b * 6 + (a + 1) % 6, k + b * 6 + 6 + (a + 1) % 6, k + b * 6 + 6 + a)
                            f.append(q if sign > 0 else q[::-1])
        self.done.append(tag(obj('mesh', v, f, mat, recalc=False), last, panel))

    def slats(self, y0, y1, n, w0, w1, where='front', d=(-.055, -.035), t=.010, mat='trim', bev=0, last=1, panel=None):
        """Horizontal bars; w0 and w1: half widths at y0 and y1."""
        polys = []
        for k in range(n):
            f = (k + .5) / n
            y, w = y0 + (y1 - y0) * f, w0 + (w1 - w0) * f
            polys.append(rect(-w, y - t / 2, w, y + t / 2))
        self.grid(polys, where, *d, mat, .002, both=False, bev=bev, last=last, panel=panel)

    # --- the tail
    def rear_place(self, x0, y0, d=0.):
        """Puts flat drawings on the tail: u to the right as read, v up, t outwards from the depth d."""
        def place(u, v, t):
            x, y = x0 - u, y0 + v
            return x, y, self.end_z(x, y) + d - t
        return place

    def front_place(self, x0, y0, d=0.):
        def place(u, v, t):
            x, y = x0 + u, y0 + v
            return x, y, self.end_z(x, y, 1) - d + t
        return place

    def side_place(self, z0, y0, s, d=0.):
        def place(u, v, t):
            z, y = z0 - s * u, y0 + v
            return s * ((self.side_x(z, y, s) or self.C['wx']) - d + t), y, z
        return place

    def badge(self, word, y, h, x=0., d=0., where='rear', last=1, panel=None, **style):
        """Raised letters on the tail, or on both flanks with where='side' (x is then a z)."""
        spots = [self.side_place(x, y, s, d) for s in (1, -1)] if where == 'side' else [self.front_place(x, y, d) if where == 'front' else self.rear_place(x, y, d)]
        for place in spots:
            self.done.append(tag(letters(word, place, h, .004, 'plate', **style), last, panel))

    def plate(self, y, x=0., w=.262, h=.112, d=.030, panel='tail'):
        """The number plate, flat in its niche: frame, letters, screws and the lamp above."""
        self.recess([(x - w - .022, y + h / 2 + .034), (x + w + .022, y + h / 2 + .034), (x + w + .004, y - h / 2 - .020), (x - w - .004, y - h / 2 - .020)], 'rear', d, 'trim', .018)
        up, low = self.end_z(x, y + h / 2), self.end_z(x, y - h / 2)
        ends = [self.end_z(x + s * w, y) for s in (-1, 1)]
        z, across = max((up + low) / 2, sum(ends) / 2) - .004, (ends[1] - ends[0]) / (2 * w)
        lean = math.atan2(up - low, h)

        def place(u, v, t):
            return x - u, y + v * math.cos(lean) + t * math.sin(lean), z - u * across + v * math.sin(lean) - t * math.cos(lean)

        def card(a, b, t0, t1, mat, r):
            q = round_poly(rect(-a, -b, a, b), r)
            n = len(q)
            v = [place(u, w_, t) for t in (t0, t1) for u, w_ in q]
            return obj('card', v, [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], mat)
        self.done.append(tag(card(w + .010, h / 2 + .010, -.030, .002, 'trim', .012), 1, 'plate'))
        self.done.append(tag(card(w, h / 2, -.002, .0035, 'plate', .008), 2, 'plate'))
        self.done.append(tag(letters(self.C['plate'], lambda u, v, t: place(u, v, t + .0035), h * .60, .0012, 'dark', wide=.62, weight=.135, track=.20), 1, 'plate'))
        for s in (-1, 1):
            self.done.append(tag(disc(*place(s * (w - .024), 0, .0035), 'z', .008, -.003, 12, 'metal'), 0, 'plate'))
        self.grid([rect(x - .075, y + h / 2 + .014, x + .075, y + h / 2 + .026)], 'rear', -d, -.006, 'trim', .004, both=False, last=0, panel=panel)

    def pipe(self, x, y, z, rx, ry=None, power=2., mat='burnt', rake=0., panel=None):
        """An exhaust end with a rolled rim and a dark bore; z is where it ends (None: flush with the tail), rake leans the cut."""
        ry = ry or rx
        z = self.end_z(x, y) - .012 if z is None else z
        for s in (-1, 1) if x else (1,):
            rows = []
            for dz, k in ((.30, .93), (.10, .95), (.030, 1), (.010, 1.045), (0, 1.03), (-.002, .97), (.008, .91), (.10, .88)):
                rows.append([(s * x + a * k, y + b * k, z + dz + rake * b * (dz < .05)) for a, b in squircle(rx, ry, power, 44)])
            self.done.append(tag(sweep(rows, mat, 'pipe', caps=False), 2, panel))
            self.done.append(tag(prism([(s * x + a * .90, y + b * .90) for a, b in squircle(rx, ry, power, 28)], 'end', z + .075, z + .079, 'dark'), 2, panel))
            self.marks.append(('nozzle', (s * x, y, z)))

    def ducktail(self, z0, bow, half, rise, chord, mat='paint', n=56, last=3, power=3.):
        """A lip along the rear edge of the deck, bent like the edge; its ends melt into the panel."""
        prof = [(1, 0), (.80, .06), (.58, .20), (.36, .46), (.16, .82), (.06, .97), (.015, 1), (0, .95), (-.012, .60), (.0, .22), (.03, 0)]
        rows = []
        for i in range(n + 1):
            u = i / n * 2 - 1
            x, zc, k = u * half, z0 + bow * u * u, max(0, 1 - abs(u)**power)
            rows.append([(x, self.above(x, zc + chord * t) - .004 + h * rise * k, zc + chord * t - rise * k * .35 * h) for t, h in prof])
        self.done.append(tag(sweep(rows, mat, 'ducktail'), last, 'deck'))

    def diffuser(self, z0, z1, y0, y1, half0, half1, fins, hang, mat='carbon', panel=None):
        """A tunnel under the tail: a ramp, a fence on each side and fins that hang to a rising line."""
        T = [i / 12 for i in range(13)]
        top, low = (lambda t: y0 + (y1 - y0) * t**1.4), (lambda t: y0 - .012 + hang * t**1.6)
        zz, hw = (lambda t: z0 + (z1 - z0) * t), (lambda t: half0 + (half1 - half0) * t)
        self.done.append(tag(sweep([[(-hw(t), top(t), zz(t)), (hw(t), top(t), zz(t)), (hw(t), top(t) + .012, zz(t)), (-hw(t), top(t) + .012, zz(t))] for t in T], mat, 'ramp'), 2, panel))
        for k in range(fins + 2):
            edge = k in (0, fins + 1)
            u, w = k / (fins + 1) * 2 - 1, .008 if edge else .0055
            rows = []
            for t in T:
                x, up, dn, z = u * hw(t), top(t) + .004, low(t) - (.012 if edge else 0), zz(t)
                rows.append([(x - w, up, z), (x + w, up, z), (x + w, dn + .008, z), (x + w * .5, dn, z + .03 * t), (x - w * .5, dn, z + .03 * t), (x - w, dn + .008, z)])
            self.done.append(tag(sweep(rows, mat, 'fence'), 2, panel))

    def wing(self, y, z, span, chord, thick, angle, mat='carbon', panel='deck', last=3, **o):
        self.done.append(tag(aerofoil(y, z, span, chord, thick, angle, mat, **o), last, panel))

    def endplate(self, poly, x, t, mat='carbon', bolts=(), panel='deck'):
        """Side plates of a wing from their (z, y) outline, with bolt heads at the given points."""
        for s in (-1, 1):
            self.done.append(tag(bevel(prism(round_poly(poly, .02), 'side', s * x, s * (x + t), mat), .002, 1), 3, panel))
            for z, y in bolts:
                self.done.append(tag(disc(s * (x + t), y, z, 'x', .009, s * .005, 10, 'metal'), 0, panel))

    # --- small things
    def projector(self, x, y, r, deep=.030, mat='lamp', where='front'):
        """A round lens in its bright bowl, one on each side."""
        f = 1 if where == 'front' else -1
        z = self.end_z(x, y, f) - f * deep
        for s in (-1, 1):
            self.done.append(tag(lathe([(-f * .035, r * .5), (f * .002, r * 1.16), (f * .008, r * 1.26), (f * .008, r * 1.12), (-f * .022, r * .55)], s * x, y, z, 'z', 30, 'chrome'), 1))
            self.done.append(tag(ball(s * x, y, z - f * r * .45, r, r, r * .80, mat, 24, 14), 2))

    def raw(self, make, *a, last=2, panel=None, both=False, **o):
        """A free solid of car_kit; with both also mirrored to the other side."""
        q = make(*a, **o)
        self.done.append(tag(q, last, panel))
        if both:
            m = shift(copy(q), lambda x, y, z: (-x, y, z))
            m.data.flip_normals()
            self.done.append(tag(m, last, panel))

    def box(self, *a, **o):
        self.raw(box, *a, **o)

    def tube(self, *a, **o):
        self.raw(tube, *a, **o)

    def lathe(self, *a, **o):
        self.raw(lathe, *a, **o)

    def disc(self, *a, **o):
        self.raw(disc, *a, **o)

    def prism(self, *a, **o):
        self.raw(prism, *a, **o)

    def handle(self, z, y, w=.19):
        self.recess([(z, y), (z - w, y + .005), (z - w, y - .030), (z, y - .035)], 'side', .022, 'dark', .015)
        self.piece([(z + .005, y + .005), (z - w - .005, y + .011), (z - w - .005, y - .013), (z + .005, y - .019)], 'side', -.002, .012, 'paint', .010, .003, last=1)
        self.piece(circle(z - w - .030, y - .012, .010, n=16), 'side', -.002, .003, 'metal', 0, last=0)

    def cap(self, z, y, r, s=1):
        """A racing fuel cap on one flank: a dished ring with bolts and a lever."""
        where = 'left' if s > 0 else 'right'
        self.recess(circle(z, y, r, n=32), where, .010, 'metal', 0)
        self.halo(circle(z, y, r * .92, n=32), where, -.010, .003, r * .16, 'metal', last=1)
        x = self.side_x(z, y, s)
        for k in range(6):
            a = k * math.pi / 3
            self.done.append(tag(disc(s * (x + .001), y + math.sin(a) * r * .92, z + math.cos(a) * r * .92, 'x', .0045, s * .004, 8, 'dark'), 0))
        self.done.append(tag(box(s * (x - .002), y, z, .008, r * .30, r * 1.35, 'trim', .002), 1))

    def pins(self, spots, where='top'):
        """Lock pins of a bonnet or a boot lid at (x, z)."""
        for x, z in spots:
            for s in (-1, 1) if x else (1,):
                y = self.above(s * x, z)
                self.done.append(tag(disc(s * x, y - .001, z, 'y', .021, .0035, 20, 'metal'), 1, 'bonnet' if z > 0 else 'deck'))
                self.done.append(tag(disc(s * x, y, z, 'y', .0065, .014, 10, 'metal'), 0, 'bonnet' if z > 0 else 'deck'))

    def wiper(self, foot, tip, blade=.46, turn=0., rear=False):
        """A wiper at rest: foot and tip are (x, z), for a rear window (x, y); turn: angle of the blade against the arm."""
        at = (lambda x, q, t: (x, q, self.end_z(x, q) - t)) if rear else (lambda x, q, t: (x, self.above(x, q) + t, q))
        a, b = np.array(foot, float), np.array(tip, float)
        arm = [at(*(a + (b - a) * t), .012 + .012 * math.sin(t * math.pi)) for t in np.linspace(0, 1, 7)]
        self.done.append(tag(tube(arm, .0065, 'rubber', 6), 1))
        d = (b - a) / np.linalg.norm(b - a)
        e = d * math.cos(turn) + np.array([-d[1], d[0]]) * math.sin(turn)
        path = [at(*(b + e * blade * t), .007) for t in np.linspace(-.5, .5, 11)]
        self.done.append(tag(tube(path, .007, 'rubber', 6), 1))
        self.done.append(tag(ball(*at(*a, .004), .020, .014, .020, 'trim', 12, 8), 1))

    def tow(self, x, y, z, s=-1, mat='strap'):
        """A cloth loop bolted under the bumper; s: which way it hangs out."""
        P = [(0, 0), (.10, .012), (.150, -.030), (.115, -.062), (.0, -.020)]
        path = curve2([(x, y + b, z + s * a) for a, b in P], 5)
        self.done.append(tag(sweep([[(p[0] - .017, p[1], p[2]), (p[0] + .017, p[1], p[2]), (p[0] + .017, p[1] + .004, p[2]), (p[0] - .017, p[1] + .004, p[2])] for p in path], mat, 'strap'), 1))

    def tow_ring(self, x, y, z, r=.040, mat='strap', s=-1):
        """A steel eye that sticks out of the bumper."""
        eye = [(x + math.sin(a) * r, y + math.cos(a) * r, z + s * .012) for a in np.linspace(0, 2 * math.pi, 25)[:-1]]
        self.done.append(tag(loop_tube(eye, r * .24, mat, 8), 1))
        self.done.append(tag(box(x, y + r, z - s * .02, r * .55, r * .45, .07, mat, .003), 1))

    def shackle(self, x, y, z, mat='strap'):
        """A bow shackle on a lug, for the rough."""
        s = math.copysign(1, z)
        self.done.append(tag(box(x, y, z - s * .015, .018, .060, .075, 'dark', .004), 1))
        ring_ = [(x + math.sin(a) * .036, y - .008, z + s * (.030 - math.cos(a) * .042)) for a in np.linspace(.5, 2 * math.pi - .5, 15)]
        self.done.append(tag(tube(ring_, .0095, mat, 8), 1))
        self.done.append(tag(tube([(x - .040, y - .008, z), (x + .040, y - .008, z)], .009, 'metal', 8), 1))

    def antenna(self, x, z, h=.055, mat='trim'):
        """A fin on the roof."""
        y = self.above(x, z)
        out = [(z + .075, y - .012), (z + .030, y + h * .45), (z - .035, y + h), (z - .062, y + h * .92), (z - .070, y - .012)]
        self.done.append(tag(bevel(prism(round_poly(out, .012), 'side', x - .013, x + .013, mat), .007, 2), 1))

    def rod(self, x, z, h, lean=.30):
        """A thin whip antenna."""
        y = self.above(x, z)
        self.done.append(tag(tube([(x, y, z), (x, y + h, z - h * lean)], .0028, 'rubber', 5), 0))
        self.done.append(tag(disc(x, y - .002, z, 'y', .014, .016, 12, 'trim'), 0))

    def scoop(self, z0, z1, w, h, mat='paint', panel='bonnet'):
        """A scoop on the bonnet or the roof from z0 up to its mouth at z1."""
        rows = []
        for t in np.linspace(0, 1, 17):
            z, k = z0 + (z1 - z0) * t, math.sin(min(1, t * 1.25) * math.pi / 2)**1.2
            row = []
            for u in np.linspace(-1, 1, 15):
                x = u * w * (.80 + .20 * k)
                row.append((x, self.above(x, z) - .012 + h * k * (1 - abs(u)**5), z))
            rows.append(row)
        self.done.append(tag(sheet(rows, -.010, mat, 'scoop'), 3, panel))
        wall = [(u * w * .97, self.above(u * w, z1 - .09) - .014 + h * .98 * (1 - abs(u)**5)) for u in np.linspace(-1, 1, 15)]
        self.done.append(tag(prism(wall, 'end', z1 - .10, z1 - .08, 'dark'), 2, panel))
        self.done.append(tag(box(0, self.above(0, z1) + h * .46, z1 - .035, w * 1.77 - .030, .008, .05, 'metal', .002), 1, panel))

    def spare(self, x, y, z, axis):
        """A fifth wheel: its outer face looks back (z) or up (y)."""
        q = spare_wheel(self.C)
        if axis == 'z':
            shift(q, lambda a, b, c: (x + c, y + b, z - a))
        else:
            shift(q, lambda a, b, c: (x - b, y + a, z + c))
        self.done.append(tag(q, 3))

    def blinds(self, zs, half, long, low, high, mat='trim'):
        """Slats over the rear window: each rises towards its rear edge; a rail on each side holds them."""
        for z in zs:
            rows = [[(u * half, self.above(u * half, z - long * t) + low + (high - low) * t, z - long * t) for u in np.linspace(-1, 1, 13)] for t in (0, .5, 1)]
            self.done.append(tag(sheet(rows, -.006, mat, 'slat'), 2))
        for s in (-1, 1):
            x = s * (half - .02)
            path = [(x, self.above(x, z) + low + .012, z) for z in np.linspace(zs[0] + .03, zs[-1] - long, 9)]
            self.done.append(tag(tube(path, .011, mat, 6), 1))

    def flaps(self, z, w, y0, y1, mat='strap', word=None):
        """Rubber flaps behind the wheels."""
        for s in (-1, 1):
            x = s * self.C['wx']
            self.done.append(tag(box(x, (y0 + y1) / 2, z, w, y1 - y0, .007, mat, .002, rx=.06), 2))
            if word:
                self.done.append(tag(letters(word, lambda u, v, t: (x - u, y0 + .045 + v, z - .0050 - t - (y0 + .045 + v - (y0 + y1) / 2) * .06), .036, .0015, 'plate', weight=.2), 0))

    # --- under and inside
    def suspension(self, spring='strap', drive='rear', axle=False):
        """Arms, springs and shafts behind the wheels; axle: one rigid beam at the back."""
        C = self.C
        r, wx, half = C['r'], C['wx'], C['tw'] / 2
        for k, z in enumerate(C['ax']):
            hub, inner = wx - half * .55, .30
            if axle:
                self.done.append(tag(tube([(-hub, r, z), (hub, r, z)], .042, 'under', 10), 2))
                self.done.append(tag(ball(0, r, z, .135, .125, .15, 'under', 16, 10), 2))
            for s in (-1, 1):
                for dz in (-.17, .17):
                    self.done.append(tag(tube([(s * inner, r * .74, z + dz), (s * hub, r * .60, z + dz * .15)], .017, 'under', 8), 1))
                top = min(r * 2.05, self.above(s * .52, z) - .06)
                a, b = Vector((s * (hub - .15), top, z - .02)), Vector((s * (hub - .05), r * .66, z - .02))
                self.done.append(tag(tube([tuple(a), tuple(b)], .020, 'under', 8), 1))
                n, d = 6, b - a
                coil = [tuple(a + d * (.08 + .62 * t) + Vector((math.cos(t * n * 2 * math.pi) * .046, 0, math.sin(t * n * 2 * math.pi) * .046))) for t in np.linspace(0, 1, n * 10 + 1)]
                self.done.append(tag(tube(coil, .0085, spring, 6), 1))
                if k == 1 and not axle or drive == 'all':
                    self.done.append(tag(tube([(s * .16, r * .98, z), (s * hub, r, z)], .020, 'metal', 8), 1))
                self.done.append(tag(lathe([(-.05, .055), (.03, .055), (.03, .035), (-.05, .035)], s * hub, r, z, 'x', 20, 'under'), 1))

    def cabin(self, z0, z1, y0, seat, roof, cage='full', dash=.60, rear=None, colour='belt', visor='dark', seats=2, wide=.36):
        """What stands behind real glass. z0, z1: back and front wall, y0: floor, seat: z of the seat, roof: height above it."""
        self.lining(z0, z1, y0)
        out = []
        x0 = wide
        for x in (-x0, x0)[:seats]:
            out += self.bucket(x, y0, seat, colour)
        # the dash with a hood over the instruments, a screen and a bar of switches
        dy = y0 + .43
        below = lambda x, y, z: (x, min(y, self.above(x, z) - .035), z)
        rows = []
        for u in np.linspace(-1, 1, 25):
            x = u * .66
            hood = .050 * math.exp(-((x - x0) / .17)**4)
            z = dash - .055 * u * u
            top = [(dy + .02, -.10), (dy + .085 + hood, -.085), (dy + .105 + hood, -.03), (dy + .085 + hood * .6, .10), (dy + .04, .42)]
            rows.append([(x, dy - .20, z - .02), *(below(x, y, z + q) for y, q in top), (x, dy - .20, z + .42)])
        out.append(tag(sweep(rows, 'cabin', 'dash'), 1))
        out.append(tag(box(x0, dy + .095, dash - .115, .205, .072, .012, 'screen', .003, rx=-.25), 1))
        out.append(tag(box(0, dy + .015, dash - .125, .20, .13, .014, 'trim', .004, rx=-.12), 1))
        out.append(tag(box(0, dy + .038, dash - .134, .165, .062, .004, 'screen', 0, rx=-.12), 1))
        out.append(tag(box(0, y0 + .15, seat + .18, .21, .20, .80, 'cabin', .03), 1))
        out.append(tag(tube([(.02, y0 + .24, seat + .30), (.03, y0 + .42, seat + .33)], .011, 'metal', 8), 0))
        out.append(tag(ball(.03, y0 + .435, seat + .333, .024, .027, .024, 'trim', 12, 8), 0))
        out += self.steering(x0, dy, dash) + self.driver(x0, y0, seat, dy, dash, visor)
        out += getattr(self, 'cage_' + cage)(z0, y0, seat, roof) if cage else []
        for name, *a in rear or ():
            out += getattr(self, 'cargo_' + name)(z0, y0, *a)
        self.done += out

    def lining(self, z0, z1, y0):
        """The skin again from the inside, with holes where the windows are."""
        C = self.C
        a = paint_as(self.shell(-.034), 'cabin')
        inner = min(.60, C['wx'] - C['tw'] / 2 - .105)
        lift_ = C['r'] * 2 + C['archy'] + .11
        room = [(-inner, y0), (inner, y0), (inner, lift_), (1.3, lift_ + .02), (1.3, 2.4), (-1.3, 2.4), (-1.3, lift_ + .02), (-inner, lift_)]
        boolean(a, prism(room, 'end', z0, z1, 'cabin'), 'INTERSECT')
        holes = [(offset(p, -.012), w) for p, w in self.windows]
        for p, w in holes:
            boolean(a, ring(p, AXIS[w], *((C['glass']['y'], 2.3) if w == 'top' else self.span(w)), .004, 'gone'))
        with edit(a) as bm:
            # where the skin folds sharply the shrunken copy sticks out of it
            near = lambda v: self.tree().find_nearest(v.co)
            out = {v for v in bm.verts if (v.co - near(v)[0]).dot(near(v)[1]) > -.020}
            gone = [g for g in bm.faces if ORDER[g.material_index] == 'gone' or self.facing(g, holes, C['glass']['y']) or out.intersection(g.verts)]
            bmesh.ops.delete(bm, geom=gone, context='FACES')
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        self.done.append(tag(a, 1))

    @staticmethod
    def facing(face, areas, y_min=0.):
        """Whether a face of the skin lies in one of the areas [(outline, where)]."""
        c, n = face.calc_center_median(), face.normal
        x, y, z, nx, ny, nz = c.x, c.z, -c.y, n.x, n.z, -n.y
        if y < y_min:
            return False
        for p, w in areas:
            if w in ('left', 'right') and abs(nx) > .3 and nx * (1 if w == 'left' else -1) > 0 and within(p, z, y) or w == 'top' and ny > .2 and within(p, x, z) \
                    or w == 'rear' and z < 0 and nz < -.1 and within(p, x, y) or w == 'front' and z > 0 and nz > .1 and within(p, x, y):
                return True
        return False

    def bucket(self, x, y0, z, colour):
        """A racing seat: one shell with high sides, openings for the belts, the belts. It ends low enough to show a helmet from behind."""
        room = min(.70, min(self.above(x + s * .20, z - .305) for s in (-1, 1)) - .085 - y0)
        low = min(1, (room - .42) / .45)
        high = lambda y: y0 + (y if y < .42 else .42 + (y - .42) * low)
        path = curve2([(z + .26, y0 + .20), (z + .10, y0 + .145), (z - .09, y0 + .13), (z - .17, y0 + .20), (z - .225, y0 + .42), (z - .275, high(.66)), (z - .30, high(.80)), (z - .305, high(.87))], 5)
        rows, n = [], len(path)
        for i, (a, b) in enumerate(path):
            t = i / (n - 1)
            half = np.interp(t, [0, .25, .45, .62, .78, .88, 1], [.225, .23, .235, .255, .225, .150, .125])
            side = np.interp(t, [0, .2, .42, .62, .80, .90, 1], [.05, .09, .12, .13, .10, .085, .03])
            d = np.array(path[min(i + 1, n - 1)]) - np.array(path[max(i - 1, 0)])
            d /= np.linalg.norm(d)
            out = (-d[1], d[0]) if d[0] < 0 else (d[1], d[0])
            up = np.array([d[1], -d[0]])  # towards the driver
            row = []
            for u in np.linspace(-1, 1, 15):
                k = max(0, abs(u) - .55) / .45
                q = side * k**1.6
                row.append((x + u * half * (1 - .06 * k), b + up[1] * q, a + up[0] * q))
            rows.append(row)
        out = [tag(sheet(rows, -.022, 'cabin', 'seat'), 1)]
        top = [(z - .290, high(.72)), (z - .255, high(.60)), (z - .205, y0 + .42), (z - .145, y0 + .27)]
        for s in (-1, 1):
            band = curve2([(x + s * (.062 + .02 * t), b, a + .012 + .055 * math.sin(math.pi * min(1, t * 1.25))) for t, (a, b) in zip((0, .33, .66, 1), top)], 4)
            out.append(tag(tube(band, .024, colour, 6, flat=.12), 1))
        out.append(tag(box(x, y0 + .28, z - .105, .075, .055, .016, 'metal', .004, rx=-.3), 0))
        out.append(tag(box(x, high(.745), z - .323, .15, .030, .010, 'dark', .003, rx=-.12), 0))
        return out

    def steering(self, x, dy, dash):
        """A flat-bottomed wheel on its column."""
        cy, cz, tilt = dy + .010, dash - .27, .42
        at = lambda a, b, t=0.: (x + a, cy + b * math.cos(tilt) + t * math.sin(tilt), cz - b * math.sin(tilt) * -1 - t * math.cos(tilt))
        ring_ = [at(math.cos(a) * .168, max(math.sin(a) * .158, -.118)) for a in np.linspace(0, 2 * math.pi, 29)[:-1]]
        out = [tag(loop_tube(ring_, .0135, 'cabin', 8), 1)]
        for a in (0, math.pi, -math.pi / 2):
            out.append(tag(tube([at(math.cos(a) * .03, math.sin(a) * .03), at(math.cos(a) * .155, math.sin(a) * (.110 if a < 0 else .155))], .010, 'metal', 6), 0))
        out.append(tag(tube([at(0, 0, .022), at(0, 0, -.15)], .034, 'trim', 14), 1))
        return out

    def driver(self, x, y0, seat, dy, dash, visor):
        """A driver with a helmet, hands on the wheel."""
        hz = seat - .135
        # the helmet keeps clear of the roof on all sides
        room = [self.above(x + a * .085, hz + b * .10) - .142 * math.sqrt(1 - .455 * a * a - .444 * b * b) for a, b in itertools.product((-1, 0, 1), repeat=2)]
        hy = min(y0 + .735, min(room) - .045)
        chin = lambda a, b, c: (a * (1 - .10 * max(0, -b)), b, c * (1 + .16 * max(0, -b) * max(0, c) + .05 * max(0, c)))
        out = [tag(ball(x, hy, hz, .126, .142, .150, 'helmet', 28, 20, chin), 1)]
        out.append(tag(shield(x, hy, hz, (.1285, .1445, .1535), -.32, .40, 1.15, 'chrome' if visor == 'mirror' else 'trim', chin), 1))
        out.append(tag(shield(x, hy, hz, (.1275, .1435, .1515), .46, .94, .55, 'accent', chin), 1))
        out.append(tag(shield(x, hy, hz, (.1275, .1435, .1515), -.30, .30, .80, 'accent', chin, back=math.pi), 1))
        out.append(tag(ball(x, hy - .165, hz - .005, .115, .055, .105, 'dark', 18, 10), 1))
        chest = lambda a, b, c: (a * (1 - .18 * max(0, -b)), b, c * (.86 + .14 * b))
        out.append(tag(ball(x, hy - .355, hz - .015, .205, .230, .130, 'suit', 20, 14, chest), 1))
        for s in (-1, 1):
            out.append(tag(ball(x + s * .165, hy - .235, hz + .005, .075, .070, .080, 'suit', 14, 10), 1))
            hand = (x + s * .160, dy + .045, dash - .262)
            out.append(tag(tube([(x + s * .175, hy - .245, hz + .02), (x + s * .235, hy - .40, hz + .13), (x + s * .225, dy + .01, dash - .40), hand], .040, 'suit', 10, 5), 1))
            out.append(tag(ball(*hand, .040, .046, .042, 'dark', 12, 8), 1))
            out.append(tag(tube([(x + s * .10, y0 + .22, seat - .02), (x + s * .13, y0 + .34, seat + .30), (x + s * .11, y0 + .16, dash + .02)], .066, 'suit', 10, 4), 1))
            out.append(tag(tube([(x + s * .062, hy - .135, hz - .10), (x + s * .070, hy - .165, hz + .02), (x + s * .078, hy - .30, hz + .115), (x + s * .070, hy - .46, hz + .125)], .023, 'belt', 6, 4, flat=.16), 0))
        return out

    # --- cages of tubes and what lies behind the seats
    def bar(self, path, r=.019, smooth=0, mat='cage', last=1):
        """A bar of the cage that stays under the roof."""
        path = [tuple(q) for q in curve2(path, smooth)] if smooth else [tuple(np.array(a) + (np.array(b) - a) * t) for a, b in zip(path, path[1:]) for t in (0, .25, .5, .75)] + [path[-1]]
        return tag(tube([(x, min(y, self.above(x, z) - .045 - r), z) for x, y, z in path], r, mat, 8), last)

    def cage_full(self, z0, y0, seat, roof):
        """Main hoop, cross, stays to the back, bars along the roof and the pillars."""
        z, w, top = seat - .42, .56, roof - .055
        out = [self.bar([(w, y0, z), (w, y0 + .46, z), (w - .10, roof - .14, z), (w - .22, top, z), (-w + .22, top, z), (-w + .10, roof - .14, z), (-w, y0 + .46, z), (-w, y0, z)], .021, 4)]
        out.append(self.bar([(-w, y0 + .40, z), (w, y0 + .40, z)]))
        out.append(self.bar([(-w + .02, y0 + .02, z), (w - .13, roof - .12, z)]))
        out.append(self.bar([(w - .02, y0 + .02, z), (-w + .13, roof - .12, z)]))
        for s in (-1, 1):
            out.append(self.bar([(s * (w - .15), roof - .09, z - .01), (s * (w - .10), y0 + .42, z0 + .20)]))
            out.append(self.bar([(s * (w - .10), roof - .13, z + .01), (s * (w - .06), roof - .10, seat + .20), (s * (w + .03), roof - .30, seat + .62)], .017, 4))
        out.append(self.bar([(w - .11, y0 + .42, z0 + .20), (-w + .20, roof - .10, z - .02)], .017))
        out.append(self.bar([(-w + .11, y0 + .42, z0 + .20), (w - .20, roof - .10, z - .02)], .017))
        return out

    def cage_half(self, z0, y0, seat, roof):
        """A single hoop with two stays."""
        z, w, top = seat - .42, .56, roof - .055
        out = [self.bar([(w, y0, z), (w, y0 + .46, z), (w - .10, roof - .14, z), (w - .22, top, z), (-w + .22, top, z), (-w + .10, roof - .14, z), (-w, y0 + .46, z), (-w, y0, z)], .021, 4)]
        out.append(self.bar([(-w, y0 + .40, z), (w, y0 + .40, z)]))
        return out + [self.bar([(s * (w - .15), roof - .09, z - .01), (s * (w - .12), y0 + .42, z0 + .20)]) for s in (-1, 1)]

    def cargo_shelf(self, z0, y0, y, z1):
        """A shelf under the rear window with a strut across."""
        return [tag(box(0, y, (z0 + z1) / 2, 1.16, .024, z1 - z0, 'cabin', .008), 1), self.bar([(-.56, y + .055, z0 + .22), (.56, y + .055, z0 + .22)], .016, mat='metal')]

    def cargo_bottle(self, z0, y0, x, y, z, mat='belt'):
        """A pressure bottle with a valve, held by two bands."""
        out = [tag(lathe([(-.19, 1e-3), (-.19, .055), (-.16, .066), (.13, .066), (.17, .045), (.19, .020), (.215, .018), (.215, 1e-3)], x, y, z, 'x', 20, mat), 1)]
        return out + [tag(lathe([(a - .010, .066), (a - .010, .070), (a + .010, .070), (a + .010, .066)], x, y, z, 'x', 20, 'metal'), 0) for a in (-.09, .07)]

    def cargo_engine(self, z0, y0, y, z):
        """An engine in the middle of the car: two banks, a plenum and its pipes, a brace above."""
        out = [tag(box(0, y - .10, z, .50, .16, .62, 'metal', .02), 1), tag(box(0, y + .085, z, .20, .055, .54, 'carbon', .02), 1)]
        for s in (-1, 1):
            out.append(tag(box(s * .20, y + .02, z, .13, .075, .56, 'strap', .018, rz=-s * .5), 1))
            for k in range(4):
                a = z + .20 - k * .135
                out.append(tag(tube([(s * .16, y + .035, a), (s * .13, y + .105, a), (s * .07, y + .10, a)], .022, 'metal', 8, 4), 1))
            out.append(self.bar([(s * .50, y + .02, z0 + .12), (s * .06, y + .15, z), (s * .50, y + .02, z + .42)], .014, mat='metal'))
        return out

    def cargo_tank(self, z0, y0, y, z, w=.62, h=.20, d=.30):
        """A fuel cell under two straps."""
        out = [tag(box(0, y, z, w, h, d, 'metal', .03), 1), tag(disc(w * .22, y + h / 2, z, 'y', .055, .022, 20, 'trim'), 1)]
        return out + [tag(box(s * w * .30, y, z, .030, h + .008, d + .008, 'dark', .004), 1) for s in (-1, 1)]

    def cargo_box(self, z0, y0, x, y, z, w, h, d, mat='dark', ry=0.):
        """A hard case with a lid line and latches."""
        out = [tag(box(x, y, z, w, h, d, mat, .016, ry=ry), 1), tag(box(x, y + h * .20, z, w + .006, .012, d + .006, 'trim', .002, ry=ry), 1)]
        return out + [tag(box(x + s * w * .28 * math.cos(ry), y + h * .16, z - s * w * .28 * math.sin(ry) - d / 2 * math.cos(ry), .035, .050, .012, 'metal', .002, ry=ry), 0) for s in (-1, 1)]

    # --- mirrors
    def mirrors(self, mat='accent'):
        """Caps with real glass on a stalk; the glass looks back."""
        for s in (1, -1):
            self.mirror(s, mat)

    def mirror(self, s, mat):
        mx, my, mz = self.C['mirror']
        cap = self.C['cap']
        rows = []
        for t in np.linspace(0, 1, 13):
            # a rounded box that grows from the point in front to the rim around the glass
            k = math.sin(min(1, .10 + t * 1.02) * math.pi / 2)**.62
            row = []
            for a, b in squircle(.116, .060, 3.0, 40):
                row.append((s * (mx + a * k * (.96 if t < .98 else .93)), my + b * k * (1 - .22 * a / .116) * cap, mz + .078 - .112 * t - .10 * a))
            rows.append(row)
        body = tag(sweep(rows, mat, 'mirror'), 3, 'left' if s > 0 else 'right')
        back = [(s * (mx + a * .90), my + b * .90 * (1 - .22 * a / .116) * cap, mz + .078 - .1125 - .10 * a) for a, b in squircle(.116, .060, 3.0, 40)]
        face = tag(obj('glass', back, [tuple(range(40))], 'chrome'), 1, 'left' if s > 0 else 'right')
        with edit(face) as bm:
            for f in bm.faces:
                if -f.normal.y > 0:
                    f.normal_flip()
        foot = self.side_x(mz + .05, my - .075, s)
        foot = min(foot, mx - .10) if foot else mx - .22
        arm = [(s * (foot - .03), my - .085, mz + .045), (s * (foot + .02), my - .068, mz + .040), (s * (mx - .055), my - .038 * cap, mz + .022)]
        self.done += [body, face, tag(tube(arm, .017, 'trim', 10, 4, flat=.62), 2, 'left' if s > 0 else 'right')]
        self.done.append(tag(box(s * (mx + .095), my + .012, mz + .052, .012, .012, .055, 'turn', .003, ry=s * .35), 0, 'left' if s > 0 else 'right'))
