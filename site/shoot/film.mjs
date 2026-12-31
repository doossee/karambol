// The film of the first screen: node site/shoot/film.mjs FRAMES_DIR [cut…]. With SHEET=1 only a few frames of every cut, to look at.
// site/shoot/encode.sh makes the files of the site out of the frames.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { FILM, RACES } from './scenes.mjs';
import { open } from './browser.mjs';

const FPS = 60, [dir, ...only] = process.argv.slice(2), sheet = !!process.env.SHEET;
const { play, close } = await open(sheet ? { width: 1280, height: 720 } : undefined);
fs.mkdirSync(dir, { recursive: true });
for (const [k, [race, from, to, view]] of FILM.entries()) {
  if (only.length && !only.includes(String(k)))
    continue;
  const page = await play(RACES[race], sheet ? 1 : 1.6), n = Math.round((to - from) * FPS), every = sheet ? Math.floor(n / 7) : 1;
  await page.evaluate(([view, from]) => {
    stage.view = view;
    return stage.until(from);
  }, [view, from]);
  for (let i = 0; i < n; i++) {
    const shot = i % every === 0, img = await page.evaluate(([dt, w, shot]) => {
      stage.step(dt, true);
      return shot && stage.grab(w, 'image/jpeg', .96);
    }, [1 / FPS, sheet ? 480 : 1600, shot]);
    if (shot)
      fs.writeFileSync(path.join(dir, `${k}-${String(i / every).padStart(3, '0')}.jpg`), Buffer.from(img, 'base64'));
  }
  console.log(k, race, n, 'frames', await page.evaluate(() => stage.tell()));
  if (sheet)
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(dir, `${k}-%03d.jpg`), '-vf', 'tile=4x2', '-frames:v', '1', '-update', '1', path.join(dir, `sheet-${k}.jpg`)]);
  await page.close();
}
await close();
