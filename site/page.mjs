// The pages of the site as text. g: what build.mjs knows about the game; t: one language of text.mjs; up: the way from the page to the folder of the site.
import { BAR_NAMES, CARS, ITEMS } from '../public/shared/cars.js';
import { getTrack, TRACKS } from '../public/shared/tracks.js';
import { ICON } from './logo.mjs';
import { TEXT } from './text.mjs';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const fill = (s, ...v) => s.replace(/\{(\d)\}/g, (_, i) => v[i]);

export const card = (g, { title, about }) => `<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:image" content="${g.site}media/card.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`;

const head = (g, up, title, more) => `<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="theme-color" content="#0c0d0f"><meta name="color-scheme" content="dark">
${g.robots}<link rel="icon" href="${up}icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="${up}play/assets/icon.png">
${more}`;

// A picture that is chosen in a list. Radio buttons do the choosing: arrow keys work, and so does a page without scripts. Each lies in its label, because the page scrolls to the button that is chosen.
const choice = (group, i, id, label, figure) => `<div class="one"><label><input type="radio" name="${group}" id="${group}-${id}"${i ? '' : ' checked'}>${label}</label><figure>${figure}</figure></div>`;
const picture = (up, name, w, alt) => `<img src="${up}media/${name}.webp" srcset="${up}media/${name}-s.webp ${w / 2}w, ${up}media/${name}.webp ${w}w" sizes="(min-aspect-ratio:16/9) 100vw, 178vh" width="${w}" height="${w * 9 / 16}" loading="lazy" decoding="async" alt="${esc(alt)}">`;

function system(g, t, up, id) {
  const s = t.system[id], name = `<b>${esc(g.name)}</b>`;
  const files = g.files[id].map(f => `<a class="btn" href="${up}files/${encodeURIComponent(f.file)}" download><span>${esc(s.files[f.n])}</span><small>${f.kind}, ${f.size} ${t.mb}</small></a>`).join('') || `<a class="btn main" href="${up}play/">${t.play}</a>`;
  return `<section class="sys" data-sys="${id}" id="${id}"><h3>${esc(s.name)}</h3>
<div class="files">${files}${s.note ? `<p>${esc(s.note)}</p>` : ''}</div>
<details${id === 'mac' ? ' open' : ''}><summary>${id === 'ios' ? t.howIos : t.how}</summary><ol>${s.steps.map(x => `<li>${esc(x).replaceAll('{name}', name)}</li>`).join('')}</ol></details></section>`;
}

export function landing(g, t, lang) {
  const en = lang === 'en', up = en ? '../' : '', title = t.title.replaceAll('{name}', g.name), systems = ['mac', 'windows', 'linux', 'android'].filter(id => g.files[id].length);
  const nav = [['places', t.places], ['cars', t.cars], ['balls', t.balls], ['friends', t.friends], ['download', t.download]];
  const number = v => v.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `<!DOCTYPE html>
<html lang="${lang}"><head>
${head(g, up, title, `<meta name="description" content="${esc(t.about)}">
<link rel="alternate" hreflang="ru" href="${g.site}"><link rel="alternate" hreflang="en" href="${g.site}en/">
${card(g, { title, about: t.about })}
${en ? '' : `<script>${g.choose}</script>
`}<link rel="preload" href="${up}play/fonts/sofia-sans-extra-condensed-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}site.css"><script type="module" src="${up}site.js"></script>`)}
</head><body>
<a class="skip" href="#places">${t.skip}</a>
<header id="bar"><a class="logo" href="#top" aria-label="${esc(g.name)}"><span aria-hidden="true">${g.logo}</span></a>
<nav aria-label="${t.nav}">${nav.map(([id, s]) => `<a href="#${id}">${s}</a>`).join('')}</nav>
<a class="tongue" lang="${en ? 'ru' : 'en'}" hreflang="${en ? 'ru' : 'en'}" href="${en ? '../' : 'en/'}">${t.other}</a><a class="btn main" href="${up}play/">${t.go}</a></header>
<main>
<section id="top">
<img class="film" src="${up}media/poster.webp" srcset="${up}media/poster-s.webp 960w, ${up}media/poster.webp 1920w" sizes="(min-aspect-ratio:16/9) 100vw, 178vh" width="1920" height="1080" fetchpriority="high" alt="">
<video class="film" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1"><source data-src="${up}media/film.webm" type='video/webm; codecs="av01.0.09M.08"'><source data-src="${up}media/film.mp4" type="video/mp4"></video>
<div class="over"><h1 class="logo" style="--n:${g.name.length}" aria-label="${esc(g.name)}"><span aria-hidden="true">${g.logo}</span></h1>
<div class="lead"><p>${t.about}</p><div><div class="go"><a class="btn main" href="${up}play/">${t.play}</a><a class="btn" id="get" href="#download" data-get="${esc(t.get)}" data-ios="${esc(t.getIos)}">${t.getAny}</a></div><small>${t.facts}</small></div></div></div>
<button id="pause" type="button" hidden aria-label="${t.still}" data-still="${t.still}" data-move="${t.move}"></button>
</section>

<section id="places" class="choose" role="radiogroup" aria-labelledby="h-places"><h2 id="h-places">${t.placesTitle}</h2>
${TRACKS.map(({ id }, i) => {
    const [name, where, note] = t.place[id];
    return choice('place', i, id, esc(name), `${picture(up, 'place-' + id, 1920, name)}<figcaption><b>${esc(where)}</b><span>${esc(note)}</span><em>${number(getTrack(id).len / 1000)} ${t.km}</em></figcaption>`);
  }).join('\n')}
</section>

<section id="cars"><header><h2 id="h-cars">${t.carsTitle}</h2><p>${t.carsText}</p></header>
<div class="choose" role="radiogroup" aria-labelledby="h-cars">
${CARS.map((c, i) => {
    const [kind, note] = t.car[c.id];
    return choice('car', i, c.id, c.name, `${picture(up, 'car-' + c.id, 1600, `${c.name}, ${kind}`)}<figcaption><p><b>${esc(kind)}</b>${esc(note)}</p><dl>${BAR_NAMES.map((_, k) => `<div style="--v:${c.bars[k] / 10}"><dt>${t.bars[k]}</dt><dd>${c.bars[k]}</dd></div>`).join('')}</dl></figcaption>`);
  }).join('\n')}
</div></section>

<section id="balls"><header><h2 id="h-balls">${t.ballsTitle}</h2><p>${t.ballsText}</p></header>
<div class="choose" role="radiogroup" aria-labelledby="h-balls">
${ITEMS.map((b, i) => choice('ball', i, b.id, `<i style="--c:${b.color}"><img src="${up}media/sign-${b.id}.png" width="100" height="100" loading="lazy" alt=""></i><b>${b.name}</b><span>${esc(t.ball[b.id])}</span>`, picture(up, 'ball-' + b.id, 1440, `${b.name}. ${t.ball[b.id]}`))).join('\n')}
</div>
<div class="keys"><dl>${t.keys.map(([k, s]) => `<div><dt>${k}</dt><dd>${s}</dd></div>`).join('')}</dl><p>${t.keysText}</p></div></section>

<section id="friends"><header><h2>${t.friendsTitle}</h2><p>${t.friendsText}</p></header>
<ol>${t.steps.map(s => `<li>${s}</li>`).join('')}</ol>
<p class="code" role="img" aria-label="${t.code}: KQWDTR">${[...'KQWDTR'].map(a => `<span>${a}</span>`).join('')}</p>
<div class="notes"><p>${t.noServer}</p><div><h3>${t.localTitle}</h3><p>${t.local}</p></div><div><h3>${t.aloneTitle}</h3><p>${t.alone}</p></div></div></section>

<section id="download"><header><h2>${t.downloadTitle}</h2><p id="unsigned" data-ios="${esc(t.unsignedIos)}">${systems.length ? t.unsigned : t.none}</p></header>
<div id="systems" data-yours="${t.yours}">
<section class="sys" id="browser"><h3>${t.browserTitle}</h3><div class="files"><a class="btn main" href="${up}play/">${t.play}</a></div><p>${t.browser}</p></section>
${[...systems, 'ios'].map(id => system(g, t, up, id)).join('\n')}
</div></section>
</main>
<footer><p class="logo" aria-hidden="true">${g.logo}</p>
<nav aria-label="${t.privacy}"><a href="${up}privacy.html${en ? '#en' : ''}">${t.privacy}</a><a href="${g.issues}">${t.issues}</a><a lang="${en ? 'ru' : 'en'}" class="tongue" hreflang="${en ? 'ru' : 'en'}" href="${en ? '../' : 'en/'}">${t.other}</a></nav>
<div><p>${fill(t.version, g.version)}. ${t.film}</p><details><summary>${t.credits}</summary><p>${t.creditsText} ${t.list}: <a href="${up}play/models/LICENSE.txt">models</a>, <a href="${up}play/assets/LICENSE.txt">assets</a>.</p></details></div></footer>
</body></html>
`;
}

// One text for the site and for both stores, store/privacy.md: under the heading of a language stand the title and the paragraphs, most of them with a bold beginning.
export function privacy(g, text) {
  const link = (url, words = url) => `<a href="${url}">${words}</a>`, line = s => esc(s).replaceAll('{NAME}', g.name).replace(/https:\/\/\S+/g, u => link(u)).replace('{ISSUES}', link(g.issues, g.issues.replace('https://', '')));
  const [ru, en] = text.split(/^## .+$/m).slice(1).map(s => s.trim().split(/\n\s*\n/));
  const part = (lang, [title, ...rest]) => `<article lang="${lang}" id="${lang}"><h1>${line(title.replaceAll('*', ''))}</h1>
${rest.map(p => p.replace(/^(?:\*\*(.+?)\.?\*\*\s*)?([^]*)$/, (_, h, s) => (h ? `<h2>${line(h)}</h2>` : '') + `<p>${line(s)}</p>`)).join('\n')}
<p><a class="btn" href="${lang === 'en' ? 'en/' : './'}">${TEXT[lang].home}</a></p></article>`;
  return `<!DOCTYPE html>
<html lang="ru"><head>
${head(g, '', `${g.name}: ${TEXT.ru.privacy}, ${TEXT.en.privacy}`, '<link rel="stylesheet" href="site.css">')}
</head><body class="paper"><header id="bar" class="past"><a class="logo" href="./" aria-label="${esc(g.name)}"><span aria-hidden="true">${g.logo}</span></a><nav aria-label="Language"><a href="#ru">Русский</a><a href="#en" lang="en">English</a></nav></header>
<main>${part('ru', ru)}
${part('en', en)}</main></body></html>
`;
}

// Shown at any depth of any wrong address, so it needs nothing beside itself and knows the full address of the site.
export const lost = g => `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(g.name)}: 404</title>
${g.robots}<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(ICON)}">
<style>
body{margin:0;min-height:100vh;min-height:100svh;box-sizing:border-box;padding:6vmin;display:flex;flex-direction:column;justify-content:flex-end;gap:20px;background:#0c0d0f;color:#eceded;font:18px/1.5 "Sofia Sans",system-ui,sans-serif}
h1{margin:0 0 auto;font-size:clamp(90px,30vmin,300px);line-height:.8;letter-spacing:-.04em}p{margin:0}
a{color:#ff5a1f}a:focus-visible{outline:2px solid;outline-offset:4px}
</style></head><body><h1>404</h1>
<p>Такой страницы нет. <a href="${g.site}">На главную</a> или <a href="${g.site}play/">сразу в игру</a>.</p>
<p lang="en">There is no such page. <a href="${g.site}en/">To the start</a> or <a href="${g.site}play/">straight to the game</a>.</p></body></html>
`;
