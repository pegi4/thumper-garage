import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, existsSync, readFileSync, readdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';
import { audit, auditAssets, auditSite, copyPublic, eligible } from './publish-snapshot.mjs';
import { BIKES } from '../src/bikes/registry.js';

for (const name of [
  '.env', 'tools/.env.local.js', 'src/../other.js', 'src/.t3/' + 'userdata/cache.json',
  'src/auth.json', 'tools/credentials.json', 'tools/model-evidence.json', 'tools/private/key.json',
  'research/other/tomos/text/scan.md', 'research/test/fiche/parts.json', 'research/tomos/apn/photo.JPG',
  'research/tomos/automatic_a3/build_tmp/699628.raw', 'research/sub/backup/file.py',
  'reference/motor.png', 'public/sound-refs/private.wav', 'public/attachment.json',
  'other.html', 'src/forest/assets/unlisted.webp', 'src/forest/assets/unlisted.bin', 'src/forest/env.bin',
]) assert.equal(eligible(name), false, name);
for (const name of ['index.html', 'forest.html', 'src/main.js', 'src/styles.css', 'package.json', 'tools/checkpoint.mjs',
  'research/tomos/apn/ENVELOPE.md', 'research/bmw-f900xr/parts.json', 'public/models/dr650se.glb'])
  assert.equal(eligible(name), true, name);
assert.throws(() => audit('src/app.js', Buffer.from('sk-' + 'x'.repeat(40))), /credential/);
assert.throws(() => audit('README.md', Buffer.from('/' + 'home' + '/example/secret')), /Local path/);
assert.throws(() => audit('public/sound-refs/automatic.ogg', Buffer.from('unexpected replacement')), /Unreviewed/);
assert.throws(() => audit('extra.json', Buffer.from([0])), /binary/);
const previews = JSON.parse(readFileSync('tools/bike-preview-hashes.json', 'utf8'));
assert.deepEqual(Object.keys(previews).sort(), BIKES.map(b => b.id).sort());
assert.equal(new Set(Object.values(previews)).size, BIKES.length);
for (const { id } of BIKES) {
  const name = 'bikes/' + id + '.webp';
  const image = readFileSync('public/' + name);
  assert.equal(eligible('public/' + name), true);
  audit('public/' + name, image);
  audit(name, image);
  assert.throws(() => audit(name, Buffer.from('replacement')), /Unreviewed/);
  assert.throws(() => audit('uploads/' + name, image), /Unreviewed/);
}
assert.equal(eligible('public/bikes/unreviewed.webp'), false);
assert.equal(eligible('public/bikes/xr650r.png'), false);
// the link preview picture passes only as the exact reviewed render, at its one path
const link = readFileSync('public/og.jpg');
assert.equal(eligible('public/og.jpg'), true);
audit('public/og.jpg', link);
audit('og.jpg', link);
assert.throws(() => audit('og.jpg', Buffer.from('replacement')), /Unreviewed/);
assert.throws(() => audit('photos/og.jpg', link), /Unreviewed/);
assert.equal(eligible('public/other.jpg'), false);
assert.equal(eligible('src/og.jpg'), false);
// Pictures and models of the two rides and the rider body: exact path and content, in the source and in the built site.
const assets = JSON.parse(readFileSync('tools/public-asset-hashes.json', 'utf8'));
const textures = Object.keys(assets).filter(n => n.startsWith('src/'));
const built = n => 'assets/' + basename(n, extname(n)) + '-Ab_9-xYz' + extname(n);
const world = textures.filter(n => n.startsWith('src/sim/world/assets/')), forest = textures.filter(n => n.startsWith('src/forest/assets/'));
assert.equal(world.length + forest.length, textures.length);
const flip = data => { const copy = Buffer.from(data); copy[copy.length >> 1] ^= 1; return copy; };
assert.deepEqual(world.map(n => basename(n)).sort(),
  readdirSync('src/sim/world/assets').filter(n => n.endsWith('.webp')).sort());
assert.deepEqual(forest.map(n => basename(n)).sort(),
  readdirSync('src/forest/assets').filter(n => n !== 'plants.json').sort());
assert.ok(eligible('src/forest/assets/plants.json'));
audit('src/forest/assets/plants.json', readFileSync('src/forest/assets/plants.json'));
assert.deepEqual(Object.keys(assets).filter(n => !n.startsWith('src/')).sort(),
  ['tools/asset-pipeline/world/erode.c', 'tools/rider/body-cc0.bin']);
for (const name of Object.keys(assets)) {
  const data = readFileSync(name);
  assert.equal(eligible(name), true, name);
  audit(name, data);
  assert.throws(() => audit(name, flip(data)), /Unreviewed asset/, name);
}
for (const name of textures) {
  const data = readFileSync(name), site = built(name);
  audit(site, data);
  assert.throws(() => audit(site, flip(data)), /Unreviewed asset/);
  for (const bad of [basename(name), 'uploads/' + site, site.replace('-Ab_9-xYz', ''), site.replace('xYz', 'xYz12'),
    'src/sim/other/' + basename(name), 'assets/other-Ab_9-xYz' + extname(name), name.replace(extname(name), extname(name) === '.bin' ? '.webp' : '.bin')])
    assert.throws(() => audit(bad, data), /Unreviewed|binary/, bad);
}
assert.throws(() => audit(built('grass-hi.webp'), readFileSync('src/sim/world/assets/grass-lo.webp')), /Unreviewed asset/);
for (const name of ['src/sim/world/assets/extra-hi.webp', 'src/sim/world/assets/grass-hi.png', 'src/sim/world/grass-hi.webp',
  'src/sim/rider-mesh/mx-high.bin', 'tools/rider/body.bin', 'tools/body-cc0.bin', 'tools/rider/erode.c'])
  assert.equal(eligible(name), false, name);
// Each asset has a source and a licence in notes that reach the public copy.
const credits = readFileSync('src/sim/world/assets/CREDITS.md', 'utf8').split('\n').filter(l => l.startsWith('| '));
for (const name of world) {
  if (basename(name) === 'starter.webp') {
    // small copies of the other files, which each have their own row
    assert.equal(credits.filter(l => /^\| starter \| tiny copies of all the files above .*\| as above \|$/.test(l)).length, 1, name);
    continue;
  }
  const rows = credits.filter(l => l.startsWith('| ' + basename(name, '.webp').replace(/-(?:hi|lo)$/, '') + '-hi/lo'));
  assert.equal(rows.length, 1, name);
  assert.match(rows[0], /https:\/\/.*\| CC0 \|$|made here.*\| project \|$/, name);
}
const wood = readFileSync('src/forest/CREDITS.md', 'utf8'), outside = wood.split('\n').filter(l => /^\| (?!Asset|---)/.test(l));
assert.ok(outside.length > 20 && wood.includes('publicdomain/zero/1.0'));
for (const row of outside) assert.match(row, /^\| [^|]+ \| [^|]+ \| https:\/\/(?:polyhaven|ambientcg)\.com\/a\/\w+ \| CC0 \| [^|]+ \|$/, row);
const rider = readFileSync('research/RIDER.md', 'utf8');
for (const fact of ['tools/rider/body-cc0.bin', 'Blender Studio', 'licence CC0', 'https://mirror.blender.org/', 'src/sim/rider-mesh/'])
  assert.ok(rider.includes(fact), fact);
for (const [name, data] of [['src/sim/world/assets/CREDITS.md', readFileSync('src/sim/world/assets/CREDITS.md')], ['src/forest/CREDITS.md', Buffer.from(wood)], ['research/RIDER.md', Buffer.from(rider)]]) {
  assert.equal(eligible(name), true, name);
  audit(name, data);
}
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

  // a full source copy, then a site with one built copy of each texture
  const tree = join(dir, 'tree'), site = join(dir, 'site');
  for (const name of Object.keys(assets)) {
    mkdirSync(dirname(join(tree, name)), { recursive: true });
    cpSync(name, join(tree, name));
  }
  const count = Object.keys(assets).length;
  assert.deepEqual(copyPublic(tree, join(dir, 'copy')), { copied: count, filtered: 0 });
  auditAssets(join(dir, 'copy'));
  const extra = join(tree, 'src/sim/world/assets/extra-hi.webp');
  cpSync(textures[0], extra);
  assert.throws(() => copyPublic(tree, join(dir, 'unlisted')), /Unreviewed asset/);
  rmSync(extra);
  writeFileSync(join(tree, textures[0]), flip(readFileSync(textures[0])));
  assert.throws(() => copyPublic(tree, join(dir, 'changed')), /Unreviewed asset/);
  rmSync(join(tree, textures[0]));
  assert.throws(() => auditAssets(tree), /Missing asset/);
  mkdirSync(join(site, 'assets'), { recursive: true });
  writeFileSync(join(site, 'index.html'), 'game');
  writeFileSync(join(site, 'licenses.md'), 'notices');
  const starter = 'src/sim/world/assets/starter.webp', worker = join(site, 'assets/world-textures.worker-Ab_9-xYz.js');
  for (const name of textures) if (name !== starter) cpSync(name, join(site, built(name)));
  const embed = data => writeFileSync(worker, 'const s = "data:image/webp;base64,' + data.toString('base64') + '";');
  embed(flip(readFileSync(starter)));
  assert.throws(() => auditAssets(site, true), /Expected one built copy/);
  embed(readFileSync(starter));
  assert.equal(auditSite(site), textures.length + 2);
  auditAssets(site, true);
  for (const name of ['notes.md', 'assets/body-cc0-Ab_9-xYz.bin', 'assets/extra-Ab_9-xYz.webp']) {
    cpSync(textures[0], join(site, name));
    assert.throws(() => auditSite(site), /Unreviewed/, name);
    rmSync(join(site, name));
  }
  rmSync(join(site, built(textures[0])));
  assert.throws(() => auditAssets(site, true), /Expected one built copy/);
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log('Publication filter, clip and asset fingerprints, asset credits, site audit and private-path tests passed');
