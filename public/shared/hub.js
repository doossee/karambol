// All rooms of one place and the talk with their players. Runs in the program on a computer and, for a room that a page keeps itself, in a thread
// of that page. The messages: see Room.
import { MAX, Room } from './room.js';

const ROOMS = 60, WAIT = 20, WAIT_LONG = 600;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ', LETTERS = 6;
// The code of a room is also its secret: whoever knows it finds the room over the internet, see client/friends.js.
export const isCode = c => typeof c === 'string' && c.length === LETTERS && [...c].every(a => ABC.includes(a));
const draw = () => {
  let c = '';
  while (c.length < LETTERS)
    c += ABC[crypto.getRandomValues(new Uint8Array(1))[0] & 31] ?? '';
  return c;
};

export class Hub {
  // own: a page keeps these rooms itself, and may take over the one of another computer.
  constructor(own = false) {
    this.rooms = new Map();
    this.own = own;
  }
  get busy() { return [...this.rooms.values()].some(r => r.members.size); }
  list() {
    return { k: 'rooms', rooms: [...this.rooms.values()].filter(r => r.set.open && r.members.size)
      .map(r => ({ code: r.code, n: r.members.size, state: r.state, track: r.set.track, host: r.members.get(r.host)?.name })) };
  }
  // A new line to a page. send(m) takes messages to it; the owner of the place may make as many rooms as they like. more: what else a page may
  // ask here, by the kind of the message.
  enter(send, owner = false, more = {}) {
    const { rooms } = this;
    let room = null, id = null, made = [], said = -Infinity, since = -Infinity, budget = 0, looks = 0;
    const err = (t, lost) => send({ k: 'err', t, lost });
    const hear = text => {
      const now = performance.now();
      if (now - since > 1000) {
        since = now;
        budget = 200;
        looks = 10;
      }
      if (--budget < 0)
        return;
      const m = JSON.parse(text);
      if (!m || typeof m !== 'object')
        return;
      if (Object.hasOwn(more, m.k))
        return more[m.k](m);
      if (m.k === 'list')
        return send(this.list());
      // Each of them goes to everybody in the room.
      if (['me', 'join', 'create'].includes(m.k) && --looks < 0)
        return;
      if (m.k === 'create' || m.k === 'join') {
        made = made.filter(c => rooms.has(c));
        const code = String(m.code).toUpperCase(), free = owner || rooms.size < ROOMS && made.length < 3;
        const r = m.k === 'join' ? rooms.get(code) : free ? new Room(owner && isCode(code) && !rooms.has(code) ? code : this.code(), { open: !!m.open, quick: !!m.quick, wait: m.wait }) : null;
        if (!r)
          return m.k === 'join' ? err('Комната не найдена. Проверьте код.', code) : err('Сервер заполнен, попробуйте позже.');
        if (r.members.size - (r === room) >= MAX)
          return err('В комнате уже 12 игроков.');
        room?.leave(id);
        id = r.join(send, m, owner);
        if (m.k === 'create')
          made.push(r.code);
        rooms.set(r.code, room = r);
        return;
      }
      if (this.own && owner && m.k === 'revive') {
        try {
          room = Room.revive(m.will, m.me, m.snap, m.gap);
        }
        catch (e) {
          console.warn('revive', e.message);
          return err('Комната закрылась.');
        }
        rooms.set(room.code, room);
        id = m.me;
        return room.seat(id, send, true);
      }
      if (this.own && m.k === 'seat') {
        const r = rooms.get(m.code);
        if (r?.seat(m.id, send, false)) {
          room = r;
          id = m.id;
        }
        return;
      }
      if (m.k === 'leave') {
        room?.leave(id);
        room = null;
        return send(this.list());
      }
      if (m.k === 'ping' && !room)
        return send({ k: 'pong', t: Number.isFinite(m.t) ? m.t : 0 });
      if (m.k === 'chat') {
        if (now - said < 600)
          return;
        said = now;
      }
      room?.handle(id, m);
    };
    // A phone drops the line while its owner sends the invitation in another app: that room waits for them, see update().
    const leave = () => {
      room?.leave(id);
      if (room)
        room.lost = true;
      room = null;
    };
    return { hear, leave, get playing() { return !!room; } };
  }
  code() {
    let c;
    do
      c = draw();
    while (this.rooms.has(c));
    return c;
  }
  update(dt) {
    for (const [c, r] of this.rooms) {
      if (!r.members.size) {
        if ((r.empty += dt) > (r.lost && this.rooms.size < ROOMS / 2 ? WAIT_LONG : WAIT))
          this.rooms.delete(c);
        continue;
      }
      r.empty = 0;
      r.lost = false;
      try {
        r.update(dt);
      }
      catch (e) {
        console.error('room', c, e);
        r.toLobby();
      }
    }
  }
}
