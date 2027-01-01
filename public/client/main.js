import * as THREE from 'three';
import { SITE } from '../shared/brand.js';
import { CARS, PAINTS } from '../shared/cars.js';
import { eases } from '../shared/physics.js';
import { Room } from '../shared/room.js';
import { isCode } from '../shared/hub.js';
import { TRACKS } from '../shared/tracks.js';
import { lang, page, say } from './lang.js';
import { $, el, store } from './dom.js';
import { Race } from './race.js';
import { activePad, Keys, keysDialog, legend } from './keys.js';
import { guide } from './guide.js';
import { menuKeys } from './nav.js';
import { buildRoom, nextCar, paintButtons, showCar, showLoading, showRoom, showTable, tips } from './menu.js';
import { studio } from './studio.js';
import { ahead, letGo, load } from './assets.js';
import { loadCars } from './models.js';
import { Glass } from './glass.js';
import { arrange } from './arrange.js';
import './droid.js';
import { buzz, doing, FEELS, PHONE, SHELL, upright, WHOLE, whole } from './phone.js';
import { Lab } from './lab.js';
import { online } from './online.js';
import { phrase, phrases, words } from './phrases.js';
import { asked, web } from './web.js';
import { SLOW } from './where.js';
import { Cine } from './cine.js';
import { Pace } from './pace.js';
import { thrifty } from './thrift.js';
import { prepare } from './light.js';
import { FxPass } from './fxpass.js';
import * as audio from './audio.js';

// 0 to 10; an older version kept only on and off.
const volume = k => {
  const v = store.get(k, 10);
  return v === true ? 10 : Number.isFinite(v) ? Math.max(0, Math.min(10, v)) : 0;
};
const text = (k, d) => typeof store.get(k) === 'string' ? store.get(k) : d;
// A phone or a tablet: played with the fingers, with less room for pictures and less power.
const S = { name: text('name', 'Racer ' + (10 + Math.floor(Math.random() * 90))).replace(/^Гонщик (\d\d)$/, 'Racer $1'), car: store.get('car', 'bars'), paint: store.get('paint', PAINTS[0]), sound: volume('sound'), music: volume('music'), gfx: store.get('gfx', PHONE ? 'low' : 'high'), sway: store.get('sway', 'on'), wheel: store.get('wheel', 'mid'), cross: store.get('cross', 'auto'), buzz: text('buzz', 'on'), fps: store.get('fps', 'off') };
if (!CARS.some(c => c.id === S.car))
  S.car = 'bars';
if (!PAINTS.includes(S.paint))
  S.paint = PAINTS[0];
const K = new Keys(store);
page();
$('#lang').textContent = lang === 'ru' ? 'English' : 'Русский';
$('#lang').lang = lang === 'ru' ? 'en' : 'ru';
$('#lang').onclick = () => {
  store.set('lang', lang === 'ru' ? 'en' : 'ru');
  location.reload();
};

// --- renderer
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' });
}
catch (e) {
  $('#net').textContent = say('Браузер не смог включить 3D-графику. Включите аппаратное ускорение в настройках браузера или откройте игру в другом браузере.');
  $('#net').scrollIntoView({ block: 'center' });
  // After two losses of the graphics card Chrome keeps it from the page for two minutes.
  addEventListener('click', e => e.target.closest?.('#app,#droid') || location.reload());
  throw e;
}
// While the last picture still uses a buffer, Chrome on a Mac waits for the graphics card before it changes a part of it, up to 10 ms
// a frame. A buffer that is replaced as a whole gets a new place at once.
{
  const gl = renderer.getContext(), write = gl.bufferSubData;
  gl.bufferSubData = (target, at, data, from, count) => count < data.length ? write.call(gl, target, 0, data) : write.call(gl, target, at, data, from, count);
  thrifty(gl);
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
prepare(renderer);
// Metal gives a triangle the flat values of its first corner. Asked for the last one, as WebGL wants it, Safari keeps a second index list of every shape.
// Here all three corners have the same.
renderer.getContext().getExtension('WEBGL_provoking_vertex')?.provokingVertexWEBGL(0x8E4D);
// Pictures that are painted only once, such as the light of the sky, do not come back with a lost graphics card: the page starts again.
let blind = false;
for (const [t, ms] of [['webglcontextrestored', 0], ['webglcontextlost', 4000]])
  $('#gl').addEventListener(t, () => {
    blind = true;
    setTimeout(() => location.reload(), ms);
  });
const cine = new Cine(renderer);
const pace = new Pace(devicePixelRatio, PHONE);
const fxp = new FxPass();
fxp.corners = 0;
cine.extra = fxp;

// The canvas has the pixels of the screen; only the scene behind it is drawn at the sharpness the machine can hold.
// On a phone one pixel per point is a blur, so there the simplified graphics looks for its sharpness too.
const paced = () => PHONE || S.gfx !== 'low';
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, paced() ? 2 : 1));
  renderer.setSize(innerWidth, innerHeight, false);
  cine.setSize(innerWidth, innerHeight, paced() ? pace.sharp : renderer.getPixelRatio(), S.gfx === 'low');
}

addEventListener('resize', resize);
resize();
function draw(scene, cam, dt) {
  const a = innerWidth / innerHeight;
  if (cam.aspect !== a) {
    cam.aspect = a;
    cam.updateProjectionMatrix();
  }
  fxp.fx = race?.fx;
  cine.amount = race ? .7 : 0;
  cine.dt = dt;
  cine.cars = race ? [...race.cars.values()].map(c => c.g) : [];
  cine.own = race?.me.g;
  // Without shaking a hit stays readable, but the picture neither jumps nor flashes.
  cine.hit = race ? race.screen.broken * (S.sway === 'off' ? .3 : 1) : 0;
  if (race)
    cine.tint.copy(race.screen.tint);
  race?.world.frame(cam, cine.cars);
  race?.screen.before(dt);
  if (race)
    race.clear(dt, () => cine.render(scene, cam));
  else
    cine.render(scene, cam);
  race?.screen.after();
}

const G = studio(renderer);
loadCars().then(() => G.set(S.car, S.paint), () => $('#net').textContent = say('Не удалось загрузить модель машины. Проверьте связь.'));
function garage() {
  G.set(S.car, S.paint);
  showCar(S.car, S.paint);
  store.set('car', S.car);
  store.set('paint', S.paint);
  if (room?.seeking)
    seek();
  else if (room)
    send({ k: 'me', car: S.car, paint: S.paint });
}

paintButtons(p => {
  S.paint = p;
  garage();
});
const turn = d => {
  if (screen !== 'menu' && screen !== 'pick')
    return false;
  S.car = nextCar(S.car, d);
  garage();
  audio.show(S.car);
  return true;
};

$('#prev').onclick = () => turn(-1);
$('#next').onclick = () => turn(1);
// --- the room: with friends over one of the lines of online.js, or a local one without them
let local = null;
let room = null;
let myId = null;
let race = null;
let results = null;
let listed = '';
let screen = 'menu';
const me = () => ({ name: S.name, car: S.car, paint: S.paint });
const net = online({
  hear: on, me, changed: () => room && !local && lobby(),
  idle: () => screen === 'menu', solo: () => !!local, racing: () => !!race,
  quiet: yes => race?.feed(yes ? say('Связь прервалась, ждём…') : say('Связь снова есть')),
  left() {
    if (local || screen === 'menu')
      return;
    leaveRace();
    room = results = null;
    show('menu');
  },
  seek, reads: () => !!results && screen !== 'lobby' && screen !== 'pick',
  parted(ms) {
    room = { ...room, parted: true };
    startsAt = performance.now() + ms;
    again();
  },
});
const send = m => local ? local.handle(myId, m) : net.send(m);

function on(m) {
  // The list comes every 1.5 s: buttons that have not changed stay where they are, under the finger and with the focus.
  if (m.k === 'rooms' && listed !== (listed = JSON.stringify(m.rooms))) {
    const r = $('#rooms');
    r.textContent = '';
    for (const q of m.rooms) {
      const b = el('button', say('{0} · игроков: {1}', q.host, q.n) + (q.state === 'race' ? say(' · идёт гонка') : ''));
      b.onclick = () => join(q.code);
      r.append(b);
    }
  }
  if (m.k === 'joined') {
    myId = m.id;
    $('#chat').textContent = '';
  }
  if (m.k === 'room') {
    const passed = race && !local && room?.keep && m.keep && m.keep !== room.keep;
    if (passed)
      race.feed(m.keep === myId ? say('Гонка продолжается у вас') : say('Гонка продолжается у игрока {0}', m.members.find(q => q.id === m.keep)?.name ?? ''));
    // The word that the track is loaded may have gone to the computer that is no more.
    if (passed)
      send({ k: 'loaded' });
    room = m;
    startsAt = performance.now() + m.left * 1000;
    for (const b of $('#paints').children)
      b.disabled = m.members.some(x => x.id !== myId && x.paint === b.dataset.p);
    lobby();
    if (m.state === 'lobby' && !local && screen !== 'lobby' && screen !== 'pick') {
      leaveRace();
      show('lobby');
    }
    if (m.state !== 'lobby' && !race && !results && screen === 'menu')
      show('lobby');
    again();
  }
  if (m.k === 'chat') {
    const p = el('p'), t = phrase(m.t) ?? (SHELL || net.quick ? null : m.t);
    // Strangers have the ready phrases only, whatever their pages send.
    if (net.quick && !t)
      return;
    const name = net.quick ? room?.members.find(q => q.id === m.id)?.name ?? '' : m.name;
    p.append(el('b', name + ': '), t ?? say('… (приложение показывает только готовые фразы)'));
    $('#chat').append(p);
    $('#chat').scrollTop = $('#chat').scrollHeight;
    if (race && t)
      race.feed(`${name}: ${t}`);
  }
  if (m.k === 'start')
    begin(m);
  if (m.k === 'snap')
    race?.onSnap(m, local ? 0 : net.ping);
  if (m.k === 'ev')
    race ? race.onEvents(m.ev) : missed?.push(...m.ev.filter(e => e.k === 'ball' || e.k === 'spawn'));
  if (m.k === 'end') {
    if (net.quick && performance.now() - touched > AWAY) {
      toMenu();
      $('#net').textContent = say('Вас долго не было, игра вышла из гонки.');
      return;
    }
    if (net.quick && m.track !== driven)
      return;
    results = m;
    if (m.mode === 'hunt')
      race?.big(say('Время вышло'), 1600);
    setTimeout(() => results === m && screen !== 'pick' && showResults(m), m.mode === 'hunt' ? 1800 : 500);
  }
}

// Loading may outlast the countdown, so pickups and respawns that happen meanwhile are replayed.
let missed = null, loadId = 0, driven = '';
async function begin(m) {
  driven = m.cfg.track;
  leaveRace();
  results = null;
  show('load');
  const n = ++loadId, fill = showLoading(m.cfg.track, K), bar = v => {
    if (n === loadId)
      fill(v);
  };
  missed = [];
  bar(0);
  try {
    // The files are a third of the way; the rest is the work of the graphics card, long when it sees the track for the first time.
    const file = v => bar(v * .3);
    const sky = await load(m.cfg.track, file).catch(() => new Promise(r => setTimeout(r, 1500)).then(() => load(m.cfg.track, file)));
    if (n === loadId)
      $('#load .what p').textContent = say('Готовим трассу: первый раз дольше');
    await new Promise(r => setTimeout(r, 40));
    if (n !== loadId)
      return;
    const r = new Race(m.cfg, m.balls, myId, send, S.gfx, sky, renderer, K);
    cine.setFilm(r.world.look.film);
    cine.setSun(r.world.sunDir, r.world.sun.color.clone().multiplyScalar(r.world.look.power), r.world.light.shafts);
    r.world.pack.all = true;
    r.world.frame(r.cam, [...r.cars.values()].map(c => c.g));
    const warm = r.world.update?.warm;
    warm?.(true);
    await Promise.all([r.fx.warm(renderer), cine.warm(r.scene, r.cam, v => bar(.4 + v * .55))]);
    if (n !== loadId)
      return r.dispose();
    warm?.(false);
    r.screen.before(0);
    r.world.pack.all = false;
    pace.start(PHONE ? 1.6 : r.world.look.sharp || 1.4, m.cfg.track);
    race = r;
    race.suit(S);
    if (local && m.cfg.mode === 'test')
      lab.enter(race);
    resize();
    r.fx.rehearse(() => draw(r.scene, r.cam, 0));
    if (PHONE) {
      letGo(renderer, sky);
      r.world.pack.letGo();
    }
  }
  catch (e) {
    if (n !== loadId)
      return;
    console.error(e);
    $('#load .what p').textContent = say('Не удалось загрузить трассу. Проверьте связь и попробуйте ещё раз.');
    // Friends do not wait for this car at the lights.
    if (!local)
      net.leave();
    await new Promise(r => setTimeout(r, 4000));
    return n === loadId && screen === 'load' && toMenu();
  }
  cine.cut();
  race.onEvents(missed);
  missed = null;
  $('#swift').close();
  show('hud');
  send({ k: 'loaded' });
  if (local)
    localRun = true;
  if (covered)
    pause();
}

// covered: something of the phone lay on the game while the track was loading, and no finger has touched it since.
let localRun = false, covered = false;
function leaveRace() {
  localRun = false;
  loadId++;
  missed = null;
  if (race) {
    lab.leave();
    race.dispose();
    race = null;
    cine.setFilm({});
    cine.setSun();
  }
  for (const d of ['#keys', '#layout', '#settings', '#how', '#pause'])
    if ($(d).open)
      $(d).close();
}

function toMenu() {
  leaveRace();
  room = results = null;
  show('menu');
  if (local)
    local = null;
  else
    net.leave();
}

// The button that Enter presses first on each screen.
const FIRST = { menu: '#quick', pick: '#done', lobby: '#start:not([hidden]), #ready:not([hidden])', results: '#again' };
// A race may end in the middle of a corner: the results take no keys until the driver has let go of them.
let calm = 0;
const driving = pressed => {
  const now = performance.now();
  if (screen !== 'results' || now >= calm)
    return false;
  if (pressed)
    calm = now + 700;
  return true;
};
addEventListener('keydown', e => {
  if (driving(true)) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}, true);
function show(s) {
  screen = s;
  if (s === 'results')
    calm = performance.now() + 700;
  for (const [k, id] of Object.entries({ menu: '#menu', lobby: '#lobby', hud: '#hud', results: '#results', load: '#load' }))
    $(id).hidden = k !== s && !(s === 'pick' && k === 'menu');
  document.body.dataset.s = s;
  $('#lab').hidden = s !== 'hud' || !lab.race;
  document.body.toggleAttribute('data-test', !!lab.race);
  glass?.clear();
  $('#done')?.remove();
  if (s === 'menu')
    for (const b of $('#paints').children)
      b.disabled = false;
  if (s === 'pick') {
    const b = el('button', say('Готово'), 'main');
    b.id = 'done';
    b.onclick = () => show('lobby');
    $('.garage').append(b);
  }
  $(FIRST[s] || 'none')?.focus({ preventScroll: true });
}

// The hints at the foot of the menu speak of the pad while the player holds one.
let padHints = null;
function hints(pad) {
  if (pad === padHints)
    return;
  padHints = pad;
  tips($('.tips'), pad ? [[['✚'], say('меню и машина')], [['A'], say('выбрать')], [['B'], say('назад')], [['Y'], say('цвет')]]
    : [[['←', '→'], say('машина')], [['↑', '↓'], say('меню')], [['Enter'], say('выбрать')]]);
}
// The screens name the buttons of what the player holds.
const holds = what => {
  K.with = what;
  hints(what === 'pad');
};
hints(false);
addEventListener('keydown', () => holds('keys'));
addEventListener('pointerdown', e => holds(e.pointerType === 'touch' && PHONE ? 'glass' : 'keys'));
// --- lobby
const set = s => {
  if (local) {
    local.change(s);
    store.set('solo', local.set);
    local.info();
  }
  else
    send({ k: 'set', set: s });
};
buildRoom(set);
function lobby() {
  if (room.next && (!PHONE || room.state === 'lobby'))
    (PHONE ? ahead : load)(room.next).catch(() => { });
  showRoom({ room, myId, local, invite: local || net.quick ? null : net.invite(room.code), way: net.way });
  clock();
}

// The stores want reports, blocking and terms of use wherever strangers can write to each other: the apps, and a quick match everywhere, have ready
// phrases instead.
{
  const s = el('select');
  s.ariaLabel = say('Сообщение');
  s.append(...[[say('Сказать…'), ''], ...phrases()].map(([t, value]) => Object.assign(el('option', t), { value })));
  const speak = () => {
    if (s.value)
      send({ k: 'chat', t: s.value });
    s.value = '';
  };
  // The arrows and a pad only walk through the list, see nav.js: there the button sends.
  s.onchange = e => e.isTrusted && speak();
  $('#say').addEventListener('submit', speak);
  SHELL ? $('#say').replaceChildren(s) : $('#say button').before(s);
}
if (!SHELL)
  $('#phrases').append(...phrases().map(([t]) => el('option', t)));
$('#say').onsubmit = e => {
  e.preventDefault();
  const t = $('#msg').value.trim();
  if (t)
    send({ k: 'chat', t: words(t) });
  $('#msg').value = '';
};

$('#ready').onclick = () => send({ k: 'me', ready: !room.members.find(m => m.id === myId)?.ready });
$('#start').onclick = () => {
  audio.unlock();
  room.seeking ? net.alone() : send({ k: 'start' });
};

$('#leave').onclick = toMenu;
$('#garage').onclick = () => show('pick');

// --- a quick match: the lobby stands at once, with the player alone in it, while others are looked for
let startsAt = 0;
function seek(again) {
  leaveRace();
  results = null;
  room = { seeking: true, pic: room?.pic ?? TRACKS[Math.floor(Math.random() * TRACKS.length)].id, again: again ?? room?.again, code: '', host: null, state: 'lobby', next: null, set: { quick: true, track: 'random', laps: 2, mode: 'race', level: 'normal', bots: 7, open: false },
    members: [{ id: 0, ...me(), ready: false, wins: 0, ping: 0 }] };
  myId = 0;
  $('#chat').textContent = '';
  if (screen !== 'lobby' && screen !== 'pick')
    show('lobby');
  lobby();
}
function clock() {
  if (!room?.set.quick || room.seeking)
    return;
  const s = Math.max(0, Math.ceil((startsAt - performance.now()) / 1000));
  if (room.state === 'lobby')
    $('#wait').textContent = say('Старт через {0} с', s);
  if (results && !room.parted && room.members.length > 1)
    $('#again').textContent = say('Дальше через {0} с', s);
}
setInterval(clock, 250);
// Who has let go of everything for a whole race is away: the rooms of a quick match would race on with an empty car for ever.
const AWAY = 150000;
let touched = 0;
for (const t of ['keydown', 'pointerdown', 'pointermove'])
  addEventListener(t, () => touched = performance.now(), true);
$('#quick').onclick = () => {
  audio.unlock();
  store.get('strangers') ? net.match() : $('#strangers').showModal();
};
$('#agree').onclick = () => {
  store.set('strangers', true);
  $('#strangers').close();
  net.match();
};
$('#create').onclick = () => {
  audio.unlock();
  net.create();
};
const join = code => {
  audio.unlock();
  net.join(code);
};

$('#joinform').onsubmit = e => {
  e.preventDefault();
  // On a Russian keyboard these letters look like the Latin ones of a code.
  const c = $('#code').value.toUpperCase().replace(/[АВСЕНКМРТХУ]/g, q => 'ABCEHKMPTXY'['АВСЕНКМРТХУ'.indexOf(q)]);
  if (isCode(c))
    join(c);
};
// An invitation may be pasted as a whole: the code stands at its end.
$('#code').onpaste = e => {
  const c = /([a-z]{6})\s*$/i.exec(e.clipboardData.getData('text'));
  if (!c)
    return;
  e.preventDefault();
  $('#code').value = c[1];
};

$('#solo').onclick = () => {
  audio.unlock();
  net.quit();
  local = new Room('SOLO');
  local.change({ bots: 7, ...store.get('solo', {}) });
  local.join(on, me());
  show('lobby');
};

// The test ground: alone, without an end, with the panel of lab.js.
const lab = new Lab($('#lab'), { phone: PHONE, again(car, track) {
  S.car = car;
  local.toLobby();
  garage();
  local.set.track = track;
  local.start();
} });
$('#test').onclick = () => {
  audio.unlock();
  whole();
  net.quit();
  local = new Room('SOLO');
  Object.assign(local.set, { mode: 'test', bots: 0, track: lab.track });
  local.join(on, me());
  local.start();
};

$('#nick').value = S.name;
$('#nick').onchange = () => {
  S.name = $('#nick').value.trim() || S.name;
  $('#nick').value = S.name;
  store.set('name', S.name);
  if (room && !local)
    send({ k: 'me', ...me() });
};

function again() {
  const b = $('#again'), host = room?.set.quick ? room.parted || room.members.length === 1 : room?.host === myId;
  b.textContent = host ? say('Следующая гонка') : say('Ждём хозяина комнаты');
  b.disabled = !host;
  clock();
}

function showResults(m) {
  if (!race && !results)
    return;
  leaveRace();
  showTable(m, myId, m.track);
  again();
  show('results');
  $('#rows .me')?.scrollIntoView({ block: 'nearest' });
}

$('#again').onclick = () => {
  if (room?.parted)
    return net.match();
  results = null;
  send({ k: 'lobby' });
  if (local)
    show('lobby');
};

$('#quit').onclick = toMenu;
$('#exit').onclick = toMenu;
$('#resume').onclick = () => $('#pause').close();
// The same race again: the track that a random choice has given stays too.
$('#redo').onclick = () => {
  const { id } = local.world.tr;
  local.toLobby();
  local.dice = id;
  local.start();
};

const CHOICE = {
  gfx: [['high', 'полная'], ['low', 'упрощённая']],
  sway: [['on', 'есть'], ['off', 'нет']],
  wheel: [['mid', 'обычный'], ['sharp', 'резкий'], ['soft', 'мягкий']],
  cross: [['auto', 'первое время'], ['on', 'всегда'], ['off', 'никогда']],
  buzz: [['on', 'есть'], ['off', 'нет']],
  fps: [['off', 'нет'], ['on', 'есть']],
};
// Only what this device can do is offered.
for (const [k, here] of Object.entries({ cross: !PHONE, buzz: FEELS, full: !PHONE || !SHELL && !!document.documentElement.requestFullscreen }))
  $('#' + k).hidden = $(`#${k}-t`).hidden = !here;
const settings = () => {
  for (const [k, list] of Object.entries(CHOICE))
    $('#' + k).textContent = say((list.find(q => q[0] === S[k]) || list[0])[1]);
  $('#snd').value = S.sound;
  $('#mus').value = S.music;
  audio.setVolume(S.sound / 10);
  audio.setMusic(S.music / 10);
  race?.suit(S);
  $('#rate').hidden = S.fps !== 'on';
};
settings();
for (const [k, list] of Object.entries(CHOICE))
  $('#' + k).onclick = () => {
    S[k] = list[(list.findIndex(q => q[0] === S[k]) + 1) % list.length][0];
    store.set(k, S[k]);
    if (k === 'gfx')
      resize();
    settings();
  };
for (const [id, k] of [['#snd', 'sound'], ['#mus', 'music']])
  $(id).oninput = () => {
    S[k] = +$(id).value;
    store.set(k, S[k]);
    audio.unlock();
    settings();
  };
// How loud it is now is best told by a sound.
$('#snd').onchange = () => audio.sfx('pick');

const openGuide = guide(K);
for (const [c, f] of [['.setbtn', () => $('#settings').showModal()], ['.howbtn', openGuide]])
  for (const b of document.querySelectorAll(c))
    b.onclick = f;

// The stores want it in reach. It is on the site, for as long as there is one.
$('#privacy').href = `${SITE}privacy.html${lang === 'en' ? '#en' : ''}`;
asked.then(() => $('#privacy').hidden = !web.version);

// With the lock Escape opens the menu in full screen too; held for two seconds it still leaves the full screen.
const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().then(() => navigator.keyboard?.lock?.(['Escape'])).catch(() => { });
$('#full').onclick = () => WHOLE && !document.fullscreenElement ? whole() : full();
// Android gives a race the whole screen and lays it sideways. Safari cannot: there the game may stand on the home screen (index.html).
for (const id of ['#start', '#ready', '#resume', '#redo', '#quick', '#agree'])
  $(id).addEventListener('click', whole);
if (WHOLE)
  $('#turn p').textContent = say('Или коснитесь экрана: он повернётся сам.');
// The sensors of a phone wake up only at a touch, whichever button leads into the race.
addEventListener('click', () => {
  glass?.sense();
  if (upright.matches)
    whole();
});
// --- input: keyboard by physical key, gamepad, touch. Who does what is in keys.js and belongs to the player.
const typing = e => /INPUT|SELECT|TEXTAREA/.test(e.target.tagName), openKeys = keysDialog(K, $('#keys'));
const explain = () => $('#legend').replaceChildren(legend(K));

const pause = () => {
  const upper = [$('#keys'), $('#layout'), $('#settings'), $('#how')].find(d => d.open);
  if (upper)
    return upper.close();
  if ($('#pause').open)
    $('#pause').close();
  else {
    explain();
    $('#redo').hidden = !local;
    $('#goeson').hidden = !!local;
    $('#pause').showModal();
  }
};

$('#keys').addEventListener('close', () => {
  explain();
  race?.screen.hint();
});

const act = { fire: j => race.use(false, j), back: j => race.use(true, j), drop: j => race.drop(j), next: () => race.swap(), hand: () => race.screen.used('hand'), brake: () => race.screen.used('brake'), reset: () => race.reset(), full, mark: () => race.mark() };
const busy = () => $('#pause').open || $('#keys').open || lab.holds;
// One step back: what lies on top closes first. Tells whether there was anything to leave.
function back() {
  const top = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (top)
    top.close();
  else if (screen === 'hud')
    pause();
  else if (screen === 'pick')
    show('lobby');
  else if (local && ['lobby', 'load', 'results'].includes(screen))
    toMenu();
  else
    return false;
  return true;
}
// The back gesture of Android: only in the menu it leaves the game.
globalThis.karambolBack = () => back() || screen !== 'menu';
const menuPad = menuKeys({
  open: () => !driving(activePad()?.buttons.some(b => b.value > .5)) && !K.asking && (busy() || screen !== 'hud' && screen !== 'load'),
  first: () => $(FIRST[screen] || 'none'),
  turn,
  back: () => back() || $(FIRST[screen] || 'none')?.focus(),
  paint: () => {
    if (!busy() && (screen === 'menu' || screen === 'pick'))
      ($('#paints [aria-pressed=true]')?.nextElementSibling || $('#paints button')).click();
  },
});
const press = (id, ball) => {
  if (!race || screen !== 'hud')
    return;
  if (id === 'menu')
    return pause();
  if (!busy())
    act[id]?.(ball);
};

addEventListener('keydown', e => {
  if (typing(e))
    return;
  // A key held since the loading screen or through a pause counts at once. While Cmd is down a Mac does not tell when a key goes up.
  if (K.action(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey)
    K.held.add(e.code);
  if (!race || screen !== 'hud' || $('#keys').open)
    return;
  if (e.code === 'Escape') {
    e.preventDefault();
    if (!e.repeat)
      pause();
    return;
  }
  if ($('#pause').open)
    return;
  const id = K.action(e.code);
  if (!id)
    return;
  e.preventDefault();
  if (e.repeat)
    return;
  audio.unlock();
  audio.startEngine(race);
  press(id);
});

addEventListener('keyup', e => K.held.delete(e.code));
const feel = (k, ms = 20) => S.buzz !== 'off' && buzz(k, ms);
const inHand = () => race ? [...race.me.items.slice(race.sel), ...race.me.items.slice(0, race.sel)] : [];
const glass = PHONE ? new Glass($('#touch'), { press, feel, items: inHand, free: () => race && screen === 'hud' && !busy() }) : null;
const openLayout = glass && arrange(glass, $('#layout'));
for (const b of document.querySelectorAll('.keysbtn'))
  b.onclick = () => glass && K.with === 'glass' ? openLayout() : openKeys();
addEventListener('blur', () => {
  K.held.clear();
  glass?.clear();
});
if (PHONE) {
  K.with = 'glass';
  K.feel = feel;
  // Whoever comes back from another app finds the menu of the race, not a car at full throttle. The back gesture of Android takes away the full
  // screen first: the menu opens then too, before the next gesture leaves the game.
  const away = gone => {
    if (!gone)
      return;
    glass.clear();
    covered = screen === 'load';
    if (race && screen === 'hud' && !busy())
      pause();
  };
  document.addEventListener('visibilitychange', () => away(document.hidden));
  document.addEventListener('fullscreenchange', () => away(!document.fullscreenElement));
  // Called by the app when something of the phone lies on the game.
  globalThis.karambolAway = () => away(true);
  addEventListener('pointerdown', () => covered = false);
  // The keyboard takes half of the screen: the field one types in stays in sight.
  addEventListener('resize', () => document.activeElement?.matches('input') && document.activeElement.scrollIntoView({ block: 'center' }));
}
const QUICK = { soft: .7, mid: 1, sharp: 1.45 };
// A pad in the hands takes the place of the glass until it goes silent for good or a finger comes down.
const padded = () => K.with === 'pad' && !!K.pad;
function input() {
  const g = K.read(press);
  if (busy())
    return { gas: 0, brake: 0, s: 0, hb: false, look: false };
  const h = id => K.on(id) ? 1 : 0;
  let gas = h('gas'), brake = h('brake'), s = h('right') - h('left'), hb = !!h('hand'), look = !!h('look');
  if (glass && !padded()) {
    const q = glass.read();
    s ||= q.s;
    hb ||= q.hb;
    brake ||= q.brake;
    if (!brake)
      gas = eases(race.me.b, race.me.spec, race.tr, s) ? 0 : 1;
  }
  if (g) {
    gas = Math.max(gas, g.gas);
    brake = Math.max(brake, g.brake);
    if (Math.abs(g.x) > Math.abs(s))
      s = g.x;
    else if (g.left > .5 || g.right > .5)
      s = g.right - g.left;
    hb ||= g.hand > .5;
    look ||= g.look > .5;
  }
  return { gas, brake, s, hb, look, quick: QUICK[S.wheel], pad: !!g?.x };
}

// The car of the garage stands in the free room of the screen: between the menu and its own panel, or right of the table of results.
function stand(cam) {
  const w = innerWidth, h = innerHeight, box = q => $(q).getBoundingClientRect(), pick = screen === 'pick';
  const side = box('.garage').left, aside = side > w / 4, list = pick ? 0 : box('#joinform button').right;
  let x0 = 0, x1 = w, y = h * .52, tall = h;
  if (screen === 'results')
    x0 = w > 820 ? box('#results section').right : 0;
  else if (aside && side > list + 60) {
    x0 = list;
    x1 = side;
  }
  else {
    // A narrow screen, or a phone held sideways: there the car stands beside the menu, above its own panel.
    x0 = aside ? side : 0;
    const top = pick ? 0 : box(aside ? '#menu header' : '#menu .list').bottom, end = box('.garage').top;
    y = (top + end) / 2;
    tall = end - top;
  }
  // Seen from the side the longest car takes .8 of the height of the screen in width and .29 in height.
  cam.zoom = Math.min(1.08, Math.max(.4, Math.min((x1 - x0) / (h * .82), tall / (h * .29))));
  cam.setViewOffset(w, h, w / 2 - (x0 + x1) / 2, h / 2 - y, w, h);
}

let last = performance.now();
function frame(now) {
  if (blind)
    return;
  requestAnimationFrame(frame);
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000));
  last = now;
  const hands = !!race && screen === 'hud' && !busy();
  doing(hands, hands || screen === 'load' || !!room && !local);
  // An upright phone shows only the wish to be turned: the race waits in its menu.
  if (upright.matches && race && screen === 'hud' && !busy())
    pause();
  if (local && localRun && !busy()) {
    local.update(dt);
    if (lab.race)
      lab.update(dt, local.world?.car(myId));
  }
  if (K.with === 'pad' && activePad()?.buttons.some(b => b.value > .5))
    touched = now;
  if (menuPad(now)) {
    K.hush();
    holds('pad');
  }
  if (race) {
    if (!(local && busy()))
      try {
        race.update(dt, window.karambolAuto ? window.karambolAuto(race) : input(), !!local);
      }
      catch (e) {
        // What a stranger's room has sent must not stop the picture: that room is left.
        if (!net.quick)
          throw e;
        console.error(e);
        net.lost();
      }
    else
      K.read(press);
    if (paced() && pace.tick(dt))
      resize();
    rate(dt);
    if (race) {
      glass?.update(race, padded());
      draw(race.scene, race.cam, dt);
    }
    return;
  }
  if (screen === 'lobby' || screen === 'load')
    return;
  G.pose(now / 1000);
  stand(G.cam);
  draw(G.scene, G.cam, dt);
}

// The same room is open to the page of the site, as long as this network has the internet.
if (SLOW)
  asked.then(() => web.version && ['menu', 'lobby'].includes(screen) && !sessionStorage.getItem('karambol.stay') && $('#swift').showModal());
// Whoever stays is not asked again: a room that this page has made would be lost on the way.
$('#swift').onclose = () => sessionStorage.setItem('karambol.stay', 1);
$('#swift .main').onclick = () => location.assign(`${SITE}play/${isCode(room?.code) ? '#' + room.code : location.hash}`);

// An invitation pasted into the open page changes only the end of the address.
addEventListener('hashchange', () => {
  const c = location.hash.slice(1).toUpperCase();
  if (isCode(c) && !local && room?.code !== c)
    join(c);
});
garage();
show('menu');
for (const f of ['800 40px "Sofia Sans Extra Condensed"', '600 16px "Sofia Sans"'])
  document.fonts.load(f, 'Ка1a');
requestAnimationFrame(frame);
// Pictures a second and the sharpness, twice a second: what a player can tell about a phone that is not at hand here.
let drawn = 0, lasted = 0;
function rate(dt) {
  drawn++;
  if (S.fps !== 'on' || (lasted += dt) < .5)
    return;
  $('#rate').textContent = `${Math.round(drawn / lasted)} FPS · ${paced() ? pace.sharp : 1}x`;
  drawn = lasted = 0;
}
// A mouse may start the sound when it is pressed, a finger only when it is lifted; after a call the phone wants to be asked again.
for (const t of ['pointerdown', 'pointerup', 'touchend', 'click'])
  addEventListener(t, audio.unlock);
window.karambol = { get race() { return race; }, get local() { return local; }, get ping() { return net.ping; }, get room() { return room; }, get heirs() { return net.heirs; }, cut: () => net.cut(), get screen() { return screen; }, renderer, cine, pace };
