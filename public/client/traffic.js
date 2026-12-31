// Ordinary vehicles at the kerb: which ones a city has, how they are painted, how dirty they are and what they carry.
const WHITE = ['#e4e5e2', '#dbd9d1'], GREY = ['#a5a9ac', '#8a8f93', '#5c6165', '#373b3f'], DARK = ['#0e1012', '#15181b', '#1c2126'];
const BLUE = ['#1b2f4d', '#274a75', '#3d6a94'], RED = ['#6e1719', '#94231f'], EARTH = ['#b3a78f', '#4a372b', '#2a3b30', '#7b7f6c', '#a4501f'];
// Bits of the pieces a copy wears; the numbers are the parts of art/street_cars.py.
const SIGN = 1, RACK = 2, DOOR = 4, SHUT = 8, OPEN = 16;
// kinds: shares; paints: groups to choose from, a group named twice is twice as likely; taxi: share, body, roof, models.
const CITIES = {
  samarkand: { kinds: { sedan: 46, hatch: 24, estate: 5, suv: 7, van: 7, truck: 3, pickup: 2, veiled: 3 }, paints: [WHITE, WHITE, WHITE, GREY, GREY, DARK, BLUE, EARTH], dirt: .55, taxi: [.09, '#e6e6e1', '#e6e6e1', ['sedan', 'hatch']], bus: ['#e6e8e6', '#1f5f8c'] },
  paris: { kinds: { hatch: 44, sedan: 13, estate: 13, suv: 14, van: 10, truck: 2, pickup: 1, veiled: 1 }, paints: [GREY, GREY, DARK, DARK, WHITE, BLUE, RED, EARTH], dirt: .25, taxi: [.09, '#15181b', '#15181b', ['sedan', 'estate']], bus: ['#e8eae6', '#2f8f7c'] },
  dubai: { kinds: { suv: 48, sedan: 32, pickup: 9, van: 6, hatch: 4, estate: 2 }, paints: [WHITE, WHITE, WHITE, DARK, GREY, EARTH], dirt: .3, taxi: [.12, '#d9c9a2', '#a3261f', ['sedan', 'suv']], bus: ['#e9e7e0', '#a3261f'] },
  tokyo: { kinds: { hatch: 40, sedan: 25, van: 20, truck: 10, suv: 5 }, paints: [WHITE, GREY, DARK, BLUE], dirt: .1, taxi: [.2, '#1f5a3c', '#1f5a3c', ['sedan']], bus: ['#e6e2cf', '#2f6b45'] },
  newyork: { kinds: { suv: 34, sedan: 30, pickup: 11, van: 12, truck: 5, hatch: 6, estate: 5 }, paints: [DARK, DARK, GREY, GREY, WHITE, BLUE, RED, EARTH], dirt: .4, taxi: [.22, '#d9981a', '#d9981a', ['sedan', 'suv', 'sedan']], bus: ['#e2e6ea', '#1f4f95'] },
  rio: { kinds: { hatch: 50, sedan: 19, estate: 6, suv: 11, van: 6, pickup: 7, veiled: 1 }, paints: [WHITE, GREY, GREY, DARK, RED, BLUE, EARTH], dirt: .4, taxi: [.16, '#d9a51a', '#d9a51a', ['sedan', 'hatch']], bus: ['#e4e2d6', '#c9631c'] },
};
const COVERS = ['#8f9498', '#b0a78f', '#5e6a72'];
const TWO = ['#8f2320', '#e2e0d8', '#1a1c1f', '#2c4f73', '#c9a227', '#3f5a48', '#8d9296'];

export class Traffic {
  constructor(stock, id, rnd) {
    this.c = CITIES[id];
    this.stock = stock;
    this.rnd = rnd;
    this.sum = Object.values(this.c.kinds).reduce((a, b) => a + b);
  }
  pick(l) { return l[Math.floor(this.rnd() * l.length)]; }
  // One vehicle, its nose along ry. grade: how much the street climbs that way. o.name asks for a certain model.
  park(x, y, z, ry, { name, grade = 0, taxi, a } = {}) {
    const { c, rnd } = this, cab = taxi ?? (!name && rnd() < c.taxi[0]);
    let q = rnd() * this.sum;
    const n = name || (cab ? this.pick(c.taxi[3]) : Object.keys(c.kinds).find(k => (q -= c.kinds[k]) <= 0));
    const own = { bus: () => c.bus[0], van: () => this.pick(rnd() < .7 ? WHITE : this.pick(c.paints)), veiled: () => this.pick(COVERS) };
    own.truck = own.van;
    const paint = a || (cab ? c.taxi[1] : own[n] ? own[n]() : this.pick(this.pick(c.paints)));
    const second = cab ? c.taxi[2] : n === 'bus' ? c.bus[1] : n === 'truck' ? '#e6e6e2' : rnd() < .05 && n === 'hatch' ? '#121416' : paint;
    let wear = DOOR | (n === 'van' && rnd() < .12 ? OPEN : SHUT);
    if (cab)
      wear |= SIGN;
    else if (rnd() < (n === 'pickup' || n === 'truck' ? .5 : .09))
      wear |= RACK;
    const door = (n === 'hatch' || n === 'sedan') && rnd() < .035 ? -.75 - rnd() * .35 : 0;
    this.stock.put(n, x, y, z, ry, { a: paint, b: second, dirt: Math.min(1, c.dirt * (.3 + rnd() * 1.3)), wear, door, grade });
    this.stock.shade(x, y, z, ry, n === 'bus' ? 3 : 2.3, n === 'bus' ? 12.6 : n === 'truck' ? 7 : n === 'van' ? 6 : 5, grade);
  }
  // Scooters, motorbikes and bicycles, a little out of line as people leave them.
  two(n, x, y, z, ry, a) {
    const paint = a || (n === 'hirebike' ? '#2f8f6c' : this.pick(TWO)), wear = DOOR | (this.rnd() < .4 ? RACK : 0);
    this.stock.put(n, x, y, z, ry + (this.rnd() - .5) * .2, { a: paint, dirt: this.rnd() * .5, wear });
  }
}
