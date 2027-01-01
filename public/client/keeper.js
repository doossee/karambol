// The rooms that a page keeps itself. They run in a thread of their own: friends race on while the page loads a track or is hidden. Lines are
// numbered, 0 is the page's own player. In: [line, text], null instead of the text ends the line. Out: [line, frame].
import { Hub } from '../shared/hub.js';
import { frame } from '../shared/wire.js';

export function keeper(post) {
  const hub = new Hub(true), lines = new Map();
  let last = performance.now();
  const tick = () => {
    const now = performance.now();
    hub.update((now - last) / 1000);
    last = now;
  };
  const clock = setInterval(tick, 1000 / 60);
  return {
    hear([n, text]) {
      if (text === null) {
        lines.get(n)?.leave();
        return lines.delete(n);
      }
      if (!lines.has(n))
        lines.set(n, hub.enter(m => post([n, frame(m)]), n === 0));
      try {
        lines.get(n).hear(text);
      }
      catch (e) {
        console.warn('message', e.message);
      }
      // The timer of a hidden page is held back, the words of friends are not.
      if (performance.now() - last > 25)
        tick();
    },
    close: () => clearInterval(clock),
  };
}

if (!globalThis.document) {
  const { hear } = keeper(m => postMessage(m));
  globalThis.onmessage = e => hear(e.data);
  postMessage(null);
}
