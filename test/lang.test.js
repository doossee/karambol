import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { has, speaks, texts } from '../public/client/lang.js'; import { CARS, ITEMS, BAR_NAMES } from '../public/shared/cars.js'; import { TRACKS } from '../public/shared/tracks.js';
const cyr = /[А-Яа-яЁё]/, src = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('names of cars, tracks and power-ups use Latin letters', () => { for (const o of [...CARS, ...ITEMS, ...TRACKS]) assert.ok(!cyr.test(o.name), o.name); for (const t of TRACKS) assert.ok(!cyr.test(t.place), t.place); });
test('the language follows the browser and the place, not the address of the game', () => {
  for (const [l, zone, is] of [[['en-GB'], 'Asia/Tashkent', 'ru'], [['en-US'], 'Europe/Moscow', 'ru'], [['ru-RU', 'en'], 'Europe/Berlin', 'ru'], [['en-US'], 'America/New_York', 'en'], [['de'], 'Europe/Berlin', 'en'], [undefined, undefined, 'en']]) assert.equal(speaks(l, zone), is, [l, zone].join());
});
test('every interface text has an English version', () => {
  const miss = new Set(), need = s => cyr.test(s) && !has(s) && miss.add(s); BAR_NAMES.forEach(need); CARS.forEach(c => need(c.kind)); ITEMS.forEach(i => { need(i.hint); need(i.back || ''); }); TRACKS.forEach(t => need(t.note));
  for (const f of ['keys.js', 'hud.js', 'guide.js', 'glass.js', 'arrange.js', 'online.js', 'phrases.js', 'lab.js', '../shared/tune.js']) for (const m of src('public/client/' + f).matchAll(/'([^'\n]*[А-Яа-яЁё][^'\n]*)'/g)) need(m[1]);
  for (const f of ['main.js', 'race.js', 'menu.js', 'droid.js']) for (const m of src('public/client/' + f).matchAll(/say\('([^']+)'/g)) need(m[1]);
  // The words for a browser that is too old stand there in both languages.
  for (const m of src('public/index.html').replace(/<script>.*<\/script>/, '').matchAll(/>([^<>]+)<|(?:placeholder|aria-label)="([^"]+)"/g)) need((m[1] ?? m[2]).trim());
  for (const m of src('public/shared/hub.js').matchAll(/'([^'\n]*[А-Яа-яЁё][^'\n]*)'/g)) need(m[1]);
  for (const f of ['server.js', 'tunnel.js']) for (const m of src(f).matchAll(/(?:Error\(|t: m\.k === 'join' \? |' : |t: |busy', |off', |on', |step\()['`]([^'`$]*[А-Яа-я][^'`$]*)/g)) need(m[1]); assert.deepEqual([...miss], []);
});
test('no translation outlives its text', () => {
  const files = ['public/index.html', 'server.js', 'tunnel.js', ...['client', 'shared'].flatMap(d => fs.readdirSync(new URL(`../public/${d}/`, import.meta.url)).filter(f => f.endsWith('.js') && f !== 'lang.js').map(f => `public/${d}/${f}`))];
  const all = files.map(src).join('\n'); assert.deepEqual(texts().filter(t => !all.includes(t)), []);
});
