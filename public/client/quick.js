// A quick match: strangers find each other at one place that all copies of the game know, and race in the room of one of them. Nobody decides for the
// others: whoever hears of a room goes there, whoever hears of none makes one, and of two rooms with a single player the one with the later code ends.
import { BOTS, MAX, tidy } from '../shared/room.js';
import { CARS, PAINTS } from '../shared/cars.js';
import { isCode } from '../shared/hub.js';
import { TRACKS } from '../shared/tracks.js';
import { PROTOCOL } from '../shared/version.js';
import { table } from './friends.js';

// ms: how long one listens before making a room, how long without any service; how long a room may take to answer and to let in; how old news of a
// room may be; how often a room is told of, and how soon again when somebody asks.
const LISTEN = 3000, DEAF = 7000, ANSWER = 7000, ENTER = 14000, FRESH = 12000, TELL = 5000, SOON = 1500, ASK = 3000;
// s: a room that starts sooner is left alone: the way in takes that long.
const LATE = 4;
// Anybody may tell of a room that does not let in. After so many the player gets a room of their own, and from there goes to no more than that many
// others before the next race. KNOWN: how many rooms are kept in mind. ms: when a room that was asked for and has not come is asked for again.
const MISSES = 3, TRIES = 5, KNOWN = 50, ROOM = 8000;

// act: { go(code), host(wait), room() }. go: the way to this room, its end is told with inside() or missed(); host: make a room that starts in so many
// seconds; room(): { code, n, left } of the own one while it waits for players, otherwise nothing. shun: codes of rooms that have cheated.
// standing: the own room is there already, see heir.js.
export function matcher(act, wait = 20, place = table, shun = new Set(), standing = false) {
  const rooms = new Map(), missed = new Set(), now = () => performance.now(), patience = LISTEN + Math.random() * 2000;
  let born = now(), stood = standing && 'away', tries = 0;
  let state = standing ? 'host' : 'look', since = born, opened = 0, asked = -Infinity, told = -Infinity, wanted = false, answered = false, target = '', over = false;
  const t = place(`QUICK MATCH ${PROTOCOL}.2`, m => {
    if (m.k === 'seek')
      wanted = true;
    if (m.k !== 'room' || !isCode(m.code) || !Number.isInteger(m.n) || m.n < 1 || !Number.isFinite(m.left))
      return;
    if (rooms.size >= KNOWN && !rooms.has(m.code))
      rooms.delete(([...rooms.values()].find(r => !fits(r)) ?? rooms.values().next().value).code);
    rooms.set(m.code, { code: m.code, n: m.n, at: now(), start: now() + Math.min(60, m.left) * 1000 });
  });
  const turn = s => {
    state = s;
    since = now();
  };
  const fits = r => r.n < MAX && !missed.has(r.code) && !shun.has(r.code) && now() - r.at < FRESH && r.start - now() > LATE * 1000;
  // The fullest room there is; equal ones in the order of their codes, so that all choose the same. Whoever has met a closed door takes any: the
  // fullest ones may be made up.
  const best = () => {
    const l = [...rooms.values()].filter(fits);
    return tries ? l[Math.floor(Math.random() * l.length)] : l.sort((a, b) => b.n - a.n || (a.code < b.code ? -1 : 1))[0];
  };
  const late = () => now() - born > wait * 1000;
  const go = r => {
    target = r.code;
    answered = stood = false;
    turn('go');
    act.go(target);
  };
  const miss = () => {
    missed.add(target);
    tries++;
    turn('look');
  };
  function look() {
    const r = tries < MISSES && !late() && best();
    if (r)
      return go(r);
    if (now() - asked > ASK) {
      asked = now();
      t.say({ k: 'seek' }, ASK);
    }
    if (late() || tries >= MISSES || (tries ? now() - since > SOON : opened ? now() - opened > patience : now() - born > DEAF)) {
      turn('host');
      act.host(Math.max(6, wait - (now() - born) / 1000));
    }
  }
  function host() {
    const own = act.room();
    if (!own) {
      if (stood)
        stood = 'away';
      if (!stood && now() - since > ROOM) {
        since = now();
        act.host(6);
      }
      return;
    }
    // After a race the room waits again, and so does the one who is alone in it.
    if (stood === 'away') {
      born = now();
      tries = 0;
    }
    stood = true;
    const r = own.n === 1 && tries < TRIES && best();
    if (r && r.code !== own.code && (r.n > 1 || r.code < own.code))
      return go(r);
    if (t.open && own.left > LATE && own.n < MAX && now() - told > (wanted ? SOON : TELL)) {
      told = now();
      wanted = false;
      t.say({ k: 'room', ...own }, SOON);
    }
  }
  const timer = setInterval(() => {
    if (t.open)
      opened ||= now();
    if (state === 'look')
      look();
    else if (state === 'host')
      host();
    else if (late() && now() - since > SOON * 2 || now() - since > (answered ? ENTER : ANSWER))
      miss();
  }, 250);
  const close = () => {
    over = true;
    clearInterval(timer);
    t.close();
  };
  return {
    close,
    // The page of the host has answered.
    found: () => answered = true,
    // The player does not want to wait: a room of their own now.
    alone() {
      turn('host');
      stood = false;
      act.host(6);
    },
    missed: () => over || state !== 'go' || miss(),
    // In the room of somebody else: that one tells of it.
    inside: close,
  };
}

// What a room of strangers says, before the page believes it: a changed copy of the game may send anything. Only known fields of a known kind pass, so
// no text of theirs but the names. Returns nothing for what makes no sense.
// me: the id of the player; hide: the stores want reports and blocking wherever words of strangers can be read, and a name is one: the apps show a
// number instead of the names of the others.
const num = v => Number.isFinite(v) ? v : 0, real = list => list.every(v => v == null || typeof v === 'boolean' || Number.isFinite(v)), WORD = /^[a-z]{1,12}$/i;
const sound = v => v == null || typeof v === 'boolean' || Number.isFinite(v) || typeof v === 'string' && WORD.test(v);
const EVENT = ['id', 'pos', 'time', 'lap', 'dmg', 'v', 'x', 'y', 'z'], STATES = ['lobby', 'race', 'results'];
export function fair(m, { me = null, hide = false } = {}) {
  const gone = / \(bot\)$/, known = id => TRACKS.some(t => t.id === id);
  const name = ({ id, name: n }) => id < 0 ? BOTS.includes(n) ? n : 'Racer' : hide && id !== me ? `Racer ${id}${gone.test(n) ? ' (bot)' : ''}` : gone.test(n) ? tidy(n.replace(gone, '')) + ' (bot)' : tidy(n);
  const all = list => Array.isArray(list) && list.length <= MAX && list.every(p => p && Number.isInteger(p.id) && CARS.some(c => c.id === p.car));
  const who = p => ({ id: p.id, name: name(p), car: p.car, paint: PAINTS.includes(p.paint) ? p.paint : PAINTS[0] });
  const { k } = m;
  if (k === 'room')
    return m.set?.quick === true && known(m.next) && all(m.members) && m.members.length && STATES.includes(m.state) && Number.isFinite(m.left) ? { k, code: isCode(m.code) ? m.code : '', host: num(m.host), keep: Number.isInteger(m.keep) ? m.keep : undefined, heir: Number.isInteger(m.heir) ? m.heir : null, state: m.state,
      set: { quick: true, track: 'random', laps: 2, mode: 'race', level: 'normal', bots: Math.max(0, Math.min(MAX, num(m.set.bots))), open: false }, next: m.next, left: Math.max(0, Math.min(60, m.left)),
      members: m.members.map(p => ({ ...who(p), ready: p.ready === true, wins: num(p.wins), ping: num(p.ping) })) } : null;
  if (k === 'start')
    return known(m.cfg?.track) && m.cfg.mode === 'race' && [1, 2, 3, 5, 7].includes(m.cfg.laps) && all(m.cfg.players) && Array.isArray(m.balls) && m.balls.length < 500 && real(m.balls)
      ? { k, cfg: { track: m.cfg.track, laps: m.cfg.laps, mode: 'race', time: num(m.cfg.time), players: m.cfg.players.map(p => ({ ...who(p), bot: p.bot === true })) }, balls: m.balls } : null;
  if (k === 'end')
    return known(m.track) && all(m.results) ? { k, mode: 'race', track: m.track, results: m.results.map(p => ({ pos: num(p.pos), id: p.id, name: name(p), bot: p.bot === true, car: p.car, time: num(p.time), best: num(p.best), score: num(p.score), wrecks: num(p.wrecks) })) } : null;
  if (k === 'snap')
    return Number.isFinite(m.t) && Array.isArray(m.pos) && real(m.pos) && Array.isArray(m.cars) && m.cars.length <= MAX && m.cars.every(c => Array.isArray(c) && c.length > 21 && Array.isArray(c[16]) && c[16].length < 9 && c.every((v, i) => i === 16 ? v.every(Number.isInteger) : Number.isFinite(v)))
      && Array.isArray(m.shots) && m.shots.length < 200 && m.shots.every(s => Array.isArray(s) && WORD.test(s[1]) && s.every((v, i) => i === 1 || v == null || Number.isFinite(v))) && real([m.late]) ? m : null;
  if (k === 'ev')
    return Array.isArray(m.ev) && m.ev.every(e => e && real(EVENT.map(f => e[f])) && Object.values(e).every(v => Array.isArray(v) ? v.every(sound) : sound(v))) ? m : null;
  return k === 'chat' ? { k, id: m.id, name: '', t: String(m.t) } : m;
}
