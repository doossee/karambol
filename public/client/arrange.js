// «Управление» on a phone: the controls stand on the screen as in a race and a finger moves them. Between them the way to steer, their size
// and how well they are seen.
import { el, store } from './dom.js';
import { MOVED, USUAL } from './glass.js';
import { say } from './lang.js';
import { TILTS } from './tilt.js';

const WAYS = [['arrows', 'стрелки'], ['drag', 'пальцем'], ...TILTS ? [['tilt', 'наклон']] : []];

// Returns the function that opens the page. shut: called when it closes.
export function arrange(glass, box) {
  const home = glass.box.parentNode, after = glass.box.nextSibling, save = () => store.set('glass', glass.set);
  const range = (k, name, min, max) => {
    const input = Object.assign(el('input'), { type: 'range', min, max, step: .05 }), label = el('label', say(name));
    label.append(input);
    input.oninput = () => {
      glass.set[k] = +input.value;
      glass.layout();
      save();
    };
    return [label, () => input.value = glass.set[k]];
  };
  const ways = el('div', null, 'ways'), [turn, showTurn] = range('turn', 'Чуткость', .7, 1.4), [size, showSize] = range('size', 'Размер', .75, 1.35), [see, showSee] = range('see', 'Видимость', .3, 1);
  const show = () => {
    ways.replaceChildren(el('span', say('Руль')), ...WAYS.map(([id, name]) => {
      const b = el('button', say(name));
      b.setAttribute('aria-pressed', glass.set.steer === id);
      b.onclick = async () => {
        glass.set.steer = id;
        await glass.sense();
        glass.layout();
        save();
        show();
      };
      return b;
    }));
    showTurn();
    showSize();
    showSee();
  };
  const ok = el('button', say('Готово'), 'main'), usual = el('button', say('Как было')), row = el('div', null, 'row'), panel = el('div', null, 'panel');
  ok.autofocus = true;
  ok.onclick = () => box.close();
  usual.onclick = () => {
    glass.set = { ...USUAL };
    store.set('glass', {});
    glass.layout();
    show();
  };
  row.append(ok, usual);
  panel.append(el('h2', say('Управление')), el('p', say('Кнопки можно передвинуть пальцем.')), ways, turn, size, see, row);
  box.append(panel);
  // The control under the finger, that finger and how far from the middle it came down. Another hand may hold the phone by the glass.
  let taken = null;
  box.addEventListener('pointerdown', e => {
    const [c, d] = glass.near(e.clientX, e.clientY, MOVED.map(id => glass.all[id]));
    if (!taken && d < 24 && !panel.contains(e.target))
      taken = { c, id: e.pointerId, dx: c.x - e.clientX, dy: c.y - e.clientY };
  });
  box.addEventListener('pointermove', e => {
    if (taken?.id === e.pointerId)
      glass.move(taken.c, e.clientX + taken.dx, e.clientY + taken.dy);
  });
  for (const t of ['pointerup', 'pointercancel'])
    box.addEventListener(t, e => {
      if (taken?.id === e.pointerId)
        taken = save();
    });
  box.addEventListener('close', () => {
    taken &&= save();
    glass.arranged = false;
    home.insertBefore(glass.box, after);
    glass.layout();
  });
  return () => {
    glass.arranged = true;
    glass.hold([0, 9, 3]);
    glass.box.classList.remove('off');
    box.prepend(glass.box);
    glass.layout();
    show();
    box.showModal();
  };
}
