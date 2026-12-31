// Puts the whole site into dist/site: node site/build.mjs. The files for players are taken from dist/ as they lie there; one that is missing is not offered.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAME, SITE } from '../public/shared/brand.js';
import { VERSION } from '../public/shared/version.js';
import { ICON, logo } from './logo.mjs';
import { card, landing, lost, privacy } from './page.mjs';
import { TEXT } from './text.mjs';

// Search engines are asked to leave the site out until the owner wants it found.
const HIDDEN = true;

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(root, ...p), out = (...p) => at('dist/site', ...p);
const { hostname, pathname } = new URL(SITE);

const FILES = { mac: ['Mac-AppleSilicon.zip', 'Mac-Intel.zip'], windows: ['Windows.zip'], linux: ['Linux.tar.gz'], android: ['Android.apk'], ios: [] };
// A release of GitHub keeps a name of two words with a dot in place of the space.
const names = [NAME, NAME.replaceAll(' ', '.')];
const files = Object.fromEntries(Object.entries(FILES).map(([id, ends]) => [id, ends
  .map((end, n) => ({ n, kind: end.slice(end.indexOf('.')), file: names.map(name => `${name}-${end}`).find(f => fs.existsSync(at('dist', f))) }))
  .filter(f => f.file)
  .map(f => ({ ...f, size: Math.max(1, Math.round(fs.statSync(at('dist', f.file)).size / 1e6)) }))]));

const game = fs.readFileSync(at('public/client/lang.js'), 'utf8'), RUSSIAN = /const RUSSIAN = (\/.+\/i)/.exec(game)?.[1];
if (!RUSSIAN)
  throw Error('public/client/lang.js has no list of languages that see Russian any more.');
const g = {
  name: NAME, site: SITE, version: VERSION, files, logo: logo(NAME),
  issues: `https://github.com/${hostname.split('.')[0]}${pathname}issues`,
  robots: HIDDEN ? '<meta name="robots" content="noindex">\n' : '',
  // The same choice as the game makes, kept in the same place: whoever switches here plays in that language too.
  choose: `(()=>{let l;try{l=JSON.parse(localStorage.getItem('karambol.lang'))}catch{}if(l==='en'||l!=='ru'&&!navigator.languages?.some(a=>${RUSSIAN}.test(a)))location.replace('en/'+location.hash)})()`,
};

fs.rmSync(out(), { recursive: true, force: true });
fs.mkdirSync(out('en'), { recursive: true });
fs.mkdirSync(out('files'));
fs.cpSync(at('public'), out('play'), { recursive: true });
fs.cpSync(at('site/media'), out('media'), { recursive: true });
for (const f of ['site.css', 'site.js'])
  fs.copyFileSync(at('site', f), out(f));
for (const f of Object.values(files).flat())
  fs.copyFileSync(at('dist', f.file), out('files', f.file), fs.constants.COPYFILE_FICLONE);

const page = fs.readFileSync(out('play/index.html'), 'utf8'), HTML = '<html lang="ru">', TITLE = /<title>.*?<\/title>/;
if (!page.includes(HTML) || !TITLE.test(page))
  throw Error('public/index.html does not begin the way site/build.mjs expects.');
const about = { title: NAME, about: TEXT.ru.about };
fs.writeFileSync(out('play/index.html'), page.replace(HTML, '<html lang="ru" data-alone>').replace(TITLE, s => `${s}\n${g.robots}${card(g, about)}`));

fs.writeFileSync(out('index.html'), landing(g, TEXT.ru, 'ru'));
fs.writeFileSync(out('en/index.html'), landing(g, TEXT.en, 'en'));
fs.writeFileSync(out('privacy.html'), privacy(g, fs.readFileSync(at('store/privacy.md'), 'utf8')));
fs.writeFileSync(out('404.html'), lost(g));
fs.writeFileSync(out('icon.svg'), ICON);
fs.writeFileSync(out('version.json'), JSON.stringify({ version: VERSION }) + '\n');
// Crawling stays allowed: a page that may not be read cannot tell that it does not want to be listed.
fs.writeFileSync(out('robots.txt'), 'User-agent: *\nAllow: /\n');

const all = fs.readdirSync(out(), { recursive: true, withFileTypes: true }).filter(f => f.isFile()), bytes = all.reduce((n, f) => n + fs.statSync(path.join(f.parentPath, f.name)).size, 0);
console.log(`dist/site: ${all.length} files, ${Math.round(bytes / 1e6)} MB. For players: ${Object.values(files).flat().map(f => `${f.file} ${f.size} MB`).join(', ') || 'nothing in dist/'}.`);
if (bytes > 1e9)
  throw Error('GitHub Pages takes sites up to 1 GB.');
