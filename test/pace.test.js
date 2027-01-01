import test from 'node:test'; import assert from 'node:assert/strict'; globalThis.document ??= { hidden: false }; const { Pace } = await import('../public/client/pace.js');
// A machine that needs ms(sharp) for a picture; cap: pictures a second at most. Returns the sharpness after so many seconds.
const drive = (p, secs, ms, cap = 60) => { for (let t = 0; t < secs;) { const dt = Math.max(1 / cap, ms(p.sharp) / 1000); t += dt; p.tick(dt); } return p.sharp; };
test('a slow machine gets a coarser picture within four seconds, and the next race there begins with it', () => {
  const p = new Pace(3, true); p.start(1.6, 'newyork'); const ms = s => 8 + 7 * s * s; drive(p, 4, ms); assert.ok(ms(p.sharp) < 18.5, 'sharp ' + p.sharp); const s = drive(p, 5, ms); p.start(1.6, 'alps'); assert.equal(p.sharp, 1.6); p.start(1.6, 'newyork'); assert.equal(p.sharp, s);
});
test('a fast one goes up to the pixels of its screen, slowly', () => { const p = new Pace(3, true); p.start(1.4, 'a'); assert.equal(drive(p, 5, () => 5), 1.4); assert.equal(drive(p, 80, () => 5), 2); });
test('a phone that shows 30 pictures a second to save its battery keeps its sharpness', () => { const p = new Pace(3, true); p.start(1.4, 'a'); drive(p, 10, () => 5, 30); assert.equal(p.sharp, 1.4); drive(p, 5, s => 25 + 25 * s, 30); assert.ok(p.sharp < 1.4); });
test('never below the least that can be read', () => { const p = new Pace(3, true); p.start(1.4, 'a'); let least = 9; for (let i = 0; i < 900; i++) { p.tick(.02 + .03 * p.sharp); least = Math.min(least, p.sharp); } assert.ok(least >= .8); assert.equal(new Pace(2).low, 1); });
