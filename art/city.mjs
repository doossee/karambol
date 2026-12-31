// Turns OpenStreetMap buildings into public/models/city-<id>.bin.
//   python3 art/fetch_places.py   once, downloads them
//   node art/city.mjs [id ...]
// Data: OpenStreetMap contributors, ODbL 1.0; the .bin files are a derived database under the same licence.
// Format, Int16: [points, base, height, look, x0, z0, x1, z1, ...] per building; lengths in 0.1 m, look = 0..999 from the id.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { getTrack, TRACKS } from '../public/shared/tracks.js';
const DIR = path.dirname(fileURLToPath(import.meta.url)), rad = Math.PI / 180;
// at: latitude, longitude of the landmark; to: where it stands in the game; up: bearing that points to -z.
// clear: room for the landmark; row: depth of the row of houses the game puts beside the road; low..high: height when none is given.
const C = {
  samarkand: { at: [39.6547, 66.9758], to: [75, -45], up: 180, clear: 100, row: 24, low: 3.6, high: 7 },
  paris: { at: [48.85837, 2.29448], to: [-35, 42], up: 315, clear: 70, row: 32, low: 16, high: 23, keep: (x, z) => z > -128 || z < -228 },
  dubai: { at: [25.19716, 55.27411], to: [-8, -22], up: 315, clear: 60, row: 36, low: 9, high: 30, keep: (x, z) => z < -150 },
  tokyo: { at: [35.65858, 139.74543], to: [-12, -10], up: 0, clear: 48, row: 24, low: 9, high: 32 },
  newyork: { at: [40.74844, -73.98566], to: [186, 92], up: 29, clear: 60, row: 30, low: 14, high: 50 },
  rio: { at: [-22.949, -43.1835], to: [0, 0], up: 270, clear: 0, row: 16, low: 4, high: 12, keep: (x, z) => z < 150 },
};
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const mean = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
// Drops points that move the outline by less than e metres.
function thin(p, e) { for (let go = true; go && p.length > 3;) { go = false; let best = e, at = -1; for (let i = 0; i < p.length; i++) { const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-6, d = Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l; if (d < best) { best = d; at = i; } } if (at >= 0) { p.splice(at, 1); go = true; } } return p; }

for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(C)) {
  const c = C[id], tr = getTrack(id), D = JSON.parse(fs.readFileSync(`${DIR}/geo/osm/${id}.json`)).elements, s = Math.sin(c.up * rad), k = Math.cos(c.up * rad), my = 110950, mx = 111320 * Math.cos(c.at[0] * rad);
  const flat = g => g.map(q => { const e = (q.lon - c.at[1]) * mx, n = (q.lat - c.at[0]) * my; return [c.to[0] + e * k - n * s, c.to[1] - e * s - n * k]; });
  const road = p => { let b = 1e18; for (let i = 0; i < p.length; i++) { const a = p[i], q = p[(i + 1) % p.length], m = Math.max(1, Math.ceil(Math.hypot(a[0] - q[0], a[1] - q[1]) / 8)); for (let t = 0; t < m; t++) { const x = a[0] + (q[0] - a[0]) * t / m, z = a[1] + (q[1] - a[1]) * t / m; for (let j = 0; j < tr.N; j += 2) { const d = (tr.X[j] - x) ** 2 + (tr.Z[j] - z) ** 2; if (d < b) b = d; } } } return Math.sqrt(b); };
  const all = [];
  for (const e of D) { const t = e.tags || {}, rings = e.type === 'way' ? [e.geometry] : (e.members || []).filter(m => m.role === 'outer' && m.geometry).map(m => m.geometry); for (const g of rings) { if (!g || g.length < 4) continue; const a = g[0], b = g.at(-1); if (a.lat !== b.lat || a.lon !== b.lon) continue; const p = flat(g.slice(0, -1)); all.push({ id: e.id, t, p, part: !!t['building:part'] && !t.building, a: Math.abs(area(p)), m: mean(p) }); } }
  // An outline that is described by its parts is left out.
  const parts = all.filter(b => b.part); for (const b of all) if (!b.part) { const sum = parts.reduce((q, r) => q + (Math.hypot(r.m[0] - b.m[0], r.m[1] - b.m[1]) < Math.sqrt(b.a) * 1.6 && inside(b.p, r.m[0], r.m[1]) ? r.a : 0), 0); b.split = sum > b.a * .55; }
  const out = [], stat = { n: 0, tall: 0, near: 0 }; let far = 0;
  for (const b of all) {
    if (b.split || b.a < 28 || b.t.location === 'underground') continue; if (c.keep && !b.p.every(q => c.keep(...q))) continue; if (Math.hypot(b.m[0] - c.to[0], b.m[1] - c.to[1]) < c.clear && c.clear) continue;
    const rnd = (Math.imul(b.id % 2147483647, 2654435761) >>> 0) / 4294967296, lv = num(b.t['building:levels']), base = num(b.t.min_height) ?? (num(b.t['building:min_level']) ?? 0) * 3.3; let h = num(b.t.height) ?? (lv ? lv * (id === 'paris' ? 3.25 : 3.4) + 1 : null);
    if (h == null) { const big = Math.min(1, b.a / 900); h = c.low + (c.high - c.low) * (rnd ** 1.6 * .6 + big * .4); if (b.a < 60) h = Math.min(h, c.low); } if (h - base < 2) continue;
    const R = Math.hypot(...b.m); if (R > 420 && h < 9 && id !== 'samarkand' && id !== 'rio') continue; if (R > 1250 && h < 24) continue; if (R > 900 && id === 'samarkand' && b.a < 90) continue;
    const d = road(b.p); if (d < tr.wall + 6.5 + c.row || inside(b.p, tr.X[0], tr.Z[0])) continue; far = Math.max(far, R);
    let p = thin(b.p.map(q => [...q]), R > 700 ? 1.6 : .7); if (p.length < 3 || p.length > 60 || p.some(q => Math.max(Math.abs(q[0]), Math.abs(q[1])) > 3200)) continue; if (area(p) < 0) p.reverse();
    out.push(p.length, Math.round(base * 10), Math.round(h * 10), rnd * 1000 | 0, ...p.flat().map(v => Math.round(v * 10))); stat.n++; if (h > 60) stat.tall++; if (d < 120) stat.near++;
  }
  const f = `${DIR}/../public/models/city-${id}.bin`; fs.writeFileSync(f, Buffer.from(Int16Array.from(out).buffer)); console.log(id, stat, 'reach', far | 0, (out.length * 2 / 1024 | 0) + ' KB');
}
