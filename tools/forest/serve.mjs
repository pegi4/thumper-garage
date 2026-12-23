// node tools/forest/serve.mjs [port] -> prints the address of the forest ride. Also used by the other tools here.
import { createServer } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..');
export async function serve(port = 5188) {
  const s = await createServer({ configFile: false, root, cacheDir: path.join(root, 'build/.vite-forest'), publicDir: path.join(root, 'public'), logLevel: 'silent', optimizeDeps: { entries: ['forest.html'] }, server: { port, host: '127.0.0.1', hmr: false, watch: null, fs: { allow: [root, fs.realpathSync(path.join(root, 'node_modules'))] } }, build: { target: 'esnext' } });
  await s.listen(); return { server: s, url: `http://127.0.0.1:${s.httpServer.address().port}/forest.html` };
}
if (process.argv[1] === import.meta.filename) { const { url } = await serve(+process.argv[2] || 5188); console.log(`Forest ride: ${url}\nLow sun: ${url}?m=2\nLighter: ${url}?q=light or ?q=phone\nTomos APN 6: ${url}?ride=tomos_apn6\nCtrl+C stops.`); }
