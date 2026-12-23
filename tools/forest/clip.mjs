// node clip.mjs out.mp4 seconds start-s "query" [crf] : steps the ride 1/60 s at a time in the browser and saves every drawn frame. ffmpeg only packs them.
import puppeteer from 'puppeteer-core'; import { spawn } from 'node:child_process'; import { serve } from './serve.mjs'; import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';
const [out, secs, s0, query = '', crf = '17'] = process.argv.slice(2), N = Math.round(+secs * 60); const free = await acquireChromeSlot(), { server, url } = await serve(0);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...GPU_ARGS, '--window-size=1920,1080'], protocolTimeout: 120000 });
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', '60', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-threads', '6', '-crf', crf, '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
try {
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 }); p.on('pageerror', e => console.log('[error]', String(e).slice(0, 400))); await assertGpu(p); await p.goto(`${url}?still&${query}`); await p.waitForFunction('window.__ready', { timeout: 60000 });
  await p.evaluate(s => { const f = window.__fa; f.jump(s); for (let i = 0; i < 180; i++) f.step(1 / 60); f.draw(); }, +s0); const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const d = await p.evaluate(async () => { const f = window.__fa, c = document.querySelector('canvas'); f.step(1 / 60); f.draw(); const B = await new Promise(r => c.toBlob(r, 'image/jpeg', .96)); return await new Promise(r => { const q = new FileReader(); q.onload = () => r(q.result.slice(q.result.indexOf(',') + 1)); q.readAsDataURL(B); }); });
    if (!ff.stdin.write(Buffer.from(d, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log(N, 'frames', ((Date.now() - t0) / 1000).toFixed(1), 's');
} catch (e) { console.log(String(e)); ff.kill(); } finally { await b.close(); await server.close(); free(); } process.exit(0);
