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
const starts = f => f.startsWith('{"k":"start"'), BYE = '{"k":"bye"}';
const FRIENDS = 11, COMING = 6, LONGEST = 4096;
// ms: a line that is open and does not ask for the room holds a place that others want.
const JOIN = 8000;
// A friend comes for this one room. The program has others, of the people in the house: a friend neither sees nor enters them.
const HOUSE = /^\{"k":"(rooms|net)"/;
function fits(text, code) {
  try {
    const m = JSON.parse(text);
    return !!m && m.k !== 'list' && m.k !== 'create' && (m.k !== 'join' || String(m.code).toUpperCase() === code);
  }
  catch {
    return false;
  }
}

// What the guest says: { me, id, p: PROTOCOL } with s, a signal of direct.js, or with no when they find no direct way; id is a new one for each
// attempt. The host answers { to: id, s }, { to: id, no: VERSION } to another version of the game, { to: id, full } or { to: me, way }, the address of
// a way around.

// The door of a room for friends from anywhere. dial(on) makes a line to the rooms: { send(text), close() }, with on: { message(frame), close() }.
// changed() is called when somebody comes, goes or cannot come, and when the door has opened.
export function door(code, dial, changed) {
  const friends = new Map(), stuck = new Map();
  let leaving = false, way = null, told = '';
  const t = table(code, m => typeof m.id === 'string' && typeof m.me === 'string' && hear(m));
  const answer = (id, more) => t.say({ to: id, ...more });
  const inside = () => [...friends.values()].filter(f => f.talk).length;
  function come(id, me) {
    const f = { opened: 0, joined: false, talk: null, race: 0, asked: 0, last: null, line: null };
    friends.set(id, f);
    f.line = direct(false, {
      signal(s) {
        if (s.d)
          f.last = s;
        answer(id, { s });
      },
      open() {
        stuck.delete(me);
        f.opened = Date.now();
        f.talk = dial({
          message(d) {
            if (typeof d === 'string' && HOUSE.test(d))
              return;
            if (typeof d !== 'string') {
              const b = new Uint8Array(d.length + 1);
              b[0] = f.race;
              b.set(d, 1);
              return f.line.fast(b);
            }
            if (starts(d))
              f.race = f.race + 1 & 255;
            d.startsWith('{"k":"pong"') ? f.line.fast(d) : f.line.safe(d);
          },
          close: () => f.line.close(),
        });
      },
      message(d) {
        if (typeof d !== 'string' || d.length > LONGEST || !fits(d, code))
          return;
        f.joined ||= d.startsWith('{"k":"join"');
        f.talk?.send(d);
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
    if (told !== (told = [t.open, inside(), stuck.size].join()))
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
// way: the friend has opened another way, an address, and this one ends. why: 'silent' nobody has answered at all, 'stuck', 'lost' the line broke, 'bye'
// the room was closed, 'full', or the version of the friend's game when it is another one.
export function visit(code, on) {
  const born = performance.now(), some = () => hex(crypto.getRandomValues(new Uint8Array(8))), me = some();
  let id = '', line = null, last = null, race = 0, at = -Infinity, state = 'new', over = false, n = 0;
  const say = m => t.say({ me, id, p: PROTOCOL, ...m });
  const tell = s => {
    if (state !== s && !over)
      on.state(state = s);
  };
  const t = table(code, m => {
    if (m.to !== id && m.to !== me || over)
      return;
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
      message(d) {
        if (typeof d !== 'string') {
          const b = new Uint8Array(d), m = b[0] === race && read(b.subarray(1));
          if (!m || m.t < at)
            return;
          at = m.t;
          return on.message(m);
        }
        if (d === BYE)
          return end('bye');
        if (starts(d)) {
          race = race + 1 & 255;
          at = -Infinity;
        }
        on.message(read(d));
      },
      state(s) {
        t.wake(s);
        tell(s);
      },
      close(why) {
        if (over || why !== 'silent')
          return end('lost');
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
    send(m) {
      const f = frame(m);
      m.k === 'ping' || m.k === 'st' && !m.ram ? line.fast(f) : line.safe(f);
    },
  };
}
