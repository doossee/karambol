// Sharpness of the picture (scene pixels per point) follows the machine: down as soon as frames come late, up only after a long
// smooth stretch. A step up that made frames late is taken back and not tried again for a minute, so the picture never pumps.
const STEP = .1;
const LATE = .0175;
const LOOK = 60;
const CALM = 8, REST = 60;
// A coarser picture that comes no faster was not what held the machine up: an iPhone that saves its battery shows 30 pictures a second whatever
// they are. GAIN: what a step has to bring, a share of the time of a frame; VAIN: so many steps without it, and the sharpness comes back.
const GAIN = .04, VAIN = 2;

export class Pace {
  // screen: pixels of the screen per point; phone: a phone or a tablet, whose points are small.
  constructor(screen, phone = false) {
    this.high = Math.min(2, screen);
    // Below one pixel per point the picture of a phone is mud.
    this.low = phone ? Math.min(1, screen) : screen < 1.5 ? .8 : 1;
    // What the last race has found on each track.
    this.known = new Map();
    this.start(1.4);
  }
  // where: the track; a second race there begins with what the first one has come to.
  start(sharp, where = null) {
    this.long = 0;
    this.where = where;
    this.sharp = this.known.get(where) ?? Math.min(this.high, sharp);
    this.skip = 1;
    this.calm = 0;
    this.rest = 0;
    this.n = this.sum = 0;
    this.up = false;
    this.late = LATE;
    this.before = null;
    this.vain = 0;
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
    if (++this.n < LOOK && this.sum < 1)
      return false;
    const mean = this.sum / this.n, time = this.sum;
    this.n = this.sum = 0;
    if (mean > this.late) {
      if (this.up)
        this.rest = REST;
      const { before } = this, same = before && mean > before.mean * (1 - GAIN);
      this.vain = same ? this.vain + 1 : 0;
      if (this.vain >= VAIN) {
        // From here on only a frame later than these counts as late.
        this.late = Math.max(mean, before.mean) * 1.15;
        this.vain = 0;
        this.before = null;
        return this.step(before.sharp - this.sharp);
      }
      this.before = { mean: same ? before.mean : mean, sharp: same ? before.sharp : this.sharp };
      return this.step(mean > .024 ? -3 * STEP : mean > .0195 ? -2 * STEP : -STEP);
    }
    this.up = false;
    this.before = null;
    this.vain = 0;
    this.calm += time;
    if (this.calm < CALM || this.rest > 0 || this.sharp >= this.high)
      return false;
    this.step(STEP);
    return this.up = true;
  }
  step(d) {
    const s = Math.round(Math.min(this.high, Math.max(this.low, this.sharp + d)) * 10) / 10, changed = s !== this.sharp;
    this.sharp = s;
    this.calm = 0;
    this.skip = .3;
    if (this.where)
      this.known.set(this.where, s);
    return changed;
  }
}
