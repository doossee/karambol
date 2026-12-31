// Makes the models of public/models small for the way over the internet, without any loss: triangles and corners are put in the order in which
// the graphics card reads them, then packed (EXT_meshopt_compression). Run it after every build of a model:
//   npm i --no-save meshoptimizer && node art/pack.mjs public/models/*.glb
import fs from 'node:fs';
import { MeshoptEncoder as M } from 'meshoptimizer';

const EXT = 'EXT_meshopt_compression';
const four = n => n + 3 & ~3;

function read(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12);
  return { json: JSON.parse(b.subarray(20, 20 + n).toString()), bin: b.subarray(28 + n) };
}
function write(file, json, parts) {
  const bin = Buffer.concat(parts), text = Buffer.from(JSON.stringify(json)), head = Buffer.alloc(20), mid = Buffer.alloc(8);
  const body = Buffer.concat([text, Buffer.alloc(four(text.length) - text.length, ' ')]);
  head.write('glTF');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + body.length + bin.length, 8);
  head.writeUInt32LE(body.length, 12);
  head.write('JSON', 16);
  mid.writeUInt32LE(bin.length, 0);
  mid.write('BIN\0', 4);
  fs.writeFileSync(file, Buffer.concat([head, body, mid, bin]));
}

// Blender's scripts give every list of numbers a view of its own; nothing is shared.
function pack({ json, bin }) {
  const parts = [];
  let at = 0, loose = 0;
  const put = (a, data, count, stride, mode) => {
    const v = json.bufferViews[a.bufferView], raw = new Uint8Array(data.buffer, data.byteOffset, count * stride), b = Buffer.from(M.encodeGltfBuffer(raw, count, stride, mode));
    v.extensions = { [EXT]: { buffer: 0, byteOffset: at, byteLength: b.length, byteStride: stride, count, mode } };
    Object.assign(v, { buffer: 1, byteOffset: loose, byteLength: raw.length });
    parts.push(b, Buffer.alloc(four(b.length) - b.length));
    at += four(b.length);
    loose += four(raw.length);
    a.count = count;
  };
  const view = a => {
    const { byteOffset = 0, byteLength, byteStride } = json.bufferViews[a.bufferView];
    return [bin.subarray(byteOffset + (a.byteOffset || 0), byteOffset + byteLength), byteStride];
  };
  for (const { primitives } of json.meshes)
    for (const p of primitives) {
      const ix = json.accessors[p.indices], [from] = view(ix), list = new Uint32Array(ix.count);
      for (let i = 0; i < ix.count; i++)
        list[i] = ix.componentType === 5123 ? from.readUInt16LE(i * 2) : from.readUInt32LE(i * 4);
      const [remap, count] = M.reorderMesh(list, true, true);
      for (const i of Object.values(p.attributes)) {
        const a = json.accessors[i], [src, stride] = view(a), out = new Uint8Array(count * stride);
        for (let k = 0; k < a.count; k++)
          if (remap[k] !== 0xffffffff)
            out.set(src.subarray(k * stride, k * stride + stride), remap[k] * stride);
        put(a, out, count, stride, 'ATTRIBUTES');
      }
      ix.componentType = count > 65535 ? 5125 : 5123;
      put(ix, count > 65535 ? list : Uint16Array.from(list), list.length, count > 65535 ? 4 : 2, 'TRIANGLES');
    }
  json.buffers = [{ byteLength: at }, { byteLength: loose, extensions: { [EXT]: { fallback: true } } }];
  for (const k of ['extensionsUsed', 'extensionsRequired'])
    json[k] = [...json[k] || [], EXT];
  return parts;
}

await M.ready;
for (const file of process.argv.slice(2)) {
  const g = read(file), was = fs.statSync(file).size;
  if (g.json.extensionsUsed?.includes(EXT))
    continue;
  write(file, g.json, pack(g));
  console.log(file, (was / 1e6).toFixed(2), '->', (fs.statSync(file).size / 1e6).toFixed(2), 'MB');
}
