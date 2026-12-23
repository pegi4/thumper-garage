// Render the far-tree atlas (src/sim/world/assets/trees-hi/lo.webp) from the near tree geometry and the photo
// foliage atlas. Run after any change to tree geometry or foliage-hi.webp:  node tools/world-impostors.mjs
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'build/world/impostors');
fs.mkdirSync(out, { recursive: true });
const release = await acquireChromeSlot();
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } });
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS });
  const page = await browser.newPage();
  await assertGpu(page);
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('console', (m) => { if (m.type() !== 'debug') console.log(m.text()); });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/src/sim/noise.js`);
  const b64 = await page.evaluate(async () => {
    const THREE = await import('/@id/three');
    const { treeGeometries, TREE } = await import('/src/sim/world/foliage.js');
    const W = 1280, H = 1024, SS = 4;
    const bmp = await createImageBitmap(await (await fetch('/src/sim/world/assets/foliage-hi.webp')).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const map = new THREE.Texture(bmp);
    map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = 16; map.needsUpdate = true;
    const r = new THREE.WebGLRenderer({ antialias: false, alpha: true, premultipliedAlpha: false });
    r.setClearColor(0, 0);
    const mat = new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.38, side: THREE.DoubleSide });
    const geos = treeGeometries(7, false), full = new Uint8Array(W * SS * H * SS * 4);
    for (const [key, { height, half, frames }] of Object.entries(TREE)) for (const [k, [u0, v0, u1, v1]] of frames.entries()) {
      const w = Math.round((u1 - u0) * W) * SS, h = Math.round((v1 - v0) * H) * SS, x0 = Math.round(u0 * W) * SS, y0 = Math.round(v0 * H) * SS;
      const rt = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace });
      const mesh = new THREE.Mesh(geos[key].near, mat), scene = new THREE.Scene();
      mesh.rotation.y = 0.4 + k * 1.31; scene.add(mesh);
      const cam = new THREE.OrthographicCamera(-half, half, height, -0.5, 0.1, 60);
      cam.position.set(0, 0, 30); r.setRenderTarget(rt); r.clear(); r.render(scene, cam);
      const px = new Uint8Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, px);
      for (let y = 0; y < h; y++) full.set(px.subarray(y * w * 4, (y + 1) * w * 4), ((y0 + y) * W * SS + x0) * 4);
      rt.dispose();
    }
    let s = ''; for (let i = 0; i < full.length; i += 32768) s += String.fromCharCode(...full.subarray(i, i + 32768));
    return btoa(s);
  });
  fs.writeFileSync(path.join(out, 'full.rgba'), Buffer.from(b64, 'base64'));
} finally { await browser?.close(); await server.close(); release(); }
// THG_ASSET_VENV, or .asset-venv in the main checkout (worktrees share its .git)
const main = path.dirname(execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim());
execFileSync(path.join(process.env.THG_ASSET_VENV || path.join(main, '.asset-venv'), 'bin/python'), ['-I', path.join(root, 'tools/asset-pipeline/world/pack_impostors.py'), out, path.join(root, 'src/sim/world/assets')], { stdio: 'inherit' });
