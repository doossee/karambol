// Sharpness of the picture (scene pixels per point) follows the machine: down as soon as frames come late, up only after a long
// smooth stretch. A step up that made frames late is taken back and not tried again for a minute, so the picture never pumps.
const STEP = .1;
const LATE = .0175;
const LOOK = 60;
const CALM = 8, REST = 60;

export class Pace {
  // screen: pixels of the screen per point.
  constructor(screen) {
    this.high = Math.min(2, screen);
    this.low = screen < 1.5 ? .8 : 1;
    this.start(1.4);
  }
  start(sharp) {
    this.long = 0;
    this.sharp = Math.min(this.high, sharp);
    this.skip = 2;
    this.calm = 0;
    this.rest = 0;
    this.n = this.sum = 0;
    this.up = false;
  }
  // dt: seconds since the last frame. True when the sharpness has changed.
  tick(dt) {
    // A single long frame is loading; when all of them are long the machine is slow.
    this.long = dt > .09 ? this.long + 1 : 0;
    if (document.hidden || dt > .09 && this.long < 8)
      return false;
    if (this.skip > 0) {
      this.skip -= dt;
      return false;
    }
    this.rest -= dt;
    this.sum += dt;
    if (++this.n < LOOK && this.sum < 1.5)
      return false;
    const mean = this.sum / this.n;
    this.n = this.sum = 0;
    if (mean > LATE) {
      if (this.up)
        this.rest = REST;
      return this.step(mean > .03 ? -3 * STEP : -STEP);
    }
    this.up = false;
    this.calm += mean * LOOK;
    if (this.calm < CALM || this.rest > 0 || this.sharp >= this.high)
      return false;
    this.step(STEP);
    return this.up = true;
  }
  step(d) {
    const s = Math.round(Math.min(this.high, Math.max(this.low, this.sharp + d)) * 10) / 10, changed = s !== this.sharp;
    this.sharp = s;
    this.calm = 0;
    this.skip = .5;
    return changed;
  }
}
