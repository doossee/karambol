// The icon and the version data of a Windows program: node resources.js in.exe out.exe icon.ico Name 2026.12.31.5
// bun can write them only on Windows. It is done to bun's own program before the game goes in: the new resources take the place of the old ones in
// the same section, so nothing else in the file moves.
import fs from 'node:fs'; import { pathToFileURL } from 'node:url';

const ICON = 3, GROUP = 14, VERSION = 16, MANIFEST = 24, ENGLISH = 1033, up = (n, k) => Math.ceil(n / k) * k;
const u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((n, i) => b.writeUInt16LE(n, i * 2)); return b; };
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((n, i) => b.writeUInt32LE(n >>> 0, i * 4)); return b; };
const pad = b => Buffer.concat([b, Buffer.alloc(up(b.length, 4) - b.length)]);

// Where the parts of the file lie that matter here.
function layout(exe) {
  const pe = exe.readUInt32LE(60), opt = pe + 24, first = opt + exe.readUInt16LE(pe + 20);
  if (exe.toString('latin1', pe, pe + 4) !== 'PE\0\0' || exe.readUInt16LE(opt) !== 0x20b) throw new Error('not a 64-bit Windows program');
  const at = opt + 112 + 2 * 8, va = exe.readUInt32LE(at); // the third entry of the table of data: resources
  for (let s = first; s < first + 40 * exe.readUInt16LE(pe + 6); s += 40) if (exe.readUInt32LE(s + 12) === va) return { opt, at, va, raw: exe.readUInt32LE(s + 20), room: exe.readUInt32LE(s + 16) };
  throw new Error('no section with resources');
}
// All resources as { type, id, lang, data }. Named ones do not occur here.
export function read(exe) {
  const { va, raw } = layout(exe), out = [];
  const walk = (at, way) => {
    const n = exe.readUInt16LE(raw + at + 12) + exe.readUInt16LE(raw + at + 14);
    for (let i = 0; i < n; i++) {
      const e = raw + at + 16 + i * 8, id = exe.readUInt32LE(e), to = exe.readUInt32LE(e + 4);
      if (to >>> 31) walk(to & 0x7fffffff, [...way, id]);
      else { const p = exe.readUInt32LE(raw + to) - va + raw; out.push({ type: way[0], id: way[1], lang: id, data: Buffer.from(exe.subarray(p, p + exe.readUInt32LE(raw + to + 4))) }); }
    }
  };
  walk(0, []); return out;
}
// The section: three levels of folders (type, id, language), then the entries, then the data.
function tree(list, va) {
  const group = (a, k) => [...Map.groupBy(a, r => r[k])].sort((x, y) => x[0] - y[0]), types = group(list, 'type');
  const sorted = types.flatMap(([, a]) => group(a, 'id').flatMap(([, b]) => b.sort((x, y) => x.lang - y.lang)));
  const folder = n => 16 + 8 * n, ids = types.map(([, a]) => group(a, 'id'));
  let next = folder(types.length); const seat = n => { const at = next; next += folder(n); return at; };
  const second = ids.map(a => seat(a.length)), third = ids.map(a => a.map(([, b]) => seat(b.length))), entries = next;
  let data = up(entries + 16 * sorted.length, 16); const spots = sorted.map(r => { const at = data; data = up(at + r.data.length, 16); return at; });
  const out = Buffer.alloc(data);
  const write = (at, rows, deep) => { out.writeUInt16LE(rows.length, at + 14); rows.forEach(([id, to], i) => { out.writeUInt32LE(id, at + 16 + i * 8); out.writeUInt32LE((deep ? to | 0x80000000 : to) >>> 0, at + 20 + i * 8); }); };
  write(0, types.map(([t], i) => [t, second[i]]), true);
  ids.forEach((a, i) => { write(second[i], a.map(([id], j) => [id, third[i][j]]), true); a.forEach(([, b], j) => write(third[i][j], b.map(r => [r.lang, entries + 16 * sorted.indexOf(r)]))); });
  sorted.forEach((r, i) => { u32(va + spots[i], r.data.length).copy(out, entries + 16 * i); r.data.copy(out, spots[i]); });
  return out;
}
// A picture of the .ico file each, and the list of them: the same head, with an id in the place of the address.
function icons(ico) {
  const n = ico.readUInt16LE(4), rows = Array.from({ length: n }, (_, i) => ico.subarray(6 + 16 * i, 22 + 16 * i));
  return [...rows.map((r, i) => ({ type: ICON, id: i + 1, lang: ENGLISH, data: ico.subarray(r.readUInt32LE(12), r.readUInt32LE(12) + r.readUInt32LE(8)) })),
    { type: GROUP, id: 1, lang: ENGLISH, data: Buffer.concat([ico.subarray(0, 6), ...rows.map((r, i) => Buffer.concat([r.subarray(0, 12), u16(i + 1)]))]) }];
}
function version(name, numbers) {
  const wide = s => Buffer.from(s + '\0', 'utf16le');
  // Length, length of the value (in letters for a text), whether it is a text, key, value, children.
  const node = (key, value, text, children = []) => {
    const body = Buffer.concat([pad(Buffer.concat([Buffer.alloc(6), wide(key)])), value]);
    const all = children.reduce((a, c) => Buffer.concat([pad(a), c]), body);
    u16(all.length, text ? value.length / 2 : value.length, +text).copy(all); return all;
  };
  const [a, b, c, d] = numbers, high = a << 16 | b, low = c << 16 | d, v = numbers.join('.'), none = Buffer.alloc(0);
  const fixed = u32(0xfeef04bd, 0x10000, high, low, high, low, 0x3f, 0, 0x40004, 1, 0, 0, 0);
  const words = { ProductName: name, FileDescription: name, InternalName: name, OriginalFilename: name + '.exe', FileVersion: v, ProductVersion: v };
  return { type: VERSION, id: 1, lang: ENGLISH, data: node('VS_VERSION_INFO', fixed, false, [
    node('StringFileInfo', none, true, [node('040904B0', none, true, Object.entries(words).map(([k, s]) => node(k, wide(s), true)))]),
    node('VarFileInfo', none, true, [node('Translation', u16(ENGLISH, 1200), false)])]) };
}
export function dress(exe, ico, name, numbers) {
  const { opt, at, va, raw, room } = layout(exe), cert = opt + 112 + 4 * 8;
  const made = tree([...icons(ico), version(name, numbers), ...read(exe).filter(r => r.type === MANIFEST)], va);
  if (made.length > room) throw new Error(`the resources take ${made.length} bytes, there is room for ${room}`);
  // The signature of bun's makers is not true any more: it lies at the end of the file.
  const signed = exe.readUInt32LE(cert), out = Buffer.from(signed ? exe.subarray(0, signed) : exe);
  u32(0, 0).copy(out, cert); u32(0).copy(out, opt + 64); // no signature, no checksum
  // The section keeps its size: Windows does not start a program with a gap between two sections.
  out.fill(0, raw, raw + room); made.copy(out, raw); u32(made.length).copy(out, at + 4);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [, , from, to, ico, name, v] = process.argv;
  fs.writeFileSync(to, dress(fs.readFileSync(from), fs.readFileSync(ico), name, v.split('.').map(Number)));
}
