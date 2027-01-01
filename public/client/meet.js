// Small messages between all who know a place, over several free public services at once: trackers that introduce the pages of WebTorrent to each
// other, and relays of Nostr, which pass short-lived notes on. They see every byte, so whoever speaks here seals it first (friends.js). Delivery is not
// promised: an offer is repeated until its answer comes.
import { hex } from './seal.js';

export const SERVICES = ['track wss://tracker.webtorrent.dev', 'track wss://tracker.openwebtorrent.com', 'nostr wss://relay.snort.social', 'nostr wss://offchain.pub'];
// ms: a sign of life, how long a word is kept for a service that is not there yet, how long a service may take to answer at first and later on when
// it is asked whether it is still there.
const PING = 40000, KEEP = 60000, SLOW = 15000, ALIVE = 2000;
const NOTE = 21473, PLAYERS = 11, FRAME = 15000;
const utf = new TextEncoder(), rand = n => crypto.getRandomValues(new Uint8Array(n)), unhex = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
const sha = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));

// The signature that Nostr asks of every note (BIP-340 on the curve secp256k1). It protects nothing here, and the key is a new one for each meeting.
const P = 2n ** 256n - 2n ** 32n - 977n, N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n];
const mod = (a, m = P) => (a % m + m) % m, big = b => BigInt('0x' + hex(b)), h64 = n => n.toString(16).padStart(64, '0');
function inverse(a) {
  let [r, s, x, y] = [mod(a), P, 1n, 0n];
  while (r > 1n) {
    const q = s / r;
    [s, r, y, x] = [r, s - q * r, x, y - q * x];
  }
  return mod(x);
}
function add(a, b) {
  if (!a || !b)
    return a || b;
  if (a[0] === b[0] && a[1] !== b[1])
    return null;
  const l = a[0] === b[0] ? mod(3n * a[0] * a[0] * inverse(2n * a[1])) : mod((b[1] - a[1]) * inverse(b[0] - a[0])), x = mod(l * l - a[0] - b[0]);
  return [x, mod(l * (a[0] - x) - a[1])];
}
function times(k) {
  let r = null;
  for (let q = G; k; k >>= 1n, q = add(q, q))
    if (k & 1n)
      r = add(r, q);
  return r;
}
export function newKey() {
  const d = mod(big(rand(32)), N - 1n) + 1n, p = times(d);
  return { d: p[1] & 1n ? N - d : d, x: h64(p[0]) };
}
export async function note(key, tags, content) {
  const e = { pubkey: key.x, created_at: Math.floor(Date.now() / 1000), kind: NOTE, tags, content };
  e.id = hex(await sha(utf.encode(JSON.stringify([0, e.pubkey, e.created_at, NOTE, tags, content]))));
  const t = hex(await sha(utf.encode('BIP0340/challenge'))), r = newKey();
  e.sig = r.x + h64(mod(r.d + big(await sha(unhex(t + t + r.x + key.x + e.id))) * key.d, N));
  return e;
}

// How each kind of service is spoken to: open() at the start, ping() that is always answered, send(m), read(answer) gives the words in it and calls
// up() as soon as the service has taken the page in.
const KINDS = {
  nostr: ({ place, key, tx, up, now = false }) => ({
    open: () => tx(['REQ', 'm', { kinds: [NOTE], '#x': [place] }]),
    ping: () => tx(['REQ', 'p', { kinds: [NOTE], '#x': ['0'], limit: 1 }]),
    send: async m => tx(['EVENT', await (m.note ??= note(key, [['x', place]], m.text))]),
    read(j) {
      if (j[0] === 'EOSE' && j[1] === 'm') {
        now = true;
        up();
      }
      // What comes before that is from earlier: some relays keep the notes for hours, and the rooms in them are long gone.
      return j[0] === 'EVENT' && now ? [j[2].content] : [];
    },
  }),
  track({ place, tx, up }) {
    const me = { action: 'announce', info_hash: place.slice(0, 20), peer_id: hex(rand(10)), uploaded: 0, downloaded: 0, left: 1 }, met = new Set();
    let others = 1;
    const announce = (offers, more) => tx({ ...me, numwant: offers.length, offers, ...more });
    return {
      open: () => announce([], { event: 'started' }),
      ping: () => announce([]),
      // Each offer goes to one other page: a copy for everybody, and two more since the count may be old. One of the trackers hangs up on a frame
      // over 16 KB.
      send(m) {
        const fit = Math.min(10, Math.max(1, Math.floor(FRAME / (m.text.length + 200))));
        for (let n = Math.min(PLAYERS, Math.max(others, met.size) + 2); n > 0; n -= fit)
          announce(Array.from({ length: Math.min(n, fit) }, () => ({ offer_id: hex(rand(10)), offer: { type: 'offer', sdp: m.text } })));
      },
      read(j) {
        if (j.offer) {
          met.add(j.peer_id);
          return [j.offer.sdp];
        }
        if ('incomplete' in j) {
          others = j.incomplete + (j.complete || 0) - 1;
          up();
        }
        return [];
      },
    };
  },
};

// One service: it is dialled again and again until close().
function reach([kind, url], given, recent, take) {
  let sent = null, ws = null, state = 'new', tries = 0, timer = 0, beat = 0, heard = true, since = 0, talk = null, closed = false, doubted = null;
  const drop = () => {
    clearInterval(beat);
    clearTimeout(timer);
    if (ws)
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    try {
      ws?.close();
    }
    catch { }
    ws = null;
  };
  const again = () => {
    drop();
    // A service that takes the page in and throws it out at once is not asked every second.
    if (state === 'open' && Date.now() - since > KEEP)
      tries = 0;
    state = 'new';
    if (!closed)
      timer = setTimeout(dial, Math.min(30000, 1000 * 2 ** tries++) * (.7 + Math.random() * .6));
  };
  const send = m => {
    if (state !== 'open' || sent.has(m))
      return;
    sent.add(m);
    talk.send(m);
  };
  function dial() {
    drop();
    sent = new WeakSet();
    timer = setTimeout(again, SLOW);
    try {
      ws = new WebSocket(url);
    }
    catch {
      return again();
    }
    const tx = o => ws?.readyState === 1 && ws.send(JSON.stringify(o));
    talk = KINDS[kind]({ ...given, tx, up() {
      if (state === 'open')
        return;
      clearTimeout(timer);
      state = 'open';
      since = Date.now();
      recent.filter(m => Date.now() - m.at < m.keep).forEach(send);
    } });
    ws.onopen = () => {
      talk.open();
      heard = true;
      beat = setInterval(() => {
        if (!heard)
          return again();
        heard = false;
        talk.ping();
      }, PING);
    };
    ws.onmessage = ({ data }) => {
      heard = true;
      let j = null;
      try {
        j = JSON.parse(data);
      }
      catch { }
      if (j && typeof j === 'object')
        talk.read(j).forEach(take);
    };
    ws.onclose = ws.onerror = again;
  }
  dial();
  return {
    url, send,
    get state() { return state; },
    // After a sleep of the page or in another network the line may be dead without knowing it.
    wake() {
      tries = 0;
      if (state !== 'open')
        return dial();
      if (doubted === ws)
        return;
      const asked = doubted = ws;
      heard = false;
      talk.ping();
      setTimeout(() => {
        doubted = null;
        if (closed || heard || ws !== asked)
          return;
        state = 'new';
        dial();
      }, ALIVE);
    },
    close() {
      closed = true;
      drop();
    },
  };
}

// place: any word; hear(bytes) gets what the others say there, once, whichever service was the first to bring it. Two words are the same when their
// first 12 bytes are: in a sealed one those are random, and whoever repeats it with others there has broken the seal.
export function meet(place, hear, services = SERVICES) {
  const seen = new Set(), recent = [], mark = text => text.slice(0, 16);
  let links = [], closed = false;
  const take = text => {
    if (closed || typeof text !== 'string' || !/^[A-Za-z0-9+/]{16,}=*$/.test(text) || seen.has(mark(text)))
      return;
    seen.add(mark(text));
    try {
      hear(Uint8Array.from(atob(text), c => c.charCodeAt(0)));
    }
    catch (e) {
      console.warn('meet', e.message);
    }
  };
  sha(utf.encode(place)).then(b => {
    if (!closed)
      links = services.map(s => s.split(' ')).filter(([kind]) => KINDS[kind]).map(s => reach(s, { place: hex(b), key: newKey() }, recent, take));
  });
  return {
    // keep, ms: how long the word is worth telling to a service that comes later.
    say(bytes, keep = KEEP) {
      const m = { at: Date.now(), keep, text: btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')) };
      seen.add(mark(m.text));
      while (recent.length && m.at - recent[0].at > KEEP)
        recent.shift();
      recent.push(m);
      links.forEach(l => l.send(m));
    },
    wake: () => links.forEach(l => l.wake()),
    close() {
      closed = true;
      links.forEach(l => l.close());
    },
    get open() { return !closed && links.some(l => l.state === 'open'); },
    get links() { return links.map(l => [l.url, l.state]); },
  };
}
