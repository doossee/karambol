import test from 'node:test'; import assert from 'node:assert/strict';
import { ACTIONS, activePad, assign, clean, defaults, keyName, Keys } from '../public/client/keys.js';
const all = m => Object.values(m).flatMap(a => a.keys).filter(Boolean);
test('arrows hold the weapon cross, letters drive', () => { const d = defaults(); assert.deepEqual(['fire', 'back', 'drop', 'next'].map(a => d[a].keys[0]), ['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft']); assert.deepEqual(['gas', 'brake', 'left', 'right'].map(a => d[a].keys[0]), ['KeyW', 'KeyS', 'KeyA', 'KeyD']); });
test('no key does two things, in both ready layouts', () => { for (const s of [false, true]) { const k = all(defaults(s)); assert.equal(new Set(k).size, k.length); const p = Object.values(defaults(s)).map(a => a.pad).filter(b => b >= 0); assert.equal(new Set(p).size, p.length); } });
test('a taken key changes places with the old one', () => { const m = assign(defaults(), 'fire', 0, 'KeyW'); assert.equal(m.fire.keys[0], 'KeyW'); assert.equal(m.gas.keys[0], 'ArrowUp'); assert.equal(new Set(all(m)).size, all(m).length); });
test('a free key replaces, an empty one clears, the source map stays as it was', () => { const d = defaults(), m = assign(d, 'fire', 0, 'KeyE'); assert.equal(m.fire.keys[0], 'KeyE'); assert.equal(d.fire.keys[0], 'ArrowUp'); assert.equal(assign(m, 'fire', 0, '').fire.keys[0], ''); assert.equal(assign(d, 'fire', 'pad', 7).gas.pad, 3); });
test('a damaged or old saved layout still gives every action once', () => {
  for (const bad of [null, 5, 'x', {}, { gas: 1 }, { gas: { keys: ['Escape', 'KeyW'], pad: 99 }, fire: { keys: ['KeyW', 'KeyW'] }, extra: { keys: ['KeyZ'] } }]) { const m = clean(bad); assert.deepEqual(Object.keys(m).sort(), ACTIONS.map(a => a.id).sort()); assert.equal(new Set(all(m)).size, all(m).length); assert.ok(!all(m).includes('Escape')); }
  const mine = assign(defaults(), 'drop', 0, 'KeyX'); assert.deepEqual(clean(JSON.parse(JSON.stringify(mine))), mine);
});
test('a layout saved with the old sides changes them once, a player who wants them back keeps them', () => {
  const memory = o => ({ o, get(k, d) { return this.o[k] ?? d; }, set(k, v) { this.o[k] = structuredClone(v); } }), old = assign(assign(defaults(), 'drop', 0, 'ArrowLeft'), 'gas', 0, 'KeyE');
  Object.assign(old.drop, { pad: 2 }); Object.assign(old.next, { pad: 1 }); const s = memory({ keys: old }), k = new Keys(s);
  assert.equal(k.action('ArrowLeft'), 'next'); assert.equal(k.action('ArrowRight'), 'drop'); assert.equal(k.action('KeyE'), 'gas'); assert.deepEqual([k.map.next.pad, k.map.drop.pad], [2, 1]);
  k.save(assign(k.map, 'drop', 0, 'ArrowLeft')); assert.equal(new Keys(s).action('ArrowLeft'), 'drop');
  const mine = memory({ keys: assign(old, 'drop', 0, 'KeyQ') }); assert.equal(new Keys(mine).action('KeyQ'), 'drop'); assert.equal(new Keys(memory({})).action('ArrowLeft'), 'next');
});
test('keys have readable names', () => { assert.equal(keyName('KeyW'), 'W'); assert.equal(keyName('ArrowUp'), '↑'); assert.equal(keyName('Digit4'), '4'); assert.equal(keyName('Numpad8'), 'Num 8'); assert.equal(keyName(''), '–'); });
test('of two pads the one in the hands works', () => {
  const pad = index => ({ index, connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0 })) }), all = [pad(0), null, pad(2)];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => all } });
  assert.equal(activePad().index, 0); all[2].buttons[7].value = 1; assert.equal(activePad().index, 2); all[2].buttons[7].value = 0; assert.equal(activePad().index, 2);
  all[0].axes[0] = -.9; assert.equal(activePad().index, 0); all[0] = all[2] = null; assert.equal(activePad(), undefined);
});
