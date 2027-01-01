// Rooms over the internet without a server: the pages of the players talk directly, see direct.js. They find each other by the code of the room at
// public meeting places, see meet.js, where everything they say is sealed with a key made from that code. The page beside the rooms, which run in
// the program on its computer or in the page itself (keeper.js), opens a door for friends; each of them gets a line of their own to the rooms.
import { PROTOCOL, VERSION } from '../shared/version.js';
import { frame, read } from '../shared/wire.js';
import { direct } from './direct.js';
import { meet } from './meet.js';
import { hex, secret } from './seal.js';
import { web } from './web.js';

// The page of a computer that is opened by its address in the network has no secrets, says the browser.
export const FAR = !!globalThis.RTCPeerConnection && !!globalThis.crypto?.subtle;

// The place where the players of a room meet: hear(m) gets what the others say.
export function table(code, hear) {
  let place = null, over = false, hidden = 0;
  const ready = secret(code).then(s => {
    if (!over)
      place = meet(s.place, b => s.open(b).then(m => m && !over && hear(m)), web.meet);
    return s;
  });
  // A phone cuts the lines of an app that is not in front, and nobody tells the page.
  const seen = () => {
    if (document.hidden)
      hidden = Date.now();
    else if (Date.now() - hidden > 5000)
      place?.wake();
  };
  document.addEventListener('visibilitychange', seen);
  return {
    say: (m, keep) => ready.then(s => s.seal(m)).then(b => place?.say(b, keep)),
    get open() { return !!place?.open; },
    // A line has fallen silent: maybe the network is another one now, and the lines to the place are dead as well.
    wake: s => s === 'quiet' && place?.wake(),
    close() {
      over = true;
      document.removeEventListener('visibilitychange', seen);
      place?.close();
    },
  };
}

// The way of the messages over a direct line. Pictures of the race go in the fast lane: each says to which race it belongs, because one of the last
// race may come after the start of the next.
const starts = f => f.startsWith('{"k":"start"');
export const BYE = '{"k":"bye"}';
// SIGNAL: a word for the line to another player takes more, see heir.js.
const FRIENDS = 11, COMING = 6, LONGEST = 4096, SIGNAL = 16000;
// ms: a line that is open and does not ask for the room holds a place that others want.
const JOIN = 8000;
// The word of a door whose room is at another computer by now: look for it there.
const AWAY = '{"k":"away"}';
// ms: so long an unsure door waits for a word of the other one; so long it stays shut before it asks again; a step of its clock that took longer means
// that the page has slept. ASKS: how many times it asks; DOUBT: how long after that its new friends may still be sent to the other one.
const SURE = 4000, SHUT = 30000, SLEPT = 3000, ASKS = 12, DOUBT = 20000;
// A friend comes for this one room. The program has others, of the people in the house: a friend neither sees nor enters them.
const HOUSE = /^\{"k":"(rooms|net)"/, INSIDE = ['list', 'create', 'revive', 'seat', 'hand'];
function fits(text, code) {
  try {
    const m = JSON.parse(text);
    return !!m && !INSIDE.includes(m.k) && (m.k !== 'join' || String(m.code).toUpperCase() === code);
  }
  catch {
    return false;
  }
}

// The side of the room: what it says goes over the line, and the words of the guest to the room. dial: see door(). Returns { hear(d), close() }.
export function carry(line, dial, code) {
  let race = 0;
  const talk = dial({
    message(d) {
      if (typeof d === 'string' && HOUSE.test(d))
        return;
      if (typeof d !== 'string') {
        const b = new Uint8Array(d.length + 1);
        b[0] = race;
        b.set(d, 1);
        return line.fast(b);
      }
      if (starts(d))
        race = race + 1 & 255;
      d.startsWith('{"k":"pong"') ? line.fast(d) : line.safe(d);
    },
    close: () => line.close(),
  });
  return {
    hear: d => typeof d === 'string' && d.length <= (d.startsWith('{"k":"sig"') ? SIGNAL : LONGEST) && fits(d, code) && talk.send(d),
    say: m => talk.send(JSON.stringify(m)),
    close: () => talk.close(),
  };
}
// The side of the guest: hear(d) takes what comes over the line and hands it on as messages.
export function listener(message, bye) {
  let race = 0, at = -Infinity;
  return d => {
    if (typeof d !== 'string') {
      const b = new Uint8Array(d), m = b[0] === race && read(b.subarray(1));
      if (!m || m.t < at)
        return;
      at = m.t;
      return message(m);
    }
    if (d === BYE)
      return bye();
    if (starts(d)) {
      race = race + 1 & 255;
      at = -Infinity;
    }
    message(read(d));
  };
}
export const speak = (line, m) => {
  const f = frame(m);
  m.k === 'ping' || m.k === 'st' && !m.ram ? line.fast(f) : line.safe(f);
};

// What the guest says: { me, id, p: PROTOCOL } with s, a signal of direct.js, or with no when they find no direct way; id is a new one for each
// attempt. The host answers { to: id, s }, { to: id, no: VERSION } to another version of the game, { to: id, full } or { to: me, way }, the address of
// a way around. turn goes along with
// each answer: how often the room has moved to another computer.

// The door of a room for friends from anywhere. dial(on) makes a line to the rooms: { send(text), close() }, with on: { message(frame), close() }.
// changed() is called when somebody comes, goes or cannot come, and when the door has opened.
// The room may have moved here while its old computer was only out of reach, and that one has a door with the same code. Who knocks goes where the room
// has moved to: the older door is silent from then on, unless friends are inside. unsure: maybe the room is at the other computer; if that one
// answers, this door stays shut. turn null: a room for strangers, whose code is no secret; no other door is believed there.
export function door(code, dial, changed, turn = 0, unsure = false) {
  const friends = new Map(), stuck = new Map();
  let leaving = false, way = null, told = '', shut = 0, asks = unsure ? ASKS : 0, asked = unsure ? 0 : Infinity, until = 0, born = 0, ticked = Date.now(), had = 0;
  const t = table(code, m => turn !== null && other(m) || typeof m.id === 'string' && typeof m.me === 'string' && hear(m));
  const answer = (id, more) => t.say({ to: id, ...turn && { turn }, ...more });
  // The room with this code is at another computer. Who has come in here since this one is in doubt goes there; friends from before stay together.
  function bar() {
    if (before())
      return;
    shut = Date.now();
    for (const [id, f] of [...friends]) {
      friends.delete(id);
      f.talk?.close();
      f.talk = null;
      f.line.safe(AWAY);
      setTimeout(f.line.close, 500);
      answer(id, { away: true });
    }
  }
  const before = () => [...friends.values()].filter(f => f.talk && f.opened < asked).length;
  const ask = () => {
    asks = ASKS;
    asked = Math.min(asked, Date.now());
    until = Date.now() + DOUBT;
  };
  // The words of another door of this room. True when there was nothing else in them.
  function other(m) {
    if (Number.isInteger(m.alive)) {
      if (m.alive !== turn && !shut && !unsure)
        t.say({ here: turn });
      return true;
    }
    if (Number.isInteger(m.here)) {
      if (m.here !== turn && (unsure || m.here > turn))
        bar();
      return true;
    }
    if (m.to && Number.isInteger(m.turn) && m.turn > turn)
      bar();
    return false;
  }
  const inside = () => [...friends.values()].filter(f => f.talk).length;
  function come(id, me) {
    const f = { opened: 0, joined: false, talk: null, asked: 0, last: null, line: null };
    friends.set(id, f);
    f.line = direct(false, {
      signal(s) {
        if (s.d)
          f.last = s;
        answer(id, { s });
      },
      open() {
        if (shut)
          return f.line.close();
        stuck.delete(me);
        f.opened = Date.now();
        f.talk = carry(f.line, dial, code);
      },
      message(d) {
        f.joined ||= typeof d === 'string' && d.startsWith('{"k":"join"');
        f.talk?.hear(d);
      },
      state: t.wake,
      close() {
        friends.delete(id);
        f.talk?.close();
        if (leaving && !inside())
          close();
      },
    });
    return f;
  }
  function hear({ me, id, p, s, no }) {
    if (shut || unsure)
      return;
    if (p !== PROTOCOL)
      return answer(id, { no: VERSION });
    if (no) {
      stuck.set(me, Date.now());
      return way && answer(me, { way });
    }
    if (typeof s !== 'object' || !s)
      return;
    let f = friends.get(id);
    // A later offer repairs a line that has ended here: its owner comes in anew. After the player has left the room only its lines are repaired.
    if (!f && (leaving || s.n > 1))
      return;
    if (!f && inside() >= FRIENDS)
      return answer(id, { full: true });
    if (!f && friends.size - inside() >= COMING)
      return;
    f ??= come(id, me);
    // The same offer again: the answer to it was lost.
    if (s.d && s.n === f.asked)
      return f.last && answer(id, { s: f.last });
    if (s.d)
      f.asked = s.n;
    f.line.receive(s);
  }
  const timer = setInterval(() => {
    // Whoever cannot come says so again and again, until they give up.
    for (const [id, at] of stuck)
      if (Date.now() - at > 20000)
        stuck.delete(id);
    for (const f of friends.values())
      if (f.opened && !f.joined && Date.now() - f.opened > JOIN)
        f.line.close();
    const now = Date.now();
    // After a sleep, and when the last friend has gone, the room may be somewhere else by now.
    if (turn !== null && (now - ticked > SLEPT || had && !before()))
      ask();
    else if (now > until && !unsure)
      asked = Infinity;
    ticked = now;
    had = before();
    if (shut && now - shut > SHUT) {
      shut = 0;
      ask();
    }
    if (t.open) {
      born ||= now;
      if (now - born > SURE)
        unsure = false;
      if (asks > 0 && !shut) {
        asks--;
        t.say({ alive: turn });
      }
    }
    if (told !== (told = [t.open, inside(), stuck.size, !!shut].join()))
      changed();
  }, 500);
  // over: the room is no more, its friends need not look for it again.
  function close(over) {
    clearInterval(timer);
    t.close();
    for (const { line } of friends.values())
      if (over) {
        line.safe(BYE);
        // The word has to leave before the line ends.
        setTimeout(line.close, 500);
      }
      else
        line.close();
  }
  return {
    close,
    // Friends find the room now; how many of them are inside, and how many have found no way for a direct line.
    get open() { return t.open; },
    get friends() { return inside(); },
    // The room with this code is at its old computer: nobody finds this one.
    get shut() { return !!shut; },
    get stuck() { return stuck.size; },
    // Another way for those: the address of the program on this computer, see tunnel.js.
    way(url) {
      way = url;
      for (const me of url ? stuck.keys() : [])
        answer(me, { way });
    },
    // The player has left the room: the door stays for the friends who are inside.
    leave() {
      leaving = true;
      if (!inside())
        close();
    },
  };
}

// ms: how long nobody may answer before the player is told, when the search ends, how often the last word is repeated, when the direct way is tried
// again: the player may have changed the network.
const PATIENCE = 12000, GIVE_UP = 120000, REPEAT = 3000, RETRY = 10000, WAY = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/;
// To the room of a friend. on: { open(), message(m), state(s), way(url), close(why) }.
// state: 'offline' and 'silent' nobody has answered yet, 'found' the friend's page has, 'stuck' no direct line comes about, 'quiet' and 'open' once
// it stood.
// way: the friend has opened another way, an address, and this one ends. why: 'silent' nobody has answered at all, 'stuck', 'lost' the line has ended, 'mute' it went silent, 'bye'
// the room was closed, 'full', or the version of the friend's game when it is another one.
export function visit(code, on) {
  const born = performance.now(), some = () => hex(crypto.getRandomValues(new Uint8Array(8))), me = some();
  let id = '', line = null, last = null, state = 'new', over = false, n = 0;
  const say = m => t.say({ me, id, p: PROTOCOL, ...m });
  const tell = s => {
    if (state !== s && !over)
      on.state(state = s);
  };
  const t = table(code, m => {
    if (m.to !== id && m.to !== me || over)
      return;
    if (m.away)
      return end('away');
    if (m.no || m.full)
      return end(m.full ? 'full' : String(m.no));
    if (WAY.test(m.way)) {
      end();
      return on.way(m.way);
    }
    if (typeof m.s !== 'object' || !m.s)
      return;
    if (m.s.d) {
      last = null;
      if (['new', 'offline', 'silent'].includes(state))
        tell('found');
    }
    line.receive(m.s);
  });
  const timer = setInterval(() => {
    const now = performance.now();
    if (line.open)
      return;
    if (now - born > GIVE_UP)
      return end(state === 'stuck' ? state : 'silent');
    if (['new', 'offline', 'silent'].includes(state) && now - born > PATIENCE)
      tell(t.open ? 'silent' : 'offline');
    // After a while less often: the services are free ones.
    if (n++ > 5 && n % 2)
      return;
    if (state === 'stuck')
      say({ no: true });
    if (last)
      say({ s: last });
  }, REPEAT);
  function end(why) {
    if (over)
      return;
    over = true;
    clearInterval(timer);
    t.close();
    line.close();
    if (why)
      on.close(why);
  }
  const hear = listener(m => m?.k === 'away' ? end('away') : on.message(m), () => end('bye'));
  (function call() {
    if (over)
      return;
    id = some();
    line = direct(true, {
      signal(s) {
        if (s.d)
          last = s;
        say({ s });
      },
      open() {
        state = 'open';
        on.open();
      },
      message: hear,
      state(s) {
        t.wake(s);
        tell(s);
      },
      close(why) {
        if (over || why !== 'silent')
          return end(why);
        last = null;
        if (state !== 'found' && state !== 'stuck')
          return call();
        tell('stuck');
        say({ no: true });
        setTimeout(call, RETRY);
      },
    });
  })();
  return {
    close: () => end(),
    send: m => speak(line, m),
    break: () => line.close('mute'),
  };
}
