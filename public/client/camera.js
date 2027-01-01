
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const lerp = (a, b, k) => a + (b - a) * k;
// The camera behind the car. It follows where the car goes, not only where it points, so a slide is seen from the side;
// it falls back under power, comes closer under braking, leans into bends and feels landings, kerbs and blows.
export class Chase {
  constructor(cam, h, y) {
    this.cam = cam;
    this.reset(h, y);
    this.shake = 0;
    this.sway = 1;
    this.t = 0;
  }
  reset(h, y) {
    Object.assign(this, { h, y, slope: 0, back: 0, roll: 0, dip: 0, dipV: 0, ax: 0, near: 0 });
  }
  hit(k) { this.shake = Math.min(1.5, this.shake + k); }
  // c: the car: x y z on the screen, h, vx vz, top, and what its body feels: ax, ay, slope, land, buzz, boost, air. look: backwards.
  // orbit: angle around the car. show: 1 looks at the car itself, low and close, as before the start; 0 is the driving view.
  update(dt, c, look, orbit = 0, show = 0) {
    const { cam } = this, v = Math.hypot(c.vx, c.vz), go = v > 3 ? wrap(Math.atan2(c.vx, c.vz) - c.h) : 0, ahead = Math.abs(go) < 1.9;
    this.t += dt;
    // Below 8 m/s the body decides, above 13 mostly the direction of travel.
    const want = c.h + (ahead ? go * .72 * ramp(v, 8, 13) : 0), rate = lerp(4.2, 8.5, ramp(v, 6, 45));
    this.h += wrap(want - this.h) * (1 - Math.exp(-rate * dt));
    this.y += (c.y - this.y) * (1 - Math.exp(-(c.air ? 7 : 16) * dt));
    this.y = clamp(this.y, c.y - 1.6, c.y + .9);
    this.slope += (clamp(c.slope, -.3, .3) - this.slope) * (1 - Math.exp(-4 * dt));
    this.ax += (clamp(c.ax, -34, 26) - this.ax) * (1 - Math.exp(-7 * dt));
    this.back += (this.ax * (this.ax > 0 ? .045 : .024) - this.back) * (1 - Math.exp(-5 * dt));
    this.roll += (clamp(c.ay * .0017, -.062, .062) - this.roll) * (1 - Math.exp(-4.5 * dt));
    if (c.land > 1.5)
      this.dipV -= Math.min(c.land, 12) * .30;
    // In small steps: one step of a slow frame would make the spring grow instead of settle.
    for (let left = dt; left > 1e-6; left -= 1 / 60) {
      const e = Math.min(left, 1 / 60);
      this.dipV += (-this.dip * 150 - this.dipV * 15) * e;
      this.dip = clamp(this.dip + this.dipV * e, -.45, .25);
    }
    this.shake *= Math.exp(-5.5 * dt);
    const k = this.sway * Math.min(1.5, this.shake + c.buzz * .16 + ramp(v, 45, 85) * .035 + (c.boost ? .06 : 0));
    const n = (f, p) => Math.sin(this.t * f + p) * .6 + Math.sin(this.t * f * 1.73 + p * 2.1) * .4;
    const jx = n(61, 0) * k * .11;
    const jy = n(71, 2) * k * .13;
    const jr = n(47, 4) * k * .013;
    let D = lerp(6 + v * .009 + this.back, 5.1, show);
    const a = this.h + (look ? Math.PI : 0) + orbit;
    const sx = Math.sin(a);
    const sz = Math.cos(a);
    const S = (look ? -1 : 1) * this.slope * .85;
    const y = this.y + this.dip;
    // Low behind a low car, higher behind a tall one, so that the road shows over every roof.
    const eye = clamp((c.tall || 1.3) + .45, 1.7, 2.4);
    // With the tail to the barrier it comes closer and looks over the roof instead of standing among the spectators.
    const free = c.room ? c.room(c.x - sx * D, c.z - sz * D) : 1, up = (1 - free) * D;
    D *= free;
    const far = lerp(7, 0, show);
    cam.position.set(c.x - sx * D - sz * jx, y + lerp(eye, .86, show) - S * D + up * .8 + jy, c.z - sz * D + sx * jx);
    cam.lookAt(c.x + sx * far, y + lerp(eye - .4, .66, show) - up * 1.1 + S * far + clamp(this.ax, -30, 10) * .0085 + jy * .6, c.z + sz * far);
    cam.rotateZ((look ? -1 : 1) * -this.roll + jr);
    const fov = lerp(51 + Math.min(v, 95) * .205 + (c.boost ? 7.5 : 0), 40, show);
    cam.fov = show > .01 ? fov : cam.fov + (fov - cam.fov) * (1 - Math.exp(-(fov > cam.fov ? 5.5 : 2.6) * dt));
    cam.updateProjectionMatrix();
  }
}
