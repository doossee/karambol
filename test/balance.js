// Solo laps of every car on every track, then mixed combat races.
import { World } from '../public/shared/world.js'; import { TRACKS, getTrack, gridSlot } from '../public/shared/tracks.js'; import { CARS } from '../public/shared/cars.js';
import { newBody, stepCar, botDrive, DT } from '../public/shared/physics.js';
const races = +(process.argv[2] || 12), sum = {}, rows = [];
for (const t of TRACKS) {
  const tr = getTrack(t.id), row = { track: t.id };
  for (const s of CARS) {
    const c = newBody(gridSlot(tr, 0)); let lap = -1, last = c.i, time = 0, at = 0, wall = 0;
    while (lap < 2 && time < 200) { stepCar(c, s, botDrive(c, s, tr, 0), DT, tr); time += DT; if (c.hitWall > 6) wall++; if (last > tr.N * .75 && c.i < tr.N * .25) { lap++; if (lap === 1) at = time; } last = c.i; }
    row[s.id] = +(time - at).toFixed(1); if (wall) row[s.id] += ''; (sum[s.id] ||= []).push(time - at);
  }
  rows.push(row);
}
console.table(rows);
const pos = Object.fromEntries(CARS.map(c => [c.id, []])), wr = {};
for (let r = 0; r < races; r++) for (const t of TRACKS) {
  const order = [...CARS].sort(() => Math.random() - .5), w = new World({ track: t.id, laps: 3, players: order.map((c, i) => ({ id: i + 1, name: c.name, car: c.id, bot: true })) });
  while (!w.over && w.t < 400) { w.tick(); for (const e of w.drain()) if (e.k === 'wreck') wr[w.car(e.id).spec.id] = (wr[w.car(e.id).spec.id] || 0) + 1; }
  if (!w.over) console.log('NOT FINISHED', t.id, w.cars.filter(c => !c.done).map(c => c.spec.id + ':' + c.lap));
  w.results().forEach(x => pos[x.car].push(x.pos));
}
const avgT = CARS.map(c => sum[c.id].reduce((a, b) => a + b) / TRACKS.length), m = avgT.reduce((a, b) => a + b) / 8;
console.table(CARS.map((c, i) => ({ car: c.id, soloLap: +avgT[i].toFixed(2), vsMean: ((avgT[i] / m - 1) * 100).toFixed(1) + '%', racePos: +(pos[c.id].reduce((a, b) => a + b, 0) / pos[c.id].length).toFixed(2), wins: pos[c.id].filter(p => p === 1).length, wrecks: +((wr[c.id] || 0) / (races * 8)).toFixed(2) })));
