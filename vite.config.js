// Vite config for Thumper Garage.
// - The dev-server file watcher ignores the large non-source trees (research data,
//   the Python venv, asset-pipeline build output, rendered audio samples). Without this,
//   `npm run dev` / tools/shot.mjs exhaust the OS inotify limit (ENOSPC) on Linux.
// - three.js lives in its own vendor chunk; the warning limit is raised because three's
//   minified core alone is ~700 kB and cannot be split further.
import { defineConfig } from 'vite';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

// GitHub Pages serves the site from /<repo>/; set BASE_PATH there (see .github/workflows/pages.yml).
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  base,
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
    rollupOptions: {
      // The app plus the Engine Lab (linked from the garage's engine panel) and the Sound Compare page (linked from the
      // Engine Lab: the physical model A/B against real recordings, excerpts in public/sound-refs/).
      input: {
        main: resolve(root, 'index.html'),
        engineLab: resolve(root, 'tools/engine-lab.html'),
        soundCompare: resolve(root, 'tools/sound-compare.html'),
      },
    },
  },
});
