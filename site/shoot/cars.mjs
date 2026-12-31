// Every car in the studio of the garage and the signs of the balls: node site/shoot/cars.mjs OUT_DIR
import fs from 'node:fs';
import path from 'node:path';
import { CARS, ITEMS } from '../../public/shared/cars.js';
import { open } from './browser.mjs';

const PAINT = { strizh: '#4d7f97', kometa: '#c99a1c', gyurza: '#17375c', mayatnik: '#c9ccd0', bars: '#b8500c', kochevnik: '#24402f', molot: '#8e1410', kaban: '#87795c' };
const [dir] = process.argv.slice(2), { browser, close } = await open(), page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
fs.mkdirSync(dir, { recursive: true });
await page.goto(process.env.URL);
await page.waitForFunction(() => window.karambol && document.querySelector('#menu').offsetWidth);
await page.waitForTimeout(6000);
await page.evaluate(async () => {
  karambol.pace.sharp = 1.6;
  dispatchEvent(new Event('resize'));
  window.room = (await import('/client/studio.js')).studio(karambol.renderer);
  room.cam.aspect = 16 / 9;
});
for (const { id } of CARS) {
  const at = CARS.findIndex(c => c.id === id) * 100;
  const shots = await page.evaluate(async ([id, paint, at]) => {
    const { cine } = karambol, take = () => {
      for (let i = 0; i < 40; i++)
        room.pose(at + i * .1);
      room.car.rotation.y = -.62;
      room.cam.fov = 24;
      room.cam.position.set(-.6, 1.25, 11.6);
      room.cam.lookAt(-.1, 1.32, 0);
      room.cam.updateProjectionMatrix();
      cine.cut();
      for (let i = 0; i < 6; i++)
        cine.render(room.scene, room.cam);
    };
    room.set(id, paint);
    take();
    await new Promise(r => setTimeout(r, 1500));
    take();
    return [[1600, .84], [800, .78]].map(([w, q]) => { const from = karambol.renderer.domElement, c = document.createElement('canvas'); c.width = w; c.height = w * 9 / 16; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(from, 0, 0, c.width, c.height); return c.toDataURL('image/webp', q).split(',')[1]; });
  }, [id, PAINT[id], at]);
  shots.forEach((s, i) => fs.writeFileSync(path.join(dir, `car-${id}${i ? '-s' : ''}.webp`), Buffer.from(s, 'base64')));
  console.log(id, ...shots.map(s => Math.round(s.length * .75 / 1024) + ' KB'));
}
for (const [k, { id }] of ITEMS.entries()) {
  const sign = await page.evaluate(k => import('/client/kit.js').then(m => m.glyphURL(k, '#fff')), k);
  fs.writeFileSync(path.join(dir, `sign-${id}.png`), Buffer.from(sign.split(',')[1], 'base64'));
}
await close();
