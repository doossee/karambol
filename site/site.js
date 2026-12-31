const $ = q => document.querySelector(q), $$ = q => document.querySelectorAll(q);

for (const a of $$('.tongue'))
  a.addEventListener('click', () => {
    try {
      localStorage.setItem('karambol.lang', JSON.stringify(a.hreflang));
    }
    catch { /* The storage is switched off: the choice lasts for this page. */ }
  });

const { userAgent: ua, maxTouchPoints } = navigator;
// An iPad calls itself a Mac.
const mine = /iPhone|iPad/.test(ua) || /Macintosh/.test(ua) && maxTouchPoints > 1 ? 'ios' : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Macintosh/.test(ua) ? 'mac' : /Linux|X11/.test(ua) ? 'linux' : '';
const own = mine && $(`.sys[data-sys=${mine}]`);
if (own) {
  const box = $('#systems'), first = own.querySelector('.btn');
  own.classList.add('mine');
  own.querySelector('h3').insertAdjacentHTML('beforeend', `<small>${box.dataset.yours}</small>`);
  box.prepend(own);
  for (const d of box.querySelectorAll('details'))
    d.open = own.contains(d);
  $('#get').textContent = mine === 'ios' ? $('#get').dataset.ios : $('#get').dataset.get.replace('{0}', own.querySelector('h3').firstChild.data);
  first?.classList.add('main');
  if (mine === 'ios')
    $('#unsigned').textContent = $('#unsigned').dataset.ios;
  // Only some browsers tell the kind of processor. Without an answer the newer Macs stay first.
  if (mine === 'mac')
    navigator.userAgentData?.getHighEntropyValues(['architecture']).then(({ architecture }) => {
      const intel = own.querySelector('a[href*=Intel]');
      if (architecture === 'x86' && intel && first !== intel) {
        first.classList.remove('main');
        intel.classList.add('main');
        first.before(intel);
      }
    });
}
if (!$('.files a[download]') && mine !== 'ios')
  $('#get').remove();

for (const box of $$('.choose'))
  new IntersectionObserver(([e], all) => {
    if (e.isIntersecting) {
      box.classList.add('near');
      all.disconnect();
    }
  }, { rootMargin: '0px 0px -80px' }).observe(box);

const top = $('#top'), video = $('video'), pause = $('#pause'), quiet = matchMedia('(prefers-reduced-motion: reduce)');
let wanted = !quiet.matches && !navigator.connection?.saveData, seen = true;
const run = () => {
  if (wanted && !video.currentSrc) {
    for (const s of video.querySelectorAll('source'))
      s.src = s.dataset.src;
    video.load();
  }
  if (wanted && seen)
    video.play().catch(() => { });
  else
    video.pause();
  pause.classList.toggle('still', !wanted);
  pause.setAttribute('aria-label', wanted ? pause.dataset.still : pause.dataset.move);
};
video.addEventListener('playing', () => video.classList.add('on'));
pause.hidden = false;
pause.addEventListener('click', () => {
  wanted = !wanted;
  run();
});
new IntersectionObserver(([e]) => {
  seen = e.isIntersecting;
  if (document.readyState === 'complete')
    run();
}, { rootMargin: '-64px 0px 0px' }).observe(top);
// The bar is see-through until the big name slides under it. The wide margins at the sides let the whole name count as seen.
new IntersectionObserver(([e]) => $('#bar').classList.toggle('past', e.boundingClientRect.top < 64), { rootMargin: '-64px 200px 0px', threshold: [0, 1] }).observe($('h1'));
if (document.readyState === 'complete')
  run();
else
  addEventListener('load', run);
