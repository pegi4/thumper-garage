// Machine-wide limit on concurrent headless Chrome instances.
// fado (16 threads) also runs trading bots and the T3 server; several software-rendering
// Chromes at once overloaded it. Every tool that launches Chrome must call
// `await acquireChromeSlot()` first and `release()` when done (also released on exit).
// Slots: CHROME_SLOTS env (default 2). Lock dirs live in /tmp/motors3d-chrome-slot-<n>.
import fs from 'node:fs';

const SLOTS = Math.max(1, Number(process.env.CHROME_SLOTS || 2)); // 2 is fine on the GPU; was 1 while rendering on CPU
const dir = (i) => `/tmp/motors3d-chrome-slot-${i}`;

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function tryTake(i) {
  try {
    fs.mkdirSync(dir(i));
    fs.writeFileSync(`${dir(i)}/pid`, String(process.pid));
    return true;
  } catch {
    // stale lock? (owner process gone)
    try {
      const pid = Number(fs.readFileSync(`${dir(i)}/pid`, 'utf8'));
      if (pid && !alive(pid)) { fs.rmSync(dir(i), { recursive: true, force: true }); return tryTake(i); }
    } catch { /* pid file not written yet — treat as held */ }
    return false;
  }
}

export async function acquireChromeSlot({ log = true } = {}) {
  let waited = 0;
  for (;;) {
    for (let i = 0; i < SLOTS; i++) {
      if (tryTake(i)) {
        let released = false;
        const release = () => {
          if (released) return;
          released = true;
          try { if (fs.readFileSync(`${dir(i)}/pid`, 'utf8') === String(process.pid)) fs.rmSync(dir(i), { recursive: true, force: true }); } catch { /* already gone */ }
        };
        process.once('exit', release);
        for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { release(); process.exit(130); });
        return release;
      }
    }
    if (log && waited % 30000 === 0) console.error(`[chrome-lock] waiting for a free Chrome slot (${SLOTS} allowed)…`);
    await new Promise((r) => setTimeout(r, 1000));
    waited += 1000;
  }
}

// GPU rendering on fado's RTX 2080 SUPER via ANGLE/Vulkan. No SwiftShader fallback on purpose:
// software GL is what overloaded the CPU. Set ALLOW_SOFTWARE_GL=1 to bypass the check.
export const GPU_ARGS = ['--no-sandbox', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'];

/** Throws unless the page's WebGL renderer is the NVIDIA GPU. Returns the renderer string. */
export async function assertGpu(page) {
  const r = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'NO WEBGL2';
    const d = gl.getExtension('WEBGL_debug_renderer_info');
    return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });
  if (!/nvidia/i.test(r) && process.env.ALLOW_SOFTWARE_GL !== '1') {
    throw new Error(`[gpu] WebGL is not on the NVIDIA GPU (renderer: ${r}). Refusing to render on the CPU. Check nvidia-smi; set ALLOW_SOFTWARE_GL=1 to override.`);
  }
  return r;
}
