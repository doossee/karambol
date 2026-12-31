// Writes .build/assets.js and .build/main.js: every file of public/ goes into the program as it is, and the program reads it from its own body.
import fs from 'node:fs'; import path from 'node:path';
const files = fs.readdirSync('public', { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.join(f.parentPath, f.name).split(path.sep).join('/')).filter(f => !f.includes('/.')).sort();
fs.mkdirSync('.build', { recursive: true });
fs.writeFileSync('.build/assets.js', files.map((f, i) => `import f${i} from ${JSON.stringify('../' + f)} with { type: 'file' };\n`).join('')
  + `const A = {${files.map((f, i) => `${JSON.stringify(f.slice(6))}: f${i}`).join(', ')}};\n`
  + 'globalThis.KARAMBOL_ASSETS = Object.fromEntries(Object.entries(A).map(([k, v]) => [k, () => Bun.file(v).arrayBuffer()]));\n');
fs.writeFileSync('.build/main.js', 'import "./assets.js";\nimport "../server.js";\n');
