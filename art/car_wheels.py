"""Wheels: tyre with raised letters, rim, spokes, vented disc and caliper. The axle lies along x, the outer face looks to +x."""
import itertools
import math

import numpy as np

from car_kit import bevel, disc, join, lathe, letters, obj, sweep, tag

TAU = 2 * math.pi
LIP = .012  # width of the flat outer lip before the arms begin


def spoke(a0, lean, w0, w1, r0, ri, face, thick, power, mat, slot=0., N=12):
    """One arm from the hub to the rim. lean: how far it turns on the way, w0 and w1: half widths, face(t): x of its front, slot: depth of a milled channel."""
    rows = []
    for k in range(N + 1):
        t = k / N
        rad, ang = r0 + (ri - .004 - r0) * t, a0 + (lean[0] + (lean[1] - lean[0]) * t**power)
        h, x = w0 + (w1 - w0) * t, face(t)
        d = slot * min(1, min(t, 1 - t) * 7)
        sec = [(-h, -.007), (-h * .90, -.0015), (-h * .78, 0), (-h * .44, 0), (-h * .30, -d), (h * .30, -d), (h * .44, 0), (h * .78, 0), (h * .90, -.0015), (h, -.007), (h * .82, -thick), (-h * .82, -thick)]
        c, s = math.cos(ang), math.sin(ang)
        rows.append([(x + q, c * rad - s * u, s * rad + c * u) for u, q in sec])
    return sweep(rows, mat, 'spoke')


def tyre(C, W, ri):
    r, w, n = C['r'], C['tw'] / 2, W.get('blocks', 0)
    prof = [(-w * .80, ri + .004), (-w * .90, ri + .010), (-w * .94, ri + .020), (-w * .985, ri + (r - ri) * .42), (-w, r * .885), (-w * .985, r * .930), (-w * .945, r * .966), (-w * .86, r * .990)]
    if n:
        prof[5:] = [(-w * .97, r * .92), (-w * .84, r * .955)]
        tread = [(-w * .70, r * .960)]
    else:
        tread = [(-w * .78, r * .997)]
        for g, d in ((-.56, .006), (-.19, .0085), (.19, .0085), (.56, .006)):
            tread += [(w * g - d, r), (w * g - d * .75, r - .010), (w * g + d * .75, r - .010), (w * g + d, r)]
    prof = prof + tread + [(-tread[0][0], tread[0][1])] + [(-a, b) for a, b in prof[::-1]]
    out = [tag(lathe(prof, 0, 0, 0, 'x', 80, 'tyre'), 3)]
    if n:  # the open tread of a tyre for the rough: two rows of long blocks and claws on the shoulder
        v, f = [], []
        for i in range(n):
            for s in (-1, 1):
                a = (i + (.5 if s > 0 else 0)) / n * TAU
                for x0, x1, t0, t1, h0, top in ((.44, .985, -.27, .22, .900, 1.), (.03, .40, -.12, .32, .940, 1.), (.985, 1.02, -.22, .16, .900, .955)):
                    q, k = TAU / n, len(v)
                    for rad, inset in ((r * h0, 0), (r * top, .10)):
                        for x, t in ((x0, t0 + inset * .5), (x1 - .05 * (inset > 0), t0 + .06 + inset * .5), (x1 - .05 * (inset > 0), t1 + .06 - inset * .5), (x0, t1 - inset * .5)):
                            b = a + t * q
                            v.append((s * x * w, math.cos(b) * rad, math.sin(b) * rad))
                    f += [tuple(k + j for j in q_) for q_ in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))]
        out.append(tag(obj('blocks', v, f, 'tyre'), 2))
    side = [(ri + .020, w * .94), (ri + (r - ri) * .42, w * .985), (r * .885, w), (r * .93, w * .985)]
    mid = ri + (r - ri) * (.385 if n else .50)

    def bow(angle):
        def place(u, v, t):
            rad, a = mid + v, u / mid + angle
            return float(np.interp(rad, *zip(*side))) + t, math.cos(a) * rad, -math.sin(a) * rad
        return place
    h = (r - ri) * (.34 if n else .37)
    for a in (0, math.pi):
        out.append(tag(letters(W['brand'], bow(a), h, .0010, 'plate', wide=1.05, weight=.20, track=.30), 1))
    for a in (math.pi / 2, -math.pi / 2):
        out.append(tag(letters(W.get('size', 'RS 19'), bow(a), h * .62, .0008, 'tyre', wide=.9, weight=.18), 0))
    for rad in (ri + .020, ri + (r - ri) * (.62 if n else .755)):  # moulded rings
        x = float(np.interp(rad, *zip(*side)))
        out.append(tag(lathe([(x - .003, rad - .0022), (x + .0016, rad - .0008), (x + .0016, rad + .0008), (x - .003, rad + .0022)], 0, 0, 0, 'x', 80, 'tyre'), 0))
    return out


def arms_face(C, W):
    """x of the front of the arms, from the hub (0) to the rim (1)."""
    w = C['tw'] / 2
    top = w * .90 - .010 - W.get('lip', LIP) * .5
    return lambda t: top - w * W.get('dish', .26) * (1 - t**W.get('curve', 2.2))


def rim(C, W, ri):
    r, w = C['r'], C['tw'] / 2
    r0, thick = W.get('r0', .050), W.get('thick', .030)
    edge = 'lip' if W.get('lip') else 'rim'
    deep = W.get('lip', LIP)
    out = [tag(lathe([(w * .885, ri + .008), (w * .935, ri + .007), (w * .945, ri + .001), (w * .935, ri - .006), (w * .90, ri - .008), (w * .90 - .012, ri - .011), (w * .90 - .014 - deep, ri - .013), (w * .90 - .014 - deep, ri + .004)], 0, 0, 0, 'x', 80, edge), 3)]
    # the well of the rim, and its back painted dark: it shows through the open corners of the body
    out.append(tag(lathe([(w * .70, ri - .014), (w * .20, ri - .034), (-w * .55, ri - .034), (-w * .88, ri - .012), (-w * .93, ri + .006), (-w * .85, ri + .006), (-w * .5, ri - .020), (w * .2, ri - .022), (w * .70, ri - .006)], 0, 0, 0, 'x', 64, 'rim' if W.get('bright') else 'trim'), 3))
    face, n = arms_face(C, W), W['n']
    for i in range(n):
        for lean in W['arms']:
            out.append(tag(spoke(i / n * TAU, lean, *W['w'], r0, ri - .010, face, thick, W.get('power', 1.3), 'rim', W.get('slot', 0.)), 3))
    if W.get('web'):  # a thin web between twin arms near the hub
        rad = W['web']
        out.append(tag(lathe([(face(.1) - .010, 1e-3), (face(.1) - .010, rad), (face(.1) - .022, rad + .004), (face(.1) - .034, rad), (face(.1) - .034, 1e-3)], 0, 0, 0, 'x', 48, 'rim'), 2))
    hub = face(0)
    if W.get('lock'):  # one central nut
        out.append(tag(lathe([(hub - .05, 1e-3), (hub - .05, .062), (hub + .002, .060), (hub + .006, .046), (hub + .006, 1e-3)], 0, 0, 0, 'x', 40, 'rim'), 3))
        out.append(tag(lathe([(hub + .004, .012), (hub + .004, .036), (hub + .034, .033), (hub + .036, .028), (hub + .036, .012)], 0, 0, 0, 'x', 6, W['lock']), 1))
        out.append(tag(lathe([(hub + .004, 1e-3), (hub + .004, .013), (hub + .024, .012), (hub + .024, 1e-3)], 0, 0, 0, 'x', 16, 'dark'), 0))
    else:
        out.append(tag(lathe([(hub - .05, 1e-3), (hub - .05, .076), (hub - .004, .073), (hub + .001, .066), (hub + .001, .036), (hub + .010, .032), (hub + .013, .026), (hub + .013, 1e-3)], 0, 0, 0, 'x', 40, 'rim'), 3))
        out.append(tag(lathe([(hub + .0125, 1e-3), (hub + .0125, .018), (hub + .0148, .017), (hub + .0148, 1e-3)], 0, 0, 0, 'x', 20, 'accent'), 1))
        for i in range(W.get('nuts', 5)):
            a = (i + .5) / W.get('nuts', 5) * TAU
            out.append(tag(disc(hub - .004, math.cos(a) * .052, math.sin(a) * .052, 'x', .0105, .020, 6, 'metal', .25), 1))
    if W.get('bolts'):  # a clamp ring that holds the tyre, or the bolts of a split rim
        if W.get('blocks'):
            out.append(tag(lathe([(w * .88, ri + .012), (w * .97, ri + .010), (w * .985, ri + .004), (w * .985, ri - .016), (w * .97, ri - .022), (w * .88, ri - .024)], 0, 0, 0, 'x', 72, 'accent'), 3))
        rad, x = (ri - .006, w * .985) if W.get('blocks') else (ri - .014 - deep * .25, w * .90 - .013 - deep)
        for i in range(W['bolts']):
            a = i / W['bolts'] * TAU
            out.append(tag(disc(x, math.cos(a) * rad, math.sin(a) * rad, 'x', .0075, .007, 6, 'metal'), 1 if W.get('blocks') else 0))
    a = TAU / n * .5
    out.append(tag(lathe([(0, 1e-3), (0, .0042), (.030, .0034), (.034, .0034), (.034, 1e-3)], w * .72, math.cos(a) * (ri - .024), math.sin(a) * (ri - .024), 'x', 8, 'rubber'), 0))
    return out


def brake(C, W, ri):
    """Two plates with a gap between them and a bell, which turn with the wheel, and a caliper, which does not."""
    face, r0, r1 = arms_face(C, W), W.get('r0', .050), ri * .80
    back = lambda rad: face((rad - r0) / (ri - .014 - r0)) - W.get('thick', .030)
    # behind the arms: the caliper by its outer face, the bell by its front
    x = min(C['tw'] * .04, back(r1 * .64) - .066, back(r1 * .46) - .042)
    out = [tag(lathe([(x - .017, r1 * .56), (x - .017, r1), (x - .005, r1), (x - .005, r1 * .985), (x + .005, r1 * .985), (x + .005, r1), (x + .017, r1), (x + .017, r1 * .56)], 0, 0, 0, 'x', 64, 'disc'), 2)]
    out.append(tag(lathe([(x + .040, 1e-3), (x + .040, r1 * .46), (x + .034, r1 * .50), (x + .010, r1 * .52), (x + .010, r1 * .60), (x - .004, r1 * .60), (x - .004, 1e-3)], 0, 0, 0, 'x', 40, 'trim'), 2))
    for i in range(10):
        a = i / 10 * TAU
        out.append(tag(disc(x + .010, math.cos(a) * r1 * .555, math.sin(a) * r1 * .555, 'x', .0055, .005, 8, 'metal'), 0))
    # behind the axle, a little above it
    span, rows = .50, []
    for a in np.linspace(-span, span, 17):
        t = abs(a) / span
        k, g = 1 - .10 * t**4, .006 * (abs(math.sin(a / span * math.pi * 2)) < .25)
        sec = [(-.048, r1 * .66), (.030, r1 * .64), (.052 * k, r1 * .68), (.062 * k - g, r1 * .78), (.062 * k - g, r1 * .96), (.050 * k, r1 * 1.055), (-.030, r1 * 1.075), (-.048, r1 * 1.04)]
        rows.append([(x + q, rad * math.sin(a + .30), -rad * math.cos(a + .30)) for q, rad in sec])
    cal = [tag(bevel(sweep(rows, 'cal', 'caliper'), .003, 2), 2)]

    def flat(u, v, t):
        rad, a = r1 * .87 + v, u / (r1 * .87) + math.pi / 2 - .30
        return x + .0615 + t, math.cos(a) * rad, -math.sin(a) * rad
    return out, cal + [tag(letters('KBL', flat, .026, .0012, 'plate', wide=1.1, weight=.22), 0)]


def wheel(C):
    """The parts of one wheel: what turns and what stays."""
    W, ri = C['wheel'], C['r'] * C['wheel']['rim']
    turning, fixed = brake(C, W, ri)
    return tyre(C, W, ri) + rim(C, W, ri) + turning, fixed


def whirl(C):
    """A closed ring in front of the arms, which takes their place at speed; its shade `fine` is the share of the circle that they fill."""
    W, ri = C['wheel'], C['r'] * C['wheel']['rim']
    face, r0, r1 = arms_face(C, W), W.get('r0', .050), ri - .014
    n, rows = 40, 4
    v, share = [], []
    for k in range(rows + 1):
        t = k / rows
        rad, half = r0 + (r1 - r0) * t, W['w'][0] + (W['w'][1] - W['w'][0]) * t
        share += [min(.9, W['n'] * len(W['arms']) * half / (math.pi * rad))] * n
        v += [(face(t) + .004, math.cos(i / n * TAU) * rad, math.sin(i / n * TAU) * rad) for i in range(n)]
    f = []
    for a, b in itertools.product(range(rows), range(n)):
        i, j, up = a * n + b, a * n + (b + 1) % n, n
        f += [(i, i + up, j + up), (i, j + up, j)]
    o = tag(obj('whirl', v, f, 'whirl', recalc=False), 2)
    me = o.data
    me.attributes.new('last', 'INT', 'FACE').data.foreach_set('value', [2] * len(me.polygons))
    corner = [share[loop.vertex_index] for loop in me.loops]
    for name, value in (('wide', [.8] * len(corner)), ('fine', corner)):
        me.color_attributes.new(name, 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', np.repeat(value, 4).astype(np.float32))
    return o


def spare_wheel(C):
    """The same wheel without a brake, as one solid."""
    W, ri = C['wheel'], C['r'] * C['wheel']['rim']
    return join([o for o in tyre(C, W, ri) + rim(C, W, ri) if o['last'] > 1])
