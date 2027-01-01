// A meeting place of one's own for tests: it speaks both as a tracker of WebTorrent and as a relay of Nostr. drop(n) cuts all lines but the first n, deaf(n) leaves the
// first n open and dead. keeps: the relay keeps what was said and tells it to whoever comes later. count: how many there have been.
import { WebSocketServer } from 'ws'; import { once } from 'node:events';
export async function places(keeps = false) {
  const old = [];
  const s = new WebSocketServer({ port: 0, host: '127.0.0.1' }), seen = []; let count = 0; await once(s, 'listening');
  const tell = (w, o) => w.readyState === 1 && !w.deaf && w.send(JSON.stringify(o)), others = (w, k) => [...s.clients].filter(o => o !== w && o.swarm === k);
  s.on('connection', w => { count++; w.subs = new Map(); w.on('message', d => {
    if (w.deaf) return;
    const m = JSON.parse(d); seen.push(m);
    if (m[0] === 'REQ') { w.subs.set(m[1], m[2]); for (const e of old) if (m[2]['#x'].includes(e.tags[0][1])) tell(w, ['EVENT', m[1], e]); tell(w, ['EOSE', m[1]]); }
    else if (m[0] === 'EVENT') { if (keeps) old.push(m[1]); tell(w, ['OK', m[1].id, true, '']); for (const o of s.clients) for (const [id, f] of o.subs) if (f['#x'].includes(m[1].tags[0][1]) && f.kinds.includes(m[1].kind)) tell(o, ['EVENT', id, m[1]]); }
    else if (m.action === 'announce') {
      w.swarm = m.info_hash; w.peer = m.peer_id; const all = others(w, w.swarm).sort(() => Math.random() - .5); tell(w, { action: 'announce', interval: 120, info_hash: w.swarm, complete: 0, incomplete: all.length + 1 });
      m.offers.slice(0, all.length).forEach((o, i) => tell(all[i], { action: 'announce', offer: o.offer, offer_id: o.offer_id, peer_id: w.peer, info_hash: w.swarm }));
    }
  }); });
  const { port } = s.address();
  return { port, seen, get count() { return count; }, deaf: n => [...s.clients].slice(0, n).forEach(w => w.deaf = true), list: [`track ws://127.0.0.1:${port}/a`, `nostr ws://127.0.0.1:${port}/b`], drop: (n = 0) => [...s.clients].slice(n).forEach(w => w.terminate()), close: () => { s.clients.forEach(w => w.terminate()); s.close(); } };
}
