import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { BRAND, NAME } from '../public/shared/brand.js';
const src = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('the page has the name of brand.js in its title, on the home screen and in the logo, where the ring stands for an O', () => {
  const p = src('public/index.html'), one = (re, s = p) => re.exec(s)?.[1]; assert.equal(one(/<title>(.*?)<\/title>/), NAME); assert.equal(one(/apple-mobile-web-app-title" content="(.*?)"/), NAME); assert.equal(one(/<h1 aria-label="(.*?)"/), NAME); assert.equal(one(/<h1[^>]*><span[^>]*>(.*?)<\/span>/).replace('<i></i>', 'o'), NAME);
});
test('no board, flag or car has the name written into the code', () => {
  for (const d of ['client', 'shared']) for (const f of fs.readdirSync(new URL(`../public/${d}/`, import.meta.url))) if (f.endsWith('.js') && f !== 'brand.js') assert.ok(!src(`public/${d}/${f}`).includes(BRAND), `public/${d}/${f}`);
});
