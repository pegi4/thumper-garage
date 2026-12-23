// Vite config for Thumper Garage.
// - The dev-server file watcher ignores the large non-source trees (research data,
//   the Python venv, asset-pipeline build output, rendered audio samples). Without this,
//   `npm run dev` / tools/shot.mjs exhaust the OS inotify limit (ENOSPC) on Linux.
// - three.js lives in its own vendor chunk; the warning limit is raised because three's
//   minified core alone is ~700 kB and cannot be split further.
import { defineConfig, normalizePath } from 'vite';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

// GitHub Pages serves the site from /<repo>/; set BASE_PATH there (see .github/workflows/pages.yml).
const base = process.env.BASE_PATH || '/';

// Build the ground worker in the same graph as Ride so both can reuse cached
// World and Three.js modules. Vite still handles the regular worker URL in dev.
const sharedGroundWorker = {
  name: 'shared-ground-worker',
  apply: 'build',
  enforce: 'pre',
  transform(source, id) {
    if (id !== normalizePath(resolve(root, 'src/sim/world-jobs.js'))) return;
    const url = "new URL('./ground.worker.js', import.meta.url)";
    if (!source.includes(url)) this.error('Ground worker URL not found in world-jobs.js');
    const reference = this.emitFile({ type: 'chunk', id: resolve(root, 'src/sim/ground.worker.js') });
    return source.replace(url, `import.meta.ROLLUP_FILE_URL_${reference}`);
  },
};

export default defineConfig({
  base,
  plugins: [sharedGroundWorker],
  server: {
    watch: {
      ignored: ['**/research/**', '**/.asset-venv/**', '**/build/**', '**/audio-samples/**', '**/audio-out/**', '**/dist/**', '**/shots/**'],
    },
  },
  // Only scan the app's own pages for dependencies. Downloaded HTML under research/**/raw
  // is untrusted data and must never be crawled or bundled.
  optimizeDeps: {
    entries: ['index.html', 'tools/*.html'],
  },
  build: {
    chunkSizeWarningLimit: 1000,
    // Minifying strips the licence comments of bundled packages, so list their notices in one file.
    license: { fileName: 'licenses.md' },
    rollupOptions: {
      // The app plus the Engine Lab (linked from the garage's engine panel) and the Sound Compare page (linked from the
      // Engine Lab: the physical model A/B against real recordings, excerpts in public/sound-refs/).
      input: {
        main: resolve(root, 'index.html'),
        engineLab: resolve(root, 'tools/engine-lab.html'),
        soundCompare: resolve(root, 'tools/sound-compare.html'),
        deviceCheck: resolve(root, 'tools/device-check.html'),
      },
    },
  },
});
