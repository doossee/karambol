// The pictures of the places and of the balls: node site/shoot/stills.mjs OUT_DIR [name…]. Every one in full width and in half of it, for phones.
import fs from 'node:fs';
import path from 'node:path';
import { RACES, STILLS } from './scenes.mjs';
import { open } from './browser.mjs';

const [dir, ...only] = process.argv.slice(2), names = only.length ? only : Object.keys(STILLS);
const { play, close } = await open();
fs.mkdirSync(dir, { recursive: true });
for (const name of names) {
  const [race, t, view, act, after = 0] = STILLS[name], page = await play(RACES[race], 1.6), wide = name.startsWith('ball') ? 1440 : 1920;
  const shots = await page.evaluate(async ([t, view, act, after, wide]) => {
    if (act) {
      await stage.until(t);
      stage.act(act);
    }
    // The camera needs its time before the picture: a jump of it would be a blur.
    stage.view = view;
    await stage.until(t + after, 1 / 60, 20);
    if (after && after < .4)
      stage.look(view);
    return [[wide, .82], [wide / 2, .76]].map(([w, q]) => stage.grab(w, 'image/webp', q));
  }, [t, view, act, after, wide]);
  shots.forEach((s, i) => fs.writeFileSync(path.join(dir, `${name}${i ? '-s' : ''}.webp`), Buffer.from(s, 'base64')));
  console.log(name, ...shots.map(s => Math.round(s.length * .75 / 1024) + ' KB'));
  await page.close();
}
await close();
