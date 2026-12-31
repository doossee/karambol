// The page «How to play»: what each ball does, the ring of Nerve, the mirror and the ways out of a Cue Ball.
import { ITEMS } from '../shared/cars.js';
import { $, el } from './dom.js';
import { glyph } from './kit.js';
import { say } from './lang.js';

// A ball with its sign, the way it hangs behind the car.
export function sign(k) {
  const c = el('canvas'), x = c.getContext('2d');
  c.width = c.height = 120;
  x.fillStyle = '#08090b';
  x.strokeStyle = ITEMS[k].color;
  x.lineWidth = 9;
  x.beginPath();
  x.arc(60, 60, 54, 0, 7);
  x.fill();
  x.stroke();
  x.translate(27, 27);
  x.scale(.66, .66);
  glyph(x, k, '#fff');
  c.setAttribute('aria-hidden', 'true');
  return c;
}

const BEND = ['Крутой поворот', 'Отпустите газ: машина повернёт круче. Не хватает? {0}, руль в поворот и сразу Rush: машина вылетит туда, куда смотрит её нос.'];
// A phone has no gas to let go of.
const BEND_GLASS = ['Крутой поворот', 'Руль до упора: газ отпустится сам, и машина повернёт круче. Не хватает? {0}, руль в поворот и сразу Rush: машина вылетит туда, куда смотрит её нос.'];
const RULES = [
  ['Кураж', 'Кольцо вокруг шара. Оно заполняется, пока машина скользит боком. С полным кольцом следующий бросок сильнее: три шара вместо одного, ускорение и щит дольше.'],
  ['Зеркало', 'Кто сзади, как близко и какие шары у него в руке. Ромб под зеркалом загорается, когда бросок назад попадёт.'],
  ['Спастись от Cue Ball', '{0} и руль в сторону, когда предупреждение мигает часто. Или свой шар, брошенный назад. Или Cushion.'],
];

export function guide(K) {
  const box = $('#how');
  const table = el('table'), head = el('tr'), rows = el('tbody'), top = el('thead');
  for (const t of ['', 'Шар', 'вперёд', 'назад'])
    head.append(el('th', say(t)));
  top.append(head);
  ITEMS.forEach((q, k) => {
    const row = el('tr'), mark = el('td'), ahead = el('td', say(q.hint));
    mark.append(sign(k));
    row.append(mark, el('td', q.name), ahead);
    if (q.back)
      row.append(el('td', say(q.back)));
    else
      ahead.colSpan = 2;
    rows.append(row);
  });
  table.append(top, rows);
  const list = el('dl');
  $('#how .in').replaceChildren(el('p', say('Собирайте шары на дороге и бросайте в соперников. В руке помещаются три.')), table, list);
  // The keys belong to the player and may have changed since the last time.
  return () => {
    [...head.children].slice(2).forEach((th, i) => th.replaceChildren(el('kbd', K.label(i ? 'back' : 'fire')), ' ' + say(i ? 'назад' : 'вперёд')));
    // On a narrow screen the two texts stand under each other, each with its key.
    table.style.setProperty('--ahead', JSON.stringify(K.label('fire')));
    table.style.setProperty('--back', JSON.stringify(K.label('back')));
    list.replaceChildren(...[K.with === 'glass' ? BEND_GLASS : BEND, ...RULES].flatMap(([t, d]) => [el('dt', say(t)), el('dd', say(d, K.label('hand')))]));
    box.showModal();
    box.scrollTop = 0;
  };
}
