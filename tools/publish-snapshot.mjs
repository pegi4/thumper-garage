// Populate a fresh directory from a Git archive. The private development
// history, personal media and vendor material must stay outside both branches.
import { statSync, readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, matchesGlob, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { history, publicRows, markdown } from './model-history.mjs';
import { formatWork } from './model-trailers.mjs';
import { renderModelHistory } from './model-history-view.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const excludes = readFileSync(new URL('./publish-exclude.txt', import.meta.url), 'utf8')
  .split(/\r?\n/).map(s => s.trim().toLowerCase()).filter(s => s && !s.startsWith('#'));
const text = /\.(?:md|py|sh|m?js|html|css|json|rs|txt)$/;
const blocks = /(^|\/)(?:\.env|\.git|\.t3|\.codex|\.pi|\.ssh|\.claude|node_modules|credentials?|auth|secrets?|private|attachments?|recordings?|screenshots?|backups?)(?:\/|$|\.)/i;
const local = /\/(?:home|Users)\/[\w.-]+\/|[a-z]:[\\/]Users[\\/]\w+[\\/]|t3-(?:thread|context):\/\/|\.t3\/userdata\//i;
const secret = /(?:sk-(?:or-v1-|proj-)?[a-z0-9_-]{24,}|gh[pours]_[a-z0-9]{28,}|github_pat_[a-z0-9_]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|https?:\/\/[^\s/@:]+:[^\s/@]+@|AKIA[A-Z0-9]{16}\b)/i;

// Only reviewed garage renders may be shipped as images in the public build.
const previews = JSON.parse(readFileSync(new URL('./bike-preview-hashes.json', import.meta.url), 'utf8'));
const previewId = name => /^(?:public\/)?bikes\/(\w+)\.webp$/.exec(name)?.[1];
// The link preview picture (tools/og-image.mjs), one reviewed render of our own garage.
const linkImage = 'f57a5a35c5787ce2c4d0d27553965ea8d9db10a18900cf6af6d4d3f9f121e124';

// Reviewed ride-world and rider assets, by exact source path and sha256. Refresh with
// tools/public-asset-hashes.mjs after reviewing a new bake and its credits.
const assets = JSON.parse(readFileSync(new URL('./public-asset-hashes.json', import.meta.url), 'utf8'));
const sha256 = data => createHash('sha256').update(data).digest('hex');
const siteAssets = Object.keys(assets).filter(name => name.startsWith('src/'));
const starter = 'src/sim/world/assets/starter.webp';
// Vite writes src/**/name.ext as assets/name-<8 character hash>.ext.
const builtFrom = (name, source) => {
  const { name: stem, ext } = posix.parse(source), start = 'assets/' + stem + '-';
  return name.startsWith(start) && name.endsWith(ext) && /^[\w-]{8}$/.test(name.slice(start.length, -ext.length));
};

// These are the reviewed public demo excerpts already distributed in the
// Sound Compare page. A different or additional recording needs review.
const clips = new Map([
  ['automatic.ogg', 'c907277e5be95fbe8dfa6871dcc83ce3da8b1a33ab0285d1a477f0499532c3d9'],
  ['gilera-12k.ogg', '50a1def793841fd695a2a02213f670a16a0e9ea8a52d42566f1a4319f655f72e'],
  ['old-tomos.ogg', 'bb8f70afb594585f86748de812e1f183eaa66e42ce5688c6059b78b7f770e778'],
  ['simson-3600.ogg', '8d0cc76ebef65154616adad229865bb40767adb5ccd16c34793652de588faacb'],
  ['simson-7000.ogg', '2bf480f8169d32897f6ed956dfad53de8ea92df696a0d1f9567b1222ec62c45c'],
  ['wws-d3.ogg', '148bad1a02bec7c869c8bd0922fffdb43918d8feaf887d3924b2c496eb371f0e'],
  ['wws-d7.ogg', 'ba1061a901c1041c3791e4acaa937b5432cd3de1562213bce9ea1cefe19410d5'],
  ['wws-d9.ogg', 'bb10e50ab27eba069f6d6fb0001c41fa2baf40fb06419a1fa16d5b0b7c3ff9b2'],
]);

export function omit(name) {
  const lower = name.toLowerCase();
  const segments = lower.split('/');
  return segments.some(part => !part || part === '.' || part === '..' || /[\x00-\x1f\\]/.test(part)) ||
    blocks.test(name) || segments.some((_, i) => excludes.some(rule => matchesGlob(segments.slice(0, i+1).join('/'), rule)));
}

export function eligible(name) {
  if (name === '.gitignore') return true;
  if (omit(name)) return false;
  if (Object.hasOwn(assets, name)) return true;
  if (/^(?:ARCHITECTURE\.md|LICENSE|README\.md|ROADMAP\.md|index\.html|forest\.html|package(?:-lock)?\.json|vite\.config\.js)$/.test(name)) return true;
  if (/^public\/(?:models\/[\w.-]+\.(?:glb|json)|sound-refs\/(?:refs\.json|[\w-]+\.ogg))$/.test(name)) return true;
  if (name === 'public/og.jpg') return true;
  if (name.startsWith('public/bikes/')) return Object.hasOwn(previews, previewId(name));
  if (/^(?:tools|src)\//.test(name)) return text.test(name);
  if (!name.startsWith('research/')) return false;
  // Include authored notes and derived data. No images, scans, reference
  // recordings, downloads, scratch extracts or full catalogue transcriptions.
  return /\.(?:md|py|m?js|sh|rs)$/.test(name) ||
    /\/(?:parts|colours|dimensions|service-data|EXHAUSTS|sound-exhaust|sound-tuning|power-torque-presskit2019-digitised)\.json$/.test(name);
}

export function audit(name, data) {
  if (secret.test(data.toString('latin1'))) throw Error('Possible credential in ' + name);
  if (local.test(data.toString('latin1'))) throw Error('Local path in ' + name);
  const source = Object.hasOwn(assets, name) ? name : siteAssets.find(s => builtFrom(name, s));
  if (source) {
    if (sha256(data) !== assets[source]) throw Error('Unreviewed asset in ' + name);
  } else if (name.endsWith('.jpg')) {
    if (!/^(?:public\/)?og\.jpg$/.test(name) || createHash('sha256').update(data).digest('hex') !== linkImage)
      throw Error('Unreviewed picture in ' + name);
  } else if (name.endsWith('.webp')) {
    if (createHash('sha256').update(data).digest('hex') !== previews[previewId(name)])
      throw Error('Unreviewed bike preview in ' + name);
  } else if (name.endsWith('.ogg')) {
    if (!/^(?:public\/)?sound-refs\/[\w-]+\.ogg$/.test(name) ||
        createHash('sha256').update(data).digest('hex') !== clips.get(name.split('/').pop()))
      throw Error('Unreviewed sound reference in ' + name);
  } else if (name.endsWith('.glb')) {
    if (!/^(?:public\/)?models\/[\w.-]+\.glb$/.test(name) || data.toString('ascii', 0, 4) !== 'glTF')
      throw Error('Unreviewed model in ' + name);
  } else if (data.includes(0)) throw Error('Unexpected binary in ' + name);
}

function visit(dir, callback, relative = '') {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    const name = relative + entry.name;
    if (entry.isDirectory()) visit(file, callback, name + '/');
    else if (entry.isFile()) callback(file, name);
    else throw Error('Cannot export a link or special file: ' + name);
  }
}

export function copyPublic(source, destination) {
  if (existsSync(destination)) throw Error('Snapshot destination must be new');
  let copied = 0, filtered = 0;
  visit(source, (file, name) => {
    if (!eligible(name)) {
      // The build only warns about a missing texture, so a dropped one would ship a broken site.
      if (name.startsWith('src/') && !omit(name)) throw Error('Unreviewed asset in ' + name);
      filtered++; return;
    }
    const data = readFileSync(file);
    // Historical research scripts refer to local paths. Keep those inputs
    // private without silently rewriting any executable code.
    if (name.startsWith('research/') && local.test(data.toString('utf8'))) { filtered++; return; }
    audit(name, data);
    const target = join(destination, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data, { mode: statSync(file).mode & 0o111 ? 0o755 : 0o644 });
    copied++;
  });
  return { copied, filtered };
}

/** Every reviewed asset must be present: at its path in the source, exactly once in the built site. */
export function auditAssets(dir, site = false) {
  if (!site) {
    for (const name of Object.keys(assets)) if (!existsSync(join(dir, name))) throw Error('Missing asset: ' + name);
    return;
  }
  const names = existsSync(join(dir, 'assets')) ? readdirSync(join(dir, 'assets')).map(f => 'assets/' + f) : [];
  // The starter sheet travels inside the texture worker, so a ride can begin without another request.
  const scripts = names.filter(name => name.endsWith('.js')).map(name => readFileSync(join(dir, name), 'latin1'));
  const embedded = source => {
    const data = readFileSync(join(root, source));
    return sha256(data) === assets[source] && scripts.filter(js => js.includes('data:image/webp;base64,' + data.toString('base64'))).length === 1;
  };
  for (const source of siteAssets)
    if (source === starter ? !embedded(source) : names.filter(name => builtFrom(name, source)).length !== 1) throw Error('Expected one built copy of ' + source);
}

export function auditSite(dir) {
  let total = 0;
  visit(dir, (file, name) => {
    if (omit(name) || (name !== 'og.jpg' && name !== 'licenses.md' && !/\.(?:html|css|js|json|glb|ogg|webp)$/.test(name) && !siteAssets.some(s => builtFrom(name, s)))) throw Error('Unreviewed site file: ' + name);
    audit(name, readFileSync(file));
    total++;
  });
  if (!existsSync(join(dir, 'index.html'))) throw Error('No built game');
  return total;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [action, work, subject] = process.argv.slice(2);
  const rows = history(root);
  const milestones = publicRows(rows);
  if (action === 'source') {
    const pub = join(work, 'pub');
    console.log('Filtered snapshot', copyPublic(join(work, 'archive'), pub));
    auditAssets(pub);
    const report = markdown(milestones);
    audit('MODEL-WORK.md', Buffer.from(report));
    writeFileSync(join(pub, 'MODEL-WORK.md'), report);
    const trailers = rows[0].work.filter(w => w.source === 'trailer').map(formatWork);
    const title = subject || rows[0].title;
    if (!title.trim() || /[\r\n]/.test(title)) throw Error('Use a single-line public subject');
    const message = title + (trailers.length ? '\n\n' + trailers.join('\n') : '') + '\n';
    audit('commit metadata', Buffer.from(message));
    writeFileSync(join(work, 'message'), message);
  } else if (action === 'site') {
    const site = join(work, 'site');
    writeFileSync(join(site, 'model-history.html'), renderModelHistory(milestones));
    console.log('Checked site files', auditSite(site));
    auditAssets(site, true);
    const notices = join(site, 'licenses.md');
    if (!existsSync(notices)) throw Error('No third-party licences in the site');
    const credits = readFileSync(join(root, 'src/sim/world/assets/CREDITS.md'), 'utf8').replace(/^# .*/, '# Pictures and models').trimEnd() + '\n\n' +
      readFileSync(join(root, 'src/forest/CREDITS.md'), 'utf8').replace(/^# .*/, '# Forest road: pictures and models');
    writeFileSync(notices, readFileSync(notices, 'utf8').trimEnd() + '\n\n' + credits.trimEnd() +
      '\n\nThe rider is based on GEO-body_male_realistic from Human Base Meshes 1.4.1 by Blender Studio, CC0 1.0.\n');
  } else throw Error('Use tools/publish-public.sh');
}
