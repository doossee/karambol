// What stands where in the streets, so that nothing is put into something else: boxes on the ground, turned by their heading.
const CELL = 5;
const key = (i, j) => i * 100003 + j;

export class Room {
  constructor() {
    this.map = new Map();
  }
  // A box [x0, x1, z0, z1] around a point; ry as in all models: turns +z towards +x.
  take(x, z, ry, [x0, x1, z0, z1]) {
    const o = { x, z, c: Math.cos(ry), s: Math.sin(ry), x0, x1, z0, z1 }, r = Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1));
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
        const k = key(i, j), l = this.map.get(k);
        if (l)
          l.push(o);
        else
          this.map.set(k, [o]);
      }
  }
  disc(x, z, r) {
    this.take(x, z, 0, [-r, r, -r, r]);
  }
  // Is there nothing within r of the point?
  free(x, z, r) {
    const R = Math.ceil(r / CELL), i0 = Math.floor(x / CELL), j0 = Math.floor(z / CELL);
    for (let i = i0 - R; i <= i0 + R; i++)
      for (let j = j0 - R; j <= j0 + R; j++)
        for (const o of this.map.get(key(i, j)) || []) {
          const dx = x - o.x, dz = z - o.z, a = dx * o.c - dz * o.s, b = dx * o.s + dz * o.c;
          if (Math.hypot(a - Math.min(o.x1, Math.max(o.x0, a)), b - Math.min(o.z1, Math.max(o.z0, b))) < r)
            return false;
        }
    return true;
  }
  // The same for a box of the given width and length whose front looks along ry.
  open(x, z, ry, w, l) {
    const n = Math.max(1, Math.round(l / w)), s = Math.sin(ry), c = Math.cos(ry);
    for (let k = 0; k < n; k++) {
      const o = (k + .5) / n * l - l / 2;
      if (!this.free(x + s * o, z + c * o, w / 2))
        return false;
    }
    return true;
  }
}
