// Pin the reviewed binary assets that tools/publish-snapshot.mjs lets out. Without arguments this refreshes the
// hashes of the listed files. A new file joins the list only when named, after its source and licence are recorded.
//   node tools/public-asset-hashes.mjs [src/path/new-file.webp ...]
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const file = 'tools/public-asset-hashes.json';
const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const hashes = {};
for (const name of [...new Set([...Object.keys(old), ...process.argv.slice(2)])].sort()) {
  if (!/^(?:src|tools)\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/.test(name)) throw Error('Use a path relative to the project root: ' + name);
  hashes[name] = createHash('sha256').update(readFileSync(name)).digest('hex');
  if (hashes[name] !== old[name]) console.log(old[name] ? 'changed' : 'added', name);
}
writeFileSync(file, JSON.stringify(hashes, null, 2) + '\n');
