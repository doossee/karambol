import { Herds } from './herd.js';
import { stuff } from './stuff.js';
import { prints } from './prints.js';
import { Stock } from './stock.js';
import { Crowd } from './crowd.js';
import { Traffic } from './traffic.js';
import { Wires } from './wires.js';
import { Room } from './room.js';
import { FOLK } from './folk.js';
import { seeded } from './kit.js';

// All that stands and lives in the streets of one city: things, vehicles, people and wires. Everything is put first and built at the end.
export class Life {
  // seen(x, y, z, top): can anybody on the road see a thing that stands at y and is so high?
  constructor(scene, id, { seed, low, night, seen }) {
    const rnd = this.rnd = seeded(seed), dusk = id === 'paris';
    this.scene = scene;
    this.lit = night ? 1 : dusk ? .55 : 0;
    this.seen = seen;
    this.low = low;
    this.room = new Room();
    this.herds = new Herds(scene);
    this.stuff = stuff({ night, dusk, ...prints(id) });
    this.stock = new Stock(this.herds, this.stuff, { low, rnd, seen, room: this.room });
    this.crowd = new Crowd(this.herds, FOLK[id], { low, lit: this.lit });
    this.traffic = new Traffic(this.stock, id, rnd);
    this.wires = new Wires(seen);
  }
  pick(l) { return l[Math.floor(this.rnd() * l.length)]; }
  // Somebody in the pose clip, if the road can see the place.
  person(clip, x, y, z, ry) {
    if (this.seen(x, y, z, 1.7))
      this.crowd.put(this.rnd, x, y, z, ry, clip);
  }
  build() {
    this.herds.build();
    this.sway = this.wires.build(this.scene, this.lit);
  }
  warm(on) { this.herds.warm(on); }
  update(cam, dt) {
    this.stuff.time.value += dt;
    if (this.sway)
      this.sway.value += dt;
    this.crowd.update(dt);
    this.herds.update(cam);
  }
}
