// When the computer that keeps a room is gone, the room goes on at the heir's page, see will() in shared/room.js. While all is well every player holds
// a direct line to the heir beside the one to the room; the words that bring it about go through the room. So nobody has to look for anybody when it
// matters. This module holds those lines and decides when it is time; online.js then changes over.
import { direct } from './direct.js';
import { listener, speak } from './friends.js';

// ms: how long the room may be silent before its players agree that it is gone; how long a call counts; how long they wait for each other, and
// one who knows nobody else for the room to answer after all; when a line that did not come about is tried again, and how often; how soon a player may
// begin another one; how long words of the heir wait here while the room is still heard, and how many.
const SILENT = 3500, CALL = 500, FRESH = 1600, WAIT = 7000, GRACE = 2500, AGAIN = 5000, TRIES = 8, ANEW = 3000, EARLY = 3000, MANY = 300;
// What a player tells the heir: the room is silent for me too; the room has just named another heir, so it lives.
const CALLING = '{"k":"call"}', LIVES = '{"k":"lives"}';

// act: { send(m) to the room; take(t): this page keeps the room from now on, t: { me, will, snap, gap, sure, lines: [{ id, direct, hear, gone }] }
// with hear(d) and gone() of each line to be set; follow(line, hook): the room goes on at the other end of this line, { send(m), close() }, and
// hook({ message(m), state(s), close(why) }) has to be called at once; fail(): nobody goes on with it }.
export function heir(act) {
  let me = null, next = null, will = null, snap = null, at = 0, line = null, tries = 0, timer = 0;
  // since: when the room was last heard, 0 while it is; ended: its line is gone, and when; sure: it has said itself that it goes.
  let since = 0, ended = 0, mute = false, sure = false, called = 0, told = false, members = [];
  // Players who have told the heir that the room lives.
  const against = new Set();
  const guests = new Map(), now = () => performance.now();

  // renamed: the room has named another heir. The one before may have lost only its own line, and would take the room over.
  const drop = renamed => {
    clearTimeout(timer);
    const q = line, others = [...guests.values()];
    line = null;
    guests.clear();
    tries = 0;
    against.clear();
    for (const g of others)
      g.direct.close();
    if (renamed && q?.open) {
      q.direct.safe(LIVES);
      // The word has to leave before the line ends.
      setTimeout(() => q.direct.close(), 300);
    }
    else
      q?.direct.close();
  };
  const clear = () => {
    drop();
    next = will = snap = null;
    since = ended = called = 0;
    mute = sure = false;
  };
  const missed = () => sure || !!ended || !!since;
  // The line of a player to the heir.
  function call() {
    const to = next, q = line = { a: Math.random().toString(36).slice(2, 10), open: false, direct: null, early: [], timer: 0 };
    const taken = { send: m => speak(q.direct, m), close: () => q.direct.close() };
    const hear = listener(m => {
      // The first word of the room over this line: it goes on there.
      if (!q.on) {
        if (line !== q)
          return;
        clearTimeout(q.timer);
        q.on = { message() { }, close() { }, state() { } };
        line = null;
        clear();
        told = false;
        act.follow(taken, on => q.on = on);
      }
      q.on.message(m);
    }, () => q.direct.close('bye'));
    // While the room is heard nobody else speaks for it. The word of the heir may only be faster than the last one of the room.
    q.flush = () => {
      if (q.early.length && missed())
        q.early.splice(0).forEach(hear);
    };
    q.direct = direct(true, {
      signal: s => !q.on && act.send({ k: 'sig', to, s: { a: q.a, ...s } }),
      open: () => q.open = true,
      message(d) {
        if (q.on || missed())
          return q.flush(), hear(d);
        q.timer ||= setTimeout(() => q.on || q.direct.close(), EARLY);
        q.early.length < MANY && q.early.push(d);
      },
      state: s => q.on?.state(s),
      close(why) {
        if (q.on)
          return q.on.close(why);
        if (line !== q)
          return;
        line = null;
        if (++tries < TRIES && !ended)
          timer = setTimeout(call, AGAIN);
      },
    });
  }
  // The line of another player to this page, the heir.
  function guest(id, a) {
    guests.get(id)?.direct.close();
    const q = { id, a, at: now(), open: false, called: -Infinity, direct: null, hear: null };
    q.direct = direct(false, {
      signal: s => !q.hear && act.send({ k: 'sig', to: id, s: { a, ...s } }),
      open: () => q.open = true,
      message: d => q.hear ? q.hear(d) : d === CALLING ? q.called = now() : d === LIVES && against.add(id),
      close() {
        if (guests.get(id) === q)
          guests.delete(id);
        q.gone?.();
      },
    });
    guests.set(id, q);
  }
  function take() {
    const lines = [...guests.values()].filter(q => q.open), t = { me, will, snap, gap: (now() - at) / 1000, sure: sure || !mute || lines.some(q => now() - q.called < FRESH), lines };
    guests.forEach(q => q.open || q.direct.close());
    guests.clear();
    clear();
    act.take(t);
  }
  const clock = setInterval(() => {
    if (!since && !ended)
      return;
    const t = now(), late = t - (since || ended) > SILENT;
    if (next === me && will) {
      // Those who are heard, and those of them who miss the room too. All of them have to agree; after a long wait the most.
      const some = [...guests.values()].filter(q => q.open && !q.direct.quiet), miss = some.filter(q => t - q.called < FRESH).length, no = against.size;
      if (sure || !no && miss === some.length && (some.length ? ended || late : ended && (!mute || t - ended > GRACE))
        || ended && t - ended > WAIT && miss && miss >= no && miss * 2 >= some.length)
        return take();
      if (ended && no > miss)
        ended = -WAIT;
    }
    else if (line?.open && (ended || late) && t - called > CALL) {
      called = t;
      line.direct.safe(CALLING);
    }
    line?.flush();
    if (ended && (t - ended > WAIT || next !== me && !line)) {
      clear();
      act.fail();
    }
  }, 100);

  return {
    // What the room says, for this module. True when it was for nobody else.
    hear(m) {
      if (m.k === 'joined') {
        me = m.id;
        told = false;
      }
      if (m.k === 'room')
        members = m.members.map(p => p.id);
      if (m.k === 'start')
        snap = null;
      if (m.k === 'snap') {
        snap = m;
        at = now();
      }
      if (m.k === 'room' && !ended && (m.heir ?? null) !== next) {
        drop(true);
        will = null;
        next = m.heir ?? null;
        if (next !== null && next !== me)
          call();
      }
      if (m.k === 'sig' && m.s && typeof m.s === 'object' && typeof m.s.a === 'string') {
        if (next !== me)
          m.from === next && line?.a === m.s.a && line.direct.receive(m.s);
        else {
          const q = guests.get(m.from);
          if (q?.a !== m.s.a && m.s.d && members.includes(m.from) && !(now() - q?.at < ANEW))
            guest(m.from, m.s.a);
          guests.get(m.from)?.a === m.s.a && guests.get(m.from).direct.receive(m.s);
        }
      }
      if (m.k === 'will') {
        will = m;
        if (m.state !== 'race' || !snap)
          at = now();
        if (m.now) {
          next = me;
          this.ended(false, true);
        }
      }
      if (m.k === 'moved') {
        told = true;
        this.ended(false, true);
      }
      return ['sig', 'will', 'moved'].includes(m.k);
    },
    // Somebody may go on with the room when its computer is gone.
    get ready() { return next !== null && (next === me ? !!will : !!line?.open); },
    get lines() { return [...guests.values()].filter(q => q.open).length; },
    get waiting() { return !!ended; },
    // The room has said that it goes on at another player's.
    get told() { return told; },
    quiet(yes) {
      since = yes ? since || now() : 0;
    },
    // The line to the room has ended. silent: nothing was heard on it, the room may be there all the same.
    ended(silent, told = false) {
      ended ||= now();
      mute = silent;
      sure ||= told;
    },
    clear,
    close() {
      clear();
      clearInterval(clock);
    },
  };
}
