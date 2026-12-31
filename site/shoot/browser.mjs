// Opens the game in a real browser with the stage in its page. Started through a program that sets PW (a playwright-core) and URL (the game).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export async function open({ width = 1600, height = 900 } = {}) {
  const { chromium } = createRequire(import.meta.url)(process.env.PW);
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const play = async (scene, sharp = 1.5) => {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', e => console.error(scene.track, e.message));
    await page.addInitScript({ path: fileURLToPath(new URL('stage.js', import.meta.url)) });
    await page.addInitScript(o => Object.entries(o).forEach(([k, v]) => localStorage.setItem('karambol.' + k, JSON.stringify(v))), { car: scene.car, paint: scene.paint, sway: 'off', gfx: 'high' });
    await page.goto(process.env.URL);
    await page.evaluate(([scene, sharp]) => stage.start(scene).then(() => stage.sharp(sharp)), [scene, sharp]);
    return page;
  };
  return { play, close: () => browser.close(), browser };
}
