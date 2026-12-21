import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { validateBytes } from 'gltf-validator';
import { acquireChromeSlot, assertGpu, GPU_ARGS } from './chrome-lock.mjs';
import { defaultModelsDir, portableModel, portableModelIds } from './portable-models.mjs';
import { isPortableMetadata, metadataKeys } from './portable-viewer/part-metadata.mjs';
const args = process.argv.slice(2);
const animation = !args.includes('--no-animation');
const ids = args.filter((arg) => arg !== '--no-animation');
if (!ids.length) ids.push(...portableModelIds);
if (ids.some((id) => !portableModelIds.includes(id)) || new Set(ids).size !== ids.length) {
  throw new Error('Usage: CHROME_SLOTS=1 node tools/export-assembly.mjs [--no-animation] [' + portableModelIds.join('|') + ' ...]');
}

const root = new URL('../', import.meta.url);
const destination = defaultModelsDir;
const filename = (name) => join(destination, name);
let staging;
const pending = (name) => join(staging, name);
const browserPage = 'tools/export-assembly-browser.mjs';
const metadataScript = 'tools/portable-viewer/part-metadata.mjs';
const html = `<!doctype html><meta charset="utf-8"><title>Assembly exporter</title><link rel="icon" href="data:,">
<script type="importmap">
{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}
</script>
<script type="module" src="/${browserPage}"></script>`;
const outputRoute = new RegExp(`^/write/(${portableModelIds.join('|')})(\\.glb|-(?:assembled|exploded)\\.png)$`);
let activeBike;
let origin;
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  try {
    if (!origin || req.headers.host !== new URL(origin).host) {
      res.writeHead(403).end();
      return;
    }
    const upload = pathname.match(outputRoute);
    if (req.method === 'POST') {
      if (req.headers.origin !== origin || !upload || upload[1] !== activeBike) {
        res.writeHead(403).end();
        return;
      }
      await pipeline(req, createWriteStream(pending(upload[1] + upload[2]), { flags: 'wx' }));
      res.writeHead(204).end();
      return;
    }
    if (req.method === 'GET' && pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
      return;
    }
    if (req.method === 'GET' && (pathname === '/' + browserPage || pathname === '/' + metadataScript ||
        /^\/(?:src|node_modules\/three)\/(?:[\w.-]+\/)*[\w.-]+\.js$/.test(pathname))) {
      const file = new URL(pathname.slice(1), root);
      if ((await stat(file)).isFile()) {
        res.writeHead(200, { 'Content-Type': 'application/javascript' });
        await pipeline(createReadStream(file), res);
        return;
      }
    }
    res.writeHead(404).end();
  } catch (error) {
    if (!res.headersSent) res.writeHead(error.code === 'ENOENT' ? 404 : 500);
    res.end();
  }
});

function inspectBinary(data, { id, bikeId, name, colorIndex, variant, expectedParts }) {
  if (data.toString('ascii', 0, 4) !== 'glTF' || data.readUInt32LE(4) !== 2 ||
      data.readUInt32LE(8) !== data.length || data.readUInt32LE(16) !== 0x4e4f534a) {
    throw new Error(`${id}: invalid GLB header`);
  }
  const doc = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
  if (doc.buffers.some((buf) => buf.uri) ||
      doc.images?.some((image) => image.uri || image.bufferView == null)) {
    throw new Error(`${id}: assets must be embedded`);
  }
  if (doc.extensionsRequired?.includes('EXT_mesh_gpu_instancing')) {
    throw new Error(`${id}: export requires the GPU instancing extension`);
  }
  const extras = doc.nodes.filter((node) => node.extras?.partId).map((node) => node.extras);
  if (extras.length !== expectedParts || new Set(extras.map((part) => part.partId)).size !== extras.length) {
    throw new Error(`${id}: unexpected part inventory`);
  }
  const rootFields = ['bikeId', 'bikeName', 'wheelbaseMetres', 'modelId', 'colorIndex', 'variant'];
  const partFields = ['partId', 'partName', 'group', ...metadataKeys];
  const roots = doc.nodes.filter((node) => node.extras?.bikeId);
  if (roots.length !== 1 || roots[0].name !== name || roots[0].extras.bikeId !== bikeId ||
      roots[0].extras.bikeName !== name || roots[0].extras.modelId !== id ||
      roots[0].extras.colorIndex !== colorIndex || roots[0].extras.variant !== variant) {
    throw new Error(`${id}: unexpected assembly identity`);
  }
  for (const { extras: extra } of doc.nodes) {
    if (!extra) continue;
    const allowed = extra.partId ? partFields : extra.bikeId ? rootFields : ['axle'];
    if (Object.keys(extra).some((key) => !allowed.includes(key)) ||
        metadataKeys.some((key) => Object.hasOwn(extra, key) && !isPortableMetadata(key, extra[key]))) {
      throw new Error(`${id}: unexpected metadata`);
    }
  }
  if ([...doc.meshes.flatMap((mesh) => mesh.primitives), ...doc.materials].some((entry) => entry.extras)) {
    throw new Error(`${id}: raw geometry or material metadata in export`);
  }
  return { images: doc.images?.length ?? 0, meshDefinitions: doc.meshes.length, nodes: doc.nodes.length, extensions: doc.extensionsUsed ?? [] };
}

await mkdir(destination, { recursive: true });
const release = await acquireChromeSlot();
let browser;
try {
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  origin = `http://127.0.0.1:${server.address().port}`;
  staging = await mkdtemp(filename('.export-'));
  browser = await puppeteer.launch({
    executablePath: process.env.ASSEMBLY_CHROME || '/usr/bin/google-chrome',
    headless: true,
    args: [...GPU_ARGS, '--disable-background-networking'],
    protocolTimeout: 120000,
  });
  const results = [];
  for (const id of ids) {
    const model = portableModel(id);
    activeBike = id;
    const page = await browser.newPage();
    const browserIssues = [];
    const suffixes = ['.glb', '-assembled.png', '-exploded.png'];
    try {
      page.on('console', (msg) => {
        if (['error', 'warn'].includes(msg.type())) browserIssues.push(msg.text());
      });
      page.on('pageerror', (error) => browserIssues.push(String(error)));
      await page.setRequestInterception(true);
      page.on('request', (req) => {
        const url = req.url();
        if (url.startsWith(origin + '/') || url.startsWith('blob:') || url.startsWith('data:')) void req.continue();
        else void req.abort();
      });
      await page.goto(origin, { waitUntil: 'load' });
      const gpu = await assertGpu(page);
      const measured = await page.evaluate((options) => window.exportAssembly(options), {
        ...model, animation,
      });
      const data = await readFile(pending(id + '.glb'));
      const binary = inspectBinary(data, model);
      const validation = await validateBytes(new Uint8Array(data), {
        maxIssues: 0,
        ignoredIssues: ['UNUSED_OBJECT'],
      });
      if (validation.issues.numErrors) throw new Error(`${id}: ${JSON.stringify(validation.issues)}`);
      const result = {
        ...model, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'),
        gpu, animation, ...measured, ...binary,
        validator: { version: validation.validatorVersion, ...validation.issues },
        browserIssues,
      };
      for (const suffix of suffixes) await rename(pending(id + suffix), filename(id + suffix));
      await writeFile(filename(id + '-verification.json'), JSON.stringify(result, null, 2) + '\n');
      console.log(JSON.stringify(result));
      results.push(result);
    } catch (error) {
      if (browserIssues.length) console.error([...new Set(browserIssues)]);
      throw error;
    } finally {
      await page.close();
    }
  }
  if (results.length === portableModelIds.length) {
    await writeFile(filename('verification.json'), JSON.stringify(results, null, 2) + '\n');
  }
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
  if (staging) await rm(staging, { recursive: true, force: true });
  release();
}
