// The panel of the test ground: dials of the car, what it does now, and the car, track and ball to try. The race itself is a solo one of the mode «test».
import { CARS, ITEMS, carById } from '../shared/cars.js';
import { TRACKS } from '../shared/tracks.js';
import { cleanDials, DIALS, tuned, turned, WAYS } from '../shared/tune.js';
import { VERSION } from '../shared/version.js';
import { copy, el, store } from './dom.js';
import { say } from './lang.js';

const SPEEDS = [100, 150, 200];
// How the usual car bends now. Dials set against other usual values would mean something else, so they are forgotten.
const BASE = WAYS.map(([id]) => turned(CARS[4], 150 / 3.6, id).toFixed(1)).join();
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// again(car, track): starts the test once more with another car or on another track.
export class Lab {
  constructor(box, { again, phone }) {
    const saved = store.get('lab', {}) ?? {};
    Object.assign(this, { box, phone, dials: cleanDials(saved.base === BASE ? saved.dials : null), ball: Number.isInteger(saved.ball) && saved.ball < ITEMS.length ? saved.ball : 5, plain: false, race: null, wait: 0 });
    this.track = TRACKS.some(t => t.id === saved.track) ? saved.track : 'dubai';
    // On a phone the panel takes the place of the controls, so there it waits behind its button.
    this.open = !phone;
    const button = (text, f, cls) => {
      const b = el('button', text, cls);
      b.type = 'button';
      b.onclick = f;
      return b;
    };
    const choice = (text, list, change) => {
      const l = el('label', text), s = el('select');
      s.append(...list.map(([value, t]) => Object.assign(el('option', t), { value })));
      s.onchange = () => change(s.value);
      l.append(s);
      return [l, s];
    };
    const [carBox, car] = choice(say('Машина'), CARS.map(c => [c.id, c.name]), id => again(id, this.track));
    const [trackBox, track] = choice(say('Трасса'), TRACKS.map(t => [t.id, t.name]), id => {
      this.track = id;
      this.save();
      again(this.race.me.car, id);
    });
    const [ballBox, ball] = choice(say('Шар в руке, без конца'), [[-1, say('нет')], ...ITEMS.map((q, k) => [k, q.name])], k => {
      this.ball = +k;
      this.hand = true;
      this.save();
    });
    Object.assign(this, { car, trackList: track, ballList: ball });
    this.head = button('', () => this.show(!this.open), 'labtab');
    this.now = el('p', null, 'now');
    this.table = el('table');
    this.rows = {};
    const dials = DIALS.flatMap(([title, list]) => [el('h3', say(title)), ...list.map(([id, text, low, high]) => {
      const l = el('label', null, 'dial'), value = el('b'), r = Object.assign(el('input'), { type: 'range', min: low, max: high, step: 5 });
      r.oninput = () => {
        this.plain = false;
        this.dials = cleanDials({ ...this.dials, [id]: +r.value });
        this.save();
        this.fit();
      };
      // Twice on a dial brings it back.
      l.ondblclick = () => {
        r.value = 100;
        r.oninput();
      };
      l.append(el('span', say(text)), value, r);
      this.rows[id] = { l, r, value };
      return l;
    })]);
    this.compare = button('', () => {
      this.plain = !this.plain;
      this.fit();
    });
    this.reset = button(say('Сбросить'), () => {
      this.dials = {};
      this.plain = false;
      this.save();
      this.fit();
    });
    this.note = el('code', '', 'unseen');
    this.copied = button(say('Скопировать настройки'), async () => {
      this.note.textContent = this.text();
      await copy(this.note);
      this.copied.textContent = say('Скопировано');
      setTimeout(() => this.copied.textContent = say('Скопировать настройки'), 1500);
    });
    const speeds = el('div', null, 'row');
    speeds.append(el('span', say('Сразу')), ...SPEEDS.map(v => button(String(v), () => this.speed(v))), el('span', say('км/ч')));
    const row = el('div', null, 'row');
    row.append(this.compare, this.reset, this.copied, this.note);
    this.body = el('div', null, 'in');
    this.now.hidden = phone;
    this.body.append(this.now, carBox, trackBox, ballBox, speeds, row, ...dials, el('h3', say('Поворот за 1,5 с на 150 км/ч')), this.table);
    box.replaceChildren(this.head, this.body);
    // The keys belong to the car: a button, a list or a dial gives them back as soon as it has done its work.
    for (const t of ['click', 'change'])
      box.addEventListener(t, e => e.target.matches('select') && t === 'click' || document.activeElement?.blur());
    this.show(this.open);
  }
  // The game stands still while the panel covers the controls of a phone.
  get holds() { return this.phone && this.open && !!this.race; }
  save() { store.set('lab', { base: BASE, dials: this.dials, ball: this.ball, track: this.track }); }
  show(open) {
    this.open = open;
    this.body.hidden = !open;
    this.head.textContent = open ? say(this.phone ? 'Ехать' : 'Свернуть') : say('Настройка машины');
  }
  enter(race) {
    this.race = race;
    this.hand = true;
    this.car.value = race.me.car;
    this.trackList.value = this.track;
    this.ballList.value = this.ball;
    this.fit();
  }
  leave() { this.race = null; }
  // Gives the car of the player what the dials say.
  fit() {
    const { me } = this.race, usual = carById(me.car), mine = tuned(usual, this.dials);
    me.spec = this.plain ? usual : mine;
    this.race.dials = this.plain ? {} : this.dials;
    for (const [id, { l, r, value }] of Object.entries(this.rows)) {
      const v = this.dials[id] ?? 100;
      r.value = v;
      value.textContent = v + ' %';
      l.classList.toggle('other', v !== 100);
    }
    const same = !Object.keys(this.dials).length;
    this.compare.disabled = this.reset.disabled = same;
    this.compare.textContent = this.plain ? say('Сейчас: обычная') : same ? say('Сравнить с обычной') : say('Сейчас: ваша');
    this.compare.setAttribute('aria-pressed', this.plain);
    const line = (tag, cells, cls) => {
      const tr = el('tr', null, cls);
      tr.append(...cells.map(t => el(tag, t)));
      return tr;
    };
    this.table.replaceChildren(line('th', ['', say('обычная'), say('ваша')]), ...WAYS.map(([id, text]) => {
      const a = Math.round(turned(usual, 150 / 3.6, id)), b = Math.round(turned(mine, 150 / 3.6, id));
      return line('td', [say(text), a + '°', b + '°'], a === b ? '' : 'other');
    }));
  }
  text() {
    const list = DIALS.flatMap(g => g[1]).filter(([id]) => this.dials[id] != null).map(([id, text]) => `${say(text)} (${id}): ${this.dials[id]} %`);
    return [`Karambol ${VERSION}, ${carById(this.race.me.car).name}`, ...list.length ? list : [say('Все настройки обычные')]].join('\n');
  }
  // The car goes on along its nose at once with this speed.
  speed(kmh) {
    const b = this.race.me.b, v = kmh / 3.6;
    if (this.race.t < 0 || this.race.me.dead)
      return;
    Object.assign(b, { vx: Math.sin(b.h) * v, vz: Math.cos(b.h) * v, w: 0, df: 0 });
    if (this.phone)
      this.show(false);
  }
  // Called every frame; c: the same car in the room, which owns its balls and its health.
  update(dt, c) {
    if (c && !c.dead) {
      c.hp = c.spec.hp;
      if (this.hand || !c.items.length && this.ball >= 0)
        c.items = this.ball < 0 ? [] : [this.ball];
      this.hand = false;
    }
    if (!this.open || (this.wait -= dt) > 0)
      return;
    this.wait = .15;
    const { b } = this.race.me, v = Math.hypot(b.vx, b.vz), slip = v > 3 ? Math.abs(wrap(Math.atan2(b.vx, b.vz) - b.h)) : 0, deg = 180 / Math.PI;
    this.now.textContent = say('Поворот {0}°/с, занос {1}°, вбок {2} g', Math.round(Math.abs(b.w) * deg), Math.round(slip * deg), (Math.abs(b.ay) / 9.8).toFixed(1));
  }
}
