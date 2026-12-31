// Controls. Every action can be moved to another key or pad button; Escape always opens the menu and is not in the list.
// Keys are physical (event.code), so the layout of letters does not matter. The arrows and the four face buttons of a pad form the same cross.
import { say } from './lang.js';

// id, text, main key, spare key, pad button, spare pad button
const LIST = [
  ['Езда', [['gas', 'Газ', 'KeyW', '', 7], ['brake', 'Тормоз и задний ход', 'KeyS', '', 6], ['left', 'Руль влево', 'KeyA', '', -1], ['right', 'Руль вправо', 'KeyD', '', -1], ['hand', 'Ручник, занос', 'Space', 'KeyX', 5]]],
  ['Шары', [['fire', 'Бросить вперёд', 'ArrowUp', '', 3, 12], ['back', 'Бросить назад', 'ArrowDown', '', 0, 13], ['next', 'Следующий шар', 'ArrowLeft', '', 2, 14], ['drop', 'Выбросить', 'ArrowRight', '', 1, 15]]],
  ['Прочее', [['look', 'Взгляд назад', 'KeyC', '', 4], ['list', 'Список гонщиков', 'Tab', '', -1], ['reset', 'Вернуться на трассу', 'KeyR', '', 8], ['full', 'Во весь экран', 'KeyF', '', -1], ['mark', 'Сохранить последние 10 секунд', 'KeyB', '', -1]]],
];
export const ACTIONS = LIST.flatMap(g => g[1]).map(([id, name, key, spare, pad, pad2 = -1]) => ({ id, name, key, spare, pad, pad2 }));
// Ctrl, Cmd and Alt belong to the browser: Ctrl+W would close the game in the middle of a corner.
export const banned = code => /^(Control|Meta|OS|Alt|F\d|Escape$)/.test(code);
const SWAPPED = { gas: 'ArrowUp', brake: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', fire: 'KeyW', back: 'KeyS', next: 'KeyA', drop: 'KeyD' };
export const defaults = (swap = false) => Object.fromEntries(ACTIONS.map(a => [a.id, { keys: [swap && SWAPPED[a.id] || a.key, a.spare], pad: a.pad }]));
// A saved layout may come from an older version: unknown actions are dropped, new ones get their usual key if it is free.
export function clean(saved) {
  const D = defaults();
  if (!saved || typeof saved !== 'object')
    return D;
  const out = {}, used = new Set(), pads = new Set();
  for (const { id } of ACTIONS) {
    const s = saved[id];
    if (!s || !Array.isArray(s.keys))
      continue;
    out[id] = { keys: [0, 1].map(i => {
        const k = s.keys[i];
        if (typeof k !== 'string' || !k || banned(k) || used.has(k))
          return '';
        used.add(k);
        return k;
      }), pad: Number.isInteger(s.pad) && s.pad >= 0 && s.pad < 20 && s.pad !== 9 && !pads.has(s.pad) ? s.pad : -1 };
    pads.add(out[id].pad);
  }
  for (const { id } of ACTIONS)
    out[id] ||= { keys: D[id].keys.map(k => {
        if (!k || used.has(k))
          return '';
        used.add(k);
        return k;
      }), pad: pads.has(D[id].pad) ? -1 : D[id].pad };
  return out;
}

// The next ball and the one to throw away have changed sides. A layout saved before that, with the two still where they were, changes with them, once.
const SIDES = 2;
export function sides(saved) {
  const { drop, next } = saved ?? {}, was = (a, b) => drop?.keys?.[0] === a && next?.keys?.[0] === b, m = { ...saved };
  if (was('ArrowLeft', 'ArrowRight') || was('KeyA', 'KeyD'))
    Object.assign(m, { drop: { ...drop, keys: [next.keys[0], drop.keys[1]] }, next: { ...next, keys: [drop.keys[0], next.keys[1]] } });
  if (drop?.pad === 2 && next?.pad === 1)
    Object.assign(m, { drop: { ...m.drop, pad: 1 }, next: { ...m.next, pad: 2 } });
  return m;
}

// Gives `code` to a slot; whoever had it receives the old key of that slot, so no action is lost by accident.
export function assign(map, id, slot, code) {
  const m = structuredClone(map), old = slot === 'pad' ? m[id].pad : m[id].keys[slot];
  if (old === code)
    return m;
  for (const o of Object.values(m)) {
    if (slot === 'pad') {
      if (code >= 0 && o.pad === code)
        o.pad = old;
    }
    else
      o.keys = o.keys.map(k => code && k === code ? old : k);
  }
  if (slot === 'pad')
    m[id].pad = code;
  else
    m[id].keys[slot] = code;
  return m;
}

const NAMES = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Пробел', ShiftLeft: 'Shift', ShiftRight: 'Shift ›', ControlLeft: 'Ctrl', ControlRight: 'Ctrl ›', AltLeft: 'Alt', AltRight: 'Alt ›', MetaLeft: 'Cmd', MetaRight: 'Cmd ›', Enter: 'Enter', NumpadEnter: 'Num Enter', Tab: 'Tab', Backspace: '⌫', Delete: 'Del', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: '\'', Comma: ',', Period: '.', Slash: '/', IntlBackslash: '§' };
let layout = null;
globalThis.navigator?.keyboard?.getLayoutMap?.().then(m => { layout = m; }, () => { });
export function keyName(code) {
  if (!code)
    return '–';
  if (NAMES[code])
    return say(NAMES[code]);
  const l = layout?.get(code);
  if (l && /^[a-z]$/i.test(l))
    return l.toUpperCase();
  return code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
}

const PADS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '✚ ↑', '✚ ↓', '✚ ←', '✚ →', 'Home'];
const STICK = { left: 'L ←', right: 'L →' };
const GLASS = { hand: 'Дрифт', fire: '↑', back: '↓', drop: '←' };
const TOUCH = [['Левый палец', 'руль, газ нажат сам'], ['Дрифт', 'коснуться в повороте: занос, дальше его держит руль'], ['Педаль', 'тормоз и задний ход'], ['Шар', 'коснуться: бросить вперёд'],
  ['Шар ↓', 'смахнуть вниз: назад, сбить летящий в вас'], ['Шар ←', 'выбросить'], ['Дрифт + руль', 'увернуться от Cue Ball']];
export const padName = b => b < 0 ? '–' : PADS[b] || 'B' + b;
// An axis counts once it has been near its middle: on an odd pad it may be a trigger that rests at -1.
const awake = new Set();
export function axis(p, i) {
  const v = p.axes[i] || 0, key = `${p.index} ${p.id} ${i}`;
  if (Math.abs(v) < .3)
    awake.add(key);
  return awake.has(key) ? v : 0;
}
export const busy = p => Math.max(Math.abs(axis(p, 0)), Math.abs(axis(p, 1))) > .5 || p.buttons.some(b => b.value > .5);
// The pad that was touched last: a second pad or a forgotten receiver must not hide the one in the hands.
let chosen = -1;
export function activePad() {
  const all = [...(globalThis.navigator?.getGamepads?.() || [])].filter(p => p?.connected);
  const now = all.find(p => p.index === chosen), g = now && busy(now) ? now : all.find(busy) || now || all[0];
  chosen = g ? g.index : -1;
  return g;
}
export class Keys {
  constructor(store) {
    this.store = store;
    const saved = store.get('keys', null);
    this.map = clean(saved && store.get('sides', 1) < SIDES ? sides(saved) : saved);
    if (saved)
      store.set('keys', this.map);
    store.set('sides', SIDES);
    this.held = new Set();
    this.was = {};
    this.pad = null;
    // What the player used last: 'keys', 'pad' or 'glass'. The screens name its buttons.
    this.with = 'keys';
    this.index();
  }
  index() {
    this.by = new Map();
    for (const [id, m] of Object.entries(this.map))
      for (const k of m.keys)
        if (k)
          this.by.set(k, id);
  }
  save(map) {
    this.map = map;
    this.index();
    this.held.clear();
    this.store.set('keys', map);
  }
  action(code) { return this.by.get(code); }
  on(id) { return this.map[id].keys.some(k => k && this.held.has(k)); }
  label(id) {
    const m = this.map[id];
    if (this.with === 'glass')
      return say(GLASS[id] || '');
    if (this.with === 'keys')
      return keyName(m.keys[0] || m.keys[1]);
    return m.pad < 0 && STICK[id] || padName(m.pad);
  }
  // Reads the pad once per frame. `press` is called with the action the moment its button goes down.
  // The next reading only notes which buttons are down: a button that has just worked in a menu must not throw a ball too.
  hush() { this.quiet = true; }
  read(press) {
    if (this.quiet)
      press = () => { };
    this.quiet = false;
    const g = activePad();
    this.pad = g || null;
    if (!g)
      return null;
    if (busy(g))
      this.with = 'pad';
    const v = b => b >= 0 ? g.buttons[b]?.value || 0 : 0, taken = new Set(Object.values(this.map).map(m => m.pad)), o = {};
    for (const a of ACTIONS) {
      o[a.id] = Math.max(v(this.map[a.id].pad), a.pad2 >= 0 && !taken.has(a.pad2) ? v(a.pad2) : 0);
      const now = o[a.id] > .5;
      if (now && !this.was[a.id])
        press(a.id);
      this.was[a.id] = now;
    }
    const start = v(9) > .5;
    if (start && !this.was.menu)
      press('menu');
    this.was.menu = start;
    const x = axis(g, 0);
    o.x = Math.abs(x) > .12 ? Math.sign(x) * ((Math.abs(x) - .12) / .88) ** 1.3 : 0;
    return o;
  }
  // strong shakes, weak hums, both 0 to 1. A new call ends the one before it.
  // A phone feels only the blows.
  rumble(strong, weak, ms) {
    if (this.with === 'glass' && strong > .1)
      this.feel?.(Math.min(1, strong), ms);
    if (this.with !== 'pad')
      return;
    try {
      this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })?.catch?.(() => { });
    }
    catch {
      // Some browsers show a motor that the pad does not have.
    }
  }
}

// What the keys, the pad or the buttons on the glass do, in words.
export function legend(K) {
  const k = (...ids) => ids.map(i => K.label(i)).filter(t => t && t !== '–').join(' '), l = document.createElement('dl');
  // W A S D is read in this order; the triggers and the stick of a pad in pairs.
  const drive = K.with === 'pad' ? k('gas', 'brake', 'left', 'right') : k('gas', 'left', 'brake', 'right');
  const dodge = `${k('hand')} + ${[k('left'), k('right')].filter(Boolean).join(' / ')}`;
  const list = K.with === 'glass' ? TOUCH.map(([t, d]) => [say(t), d]) : [[drive, 'газ, тормоз, руль'], [k('hand'), 'занос, копит «Кураж»'], [k('hand') && dodge, 'увернуться от Cue Ball'],
    [k('fire'), 'бросить шар вперёд'], [k('back'), 'бросить шар назад, сбить летящий в вас'], [k('drop'), 'выбросить шар'], [k('next'), 'взять следующий шар'], [k('look'), 'взгляд назад'], [k('list'), 'список гонщиков'], [k('reset'), 'вернуться на трассу']];
  for (const [t, d] of list)
    if (t) {
      for (const [tag, text] of [['dt', t], ['dd', say(d)]])
        l.append(Object.assign(document.createElement(tag), { textContent: text }));
    }
  return l;
}

// The screen where the player changes the keys. Works in the menu and on pause. On a touch screen without keys it only tells what the buttons do.
export function keysDialog(K, box) {
  let wait = null, raf = 0;
  const el = (t, x, c) => {
    const e = document.createElement(t);
    if (x != null)
      e.textContent = x;
    if (c)
      e.className = c;
    return e;
  };
  const stop = () => {
    wait = null;
    K.asking = false;
    cancelAnimationFrame(raf);
    draw();
  };
  const put = code => {
    const { id, slot } = wait, bare = a => slot === 'pad' ? K.map[a.id].pad < 0 : !K.map[a.id].keys.some(Boolean), before = ACTIONS.filter(bare);
    K.save(assign(K.map, id, slot, code));
    stop();
    const lost = ACTIONS.find(a => a.id !== id && bare(a) && !before.includes(a));
    if (lost)
      note.textContent = say('Осталось без клавиши: {0}', say(lost.name));
    body.querySelector(`[data-id="${id}"][data-slot="${slot}"]`)?.focus();
  };
  const listen = () => {
    const g = activePad();
    if (g) {
      // Only a button that has been up since the question counts: the one that opened it may still be down.
      const i = g.buttons.findIndex((b, k) => k !== 9 && b.value > .6 && wait.up.has(k));
      if (i >= 0)
        return put(i);
      g.buttons.forEach((b, k) => b.value < .4 && wait.up.add(k));
    }
    raf = requestAnimationFrame(listen);
  };
  const ask = (id, slot) => {
    if (wait)
      cancelAnimationFrame(raf);
    wait = { id, slot, up: new Set() };
    K.asking = true;
    draw();
    note.textContent = slot === 'pad' ? say('Нажмите кнопку на геймпаде. Escape: отмена, Delete: убрать') : say('Нажмите клавишу. Escape: отмена, Delete: убрать');
    if (slot === 'pad')
      listen();
  };
  const head = el('h2', say('Управление'));
  const note = el('p');
  const body = el('div', null, 'keys');
  const row = el('div', null, 'row');
  const ok = el('button', say('Готово'), 'main');
  note.setAttribute('role', 'status');
  const usual = el('button', say('Обычная раскладка')), swap = el('button', say('Стрелки: руль, W A S D: шары'));
  usual.onclick = () => {
    K.save(defaults());
    stop();
  };
  swap.onclick = () => {
    K.save(defaults(true));
    stop();
  };
  ok.onclick = () => box.close();
  row.append(ok, usual, swap);
  box.replaceChildren(head, note, body, row);
  box.classList.add('controls');
  function draw() {
    const glass = K.with === 'glass';
    note.textContent = glass ? '' : say('Нажмите на клавишу в таблице, чтобы сменить её.');
    body.textContent = '';
    usual.hidden = swap.hidden = glass;
    if (glass)
      return body.append(legend(K));
    const top = el('div', null, 'kh');
    top.append(el('span'), el('span', say('Клавиша')), el('span', say('Запасная')), el('span', say('Геймпад')));
    body.append(top);
    for (const [title, list] of LIST) {
      body.append(el('h3', say(title)));
      for (const [id, name] of list) {
        const m = K.map[id], line = el('div', null, 'kr');
        line.append(el('span', say(name)));
        line.classList.toggle('none', !m.keys[0] && !m.keys[1]);
        for (const slot of [0, 1, 'pad']) {
          const on = wait && wait.id === id && wait.slot === slot;
          const b = el('button', on ? '…' : slot === 'pad' ? padName(m.pad) : keyName(m.keys[slot]), on ? 'on' : '');
          b.type = 'button';
          b.dataset.id = id;
          b.dataset.slot = slot;
          b.setAttribute('aria-label', `${say(name)}: ${b.textContent}`);
          b.onclick = () => ask(id, slot);
          line.append(b);
        }
        body.append(line);
      }
    }
  }
  // Capture phase: while a key is being chosen nothing else may react to it.
  addEventListener('keydown', e => {
    if (!wait || !box.open)
      return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat)
      return;
    if (e.code === 'Escape')
      return stop();
    if (e.code === 'Delete' || e.code === 'Backspace')
      return put(wait.slot === 'pad' ? -1 : '');
    if (wait.slot === 'pad')
      return;
    if (banned(e.code)) {
      note.textContent = say('Эту клавишу использует браузер. Выберите другую.');
      return;
    }
    put(e.code);
  }, true);
  box.addEventListener('close', stop);
  draw();
  return () => {
    draw();
    box.showModal();
  };
}
