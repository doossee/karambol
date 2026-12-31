// The controls on the glass of a phone, placed as in the racing games that people know: a double arrow under the left thumb, one big button
// for the slide under the right one, the balls above it and a small pedal beside it. Little is seen and much is felt: one whole side of the
// screen steers, on the other one a finger takes the button that is nearest to it. Every ball has a button of its own: a tap throws it ahead,
// a flick down back, to the left away, as the arrow keys do.
import { ITEMS } from '../shared/cars.js';
import { kindOf, leftOf } from '../shared/weapons.js';
import { el, store } from './dom.js';
import { glyph } from './kit.js';
import { say } from './lang.js';
import { edges } from './phone.js';
import { Tilt, TILTS } from './tilt.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// The middle of each control, px: from the left edge, or from the right one below 0, and from the lower edge.
const PLACE = { wheel: [98, 58], hand: [-68, 58], brake: [-130, 34], ball: [-68, 150], second: [-122, 132], third: [-156, 86] };
// Those that the player may move.
export const MOVED = Object.keys(PLACE);
// Half of the width and of the height, px.
const HALF = { wheel: [72, 29], hand: [36, 36], brake: [17, 17], ball: [23, 23], second: [23, 23], third: [23, 23] };
const FLICK = 20;
// steer: 'arrows', 'drag', where the wheel follows the way of the finger, or 'tilt'. turn: how much the wheel turns under the same hand.
// see: from 0 to 1. own: controls that the player has moved.
export const USUAL = { steer: 'arrows', turn: 1, size: 1, see: .7 };

// A ball on its button: the sign, and under it a dot for each throw that is left.
function face(canvas, v) {
  const x = canvas.getContext('2d'), n = canvas.width;
  x.setTransform(n / 100, 0, 0, n / 100, 0, 0);
  x.clearRect(0, 0, 100, 100);
  if (v == null)
    return;
  const left = leftOf(v);
  x.save();
  x.translate(19, left > 1 ? 13 : 19);
  x.scale(.62, .62);
  glyph(x, kindOf(v), '#fff');
  x.restore();
  x.fillStyle = '#fff';
  for (let j = 0; left > 1 && j < left; j++) {
    x.beginPath();
    x.arc(50 + (j - (left - 1) / 2) * 13, 83, 4.4, 0, 7);
    x.fill();
  }
}

export class Glass {
  // press: called with the name of an action and, for a throw, the place of the ball in the hand; items: the balls in the hand, the chosen one
  // first; free: tells whether the race listens now; feel: a short push in the hand, 0 to 1.
  constructor(box, { press, items, free, feel }) {
    Object.assign(this, { box, press, items, free, feel, s: 0, key: null });
    this.set = { ...USUAL, ...store.get('glass', {}) };
    this.tilt = TILTS ? new Tilt() : null;
    this.fingers = new Map();
    this.all = {};
    const add = (id, name, ...inside) => {
      const b = el(name ? 'button' : 'div', null, 'ctl ' + id);
      b.append(...inside);
      if (name) {
        b.type = 'button';
        b.tabIndex = -1;
        b.setAttribute('aria-label', say(name));
      }
      b.dataset.k = id;
      box.append(b);
      return this.all[id] = { id, b, x: 0, y: 0, w: 0, h: 0, on: true };
    };
    const picture = () => Object.assign(document.createElement('canvas'), { width: 144, height: 144 });
    const tip = (way, text) => el('small', say(text), 'tip ' + way);
    // The first one here wins a finger when another lies over it: whatever the player moves, the way into the menu stays open.
    this.menu = add('menu', 'Меню');
    this.wheel = add('wheel', '', el('i', null, 'l'), el('i', null, 'r'));
    this.hand = add('hand', 'Дрифт', el('span', say('Дрифт')));
    this.brake = add('brake', 'Тормоз', el('i'), tip('d', 'тормоз'));
    this.balls = ['ball', 'second', 'third'].map((id, j) => {
      const c = add(id, 'Бросить шар', picture(), tip('u', 'вперёд'), tip('d', 'назад'), tip('l', 'выбросить'));
      c.b.classList.add('ball');
      return Object.assign(c, { j });
    });
    this.reset = add('reset', 'Вернуться на трассу', '↺ ', say('На трассу'));
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'])
      addEventListener(t, e => this.finger(e));
    addEventListener('resize', () => this.layout());
    this.layout();
  }
  // The phone itself is the wheel.
  get tilts() { return !!this.tilt && this.set.steer === 'tilt'; }
  layout() {
    const { box, set, all, reset, wheel } = this, e = edges(), W = innerWidth, H = innerHeight, drag = set.steer === 'drag';
    // A tablet is held by the middle of its sides, a phone by its lower corners.
    const lift = Math.max(0, (H - 440) * .4), k = this.k = set.size * clamp(H / 350, .76, 1.12);
    for (const id of MOVED) {
      const c = all[id], own = set.own?.[id], [x, y] = own || PLACE[id].map(v => v * k);
      [c.w, c.h] = (drag && c === wheel ? HALF.hand : HALF[id]).map(v => v * k);
      c.x = clamp(x < 0 ? W - e.r + x : e.l + x, e.l + c.w + 4, W - e.r - c.w - 4);
      c.y = clamp(H - e.b - y - (own ? 0 : lift), e.t + c.h + 4, H - e.b - c.h - 4);
      Object.assign(c.b.style, { left: c.x + 'px', top: c.y + 'px', width: c.w * 2 + 'px', height: c.h * 2 + 'px' });
    }
    const over = wheel.y - wheel.h - 36;
    Object.assign(reset.b.style, { left: Math.max(wheel.x, e.l + 78) + 'px', top: (over < e.t + 24 ? wheel.y + wheel.h + 36 : over) + 'px' });
    box.style.setProperty('--k', k);
    box.style.setProperty('--see', set.see);
    box.classList.toggle('drag', drag);
    wheel.on = !this.tilts;
    wheel.b.classList.toggle('none', !wheel.on);
    if (!this.tilts)
      this.tilt?.stop();
    this.steer();
    this.show();
  }
  // Puts a control where the player wants it.
  move(c, x, y) {
    const e = edges(), W = innerWidth;
    this.set.own = { ...this.set.own, [c.id]: [Math.round(x < W / 2 ? Math.max(1, x - e.l) : Math.min(-1, x - W + e.r)), Math.round(innerHeight - e.b - y)] };
    this.layout();
  }
  // Called from a touch, see tilt.js. Without the sensors the arrows come back.
  async sense() {
    if (!this.tilts || await this.tilt.start())
      return;
    this.set.steer = 'arrows';
    this.layout();
  }
  clear() {
    this.fingers.clear();
    this.s = 0;
    this.show();
  }
  held(c) { return [...this.fingers.values()].find(f => f.c === c); }
  // The control nearest to a point and how far it is, px.
  near(x, y, from = Object.values(this.all)) {
    let best = null, d0 = 1e9;
    for (const c of from) {
      if (!c.on)
        continue;
      // The button of the menu hangs on the display of the race, the way back is as wide as its words.
      if (c === this.menu || c === this.reset) {
        const r = c.b.getBoundingClientRect();
        Object.assign(c, { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, w: r.width / 2, h: r.height / 2 });
      }
      const d = Math.hypot(Math.max(0, Math.abs(x - c.x) - c.w), Math.max(0, Math.abs(y - c.y) - c.h));
      if (d < d0) {
        d0 = d;
        best = c;
      }
    }
    return [best, d0];
  }
  // Whom a finger belongs to that comes down here: a control right under it, else the wheel on its side or the nearest button on the other.
  whose(x, y) {
    const [c, d] = this.near(x, y), W = innerWidth;
    if (d < 7)
      return c;
    if (y < innerHeight * .36)
      return null;
    if (this.wheel.on && (this.wheel.x < W / 2 ? x : W - x) < W * .46)
      return this.wheel;
    const [b, far] = this.near(x, y, [this.hand, this.brake, ...this.balls]);
    return far < 70 ? b : null;
  }
  finger(e) {
    const f = this.fingers.get(e.pointerId);
    // A thumb that lay there before the race listened drives from its next move on; a throw and the menu ask for a new touch.
    const late = !f && e.type === 'pointermove' && e.buttons;
    if (e.type === 'pointerdown' || late) {
      const c = this.free() ? this.whose(e.clientX, e.clientY) : null;
      if (!c || late && ![this.wheel, this.hand, this.brake].includes(c))
        return;
      e.preventDefault();
      const first = !this.held(c), v = this.items()[c.j];
      this.fingers.set(e.pointerId, { c, kind: v == null ? null : kindOf(v), x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, mid: e.clientX });
      if (c === this.wheel)
        this.steer();
      else
        this.feel(.15);
      if (c !== this.wheel && c.j == null && first)
        this.press(c.id);
      return this.show();
    }
    if (!f)
      return;
    f.x = e.clientX;
    f.y = e.clientY;
    if (f.c.j != null)
      this.flick(f, e.type);
    if (e.type !== 'pointermove')
      this.fingers.delete(e.pointerId);
    if (f.c === this.wheel)
      this.steer();
    this.show();
  }
  steer() {
    const f = this.held(this.wheel), c = this.wheel;
    if (!f) {
      this.s = 0;
      return;
    }
    if (this.set.steer === 'drag') {
      const reach = 54 * this.k / this.set.turn;
      // The middle follows a finger that went further, so the way back is always short.
      f.mid = clamp(f.mid, f.x - reach, f.x + reach);
      const q = (f.x - f.mid) / reach, a = Math.abs(q);
      this.s = a < .07 ? 0 : Math.sign(q) * ((a - .07) / .93) ** 1.15;
      return;
    }
    // An arrow pressed near the middle turns the wheel by a half, at its outer part all the way.
    const q = (f.x - c.x) / c.w, a = Math.abs(q);
    this.s = a < .06 ? 0 : Math.sign(q) * Math.min(1, (.5 + .85 * a) * this.set.turn);
  }
  flick(f, type) {
    const dx = f.x - f.x0, dy = f.y - f.y0, far = Math.hypot(dx, dy) > FLICK * this.k;
    if (f.gone || type === 'pointercancel' || !far && type !== 'pointerup')
      return;
    f.gone = true;
    // The ball that was under the finger when it came down flies, though others may have moved up since.
    const now = this.items().map(kindOf), j = now[f.c.j] === f.kind ? f.c.j : now.indexOf(f.kind);
    if (f.kind == null || j < 0)
      return;
    // Only what is clearly meant goes back or away: every other touch throws ahead.
    const way = !far ? 'fire' : Math.abs(dy) > Math.abs(dx) * .8 ? dy < 0 ? 'fire' : 'back' : dx < 0 ? 'drop' : 'fire', [x, y] = { fire: [0, -26], back: [0, 26], drop: [-26, 0] }[way];
    this.press(way, j);
    // The ball that moves up into this place comes from the side where the last one has gone.
    f.c.b.firstChild.animate([{ transform: `translate(${x}px,${y}px) scale(.6)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
  }
  // What the fingers ask for. A slide once begun is held with the wheel (shared/physics.js), so the thumb is free to throw.
  read() { return { s: this.tilts ? this.tilt.read(this.set.turn) : this.s, brake: this.held(this.brake) ? 1 : 0, hb: !!this.held(this.hand) }; }
  // The balls in the hand, the first one above the thumb. An empty hand leaves a faint ring there.
  hold(items) {
    const key = items.join();
    if (key === this.key)
      return;
    this.key = key;
    for (const c of this.balls) {
      const v = items[c.j], none = v == null;
      c.on = !none || !c.j;
      c.b.classList.toggle('none', none);
      c.b.classList.toggle('last', c.j === items.length - 1);
      c.b.style.setProperty('--c', none ? '#fff' : ITEMS[kindOf(v)].color);
      face(c.b.firstChild, v);
    }
  }
  // The buttons follow what the player holds and what comes from behind. off: another device is in the hands, a pad.
  update({ me, screen }, off) {
    if (this.arranged)
      return;
    const n = me.items.length, lost = !!screen.lost, fresh = id => (screen.seen[id] || 0) < 3, mark = (c, name, on) => c.b.classList.toggle(name, on), [first] = this.balls;
    this.box.classList.toggle('off', off);
    this.hold(this.items());
    for (const c of this.balls)
      mark(c, 'full', c.j < n && me.b.charge >= 99);
    mark(first, 'chased', n > 0 && screen.alarm > 0);
    mark(first, 'teach', n > 0 && (fresh('fire') || fresh('back')));
    mark(this.brake, 'teach', fresh('brake') || lost);
    if (this.reset.on !== lost)
      mark(this.reset, 'none', !(this.reset.on = lost));
  }
  // Which of them are under a finger now.
  show() {
    for (const c of [this.hand, this.brake, ...this.balls, this.menu, this.reset])
      c.b.classList.toggle('on', !!this.held(c));
    const f = this.held(this.wheel), { b } = this.wheel, drag = f && this.set.steer === 'drag';
    b.classList.toggle('on', !!f);
    b.classList.toggle('left', this.s < 0);
    b.classList.toggle('right', this.s > 0);
    b.style.setProperty('--s', this.s.toFixed(2));
    b.style.left = (drag ? f.mid : this.wheel.x) + 'px';
    b.style.top = (drag ? f.y0 : this.wheel.y) + 'px';
  }
}
