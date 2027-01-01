// A direct line between the pages of two players (WebRTC), with two lanes: `safe` brings everything and in order, `fast` loses what comes late.
// The guest makes the offer, the host answers it; signal() carries their words to the other side in some other way, and receive() takes them.
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
// ms. A beat goes over the line twice a second; without a byte for QUIET the way is looked for anew, no more often than each AGAIN.
const BEAT = 500, QUIET = 2500, AGAIN = 5000, DEAD = 15000, OPEN = 15000, GATHER = 1000;
// Bytes that wait in the fast lane before a picture is left out: on a slow uplink the queue would make every picture seconds late. And those in the
// safe lane before the other side counts as gone.
const FULL = 1000, STUCK = 1e6;
const PING = '\u0001', PONG = '\u0002';

// on: { signal(s), open(), message(data), state('quiet' | 'open'), close('silent' | 'lost' | 'mute') }. A line that never opened ends as 'silent',
// one on which nothing was heard any more as 'mute': the other side may be there all the same.
export function direct(guest, on, iceServers = STUN) {
  const pc = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle' });
  // Both sides know the lanes beforehand: nobody has to wait for the other one's.
  const safe = pc.createDataChannel('safe', { negotiated: true, id: 0 });
  const fast = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
  const early = [];
  let state = 'new', turn = 0, theirs = 0, chain = Promise.resolve(), told = true, gathered = null;
  let since = performance.now(), heard = since, ticked = since, asked = since;

  const close = why => {
    if (state === 'closed')
      return;
    state = 'closed';
    clearInterval(timer);
    removeEventListener('pagehide', gone);
    pc.close();
    on.close?.(why);
  };
  // The other side hears at once that this page is closed.
  const gone = () => close('lost');
  addEventListener('pagehide', gone);
  // Signals are worked on one after another: candidates belong to an offer that is taken in completely.
  const queue = job => chain = chain.then(() => state !== 'closed' && job()).catch(e => state === 'closed' || console.warn('line', e.message));
  pc.onicecandidate = ({ candidate: c }) => {
    if (!c?.candidate)
      gathered?.();
    else if (told)
      on.signal({ n: turn, c: c.toJSON() });
  };
  // One message with all addresses at once; whatever is found later follows.
  async function describe(type) {
    const all = new Promise(done => {
      gathered = done;
      setTimeout(done, GATHER);
    });
    told = false;
    await pc.setLocalDescription();
    await all;
    told = true;
    if (state !== 'closed')
      on.signal({ n: turn, d: { type, sdp: pc.localDescription.sdp } });
  }
  const offer = again => {
    asked = performance.now();
    queue(() => {
      turn++;
      if (again)
        pc.restartIce();
      return describe('offer');
    });
  };
  // An address of a kind that this browser cannot use is no reason to stop.
  const add = c => pc.addIceCandidate(c).catch(() => { });
  const receive = s => queue(async () => {
    if (s.c)
      return s.n === theirs ? add(s.c) : s.n > theirs && early.length < 60 && early.push(s);
    if (guest ? s.n !== turn || pc.signalingState !== 'have-local-offer' : !(s.n > theirs))
      return;
    if (!guest)
      turn = s.n;
    await pc.setRemoteDescription(s.d);
    // Only the first answer gives time: a browser that fails sooner asks again and again.
    if (!theirs)
      since = performance.now();
    theirs = s.n;
    if (!guest)
      await describe('answer');
    for (const e of early.splice(0))
      if (e.n === theirs)
        await add(e.c);
  });

  const send = (lane, data) => {
    if (lane.readyState === 'open')
      lane.send(data);
  };
  const opened = () => {
    if (state !== 'new')
      return;
    heard = performance.now();
    state = 'open';
    on.open?.();
  };
  for (const lane of [safe, fast]) {
    lane.binaryType = 'arraybuffer';
    lane.onopen = () => safe.readyState === 'open' && fast.readyState === 'open' && opened();
    lane.onclose = () => close('lost');
    lane.onmessage = ({ data }) => {
      // The first word of the other side may be faster than the news that the second lane is open.
      if (lane === safe)
        opened();
      heard = performance.now();
      if (state === 'quiet')
        on.state?.(state = 'open');
      if (data[0] === PING)
        send(fast, PONG);
      else if (data[0] !== PONG)
        on.message(data);
    };
  }
  pc.onconnectionstatechange = () => pc.connectionState === 'failed' && guest && performance.now() - asked > 1000 && offer(true);
  const timer = setInterval(() => {
    const now = performance.now();
    // This page itself has slept, in the pocket or in a closed laptop: the other side gets a moment to be heard. After a long sleep it has given up.
    if (now - ticked > QUIET && now - ticked < DEAD)
      heard = Math.max(heard, now - QUIET);
    ticked = now;
    if (state === 'new')
      return now - since > OPEN && close('silent');
    send(fast, PING);
    if (now - heard < QUIET)
      return;
    if (state === 'open')
      on.state?.(state = 'quiet');
    if (now - heard > DEAD)
      close('mute');
    else if (guest && now - asked > AGAIN)
      offer(true);
  }, BEAT);

  if (guest)
    offer(false);
  return {
    receive, close,
    get open() { return state === 'open' || state === 'quiet'; },
    get quiet() { return state === 'quiet'; },
    safe(data) { safe.bufferedAmount > STUCK ? close('lost') : send(safe, data); },
    fast(data) { fast.bufferedAmount > FULL || send(fast, data); },
  };
}
