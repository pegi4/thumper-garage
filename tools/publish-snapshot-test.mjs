import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { audit, auditSite, copyPublic, eligible } from './publish-snapshot.mjs';

for (const name of [
  '.env', 'tools/.env.local.js', 'src/../other.js', 'src/.t3/' + 'userdata/cache.json',
  'src/auth.json', 'tools/credentials.json', 'tools/model-evidence.json', 'tools/private/key.json',
  'research/other/tomos/text/scan.md', 'research/test/fiche/parts.json', 'research/tomos/apn/photo.JPG',
  'research/tomos/automatic_a3/build_tmp/699628.raw', 'research/sub/backup/file.py',
  'reference/motor.png', 'public/sound-refs/private.wav', 'public/attachment.json',
]) assert.equal(eligible(name), false, name);
for (const name of ['src/main.js', 'src/styles.css', 'package.json', 'tools/checkpoint.mjs',
  'research/tomos/apn/ENVELOPE.md', 'research/bmw-f900xr/parts.json', 'public/models/dr650se.glb'])
  assert.equal(eligible(name), true, name);
assert.throws(() => audit('src/app.js', Buffer.from('sk-' + 'x'.repeat(40))), /credential/);
assert.throws(() => audit('README.md', Buffer.from('/' + 'home' + '/example/secret')), /Local path/);
assert.throws(() => audit('public/sound-refs/automatic.ogg', Buffer.from('unexpected replacement')), /Unreviewed/);
assert.throws(() => audit('extra.json', Buffer.from([0])), /binary/);
const dir = mkdtempSync(join(tmpdir(), 'public-filter-'));
try {
  const dst = join(dir, 'result');
  const src = join(dir, 'src');
  mkdirSync(src);
  writeFileSync(join(src, 'index.html'), 'public');
  writeFileSync(join(src, '.env'), 'fixture');
  assert.deepEqual(copyPublic(src, dst), { copied: 1, filtered: 1 });
  assert.equal(existsSync(join(dst, '.env')), false);
  assert.throws(() => copyPublic(src, dst), /new/);
  assert.equal(auditSite(dst), 1);
  symlinkSync(join(src, '.env'), join(dst, 'download.js'));
  assert.throws(() => auditSite(dst), /link/);
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log('Publication filter, clip fingerprints, site audit and private-path tests passed');
