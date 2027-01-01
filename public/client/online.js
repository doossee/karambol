// The lines of this page to rooms with friends. home: to the program on a computer, the one that has sent the page or, for the app of a phone, one
// in the same network. own: to the rooms that the page keeps itself. far: to the room of a friend over the internet. The player is in a room of one
// of them at most, that one is `line`.
import { SITE } from '../shared/brand.js';
import { isCode } from '../shared/hub.js';
import { VERSION } from '../shared/version.js';
import { read } from '../shared/wire.js';
import { $, el, store } from './dom.js';
import { BYE, carry, door, FAR, visit } from './friends.js';
import { heir } from './heir.js';
import { keeper } from './keeper.js';
import { say } from './lang.js';
import { PHONE } from './phone.js';
import { fair, matcher } from './quick.js';
import { asked, web } from './web.js';
import { ALONE, APP, find, reach, settle, site } from './where.js';

const older = (a, b) => a.localeCompare(b, 'en', { numeric: true }) < 0;
const invited = () => {
  const c = location.hash.slice(1).toUpperCase();
  return isCode(c) ? c : '';
};
const forget = () => history.replaceState(null, '', location.pathname);
// The room that this page has made, and where: it is the same one after a new start of the page. In the app of a phone that may be a new page.
const kept = APP ? localStorage : sessionStorage, made = (place, code) => kept.getItem('karambol.made') === `${place} ${code}`;

// A line to the rooms of the program at this address. on: { open(), message(frame), close() }.
function dial(at, on) {
  const ws = new WebSocket(at.href.replace(/^http/, 'ws')), early = [];
  ws.binaryType = 'arraybuffer';
  ws.onopen = () => {
    early.splice(0).forEach(t => ws.send(t));
    on.open?.();
  };
  ws.onmessage = ({ data }) => on.message(typeof data === 'string' ? data : new Uint8Array(data));
  ws.onclose = () => on.close();
  return {
    send: t => ws.readyState ? ws.readyState === 1 && ws.send(t) : early.push(t),
    close() {
      ws.onopen = ws.onmessage = ws.onclose = null;
      ws.close();
    },
  };
}
// The rooms that this page keeps itself. Where threads do not run the page does it on its own time.
function keep() {
  const lines = new Map(), early = [];
  let n = 0, post = m => early.push(m), end = null, over = false;
  const out = ([k, f]) => lines.get(k)?.message(f);
  const start = (hear, stop) => {
    if (over)
      return stop();
    post = hear;
    end = stop;
    early.splice(0).forEach(hear);
  };
  const w = new Worker(new URL('./keeper.js', import.meta.url), { type: 'module' });
  w.onmessage = ({ data }) => data ? out(data) : start(m => w.postMessage(m), () => w.terminate());
  w.onerror = e => {
    console.warn('rooms', e.message);
    if (end)
      return;
    const k = keeper(out);
    start(k.hear, k.close);
  };
  return {
    dial(on) {
      const k = n++;
      lines.set(k, on);
      return { send: t => post([k, t]), close: () => lines.delete(k) && post([k, null]) };
    },
    // Also before the rooms stand: whoever presses «Создать комнату» twice has only the second one.
    close() {
      over = true;
      lines.clear();
      end?.();
    },
  };
}

const SEARCH = {
  offline: 'Нет связи с интернетом: комнату {0} пока не найти.',
  silent: 'Комната {0} пока не отвечает, ищем дальше. Проверьте код: хозяин должен быть в комнате.',
  found: 'Комната {0} нашлась, соединяемся…',
  stuck: 'Напрямую соединиться не выходит: одна из сетей этого не даёт. Хозяин комнаты может открыть путь в обход, ждём. Или смените сеть, например мобильную на Wi-Fi.',
};
const ENDS = {
  stuck: 'Соединиться с комнатой {0} не вышло: одна из сетей не пускает. Попробуйте другую сеть.',
  silent: 'Комната {0} не ответила. Проверьте код: хозяин должен быть в комнате.',
  lost: 'Комната {0} не отвечает.',
  bye: 'Хозяин закрыл комнату.',
  full: 'В комнате уже 12 игроков.',
};

// ms: how long a room of strangers may take from one step to the next, how long the results stand after their host has gone. FIRST: the player who
// made the room.
// HAND: a room that is left tells its players where it goes on. BACK: the own room is first looked for at the other players.
const STAND = 75000, READ = 10000, FIRST = 1, HAND = 400, BACK = 6000;

// page: hear(m) gets what the room says; left(): the room is gone, and it was not the player who left; changed(): the invitation of the lobby is
// another one now; quiet(yes): the friend's page is not heard for a moment; me(): who comes into a room; idle(): the player is in the menu;
// solo(): in a race without friends; racing(): in any race; seek(again): a quick match is looked for, again: the room of the last one is gone;
// reads(): the player has the results before them; parted(ms): the room is gone, and the next one is looked for in so many ms.
export function online(page) {
  let home = null, own = null, far = null, line = null, gate = null;
  // The search for a quick match and, once it stands, the room of it; mine: what the own room said last, and when.
  // ordered: a room of the program is on its way; unwanted: the player has left before it came. shun: rooms of strangers that did not play fair.
  let quick = null, mine = null, ordered = false, unwanted = false;
  const shun = new Set();
  let wire = null, wan = null, wanted = '', making = false, broken = false, losses = 0, ping = 0, pongs = [];

  // The last news of the room: its code and whether it waits for a race; spare: what to do when nobody goes on with it.
  let code = '', stage = '', single = false, spare = null, hushed = false;
  // lent: the room has gone silent at a program; borrowed: this page goes on with it, and the program may still have it.
  let lent = false, borrowed = false;
  const heirs = heir({ send: m => line?.send(m), take, follow, fail: () => spare?.() });
  // RTCPeerConnection: without it no other player could come to this page.
  const who = () => ({ ...page.me(), can: !globalThis.RTCPeerConnection ? 0 : PHONE ? 1 : 2 });
  // Strangers who wait for a race look for another room, they do not go on with this one.
  const passes = () => !(quick && stage === 'lobby');
  const quiet = yes => {
    heirs.quiet(yes && passes());
    if (hushed !== (hushed = yes))
      page.quiet(yes);
  };
  // The line to the room has ended, and nobody here wanted that. Maybe the room goes on at another player's.
  function gone(why, otherwise) {
    if (why === 'bye' && !heirs.waiting || !heirs.ready || !passes()) {
      // It goes on at a player to whom no line has come about: there is still its door.
      const on = heirs.told;
      heirs.clear();
      hushed = false;
      return otherwise(on ? 'lost' : why);
    }
    line = null;
    spare = () => {
      spare = null;
      hushed = false;
      otherwise(why);
    };
    heirs.ended(why === 'mute');
    quiet(true);
  }
  // This page keeps the room from now on.
  function take({ me, will, snap, gap, sure, lines }) {
    far?.close();
    far = spare = null;
    shut();
    gate?.close();
    borrowed = lent && !sure;
    line = house();
    own.lines = lines.map(q => q.direct);
    own.send({ k: 'revive', will: { ...will, code, set: { ...will.set, quick: !!quick } }, snap, gap, me });
    for (const q of lines) {
      const c = carry(q.direct, own.dial, code);
      q.hear = c.hear;
      q.gone = c.close;
      c.say({ k: 'seat', code, id: q.id });
    }
    gate = FAR ? door(code, own.dial, doors, quick ? null : Number.isInteger(will.turn) ? will.turn + 1 : 1, !sure && !quick) : null;
    pongs = [];
    if (quick) {
      quick.due = Infinity;
      quick.search.close();
      quick.search = search(true);
    }
    else {
      making = true;
      kept.setItem('karambol.made', 'own ' + code);
    }
    quiet(false);
  }
  // News of the door. Nobody is in this room, and the one with its code is at another computer: the player goes there.
  function doors() {
    if (gate?.shut && !quick && single && line && line !== far) {
      const at = code;
      gate.close();
      if (line === home)
        home.send({ k: 'leave' });
      gate = line = null;
      shut();
      making = false;
      kept.removeItem('karambol.made');
      page.left();
      return go(at, true);
    }
    page.changed();
  }
  // Another player keeps it, and this is the line there.
  function follow(l, hook) {
    far?.close();
    gate?.close();
    gate = spare = null;
    const f = far = line = l, at = code;
    hook({
      message: m => f === far && hear(f, m),
      state: s => f === far && quiet(s === 'quiet'),
      close(why) {
        if (f !== far)
          return;
        far = null;
        gone(why, w => quick ? lose() : broke(at, w, true));
      },
    });
    pongs = [];
    if (quick)
      quick.due = performance.now() + STAND;
    quiet(false);
  }

  const status = (...t) => $('#net').replaceChildren(...t);
  // On a phone the messages of the menu stand below the edge of the screen: the answer to what the player has just pressed comes into sight.
  const point = () => {
    const n = $('#net');
    n.scrollIntoView({ behavior: 'smooth', block: 'center' });
    n.animate([{ opacity: 0 }, { opacity: 1 }], 700);
  };
  // Without a place for rooms their button only looks switched off: whoever presses it is shown why.
  const able = () => {
    $('#create').setAttribute('aria-disabled', !(home || ALONE && FAR));
    $('#addr').hidden = !APP || !!home;
  };
  // What the menu says when nothing has just happened.
  function rest() {
    able();
    if (wanted)
      return;
    const lan = wan?.lan ?? [], t = [];
    if (wan?.owner)
      t.push(...lan.length ? [say('Создайте комнату и отправьте друзьям код. В вашей сети игра открывается и в браузере: '), el('b', lan.join(say('  или  '))), ...web.version ? [say('На iPhone откройте сайт, там игра идёт быстрее: '), el('b', `${SITE}play`)] : []] : [say('Чтобы играть с друзьями, подключите компьютер к сети.')]);
    else if (wan)
      t.push(APP ? say('Комнаты на компьютере {0}', new URL(site()).hostname) : say('Сервер на связи.'));
    else if (!ALONE)
      t.push(broken ? say('Нет связи с сервером. Гонка с ботами доступна, подключаемся снова…') : '');
    else
      t.push(FAR ? say('Чтобы играть с друзьями, создайте комнату и отправьте им код. Сеть у каждого может быть своя.') : say('Гонка с ботами идёт без сети. Играть с друзьями этот браузер не умеет: обновите его.'));
    if (wan?.owner && web.version && older(VERSION, web.version))
      t.push(Object.assign(el('a', say('Вышла новая версия игры')), { href: SITE, target: '_blank' }));
    status(...t);
  }
  asked.then(() => {
    rest();
    page.changed();
  });

  function hear(from, m) {
    if (m.k === 'will' && from !== own)
      warm ||= keep();
    if (from === line && from !== own && !(from === home && wan?.owner) && heirs.hear(m))
      return;
    if (from === home && m.k === 'joined') {
      ordered = false;
      if (unwanted)
        return unwanted = false;
    }
    if (quick && m.k === 'joined')
      quick.me = m.id;
    // What the computer before has left makes no race.
    if (quick && from === own && m.k === 'err') {
      line = null;
      shut();
      return match(true);
    }
    if (quick && (from === far || from === line)) {
      const { k } = m, now = performance.now();
      m = k === 'err' ? null : fair(m, { me: quick.me, hide: APP });
      if (!m && (k === 'snap' || k === 'ev'))
        return;
      if (from === far) {
        // Strangers: a room that has started, or is none for a quick match, is not entered.
        if (!m || k === 'room' && (from !== line || !quick.entered && m.state !== 'lobby'))
          return lose(!m);
        if (k === 'room' && !quick.entered) {
          quick.entered = true;
          quick.due = now + STAND;
          quick.search.inside();
        }
        // The one who made the room has left, and with them its search: nobody else would ever come in.
        if (k === 'room' && m.state === 'lobby' && !m.members.some(p => p.id === (m.keep ?? FIRST)))
          return match(true);
        if (k === 'start')
          quick.due = now + STAND;
        if (k === 'snap' && !m.late)
          quick.due = Infinity;
        if (k === 'end')
          quick.due = now + STAND;
      }
      else if (!m)
        return;
      else if (k === 'room')
        mine = { m, at: now };
    }
    if (m.k === 'pong') {
      // The shortest of the last answers: the others waited for a busy page, not for the line.
      if (from === (line || home)) {
        pongs = [...pongs, performance.now() - m.t].slice(-5);
        ping = Math.min(...pongs);
      }
    }
    else if (m.k === 'net')
      from === home && news(m);
    else if (m.k === 'rooms')
      from === home && page.hear(m);
    else if (m.k === 'err')
      refused(from, m);
    else {
      if (m.k === 'joined')
        enter(from, m);
      if (m.k === 'room' && from === line) {
        ({ code, state: stage } = m);
        single = m.members.length === 1;
        if (making && !quick && m.members.length > 1)
          kept.setItem('karambol.company', code);
      }
      if (from === line)
        page.hear(m);
    }
  }
  // Without the rooms that the page keeps itself.
  const shut = () => {
    own?.close();
    own = null;
  };
  function news(m) {
    wan = m;
    // The program was replaced while its page stood open. A race is driven to its end first, see leave().
    if (!APP && m.v !== VERSION && !page.racing() && sessionStorage.getItem('karambol.v') !== m.v) {
      sessionStorage.setItem('karambol.v', m.v);
      return location.reload();
    }
    if (!quick)
      gate?.way(m.url);
    rest();
    page.changed();
  }
  function refused(from, m) {
    // The program does not know this room. It was started anew, or the room is somewhere in the internet.
    ordered = false;
    if (heirs.waiting || from === home && line === own && own)
      return;
    if (from === home && wan?.owner && (made('home', m.lost) || made('own', m.lost)))
      return back(m.lost);
    if (from === home && isCode(m.lost) && FAR && !made('home', m.lost))
      return m.lost === wanted || go(m.lost);
    quit();
    status(say(m.t));
    page.left();
    point();
  }
  function enter(from, m) {
    const { code } = m;
    // The player has started a race alone in the meantime.
    if (page.solo())
      return from === own ? shut() : from.send({ k: 'leave' });
    // The program still had the room of which this page went on with a copy.
    if (line && line === own && from !== own)
      page.left();
    line = from;
    lent = borrowed = false;
    if (from !== far)
      stop();
    if (from !== own && !(from === home && wan?.owner))
      heirs.hear(m);
    wanted = '';
    losses = 0;
    pongs = [];
    // The room of a quick match has no invitation, and nobody comes back to it.
    if (!quick)
      history.replaceState(null, '', '#' + code);
    // Whoever has made the room lets friends in from the internet, after a new start of the page too, and so does the computer with the program.
    if (making && !quick)
      kept.setItem('karambol.made', (from === own ? 'own ' : 'home ') + code);
    gate?.close();
    gate = null;
    if (FAR && (from === own || from === home && (wan?.owner || made('home', code) || quick))) {
      // A page that was loaded anew: its friends may have gone on with the room without it.
      const unsure = (remade || !making) && !quick && kept.getItem('karambol.company') === code;
      gate = door(code, from === own ? own.dial : on => dial(new URL('/ws?guest', site()), on), doors, quick ? null : 0, unsure);
      remade = false;
      if (!quick)
        gate.way(wan?.url);
    }
    rest();
  }

  // --- a quick match, see quick.js
  const end = () => {
    quick?.search.close();
    quick = mine = null;
    // The program makes the room all the same: it is left at once, and the news of it is not for the player any more.
    if (ordered)
      home?.send({ k: 'leave' });
    unwanted ||= ordered && !!home;
    ordered = false;
  };
  // Out of the room, whoever has it.
  function out() {
    heirs.clear();
    if (line === own) {
      const g = gate, o = own;
      own = null;
      o.send({ k: 'hand' });
      setTimeout(() => {
        g?.close(true);
        o.close();
        for (const d of o.lines ?? []) {
          d.safe(BYE);
          setTimeout(d.close, 500);
        }
      }, HAND);
    }
    else {
      gate?.leave();
      if (line === home)
        home?.send({ k: 'leave' });
    }
    gate = line = mine = null;
  }
  // The room of a stranger has not let in, or is gone. Whoever was inside looks for the next one, but first reads the results.
  function lose(foul) {
    const { entered, search, code } = quick;
    if (foul)
      shun.add(code);
    heirs.clear();
    far?.close();
    far = line = null;
    if (!entered)
      return search.missed();
    if (!page.reads())
      return match(true);
    end();
    const timer = setTimeout(() => match(true), READ);
    quick = { search: { close: () => clearTimeout(timer) } };
    page.parted(READ);
  }
  function approach(code) {
    quick.code = code;
    quick.entered = false;
    if (line) {
      out();
      page.seek();
    }
    stop();
    const f = far = visit(code, {
      open: () => f.send({ k: 'join', code, ...who() }),
      message: m => f === far && hear(f, m),
      state: s => quick?.entered ? quiet(s === 'quiet') : s === 'found' && quick?.search.found(),
      way() { },
      close(why) {
        if (f !== far)
          return;
        if (line !== far)
          return lose();
        far = null;
        gone(why, () => lose());
      },
    });
  }
  const waiting = () => mine && mine.m.state === 'lobby' && line && line !== far
    ? { code: mine.m.code, n: mine.m.members.length, left: mine.m.left - (performance.now() - mine.at) / 1000 } : null;
  const search = (...standing) => matcher({ go: approach, host: wait => create(undefined, wait), room: waiting }, 20, undefined, shun, ...standing);
  // Tells whether there is a search now.
  function match(again) {
    if (line)
      out();
    end();
    stop();
    making = false;
    forget();
    if (!FAR || !home && !ALONE) {
      status(say(FAR ? 'Нет связи с сервером. Гонка с ботами доступна, подключаемся снова…' : 'Быстрая игра ищет соперников через интернет, а здесь браузер этого не даёт. Откройте игру на сайте, в приложении или в программе на компьютере.'));
      if (again)
        page.left();
      point();
      return false;
    }
    quick = { entered: false, due: Infinity, me: null, code: '', search: search() };
    page.seek(again);
    return true;
  }

  // Whoever does not want to wait for others.
  function alone() {
    if (!quick?.search.alone || line === far && far)
      return;
    quick.search.alone();
    (own || home)?.send({ k: 'start' });
  }

  // --- a friend's room
  // Whatever has not led into a room yet ends.
  const stop = () => {
    heirs.clear();
    spare = null;
    hushed = false;
    far?.close();
    far = null;
    wanted = '';
    if (line !== own)
      shut();
  };
  const quit = () => {
    end();
    stop();
    making = false;
    forget();
    rest();
  };
  // The line to a friend's room has ended or did not come about. inside: the player was in the room.
  function broke(code, why, inside) {
    if (inside) {
      line = null;
      page.left();
    }
    if ((why === 'lost' || why === 'mute') && (inside || losses++ < 3))
      return go(code, true);
    wanted = '';
    forget();
    status(ENDS[why] ? say(ENDS[why], code) : older(VERSION, why) ? say('У хозяина комнаты игра новее: обновите свою.') : say('У хозяина комнаты старая версия игры: её нужно обновить.'));
    point();
  }
  // The player's own room after a new start of the page or the program. Friends who were in it have gone on with it at another player's: then it is
  // entered there, otherwise made anew.
  let remade = false;
  function back(code) {
    if (!FAR || kept.getItem('karambol.company') !== code)
      return create(code);
    remade = true;
    go(code);
    const f = far;
    setTimeout(() => far === f && line !== f && !f.found && create(code), BACK);
  }
  function go(code, again) {
    stop();
    wanted = code;
    const b = el('button', say('Отменить')), tell = t => status(say(t, code), b);
    b.onclick = quit;
    const join = () => far.send({ k: 'join', code, ...who() });
    const over = why => {
      const inside = line === far;
      far = null;
      if (why === 'away' && !quick) {
        line = null;
        heirs.clear();
        page.left();
        return go(code, true);
      }
      inside ? gone(why, w => broke(code, w, true)) : broke(code, why);
    };
    tell(again ? 'Связь с комнатой {0} прервалась, подключаемся снова…' : 'Ищем комнату {0}…');
    const f = far = visit(code, {
      open: join,
      message: m => f === far && hear(f, m),
      state(s) {
        f.found ||= s === 'found';
        line === far ? quiet(s === 'quiet') : SEARCH[s] && tell(SEARCH[s]);
      },
      way(url) {
        const w = dial(new URL('/ws', url), { open: join, message: f => hear(far, read(f)), close: () => over('mute') });
        far = { send: m => w.send(JSON.stringify(m)), close: w.close };
      },
      close: over,
    });
  }

  // --- the program on a computer
  // Only the newest attempt counts: whatever an older one still waits for is dropped. heard: when the computer that the player has named, or
  // that has the room of the player, last answered. It is not left for another one at the first silence: a line through the internet may stumble.
  // typed: the attempt that waits for the answer of a typed address; nothing that happens to the old line may take its place.
  let seek = 0, silent = 0, heard = 0, typed = 0, tries = 0;
  const later = (ms, n = seek) => setTimeout(() => n === seek && connect(), ms);
  function cut() {
    wire?.close();
    const inside = line && line === home;
    const owner = wan?.owner;
    wire = home = wan = null;
    ordered = unwanted = false;
    page.hear({ k: 'rooms', rooms: [] });
    if (inside) {
      gate?.close();
      gate = line = null;
      const left = () => {
        end();
        page.left();
        // The program is back, or was only out of reach.
        const c = invited();
        if (home && c && !line)
          home.send({ k: 'join', code: c, ...who() });
      };
      lent = true;
      owner ? left() : gone('mute', left);
    }
  }
  async function connect() {
    const n = ++seek;
    // The app looks through the whole network: not during a race and not from the pocket.
    if (APP && (!page.idle() || document.hidden))
      return later(3000);
    tries++;
    const loyal = heard && performance.now() - heard < 20000, q = await find(loyal);
    if (n !== seek)
      return;
    if (loyal && !q)
      return later(2000);
    // An iPhone first asks its owner whether the app may look around in the network, and finds nothing until then: in the first minute it looks often.
    if (!q)
      return later(tries < 8 ? 5000 : 60000);
    heard = loyal ? performance.now() : 0;
    settle(q.at);
    if (!q.fits)
      return other(q.v);
    cut();
    const w = wire = dial(new URL('/ws', site()), {
      open() {
        tries = silent = 0;
        broken = false;
        home = { send: m => w.send(JSON.stringify(m)) };
        const code = invited();
        if (code && (!line || line === own && borrowed && single) && !page.solo())
          home.send({ k: 'join', code, ...who() });
      },
      message(f) {
        silent = 0;
        hear(home, read(f));
      },
      close: lost,
    });
  }
  function lost() {
    broken = true;
    cut();
    rest();
    if (typed === seek)
      return;
    heard = invited() ? performance.now() : 0;
    later(Math.min(8000, 1000 * tries));
  }
  // The computer has another version of the game, and the two do not understand each other.
  function other(v) {
    cut();
    rest();
    if (!wanted)
      $('#net').prepend(say(older(VERSION, v) ? 'На компьютере {0} игра новее: обновите приложение. ' : 'На компьютере {0} старая версия игры: обновите её. ', new URL(site()).hostname));
    later(heard ? 10000 : 30000);
  }
  // Two computers may run the game in one house, and a friend's one stands elsewhere: the app goes where it is told.
  $('#addr').onsubmit = async e => {
    e.preventDefault();
    const text = $('#at').value.trim();
    if (!text)
      return;
    stop();
    const n = typed = ++seek;
    status(say('Подключаемся…'));
    const q = await reach(text);
    if (n !== seek)
      return;
    typed = 0;
    if (!q) {
      status(/^https:|trycloudflare/i.test(text) ? say('Приглашение через интернет не отвечает. Ссылка действует, пока у хозяина открыта программа, и каждый раз новая: попросите прислать её снова.')
        : say('По этому адресу игра не отвечает. Проверьте, что телефон в той же сети Wi-Fi, не в гостевой, и выключите на нём VPN и мобильные данные.'));
      return home || later(10000);
    }
    heard = performance.now();
    // The code of a room belongs to its computer.
    if (q.code || q.at !== store.get('base'))
      history.replaceState(null, '', q.code ? '#' + q.code : location.pathname);
    settle(q.at);
    q.fits ? connect() : other(q.v);
  };
  // Back from another app or from the pocket: a computer that is on by now is found at once.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || typed === seek || home || ALONE && !APP)
      return;
    tries = 0;
    heard &&= performance.now();
    connect();
  });

  setInterval(() => {
    const m = { k: 'ping', t: performance.now(), p: Math.round(ping) };
    // A room that never starts its race holds the players back.
    if (quick?.entered && performance.now() > quick.due)
      lose(true);
    if (line !== home)
      line?.send(m);
    if (!home || page.solo())
      return;
    // A computer that has fallen asleep or left the network does not say so: it only stops answering. In a room there is more to lose.
    if (++silent > (line === home ? 10 : 5))
      return lost();
    home.send(m);
    if (page.idle())
      home.send({ k: 'list' });
  }, 1500);

  // The rooms of this page, with the line of its player.
  // The heir has the rooms at hand beforehand: the page may come from the very computer that is gone by then.
  let warm = null;
  function house() {
    const rooms = warm || keep(), talk = rooms.dial({ message: f => hear(here, read(f)) }), here = { ...rooms, send: m => talk.send(JSON.stringify(m)) };
    warm = null;
    return own = here;
  }
  // wait: a room for a quick match, which starts in so many seconds.
  function create(code, wait) {
    stop();
    if (!home && !(ALONE && FAR)) {
      if (quick) {
        end();
        page.left();
      }
      return point();
    }
    if (!home && !own)
      house();
    making = true;
    if (!quick)
      status(say('Создаём комнату…'));
    else
      ordered = !own;
    (own || home).send({ k: 'create', code, open: !quick, quick: !!quick, wait, ...who() });
  }
  function leave() {
    out();
    end();
    stop();
    kept.removeItem('karambol.made');
    kept.removeItem('karambol.company');
    making = false;
    forget();
    if (wan && wan.v !== VERSION)
      news(wan);
  }
  function join(code) {
    const busy = line || quick;
    end();
    if (line)
      leave();
    if (busy)
      page.left();
    stop();
    making = false;
    if (home)
      home.send({ k: 'join', code, ...who() });
    else
      FAR && isCode(code) ? go(code) : point();
  }

  rest();
  if (ALONE && FAR && invited())
    made('own', invited()) ? back(invited()) : go(invited());
  if (APP || !ALONE)
    connect();

  return {
    create() {
      end();
      create();
    },
    join, leave, quit, match: () => match(), alone, lost: () => quick && line === far && far && lose(true), get quick() { return !!quick; },
    // For the tests: the state of the lines to the heir, and the end of the line to the room as when the network fails.
    heirs, cut: () => line === far && far.break(),
    send: m => line?.send(m),
    get ping() { return ping; },
    // What the lobby has for those who are not there yet. links: [title, text to copy, whether it is also shown, to be typed on another device]; note:
    // how they get in; way: the state of the way through the internet for a friend without the game or without a direct line, see tunnel.js.
    invite(code) {
      const links = [], lan = wan?.lan ?? [], stuck = !!gate?.stuck;
      if (gate && !gate.shut || line === far)
        links.push(web.version ? [say('Скопировать приглашение'), `${SITE}play/#${code}`] : [say('Скопировать код'), code]);
      if (line === home && wan?.url)
        links.push([say('Скопировать интернет-ссылку'), `${wan.url}/#${code}`]);
      if (line === home && wan?.owner && lan.length)
        links.push([say('Скопировать ссылку для вашей сети'), `${lan[0]}/#${code}`, true]);
      if (!links.length && line === home && !wan?.owner)
        links.push([say('Скопировать приглашение'), `${site()}/#${code}`]);
      const way = line === home && wan?.owner && (stuck || !web.version || wan.state !== 'off') ? wan : null;
      let note = '';
      if (stuck)
        note = way ? 'Друг не может подключиться напрямую: одна из сетей этого не даёт. Создайте интернет-ссылку, и он войдёт в обход сам.'
          : 'Друг не может подключиться напрямую: одна из сетей этого не даёт. Смените сеть, например мобильную на Wi-Fi, или создайте комнату в программе на компьютере.';
      else if (gate?.shut)
        note = 'Комната с этим кодом осталась у прежнего хозяина. Чтобы позвать друзей, создайте новую.';
      else if (gate && !gate.open)
        note = line === own ? 'Нет связи с интернетом: друзья пока не войдут.' : 'Нет связи с интернетом: друзья войдут только из вашей сети.';
      else if (gate)
        note = way ? 'Друзья войдут по этому коду из любой сети. Друг без игры сыграет в браузере по интернет-ссылке.' : 'Друзья войдут по этому коду из любой сети.';
      else if (wan?.owner && line === home && !lan.length)
        note = 'Чтобы играть с друзьями, подключите компьютер к сети.';
      return { links, note: say(note), way, listed: line === home };
    },
    // The way through the internet is opened or closed.
    way: on => home?.send({ k: 'internet', on }),
  };
}
