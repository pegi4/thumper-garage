// Shared helpers for the visual QA tools (match.mjs, critic.mjs, audit.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const REFS = path.join(ROOT, 'tools/visual/refs');
// Reference photos are not all in Git (raw/, build/). In a worktree they are read from the main checkout.
export const MAIN = path.dirname(execFileSync('git', ['-C', ROOT, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim());

export function photoPath(rel) {
  for (const root of [ROOT, MAIN]) {
    const file = path.join(root, rel);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

/** Reference views: tools/visual/refs/<bike>/<name>.json. Selectors: "xr650r", "xr650r/right", "all". */
export function loadRefs(selectors) {
  const out = [];
  const bikes = fs.readdirSync(REFS).filter((d) => fs.statSync(path.join(REFS, d)).isDirectory()).sort();
  for (const bike of bikes) {
    for (const f of fs.readdirSync(path.join(REFS, bike)).filter((x) => x.endsWith('.json')).sort()) {
      const name = f.slice(0, -5);
      if (!selectors.some((s) => s === 'all' || s === bike || s === `${bike}/${name}`)) continue;
      const file = path.join(REFS, bike, f);
      out.push({ ...JSON.parse(fs.readFileSync(file, 'utf8')), bike, name, file });
    }
  }
  return out;
}

export function saveRef(ref) {
  const { bike, name, file, ...data } = ref;
  let s = JSON.stringify(data, null, 1);
  s = s.replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (m, a) => `[${a.replace(/\s+/g, ' ')}]`); // number lists on one line
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, s + '\n');
}

/** Decode any image to raw pixels with ImageMagick (reference photos are untrusted data). */
export function decode(file, { width = null, gray = false } = {}) {
  const args = [file + '[0]', '-auto-orient', '-background', 'white', '-alpha', 'remove', '-colorspace', 'sRGB'];
  if (width) args.push('-resize', `${width}x`);
  const { stdout, status, stderr } = spawnSync('convert', [...args, '-depth', '8', 'ppm:-'], { maxBuffer: 1 << 28 });
  if (status) throw new Error(`convert ${file}: ${stderr}`);
  const head = stdout.subarray(0, 64).toString('latin1').match(/^P6\s+(\d+)\s+(\d+)\s+255\s/);
  const w = +head[1], h = +head[2], rgb = stdout.subarray(head[0].length);
  if (!gray) return { w, h, rgb };
  const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * rgb[3 * i] + 0.587 * rgb[3 * i + 1] + 0.114 * rgb[3 * i + 2];
  return { w, h, g };
}

/** Photo as a data URL, oriented, flattened on white and scaled/cropped. region = [x0,y0,x1,y1] in 0..1. */
export function photoDataUrl(file, w, h, region = [0, 0, 1, 1]) {
  const size = photoSize(file);
  const x = Math.round(region[0] * size.w), y = Math.round(region[1] * size.h);
  const cw = Math.round((region[2] - region[0]) * size.w), ch = Math.round((region[3] - region[1]) * size.h);
  const buf = execFileSync('convert', [file + '[0]', '-auto-orient', '-background', 'white', '-alpha', 'remove', '-colorspace', 'sRGB',
    '-crop', `${cw}x${ch}+${x}+${y}`, '+repage', '-resize', `${w}x${h}!`, '-quality', '92', 'jpg:-'], { maxBuffer: 1 << 28 });
  return 'data:image/jpeg;base64,' + buf.toString('base64');
}

const sizes = new Map();
export function photoSize(file) {
  if (!sizes.has(file)) {
    const [w, h, o] = execFileSync('identify', ['-format', '%w %h %[orientation]\n', file + '[0]'], { encoding: 'utf8' }).trim().split('\n')[0].split(' ');
    sizes.set(file, /Left|Right/.test(o || '') && !/TopLeft|BottomRight|TopRight|BottomLeft/.test(o) ? { w: +h, h: +w } : { w: +w, h: +h });
  }
  return sizes.get(file);
}

/** One Vite server + one Chrome (machine-wide slot) for the whole run. open() gives a loaded bike page. */
export async function session() {
  const release = await acquireChromeSlot();
  let server, browser;
  const close = async () => { await browser?.close(); await server?.close(); release(); };
  try {
    server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } });
    await server.listen();
    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 240000, args: GPU_ARGS });
    const probe = await browser.newPage();
    await assertGpu(probe);
    await probe.close();
  } catch (e) { await close(); throw e; }
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  return {
    close,
    async open(bike, { color = 0, w = 1200, h = 800, query = '' } = {}) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.setViewport({ width: w, height: h });
      await page.goto(`${base}?shot=1&preload=0&lens=0&bike=${bike}&color=${color}${query ? '&' + query : ''}`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => window.__ready === true, { timeout: 60000 });
      const got = await page.evaluate(() => window.__app.model?.id);
      if (got !== bike) throw new Error(`expected bike ${bike}, page loaded ${got}: ${errors.join('; ')}`);
      await new Promise((r) => setTimeout(r, 300)); // late GLB parts
      await page.evaluate(async () => { window.__vq = await import('/tools/visual/page.js'); });
      return Object.assign(page, { errors });
    },
  };
}

export const writeDataUrl = (file, url) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
};

export async function pool(items, n, fn) {
  const it = items.entries();
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { for (const [i, x] of it) await fn(x, i); }));
}

/** Local file of a ref's photo; photos under build/ are fetched once from ref.source (never committed). */
export function refPhoto(ref) {
  const found = photoPath(ref.photo);
  if (found || !ref.source || !ref.photo.startsWith('build/')) return found;
  const file = path.join(ROOT, ref.photo);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const r = spawnSync('curl', ['-sfL', '--max-time', '40', '--max-filesize', '20000000', '-A', 'Mozilla/5.0', '-o', file, ref.source]);
  if (r.status || spawnSync('identify', [file + '[0]']).status) { fs.rmSync(file, { force: true }); return null; }
  return file;
}
