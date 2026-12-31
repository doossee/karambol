// The addresses at which the devices of friends in the same network reach this computer.
import os from 'node:os'; import dgram from 'node:dgram';

const VIRTUAL = /bridge|docker|veth|utun|tun|tap|vmnet|virtual|vEthernet|vbox|virbr|br-|wsl/i;
// The address with which this computer goes out, '' without a network. Nothing is sent: a UDP socket that connects only looks up the route.
const wayOut = () => new Promise(done => {
  const s = dgram.createSocket('udp4');
  s.on('error', () => done('')); s.connect(9, '192.0.2.1', e => done(e ? '' : s.address().address));
  setTimeout(() => { done(''); s.close(); }, 500);
});
// The way out comes first. A card of a program (Docker, VPN, VM) leads to no friend and counts only when there is no other and the way out goes
// through it, as with a switch of Hyper-V. A VPN that takes the whole way out has no hardware address: it counts only when it is all there is.
export const addresses = async (cards = os.networkInterfaces(), way = wayOut) => {
  const all = Object.entries(cards).flatMap(([name, list]) => list.map(a => ({ name, ...a }))).filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254'));
  const real = all.filter(a => !VIRTUAL.test(a.name)), out = await way(), rank = a => a.address !== out ? 1 : a.mac === '00:00:00:00:00:00' ? 2 : 0;
  const found = (real.length ? real : all.filter(a => rank(a) === 0)).sort((a, b) => rank(a) - rank(b));
  return found.filter((a, i) => !i || rank(a) < 2).map(a => a.address);
};
