// A phone or a tablet: no keys, and little memory. Whatever the game spares there asks this.
export const PHONE = globalThis.matchMedia?.('(pointer:coarse)').matches ?? false;

// A long press belongs to the button under the finger, not to the text of the page.
if (PHONE)
  for (const t of ['selectstart', 'contextmenu'])
    globalThis.addEventListener?.(t, e => (e.target.nodeType === 1 ? e.target : e.target.parentElement)?.closest('input:not([type=range]),textarea,#net b,#lcode,#invite code') || e.preventDefault());

// Two quick taps and a hold bring up the magnifying glass of an iPhone, and no style of the page forbids it: only a touch that the page has taken for
// itself does. In a race that is every touch, for two thumbs never rest; elsewhere the second of two quick ones, unless it is meant for a control.
if (PHONE) {
  let last = -1e9;
  globalThis.addEventListener?.('touchstart', e => {
    const own = e.target.closest?.('button:not(.ctl),input,select,textarea,a,label,dialog:not(#layout),#lab,#net b,#lcode,#invite code');
    const quick = e.timeStamp - last < 500;
    last = e.timeStamp;
    if (!own && e.cancelable && (quick || document.body.dataset.s === 'hud'))
      e.preventDefault();
  }, { passive: false });
}

// The app of a phone (phone/ios, phone/android) lends the page a hand for what a page may not do alone. In a browser there is none.
const droid = globalThis.karambolHand, apple = globalThis.webkit?.messageHandlers?.karambolHand;
export const SHELL = !!(droid || apple);
const tell = m => droid ? droid.post(JSON.stringify(m)) : apple.postMessage(JSON.stringify(m));
// Each question gets an answer of its own: the app works on several at a time.
const asked = new Map();
globalThis.karambolHear = (k, v) => asked.get(k)?.shift()?.(v);
export const ask = k => new Promise(done => {
  asked.set(k, [...asked.get(k) ?? [], done]);
  tell({ k });
});
// What the player does now: whether the car is being driven, then the edges of the screen steer, and whether the screen stays on without a touch.
let told;
export const doing = (race, stay) => {
  const now = JSON.stringify({ k: 'doing', race, stay });
  if (SHELL && now !== told)
    tell({ k: 'doing', race, stay });
  told = now;
};

// What a notch, round corners and the bar at the lower edge take from each side of the page, px.
export function edges() {
  const s = getComputedStyle(document.querySelector('#edges')), side = k => parseFloat(s[k]) || 0;
  return { l: side('paddingLeft'), t: side('paddingTop'), r: side('paddingRight'), b: side('paddingBottom') };
}

// A push that the hand feels: k from 0 to 1, for ms. The browser of an iPhone has none, its app has.
export const FEELS = PHONE && (!!apple || 'vibrate' in navigator);
export const buzz = (k, ms) => FEELS && (apple ? tell({ k: 'buzz', force: k }) : navigator.vibrate(Math.round(6 + ms * k)));

// The game lies sideways. The app always does, a browser of Android can do it for a page that has the whole screen, and Safari leaves it to the
// player: whoever holds the phone upright is asked to turn it, see #turn.
const lie = globalThis.screen?.orientation;
export const WHOLE = PHONE && !SHELL && !!lie?.lock && !!document.documentElement.requestFullscreen;
export const whole = () => {
  if (WHOLE && !document.fullscreenElement)
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => lie.lock('landscape')).catch(() => { });
};
export const upright = PHONE ? matchMedia('(orientation:portrait)') : { matches: false };
// Turned from one side to the other a phone swaps the edges of the page but not its size: whoever has measured them does so again.
if (PHONE)
  lie?.addEventListener?.('change', () => setTimeout(() => dispatchEvent(new Event('resize')), 300));
