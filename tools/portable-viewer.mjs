import { readFile, writeFile, rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { defaultAuditionDir, defaultModelsDir, portableModel, portableModelIds } from './portable-models.mjs';

const path = relative => fileURLToPath(new URL(relative, import.meta.url));
const models = resolve(process.env.PORTABLE_VIEWER_MODELS_DIR || defaultModelsDir);
const audition = resolve(process.env.PORTABLE_VIEWER_AUDIO_DIR || defaultAuditionDir);
const chosen = process.argv.slice(2);
const bikes = (chosen.length ? [...new Set(chosen)] : portableModelIds).map(portableModel);

const [template, style, threeLicense, bundle] = await Promise.all([
  readFile(path('./portable-viewer/template.html'), 'utf8'),
  readFile(path('./portable-viewer/viewer.css'), 'utf8'),
  readFile(path('../node_modules/three/LICENSE'), 'utf8'),
  build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: {
      target: 'safari16.4',
      write: false,
      minify: true,
      lib: {
        entry: path('./portable-viewer/viewer.js'),
        name: 'PortableMotorcycle',
        formats: ['iife'],
      },
    },
  }),
]);

const outputs = Array.isArray(bundle) ? bundle.flatMap(item => item.output) : bundle.output;
if (outputs.length !== 1 || outputs[0].type !== 'chunk' || outputs[0].imports.length || outputs[0].dynamicImports.length) {
  throw new Error('Expected one portable viewer script with no separate assets');
}
const script = outputs[0].code.replace(/<\/script/gi, '<\\/script');
// Three bundles fflate 0.8.3. Keep its MIT attribution with the offline copy.
const fflateLicense = 'fflate 0.8.3 · https://github.com/101arrowz/fflate/blob/v0.8.3/LICENSE\n' +
  threeLicense.replace(/^Copyright.*$/m, 'Copyright (c) 2026 Arjun Barrett');

function validateModel(glb, { id, bikeId, name, colorIndex, variant }) {
  if (glb.length < 20 || glb.toString('ascii', 0, 4) !== 'glTF' || glb.readUInt32LE(4) !== 2 ||
      glb.length !== glb.readUInt32LE(8) || glb.toString('ascii', 16, 20) !== 'JSON') {
    throw new Error('Invalid GLB: ' + id);
  }
  const doc = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  if (variant) {
    const root = doc.nodes?.find(node => node.extras?.bikeId);
    if (root?.name !== name || root.extras.bikeName !== name || root.extras.bikeId !== bikeId ||
        root.extras.modelId !== id || root.extras.variant !== variant || root.extras.colorIndex !== colorIndex) {
      throw new Error('GLB assembly does not match the requested variant: ' + id);
    }
  }
  for (const resource of [...(doc.buffers || []), ...(doc.images || [])]) {
    if (resource.uri && !resource.uri.startsWith('data:')) throw new Error('External GLB resource: ' + id);
  }
  const unsupported = (doc.extensionsRequired || []).filter(extension =>
    ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'].includes(extension));
  if (unsupported.length) throw new Error('GLB requires unsupported decoders: ' + unsupported.join(', '));
}

const mb = bytes => (bytes / 1024 ** 2).toFixed(2) + ' MiB';
for (const bike of bikes) {
  const { id, bikeId, name } = bike;
  const [model, audio] = await Promise.all([
    readFile(resolve(models, id + '.glb')),
    readFile(resolve(audition, bikeId + '.wav')),
  ]);
  validateModel(model, bike);
  if (audio.length < 44 || audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Invalid simulator recording: ' + id);
  }
  const gzip = gzipSync(model);
  const bytes = gzip.length < model.length ? gzip : model;
  const fields = {
    NAME: name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
    CSS: style,
    MODEL: bytes.toString('base64'),
    AUDIO: audio.toString('base64'),
    SCRIPT: script,
  };
  const page = template.replace(/@@([A-Z]+)@@/g, (_, field) => fields[field]);
  const html = page.replace('</html>', '<!--\n' + threeLicense + '\n' + fflateLicense + '\n-->\n</html>');
  const dest = resolve(models, id + '.html');
  const temp = dest + '.tmp-' + process.pid;
  try {
    await writeFile(temp, html);
    await rename(temp, dest);
  } finally {
    await rm(temp, { force: true });
  }
  console.log(id + ': GLB ' + mb(model.length) + ' → embedded ' + mb(bytes.length) +
    '; WAV ' + mb(audio.length) + '; standalone ' + mb(Buffer.byteLength(html)));
}
