// Arrow keys and a pad walk over the buttons of the open screen. Enter and A press them, Escape and B go back.
import { activePad, axis } from './keys.js';

const STEP = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const PAD = { 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
const FIRST = 380;
const NEXT = 130;

const topDialog = () => [...document.querySelectorAll('dialog[open]')].at(-1);
const root = () => topDialog() || [...document.querySelectorAll('.screen')].find(s => !s.hidden);
const spots = r => [...r.querySelectorAll('button, input, select')].filter(e => !e.disabled && e.offsetParent);

function nearest(from, list, [dx, dy]) {
  const a = from.getBoundingClientRect();
  const apart = (a0, a1, b0, b1) => Math.max(0, b0 - a1, a0 - b1);
  let best = null, cost = Infinity;
  for (const e of list) {
    if (e === from)
      continue;
    const b = e.getBoundingClientRect();
    const along = dx > 0 ? b.left - a.right : dx < 0 ? a.left - b.right : dy > 0 ? b.top - a.bottom : a.top - b.bottom;
    if (along < -6)
      continue;
    const across = dx ? apart(a.top, a.bottom, b.top, b.bottom) : apart(a.left, a.right, b.left, b.right);
    const c = along + across * 3 + Math.hypot(b.left - a.left, b.top - a.top) * .02;
    if (c < cost) {
      cost = c;
      best = e;
    }
  }
  return best;
}

// Up and down stay inside the column marked data-walk, and its ends are joined.
function column(from, list, dy) {
  const col = list.filter(e => e.closest('[data-walk]'));
  return col[(col.indexOf(from) + dy + col.length) % col.length];
}

// open(): is a screen or a dialog open where the arrows may work; first(): where to start; turn(d): the arrows left and right in the garage;
// back(), paint(): B and Y on the pad.
export function menuKeys({ open, first, turn, back, paint }) {
  // Returns false when the key should keep its usual meaning.
  const walk = (key, pad) => {
    const r = root(), now = document.activeElement, [dx, dy] = STEP[key];
    if (!r)
      return false;
    if (dx && !pad && now.tagName === 'INPUT' && now.type !== 'checkbox')
      return false;
    if (dx && now.type === 'range') {
      dx > 0 ? now.stepUp() : now.stepDown();
      now.dispatchEvent(new Event('input'));
      now.dispatchEvent(new Event('change'));
      return true;
    }
    if (dx && now.tagName === 'SELECT') {
      const i = now.selectedIndex + dx;
      if (now.options[i]) {
        now.selectedIndex = i;
        now.dispatchEvent(new Event('change'));
      }
      return true;
    }
    if (dx && !topDialog() && !now.closest?.('#paints') && turn(dx))
      return true;
    const list = spots(r), start = first();
    const to = !list.includes(now) ? list.includes(start) ? start : list[0] : dy && !topDialog() && now.closest('[data-walk]') ? column(now, list, dy) : nearest(now, list, STEP[key]);
    to?.focus();
    to?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  };
  addEventListener('keydown', e => {
    if (STEP[e.code] && open() && walk(e.code))
      e.preventDefault();
    // An open dialog is closed by the browser itself.
    if (e.code === 'Escape' && !e.repeat && open() && !topDialog())
      back();
  });
  let held = null, at = 0, was = {};
  // Reads the pad once per frame while a menu is on the screen; true when a button has worked.
  return now => {
    const g = open() && activePad();
    if (!g) {
      held = null;
      was = {};
      return false;
    }
    let done = false;
    const on = b => g.buttons[b]?.value > .5, x = axis(g, 0), y = axis(g, 1);
    const stick = Math.max(Math.abs(x), Math.abs(y)) < .6 ? null : Math.abs(x) > Math.abs(y) ? x > 0 ? 'ArrowRight' : 'ArrowLeft' : y > 0 ? 'ArrowDown' : 'ArrowUp';
    const key = Object.keys(PAD).filter(on).map(b => PAD[b])[0] || stick;
    if (key !== held) {
      held = key;
      at = now + FIRST;
      if (key) {
        walk(key, true);
        done = true;
      }
    }
    else if (key && now > at) {
      at = now + NEXT;
      walk(key, true);
    }
    for (const [b, act] of [[0, () => document.activeElement?.click?.()], [1, back], [3, paint]]) {
      if (on(b) && was[b] === false) {
        act();
        done = true;
      }
      was[b] = on(b);
    }
    return done;
  };
}
