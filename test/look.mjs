// Dev-only: places the player's car at given points of a track (0..1) and takes a frame at each. PW as in shots.mjs.
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)(process.env.PW);
const [out, id, ...at] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.setDefaultTimeout(15000);
const log = new Set(); p.on('pageerror', e => log.add('ERR ' + e.stack.slice(0, 600))); p.on('console', m => /error|warn/i.test(m.type()) && log.add(m.text().slice(0, 1500)));
try {
  await p.goto(process.env.URL || 'http://localhost:7790/'); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/menu.png` }); await p.click('#solo'); await p.click(`[data-t=${id}]`); const t0 = Date.now(); await p.click('#start'); await p.waitForFunction(() => window.karambol?.race?.t > .3, null, { timeout: 25000 }); console.log('ready', Date.now() - t0, 'ms');
  for (const [n, f] of at.entries()) {
    await p.evaluate(f => { const r = karambol.race, t = r.tr, i = Math.floor(f * t.N) % t.N, b = r.me.b, h = Math.atan2(t.TX[i], t.TZ[i]); Object.assign(b, { x: t.X[i], y: t.Y[i], z: t.Z[i], h, vx: Math.sin(h) * 28, vz: Math.cos(h) * 28, w: 0, spin: 0, i }); r.me.prev = { ...b }; r.camH = h; r.camY = b.y; r.me.hp = 999; }, +f);
    await p.waitForTimeout(260); await p.screenshot({ path: `${out}/${id}-at${n}.png` });
  }
  console.log(await p.evaluate(() => { const i = karambol.renderer.info; return { tri: i.render.triangles, calls: i.render.calls, tex: i.memory.textures, phi: karambol.race.world.S.phi, el: karambol.race.world.S.el }; }));
} catch (e) { console.log(String(e).slice(0, 400)); await p.screenshot({ path: `${out}/fail.png` }); }
console.log([...log].join('\n')); await b.close();
