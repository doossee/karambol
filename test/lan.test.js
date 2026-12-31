import test from 'node:test'; import assert from 'node:assert/strict'; import { addresses } from '../lan.js';
const v4 = (address, internal = false) => ({ address, family: 'IPv4', internal }), v6 = address => ({ address, family: 'IPv6', internal: false }), way = out => async () => out;
const LOOP = [v4('127.0.0.1', true)], BRIDGES = { bridge100: [v4('192.168.139.3')], bridge101: [v4('192.168.117.1')], utun4: [v6('fe80::4'), v4('10.8.0.2')] };

test('a friend is shown the card of the network, not those of programs, also while a VPN is on', async () => {
  for (const out of ['192.168.100.116', '10.8.0.2', '']) assert.deepEqual(await addresses({ lo0: LOOP, ...BRIDGES, en0: [v6('fe80::1'), v4('192.168.100.116')] }, way(out)), ['192.168.100.116']);
});
test('a computer without a network shows no address', async () => {
  assert.deepEqual(await addresses({ lo0: LOOP, ...BRIDGES }, way('')), []);
  assert.deepEqual(await addresses({ lo0: LOOP, en0: [v4('169.254.7.7')] }, way('')), []);
  assert.deepEqual(await addresses({}, way('0.0.0.0')), []);
});
test('a virtual card counts when it is the only way out', async () => {
  const windows = { 'Loopback Pseudo-Interface 1': LOOP, 'vEthernet (WSL)': [v4('172.29.0.1')], 'vEthernet (Switch)': [v4('192.168.1.20')] };
  assert.deepEqual(await addresses(windows, way('192.168.1.20')), ['192.168.1.20']);
});
test('the way out comes first', async () => {
  const windows = { 'Ethernet 3': [v4('192.168.56.1')], 'Беспроводная сеть': [v4('192.168.1.5')], 'Подключение по локальной сети* 2': [v4('192.168.137.1')] };
  assert.deepEqual(await addresses(windows, way('192.168.1.5')), ['192.168.1.5', '192.168.56.1', '192.168.137.1']);
  assert.deepEqual(await addresses(windows, way('')), ['192.168.56.1', '192.168.1.5', '192.168.137.1']);
});
test('a VPN that takes the whole way out does not push itself before the network', async () => {
  const vpn = address => [{ ...v4(address), mac: '00:00:00:00:00:00' }], wifi = [{ ...v4('192.168.1.5'), mac: 'a4:83:e7:01:02:03' }];
  assert.deepEqual(await addresses({ AmneziaVPN: vpn('10.8.1.2'), 'Беспроводная сеть': wifi }, way('10.8.1.2')), ['192.168.1.5']);
  assert.deepEqual(await addresses({ wlp2s0: wifi, wg0: vpn('10.8.0.2') }, way('10.8.0.2')), ['192.168.1.5']);
  assert.deepEqual(await addresses({ Tailscale: vpn('100.64.0.7'), 'Беспроводная сеть': wifi }, way('192.168.1.5')), ['192.168.1.5', '100.64.0.7']);
  assert.deepEqual(await addresses({ lo0: LOOP, ...BRIDGES, utun4: vpn('10.8.0.2') }, way('10.8.0.2')), []);
  assert.deepEqual(await addresses({ ppp0: vpn('93.184.216.7') }, way('93.184.216.7')), ['93.184.216.7']);
});
test('this computer answers in time', async () => {
  const t = performance.now(), found = await addresses();
  assert.ok(performance.now() - t < 1000); for (const a of found) assert.match(a, /^\d+(\.\d+){3}$/);
});
