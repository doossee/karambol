// The screens around the race: garage, room, loading, results. main.js holds the connection and says what to show.
import { CARS, BAR_NAMES, PAINTS, carById } from '../shared/cars.js';
import { TRACKS, getTrack } from '../shared/tracks.js';
import { VERSION } from '../shared/version.js';
import { lang, say } from './lang.js';
import { fmt } from './hud.js';
import { $, copy, el, store } from './dom.js';
import { legend } from './keys.js';

const url = f => new URL(`../assets/${f}?v=${VERSION}`, import.meta.url).href;
const picture = id => `url(${url(`shot-${id}.jpg`)})`;

// The line of a track seen from above, starting at the start line.
export function outline(id, width = 16) {
  const t = getTrack(id), xs = [...t.X], zs = [...t.Z];
  const a = Math.min(...xs) - width, b = Math.min(...zs) - width;
  const d = 'M' + xs.map((x, i) => i % 4 ? '' : `${x | 0} ${zs[i] | 0}`).filter(Boolean).join('L') + 'Z';
  const path = c => `<path class="${c}" pathLength="1" d="${d}"/>`;
  return `<svg viewBox="${a} ${b} ${Math.max(...xs) - a + width} ${Math.max(...zs) - b + width}" fill="none" stroke-width="${width}" stroke-linejoin="round">${path('all')}${path('run')}</svg>`;
}

const BEND = 1 / 95;
export function facts(id) {
  const t = getTrack(id);
  let bends = 0, last = 0;
  for (let i = 0; i < t.N; i++) {
    const s = Math.abs(t.K[i]) > BEND ? Math.sign(t.K[i]) : 0;
    if (s && s !== last)
      bends++;
    last = s;
  }
  return { km: t.N * t.ds / 1000, bends };
}

export const bestLap = {
  of: id => store.get('best', {})[id] || 0,
  // Returns true when this lap is the player's fastest on the track.
  add(id, time) {
    const all = store.get('best', {});
    if (!time || all[id] && all[id] <= time)
      return false;
    store.set('best', { ...all, [id]: time });
    return true;
  },
};

export function showCar(car, paint) {
  const c = carById(car);
  $('#cname').textContent = c.name;
  $('#ckind').textContent = say(c.kind);
  $('#bars').replaceChildren(...c.bars.map((v, i) => {
    const row = el('div'), bar = el('i');
    bar.style.setProperty('--v', v * 10 + '%');
    row.append(el('span', say(BAR_NAMES[i])), bar);
    return row;
  }));
  for (const b of $('#paints').children)
    b.setAttribute('aria-pressed', b.dataset.p === paint);
}

export function paintButtons(onPick) {
  $('#paints').replaceChildren(...PAINTS.map((p, i) => {
    const b = el('button');
    b.dataset.p = p;
    b.style.setProperty('--c', p);
    b.setAttribute('aria-label', say('Цвет ') + (i + 1));
    b.onclick = () => onPick(p);
    return b;
  }));
}

export const nextCar = (id, d) => CARS[(CARS.findIndex(c => c.id === id) + d + CARS.length) % CARS.length].id;

// Key hints at the foot of a screen: [[keys, text], ...].
export function tips(box, list) {
  box.replaceChildren(...list.map(([keys, text]) => {
    const s = el('span');
    s.append(...keys.map(k => el('kbd', k)), text);
    return s;
  }));
}

const OPT = [
  ['mode', 'Режим', [['race', 'Гонка'], ['hunt', 'Охота: очки за попадания, 3 минуты']]],
  ['laps', 'Круги', [1, 2, 3, 5, 7]],
  ['bots', 'Боты', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
  ['level', 'Уровень ботов', [['easy', 'Лёгкий'], ['normal', 'Средний'], ['hard', 'Сложный']]],
];

export function buildRoom(change) {
  const card = (id, name, note) => {
    const b = el('button'), pic = el('span', null, 'pic');
    b.dataset.t = id;
    if (id !== 'random')
      pic.style.setProperty('--pic', `url(${url(`thumb-${id}.jpg`)})`);
    b.append(pic, el('b', name));
    b.title = note;
    b.onclick = () => change({ track: id });
    return b;
  };
  $('#tracks').replaceChildren(...TRACKS.map(t => card(t.id, t.name, say(t.note))), card('random', say('Случайная'), say('Каждый раз новая')));
  for (const [k, title, list] of OPT) {
    const l = el('label', say(title)), s = el('select');
    s.id = 'o-' + k;
    for (const o of list) {
      const [value, text] = Array.isArray(o) ? [o[0], say(o[1])] : [o, String(o)], e = el('option', text);
      e.value = value;
      s.append(e);
    }
    s.onchange = () => change({ [k]: typeof list[0] === 'number' ? +s.value : s.value });
    l.append(s);
    $('#opts').append(l);
  }
  const l = el('label', say('Показывать в главном меню')), c = el('input');
  c.type = 'checkbox';
  c.id = 'o-open';
  c.onchange = () => change({ open: c.checked });
  l.append(c);
  $('#opts').append(l);
}

function invitation(links) {
  $('#invite').replaceChildren(...links.flatMap(([title, link, shown]) => {
    const c = el('code', link, shown ? '' : 'unseen'), b = el('button', title);
    b.onclick = async () => {
      await copy(c);
      b.textContent = say('Скопировано');
    };
    return [c, b];
  }));
}

function trackPage(id) {
  const t = TRACKS.find(q => q.id === id), best = t && bestLap.of(id), key = id + best;
  if ($('#tname').dataset.key === key)
    return;
  $('#tname').dataset.key = key;
  const f = t && facts(id);
  $('#lobby .shot').style.setProperty('--pic', t ? picture(id) : 'none');
  $('#tname').textContent = t ? t.name : say('Случайная');
  $('#tnote').textContent = t ? say(t.note) : say('Каждый раз новая');
  $('#tmap').innerHTML = t ? outline(id) : '';
  $('#tfacts').replaceChildren(...!t ? [] : [[say('Длина'), f.km.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + say(' км')], [say('Поворотов'), f.bends], ...best ? [[say('Ваш лучший круг'), fmt(best)]] : []].flatMap(([a, b]) => [el('dt', a), el('dd', b)]));
}

// While a quick match is looked for no track is known yet.
function seekPage(id) {
  $('#tname').dataset.key = '';
  $('#lobby .shot').style.setProperty('--pic', picture(id));
  $('#tname').textContent = say('Ищем соперников…');
  $('#tnote').textContent = say('Никого не найдём, начнём с ботами');
  $('#tmap').innerHTML = '';
  $('#tfacts').replaceChildren();
}

const state = (m, room, local) => [m.id === room.host && !local ? say('хозяин') : m.ready ? say('готов') : local ? '' : say('ждём'), m.wins ? say('побед: {0}', m.wins) : '', local ? '' : m.ping + say(' мс')].filter(Boolean).join(' · ');

// invite: see online.js, nothing in a race without friends; way(on) opens the way through the internet.
export function showRoom({ room, myId, local, invite, way }) {
  const { quick } = room.set, alone = room.members.length === 1;
  const host = quick ? alone : room.host === myId, mine = room.members.find(m => m.id === myId), set = room.set;
  $('#lobby').classList.toggle('solo', !!local);
  $('#lobby').classList.toggle('quick', !!quick);
  $('#ltitle').textContent = local ? say('Гонка с ботами') : quick ? say('Быстрая игра') : say('Комната ');
  $('#lcode').textContent = local || quick ? '' : room.code;
  invitation(invite?.links ?? []);
  $('#note').textContent = !quick ? invite?.note ?? '' : room.again ? say('Хозяин гонки вышел, ищем новую…') : room.seeking ? '' : alone ? say('Ищем соперников…') : say('Соперники найдены: {0}', room.members.length - 1);
  const wan = invite?.way, open = wan?.state === 'on', b = $('#wan button');
  $('#wan').hidden = !wan;
  b.disabled = wan?.state === 'busy';
  b.textContent = open ? say('Закрыть интернет-ссылку') : say('Создать интернет-ссылку');
  b.onclick = () => way(!open);
  $('#wan p').textContent = say(wan?.text ?? '');
  $('#members').replaceChildren(...room.members.map(m => {
    const li = el('li', null, m.id === myId ? 'me' : ''), i = el('i');
    i.style.setProperty('--c', m.paint);
    li.append(i, el('b', m.name), el('small', carById(m.car).name), el('span', quick ? m.id === myId || !m.ping ? '' : m.ping + say(' мс') : state(m, room, local)));
    return li;
  }), ...set.bots ? [el('li', say('и боты: {0}', Math.min(set.bots, 12 - room.members.length)), 'bots')] : []);
  $('#say').hidden = $('#chat').hidden = !!local || quick && alone;
  room.seeking ? seekPage(room.pic) : trackPage(quick && room.next || set.track);
  for (const b of $('#tracks').children) {
    b.setAttribute('aria-pressed', b.dataset.t === set.track);
    b.disabled = !host;
  }
  for (const [k] of OPT) {
    $('#o-' + k).value = set[k];
    $('#o-' + k).disabled = !host;
  }
  $('#o-open').checked = set.open;
  $('#o-open').disabled = !host;
  $('#o-open').parentNode.hidden = !invite?.listed;
  $('#o-laps').parentNode.hidden = set.mode === 'hunt';
  $('#ready').hidden = host || quick;
  const busy = room.state !== 'lobby', set_ = !busy && mine?.ready;
  $('#ready').textContent = busy ? say('Идёт гонка, ждём') : set_ ? say('Отменить готовность') : say('Готов');
  $('#ready').classList.toggle('main', !set_);
  $('#wait').textContent = !host && set_ ? say('Ждём хозяина комнаты') : '';
  $('#start').textContent = quick ? say('Начать с ботами') : say('Старт');
  $('#start').hidden = !host;
  $('#start').disabled = room.state !== 'lobby';
}

// Open data behind each track; the owners ask to be named.
const SOURCES = { alps: '© swisstopo', monument: 'USGS', rio: '© OpenStreetMap contributors, contains modified Copernicus data' };
// The outline of the track fills up while it loads; beside it the keys, so that nobody starts without knowing them. Returns the progress setter.
export function showLoading(id, K) {
  $('#load .shot').style.setProperty('--pic', picture(id));
  $('#load .what p').textContent = say('Загружаем трассу');
  $('#load b').textContent = getTrack(id).name;
  $('#src').textContent = say('Открытые данные: {0}', SOURCES[id] || '© OpenStreetMap contributors');
  $('#lmap').innerHTML = outline(id);
  const cross = (title, up, left, down, right, more) => {
    const box = el('div', null, 'cross');
    for (const [place, a, text] of [['u', ...up], ['l', ...left], ['d', ...down], ['r', ...right]]) {
      const k = el('div', null, place);
      k.append(el('kbd', K.label(a)), el('span', say(text)));
      box.append(k);
    }
    const all = el('div');
    all.append(el('h3', say(title)), box, more);
    return all;
  };
  const line = (a, text) => {
    const p = el('p');
    p.append(el('kbd', K.label(a)), ' ' + say(text));
    return p;
  };
  $('#lkeys').classList.toggle('glass', K.with === 'glass');
  if (K.with === 'glass')
    $('#lkeys').replaceChildren(legend(K));
  else
    $('#lkeys').replaceChildren(
      cross('Машина', ['gas', 'газ'], ['left', 'влево'], ['brake', 'тормоз'], ['right', 'вправо'], line('hand', 'ручник, занос')),
      cross('Шары', ['fire', 'вперёд'], ['next', 'следующий'], ['back', 'назад'], ['drop', 'выбросить'], line('look', 'взгляд назад')));
  const run = $('#lmap .run');
  return v => run.style.setProperty('--v', v);
}

// r: results of the room; track: where the race was.
export function showTable({ results, mode }, myId, track) {
  const hunt = mode === 'hunt', own = results.findIndex(r => r.id === myId), place = own + 1;
  const quick = Math.min(...results.map(r => r.best || Infinity)), most = Math.max(...results.map(r => r.wrecks)), first = results[0]?.time;
  // Faster than any car can go: a made up time would stay the best one for ever.
  const real = own >= 0 && results[own].best > getTrack(track).N * getTrack(track).ds / 90;
  const record = real && bestLap.add(track, results[own].best);
  $('#rtrack').textContent = getTrack(track).name + (record ? ' · ' + say('ваш новый лучший круг: {0}', fmt(results[own].best)) : '');
  $('#rtitle').textContent = place === 1 ? say('Вы победили') : place ? say('Ваше место: {0}', place) : say('Итоги');
  $('#rcol').textContent = hunt ? say('Очки') : say('Время');
  $('#rows').replaceChildren(...results.map(r => {
    const tr = el('tr', null, r.id === myId ? 'me' : '');
    const time = hunt ? r.score : !r.time ? say('сход') : r.pos === 1 ? fmt(r.time) : '+' + (r.time - first).toFixed(2);
    const cells = [r.pos, r.name, carById(r.car).name, time, fmt(r.best), r.wrecks].map(v => el('td', v));
    cells[4].classList.toggle('top', r.best === quick);
    cells[5].classList.toggle('top', !!most && r.wrecks === most);
    tr.append(...cells);
    return tr;
  }));
}
