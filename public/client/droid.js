// A phone with Android that plays in the browser is offered the app while its file lies beside the program on the computer, see server.js.
import { $, el } from './dom.js';
import { say } from './lang.js';
import { PHONE, SHELL } from './phone.js';

// Chrome on a large tablet calls itself a computer with Linux.
if (!SHELL && (/Android/.test(navigator.userAgent) || PHONE && /X11; Linux/.test(navigator.userAgent)))
  fetch('app', { method: 'HEAD' }).then(r => {
    // The app sends its player here for a newer one, see main.js.
    const sent = location.hash === '#app';
    if (r.ok) {
      $('#get').textContent = say('Скачать, {0} МБ', Math.round(r.headers.get('content-length') / 2 ** 20));
      $('#app').hidden = false;
    }
    else if (sent) {
      $('#droid p').textContent = say('Рядом с программой на компьютере нет файла Karambol-Android.apk. Положите его туда и откройте эту страницу ещё раз.');
      $('#droid ol').hidden = $('#get').hidden = true;
    }
    if (sent) {
      history.replaceState(null, '', location.pathname);
      $('#droid').showModal();
    }
  }).catch(() => { });
$('#app').onclick = () => $('#droid').showModal();
// A link that only downloads: a new address of the page would close its line to the rooms in Firefox.
$('#get').onclick = () => Object.assign(el('a'), { href: 'app', download: 'Karambol-Android.apk' }).click();
