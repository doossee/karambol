// Makes the pictures for the App Store and Google Play out of the running game:
//   PORT=7862 NO_OPEN=1 node server.js     (in another window)
//   PW=<folder of playwright-core> URL=http://localhost:7862/ node store/pictures.mjs [name of a picture ...]
// The page is that of a phone: its own graphics, its buttons on the screen. It gets a clock of its own, so a slow computer makes as good pictures as a fast one. The rivals
// do not always do the same: look at each picture, and make a bad one again.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PW);
const HERE = path.dirname(new URL(import.meta.url).pathname), OUT = path.join(HERE, 'pictures'), W = fs.mkdtempSync(path.join(os.tmpdir(), 'pictures-'));
// Points of the page; every picture has three pixels to a point, as the screens of these phones.
const PHONE = [956, 440], PLAY = [640, 360], WIDE = [1024, 500];
// Rivals: metres ahead, metres to the side. In CLEAR nobody stands beside the camera.
const NEAR = [[10, -5], [15, 5], [25, -3], [34, 3], [-7, 5]], CLEAR = [...NEAR.slice(0, 4), [-18, 5]], FAR = [[17, -4], [24, 4], [34, -2], [45, 3], [-18, 5]];
// at: the point of the track, 0 to 1. who: the car that throws the ball, 0 is the player, 1 to 5 are those of NEAR. after: seconds until the picture.
const SHOTS = [
  { name: '1-samarkand', track: 'samarkand', car: 'mayatnik', at: .05, who: 0, kind: 'bitok', after: .8 },
  { name: '2-tokyo', track: 'tokyo', car: 'bars', paint: '#c9ccd0', at: .38, who: 1, kind: 'razboy', after: .32 },
  { name: '3-rio', track: 'rio', car: 'kochevnik', paint: '#c99a1c', at: .182, who: 0, kind: 'magnit', after: .5 },
  { name: '4-monument', track: 'monument', car: 'kaban', paint: '#17375c', at: .05, who: 0, kind: 'bitok', after: .7, near: FAR },
  { name: '5-newyork', track: 'newyork', car: 'molot', paint: '#c99a1c', at: .05, who: 0, kind: 'bitok', after: .5, near: CLEAR, wide: true },
  { name: '6-dubai', track: 'dubai', car: 'kometa', paint: '#b8500c', at: .182, who: 0, kind: 'magnit', after: .8, near: FAR },
  { name: '7-paris', track: 'paris', car: 'gyurza', paint: '#d8d5cc', at: .116, who: 0, kind: 'razboy', after: .25 },
  { name: '8-alps', track: 'alps', car: 'strizh', paint: '#8e1410', at: .38, who: 1, kind: 'razboy', after: .5 },
];

const clock = () => {
  let now = 1000, left = Infinity, done, wish, calls = [];
  const real = requestAnimationFrame.bind(window);
  performance.now = () => now;
  window.requestAnimationFrame = f => calls.push(f);
  const tick = () => {
    real(tick);
    if (left <= 0)
      return;
    now += 1000 / 60;
    const all = calls;
    calls = [];
    for (const f of all)
      f(now);
    if (wish?.())
      left = 1;
    if (--left === 0) {
      wish = null;
      done();
    }
  };
  real(tick);
  window.steps = n => new Promise(r => {
    left = n;
    done = r;
  });
  // Runs until f is true and stops in that very frame.
  window.run = f => new Promise(r => {
    left = Infinity;
    wish = f;
    done = r;
  });
  // The same dice for every run.
  window.dice = s => Math.random = () => {
    s = s + 0x6d2b79f5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
  };
};
// Words belong to one language, the pictures serve both: only figures, signs, the names over the cars and the button «Drift» stay.
const CSS = '#hint,#feed,#talk,#big,#warn,#lap b,#place small,#speed span,#gaps,#behind,#touch small{display:none!important}*{transition:none!important}';

const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
async function race({ track, car, paint = '#8e1410' }) {
  const c = await b.newContext({ viewport: { width: PHONE[0], height: PHONE[1] }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.setDefaultTimeout(180000);
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.addInitScript(clock);
  // The page believes that it runs inside the app.
  await p.addInitScript(() => globalThis.karambolHand = { post() { } });
  await p.addInitScript(o => Object.entries(o).forEach(([k, v]) => localStorage.setItem('karambol.' + k, JSON.stringify(v))), { car, paint, lang: 'en', name: 'You' });
  await p.goto(process.env.URL);
  await p.addStyleTag({ content: CSS });
  await p.evaluate(async () => {
    const { botDrive } = await import('/shared/physics.js'), { I, fresh } = await import('/shared/weapons.js');
    window.karambolAuto = r => ({ ...botDrive(r.me.b, r.me.spec, r.tr, 0, 1), look: window.back === true });
    // Puts the car of the player at a point of the track, 0 to 1, and rivals around it: [metres ahead, metres to the side].
    window.stage = (at, around, speed = 46) => {
      const r = karambol.race, w = karambol.local.world, { tr } = r, i0 = Math.round(at * tr.N);
      const put = (far, side) => {
        const i = (i0 + Math.round(far / tr.ds) + tr.N) % tr.N, h = Math.atan2(tr.TX[i], tr.TZ[i]);
        return { x: tr.X[i] + Math.cos(h) * side, y: tr.Y[i], z: tr.Z[i] - Math.sin(h) * side, h, vx: Math.sin(h) * speed, vz: Math.cos(h) * speed, i };
      };
      // Nobody throws a ball of his own accord: a hit breaks up the picture.
      w.level = { ...w.level, fire: 0 };
      w.shots.length = 0;
      const own = put(0, 0), rest = w.cars.filter(c => c.id !== r.myId);
      for (const c of w.cars)
        Object.assign(c, { hp: c.spec.hp, items: [], dead: 0, safe: 0 });
      Object.assign(w.car(r.myId).b, own);
      r.onEvents([{ k: 'spawn', id: r.myId, p: [own.x, own.y, own.z, own.h, own.vx, own.vz, own.i] }]);
      rest.forEach((c, n) => Object.assign(c.b, put(...around[n] || [-90 - n * 12, 0]), { w: 0, spin: 0, vy: 0, slide: 0 }));
      window.cast = [w.car(r.myId), ...rest];
    };
    // Lets one of them, 0 is the player, throw a ball. The player keeps two more in hand.
    window.toss = (who, kind) => {
      cast[0].items = [fresh(I.magnit), fresh(I.razboy)];
      cast[who].items.unshift(fresh(I[kind]));
      karambol.local.world.use(cast[who].id, 0, false);
    };
  });
  await p.click('#solo');
  await p.click(`[data-t=${track}]`);
  await p.evaluate(async () => {
    dice(1);
    document.querySelector('#start').click();
    await run(() => karambol.race?.t > -3.9);
    dice(1);
    karambol.pace.low = karambol.pace.high;
    karambol.pace.start(2);
  });
  await p.evaluate(() => dispatchEvent(new Event('resize')));
  return p;
}
const until = (p, t) => p.evaluate(async t => {
  const n = Math.round((t - karambol.race.t) * 60);
  if (n > 0)
    await steps(n);
}, t);
async function take(p, [width, height], file) {
  await p.setViewportSize({ width, height });
  await p.evaluate(() => steps(2));
  await p.screenshot({ path: file, type: 'jpeg', quality: 90 });
}

const asked = process.argv.slice(2), wanted = n => !asked.length || asked.includes(n);
for (const d of ['iphone', 'play'])
  fs.mkdirSync(path.join(OUT, d), { recursive: true });
for (const q of SHOTS.filter(q => wanted(q.name))) {
  const p = await race(q);
  await until(p, 1);
  const t = await p.evaluate(([at, near]) => (stage(at, near), karambol.race.t), [q.at, q.near || NEAR]);
  await until(p, t + .5);
  await p.evaluate(q => toss(q.who, q.kind), q);
  await until(p, t + .5 + q.after);
  await take(p, PHONE, path.join(OUT, 'iphone', q.name + '.jpg'));
  await take(p, PLAY, path.join(OUT, 'play', q.name + '.jpg'));
  if (q.wide) {
    await p.evaluate(() => {
      document.querySelector('#hud').style.display = document.querySelector('#touch').style.display = 'none';
      karambol.race.screen.mirror.draw = () => { };
      karambol.cine.signScene.children.length = 0;
    });
    await take(p, WIDE, path.join(W, 'wide.jpg'));
    const to = path.join(OUT, 'feature-1024x500.jpg');
    execFileSync('sips', ['-z', '500', '1024', '-s', 'formatOptions', '92', path.join(W, 'wide.jpg'), '--out', to], { stdio: 'ignore' });
  }
  console.log(q.name);
  await p.context().close();
}
await b.close();
if (wanted('icon'))
  execFileSync('sips', ['-z', '512', '512', path.join(HERE, '../phone/ios/Karambol/Assets.xcassets/AppIcon.appiconset/icon.png'), '--out', path.join(OUT, 'icon-512.png')], { stdio: 'ignore' });
fs.rmSync(W, { recursive: true });
