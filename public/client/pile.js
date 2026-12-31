import * as THREE from 'three';

// Meshes in the making: many small shapes with one material, joined per stretch of road, so that a whole trackside costs one draw per stretch.
// A frame is { o, x, y, z }: origin and axes in the world. A look is { c: tint, r: roughness, m: metal, g: glow }.
const SIZE = 14; // place 3, normal 3, picture 2, tint 3, roughness, metal, glow
export class Pile {
  constructor() {
    this.a = new Float32Array(SIZE * 4096);
    this.ix = [];
    this.n = 0;
  }
  vertex(x, y, z, nx, ny, nz, u, v, k, shade = 1) {
    let i = this.n * SIZE;
    if (i + SIZE > this.a.length) {
      const b = new Float32Array(this.a.length * 2);
      b.set(this.a);
      this.a = b;
    }
    const { a } = this, c = k.c;
    a[i++] = x;
    a[i++] = y;
    a[i++] = z;
    a[i++] = nx;
    a[i++] = ny;
    a[i++] = nz;
    a[i++] = u;
    a[i++] = v;
    a[i++] = c[0] * shade;
    a[i++] = c[1] * shade;
    a[i++] = c[2] * shade;
    a[i++] = k.r;
    a[i++] = k.m || 0;
    a[i] = k.g || 0;
    return this.n++;
  }
  // Corners counter-clockwise as seen from the front, in the frame; uv = [u0, v0, u1, v1] from the first corner to the third.
  quad(f, p, uv, look, shade = [1, 1, 1, 1], normals) {
    const { o, x: X, y: Y, z: Z } = f, [a, b, c] = p;
    let nx, ny, nz;
    if (!normals) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      nx = uy * vz - uz * vy;
      ny = uz * vx - ux * vz;
      nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
    }
    const at = this.n;
    for (let i = 0; i < 4; i++) {
      const [px, py, pz] = p[i];
      if (normals)
        [nx, ny, nz] = normals[i];
      this.vertex(o[0] + X[0] * px + Y[0] * py + Z[0] * pz, o[1] + X[1] * px + Y[1] * py + Z[1] * pz, o[2] + X[2] * px + Y[2] * py + Z[2] * pz,
        X[0] * nx + Y[0] * ny + Z[0] * nz, X[1] * nx + Y[1] * ny + Z[1] * nz, X[2] * nx + Y[2] * ny + Z[2] * nz,
        i === 1 || i === 2 ? uv[2] : uv[0], i > 1 ? uv[3] : uv[1], look, shade[i]);
    }
    this.ix.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  // Sides: f front (+z), b back, l, r, t top, d down. `foot` darkens the lower edge.
  box(f, [x0, x1], [y0, y1], [z0, z1], [u, v, w, h], look, sides = 'flrt', foot = 1) {
    const uv = [u, v, u + w, v + h], s = [foot, foot, 1, 1];
    if (sides.includes('f'))
      this.quad(f, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], uv, look, s);
    if (sides.includes('b'))
      this.quad(f, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], uv, look, s);
    if (sides.includes('l'))
      this.quad(f, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], uv, look, s);
    if (sides.includes('r'))
      this.quad(f, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], uv, look, s);
    if (sides.includes('t'))
      this.quad(f, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], uv, look);
    if (sides.includes('d'))
      this.quad(f, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], uv, look, [foot, foot, foot, foot]);
  }
  // A flat shape across x, such as the end of a wall: points counter-clockwise as seen along x (side 1) or against it (side -1).
  cap(f, x, points, [u, v, w, h], look, side) {
    const { o, x: X, y: Y, z: Z } = f, at = this.n;
    for (const [z, y] of points)
      this.vertex(o[0] + X[0] * x + Y[0] * y + Z[0] * z, o[1] + X[1] * x + Y[1] * y + Z[1] * z, o[2] + X[2] * x + Y[2] * y + Z[2] * z,
        X[0] * side, X[1] * side, X[2] * side, u + w * Math.min(1, Math.abs(z)), v + h * Math.max(0, Math.min(1, y)), look, .8);
    for (let i = 1; i < points.length - 1; i++)
      this.ix.push(at, side > 0 ? at + i + 1 : at + i, side > 0 ? at + i : at + i + 1);
  }
  mesh(material) {
    const buffer = new THREE.InterleavedBuffer(this.a.slice(0, this.n * SIZE), SIZE), g = new THREE.BufferGeometry();
    for (const [name, size, at] of [['position', 3, 0], ['normal', 3, 3], ['uv', 2, 6], ['color', 3, 8], ['look', 3, 11]])
      g.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, size, at));
    g.setIndex(this.ix);
    return new THREE.Mesh(g, material);
  }
}
