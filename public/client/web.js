// What the site of the game says, as soon as it has answered: version, the newest one, and meet, the meeting places if the built-in ones have died.
// Empty while there is no site or no internet.
import { SITE } from '../shared/brand.js';

export const web = {};
export const asked = fetch(SITE + 'version.json', { cache: 'no-cache', signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : {}).then(a => Object.assign(web, a)).catch(() => web);
