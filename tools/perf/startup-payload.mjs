// Inspect the cold production request graph without a server or browser.
// Build with vite build --manifest, then pass the output directory.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { BIKES } from '../../src/bikes/registry.js';

const [outDir, selectedBike = 'xr650r'] = process.argv.slice(2);
if (!outDir || !BIKES.some(({ id }) => id === selectedBike)) {
  throw new Error('Usage: node tools/perf/startup-payload.mjs <vite output with manifest> [bike id]');
}
const manifest = JSON.parse(readFileSync(join(outDir, '.vite/manifest.json'), 'utf8'));

function namedAsset(stem) {
  const entries = Object.entries(manifest).filter(([, { file }]) =>
    file.startsWith(`assets/${stem}-`) && file.endsWith('.js'));
  if (entries.length !== 1) throw new Error(`Expected one ${stem} asset, found ${entries.length}`);
  return entries[0][0];
}

function addModule(key, files) {
  const mod = manifest[key];
  if (!mod) throw new Error(`Missing manifest module ${key}`);
  if (files.has(mod.file)) return;
  files.add(mod.file);
  for (const css of mod.css || []) files.add(css);
  for (const dependency of mod.imports || []) addModule(dependency, files);
}

const moduleSizes = new Map();
function size(file) {
  if (moduleSizes.has(file)) return moduleSizes.get(file);
  const body = readFileSync(join(outDir, file));
  const sizes = {
    raw: body.length,
    gzip: gzipSync(body, { level: 9 }).length,
    brotli: brotliCompressSync(body, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
    }).length,
  };
  moduleSizes.set(file, sizes);
  return sizes;
}

function stage(name, roots, files) {
  const previous = new Set(files);
  for (const root of roots) addModule(root, files);
  const added = [...files].filter(file => !previous.has(file));
  const total = { raw: 0, gzip: 0, brotli: 0 };
  for (const file of added) {
    const sizes = size(file);
    for (const field of Object.keys(total)) total[field] += sizes[field];
  }
  return { name, ...total, requests: added.length, files: added };
}

const html = readFileSync(join(outDir, 'index.html'), 'utf8');
const deliveredByHtml = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(?:[^"]*\/)?(assets\/[^"]+)"/g)]
  .map(([, file]) => file);

function profile(warm) {
  const files = new Set();
  const rows = [stage('HTML static graph', ['index.html'], files)];
  for (const file of new Set([...deliveredByHtml, ...files])) {
    if (files.has(file) !== deliveredByHtml.includes(file)) {
      throw new Error(`HTML and manifest disagree about the static graph for ${file}`);
    }
  }
  if (warm) rows.push(stage('Speculative ride and workers', [
    'src/sim/ride.js', namedAsset('ground.worker'), namedAsset('world-textures.worker'),
  ], files));
  rows.push(
    stage('Boot imports', [
      namedAsset('specs'), 'src/sim/engine-sim.js', 'src/audio/engine-sound.js',
      namedAsset('physical'), namedAsset('exhausts'),
    ], files),
    stage('Selected bike', [`src/bikes/${selectedBike}.js`], files),
    stage('Configurator panel', ['src/ui/configurator.js'], files),
  );
  const totals = { name: 'Cold navigation total', ...size('index.html'), requests: 1 };
  for (const row of rows) {
    for (const field of ['raw', 'gzip', 'brotli', 'requests']) totals[field] += row[field];
  }
  return { warm, rows, totals };
}

console.log(JSON.stringify({ bike: selectedBike, profiles: [profile(false), profile(true)] }, null, 2));
